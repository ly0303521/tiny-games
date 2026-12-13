(function (root) {
  const DESIGN_W = 390;
  const DESIGN_H = 844;

  function isWeChatEnv() {
    return typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  }

  function createPlatform(options) {
    const isWX = isWeChatEnv();
    const adUnitId = (options && options.rewardedAdUnitId) || '';
    let canvas;
    let ctx;
    let screenW = DESIGN_W;
    let screenH = DESIGN_H;
    let dpr = 1;
    let scale = 1;
    let offsetX = 0;
    let offsetY = 0;
    let safeTop = 14;
    let rewardedAd = null;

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
          if (menu && menu.bottom) safeTop = Math.max(12, Math.round(menu.bottom + 6));
        } catch (_) {
          safeTop = (sys.statusBarHeight || 20) + 6;
        }
      }

      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({
          withShareTicket: true,
          menus: ['shareAppMessage', 'shareTimeline']
        });
      }

      if (adUnitId && typeof wx.createRewardedVideoAd === 'function') {
        try {
          rewardedAd = wx.createRewardedVideoAd({ adUnitId: adUnitId });
          rewardedAd.onError(function () {});
        } catch (_) {
          rewardedAd = null;
        }
      }
    } else {
      canvas = (options && options.canvas) || document.getElementById('game-canvas');
      ctx = canvas.getContext('2d');
      safeTop = 12;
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

    function createOffscreenCanvas(w, h) {
      if (isWX && typeof wx.createCanvas === 'function') {
        const off = wx.createCanvas();
        off.width = w;
        off.height = h;
        return off;
      }
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        return off;
      }
      return null;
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
      let activeTouchId = null;

      if (isWX) {
        wx.onTouchStart(function (e) {
          if (!e.changedTouches || !e.changedTouches.length) return;
          const t = e.changedTouches[0];
          activeTouchId = t.identifier;
          const pt = screenToLogical(t.clientX, t.clientY);
          if (handlers.onPointerDown) handlers.onPointerDown(pt.x, pt.y);
          else if (handlers.onTap) handlers.onTap(pt.x, pt.y);
        });

        wx.onTouchMove(function (e) {
          if (!e.changedTouches || !e.changedTouches.length) return;
          let t = e.changedTouches[0];
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === activeTouchId) {
              t = e.changedTouches[i];
              break;
            }
          }
          const pt = screenToLogical(t.clientX, t.clientY);
          if (handlers.onPointerMove) handlers.onPointerMove(pt.x, pt.y);
        });

        const endTouch = function (e) {
          if (!e.changedTouches || !e.changedTouches.length) return;
          let t = e.changedTouches[0];
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === activeTouchId) {
              t = e.changedTouches[i];
              break;
            }
          }
          activeTouchId = null;
          const pt = screenToLogical(t.clientX, t.clientY);
          if (handlers.onPointerUp) handlers.onPointerUp(pt.x, pt.y);
        };
        wx.onTouchEnd(endTouch);
        if (typeof wx.onTouchCancel === 'function') {
          wx.onTouchCancel(endTouch);
        }
      } else {
        let pointerDown = false;
        let activePointerId = null;

        canvas.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          pointerDown = true;
          activePointerId = e.pointerId;
          if (typeof canvas.setPointerCapture === 'function') {
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch (_) {}
          }
          const pt = screenToLogical(e.clientX, e.clientY);
          if (handlers.onPointerDown) handlers.onPointerDown(pt.x, pt.y);
          else if (handlers.onTap) handlers.onTap(pt.x, pt.y);
        });

        canvas.addEventListener('pointermove', function (e) {
          if (!pointerDown) return;
          if (activePointerId !== null && e.pointerId !== activePointerId) return;
          e.preventDefault();
          const pt = screenToLogical(e.clientX, e.clientY);
          if (handlers.onPointerMove) handlers.onPointerMove(pt.x, pt.y);
        });

        const endPointer = function (e) {
          if (!pointerDown) return;
          if (activePointerId !== null && e.pointerId !== activePointerId) return;
          pointerDown = false;
          activePointerId = null;
          const pt = screenToLogical(e.clientX, e.clientY);
          if (handlers.onPointerUp) handlers.onPointerUp(pt.x, pt.y);
        };
        canvas.addEventListener('pointerup', endPointer);
        canvas.addEventListener('pointercancel', endPointer);

        if (typeof window !== 'undefined') {
          window.addEventListener('keydown', function (e) {
            const code = e.code || e.key;
            if (
              code === 'ArrowLeft' ||
              code === 'ArrowRight' ||
              code === 'ArrowUp' ||
              code === 'ArrowDown' ||
              code === 'Space' ||
              code === ' '
            ) {
              e.preventDefault();
            }
            if (handlers.onKeyDown) handlers.onKeyDown(code, Boolean(e.repeat));
          });

          window.addEventListener('keyup', function (e) {
            const code = e.code || e.key;
            if (handlers.onKeyUp) handlers.onKeyUp(code);
          });
        }
      }
    }

    function beginFrame(bgColor) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bgColor || '#0C1222';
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

    function shareResult(shareText, titleText) {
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
          title: titleText || '流沙方块 · 我触发了超级雪崩连击，你能冲多少分？',
          imageUrl: imageUrl
        });
        return 'shared';
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        try {
          navigator.clipboard.writeText(shareText);
          return 'copied';
        } catch (_) {}
      }
      if (typeof document !== 'undefined') {
        try {
          const ta = document.createElement('textarea');
          ta.value = shareText;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          return 'copied';
        } catch (_) {}
      }
      return 'noop';
    }

    function showRewardedAd(onReward, onCancel) {
      if (isWX && rewardedAd) {
        const handleClose = function (res) {
          rewardedAd.offClose(handleClose);
          if (!res || res.isEnded) onReward && onReward();
          else onCancel && onCancel('完整观看后才可领取奖励');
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
                onReward && onReward();
              });
          });
        return;
      }
      onReward && onReward();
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
        return Math.min(96, safeTop / scale);
      },
      createOffscreenCanvas: createOffscreenCanvas,
      bindInput: bindInput,
      beginFrame: beginFrame,
      endFrame: endFrame,
      vibrate: vibrate,
      getStorage: getStorage,
      setStorage: setStorage,
      shareResult: shareResult,
      showRewardedAd: showRewardedAd,
      onLoop: onLoop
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
    root.SandtrisFlow = root.SandtrisFlow || {};
    root.SandtrisFlow.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
