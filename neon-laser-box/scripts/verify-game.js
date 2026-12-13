#!/usr/bin/env node
'use strict';

const assert = require('assert');
const PRNG = require('../src/prng.js');
const OpticsEngine = require('../src/optics-engine.js');
const BlackBoxEngine = require('../src/blackbox-engine.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function createMockCtx() {
  let ops = 0;
  const noopGrad = { addColorStop: function () {} };
  return {
    get ops() { return ops; },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    setTransform: function () { ops++; },
    save: function () { ops++; },
    restore: function () { ops++; },
    translate: function () { ops++; },
    scale: function () { ops++; },
    rotate: function () { ops++; },
    beginPath: function () { ops++; },
    closePath: function () { ops++; },
    moveTo: function () { ops++; },
    lineTo: function () { ops++; },
    arcTo: function () { ops++; },
    arc: function () { ops++; },
    fillRect: function () { ops++; },
    fill: function () { ops++; },
    stroke: function () { ops++; },
    fillText: function () { ops++; },
    setLineDash: function () { ops++; },
    createLinearGradient: function () { ops++; return noopGrad; },
    createRadialGradient: function () { ops++; return noopGrad; }
  };
}

function createMockPlatform() {
  const ctx = createMockCtx();
  const storage = {};
  let shared = 0;
  return {
    DESIGN_W: 390,
    DESIGN_H: 844,
    isWX: false,
    canvas: { width: 390, height: 844 },
    ctx: ctx,
    getSafeTop: function () { return 48; },
    bindInput: function () {},
    beginFrame: function () {},
    endFrame: function () {},
    vibrate: function () {},
    getStorage: function (k, fb) { return storage[k] !== undefined ? storage[k] : fb; },
    setStorage: function (k, v) { storage[k] = JSON.parse(JSON.stringify(v)); },
    shareResult: function () { shared++; return 'copied'; },
    showRewardedAd: function (onReward) { if (onReward) onReward(); },
    onLoop: function () {},
    getSharedCount: function () { return shared; }
  };
}

