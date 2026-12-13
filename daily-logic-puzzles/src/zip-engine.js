(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.DailyLogic.PRNG;

  const DIRS4 = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function edgeKey(a, b) {
    return a < b ? a + '-' + b : b + '-' + a;
  }

  // Generate an organic Hamiltonian path using the Backbite Markov Chain
  function generateHamiltonianPath(n, rng) {
    const total = n * n;
    const path = [];
    for (let r = 0; r < n; r++) {
      if (r % 2 === 0) {
        for (let c = 0; c < n; c++) path.push(r * n + c);
      } else {
        for (let c = n - 1; c >= 0; c--) path.push(r * n + c);
      }
    }

    const pos = new Int16Array(total);
    for (let i = 0; i < total; i++) pos[path[i]] = i;

    const iters = total * 45;
    for (let step = 0; step < iters; step++) {
      const fromStart = rng() < 0.5;
      const u = fromStart ? path[0] : path[total - 1];
      const ur = (u / n) | 0;
      const uc = u % n;

      // Gather valid 4-neighbors not currently adjacent in path
      const cands = [];
      const curAdj = fromStart ? path[1] : path[total - 2];
      for (let d = 0; d < 4; d++) {
        const nr = ur + DIRS4[d][0];
        const nc = uc + DIRS4[d][1];
        if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
          const v = nr * n + nc;
          if (v !== curAdj) cands.push(v);
        }
      }
      if (cands.length === 0) continue;

      const v = cands[Math.floor(rng() * cands.length)];
      const k = pos[v];

      if (fromStart) {
        // Reverse path[0 .. k-1]
        let l = 0;
        let r = k - 1;
        while (l < r) {
          const tmp = path[l];
          path[l] = path[r];
          path[r] = tmp;
          pos[path[l]] = l;
          pos[path[r]] = r;
          l++;
          r--;
        }
      } else {
        // Reverse path[k+1 .. total-1]
        let l = k + 1;
        let r = total - 1;
        while (l < r) {
          const tmp = path[l];
          path[l] = path[r];
          path[r] = tmp;
          pos[path[l]] = l;
          pos[path[r]] = r;
          l++;
          r--;
        }
      }
    }

    return path;
  }

  function buildAdjacency(n, wallSet) {
    const total = n * n;
    const adj = new Array(total);
    for (let idx = 0; idx < total; idx++) {
      const r = (idx / n) | 0;
      const c = idx % n;
      const list = [];
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS4[d][0];
        const nc = c + DIRS4[d][1];
        if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
          const nb = nr * n + nc;
          if (!wallSet.has(edgeKey(idx, nb))) {
            list.push(nb);
          }
        }
      }
      adj[idx] = list;
    }
    return adj;
  }

  // Exact bounded backtracking solver with dead-end + connectivity pruning
  function solveZip(n, checkpoints, walls, limit, maxNodes) {
    const total = n * n;
    const maxSol = limit || 2;
    const nodeLimit = maxNodes || 45000;
    const wallSet = new Set(walls);
    const adj = buildAdjacency(n, wallSet);

    const cpNumAt = new Int16Array(total); // 0 if none, 1..K if checkpoint
    for (let i = 0; i < checkpoints.length; i++) {
      cpNumAt[checkpoints[i]] = i + 1;
    }

    const startCell = checkpoints[0];
    const endCell = checkpoints[checkpoints.length - 1];
    const numCP = checkpoints.length;

    const visited = new Uint8Array(total);
    const curPath = new Int16Array(total);
    const solutions = [];
    let nodes = 0;
    let aborted = false;

    const bfsQueue = new Int16Array(total);
    const bfsSeen = new Uint8Array(total);

    function isRemainingConnected(cur, remCount) {
      if (remCount <= 1) return true;
      bfsSeen.fill(0);
      let head = 0;
      let tail = 0;
      bfsQueue[tail++] = cur;
      bfsSeen[cur] = 1;
      let reachedUnvisited = 0;

      while (head < tail) {
        const u = bfsQueue[head++];
        const nbs = adj[u];
        for (let i = 0; i < nbs.length; i++) {
          const v = nbs[i];
          if (!visited[v] && !bfsSeen[v]) {
            bfsSeen[v] = 1;
            reachedUnvisited++;
            bfsQueue[tail++] = v;
          }
        }
      }
      return reachedUnvisited === remCount;
    }

    visited[startCell] = 1;
    curPath[0] = startCell;

    function dfs(depth, cur, nextCpIdx) {
      if (solutions.length >= maxSol || aborted) return;
      if (++nodes > nodeLimit) {
        aborted = true;
        return;
      }

      const rem = total - depth;
      if (rem === 0) {
        if (cur === endCell && nextCpIdx === numCP) {
          solutions.push(Array.from(curPath));
        }
        return;
      }

      // Manhattan distance pruning to next checkpoint
      const targetCell = checkpoints[nextCpIdx];
      const cr = (cur / n) | 0;
      const cc = cur % n;
      const tr = (targetCell / n) | 0;
      const tc = targetCell % n;
      const manhattan = Math.abs(cr - tr) + Math.abs(cc - tc);
      if (manhattan > rem) return;

      // Gather legal next moves
      const nbs = adj[cur];
      const legal = [];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (visited[nb]) continue;
        const cp = cpNumAt[nb];
        if (cp !== 0 && cp !== nextCpIdx + 1) continue;
        // Never step on endCell early
        if (nb === endCell && rem > 1) continue;
        legal.push(nb);
      }

      if (legal.length === 0) return;

      // Dead-end & forced-move pruning over unvisited cells
      let forcedMove = -1;
      if (rem > 1) {
        for (let cell = 0; cell < total; cell++) {
          if (visited[cell] || cell === endCell) continue;
          const cellNbs = adj[cell];
          let unvisitedDeg = 0;
          let adjToCur = false;
          for (let j = 0; j < cellNbs.length; j++) {
            const w = cellNbs[j];
            if (w === cur) adjToCur = true;
            else if (!visited[w]) unvisitedDeg++;
          }
          if (!adjToCur) {
            // Must have at least 2 unvisited neighbors (entry & exit)
            if (unvisitedDeg < 2) return;
          } else {
            // Adjacent to cur: if it has 0 other unvisited neighbors, it's a dead-end (since != endCell)
            if (unvisitedDeg === 0) return;
            // If it has only 1 other unvisited neighbor, we MUST step into it right now
            if (unvisitedDeg === 1) {
              if (forcedMove !== -1) return; // Two forced neighbors -> impossible
              forcedMove = cell;
            }
          }
        }
      }

      let candidates = legal;
      if (forcedMove !== -1) {
        if (legal.indexOf(forcedMove) === -1) return;
        candidates = [forcedMove];
      } else if (legal.length > 1) {
        // Connectivity check when branching
        if (!isRemainingConnected(cur, rem)) return;

        // Heuristic ordering: prefer lower unvisited degree (Warnsdorff) & closer to next checkpoint
        candidates.sort(function (a, b) {
          let da = 0;
          let db = 0;
          const na = adj[a];
          for (let i = 0; i < na.length; i++) if (!visited[na[i]]) da++;
          const nb = adj[b];
          for (let i = 0; i < nb.length; i++) if (!visited[nb[i]]) db++;
          if (da !== db) return da - db;
          const distA = Math.abs(((a / n) | 0) - tr) + Math.abs((a % n) - tc);
          const distB = Math.abs(((b / n) | 0) - tr) + Math.abs((b % n) - tc);
          return distA - distB;
        });
      }

      for (let i = 0; i < candidates.length; i++) {
        const nxt = candidates[i];
        visited[nxt] = 1;
        curPath[depth] = nxt;
        const cp = cpNumAt[nxt];
        dfs(depth + 1, nxt, cp === nextCpIdx + 1 ? nextCpIdx + 1 : nextCpIdx);
        visited[nxt] = 0;
        if (solutions.length >= maxSol || aborted) return;
      }
    }

    dfs(1, startCell, 1);
    return { solutions: solutions, aborted: aborted };
  }

  function pickInitialCheckpoints(n, path, rng) {
    const total = path.length;
    const targetCount = n === 5 ? 6 : n === 6 ? 8 : 10;
    const picked = new Set([0, total - 1]);

    // Identify turn indices along the path (makes checkpoints feel intentional)
    const turns = [];
    for (let i = 1; i < total - 1; i++) {
      const a = path[i - 1];
      const b = path[i];
      const c = path[i + 1];
      const dr1 = ((b / n) | 0) - ((a / n) | 0);
      const dc1 = (b % n) - (a % n);
      const dr2 = ((c / n) | 0) - ((b / n) | 0);
      const dc2 = (c % n) - (b % n);
      if (dr1 !== dr2 || dc1 !== dc2) {
        turns.push(i);
      }
    }

    // Divide path into balanced segments and pick near segment centers (preferring turns)
    const interiorCount = targetCount - 2;
    for (let s = 1; s <= interiorCount; s++) {
      const ideal = Math.round((s * (total - 1)) / (interiorCount + 1));
      let bestIdx = ideal;
      let bestDist = 999;
      for (let i = 0; i < turns.length; i++) {
        const idx = turns[i];
        if (picked.has(idx)) continue;
        const d = Math.abs(idx - ideal);
        if (d <= 2 && d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      }
      if (picked.has(bestIdx)) {
        for (let off = 1; off < total; off++) {
          if (ideal + off < total - 1 && !picked.has(ideal + off)) {
            bestIdx = ideal + off;
            break;
          }
          if (ideal - off > 0 && !picked.has(ideal - off)) {
            bestIdx = ideal - off;
            break;
          }
        }
      }
      picked.add(bestIdx);
    }

    const sortedIndices = Array.from(picked).sort(function (a, b) { return a - b; });
    return sortedIndices.map(function (idx) { return path[idx]; });
  }

  function generatePuzzle(options) {
    const n = Math.max(5, Math.min(7, (options && options.size) || 6));
    const seedStr = (options && options.seed) || 'zip-default';
    const rng = PRNG.createRng('zip:' + n + ':' + seedStr);
    const total = n * n;
    const maxWalls = n === 5 ? 5 : n === 6 ? 8 : 11;
    const maxCP = n === 5 ? 9 : n === 6 ? 12 : 15;

    for (let attempt = 0; attempt < 24; attempt++) {
      const solPath = generateHamiltonianPath(n, rng);

      // Build set of edges used by solPath
      const pathEdges = new Set();
      for (let i = 0; i < total - 1; i++) {
        pathEdges.add(edgeKey(solPath[i], solPath[i + 1]));
      }

      // Collect non-path adjacent cell pairs for potential walls
      const nonPathEdges = [];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const u = r * n + c;
          if (c + 1 < n) {
            const v = r * n + (c + 1);
            const ek = edgeKey(u, v);
            if (!pathEdges.has(ek)) nonPathEdges.push(ek);
          }
          if (r + 1 < n) {
            const v = (r + 1) * n + c;
            const ek = edgeKey(u, v);
            if (!pathEdges.has(ek)) nonPathEdges.push(ek);
          }
        }
      }
      PRNG.shuffle(nonPathEdges, rng);

      const checkpoints = pickInitialCheckpoints(n, solPath, rng);
      const cpSet = new Set(checkpoints);
      // Seed a few decorative/structural walls (2-4)
      const initialWallCount = Math.min(nonPathEdges.length, n === 5 ? 2 : n === 6 ? 4 : 5);
      const walls = nonPathEdges.slice(0, initialWallCount);
      const wallSet = new Set(walls);

      // Iteratively refine until unique solution is guaranteed!
      let unique = false;
      for (let refine = 0; refine < 14; refine++) {
        const res = solveZip(n, checkpoints, walls, 2, 40000);
        if (!res.aborted && res.solutions.length === 1) {
          unique = true;
          break;
        }
        if (res.aborted) {
          // Search space still too wide -> add a wall or checkpoint
          let added = false;
          if (walls.length < maxWalls) {
            for (let i = 0; i < nonPathEdges.length; i++) {
              if (!wallSet.has(nonPathEdges[i])) {
                wallSet.add(nonPathEdges[i]);
                walls.push(nonPathEdges[i]);
                added = true;
                break;
              }
            }
          }
          if (!added && checkpoints.length < maxCP) {
            // Split largest gap between checkpoints along solPath
            const cpIndices = checkpoints.map(function (cell) { return solPath.indexOf(cell); });
            let maxGap = -1;
            let insertAt = -1;
            for (let i = 0; i < cpIndices.length - 1; i++) {
              const gap = cpIndices[i + 1] - cpIndices[i];
              if (gap > maxGap) {
                maxGap = gap;
                insertAt = Math.floor((cpIndices[i] + cpIndices[i + 1]) / 2);
              }
            }
            if (insertAt > 0 && !cpSet.has(solPath[insertAt])) {
              cpSet.add(solPath[insertAt]);
              const allIdx = Array.from(cpSet)
                .map(function (cell) { return solPath.indexOf(cell); })
                .sort(function (a, b) { return a - b; });
              checkpoints.length = 0;
              for (let i = 0; i < allIdx.length; i++) checkpoints.push(solPath[allIdx[i]]);
              added = true;
            }
          }
          if (!added) break;
          continue;
        }

        if (res.solutions.length >= 2) {
          // Find alternate solution different from solPath
          const s0 = res.solutions[0];
          const s1 = res.solutions[1];
          const sameAsSol = s0.every(function (v, i) { return v === solPath[i]; });
          const alt = sameAsSol ? s1 : s0;

          // First try adding a wall on an edge that alt uses but solPath does NOT
          let wallAdded = false;
          if (walls.length < maxWalls) {
            const altOnlyEdges = [];
            for (let i = 0; i < total - 1; i++) {
              const ek = edgeKey(alt[i], alt[i + 1]);
              if (!pathEdges.has(ek) && !wallSet.has(ek)) {
                altOnlyEdges.push(ek);
              }
            }
            if (altOnlyEdges.length > 0) {
              const chosen = altOnlyEdges[Math.floor(rng() * altOnlyEdges.length)];
              wallSet.add(chosen);
              walls.push(chosen);
              wallAdded = true;
            }
          }

          // Otherwise promote a diverging cell on solPath to a checkpoint
          if (!wallAdded && checkpoints.length < maxCP) {
            let divIdx = -1;
            for (let i = 1; i < total - 1; i++) {
              if (alt[i] !== solPath[i] && !cpSet.has(solPath[i])) {
                divIdx = i;
                break;
              }
            }
            if (divIdx !== -1) {
              cpSet.add(solPath[divIdx]);
              const allIdx = Array.from(cpSet)
                .map(function (cell) { return solPath.indexOf(cell); })
                .sort(function (a, b) { return a - b; });
              checkpoints.length = 0;
              for (let i = 0; i < allIdx.length; i++) checkpoints.push(solPath[allIdx[i]]);
            } else {
              break;
            }
          } else if (!wallAdded) {
            break;
          }
        }
      }

      if (unique) {
        return {
          type: 'zip',
          size: n,
          seed: seedStr,
          checkpoints: checkpoints,
          walls: walls,
          solution: solPath
        };
      }
    }

    // Ultra-safe deterministic fallback (add enough walls to lock solPath uniquely)
    const fbRng = PRNG.createRng('zip-fb:' + n + ':' + seedStr);
    const solPath = generateHamiltonianPath(n, fbRng);
    const pathEdges = new Set();
    for (let i = 0; i < total - 1; i++) pathEdges.add(edgeKey(solPath[i], solPath[i + 1]));
    const walls = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const u = r * n + c;
        if (c + 1 < n) {
          const ek = edgeKey(u, u + 1);
          if (!pathEdges.has(ek)) walls.push(ek);
        }
        if (r + 1 < n) {
          const ek = edgeKey(u, u + n);
          if (!pathEdges.has(ek)) walls.push(ek);
        }
      }
    }
    const checkpoints = pickInitialCheckpoints(n, solPath, fbRng);
    return {
      type: 'zip',
      size: n,
      seed: seedStr,
      checkpoints: checkpoints,
      walls: walls,
      solution: solPath
    };
  }

  function hasWall(wallSet, a, b) {
    return wallSet.has(edgeKey(a, b));
  }

  function areOrthogonal(n, a, b) {
    const ar = (a / n) | 0;
    const ac = a % n;
    const br = (b / n) | 0;
    const bc = b % n;
    return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
  }

  function getNextCheckpointIndex(puzzle, playerPath) {
    let reached = 0;
    const cps = puzzle.checkpoints;
    for (let i = 0; i < playerPath.length; i++) {
      if (reached < cps.length && playerPath[i] === cps[reached]) {
        reached++;
      }
    }
    return reached;
  }

  function canExtendPath(puzzle, wallSet, playerPath, nextCell) {
    const n = puzzle.size;
    if (playerPath.length === 0) {
      return { ok: nextCell === puzzle.checkpoints[0], reason: '请从数字 1 开始连线' };
    }
    const head = playerPath[playerPath.length - 1];
    const finalCell = puzzle.checkpoints[puzzle.checkpoints.length - 1];
    if (head === finalCell) {
      const rem = n * n - playerPath.length;
      return {
        ok: false,
        earlyFinish: true,
        remainingEmpty: rem,
        reason: '终点 ' + puzzle.checkpoints.length + ' 必须是最后一格！还有 ' + rem + ' 个黄框空格未走，请点旧格回退绕路'
      };
    }
    if (!areOrthogonal(n, head, nextCell)) {
      return { ok: false, reason: '' };
    }
    if (hasWall(wallSet, head, nextCell)) {
      return { ok: false, reason: '这里有黑色障碍墙挡住了' };
    }
    if (playerPath.indexOf(nextCell) !== -1) {
      return { ok: false, reason: '' };
    }

    // Checkpoint ordering rule
    const cpIdx = puzzle.checkpoints.indexOf(nextCell);
    const nextExpected = getNextCheckpointIndex(puzzle, playerPath);
    if (cpIdx !== -1 && cpIdx !== nextExpected) {
      return {
        ok: false,
        reason: '必须先经过数字 ' + (nextExpected + 1) + ' 才能连到 ' + (cpIdx + 1)
      };
    }

    // Allow stepping onto final checkpoint so player clearly sees remaining empty cells!
    const total = n * n;
    if (cpIdx === puzzle.checkpoints.length - 1 && playerPath.length + 1 < total) {
      const rem = total - (playerPath.length + 1);
      return {
        ok: true,
        earlyFinish: true,
        remainingEmpty: rem,
        reason: '还差 ' + rem + ' 个黄框空格未经过！请回退绕路走满全盘再进终点'
      };
    }

    return { ok: true, reason: '' };
  }

  function isSolved(puzzle, playerPath) {
    const total = puzzle.size * puzzle.size;
    if (playerPath.length !== total) return false;
    return (
      playerPath[0] === puzzle.checkpoints[0] &&
      playerPath[total - 1] === puzzle.checkpoints[puzzle.checkpoints.length - 1] &&
      getNextCheckpointIndex(puzzle, playerPath) === puzzle.checkpoints.length
    );
  }

  // Smart hint: keeps longest matching prefix of solution and extends by 3-4 steps
  function getHintPath(puzzle, playerPath) {
    const sol = puzzle.solution;
    let matchLen = 0;
    for (let i = 0; i < playerPath.length && i < sol.length; i++) {
      if (playerPath[i] === sol[i]) matchLen++;
      else break;
    }

    const hadWrongBranch = playerPath.length > matchLen;
    const stepForward = Math.min(sol.length, Math.max(2, matchLen + 4));
    return {
      newPath: sol.slice(0, stepForward),
      matchLen: matchLen,
      message: hadWrongBranch
        ? '已帮你回退到正确分岔点，并延伸了下一步路线'
        : '已帮你接通接下来的几步路线！'
    };
  }

  function buildShareText(puzzle, elapsedSec, hintsUsed, label) {
    const mins = Math.floor(elapsedSec / 60);
    const secs = String(Math.floor(elapsedSec % 60)).padStart(2, '0');
    const timeStr = (mins > 0 ? mins + '分' : '') + secs + '秒';
    const total = puzzle.size * puzzle.size;
    const lines = [
      '⚡ 极速连线 Zip · ' + (label || '每日挑战'),
      '⏱ 用时 ' + timeStr + ' · 一笔画完 ' + total + ' 格' + (hintsUsed === 0 ? ' · 零提示！' : ' · 提示×' + hintsUsed),
      '🟦🟦🟦🟦🟦\n🟦1️⃣→2️⃣→3️⃣🟦\n🟦🟦🟦🟦🟦',
      '全网今日同一道题，敢来比手速吗？'
    ];
    return lines.join('\n');
  }

  const exported = {
    edgeKey: edgeKey,
    generatePuzzle: generatePuzzle,
    solveZip: solveZip,
    hasWall: hasWall,
    areOrthogonal: areOrthogonal,
    getNextCheckpointIndex: getNextCheckpointIndex,
    canExtendPath: canExtendPath,
    isSolved: isSolved,
    getHintPath: getHintPath,
    buildShareText: buildShareText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Zip = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
