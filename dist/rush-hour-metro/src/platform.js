(function (root) {
  const DESIGN_W = 390;
  const DESIGN_H = 844;

  function isWeChatEnv() {
    return typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  }

  function createPlatform(options) {
    const isWX = isWeChatEnv();
    let canvas;
    let ctx;
    let screenW = DESIGN_W;
    let screenH = DESIGN_H;
    let dpr = 1;
    let scale = 1;
    let offsetX = 0;
    let offsetY = 0;
    let safeTop = 14;

    if (isWX) {
      const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      screenW = sys.windowWidth;
      screenH = sys.windowHeight;
      dpr = Math.min(sys.pixelRatio || 2, 3);
      canvas = wx.createCanvas();
      canvas.width = Math.round(screenW * dpr);
      canvas.height = Math.round(screenH * dpr);
      ctx = canvas.getContext('2d');

      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        try {
          const menu = wx.getMenuButtonBoundingClientRect();
          if (menu && menu.bottom) {
            safeTop = Math.max(12, Math.round(menu.top));
          }
        } catch (e) {
          safeTop = (sys.statusBarHeight || 20) + 6;
        }
      }

      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({
          withShareTicket: true,
          menus: ['shareAppMessage', 'shareTimeline']
        });
      }
    } else {
      canvas = (options && options.canvas) || document.getElementById('game-canvas');
      ctx = canvas.getContext('2d');
      safeTop = 10;
    }

    function updateLayout() {
      if (!isWX) {
        const parent = canvas.parentElement;
        const rect = parent
          ? parent.getBoundingClientRect()
          : { width: window.innerWidth, height: window.innerHeight };
        screenW = Math.max(320, rect.width);
        screenH = Math.max(480, rect.height);
        dpr = Math.min(window.devicePixelRatio || 1, 3);
        canvas.width = Math.round(screenW * dpr);
        canvas.height = Math.round(screenH * dpr);
        canvas.style.width = screenW + 'px';
        canvas.style.height = screenH + 'px';
      }

      scale = Math.min(screenW / DESIGN_W, screenH / DESIGN_H);
      offsetX = (screenW - DESIGN_W * scale) * 0.5;
      offsetY = (screenH - DESIGN_H * scale) * 0.5;
    }

    updateLayout();

    if (!isWX && typeof window !== 'undefined') {
      window.addEventListener('resize', updateLayout);
    }

    function screenToLogical(clientX, clientY) {
      let sx = clientX;
      let sy = clientY;
      if (!isWX) {
        const rect = canvas.getBoundingClientRect();
        sx = clientX - rect.left;
        sy = clientY - rect.top;
      }
      return {
        x: (sx - offsetX) / scale,
        y: (sy - offsetY) / scale
      };
    }

    function bindInput(handlers) {
      if (isWX) {
        let activeId = null;
        wx.onTouchStart(function (e) {
          if (!e.changedTouches || !e.changedTouches.length) return;
          const t = e.changedTouches[0];
          activeId = t.identifier;
          const pt = screenToLogical(t.clientX, t.clientY);
          handlers.onDown && handlers.onDown(pt.x, pt.y);
        });
        wx.onTouchMove(function (e) {
          if (!e.changedTouches) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (activeId === null || t.identifier === activeId) {
              const pt = screenToLogical(t.clientX, t.clientY);
              handlers.onMove && handlers.onMove(pt.x, pt.y);
              break;
            }
          }
        });
        wx.onTouchEnd(function (e) {
          if (!e.changedTouches) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (activeId === null || t.identifier === activeId) {
              const pt = screenToLogical(t.clientX, t.clientY);
              activeId = null;
              handlers.onUp && handlers.onUp(pt.x, pt.y);
              break;
            }
          }
        });
        wx.onTouchCancel(function () {
          activeId = null;
          handlers.onCancel && handlers.onCancel();
        });
      } else {
        let pointerDown = false;
        let activePointerId = null;

        canvas.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          pointerDown = true;
          activePointerId = e.pointerId;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) {}
          const pt = screenToLogical(e.clientX, e.clientY);
          handlers.onDown && handlers.onDown(pt.x, pt.y);
        });

        canvas.addEventListener('pointermove', function (e) {
          if (!pointerDown || e.pointerId !== activePointerId) return;
          e.preventDefault();
          const pt = screenToLogical(e.clientX, e.clientY);
          handlers.onMove && handlers.onMove(pt.x, pt.y);
        });

        function handleUp(e) {
          if (!pointerDown || e.pointerId !== activePointerId) return;
          e.preventDefault();
          pointerDown = false;
          activePointerId = null;
          const pt = screenToLogical(e.clientX, e.clientY);
          handlers.onUp && handlers.onUp(pt.x, pt.y);
        }

        canvas.addEventListener('pointerup', handleUp);
        canvas.addEventListener('pointercancel', function (e) {
          if (e.pointerId !== activePointerId) return;
          pointerDown = false;
          activePointerId = null;
          handlers.onCancel && handlers.onCancel();
        });
      }
    }

    function beginFrame() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Fill outer letterbox cleanly with deep subway slate
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, screenW, screenH);
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
    }

    function endFrame() {
      ctx.restore();
    }

    function vibrate(type) {
      if (isWX && typeof wx.vibrateShort === 'function') {
        try {
          wx.vibrateShort({ type: type || 'light' });
        } catch (_) {}
      } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(type === 'heavy' ? 35 : type === 'medium' ? 20 : 10);
      }
    }

    function getStorage(key, fallback) {
      try {
        if (isWX && typeof wx.getStorageSync === 'function') {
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
        if (isWX && typeof wx.setStorageSync === 'function') {
          wx.setStorageSync(key, value);
        } else if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(value));
        }
      } catch (_) {}
    }

    function shareResult(summaryText) {
      if (isWX && typeof wx.shareAppMessage === 'function') {
        let imageUrl = '';
        try {
          if (typeof canvas.toTempFilePathSync === 'function') {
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
          title: summaryText || '早高峰挤地铁：我把早高峰塞爆了，你能撑过体育西路吗？',
          imageUrl: imageUrl
        });
        return 'shared';
      } else if (typeof document !== 'undefined' && canvas.toDataURL) {
        try {
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = 'rush-hour-metro-cctv.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          return 'downloaded';
        } catch (_) {}
      }
      return 'noop';
    }

    function onLoop(cb) {
      const raf =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : function (fn) {
              return setTimeout(function () {
                fn(Date.now());
              }, 16);
            };
      let last = Date.now();
      function tick() {
        const now = Date.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        cb(dt, now);
        raf(tick);
      }
      raf(tick);
    }

    return {
      DESIGN_W: DESIGN_W,
      DESIGN_H: DESIGN_H,
      isWX: isWX,
      canvas: canvas,
      ctx: ctx,
      getSafeTop: function () {
        return safeTop / scale;
      },
      bindInput: bindInput,
      beginFrame: beginFrame,
      endFrame: endFrame,
      vibrate: vibrate,
      getStorage: getStorage,
      setStorage: setStorage,
      shareResult: shareResult,
      onLoop: onLoop
    };
  }

  const exported = {
    DESIGN_W: DESIGN_W,
    DESIGN_H: DESIGN_H,
    isWeChatEnv: isWeChatEnv,
    createPlatform: createPlatform
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.MetroGame = root.MetroGame || {};
    root.MetroGame.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
