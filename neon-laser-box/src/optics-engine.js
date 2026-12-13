(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.NeonLaserBox.PRNG;

  const DIRS = {
    U: { dr: -1, dc: 0 },
    D: { dr: 1, dc: 0 },
    L: { dr: 0, dc: -1 },
    R: { dr: 0, dc: 1 }
  };

  const LASER_COLORS = {
    cyan: '#38BDF8',
    ruby: '#FB7185'
  };

  // 45-degree mirror reflection in screen coordinates (r down, c right)
  // '/' connects bottom-left to top-right
  // '\' connects top-left to bottom-right
  function reflectDir(dir, orient) {
    if (orient === '/') {
      if (dir === 'R') return 'U';
      if (dir === 'U') return 'R';
      if (dir === 'L') return 'D';
      if (dir === 'D') return 'L';
    } else {
      if (dir === 'R') return 'D';
      if (dir === 'D') return 'R';
      if (dir === 'L') return 'U';
      if (dir === 'U') return 'L';
    }
    return dir;
  }

  function requiredOrient(inDir, outDir) {
    if (reflectDir(inDir, '/') === outDir) return '/';
    if (reflectDir(inDir, '\\') === outDir) return '\\';
    return null;
  }

  function flipOrient(orient) {
    return orient === '/' ? '\\' : '/';
  }

  function perpendicularDirs(dir) {
    return dir === 'U' || dir === 'D' ? ['L', 'R'] : ['U', 'D'];
  }

  function cellKey(r, c) {
    return r + ',' + c;
  }

  function inBounds(r, c, rows, cols) {
    return r >= 0 && r < rows && c >= 0 && c < cols;
  }

  function traceLasers(level) {
    const rows = level.rows;
    const cols = level.cols;
    const grid = level.grid;

    const segments = [];
    const sparks = [];
    const litTargetIds = {};
    const traversedCells = {};
    const hitOpticIds = {};
    const visited = {};
    let loopDetected = false;

    const queue = [];
    for (let i = 0; i < level.emitters.length; i++) {
      const e = level.emitters[i];
      queue.push({
        r: e.r,
        c: e.c,
        dir: e.dir,
        color: e.color || LASER_COLORS.cyan
      });
    }

    const MAX_QUEUE_OPS = rows * cols * 12 + 128;
    let ops = 0;

    while (queue.length > 0 && ops < MAX_QUEUE_OPS) {
      ops++;
      const ray = queue.shift();
      const stateKey = ray.r + ',' + ray.c + ',' + ray.dir + ',' + ray.color;
      if (visited[stateKey]) {
        loopDetected = true;
        continue;
      }
      visited[stateKey] = true;

      const delta = DIRS[ray.dir];
      const dr = delta.dr;
      const dc = delta.dc;

      const startX = ray.c + 0.5;
      const startY = ray.r + 0.5;
      let curR = ray.r;
      let curC = ray.c;

      const maxLineSteps = Math.max(rows, cols) + 2;
      for (let step = 0; step < maxLineSteps; step++) {
        const nr = curR + dr;
        const nc = curC + dc;

        if (!inBounds(nr, nc, rows, cols)) {
          const endX = curC + 0.5 + dc * 0.5;
          const endY = curR + 0.5 + dr * 0.5;
          segments.push({
            x1: startX,
            y1: startY,
            x2: endX,
            y2: endY,
            color: ray.color,
            dir: ray.dir,
            length: Math.abs(endX - startX) + Math.abs(endY - startY)
          });
          break;
        }

        const cell = grid[nr][nc];
        if (cell && (cell.type === 'wall' || cell.type === 'emitter')) {
          const stopX = curC + 0.5 + dc * 0.5;
          const stopY = curR + 0.5 + dr * 0.5;
          segments.push({
            x1: startX,
            y1: startY,
            x2: stopX,
            y2: stopY,
            color: ray.color,
            dir: ray.dir,
            length: Math.abs(stopX - startX) + Math.abs(stopY - startY)
          });
          sparks.push({ x: stopX, y: stopY, color: ray.color, kind: 'absorb' });
          break;
        }

        curR = nr;
        curC = nc;
        traversedCells[cellKey(curR, curC)] = true;

        if (cell && cell.type === 'target') {
          litTargetIds[cell.id] = ray.color;
          const tKey = curR + ',' + curC + ',' + ray.dir + ',' + ray.color;
          if (visited[tKey]) {
            loopDetected = true;
            segments.push({
              x1: startX,
              y1: startY,
              x2: curC + 0.5,
              y2: curR + 0.5,
              color: ray.color,
              dir: ray.dir,
              length: Math.abs(curC + 0.5 - startX) + Math.abs(curR + 0.5 - startY)
            });
            break;
          }
          visited[tKey] = true;
          continue;
        }

        if (cell && (cell.type === 'mirror' || cell.type === 'splitter')) {
          hitOpticIds[cell.id] = true;
          const hitX = curC + 0.5;
          const hitY = curR + 0.5;
          segments.push({
            x1: startX,
            y1: startY,
            x2: hitX,
            y2: hitY,
            color: ray.color,
            dir: ray.dir,
            length: Math.abs(hitX - startX) + Math.abs(hitY - startY)
          });

          const refDir = reflectDir(ray.dir, cell.orient);
          if (cell.type === 'mirror') {
            sparks.push({ x: hitX, y: hitY, color: ray.color, kind: 'reflect' });
            queue.push({ r: curR, c: curC, dir: refDir, color: ray.color });
          } else {
            sparks.push({ x: hitX, y: hitY, color: ray.color, kind: 'split' });
            queue.push({ r: curR, c: curC, dir: ray.dir, color: ray.color });
            queue.push({ r: curR, c: curC, dir: refDir, color: ray.color });
          }
          break;
        }

        // Empty cell
        const eKey = curR + ',' + curC + ',' + ray.dir + ',' + ray.color;
        if (visited[eKey]) {
          loopDetected = true;
          segments.push({
            x1: startX,
            y1: startY,
            x2: curC + 0.5,
            y2: curR + 0.5,
            color: ray.color,
            dir: ray.dir,
            length: Math.abs(curC + 0.5 - startX) + Math.abs(curR + 0.5 - startY)
          });
          break;
        }
        visited[eKey] = true;
      }
    }

    const litCount = Object.keys(litTargetIds).length;
    const totalTargets = level.targets.length;

    return {
      segments: segments,
      sparks: sparks,
      litTargetIds: litTargetIds,
      litCount: litCount,
      totalTargets: totalTargets,
      solved: totalTargets > 0 && litCount === totalTargets,
      traversedCells: traversedCells,
      hitOpticIds: hitOpticIds,
      loopDetected: loopDetected
    };
  }

  function getRecipe(levelNum, isDaily, dateKey) {
    if (isDaily) {
      const h = PRNG.hashString('daily-size-' + (dateKey || ''));
      const size = h % 2 === 0 ? 6 : 7;
      return {
        size: size,
        numEmitters: size === 7 ? 2 : 1,
        bouncesPerEmitter: size === 7 ? 3 : 4,
        splitters: size === 7 ? 2 : 1,
        minTargets: size === 7 ? 4 : 3,
        maxTargets: size === 7 ? 5 : 4,
        walls: size === 7 ? 7 : 5,
        decoys: 3
      };
    }

    if (levelNum === 1) {
      return {
        size: 5,
        numEmitters: 1,
        bouncesPerEmitter: 2,
        splitters: 0,
        minTargets: 1,
        maxTargets: 2,
        walls: 2,
        decoys: 1
      };
    }
    if (levelNum === 2) {
      return {
        size: 5,
        numEmitters: 1,
        bouncesPerEmitter: 3,
        splitters: 0,
        minTargets: 2,
        maxTargets: 2,
        walls: 3,
        decoys: 1
      };
    }
    if (levelNum === 3) {
      return {
        size: 5,
        numEmitters: 1,
        bouncesPerEmitter: 4,
        splitters: 0,
        minTargets: 2,
        maxTargets: 2,
        walls: 3,
        decoys: 2
      };
    }
    if (levelNum <= 6) {
      return {
        size: 6,
        numEmitters: 1,
        bouncesPerEmitter: levelNum === 4 ? 3 : 4,
        splitters: 1,
        minTargets: 2,
        maxTargets: 3,
        walls: 4,
        decoys: 2
      };
    }
    if (levelNum <= 10) {
      return {
        size: 6,
        numEmitters: 2,
        bouncesPerEmitter: 3,
        splitters: 1,
        minTargets: 3,
        maxTargets: 4,
        walls: 5,
        decoys: 2
      };
    }
    if (levelNum <= 15) {
      return {
        size: 7,
        numEmitters: 2,
        bouncesPerEmitter: 3,
        splitters: 2,
        minTargets: 4,
        maxTargets: 5,
        walls: 7,
        decoys: 3
      };
    }
    return {
      size: 7,
      numEmitters: 2,
      bouncesPerEmitter: 4,
      splitters: 2,
      minTargets: 4,
      maxTargets: 5,
      walls: 8,
      decoys: 3
    };
  }

  function getLevelTitle(levelNum, isDaily, hasSplitter, numEmitters) {
    if (isDaily) return '今日光路';
    if (levelNum === 1) return '镜面初启';
    if (levelNum === 2) return '折光校准';
    if (levelNum === 3) return '多角回廊';
    if (levelNum === 4) return '分光棱镜';
    if (numEmitters >= 2 && hasSplitter) return '双束交辉';
    if (hasSplitter) return '棱镜矩阵';
    return '量子光路';
  }

  function buildAttempt(levelNum, recipe, rng, isDaily, dateKey) {
    const N = recipe.size;
    const grid = [];
    for (let r = 0; r < N; r++) {
      grid.push(new Array(N).fill(null));
    }

    const emitters = [];
    const targets = [];
    const optics = [];
    const walls = [];
    const beamCells = {};
    let nextId = 1;

    // Candidate border emitter slots (avoid corners so beams always have two turn choices)
    const edgeSlots = [];
    for (let i = 1; i < N - 1; i++) {
      edgeSlots.push({ r: 0, c: i, dir: 'D' });
      edgeSlots.push({ r: N - 1, c: i, dir: 'U' });
      edgeSlots.push({ r: i, c: 0, dir: 'R' });
      edgeSlots.push({ r: i, c: N - 1, dir: 'L' });
    }
    PRNG.shuffle(edgeSlots, rng);

    const emitterColors = [LASER_COLORS.cyan, LASER_COLORS.ruby];
    let splittersPlaced = 0;

    function markLineBeam(r0, c0, r1, c1) {
      const dr = r1 === r0 ? 0 : r1 > r0 ? 1 : -1;
      const dc = c1 === c0 ? 0 : c1 > c0 ? 1 : -1;
      let rr = r0;
      let cc = c0;
      while (true) {
        beamCells[cellKey(rr, cc)] = true;
        if (rr === r1 && cc === c1) break;
        rr += dr;
        cc += dc;
      }
    }

    function markTailBeam(r0, c0, dir) {
      const d = DIRS[dir];
      let rr = r0 + d.dr;
      let cc = c0 + d.dc;
      while (inBounds(rr, cc, N, N)) {
        if (grid[rr][cc] && (grid[rr][cc].type === 'wall' || grid[rr][cc].type === 'emitter' || grid[rr][cc].type === 'mirror' || grid[rr][cc].type === 'splitter')) {
          break;
        }
        beamCells[cellKey(rr, cc)] = true;
        rr += d.dr;
        cc += d.dc;
      }
    }

    function collectRaySteps(r, c, dir) {
      const d = DIRS[dir];
      const steps = [];
      let rr = r + d.dr;
      let cc = c + d.dc;
      while (inBounds(rr, cc, N, N)) {
        if (grid[rr][cc] !== null) break;
        steps.push({ r: rr, c: cc });
        rr += d.dr;
        cc += d.dc;
      }
      return steps;
    }

    function hasFreeSpace(r, c, dir) {
      const d = DIRS[dir];
      const nr = r + d.dr;
      const nc = c + d.dc;
      return inBounds(nr, nc, N, N) && grid[nr][nc] === null;
    }

    // Carve paths for each emitter
    let emittersCreated = 0;
    for (let s = 0; s < edgeSlots.length && emittersCreated < recipe.numEmitters; s++) {
      const slot = edgeSlots[s];
      if (grid[slot.r][slot.c] !== null || beamCells[cellKey(slot.r, slot.c)]) continue;
      // Ensure emitter has at least 2 open cells ahead
      const initialSteps = collectRaySteps(slot.r, slot.c, slot.dir);
      if (initialSteps.length < 2) continue;

      const emColor = emitterColors[emittersCreated % emitterColors.length];
      const emitterCell = {
        id: 'em_' + nextId++,
        type: 'emitter',
        r: slot.r,
        c: slot.c,
        dir: slot.dir,
        color: emColor
      };
      grid[slot.r][slot.c] = emitterCell;
      emitters.push(emitterCell);
      beamCells[cellKey(slot.r, slot.c)] = true;
      emittersCreated++;

      // Branch queue for this emitter
      const branches = [
        {
          r: slot.r,
          c: slot.c,
          dir: slot.dir,
          bouncesLeft: recipe.bouncesPerEmitter,
          depth: 0
        }
      ];

      while (branches.length > 0) {
        const br = branches.shift();
        const steps = collectRaySteps(br.r, br.c, br.dir);
        if (steps.length === 0) continue;

        const wantSplit =
          splittersPlaced < recipe.splitters &&
          br.bouncesLeft >= 1 &&
          targets.length + branches.length < recipe.maxTargets;

        let placedOptic = false;

        if (br.bouncesLeft > 0) {
          // Find valid mirror/splitter placements along this ray
          const candidates = [];
          for (let k = 0; k < steps.length; k++) {
            const st = steps[k];
            // Never place an optic on an existing beam cell to preserve earlier beams
            if (beamCells[cellKey(st.r, st.c)]) continue;
            const perp = perpendicularDirs(br.dir);
            const validTurns = [];
            for (let p = 0; p < perp.length; p++) {
              if (hasFreeSpace(st.r, st.c, perp[p])) {
                validTurns.push(perp[p]);
              }
            }
            if (validTurns.length === 0) continue;
            const canContinue = hasFreeSpace(st.r, st.c, br.dir);
            candidates.push({
              r: st.r,
              c: st.c,
              validTurns: validTurns,
              canContinue: canContinue,
              dist: k + 1
            });
          }

          if (candidates.length > 0) {
            let chosen = null;
            let asSplitter = false;

            if (wantSplit) {
              const splitCands = candidates.filter(function (cnd) { return cnd.canContinue; });
              if (splitCands.length > 0) {
                chosen = PRNG.pick(splitCands, rng);
                asSplitter = true;
              }
            }
            if (!chosen) {
              // Prefer distance >= 2 when possible for cleaner geometry
              const farCands = candidates.filter(function (cnd) { return cnd.dist >= 2; });
              chosen = PRNG.pick(farCands.length > 0 ? farCands : candidates, rng);
            }

            const turnDir = PRNG.pick(chosen.validTurns, rng);
            const solOrient = requiredOrient(br.dir, turnDir);
            if (solOrient) {
              markLineBeam(br.r, br.c, chosen.r, chosen.c);
              const opticCell = {
                id: (asSplitter ? 'sp_' : 'mi_') + nextId++,
                type: asSplitter ? 'splitter' : 'mirror',
                r: chosen.r,
                c: chosen.c,
                orient: solOrient,
                solutionOrient: solOrient,
                initialOrient: solOrient,
                isDecoy: false,
                locked: false
              };
              grid[chosen.r][chosen.c] = opticCell;
              optics.push(opticCell);
              placedOptic = true;

              if (asSplitter) {
                splittersPlaced++;
                const subBounces = Math.max(1, br.bouncesLeft - 1);
                branches.push({
                  r: chosen.r,
                  c: chosen.c,
                  dir: turnDir,
                  bouncesLeft: subBounces,
                  depth: br.depth + 1
                });
                branches.push({
                  r: chosen.r,
                  c: chosen.c,
                  dir: br.dir,
                  bouncesLeft: Math.max(0, subBounces - 1),
                  depth: br.depth + 1
                });
              } else {
                branches.push({
                  r: chosen.r,
                  c: chosen.c,
                  dir: turnDir,
                  bouncesLeft: br.bouncesLeft - 1,
                  depth: br.depth + 1
                });
              }
            }
          }
        }

        if (!placedOptic) {
          // Terminate branch with a Target Crystal
          // Prefer cells not already on another beam, farther from the last mirror
          const targetCands = [];
          for (let k = 0; k < steps.length; k++) {
            const st = steps[k];
            if (grid[st.r][st.c] === null) {
              targetCands.push({ r: st.r, c: st.c, dist: k + 1, fresh: !beamCells[cellKey(st.r, st.c)] });
            }
          }
          if (targetCands.length > 0 && targets.length < recipe.maxTargets) {
            const freshCands = targetCands.filter(function (cnd) { return cnd.fresh; });
            const pool = freshCands.length > 0 ? freshCands : targetCands;
            // Bias toward the outer half of the ray
            const farPool = pool.length > 1 ? pool.slice(Math.floor(pool.length / 2)) : pool;
            const pickCell = PRNG.pick(farPool, rng);

            markLineBeam(br.r, br.c, pickCell.r, pickCell.c);
            const targetCell = {
              id: 'tg_' + nextId++,
              type: 'target',
              r: pickCell.r,
              c: pickCell.c
            };
            grid[pickCell.r][pickCell.c] = targetCell;
            targets.push(targetCell);
            markTailBeam(pickCell.r, pickCell.c, br.dir);
          } else {
            markTailBeam(br.r, br.c, br.dir);
          }
        }
      }
    }

    // If we need another target on an existing beam cell (e.g., Lv 2 with 0 splitters wants 2 targets)
    if (targets.length < recipe.minTargets) {
      // Trace solution first and place an extra target on a fresh traversed empty cell after at least 1 bounce
      const preLevel = { rows: N, cols: N, grid: grid, emitters: emitters, targets: targets };
      const preTrace = traceLasers(preLevel);
      const extraCands = [];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (grid[r][c] === null && preTrace.traversedCells[cellKey(r, c)]) {
            // Avoid placing immediately adjacent to emitter
            let nearEmitter = false;
            for (let e = 0; e < emitters.length; e++) {
              if (Math.abs(emitters[e].r - r) + Math.abs(emitters[e].c - c) <= 1) {
                nearEmitter = true;
              }
            }
            if (!nearEmitter) extraCands.push({ r: r, c: c });
          }
        }
      }
      PRNG.shuffle(extraCands, rng);
      while (targets.length < recipe.minTargets && extraCands.length > 0) {
        const pt = extraCands.pop();
        const tCell = { id: 'tg_' + nextId++, type: 'target', r: pt.r, c: pt.c };
        grid[pt.r][pt.c] = tCell;
        targets.push(tCell);
      }
    }

    if (emitters.length < recipe.numEmitters) return null;
    if (targets.length < recipe.minTargets) return null;
    if (splittersPlaced < recipe.splitters) return null;
    if (optics.length < 2) return null;

    // Verify solution trace before adding walls & decoys
    const levelObj = {
      levelNum: levelNum,
      isDaily: Boolean(isDaily),
      dateKey: dateKey || null,
      rows: N,
      cols: N,
      grid: grid,
      emitters: emitters,
      targets: targets,
      optics: optics,
      walls: walls,
      title: ''
    };

    const solTrace = traceLasers(levelObj);
    if (!solTrace.solved) return null;

    // Ensure every active optic placed so far is actually hit in the solution
    const activeOptics = [];
    for (let i = 0; i < optics.length; i++) {
      if (solTrace.hitOpticIds[optics[i].id]) {
        activeOptics.push(optics[i]);
      } else {
        // Remove unused accidental optic
        grid[optics[i].r][optics[i].c] = null;
      }
    }
    if (activeOptics.length < 2) return null;
    let activeSplitters = 0;
    for (let i = 0; i < activeOptics.length; i++) {
      if (activeOptics[i].type === 'splitter') activeSplitters++;
    }
    if (activeSplitters < recipe.splitters) return null;
    levelObj.optics = activeOptics;

    // Re-trace to get exact non-beam free cells for walls & decoys
    const cleanSolTrace = traceLasers(levelObj);
    if (!cleanSolTrace.solved) return null;

    const freeNonBeam = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c] === null && !cleanSolTrace.traversedCells[cellKey(r, c)]) {
          // Prefer cells adjacent to solution beams for dramatic visual framing
          let adj = 0;
          if (cleanSolTrace.traversedCells[cellKey(r - 1, c)]) adj++;
          if (cleanSolTrace.traversedCells[cellKey(r + 1, c)]) adj++;
          if (cleanSolTrace.traversedCells[cellKey(r, c - 1)]) adj++;
          if (cleanSolTrace.traversedCells[cellKey(r, c + 1)]) adj++;
          freeNonBeam.push({ r: r, c: c, adj: adj, jitter: rng() });
        }
      }
    }

    // Place walls (sorted by adjacency + randomness)
    freeNonBeam.sort(function (a, b) {
      return (b.adj + b.jitter * 1.4) - (a.adj + a.jitter * 1.4);
    });
    const wallCount = Math.min(recipe.walls, Math.max(0, freeNonBeam.length - recipe.decoys));
    for (let i = 0; i < wallCount; i++) {
      const cellPos = freeNonBeam.shift();
      const wCell = { id: 'wl_' + nextId++, type: 'wall', r: cellPos.r, c: cellPos.c };
      grid[cellPos.r][cellPos.c] = wCell;
      walls.push(wCell);
    }

    // Place decoy rotatable mirrors on remaining non-beam cells
    PRNG.shuffle(freeNonBeam, rng);
    const decoyCount = Math.min(recipe.decoys, freeNonBeam.length);
    for (let i = 0; i < decoyCount; i++) {
      const cellPos = freeNonBeam.shift();
      const decOrient = rng() < 0.5 ? '/' : '\\';
      const decCell = {
        id: 'dc_' + nextId++,
        type: 'mirror',
        r: cellPos.r,
        c: cellPos.c,
        orient: decOrient,
        solutionOrient: decOrient,
        initialOrient: decOrient,
        isDecoy: true,
        locked: false
      };
      grid[cellPos.r][cellPos.c] = decCell;
      levelObj.optics.push(decCell);
    }

    // Confirm solution STILL solves cleanly after walls & decoys
    const verifySol = traceLasers(levelObj);
    if (!verifySol.solved) return null;

    // Scramble active optics so initial board is genuinely unsolved
    const toFlip = activeOptics.slice();
    PRNG.shuffle(toFlip, rng);
    const minFlips = Math.min(toFlip.length, Math.max(2, Math.ceil(toFlip.length * 0.65)));

    let scrambledOk = false;
    for (let attemptFlip = 0; attemptFlip < 6; attemptFlip++) {
      // Restore first
      for (let i = 0; i < activeOptics.length; i++) {
        activeOptics[i].orient = activeOptics[i].solutionOrient;
      }
      if (attemptFlip < 4) {
        PRNG.shuffle(toFlip, rng);
        const count = Math.min(toFlip.length, minFlips + (attemptFlip % 2));
        for (let i = 0; i < count; i++) {
          toFlip[i].orient = flipOrient(toFlip[i].solutionOrient);
        }
      } else {
        // Flip ALL active optics
        for (let i = 0; i < activeOptics.length; i++) {
          activeOptics[i].orient = flipOrient(activeOptics[i].solutionOrient);
        }
      }

      const initTrace = traceLasers(levelObj);
      if (!initTrace.solved) {
        scrambledOk = true;
        break;
      }
    }

    if (!scrambledOk) return null;

    // Save initialOrient on all optics
    for (let i = 0; i < levelObj.optics.length; i++) {
      levelObj.optics[i].initialOrient = levelObj.optics[i].orient;
    }

    levelObj.title = getLevelTitle(levelNum, isDaily, activeSplitters > 0, emitters.length);
    levelObj.hasSplitter = activeSplitters > 0;
    levelObj.parMoves = activeOptics.length;
    return levelObj;
  }

  function createFallbackLevel(levelNum, isDaily, dateKey) {
    const N = 5;
    const grid = [];
    for (let r = 0; r < N; r++) grid.push(new Array(N).fill(null));
    const em = { id: 'em_1', type: 'emitter', r: 0, c: 1, dir: 'D', color: LASER_COLORS.cyan };
    const m1 = { id: 'mi_1', type: 'mirror', r: 3, c: 1, orient: '/', solutionOrient: '\\', initialOrient: '/', isDecoy: false, locked: false };
    const m2 = { id: 'mi_2', type: 'mirror', r: 3, c: 4, orient: '\\', solutionOrient: '/', initialOrient: '\\', isDecoy: false, locked: false };
    const tg = { id: 'tg_1', type: 'target', r: 1, c: 4 };
    const w1 = { id: 'wl_1', type: 'wall', r: 1, c: 2 };
    const w2 = { id: 'wl_2', type: 'wall', r: 2, c: 3 };
    grid[0][1] = em;
    grid[3][1] = m1;
    grid[3][4] = m2;
    grid[1][4] = tg;
    grid[1][2] = w1;
    grid[2][3] = w2;

    return {
      levelNum: levelNum,
      isDaily: Boolean(isDaily),
      dateKey: dateKey || null,
      rows: N,
      cols: N,
      grid: grid,
      emitters: [em],
      targets: [tg],
      optics: [m1, m2],
      walls: [w1, w2],
      title: isDaily ? '今日光路' : '镜面初启',
      hasSplitter: false,
      parMoves: 2
    };
  }

  function generateLevel(levelNum, options) {
    const opts = options || {};
    const isDaily = Boolean(opts.isDaily);
    const dateKey = opts.dateKey || PRNG.getDateKey();
    const num = Math.max(1, levelNum || 1);
    const seedStr = opts.seed !== undefined
      ? String(opts.seed)
      : isDaily
        ? 'neon-optics-daily-' + dateKey
        : 'neon-optics-level-' + num;

    const recipe = getRecipe(num, isDaily, dateKey);
    const rng = PRNG.createRng(seedStr);

    for (let tries = 0; tries < 120; tries++) {
      const lv = buildAttempt(num, recipe, rng, isDaily, dateKey);
      if (lv) return lv;
    }

    // Relax splitters/emitters slightly as secondary fallback before static fallback
    const relaxed = {
      size: recipe.size,
      numEmitters: 1,
      bouncesPerEmitter: 3,
      splitters: recipe.splitters > 0 ? 1 : 0,
      minTargets: Math.max(1, recipe.minTargets - 1),
      maxTargets: recipe.maxTargets,
      walls: Math.max(2, recipe.walls - 2),
      decoys: 1
    };
    for (let tries = 0; tries < 60; tries++) {
      const lv = buildAttempt(num, relaxed, rng, isDaily, dateKey);
      if (lv) return lv;
    }

    return createFallbackLevel(num, isDaily, dateKey);
  }

  function toggleOptic(level, r, c) {
    if (!inBounds(r, c, level.rows, level.cols)) {
      return { changed: false, cell: null, trace: traceLasers(level) };
    }
    const cell = level.grid[r][c];
    if (!cell || (cell.type !== 'mirror' && cell.type !== 'splitter')) {
      return { changed: false, cell: null, trace: traceLasers(level) };
    }
    if (cell.locked) {
      return { changed: false, locked: true, cell: cell, trace: traceLasers(level) };
    }
    cell.orient = flipOrient(cell.orient);
    return { changed: true, cell: cell, trace: traceLasers(level) };
  }

  function applyHint(level) {
    const currentTrace = traceLasers(level);
    if (currentTrace.solved) {
      return { applied: false, reason: 'already_solved', cell: null, trace: currentTrace };
    }

    // Prefer misoriented unlocked non-decoy optics currently struck by a beam
    let candidate = null;
    for (let i = 0; i < level.optics.length; i++) {
      const op = level.optics[i];
      if (!op.locked && op.orient !== op.solutionOrient && currentTrace.hitOpticIds[op.id]) {
        candidate = op;
        break;
      }
    }
    if (!candidate) {
      for (let i = 0; i < level.optics.length; i++) {
        const op = level.optics[i];
        if (!op.locked && op.orient !== op.solutionOrient) {
          candidate = op;
          break;
        }
      }
    }

    if (!candidate) {
      return { applied: false, reason: 'no_misoriented', cell: null, trace: currentTrace };
    }

    candidate.orient = candidate.solutionOrient;
    candidate.locked = true;
    return { applied: true, cell: candidate, trace: traceLasers(level) };
  }

  function resetLevel(level) {
    for (let i = 0; i < level.optics.length; i++) {
      level.optics[i].orient = level.optics[i].initialOrient;
      level.optics[i].locked = false;
    }
    return traceLasers(level);
  }

  function applySolution(level) {
    for (let i = 0; i < level.optics.length; i++) {
      level.optics[i].orient = level.optics[i].solutionOrient;
    }
    return traceLasers(level);
  }

  const exported = {
    DIRS: DIRS,
    LASER_COLORS: LASER_COLORS,
    reflectDir: reflectDir,
    requiredOrient: requiredOrient,
    flipOrient: flipOrient,
    traceLasers: traceLasers,
    generateLevel: generateLevel,
    toggleOptic: toggleOptic,
    applyHint: applyHint,
    resetLevel: resetLevel,
    applySolution: applySolution
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.OpticsEngine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
