(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.SandtrisFlow && root.SandtrisFlow.PRNG;

  const W = 80;
  const H = 136;
  const BLOCK_SIZE = 8;
  const DANGER_Y = 18;
  const DANGER_LIMIT = 1.5;
  const CLEAR_FLASH_DURATION = 0.24;
  const SAND_STEP_DT = 1 / 120; // 2 substeps per 60 FPS frame

  // 4 vivid harmonious sand colors (index 1..4)
  const COLORS = [
    null,
    { id: 1, name: 'coral', hex: '#FB7185', glow: 'rgba(251, 113, 133, 0.55)', r: 251, g: 113, b: 133 },
    { id: 2, name: 'sky', hex: '#38BDF8', glow: 'rgba(56, 189, 248, 0.55)', r: 56, g: 189, b: 248 },
    { id: 3, name: 'amber', hex: '#FBBF24', glow: 'rgba(251, 191, 36, 0.55)', r: 251, g: 191, b: 36 },
    { id: 4, name: 'mint', hex: '#34D399', glow: 'rgba(52, 211, 153, 0.55)', r: 52, g: 211, b: 153 }
  ];

  // Precomputed shade LUT: 5 colors x 32 shades x 3 channels (RGB)
  const SHADE_LEVELS = 32;
  const SHADE_LUT = new Uint8Array(5 * SHADE_LEVELS * 3);
  (function buildShadeLut() {
    for (let c = 1; c <= 4; c++) {
      const base = COLORS[c];
      for (let s = 0; s < SHADE_LEVELS; s++) {
        // delta in [-24, +24]
        const delta = Math.round(((s / (SHADE_LEVELS - 1)) * 2 - 1) * 24);
        const off = (c * SHADE_LEVELS + s) * 3;
        SHADE_LUT[off] = Math.max(0, Math.min(255, base.r + delta));
        SHADE_LUT[off + 1] = Math.max(0, Math.min(255, base.g + delta));
        SHADE_LUT[off + 2] = Math.max(0, Math.min(255, base.b + delta));
      }
    }
  })();

  const SHAPE_NAMES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  // Standard 7 Tetrominoes, 4 rotation states each, coordinates in block units (each block = 8x8 sand cells)
  const SHAPES = {
    I: [
      [[0, 1], [1, 1], [2, 1], [3, 1]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[1, 0], [1, 1], [1, 2], [1, 3]]
    ],
    O: [
      [[0, 0], [1, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 0], [0, 1], [1, 1]]
    ],
    T: [
      [[1, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [1, 2]],
      [[1, 0], [0, 1], [1, 1], [1, 2]]
    ],
    S: [
      [[1, 0], [2, 0], [0, 1], [1, 1]],
      [[1, 0], [1, 1], [2, 1], [2, 2]],
      [[1, 1], [2, 1], [0, 2], [1, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2]]
    ],
    Z: [
      [[0, 0], [1, 0], [1, 1], [2, 1]],
      [[2, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 0], [0, 1], [1, 1], [0, 2]]
    ],
    J: [
      [[0, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [0, 2], [1, 2]]
    ],
    L: [
      [[2, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1], [1, 2]]
    ]
  };

  function getShapeBounds(shapeName, rot) {
    const blocks = SHAPES[shapeName][rot & 3];
    let minX = 99;
    let maxX = -99;
    let minY = 99;
    let maxY = -99;
    for (let i = 0; i < blocks.length; i++) {
      const bx = blocks[i][0];
      const by = blocks[i][1];
      if (bx < minX) minX = bx;
      if (bx > maxX) maxX = bx;
      if (by < minY) minY = by;
      if (by > maxY) maxY = by;
    }
    return {
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      wBlocks: maxX - minX + 1,
      hBlocks: maxY - minY + 1
    };
  }

  function generatePieceGrains(rng) {
    // 4 blocks * 8 * 8 = 256 per-grain tactile shade indices
    const arr = new Uint8Array(4 * BLOCK_SIZE * BLOCK_SIZE);
    for (let b = 0; b < 4; b++) {
      for (let ly = 0; ly < BLOCK_SIZE; ly++) {
        for (let lx = 0; lx < BLOCK_SIZE; lx++) {
          const isEdge = lx === 0 || ly === 0 || lx === BLOCK_SIZE - 1 || ly === BLOCK_SIZE - 1;
          const base = isEdge ? 11 : 17;
          const jitter = Math.floor((rng() * 2 - 1) * 9);
          arr[b * BLOCK_SIZE * BLOCK_SIZE + ly * BLOCK_SIZE + lx] = Math.max(
            0,
            Math.min(SHADE_LEVELS - 1, base + jitter)
          );
        }
      }
    }
    return arr;
  }

  function createEngine(options) {
    const opts = options || {};
    const seed = opts.seed !== undefined ? opts.seed : Date.now();
    const pieceRng = PRNG.createRng(seed);
    const physRng = PRNG.createRng(String(seed) + ':phys');

    const engine = {
      W: W,
      H: H,
      BLOCK_SIZE: BLOCK_SIZE,
      DANGER_Y: DANGER_Y,
      seed: seed,
      mode: opts.mode || 'classic',

      grid: new Uint8Array(W * H),
      shade: new Uint8Array(W * H),
      clearing: new Uint8Array(W * H),

      // Reusable BFS scratch buffers (zero GC per check)
      _visited: new Uint8Array(W * H),
      _queue: new Int32Array(W * H),
      _compBuf: new Int32Array(W * H),

      pieceRng: pieceRng,
      physRng: physRng,
      shapeBag: [],
      colorBag: [],

      piece: null,
      nextPiece: null,

      score: 0,
      clearedGrains: 0,
      clearCount: 0,
      piecesDropped: 0,
      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      avalancheActive: false,

      clearingTimer: 0,
      clearingCount: 0,
      clearingColor: 1,
      clearingCentroidX: W * 0.5,
      clearingCentroidY: H * 0.6,

      tickCount: 0,
      sandAcc: 0,
      fallAcc: 0,
      lastMovedCount: 0,
      wasMoving: false,
      clearCheckCooldown: 0,

      dangerActive: false,
      dangerTimer: 0,
      dangerTickCooldown: 0,
      graceTimer: 0,
      gameOver: false,
      reviveCount: 0,

      gridDirty: true,
      leftWallColors: 0, // bitmask (1 << colorId)
      rightWallColors: 0,

      // Visual juice particles & feedback state (in sand-cell coordinates for renderer)
      particles: [],
      floatTexts: [],
      comboBanner: null,
      shake: 0,
      flashWave: 0
    };

    engine.nextPiece = drawNextSpec(engine);
    spawnNextPiece(engine);
    return engine;
  }

  function nextShapeFromBag(engine) {
    if (engine.shapeBag.length === 0) {
      engine.shapeBag = SHAPE_NAMES.slice();
      PRNG.shuffle(engine.shapeBag, engine.pieceRng);
    }
    return engine.shapeBag.pop();
  }

  function nextColorFromBag(engine) {
    if (engine.colorBag.length === 0) {
      engine.colorBag = [1, 1, 2, 2, 3, 3, 4, 4];
      PRNG.shuffle(engine.colorBag, engine.pieceRng);
    }
    return engine.colorBag.pop();
  }

  function drawNextSpec(engine) {
    const shape = nextShapeFromBag(engine);
    const color = nextColorFromBag(engine);
    return {
      shape: shape,
      color: color,
      rot: 0,
      grains: generatePieceGrains(engine.pieceRng)
    };
  }

  function canPlacePiece(engine, shapeName, rot, px, py) {
    const blocks = SHAPES[shapeName][rot & 3];
    const grid = engine.grid;
    for (let i = 0; i < blocks.length; i++) {
      const bx = px + blocks[i][0] * BLOCK_SIZE;
      const by = py + blocks[i][1] * BLOCK_SIZE;
      if (bx < 0 || bx + BLOCK_SIZE > W) return false;
      if (by + BLOCK_SIZE > H) return false;
      for (let ly = 0; ly < BLOCK_SIZE; ly++) {
        const gy = by + ly;
        if (gy < 0) continue;
        const rowOff = gy * W;
        for (let lx = 0; lx < BLOCK_SIZE; lx++) {
          if (grid[rowOff + bx + lx] !== 0) return false;
        }
      }
    }
    return true;
  }

  function spawnNextPiece(engine) {
    if (engine.gameOver) return false;
    const spec = engine.nextPiece || drawNextSpec(engine);
    engine.nextPiece = drawNextSpec(engine);

    const bounds = getShapeBounds(spec.shape, spec.rot);
    const widthCells = bounds.wBlocks * BLOCK_SIZE;
    // Align nicely to center of board (snapped to 4-cell half-block grid)
    const desiredLeft = Math.floor((W - widthCells) / 8) * 4;
    const spawnX = desiredLeft - bounds.minX * BLOCK_SIZE;
    const spawnY = -bounds.minY * BLOCK_SIZE;

    engine.piece = {
      shape: spec.shape,
      color: spec.color,
      rot: spec.rot,
      x: spawnX,
      y: spawnY,
      grains: spec.grains
    };
    engine.fallAcc = 0;

    // If spawn space is already blocked by sand, try nudging slightly up or mark danger pressure
    if (!canPlacePiece(engine, spec.shape, spec.rot, spawnX, spawnY)) {
      if (canPlacePiece(engine, spec.shape, spec.rot, spawnX, spawnY - 4)) {
        engine.piece.y = spawnY - 4;
      } else if (canPlacePiece(engine, spec.shape, spec.rot, spawnX, spawnY - 8)) {
        engine.piece.y = spawnY - 8;
      }
    }
    return true;
  }

  function movePiece(engine, dx) {
    const p = engine.piece;
    if (!p || engine.gameOver || engine.clearingTimer > 0) return 0;
    const step = dx > 0 ? 1 : -1;
    const total = Math.abs(Math.round(dx));
    let moved = 0;
    for (let i = 0; i < total; i++) {
      if (canPlacePiece(engine, p.shape, p.rot, p.x + step, p.y)) {
        p.x += step;
        moved += step;
      } else {
        break;
      }
    }
    return moved;
  }

  function rotatePiece(engine, dir) {
    const p = engine.piece;
    if (!p || engine.gameOver || engine.clearingTimer > 0) return false;
    const nextRot = (p.rot + (dir || 1) + 4) % 4;
    const kicks = [
      [0, 0],
      [-4, 0],
      [4, 0],
      [-8, 0],
      [8, 0],
      [-12, 0],
      [12, 0],
      [-16, 0],
      [16, 0],
      [0, -4],
      [-4, -4],
      [4, -4],
      [0, -8]
    ];
    for (let i = 0; i < kicks.length; i++) {
      const nx = p.x + kicks[i][0];
      const ny = p.y + kicks[i][1];
      if (canPlacePiece(engine, p.shape, nextRot, nx, ny)) {
        p.rot = nextRot;
        p.x = nx;
        p.y = ny;
        return true;
      }
    }
    return false;
  }

  function getGhostY(engine) {
    const p = engine.piece;
    if (!p) return 0;
    let gy = p.y;
    while (canPlacePiece(engine, p.shape, p.rot, p.x, gy + 1)) {
      gy++;
    }
    return gy;
  }

  function spawnParticles(engine, cellX, cellY, colorId, count, spread) {
    const col = COLORS[colorId] || COLORS[2];
    const maxCap = 240;
    for (let i = 0; i < count; i++) {
      if (engine.particles.length >= maxCap) {
        engine.particles.shift();
      }
      const angle = engine.physRng() * Math.PI * 2;
      const spd = (0.35 + engine.physRng() * 0.9) * (spread || 28);
      engine.particles.push({
        x: cellX + (engine.physRng() - 0.5) * 3,
        y: cellY + (engine.physRng() - 0.5) * 3,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - (14 + engine.physRng() * 20),
        size: 1.0 + engine.physRng() * 1.4,
        life: 0.45 + engine.physRng() * 0.45,
        maxLife: 0.9,
        color: col.hex
      });
    }
  }

  function spawnFloatText(engine, cellX, cellY, text, color, scale) {
    engine.floatTexts.push({
      x: Math.max(14, Math.min(W - 14, cellX)),
      y: Math.max(20, Math.min(H - 12, cellY)),
      vy: -16,
      text: text,
      color: color || '#FFFFFF',
      scale: scale || 1,
      life: 1.05,
      maxLife: 1.05
    });
  }

  function dissolvePiece(engine, isHardDrop, eventsOut) {
    const p = engine.piece;
    if (!p) return 0;

    if (engine.comboTimer <= 0 && !engine.avalancheActive) {
      engine.combo = 0;
    }

    const blocks = SHAPES[p.shape][p.rot & 3];
    const grid = engine.grid;
    const shade = engine.shade;
    let written = 0;
    let sumX = 0;
    let sumY = 0;

    for (let b = 0; b < blocks.length; b++) {
      const bx = p.x + blocks[b][0] * BLOCK_SIZE;
      const by = p.y + blocks[b][1] * BLOCK_SIZE;
      const grainBase = b * BLOCK_SIZE * BLOCK_SIZE;
      for (let ly = 0; ly < BLOCK_SIZE; ly++) {
        const gy = by + ly;
        if (gy < 0 || gy >= H) continue;
        const rowOff = gy * W;
        for (let lx = 0; lx < BLOCK_SIZE; lx++) {
          const gx = bx + lx;
          if (gx < 0 || gx >= W) continue;
          const idx = rowOff + gx;
          if (grid[idx] === 0) {
            grid[idx] = p.color;
            shade[idx] = p.grains[grainBase + ly * BLOCK_SIZE + lx];
            written++;
            sumX += gx;
            sumY += gy;
          }
        }
      }
    }

    engine.piecesDropped++;
    engine.gridDirty = true;
    engine.wasMoving = true;
    engine.clearCheckCooldown = 2;

    if (written > 0) {
      spawnParticles(engine, sumX / written, sumY / written, p.color, isHardDrop ? 16 : 9, isHardDrop ? 24 : 15);
    }

    const colorId = p.color;
    engine.piece = null;
    if (!engine.gameOver) {
      spawnNextPiece(engine);
    }

    if (eventsOut) {
      eventsOut.push({ type: 'dissolve', color: colorId, grains: written, isHardDrop: Boolean(isHardDrop) });
    }
    return written;
  }

  function hardDrop(engine, eventsOut) {
    const p = engine.piece;
    if (!p || engine.gameOver || engine.clearingTimer > 0) return 0;
    p.y = getGhostY(engine);
    engine.shake = Math.max(engine.shake, 1.8);
    return dissolvePiece(engine, true, eventsOut);
  }

  function stepSandOnce(engine) {
    const grid = engine.grid;
    const shade = engine.shade;
    const clearing = engine.clearing;
    const rng = engine.physRng;
    const tick = engine.tickCount++;
    let moved = 0;

    // Scan bottom-to-top, alternating L->R and R->L per row & tick to eliminate directional bias
    for (let y = H - 2; y >= 0; y--) {
      const leftToRight = ((y + tick) & 1) === 0;
      const rowOff = y * W;
      const downRowOff = rowOff + W;

      if (leftToRight) {
        for (let x = 0; x < W; x++) {
          const idx = rowOff + x;
          const c = grid[idx];
          if (c === 0 || clearing[idx] !== 0) continue;

          const downIdx = downRowOff + x;
          if (grid[downIdx] === 0) {
            grid[downIdx] = c;
            shade[downIdx] = shade[idx];
            grid[idx] = 0;
            shade[idx] = 0;
            moved++;
          } else {
            const canL = x > 0 && grid[downIdx - 1] === 0;
            const canR = x < W - 1 && grid[downIdx + 1] === 0;
            let target = -1;
            if (canL && canR) {
              target = rng() < 0.5 ? downIdx - 1 : downIdx + 1;
            } else if (canL) {
              target = downIdx - 1;
            } else if (canR) {
              target = downIdx + 1;
            }
            if (target !== -1) {
              grid[target] = c;
              shade[target] = shade[idx];
              grid[idx] = 0;
              shade[idx] = 0;
              moved++;
            }
          }
        }
      } else {
        for (let x = W - 1; x >= 0; x--) {
          const idx = rowOff + x;
          const c = grid[idx];
          if (c === 0 || clearing[idx] !== 0) continue;

          const downIdx = downRowOff + x;
          if (grid[downIdx] === 0) {
            grid[downIdx] = c;
            shade[downIdx] = shade[idx];
            grid[idx] = 0;
            shade[idx] = 0;
            moved++;
          } else {
            const canL = x > 0 && grid[downIdx - 1] === 0;
            const canR = x < W - 1 && grid[downIdx + 1] === 0;
            let target = -1;
            if (canL && canR) {
              target = rng() < 0.5 ? downIdx - 1 : downIdx + 1;
            } else if (canL) {
              target = downIdx - 1;
            } else if (canR) {
              target = downIdx + 1;
            }
            if (target !== -1) {
              grid[target] = c;
              shade[target] = shade[idx];
              grid[idx] = 0;
              shade[idx] = 0;
              moved++;
            }
          }
        }
      }
    }

    engine.lastMovedCount = moved;
    if (moved > 0) {
      engine.gridDirty = true;
    }

    // Update wall touch color masks for glowing wall guides
    let leftMask = 0;
    let rightMask = 0;
    for (let y = 0; y < H; y++) {
      const lc = grid[y * W];
      if (lc !== 0) leftMask |= 1 << lc;
      const rc = grid[y * W + (W - 1)];
      if (rc !== 0) rightMask |= 1 << rc;
    }
    engine.leftWallColors = leftMask;
    engine.rightWallColors = rightMask;

    return moved;
  }

  function checkAndStartClear(engine, eventsOut) {
    if (engine.clearingTimer > 0) return 0;

    const grid = engine.grid;
    const clearing = engine.clearing;
    const visited = engine._visited;
    const queue = engine._queue;
    const compBuf = engine._compBuf;

    visited.fill(0);

    let totalMarked = 0;
    let sumX = 0;
    let sumY = 0;
    let dominantColor = 1;
    let dominantCount = 0;

    for (let startY = 0; startY < H; startY++) {
      const startIdx = startY * W; // x = 0 (left wall)
      const c = grid[startIdx];
      if (c === 0 || visited[startIdx] !== 0) continue;

      let qHead = 0;
      let qTail = 0;
      let compLen = 0;
      let touchesRight = false;

      visited[startIdx] = 1;
      queue[qTail++] = startIdx;

      while (qHead < qTail) {
        const curr = queue[qHead++];
        compBuf[compLen++] = curr;

        const cx = curr % W;
        const cy = (curr - cx) / W;
        if (cx === W - 1) touchesRight = true;

        // 4-connected same-color BFS
        if (cy > 0) {
          const up = curr - W;
          if (visited[up] === 0 && grid[up] === c) {
            visited[up] = 1;
            queue[qTail++] = up;
          }
        }
        if (cy < H - 1) {
          const down = curr + W;
          if (visited[down] === 0 && grid[down] === c) {
            visited[down] = 1;
            queue[qTail++] = down;
          }
        }
        if (cx > 0) {
          const left = curr - 1;
          if (visited[left] === 0 && grid[left] === c) {
            visited[left] = 1;
            queue[qTail++] = left;
          }
        }
        if (cx < W - 1) {
          const right = curr + 1;
          if (visited[right] === 0 && grid[right] === c) {
            visited[right] = 1;
            queue[qTail++] = right;
          }
        }
      }

      if (touchesRight) {
        if (compLen > dominantCount) {
          dominantCount = compLen;
          dominantColor = c;
        }
        for (let i = 0; i < compLen; i++) {
          const cell = compBuf[i];
          clearing[cell] = 1;
          const cx = cell % W;
          const cy = (cell - cx) / W;
          sumX += cx;
          sumY += cy;
        }
        totalMarked += compLen;
      }
    }

    if (totalMarked > 0) {
      engine.clearingTimer = CLEAR_FLASH_DURATION;
      engine.clearingCount = totalMarked;
      engine.clearingColor = dominantColor;
      engine.clearingCentroidX = sumX / totalMarked;
      engine.clearingCentroidY = sumY / totalMarked;
      engine.combo += 1;
      if (engine.combo > engine.maxCombo) engine.maxCombo = engine.combo;
      engine.comboTimer = 4.2;
      engine.avalancheActive = true;
      engine.flashWave = 1;
      engine.gridDirty = true;

      if (eventsOut) {
        eventsOut.push({
          type: 'clear_start',
          combo: engine.combo,
          count: totalMarked,
          color: dominantColor
        });
      }
    }

    return totalMarked;
  }

  function finishClear(engine, eventsOut) {
    const grid = engine.grid;
    const shade = engine.shade;
    const clearing = engine.clearing;

    let cleared = 0;
    const sampleStep = Math.max(1, Math.floor(engine.clearingCount / 84));
    let sampleCounter = 0;

    for (let i = 0; i < W * H; i++) {
      if (clearing[i] !== 0) {
        const c = grid[i] || engine.clearingColor;
        grid[i] = 0;
        shade[i] = 0;
        clearing[i] = 0;
        cleared++;

        sampleCounter++;
        if (sampleCounter >= sampleStep) {
          sampleCounter = 0;
          const cx = i % W;
          const cy = (i - cx) / W;
          spawnParticles(engine, cx, cy, c, 1, 34);
        }
      }
    }

    const comboMul = Math.max(1, engine.combo);
    const points = cleared * comboMul;
    engine.score += points;
    engine.clearedGrains += cleared;
    engine.clearCount += 1;
    engine.clearingTimer = 0;
    engine.clearingCount = 0;
    engine.gridDirty = true;
    engine.wasMoving = true;
    engine.clearCheckCooldown = 5;
    engine.shake = Math.max(engine.shake, Math.min(7, 2.5 + comboMul * 1.1));

    const colObj = COLORS[engine.clearingColor] || COLORS[2];
    const scoreLabel = comboMul >= 2
      ? '🔥 ×' + comboMul + '  +' + points
      : '✨ +' + points;
    spawnFloatText(
      engine,
      engine.clearingCentroidX,
      engine.clearingCentroidY,
      scoreLabel,
      comboMul >= 2 ? '#FDE047' : colObj.hex,
      comboMul >= 2 ? 1.25 : 1.05
    );

    if (comboMul >= 2) {
      const titles = ['', '', '🔥 COMBO ×2', '💥 雪崩连击 ×3', '🌈 超级雪崩 ×4'];
      const label = comboMul < titles.length ? titles[comboMul] : '👑 传说雪崩 ×' + comboMul;
      engine.comboBanner = {
        text: label,
        sub: '+' + points + ' 分 (' + cleared + ' 粒流沙汽化)',
        color: comboMul >= 4 ? '#34D399' : comboMul === 3 ? '#FB7185' : '#FBBF24',
        timer: 1.65,
        maxTimer: 1.65
      };
    }

    if (eventsOut) {
      eventsOut.push({
        type: 'clear_vaporize',
        combo: comboMul,
        count: cleared,
        points: points,
        color: engine.clearingColor
      });
    }
    return { cleared: cleared, points: points, combo: comboMul };
  }

  function clearBottomRows(engine, rowCount, isRevive, eventsOut) {
    const rows = Math.max(1, Math.min(H, rowCount || 20));
    const startY = H - rows;
    const grid = engine.grid;
    const shade = engine.shade;
    const clearing = engine.clearing;

    let removed = 0;
    const sampleStride = 18;
    for (let y = startY; y < H; y++) {
      const rowOff = y * W;
      for (let x = 0; x < W; x++) {
        const idx = rowOff + x;
        const c = grid[idx];
        if (c !== 0) {
          if (removed % sampleStride === 0) {
            spawnParticles(engine, x, y, c, 1, 42);
          }
          grid[idx] = 0;
          shade[idx] = 0;
          clearing[idx] = 0;
          removed++;
        }
      }
    }

    // Even if bottom was sparse, emit celebratory rainbow sparks along the blast band
    for (let i = 0; i < 4; i++) {
      spawnParticles(engine, 12 + i * 18, H - rows * 0.5, i + 1, 7, 36);
    }

    engine.clearingTimer = 0;
    engine.clearingCount = 0;
    engine.dangerTimer = 0;
    engine.dangerActive = false;
    engine.graceTimer = isRevive ? 1.4 : 0.7;
    engine.gridDirty = true;
    engine.wasMoving = true;
    engine.avalancheActive = true;
    engine.clearCheckCooldown = 6;
    engine.shake = Math.max(engine.shake, 6.5);

    if (isRevive) {
      engine.gameOver = false;
      engine.reviveCount += 1;
      if (!engine.piece) spawnNextPiece(engine);
      spawnFloatText(engine, W * 0.5, H - rows - 6, '🌈 清底复活！继续冲分', '#34D399', 1.2);
    } else {
      spawnFloatText(engine, W * 0.5, H - rows - 6, '⚡ 轰炸清底 -' + rows + '行!', '#FDE047', 1.2);
    }

    if (eventsOut) {
      eventsOut.push({ type: 'bomb', rows: rows, removed: removed, isRevive: Boolean(isRevive) });
    }
    return removed;
  }

  function hasSettledAboveDanger(engine) {
    if (engine.clearingTimer > 0) return false;
    const grid = engine.grid;
    const clearing = engine.clearing;
    for (let y = 0; y < DANGER_Y; y++) {
      const rowOff = y * W;
      const downOff = rowOff + W;
      for (let x = 0; x < W; x++) {
        const idx = rowOff + x;
        if (grid[idx] !== 0 && clearing[idx] === 0 && grid[downOff + x] !== 0) {
          return true;
        }
      }
    }
    return false;
  }

  function getFallSpeed(engine) {
    // Gentle progression from 28 cells/s up to 58 cells/s
    const bonus = Math.min(30, engine.clearCount * 1.4 + Math.floor(engine.score / 2500) * 1.5);
    return 28 + bonus;
  }

  function updateParticlesAndEffects(engine, dt) {
    if (engine.shake > 0) {
      engine.shake = Math.max(0, engine.shake - dt * 22);
    }
    if (engine.flashWave > 0) {
      engine.flashWave = Math.max(0, engine.flashWave - dt * 4.2);
    }
    if (engine.comboBanner) {
      engine.comboBanner.timer -= dt;
      if (engine.comboBanner.timer <= 0) {
        engine.comboBanner = null;
      }
    }

    for (let i = engine.particles.length - 1; i >= 0; i--) {
      const pt = engine.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 46 * dt;
      pt.vx *= Math.max(0, 1 - dt * 1.6);
      pt.life -= dt;
      if (pt.life <= 0) {
        engine.particles.splice(i, 1);
      }
    }

    for (let i = engine.floatTexts.length - 1; i >= 0; i--) {
      const ft = engine.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= Math.max(0, 1 - dt * 2.2);
      ft.life -= dt;
      if (ft.life <= 0) {
        engine.floatTexts.splice(i, 1);
      }
    }
  }

  function update(engine, dt, inputState) {
    const events = [];
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const softDrop = Boolean(inputState && inputState.softDrop);

    updateParticlesAndEffects(engine, safeDt);

    if (engine.gameOver) {
      return events;
    }

    if (engine.graceTimer > 0) {
      engine.graceTimer = Math.max(0, engine.graceTimer - safeDt);
    }

    // 1. Clearing flash countdown -> Vaporize
    if (engine.clearingTimer > 0) {
      engine.clearingTimer -= safeDt;
      if (engine.clearingTimer <= 0) {
        finishClear(engine, events);
      }
      // Pause piece gravity and sand while flashing white for punchy readability
      return events;
    }

    // 2. Sand cellular automata physics (2 substeps per 60 FPS frame)
    engine.sandAcc += safeDt;
    let substeps = 0;
    const maxSubsteps = 4;
    let anyMoved = false;
    while (engine.sandAcc >= SAND_STEP_DT && substeps < maxSubsteps) {
      engine.sandAcc -= SAND_STEP_DT;
      substeps++;
      const moved = stepSandOnce(engine);
      if (moved > 0) {
        anyMoved = true;
        engine.wasMoving = true;
        if (engine.clearCheckCooldown > 0) {
          engine.clearCheckCooldown--;
        } else {
          const marked = checkAndStartClear(engine, events);
          if (marked > 0) {
            return events;
          }
          engine.clearCheckCooldown = 6;
        }
      } else if (engine.wasMoving) {
        // Sand just settled -> immediate flood-fill check!
        engine.wasMoving = false;
        const marked = checkAndStartClear(engine, events);
        if (marked > 0) {
          return events;
        }
        engine.avalancheActive = false;
      }
    }
    if (engine.sandAcc > SAND_STEP_DT * 2) {
      engine.sandAcc = 0;
    }

    // Combo decay only while sand is settled and not mid-avalanche
    if (!anyMoved && !engine.avalancheActive && engine.comboTimer > 0) {
      engine.comboTimer = Math.max(0, engine.comboTimer - safeDt);
      if (engine.comboTimer === 0) {
        engine.combo = 0;
      }
    }

    // 3. Active Tetromino Gravity & Instant Dissolve on Landing
    if (!engine.piece) {
      spawnNextPiece(engine);
    }
    const p = engine.piece;
    if (p) {
      const speed = softDrop ? 180 : getFallSpeed(engine);
      engine.fallAcc += speed * safeDt;
      while (engine.fallAcc >= 1) {
        engine.fallAcc -= 1;
        if (canPlacePiece(engine, p.shape, p.rot, p.x, p.y + 1)) {
          p.y += 1;
        } else if (canPlacePiece(engine, p.shape, p.rot, p.x, p.y)) {
          dissolvePiece(engine, false, events);
          break;
        } else {
          // Spawn zone jammed by ceiling sand; hold piece while danger timer finishes
          engine.fallAcc = 0;
          break;
        }
      }
    }

    // 4. Danger Line Check (settled sand above y = 18 for 1.5s -> Game Over)
    const inDanger = engine.graceTimer <= 0 && hasSettledAboveDanger(engine);
    engine.dangerActive = inDanger;
    if (inDanger) {
      engine.dangerTimer += safeDt;
      engine.dangerTickCooldown -= safeDt;
      if (engine.dangerTickCooldown <= 0) {
        engine.dangerTickCooldown = 0.42;
        events.push({ type: 'danger_tick', progress: Math.min(1, engine.dangerTimer / DANGER_LIMIT) });
      }
      if (engine.dangerTimer >= DANGER_LIMIT) {
        engine.dangerTimer = DANGER_LIMIT;
        engine.gameOver = true;
        events.push({ type: 'gameover' });
      }
    } else {
      engine.dangerTimer = Math.max(0, engine.dangerTimer - safeDt * 2.5);
      engine.dangerTickCooldown = 0;
    }

    return events;
  }

  function setCell(engine, x, y, colorId, shadeVal) {
    if (x < 0 || x >= W || y < 0 || y >= H) return false;
    const idx = y * W + x;
    engine.grid[idx] = colorId || 0;
    engine.shade[idx] =
      colorId > 0
        ? shadeVal !== undefined
          ? Math.max(0, Math.min(SHADE_LEVELS - 1, shadeVal))
          : Math.floor(engine.physRng() * SHADE_LEVELS)
        : 0;
    engine.clearing[idx] = 0;
    engine.gridDirty = true;
    return true;
  }

  function countGrains(engine) {
    const byColor = [0, 0, 0, 0, 0];
    let total = 0;
    let sumY = 0;
    let minX = W;
    let maxX = -1;
    let minY = H;
    let maxY = -1;
    const grid = engine.grid;

    for (let y = 0; y < H; y++) {
      const rowOff = y * W;
      for (let x = 0; x < W; x++) {
        const c = grid[rowOff + x];
        if (c !== 0) {
          total++;
          byColor[c] = (byColor[c] || 0) + 1;
          sumY += y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    return {
      total: total,
      byColor: byColor,
      avgY: total > 0 ? sumY / total : 0,
      minX: total > 0 ? minX : -1,
      maxX: total > 0 ? maxX : -1,
      minY: total > 0 ? minY : -1,
      maxY: total > 0 ? maxY : -1
    };
  }

  const exported = {
    W: W,
    H: H,
    BLOCK_SIZE: BLOCK_SIZE,
    DANGER_Y: DANGER_Y,
    DANGER_LIMIT: DANGER_LIMIT,
    CLEAR_FLASH_DURATION: CLEAR_FLASH_DURATION,
    SAND_STEP_DT: SAND_STEP_DT,
    COLORS: COLORS,
    SHADE_LEVELS: SHADE_LEVELS,
    SHADE_LUT: SHADE_LUT,
    SHAPES: SHAPES,
    SHAPE_NAMES: SHAPE_NAMES,
    getShapeBounds: getShapeBounds,
    createEngine: createEngine,
    canPlacePiece: canPlacePiece,
    spawnNextPiece: spawnNextPiece,
    movePiece: movePiece,
    rotatePiece: rotatePiece,
    getGhostY: getGhostY,
    dissolvePiece: dissolvePiece,
    hardDrop: hardDrop,
    stepSandOnce: stepSandOnce,
    checkAndStartClear: checkAndStartClear,
    finishClear: finishClear,
    clearBottomRows: clearBottomRows,
    hasSettledAboveDanger: hasSettledAboveDanger,
    update: update,
    setCell: setCell,
    countGrains: countGrains
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.SandtrisFlow = root.SandtrisFlow || {};
    root.SandtrisFlow.SandEngine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
