(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.DailyLogic.PRNG;

  // Cell values: 0 = empty, 1 = Sun, 2 = Moon
  // Clue object: { r1, c1, r2, c2, type: '=' | 'x' }

  function generateSolvedGrid(n, rng) {
    const half = n / 2;
    const grid = [];
    for (let r = 0; r < n; r++) grid.push(new Int8Array(n));
    const rowCnt1 = new Int8Array(n);
    const rowCnt2 = new Int8Array(n);
    const colCnt1 = new Int8Array(n);
    const colCnt2 = new Int8Array(n);

    function canPlace(r, c, v) {
      if (v === 1 && (rowCnt1[r] >= half || colCnt1[c] >= half)) return false;
      if (v === 2 && (rowCnt2[r] >= half || colCnt2[c] >= half)) return false;
      if (c >= 2 && grid[r][c - 1] === v && grid[r][c - 2] === v) return false;
      if (r >= 2 && grid[r - 1][c] === v && grid[r - 2][c] === v) return false;
      return true;
    }

    function dfs(idx) {
      if (idx === n * n) return true;
      const r = (idx / n) | 0;
      const c = idx % n;
      const order = rng() < 0.5 ? [1, 2] : [2, 1];
      for (let i = 0; i < 2; i++) {
        const v = order[i];
        if (!canPlace(r, c, v)) continue;
        grid[r][c] = v;
        if (v === 1) { rowCnt1[r]++; colCnt1[c]++; } else { rowCnt2[r]++; colCnt2[c]++; }
        if (dfs(idx + 1)) return true;
        grid[r][c] = 0;
        if (v === 1) { rowCnt1[r]--; colCnt1[c]--; } else { rowCnt2[r]--; colCnt2[c]--; }
      }
      return false;
    }

    dfs(0);
    return grid.map(function (row) { return Array.from(row); });
  }

  function solveTango(n, givens, clues, limit, maxNodes) {
    const half = n / 2;
    const maxSol = limit || 2;
    const nodeLimit = maxNodes || 30000;
    const total = n * n;

    // Adjacency list of clues per cell index
    const adjClues = new Array(total);
    for (let i = 0; i < total; i++) adjClues[i] = [];
    for (let i = 0; i < clues.length; i++) {
      const cl = clues[i];
      const a = cl.r1 * n + cl.c1;
      const b = cl.r2 * n + cl.c2;
      adjClues[a].push({ nb: b, type: cl.type });
      adjClues[b].push({ nb: a, type: cl.type });
    }

    const startGrid = new Int8Array(total);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (givens[r][c]) startGrid[r * n + c] = givens[r][c];
      }
    }

    const solutions = [];
    let nodes = 0;
    let aborted = false;

    function isConsistentAt(g, idx, v) {
      const r = (idx / n) | 0;
      const c = idx % n;
      // Check horizontal 3-in-a-row
      if (c >= 2 && g[idx - 1] === v && g[idx - 2] === v) return false;
      if (c >= 1 && c + 1 < n && g[idx - 1] === v && g[idx + 1] === v) return false;
      if (c + 2 < n && g[idx + 1] === v && g[idx + 2] === v) return false;
      // Check vertical 3-in-a-row
      if (r >= 2 && g[idx - n] === v && g[idx - 2 * n] === v) return false;
      if (r >= 1 && r + 1 < n && g[idx - n] === v && g[idx + n] === v) return false;
      if (r + 2 < n && g[idx + n] === v && g[idx + 2 * n] === v) return false;

      // Check row & col counts
      let rc = 0;
      let cc = 0;
      const rowOff = r * n;
      for (let j = 0; j < n; j++) {
        if (g[rowOff + j] === v) rc++;
        if (g[j * n + c] === v) cc++;
      }
      if (rc > half || cc > half) return false;

      // Check clues
      const clList = adjClues[idx];
      for (let i = 0; i < clList.length; i++) {
        const nbVal = g[clList[i].nb];
        if (nbVal !== 0) {
          if (clList[i].type === '=' && nbVal !== v) return false;
          if (clList[i].type === 'x' && nbVal === v) return false;
        }
      }
      return true;
    }

    // Fast deterministic propagation
    function propagate(g) {
      let changed = true;
      while (changed) {
        changed = false;

        // 1. Clue propagation
        for (let idx = 0; idx < total; idx++) {
          const v = g[idx];
          if (v === 0) continue;
          const clList = adjClues[idx];
          for (let i = 0; i < clList.length; i++) {
            const nb = clList[i].nb;
            const want = clList[i].type === '=' ? v : 3 - v;
            if (g[nb] === 0) {
              g[nb] = want;
              if (!isConsistentAt(g, nb, want)) return false;
              changed = true;
            } else if (g[nb] !== want) {
              return false;
            }
          }
        }

        // 2. Triple-avoidance & balance propagation on rows & cols
        for (let r = 0; r < n; r++) {
          const base = r * n;
          let c1 = 0;
          let c2 = 0;
          for (let c = 0; c < n; c++) {
            const v = g[base + c];
            if (v === 1) c1++;
            else if (v === 2) c2++;
            if (v === 0) {
              // XX_ or _XX or X_X
              let forced = 0;
              if (c >= 2 && g[base + c - 1] !== 0 && g[base + c - 1] === g[base + c - 2]) {
                forced = 3 - g[base + c - 1];
              }
              if (c + 2 < n && g[base + c + 1] !== 0 && g[base + c + 1] === g[base + c + 2]) {
                const f2 = 3 - g[base + c + 1];
                if (forced && forced !== f2) return false;
                forced = f2;
              }
              if (c >= 1 && c + 1 < n && g[base + c - 1] !== 0 && g[base + c - 1] === g[base + c + 1]) {
                const f3 = 3 - g[base + c - 1];
                if (forced && forced !== f3) return false;
                forced = f3;
              }
              if (forced) {
                g[base + c] = forced;
                if (!isConsistentAt(g, base + c, forced)) return false;
                if (forced === 1) c1++; else c2++;
                changed = true;
              }
            }
          }
          if (c1 > half || c2 > half) return false;
          if (c1 === half || c2 === half) {
            const fillV = c1 === half ? 2 : 1;
            for (let c = 0; c < n; c++) {
              if (g[base + c] === 0) {
                g[base + c] = fillV;
                if (!isConsistentAt(g, base + c, fillV)) return false;
                changed = true;
              }
            }
          }
        }

        for (let c = 0; c < n; c++) {
          let c1 = 0;
          let c2 = 0;
          for (let r = 0; r < n; r++) {
            const idx = r * n + c;
            const v = g[idx];
            if (v === 1) c1++;
            else if (v === 2) c2++;
            if (v === 0) {
              let forced = 0;
              if (r >= 2 && g[(r - 1) * n + c] !== 0 && g[(r - 1) * n + c] === g[(r - 2) * n + c]) {
                forced = 3 - g[(r - 1) * n + c];
              }
              if (r + 2 < n && g[(r + 1) * n + c] !== 0 && g[(r + 1) * n + c] === g[(r + 2) * n + c]) {
                const f2 = 3 - g[(r + 1) * n + c];
                if (forced && forced !== f2) return false;
                forced = f2;
              }
              if (r >= 1 && r + 1 < n && g[(r - 1) * n + c] !== 0 && g[(r - 1) * n + c] === g[(r + 1) * n + c]) {
                const f3 = 3 - g[(r - 1) * n + c];
                if (forced && forced !== f3) return false;
                forced = f3;
              }
              if (forced) {
                g[idx] = forced;
                if (!isConsistentAt(g, idx, forced)) return false;
                if (forced === 1) c1++; else c2++;
                changed = true;
              }
            }
          }
          if (c1 > half || c2 > half) return false;
          if (c1 === half || c2 === half) {
            const fillV = c1 === half ? 2 : 1;
            for (let r = 0; r < n; r++) {
              const idx = r * n + c;
              if (g[idx] === 0) {
                g[idx] = fillV;
                if (!isConsistentAt(g, idx, fillV)) return false;
                changed = true;
              }
            }
          }
        }
      }
      return true;
    }

    function search(g) {
      if (solutions.length >= maxSol || aborted) return;
      if (++nodes > nodeLimit) {
        aborted = true;
        return;
      }

      if (!propagate(g)) return;

      // Pick an empty cell (preferring cells touching clues or fuller lines)
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < total; i++) {
        if (g[i] !== 0) continue;
        const sc = adjClues[i].length * 4 + 1;
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) {
        // Solved!
        const mat = [];
        for (let r = 0; r < n; r++) {
          mat.push(Array.from(g.subarray(r * n, (r + 1) * n)));
        }
        solutions.push(mat);
        return;
      }

      for (let v = 1; v <= 2; v++) {
        const next = g.slice();
        next[bestIdx] = v;
        if (isConsistentAt(next, bestIdx, v)) {
          search(next);
          if (solutions.length >= maxSol || aborted) return;
        }
      }
    }

    // Validate initial givens
    for (let i = 0; i < total; i++) {
      if (startGrid[i] !== 0 && !isConsistentAt(startGrid, i, startGrid[i])) {
        return { solutions: [], aborted: false };
      }
    }

    search(startGrid);
    return { solutions: solutions, aborted: aborted };
  }

  function generatePuzzle(options) {
    const n = (options && options.size) || 6; // 4, 6, or 8
    const seedStr = (options && options.seed) || 'tango-default';
    const rng = PRNG.createRng('tango:' + n + ':' + seedStr);

    const solution = generateSolvedGrid(n, rng);
    const givens = [];
    for (let r = 0; r < n; r++) givens.push(new Array(n).fill(0));

    // Collect all adjacent cell pairs as potential '=' / 'x' clues
    const allEdges = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (c + 1 < n) {
          allEdges.push({
            r1: r, c1: c, r2: r, c2: c + 1,
            type: solution[r][c] === solution[r][c + 1] ? '=' : 'x'
          });
        }
        if (r + 1 < n) {
          allEdges.push({
            r1: r, c1: c, r2: r + 1, c2: c,
            type: solution[r][c] === solution[r + 1][c] ? '=' : 'x'
          });
        }
      }
    }
    PRNG.shuffle(allEdges, rng);

    const clueKeys = new Set();
    const clues = [];
    function edgeId(cl) {
      return cl.r1 + ',' + cl.c1 + '-' + cl.r2 + ',' + cl.c2;
    }

    // Seed initial clues (classic Tango loves '=' and 'x' edge markers!)
    const initClues = n === 4 ? 3 : n === 6 ? 7 : 11;
    for (let i = 0; i < allEdges.length && clues.length < initClues; i++) {
      const cl = allEdges[i];
      clues.push(cl);
      clueKeys.add(edgeId(cl));
    }

    // Seed a handful of initial given cells
    const allCells = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) allCells.push([r, c]);
    }
    PRNG.shuffle(allCells, rng);
    const initGivens = n === 4 ? 2 : n === 6 ? 5 : 9;
    for (let i = 0; i < initGivens; i++) {
      const r = allCells[i][0];
      const c = allCells[i][1];
      givens[r][c] = solution[r][c];
    }

    // Tighten until strictly 1 unique solution
    const maxClues = n === 4 ? 5 : n === 6 ? 12 : 20;
    for (let step = 0; step < n * n; step++) {
      const res = solveTango(n, givens, clues, 2, 24000);
      if (!res.aborted && res.solutions.length === 1) break;

      let added = false;
      if (!res.aborted && res.solutions.length >= 2) {
        const s0 = res.solutions[0];
        const s1 = res.solutions[1];
        const diffs = [];
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (s0[r][c] !== s1[r][c]) diffs.push([r, c]);
          }
        }
        PRNG.shuffle(diffs, rng);

        // Prefer adding an edge clue if under budget, otherwise reveal a differing cell
        if (clues.length < maxClues && rng() < 0.55) {
          for (let i = 0; i < diffs.length && !added; i++) {
            const dr = diffs[i][0];
            const dc = diffs[i][1];
            for (let j = 0; j < allEdges.length; j++) {
              const cl = allEdges[j];
              const ek = edgeId(cl);
              if (clueKeys.has(ek)) continue;
              if ((cl.r1 === dr && cl.c1 === dc) || (cl.r2 === dr && cl.c2 === dc)) {
                clues.push(cl);
                clueKeys.add(ek);
                added = true;
                break;
              }
            }
          }
        }
        if (!added && diffs.length > 0) {
          const pick = diffs[0];
          givens[pick[0]][pick[1]] = solution[pick[0]][pick[1]];
          added = true;
        }
      } else {
        // Search space too wide -> add a random unrevealed given
        for (let i = 0; i < allCells.length; i++) {
          const r = allCells[i][0];
          const c = allCells[i][1];
          if (givens[r][c] === 0) {
            givens[r][c] = solution[r][c];
            added = true;
            break;
          }
        }
      }
      if (!added) break;
    }

    // Prune redundant givens so the puzzle feels clean & crisp
    const givenList = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (givens[r][c] !== 0) givenList.push([r, c]);
      }
    }
    PRNG.shuffle(givenList, rng);
    for (let i = 0; i < givenList.length; i++) {
      const r = givenList[i][0];
      const c = givenList[i][1];
      const saved = givens[r][c];
      givens[r][c] = 0;
      const check = solveTango(n, givens, clues, 2, 12000);
      if (check.aborted || check.solutions.length !== 1) {
        givens[r][c] = saved;
      }
    }

    return {
      type: 'tango',
      size: n,
      seed: seedStr,
      givens: givens,
      clues: clues,
      solution: solution
    };
  }

  function evaluateBoard(puzzle, board) {
    const n = puzzle.size;
    const half = n / 2;
    const conflicts = new Set();
    let reason = '';
    let filled = 0;

    for (let r = 0; r < n; r++) {
      let c1 = 0;
      let c2 = 0;
      for (let c = 0; c < n; c++) {
        const v = board[r][c];
        if (v !== 0) filled++;
        if (v === 1) c1++;
        else if (v === 2) c2++;

        // Horizontal 3-in-a-row
        if (c >= 2 && v !== 0 && board[r][c - 1] === v && board[r][c - 2] === v) {
          if (!reason) reason = '同一行不能连续出现 3 个相同图案';
          conflicts.add(r + ',' + c);
          conflicts.add(r + ',' + (c - 1));
          conflicts.add(r + ',' + (c - 2));
        }
      }
      if (c1 > half || c2 > half) {
        const overVal = c1 > half ? 1 : 2;
        if (!reason) reason = '第 ' + (r + 1) + ' 行' + (overVal === 1 ? '太阳' : '月亮') + '超过 ' + half + ' 个了';
        for (let c = 0; c < n; c++) {
          if (board[r][c] === overVal) conflicts.add(r + ',' + c);
        }
      }
    }

    for (let c = 0; c < n; c++) {
      let c1 = 0;
      let c2 = 0;
      for (let r = 0; r < n; r++) {
        const v = board[r][c];
        if (v === 1) c1++;
        else if (v === 2) c2++;

        // Vertical 3-in-a-row
        if (r >= 2 && v !== 0 && board[r - 1][c] === v && board[r - 2][c] === v) {
          if (!reason) reason = '同一列不能连续出现 3 个相同图案';
          conflicts.add(r + ',' + c);
          conflicts.add((r - 1) + ',' + c);
          conflicts.add((r - 2) + ',' + c);
        }
      }
      if (c1 > half || c2 > half) {
        const overVal = c1 > half ? 1 : 2;
        if (!reason) reason = '第 ' + (c + 1) + ' 列' + (overVal === 1 ? '太阳' : '月亮') + '超过 ' + half + ' 个了';
        for (let r = 0; r < n; r++) {
          if (board[r][c] === overVal) conflicts.add(r + ',' + c);
        }
      }
    }

    // Check edge clues
    const badClues = new Set();
    for (let i = 0; i < puzzle.clues.length; i++) {
      const cl = puzzle.clues[i];
      const a = board[cl.r1][cl.c1];
      const b = board[cl.r2][cl.c2];
      if (a !== 0 && b !== 0) {
        const bad = (cl.type === '=' && a !== b) || (cl.type === 'x' && a === b);
        if (bad) {
          if (!reason) reason = cl.type === '=' ? '「=」两侧必须放相同图案' : '「×」两侧必须放不同图案';
          conflicts.add(cl.r1 + ',' + cl.c1);
          conflicts.add(cl.r2 + ',' + cl.c2);
          badClues.add(i);
        }
      }
    }

    const solved = filled === n * n && conflicts.size === 0;
    return {
      filled: filled,
      total: n * n,
      conflicts: conflicts,
      badClues: badClues,
      reason: reason,
      solved: solved
    };
  }

  function getHint(puzzle, board) {
    const n = puzzle.size;
    const sol = puzzle.solution;

    // 1. Fix any wrong user placement
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (board[r][c] !== 0 && board[r][c] !== sol[r][c]) {
          return {
            r: r,
            c: c,
            val: sol[r][c],
            message: '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列应为' + (sol[r][c] === 1 ? '太阳 ☀️' : '月亮 🌙') + '，已修正'
          };
        }
      }
    }

    // 2. Reveal an empty cell (prefer one next to a filled cell or clue)
    let best = null;
    let bestScore = -1;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (board[r][c] !== 0) continue;
        let sc = 0;
        if (r > 0 && board[r - 1][c] !== 0) sc++;
        if (r + 1 < n && board[r + 1][c] !== 0) sc++;
        if (c > 0 && board[r][c - 1] !== 0) sc++;
        if (c + 1 < n && board[r][c + 1] !== 0) sc++;
        if (sc > bestScore) {
          bestScore = sc;
          best = [r, c];
        }
      }
    }

    if (best) {
      const v = sol[best[0]][best[1]];
      return {
        r: best[0],
        c: best[1],
        val: v,
        message: '提示：第 ' + (best[0] + 1) + ' 行第 ' + (best[1] + 1) + ' 列应放 ' + (v === 1 ? '☀️ 太阳' : '🌙 月亮')
      };
    }
    return null;
  }

  function buildShareText(puzzle, elapsedSec, hintsUsed, label) {
    const mins = Math.floor(elapsedSec / 60);
    const secs = String(Math.floor(elapsedSec % 60)).padStart(2, '0');
    const timeStr = (mins > 0 ? mins + '分' : '') + secs + '秒';
    const lines = [
      '☀️🌙 日月平衡 Tango · ' + (label || '每日挑战'),
      '⏱ 用时 ' + timeStr + (hintsUsed === 0 ? ' · 零提示完美通关！' : ' · 提示×' + hintsUsed),
      '☀️🌙☀️🌙🌙☀️\n🌙☀️🌙☀️☀️🌙',
      '全网今日同一题，你能几秒推理完？'
    ];
    return lines.join('\n');
  }

  const exported = {
    generatePuzzle: generatePuzzle,
    solveTango: solveTango,
    evaluateBoard: evaluateBoard,
    getHint: getHint,
    buildShareText: buildShareText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Tango = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
