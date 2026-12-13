#!/usr/bin/env node
'use strict';

const assert = require('assert');
const PRNG = require('../src/prng.js');
const HueEngine = require('../src/hue-engine.js');
const Audio = require('../src/audio.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');

function createMockCtx() {
  const calls = [];
  const gradientStub = {
    addColorStop: function () {}
  };
  const noop = function (name) {
    return function () {
      calls.push(name);
    };
  };
  return {
    _calls: calls,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    lineCap: 'butt',
    lineJoin: 'miter',
    setTransform: noop('setTransform'),
    save: noop('save'),
    restore: noop('restore'),
    translate: noop('translate'),
    scale: noop('scale'),
    rotate: noop('rotate'),
    beginPath: noop('beginPath'),
    closePath: noop('closePath'),
    moveTo: noop('moveTo'),
    lineTo: noop('lineTo'),
    arcTo: noop('arcTo'),
    arc: noop('arc'),
    quadraticCurveTo: noop('quadraticCurveTo'),
    clip: noop('clip'),
    fill: noop('fill'),
    stroke: noop('stroke'),
    fillRect: noop('fillRect'),
    strokeRect: noop('strokeRect'),
    fillText: noop('fillText'),
    createLinearGradient: function () {
      calls.push('createLinearGradient');
      return gradientStub;
    }
  };
}

function createMockPlatform(safeTopVal) {
  const ctx = createMockCtx();
  const storage = {};
  let adCalls = 0;
  let shareCalls = 0;
  let boundHandlers = null;

  return {
    DESIGN_W: 390,
    DESIGN_H: 844,
    isWX: false,
    canvas: { width: 390, height: 844 },
    ctx: ctx,
    getSafeTop: function () {
      return safeTopVal !== undefined ? safeTopVal : 12;
    },
    bindInput: function (h) {
      boundHandlers = h;
    },
    beginFrame: function (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 390, 844);
    },
    endFrame: function () {},
    vibrate: function () {},
    getStorage: function (k, fallback) {
      return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : fallback;
    },
    setStorage: function (k, v) {
      storage[k] = JSON.parse(JSON.stringify(v));
    },
    shareResult: function () {
      shareCalls++;
      return 'copied';
    },
    showRewardedAd: function (onReward) {
      adCalls++;
      onReward && onReward();
    },
    onLoop: function () {},
    _meta: {
      storage: storage,
      getAdCalls: function () { return adCalls; },
      getShareCalls: function () { return shareCalls; },
      getHandlers: function () { return boundHandlers; }
    }
  };
}

