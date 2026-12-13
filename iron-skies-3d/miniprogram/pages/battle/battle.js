// 微信小程序页面：下层 WebGL 战场，上层透明 2D HUD。
// 嵌入已有小程序时，把 engine/ 与 pages/battle/ 拷进去，并在 app.json 注册 pages/battle/battle。

const Platform = require('../../engine/platform.js');
const Audio = require('../../engine/audio.js');
const Game = require('../../engine/game.js');

const REWARDED_AD_UNIT_ID = '';

Page({
  data: {
    promptShow: false,
    promptTitle: '',
    promptValue: '',
    serverLabel: '设置联机服务器'
  },

  onReady: function () {
    this._initCanvases();
  },

  _initCanvases: function () {
    const self = this;
    const query = wx.createSelectorQuery().in(this);
    query.select('#gl-canvas').fields({ node: true, size: true });
    query.select('#hud-canvas').fields({ node: true, size: true });
    query.exec(function (res) {
      if (!res || !res[0] || !res[0].node || !res[1] || !res[1].node) {
        wx.showToast({ title: '画布初始化失败，请升级微信', icon: 'none' });
        return;
      }
      const glCanvas = res[0].node;
      const hudCanvas = res[1].node;
      const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      const dpr = Math.min((sys && sys.pixelRatio) || 2, 2);
      let wsUrl = '';
      try { wsUrl = wx.getStorageSync('iron-skies-ws') || ''; } catch (_) {}
      self.setData({ serverLabel: wsUrl ? ('联机 ' + wsUrl.replace(/^wss?:\/\//, '').slice(0, 28)) : '点此设置 wss 服务器' });

      const platform = Platform.createPlatform({
        runtime: 'wx-miniprogram',
        glCanvas: glCanvas,
        hudCanvas: hudCanvas,
        width: res[1].width || res[0].width,
        height: res[1].height || res[0].height,
        dpr: dpr,
        rewardedAdUnitId: REWARDED_AD_UNIT_ID
      });
      const audio = Audio.createAudio();
      const game = Game.createGame({
        platform: platform,
        audio: audio,
        wsUrl: wsUrl || undefined,
        autoConnect: !!wsUrl,
        requestText: function (title, def, cb) {
          self._promptCb = cb;
          self.setData({ promptShow: true, promptTitle: title, promptValue: def || '' });
        }
      });
      self._platform = platform;
      self._game = game;
      game.start();
    });
  },

  onEditServer: function () {
    const self = this;
    let current = '';
    try { current = wx.getStorageSync('iron-skies-ws') || ''; } catch (_) {}
    this._promptCb = function (value) {
      const url = String(value || '').trim();
      try { wx.setStorageSync('iron-skies-ws', url); } catch (_) {}
      self.setData({ serverLabel: url ? ('联机 ' + url.replace(/^wss?:\/\//, '').slice(0, 28)) : '点此设置 wss 服务器' });
      wx.showToast({ title: url ? '已保存，重新进入后连接' : '已清除服务器地址', icon: 'none' });
    };
    this.setData({
      promptShow: true,
      promptTitle: '联机服务器 wss:// 地址',
      promptValue: current
    });
  },

  onPromptInput: function (e) {
    this.setData({ promptValue: e.detail.value });
  },

  onPromptOk: function () {
    const cb = this._promptCb;
    const value = this.data.promptValue;
    this._promptCb = null;
    this.setData({ promptShow: false });
    if (cb) cb(value);
  },

  onPromptCancel: function () {
    const cb = this._promptCb;
    this._promptCb = null;
    this.setData({ promptShow: false });
    if (cb) cb(null);
  },

  noop: function () {},

  onTouchStart: function (e) {
    if (this._platform && e && e.changedTouches) this._platform.dispatchTouch('start', e.changedTouches);
  },
  onTouchMove: function (e) {
    if (this._platform && e && e.changedTouches) this._platform.dispatchTouch('move', e.changedTouches);
  },
  onTouchEnd: function (e) {
    if (this._platform && e && e.changedTouches) this._platform.dispatchTouch('end', e.changedTouches);
  },
  onTouchCancel: function (e) {
    if (this._platform && e && e.changedTouches) this._platform.dispatchTouch('cancel', e.changedTouches);
  },

  onHide: function () {
    if (this._game) this._game.pause();
  },
  onShow: function () {
    if (this._game) this._game.resume();
  },
  onUnload: function () {
    if (this._game) this._game.destroy();
    this._game = null;
    this._platform = null;
  }
});
