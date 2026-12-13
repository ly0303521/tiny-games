(function (root) {
  'use strict';

  function detectRuntime(options) {
    if (options && options.runtime) return options.runtime;
    if (options && options.glCanvas && typeof wx !== 'undefined' && typeof wx.createSelectorQuery === 'function') {
      return 'wx-miniprogram';
    }
    if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
      return 'wx-minigame';
    }
    return 'web';
  }

  function createPlatform(options) {
    var opts = options || {};
    var runtime = detectRuntime(opts);
    var isWX = runtime === 'wx-miniprogram' || runtime === 'wx-minigame';

    var glCanvas = opts.glCanvas || null;
    var hudCanvas = opts.hudCanvas || null;
    var gl = null;
    var ctx = null;

    var screenW = opts.width || 1280;
    var screenH = opts.height || 720;
    var dpr = opts.dpr || 1;
    var isTouchDevice = isWX || (typeof window !== 'undefined' && ('ontouchstart' in window || (navigator && navigator.maxTouchPoints > 0)));
    var pointerLocked = false;
    var handlers = {};
    var cleanupFns = [];
    var loopRunning = false;
    var rafHandle = null;
    var rewardedAd = null;

    if (runtime === 'wx-miniprogram') {
      var sys = typeof wx !== 'undefined' && (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync ? wx.getSystemInfoSync() : null);
      screenW = opts.width || (sys && sys.windowWidth) || 812;
      screenH = opts.height || (sys && sys.windowHeight) || 375;
      dpr = Math.min(opts.dpr || (sys && sys.pixelRatio) || 2, 2.0);
      if (glCanvas) {
        glCanvas.width = Math.round(screenW * dpr);
        glCanvas.height = Math.round(screenH * dpr);
        gl = glCanvas.getContext('webgl', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: false });
      }
      if (hudCanvas) {
        hudCanvas.width = Math.round(screenW * dpr);
        hudCanvas.height = Math.round(screenH * dpr);
        ctx = hudCanvas.getContext('2d');
      }
    } else if (runtime === 'wx-minigame') {
      var sys2 = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      screenW = sys2.windowWidth;
      screenH = sys2.windowHeight;
      dpr = Math.min(sys2.pixelRatio || 2, 2.0);
      glCanvas = wx.createCanvas();
      glCanvas.width = Math.round(screenW * dpr);
      glCanvas.height = Math.round(screenH * dpr);
      gl = glCanvas.getContext('webgl', { antialias: true, alpha: false, depth: true });
      // Mini Game only displays the first canvas. HUD is an offscreen 2D canvas
      // that the WebGL renderer composites over the 3D view each frame.
      try {
        hudCanvas = wx.createCanvas();
        hudCanvas.width = Math.round(screenW * dpr);
        hudCanvas.height = Math.round(screenH * dpr);
        ctx = hudCanvas.getContext('2d');
      } catch (_) {
        hudCanvas = null;
        ctx = null;
      }
      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      }
    } else {
      // Web Browser: stacked WebGL canvas + transparent 2D HUD canvas
      glCanvas = glCanvas || (typeof document !== 'undefined' ? document.getElementById('gl-canvas') : null);
      hudCanvas = hudCanvas || (typeof document !== 'undefined' ? document.getElementById('hud-canvas') : null);
      if (glCanvas) {
        gl = glCanvas.getContext('webgl', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true }) ||
             glCanvas.getContext('experimental-webgl', { antialias: true, alpha: false, depth: true });
      }
      if (hudCanvas) {
        ctx = hudCanvas.getContext('2d');
      }
    }

    if (isWX && opts.rewardedAdUnitId && typeof wx !== 'undefined' && typeof wx.createRewardedVideoAd === 'function') {
      try {
        rewardedAd = wx.createRewardedVideoAd({ adUnitId: opts.rewardedAdUnitId });
        rewardedAd.onError(function () {});
      } catch (_) {
        rewardedAd = null;
      }
    }

    function resize(customW, customH, customDpr) {
      if (customW && customH) {
        screenW = customW;
        screenH = customH;
        if (customDpr) dpr = Math.min(customDpr, 2.0);
      } else if (runtime === 'web' && typeof window !== 'undefined') {
        var holder = (hudCanvas && hudCanvas.parentElement) || (glCanvas && glCanvas.parentElement);
        var rect = holder && holder.getBoundingClientRect ? holder.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
        screenW = Math.max(320, Math.floor(rect.width || window.innerWidth));
        screenH = Math.max(240, Math.floor(rect.height || window.innerHeight));
        dpr = Math.min(window.devicePixelRatio || 1, 2.0);
      }

      if (glCanvas) {
        glCanvas.width = Math.round(screenW * dpr);
        glCanvas.height = Math.round(screenH * dpr);
      }
      if (hudCanvas) {
        hudCanvas.width = Math.round(screenW * dpr);
        hudCanvas.height = Math.round(screenH * dpr);
      }
      if (handlers.onResize) handlers.onResize(screenW, screenH, dpr);
    }

    resize(opts.width, opts.height, opts.dpr);

    if (runtime === 'web' && typeof window !== 'undefined') {
      var onWinResize = function () { resize(); };
      window.addEventListener('resize', onWinResize);
      cleanupFns.push(function () { window.removeEventListener('resize', onWinResize); });
    }

    function toCanvasXY(clientX, clientY) {
      var target = hudCanvas || glCanvas;
      if (runtime === 'web' && target && target.getBoundingClientRect) {
        var r = target.getBoundingClientRect();
        return { x: clientX - r.left, y: clientY - r.top };
      }
      return { x: clientX, y: clientY };
    }

    function dispatchTouch(phase, changedTouches) {
      if (!changedTouches || !changedTouches.length) return;
      isTouchDevice = true;
      for (var i = 0; i < changedTouches.length; i++) {
        var t = changedTouches[i];
        var id = t.identifier !== undefined ? t.identifier : (t.id !== undefined ? t.id : 0);
        var cx = t.x !== undefined ? t.x : t.clientX;
        var cy = t.y !== undefined ? t.y : t.clientY;
        var pt = toCanvasXY(cx, cy);
        if (phase === 'start' && handlers.onPointerDown) handlers.onPointerDown(id, pt.x, pt.y, true, 0);
        else if (phase === 'move' && handlers.onPointerMove) handlers.onPointerMove(id, pt.x, pt.y, true, 0, 0);
        else if ((phase === 'end' || phase === 'cancel') && handlers.onPointerUp) handlers.onPointerUp(id, pt.x, pt.y, true, 0);
      }
    }

    function requestPointerLock() {
      var target = hudCanvas || glCanvas;
      if (runtime === 'web' && target && target.requestPointerLock && !isTouchDevice) {
        try { target.requestPointerLock(); } catch (_) {}
      }
    }

    function exitPointerLock() {
      if (runtime === 'web' && typeof document !== 'undefined' && document.exitPointerLock && document.pointerLockElement) {
        try { document.exitPointerLock(); } catch (_) {}
      }
    }

    function bindInput(h) {
      handlers = h || {};
      var target = hudCanvas || glCanvas;

      if (runtime === 'wx-minigame' && typeof wx !== 'undefined') {
        var onTS = function (e) { dispatchTouch('start', e.changedTouches); };
        var onTM = function (e) { dispatchTouch('move', e.changedTouches); };
        var onTE = function (e) { dispatchTouch('end', e.changedTouches); };
        var onTC = function (e) { dispatchTouch('cancel', e.changedTouches); };
        wx.onTouchStart(onTS); wx.onTouchMove(onTM); wx.onTouchEnd(onTE); wx.onTouchCancel(onTC);
        cleanupFns.push(function () {
          if (wx.offTouchStart) wx.offTouchStart(onTS);
          if (wx.offTouchMove) wx.offTouchMove(onTM);
          if (wx.offTouchEnd) wx.offTouchEnd(onTE);
          if (wx.offTouchCancel) wx.offTouchCancel(onTC);
        });
        return;
      }

      if (runtime === 'web' && target && typeof target.addEventListener === 'function') {
        var active = {};
        var lastPos = {};

        var onPD = function (e) {
          if (e.target !== target) return;
          e.preventDefault();
          var isT = e.pointerType === 'touch';
          if (isT) isTouchDevice = true;
          active[e.pointerId] = { isTouch: isT, button: e.button };
          var pt = toCanvasXY(e.clientX, e.clientY);
          lastPos[e.pointerId] = pt;
          if (target.setPointerCapture && isT) {
            try { target.setPointerCapture(e.pointerId); } catch (_) {}
          }
          if (handlers.onPointerDown) handlers.onPointerDown(e.pointerId, pt.x, pt.y, isT, e.button);
        };

        var onPM = function (e) {
          var isT = e.pointerType === 'touch';
          var pt = toCanvasXY(e.clientX, e.clientY);
          var prev = lastPos[e.pointerId] || pt;
          var dx = pointerLocked ? (e.movementX || 0) : (pt.x - prev.x);
          var dy = pointerLocked ? (e.movementY || 0) : (pt.y - prev.y);
          lastPos[e.pointerId] = pt;
          if (pointerLocked || active[e.pointerId]) {
            if (handlers.onPointerMove) handlers.onPointerMove(e.pointerId, pt.x, pt.y, isT, dx, dy, pointerLocked);
          } else if (!isT && handlers.onHover) {
            handlers.onHover(pt.x, pt.y);
          }
        };

        var onPU = function (e) {
          var info = active[e.pointerId];
          delete active[e.pointerId];
          delete lastPos[e.pointerId];
          var pt = toCanvasXY(e.clientX, e.clientY);
          if (handlers.onPointerUp) handlers.onPointerUp(e.pointerId, pt.x, pt.y, info ? info.isTouch : false, e.button);
        };

        var onKD = function (e) {
          if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
          if (handlers.onKeyDown) handlers.onKeyDown(e.code || e.key, e);
        };
        var onKU = function (e) {
          if (handlers.onKeyUp) handlers.onKeyUp(e.code || e.key, e);
        };
        var onCtx = function (e) { e.preventDefault(); };
        var onPLC = function () {
          pointerLocked = (typeof document !== 'undefined' && document.pointerLockElement === target);
          if (handlers.onPointerLockChange) handlers.onPointerLockChange(pointerLocked);
        };

        target.addEventListener('pointerdown', onPD);
        window.addEventListener('pointermove', onPM);
        window.addEventListener('pointerup', onPU);
        window.addEventListener('pointercancel', onPU);
        target.addEventListener('contextmenu', onCtx);
        window.addEventListener('keydown', onKD);
        window.addEventListener('keyup', onKU);
        if (typeof document !== 'undefined') document.addEventListener('pointerlockchange', onPLC);

        cleanupFns.push(function () {
          target.removeEventListener('pointerdown', onPD);
          window.removeEventListener('pointermove', onPM);
          window.removeEventListener('pointerup', onPU);
          window.removeEventListener('pointercancel', onPU);
          target.removeEventListener('contextmenu', onCtx);
          window.removeEventListener('keydown', onKD);
          window.removeEventListener('keyup', onKU);
          if (typeof document !== 'undefined') document.removeEventListener('pointerlockchange', onPLC);
        });
      }
    }

    function beginHudFrame() {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, screenW, screenH);
    }

    function vibrate(type) {
      if (isWX && typeof wx !== 'undefined' && typeof wx.vibrateShort === 'function') {
        try { wx.vibrateShort({ type: type || 'light' }); } catch (_) {}
      } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(type === 'heavy' ? 35 : 15); } catch (_) {}
      }
    }

    function getStorage(key, fallback) {
      try {
        if (isWX && typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
          var v = wx.getStorageSync(key);
          return (v !== '' && v !== undefined && v !== null) ? v : fallback;
        }
        if (typeof localStorage !== 'undefined') {
          var raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : fallback;
        }
      } catch (_) {}
      return fallback;
    }

    function setStorage(key, value) {
      try {
        if (isWX && typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
          wx.setStorageSync(key, value);
        } else if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(value));
        }
      } catch (_) {}
    }

    function onLoop(cb) {
      stopLoop();
      loopRunning = true;
      var rafHost = (glCanvas && typeof glCanvas.requestAnimationFrame === 'function') ? glCanvas : null;
      var schedule = rafHost
        ? function (fn) { return rafHost.requestAnimationFrame(fn); }
        : typeof requestAnimationFrame === 'function'
        ? function (fn) { return requestAnimationFrame(fn); }
        : function (fn) { return setTimeout(function () { fn(Date.now()); }, 16); };

      var last = Date.now();
      function tick() {
        if (!loopRunning) return;
        var now = Date.now();
        var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        cb(dt, now);
        if (loopRunning) rafHandle = schedule(tick);
      }
      rafHandle = schedule(tick);
    }

    function stopLoop() {
      loopRunning = false;
      if (rafHandle !== null) {
        if (glCanvas && typeof glCanvas.cancelAnimationFrame === 'function') {
          try { glCanvas.cancelAnimationFrame(rafHandle); } catch (_) {}
        } else if (typeof cancelAnimationFrame === 'function') {
          try { cancelAnimationFrame(rafHandle); } catch (_) {}
        } else {
          clearTimeout(rafHandle);
        }
        rafHandle = null;
      }
    }

    function destroy() {
      stopLoop();
      exitPointerLock();
      for (var i = 0; i < cleanupFns.length; i++) {
        try { cleanupFns[i](); } catch (_) {}
      }
      cleanupFns.length = 0;
    }

    return {
      runtime: runtime,
      isWX: isWX,
      glCanvas: glCanvas,
      hudCanvas: hudCanvas,
      gl: gl,
      ctx: ctx,
      getWidth: function () { return screenW; },
      getHeight: function () { return screenH; },
      getDpr: function () { return dpr; },
      isTouchDevice: function () { return isTouchDevice; },
      isPointerLocked: function () { return pointerLocked; },
      resize: resize,
      dispatchTouch: dispatchTouch,
      requestPointerLock: requestPointerLock,
      exitPointerLock: exitPointerLock,
      bindInput: bindInput,
      beginHudFrame: beginHudFrame,
      vibrate: vibrate,
      getStorage: getStorage,
      setStorage: setStorage,
      onLoop: onLoop,
      stopLoop: stopLoop,
      destroy: destroy,
      showRewardedAd: function (onReward) {
        if (isWX && rewardedAd) {
          var onClose = function (res) {
            rewardedAd.offClose(onClose);
            if (!res || res.isEnded) { if (onReward) onReward(); }
          };
          rewardedAd.onClose(onClose);
          rewardedAd.show().catch(function () {
            rewardedAd.offClose(onClose);
            if (onReward) onReward();
          });
          return;
        }
        if (onReward) onReward();
      }
    };
  }

  var exported = {
    createPlatform: createPlatform
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
