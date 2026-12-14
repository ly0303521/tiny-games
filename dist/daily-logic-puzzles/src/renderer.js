(function (root) {
  const Queens =
    typeof module !== 'undefined' && module.exports
      ? require('./queens-engine.js')
      : root.DailyLogic.Queens;

  const THEME = {
    bg: '#F3FAF2',
    surface: '#FFFFFF',
    surfaceMuted: '#E5F0E7',
    ink: '#193C3C',
    inkSub: '#476866',
    inkLight: '#74908A',
    border: '#C3D9CF',
    queensAccent: '#6544BC',
    queensSoft: '#EFEAFF',
    zipAccent: '#1667A4',
    zipSoft: '#E8F2FF',
    tangoAccent: '#AD501F',
    tangoSoft: '#FEF3C7',
    gold: '#F59E0B',
    goldDark: '#B45309',
    success: '#16A34A',
    successSoft: '#DCFCE7',
    danger: '#EF4444',
    dangerSoft: '#FEE2E2'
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

  // Crisp vector crown (no emoji font quirks across platforms)
  function drawCrown(ctx, cx, cy, size, fillColor, strokeColor) {
    const s = size * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(-s * 0.82, s * 0.52);
    ctx.lineTo(-s * 0.94, -s * 0.34);
    ctx.lineTo(-s * 0.4, s * 0.05);
    ctx.lineTo(0, -s * 0.62);
    ctx.lineTo(s * 0.4, s * 0.05);
    ctx.lineTo(s * 0.94, -s * 0.34);
    ctx.lineTo(s * 0.82, s * 0.52);
    ctx.closePath();

    ctx.fillStyle = fillColor || '#F59E0B';
    ctx.fill();
    ctx.lineWidth = Math.max(1.4, size * 0.065);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeColor || '#193C3C';
    ctx.stroke();

    // Base band
    roundRectPath(ctx, -s * 0.82, s * 0.54, s * 1.64, s * 0.22, s * 0.09);
    ctx.fillStyle = strokeColor || '#193C3C';
    ctx.fill();

    // Three jewel dots at crown tips
    const tips = [
      [-s * 0.94, -s * 0.38],
      [0, -s * 0.68],
      [s * 0.94, -s * 0.38]
    ];
    for (let i = 0; i < tips.length; i++) {
      ctx.beginPath();
      ctx.arc(tips[i][0], tips[i][1], Math.max(1.6, size * 0.075), 0, Math.PI * 2);
      ctx.fillStyle = fillColor || '#F59E0B';
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawXMark(ctx, cx, cy, size, color) {
    const r = size * 0.2;
    ctx.save();
    ctx.strokeStyle = color || 'rgba(28, 25, 23, 0.45)';
    ctx.lineWidth = Math.max(1.8, size * 0.065);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
    ctx.restore();
  }

  function lerpColor(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function zipColorAt(t) {
    if (t < 0.5) return lerpColor('#06B6D4', '#1667A4', t * 2);
    return lerpColor('#1667A4', '#7C3AED', (t - 0.5) * 2);
  }

  function registerHit(hitAreas, id, x, y, w, h, data) {
    hitAreas.push({ id: id, x: x, y: y, w: w, h: h, data: data });
  }

  function drawButton(ctx, hitAreas, opts) {
    const x = opts.x;
    const y = opts.y;
    const w = opts.w;
    const h = opts.h;
    const r = opts.radius !== undefined ? opts.radius : 12;

    if (h >= 50) fillRoundRect(ctx, x, y + 4, w, h, r, '#AAC8BB');
    if (opts.shadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(28, 25, 23, 0.1)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      fillRoundRect(ctx, x, y, w, h, r, opts.fill || THEME.surface, opts.stroke, opts.lineWidth);
      ctx.restore();
    } else {
      fillRoundRect(ctx, x, y, w, h, r, opts.fill || THEME.surface, opts.stroke, opts.lineWidth);
    }

    ctx.fillStyle = opts.color || THEME.ink;
    ctx.font = (opts.bold ? '700 ' : '600 ') + (opts.fontSize || 14) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -6 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = opts.subcolor || THEME.inkSub;
      ctx.font = '500 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 11);
    }

    if (opts.id) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  function drawSun(ctx, cx, cy, size, strokeColor) {
    const r = size * 0.27;
    ctx.save();
    ctx.translate(cx, cy);
    // Warm golden rays
    ctx.strokeStyle = strokeColor || '#EA580C';
    ctx.lineWidth = Math.max(1.8, size * 0.068);
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * (r + size * 0.08), Math.sin(ang) * (r + size * 0.08));
      ctx.lineTo(Math.cos(ang) * (r + size * 0.19), Math.sin(ang) * (r + size * 0.19));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.strokeStyle = strokeColor || '#B45309';
    ctx.lineWidth = Math.max(1.5, size * 0.055);
    ctx.stroke();
    ctx.restore();
  }

  function drawMoon(ctx, cx, cy, size, fillColor) {
    const r = size * 0.34;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0.35, Math.PI * 2 - 0.95, false);
    ctx.arc(r * 0.42, -r * 0.22, r * 0.78, Math.PI * 2 - 0.85, 0.55, true);
    ctx.closePath();
    ctx.fillStyle = fillColor || '#3B82F6';
    ctx.fill();
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = Math.max(1.4, size * 0.055);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  const modes = [
    {
      key: 'queens',
      title: '皇冠谜题',
      size: 7,
      desc: '每行、每列、每个色块各一顶皇冠',
      paper: '#E8DFFF',
      accent: '#6544BC'
    },
    {
      key: 'zip',
      title: '极速连线',
      size: 6,
      desc: '从 1 出发，按顺序一笔走满全盘',
      paper: '#CDEFFF',
      accent: '#1667A4'
    },
    {
      key: 'tango',
      title: '日月平衡',
      size: 6,
      desc: '日月各半，相同图案不能连成三个',
      paper: '#FFE6B7',
      accent: '#AD501F'
    }
  ];

  function text(ctx, value, x, y, size, color, align, weight) {
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.font = (weight || 700) + ' ' + size + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(value, x, y);
  }

  function dot(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function sparkle(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      ctx.lineTo(0, -1);
      ctx.lineTo(0.25, -0.25);
      ctx.rotate(Math.PI / 2);
    }
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawPaper(ctx) {
    ctx.fillStyle = '#DDEBE3';
    for (let i = -230; i < 1084; i += 22) {
      ctx.fillRect(i, -240, 0.65, 1324);
      ctx.fillRect(-240, i, 870, 0.65);
    }
  }

  // A little desk companion peeks over the daily checklist.
  function drawRabbit(ctx, x, y, t) {
    const ink = THEME.ink;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 2) * 2);
    ctx.rotate(0.09);
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * 13, -17);
      ctx.rotate(dir * 0.21);
      fillRoundRect(ctx, -8, -31, 16, 40, 8, '#FFFEF6', ink, 2.6);
      fillRoundRect(ctx, -4, -26, 8, 24, 4, '#FFC7BB');
      ctx.restore();
    }
    fillRoundRect(ctx, -34, -22, 68, 51, 25, '#FFFEF6', ink, 2.6);
    for (const dir of [-1, 1]) {
      dot(ctx, dir * 20, 6, 5, '#FFB7A7');
      const h = t % 3.8 < 0.14 ? 2 : 7;
      fillRoundRect(ctx, dir * 12 - 2, -h / 2, 4, h, 2, ink);
      ctx.beginPath();
      ctx.arc(dir * 3, 4, 3, 0, Math.PI);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.rotate(0.63);
    fillRoundRect(ctx, 19, -46, 13, 61, 4, '#FFCA45', ink, 2.5);
    fillRoundRect(ctx, 19, -51, 13, 11, 3, '#FF927E', ink, 2.5);
    ctx.fillStyle = '#FFFAE3';
    ctx.fillRect(21, -39, 9, 5);
    ctx.restore();
    sparkle(ctx, x - 48, y - 18, 8 + Math.sin(t * 4) * 2, '#ED992A');
    sparkle(ctx, x + 53, y + 3, 6, '#369484');
  }

  const regions = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
  const colors = ['#C6B4FF', '#FFBBAB', '#A2E9C9', '#FFE495'];

  function drawSticker(ctx, index, t) {
    ctx.save();
    ctx.rotate((index === 1 ? -0.13 : 0.12) + Math.sin(t * 1.8) * 0.035);
    fillRoundRect(ctx, -39, -35, 78, 78, 14, 'rgba(25,49,56,.15)');
    fillRoundRect(ctx, -39, -39, 78, 78, 14, '#FFF');
    fillRoundRect(ctx, -34, -34, 68, 68, 10, '#FFFCF1', THEME.ink, 2);
    ctx.save();
    roundRectPath(ctx, -33, -33, 66, 66, 9);
    ctx.clip();
    const n = index === 1 ? 3 : 2;
    const s = 66 / n;
    for (let i = 0; i < n * n; i++) {
      const x = -33 + (i % n) * s,
        y = -33 + Math.floor(i / n) * s;
      ctx.fillStyle = index === 0 ? colors[i] : '#FFFEF8';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = '#26474940';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, s, s);
      if (index === 2) (i === 0 || i === 3 ? drawSun : drawMoon)(ctx, x + s / 2, y + s / 2, 27);
    }
    ctx.restore();
    if (index === 0) {
      drawCrown(ctx, 0, 0, 44, '#FFD747', THEME.ink);
      sparkle(ctx, -22, -24, 6, '#FFFFFF');
      sparkle(ctx, 23, 23, 5, '#FFFFFF');
    } else if (index === 1) {
      ctx.beginPath();
      ctx.moveTo(-22, -22);
      ctx.lineTo(22, -22);
      ctx.lineTo(22, 0);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-22, 22);
      ctx.lineTo(22, 22);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#3499FF';
      ctx.stroke();
      [
        [-22, -22],
        [0, 0],
        [22, 22]
      ].forEach(([x, y], i) => {
        dot(ctx, x, y, 10, THEME.ink);
        text(ctx, i + 1, x, y, 12, '#FFFFFF');
      });
    }
    ctx.restore();
  }

  function renderHome(ctx, state, hitAreas, safeTop) {
    const ink = THEME.ink;
    const top = Math.max(30, safeTop + 6);
    const t = state.time;
    const records = modes.map((m) => (state.stats.dailyDone || {})[state.todayKey + ':' + m.key]);
    const count = records.filter(Boolean).length;
    text(
      ctx,
      state.todayKey.replace(/-/g, ' . ') + '    /    第 ' + state.dayNumber + ' 期',
      22,
      top + 12,
      12,
      THEME.inkSub,
      'left'
    );
    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 315,
      y: top - 6,
      w: 55,
      h: 34,
      radius: 17,
      fill: '#FFFFFF',
      stroke: THEME.border,
      fontSize: 12,
      label: state.soundEnabled ? '音效开' : '静音'
    });
    fillRoundRect(ctx, 23, top + 66, 155, 11, 6, '#FFDB69');
    text(ctx, '每日逻辑', 19, top + 52, 40, ink, 'left', 900);
    sparkle(ctx, 193, top + 39, 9, '#FF9F60');
    drawRabbit(ctx, 276, top + 79, t);
    const bar = top + 92;
    fillRoundRect(ctx, 19, bar, 352, 45, 16, ink);
    text(ctx, count === 3 ? '今日全通关' : '今日进度', 35, bar + 22, 14, '#FFFFFF', 'left');
    text(ctx, count + ' / 3', 127, bar + 22, 15, '#FFE28B');
    records.forEach((rec, i) => {
      fillRoundRect(ctx, 157 + i * 27, bar + 18, 22, 8, 4, rec ? '#84E9B5' : '#557270');
    });
    text(ctx, '连胜 ' + (state.stats.streak || 0) + ' 天', 352, bar + 22, 13, '#FFF6D6', 'right');
    for (const x of [251, 297]) fillRoundRect(ctx, x - 9, bar - 6, 18, 13, 7, '#FFFEF6', ink, 2.4);

    const cardH = Math.min(163, (711 - top - 155) / 3 - 13);
    modes.forEach((m, i) => {
      const y = top + 155 + (cardH + 13) * i;
      const rec = records[i];
      fillRoundRect(ctx, 18, y + 4, 354, cardH, 22, '#254845');
      fillRoundRect(ctx, 18, y, 354, cardH, 22, m.paper, ink, 2);
      text(ctx, m.title, 36, y + 30, 23, ink, 'left', 900);
      text(
        ctx,
        rec ? '已过 ' + formatTime(rec.time) : m.size + ' × ' + m.size,
        142,
        y + 32,
        13,
        m.accent,
        'left'
      );
      text(ctx, m.desc, 36, y + 58, 13, ink, 'left', 500);
      ctx.save();
      ctx.translate(307, y + (cardH < 150 ? 49 : 57) + 3 * Math.sin(t * 2 + i * 1.4));
      if (cardH < 150) ctx.scale(0.82, 0.82);
      drawSticker(ctx, i, t + i);
      ctx.restore();
      const by = y + cardH - 54;
      const id = 'start_' + m.key;
      drawButton(ctx, hitAreas, {
        id: id + '_daily',
        x: 34,
        y: by,
        w: 132,
        h: 40,
        radius: 13,
        fill: m.accent,
        color: '#FFFFFF',
        bold: true,
        fontSize: 15,
        label: rec ? '再玩一次' : '今日挑战  →'
      });
      drawButton(ctx, hitAreas, {
        id: id + '_practice',
        x: 174,
        y: by,
        w: 104,
        h: 40,
        radius: 13,
        fill: 'rgba(255,255,255,.73)',
        fontSize: 13,
        label: '闯关 · ' + (state.stats[m.key + 'Level'] || 1)
      });
      drawButton(ctx, hitAreas, {
        id: 'demo_' + m.key,
        x: 283,
        y: by,
        w: 77,
        h: 40,
        fill: 'transparent',
        fontSize: 13,
        color: m.accent,
        label: '▶ 演示'
      });
    });

    const foot = top + 155 + 3 * (cardH + 13) + 17;
    ['累计通关', '最佳连胜', '零提示通关'].forEach((label, i) => {
      const x = 78 + 117 * i;
      text(
        ctx,
        [state.stats.totalSolved || 0, (state.stats.bestStreak || 0) + ' 天', state.stats.perfectCount || 0][i],
        x,
        foot,
        19,
        ink
      );
      text(ctx, label, x, foot + 23, 12, THEME.inkSub);
      if (i) fillRoundRect(ctx, x - 59, foot - 5, 1, 31, 1, '#B1CCC0');
    });
  }

  function renderPlayHeader(ctx, state, hitAreas, safeTop, title, subtitle) {
    const y = Math.max(42,safeTop + 10);
    const mode = modes.find(m => m.key === state.screen);
    fillRoundRect(ctx, 122, y + 13, 146, 10, 5, mode.paper);

    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: 18,
      y: y,
      w: 64,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 13,
      label: '← 返回'
    });

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 17px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 195, y + 11);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11px "PingFang SC", sans-serif';
    ctx.fillText(subtitle, 195, y + 28);

    drawButton(ctx, hitAreas, {
      id: 'open_rules',
      x: 285,
      y: y,
      w: 46,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 14,
      label: '演示'
    });

    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 336,
      y: y,
      w: 36,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      fontSize: 13,
      label: state.soundEnabled ? '🔊' : '🔇'
    });

    return y + 64;
  }

  function getBoardRect(topY) {
    const boardSize = 354;
    return {
      x: Math.round((390 - boardSize) * 0.5),
      y: topY,
      size: boardSize
    };
  }

  function renderQueens(ctx, state, hitAreas, safeTop) {
    const q = state.queens;
    const puzzle = q.puzzle;
    const n = puzzle.size;

    const title = q.isDaily ? '每日皇冠 · 第 ' + state.dayNumber + ' 期' : '皇冠练习 · 第 ' + q.practiceLevel + ' 关';
    const subtitle = n + '×' + n + ' 唯一解逻辑谜题';
    let y = renderPlayHeader(ctx, state, hitAreas, safeTop, title, subtitle);

    // Status bar
    fillRoundRect(ctx, 18, y, 354, 42, 13, THEME.surface, THEME.border, 1.2);
    ctx.fillStyle = THEME.ink;
    ctx.font = '700 14px "PingFang SC", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('⏱ ' + formatTime(q.elapsed), 32, y + 21);

    ctx.textAlign = 'center';
    ctx.fillStyle = q.evalResult.conflicts.size > 0 ? THEME.danger : THEME.ink;
    ctx.fillText('👑 ' + q.evalResult.crownCount + ' / ' + n, 172, y + 21);

    // Auto-X toggle button inside status bar
    drawButton(ctx, hitAreas, {
      id: 'toggle_autox',
      x: 244,
      y: y + 6,
      w: 118,
      h: 30,
      radius: 9,
      fill: q.autoX ? THEME.queensSoft : THEME.surfaceMuted,
      stroke: q.autoX ? THEME.queensAccent : THEME.border,
      color: q.autoX ? THEME.queensAccent : THEME.inkSub,
      bold: true,
      fontSize: 12,
      label: q.autoX ? '自动标×: 开' : '自动标×: 关'
    });

    y += 68;
    const rect = getBoardRect(y);
    state.boardRect = rect;
    const cellSize = rect.size / n;

    // Gentle shake offset on conflict
    let shakeX = 0;
    if (state.shakeTimer > 0) {
      shakeX = Math.sin(state.shakeTimer * 52) * 5 * Math.min(1, state.shakeTimer * 4);
    }

    ctx.save();
    ctx.translate(shakeX, 0);

    // Board outer drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(28, 25, 23, 0.12)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, '#FFFFFF', null);
    ctx.restore();

    // Clip to rounded board
    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.size, rect.size, 14);
    ctx.clip();

    // 1. Fill region colors
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const reg = puzzle.regions[r][c];
        const pal = Queens.REGION_PALETTE[reg % Queens.REGION_PALETTE.length];
        const cx = rect.x + c * cellSize;
        const cy = rect.y + r * cellSize;
        ctx.fillStyle = pal.fill;
        ctx.fillRect(cx, cy, cellSize + 0.6, cellSize + 0.6);

        // Conflict hatch tint
        if (q.evalResult.conflicts.has(r + ',' + c)) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.fillRect(cx, cy, cellSize, cellSize);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy + cellSize * 0.5);
          ctx.lineTo(cx + cellSize * 0.5, cy);
          ctx.moveTo(cx, cy + cellSize);
          ctx.lineTo(cx + cellSize, cy);
          ctx.moveTo(cx + cellSize * 0.5, cy + cellSize);
          ctx.lineTo(cx + cellSize, cy + cellSize * 0.5);
          ctx.stroke();
        }
      }
    }

    // 2. Subtle grid lines
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      ctx.moveTo(rect.x + i * cellSize, rect.y);
      ctx.lineTo(rect.x + i * cellSize, rect.y + rect.size);
      ctx.moveTo(rect.x, rect.y + i * cellSize);
      ctx.lineTo(rect.x + rect.size, rect.y + i * cellSize);
      ctx.stroke();
    }

    // 3. Bold dark boundaries between distinct regions
    ctx.strokeStyle = '#193C3C';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const reg = puzzle.regions[r][c];
        const cx = rect.x + c * cellSize;
        const cy = rect.y + r * cellSize;
        if (c + 1 < n && puzzle.regions[r][c + 1] !== reg) {
          ctx.moveTo(cx + cellSize, cy);
          ctx.lineTo(cx + cellSize, cy + cellSize);
        }
        if (r + 1 < n && puzzle.regions[r + 1][c] !== reg) {
          ctx.moveTo(cx, cy + cellSize);
          ctx.lineTo(cx + cellSize, cy + cellSize);
        }
      }
    }
    ctx.stroke();

    // 4. Hint pulse highlight
    if (q.hintCell && q.hintTimer > 0) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * 9);
      const hx = rect.x + q.hintCell.c * cellSize;
      const hy = rect.y + q.hintCell.r * cellSize;
      ctx.fillStyle = 'rgba(245, 158, 11, ' + (0.2 + 0.25 * pulse) + ')';
      ctx.fillRect(hx + 2, hy + 2, cellSize - 4, cellSize - 4);
      ctx.strokeStyle = '#AD501F';
      ctx.lineWidth = 3;
      ctx.strokeRect(hx + 3, hy + 3, cellSize - 6, cellSize - 6);
    }

    // 5. Marks (X and Crowns with pop animation)
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const val = q.board[r][c];
        if (val === 0) continue;
        const cx = rect.x + (c + 0.5) * cellSize;
        const cy = rect.y + (r + 0.5) * cellSize;
        const animKey = r + ',' + c;
        const popT = q.cellAnims[animKey] || 0;
        const scalePop = popT > 0 ? 1 + Math.sin(popT * Math.PI) * 0.22 : 1;

        ctx.save();
        ctx.translate(cx, cy);
        if (val === 2) burst(ctx, 0, 0, cellSize, 1 - popT, THEME.queensAccent);
        ctx.scale(scalePop, scalePop);
        if (val === 1) {
          drawXMark(ctx, 0, 0, cellSize, 'rgba(28, 25, 23, 0.5)');
        } else if (val === 2) {
          const isConf = q.evalResult.conflicts.has(animKey);
          drawCrown(
            ctx,
            0,
            0,
            cellSize * 0.64,
            isConf ? '#EF4444' : '#F59E0B',
            isConf ? '#7F1D1D' : '#193C3C'
          );
        }
        ctx.restore();
      }
    }

    ctx.restore(); // end clip

    // Outer crisp border
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, null, '#193C3C', 2.8);
    ctx.restore(); // end shake

    // Dynamic feedback pill below board
    let belowY = rect.y + rect.size + 14;
    if (q.evalResult.reason) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 10, THEME.dangerSoft, '#FCA5A5', 1);
      ctx.fillStyle = '#B91C1C';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚠️ ' + q.evalResult.reason, 195, belowY + 17.5);
    } else if (q.hintMsg && q.hintTimer > 0) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 10, '#FEF3C7', '#FCD34D', 1);
      ctx.fillStyle = '#92400E';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💡 ' + q.hintMsg, 195, belowY + 17.5);
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('轻点 1 次标 × · 再点放 👑 · 按住拖动可批量标 ×', 195, belowY + 17);
    }

    // Bottom Action Dock
    const dockY = belowY + 60;
    const btnW = 82;
    const gap = 8.6;
    const freeLeft = Math.max(0, 2 - q.hintsUsed);

    drawButton(ctx, hitAreas, {
      id: 'queens_undo',
      x: 18,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      color: q.history.length > 0 ? THEME.ink : THEME.inkLight,
      bold: true,
      fontSize: 13,
      label: '↩ 撤销'
    });

    drawButton(ctx, hitAreas, {
      id: 'queens_clear',
      x: 18 + (btnW + gap),
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 13,
      label: '清空'
    });

    drawButton(ctx, hitAreas, {
      id: 'queens_hint',
      x: 18 + (btnW + gap) * 2,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.queensSoft,
      stroke: THEME.queensAccent,
      color: THEME.queensAccent,
      bold: true,
      fontSize: 13,
      label: '💡 提示',
      sublabel: freeLeft > 0 ? '免费 ×' + freeLeft : '🎬 广告解锁',
      subcolor: THEME.queensAccent
    });

    drawButton(ctx, hitAreas, {
      id: q.isDaily ? 'switch_to_zip_daily' : 'queens_next_level',
      x: 18 + (btnW + gap) * 3,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: '#193C3C',
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: q.isDaily ? '玩连线' : '换一题',
      sublabel: q.isDaily ? '今日第2题' : '新随机关',
      subcolor: '#D6D3D1'
    });
  }

  function renderZip(ctx, state, hitAreas, safeTop) {
    const z = state.zip;
    const puzzle = z.puzzle;
    const n = puzzle.size;
    const total = n * n;

    const title = z.isDaily ? '每日连线 · 第 ' + state.dayNumber + ' 期' : '连线练习 · 第 ' + z.practiceLevel + ' 关';
    const subtitle = n + '×' + n + ' 一笔画满全部格子';
    let y = renderPlayHeader(ctx, state, hitAreas, safeTop, title, subtitle);

    // Status bar
    fillRoundRect(ctx, 18, y, 354, 42, 13, THEME.surface, THEME.border, 1.2);
    ctx.fillStyle = THEME.ink;
    ctx.font = '700 14px "PingFang SC", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('⏱ ' + formatTime(z.elapsed), 32, y + 21);

    ctx.textAlign = 'center';
    ctx.fillStyle = THEME.zipAccent;
    ctx.fillText('已连 ' + z.path.length + ' / ' + total, 182, y + 21);

    // Next checkpoint pill
    const nextNum = Math.min(puzzle.checkpoints.length, z.nextCpIdx + 1);
    fillRoundRect(ctx, 260, y + 7, 100, 28, 9, THEME.zipSoft, null);
    ctx.fillStyle = THEME.zipAccent;
    ctx.font = '700 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('下一目标: ' + nextNum, 310, y + 21.5);

    y += 68;
    const rect = getBoardRect(y);
    state.boardRect = rect;
    const cellSize = rect.size / n;

    let shakeX = 0;
    if (state.shakeTimer > 0) {
      shakeX = Math.sin(state.shakeTimer * 52) * 5 * Math.min(1, state.shakeTimer * 4);
    }

    ctx.save();
    ctx.translate(shakeX, 0);

    // Board shadow & frame
    ctx.save();
    ctx.shadowColor = 'rgba(28, 25, 23, 0.12)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, '#FFFFFF', null);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.size, rect.size, 14);
    ctx.clip();

    // 1. Subtle checkerboard background
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#F8F7F4';
        ctx.fillRect(rect.x + c * cellSize, rect.y + r * cellSize, cellSize + 0.5, cellSize + 0.5);
      }
    }

    // 2. Soft visited cell glow tint + highlight missed empty cells if finished early
    const visitedSet = new Set(z.path);
    const finalCell = puzzle.checkpoints[puzzle.checkpoints.length - 1];
    const onFinalEarly = z.path.length > 0 && z.path[z.path.length - 1] === finalCell && z.path.length < total;
    const showMissing = onFinalEarly || z.highlightEmptyTimer > 0;

    for (let i = 0; i < z.path.length; i++) {
      const idx = z.path[i];
      const r = (idx / n) | 0;
      const c = idx % n;
      const t = total > 1 ? i / (total - 1) : 0;
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = zipColorAt(t);
      ctx.fillRect(rect.x + c * cellSize, rect.y + r * cellSize, cellSize + 0.5, cellSize + 0.5);
      ctx.restore();
    }

    if (showMissing) {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 8);
      for (let idx = 0; idx < total; idx++) {
        if (visitedSet.has(idx)) continue;
        const r = (idx / n) | 0;
        const c = idx % n;
        const cx = rect.x + c * cellSize;
        const cy = rect.y + r * cellSize;
        ctx.fillStyle = 'rgba(245, 158, 11, ' + (0.2 + 0.22 * pulse) + ')';
        ctx.fillRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
        ctx.strokeStyle = '#AD501F';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx + 3, cy + 3, cellSize - 6, cellSize - 6);
      }
    }

    // 3. Subtle grid lines
    ctx.strokeStyle = '#E6E1D8';
    ctx.lineWidth = 1.2;
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      ctx.moveTo(rect.x + i * cellSize, rect.y);
      ctx.lineTo(rect.x + i * cellSize, rect.y + rect.size);
      ctx.moveTo(rect.x, rect.y + i * cellSize);
      ctx.lineTo(rect.x + rect.size, rect.y + i * cellSize);
      ctx.stroke();
    }

    // 4. Vibrant gradient ribbon path (drawn segment-by-segment for smooth color progression)
    if (z.path.length >= 2) {
      const ribbonW = cellSize * 0.44;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = ribbonW;
      for (let i = 0; i < z.path.length - 1; i++) {
        const a = z.path[i];
        const b = z.path[i + 1];
        const ax = rect.x + ((a % n) + 0.5) * cellSize;
        const ay = rect.y + (((a / n) | 0) + 0.5) * cellSize;
        const bx = rect.x + ((b % n) + 0.5) * cellSize;
        const by = rect.y + (((b / n) | 0) + 0.5) * cellSize;
        const t = i / Math.max(1, total - 1);
        ctx.strokeStyle = zipColorAt(t);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
    }

    // Current path head pulse ring
    if (z.path.length >= 1) {
      const head = z.path[z.path.length - 1];
      const hx = rect.x + ((head % n) + 0.5) * cellSize;
      const hy = rect.y + (((head / n) | 0) + 0.5) * cellSize;
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 6);
      ctx.beginPath();
      ctx.arc(hx, hy, cellSize * (0.28 + 0.07 * pulse), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(37, 99, 235, ' + (0.45 - 0.2 * pulse) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    if (z.path.length > 1) {
      const a = z.path[z.path.length - 2], b = z.path[z.path.length - 1];
      const u = state.time * 2 % 1;
      sparkle(ctx, rect.x + (a % n * (1-u) + b % n * u + 0.5) * cellSize,
        rect.y + (Math.floor(a/n)*(1-u) + Math.floor(b/n)*u + 0.5) * cellSize, 7, '#FFFFFF');
    }

    // 5. Crisp dark walls between blocked cells
    ctx.strokeStyle = '#193C3C';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < puzzle.walls.length; i++) {
      const parts = puzzle.walls[i].split('-');
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      const ar = (a / n) | 0;
      const ac = a % n;
      const br = (b / n) | 0;
      const bc = b % n;
      if (ar === br) {
        // Vertical wall between (ar, ac) and (br, bc)
        const wx = rect.x + Math.max(ac, bc) * cellSize;
        const wy = rect.y + ar * cellSize;
        ctx.moveTo(wx, wy + 4);
        ctx.lineTo(wx, wy + cellSize - 4);
      } else {
        // Horizontal wall between (ar, ac) and (br, bc)
        const wx = rect.x + ac * cellSize;
        const wy = rect.y + Math.max(ar, br) * cellSize;
        ctx.moveTo(wx + 4, wy);
        ctx.lineTo(wx + cellSize - 4, wy);
      }
    }
    ctx.stroke();

    // 6. Numbered Checkpoints
    const cpRadius = Math.min(20, cellSize * 0.31);
    for (let i = 0; i < puzzle.checkpoints.length; i++) {
      const cell = puzzle.checkpoints[i];
      const r = (cell / n) | 0;
      const c = cell % n;
      const cx = rect.x + (c + 0.5) * cellSize;
      const cy = rect.y + (r + 0.5) * cellSize;
      const visitedIdx = z.path.indexOf(cell);
      const isVisited = visitedIdx !== -1;
      const isNext = i === z.nextCpIdx;

      if (isNext && !z.solved) {
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 5);
        ctx.beginPath();
        ctx.arc(cx, cy, cpRadius + 4 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.35)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, cpRadius, 0, Math.PI * 2);
      ctx.fillStyle = isVisited ? '#193C3C' : '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isVisited ? '#FFFFFF' : '#193C3C';
      ctx.stroke();

      ctx.fillStyle = isVisited ? '#FFFFFF' : '#193C3C';
      ctx.font = '800 ' + Math.round(cpRadius * 1.05) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), cx, cy + 1);
    }

    ctx.restore(); // end clip

    // Outer frame
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, null, '#193C3C', 2.8);
    ctx.restore(); // end shake

    // Feedback / guidance strip
    let belowY = rect.y + rect.size + 14;
    if (z.warnMsg && z.warnTimer > 0) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 10, THEME.dangerSoft, '#FCA5A5', 1);
      ctx.fillStyle = '#B91C1C';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚠️ ' + z.warnMsg, 195, belowY + 17.5);
    } else if (z.hintMsg && z.hintTimer > 0) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 10, '#FEF3C7', '#FCD34D', 1);
      ctx.fillStyle = '#92400E';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💡 ' + z.hintMsg, 195, belowY + 17.5);
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('按住拖动连线 · 往回拖或点旧格子可快速回退', 195, belowY + 17);
    }

    // Bottom Dock
    const dockY = belowY + 60;
    const btnW = 82;
    const gap = 8.6;
    const freeLeft = Math.max(0, 2 - z.hintsUsed);

    drawButton(ctx, hitAreas, {
      id: 'zip_step_back',
      x: 18,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      color: z.path.length > 1 ? THEME.ink : THEME.inkLight,
      bold: true,
      fontSize: 13,
      label: '↩ 退一步'
    });

    drawButton(ctx, hitAreas, {
      id: 'zip_reset',
      x: 18 + (btnW + gap),
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 13,
      label: '重画'
    });

    drawButton(ctx, hitAreas, {
      id: 'zip_hint',
      x: 18 + (btnW + gap) * 2,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.zipSoft,
      stroke: THEME.zipAccent,
      color: THEME.zipAccent,
      bold: true,
      fontSize: 13,
      label: '💡 提示',
      sublabel: freeLeft > 0 ? '免费 ×' + freeLeft : '🎬 广告解锁',
      subcolor: THEME.zipAccent
    });

    drawButton(ctx, hitAreas, {
      id: z.isDaily ? 'switch_to_tango_daily' : 'zip_next_level',
      x: 18 + (btnW + gap) * 3,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: '#193C3C',
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: z.isDaily ? '玩日月' : '换一题',
      sublabel: z.isDaily ? '今日第3题' : '新随机关',
      subcolor: '#D6D3D1'
    });
  }

  function renderTango(ctx, state, hitAreas, safeTop) {
    const t = state.tango;
    const puzzle = t.puzzle;
    const n = puzzle.size;
    const half = n / 2;

    const title = t.isDaily ? '每日日月 · 第 ' + state.dayNumber + ' 期' : '日月练习 · 第 ' + t.practiceLevel + ' 关';
    const subtitle = n + '×' + n + ' 每行列各 ' + half + ' 个太阳与月亮';
    let y = renderPlayHeader(ctx, state, hitAreas, safeTop, title, subtitle);

    // Status bar
    fillRoundRect(ctx, 18, y, 354, 42, 13, THEME.surface, THEME.border, 1.2);
    ctx.fillStyle = THEME.ink;
    ctx.font = '700 14px "PingFang SC", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('⏱ ' + formatTime(t.elapsed), 32, y + 21);

    ctx.textAlign = 'center';
    ctx.fillStyle = t.evalResult.conflicts.size > 0 ? THEME.danger : THEME.tangoAccent;
    ctx.fillText('已填 ' + t.evalResult.filled + ' / ' + t.evalResult.total, 182, y + 21);

    fillRoundRect(ctx, 256, y + 7, 104, 28, 9, THEME.tangoSoft, null);
    ctx.fillStyle = THEME.tangoAccent;
    ctx.font = '700 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('每行列 ' + half + '☀️ ' + half + '🌙', 308, y + 21.5);

    y += 68;
    const rect = getBoardRect(y);
    state.boardRect = rect;
    const cellSize = rect.size / n;

    let shakeX = 0;
    if (state.shakeTimer > 0) {
      shakeX = Math.sin(state.shakeTimer * 52) * 5 * Math.min(1, state.shakeTimer * 4);
    }

    ctx.save();
    ctx.translate(shakeX, 0);

    ctx.save();
    ctx.shadowColor = 'rgba(28, 25, 23, 0.12)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, '#FFFFFF', null);
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.size, rect.size, 14);
    ctx.clip();

    // 1. Cell backgrounds (subtle cream for editable, warm oat tint for locked givens)
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cx = rect.x + c * cellSize;
        const cy = rect.y + r * cellSize;
        const isGiven = puzzle.givens[r][c] !== 0;
        const isConf = t.evalResult.conflicts.has(r + ',' + c);

        ctx.fillStyle = isConf ? '#FEE2E2' : isGiven ? '#EFEAE0' : '#FFFFFF';
        ctx.fillRect(cx, cy, cellSize + 0.5, cellSize + 0.5);

        if (isGiven) {
          ctx.fillStyle = 'rgba(28,25,23,0.22)';
          ctx.beginPath();
          ctx.arc(cx + cellSize - 8, cy + 8, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2. Grid lines
    ctx.strokeStyle = '#DDD6C8';
    ctx.lineWidth = 1.4;
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      ctx.moveTo(rect.x + i * cellSize, rect.y);
      ctx.lineTo(rect.x + i * cellSize, rect.y + rect.size);
      ctx.moveTo(rect.x, rect.y + i * cellSize);
      ctx.lineTo(rect.x + rect.size, rect.y + i * cellSize);
      ctx.stroke();
    }

    // 3. Hint highlight
    if (t.hintCell && t.hintTimer > 0) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * 9);
      const hx = rect.x + t.hintCell.c * cellSize;
      const hy = rect.y + t.hintCell.r * cellSize;
      ctx.fillStyle = 'rgba(245, 158, 11, ' + (0.2 + 0.25 * pulse) + ')';
      ctx.fillRect(hx + 2, hy + 2, cellSize - 4, cellSize - 4);
      ctx.strokeStyle = '#AD501F';
      ctx.lineWidth = 3;
      ctx.strokeRect(hx + 3, hy + 3, cellSize - 6, cellSize - 6);
    }

    // 4. Sun & Moon icons
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const val = t.board[r][c];
        if (val === 0) continue;
        const cx = rect.x + (c + 0.5) * cellSize;
        const cy = rect.y + (r + 0.5) * cellSize;
        const popT = t.cellAnims[r + ',' + c] || 0;
        const sc = popT > 0 ? 1 + Math.sin(popT * Math.PI) * 0.2 : 1;

        ctx.save();
        ctx.translate(cx, cy);
        burst(ctx, 0, 0, cellSize, 1 - popT, val === 1 ? THEME.gold : THEME.zipAccent);
        ctx.scale(sc, sc);
        if (val === 1) {
          drawSun(ctx, 0, 0, cellSize * 0.72);
        } else if (val === 2) {
          drawMoon(ctx, 0, 0, cellSize * 0.72);
        }
        ctx.restore();
      }
    }

    ctx.restore(); // end clip

    // Outer frame
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, null, '#193C3C', 2.8);

    // 5. Edge Clues ('=' and '×') rendered crisp right on cell dividers!
    const badgeR = Math.min(11, Math.max(8, cellSize * 0.17));
    for (let i = 0; i < puzzle.clues.length; i++) {
      const cl = puzzle.clues[i];
      const mx = rect.x + ((cl.c1 + cl.c2) * 0.5 + 0.5) * cellSize;
      const my = rect.y + ((cl.r1 + cl.r2) * 0.5 + 0.5) * cellSize;
      const bad = t.evalResult.badClues.has(i);

      ctx.beginPath();
      ctx.arc(mx, my, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = bad ? '#FEE2E2' : '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = bad ? '#DC2626' : '#193C3C';
      ctx.stroke();

      ctx.fillStyle = bad ? '#DC2626' : '#193C3C';
      ctx.font = '800 ' + Math.round(badgeR * 1.35) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cl.type === '=' ? '=' : '×', mx, my + 0.5);
    }

    ctx.restore(); // end shake

    // Feedback strip
    let belowY = rect.y + rect.size + 14;
    if (t.evalResult.reason) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 10, THEME.dangerSoft, '#FCA5A5', 1);
      ctx.fillStyle = '#B91C1C';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚠️ ' + t.evalResult.reason, 195, belowY + 17.5);
    } else if (t.hintMsg && t.hintTimer > 0) {
      fillRoundRect(ctx, 18, belowY, 354, 34, 10, '#FEF3C7', '#FCD34D', 1);
      ctx.fillStyle = '#92400E';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💡 ' + t.hintMsg, 195, belowY + 17.5);
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('轻点 1 次放 ☀️ · 再点放 🌙 · = 两侧相同 / × 两侧不同', 195, belowY + 17);
    }

    // Bottom Dock
    const dockY = belowY + 60;
    const btnW = 82;
    const gap = 8.6;
    const freeLeft = Math.max(0, 2 - t.hintsUsed);

    drawButton(ctx, hitAreas, {
      id: 'tango_undo',
      x: 18,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      color: t.history.length > 0 ? THEME.ink : THEME.inkLight,
      bold: true,
      fontSize: 13,
      label: '↩ 撤销'
    });

    drawButton(ctx, hitAreas, {
      id: 'tango_clear',
      x: 18 + (btnW + gap),
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 13,
      label: '清空'
    });

    drawButton(ctx, hitAreas, {
      id: 'tango_hint',
      x: 18 + (btnW + gap) * 2,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: THEME.tangoSoft,
      stroke: THEME.tangoAccent,
      color: THEME.tangoAccent,
      bold: true,
      fontSize: 13,
      label: '💡 提示',
      sublabel: freeLeft > 0 ? '免费 ×' + freeLeft : '🎬 广告解锁',
      subcolor: THEME.tangoAccent
    });

    drawButton(ctx, hitAreas, {
      id: t.isDaily ? 'switch_to_queens_daily' : 'tango_next_level',
      x: 18 + (btnW + gap) * 3,
      y: dockY,
      w: btnW,
      h: 56,
      radius: 14,
      fill: '#193C3C',
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: t.isDaily ? '玩皇冠' : '换一题',
      sublabel: t.isDaily ? '今日第1题' : '新随机关',
      subcolor: '#D6D3D1'
    });
  }

  function burst(ctx, cx, cy, radius, progress, color) {
    if (progress <= 0 || progress >= 1) return;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + progress * 0.6;
      const r = radius * (0.25 + 0.35 * progress);
      sparkle(ctx, cx + r * Math.cos(a), cy + r * Math.sin(a), (1 - progress) * 7, color);
    }
  }

  function drawLesson(ctx, mode, time) {
    const ink = THEME.ink;
    const queens = mode.key === 'queens';
    const zip = mode.key === 'zip';
    const x = (i) => 108 + (i % 4) * 58;
    const y = (i) => 238 + Math.floor(i / 4) * 58;
    fillRoundRect(ctx, 76, 206, 238, 238, 16, ink);
    ctx.save();
    roundRectPath(ctx, 79, 209, 232, 232, 13);
    ctx.clip();
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = queens ? colors[regions[i]] : '#FFFFFF';
      ctx.fillRect(x(i) - 29, y(i) - 29, 58, 58);
      ctx.strokeStyle = '#BED0CE';
      ctx.lineWidth = 1;
      ctx.strokeRect(x(i) - 29, y(i) - 29, 58, 58);
    }
    ctx.restore();
    if (zip) {
      const path = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12];
      const p = Math.min(15, Math.max(0, (time - 0.65) * 2.6));
      const k = Math.floor(p);
      const a = path[k],
        b = path[Math.min(k + 1, 15)];
      const hx = x(a) + (x(b) - x(a)) * (p - k);
      const hy = y(a) + (y(b) - y(a)) * (p - k);
      ctx.beginPath();
      ctx.moveTo(x(0), y(0));
      for (let j = 1; j <= k; j++) ctx.lineTo(x(path[j]), y(path[j]));
      ctx.lineTo(hx, hy);
      ctx.lineWidth = 20;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeStyle = '#51B4FF';
      ctx.stroke();
      [0, 5, 11, 15].forEach((j, i) => {
        dot(ctx, x(path[j]), y(path[j]), 18, p >= j ? ink : mode.accent);
        text(ctx, i + 1, x(path[j]), y(path[j]), 19, '#FFFFFF');
      });
      if (p < 15) dot(ctx, hx, hy, 17, 'rgba(49,145,255,.35)');
      return;
    }
    const cells = queens ? [1, 7, 8, 14] : [1, 3, 8, 10];
    const given = [1, 0, 2, 0, 2, 2, 1, 1, 0, 2, 0, 1, 2, 1, 1, 2];
    if (!queens) {
      given.forEach((v, i) => {
        if (v) (v === 1 ? drawSun : drawMoon)(ctx, x(i), y(i), 40);
      });
      [0, 8].forEach((i) => {
        dot(ctx, x(i) + 29, y(i), 10, ink);
        text(ctx, i === 0 ? '=' : '×', x(i) + 29, y(i), 15, '#FFFFFF');
      });
    }
    cells.forEach((i, j) => {
      const age = time - 0.65 - j * 1.65;
      if (age < 0) return;
      const twice = queens || j === 1 || j === 3;
      const tap = age - (twice && age >= 0.55 ? 0.55 : 0);
      if (queens) {
        if (age < 0.55) drawXMark(ctx, x(i), y(i), 58, ink);
        else drawCrown(ctx, x(i), y(i), 38, '#FFDA33', ink);
      } else {
        (twice && age >= 0.55 ? drawMoon : drawSun)(ctx, x(i), y(i), 42);
      }
      if (tap < 0.45) {
        ctx.save();
        ctx.globalAlpha = 1 - tap / 0.45;
        dot(ctx, x(i), y(i), 10 + 48 * tap, mode.paper);
        ctx.strokeStyle = mode.accent;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  function renderRulesModal(ctx, state, hitAreas) {
    const mode = modes.find((m) => m.key === state.demoMode);
    const t = state.demoTime % 8;
    const lines = {
      queens: ['轻点标 ×，再点放皇冠', '每行、每列、每个色块各放一顶皇冠', '皇冠不能相邻，斜角也不行'],
      zip: ['按住 1，沿着格子拖动', '按数字顺序穿过所有格子，不能越墙或重复', '走错了就沿原路往回拖'],
      tango: [
        '点一下放太阳，再点换月亮',
        '每行每列日月各半，同一种图案不能连三个',
        '等号两侧相同，叉号两侧不同'
      ]
    }[mode.key];
    ctx.fillStyle = 'rgba(16,44,47,.64)';
    ctx.fillRect(-240, -240, 870, 1324);
    fillRoundRect(ctx, 20, 114, 350, 602, 26, THEME.ink);
    fillRoundRect(ctx, 20, 109, 350, 602, 26, '#FFFEF8', THEME.ink, 2);
    fillRoundRect(ctx, 139, 100, 112, 23, 3, mode.paper);
    text(ctx, mode.title + ' · 玩法演示', 195, 159, 23, THEME.ink);
    drawLesson(ctx, mode, t);
    text(ctx, lines[0], 195, 480, 18, mode.accent);
    text(ctx, lines[1], 195, 514, 14, THEME.ink);
    text(ctx, lines[2], 195, 538, 14, THEME.ink);
    fillRoundRect(ctx, 47, 575, 129, 6, 3, mode.paper);
    fillRoundRect(ctx, 47, 575, (129 * t) / 8, 6, 3, mode.accent);
    drawButton(ctx, hitAreas, {
      id: 'demo_replay',
      x: 188,
      y: 556,
      w: 72,
      h: 44,
      radius: 14,
      fill: mode.paper,
      color: mode.accent,
      label: '重播'
    });
    drawButton(ctx, hitAreas, {
      id: 'demo_pause',
      x: 270,
      y: 556,
      w: 72,
      h: 44,
      radius: 14,
      fill: mode.paper,
      color: mode.accent,
      label: state.demoPaused ? '继续' : '暂停'
    });
    const home = state.screen === 'home';
    if (home) {
      drawButton(ctx, hitAreas, {
        id: 'close_modal',
        x: 44,
        y: 626,
        w: 96,
        h: 54,
        radius: 17,
        fill: mode.paper,
        color: mode.accent,
        label: '返回选题'
      });
    }
    drawButton(ctx, hitAreas, {
      id: home ? 'demo_play' : 'close_modal',
      x: home ? 150 : 44,
      y: 626,
      w: home ? 196 : 302,
      h: 54,
      radius: 17,
      fill: THEME.ink,
      color: '#FFFFFF',
      label: home ? '今日挑战' : '继续解题',
      fontSize: 17
    });
  }

  function renderVictoryModal(ctx, state, hitAreas) {
    const v = state.victory;
    ctx.fillStyle = 'rgba(28, 25, 23, 0.62)';
    ctx.fillRect(-240, -240, 870, 1324);

    // Draw celebratory confetti behind modal
    for (let i = 0; i < state.confetti.length; i++) {
      const p = state.confetti[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.restore();
    }

    const mx = 24;
    const my = 152;
    const mw = 342;
    const mh = 516;
    fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, THEME.border, 1.5);
    registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

    // Top trophy badge
    const accent = v.mode === 'queens' ? THEME.queensAccent : v.mode === 'tango' ? THEME.tangoAccent : THEME.zipAccent;
    const soft = v.mode === 'queens' ? THEME.queensSoft : v.mode === 'tango' ? THEME.tangoSoft : THEME.zipSoft;
    fillRoundRect(ctx, mx + 76, my + 24, mw - 152, 30, 15, soft);
    ctx.fillStyle = accent;
    ctx.font = '800 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(v.badge, 195, my + 39.5);

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 24px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(v.title, 195, my + 66);

    // Big time showcase card
    fillRoundRect(ctx, mx + 22, my + 108, mw - 44, 108, 18, THEME.bg, THEME.border, 1.2);
    ctx.fillStyle = THEME.ink;
    ctx.font = '800 42px "PingFang SC", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatTime(v.elapsed), 195, my + 148);

    ctx.fillStyle = THEME.success;
    ctx.font = '700 13px "PingFang SC", sans-serif';
    ctx.fillText('击败了全国 ' + v.percentile + '% 的挑战者！', 195, my + 190);

    // Mini badges row
    const badgeY = my + 230;
    const b1 = v.hintsUsed === 0 ? '✨ 零提示完美通关' : '💡 使用提示 ' + v.hintsUsed + ' 次';
    const b2 = '🔥 连胜 ' + (state.stats.streak || 1) + ' 天';
    fillRoundRect(ctx, mx + 22, badgeY, 152, 34, 11, v.hintsUsed === 0 ? '#FEF3C7' : THEME.surfaceMuted);
    ctx.fillStyle = v.hintsUsed === 0 ? '#B45309' : THEME.inkSub;
    ctx.font = '700 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b1, mx + 22 + 76, badgeY + 17.5);

    fillRoundRect(ctx, mx + 184, badgeY, 136, 34, 11, '#FFF7ED');
    ctx.fillStyle = '#C2410C';
    ctx.fillText(b2, mx + 184 + 68, badgeY + 17.5);

    // Spoiler-free mini share card preview
    const cardY = my + 278;
    fillRoundRect(ctx, mx + 22, cardY, mw - 44, 72, 14, '#193C3C');
    ctx.fillStyle = '#F5F5F4';
    ctx.font = '700 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      v.mode === 'queens'
        ? '👑 每日皇冠战绩卡（不剧透）'
        : v.mode === 'tango'
        ? '☀️ 日月平衡战绩卡（不剧透）'
        : '⚡ 每日连线战绩卡（不剧透）',
      mx + 38,
      cardY + 14
    );
    ctx.fillStyle = '#A8A29E';
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.fillText('转发到微信群，看看好友要几秒破你的纪录', mx + 38, cardY + 38);

    // CTA buttons
    drawButton(ctx, hitAreas, {
      id: 'share_victory',
      x: mx + 22,
      y: my + 366,
      w: mw - 44,
      h: 48,
      radius: 14,
      fill: accent,
      color: '#FFFFFF',
      bold: true,
      fontSize: 15,
      label: '📤 分享战绩到微信群 / 复制战报'
    });

    drawButton(ctx, hitAreas, {
      id: 'victory_next',
      x: mx + 22,
      y: my + 424,
      w: 170,
      h: 46,
      radius: 13,
      fill: '#193C3C',
      color: '#FFFFFF',
      bold: true,
      fontSize: 14,
      label: v.nextLabel
    });

    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: mx + 202,
      y: my + 424,
      w: 118,
      h: 46,
      radius: 13,
      fill: THEME.surfaceMuted,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 14,
      label: '返回主页'
    });
  }

  function renderToast(ctx, state) {
    if (!state.toastMsg || state.toastTimer <= 0) return;
    const alpha = Math.min(1, state.toastTimer * 2.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    fillRoundRect(ctx, 50, 742, 290, 40, 20, 'rgba(28, 25, 23, 0.92)');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toastMsg, 195, 762.5);
    ctx.restore();
  }

  function render(ctx, state, safeTop) {
    const hitAreas = [];
    drawPaper(ctx);
    if (state.screen === 'home') {
      renderHome(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'queens') {
      renderQueens(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'zip') {
      renderZip(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'tango') {
      renderTango(ctx, state, hitAreas, safeTop);
    }

    if (state.modal) hitAreas.length = 0;
    if (state.modal === 'rules') {
      renderRulesModal(ctx, state, hitAreas);
    } else if (state.modal === 'victory' && state.victory) {
      renderVictoryModal(ctx, state, hitAreas);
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
    root.DailyLogic = root.DailyLogic || {};
    root.DailyLogic.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
