(function (root) {
  const LevelGen =
    typeof module !== 'undefined' && module.exports
      ? require('./level-gen.js')
      : root.ArrowPop.LevelGen;

  function createWorld(levelData, boardRect) {
    const rows = levelData.rows;
    const cols = levelData.cols;
    const cellSize = Math.min(boardRect.size / cols, boardRect.size / rows);
    const gridW = cols * cellSize;
    const gridH = rows * cellSize;
    const originX = boardRect.x + (boardRect.size - gridW) * 0.5;
    const originY = boardRect.y + (boardRect.size - gridH) * 0.5;

    const blocks = levelData.blocks.map(function (b) {
      const px = originX + b.c * cellSize;
      const py = originY + b.r * cellSize;
      return {
        id: b.id,
        r: b.r,
        c: b.c,
        w: b.w,
        h: b.h,
        orientation: b.orientation,
        cells: b.cells.map(function (pair) { return [pair[0], pair[1]]; }),
        dir: b.dir,
        kind: b.kind || 'normal',
        ice: b.ice || 0,
        keyGroup: b.keyGroup || 0,
        keyRole: b.keyRole || null,
        locked: b.keyRole === 'lock',
        colorIdx: b.colorIdx,

        // Physics & animation state
        state: 'idle', // 'idle' | 'flying' | 'bonk' | 'gone'
        x: px,
        y: py,
        homeX: px,
        homeY: py,
        pw: b.w * cellSize,
        ph: b.h * cellSize,
        vx: 0,
        vy: 0,
        // Spring recoil displacement (when bumped by another arrow)
        ox: 0,
        oy: 0,
        ovx: 0,
        ovy: 0,
        scaleX: 1,
        scaleY: 1,
        flashRed: 0,
        flashWhite: 0,
        bonkTargetX: px,
        bonkTargetY: py,
        bonkPhase: 0,
        bonkHitId: 0
      };
    });

    return {
      rows: rows,
      cols: cols,
      cellSize: cellSize,
      originX: originX,
      originY: originY,
      gridW: gridW,
      gridH: gridH,
      pillars: (levelData.pillars || []).map(function (pt) { return [pt[0], pt[1]]; }),
      blocks: blocks,
      shards: [],      // Physics tumbling debris (gravity + bounce!)
      rings: [],       // Expanding kinetic shockwave rings
      trails: [],      // Luminous flight wind-streaks
      beams: [],       // Key-to-Lock golden unlock energy beams
      floatTexts: [],  // "+COMBO!", "SHATTER!", "THAW!"
      highlightKeyGroup: 0,
      highlightKeyTimer: 0,
      shake: 0
    };
  }

  function getActiveBlocks(world) {
    return world.blocks.filter(function (b) {
      return b.state === 'idle' || b.state === 'bonk';
    });
  }

  function findFirstBlocker(world, block) {
    const active = getActiveBlocks(world);
    const grid = LevelGen.buildGridFromBlocks(world.rows, world.cols, active, world.pillars);
    const vec = LevelGen.DIR_VEC[block.dir];

    let r = block.r;
    let c = block.c;
    if (block.dir === 'R') c = block.c + block.w - 1;
    else if (block.dir === 'D') r = block.r + block.h - 1;

    let steps = 0;
    while (true) {
      r += vec.dr;
      c += vec.dc;
      if (r < 0 || r >= world.rows || c < 0 || c >= world.cols) {
        return { blocked: false, steps: steps, blocker: null };
      }
      const hitId = grid[r][c];
      if (hitId !== 0 && hitId !== block.id) {
        const blocker = hitId === LevelGen.PILLAR_ID ? null : world.blocks.find(function (b) { return b.id === hitId; });
        return { blocked: true, steps: steps, blocker: blocker || null, hitPillar: hitId === LevelGen.PILLAR_ID };
      }
      steps++;
    }
  }

  function findMovableBlock(world) {
    const active = getActiveBlocks(world);
    for (let i = 0; i < active.length; i++) {
      const b = active[i];
      if (b.ice > 0 || b.locked || b.state !== 'idle') continue;
      const res = findFirstBlocker(world, b);
      if (!res.blocked) return b;
    }
    return null;
  }

  function unlockKeyGroup(world, sourceBlock) {
    if (!sourceBlock || sourceBlock.keyRole !== 'key' || !sourceBlock.keyGroup) return [];
    const unlocked = [];
    const kp = LevelGen.KEY_PALETTE[(sourceBlock.keyGroup - 1) % LevelGen.KEY_PALETTE.length];
    const sx = sourceBlock.homeX + sourceBlock.pw * 0.5;
    const sy = sourceBlock.homeY + sourceBlock.ph * 0.5;

    for (let i = 0; i < world.blocks.length; i++) {
      const b = world.blocks[i];
      if (b.state !== 'gone' && b.keyRole === 'lock' && b.keyGroup === sourceBlock.keyGroup && b.locked) {
        b.locked = false;
        b.flashWhite = 0.35;
        b.scaleX = 1.18;
        b.scaleY = 0.86;
        const tx = b.homeX + b.pw * 0.5;
        const ty = b.homeY + b.ph * 0.5;
        world.beams.push({ x1: sx, y1: sy, x2: tx, y2: ty, color: kp.color, life: 0.45, maxLife: 0.45 });
        spawnRing(world, tx, ty, kp.color, 68);
        spawnShatterShards(world, b.x, b.y, b.pw, b.ph, kp.color, 12);
        spawnFloatText(world, tx, ty - 6, '🔓 锁链解除!', kp.color);
        unlocked.push(b);
      }
    }
    return unlocked;
  }

  function spawnShatterShards(world, x, y, w, h, color, count) {
    const n = count || 14;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 260;
      world.shards.push({
        x: x + Math.random() * w,
        y: y + Math.random() * h,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 120,
        size: 5 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: color,
        life: 0.75 + Math.random() * 0.45,
        maxLife: 1.2
      });
    }
  }

  function spawnRing(world, x, y, color, maxR) {
    world.rings.push({
      x: x,
      y: y,
      r: 8,
      maxR: maxR || 75,
      color: color,
      life: 0.36,
      maxLife: 0.36
    });
  }

  function spawnFloatText(world, x, y, text, color) {
    world.floatTexts.push({
      x: x,
      y: y,
      vy: -55,
      text: text,
      color: color || '#FFFFFF',
      life: 0.85,
      maxLife: 0.85
    });
  }

  function thawAdjacentIce(world, sourceBlock, power) {
    const thawed = [];
    const active = getActiveBlocks(world);
    for (let i = 0; i < active.length; i++) {
      const other = active[i];
      if (other.id === sourceBlock.id || other.ice <= 0) continue;
      if (LevelGen.areBlocksAdjacent(sourceBlock, other)) {
        other.ice = Math.max(0, other.ice - (power || 1));
        other.flashWhite = 0.25;
        other.scaleX = 1.12;
        other.scaleY = 0.9;
        spawnShatterShards(world, other.x, other.y, other.pw, other.ph, '#BAE6FD', 10);
        spawnRing(world, other.x + other.pw * 0.5, other.y + other.ph * 0.5, '#38BDF8', 56);
        if (other.ice === 0) {
          spawnFloatText(world, other.x + other.pw * 0.5, other.y + other.ph * 0.5, '破冰！', '#7DD3FC');
        }
        thawed.push(other);
      }
    }
    return thawed;
  }

  // Trigger a player tap on a block; returns action event for audio/scoring/hearts
  function tapBlock(world, block, hammerMode) {
    if (!block || block.state !== 'idle') return { type: 'ignore' };

    if (hammerMode) {
      // Physical shatter elimination!
      block.state = 'gone';
      const pal = LevelGen.BLOCK_COLORS[block.colorIdx % LevelGen.BLOCK_COLORS.length];
      spawnShatterShards(world, block.x, block.y, block.pw, block.ph, pal.main, 22);
      spawnShatterShards(world, block.x, block.y, block.pw, block.ph, '#FDE68A', 8);
      spawnRing(world, block.x + block.pw * 0.5, block.y + block.ph * 0.5, '#FBBF24', 95);
      spawnFloatText(world, block.x + block.pw * 0.5, block.y + block.ph * 0.5, '💥 粉碎！', '#FDE047');
      world.shake = 0.26;
      const thawed = thawAdjacentIce(world, block, 2);
      const unlocked = unlockKeyGroup(world, block);
      return { type: 'shattered', block: block, thawed: thawed, unlocked: unlocked };
    }

    if (block.locked) {
      block.ovx = (Math.random() < 0.5 ? -1 : 1) * 190;
      block.flashWhite = 0.22;
      world.highlightKeyGroup = block.keyGroup;
      world.highlightKeyTimer = 2.0;
      const kp = LevelGen.KEY_PALETTE[(block.keyGroup - 1) % LevelGen.KEY_PALETTE.length];
      spawnFloatText(world, block.x + block.pw * 0.5, block.y, '🔒 先放' + kp.name + '色钥匙🔑', kp.color);
      return { type: 'locked', block: block };
    }

    if (block.ice > 0) {
      // Frozen wobble feedback
      block.ovx = (Math.random() < 0.5 ? -1 : 1) * 180;
      block.flashWhite = 0.2;
      spawnFloatText(world, block.x + block.pw * 0.5, block.y, '❄️ 先消周围箭破冰', '#BAE6FD');
      return { type: 'frozen', block: block };
    }

    const ray = findFirstBlocker(world, block);
    const vec = LevelGen.DIR_VEC[block.dir];

    if (!ray.blocked) {
      block.state = 'flying';
      const launchSpeed = 980;
      block.vx = vec.dc * launchSpeed;
      block.vy = vec.dr * launchSpeed;
      block.scaleX = vec.dc !== 0 ? 1.18 : 0.88;
      block.scaleY = vec.dr !== 0 ? 1.18 : 0.88;
      block.flashWhite = 0.16;

      const isBomb = block.kind === 'bomb';
      const thawed = thawAdjacentIce(world, block, isBomb ? 2 : 1);
      const unlocked = unlockKeyGroup(world, block);
      if (isBomb) {
        spawnRing(world, block.x + block.pw * 0.5, block.y + block.ph * 0.5, '#FB923C', 110);
        spawnShatterShards(world, block.x, block.y, block.pw, block.ph, '#FBBF24', 14);
        world.shake = 0.2;
      }
      return { type: 'escape', block: block, isBomb: isBomb, thawed: thawed, unlocked: unlocked };
    } else {
      // Blocked: animate kinetic dash-to-impact & elastic bounce back!
      block.state = 'bonk';
      block.bonkPhase = 0;
      const travel = ray.steps * world.cellSize + Math.min(10, world.cellSize * 0.18);
      block.bonkTargetX = block.homeX + vec.dc * travel;
      block.bonkTargetY = block.homeY + vec.dr * travel;
      block.bonkHitId = ray.blocker ? ray.blocker.id : 0;
      block.bonkImpacted = false;
      return { type: 'blocked', block: block, blocker: ray.blocker };
    }
  }

  function step(world, dt, onBonkImpact) {
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);
    if (world.highlightKeyTimer > 0) {
      world.highlightKeyTimer = Math.max(0, world.highlightKeyTimer - dt);
      if (world.highlightKeyTimer === 0) world.highlightKeyGroup = 0;
    }

    for (let i = 0; i < world.blocks.length; i++) {
      const b = world.blocks[i];
      if (b.state === 'gone') continue;

      if (b.flashRed > 0) b.flashRed = Math.max(0, b.flashRed - dt);
      if (b.flashWhite > 0) b.flashWhite = Math.max(0, b.flashWhite - dt);

      // Spring scale recovery
      b.scaleX += (1 - b.scaleX) * Math.min(1, dt * 14);
      b.scaleY += (1 - b.scaleY) * Math.min(1, dt * 14);

      // Damped harmonic spring recoil offset (when bumped!)
      const k = 320;
      const damp = 18;
      b.ovx += (-k * b.ox - damp * b.ovx) * dt;
      b.ovy += (-k * b.oy - damp * b.ovy) * dt;
      b.ox += b.ovx * dt;
      b.oy += b.ovy * dt;
      if (Math.abs(b.ox) < 0.05 && Math.abs(b.ovx) < 0.5) { b.ox = 0; b.ovx = 0; }
      if (Math.abs(b.oy) < 0.05 && Math.abs(b.ovy) < 0.5) { b.oy = 0; b.ovy = 0; }

      if (b.state === 'flying') {
        // Accelerate smoothly off screen
        const vec = LevelGen.DIR_VEC[b.dir];
        b.vx += vec.dc * 2600 * dt;
        b.vy += vec.dr * 2600 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        // Spawn trailing speed lines
        const pal = LevelGen.BLOCK_COLORS[b.colorIdx % LevelGen.BLOCK_COLORS.length];
        if (Math.random() < 0.8) {
          world.trails.push({
            x: b.x + b.pw * 0.5 + (Math.random() - 0.5) * b.pw * 0.4,
            y: b.y + b.ph * 0.5 + (Math.random() - 0.5) * b.ph * 0.4,
            r: 4 + Math.random() * 5,
            color: b.kind === 'bomb' ? '#FDE047' : pal.light,
            life: 0.24,
            maxLife: 0.24
          });
        }

        if (b.x + b.pw < -80 || b.x > 470 || b.y + b.ph < -80 || b.y > 920) {
          b.state = 'gone';
        }
      } else if (b.state === 'bonk') {
        // Fast forward dash (0..0.42), kinetic impact transfer at 0.42, elastic snap back (0.42..1.0)
        b.bonkPhase += dt * 5.2;
        if (b.bonkPhase < 0.42) {
          const t = b.bonkPhase / 0.42;
          const ease = t * t;
          b.x = b.homeX + (b.bonkTargetX - b.homeX) * ease;
          b.y = b.homeY + (b.bonkTargetY - b.homeY) * ease;
        } else {
          if (!b.bonkImpacted) {
            b.bonkImpacted = true;
            b.flashRed = 0.4;
            const vec = LevelGen.DIR_VEC[b.dir];
            b.scaleX = vec.dc !== 0 ? 0.84 : 1.14;
            b.scaleY = vec.dr !== 0 ? 0.84 : 1.14;
            world.shake = 0.22;

            // Transfer physical impulse to the blocking arrow!
            const blocker = world.blocks.find(function (o) { return o.id === b.bonkHitId; });
            if (blocker && blocker.state === 'idle') {
              blocker.ovx += vec.dc * 210;
              blocker.ovy += vec.dr * 210;
              blocker.flashRed = 0.35;
              blocker.scaleX = vec.dc !== 0 ? 0.9 : 1.08;
              blocker.scaleY = vec.dr !== 0 ? 0.9 : 1.08;
            }

            // Impact sparks right at the collision nose
            const ix = b.bonkTargetX + (vec.dc > 0 ? b.pw : vec.dc < 0 ? 0 : b.pw * 0.5);
            const iy = b.bonkTargetY + (vec.dr > 0 ? b.ph : vec.dr < 0 ? 0 : b.ph * 0.5);
            spawnShatterShards(world, ix - 4, iy - 4, 8, 8, '#FB7185', 8);
            spawnRing(world, ix, iy, '#EF4444', 38);
            if (onBonkImpact) onBonkImpact(b, blocker);
          }

          const backT = Math.min(1, (b.bonkPhase - 0.42) / 0.58);
          // Smooth ease-out return
          const easeBack = 1 - Math.pow(1 - backT, 3);
          b.x = b.bonkTargetX + (b.homeX - b.bonkTargetX) * easeBack;
          b.y = b.bonkTargetY + (b.homeY - b.bonkTargetY) * easeBack;
          if (backT >= 1) {
            b.x = b.homeX;
            b.y = b.homeY;
            b.state = 'idle';
          }
        }
      }
    }

    // Physics shards (gravity + floor bounce!)
    for (let i = world.shards.length - 1; i >= 0; i--) {
      const s = world.shards[i];
      s.life -= dt;
      if (s.life <= 0) {
        world.shards.splice(i, 1);
        continue;
      }
      s.vy += 880 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;
      if (s.y > 760 && s.vy > 0) {
        s.y = 760;
        s.vy *= -0.45;
        s.vx *= 0.8;
      }
    }

    // Shockwave rings
    for (let i = world.rings.length - 1; i >= 0; i--) {
      const ring = world.rings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        world.rings.splice(i, 1);
        continue;
      }
      const p = 1 - ring.life / ring.maxLife;
      ring.r = 8 + (ring.maxR - 8) * (1 - Math.pow(1 - p, 2));
    }

    // Speed trails
    for (let i = world.trails.length - 1; i >= 0; i--) {
      const tr = world.trails[i];
      tr.life -= dt;
      if (tr.life <= 0) world.trails.splice(i, 1);
    }

    // Unlock energy beams
    for (let i = world.beams.length - 1; i >= 0; i--) {
      world.beams[i].life -= dt;
      if (world.beams[i].life <= 0) world.beams.splice(i, 1);
    }

    // Floating combat callouts
    for (let i = world.floatTexts.length - 1; i >= 0; i--) {
      const ft = world.floatTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        world.floatTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  function countRemaining(world) {
    let n = 0;
    for (let i = 0; i < world.blocks.length; i++) {
      if (world.blocks[i].state !== 'gone') n++;
    }
    return n;
  }

  const exported = {
    createWorld: createWorld,
    getActiveBlocks: getActiveBlocks,
    findFirstBlocker: findFirstBlocker,
    findMovableBlock: findMovableBlock,
    tapBlock: tapBlock,
    step: step,
    countRemaining: countRemaining,
    spawnRing: spawnRing,
    spawnShatterShards: spawnShatterShards,
    spawnFloatText: spawnFloatText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.Physics = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
