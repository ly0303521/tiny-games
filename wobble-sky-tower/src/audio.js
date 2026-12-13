// Procedural Web Audio API sound effects (zero external assets required)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone({ freq = 440, endFreq = null, type = 'sine', duration = 0.12, gain = 0.16, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise({ duration = 0.08, gain = 0.1, filterFreq = 1200, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.4, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);

    src.start(now);
  }

  rotate() {
    this.playTone({ freq: 520, endFreq: 740, type: 'triangle', duration: 0.065, gain: 0.11 });
  }

  drop() {
    this.playTone({ freq: 340, endFreq: 190, type: 'sine', duration: 0.09, gain: 0.12 });
  }

  impact(materialId = 'wood', intensity = 0.6) {
    const vol = Math.min(0.22, Math.max(0.04, intensity * 0.18));
    if (materialId === 'ice') {
      this.playTone({ freq: 1450 + Math.random() * 260, endFreq: 980, type: 'sine', duration: 0.11, gain: vol * 0.85 });
      this.playTone({ freq: 2150, endFreq: 1800, type: 'triangle', duration: 0.07, gain: vol * 0.45, delay: 0.01 });
    } else if (materialId === 'stone') {
      this.playTone({ freq: 135, endFreq: 68, type: 'triangle', duration: 0.14, gain: vol * 1.15 });
      this.playNoise({ duration: 0.09, gain: vol * 0.7, filterFreq: 420 });
    } else if (materialId === 'balloon') {
      this.playTone({ freq: 320, endFreq: 460, type: 'sine', duration: 0.12, gain: vol * 0.9 });
    } else if (materialId === 'gold') {
      this.playTone({ freq: 880, endFreq: 1180, type: 'sine', duration: 0.16, gain: vol * 0.85 });
      this.playTone({ freq: 1320, endFreq: 1760, type: 'triangle', duration: 0.14, gain: vol * 0.45, delay: 0.025 });
    } else {
      // Warm tactile wood clack
      this.playTone({ freq: 290 + Math.random() * 55, endFreq: 170, type: 'triangle', duration: 0.085, gain: vol });
      this.playNoise({ duration: 0.045, gain: vol * 0.55, filterFreq: 980 });
    }
  }

  glueStick() {
    this.playTone({ freq: 280, endFreq: 560, type: 'sine', duration: 0.14, gain: 0.15 });
    this.playTone({ freq: 440, endFreq: 680, type: 'triangle', duration: 0.12, gain: 0.11, delay: 0.05 });
  }

  settle(combo = 1) {
    const base = 523.25 * Math.pow(1.06, Math.min(8, combo - 1));
    this.playTone({ freq: base, type: 'triangle', duration: 0.13, gain: 0.13 });
    this.playTone({ freq: base * 1.25, type: 'sine', duration: 0.16, gain: 0.12, delay: 0.065 });
  }

  balloonPop() {
    this.playNoise({ duration: 0.06, gain: 0.18, filterFreq: 2200 });
    this.playTone({ freq: 660, endFreq: 1320, type: 'sine', duration: 0.12, gain: 0.14 });
    this.playTone({ freq: 990, endFreq: 1580, type: 'triangle', duration: 0.15, gain: 0.12, delay: 0.07 });
  }

  milestone() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'triangle', duration: 0.22, gain: 0.14, delay: idx * 0.075 });
    });
  }

  propUse() {
    this.playTone({ freq: 620, endFreq: 920, type: 'sine', duration: 0.1, gain: 0.13 });
    this.playTone({ freq: 880, endFreq: 1240, type: 'triangle', duration: 0.11, gain: 0.1, delay: 0.055 });
  }

  undo() {
    this.playTone({ freq: 720, endFreq: 380, type: 'sine', duration: 0.16, gain: 0.14 });
    this.playTone({ freq: 520, endFreq: 260, type: 'triangle', duration: 0.14, gain: 0.1, delay: 0.06 });
  }

  heartLost() {
    this.playTone({ freq: 310, endFreq: 150, type: 'sawtooth', duration: 0.22, gain: 0.11 });
    this.playTone({ freq: 220, endFreq: 110, type: 'triangle', duration: 0.24, gain: 0.12, delay: 0.09 });
  }

  gameOver() {
    const notes = [440, 392, 349.23, 261.63];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'triangle', duration: 0.26, gain: 0.13, delay: idx * 0.11 });
    });
  }
}

export const sound = new SoundEngine();
