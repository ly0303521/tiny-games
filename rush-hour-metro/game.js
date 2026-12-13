// 微信小游戏入口文件 (WeChat Mini Game Entry)
const Platform = require('./src/platform.js');
const Audio = require('./src/audio.js');
const Levels = require('./src/levels.js');
const Physics = require('./src/physics.js');
const Renderer = require('./src/renderer.js');
const Game = require('./src/game.js');

const platform = Platform.createPlatform();
const audio = Audio.createAudio();

const game = Game.createGame({
  platform: platform,
  audio: audio,
  levels: Levels,
  physics: Physics,
  renderer: Renderer
});

game.start();
