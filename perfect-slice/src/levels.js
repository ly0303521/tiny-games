(function (root) {
  const PRNG =
    typeof module !== 'undefined' && module.exports
      ? require('./prng.js')
      : root.PerfectSlice.PRNG;
  const Geometry =
    typeof module !== 'undefined' && module.exports
      ? require('./geometry.js')
      : root.PerfectSlice.Geometry;

  // Crisp Bauhaus / Japanese Origami color palettes against warm paper (#FAF8F5)
  const PALETTES = [
    { name: 'vermilion', main: '#FF5E5B', light: '#FF8582', dark: '#DC3B38', alt: '#FF7875', ink: '#1C1917' },
    { name: 'teal',      main: '#14B8A6', light: '#5EEAD4', dark: '#0D9488', alt: '#2DD4BF', ink: '#1C1917' },
    { name: 'ochre',     main: '#F59E0B', light: '#FCD34D', dark: '#D97706', alt: '#FBBF24', ink: '#1C1917' },
    { name: 'cobalt',    main: '#3B82F6', light: '#93C5FD', dark: '#2563EB', alt: '#60A5FA', ink: '#1C1917' },
    { name: 'jade',      main: '#10B981', light: '#6EE7B7', dark: '#059669', alt: '#34D399', ink: '#1C1917' },
    { name: 'plum',      main: '#8B5CF6', light: '#C4B5FD', dark: '#6D28D9', alt: '#A78BFA', ink: '#1C1917' },
    { name: 'persimmon', main: '#F97316', light: '#FDBA74', dark: '#EA580C', alt: '#FB923C', ink: '#1C1917' },
    { name: 'rose',      main: '#EC4899', light: '#F9A8D4', dark: '#DB2777', alt: '#F472B6', ink: '#1C1917' }
  ];

  function buildStar5Points() {
    const pts = [];
    const outerR = 1.05;
    const innerR = 0.46;
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outerR : innerR;
      pts.push([Number((Math.cos(angle) * r).toFixed(4)), Number((Math.sin(angle) * r).toFixed(4))]);
    }
    return pts;
  }

  // 20 Distinct Curated Convex & Concave Shapes
  const SHAPES = [
    {
      id: 'square',
      name: '方正折纸',
      kind: 'convex',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [[-0.95, -0.95], [0.95, -0.95], [0.95, 0.95], [-0.95, 0.95]],
      dots: [[-0.44, -0.34], [0.44, 0.34]]
    },
    {
      id: 'diamond',
      name: '菱形镜片',
      kind: 'convex',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [[0, -1.12], [0.84, 0], [0, 1.12], [-0.84, 0]],
      dots: [[0, -0.48], [0, 0.48]]
    },
    {
      id: 'trapezoid',
      name: '等腰梯台',
      kind: 'convex',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [[-0.56, -0.85], [0.56, -0.85], [1.04, 0.85], [-1.04, 0.85]],
      dots: [[-0.36, 0.28], [0.36, -0.22]]
    },
    {
      id: 'l_shape',
      name: '折角曲尺',
      kind: 'concave',
      symmetric: false,
      points: [[-0.9, -1.0], [-0.14, -1.0], [-0.14, 0.24], [0.96, 0.24], [0.96, 1.0], [-0.9, 1.0]],
      dots: [[-0.52, -0.46], [0.42, 0.62]]
    },
    {
      id: 'heart',
      name: '折纸之心',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [0, -0.4], [0.48, -0.95], [1.02, -0.46], [0.92, 0.1],
        [0, 1.04], [-0.92, 0.1], [-1.02, -0.46], [-0.48, -0.95]
      ],
      dots: [[-0.46, -0.34], [0.46, -0.34]]
    },
    {
      id: 't_shape',
      name: '丁字积木',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [-1.0, -0.9], [1.0, -0.9], [1.0, -0.22], [0.34, -0.22],
        [0.34, 1.0], [-0.34, 1.0], [-0.34, -0.22], [-1.0, -0.22]
      ],
      dots: [[-0.56, -0.56], [0.0, 0.44]]
    },
    {
      id: 'arrow',
      name: '疾风箭矢',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [0, -1.1], [0.96, -0.1], [0.4, -0.1], [0.4, 1.04],
        [-0.4, 1.04], [-0.4, -0.1], [-0.96, -0.1]
      ],
      dots: [[-0.28, -0.24], [0.14, 0.56]]
    },
    {
      id: 'star5',
      name: '五芒星标',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: buildStar5Points(),
      dots: [[-0.22, -0.14], [0.22, 0.18]]
    },
    {
      id: 'notched_shield',
      name: '缺口徽盾',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [-0.86, -0.88], [-0.24, -0.88], [0, -0.52], [0.24, -0.88],
        [0.86, -0.88], [0.96, 0.1], [0.56, 0.68], [0, 1.08],
        [-0.56, 0.68], [-0.96, 0.1]
      ],
      dots: [[-0.46, -0.24], [0.44, 0.24]]
    },
    {
      id: 'crystal',
      name: '六棱水晶',
      kind: 'convex',
      symmetric: false,
      points: [
        [-0.16, -1.1], [0.76, -0.64], [0.96, 0.22],
        [0.26, 1.06], [-0.68, 0.82], [-0.94, -0.24]
      ],
      dots: [[-0.36, -0.24], [0.36, 0.28]]
    },
    {
      id: 'asym_gem',
      name: '偏心宝石',
      kind: 'convex',
      symmetric: false,
      points: [
        [-0.35, -1.04], [0.56, -0.8], [1.04, -0.04],
        [0.66, 0.78], [-0.44, 1.02], [-0.96, 0.18], [-0.82, -0.54]
      ],
      dots: [[-0.4, 0.16], [0.42, -0.22]]
    },
    {
      id: 'u_arch',
      name: '拱门回廊',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [-0.95, -0.9], [-0.34, -0.9], [-0.34, 0.28], [0.34, 0.28],
        [0.34, -0.9], [0.95, -0.9], [0.95, 0.92], [-0.95, 0.92]
      ],
      dots: [[-0.64, -0.32], [0.64, -0.32]]
    },
    {
      id: 'lightning',
      name: '折角闪电',
      kind: 'concave',
      symmetric: false,
      points: [
        [-0.15, -1.08], [0.68, -1.08], [0.16, -0.12],
        [0.82, -0.12], [-0.22, 1.08], [-0.02, 0.12], [-0.72, 0.12]
      ],
      dots: [[0.06, -0.56], [0.14, 0.34]]
    },
    {
      id: 'crown',
      name: '三峰皇冠',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [-0.95, -0.72], [-0.42, -0.06], [0, -0.94], [0.42, -0.06],
        [0.95, -0.72], [0.82, 0.88], [-0.82, 0.88]
      ],
      dots: [[-0.44, 0.42], [0.44, 0.42]]
    },
    {
      id: 'house',
      name: '屋檐剪纸',
      kind: 'concave',
      symmetric: false,
      points: [
        [0, -1.02], [0.36, -0.68], [0.36, -0.96], [0.68, -0.96],
        [0.68, -0.38], [1.0, -0.08], [0.76, -0.08], [0.76, 0.96],
        [-0.76, 0.96], [-0.76, -0.08], [-1.0, -0.08]
      ],
      dots: [[-0.36, 0.38], [0.36, 0.02]]
    },
    {
      id: 'hourglass',
      name: '沙漏双锥',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [-0.88, -0.96], [0.88, -0.96], [0.24, 0],
        [0.88, 0.96], [-0.88, 0.96], [-0.24, 0]
      ],
      dots: [[0, -0.56], [0, 0.56]]
    },
    {
      id: 'crescent',
      name: '弯月银钩',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'horizontal',
      points: [
        [0.42, -0.96], [-0.15, -0.92], [-0.68, -0.58], [-0.94, 0],
        [-0.68, 0.58], [-0.15, 0.92], [0.42, 0.96], [0.05, 0.68],
        [-0.24, 0.34], [-0.32, 0], [-0.24, -0.34], [0.05, -0.68]
      ],
      dots: [[-0.54, -0.38], [-0.54, 0.38]]
    },
    {
      id: 'boomerang',
      name: '回旋飞镖',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [-0.98, 0.45], [-0.12, -0.92], [0.12, -0.92],
        [0.98, 0.45], [0.62, 0.72], [0, -0.22], [-0.62, 0.72]
      ],
      dots: [[-0.48, 0.16], [0.48, 0.16]]
    },
    {
      id: 'stepped_tetris',
      name: '阶梯方砖',
      kind: 'concave',
      symmetric: false,
      points: [
        [-1.0, -0.78], [0.28, -0.78], [0.28, -0.02], [1.0, -0.02],
        [1.0, 0.78], [-0.28, 0.78], [-0.28, 0.02], [-1.0, 0.02]
      ],
      dots: [[-0.42, -0.38], [0.42, 0.38]]
    },
    {
      id: 'kite_tail',
      name: '燕尾风筝',
      kind: 'concave',
      symmetric: true,
      symmetryAxis: 'vertical',
      points: [
        [0, -1.08], [0.86, -0.15], [0.44, 0.98],
        [0, 0.44], [-0.44, 0.98], [-0.86, -0.15]
      ],
      dots: [[-0.36, -0.04], [0.36, -0.04]]
    }
  ];

  // Curated order for Classic Lv 1..20 for ideal progressive difficulty curve
  const CAMPAIGN_ORDER = [
    { shapeId: 'square',         rot: 0 },
    { shapeId: 'diamond',        rot: 14 },
    { shapeId: 'l_shape',        rot: 0 },
    { shapeId: 'heart',          rot: 16 },   // Lv 4: Red-Dot Split!
    { shapeId: 'arrow',          rot: -22 },
    { shapeId: 'star5',          rot: 12 },
    { shapeId: 'notched_shield', rot: -15 },  // Lv 7: Red-Dot Split!
    { shapeId: 'asym_gem',       rot: 24 },
    { shapeId: 't_shape',        rot: -18 },
    { shapeId: 'crystal',        rot: 20 },   // Lv 10: Red-Dot Split!
    { shapeId: 'trapezoid',      rot: 32 },
    { shapeId: 'u_arch',         rot: -14 },
    { shapeId: 'house',          rot: 18 },   // Lv 13: Red-Dot Split!
    { shapeId: 'crown',          rot: -16 },
    { shapeId: 'lightning',      rot: 22 },
    { shapeId: 'hourglass',      rot: 28 },   // Lv 16: Red-Dot Split!
    { shapeId: 'crescent',       rot: -24 },
    { shapeId: 'boomerang',      rot: 35 },
    { shapeId: 'stepped_tetris', rot: -20 },  // Lv 19: Red-Dot Split!
    { shapeId: 'kite_tail',      rot: 26 }
  ];

  function getShapeById(id) {
    for (let i = 0; i < SHAPES.length; i++) {
      if (SHAPES[i].id === id) return SHAPES[i];
    }
    return SHAPES[0];
  }

  /**
   * Generates a guaranteed simple (non-self-intersecting) concave asymmetric polygon
   * using monotonically ordered polar angles around the origin.
   */
  function generateProceduralShape(rng, idx) {
    const names = ['棱角晶石', '折翼纸鹤', '异形徽章', '折痕碎片', '星芒残片', '偏心棱镜'];
    const n = PRNG.randInt(rng, 7, 10);
    const points = [];
    const baseStep = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const jitter = PRNG.randRange(rng, -baseStep * 0.22, baseStep * 0.22);
      const angle = i * baseStep + jitter;
      // Alternate notches and peaks for unmistakable concave origami feel
      const isNotch = i % 2 === 1 && rng() < 0.72;
      const r = isNotch ? PRNG.randRange(rng, 0.44, 0.64) : PRNG.randRange(rng, 0.84, 1.08);
      points.push([Number((Math.cos(angle) * r).toFixed(4)), Number((Math.sin(angle) * r).toFixed(4))]);
    }

    // Place 2 safe interior red dots along a random diameter well inside the minimum radius
    const dotAngle = PRNG.randRange(rng, 0, Math.PI);
    const dotR = 0.24;
    const dots = [
      [Number((Math.cos(dotAngle) * dotR).toFixed(4)), Number((Math.sin(dotAngle) * dotR).toFixed(4))],
      [Number((-Math.cos(dotAngle) * dotR).toFixed(4)), Number((-Math.sin(dotAngle) * dotR).toFixed(4))]
    ];

    return {
      id: 'proc_' + idx,
      name: names[idx % names.length],
      kind: 'concave',
      symmetric: false,
      points: points,
      dots: dots
    };
  }

  function getToleranceForLevel(levelNum) {
    const table = [5.0, 4.5, 4.0, 3.5, 2.5, 2.2, 2.0, 1.8, 1.5, 1.2];
    if (levelNum <= 1) return table[0];
    if (levelNum <= table.length) return table[levelNum - 1];
    return 1.2;
  }

  function isRedDotLevel(levelNum) {
    return levelNum >= 4 && (levelNum - 4) % 3 === 0;
  }

  function getArenaBox(safeTop) {
    const top = Math.round((safeTop || 12) + 118);
    // Stage area: x=18..372 (width 354), y=top..top+382
    // Shape fit box sits centered inside stage with generous margin for drifting halves & swipe gestures
    return {
      stage: { x: 18, y: top, width: 354, height: 382 },
      fitBox: { x: 67, y: top + 63, width: 256, height: 256 }
    };
  }

  function buildLevelInstance(shapeDef, opts) {
    const safeTop = opts && opts.safeTop !== undefined ? opts.safeTop : 12;
    const rotationDeg = opts && opts.rotationDeg !== undefined ? opts.rotationDeg : 0;
    const redDots = Boolean(opts && opts.redDots);
    const arena = getArenaBox(safeTop);
    const palette = PALETTES[(opts.paletteIdx || 0) % PALETTES.length];
    const fitted = Geometry.fitPolygonToBox(
      shapeDef.points,
      redDots ? shapeDef.dots : null,
      arena.fitBox,
      rotationDeg
    );

    return {
      mode: opts.mode || 'classic',
      levelNum: opts.levelNum || 1,
      dailyIndex: opts.dailyIndex || 0,
      dailyTotal: opts.dailyTotal || 5,
      dailyDate: opts.dailyDate || '',
      shapeId: shapeDef.id,
      shapeName: shapeDef.name,
      shapeKind: shapeDef.kind,
      rotationDeg: rotationDeg,
      tolerance: opts.tolerance !== undefined ? opts.tolerance : 5.0,
      redDotsEnabled: redDots,
      palette: palette,
      stage: arena.stage,
      fitBox: arena.fitBox,
      poly: fitted.poly,
      triangles: fitted.triangles,
      dots: fitted.dots,
      totalArea: fitted.totalArea,
      centroid: fitted.centroid,
      bounds: fitted.bounds
    };
  }

  function generateClassicLevel(levelNum, safeTop) {
    const num = Math.max(1, Math.floor(levelNum || 1));
    const tolerance = getToleranceForLevel(num);
    const redDots = isRedDotLevel(num);

    let shapeDef;
    let rotationDeg;

    if (num <= CAMPAIGN_ORDER.length) {
      const entry = CAMPAIGN_ORDER[num - 1];
      shapeDef = getShapeById(entry.shapeId);
      rotationDeg = entry.rot;
    } else {
      const rng = PRNG.createRng('perfect-slice-classic-lv-' + num);
      if (num % 2 === 1) {
        shapeDef = generateProceduralShape(rng, num);
        rotationDeg = Math.round(PRNG.randRange(rng, -45, 45));
      } else {
        const idx = Math.floor(rng() * SHAPES.length);
        shapeDef = SHAPES[idx];
        rotationDeg = Math.round(PRNG.randRange(rng, -55, 55));
      }
    }

    return buildLevelInstance(shapeDef, {
      mode: 'classic',
      levelNum: num,
      tolerance: tolerance,
      redDots: redDots,
      rotationDeg: rotationDeg,
      paletteIdx: num - 1,
      safeTop: safeTop
    });
  }

  function generateDailyChallenge(dateKey, safeTop) {
    const key = dateKey || PRNG.getDateKey();
    const rng = PRNG.createRng('perfect-slice-daily-5cut-' + key);

    // Pick 5 varied shapes: 1 convex, 2 curated concave, 1 asymmetric, 1 procedural shard
    const convexPool = SHAPES.filter(function (s) { return s.kind === 'convex'; });
    const concavePool = SHAPES.filter(function (s) { return s.kind === 'concave'; });
    const asymPool = SHAPES.filter(function (s) { return !s.symmetric; });

    PRNG.shuffle(convexPool, rng);
    PRNG.shuffle(concavePool, rng);
    PRNG.shuffle(asymPool, rng);

    const chosen = [];
    const usedIds = {};
    function pickFrom(pool) {
      for (let i = 0; i < pool.length; i++) {
        if (!usedIds[pool[i].id]) {
          usedIds[pool[i].id] = true;
          chosen.push(pool[i]);
          return;
        }
      }
    }

    pickFrom(convexPool);
    pickFrom(concavePool);
    pickFrom(asymPool);
    pickFrom(concavePool);
    chosen.push(generateProceduralShape(rng, PRNG.hashString(key) % 97));

    const paletteOffset = Math.floor(rng() * PALETTES.length);
    const levels = [];
    for (let i = 0; i < 5; i++) {
      const rot = Math.round(PRNG.randRange(rng, -42, 42));
      levels.push(
        buildLevelInstance(chosen[i], {
          mode: 'daily',
          levelNum: i + 1,
          dailyIndex: i,
          dailyTotal: 5,
          dailyDate: key,
          tolerance: 2.5,
          redDots: false,
          rotationDeg: rot,
          paletteIdx: paletteOffset + i,
          safeTop: safeTop
        })
      );
    }

    return {
      dateKey: key,
      levels: levels
    };
  }

  function evaluateCut(sliceRes, levelData) {
    const error = sliceRes.error; // |pctA - 50|
    const tol = levelData.tolerance;
    let dotsSeparated = true;

    if (levelData.redDotsEnabled && levelData.dots && levelData.dots.length >= 2) {
      const dotCheck = Geometry.checkRedDotsSeparated(levelData.dots, sliceRes.line);
      dotsSeparated = dotCheck.separated;
    }

    const exact50 = Math.round(sliceRes.pctA * 10) === 500;
    const isPerfect = dotsSeparated && error <= 0.3;
    const isGreat = dotsSeparated && !isPerfect && error <= Math.min(1.0, tol * 0.45);
    const passed = dotsSeparated && error <= tol;

    let tier = 'fail';
    let stamp = '😅 切歪了一点';
    let accent = '#EF4444';
    let emoji = '😅';

    if (!dotsSeparated) {
      tier = 'fail_dots';
      stamp = '🚫 红点未分离';
      accent = '#E11D48';
      emoji = '🚫';
    } else if (isPerfect) {
      tier = 'perfect';
      stamp = exact50 ? '💎 50.0% 强迫症封神' : '💎 神级平分!';
      accent = '#0D9488';
      emoji = '💎';
    } else if (isGreat) {
      tier = 'great';
      stamp = '🔥 极度精准';
      accent = '#F59E0B';
      emoji = '🔥';
    } else if (passed) {
      tier = 'pass';
      stamp = '✨ 漂亮通过';
      accent = '#10B981';
      emoji = '✨';
    } else {
      tier = 'fail';
      stamp = '😅 切歪了一点';
      accent = '#EF4444';
      emoji = error <= 5.0 ? '🟡' : '😅';
    }

    const accuracy = Math.max(0, 100 - error * 2);

    return {
      passed: passed,
      dotsSeparated: dotsSeparated,
      isPerfect: isPerfect,
      exact50: exact50,
      tier: tier,
      stamp: stamp,
      accent: accent,
      emoji: emoji,
      error: error,
      accuracy: accuracy,
      tolerance: tol
    };
  }

  function summarizeDaily(dateKey, results) {
    let totalError = 0;
    let emojis = [];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      totalError += r.error;
      if (r.error <= 0.3) emojis.push('💎');
      else if (r.error <= 1.0) emojis.push('🔥');
      else if (r.error <= 2.5) emojis.push('✨');
      else if (r.error <= 5.0) emojis.push('🟡');
      else emojis.push('😅');
    }
    const count = Math.max(1, results.length);
    const avgError = totalError / count;
    const avgAccuracy = Math.max(0, 100 - avgError * 2);

    let rankTitle = '稳健刀客！';
    let rankBadge = '✂️ 稳健刀客';
    if (totalError <= 2.0) {
      rankTitle = '强迫症封神！';
      rankBadge = '💎 强迫症封神';
    } else if (totalError <= 4.5) {
      rankTitle = '几何大师！';
      rankBadge = '🔥 几何大师';
    } else if (totalError <= 8.0) {
      rankTitle = '精准工匠！';
      rankBadge = '✨ 精准工匠';
    }

    const shareHeadline =
      '📐 完美一刀切 #今日挑战 | 5刀总误差 ' +
      totalError.toFixed(1) +
      '% | ' +
      rankTitle;
    const shareText =
      shareHeadline +
      '\n日期 ' +
      dateKey +
      ' · 平均精准度 ' +
      avgAccuracy.toFixed(1) +
      '%\n战绩：' +
      emojis.join('');

    return {
      dateKey: dateKey,
      totalError: totalError,
      avgError: avgError,
      avgAccuracy: avgAccuracy,
      emojis: emojis,
      rankTitle: rankTitle,
      rankBadge: rankBadge,
      shareHeadline: shareHeadline,
      shareText: shareText
    };
  }

  const exported = {
    PALETTES: PALETTES,
    SHAPES: SHAPES,
    CAMPAIGN_ORDER: CAMPAIGN_ORDER,
    getShapeById: getShapeById,
    generateProceduralShape: generateProceduralShape,
    getToleranceForLevel: getToleranceForLevel,
    isRedDotLevel: isRedDotLevel,
    getArenaBox: getArenaBox,
    buildLevelInstance: buildLevelInstance,
    generateClassicLevel: generateClassicLevel,
    generateDailyChallenge: generateDailyChallenge,
    evaluateCut: evaluateCut,
    summarizeDaily: summarizeDaily
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PerfectSlice = root.PerfectSlice || {};
    root.PerfectSlice.Levels = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
