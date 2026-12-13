(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;
    // Pentatonic frequencies for addictive ascending combo pops!
    const COMBO_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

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
            Math.max(30, opts.freqEnd),
            now + (opts.duration || 0.12)
          );
        }
        const vol = opts.volume || 0.15;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (opts.duration || 0.12));

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (opts.duration || 0.12) + 0.02);
      } catch (_) {}
    }

    function playNoise(duration, volume) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const sampleRate = ctx.sampleRate || 44100;
        const length = Math.floor(sampleRate * duration);
        const buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        }
        const src = ctx.createBufferSource();
        src.buffer = buffer;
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
        playTone({ type: 'triangle', freq: 520, freqEnd: 760, duration: 0.07, volume: 0.12 });
      },
      playGrab: function () {
        playTone({ type: 'sine', freq: 260, freqEnd: 440, duration: 0.07, volume: 0.12 });
      },
      playSlingshot: function (power) {
        const k = Math.min(1, power || 0.5);
        playTone({ type: 'triangle', freq: 180 + k * 140, freqEnd: 560 + k * 280, duration: 0.13, volume: 0.16 });
      },
      playImpact: function (intensity) {
        const k = Math.min(1, intensity || 0.5);
        playTone({ type: 'sine', freq: 140 + k * 60, freqEnd: 65, duration: 0.09, volume: 0.12 + k * 0.1 });
      },
      playCombo: function (comboCount) {
        const idx = Math.min(COMBO_SCALE.length - 1, Math.max(0, (comboCount || 1) - 1));
        const f = COMBO_SCALE[idx];
        playTone({ type: 'triangle', freq: f, freqEnd: f * 1.15, duration: 0.11, volume: 0.16 });
      },
      playSquish: function (intensity) {
        const k = Math.min(1, intensity || 0.5);
        playTone({ type: 'sine', freq: 180 + k * 90, freqEnd: 310 + k * 120, duration: 0.08, volume: 0.08 + k * 0.06 });
      },
      playPatBackpack: function (combo) {
        const base = COMBO_SCALE[Math.min(COMBO_SCALE.length - 1, (combo || 1) - 1)];
        playTone({ type: 'triangle', freq: base * 0.65, freqEnd: base, duration: 0.09, volume: 0.16 });
      },
      playPokePhone: function () {
        playTone({ type: 'square', freq: 720, freqEnd: 1020, duration: 0.07, volume: 0.08 });
      },
      playSeatSnap: function () {
        playTone({ type: 'triangle', freq: 587, freqEnd: 880, duration: 0.09, volume: 0.16 });
        setTimeout(function () {
          playTone({ type: 'sine', freq: 880, freqEnd: 1175, duration: 0.14, volume: 0.16 });
        }, 65);
      },
      playLoveMerge: function () {
        [659, 880, 1046, 1318].forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'sine', freq: f, freqEnd: f * 1.04, duration: 0.14, volume: 0.14 });
          }, i * 50);
        });
      },
      playGarlicAura: function () {
        playTone({ type: 'sawtooth', freq: 210, freqEnd: 130, duration: 0.25, volume: 0.11 });
        playNoise(0.22, 0.09);
      },
      playFeverStart: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'sawtooth', freq: f, freqEnd: f * 1.03, duration: 0.14, volume: 0.11 });
          }, i * 55);
        });
      },
      playCoffeeSpill: function () {
        playNoise(0.26, 0.2);
        playTone({ type: 'sawtooth', freq: 420, freqEnd: 105, duration: 0.28, volume: 0.14 });
      },
      playAlight: function () {
        playTone({ type: 'sine', freq: 659, freqEnd: 659, duration: 0.09, volume: 0.14 });
        setTimeout(function () {
          playTone({ type: 'sine', freq: 988, freqEnd: 1175, duration: 0.15, volume: 0.15 });
        }, 75);
      },
      playDoorBeep: function (urgent) {
        playTone({
          type: 'square',
          freq: urgent ? 1220 : 960,
          freqEnd: urgent ? 1220 : 960,
          duration: urgent ? 0.08 : 0.12,
          volume: urgent ? 0.1 : 0.075
        });
      },
      playDoorClamp: function () {
        playTone({ type: 'sawtooth', freq: 185, freqEnd: 115, duration: 0.2, volume: 0.18 });
        setTimeout(function () {
          playTone({ type: 'sawtooth', freq: 160, freqEnd: 92, duration: 0.26, volume: 0.18 });
        }, 145);
      },
      playPerkPick: function () {
        [587, 784, 1175].forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'triangle', freq: f, freqEnd: f * 1.03, duration: 0.14, volume: 0.15 });
          }, i * 65);
        });
      },
      playDepartWin: function () {
        const notes = [523, 659, 784, 1046];
        notes.forEach(function (f, i) {
          setTimeout(function () {
            playTone({ type: 'triangle', freq: f, freqEnd: f * 1.02, duration: 0.18, volume: 0.15 });
          }, i * 80);
        });
      },
      playStationChime: function () {
        playTone({ type: 'sine', freq: 659, freqEnd: 659, duration: 0.14, volume: 0.11 });
        setTimeout(function () {
          playTone({ type: 'sine', freq: 523, freqEnd: 523, duration: 0.22, volume: 0.11 });
        }, 145);
      }
    };
  }

  const exported = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.MetroGame = root.MetroGame || {};
    root.MetroGame.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
