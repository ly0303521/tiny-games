// 微信小游戏入口文件 (WeChat Mini Game Entry)
const Platform = require('./src/platform.js');
const Audio = require('./src/audio.js');
const PRNG = require('./src/prng.js');
const Config = require('./src/config.js');
const Track = require('./src/track.js');
const Engine = require('./src/engine.js');
const Renderer = require('./src/renderer.js');
const Game = require('./src/game.js');

// 开通微信流量主后，将激励视频广告位 ID 填在此处：
const REWARDED_AD_UNIT_ID = '';

const platform = Platform.createPlatform({
  runtime: 'wx-minigame',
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

if (typeof wx !== 'undefined') {
  if (typeof wx.onHide === 'function') {
    wx.onHide(function () { game.pause(); });
  }
  if (typeof wx.onShow === 'function') {
    wx.onShow(function () { game.resume(); });
  }
}

game.start();
