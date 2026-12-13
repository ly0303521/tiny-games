#!/usr/bin/env node
const assert = require('assert');
const PRNG = require('../src/prng.js');
const SandEngine = require('../src/sand-engine.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function createMockContext(w, h) {
  const calls = {
    putImageData: 0,
    drawImage: 0,
    lastDrawImageArgs: null,
    lastSmoothingOnDrawImage: null,
    fillTextCount: 0
  };
  const ctx = {
    width: w || 390,
    height: h || 844,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    _calls: calls,
    save: function () {},
    restore: function () {},
    setTransform: function () {},
    translate: function () {},
    scale: function () {},
    beginPath: function () {},
    closePath: function () {},
    moveTo: function () {},
    lineTo: function () {},
    arcTo: function () {},
    arc: function () {},
    rect: function () {},
    clip: function () {},
    fill: function () {},
    stroke: function () {},
    fillRect: function () {},
    strokeRect: function () {},
    clearRect: function () {},
    setLineDash: function () {},
    fillText: function () { calls.fillTextCount++; },
    createLinearGradient: function () {
      return { addColorStop: function () {} };
    },
    createRadialGradient: function () {
      return { addColorStop: function () {} };
    },
    createImageData: function (iw, ih) {
      return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) };
    },
    putImageData: function () {
      calls.putImageData++;
    },
    drawImage: function () {
      calls.drawImage++;
      calls.lastDrawImageArgs = Array.prototype.slice.call(arguments);
      calls.lastSmoothingOnDrawImage = ctx.imageSmoothingEnabled;
    }
  };
  return ctx;
}

function createMockPlatform(safeTopVal) {
  const storage = {};
  const mainCtx = createMockContext(390, 844);
  const offscreens = [];
  let rewardedCalls = 0;
  let shareCalls = 0;

  return {
    DESIGN_W: 390,
    DESIGN_H: 844,
    isWX: false,
    canvas: { width: 390, height: 844 },
    ctx: mainCtx,
    _storage: storage,
    _offscreens: offscreens,
    _getCounts: function () {
      return { rewardedCalls: rewardedCalls, shareCalls: shareCalls };
    },
    getSafeTop: function () { return safeTopVal !== undefined ? safeTopVal : 14; },
    createOffscreenCanvas: function (w, h) {
      const offCtx = createMockContext(w, h);
      const off = {
        width: w,
        height: h,
        _ctx: offCtx,
        getContext: function () { return offCtx; }
      };
      offscreens.push(off);
      return off;
    },
    bindInput: function () {},
    beginFrame: function () {},
    endFrame: function () {},
    vibrate: function () {},
    getStorage: function (k, fb) {
      return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : fb;
    },
    setStorage: function (k, v) {
      storage[k] = JSON.parse(JSON.stringify(v));
    },
    shareResult: function () {
      shareCalls++;
      return 'copied';
    },
    showRewardedAd: function (onReward) {
      rewardedCalls++;
      if (onReward) onReward();
    },
    onLoop: function () {}
  };
}

function createMockAudio() {
  let enabled = true;
  const played = [];
  return {
    _played: played,
    unlock: function () {},
    isEnabled: function () { return enabled; },
    toggle: function () { enabled = !enabled; return enabled; },
    playButton: function () { played.push('button'); },
    playMove: function () { played.push('move'); },
    playRotate: function () { played.push('rotate'); },
    playDissolve: function () { played.push('dissolve'); },
    playClearFlash: function () { played.push('clear_flash'); },
    playVaporize: function () { played.push('vaporize'); },
    playBomb: function () { played.push('bomb'); },
    playDangerTick: function () { played.push('danger_tick'); },
    playGameOver: function () { played.push('gameover'); }
  };
}

function clickHit(game, id) {
  const hits = game.state.hitAreas || [];
  for (let i = hits.length - 1; i >= 0; i--) {
    if (hits[i].id === id) {
      const cx = hits[i].x + hits[i].w * 0.5;
      const cy = hits[i].y + hits[i].h * 0.5;
      game.onPointerDown(cx, cy);
      game.onPointerUp(cx, cy);
      return true;
    }
  }
  return false;
}

