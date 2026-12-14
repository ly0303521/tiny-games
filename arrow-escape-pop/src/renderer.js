(function (root) {
  const commonJS = typeof module !== 'undefined' && module.exports;
  const LevelGen = commonJS ? require('./level-gen.js') : root.ArrowPop.LevelGen;
  const Art = commonJS ? require('./art.js') : root.ArrowPop.Art;
  const { ink, box, oval, path, label, gradient, icon, star, twinkle } = Art;
  const white = '#ffffff';
  const muted = '#476995';
  const THEME = { bg: '#54bafa' };

  function formatTime(sec) {
    const total = Math.floor(sec);
    return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
  }

  function hit(areas, id, x, y, w, h) {
    areas.push({ id, x, y, w, h });
  }

  // Raised buttons share the same rim and gloss as the pieces on the board.
  const skins = {
    sun: ['#fff07a', '#ffbd23', '#f38d1b', '#984910'],
    blue: ['#55d9ff', '#2486f7', '#1963cf', '#174887'],
    paper: [white, '#effaff', '#bbdffa', '#4786be'],
    rose: ['#ff9a88', '#ff5269', '#df3865', '#a92b55']
  };

  function button(ctx, areas, id, x, y, w, h, skin, r) {
    const p = skins[skin],
      depth = h > 55 ? 6 : 4;
    const border = skin === 'paper' ? 1.8 : 2.5;
    box(ctx, x, y + depth + 3, w, h, r, 'rgba(25,78,147,.13)');
    box(ctx, x, y + depth, w, h, r, p[2], p[3], border);
    box(ctx, x, y, w, h, r, gradient(ctx, y, y + h, p[0], p[1]), p[3], border);
    box(ctx, x + 3, y + 3, w - 6, h - 6, r - 3, null, 'rgba(255,255,255,0.46)', 2);
    if (skin !== 'paper') {
      path(
        ctx,
        [
          [x + 10, y + 16],
          [x + 12, y + 8, x + 22, y + 8]
        ],
        null,
        'rgba(255,255,255,0.79)',
        4
      );
      oval(ctx, x + 30, y + 8, 2.7, 2, white);
    }
    hit(areas, id, x, y, w, h + depth);
  }

  function roundButton(ctx, areas, id, x, y, symbol) {
    button(ctx, areas, id, x - 21, y - 21, 42, 42, 'paper', 21);
    icon(ctx, symbol, x, y, 25);
  }

  function stats(ctx, y, columns, width) {
    const step = width / 3;
    for (let i = 0; i < 3; i++) {
      const x = 195 + (i - 1) * step;
      if (i) box(ctx, x - step / 2, y - 18, 1.5, 36, 1, '#9bc6e7');
      label(ctx, String(columns[i][0]), x, y - 10, 21, ink, 900, 'center', step - 8);
      label(ctx, columns[i][1], x, y + 15, 12, muted, 700);
    }
  }

  function arrow(ctx, x, y, dir, length, thickness, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate({ R: 0, L: Math.PI, U: -Math.PI / 2, D: Math.PI / 2 }[dir]);
    const tip = length / 2;
    const head = Math.min(length * 0.42, thickness * 1.8);
    path(
      ctx,
      [
        [-tip, 0],
        [tip - 1, 0]
      ],
      null,
      color,
      thickness
    );
    path(
      ctx,
      [
        [tip - head, -head],
        [tip, 0],
        [tip - head, head]
      ],
      null,
      color,
      thickness
    );
    ctx.restore();
  }

  function tile(ctx, w, h, pal, dir, bomb) {
    const unit = Math.min(w, h);
    const r = Math.min(15, unit * 0.27);
    const d = unit * 0.085;
    const x = -w / 2,
      y = -h / 2 - d / 2;
    const stroke = Math.min(2.3, unit * 0.052);
    box(ctx, x, y + d, w, h, r, pal.dark, pal.dark, stroke);
    box(ctx, x, y, w, h, r, gradient(ctx, y, y + h, pal.light, pal.main), pal.dark, stroke);
    if (bomb) {
      ctx.save();
      box(ctx, x, y, w, h, r);
      ctx.clip();
      for (let i = x - h; i < w / 2; i += 15) {
        path(
          ctx,
          [
            [i, y + h],
            [i + h, y]
          ],
          null,
          'rgba(255,232,134,0.40)',
          7
        );
      }
      ctx.restore();
    }
    box(ctx, x + 2, y + 2, w - 4, h - 4, r - 2, null, 'rgba(255,255,255,0.38)', 1.6);
    path(
      ctx,
      [
        [x + 5, y + r],
        [x + 5, y + 5, x + r, y + 5]
      ],
      null,
      'rgba(255,255,255,0.67)',
      Math.min(unit * 0.067, 4)
    );
    const span = dir === 'L' || dir === 'R' ? w : h;
    const len = Math.min(span * 0.56, unit * 1.42);
    const thick = unit * 0.14;
    arrow(ctx, 0, 0, dir, len, thick * 1.12, pal.dark);
    arrow(ctx, 0, -d * 0.46, dir, len, thick, white);
  }

  function renderHome(ctx, state, areas, view) {
    const t = state.time,
      top = view.top;
    const extra = view.extra;
    const hero = top + 194 + extra * 0.47;
    const first = top + 307 + extra * 0.57;
    Art.sky(ctx, view, first - 6, t);
    const nav = top + 26;
    roundButton(ctx, areas, 'toggle_sound', 39, nav, state.soundEnabled ? 'sound' : 'muted');
    button(ctx, areas, 'show_help', 263, nav - 20, 109, 38, 'paper', 19);
    icon(ctx, 'play', 282, nav - 1, 16, '#217bdc');
    label(ctx, '玩法演示', 328, nav - 1, 15);
    Art.title(ctx, top + 78 + extra * 0.15, 0.88 + extra * 0.00085);

    // Dashed loop, drifting arrows and stars around the flight path
    ctx.save();
    ctx.translate(195, hero);
    const scale = 0.86 + extra * 0.00155;
    ctx.scale(scale, scale);
    ctx.setLineDash([6, 7]);
    ctx.lineDashOffset = -t * 20;
    path(
      ctx,
      [
        [-255, 71],
        [-134, 101, -114, -22, -158, 11],
        [-199, 42, -153, 92, -48, 31]
      ],
      null,
      white,
      3
    );
    ctx.setLineDash([]);
    const pieces = [
      [-118, -19, -0.28, 1, 'R'],
      [124, -38, 0.31, 2, 'U'],
      [140, 70, -0.18, 4, 'L']
    ];
    for (let i = 0; i < pieces.length; i++) {
      const [x, y, a, p, dir] = pieces[i];
      ctx.save();
      ctx.translate(x, y + Math.sin(t * 2 + i) * 5);
      ctx.rotate(a + 0.06 * Math.cos(t * 2 + i));
      tile(ctx, i === 1 ? 32 : 55, i === 1 ? 51 : 32, LevelGen.BLOCK_COLORS[p], dir);
      ctx.restore();
    }
    star(ctx, -130, 69, 13, 0.19, '#ffdc39', '#eb8f13');
    star(ctx, 104, 12, 10, -0.35, '#ffec5c', '#ffad2b');
    for (const pt of [
      [-64, -47],
      [-104, 16],
      [80, -49],
      [150, 28],
      [-94, 90],
      [65, 100]
    ]) {
      twinkle(ctx, pt[0], pt[1], 6 + Math.sin(t * 3 + pt[0]) * 2, white);
    }
    Art.pilot(ctx, -2, -4, 1, t);
    ctx.restore();

    const level = state.stats.currentLevel || 1;
    button(ctx, areas, 'start_campaign', 42, first, 306, 62, 'sun', 30);
    icon(ctx, 'play', 85, first + 32, 26, '#773a15');
    label(ctx, level > 1 ? '继续闯关' : '开始闯关', 165, first + 31, 25, '#713511', 900);
    box(ctx, 236, first + 16, 86, 31, 16, '#ffeb8c', '#eda623', 1.5);
    label(ctx, '第 ' + level + ' 关', 279, first + 31, 15, '#893e13', 900, 'center', 76);

    const daily = top + 381 + extra * 0.6;
    const done = state.stats.dailyDone && state.stats.dailyDone[state.todayKey];
    button(ctx, areas, 'start_daily', 53, daily, 284, 51, 'blue', 25);
    icon(ctx, 'calendar', 91, daily + 25, 29);
    label(ctx, done ? '今日已通关' : '每日挑战', 159, daily + 25, 18, white, 900);
    label(
      ctx,
      done ? '再玩一次' : state.todayKey.slice(5, 7) + '月' + state.todayKey.slice(8) + '日',
      250,
      daily + 26,
      13,
      white,
      800
    );
    path(
      ctx,
      [
        [298, daily + 20],
        [304, daily + 26],
        [298, daily + 32]
      ],
      null,
      white,
      3
    );

    const row = top + 485 + extra * 0.71;
    label(ctx, '快速选关', 195, row - 25, 16);
    for (const s of [-1, 1]) {
      path(
        ctx,
        [
          [195 + s * 56, row - 25],
          [195 + s * 104, row - 25]
        ],
        null,
        '#7dbce5',
        2
      );
      twinkle(ctx, 195 + s * 48, row - 25, 5, '#599ece');
    }
    const jumps = [
      [1, '热身', 'leaf'],
      [3, '心结', 'ice'],
      [5, '锁链', 'lock'],
      [8, '宗师', 'crown']
    ];
    for (let i = 0; i < jumps.length; i++) {
      const [num, text, symbol] = jumps[i];
      const x = 63 + i * 88;
      button(ctx, areas, 'jump_lv' + num, x - 39, row, 78, 92, 'paper', 19);
      icon(ctx, symbol, x, row + 24, 30);
      label(ctx, text, x, row + 53, 16);
      label(ctx, '第 ' + num + ' 关', x, row + 74, 12, muted, 700);
    }
    stats(
      ctx,
      top + 623 + extra * 0.92,
      [
        [state.stats.levelsCleared || 0, '累计通关'],
        [state.stats.totalArrows || 0, '消除箭块'],
        ['×' + (state.stats.bestCombo || 0), '最高连击']
      ],
      333
    );
  }

  function drawBlock(ctx, b, world, time, hint, hammer) {
    const cell = world.cellSize;
    const gap = cell * 0.16;
    const w = b.pw - gap,
      h = b.ph - gap;
    const r = Math.min(15, cell * 0.23);
    const bomb = b.kind === 'bomb';
    const pal =
      b.flashRed > 0
        ? { main: '#ec1537', light: '#ff4b51', dark: '#ac113a' }
        : bomb
          ? { main: '#ff5319', light: '#ffa820', dark: '#bd3615' }
          : LevelGen.BLOCK_COLORS[b.colorIdx];
    const key = b.keyRole === 'key';
    const kp = b.keyGroup ? LevelGen.KEY_PALETTE[b.keyGroup - 1] : null;
    const focus = hint || (key && world.highlightKeyGroup === b.keyGroup);

    ctx.save();
    ctx.translate(b.x + b.ox + b.pw / 2, b.y + b.oy + b.ph / 2);
    ctx.scale(b.scaleX, b.scaleY);
    tile(ctx, w, h, pal, b.dir, bomb);

    // Place badges over the outer rim so they never cover a short arrowhead.
    const badge = Math.min(11, cell * 0.215);
    const inset = badge * 0.62;
    if (bomb) {
      const x = -w / 2 + inset,
        y = -h / 2 + inset;
      oval(ctx, x, y, badge, badge, '#ae2d22', '#ffed8c', 1.6);
      icon(ctx, 'bolt', x, y, badge * 1.6, '#ffe550');
    }
    if (b.ice > 0) {
      box(ctx, -w / 2, -h / 2, w, h, r, 'rgba(155,231,255,0.40)', '#d5ffff', 2);
      path(
        ctx,
        [
          [-w / 2 + 5, h / 2 - 6],
          [-w / 2 + cell * 0.35, -h / 2 + 4]
        ],
        null,
        'rgba(255,255,255,0.53)',
        3
      );
      path(
        ctx,
        [
          [w / 2 - 5, h / 2 - 9],
          [w / 2 - 17, h / 2 - 3],
          [w / 2 - 3, h / 2 - 21]
        ],
        '#d8faff'
      );
      const x = w / 2 - inset,
        y = -h / 2 + inset;
      oval(ctx, x, y, badge, badge, '#17609c', '#e2ffff', 1.7);
      label(ctx, String(b.ice), x, y, badge * 1.36, white);
    }
    if (kp && (key || b.locked)) {
      box(ctx, -w / 2, -h / 2, w, h, r, b.locked ? 'rgba(21,38,86,0.53)' : null, kp.color, 2.2);
      const x = -w / 2 + inset,
        y = -h / 2 + inset;
      oval(ctx, x, y, badge, badge, b.locked ? kp.color : kp.dark, kp.color, 2.2);
      icon(ctx, b.locked ? 'lock' : 'key', x, y, badge * 1.52, b.locked ? kp.dark : white);
    }
    if (b.flashWhite > 0) {
      box(ctx, -w / 2, -h / 2, w, h, r, 'rgba(255,255,255,' + Math.min(0.65, b.flashWhite * 2.5) + ')');
    }
    if (focus || hammer) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      ctx.globalAlpha = focus ? 1 : 0.5 + pulse * 0.4;
      box(
        ctx,
        -w / 2 - 2,
        -h / 2 - 2,
        w + 4,
        h + 4,
        r + 2,
        null,
        focus && !hint ? kp.color : '#ffec2f',
        focus ? 3 + pulse * 2 : 1.8
      );
      if (focus) {
        box(ctx, -w / 2, -h / 2, w, h, r, 'rgba(255,255,255,' + pulse * 0.25 + ')', white, 2);
        twinkle(ctx, -w / 2 + 4, h / 2 - 4, 6 + pulse * 6, white);
        twinkle(ctx, w / 2 - 5, -h / 2 + 5, 12 - pulse * 5, white);
      }
    }
    ctx.restore();
  }

  function drawPillar(ctx, world, pos) {
    const s = world.cellSize;
    ctx.save();
    ctx.translate(world.originX + (pos[1] + 0.5) * s, world.originY + (pos[0] + 0.5) * s);
    ctx.scale(s / 40, s / 40);
    box(ctx, -17, -16, 34, 34, 7, '#425a7a', '#122c54', 2);
    box(ctx, -17, -18, 34, 32, 7, gradient(ctx, -18, 14, '#b9d4ec', '#6982a4'), '#d5e7f7', 1.5);
    for (const i of [-1, 1]) {
      path(
        ctx,
        [
          [-6, i * 6 - 2],
          [6, -i * 6 - 2]
        ],
        null,
        '#4a607e',
        4
      );
      for (const j of [-1, 1]) oval(ctx, i * 12, j * 11 - 2, 1.7, 1.7, '#475f7c');
    }
    ctx.restore();
  }

  function drawHint(ctx, world, b, time) {
    const v = LevelGen.DIR_VEC[b.dir];
    const x = b.x + b.pw / 2,
      y = b.y + b.ph / 2;
    const endX = v.dc ? world.originX + (world.gridW * (1 + v.dc)) / 2 + v.dc * 12 : x;
    const endY = v.dr ? world.originY + (world.gridH * (1 + v.dr)) / 2 + v.dr * 12 : y;
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -time * 45;
    path(
      ctx,
      [
        [x, y],
        [endX, endY]
      ],
      null,
      '#ffe65b',
      4
    );
    ctx.restore();
  }

  function drawBoard(ctx, state) {
    const p = state.play,
      world = p.world,
      rect = p.boardRect;
    ctx.save();
    if (world.shake > 0) {
      const amount = 44 * world.shake;
      ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
    }
    const rim = p.hammerMode ? '#ffbe21' : p.combo >= 4 ? '#69fbea' : white;
    box(ctx, rect.x - 9, rect.y - 4, rect.size + 18, rect.size + 18, 25, '#87bfe7', '#215492', 2.5);
    box(ctx, rect.x - 9, rect.y - 10, rect.size + 18, rect.size + 18, 25, rim, '#215492', 2.5);
    box(
      ctx,
      rect.x - 3,
      rect.y - 4,
      rect.size + 6,
      rect.size + 6,
      20,
      gradient(ctx, rect.y, rect.y + rect.size, '#153664', '#285695')
    );
    for (let r = 0; r < world.rows; r++) {
      for (let c = 0; c < world.cols; c++) {
        oval(
          ctx,
          world.originX + (c + 0.5) * world.cellSize,
          world.originY + (r + 0.5) * world.cellSize,
          2,
          2,
          'rgba(255,255,255,0.22)'
        );
      }
    }
    for (const pos of world.pillars) drawPillar(ctx, world, pos);
    const hinted = p.hintBlockId && world.blocks.find((b) => b.id === p.hintBlockId && b.state === 'idle');
    if (hinted) drawHint(ctx, world, hinted, state.time);
    for (const tr of world.trails) {
      const fraction = tr.life / tr.maxLife;
      ctx.globalAlpha = fraction * 0.65;
      oval(ctx, tr.x, tr.y, tr.r * fraction, tr.r * fraction, tr.color);
    }
    ctx.globalAlpha = 1;
    for (const b of world.blocks) {
      if (b.state === 'idle' || b.state === 'bonk') drawBlock(ctx, b, world, state.time, b === hinted, p.hammerMode);
    }
    for (const b of world.blocks) {
      if (b.state === 'flying') drawBlock(ctx, b, world, state.time, false, false);
    }
    for (const beam of world.beams) {
      ctx.globalAlpha = beam.life / beam.maxLife;
      path(
        ctx,
        [
          [beam.x1, beam.y1],
          [beam.x2, beam.y2]
        ],
        null,
        beam.color,
        6
      );
      path(
        ctx,
        [
          [beam.x1, beam.y1],
          [beam.x2, beam.y2]
        ],
        null,
        white,
        2
      );
    }
    for (const ring of world.rings) {
      ctx.globalAlpha = ring.life / ring.maxLife;
      oval(ctx, ring.x, ring.y, ring.r, ring.r, null, ring.color, 3.5);
    }
    ctx.globalAlpha = 1;
    if (state.modal !== 'win') drawShards(ctx, world.shards);
    for (const ft of world.floatTexts) {
      ctx.globalAlpha = Math.min(1, ft.life * 2);
      const x = Math.min(305, Math.max(85, ft.x));
      label(ctx, ft.text, x, ft.y, 16, ft.color);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, x, ft.y);
      ctx.fillText(ft.text, x, ft.y);
    }
    ctx.restore();
  }

  function drawShards(ctx, shards) {
    for (const s of shards) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, s.life * 2);
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.72);
      ctx.restore();
    }
  }

  function renderPlay(ctx, state, areas, view) {
    Art.sky(ctx, view, 420, state.time);
    const p = state.play,
      level = p.levelData;
    const extra = view.extra;
    const nav = view.top + 27 + extra * 0.07;
    roundButton(ctx, areas, 'go_home', 39, nav, 'back');
    roundButton(ctx, areas, 'toggle_sound', 351, nav, state.soundEnabled ? 'sound' : 'muted');
    const title = level.isDaily ? '每日挑战' : '第 ' + level.levelNum + ' 关';
    label(ctx, title, 195, nav - 7, 24, white, 900);
    ctx.strokeStyle = '#17539a';
    ctx.lineWidth = 5;
    ctx.strokeText(title, 195, nav - 7);
    ctx.fillText(title, 195, nav - 7);
    label(ctx, level.title.split(' · ').pop(), 195, nav + 21, 13, ink, 800);
    const hud = nav + 58 + extra * 0.094;
    box(ctx, 18, hud - 20, 354, 44, 22, '#ecfaff', '#3881c0', 2);
    const step = p.maxHearts === 5 ? 18 : 23;
    for (let i = 0; i < p.maxHearts; i++) {
      icon(
        ctx,
        i < p.hearts ? 'heart' : 'empty',
        78 + step * (i - (p.maxHearts - 1) / 2),
        hud + 2,
        step + 2,
        i < p.hearts ? '#d1345b' : '#9fb9d5'
      );
    }
    label(ctx, '剩余 ' + p.remaining + ' / ' + p.totalBlocks, 195, hud + 1, 15, ink, 900);
    icon(ctx, 'clock', 289, hud + 1, 20);
    label(ctx, formatTime(p.elapsed), 330, hud + 1, 16, ink, 900, 'center', 60);

    const progress = (p.totalBlocks - p.remaining) / p.totalBlocks;
    const track = (hud + 24 + p.boardRect.y - 10) / 2;
    box(ctx, 36, track - 4, 318, 8, 4, '#469edb');
    if (progress > 0) box(ctx, 36, track - 4, 318 * progress, 8, 4, '#ffde3a');
    star(ctx, 354, track, 10, 0, '#ffda3a', '#d37a16');
    const plane = 36 + 318 * progress;
    path(
      ctx,
      [
        [plane - 10, track - 8],
        [plane + 11, track],
        [plane - 10, track + 8],
        [plane - 6, track]
      ],
      white,
      '#1c5cad',
      2
    );
    path(
      ctx,
      [
        [plane - 6, track],
        [plane + 6, track]
      ],
      null,
      '#6ebaf6',
      1.7
    );

    drawBoard(ctx, state);
    const dock = view.bottom - 105 - extra * 0.14;
    const tip = (p.boardRect.y + p.boardRect.size + 14 + dock) / 2;
    if (state.toastTimer > 0 && !state.modal) {
      toast(ctx, state, tip);
    } else if (p.hammerMode) {
      box(ctx, 70, tip - 18, 250, 36, 18, '#fff2ae', '#ec981d', 1.7);
      label(ctx, '点击要粉碎的箭块', 195, tip, 15, '#874209');
    } else if (p.combo >= 2) {
      const fever = p.combo >= 4;
      box(ctx, 119, tip - 18, 152, 36, 18, fever ? '#ffce35' : '#42cfff', ink, 2);
      icon(ctx, 'bolt', 143, tip, 23);
      label(ctx, (fever ? '超燃连击' : '连续消除') + ' ×' + p.combo, 207, tip - 1, 16, ink, 900);
      box(ctx, 149, tip + 11, (95 * p.comboTimer) / 2.2, 3, 2, white);
    } else {
      label(ctx, p.hintBlockId ? '点击闪烁的箭块，让它飞出去' : level.subtitle, 195, tip, 14, muted, 700, 'center', 350);
    }
    const tools = [
      ['tool_hint', 'hint', '提示', p.freeHints],
      ['tool_hammer', 'hammer', p.hammerMode ? '取消' : '粉碎', p.freeHammers],
      ['tool_shuffle', 'shuffle', '洗向', p.freeShuffles],
      ['restart_level', 'restart', '重玩', null]
    ];
    for (let i = 0; i < tools.length; i++) {
      const [id, symbol, text, count] = tools[i],
        x = 60 + i * 90;
      const active = i === 1 && p.hammerMode;
      button(ctx, areas, id, x - 40, dock, 80, 88, active ? 'sun' : 'paper', 18);
      icon(ctx, symbol, x, dock + 23, 31);
      label(ctx, text, x, dock + 51, 16);
      label(
        ctx,
        count === null ? '重新开局' : count ? '免费 ×' + count : state.hasRewardedAd ? '看广告' : '再次使用',
        x,
        dock + 72,
        12,
        active ? '#89430c' : muted,
        700
      );
    }
  }

  function modalButton(ctx, areas, id, y, text, skin) {
    button(ctx, areas, id, 64, y, 262, 49, skin, 23);
    label(ctx, text, 195, y + 24, 18, skin === 'sun' ? '#773511' : skin === 'paper' ? ink : white, 900);
  }

  function demoPointer(ctx, x, y, t) {
    const press = Math.max(0, 1 - Math.abs(t - 1.35) * 4);
    const radius = 11 + 13 * ((t * 1.6) % 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 5, (1.7 - t) * 4);
    oval(ctx, x, y, radius, radius, null, '#fff07a', 3);
    ctx.translate(x + 3, y + 2 - 8 * (1 - press));
    ctx.rotate(-0.35);
    ctx.scale(1 - press * 0.16, 1 - press * 0.16);
    path(ctx, [[-4, 21], [-4, 4], [-4, -4, 4, -4, 4, 4], [4, 13],
      [9, 10, 12, 15], [17, 13, 20, 18], [27, 17, 26, 25],
      [25, 34, 20, 40], [1, 40], [-13, 24], [-17, 16, -10, 15, -4, 21]], white, ink, 2.5);
    box(ctx, 0, 37, 22, 8, 3, '#ffce42', ink, 2);
    ctx.restore();
  }

  function renderHelp(ctx, areas, demo) {
    const { world, step, time, hit: collided } = demo;
    box(ctx, 29, 153, 332, 540, 30, '#92ceff', ink, 3);
    box(ctx, 29, 146, 332, 540, 30, gradient(ctx, 300, 686, white, '#e0f5ff'), ink, 3);
    label(ctx, '玩法演示', 58, 184, 23, ink, 900, 'left');
    for (let i = 0; i < 3; i++) {
      const lost = i === 2 && collided;
      icon(ctx, lost ? 'empty' : 'heart', 269 + i * 24, 184, 24, lost ? '#9fb9d5' : '#d1345b');
    }

    ctx.save();
    box(ctx, 53, 214, 284, 170, 19, gradient(ctx, 214, 384, '#153664', '#285695'));
    ctx.clip();
    ctx.translate(63, 233);
    for (let r = 0; r < world.rows; r++) {
      for (let c = 0; c < world.cols; c++) {
        oval(ctx, (c + 0.5) * world.cellSize, (r + 0.5) * world.cellSize, 2, 2, '#5685b6');
      }
    }
    const target = world.blocks[step === 1 ? 1 : 0];
    if (step > 0 && !demo.tapped) drawHint(ctx, world, target, time);
    for (const b of world.blocks) {
      if (b.state !== 'gone') drawBlock(ctx, b, world, time, false, false);
    }
    drawShards(ctx, world.shards);
    if (time < 1.7) demoPointer(ctx, target.homeX + target.pw / 2, target.homeY + target.ph / 2, time);
    if (step === 0 && collided) {
      label(ctx, '撞到了，红心 −1', 132, 21, 16, '#ffdae0');
    } else if (step === 2 && time > 1.95) {
      icon(ctx, 'crown', 132, 44, 42);
      label(ctx, '清空棋盘，过关！', 132, 94, 21, white);
    }
    ctx.restore();

    const captions = ['前方有阻挡，撞上会扣一颗心', '先点向上的绿箭，让它飞出去', '再点向右的红箭，清空棋盘'];
    label(ctx, captions[step], 195, 415, 17);
    for (let i = 0; i < 3; i++) {
      const x = 59 + i * 93;
      box(ctx, x, 441, 86, 6, 3, '#c7e1f7');
      if (i <= step) box(ctx, x, 441, 86 * (i === step ? time / 3 : 1), 6, 3, '#2387ed');
    }
    const lessons = [
      ['ice', '移走相邻箭块，冰层数字减一。'],
      ['bolt', '闪电箭飞出，可消除相邻的两层冰。'],
      ['key', '先放走钥匙，打开同色的锁。']
    ];
    for (let i = 0; i < lessons.length; i++) {
      const y = 483 + i * 38;
      icon(ctx, lessons[i][0], 76, y, 24);
      label(ctx, lessons[i][1], 101, y, 14, muted, 700, 'left', 236);
    }
    button(ctx, areas, 'demo_pause', 50, 609, 75, 46, 'paper', 19);
    label(ctx, demo.paused ? '继续' : '暂停', 87, 632, 15);
    button(ctx, areas, 'demo_replay', 134, 609, 75, 46, 'paper', 19);
    label(ctx, '重播', 171, 632, 15);
    button(ctx, areas, 'close_help', 218, 609, 122, 46, 'sun', 21);
    label(ctx, '知道了', 279, 632, 17, '#773511');
  }

  function renderModal(ctx, state, areas, view) {
    ctx.fillStyle = 'rgba(9,34,75,.65)';
    ctx.fillRect(view.x, view.y, view.w, view.h);
    if (state.modal === 'help') return renderHelp(ctx, areas, state.demo);
    const win = state.modal === 'win';
    if (win) drawShards(ctx, state.play.world.shards);
    box(ctx, 29, 219, 332, 444, 30, '#92ceff', ink, 3);
    box(ctx, 29, 212, 332, 444, 30, gradient(ctx, 300, 656, white, '#e0f5ff'), ink, 3);

    const p = state.play;
    Art.pilot(ctx, 195, 184, 0.71, state.time, !win);
    if (win) {
      for (const s of [-1, 1]) {
        star(ctx, 195 + 95 * s, 222, 15, 0.25 * s, '#ffe956', '#ec9412');
        twinkle(ctx, 195 + 123 * s, 255, 9, '#ffba19');
      }
    }
    label(
      ctx,
      win ? (p.levelData.isDaily ? '每日挑战成功' : '闯关成功！') : '红心耗尽',
      195,
      289,
      28,
      win ? ink : '#cb355a',
      900
    );
    label(ctx, p.levelData.title, 195, 327, 15, muted, 700);
    box(ctx, 49, 352, 292, 84, 19, '#d7efff');
    if (win) {
      stats(
        ctx,
        394,
        [
          [formatTime(p.elapsed), '通关用时'],
          ['×' + p.maxCombo, '最高连击'],
          [p.hearts, '剩余红心']
        ],
        288
      );
    } else {
      const progress = 1 - p.remaining / p.totalBlocks;
      label(ctx, '还剩 ' + p.remaining + ' 根箭', 71, 380, 16, ink, 800, 'left');
      label(ctx, '完成 ' + Math.round(progress * 100) + '%', 319, 380, 14, muted, 700, 'right');
      box(ctx, 71, 402, 248, 12, 6, '#a4c9ed');
      if (progress > 0) box(ctx, 71, 402, 248 * progress, 12, 6, '#258afa');
    }
    const next = p.levelData.isDaily ? '继续主线闯关' : '挑战第 ' + (p.levelData.levelNum + 1) + ' 关';
    const revive = state.hasRewardedAd ? '看视频复活 · 恢复 3 颗心' : '复活 · 恢复 3 颗心';
    const share = state.isWX ? '分享战绩' : '复制战报';
    modalButton(ctx, areas, win ? 'next_level' : 'revive_hearts', 462, win ? next : revive, win ? 'sun' : 'rose');
    modalButton(ctx, areas, win ? 'share_win' : 'restart_level', 530, win ? share : '重新挑战', 'paper');
    label(ctx, '返回首页', 195, 618, 15, muted);
    hit(areas, 'go_home', 132, 594, 126, 48);
  }

  function toast(ctx, state, y) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.toastTimer * 3);
    box(ctx, 32, y - 18, 326, 36, 18, ink);
    label(ctx, state.toastMsg, 195, y, 14, white, 700, 'center', 300);
    ctx.restore();
  }

  function render(ctx, state, view) {
    const areas = [];
    ctx.lineJoin = ctx.lineCap = 'round';
    if (state.screen === 'home') renderHome(ctx, state, areas, view);
    else renderPlay(ctx, state, areas, view);
    if (state.modal) {
      areas.length = 0;
      renderModal(ctx, state, areas, view);
    }
    if (state.toastTimer > 0 && (state.screen === 'home' || state.modal)) {
      toast(ctx, state, view.bottom - 33);
    }
    state.hitAreas = areas;
  }

  const exported = { THEME, render };
  if (commonJS) module.exports = exported;
  else root.ArrowPop.Renderer = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
