#!/usr/bin/env node
const Queens = require('../src/queens-engine.js');
const Zip = require('../src/zip-engine.js');
const Tango = require('../src/tango-engine.js');

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ ASSERTION FAILED:', msg);
    process.exit(1);
  }
}

console.log('=== Verifying Queens Engine (5x5, 6x6, 7x7, 8x8) ===');
const queensSizes = [5, 6, 7, 8];
for (const size of queensSizes) {
  const count = size === 8 ? 12 : 20;
  const t0 = Date.now();
  for (let i = 0; i < count; i++) {
    const seed = '2026-12-' + String(i + 1).padStart(2, '0') + '-s' + size;
    const p = Queens.generatePuzzle({ size: size, seed: seed });
    const sols = Queens.solveQueens(p.regions, 2);
    assert(sols.length === 1, 'Queens size ' + size + ' seed ' + seed + ' should have 1 solution, got ' + sols.length);

    // Build solved board and verify evaluateBoard
    const board = [];
    for (let r = 0; r < size; r++) {
      board.push(new Array(size).fill(0));
      board[r][p.solution[r]] = 2;
    }
    const ev = Queens.evaluateBoard(p, board);
    assert(ev.solved && ev.conflicts.size === 0, 'Queens solution failed evaluateBoard');

    // Verify hint works from empty board
    const empty = [];
    for (let r = 0; r < size; r++) empty.push(new Array(size).fill(0));
    const h = Queens.getHint(p, empty);
    assert(h && h.action === 'place_crown' && p.solution[h.r] === h.c, 'Queens hint invalid');
  }
  const dt = Date.now() - t0;
  console.log('✅ Queens ' + size + 'x' + size + ': ' + count + '/' + count + ' unique puzzles verified in ' + dt + 'ms (avg ' + (dt / count).toFixed(1) + 'ms)');
}

console.log('\n=== Verifying Zip Engine (5x5, 6x6, 7x7) ===');
const zipSizes = [5, 6, 7];
for (const size of zipSizes) {
  const count = size === 7 ? 15 : 25;
  const t0 = Date.now();
  let totalWalls = 0;
  let totalCP = 0;
  for (let i = 0; i < count; i++) {
    const seed = '2026-12-' + String(i + 1).padStart(2, '0') + '-z' + size;
    const p = Zip.generatePuzzle({ size: size, seed: seed });
    const res = Zip.solveZip(size, p.checkpoints, p.walls, 2, 60000);
    assert(!res.aborted && res.solutions.length === 1, 'Zip size ' + size + ' seed ' + seed + ' not unique: sols=' + res.solutions.length + ' aborted=' + res.aborted);

    // Step-by-step verify solution against canExtendPath
    const wallSet = new Set(p.walls);
    const cur = [p.solution[0]];
    for (let k = 1; k < p.solution.length; k++) {
      const check = Zip.canExtendPath(p, wallSet, cur, p.solution[k]);
      assert(check.ok, 'Zip solution step ' + k + ' rejected: ' + check.reason);
      cur.push(p.solution[k]);
    }
    assert(Zip.isSolved(p, cur), 'Zip solution failed isSolved');

    const hint = Zip.getHintPath(p, [p.solution[0]]);
    assert(hint.newPath.length >= 2, 'Zip hint failed');

    totalWalls += p.walls.length;
    totalCP += p.checkpoints.length;
  }
  const dt = Date.now() - t0;
  console.log(
    '✅ Zip ' + size + 'x' + size + ': ' + count + '/' + count +
    ' unique puzzles verified in ' + dt + 'ms (avg ' + (dt / count).toFixed(1) +
    'ms, avg CP=' + (totalCP / count).toFixed(1) + ', avg walls=' + (totalWalls / count).toFixed(1) + ')'
  );
}