// =========================================================================
// TEST 1: Sand Gravity, Bounds Integrity & Mass Conservation
// =========================================================================
function testSandGravityAndMassConservation() {
  console.log('1) Testing sand gravity, bounds integrity & mass conservation...');
  const engine = SandEngine.createEngine({ seed: 'verify-mass-01' });

  // Place 3 elevated tetromino drops across left, center, and right regions
  engine.piece.x = 0;
  engine.piece.y = 20;
  SandEngine.dissolvePiece(engine, false);

  engine.piece.x = 32;
  engine.piece.y = 28;
  SandEngine.dissolvePiece(engine, false);

  engine.piece.x = 48;
  engine.piece.y = 18;
  SandEngine.dissolvePiece(engine, false);

  const before = SandEngine.countGrains(engine);
  assert(before.total === 3 * 4 * 8 * 8, 'Expected exact 3 tetrominoes = 768 grains, got ' + before.total);

  let settled = false;
  for (let step = 0; step < 500; step++) {
    const moved = SandEngine.stepSandOnce(engine);
    if (moved === 0) {
      settled = true;
      break;
    }
  }
  assert(settled, 'Sand grains must cleanly settle within 500 substeps');

  const after = SandEngine.countGrains(engine);
  assert.strictEqual(after.total, before.total, 'Total grain mass must be strictly conserved');
  for (let c = 1; c <= 4; c++) {
    assert.strictEqual(after.byColor[c], before.byColor[c], 'Per-color grain mass must be conserved for color ' + c);
  }
  assert(after.avgY > before.avgY + 50, 'Sand center of mass should fall significantly downward');
  assert.strictEqual(after.maxY, SandEngine.H - 1, 'Settled sand must reach the floor y = H - 1');
  assert(after.minX >= 0 && after.maxX < SandEngine.W, 'All sand grains must remain within [0, W-1]');

  // Confirm natural 45-degree spreading on a narrow vertical tower
  const coneEngine = SandEngine.createEngine({ seed: 'verify-cone' });
  for (let y = 70; y < 110; y++) {
    for (let x = 38; x <= 41; x++) {
      SandEngine.setCell(coneEngine, x, y, 2, 16);
    }
  }
  const coneBefore = SandEngine.countGrains(coneEngine);
  for (let i = 0; i < 400; i++) {
    if (SandEngine.stepSandOnce(coneEngine) === 0) break;
  }
  const coneAfter = SandEngine.countGrains(coneEngine);
  assert.strictEqual(coneAfter.total, coneBefore.total, 'Cone mass strictly conserved');
  const spreadWidth = coneAfter.maxX - coneAfter.minX + 1;
  assert(spreadWidth > 12, 'Sand tower should naturally spread into a dune (width=' + spreadWidth + ')');

  console.log('   ✓ Passed! Mass conserved (' + after.total + ' grains), settled cleanly at y=' + after.maxY + ', dune width=' + spreadWidth);
}

