#!/usr/bin/env node
const PRNG = require('../src/prng.js');
const Geometry = require('../src/geometry.js');
const Levels = require('../src/levels.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ ASSERTION FAILED:', msg);
    process.exit(1);
  }
}

console.log('=== 1. Verifying All Curated & Procedural Shapes (Triangulation + 50 Random Cuts) ===');
assert(Levels.SHAPES.length >= 18, 'Expected at least 18 curated shapes, got ' + Levels.SHAPES.length);

const testRng = PRNG.createRng('verify-perfect-slice-geometry-2026');
const allShapes = Levels.SHAPES.slice();
for (let i = 0; i < 10; i++) {
  allShapes.push(Levels.generateProceduralShape(testRng, i + 1));
}

let totalCutsTested = 0;
let maxAreaDrift = 0;

for (let sIdx = 0; sIdx < allShapes.length; sIdx++) {
  const shapeDef = allShapes[sIdx];
  const level = Levels.buildLevelInstance(shapeDef, {
    mode: 'classic',
    levelNum: sIdx + 1,
    redDots: true,
    rotationDeg: 0,
    safeTop: 12
  });

  assert(level.totalArea > 1000, 'Shape ' + shapeDef.id + ' area too small: ' + level.totalArea);
  assert(level.triangles.length === level.poly.length - 2, 'Shape ' + shapeDef.id + ' unexpected triangle count');

  // Verify sum of ear-clipped triangle areas equals polygonArea
  let triSum = 0;
  for (let t = 0; t < level.triangles.length; t++) {
    const a = Geometry.polygonArea(level.triangles[t]);
    assert(a > 0, 'Zero/negative triangle area in ' + shapeDef.id);
    triSum += a;
  }
  const triErr = Math.abs(triSum - level.totalArea);
  assert(triErr < 1e-4, 'Triangulation area mismatch for ' + shapeDef.id + ': diff=' + triErr);

  // Verify both red dots lie strictly inside the polygon with boundary clearance
  assert(level.dots.length === 2, 'Shape ' + shapeDef.id + ' missing 2 anchor dots');
  for (let d = 0; d < 2; d++) {
    assert(
      Geometry.pointInPolygon(level.dots[d], level.poly),
      'Dot #' + d + ' of ' + shapeDef.id + ' is outside polygon!'
    );
    const clearance = Geometry.minDistToBoundary(level.dots[d], level.poly);
    assert(
      clearance > 6,
      'Dot #' + d + ' of ' + shapeDef.id + ' too close to edge: ' + clearance.toFixed(2)
    );
  }

  // Test 50 random cut lines through the bounding box
  const b = level.bounds;
  for (let c = 0; c < 50; c++) {
    const angle = testRng() * Math.PI;
    const ox = b.minX + testRng() * b.width;
    const oy = b.minY + testRng() * b.height;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const line = {
      x1: ox - ux * 260,
      y1: oy - uy * 260,
      x2: ox + ux * 260,
      y2: oy + uy * 260
    };
    const res = Geometry.slicePolygon(level.poly, level.triangles, line);
    const drift = Math.abs(res.areaA + res.areaB - level.totalArea);
    if (drift > maxAreaDrift) maxAreaDrift = drift;
    assert(
      drift < 1e-4,
      'Area preservation failed on ' + shapeDef.id + ' cut #' + c + ': drift=' + drift
    );
    totalCutsTested++;
  }
}

console.log(
  '✅ Verified ' +
    Levels.SHAPES.length +
    ' curated + 10 procedural shapes across ' +
    totalCutsTested +
    ' random cuts (max area drift = ' +
    maxAreaDrift.toExponential(2) +
    ')'
);

console.log('\n=== 2. Verifying Symmetric Shapes Exact 50.0% : 50.0% Center Cuts ===');
let symCount = 0;
for (let i = 0; i < Levels.SHAPES.length; i++) {
  const shapeDef = Levels.SHAPES[i];
  if (!shapeDef.symmetric) continue;
  const level = Levels.buildLevelInstance(shapeDef, {
    mode: 'classic',
    levelNum: 1,
    rotationDeg: 0,
    safeTop: 12
  });
  const b = level.bounds;
  const line =
    shapeDef.symmetryAxis === 'horizontal'
      ? { x1: b.minX - 60, y1: b.cy, x2: b.maxX + 60, y2: b.cy }
      : { x1: b.cx, y1: b.minY - 60, x2: b.cx, y2: b.maxY + 60 };
  const res = Geometry.slicePolygon(level.poly, level.triangles, line);
  assert(res.valid, 'Symmetric cut invalid on ' + shapeDef.id);
  assert(
    Math.abs(res.pctA - 50) < 1e-4 && Math.abs(res.pctB - 50) < 1e-4,
    'Symmetric shape ' + shapeDef.id + ' did not split 50/50: ' + res.pctA + ' / ' + res.pctB
  );
  symCount++;
}
console.log('✅ Verified ' + symCount + ' symmetric shapes split to exact 50.0000% : 50.0000%');

