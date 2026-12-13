(function (root) {
  const LevelGen =
    typeof module !== 'undefined' && module.exports
      ? require('./level-gen.js')
      : root.ArrowPop.LevelGen;

  const THEME = {
    bg: '#0B1120',
    bgGradTop: '#131E38',
    surface: '#162036',
    surfaceHi: '#1E2C49',
    border: 'rgba(148, 163, 184, 0.22)',
    ink: '#F8FAFC',
    inkSub: '#94A3B8',
    accent: '#38BDF8',
    coral: '#FB7185',
    gold: '#FBBF24',
    mint: '#34D399',
    violet: '#A78BFA'
  };

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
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

  function registerHit(hitAreas, id, x, y, w, h, data) {
    hitAreas.push({ id: id, x: x, y: y, w: w, h: h, data: data });
  }

  function drawButton(ctx, hitAreas, opts) {
    const x = opts.x;
    const y = opts.y;
    const w = opts.w;
    const h = opts.h;
    const r = opts.radius !== undefined ? opts.radius : 14;

    if (opts.glow) {
      ctx.save();
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 4;
      fillRoundRect(ctx, x, y, w, h, r, opts.fill, opts.stroke, opts.lineWidth);
      ctx.restore();
    } else {
      fillRoundRect(ctx, x, y, w, h, r, opts.fill, opts.stroke, opts.lineWidth);
    }

    ctx.fillStyle = opts.color || THEME.ink;
    ctx.font = (opts.bold ? '800 ' : '600 ') + (opts.fontSize || 14) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -7 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = opts.subcolor || THEME.inkSub;
      ctx.font = '600 10px "PingFang SC", sans-serif';
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 11);
    }

    if (opts.id) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  function drawDirectionArrow(ctx, cx, cy, dir, spanLen, thickness, color) {
    ctx.save();
    ctx.translate(cx, cy);
    let rot = 0;
    if (dir === 'R') rot = 0;
    else if (dir === 'D') rot = Math.PI * 0.5;
    else if (dir === 'L') rot = Math.PI;
    else if (dir === 'U') rot = -Math.PI * 0.5;
    ctx.rotate(rot);

    const half = spanLen * 0.5;
    const head = Math.min(11, Math.max(6, thickness * 1.45));

    ctx.strokeStyle = color || '#FFFFFF';
    ctx.lineWidth = Math.max(2.6, thickness);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Shaft
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.stroke();

    // Chevron head
    ctx.beginPath();
    ctx.moveTo(half - head, -head * 0.78);
    ctx.lineTo(half, 0);
    ctx.lineTo(half - head, head * 0.78);
    ctx.stroke();

    ctx.restore();
  }

  function drawSteelPillar(ctx, world, r, c) {
    const cs = world.cellSize;
    const pad = Math.max(2, cs * 0.06);
    const x = world.originX + c * cs + pad;
    const y = world.originY + r * cs + pad;
    const w = cs - pad * 2;
    const h = cs - pad * 2;
    const rad = Math.min(8, w * 0.22);

    // Metallic dark base + beveled top
    fillRoundRect(ctx, x, y + 2.5, w, h, rad, '#0F172A');
    fillRoundRect(ctx, x, y, w, h, rad, '#334155', '#64748B', 1.6);

    // Subtle diagonal hazard steel cross
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5);
    ctx.lineTo(x + w - 5, y + h - 5);
    ctx.moveTo(x + w - 5, y + 5);
    ctx.lineTo(x + 5, y + h - 5);
    ctx.stroke();

    // 4 corner steel rivets
    ctx.fillStyle = '#94A3B8';
    const rOff = Math.max(4, w * 0.17);
    const pts = [
      [x + rOff, y + rOff],
      [x + w - rOff, y + rOff],
      [x + rOff, y + h - rOff],
      [x + w - rOff, y + h - rOff]
    ];
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(pts[i][0], pts[i][1], Math.max(1.3, w * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawArrowBlock(ctx, b, cellSize, time, isHinted, hammerMode, highlightKeyGroup) {
    const pad = Math.max(2.0, cellSize * 0.06);
    const drawW = b.pw - pad * 2;
    const drawH = b.ph - pad * 2;
    const cx = b.x + b.ox + b.pw * 0.5;
    const cy = b.y + b.oy + b.ph * 0.5;

    const pal = LevelGen.BLOCK_COLORS[b.colorIdx % LevelGen.BLOCK_COLORS.length];
    const isBomb = b.kind === 'bomb';
    const isFrozen = b.ice > 0;
    const isLocked = Boolean(b.locked);
    const isKey = b.keyRole === 'key' && b.keyGroup > 0;
    const kp = b.keyGroup > 0 ? LevelGen.KEY_PALETTE[(b.keyGroup - 1) % LevelGen.KEY_PALETTE.length] : null;
    const isKeyHighlighted = isKey && highlightKeyGroup === b.keyGroup;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(b.scaleX, b.scaleY);

    const rx = -drawW * 0.5;
    const ry = -drawH * 0.5;
    const rad = Math.min(13, Math.min(drawW, drawH) * 0.34);

    // Hint glow ring
    if (isHinted || isKeyHighlighted) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 10);
      const glowCol = isKeyHighlighted && kp ? kp.color : '#38BDF8';
      ctx.save();
      ctx.shadowColor = glowCol;
      ctx.shadowBlur = 18 + pulse * 12;
      fillRoundRect(ctx, rx - 3, ry - 3, drawW + 6, drawH + 6, rad + 3, null, glowCol, 2.8);
      ctx.restore();
    }

    // Hammer targeting pulse
    if (hammerMode && b.state === 'idle') {
      const pulse = 0.4 + 0.4 * Math.sin(time * 8 + b.id);
      fillRoundRect(ctx, rx - 2, ry - 2, drawW + 4, drawH + 4, rad + 2, null, 'rgba(251,191,36,' + (0.45 + pulse * 0.45) + ')', 2);
    }

    // 3D bottom lip extrusion
    fillRoundRect(
      ctx,
      rx,
      ry + 3.5,
      drawW,
      drawH,
      rad,
      b.flashRed > 0 ? '#991B1B' : isBomb ? '#9A3412' : pal.dark
    );

    // Main capsule body
    const mainFill =
      b.flashRed > 0
        ? '#EF4444'
        : isBomb
        ? '#F97316'
        : pal.main;
    fillRoundRect(ctx, rx, ry, drawW, drawH, rad, mainFill);

    // Top subtle gloss highlight
    ctx.save();
    roundRectPath(ctx, rx + 2, ry + 2, drawW - 4, Math.min(10, drawH * 0.32), rad * 0.7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fill();
    ctx.restore();

    // Bomb stripe accents
    if (isBomb) {
      ctx.save();
      roundRectPath(ctx, rx, ry, drawW, drawH, rad);
      ctx.clip();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      for (let s = -drawH; s < drawW + drawH; s += 16) {
        ctx.beginPath();
        ctx.moveTo(rx + s, ry);
        ctx.lineTo(rx + s + 7, ry);
        ctx.lineTo(rx + s - drawH + 7, ry + drawH);
        ctx.lineTo(rx + s - drawH, ry + drawH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      fillRoundRect(ctx, rx, ry, drawW, drawH, rad, null, '#FDE047', 2);
    }

    // Directional arrow icon
    const span =
      b.dir === 'L' || b.dir === 'R'
        ? Math.min(drawW * 0.56, cellSize * 1.4)
        : Math.min(drawH * 0.56, cellSize * 1.4);
    const thick = Math.max(2.6, cellSize * 0.085);
    drawDirectionArrow(ctx, 0, 0, b.dir, Math.max(12, span), thick, isFrozen ? 'rgba(255,255,255,0.6)' : '#FFFFFF');

    // Bomb badge corner dot
    if (isBomb) {
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 ' + Math.round(Math.min(13, cellSize * 0.3)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💥', rx + 11, ry + 11);
    }

    // Ice crystal overlay
    if (isFrozen) {
      fillRoundRect(ctx, rx, ry, drawW, drawH, rad, 'rgba(186, 230, 253, 0.44)', '#E0F2FE', 2.2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx + 6, ry + drawH - 6);
      ctx.lineTo(rx + drawW * 0.42, ry + 6);
      ctx.moveTo(rx + drawW * 0.55, ry + drawH - 5);
      ctx.lineTo(rx + drawW - 6, ry + drawH * 0.35);
      ctx.stroke();

      const badgeR = Math.max(8, Math.min(11, cellSize * 0.24));
      ctx.beginPath();
      ctx.arc(rx + drawW - badgeR - 2, ry + badgeR + 2, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = '#0369A1';
      ctx.fill();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 ' + Math.round(badgeR * 1.1) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.ice), rx + drawW - badgeR - 2, ry + badgeR + 2.5);
    }

    // Key or Lock chain badge
    if (kp && (isKey || isLocked)) {
      if (isLocked) {
        // Dark iron chains across locked block
        fillRoundRect(ctx, rx, ry, drawW, drawH, rad, 'rgba(15, 23, 42, 0.42)', kp.color, 2.2);
      } else {
        fillRoundRect(ctx, rx, ry, drawW, drawH, rad, null, kp.color, 2.2);
      }
      const br = Math.max(8.5, Math.min(11.5, cellSize * 0.25));
      const bx = rx + br + 2;
      const by = ry + br + 2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = kp.dark;
      ctx.fill();
      ctx.strokeStyle = kp.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 ' + Math.round(br * 1.05) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isLocked ? '🔒' : '🔑', bx, by + 0.5);
    }

    // White impact/thaw flash
    if (b.flashWhite > 0) {
      fillRoundRect(ctx, rx, ry, drawW, drawH, rad, 'rgba(255,255,255,' + Math.min(0.65, b.flashWhite * 2.5) + ')');
    }

    ctx.restore();
  }

  function drawHintLaser(ctx, world, block, time) {
    const vec = LevelGen.DIR_VEC[block.dir];
    const cx = block.homeX + block.pw * 0.5;
    const cy = block.homeY + block.ph * 0.5;
    const endX = vec.dc > 0 ? world.originX + world.gridW + 14 : vec.dc < 0 ? world.originX - 14 : cx;
    const endY = vec.dr > 0 ? world.originY + world.gridH + 14 : vec.dr < 0 ? world.originY - 14 : cy;

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -time * 55;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }

  function renderBackground(ctx, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, 844);
    grad.addColorStop(0, '#131E38');
    grad.addColorStop(1, '#080D1A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 390, 844);

    // Subtle ambient geometric glow orbs
    const g1 = ctx.createRadialGradient(80, 140, 10, 80, 140, 190);
    g1.addColorStop(0, 'rgba(56, 189, 248, 0.11)');
    g1.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, 390, 400);

    const g2 = ctx.createRadialGradient(320, 680, 10, 320, 680, 210);
    g2.addColorStop(0, 'rgba(167, 139, 250, 0.11)');
    g2.addColorStop(1, 'rgba(167, 139, 250, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 420, 390, 424);
  }

  function renderHome(ctx, state, hitAreas, safeTop) {
    renderBackground(ctx, state.time);

    // Floating decorative ambient arrows
    for (let i = 0; i < state.bgArrows.length; i++) {
      const a = state.bgArrows[i];
      ctx.save();
      ctx.globalAlpha = 0.14;
      fillRoundRect(ctx, a.x, a.y, a.w, a.h, 10, a.color);
      drawDirectionArrow(ctx, a.x + a.w * 0.5, a.y + a.h * 0.5, a.dir, Math.min(a.w, a.h) * 0.9, 2.5, '#FFFFFF');
      ctx.restore();
    }

    let y = safeTop + 16;

    // Sound toggle right-aligned
    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 332,
      y: y,
      w: 40,
      h: 34,
      radius: 12,
      fill: THEME.surface,
      stroke: THEME.border,
      fontSize: 15,
      label: state.soundEnabled ? '🔊' : '🔇'
    });

    // Hero emblem (mini 3x3 interlocking arrows graphic)
    y += 58;
    const ex = 143;
    const ey = y;
    fillRoundRect(ctx, ex, ey, 104, 104, 24, THEME.surface, 'rgba(56,189,248,0.45)', 2);
    fillRoundRect(ctx, ex + 14, ey + 14, 52, 24, 9, '#38BDF8');
    drawDirectionArrow(ctx, ex + 40, ey + 26, 'R', 26, 2.6, '#FFFFFF');
    fillRoundRect(ctx, ex + 70, ey + 14, 20, 52, 9, '#FB7185');
    drawDirectionArrow(ctx, ex + 80, ey + 40, 'D', 24, 2.6, '#FFFFFF');
    fillRoundRect(ctx, ex + 14, ey + 44, 50, 22, 9, '#34D399');
    drawDirectionArrow(ctx, ex + 39, ey + 55, 'L', 24, 2.6, '#FFFFFF');
    fillRoundRect(ctx, ex + 14, ey + 70, 76, 20, 9, '#FBBF24');
    drawDirectionArrow(ctx, ex + 52, ey + 80, 'R', 36, 2.6, '#FFFFFF');

    y += 126;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 36px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('箭箭脱困', 195, y);

    y += 48;
    fillRoundRect(ctx, 114, y, 162, 26, 13, 'rgba(56, 189, 248, 0.16)', 'rgba(56, 189, 248, 0.4)', 1);
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '700 12px "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('极简物理消除 · 100% 有解', 195, y + 13.5);

    y += 42;
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 13px "PingFang SC", sans-serif';
    ctx.fillText('点箭头沿方向飞出 · 小心互相挡路 · 第 3 关超上头', 195, y);

    // Primary CTA: Campaign
    y += 38;
    const campaignGrad = ctx.createLinearGradient(34, y, 356, y + 62);
    campaignGrad.addColorStop(0, '#0EA5E9');
    campaignGrad.addColorStop(1, '#6366F1');
    drawButton(ctx, hitAreas, {
      id: 'start_campaign',
      x: 34,
      y: y,
      w: 322,
      h: 62,
      radius: 18,
      fill: campaignGrad,
      glow: 'rgba(14, 165, 233, 0.42)',
      color: '#FFFFFF',
      bold: true,
      fontSize: 18,
      label: '▶ 开始闯关 · 第 ' + (state.stats.currentLevel || 1) + ' 关',
      sublabel: '第3关魔鬼心结 · 第4关钢柱 · 第5关钥匙锁 · 第8关宗师',
      subcolor: '#E0F2FE'
    });

    // Quick difficulty jump bar (test any difficulty tier immediately!)
    y += 74;
    const jumps = [
      { id: 'jump_lv1', label: 'Lv.1 热身', sub: '5×5', color: '#34D399' },
      { id: 'jump_lv3', label: 'Lv.3 魔鬼', sub: '7×7 冰封', color: '#FBBF24' },
      { id: 'jump_lv5', label: 'Lv.5 锁链', sub: '8×8 钢柱🔑', color: '#F472B6' },
      { id: 'jump_lv8', label: 'Lv.8 宗师', sub: '10×10 炼狱', color: '#FB7185' }
    ];
    const jw = 76;
    const jg = 6;
    for (let i = 0; i < jumps.length; i++) {
      drawButton(ctx, hitAreas, {
        id: jumps[i].id,
        x: 34 + i * (jw + jg),
        y: y,
        w: jw,
        h: 46,
        radius: 12,
        fill: THEME.surface,
        stroke: THEME.border,
        color: jumps[i].color,
        bold: true,
        fontSize: 12,
        label: jumps[i].label,
        sublabel: jumps[i].sub,
        subcolor: '#94A3B8'
      });
    }

    // Secondary CTA: Daily Devil Challenge
    y += 58;
    const dailyDone = Boolean(state.stats.dailyDone && state.stats.dailyDone[state.todayKey]);
    const dailyGrad = ctx.createLinearGradient(34, y, 356, y + 58);
    dailyGrad.addColorStop(0, dailyDone ? '#059669' : '#F43F5E');
    dailyGrad.addColorStop(1, dailyDone ? '#10B981' : '#F97316');
    drawButton(ctx, hitAreas, {
      id: 'start_daily',
      x: 34,
      y: y,
      w: 322,
      h: 58,
      radius: 18,
      fill: dailyGrad,
      glow: dailyDone ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.38)',
      color: '#FFFFFF',
      bold: true,
      fontSize: 15,
      label: dailyDone ? '✓ 今日炼狱拼盘已破 · 再刷纪录' : '🔥 今日炼狱拼盘 · ' + state.todayKey,
      sublabel: '9×9 极窄瓶颈 · 钢柱 + 钥匙锁 + 多层冰封',
      subcolor: '#FFEDD5'
    });

    // Stats card
    y += 74;
    fillRoundRect(ctx, 34, y, 322, 74, 18, THEME.surface, THEME.border, 1.2);
    const items = [
      { label: '已通关数', val: String(state.stats.levelsCleared || 0) },
      { label: '累计消箭', val: String(state.stats.totalArrows || 0) },
      { label: '最高连击', val: '×' + String(state.stats.bestCombo || 0) }
    ];
    for (let i = 0; i < items.length; i++) {
      const cx = 34 + (322 / 3) * (i + 0.5);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(items[i].val, cx, y + 27);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11px "PingFang SC", sans-serif';
      ctx.fillText(items[i].label, cx, y + 52);
    }
  }

  function renderPlay(ctx, state, hitAreas, safeTop) {
    renderBackground(ctx, state.time);
    const p = state.play;
    const world = p.world;

    // Header
    let y = safeTop + 10;
    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: 18,
      y: y,
      w: 62,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: '← 返回'
    });

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 17px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.levelData.title, 195, y + 11);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11px "PingFang SC", sans-serif';
    ctx.fillText('剩余 ' + p.remaining + ' / ' + p.totalBlocks + ' 根箭', 195, y + 28);

    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 336,
      y: y,
      w: 36,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      fontSize: 14,
      label: state.soundEnabled ? '🔊' : '🔇'
    });

    // HUD Bar: Hearts | Combo | Timer
    y += 48;
    fillRoundRect(ctx, 18, y, 354, 44, 14, THEME.surface, THEME.border, 1.2);

    // Hearts
    let heartStr = '';
    for (let i = 0; i < p.maxHearts; i++) {
      heartStr += i < p.hearts ? '❤️' : '🖤';
    }
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(heartStr, 30, y + 22.5);

    // Combo / Fever pill
    if (p.combo >= 2 && p.comboTimer > 0) {
      const fever = p.combo >= 4;
      fillRoundRect(
        ctx,
        142,
        y + 8,
        112,
        28,
        14,
        fever ? 'rgba(251, 191, 36, 0.25)' : 'rgba(56, 189, 248, 0.2)',
        fever ? '#FBBF24' : '#38BDF8',
        1.5
      );
      ctx.fillStyle = fever ? '#FDE047' : '#7DD3FC';
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((fever ? '🔥 FEVER ×' : '⚡ COMBO ×') + p.combo, 198, y + 22.5);
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.hammerMode ? '🔨 粉碎已激活' : '点击畅通箭头', 198, y + 22.5);
    }

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 13px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('⏱ ' + formatTime(p.elapsed), 358, y + 22.5);

    // Board area
    y += 58;
    const rect = p.boardRect;
    let sx = 0;
    let sy = 0;
    if (world.shake > 0) {
      sx = (Math.random() - 0.5) * 11 * (world.shake / 0.25);
      sy = (Math.random() - 0.5) * 11 * (world.shake / 0.25);
    }

    ctx.save();
    ctx.translate(sx, sy);

    // Fever / Hammer outer glow rim
    const isFever = p.combo >= 4 && p.comboTimer > 0;
    const boardStroke = p.hammerMode
      ? '#FBBF24'
      : isFever
      ? '#38BDF8'
      : 'rgba(148, 163, 184, 0.26)';
    ctx.save();
    if (isFever || p.hammerMode) {
      ctx.shadowColor = boardStroke;
      ctx.shadowBlur = 22;
    }
    fillRoundRect(ctx, rect.x - 8, rect.y - 8, rect.size + 16, rect.size + 16, 22, '#131D33', boardStroke, isFever || p.hammerMode ? 2.5 : 1.5);
    ctx.restore();

    // Subtle grid dots inside board
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    for (let r = 0; r < world.rows; r++) {
      for (let c = 0; c < world.cols; c++) {
        const dx = world.originX + (c + 0.5) * world.cellSize;
        const dy = world.originY + (r + 0.5) * world.cellSize;
        ctx.beginPath();
        ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw permanent steel pillars
    for (let i = 0; i < world.pillars.length; i++) {
      drawSteelPillar(ctx, world, world.pillars[i][0], world.pillars[i][1]);
    }

    // Hint laser behind blocks
    if (p.hintBlockId) {
      const hb = world.blocks.find(function (b) { return b.id === p.hintBlockId && b.state === 'idle'; });
      if (hb) drawHintLaser(ctx, world, hb, state.time);
    }

    // Speed trails
    for (let i = 0; i < world.trails.length; i++) {
      const tr = world.trails[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, (tr.life / tr.maxLife) * 0.65);
      ctx.fillStyle = tr.color;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (tr.life / tr.maxLife), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Render idle/bonk blocks first, then flying blocks on top
    for (let i = 0; i < world.blocks.length; i++) {
      const b = world.blocks[i];
      if (b.state === 'idle' || b.state === 'bonk') {
        drawArrowBlock(ctx, b, world.cellSize, state.time, b.id === p.hintBlockId, p.hammerMode, world.highlightKeyGroup);
      }
    }
    for (let i = 0; i < world.blocks.length; i++) {
      const b = world.blocks[i];
      if (b.state === 'flying') {
        drawArrowBlock(ctx, b, world.cellSize, state.time, false, false, 0);
      }
    }

    // Key-to-Lock unlock beams
    for (let i = 0; i < world.beams.length; i++) {
      const bm = world.beams[i];
      const alpha = Math.max(0, bm.life / bm.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = 5 * alpha + 1.5;
      ctx.shadowColor = bm.color;
      ctx.shadowBlur = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Shockwave rings
    for (let i = 0; i < world.rings.length; i++) {
      const ring = world.rings[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Tumbling gravity shards
    for (let i = 0; i < world.shards.length; i++) {
      const s = world.shards[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, s.life * 2);
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.fillRect(-s.size * 0.5, -s.size * 0.5, s.size, s.size * 0.72);
      ctx.restore();
    }

    // Floating combat callouts
    for (let i = 0; i < world.floatTexts.length; i++) {
      const ft = world.floatTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 2);
      ctx.font = '800 16px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0B1120';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore(); // end shake

    // Subtitle / Hammer Banner right below board
    const belowY = rect.y + rect.size + 22;
    if (p.hammerMode) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 11, 'rgba(251, 191, 36, 0.2)', '#FBBF24', 1.5);
      ctx.fillStyle = '#FDE047';
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔨 粉碎模式：点击任意挡路箭头直接物理炸碎！', 195, belowY + 17.5);
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.levelData.subtitle, 195, belowY + 17);
    }

    // Bottom Power-up Tool Dock
    const dockY = belowY + 46;
    const btnW = 82;
    const gap = 8.6;

    drawButton(ctx, hitAreas, {
      id: 'tool_hint',
      x: 18,
      y: dockY,
      w: btnW,
      h: 62,
      radius: 15,
      fill: THEME.surfaceHi,
      stroke: 'rgba(56, 189, 248, 0.5)',
      color: '#7DD3FC',
      bold: true,
      fontSize: 13,
      label: '💡 提示',
      sublabel: p.freeHints > 0 ? '免费 ×' + p.freeHints : '🎬 广告解锁',
      subcolor: '#94A3B8'
    });

    drawButton(ctx, hitAreas, {
      id: 'tool_hammer',
      x: 18 + (btnW + gap),
      y: dockY,
      w: btnW,
      h: 62,
      radius: 15,
      fill: p.hammerMode ? 'rgba(251, 191, 36, 0.25)' : THEME.surfaceHi,
      stroke: p.hammerMode ? '#FBBF24' : 'rgba(251, 191, 36, 0.45)',
      color: '#FDE047',
      bold: true,
      fontSize: 13,
      label: p.hammerMode ? '🔨 取消' : '🔨 粉碎',
      sublabel: p.freeHammers > 0 ? '免费 ×' + p.freeHammers : '🎬 广告解锁',
      subcolor: '#FCD34D'
    });

    drawButton(ctx, hitAreas, {
      id: 'tool_shuffle',
      x: 18 + (btnW + gap) * 2,
      y: dockY,
      w: btnW,
      h: 62,
      radius: 15,
      fill: THEME.surfaceHi,
      stroke: 'rgba(167, 139, 250, 0.5)',
      color: '#C4B5FD',
      bold: true,
      fontSize: 13,
      label: '🔀 洗向',
      sublabel: p.freeShuffles > 0 ? '免费 ×' + p.freeShuffles : '🎬 广告解锁',
      subcolor: '#94A3B8'
    });

    drawButton(ctx, hitAreas, {
      id: 'restart_level',
      x: 18 + (btnW + gap) * 3,
      y: dockY,
      w: btnW,
      h: 62,
      radius: 15,
      fill: THEME.surface,
      stroke: THEME.border,
      color: '#E2E8F0',
      bold: true,
      fontSize: 13,
      label: '↺ 重玩',
      sublabel: '重新开局',
      subcolor: '#64748B'
    });
  }

  function renderFailModal(ctx, state, hitAreas) {
    const p = state.play;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, 390, 844);

    const mx = 28;
    const my = 228;
    const mw = 334;
    const mh = 356;
    fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, 'rgba(251, 113, 133, 0.5)', 2);
    registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

    ctx.fillStyle = '#FB7185';
    ctx.font = '800 14px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('💔 红心耗尽', 195, my + 28);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 26px "PingFang SC", sans-serif';
    ctx.fillText('就差最后 ' + p.remaining + ' 根箭！', 195, my + 58);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 13px "PingFang SC", sans-serif';
    ctx.fillText('马上就清屏了，复活直接保留当前进度！', 195, my + 102);

    // Visual progress bar showing how close they were!
    const progress = Math.max(0.08, (p.totalBlocks - p.remaining) / Math.max(1, p.totalBlocks));
    fillRoundRect(ctx, mx + 28, my + 140, mw - 56, 18, 9, '#0F172A', THEME.border, 1);
    fillRoundRect(ctx, mx + 28, my + 140, (mw - 56) * progress, 18, 9, '#38BDF8');
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 11px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('已完成 ' + Math.round(progress * 100) + '%', 195, my + 149.5);

    // Revive CTA (Rewarded Ad)
    const revGrad = ctx.createLinearGradient(mx + 24, my + 186, mx + mw - 24, my + 240);
    revGrad.addColorStop(0, '#F43F5E');
    revGrad.addColorStop(1, '#F97316');
    drawButton(ctx, hitAreas, {
      id: 'revive_hearts',
      x: mx + 24,
      y: my + 186,
      w: mw - 48,
      h: 54,
      radius: 15,
      fill: revGrad,
      glow: 'rgba(244, 63, 94, 0.45)',
      color: '#FFFFFF',
      bold: true,
      fontSize: 16,
      label: '🎬 满血复活（+3 ❤️ 继续冲）'
    });

    drawButton(ctx, hitAreas, {
      id: 'restart_level',
      x: mx + 24,
      y: my + 254,
      w: mw - 48,
      h: 46,
      radius: 13,
      fill: THEME.surfaceHi,
      stroke: THEME.border,
      color: '#E2E8F0',
      bold: true,
      fontSize: 14,
      label: '↺ 重新挑战本关'
    });

    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: mx + 100,
      y: my + 310,
      w: mw - 200,
      h: 32,
      radius: 10,
      fill: 'transparent',
      color: THEME.inkSub,
      fontSize: 13,
      label: '返回主页'
    });
  }

  function renderWinModal(ctx, state, hitAreas) {
    const p = state.play;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, 390, 844);

    // Keep celebration shards visible
    for (let i = 0; i < p.world.shards.length; i++) {
      const s = p.world.shards[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, s.life * 2);
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.fillRect(-s.size * 0.5, -s.size * 0.5, s.size, s.size * 0.7);
      ctx.restore();
    }

    const mx = 26;
    const my = 182;
    const mw = 338;
    const mh = 446;
    fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, 'rgba(52, 211, 153, 0.55)', 2);
    registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

    fillRoundRect(ctx, mx + 86, my + 24, mw - 172, 28, 14, 'rgba(52, 211, 153, 0.18)');
    ctx.fillStyle = '#34D399';
    ctx.font = '800 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.levelData.isDaily ? '🔥 今日魔鬼拼盘通关' : '✨ 丝滑清屏！', 195, my + 38.5);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 26px "PingFang SC", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(p.levelData.title, 195, my + 64);

    // Stats box
    fillRoundRect(ctx, mx + 22, my + 110, mw - 44, 108, 16, '#0F172A', THEME.border, 1.2);
    const cols = [
      { label: '通关用时', val: formatTime(p.elapsed), color: '#38BDF8' },
      { label: '最高连击', val: '×' + p.maxCombo, color: '#FBBF24' },
      { label: '剩余红心', val: '❤️ ×' + p.hearts, color: '#FB7185' }
    ];
    for (let i = 0; i < cols.length; i++) {
      const cx = mx + 22 + ((mw - 44) / 3) * (i + 0.5);
      ctx.fillStyle = cols[i].color;
      ctx.font = '800 20px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cols[i].val, cx, my + 148);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.fillText(cols[i].label, cx, my + 182);
    }

    ctx.fillStyle = '#6EE7B7';
    ctx.font = '700 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏆 本关表现击败了全国 ' + p.percentile + '% 的挑战者！', 195, my + 240);

    // Share button
    drawButton(ctx, hitAreas, {
      id: 'share_win',
      x: mx + 22,
      y: my + 266,
      w: mw - 44,
      h: 48,
      radius: 14,
      fill: 'rgba(56, 189, 248, 0.2)',
      stroke: '#38BDF8',
      color: '#7DD3FC',
      bold: true,
      fontSize: 14,
      label: '📤 分享战绩给好友 / 复制战报'
    });

    // Next level primary CTA
    const nextGrad = ctx.createLinearGradient(mx + 22, my + 326, mx + mw - 22, my + 378);
    nextGrad.addColorStop(0, '#10B981');
    nextGrad.addColorStop(1, '#0EA5E9');
    drawButton(ctx, hitAreas, {
      id: 'next_level',
      x: mx + 22,
      y: my + 326,
      w: mw - 44,
      h: 52,
      radius: 15,
      fill: nextGrad,
      glow: 'rgba(16, 185, 129, 0.35)',
      color: '#FFFFFF',
      bold: true,
      fontSize: 16,
      label: p.levelData.isDaily ? '继续主线闯关 →' : '挑战第 ' + (p.levelData.levelNum + 1) + ' 关 →'
    });

    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: mx + 100,
      y: my + 392,
      w: mw - 200,
      h: 34,
      radius: 10,
      fill: 'transparent',
      color: THEME.inkSub,
      fontSize: 13,
      label: '返回主页'
    });
  }

  function renderToast(ctx, state) {
    if (!state.toastMsg || state.toastTimer <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.toastTimer * 2.5);
    fillRoundRect(ctx, 45, 744, 300, 40, 20, 'rgba(15, 23, 42, 0.94)', 'rgba(56, 189, 248, 0.4)', 1.2);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toastMsg, 195, 764.5);
    ctx.restore();
  }

  function render(ctx, state, safeTop) {
    const hitAreas = [];
    if (state.screen === 'home') {
      renderHome(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'play' && state.play) {
      renderPlay(ctx, state, hitAreas, safeTop);
    }

    if (state.modal === 'fail' && state.play) {
      renderFailModal(ctx, state, hitAreas);
    } else if (state.modal === 'win' && state.play) {
      renderWinModal(ctx, state, hitAreas);
    }

    renderToast(ctx, state);
    state.hitAreas = hitAreas;
  }

  const exported = {
    THEME: THEME,
    render: render
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
