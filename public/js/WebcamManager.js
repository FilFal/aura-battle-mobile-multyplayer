// =================================================================
// CLASSE WEBCAMMANAGER - Cattura Video e Switch Multi-Webcam
// =================================================================
class WebcamManager {
  constructor(width = 640, height = 480) {
    this.width = width;
    this.height = height;
    this.capture = null;
    this.currentCameraId = null;
  }

  init() {
    this.capture = createCapture(VIDEO, () => {
      this.enumerateCameras();
    });
    this.capture.size(this.width, this.height);
    this.capture.hide();

    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', () => this.enumerateCameras());
    }
  }

  async enumerateCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      const wrapper = document.getElementById('cameraWrapper');
      const select = document.getElementById('cameraSelect');

      if (!wrapper || !select) return;

      if (videoDevices.length > 1) {
        if (!this.currentCameraId && this.capture && this.capture.elt && this.capture.elt.srcObject) {
          const tracks = this.capture.elt.srcObject.getVideoTracks();
          if (tracks.length > 0) {
            this.currentCameraId = tracks[0].getSettings().deviceId;
          }
        }

        select.innerHTML = '';
        videoDevices.forEach((device, idx) => {
          const opt = document.createElement('option');
          opt.value = device.deviceId;
          opt.text = device.label || `Webcam ${idx + 1}`;
          if (device.deviceId === this.currentCameraId) opt.selected = true;
          select.appendChild(opt);
        });
        wrapper.style.display = 'flex';
      } else {
        wrapper.style.display = 'none';
      }
    } catch (err) {
      console.error('Errore enumerazione webcam:', err);
    }
  }

  switchCamera(deviceId) {
    if (!deviceId || deviceId === this.currentCameraId) return;
    this.currentCameraId = deviceId;

    if (this.capture) {
      if (this.capture.elt && this.capture.elt.srcObject) {
        this.capture.elt.srcObject.getTracks().forEach(t => t.stop());
      }
      this.capture.remove();
    }

    this.capture = createCapture({
      video: {
        deviceId: { exact: deviceId },
        width: { ideal: this.width },
        height: { ideal: this.height }
      },
      audio: false
    });
    this.capture.size(this.width, this.height);
    this.capture.hide();
  }

  drawMirrored() {
    if (this.capture && this.capture.width > 0) {
      push();
      translate(this.width, 0);
      scale(-1, 1);
      image(this.capture, 0, 0, this.width, this.height);
      pop();
    }
  }
}