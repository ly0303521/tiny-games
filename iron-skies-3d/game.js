// 微信小游戏入口。主画布是 WebGL，HUD 画在离屏 2D 画布上再合成到画面。
const Platform = require('./src/platform.js');
const Audio = require('./src/audio.js');
const Game = require('./src/game.js');

const REWARDED_AD_UNIT_ID = '';

const platform = Platform.createPlatform({
  runtime: 'wx-minigame',
  rewardedAdUnitId: REWARDED_AD_UNIT_ID
});
const audio = Audio.createAudio();
const wsUrl = (typeof wx !== 'undefined' && wx.getStorageSync) ? (wx.getStorageSync('iron-skies-ws') || '') : '';

const game = Game.createGame({
  platform: platform,
  audio: audio,
  wsUrl: wsUrl || undefined,
  autoConnect: !!wsUrl
});

if (typeof wx !== 'undefined') {
  if (typeof wx.onHide === 'function') wx.onHide(function () { game.pause(); });
  if (typeof wx.onShow === 'function') wx.onShow(function () { game.resume(); });
}

game.start();
