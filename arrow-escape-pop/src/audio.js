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
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = opts.type || 'sine';
        osc.frequency.setValueAtTime(opts.freq || 440, now);
        if (opts.freqEnd) {
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(35, opts.freqEnd),
            now + (opts.duration || 0.1)
          );
        }
        const vol = opts.volume || 0.13;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (opts.duration || 0.1));

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (opts.duration || 0.1) + 0.02);
      } catch (_) {}
    }

    function playNoise(duration, volume) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const sr = ctx.sampleRate || 44100;
        const len = Math.floor(sr * duration);
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.12, ctx.currentTime);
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
        playTone({ type: 'triangle', freq: 480, freqEnd: 720, duration: 0.06, volume: 0.1 });
      },
      playEscape: function (combo) {
        const idx = Math.min(COMBO_NOTES.length - 1, Math.max(0, (combo || 1) - 1));
        const f = COMBO_NOTES[idx];
        playTone({ type: 'triangle', freq: f * 0.72, freqEnd: f * 1.25, duration: 0.11, volume: 0.14 });
        playNoise(0.06, 0.05);
      },
      playBonk: function () {
        playTone({ type: 'sawtooth', freq: 185, freqEnd: 75, duration: 0.13, volume: 0.14 });
        playNoise(0.07, 0.08);
      },
      playFrozen: function () {
        playTone({ type: 'sine', freq: 1120, freqEnd: 920, duration: 0.08, volume: 0.09 });
      },
      playLocked: function () {
        playTone({ type: 'square', freq: 310, freqEnd: 240, duration: 0.08, volume: 0.08 });
      },
      playUnlock: function () {
        playTone({ type: 'triangle', freq: 659.25, freqEnd: 987.77, duration: 0.1, volume: 0.14 });
        setTimeout(function () {
          playTone({ type: 'sine', freq: 1318.51, freqEnd: 1567.98, duration: 0.14, volume: 0.13 });
        }, 65);
      },
      playIceCrack: function () {
        playNoise(0.14, 0.13);
        playTone({ type: 'triangle', freq: 1320, freqEnd: 680, duration: 0.12, volume: 0.11 });
      },
      playShatter: function () {
        playNoise(0.22, 0.18);
        playTone({ type: 'sawtooth', freq: 340, freqEnd: 65, duration: 0.22, volume: 0.15 });
      },
      playBomb: function () {
        playNoise(0.26, 0.2);
        playTone({ type: 'sawtooth', freq: 240, freqEnd: 52, duration: 0.28, volume: 0.17 });
      },
      playShuffle: function () {
        [440, 587, 784].forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'sine', freq: f, freqEnd: f * 1.15, duration: 0.09, volume: 0.1 });
          }, i * 55);
        });
      },
      playWin: function () {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'triangle', freq: f, freqEnd: f * 1.02, duration: 0.22, volume: 0.14 });
          }, i * 70);
        });
      },
      playFail: function () {
        [330, 262, 196].forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'sawtooth', freq: f, freqEnd: f * 0.9, duration: 0.18, volume: 0.11 });
          }, i * 105);
        });
      }
    };
  }

  const exported = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
