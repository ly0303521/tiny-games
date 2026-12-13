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

      if (adUnitId && typeof wx.createRewardedVideoAd === 'function') {
        try {
          rewardedAd = wx.createRewardedVideoAd({ adUnitId: adUnitId });
          rewardedAd.onError(function () {});
        } catch (_) {
          rewardedAd = null;
        }
      }
    } else {
      canvas = (options && options.canvas) || (typeof document !== 'undefined' ? document.getElementById('game-canvas') : null);
      ctx = canvas ? canvas.getContext('2d') : null;
      safeTop = 12;
    }

    function updateLayout() {
      if (!isWX && canvas) {
        const parent = canvas.parentElement;
        const rect = parent && typeof parent.getBoundingClientRect === 'function'
          ? parent.getBoundingClientRect()
          : {
              width: typeof window !== 'undefined' ? window.innerWidth : DESIGN_W,
              height: typeof window !== 'undefined' ? window.innerHeight : DESIGN_H
            };
        screenW = Math.max(320, rect.width || DESIGN_W);
        screenH = Math.max(480, rect.height || DESIGN_H);
        dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 3);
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

    if (!isWX && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', updateLayout);
    }

    function screenToLogical(clientX, clientY) {
      let sx = clientX;
      let sy = clientY;
      if (!isWX && canvas && typeof canvas.getBoundingClientRect === 'function') {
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
          if (handlers.onTap) handlers.onTap(pt.x, pt.y);
        });
      } else if (canvas && typeof canvas.addEventListener === 'function') {
        canvas.addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });
        canvas.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          const pt = screenToLogical(e.clientX, e.clientY);
          if (e.button === 2 && handlers.onAltTap) {
            handlers.onAltTap(pt.x, pt.y);
          } else if (handlers.onTap) {
            handlers.onTap(pt.x, pt.y);
          }
        });
      }
    }

    function beginFrame(bgColor) {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = bgColor || '#070B14';
      ctx.fillRect(0, 0, screenW, screenH);
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
    }

    function endFrame() {
      if (!ctx) return;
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
          title: titleText || '暗盒激光 · 霓虹光路，你能几束激光洞穿隐藏原子？',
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
          if (!res || res.isEnded) {
            if (onReward) onReward();
          } else if (onCancel) {
            onCancel('完整观看视频后才可领取提示');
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
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.Platform = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
