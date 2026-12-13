// 微信小程序原生页面入口 (WeChat Mini Program Canvas 2D Page)
// 如需嵌入你现有的微信小程序：
// 1. 将整个 engine/ 目录与 pages/race/ 目录复制到你的小程序项目中
// 2. 在 app.json 的 pages（或 subpackages 分包）里注册 "pages/race/race"
// 3. 使用 wx.navigateTo({ url: '/pages/race/race' }) 即可进入赛车！

const Platform = require('../../engine/platform.js');
const Audio = require('../../engine/audio.js');
const PRNG = require('../../engine/prng.js');
const Config = require('../../engine/config.js');
const Track = require('../../engine/track.js');
const Engine = require('../../engine/engine.js');
const Renderer = require('../../engine/renderer.js');
const Game = require('../../engine/game.js');

// 如已开通小程序流量主，将激励视频广告位 ID 填在此处：
const REWARDED_AD_UNIT_ID = '';

Page({
  data: {},

  onReady: function () {
    this._initRaceCanvas();
  },

  _initRaceCanvas: function () {
    const self = this;
    const query = wx.createSelectorQuery().in(this);
    query
      .select('#race-canvas')
      .fields({ node: true, size: true })
      .exec(function (res) {
        if (!res || !res[0] || !res[0].node) {
          wx.showToast({ title: '画布初始化失败，请升级微信版本', icon: 'none' });
          return;
        }
        const canvas = res[0].node;
        const width = res[0].width;
        const height = res[0].height;
        const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = Math.min((sys && sys.pixelRatio) || 2, 2.5);

        const platform = Platform.createPlatform({
          runtime: 'wx-miniprogram',
          canvas: canvas,
          width: width,
          height: height,
          dpr: dpr,
          rewardedAdUnitId: REWARDED_AD_UNIT_ID
        });

        const audio = Audio.createAudio();
        const game = Game.createGame({
          platform: platform,
          audio: audio,
          config: Config,
          prng: PRNG,
          trackApi: Track,
          engine: Engine,
          renderer: Renderer
        });

        self._platform = platform;
        self._game = game;
        game.start();
      });
  },

  onTouchStart: function (e) {
    if (this._platform && e && e.changedTouches) {
      this._platform.dispatchTouch('start', e.changedTouches);
    }
  },

  onTouchMove: function (e) {
    if (this._platform && e && e.changedTouches) {
      this._platform.dispatchTouch('move', e.changedTouches);
    }
  },

  onTouchEnd: function (e) {
    if (this._platform && e && e.changedTouches) {
      this._platform.dispatchTouch('end', e.changedTouches);
    }
  },

  onTouchCancel: function (e) {
    if (this._platform && e && e.changedTouches) {
      this._platform.dispatchTouch('cancel', e.changedTouches);
    }
  },

  onHide: function () {
    if (this._game) this._game.pause();
  },

  onShow: function () {
    if (this._game) this._game.resume();
  },

  onUnload: function () {
    if (this._game) {
      this._game.destroy();
      this._game = null;
      this._platform = null;
    }
  },

  onShareAppMessage: function () {
    if (this._game) {
      return this._game.getSharePayload();
    }
    return {
      title: '🏎️《极速霓虹》微信里的极品飞车：漂移氮气+警匪追击！',
      path: '/pages/race/race'
    };
  },

  onShareTimeline: function () {
    const payload = this._game ? this._game.getSharePayload() : { title: '🏎️《极速霓虹》街头狂飙！' };
    return { title: payload.title };
  }
});
