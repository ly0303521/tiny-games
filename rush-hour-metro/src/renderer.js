(function (root) {
  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function createRenderer(ctx, geom) {
    const W = 390;
    const H = 844;

    function drawButton(btn, label, opts) {
      const o = opts || {};
      ctx.save();
      roundRect(ctx, btn.x, btn.y, btn.w, btn.h, o.radius || 14);
      ctx.fillStyle = o.bg || '#2563eb';
      ctx.fill();
      if (o.border) {
        ctx.strokeStyle = o.border;
        ctx.lineWidth = o.borderWidth || 2;
        ctx.stroke();
      }
      ctx.fillStyle = o.color || '#ffffff';
      ctx.font = (o.bold !== false ? '800 ' : '600 ') + (o.fontSize || 16) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 1);
      ctx.restore();
    }

    function drawMenu(menuState, buttons, nowSec) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(0.5, '#1e293b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Decorative metro tracks
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(18, H); ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath(); ctx.moveTo(372, 0); ctx.lineTo(372, H); ctx.stroke();
      ctx.restore();

      const topY = Math.max(40, menuState.safeTop + 10);

      // Hero Board
      ctx.save();
      roundRect(ctx, 22, topY, 346, 126, 18);
      ctx.fillStyle = '#0b1220';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();

      roundRect(ctx, 22, topY, 346, 28, 14);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('早高峰肉鸽版 · 07:50 冲刺 09:00 公司打卡', W * 0.5, topY + 14);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 32px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('早高峰挤地铁 2.0', W * 0.5, topY + 66);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.fillText('弹弓撞人 · 抢座贴贴 · 韭菜包压缩 · 每站神技三选一', W * 0.5, topY + 102);
      ctx.restore();

      // Primary Hero Roguelike Campaign CTA
      const prog = menuState.progress || {};
      const cb = buttons.campaignBtn;
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4.5);
      ctx.save();
      roundRect(ctx, cb.x - 2, cb.y - 2, cb.w + 4, cb.h + 4, 18);
      ctx.fillStyle = 'rgba(250, 204, 21, ' + (0.2 + pulse * 0.25) + ')';
      ctx.fill();
      roundRect(ctx, cb.x, cb.y, cb.w, cb.h, 16);
      const btnGrad = ctx.createLinearGradient(cb.x, cb.y, cb.x + cb.w, cb.y + cb.h);
      btnGrad.addColorStop(0, '#ea580c');
      btnGrad.addColorStop(1, '#dc2626');
      ctx.fillStyle = btnGrad;
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🚇 开启今日早高峰（连闯 8 站）', W * 0.5, cb.y + 28);
      ctx.fillStyle = '#fef08a';
      ctx.font = '700 12px "PingFang SC", sans-serif';
      const bestTxt =
        prog.bestScore > 0
          ? '最高记录：' + prog.bestScore + ' 分 · 闯至第 ' + (prog.bestStation || 1) + ' 站'
          : '车上乘客留到下一站 · 3 次防夹保命 · 局内肉鸽强化！';
      ctx.fillText(bestTxt, W * 0.5, cb.y + 54);
      ctx.restore();

      // 4-card Gameplay Showcase (visual cheat sheet)
      const tipY = cb.y + cb.h + 18;
      const cards = [
        { icon: '🏹', title: '向后拉弹射', sub: '保龄球式撞散门神', col: '#f97316' },
        { icon: '💺', title: '撞绿框抢座', sub: '体积减半 +200分', col: '#22c55e' },
        { icon: '💕', title: '搭子相撞贴贴', sub: '缩骨瘦身 +2秒', col: '#f472b6' },
        { icon: '🧄', title: '韭菜包老哥', sub: '蒜味逼全车缩墙角', col: '#84cc16' }
      ];
      cards.forEach(function (c, i) {
        const cx = 24 + (i % 2) * 176;
        const cy = tipY + Math.floor(i / 2) * 66;
        ctx.save();
        roundRect(ctx, cx, cy, 166, 58, 12);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = c.col;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.icon, cx + 26, cy + 29);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 13px "PingFang SC", sans-serif';
        ctx.fillText(c.title, cx + 48, cy + 20);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 11px "PingFang SC", sans-serif';
        ctx.fillText(c.sub, cx + 48, cy + 40);
        ctx.restore();
      });

      // Quick station practice section
      const secY = tipY + 146;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('或直接挑战著名地狱站点（单站速玩）', 26, secY);

      buttons.quickBtns.forEach(function (item) {
        const lv = item.level;
        const b = item.rect;
        ctx.save();
        roundRect(ctx, b.x, b.y, b.w, b.h, 12);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.strokeStyle = lv.lineColor;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = lv.lineColor;
        roundRect(ctx, b.x + 8, b.y + 8, 52, 18, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lv.line, b.x + 34, b.y + 17);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 14px "PingFang SC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(lv.city + '·' + lv.station, b.x + 10, b.y + 42);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 10px "PingFang SC", sans-serif';
        ctx.fillText('上' + lv.targetIn + (lv.targetOut > 0 ? ' 下' + lv.targetOut : '') + ' · ' + lv.timeStr, b.x + 10, b.y + 59);
        ctx.restore();
      });

      // Endless button
      const eb = buttons.endlessBtn;
      drawButton(
        eb,
        '🔥 无尽早高峰生存' + (prog.endlessBest > 0 ? '（最高连过 ' + prog.endlessBest + ' 站）' : '（无限连站肉鸽）'),
        { bg: '#7c3aed', border: '#c4b5fd', fontSize: 15, radius: 14 }
      );

      ctx.fillStyle = '#64748b';
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('站台向后拉=弹射冲锋 · 向前拖=精调塞缝 · 空地滑=地铁推手', W * 0.5, H - 18);
    }

    function drawPuddle(pd) {
      ctx.save();
      ctx.fillStyle = 'rgba(120, 53, 15, 0.36)';
      ctx.beginPath();
      ctx.ellipse(pd.x, pd.y, pd.r, pd.r * 0.72, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawPassenger(p, world, nowSec) {
      const isGrabbed = world.state.grabbedId === p.id;
      const isClamped = world.state.clampedId === p.id;

      ctx.save();
      ctx.translate(p.x, p.y);

      // Shadow
      ctx.fillStyle = isGrabbed ? 'rgba(15, 23, 42, 0.3)' : 'rgba(15, 23, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, p.r * 0.35 + (isGrabbed ? 5 : 2), p.r * 0.9, p.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Squish transform
      const sMag = p.seated ? 0 : Math.min(0.24, Math.hypot(p.squishX, p.squishY));
      const ang = sMag > 0.01 ? Math.atan2(p.squishY, p.squishX) : 0;
      const pop = isGrabbed ? 1.09 : 1.0;

      ctx.save();
      ctx.rotate(ang);
      ctx.scale((1 - sMag) * pop, (1 + sMag * 0.85) * pop);
      ctx.rotate(-ang);

      // Alighting urgent pulse ring
      if (p.wantsExit && !p.alighted) {
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 9);
        ctx.strokeStyle = 'rgba(239, 68, 68, ' + (0.5 + pulse * 0.5) + ')';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 4 + pulse * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Lover pink aura
      if (p.isLover && !p.loverPaired) {
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 6);
        ctx.strokeStyle = 'rgba(244, 114, 182, ' + (0.45 + pulse * 0.45) + ')';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Garlic green aura
      if (p.isGarlic && p.garlicTimer > 0) {
        ctx.strokeStyle = 'rgba(132, 204, 22, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isClamped) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bulky backpack
      if (p.hasBackpack && !p.bagTucked) {
        ctx.fillStyle = '#9a3412';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        roundRect(ctx, -p.r * 0.88, -p.r * 0.52, p.r * 1.76, p.r * 1.44, 12);
        ctx.fill();
        ctx.stroke();
      }

      // Grandma cart
      if (p.hasCart && !p.seated) {
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        roundRect(ctx, p.r * 0.14, -p.r * 0.62, p.r * 0.78, p.r * 1.12, 6);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.r * 0.5, -p.r * 0.6);
        ctx.lineTo(p.r * 0.72, -p.r * 1.02);
        ctx.stroke();
      }

      const bodyR = p.hasBackpack && !p.bagTucked ? p.baseR - 1 : p.hasCart && !p.seated ? p.r * 0.76 : p.r;
      const bodyOX = p.hasCart && !p.seated ? -p.r * 0.22 : 0;
      const bodyOY = p.hasBackpack && !p.bagTucked ? -5 : 0;

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(bodyOX, bodyOY, bodyR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.seated ? '#22c55e' : isGrabbed ? '#facc15' : '#0f172a';
      ctx.lineWidth = p.seated || isGrabbed ? 3 : 2.2;
      ctx.stroke();

      // Hair
      ctx.fillStyle = p.hair;
      ctx.beginPath();
      ctx.arc(bodyOX, bodyOY - 2, bodyR * 0.88, Math.PI * 1.12, Math.PI * 1.88);
      ctx.closePath();
      ctx.fill();

      // Face
      ctx.fillStyle = p.squeeze > 0.55 ? '#fecaca' : '#fde6d2';
      ctx.beginPath();
      ctx.arc(bodyOX, bodyOY + 2, bodyR * 0.64, 0, Math.PI * 2);
      ctx.fill();

      // Eyes & expression
      const fx = bodyOX;
      const fy = bodyOY + 2;
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#0f172a';
      ctx.lineWidth = 1.8;

      if (isClamped || p.coffeeSpilled) {
        ctx.beginPath();
        ctx.moveTo(fx - 5, fy - 3); ctx.lineTo(fx - 2, fy + 1);
        ctx.moveTo(fx - 2, fy - 3); ctx.lineTo(fx - 5, fy + 1);
        ctx.moveTo(fx + 2, fy - 3); ctx.lineTo(fx + 5, fy + 1);
        ctx.moveTo(fx + 5, fy - 3); ctx.lineTo(fx + 2, fy + 1);
        ctx.stroke();
      } else if (p.seated || p.loverPaired) {
        // Happy ^_^ closed-arc smiling eyes!
        ctx.beginPath();
        ctx.arc(fx - 3.8, fy - 1, 2.4, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx + 3.8, fy - 1, 2.4, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(fx, fy + 2, 2.8, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      } else if (p.againstGlass || p.squeeze > 0.45) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.42)';
        ctx.beginPath();
        ctx.arc(fx - 5.5, fy + 3, 2.5, 0, Math.PI * 2);
        ctx.arc(fx + 5.5, fy + 3, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(fx - 5.5, fy - 3); ctx.lineTo(fx - 2, fy - 1); ctx.lineTo(fx - 5.5, fy + 1);
        ctx.moveTo(fx + 5.5, fy - 3); ctx.lineTo(fx + 2, fy - 1); ctx.lineTo(fx + 5.5, fy + 1);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(fx + bodyR * 0.55, fy - bodyR * 0.45, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.isPhoneZombie && p.awakeTimer <= 0) {
        ctx.fillStyle = '#38bdf8';
        roundRect(ctx, fx - 5, fy + 2, 10, 7, 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(fx - 3.8, fy - 1.5, 1.8, 0, Math.PI * 2);
        ctx.arc(fx + 3.8, fy - 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(fx, fy + 2.5, 2.8, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }

      // Accessories
      if (p.hasBackpack && p.bagTucked && !p.seated) {
        ctx.fillStyle = '#c2410c';
        roundRect(ctx, -6, bodyR * 0.35, 12, 8, 3);
        ctx.fill();
      }
      if (p.hasCoffee && !p.coffeeSpilled) {
        const cx = bodyR * 0.66;
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.3;
        roundRect(ctx, cx - 4, -4, 8, 11, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx - 2.8, 1, 5.6, 5);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(cx, -4); ctx.lineTo(cx + 2, -9); ctx.stroke();
      }
      if (p.isGarlic) {
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🧄', bodyR * 0.62, 5);
      }
      if (p.isLover) {
        ctx.font = p.loverPaired ? '13px sans-serif' : '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.loverPaired ? '💕' : '💗', 0, -bodyR - 4);
      }

      ctx.restore(); // end squish

      // Coffee spill ring
      if (p.hasCoffee && !p.coffeeSpilled && p.spillMeter > 0.05) {
        ctx.strokeStyle = p.spillMeter > 0.65 ? '#ef4444' : '#f59e0b';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p.spillMeter);
        ctx.stroke();
      }

      // Micro hint pills
      if (p.seated) {
        ctx.fillStyle = '#16a34a';
        roundRect(ctx, -13, p.r - 3, 26, 13, 5);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 8px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('有座', 0, p.r + 4);
      } else if (p.hasBackpack && !p.bagTucked) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        roundRect(ctx, -16, p.r - 4, 32, 14, 5);
        ctx.fill();
        ctx.fillStyle = '#fdba74';
        ctx.font = '700 8.5px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('拍收包', 0, p.r + 3);
      } else if (p.wantsExit && !p.alighted) {
        ctx.fillStyle = '#e11d48';
        roundRect(ctx, -22, -p.r - 17, 44, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 9px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('要下车↓', 0, -p.r - 9);
      }

      ctx.restore();
    }

    function drawGameplay(gameState, world, buttons, nowSec) {
      const lv = gameState.level;
      const counts = world.getCounts();
      const isFever = world.state.feverTimer > 0;

      let shakeX = 0;
      let shakeY = 0;
      if (world.state.shakeTime > 0) {
        const mag = world.state.shakeIntensity * (world.state.shakeTime / 0.4);
        shakeX = (Math.random() - 0.5) * mag * 2;
        shakeY = (Math.random() - 0.5) * mag * 2;
      }

      ctx.fillStyle = isFever ? '#1c1917' : '#0f172a';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. PLATFORM
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(10, geom.doorY + 8, W - 20, geom.platformBottom - geom.doorY + 10);

      ctx.strokeStyle = 'rgba(100, 116, 139, 0.2)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < W - 10; gx += 46) {
        ctx.beginPath(); ctx.moveTo(gx, geom.doorY + 8); ctx.lineTo(gx, geom.platformBottom + 14); ctx.stroke();
      }
      for (let gy = geom.doorY + 46; gy < geom.platformBottom + 14; gy += 46) {
        ctx.beginPath(); ctx.moveTo(10, gy); ctx.lineTo(W - 10, gy); ctx.stroke();
      }

      // Yellow blind-guide strip
      ctx.fillStyle = '#facc15';
      ctx.fillRect(10, geom.doorY + 12, W - 20, 14);
      ctx.fillStyle = '#ca8a04';
      for (let bx = 20; bx < W - 20; bx += 14) {
        ctx.fillRect(bx, geom.doorY + 15, 7, 3);
        ctx.fillRect(bx, geom.doorY + 20, 7, 3);
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.font = '800 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏹 向后拉弹射冲车 · 向前拖精准塞缝', W * 0.5, geom.doorY + 44);

      // 2. TRAIN CAR
      const departX = gameState.departOffsetX || 0;
      ctx.save();
      ctx.translate(departX, 0);

      const shellX = geom.carLeft - 14;
      const shellW = geom.carRight - geom.carLeft + 28;
      const shellY = geom.carTop - 24;
      const shellH = geom.doorY - shellY + geom.doorHalfThick;

      // FEVER glowing aura around train car!
      if (isFever) {
        const fPulse = 0.5 + 0.5 * Math.sin(nowSec * 14);
        roundRect(ctx, shellX - 5, shellY - 5, shellW + 10, shellH + 10, 22);
        ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.55 + fPulse * 0.45) + ')';
        ctx.lineWidth = 6;
        ctx.stroke();
      }

      roundRect(ctx, shellX, shellY, shellW, shellH, 18);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = isFever ? '#facc15' : lv.lineColor;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Floor
      roundRect(ctx, geom.carLeft, geom.carTop, geom.carRight - geom.carLeft, geom.carBottom - geom.carTop, 10);
      ctx.fillStyle = isFever ? '#fef9c3' : '#e2e8f0';
      ctx.fill();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      for (let tx = geom.carLeft + 42; tx < geom.carRight; tx += 42) {
        ctx.beginPath(); ctx.moveTo(tx, geom.carTop); ctx.lineTo(tx, geom.carBottom); ctx.stroke();
      }
      for (let ty = geom.carTop + 42; ty < geom.carBottom; ty += 42) {
        ctx.beginPath(); ctx.moveTo(geom.carLeft, ty); ctx.lineTo(geom.carRight, ty); ctx.stroke();
      }

      // INTERACTIVE GLOWING SEATS!
      world.seats.forEach(function (seat) {
        const empty = seat.occupantId === null;
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5 + seat.id);
        ctx.save();
        roundRect(ctx, seat.x - 13, seat.y - 18, 26, 36, 7);
        ctx.fillStyle = empty ? 'rgba(34, 197, 94, ' + (0.25 + pulse * 0.22) + ')' : 'rgba(100, 116, 139, 0.35)';
        ctx.fill();
        ctx.strokeStyle = empty ? '#16a34a' : '#64748b';
        ctx.lineWidth = empty ? 2 : 1.2;
        ctx.stroke();
        if (empty) {
          ctx.fillStyle = '#15803d';
          ctx.font = '800 9px "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('空座', seat.x, seat.y);
        }
        ctx.restore();
      });

      // Top LED route strip
      roundRect(ctx, shellX + 16, shellY + 4, shellW - 32, 17, 5);
      ctx.fillStyle = '#090d16';
      ctx.fill();
      ctx.fillStyle = gameState.rescueMode
        ? '#ef4444'
        : isFever
        ? '#facc15'
        : gameState.timeLeft <= 6
        ? '#f87171'
        : '#4ade80';
      ctx.font = '700 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ledMsg = gameState.rescueMode
        ? '!!! 紧急防夹抢救 · 快把人拍进黄线内 !!!'
        : isFever
        ? '🔥 FEVER 狂热推手 · 软体压缩 & 吸门启动 🔥'
        : world.state.doorClosing
        ? '>>> 正在关门 DOORS CLOSING >>>'
        : lv.city + ' ' + lv.line + ' · ' + lv.station + ' · ' + lv.timeStr;
      ctx.fillText(ledMsg, W * 0.5, shellY + 13);

      // Yellow safety line
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(geom.doorLeft - 8, geom.safetyLineY);
      ctx.lineTo(geom.doorRight + 8, geom.safetyLineY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Puddles & Garlic aroma rings
      world.puddles.forEach(drawPuddle);
      world.garlicRings.forEach(function (gr) {
        const a = Math.max(0, gr.life / gr.maxLife);
        ctx.save();
        ctx.strokeStyle = 'rgba(132, 204, 22, ' + a * 0.75 + ')';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(gr.x, gr.y, gr.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Poles
      geom.poles.forEach(function (pole) {
        ctx.save();
        const pg = ctx.createRadialGradient(pole.x - 2, pole.y - 2, 1, pole.x, pole.y, pole.r);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.6, '#cbd5e1');
        pg.addColorStop(1, '#475569');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pole.x, pole.y, pole.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      });

      // Draw lover partner bond lines
      for (let i = 0; i < world.passengers.length; i++) {
        const a = world.passengers[i];
        if (a.loverPaired && a.partnerId && a.id < a.partnerId) {
          const b = world.passengers.find(function (pp) { return pp.id === a.partnerId; });
          if (b && !b.alighted) {
            ctx.save();
            ctx.strokeStyle = 'rgba(244, 114, 182, 0.85)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Passengers INSIDE train car
      for (let i = 0; i < world.passengers.length; i++) {
        const p = world.passengers[i];
        if (p.y <= geom.doorY + 4 && !p.alighted) {
          drawPassenger(p, world, nowSec);
        }
      }

      // Solid bottom walls + Sliding doors
      const doorYTop = geom.doorY - geom.doorHalfThick;
      const doorH = geom.doorHalfThick * 2;
      ctx.fillStyle = '#475569';
      ctx.fillRect(shellX, doorYTop, geom.doorLeft - shellX, doorH);
      ctx.fillRect(geom.doorRight, doorYTop, shellX + shellW - geom.doorRight, doorH);
      ctx.fillStyle = lv.lineColor;
      ctx.fillRect(shellX, doorYTop + doorH - 4, geom.doorLeft - shellX, 4);
      ctx.fillRect(geom.doorRight, doorYTop + doorH - 4, shellX + shellW - geom.doorRight, 4);

      const halfSpan = (geom.doorRight - geom.doorLeft) * 0.5;
      const closedW = Math.max(8, halfSpan * world.state.doorProgress);
      ctx.fillStyle = world.state.doorJammed ? '#ef4444' : '#94a3b8';
      ctx.fillRect(geom.doorLeft, doorYTop + 1, closedW, doorH - 2);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(geom.doorLeft + closedW - 4, doorYTop + 1, 4, doorH - 2);
      ctx.fillStyle = world.state.doorJammed ? '#ef4444' : '#94a3b8';
      ctx.fillRect(geom.doorRight - closedW, doorYTop + 1, closedW, doorH - 2);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(geom.doorRight - closedW, doorYTop + 1, 4, doorH - 2);

      // Blinking warning lamps
      const warnBlink =
        (gameState.timeLeft <= 6 || gameState.rescueMode || world.state.doorClosing) &&
        Math.floor(nowSec * 9) % 2 === 0;
      [geom.doorLeft - 6, geom.doorRight + 6].forEach(function (lx) {
        ctx.fillStyle = warnBlink ? '#ef4444' : '#64748b';
        ctx.beginPath(); ctx.arc(lx, geom.doorY, 5, 0, Math.PI * 2); ctx.fill();
      });

      // COMBO counter pill inside upper-right of train
      if (world.state.combo >= 2) {
        ctx.save();
        roundRect(ctx, geom.carRight - 96, geom.carTop + 8, 88, 28, 10);
        ctx.fillStyle = 'rgba(234, 88, 12, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('COMBO x' + world.state.combo + '!', geom.carRight - 52, geom.carTop + 22);
        ctx.restore();
      }

      ctx.restore(); // end departX

      // Passengers ON PLATFORM
      for (let i = 0; i < world.passengers.length; i++) {
        const p = world.passengers[i];
        if (p.y > geom.doorY + 4 || p.alighted) {
          drawPassenger(p, world, nowSec);
        }
      }

      // Slingshot trajectory OR direct drag guide line!
      if (world.state.pointerActive && world.state.grabbedId) {
        const gp = world.passengers.find(function (pp) { return pp.id === world.state.grabbedId; });
        if (gp) {
          ctx.save();
          if (world.state.dragMode === 'slingshot') {
            // Pull vector from pointer back to commuter -> launch direction!
            const ldx = gp.x - world.state.pointerX;
            const ldy = gp.y - world.state.pointerY;
            const dist = Math.hypot(ldx, ldy);
            const power = Math.min(1, dist / 115);

            // Elastic band behind commuter
            ctx.strokeStyle = power > 0.7 ? '#ef4444' : '#facc15';
            ctx.lineWidth = 3 + power * 3;
            ctx.beginPath();
            ctx.moveTo(gp.x, gp.y);
            ctx.lineTo(world.state.pointerX, world.state.pointerY);
            ctx.stroke();

            // Dotted forward launch trajectory preview into the train car!
            if (dist > 14) {
              const ux = ldx / dist;
              const uy = ldy / dist;
              const previewLen = 70 + power * 185;
              ctx.strokeStyle = power > 0.7 ? 'rgba(239, 68, 68, 0.9)' : 'rgba(56, 189, 248, 0.9)';
              ctx.lineWidth = 3.5;
              ctx.setLineDash([8, 6]);
              ctx.beginPath();
              ctx.moveTo(gp.x, gp.y);
              ctx.lineTo(gp.x + ux * previewLen, gp.y + uy * previewLen);
              ctx.stroke();
              ctx.setLineDash([]);

              // Arrowhead
              const ax = gp.x + ux * previewLen;
              const ay = gp.y + uy * previewLen;
              const aAng = Math.atan2(uy, ux);
              ctx.fillStyle = power > 0.7 ? '#ef4444' : '#38bdf8';
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(ax - Math.cos(aAng - 0.5) * 14, ay - Math.sin(aAng - 0.5) * 14);
              ctx.lineTo(ax - Math.cos(aAng + 0.5) * 14, ay - Math.sin(aAng + 0.5) * 14);
              ctx.closePath();
              ctx.fill();
            }
          } else {
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(gp.x, gp.y);
            ctx.lineTo(world.state.pointerX, world.state.pointerY);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }
      }

      // Push waves
      world.pushWaves.forEach(function (pw) {
        const a = pw.life / pw.maxLife;
        const ang = Math.atan2(pw.uy, pw.ux);
        ctx.save();
        ctx.translate(pw.x, pw.y);
        ctx.rotate(ang);
        ctx.strokeStyle = pw.isFever
          ? 'rgba(250, 204, 21, ' + a * 0.95 + ')'
          : 'rgba(255, 255, 255, ' + a * 0.85 + ')';
        ctx.lineWidth = pw.isFever ? 6 : 4;
        ctx.beginPath();
        ctx.arc(0, 0, (pw.r || 26) + (1 - a) * 28, -0.75, 0.75);
        ctx.stroke();
        ctx.restore();
      });

      // Particles
      world.particles.forEach(function (pt) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Speech bubbles
      world.bubbles.forEach(function (b) {
        const alpha = Math.min(1, b.life * 2.2);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '700 11px "PingFang SC", sans-serif';
        const tw = ctx.measureText(b.text).width + 16;
        const bx = Math.max(14, Math.min(W - tw - 14, b.x - tw * 0.5));
        const by = Math.max(118, b.y - 20);
        roundRect(ctx, bx, by, tw, 22, 9);
        ctx.fillStyle = b.color || '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.text, bx + tw * 0.5, by + 11);
        ctx.restore();
      });

      // Floating Score / Action Popups!
      world.floatTexts.forEach(function (ft) {
        const a = Math.min(1, ft.life / (ft.maxLife * 0.6));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '900 ' + ft.size + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#0f172a';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });

      ctx.restore(); // end shake

      // 3. TOP HUD (Safe-area aware!)
      const hudTop = Math.max(10, gameState.safeTop);
      ctx.save();
      roundRect(ctx, 10, hudTop, W - 20, 106, 14);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.fill();
      ctx.strokeStyle = gameState.rescueMode ? '#ef4444' : isFever ? '#facc15' : '#334155';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      drawButton(buttons.backBtn, '‹ 菜单', { bg: '#1e293b', border: '#475569', fontSize: 11, radius: 8 });
      drawButton(buttons.restartBtn, '重来', { bg: '#1e293b', border: '#475569', fontSize: 11, radius: 8 });
      drawButton(buttons.soundBtn, gameState.soundOn ? '🔊' : '🔇', { bg: '#1e293b', border: '#475569', fontSize: 12, radius: 8 });

      // Hearts (3防夹准点生命值) & Campaign step
      let heartsStr = '';
      for (let h = 0; h < gameState.maxLives; h++) {
        heartsStr += h < gameState.lives ? '❤️' : '🖤';
      }
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(heartsStr, 184, hudTop + 20);

      // Station name + Score
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 14px "PingFang SC", sans-serif';
      const stepPrefix = gameState.mode === 'campaign' ? '[' + (gameState.stationIdx + 1) + '/8] ' : '';
      ctx.fillText(stepPrefix + lv.city + '·' + lv.station, 20, hudTop + 48);

      // Goals line
      const inOk = counts.insideTotal >= counts.targetTotalInside;
      const outOk = counts.alightedCount >= lv.targetOut;
      ctx.fillStyle = inOk && outOk ? '#4ade80' : '#facc15';
      ctx.font = '800 12px "PingFang SC", sans-serif';
      ctx.fillText(
        '上车 ' + counts.netBoarded + '/' + counts.targetIn +
          (lv.targetOut > 0 ? '  下车 ' + counts.alightedCount + '/' + lv.targetOut : '') +
          '  ·  ' + (gameState.runScore + world.stats.score) + '分',
        20,
        hudTop + 70
      );

      // FEVER Gauge Bar
      const barX = 20;
      const barY = hudTop + 86;
      const barW = 248;
      roundRect(ctx, barX, barY, barW, 11, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      const fillW = Math.max(0, Math.min(barW, (world.state.fever / 100) * barW));
      if (fillW > 2) {
        roundRect(ctx, barX, barY, fillW, 11, 6);
        const fg = ctx.createLinearGradient(barX, barY, barX + barW, barY);
        fg.addColorStop(0, '#f97316');
        fg.addColorStop(1, '#facc15');
        ctx.fillStyle = fg;
        ctx.fill();
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 8.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isFever ? '🔥 FEVER 狂热推手开启！' : '🔥 推手狂热槽 ' + Math.round(world.state.fever) + '%', barX + barW * 0.5, barY + 6);

      // Timer box (right)
      const urgent = gameState.timeLeft <= 6 || gameState.rescueMode;
      roundRect(ctx, W - 102, hudTop + 42, 82, 54, 10);
      ctx.fillStyle = urgent ? '#991b1b' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = urgent ? '#f87171' : '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(Math.max(0, gameState.timeLeft).toFixed(1) + 's', W - 61, hudTop + 63);
      ctx.fillStyle = urgent ? '#fecaca' : '#94a3b8';
      ctx.font = '700 10px "PingFang SC", sans-serif';
      ctx.fillText(gameState.rescueMode ? '🚨抢救中' : '拥挤 ' + counts.densityPct + '%', W - 61, hudTop + 84);
      ctx.restore();

      // 4. BOTTOM ACTION BAR
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 764, W, 80);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lv.tip, W * 0.5, 778);

      const ready = counts.goalMet && !world.state.doorClosing;
      drawButton(
        buttons.closeDoorBtn,
        world.state.doorClosing
          ? '🚪 正在关门...'
          : ready
          ? '✅ 目标达成！立即关门发车！'
          : '🚪 关门发车（还差 上' +
            Math.max(0, counts.targetTotalInside - counts.insideTotal) +
            (counts.remainingExit > 0 ? ' 下' + counts.remainingExit : '') +
            '）',
        {
          bg: world.state.doorClosing ? '#475569' : ready ? '#16a34a' : '#2563eb',
          border: ready ? '#86efac' : '#60a5fa',
          fontSize: ready ? 16 : 13,
          radius: 14
        }
      );
      ctx.restore();
    }

    function drawPerkSelect(gameState, buttons, nowSec) {
      ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
      ctx.fillRect(0, 0, W, H);

      const topY = Math.max(54, gameState.safeTop + 18);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 26px "PingFang SC", sans-serif';
      ctx.fillText('✅ 准点发车！', W * 0.5, topY + 18);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 14px "PingFang SC", sans-serif';
      ctx.fillText(
        '车上 ' + gameState.carryCount + ' 人将继续坐往下一站 · 当前 ' + gameState.runScore + ' 分',
        W * 0.5,
        topY + 50
      );

      roundRect(ctx, 44, topY + 70, W - 88, 30, 15);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.fillText('⚡ 选择 1 项早高峰神技（本局持续生效）', W * 0.5, topY + 86);

      // 3 Perk Cards
      buttons.perkBtns.forEach(function (item, idx) {
        const pk = item.perk;
        const b = item.rect;
        const curLv = (gameState.perks && gameState.perks[pk.id]) || 0;
        const hoverGlow = 0.5 + 0.5 * Math.sin(nowSec * 3.5 + idx);

        roundRect(ctx, b.x, b.y, b.w, b.h, 16);
        ctx.fillStyle = '#111827';
        ctx.fill();
        ctx.strokeStyle = pk.color;
        ctx.lineWidth = 2.2 + hoverGlow * 0.8;
        ctx.stroke();

        // Left icon circle
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.arc(b.x + 44, b.y + b.h * 0.5, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '32px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pk.icon, b.x + 44, b.y + b.h * 0.5 + 2);

        // Tag & Level
        roundRect(ctx, b.x + 84, b.y + 14, 62, 20, 6);
        ctx.fillStyle = pk.color;
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 10px "PingFang SC", sans-serif';
        ctx.fillText(pk.tag, b.x + 115, b.y + 24);

        ctx.fillStyle = '#facc15';
        ctx.font = '800 12px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(curLv > 0 ? 'Lv.' + curLv + ' → Lv.' + (curLv + 1) : 'NEW!', b.x + b.w - 16, b.y + 24);

        // Name & desc
        ctx.textAlign = 'left';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '900 18px "PingFang SC", sans-serif';
        ctx.fillText(pk.name, b.x + 84, b.y + 52);

        // Wrap desc nicely across 2 lines if needed
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 12px "PingFang SC", sans-serif';
        const d = pk.desc;
        if (d.length > 18) {
          ctx.fillText(d.slice(0, 18), b.x + 84, b.y + 76);
          ctx.fillText(d.slice(18), b.x + 84, b.y + 94);
        } else {
          ctx.fillText(d, b.x + 84, b.y + 78);
        }
      });

      ctx.restore();
    }

    function drawSettlement(gameState, world, buttons, nowSec) {
      const res = gameState.result;
      const lv = gameState.level;

      ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      roundRect(ctx, 20, 82, W - 40, 668, 18);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
      ctx.fill();
      ctx.strokeStyle = res.win ? '#4ade80' : '#ef4444';
      ctx.lineWidth = 3;
      ctx.stroke();

      // CCTV Header
      if (Math.floor(nowSec * 2) % 2 === 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(42, 108, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('REC  CAM-04  ' + lv.city + '·' + lv.station + '  ' + lv.timeStr, 54, 112);

      // Verdict
      ctx.textAlign = 'center';
      ctx.fillStyle = res.win ? '#4ade80' : '#f87171';
      ctx.font = '900 28px "PingFang SC", sans-serif';
      ctx.fillText(res.headline, W * 0.5, 162);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.fillText(res.reason, W * 0.5, 194);

      // Rank & Total Score Box
      roundRect(ctx, 40, 214, W - 80, 122, 14);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = res.win ? '#facc15' : '#94a3b8';
      ctx.font = '900 54px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(res.rank, 102, 286);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 17px "PingFang SC", sans-serif';
      ctx.fillText(res.title, 152, 248);

      ctx.fillStyle = '#facc15';
      ctx.font = '800 15px "PingFang SC", sans-serif';
      ctx.fillText('总得分：' + res.totalScore + ' 分', 152, 278);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 13px "PingFang SC", sans-serif';
      ctx.fillText('最高密度 ' + res.densityPct + '% · 最高连击 x' + Math.max(1, res.maxCombo), 152, 306);

      // Incident Log
      roundRect(ctx, 40, 352, W - 80, 174, 14);
      ctx.fillStyle = '#0b1220';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.font = '800 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('📋 早高峰站台监控战报', 56, 376);

      const rows = [
        '💺 极限抢座：' + res.runStats.seatsGrabbed + ' 次   💕 搭子贴贴：' + res.runStats.loversMerged + ' 对',
        '🎒 拍瘪双肩包：' + res.runStats.bagsTucked + ' 个   🧄 蒜味压缩：' + res.runStats.garlicBlasts + ' 次',
        '☕ 冰美式翻车：' + res.runStats.spilledCoffees + ' 杯   😵 贴玻璃压脸：' + res.runStats.squishedFaces + ' 张',
        '🚇 闯过站数：' + res.stationsCleared + ' 站'
      ];
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      rows.forEach(function (line, i) {
        ctx.fillText(line, 56, 408 + i * 28);
      });

      if (gameState.shareToast && gameState.shareToastTimer > 0) {
        ctx.fillStyle = '#4ade80';
        ctx.font = '700 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(gameState.shareToast, W * 0.5, 546);
      }

      drawButton(buttons.primaryResultBtn, res.win ? '🔥 再冲一趟早高峰！' : '🔄 不服！重新挑战', {
        bg: res.win ? '#16a34a' : '#dc2626',
        border: res.win ? '#86efac' : '#fca5a5',
        fontSize: 16,
        radius: 14
      });
      drawButton(buttons.shareBtn, '📸 保存/分享监控战报', {
        bg: '#2563eb',
        border: '#93c5fd',
        fontSize: 15,
        radius: 14
      });
      drawButton(buttons.menuResultBtn, '返回主界面', {
        bg: '#1e293b',
        border: '#475569',
        fontSize: 14,
        radius: 12
      });

      ctx.restore();
    }

    return {
      drawMenu: drawMenu,
      drawGameplay: drawGameplay,
      drawPerkSelect: drawPerkSelect,
      drawSettlement: drawSettlement
    };
  }

  const exported = { createRenderer: createRenderer };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.MetroGame = root.MetroGame || {};
    root.MetroGame.Renderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
