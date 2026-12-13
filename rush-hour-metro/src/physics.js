(function (root) {
  const GEOM = {
    carLeft: 46,
    carRight: 344,
    carTop: 152,
    carBottom: 472,
    doorLeft: 122,
    doorRight: 268,
    doorY: 472,
    doorHalfThick: 8,
    safetyLineY: 462,
    platformLeft: 16,
    platformRight: 374,
    platformTop: 492,
    platformBottom: 756,
    poles: [
      { x: 148, y: 280, r: 8 },
      { x: 242, y: 280, r: 8 }
    ]
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function resolveCircleAABB(p, minX, minY, maxX, maxY, stiffness) {
    const cx = clamp(p.x, minX, maxX);
    const cy = clamp(p.y, minY, maxY);
    let dx = p.x - cx;
    let dy = p.y - cy;
    let distSq = dx * dx + dy * dy;
    const r = p.r;

    if (distSq >= r * r) return 0;

    let nx, ny, pen;
    if (distSq < 1e-6) {
      const dLeft = Math.abs(p.x - minX);
      const dRight = Math.abs(maxX - p.x);
      const dTop = Math.abs(p.y - minY);
      const dBottom = Math.abs(maxY - p.y);
      const m = Math.min(dLeft, dRight, dTop, dBottom);
      if (m === dTop) { nx = 0; ny = -1; pen = dTop + r; }
      else if (m === dBottom) { nx = 0; ny = 1; pen = dBottom + r; }
      else if (m === dLeft) { nx = -1; ny = 0; pen = dLeft + r; }
      else { nx = 1; ny = 0; pen = dRight + r; }
    } else {
      const dist = Math.sqrt(distSq);
      nx = dx / dist;
      ny = dy / dist;
      pen = r - dist;
    }

    const k = stiffness !== undefined ? stiffness : 1.0;
    p.x += nx * pen * k;
    p.y += ny * pen * k;
    p._overlap += pen;
    p._nx += nx * pen;
    p._ny += ny * pen;
    return pen;
  }

  function createWorld(levelConfig, passengerTypes, callbacks, options) {
    const opts = options || {};
    const perks = opts.perks || {};
    const carryOver = opts.carryOver || null;

    let nextId = 1;
    const passengers = [];
    const puddles = [];
    const bubbles = [];
    const particles = [];
    const pushWaves = [];
    const floatTexts = [];
    const garlicRings = [];

    // Build side seats (4 base + 2 per folding_stool perk, up to 8!)
    const seats = [
      { id: 1, side: 'left', x: GEOM.carLeft + 15, y: 204, occupantId: null },
      { id: 2, side: 'left', x: GEOM.carLeft + 15, y: 364, occupantId: null },
      { id: 3, side: 'right', x: GEOM.carRight - 15, y: 204, occupantId: null },
      { id: 4, side: 'right', x: GEOM.carRight - 15, y: 364, occupantId: null }
    ];
    const stoolLv = perks.folding_stool || 0;
    if (stoolLv >= 1) {
      seats.push(
        { id: 5, side: 'left', x: GEOM.carLeft + 15, y: 284, occupantId: null, extra: true },
        { id: 6, side: 'right', x: GEOM.carRight - 15, y: 284, occupantId: null, extra: true }
      );
    }
    if (stoolLv >= 2) {
      seats.push(
        { id: 7, side: 'left', x: GEOM.carLeft + 15, y: 422, occupantId: null, extra: true },
        { id: 8, side: 'right', x: GEOM.carRight - 15, y: 422, occupantId: null, extra: true }
      );
    }

    const stats = {
      bagsTucked: 0,
      phonesWoken: 0,
      spilledCoffees: 0,
      savedCoffees: 0,
      squishedFaces: 0,
      seatsGrabbed: 0,
      loversMerged: 0,
      garlicBlasts: 0,
      alightedCount: 0,
      maxDensityPct: 0,
      maxCombo: 0,
      score: 0
    };

    const state = {
      doorProgress: 0,
      doorClosing: false,
      doorJammed: false,
      clampedId: null,
      grabbedId: null,
      dragMode: 'none', // 'slingshot' | 'drag' | 'none'
      slingOriginX: 0,
      slingOriginY: 0,
      pointerX: 0,
      pointerY: 0,
      pointerActive: false,
      shakeTime: 0,
      shakeIntensity: 0,
      hitStopTimer: 0,
      combo: 0,
      comboTimer: 0,
      fever: 0, // 0 .. 100
      feverTimer: 0, // > 0 means active FEVER!
      perks: perks
    };

    function addFloatText(x, y, text, color, size) {
      floatTexts.push({
        x: clamp(x, 48, 342),
        y: y,
        vy: -48,
        text: text,
        color: color || '#facc15',
        size: size || 15,
        life: 1.05,
        maxLife: 1.05
      });
    }

    function addScoreAndFever(pts, feverGain, bumpCombo) {
      if (bumpCombo) {
        state.combo++;
        state.comboTimer = 2.6;
        if (state.combo > stats.maxCombo) stats.maxCombo = state.combo;
      }
      const mult = 1 + Math.min(2.0, Math.max(0, state.combo - 1) * 0.25);
      stats.score += Math.round(pts * mult);

      if (state.feverTimer <= 0 && feverGain > 0) {
        const boost = 1 + (perks.fever_boost || 0) * 0.65;
        state.fever = Math.min(100, state.fever + feverGain * boost);
        if (state.fever >= 100) {
          state.fever = 100;
          state.feverTimer = 5.5 + (perks.fever_boost || 0) * 2.0;
          state.shakeTime = 0.28;
          state.shakeIntensity = 6;
          addFloatText(195, 290, '🔥 推手狂热 FEVER!! 🔥', '#facc15', 22);
          spawnParticles(195, 310, '#facc15', 22, 220);
          spawnParticles(195, 310, '#ef4444', 16, 180);
          callbacks && callbacks.onFeverStart && callbacks.onFeverStart();
        }
      }
    }

    function spawnBubble(p, text, duration, color) {
      if (bubbles.length > 5) bubbles.shift();
      bubbles.push({
        passengerId: p ? p.id : null,
        x: p ? p.x : 195,
        y: p ? p.y - p.r - 12 : 300,
        text: text,
        life: duration || 1.4,
        maxLife: duration || 1.4,
        color: color || '#ffffff'
      });
    }

    function spawnParticles(x, y, color, count, speed) {
      for (let i = 0; i < (count || 8); i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.85) * (speed || 130);
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2.5 + Math.random() * 4,
          color: color,
          life: 0.4 + Math.random() * 0.35,
          maxLife: 0.75
        });
      }
    }

    function makePassenger(typeKey, x, y, origin) {
      const def = passengerTypes[typeKey] || passengerTypes.commuter;
      const baseR = def.radius;
      const startR = def.hasBackpack ? baseR + 10 : baseR;
      const p = {
        id: nextId++,
        type: typeKey,
        origin: origin, // 'preload' | 'queue'
        x: x,
        y: y,
        vx: 0,
        vy: 0,
        r: startR,
        targetR: startR,
        baseR: baseR,
        mass: def.mass,
        friction: def.friction,
        color: def.color,
        hair: def.hair,
        canSeat: !!def.canSeat,
        seated: false,
        seatId: null,
        hasBackpack: !!def.hasBackpack,
        bagTucked: false,
        isPhoneZombie: !!def.isPhoneZombie,
        awakeTimer: 0,
        hasCoffee: !!def.hasCoffee,
        coffeeSpilled: false,
        spillMeter: 0,
        hasCart: !!def.hasCart,
        isLover: !!def.isLover,
        loverPaired: false,
        partnerId: null,
        isGarlic: !!def.isGarlic,
        garlicTriggered: false,
        garlicTimer: 0,
        wantsExit: !!def.wantsExit,
        alighted: false,
        exitDir: Math.random() < 0.5 ? -1 : 1,
        launchedTimer: 0,
        boardedBonusGiven: origin === 'preload',
        squeeze: 0,
        squishX: 0,
        squishY: 0,
        againstGlass: false,
        countedSquish: false,
        wobblePhase: Math.random() * Math.PI * 2,
        idleBubbleTimer: 2 + Math.random() * 5,
        _overlap: 0,
        _nx: 0,
        _ny: 0
      };
      passengers.push(p);
      return p;
    }

    // 1. Spawn or carry over passengers inside the train car!
    if (carryOver && carryOver.length > 0) {
      // Carry over up to 10 commuters from the previous station so continuity feels real!
      const kept = carryOver.slice(0, 10);
      kept.forEach(function (prev) {
        const p = makePassenger(
          prev.type === 'alighting' ? 'commuter' : prev.type,
          clamp(prev.x, GEOM.carLeft + 30, GEOM.carRight - 30),
          clamp(prev.y, GEOM.carTop + 30, GEOM.carBottom - 46),
          'preload'
        );
        if (prev.bagTucked && p.hasBackpack) {
          p.bagTucked = true;
          p.r = p.baseR - 1;
          p.targetR = p.baseR - 1;
        }
        if (prev.coffeeSpilled) p.coffeeSpilled = true;
        if (prev.garlicTriggered) p.garlicTriggered = true;
      });
    } else {
      const preloadList = levelConfig.preload || [];
      preloadList.forEach(function (typeKey, idx) {
        const cols = 4;
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        let x = GEOM.carLeft + 46 + col * 68 + (Math.random() - 0.5) * 16;
        let y =
          typeKey === 'phone'
            ? GEOM.carBottom - 64 - (row % 2) * 40
            : GEOM.carTop + 56 + row * 74 + (Math.random() - 0.5) * 16;
        x = clamp(x, GEOM.carLeft + 34, GEOM.carRight - 34);
        y = clamp(y, GEOM.carTop + 34, GEOM.carBottom - 44);
        makePassenger(typeKey, x, y, 'preload');
      });
    }

    // Designate exactly targetOut passengers inside the car as "我要下车！"
    const targetOut = levelConfig.targetOut || 0;
    let currentExits = passengers.filter(function (p) { return p.wantsExit; }).length;
    if (currentExits < targetOut) {
      // Convert deepest commuters into alighting passengers first (more fun to clear!)
      const candidates = passengers
        .filter(function (p) { return !p.wantsExit; })
        .sort(function (a, b) { return a.y - b.y; });
      for (let i = 0; i < candidates.length && currentExits < targetOut; i++) {
        const p = candidates[i];
        p.wantsExit = true;
        p.canSeat = false;
        p.seated = false;
        p.color = '#ef4444';
        p.y = Math.min(p.y, GEOM.carTop + 130);
        currentExits++;
      }
      // If still short, spawn fresh alighting commuters near top of car
      while (currentExits < targetOut) {
        makePassenger(
          'alighting',
          GEOM.carLeft + 60 + ((currentExits * 75) % 180),
          GEOM.carTop + 48 + (currentExits % 2) * 46,
          'preload'
        );
        currentExits++;
      }
    }

    // 2. Spawn platform queue passengers
    const queueList = (levelConfig.queue || []).slice();
    // Apply garlic_drop perk: bonus garlic bun commuter on platform!
    if ((perks.garlic_drop || 0) > 0) {
      for (let g = 0; g < perks.garlic_drop; g++) {
        queueList.unshift('garlic');
      }
    }
    const qCols = 5;
    queueList.forEach(function (typeKey, idx) {
      const col = idx % qCols;
      const row = Math.floor(idx / qCols);
      const x = 52 + col * 72 + (Math.random() - 0.5) * 14;
      const y = GEOM.platformTop + 34 + row * 58 + (Math.random() - 0.5) * 8;
      makePassenger(
        typeKey,
        clamp(x, GEOM.platformLeft + 26, GEOM.platformRight - 26),
        clamp(y, GEOM.platformTop + 26, GEOM.platformBottom - 26),
        'queue'
      );
    });

    // Apply megaphone perk at station start: auto-tuck backpacks & wake phone zombies!
    const megaLv = perks.megaphone || 0;
    if (megaLv > 0) {
      let tuckedToggle = true;
      passengers.forEach(function (p) {
        if (p.isPhoneZombie) {
          p.awakeTimer = 6.0;
        }
        if (p.hasBackpack && !p.bagTucked) {
          if (megaLv >= 2 || tuckedToggle) {
            p.bagTucked = true;
            p.r = p.baseR - 1;
            p.targetR = p.baseR - 1;
          }
          tuckedToggle = !tuckedToggle;
        }
      });
      addFloatText(195, 220, '📣 大喇叭：全员收包！醒醒！', '#c084fc', 15);
    }

    // Initial gentle settle
    for (let s = 0; s < 10; s++) {
      solveConstraints(0.016, true);
    }

    function isInsideCar(p) {
      return (
        !p.alighted &&
        p.y + p.r * 0.42 < GEOM.doorY - 4 &&
        p.x > GEOM.carLeft - 4 &&
        p.x < GEOM.carRight + 4
      );
    }

    function getCounts() {
      let insideTotal = 0;
      let nonExitPreloadTotal = 0;
      let remainingExit = 0;
      let areaUsed = 0;
      let seatedCount = 0;

      for (let i = 0; i < passengers.length; i++) {
        const p = passengers[i];
        if (p.origin === 'preload' && !p.wantsExit) {
          nonExitPreloadTotal++;
        }
        if (p.wantsExit && !p.alighted) {
          remainingExit++;
        }
        if (isInsideCar(p) && !p.wantsExit) {
          insideTotal++;
          if (p.seated) seatedCount++;
          areaUsed += Math.PI * p.r * p.r;
        }
      }

      const carArea = (GEOM.carRight - GEOM.carLeft) * (GEOM.carBottom - GEOM.carTop);
      const densityPct = Math.round((areaUsed / (carArea * 0.36)) * 100);
      if (densityPct > stats.maxDensityPct) stats.maxDensityPct = densityPct;

      const targetTotalInside = nonExitPreloadTotal + levelConfig.targetIn;
      const netBoarded = Math.max(0, insideTotal - nonExitPreloadTotal);

      return {
        insideTotal: insideTotal,
        nonExitPreloadTotal: nonExitPreloadTotal,
        targetTotalInside: targetTotalInside,
        netBoarded: netBoarded,
        targetIn: levelConfig.targetIn,
        alightedCount: stats.alightedCount,
        targetOut: levelConfig.targetOut,
        remainingExit: remainingExit,
        seatedCount: seatedCount,
        densityPct: densityPct,
        goalMet: insideTotal >= targetTotalInside && stats.alightedCount >= levelConfig.targetOut
      };
    }

    function findPassengerAt(x, y) {
      let best = null;
      let bestDist = Infinity;
      for (let i = passengers.length - 1; i >= 0; i--) {
        const p = passengers[i];
        if (p.alighted || p.seated) continue;
        const d = Math.hypot(x - p.x, y - p.y);
        if (d <= p.r + 14 && d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      return best;
    }

    function patPassenger(p, silentBubble) {
      if (!p || p.alighted) return false;
      if (p.hasBackpack && !p.bagTucked) {
        p.bagTucked = true;
        p.targetR = p.baseR - 1;
        stats.bagsTucked++;
        addScoreAndFever(80, 12, true);
        if (!silentBubble) spawnBubble(p, '收包收包！', 1.1, '#fef08a');
        addFloatText(p.x, p.y - 24, '🎒 收包' + (state.combo > 1 ? ' x' + state.combo : ''), '#fb923c', 13);
        spawnParticles(p.x, p.y, '#fb923c', 10, 120);
        callbacks && callbacks.onPatBackpack && callbacks.onPatBackpack(p, state.combo);
        return true;
      }
      if (p.isPhoneZombie && p.awakeTimer <= 0.2) {
        p.awakeTimer = 3.2;
        stats.phonesWoken++;
        p.vy -= 170;
        addScoreAndFever(70, 10, true);
        if (!silentBubble) spawnBubble(p, '啊？往里走！', 1.1, '#ddd6fe');
        addFloatText(p.x, p.y - 24, '📱 戳醒!', '#c084fc', 13);
        spawnParticles(p.x, p.y, '#a78bfa', 8, 100);
        callbacks && callbacks.onPokePhone && callbacks.onPokePhone(p);
        return true;
      }
      if (p.wantsExit) {
        spawnBubble(p, '往门口弹我出去！', 1.1, '#fecdd3');
        return true;
      }
      return false;
    }

    function launchPassenger(p, vx, vy) {
      if (!p || p.alighted || p.seated) return;
      const mult = 1 + (perks.turbo_launch || 0) * 0.4;
      p.vx = vx * mult;
      p.vy = vy * mult;
      p.launchedTimer = 0.8;
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 280) {
        spawnParticles(p.x, p.y, '#facc15', 8, 110);
        if (Math.random() < 0.65) {
          spawnBubble(p, p.hasCart ? '大妈冲锋！！' : '全勤奖冲啊！', 1.0, '#fef08a');
        }
      }
      callbacks && callbacks.onSlingshot && callbacks.onSlingshot(Math.min(1, spd / 750));
    }

    function applyPushWave(x, y, dx, dy) {
      const len = Math.hypot(dx, dy);
      if (len < 1.5) return;
      const ux = dx / len;
      const uy = dy / len;
      const gloveLv = perks.white_glove || 0;
      const feverMult = state.feverTimer > 0 ? 1.55 : 1.0;
      const radius = (88 + gloveLv * 38) * (state.feverTimer > 0 ? 1.3 : 1.0);
      const force = Math.min(28, len * 1.5) * 16 * (1 + gloveLv * 0.55) * feverMult;

      pushWaves.push({
        x: x,
        y: y,
        ux: ux,
        uy: uy,
        r: radius * 0.42,
        isFever: state.feverTimer > 0 || gloveLv > 0,
        life: 0.26,
        maxLife: 0.26
      });

      for (let i = 0; i < passengers.length; i++) {
        const p = passengers[i];
        if (p.alighted || p.seated) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < radius + p.r) {
          const falloff = 1 - d / (radius + p.r);
          const resist = p.isPhoneZombie && p.awakeTimer <= 0 ? 0.55 : 1.0;
          p.vx += (ux * force * falloff * resist) / p.mass;
          p.vy += (uy * force * falloff * resist) / p.mass;

          // Sweeping push wave automatically pops backpacks & wakes phone zombies!
          if ((p.hasBackpack && !p.bagTucked) || (p.isPhoneZombie && p.awakeTimer <= 0 && falloff > 0.35)) {
            patPassenger(p, true);
          }
        }
      }
    }

    function triggerCoffeeSpill(p) {
      p.coffeeSpilled = true;
      p.spillMeter = 1;
      stats.spilledCoffees++;
      state.shakeTime = 0.36;
      state.shakeIntensity = 8;

      puddles.push({ x: p.x, y: p.y, r: 44 });
      spawnBubble(p, '啊！我冰美式撒了！', 1.8, '#fda4af');
      addFloatText(p.x, p.y - 28, '☕ 冰美式炸场！', '#f43f5e', 16);
      spawnParticles(p.x, p.y, '#78350f', 18, 185);
      spawnParticles(p.x, p.y, '#fde68a', 8, 140);

      const blastR = 118;
      for (let i = 0; i < passengers.length; i++) {
        const o = passengers[i];
        if (o.id === p.id || o.alighted || o.seated) continue;
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < blastR) {
          const strength = (((blastR - d) / blastR) * 330) / o.mass;
          o.vx += (dx / d) * strength;
          o.vy += (dy / d) * strength;
          if (Math.random() < 0.4) {
            spawnBubble(o, Math.random() < 0.5 ? '烫烫烫！' : '我白衬衫！', 1.3, '#fecaca');
          }
        }
      }
      callbacks && callbacks.onCoffeeSpill && callbacks.onCoffeeSpill(p);
    }

    function triggerLoveMerge(a, b) {
      a.loverPaired = true;
      b.loverPaired = true;
      a.partnerId = b.id;
      b.partnerId = a.id;
      a.targetR = Math.round(a.baseR * 0.68);
      b.targetR = Math.round(b.baseR * 0.68);
      stats.loversMerged++;
      state.hitStopTimer = 0.04;
      addScoreAndFever(260, 26, true);

      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      spawnBubble(a, '💕 贴贴就不占地方啦！', 1.6, '#fbcfe8');
      addFloatText(mx, my - 26, '💕 贴贴瘦身 +2s!', '#f472b6', 17);
      spawnParticles(mx, my, '#f472b6', 16, 150);
      spawnParticles(mx, my, '#fef08a', 8, 120);
      callbacks && callbacks.onLoveMerge && callbacks.onLoveMerge(a, b);
    }

    function triggerGarlicBlast(p) {
      p.garlicTriggered = true;
      p.garlicTimer = 4.2;
      stats.garlicBlasts++;
      addScoreAndFever(160, 18, true);
      spawnBubble(p, '刚出锅韭菜盒子真香！', 1.8, '#d9f99d');
      addFloatText(p.x, p.y - 28, '🧄 蒜味空间压缩！', '#a3e635', 16);
      garlicRings.push({ x: p.x, y: p.y, r: 16, maxR: 155, life: 0.75, maxLife: 0.75 });
      spawnParticles(p.x, p.y, '#84cc16', 14, 140);
      callbacks && callbacks.onGarlicAura && callbacks.onGarlicAura(p);
    }

    function reopenDoors() {
      state.doorClosing = false;
      state.doorJammed = false;
      state.doorProgress = 0;
      if (state.clampedId) {
        const victim = passengers.find(function (pp) { return pp.id === state.clampedId; });
        if (victim) {
          victim.vy = -80;
          spawnBubble(victim, '快推我进去！！', 1.5, '#fef08a');
        }
      }
      state.clampedId = null;
      addFloatText(195, 440, '🚨 5秒紧急抢救！快推进去！', '#f87171', 16);
    }

    function getCarryOverPassengers() {
      return passengers
        .filter(function (p) { return isInsideCar(p) && !p.wantsExit && !p.alighted; })
        .map(function (p) {
          return {
            type: p.type,
            x: p.x,
            y: p.y,
            bagTucked: p.bagTucked,
            coffeeSpilled: p.coffeeSpilled,
            garlicTriggered: p.garlicTriggered
          };
        });
    }

    function solveConstraints(dt, isInit) {
      const substeps = isInit ? 4 : 8;
      const leftDoorEdge = GEOM.doorLeft + (GEOM.doorRight - GEOM.doorLeft) * 0.5 * state.doorProgress;
      const rightDoorEdge = GEOM.doorRight - (GEOM.doorRight - GEOM.doorLeft) * 0.5 * state.doorProgress;
      const feverSoft = state.feverTimer > 0 ? 0.68 : 0.84;

      for (let i = 0; i < passengers.length; i++) {
        passengers[i]._overlap = 0;
        passengers[i]._nx = 0;
        passengers[i]._ny = 0;
        passengers[i].againstGlass = false;
      }

      for (let iter = 0; iter < substeps; iter++) {
        // 1. Pairwise collisions + slingshot impact & lover merge!
        for (let i = 0; i < passengers.length; i++) {
          const a = passengers[i];
          if (a.alighted) continue;
          for (let j = i + 1; j < passengers.length; j++) {
            const b = passengers[j];
            if (b.alighted) continue;

            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let distSq = dx * dx + dy * dy;
            const minDist = a.r + b.r;
            if (distSq >= minDist * minDist) continue;

            // Check Lover Hug Merge!
            if (
              !isInit &&
              a.isLover &&
              b.isLover &&
              !a.loverPaired &&
              !b.loverPaired &&
              a.y < GEOM.doorY - 8 &&
              b.y < GEOM.doorY - 8
            ) {
              triggerLoveMerge(a, b);
            }

            let dist = Math.sqrt(distSq);
            if (dist < 0.001) {
              dx = (Math.random() - 0.5) * 0.2;
              dy = (Math.random() - 0.5) * 0.2;
              dist = Math.hypot(dx, dy) || 0.1;
            }
            const nx = dx / dist;
            const ny = dy / dist;
            const pen = minDist - dist;

            // High-speed slingshot bowling impact transfers momentum & auto-pops backpacks!
            if (!isInit && iter === 0 && (a.launchedTimer > 0 || b.launchedTimer > 0)) {
              const rvx = a.vx - b.vx;
              const rvy = a.vy - b.vy;
              const impactSpd = rvx * nx + rvy * ny;
              if (impactSpd > 140) {
                const knock = Math.min(340, impactSpd * 0.72) * (1 + (perks.turbo_launch || 0) * 0.25);
                if (!b.seated) {
                  b.vx += (nx * knock * a.mass) / (a.mass + b.mass);
                  b.vy += (ny * knock * a.mass) / (a.mass + b.mass);
                }
                if (!a.seated) {
                  a.vx -= (nx * knock * b.mass * 0.45) / (a.mass + b.mass);
                  a.vy -= (ny * knock * b.mass * 0.45) / (a.mass + b.mass);
                }
                if (b.hasBackpack && !b.bagTucked) patPassenger(b, true);
                if (a.hasBackpack && !a.bagTucked) patPassenger(a, true);
                if (b.isPhoneZombie && b.awakeTimer <= 0) patPassenger(b, true);
                if (a.isPhoneZombie && a.awakeTimer <= 0) patPassenger(a, true);
                state.shakeTime = Math.max(state.shakeTime, 0.12);
                state.shakeIntensity = Math.max(state.shakeIntensity, Math.min(5, impactSpd / 110));
                spawnParticles((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, '#f8fafc', 5, 95);
                callbacks && callbacks.onImpact && callbacks.onImpact(Math.min(1, impactSpd / 450));
              }
            }

            const invA = a.seated ? 0 : a.id === state.grabbedId && state.dragMode === 'drag' ? 0.3 / a.mass : 1 / a.mass;
            const invB = b.seated ? 0 : b.id === state.grabbedId && state.dragMode === 'drag' ? 0.3 / b.mass : 1 / b.mass;
            const invSum = invA + invB;
            if (invSum <= 0) continue;

            const corr = (pen * feverSoft) / invSum;
            a.x -= nx * corr * invA;
            a.y -= ny * corr * invA;
            b.x += nx * corr * invB;
            b.y += ny * corr * invB;

            a._overlap += pen * 0.45;
            b._overlap += pen * 0.45;
            a._nx -= nx * pen * 0.4;
            a._ny -= ny * pen * 0.4;
            b._nx += nx * pen * 0.4;
            b._ny += ny * pen * 0.4;
          }
        }

        // 2. Walls, poles, and moving sliding doors
        for (let i = 0; i < passengers.length; i++) {
          const p = passengers[i];
          if (p.alighted || p.seated) continue;

          for (let k = 0; k < GEOM.poles.length; k++) {
            const pole = GEOM.poles[k];
            const dx = p.x - pole.x;
            const dy = p.y - pole.y;
            const dSq = dx * dx + dy * dy;
            const minD = p.r + pole.r;
            if (dSq < minD * minD) {
              const d = Math.sqrt(dSq) || 0.1;
              const pen = minD - d;
              p.x += (dx / d) * pen;
              p.y += (dy / d) * pen;
              p._overlap += pen * 0.45;
            }
          }

          if (p.y - p.r < GEOM.carTop) {
            const pen = GEOM.carTop - (p.y - p.r);
            p.y = GEOM.carTop + p.r;
            p._overlap += pen;
            p._ny += pen;
            if (pen > 0.6) p.againstGlass = true;
          }

          if (p.y < GEOM.doorY + GEOM.doorHalfThick) {
            if (p.x - p.r < GEOM.carLeft) {
              const pen = GEOM.carLeft - (p.x - p.r);
              p.x = GEOM.carLeft + p.r;
              p._overlap += pen;
              p._nx += pen;
              if (pen > 0.6) p.againstGlass = true;
            }
            if (p.x + p.r > GEOM.carRight) {
              const pen = p.x + p.r - GEOM.carRight;
              p.x = GEOM.carRight - p.r;
              p._overlap += pen;
              p._nx -= pen;
              if (pen > 0.6) p.againstGlass = true;
            }
          } else {
            if (p.x - p.r < GEOM.platformLeft) p.x = GEOM.platformLeft + p.r;
            if (p.x + p.r > GEOM.platformRight) p.x = GEOM.platformRight - p.r;
            if (p.y + p.r > GEOM.platformBottom) p.y = GEOM.platformBottom - p.r;
          }

          const pBL = resolveCircleAABB(p, 0, GEOM.doorY - GEOM.doorHalfThick, GEOM.doorLeft, GEOM.doorY + GEOM.doorHalfThick, 1.0);
          if (pBL > 0.6 && p.y < GEOM.doorY) p.againstGlass = true;

          const pBR = resolveCircleAABB(p, GEOM.doorRight, GEOM.doorY - GEOM.doorHalfThick, 390, GEOM.doorY + GEOM.doorHalfThick, 1.0);
          if (pBR > 0.6 && p.y < GEOM.doorY) p.againstGlass = true;

          if (state.doorProgress > 0.005) {
            const pDL = resolveCircleAABB(p, GEOM.doorLeft - 4, GEOM.doorY - GEOM.doorHalfThick, leftDoorEdge, GEOM.doorY + GEOM.doorHalfThick, 0.92);
            const pDR = resolveCircleAABB(p, rightDoorEdge, GEOM.doorY - GEOM.doorHalfThick, GEOM.doorRight + 4, GEOM.doorY + GEOM.doorHalfThick, 0.92);
            if ((pDL > 0.5 || pDR > 0.5) && p.y < GEOM.doorY) p.againstGlass = true;
          }
        }
      }
    }

    function step(dt) {
      if (state.hitStopTimer > 0) {
        state.hitStopTimer = Math.max(0, state.hitStopTimer - dt);
        return;
      }

      if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.comboTimer > 0) {
        state.comboTimer -= dt;
        if (state.comboTimer <= 0) state.combo = 0;
      }
      if (state.feverTimer > 0) {
        state.feverTimer = Math.max(0, state.feverTimer - dt);
        state.fever = (state.feverTimer / (5.5 + (perks.fever_boost || 0) * 2.0)) * 100;
      }

      // Update commuters
      for (let i = 0; i < passengers.length; i++) {
        const p = passengers[i];

        if (Math.abs(p.r - p.targetR) > 0.05) {
          p.r += (p.targetR - p.r) * Math.min(1, dt * 15);
        }

        if (p.alighted) {
          p.x += p.exitDir * 240 * dt;
          p.y += 65 * dt;
          continue;
        }

        if (p.seated) {
          const seat = seats.find(function (s) { return s.id === p.seatId; });
          if (seat) {
            p.x += (seat.x - p.x) * Math.min(1, dt * 16);
            p.y += (seat.y - p.y) * Math.min(1, dt * 16);
            p.vx = 0;
            p.vy = 0;
          }
          continue;
        }

        p.wobblePhase += dt * (3.2 + p.squeeze * 5);
        if (p.launchedTimer > 0) p.launchedTimer = Math.max(0, p.launchedTimer - dt);

        if (p.awakeTimer > 0) {
          p.awakeTimer = Math.max(0, p.awakeTimer - dt);
          if (p.y < GEOM.doorY && p.y > GEOM.carTop + 70) {
            p.vy -= 150 * dt;
          }
        }

        // Garlic aura pushes nearby commuters smoothly toward walls/corners to compress space!
        if (p.isGarlic && !p.garlicTriggered && p.y < GEOM.doorY - 22) {
          triggerGarlicBlast(p);
        }
        if (p.garlicTimer > 0) {
          p.garlicTimer = Math.max(0, p.garlicTimer - dt);
          if (Math.random() < dt * 2.5) {
            garlicRings.push({ x: p.x, y: p.y, r: 16, maxR: 135, life: 0.6, maxLife: 0.6 });
          }
          const auraR = 138;
          for (let j = 0; j < passengers.length; j++) {
            const o = passengers[j];
            if (o.id === p.id || o.alighted || o.seated || o.isGarlic) continue;
            const dx = o.x - p.x;
            const dy = o.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d < auraR && o.y < GEOM.doorY - 6) {
              const push = ((auraR - d) / auraR) * 240 * dt;
              o.vx += (dx / d) * push;
              // Bias slightly deeper into the car so garlic never pushes people out the door!
              o.vy += ((dy / d) - 0.35) * push;
            }
          }
        }

        // Paired lovers stay magnetically hugged together!
        if (p.loverPaired && p.partnerId) {
          const partner = passengers.find(function (pp) { return pp.id === p.partnerId; });
          if (partner && !partner.alighted) {
            const dx = partner.x - p.x;
            const dy = partner.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d > p.r + partner.r + 3) {
              p.vx += (dx / d) * 180 * dt;
              p.vy += (dy / d) * 180 * dt;
            }
          }
        }

        // Alighting commuters push gently toward doorway
        if (p.wantsExit && p.id !== state.grabbedId) {
          const dx = 195 - p.x;
          const dy = GEOM.doorY + 42 - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.vx += (dx / d) * 75 * dt;
          p.vy += (dy / d) * 75 * dt;
        }

        // Direct drag spring pulling (when in 'drag' mode, not slingshot!)
        if (state.pointerActive && state.dragMode === 'drag' && p.id === state.grabbedId) {
          let tx = state.pointerX;
          let ty = state.pointerY;

          if (p.y > GEOM.doorY - 6 && ty < GEOM.doorY - 12) {
            if (p.x < GEOM.doorLeft + p.r + 4 || p.x > GEOM.doorRight - p.r - 4) {
              tx = clamp(tx, GEOM.doorLeft + p.r + 8, GEOM.doorRight - p.r - 8);
            }
          }
          if (p.y < GEOM.doorY + 6 && ty > GEOM.doorY + 12) {
            if (p.x < GEOM.doorLeft + p.r + 4 || p.x > GEOM.doorRight - p.r - 4) {
              tx = clamp(tx, GEOM.doorLeft + p.r + 8, GEOM.doorRight - p.r - 8);
            }
          }

          const dx = tx - p.x;
          const dy = ty - p.y;
          const pull = p.hasCart ? 16 : 23;
          p.vx = dx * pull;
          p.vy = dy * pull;
          const maxV = p.hasCart ? 480 : 700;
          const spd = Math.hypot(p.vx, p.vy);
          if (spd > maxV) {
            p.vx = (p.vx / spd) * maxV;
            p.vy = (p.vy / spd) * maxV;
          }
        }

        // FEVER magnetic doorway suction for borderline commuters!
        if (state.feverTimer > 0 && !p.wantsExit && p.y > GEOM.doorY - 26 && p.y < GEOM.doorY + 26) {
          if (p.x > GEOM.doorLeft && p.x < GEOM.doorRight) {
            p.vy -= 210 * dt;
          }
        }

        // Check empty seats along walls!
        if (p.canSeat && !p.seated && !p.wantsExit && p.y < GEOM.doorY - 18) {
          for (let s = 0; s < seats.length; s++) {
            const seat = seats[s];
            if (seat.occupantId !== null) continue;
            if (Math.hypot(p.x - seat.x, p.y - seat.y) < 30) {
              p.seated = true;
              p.seatId = seat.id;
              seat.occupantId = p.id;
              p.targetR = Math.max(13, Math.round(p.baseR * 0.62));
              if (p.hasBackpack && !p.bagTucked) p.bagTucked = true;
              if (state.grabbedId === p.id) {
                state.grabbedId = null;
                state.dragMode = 'none';
              }
              stats.seatsGrabbed++;
              addScoreAndFever(200, 18, true);
              spawnBubble(p, '哈哈抢到座了！', 1.4, '#bbf7d0');
              addFloatText(seat.x + (seat.side === 'left' ? 38 : -38), seat.y - 16, '💺 抢座 +200!', '#4ade80', 15);
              spawnParticles(seat.x, seat.y, '#4ade80', 12, 130);
              callbacks && callbacks.onSeatSnap && callbacks.onSeatSnap(p);
              break;
            }
          }
        }

        // Coffee puddle slipperiness
        let onPuddle = false;
        for (let k = 0; k < puddles.length; k++) {
          const pd = puddles[k];
          if (Math.hypot(p.x - pd.x, p.y - pd.y) < pd.r + p.r * 0.5) {
            onPuddle = true;
            break;
          }
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        let damp = p.friction;
        if (p.isPhoneZombie && p.awakeTimer > 0) damp = 0.9;
        if (p.launchedTimer > 0) damp = 0.945;
        if (onPuddle) damp = 0.97;
        const frameDamp = Math.pow(damp, dt * 60);
        p.vx *= frameDamp;
        p.vy *= frameDamp;

        // First-time boarding bonus feedback!
        if (!p.boardedBonusGiven && isInsideCar(p) && !p.wantsExit) {
          p.boardedBonusGiven = true;
          addScoreAndFever(60, 9, p.launchedTimer > 0);
          if (p.launchedTimer > 0) {
            addFloatText(p.x, p.y - 22, '⚡ 丝滑冲车!', '#38bdf8', 13);
          }
        }

        if (p.y > GEOM.doorY + 14 && p.id !== state.grabbedId) {
          p.x += Math.sin(p.wobblePhase * 0.7) * 4 * dt;
        }
      }

      // Sliding door advance + wait_driver suction + clamp check
      if (state.doorClosing && !state.doorJammed) {
        const prevProg = state.doorProgress;
        state.doorProgress = Math.min(1, state.doorProgress + dt * 0.92);

        const leftDoorEdge = GEOM.doorLeft + (GEOM.doorRight - GEOM.doorLeft) * 0.5 * state.doorProgress;
        const rightDoorEdge = GEOM.doorRight - (GEOM.doorRight - GEOM.doorLeft) * 0.5 * state.doorProgress;
        const gap = rightDoorEdge - leftDoorEdge;

        const suctionBoost = (perks.wait_driver || 0) * 180 + (state.feverTimer > 0 ? 150 : 0);

        for (let i = 0; i < passengers.length; i++) {
          const p = passengers[i];
          if (p.alighted || p.seated) continue;
          const inDoorBand = Math.abs(p.y - GEOM.doorY) < p.r * 0.86;
          const inDoorX = p.x > GEOM.doorLeft - 4 && p.x < GEOM.doorRight + 4;
          if (inDoorBand && inDoorX) {
            if (p.y < GEOM.doorY - 3 && gap > p.r * 1.05) {
              p.vy -= (230 + suctionBoost) * dt;
            } else if (p.y > GEOM.doorY + 6 && gap > p.r * 1.1) {
              p.vy += 200 * dt;
            }
            if (gap < p.r * 1.6 && Math.abs(p.y - GEOM.doorY) < p.r * 0.8) {
              state.doorProgress = Math.max(0.2, prevProg - 0.08);
              state.doorJammed = true;
              state.clampedId = p.id;
              state.shakeTime = 0.45;
              state.shakeIntensity = 9;
              spawnBubble(p, '哎哟！夹到我了！！', 2.0, '#fecaca');
              spawnParticles(p.x, GEOM.doorY, '#ef4444', 14, 150);
              callbacks && callbacks.onDoorClamp && callbacks.onDoorClamp(p);
              break;
            }
          }
        }
      }

      const prevPos = passengers.map(function (p) { return { x: p.x, y: p.y }; });
      solveConstraints(dt, false);

      // Post-solve squeeze, coffee spill, alighting
      const coffeeResist = 1 + (perks.coffee_lid || 0) * 1.25;
      for (let i = 0; i < passengers.length; i++) {
        const p = passengers[i];
        if (p.alighted || p.seated) continue;

        if (!(p.id === state.grabbedId && state.dragMode === 'drag')) {
          p.vx += ((p.x - prevPos[i].x) / dt) * 0.14;
          p.vy += ((p.y - prevPos[i].y) / dt) * 0.14;
        }

        const rawSqueeze = clamp(p._overlap / (p.r * 0.9), 0, 1.8);
        p.squeeze += (rawSqueeze - p.squeeze) * Math.min(1, dt * 12);

        const nLen = Math.hypot(p._nx, p._ny);
        const targetSX = nLen > 0.01 ? (p._nx / nLen) * Math.min(0.28, p.squeeze * 0.24) : 0;
        const targetSY = nLen > 0.01 ? (p._ny / nLen) * Math.min(0.28, p.squeeze * 0.24) : 0;
        p.squishX += (targetSX - p.squishX) * Math.min(1, dt * 14);
        p.squishY += (targetSY - p.squishY) * Math.min(1, dt * 14);

        if ((p.squeeze > 0.44 || p.againstGlass) && isInsideCar(p) && !p.countedSquish) {
          p.countedSquish = true;
          stats.squishedFaces++;
        }

        if (p.hasCoffee && !p.coffeeSpilled) {
          if (p.squeeze > 0.48) {
            p.spillMeter = Math.min(1, p.spillMeter + (dt * (0.36 + p.squeeze * 0.5)) / coffeeResist);
            if (p.spillMeter >= 1) triggerCoffeeSpill(p);
          } else {
            p.spillMeter = Math.max(0, p.spillMeter - dt * 0.25);
          }
        }

        if (p.wantsExit && p.y > GEOM.doorY + 24) {
          p.alighted = true;
          stats.alightedCount++;
          if (state.grabbedId === p.id) {
            state.grabbedId = null;
            state.dragMode = 'none';
          }
          addScoreAndFever(180, 16, true);
          spawnBubble(p, '终于挤出来了！', 1.4, '#bbf7d0');
          addFloatText(p.x, GEOM.doorY + 10, '🏃 下车 +1.5s!', '#4ade80', 15);
          spawnParticles(p.x, p.y, '#34d399', 14, 150);
          callbacks && callbacks.onAlight && callbacks.onAlight(p);
        }

        p.idleBubbleTimer -= dt;
        if (p.idleBubbleTimer <= 0) {
          p.idleBubbleTimer = 5 + Math.random() * 6;
          if (bubbles.length < 3) {
            const def = passengerTypes[p.type] || passengerTypes.commuter;
            if (p.wantsExit) spawnBubble(p, '借过！我要下车！', 1.3, '#fecdd3');
            else if (p.squeeze > 0.48) {
              const hot = ['挤扁啦！', '脚离地了！', '脸贴玻璃了！'];
              spawnBubble(p, hot[Math.floor(Math.random() * hot.length)], 1.2, '#fef08a');
            } else if (def.lines && Math.random() < 0.3) {
              spawnBubble(p, def.lines[Math.floor(Math.random() * def.lines.length)], 1.2, '#ffffff');
            }
          }
        }
      }

      // Update VFX lists
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.life -= dt;
        if (b.passengerId) {
          const owner = passengers.find(function (pp) { return pp.id === b.passengerId; });
          if (owner) { b.x = owner.x; b.y = owner.y - owner.r - 14; }
        }
        if (b.life <= 0) bubbles.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (let i = pushWaves.length - 1; i >= 0; i--) {
        pushWaves[i].life -= dt;
        if (pushWaves[i].life <= 0) pushWaves.splice(i, 1);
      }
      for (let i = garlicRings.length - 1; i >= 0; i--) {
        const gr = garlicRings[i];
        gr.life -= dt;
        gr.r = 16 + (1 - gr.life / gr.maxLife) * (gr.maxR - 16);
        if (gr.life <= 0) garlicRings.splice(i, 1);
      }
      for (let i = floatTexts.length - 1; i >= 0; i--) {
        const ft = floatTexts[i];
        ft.life -= dt;
        ft.y += ft.vy * dt;
        ft.vy *= 0.94;
        if (ft.life <= 0) floatTexts.splice(i, 1);
      }
    }

    return {
      GEOM: GEOM,
      seats: seats,
      passengers: passengers,
      puddles: puddles,
      bubbles: bubbles,
      particles: particles,
      pushWaves: pushWaves,
      garlicRings: garlicRings,
      floatTexts: floatTexts,
      stats: stats,
      state: state,
      step: step,
      getCounts: getCounts,
      isInsideCar: isInsideCar,
      findPassengerAt: findPassengerAt,
      patPassenger: patPassenger,
      launchPassenger: launchPassenger,
      applyPushWave: applyPushWave,
      reopenDoors: reopenDoors,
      getCarryOverPassengers: getCarryOverPassengers,
      addFloatText: addFloatText
    };
  }

  const exported = {
    GEOM: GEOM,
    createWorld: createWorld
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.MetroGame = root.MetroGame || {};
    root.MetroGame.Physics = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
