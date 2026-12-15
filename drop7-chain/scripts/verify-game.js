#!/usr/bin/env node
const PRNG = require('../src/prng.js');
const Engine = require('../src/drop7-engine.js');
const Renderer = require('../src/renderer.js');
const Game = require('../src/game.js');
const Audio = require('../src/audio.js');

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ ASSERTION FAILED:', msg);
    process.exit(1);
  }
}

console.log('=== 1. Verifying Horizontal & Vertical Run Elimination (incl. Stones in Run Length) ===');
{
  const eng = Engine.createEngineState({ mode: 'normal', seed: 'test-runs', emptyBoard: true });
  // Place row 6: [stone2 at c=1] [num 3 at c=2] [num 5 at c=3] -> contiguous hRun = 3!
  eng.grid[6][1] = Engine.makeStoneDisc(10, 2, 4);
  eng.grid[6][2] = Engine.makeNumDisc(11, 3);
  eng.grid[6][3] = Engine.makeNumDisc(12, 5);
  // Gap at c=4, isolated disc at c=5 with val 1 -> hRun = 1, vRun = 1 -> matches!
  eng.grid[6][5] = Engine.makeNumDisc(13, 1);

  const runs = Engine.computeRuns(eng.grid);
  assert(runs.hRun[6][1] === 3 && runs.hRun[6][2] === 3 && runs.hRun[6][3] === 3, 'Horizontal run including stone must equal 3');
  assert(runs.hRun[6][5] === 1 && runs.vRun[6][5] === 1, 'Isolated disc must have run 1');

  const matches = Engine.findMatches(eng.grid);
  assert(matches.length === 2, 'Expected 2 matches (num 3 in len-3 run, num 1 in len-1 run), got ' + matches.length);
  const ids = matches.map(function (m) { return m.id; }).sort();
  assert(ids[0] === 11 && ids[1] === 13, 'Wrong discs matched horizontally');

  // Vertical run including stone: col 0 has 4 stacked discs: [2] / [4] / [6] / [stone2]
  const engV = Engine.createEngineState({ mode: 'normal', seed: 'test-vruns', emptyBoard: true });
  engV.grid[6][0] = Engine.makeStoneDisc(20, 2, 5);
  engV.grid[5][0] = Engine.makeNumDisc(21, 6);
  engV.grid[4][0] = Engine.makeNumDisc(22, 4);
  engV.grid[3][0] = Engine.makeNumDisc(23, 2);

  const vRuns = Engine.computeRuns(engV.grid);
  assert(vRuns.vRun[4][0] === 4 && vRuns.vRun[6][0] === 4, 'Vertical run including stone must equal 4');
  const vMatches = Engine.findMatches(engV.grid);
  assert(vMatches.length === 1 && vMatches[0].id === 22 && vMatches[0].matchedV, 'Expected num 4 to match vertical run of 4');
  console.log('✅ Horizontal & vertical run elimination (including stone discs) verified!');
}