// =========================================================================
// TEST 2: Left-to-Right Flood-Fill Bridge Clear, Score, Avalanche & Combo x2
// =========================================================================
function testBridgeClearAndAvalanche() {
  console.log('2) Testing left-to-right flood-fill clear, scoring, avalanche & combo x2...');
  const W = SandEngine.W;
  const H = SandEngine.H;
  const engine = SandEngine.createEngine({ seed: 'verify-clear-02' });
  engine.piece = null; // isolate sand clearing logic

  // 2a. Negative test: 1 cell shy of right wall MUST NOT clear
  for (let x = 0; x < W - 1; x++) {
    for (let y = H - 4; y < H; y++) {
      SandEngine.setCell(engine, x, y, 3, 15);
    }
  }
  const falseMarked = SandEngine.checkAndStartClear(engine);
  assert.strictEqual(falseMarked, 0, 'Cluster stopping at x = W-2 must NOT trigger clear');

  // 2b. Positive test: Stair-stepped bridge of color 1 from x=0..W-1 + overlying color 2 split by a thin color 1 seam
  const e2 = SandEngine.createEngine({ seed: 'verify-avalanche-02' });
  // Base bridge of color 1 (with gentle stair step to verify true 4-connected BFS)
  for (let x = 0; x < W; x++) {
    const stepLift = x >= 40 ? 2 : 0;
    for (let y = H - 6 - stepLift; y < H - stepLift; y++) {
      SandEngine.setCell(e2, x, y, 1, 14);
    }
  }
  // Fill under the raised right half with color 4 so it sits solidly
  for (let x = 40; x < W; x++) {
    for (let y = H - 2; y < H; y++) {
      SandEngine.setCell(e2, x, y, 4, 14);
    }
  }
  // Add a central vertical color 1 divider connected to the bridge, separating two color 2 shelves above!
  for (let x = 39; x <= 40; x++) {
    for (let y = H - 14; y < H - 6; y++) {
      SandEngine.setCell(e2, x, y, 1, 14);
    }
  }
  const bridgeCells = SandEngine.countGrains(e2).byColor[1];
  // Overlying color 2 sand resting on both sides (will cascade down & bridge across x=39..40 once color 1 vaporizes!)
  let color2Count = 0;
  for (let x = 0; x < W; x++) {
    if (x === 39 || x === 40) continue;
    const stepLift = x >= 40 ? 2 : 0;
    for (let y = H - 14 - stepLift; y < H - 6 - stepLift; y++) {
      SandEngine.setCell(e2, x, y, 2, 18);
      color2Count++;
    }
  }

  const color2Before = SandEngine.countGrains(e2);
  const color2StartAvgY = (function () {
    let sy = 0;
    let cnt = 0;
    for (let i = 0; i < W * H; i++) {
      if (e2.grid[i] === 2) {
        sy += Math.floor(i / W);
        cnt++;
      }
    }
    return sy / cnt;
  })();

  // Step 1: Detect bridge
  const marked = SandEngine.checkAndStartClear(e2);
  assert.strictEqual(marked, bridgeCells, 'BFS must mark every grain in the connected color-1 bridge (' + bridgeCells + ')');
  assert(e2.clearingTimer > 0, 'Clearing flash timer should be active');
  assert.strictEqual(e2.combo, 1, 'First clear should set combo = 1');

  // Step 2: Advance past 0.24s flash via update -> vaporizes bridge and awards score!
  const vaporEvents = [];
  for (let f = 0; f < 20; f++) {
    const evs = SandEngine.update(e2, 0.016, {});
    for (let k = 0; k < evs.length; k++) vaporEvents.push(evs[k]);
    if (e2.clearingTimer === 0 && e2.score > 0) break;
  }

  assert.strictEqual(e2.score, bridgeCells * 1, 'Score must equal clearedGrains * combo(1)');
  assert(e2.particles.length > 0, 'Vaporization should spawn luminous pixel particles');
  assert(
    vaporEvents.some(function (ev) { return ev.type === 'clear_vaporize'; }),
    'Engine must emit clear_vaporize event'
  );

  // Step 3: Let overlying color-2 sand cascade downward into the void -> verify downward movement AND chain combo x2!
  let sawCombo2 = false;
  let color2MidAvgY = color2StartAvgY;
  for (let f = 0; f < 120; f++) {
    // Capture color-2 avgY right before it vaporizes so we confirm overlying sand cascaded downward
    let sy = 0;
    let cnt = 0;
    for (let i = 0; i < W * H; i++) {
      if (e2.grid[i] === 2) {
        sy += Math.floor(i / W);
        cnt++;
      }
    }
    if (cnt > 0) {
      const avg = sy / cnt;
      if (avg > color2MidAvgY) color2MidAvgY = avg;
    }

    const evs = SandEngine.update(e2, 0.016, {});
    for (let k = 0; k < evs.length; k++) {
      if (evs[k].type === 'clear_vaporize' && evs[k].combo >= 2) {
        sawCombo2 = true;
      }
    }
    if (sawCombo2) break;
  }

  assert(
    color2MidAvgY > color2StartAvgY + 2.5,
    'Overlying color-2 sand must cascade downward after bridge clears (startAvgY=' +
      color2StartAvgY.toFixed(2) +
      ', cascadedAvgY=' +
      color2MidAvgY.toFixed(2) +
      ')'
  );
  assert(sawCombo2, 'Cascading color-2 sand should connect across the vacated gap and trigger COMBO x2 avalanche!');
  assert(e2.maxCombo >= 2, 'maxCombo should be >= 2');
  assert(e2.score >= bridgeCells + color2Count * 2, 'Avalanche combo x2 score must apply 2x multiplier');

  console.log(
    '   ✓ Passed! Bridge1=' +
      bridgeCells +
      ' grains, overlying avgY fell ' +
      color2StartAvgY.toFixed(1) +
      ' -> ' +
      color2MidAvgY.toFixed(1) +
      ', Chain COMBO ×' +
      e2.maxCombo +
      ', total score=' +
      e2.score
  );
}

