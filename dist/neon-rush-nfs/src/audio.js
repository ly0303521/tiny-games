(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;
    let engineNodes = null;
    let sirenTimer = 0;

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

    function ensureEngine() {
      const ctx = ensureCtx();
      if (!ctx) return null;
      if (engineNodes) return engineNodes;
      try {
        const oscMain = ctx.createOscillator();
        const oscSub = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        oscMain.type = 'sawtooth';
        oscSub.type = 'triangle';
        oscMain.frequency.setValueAtTime(65, ctx.currentTime);
        oscSub.frequency.setValueAtTime(32.5, ctx.currentTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(280, ctx.currentTime);
        filter.Q.setValueAtTime(2.5, ctx.currentTime);

        gain.gain.setValueAtTime(0.0001, ctx.currentTime);

        oscMain.connect(filter);
        oscSub.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        oscMain.start();
        oscSub.start();

        engineNodes = { oscMain: oscMain, oscSub: oscSub, filter: filter, gain: gain };
      } catch (_) {
        engineNodes = null;
      }
      return engineNodes;
    }

    function stopEngine() {
      if (!engineNodes || !audioCtx) return;
      try {
        engineNodes.gain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
      } catch (_) {}
    }

    function updateEngine(kmh, rpm, nitroActive, drifting, policeWarning, dt) {
      if (!enabled) {
        stopEngine();
        return;
      }
      const nodes = ensureEngine();
      if (!nodes || !audioCtx) return;
      try {
        const now = audioCtx.currentTime;
        const speedNorm = Math.min(1.3, Math.max(0, kmh / 320));
        const baseFreq = 56 + rpm * 135 + speedNorm * 48 + (nitroActive ? 42 : 0);
        nodes.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.045);
        nodes.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);
        nodes.filter.frequency.setTargetAtTime(
          260 + rpm * 720 + (nitroActive ? 680 : 0) + (drifting ? 220 : 0),
          now,
          0.06
        );
        const vol = kmh > 4 ? (0.042 + speedNorm * 0.032 + (nitroActive ? 0.025 : 0)) : 0.015;
        nodes.gain.gain.setTargetAtTime(vol, now, 0.06);

        if (policeWarning) {
          sirenTimer -= dt || 0.016;
          if (sirenTimer <= 0) {
            sirenTimer = 0.52;
            playTone({ type: 'sine', freq: 680, freqEnd: 940, duration: 0.24, volume: 0.045 });
            playTone({ type: 'sine', freq: 940, freqEnd: 680, duration: 0.24, volume: 0.04, delay: 0.24 });
          }
        }
      } catch (_) {}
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
          osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), now + dur);
        }
        const vol = opts.volume || 0.1;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }

    function playNoise(duration, volume, filterFreq) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const sr = ctx.sampleRate || 44100;
        const len = Math.max(1, Math.floor(sr * duration));
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        if (filterFreq && typeof ctx.createBiquadFilter === 'function') {
          const flt = ctx.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.setValueAtTime(filterFreq, ctx.currentTime);
          src.connect(flt);
          flt.connect(gain);
        } else {
          src.connect(gain);
        }
        gain.connect(ctx.destination);
        src.start();
      } catch (_) {}
    }

    function destroy() {
      if (engineNodes) {
        try {
          engineNodes.oscMain.stop();
          engineNodes.oscSub.stop();
        } catch (_) {}
        engineNodes = null;
      }
      if (audioCtx && typeof audioCtx.close === 'function') {
        try {
          audioCtx.close();
        } catch (_) {}
      }
      audioCtx = null;
    }

    return {
      unlock: function () { ensureCtx(); },
      isEnabled: function () { return enabled; },
      toggle: function () {
        enabled = !enabled;
        if (!enabled) stopEngine();
        return enabled;
      },
      updateEngine: updateEngine,
      stopEngine: stopEngine,
      destroy: destroy,
      playButton: function () {
        playTone({ type: 'triangle', freq: 540, freqEnd: 820, duration: 0.055, volume: 0.08 });
      },
      playBuy: function () {
        playTone({ type: 'triangle', freq: 523.25, freqEnd: 783.99, duration: 0.1, volume: 0.1 });
        playTone({ type: 'sine', freq: 783.99, freqEnd: 1046.5, duration: 0.15, volume: 0.1, delay: 0.07 });
      },
      playError: function () {
        playTone({ type: 'sawtooth', freq: 240, freqEnd: 150, duration: 0.12, volume: 0.08 });
      },
      playCountdown: function (val) {
        if (val <= 0) {
          playTone({ type: 'triangle', freq: 880, freqEnd: 1320, duration: 0.24, volume: 0.13 });
          playTone({ type: 'sawtooth', freq: 440, freqEnd: 660, duration: 0.24, volume: 0.07 });
        } else {
          playTone({ type: 'triangle', freq: 440, freqEnd: 420, duration: 0.14, volume: 0.11 });
        }
      },
      playNitro: function () {
        playNoise(0.28, 0.11, 1400);
        playTone({ type: 'sawtooth', freq: 220, freqEnd: 620, duration: 0.25, volume: 0.09 });
      },
      playGearShift: function () {
        playNoise(0.055, 0.04, 1800);
      },
      playDriftBoost: function () {
        playTone({ type: 'triangle', freq: 440, freqEnd: 980, duration: 0.18, volume: 0.1 });
        playNoise(0.14, 0.07, 1600);
      },
      playNearMiss: function (combo) {
        const pitch = 520 + Math.min(8, combo || 1) * 75;
        playNoise(0.09, 0.08, 1200);
        playTone({ type: 'sine', freq: pitch, freqEnd: pitch * 1.25, duration: 0.12, volume: 0.1 });
      },
      playCrash: function (heavy) {
        playNoise(heavy ? 0.28 : 0.15, heavy ? 0.16 : 0.1, 420);
        playTone({ type: 'sawtooth', freq: heavy ? 140 : 190, freqEnd: 42, duration: heavy ? 0.24 : 0.14, volume: 0.13 });
      },
      playTakedown: function () {
        playNoise(0.35, 0.18, 650);
        playTone({ type: 'sawtooth', freq: 260, freqEnd: 55, duration: 0.26, volume: 0.14 });
        playTone({ type: 'triangle', freq: 523.25, freqEnd: 1046.5, duration: 0.22, volume: 0.12, delay: 0.08 });
      },
      playCheckpoint: function () {
        playTone({ type: 'sine', freq: 659.25, freqEnd: 880, duration: 0.12, volume: 0.1 });
        playTone({ type: 'triangle', freq: 987.77, freqEnd: 1318.5, duration: 0.18, volume: 0.1, delay: 0.07 });
      },
      playFinish: function (isWin) {
        const notes = isWin ? [523.25, 659.25, 783.99, 1046.5, 1318.51] : [440, 392, 349.23, 293.66];
        for (let i = 0; i < notes.length; i++) {
          playTone({ type: 'triangle', freq: notes[i], freqEnd: notes[i] * 1.02, duration: 0.26, volume: 0.11, delay: i * 0.075 });
        }
      }
    };
  }

  const exported = { createAudio: createAudio };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
