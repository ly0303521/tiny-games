(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.ArrowPop.PRNG;

  const DIR_VEC = {
    U: { dr: -1, dc: 0 },
    D: { dr: 1, dc: 0 },
    L: { dr: 0, dc: -1 },
    R: { dr: 0, dc: 1 }
  };

  const PILLAR_ID = -9;

  // Vibrant tactile neo-geometric palette
  const BLOCK_COLORS = [
    { main: '#38BDF8', dark: '#0284C7', light: '#7DD3FC', glow: 'rgba(56,189,248,0.45)' }, // Sky
    { main: '#FB7185', dark: '#E11D48', light: '#FDA4AF', glow: 'rgba(251,113,133,0.45)' }, // Coral
    { main: '#34D399', dark: '#059669', light: '#6EE7B7', glow: 'rgba(52,211,153,0.45)' }, // Mint
    { main: '#FBBF24', dark: '#D97706', light: '#FDE68A', glow: 'rgba(251,191,36,0.45)' }, // Amber
    { main: '#A78BFA', dark: '#7C3AED', light: '#C4B5FD', glow: 'rgba(167,139,250,0.45)' }, // Violet
    { main: '#FB923C', dark: '#EA580C', light: '#FDBA74', glow: 'rgba(251,146,60,0.45)' }  // Peach
  ];

  // Key-Lock pair badge colors (distinct from block base colors)
  const KEY_PALETTE = [
    { color: '#FACC15', dark: '#854D0E', name: '金' },
    { color: '#F472B6', dark: '#9D174D', name: '粉' },
    { color: '#22D3EE', dark: '#155E75', name: '青' }
  ];

  function createMask(rows, cols, shape) {
    const mask = [];
    const cr = (rows - 1) * 0.5;
    const cc = (cols - 1) * 0.5;

    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        let on = true;
        if (shape === 'diamond') {
          const dist = Math.abs(r - cr) / (rows * 0.52) + Math.abs(c - cc) / (cols * 0.52);
          on = dist <= 1.28;
        } else if (shape === 'cross') {
          const inV = Math.abs(c - cc) <= cols * 0.27;
          const inH = Math.abs(r - cr) <= rows * 0.27;
          on = inV || inH;
        } else if (shape === 'octa') {
          const corner =
            (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1);
          on = !corner;
        } else if (shape === 'fortress') {
          const isCenterHole =
            rows >= 7 &&
            Math.abs(r - cr) <= 0.6 &&
            Math.abs(c - cc) <= 0.6;
          on = !isCenterHole;
        } else if (shape === 'heart') {
          const nx = (c - cc) / Math.max(1, cc);
          const ny = -(r - cr) / Math.max(1, cr);
          const v = Math.pow(nx * nx + ny * ny - 0.88, 3) - nx * nx * ny * ny * ny;
          on = v <= 0.12 || (Math.abs(nx) <= 0.68 && Math.abs(ny) <= 0.42);
          if (r === 0 && Math.abs(c - cc) < 0.6) on = false;
          if (r === rows - 1 && Math.abs(c - cc) > 0.6) on = false;
        }
        row.push(on);
      }
      mask.push(row);
    }
    return mask;
  }

  function placeSteelPillars(mask, count, rng) {
    if (!count || count <= 0) return [];
    const rows = mask.length;
    const cols = mask[0].length;
    const cands = [];
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        if (mask[r][c]) cands.push([r, c]);
      }
    }
    PRNG.shuffle(cands, rng);

    const pillars = [];
    for (let i = 0; i < cands.length && pillars.length < count; i++) {
      const r = cands[i][0];
      const c = cands[i][1];
      // Space pillars apart so they form corridors instead of solid dead zones
      let tooClose = false;
      for (let j = 0; j < pillars.length; j++) {
        if (Math.abs(pillars[j][0] - r) <= 1 && Math.abs(pillars[j][1] - c) <= 1) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        pillars.push([r, c]);
      }
    }
    return pillars;
  }

  function packBlocks(mask, pillars, rng, targetDensity, allowLong) {
    const rows = mask.length;
    const cols = mask[0].length;
    const occ = [];
    for (let r = 0; r < rows; r++) occ.push(new Int16Array(cols).fill(-1));

    for (let i = 0; i < pillars.length; i++) {
      occ[pillars[i][0]][pillars[i][1]] = PILLAR_ID;
    }

    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (mask[r][c] && occ[r][c] === -1) cells.push([r, c]);
      }
    }
    PRNG.shuffle(cells, rng);

    const blocks = [];
    let nextId = 1;
    let filledCells = 0;
    const maxFilled = Math.floor(cells.length * (targetDensity || 0.92));

    function canPlace(r, c, dr, dc, len) {
      for (let k = 0; k < len; k++) {
        const rr = r + dr * k;
        const cc = c + dc * k;
        if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) return false;
        if (!mask[rr][cc] || occ[rr][cc] !== -1) return false;
      }
      return true;
    }

    function place(r, c, dr, dc, len) {
      const id = nextId++;
      const bCells = [];
      for (let k = 0; k < len; k++) {
        const rr = r + dr * k;
        const cc = c + dc * k;
        occ[rr][cc] = id;
        bCells.push([rr, cc]);
      }
      blocks.push({
        id: id,
        r: r,
        c: c,
        w: dc === 1 ? len : 1,
        h: dr === 1 ? len : 1,
        orientation: len === 1 ? 'S' : dc === 1 ? 'H' : 'V',
        cells: bCells,
        dir: null,
        kind: 'normal',
        ice: 0,
        keyGroup: 0,
        keyRole: null,
        colorIdx: Math.floor(rng() * BLOCK_COLORS.length)
      });
      filledCells += len;
    }

    // Pass 1: Place 2, 3 (and occasionally 4 on large grids) length arrows
    for (let i = 0; i < cells.length && filledCells < maxFilled; i++) {
      const r = cells[i][0];
      const c = cells[i][1];
      if (occ[r][c] !== -1) continue;

      const preferHoriz = rng() < 0.5;
      const lengths = allowLong && rng() < 0.16 ? [4, 3, 2] : rng() < 0.38 ? [3, 2] : [2, 3];
      const axes = preferHoriz ? [[0, 1], [1, 0]] : [[1, 0], [0, 1]];

      let placed = false;
      for (let li = 0; li < lengths.length && !placed; li++) {
        const len = lengths[li];
        for (let ai = 0; ai < axes.length && !placed; ai++) {
          const dr = axes[ai][0];
          const dc = axes[ai][1];
          if (canPlace(r, c, dr, dc, len)) {
            place(r, c, dr, dc, len);
            placed = true;
          }
        }
      }
    }

    // Pass 2: Fill sneaky 1x1 stopper pins so grids are tightly interlocking
    let miniBudget = Math.max(2, Math.floor(blocks.length * 0.24));
    for (let i = 0; i < cells.length && filledCells < maxFilled && miniBudget > 0; i++) {
      const r = cells[i][0];
      const c = cells[i][1];
      if (occ[r][c] === -1) {
        place(r, c, 0, 1, 1);
        miniBudget--;
      }
    }

    return blocks;
  }

  function getCandidateDirs(block) {
    if (block.orientation === 'H') return ['L', 'R'];
    if (block.orientation === 'V') return ['U', 'D'];
    return ['U', 'D', 'L', 'R'];
  }

  // Returns blocker ID (>0 for block, PILLAR_ID for steel pillar) or 0 if completely clear to board edge
  function castRayInGrid(grid, rows, cols, block, dir) {
    const vec = DIR_VEC[dir];
    let r = block.r;
    let c = block.c;
    if (dir === 'R') c = block.c + block.w - 1;
    else if (dir === 'D') r = block.r + block.h - 1;

    while (true) {
      r += vec.dr;
      c += vec.dc;
      if (r < 0 || r >= rows || c < 0 || c >= cols) return 0;
      const hit = grid[r][c];
      if (hit !== 0 && hit !== block.id) return hit;
    }
  }

  function analyzeRayInGrid(grid, rows, cols, block, dir) {
    const vec = DIR_VEC[dir];
    let r = block.r;
    let c = block.c;
    if (dir === 'R') c = block.c + block.w - 1;
    else if (dir === 'D') r = block.r + block.h - 1;

    const seen = new Set();
    let hitPillar = false;
    while (true) {
      r += vec.dr;
      c += vec.dc;
      if (r < 0 || r >= rows || c < 0 || c >= cols) break;
      const hit = grid[r][c];
      if (hit === PILLAR_ID) {
        hitPillar = true;
        break;
      }
      if (hit !== 0 && hit !== block.id) seen.add(hit);
    }
    return { blockers: seen, count: seen.size, hitPillar: hitPillar };
  }

  function buildGridFromBlocks(rows, cols, blocks, pillars) {
    const g = [];
    for (let r = 0; r < rows; r++) g.push(new Int16Array(cols));
    if (pillars) {
      for (let i = 0; i < pillars.length; i++) {
        g[pillars[i][0]][pillars[i][1]] = PILLAR_ID;
      }
    }
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      for (let j = 0; j < b.cells.length; j++) {
        g[b.cells[j][0]][b.cells[j][1]] = b.id;
      }
    }
    return g;
  }

  function areBlocksAdjacent(a, b) {
    for (let i = 0; i < a.cells.length; i++) {
      const ar = a.cells[i][0];
      const ac = a.cells[i][1];
      for (let j = 0; j < b.cells.length; j++) {
        const br = b.cells[j][0];
        const bc = b.cells[j][1];
        if (Math.abs(ar - br) + Math.abs(ac - bc) === 1) return true;
      }
    }
    return false;
  }

  // Chain-Peeling direction assignment:
  // For 'devil' & 'hell', refuses to create extra Turn-0 openings whenever chained moves exist,
  // producing ultra-tight 1~2 opening bottleneck puzzles with 15-30+ sequential waves!
  function assignSolvableDirections(rows, cols, blocks, pillars, rng, hardness) {
    const fullGrid = buildGridFromBlocks(rows, cols, blocks, pillars);
    const remGrid = buildGridFromBlocks(rows, cols, blocks, pillars);
    const remaining = blocks.slice();
    const peeledOrder = [];
    const peeledRank = {}; // blockId -> step index when removed

    while (remaining.length > 0) {
      const options = [];
      for (let i = 0; i < remaining.length; i++) {
        const b = remaining[i];
        const dirs = getCandidateDirs(b);
        for (let d = 0; d < dirs.length; d++) {
          const dir = dirs[d];
          if (castRayInGrid(remGrid, rows, cols, b, dir) === 0) {
            const fullInfo = analyzeRayInGrid(fullGrid, rows, cols, b, dir);
            // Compute highest peeledRank among its full blockers (rewards chaining off latest freed block!)
            let latestDep = -1;
            fullInfo.blockers.forEach(function (bid) {
              if (peeledRank[bid] !== undefined && peeledRank[bid] > latestDep) {
                latestDep = peeledRank[bid];
              }
            });
            options.push({
              idx: i,
              block: b,
              dir: dir,
              fullBlockers: fullInfo.count,
              latestDep: latestDep
            });
          }
        }
      }

      if (options.length === 0) return null;

      let chosen;
      if (hardness === 'easy') {
        options.sort(function (a, b) {
          return a.fullBlockers - b.fullBlockers + (rng() - 0.5) * 1.4;
        });
        chosen = options[0];
      } else if (hardness === 'hell' || hardness === 'devil') {
        const chained = options.filter(function (o) { return o.fullBlockers > 0; });
        const pool = chained.length > 0 ? chained : options;
        if (hardness === 'hell') {
          // Maximize direct chaining off the MOST RECENTLY freed arrow -> razor-thin single-file domino chain!
          pool.sort(function (a, b) {
            const scoreA = a.latestDep * 3.5 + a.fullBlockers * 1.8 + (rng() - 0.5) * 1.2;
            const scoreB = b.latestDep * 3.5 + b.fullBlockers * 1.8 + (rng() - 0.5) * 1.2;
            return scoreB - scoreA;
          });
          chosen = pool[0];
        } else {
          pool.sort(function (a, b) {
            const scoreA = a.latestDep * 2.2 + a.fullBlockers * 2.0 + (rng() - 0.5) * 2.0;
            const scoreB = b.latestDep * 2.2 + b.fullBlockers * 2.0 + (rng() - 0.5) * 2.0;
            return scoreB - scoreA;
          });
          chosen = pool[Math.min(pool.length - 1, Math.floor(rng() * Math.min(2, pool.length)))];
        }
      } else {
        // Medium
        options.sort(function (a, b) {
          return b.fullBlockers - a.fullBlockers + (rng() - 0.5) * 2.4;
        });
        chosen = options[Math.min(options.length - 1, Math.floor(rng() * Math.min(3, options.length)))];
      }

      chosen.block.dir = chosen.dir;
      peeledRank[chosen.block.id] = peeledOrder.length;
      peeledOrder.push(chosen.block);

      for (let j = 0; j < chosen.block.cells.length; j++) {
        remGrid[chosen.block.cells[j][0]][chosen.block.cells[j][1]] = 0;
      }
      remaining.splice(chosen.idx, 1);
    }

    return peeledOrder;
  }

  // Independent forward simulator verifying exact gameplay rules:
  // steel pillars + rays + adjacent ice thawing + bombs + key/lock pairs!
  function verifySolvable(rows, cols, blocks, pillars) {
    const active = blocks.map(function (b) {
      return {
        id: b.id,
        r: b.r,
        c: b.c,
        w: b.w,
        h: b.h,
        cells: b.cells,
        dir: b.dir,
        kind: b.kind,
        ice: b.ice,
        keyGroup: b.keyGroup || 0,
        keyRole: b.keyRole || null
      };
    });

    const grid = buildGridFromBlocks(rows, cols, active, pillars);
    const unlockedGroups = new Set();
    let initialMovable = -1;
    let waves = 0;
    let totalMovableAcrossWaves = 0;

    while (active.length > 0) {
      const movable = [];
      for (let i = 0; i < active.length; i++) {
        const b = active[i];
        if (b.ice > 0) continue;
        if (b.keyRole === 'lock' && !unlockedGroups.has(b.keyGroup)) continue;
        if (castRayInGrid(grid, rows, cols, b, b.dir) === 0) {
          movable.push(b);
        }
      }

      if (initialMovable === -1) initialMovable = movable.length;
      if (movable.length === 0) {
        return { solvable: false, initialMovable: initialMovable, waves: waves, avgWidth: 0 };
      }

      waves++;
      totalMovableAcrossWaves += movable.length;

      const removedIds = new Set(movable.map(function (b) { return b.id; }));
      for (let m = 0; m < movable.length; m++) {
        const mb = movable[m];
        for (let j = 0; j < mb.cells.length; j++) {
          grid[mb.cells[j][0]][mb.cells[j][1]] = 0;
        }
        if (mb.keyRole === 'key' && mb.keyGroup > 0) {
          unlockedGroups.add(mb.keyGroup);
        }
        const thawPower = mb.kind === 'bomb' ? 2 : 1;
        for (let k = 0; k < active.length; k++) {
          const other = active[k];
          if (other.ice > 0 && !removedIds.has(other.id) && areBlocksAdjacent(mb, other)) {
            other.ice = Math.max(0, other.ice - thawPower);
          }
        }
      }

      for (let i = active.length - 1; i >= 0; i--) {
        if (removedIds.has(active[i].id)) active.splice(i, 1);
      }
    }

    return {
      solvable: true,
      initialMovable: initialMovable,
      waves: waves,
      avgWidth: waves > 0 ? totalMovableAcrossWaves / waves : 0
    };
  }

  function getLevelConfig(levelNum, isDaily) {
    if (isDaily) {
      return {
        title: '今日炼狱拼盘',
        subtitle: '9×9 钢柱 + 钥匙锁 + 多层冰封 · 极窄突破口',
        rows: 9,
        cols: 9,
        shape: 'octa',
        density: 0.96,
        pillars: 4,
        keyPairs: 2,
        hardness: 'hell',
        bombs: 2,
        maxIce: 5,
        maxIceDepth: 3,
        hearts: 3,
        allowLong: true,
        tierTag: '炼狱'
      };
    }

    if (levelNum === 1) {
      return {
        title: '第 1 关 · 热身爽飞',
        subtitle: '点击畅通箭头飞出，清空整盘即可过关',
        rows: 5,
        cols: 5,
        shape: 'square',
        density: 0.78,
        pillars: 0,
        keyPairs: 0,
        hardness: 'easy',
        bombs: 0,
        maxIce: 0,
        maxIceDepth: 1,
        hearts: 5,
        allowLong: false,
        tierTag: '热身'
      };
    }

    if (levelNum === 2) {
      return {
        title: '第 2 关 · 爆破开路',
        subtitle: '菱形阵列 · 💥爆破箭可震碎周围冰块',
        rows: 6,
        cols: 6,
        shape: 'diamond',
        density: 0.9,
        pillars: 0,
        keyPairs: 0,
        hardness: 'medium',
        bombs: 1,
        maxIce: 1,
        maxIceDepth: 1,
        hearts: 3,
        allowLong: false,
        tierTag: '进阶'
      };
    }

    if (levelNum === 3) {
      return {
        title: '第 3 关 · 魔鬼心结',
        subtitle: '开局仅 1~2 突破口！❄️冰块需消邻箭震碎',
        rows: 7,
        cols: 7,
        shape: 'heart',
        density: 0.95,
        pillars: 0,
        keyPairs: 0,
        hardness: 'devil',
        bombs: 1,
        maxIce: 3,
        maxIceDepth: 2,
        hearts: 3,
        allowLong: false,
        tierTag: '魔鬼'
      };
    }

    if (levelNum === 4) {
      return {
        title: '第 4 关 · 钢柱迷阵',
        subtitle: '新机关：🧱固定钢柱永不移动，路线彻底收窄！',
        rows: 8,
        cols: 8,
        shape: 'fortress',
        density: 0.95,
        pillars: 3,
        keyPairs: 0,
        hardness: 'devil',
        bombs: 1,
        maxIce: 4,
        maxIceDepth: 2,
        hearts: 3,
        allowLong: true,
        tierTag: '高难'
      };
    }

    if (levelNum === 5) {
      return {
        title: '第 5 关 · 钥匙锁链',
        subtitle: '新机关：必须先放出 🔑钥匙箭，才能解锁 🔒上锁箭！',
        rows: 8,
        cols: 8,
        shape: 'octa',
        density: 0.96,
        pillars: 3,
        keyPairs: 1,
        hardness: 'hell',
        bombs: 1,
        maxIce: 4,
        maxIceDepth: 2,
        hearts: 3,
        allowLong: true,
        tierTag: '烧脑'
      };
    }

    if (levelNum === 6) {
      return {
        title: '第 6 关 · 双锁死结',
        subtitle: '9×9 高密阵列 · 2组钥匙锁 + 4钢柱 + 极窄通道',
        rows: 9,
        cols: 9,
        shape: 'square',
        density: 0.96,
        pillars: 4,
        keyPairs: 2,
        hardness: 'hell',
        bombs: 2,
        maxIce: 5,
        maxIceDepth: 3,
        hearts: 3,
        allowLong: true,
        tierTag: '炼狱'
      };
    }

    const shapes = ['octa', 'square', 'fortress', 'heart', 'diamond', 'cross'];
    const shape = shapes[(levelNum - 7) % shapes.length];
    const isMega = levelNum >= 8;
    const size = isMega ? 10 : 9;
    return {
      title: '第 ' + levelNum + ' 关 · ' + (isMega ? '宗师炼狱' : '极限迷局'),
      subtitle: size + '×' + size + ' 极窄瓶颈 · 钢柱 + 多组钥匙锁 + 深层冰封',
      rows: size,
      cols: size,
      shape: shape,
      density: 0.97,
      pillars: isMega ? 6 : 5,
      keyPairs: isMega ? 3 : 2,
      hardness: 'hell',
      bombs: 2,
      maxIce: isMega ? 7 : 5,
      maxIceDepth: 3,
      hearts: 3,
      allowLong: true,
      tierTag: isMega ? '宗师' : '炼狱'
    };
  }

  function generateLevel(levelNum, options) {
    const isDaily = Boolean(options && options.isDaily);
    const seedStr = (options && options.seed) || (isDaily ? 'daily-' + PRNG.getDateKey() : 'lvl-' + levelNum);
    const cfg = getLevelConfig(levelNum, isDaily);
    const rng = PRNG.createRng('arrowpop-v2:' + seedStr);

    let bestCandidate = null;
    let bestScore = -99999;
    const maxAttempts = cfg.hardness === 'hell' ? 55 : cfg.hardness === 'devil' ? 40 : 24;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const mask = createMask(cfg.rows, cfg.cols, cfg.shape);
      const pillars = placeSteelPillars(mask, cfg.pillars, rng);
      const blocks = packBlocks(mask, pillars, rng, cfg.density, cfg.allowLong);
      if (blocks.length < 6) continue;

      const peeled = assignSolvableDirections(cfg.rows, cfg.cols, blocks, pillars, rng, cfg.hardness);
      if (!peeled) continue;

      // 1. Place Key-Lock pairs cleanly along peeledOrder (key escapes strictly before lock!)
      // Strategically lock blocks that are geometrically open early (turning decoys into real traps!)
      if (cfg.keyPairs > 0 && peeled.length >= 10) {
        const fullGrid = buildGridFromBlocks(cfg.rows, cfg.cols, blocks, pillars);
        let groupId = 1;

        for (let p = 0; p < cfg.keyPairs && groupId <= KEY_PALETTE.length; p++) {
          // Pick a lock target in the second half (or an outer geometrically-open decoy at idx >= 3)
          let lockIdx = -1;
          for (let j = peeled.length - 1; j >= 4; j--) {
            const cand = peeled[j];
            if (cand.keyRole) continue;
            if (castRayInGrid(fullGrid, cfg.rows, cfg.cols, cand, cand.dir) === 0) {
              lockIdx = j;
              break;
            }
          }
          if (lockIdx === -1) {
            // Otherwise pick a mid-to-late block
            const minJ = Math.max(4, Math.floor(peeled.length * 0.45));
            const maxJ = peeled.length - 2;
            for (let j = minJ; j <= maxJ; j++) {
              if (!peeled[j].keyRole) {
                lockIdx = j;
                break;
              }
            }
          }
          if (lockIdx === -1) continue;

          // Pick its key earlier in peeledOrder (preferring idx 2..lockIdx-2 so player must dig!)
          let keyIdx = -1;
          const startK = Math.min(lockIdx - 1, Math.max(1, Math.floor(lockIdx * 0.45)));
          for (let k = startK; k >= 1; k--) {
            if (!peeled[k].keyRole) {
              keyIdx = k;
              break;
            }
          }
          if (keyIdx === -1) continue;

          peeled[keyIdx].keyGroup = groupId;
          peeled[keyIdx].keyRole = 'key';
          peeled[lockIdx].keyGroup = groupId;
          peeled[lockIdx].keyRole = 'lock';
          groupId++;
        }
      }

      // 2. Place Bombs (avoid overwriting keys/locks)
      let bombsLeft = cfg.bombs;
      for (let i = 2; i < peeled.length - 2 && bombsLeft > 0; i++) {
        if (!peeled[i].keyRole && peeled[i].orientation !== 'S' && rng() < 0.22) {
          peeled[i].kind = 'bomb';
          bombsLeft--;
        }
      }

      // 3. Place Multi-Layer Ice safely on blocks that have enough earlier adjacent neighbors
      let iceLeft = cfg.maxIce;
      const iceStart = Math.max(2, Math.floor(peeled.length * 0.28));
      for (let k = iceStart; k < peeled.length && iceLeft > 0; k++) {
        const target = peeled[k];
        if (target.kind === 'bomb' || target.keyRole === 'key') continue;
        let earlierAdj = 0;
        for (let j = 0; j < k; j++) {
          if (areBlocksAdjacent(peeled[j], target)) {
            earlierAdj += peeled[j].kind === 'bomb' ? 2 : 1;
          }
        }
        if (earlierAdj >= 1 && rng() < 0.52) {
          const maxLayer = Math.min(cfg.maxIceDepth || 2, earlierAdj);
          target.ice = maxLayer >= 2 && rng() < 0.65 ? maxLayer : 1;
          iceLeft--;
        }
      }

      const ver = verifySolvable(cfg.rows, cfg.cols, blocks, pillars);
      if (!ver.solvable) continue;

      // Score candidate quality!
      let quality = 0;
      if (cfg.hardness === 'easy') {
        quality = ver.initialMovable * 6 - Math.abs(blocks.length - 10) * 2;
      } else if (cfg.hardness === 'hell') {
        // Heavily reward TINY initialMovable (1..2), narrow avgWidth, deep waves, and dense blocks!
        const openBonus = ver.initialMovable === 1 ? 65 : ver.initialMovable === 2 ? 48 : -ver.initialMovable * 14;
        const narrowBonus = Math.max(0, (4.0 - ver.avgWidth) * 25);
        quality = openBonus + narrowBonus + ver.waves * 7 + blocks.length * 1.4;
      } else if (cfg.hardness === 'devil') {
        const openBonus = ver.initialMovable <= 2 ? 45 : ver.initialMovable === 3 ? 20 : -ver.initialMovable * 10;
        const narrowBonus = Math.max(0, (4.2 - ver.avgWidth) * 18);
        quality = openBonus + narrowBonus + ver.waves * 6 + blocks.length;
      } else {
        quality = ver.waves * 5 - Math.abs(ver.initialMovable - 3) * 6 + blocks.length;
      }

      if (quality > bestScore) {
        bestScore = quality;
        bestCandidate = {
          levelNum: levelNum,
          isDaily: isDaily,
          seed: seedStr,
          title: cfg.title,
          subtitle: cfg.subtitle,
          tierTag: cfg.tierTag,
          rows: cfg.rows,
          cols: cfg.cols,
          shape: cfg.shape,
          hearts: cfg.hearts,
          pillars: pillars,
          blocks: blocks,
          stats: ver
        };
      }

      if (
        (cfg.hardness === 'easy' && ver.initialMovable >= 4) ||
        (cfg.hardness === 'hell' && ver.initialMovable <= 2 && ver.avgWidth <= 2.3 && ver.waves >= 12 && attempt >= 16) ||
        (cfg.hardness === 'devil' && ver.initialMovable <= 2 && ver.waves >= 8 && attempt >= 12)
      ) {
        break;
      }
    }

    if (!bestCandidate) {
      const mask = createMask(5, 5, 'square');
      const blocks = packBlocks(mask, [], PRNG.createRng('fb-' + levelNum), 0.78, false);
      assignSolvableDirections(5, 5, blocks, [], PRNG.createRng('fb-d-' + levelNum), 'easy');
      bestCandidate = {
        levelNum: levelNum,
        isDaily: isDaily,
        seed: seedStr,
        title: cfg.title,
        subtitle: cfg.subtitle,
        tierTag: cfg.tierTag || '挑战',
        rows: 5,
        cols: 5,
        shape: 'square',
        hearts: cfg.hearts,
        pillars: [],
        blocks: blocks,
        stats: verifySolvable(5, 5, blocks, [])
      };
    }

    return bestCandidate;
  }

  function reshuffleBlocks(rows, cols, activeBlocks, pillars, seedHint) {
    const rng = PRNG.createRng('reshuffle:' + (seedHint || Date.now()));
    const clones = activeBlocks.map(function (b) {
      return {
        id: b.id,
        r: b.r,
        c: b.c,
        w: b.w,
        h: b.h,
        orientation: b.orientation,
        cells: b.cells,
        dir: b.dir,
        kind: b.kind,
        ice: 0,
        keyGroup: 0,
        keyRole: null
      };
    });

    for (let attempt = 0; attempt < 20; attempt++) {
      const peeled = assignSolvableDirections(rows, cols, clones, pillars || [], rng, 'easy');
      if (peeled) {
        const dirMap = {};
        for (let i = 0; i < clones.length; i++) {
          dirMap[clones[i].id] = clones[i].dir;
        }
        return dirMap;
      }
    }
    return null;
  }

  const exported = {
    DIR_VEC: DIR_VEC,
    PILLAR_ID: PILLAR_ID,
    BLOCK_COLORS: BLOCK_COLORS,
    KEY_PALETTE: KEY_PALETTE,
    castRayInGrid: castRayInGrid,
    buildGridFromBlocks: buildGridFromBlocks,
    areBlocksAdjacent: areBlocksAdjacent,
    verifySolvable: verifySolvable,
    generateLevel: generateLevel,
    reshuffleBlocks: reshuffleBlocks
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.LevelGen = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
