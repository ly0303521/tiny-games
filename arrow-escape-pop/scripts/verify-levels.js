#!/usr/bin/env node
const LevelGen = require('../src/level-gen.js');
const Physics = require('../src/physics.js');

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ ASSERTION FAILED:', msg);
    process.exit(1);
  }
}

console.log('=== Verifying Arrow Escape Levels (Lv 1..25) ===');
const t0 = Date.now();
for (let lvl = 1; lvl <= 25; lvl++) {
  const data = LevelGen.generateLevel(lvl);
  const ver = LevelGen.verifySolvable(data.rows, data.cols, data.blocks, data.pillars);
  assert(ver.solvable, 'Level ' + lvl + ' is NOT solvable!');
  assert(ver.initialMovable >= 1, 'Level ' + lvl + ' has 0 initial movable blocks!');

  if (lvl <= 9) {
    console.log(
      '  Lv ' + lvl + ' (' + data.shape + ' ' + data.rows + 'x' + data.cols +
      '): blocks=' + data.blocks.length +
      ', pillars=' + (data.pillars || []).length +
      ', keys=' + data.blocks.filter(function (b) { return b.keyRole === 'key'; }).length +
      ', ice=' + data.blocks.filter(function (b) { return b.ice > 0; }).length +
      ', initialOpen=' + ver.initialMovable +
      ', waves=' + ver.waves +
      ', avgWidth=' + ver.avgWidth.toFixed(2)
    );
  }

  // Simulate playing the entire level in Physics until cleared!
  const world = Physics.createWorld(data, { x: 18, y: 170, size: 354 });
  let guard = 0;
  while (Physics.countRemaining(world) > 0 && guard < 200) {
    guard++;
    const movable = Physics.findMovableBlock(world);
    assert(movable, 'Physics got stuck on level ' + lvl + ' with ' + Physics.countRemaining(world) + ' remaining!');
    const ev = Physics.tapBlock(world, movable, false);
    assert(ev.type === 'escape', 'Expected escape event for movable block');
    // Step physics until flying block leaves screen
    for (let f = 0; f < 45; f++) Physics.step(world, 0.02);
  }
  assert(Physics.countRemaining(world) === 0, 'Level ' + lvl + ' did not clear completely');
}
const dt1 = Date.now() - t0;
console.log('✅ Campaign Lv 1..25: 25/25 solvable + Physics full-clear verified in ' + dt1 + 'ms (avg ' + (dt1 / 25).toFixed(1) + 'ms)');

console.log('\n=== Verifying Daily Devil Challenges (25 dates) ===');
const t1 = Date.now();
let totalWaves = 0;
let totalOpen = 0;
for (let d = 1; d <= 25; d++) {
  const seed = 'daily-2026-12-' + String(d).padStart(2, '0');
  const data = LevelGen.generateLevel(1, { isDaily: true, seed: seed });
  const ver = LevelGen.verifySolvable(data.rows, data.cols, data.blocks, data.pillars);
  assert(ver.solvable, 'Daily ' + seed + ' is NOT solvable!');
  totalWaves += ver.waves;
  totalOpen += ver.initialMovable;
}
const dt2 = Date.now() - t1;
console.log(
  '✅ Daily Devil: 25/25 solvable verified in ' + dt2 + 'ms (avg ' + (dt2 / 25).toFixed(1) +
  'ms, avg open=' + (totalOpen / 25).toFixed(1) + ', avg waves=' + (totalWaves / 25).toFixed(1) + ')'
);

console.log('\n=== Verifying Headless Game Controller & Renderer Smoke Test ===');
const PRNG = require('../src/prng.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function createMockCtx() {
  const noop = function () {};
  return {
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, strokeText: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop, arc: noop,
    fill: noop, stroke: noop, clip: noop, fillRect: noop, strokeRect: noop, fillText: noop,
    setLineDash: noop,
    createLinearGradient: function () { return { addColorStop: noop }; },
    createRadialGradient: function () { return { addColorStop: noop }; },
    setTransform: noop
  };
}

