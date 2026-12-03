// =================================================================
// CLASSE MOBILECONTROLLER - Fix Attivazione Sensori + Slot P1/P2
// =================================================================
class MobileController {
  constructor() {
    this.socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity
    });

    this.startBtn = document.getElementById('startBtn');
    this.statusDiv = document.getElementById('status');
    this.targetDisplay = document.getElementById('targetDisplay');
    this.sensorAlert = document.getElementById('sensorAlert');
    this.gestureLive = document.getElementById('gestureLive');
    this.accelLive = document.getElementById('accelLive');

    this.sensorsActive = false;
    this.receivedFirstEvent = false;
    this.currentTargetPose = 'Six-Seven (67)';
    this.playerIndex = 1;

    // Filtro EMA
    this.smoothX = 0;
    this.smoothY = 0;
    this.smoothZ = 0;
    this.ALPHA = 0.20;

    // Storico campionature
    this.magHistory = [];
    this.HIST_SIZE = 8;
  }

  init() {
    // Controllo immediato protocollo HTTPS (necessario per DeviceMotionEvent)
    if (!window.isSecureContext) {
      const httpsUrl = `https://${window.location.host}${window.location.pathname}`;
      this._showAlert(
        `⚠️ CONNESSIONE NON SICURA (HTTP)! I sensori motion funzionano solo in HTTPS.<br>` +
        `Apri questo indirizzo: <b>${httpsUrl}</b>`
      );
    }

    this.socket.on('connect', () => {
      this.socket.emit('register_role', 'mobile');
      this._updateRoleUI();
    });

    this.socket.on('disconnect', () => {
      if (this.statusDiv) {
        this.statusDiv.innerText = 'Stato: Disconnesso (riconnessione...)';
        this.statusDiv.style.color = '#E60012';
      }
    });

    this.socket.on('player_assigned', (data) => {
      this.playerIndex = (data && data.playerIndex) ? data.playerIndex : 1;
      this._updateRoleUI();
    });

    this.socket.on('paired_with_pc', (data) => {
      if (data && data.playerIndex) this.playerIndex = data.playerIndex;
      this._updateRoleUI(true);
    });

    this.socket.on('current_target_pose', (target) => {
      this.currentTargetPose = target;
      if (this.targetDisplay) {
        this.targetDisplay.innerText = `🎯 OBIETTIVO: ${target.toUpperCase()}`;
      }
    });

    if (this.startBtn) {
      this.startBtn.addEventListener('click', () => this.requestAndStartSensors());
    }
  }

  _updateRoleUI(paired = false) {
    const sideLabel = this.playerIndex === 1 ? 'SINISTRA' : 'DESTRA';
    const color = this.playerIndex === 1 ? '#FFE600' : '#00E5FF';

    if (this.statusDiv) {
      this.statusDiv.innerText = paired
        ? `🔗 PLAYER ${this.playerIndex} (${sideLabel}) ABBINATO!`
        : `🎮 SEI PLAYER ${this.playerIndex} (LATO ${sideLabel})`;
      this.statusDiv.style.color = color;
    }

    if (this.sensorsActive && this.startBtn) {
      this.startBtn.innerText = `PLAYER ${this.playerIndex} — SENSORI ATTIVI ⚡`;
      this.startBtn.style.background = color;
      this.startBtn.style.color = '#000';
    }
  }

  _showAlert(htmlMsg) {
    if (!this.sensorAlert) return;
    this.sensorAlert.style.display = 'block';
    this.sensorAlert.innerHTML = htmlMsg;
  }

  _hideAlert() {
    if (!this.sensorAlert) return;
    this.sensorAlert.style.display = 'none';
  }

  requestAndStartSensors() {
    this._hideAlert();

    if (!window.isSecureContext) {
      const httpsUrl = `https://${window.location.host}${window.location.pathname}`;
      this._showAlert(`⚠️ Apri la pagina in <b>HTTPS</b> per sbloccare l'accelerometro:<br><b>${httpsUrl}</b>`);
      return;
    }

    if (typeof DeviceMotionEvent === 'undefined') {
      this._showAlert('⚠️ Il tuo browser non supporta <code>DeviceMotionEvent</code>. Usa Chrome su Android o Safari su iOS.');
      return;
    }

    // iOS 13+ richiede requestPermission() direttamente dentro il gesto utente (click)
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission()
        .then((response) => {
          if (response === 'granted') {
            this._startMotionListener();
          } else {
            this._showAlert(
              '⚠️ Permesso sensori negato da iOS.<br>' +
              'Chiudi completamente Safari (swipe verso l’alto), riapri la pagina e tocca <b>Consenti</b>.'
            );
          }
        })
        .catch((err) => {
          this._showAlert(`⚠️ Errore richiesta permessi iOS: ${err.message || err}`);
        });
    } else {
      // Android Chrome / altri browser
      this._startMotionListener();
    }
  }

  _startMotionListener() {
    if (this.sensorsActive) return;

    let lastEmitTime = 0;
    let lastUiTime = 0;
    const EMIT_INTERVAL_MS = 40; // 25 Hz

    const handleMotion = (event) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc || (acc.x === null && acc.y === null && acc.z === null)) return;

      this.receivedFirstEvent = true;
      this._hideAlert();

      this.smoothX = this.smoothX + this.ALPHA * ((acc.x || 0) - this.smoothX);
      this.smoothY = this.smoothY + this.ALPHA * ((acc.y || 0) - this.smoothY);
      this.smoothZ = this.smoothZ + this.ALPHA * ((acc.z || 0) - this.smoothZ);

      const magnitude = Math.sqrt(
        this.smoothX * this.smoothX +
        this.smoothY * this.smoothY +
        this.smoothZ * this.smoothZ
      );

      this.magHistory.push(magnitude);
      if (this.magHistory.length > this.HIST_SIZE) this.magHistory.shift();

      const dynEnergy = Math.abs(magnitude - 9.81);
      const magVariance = Math.max(...this.magHistory) - Math.min(...this.magHistory);

      const gestureDetected = this._classifyGesture(
        this.smoothX, this.smoothY, this.smoothZ,
        magnitude, dynEnergy, magVariance
      );

      const now = Date.now();

      // Aggiorna telemetria UI sullo smartphone a 10 Hz
      if (now - lastUiTime >= 100) {
        lastUiTime = now;
        if (this.gestureLive) this.gestureLive.innerText = `GESTO: ${gestureDetected}`;
        if (this.accelLive) {
          this.accelLive.innerText = `X: ${this.smoothX.toFixed(1)} | Y: ${this.smoothY.toFixed(1)} | Z: ${this.smoothZ.toFixed(1)}`;
        }
      }

      // Invio pacchetto al server a 25 Hz
      if (now - lastEmitTime >= EMIT_INTERVAL_MS) {
        lastEmitTime = now;
        this.socket.emit('phone_motion', {
          x: this.smoothX.toFixed(2),
          y: this.smoothY.toFixed(2),
          z: this.smoothZ.toFixed(2),
          magnitude: magnitude.toFixed(2),
          gesture: gestureDetected
        });
      }
    };

    window.addEventListener('devicemotion', handleMotion, true);

    this.sensorsActive = true;
    this._updateRoleUI();

    // Watchdog: verifica dopo 1.5s se l'hardware sta effettivamente inviando dati
    setTimeout(() => {
      if (!this.receivedFirstEvent) {
        this._showAlert(
          '⚠️ Nessun dato ricevuto dall’accelerometro!<br>' +
          '• <b>Android (Chrome):</b> Tocca l’icona accanto all’URL &rarr; <i>Autorizzazioni</i> &rarr; attiva <b>Sensori di movimento</b>.<br>' +
          '• <b>iPhone (Safari):</b> Verifica che il telefono non sia in Risparmio Energetico estremo e ricarica la pagina.'
        );
      }
    }, 1500);
  }

  _classifyGesture(x, y, z, mag, dynEnergy, variance) {
    const scores = {};

    // A. Mosse Statiche
    if (dynEnergy < 1.8 && variance < 2.0) {
      if (Math.abs(mag - 9.81) < 1.2 && Math.abs(x) < 1.5 && Math.abs(y) < 2.2) {
        scores['Calmo nel caos'] = 0.90;
      }
      if (y > 6.2 && Math.abs(x) < 2.2) {
        scores['Mewing'] = 0.85;
      }
      if (Math.abs(x) > 5.2 && Math.abs(y) < 4.5) {
        scores['Double Biceps'] = 0.85;
      }
      if (Math.abs(x) >= 2.2 && Math.abs(x) <= 5.0 && y >= 4.2) {
        scores['Il Mezzo Sorriso'] = 0.80;
      }
    }

    // B. Mosse Dinamiche
    if (dynEnergy >= 1.2 || variance >= 1.5) {
      if (mag > 17.5 || (dynEnergy > 7.5 && Math.abs(z) > 5.0)) {
        scores['Siuuu'] = 0.95;
      }
      if ((Math.abs(z) >= 4.8 || Math.abs(x) >= 4.5) && variance >= 1.8 && mag < 17.0) {
        scores['Six-Seven (67)'] = 0.90;
      }
      if (Math.abs(z) > 4.0 && Math.abs(x) > 2.8 && !scores['Six-Seven (67)']) {
        scores['Floor Move / Emote'] = 0.80;
      }
      if (mag >= 10.2 && mag <= 14.5 && variance >= 1.2 && variance <= 3.8 && Math.abs(z) < 4.5) {
        scores['Aura Walk'] = 0.75;
      }
    }

    // C. Target Assist (+35%)
    if (scores[this.currentTargetPose] && scores[this.currentTargetPose] >= 0.30) {
      scores[this.currentTargetPose] += 0.35;
    }

    let bestGesture = 'RIPOSO';
    let maxScore = 0.45;

    for (const g in scores) {
      if (scores[g] > maxScore) {
        maxScore = scores[g];
        bestGesture = g;
      }
    }

    return bestGesture;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const controller = new MobileController();
  controller.init();
});