console.log('\n=== 3. Verifying Red-Dot Levels (Lv 4, 7, 10, 13, 16, 19, 22, 25) Solvability ===');
const redDotLevels = [4, 7, 10, 13, 16, 19, 22, 25];
for (let i = 0; i < redDotLevels.length; i++) {
  const lv = redDotLevels[i];
  const level = Levels.generateClassicLevel(lv, 12);
  assert(level.redDotsEnabled && level.dots.length === 2, 'Lv ' + lv + ' missing red dots');
  // Perpendicular to segment connecting the two red dots is guaranteed to separate them near the middle
  const dx = level.dots[1].x - level.dots[0].x;
  const dy = level.dots[1].y - level.dots[0].y;
  const perpAngle = Math.atan2(dy, dx) + Math.PI * 0.5;
  const solved = Geometry.findExactHalfCut(level.poly, level.triangles, perpAngle);
  const dotCheck = Geometry.checkRedDotsSeparated(level.dots, solved.line);
  assert(
    solved.result.valid && solved.result.error < 0.05 && dotCheck.separated,
    'Red-Dot Lv ' + lv + ' (' + level.shapeId + ') failed solvability check: err=' +
      solved.result.error + ', sep=' + dotCheck.separated
  );
}
console.log('✅ Verified all ' + redDotLevels.length + ' Red-Dot levels are cleanly 50/50 separable');

console.log('\n=== 4. Verifying Invalid Cut Rejection (< 1%) ===');
const sqLevel = Levels.generateClassicLevel(1, 12);
const missRes = Geometry.slicePolygon(sqLevel.poly, sqLevel.triangles, {
  x1: sqLevel.bounds.minX - 40,
  y1: sqLevel.bounds.minY - 30,
  x2: sqLevel.bounds.maxX + 40,
  y2: sqLevel.bounds.minY - 30
});
assert(!missRes.valid, 'Expected off-shape cut to be rejected');
const grazeRes = Geometry.slicePolygon(sqLevel.poly, sqLevel.triangles, {
  x1: sqLevel.bounds.minX - 20,
  y1: sqLevel.bounds.minY + 1,
  x2: sqLevel.bounds.maxX + 20,
  y2: sqLevel.bounds.minY + 1
});
assert(!grazeRes.valid, 'Expected <1% grazing cut to be rejected');
console.log('✅ Invalid / <1% grazing cuts rejected cleanly');

console.log('\n=== 5. End-to-End Headless Game Controller + Mock Canvas Renderer Smoke Test ===');
function createMockCtx() {
  const noop = function () {};
  return {
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop, arc: noop,
    fill: noop, stroke: noop, clip: noop, fillRect: noop, strokeRect: noop, fillText: noop,
    setLineDash: noop,
    createLinearGradient: function () { return { addColorStop: noop }; },
    createRadialGradient: function () { return { addColorStop: noop }; },
    setTransform: noop
  };
}

const mockStore = {};
let inputHandlers = null;
let loopCb = null;
let lastShare = null;
let mockSafeTop = 12;

const mockPlatform = {
  DESIGN_W: 390,
  DESIGN_H: 844,
  isWX: false,
  ctx: createMockCtx(),
  getSafeTop: function () { return mockSafeTop; },
  bindInput: function (h) { inputHandlers = h; },
  beginFrame: function () {},
  endFrame: function () {},
  vibrate: function () {},
  getStorage: function (k, fb) { return k in mockStore ? mockStore[k] : fb; },
  setStorage: function (k, v) { mockStore[k] = v; },
  shareResult: function (text, title) {
    lastShare = { text: text, title: title };
    return 'copied';
  },
  showRewardedAd: function (onReward) { onReward && onReward(); },
  onLoop: function (cb) { loopCb = cb; }
};