console.log('\n=== Verifying Tango Engine (4x4, 6x6, 8x8) ===');
for (const size of [4, 6, 8]) {
  const count = size === 8 ? 10 : 20;
  const t0 = Date.now();
  for (let i = 0; i < count; i++) {
    const seed = '2026-12-' + String(i + 1).padStart(2, '0') + '-t' + size;
    const p = Tango.generatePuzzle({ size: size, seed: seed });
    const res = Tango.solveTango(size, p.givens, p.clues, 2, 30000);
    assert(!res.aborted && res.solutions.length === 1, 'Tango ' + size + 'x' + size + ' not unique');
    const ev = Tango.evaluateBoard(p, p.solution);
    assert(ev.solved && ev.conflicts.size === 0, 'Tango solution failed evaluateBoard');
    const h = Tango.getHint(p, p.givens.map(function (row) { return row.slice(); }));
    assert(h && p.solution[h.r][h.c] === h.val, 'Tango hint invalid');
  }
  const dt = Date.now() - t0;
  console.log('✅ Tango ' + size + 'x' + size + ': ' + count + '/' + count + ' unique puzzles verified in ' + dt + 'ms (avg ' + (dt / count).toFixed(1) + 'ms)');
}

console.log('\n=== Verifying Headless Game Controller & Renderer Smoke Test ===');
const PRNG = require('../src/prng.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function createMockCtx() {
  const noop = function () {};
  return {
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop, arc: noop,
    fill: noop, stroke: noop, clip: noop, fillRect: noop, strokeRect: noop, fillText: noop,
    createLinearGradient: function () { return { addColorStop: noop }; },
    setTransform: noop
  };
}

const mockStore = {};
let boundHandlers = null;
let loopCb = null;
const mockPlatform = {
  DESIGN_W: 390, DESIGN_H: 844, isWX: false, ctx: createMockCtx(),
  getSafeTop: function () { return 12; },
  bindInput: function (h) { boundHandlers = h; },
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
  playTap: function () {}, playMarkX: function () {}, playClear: function () {},
  playPlaceCrown: function () {}, playConflict: function () {}, playZipStep: function () {},
  playZipCheckpoint: function () {}, playZipBack: function () {}, playHint: function () {},
  playWin: function () {}
};

const g = Game.createGame({
  platform: mockPlatform,
  audio: mockAudio,
  prng: PRNG,
  queens: Queens,
  zip: Zip,
  tango: Tango,
  renderer: Renderer
});
g.start();
loopCb(0.016);
assert(g.state.screen === 'home' && g.state.hitAreas.length >= 4, 'Home screen failed to render hit areas');

for (const mode of ['zip', 'tango', 'queens']) {
  tapDemo('demo_' + mode);
  assert(g.state.demoMode === mode && g.state.modal === 'rules', 'Wrong home demo');
  loopCb(6.5);
  assert(g.state.hitAreas.some(h => h.id === 'demo_play'), 'Missing daily challenge shortcut');
  tapDemo('close_modal');
  assert(!g.state.modal && !g.state[mode], 'Home demos should not create games');
}

// Enter Daily Queens (auto-opens visual rules modal on first visit -> close it -> solve!)
g.startQueens(true);
loopCb(0.016);
assert(g.state.screen === 'queens' && g.state.modal === 'rules', 'Queens first-time rules modal did not auto-open');
function tapDemo(id) {
  const hit = g.state.hitAreas.find(h => h.id === id);
  assert(hit, 'Missing demo control ' + id);
  boundHandlers.onDown(hit.x + hit.w / 2, hit.y + hit.h / 2, 0);
  boundHandlers.onUp();
  loopCb(0.016);
}
assert(g.state.demoMode === 'queens', 'Wrong intro for Queens');
tapDemo('demo_pause');
const demoTime = g.state.demoTime;
loopCb(2);
assert(g.state.demoPaused && g.state.demoTime === demoTime && !g.state.queens.elapsed, 'Pause should freeze the tutorial and game clock');
tapDemo('demo_replay');
assert(!g.state.demoPaused && g.state.demoTime < 0.05, 'Replay should restart the demo');
loopCb(7);
assert(!g.state.queens.history.length, 'Demo must not enter any moves');
const closeQ = g.state.hitAreas.find(function (h) { return h.id === 'close_modal' && h.y > 600; });
assert(closeQ, 'Queens rules close button missing');
boundHandlers.onDown(closeQ.x + 10, closeQ.y + 10, 0);
boundHandlers.onUp(closeQ.x + 10, closeQ.y + 10);
loopCb(0.016);
assert(g.state.modal === null && g.state.boardRect, 'Queens rules did not dismiss cleanly');
const qp = g.state.queens.puzzle;
const qCell = g.state.boardRect.size / qp.size;
for (let r = 0; r < qp.size; r++) {
  const c = qp.solution[r];
  const px = g.state.boardRect.x + (c + 0.5) * qCell;
  const py = g.state.boardRect.y + (r + 0.5) * qCell;
  // Right-click places crown directly
  boundHandlers.onDown(px, py, 2);
  boundHandlers.onUp(px, py);
}
loopCb(0.016);
assert(g.state.queens.solved && g.state.modal === 'victory', 'Queens victory did not trigger');

