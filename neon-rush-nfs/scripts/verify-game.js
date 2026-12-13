#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const PRNG = require('../src/prng.js');
const Config = require('../src/config.js');
const Track = require('../src/track.js');
const Engine = require('../src/engine.js');
const Platform = require('../src/platform.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function createMockCtx() {
  let ops = 0;
  let nanErrors = [];
  function checkNums(fnName, args) {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'number' && !Number.isFinite(args[i])) {
        nanErrors.push(fnName + ' arg[' + i + ']=' + args[i]);
      }
    }
  }
  const noopGrad = { addColorStop: function () {} };
  return {
    get ops() { return ops; },
    get nanErrors() { return nanErrors; },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    setTransform: function () { checkNums('setTransform', arguments); ops++; },
    save: function () { ops++; },
    restore: function () { ops++; },
    translate: function () { checkNums('translate', arguments); ops++; },
    scale: function () { checkNums('scale', arguments); ops++; },
    rotate: function () { checkNums('rotate', arguments); ops++; },
    beginPath: function () { ops++; },
    closePath: function () { ops++; },
    clip: function () { ops++; },
    rect: function () { checkNums('rect', arguments); ops++; },
    moveTo: function () { checkNums('moveTo', arguments); ops++; },
    lineTo: function () { checkNums('lineTo', arguments); ops++; },
    quadraticCurveTo: function () { checkNums('quadraticCurveTo', arguments); ops++; },
    arcTo: function () { checkNums('arcTo', arguments); ops++; },
    arc: function () { checkNums('arc', arguments); ops++; },
    ellipse: function () { checkNums('ellipse', arguments); ops++; },
    fillRect: function () { checkNums('fillRect', arguments); ops++; },
    strokeRect: function () { checkNums('strokeRect', arguments); ops++; },
    fill: function () { ops++; },
    stroke: function () { ops++; },
    fillText: function () { checkNums('fillText', arguments); ops++; },
    createLinearGradient: function () { checkNums('createLinearGradient', arguments); ops++; return noopGrad; },
    createRadialGradient: function () { checkNums('createRadialGradient', arguments); ops++; return noopGrad; }
  };
}

function assertHitAreasClean(hitAreas, label) {
  for (let i = 0; i < hitAreas.length; i++) {
    const a = hitAreas[i];
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 390.5 && a.y + a.h <= 844.5,
      label + ' hitArea out of bounds: ' + a.id + ' ' + JSON.stringify(a));
    for (let j = i + 1; j < hitAreas.length; j++) {
      const b = hitAreas[j];
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      assert.strictEqual(overlap, false, label + ' hitAreas overlap: ' + a.id + ' vs ' + b.id);
    }
  }
}

function createMockAudio() {
  let enabled = true;
  const noop = function () {};
  return {
    unlock: noop,
    isEnabled: function () { return enabled; },
    toggle: function () { enabled = !enabled; return enabled; },
    updateEngine: noop,
    stopEngine: noop,
    destroy: noop,
    playButton: noop,
    playBuy: noop,
    playError: noop,
    playCountdown: noop,
    playNitro: noop,
    playGearShift: noop,
    playDriftBoost: noop,
    playNearMiss: noop,
    playCrash: noop,
    playTakedown: noop,
    playCheckpoint: noop,
    playFinish: noop
  };
}

function tapHitById(game, id, predicate) {
  const hits = game.getState().hitAreas;
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (h.id === id && (!predicate || predicate(h))) {
      game.handleTap(h.x + h.w * 0.5, h.y + h.h * 0.5);
      return h;
    }
  }
  throw new Error('Hit area not found: ' + id);
}