const mockAudio = {
  unlock: function () {},
  isEnabled: function () { return true; },
  toggle: function () { return false; },
  playButton: function () {},
  playAimStart: function () {},
  playSlash: function () {},
  playInvalid: function () {},
  playCountTick: function () {},
  playPerfect: function () {},
  playGreat: function () {},
  playPass: function () {},
  playFail: function () {},
  playDailyFinish: function () {}
};

function clickHit(game, id) {
  const hit = game.state.hitAreas.find(function (h) { return h.id === id; });
  assert(hit, 'Missing expected hitArea: ' + id);
  inputHandlers.onPointerDown(hit.x + hit.w * 0.5, hit.y + hit.h * 0.5);
  inputHandlers.onPointerUp(hit.x + hit.w * 0.5, hit.y + hit.h * 0.5);
  loopCb(0.016);
}

const game = Game.createGame({
  platform: mockPlatform,
  audio: mockAudio,
  prng: PRNG,
  geometry: Geometry,
  levels: Levels,
  renderer: Renderer
});

// Boot -> Home
game.start();
loopCb(0.016);
assert(game.state.screen === 'home' && game.state.hitAreas.length >= 4, 'Home screen failed to render');

// Home -> Classic Lv 1 -> Auto Rules Modal
clickHit(game, 'home_start_classic');
assert(game.state.screen === 'play', 'Did not transition to play screen');
assert(game.state.modal === 'rules', 'Rules modal did not auto-open on first play');
clickHit(game, 'modal_close_rules');
assert(game.state.modal === null, 'Rules modal did not close cleanly');

// Invalid drag cut across empty top of stage -> rejected cleanly
const st = game.state.play.level.stage;
inputHandlers.onPointerDown(st.x + 20, st.y + 12);
inputHandlers.onPointerMove(st.x + 260, st.y + 14);
inputHandlers.onPointerUp(st.x + 260, st.y + 14);
loopCb(0.016);
assert(game.state.play.phase === 'aim', 'Invalid cut should keep phase in aim');
assert(game.state.toastMsg.indexOf('未切中') >= 0, 'Missing invalid cut bounce toast');

// Exact 50.0% Classic Lv 1 Slice via pointer drag
const b1 = game.state.play.level.bounds;
inputHandlers.onPointerDown(b1.cx, b1.minY - 30);
inputHandlers.onPointerMove(b1.cx, b1.maxY + 30);
inputHandlers.onPointerUp(b1.cx, b1.maxY + 30);
for (let f = 0; f < 40; f++) loopCb(0.02);
assert(game.state.play.phase === 'sliced', 'Classic slice did not enter sliced phase');
assert(game.state.play.evalResult.passed && game.state.play.evalResult.isPerfect, 'Center square cut should be perfect');
assert(game.state.play.evalResult.stamp.indexOf('50.0%') >= 0, 'Expected 50.0% godlike stamp');
assert(game.state.stats.currentLevel === 2 && game.state.stats.perfectCuts === 1, 'Stats did not update after perfect clear');

// Share classic result
clickHit(game, 'btn_share');
assert(lastShare && lastShare.text.indexOf('50.0%') >= 0, 'Classic share text missing 50.0%');

// Test Classic Red-Dot Lv 4 failure + retry + pass
game.startClassic(4);
loopCb(0.016);
assert(game.state.play.level.redDotsEnabled, 'Lv 4 should be Red-Dot level');
const lv4 = game.state.play.level;
// Cut parallel to line connecting the two dots (offset so both dots stay on same side!)
const ddx = lv4.dots[1].x - lv4.dots[0].x;
const ddy = lv4.dots[1].y - lv4.dots[0].y;
const parallelAngle = Math.atan2(ddy, ddx);
const badSolve = Geometry.findExactHalfCut(lv4.poly, lv4.triangles, parallelAngle);
// Check if both dots are on same side (for Heart rotated 16°, dots are in upper lobes, so horizontal cut puts both above!)
const badCheck = Geometry.checkRedDotsSeparated(lv4.dots, badSolve.line);
if (!badCheck.separated) {
  game.executeSlice(badSolve.line);
  for (let f = 0; f < 30; f++) loopCb(0.02);
  assert(
    game.state.play.evalResult.tier === 'fail_dots' && !game.state.play.evalResult.passed,
    'Red-dot violation should fail even at 50/50 area'
  );
  // Use free retry
  clickHit(game, 'btn_retry');
  assert(game.state.play.phase === 'aim' && game.state.play.freeRetries === 0, 'Free retry did not reset aim');
}
// Now slice perpendicularly to separate both dots at 50.0%!
const goodSolve = Geometry.findExactHalfCut(lv4.poly, lv4.triangles, parallelAngle + Math.PI * 0.5);
game.executeSlice(goodSolve.line);
for (let f = 0; f < 35; f++) loopCb(0.02);
assert(game.state.play.evalResult.passed && game.state.play.evalResult.dotsSeparated, 'Valid Red-Dot 50/50 cut should pass');