// =========================================================================
// 1. OKLab Conversion Round-Trip & Gamut Bounds Across All Palettes
// =========================================================================
function testOklabAccuracyAndPalettes() {
  const samples = [
    [0, 0, 0],
    [255, 255, 255],
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 208, 155],
    [233, 93, 81],
    [44, 47, 99],
    [141, 245, 189],
    [124, 80, 186],
    [128, 128, 128],
    [248, 247, 244],
    [31, 29, 26],
    [20, 180, 210],
    [245, 196, 203]
  ];

  let maxChannelErr = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const lab = HueEngine.srgbToOklab(s[0], s[1], s[2]);
    assert(Number.isFinite(lab.L) && Number.isFinite(lab.a) && Number.isFinite(lab.b), 'OKLab finite');
    const back = HueEngine.oklabToSrgb(lab);
    assert(Number.isInteger(back.r) && back.r >= 0 && back.r <= 255, 'r in [0,255]');
    assert(Number.isInteger(back.g) && back.g >= 0 && back.g <= 255, 'g in [0,255]');
    assert(Number.isInteger(back.b) && back.b >= 0 && back.b <= 255, 'b in [0,255]');
    const err = Math.max(Math.abs(back.r - s[0]), Math.abs(back.g - s[1]), Math.abs(back.b - s[2]));
    if (err > maxChannelErr) maxChannelErr = err;
    assert(err <= 1, 'OKLab round-trip channel error <= 1, got ' + err + ' for ' + JSON.stringify(s));
  }

  // Verify all 16 required poetic palette titles exist
  const requiredNames = [
    '莫兰迪晨雾', '京都日落', '北极极光', '地中海夏风',
    '抹茶樱花', '琥珀拿铁', '深海珊瑚', '薰衣草田',
    '落日熔金', '青瓷烟雨', '赛博桃紫', '森林苔藓',
    '热带芒果', '冰川蓝调', '复古胶片', '霓虹紫夜'
  ];
  const curatedNames = HueEngine.CURATED_PALETTES.map(function (p) { return p.name; });
  for (let i = 0; i < requiredNames.length; i++) {
    assert(curatedNames.indexOf(requiredNames[i]) !== -1, 'Missing curated palette: ' + requiredNames[i]);
  }
  assert(HueEngine.CURATED_PALETTES.length >= 16, 'At least 16 curated palettes');

  // Verify bilinearOklab stays in [0, 255] across all curated + 12 procedural palettes (8x8 grid each)
  const rng = PRNG.createRng('verify-palettes-2026');
  const allPalettes = HueEngine.CURATED_PALETTES.slice();
  for (let i = 0; i < 12; i++) {
    allPalettes.push(HueEngine.generateProceduralPalette(rng, 0.2 + i * 0.06));
  }

  let totalSamples = 0;
  for (let p = 0; p < allPalettes.length; p++) {
    const pal = allPalettes[p];
    assert.strictEqual(pal.corners.length, 4, '4 corners');
    const hexSet = new Set();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const res = HueEngine.bilinearOklab(
          pal.corners[0],
          pal.corners[1],
          pal.corners[2],
          pal.corners[3],
          c / 7,
          r / 7
        );
        assert(Number.isInteger(res.r) && res.r >= 0 && res.r <= 255, 'bilinear r bounds');
        assert(Number.isInteger(res.g) && res.g >= 0 && res.g <= 255, 'bilinear g bounds');
        assert(Number.isInteger(res.b) && res.b >= 0 && res.b <= 255, 'bilinear b bounds');
        assert(/^#[0-9A-F]{6}$/.test(res.hex), 'valid hex: ' + res.hex);
        hexSet.add(res.hex);
        totalSamples++;
      }
    }
    assert(hexSet.size === 64, 'All 64 tiles distinct on 8x8 for palette ' + pal.name + ' (got ' + hexSet.size + ')');
  }

  console.log(
    '[PASS] Suite 1: OKLab round-trip max error = ' +
      maxChannelErr +
      '/255; ' +
      allPalettes.length +
      ' palettes (' +
      totalSamples +
      ' bilinear samples) all in [0,255] & 100% distinct.'
  );
}

