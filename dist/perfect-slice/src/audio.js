(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;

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
        const vol = opts.volume || 0.12;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }

    function playFilteredNoise(duration, volume, freqStart, freqEnd) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const sr = ctx.sampleRate || 44100;
        const len = Math.max(1, Math.floor(sr * duration));
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 1.35);
          data[i] = (Math.random() * 2 - 1) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const now = ctx.currentTime;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        if (typeof ctx.createBiquadFilter === 'function' && freqStart) {
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.Q.setValueAtTime(1.8, now);
          filter.frequency.setValueAtTime(freqStart, now);
          if (freqEnd) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(120, freqEnd), now + duration);
          }
          src.connect(filter);
          filter.connect(gain);
        } else {
          src.connect(gain);
        }

        gain.connect(ctx.destination);
        src.start(now);
      } catch (_) {}
    }

    return {
      unlock: function () {
        ensureCtx();
      },
      isEnabled: function () {
        return enabled;
      },
      toggle: function () {
        enabled = !enabled;
        return enabled;
      },
      playButton: function () {
        playTone({ type: 'triangle', freq: 520, freqEnd: 760, duration: 0.055, volume: 0.09 });
      },
      playAimStart: function () {
        playTone({ type: 'sine', freq: 340, freqEnd: 460, duration: 0.04, volume: 0.05 });
      },
      playSlash: function () {
        // Crisp katana / sharp scissor slash: swept airy slice + metallic ring
        playFilteredNoise(0.14, 0.22, 4200, 900);
        playTone({ type: 'sine', freq: 2350, freqEnd: 880, duration: 0.13, volume: 0.09 });
        playTone({ type: 'triangle', freq: 1480, freqEnd: 520, duration: 0.09, volume: 0.07 });
      },
      playInvalid: function () {
        playTone({ type: 'triangle', freq: 210, freqEnd: 115, duration: 0.11, volume: 0.11 });
        playFilteredNoise(0.05, 0.06, 650, 260);
      },
      playCountTick: function (progress) {
        const f = 540 + (progress || 0) * 320;
        playTone({ type: 'sine', freq: f, freqEnd: f * 1.04, duration: 0.025, volume: 0.04 });
      },
      playPerfect: function () {
        // Sparkling crystalline diamond arpeggio
        const notes = [1046.5, 1318.51, 1567.98, 1975.53, 2349.32];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'sine',
            freq: notes[i],
            freqEnd: notes[i] * 1.005,
            duration: 0.28,
            volume: 0.11,
            delay: i * 0.055
          });
        }
      },
      playGreat: function () {
        const notes = [659.25, 880.0, 1174.66];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'triangle',
            freq: notes[i],
            freqEnd: notes[i] * 1.01,
            duration: 0.2,
            volume: 0.11,
            delay: i * 0.06
          });
        }
      },
      playPass: function () {
        const notes = [523.25, 659.25, 783.99];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'triangle',
            freq: notes[i],
            freqEnd: notes[i] * 1.01,
            duration: 0.18,
            volume: 0.1,
            delay: i * 0.065
          });
        }
      },
      playFail: function () {
        const notes = [330, 277.18, 220];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'sawtooth',
            freq: notes[i],
            freqEnd: notes[i] * 0.92,
            duration: 0.16,
            volume: 0.075,
            delay: i * 0.095
          });
        }
      },
      playDailyFinish: function () {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'triangle',
            freq: notes[i],
            freqEnd: notes[i] * 1.01,
            duration: 0.26,
            volume: 0.12,
            delay: i * 0.07
          });
        }
      }
    };
  }

  const exported = { createAudio: createAudio };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PerfectSlice = root.PerfectSlice || {};
    root.PerfectSlice.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
