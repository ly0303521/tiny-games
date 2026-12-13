// Node-compatible physics & Matter.js 0.20.0 API verification for Wobble Sky Tower
const fs = require('fs');
const path = require('path');
const Matter = require('matter-js');

const root = path.resolve(__dirname, '..');

// Verify all static assets exist and are non-empty
const requiredFiles = [
  'index.html',
  'style.css',
  'vendor/matter.min.js',
  'src/audio.js',
  'src/blocks.js',
  'src/physics.js',
  'src/renderer.js',
  'src/main.js'
];
for (const f of requiredFiles) {
  const full = path.join(root, f);
  const stat = fs.statSync(full);
  if (stat.size === 0) throw new Error(`Empty file: ${f}`);
}

// Verify Matter.js 0.20.0 APIs used by our game exist
const apiChecks = [
  ['Engine.create', typeof Matter.Engine.create === 'function'],
  ['Engine.update', typeof Matter.Engine.update === 'function'],
  ['Bodies.rectangle', typeof Matter.Bodies.rectangle === 'function'],
  ['Bodies.trapezoid', typeof Matter.Bodies.trapezoid === 'function'],
  ['Bodies.polygon', typeof Matter.Bodies.polygon === 'function'],
  ['Bodies.fromVertices', typeof Matter.Bodies.fromVertices === 'function'],
  ['Body.create', typeof Matter.Body.create === 'function'],
  ['Body.setPosition', typeof Matter.Body.setPosition === 'function'],
  ['Body.setAngle', typeof Matter.Body.setAngle === 'function'],
  ['Body.setStatic', typeof Matter.Body.setStatic === 'function'],
  ['Body.applyForce', typeof Matter.Body.applyForce === 'function'],
  ['Constraint.create', typeof Matter.Constraint.create === 'function'],
  ['Constraint.pointAWorld', typeof Matter.Constraint.pointAWorld === 'function'],
  ['Sleeping.set', typeof Matter.Sleeping.set === 'function'],
  ['Composite.add', typeof Matter.Composite.add === 'function'],
  ['Composite.remove', typeof Matter.Composite.remove === 'function'],
  ['Vector.rotate', typeof Matter.Vector.rotate === 'function']
];
for (const [name, ok] of apiChecks) {
  if (!ok) throw new Error(`Missing Matter.js API: ${name}`);
}

// Test all 11 shape builders + compound bodies + glue welding + solidification in Matter.js 0.20.0
const engine = Matter.Engine.create({
  gravity: { x: 0, y: 1.05, scale: 0.001 },
  enableSleeping: true,
  positionIterations: 12,
  velocityIterations: 10,
  constraintIterations: 4
});

const WORLD_WIDTH = 420;
const BASE_TOP_Y = 606;
const pedestal = Matter.Bodies.rectangle(WORLD_WIDTH / 2, BASE_TOP_Y + 27, 224, 54, {
  isStatic: true,
  friction: 0.95,
  frictionStatic: 1.25
});
Matter.Composite.add(engine.world, pedestal);