console.log('\n=== 2. Verifying Stone Cracking (1 Stage Per Pass) & Multi-Step Gravity Chain Reaction ===');
{
  // Setup a guaranteed 3-step chain reaction:
  // Row 6: c=0 [stone2, hiddenVal=2], c=1 [num 3], c=2 [stone1, hiddenVal=2], c=3 [num 6], c=4 [num 5]
  // Wait: let's engineer an exact deterministic 2+ chain with stone2 -> stone1 -> num AND double-adjacent stone rule!
  const eng = Engine.createEngineState({ mode: 'normal', seed: 'test-chain', emptyBoard: true });

  // Double-adjacent stone test:
  // Row 6: c=1 [num 3], c=2 [stone2 (hidden 7)], c=3 [num 3] -> horizontal run = 3!
  // Both c=1 and c=3 explode in Pass 1 and BOTH are adjacent to stone2 at c=2!
  // Classic Drop7 rule: stone2 at c=2 must crack ONLY ONCE per pass (stone2 -> stone1, NOT straight to num!).
  eng.grid[6][1] = Engine.makeNumDisc(101, 3);
  eng.grid[6][2] = Engine.makeStoneDisc(102, 2, 7);
  eng.grid[6][3] = Engine.makeNumDisc(103, 3);
  const resDouble = Engine.resolveChains(eng);
  assert(resDouble.steps.length === 1, 'Expected 1 pass in double-adjacent stone test');
  assert(eng.grid[6][2] && eng.grid[6][2].state === 'stone1', 'Stone adjacent to TWO exploding discs must crack only 1 stage per pass (stone2 -> stone1)!');
  assert(resDouble.scoreDelta === 2 * Math.round(7 * Math.pow(1, 2.2)), 'Chain 1 score mismatch');

  // Now test multi-step gravity + full two-stage stone2 -> stone1 -> num chain (chain === 3!) + Full Clear:
  // Col 2 stack:
  //   row 4: num 2  (vRun = 3, hRun = 1 -> safe in Pass 1; falls to row 5 -> vRun = 2 -> explodes in Pass 2!)
  //   row 5: num 3  (vRun = 3 -> explodes in Pass 1! Cracks row 6 from stone2 -> stone1!)
  //   row 6: stone2 (hiddenVal = 1) -> Pass 1: stone2->stone1; Pass 2 (row 5 explodes): stone1->num 1; Pass 3: num 1 explodes -> FULL CLEAR!
  const engC = Engine.createEngineState({ mode: 'normal', seed: 'test-chain-3', emptyBoard: true });
  engC.grid[6][2] = Engine.makeStoneDisc(201, 2, 1);
  engC.grid[5][2] = Engine.makeNumDisc(202, 3);
  engC.grid[4][2] = Engine.makeNumDisc(203, 2);

  const resC = Engine.resolveChains(engC);
  assert(resC.maxChain === 3, 'Expected 3-step chain reaction, got ' + resC.maxChain);
  assert(resC.steps[0].chain === 1 && resC.steps[0].cracked.length === 1 && resC.steps[0].cracked[0].from === 'stone2' && resC.steps[0].cracked[0].to === 'stone1', 'Step 1 should crack stone2 -> stone1');
  assert(resC.steps[0].falls.length === 1 && resC.steps[0].falls[0].fromRow === 4 && resC.steps[0].falls[0].toRow === 5, 'Step 1 gravity fall mismatch');
  assert(resC.steps[1].chain === 2 && resC.steps[1].exploded[0].val === 2 && resC.steps[1].cracked.length === 1 && resC.steps[1].cracked[0].from === 'stone1' && resC.steps[1].cracked[0].to === 'num' && resC.steps[1].cracked[0].val === 1, 'Step 2 should explode num 2 and reveal num 1');
  assert(resC.steps[2].chain === 3 && resC.steps[2].exploded[0].val === 1, 'Step 3 should explode revealed num 1');
  assert(resC.fullClear && resC.fullClear.bonus === 70000, 'Expected +70,000 Full Clear bonus');
  assert(Engine.countDiscs(engC.grid) === 0, 'Board should be completely empty after full clear');

  const expectedScore =
    Math.round(7 * Math.pow(1, 2.2)) +
    Math.round(7 * Math.pow(2, 2.2)) +
    Math.round(7 * Math.pow(3, 2.2)) +
    70000;
  assert(engC.score === expectedScore, 'Expected score ' + expectedScore + ', got ' + engC.score);
  console.log('✅ Stone cracking (1 stage/pass + reveal), 3-step gravity chain (score=' + engC.score + '), & Full Clear (+70,000) verified!');
}