// =========================================================================
// 2. Exact minSwaps Cycle Math Across 30 Campaign & Daily Levels
// =========================================================================
function testMinSwapsAcross30Levels() {
  const levels = [];
  for (let lv = 1; lv <= 20; lv++) {
    levels.push(HueEngine.generateLevel({ isDaily: false, level: lv }));
  }
  for (let d = 1; d <= 10; d++) {
    const dayStr = '2026-06-' + String(d).padStart(2, '0');
    levels.push(HueEngine.generateLevel({ isDaily: true, dateKey: dayStr }));
  }

  assert.strictEqual(levels.length, 30, 'Exactly 30 levels');

  const seenPatterns = new Set();

  for (let i = 0; i < levels.length; i++) {
    const lvl = levels[i];
    seenPatterns.add(lvl.anchorPattern);

    const grid = lvl.initialGrid.slice();
    const expectedSwaps = lvl.minSwaps;

    // 1. Anchors must remain fixed
    for (let slot = 0; slot < grid.length; slot++) {
      if (lvl.anchors[slot]) {
        assert.strictEqual(grid[slot], slot, 'Anchor slot ' + slot + ' must remain fixed');
      }
    }

    // 2. Must never start solved
    assert(!HueEngine.isSolved(grid), 'Level ' + (i + 1) + ' must not start solved');
    assert(expectedSwaps >= 2, 'Level ' + (i + 1) + ' minSwaps >= 2');
    assert.strictEqual(expectedSwaps, HueEngine.computeMinSwaps(grid), 'minSwaps matches computeMinSwaps');

    // 3. Greedy cycle-resolving swaps MUST solve in EXACTLY expectedSwaps steps
    let swapsDone = 0;
    while (!HueEngine.isSolved(grid)) {
      const before = HueEngine.computeMinSwaps(grid);
      const move = HueEngine.getAutoPlaceMove(lvl, grid, lvl.anchors);
      assert(move, 'Must find a misplaced movable tile while unsolved');
      assert(!lvl.anchors[move.fromSlot] && !lvl.anchors[move.toSlot], 'Swap touches only movable slots');

      const tmp = grid[move.fromSlot];
      grid[move.fromSlot] = grid[move.toSlot];
      grid[move.toSlot] = tmp;
      swapsDone++;

      const after = HueEngine.computeMinSwaps(grid);
      assert.strictEqual(after, before - 1, 'Each home-placement swap strictly reduces minSwaps by 1');
      assert(swapsDone <= grid.length, 'No infinite loop');
    }

    assert(HueEngine.isSolved(grid), 'Grid must be solved after greedy swaps');
    assert.strictEqual(
      swapsDone,
      expectedSwaps,
      'Level ' + (i + 1) + ' greedy swaps (' + swapsDone + ') !== cycle minSwaps (' + expectedSwaps + ')'
    );
  }

  // Verify all 5 anchor patterns were exercised
  ['corners', 'borders_lr', 'cross', 'diagonals', 'frame'].forEach(function (pat) {
    assert(seenPatterns.has(pat), 'Anchor pattern exercised: ' + pat);
  });

  // Verify Color Perception Rank tiers & share card generation
  assert.strictEqual(HueEngine.evaluateColorRank(10, 10, 25).tier, 'monet');
  assert.strictEqual(HueEngine.evaluateColorRank(11, 10, 40).tier, 'monet');
  assert.strictEqual(HueEngine.evaluateColorRank(14, 10, 50).tier, 'designer');
  assert.strictEqual(HueEngine.evaluateColorRank(18, 10, 60).tier, 'master');
  assert.strictEqual(HueEngine.evaluateColorRank(25, 10, 90).tier, 'explorer');

  const sampleDaily = levels[20];
  const rank = HueEngine.evaluateColorRank(sampleDaily.minSwaps, sampleDaily.minSwaps, 35);
  const share = HueEngine.buildShareText(sampleDaily, sampleDaily.minSwaps, 35, rank);
  assert(share.indexOf('#今日挑战') !== -1, 'Daily share includes #今日挑战');
  assert(share.indexOf('莫奈级绝对色觉') !== -1, 'Daily share includes rank badge');

  console.log(
    '[PASS] Suite 2: All 30 campaign & daily levels verified — exact cycle minSwaps === actual greedy swaps across all 5 anchor patterns (' +
      Array.from(seenPatterns).join(', ') +
      ').'
  );
}

