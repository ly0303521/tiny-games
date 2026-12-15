(function (root) {
  function createAudio(platform) {
    const prefsKey = 'drop7_chain_audio_v1';
    const prefs = platform ? platform.getStorage(prefsKey, {}) : {};
    let audioCtx = null;
    let enabled = prefs.effects !== false;
    let musicEnabled = prefs.music !== false;
    let music = null;
    let unlocked = false;
    let hidden = false;
    let interrupted = false;
    let needsGesture = false;
    let recoveryTimer = null;
    let retryDelay = 1000;
    const isWX = typeof wx !== 'undefined' && typeof wx.createInnerAudioContext === 'function';

    function savePrefs() {
      if (platform) platform.setStorage(prefsKey, { effects: enabled, music: musicEnabled });
    }

    function shouldPlay() {
      return unlocked && musicEnabled && !hidden && !interrupted;
    }

    function cancelRecovery() {
      clearTimeout(recoveryTimer);
      recoveryTimer = null;
    }

    // Only recover an unexpected interruption. A slow download may resume by itself.
    function recoverAfter(delay, reload) {
      cancelRecovery();
      if (!shouldPlay() || needsGesture) return;
      const position = music.currentTime;
      recoveryTimer = setTimeout(function () {
        recoveryTimer = null;
        if (!shouldPlay() || needsGesture || music.currentTime !== position) return;
        if (reload) {
          retryDelay = Math.min(retryDelay * 2, 30000);
          music.onloadedmetadata = function () {
            music.onloadedmetadata = null;
            if (position > 0 && position < music.duration) music.currentTime = position;
          };
          music.load();
        }
        syncMusic();
      }, delay);
    }

    function watchWebMusic() {
      music.onplaying = function () {
        needsGesture = false;
        retryDelay = 1000;
        cancelRecovery();
      };
      music.onpause = music.onended = function () {
        if (!music.error && (music.paused || music.ended)) recoverAfter(100, false);
      };
      music.onwaiting = music.onstalled = function () {
        if (!music.paused) recoverAfter(Math.max(6000, retryDelay), true);
      };
      music.onerror = function () { recoverAfter(retryDelay, true); };
    }

    // Keep a single player across the tutorial, new rounds and the home screen.
    function syncMusic() {
      try {
        if (!shouldPlay()) {
          cancelRecovery();
          if (music) music.pause();
          return;
        }
        if (!music) {
          music = isWX ? wx.createInnerAudioContext() : new window.Audio();
          if (!isWX) watchWebMusic();
          music.loop = true;
          music.volume = 0.42;
          music.src = isWX ? 'assets/orbit.mp3' : '../assets/orbit.mp3';
        }
        if (!isWX) {
          if (music.error) {
            if (recoveryTimer === null) recoverAfter(retryDelay, true);
            return;
          }
          if (music.ended) music.currentTime = 0;
          if (!music.paused) return;
        }
        const request = music.play();
        if (request && request.catch) request.catch(function (error) {
          if (error.name === 'NotAllowedError' && shouldPlay() && music.paused) {
            needsGesture = true;
            cancelRecovery();
          }
        });
      } catch (_) {
        // Audio support is optional on older clients.
      }
    }

    if (isWX) {
      if (wx.onHide) wx.onHide(function () { hidden = true; syncMusic(); });
      if (wx.onShow) wx.onShow(function () { hidden = false; syncMusic(); });
      if (wx.onAudioInterruptionBegin) wx.onAudioInterruptionBegin(function () {
        interrupted = true;
        syncMusic();
      });
      if (wx.onAudioInterruptionEnd) wx.onAudioInterruptionEnd(function () {
        interrupted = false;
        syncMusic();
      });
    } else if (typeof document !== 'undefined') {
      unlocked = true;
      hidden = document.hidden;
      syncMusic();
      document.addEventListener('visibilitychange', function () {
        hidden = document.hidden;
        syncMusic();
      });
      // Touch browsers may grant playback only at the end of a tap.
      function resumeOnGesture() {
        if (shouldPlay() && music && music.paused) syncMusic();
      }
      document.addEventListener('pointerup', resumeOnGesture);
      document.addEventListener('keydown', resumeOnGesture);
      window.addEventListener('pageshow', resumeOnGesture);
    }

    const CHAIN_NOTES = [
      523.25, // C5
      587.33, // D5
      659.25, // E5
      783.99, // G5
      880.0,  // A5
      1046.5, // C6
      1174.66, // D6
      1318.51, // E6
      1567.98, // G6
      2093.0  // C7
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

    function playTone(opts) {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + (opts.delay || 0);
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
        const dur = opts.duration || 0.1;
        gain.gain.setValueAtTime(0.0008, now);
        gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.012, dur * 0.2));
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.025);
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
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.7);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(volume || 0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
      } catch (_) {}
    }

    return {
      unlock: function () {
        ensureCtx();
        unlocked = true;
        if (musicEnabled && (!music || music.paused)) syncMusic();
      },
      isMusicEnabled: function () {
        return musicEnabled;
      },
      needsMusicGesture: function () {
        return musicEnabled && needsGesture;
      },
      toggleMusic: function () {
        musicEnabled = !musicEnabled;
        needsGesture = false;
        unlocked = true;
        syncMusic();
        savePrefs();
        return musicEnabled;
      },
      isEnabled: function () {
        return enabled;
      },
      toggle: function () {
        enabled = !enabled;
        savePrefs();
        return enabled;
      },
      playButton: function () {
        playTone({ type: 'triangle', freq: 520, freqEnd: 780, duration: 0.065, volume: 0.095 });
      },
      playMoveCol: function () {
        playTone({ type: 'sine', freq: 620, freqEnd: 690, duration: 0.032, volume: 0.045 });
      },
      playDrop: function (rowsFallen) {
        const pitch = 210 + Math.min(6, rowsFallen || 0) * 16;
        playTone({ type: 'triangle', freq: pitch, freqEnd: 118, duration: 0.09, volume: 0.14 });
        playTone({ type: 'sine', freq: pitch * 2.1, freqEnd: pitch * 1.4, duration: 0.055, volume: 0.06 });
      },
      playInvalid: function () {
        playTone({ type: 'sawtooth', freq: 175, freqEnd: 95, duration: 0.12, volume: 0.11 });
      },
      playChain: function (chain) {
        const c = Math.max(1, chain || 1);
        const idx = Math.min(CHAIN_NOTES.length - 1, c - 1);
        const base = CHAIN_NOTES[idx];
        playTone({ type: 'triangle', freq: base * 0.96, freqEnd: base * 1.03, duration: 0.2, volume: 0.15 });
        playTone({ type: 'sine', freq: base * 1.5, freqEnd: base * 1.52, duration: 0.18, volume: 0.09, delay: 0.02 });
        if (c >= 3) {
          playTone({ type: 'sine', freq: base * 2, freqEnd: base * 2.02, duration: 0.22, volume: 0.08, delay: 0.045 });
        }
        if (c >= 5) {
          playTone({ type: 'triangle', freq: base * 2.5, freqEnd: base * 2.55, duration: 0.25, volume: 0.07, delay: 0.07 });
        }
        playNoise(0.065, Math.min(0.12, 0.045 + c * 0.012));
      },
      playCrack: function (revealed) {
        playNoise(0.09, 0.09);
        if (revealed) {
          playTone({ type: 'sine', freq: 920, freqEnd: 1480, duration: 0.13, volume: 0.1 });
        } else {
          playTone({ type: 'triangle', freq: 440, freqEnd: 260, duration: 0.08, volume: 0.08 });
        }
      },
      playRise: function () {
        playTone({ type: 'sawtooth', freq: 110, freqEnd: 175, duration: 0.22, volume: 0.1 });
        [440, 554.37, 659.25].forEach(function (f, i) {
          playTone({ type: 'triangle', freq: f, freqEnd: f * 1.02, duration: 0.15, volume: 0.09, delay: 0.06 + i * 0.05 });
        });
      },
      playBomb: function () {
        playNoise(0.24, 0.19);
        playTone({ type: 'sawtooth', freq: 240, freqEnd: 48, duration: 0.26, volume: 0.16 });
      },
      playUndo: function () {
        playTone({ type: 'sine', freq: 640, freqEnd: 380, duration: 0.11, volume: 0.1 });
      },
      playFullClear: function () {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'triangle',
            freq: notes[i],
            freqEnd: notes[i] * 1.02,
            duration: 0.28,
            volume: 0.14,
            delay: i * 0.065
          });
        }
      },
      playGameOver: function () {
        const notes = [392.0, 329.63, 261.63, 196.0];
        for (let i = 0; i < notes.length; i++) {
          playTone({
            type: 'sawtooth',
            freq: notes[i],
            freqEnd: notes[i] * 0.92,
            duration: 0.2,
            volume: 0.1,
            delay: i * 0.1
          });
        }
      }
    };
  }

  const exported = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.Drop7Chain = root.Drop7Chain || {};
    root.Drop7Chain.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
