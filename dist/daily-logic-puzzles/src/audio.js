(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;
    const ZIP_SCALE = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99, 880.0, 987.77, 1046.5];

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
            Math.max(40, opts.freqEnd),
            now + (opts.duration || 0.1)
          );
        }
        const vol = opts.volume || 0.12;
        gain.gain.setValueAtTime(0.0008, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + (opts.duration || 0.1));

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (opts.duration || 0.1) + 0.02);
      } catch (_) {}
    }

    return {
      unlock: function () { ensureCtx(); },
      isEnabled: function () { return enabled; },
      toggle: function () { enabled = !enabled; return enabled; },
      playTap: function () {
        playTone({ type: 'triangle', freq: 520, freqEnd: 680, duration: 0.055, volume: 0.09 });
      },
      playMarkX: function () {
        playTone({ type: 'sine', freq: 340, freqEnd: 260, duration: 0.045, volume: 0.07 });
      },
      playClear: function () {
        playTone({ type: 'sine', freq: 280, freqEnd: 210, duration: 0.05, volume: 0.065 });
      },
      playPlaceCrown: function () {
        playTone({ type: 'triangle', freq: 587.33, freqEnd: 880, duration: 0.1, volume: 0.13 });
        setTimeout(function () {
          playTone({ type: 'sine', freq: 1174.66, freqEnd: 1174.66, duration: 0.09, volume: 0.08 });
        }, 45);
      },
      playConflict: function () {
        playTone({ type: 'sawtooth', freq: 195, freqEnd: 135, duration: 0.14, volume: 0.09 });
      },
      playZipStep: function (stepIndex) {
        const idx = Math.min(ZIP_SCALE.length - 1, Math.max(0, stepIndex % ZIP_SCALE.length));
        const f = ZIP_SCALE[idx];
        playTone({ type: 'sine', freq: f, freqEnd: f * 1.03, duration: 0.06, volume: 0.09 });
      },
      playZipCheckpoint: function () {
        playTone({ type: 'triangle', freq: 659.25, freqEnd: 987.77, duration: 0.11, volume: 0.14 });
      },
      playZipBack: function () {
        playTone({ type: 'sine', freq: 390, freqEnd: 310, duration: 0.045, volume: 0.06 });
      },
      playHint: function () {
        playTone({ type: 'sine', freq: 523.25, freqEnd: 783.99, duration: 0.11, volume: 0.11 });
        setTimeout(function () {
          playTone({ type: 'triangle', freq: 1046.5, freqEnd: 1046.5, duration: 0.12, volume: 0.1 });
        }, 70);
      },
      playWin: function () {
        const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        chord.forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'triangle', freq: f, freqEnd: f * 1.01, duration: 0.22, volume: 0.13 });
          }, i * 70);
        });
      }
    };
  }

  const exported = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