// Return Home -> Start Daily 5-Cut Challenge (with WeChat capsule safeTop=96 to verify layout too!)
mockSafeTop = 96;
clickHit(game, 'btn_home');
assert(game.state.screen === 'home', 'Failed to return home');

const dailySeedA = Levels.generateDailyChallenge('2026-12-13', 96);
const dailySeedB = Levels.generateDailyChallenge('2026-12-13', 96);
assert(
  dailySeedA.levels.map(function (l) { return l.shapeId; }).join(',') ===
    dailySeedB.levels.map(function (l) { return l.shapeId; }).join(','),
  'Daily 5-Cut challenge is not deterministic for same date!'
);

clickHit(game, 'home_start_daily');
assert(game.state.screen === 'play' && game.state.play.level.mode === 'daily', 'Daily mode failed to start');

for (let i = 0; i < 5; i++) {
  const curLv = game.state.play.level;
  const exact = Geometry.findExactHalfCut(curLv.poly, curLv.triangles, 0.35 + i * 0.4);
  game.executeSlice(exact.line);
  for (let f = 0; f < 35; f++) loopCb(0.02);
  if (i < 4) {
    clickHit(game, 'btn_daily_next');
  } else {
    clickHit(game, 'btn_daily_summary');
  }
}

assert(game.state.modal === 'daily_summary', 'Daily summary modal did not open after 5th cut');
assert(game.state.play.dailySummary.totalError < 0.2, 'Expected near-zero total error for exact cuts');
assert(game.state.play.dailySummary.avgAccuracy > 99.5, 'Expected >99.5% avg accuracy');
assert(
  game.state.play.dailySummary.shareHeadline.indexOf('📐 完美一刀切 #今日挑战') === 0,
  'Daily share headline mismatch: ' + game.state.play.dailySummary.shareHeadline
);

// Click Daily Share button
clickHit(game, 'modal_daily_share');
assert(lastShare && lastShare.text.indexOf('5刀总误差') >= 0, 'Daily share text missing total error');

console.log('✅ End-to-end headless smoke test (Home -> Rules -> Classic -> Red-Dot -> Daily 5-Cut -> Share + WeChat safeTop=96) passed!');

console.log('\n=== 6. Verifying Browser UMD Global Script Loading Order (web/index.html parity) ===');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const browserSandbox = { Math: Math, Date: Date, Number: Number, String: String, Array: Array, Object: Object, JSON: JSON, Infinity: Infinity, isNaN: isNaN };
browserSandbox.window = browserSandbox;
const scriptOrder = ['prng.js', 'geometry.js', 'levels.js', 'platform.js', 'audio.js', 'renderer.js', 'game.js'];
for (let i = 0; i < scriptOrder.length; i++) {
  const code = fs.readFileSync(path.resolve(__dirname, '../src', scriptOrder[i]), 'utf8');
  vm.runInNewContext(code, browserSandbox, { filename: scriptOrder[i] });
}
assert(
  browserSandbox.PerfectSlice &&
    browserSandbox.PerfectSlice.PRNG &&
    browserSandbox.PerfectSlice.Geometry &&
    browserSandbox.PerfectSlice.Levels &&
    browserSandbox.PerfectSlice.Platform &&
    browserSandbox.PerfectSlice.Audio &&
    browserSandbox.PerfectSlice.Renderer &&
    browserSandbox.PerfectSlice.Game,
  'Browser UMD global PerfectSlice namespace incomplete'
);
console.log('✅ Browser UMD global loading verified (all 7 modules attached to window.PerfectSlice)');

console.log('\n🎉 ALL PERFECT SLICE GEOMETRY, LEVEL & CONTROLLER VERIFICATIONS PASSED!');
