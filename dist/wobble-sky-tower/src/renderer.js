// Rich 2D Canvas renderer: height-driven dynamic sky, living kawaii blocks, crane, sky balloons, particles & postcard capture

import { drawTitleScene, drawPeaks } from './island.js?v=1a82ce45f4e1';
import { MATERIALS, createMatterBodyFromSpec } from './blocks.js?v=673960c0483a';
import { WORLD_WIDTH, GROUND_Y, BASE_TOP_Y, BASE_WIDTH, PIXELS_PER_METER } from './physics.js?v=6d45bcd27242';

// Sky color stops by altitude (in meters)
const SKY_BIOMES = [
  { alt: 0, top: [122, 198, 255], mid: [195, 234, 255], bot: [255, 245, 224] },    // Sunny Meadow
  { alt: 16, top: [255, 138, 128], mid: [255, 193, 140], bot: [255, 236, 186] },   // Golden Sunset
  { alt: 34, top: [104, 132, 232], mid: [179, 174, 244], bot: [255, 214, 232] },   // Dreamy Cloud Sea
  { alt: 58, top: [28, 44, 102], mid: [54, 98, 162], bot: [108, 198, 194] },       // Stratosphere Aurora
  { alt: 90, top: [12, 16, 42], mid: [26, 36, 84], bot: [62, 54, 118] }            // Deep Cosmos
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpColor(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))}, ${Math.round(lerp(c1[1], c2[1], t))}, ${Math.round(lerp(c1[2], c2[2], t))})`;
}

function sampleSky(altMeters) {
  const clamped = Math.max(0, altMeters);
  for (let i = 0; i < SKY_BIOMES.length - 1; i++) {
    const a = SKY_BIOMES[i];
    const b = SKY_BIOMES[i + 1];
    if (clamped <= b.alt) {
      const t = (clamped - a.alt) / (b.alt - a.alt);
      return {
        top: lerpColor(a.top, b.top, t),
        mid: lerpColor(a.mid, b.mid, t),
        bot: lerpColor(a.bot, b.bot, t)
      };
    }
  }
  const last = SKY_BIOMES[SKY_BIOMES.length - 1];
  return {
    top: `rgb(${last.top.join(',')})`,
    mid: `rgb(${last.mid.join(',')})`,
    bot: `rgb(${last.bot.join(',')})`
  };
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.viewW = WORLD_WIDTH;
    this.viewH = 680;
    this.dpr = 1;

    // Decorative background elements
    this.clouds = Array.from({ length: 18 }, (_, i) => ({
      x: (i * 97) % (WORLD_WIDTH + 160) - 80,
      y: BASE_TOP_Y - 120 - i * 165 - Math.random() * 60,
      scale: 0.65 + (i % 4) * 0.22,
      speed: (i % 2 === 0 ? 1 : -1) * (5 + (i % 5) * 2.5),
      alpha: 0.55 + (i % 3) * 0.14
    }));

    this.stars = Array.from({ length: 65 }, (_, i) => ({
      x: (i * 73.1 + 19) % WORLD_WIDTH,
      y: (i * 41.7) % 1000,
      r: 0.9 + (i % 3) * 0.75,
      twinkle: i * 1.13
    }));
  }

  resize(cssWidth, cssHeight) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(cssWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * this.dpr));
    // Keep logical width locked to WORLD_WIDTH so gameplay geometry is identical across devices
    this.scale = cssWidth / WORLD_WIDTH;
    this.viewW = WORLD_WIDTH;
    this.viewH = cssHeight / this.scale;
  }

  render(state, timeSec) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr * this.scale, this.dpr * this.scale);

    if (state.phase === 'TITLE') {
      drawTitleScene(ctx,this.viewW,this.viewH,timeSec);
      ctx.restore();
      return;
    }

    // Camera calculations (with panoramic zoom-out option!)
    const camAltMeters = Math.max(0, (BASE_TOP_Y - (state.cameraY + this.viewH * 0.55)) / PIXELS_PER_METER);
    this.drawSky(ctx, state.metrics.heightMeters, timeSec, state.windForce);
    if (camAltMeters < 28) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.65,(28-camAltMeters)/10);
      drawPeaks(ctx,this.viewW,this.viewH);
      ctx.restore();
    }

    // World transform (supports overview zoom)
    const zoom = state.cameraZoom;
    ctx.save();
    // Apply screen shake
    const shakeX = state.shake > 0.1 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0.1 ? (Math.random() - 0.5) * state.shake : 0;

    ctx.translate(WORLD_WIDTH / 2 + shakeX, this.viewH / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-WORLD_WIDTH / 2, -(state.cameraY + this.viewH / 2));

    // Parallax clouds & altitude markers
    this.drawCloudsAndAtmosphere(ctx, state.cameraY, this.viewH / zoom, timeSec);
    if (!state.isDemo) this.drawAltitudeRuler(ctx, state.cameraY, this.viewH / zoom, state.nextCheckpointMeters, state.bestHeightMeters);

    // Ground meadow & pedestal
    this.drawGroundAndPedestal(ctx, state.metrics);

    // Floating sky balloons (bonus targets!)
    for (const balloon of state.skyBalloons) {
      this.drawSkyBalloon(ctx, balloon, timeSec);
    }

    // All placed/falling physics blocks
    for (const body of state.physics.blocks) {
      this.drawPhysicsBlock(ctx, body, timeSec, state.fallingBody === body);
    }

    // Glue weld sparkles
    this.drawWeldVisuals(ctx, state.physics.welds, state.physics.blocks);

    // Aiming crane & preview block
    if (state.phase === 'AIMING' && state.currentSpec && !state.overviewMode) {
      this.drawAimingCrane(ctx, state, timeSec);
    }

    // Particles
    this.drawParticles(ctx, state.particles);

    // Floating score texts
    this.drawFloatingTexts(ctx, state.floatingTexts);

    ctx.restore();

    // Subtle vignette in overview mode
    if (state.overviewMode) {
      ctx.fillStyle = 'rgba(30, 42, 68, 0.12)';
      ctx.fillRect(0, 0, this.viewW, 40);
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.textAlign = 'center';
      ctx.fillText('🔍 全景预览模式 · 点击右上角放大镜返回建造', WORLD_WIDTH / 2, this.viewH - 16);
    }

    ctx.restore();
  }

  drawSky(ctx, altMeters, timeSec, windForce) {
    const sky = sampleSky(altMeters);
    const grad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(0.55, sky.mid);
    grad.addColorStop(1, sky.bot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Soft glowing sun / moon
    const celestialY = Math.max(70, 120 - altMeters * 0.6);
    if (altMeters < 48) {
      const sunAlpha = Math.max(0, 1 - Math.max(0, altMeters - 30) / 18);
      ctx.save();
      ctx.globalAlpha = sunAlpha;
      const sunGlow = ctx.createRadialGradient(340, celestialY, 10, 340, celestialY, 90);
      sunGlow.addColorStop(0, 'rgba(255, 248, 212, 0.92)');
      sunGlow.addColorStop(0.45, 'rgba(255, 224, 158, 0.35)');
      sunGlow.addColorStop(1, 'rgba(255, 224, 158, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(340, celestialY, 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Stars fade in above 38m
    if (altMeters > 34) {
      const starAlpha = Math.min(1, (altMeters - 34) / 26);
      ctx.save();
      for (const s of this.stars) {
        const tw = 0.45 + 0.55 * Math.sin(timeSec * 2.4 + s.twinkle);
        ctx.globalAlpha = starAlpha * tw;
        ctx.fillStyle = '#fff9e6';
        ctx.beginPath();
        ctx.arc(s.x, (s.y % this.viewH), s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Aurora ribbons between 45m and 95m
    if (altMeters > 42) {
      const aurAlpha = Math.min(0.32, (altMeters - 42) / 60);
      ctx.save();
      ctx.globalAlpha = aurAlpha;
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        const baseY = 120 + r * 85;
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= this.viewW; x += 28) {
          const wave = Math.sin(x * 0.018 + timeSec * (0.7 + r * 0.3) + r) * 26;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineWidth = 34;
        ctx.strokeStyle = r === 0 ? '#5ef2c8' : '#a88bff';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle wind streaks when wind is active
    if (Math.abs(windForce) > 0.00001) {
      const dir = Math.sign(windForce);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const y = 130 + i * 78;
        const speed = 150 + (i % 3) * 40;
        const offset = ((timeSec * speed * dir + i * 91) % (this.viewW + 120) + (this.viewW + 120)) % (this.viewW + 120) - 60;
        ctx.beginPath();
        ctx.moveTo(offset, y);
        ctx.lineTo(offset + dir * 48, y + Math.sin(timeSec * 3 + i) * 3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawCloudsAndAtmosphere(ctx, camY, visibleH, timeSec) {
    for (const c of this.clouds) {
      if (c.y < camY - 180 || c.y > camY + visibleH + 160) continue;
      const cx = ((c.x + timeSec * c.speed) % (WORLD_WIDTH + 200) + (WORLD_WIDTH + 200)) % (WORLD_WIDTH + 200) - 100;
      ctx.save();
      ctx.translate(cx, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.arc(24, -8, 22, 0, Math.PI * 2);
      ctx.arc(46, 0, 20, 0, Math.PI * 2);
      ctx.arc(-22, 4, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawAltitudeRuler(ctx, camY, visibleH, nextCheckpointMeters, bestHeightMeters) {
    const startMeter = Math.max(5, Math.floor((BASE_TOP_Y - (camY + visibleH)) / PIXELS_PER_METER / 5) * 5);
    const endMeter = Math.ceil((BASE_TOP_Y - camY) / PIXELS_PER_METER / 5) * 5 + 5;

    ctx.save();
    for (let m = startMeter; m <= endMeter; m += 5) {
      if (m <= 0) continue;
      const y = BASE_TOP_Y - m * PIXELS_PER_METER;
      const isCheckpoint = m === nextCheckpointMeters;

      ctx.strokeStyle = isCheckpoint
        ? 'rgba(255, 184, 56, 0.72)'
        : 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = isCheckpoint ? 2 : 1;
      ctx.setLineDash(isCheckpoint ? [8, 6] : [4, 8]);
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(WORLD_WIDTH - 14, y);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.font = isCheckpoint ? '800 11px system-ui, sans-serif' : '700 10px system-ui, sans-serif';
      ctx.fillStyle = isCheckpoint ? '#9e5d00' : 'rgba(55, 72, 102, 0.55)';
      ctx.textAlign = 'left';
      if (isCheckpoint) {
        ctx.fillStyle = 'rgba(255, 241, 198, 0.92)';
        this.roundRect(ctx, 14, y - 19, 134, 17, 8);
        ctx.fill();
        ctx.fillStyle = '#995700';
        ctx.fillText(`✨ ${m}m 镀金固化线`, 21, y - 7);
      } else {
        ctx.fillText(`${m}m`, 16, y - 4);
      }
    }

    // Personal best height ribbon
    if (bestHeightMeters >= 3) {
      const bestY = BASE_TOP_Y - bestHeightMeters * PIXELS_PER_METER;
      if (bestY >= camY - 60 && bestY <= camY + visibleH + 60) {
        ctx.strokeStyle = 'rgba(255, 107, 74, 0.7)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(14, bestY);
        ctx.lineTo(WORLD_WIDTH - 14, bestY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(255, 107, 74, 0.9)';
        this.roundRect(ctx, WORLD_WIDTH - 118, bestY - 18, 104, 16, 8);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`🏆 纪录 ${bestHeightMeters.toFixed(1)}m`, WORLD_WIDTH - 22, bestY - 6);
      }
    }
    ctx.restore();
  }

  drawGroundAndPedestal(ctx, metrics) {
    // Distant rolling hills
    ctx.save();
    ctx.fillStyle = '#b4e3a8';
    ctx.beginPath();
    ctx.moveTo(-40, GROUND_Y + 40);
    ctx.quadraticCurveTo(85, GROUND_Y - 46, 220, GROUND_Y - 6);
    ctx.quadraticCurveTo(340, GROUND_Y - 52, WORLD_WIDTH + 60, GROUND_Y + 20);
    ctx.lineTo(WORLD_WIDTH + 60, GROUND_Y + 300);
    ctx.lineTo(-40, GROUND_Y + 300);
    ctx.closePath();
    ctx.fill();

    // Foreground meadow
    const grassGrad = ctx.createLinearGradient(0, GROUND_Y - 12, 0, GROUND_Y + 180);
    grassGrad.addColorStop(0, '#8dd47e');
    grassGrad.addColorStop(0.25, '#6ec065');
    grassGrad.addColorStop(1, '#4c9c53');
    ctx.fillStyle = grassGrad;
    ctx.beginPath();
    ctx.moveTo(-40, GROUND_Y);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2, GROUND_Y - 16, WORLD_WIDTH + 40, GROUND_Y);
    ctx.lineTo(WORLD_WIDTH + 40, GROUND_Y + 320);
    ctx.lineTo(-40, GROUND_Y + 320);
    ctx.closePath();
    ctx.fill();

    // Cute tiny bushes & daisies on meadow
    const bushes = [38, 74, 348, 382];
    ctx.fillStyle = '#5eb65b';
    for (const bx of bushes) {
      ctx.beginPath();
      ctx.arc(bx, GROUND_Y + 2, 14, Math.PI, 0);
      ctx.arc(bx + 12, GROUND_Y + 4, 10, Math.PI, 0);
      ctx.fill();
    }

    // Main Pedestal
    const px = WORLD_WIDTH / 2 - BASE_WIDTH / 2;
    const py = BASE_TOP_Y;
    const ph = 54;

    // Pedestal shadow
    ctx.fillStyle = 'rgba(38, 72, 42, 0.25)';
    this.roundRect(ctx, px - 6, py + ph - 6, BASE_WIDTH + 12, 16, 8);
    ctx.fill();

    // Stone pedestal body
    const pedGrad = ctx.createLinearGradient(px, py, px, py + ph);
    pedGrad.addColorStop(0, '#fff7ea');
    pedGrad.addColorStop(0.32, '#f0e2cc');
    pedGrad.addColorStop(1, '#d8c3a5');
    ctx.fillStyle = pedGrad;
    ctx.strokeStyle = '#9c8364';
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, px, py, BASE_WIDTH, ph, 12);
    ctx.fill();
    ctx.stroke();

    // Top rim highlight
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.7;
    this.roundRect(ctx, px + 6, py + 4, BASE_WIDTH - 12, 6, 3);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Center-of-mass balance bar right on the pedestal!
    const barW = 110;
    const barX = WORLD_WIDTH / 2 - barW / 2;
    const barY = py + 24;
    ctx.fillStyle = 'rgba(130, 106, 78, 0.22)';
    this.roundRect(ctx, barX, barY, barW, 10, 5);
    ctx.fill();

    // Center safe tick
    ctx.fillStyle = 'rgba(52, 198, 158, 0.55)';
    this.roundRect(ctx, WORLD_WIDTH / 2 - 18, barY + 1, 36, 8, 4);
    ctx.fill();

    // Moving COM indicator dot
    const comNorm = Math.max(-1, Math.min(1, (metrics?.comOffset || 0) / (BASE_WIDTH * 0.45)));
    const dotX = WORLD_WIDTH / 2 + comNorm * (barW / 2 - 6);
    const danger = Math.abs(comNorm) > 0.58;
    ctx.fillStyle = danger ? '#ff5740' : '#2bbf91';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dotX, barY + 5, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 9.5px system-ui, sans-serif';
    ctx.fillStyle = '#7e6950';
    ctx.textAlign = 'center';
    ctx.fillText(danger ? '⚠️ 重心偏移' : '重心平衡', WORLD_WIDTH / 2, barY + 23);

    ctx.restore();
  }

  drawSkyBalloon(ctx, b, timeSec) {
    const bobY = b.y + Math.sin(timeSec * 2.5 + b.phase) * 7;
    const bobX = b.x + Math.cos(timeSec * 1.4 + b.phase) * 4;
    ctx.save();
    ctx.translate(bobX, bobY);

    // String
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, b.radius);
    ctx.quadraticCurveTo(5, b.radius + 14, -2, b.radius + 26);
    ctx.stroke();

    // Balloon body
    const grad = ctx.createRadialGradient(-6, -7, 3, 0, 0, b.radius + 4);
    grad.addColorStop(0, '#fff7e0');
    grad.addColorStop(0.35, b.color);
    grad.addColorStop(1, b.stroke);
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Label
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.rewardProp ? '🎁' : `+${b.bonus}`, 0, 1);

    ctx.restore();
  }

  drawAimingCrane(ctx, state, timeSec) {
    const { aimX, craneY, currentSpec, metrics } = state;
    const bob = Math.sin(timeSec * 3.2) * 2.5;
    const blockY = craneY + bob;

    // Vertical drop guide line
    ctx.save();
    ctx.strokeStyle = currentSpec.isGlued
      ? 'rgba(255, 179, 32, 0.72)'
      : 'rgba(255, 255, 255, 0.62)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.lineDashOffset = -timeSec * 32;
    ctx.moveTo(aimX, blockY + 14);
    ctx.lineTo(aimX, Math.min(BASE_TOP_Y, (metrics?.highestY || BASE_TOP_Y) + 40));
    ctx.stroke();
    ctx.setLineDash([]);

    // Crane string from cloud
    const cloudY = craneY - (Math.abs(Math.sin(currentSpec.angle)) > 0.55 ? 91 : 68);
    ctx.strokeStyle = '#8b9ab5';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(aimX, cloudY + 14);
    ctx.lineTo(aimX, blockY - 8);
    ctx.stroke();

    // Cute fluffy cloud carrier
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#d3e2f4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(aimX-16, cloudY+17);
    ctx.arc(aimX-16, cloudY+4, 13, Math.PI/2, Math.PI*1.52);
    ctx.arc(aimX,cloudY,17,Math.PI*1.16,Math.PI*1.84);
    ctx.arc(aimX+16, cloudY+4, 13, Math.PI*1.48, Math.PI/2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny smile on cloud
    ctx.fillStyle = '#53627a';
    ctx.beginPath();
    ctx.arc(aimX - 5, cloudY + 1, 1.8, 0, Math.PI * 2);
    ctx.arc(aimX + 5, cloudY + 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#53627a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(aimX, cloudY + 4, 3, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Preview ghost of the block at aim position
    // Keep the face and its blink timing stable while the player aims.
    if (currentSpec !== this.previewSpec) {
      this.previewSpec = currentSpec;
      this.previewBody = createMatterBodyFromSpec(window.Matter, currentSpec, aimX, blockY);
      this.previewBody.blockMeta.isPreview = true;
    }
    const previewBody = this.previewBody;
    window.Matter.Body.setPosition(previewBody, { x: aimX, y: blockY });
    window.Matter.Body.setAngle(previewBody, currentSpec.angle || 0);
    previewBody.blockMeta.isGlued = currentSpec.isGlued;
    this.drawPhysicsBlock(ctx, previewBody, timeSec, false, true);

    ctx.restore();
  }

  drawPhysicsBlock(ctx, body, timeSec, isFalling = false, isPreview = false) {
    const meta = body.blockMeta;
    if (!meta || meta.isBase) return;
    const mat = MATERIALS[meta.materialId] || MATERIALS.wood;
    const pal = mat.palettes[meta.paletteIndex % mat.palettes.length];

    const parts = body.parts.length > 1 ? body.parts.slice(1) : [body];

    ctx.save();

    // Soft drop shadow
    ctx.save();
    ctx.translate(0, 4);
    ctx.fillStyle = 'rgba(34, 46, 74, 0.14)';
    for (const part of parts) {
      this.traceVertices(ctx, part.vertices);
      ctx.fill();
    }
    ctx.restore();

    // Main filled parts
    for (const part of parts) {
      this.traceVertices(ctx, part.vertices);
      ctx.fillStyle = pal.fill;
      ctx.fill();

      // Subtle inner texture per material
      ctx.save();
      ctx.clip();

      // Top highlight strip in world space
      const b = part.bounds;
      const hiGrad = ctx.createLinearGradient(0, b.min.y, 0, b.max.y);
      hiGrad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
      hiGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
      hiGrad.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
      ctx.fillStyle = hiGrad;
      ctx.fillRect(b.min.x, b.min.y, b.max.x - b.min.x, b.max.y - b.min.y);

      if (meta.materialId === 'wood') {
        ctx.strokeStyle = pal.grain;
        ctx.lineWidth = 2;
        for (let gy = b.min.y + 8; gy < b.max.y; gy += 11) {
          ctx.beginPath();
          ctx.moveTo(b.min.x, gy);
          ctx.lineTo(b.max.x, gy + 3);
          ctx.stroke();
        }
      } else if (meta.materialId === 'ice') {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(b.min.x - 10, b.max.y);
        ctx.lineTo(b.min.x + 28, b.min.y - 10);
        ctx.moveTo(b.min.x + 22, b.max.y);
        ctx.lineTo(b.min.x + 60, b.min.y - 10);
        ctx.stroke();
      } else if (meta.materialId === 'stone') {
        ctx.fillStyle = pal.grain;
        for (let sx = b.min.x + 9; sx < b.max.x - 5; sx += 18) {
          for (let sy = b.min.y + 9; sy < b.max.y - 5; sy += 16) {
            ctx.beginPath();
            ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (meta.materialId === 'gold') {
        const shimmerX = b.min.x + (((timeSec * 70) % 160) - 40);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.moveTo(shimmerX, b.min.y);
        ctx.lineTo(shimmerX + 18, b.min.y);
        ctx.lineTo(shimmerX + 4, b.max.y);
        ctx.lineTo(shimmerX - 14, b.max.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Crisp border
      this.traceVertices(ctx, part.vertices);
      ctx.lineWidth = meta.isSolidified ? 3.2 : 2.3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = meta.isSolidified
        ? '#e5a422'
        : meta.isGlued
          ? '#f59e0b'
          : pal.stroke;
      ctx.stroke();
    }

    // Honey glue glowing aura if glued
    if (meta.isGlued) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 204, 48, 0.85)';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 4]);
      for (const part of parts) {
        this.traceVertices(ctx, part.vertices);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Solidified golden corner sheen badge
    if (meta.isSolidified) {
      ctx.save();
      ctx.translate(body.position.x, body.position.y);
      ctx.rotate(body.angle);
      ctx.fillStyle = 'rgba(255, 215, 92, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw adorable living face on the block!
    this.drawBlockFace(ctx, body, meta, timeSec, isFalling, isPreview);

    // Cute ornament for gold landmark blocks
    if (meta.materialId === 'gold' && meta.isSettled && !isPreview) {
      this.drawLandmarkIcon(ctx, body);
    }

    ctx.restore();
  }

  drawBlockFace(ctx, body, meta, timeSec, isFalling, isPreview) {
    // Pick visual center: for compound shapes like arch/L/T, place face on the widest sub-part so it's always inside the block!
    let anchor = body.position;
    if (body.parts.length > 1) {
      let bestPart = body.parts[1];
      let bestArea = 0;
      for (let i = 1; i < body.parts.length; i++) {
        if (body.parts[i].area > bestArea) {
          bestArea = body.parts[i].area;
          bestPart = body.parts[i];
        }
      }
      anchor = bestPart.position;
    }

    const speed = isPreview ? 0 : Math.hypot(body.velocity.x, body.velocity.y);
    const angSpd = isPreview ? 0 : Math.abs(body.angularVelocity);
    const tilt = Math.abs(Math.sin(body.angle));
    const isPanicked = !isPreview && !body.isStatic && (angSpd > 0.045 || (speed > 2.2 && meta.isSettled) || (tilt > 0.42 && !isFalling && meta.isSettled));
    const isBlinking = !isPanicked && !isFalling && Math.sin(timeSec * 1.6 + meta.blinkOffset) > 0.965;

    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.rotate(body.angle);

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 118, 128, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-13, 3, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(13, 3, 4.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#2c3448';
    ctx.strokeStyle = '#2c3448';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    if (meta.isSolidified) {
      // Cool satisfied squinted happy eyes ^ ^
      ctx.beginPath();
      ctx.arc(-8, -1, 3.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, -1, 3.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (isPanicked) {
      // Wide scared eyes + sweat drop!
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-8, -2, 4.5, 0, Math.PI * 2);
      ctx.arc(8, -2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2c3448';
      ctx.beginPath();
      ctx.arc(-8, -2, 1.9, 0, Math.PI * 2);
      ctx.arc(8, -2, 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Blue sweat drop
      ctx.fillStyle = '#55b8ff';
      ctx.beginPath();
      ctx.moveTo(16, -9);
      ctx.quadraticCurveTo(19.5, -3, 16, -2);
      ctx.quadraticCurveTo(12.5, -3, 16, -9);
      ctx.fill();
    } else if (isBlinking) {
      ctx.beginPath();
      ctx.moveTo(-11, -1);
      ctx.lineTo(-5, -1);
      ctx.moveTo(5, -1);
      ctx.lineTo(11, -1);
      ctx.stroke();
    } else {
      const lookY = isPreview ? 1.2 : 0;
      ctx.beginPath();
      ctx.arc(-8, -2 + lookY, 2.7, 0, Math.PI * 2);
      ctx.arc(8, -2 + lookY, 2.7, 0, Math.PI * 2);
      ctx.fill();
      // Eye sparkles
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-9, -3 + lookY, 1, 0, Math.PI * 2);
      ctx.arc(7, -3 + lookY, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth
    ctx.strokeStyle = '#2c3448';
    ctx.lineWidth = 1.9;
    if (isPanicked) {
      ctx.beginPath();
      ctx.ellipse(0, 5, 3.6, 4.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e05858';
      ctx.fill();
      ctx.stroke();
    } else if (isFalling) {
      ctx.beginPath();
      ctx.arc(0, 4.5, 2.8, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 2.2, 4.2, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawLandmarkIcon(ctx, body) {
    ctx.save();
    ctx.translate(body.position.x, body.bounds.min.y - 8);
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const iconMap = { crown: '👑', windmill: '✨', cat: '🐱', lantern: '🏮' };
    ctx.fillText(iconMap[body.blockMeta.landmarkType] || '👑', 0, 0);
    ctx.restore();
  }

  drawWeldVisuals(ctx, welds, blocks) {
    if (!welds.length) return;
    const map = new Map(blocks.map((b) => [b.blockMeta?.id, b]));
    ctx.save();
    ctx.fillStyle = '#ffbe2e';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    for (const w of welds) {
      const a = map.get(w.idA);
      if (!a) continue;
      for (const c of w.constraints) {
        const pt = window.Matter.Constraint.pointAWorld(c);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      if (p.shape === 'star') {
        ctx.beginPath();
        for (let i=0;i<8;i++) {
          const r = i%2 ? p.size*0.32 : p.size;
          ctx.lineTo(Math.cos(i*Math.PI/4)*r,Math.sin(i*Math.PI/4)*r);
        }
        ctx.fill();
      } else if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawFloatingTexts(ctx, texts) {
    for (const ft of texts) {
      const t = ft.life / ft.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 2.2);
      ctx.font = `900 ${ft.size || 17}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color || '#ff6b4a';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  // Render a crisp panoramic architectural postcard on Game Over
  renderPostcard(postcardCanvas, state) {
    const ctx = postcardCanvas.getContext('2d');
    const w = postcardCanvas.width;
    const h = postcardCanvas.height;
    const metrics = state.metrics;

    // Sky backdrop matching tower's max altitude
    const sky = sampleSky(metrics.heightMeters);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(0.6, sky.mid);
    grad.addColorStop(1, sky.bot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fit entire tower cleanly into postcard canvas
    const topY = Math.min(BASE_TOP_Y - 110, metrics.highestY - 45);
    const bottomY = GROUND_Y + 26;
    const spanH = Math.max(200, bottomY - topY);
    const spanW = Math.max(WORLD_WIDTH * 0.85, (metrics.maxX - metrics.minX) + 120);
    const scale = Math.min((w - 20) / spanW, (h - 20) / spanH);

    ctx.save();
    ctx.translate(w / 2, h - 14);
    ctx.scale(scale, scale);
    ctx.translate(-WORLD_WIDTH / 2, -bottomY);

    this.drawGroundAndPedestal(ctx, metrics);
    for (const body of state.physics.blocks) {
      this.drawPhysicsBlock(ctx, body, 1.2, false, false);
    }

    ctx.restore();

    // Watermark stamp
    ctx.fillStyle = 'rgba(44, 52, 72, 0.55)';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`晃晃云端塔 · ${metrics.heightMeters.toFixed(1)}m`, w - 8, h - 8);
  }

  traceVertices(ctx, verts) {
    ctx.beginPath();
    verts.forEach((v, i) => {
      if (i === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