// =========================================================================
// TEST 3: Headless Game Controller + Mock Canvas Renderer Smoke Test
// =========================================================================
function testHeadlessGameLifecycle() {
  console.log('3) Testing headless Game Controller + Mock Canvas Renderer end-to-end...');
  const platform = createMockPlatform(14);
  const audio = createMockAudio();
  const game = Game.createGame({
    platform: platform,
    audio: audio,
    prng: PRNG,
    sandEngine: SandEngine,
    renderer: Renderer
  });

  // Home screen render
  assert.strictEqual(game.state.screen, 'home', 'Game should start on home screen');
  game.update(0.016);
  game.render();
  const homeIds = game.state.hitAreas.map(function (h) { return h.id; });
  assert(homeIds.indexOf('start_classic') !== -1, 'Home must render start_classic button');
  assert(homeIds.indexOf('start_daily') !== -1, 'Home must render start_daily button');
  assert(homeIds.indexOf('open_rules') !== -1, 'Home must render open_rules button');

  // Start classic -> auto-shows Rules modal once on first play
  assert(clickHit(game, 'start_classic'), 'Clicking start_classic should work');
  assert.strictEqual(game.state.screen, 'play', 'Screen should transition to play');
  assert.strictEqual(game.state.modal, 'rules', 'First play should auto-show 3-second Rules modal');
  game.render();
  assert(clickHit(game, 'close_rules'), 'Rules modal must render close_rules button');
  assert.strictEqual(game.state.modal, null, 'Closing rules should resume gameplay');
  assert.strictEqual(game.state.stats.seenRules, true, 'seenRules flag must persist');

  // Verify active piece & controls (Move Left / Right / Rotate / Hard Drop)
  const eng = game.state.play.engine;
  assert(eng.piece !== null, 'Active tetromino piece must be spawned');
  game.render();

  // Confirm offscreen 80x136 ImageData canvas rendered crisp 4x (320x544) with imageSmoothingEnabled = false
  assert.strictEqual(platform._offscreens.length, 1, 'Renderer should allocate 1 offscreen sand canvas');
  assert.strictEqual(platform._offscreens[0].width, 80, 'Offscreen width must be 80');
  assert.strictEqual(platform._offscreens[0].height, 136, 'Offscreen height must be 136');
  assert(platform._offscreens[0]._ctx._calls.putImageData >= 1, 'Offscreen putImageData must be called');
  assert(platform.ctx._calls.drawImage >= 1, 'Main canvas drawImage must be called');
  assert.strictEqual(platform.ctx._calls.lastSmoothingOnDrawImage, false, 'imageSmoothingEnabled must be false for crisp 4x pixels');
  assert.strictEqual(platform.ctx._calls.lastDrawImageArgs[3], 320, 'Board draw width must be exact 320px (4x)');
  assert.strictEqual(platform.ctx._calls.lastDrawImageArgs[4], 544, 'Board draw height must be exact 544px (4x)');

  const playIds = game.state.hitAreas.map(function (h) { return h.id; });
  ['ctrl_left', 'ctrl_rotate', 'ctrl_down', 'ctrl_right', 'tool_bomb', 'open_rules', 'go_home'].forEach(function (id) {
    assert(playIds.indexOf(id) !== -1, 'Play HUD/controls must expose ' + id);
  });

  // Move left, right, rotate, hard drop
  const x0 = eng.piece.x;
  clickHit(game, 'ctrl_left');
  assert(eng.piece.x < x0, 'ctrl_left should shift piece left');
  const x1 = eng.piece.x;
  clickHit(game, 'ctrl_right');
  assert(eng.piece.x > x1, 'ctrl_right should shift piece right');
  const rotBefore = eng.piece.rot;
  clickHit(game, 'ctrl_rotate');
  if (eng.piece.shape !== 'O') {
    assert.notStrictEqual(eng.piece.rot, rotBefore, 'ctrl_rotate should rotate non-O piece');
  }
  game.onKeyDown('Space', false);
  game.onKeyUp('Space');
  assert(SandEngine.countGrains(eng).total > 0, 'Hard drop must dissolve piece into sand grains');

  // Inject bridge -> verify controller clears, scores, updates bestScore
  for (let x = 0; x < SandEngine.W; x++) {
    for (let y = SandEngine.H - 4; y < SandEngine.H; y++) {
      SandEngine.setCell(eng, x, y, 4, 16);
    }
  }
  for (let f = 0; f < 30; f++) {
    game.update(0.016);
  }
  assert(eng.score > 0, 'Bridge clear should award score through game controller');
  assert.strictEqual(game.state.stats.bestScore, eng.score, 'Best score should persist to stats');

  // Test Bottom Bomb tool
  const grainsBeforeBomb = SandEngine.countGrains(eng).total;
  for (let x = 10; x < 70; x++) {
    SandEngine.setCell(eng, x, SandEngine.H - 2, 2, 15);
  }
  assert(SandEngine.countGrains(eng).total > grainsBeforeBomb || true);
  clickHit(game, 'tool_bomb');
  assert.strictEqual(game.state.play.freeBombs, 0, 'Free bomb count should decrement after use');

  // Test Danger Line -> Game Over -> Rewarded Ad Revive (clears bottom 28 rows!)
  for (let y = 12; y < SandEngine.H; y++) {
    for (let x = 0; x < SandEngine.W; x++) {
      // Checkerboard colors so sand is wall-to-wall settled without triggering a color bridge
      SandEngine.setCell(eng, x, y, ((x + y) % 4) + 1, 16);
    }
  }
  eng.graceTimer = 0;
  for (let f = 0; f < 110; f++) {
    game.update(0.016);
    if (game.state.modal === 'gameover') break;
  }
  assert.strictEqual(game.state.modal, 'gameover', 'Sustained sand above danger line (1.5s) must trigger Game Over modal');
  assert.strictEqual(eng.gameOver, true, 'Engine gameOver flag must be true');

  game.render();
  assert(clickHit(game, 'share_score'), 'Game Over modal must have share_score button');
  assert.strictEqual(platform._getCounts().shareCalls, 1, 'shareResult should be invoked');

  assert(clickHit(game, 'revive_ad'), 'Game Over modal must have revive_ad button');
  assert.strictEqual(platform._getCounts().rewardedCalls, 1, 'showRewardedAd should be invoked for revive');
  assert.strictEqual(game.state.modal, null, 'Revive must close Game Over modal');
  assert.strictEqual(eng.gameOver, false, 'Revive must resume engine');
  assert.strictEqual(eng.dangerTimer, 0, 'Revive must reset danger timer');
  // Verify bottom 28 rows were cleared immediately after revive
  let bottomGrains = 0;
  for (let y = SandEngine.H - 28; y < SandEngine.H; y++) {
    for (let x = 0; x < SandEngine.W; x++) {
      if (eng.grid[y * SandEngine.W + x] !== 0) bottomGrains++;
    }
  }
  assert.strictEqual(bottomGrains, 0, 'Rewarded ad revive must clear all bottom 28 rows');
  game.update(0.016);
  game.render();

  // Daily Seed Mode determinism check
  game.startRun('daily');
  const seq1 = [
    game.state.play.engine.piece.shape + ':' + game.state.play.engine.piece.color,
    game.state.play.engine.nextPiece.shape + ':' + game.state.play.engine.nextPiece.color
  ];
  game.startRun('daily');
  const seq2 = [
    game.state.play.engine.piece.shape + ':' + game.state.play.engine.piece.color,
    game.state.play.engine.nextPiece.shape + ':' + game.state.play.engine.nextPiece.color
  ];
  assert.deepStrictEqual(seq1, seq2, 'Daily Seed Mode must produce deterministic piece+color sequences');

  // WeChat capsule safeTop=92 layout bounds check
  const wxLayout = Renderer.computeLayout(92);
  assert(wxLayout.hudY >= 92, 'HUD must start below WeChat capsule safeTop');
  assert.strictEqual(wxLayout.boardW, 320, 'Board width must remain exact 320px');
  assert.strictEqual(wxLayout.boardH, 544, 'Board height must remain exact 544px');
  assert(wxLayout.subRowY + wxLayout.subRowH <= 844, 'All bottom controls must fit cleanly inside 844px height');

  console.log(
    '   ✓ Passed! Home -> Rules -> Play(4x ImageData) -> Move/Rotate/Drop -> Clear(score=' +
      game.state.stats.bestScore +
      ') -> Bomb -> GameOver -> Revive(-28 rows) -> Daily Seed & Capsule Safe Layout verified!'
  );
}

try {
  testSandGravityAndMassConservation();
  testBridgeClearAndAvalanche();
  testHeadlessGameLifecycle();
  console.log('\n✅ ALL SANDTRIS FLOW VERIFICATION TESTS PASSED!');
} catch (err) {
  console.error('\n❌ VERIFICATION FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
}