console.log('=== 1. Verifying All 6 Tracks + Daily Track ===');
for (let i = 0; i < Config.TRACKS.length; i++) {
  const tDef = Config.TRACKS[i];
  const tr = Track.buildTrack(tDef, Config, PRNG, tDef.id);
  assert.ok(tr.segments.length >= 600, tDef.id + ' should have >= 600 segments');
  const endY = tr.segments[tr.segments.length - 1].p2.world.y;
  assert.ok(Math.abs(endY) < 1e-3, tDef.id + ' elevation must close cleanly to 0, got ' + endY);
  const checkpoints = tr.segments.filter(function (s) { return s.checkpoint; });
  assert.strictEqual(checkpoints.length, 2, tDef.id + ' must have 2 checkpoints');
  const finish = tr.segments.filter(function (s) { return s.finish; });
  assert.strictEqual(finish.length, 4, tDef.id + ' must have start/finish strip');
}
const daily1 = Track.buildDailyTrack(Config, PRNG, new Date(2026, 11, 13, 8, 0, 0));
const daily2 = Track.buildDailyTrack(Config, PRNG, new Date(2026, 11, 13, 22, 30, 0));
assert.strictEqual(daily1.segments.length, daily2.segments.length, 'Daily track must be deterministic per local date');
assert.strictEqual(daily1.id, daily2.id, 'Daily track ID must match on same local date');
assert.notStrictEqual(
  PRNG.getDailySeed(new Date(2026, 11, 13, 12, 0, 0)),
  PRNG.getDailySeed(new Date(2026, 11, 14, 12, 0, 0)),
  'Different dates must yield different daily seeds'
);
console.log('✔ All 6 tracks + deterministic Daily track verified');

console.log('=== 2. Verifying Racing Physics, Drift, NOS, Near-Miss & Police Takedown ===');
const prof = Engine.createDefaultProfile();
const sess = Engine.createRaceSession({
  config: Config,
  trackApi: Track,
  prng: PRNG,
  mode: 'race',
  trackId: 'neon_bay',
  profile: prof
});

// Finish countdown
for (let f = 0; f < 180; f++) {
  Engine.step(sess, 0.02, { steer: 0, drift: false, nitro: false }, Config, Track);
}
assert.strictEqual(sess.phase, 'racing', 'Session should enter racing phase after countdown');

// Accelerate to high speed
for (let f = 0; f < 220; f++) {
  Engine.step(sess, 0.02, { steer: 0, drift: false, nitro: false }, Config, Track);
}
assert.ok(sess.kmh > 220, 'Car must accelerate above 220 km/h, got ' + sess.kmh.toFixed(1));
assert.ok(sess.gear >= 4, 'Car should shift into high gear, got G' + sess.gear);

// Test Drift charging NOS & Drift-exit boost
sess.nos = 20;
const nosBeforeDrift = sess.nos;
for (let f = 0; f < 55; f++) {
  Engine.step(sess, 0.02, { steer: 0.9, drift: true, nitro: false }, Config, Track);
}
assert.strictEqual(sess.drifting, true, 'Car should actively drift');
assert.ok(sess.nos > nosBeforeDrift + 12, 'Drifting must rapidly recharge NOS');
assert.ok(sess.totalDriftScore > 240, 'Drifting must accrue Drift Score');
Engine.step(sess, 0.02, { steer: 0, drift: false, nitro: false }, Config, Track);
assert.ok(sess.driftBoostTimer > 0.5, 'Releasing a solid drift must grant Drift Exit Boost');

// Test Nitro boost exceeding normal top speed
sess.nos = 90;
sess.playerX = 0;
for (let f = 0; f < 90; f++) {
  Engine.step(sess, 0.02, { steer: 0, drift: false, nitro: true }, Config, Track);
}
assert.ok(sess.topSpeedReached > sess.stats.topSpeedKmh + 25, 'NOS must push speed well above normal topSpeedKmh');
assert.ok(sess.fovDynamic > Config.FIELD_OF_VIEW + 5, 'NOS must dynamically widen camera FOV');

// Test Police Pursuit + Takedown
const pursuit = Engine.createRaceSession({
  config: Config,
  trackApi: Track,
  prng: PRNG,
  mode: 'pursuit',
  trackId: 'midnight_express',
  profile: prof
});
pursuit.phase = 'racing';
pursuit.speed = 290 * Engine.KMH_TO_WORLD;
pursuit.kmh = 290;
pursuit.nos = 80;
pursuit.playerX = 0;
pursuit.police.push({
  id: 'cop_test',
  x: 0.25,
  targetX: 0.25,
  z: (pursuit.position + Config.PLAYER_Z + 120) % pursuit.track.totalLength,
  relZ: 120,
  speed: pursuit.speed,
  role: 'chaser',
  hp: 100,
  wrecked: false,
  wreckTimer: 0,
  spinVel: 0,
  ramCooldown: 0,
  sirenOffset: 0
});
Engine.step(pursuit, 0.02, { steer: 0.5, drift: false, nitro: true }, Config, Track);
assert.strictEqual(pursuit.takedownCount, 1, 'Boosting into flanking police interceptor must trigger Takedown');
assert.ok(pursuit.bounty >= 1500, 'Takedown must award substantial Bounty');
console.log('✔ Physics, Drift + Exit Boost, NOS Surge, and Police Takedown verified');

