// Block shapes, physical materials, pastel toy palettes, and weighted procedural spawner

export const MATERIALS = {
  wood: {
    id: 'wood',
    name: '原木',
    icon: '🪵',
    friction: 0.84,
    frictionStatic: 1.05,
    restitution: 0.03,
    density: 0.0022,
    scoreMult: 1.0,
    badgeBg: '#f6e4cc',
    badgeColor: '#7c4d1f',
    palettes: [
      { fill: '#f3c38a', stroke: '#b87c40', hi: '#ffe2ba', grain: 'rgba(165, 102, 42, 0.18)' },
      { fill: '#f4a792', stroke: '#b85c48', hi: '#ffd2c5', grain: 'rgba(165, 72, 52, 0.15)' },
      { fill: '#9fd7c0', stroke: '#4d9276', hi: '#caf2e1', grain: 'rgba(54, 125, 96, 0.15)' },
      { fill: '#a5c8f6', stroke: '#4d7cb8', hi: '#d3e7ff', grain: 'rgba(60, 102, 165, 0.15)' },
      { fill: '#d3b8f2', stroke: '#7e5ba8', hi: '#ecdcff', grain: 'rgba(110, 72, 160, 0.15)' },
      { fill: '#f7d887', stroke: '#ba9235', hi: '#fff0bd', grain: 'rgba(168, 128, 36, 0.16)' }
    ]
  },
  stone: {
    id: 'stone',
    name: '花岗岩',
    icon: '🪨',
    friction: 0.96,
    frictionStatic: 1.3,
    restitution: 0.01,
    density: 0.0052,
    scoreMult: 1.25,
    badgeBg: '#e4e7ee',
    badgeColor: '#414c61',
    palettes: [
      { fill: '#9aa4b5', stroke: '#556074', hi: '#c7d0de', grain: 'rgba(62, 72, 92, 0.22)' },
      { fill: '#b3aba2', stroke: '#6d655d', hi: '#d8d2ca', grain: 'rgba(84, 76, 68, 0.22)' }
    ]
  },
  ice: {
    id: 'ice',
    name: '冰晶',
    icon: '🧊',
    friction: 0.1,
    frictionStatic: 0.14,
    restitution: 0.06,
    density: 0.0018,
    scoreMult: 1.5,
    badgeBg: '#dcf4ff',
    badgeColor: '#1d75a8',
    palettes: [
      { fill: '#9fe5ff', stroke: '#3c9ed1', hi: '#e6f9ff', grain: 'rgba(255, 255, 255, 0.55)' }
    ]
  },
  balloon: {
    id: 'balloon',
    name: '云朵轻块',
    icon: '🎈',
    friction: 0.78,
    frictionStatic: 0.95,
    restitution: 0.1,
    density: 0.00055,
    buoyancy: 0.52,
    scoreMult: 1.35,
    badgeBg: '#ffe6f0',
    badgeColor: '#b83d71',
    palettes: [
      { fill: '#ffb8d4', stroke: '#d15a8b', hi: '#ffe3ee', grain: 'rgba(255, 255, 255, 0.45)' },
      { fill: '#a9f0e2', stroke: '#3ca390', hi: '#e0fff9', grain: 'rgba(255, 255, 255, 0.45)' }
    ]
  },
  gold: {
    id: 'gold',
    name: '黄金奇观',
    icon: '👑',
    friction: 0.88,
    frictionStatic: 1.15,
    restitution: 0.02,
    density: 0.0032,
    scoreMult: 2.0,
    badgeBg: '#fff0bd',
    badgeColor: '#9c6200',
    palettes: [
      { fill: '#ffd761', stroke: '#b97b0e', hi: '#fff4bd', grain: 'rgba(255, 255, 255, 0.55)' }
    ]
  }
};

