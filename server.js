const express = require('express');
const https = require('https');
const { Server } = require('socket.io');
const os = require('os');
const fs = require('fs');
const path = require('path');
const selfsigned = require('selfsigned');

const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const SCORES_FILE = path.join(DATA_DIR, 'leaderboard.json');
const BGM_DIR = path.join(__dirname, 'public', 'audio', 'bgm');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(BGM_DIR)) fs.mkdirSync(BGM_DIR, { recursive: true });
if (!fs.existsSync(SCORES_FILE)) fs.writeFileSync(SCORES_FILE, '[]', 'utf8');

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name in interfaces) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function readLeaderboard() {
  try {
    const raw = fs.readFileSync(SCORES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Errore lettura leaderboard.json:', err);
    return [];
  }
}

function writeLeaderboard(entries) {
  try {
    fs.writeFileSync(SCORES_FILE, JSON.stringify(entries, null, 2), 'utf8');
  } catch (err) {
    console.error('Errore scrittura leaderboard.json:', err);
  }
}

async function startServer() {
  const IP_LOCALE = getLocalIP();

  const attrs = [{ name: 'commonName', value: 'localhost' }];
  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 7, value: '127.0.0.1' }
  ];
  if (IP_LOCALE !== '127.0.0.1') {
    altNames.push({ type: 7, value: IP_LOCALE });
  }

  const pems = await Promise.resolve(selfsigned.generate(attrs, {
    keySize: 2048,
    days: 365,
    algorithm: 'sha256',
    extensions: [{ name: 'subjectAltName', altNames }]
  }));

  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  // API REST 1: Elenco tracce .mp3 in public/audio/bgm/
  app.get('/api/bgm', (req, res) => {
    try {
      const files = fs.readdirSync(BGM_DIR)
        .filter(f => f.toLowerCase().endsWith('.mp3'))
        .map(filename => ({
          filename,
          url: `audio/bgm/${encodeURIComponent(filename)}`,
          label: filename.replace(/\.mp3$/i, '').replace(/[_-]+/g, ' ')
        }));
      res.json({ tracks: files });
    } catch (err) {
      res.status(500).json({ tracks: [], error: 'Errore lettura cartella BGM' });
    }
  });

  // API REST 2: Classifica persistente Single Player
  app.get('/api/scores', (req, res) => {
    res.json({ scores: readLeaderboard() });
  });

  app.post('/api/scores', (req, res) => {
    const rawNick = (req.body.nickname || 'PLAYER').toString().trim().slice(0, 16);
    const nickname = rawNick.length > 0 ? rawNick.toUpperCase() : 'PLAYER';
    const score = Math.max(0, parseInt(req.body.score, 10) || 0);

    const newEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      nickname,
      score,
      date: new Date().toLocaleString('it-IT', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      })
    };

    const allScores = readLeaderboard();
    allScores.push(newEntry);
    allScores.sort((a, b) => b.score - a.score);
    writeLeaderboard(allScores);

    const playerRank = allScores.findIndex(item => item.id === newEntry.id) + 1;

    res.json({
      entry: newEntry,
      rank: playerRank,
      totalPlayers: allScores.length,
      scores: allScores
    });
  });

  const server = https.createServer({
    key: pems.private,
    cert: pems.cert
  }, app);

  const io = new Server(server, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling']
  });

  let currentTargetPose = 'Six-Seven (67)';
  // Mantiene l'ordine di connessione (1° = Player 1, 2° = Player 2)
  const connectedMobiles = new Map();

  function reassignPlayerSlotsAndNotify() {
    let idx = 1;
    for (const [mobId, info] of connectedMobiles.entries()) {
      info.playerIndex = idx;
      const mobSocket = io.sockets.sockets.get(mobId);
      if (mobSocket && mobSocket.connected) {
        mobSocket.emit('player_assigned', { playerIndex: idx });
      }
      idx++;
    }
  }

  io.on('connection', (socket) => {
    const clientIp = socket.handshake.address.replace('::ffff:', '');
    console.log(`[+] Connessione Socket: ${socket.id} (IP: ${clientIp})`);

    socket.on('register_role', (role) => {
      socket.role = role;
      socket.join(role);

      if (role === 'mobile') {
        if (!connectedMobiles.has(socket.id)) {
          connectedMobiles.set(socket.id, {
            id: socket.id,
            ip: clientIp,
            connectedAt: new Date().toLocaleTimeString('it-IT'),
            playerIndex: connectedMobiles.size + 1
          });
        }
        reassignPlayerSlotsAndNotify();
        socket.emit('current_target_pose', currentTargetPose);

        io.to('pc').emit('mobile_devices_list', {
          devices: Array.from(connectedMobiles.values()),
          serverUrl: `https://${IP_LOCALE}:${PORT}/mobile.html`
        });
      } else if (role === 'pc') {
        socket.emit('mobile_devices_list', {
          devices: Array.from(connectedMobiles.values()),
          serverUrl: `https://${IP_LOCALE}:${PORT}/mobile.html`
        });
      }
    });

    socket.on('pc_scan_mobiles', () => {
      socket.role = 'pc';
      socket.join('pc');

      const mobileRoom = io.sockets.adapter.rooms.get('mobile');
      if (mobileRoom) {
        for (const mobId of mobileRoom) {
          const mobSocket = io.sockets.sockets.get(mobId);
          if (mobSocket && mobSocket.connected && !connectedMobiles.has(mobId)) {
            connectedMobiles.set(mobId, {
              id: mobId,
              ip: mobSocket.handshake.address.replace('::ffff:', ''),
              connectedAt: new Date().toLocaleTimeString('it-IT'),
              playerIndex: connectedMobiles.size + 1
            });
          }
        }
      }

      // Rimuove eventuali socket disconnessi
      for (const mobId of Array.from(connectedMobiles.keys())) {
        const s = io.sockets.sockets.get(mobId);
        if (!s || !s.connected) connectedMobiles.delete(mobId);
      }

      reassignPlayerSlotsAndNotify();
      const activeList = Array.from(connectedMobiles.values());

      activeList.forEach(info => {
        const mobSocket = io.sockets.sockets.get(info.id);
        if (mobSocket) {
          mobSocket.emit('paired_with_pc', {
            pcSocketId: socket.id,
            playerIndex: info.playerIndex
          });
        }
      });

      socket.emit('mobile_devices_list', {
        devices: activeList,
        serverUrl: `https://${IP_LOCALE}:${PORT}/mobile.html`,
        manualScan: true
      });
    });

    socket.on('update_target_pose', (targetPose) => {
      currentTargetPose = targetPose;
      io.to('mobile').emit('current_target_pose', targetPose);
    });

    socket.on('phone_motion', (data) => {
      const info = connectedMobiles.get(socket.id);
      const playerIndex = info ? info.playerIndex : 1;
      io.to('pc').emit('controller_update', {
        ...data,
        playerIndex,
        socketId: socket.id
      });
    });

    socket.on('disconnect', () => {
      if (connectedMobiles.has(socket.id)) {
        connectedMobiles.delete(socket.id);
        reassignPlayerSlotsAndNotify();
        io.to('pc').emit('mobile_devices_list', {
          devices: Array.from(connectedMobiles.values()),
          serverUrl: `https://${IP_LOCALE}:${PORT}/mobile.html`
        });
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n==================================================`);
    console.log(`⚡ AURA BATTLE SERVER HTTPS (SINGLE + 1v1 VERSUS) ⚡`);
    console.log(`--------------------------------------------------`);
    console.log(`🖥️  PC DISPLAY: https://localhost:${PORT}`);
    console.log(`📱 CONTROLLER: https://${IP_LOCALE}:${PORT}/mobile.html`);
    console.log(`==================================================\n`);
  });
}

startServer();