(function (root) {
  'use strict';

  function createAudio() {
    var ctx = null;
    var muted = false;
    var noiseBuf = null;
    var engineNodes = null;
    var lastLockBeep = 0;
    var lastRwrBeep = 0;

    function ensureContext() {
      if (muted) return null;
      if (ctx) {
        if (ctx.state === 'suspended' && ctx.resume) {
          try { ctx.resume(); } catch (_) {}
        }
        return ctx;
      }
      try {
        if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
          ctx = wx.createWebAudioContext();
        } else if (typeof window !== 'undefined') {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (AC) ctx = new AC();
        }
      } catch (_) {
        ctx = null;
      }
      if (ctx && !noiseBuf) {
        try {
          var sr = ctx.sampleRate || 44100;
          noiseBuf = ctx.createBuffer(1, sr * 1.5, sr);
          var data = noiseBuf.getChannelData(0);
          for (var i = 0; i < data.length; i++) {
            data[i] = Math.random() * 2 - 1;
          }
        } catch (_) {}
      }
      return ctx;
    }

    function unlock() {
      ensureContext();
    }

    function startEngineLoop() {
      var c = ensureContext();
      if (!c || engineNodes || !noiseBuf) return;
      try {
        var master = c.createGain();
        master.gain.value = 0.0001;
        master.connect(c.destination);

        // Tank diesel rumble oscillator
        var osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 44;
        var oscFilter = c.createBiquadFilter();
        oscFilter.type = 'lowpass';
        oscFilter.frequency.value = 140;
        var oscGain = c.createGain();
        oscGain.gain.value = 0.25;
        osc.connect(oscFilter);
        oscFilter.connect(oscGain);
        oscGain.connect(master);
        osc.start();

        // Helicopter rotor blade chop noise + LFO modulation
        var noise = c.createBufferSource();
        noise.buffer = noiseBuf;
        noise.loop = true;
        var rotorFilter = c.createBiquadFilter();
        rotorFilter.type = 'bandpass';
        rotorFilter.frequency.value = 175;
        rotorFilter.Q.value = 1.6;
        var rotorGain = c.createGain();
        rotorGain.gain.value = 0.0;

        var lfo = c.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 11.5;
        var lfoDepth = c.createGain();
        lfoDepth.gain.value = 0.22;
        lfo.connect(lfoDepth);
        lfoDepth.connect(rotorGain.gain);

        noise.connect(rotorFilter);
        rotorFilter.connect(rotorGain);
        rotorGain.connect(master);
        noise.start();
        lfo.start();

        engineNodes = {
          master: master,
          osc: osc,
          oscFilter: oscFilter,
          oscGain: oscGain,
          rotorGain: rotorGain,
          rotorFilter: rotorFilter,
          lfo: lfo
        };
      } catch (_) {
        engineNodes = null;
      }
    }

    function updateEngine(active, category, throttleNorm) {
      if (muted || !active) {
        if (engineNodes && ctx) {
          engineNodes.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        }
        return;
      }
      if (!engineNodes) startEngineLoop();
      if (!engineNodes || !ctx) return;

      var t = ctx.currentTime;
      var spd = Math.min(1, Math.max(0, throttleNorm || 0));
      if (category === 'heli') {
        engineNodes.master.gain.setTargetAtTime(0.11, t, 0.08);
        engineNodes.osc.frequency.setTargetAtTime(110 + spd * 35, t, 0.1);
        engineNodes.oscFilter.frequency.setTargetAtTime(240 + spd * 110, t, 0.1);
        engineNodes.oscGain.gain.setTargetAtTime(0.12, t, 0.1);
        engineNodes.rotorGain.gain.setTargetAtTime(0.45 + spd * 0.2, t, 0.08);
        engineNodes.lfo.frequency.setTargetAtTime(10.5 + spd * 4.5, t, 0.1);
      } else {
        engineNodes.master.gain.setTargetAtTime(0.10, t, 0.08);
        engineNodes.osc.frequency.setTargetAtTime(38 + spd * 42, t, 0.1);
        engineNodes.oscFilter.frequency.setTargetAtTime(130 + spd * 170, t, 0.1);
        engineNodes.oscGain.gain.setTargetAtTime(0.36 + spd * 0.25, t, 0.1);
        engineNodes.rotorGain.gain.setTargetAtTime(0.02, t, 0.08);
      }
    }

    function playCannon(distNorm) {
      var c = ensureContext();
      if (!c || !noiseBuf) return;
      var vol = Math.max(0.06, 1 - (distNorm || 0)) * 0.42;
      var t = c.currentTime;
      try {
        // Sub-bass cannon punch
        var osc = c.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(135, t);
        osc.frequency.exponentialRampToValueAtTime(28, t + 0.36);
        var og = c.createGain();
        og.gain.setValueAtTime(vol * 1.1, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(og);
        og.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.45);

        // Explosive crack noise
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var flt = c.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(1400, t);
        flt.frequency.exponentialRampToValueAtTime(180, t + 0.48);
        var ng = c.createGain();
        ng.gain.setValueAtTime(vol, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.50);
        src.connect(flt);
        flt.connect(ng);
        ng.connect(c.destination);
        src.start(t);
        src.stop(t + 0.52);
      } catch (_) {}
    }

    function playAutocannon(heavy, distNorm) {
      var c = ensureContext();
      if (!c || !noiseBuf) return;
      var vol = Math.max(0.03, 1 - (distNorm || 0)) * (heavy ? 0.20 : 0.13);
      var t = c.currentTime;
      try {
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = heavy ? 520 : 960;
        flt.Q.value = 1.2;
        var g = c.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        src.connect(flt);
        flt.connect(g);
        g.connect(c.destination);
        src.start(t);
        src.stop(t + 0.095);
      } catch (_) {}
    }

    function playMissile(distNorm) {
      var c = ensureContext();
      if (!c || !noiseBuf) return;
      var vol = Math.max(0.05, 1 - (distNorm || 0)) * 0.28;
      var t = c.currentTime;
      try {
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(1800, t);
        flt.frequency.exponentialRampToValueAtTime(380, t + 0.55);
        flt.Q.value = 1.8;
        var g = c.createGain();
        g.gain.setValueAtTime(0.02, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
        src.connect(flt);
        flt.connect(g);
        g.connect(c.destination);
        src.start(t);
        src.stop(t + 0.60);
      } catch (_) {}
    }

    function playExplosion(scale, distNorm) {
      var c = ensureContext();
      if (!c || !noiseBuf) return;
      var vol = Math.max(0.04, 1 - (distNorm || 0)) * Math.min(0.55, 0.34 * (scale || 1));
      var t = c.currentTime;
      var dur = 0.55 + Math.min(0.7, (scale || 1) * 0.32);
      try {
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var flt = c.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(720, t);
        flt.frequency.exponentialRampToValueAtTime(75, t + dur);
        var g = c.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(flt);
        flt.connect(g);
        g.connect(c.destination);
        src.start(t);
        src.stop(t + dur + 0.04);

        var sub = c.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(86, t);
        sub.frequency.exponentialRampToValueAtTime(22, t + dur * 0.7);
        var sg = c.createGain();
        sg.gain.setValueAtTime(vol * 0.9, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.75);
        sub.connect(sg);
        sg.connect(c.destination);
        sub.start(t);
        sub.stop(t + dur * 0.8);
      } catch (_) {}
    }

    function playFlare() {
      var c = ensureContext();
      if (!c || !noiseBuf) return;
      var t = c.currentTime;
      try {
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var flt = c.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.value = 1800;
        var g = c.createGain();
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        src.connect(flt);
        flt.connect(g);
        g.connect(c.destination);
        src.start(t);
        src.stop(t + 0.36);
      } catch (_) {}
    }

    function playHit(isKill) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      try {
        var osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isKill ? 980 : 1450, t);
        if (isKill) osc.frequency.setValueAtTime(1480, t + 0.06);
        var g = c.createGain();
        g.gain.setValueAtTime(isKill ? 0.18 : 0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (isKill ? 0.22 : 0.065));
        osc.connect(g);
        g.connect(c.destination);
        osc.start(t);
        osc.stop(t + (isKill ? 0.24 : 0.075));
      } catch (_) {}
    }

    function playLockTone(locked) {
      var now = Date.now();
      var gap = locked ? 110 : 280;
      if (now - lastLockBeep < gap) return;
      lastLockBeep = now;
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      try {
        var osc = c.createOscillator();
        osc.type = 'square';
        osc.frequency.value = locked ? 1320 : 880;
        var g = c.createGain();
        g.gain.setValueAtTime(0.045, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.07);
      } catch (_) {}
    }

    function playRwrWarning() {
      var now = Date.now();
      if (now - lastRwrBeep < 220) return;
      lastRwrBeep = now;
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      try {
        var osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1680, t);
        osc.frequency.setValueAtTime(1180, t + 0.06);
        var g = c.createGain();
        g.gain.setValueAtTime(0.07, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      } catch (_) {}
    }

    function setMuted(m) {
      muted = !!m;
      if (muted && engineNodes && ctx) {
        engineNodes.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
      }
    }

    return {
      unlock: unlock,
      updateEngine: updateEngine,
      playCannon: playCannon,
      playAutocannon: playAutocannon,
      playMissile: playMissile,
      playExplosion: playExplosion,
      playFlare: playFlare,
      playHit: playHit,
      playLockTone: playLockTone,
      playRwrWarning: playRwrWarning,
      setMuted: setMuted,
      isMuted: function () { return muted; }
    };
  }

  var exported = {
    createAudio: createAudio
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Audio = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
