// Matter.js physics wrapper with glue welding, foundation solidification, buoyancy, wind, and undo snapshots

import { createMatterBodyFromSpec, MATERIALS } from './blocks.js?v=673960c0483a';

export const WORLD_WIDTH = 420;
export const GROUND_Y = 660;
export const BASE_TOP_Y = 606;
export const BASE_WIDTH = 224;
export const PIXELS_PER_METER = 26;

export class TowerPhysics {
  constructor(callbacks = {}) {
    this.Matter = window.Matter;
    this.callbacks = callbacks;

    this.engine = this.Matter.Engine.create({
      gravity: { x: 0, y: 1.05, scale: 0.001 },
      enableSleeping: true,
      positionIterations: 12,
      velocityIterations: 10,
      constraintIterations: 4
    });

    this.world = this.engine.world;
    this.blocks = [];
    this.welds = []; // { idA, idB, constraints: [...] }
    this.windForce = 0;

    this.createBasePlatform();
    this.setupEvents();
  }

  createBasePlatform() {
    const { Bodies, Composite } = this.Matter;
    // Main pedestal platform
    this.pedestal = Bodies.rectangle(
      WORLD_WIDTH / 2,
      BASE_TOP_Y + 27,
      BASE_WIDTH,
      54,
      {
        isStatic: true,
        friction: 0.95,
        frictionStatic: 1.25,
        restitution: 0.02,
        label: 'pedestal'
      }
    );
    this.pedestal.blockMeta = { id: 'pedestal', isBase: true };

    Composite.add(this.world, [this.pedestal]);
  }