// =========================================================================
// 3. End-to-End Headless Game Controller + Mock Canvas Renderer Smoke Test
// =========================================================================
function testHeadlessControllerAndRenderer() {
  const platform = createMockPlatform(88); // Test with WeChat capsule safeTop = 88!
  const audio = Audio.createAudio();
  const game = Game.createGame({
    platform: platform,
    audio: audio,
    prng: PRNG,
    hueEngine: HueEngine,
    renderer: Renderer,
    todayKey: '2026-06-15'
  });

  // 1. Render Home screen
  game.renderFrame();
  assert.strictEqual(game.state.screen, 'home');
  const homeIds = game.state.hitAreas.map(function (h) { return h.id; });
  assert(homeIds.indexOf('start_daily') !== -1, 'Home renders start_daily');
  assert(homeIds.indexOf('start_campaign') !== -1, 'Home renders start_campaign');

  // 2. Start Campaign Lv 1 via button click -> auto-opens 3s Rules modal once
  game.handleButtonAction('start_campaign');
  assert.strictEqual(game.state.screen, 'play');
  assert.strictEqual(game.state.modal, 'rules', 'Rules modal auto-opens on first play');
  game.renderFrame();

  // Close rules modal
  game.handleButtonAction('close_modal');
  assert.strictEqual(game.state.modal, null);
  game.renderFrame();

  const session = game.state.session;
  const rect = game.state.boardRect;
  assert(rect && rect.tileSize > 0, 'Board rect computed');

  // 3. Tap anchor tile -> locked pulse, no selection
  const anchorSlot = session.puzzle.anchors.indexOf(true);
  const anchorXY = Renderer.slotToXY(rect, anchorSlot);
  game.onDown(anchorXY.x + 10, anchorXY.y + 10);
  game.onUp(anchorXY.x + 10, anchorXY.y + 10);
  assert.strictEqual(session.selectedIdx, null, 'Anchor cannot be selected');

  // 4. Tap-to-swap two movable tiles -> flight animations + moves=1 + undo restores
  const movables = [];
  for (let i = 0; i < session.grid.length; i++) {
    if (!session.locked[i]) movables.push(i);
  }
  const pA = Renderer.slotToXY(rect, movables[0]);
  const pB = Renderer.slotToXY(rect, movables[1]);
  const beforeA = session.grid[movables[0]];
  const beforeB = session.grid[movables[1]];

  game.onDown(pA.x + 10, pA.y + 10);
  game.onUp(pA.x + 10, pA.y + 10);
  assert.strictEqual(session.selectedIdx, movables[0], 'Tile A selected');
  game.renderFrame();

  game.onDown(pB.x + 10, pB.y + 10);
  game.onUp(pB.x + 10, pB.y + 10);
  assert.strictEqual(session.grid[movables[0]], beforeB, 'Tap swap A<-B');
  assert.strictEqual(session.grid[movables[1]], beforeA, 'Tap swap B<-A');
  assert.strictEqual(session.moves, 1, 'Moves incremented to 1');
  assert.strictEqual(session.swapAnims.length, 2, 'Both swapping tiles animated');

  // Step animation frames & render mid-flight
  game.update(0.1);
  game.renderFrame();
  game.update(0.1);
  game.update(0.1);
  assert.strictEqual(session.swapAnims.length, 0, 'Flight animations completed');

  // Undo restores exact grid & moves
  game.handleButtonAction('tool_undo');
  assert.strictEqual(session.grid[movables[0]], beforeA, 'Undo restored tile A');
  assert.strictEqual(session.moves, 0, 'Undo restored moves to 0');

  // 5. Drag-to-swap test (onDown -> onMove > 8px -> onUp over tile B)
  game.onDown(pA.x + 12, pA.y + 12);
  game.onMove(pB.x + 12, pB.y + 12);
  assert.strictEqual(game.state.drag.dragging, true, 'Drag mode activated');
  assert.strictEqual(game.state.drag.hoverIdx, movables[1], 'Hover target tracked');
  game.renderFrame();
  game.onUp(pB.x + 12, pB.y + 12);
  assert.strictEqual(session.grid[movables[0]], beforeB, 'Drag swap succeeded');
  assert.strictEqual(session.moves, 1, 'Drag swap counted 1 move');

  // Undo back before testing tools
  game.handleButtonAction('tool_undo');

  // 6. Peek Original: 1st free (adCalls=0), expires after 1.8s, 2nd triggers Rewarded Ad (adCalls=1)
  game.handleButtonAction('tool_peek');
  assert(session.peekTimer > 1.7, 'Peek timer active for 1.8s');
  assert.strictEqual(platform._meta.getAdCalls(), 0, 'First peek is free');
  game.renderFrame();
  for (let k = 0; k < 20; k++) game.update(0.1);
  assert.strictEqual(session.peekTimer, 0, 'Peek ended');

  game.handleButtonAction('tool_peek');
  assert.strictEqual(platform._meta.getAdCalls(), 1, 'Second peek invokes Rewarded Ad');
  for (let k = 0; k < 20; k++) game.update(0.1);

  // 7. Auto-Place: 1st free (locks tile with golden sparkles), 2nd invokes Rewarded Ad
  const lockedBefore = session.locked.filter(Boolean).length;
  game.handleButtonAction('tool_autoplace');
  assert.strictEqual(platform._meta.getAdCalls(), 1, 'First auto-place is free');
  assert.strictEqual(session.locked.filter(Boolean).length, lockedBefore + 1, 'Auto-place locked 1 tile');
  assert(session.sparkles.length > 0, 'Golden sparkles spawned');
  game.renderFrame();

  if (!session.solved) {
    game.handleButtonAction('tool_autoplace');
    assert.strictEqual(platform._meta.getAdCalls(), 2, 'Second auto-place invokes Rewarded Ad');
  }

  // 8. Finish solving the remaining board via performSwap
  while (!session.solved) {
    const move = HueEngine.getAutoPlaceMove(session.puzzle, session.grid, session.locked);
    assert(move, 'Remaining move exists');
    game.performSwap(move.fromSlot, move.toSlot, { recordHistory: true });
  }
  assert.strictEqual(session.solved, true, 'Campaign level solved');
  assert(session.winWaveTimer > 0, 'Victory shimmer wave started');
  game.renderFrame();

  // Advance shimmer wave -> Victory modal opens
  for (let k = 0; k < 12; k++) game.update(0.1);
  assert.strictEqual(game.state.modal, 'victory', 'Victory modal opened after shimmer');
  assert.strictEqual(game.state.stats.campaignLevel, 2, 'Campaign progressed to Lv 2');
  game.renderFrame();

  // Test share CTA
  game.handleButtonAction('share_victory');
  assert.strictEqual(platform._meta.getShareCalls(), 1, 'Share invoked cleanly');

  // 9. Start Daily 6x6 Challenge -> Rules modal should NOT re-open -> Solve -> Streak = 1
  game.handleButtonAction('go_home');
  game.handleButtonAction('start_daily');
  assert.strictEqual(game.state.modal, null, 'Rules modal only auto-opens once');
  const ds = game.state.session;
  assert.strictEqual(ds.puzzle.rows, 6);
  assert.strictEqual(ds.puzzle.cols, 6);

  while (!ds.solved) {
    const move = HueEngine.getAutoPlaceMove(ds.puzzle, ds.grid, ds.locked);
    game.performSwap(move.fromSlot, move.toSlot, { recordHistory: true });
  }
  for (let k = 0; k < 12; k++) game.update(0.1);
  assert.strictEqual(game.state.modal, 'victory');
  assert.strictEqual(game.state.victory.rank.tier, 'monet', 'Optimal solve earns Monet rank');
  assert.strictEqual(game.state.stats.streak, 1, 'Daily streak updated to 1');
  assert(game.state.stats.dailyDone['2026-06-15'], 'Daily record saved');
  game.renderFrame();

  console.log(
    '[PASS] Suite 3: Headless Game Controller + Mock Canvas Renderer smoke test passed (Canvas draw calls: ' +
      platform.ctx._calls.length +
      ', RewardedAd hooks verified: ' +
      platform._meta.getAdCalls() +
      ').'
  );
}