function createMockAudio() {
  let enabled = true;
  const noop = function () {};
  return {
    unlock: noop,
    isEnabled: function () { return enabled; },
    toggle: function () { enabled = !enabled; return enabled; },
    playButton: noop,
    playMirrorFlip: noop,
    playTargetLit: noop,
    playLocked: noop,
    playHint: noop,
    playLaserFire: noop,
    playHitAbsorb: noop,
    playReflectPing: noop,
    playExitPair: noop,
    playAtomPlace: noop,
    playWin: noop,
    playRevealShow: noop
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

console.log('=== 1. Verifying Optics Mode (25 campaign + 10 daily + loop safety) ===');

for (let lvNum = 1; lvNum <= 25; lvNum++) {
  const lv = OpticsEngine.generateLevel(lvNum, { isDaily: false });
  const initTrace = OpticsEngine.traceLasers(lv);
  assert.strictEqual(initTrace.solved, false, 'Campaign Lv ' + lvNum + ' must start unsolved');
  assert.ok(lv.targets.length >= 1, 'Campaign Lv ' + lvNum + ' must have targets');

  if (lvNum >= 4) {
    assert.strictEqual(lv.hasSplitter, true, 'Campaign Lv ' + lvNum + ' should feature a prism splitter');
  }

  const solTrace = OpticsEngine.applySolution(lv);
  assert.strictEqual(solTrace.solved, true, 'Campaign Lv ' + lvNum + ' must solve 100% with solutionOrient');
  assert.strictEqual(solTrace.litCount, lv.targets.length, 'All targets must be lit on Lv ' + lvNum);

  const resetTrace = OpticsEngine.resetLevel(lv);
  assert.strictEqual(resetTrace.solved, false, 'Reset on Lv ' + lvNum + ' must restore unsolved state');

  // Verify smart hint reaches solution monotonically
  let guard = 0;
  let t = resetTrace;
  while (!t.solved && guard < 30) {
    const h = OpticsEngine.applyHint(lv);
    assert.strictEqual(h.applied, true, 'Hint must find a misoriented optic on Lv ' + lvNum);
    t = h.trace;
    guard++;
  }
  assert.strictEqual(t.solved, true, 'Hints must solve Lv ' + lvNum);
}

for (let d = 1; d <= 10; d++) {
  const dateKey = '2026-12-' + String(d).padStart(2, '0');
  const dailyLv = OpticsEngine.generateLevel(1, { isDaily: true, dateKey: dateKey });
  const initTrace = OpticsEngine.traceLasers(dailyLv);
  assert.strictEqual(initTrace.solved, false, 'Daily Optics ' + dateKey + ' must start unsolved');
  const solTrace = OpticsEngine.applySolution(dailyLv);
  assert.strictEqual(solTrace.solved, true, 'Daily Optics ' + dateKey + ' must solve cleanly');
}

// Explicit 4-mirror closed beam loop + splitter loop safety test
(function verifyOpticsLoopSafety() {
  const N = 5;
  const grid = [];
  for (let r = 0; r < N; r++) grid.push(new Array(N).fill(null));
  const em = { id: 'e1', type: 'emitter', r: 1, c: 0, dir: 'R', color: '#38BDF8' };
  const sp = { id: 's1', type: 'splitter', r: 1, c: 1, orient: '\\', solutionOrient: '\\', initialOrient: '\\' };
  const m1 = { id: 'm1', type: 'mirror', r: 1, c: 3, orient: '\\', solutionOrient: '\\', initialOrient: '\\' };
  const m2 = { id: 'm2', type: 'mirror', r: 3, c: 3, orient: '/', solutionOrient: '/', initialOrient: '/' };
  const m3 = { id: 'm3', type: 'mirror', r: 3, c: 1, orient: '\\', solutionOrient: '\\', initialOrient: '\\' };
  const m4 = { id: 'm4', type: 'splitter', r: 1, c: 1, orient: '/', solutionOrient: '/', initialOrient: '/' };
  grid[1][0] = em;
  grid[1][1] = m4; // entering R goes U, entering U goes R; forms closed cycle with m1->m2->m3->m4!
  grid[1][3] = m1;
  grid[3][3] = m2;
  grid[3][1] = m3;
  const loopLv = { rows: N, cols: N, grid: grid, emitters: [em], targets: [], optics: [sp, m1, m2, m3, m4] };
  const t0 = Date.now();
  const tr = OpticsEngine.traceLasers(loopLv);
  const dt = Date.now() - t0;
  assert.ok(dt < 200, 'Cycle raytrace must terminate immediately');
  assert.strictEqual(tr.loopDetected, true, 'Closed 4-mirror + splitter loop must be detected cleanly');
})();

console.log('  ✅ 25 campaign levels + 10 daily levels + closed-loop safety verified!');

console.log('=== 2. Verifying Classic Black Box Exact Ray Physics ===');

// 2.1 Direct Hit -> H
(function () {
  const res = BlackBoxEngine.traceRay(8, [{ r: 3, c: 3 }], 'L3');
  assert.strictEqual(res.outcome, 'H', 'Direct hit along row must return H');
  assert.deepStrictEqual(res.hitAtom, { r: 3, c: 3 });

  // Boundary direct hit takes precedence over edge diagonal reflection
  const resEdgeHit = BlackBoxEngine.traceRay(8, [{ r: 0, c: 2 }, { r: 0, c: 3 }], 'T2');
  assert.strictEqual(resEdgeHit.outcome, 'H', 'Direct hit on entry cell takes priority over edge reflection');
})();

// 2.2 Edge Reflection -> R
(function () {
  const resRightDiag = BlackBoxEngine.traceRay(8, [{ r: 0, c: 3 }], 'T2');
  assert.strictEqual(resRightDiag.outcome, 'R', 'Atom diagonally adjacent to entry cell must return R');
  assert.strictEqual(resRightDiag.exitPort, 'T2');
  assert.strictEqual(resRightDiag.isEdgeReflection, true);

  const resLeftDiag = BlackBoxEngine.traceRay(8, [{ r: 0, c: 1 }], 'T2');
  assert.strictEqual(resLeftDiag.outcome, 'R', 'Atom diagonally adjacent on other side must also return R');
  assert.strictEqual(resLeftDiag.isEdgeReflection, true);
})();

// 2.3 Single Diagonal Deflection -> 90-degree turn
(function () {
  // Moving East from L3 into (3,2): ahead=(3,3), aheadLeft=(2,3) has atom -> turns 90 deg RIGHT (South) -> exits B2
  const resTurnRight = BlackBoxEngine.traceRay(8, [{ r: 2, c: 3 }], 'L3');
  assert.strictEqual(resTurnRight.outcome, 'EXIT');
  assert.strictEqual(resTurnRight.exitPort, 'B2', 'Ahead-left diagonal atom must deflect 90 deg right to B2');

  // Reverse check from B2 -> must exit L3!
  const revRight = BlackBoxEngine.traceRay(8, [{ r: 2, c: 3 }], 'B2');
  assert.strictEqual(revRight.outcome, 'EXIT');
  assert.strictEqual(revRight.exitPort, 'L3', 'Time-reversibility from B2 must exit L3');

  // Moving East from L3 into (3,2): aheadRight=(4,3) has atom -> turns 90 deg LEFT (North) -> exits T2
  const resTurnLeft = BlackBoxEngine.traceRay(8, [{ r: 4, c: 3 }], 'L3');
  assert.strictEqual(resTurnLeft.outcome, 'EXIT');
  assert.strictEqual(resTurnLeft.exitPort, 'T2', 'Ahead-right diagonal atom must deflect 90 deg left to T2');
})();

// 2.4 Double Diagonal -> 180-degree reversal -> R
(function () {
  const resDouble = BlackBoxEngine.traceRay(8, [{ r: 2, c: 3 }, { r: 4, c: 3 }], 'L3');
  assert.strictEqual(resDouble.outcome, 'R', 'Both ahead-left and ahead-right atoms must reverse 180 deg to R');
  assert.strictEqual(resDouble.exitPort, 'L3');
  assert.strictEqual(resDouble.isEdgeReflection, false);
})();

// 2.5 Straight Pass-Through -> Opposite Port
(function () {
  const resVert = BlackBoxEngine.traceRay(8, [{ r: 7, c: 7 }], 'T1');
  assert.strictEqual(resVert.outcome, 'EXIT');
  assert.strictEqual(resVert.exitPort, 'B1', 'Unobstructed vertical ray must exit opposite port B1');

  const resHoriz = BlackBoxEngine.traceRay(8, [{ r: 0, c: 0 }], 'L4');
  assert.strictEqual(resHoriz.outcome, 'EXIT');
  assert.strictEqual(resHoriz.exitPort, 'R4', 'Unobstructed horizontal ray must exit opposite port R4');
})();

// 2.6 Double-deflection U-turn & Time-reversibility across 5 random 8x8 boards
(function () {
  const uTurn = BlackBoxEngine.traceRay(8, [{ r: 1, c: 4 }, { r: 4, c: 4 }], 'L2');
  assert.strictEqual(uTurn.outcome, 'EXIT');
  assert.strictEqual(uTurn.exitPort, 'L3', 'Double 90-deg deflection should U-turn out L3');

  for (let s = 1; s <= 5; s++) {
    const sess = BlackBoxEngine.createSession({ size: 8, atomCount: 4, seed: 'rev-test-' + s });
    const ports = BlackBoxEngine.getAllPortIds(8);
    for (let i = 0; i < ports.length; i++) {
      const p1 = ports[i];
      const r1 = BlackBoxEngine.traceRay(8, sess.atomMap, p1);
      if (r1.outcome === 'EXIT') {
        const r2 = BlackBoxEngine.traceRay(8, sess.atomMap, r1.exitPort);
        assert.strictEqual(r2.outcome, 'EXIT', 'Reverse ray must also exit');
        assert.strictEqual(r2.exitPort, p1, 'Time-reversibility violated: ' + p1 + ' -> ' + r1.exitPort + ' -> ' + r2.exitPort);
      }
    }
  }
})();

console.log('  ✅ All Black Box ray physics unit tests + time-reversibility passed!');

console.log('=== 3. End-to-End Headless Game Controller + Mock Canvas Renderer Smoke Test ===');

const platform = createMockPlatform();
const audio = createMockAudio();
const game = Game.createGame({
  platform: platform,
  audio: audio,
  prng: PRNG,
  opticsEngine: OpticsEngine,
  blackBoxEngine: BlackBoxEngine,
  renderer: Renderer
});

// Boot on Home
game.start();
assert.strictEqual(game.getState().screen, 'home');
assert.ok(platform.ctx.ops > 50, 'Home screen should render canvas commands');

// Home -> Optics (first entry opens 3-second Rules modal)
tapHitById(game, 'start-optics');
game.step(0.016);
assert.strictEqual(game.getState().screen, 'optics');
assert.strictEqual(game.getState().modal, 'rules-optics', 'First Optics entry should auto-open rules modal');

// Close Rules modal -> Play Optics
tapHitById(game, 'close-modal');
game.step(0.016);
assert.strictEqual(game.getState().modal, null);

// Solve Optics by tapping each misoriented optic via hitAreas!
const opState = game.getState().optics;
for (let i = 0; i < opState.level.optics.length; i++) {
  const cell = opState.level.optics[i];
  if (cell.orient !== cell.solutionOrient) {
    tapHitById(game, 'optics-cell', function (h) {
      return h.data && h.data.r === cell.r && h.data.c === cell.c;
    });
    game.step(0.05);
  }
}
assert.strictEqual(game.getState().optics.solved, true, 'Optics level must be solved after aligning mirrors');

// Step past brief celebratory delay -> Win modal opens
for (let k = 0; k < 8; k++) game.step(0.08);
assert.strictEqual(game.getState().modal, 'optics-win', 'Optics win modal should appear');
assert.strictEqual(game.getState().stats.opticsCleared, 1);
assert.strictEqual(game.getState().stats.opticsLevel, 2);

// Test share from Optics win modal
tapHitById(game, 'optics-share');
assert.strictEqual(platform.getSharedCount(), 1);

// Return Home -> Launch 6x6 Black Box (first entry opens 3-second Black Box rules modal)
tapHitById(game, 'go-home');
game.step(0.016);
assert.strictEqual(game.getState().screen, 'home');

tapHitById(game, 'start-bb-6');
game.step(0.016);
assert.strictEqual(game.getState().screen, 'blackbox');
assert.strictEqual(game.getState().modal, 'rules-blackbox', 'First Black Box entry should auto-open rules modal');

// Close Rules modal
tapHitById(game, 'close-modal');
game.step(0.016);
assert.strictEqual(game.getState().modal, null);

// Fire 3 probe lasers around the rim
tapHitById(game, 'bb-port', function (h) { return h.data && h.data.portId === 'T0'; });
game.step(0.016);
tapHitById(game, 'bb-port', function (h) { return h.data && h.data.portId === 'L2'; });
game.step(0.016);
tapHitById(game, 'bb-port', function (h) { return h.data && h.data.portId === 'R4'; });
game.step(0.016);
assert.ok(game.getState().blackbox.session.probeCount >= 2, 'Probe count should increment on distinct laser fires');

// Test right-click safe mark on a non-atom cell
const bbSess = game.getState().blackbox.session;
let emptyCell = null;
for (let r = 0; r < bbSess.size && !emptyCell; r++) {
  for (let c = 0; c < bbSess.size && !emptyCell; c++) {
    if (!bbSess.atomMap[r + ',' + c]) emptyCell = { r: r, c: c };
  }
}
const emptyHit = game.getState().hitAreas.find(function (h) {
  return h.id === 'bb-cell' && h.data.r === emptyCell.r && h.data.c === emptyCell.c;
});
game.handleAltTap(emptyHit.x + emptyHit.w * 0.5, emptyHit.y + emptyHit.h * 0.5);
assert.strictEqual(bbSess.marks[emptyCell.r][emptyCell.c], 2, 'Right-click should mark safe empty x');

// Place all true hidden atoms by tapping their chamber cells
for (let i = 0; i < bbSess.atoms.length; i++) {
  const a = bbSess.atoms[i];
  tapHitById(game, 'bb-cell', function (h) {
    return h.data && h.data.r === a.r && h.data.c === a.c;
  });
  game.step(0.016);
}
assert.strictEqual(game.getState().blackbox.placedCount, bbSess.atomCount);

// Tap Verify Reveal -> triggers Neon Light Show -> Result modal
tapHitById(game, 'bb-verify');
assert.strictEqual(bbSess.revealed, true, 'Black Box session should be revealed');
assert.strictEqual(bbSess.result.perfect, true, 'All true atoms matched should be perfect');
assert.strictEqual(bbSess.result.rank.title, '🧠 量子物理学家', 'Low-probe perfect run should earn top physicist rank');

// Animate through full reveal progress (0 -> 1) rendering each frame
for (let k = 0; k < 15; k++) game.step(0.08);
assert.strictEqual(game.getState().blackbox.revealProgress, 1);
assert.strictEqual(game.getState().modal, 'bb-result', 'Result card modal should open after neon light show');
assert.strictEqual(game.getState().stats.bbPerfect, 1);

// Dismiss modal to view light show, then share
tapHitById(game, 'close-modal');
game.step(0.016);
assert.strictEqual(game.getState().modal, null);
tapHitById(game, 'bb-share');
assert.strictEqual(platform.getSharedCount(), 2);

console.log('  ✅ Full Home -> Optics -> Win -> Black Box -> Fire Laser -> Verify Reveal smoke test passed! (' + platform.ctx.ops + ' mock canvas ops)');
console.log('\n🎉 ALL VERIFICATIONS PASSED!');
