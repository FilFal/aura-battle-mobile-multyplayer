// =================================================================
// CLASSE AUDIOMANAGER - Gestione SFX e Selezione Dinamica BGM
// =================================================================
class AudioManager {
  constructor() {
    this.sfxCombo = new Audio('audio/combo.mp3');
    this.sfxCombo.volume = 0.8;

    this.sfxTargetChange = new Audio('audio/target_change.mp3');
    this.sfxTargetChange.volume = 0.6;

    this.sfxGameOver = new Audio('audio/gameover.mp3');
    this.sfxGameOver.volume = 0.75;

    this.bgmPlayer = new Audio();
    this.bgmPlayer.loop = true;
    this.bgmPlayer.volume = 0.35;

    this.availableTracks = [];
    this.selectedTrack = null;
  }

  async loadBgmList() {
    try {
      const response = await fetch('/api/bgm');
      const data = await response.json();
      this.availableTracks = data.tracks || [];

      if (this.availableTracks.length > 0) {
        if (!this.selectedTrack) {
          this.selectTrack(this.availableTracks[0]);
        }
      } else {
        this.selectedTrack = null;
      }
      return this.availableTracks;
    } catch (err) {
      console.error('Errore nel recupero della lista BGM:', err);
      return [];
    }
  }

  selectTrack(trackObj) {
    this.selectedTrack = trackObj;
    if (trackObj && trackObj.url) {
      this.bgmPlayer.src = trackObj.url;
      this.bgmPlayer.load();
    }
  }

  playBGM() {
    if (!this.selectedTrack || !this.bgmPlayer.src) return;
    this.bgmPlayer.currentTime = 0;
    this.bgmPlayer.play().catch(err => console.log('BGM in attesa di interazione:', err));
  }

  stopBGM() {
    this.bgmPlayer.pause();
    this.bgmPlayer.currentTime = 0;
  }

  playCombo() {
    this._triggerSFX(this.sfxCombo);
  }

  playTargetChange() {
    this._triggerSFX(this.sfxTargetChange);
  }

  playGameOver() {
    this._triggerSFX(this.sfxGameOver);
  }

  _triggerSFX(audioObj) {
    audioObj.currentTime = 0;
    audioObj.play().catch(() => {});
  }
}