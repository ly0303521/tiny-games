(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;
    const COMBO_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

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
        const now = ctx.currentTime;
        const dur = opts.duration || 0.1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = opts.type || 'sine';
        osc.frequency.setValueAtTime(opts.freq || 440, now);
        if (opts.freqEnd) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(35, opts.freqEnd), now + dur);
        }
        const vol = opts.volume || 0.12;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }

    function playSandNoise(duration, volume, centerFreq) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const sr = ctx.sampleRate || 44100;
        const len = Math.max(128, Math.floor(sr * duration));
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin((i / len) * Math.PI);
          data[i] = (Math.random() * 2 - 1) * env * Math.pow(1 - i / len, 0.7);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        if (typeof ctx.createBiquadFilter === 'function' && centerFreq) {
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(centerFreq, ctx.currentTime);
          filter.Q.setValueAtTime(1.1, ctx.currentTime);
          src.connect(filter);
          filter.connect(gain);
        } else {
          src.connect(gain);
        }

        gain.connect(ctx.destination);
        src.start();
      } catch (_) {}
    }

    return {
      unlock: function () { ensureCtx(); },
      isEnabled: function () { return enabled; },
      toggle: function () { enabled = !enabled; return enabled; },
      playButton: function () {
        playTone({ type: 'triangle', freq: 520, freqEnd: 760, duration: 0.055, volume: 0.09 });
      },
      playMove: function () {
        playTone({ type: 'sine', freq: 340, freqEnd: 410, duration: 0.032, volume: 0.055 });
      },
      playRotate: function () {
        playTone({ type: 'triangle', freq: 440, freqEnd: 690, duration: 0.065, volume: 0.085 });
      },
      playDissolve: function (isHardDrop) {
        playSandNoise(isHardDrop ? 0.19 : 0.14, isHardDrop ? 0.14 : 0.095, 2200);
        playTone({
          type: 'sine',
          freq: isHardDrop ? 210 : 180,
          freqEnd: 78,
          duration: isHardDrop ? 0.1 : 0.075,
          volume: isHardDrop ? 0.12 : 0.08
        });
      },
      playClearFlash: function (combo) {
        const idx = Math.min(COMBO_NOTES.length - 1, Math.max(0, (combo || 1) - 1));
        const f = COMBO_NOTES[idx];
        playTone({ type: 'sine', freq: f * 0.85, freqEnd: f * 1.15, duration: 0.14, volume: 0.1 });
      },
      playVaporize: function (combo) {
        const idx = Math.min(COMBO_NOTES.length - 1, Math.max(0, (combo || 1) - 1));
        const f = COMBO_NOTES[idx];
        playTone({ type: 'triangle', freq: f, freqEnd: f * 1.03, duration: 0.22, volume: 0.14 });
        setTimeout(function () {
          playTone({ type: 'sine', freq: f * 1.25, freqEnd: f * 1.5, duration: 0.18, volume: 0.11 });
        }, 45);
        playSandNoise(0.22, 0.12, 3400);
      },
      playBomb: function () {
        playSandNoise(0.32, 0.19, 950);
        playTone({ type: 'sawtooth', freq: 220, freqEnd: 48, duration: 0.28, volume: 0.16 });
        setTimeout(function () {
          playTone({ type: 'triangle', freq: 659.25, freqEnd: 1046.5, duration: 0.16, volume: 0.1 });
        }, 90);
      },
      playDangerTick: function () {
        playTone({ type: 'square', freq: 260, freqEnd: 220, duration: 0.06, volume: 0.05 });
      },
      playGameOver: function () {
        const notes = [392.0, 329.63, 261.63, 196.0];
        for (let i = 0; i < notes.length; i++) {
          (function (f, delay) {
            setTimeout(function () {
              playTone({ type: 'sawtooth', freq: f, freqEnd: f * 0.9, duration: 0.18, volume: 0.095 });
            }, delay);
          })(notes[i], i * 95);
        }
      }
    };
  }

  const exported = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.SandtrisFlow = root.SandtrisFlow || {};
    root.SandtrisFlow.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