export const SHAPES = {
  plank: {
    id: 'plank',
    name: '宽木梁',
    minLevel: 0,
    weight: 1.4,
    approxArea: 136 * 28,
    build(Matter, x, y, opts) {
      return Matter.Bodies.rectangle(x, y, 136, 28, opts);
    }
  },
  brick: {
    id: 'brick',
    name: '大砖块',
    minLevel: 0,
    weight: 1.5,
    approxArea: 92 * 44,
    build(Matter, x, y, opts) {
      return Matter.Bodies.rectangle(x, y, 92, 44, opts);
    }
  },
  square: {
    id: 'square',
    name: '大方墩',
    minLevel: 0,
    weight: 1.3,
    approxArea: 62 * 62,
    build(Matter, x, y, opts) {
      return Matter.Bodies.rectangle(x, y, 62, 62, opts);
    }
  },
  trapezoid: {
    id: 'trapezoid',
    name: '梯形基座',
    minLevel: 0,
    weight: 1.2,
    approxArea: 102 * 44,
    build(Matter, x, y, opts) {
      return Matter.Bodies.trapezoid(x, y, 118, 44, 0.28, opts);
    }
  },
  pillar: {
    id: 'pillar',
    name: '高挑立柱',
    minLevel: 1,
    weight: 1.1,
    approxArea: 34 * 96,
    build(Matter, x, y, opts) {
      return Matter.Bodies.rectangle(x, y, 34, 96, opts);
    }
  },
  l_shape: {
    id: 'l_shape',
    name: 'L型转角',
    minLevel: 1,
    weight: 1.1,
    approxArea: 86 * 28 + 28 * 54,
    build(Matter, x, y, opts) {
      const p1 = Matter.Bodies.rectangle(0, 20, 86, 28);
      const p2 = Matter.Bodies.rectangle(-29, -18, 28, 52);
      const body = Matter.Body.create({ ...opts, parts: [p1, p2] });
      Matter.Body.setPosition(body, { x, y });
      return body;
    }
  },
  t_shape: {
    id: 't_shape',
    name: 'T型卡榫',
    minLevel: 2,
    weight: 1.0,
    approxArea: 98 * 26 + 30 * 44,
    build(Matter, x, y, opts) {
      const top = Matter.Bodies.rectangle(0, -17, 98, 26);
      const stem = Matter.Bodies.rectangle(0, 17, 30, 44);
      const body = Matter.Body.create({ ...opts, parts: [top, stem] });
      Matter.Body.setPosition(body, { x, y });
      return body;
    }
  },
  arch: {
    id: 'arch',
    name: '凯旋拱桥',
    minLevel: 2,
    weight: 0.95,
    approxArea: 112 * 24 + 24 * 40 * 2,
    build(Matter, x, y, opts) {
      const lintel = Matter.Bodies.rectangle(0, -18, 112, 24);
      const leftLeg = Matter.Bodies.rectangle(-44, 14, 24, 40);
      const rightLeg = Matter.Bodies.rectangle(44, 14, 24, 40);
      const body = Matter.Body.create({ ...opts, parts: [lintel, leftLeg, rightLeg] });
      Matter.Body.setPosition(body, { x, y });
      return body;
    }
  },
  hexagon: {
    id: 'hexagon',
    name: '六角宝石',
    minLevel: 2,
    weight: 0.85,
    approxArea: 3600,
    build(Matter, x, y, opts) {
      const body = Matter.Bodies.polygon(x, y, 6, 36, opts);
      Matter.Body.setAngle(body, Math.PI / 6); // flat bottom
      return body;
    }
  },
  triangle: {
    id: 'triangle',
    name: '尖顶屋檐',
    minLevel: 3,
    weight: 0.7,
    approxArea: 0.5 * 96 * 56,
    build(Matter, x, y, opts) {
      const verts = [
        { x: -48, y: 20 },
        { x: 48, y: 20 },
        { x: 0, y: -36 }
      ];
      return Matter.Bodies.fromVertices(x, y, [verts], opts);
    }
  },
  wide_slab: {
    id: 'wide_slab',
    name: '万能大平板',
    minLevel: 999, // Special prop shape (also occasional jackpot!)
    weight: 0,
    approxArea: 164 * 28,
    build(Matter, x, y, opts) {
      return Matter.Bodies.rectangle(x, y, 164, 28, opts);
    }
  }
};

