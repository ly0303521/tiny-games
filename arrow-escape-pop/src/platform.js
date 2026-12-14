(function (root) {
  const DESIGN_W = 390;
  const DESIGN_H = 844;
  const MIN_H = 668;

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
    let safeTop = 12;
    let safeBottom = 12;
    let view;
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

      safeTop = (sys.statusBarHeight || 20) + 42;
      if (sys.safeArea && sys.safeArea.bottom > 0) {
        safeBottom = Math.max(12, screenH - sys.safeArea.bottom + 4);
      }

      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        try {
          const menu = wx.getMenuButtonBoundingClientRect();
          if (menu && menu.bottom) safeTop = Math.max(12, Math.round(menu.bottom + 6));
        } catch (e) {
          // Retain the status bar fallback.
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
    }

    function updateLayout() {
      if (!isWX) {
        const parent = canvas.parentElement;
        const rect = parent
          ? parent.getBoundingClientRect()
          : { width: window.innerWidth, height: window.innerHeight };
        screenW = Math.max(1, rect.width);
        screenH = Math.max(1, rect.height);
        dpr = Math.min(window.devicePixelRatio || 1, 3);
        canvas.width = Math.round(screenW * dpr);
        canvas.height = Math.round(screenH * dpr);
        canvas.style.width = screenW + 'px';
        canvas.style.height = screenH + 'px';
      }

      // Keep physics centered in the same design coordinates on every aspect ratio.
      // Flexible space above and below the board absorbs menu and gesture insets.
      const usable = Math.max(1, screenH - safeTop - safeBottom);
      scale = Math.min(screenW / DESIGN_W, usable / MIN_H);
      offsetX = (screenW - DESIGN_W * scale) * 0.5;
      offsetY = safeTop + (usable - DESIGN_H * scale) * 0.5;
      const height = Math.min(DESIGN_H, usable / scale);
      const margin = (DESIGN_H - height) * 0.5;
      view = {
        x: -offsetX / scale, y: -offsetY / scale,
        w: screenW / scale, h: screenH / scale,
        top: margin, bottom: DESIGN_H - margin, extra: height - MIN_H
      };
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
        wx.onTouchStart(function (e) {
          if (!e.changedTouches || !e.changedTouches.length) return;
          const t = e.changedTouches[0];
          const pt = screenToLogical(t.clientX, t.clientY);
          handlers.onTap && handlers.onTap(pt.x, pt.y);
        });
      } else {
        canvas.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          const pt = screenToLogical(e.clientX, e.clientY);
          handlers.onTap && handlers.onTap(pt.x, pt.y);
        });
      }
    }

    function beginFrame(bgColor) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bgColor || '#0B1120';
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
            // Crop the pilot, level and scores together at the share card's 5:4 ratio.
            imageUrl = canvas.toTempFilePathSync({
              x: Math.round(offsetX * dpr),
              y: Math.round((offsetY + 134 * scale) * dpr),
              width: Math.round(DESIGN_W * scale * dpr),
              height: Math.round(DESIGN_W * 0.8 * scale * dpr),
              destWidth: 500,
              destHeight: 400
            });
          }
        } catch (_) {}
        wx.shareAppMessage({
          title: titleText || '箭箭脱困 · 第3关差点把我逼疯，你能一遍清屏吗？',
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
      hasRewardedAd: Boolean(rewardedAd),
      canvas: canvas,
      ctx: ctx,
      getView: function () { return view; },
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
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
