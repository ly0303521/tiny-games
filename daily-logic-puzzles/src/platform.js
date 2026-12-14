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
      safeTop = (sys.statusBarHeight || 20) + 40;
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
            safeTop = Math.max(12, Math.round(menu.bottom + 6));
          }
        } catch (e) {
          safeTop = (sys.statusBarHeight || 20) + 40;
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
          handlers.onDown && handlers.onDown(pt.x, pt.y, 0);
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

        canvas.addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });

        canvas.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          pointerDown = true;
          activePointerId = e.pointerId;
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) {}
          const pt = screenToLogical(e.clientX, e.clientY);
          handlers.onDown && handlers.onDown(pt.x, pt.y, e.button || 0);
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

    function beginFrame(bgColor) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bgColor || '#F7F5F0';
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
        navigator.vibrate(type === 'heavy' ? 30 : type === 'medium' ? 18 : 8);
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
          title: titleText || '每日逻辑 · 我刚通关今天的谜题，敢来比手速吗？',
          imageUrl: imageUrl
        });
        return 'shared';
      }

      // Browser: copy spoiler-free emoji text to clipboard
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        try {
          navigator.clipboard.writeText(shareText);
          return 'copied';
        } catch (_) {}
      }

      // Fallback textarea copy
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

    // WeChat Rewarded Video Ad wrapper (instant preview fallback when AdUnitId is not yet configured)
    function showRewardedAd(onReward, onCancel) {
      if (isWX && rewardedAd) {
        const handleClose = function (res) {
          rewardedAd.offClose(handleClose);
          if (!res || res.isEnded) {
            onReward && onReward();
          } else {
            onCancel && onCancel('需完整观看广告才能领取提示');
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
                // Graceful fallback if no fill
                onReward && onReward();
              });
          });
        return;
      }

      // Dev / Browser / Pre-traffic-master preview mode: reward directly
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
        return Math.max(12, Math.min(96, (safeTop - offsetY) / scale));
      },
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
    isWeChatEnv: isWeChatEnv,
    createPlatform: createPlatform
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