console.log('\n=== 3. Verifying Rising Row Timer, Level Up, Overflow Game Over, Revive & Daily Seed ===');
{
  // Normal ramp: 25 -> 24 -> ... -> 5 min; Hardcore: always 5
  assert(Engine.getDropsPerLevel('normal', 1) === 25, 'Normal Lv1 should be 25');
  assert(Engine.getDropsPerLevel('normal', 6) === 20, 'Normal Lv6 should be 20');
  assert(Engine.getDropsPerLevel('normal', 11) === 15, 'Normal Lv11 should be 15');
  assert(Engine.getDropsPerLevel('normal', 16) === 10, 'Normal Lv16 should be 10');
  assert(Engine.getDropsPerLevel('normal', 21) === 5, 'Normal Lv21 should be 5');
  assert(Engine.getDropsPerLevel('normal', 35) === 5, 'Normal min should stay 5');
  assert(Engine.getDropsPerLevel('hardcore', 1) === 5 && Engine.getDropsPerLevel('hardcore', 10) === 5, 'Hardcore should always be 5');

  // Rising row insertion + rising chain trigger!
  const engR = Engine.createEngineState({ mode: 'hardcore', seed: 'test-rise', emptyBoard: true });
  engR.dropsLeft = 1;
  engR.grid[6][0] = Engine.makeNumDisc(301, 2); // Currently at row 6; when stone row rises underneath -> vRun becomes 2 -> matches!
  engR.currentDisc = Engine.makeNumDisc(302, 7); // Drop 7 into col 6 (won't match alone)
  const turn = Engine.dropColumn(engR, 6);
  assert(turn.ok && turn.riseEvent && !turn.riseEvent.overflow, 'Expected non-overflow rise event');
  assert(turn.riseEvent.level === 2 && turn.riseEvent.bonus === 7000, 'Expected Level 2 + 7000 bonus');
  assert(engR.dropsLeft === 5, 'Hardcore dropsLeft should reset to 5');
  // Bottom row (row 6) should have 7 stone2 (except col 0's stone2 cracked to stone1 because num 2 above it exploded!)
  assert(turn.riseChainSteps.length >= 1, 'Rising row should trigger vertical match on num 2 in col 0!');
  assert(engR.grid[6][0] && engR.grid[6][0].state === 'stone1', 'Stone under exploding num 2 after rise should crack to stone1');

  // Overflow detection when row 0 is occupied
  const engO = Engine.createEngineState({ mode: 'hardcore', seed: 'test-overflow', emptyBoard: true });
  for (let r = 0; r < 7; r++) {
    engO.grid[r][3] = Engine.makeStoneDisc(400 + r, 2, 5);
  }
  engO.dropsLeft = 1;
  engO.currentDisc = Engine.makeNumDisc(450, 7);
  const turnO = Engine.dropColumn(engO, 0);
  assert(turnO.ok && turnO.riseEvent && turnO.riseEvent.overflow, 'Expected rise overflow!');
  assert(engO.gameOver === true && engO.gameOverReason === 'rise_overflow', 'Expected gameOver rise_overflow');
  assert(turnO.riseEvent.overflowCols.indexOf(3) >= 0, 'Expected col 3 in overflowCols');

  // Revive blasts top 2 rows and restores playability!
  const rev = Engine.reviveClearTopTwoRows(engO);
  assert(rev.ok && engO.gameOver === false, 'Revive should clear gameOver state');
  assert(engO.grid[0][3] === null && engO.grid[1][3] === null, 'Top 2 rows in col 3 must be cleared');
  assert(engO.grid[2][3] !== null, 'Row 2 in col 3 must remain intact');

  // Daily Seed determinism check
  const d1 = Engine.createEngineState({ mode: 'daily', dateKey: '2026-12-13' });
  const d2 = Engine.createEngineState({ mode: 'daily', dateKey: '2026-12-13' });
  assert(JSON.stringify(d1.grid) === JSON.stringify(d2.grid), 'Daily seed must produce identical initial boards');
  assert(d1.currentDisc.val === d2.currentDisc.val && d1.nextDisc.val === d2.nextDisc.val, 'Daily seed must produce identical disc queues');
  assert(Engine.findMatches(d1.grid).length === 0, 'Initial board must be 100% stable with 0 immediate matches');

  console.log('✅ Rising row timer, rising-triggered chain, overflow Game Over, Revive, & Daily Seed determinism verified!');
}

