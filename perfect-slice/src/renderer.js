(function (root) {
  const THEME = {
    paper: '#FAF8F5',
    paperEdge: '#F1ECE4',
    card: '#FFFFFF',
    cardAlt: '#F6F3ED',
    ink: '#1C1917',
    inkMid: '#44403C',
    inkSub: '#78716C',
    inkLight: '#A8A29E',
    border: '#1C1917',
    borderSoft: 'rgba(28, 25, 23, 0.14)',
    dotGrid: 'rgba(28, 25, 23, 0.065)',
    coral: '#FF5E5B',
    coralDeep: '#E13E3B',
    teal: '#0D9488',
    tealBright: '#14B8A6',
    amber: '#F59E0B',
    emerald: '#10B981',
    crimson: '#E11D48',
    shadow: 'rgba(28, 25, 23, 0.12)'
  };

  const FONT_FAMILY = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif';

  function easeOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3);
  }

  function easeOutBack(t) {
    const x = Math.max(0, Math.min(1, t));
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.5;
      ctx.stroke();
    }
  }

  function tracePolygon(ctx, poly) {
    if (!poly || poly.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();
  }

  function registerHit(hitAreas, id, x, y, w, h, data) {
    hitAreas.push({ id: id, x: x, y: y, w: w, h: h, data: data });
  }

  function drawBauhausCard(ctx, x, y, w, h, r, fill, shadowOff) {
    const off = shadowOff !== undefined ? shadowOff : 3;
    if (off > 0) {
      fillRoundRect(ctx, x + off, y + off, w, h, r, 'rgba(28, 25, 23, 0.11)', null, 0);
    }
    fillRoundRect(ctx, x, y, w, h, r, fill || THEME.card, THEME.border, 1.6);
  }

  function drawButton(ctx, hitAreas, opts) {
    const x = opts.x;
    const y = opts.y;
    const w = opts.w;
    const h = opts.h;
    const r = opts.radius !== undefined ? opts.radius : 14;
    const shadow = opts.shadow !== undefined ? opts.shadow : 3;
    const disabled = Boolean(opts.disabled);

    if (shadow > 0 && !disabled) {
      fillRoundRect(ctx, x + shadow * 0.6, y + shadow, w, h, r, opts.shadowColor || 'rgba(28, 25, 23, 0.18)', null, 0);
    }

    fillRoundRect(
      ctx,
      x,
      y,
      w,
      h,
      r,
      disabled ? '#E7E5E4' : opts.fill || THEME.card,
      disabled ? 'rgba(28, 25, 23, 0.16)' : opts.stroke || THEME.border,
      opts.lineWidth !== undefined ? opts.lineWidth : 1.8
    );

    ctx.fillStyle = disabled ? THEME.inkLight : opts.color || THEME.ink;
    ctx.font =
      (opts.bold !== false ? '800 ' : '600 ') +
      (opts.fontSize || 15) +
      'px ' +
      FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -7 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = disabled ? THEME.inkLight : opts.subcolor || THEME.inkSub;
      ctx.font = '600 10.5px ' + FONT_FAMILY;
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 11);
    }

    if (opts.id && !disabled) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  function drawPaperBackground(ctx, w, h) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, THEME.paper);
    bgGrad.addColorStop(1, THEME.paperEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle architectural dot grid
    ctx.fillStyle = THEME.dotGrid;
    const step = 22;
    for (let y = 14; y < h; y += step) {
      for (let x = 12; x < w; x += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  function drawOrigamiFillAndStroke(ctx, level, isHalfB) {
    const pal = level.palette;
    const b = level.bounds;

    // Origami directional gradient fill
    const grad = ctx.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
    if (isHalfB) {
      grad.addColorStop(0, pal.main);
      grad.addColorStop(1, pal.dark);
    } else {
      grad.addColorStop(0, pal.light);
      grad.addColorStop(0.55, pal.main);
      grad.addColorStop(1, pal.dark);
    }

    tracePolygon(ctx, level.poly);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle tactile diagonal paper-fold facet sheen
    ctx.save();
    tracePolygon(ctx, level.poly);
    ctx.clip();
    ctx.fillStyle = isHalfB ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(b.minX - 20, b.minY - 20);
    ctx.lineTo(b.maxX + 20, b.minY - 20);
    ctx.lineTo(b.minX - 20, b.maxY + 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp sumi-ink outline
    tracePolygon(ctx, level.poly);
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 3.0;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function drawRedAnchorDot(ctx, x, y, time, failedHighlight) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);

    // Sonar halo ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 12 + pulse * 5, 0, Math.PI * 2);
    ctx.strokeStyle = failedHighlight
      ? 'rgba(225, 29, 72, ' + (0.65 - pulse * 0.35).toFixed(2) + ')'
      : 'rgba(225, 29, 72, ' + (0.45 - pulse * 0.25).toFixed(2) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Outer white crisp backing ring so dot pops against ANY origami color (even coral/rose!)
    ctx.beginPath();
    ctx.arc(x, y, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Vibrant ruby pin core
    ctx.beginPath();
    ctx.arc(x, y, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = THEME.crimson;
    ctx.fill();

    // Pinhead highlight
    ctx.beginPath();
    ctx.arc(x - 2, y - 2, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
    ctx.restore();
  }

  function applyHalfPlaneClip(ctx, line, tangent, normal, sign) {
    const span = 1800;
    const p0x = line.x1 - tangent.x * span;
    const p0y = line.y1 - tangent.y * span;
    const p1x = line.x1 + tangent.x * span;
    const p1y = line.y1 + tangent.y * span;
    const p2x = p1x + normal.x * (sign * span);
    const p2y = p1y + normal.y * (sign * span);
    const p3x = p0x + normal.x * (sign * span);
    const p3y = p0y + normal.y * (sign * span);

    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.lineTo(p3x, p3y);
    ctx.closePath();
    ctx.clip();
  }

  function drawSlicedHalf(ctx, level, slice, halfKey, sepProgress, time, failedDots) {
    const sign = halfKey === 'A' ? 1 : -1;
    const centroid = halfKey === 'A' ? slice.centroidA : slice.centroidB;
    const eased = easeOutBack(Math.min(1, sepProgress));
    const sepDist = 23 * eased;
    const rotAngle = sign * 0.062 * easeOutCubic(Math.min(1, sepProgress));
    const offX = slice.normal.x * (sign * sepDist);
    const offY = slice.normal.y * (sign * sepDist);

    // 1. Soft drifting paper drop shadow
    ctx.save();
    ctx.translate(centroid.x + offX + 5, centroid.y + offY + 8);
    ctx.rotate(rotAngle);
    ctx.translate(-centroid.x, -centroid.y);
    applyHalfPlaneClip(ctx, slice.line, slice.tangent, slice.normal, sign);
    tracePolygon(ctx, level.poly);
    ctx.fillStyle = 'rgba(28, 25, 23, 0.13)';
    ctx.fill();
    ctx.restore();

    // 2. Rigid body half + clipped seamless fill + crisp cut seam + riding red dots
    ctx.save();
    ctx.translate(centroid.x + offX, centroid.y + offY);
    ctx.rotate(rotAngle);
    ctx.translate(-centroid.x, -centroid.y);

    ctx.save();
    applyHalfPlaneClip(ctx, slice.line, slice.tangent, slice.normal, sign);
    drawOrigamiFillAndStroke(ctx, level, halfKey === 'B');
    ctx.restore();

    // Crisp cut seam edge (white paper core + sumi ink stroke)
    if (slice.seamSegments && slice.seamSegments.length) {
      ctx.lineCap = 'round';
      for (let i = 0; i < slice.seamSegments.length; i++) {
        const seg = slice.seamSegments[i];
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.strokeStyle = THEME.ink;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }

    // Draw red anchor dots that belong to this half so they drift organically with the paper!
    if (level.redDotsEnabled && level.dots && level.dots.length) {
      for (let i = 0; i < level.dots.length; i++) {
        const d = level.dots[i];
        const sd = (d.x - slice.line.x1) * slice.normal.x + (d.y - slice.line.y1) * slice.normal.y;
        const belongsHere = halfKey === 'A' ? sd >= 0 : sd < 0;
        if (belongsHere) {
          drawRedAnchorDot(ctx, d.x, d.y, time, failedDots);
        }
      }
    }

    ctx.restore();
  }

  function drawAimLaser(ctx, drag, stage) {
    if (!drag || !drag.active) return;
    const x1 = drag.x1;
    const y1 = drag.y1;
    const x2 = drag.x2;
    const y2 = drag.y2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 6) {
      // Initial touch anchor ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(x1, y1, 9, 0, Math.PI * 2);
      ctx.strokeStyle = THEME.coral;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const ux = dx / len;
    const uy = dy / len;

    // 1. Clipped architectural laser guide extending across the stage (NO percentage spoiler!)
    ctx.save();
    roundRectPath(ctx, stage.x + 2, stage.y + 2, stage.width - 4, stage.height - 4, 18);
    ctx.clip();

    const ext = 520;
    ctx.beginPath();
    ctx.moveTo(x1 - ux * ext, y1 - uy * ext);
    ctx.lineTo(x1 + ux * ext, y1 + uy * ext);
    ctx.strokeStyle = 'rgba(255, 94, 91, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Active glowing swipe blade segment between start & finger
    ctx.save();
    ctx.lineCap = 'round';

    // Outer crimson glow
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(255, 94, 91, 0.25)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Crisp dashed laser line
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = THEME.coral;
    ctx.lineWidth = 2.8;
    ctx.setLineDash([10, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fine white glint core
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Start anchor cursor (precision Bauhaus crosshair ring)
    ctx.beginPath();
    ctx.arc(x1, y1, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x1, y1, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = THEME.coral;
    ctx.fill();

    // Active blade/scissor chevron cursor at moving endpoint
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x2, y2);
    ctx.rotate(angle);

    // Subtle glowing blade halo
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 94, 91, 0.18)';
    ctx.fill();

    // Sharp origami blade chevron pointing forward
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-6, -7.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-6, 7.5);
    ctx.closePath();
    ctx.fillStyle = THEME.ink;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawSlashEffects(ctx, p, stage) {
    // 1. White-hot slash flash along cut line
    if (p.slashFlash > 0.01 && p.sliceResult) {
      const a = p.slashFlash;
      const line = p.sliceResult.line;
      const t = p.sliceResult.tangent;
      const ext = 480;

      ctx.save();
      roundRectPath(ctx, stage.x + 2, stage.y + 2, stage.width - 4, stage.height - 4, 18);
      ctx.clip();

      ctx.beginPath();
      ctx.moveTo(line.x1 - t.x * ext, line.y1 - t.y * ext);
      ctx.lineTo(line.x1 + t.x * ext, line.y1 + t.y * ext);
      ctx.strokeStyle = 'rgba(255, 94, 91, ' + (a * 0.55).toFixed(2) + ')';
      ctx.lineWidth = 18 * a;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(line.x1 - t.x * ext, line.y1 - t.y * ext);
      ctx.lineTo(line.x1 + t.x * ext, line.y1 + t.y * ext);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + Math.min(1, a * 1.2).toFixed(2) + ')';
      ctx.lineWidth = 6 * a;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Geometric sparks & origami paper shards
    if (p.particles && p.particles.length) {
      ctx.save();
      for (let i = 0; i < p.particles.length; i++) {
        const pt = p.particles[i];
        const alpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.globalAlpha = alpha;
        if (pt.kind === 'spark') {
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 1.4, -pt.size * 0.28, pt.size * 2.8, pt.size * 0.56);
        } else {
          // Tiny origami diamond shard
          ctx.beginPath();
          ctx.moveTo(0, -pt.size);
          ctx.lineTo(pt.size * 0.75, 0);
          ctx.lineTo(0, pt.size);
          ctx.lineTo(-pt.size * 0.75, 0);
          ctx.closePath();
          ctx.fillStyle = pt.color;
          ctx.fill();
          ctx.strokeStyle = THEME.ink;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawPercentageBadges(ctx, p, stage) {
    if (!p.sliceResult || !p.evalResult) return;
    const s = p.sliceResult;
    const ev = p.evalResult;
    const reveal = clamp(p.revealProgress, 0, 1);
    const sep = easeOutCubic(clamp(p.sepProgress, 0, 1));

    // Exact display percentages guaranteed to sum to 100.0%
    const finalA = Math.round(s.pctA * 10) / 10;
    const finalB = Number((100 - finalA).toFixed(1));

    let dispA = finalA;
    let dispB = finalB;
    if (reveal < 1) {
      // Dramatic rapid roll-in converging on the true percentages
      const e = easeOutCubic(reveal);
      const jitter = (1 - e) * Math.sin(p.sliceTime * 46) * 8.5;
      dispA = clamp(finalA * e + (50 - finalA) * 0.15 * (1 - e) + jitter, 0.1, 99.9);
      dispA = Math.round(dispA * 10) / 10;
      dispB = Number((100 - dispA).toFixed(1));
    }

    // Position badges over each drifted centroid, ensuring they never collide or exit stage
    let ax = s.centroidA.x + s.normal.x * (24 * sep);
    let ay = s.centroidA.y + s.normal.y * (24 * sep);
    let bx = s.centroidB.x - s.normal.x * (24 * sep);
    let by = s.centroidB.y - s.normal.y * (24 * sep);

    const ddx = ax - bx;
    const ddy = ay - by;
    const distAB = Math.sqrt(ddx * ddx + ddy * ddy);
    const minBadgeSep = 86;
    if (distAB < minBadgeSep) {
      const push = (minBadgeSep - distAB) * 0.5;
      const px = distAB > 1 ? ddx / distAB : s.normal.x;
      const py = distAB > 1 ? ddy / distAB : s.normal.y;
      ax += px * push;
      ay += py * push;
      bx -= px * push;
      by -= py * push;
    }

    const badgeW = 78;
    const badgeH = 34;
    ax = clamp(ax, stage.x + badgeW * 0.5 + 10, stage.x + stage.width - badgeW * 0.5 - 10);
    ay = clamp(ay, stage.y + badgeH * 0.5 + 10, stage.y + stage.height - badgeH * 0.5 - 10);
    bx = clamp(bx, stage.x + badgeW * 0.5 + 10, stage.x + stage.width - badgeW * 0.5 - 10);
    by = clamp(by, stage.y + badgeH * 0.5 + 10, stage.y + stage.height - badgeH * 0.5 - 10);

    const settled = reveal >= 0.99;
    const borderCol = !settled ? THEME.ink : ev.passed ? THEME.teal : THEME.crimson;
    const textCol = !settled ? THEME.ink : ev.isPerfect ? THEME.teal : ev.passed ? THEME.ink : THEME.crimson;

    const badges = [
      { x: ax, y: ay, val: dispA.toFixed(1) + '%' },
      { x: bx, y: by, val: dispB.toFixed(1) + '%' }
    ];

    const popScale = easeOutBack(clamp(p.sliceTime / 0.28, 0, 1));
    for (let i = 0; i < badges.length; i++) {
      const b = badges[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(popScale, popScale);
      fillRoundRect(ctx, -badgeW * 0.5 + 2, -badgeH * 0.5 + 3, badgeW, badgeH, 10, 'rgba(28, 25, 23, 0.16)', null, 0);
      fillRoundRect(ctx, -badgeW * 0.5, -badgeH * 0.5, badgeW, badgeH, 10, '#FFFFFF', borderCol, 2.2);
      ctx.fillStyle = textCol;
      ctx.font = '800 16px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.val, 0, 1);
      ctx.restore();
    }
  }

  function drawHomeScreen(ctx, state, safeTop, W, H) {
    const hitAreas = state.hitAreas;
    const stats = state.stats;

    // 1. Subtle drifting Bauhaus origami background shapes
    if (state.bgShapes) {
      for (let i = 0; i < state.bgShapes.length; i++) {
        const s = state.bgShapes[i];
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.globalAlpha = 0.085;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        if (s.kind === 0) {
          ctx.moveTo(-s.size, -s.size);
          ctx.lineTo(s.size, -s.size);
          ctx.lineTo(s.size, s.size);
          ctx.lineTo(-s.size, s.size);
          ctx.closePath();
        } else if (s.kind === 1) {
          ctx.moveTo(0, -s.size * 1.2);
          ctx.lineTo(s.size, 0);
          ctx.lineTo(0, s.size * 1.2);
          ctx.lineTo(-s.size, 0);
          ctx.closePath();
        } else {
          ctx.moveTo(0, -s.size * 1.15);
          ctx.lineTo(s.size * 1.1, s.size * 0.9);
          ctx.lineTo(-s.size * 1.1, s.size * 0.9);
          ctx.closePath();
        }
        ctx.fill();
        ctx.strokeStyle = THEME.ink;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Top-right utility buttons (safely below WeChat capsule!)
    const topBtnY = safeTop + 8;
    drawButton(ctx, hitAreas, {
      id: 'btn_rules',
      x: W - 94,
      y: topBtnY,
      w: 36,
      h: 36,
      radius: 11,
      fill: THEME.card,
      label: '?',
      fontSize: 16,
      shadow: 2
    });
    drawButton(ctx, hitAreas, {
      id: 'btn_sound',
      x: W - 52,
      y: topBtnY,
      w: 36,
      h: 36,
      radius: 11,
      fill: THEME.card,
      label: state.soundEnabled ? '🔊' : '🔇',
      fontSize: 15,
      shadow: 2
    });

    // 3. Hero Bauhaus Split-Square Emblem (animated gently breathing halves!)
    const emblemCx = W * 0.5;
    const emblemCy = safeTop + 122;
    const gap = 5 + Math.sin(state.time * 2.2) * 2.5;
    const sz = 44;

    ctx.save();
    ctx.translate(emblemCx, emblemCy);
    // Upper-left half (Coral)
    ctx.save();
    ctx.translate(-gap, -gap * 0.65);
    ctx.rotate(-0.045);
    ctx.beginPath();
    ctx.moveTo(-sz, -sz);
    ctx.lineTo(sz, -sz);
    ctx.lineTo(-sz, sz);
    ctx.closePath();
    ctx.fillStyle = THEME.coral;
    ctx.fill();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50%', -sz * 0.36, -sz * 0.34);
    ctx.restore();

    // Lower-right half (Teal)
    ctx.save();
    ctx.translate(gap, gap * 0.65);
    ctx.rotate(0.045);
    ctx.beginPath();
    ctx.moveTo(sz, -sz);
    ctx.lineTo(sz, sz);
    ctx.lineTo(-sz, sz);
    ctx.closePath();
    ctx.fillStyle = THEME.tealBright;
    ctx.fill();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50%', sz * 0.36, sz * 0.38);
    ctx.restore();

    // Diagonal gleaming slash line between halves
    ctx.beginPath();
    ctx.moveTo(-sz - 14, sz + 14);
    ctx.lineTo(sz + 14, -sz - 14);
    ctx.strokeStyle = THEME.crimson;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 4. Title & Subtitle
    const titleY = emblemCy + 78;
    ctx.fillStyle = THEME.ink;
    ctx.font = '900 34px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('完美一刀切', W * 0.5, titleY);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '700 13.5px ' + FONT_FAMILY;
    ctx.fillText('50 / 50 几何等分 · 强迫症解压挑战', W * 0.5, titleY + 32);

    // 5. Compact Bauhaus Stats Strip (3 cards)
    const statY = titleY + 62;
    const cardW = 108;
    const cardH = 72;
    const cardGap = 11;
    const startX = (W - (cardW * 3 + cardGap * 2)) * 0.5;
    const statItems = [
      { label: '当前关卡', val: 'Lv.' + (stats.currentLevel || 1), col: THEME.ink },
      { label: '神级平分', val: '💎 ' + (stats.perfectCuts || 0), col: THEME.teal },
      { label: '最高连胜', val: '🔥 ' + (stats.bestStreak || 0), col: THEME.coralDeep }
    ];

    for (let i = 0; i < statItems.length; i++) {
      const cx = startX + i * (cardW + cardGap);
      drawBauhausCard(ctx, cx, statY, cardW, cardH, 14, THEME.card, 3);
      ctx.fillStyle = statItems[i].col;
      ctx.font = '800 20px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statItems[i].val, cx + cardW * 0.5, statY + 28);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 11px ' + FONT_FAMILY;
      ctx.fillText(statItems[i].label, cx + cardW * 0.5, statY + 53);
    }

    // 6. Primary CTAs
    const ctaY = statY + 102;
    const lvNow = stats.currentLevel || 1;
    drawButton(ctx, hitAreas, {
      id: 'home_start_classic',
      x: 24,
      y: ctaY,
      w: W - 48,
      h: 72,
      radius: 18,
      fill: THEME.coral,
      stroke: THEME.ink,
      lineWidth: 2.2,
      color: '#FFFFFF',
      subcolor: 'rgba(255, 255, 255, 0.92)',
      fontSize: 20,
      label: '✂️  开始闯关 · 第 ' + lvNow + ' 关',
      sublabel: '20+ 凹凸几何体 · 容差递进 · 红点双分挑战',
      shadow: 5,
      shadowColor: 'rgba(28, 25, 23, 0.24)'
    });

    const dailyRec = stats.dailyBest && stats.dailyBest[state.todayKey];
    const dailySub = dailyRec
      ? '今日最佳总误差 ' + dailyRec.totalError.toFixed(1) + '% · 精准度 ' + dailyRec.avgAccuracy.toFixed(1) + '%'
      : state.todayKey + ' · 5刀固定图形 · 全球同题比拼';

    drawButton(ctx, hitAreas, {
      id: 'home_start_daily',
      x: 24,
      y: ctaY + 90,
      w: W - 48,
      h: 70,
      radius: 18,
      fill: THEME.card,
      stroke: THEME.ink,
      lineWidth: 2.2,
      color: THEME.ink,
      subcolor: dailyRec ? THEME.teal : THEME.inkSub,
      fontSize: 18,
      label: '📐  每日五刀挑战',
      sublabel: dailySub,
      shadow: 4,
      shadowColor: 'rgba(28, 25, 23, 0.14)'
    });

    // Subtle secondary link: Rules guide pill
    drawButton(ctx, hitAreas, {
      id: 'btn_rules',
      x: W * 0.5 - 86,
      y: ctaY + 180,
      w: 172,
      h: 40,
      radius: 20,
      fill: THEME.cardAlt,
      stroke: 'rgba(28, 25, 23, 0.22)',
      lineWidth: 1.4,
      color: THEME.inkMid,
      fontSize: 13,
      bold: false,
      label: '📖  3秒看懂玩法规则',
      shadow: 0
    });

    // Minimalist footer tag
    ctx.fillStyle = THEME.inkLight;
    ctx.font = '600 11px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ZERO-ASSET GEOMETRY ENGINE · BAUHAUS ORIGAMI', W * 0.5, H - 24);
  }

  function drawPlayScreen(ctx, state, safeTop, W) {
    const hitAreas = state.hitAreas;
    const p = state.play;
    const level = p.level;
    const stage = level.stage;

    // 1. Top HUD Bar
    const hudY = safeTop + 6;
    drawButton(ctx, hitAreas, {
      id: 'btn_home',
      x: 18,
      y: hudY,
      w: 68,
      h: 36,
      radius: 11,
      fill: THEME.card,
      fontSize: 13,
      label: '‹ 主页',
      shadow: 2
    });

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 17px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const headerTitle =
      level.mode === 'daily'
        ? '每日五刀 · 第 ' + (level.dailyIndex + 1) + '/5 刀'
        : '第 ' + level.levelNum + ' 关 · ' + level.shapeName;
    ctx.fillText(headerTitle, W * 0.5 - 4, hudY + 13);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11px ' + FONT_FAMILY;
    const headerSub =
      level.mode === 'daily'
        ? level.shapeName + ' · ' + level.dailyDate
        : (level.shapeKind === 'concave' ? '凹多边形' : '凸多边形') +
          (level.redDotsEnabled ? ' · 🔴 双红点关卡' : ' · 目标 50.0% : 50.0%');
    ctx.fillText(headerSub, W * 0.5 - 4, hudY + 31);

    drawButton(ctx, hitAreas, {
      id: 'btn_rules',
      x: W - 94,
      y: hudY,
      w: 36,
      h: 36,
      radius: 11,
      fill: THEME.card,
      fontSize: 15,
      label: '?',
      shadow: 2
    });
    drawButton(ctx, hitAreas, {
      id: 'btn_sound',
      x: W - 52,
      y: hudY,
      w: 36,
      h: 36,
      radius: 11,
      fill: THEME.card,
      fontSize: 14,
      label: state.soundEnabled ? '🔊' : '🔇',
      shadow: 2
    });

    // 2. Sub-HUD Status Strip
    const stripY = safeTop + 56;
    if (level.mode === 'daily') {
      // 5-cut daily tracker bar
      drawBauhausCard(ctx, 18, stripY, W - 36, 48, 13, THEME.card, 2);
      const pipW = 46;
      const pipGap = 6;
      const pipStartX = 28;
      let cumErr = 0;
      for (let i = 0; i < 5; i++) {
        const px = pipStartX + i * (pipW + pipGap);
        const rec = p.dailyResults[i];
        const isCurr = i === level.dailyIndex;
        let fill = THEME.cardAlt;
        let stroke = 'rgba(28, 25, 23, 0.16)';
        if (rec) {
          cumErr += rec.error;
          fill = rec.error <= 0.3 ? 'rgba(20, 184, 166, 0.18)' : 'rgba(245, 158, 11, 0.14)';
          stroke = rec.error <= 0.3 ? THEME.teal : THEME.ink;
        } else if (isCurr) {
          fill = 'rgba(255, 94, 91, 0.14)';
          stroke = THEME.coral;
        }
        fillRoundRect(ctx, px, stripY + 8, pipW, 32, 8, fill, stroke, isCurr ? 1.8 : 1.2);
        ctx.fillStyle = rec ? THEME.ink : isCurr ? THEME.coralDeep : THEME.inkLight;
        ctx.font = '700 10.5px ' + FONT_FAMILY;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rec ? rec.error.toFixed(1) + '%' : '#' + (i + 1), px + pipW * 0.5, stripY + 24);
      }

      // Cumulative error readout on the right
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 10px ' + FONT_FAMILY;
      ctx.textAlign = 'right';
      ctx.fillText('累计误差', W - 28, stripY + 16);
      ctx.fillStyle = THEME.ink;
      ctx.font = '800 15px ' + FONT_FAMILY;
      ctx.fillText(cumErr.toFixed(1) + '%', W - 28, stripY + 34);
    } else {
      // Classic mode 3 pills: Tolerance | Red-Dot or Streak | Free Retry / Perfects
      const pGap = 8;
      const pW1 = 108;
      const pW2 = 130;
      const pW3 = 100;
      const x1 = 18;
      const x2 = x1 + pW1 + pGap;
      const x3 = x2 + pW2 + pGap;

      // Tolerance pill
      drawBauhausCard(ctx, x1, stripY, pW1, 48, 12, THEME.card, 2);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 10px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('过关容差', x1 + pW1 * 0.5, stripY + 15);
      ctx.fillStyle = level.tolerance <= 1.5 ? THEME.crimson : THEME.ink;
      ctx.font = '800 15px ' + FONT_FAMILY;
      ctx.fillText('±' + level.tolerance.toFixed(1) + '%', x1 + pW1 * 0.5, stripY + 34);

      // Center pill: Red-Dot alert OR Streak counter
      if (level.redDotsEnabled) {
        drawBauhausCard(ctx, x2, stripY, pW2, 48, 12, '#FFF1F2', 2);
        fillRoundRect(ctx, x2, stripY, pW2, 48, 12, null, THEME.crimson, 1.8);
        ctx.fillStyle = THEME.crimson;
        ctx.font = '800 12px ' + FONT_FAMILY;
        ctx.fillText('🔴 分离两颗红点', x2 + pW2 * 0.5, stripY + 17);
        ctx.fillStyle = THEME.inkMid;
        ctx.font = '600 10.5px ' + FONT_FAMILY;
        ctx.fillText('且等分 ±' + level.tolerance.toFixed(1) + '%', x2 + pW2 * 0.5, stripY + 34);
      } else {
        drawBauhausCard(ctx, x2, stripY, pW2, 48, 12, THEME.card, 2);
        ctx.fillStyle = THEME.inkSub;
        ctx.font = '600 10px ' + FONT_FAMILY;
        ctx.fillText('当前连胜', x2 + pW2 * 0.5, stripY + 15);
        ctx.fillStyle = p.streak > 0 ? THEME.coralDeep : THEME.ink;
        ctx.font = '800 15px ' + FONT_FAMILY;
        ctx.fillText('🔥 ' + p.streak + ' 连胜', x2 + pW2 * 0.5, stripY + 34);
      }

      // Free Retry indicator pill
      drawBauhausCard(ctx, x3, stripY, pW3, 48, 12, THEME.card, 2);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 10px ' + FONT_FAMILY;
      ctx.fillText('免费重切', x3 + pW3 * 0.5, stripY + 15);
      ctx.fillStyle = p.freeRetries > 0 ? THEME.teal : THEME.inkLight;
      ctx.font = '800 15px ' + FONT_FAMILY;
      ctx.fillText(p.freeRetries > 0 ? '剩 ' + p.freeRetries + ' 次' : '已用完', x3 + pW3 * 0.5, stripY + 34);
    }

    // 3. Cutting Stage (Bauhaus Drafting Mat Frame)
    ctx.save();
    // Apply micro screen shake on slash or invalid bounce
    let shakeX = 0;
    let shakeY = 0;
    if (p.shakeTimer > 0) {
      const mag = p.shakeMag * (p.shakeTimer / p.shakeDuration);
      shakeX = Math.sin(state.time * 75) * mag;
      shakeY = Math.cos(state.time * 62) * mag * 0.45;
    }
    ctx.translate(shakeX, shakeY);

    drawBauhausCard(ctx, stage.x, stage.y, stage.width, stage.height, 20, THEME.card, 4);

    // Subtle inner drafting dot grid inside stage
    ctx.save();
    roundRectPath(ctx, stage.x + 2, stage.y + 2, stage.width - 4, stage.height - 4, 18);
    ctx.clip();
    ctx.fillStyle = 'rgba(28, 25, 23, 0.05)';
    for (let gy = stage.y + 18; gy < stage.y + stage.height - 10; gy += 18) {
      for (let gx = stage.x + 18; gx < stage.x + stage.width - 10; gx += 18) {
        ctx.fillRect(gx, gy, 1.4, 1.4);
      }
    }

    // Subtle architectural crosshair corner ticks
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.22)';
    ctx.lineWidth = 1.6;
    const m = 14;
    const tk = 10;
    const sx0 = stage.x + m;
    const sy0 = stage.y + m;
    const sx1 = stage.x + stage.width - m;
    const sy1 = stage.y + stage.height - m;
    ctx.beginPath();
    ctx.moveTo(sx0, sy0 + tk); ctx.lineTo(sx0, sy0); ctx.lineTo(sx0 + tk, sy0);
    ctx.moveTo(sx1 - tk, sy0); ctx.lineTo(sx1, sy0); ctx.lineTo(sx1, sy0 + tk);
    ctx.moveTo(sx0, sy1 - tk); ctx.lineTo(sx0, sy1); ctx.lineTo(sx0 + tk, sy1);
    ctx.moveTo(sx1 - tk, sy1); ctx.lineTo(sx1, sy1); ctx.lineTo(sx1, sy1 - tk);
    ctx.stroke();
    ctx.restore();

    // 4. Render Polygon (Whole OR Physically Split Halves)
    if (p.phase === 'sliced' && p.sliceResult) {
      const failedDots = p.evalResult && !p.evalResult.dotsSeparated;
      drawSlicedHalf(ctx, level, p.sliceResult, 'A', p.sepProgress, state.time, failedDots);
      drawSlicedHalf(ctx, level, p.sliceResult, 'B', p.sepProgress, state.time, failedDots);
      drawSlashEffects(ctx, p, stage);
      drawPercentageBadges(ctx, p, stage);
    } else {
      // Gentle idle hover only when not dragging (locks pixel-still while aiming!)
      const bobY = p.drag && p.drag.active ? 0 : Math.sin(state.time * 2.4) * 2.2;
      ctx.save();
      ctx.translate(0, bobY);

      // Tactile floating origami drop shadow
      ctx.save();
      ctx.translate(5, 8);
      tracePolygon(ctx, level.poly);
      ctx.fillStyle = 'rgba(28, 25, 23, 0.13)';
      ctx.fill();
      ctx.restore();

      drawOrigamiFillAndStroke(ctx, level, false);

      // Red anchor dots inside shape
      if (level.redDotsEnabled && level.dots && level.dots.length) {
        for (let i = 0; i < level.dots.length; i++) {
          drawRedAnchorDot(ctx, level.dots[i].x, level.dots[i].y, state.time, false);
        }
      }
      ctx.restore();

      // Aim laser guide while dragging
      drawAimLaser(ctx, p.drag, stage);

      // Clean bottom stage guide caption before first drag
      if (!p.drag || !p.drag.active) {
        ctx.fillStyle = THEME.inkSub;
        ctx.font = '600 12px ' + FONT_FAMILY;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const cue = level.redDotsEnabled
          ? '一指划穿图形，并将两颗 🔴 分离到刀线两侧'
          : '按住拖动拉出刀线，松手瞬间一刀平分';
        ctx.fillText(cue, stage.x + stage.width * 0.5, stage.y + stage.height - 20);
      }
    }
    ctx.restore(); // End stage shake

    // 5. Result Banner (Stamp & Precision Meter) right below stage
    const bannerY = stage.y + stage.height + 14;
    if (p.phase === 'sliced' && p.evalResult) {
      const ev = p.evalResult;
      const stampProgress = clamp((p.sliceTime - 0.3) / 0.28, 0, 1);
      const stampScale = stampProgress > 0 ? 0.65 + 0.35 * easeOutBack(stampProgress) : 0.01;

      drawBauhausCard(ctx, 18, bannerY, W - 36, 78, 16, THEME.card, 3);

      // Stamp text popping in
      ctx.save();
      ctx.translate(W * 0.5, bannerY + 28);
      ctx.scale(stampScale, stampScale);
      ctx.fillStyle = ev.accent;
      ctx.font = '900 21px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ev.stamp, 0, 0);
      ctx.restore();

      // Precision details line
      ctx.fillStyle = THEME.inkMid;
      ctx.font = '700 12.5px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let detailLine = '';
      if (!ev.dotsSeparated) {
        detailLine = '两颗红点落在了同一侧 · 需切分至两侧且误差 ≤ ±' + ev.tolerance.toFixed(1) + '%';
      } else if (level.mode === 'daily') {
        detailLine =
          '本刀误差 ' +
          ev.error.toFixed(1) +
          '% · 精准度 ' +
          ev.accuracy.toFixed(1) +
          '%';
      } else if (ev.passed) {
        detailLine =
          '误差 ' +
          ev.error.toFixed(1) +
          '%（容差 ±' +
          ev.tolerance.toFixed(1) +
          '%）' +
          (ev.isPerfect ? ' · 💎 神级奖励连胜!' : ' · 精准度 ' + ev.accuracy.toFixed(1) + '%');
      } else {
        detailLine =
          '本次误差 ' +
          ev.error.toFixed(1) +
          '% · 需要 ≤ ±' +
          ev.tolerance.toFixed(1) +
          '% 才能过关';
      }
      ctx.fillText(detailLine, W * 0.5, bannerY + 57);
    } else {
      // Calm minimalist drafting info strip before cutting
      drawBauhausCard(ctx, 18, bannerY, W - 36, 56, 14, THEME.cardAlt, 0);
      ctx.fillStyle = THEME.inkMid;
      ctx.font = '700 13px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tipText = level.redDotsEnabled
        ? '🎯 挑战提示：先找双红点间隔，再微调角度对准面积重心'
        : '📐 极简盲切：拖动时不剧透比例，全凭几何直觉一刀定胜负';
      ctx.fillText(tipText, W * 0.5, bannerY + 28);
    }

    // 6. Bottom Control Bar (always comfortably above H=844 even at safeTop=96)
    const ctrlY = Math.min(754, Math.max(bannerY + 92, 704));
    const ctrlH = 56;

    if (p.phase !== 'sliced') {
      // Pre-cut subtle bottom quick buttons
      drawButton(ctx, hitAreas, {
        id: 'btn_rules',
        x: 18,
        y: ctrlY,
        w: 168,
        h: 48,
        radius: 14,
        fill: THEME.card,
        fontSize: 13.5,
        label: '📖 查看规则',
        shadow: 2
      });
      drawButton(ctx, hitAreas, {
        id: 'btn_share',
        x: 204,
        y: ctrlY,
        w: 168,
        h: 48,
        radius: 14,
        fill: THEME.card,
        fontSize: 13.5,
        label: '📤 喊好友来切',
        shadow: 2
      });
    } else if (level.mode === 'daily') {
      const isLastCut = level.dailyIndex >= 4;
      const canMulligan = p.dailyMulligansLeft > 0;
      drawButton(ctx, hitAreas, {
        id: 'btn_daily_mulligan',
        x: 18,
        y: ctrlY,
        w: 144,
        h: ctrlH,
        radius: 15,
        fill: canMulligan ? '#FFFBEB' : '#E7E5E4',
        stroke: canMulligan ? THEME.amber : 'rgba(28,25,23,0.16)',
        color: canMulligan ? '#B45309' : THEME.inkLight,
        subcolor: canMulligan ? '#D97706' : THEME.inkLight,
        fontSize: 13.5,
        label: canMulligan ? '🎬 重切本刀' : '重切已用',
        sublabel: canMulligan ? '看广告 · 每轮1次' : '每日仅1次机会',
        disabled: !canMulligan,
        shadow: canMulligan ? 3 : 0
      });

      drawButton(ctx, hitAreas, {
        id: isLastCut ? 'btn_daily_summary' : 'btn_daily_next',
        x: 172,
        y: ctrlY,
        w: 200,
        h: ctrlH,
        radius: 15,
        fill: isLastCut ? THEME.teal : THEME.coral,
        color: '#FFFFFF',
        subcolor: 'rgba(255,255,255,0.88)',
        fontSize: 16,
        label: isLastCut ? '📊 查看今日战报 →' : '下一刀 (' + (level.dailyIndex + 2) + '/5) →',
        shadow: 4
      });
    } else if (p.evalResult && p.evalResult.passed) {
      // Classic PASS controls: ↺ 重切本关 | 下一关 → | 📤 分享战绩
      drawButton(ctx, hitAreas, {
        id: p.freeRetries > 0 ? 'btn_retry' : 'btn_ad_retry',
        x: 18,
        y: ctrlY,
        w: 96,
        h: ctrlH,
        radius: 14,
        fill: THEME.card,
        fontSize: 13.5,
        label: '↺ 重切',
        sublabel: p.freeRetries > 0 ? '免费刷分' : '广告重切',
        shadow: 3
      });
      drawButton(ctx, hitAreas, {
        id: 'btn_next',
        x: 122,
        y: ctrlY,
        w: 152,
        h: ctrlH,
        radius: 14,
        fill: THEME.coral,
        color: '#FFFFFF',
        fontSize: 16.5,
        label: '下一关 →',
        shadow: 4
      });
      drawButton(ctx, hitAreas, {
        id: 'btn_share',
        x: 282,
        y: ctrlY,
        w: 90,
        h: ctrlH,
        radius: 14,
        fill: THEME.card,
        fontSize: 13.5,
        label: '📤 分享',
        sublabel: '晒战绩',
        shadow: 3
      });
    } else {
      // Classic FAIL controls
      if (p.freeRetries > 0) {
        drawButton(ctx, hitAreas, {
          id: 'btn_retry',
          x: 18,
          y: ctrlY,
          w: 244,
          h: ctrlH,
          radius: 15,
          fill: THEME.coral,
          color: '#FFFFFF',
          subcolor: 'rgba(255,255,255,0.9)',
          fontSize: 16,
          label: '↺  重切本关',
          sublabel: '本关免费重切（剩余 ' + p.freeRetries + ' 次）',
          shadow: 4
        });
        drawButton(ctx, hitAreas, {
          id: 'btn_share',
          x: 272,
          y: ctrlY,
          w: 100,
          h: ctrlH,
          radius: 15,
          fill: THEME.card,
          fontSize: 13.5,
          label: '📤 分享',
          sublabel: '找外援',
          shadow: 3
        });
      } else {
        drawButton(ctx, hitAreas, {
          id: 'btn_ad_retry',
          x: 18,
          y: ctrlY,
          w: 226,
          h: ctrlH,
          radius: 15,
          fill: THEME.amber,
          color: THEME.ink,
          subcolor: THEME.inkMid,
          fontSize: 15,
          label: '🎬 广告保连击重切',
          sublabel: '保留连胜 · 再切一刀',
          shadow: 4
        });
        drawButton(ctx, hitAreas, {
          id: 'btn_reset_level',
          x: 254,
          y: ctrlY,
          w: 118,
          h: ctrlH,
          radius: 15,
          fill: THEME.card,
          fontSize: 13.5,
          label: '↻ 直接重开',
          sublabel: '重置连胜',
          shadow: 3
        });
      }
    }
  }

  function drawRulesModal(ctx, state, safeTop, W, H) {
    const hitAreas = state.hitAreas;
    // Clear underlying hitAreas so modal strictly captures all input!
    hitAreas.length = 0;

    ctx.fillStyle = 'rgba(28, 25, 23, 0.58)';
    ctx.fillRect(0, 0, W, H);

    const cardW = 342;
    const cardH = 516;
    const cx = (W - cardW) * 0.5;
    const cy = Math.max(safeTop + 36, (H - cardH) * 0.5);

    drawBauhausCard(ctx, cx, cy, cardW, cardH, 22, THEME.paper, 6);

    // Header
    ctx.fillStyle = THEME.ink;
    ctx.font = '900 22px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('3 秒看懂 · 完美一刀切', W * 0.5, cy + 36);

    // Visual Mini-Diagram Box
    const boxX = cx + 22;
    const boxY = cy + 62;
    const boxW = cardW - 44;
    const boxH = 148;
    fillRoundRect(ctx, boxX, boxY, boxW, boxH, 16, THEME.card, THEME.borderSoft, 1.5);

    const dCx = boxX + boxW * 0.5;
    const dCy = boxY + boxH * 0.5;
    const sep = 8 + Math.sin(state.time * 3) * 2;

    // Left split half of mini diamond
    ctx.save();
    ctx.translate(dCx - sep, dCy);
    ctx.rotate(-0.06);
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(0, 48);
    ctx.lineTo(-56, 0);
    ctx.closePath();
    ctx.fillStyle = THEME.coral;
    ctx.fill();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12px ' + FONT_FAMILY;
    ctx.fillText('50.0%', -24, 2);
    ctx.restore();

    // Right split half of mini diamond
    ctx.save();
    ctx.translate(dCx + sep, dCy);
    ctx.rotate(0.06);
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(56, 0);
    ctx.lineTo(0, 48);
    ctx.closePath();
    ctx.fillStyle = THEME.tealBright;
    ctx.fill();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12px ' + FONT_FAMILY;
    ctx.fillText('50.0%', 24, 2);
    ctx.restore();

    // Mini red anchor dots on opposite sides
    drawRedAnchorDot(ctx, dCx - 76, dCy - 26, state.time, false);
    drawRedAnchorDot(ctx, dCx + 76, dCy + 24, state.time, false);

    // Center dashed laser cut line
    ctx.beginPath();
    ctx.moveTo(dCx, boxY + 14);
    ctx.lineTo(dCx, boxY + boxH - 14);
    ctx.strokeStyle = THEME.crimson;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3 Crisp Rules Rows
    const rules = [
      {
        icon: '✂️',
        title: '一指划穿图形',
        desc: '按住拖动瞄准激光线，松手瞬间一刀两断'
      },
      {
        icon: '💎',
        title: '挑战 50.0% : 50.0%',
        desc: '误差 ≤ 0.3% 触发神级平分，关卡越后容差越严'
      },
      {
        icon: '🔴',
        title: '双红点隔离关 (Lv 4/7/10...)',
        desc: '单刀必须同时将两颗红点切分至刀线两侧'
      }
    ];

    let ry = boxY + boxH + 22;
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i];
      fillRoundRect(ctx, cx + 22, ry, cardW - 44, 62, 13, THEME.card, 'rgba(28,25,23,0.1)', 1.2);
      ctx.font = '700 20px ' + FONT_FAMILY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(r.icon, cx + 48, ry + 31);

      ctx.textAlign = 'left';
      ctx.fillStyle = THEME.ink;
      ctx.font = '800 14px ' + FONT_FAMILY;
      ctx.fillText(r.title, cx + 74, ry + 22);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 11.5px ' + FONT_FAMILY;
      ctx.fillText(r.desc, cx + 74, ry + 43);
      ry += 72;
    }

    drawButton(ctx, hitAreas, {
      id: 'modal_close_rules',
      x: cx + 24,
      y: cy + cardH - 72,
      w: cardW - 48,
      h: 52,
      radius: 15,
      fill: THEME.coral,
      color: '#FFFFFF',
      fontSize: 16.5,
      label: '知道了，开切！',
      shadow: 4
    });
  }

  function drawDailySummaryModal(ctx, state, safeTop, W, H) {
    const hitAreas = state.hitAreas;
    hitAreas.length = 0;

    const p = state.play;
    const summary = p && p.dailySummary;
    if (!summary) return;

    ctx.fillStyle = 'rgba(28, 25, 23, 0.62)';
    ctx.fillRect(0, 0, W, H);

    const cardW = 346;
    const cardH = 594;
    const cx = (W - cardW) * 0.5;
    const cy = Math.max(safeTop + 22, (H - cardH) * 0.5);

    drawBauhausCard(ctx, cx, cy, cardW, cardH, 22, THEME.paper, 6);

    // Title & Date
    ctx.fillStyle = THEME.ink;
    ctx.font = '900 22px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📐 每日五刀 · 精准战报', W * 0.5, cy + 34);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '700 12px ' + FONT_FAMILY;
    ctx.fillText(summary.dateKey + ' · 全球同题 5 刀挑战', W * 0.5, cy + 56);

    // Rank stamp pill
    fillRoundRect(ctx, W * 0.5 - 88, cy + 72, 176, 34, 17, '#ECFDF5', THEME.teal, 1.8);
    ctx.fillStyle = THEME.teal;
    ctx.font = '800 15px ' + FONT_FAMILY;
    ctx.fillText(summary.rankBadge, W * 0.5, cy + 90);

    // 2 Hero Metric Cards
    const mY = cy + 120;
    const mW = 148;
    const mH = 74;
    drawBauhausCard(ctx, cx + 20, mY, mW, mH, 14, THEME.card, 2);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11px ' + FONT_FAMILY;
    ctx.fillText('5刀累计总误差', cx + 20 + mW * 0.5, mY + 21);
    ctx.fillStyle = THEME.coralDeep;
    ctx.font = '900 24px ' + FONT_FAMILY;
    ctx.fillText(summary.totalError.toFixed(1) + '%', cx + 20 + mW * 0.5, mY + 49);

    drawBauhausCard(ctx, cx + cardW - 20 - mW, mY, mW, mH, 14, THEME.card, 2);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11px ' + FONT_FAMILY;
    ctx.fillText('平均精准度', cx + cardW - 20 - mW * 0.5, mY + 21);
    ctx.fillStyle = THEME.teal;
    ctx.font = '900 24px ' + FONT_FAMILY;
    ctx.fillText(summary.avgAccuracy.toFixed(1) + '%', cx + cardW - 20 - mW * 0.5, mY + 49);

    // 5-Cut Breakdown List
    let rowY = mY + 90;
    const rowW = cardW - 40;
    for (let i = 0; i < p.dailyResults.length; i++) {
      const r = p.dailyResults[i];
      fillRoundRect(ctx, cx + 20, rowY, rowW, 42, 11, THEME.card, 'rgba(28, 25, 23, 0.12)', 1.2);

      // Left: Cut index + Shape name
      ctx.textAlign = 'left';
      ctx.fillStyle = THEME.ink;
      ctx.font = '800 12.5px ' + FONT_FAMILY;
      ctx.fillText('#' + (i + 1) + ' ' + r.shapeName, cx + 32, rowY + 21);

      // Middle: Mini split bar + exact pcts
      const dispA = Math.round(r.pctA * 10) / 10;
      const dispB = Number((100 - dispA).toFixed(1));
      ctx.textAlign = 'center';
      ctx.fillStyle = THEME.inkMid;
      ctx.font = '700 12px ' + FONT_FAMILY;
      ctx.fillText(dispA.toFixed(1) + '% : ' + dispB.toFixed(1) + '%', cx + 196, rowY + 21);

      // Right: Emoji + error
      ctx.textAlign = 'right';
      ctx.fillStyle = r.error <= 0.3 ? THEME.teal : r.error <= 1.5 ? THEME.amber : THEME.inkSub;
      ctx.font = '800 12.5px ' + FONT_FAMILY;
      ctx.fillText(summary.emojis[i] + ' ±' + r.error.toFixed(1) + '%', cx + rowW + 8, rowY + 21);

      rowY += 48;
    }

    // Action Buttons
    const btnY = cy + cardH - 126;
    drawButton(ctx, hitAreas, {
      id: 'modal_daily_share',
      x: cx + 20,
      y: btnY,
      w: cardW - 40,
      h: 52,
      radius: 15,
      fill: THEME.coral,
      color: '#FFFFFF',
      fontSize: 16,
      label: '📤  分享今日精准战报',
      shadow: 4
    });

    const subW = (cardW - 50) * 0.5;
    drawButton(ctx, hitAreas, {
      id: 'modal_daily_replay',
      x: cx + 20,
      y: btnY + 62,
      w: subW,
      h: 46,
      radius: 13,
      fill: THEME.card,
      fontSize: 14,
      label: '↺ 再练一轮',
      shadow: 2
    });
    drawButton(ctx, hitAreas, {
      id: 'modal_daily_home',
      x: cx + 30 + subW,
      y: btnY + 62,
      w: subW,
      h: 46,
      radius: 13,
      fill: THEME.card,
      fontSize: 14,
      label: '🏠 返回主页',
      shadow: 2
    });
  }

  function drawToast(ctx, state, safeTop, W) {
    if (!state.toastMsg || state.toastTimer <= 0) return;
    const alpha = clamp(state.toastTimer * 2.2, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const tw = Math.min(W - 40, Math.max(190, state.toastMsg.length * 14 + 34));
    const th = 38;
    const tx = (W - tw) * 0.5;
    const ty = safeTop + 54;
    fillRoundRect(ctx, tx, ty, tw, th, 19, THEME.ink, '#FFFFFF', 1.6);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 13px ' + FONT_FAMILY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toastMsg, W * 0.5, ty + th * 0.5 + 0.5);
    ctx.restore();
  }

  function render(ctx, state, platform) {
    const W = platform.DESIGN_W;
    const H = platform.DESIGN_H;
    const safeTop = platform.getSafeTop();

    state.hitAreas.length = 0;

    drawPaperBackground(ctx, W, H);

    if (state.screen === 'home') {
      drawHomeScreen(ctx, state, safeTop, W, H);
    } else if (state.screen === 'play' && state.play) {
      drawPlayScreen(ctx, state, safeTop, W);
    }

    if (state.modal === 'rules') {
      drawRulesModal(ctx, state, safeTop, W, H);
    } else if (state.modal === 'daily_summary') {
      drawDailySummaryModal(ctx, state, safeTop, W, H);
    }

    drawToast(ctx, state, safeTop, W);
  }

  const exported = {
    THEME: THEME,
    render: render
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PerfectSlice = root.PerfectSlice || {};
    root.PerfectSlice.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
