(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.DailyLogic.PRNG;

  // Curated editorial pastel palette (8 high-contrast, colorblind-conscious hues)
  const REGION_PALETTE = [
    { name: '薰衣草', fill: '#D8C7FF', border: '#8B6CD9', emoji: '🟪' },
    { name: '蜜桃橙', fill: '#FFD1B8', border: '#E07A4A', emoji: '🟧' },
    { name: '薄荷绿', fill: '#BCEFD3', border: '#38A169', emoji: '🟩' },
    { name: '晴空蓝', fill: '#BDE2FF', border: '#3B82C4', emoji: '🟦' },
    { name: '奶油黄', fill: '#FCEAA8', border: '#C9971A', emoji: '🟨' },
    { name: '樱花粉', fill: '#FFC9DA', border: '#D65A86', emoji: '🟥' },
    { name: '海盐青', fill: '#B8EFEA', border: '#2C9A94', emoji: '🩵' },
    { name: '燕麦灰', fill: '#E2DDD5', border: '#7C756A', emoji: '⬜' }
  ];

  const DIRS4 = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function generateCrownPlacement(n, rng) {
    const cols = new Array(n).fill(-1);
    const used = new Array(n).fill(false);

    function backtrack(row) {
      if (row === n) return true;
      const order = [];
      for (let c = 0; c < n; c++) {
        if (used[c]) continue;
        if (row > 0 && Math.abs(cols[row - 1] - c) <= 1) continue;
        order.push(c);
      }
      PRNG.shuffle(order, rng);
      for (let i = 0; i < order.length; i++) {
        const c = order[i];
        cols[row] = c;
        used[c] = true;
        if (backtrack(row + 1)) return true;
        used[c] = false;
        cols[row] = -1;
      }
      return false;
    }

    return backtrack(0) ? cols : null;
  }

  function growRegions(n, crownCols, rng) {
    const regions = [];
    for (let r = 0; r < n; r++) {
      regions.push(new Array(n).fill(-1));
    }

    // Assign region IDs randomly so palette colors feel fresh
    const regionIds = [];
    for (let i = 0; i < n; i++) regionIds.push(i);
    PRNG.shuffle(regionIds, rng);

    const frontiers = [];
    const sizes = new Array(n).fill(0);
    // Give 1-2 regions smaller growth weights so puzzles have sharp logical entry points
    const weights = new Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      weights[i] = i === 0 ? 0.25 : i === 1 ? 0.45 : 0.7 + rng() * 1.3;
    }
    PRNG.shuffle(weights, rng);

    for (let i = 0; i < n; i++) {
      frontiers.push([]);
    }

    function addNeighbors(r, c, reg) {
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS4[d][0];
        const nc = c + DIRS4[d][1];
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && regions[nr][nc] === -1) {
          frontiers[reg].push(nr * n + nc);
        }
      }
    }

    for (let r = 0; r < n; r++) {
      const reg = regionIds[r];
      const c = crownCols[r];
      regions[r][c] = reg;
      sizes[reg] = 1;
      addNeighbors(r, c, reg);
    }

    let filled = n;
    const total = n * n;
    while (filled < total) {
      // Collect regions with valid unclaimed frontier cells
      let totalW = 0;
      const active = [];
      for (let reg = 0; reg < n; reg++) {
        // Prune already claimed entries from frontier
        const f = frontiers[reg];
        let write = 0;
        for (let i = 0; i < f.length; i++) {
          const idx = f[i];
          const r = (idx / n) | 0;
          const c = idx % n;
          if (regions[r][c] === -1) {
            f[write++] = idx;
          }
        }
        f.length = write;
        if (f.length > 0) {
          // Slightly favor smaller regions if another got huge, while keeping variety
          const w = weights[reg] / (1 + sizes[reg] * 0.14);
          active.push({ reg: reg, w: w });
          totalW += w;
        }
      }

      if (active.length === 0) break;

      let pick = rng() * totalW;
      let chosenReg = active[0].reg;
      for (let i = 0; i < active.length; i++) {
        pick -= active[i].w;
        if (pick <= 0) {
          chosenReg = active[i].reg;
          break;
        }
      }

      const f = frontiers[chosenReg];
      // Prefer compact/snaky mix by picking random frontier cell
      const fi = Math.floor(rng() * f.length);
      const cellIdx = f[fi];
      f[fi] = f[f.length - 1];
      f.pop();

      const r = (cellIdx / n) | 0;
      const c = cellIdx % n;
      if (regions[r][c] !== -1) continue;

      regions[r][c] = chosenReg;
      sizes[chosenReg]++;
      filled++;
      addNeighbors(r, c, chosenReg);
    }

    return { regions: regions, sizes: sizes };
  }

  function solveQueens(regions, limit) {
    const n = regions.length;
    const maxSol = limit || 2;
    const regionCells = [];
    for (let i = 0; i < n; i++) regionCells.push([]);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        regionCells[regions[r][c]].push([r, c]);
      }
    }

    const rowCrown = new Array(n).fill(-1);
    const usedCol = new Array(n).fill(false);
    const usedReg = new Array(n).fill(false);
    const solutions = [];

    function canPlace(r, c) {
      if (rowCrown[r] !== -1 || usedCol[c]) return false;
      if (r > 0 && rowCrown[r - 1] !== -1 && Math.abs(rowCrown[r - 1] - c) <= 1) return false;
      if (r + 1 < n && rowCrown[r + 1] !== -1 && Math.abs(rowCrown[r + 1] - c) <= 1) return false;
      return true;
    }

    function search(placed) {
      if (solutions.length >= maxSol) return;
      if (placed === n) {
        solutions.push(rowCrown.slice());
        return;
      }

      // MRV across both unassigned regions and unassigned rows
      let bestCandidates = null;
      let bestCount = n * n + 1;

      // Check regions
      for (let reg = 0; reg < n; reg++) {
        if (usedReg[reg]) continue;
        const cells = regionCells[reg];
        const cands = [];
        for (let i = 0; i < cells.length; i++) {
          const r = cells[i][0];
          const c = cells[i][1];
          if (canPlace(r, c)) {
            cands.push([r, c, reg]);
            if (cands.length >= bestCount) break;
          }
        }
        if (cands.length === 0) return;
        if (cands.length < bestCount) {
          bestCount = cands.length;
          bestCandidates = cands;
          if (bestCount === 1) break;
        }
      }

      // Also check rows if we haven't found a forced move (count === 1)
      if (bestCount > 1) {
        for (let r = 0; r < n; r++) {
          if (rowCrown[r] !== -1) continue;
          const cands = [];
          for (let c = 0; c < n; c++) {
            const reg = regions[r][c];
            if (!usedReg[reg] && canPlace(r, c)) {
              cands.push([r, c, reg]);
              if (cands.length >= bestCount) break;
            }
          }
          if (cands.length === 0) return;
          if (cands.length < bestCount) {
            bestCount = cands.length;
            bestCandidates = cands;
            if (bestCount === 1) break;
          }
        }
      }

      for (let i = 0; i < bestCandidates.length; i++) {
        const cand = bestCandidates[i];
        const r = cand[0];
        const c = cand[1];
        const reg = cand[2];
        rowCrown[r] = c;
        usedCol[c] = true;
        usedReg[reg] = true;
        search(placed + 1);
        rowCrown[r] = -1;
        usedCol[c] = false;
        usedReg[reg] = false;
        if (solutions.length >= maxSol) return;
      }
    }

    search(0);
    return solutions;
  }

  function isRegionContiguous(regions, targetReg) {
    const n = regions.length;
    let total = 0;
    let start = null;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (regions[r][c] === targetReg) {
          total++;
          if (!start) start = [r, c];
        }
      }
    }
    if (total === 0) return false;
    const seen = new Set();
    const queue = [start];
    seen.add(start[0] * n + start[1]);
    let visited = 0;
    while (queue.length > 0) {
      const cur = queue.shift();
      visited++;
      for (let d = 0; d < 4; d++) {
        const nr = cur[0] + DIRS4[d][0];
        const nc = cur[1] + DIRS4[d][1];
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && regions[nr][nc] === targetReg) {
          const key = nr * n + nc;
          if (!seen.has(key)) {
            seen.add(key);
            queue.push([nr, nc]);
          }
        }
      }
    }
    return visited === total;
  }

  function generatePuzzle(options) {
    const n = Math.max(5, Math.min(8, (options && options.size) || 6));
    const seedStr = (options && options.seed) || 'queens-default';
    const rng = PRNG.createRng('queens:' + n + ':' + seedStr);
    const maxAttempts = 180;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const crownCols = generateCrownPlacement(n, rng);
      if (!crownCols) continue;
      const grown = growRegions(n, crownCols, rng);
      const regions = grown.regions;
      const sizes = grown.sizes;

      // Avoid trivial all-single-cell regions or ultra-lopsided boards
      const maxSize = Math.max.apply(null, sizes);
      const singles = sizes.filter(function (s) { return s === 1; }).length;
      if (singles > Math.max(1, n - 5)) continue;
      if (maxSize > Math.ceil(n * n * 0.44)) continue;

      let sols = solveQueens(regions, 2);
      if (sols.length === 1) {
        return {
          type: 'queens',
          size: n,
          seed: seedStr,
          regions: regions,
          solution: sols[0],
          palette: REGION_PALETTE.slice(0, n)
        };
      }

      // Quick local refinement: steal one cell where alt solution differs, keeping contiguity
      if (sols.length === 2) {
        const alt = sols[0].every(function (c, r) { return c === crownCols[r]; }) ? sols[1] : sols[0];
        let refined = false;
        for (let r = 0; r < n && !refined; r++) {
          if (alt[r] !== crownCols[r]) {
            const c = alt[r];
            const oldReg = regions[r][c];
            // Never overwrite a seed crown cell of oldReg
            let isSeed = false;
            for (let sr = 0; sr < n; sr++) {
              if (sr === r && crownCols[sr] === c) isSeed = true;
            }
            if (isSeed || sizes[oldReg] <= 1) continue;

            // Try assigning (r, c) to a neighboring region (whose crown is already placed elsewhere)
            for (let d = 0; d < 4; d++) {
              const nr = r + DIRS4[d][0];
              const nc = c + DIRS4[d][1];
              if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
              const neighborReg = regions[nr][nc];
              if (neighborReg === oldReg) continue;
              regions[r][c] = neighborReg;
              if (isRegionContiguous(regions, oldReg)) {
                const check = solveQueens(regions, 2);
                if (check.length === 1) {
                  return {
                    type: 'queens',
                    size: n,
                    seed: seedStr,
                    regions: regions,
                    solution: check[0],
                    palette: REGION_PALETTE.slice(0, n)
                  };
                }
              }
              regions[r][c] = oldReg;
            }
          }
        }
      }
    }

    // Deterministic fallback (should virtually never trigger)
    const fallbackRng = PRNG.createRng('queens-fallback:' + n);
    while (true) {
      const crownCols = generateCrownPlacement(n, fallbackRng);
      const grown = growRegions(n, crownCols, fallbackRng);
      const sols = solveQueens(grown.regions, 2);
      if (sols.length === 1) {
        return {
          type: 'queens',
          size: n,
          seed: seedStr,
          regions: grown.regions,
          solution: sols[0],
          palette: REGION_PALETTE.slice(0, n)
        };
      }
    }
  }

  // Board cell values: 0 = empty, 1 = X mark, 2 = Crown
  function evaluateBoard(puzzle, board) {
    const n = puzzle.size;
    const regions = puzzle.regions;
    const crowns = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (board[r][c] === 2) crowns.push({ r: r, c: c, reg: regions[r][c] });
      }
    }

    const conflictMap = new Set();
    let reason = '';

    // Row conflicts
    const byRow = {};
    const byCol = {};
    const byReg = {};
    for (let i = 0; i < crowns.length; i++) {
      const cr = crowns[i];
      (byRow[cr.r] = byRow[cr.r] || []).push(cr);
      (byCol[cr.c] = byCol[cr.c] || []).push(cr);
      (byReg[cr.reg] = byReg[cr.reg] || []).push(cr);
    }

    Object.keys(byRow).forEach(function (k) {
      if (byRow[k].length > 1) {
        if (!reason) reason = '同一行只能放 1 个皇冠';
        byRow[k].forEach(function (cr) { conflictMap.add(cr.r + ',' + cr.c); });
      }
    });
    Object.keys(byCol).forEach(function (k) {
      if (byCol[k].length > 1) {
        if (!reason) reason = '同一列只能放 1 个皇冠';
        byCol[k].forEach(function (cr) { conflictMap.add(cr.r + ',' + cr.c); });
      }
    });
    Object.keys(byReg).forEach(function (k) {
      if (byReg[k].length > 1) {
        if (!reason) reason = '同一色块只能放 1 个皇冠';
        byReg[k].forEach(function (cr) { conflictMap.add(cr.r + ',' + cr.c); });
      }
    });

    // Diagonal / orthogonal adjacency conflicts
    for (let i = 0; i < crowns.length; i++) {
      for (let j = i + 1; j < crowns.length; j++) {
        const a = crowns[i];
        const b = crowns[j];
        if (Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1) {
          if (!reason) reason = '皇冠之间不能相邻（含斜角）';
          conflictMap.add(a.r + ',' + a.c);
          conflictMap.add(b.r + ',' + b.c);
        }
      }
    }

    const solved = crowns.length === n && conflictMap.size === 0;
    return {
      crownCount: crowns.length,
      conflicts: conflictMap,
      reason: reason,
      solved: solved
    };
  }

  function getAutoMarkCells(puzzle, r, c) {
    const n = puzzle.size;
    const reg = puzzle.regions[r][c];
    const cells = [];
    for (let rr = 0; rr < n; rr++) {
      for (let cc = 0; cc < n; cc++) {
        if (rr === r && cc === c) continue;
        const sameLine = rr === r || cc === c;
        const sameReg = puzzle.regions[rr][cc] === reg;
        const touching = Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1;
        if (sameLine || sameReg || touching) {
          cells.push([rr, cc]);
        }
      }
    }
    return cells;
  }

  function getHint(puzzle, board) {
    const n = puzzle.size;
    const sol = puzzle.solution;
    const regions = puzzle.regions;

    // 1. Wrongly placed crown
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (board[r][c] === 2 && sol[r] !== c) {
          return {
            action: 'remove_crown',
            r: r,
            c: c,
            message: '第 ' + (r + 1) + ' 行第 ' + (c + 1) + ' 列的皇冠放错啦，先移开它'
          };
        }
      }
    }

    // 2. X placed on a true crown cell
    for (let r = 0; r < n; r++) {
      const c = sol[r];
      if (board[r][c] === 1) {
        return {
          action: 'place_crown',
          r: r,
          c: c,
          message: '这里的 × 挡住了真正的皇冠！已帮你标出'
        };
      }
    }

    // 3. Find the smallest region that doesn't yet have its crown
    const regSizes = new Array(n).fill(0);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        regSizes[regions[r][c]]++;
      }
    }

    let bestR = -1;
    let bestC = -1;
    let bestMetric = 999;
    for (let r = 0; r < n; r++) {
      const c = sol[r];
      if (board[r][c] === 2) continue;
      const reg = regions[r][c];
      // Count remaining uncrossed cells in this region
      let openInReg = 0;
      for (let rr = 0; rr < n; rr++) {
        for (let cc = 0; cc < n; cc++) {
          if (regions[rr][cc] === reg && board[rr][cc] === 0) openInReg++;
        }
      }
      const metric = openInReg * 10 + regSizes[reg];
      if (metric < bestMetric) {
        bestMetric = metric;
        bestR = r;
        bestC = c;
      }
    }

    if (bestR !== -1) {
      const regName = REGION_PALETTE[regions[bestR][bestC]].name;
      return {
        action: 'place_crown',
        r: bestR,
        c: bestC,
        message: '提示：「' + regName + '」区域的皇冠就在这个格子！'
      };
    }

    return null;
  }

  function buildShareText(puzzle, elapsedSec, hintsUsed, label) {
    const mins = Math.floor(elapsedSec / 60);
    const secs = String(Math.floor(elapsedSec % 60)).padStart(2, '0');
    const timeStr = (mins > 0 ? mins + '分' : '') + secs + '秒';
    const lines = [
      '👑 皇冠谜题 · ' + (label || '每日挑战'),
      '⏱ 用时 ' + timeStr + (hintsUsed === 0 ? ' · 零提示完美通关！' : ' · 使用 ' + hintsUsed + ' 次提示')
    ];
    for (let r = 0; r < puzzle.size; r++) {
      let rowStr = '';
      for (let c = 0; c < puzzle.size; c++) {
        rowStr += puzzle.solution[r] === c ? '👑' : REGION_PALETTE[puzzle.regions[r][c]].emoji;
      }
      lines.push(rowStr);
    }
    lines.push('你能比我更快吗？');
    return lines.join('\n');
  }

  const exported = {
    REGION_PALETTE: REGION_PALETTE,
    generatePuzzle: generatePuzzle,
    solveQueens: solveQueens,
    evaluateBoard: evaluateBoard,
    getAutoMarkCells: getAutoMarkCells,
    getHint: getHint,
    buildShareText: buildShareText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Queens = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
