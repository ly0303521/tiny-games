(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;
    const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

    function ensureCtx() {
      if (!enabled) return null;
      if (!audioCtx) {
        try {
          if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
            audioCtx = wx.createWebAudioContext();
          } else if (typeof window !== 'undefined') {
            const Ctor = window.AudioContext || window.webkitAudioContext;
            if (Ctor) audioCtx = new Ctor();
          }
        } catch (_) {
          audioCtx = null;
        }
      }
      if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        try {
          audioCtx.resume();
        } catch (_) {}
      }
      return audioCtx;
    }

    function playTone(opts) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + (opts.delay || 0);
        const dur = opts.duration || 0.1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = opts.type || 'sine';
        osc.frequency.setValueAtTime(opts.freq || 440, now);
        if (opts.freqEnd) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + dur);
        }
        const vol = opts.volume || 0.11;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }

    function playNoise(duration, volume) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const sr = ctx.sampleRate || 44100;
        const len = Math.max(1, Math.floor(sr * duration));
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
      } catch (_) {}
    }

    return {
      unlock: function () { ensureCtx(); },
      isEnabled: function () { return enabled; },
      toggle: function () { enabled = !enabled; return enabled; },
      playButton: function () {
        playTone({ type: 'triangle', freq: 520, freqEnd: 780, duration: 0.055, volume: 0.09 });
      },
      playMirrorFlip: function (isSplitter) {
        playNoise(0.045, 0.045);
        playTone({ type: 'triangle', freq: 440, freqEnd: 880, duration: 0.085, volume: 0.11 });
        if (isSplitter) {
          playTone({ type: 'sine', freq: 880, freqEnd: 1320, duration: 0.11, volume: 0.08, delay: 0.025 });
        }
      },
      playTargetLit: function (count) {
        const idx = Math.min(SCALE.length - 1, Math.max(0, (count || 1) - 1));
        const f = SCALE[idx];
        playTone({ type: 'sine', freq: f, freqEnd: f * 1.03, duration: 0.16, volume: 0.11 });
        playTone({ type: 'triangle', freq: f * 1.5, freqEnd: f * 1.52, duration: 0.14, volume: 0.06, delay: 0.03 });
      },
      playLocked: function () {
        playTone({ type: 'square', freq: 280, freqEnd: 220, duration: 0.07, volume: 0.06 });
      },
      playHint: function () {
        playTone({ type: 'sine', freq: 784, freqEnd: 1046.5, duration: 0.12, volume: 0.11 });
        playTone({ type: 'triangle', freq: 1174.66, freqEnd: 1567.98, duration: 0.18, volume: 0.1, delay: 0.07 });
      },
      playLaserFire: function () {
        playTone({ type: 'sawtooth', freq: 920, freqEnd: 340, duration: 0.075, volume: 0.07 });
        playNoise(0.04, 0.035);
      },
      playHitAbsorb: function () {
        playTone({ type: 'sawtooth', freq: 210, freqEnd: 72, duration: 0.16, volume: 0.12 });
        playNoise(0.08, 0.06);
      },
      playReflectPing: function () {
        playTone({ type: 'triangle', freq: 740, freqEnd: 1120, duration: 0.09, volume: 0.11 });
        playTone({ type: 'sine', freq: 1120, freqEnd: 740, duration: 0.11, volume: 0.09, delay: 0.055 });
      },
      playExitPair: function (pairNum) {
        const idx = ((pairNum || 1) - 1) % SCALE.length;
        const f = SCALE[idx];
        playTone({ type: 'sine', freq: f * 0.85, freqEnd: f, duration: 0.11, volume: 0.1 });
        playTone({ type: 'triangle', freq: f * 1.25, freqEnd: f * 1.32, duration: 0.14, volume: 0.09, delay: 0.05 });
      },
      playAtomPlace: function (stateCode) {
        if (stateCode === 1) {
          playTone({ type: 'sine', freq: 380, freqEnd: 680, duration: 0.09, volume: 0.11 });
        } else if (stateCode === 2) {
          playTone({ type: 'triangle', freq: 520, freqEnd: 410, duration: 0.055, volume: 0.07 });
        } else {
          playTone({ type: 'sine', freq: 340, freqEnd: 240, duration: 0.05, volume: 0.06 });
        }
      },
      playWin: function () {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        for (let i = 0; i < notes.length; i++) {
          playTone({ type: 'triangle', freq: notes[i], freqEnd: notes[i] * 1.015, duration: 0.26, volume: 0.12, delay: i * 0.065 });
        }
      },
      playRevealShow: function (perfect) {
        const notes = perfect
          ? [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51]
          : [392.0, 493.88, 587.33, 783.99];
        for (let i = 0; i < notes.length; i++) {
          playTone({ type: 'sine', freq: notes[i], freqEnd: notes[i] * 1.02, duration: 0.24, volume: 0.11, delay: i * 0.075 });
        }
      }
    };
  }

  const exported = { createAudio: createAudio };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