export function createBlockSpec(placedCount, heightMeters, options = {}) {
  const level = Math.floor(placedCount / 3) + Math.floor(heightMeters / 10);
  const excludeShape = options.excludeShape || null;

  // Choose shape
  let shapeId = options.shapeId;
  if (!shapeId) {
    const candidates = Object.values(SHAPES).filter(
      (s) => s.weight > 0 && s.minLevel <= level && s.id !== excludeShape
    );
    const totalW = candidates.reduce((acc, s) => acc + s.weight, 0);
    let r = Math.random() * totalW;
    shapeId = candidates[0].id;
    for (const s of candidates) {
      r -= s.weight;
      if (r <= 0) {
        shapeId = s.id;
        break;
      }
    }
  }

  // Choose material based on progression (first 3 blocks always friendly wood)
  let materialId = options.materialId;
  if (!materialId) {
    if (placedCount < 3) {
      materialId = 'wood';
    } else {
      const roll = Math.random();
      if (roll < 0.08 + Math.min(0.06, heightMeters * 0.001)) {
        materialId = 'gold';
      } else if (roll < 0.22) {
        materialId = 'stone';
      } else if (roll < 0.35 && placedCount >= 5) {
        materialId = 'ice';
      } else if (roll < 0.47 && placedCount >= 4) {
        materialId = 'balloon';
      } else {
        materialId = 'wood';
      }
    }
  }

  const mat = MATERIALS[materialId];
  const paletteIndex = Math.floor(Math.random() * mat.palettes.length);

  return {
    shapeId,
    materialId,
    paletteIndex,
    angle: 0,
    isGlued: Boolean(options.isGlued)
  };
}

export function getBaseScoreForSpec(spec) {
  const shape = SHAPES[spec.shapeId];
  const mat = MATERIALS[spec.materialId];
  const raw = Math.round((shape.approxArea / 78) * mat.scoreMult);
  return Math.max(25, raw);
}

export function createMatterBodyFromSpec(Matter, spec, x, y, extraMeta = {}) {
  const shape = SHAPES[spec.shapeId];
  const mat = MATERIALS[spec.materialId];
  const body = shape.build(Matter, x, y, {
    friction: mat.friction,
    frictionStatic: mat.frictionStatic,
    frictionAir: 0.012,
    restitution: mat.restitution,
    density: mat.density,
    slop: 0.02,
    sleepThreshold: 38
  });

  if (spec.angle) {
    Matter.Body.setAngle(body, spec.angle);
  }

  body.blockMeta = {
    id: extraMeta.id || `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    shapeId: spec.shapeId,
    materialId: spec.materialId,
    paletteIndex: spec.paletteIndex,
    baseScore: getBaseScoreForSpec(spec),
    isGlued: Boolean(spec.isGlued),
    isWelded: Boolean(extraMeta.isWelded),
    isSolidified: Boolean(extraMeta.isSolidified),
    isSettled: Boolean(extraMeta.isSettled),
    landmarkType: spec.materialId === 'gold' ? (extraMeta.landmarkType || pickLandmark()) : null,
    wobble: 0,
    squash: 0,
    blinkOffset: Math.random() * 6,
    spawnTime: performance.now()
  };

  return body;
}

function pickLandmark() {
  const list = ['crown', 'windmill', 'cat', 'lantern'];
  return list[Math.floor(Math.random() * list.length)];
}

// Helper to draw a crisp preview of a block spec on a small canvas (Next preview & Reroll cards)
export function drawSpecPreview(canvas, spec) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.width;
  const h = canvas.height;
  // Use CSS pixel size if already scaled? Keep direct canvas resolution crisp
  ctx.clearRect(0, 0, w, h);

  const Matter = window.Matter;
  const tempBody = createMatterBodyFromSpec(Matter, { ...spec, angle: 0 }, 0, 0);
  const bounds = tempBody.bounds;
  const bw = bounds.max.x - bounds.min.x;
  const bh = bounds.max.y - bounds.min.y;
  const pad = 10;
  const scale = Math.min((w - pad * 2) / Math.max(1, bw), (h - pad * 2) / Math.max(1, bh), 0.72);
  const cx = (bounds.min.x + bounds.max.x) / 2;
  const cy = (bounds.min.y + bounds.max.y) / 2;

  const mat = MATERIALS[spec.materialId];
  const pal = mat.palettes[spec.paletteIndex % mat.palettes.length];

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  const parts = tempBody.parts.length > 1 ? tempBody.parts.slice(1) : [tempBody];
  for (const part of parts) {
    ctx.beginPath();
    part.vertices.forEach((v, i) => {
      if (i === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fillStyle = pal.fill;
    ctx.fill();
    ctx.lineWidth = 3 / scale;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = pal.stroke;
    ctx.stroke();
  }

  // Cute mini eyes in preview
  ctx.fillStyle = '#2c3448';
  const eyeY = cy - 2;
  ctx.beginPath();
  ctx.arc(cx - 10, eyeY, 3.2, 0, Math.PI * 2);
  ctx.arc(cx + 10, eyeY, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
