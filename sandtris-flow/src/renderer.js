(function (root) {
  const SandEngine =
    typeof module !== 'undefined' && module.exports
      ? require('./sand-engine.js')
      : root.SandtrisFlow && root.SandtrisFlow.SandEngine;

  const THEME = {
    bg: '#0C1222',
    bgTop: '#16223C',
    boardBg: '#070C18',
    surface: '#131D33',
    surfaceHi: '#1B2946',
    glass: 'rgba(19, 29, 51, 0.88)',
    border: 'rgba(148, 163, 184, 0.22)',
    borderHi: 'rgba(56, 189, 248, 0.42)',
    ink: '#F8FAFC',
    inkSub: '#94A3B8',
    coral: '#FB7185',
    sky: '#38BDF8',
    amber: '#FBBF24',
    mint: '#34D399'
  };

  const PIXEL_SCALE = 4; // 80x136 -> exact 320x544 px

  function computeLayout(safeTop) {
    const top = Math.max(12, Math.round(safeTop || 14));
    const compact = top > 56;
    const hudY = compact ? top : Math.max(26, top + 12);
    const hudH = compact ? 60 : 66;
    const gap1 = compact ? 8 : 12;
    const boardW = SandEngine.W * PIXEL_SCALE; // 320
    const boardH = SandEngine.H * PIXEL_SCALE; // 544
    const boardX = Math.round((390 - boardW) * 0.5); // 35
    const boardY = hudY + hudH + gap1;
    const gap2 = compact ? 10 : 14;
    const ctrlY = boardY + boardH + gap2;
    const ctrlH = compact ? 56 : 62;
    const subRowY = ctrlY + ctrlH + (compact ? 8 : 10);
    const subRowH = compact ? 42 : 46;

    return {
      compact: compact,
      hudY: hudY,
      hudH: hudH,
      boardX: boardX,
      boardY: boardY,
      boardW: boardW,
      boardH: boardH,
      ctrlY: ctrlY,
      ctrlH: ctrlH,
      subRowY: subRowY,
      subRowH: subRowH
    };
  }

  function formatNumber(n) {
    const v = Math.max(0, Math.floor(n || 0));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function getRankTitle(score) {
    if (score >= 15000) return '👑 像素解压宗师';
    if (score >= 8000) return '🌈 雪崩连击大师';
    if (score >= 3500) return '🔥 流沙建筑师';
    if (score >= 1200) return '✨ 沙丘掌控者';
    return '🏖️ 像素拾沙客';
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
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 3;
      fillRoundRect(ctx, x, y, w, h, r, opts.fill, opts.stroke, opts.lineWidth);
      ctx.restore();
    } else {
      fillRoundRect(ctx, x, y, w, h, r, opts.fill, opts.stroke, opts.lineWidth);
    }

    ctx.fillStyle = opts.color || THEME.ink;
    ctx.font =
      (opts.bold ? '800 ' : '600 ') +
      (opts.fontSize || 14) +
      'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -8 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = opts.subcolor || THEME.inkSub;
      ctx.font = '600 ' + (opts.subFontSize || 10) + 'px "PingFang SC", sans-serif';
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 11);
    }

    if (opts.id) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  function drawBackground(ctx, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, 844);
    grad.addColorStop(0, THEME.bgTop);
    grad.addColorStop(0.45, THEME.bg);
    grad.addColorStop(1, '#080D19');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 390, 844);

    // Subtle ambient glow aura
    const pulse = 0.5 + 0.5 * Math.sin((time || 0) * 1.2);
    const aura = ctx.createRadialGradient(195, 110, 12, 195, 110, 220);
    aura.addColorStop(0, 'rgba(56, 189, 248, ' + (0.08 + pulse * 0.03).toFixed(3) + ')');
    aura.addColorStop(1, 'rgba(12, 18, 34, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, 390, 360);
  }

  function createRenderer(platform) {
    const W = SandEngine.W;
    const H = SandEngine.H;
    const SHADE_LUT = SandEngine.SHADE_LUT;
    const SHADE_LEVELS = SandEngine.SHADE_LEVELS;

    // Offscreen 80x136 sand buffer for 60 FPS crisp 4x ImageData scaling
    let offCanvas = null;
    let offCtx = null;
    let imgData = null;

    if (platform && typeof platform.createOffscreenCanvas === 'function') {
      offCanvas = platform.createOffscreenCanvas(W, H);
    }
    if (offCanvas && typeof offCanvas.getContext === 'function') {
      offCtx = offCanvas.getContext('2d');
      if (offCtx && typeof offCtx.createImageData === 'function') {
        imgData = offCtx.createImageData(W, H);
      }
    }

    function syncSandBuffer(engine, time) {
      if (!offCtx) return;

      const grid = engine.grid;
      const shade = engine.shade;
      const clearing = engine.clearing;
      const isClearing = engine.clearingTimer > 0;
      const flashRatio = isClearing
        ? Math.max(0, Math.min(1, engine.clearingTimer / SandEngine.CLEAR_FLASH_DURATION))
        : 0;
      const flashPulse = 0.65 + 0.35 * Math.sin((time || 0) * 48);

      if (imgData && imgData.data) {
        const data = imgData.data;
        const len = W * H;
        for (let i = 0; i < len; i++) {
          const c = grid[i];
          const p = i * 4;
          if (c === 0) {
            data[p] = 0;
            data[p + 1] = 0;
            data[p + 2] = 0;
            data[p + 3] = 0;
          } else if (clearing[i] !== 0) {
            // Luminous white-hot flash right before vaporizing
            const lutOff = (c * SHADE_LEVELS + shade[i]) * 3;
            const mix = 0.62 + 0.38 * flashPulse * (0.5 + 0.5 * flashRatio);
            data[p] = Math.round(SHADE_LUT[lutOff] + (255 - SHADE_LUT[lutOff]) * mix);
            data[p + 1] = Math.round(SHADE_LUT[lutOff + 1] + (255 - SHADE_LUT[lutOff + 1]) * mix);
            data[p + 2] = Math.round(SHADE_LUT[lutOff + 2] + (255 - SHADE_LUT[lutOff + 2]) * mix);
            data[p + 3] = 255;
          } else {
            const lutOff = (c * SHADE_LEVELS + shade[i]) * 3;
            data[p] = SHADE_LUT[lutOff];
            data[p + 1] = SHADE_LUT[lutOff + 1];
            data[p + 2] = SHADE_LUT[lutOff + 2];
            data[p + 3] = 255;
          }
        }
        offCtx.putImageData(imgData, 0, 0);
      } else {
        // Fallback path if createImageData isn't available
        offCtx.clearRect(0, 0, W, H);
        for (let y = 0; y < H; y++) {
          const rowOff = y * W;
          for (let x = 0; x < W; x++) {
            const idx = rowOff + x;
            const c = grid[idx];
            if (c === 0) continue;
            offCtx.fillStyle = clearing[idx] !== 0 ? '#FFFFFF' : SandEngine.COLORS[c].hex;
            offCtx.fillRect(x, y, 1, 1);
          }
        }
      }

      engine.gridDirty = false;
    }

    function drawMiniPiece(ctx, spec, boxX, boxY, boxW, boxH) {
      if (!spec) return;
      const blocks = SandEngine.SHAPES[spec.shape][spec.rot & 3];
      const bounds = SandEngine.getShapeBounds(spec.shape, spec.rot);
      const cellPx = Math.min(11, Math.floor((boxW - 14) / bounds.wBlocks), Math.floor((boxH - 16) / bounds.hBlocks));
      const totalW = bounds.wBlocks * cellPx;
      const totalH = bounds.hBlocks * cellPx;
      const startX = boxX + (boxW - totalW) * 0.5;
      const startY = boxY + 12 + (boxH - 14 - totalH) * 0.5;
      const col = SandEngine.COLORS[spec.color] || SandEngine.COLORS[2];

      for (let i = 0; i < blocks.length; i++) {
        const rx = startX + (blocks[i][0] - bounds.minX) * cellPx;
        const ry = startY + (blocks[i][1] - bounds.minY) * cellPx;
        fillRoundRect(ctx, rx + 0.8, ry + 0.8, cellPx - 1.6, cellPx - 1.6, 2.2, col.hex);
        // Granular pixel glint inside mini block
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.fillRect(rx + 2, ry + 2, Math.max(2, cellPx * 0.28), Math.max(2, cellPx * 0.28));
      }
    }

    function drawActivePiece(ctx, engine, boardX, boardY) {
      const p = engine.piece;
      if (!p) return;

      const blocks = SandEngine.SHAPES[p.shape][p.rot & 3];
      const col = SandEngine.COLORS[p.color] || SandEngine.COLORS[2];
      const BS = SandEngine.BLOCK_SIZE;

      // 1. Translucent Ghost Landing Outline
      const ghostY = SandEngine.getGhostY(engine);
      if (ghostY > p.y) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = col.hex;
        ctx.fillStyle = col.hex;
        ctx.lineWidth = 1.6;
        for (let b = 0; b < blocks.length; b++) {
          const gx = p.x + blocks[b][0] * BS;
          const gy = ghostY + blocks[b][1] * BS;
          if (gy + BS <= 0) continue;
          const sx = boardX + gx * PIXEL_SCALE;
          const sy = boardY + gy * PIXEL_SCALE;
          const sw = BS * PIXEL_SCALE;
          const sh = BS * PIXEL_SCALE;
          ctx.globalAlpha = 0.08;
          ctx.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
          ctx.globalAlpha = 0.34;
          ctx.strokeRect(sx + 1, sy + 1, sw - 2, sh - 2);
        }
        ctx.restore();
      }

      // 2. Crisp Granular Falling Piece (rendered at exact 4px sand grain resolution)
      ctx.save();
      ctx.beginPath();
      ctx.rect(boardX, boardY, engine.W * PIXEL_SCALE, engine.H * PIXEL_SCALE);
      ctx.clip();

      for (let b = 0; b < blocks.length; b++) {
        const bx = p.x + blocks[b][0] * BS;
        const by = p.y + blocks[b][1] * BS;
        const grainBase = b * BS * BS;

        // Draw textured granular sand cells (2x2 grain patches for crispness & speed)
        for (let ly = 0; ly < BS; ly += 2) {
          const gy = by + ly;
          if (gy + 1 < 0 || gy >= engine.H) continue;
          for (let lx = 0; lx < BS; lx += 2) {
            const sIdx = p.grains[grainBase + ly * BS + lx];
            const lutOff = (p.color * SHADE_LEVELS + sIdx) * 3;
            ctx.fillStyle =
              'rgb(' + SHADE_LUT[lutOff] + ',' + SHADE_LUT[lutOff + 1] + ',' + SHADE_LUT[lutOff + 2] + ')';
            ctx.fillRect(
              boardX + (bx + lx) * PIXEL_SCALE,
              boardY + gy * PIXEL_SCALE,
              PIXEL_SCALE * 2,
              PIXEL_SCALE * 2
            );
          }
        }

        // Crisp luminous inner bevel so active piece stands out over settled sand
        const px = boardX + bx * PIXEL_SCALE;
        const py = boardY + by * PIXEL_SCALE;
        const pw = BS * PIXEL_SCALE;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(px + 0.7, py + 0.7, pw - 1.4, pw - 1.4);
      }

      ctx.restore();
    }

    function renderHome(ctx, state, hitAreas, safeTop) {
      drawBackground(ctx, state.time);
      const top = Math.max(24, Math.round(safeTop || 20));
      const heroY = top + 18;

      // Floating subtle ambient sand motes
      if (state.homeDemo && state.homeDemo.motes) {
        const motes = state.homeDemo.motes;
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          ctx.fillStyle = m.color;
          ctx.globalAlpha = m.alpha;
          ctx.fillRect(m.x, m.y, m.size, m.size);
        }
        ctx.globalAlpha = 1;
      }

      // Top live pixel-sand hero card
      const cardX = 24;
      const cardW = 342;
      const cardH = 228;
      fillRoundRect(ctx, cardX, heroY, cardW, cardH, 24, THEME.glass, THEME.borderHi, 1.6);

      // Animated pixel sand hourglass / dunes inside hero card
      if (state.homeDemo && state.homeDemo.grains) {
        ctx.save();
        roundRectPath(ctx, cardX + 2, heroY + 2, cardW - 4, cardH - 4, 22);
        ctx.clip();

        // Background dunes drawn from live mini sand mounds
        const dunes = state.homeDemo.dunes;
        for (let i = 0; i < dunes.length; i++) {
          const d = dunes[i];
          ctx.fillStyle = d.color;
          ctx.globalAlpha = 0.22;
          ctx.fillRect(cardX + d.x, heroY + cardH - d.h, d.w, d.h);
        }
        ctx.globalAlpha = 0.88;
        const grains = state.homeDemo.grains;
        for (let i = 0; i < grains.length; i++) {
          const g = grains[i];
          ctx.fillStyle = g.color;
          ctx.fillRect(cardX + g.x, heroY + g.y, 4, 4);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      // Pill badge
      fillRoundRect(ctx, 114, heroY + 20, 162, 26, 13, 'rgba(56, 189, 248, 0.16)', 'rgba(56, 189, 248, 0.4)', 1);
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✨ SANDTRIS FLOW · 像素解压', 195, heroY + 33.5);

      // Main Title
      ctx.save();
      ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 40px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('流沙方块', 195, heroY + 90);
      ctx.restore();

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.fillText('落地化沙 · 同色连壁整片汽化 · 连锁雪崩', 195, heroY + 132);

      // Four vivid sand color swatch dots
      const swatchY = heroY + 166;
      const swatchCols = [THEME.coral, THEME.sky, THEME.amber, THEME.mint];
      for (let i = 0; i < swatchCols.length; i++) {
        const sx = 143 + i * 32;
        ctx.save();
        ctx.shadowColor = swatchCols[i];
        ctx.shadowBlur = 10;
        fillRoundRect(ctx, sx, swatchY, 16, 16, 4, swatchCols[i]);
        ctx.restore();
      }

      // Mode buttons
      const btnStartY = heroY + cardH + 24;
      const classicGrad = ctx.createLinearGradient(28, btnStartY, 362, btnStartY + 70);
      classicGrad.addColorStop(0, '#0EA5E9');
      classicGrad.addColorStop(0.55, '#10B981');
      classicGrad.addColorStop(1, '#34D399');
      drawButton(ctx, hitAreas, {
        id: 'start_classic',
        x: 28,
        y: btnStartY,
        w: 334,
        h: 70,
        radius: 18,
        fill: classicGrad,
        glow: 'rgba(14, 165, 233, 0.4)',
        color: '#FFFFFF',
        bold: true,
        fontSize: 19,
        label: '▶ 经典无尽模式',
        sublabel: '历史最高：' + formatNumber(state.stats.bestScore) + ' 分  ·  畅爽冲击雪崩连击',
        subcolor: 'rgba(248, 250, 252, 0.9)',
        subFontSize: 11
      });

      const dailyDoneScore =
        state.stats.dailyBest && state.stats.dailyBest[state.todayKey]
          ? state.stats.dailyBest[state.todayKey]
          : 0;
      const dailyGrad = ctx.createLinearGradient(28, btnStartY + 86, 362, btnStartY + 150);
      dailyGrad.addColorStop(0, '#1E293B');
      dailyGrad.addColorStop(1, '#262344');
      drawButton(ctx, hitAreas, {
        id: 'start_daily',
        x: 28,
        y: btnStartY + 86,
        w: 334,
        h: 64,
        radius: 18,
        fill: dailyGrad,
        stroke: 'rgba(251, 191, 36, 0.55)',
        lineWidth: 1.6,
        color: '#FDE68A',
        bold: true,
        fontSize: 16,
        label: '📅 每日流沙种子  (' + state.todayKey + ')',
        sublabel:
          dailyDoneScore > 0
            ? '今日纪录：' + formatNumber(dailyDoneScore) + ' 分 · 再次刷新！'
            : '全网同步方块顺序 · 每天一局公平冲榜',
        subcolor: '#CBD5E1',
        subFontSize: 11
      });

      // Personal Stats Card
      const statsY = btnStartY + 168;
      fillRoundRect(ctx, 28, statsY, 334, 82, 18, THEME.surface, THEME.border, 1.2);
      const statItems = [
        { label: '历史最高分', val: formatNumber(state.stats.bestScore), color: THEME.sky },
        { label: '最高雪崩连击', val: '×' + (state.stats.bestCombo || 0), color: THEME.amber },
        { label: '累计汽化沙粒', val: formatNumber(state.stats.totalGrains), color: THEME.mint }
      ];
      for (let i = 0; i < statItems.length; i++) {
        const cx = 28 + (334 / 3) * (i + 0.5);
        ctx.fillStyle = statItems[i].color;
        ctx.font = '800 19px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(statItems[i].val, cx, statsY + 30);
        ctx.fillStyle = THEME.inkSub;
        ctx.font = '600 11px "PingFang SC", sans-serif';
        ctx.fillText(statItems[i].label, cx, statsY + 58);
      }

      // Bottom utility row: Rules & Sound
      const utilY = statsY + 100;
      drawButton(ctx, hitAreas, {
        id: 'open_rules',
        x: 28,
        y: utilY,
        w: 160,
        h: 48,
        radius: 14,
        fill: THEME.surfaceHi,
        stroke: THEME.border,
        color: '#E2E8F0',
        bold: true,
        fontSize: 14,
        label: '📖 3秒玩法说明'
      });

      drawButton(ctx, hitAreas, {
        id: 'toggle_sound',
        x: 202,
        y: utilY,
        w: 160,
        h: 48,
        radius: 14,
        fill: THEME.surfaceHi,
        stroke: THEME.border,
        color: state.soundEnabled ? '#7DD3FC' : '#94A3B8',
        bold: true,
        fontSize: 14,
        label: state.soundEnabled ? '🔊 解压音效：开' : '🔇 解压音效：关'
      });
    }

    function renderPlay(ctx, state, hitAreas, safeTop) {
      const p = state.play;
      const engine = p.engine;
      const layout = computeLayout(safeTop);
      state.layout = layout;

      drawBackground(ctx, state.time);

      // 1. Top HUD Bar
      const hudY = layout.hudY;
      const hudH = layout.hudH;

      // Utility icons on left (Home, Rules ?, Sound)
      const iconSz = 32;
      const iconGap = 5;
      const iconY = hudY + Math.round((hudH - iconSz) * 0.5);
      drawButton(ctx, hitAreas, {
        id: 'go_home',
        x: 18,
        y: iconY,
        w: iconSz,
        h: iconSz,
        radius: 10,
        fill: THEME.surface,
        stroke: THEME.border,
        fontSize: 15,
        label: '🏠'
      });
      drawButton(ctx, hitAreas, {
        id: 'open_rules',
        x: 18 + iconSz + iconGap,
        y: iconY,
        w: iconSz,
        h: iconSz,
        radius: 10,
        fill: THEME.surface,
        stroke: THEME.border,
        color: '#7DD3FC',
        bold: true,
        fontSize: 15,
        label: '?'
      });
      drawButton(ctx, hitAreas, {
        id: 'toggle_sound',
        x: 18 + (iconSz + iconGap) * 2,
        y: iconY,
        w: iconSz,
        h: iconSz,
        radius: 10,
        fill: THEME.surface,
        stroke: THEME.border,
        fontSize: 14,
        label: state.soundEnabled ? '🔊' : '🔇'
      });

      // Center Score Card
      const scoreX = 130;
      const scoreW = 154;
      fillRoundRect(ctx, scoreX, hudY, scoreW, hudH, 14, THEME.surface, THEME.border, 1.2);

      // Mode tag & Best score
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.mode === 'daily' ? '#FDE047' : '#7DD3FC';
      ctx.font = '700 10px "PingFang SC", sans-serif';
      const modeTag = p.mode === 'daily' ? '📅 每日种子' : '✨ 经典无尽';
      ctx.fillText(modeTag + '  ·  最高 ' + formatNumber(p.bestScore), scoreX + scoreW * 0.5, hudY + 14);

      // Score value
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px "PingFang SC", sans-serif';
      ctx.fillText(formatNumber(engine.score), scoreX + scoreW * 0.5, hudY + (layout.compact ? 40 : 42));

      // Right NEXT Preview Box
      const nextX = 292;
      const nextW = 80;
      fillRoundRect(ctx, nextX, hudY, nextW, hudH, 14, THEME.surface, THEME.borderHi, 1.2);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '800 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('NEXT', nextX + nextW * 0.5, hudY + 5);
      drawMiniPiece(ctx, engine.nextPiece, nextX, hudY, nextW, hudH);

      // 2. Main Sand Board Frame (320 x 544 exact 4x pixel scale)
      const shakeX = engine.shake > 0.1 ? (Math.random() - 0.5) * engine.shake * 2 : 0;
      const shakeY = engine.shake > 0.1 ? (Math.random() - 0.5) * engine.shake * 2 : 0;
      const bx = layout.boardX + shakeX;
      const by = layout.boardY + shakeY;
      const bw = layout.boardW;
      const bh = layout.boardH;

      // Wall-bridge glowing guides on left & right exterior edges
      const sharedWallMask = engine.leftWallColors & engine.rightWallColors;
      for (let side = 0; side < 2; side++) {
        const mask = side === 0 ? engine.leftWallColors : engine.rightWallColors;
        const wx = side === 0 ? bx - 9 : bx + bw + 5;
        let wallColor = 'rgba(148, 163, 184, 0.16)';
        let glowWall = false;
        if (sharedWallMask !== 0) {
          for (let c = 1; c <= 4; c++) {
            if ((sharedWallMask & (1 << c)) !== 0) {
              wallColor = SandEngine.COLORS[c].hex;
              glowWall = true;
              break;
            }
          }
        } else if (mask !== 0) {
          wallColor = 'rgba(56, 189, 248, 0.35)';
        }
        ctx.save();
        if (glowWall) {
          ctx.shadowColor = wallColor;
          ctx.shadowBlur = 10;
        }
        fillRoundRect(ctx, wx, by + 76, 4, bh - 88, 2, wallColor);
        ctx.restore();
      }

      // Outer glass frame
      const dangerRatio = Math.min(1, engine.dangerTimer / SandEngine.DANGER_LIMIT);
      const frameStroke =
        dangerRatio > 0.05
          ? 'rgba(251, 113, 133, ' + (0.45 + 0.5 * Math.abs(Math.sin(state.time * 12))).toFixed(2) + ')'
          : 'rgba(148, 163, 184, 0.3)';
      fillRoundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 14, '#091020', frameStroke, 2);
      ctx.fillStyle = THEME.boardBg;
      ctx.fillRect(bx, by, bw, bh);

      // Subtle 10x17 classic Tetris grid lines
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
      ctx.lineWidth = 1;
      const cellPx = SandEngine.BLOCK_SIZE * PIXEL_SCALE; // 32px
      ctx.beginPath();
      for (let c = 1; c < 10; c++) {
        const lx = bx + c * cellPx + 0.5;
        ctx.moveTo(lx, by);
        ctx.lineTo(lx, by + bh);
      }
      for (let r = 1; r < 17; r++) {
        const ly = by + r * cellPx + 0.5;
        ctx.moveTo(bx, ly);
        ctx.lineTo(bx + bw, ly);
      }
      ctx.stroke();
      ctx.restore();

      // Danger vignette & dashed line at y = DANGER_Y (18 * 4 = 72px)
      const dangerLineY = by + SandEngine.DANGER_Y * PIXEL_SCALE;
      if (dangerRatio > 0.02) {
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 14);
        const vig = ctx.createLinearGradient(bx, by, bx, dangerLineY + 26);
        vig.addColorStop(0, 'rgba(244, 63, 94, ' + (0.18 + dangerRatio * 0.25 + pulse * 0.1).toFixed(3) + ')');
        vig.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = vig;
        ctx.fillRect(bx, by, bw, dangerLineY - by + 26);
      }

      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle =
        dangerRatio > 0.05
          ? 'rgba(251, 113, 133, ' + (0.65 + 0.35 * Math.sin(state.time * 16)).toFixed(2) + ')'
          : 'rgba(251, 113, 133, 0.35)';
      ctx.lineWidth = dangerRatio > 0.05 ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(bx + 2, dangerLineY + 0.5);
      ctx.lineTo(bx + bw - 2, dangerLineY + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny danger label
      ctx.fillStyle = dangerRatio > 0.05 ? '#FDA4AF' : 'rgba(251, 113, 133, 0.55)';
      ctx.font = '700 9px "PingFang SC", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        dangerRatio > 0.05
          ? '⚠️ 危险 ' + Math.max(0, SandEngine.DANGER_LIMIT - engine.dangerTimer).toFixed(1) + 's'
          : '警戒线',
        bx + bw - 6,
        dangerLineY - 3
      );
      ctx.restore();

      // 3. Crisp 4x Offscreen Sand Canvas Layer
      if (engine.gridDirty || engine.clearingTimer > 0) {
        syncSandBuffer(engine, state.time);
      }
      if (offCanvas) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(offCanvas, bx, by, bw, bh);
        ctx.restore();
      }

      // 4. Clearing Luminous Wave Sweep
      if (engine.flashWave > 0.01) {
        ctx.save();
        ctx.globalAlpha = engine.flashWave * 0.32;
        const sweepX = bx + (1 - engine.flashWave) * bw;
        const waveGrad = ctx.createLinearGradient(sweepX - 40, by, sweepX + 40, by);
        waveGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        waveGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
        waveGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = waveGrad;
        ctx.fillRect(bx, by, bw, bh);
        ctx.restore();
      }

      // 5. Active Falling Piece + Ghost Preview
      drawActivePiece(ctx, engine, bx, by);

      // 6. Floating Luminous Vaporization Particles
      for (let i = 0; i < engine.particles.length; i++) {
        const pt = engine.particles[i];
        const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
        const px = bx + pt.x * PIXEL_SCALE;
        const py = by + pt.y * PIXEL_SCALE;
        const sz = pt.size * PIXEL_SCALE;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
        // Sparkling white pixel core
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = alpha * 0.65;
        ctx.fillRect(px - sz * 0.2, py - sz * 0.2, sz * 0.4, sz * 0.4);
        ctx.restore();
      }

      // 7. Floating Score / Combo Popups
      for (let i = 0; i < engine.floatTexts.length; i++) {
        const ft = engine.floatTexts[i];
        const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife * 1.4));
        const fx = bx + ft.x * PIXEL_SCALE;
        const fy = by + ft.y * PIXEL_SCALE;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = 'rgba(2, 6, 23, 0.9)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = ft.color;
        ctx.font = '900 ' + Math.round(17 * ft.scale) + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ft.text, fx, fy);
        ctx.restore();
      }

      // 8. Dramatic Combo Banner at upper board
      if (engine.comboBanner) {
        const cb = engine.comboBanner;
        const tNorm = cb.timer / cb.maxTimer;
        const alpha = Math.min(1, tNorm * 3.5);
        const popScale = tNorm > 0.85 ? 1 + (tNorm - 0.85) * 1.4 : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(195, by + 44);
        ctx.scale(popScale, popScale);
        fillRoundRect(ctx, -112, -26, 224, 52, 16, 'rgba(15, 23, 42, 0.92)', cb.color, 2);
        ctx.fillStyle = cb.color;
        ctx.font = '900 18px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cb.text, 0, -6);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 11px "PingFang SC", sans-serif';
        ctx.fillText(cb.sub, 0, 14);
        ctx.restore();
      }

      // 9. Bottom Tactile Thumb Control Buttons
      const ctrlY = layout.ctrlY;
      const ctrlH = layout.ctrlH;
      const ctrlGap = 8;
      const ctrlW = Math.floor((354 - ctrlGap * 3) / 4); // 82px each
      const held = state.heldButton;

      const thumbBtns = [
        { id: 'ctrl_left', label: '◀ 左', sub: '左移', accent: THEME.sky },
        { id: 'ctrl_rotate', label: '🔄 旋转', sub: '转向', accent: THEME.mint },
        { id: 'ctrl_down', label: '▼ 速降', sub: '按住加速', accent: THEME.amber },
        { id: 'ctrl_right', label: '▶ 右', sub: '右移', accent: THEME.sky }
      ];

      for (let i = 0; i < thumbBtns.length; i++) {
        const b = thumbBtns[i];
        const isPressed = held === b.id;
        drawButton(ctx, hitAreas, {
          id: b.id,
          x: 18 + i * (ctrlW + ctrlGap),
          y: ctrlY + (isPressed ? 2 : 0),
          w: ctrlW,
          h: ctrlH - (isPressed ? 2 : 0),
          radius: 15,
          fill: isPressed ? 'rgba(56, 189, 248, 0.28)' : THEME.surfaceHi,
          stroke: isPressed ? b.accent : THEME.border,
          lineWidth: isPressed ? 2 : 1.3,
          color: '#FFFFFF',
          bold: true,
          fontSize: 15,
          label: b.label,
          sublabel: b.sub,
          subcolor: THEME.inkSub,
          subFontSize: 10
        });
      }

      // 10. Second Control Row: Bottom Bomb Power-up + Quick Restart
      const subY = layout.subRowY;
      const subH = layout.subRowH;
      const bombGrad = ctx.createLinearGradient(18, subY, 274, subY + subH);
      bombGrad.addColorStop(0, p.freeBombs > 0 ? '#F59E0B' : '#7C3AED');
      bombGrad.addColorStop(1, p.freeBombs > 0 ? '#EF4444' : '#EC4899');
      drawButton(ctx, hitAreas, {
        id: 'tool_bomb',
        x: 18,
        y: subY,
        w: 256,
        h: subH,
        radius: 14,
        fill: bombGrad,
        glow: p.freeBombs > 0 ? 'rgba(245, 158, 11, 0.3)' : 'rgba(236, 72, 153, 0.3)',
        color: '#FFFFFF',
        bold: true,
        fontSize: 13,
        label:
          p.freeBombs > 0
            ? '⚡ 一键轰炸清底（免费 ×' + p.freeBombs + '）'
            : '⚡ 一键轰炸清底（🎬 广告解锁）'
      });

      drawButton(ctx, hitAreas, {
        id: 'restart_game',
        x: 282,
        y: subY,
        w: 90,
        h: subH,
        radius: 14,
        fill: THEME.surface,
        stroke: THEME.border,
        color: '#CBD5E1',
        bold: true,
        fontSize: 13,
        label: '↺ 重开'
      });

      // Gesture hint footer when spacious
      if (!layout.compact && subY + subH + 22 < 840) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.font = '500 11px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('沙盘手势：左右滑动移块 · 轻点旋转 · 快速下滑落底', 195, subY + subH + 20);
      }
    }

    function renderRulesModal(ctx, state, hitAreas) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(0, 0, 390, 844);

      const mx = 22;
      const my = 128;
      const mw = 346;
      const mh = 574;
      fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, THEME.borderHi, 2);
      registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

      // Header
      fillRoundRect(ctx, 130, my + 20, 130, 26, 13, 'rgba(56, 189, 248, 0.16)');
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '800 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3 秒看懂规则', 195, my + 33.5);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 23px "PingFang SC", sans-serif';
      ctx.fillText('流沙方块 · 像素解压', 195, my + 68);

      // Rule Card 1: Landing dissolves into sand
      const c1Y = my + 98;
      fillRoundRect(ctx, mx + 18, c1Y, mw - 36, 108, 16, '#0B1325', THEME.border, 1.2);
      // Diagram 1
      fillRoundRect(ctx, mx + 34, c1Y + 20, 24, 12, 3, THEME.sky);
      fillRoundRect(ctx, mx + 40, c1Y + 8, 12, 12, 3, THEME.sky);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 14px sans-serif';
      ctx.fillText('↓', mx + 46, c1Y + 46);
      // Sand mound pixels
      const moundPts = [
        [44, 58], [40, 62], [44, 62], [48, 62],
        [36, 66], [40, 66], [44, 66], [48, 66], [52, 66],
        [32, 70], [36, 70], [40, 70], [44, 70], [48, 70], [52, 70], [56, 70]
      ];
      ctx.fillStyle = THEME.sky;
      for (let i = 0; i < moundPts.length; i++) {
        ctx.fillRect(mx + moundPts[i][0], c1Y + moundPts[i][1] + 12, 4, 4);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.fillText('1. 方块落地瞬间化沙', mx + 92, c1Y + 34);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.fillText('俄罗斯方块触底后立刻解体为真实流沙，', mx + 92, c1Y + 60);
      ctx.fillText('沿 45° 自然堆叠滑落成沙丘。', mx + 92, c1Y + 80);

      // Rule Card 2: Left-to-Right same-color bridge clears!
      const c2Y = c1Y + 120;
      fillRoundRect(ctx, mx + 18, c2Y, mw - 36, 114, 16, '#0B1325', 'rgba(251, 113, 133, 0.4)', 1.2);
      // Diagram 2: left wall + coral sand wave + right wall
      ctx.fillStyle = '#FB7185';
      ctx.fillRect(mx + 28, c2Y + 26, 3, 56);
      ctx.fillRect(mx + 80, c2Y + 26, 3, 56);
      for (let gx = 0; gx < 12; gx++) {
        const waveY = Math.round(Math.sin(gx * 0.6) * 4);
        ctx.fillRect(mx + 32 + gx * 4, c2Y + 50 + waveY, 4, 8);
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('◀ 连通 ▶', mx + 56, c2Y + 38);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FDA4AF';
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.fillText('2. 同色连通左右两壁消除', mx + 92, c2Y + 34);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.fillText('任意同色流沙从最左壁连到最右壁，', mx + 92, c2Y + 60);
      ctx.fillText('整片沙层瞬间闪白汽化并爆分！', mx + 92, c2Y + 80);

      // Rule Card 3: Avalanche Combo & Danger Line
      const c3Y = c2Y + 126;
      fillRoundRect(ctx, mx + 18, c3Y, mw - 36, 108, 16, '#0B1325', 'rgba(251, 191, 36, 0.35)', 1.2);
      ctx.textAlign = 'center';
      ctx.fillStyle = THEME.amber;
      ctx.font = '900 18px sans-serif';
      ctx.fillText('🔥×3', mx + 55, c3Y + 42);
      ctx.fillStyle = THEME.mint;
      ctx.font = '700 11px "PingFang SC", sans-serif';
      ctx.fillText('雪崩倍分', mx + 55, c3Y + 70);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FDE68A';
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.fillText('3. 雪崩连击 · 守住警戒线', mx + 92, c3Y + 34);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.fillText('上层塌陷二次连壁触发 COMBO 倍数暴击；', mx + 92, c3Y + 60);
      ctx.fillText('沙堆超顶部红线 1.5 秒结束，可用清底救场！', mx + 92, c3Y + 80);

      // Controls compact tip
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.fillText('操作：底部按钮 / 沙盘拖动+轻点旋转+下滑速降 / 方向键+空格', 195, c3Y + 128);

      // Primary Dismiss CTA
      const ctaGrad = ctx.createLinearGradient(mx + 24, my + mh - 74, mx + mw - 24, my + mh - 22);
      ctaGrad.addColorStop(0, '#0EA5E9');
      ctaGrad.addColorStop(1, '#10B981');
      drawButton(ctx, hitAreas, {
        id: 'close_rules',
        x: mx + 24,
        y: my + mh - 74,
        w: mw - 48,
        h: 52,
        radius: 16,
        fill: ctaGrad,
        glow: 'rgba(14, 165, 233, 0.4)',
        color: '#FFFFFF',
        bold: true,
        fontSize: 16,
        label: state.screen === 'play' ? '知道了，开始解压！' : '明白，返回主页'
      });
    }

    function renderGameOverModal(ctx, state, hitAreas) {
      const p = state.play;
      const engine = p.engine;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(0, 0, 390, 844);

      const mx = 22;
      const my = 148;
      const mw = 346;
      const mh = 524;
      fillRoundRect(ctx, mx, my, mw, mh, 24, THEME.surface, 'rgba(251, 113, 133, 0.52)', 2);
      registerHit(hitAreas, 'modal_noop', mx, my, mw, mh);

      // Header badge
      const isNewRecord = p.isNewRecord;
      fillRoundRect(
        ctx,
        118,
        my + 22,
        154,
        28,
        14,
        isNewRecord ? 'rgba(251, 191, 36, 0.2)' : 'rgba(251, 113, 133, 0.18)'
      );
      ctx.fillStyle = isNewRecord ? '#FDE047' : '#FDA4AF';
      ctx.font = '800 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isNewRecord ? '🎉 打破个人新纪录！' : '⌛ 流沙漫过警戒线', 195, my + 36.5);

      // Final Score Hero
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 42px "PingFang SC", sans-serif';
      ctx.fillText(formatNumber(engine.score), 195, my + 86);

      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 13px "PingFang SC", sans-serif';
      ctx.fillText(
        getRankTitle(engine.score) + '  ·  ' + (p.mode === 'daily' ? '每日种子 ' + state.todayKey : '经典无尽'),
        195,
        my + 122
      );

      // Record Card Stats Box
      fillRoundRect(ctx, mx + 20, my + 146, mw - 40, 96, 16, '#0B1325', THEME.border, 1.2);
      const cols = [
        { label: '最高纪录', val: formatNumber(p.bestScore), color: THEME.sky },
        { label: '最高雪崩', val: '×' + engine.maxCombo, color: THEME.amber },
        { label: '汽化沙粒', val: formatNumber(engine.clearedGrains), color: THEME.mint }
      ];
      for (let i = 0; i < cols.length; i++) {
        const cx = mx + 20 + ((mw - 40) / 3) * (i + 0.5);
        ctx.fillStyle = cols[i].color;
        ctx.font = '800 19px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cols[i].val, cx, my + 178);
        ctx.fillStyle = THEME.inkSub;
        ctx.font = '600 11px "PingFang SC", sans-serif';
        ctx.fillText(cols[i].label, cx, my + 212);
      }

      // Primary Rewarded Ad Revive CTA
      const revGrad = ctx.createLinearGradient(mx + 20, my + 262, mx + mw - 20, my + 324);
      revGrad.addColorStop(0, '#F43F5E');
      revGrad.addColorStop(0.5, '#F59E0B');
      revGrad.addColorStop(1, '#10B981');
      drawButton(ctx, hitAreas, {
        id: 'revive_ad',
        x: mx + 20,
        y: my + 262,
        w: mw - 40,
        h: 62,
        radius: 16,
        fill: revGrad,
        glow: 'rgba(244, 63, 94, 0.42)',
        color: '#FFFFFF',
        bold: true,
        fontSize: 15,
        label: '🌈 清除底部 28 行沙层继续冲分',
        sublabel: '🎬 观看激励视频复活 · 保留当前全部高分',
        subcolor: 'rgba(255, 255, 255, 0.92)',
        subFontSize: 11
      });

      // Shareable Record Card Button
      drawButton(ctx, hitAreas, {
        id: 'share_score',
        x: mx + 20,
        y: my + 338,
        w: mw - 40,
        h: 48,
        radius: 14,
        fill: 'rgba(56, 189, 248, 0.18)',
        stroke: THEME.sky,
        color: '#7DD3FC',
        bold: true,
        fontSize: 14,
        label: '📤 分享流沙战绩卡 / 复制战报'
      });

      // Restart + Home row
      drawButton(ctx, hitAreas, {
        id: 'restart_game',
        x: mx + 20,
        y: my + 400,
        w: 148,
        h: 48,
        radius: 14,
        fill: THEME.surfaceHi,
        stroke: THEME.border,
        color: '#F8FAFC',
        bold: true,
        fontSize: 14,
        label: '↺ 再来一局'
      });

      drawButton(ctx, hitAreas, {
        id: 'go_home',
        x: mx + 178,
        y: my + 400,
        w: 148,
        h: 48,
        radius: 14,
        fill: THEME.surfaceHi,
        stroke: THEME.border,
        color: '#CBD5E1',
        bold: true,
        fontSize: 14,
        label: '🏠 返回主页'
      });

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('已累计投放 ' + engine.piecesDropped + ' 个方块 · 消除 ' + engine.clearCount + ' 次沙层', 195, my + 480);
    }

    function renderToast(ctx, state) {
      if (!state.toastMsg || state.toastTimer <= 0) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.toastTimer * 2.5);
      fillRoundRect(ctx, 35, 760, 320, 40, 20, 'rgba(15, 23, 42, 0.94)', 'rgba(56, 189, 248, 0.45)', 1.2);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.toastMsg, 195, 780.5);
      ctx.restore();
    }

    function render(ctx, state, safeTop) {
      const hitAreas = [];
      if (state.screen === 'home') {
        renderHome(ctx, state, hitAreas, safeTop);
      } else if (state.screen === 'play' && state.play) {
        renderPlay(ctx, state, hitAreas, safeTop);
      }

      if (state.modal === 'rules') {
        renderRulesModal(ctx, state, hitAreas);
      } else if (state.modal === 'gameover' && state.play) {
        renderGameOverModal(ctx, state, hitAreas);
      }

      renderToast(ctx, state);
      state.hitAreas = hitAreas;
    }

    return {
      THEME: THEME,
      PIXEL_SCALE: PIXEL_SCALE,
      computeLayout: computeLayout,
      render: render
    };
  }

  const exported = {
    THEME: THEME,
    PIXEL_SCALE: PIXEL_SCALE,
    computeLayout: computeLayout,
    createRenderer: createRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.SandtrisFlow = root.SandtrisFlow || {};
    root.SandtrisFlow.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