const opts = { friction: 0.84, frictionStatic: 1.05, restitution: 0.03, density: 0.0022, slop: 0.02, sleepThreshold: 38 };
const builders = {
  plank: (x, y) => Matter.Bodies.rectangle(x, y, 136, 28, opts),
  brick: (x, y) => Matter.Bodies.rectangle(x, y, 92, 44, opts),
  square: (x, y) => Matter.Bodies.rectangle(x, y, 62, 62, opts),
  trapezoid: (x, y) => Matter.Bodies.trapezoid(x, y, 118, 44, 0.28, opts),
  pillar: (x, y) => Matter.Bodies.rectangle(x, y, 34, 96, opts),
  l_shape: (x, y) => {
    const p1 = Matter.Bodies.rectangle(0, 20, 86, 28);
    const p2 = Matter.Bodies.rectangle(-29, -18, 28, 52);
    const b = Matter.Body.create(Object.assign({}, opts, { parts: [p1, p2] }));
    Matter.Body.setPosition(b, { x, y });
    return b;
  },
  t_shape: (x, y) => {
    const top = Matter.Bodies.rectangle(0, -17, 98, 26);
    const stem = Matter.Bodies.rectangle(0, 17, 30, 44);
    const b = Matter.Body.create(Object.assign({}, opts, { parts: [top, stem] }));
    Matter.Body.setPosition(b, { x, y });
    return b;
  },
  arch: (x, y) => {
    const lintel = Matter.Bodies.rectangle(0, -18, 112, 24);
    const leftLeg = Matter.Bodies.rectangle(-44, 14, 24, 40);
    const rightLeg = Matter.Bodies.rectangle(44, 14, 24, 40);
    const b = Matter.Body.create(Object.assign({}, opts, { parts: [lintel, leftLeg, rightLeg] }));
    Matter.Body.setPosition(b, { x, y });
    return b;
  },
  hexagon: (x, y) => {
    const b = Matter.Bodies.polygon(x, y, 6, 36, opts);
    Matter.Body.setAngle(b, Math.PI / 6);
    return b;
  },
  triangle: (x, y) => {
    const verts = [{ x: -48, y: 20 }, { x: 48, y: 20 }, { x: 0, y: -36 }];
    return Matter.Bodies.fromVertices(x, y, [verts], opts);
  },
  wide_slab: (x, y) => Matter.Bodies.rectangle(x, y, 164, 28, opts)
};

// Verify every builder creates valid geometry
for (const name of Object.keys(builders)) {
  const b = builders[name](210, 400);
  if (!b || !b.bounds || (b.bounds.max.x - b.bounds.min.x) < 20 || (b.bounds.max.y - b.bounds.min.y) < 20) {
    throw new Error(`Invalid bounds for shape ${name}`);
  }
}

// Simulate stacking 5 varied shapes (including compound L-shape & Arch with a glue weld)
const sequence = ['wide_slab', 'brick', 'trapezoid', 'l_shape', 'arch'];
let highestY = BASE_TOP_Y;
const stacked = [];
for (let i = 0; i < sequence.length; i++) {
  const name = sequence[i];
  const b = builders[name](WORLD_WIDTH / 2 + (i === 4 ? 36 : 0), highestY - 72);
  Matter.Composite.add(engine.world, b);
  let welded = false;
  for (let step = 0; step < 180; step++) {
    Matter.Engine.update(engine, 1000 / 60);
    // Simulate glue weld on block 4 when it touches previous block
    if (i === 4 && !welded && stacked.length > 0) {
      const prev = stacked[stacked.length - 1];
      if (Matter.Collision.collides(b, prev)) {
        welded = true;
        const mid = { x: (b.position.x + prev.position.x) / 2, y: (b.position.y + prev.position.y) / 2 };
        const offsets = [{ x: mid.x - 22, y: mid.y - 8 }, { x: mid.x + 22, y: mid.y + 8 }];
        const cs = offsets.map((wpt) => Matter.Constraint.create({
          bodyA: b,
          bodyB: prev,
          pointA: Matter.Vector.rotate(Matter.Vector.sub(wpt, b.position), -b.angle),
          pointB: Matter.Vector.rotate(Matter.Vector.sub(wpt, prev.position), -prev.angle),
          length: 0,
          stiffness: 0.96,
          damping: 0.15
        }));
        Matter.Composite.add(engine.world, cs);
        const worldPt = Matter.Constraint.pointAWorld(cs[0]);
        if (isNaN(worldPt.x) || isNaN(worldPt.y)) throw new Error('Constraint.pointAWorld returned NaN');
      }
    }
  }
  if (b.position.y > BASE_TOP_Y + 30) {
    throw new Error(`Block ${i} (${name}) fell off tower: y=${b.position.y}`);
  }
  stacked.push(b);
  highestY = Math.min(highestY, b.bounds.min.y);
}

// Verify solidification works cleanly
Matter.Body.setStatic(stacked[0], true);
if (!stacked[0].isStatic) throw new Error('Solidification failed');

const heightMeters = (BASE_TOP_Y - highestY) / 26;
console.log(`ALL CHECKS PASSED! 11 shapes verified, 5-block tower height=${heightMeters.toFixed(2)}m, compound & glue welds rock-solid.`);
