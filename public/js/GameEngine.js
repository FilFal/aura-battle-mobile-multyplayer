// =================================================================
// CLASSE GAMEENGINE - Single Player + Sfida Multiplayer 1 vs 1
// =================================================================
class GameEngine {
  constructor() {
    this.socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity
    });

    this.audio = new AudioManager();
    this.webcam = new WebcamManager(640, 480);
    this.threeVFX = new ThreeEffectsEngine('three-container', 860, 640);

    // Punteggi differenziati per difficoltà fisica
    this.poseConfig = {
      'Siuuu':              { basePoints: 150, tier: 'ALTA' },
      'Calmo nel caos':     { basePoints: 150, tier: 'ALTA' },
      'Six-Seven (67)':     { basePoints: 130, tier: 'MEDIA-ALTA' },
      'Floor Move / Emote': { basePoints: 130, tier: 'MEDIA-ALTA' },
      'Aura Walk':          { basePoints: 115, tier: 'MEDIA' },
      'Mewing':             { basePoints: 100, tier: 'BASE' },
      'Double Biceps':      { basePoints: 100, tier: 'BASE' },
      'Il Mezzo Sorriso':   { basePoints: 100, tier: 'BASE' }
    };

    this.poses = Object.keys(this.poseConfig);

    // Dati sensori separati per Player 1 (1° connesso) e Player 2 (2° connesso)
    this.connectedDevices = [];
    this.phoneDataP1 = { x: 0, y: 0, z: 0, magnitude: 0, gesture: 'RIPOSO' };
    this.phoneDataP2 = { x: 0, y: 0, z: 0, magnitude: 0, gesture: 'RIPOSO' };

    // Stati: 'START' | 'PLAY' | 'GAMEOVER' | 'VERSUS_PLAY' | 'VERSUS_GAMEOVER'
    this.gameState = 'START';
    this.gameTimer = 30;
    this.targetPose = '';
    this.targetCooldownTimer = 0;
    this.COOLDOWN_DURATION = 35;

    // Sistema Combo Esponenziale (finestra 2,5 secondi)
    this.COMBO_STEPS = [1, 2, 3, 5, 8, 10];
    this.COMBO_WINDOW_MS = 2500;
    this.poseAssignedAt = 0;

    // Stato Single Player
    this.playerNickname = 'PLAYER';
    this.score = 0;
    this.holdCounter = 0;
    this.comboStepIndex = 0;
    this.comboPulseScale = 1.0;
    this.comboBannerTimer = 0;

    // Stato Sfida 1 vs 1 (Player 1 vs Player 2)
    this.p1State = this._createFreshPlayerState('PLAYER 1');
    this.p2State = this._createFreshPlayerState('PLAYER 2');
    this.versusBannerText = '';
    this.versusBannerColor = '#FFE600';
    this.versusBannerTimer = 0;

    // Classifica persistente Single Player (/api/scores)
    this.allScores = [];
    this.lastSavedEntryId = null;
    this.currentPlayerRank = null;

    this.popups = [];
    this.screenShake = 0;
    this.timerInterval = null;
  }

  _createFreshPlayerState(name) {
    return {
      name,
      score: 0,
      holdCounter: 0,
      comboStepIndex: 0,
      comboPulseScale: 1.0
    };
  }

  get isControllerConnected() {
    return this.connectedDevices.length >= 1;
  }

  get isVersusReady() {
    return this.connectedDevices.length >= 2;
  }

  get currentMultiplier() {
    return this.COMBO_STEPS[this.comboStepIndex];
  }

  async init() {
    const canvas = createCanvas(640, 480);
    canvas.parent('canvas-container');

    this.threeVFX.init();
    this.webcam.init();

    await this.refreshBgmTracks();
    await this.fetchLeaderboard();
    this._setupSocketEvents();
  }

  _setupSocketEvents() {
    this.socket.on('connect', () => {
      this.socket.emit('register_role', 'pc');
      this._updatePcBadge(true, 'PC: CONNESSO AL SERVER');
    });

    this.socket.on('disconnect', () => {
      this._updatePcBadge(false, 'PC: DISCONNESSO');
    });

    this.socket.on('connect_error', () => {
      this._updatePcBadge(false, 'PC: ERRORE RETE/HTTPS');
    });

    this.socket.on('mobile_devices_list', (payload) => {
      this.connectedDevices = payload.devices || [];
      const serverUrl = payload.serverUrl || '';

      this._updateStartScreenUI();

      if (this.connectedDevices.length >= 2) {
        this._updatePcBadge(true, `PC + 2 MOBILE (1vs1 PRONTO!)`);
      } else if (this.connectedDevices.length === 1) {
        this._updatePcBadge(true, `PC + 1 MOBILE PRONTO`);
      } else {
        this._updatePcBadge(true, 'PC OK | NESSUN MOBILE');
      }

      if (payload.manualScan) {
        const body = document.getElementById('scanResultBody');
        if (this.connectedDevices.length > 0) {
          const listHtml = this.connectedDevices.map(d =>
            `<li>📱 <b>PLAYER ${d.playerIndex || 1}</b> — ID: <code>${d.id}</code> (IP: ${d.ip}) — Connesso alle ${d.connectedAt}</li>`
          ).join('');
          const modeHint = this.connectedDevices.length >= 2
            ? `<p style="color:#00E5FF; font-weight:bold;">⚔️ 2 SMARTPHONE RILEVATI: Modalità SFIDA 1 vs 1 sbloccata!</p>`
            : `<p style="color:#FFE600;">💡 Collega un secondo smartphone per sbloccare anche la SFIDA 1 vs 1.</p>`;
          body.innerHTML = `
            <p style="color:#00E5FF; font-weight:bold;">✅ DISPOSITIVI RILEVATI (${this.connectedDevices.length}):</p>
            <ul>${listHtml}</ul>
            ${modeHint}
          `;
        } else {
          body.innerHTML = `
            <p style="color:#E60012; font-weight:bold;">⚠️ NESSUNO SMARTPHONE TROVATO SUL SERVER.</p>
            <p>Collega gli smartphone allo stesso Wi-Fi/Hotspot del PC e apri:</p>
            <div class="url-box">${serverUrl}</div>
            <p style="font-size:1rem; color:#CCC;">Accetta l'avviso HTTPS sui telefoni, poi ripremi <b>CERCA SMARTPHONE</b>.</p>
          `;
        }
      }
    });

    this.socket.on('controller_update', (data) => {
      const pIdx = data.playerIndex || 1;
      if (pIdx === 1) {
        this.phoneDataP1 = data;
      } else if (pIdx === 2) {
        this.phoneDataP2 = data;
      }

      if (this.connectedDevices.length === 0) {
        this.connectedDevices = [{ id: data.socketId || 'p1', playerIndex: pIdx }];
        this._updatePcBadge(true, 'PC + MOBILE PRONTI');
        this._updateStartScreenUI();
      }

      if (this.gameState === 'PLAY') {
        this._processSinglePlayerMovement();
      } else if (this.gameState === 'VERSUS_PLAY') {
        this._processVersusMovement();
      }
    });
  }

  _updatePcBadge(connected, text) {
    const badge = document.getElementById('pcStatusBadge');
    if (!badge) return;
    badge.innerText = text;
    if (connected) badge.classList.add('connected');
    else badge.classList.remove('connected');
  }

  _updateStartScreenUI() {
    const overlay = document.getElementById('startOverlayPanel');
    const waitMsg = document.getElementById('waitMobileMsg');
    const nickGroup = document.getElementById('nicknameFormGroup');
    const goActions = document.getElementById('gameOverActions');
    const vsActions = document.getElementById('versusOverActions');
    const vsStatus = document.getElementById('versusStatusText');
    const btnVs = document.getElementById('btnStartVersus');

    if (overlay) overlay.style.display = (this.gameState === 'START') ? 'flex' : 'none';
    if (goActions) goActions.style.display = (this.gameState === 'GAMEOVER') ? 'flex' : 'none';
    if (vsActions) vsActions.style.display = (this.gameState === 'VERSUS_GAMEOVER') ? 'flex' : 'none';

    if (this.gameState === 'START') {
      if (this.isControllerConnected) {
        if (waitMsg) waitMsg.style.display = 'none';
        if (nickGroup) nickGroup.style.display = 'flex';
      } else {
        if (waitMsg) waitMsg.style.display = 'block';
        if (nickGroup) nickGroup.style.display = 'none';
      }

      if (vsStatus && btnVs) {
        if (this.isVersusReady) {
          vsStatus.innerText = '⚔️ 2 SMARTPHONE PRONTI (P1 SINISTRA vs P2 DESTRA)';
          vsStatus.classList.add('ready');
          btnVs.disabled = false;
        } else {
          vsStatus.innerText = `⚔️ SFIDA 1 vs 1: COLLEGA 2 SMARTPHONE (${this.connectedDevices.length}/2)`;
          vsStatus.classList.remove('ready');
          btnVs.disabled = true;
        }
      }
    }
  }

  scanForMobiles() {
    const body = document.getElementById('scanResultBody');
    body.innerHTML = `<p style="color:#FFE600;">⏳ Registrazione PC e ricerca smartphone in corso...</p>`;
    toggleModal('scanModal', true);

    if (!this.socket.connected) {
      this.socket.connect();
      setTimeout(() => {
        this.socket.emit('register_role', 'pc');
        this.socket.emit('pc_scan_mobiles');
      }, 500);
    } else {
      this.socket.emit('register_role', 'pc');
      this.socket.emit('pc_scan_mobiles');
    }
  }

  // =================================================================
  // MUSICA DI BACKGROUND & CLASSIFICA SINGLE PLAYER
  // =================================================================
  async refreshBgmTracks() {
    const tracks = await this.audio.loadBgmList();
    const listEl = document.getElementById('bgmTrackList');
    const activeTag = document.getElementById('activeBgmLabel');

    if (activeTag) {
      activeTag.innerText = this.audio.selectedTrack
        ? `🎵 BGM ATTIVA: ${this.audio.selectedTrack.label.toUpperCase()}`
        : '🎵 BGM: NESSUN FILE .MP3 IN audio/bgm/';
    }

    if (!listEl) return;
    if (tracks.length === 0) {
      listEl.innerHTML = `<li style="color:#E60012; padding:10px;">Nessun file .mp3 trovato nella cartella <code>public/audio/bgm/</code>.</li>`;
      return;
    }

    listEl.innerHTML = '';
    tracks.forEach(track => {
      const li = document.createElement('li');
      const isSelected = this.audio.selectedTrack && this.audio.selectedTrack.filename === track.filename;
      li.className = `bgm-item ${isSelected ? 'selected' : ''}`;
      li.innerHTML = `
        <span>🎶 ${track.label.toUpperCase()}</span>
        <span>${isSelected ? '✅ SELEZIONATA' : 'SELEZIONA'}</span>
      `;
      li.onclick = () => {
        this.audio.selectTrack(track);
        this.refreshBgmTracks();
      };
      listEl.appendChild(li);
    });
  }

  async fetchLeaderboard() {
    try {
      const res = await fetch('/api/scores');
      const data = await res.json();
      this.allScores = data.scores || [];
    } catch (err) {
      console.error('Errore fetch classifica:', err);
    }
  }

  async saveCurrentScoreToFile() {
    try {
      const res = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: this.playerNickname,
          score: this.score
        })
      });
      const data = await res.json();
      this.allScores = data.scores || [];
      this.lastSavedEntryId = data.entry ? data.entry.id : null;
      this.currentPlayerRank = data.rank || null;
    } catch (err) {
      console.error('Errore salvataggio punteggio su file:', err);
    }
  }

  openFullLeaderboardModal() {
    const tbody = document.getElementById('fullLeaderboardBody');
    if (!tbody) return;

    if (this.allScores.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;">Nessuna partita registrata.</td></tr>`;
      toggleModal('leaderboardModal', true);
      return;
    }

    tbody.innerHTML = this.allScores.map((item, idx) => {
      const isCurrent = (item.id === this.lastSavedEntryId);
      return `
        <tr id="${isCurrent ? 'currentPlayerRow' : ''}" class="${isCurrent ? 'current-player-row' : ''}">
          <td>#${idx + 1}</td>
          <td>${this._escapeHtml(item.nickname)} ${isCurrent ? '◀ TU' : ''}</td>
          <td>${item.score}</td>
          <td style="font-size:0.95rem;">${item.date || '-'}</td>
        </tr>
      `;
    }).join('');

    toggleModal('leaderboardModal', true);

    setTimeout(() => {
      const currentRow = document.getElementById('currentPlayerRow');
      if (currentRow) {
        currentRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  }

  _escapeHtml(str) {
    return str.replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  // =================================================================
  // AVVIO PARTITA: MODALITÀ SINGLE PLAYER
  // =================================================================
  startGame() {
    if (!this.isControllerConnected) return;

    const nickInput = document.getElementById('nicknameInput');
    const rawNick = nickInput ? nickInput.value.trim() : '';
    this.playerNickname = rawNick.length > 0 ? rawNick.toUpperCase() : 'PLAYER';

    this.score = 0;
    this.comboStepIndex = 0;
    this.comboPulseScale = 1.0;
    this.comboBannerTimer = 0;
    this.gameTimer = 30;
    this.targetCooldownTimer = 0;
    this.lastSavedEntryId = null;
    this.currentPlayerRank = null;
    this.gameState = 'PLAY';

    this._updateStartScreenUI();
    this.audio.playBGM();
    this._selectNextPose();

    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(async () => {
      if (this.gameState === 'PLAY') {
        this.gameTimer--;
        if (this.gameTimer <= 0) {
          clearInterval(this.timerInterval);
          this.audio.stopBGM();
          this.audio.playGameOver();
          await this.saveCurrentScoreToFile();
          this.gameState = 'GAMEOVER';
          this._updateStartScreenUI();
        }
      } else {
        this.audio.stopBGM();
        clearInterval(this.timerInterval);
      }
    }, 1000);
  }

  // =================================================================
  // AVVIO PARTITA: MODALITÀ SFIDA 1 CONTRO 1 (PLAYER 1 vs PLAYER 2)
  // =================================================================
  startVersusGame() {
    if (!this.isVersusReady) {
      this.scanForMobiles();
      return;
    }

    this.p1State = this._createFreshPlayerState('PLAYER 1');
    this.p2State = this._createFreshPlayerState('PLAYER 2');
    this.versusBannerTimer = 0;
    this.gameTimer = 30;
    this.targetCooldownTimer = 0;
    this.gameState = 'VERSUS_PLAY';

    this._updateStartScreenUI();
    this.audio.playBGM();
    this._selectNextPose();

    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (this.gameState === 'VERSUS_PLAY') {
        this.gameTimer--;
        if (this.gameTimer <= 0) {
          clearInterval(this.timerInterval);
          this.audio.stopBGM();
          this.audio.playGameOver();
          // Fine partita 1 vs 1: NON salva su leaderboard.json
          this.gameState = 'VERSUS_GAMEOVER';
          this._updateStartScreenUI();
        }
      } else {
        this.audio.stopBGM();
        clearInterval(this.timerInterval);
      }
    }, 1000);
  }

  returnToStart() {
    this.gameState = 'START';
    this._updateStartScreenUI();
  }

  // =================================================================
  // LOGICA MOVIMENTI: SINGLE PLAYER
  // =================================================================
  _processSinglePlayerMovement() {
    if (this.targetCooldownTimer > 0) return;

    if (this.phoneDataP1.gesture === this.targetPose || this.phoneDataP1.gesture === 'IMPATTO') {
      this.holdCounter++;

      if (this.holdCounter > 12) {
        const isFastEnough = (Date.now() - this.poseAssignedAt) <= this.COMBO_WINDOW_MS;

        if (isFastEnough) {
          if (this.comboStepIndex < this.COMBO_STEPS.length - 1) {
            this.comboStepIndex++;
          }
        } else {
          this.comboStepIndex = 0;
        }

        const mult = this.currentMultiplier;
        const basePts = this.poseConfig[this.targetPose]?.basePoints || 100;
        const earnedPoints = basePts * mult;

        this.score += earnedPoints;
        this.screenShake = mult >= 5 ? 26 : 18;

        if (mult >= 2) {
          this.comboPulseScale = 2.1;
          this.comboBannerTimer = 55;
        }

        this.threeVFX.triggerComboExplosion(this.phoneDataP1.gesture, 0);
        this.audio.playCombo();

        const popupLabel = mult >= 2 ? `+${earnedPoints} PT (x${mult} COMBO!)` : `+${earnedPoints} PT!`;
        const popupColor = mult >= 5 ? '#00E5FF' : '#FFE600';
        this._addPopup(popupLabel, width / 2, height / 3, popupColor);

        this.targetCooldownTimer = this.COOLDOWN_DURATION;
      }
    } else {
      this.holdCounter = max(0, this.holdCounter - 0.3);
    }
  }

  // =================================================================
  // LOGICA MOVIMENTI: SFIDA 1 CONTRO 1 (PRIMO CHE COMPLETA PRENDE PUNTI)
  // =================================================================
  _processVersusMovement() {
    if (this.targetCooldownTimer > 0) return;

    // Aggiorna barra caricamento Player 1 (metà sinistra)
    if (this.phoneDataP1.gesture === this.targetPose || this.phoneDataP1.gesture === 'IMPATTO') {
      this.p1State.holdCounter++;
    } else {
      this.p1State.holdCounter = max(0, this.p1State.holdCounter - 0.3);
    }

    // Aggiorna barra caricamento Player 2 (metà destra)
    if (this.phoneDataP2.gesture === this.targetPose || this.phoneDataP2.gesture === 'IMPATTO') {
      this.p2State.holdCounter++;
    } else {
      this.p2State.holdCounter = max(0, this.p2State.holdCounter - 0.3);
    }

    // Il primo che supera la soglia (12) vince il round della mossa
    if (this.p1State.holdCounter > 12) {
      this._awardVersusRound(this.p1State, this.p2State, 1, this.phoneDataP1.gesture);
    } else if (this.p2State.holdCounter > 12) {
      this._awardVersusRound(this.p2State, this.p1State, 2, this.phoneDataP2.gesture);
    }
  }

  _awardVersusRound(winnerState, loserState, playerNum, gestureName) {
    const isFastEnough = (Date.now() - this.poseAssignedAt) <= this.COMBO_WINDOW_MS;

    if (isFastEnough) {
      if (winnerState.comboStepIndex < this.COMBO_STEPS.length - 1) {
        winnerState.comboStepIndex++;
      }
    } else {
      winnerState.comboStepIndex = 0;
    }

    // Regola 1vs1: la combo dell'avversario, se presente, si resetta a x1
    const opponentHadCombo = loserState.comboStepIndex > 0;
    loserState.comboStepIndex = 0;
    loserState.comboPulseScale = 1.0;

    const mult = this.COMBO_STEPS[winnerState.comboStepIndex];
    const basePts = this.poseConfig[this.targetPose]?.basePoints || 100;
    const earnedPoints = basePts * mult;

    winnerState.score += earnedPoints;
    this.screenShake = mult >= 5 ? 26 : 18;

    if (mult >= 2) {
      winnerState.comboPulseScale = 2.1;
      this.versusBannerText = opponentHadCombo
        ? `⚡ P${playerNum} COMBO x${mult}! (COMBO AVVERSARIO SPEZZATA!) ⚡`
        : `⚡ PLAYER ${playerNum} — COMBO x${mult} ATTIVA! ⚡`;
      this.versusBannerColor = playerNum === 1 ? '#FFE600' : '#00E5FF';
      this.versusBannerTimer = 55;
    } else if (opponentHadCombo) {
      this.versusBannerText = `💥 P${playerNum} SPEZZA LA COMBO DI P${playerNum === 1 ? 2 : 1}! 💥`;
      this.versusBannerColor = '#FF6A00';
      this.versusBannerTimer = 45;
    }

    // Esplosione 3D posizionata sulla metà campo del vincitore (-5.6 per P1, +5.6 per P2)
    const originX = playerNum === 1 ? -5.6 : 5.6;
    this.threeVFX.triggerComboExplosion(gestureName, originX);
    this.audio.playCombo();

    const popupX = playerNum === 1 ? width * 0.25 : width * 0.75;
    const popupColor = playerNum === 1 ? '#FFE600' : '#00E5FF';
    const popupLabel = mult >= 2 ? `+${earnedPoints} PT (x${mult}!)` : `+${earnedPoints} PT!`;
    this._addPopup(popupLabel, popupX, height * 0.42, popupColor);

    this.targetCooldownTimer = this.COOLDOWN_DURATION;
  }

  _selectNextPose() {
    this.holdCounter = 0;
    this.p1State.holdCounter = 0;
    this.p2State.holdCounter = 0;

    const candidates = this.poses.filter(p => p !== this.targetPose);
    this.targetPose = random(candidates);
    this.poseAssignedAt = Date.now();

    this.socket.emit('update_target_pose', this.targetPose);
    this.audio.playTargetChange();
  }

  // =================================================================
  // CICLO DI RENDERING PRINCIPALE P5.JS + THREE.JS
  // =================================================================
  draw() {
    push();
    if (this.screenShake > 0) {
      translate(random(-this.screenShake, this.screenShake), random(-this.screenShake, this.screenShake));
      this.screenShake *= 0.85;
      if (this.screenShake < 0.5) this.screenShake = 0;
    }

    background(10);
    this.webcam.drawMirrored();
    this.threeVFX.update(this.gameState, this.phoneDataP1.gesture, this.phoneDataP2.gesture);

    if (this.gameState === 'PLAY') {
      if (this.targetCooldownTimer === 0 && this.comboStepIndex > 0) {
        if (Date.now() - this.poseAssignedAt > this.COMBO_WINDOW_MS) {
          this.comboStepIndex = 0;
        }
      }
      if (this.targetCooldownTimer > 0) {
        this.targetCooldownTimer--;
        if (this.targetCooldownTimer === 0) this._selectNextPose();
      }
      this._drawSinglePlayerHUD();
    }
    else if (this.gameState === 'VERSUS_PLAY') {
      if (this.targetCooldownTimer === 0) {
        const elapsed = Date.now() - this.poseAssignedAt;
        if (elapsed > this.COMBO_WINDOW_MS) {
          this.p1State.comboStepIndex = 0;
          this.p2State.comboStepIndex = 0;
        }
      }
      if (this.targetCooldownTimer > 0) {
        this.targetCooldownTimer--;
        if (this.targetCooldownTimer === 0) this._selectNextPose();
      }
      this._drawVersusHUD();
    }
    else if (this.gameState === 'GAMEOVER') {
      this._drawGameOverPodium();
    }
    else if (this.gameState === 'VERSUS_GAMEOVER') {
      this._drawVersusVictoryScreen();
    }

    this._updateAndDrawPopups();
    pop();
  }

  // =================================================================
  // HUD: SINGLE PLAYER
  // =================================================================
  _drawSinglePlayerHUD() {
    const currentPoseInfo = this.poseConfig[this.targetPose] || { basePoints: 100 };

    push();
    translate(20, 20);
    shearX(-0.2);
    fill(16, 16, 16, 235);
    rect(0, 0, 315, 62);
    fill(230, 0, 18);
    rect(0, 0, 12, 62);
    shearX(0.2);
    textAlign(LEFT, CENTER);

    if (this.targetCooldownTimer > 0) {
      fill(255, 230, 0);
      textSize(22);
      text('NEXT MOVE COMING...', 24, 31);
    } else {
      fill(255);
      textSize(22);
      text(`${this.targetPose.toUpperCase()}`, 24, 22);
      fill(255, 230, 0);
      textSize(16);
      const potentialPts = currentPoseInfo.basePoints * this.currentMultiplier;
      text(`${currentPoseInfo.basePoints} PT`, 24, 46);
    }
    pop();

    push();
    translate(width - 250, 20);
    shearX(-0.2);
    fill(255, 230, 0);
    rect(0, 0, 230, 82);
    fill(0);
    rect(5, 5, 220, 72);
    shearX(0.2);
    fill(255, 230, 0);
    textSize(17);
    textAlign(LEFT, CENTER);
    text(`PLAYER: ${this.playerNickname}`, 15, 18);
    fill(255);
    textSize(20);
    text(`TIME: ${this.gameTimer}s | SCORE: ${this.score}`, 15, 41);
    fill(0, 229, 255);
    textSize(18);
    text(`GESTO: ${this.phoneDataP1.gesture}`, 15, 64);
    pop();

    if (this.currentMultiplier >= 2) {
      this._drawComboBadgeAt(width - 295, 62, this.comboStepIndex, this.comboPulseScale, true);
      this.comboPulseScale = lerp(this.comboPulseScale, 1.0, 0.14);
    }

    if (this.comboBannerTimer > 0) {
      this.comboBannerTimer--;
      this._drawBanner(`⚡ COMBO x${this.currentMultiplier} ATTIVA! PUNTI MOLTIPLICATI! ⚡`, '#FFE600', this.comboBannerTimer, 112);
    }

    push();
    translate(width / 2 - 150, height - 35);
    shearX(-0.3);
    fill(0, 200);
    rect(-5, -5, 310, 20);
    const progress = map(this.holdCounter, 0, 12, 0, 300, true);
    fill(230, 0, 18);
    rect(0, 0, progress, 10);
    pop();
  }

  // =================================================================
  // HUD: SFIDA 1 CONTRO 1 (SPLIT SCREEN P1 SINISTRA vs P2 DESTRA)
  // =================================================================
  _drawVersusHUD() {
    const currentPoseInfo = this.poseConfig[this.targetPose] || { basePoints: 100 };

    // Linea divisoria centrale stilizzata tra metà sinistra (P1) e metà destra (P2)
    push();
    stroke(255, 255, 255, 90);
    strokeWeight(2);
    drawingContext.setLineDash([10, 8]);
    line(width / 2, 74, width / 2, height - 55);
    drawingContext.setLineDash([]);
    pop();

    // 1. FINESTRA SUPERIORE CENTRALE: TIMER & MOSSA TARGET
    push();
    translate(width / 2, 34);
    shearX(-0.18);
    fill(10, 10, 10, 245);
    stroke('#FFE600');
    strokeWeight(3);
    rect(-165, -26, 330, 52);
    shearX(0.18);
    noStroke();
    textAlign(CENTER, CENTER);

    if (this.targetCooldownTimer > 0) {
      fill('#FFE600');
      textSize(22);
      text(`⏱️ ${this.gameTimer}s  |  NEXT MOVE...`, 0, 0);
    } else {
      fill('#FFE600');
      textSize(20);
      text(`⏱️ ${this.gameTimer}s  •  TARGET: ${this.targetPose.toUpperCase()}`, 0, -9);
      fill(255);
      textSize(14);
      text(`VALORE BASE: ${currentPoseInfo.basePoints} PT`, 0, 12);
    }
    pop();

    // 2. SEZIONE PLAYER 1 (IN ALTO A SINISTRA — TEMA ROSSO CREMISI #E60012)
    push();
    translate(12, 72);
    shearX(-0.15);
    fill('#E60012');
    rect(0, 0, 210, 74);
    fill(12, 12, 12, 235);
    rect(5, 4, 200, 66);
    shearX(0.15);
    textAlign(LEFT, CENTER);
    fill('#FFE600');
    textSize(18);
    text('◀ PLAYER 1', 14, 17);
    fill(255);
    textSize(22);
    text(`SCORE: ${this.p1State.score}`, 14, 39);
    fill('#FF8A8A');
    textSize(15);
    text(`GESTO: ${this.phoneDataP1.gesture}`, 14, 59);
    pop();

    // Badge Combo P1 (accanto al riquadro P1)
    if (this.p1State.comboStepIndex >= 1) {
      this._drawComboBadgeAt(258, 109, this.p1State.comboStepIndex, this.p1State.comboPulseScale, true);
      this.p1State.comboPulseScale = lerp(this.p1State.comboPulseScale, 1.0, 0.14);
    }

    // 3. SEZIONE PLAYER 2 (IN ALTO A DESTRA — TEMA CIANO ELETTRICO #00E5FF)
    push();
    translate(width - 222, 72);
    shearX(-0.15);
    fill('#00E5FF');
    rect(0, 0, 210, 74);
    fill(12, 12, 12, 235);
    rect(5, 4, 200, 66);
    shearX(0.15);
    textAlign(RIGHT, CENTER);
    fill('#00E5FF');
    textSize(18);
    text('PLAYER 2 ▶', 196, 17);
    fill(255);
    textSize(22);
    text(`SCORE: ${this.p2State.score}`, 196, 39);
    fill('#99F3FF');
    textSize(15);
    text(`GESTO: ${this.phoneDataP2.gesture}`, 196, 59);
    pop();

    // Badge Combo P2 (accanto al riquadro P2)
    if (this.p2State.comboStepIndex >= 1) {
      this._drawComboBadgeAt(width - 258, 109, this.p2State.comboStepIndex, this.p2State.comboPulseScale, false);
      this.p2State.comboPulseScale = lerp(this.p2State.comboPulseScale, 1.0, 0.14);
    }

    // Banner centrale attivazione/rottura combo
    if (this.versusBannerTimer > 0) {
      this.versusBannerTimer--;
      this._drawBanner(this.versusBannerText, this.versusBannerColor, this.versusBannerTimer, 168);
    }

    // 4. DUE BARRE DI CARICAMENTO IN BASSO (SINISTRA = P1, DESTRA = P2)
    // Barra Player 1
    push();
    translate(25, height - 38);
    shearX(-0.25);
    fill(0, 210);
    stroke('#E60012');
    strokeWeight(2);
    rect(0, 0, 260, 18);
    noStroke();
    const prog1 = map(this.p1State.holdCounter, 0, 12, 0, 254, true);
    fill('#E60012');
    rect(3, 3, prog1, 12);
    shearX(0.25);
    fill(255);
    textSize(13);
    textAlign(LEFT, CENTER);
    text('CARICA P1', 6, -9);
    pop();

    // Barra Player 2
    push();
    translate(width - 285, height - 38);
    shearX(-0.25);
    fill(0, 210);
    stroke('#00E5FF');
    strokeWeight(2);
    rect(0, 0, 260, 18);
    noStroke();
    const prog2 = map(this.p2State.holdCounter, 0, 12, 0, 254, true);
    fill('#00E5FF');
    rect(3, 3, prog2, 12);
    shearX(0.25);
    fill(255);
    textSize(13);
    textAlign(RIGHT, CENTER);
    text('CARICA P2', 254, -9);
    pop();
  }

  _drawComboBadgeAt(x, y, stepIdx, pulseScale, isP1Theme) {
    const mult = this.COMBO_STEPS[stepIdx];
    const isMax = (stepIdx === this.COMBO_STEPS.length - 1);
    const heartbeat = 1.0 + 0.08 * sin(frameCount * 0.25);
    const finalScale = pulseScale * heartbeat;

    let timeRatio = 1.0;
    if (this.targetCooldownTimer === 0) {
      const elapsed = Date.now() - this.poseAssignedAt;
      timeRatio = constrain(1.0 - (elapsed / this.COMBO_WINDOW_MS), 0, 1);
    }

    push();
    translate(x, y);
    scale(finalScale * 0.88);
    rotate(isP1Theme ? -0.10 : 0.10);

    shearX(-0.2);
    fill(isMax ? '#FFE600' : (isP1Theme ? '#E60012' : '#0088AA'));
    stroke(255);
    strokeWeight(3);
    rect(-40, -30, 80, 60);

    noStroke();
    fill(0, 180);
    rect(-34, 18, 68, 5);
    fill(isMax ? '#E60012' : '#FFE600');
    rect(-34, 18, 68 * timeRatio, 5);

    shearX(0.2);
    fill(0);
    textFont('Permanent Marker');
    textSize(28);
    textAlign(CENTER, CENTER);
    text(`x${mult}`, 2, -4);

    fill(isMax ? '#000' : '#FFE600');
    text(`x${mult}`, 0, -6);

    fill(isMax ? '#000' : '#FFFFFF');
    textFont('Bebas Neue');
    textSize(12);
    text(isMax ? 'MAX!' : 'COMBO', 0, 11);
    pop();
  }

  _drawBanner(message, colorHex, timerVal, posY) {
    const alpha = map(timerVal, 0, 55, 0, 255);
    push();
    translate(width / 2, posY);
    rotate(-0.02);
    shearX(-0.25);
    fill(16, 16, 16, alpha * 0.92);
    stroke(red(colorHex), green(colorHex), blue(colorHex), alpha);
    strokeWeight(3);
    rect(-185, -17, 370, 34);
    shearX(0.25);

    fill(red(colorHex), green(colorHex), blue(colorHex), alpha);
    noStroke();
    textFont('Bebas Neue');
    textSize(20);
    textAlign(CENTER, CENTER);
    text(message, 0, 0);
    pop();
  }

  // =================================================================
  // SCHERMATA FINE PARTITA: SINGLE PLAYER (PODIO TOP 3)
  // =================================================================
  _drawGameOverPodium() {
    fill(10, 10, 10, 242);
    rect(0, 0, width, height);

    push();
    translate(width / 2, 52);
    rotate(-0.03);
    shearX(-0.2);
    fill(230, 0, 18);
    rect(-180, -24, 360, 48);
    shearX(0.2);
    fill(255);
    textFont('Bebas Neue');
    textSize(34);
    textAlign(CENTER, CENTER);
    text('TOP 3 HALL OF FAME', 0, 0);
    pop();

    const top1 = this.allScores[0] || null;
    const top2 = this.allScores[1] || null;
    const top3 = this.allScores[2] || null;

    const baseY = 345;
    const podiumSteps = [
      { rank: 2, entry: top2, label: '2° PLACE', x: 110, w: 130, h: 95,  color: '#FFFFFF' },
      { rank: 1, entry: top1, label: '1° PLACE', x: 255, w: 140, h: 145, color: '#FFE600' },
      { rank: 3, entry: top3, label: '3° PLACE', x: 410, w: 120, h: 65,  color: '#E60012' }
    ];

    podiumSteps.forEach(step => {
      const topY = baseY - step.h;
      const isCurrentOnPodium = step.entry && step.entry.id === this.lastSavedEntryId;

      push();
      fill(16, 16, 16);
      stroke(step.color);
      strokeWeight(4);
      beginShape();
      vertex(step.x, baseY);
      vertex(step.x, topY);
      vertex(step.x + step.w - 14, topY - 10);
      vertex(step.x + step.w, baseY);
      endShape(CLOSE);

      fill(255);
      noStroke();
      textFont('Bebas Neue');
      textSize(20);
      textAlign(CENTER, CENTER);
      text(step.label, step.x + step.w / 2 - 5, topY + 24);

      push();
      translate(step.x + step.w / 2 - 5, topY - 34);
      if (isCurrentOnPodium) {
        const pulseScale = 1.0 + 0.16 * sin(frameCount * 0.18);
        scale(pulseScale);
        fill(255, 230, 0);
        stroke(230, 0, 18);
        strokeWeight(3);
      } else {
        fill(step.color);
        noStroke();
      }

      if (step.entry) {
        textFont('Bebas Neue');
        textSize(19);
        text(step.entry.nickname, 0, -14);
        textFont('Permanent Marker');
        textSize(24);
        text(step.entry.score, 0, 10);
      } else {
        textFont('Permanent Marker');
        textSize(24);
        text('-', 0, 0);
      }
      pop();
      pop();
    });

    fill(255);
    noStroke();
    textFont('Bebas Neue');
    textSize(23);
    textAlign(CENTER, CENTER);
    const rankText = this.currentPlayerRank
      ? `POSIZIONE IN CLASSIFICA TOTALE: #${this.currentPlayerRank} SU ${this.allScores.length}`
      : '';
    text(`${this.playerNickname} — PUNTEGGIO: ${this.score}   |   ${rankText}`, width / 2, 385);
  }

  // =================================================================
  // SCHERMATA FINE PARTITA: SFIDA 1 vs 1 (STILE ALL-OUT ATTACK / VERSUS)
  // =================================================================
  _drawVersusVictoryScreen() {
    fill(8, 8, 8, 245);
    rect(0, 0, width, height);

    const s1 = this.p1State.score;
    const s2 = this.p2State.score;

    let headline = 'PAREGGIO!';
    let accentColor = '#FFE600';
    let subText = 'EQUILIBRIO ASSOLUTO SUL CAMPO DI BATTAGLIA!';

    if (s1 > s2) {
      headline = 'VITTORIA PLAYER 1!';
      accentColor = '#E60012';
      subText = `PLAYER 1 DOMINA LA SFIDA CON +${s1 - s2} PUNTI DI VANTAGGIO!`;
    } else if (s2 > s1) {
      headline = 'VITTORIA PLAYER 2!';
      accentColor = '#00E5FF';
      subText = `PLAYER 2 DOMINA LA SFIDA CON +${s2 - s1} PUNTI DI VANTAGGIO!`;
    }

    // Raggi diagonali dinamici stile All-Out Attack Persona 5
    push();
    translate(width / 2, height / 2);
    rotate(frameCount * 0.005);
    noStroke();
    fill(red(accentColor), green(accentColor), blue(accentColor), 35);
    for (let i = 0; i < 8; i++) {
      rotate(TWO_PI / 8);
      triangle(0, 0, 500, -45, 500, 45);
    }
    pop();

    // Banner Titolo Proclamazione Vincitore
    push();
    translate(width / 2, 82);
    const titlePulse = 1.0 + 0.05 * sin(frameCount * 0.15);
    scale(titlePulse);
    rotate(-0.04);
    shearX(-0.22);
    fill(accentColor);
    stroke(255);
    strokeWeight(4);
    rect(-235, -36, 470, 72);
    shearX(0.22);

    noStroke();
    fill(0);
    textFont('Permanent Marker');
    textSize(42);
    textAlign(CENTER, CENTER);
    text(headline, 4, 2);

    fill(s2 > s1 || s1 === s2 ? '#000000' : '#FFFFFF');
    text(headline, 0, -2);
    pop();

    // Card Confronto Player 1 (Sinistra)
    push();
    translate(175, 255);
    rotate(-0.03);
    shearX(-0.12);
    fill(s1 >= s2 ? '#E60012' : '#222');
    stroke(s1 > s2 ? '#FFE600' : '#666');
    strokeWeight(s1 > s2 ? 5 : 2);
    rect(-115, -75, 230, 150);
    fill(12, 12, 12);
    rect(-107, -67, 214, 134);
    shearX(0.12);

    noStroke();
    textAlign(CENTER, CENTER);
    fill('#E60012');
    textFont('Bebas Neue');
    textSize(28);
    text('PLAYER 1', 0, -40);

    fill(s1 > s2 ? '#FFE600' : '#FFFFFF');
    textFont('Permanent Marker');
    textSize(44);
    text(s1, 0, 8);

    fill('#AAA');
    textFont('Bebas Neue');
    textSize(18);
    text(s1 > s2 ? '👑 WINNER' : (s1 === s2 ? 'DRAW' : '2° POSTO'), 0, 48);
    pop();

    // VS centrale
    push();
    translate(width / 2, 255);
    rotate(-0.1);
    fill('#FFE600');
    stroke(0);
    strokeWeight(6);
    textFont('Permanent Marker');
    textSize(46);
    textAlign(CENTER, CENTER);
    text('VS', 0, 0);
    pop();

    // Card Confronto Player 2 (Destra)
    push();
    translate(width - 175, 255);
    rotate(0.03);
    shearX(-0.12);
    fill(s2 >= s1 ? '#00E5FF' : '#222');
    stroke(s2 > s1 ? '#FFE600' : '#666');
    strokeWeight(s2 > s1 ? 5 : 2);
    rect(-115, -75, 230, 150);
    fill(12, 12, 12);
    rect(-107, -67, 214, 134);
    shearX(0.12);

    noStroke();
    textAlign(CENTER, CENTER);
    fill('#00E5FF');
    textFont('Bebas Neue');
    textSize(28);
    text('PLAYER 2', 0, -40);

    fill(s2 > s1 ? '#FFE600' : '#FFFFFF');
    textFont('Permanent Marker');
    textSize(44);
    text(s2, 0, 8);

    fill('#AAA');
    textFont('Bebas Neue');
    textSize(18);
    text(s2 > s1 ? '👑 WINNER' : (s1 === s2 ? 'DRAW' : '2° POSTO'), 0, 48);
    pop();

    // Sottotitolo esito
    fill(255);
    noStroke();
    textFont('Bebas Neue');
    textSize(22);
    textAlign(CENTER, CENTER);
    text(subText, width / 2, 372);
  }

  _addPopup(txt, x, y, colorHex) {
    this.popups.push({ text: txt, x, y, color: colorHex, scale: 2.0, life: 255 });
  }

  _updateAndDrawPopups() {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.scale = lerp(p.scale, 1.0, 0.2);
      p.life -= 8;
      push();
      translate(p.x, p.y);
      scale(p.scale);
      rotate(-0.08);
      textFont('Permanent Marker');
      textSize(30);
      textAlign(CENTER, CENTER);
      fill(0, p.life);
      text(p.text, 4, 4);
      fill(red(p.color), green(p.color), blue(p.color), p.life);
      text(p.text, 0, 0);
      pop();
      if (p.life <= 0) this.popups.splice(i, 1);
    }
  }
}

// =================================================================
// ISTANZA GLOBALE & HOOK P5.JS
// =================================================================
let gameApp;

function setup() {
  gameApp = new GameEngine();
  gameApp.init();
}

function draw() {
  if (gameApp) gameApp.draw();
}

function toggleModal(modalId, show) {
  const el = document.getElementById(modalId);
  if (el) el.style.display = show ? 'flex' : 'none';
}