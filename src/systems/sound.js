// Basic sound manager using Web Audio API

export class Sound {
  constructor() {
    this.audioCtx = null;
    this.buffers = new Map();
    this.sounds = {
      jump: './jump.mp3',
      hit: './hit.mp3'
    };
  }

  async init() {
    // Create AudioContext on user gesture
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    // Preload sounds
    const promises = [];
    for (const [name, url] of Object.entries(this.sounds)) {
      promises.push(this._loadSound(name, url));
    }
    await Promise.all(promises);
  }

  async _loadSound(name, url) {
    if (!this.audioCtx) return;
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await this.audioCtx.decodeAudioData(arrayBuffer);
      this.buffers.set(name, audioBuffer);
    } catch (e) {
      console.error(`Failed to load sound: ${name}`, e);
    }
  }

  play(name, { volume = 1, rate = 1 } = {}) {
    if (!this.audioCtx || !this.buffers.has(name)) {
      return;
    }
    // Resume context if suspended
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }

    const source = this.audioCtx.createBufferSource();
    source.buffer = this.buffers.get(name);
    source.playbackRate.value = rate;

    const gainNode = this.audioCtx.createGain();
    gainNode.gain.value = volume;

    source.connect(gainNode);
    gainNode.connect(this.audioCtx.destination);
    source.start(0);
  }
}