  setupEvents() {
    const { Events } = this.Matter;

    Events.on(this.engine, 'beforeUpdate', () => {
      const gravity = this.engine.gravity;
      for (const body of this.blocks) {
        if (body.isStatic || body.isSleeping) continue;
        const meta = body.blockMeta;
        if (!meta) continue;
        const mat = MATERIALS[meta.materialId];

        // Buoyancy for lightweight balloon blocks
        if (mat && mat.buoyancy) {
          this.Matter.Body.applyForce(body, body.position, {
            x: 0,
            y: -body.mass * gravity.y * gravity.scale * mat.buoyancy
          });
        }

        // Gentle high-altitude breeze (stone resists wind strongly)
        if (Math.abs(this.windForce) > 0.00001 && !meta.isSettled) {
          const windScale =
            meta.materialId === 'stone'
              ? 0.12
              : meta.materialId === 'balloon'
                ? 1.75
                : 0.75;
          this.Matter.Body.applyForce(body, body.position, {
            x: this.windForce * body.mass * windScale,
            y: 0
          });
        }
      }
    });

    Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const bodyA = pair.bodyA.parent || pair.bodyA;
        const bodyB = pair.bodyB.parent || pair.bodyB;
        if (!bodyA.blockMeta || !bodyB.blockMeta) continue;

        const relSpeed = Math.hypot(
          bodyA.velocity.x - bodyB.velocity.x,
          bodyA.velocity.y - bodyB.velocity.y
        );

        // Trigger impact callback for sound & dust particles
        if (relSpeed > 1.1 && this.callbacks.onImpact) {
          const contact = pair.collision.supports[0] || {
            x: (bodyA.position.x + bodyB.position.x) / 2,
            y: (bodyA.position.y + bodyB.position.y) / 2
          };
          const mainBody = bodyA.blockMeta.isBase ? bodyB : bodyA;
          this.callbacks.onImpact(mainBody, contact, Math.min(1, relSpeed / 9));
        }

        // Handle glue welding on first touch!
        this.tryGlueWeld(bodyA, bodyB, pair.collision.supports[0]);
      }
    });
  }

  tryGlueWeld(bodyA, bodyB, contactPoint) {
    const glueBody =
      bodyA.blockMeta?.isGlued && !bodyA.blockMeta.isWelded
        ? bodyA
        : bodyB.blockMeta?.isGlued && !bodyB.blockMeta.isWelded
          ? bodyB
          : null;
    if (!glueBody) return;

    const targetBody = glueBody === bodyA ? bodyB : bodyA;
    // Only weld to pedestal or an already settled/static block
    if (!targetBody.blockMeta.isBase && !targetBody.blockMeta.isSettled && !targetBody.isStatic) {
      return;
    }

    glueBody.blockMeta.isWelded = true;
    // Damp velocity immediately for crisp honey-stick feel
    this.Matter.Body.setVelocity(glueBody, {
      x: glueBody.velocity.x * 0.12,
      y: glueBody.velocity.y * 0.12
    });
    this.Matter.Body.setAngularVelocity(glueBody, glueBody.angularVelocity * 0.1);

    this.createRigidWeld(glueBody, targetBody);

    if (this.callbacks.onGlueWeld) {
      this.callbacks.onGlueWeld(glueBody, targetBody, contactPoint || glueBody.position);
    }
  }

  createRigidWeld(bodyA, bodyB) {
    const { Constraint, Composite, Vector } = this.Matter;
    // Two offset weld points lock both relative position and relative angle
    const mid = {
      x: (bodyA.position.x + bodyB.position.x) / 2,
      y: (bodyA.position.y + bodyB.position.y) / 2
    };
    const offsets = [
      { x: mid.x - 22, y: mid.y - 8 },
      { x: mid.x + 22, y: mid.y + 8 }
    ];

    const constraints = offsets.map((worldPt) => {
      const pointA = Vector.rotate(Vector.sub(worldPt, bodyA.position), -bodyA.angle);
      const pointB = Vector.rotate(Vector.sub(worldPt, bodyB.position), -bodyB.angle);
      return Constraint.create({
        bodyA,
        bodyB,
        pointA,
        pointB,
        length: 0,
        stiffness: 0.96,
        damping: 0.15,
        render: { visible: false }
      });
    });

    Composite.add(this.world, constraints);
    this.welds.push({
      idA: bodyA.blockMeta.id,
      idB: bodyB.blockMeta.id,
      constraints
    });
  }

  spawnFallingBlock(spec, x, y) {
    const body = createMatterBodyFromSpec(this.Matter, spec, x, y);
    this.blocks.push(body);
    this.Matter.Composite.add(this.world, body);
    return body;
  }

  step(dtMs) {
    this.Matter.Engine.update(this.engine, dtMs);
  }

  removeBlock(body) {
    const { Composite } = this.Matter;
    const id = body.blockMeta?.id;
    // Remove any constraints attached to this block
    this.welds = this.welds.filter((w) => {
      if (w.idA === id || w.idB === id) {
        Composite.remove(this.world, w.constraints);
        return false;
      }
      return true;
    });
    Composite.remove(this.world, body);
    this.blocks = this.blocks.filter((b) => b !== body);
  }

  // Wake all non-static blocks (e.g. after undo or removal)
  wakeAll() {
    for (const b of this.blocks) {
      if (!b.isStatic) {
        this.Matter.Sleeping.set(b, false);
      }
    }
  }

  // Solidify settled blocks below cutoffY into rock-solid golden foundation!
  solidifyBelow(cutoffY) {
    let count = 0;
    for (const b of this.blocks) {
      if (b.isStatic || !b.blockMeta?.isSettled) continue;
      if (b.bounds.min.y >= cutoffY) {
        this.Matter.Body.setStatic(b, true);
        b.blockMeta.isSolidified = true;
        count++;
      }
    }
    return count;
  }

  getTowerMetrics() {
    let highestY = BASE_TOP_Y;
    let settledCount = 0;
    let minX = WORLD_WIDTH / 2;
    let maxX = WORLD_WIDTH / 2;
    let totalMass = 0;
    let weightedX = 0;

    for (const b of this.blocks) {
      if (!b.blockMeta?.isSettled) continue;
      settledCount++;
      if (b.bounds.min.y < highestY) highestY = b.bounds.min.y;
      if (b.bounds.min.x < minX) minX = b.bounds.min.x;
      if (b.bounds.max.x > maxX) maxX = b.bounds.max.x;
      if (!b.isStatic) {
        totalMass += b.mass;
        weightedX += b.position.x * b.mass;
      }
    }

    const heightPx = Math.max(0, BASE_TOP_Y - highestY);
    const heightMeters = heightPx / PIXELS_PER_METER;

    // Measure breadth across horizontal slices in upper half of tower to reward grand, wide structures
    const spanPx = settledCount > 0 ? Math.max(0, maxX - minX) : 0;
    const comOffset = totalMass > 0 ? weightedX / totalMass - WORLD_WIDTH / 2 : 0;
    const stabilityRatio = Math.min(1, Math.abs(comOffset) / (BASE_WIDTH * 0.48));

    return {
      highestY,
      heightPx,
      heightMeters,
      settledCount,
      spanPx,
      minX,
      maxX,
      comOffset,
      stabilityRatio
    };
  }

  // Compute max movement across all dynamic blocks
  getMaxMotion(activeBody = null) {
    let maxSpeed = 0;
    let maxAng = 0;
    for (const b of this.blocks) {
      if (b.isStatic) continue;
      const spd = Math.hypot(b.velocity.x, b.velocity.y);
      const ang = Math.abs(b.angularVelocity);
      if (b === activeBody || b.blockMeta?.isSettled) {
        if (spd > maxSpeed) maxSpeed = spd;
        if (ang > maxAng) maxAng = ang;
      }
    }
    return { maxSpeed, maxAng };
  }

  serialize() {
    return {
      blocks: this.blocks
        .filter((b) => b.blockMeta?.isSettled)
        .map((b) => ({
          id: b.blockMeta.id,
          shapeId: b.blockMeta.shapeId,
          materialId: b.blockMeta.materialId,
          paletteIndex: b.blockMeta.paletteIndex,
          isGlued: b.blockMeta.isGlued,
          isWelded: b.blockMeta.isWelded,
          isSolidified: b.blockMeta.isSolidified,
          landmarkType: b.blockMeta.landmarkType,
          x: b.position.x,
          y: b.position.y,
          angle: b.angle,
          isStatic: b.isStatic
        })),
      welds: this.welds.map((w) => ({ idA: w.idA, idB: w.idB }))
    };
  }

  restore(snapshot) {
    const { Composite, Body } = this.Matter;
    // Clear current blocks & welds
    for (const w of this.welds) {
      Composite.remove(this.world, w.constraints);
    }
    for (const b of this.blocks) {
      Composite.remove(this.world, b);
    }
    this.blocks = [];
    this.welds = [];

    const byId = new Map();
    byId.set('pedestal', this.pedestal);

    for (const item of snapshot.blocks) {
      const body = createMatterBodyFromSpec(
        this.Matter,
        {
          shapeId: item.shapeId,
          materialId: item.materialId,
          paletteIndex: item.paletteIndex,
          angle: item.angle,
          isGlued: item.isGlued
        },
        item.x,
        item.y,
        {
          id: item.id,
          isWelded: item.isWelded,
          isSolidified: item.isSolidified,
          isSettled: true,
          landmarkType: item.landmarkType
        }
      );
      if (item.isStatic || item.isSolidified) {
        Body.setStatic(body, true);
      }
      this.blocks.push(body);
      Composite.add(this.world, body);
      byId.set(item.id, body);
    }

    for (const w of snapshot.welds) {
      const a = byId.get(w.idA);
      const b = byId.get(w.idB);
      if (a && b) {
        this.createRigidWeld(a, b);
      }
    }
  }

  reset() {
    this.restore({ blocks: [], welds: [] });
    this.windForce = 0;
  }
}