function testBrowserUmdScripts() {
  const fs = require('fs');
  const path = require('path');
  const vm = require('vm');

  const sandbox = {
    Math: Math,
    Date: Date,
    Number: Number,
    String: String,
    Array: Array,
    Object: Object,
    Uint8Array: Uint8Array,
    Set: Set,
    JSON: JSON,
    parseInt: parseInt,
    console: console,
    setTimeout: setTimeout
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const files = ['prng.js', 'hue-engine.js', 'platform.js', 'audio.js', 'renderer.js', 'game.js'];
  for (let i = 0; i < files.length; i++) {
    const code = fs.readFileSync(path.join(__dirname, '../src', files[i]), 'utf8');
    vm.runInContext(code, ctx, { filename: files[i] });
  }

  assert(sandbox.HueSortZen, 'window.HueSortZen namespace attached');
  ['PRNG', 'HueEngine', 'Platform', 'Audio', 'Renderer', 'Game'].forEach(function (k) {
    assert(sandbox.HueSortZen[k], 'HueSortZen.' + k + ' exported in browser UMD mode');
  });

  console.log('[PASS] Suite 4: Browser UMD <script> boot verified for all 6 src/*.js modules.');
}

testOklabAccuracyAndPalettes();
testMinSwapsAcross30Levels();
testHeadlessControllerAndRenderer();
testBrowserUmdScripts();
console.log('ALL VERIFICATION SUITES PASSED!');