console.log('=== 3. Verifying Garage Progression, Upgrades, Paint & Neon ===');
let p = Engine.createDefaultProfile();
p.cash = 10000;
const buyCarRes = Engine.buyOrSelectCar(p, 'rx7', Config);
assert.strictEqual(buyCarRes.ok, true);
assert.strictEqual(buyCarRes.action, 'bought');
p = buyCarRes.profile;
const statsBefore = Config.computeCarEffectiveStats('rx7', p.upgrades);
const upgRes = Engine.buyUpgrade(p, 'rx7', 'engine', Config);
assert.strictEqual(upgRes.ok, true);
p = upgRes.profile;
const statsAfter = Config.computeCarEffectiveStats('rx7', p.upgrades);
assert.strictEqual(statsAfter.topSpeedKmh, statsBefore.topSpeedKmh + 8, 'Engine upgrade must raise topSpeedKmh by +8');
const paintRes = Engine.selectOrBuyPaint(p, 'rx7', 'gold', Config);
assert.strictEqual(paintRes.ok, true);
const neonRes = Engine.selectOrBuyNeon(paintRes.profile, 'rx7', 'violet', Config);
assert.strictEqual(neonRes.ok, true);
console.log('✔ Garage car purchase, upgrades, paint & neon underglow verified');

console.log('=== 4. Verifying WeChat Mini Program Canvas 2D Adapter + Full UI Flow ===');
const mockCtx = createMockCtx();
let rafScheduled = 0;
let rafCancelled = 0;
const mockMiniProgramCanvas = {
  width: 0,
  height: 0,
  getContext: function (type) {
    assert.strictEqual(type, '2d');
    return mockCtx;
  },
  requestAnimationFrame: function () {
    rafScheduled++;
    return rafScheduled;
  },
  cancelAnimationFrame: function () {
    rafCancelled++;
  }
};

const mpPlatform = Platform.createPlatform({
  runtime: 'wx-miniprogram',
  canvas: mockMiniProgramCanvas,
  width: 390,
  height: 844,
  dpr: 2
});
assert.strictEqual(mpPlatform.runtime, 'wx-miniprogram');
assert.strictEqual(mockMiniProgramCanvas.width, 780);
assert.strictEqual(mockMiniProgramCanvas.height, 1688);

const game = Game.createGame({
  platform: mpPlatform,
  audio: createMockAudio(),
  config: Config,
  prng: PRNG,
  trackApi: Track,
  engine: Engine,
  renderer: Renderer
});
game.start();
assert.ok(rafScheduled >= 1, 'Mini Program must schedule frames via canvas.requestAnimationFrame');

// Render Home -> Tracks -> Garage (both tabs) -> Race (multi-touch!) -> Pause -> Result
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'home');
assert.ok(mockCtx.ops > 50, 'Home screen must render live demo road + UI');

tapHitById(game, 'mode_race');
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'tracks');

tapHitById(game, 'go_home');
game.tick(0.016);
tapHitById(game, 'open_garage');
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'garage');

tapHitById(game, 'garage_tab', function (h) { return h.tab === 'style'; });
game.tick(0.016);
tapHitById(game, 'garage_tab', function (h) { return h.tab === 'upgrades'; });
game.tick(0.016);

// Launch Race via Quick Start
tapHitById(game, 'quick_start');
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'race');

// Simulate Mini Program multi-touch: finger 1 steers left on road, finger 2 holds DRIFT, finger 3 taps NOS
mpPlatform.dispatchTouch('start', [
  { identifier: 1, x: 80, y: 450 },
  { identifier: 2, x: 60, y: 760 }
]);
assert.ok(game.getState().input.steer < -0.5, 'Touch 1 on left road must steer left');
assert.strictEqual(game.getState().input.drift, true, 'Simultaneous touch 2 on DRIFT must engage drift');
mpPlatform.dispatchTouch('move', [{ identifier: 1, x: 165, y: 450 }]);
assert.ok(game.getState().input.steer > 0.5, 'Dragging finger 1 right must analog-steer right');
mpPlatform.dispatchTouch('end', [{ identifier: 1, x: 165, y: 450 }, { identifier: 2, x: 60, y: 760 }]);
assert.strictEqual(game.getState().input.steer, 0);
assert.strictEqual(game.getState().input.drift, false);