console.log('\n=== 4. Verifying Headless Game Controller + Mock Canvas Renderer Smoke Test ===');
{
  function createMockCtx() {
    const noop = function () {};
    return {
      save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
      beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arcTo: noop, arc: noop,
      fill: noop, stroke: noop, clip: noop, fillRect: noop, strokeRect: noop, fillText: noop,
      strokeText: noop, setLineDash: noop,
      createLinearGradient: function () { return { addColorStop: noop }; },
      createRadialGradient: function () { return { addColorStop: noop }; },
      setTransform: noop
    };
  }

  const mockStore = {};
  let handlers = null;
  let loopCb = null;
  let shareCount = 0;

  const mockPlatform = {
    DESIGN_W: 390, DESIGN_H: 844, isWX: false, ctx: createMockCtx(),
    getSafeTop: function () { return 48; },
    bindInput: function (h) { handlers = h; },
    beginFrame: function () {}, endFrame: function () {},
    vibrate: function () {},
    getStorage: function (k, fb) { return k in mockStore ? mockStore[k] : fb; },
    setStorage: function (k, v) { mockStore[k] = v; },
    shareResult: function () { shareCount++; return 'copied'; },
    showRewardedAd: function (onReward) { onReward && onReward(); },
    onLoop: function (cb) { loopCb = cb; }
  };

  let players = 0;
  const lifecycle = {};
  const music = {
    paused: true, starts: 0,
    play() { this.paused = false; this.starts++; },
    pause() { this.paused = true; }
  };
  global.wx = {
    createInnerAudioContext() { players++; return music; },
    onHide(fn) { lifecycle.hide = fn; },
    onShow(fn) { lifecycle.show = fn; },
    onAudioInterruptionBegin(fn) { lifecycle.interrupt = fn; },
    onAudioInterruptionEnd(fn) { lifecycle.resume = fn; }
  };

  const g = Game.createGame({
    platform: mockPlatform,
    audio: Audio.createAudio(mockPlatform),
    prng: PRNG,
    engine: Engine,
    renderer: Renderer
  });

  g.start();
  loopCb(0.016);
  assert(g.state.screen === 'home', 'Should start on home screen');
  assert(g.state.hitAreas.some(function (h) { return h.id === 'start_normal'; }), 'Missing start_normal button');
  assert(g.state.hitAreas.some(function (h) { return h.id === 'start_hardcore'; }), 'Missing start_hardcore button');
  assert(g.state.hitAreas.some(function (h) { return h.id === 'start_daily'; }), 'Missing start_daily button');
  assert(players === 0, 'Wait for a gesture before starting music');
  tapControl('toggle_music');
  assert(players === 0 && !g.state.musicEnabled, 'Turning off music should not briefly start it');
  tapControl('toggle_music');
  assert(music.loop && music.src === 'assets/orbit.mp3' && !music.paused, 'Missing background track');
  tapControl('toggle_sound');
  assert(!g.state.soundEnabled && !music.paused, 'Effects and music must be independent');
  tapControl('toggle_sound');
  assert(music.starts === 1, 'Button taps must not restart the music');
  lifecycle.interrupt();
  lifecycle.hide();
  lifecycle.resume();
  assert(music.paused, 'Do not resume in the background');
  lifecycle.show();
  assert(!music.paused, 'Music should resume when visible');

  // Tap Hardcore mode button -> auto-opens animated tutorial on first play!
  const hcBtn = g.state.hitAreas.find(function (h) { return h.id === 'start_hardcore'; });
  handlers.onTap(hcBtn.x + 12, hcBtn.y + 12);
  loopCb(0.016);
  assert(g.state.screen === 'play' && g.state.modal === 'rules', 'First play should auto-open rules modal');
  function tapControl(id) {
    const hit = g.state.hitAreas.find(h => h.id === id);
    assert(hit, 'Missing control ' + id);
    handlers.onTap(hit.x + hit.w / 2, hit.y + hit.h / 2);
    loopCb(0.016);
  }
  tapControl('pause_rules');
  const demoTime = g.state.demoTime;
  loopCb(2);
  assert(g.state.demoPaused && g.state.demoTime === demoTime, 'Paused tutorial should freeze');
  tapControl('replay_rules');
  assert(!g.state.demoPaused && g.state.demoTime < 0.05, 'Replay should restart tutorial');
  const beforeDemo = JSON.stringify(g.state.play.engine);
  for (let i = 0; i < 10; i++) loopCb(1);
  assert(JSON.stringify(g.state.play.engine) === beforeDemo, 'Demo should leave the round unchanged');

  // Dismiss rules modal via CTA hitArea
  const closeRulesBtn = g.state.hitAreas.find(function (h) { return h.id === 'modal_close_rules'; });
  assert(closeRulesBtn, 'Missing modal_close_rules CTA');
  handlers.onTap(closeRulesBtn.x + 12, closeRulesBtn.y + 12);
  loopCb(0.016);
  assert(g.state.modal === null && g.state.stats.seenRules === true, 'Rules modal did not close cleanly');
  tapControl('toggle_music');
  lifecycle.hide();
  lifecycle.show();
  assert(music.paused && g.state.soundEnabled, 'Disabled music must stay off on show');

  // Drop 1 disc into column 3 via tap on board!
  const layout = g.state.play.layout;
  const col3Center = Renderer.cellCenter(layout, 2, 3);
  const movesBefore = g.state.play.engine.moves;
  handlers.onTap(col3Center.x, col3Center.y);
  for (let i = 0; i < 80; i++) loopCb(0.03);
  assert(g.state.play.engine.moves === movesBefore + 1, 'Tapping column 3 should drop disc');
  assert(!g.isBusy(), 'Animations should finish cleanly');

  // Exercise Undo tool via toolbar hitArea
  const undoBtn = g.state.hitAreas.find(function (h) { return h.id === 'tool_undo'; });
  assert(undoBtn, 'Missing tool_undo button');
  handlers.onTap(undoBtn.x + 10, undoBtn.y + 10);
  loopCb(0.016);
  assert(g.state.play.engine.moves === movesBefore, 'Undo should restore previous move count');

  // Exercise Bomb tool via toolbar hitArea
  const bombBtn = g.state.hitAreas.find(function (h) { return h.id === 'tool_bomb'; });
  assert(bombBtn, 'Missing tool_bomb button');
  handlers.onTap(bombBtn.x + 10, bombBtn.y + 10);
  loopCb(0.016);
  assert(g.state.play.bombMode === true, 'Bomb mode did not activate');

  // Find an occupied disc and bomb it!
  let targetR = -1;
  let targetC = -1;
  for (let r = 0; r < 7 && targetR < 0; r++) {
    for (let c = 0; c < 7; c++) {
      if (g.state.play.engine.grid[r][c]) {
        targetR = r;
        targetC = c;
        break;
      }
    }
  }
  assert(targetR >= 0, 'Expected at least 1 disc on board to bomb');
  const discCountBefore = Engine.countDiscs(g.state.play.engine.grid);
  const bombPt = Renderer.cellCenter(layout, targetR, targetC);
  handlers.onTap(bombPt.x, bombPt.y);
  for (let i = 0; i < 80; i++) loopCb(0.03);
  assert(g.state.play.bombMode === false, 'Bomb mode should deactivate after bombing');
  assert(Engine.countDiscs(g.state.play.engine.grid) < discCountBefore, 'Bomb should reduce disc count');

  // Trigger overflow Game Over -> verify Game Over modal -> Revive!
  for (let r = 0; r < 7; r++) {
    g.state.play.engine.grid[r][0] = Engine.makeStoneDisc(900 + r, 2, 6);
  }
  g.state.play.engine.dropsLeft = 1;
  g.performDrop(6);
  for (let i = 0; i < 80; i++) loopCb(0.03);
  assert(g.state.modal === 'gameover', 'Overflow should trigger gameover modal');

  // Share from gameover modal
  const shareBtn = g.state.hitAreas.find(function (h) { return h.id === 'modal_share'; });
  assert(shareBtn, 'Missing modal_share button');
  handlers.onTap(shareBtn.x + 10, shareBtn.y + 10);
  assert(shareCount === 1, 'Share button should invoke platform.shareResult');

  // Revive from gameover modal
  const reviveBtn = g.state.hitAreas.find(function (h) { return h.id === 'modal_revive'; });
  assert(reviveBtn, 'Missing modal_revive button');
  handlers.onTap(reviveBtn.x + 10, reviveBtn.y + 10);
  for (let i = 0; i < 80; i++) loopCb(0.03);
  assert(g.state.modal === null && g.state.play.engine.gameOver === false, 'Revive should close modal and resume play');
  assert(g.state.play.engine.grid[0][0] === null && g.state.play.engine.grid[1][0] === null, 'Revive should clear top 2 rows');

  // Start Daily Challenge and verify clean render
  g.startMode('daily');
  loopCb(0.016);
  assert(g.state.screen === 'play' && g.state.play.engine.mode === 'daily', 'Daily mode failed to start');
  assert(g.state.modal === null, 'Rules modal should NOT re-open after seenRules is true');
  assert(players === 1 && music.paused, 'New rounds must respect the same music player');
  delete global.wx;
  assert(!Audio.createAudio(mockPlatform).isMusicEnabled(), 'Music preference must persist');

  console.log('✅ End-to-end headless Game Controller + Mock Canvas Renderer smoke test passed!');
}

