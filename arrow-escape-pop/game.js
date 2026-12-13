// 微信小游戏入口文件 (WeChat Mini Game Entry)
const Platform = require('./src/platform.js');
const Audio = require('./src/audio.js');
const PRNG = require('./src/prng.js');
const LevelGen = require('./src/level-gen.js');
const Physics = require('./src/physics.js');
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
  levelGen: LevelGen,
  physics: Physics,
  renderer: Renderer
});

game.start();