// Enter Daily Zip (auto-opens visual rules modal on first visit -> close it -> solve!)
g.startZip(true);
loopCb(0.016);
assert(g.state.screen === 'zip' && g.state.modal === 'rules', 'Zip first-time rules modal did not auto-open');
const closeZ = g.state.hitAreas.find(function (h) { return h.id === 'close_modal' && h.y > 500; });
assert(closeZ, 'Zip rules close button missing');
boundHandlers.onDown(closeZ.x + 10, closeZ.y + 10, 0);
boundHandlers.onUp(closeZ.x + 10, closeZ.y + 10);
loopCb(0.016);
assert(g.state.modal === null && g.state.boardRect, 'Zip screen failed to render');
const zp = g.state.zip.puzzle;
const zCell = g.state.boardRect.size / zp.size;
const s0 = zp.solution[0];
boundHandlers.onDown(
  g.state.boardRect.x + ((s0 % zp.size) + 0.5) * zCell,
  g.state.boardRect.y + (((s0 / zp.size) | 0) + 0.5) * zCell,
  0
);
for (let i = 1; i < zp.solution.length; i++) {
  const idx = zp.solution[i];
  boundHandlers.onMove(
    g.state.boardRect.x + ((idx % zp.size) + 0.5) * zCell,
    g.state.boardRect.y + (((idx / zp.size) | 0) + 0.5) * zCell
  );
}
boundHandlers.onUp(0, 0);
loopCb(0.016);
assert(g.state.zip.solved && g.state.modal === 'victory', 'Zip victory did not trigger');

// Enter Daily Tango (auto-opens visual rules modal -> close -> solve!)
g.startTango(true);
loopCb(0.016);
assert(g.state.screen === 'tango' && g.state.modal === 'rules', 'Tango rules modal did not auto-open');
const closeT = g.state.hitAreas.find(function (h) { return h.id === 'close_modal' && h.y > 500; });
assert(closeT, 'Tango rules close button missing');
boundHandlers.onDown(closeT.x + 10, closeT.y + 10, 0);
boundHandlers.onUp(closeT.x + 10, closeT.y + 10);
loopCb(0.016);
const tp = g.state.tango.puzzle;
const tCell = g.state.boardRect.size / tp.size;
for (let r = 0; r < tp.size; r++) {
  for (let c = 0; c < tp.size; c++) {
    if (tp.givens[r][c] !== 0) continue;
    const px = g.state.boardRect.x + (c + 0.5) * tCell;
    const py = g.state.boardRect.y + (r + 0.5) * tCell;
    // Left click once for Sun (1), right click once for Moon (2)
    boundHandlers.onDown(px, py, tp.solution[r][c] === 2 ? 2 : 0);
    boundHandlers.onUp(px, py);
  }
}
loopCb(0.016);
assert(g.state.tango.solved && g.state.modal === 'victory', 'Tango victory did not trigger');
assert(g.state.stats.totalSolved === 3 && g.state.stats.streak === 1, 'Stats & streak tracking failed');
console.log('✅ End-to-end headless controller & renderer smoke test passed!');

console.log('\n🎉 ALL PUZZLE ENGINE INVARIANTS PASSED!');