const mockStore = {};
let tapHandler = null;
let loopCb = null;
const mockPlatform = {
  DESIGN_W: 390, DESIGN_H: 844, isWX: false, ctx: createMockCtx(),
  getView: function () { return { x: 0, y: 0, w: 390, h: 844, top: 12, bottom: 832, extra: 152 }; },
  bindInput: function (h) { tapHandler = h.onTap; },
  beginFrame: function () {}, endFrame: function () {},
  vibrate: function () {},
  getStorage: function (k, fb) { return k in mockStore ? mockStore[k] : fb; },
  setStorage: function (k, v) { mockStore[k] = v; },
  shareResult: function () { return 'copied'; },
  showRewardedAd: function (onReward) { onReward && onReward(); },
  onLoop: function (cb) { loopCb = cb; }
};
const mockAudio = {
  unlock: function () {}, isEnabled: function () { return true; }, toggle: function () { return false; },
  playButton: function () {}, playEscape: function () {}, playBonk: function () {},
  playFrozen: function () {}, playLocked: function () {}, playUnlock: function () {}, playIceCrack: function () {}, playShatter: function () {},
  playBomb: function () {}, playShuffle: function () {}, playWin: function () {}, playFail: function () {}
};

const g = Game.createGame({
  platform: mockPlatform,
  audio: mockAudio,
  prng: PRNG,
  levelGen: LevelGen,
  physics: Physics,
  renderer: Renderer
});
g.start();
loopCb(0.016);
assert(g.state.screen === 'home' && g.state.hitAreas.length >= 3, 'Home screen render failed');

// Start Lv 8 (10x10 Master Hell with pillars + key-locks + multi-layer ice!), exercise Hint, Hammer, and full clear!
g.startLevel(8, false);
loopCb(0.016);
assert(g.state.screen === 'play' && g.state.play.world.blocks.length >= 25, 'Lv8 failed to start');
assert(g.state.play.world.pillars.length >= 3, 'Lv8 missing steel pillars');

// Click Hint button via hitAreas
const hintBtn = g.state.hitAreas.find(function (h) { return h.id === 'tool_hint'; });
assert(hintBtn, 'Hint button missing');
tapHandler(hintBtn.x + 10, hintBtn.y + 10);
assert(g.state.play.hintBlockId > 0, 'Hint did not highlight a movable block');

// Click Hammer button and shatter one block
const hammerBtn = g.state.hitAreas.find(function (h) { return h.id === 'tool_hammer'; });
tapHandler(hammerBtn.x + 10, hammerBtn.y + 10);
assert(g.state.play.hammerMode === true, 'Hammer mode did not activate');
const firstIdle = g.state.play.world.blocks.find(function (b) { return b.state === 'idle'; });
tapHandler(firstIdle.x + firstIdle.pw * 0.5, firstIdle.y + firstIdle.ph * 0.5);
assert(g.state.play.hammerMode === false && firstIdle.state === 'gone', 'Hammer did not shatter target block');

// Clear all remaining blocks by tapping movable blocks cleanly
let steps = 0;
while (g.state.modal !== 'win' && steps < 100) {
  steps++;
  const m = Physics.findMovableBlock(g.state.play.world);
  assert(m, 'No movable block found mid-level');
  tapHandler(m.x + m.pw * 0.5, m.y + m.ph * 0.5);
  for (let f = 0; f < 40; f++) loopCb(0.02);
}
assert(g.state.modal === 'win' && g.state.stats.levelsCleared === 1, 'Victory modal did not trigger cleanly');
console.log('✅ End-to-end headless controller, tools, physics & renderer smoke test passed!');