// Pause & Resume
tapHitById(game, 'hud_pause');
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'paused');
tapHitById(game, 'resume_race');
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'race');

// Finalize to Result screen & render Result modal
Engine.finalizeSession(game.getState().session, Config, 'completed');
game.tick(0.016);
assert.strictEqual(game.getState().screen, 'result');
tapHitById(game, 'ad_double_cash');
game.tick(0.016);
assert.strictEqual(game.getState().session.result.doubledByAd, true, '2x ad reward must double cash once');

// Clean destroy for Mini Program page onUnload
game.destroy();
assert.ok(rafCancelled >= 1, 'game.destroy() must cancel Mini Program canvas animation frame');
assert.strictEqual(mockCtx.nanErrors.length, 0, 'Canvas draw calls produced NaN/Inf: ' + mockCtx.nanErrors.slice(0, 5).join(', '));

console.log('=== 5. Auditing UI Bounds & Non-Overlapping HitAreas (Web safeTop=16 & WeChat iPhone safeTop=96) ===');
const safeTopCases = [16, 96];
for (let sIdx = 0; sIdx < safeTopCases.length; sIdx++) {
  const st = safeTopCases[sIdx];
  const auditCtx = createMockCtx();
  const auditPlatform = Platform.createPlatform({
    runtime: 'wx-miniprogram',
    canvas: { width: 780, height: 1688, getContext: function () { return auditCtx; } },
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: st
  });
  const auditGame = Game.createGame({
    platform: auditPlatform,
    audio: createMockAudio(),
    config: Config,
    prng: PRNG,
    trackApi: Track,
    engine: Engine,
    renderer: Renderer
  });

  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'home@' + st);

  tapHitById(auditGame, 'mode_race');
  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'tracks@' + st);

  tapHitById(auditGame, 'go_home');
  auditGame.tick(0.016);
  tapHitById(auditGame, 'open_garage');
  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'garage_upgrades@' + st);

  tapHitById(auditGame, 'garage_tab', function (h) { return h.tab === 'style'; });
  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'garage_style@' + st);

  tapHitById(auditGame, 'quick_start');
  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'race@' + st);

  tapHitById(auditGame, 'hud_pause');
  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'paused@' + st);

  tapHitById(auditGame, 'resume_race');
  Engine.finalizeSession(auditGame.getState().session, Config, 'completed');
  auditGame.tick(0.016);
  assertHitAreasClean(auditGame.getState().hitAreas, 'result@' + st);

  assert.strictEqual(auditCtx.nanErrors.length, 0, 'NaN found at safeTop=' + st + ': ' + auditCtx.nanErrors.slice(0, 5).join(', '));
  auditGame.destroy();
}
console.log('✔ Zero NaN draws & zero hitArea overlaps across all screens (safeTop=16 & safeTop=96)');

console.log('=== 6. Verifying Mini Program Synced Bundle & Size ===');
const mpDir = path.resolve(__dirname, '../miniprogram/engine');
const expectedMods = ['prng.js', 'config.js', 'track.js', 'engine.js', 'platform.js', 'audio.js', 'renderer.js', 'game.js'];
let mpTotalSize = 0;
for (let i = 0; i < expectedMods.length; i++) {
  const fpath = path.join(mpDir, expectedMods[i]);
  assert.ok(fs.existsSync(fpath), 'Missing synced Mini Program module: ' + expectedMods[i]);
  mpTotalSize += fs.statSync(fpath).size;
}
assert.ok(mpTotalSize < 250 * 1024, 'Total Mini Program engine size should stay ultra-light (<250KB)');
console.log('✔ Synced miniprogram/engine/ verified (' + (mpTotalSize / 1024).toFixed(1) + ' KB total, 0 external assets)');
console.log('\n🎉 ALL NEON RUSH NFS CHECKS PASSED!');
