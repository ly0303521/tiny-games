(function (root) {
  const DESIGN_W = 390;
  const DESIGN_H = 844;

  function detectRuntime(options) {
    if (options && options.runtime) return options.runtime;
    if (options && options.canvas && typeof wx !== 'undefined' && typeof wx.createSelectorQuery === 'function') {
      return 'wx-miniprogram';
    }
    if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
      return 'wx-minigame';
    }
    return 'web';
  }

  function createPlatform(options) {
    const opts = options || {};
    const runtime = detectRuntime(opts);
    const isWX = runtime === 'wx-minigame' || runtime === 'wx-miniprogram';
    const adUnitId = opts.rewardedAdUnitId || '';

    let canvas = null;
    let ctx = null;
    let screenW = opts.width || DESIGN_W;
    let screenH = opts.height || DESIGN_H;
    let dpr = opts.dpr || 1;
    let scale = 1;
    let offsetX = 0;
    let offsetY = 0;
    let safeTop = opts.safeTop || 18;
    let rewardedAd = null;
    let inputHandlers = {};
    let loopRunning = false;
    let rafHandle = null;
    const cleanupFns = [];

    if (runtime === 'wx-minigame') {
      const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      screenW = sys.windowWidth;
      screenH = sys.windowHeight;
      dpr = Math.min(sys.pixelRatio || 2, 2.5);
      canvas = wx.createCanvas();
      canvas.width = Math.round(screenW * dpr);
      canvas.height = Math.round(screenH * dpr);
      ctx = canvas.getContext('2d');

      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        try {
          const menu = wx.getMenuButtonBoundingClientRect();
          if (menu && menu.bottom) safeTop = Math.max(14, Math.round(menu.bottom + 8));
        } catch (_) {
          safeTop = (sys.statusBarHeight || 20) + 12;
        }
      }

      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      }
    } else if (runtime === 'wx-miniprogram') {
      canvas = opts.canvas;
      const sys = typeof wx !== 'undefined' && (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync ? wx.getSystemInfoSync() : null);
      screenW = opts.width || (sys && sys.windowWidth) || DESIGN_W;
      screenH = opts.height || (sys && sys.windowHeight) || DESIGN_H;
      dpr = Math.min(opts.dpr || (sys && sys.pixelRatio) || 2, 2.5);
      if (canvas) {
        canvas.width = Math.round(screenW * dpr);
        canvas.height = Math.round(screenH * dpr);
        ctx = canvas.getContext('2d');
      }
      if (!opts.safeTop && typeof wx !== 'undefined' && typeof wx.getMenuButtonBoundingClientRect === 'function') {
        try {
          const menu = wx.getMenuButtonBoundingClientRect();
          if (menu && menu.bottom) safeTop = Math.max(14, Math.round(menu.bottom + 8));
        } catch (_) {
          safeTop = ((sys && sys.statusBarHeight) || 20) + 12;
        }
      }
    } else {
      canvas = opts.canvas || (typeof document !== 'undefined' ? document.getElementById('game-canvas') : null);
      ctx = canvas ? canvas.getContext('2d') : null;
      safeTop = 16;
    }

    if (isWX && adUnitId && typeof wx !== 'undefined' && typeof wx.createRewardedVideoAd === 'function') {
      try {
        rewardedAd = wx.createRewardedVideoAd({ adUnitId: adUnitId });
        rewardedAd.onError(function () {});
      } catch (_) {
        rewardedAd = null;
      }
    }

    function updateLayout(customW, customH, customDpr) {
      if (customW && customH) {
        screenW = customW;
        screenH = customH;
        if (customDpr) dpr = Math.min(customDpr, 2.5);
        if (canvas) {
          canvas.width = Math.round(screenW * dpr);
          canvas.height = Math.round(screenH * dpr);
        }
      } else if (runtime === 'web' && canvas) {
        const parent = canvas.parentElement;
        const rect = parent && typeof parent.getBoundingClientRect === 'function'
          ? parent.getBoundingClientRect()
          : {
              width: typeof window !== 'undefined' ? window.innerWidth : DESIGN_W,
              height: typeof window !== 'undefined' ? window.innerHeight : DESIGN_H
            };
        screenW = Math.max(320, rect.width || DESIGN_W);
        screenH = Math.max(480, rect.height || DESIGN_H);
        dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2.5);
        canvas.width = Math.round(screenW * dpr);
        canvas.height = Math.round(screenH * dpr);
        if (canvas.style) {
          canvas.style.width = screenW + 'px';
          canvas.style.height = screenH + 'px';
        }
      }

      scale = Math.min(screenW / DESIGN_W, screenH / DESIGN_H);
      offsetX = (screenW - DESIGN_W * scale) * 0.5;
      offsetY = (screenH - DESIGN_H * scale) * 0.5;
    }

    updateLayout();

    if (runtime === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onResize = function () { updateLayout(); };
      window.addEventListener('resize', onResize);
      cleanupFns.push(function () { window.removeEventListener('resize', onResize); });
    }

    function screenToLogical(clientX, clientY) {
      let sx = clientX;
      let sy = clientY;
      if (runtime === 'web' && canvas && typeof canvas.getBoundingClientRect === 'function') {
        const rect = canvas.getBoundingClientRect();
        sx = clientX - rect.left;
        sy = clientY - rect.top;
      }
      return {
        x: (sx - offsetX) / scale,
        y: (sy - offsetY) / scale
      };
    }

    function dispatchTouch(phase, changedTouches) {
      if (!changedTouches || !changedTouches.length) return;
      for (let i = 0; i < changedTouches.length; i++) {
        const t = changedTouches[i];
        const id = t.identifier !== undefined ? t.identifier : (t.id !== undefined ? t.id : 0);
        const cx = t.x !== undefined ? t.x : t.clientX;
        const cy = t.y !== undefined ? t.y : t.clientY;
        const pt = screenToLogical(cx, cy);
        if (phase === 'start' && inputHandlers.onPointerDown) {
          inputHandlers.onPointerDown(id, pt.x, pt.y);
        } else if (phase === 'move' && inputHandlers.onPointerMove) {
          inputHandlers.onPointerMove(id, pt.x, pt.y);
        } else if ((phase === 'end' || phase === 'cancel') && inputHandlers.onPointerUp) {
          inputHandlers.onPointerUp(id, pt.x, pt.y);
        }
      }
    }

    function bindInput(handlers) {
      inputHandlers = handlers || {};
      if (runtime === 'wx-minigame') {
        const onTS = function (e) { dispatchTouch('start', e.changedTouches); };
        const onTM = function (e) { dispatchTouch('move', e.changedTouches); };
        const onTE = function (e) { dispatchTouch('end', e.changedTouches); };
        const onTC = function (e) { dispatchTouch('cancel', e.changedTouches); };
        wx.onTouchStart(onTS);
        wx.onTouchMove(onTM);
        wx.onTouchEnd(onTE);
        wx.onTouchCancel(onTC);
        cleanupFns.push(function () {
          if (wx.offTouchStart) wx.offTouchStart(onTS);
          if (wx.offTouchMove) wx.offTouchMove(onTM);
          if (wx.offTouchEnd) wx.offTouchEnd(onTE);
          if (wx.offTouchCancel) wx.offTouchCancel(onTC);
        });
      } else if (runtime === 'web' && canvas && typeof canvas.addEventListener === 'function') {
        const activePointers = {};
        const onPD = function (e) {
          e.preventDefault();
          activePointers[e.pointerId] = true;
          if (canvas.setPointerCapture) {
            try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
          }
          const pt = screenToLogical(e.clientX, e.clientY);
          if (inputHandlers.onPointerDown) inputHandlers.onPointerDown(e.pointerId, pt.x, pt.y);
        };
        const onPM = function (e) {
          if (!activePointers[e.pointerId]) return;
          e.preventDefault();
          const pt = screenToLogical(e.clientX, e.clientY);
          if (inputHandlers.onPointerMove) inputHandlers.onPointerMove(e.pointerId, pt.x, pt.y);
        };
        const onPU = function (e) {
          if (!activePointers[e.pointerId]) return;
          delete activePointers[e.pointerId];
          const pt = screenToLogical(e.clientX, e.clientY);
          if (inputHandlers.onPointerUp) inputHandlers.onPointerUp(e.pointerId, pt.x, pt.y);
        };
        const onKD = function (e) {
          if (inputHandlers.onKeyDown) inputHandlers.onKeyDown(e.code || e.key, e);
        };
        const onKU = function (e) {
          if (inputHandlers.onKeyUp) inputHandlers.onKeyUp(e.code || e.key, e);
        };
        const onCtx = function (e) { e.preventDefault(); };

        canvas.addEventListener('pointerdown', onPD);
        canvas.addEventListener('pointermove', onPM);
        canvas.addEventListener('pointerup', onPU);
        canvas.addEventListener('pointercancel', onPU);
        canvas.addEventListener('contextmenu', onCtx);
        if (typeof window !== 'undefined') {
          window.addEventListener('keydown', onKD);
          window.addEventListener('keyup', onKU);
        }
        cleanupFns.push(function () {
          canvas.removeEventListener('pointerdown', onPD);
          canvas.removeEventListener('pointermove', onPM);
          canvas.removeEventListener('pointerup', onPU);
          canvas.removeEventListener('pointercancel', onPU);
          canvas.removeEventListener('contextmenu', onCtx);
          if (typeof window !== 'undefined') {
            window.removeEventListener('keydown', onKD);
            window.removeEventListener('keyup', onKU);
          }
        });
      }
      // For 'wx-miniprogram', WXML bindtouchstart/move/end/cancel calls platform.dispatchTouch(...)
    }

    function beginFrame(bgColor) {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bgColor || '#050814';
      ctx.fillRect(0, 0, screenW, screenH);
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
      ctx.beginPath();
      ctx.rect(0, 0, DESIGN_W, DESIGN_H);
      ctx.clip();
    }

    function endFrame() {
      if (!ctx) return;
      ctx.restore();
    }

    function vibrate(type) {
      if (isWX && typeof wx !== 'undefined' && typeof wx.vibrateShort === 'function') {
        try {
          wx.vibrateShort({ type: type || 'light' });
        } catch (_) {}
      } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(type === 'heavy' ? 35 : type === 'medium' ? 20 : 10);
      }
    }

    function getStorage(key, fallback) {
      try {
        if (isWX && typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
          const val = wx.getStorageSync(key);
          return val !== '' && val !== undefined && val !== null ? val : fallback;
        }
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(key);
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

    function shareResult(shareText, titleText) {
      if (runtime === 'wx-minigame' && typeof wx !== 'undefined' && typeof wx.shareAppMessage === 'function') {
        let imageUrl = '';
        try {
          if (canvas && typeof canvas.toTempFilePathSync === 'function') {
            imageUrl = canvas.toTempFilePathSync({
              x: 0,
              y: 0,
              width: canvas.width,
              height: canvas.height,
              destWidth: 500,
              destHeight: 400
            });
          }
        } catch (_) {}
        wx.shareAppMessage({
          title: titleText || shareText,
          imageUrl: imageUrl
        });
        return 'shared';
      }

      if (runtime === 'wx-miniprogram') {
        // Mini Program triggers sharing via page onShareAppMessage / clipboard copy
        if (typeof wx !== 'undefined' && typeof wx.setClipboardData === 'function') {
          try {
            wx.setClipboardData({ data: shareText });
          } catch (_) {}
        }
        if (opts.onShareHint) opts.onShareHint(titleText || shareText);
        return 'miniprogram_share';
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        try {
          navigator.clipboard.writeText(shareText);
          return 'copied';
        } catch (_) {}
      }
      return 'noop';
    }

    function showRewardedAd(onReward, onCancel) {
      if (isWX && rewardedAd) {
        const handleClose = function (res) {
          rewardedAd.offClose(handleClose);
          if (!res || res.isEnded) {
            if (onReward) onReward();
          } else if (onCancel) {
            onCancel('完整观看视频后即可领取奖励');
          }
        };
        rewardedAd.onClose(handleClose);
        rewardedAd
          .show()
          .catch(function () {
            rewardedAd
              .load()
              .then(function () { return rewardedAd.show(); })
              .catch(function () {
                rewardedAd.offClose(handleClose);
                if (onReward) onReward();
              });
          });
        return;
      }
      if (onReward) onReward();
    }

    function onLoop(cb) {
      stopLoop();
      loopRunning = true;
      const useCanvasRaf = canvas && typeof canvas.requestAnimationFrame === 'function';
      const scheduleFrame = useCanvasRaf
        ? function (fn) { return canvas.requestAnimationFrame(fn); }
        : typeof requestAnimationFrame === 'function'
        ? function (fn) { return requestAnimationFrame(fn); }
        : function (fn) { return setTimeout(function () { fn(Date.now()); }, 16); };

      let last = Date.now();
      function tick() {
        if (!loopRunning) return;
        const now = Date.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        cb(dt, now);
        if (loopRunning) rafHandle = scheduleFrame(tick);
      }
      rafHandle = scheduleFrame(tick);
    }

    function stopLoop() {
      loopRunning = false;
      if (rafHandle !== null) {
        if (canvas && typeof canvas.cancelAnimationFrame === 'function') {
          try { canvas.cancelAnimationFrame(rafHandle); } catch (_) {}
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
      for (let i = 0; i < cleanupFns.length; i++) {
        try { cleanupFns[i](); } catch (_) {}
      }
      cleanupFns.length = 0;
    }

    return {
      DESIGN_W: DESIGN_W,
      DESIGN_H: DESIGN_H,
      runtime: runtime,
      isWX: isWX,
      canvas: canvas,
      ctx: ctx,
      getSafeTop: function () {
        return Math.min(96, safeTop / Math.max(0.4, scale));
      },
      resize: updateLayout,
      dispatchTouch: dispatchTouch,
      bindInput: bindInput,
      beginFrame: beginFrame,
      endFrame: endFrame,
      vibrate: vibrate,
      getStorage: getStorage,
      setStorage: setStorage,
      shareResult: shareResult,
      showRewardedAd: showRewardedAd,
      onLoop: onLoop,
      stopLoop: stopLoop,
      destroy: destroy
    };
  }

  const exported = {
    DESIGN_W: DESIGN_W,
    DESIGN_H: DESIGN_H,
    createPlatform: createPlatform
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