// Exercise the actual WeChat layout transform and inverse touch mapping with
// compact, notched and tall screens. Keep the renderer independent of DPR.
const Platform = require('../src/platform.js');
for (const [width, height, menu, bottom, dpr] of [
  [320, 568, 64, 0, 2], [390, 844, 88, 34, 3], [430, 960, 91, 34, 3]
]) {
  let touch, frame, crop;
  global.wx = {
    getWindowInfo: () => ({
      windowWidth: width, windowHeight: height, pixelRatio: dpr,
      safeArea: { bottom: height - bottom }
    }),
    createCanvas: () => ({
      getContext: createMockCtx,
      toTempFilePathSync: (rect) => { crop = rect; return 'preview'; }
    }),
    getMenuButtonBoundingClientRect: () => ({ bottom: menu }),
    onTouchStart: (cb) => { touch = cb; },
    shareAppMessage: () => {}
  };
  const platform = Platform.createPlatform();
  platform.onLoop = (cb) => { frame = () => cb(0.016); };
  const game = Game.createGame({ platform, audio: mockAudio, prng: PRNG, levelGen: LevelGen, physics: Physics, renderer: Renderer });
  game.start();
  frame();
  const v = platform.getView();
  const k = width / v.w;
  function press(id) {
    const area = game.state.hitAreas.find((a) => a.id === id);
    assert(area, 'Missing button ' + id);
    const clientX = (area.x + area.w / 2 - v.x) * k;
    const clientY = (area.y + area.h / 2 - v.y) * k;
    touch({ changedTouches: [{ clientX, clientY }] });
    frame();
  }
  function checkBounds() {
    for (const a of game.state.hitAreas) {
      assert((a.y - v.y) * k >= menu && (a.y + a.h - v.y) * k <= height - bottom, a.id + ' overlaps system UI');
      assert(a.x >= v.x && a.x + a.w <= v.x + v.w, a.id + ' exceeds screen width');
    }
  }
  checkBounds();
  press('show_help');
  checkBounds();
  assert(!game.state.hitAreas.some(a => a.id === 'start_campaign'), 'Help must isolate home buttons');
  const statsBefore = JSON.stringify(game.state.stats);
  const demo = game.state.demo;
  for (let i = 0; i < 120; i++) frame();
  assert(demo.hit && demo.step === 0, 'First tap must collide');
  press('demo_pause');
  const pausedAt = demo.time;
  frame();
  assert(demo.time === pausedAt, 'Pause did not freeze the demo');
  press('demo_pause');
  for (let i = 0; i < 190; i++) frame();
  assert(demo.step === 1 && demo.world.blocks[1].state !== 'idle', 'Green arrow should leave first');
  for (let i = 0; i < 220; i++) frame();
  assert(Physics.countRemaining(demo.world) === 0, 'Demo must clear both arrows');
  for (let i = 0; i < 45; i++) frame();
  assert(game.state.demo !== demo, 'Demo must loop');
  press('demo_replay');
  assert(game.state.demo.time < 0.05 && !game.state.demo.hit, 'Replay must reset the scene');
  press('close_help');
  assert(!game.state.demo && JSON.stringify(game.state.stats) === statsBefore, 'Demo changed saved progress');
  press('start_daily');
  assert(game.state.play.levelData.isDaily, 'Daily hit target misplaced');
  checkBounds();
  game.state.modal = 'fail';
  frame();
  assert(!game.state.hitAreas.some((a) => a.id === 'tool_hint'), 'Tool behind fail modal is tappable');
  checkBounds();
  press('revive_hearts');
  assert(!game.state.modal, 'Revive must dismiss the modal');
  game.state.modal = 'win';
  frame();
  checkBounds();
  press('share_win');
  assert(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= width * dpr &&
    crop.y + crop.height <= height * dpr && Math.abs(crop.width / crop.height - 1.25) < 0.01, 'Invalid share card');
  delete global.wx;
}
console.log('✅ WeChat safe areas, touch mapping, modals and share crop verified');

console.log('\n🎉 ALL ARROW ESCAPE GENERATOR & PHYSICS INVARIANTS PASSED!');