console.log('\n=== 5. Fuzz-Testing 250 Moves Across Normal / Hardcore / Daily Modes (Board Invariants) ===');
{
  const modes = ['normal', 'hardcore', 'daily'];
  let totalDrops = 0;
  let totalRises = 0;
  let maxObservedChain = 0;

  for (let mIdx = 0; mIdx < modes.length; mIdx++) {
    const mode = modes[mIdx];
    const eng = Engine.createEngineState({ mode: mode, seed: 'fuzz-' + mode + '-2026', dateKey: '2026-12-13' });
    const moveRng = PRNG.createRng('fuzz-moves-' + mode);

    for (let step = 0; step < 90; step++) {
      if (eng.gameOver) {
        if (eng.revivesUsed < 1) {
          Engine.reviveClearTopTwoRows(eng);
          assert(!eng.gameOver, 'Revive must clear gameOver');
        } else {
          break;
        }
      }

      // Periodically test snapshot + restore exactness
      const preSnap = Engine.snapshotState(eng);
      const validCols = [];
      for (let c = 0; c < 7; c++) {
        if (eng.grid[0][c] === null) validCols.push(c);
      }
      assert(validCols.length > 0, 'Non-gameOver state must have at least 1 valid column');
      const col = validCols[Math.floor(moveRng() * validCols.length)];
      const res = Engine.dropColumn(eng, col);
      assert(res.ok, 'Drop into valid column must succeed');
      totalDrops++;
      if (res.riseEvent && !res.riseEvent.overflow) totalRises++;
      if (res.maxChainInTurn > maxObservedChain) maxObservedChain = res.maxChainInTurn;

      // Verify gravity invariant & disc integrity
      for (let c = 0; c < 7; c++) {
        let seenDisc = false;
        for (let r = 0; r < 7; r++) {
          const d = eng.grid[r][c];
          if (d) {
            seenDisc = true;
            if (d.state === 'num') {
              assert(d.val >= 1 && d.val <= 7, 'Numbered disc out of 1..7 range');
            } else {
              assert(d.state === 'stone2' || d.state === 'stone1', 'Invalid stone state: ' + d.state);
            }
          } else {
            assert(!seenDisc, 'Gravity violation: gap below disc at col ' + c + ' row ' + r);
          }
        }
      }

      if (!eng.gameOver) {
        assert(Engine.findMatches(eng.grid).length === 0, 'Board must have 0 unresolved matches after turn');
        assert(eng.dropsLeft >= 1 && eng.dropsLeft <= eng.dropsMax, 'dropsLeft out of range');
      }

      // Verify Undo determinism every 15th move
      if (step % 15 === 7) {
        const afterGridJson = JSON.stringify(eng.grid);
        const afterScore = eng.score;
        Engine.restoreState(eng, preSnap);
        const replay = Engine.dropColumn(eng, col);
        assert(replay.ok, 'Replay after undo failed');
        assert(JSON.stringify(eng.grid) === afterGridJson && eng.score === afterScore, 'Undo + replay must be 100% deterministic!');
      }
    }
  }
  console.log(
    '✅ Fuzz invariants passed! (' +
      totalDrops +
      ' drops, ' +
      totalRises +
      ' rising rows, max observed natural chain=×' +
      maxObservedChain +
      ')'
  );
}

