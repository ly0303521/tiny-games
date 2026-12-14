(function (root) {
  const STORAGE_KEY = 'daily_logic_stats_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const Queens = deps.queens;
    const Zip = deps.zip;
    const Tango = deps.tango;
    const Renderer = deps.renderer;

    const todayKey = PRNG.getDateKey();
    const dayNumber = PRNG.getDayNumber(todayKey);

    const savedStats = platform.getStorage(STORAGE_KEY, null) || {
      streak: 0,
      bestStreak: 0,
      lastDailyDate: '',
      totalSolved: 0,
      perfectCount: 0,
      queensLevel: 1,
      zipLevel: 1,
      tangoLevel: 1,
      dailyDone: {},
      seenRules: {}
    };

    const state = {
      screen: 'home', // 'home' | 'queens' | 'zip' | 'tango'
      modal: null, // null | 'rules' | 'victory'
      todayKey: todayKey,
      dayNumber: dayNumber,
      soundEnabled: audio.isEnabled(),
      stats: savedStats,
      time: 0,
      demoTime: 0,
      demoMode: null,
      demoPaused: false,
      shakeTimer: 0,
      toastMsg: '',
      toastTimer: 0,
      boardRect: null,
      hitAreas: [],
      confetti: [],
      victory: null,

      // Queens session state
      queens: null,
      // Zip session state
      zip: null,
      // Tango session state
      tango: null,

      // Pointer drag state
      drag: {
        active: false,
        mode: null, // 'queens_mark' | 'zip_draw'
        startCell: null,
        moved: false,
        paintVal: 1
      }
    };

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg) {
      state.toastMsg = msg;
      state.toastTimer = 2.2;
    }

    function spawnConfetti() {
      const colors = ['#6D4AFF', '#F59E0B', '#06B6D4', '#16A34A', '#EC4899', '#2563EB'];
      state.confetti = [];
      for (let i = 0; i < 65; i++) {
        state.confetti.push({
          x: 195 + (Math.random() - 0.5) * 140,
          y: 120 + Math.random() * 80,
          vx: (Math.random() - 0.5) * 260,
          vy: -140 - Math.random() * 220,
          w: 6 + Math.random() * 6,
          h: 4 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          color: colors[i % colors.length]
        });
      }
    }

    function computePercentile(elapsedSec, hintsUsed, size) {
      const par = size <= 5 ? 25 : size === 6 ? 45 : 75;
      const penalty = hintsUsed * 18;
      const ratio = (elapsedSec + penalty) / par;
      const pct = Math.round(99 - Math.min(62, Math.max(1, ratio * 22)));
      return Math.max(42, Math.min(99, pct));
    }

    function updateDailyStreak() {
      const s = state.stats;
      if (s.lastDailyDate === state.todayKey) return;
      const prev = PRNG.getPrevDateKey(state.todayKey);
      if (s.lastDailyDate === prev) {
        s.streak = (s.streak || 0) + 1;
      } else {
        s.streak = 1;
      }
      s.lastDailyDate = state.todayKey;
      if (s.streak > (s.bestStreak || 0)) s.bestStreak = s.streak;
    }

    // === QUEENS LIFECYCLE ===
    function startQueens(isDaily, levelOverride) {
      const lvl = levelOverride || state.stats.queensLevel || 1;
      const size = isDaily ? 7 : lvl === 1 ? 5 : lvl <= 3 ? 6 : lvl <= 6 ? 7 : 8;
      const seed = isDaily ? 'daily-' + state.todayKey : 'practice-q-' + lvl;
      const puzzle = Queens.generatePuzzle({ size: size, seed: seed });

      const board = [];
      for (let r = 0; r < size; r++) board.push(new Array(size).fill(0));

      state.queens = {
        isDaily: isDaily,
        practiceLevel: lvl,
        puzzle: puzzle,
        board: board,
        history: [],
        autoX: true,
        elapsed: 0,
        hintsUsed: 0,
        solved: false,
        cellAnims: {},
        hintCell: null,
        hintMsg: '',
        hintTimer: 0,
        evalResult: Queens.evaluateBoard(puzzle, board)
      };

      state.screen = 'queens';
      state.victory = null;
      state.stats.seenRules = state.stats.seenRules || {};
      if (!state.stats.seenRules.queens) {
        state.stats.seenRules.queens = true;
        persistStats();
        openDemo(state.screen);
      } else {
        state.modal = null;
      }
    }

    function cloneBoard(board) {
      return board.map(function (row) { return row.slice(); });
    }

    function applyQueensCell(r, c, newVal, recordHistory) {
      const q = state.queens;
      if (!q || q.solved) return;
      if (q.board[r][c] === newVal) return;

      if (recordHistory) {
        q.history.push(cloneBoard(q.board));
        if (q.history.length > 60) q.history.shift();
      }

      q.board[r][c] = newVal;
      q.cellAnims[r + ',' + c] = 1.0;

      if (newVal === 2 && q.autoX) {
        const autoCells = Queens.getAutoMarkCells(q.puzzle, r, c);
        for (let i = 0; i < autoCells.length; i++) {
          const ar = autoCells[i][0];
          const ac = autoCells[i][1];
          if (q.board[ar][ac] === 0) {
            q.board[ar][ac] = 1;
          }
        }
      }

      q.evalResult = Queens.evaluateBoard(q.puzzle, q.board);

      if (q.evalResult.conflicts.size > 0 && newVal === 2) {
        state.shakeTimer = 0.28;
        audio.playConflict();
        platform.vibrate('medium');
      } else if (newVal === 2) {
        audio.playPlaceCrown();
        platform.vibrate('light');
      } else if (newVal === 1) {
        audio.playMarkX();
      } else {
        audio.playClear();
      }

      if (q.evalResult.solved) {
        onQueensWin();
      }
    }

    function onQueensWin() {
      const q = state.queens;
      q.solved = true;
      audio.playWin();
      platform.vibrate('heavy');
      spawnConfetti();

      const s = state.stats;
      s.totalSolved = (s.totalSolved || 0) + 1;
      if (q.hintsUsed === 0) s.perfectCount = (s.perfectCount || 0) + 1;

      if (q.isDaily) {
        s.dailyDone = s.dailyDone || {};
        const key = state.todayKey + ':queens';
        const prev = s.dailyDone[key];
        if (!prev || q.elapsed < prev.time) {
          s.dailyDone[key] = { time: Math.round(q.elapsed), hints: q.hintsUsed };
        }
        updateDailyStreak();
      } else {
        s.queensLevel = Math.max(s.queensLevel || 1, q.practiceLevel + 1);
      }
      persistStats();

      const label = q.isDaily ? '第 ' + state.dayNumber + ' 期' : '第 ' + q.practiceLevel + ' 关';
      state.victory = {
        mode: 'queens',
        isDaily: q.isDaily,
        badge: q.isDaily ? '👑 今日皇冠通关' : '👑 皇冠第 ' + q.practiceLevel + ' 关通关',
        title: q.hintsUsed === 0 ? '逻辑大师 · 零失误！' : '漂亮！成功拿下',
        elapsed: q.elapsed,
        hintsUsed: q.hintsUsed,
        percentile: computePercentile(q.elapsed, q.hintsUsed, q.puzzle.size),
        shareText: Queens.buildShareText(q.puzzle, q.elapsed, q.hintsUsed, label),
        nextLabel: q.isDaily ? '去挑战今日 Zip ⚡' : '下一关 →'
      };
      state.modal = 'victory';
    }

    function useQueensHint() {
      const q = state.queens;
      if (!q || q.solved) return;
      const runHint = function () {
        const h = Queens.getHint(q.puzzle, q.board);
        if (!h) return;
        q.hintsUsed++;
        q.hintCell = { r: h.r, c: h.c };
        q.hintMsg = h.message;
        q.hintTimer = 4.5;
        audio.playHint();
        platform.vibrate('light');
        if (h.action === 'remove_crown') {
          applyQueensCell(h.r, h.c, 0, true);
        } else if (h.action === 'place_crown') {
          applyQueensCell(h.r, h.c, 2, true);
        }
      };

      if (q.hintsUsed < 2) {
        runHint();
      } else {
        platform.showRewardedAd(runHint, function (msg) {
          showToast(msg || '未完成观看，暂未解锁提示');
        });
      }
    }

    // === ZIP LIFECYCLE ===
    function startZip(isDaily, levelOverride) {
      const lvl = levelOverride || state.stats.zipLevel || 1;
      const size = isDaily ? 6 : lvl <= 2 ? 5 : lvl <= 5 ? 6 : 7;
      const seed = isDaily ? 'daily-' + state.todayKey : 'practice-z-' + lvl;
      const puzzle = Zip.generatePuzzle({ size: size, seed: seed });

      state.zip = {
        isDaily: isDaily,
        practiceLevel: lvl,
        puzzle: puzzle,
        wallSet: new Set(puzzle.walls),
        path: [puzzle.checkpoints[0]],
        nextCpIdx: 1,
        elapsed: 0,
        hintsUsed: 0,
        solved: false,
        warnMsg: '',
        warnTimer: 0,
        highlightEmptyTimer: 0,
        hintMsg: '',
        hintTimer: 0
      };

      state.screen = 'zip';
      state.victory = null;
      state.stats.seenRules = state.stats.seenRules || {};
      if (!state.stats.seenRules.zip) {
        state.stats.seenRules.zip = true;
        persistStats();
        openDemo(state.screen);
      } else {
        state.modal = null;
      }
    }

    function syncZipProgress() {
      const z = state.zip;
      z.nextCpIdx = Zip.getNextCheckpointIndex(z.puzzle, z.path);
      if (Zip.isSolved(z.puzzle, z.path)) {
        onZipWin();
      }
    }

    function tryZipEnterCell(cell) {
      const z = state.zip;
      if (!z || z.solved) return;

      // Backtrack if entering previous cell
      if (z.path.length >= 2 && z.path[z.path.length - 2] === cell) {
        z.path.pop();
        z.nextCpIdx = Zip.getNextCheckpointIndex(z.puzzle, z.path);
        audio.playZipBack();
        return;
      }

      // Already on head
      if (z.path[z.path.length - 1] === cell) return;

      const check = Zip.canExtendPath(z.puzzle, z.wallSet, z.path, cell);
      if (check.ok) {
        const prevCp = z.nextCpIdx;
        z.path.push(cell);
        z.nextCpIdx = Zip.getNextCheckpointIndex(z.puzzle, z.path);

        if (check.earlyFinish) {
          z.warnMsg = check.reason;
          z.warnTimer = 4.5;
          z.highlightEmptyTimer = 4.5;
          state.shakeTimer = 0.22;
          audio.playConflict();
          platform.vibrate('medium');
          return;
        }

        z.warnTimer = 0;
        z.highlightEmptyTimer = 0;

        if (z.nextCpIdx > prevCp) {
          audio.playZipCheckpoint();
          platform.vibrate('light');
        } else {
          audio.playZipStep(z.path.length - 1);
        }
        syncZipProgress();
      } else if (check.reason) {
        z.warnMsg = check.reason;
        z.warnTimer = 3.0;
        if (check.earlyFinish) z.highlightEmptyTimer = 3.5;
        state.shakeTimer = 0.2;
        audio.playConflict();
        platform.vibrate('medium');
      }
    }

    function onZipWin() {
      const z = state.zip;
      z.solved = true;
      audio.playWin();
      platform.vibrate('heavy');
      spawnConfetti();

      const s = state.stats;
      s.totalSolved = (s.totalSolved || 0) + 1;
      if (z.hintsUsed === 0) s.perfectCount = (s.perfectCount || 0) + 1;

      if (z.isDaily) {
        s.dailyDone = s.dailyDone || {};
        const key = state.todayKey + ':zip';
        const prev = s.dailyDone[key];
        if (!prev || z.elapsed < prev.time) {
          s.dailyDone[key] = { time: Math.round(z.elapsed), hints: z.hintsUsed };
        }
        updateDailyStreak();
      } else {
        s.zipLevel = Math.max(s.zipLevel || 1, z.practiceLevel + 1);
      }
      persistStats();

      const label = z.isDaily ? '第 ' + state.dayNumber + ' 期' : '第 ' + z.practiceLevel + ' 关';
      state.victory = {
        mode: 'zip',
        isDaily: z.isDaily,
        badge: z.isDaily ? '⚡ 今日连线通关' : '⚡ 连线第 ' + z.practiceLevel + ' 关通关',
        title: z.hintsUsed === 0 ? '丝滑一笔画！' : '成功贯通全场！',
        elapsed: z.elapsed,
        hintsUsed: z.hintsUsed,
        percentile: computePercentile(z.elapsed, z.hintsUsed, z.puzzle.size),
        shareText: Zip.buildShareText(z.puzzle, z.elapsed, z.hintsUsed, label),
        nextLabel: z.isDaily ? '去挑战今日日月 ☀️' : '下一关 →'
      };
      state.modal = 'victory';
    }

    function useZipHint() {
      const z = state.zip;
      if (!z || z.solved) return;
      const runHint = function () {
        const h = Zip.getHintPath(z.puzzle, z.path);
        z.hintsUsed++;
        z.path = h.newPath;
        z.hintMsg = h.message;
        z.hintTimer = 3.8;
        audio.playHint();
        platform.vibrate('light');
        syncZipProgress();
      };

      if (z.hintsUsed < 2) {
        runHint();
      } else {
        platform.showRewardedAd(runHint, function (msg) {
          showToast(msg || '未完成观看，暂未解锁提示');
        });
      }
    }

    // === TANGO LIFECYCLE ===
    function startTango(isDaily, levelOverride) {
      const lvl = levelOverride || state.stats.tangoLevel || 1;
      const size = isDaily ? 6 : lvl === 1 ? 4 : lvl <= 5 ? 6 : 8;
      const seed = isDaily ? 'daily-' + state.todayKey : 'practice-t-' + lvl;
      const puzzle = Tango.generatePuzzle({ size: size, seed: seed });

      const board = puzzle.givens.map(function (row) { return row.slice(); });
      state.tango = {
        isDaily: isDaily,
        practiceLevel: lvl,
        puzzle: puzzle,
        board: board,
        history: [],
        elapsed: 0,
        hintsUsed: 0,
        solved: false,
        cellAnims: {},
        hintCell: null,
        hintMsg: '',
        hintTimer: 0,
        evalResult: Tango.evaluateBoard(puzzle, board)
      };

      state.screen = 'tango';
      state.victory = null;
      state.stats.seenRules = state.stats.seenRules || {};
      if (!state.stats.seenRules.tango) {
        state.stats.seenRules.tango = true;
        persistStats();
        openDemo(state.screen);
      } else {
        state.modal = null;
      }
    }

    function applyTangoCell(r, c, newVal, recordHistory) {
      const t = state.tango;
      if (!t || t.solved) return;
      if (t.puzzle.givens[r][c] !== 0) {
        showToast('这是题目固定的起始格，不能修改哦');
        return;
      }
      if (t.board[r][c] === newVal) return;

      if (recordHistory) {
        t.history.push(cloneBoard(t.board));
        if (t.history.length > 60) t.history.shift();
      }

      t.board[r][c] = newVal;
      t.cellAnims[r + ',' + c] = 1.0;
      t.evalResult = Tango.evaluateBoard(t.puzzle, t.board);

      if (t.evalResult.conflicts.size > 0 && newVal !== 0) {
        state.shakeTimer = 0.24;
        audio.playConflict();
        platform.vibrate('medium');
      } else if (newVal === 1) {
        audio.playPlaceCrown();
        platform.vibrate('light');
      } else if (newVal === 2) {
        audio.playTap();
        platform.vibrate('light');
      } else {
        audio.playClear();
      }

      if (t.evalResult.solved) {
        onTangoWin();
      }
    }

    function onTangoWin() {
      const t = state.tango;
      t.solved = true;
      audio.playWin();
      platform.vibrate('heavy');
      spawnConfetti();

      const s = state.stats;
      s.totalSolved = (s.totalSolved || 0) + 1;
      if (t.hintsUsed === 0) s.perfectCount = (s.perfectCount || 0) + 1;

      if (t.isDaily) {
        s.dailyDone = s.dailyDone || {};
        const key = state.todayKey + ':tango';
        const prev = s.dailyDone[key];
        if (!prev || t.elapsed < prev.time) {
          s.dailyDone[key] = { time: Math.round(t.elapsed), hints: t.hintsUsed };
        }
        updateDailyStreak();
      } else {
        s.tangoLevel = Math.max(s.tangoLevel || 1, t.practiceLevel + 1);
      }
      persistStats();

      const label = t.isDaily ? '第 ' + state.dayNumber + ' 期' : '第 ' + t.practiceLevel + ' 关';
      state.victory = {
        mode: 'tango',
        isDaily: t.isDaily,
        badge: t.isDaily ? '☀️ 今日日月通关' : '☀️ 日月第 ' + t.practiceLevel + ' 关通关',
        title: t.hintsUsed === 0 ? '日月同辉 · 零失误！' : '完美达成平衡！',
        elapsed: t.elapsed,
        hintsUsed: t.hintsUsed,
        percentile: computePercentile(t.elapsed, t.hintsUsed, t.puzzle.size),
        shareText: Tango.buildShareText(t.puzzle, t.elapsed, t.hintsUsed, label),
        nextLabel: t.isDaily ? '去挑战今日皇冠 👑' : '下一关 →'
      };
      state.modal = 'victory';
    }

    function useTangoHint() {
      const t = state.tango;
      if (!t || t.solved) return;
      const runHint = function () {
        const h = Tango.getHint(t.puzzle, t.board);
        if (!h) return;
        t.hintsUsed++;
        t.hintCell = { r: h.r, c: h.c };
        t.hintMsg = h.message;
        t.hintTimer = 4.2;
        audio.playHint();
        platform.vibrate('light');
        applyTangoCell(h.r, h.c, h.val, true);
      };

      if (t.hintsUsed < 2) {
        runHint();
      } else {
        platform.showRewardedAd(runHint, function (msg) {
          showToast(msg || '未完成观看，暂未解锁提示');
        });
      }
    }

    // === INPUT HANDLING ===
    function hitTestUI(x, y) {
      for (let i = state.hitAreas.length - 1; i >= 0; i--) {
        const h = state.hitAreas[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          return h;
        }
      }
      return null;
    }

    function pointToCell(x, y, n) {
      const rect = state.boardRect;
      if (!rect) return null;
      if (x < rect.x || x > rect.x + rect.size || y < rect.y || y > rect.y + rect.size) {
        return null;
      }
      const cellSize = rect.size / n;
      const c = Math.min(n - 1, Math.max(0, Math.floor((x - rect.x) / cellSize)));
      const r = Math.min(n - 1, Math.max(0, Math.floor((y - rect.y) / cellSize)));
      return { r: r, c: c, idx: r * n + c };
    }

    function openDemo(mode) {
      state.demoTime = 0;
      state.demoPaused = false;
      state.demoMode = mode;
      state.modal = 'rules';
      state.hitAreas = [];
      state.drag.active = false;
    }

    function handleButtonAction(id) {
      audio.unlock();
      if (id === 'modal_noop') return;
      audio.playTap();

      if (id === 'demo_pause') {
        state.demoPaused = !state.demoPaused;
      } else if (id === 'demo_replay') {
        openDemo(state.demoMode);
      } else if (id === 'demo_play') {
        const mode = state.demoMode;
        state.stats.seenRules = state.stats.seenRules || {};
        state.stats.seenRules[mode] = true;
        persistStats();
        state.hitAreas = [];
        const start = { queens: startQueens, zip: startZip, tango: startTango };
        start[mode](true);
      } else if (id.indexOf('demo_') === 0) {
        openDemo(id.slice(5));
      } else if (id === 'toggle_sound') {
        state.soundEnabled = audio.toggle();
        showToast(state.soundEnabled ? '音效已开启' : '音效已静音');
      } else if (id === 'go_home') {
        state.screen = 'home';
        state.modal = null;
      } else if (id === 'open_rules') {
        openDemo(state.screen);
      } else if (id === 'close_modal') {
        state.hitAreas = [];
        state.modal = null;
      } else if (id === 'start_queens_daily') {
        startQueens(true);
      } else if (id === 'start_queens_practice') {
        startQueens(false, state.stats.queensLevel || 1);
      } else if (id === 'start_zip_daily') {
        startZip(true);
      } else if (id === 'start_zip_practice') {
        startZip(false, state.stats.zipLevel || 1);
      } else if (id === 'start_tango_daily') {
        startTango(true);
      } else if (id === 'start_tango_practice') {
        startTango(false, state.stats.tangoLevel || 1);
      } else if (id === 'toggle_autox' && state.queens) {
        state.queens.autoX = !state.queens.autoX;
        showToast(state.queens.autoX ? '放皇冠时将自动标出排除格 ×' : '已关闭自动标 ×（硬核模式）');
      } else if (id === 'queens_undo' && state.queens) {
        if (state.queens.history.length > 0) {
          state.queens.board = state.queens.history.pop();
          state.queens.evalResult = Queens.evaluateBoard(state.queens.puzzle, state.queens.board);
        }
      } else if (id === 'queens_clear' && state.queens) {
        const n = state.queens.puzzle.size;
        state.queens.history.push(cloneBoard(state.queens.board));
        for (let r = 0; r < n; r++) state.queens.board[r].fill(0);
        state.queens.evalResult = Queens.evaluateBoard(state.queens.puzzle, state.queens.board);
      } else if (id === 'queens_hint') {
        useQueensHint();
      } else if (id === 'queens_next_level' && state.queens) {
        startQueens(false, state.queens.practiceLevel + 1);
      } else if (id === 'switch_to_zip_daily') {
        startZip(true);
      } else if (id === 'switch_to_tango_daily') {
        startTango(true);
      } else if (id === 'switch_to_queens_daily') {
        startQueens(true);
      } else if (id === 'tango_undo' && state.tango) {
        if (state.tango.history.length > 0) {
          state.tango.board = state.tango.history.pop();
          state.tango.evalResult = Tango.evaluateBoard(state.tango.puzzle, state.tango.board);
        }
      } else if (id === 'tango_clear' && state.tango) {
        state.tango.history.push(cloneBoard(state.tango.board));
        state.tango.board = state.tango.puzzle.givens.map(function (row) { return row.slice(); });
        state.tango.evalResult = Tango.evaluateBoard(state.tango.puzzle, state.tango.board);
      } else if (id === 'tango_hint') {
        useTangoHint();
      } else if (id === 'tango_next_level' && state.tango) {
        startTango(false, state.tango.practiceLevel + 1);
      } else if (id === 'zip_step_back' && state.zip) {
        if (state.zip.path.length > 1) {
          state.zip.path.pop();
          state.zip.nextCpIdx = Zip.getNextCheckpointIndex(state.zip.puzzle, state.zip.path);
          audio.playZipBack();
        }
      } else if (id === 'zip_reset' && state.zip) {
        state.zip.path = [state.zip.puzzle.checkpoints[0]];
        state.zip.nextCpIdx = 1;
      } else if (id === 'zip_hint') {
        useZipHint();
      } else if (id === 'zip_next_level' && state.zip) {
        startZip(false, state.zip.practiceLevel + 1);
      } else if (id === 'share_victory' && state.victory) {
        const res = platform.shareResult(state.victory.shareText, state.victory.badge + ' · 用时 ' + Math.round(state.victory.elapsed) + ' 秒');
        if (res === 'copied') showToast('战报已复制到剪贴板，去微信群粘贴炫耀吧！');
        else if (res === 'shared') showToast('已调起微信分享！');
      } else if (id === 'victory_next' && state.victory) {
        if (state.victory.mode === 'queens') {
          if (state.victory.isDaily) startZip(true);
          else startQueens(false, state.stats.queensLevel);
        } else if (state.victory.mode === 'zip') {
          if (state.victory.isDaily) startTango(true);
          else startZip(false, state.stats.zipLevel);
        } else {
          if (state.victory.isDaily) startQueens(true);
          else startTango(false, state.stats.tangoLevel);
        }
      }
    }

    function onDown(x, y, mouseButton) {
      audio.unlock();
      const hit = hitTestUI(x, y);
      if (hit) {
        handleButtonAction(hit.id);
        return;
      }

      if (state.modal) return;

      if (state.screen === 'queens' && state.queens && !state.queens.solved) {
        const cell = pointToCell(x, y, state.queens.puzzle.size);
        if (!cell) return;

        // Right-click on desktop toggles crown directly
        if (mouseButton === 2) {
          const cur = state.queens.board[cell.r][cell.c];
          applyQueensCell(cell.r, cell.c, cur === 2 ? 0 : 2, true);
          return;
        }

        state.drag.active = true;
        state.drag.mode = 'queens_mark';
        state.drag.startCell = cell;
        state.drag.moved = false;
        state.drag.paintVal = state.queens.board[cell.r][cell.c] === 1 ? 0 : 1;
      } else if (state.screen === 'tango' && state.tango && !state.tango.solved) {
        const cell = pointToCell(x, y, state.tango.puzzle.size);
        if (!cell) return;
        const cur = state.tango.board[cell.r][cell.c];
        // Right-click places Moon directly; left-click cycles empty -> Sun -> Moon -> empty
        const next = mouseButton === 2 ? (cur === 2 ? 0 : 2) : (cur + 1) % 3;
        applyTangoCell(cell.r, cell.c, next, true);
      } else if (state.screen === 'zip' && state.zip && !state.zip.solved) {
        const z = state.zip;
        const cell = pointToCell(x, y, z.puzzle.size);
        if (!cell) return;

        const visitedIdx = z.path.indexOf(cell.idx);
        if (visitedIdx !== -1 && visitedIdx < z.path.length - 1) {
          // Tap an earlier cell on path to rewind cleanly to it and continue dragging
          z.path = z.path.slice(0, visitedIdx + 1);
          z.nextCpIdx = Zip.getNextCheckpointIndex(z.puzzle, z.path);
          audio.playZipBack();
          state.drag.active = true;
          state.drag.mode = 'zip_draw';
        } else if (visitedIdx === z.path.length - 1) {
          // Grab current head to continue drawing
          state.drag.active = true;
          state.drag.mode = 'zip_draw';
        } else {
          // Allow tapping an adjacent cell to step forward one cell cleanly
          tryZipEnterCell(cell.idx);
          state.drag.active = true;
          state.drag.mode = 'zip_draw';
        }
      }
    }

    function onMove(x, y) {
      if (!state.drag.active || state.modal) return;

      if (state.drag.mode === 'queens_mark' && state.queens && !state.queens.solved) {
        const cell = pointToCell(x, y, state.queens.puzzle.size);
        if (!cell) return;
        const sc = state.drag.startCell;
        if (!state.drag.moved && (cell.r !== sc.r || cell.c !== sc.c)) {
          state.drag.moved = true;
          // Commit start cell as sweep-mark if not crown
          if (state.queens.board[sc.r][sc.c] !== 2) {
            applyQueensCell(sc.r, sc.c, state.drag.paintVal, true);
          }
        }
        if (state.drag.moved && state.queens.board[cell.r][cell.c] !== 2) {
          applyQueensCell(cell.r, cell.c, state.drag.paintVal, false);
        }
      } else if (state.drag.mode === 'zip_draw' && state.zip && !state.zip.solved) {
        const cell = pointToCell(x, y, state.zip.puzzle.size);
        if (!cell) return;
        tryZipEnterCell(cell.idx);
      }
    }

    function onUp() {
      if (state.drag.active && state.drag.mode === 'queens_mark' && !state.drag.moved && state.queens) {
        const sc = state.drag.startCell;
        if (sc) {
          // Cycle: empty (0) -> X (1) -> Crown (2) -> empty (0)
          const cur = state.queens.board[sc.r][sc.c];
          const next = (cur + 1) % 3;
          applyQueensCell(sc.r, sc.c, next, true);
        }
      }
      state.drag.active = false;
      state.drag.mode = null;
      state.drag.startCell = null;
      state.drag.moved = false;
    }

    function update(dt) {
      state.time += dt;
      if (state.modal === 'rules' && !state.demoPaused) state.demoTime += dt;
      if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);
      if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - dt);

      if (state.screen === 'queens' && state.queens && !state.queens.solved && !state.modal) {
        state.queens.elapsed += dt;
        if (state.queens.hintTimer > 0) state.queens.hintTimer = Math.max(0, state.queens.hintTimer - dt);
        const anims = state.queens.cellAnims;
        Object.keys(anims).forEach(function (k) {
          anims[k] = Math.max(0, anims[k] - dt * 5);
          if (anims[k] <= 0) delete anims[k];
        });
      }

      if (state.screen === 'zip' && state.zip && !state.zip.solved && !state.modal) {
        state.zip.elapsed += dt;
        if (state.zip.warnTimer > 0) state.zip.warnTimer = Math.max(0, state.zip.warnTimer - dt);
        if (state.zip.highlightEmptyTimer > 0) state.zip.highlightEmptyTimer = Math.max(0, state.zip.highlightEmptyTimer - dt);
        if (state.zip.hintTimer > 0) state.zip.hintTimer = Math.max(0, state.zip.hintTimer - dt);
      }

      if (state.screen === 'tango' && state.tango && !state.tango.solved && !state.modal) {
        state.tango.elapsed += dt;
        if (state.tango.hintTimer > 0) state.tango.hintTimer = Math.max(0, state.tango.hintTimer - dt);
        const anims = state.tango.cellAnims;
        Object.keys(anims).forEach(function (k) {
          anims[k] = Math.max(0, anims[k] - dt * 5);
          if (anims[k] <= 0) delete anims[k];
        });
      }

      // Confetti physics
      for (let i = 0; i < state.confetti.length; i++) {
        const p = state.confetti[i];
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      }
    }

    function start() {
      platform.bindInput({
        onDown: onDown,
        onMove: onMove,
        onUp: onUp,
        onCancel: onUp
      });

      platform.onLoop(function (dt) {
        update(dt);
        platform.beginFrame(Renderer.THEME.bg);
        Renderer.render(platform.ctx, state, platform.getSafeTop());
        platform.endFrame();
      });
    }

    return {
      start: start,
      state: state,
      startQueens: startQueens,
      startZip: startZip,
      startTango: startTango
    };
  }

  const exported = { createGame: createGame };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
