(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.Drop7Chain.PRNG;

  const GRID_SIZE = 7;
  const FULL_CLEAR_BONUS = 70000;
  const LEVEL_UP_BONUS = 7000;

  const DISC_PALETTE = {
    1: { name: 'Mint', main: '#10B981', light: '#6EE7B7', dark: '#047857', glow: 'rgba(16, 185, 129, 0.58)', text: '#FFFFFF' },
    2: { name: 'Gold', main: '#FACC15', light: '#FEF08A', dark: '#CA8A04', glow: 'rgba(250, 204, 21, 0.58)', text: '#1E293B' },
    3: { name: 'Coral', main: '#F43F5E', light: '#FDA4AF', dark: '#BE123C', glow: 'rgba(244, 63, 94, 0.58)', text: '#FFFFFF' },
    4: { name: 'Sky', main: '#0EA5E9', light: '#7DD3FC', dark: '#0369A1', glow: 'rgba(14, 165, 233, 0.58)', text: '#FFFFFF' },
    5: { name: 'Orange', main: '#F97316', light: '#FDBA74', dark: '#C2410C', glow: 'rgba(249, 115, 22, 0.58)', text: '#FFFFFF' },
    6: { name: 'Magenta', main: '#D946EF', light: '#F5D0FE', dark: '#A21CAF', glow: 'rgba(217, 70, 239, 0.58)', text: '#FFFFFF' },
    7: { name: 'Violet', main: '#8B5CF6', light: '#DDD6FE', dark: '#5B21B6', glow: 'rgba(139, 92, 246, 0.58)', text: '#FFFFFF' }
  };

  const STONE_PALETTE = {
    stone2: { main: '#64748B', light: '#94A3B8', dark: '#334155', ring: '#CBD5E1', glow: 'rgba(148, 163, 184, 0.4)' },
    stone1: { main: '#475569', light: '#94A3B8', dark: '#1E293B', ring: '#FDE047', crack: '#FDE047', glow: 'rgba(253, 224, 71, 0.45)' }
  };

  function createEmptyGrid() {
    const g = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      const row = [];
      for (let c = 0; c < GRID_SIZE; c++) row.push(null);
      g.push(row);
    }
    return g;
  }

  function cloneDisc(d) {
    if (!d) return null;
    return {
      id: d.id,
      state: d.state,
      val: d.val || 0,
      hiddenVal: d.hiddenVal || 0
    };
  }

  function cloneGrid(grid) {
    const out = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      const row = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        row.push(cloneDisc(grid[r][c]));
      }
      out.push(row);
    }
    return out;
  }

  function countDiscs(grid) {
    let n = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c]) n++;
      }
    }
    return n;
  }

  function getDropsPerLevel(mode, level) {
    if (mode === 'hardcore') return 5;
    const lv = Math.max(1, level || 1);
    return Math.max(5, 26 - lv);
  }

  function calcChainPerDisc(chain) {
    const c = Math.max(1, chain || 1);
    return Math.round(7 * Math.pow(c, 2.2));
  }

  function calcChainStepScore(explodedCount, chain) {
    return explodedCount * calcChainPerDisc(chain);
  }

  function rollDiscVal(rng) {
    return 1 + Math.floor(rng() * 7);
  }

  function makeNumDisc(id, val) {
    return { id: id, state: 'num', val: val, hiddenVal: val };
  }

  function makeStoneDisc(id, stage, hiddenVal) {
    return {
      id: id,
      state: stage === 1 ? 'stone1' : 'stone2',
      val: 0,
      hiddenVal: hiddenVal >= 1 && hiddenVal <= 7 ? hiddenVal : 0
    };
  }

  function computeRuns(grid) {
    const hRun = [];
    const vRun = [];
    const hSeg = [];
    const vSeg = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      hRun.push([0, 0, 0, 0, 0, 0, 0]);
      vRun.push([0, 0, 0, 0, 0, 0, 0]);
      hSeg.push([null, null, null, null, null, null, null]);
      vSeg.push([null, null, null, null, null, null, null]);
    }

    // Horizontal maximal contiguous runs (numbered + stones both count!)
    for (let r = 0; r < GRID_SIZE; r++) {
      let c = 0;
      while (c < GRID_SIZE) {
        if (!grid[r][c]) {
          c++;
          continue;
        }
        const start = c;
        while (c < GRID_SIZE && grid[r][c]) c++;
        const end = c - 1;
        const len = end - start + 1;
        for (let k = start; k <= end; k++) {
          hRun[r][k] = len;
          hSeg[r][k] = [start, end];
        }
      }
    }

    // Vertical maximal contiguous runs (numbered + stones both count!)
    for (let c = 0; c < GRID_SIZE; c++) {
      let r = 0;
      while (r < GRID_SIZE) {
        if (!grid[r][c]) {
          r++;
          continue;
        }
        const start = r;
        while (r < GRID_SIZE && grid[r][c]) r++;
        const end = r - 1;
        const len = end - start + 1;
        for (let k = start; k <= end; k++) {
          vRun[k][c] = len;
          vSeg[k][c] = [start, end];
        }
      }
    }

    return { hRun: hRun, vRun: vRun, hSeg: hSeg, vSeg: vSeg };
  }

  function findMatches(grid) {
    const runs = computeRuns(grid);
    const matched = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const d = grid[r][c];
        if (!d || d.state !== 'num') continue;
        const hr = runs.hRun[r][c];
        const vr = runs.vRun[r][c];
        if (d.val === hr || d.val === vr) {
          matched.push({
            r: r,
            c: c,
            id: d.id,
            val: d.val,
            hRun: hr,
            vRun: vr,
            matchedH: d.val === hr,
            matchedV: d.val === vr,
            hSeg: runs.hSeg[r][c],
            vSeg: runs.vSeg[r][c]
          });
        }
      }
    }
    return matched;
  }

  function applyGravity(grid) {
    const falls = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      let writeRow = GRID_SIZE - 1;
      for (let r = GRID_SIZE - 1; r >= 0; r--) {
        const d = grid[r][c];
        if (!d) continue;
        if (r !== writeRow) {
          grid[writeRow][c] = d;
          grid[r][c] = null;
          falls.push({
            id: d.id,
            col: c,
            fromRow: r,
            toRow: writeRow,
            state: d.state,
            val: d.val
          });
        }
        writeRow--;
      }
    }
    return falls;
  }

  function findLandingRow(grid, col) {
    if (col < 0 || col >= GRID_SIZE) return -1;
    if (grid[0][col] !== null) return -1;
    for (let r = GRID_SIZE - 1; r >= 0; r--) {
      if (grid[r][col] === null) return r;
    }
    return -1;
  }

  function hasAnyValidColumn(grid) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[0][c] === null) return true;
    }
    return false;
  }

  function getColumnPreview(eng, col) {
    const landingRow = findLandingRow(eng.grid, col);
    if (landingRow < 0) {
      return { valid: false, landingRow: -1, projectedVRun: GRID_SIZE, projectedHRun: 0 };
    }
    // Count vertical contiguous discs directly below landingRow
    let below = 0;
    for (let r = landingRow + 1; r < GRID_SIZE; r++) {
      if (eng.grid[r][col]) below++;
      else break;
    }
    let left = 0;
    for (let c = col - 1; c >= 0; c--) {
      if (eng.grid[landingRow][c]) left++;
      else break;
    }
    let right = 0;
    for (let c = col + 1; c < GRID_SIZE; c++) {
      if (eng.grid[landingRow][c]) right++;
      else break;
    }
    return {
      valid: true,
      landingRow: landingRow,
      projectedVRun: 1 + below,
      projectedHRun: 1 + left + right
    };
  }

  function resolveChains(eng) {
    const steps = [];
    let chain = 0;
    let totalScoreDelta = 0;
    let totalCleared = 0;

    while (true) {
      const matched = findMatches(eng.grid);
      if (matched.length === 0) break;

      chain++;
      const boardBefore = cloneGrid(eng.grid);
      const perDisc = calcChainPerDisc(chain);
      const stepScore = calcChainStepScore(matched.length, chain);
      totalScoreDelta += stepScore;
      totalCleared += matched.length;

      // Identify orthogonally adjacent stones — each stone cracks AT MOST ONCE per pass!
      const crackMap = {};
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let i = 0; i < matched.length; i++) {
        const m = matched[i];
        for (let d = 0; d < 4; d++) {
          const nr = m.r + dirs[d][0];
          const nc = m.c + dirs[d][1];
          if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
          const nb = eng.grid[nr][nc];
          if (nb && (nb.state === 'stone2' || nb.state === 'stone1')) {
            crackMap[nr + ',' + nc] = true;
          }
        }
      }

      // Crack adjacent stones in deterministic row-major order
      const cracked = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (!crackMap[r + ',' + c]) continue;
          const st = eng.grid[r][c];
          if (!st) continue;
          if (st.state === 'stone2') {
            st.state = 'stone1';
            cracked.push({ r: r, c: c, id: st.id, from: 'stone2', to: 'stone1', val: 0 });
          } else if (st.state === 'stone1') {
            st.state = 'num';
            const revealedVal = st.hiddenVal >= 1 && st.hiddenVal <= 7
              ? st.hiddenVal
              : rollDiscVal(eng.stoneRng);
            st.val = revealedVal;
            st.hiddenVal = revealedVal;
            cracked.push({ r: r, c: c, id: st.id, from: 'stone1', to: 'num', val: revealedVal });
          }
        }
      }

      // Remove exploded discs
      for (let i = 0; i < matched.length; i++) {
        eng.grid[matched[i].r][matched[i].c] = null;
      }
      const boardAfterExplode = cloneGrid(eng.grid);

      // Apply gravity
      const falls = applyGravity(eng.grid);
      const boardAfterGravity = cloneGrid(eng.grid);

      steps.push({
        type: 'explode',
        chain: chain,
        exploded: matched,
        cracked: cracked,
        falls: falls,
        perDisc: perDisc,
        scoreDelta: stepScore,
        boardBefore: boardBefore,
        boardAfterExplode: boardAfterExplode,
        boardAfterGravity: boardAfterGravity
      });
    }

    let fullClear = false;
    if (chain > 0 && countDiscs(eng.grid) === 0) {
      fullClear = { bonus: FULL_CLEAR_BONUS };
      totalScoreDelta += FULL_CLEAR_BONUS;
      eng.fullClears = (eng.fullClears || 0) + 1;
    }

    eng.score += totalScoreDelta;
    eng.totalCleared = (eng.totalCleared || 0) + totalCleared;
    if (chain > eng.maxChain) eng.maxChain = chain;

    return {
      steps: steps,
      maxChain: chain,
      fullClear: fullClear,
      scoreDelta: totalScoreDelta,
      clearedCount: totalCleared
    };
  }

  function generateInitialBoard(dropRng, stoneRng, nextIdFn, mode) {
    const grid = createEmptyGrid();
    const targetDiscs = mode === 'hardcore' ? 12 : 10;
    const stoneCount = mode === 'hardcore' ? 3 : 2;
    const heights = [0, 0, 0, 0, 0, 0, 0];

    // Distribute discs cleanly across columns (max height 3)
    for (let i = 0; i < targetDiscs; i++) {
      let col = Math.floor(dropRng() * GRID_SIZE);
      let tries = 0;
      while (heights[col] >= 3 && tries < 14) {
        col = (col + 1) % GRID_SIZE;
        tries++;
      }
      heights[col]++;
    }

    // Place placeholder discs respecting gravity
    const occupied = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      for (let h = 0; h < heights[c]; h++) {
        const r = GRID_SIZE - 1 - h;
        const d = makeNumDisc(nextIdFn(), 1);
        grid[r][c] = d;
        occupied.push({ r: r, c: c });
      }
    }

    // Convert a few bottom-leaning discs to stone2 for immediate tactical interest
    const shuffled = occupied.slice();
    PRNG.shuffle(shuffled, dropRng);
    let placedStones = 0;
    for (let i = 0; i < shuffled.length && placedStones < stoneCount; i++) {
      const pos = shuffled[i];
      const d = grid[pos.r][pos.c];
      d.state = 'stone2';
      d.val = 0;
      d.hiddenVal = rollDiscVal(stoneRng);
      placedStones++;
    }

    // Assign guaranteed non-matching values to all numbered discs
    const runs = computeRuns(grid);
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const d = grid[r][c];
        if (!d || d.state !== 'num') continue;
        const hr = runs.hRun[r][c];
        const vr = runs.vRun[r][c];
        const candidates = [];
        for (let v = 1; v <= 7; v++) {
          if (v !== hr && v !== vr) candidates.push(v);
        }
        const chosen = candidates[Math.floor(dropRng() * candidates.length)];
        d.val = chosen;
        d.hiddenVal = chosen;
      }
    }

    return grid;
  }

  function createEngineState(options) {
    const opts = options || {};
    const mode = opts.mode || 'normal'; // 'normal' | 'hardcore' | 'daily'
    const dateKey = opts.dateKey || PRNG.getDateKey();
    const seed =
      opts.seed !== undefined
        ? String(opts.seed)
        : mode === 'daily'
        ? 'drop7-daily-' + dateKey
        : 'drop7-' + mode + '-' + Date.now() + '-' + Math.floor(Math.random() * 1e9);

    const dropRng = PRNG.createRng(seed + ':drops');
    const stoneRng = PRNG.createRng(seed + ':stones');

    let nextIdCounter = 1;
    function allocId() {
      return nextIdCounter++;
    }

    const grid = opts.emptyBoard
      ? createEmptyGrid()
      : generateInitialBoard(dropRng, stoneRng, allocId, mode);

    const level = 1;
    const dropsMax = getDropsPerLevel(mode, level);

    const currentDisc = makeNumDisc(allocId(), rollDiscVal(dropRng));
    const nextDisc = makeNumDisc(allocId(), rollDiscVal(dropRng));

    return {
      mode: mode,
      dateKey: dateKey,
      seed: seed,
      dropRng: dropRng,
      stoneRng: stoneRng,
      nextId: nextIdCounter,
      grid: grid,
      score: 0,
      level: level,
      dropsLeft: dropsMax,
      dropsMax: dropsMax,
      moves: 0,
      maxChain: 0,
      totalCleared: 0,
      fullClears: 0,
      revivesUsed: 0,
      currentDisc: currentDisc,
      nextDisc: nextDisc,
      gameOver: false,
      gameOverReason: null
    };
  }

  function allocDiscId(eng) {
    const id = eng.nextId;
    eng.nextId = id + 1;
    return id;
  }

  function snapshotState(eng) {
    return {
      grid: cloneGrid(eng.grid),
      score: eng.score,
      level: eng.level,
      dropsLeft: eng.dropsLeft,
      dropsMax: eng.dropsMax,
      moves: eng.moves,
      maxChain: eng.maxChain,
      totalCleared: eng.totalCleared,
      fullClears: eng.fullClears,
      revivesUsed: eng.revivesUsed,
      nextId: eng.nextId,
      currentDisc: cloneDisc(eng.currentDisc),
      nextDisc: cloneDisc(eng.nextDisc),
      gameOver: eng.gameOver,
      gameOverReason: eng.gameOverReason,
      dropRngState: eng.dropRng.getState(),
      stoneRngState: eng.stoneRng.getState()
    };
  }

  function restoreState(eng, snap) {
    if (!snap) return false;
    eng.grid = cloneGrid(snap.grid);
    eng.score = snap.score;
    eng.level = snap.level;
    eng.dropsLeft = snap.dropsLeft;
    eng.dropsMax = snap.dropsMax;
    eng.moves = snap.moves;
    eng.maxChain = snap.maxChain;
    eng.totalCleared = snap.totalCleared;
    eng.fullClears = snap.fullClears;
    eng.revivesUsed = snap.revivesUsed;
    eng.nextId = snap.nextId;
    eng.currentDisc = cloneDisc(snap.currentDisc);
    eng.nextDisc = cloneDisc(snap.nextDisc);
    eng.gameOver = snap.gameOver;
    eng.gameOverReason = snap.gameOverReason;
    eng.dropRng.setState(snap.dropRngState);
    eng.stoneRng.setState(snap.stoneRngState);
    return true;
  }

  function riseBottomRow(eng) {
    const boardBeforeRise = cloneGrid(eng.grid);
    const overflowCols = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      if (eng.grid[0][c] !== null) overflowCols.push(c);
    }

    if (overflowCols.length > 0) {
      eng.gameOver = true;
      eng.gameOverReason = 'rise_overflow';
      return {
        overflow: true,
        overflowCols: overflowCols,
        level: eng.level,
        bonus: 0,
        newRow: [],
        boardBeforeRise: boardBeforeRise,
        boardAfterRise: boardBeforeRise
      };
    }

    // Shift all rows up by 1
    for (let r = 0; r < GRID_SIZE - 1; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        eng.grid[r][c] = eng.grid[r + 1][c];
      }
    }

    // Insert 7 fresh stone2 discs at bottom (row 6)
    const newRow = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      const stone = makeStoneDisc(allocDiscId(eng), 2, rollDiscVal(eng.stoneRng));
      eng.grid[GRID_SIZE - 1][c] = stone;
      newRow.push(cloneDisc(stone));
    }

    eng.level++;
    eng.score += LEVEL_UP_BONUS;
    eng.dropsMax = getDropsPerLevel(eng.mode, eng.level);
    eng.dropsLeft = eng.dropsMax;

    return {
      overflow: false,
      overflowCols: [],
      level: eng.level,
      bonus: LEVEL_UP_BONUS,
      newRow: newRow,
      boardBeforeRise: boardBeforeRise,
      boardAfterRise: cloneGrid(eng.grid)
    };
  }

  function dropColumn(eng, col) {
    if (eng.gameOver) {
      return { ok: false, reason: 'game_over' };
    }
    const landingRow = findLandingRow(eng.grid, col);
    if (landingRow < 0) {
      return { ok: false, reason: 'col_full' };
    }

    const boardBeforeDrop = cloneGrid(eng.grid);
    const dropped = cloneDisc(eng.currentDisc);
    eng.grid[landingRow][col] = dropped;
    eng.moves++;

    // Advance disc queue
    eng.currentDisc = eng.nextDisc;
    eng.nextDisc = makeNumDisc(allocDiscId(eng), rollDiscVal(eng.dropRng));

    const boardAfterDrop = cloneGrid(eng.grid);

    // Phase 1: Resolve chains from drop
    const res1 = resolveChains(eng);
    let totalScoreDelta = res1.scoreDelta;
    let maxChainInTurn = res1.maxChain;

    // Phase 2: Rising row timer
    eng.dropsLeft--;
    let riseEvent = null;
    let riseChainSteps = [];
    let riseFullClear = false;

    if (eng.dropsLeft <= 0) {
      riseEvent = riseBottomRow(eng);
      if (!riseEvent.overflow) {
        totalScoreDelta += riseEvent.bonus;
        const res2 = resolveChains(eng);
        riseChainSteps = res2.steps;
        riseFullClear = res2.fullClear;
        totalScoreDelta += res2.scoreDelta;
        if (res2.maxChain > maxChainInTurn) maxChainInTurn = res2.maxChain;
      }
    }

    // Phase 3: Check board full (no valid columns left to play)
    if (!eng.gameOver && !hasAnyValidColumn(eng.grid)) {
      eng.gameOver = true;
      eng.gameOverReason = 'board_full';
    }

    return {
      ok: true,
      col: col,
      toRow: landingRow,
      droppedDisc: cloneDisc(dropped),
      boardBeforeDrop: boardBeforeDrop,
      boardAfterDrop: boardAfterDrop,
      chainSteps: res1.steps,
      fullClear: res1.fullClear,
      riseEvent: riseEvent,
      riseChainSteps: riseChainSteps,
      riseFullClear: riseFullClear,
      gameOver: eng.gameOver,
      gameOverReason: eng.gameOverReason,
      totalScoreDelta: totalScoreDelta,
      maxChainInTurn: maxChainInTurn
    };
  }

  function bombCell(eng, r, c) {
    if (eng.gameOver) return { ok: false, reason: 'game_over' };
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) {
      return { ok: false, reason: 'out_of_bounds' };
    }
    const target = eng.grid[r][c];
    if (!target) return { ok: false, reason: 'empty' };

    const boardBefore = cloneGrid(eng.grid);
    const bombedDisc = cloneDisc(target);
    eng.grid[r][c] = null;
    eng.totalCleared = (eng.totalCleared || 0) + 1;

    const boardAfterBomb = cloneGrid(eng.grid);
    const falls = applyGravity(eng.grid);
    const boardAfterGravity = cloneGrid(eng.grid);

    const res = resolveChains(eng);

    return {
      ok: true,
      r: r,
      c: c,
      bombedDisc: bombedDisc,
      boardBefore: boardBefore,
      boardAfterBomb: boardAfterBomb,
      falls: falls,
      boardAfterGravity: boardAfterGravity,
      chainSteps: res.steps,
      fullClear: res.fullClear,
      totalScoreDelta: res.scoreDelta,
      maxChainInTurn: res.maxChain
    };
  }

  function reviveClearTopTwoRows(eng) {
    const boardBefore = cloneGrid(eng.grid);
    const clearedDiscs = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (eng.grid[r][c]) {
          clearedDiscs.push({ r: r, c: c, disc: cloneDisc(eng.grid[r][c]) });
          eng.grid[r][c] = null;
        }
      }
    }

    eng.gameOver = false;
    eng.gameOverReason = null;
    eng.revivesUsed = (eng.revivesUsed || 0) + 1;
    eng.dropsLeft = eng.dropsMax;
    eng.totalCleared = (eng.totalCleared || 0) + clearedDiscs.length;

    const boardAfterClear = cloneGrid(eng.grid);
    const res = resolveChains(eng);

    return {
      ok: true,
      clearedDiscs: clearedDiscs,
      boardBefore: boardBefore,
      boardAfterClear: boardAfterClear,
      chainSteps: res.steps,
      fullClear: res.fullClear,
      totalScoreDelta: res.scoreDelta,
      maxChainInTurn: res.maxChain
    };
  }

  const exported = {
    GRID_SIZE: GRID_SIZE,
    FULL_CLEAR_BONUS: FULL_CLEAR_BONUS,
    LEVEL_UP_BONUS: LEVEL_UP_BONUS,
    DISC_PALETTE: DISC_PALETTE,
    STONE_PALETTE: STONE_PALETTE,
    createEmptyGrid: createEmptyGrid,
    cloneDisc: cloneDisc,
    cloneGrid: cloneGrid,
    countDiscs: countDiscs,
    getDropsPerLevel: getDropsPerLevel,
    calcChainPerDisc: calcChainPerDisc,
    calcChainStepScore: calcChainStepScore,
    makeNumDisc: makeNumDisc,
    makeStoneDisc: makeStoneDisc,
    computeRuns: computeRuns,
    findMatches: findMatches,
    applyGravity: applyGravity,
    findLandingRow: findLandingRow,
    hasAnyValidColumn: hasAnyValidColumn,
    getColumnPreview: getColumnPreview,
    resolveChains: resolveChains,
    riseBottomRow: riseBottomRow,
    createEngineState: createEngineState,
    snapshotState: snapshotState,
    restoreState: restoreState,
    dropColumn: dropColumn,
    bombCell: bombCell,
    reviveClearTopTwoRows: reviveClearTopTwoRows
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.Drop7Chain = root.Drop7Chain || {};
    root.Drop7Chain.Engine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
