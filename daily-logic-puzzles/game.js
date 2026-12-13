// 微信小游戏入口文件 (WeChat Mini Game Entry)
const Platform = require('./src/platform.js');
const Audio = require('./src/audio.js');
const PRNG = require('./src/prng.js');
const Queens = require('./src/queens-engine.js');
const Zip = require('./src/zip-engine.js');
const Tango = require('./src/tango-engine.js');
const Renderer = require('./src/renderer.js');
const Game = require('./src/game.js');

// 开通微信流量主后，将激励视频广告位 ID 填在此处：
const REWARDED_AD_UNIT_ID = '';

const platform = Platform.createPlatform({
  rewardedAdUnitId: REWARDED_AD_UNIT_ID
});
const audio = Audio.createAudio();

const game = Game.createGame({
  platform: platform,
  audio: audio,
  prng: PRNG,
  queens: Queens,
  zip: Zip,
  tango: Tango,
  renderer: Renderer
});

game.start();
