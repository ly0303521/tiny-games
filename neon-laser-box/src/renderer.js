(function (root) {
  const THEME = {
    bg: '#070B14',
    bgTop: '#0E172A',
    surface: '#10182B',
    surfaceHi: '#17233D',
    surfaceBorder: 'rgba(56, 189, 248, 0.22)',
    borderDim: 'rgba(148, 163, 184, 0.16)',
    ink: '#F8FAFC',
    inkSub: '#94A3B8',
    inkMuted: '#64748B',
    cyan: '#38BDF8',
    ruby: '#FB7185',
    gold: '#FBBF24',
    mint: '#34D399',
    violet: '#A78BFA',
    white: '#FFFFFF'
  };

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex.charAt(0) !== '#') return 'rgba(56,189,248,' + alpha + ')';
    const clean = hex.slice(1);
    const r = parseInt(clean.slice(0, 2), 16) || 56;
    const g = parseInt(clean.slice(2, 4), 16) || 189;
    const b = parseInt(clean.slice(4, 6), 16) || 248;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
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

  function registerHit(hitAreas, id, x, y, w, h, data) {
    hitAreas.push({ id: id, x: x, y: y, w: w, h: h, data: data || null });
  }

  function drawButton(ctx, hitAreas, opts) {
    const x = opts.x;
    const y = opts.y;
    const w = opts.w;
    const h = opts.h;
    const r = opts.radius !== undefined ? opts.radius : 12;

    ctx.save();
    if (opts.glow) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = opts.glowBlur || 16;
      ctx.shadowOffsetY = 2;
    }
    fillRoundRect(ctx, x, y, w, h, r, opts.fill, opts.stroke, opts.lineWidth || 1.4);
    ctx.restore();

    ctx.fillStyle = opts.color || THEME.ink;
    ctx.font = (opts.bold ? '700 ' : '600 ') + (opts.fontSize || 14) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -7 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = opts.subcolor || THEME.inkSub;
      ctx.font = '500 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 10);
    }

    if (opts.id) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  // Multi-pass luminous neon laser beam segment
  function drawNeonSegment(ctx, x1, y1, x2, y2, color, time, widthScale) {
    const ws = widthScale || 1;
    const pulse = 0.92 + 0.08 * Math.sin((time || 0) * 7.5);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pass 1: Wide soft outer bloom
    ctx.strokeStyle = hexToRgba(color, 0.16 * pulse);
    ctx.lineWidth = 14 * ws;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Pass 2: Saturated inner halo
    ctx.strokeStyle = hexToRgba(color, 0.45 * pulse);
    ctx.lineWidth = 6.5 * ws;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Pass 3: White-hot laser core
    ctx.strokeStyle = '#F8FDFF';
    ctx.lineWidth = 2.4 * ws;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Pass 4: Traveling energy photon bead
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 18 && time !== undefined) {
      const t = ((time * 1.45) % 1 + 1) % 1;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px, py, 2.3 * ws, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Multi-pass polyline with progressive reveal (0..1)
  function drawNeonPolyline(ctx, pts, color, time, progress, widthScale) {
    if (!pts || pts.length < 2) return;
    const ws = widthScale || 0.85;
    const prog = progress === undefined ? 1 : Math.max(0, Math.min(1, progress));
    if (prog <= 0.001) return;

    // Compute total length
    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dy = pts[i + 1].y - pts[i].y;
      const l = Math.sqrt(dx * dx + dy * dy);
      segLens.push(l);
      totalLen += l;
    }
    if (totalLen <= 0.001) return;

    const targetLen = totalLen * prog;
    const clipped = [pts[0]];
    let acc = 0;
    for (let i = 0; i < segLens.length; i++) {
      const l = segLens[i];
      if (acc + l <= targetLen) {
        clipped.push(pts[i + 1]);
        acc += l;
      } else {
        const frac = l > 0 ? (targetLen - acc) / l : 0;
        clipped.push({
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * frac,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * frac
        });
        break;
      }
    }

    if (clipped.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    function strokePath(style, lw) {
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(clipped[0].x, clipped[0].y);
      for (let i = 1; i < clipped.length; i++) {
        ctx.lineTo(clipped[i].x, clipped[i].y);
      }
      ctx.stroke();
    }

    strokePath(hexToRgba(color, 0.18), 11 * ws);
    strokePath(hexToRgba(color, 0.52), 5.2 * ws);
    strokePath('#F8FDFF', 2.0 * ws);

    // Leading photon glow tip during reveal animation
    if (prog < 0.99) {
      const tip = clipped[clipped.length - 1];
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4 * ws, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBackground(ctx, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, 844);
    grad.addColorStop(0, '#0C1426');
    grad.addColorStop(0.45, THEME.bg);
    grad.addColorStop(1, '#050811');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 390, 844);

    // Subtle cyberpunk circuit grid
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.045)';
    ctx.lineWidth = 1;
    const pitch = 26;
    ctx.beginPath();
    for (let x = 0; x <= 390; x += pitch) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, 844);
    }
    for (let y = 0; y <= 844; y += pitch) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(390, y + 0.5);
    }
    ctx.stroke();

    // Subtle horizontal glowing scanline sweeping down slowly
    const scanY = ((time * 42) % 920) - 40;
    const scanGrad = ctx.createLinearGradient(0, scanY - 35, 0, scanY + 35);
    scanGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    scanGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.055)');
    scanGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = scanGrad;
    ctx.fillRect(0, scanY - 35, 390, 70);
    ctx.restore();
  }

  function drawDiamondCrystal(ctx, cx, cy, r, lit, color, time) {
    ctx.save();
    ctx.translate(cx, cy);
    const pulse = lit ? 1 + 0.07 * Math.sin(time * 6) : 1;

    if (lit) {
      // Expanding halo rings
      const ringPhase = (time * 1.1) % 1;
      ctx.strokeStyle = hexToRgba(color || THEME.gold, (1 - ringPhase) * 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.9 + ringPhase * 0.85), 0, Math.PI * 2);
      ctx.stroke();

      // Radial glow
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.45);
      glow.addColorStop(0, hexToRgba('#FEF08A', 0.65));
      glow.addColorStop(0.5, hexToRgba(color || THEME.cyan, 0.35));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(pulse, pulse);

    // Outer diamond facet
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.82, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.82, 0);
    ctx.closePath();

    if (lit) {
      const cg = ctx.createLinearGradient(-r, -r, r, r);
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.45, '#FDE047');
      cg.addColorStop(1, color || THEME.cyan);
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Inner facet core
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.48);
    ctx.lineTo(r * 0.4, 0);
    ctx.lineTo(0, r * 0.48);
    ctx.lineTo(-r * 0.4, 0);
    ctx.closePath();
    ctx.fillStyle = lit ? 'rgba(255,255,255,0.85)' : 'rgba(56,189,248,0.22)';
    ctx.fill();

    // Sparkle glints when lit
    if (lit) {
      for (let i = 0; i < 4; i++) {
        const a = time * 1.8 + (i * Math.PI) / 2;
        const dist = r * 1.05;
        const sx = Math.cos(a) * dist;
        const sy = Math.sin(a) * dist;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawQuantumAtom(ctx, cx, cy, r, color, time, badge) {
    ctx.save();
    ctx.translate(cx, cy);
    const col = color || THEME.violet;

    // Soft core aura
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.25);
    glow.addColorStop(0, hexToRgba(col, 0.55));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // 2 tilted orbital rings
    ctx.strokeStyle = hexToRgba(col, 0.8);
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI * 0.5 + Math.PI * 0.25 + (time || 0) * (i === 0 ? 0.9 : -0.7));
      ctx.scale(1, 0.44);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Nucleus
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (badge) {
      ctx.fillStyle = badge.bg;
      ctx.beginPath();
      ctx.arc(r * 0.68, -r * 0.68, Math.max(6.5, r * 0.44), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#070B14';
      ctx.font = '800 ' + Math.round(Math.max(9, r * 0.56)) + 'px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge.text, r * 0.68, -r * 0.66);
    }

    ctx.restore();
  }

  function drawEmitter(ctx, cx, cy, cellSize, dir, color, time) {
    ctx.save();
    ctx.translate(cx, cy);
    let rot = 0;
    if (dir === 'R') rot = 0;
    else if (dir === 'D') rot = Math.PI * 0.5;
    else if (dir === 'L') rot = Math.PI;
    else if (dir === 'U') rot = -Math.PI * 0.5;
    ctx.rotate(rot);

    const s = cellSize * 0.36;
    // Metallic emitter casing
    fillRoundRect(ctx, -s, -s * 0.85, s * 1.65, s * 1.7, 7, '#1B2844', hexToRgba(color, 0.85), 1.8);

    // Focusing nozzle barrel
    fillRoundRect(ctx, s * 0.35, -s * 0.42, s * 0.72, s * 0.84, 3, '#26385C', color, 1.3);

    // Pulsing lens core
    const pulse = 0.82 + 0.18 * Math.sin(time * 7);
    ctx.fillStyle = color;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(-s * 0.15, 0, s * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-s * 0.15, 0, s * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMirrorOrSplitter(ctx, cx, cy, cellSize, cell, visualAngle, time) {
    ctx.save();
    ctx.translate(cx, cy);

    const isSplitter = cell.type === 'splitter';
    const half = cellSize * 0.37;

    // Subtle interactive socket plate
    ctx.fillStyle = isSplitter ? 'rgba(167, 139, 250, 0.08)' : 'rgba(56, 189, 248, 0.06)';
    ctx.strokeStyle = cell.locked
      ? 'rgba(251, 191, 36, 0.65)'
      : isSplitter
        ? 'rgba(167, 139, 250, 0.32)'
        : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = cell.locked ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(visualAngle);

    if (isSplitter) {
      // Iridescent semi-silvered prism blade
      ctx.save();
      ctx.shadowColor = THEME.violet;
      ctx.shadowBlur = 12;
      fillRoundRect(ctx, -half, -5, half * 2, 10, 5, 'rgba(167, 139, 250, 0.35)', '#E9D5FF', 1.7);
      ctx.restore();

      // Inner crystal refractive core line
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      if (ctx.setLineDash) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(-half + 4, 0);
      ctx.lineTo(half - 4, 0);
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);

      // Small prism diamond center
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // Sleek 45-degree metallic neon mirror blade
      ctx.save();
      ctx.shadowColor = cell.locked ? THEME.gold : THEME.cyan;
      ctx.shadowBlur = 10;
      fillRoundRect(ctx, -half, -4.5, half * 2, 9, 4.5, '#1E293B', cell.locked ? THEME.gold : '#7DD3FC', 1.8);
      ctx.restore();

      // Bright mirror reflective strip
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-half + 5, 0);
      ctx.lineTo(half - 5, 0);
      ctx.stroke();

      // End caps
      ctx.fillStyle = cell.locked ? THEME.gold : THEME.cyan;
      ctx.beginPath();
      ctx.arc(-half + 2, 0, 2.8, 0, Math.PI * 2);
      ctx.arc(half - 2, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Locked hint pin badge
    if (cell.locked) {
      ctx.save();
      const bx = cx + cellSize * 0.31;
      const by = cy - cellSize * 0.31;
      ctx.fillStyle = THEME.gold;
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#070B14';
      ctx.font = '800 9px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', bx, by + 0.5);
      ctx.restore();
    }
  }

  function drawWall(ctx, x, y, size) {
    const pad = 4;
    const w = size - pad * 2;
    fillRoundRect(ctx, x + pad, y + pad, w, w, 7, '#11192B', 'rgba(100, 116, 139, 0.42)', 1.3);
    // Subtle dark metallic diagonal hatch
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + pad + 6, y + size - pad - 6);
    ctx.lineTo(x + size - pad - 6, y + pad + 6);
    ctx.moveTo(x + pad + 6, y + pad + 6);
    ctx.lineTo(x + size - pad - 6, y + size - pad - 6);
    ctx.stroke();
    ctx.restore();
  }

  function drawCornerBrackets(ctx, x, y, w, h, color) {
    const len = 14;
    ctx.save();
    ctx.strokeStyle = color || THEME.cyan;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // TL
    ctx.moveTo(x, y + len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + len, y);
    // TR
    ctx.moveTo(x + w - len, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + len);
    // BR
    ctx.moveTo(x + w, y + h - len);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - len, y + h);
    // BL
    ctx.moveTo(x + len, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h - len);
    ctx.stroke();
    ctx.restore();
  }

  function renderHome(ctx, state, safeTop, hitAreas) {
    const top = Math.max(safeTop, 30);
    const time = state.time;

    // Sound pill top-left
    drawButton(ctx, hitAreas, {
      id: 'toggle-sound',
      x: 18,
      y: top,
      w: 76,
      h: 32,
      radius: 16,
      fill: 'rgba(16, 24, 43, 0.85)',
      stroke: THEME.surfaceBorder,
      label: state.soundEnabled ? '🔊 音效' : '🔇 静音',
      fontSize: 12,
      color: THEME.inkSub
    });

    // Subtle tech tag top-right (left of WeChat capsule area if safeTop high, or aligned right)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.font = '700 10px "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEON OPTICS · QUANTUM LAB', 372, top + 16);

    // Live Animated Neon Hero Stage
    const heroY = top + 46;
    const heroH = 172;
    fillRoundRect(ctx, 18, heroY, 354, heroH, 20, 'rgba(13, 21, 38, 0.92)', 'rgba(56, 189, 248, 0.3)', 1.5);
    drawCornerBrackets(ctx, 22, heroY + 4, 346, heroH - 8, 'rgba(56, 189, 248, 0.55)');

    // Decorative live laser refraction scene inside hero card
    const sx = 54;
    const sy = heroY + 42;
    const m1x = 136;
    const m1y = sy;
    const m2x = 136;
    const m2y = heroY + 114;
    const crx = 224;
    const cry = m2y;
    const atx = 322;
    const aty = heroY + 58;

    drawNeonSegment(ctx, sx, sy, m1x, m1y, THEME.cyan, time, 0.8);
    drawNeonSegment(ctx, m1x, m1y, m2x, m2y, THEME.cyan, time + 0.3, 0.8);
    drawNeonSegment(ctx, m2x, m2y, crx, cry, THEME.cyan, time + 0.6, 0.8);
    drawNeonSegment(ctx, m1x, m1y, 265, sy, THEME.ruby, time + 0.2, 0.65);

    // Mini emitter + mirror + splitter + crystal + atom
    drawEmitter(ctx, sx, sy, 36, 'R', THEME.cyan, time);
    drawMirrorOrSplitter(ctx, m1x, m1y, 34, { type: 'splitter', locked: false }, Math.PI * 0.25, time);
    drawMirrorOrSplitter(ctx, m2x, m2y, 34, { type: 'mirror', locked: false }, Math.PI * 0.25, time);
    drawDiamondCrystal(ctx, crx, cry, 13, true, THEME.cyan, time);
    drawQuantumAtom(ctx, atx, aty, 17, THEME.violet, time);

    // Hero Title Overlay
    ctx.save();
    ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = THEME.ink;
    ctx.font = '800 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('暗盒激光 · 霓虹光路', 195, heroY + 80);
    ctx.restore();

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '600 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('双模式极简光学解谜  ·  反射与暗盒量子推理', 195, heroY + 148);

    // --- MODE 1 CARD: 🪞 霓虹折射 (Optics) ---
    const c1Y = heroY + heroH + 16;
    const c1H = 148;
    fillRoundRect(ctx, 18, c1Y, 354, c1H, 18, 'rgba(16, 25, 45, 0.94)', 'rgba(56, 189, 248, 0.42)', 1.5);

    // Mode 1 Header
    ctx.fillStyle = THEME.cyan;
    ctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('🪞 霓虹折射 · 光学迷宫', 34, c1Y + 28);

    // Level pill
    fillRoundRect(ctx, 272, c1Y + 15, 86, 24, 12, 'rgba(56, 189, 248, 0.16)', 'rgba(56, 189, 248, 0.45)', 1);
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('第 ' + (state.stats.opticsLevel || 1) + ' 关', 315, c1Y + 27.5);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('旋转镜面与分光棱镜，同时点亮全部能量晶体', 34, c1Y + 56);

    const opticsDailyDone = Boolean(state.stats.opticsDailyDone && state.stats.opticsDailyDone[state.todayKey]);
    drawButton(ctx, hitAreas, {
      id: 'start-optics',
      x: 34,
      y: c1Y + 78,
      w: 194,
      h: 52,
      radius: 14,
      fill: '#0284C7',
      stroke: '#7DD3FC',
      glow: 'rgba(56, 189, 248, 0.45)',
      label: '▶ 开始闯关',
      sublabel: 'Lv.' + (state.stats.opticsLevel || 1) + ' · 5×5 ~ 7×7 迷宫',
      subcolor: '#E0F2FE',
      bold: true,
      fontSize: 15
    });

    drawButton(ctx, hitAreas, {
      id: 'start-optics-daily',
      x: 238,
      y: c1Y + 78,
      w: 118,
      h: 52,
      radius: 14,
      fill: opticsDailyDone ? 'rgba(52, 211, 153, 0.18)' : 'rgba(56, 189, 248, 0.14)',
      stroke: opticsDailyDone ? THEME.mint : 'rgba(56, 189, 248, 0.5)',
      label: opticsDailyDone ? '✓ 今日光路' : '📅 今日光路',
      sublabel: opticsDailyDone ? '已通关 · 可重玩' : state.todayKey.slice(5),
      subcolor: opticsDailyDone ? '#A7F3D0' : '#BAE6FD',
      color: opticsDailyDone ? THEME.mint : THEME.ink,
      bold: true,
      fontSize: 13
    });

    // --- MODE 2 CARD: ⚛️ 暗盒探秘 (Black Box) ---
    const c2Y = c1Y + c1H + 14;
    const c2H = 166;
    fillRoundRect(ctx, 18, c2Y, 354, c2H, 18, 'rgba(20, 18, 42, 0.94)', 'rgba(167, 139, 250, 0.45)', 1.5);

    ctx.fillStyle = '#C4B5FD';
    ctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('⚛️ 暗盒探秘 · 量子推理', 34, c2Y + 28);

    fillRoundRect(ctx, 272, c2Y + 15, 86, 24, 12, 'rgba(167, 139, 250, 0.18)', 'rgba(167, 139, 250, 0.48)', 1);
    ctx.fillStyle = '#DDD6FE';
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('经典黑盒物理', 315, c2Y + 27.5);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('发射边缘探针激光，凭吸收/反射/偏转推演隐藏原子', 34, c2Y + 55);

    const bbDailyDone = Boolean(state.stats.bbDailyDone && state.stats.bbDailyDone[state.todayKey]);
    drawButton(ctx, hitAreas, {
      id: 'start-bb-daily',
      x: 34,
      y: c2Y + 72,
      w: 322,
      h: 42,
      radius: 13,
      fill: bbDailyDone ? 'rgba(52, 211, 153, 0.22)' : '#6D28D9',
      stroke: bbDailyDone ? THEME.mint : '#C4B5FD',
      glow: bbDailyDone ? 'rgba(52, 211, 153, 0.35)' : 'rgba(139, 92, 246, 0.45)',
      label: bbDailyDone ? '✓ 今日暗盒 (8×8 · 4原子) · 再挑战' : '📅 今日暗盒 · 8×8 标准 (4原子)',
      bold: true,
      fontSize: 14,
      color: THEME.white
    });

    drawButton(ctx, hitAreas, {
      id: 'start-bb-6',
      x: 34,
      y: c2Y + 120,
      w: 155,
      h: 34,
      radius: 11,
      fill: 'rgba(167, 139, 250, 0.14)',
      stroke: 'rgba(167, 139, 250, 0.42)',
      label: '6×6 入门 (3原子)',
      fontSize: 12,
      color: '#E9D5FF'
    });

    drawButton(ctx, hitAreas, {
      id: 'start-bb-8',
      x: 201,
      y: c2Y + 120,
      w: 155,
      h: 34,
      radius: 11,
      fill: 'rgba(251, 113, 133, 0.14)',
      stroke: 'rgba(251, 113, 133, 0.42)',
      label: '8×8 无尽 (4原子)',
      fontSize: 12,
      color: '#FECDD3'
    });

    // --- BOTTOM STATS STRIP ---
    const stY = c2Y + c2H + 14;
    fillRoundRect(ctx, 18, stY, 354, 62, 16, 'rgba(16, 24, 43, 0.85)', THEME.borderDim, 1.2);
    const dailyCount = (opticsDailyDone ? 1 : 0) + (bbDailyDone ? 1 : 0);
    const items = [
      { val: String(state.stats.opticsCleared || 0), lbl: '光路通关', col: THEME.cyan },
      { val: String(state.stats.bbPerfect || 0), lbl: '完美破译暗盒', col: THEME.violet },
      { val: dailyCount + '/2', lbl: '今日双挑战', col: dailyCount === 2 ? THEME.mint : THEME.gold }
    ];
    for (let i = 0; i < items.length; i++) {
      const cx = 18 + (354 / 3) * (i + 0.5);
      ctx.fillStyle = items[i].col;
      ctx.font = '800 18px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(items[i].val, cx, stY + 23);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11px "PingFang SC", sans-serif';
      ctx.fillText(items[i].lbl, cx, stY + 45);
      if (i < 2) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.beginPath();
        ctx.moveTo(18 + (354 / 3) * (i + 1), stY + 14);
        ctx.lineTo(18 + (354 / 3) * (i + 1), stY + 48);
        ctx.stroke();
      }
    }
  }

  function renderTopHud(ctx, hitAreas, safeTop, titleText, accentColor, soundEnabled) {
    const y = Math.max(safeTop, 14);
    drawButton(ctx, hitAreas, {
      id: 'go-home',
      x: 16,
      y: y,
      w: 66,
      h: 34,
      radius: 17,
      fill: 'rgba(16, 24, 43, 0.9)',
      stroke: THEME.surfaceBorder,
      label: '‹ 大厅',
      fontSize: 13,
      color: THEME.ink
    });

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, 195, y + 17);

    // Subtle neon accent underline under title
    ctx.fillStyle = accentColor || THEME.cyan;
    ctx.fillRect(165, y + 32, 60, 2);

    drawButton(ctx, hitAreas, {
      id: 'open-rules',
      x: 298,
      y: y,
      w: 34,
      h: 34,
      radius: 17,
      fill: 'rgba(16, 24, 43, 0.9)',
      stroke: 'rgba(56, 189, 248, 0.4)',
      label: '?',
      bold: true,
      fontSize: 15,
      color: THEME.cyan
    });

    drawButton(ctx, hitAreas, {
      id: 'toggle-sound',
      x: 340,
      y: y,
      w: 34,
      h: 34,
      radius: 17,
      fill: 'rgba(16, 24, 43, 0.9)',
      stroke: THEME.borderDim,
      label: soundEnabled ? '🔊' : '🔇',
      fontSize: 14,
      color: THEME.ink
    });

    return y + 44;
  }

  function renderOptics(ctx, state, safeTop, hitAreas) {
    const op = state.optics;
    if (!op) return;
    const lv = op.level;
    const tr = op.trace;
    const time = state.time;

    const title = lv.isDaily
      ? '📅 今日光路 · ' + lv.rows + '×' + lv.cols
      : '第 ' + lv.levelNum + ' 关 · ' + lv.title;
    const hudBottom = renderTopHud(ctx, hitAreas, safeTop, title, THEME.cyan, state.soundEnabled);

    // Telemetry pill strip
    const barY = hudBottom + 8;
    fillRoundRect(ctx, 18, barY, 354, 44, 14, 'rgba(16, 24, 43, 0.88)', THEME.surfaceBorder, 1.2);
    const allLit = tr.solved;
    const pills = [
      { label: '💎 晶体', val: tr.litCount + '/' + tr.totalTargets, col: allLit ? THEME.mint : THEME.gold },
      { label: '↻ 旋转', val: String(op.moves), col: THEME.cyan },
      { label: '⏱ 用时', val: formatTime(op.elapsed), col: THEME.ink }
    ];
    for (let i = 0; i < 3; i++) {
      const cx = 18 + (354 / 3) * (i + 0.5);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 10px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pills[i].label, cx, barY + 14);
      ctx.fillStyle = pills[i].col;
      ctx.font = '800 14px "PingFang SC", sans-serif';
      ctx.fillText(pills[i].val, cx, barY + 31);
    }

    // Board container
    const boardX = 18;
    const boardY = barY + 56;
    const boardSize = 354;
    const pad = 10;
    const innerSize = boardSize - pad * 2;
    const cellSize = innerSize / lv.cols;
    const ox = boardX + pad;
    const oy = boardY + pad;

    fillRoundRect(ctx, boardX, boardY, boardSize, boardSize, 18, 'rgba(9, 14, 27, 0.96)', allLit ? THEME.mint : 'rgba(56, 189, 248, 0.35)', 1.8);
    drawCornerBrackets(ctx, boardX + 3, boardY + 3, boardSize - 6, boardSize - 6, allLit ? THEME.mint : 'rgba(56, 189, 248, 0.65)');

    // Grid cells
    for (let r = 0; r < lv.rows; r++) {
      for (let c = 0; c < lv.cols; c++) {
        const cx = ox + c * cellSize;
        const cy = oy + r * cellSize;
        fillRoundRect(ctx, cx + 2, cy + 2, cellSize - 4, cellSize - 4, 8, 'rgba(18, 28, 48, 0.55)', 'rgba(56, 189, 248, 0.08)', 1);

        const cell = lv.grid[r][c];
        if (cell && cell.type === 'wall') {
          drawWall(ctx, cx, cy, cellSize);
        }
        if (cell && (cell.type === 'mirror' || cell.type === 'splitter')) {
          registerHit(hitAreas, 'optics-cell', cx, cy, cellSize, cellSize, { r: r, c: c });
        }
      }
    }

    // Multi-pass luminous laser beams!
    for (let i = 0; i < tr.segments.length; i++) {
      const seg = tr.segments[i];
      drawNeonSegment(
        ctx,
        ox + seg.x1 * cellSize,
        oy + seg.y1 * cellSize,
        ox + seg.x2 * cellSize,
        oy + seg.y2 * cellSize,
        seg.color,
        time + i * 0.13,
        1
      );
    }

    // Sparks at reflection/split/absorb points
    for (let i = 0; i < tr.sparks.length; i++) {
      const sp = tr.sparks[i];
      const spx = ox + sp.x * cellSize;
      const spy = oy + sp.y * cellSize;
      const rad = sp.kind === 'split' ? 7 : 5;
      const g = ctx.createRadialGradient(spx, spy, 1, spx, spy, rad * 1.8);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.5, hexToRgba(sp.color, 0.7));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(spx, spy, rad * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Optical components on top of laser beams
    for (let r = 0; r < lv.rows; r++) {
      for (let c = 0; c < lv.cols; c++) {
        const cell = lv.grid[r][c];
        if (!cell || cell.type === 'wall') continue;
        const cx = ox + (c + 0.5) * cellSize;
        const cy = oy + (r + 0.5) * cellSize;

        if (cell.type === 'emitter') {
          drawEmitter(ctx, cx, cy, cellSize, cell.dir, cell.color, time);
        } else if (cell.type === 'mirror' || cell.type === 'splitter') {
          const targetAngle = cell.orient === '/' ? -Math.PI * 0.25 : Math.PI * 0.25;
          const visualAngle =
            op.opticAngles[cell.id] !== undefined ? op.opticAngles[cell.id] : targetAngle;
          drawMirrorOrSplitter(ctx, cx, cy, cellSize, cell, visualAngle, time);
        } else if (cell.type === 'target') {
          const litColor = tr.litTargetIds[cell.id];
          drawDiamondCrystal(ctx, cx, cy, cellSize * 0.3, Boolean(litColor), litColor || THEME.cyan, time);
        }
      }
    }

    // Tip caption
    const capY = boardY + boardSize + 18;
    ctx.fillStyle = lv.hasSplitter ? '#C4B5FD' : THEME.inkSub;
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      lv.hasSplitter
        ? '点击镜面/紫色棱镜旋转角度 · 棱镜可同时穿透并 90° 折射'
        : '点击镜面切换 / 与 \\ 角度 · 点亮全部晶体即可通关',
      195,
      capY
    );

    // Bottom Dock
    const dockY = capY + 20;
    const freeHint = op.freeHints > 0;
    drawButton(ctx, hitAreas, {
      id: 'optics-hint',
      x: 18,
      y: dockY,
      w: 112,
      h: 56,
      radius: 14,
      fill: freeHint ? 'rgba(251, 191, 36, 0.16)' : 'rgba(167, 139, 250, 0.14)',
      stroke: freeHint ? THEME.gold : THEME.violet,
      label: '💡 提示',
      sublabel: freeHint ? '免费 ×' + op.freeHints : '激励视频解锁',
      color: freeHint ? '#FDE68A' : '#DDD6FE',
      subcolor: freeHint ? '#FCD34D' : '#C4B5FD',
      bold: true,
      fontSize: 14
    });

    drawButton(ctx, hitAreas, {
      id: 'optics-reset',
      x: 139,
      y: dockY,
      w: 112,
      h: 56,
      radius: 14,
      fill: 'rgba(16, 24, 43, 0.9)',
      stroke: THEME.surfaceBorder,
      label: '↺ 重置',
      sublabel: '恢复初始角度',
      color: THEME.ink,
      subcolor: THEME.inkSub,
      bold: true,
      fontSize: 14
    });

    drawButton(ctx, hitAreas, {
      id: 'switch-to-bb',
      x: 260,
      y: dockY,
      w: 112,
      h: 56,
      radius: 14,
      fill: 'rgba(109, 40, 217, 0.22)',
      stroke: 'rgba(167, 139, 250, 0.5)',
      label: '⚛️ 暗盒模式',
      sublabel: '切换经典推理',
      color: '#DDD6FE',
      subcolor: '#A78BFA',
      bold: true,
      fontSize: 13
    });
  }

  function drawRimPort(ctx, hitAreas, x, y, size, portId, side, portRes, isHighlight, revealed) {
    const pad = 2.5;
    const bx = x + pad;
    const by = y + pad;
    const bw = size - pad * 2;
    const bh = size - pad * 2;

    if (!revealed) {
      registerHit(hitAreas, 'bb-port', x, y, size, size, { portId: portId });
    }

    if (portRes) {
      ctx.save();
      if (isHighlight) {
        ctx.shadowColor = portRes.color;
        ctx.shadowBlur = 14;
      }
      fillRoundRect(
        ctx,
        bx,
        by,
        bw,
        bh,
        7,
        hexToRgba(portRes.color, isHighlight ? 0.96 : 0.86),
        isHighlight ? '#FFFFFF' : portRes.color,
        isHighlight ? 2 : 1.2
      );
      ctx.restore();

      ctx.fillStyle = portRes.outcome === 'H' ? '#FFFFFF' : '#070B14';
      ctx.font = '800 ' + (size >= 40 ? 15 : 13) + 'px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(portRes.label, x + size * 0.5, y + size * 0.5 + 0.5);
    } else {
      fillRoundRect(ctx, bx, by, bw, bh, 7, 'rgba(17, 26, 46, 0.92)', 'rgba(56, 189, 248, 0.28)', 1.1);
      // Small directional laser arrow pointing into the chamber
      ctx.save();
      ctx.translate(x + size * 0.5, y + size * 0.5);
      let rot = 0;
      if (side === 'T') rot = Math.PI * 0.5;
      else if (side === 'B') rot = -Math.PI * 0.5;
      else if (side === 'L') rot = 0;
      else if (side === 'R') rot = Math.PI;
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.65)';
      ctx.beginPath();
      ctx.moveTo(4.5, 0);
      ctx.lineTo(-3.5, -4);
      ctx.lineTo(-3.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function renderBlackBox(ctx, state, safeTop, hitAreas) {
    const bb = state.blackbox;
    if (!bb) return;
    const sess = bb.session;
    const time = state.time;

    const title = sess.isDaily
      ? '📅 今日暗盒 · ' + sess.size + '×' + sess.size
      : '⚛️ 暗盒探秘 · ' + sess.size + '×' + sess.size;
    const hudBottom = renderTopHud(ctx, hitAreas, safeTop, title, THEME.violet, state.soundEnabled);

    // Telemetry strip
    const barY = hudBottom + 6;
    const placedCount = bb.placedCount;
    const readyToVerify = placedCount === sess.atomCount;

    fillRoundRect(ctx, 18, barY, 354, 42, 13, 'rgba(18, 22, 43, 0.9)', 'rgba(167, 139, 250, 0.3)', 1.2);
    const pills = [
      { label: '📡 探测次数', val: String(sess.probeCount), col: THEME.cyan },
      { label: '⚛️ 猜测原子', val: placedCount + '/' + sess.atomCount, col: readyToVerify ? THEME.mint : THEME.violet },
      { label: '⏱ 用时', val: formatTime(bb.elapsed), col: THEME.ink }
    ];
    for (let i = 0; i < 3; i++) {
      const cx = 18 + (354 / 3) * (i + 0.5);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 10px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pills[i].label, cx, barY + 13);
      ctx.fillStyle = pills[i].col;
      ctx.font = '800 14px "PingFang SC", sans-serif';
      ctx.fillText(pills[i].val, cx, barY + 30);
    }

    // Chamber + Rim Geometry
    const N = sess.size;
    const cellSize = N === 6 ? 44 : 36;
    const totalW = (N + 2) * cellSize;
    const boardX = Math.round((390 - totalW) * 0.5);
    const boardY = barY + 50;
    const chamberX = boardX + cellSize;
    const chamberY = boardY + cellSize;
    const chamberW = N * cellSize;

    // Outer frame glow
    fillRoundRect(
      ctx,
      boardX - 4,
      boardY - 4,
      totalW + 8,
      totalW + 8,
      16,
      'rgba(8, 12, 24, 0.95)',
      sess.revealed ? 'rgba(52, 211, 153, 0.48)' : 'rgba(167, 139, 250, 0.35)',
      1.6
    );

    // 4 Corner accent tiles
    const corners = [
      { x: boardX, y: boardY },
      { x: boardX + (N + 1) * cellSize, y: boardY },
      { x: boardX, y: boardY + (N + 1) * cellSize },
      { x: boardX + (N + 1) * cellSize, y: boardY + (N + 1) * cellSize }
    ];
    for (let i = 0; i < 4; i++) {
      fillRoundRect(ctx, corners[i].x + 5, corners[i].y + 5, cellSize - 10, cellSize - 10, 6, 'rgba(30, 41, 59, 0.35)', 'rgba(148, 163, 184, 0.14)', 1);
    }

    // Draw all 4*N Rim Ports
    const hlPorts = bb.highlightPorts || {};
    for (let i = 0; i < N; i++) {
      const tId = 'T' + i;
      const bId = 'B' + i;
      const lId = 'L' + i;
      const rId = 'R' + i;
      drawRimPort(ctx, hitAreas, chamberX + i * cellSize, boardY, cellSize, tId, 'T', sess.portResults[tId], Boolean(hlPorts[tId]), sess.revealed);
      drawRimPort(ctx, hitAreas, chamberX + i * cellSize, chamberY + chamberW, cellSize, bId, 'B', sess.portResults[bId], Boolean(hlPorts[bId]), sess.revealed);
      drawRimPort(ctx, hitAreas, boardX, chamberY + i * cellSize, cellSize, lId, 'L', sess.portResults[lId], Boolean(hlPorts[lId]), sess.revealed);
      drawRimPort(ctx, hitAreas, chamberX + chamberW, chamberY + i * cellSize, cellSize, rId, 'R', sess.portResults[rId], Boolean(hlPorts[rId]), sess.revealed);
    }

    // Dark Obsidian Inner Chamber
    fillRoundRect(ctx, chamberX, chamberY, chamberW, chamberW, 8, '#050812', 'rgba(167, 139, 250, 0.5)', 1.6);

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const cx = chamberX + c * cellSize;
        const cy = chamberY + r * cellSize;
        const mark = sess.marks[r][c];
        fillRoundRect(
          ctx,
          cx + 1.5,
          cy + 1.5,
          cellSize - 3,
          cellSize - 3,
          5,
          mark === 1 && !sess.revealed ? 'rgba(139, 92, 246, 0.16)' : 'rgba(15, 23, 42, 0.6)',
          'rgba(148, 163, 184, 0.11)',
          1
        );

        if (!sess.revealed) {
          registerHit(hitAreas, 'bb-cell', cx, cy, cellSize, cellSize, { r: r, c: c });
          if (mark === 1) {
            drawQuantumAtom(ctx, cx + cellSize * 0.5, cy + cellSize * 0.5, cellSize * 0.34, THEME.cyan, time);
          } else if (mark === 2) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.58)';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            const m = cellSize * 0.28;
            ctx.beginPath();
            ctx.moveTo(cx + m, cy + m);
            ctx.lineTo(cx + cellSize - m, cy + cellSize - m);
            ctx.moveTo(cx + cellSize - m, cy + m);
            ctx.lineTo(cx + m, cy + cellSize - m);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
            ctx.beginPath();
            ctx.arc(cx + cellSize * 0.5, cy + cellSize * 0.5, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // REVEAL NEON LIGHT SHOW!
    if (sess.revealed && sess.result) {
      const totalProbes = sess.probes.length;
      const revProg = bb.revealProgress;

      for (let i = 0; i < totalProbes; i++) {
        const probe = sess.probes[i];
        const pts = [];
        for (let p = 0; p < probe.path.length; p++) {
          pts.push({
            x: chamberX + probe.path[p].x * cellSize,
            y: chamberY + probe.path[p].y * cellSize
          });
        }
        // Staggered wave reveal across all fired beams
        const startAt = totalProbes > 1 ? (i / totalProbes) * 0.45 : 0;
        const localProg = Math.max(0, Math.min(1, (revProg - startAt) / 0.55));
        drawNeonPolyline(ctx, pts, probe.color, time, localProg, N === 8 ? 0.72 : 0.85);
      }

      // Draw revealed atoms & verdict badges
      const res = sess.result;
      for (let i = 0; i < res.hits.length; i++) {
        const h = res.hits[i];
        drawQuantumAtom(
          ctx,
          chamberX + (h.c + 0.5) * cellSize,
          chamberY + (h.r + 0.5) * cellSize,
          cellSize * 0.36,
          THEME.mint,
          time,
          { text: '✓', bg: THEME.mint }
        );
      }
      for (let i = 0; i < res.missed.length; i++) {
        const m = res.missed[i];
        drawQuantumAtom(
          ctx,
          chamberX + (m.c + 0.5) * cellSize,
          chamberY + (m.r + 0.5) * cellSize,
          cellSize * 0.36,
          THEME.ruby,
          time,
          { text: '!', bg: THEME.ruby }
        );
      }
      for (let i = 0; i < res.falseGuesses.length; i++) {
        const fg = res.falseGuesses[i];
        const fx = chamberX + (fg.c + 0.5) * cellSize;
        const fy = chamberY + (fg.r + 0.5) * cellSize;
        ctx.save();
        ctx.strokeStyle = THEME.gold;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(fx, fy, cellSize * 0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = THEME.gold;
        ctx.font = '800 14px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✗', fx, fy + 0.5);
        ctx.restore();
      }
    }

    // Legend Strip
    const legY = boardY + totalW + 18;
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      sess.revealed
        ? '✓ 命中原子   ·   ! 遗漏原子   ·   ✗ 误判位置   ·   全光路已回放'
        : '🔴 H 吸收   ·   🟡 R 反射   ·   🌈 1↔1 偏转配对   ·   双击/右键标 ×',
      195,
      legY
    );

    // Bottom Dock
    const dockY = legY + 18;
    if (!sess.revealed) {
      const isMarkMode = bb.toolMode === 'mark';
      drawButton(ctx, hitAreas, {
        id: 'bb-toggle-tool',
        x: 16,
        y: dockY,
        w: 122,
        h: 42,
        radius: 12,
        fill: isMarkMode ? 'rgba(56, 189, 248, 0.2)' : 'rgba(167, 139, 250, 0.22)',
        stroke: isMarkMode ? THEME.cyan : THEME.violet,
        label: isMarkMode ? '× 排除模式' : '⚛️ 猜测模式',
        fontSize: 12,
        bold: true,
        color: THEME.ink
      });

      const hasFreeHint = bb.freeHints > 0;
      drawButton(ctx, hitAreas, {
        id: 'bb-hint',
        x: 146,
        y: dockY,
        w: 112,
        h: 42,
        radius: 12,
        fill: 'rgba(251, 191, 36, 0.14)',
        stroke: 'rgba(251, 191, 36, 0.55)',
        label: hasFreeHint ? '💡 提示(1)' : '💡 视频提示',
        fontSize: 12,
        bold: true,
        color: '#FDE68A'
      });

      drawButton(ctx, hitAreas, {
        id: 'bb-clear',
        x: 266,
        y: dockY,
        w: 108,
        h: 42,
        radius: 12,
        fill: 'rgba(16, 24, 43, 0.9)',
        stroke: THEME.borderDim,
        label: '↺ 清标记',
        fontSize: 12,
        color: THEME.inkSub
      });

      const remain = Math.max(0, sess.atomCount - placedCount);
      drawButton(ctx, hitAreas, {
        id: 'bb-verify',
        x: 16,
        y: dockY + 50,
        w: 358,
        h: 50,
        radius: 14,
        fill: readyToVerify ? '#059669' : 'rgba(30, 41, 59, 0.85)',
        stroke: readyToVerify ? '#6EE7B7' : 'rgba(148, 163, 184, 0.28)',
        glow: readyToVerify ? 'rgba(52, 211, 153, 0.5)' : null,
        label: readyToVerify ? '⚡ 揭晓验证 · 开启霓虹光路回放' : '再放置 ' + remain + ' 个 ⚛️ 原子即可揭晓验证',
        fontSize: readyToVerify ? 15 : 13,
        bold: true,
        color: readyToVerify ? THEME.white : THEME.inkSub
      });
    } else {
      drawButton(ctx, hitAreas, {
        id: 'bb-show-result',
        x: 16,
        y: dockY,
        w: 174,
        h: 44,
        radius: 13,
        fill: '#6D28D9',
        stroke: '#C4B5FD',
        glow: 'rgba(139, 92, 246, 0.45)',
        label: '📊 查看战绩评级',
        bold: true,
        fontSize: 14
      });

      drawButton(ctx, hitAreas, {
        id: 'bb-new-game',
        x: 200,
        y: dockY,
        w: 174,
        h: 44,
        radius: 13,
        fill: '#0284C7',
        stroke: '#7DD3FC',
        label: '🔄 再来一局',
        bold: true,
        fontSize: 14
      });

      drawButton(ctx, hitAreas, {
        id: 'bb-share',
        x: 16,
        y: dockY + 52,
        w: 224,
        h: 42,
        radius: 12,
        fill: 'rgba(52, 211, 153, 0.16)',
        stroke: THEME.mint,
        label: '📤 复制 / 分享暗盒战绩卡',
        bold: true,
        fontSize: 13,
        color: '#A7F3D0'
      });

      drawButton(ctx, hitAreas, {
        id: 'go-home',
        x: 250,
        y: dockY + 52,
        w: 124,
        h: 42,
        radius: 12,
        fill: 'rgba(16, 24, 43, 0.9)',
        stroke: THEME.borderDim,
        label: '🏠 大厅',
        fontSize: 13,
        color: THEME.inkSub
      });
    }
  }

  // Visual 3-second Rules Modals
  function renderRulesOpticsModal(ctx, state, hitAreas) {
    const time = state.time;
    const x = 22;
    const w = 346;
    const h = 468;
    const y = Math.round((844 - h) * 0.5);

    fillRoundRect(ctx, x, y, w, h, 22, '#0C1426', 'rgba(56, 189, 248, 0.65)', 2);
    drawCornerBrackets(ctx, x + 5, y + 5, w - 10, h - 10, THEME.cyan);

    ctx.fillStyle = THEME.cyan;
    ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🪞 霓虹折射 · 3秒上手', 195, y + 36);

    // Live diagram panel
    const dx = x + 18;
    const dy = y + 60;
    const dw = w - 36;
    const dh = 148;
    fillRoundRect(ctx, dx, dy, dw, dh, 14, '#070B14', 'rgba(56, 189, 248, 0.25)', 1.2);

    // Mini Optics Diagram: Emitter -> Mirror (90° up) -> Splitter (both up & right!) -> 2 Crystals!
    const emX = dx + 42;
    const emY = dy + 106;
    const miX = dx + 132;
    const miY = dy + 106;
    const spX = dx + 132;
    const spY = dy + 44;
    const tg1X = dx + 242;
    const tg1Y = dy + 44;
    const tg2X = dx + 132;
    const tg2Y = dy + 12;

    drawNeonSegment(ctx, emX, emY, miX, miY, THEME.cyan, time, 0.85);
    drawNeonSegment(ctx, miX, miY, spX, spY, THEME.cyan, time + 0.25, 0.85);
    drawNeonSegment(ctx, spX, spY, tg1X, tg1Y, THEME.cyan, time + 0.5, 0.85);
    drawNeonSegment(ctx, spX, spY, tg2X, tg2Y, THEME.cyan, time + 0.5, 0.7);

    drawEmitter(ctx, emX, emY, 42, 'R', THEME.cyan, time);
    drawMirrorOrSplitter(ctx, miX, miY, 42, { type: 'mirror', locked: false }, -Math.PI * 0.25, time);
    drawMirrorOrSplitter(ctx, spX, spY, 42, { type: 'splitter', locked: false }, -Math.PI * 0.25, time);
    drawDiamondCrystal(ctx, tg1X, tg1Y, 13, true, THEME.cyan, time);

    ctx.fillStyle = '#BAE6FD';
    ctx.font = '600 10px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('激光源', emX, emY + 26);
    ctx.fillText('镜面 / \\', miX, miY + 26);
    ctx.fillStyle = '#DDD6FE';
    ctx.fillText('分光棱镜', spX - 48, spY);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('能量晶体', tg1X, tg1Y + 26);

    // 3 concise visual rules
    const bullets = [
      { icon: '↻', title: '点击镜面切换角度', desc: '轻触镜面在 / 与 \\ 之间旋转，引导激光转弯', col: THEME.cyan },
      { icon: '✦', title: '分光棱镜一分为二 (Lv.4+)', desc: '激光穿透棱镜直行，同时折射出一束 90° 分支', col: THEME.violet },
      { icon: '💎', title: '点亮全部晶体过关', desc: '所有钻石晶体同时被激光命中即可通关解锁下一关', col: THEME.gold }
    ];
    let by = dy + dh + 18;
    for (let i = 0; i < bullets.length; i++) {
      fillRoundRect(ctx, dx, by, dw, 54, 12, 'rgba(16, 24, 43, 0.9)', 'rgba(148, 163, 184, 0.16)', 1);
      ctx.fillStyle = bullets[i].col;
      ctx.font = '800 18px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(bullets[i].icon, dx + 24, by + 27);
      ctx.textAlign = 'left';
      ctx.font = '700 13px "PingFang SC", sans-serif';
      ctx.fillText(bullets[i].title, dx + 46, by + 19);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11px "PingFang SC", sans-serif';
      ctx.fillText(bullets[i].desc, dx + 46, by + 39);
      by += 62;
    }

    drawButton(ctx, hitAreas, {
      id: 'close-modal',
      x: dx,
      y: y + h - 62,
      w: dw,
      h: 46,
      radius: 14,
      fill: '#0284C7',
      stroke: '#7DD3FC',
      glow: 'rgba(56, 189, 248, 0.5)',
      label: '⚡ 明白了，点亮光路！',
      bold: true,
      fontSize: 15
    });
  }

  function renderRulesBlackBoxModal(ctx, state, hitAreas) {
    const time = state.time;
    const x = 18;
    const w = 354;
    const h = 500;
    const y = Math.round((844 - h) * 0.5);

    fillRoundRect(ctx, x, y, w, h, 22, '#0D1226', 'rgba(167, 139, 250, 0.65)', 2);
    drawCornerBrackets(ctx, x + 5, y + 5, w - 10, h - 10, THEME.violet);

    ctx.fillStyle = '#DDD6FE';
    ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚛️ 暗盒探秘 · 3秒上手', 195, y + 34);

    // 3 Side-by-Side Live Physics Mini Diagrams!
    const dy = y + 58;
    const cardW = 104;
    const cardH = 128;
    const startX = x + 15;
    const gap = 6;

    // Diagram 1: H 吸收
    const d1x = startX;
    fillRoundRect(ctx, d1x, dy, cardW, cardH, 12, '#070B14', 'rgba(251, 113, 133, 0.45)', 1.2);
    drawNeonSegment(ctx, d1x + 18, dy + 54, d1x + 68, dy + 54, THEME.ruby, time, 0.72);
    drawQuantumAtom(ctx, d1x + 74, dy + 54, 12, THEME.ruby, time);
    fillRoundRect(ctx, d1x + 8, dy + 44, 20, 20, 5, THEME.ruby);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('H', d1x + 18, dy + 54.5);
    ctx.fillStyle = THEME.ruby;
    ctx.font = '800 12px "PingFang SC", sans-serif';
    ctx.fillText('H · 吸收', d1x + cardW * 0.5, dy + 94);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 10px "PingFang SC", sans-serif';
    ctx.fillText('正面击中原子', d1x + cardW * 0.5, dy + 112);

    // Diagram 2: R 反射
    const d2x = startX + cardW + gap;
    fillRoundRect(ctx, d2x, dy, cardW, cardH, 12, '#070B14', 'rgba(251, 191, 36, 0.45)', 1.2);
    drawNeonPolyline(ctx, [
      { x: d2x + 26, y: dy + 54 },
      { x: d2x + 48, y: dy + 54 },
      { x: d2x + 48, y: dy + 62 },
      { x: d2x + 26, y: dy + 62 }
    ], THEME.gold, time, 1, 0.7);
    drawQuantumAtom(ctx, d2x + 64, dy + 32, 11, THEME.gold, time);
    fillRoundRect(ctx, d2x + 8, dy + 46, 20, 20, 5, THEME.gold);
    ctx.fillStyle = '#070B14';
    ctx.font = '800 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('R', d2x + 18, dy + 56.5);
    ctx.fillStyle = THEME.gold;
    ctx.font = '800 12px "PingFang SC", sans-serif';
    ctx.fillText('R · 反射', d2x + cardW * 0.5, dy + 94);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 10px "PingFang SC", sans-serif';
    ctx.fillText('入口斜邻/夹击', d2x + cardW * 0.5, dy + 112);

    // Diagram 3: 1↔1 偏转
    const d3x = startX + (cardW + gap) * 2;
    fillRoundRect(ctx, d3x, dy, cardW, cardH, 12, '#070B14', 'rgba(56, 189, 248, 0.45)', 1.2);
    drawNeonPolyline(ctx, [
      { x: d3x + 26, y: dy + 56 },
      { x: d3x + 52, y: dy + 56 },
      { x: d3x + 52, y: dy + 26 }
    ], THEME.cyan, time, 1, 0.72);
    drawQuantumAtom(ctx, d3x + 76, dy + 72, 11, THEME.violet, time);
    fillRoundRect(ctx, d3x + 8, dy + 46, 20, 20, 5, THEME.cyan);
    fillRoundRect(ctx, d3x + 42, dy + 10, 20, 20, 5, THEME.cyan);
    ctx.fillStyle = '#070B14';
    ctx.font = '800 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('1', d3x + 18, dy + 56.5);
    ctx.fillText('1', d3x + 52, dy + 20.5);
    ctx.fillStyle = THEME.cyan;
    ctx.font = '800 12px "PingFang SC", sans-serif';
    ctx.fillText('1↔1 · 偏转', d3x + cardW * 0.5, dy + 94);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 10px "PingFang SC", sans-serif';
    ctx.fillText('斜前原子90°折', d3x + cardW * 0.5, dy + 112);

    // 3 Bullet Cards
    const bullets = [
      { icon: '📡', title: '点击四周端口发射激光', desc: '每次探测消耗 1 次，次数越少评级越高', col: THEME.cyan },
      { icon: '⚛️', title: '点击暗盒格子推演标记', desc: '点1次放 ⚛️ 原子 · 再点1次(或右键)标 × 安全空位', col: THEME.violet },
      { icon: '⚡', title: '放满原子后揭晓验证', desc: '全光路霓虹回放，冲击「🧠 量子物理学家」称号！', col: THEME.mint }
    ];
    let by = dy + cardH + 18;
    for (let i = 0; i < bullets.length; i++) {
      fillRoundRect(ctx, startX, by, w - 30, 56, 12, 'rgba(18, 24, 46, 0.92)', 'rgba(148, 163, 184, 0.16)', 1);
      ctx.fillStyle = bullets[i].col;
      ctx.font = '800 18px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(bullets[i].icon, startX + 24, by + 28);
      ctx.textAlign = 'left';
      ctx.font = '700 13px "PingFang SC", sans-serif';
      ctx.fillText(bullets[i].title, startX + 46, by + 20);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11px "PingFang SC", sans-serif';
      ctx.fillText(bullets[i].desc, startX + 46, by + 40);
      by += 64;
    }

    drawButton(ctx, hitAreas, {
      id: 'close-modal',
      x: startX,
      y: y + h - 62,
      w: w - 30,
      h: 46,
      radius: 14,
      fill: '#6D28D9',
      stroke: '#C4B5FD',
      glow: 'rgba(139, 92, 246, 0.5)',
      label: '⚡ 明白了，开始探测！',
      bold: true,
      fontSize: 15
    });
  }

  function renderOpticsWinModal(ctx, state, hitAreas) {
    const op = state.optics;
    if (!op) return;
    const lv = op.level;
    const x = 24;
    const w = 342;
    const h = 384;
    const y = Math.round((844 - h) * 0.5);

    fillRoundRect(ctx, x, y, w, h, 22, '#0C1629', THEME.mint, 2);
    drawCornerBrackets(ctx, x + 5, y + 5, w - 10, h - 10, THEME.mint);

    drawDiamondCrystal(ctx, 195, y + 52, 22, true, THEME.cyan, state.time);

    ctx.fillStyle = THEME.mint;
    ctx.font = '800 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lv.isDaily ? '✨ 今日光路全亮！' : '✨ 光路贯通通关！', 195, y + 98);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 13px "PingFang SC", sans-serif';
    ctx.fillText(
      lv.isDaily ? '日期 ' + state.todayKey + ' · ' + lv.rows + '×' + lv.cols + ' 迷宫' : '第 ' + lv.levelNum + ' 关 · ' + lv.title,
      195,
      y + 124
    );

    // Stars
    const stars = op.moves <= lv.parMoves + 2 ? 3 : op.moves <= lv.parMoves + 6 ? 2 : 1;
    ctx.fillStyle = THEME.gold;
    ctx.font = '700 22px "PingFang SC", sans-serif';
    ctx.fillText((stars >= 1 ? '★' : '☆') + ' ' + (stars >= 2 ? '★' : '☆') + ' ' + (stars >= 3 ? '★' : '☆'), 195, y + 156);

    // Stat cards
    fillRoundRect(ctx, x + 20, y + 178, w - 40, 60, 14, 'rgba(16, 26, 48, 0.9)', THEME.surfaceBorder, 1.2);
    const cols = [
      { l: '旋转次数', v: String(op.moves), c: THEME.cyan },
      { l: '通关用时', v: formatTime(op.elapsed), c: THEME.ink },
      { l: '点亮晶体', v: lv.targets.length + '/' + lv.targets.length, c: THEME.mint }
    ];
    for (let i = 0; i < 3; i++) {
      const cx = x + 20 + ((w - 40) / 3) * (i + 0.5);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.fillText(cols[i].l, cx, y + 196);
      ctx.fillStyle = cols[i].c;
      ctx.font = '800 16px "PingFang SC", sans-serif';
      ctx.fillText(cols[i].v, cx, y + 219);
    }

    drawButton(ctx, hitAreas, {
      id: lv.isDaily ? 'start-optics' : 'optics-next',
      x: x + 20,
      y: y + 256,
      w: w - 40,
      h: 48,
      radius: 14,
      fill: '#0284C7',
      stroke: '#7DD3FC',
      glow: 'rgba(56, 189, 248, 0.5)',
      label: lv.isDaily ? '▶ 继续闯关模式' : '▶ 挑战第 ' + (lv.levelNum + 1) + ' 关',
      bold: true,
      fontSize: 15
    });

    drawButton(ctx, hitAreas, {
      id: 'optics-share',
      x: x + 20,
      y: y + 314,
      w: 146,
      h: 44,
      radius: 13,
      fill: 'rgba(52, 211, 153, 0.16)',
      stroke: THEME.mint,
      label: '📤 分享战绩',
      bold: true,
      fontSize: 13,
      color: '#A7F3D0'
    });

    drawButton(ctx, hitAreas, {
      id: 'go-home',
      x: x + 176,
      y: y + 314,
      w: 146,
      h: 44,
      radius: 13,
      fill: 'rgba(16, 24, 43, 0.92)',
      stroke: THEME.borderDim,
      label: '🏠 返回大厅',
      fontSize: 13,
      color: THEME.inkSub
    });
  }

  function renderBlackBoxResultModal(ctx, state, hitAreas) {
    const bb = state.blackbox;
    if (!bb || !bb.session || !bb.session.result) return;
    const sess = bb.session;
    const res = sess.result;
    const rank = res.rank;

    const x = 22;
    const w = 346;
    const h = 432;
    const y = Math.round((844 - h) * 0.5);

    fillRoundRect(ctx, x, y, w, h, 22, '#0D1326', rank.color, 2);
    drawCornerBrackets(ctx, x + 5, y + 5, w - 10, h - 10, rank.color);

    // Rank Badge
    fillRoundRect(ctx, x + 58, y + 22, w - 116, 30, 15, hexToRgba(rank.color, 0.18), rank.color, 1.2);
    ctx.fillStyle = rank.color;
    ctx.font = '800 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sess.isDaily ? '今日暗盒 · 破译结算' : sess.size + '×' + sess.size + ' 暗盒结算', 195, y + 37.5);

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(rank.title, 195, y + 82);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 12px "PingFang SC", sans-serif';
    ctx.fillText(rank.subtitle, 195, y + 108);

    // 3 Key Metrics
    fillRoundRect(ctx, x + 18, y + 128, w - 36, 68, 14, 'rgba(16, 24, 45, 0.92)', 'rgba(148, 163, 184, 0.2)', 1.2);
    const stats = [
      { l: '命中原子', v: res.hits.length + '/' + sess.atomCount, c: res.perfect ? THEME.mint : THEME.gold },
      { l: '激光探测', v: res.probeCount + ' 次', c: THEME.cyan },
      { l: '经典罚分', v: String(res.penaltyScore), c: THEME.violet }
    ];
    for (let i = 0; i < 3; i++) {
      const cx = x + 18 + ((w - 36) / 3) * (i + 0.5);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.fillText(stats[i].l, cx, y + 148);
      ctx.fillStyle = stats[i].c;
      ctx.font = '800 18px "PingFang SC", sans-serif';
      ctx.fillText(stats[i].v, cx, y + 174);
    }

    // Mini Chamber Summary Strip
    ctx.fillStyle = res.perfect ? '#6EE7B7' : '#FDE68A';
    ctx.font = '600 12px "PingFang SC", sans-serif';
    ctx.fillText(
      res.perfect
        ? '🎉 全部隐藏原子 100% 精准定位！'
        : '命中 ' + res.hits.length + ' · 遗漏 ' + res.missed.length + ' · 误判 ' + res.falseGuesses.length + '（可看光路复盘）',
      195,
      y + 218
    );

    // Buttons
    drawButton(ctx, hitAreas, {
      id: 'close-modal',
      x: x + 18,
      y: y + 242,
      w: w - 36,
      h: 46,
      radius: 13,
      fill: 'rgba(56, 189, 248, 0.16)',
      stroke: THEME.cyan,
      label: '✨ 收起卡片 · 欣赏霓虹光路回放',
      bold: true,
      fontSize: 14,
      color: '#BAE6FD'
    });

    drawButton(ctx, hitAreas, {
      id: 'bb-share',
      x: x + 18,
      y: y + 298,
      w: w - 36,
      h: 46,
      radius: 13,
      fill: '#059669',
      stroke: '#6EE7B7',
      glow: 'rgba(52, 211, 153, 0.4)',
      label: '📤 分享暗盒战绩卡',
      bold: true,
      fontSize: 14,
      color: THEME.white
    });

    drawButton(ctx, hitAreas, {
      id: 'bb-new-game',
      x: x + 18,
      y: y + 356,
      w: 150,
      h: 44,
      radius: 13,
      fill: '#6D28D9',
      stroke: '#C4B5FD',
      label: '🔄 再来一局',
      bold: true,
      fontSize: 14
    });

    drawButton(ctx, hitAreas, {
      id: 'go-home',
      x: x + 178,
      y: y + 356,
      w: 150,
      h: 44,
      radius: 13,
      fill: 'rgba(16, 24, 43, 0.92)',
      stroke: THEME.borderDim,
      label: '🏠 返回大厅',
      fontSize: 14,
      color: THEME.inkSub
    });
  }

  function renderParticles(ctx, particles) {
    if (!particles || !particles.length) return;
    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = hexToRgba(p.color, alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * alpha + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderToast(ctx, state, safeTop) {
    if (!state.toastMsg || state.toastTimer <= 0) return;
    const alpha = Math.min(1, state.toastTimer * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    const tw = Math.min(340, Math.max(170, state.toastMsg.length * 13 + 38));
    const tx = (390 - tw) * 0.5;
    const ty = Math.max(safeTop + 52, 74);
    fillRoundRect(ctx, tx, ty, tw, 36, 18, 'rgba(10, 16, 32, 0.95)', 'rgba(56, 189, 248, 0.65)', 1.4);
    ctx.fillStyle = THEME.ink;
    ctx.font = '600 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toastMsg, 195, ty + 18.5);
    ctx.restore();
  }

  function render(ctx, state, platform) {
    if (!ctx) return;
    const safeTop = platform && typeof platform.getSafeTop === 'function' ? platform.getSafeTop() : 14;
    const hitAreas = [];

    drawBackground(ctx, state.time);

    if (state.screen === 'home') {
      renderHome(ctx, state, safeTop, hitAreas);
    } else if (state.screen === 'optics') {
      renderOptics(ctx, state, safeTop, hitAreas);
    } else if (state.screen === 'blackbox') {
      renderBlackBox(ctx, state, safeTop, hitAreas);
    }

    renderParticles(ctx, state.particles);

    // Modal overlay blocks background taps cleanly
    if (state.modal) {
      hitAreas.length = 0;
      ctx.fillStyle = 'rgba(3, 6, 14, 0.78)';
      ctx.fillRect(0, 0, 390, 844);

      if (state.modal === 'rules-optics') {
        renderRulesOpticsModal(ctx, state, hitAreas);
      } else if (state.modal === 'rules-blackbox') {
        renderRulesBlackBoxModal(ctx, state, hitAreas);
      } else if (state.modal === 'optics-win') {
        renderOpticsWinModal(ctx, state, hitAreas);
      } else if (state.modal === 'bb-result') {
        renderBlackBoxResultModal(ctx, state, hitAreas);
      }
    }

    renderToast(ctx, state, safeTop);
    state.hitAreas = hitAreas;
  }

  const exported = {
    THEME: THEME,
    render: render
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