console.log('\n=== 6. Web music startup and recovery ===');
{
  const listeners = {};
  let pending = null;
  let blocked = true;
  const track = {
    paused: true, currentTime: 0,
    play() {
      if (blocked) return { catch: reject => reject({ name: 'NotAllowedError' }) };
      this.paused = false;
      this.onplaying();
    },
    pause() { this.paused = true; this.onpause(); }
  };
  const browser = {
    Audio: function () { return track; },
    addEventListener(name, handler) { listeners[name] = handler; }
  };
  const sandbox = {
    window: browser, document: browser,
    setTimeout(fn) { pending = fn; return 1; },
    clearTimeout() { pending = null; }
  };
  const source = require('fs').readFileSync(require.resolve('../src/audio.js'), 'utf8');
  require('vm').runInNewContext(source, sandbox);
  const audio = sandbox.Drop7Chain.Audio.createAudio();
  assert(audio.needsMusicGesture() && track.loop, 'Try to play on the home screen and surface a blocked start');
  blocked = false;
  listeners.pointerup();
  assert(!track.paused && !audio.needsMusicGesture(), 'First gesture should start playback');
  track.pause();
  assert(pending, 'Unexpected pause should schedule recovery without game input');
  pending();
  assert(!track.paused, 'Playback should recover');
  browser.hidden = true;
  listeners.visibilitychange();
  assert(track.paused && !pending, 'Do not restart in a hidden tab');
  browser.hidden = false;
  listeners.visibilitychange();
  assert(!track.paused, 'Restore playback on return');
  track.pause();
  audio.toggleMusic();
  listeners.pointerup();
  assert(track.paused && !pending, 'Turning music off must cancel pending recovery');
}

console.log('\n🎉 ALL 要爆啦 ENGINE, CHAIN-REACTION, AUDIO & RENDERER VERIFICATIONS PASSED!');
