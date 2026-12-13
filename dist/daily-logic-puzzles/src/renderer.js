(function (root) {
  const Queens =
    typeof module !== 'undefined' && module.exports
      ? require('./queens-engine.js')
      : root.DailyLogic.Queens;

  const THEME = {
    bg: '#F7F5F0',
    surface: '#FFFFFF',
    surfaceMuted: '#EFECE5',
    ink: '#1C1917',
    inkSub: '#6B655D',
    inkLight: '#9C958B',
    border: '#E4DFD4',
    queensAccent: '#6D4AFF',
    queensSoft: '#EFEAFF',
    zipAccent: '#2563EB',
    zipSoft: '#E8F2FF',
    tangoAccent: '#D97706',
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
    ctx.strokeStyle = strokeColor || '#1C1917';
    ctx.stroke();

    // Base band
    roundRectPath(ctx, -s * 0.82, s * 0.54, s * 1.64, s * 0.22, s * 0.09);
    ctx.fillStyle = strokeColor || '#1C1917';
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
    if (t < 0.5) return lerpColor('#06B6D4', '#2563EB', t * 2);
    return lerpColor('#2563EB', '#7C3AED', (t - 0.5) * 2);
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

  // Mini illustrative icon for Queens card on Home Hub
  function drawQueensPreviewIcon(ctx, x, y, size) {
    const cell = size / 3;
    const miniRegs = [
      [0, 0, 1],
      [2, 0, 1],
      [2, 2, 1]
    ];
    const miniColors = ['#D8C7FF', '#FFD1B8', '#BCEFD3'];

    ctx.save();
    roundRectPath(ctx, x, y, size, size, 12);
    ctx.clip();
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = miniColors[miniRegs[r][c]];
        ctx.fillRect(x + c * cell, y + r * cell, cell + 0.5, cell + 0.5);
      }
    }
    ctx.strokeStyle = 'rgba(28,25,23,0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * cell, y);
      ctx.lineTo(x + i * cell, y + size);
      ctx.moveTo(x, y + i * cell);
      ctx.lineTo(x + size, y + i * cell);
      ctx.stroke();
    }
    drawCrown(ctx, x + cell * 1.5, y + cell * 0.5, cell * 0.72, '#F59E0B', '#1C1917');
    drawCrown(ctx, x + cell * 0.5, y + cell * 2.5, cell * 0.72, '#F59E0B', '#1C1917');
    ctx.restore();

    fillRoundRect(ctx, x, y, size, size, 12, null, '#1C1917', 2);
  }

  // Mini illustrative icon for Zip card on Home Hub
  function drawZipPreviewIcon(ctx, x, y, size) {
    fillRoundRect(ctx, x, y, size, size, 12, '#FFFFFF', '#1C1917', 2);
    const pad = size * 0.22;
    const p1 = [x + pad, y + pad];
    const p2 = [x + size - pad, y + pad];
    const p3 = [x + size - pad, y + size - pad];
    const p4 = [x + pad, y + size - pad];

    const grad = ctx.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, '#06B6D4');
    grad.addColorStop(0.5, '#2563EB');
    grad.addColorStop(1, '#7C3AED');

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = size * 0.22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineTo(p3[0], p3[1]);
    ctx.lineTo(p4[0], p4[1]);
    ctx.stroke();

    const pts = [
      { p: p1, n: '1' },
      { p: p3, n: '2' },
      { p: p4, n: '3' }
    ];
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].p[0], pts[i].p[1], size * 0.145, 0, Math.PI * 2);
      ctx.fillStyle = '#1C1917';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 ' + Math.round(size * 0.17) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pts[i].n, pts[i].p[0], pts[i].p[1] + 0.5);
    }
    ctx.restore();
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

  function drawTangoPreviewIcon(ctx, x, y, size) {
    fillRoundRect(ctx, x, y, size, size, 12, '#FFFBEB', '#1C1917', 2);
    const half = size * 0.5;
    ctx.strokeStyle = 'rgba(28,25,23,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + half, y + 4); ctx.lineTo(x + half, y + size - 4);
    ctx.moveTo(x + 4, y + half); ctx.lineTo(x + size - 4, y + half);
    ctx.stroke();
    drawSun(ctx, x + half * 0.5, y + half * 0.5, half * 0.88);
    drawMoon(ctx, x + half * 1.5, y + half * 0.5, half * 0.88);
    drawMoon(ctx, x + half * 0.5, y + half * 1.5, half * 0.88);
    drawSun(ctx, x + half * 1.5, y + half * 1.5, half * 0.88);
    // Center '=' pill
    ctx.beginPath();
    ctx.arc(x + half, y + half * 0.5, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#1C1917';
    ctx.font = '800 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×', x + half, y + half * 0.5 + 0.5);
  }

  function renderHome(ctx, state, hitAreas, safeTop) {
    const W = 390;
    let y = safeTop + 10;

    // Top row: Date tag + Sound toggle
    fillRoundRect(ctx, 20, y, 168, 26, 13, THEME.surfaceMuted, THEME.border, 1);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.todayKey + ' · 第 ' + state.dayNumber + ' 期', 20 + 84, y + 13.5);

    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 334,
      y: y,
      w: 36,
      h: 26,
      radius: 13,
      fill: THEME.surface,
      stroke: THEME.border,
      label: state.soundEnabled ? '🔊' : '🔇',
      fontSize: 13
    });

    // Title section
    y += 34;
    ctx.fillStyle = THEME.ink;
    ctx.font = '800 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('每日逻辑', 22, y);

    const streakText = '🔥 连胜 ' + (state.stats.streak || 0) + ' 天';
    fillRoundRect(ctx, 248, y + 2, 122, 28, 14, '#FFF7ED', '#FDBA74', 1.5);
    ctx.fillStyle = '#C2410C';
    ctx.font = '700 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(streakText, 248 + 61, y + 16.5);

    // Daily Triple Progress Banner (0/3 -> 3/3)
    y += 40;
    const qDone = Boolean(state.stats.dailyDone && state.stats.dailyDone[state.todayKey + ':queens']);
    const zDone = Boolean(state.stats.dailyDone && state.stats.dailyDone[state.todayKey + ':zip']);
    const tDone = Boolean(state.stats.dailyDone && state.stats.dailyDone[state.todayKey + ':tango']);
    const doneCount = (qDone ? 1 : 0) + (zDone ? 1 : 0) + (tDone ? 1 : 0);

    fillRoundRect(
      ctx,
      20,
      y,
      W - 40,
      40,
      13,
      doneCount === 3 ? THEME.successSoft : THEME.surface,
      doneCount === 3 ? '#86EFAC' : THEME.border,
      1.5
    );
    ctx.fillStyle = doneCount === 3 ? '#15803D' : THEME.ink;
    ctx.font = '700 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      doneCount === 3 ? '🏆 今日三题全通关！明天 0 点更新' : '📅 每日三连题进度：' + doneCount + ' / 3',
      34,
      y + 20.5
    );

    const doneFlags = [qDone, zDone, tDone];
    for (let i = 0; i < 3; i++) {
      const cx = W - 86 + i * 24;
      ctx.beginPath();
      ctx.arc(cx, y + 20, 8, 0, Math.PI * 2);
      ctx.fillStyle = doneFlags[i] ? THEME.success : THEME.surfaceMuted;
      ctx.fill();
      if (doneFlags[i]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✓', cx, y + 20.5);
      }
    }

    // Helper for the 3 sleek daily puzzle cards
    function drawModeCard(cardY, cfg) {
      const cardH = 148;
      ctx.save();
      ctx.shadowColor = 'rgba(28, 25, 23, 0.07)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      fillRoundRect(ctx, 20, cardY, W - 40, cardH, 18, THEME.surface, THEME.border, 1.4);
      ctx.restore();

      cfg.drawIcon(ctx, 34, cardY + 16, 56);

      ctx.fillStyle = THEME.ink;
      ctx.font = '800 18px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(cfg.name, 104, cardY + 16);

      ctx.fillStyle = THEME.inkLight;
      ctx.font = '700 10.5px sans-serif';
      ctx.fillText(cfg.en, 184, cardY + 21);

      fillRoundRect(
        ctx,
        104,
        cardY + 42,
        cfg.rec ? 124 : 112,
        22,
        11,
        cfg.rec ? THEME.successSoft : cfg.softBg,
        null
      );
      ctx.fillStyle = cfg.rec ? '#15803D' : cfg.accent;
      ctx.font = '700 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        cfg.rec ? '✓ 已过 ' + formatTime(cfg.rec.time) : cfg.dailyTag,
        114,
        cardY + 53.5
      );

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(cfg.desc, 34, cardY + 78);

      drawButton(ctx, hitAreas, {
        id: cfg.dailyId,
        x: 34,
        y: cardY + 100,
        w: 180,
        h: 36,
        radius: 11,
        fill: cfg.rec ? '#1C1917' : cfg.accent,
        color: '#FFFFFF',
        bold: true,
        fontSize: 13,
        label: cfg.rec ? '重玩今日挑战' : '开始今日挑战'
      });

      drawButton(ctx, hitAreas, {
        id: cfg.practiceId,
        x: 224,
        y: cardY + 100,
        w: 132,
        h: 36,
        radius: 11,
        fill: THEME.surfaceMuted,
        stroke: THEME.border,
        color: THEME.ink,
        bold: true,
        fontSize: 12.5,
        label: '闯关 · 第 ' + cfg.level + ' 关'
      });

      return cardY + cardH + 12;
    }

    y += 52;
    y = drawModeCard(y, {
      name: '皇冠谜题',
      en: 'QUEENS',
      dailyTag: '今日挑战 · 7×7',
      desc: '每行/每列/每色块各放 1 个皇冠，四周不能相邻',
      accent: THEME.queensAccent,
      softBg: THEME.queensSoft,
      rec: state.stats.dailyDone && state.stats.dailyDone[state.todayKey + ':queens'],
      dailyId: 'start_queens_daily',
      practiceId: 'start_queens_practice',
      level: state.stats.queensLevel || 1,
      drawIcon: drawQueensPreviewIcon
    });

    y = drawModeCard(y, {
      name: '极速连线',
      en: 'ZIP',
      dailyTag: '今日挑战 · 6×6',
      desc: '从 1 按序连到终点，一笔画满全部格子不留空',
      accent: THEME.zipAccent,
      softBg: THEME.zipSoft,
      rec: state.stats.dailyDone && state.stats.dailyDone[state.todayKey + ':zip'],
      dailyId: 'start_zip_daily',
      practiceId: 'start_zip_practice',
      level: state.stats.zipLevel || 1,
      drawIcon: drawZipPreviewIcon
    });

    y = drawModeCard(y, {
      name: '日月平衡',
      en: 'TANGO',
      dailyTag: '今日挑战 · 6×6',
      desc: '每行列 ☀️🌙 各半、不连三、遵循 = 相同 / × 不同',
      accent: THEME.tangoAccent,
      softBg: THEME.tangoSoft,
      rec: state.stats.dailyDone && state.stats.dailyDone[state.todayKey + ':tango'],
      dailyId: 'start_tango_daily',
      practiceId: 'start_tango_practice',
      level: state.stats.tangoLevel || 1,
      drawIcon: drawTangoPreviewIcon
    });

    // Bottom stats strip
    y += 2;
    fillRoundRect(ctx, 20, y, W - 40, 50, 14, THEME.surfaceMuted, THEME.border, 1);
    const cols = [
      { label: '累计通关', val: String(state.stats.totalSolved || 0) },
      { label: '最佳连胜', val: String(state.stats.bestStreak || 0) + ' 天' },
      { label: '零提示完美', val: String(state.stats.perfectCount || 0) }
    ];
    for (let i = 0; i < cols.length; i++) {
      const cx = 20 + ((W - 40) / 3) * (i + 0.5);
      ctx.fillStyle = THEME.ink;
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cols[i].val, cx, y + 18);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 10.5px "PingFang SC", sans-serif';
      ctx.fillText(cols[i].label, cx, y + 36);
    }
  }

  function renderPlayHeader(ctx, state, hitAreas, safeTop, title, subtitle) {
    const y = safeTop + 12;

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
      x: 296,
      y: y,
      w: 34,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 14,
      label: '?'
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

    return y + 48;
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

    y += 56;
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
    ctx.strokeStyle = '#1C1917';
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
      ctx.strokeStyle = '#D97706';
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
            isConf ? '#7F1D1D' : '#1C1917'
          );
        }
        ctx.restore();
      }
    }

    ctx.restore(); // end clip

    // Outer crisp border
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, null, '#1C1917', 2.8);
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
    const dockY = belowY + 48;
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
      label: '🗑 清空'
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
      fill: '#1C1917',
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: q.isDaily ? '⚡ 玩Zip' : '🔄 换一题',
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

    y += 56;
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
        ctx.strokeStyle = '#D97706';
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

    // 5. Crisp dark walls between blocked cells
    ctx.strokeStyle = '#1C1917';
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
      ctx.fillStyle = isVisited ? '#1C1917' : '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isVisited ? '#FFFFFF' : '#1C1917';
      ctx.stroke();

      ctx.fillStyle = isVisited ? '#FFFFFF' : '#1C1917';
      ctx.font = '800 ' + Math.round(cpRadius * 1.05) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), cx, cy + 1);
    }

    ctx.restore(); // end clip

    // Outer frame
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, null, '#1C1917', 2.8);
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
    const dockY = belowY + 48;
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
      label: '🗑 重画'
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
      fill: '#1C1917',
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: z.isDaily ? '☀️ 玩日月' : '🔄 换一题',
      sublabel: z.isDaily ? '今日第3题' : '新随机关',
      subcolor: '#D6D3D1'
    });
  }

  function drawMiniQueensRule1(ctx, x, y, s) {
    // 3x3 valid placement: 1 per row, col, color
    const c = s / 3;
    const regs = [[0, 0, 1], [2, 0, 1], [2, 2, 1]];
    const fills = ['#D8C7FF', '#FFD1B8', '#BCEFD3'];
    fillRoundRect(ctx, x, y, s, s, 8, '#FFFFFF', '#1C1917', 1.6);
    ctx.save();
    roundRectPath(ctx, x, y, s, s, 8);
    ctx.clip();
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = fills[regs[r][col]];
        ctx.fillRect(x + col * c, y + r * c, c + 0.5, c + 0.5);
      }
    }
    ctx.strokeStyle = 'rgba(28,25,23,0.22)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * c, y); ctx.lineTo(x + i * c, y + s);
      ctx.moveTo(x, y + i * c); ctx.lineTo(x + s, y + i * c);
      ctx.stroke();
    }
    drawCrown(ctx, x + c * 0.5, y + c * 0.5, c * 0.72, '#F59E0B', '#1C1917');
    drawCrown(ctx, x + c * 2.5, y + c * 1.5, c * 0.72, '#F59E0B', '#1C1917');
    drawCrown(ctx, x + c * 1.5, y + c * 2.5, c * 0.72, '#F59E0B', '#1C1917');
    ctx.restore();
    fillRoundRect(ctx, x, y, s, s, 8, null, '#1C1917', 1.6);
  }

  function drawMiniQueensRule2(ctx, x, y, s) {
    // 3x3 showing center crown + 8 red X around it
    const c = s / 3;
    fillRoundRect(ctx, x, y, s, s, 8, '#FFFFFF', '#1C1917', 1.6);
    ctx.save();
    roundRectPath(ctx, x, y, s, s, 8);
    ctx.clip();
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        if (r === 1 && col === 1) {
          ctx.fillStyle = '#FEF3C7';
          ctx.fillRect(x + col * c, y + r * c, c, c);
        } else {
          ctx.fillStyle = '#FEE2E2';
          ctx.fillRect(x + col * c, y + r * c, c, c);
          drawXMark(ctx, x + (col + 0.5) * c, y + (r + 0.5) * c, c * 0.95, '#DC2626');
        }
      }
    }
    ctx.strokeStyle = 'rgba(28,25,23,0.18)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * c, y); ctx.lineTo(x + i * c, y + s);
      ctx.moveTo(x, y + i * c); ctx.lineTo(x + s, y + i * c);
      ctx.stroke();
    }
    drawCrown(ctx, x + c * 1.5, y + c * 1.5, c * 0.75, '#F59E0B', '#1C1917');
    ctx.restore();
    fillRoundRect(ctx, x, y, s, s, 8, null, '#1C1917', 1.6);
  }

  function drawMiniQueensRule3(ctx, x, y, s) {
    // Visual cycle: X -> Crown
    fillRoundRect(ctx, x, y, s, s, 8, '#EFEAFF', '#6D4AFF', 1.6);
    drawXMark(ctx, x + s * 0.28, y + s * 0.34, s * 0.45, '#44403C');
    ctx.fillStyle = '#6D4AFF';
    ctx.font = '800 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('→', x + s * 0.52, y + s * 0.5);
    drawCrown(ctx, x + s * 0.72, y + s * 0.68, s * 0.42, '#F59E0B', '#1C1917');
  }

  function drawMiniZipRule1(ctx, x, y, s) {
    // 1 -> 2 -> 3 with dark wall
    const c = s / 3;
    fillRoundRect(ctx, x, y, s, s, 8, '#FFFFFF', '#1C1917', 1.6);
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + c * 0.5, y + c * 0.5);
    ctx.lineTo(x + c * 2.5, y + c * 0.5);
    ctx.lineTo(x + c * 2.5, y + c * 1.5);
    ctx.stroke();
    // Wall
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x + c * 0.2, y + c * 1.0);
    ctx.lineTo(x + c * 1.9, y + c * 1.0);
    ctx.stroke();
    const pts = [[0.5, 0.5, '1'], [2.5, 1.5, '2'], [0.5, 2.5, '3']];
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(x + pts[i][0] * c, y + pts[i][1] * c, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = i < 2 ? '#1C1917' : '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = i < 2 ? '#FFFFFF' : '#1C1917';
      ctx.font = '800 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pts[i][2], x + pts[i][0] * c, y + pts[i][1] * c + 0.5);
    }
  }

  function drawMiniZipRule2(ctx, x, y, s) {
    // Full 3x3 snake filling ALL 9 cells ending on 3
    const c = s / 3;
    fillRoundRect(ctx, x, y, s, s, 8, '#DCFCE7', '#16A34A', 1.6);
    const snake = [
      [0.5, 0.5], [1.5, 0.5], [2.5, 0.5],
      [2.5, 1.5], [1.5, 1.5], [0.5, 1.5],
      [0.5, 2.5], [1.5, 2.5], [2.5, 2.5]
    ];
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + snake[0][0] * c, y + snake[0][1] * c);
    for (let i = 1; i < snake.length; i++) {
      ctx.lineTo(x + snake[i][0] * c, y + snake[i][1] * c);
    }
    ctx.stroke();
    const ends = [[0.5, 0.5, '1'], [2.5, 2.5, '终']];
    for (let i = 0; i < ends.length; i++) {
      ctx.beginPath();
      ctx.arc(x + ends[i][0] * c, y + ends[i][1] * c, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#1C1917';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ends[i][2], x + ends[i][0] * c, y + ends[i][1] * c + 0.5);
    }
  }

  function drawMiniZipRule3(ctx, x, y, s) {
    fillRoundRect(ctx, x, y, s, s, 8, '#E8F2FF', '#2563EB', 1.6);
    ctx.fillStyle = '#2563EB';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↩', x + s * 0.5, y + s * 0.5);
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

    y += 56;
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
      ctx.strokeStyle = '#D97706';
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
    fillRoundRect(ctx, rect.x, rect.y, rect.size, rect.size, 14, null, '#1C1917', 2.8);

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
      ctx.strokeStyle = bad ? '#DC2626' : '#1C1917';
      ctx.stroke();

      ctx.fillStyle = bad ? '#DC2626' : '#1C1917';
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
    const dockY = belowY + 48;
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
      label: '🗑 清空'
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
      fill: '#1C1917',
      color: '#FFFFFF',
      bold: true,
      fontSize: 13,
      label: t.isDaily ? '👑 玩皇冠' : '🔄 换一题',
      sublabel: t.isDaily ? '今日第1题' : '新随机关',
      subcolor: '#D6D3D1'
    });
  }

  function drawMiniTangoRule1(ctx, x, y, s) {
    fillRoundRect(ctx, x, y, s, s, 8, '#FFFBEB', '#1C1917', 1.6);
    drawSun(ctx, x + s * 0.27, y + s * 0.32, s * 0.42);
    drawMoon(ctx, x + s * 0.73, y + s * 0.32, s * 0.42);
    ctx.fillStyle = '#1C1917';
    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('各占一半', x + s * 0.5, y + s * 0.76);
  }

  function drawMiniTangoRule2(ctx, x, y, s) {
    fillRoundRect(ctx, x, y, s, s, 8, '#FEE2E2', '#DC2626', 1.6);
    drawSun(ctx, x + s * 0.2, y + s * 0.42, s * 0.32);
    drawSun(ctx, x + s * 0.5, y + s * 0.42, s * 0.32);
    drawSun(ctx, x + s * 0.8, y + s * 0.42, s * 0.32);
    ctx.fillStyle = '#DC2626';
    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✗ 禁三连', x + s * 0.5, y + s * 0.78);
  }

  function drawMiniTangoRule3(ctx, x, y, s) {
    fillRoundRect(ctx, x, y, s, s, 8, '#FFFFFF', '#1C1917', 1.6);
    drawSun(ctx, x + s * 0.24, y + s * 0.3, s * 0.3);
    drawSun(ctx, x + s * 0.76, y + s * 0.3, s * 0.3);
    drawSun(ctx, x + s * 0.24, y + s * 0.72, s * 0.3);
    drawMoon(ctx, x + s * 0.76, y + s * 0.72, s * 0.3);
    ctx.fillStyle = '#D97706';
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('=', x + s * 0.5, y + s * 0.31);
    ctx.fillText('×', x + s * 0.5, y + s * 0.73);
  }

  function renderRulesModal(ctx, state, hitAreas) {
    // Dim backdrop
    ctx.fillStyle = 'rgba(28, 25, 23, 0.58)';
    ctx.fillRect(0, 0, 390, 844);
    registerHit(hitAreas, 'close_modal', 0, 0, 390, 844);

    const mx = 18;
    const my = 112;
    const mw = 354;
    const mh = 602;
    fillRoundRect(ctx, mx, my, mw, mh, 22, THEME.surface, THEME.border, 1.5);
    registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

    const mode = state.screen;
    const isQueens = mode === 'queens';
    const isTango = mode === 'tango';
    ctx.fillStyle = THEME.ink;
    ctx.font = '800 20px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      isQueens ? '👑 皇冠谜题 · 3秒看懂玩法' : isTango ? '☀️ 日月平衡 · 3秒看懂玩法' : '⚡ 极速连线 · 3秒看懂玩法',
      195,
      my + 24
    );

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.fillText(
      isQueens
        ? '目标：在每个彩色区域里各放 1 个皇冠 👑'
        : isTango
        ? '目标：用 ☀️ 太阳和 🌙 月亮填满整盘棋'
        : '目标：从 1 连到最大数字，且一笔画满所有格',
      195,
      my + 52
    );

    const rules = isQueens
      ? [
          {
            title: '1. 每行、每列、每色块各 1 冠',
            line1: '同一横行、同一竖列、同一个颜色块里',
            line2: '都必须恰好只有 1 个皇冠，不能多也不能少。',
            draw: drawMiniQueensRule1
          },
          {
            title: '2. 皇冠四周 8 格不能挨着',
            line1: '任意两个皇冠的上下左右、以及 4 个斜角',
            line2: '都不能紧挨着（类似缩小版国际象棋皇后）。',
            draw: drawMiniQueensRule2
          },
          {
            title: '3. 操作：点1次 × · 点2次 👑',
            line1: '先用 × 排除不可能的格子，再点一下放皇冠；',
            line2: '按住拖动可批量标 ×，开启「自动标×」更省心！',
            draw: drawMiniQueensRule3
          }
        ]
      : isTango
      ? [
          {
            title: '1. 每行每列，太阳月亮一样多',
            line1: '6×6 棋盘里，每一横行和每一竖列',
            line2: '都必须恰好有 3 个 ☀️ 和 3 个 🌙。',
            draw: drawMiniTangoRule1
          },
          {
            title: '2. 禁止连续 3 个相同图案',
            line1: '横向或纵向最多只能连放 2 个相同符号，',
            line2: '一旦出现 ☀️☀️，它两头必然都是 🌙！',
            draw: drawMiniTangoRule2
          },
          {
            title: '3. 格子间的 = 和 × 线索',
            line1: '「=」代表两侧必须相同，「×」代表两侧必须不同；',
            line2: '轻点 1 次放 ☀️、再点放 🌙、再点清空。',
            draw: drawMiniTangoRule3
          }
        ]
      : [
          {
            title: '1. 按数字 1→2→3… 顺序连线',
            line1: '从数字 1 出发，依次经过 2、3… 直到终点；',
            line2: '只能上下左右走，不能斜走，不能穿过黑粗墙。',
            draw: drawMiniZipRule1
          },
          {
            title: '2. 必须走满全盘每一个格子！',
            line1: '终点数字必须是整盘的【最后一格】！',
            line2: '如果还剩白格没走，要先绕路填满再进终点。',
            draw: drawMiniZipRule2
          },
          {
            title: '3. 丝滑拖动 + 一键回退',
            line1: '按住格子拖动即可画出渐变彩带；',
            line2: '走错了往回拖，或直接点前面的旧格子秒退！',
            draw: drawMiniZipRule3
          }
        ];

    let ry = my + 82;
    for (let i = 0; i < rules.length; i++) {
      fillRoundRect(ctx, mx + 16, ry, mw - 32, 110, 14, THEME.bg, THEME.border, 1);
      rules[i].draw(ctx, mx + 26, ry + 26, 58);

      ctx.fillStyle = THEME.ink;
      ctx.font = '800 14px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(rules[i].title, mx + 96, ry + 18);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.fillText(rules[i].line1, mx + 96, ry + 45);
      ctx.fillText(rules[i].line2, mx + 96, ry + 66);
      ry += 122;
    }

    // Beginner strategy tip box
    fillRoundRect(
      ctx,
      mx + 16,
      ry,
      mw - 32,
      64,
      14,
      isQueens ? THEME.queensSoft : isTango ? THEME.tangoSoft : THEME.zipSoft,
      isQueens ? '#C4B5FD' : isTango ? '#FCD34D' : '#93C5FD',
      1.2
    );
    ctx.fillStyle = isQueens ? THEME.queensAccent : isTango ? THEME.tangoAccent : THEME.zipAccent;
    ctx.font = '700 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      isQueens
        ? '💡 新手必胜口诀：先从格子最少的色块下手！'
        : isTango
        ? '💡 推理捷径：先找相邻成对的 ☀️☀️ 或带 =/× 的格子！'
        : '💡 避坑提醒：连到终点若没过关，看黄色高亮格！',
      mx + 28,
      ry + 12
    );
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 11.5px "PingFang SC", sans-serif';
    ctx.fillText(
      isQueens
        ? '只剩 1~2 格的色块最容易确定位置，卡住点「提示」看思路。'
        : isTango
        ? '两个相同图案中间夹空格（如 ☀️ _ ☀️）时，中间必放相反图案！'
        : '黄框标出的就是漏走的空白格，退回几步绕进去即可通关。',
      mx + 28,
      ry + 36
    );

    drawButton(ctx, hitAreas, {
      id: 'close_modal',
      x: mx + 20,
      y: my + mh - 66,
      w: mw - 40,
      h: 48,
      radius: 14,
      fill: '#1C1917',
      color: '#FFFFFF',
      bold: true,
      fontSize: 15,
      label: '看懂了，开始挑战！'
    });
  }

  function renderVictoryModal(ctx, state, hitAreas) {
    const v = state.victory;
    ctx.fillStyle = 'rgba(28, 25, 23, 0.62)';
    ctx.fillRect(0, 0, 390, 844);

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
    fillRoundRect(ctx, mx + 22, cardY, mw - 44, 72, 14, '#1C1917');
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
      fill: '#1C1917',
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
    if (state.screen === 'home') {
      renderHome(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'queens') {
      renderQueens(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'zip') {
      renderZip(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'tango') {
      renderTango(ctx, state, hitAreas, safeTop);
    }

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
