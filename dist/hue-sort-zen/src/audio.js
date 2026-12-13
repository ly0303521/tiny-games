(function (root) {
  function createAudio() {
    let audioCtx = null;
    let enabled = true;

    // Warm C-major / A-minor pentatonic scale across 2.5 octaves (marimba / harp range)
    const PENTATONIC = [
      261.63, // C4
      293.66, // D4
      329.63, // E4
      392.00, // G4
      440.00, // A4
      523.25, // C5
      587.33, // D5
      659.25, // E5
      783.99, // G5
      880.00, // A5
      1046.50, // C6
      1174.66, // D6
      1318.51 // E6
    ];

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

    // Soft marimba / harp voice: pure sine fundamental + gentle warm overtone
    function playChime(freq, opts) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const cfg = opts || {};
        const now = ctx.currentTime + (cfg.delay || 0);
        const dur = cfg.duration || 0.24;
        const vol = cfg.volume || 0.095;

        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = cfg.type || 'sine';
        osc1.frequency.setValueAtTime(freq, now);
        if (cfg.freqEnd) {
          osc1.frequency.exponentialRampToValueAtTime(Math.max(40, cfg.freqEnd), now + dur);
        }

        gain1.gain.setValueAtTime(0.0006, now);
        gain1.gain.linearRampToValueAtTime(vol, now + 0.007);
        gain1.gain.exponentialRampToValueAtTime(0.0006, now + dur);

        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + dur + 0.03);

        // Gentle marimba harmonic overtone
        if (cfg.harmonic !== false) {
          const osc2 = ctx.createOscillator();
          const gain2 = ctx.createGain();
          osc2.type = 'triangle';
          osc2.frequency.setValueAtTime(freq * (cfg.harmonicRatio || 2), now);

          gain2.gain.setValueAtTime(0.0004, now);
          gain2.gain.linearRampToValueAtTime(vol * 0.22, now + 0.006);
          gain2.gain.exponentialRampToValueAtTime(0.0004, now + dur * 0.55);

          osc2.connect(gain2);
          gain2.connect(ctx.destination);
          osc2.start(now);
          osc2.stop(now + dur * 0.6 + 0.02);
        }
      } catch (_) {}
    }

    function gridToFreq(r, c, rows, cols) {
      const maxSpan = Math.max(1, (rows - 1) + (cols - 1));
      // Diagonal sweep from bottom-left (warmer/lower) to top-right (brighter/higher)
      const norm = ((rows - 1 - r) + c) / maxSpan;
      const idx = Math.min(
        PENTATONIC.length - 1,
        Math.max(0, Math.round(norm * (PENTATONIC.length - 3)) + 1)
      );
      return PENTATONIC[idx];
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
      playTap: function () {
        playChime(440, { duration: 0.075, volume: 0.06, harmonic: false, freqEnd: 523.25 });
      },
      playSelect: function (r, c, rows, cols) {
        const f = gridToFreq(r || 0, c || 0, rows || 5, cols || 5);
        playChime(f, { duration: 0.2, volume: 0.095 });
      },
      playDeselect: function () {
        playChime(329.63, { duration: 0.11, volume: 0.055, freqEnd: 293.66, harmonic: false });
      },
      playSwap: function (r1, c1, r2, c2, rows, cols) {
        const f1 = gridToFreq(r1 || 0, c1 || 0, rows || 5, cols || 5);
        const f2 = gridToFreq(r2 || 0, c2 || 0, rows || 5, cols || 5);
        playChime(f1, { duration: 0.22, volume: 0.09 });
        playChime(f2, { delay: 0.055, duration: 0.28, volume: 0.105 });
      },
      playAnchorLocked: function () {
        playChime(196.0, {
          type: 'triangle',
          duration: 0.085,
          volume: 0.065,
          freqEnd: 164.81,
          harmonic: false
        });
      },
      playUndo: function () {
        playChime(440.0, { duration: 0.12, volume: 0.07, harmonic: false });
        playChime(329.63, { delay: 0.045, duration: 0.16, volume: 0.065, harmonic: false });
      },
      playPeek: function () {
        const notes = [523.25, 659.25, 783.99];
        for (let i = 0; i < notes.length; i++) {
          playChime(notes[i], {
            delay: i * 0.045,
            duration: 0.36,
            volume: 0.065,
            harmonicRatio: 3
          });
        }
      },
      playAutoPlace: function () {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < notes.length; i++) {
          playChime(notes[i], {
            delay: i * 0.055,
            duration: 0.3,
            volume: 0.085
          });
        }
      },
      playWinCascade: function () {
        // Gentle pentatonic harp arpeggio sweeping across the completed gradient
        const arpeggio = [
          261.63, 329.63, 392.00, 440.00,
          523.25, 659.25, 783.99, 880.00,
          1046.50, 1318.51
        ];
        for (let i = 0; i < arpeggio.length; i++) {
          playChime(arpeggio[i], {
            delay: i * 0.065,
            duration: 0.48,
            volume: 0.085 + (i / arpeggio.length) * 0.03
          });
        }
      }
    };
  }

  const exported = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.HueSortZen = root.HueSortZen || {};
    root.HueSortZen.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
