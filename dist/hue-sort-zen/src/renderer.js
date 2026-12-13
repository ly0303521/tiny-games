(function (root) {
  const HueEngine =
    typeof module !== 'undefined' && module.exports
      ? require('./hue-engine.js')
      : root.HueSortZen.HueEngine;

  const THEME = {
    bg: '#F8F7F4',
    surface: '#FFFFFF',
    surfaceMuted: '#EFECE6',
    ink: '#1F1D1A',
    inkSub: '#6D6860',
    inkLight: '#9E988E',
    border: '#E5E0D6',
    accent: '#23201C',
    gold: '#D99A2B',
    goldSoft: '#FEF3C7',
    goldInk: '#92400E',
    success: '#15803D',
    successSoft: '#DCFCE7',
    dailyAccent: '#2D2A26'
  };

  // Cache miniature OKLab color grids for Home / Victory previews so 60fps stays effortless
  const previewCache = {};

  function getMiniGridColors(palette, cols, rows) {
    const key = palette.corners.join(',') + '|' + cols + 'x' + rows;
    if (previewCache[key]) return previewCache[key];
    const cTL = HueEngine.srgbToOklab(palette.corners[0]);
    const cTR = HueEngine.srgbToOklab(palette.corners[1]);
    const cBL = HueEngine.srgbToOklab(palette.corners[2]);
    const cBR = HueEngine.srgbToOklab(palette.corners[3]);
    const list = [];
    for (let r = 0; r < rows; r++) {
      const v = rows > 1 ? r / (rows - 1) : 0;
      for (let c = 0; c < cols; c++) {
        const u = cols > 1 ? c / (cols - 1) : 0;
        list.push(HueEngine.bilinearOklab(cTL, cTR, cBL, cBR, u, v));
      }
    }
    previewCache[key] = list;
    return list;
  }

  function formatTime(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function easeOutCubic(t) {
    const u = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - u, 3);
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
      ctx.lineWidth = lineWidth || 1.25;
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
    const r = opts.radius !== undefined ? opts.radius : 12;

    if (opts.shadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(31, 29, 26, 0.1)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      fillRoundRect(ctx, x, y, w, h, r, opts.fill || THEME.surface, opts.stroke, opts.lineWidth);
      ctx.restore();
    } else {
      fillRoundRect(ctx, x, y, w, h, r, opts.fill || THEME.surface, opts.stroke, opts.lineWidth);
    }

    ctx.save();
    if (opts.disabled) ctx.globalAlpha = 0.42;
    ctx.fillStyle = opts.color || THEME.ink;
    ctx.font =
      (opts.bold ? '700 ' : '600 ') +
      (opts.fontSize || 14) +
      'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -7 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = opts.subcolor || THEME.inkSub;
      ctx.font = '500 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 11.5);
    }
    ctx.restore();

    if (opts.id && !opts.disabled) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  // Draw a miniature framed OKLab gradient art print
  function drawMiniArtPrint(ctx, x, y, w, h, palette, cols, rows, radius, showDots) {
    const colors = getMiniGridColors(palette, cols, rows);
    const cw = w / cols;
    const ch = h / rows;

    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius || 10);
    ctx.clip();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const col = colors[r * cols + c];
        ctx.fillStyle = col.css;
        ctx.fillRect(x + c * cw, y + r * ch, cw + 0.7, ch + 0.7);
      }
    }
    if (showDots) {
      const cornerCoords = [
        [0, 0],
        [0, cols - 1],
        [rows - 1, 0],
        [rows - 1, cols - 1]
      ];
      for (let i = 0; i < cornerCoords.length; i++) {
        const rr = cornerCoords[i][0];
        const cc = cornerCoords[i][1];
        const col = colors[rr * cols + cc];
        ctx.beginPath();
        ctx.arc(x + (cc + 0.5) * cw, y + (rr + 0.5) * ch, Math.max(1.8, cw * 0.14), 0, Math.PI * 2);
        ctx.fillStyle = col.lab.L > 0.65 ? 'rgba(28, 25, 23, 0.55)' : 'rgba(255, 255, 255, 0.85)';
        ctx.fill();
      }
    }
    ctx.restore();
    fillRoundRect(ctx, x, y, w, h, radius || 10, null, 'rgba(31, 29, 26, 0.08)', 1);
  }

  function drawAnchorDot(ctx, cx, cy, tileSize, isLight, isAutoLocked, pulseScale) {
    const scale = pulseScale || 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    if (isAutoLocked) {
      // Crisp 4-point golden sparkle/diamond badge for auto-placed locked tile
      const r = Math.max(4.2, tileSize * 0.115);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.72, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      ctx.fillStyle = isLight ? '#B45309' : '#FDE68A';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.85)' : 'rgba(28,25,23,0.45)';
      ctx.stroke();
    } else {
      // Minimal gallery anchor dot (•) contrasting dark/light against tile OKLab L
      const r = Math.max(2.7, Math.min(4.6, tileSize * 0.075));
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = isLight ? 'rgba(28, 25, 23, 0.54)' : 'rgba(255, 255, 255, 0.88)';
      ctx.fill();
    }
    ctx.restore();
  }

  function computeBoardLayout(puzzle, safeTop) {
    const availTop = safeTop + 106;
    const availBottom = 702;
    const availH = Math.max(260, availBottom - availTop);
    const matPad = 10;
    const maxInnerW = 334;
    const maxInnerH = Math.min(418, availH - matPad * 2);

    const tileSize = Math.floor(Math.min(maxInnerW / puzzle.cols, maxInnerH / puzzle.rows));
    const gridW = tileSize * puzzle.cols;
    const gridH = tileSize * puzzle.rows;
    const matW = gridW + matPad * 2;
    const matH = gridH + matPad * 2;
    const matX = Math.round((390 - matW) * 0.5);
    const matY = Math.round(availTop + (availH - matH) * 0.45);

    return {
      matX: matX,
      matY: matY,
      matW: matW,
      matH: matH,
      matPad: matPad,
      x: matX + matPad,
      y: matY + matPad,
      w: gridW,
      h: gridH,
      tileSize: tileSize,
      cols: puzzle.cols,
      rows: puzzle.rows
    };
  }

  function slotToXY(rect, slotIdx) {
    const r = Math.floor(slotIdx / rect.cols);
    const c = slotIdx % rect.cols;
    return {
      x: rect.x + c * rect.tileSize,
      y: rect.y + r * rect.tileSize
    };
  }

  // === HOME SCREEN ===
  function renderHome(ctx, state, hitAreas, safeTop) {
    const W = 390;
    let y = safeTop + 8;

    // Top metadata pill + sound toggle
    fillRoundRect(ctx, 20, y, 174, 28, 14, THEME.surfaceMuted, THEME.border, 1);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.todayKey + ' · 第 ' + state.dayNumber + ' 期', 20 + 87, y + 14.5);

    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 334,
      y: y,
      w: 36,
      h: 28,
      radius: 14,
      fill: THEME.surface,
      stroke: THEME.border,
      label: state.soundEnabled ? '🔊' : '🔇',
      fontSize: 13
    });

    // Gallery Title & Streak
    y += 40;
    ctx.fillStyle = THEME.ink;
    ctx.font = '800 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('极简色感', 22, y);

    const streakText = '🔥 连胜 ' + (state.stats.streak || 0) + ' 天';
    fillRoundRect(ctx, 250, y + 4, 120, 30, 15, '#FFF7ED', '#FDBA74', 1.2);
    ctx.fillStyle = '#C2410C';
    ctx.font = '700 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(streakText, 250 + 60, y + 19.5);

    y += 38;
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('HUE SORT ZEN · 渐变大师 · 还原色彩的自然秩序', 22, y);

    // === HERO CARD 1: DAILY COLOR PERCEPTION TEST ===
    y += 28;
    const dailyCardH = 228;
    const dailyPreview = state.dailyPreview;
    const dailyRec = state.stats.dailyDone && state.stats.dailyDone[state.todayKey];

    ctx.save();
    ctx.shadowColor = 'rgba(31, 29, 26, 0.08)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    fillRoundRect(ctx, 20, y, W - 40, dailyCardH, 22, THEME.surface, THEME.border, 1.2);
    ctx.restore();

    // Framed miniature OKLab art print of today's palette
    fillRoundRect(ctx, 34, y + 18, 102, 102, 14, '#FFFFFF', THEME.border, 1);
    drawMiniArtPrint(ctx, 40, y + 24, 90, 90, dailyPreview.palette, 6, 6, 9, true);

    // Tag pill
    fillRoundRect(
      ctx,
      150,
      y + 20,
      dailyRec ? 124 : 114,
      24,
      12,
      dailyRec ? THEME.successSoft : THEME.goldSoft
    );
    ctx.fillStyle = dailyRec ? THEME.success : THEME.goldInk;
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      dailyRec ? '✓ 今日已测 · ' + dailyRec.moves + '步' : '全球同题 · 6×6',
      160,
      y + 32.5
    );

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 20px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('今日色觉挑战', 150, y + 52);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 12.5px "PingFang SC", sans-serif';
    ctx.fillText('主题「' + dailyPreview.palette.name + '」', 150, y + 80);

    ctx.fillStyle = THEME.inkLight;
    ctx.font = '500 11.5px "PingFang SC", sans-serif';
    ctx.fillText(
      dailyRec ? '最佳评级：' + dailyRec.rankBadge : dailyPreview.anchorLabel + ' · 测测你是否莫奈级',
      150,
      y + 102
    );

    // Subtle divider & mini color-bar whisper
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 11.5px "PingFang SC", sans-serif';
    ctx.fillText('每日 0 点更新 · 还原后生成专属色觉评级战报', 36, y + 136);

    drawButton(ctx, hitAreas, {
      id: 'start_daily',
      x: 34,
      y: y + 162,
      w: W - 68,
      h: 48,
      radius: 14,
      fill: THEME.accent,
      color: '#FFFFFF',
      bold: true,
      fontSize: 15,
      label: dailyRec ? '重测今日色觉挑战' : '开始今日色觉测试  →'
    });

    // === CARD 2: CAMPAIGN GALLERY ===
    y += dailyCardH + 16;
    const campCardH = 192;
    const campPreview = state.campaignPreview;

    ctx.save();
    ctx.shadowColor = 'rgba(31, 29, 26, 0.06)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    fillRoundRect(ctx, 20, y, W - 40, campCardH, 22, THEME.surface, THEME.border, 1.2);
    ctx.restore();

    fillRoundRect(ctx, 34, y + 18, 86, 86, 13, '#FFFFFF', THEME.border, 1);
    drawMiniArtPrint(
      ctx,
      39,
      y + 23,
      76,
      76,
      campPreview.palette,
      Math.min(5, campPreview.cols),
      Math.min(5, campPreview.rows),
      8,
      true
    );

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 19px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('渐变画廊闯关', 134, y + 22);

    fillRoundRect(ctx, 134, y + 50, 128, 22, 11, THEME.surfaceMuted);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      '第 ' + campPreview.level + ' 关 · ' + campPreview.cols + '×' + campPreview.rows + ' ' + campPreview.anchorLabel,
      143,
      y + 61.5
    );

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('当前画作：「' + campPreview.palette.name + '」', 134, y + 81);

    drawButton(ctx, hitAreas, {
      id: 'start_campaign',
      x: 34,
      y: y + 124,
      w: campPreview.level > 1 ? 212 : W - 68,
      h: 48,
      radius: 14,
      fill: THEME.surfaceMuted,
      stroke: THEME.border,
      color: THEME.ink,
      bold: true,
      fontSize: 14.5,
      label: campPreview.level === 1 ? '开启第 1 关（10秒上手）' : '继续第 ' + campPreview.level + ' 关 →'
    });

    if (campPreview.level > 1) {
      drawButton(ctx, hitAreas, {
        id: 'replay_lv1',
        x: 256,
        y: y + 124,
        w: 100,
        h: 48,
        radius: 14,
        fill: THEME.surface,
        stroke: THEME.border,
        color: THEME.inkSub,
        bold: true,
        fontSize: 12.5,
        label: '回味首关',
        sublabel: '4×4 放松'
      });
    }

    // === BOTTOM GALLERY STATS & COLLECTED PALETTE SWATCHES ===
    y += campCardH + 16;
    fillRoundRect(ctx, 20, y, W - 40, 88, 18, THEME.surfaceMuted, THEME.border, 1);

    const cols = [
      { label: '已还原画作', val: String(state.stats.totalSolved || 0) },
      { label: '莫奈级认证', val: String(state.stats.monetCount || 0) },
      { label: '最佳连胜', val: String(state.stats.bestStreak || 0) + ' 天' }
    ];
    for (let i = 0; i < cols.length; i++) {
      const cx = 20 + ((W - 40) / 3) * (i + 0.5);
      ctx.fillStyle = THEME.ink;
      ctx.font = '800 16px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cols[i].val, cx, y + 24);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11px "PingFang SC", sans-serif';
      ctx.fillText(cols[i].label, cx, y + 43);
    }

    // Miniature collected color swatch bar along the bottom of the stats card
    const swatchY = y + 60;
    const recent = (state.stats.gallery && state.stats.gallery.length > 0)
      ? state.stats.gallery.slice(-6)
      : HueEngine.CURATED_PALETTES.slice(0, 6).map(function (p) {
          return { name: p.name, corners: p.corners };
        });
    const swGap = 6;
    const swTotalW = W - 68;
    const swW = (swTotalW - swGap * (recent.length - 1)) / recent.length;
    for (let i = 0; i < recent.length; i++) {
      const sx = 34 + i * (swW + swGap);
      const grad = ctx.createLinearGradient(sx, swatchY, sx + swW, swatchY);
      grad.addColorStop(0, recent[i].corners[0]);
      grad.addColorStop(0.5, recent[i].corners[1]);
      grad.addColorStop(1, recent[i].corners[3]);
      fillRoundRect(ctx, sx, swatchY, swW, 14, 7, grad, 'rgba(31,29,26,0.08)', 0.8);
    }
  }

  // === PLAY SCREEN ===
  function renderPlay(ctx, state, hitAreas, safeTop) {
    const s = state.session;
    const puzzle = s.puzzle;
    const y0 = safeTop + 6;

    // Header Row
    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: 18,
      y: y0,
      w: 66,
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
    ctx.font = '800 16.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const headerTitle = puzzle.isDaily
      ? '今日色觉挑战'
      : '第 ' + puzzle.level + ' 关 · ' + puzzle.palette.name;
    ctx.fillText(headerTitle, 195, y0 + 10.5);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 11px "PingFang SC", sans-serif';
    const headerSub = puzzle.isDaily
      ? '「' + puzzle.palette.name + '」· ' + puzzle.cols + '×' + puzzle.rows + ' ' + puzzle.anchorLabel
      : puzzle.cols + '×' + puzzle.rows + ' · ' + puzzle.anchorLabel;
    ctx.fillText(headerSub, 195, y0 + 27);

    drawButton(ctx, hitAreas, {
      id: 'open_rules',
      x: 296,
      y: y0,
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
      y: y0,
      w: 36,
      h: 34,
      radius: 11,
      fill: THEME.surface,
      stroke: THEME.border,
      fontSize: 13,
      label: state.soundEnabled ? '🔊' : '🔇'
    });

    // Status Strip
    const barY = y0 + 46;
    fillRoundRect(ctx, 18, barY, 354, 40, 13, THEME.surface, THEME.border, 1);

    const prog = HueEngine.countCorrectTiles(s.grid, puzzle.anchors);
    ctx.fillStyle = THEME.ink;
    ctx.font = '700 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('步数 ' + s.moves, 32, barY + 20.5);

    ctx.fillStyle = THEME.inkLight;
    ctx.font = '500 11.5px "PingFang SC", sans-serif';
    ctx.fillText('/ 最佳 ' + puzzle.minSwaps, 88, barY + 20.5);

    ctx.fillStyle = THEME.ink;
    ctx.font = '700 13px "PingFang SC", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⏱ ' + formatTime(s.elapsed), 205, barY + 20.5);

    ctx.fillStyle = prog.correct === prog.movable ? THEME.success : THEME.inkSub;
    ctx.font = '600 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('归位 ' + prog.correct + '/' + prog.movable, 358, barY + 20.5);

    // === ELEVATED GALLERY MAT FRAME ===
    const rect = computeBoardLayout(puzzle, safeTop);
    state.boardRect = rect;

    // Outer gallery mat shadow & crisp warm white mat board
    ctx.save();
    ctx.shadowColor = 'rgba(31, 29, 26, 0.13)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 9;
    fillRoundRect(ctx, rect.matX, rect.matY, rect.matW, rect.matH, 20, THEME.surface, THEME.border, 1);
    ctx.restore();

    // Collect slots currently flying or dragged so base pass skips drawing them statically
    const flyingSlots = {};
    for (let i = 0; i < s.swapAnims.length; i++) {
      flyingSlots[s.swapAnims[i].toSlot] = true;
    }
    const draggingActive = Boolean(state.drag.active && state.drag.dragging && state.drag.srcIdx !== null);

    // Inner clipped seamless edge-to-edge gradient grid
    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 11);
    ctx.clip();

    // Base fill beneath recessed drag/flight slots
    ctx.fillStyle = '#EAE6DE';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    // 1. Static tiles
    const ts = rect.tileSize;
    for (let slot = 0; slot < s.grid.length; slot++) {
      if (flyingSlots[slot]) continue;
      if (draggingActive && slot === state.drag.srcIdx) {
        // Draw gentle recessed ghost of the dragged tile in its vacated slot
        const pGhost = slotToXY(rect, slot);
        const ghostTile = puzzle.tiles[s.grid[slot]];
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = ghostTile.css;
        ctx.fillRect(pGhost.x, pGhost.y, ts + 0.7, ts + 0.7);
        ctx.restore();
        continue;
      }
      if (s.selectedIdx === slot) continue; // drawn elevated in overlay pass

      const pos = slotToXY(rect, slot);
      const tile = puzzle.tiles[s.grid[slot]];
      ctx.fillStyle = tile.css;
      ctx.fillRect(pos.x, pos.y, ts + 0.7, ts + 0.7);

      const isAnchor = puzzle.anchors[slot];
      const isAutoLocked = Boolean(!isAnchor && s.locked[slot]);
      if (isAnchor || isAutoLocked) {
        const pulse = s.anchorPulseSlot === slot && s.anchorPulseTimer > 0
          ? 1 + Math.sin(s.anchorPulseTimer * 24) * 0.35
          : 1;
        drawAnchorDot(ctx, pos.x + ts * 0.5, pos.y + ts * 0.5, ts, tile.isLight, isAutoLocked, pulse);
      }
    }

    // 2. Hover highlight during drag-to-swap
    if (draggingActive && state.drag.hoverIdx !== null) {
      const hp = slotToXY(rect, state.drag.hoverIdx);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = 3;
      ctx.strokeRect(hp.x + 2, hp.y + 2, ts - 4, ts - 4);
      ctx.restore();
    }

    // 3. Preview Original cross-fade overlay (👁 预览原图)
    if (s.peekTimer > 0) {
      const fadeIn = Math.min(1, (s.peekDuration - s.peekTimer) / 0.18);
      const fadeOut = Math.min(1, s.peekTimer / 0.24);
      const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      ctx.save();
      ctx.globalAlpha = alpha;
      for (let slot = 0; slot < puzzle.tiles.length; slot++) {
        const pos = slotToXY(rect, slot);
        const solvedTile = puzzle.tiles[slot];
        ctx.fillStyle = solvedTile.css;
        ctx.fillRect(pos.x, pos.y, ts + 0.7, ts + 0.7);
        if (puzzle.anchors[slot]) {
          drawAnchorDot(ctx, pos.x + ts * 0.5, pos.y + ts * 0.5, ts, solvedTile.isLight, false, 1);
        }
      }
      ctx.restore();
    }

    // 4. Victory shimmer wave sweeping across the seamless completed gradient!
    if (s.winWaveTimer > 0) {
      const progress = 1 - s.winWaveTimer / s.winWaveDuration;
      const diag = rect.w + rect.h;
      const sweepPos = -diag * 0.25 + progress * (diag * 1.5);
      ctx.save();
      ctx.translate(rect.x, rect.y);
      const grad = ctx.createLinearGradient(
        sweepPos - 60,
        sweepPos - 60,
        sweepPos + 60,
        sweepPos + 60
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.48)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, rect.w, rect.h);
      ctx.restore();
    }

    ctx.restore(); // end inner gradient clip

    // === ELEVATED OVERLAY PASS (Popped Selected Tile, Flying Swap Tiles, Dragged Tile, Sparkles) ===

    // A. Selected tile (Tap-to-swap): pops up with crisp white rim & shadow
    if (s.selectedIdx !== null && !draggingActive && s.peekTimer <= 0) {
      const selSlot = s.selectedIdx;
      const sp = slotToXY(rect, selSlot);
      const selTile = puzzle.tiles[s.grid[selSlot]];
      const breathe = 1.08 + Math.sin(state.time * 6.5) * 0.02;

      ctx.save();
      ctx.translate(sp.x + ts * 0.5, sp.y + ts * 0.5);
      ctx.scale(breathe, breathe);
      ctx.shadowColor = 'rgba(31, 29, 26, 0.28)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      fillRoundRect(ctx, -ts * 0.5, -ts * 0.5, ts, ts, 8, selTile.css, '#FFFFFF', 2.8);
      ctx.restore();
    }

    // B. Smooth ease-out flight animations for swapping tiles (and auto-place flight)
    for (let i = 0; i < s.swapAnims.length; i++) {
      const anim = s.swapAnims[i];
      const rawT = Math.max(0, Math.min(1, anim.elapsed / anim.duration));
      const eT = easeOutCubic(rawT);
      // Slight perpendicular arc so crossing tiles gracefully glide past one another
      const arc = Math.sin(rawT * Math.PI) * (anim.arcOffset || 0);
      const cx = anim.fromX + (anim.toX - anim.fromX) * eT + anim.perpX * arc;
      const cy = anim.fromY + (anim.toY - anim.fromY) * eT + anim.perpY * arc;
      const lift = 1 + Math.sin(rawT * Math.PI) * (anim.isGold ? 0.16 : 0.09);
      const tile = puzzle.tiles[anim.tileId];

      ctx.save();
      ctx.translate(cx + ts * 0.5, cy + ts * 0.5);
      ctx.scale(lift, lift);
      ctx.shadowColor = anim.isGold ? 'rgba(217, 154, 43, 0.45)' : 'rgba(31, 29, 26, 0.22)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      fillRoundRect(
        ctx,
        -ts * 0.5,
        -ts * 0.5,
        ts,
        ts,
        Math.max(2, Math.sin(rawT * Math.PI) * 8),
        tile.css,
        anim.isGold ? '#FDE68A' : 'rgba(255, 255, 255, 0.72)',
        anim.isGold ? 2.6 : 1.5
      );
      if (anim.isGold) {
        drawAnchorDot(ctx, 0, 0, ts, tile.isLight, true, 1);
      }
      ctx.restore();
    }

    // C. Actively dragged tile tracking finger
    if (draggingActive) {
      const dragTile = puzzle.tiles[s.grid[state.drag.srcIdx]];
      ctx.save();
      ctx.translate(state.drag.curX, state.drag.curY);
      ctx.scale(1.13, 1.13);
      ctx.shadowColor = 'rgba(31, 29, 26, 0.3)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 9;
      fillRoundRect(ctx, -ts * 0.5, -ts * 0.5, ts, ts, 9, dragTile.css, '#FFFFFF', 2.8);
      ctx.restore();
    }

    // D. Golden sparkle particles (when auto-place locks a tile)
    for (let i = 0; i < s.sparkles.length; i++) {
      const p = s.sparkles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const r = p.size * alpha;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.35, -r * 0.35);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.35, r * 0.35);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.35, r * 0.35);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.35, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // E. Preview Original floating countdown pill
    if (s.peekTimer > 0) {
      const pillW = 166;
      const pillX = Math.round((390 - pillW) * 0.5);
      const pillY = rect.matY - 14;
      fillRoundRect(ctx, pillX, pillY, pillW, 28, 14, 'rgba(31, 29, 26, 0.88)');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 11.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👁 原图预览 · ' + s.peekTimer.toFixed(1) + 's', 195, pillY + 14.5);
    }

    // Contextual Zen Whisper above Tool Dock
    const tipY = 718;
    ctx.fillStyle = THEME.inkLight;
    ctx.font = '500 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tipText = s.solved
      ? '✨ 色彩已归于和谐……'
      : s.selectedIdx !== null
      ? '再轻点任意一个无圆点色块完成丝滑互换'
      : '轻点两块互换 · 或直接拖拽交换 · 圆点 • 为固定锚点';
    ctx.fillText(tipText, 195, tipY);

    // === BOTTOM TOOL DOCK ===
    const dockY = 740;
    const dockH = 64;
    const btnW = 110;
    const gap = 12;
    const startX = Math.round((390 - (btnW * 3 + gap * 2)) * 0.5);

    const peekFree = s.peeksUsed < 1;
    drawButton(ctx, hitAreas, {
      id: 'tool_peek',
      x: startX,
      y: dockY,
      w: btnW,
      h: dockH,
      radius: 15,
      fill: THEME.surface,
      stroke: THEME.border,
      shadow: true,
      color: THEME.ink,
      bold: true,
      fontSize: 13.5,
      label: '👁 预览原图',
      sublabel: peekFree ? '免费 1 次' : '🎬 广告解锁',
      subcolor: peekFree ? THEME.success : THEME.goldInk,
      disabled: s.solved || s.peekTimer > 0
    });

    const autoFree = s.autoPlacesUsed < 1;
    drawButton(ctx, hitAreas, {
      id: 'tool_autoplace',
      x: startX + btnW + gap,
      y: dockY,
      w: btnW,
      h: dockH,
      radius: 15,
      fill: autoFree ? THEME.goldSoft : THEME.surface,
      stroke: autoFree ? '#F5D08A' : THEME.border,
      shadow: true,
      color: THEME.ink,
      bold: true,
      fontSize: 13.5,
      label: '💡 自动归位',
      sublabel: autoFree ? '免费 1 次' : '🎬 广告解锁',
      subcolor: autoFree ? THEME.goldInk : THEME.goldInk,
      disabled: s.solved
    });

    drawButton(ctx, hitAreas, {
      id: 'tool_undo',
      x: startX + (btnW + gap) * 2,
      y: dockY,
      w: btnW,
      h: dockH,
      radius: 15,
      fill: THEME.surface,
      stroke: THEME.border,
      shadow: true,
      color: THEME.ink,
      bold: true,
      fontSize: 13.5,
      label: '↩ 撤销',
      sublabel: s.history.length > 0 ? '可撤 ' + s.history.length + ' 步' : '暂无记录',
      subcolor: THEME.inkLight,
      disabled: s.solved || s.history.length === 0
    });
  }

  // === 3-SECOND VISUAL RULES MODAL ===
  function drawMiniRule1(ctx, x, y, s) {
    drawMiniArtPrint(ctx, x, y, s, s, HueEngine.CURATED_PALETTES[0], 3, 3, 9, true);
  }

  function drawMiniRule2(ctx, x, y, s) {
    fillRoundRect(ctx, x, y, s, s, 9, THEME.surfaceMuted, THEME.border, 1);
    const sz = s * 0.36;
    fillRoundRect(ctx, x + s * 0.12, y + s * 0.14, sz, sz, 6, '#F4A261', '#FFFFFF', 2);
    fillRoundRect(ctx, x + s * 0.52, y + s * 0.5, sz, sz, 6, '#457B9D', '#FFFFFF', 2);
    ctx.save();
    ctx.strokeStyle = THEME.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.54, y + s * 0.28);
    ctx.quadraticCurveTo(x + s * 0.78, y + s * 0.28, x + s * 0.72, y + s * 0.45);
    ctx.moveTo(x + s * 0.46, y + s * 0.72);
    ctx.quadraticCurveTo(x + s * 0.22, y + s * 0.72, x + s * 0.28, y + s * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  function drawMiniRule3(ctx, x, y, s) {
    fillRoundRect(ctx, x, y, s, s, 9, THEME.goldSoft, '#F5D08A', 1.2);
    ctx.fillStyle = THEME.goldInk;
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎨', x + s * 0.5, y + s * 0.42);
    ctx.font = '700 9.5px "PingFang SC", sans-serif';
    ctx.fillText('莫奈级', x + s * 0.5, y + s * 0.78);
  }

  function renderRulesModal(ctx, state, hitAreas) {
    ctx.fillStyle = 'rgba(31, 29, 26, 0.56)';
    ctx.fillRect(0, 0, 390, 844);
    registerHit(hitAreas, 'close_modal', 0, 0, 390, 844);

    const mx = 20;
    const my = 128;
    const mw = 350;
    const mh = 568;
    fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, THEME.border, 1.2);
    registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

    ctx.fillStyle = THEME.ink;
    ctx.font = '800 20px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('🌈 极简色感 · 3秒上手', 195, my + 24);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.fillText('用最少的交换步数，让打乱的色块重归自然渐变', 195, my + 52);

    const rules = [
      {
        title: '1. 锚点 • 固定不动，指引方向',
        line1: '带有圆点 • 的色块已在正确位置上，',
        line2: '以它们为基准，推导四周平滑过渡的颜色。',
        draw: drawMiniRule1
      },
      {
        title: '2. 轻点互换 或 按住直接拖拽',
        line1: '轻点两个色块，它们会丝滑飞入对方位置；',
        line2: '也可以按住任意色块直接拖到目标格松手。',
        draw: drawMiniRule2
      },
      {
        title: '3. 步数越接近理论最优，评级越高',
        line1: '≤ 1.15× 理论最少步数即获「🎨 莫奈级绝对色觉」',
        line2: '卡壳时可用「👁 预览原图」或「💡 自动归位」。',
        draw: drawMiniRule3
      }
    ];

    let ry = my + 84;
    for (let i = 0; i < rules.length; i++) {
      fillRoundRect(ctx, mx + 16, ry, mw - 32, 110, 15, THEME.bg, THEME.border, 1);
      rules[i].draw(ctx, mx + 26, ry + 26, 58);

      ctx.fillStyle = THEME.ink;
      ctx.font = '800 13.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(rules[i].title, mx + 96, ry + 20);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 11.8px "PingFang SC", sans-serif';
      ctx.fillText(rules[i].line1, mx + 96, ry + 48);
      ctx.fillText(rules[i].line2, mx + 96, ry + 69);
      ry += 122;
    }

    drawButton(ctx, hitAreas, {
      id: 'close_modal',
      x: mx + 20,
      y: my + mh - 68,
      w: mw - 40,
      h: 48,
      radius: 14,
      fill: THEME.accent,
      color: '#FFFFFF',
      bold: true,
      fontSize: 15,
      label: '明白了，开始调色'
    });
  }

  // === GALLERY VICTORY MODAL ===
  function renderVictoryModal(ctx, state, hitAreas) {
    const v = state.victory;
    ctx.fillStyle = 'rgba(31, 29, 26, 0.58)';
    ctx.fillRect(0, 0, 390, 844);

    // Gentle gallery confetti colored directly from the restored OKLab palette
    for (let i = 0; i < state.confetti.length; i++) {
      const p = state.confetti[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.restore();
    }

    const artW = 116;
    const clampedArtH = Math.min(134, Math.max(96, Math.round(artW * (v.rows / v.cols))));
    const mx = 22;
    const mw = 346;
    const mh = clampedArtH + 430;
    const my = Math.round((844 - mh) * 0.5);
    fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, THEME.border, 1.2);
    registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

    // Framed miniature museum art print of the restored masterpiece
    const artX = Math.round((390 - artW) * 0.5);
    const artY = my + 24;

    ctx.save();
    ctx.shadowColor = 'rgba(31, 29, 26, 0.16)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    fillRoundRect(ctx, artX - 7, artY - 7, artW + 14, clampedArtH + 14, 14, '#FFFFFF', THEME.border, 1);
    ctx.restore();
    drawMiniArtPrint(ctx, artX, artY, artW, clampedArtH, v.palette, v.cols, v.rows, 8, false);

    let cy = artY + clampedArtH + 22;

    // Palette title
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      (v.isDaily ? '今日色觉画作' : '第 ' + v.level + ' 关画作') + ' · 「' + v.palette.name + '」',
      195,
      cy
    );

    // Viral Color Perception Rank pill
    cy += 24;
    fillRoundRect(ctx, mx + 36, cy, mw - 72, 38, 19, v.rank.softBg);
    ctx.fillStyle = v.rank.accentColor;
    ctx.font = '800 16px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(v.rank.badge, 195, cy + 19.5);

    // Stats Trio Card
    cy += 50;
    fillRoundRect(ctx, mx + 20, cy, mw - 40, 74, 16, THEME.bg, THEME.border, 1);
    const statsCols = [
      { val: v.moves + ' 步', sub: '理论最少 ' + v.minSwaps + ' 步' },
      { val: formatTime(v.elapsed), sub: '还原用时' },
      { val: v.rank.percentile + '%', sub: '击败好友' }
    ];
    for (let i = 0; i < statsCols.length; i++) {
      const sx = mx + 20 + ((mw - 40) / 3) * (i + 0.5);
      ctx.fillStyle = THEME.ink;
      ctx.font = '800 18px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statsCols[i].val, sx, cy + 27);

      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 10.5px "PingFang SC", sans-serif';
      ctx.fillText(statsCols[i].sub, sx, cy + 52);
    }

    // Shareable Emoji Color-Bar Result Card Preview
    cy += 88;
    fillRoundRect(ctx, mx + 20, cy, mw - 40, 78, 15, '#1F1D1A');
    ctx.fillStyle = '#F8F7F4';
    ctx.font = '700 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      (v.isDaily ? '#今日色觉挑战' : '#极简色感') + ' · ' + v.moves + '步还原 · 击败 ' + v.rank.percentile + '% 好友',
      195,
      cy + 15
    );
    ctx.font = '600 18px sans-serif';
    ctx.fillText(v.emojiBar, 195, cy + 40);

    // Action Buttons
    cy += 94;
    drawButton(ctx, hitAreas, {
      id: 'share_victory',
      x: mx + 20,
      y: cy,
      w: mw - 40,
      h: 48,
      radius: 14,
      fill: v.rank.accentColor,
      color: '#FFFFFF',
      bold: true,
      fontSize: 14.5,
      label: '📤 分享色觉报告到微信群 / 复制战报'
    });

    cy += 58;
    drawButton(ctx, hitAreas, {
      id: 'victory_next',
      x: mx + 20,
      y: cy,
      w: 176,
      h: 46,
      radius: 13,
      fill: THEME.accent,
      color: '#FFFFFF',
      bold: true,
      fontSize: 14,
      label: v.nextLabel
    });

    drawButton(ctx, hitAreas, {
      id: 'go_home',
      x: mx + 206,
      y: cy,
      w: 120,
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
    fillRoundRect(ctx, 44, 670, 302, 38, 19, 'rgba(31, 29, 26, 0.92)');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toastMsg, 195, 689.5);
    ctx.restore();
  }

  function render(ctx, state, safeTop) {
    const hitAreas = [];
    if (state.screen === 'home') {
      renderHome(ctx, state, hitAreas, safeTop);
    } else if (state.screen === 'play' && state.session) {
      renderPlay(ctx, state, hitAreas, safeTop);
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
    computeBoardLayout: computeBoardLayout,
    slotToXY: slotToXY,
    render: render
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.HueSortZen = root.HueSortZen || {};
    root.HueSortZen.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
