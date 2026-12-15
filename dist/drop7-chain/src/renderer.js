(function (root) {
  const Engine =
    typeof module !== 'undefined' && module.exports
      ? require('./drop7-engine.js')
      : root.Drop7Chain.Engine;

  const THEME = {
    bg: '#100E2C',
    surface: '#141F36',
    surfaceHi: '#1D2C4A',
    boardBg: '#151333',
    cellBg: '#292750',
    border: 'rgba(148, 163, 184, 0.22)',
    ink: '#F8FAFC',
    inkSub: '#BBB9E1',
    accent: '#38BDF8',
    mint: '#10B981',
    gold: '#FACC15',
    coral: '#F43F5E',
    orange: '#F97316',
    violet: '#8B5CF6'
  };

  function formatNumber(n) {
    const val = Math.floor(Math.max(0, n || 0));
    return String(val).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function computeLayout(safeTop) {
    const top = Math.max(48, Math.round(safeTop || 12));
    const hudY = top;
    const turnBarY = top + 70;
    const railY = top + 110;
    const boardX = 18;
    const boardY = top + 172;
    const boardSize = 354;
    const pad = 9;
    const cellSize = 48; // 7 * 48 + 18 = 354
    const gridX = boardX + pad;
    const gridY = boardY + pad;
    const statusY = boardY + boardSize + 16;
    const toolbarY = statusY + 46;

    return {
      top: top,
      hudY: hudY,
      turnBarY: turnBarY,
      railY: railY,
      railCenterY: railY + 24,
      boardX: boardX,
      boardY: boardY,
      boardSize: boardSize,
      pad: pad,
      cellSize: cellSize,
      gridX: gridX,
      gridY: gridY,
      statusY: statusY,
      toolbarY: toolbarY
    };
  }

  function cellCenter(layout, r, c) {
    return {
      x: layout.gridX + c * layout.cellSize + layout.cellSize * 0.5,
      y: layout.gridY + r * layout.cellSize + layout.cellSize * 0.5
    };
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
    ctx.font =
      (opts.bold ? '800 ' : '600 ') +
      (opts.fontSize || 14) +
      'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + w * 0.5, y + h * 0.5 + (opts.sublabel ? -8 : 0.5));

    if (opts.sublabel) {
      ctx.fillStyle = opts.subcolor || THEME.inkSub;
      ctx.font = '600 ' + (opts.subSize || 10) + 'px "PingFang SC", sans-serif';
      ctx.fillText(opts.sublabel, x + w * 0.5, y + h * 0.5 + 11);
    }

    if (opts.id) {
      registerHit(hitAreas, opts.id, x, y, w, h, opts.data);
    }
  }

  function drawDisc(ctx, cx, cy, radius, disc, opts) {
    if (!disc) return;
    const o = opts || {};
    const sx = o.scaleX !== undefined ? o.scaleX : 1;
    const sy = o.scaleY !== undefined ? o.scaleY : 1;
    const alpha = o.alpha !== undefined ? o.alpha : 1;
    const r = radius;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx + (o.ox || 0), cy + (o.oy || 0));
    ctx.scale(sx, sy);

    if (o.isGhost) {
      const pal = Engine.DISC_PALETTE[disc.val] || Engine.DISC_PALETTE[4];
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.main;
      ctx.globalAlpha = alpha * 0.16;
      ctx.fill();
      ctx.globalAlpha = alpha * 0.65;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = pal.light;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.light;
      ctx.globalAlpha = alpha * 0.72;
      ctx.font = '800 ' + Math.round(r * 1.05) + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(disc.val), 0, 1);
      ctx.restore();
      ctx.restore();
      return;
    }

    // Bomb target ring
    if (o.bombHighlight) {
      const pulse = 0.5 + 0.5 * Math.sin((o.time || 0) * 10 + (disc.id || 0));
      ctx.beginPath();
      ctx.arc(0, 0, r + 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.45 + pulse * 0.5) + ')';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Overflow alarm ring
    if (o.dangerRing) {
      ctx.save();
      ctx.shadowColor = '#F43F5E';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    if (disc.state === 'stone2' || disc.state === 'stone1') {
      const sp = disc.state === 'stone1' ? Engine.STONE_PALETTE.stone1 : Engine.STONE_PALETTE.stone2;

      // 3D bottom lip
      ctx.beginPath();
      ctx.arc(0, 2.2, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      // Main metallic stone sphere
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.12, 0, 0, r);
      grad.addColorStop(0, sp.light);
      grad.addColorStop(0.55, sp.main);
      grad.addColorStop(1, sp.dark);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Engraved metallic inner bezel
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.strokeStyle = disc.state === 'stone1' ? 'rgba(253, 224, 71, 0.55)' : 'rgba(226, 232, 240, 0.32)';
      ctx.lineWidth = disc.state === 'stone1' ? 2 : 1.8;
      if (disc.state === 'stone1') ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Recessed center dot / rivet for uncracked stone
      if (disc.state === 'stone2') {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.32)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        // Visible jagged fracture lines for cracked stone1
        ctx.save();
        ctx.strokeStyle = '#FEF08A';
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 7;
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.22);
        ctx.lineTo(-r * 0.18, -r * 0.05);
        ctx.lineTo(r * 0.08, -r * 0.42);
        ctx.lineTo(r * 0.48, -r * 0.58);
        ctx.moveTo(-r * 0.18, -r * 0.05);
        ctx.lineTo(r * 0.15, r * 0.24);
        ctx.lineTo(r * 0.65, r * 0.12);
        ctx.moveTo(r * 0.15, r * 0.24);
        ctx.lineTo(-r * 0.22, r * 0.68);
        ctx.stroke();

        // Warm core glow hinting hidden number inside
        ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Outer amber fracture rim
        ctx.beginPath();
        ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    } else {
      // Numbered disc 1..7
      const pal = Engine.DISC_PALETTE[disc.val] || Engine.DISC_PALETTE[1];

      if (o.glow) {
        ctx.save();
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = pal.main;
        ctx.fill();
        ctx.restore();
      }

      // 3D extruded dark lip
      ctx.beginPath();
      ctx.arc(0, 2.3, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.dark;
      ctx.fill();

      // Glossy radial gradient sphere
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      grad.addColorStop(0, pal.light);
      grad.addColorStop(0.45, pal.main);
      grad.addColorStop(1, pal.dark);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle glossy crescent top highlight
      ctx.beginPath();
      ctx.arc(0, -r * 0.24, r * 0.62, Math.PI * 1.15, Math.PI * 1.85);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Crisp inner ring
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Bold vivid number
      ctx.fillStyle = pal.text;
      ctx.font = '900 ' + Math.round(r * 1.18) + 'px "PingFang SC", "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (pal.text === '#FFFFFF') {
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1.5;
        ctx.fillText(String(disc.val), 0, 1);
        ctx.restore();
      } else {
        ctx.fillText(String(disc.val), 0, 1);
      }
    }

    // Explosion / reveal white flash overlay
    if (o.flashWhite && o.flashWhite > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.92, o.flashWhite) + ')';
      ctx.fill();
    }

    ctx.restore();
  }

  function label(ctx, str, x, y, size, color, align, weight) {
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.font = (weight || 700) + ' ' + size + 'px "PingFang SC", "Microsoft YaHei", Arial, sans-serif';
    ctx.fillText(str, x, y);
  }

  function star(ctx, x, y, r, color) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const d = i % 2 ? r * 0.3 : r;
      ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
    }
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawBackground(ctx, time) {
    const grad = ctx.createRadialGradient(195, 190, 10, 195, 190, 570);
    grad.addColorStop(0, '#5938A9');
    grad.addColorStop(0.48, '#221C5D');
    grad.addColorStop(1, THEME.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(-240, -240, 870, 1324);
    for (let i = 1; i < 125; i++) {
      const x = ((137 * i + i * i) % 540) - 75;
      const y = (i * 193) % 844;
      const size = 1.5 + Math.sin(i + time * 2);
      if (i % 6 === 0) star(ctx, x, y, size * 2.7, '#C7C4FF');
      else {
        ctx.fillStyle = '#FFFFFF8C';
        ctx.fillRect(x, y, size, size);
      }
    }
  }

  function drawOrbit(ctx, t, front) {
    ctx.save();
    ctx.rotate(-0.26);
    ctx.scale(1, 0.31);
    ctx.beginPath();
    ctx.arc(0, 0, 131, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = front ? '#F5AD43' : '#E99B57';
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#FFF4A2';
    ctx.stroke();
    ctx.restore();
    const a = (t * 0.85) % (2 * Math.PI);
    if (a < Math.PI === front) {
      const x = 131 * Math.cos(a),
        y = 41 * Math.sin(a);
      star(ctx, x * 0.966 + y * 0.257, y * 0.966 - x * 0.257, 12, '#FFFFFF');
    }
  }

  function drawPlanet(ctx, y, t) {
    ctx.save();
    ctx.translate(195, y + 4 * Math.sin(t * 1.95));
    drawOrbit(ctx, t, false);
    ctx.save();
    ctx.rotate(0.12);
    drawDisc(ctx, 0, 0, 68, { state: 'num', val: 7 }, { glow: true });
    ctx.restore();
    drawOrbit(ctx, t, true);
    [
      [-104, -29, 26, 4],
      [101, -44, 23, 2],
      [83, 35, 32, 3],
      [-81, 48, 17, 1]
    ].forEach(([x, y, r, v], i) => {
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 2.4 + i * 2) * 5);
      ctx.rotate((i % 2 ? 1 : -1) * 0.22);
      drawDisc(ctx, 0, 0, r, { state: 'num', val: v }, { glow: true });
      ctx.restore();
    });
    [
      [-146, 15],
      [-60, -58],
      [58, -62],
      [143, 4],
      [-31, 66]
    ].forEach(([x, y], i) => {
      star(ctx, x, y, 8 + 3 * Math.cos(i * 3 + t * 3), i % 2 ? '#FFE58A' : '#FFFFFF');
    });
    ctx.restore();
  }

  function drawModeSymbol(ctx, x, y, i, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 3.2;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle = color;
    if (i === 0) {
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.moveTo(-16, -7);
        ctx.lineTo(0, 1);
        ctx.lineTo(16, -7);
        if (!j) {
          ctx.lineTo(0, -15);
          ctx.closePath();
          ctx.fill();
        }
        ctx.stroke();
        ctx.translate(0, 7);
      }
    } else if (i === 1) {
      ctx.beginPath();
      ctx.moveTo(6, -16);
      ctx.lineTo(-12, 3);
      ctx.lineTo(-1, 3);
      ctx.lineTo(-6, 16);
      ctx.lineTo(13, -4);
      ctx.lineTo(2, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      fillRoundRect(ctx, -14, -12, 28, 26, 5, null, color, 3);
      for (const dx of [-7, 7]) fillRoundRect(ctx, dx - 2, -17, 4, 10, 2, color);
      star(ctx, 0, 2, 9, color);
    }
    ctx.restore();
  }

  function renderHome(ctx, state, safeTop) {
    const t = state.time;
    const top = Math.max(28, safeTop + 4);
    const y = 374 + (top - 28) * 0.58;
    drawBackground(ctx, t);
    drawButton(ctx, state.hitAreas, {
      id: 'home_rules',
      x: 20,
      y: top,
      w: 116,
      h: 40,
      radius: 20,
      fill: '#312B67',
      stroke: '#928AE3',
      label: '▶  玩法演示',
      fontSize: 14
    });
    drawButton(ctx, state.hitAreas, {
      id: 'toggle_music',
      x: 189,
      y: top,
      w: 91,
      h: 40,
      radius: 20,
      fill: '#312B67',
      stroke: state.musicEnabled ? '#7AE7EC' : '#7067AB',
      color: state.musicEnabled ? '#A0FAF8' : THEME.inkSub,
      label: state.musicBlocked ? '♫ 点按播放' : state.musicEnabled ? '♫ 音乐开' : '♫ 音乐关',
      fontSize: 14
    });
    drawButton(ctx, state.hitAreas, {
      id: 'toggle_sound',
      x: 290,
      y: top,
      w: 80,
      h: 40,
      radius: 20,
      fill: '#312B67',
      stroke: '#7067AB',
      label: state.soundEnabled ? '音效开' : '音效关',
      fontSize: 14
    });
    drawPlanet(ctx, y - 205, t);
    ctx.save();
    ctx.translate(195, y - 88);
    ctx.rotate(-0.052);
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#180F47';
    ctx.font = '900 56px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('要爆啦', 0, 4);
    label(ctx, '要爆啦', 0, 5, 56, '#F78A52', null, 900);
    const gold = ctx.createLinearGradient(0, -22, 0, 23);
    gold.addColorStop(0, '#FFFFF1');
    gold.addColorStop(0.5, '#FFF5B2');
    gold.addColorStop(1, '#FFCE53');
    label(ctx, '要爆啦', 0, 0, 56, gold, null, 900);
    ctx.restore();
    label(ctx, '7 × 7  数字连锁消除', 195, y - 35, 13, '#C9C0FF');

    const s = state.stats;
    const today = s.dailyScores && s.dailyScores[state.todayKey];
    const cards = [
      ['normal', '经典模式', '每 25 步升行，逐渐加速', s.bestNormal, '#70F9F5', '#41BEF5', '#113461'],
      ['hardcore', '极速硬核', '每 5 步升一行灰石', s.bestHardcore, '#FFB28C', '#FF718B', '#551E46'],
      [
        'daily',
        '每日挑战',
        state.todayKey + '   ·   同一开局',
        today && today.score,
        '#DFBCFF',
        '#A48BFF',
        '#361A66'
      ]
    ];
    cards.forEach(([id, title, desc, best, a, b, ink], i) => {
      const cy = y + i * 95;
      const grad = ctx.createLinearGradient(22, cy, 368, cy + 65);
      grad.addColorStop(0, a);
      grad.addColorStop(1, b);
      fillRoundRect(ctx, 22, cy + 5, 346, 80, 21, ink);
      fillRoundRect(ctx, 22, cy, 346, 80, 21, grad, '#FFFFFF91', 1.6);
      fillRoundRect(ctx, 36, cy + 15, 50, 50, 16, 'rgba(255,255,255,.35)');
      drawModeSymbol(ctx, 61, cy + 40, i, ink);
      label(ctx, title, 100, cy + 27, 21, ink, 'left', 900);
      label(ctx, desc, 100, cy + 55, 12, ink, 'left', 600);
      label(ctx, (i === 2 ? '今日 ' : '最佳 ') + formatNumber(best), 312, cy + 28, 12, ink, 'right');
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.5;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(336, cy + 33);
      ctx.lineTo(343, cy + 40);
      ctx.lineTo(336, cy + 47);
      ctx.stroke();
      registerHit(state.hitAreas, 'start_' + id, 22, cy, 346, 80);
    });
    const statsY = y + 306;
    fillRoundRect(ctx, 22, statsY, 346, 77, 21, '#211D48', '#464275', 1);
    const values = [
      formatNumber(Math.max(s.bestNormal || 0, s.bestHardcore || 0)),
      '×' + (s.bestChain || 0),
      s.totalFullClears || 0
    ];
    ['历史最高分', '巅峰连击', '全清次数'].forEach((title, i) => {
      label(ctx, values[i], 80 + 115 * i, statsY + 25, 21, ['#FFE083', '#70F9F5', '#FFAACB'][i]);
      label(ctx, title, 80 + 115 * i, statsY + 53, 12, THEME.inkSub);
      if (i) ctx.fillRect(22 + 115 * i, statsY + 28, 1, 21);
    });
  }

  function renderTurnBar(ctx, layout, eng, time) {
    const x = layout.boardX;
    const y = layout.turnBarY;
    const w = layout.boardSize;
    const h = 26;
    const danger = eng.dropsLeft <= 3;

    fillRoundRect(
      ctx,
      x,
      y,
      w,
      h,
      13,
      danger ? 'rgba(127, 29, 29, 0.42)' : 'rgba(20, 31, 54, 0.9)',
      danger ? 'rgba(244, 63, 94, 0.55)' : THEME.border,
      1.2
    );

    // Left: Level badge
    ctx.fillStyle = eng.mode === 'hardcore' ? '#FB923C' : '#38BDF8';
    ctx.font = '800 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Lv.' + eng.level, x + 12, y + h * 0.5 + 0.5);

    // Right: remaining drops
    ctx.fillStyle = danger ? '#FDA4AF' : THEME.inkSub;
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(eng.dropsLeft <= 1 ? '⚡即将升行' : '剩 ' + eng.dropsLeft + ' 步', x + w - 12, y + h * 0.5 + 0.5);

    // Center: glowing turn-indicator dots
    const maxDots = Math.max(1, eng.dropsMax);
    const areaLeft = x + 56;
    const areaRight = x + w - 74;
    const span = areaRight - areaLeft;
    const step = maxDots > 1 ? span / (maxDots - 1) : 0;
    const dotR = maxDots <= 5 ? 5.6 : maxDots <= 15 ? 4.3 : 3.4;
    const pulse = 0.5 + 0.5 * Math.sin(time * 9);

    for (let i = 0; i < maxDots; i++) {
      const dx = maxDots === 1 ? (areaLeft + areaRight) * 0.5 : areaLeft + i * step;
      const dy = y + h * 0.5;
      const isLit = i < eng.dropsLeft;

      ctx.beginPath();
      ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      if (isLit) {
        let col = '#38BDF8';
        if (eng.dropsLeft <= 2) col = '#F43F5E';
        else if (eng.dropsLeft <= 5) col = '#FACC15';
        ctx.save();
        if (danger) {
          ctx.shadowColor = col;
          ctx.shadowBlur = 5 + pulse * 6;
        }
        ctx.fillStyle = col;
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.fill();
      }
    }
  }

  function renderPlayHud(ctx, layout, state, eng) {
    const hitAreas = state.hitAreas;
    const y = layout.hudY;

    // Left compact icon buttons: Home, Rules, Effects, Music
    drawButton(ctx, hitAreas, {
      id: 'btn_home',
      x: 18,
      y: y + 8,
      w: 34,
      h: 34,
      radius: 10,
      fill: '#373164',
      stroke: THEME.border,
      label: '返回',
      fontSize: 12
    });
    drawButton(ctx, hitAreas, {
      id: 'btn_rules',
      x: 58,
      y: y + 8,
      w: 34,
      h: 34,
      radius: 10,
      fill: '#373164',
      stroke: 'rgba(56, 189, 248, 0.45)',
      label: '?',
      bold: true,
      fontSize: 15,
      color: '#7DD3FC'
    });
    drawButton(ctx, hitAreas, {
      id: 'toggle_sound',
      x: 98,
      y: y + 8,
      w: 34,
      h: 34,
      radius: 10,
      fill: '#373164',
      stroke: THEME.border,
      label: state.soundEnabled ? '🔊' : '🔇',
      fontSize: 14
    });
    drawButton(ctx, hitAreas, {
      id: 'toggle_music',
      x: 138,
      y: y + 8,
      w: 34,
      h: 34,
      radius: 10,
      fill: '#373164',
      stroke: state.musicEnabled ? '#7AE7EC' : THEME.border,
      color: state.musicEnabled ? '#A0FAF8' : THEME.inkSub,
      label: state.musicBlocked ? '▶' : '♫',
      fontSize: 18
    });
    if (!state.musicEnabled) {
      ctx.strokeStyle = '#FF889E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(146, y + 16);
      ctx.lineTo(164, y + 34);
      ctx.stroke();
    }

    // Center Score display
    const scoreVal = Math.round(state.play.displayScore);
    ctx.fillStyle = THEME.ink;
    ctx.font = '900 26px "PingFang SC", "Helvetica Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatNumber(scoreVal), 233, y + 18, 110);

    const bestForMode =
      eng.mode === 'hardcore'
        ? Math.max(eng.score, state.stats.bestHardcore || 0)
        : eng.mode === 'daily'
        ? Math.max(eng.score, (state.stats.dailyScores && state.stats.dailyScores[eng.dateKey] ? state.stats.dailyScores[eng.dateKey].score : 0))
        : Math.max(eng.score, state.stats.bestNormal || 0);

    ctx.fillStyle = THEME.inkSub;
    ctx.font = '600 12px "PingFang SC", sans-serif';
    const modeLabel = eng.mode === 'hardcore' ? '硬核' : eng.mode === 'daily' ? '每日' : '经典';
    ctx.fillText(modeLabel + ' · 最高 ' + formatNumber(bestForMode), 233, y + 40, 110);

    // Right: NEXT disc capsule
    fillRoundRect(ctx, 294, y + 4, 78, 42, 13, 'rgba(20, 31, 54, 0.92)', THEME.border, 1.2);
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '700 10px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NEXT', 303, y + 25);
    if (eng.nextDisc) {
      drawDisc(ctx, 352, y + 25, 14, eng.nextDisc);
    }
  }

  function renderMatchHighlights(ctx, layout, matched, progress) {
    const alpha = Math.sin(Math.min(1, progress) * Math.PI) * 0.42;
    if (alpha <= 0.01) return;
    const cs = layout.cellSize;
    const drawn = {};

    ctx.save();
    for (let i = 0; i < matched.length; i++) {
      const m = matched[i];
      const pal = Engine.DISC_PALETTE[m.val] || Engine.DISC_PALETTE[4];
      if (m.matchedH && m.hSeg) {
        const key = 'H:' + m.r + ':' + m.hSeg[0] + ':' + m.hSeg[1];
        if (!drawn[key]) {
          drawn[key] = true;
          const x = layout.gridX + m.hSeg[0] * cs + 3;
          const y = layout.gridY + m.r * cs + 5;
          const w = (m.hSeg[1] - m.hSeg[0] + 1) * cs - 6;
          const h = cs - 10;
          ctx.globalAlpha = alpha;
          fillRoundRect(ctx, x, y, w, h, 18, pal.main, '#FFFFFF', 1.5);
        }
      }
      if (m.matchedV && m.vSeg) {
        const key = 'V:' + m.c + ':' + m.vSeg[0] + ':' + m.vSeg[1];
        if (!drawn[key]) {
          drawn[key] = true;
          const x = layout.gridX + m.c * cs + 5;
          const y = layout.gridY + m.vSeg[0] * cs + 3;
          const w = cs - 10;
          const h = (m.vSeg[1] - m.vSeg[0] + 1) * cs - 6;
          ctx.globalAlpha = alpha;
          fillRoundRect(ctx, x, y, w, h, 18, pal.main, '#FFFFFF', 1.5);
        }
      }
    }
    ctx.restore();
  }

  function renderBoard(ctx, layout, state) {
    const p = state.play;
    const eng = p.engine;
    const t = state.time;
    const anim = p.activeAnim;
    const cs = layout.cellSize;
    const discR = cs * 0.42; // 20.16px

    // Screen micro-shake offset
    let sx = 0;
    let sy = 0;
    if (p.shakeTimer > 0) {
      const mag = p.shakeMag * (p.shakeTimer / Math.max(0.01, p.shakeDur));
      sx = (Math.random() * 2 - 1) * mag;
      sy = (Math.random() * 2 - 1) * mag;
    }

    ctx.save();
    ctx.translate(sx, sy);

    // Outer glass board container
    fillRoundRect(
      ctx,
      layout.boardX,
      layout.boardY,
      layout.boardSize,
      layout.boardSize,
      20,
      THEME.boardBg,
      p.bombMode ? 'rgba(250, 204, 21, 0.72)' : 'rgba(56, 189, 248, 0.28)',
      p.bombMode ? 2.2 : 1.6
    );

    // Column hover beam inside board (when idle & not bombMode)
    const showAim = !anim && !eng.gameOver && !p.bombMode && state.modal === null;
    const hoverCol = p.hoverCol;
    const preview = Engine.getColumnPreview(eng, hoverCol);

    if (showAim) {
      const colX = layout.gridX + hoverCol * cs;
      const laneGrad = ctx.createLinearGradient(0, layout.boardY, 0, layout.boardY + layout.boardSize);
      if (preview.valid) {
        const pal = Engine.DISC_PALETTE[eng.currentDisc.val] || Engine.DISC_PALETTE[4];
        laneGrad.addColorStop(0, pal.glow.replace('0.58', '0.16'));
        laneGrad.addColorStop(1, 'rgba(56, 189, 248, 0.03)');
      } else {
        laneGrad.addColorStop(0, 'rgba(244, 63, 94, 0.22)');
        laneGrad.addColorStop(1, 'rgba(244, 63, 94, 0.04)');
      }
      fillRoundRect(ctx, colX + 2, layout.gridY, cs - 4, cs * 7, 10, laneGrad);
    }

    // 7x7 recessed cell wells
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const cx = layout.gridX + c * cs + 3;
        const cy = layout.gridY + r * cs + 3;
        const aimed = showAim && c === hoverCol && preview.valid && r < preview.landingRow;
        fillRoundRect(ctx, cx, cy, cs - 6, cs - 6, 14, aimed ? '#423A75' : THEME.cellBg);
        if (aimed) {
          const phase = (t * 2 - r / 7 + 1) % 1;
          star(ctx, cx + 21, cy + 21, 2 + 4 * phase, '#A3EAFB');
        }
      }
    }

    // Danger top row subtle tint when any disc reaches row 0 or 1
    let topDanger = false;
    for (let c = 0; c < 7; c++) {
      if (eng.grid[0][c]) topDanger = true;
    }
    if (topDanger && !eng.gameOver) {
      const warnPulse = 0.08 + 0.08 * Math.sin(t * 7);
      fillRoundRect(ctx, layout.gridX, layout.gridY, cs * 7, cs, 10, 'rgba(244, 63, 94, ' + warnPulse + ')');
    }

    // Ghost landing preview
    if (showAim && preview.valid) {
      const lc = cellCenter(layout, preview.landingRow, hoverCol);
      drawDisc(ctx, lc.x, lc.y, discR, eng.currentDisc, { isGhost: true, alpha: 0.95 });
    }

    // Clip inner grid when animating rise/overflow
    ctx.save();
    roundRectPath(ctx, layout.boardX + 4, layout.boardY + 4, layout.boardSize - 8, layout.boardSize - 8, 16);
    ctx.clip();

    // Render grid discs according to active animation phase
    if (!anim) {
      // Static live board + subtle squash-bounce timers
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = eng.grid[r][c];
          if (!d) continue;
          const pt = cellCenter(layout, r, c);
          const b = p.bounces[d.id];
          let bsx = 1;
          let bsy = 1;
          if (b && b > 0) {
            const k = b / 0.18;
            bsx = 1 + Math.sin(k * Math.PI) * 0.22;
            bsy = 1 - Math.sin(k * Math.PI) * 0.18;
          }
          drawDisc(ctx, pt.x, pt.y, discR, d, {
            scaleX: bsx,
            scaleY: bsy,
            bombHighlight: p.bombMode,
            time: t
          });
        }
      }
    } else if (anim.type === 'drop') {
      const prog = Math.min(1, anim.elapsed / anim.duration);
      const ease = prog * prog; // gravity acceleration
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = anim.boardBefore[r][c];
          if (!d) continue;
          const pt = cellCenter(layout, r, c);
          drawDisc(ctx, pt.x, pt.y, discR, d);
        }
      }
      const targetPt = cellCenter(layout, anim.toRow, anim.col);
      const startY = layout.railCenterY;
      const curY = startY + (targetPt.y - startY) * ease;
      const stretchY = 1 + (1 - prog) * 0.12;
      const stretchX = 1 - (1 - prog) * 0.08;
      drawTrail(ctx, targetPt.x, curY, anim.disc, 28 + prog * 74);
      drawDisc(ctx, targetPt.x, curY, discR, anim.disc, {
        scaleX: stretchX,
        scaleY: stretchY,
        glow: true
      });
    } else if (anim.type === 'explode') {
      const prog = Math.min(1, anim.elapsed / anim.duration);
      renderMatchHighlights(ctx, layout, anim.exploded, prog);

      const expMap = {};
      for (let i = 0; i < anim.exploded.length; i++) {
        expMap[anim.exploded[i].r + ',' + anim.exploded[i].c] = anim.exploded[i];
      }
      const crackMap = {};
      for (let i = 0; i < anim.cracked.length; i++) {
        crackMap[anim.cracked[i].r + ',' + anim.cracked[i].c] = anim.cracked[i];
      }

      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = anim.boardBefore[r][c];
          if (!d) continue;
          const key = r + ',' + c;
          const pt = cellCenter(layout, r, c);
          if (expMap[key]) {
            const sc = prog < 0.55 ? 1 + prog * 0.45 : Math.max(0.05, 1.25 - (prog - 0.55) * 2.6);
            const alpha = prog < 0.65 ? 1 : Math.max(0, 1 - (prog - 0.65) / 0.35);
            drawDisc(ctx, pt.x, pt.y, discR, d, {
              scaleX: sc,
              scaleY: sc,
              alpha: alpha,
              flashWhite: prog < 0.7 ? prog * 1.15 : 0.9,
              glow: true
            });
          } else if (crackMap[key]) {
            const cr = crackMap[key];
            const shake = (1 - prog) * Math.sin(prog * 44) * 3.5;
            if (prog < 0.55) {
              drawDisc(ctx, pt.x, pt.y, discR, d, { ox: shake, flashWhite: prog * 0.55 });
            } else {
              const showDisc =
                cr.to === 'num'
                  ? { id: d.id, state: 'num', val: cr.val }
                  : { id: d.id, state: 'stone1', val: 0 };
              const pop = 1 + Math.sin(((prog - 0.55) / 0.45) * Math.PI) * 0.24;
              drawDisc(ctx, pt.x, pt.y, discR, showDisc, {
                scaleX: pop,
                scaleY: pop,
                flashWhite: Math.max(0, (1 - prog) * 0.8),
                glow: cr.to === 'num'
              });
            }
          } else {
            drawDisc(ctx, pt.x, pt.y, discR, d);
          }
        }
      }
    } else if (anim.type === 'gravity') {
      const prog = Math.min(1, anim.elapsed / anim.duration);
      const ease = prog * prog;
      const fallingIds = {};
      for (let i = 0; i < anim.falls.length; i++) fallingIds[anim.falls[i].id] = true;

      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = anim.boardAfterGravity[r][c];
          if (!d || fallingIds[d.id]) continue;
          const pt = cellCenter(layout, r, c);
          drawDisc(ctx, pt.x, pt.y, discR, d);
        }
      }
      for (let i = 0; i < anim.falls.length; i++) {
        const f = anim.falls[i];
        const fromPt = cellCenter(layout, f.fromRow, f.col);
        const toPt = cellCenter(layout, f.toRow, f.col);
        const curY = fromPt.y + (toPt.y - fromPt.y) * ease;
        drawDisc(ctx, toPt.x, curY, discR, { id: f.id, state: f.state, val: f.val });
      }
    } else if (anim.type === 'rise') {
      const prog = Math.min(1, anim.elapsed / anim.duration);
      const ease = 1 - Math.pow(1 - prog, 3);
      const dy = -ease * cs;

      // Existing discs rising up 1 row
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = anim.boardBeforeRise[r][c];
          if (!d) continue;
          const pt = cellCenter(layout, r, c);
          drawDisc(ctx, pt.x, pt.y + dy, discR, d);
        }
      }
      // Fresh stone2 row rising from row 7 into row 6
      for (let c = 0; c < 7; c++) {
        const st = anim.newRow[c];
        if (!st) continue;
        const pt = cellCenter(layout, 7, c);
        drawDisc(ctx, pt.x, pt.y + dy, discR, st);
      }
    } else if (anim.type === 'overflow') {
      const prog = Math.min(1, anim.elapsed / anim.duration);
      const lift = -Math.sin(Math.min(1, prog) * Math.PI) * 16;
      const overMap = {};
      for (let i = 0; i < anim.overflowCols.length; i++) overMap[anim.overflowCols[i]] = true;

      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = anim.boardBeforeRise[r][c];
          if (!d) continue;
          const pt = cellCenter(layout, r, c);
          const isOver = r === 0 && overMap[c];
          drawDisc(ctx, pt.x, pt.y + lift, discR, d, {
            dangerRing: isOver,
            flashWhite: isOver ? 0.35 * Math.abs(Math.sin(prog * 18)) : 0
          });
        }
      }
    } else if (anim.type === 'bomb' || anim.type === 'revive_blast') {
      const prog = Math.min(1, anim.elapsed / anim.duration);
      const targetMap = {};
      for (let i = 0; i < anim.targets.length; i++) {
        targetMap[anim.targets[i].r + ',' + anim.targets[i].c] = true;
      }
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const d = anim.boardBefore[r][c];
          if (!d) continue;
          const pt = cellCenter(layout, r, c);
          if (targetMap[r + ',' + c]) {
            const sc = 1 + prog * 0.5;
            drawDisc(ctx, pt.x, pt.y, discR, d, {
              scaleX: sc,
              scaleY: sc,
              alpha: Math.max(0, 1 - prog * 1.4),
              flashWhite: Math.min(1, prog * 1.5)
            });
          } else {
            drawDisc(ctx, pt.x, pt.y, discR, d);
          }
        }
      }
    }

    // Subtle rising preview stones peeking at bottom edge when dropsLeft <= 2
    if (!anim && !eng.gameOver && eng.dropsLeft <= 2) {
      const peek = eng.dropsLeft === 1 ? 8 + Math.sin(t * 9) * 2.5 : 4;
      for (let c = 0; c < 7; c++) {
        const pt = cellCenter(layout, 7, c);
        drawDisc(ctx, pt.x, pt.y - peek + 11, discR * 0.9, { state: 'stone2', val: 0 }, { alpha: 0.52 });
      }
    }

    ctx.restore(); // end inner clip

    // Hovering current disc above the board (outside clip)
    if (showAim && eng.currentDisc) {
      const hoverX = p.smoothHoverX;
      const hoverY = layout.railCenterY + Math.sin(t * 5.2) * 2.5;
      drawDisc(ctx, hoverX, hoverY, discR * 1.03, eng.currentDisc, { glow: true });

      // Downward aiming chevron + subtle column height badge
      if (preview.valid) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.beginPath();
        ctx.moveTo(hoverX - 5, layout.boardY - 8);
        ctx.lineTo(hoverX + 5, layout.boardY - 8);
        ctx.lineTo(hoverX, layout.boardY - 2);
        ctx.closePath();
        ctx.fill();

        // Compact subtle vertical run-height badge on right or left side of hovering disc
        const badgeX = hoverCol >= 5 ? hoverX - 42 : hoverX + 42;
        fillRoundRect(ctx, badgeX - 18, hoverY - 10, 36, 20, 10, 'rgba(15, 23, 42, 0.85)', 'rgba(148, 163, 184, 0.35)', 1);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '700 10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('竖 ' + preview.projectedVRun, badgeX, hoverY + 0.5);
      } else {
        ctx.fillStyle = '#FB7185';
        ctx.font = '800 11px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✕ 已满', hoverX, layout.boardY - 8);
      }
    }

    // Shockwave rings
    for (let i = 0; i < p.rings.length; i++) {
      const rg = p.rings[i];
      const prog = 1 - rg.life / rg.maxLife;
      const rad = rg.r0 + (rg.r1 - rg.r0) * prog;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - prog) * 0.85);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = Math.max(1.2, (1 - prog) * 4.5);
      ctx.stroke();
      for (let j = 0; j < 6; j++) {
        const a = j * Math.PI / 3 + prog;
        star(ctx, rg.x + rad * Math.cos(a), rg.y + rad * Math.sin(a), 7 * (1-prog), '#FFFACF');
      }
      ctx.restore();
    }

    // Particles
    for (let i = 0; i < p.particles.length; i++) {
      const pt = p.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'rect') {
        ctx.fillRect(-pt.size * 0.6, -pt.size * 0.35, pt.size * 1.2, pt.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating score / chain popups
    for (let i = 0; i < p.floatTexts.length; i++) {
      const ft = p.floatTexts[i];
      const prog = 1 - ft.life / ft.maxLife;
      const alpha = prog < 0.7 ? 1 : Math.max(0, (1 - prog) / 0.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + (ft.size || 18) + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 13, 27, 0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color || '#FACC15';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Giant chain banner overlay when chain >= 2
    if (p.bannerTimer > 0 && p.bannerText) {
      const bp = p.bannerTimer / p.bannerDur;
      const alpha = bp > 0.2 ? 1 : bp / 0.2;
      const sc = bp > 0.82 ? 1 + (bp - 0.82) * 1.4 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(195, layout.boardY + layout.boardSize * 0.44);
      ctx.scale(sc, sc);
      ctx.font = '900 30px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = p.bannerColor || '#FACC15';
      ctx.shadowBlur = 22;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(8, 13, 27, 0.9)';
      ctx.strokeText(p.bannerText, 0, 0);
      ctx.fillStyle = p.bannerColor || '#FEF08A';
      ctx.fillText(p.bannerText, 0, 0);
      ctx.restore();
    }

    ctx.restore(); // end shake
  }

  function renderPlayFooter(ctx, layout, state) {
    const hitAreas = state.hitAreas;
    const p = state.play;
    const eng = p.engine;

    // Status strip
    const sy = layout.statusY;
    fillRoundRect(
      ctx,
      18,
      sy,
      354,
      26,
      13,
      p.bombMode ? 'rgba(202, 138, 4, 0.25)' : 'rgba(20, 31, 54, 0.75)',
      p.bombMode ? 'rgba(250, 204, 21, 0.65)' : 'rgba(148, 163, 184, 0.16)',
      1.2
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11.5px "PingFang SC", sans-serif';
    if (p.bombMode) {
      ctx.fillStyle = '#FEF08A';
      ctx.fillText('💣 点击棋盘任意一颗球即可炸毁（再点按钮取消）', 195, sy + 13.5);
    } else if (p.lastTurnChain >= 2) {
      ctx.fillStyle = '#7DD3FC';
      ctx.fillText(
        '🔥 上轮连锁 ×' + p.lastTurnChain + ' · 本局最高 ×' + eng.maxChain + ' · 已消 ' + eng.totalCleared + ' 球',
        195,
        sy + 13.5
      );
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.fillText(
        '本局最高连锁 ×' + eng.maxChain + ' · 已落 ' + eng.moves + ' 球 · 全清 ' + eng.fullClears + ' 次',
        195,
        sy + 13.5
      );
    }

    // Bottom Tactical Toolbar (4 clean buttons across 354px)
    const ty = layout.toolbarY;
    const btnW = 82;
    const gap = 8.6;
    const x0 = 18;

    drawButton(ctx, hitAreas, {
      id: 'tool_bomb',
      x: x0,
      y: ty,
      w: btnW,
      h: 62,
      radius: 15,
      fill: p.bombMode ? 'rgba(234, 179, 8, 0.28)' : '#2C2856',
      stroke: p.bombMode ? '#FACC15' : 'rgba(249, 115, 22, 0.45)',
      lineWidth: p.bombMode ? 2 : 1.3,
      bold: true,
      fontSize: 13.5,
      label: '💣 炸球',
      sublabel: p.bombMode ? '选择目标' : p.freeBombs > 0 ? '免费 ×' + p.freeBombs : '视频解锁',
      subcolor: p.bombMode ? '#FEF08A' : p.freeBombs > 0 ? '#FDBA74' : '#BBB9E1',
      subSize: 10
    });

    const canUndo = p.undoStack.length > 0;
    drawButton(ctx, hitAreas, {
      id: 'tool_undo',
      x: x0 + (btnW + gap),
      y: ty,
      w: btnW,
      h: 62,
      radius: 15,
      fill: '#2C2856',
      stroke: canUndo ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.18)',
      lineWidth: 1.3,
      bold: true,
      fontSize: 13.5,
      color: canUndo ? THEME.ink : 'rgba(148, 163, 184, 0.48)',
      label: '↩ 悔棋',
      sublabel: !canUndo ? '暂无上步' : p.freeUndos > 0 ? '免费 ×' + p.freeUndos : '视频解锁',
      subcolor: !canUndo ? 'rgba(148, 163, 184, 0.4)' : p.freeUndos > 0 ? '#7DD3FC' : '#BBB9E1',
      subSize: 10
    });

    drawButton(ctx, hitAreas, {
      id: 'tool_share',
      x: x0 + (btnW + gap) * 2,
      y: ty,
      w: btnW,
      h: 62,
      radius: 15,
      fill: '#2C2856',
      stroke: 'rgba(16, 185, 129, 0.45)',
      lineWidth: 1.3,
      bold: true,
      fontSize: 13.5,
      label: '📤 晒分',
      sublabel: '分享战绩',
      subcolor: '#6EE7B7',
      subSize: 10
    });

    drawButton(ctx, hitAreas, {
      id: 'tool_restart',
      x: x0 + (btnW + gap) * 3,
      y: ty,
      w: btnW,
      h: 62,
      radius: 15,
      fill: '#2C2856',
      stroke: THEME.border,
      lineWidth: 1.3,
      bold: true,
      fontSize: 13.5,
      label: '🔄 重开',
      sublabel: eng.mode === 'daily' ? '重刷今日' : '新开一局',
      subcolor: THEME.inkSub,
      subSize: 10
    });

    // Subtle control hint below toolbar if space permits
    if (ty + 84 < 832) {
      ctx.fillStyle = '#C4BDE7';
      ctx.font = '600 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('要爆啦  ·  左右滑动选列，松手落子', 195, ty + 82);
    }
  }

  function drawTrail(ctx, x, y, disc, length) {
    const color = Engine.DISC_PALETTE[disc.val].light;
    const trail = ctx.createLinearGradient(x, y - length, x, y);
    trail.addColorStop(0, 'rgba(255,255,255,0)');
    trail.addColorStop(1, color);
    fillRoundRect(ctx, x - 14, y - length, 28, length, 14, trail);
    star(ctx, x - 13, y - length * 0.62, 5, color);
    star(ctx, x + 13, y - length * 0.87, 4, '#FFFFFF');
  }

  // A column of stone, 3 and 2 produces three successive matches.
  function renderRulesModal(ctx, state) {
    const t = state.demoTime % 9;
    const step = t < 2.7 ? 0 : t < 4.7 ? 1 : t < 6.7 ? 2 : 3;
    const titles = ['松手，把 2 落在 3 上方', '3 消除，灰石裂开', '2 再消除，灰石变成 1', '三连消，全清棋盘！'];
    const tips = [
      '连成一列共 3 颗，灰石也算一颗',
      '上方的 2 落下，刚好剩 2 颗',
      '最后只剩 1 颗，数字 1 也能消除',
      '全清额外奖励 70,000 分'
    ];
    ctx.fillStyle = 'rgba(9,5,33,.83)';
    ctx.fillRect(-240, -240, 870, 1324);
    fillRoundRect(ctx, 18, 108, 354, 614, 27, '#211E4B', '#9384EE', 2);
    label(ctx, '要爆啦 · 连锁演示', 195, 150, 25, '#FFFFFF', null, 900);
    label(ctx, '数字等于横向或纵向连续球数时消除', 195, 186, 14, THEME.inkSub);
    fillRoundRect(ctx, 52, 213, 286, 246, 18, THEME.boardBg);
    for (let i = 0; i < 20; i++) {
      const x = 87 + (i % 5) * 54;
      const y = 247 + Math.floor(i / 5) * 59;
      fillRoundRect(ctx, x - 24, y - 25, 48, 50, 14, i % 5 === 2 ? '#443B79' : THEME.cellBg);
    }
    if (step < 3) {
      drawDisc(ctx, 195, 424, 23, { state: ['stone2', 'stone1', 'num'][step], val: 1 }, { glow: true });
      if (step === 0) drawDisc(ctx, 195, 365, 23, { state: 'num', val: 3 });
      if (step < 2) {
        const p = Math.min(1, Math.max(0, (step ? t - 2.85 : t - 0.65) * 1.55));
        const y = (step ? 306 : 247) + 59 * p * p;
        const x = 195 - 54 * Math.max(0, 1 - t * 1.8);
        const disc = { state: 'num', val: 2 };
        if (p > 0 && p < 1) drawTrail(ctx, x, y, disc, 45);
        drawDisc(ctx, x, y, 23, disc, { glow: true });
      }
    } else {
      label(ctx, '×3', 195, 314, 58, '#FFF1A3', null, 900);
      label(ctx, '+70,000', 195, 375, 26, '#6CF9E1');
    }
    const burst = (t - (0.7 + step * 2)) / 0.68;
    if (step && burst < 1) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const r = 28 + burst * 66;
        star(
          ctx,
          195 + Math.cos(a) * r,
          (step === 3 ? 424 : 365) + Math.sin(a) * r,
          9 * (1 - burst),
          i % 2 ? '#FFED83' : '#FFFFFF'
        );
      }
    }
    label(ctx, titles[step], 195, 494, 19, '#7AF0FC');
    label(ctx, tips[step], 195, 526, 14, '#FFFFFF');
    label(ctx, '步数用完会升一行灰石，溢出棋盘即结束', 195, 562, 13, THEME.inkSub);
    fillRoundRect(ctx, 44, 602, 302, 5, 3, '#484374');
    fillRoundRect(ctx, 44, 602, (302 * t) / 9, 5, 3, '#7AF0FC');
    drawButton(ctx, state.hitAreas, {
      id: 'pause_rules',
      x: 42,
      y: 637,
      w: 68,
      h: 55,
      radius: 16,
      fill: '#3C346F',
      label: state.demoPaused ? '继续' : '暂停'
    });
    drawButton(ctx, state.hitAreas, {
      id: 'replay_rules',
      x: 119,
      y: 637,
      w: 68,
      h: 55,
      radius: 16,
      fill: '#3C346F',
      label: '重播'
    });
    drawButton(ctx, state.hitAreas, {
      id: 'modal_close_rules',
      x: 196,
      y: 637,
      w: 152,
      h: 55,
      radius: 16,
      fill: '#74EFE2',
      color: '#211C53',
      label: state.screen === 'home' ? '返回首页' : '继续落子',
      fontSize: 17,
      bold: true
    });
  }

  function renderGameOverModal(ctx, state, safeTop) {
    const hitAreas = state.hitAreas;
    const p = state.play;
    const eng = p.engine;

    ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
    ctx.fillRect(-240, -240, 870, 1324);

    const canRevive = eng.revivesUsed < 1;
    const cardW = 342;
    const cardH = canRevive ? 454 : 374;
    const cardX = 24;
    const cardY = Math.max(Math.round((safeTop || 12) + 28), Math.round((844 - cardH) * 0.5));

    fillRoundRect(ctx, cardX, cardY, cardW, cardH, 24, '#0F182C', 'rgba(244, 63, 94, 0.5)', 1.8);

    // Title
    ctx.fillStyle = '#FDA4AF';
    ctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(eng.gameOverReason === 'board_full' ? '棋盘已满！' : '升行顶出棋盘！', 195, cardY + 38);

    const modeTag =
      eng.mode === 'hardcore'
        ? '🔥 极速硬核模式'
        : eng.mode === 'daily'
        ? '📅 每日挑战 · ' + eng.dateKey
        : '🎯 经典模式';
    ctx.fillStyle = THEME.inkSub;
    ctx.font = '700 11.5px "PingFang SC", sans-serif';
    ctx.fillText('要爆啦 · ' + modeTag, 195, cardY + 64);

    // Score hero box
    fillRoundRect(ctx, cardX + 20, cardY + 84, cardW - 40, 128, 18, '#2C2856', THEME.border, 1.2);
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 36px "PingFang SC", "Helvetica Neue", sans-serif';
    ctx.fillText(formatNumber(eng.score), 195, cardY + 126);

    if (p.isNewRecord) {
      fillRoundRect(ctx, 142, cardY + 152, 106, 22, 11, 'rgba(250, 204, 21, 0.2)', 'rgba(250, 204, 21, 0.7)', 1);
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 11px "PingFang SC", sans-serif';
      ctx.fillText('🏆 打破个人纪录!', 195, cardY + 163.5);
    } else {
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.fillText('本局总得分', 195, cardY + 162);
    }

    // 3 Stat mini pills
    const pills = [
      { l: '最高连击', v: '×' + eng.maxChain, c: '#38BDF8' },
      { l: '达到等级', v: 'Lv.' + eng.level, c: '#A78BFA' },
      { l: '累计消球', v: String(eng.totalCleared), c: '#34D399' }
    ];
    for (let i = 0; i < 3; i++) {
      const px = cardX + 28 + i * 98;
      ctx.fillStyle = pills[i].c;
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.fillText(pills[i].v, px + 44, cardY + 190);
      ctx.fillStyle = THEME.inkSub;
      ctx.font = '600 10px "PingFang SC", sans-serif';
      ctx.fillText(pills[i].l, px + 44, cardY + 204);
    }

    let nextY = cardY + 230;

    // Rewarded Ad Revive button (1 per game)
    if (canRevive) {
      const revGrad = ctx.createLinearGradient(cardX + 20, nextY, cardX + cardW - 20, nextY + 64);
      revGrad.addColorStop(0, '#EA580C');
      revGrad.addColorStop(1, '#EAB308');
      drawButton(ctx, hitAreas, {
        id: 'modal_revive',
        x: cardX + 20,
        y: nextY,
        w: cardW - 40,
        h: 64,
        radius: 16,
        fill: revGrad,
        stroke: '#FEF08A',
        lineWidth: 1.6,
        glow: 'rgba(234, 179, 8, 0.45)',
        bold: true,
        fontSize: 15.5,
        label: '💣 轰掉顶部 2 行继续冲高分',
        sublabel: '看激励视频立即复活 · 保留当前分数与等级',
        subcolor: '#FEF9C3',
        subSize: 10.5
      });
      nextY += 80;
    }

    // Share & Restart side-by-side
    const halfW = (cardW - 52) * 0.5;
    drawButton(ctx, hitAreas, {
      id: 'modal_share',
      x: cardX + 20,
      y: nextY,
      w: halfW,
      h: 48,
      radius: 14,
      fill: 'rgba(16, 185, 129, 0.24)',
      stroke: 'rgba(52, 211, 153, 0.7)',
      bold: true,
      fontSize: 14,
      color: '#A7F3D0',
      label: '📤 分享战绩卡'
    });

    drawButton(ctx, hitAreas, {
      id: 'modal_restart',
      x: cardX + 32 + halfW,
      y: nextY,
      w: halfW,
      h: 48,
      radius: 14,
      fill: 'rgba(14, 165, 233, 0.28)',
      stroke: 'rgba(56, 189, 248, 0.7)',
      bold: true,
      fontSize: 14,
      color: '#E0F2FE',
      label: '🔄 再来一局'
    });

    // Return home subtle button
    drawButton(ctx, hitAreas, {
      id: 'modal_home',
      x: cardX + 76,
      y: nextY + 62,
      w: cardW - 152,
      h: 36,
      radius: 12,
      fill: 'rgba(30, 44, 73, 0.7)',
      stroke: THEME.border,
      fontSize: 13,
      color: THEME.inkSub,
      label: '返回主页'
    });
  }

  function renderToast(ctx, state, safeTop) {
    if (!state.toastMsg || state.toastTimer <= 0) return;
    const alpha = Math.min(1, state.toastTimer / 0.35);
    ctx.save();
    ctx.globalAlpha = alpha;
    // Keep the music and effects controls visible while confirming changes.
    const ty = state.screen === 'play' && state.play
      ? state.play.layout.toolbarY + 100
      : Math.max(28, safeTop + 4) + 48;
    fillRoundRect(ctx, 32, ty, 326, 36, 18, 'rgba(15, 23, 42, 0.94)', 'rgba(56, 189, 248, 0.55)', 1.3);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.toastMsg, 195, ty + 18.5);
    ctx.restore();
  }

  function render(ctx, state, safeTop) {
    state.hitAreas = [];

    if (state.screen === 'home') {
      renderHome(ctx, state, safeTop);
    } else if (state.screen === 'play' && state.play) {
      const layout = computeLayout(safeTop);
      state.play.layout = layout;
      drawBackground(ctx, state.time);
      renderPlayHud(ctx, layout, state, state.play.engine);
      renderTurnBar(ctx, layout, state.play.engine, state.time);
      renderBoard(ctx, layout, state);
      renderPlayFooter(ctx, layout, state);
    }

    if (state.modal) state.hitAreas.length = 0;
    if (state.modal === 'rules') {
      renderRulesModal(ctx, state, safeTop);
    } else if (state.modal === 'gameover') {
      renderGameOverModal(ctx, state, safeTop);
    }

    renderToast(ctx, state, safeTop);
  }

  const exported = {
    THEME: THEME,
    computeLayout: computeLayout,
    cellCenter: cellCenter,
    formatNumber: formatNumber,
    drawDisc: drawDisc,
    render: render
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.Drop7Chain = root.Drop7Chain || {};
    root.Drop7Chain.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
