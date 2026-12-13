(function (root) {
  'use strict';

  var Math3D = (typeof module !== 'undefined' && module.exports)
    ? require('./math3d.js')
    : root.IronSkies.Math3D;
  var Config = (typeof module !== 'undefined' && module.exports)
    ? require('./config.js')
    : root.IronSkies.Config;

  function roundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r || 8, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.ceil(sec || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  function createHudRenderer() {
    var hitAreas = [];

    function clearHitAreas() {
      hitAreas.length = 0;
    }

    function addHit(id, x, y, w, h, payload) {
      hitAreas.push({ id: id, x: x, y: y, w: w, h: h, payload: payload });
    }

    function hitTest(x, y) {
      for (var i = hitAreas.length - 1; i >= 0; i--) {
        var a = hitAreas[i];
        if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) {
          return a;
        }
      }
      return null;
    }

    function drawButton(ctx, id, x, y, w, h, label, style, payload) {
      var st = style || {};
      var bg = st.bg || 'rgba(15, 23, 42, 0.78)';
      var border = st.border || 'rgba(148, 163, 184, 0.35)';
      var color = st.color || '#F8FAFC';
      var r = st.radius !== undefined ? st.radius : 10;
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = bg;
      ctx.fill();
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = st.borderWidth || 1.2;
        ctx.stroke();
      }
      if (label) {
        ctx.fillStyle = color;
        ctx.font = (st.bold !== false ? '700 ' : '500 ') + (st.fontSize || 13) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
      }
      if (id) addHit(id, x, y, w, h, payload);
    }

    function renderHangar(ctx, w, h, state) {
      clearHitAreas();
      var compact = w < 880 || h < 520;
      var pad = compact ? 12 : 20;
      var leftW = Math.min(compact ? 255 : 335, w * 0.35);
      var rightW = Math.min(compact ? 245 : 315, w * 0.34);

      // Subtle cinematic vignette top/bottom
      var topGrad = ctx.createLinearGradient(0, 0, 0, 90);
      topGrad.addColorStop(0, 'rgba(5, 10, 18, 0.72)');
      topGrad.addColorStop(1, 'rgba(5, 10, 18, 0.0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, 90);

      // --- TOP HEADER ---
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '900 ' + (compact ? 20 : 28) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('铁翼雷霆 3D · 陆空决战', w * 0.5, pad - 2);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 ' + (compact ? 10 : 12) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('IRON SKIES 3D  |  真WebGL 3D 坦克 · 武装直升机 多人实时联机', w * 0.5, pad + (compact ? 24 : 33));

      // --- LEFT PANEL: VEHICLE SELECTION ---
      var panelY = pad + (compact ? 42 : 58);
      var panelH = h - panelY - (compact ? 38 : 48);
      roundRect(ctx, pad, panelY, leftW, panelH, 14);
      ctx.fillStyle = 'rgba(8, 15, 28, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      var lx = pad + 12;
      var ly = panelY + 12;
      var innerW = leftW - 24;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 ' + (compact ? 11 : 13) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('选择出击载具 · 陆战坦克 / 武装直升机', lx, ly);
      ly += compact ? 20 : 24;

      var vList = Config.VEHICLE_LIST;
      var cardH = compact ? 44 : 56;
      var cardGap = compact ? 6 : 8;

      for (var i = 0; i < vList.length; i++) {
        var vid = vList[i];
        var vc = Config.VEHICLES[vid];
        var sel = state.selectedVehicle === vid;
        var isHeli = vc.category === 'heli';
        roundRect(ctx, lx, ly, innerW, cardH, 10);
        ctx.fillStyle = sel
          ? (isHeli ? 'rgba(14, 165, 233, 0.28)' : 'rgba(245, 158, 11, 0.26)')
          : 'rgba(30, 41, 59, 0.58)';
        ctx.fill();
        ctx.strokeStyle = sel
          ? (isHeli ? '#38BDF8' : '#FBBF24')
          : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = sel ? 1.8 : 1;
        ctx.stroke();

        // Badge
        roundRect(ctx, lx + 8, ly + 8, compact ? 40 : 48, cardH - 16, 7);
        ctx.fillStyle = isHeli ? 'rgba(56, 189, 248, 0.22)' : 'rgba(251, 191, 36, 0.22)';
        ctx.fill();
        ctx.fillStyle = isHeli ? '#7DD3FC' : '#FDE68A';
        ctx.font = '800 ' + (compact ? 10 : 11) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isHeli ? '直升机' : '坦克', lx + 8 + (compact ? 20 : 24), ly + cardH * 0.5);

        // Title & Role
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 ' + (compact ? 12 : 14) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(vc.name, lx + (compact ? 56 : 64), ly + (compact ? 7 : 10));
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 ' + (compact ? 9 : 10.5) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(vc.english + '  HP ' + vc.maxHp, lx + (compact ? 56 : 64), ly + (compact ? 24 : 30));

        addHit('select_vehicle', lx, ly, innerW, cardH, vid);
        ly += cardH + cardGap;
      }

      // Selected Vehicle Combat Stats
      var curV = Config.VEHICLES[state.selectedVehicle] || Config.VEHICLES.tank_mbt;
      ly += 4;
      if (ly + 70 < panelY + panelH) {
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 ' + (compact ? 10 : 11) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(curV.role, lx, ly);
        ly += compact ? 16 : 20;

        var statKeys = [
          { k: 'firepower', label: '火力', col: '#F97316' },
          { k: 'armor', label: '装甲', col: '#22C55E' },
          { k: 'speed', label: '机动', col: '#38BDF8' },
          { k: 'antiAir', label: '防空', col: '#EAB308' }
        ];
        for (var si = 0; si < statKeys.length; si++) {
          var sk = statKeys[si];
          var val = curV.stats[sk.k] || 50;
          var barY = ly + si * (compact ? 15 : 19);
          if (barY + 12 > panelY + panelH - 6) break;
          ctx.fillStyle = '#94A3B8';
          ctx.font = '700 ' + (compact ? 10 : 11) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
          ctx.fillText(sk.label, lx, barY);
          var bx = lx + 34;
          var bw = innerW - 64;
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          roundRect(ctx, bx, barY + 3, bw, 6, 3);
          ctx.fill();
          ctx.fillStyle = sk.col;
          roundRect(ctx, bx, barY + 3, bw * (val / 100), 6, 3);
          ctx.fill();
          ctx.fillStyle = '#E2E8F0';
          ctx.textAlign = 'right';
          ctx.fillText(String(val), lx + innerW, barY);
          ctx.textAlign = 'left';
        }
      }

      // --- RIGHT PANEL: BATTLEFIELD, MULTIPLAYER ROOM & DEPLOY ---
      var rx = w - pad - rightW;
      roundRect(ctx, rx, panelY, rightW, panelH, 14);
      ctx.fillStyle = 'rgba(8, 15, 28, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      var rInX = rx + 12;
      var ry = panelY + 12;
      var rInW = rightW - 24;

      // Player Callsign Bar
      ctx.fillStyle = '#38BDF8';
      ctx.font = '800 ' + (compact ? 11 : 12) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('作战指挥室 · 多人联机大厅', rInX, ry);
      drawButton(ctx, 'open_profile_modal', rInX + rInW - 86, ry - 3, 86, 22, '✎ ' + state.playerName.slice(0, 6), {
        bg: 'rgba(51, 65, 85, 0.75)', border: 'rgba(148, 163, 184, 0.4)', fontSize: 10.5, radius: 6
      });
      ry += compact ? 24 : 28;

      // Map Selector (3 pill buttons)
      var mapW = (rInW - 8) / 3;
      var mapNames = { canyon: '落日峡谷', harbor: '钢铁港口', citadel: '废土要塞' };
      for (var mi = 0; mi < Config.MAP_LIST.length; mi++) {
        var mid = Config.MAP_LIST[mi];
        var mSel = state.selectedMap === mid;
        drawButton(ctx, 'select_map', rInX + mi * (mapW + 4), ry, mapW, compact ? 26 : 30, mapNames[mid], {
          bg: mSel ? 'rgba(56, 189, 248, 0.28)' : 'rgba(30, 41, 59, 0.65)',
          border: mSel ? '#38BDF8' : 'rgba(148, 163, 184, 0.24)',
          fontSize: compact ? 10 : 11.5,
          radius: 8
        }, mid);
      }
      ry += compact ? 32 : 38;

      // Mode Selector (Team vs FFA)
      var halfW = (rInW - 6) * 0.5;
      drawButton(ctx, 'select_mode', rInX, ry, halfW, compact ? 24 : 28, '团队陆空决战', {
        bg: state.selectedMode === 'team' ? 'rgba(34, 197, 94, 0.26)' : 'rgba(30, 41, 59, 0.6)',
        border: state.selectedMode === 'team' ? '#4ADE80' : 'rgba(148, 163, 184, 0.24)',
        fontSize: compact ? 10.5 : 11.5, radius: 8
      }, 'team');
      drawButton(ctx, 'select_mode', rInX + halfW + 6, ry, halfW, compact ? 24 : 28, '自由混战 FFA', {
        bg: state.selectedMode === 'ffa' ? 'rgba(249, 115, 22, 0.28)' : 'rgba(30, 41, 59, 0.6)',
        border: state.selectedMode === 'ffa' ? '#FB923C' : 'rgba(148, 163, 184, 0.24)',
        fontSize: compact ? 10.5 : 11.5, radius: 8
      }, 'ffa');
      ry += compact ? 32 : 38;

      // Multiplayer Room View OR Lobby Actions
      var room = state.room;
      if (room) {
        roundRect(ctx, rInX, ry, rInW, compact ? 116 : 165, 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = '#7DD3FC';
        ctx.font = '800 ' + (compact ? 11 : 13) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('房间号: #' + room.code + '  (' + room.players.length + '/' + room.maxPlayers + '人)', rInX + 10, ry + 8);

        // Team switch button & leave button
        drawButton(ctx, 'switch_team', rInX + rInW - 116, ry + 5, 58, 22, state.selectedTeam === 'blue' ? '蓝军⇄' : '红军⇄', {
          bg: state.selectedTeam === 'blue' ? 'rgba(56,189,248,0.28)' : 'rgba(244,63,94,0.28)',
          border: state.selectedTeam === 'blue' ? '#38BDF8' : '#F43F5E',
          fontSize: 10.5, radius: 6
        });
        drawButton(ctx, 'leave_room', rInX + rInW - 52, ry + 5, 44, 22, '退出', {
          bg: 'rgba(100,116,139,0.45)', border: 'rgba(148,163,184,0.35)', fontSize: 10.5, radius: 6
        });

        // Player Roster List
        var maxList = compact ? 3 : 5;
        for (var pi = 0; pi < Math.min(room.players.length, maxList); pi++) {
          var pl = room.players[pi];
          var py = ry + 34 + pi * (compact ? 22 : 24);
          var pvc = Config.VEHICLES[pl.vehicleId] || Config.VEHICLES.tank_mbt;
          ctx.fillStyle = pl.team === 'blue' ? '#38BDF8' : '#FB7185';
          ctx.font = '700 ' + (compact ? 10.5 : 11.5) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
          ctx.fillText((pl.isHost ? '★ ' : '● ') + pl.name, rInX + 10, py);
          ctx.fillStyle = '#CBD5E1';
          ctx.textAlign = 'right';
          ctx.fillText((pvc.category === 'heli' ? '🚁 ' : '🪖 ') + pvc.name.slice(0, 6), rInX + rInW - 10, py);
          ctx.textAlign = 'left';
        }
        ry += compact ? 124 : 174;

        drawButton(ctx, 'start_online_match', rInX, panelY + panelH - (compact ? 42 : 52), rInW, compact ? 34 : 42, '▶ 全员进入 3D 战场', {
          bg: 'linear-gradient', border: '#38BDF8', fontSize: compact ? 13 : 15, radius: 10
        });
        // Re-fill primary CTA gradient nicely
        roundRect(ctx, rInX, panelY + panelH - (compact ? 42 : 52), rInW, compact ? 34 : 42, 10);
        var gBtn = ctx.createLinearGradient(rInX, 0, rInX + rInW, 0);
        gBtn.addColorStop(0, '#0284C7');
        gBtn.addColorStop(1, '#2563EB');
        ctx.fillStyle = gBtn;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 ' + (compact ? 13 : 15) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▶ 全员进入 3D 战场 (' + room.players.length + '人+AI)', rInX + rInW * 0.5, panelY + panelH - (compact ? 25 : 31));
      } else {
        // Network status indicator
        var netConnected = state.netStatus === 'connected';
        ctx.fillStyle = netConnected ? '#4ADE80' : '#94A3B8';
        ctx.font = '600 ' + (compact ? 10 : 11) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(netConnected ? '● 联机服已就绪 (' + state.pingMs + 'ms)' : '○ 联机状态: ' + (state.netDetail || '离线/单人可用'), rInX, ry);
        ry += compact ? 18 : 22;

        // Multiplayer buttons
        var btnH = compact ? 28 : 34;
        drawButton(ctx, 'create_room', rInX, ry, halfW, btnH, '＋ 创建房间', {
          bg: 'rgba(14, 165, 233, 0.24)', border: '#38BDF8', fontSize: compact ? 11 : 12.5, radius: 8
        });
        drawButton(ctx, 'open_join_modal', rInX + halfW + 6, ry, halfW, btnH, '🔑 房号加入', {
          bg: 'rgba(99, 102, 241, 0.24)', border: '#818CF8', fontSize: compact ? 11 : 12.5, radius: 8
        });
        ry += btnH + 6;

        drawButton(ctx, 'quick_match', rInX, ry, halfW, btnH, '⚡ 快速匹配', {
          bg: 'rgba(16, 185, 129, 0.22)', border: '#34D399', fontSize: compact ? 11 : 12.5, radius: 8
        });
        drawButton(ctx, 'local_tab_mp', rInX + halfW + 6, ry, halfW, btnH, '🖥 同机双窗联机', {
          bg: 'rgba(245, 158, 11, 0.22)', border: '#FBBF24', fontSize: compact ? 10.5 : 12, radius: 8
        });
        ry += btnH + 8;

        // Active online rooms preview (if any)
        if (state.roomList && state.roomList.length > 0 && ry + 48 < panelY + panelH - 54) {
          ctx.fillStyle = '#94A3B8';
          ctx.font = '700 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
          ctx.fillText('活跃战区（点击加入）:', rInX, ry);
          ry += 16;
          for (var ri = 0; ri < Math.min(2, state.roomList.length); ri++) {
            var rm = state.roomList[ri];
            drawButton(ctx, 'join_listed_room', rInX, ry, rInW, 24, '#' + rm.code + ' · ' + rm.playerCount + '/' + rm.maxPlayers + '人 · ' + (rm.status === 'playing' ? '激战中' : '等待中'), {
              bg: 'rgba(30, 41, 59, 0.72)', border: 'rgba(56, 189, 248, 0.35)', fontSize: 10.5, radius: 6
            }, rm.code);
            ry += 28;
          }
        }

        // Primary Instant Play Solo + AI CTA
        var ctaH = compact ? 38 : 46;
        var ctaY = panelY + panelH - ctaH - 8;
        roundRect(ctx, rInX, ctaY, rInW, ctaH, 11);
        var grad = ctx.createLinearGradient(rInX, ctaY, rInX + rInW, ctaY);
        grad.addColorStop(0, '#EA580C');
        grad.addColorStop(1, '#E11D48');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 228, 200, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 ' + (compact ? 13.5 : 16) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▶ 立即出击 (单人 4v4 陆空大战)', rInX + rInW * 0.5, ctaY + ctaH * 0.5);
        addHit('start_solo', rInX, ctaY, rInW, ctaH);
      }

      // Bottom Center Control Bar
      ctx.fillStyle = 'rgba(8, 15, 28, 0.65)';
      roundRect(ctx, pad, h - (compact ? 30 : 36), w - pad * 2, compact ? 22 : 26, 8);
      ctx.fill();
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 ' + (compact ? 10 : 11.5) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        state.isTouch
          ? '📱 触控操作：左摇杆驾驶/飞行 · 滑动屏幕瞄准 · 右下角主炮/导弹/机枪/瞄准镜/热诱弹 · 直升机 ▲▼ 升降'
          : '⌨ 桌面操作：WASD 驾驶/飞行 · Space/C 直升机升降 · 鼠标瞄准 · 左键主炮/导弹 · 右键机枪/链炮 · Shift 瞄准镜/热成像 · F 热诱弹/烟幕',
        w * 0.5, h - (compact ? 19 : 23)
      );

      // Callsign picker. Drawn last so its buttons win hit-testing.
      if (state.modal === 'profile') {
        ctx.fillStyle = 'rgba(2, 6, 14, 0.62)';
        ctx.fillRect(0, 0, w, h);
        addHit('modal_blocker', 0, 0, w, h);

        var names = state.namePresets || ['铁穹指挥官', '雷霆驾驶员', '苍穹鹰眼', '沙漠狂鲨'];
        var mw = Math.min(420, w - 36);
        var mh = 86 + names.length * 40;
        var mx = (w - mw) * 0.5;
        var my = Math.max(16, (h - mh) * 0.5);
        roundRect(ctx, mx, my, mw, mh, 14);
        ctx.fillStyle = 'rgba(8, 15, 28, 0.96)';
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 16px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('选择你的呼号', w * 0.5, my + 16);
        for (var ni = 0; ni < names.length; ni++) {
          var selName = state.playerName === names[ni];
          drawButton(ctx, 'profile_pick', mx + 18, my + 48 + ni * 40, mw - 36, 32, names[ni], {
            bg: selName ? 'rgba(56, 189, 248, 0.32)' : 'rgba(30, 41, 59, 0.85)',
            border: selName ? '#38BDF8' : 'rgba(148,163,184,0.3)',
            fontSize: 13,
            radius: 8
          }, names[ni]);
        }
        drawButton(ctx, 'profile_custom', mx + 18, my + mh - 52, (mw - 48) * 0.5, 34, '自定义输入', {
          bg: 'rgba(14, 165, 233, 0.35)', border: '#38BDF8', fontSize: 13, radius: 8
        });
        drawButton(ctx, 'close_modal', mx + mw * 0.5 + 6, my + mh - 52, (mw - 48) * 0.5, 34, '关闭', {
          fontSize: 13, radius: 8
        });
      }

      // Toast notice
      if (state.toast && state.toastTimer > 0) {
        var tw = Math.min(360, w - 40);
        roundRect(ctx, (w - tw) * 0.5, panelY + 8, tw, 32, 8);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 12.5px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.toast, w * 0.5, panelY + 24);
      }
    }

    function drawMinimap(ctx, x, y, radius, sim, local, viewYaw) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6, 16, 20, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.clip();

      // Radar range rings & crosshairs
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.35, 0, Math.PI * 2);
      ctx.arc(x, y, radius * 0.7, 0, Math.PI * 2);
      ctx.moveTo(x - radius, y); ctx.lineTo(x + radius, y);
      ctx.moveTo(x, y - radius); ctx.lineTo(x, y + radius);
      ctx.stroke();

      // View cone wedge pointing UP
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, radius, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
      ctx.closePath();
      ctx.fill();

      var radarRange = 220;
      var scale = radius / radarRange;
      var cosY = Math.cos(viewYaw);
      var sinY = Math.sin(viewYaw);

      function toRadar(wx, wz) {
        var dx = wx - local.x;
        var dz = wz - local.z;
        // Forward (sinY, cosY) maps to UP (-y on radar); Right (-cosY, sinY) maps to RIGHT (+x on radar)
        var fwd = dx * sinY + dz * cosY;
        var right = -dx * cosY + dz * sinY;
        return { rx: x + right * scale, ry: y - fwd * scale };
      }

      // Buildings on radar
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      var blds = sim.terrain.buildings;
      for (var bi = 0; bi < blds.length; bi++) {
        var b = blds[bi];
        var rp = toRadar(b.x, b.z);
        if ((rp.rx - x) * (rp.rx - x) + (rp.ry - y) * (rp.ry - y) > radius * radius) continue;
        ctx.fillRect(rp.rx - 2, rp.ry - 2, 4, 4);
      }

      // Supply Crates
      for (var ci = 0; ci < sim.crates.length; ci++) {
        var cr = sim.crates[ci];
        if (!cr.active) continue;
        var cp = toRadar(cr.x, cr.z);
        ctx.fillStyle = '#4ADE80';
        ctx.fillRect(cp.rx - 2.5, cp.ry - 2.5, 5, 5);
      }

      // Vehicles
      for (var i = 0; i < sim.units.length; i++) {
        var u = sim.units[i];
        if (!u.alive || u.id === local.id) continue;
        var up = toRadar(u.x, u.z);
        var distSq = (up.rx - x) * (up.rx - x) + (up.ry - y) * (up.ry - y);
        if (distSq > (radius - 4) * (radius - 4)) {
          var d = Math.sqrt(distSq);
          up.rx = x + ((up.rx - x) / d) * (radius - 4);
          up.ry = y + ((up.ry - y) / d) * (radius - 4);
        }
        var hostile = sim.isHostile(local, u);
        ctx.fillStyle = hostile ? '#F43F5E' : '#38BDF8';
        if (u.category === 'heli') {
          // Diamond/triangle for Helicopter
          ctx.beginPath();
          ctx.moveTo(up.rx, up.ry - 4.5);
          ctx.lineTo(up.rx + 4, up.ry);
          ctx.lineTo(up.rx, up.ry + 4.5);
          ctx.lineTo(up.rx - 4, up.ry);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(up.rx - 3, up.ry - 3, 6, 6);
        }
      }

      // Player triangle at center
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 4.5, y + 4.5);
      ctx.lineTo(x - 4.5, y + 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawWeaponReticle(ctx, w, h, local, state, vpMat, sim) {
      var cx = w * 0.5;
      var cy = h * 0.5;
      var zoomed = !!state.zoomed;

      if (zoomed && local.category === 'tank') {
        // Authentic 120mm Tank Optical Sniper Scope Vignette!
        var rad = Math.min(w, h) * 0.44;
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 12, 0.86)';
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.arc(cx, cy, rad, 0, Math.PI * 2, true);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();

        // Mil-dot rangefinder crosshairs
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - rad, cy); ctx.lineTo(cx - 12, cy);
        ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + rad, cy);
        ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy - 12);
        ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + rad);
        for (var t = 1; t <= 4; t++) {
          ctx.moveTo(cx - 8 + t, cy + t * 24); ctx.lineTo(cx + 8 - t, cy + t * 24);
          ctx.moveTo(cx - t * 30, cy - 5); ctx.lineTo(cx - t * 30, cy + 5);
          ctx.moveTo(cx + t * 30, cy - 5); ctx.lineTo(cx + t * 30, cy + 5);
        }
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.font = '700 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('OPTIC 3.2X  RANGE ' + Math.round(state.aimDist || 120) + 'm', cx + 22, cy + rad - 28);
        ctx.restore();
      } else if (local.category === 'heli') {
        // Fighter/Gunship Green Phosphor Artificial Horizon + Altitude & Airspeed Tapes!
        var hudCol = zoomed ? 'rgba(134, 239, 172, 0.92)' : 'rgba(74, 222, 128, 0.78)';
        ctx.save();
        ctx.strokeStyle = hudCol;
        ctx.fillStyle = hudCol;
        ctx.lineWidth = 1.4;

        // Artificial horizon pitch ladder
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-local.roll * 0.7);
        var pitchPx = local.pitch * 180;
        for (var p = -2; p <= 2; p++) {
          var py = pitchPx + p * 32;
          var len = p === 0 ? 52 : 28;
          ctx.beginPath();
          ctx.moveTo(-len - 22, py); ctx.lineTo(-22, py);
          ctx.moveTo(22, py); ctx.lineTo(len + 22, py);
          ctx.stroke();
        }
        ctx.restore();

        // Speed & Altitude Tapes
        var tapeOff = Math.min(180, w * 0.22);
        var spdKmh = Math.round(local.speed * 3.6);
        var altAgl = Math.max(0, Math.round(local.y - sim.terrain.getHeight(local.x, local.z)));
        ctx.font = '700 11.5px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('SPD ' + spdKmh, cx - tapeOff, cy - 4);
        ctx.fillRect(cx - tapeOff + 6, cy - 38, 2, 76);
        ctx.textAlign = 'left';
        ctx.fillText('ALT ' + altAgl + 'm', cx + tapeOff, cy - 4);
        ctx.fillRect(cx + tapeOff - 8, cy - 38, 2, 76);
        if (zoomed) {
          ctx.textAlign = 'center';
          ctx.fillText('FLIR THERMAL 2.6X', cx, cy + Math.min(140, h * 0.28));
          ctx.strokeRect(cx - 110, cy - 75, 220, 150);
        }
        ctx.restore();
      }

      // Primary Crosshair
      ctx.save();
      ctx.strokeStyle = local.category === 'heli' ? '#4ADE80' : 'rgba(248, 250, 252, 0.92)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 8, cy);
      ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 20, cy);
      ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy - 8);
      ctx.moveTo(cx, cy + 8); ctx.lineTo(cx, cy + 20);
      ctx.stroke();

      // Tank actual turret barrel lag circle (projects where the cannon barrel is truly pointing!)
      if (local.category === 'tank' && vpMat && state.barrelAimWorld) {
        var bp = Math3D.projectToScreen(vpMat, state.barrelAimWorld, w, h);
        if (bp.inFront) {
          ctx.strokeStyle = local.primaryCd <= 0 ? 'rgba(251, 191, 36, 0.92)' : 'rgba(248, 113, 113, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, 13, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Hit Confirmation Marker X
      var hm = sim.getHitMarker();
      if (hm.timer > 0) {
        ctx.strokeStyle = hm.kill ? '#F43F5E' : '#FFFFFF';
        ctx.lineWidth = hm.kill ? 2.8 : 2.0;
        var s = hm.kill ? 14 : 10;
        ctx.beginPath();
        ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx - 4, cy - 4);
        ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx + 4, cy - 4);
        ctx.moveTo(cx - s, cy + s); ctx.lineTo(cx - 4, cy + 4);
        ctx.moveTo(cx + s, cy + s); ctx.lineTo(cx + 4, cy + 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    function renderBattle(ctx, w, h, state) {
      clearHitAreas();
      var sim = state.sim;
      var local = sim.getLocalUnit();
      if (!local) return;
      var vpMat = state.vpMat;
      var compact = w < 860 || h < 500;

      // Damage red vignette flash
      var df = sim.getDamageFlash();
      if (df.timer > 0) {
        var alpha = Math.min(0.45, df.timer * 1.1);
        ctx.fillStyle = 'rgba(225, 29, 72, ' + (alpha * 0.55) + ')';
        ctx.fillRect(0, 0, w, 26);
        ctx.fillRect(0, h - 26, w, 26);
        ctx.fillRect(0, 0, 26, h);
        ctx.fillRect(w - 26, 0, 26, h);
      }

      // 1. 3D-Projected Target Markers & Lock-On Diamond
      if (vpMat) {
        for (var i = 0; i < sim.units.length; i++) {
          var u = sim.units[i];
          if (!u.alive || u.id === local.id) continue;
          var dist = Math3D.v3Dist(local, u);
          if (dist > 340) continue;
          var proj = Math3D.projectToScreen(vpMat, { x: u.x, y: u.y + (u.category === 'heli' ? 3.5 : 3.8), z: u.z }, w, h);
          var hostile = sim.isHostile(local, u);

          if (proj.onScreen) {
            var col = hostile ? '#F43F5E' : '#38BDF8';
            var isLockTgt = local.lockTargetId === u.id && local.lockProgress > 0.05;
            // Diamond marker
            ctx.strokeStyle = col;
            ctx.lineWidth = hostile ? 1.8 : 1.4;
            ctx.beginPath();
            ctx.moveTo(proj.x, proj.y - 7);
            ctx.lineTo(proj.x + 6, proj.y);
            ctx.lineTo(proj.x, proj.y + 7);
            ctx.lineTo(proj.x - 6, proj.y);
            ctx.closePath();
            ctx.stroke();

            // Name + Distance + micro HP bar
            if (dist < 260 || isLockTgt) {
              ctx.fillStyle = col;
              ctx.font = '700 10.5px "PingFang SC","Microsoft YaHei",sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.fillText((u.category === 'heli' ? '🚁' : '🪖') + u.name + ' ' + Math.round(dist) + 'm', proj.x, proj.y - 12);

              var bw = 36;
              ctx.fillStyle = 'rgba(0,0,0,0.6)';
              ctx.fillRect(proj.x - bw * 0.5, proj.y - 11, bw, 3.5);
              ctx.fillStyle = hostile ? '#FB7185' : '#38BDF8';
              ctx.fillRect(proj.x - bw * 0.5, proj.y - 11, bw * Math3D.clamp(u.hp / u.maxHp, 0, 1), 3.5);
            }

            // Missile Lock-On Contracting Box
            if (isLockTgt) {
              var locked = local.lockProgress >= 0.96;
              var boxR = Math3D.lerp(42, 18, local.lockProgress);
              ctx.strokeStyle = locked ? '#EF4444' : '#FACC15';
              ctx.lineWidth = locked ? 2.4 : 1.8;
              ctx.strokeRect(proj.x - boxR, proj.y - boxR, boxR * 2, boxR * 2);
              ctx.fillStyle = locked ? '#EF4444' : '#FACC15';
              ctx.font = '900 11px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'top';
              ctx.fillText(locked ? 'LOCKED 锁定!' : 'LOCK ' + Math.round(local.lockProgress * 100) + '%', proj.x, proj.y + boxR + 4);
            }
          } else if (hostile && dist < 190) {
            // Edge directional indicator for close off-screen enemies
            var ex = Math3D.clamp(proj.x, 26, w - 26);
            var ey = Math3D.clamp(proj.y, 44, h - 44);
            ctx.fillStyle = 'rgba(244, 63, 94, 0.78)';
            ctx.beginPath();
            ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 2. Center Reticle / Scope / Helicopter HUD
      if (local.alive) {
        drawWeaponReticle(ctx, w, h, local, state, vpMat, sim);
      }

      // 3. Incoming Missile RWR Warning Banner
      if (local.alive && local.incomingWarning) {
        var blink = (Math.floor(sim.getElapsed() * 10) & 1) === 0;
        if (blink) {
          roundRect(ctx, w * 0.5 - 125, h * 0.22, 250, 32, 8);
          ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '900 13px "PingFang SC","Microsoft YaHei",sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('⚠ 导弹来袭！快按 [F/干扰弹] 规避', w * 0.5, h * 0.22 + 16);
        }
      }

      // 4. Top-Left Tactical Radar Minimap
      var radarR = compact ? 44 : 58;
      drawMinimap(ctx, radarR + 14, radarR + 14, radarR, sim, local, state.cameraYaw);

      // 5. Top-Center Scoreboard + Compass + Match Timer
      var sbW = compact ? 236 : 290;
      roundRect(ctx, (w - sbW) * 0.5, 10, sbW, 38, 10);
      ctx.fillStyle = 'rgba(8, 15, 28, 0.75)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.textBaseline = 'middle';
      if (sim.mode === 'team') {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#38BDF8';
        ctx.font = '900 ' + (compact ? 14 : 16) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('蓝军 ' + sim.scores.blue, w * 0.5 - 38, 29);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#FB7185';
        ctx.fillText(sim.scores.red + ' 红军', w * 0.5 + 38, 29);
      } else {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FACC15';
        ctx.font = '800 13px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('击杀 ' + local.kills, w * 0.5 - 38, 29);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('目标 ' + Config.MATCH_CONFIG.scoreLimitFFA, w * 0.5 + 38, 29);
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 13px monospace';
      ctx.fillText(formatTime(sim.getMatchTime()), w * 0.5, 29);

      // Online room badge underneath scoreboard
      if (state.room) {
        ctx.fillStyle = '#7DD3FC';
        ctx.font = '700 10px monospace';
        ctx.fillText('ROOM #' + state.room.code + '  ' + state.room.players.length + 'P  ' + state.pingMs + 'ms', w * 0.5, 57);
      }

      // 6. Top-Right Utility Buttons + Kill Feed
      var btnY = 10;
      var btnW = compact ? 52 : 62;
      drawButton(ctx, 'btn_menu', w - 12 - btnW, btnY, btnW, 28, '机库', { fontSize: 11, radius: 7 });
      drawButton(ctx, 'btn_mute', w - 18 - btnW * 2, btnY, btnW, 28, state.muted ? '🔇静音' : '🔊音效', { fontSize: 11, radius: 7 });
      drawButton(ctx, 'btn_switch_veh', w - 24 - btnW * 3, btnY, btnW + 8, 28, '换载具', {
        bg: 'rgba(245, 158, 11, 0.25)', border: '#FBBF24', fontSize: 11, radius: 7
      });

      // Kill feed entries
      for (var kf = 0; kf < Math.min(4, sim.killFeed.length); kf++) {
        var k = sim.killFeed[kf];
        var ky = 48 + kf * 20;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.font = '700 11px "PingFang SC","Microsoft YaHei",sans-serif';
        var txt = k.killerName + ' [' + (k.killerCategory === 'heli' ? '🚁' : '🪖') + '] 击毁 ' + k.victimName;
        var tw2 = ctx.measureText(txt).width + 14;
        roundRect(ctx, w - 12 - tw2, ky, tw2, 17, 4);
        ctx.fillStyle = 'rgba(8, 15, 28, 0.65)';
        ctx.fill();
        ctx.fillStyle = k.killerTeam === 'blue' ? '#7DD3FC' : '#FDA4AF';
        ctx.fillText(txt, w - 18, ky + 3);
      }

      // 7. Bottom-Center Armor/HP & Weapons Telemetry Dock
      var dockW = Math.min(compact ? 290 : 390, w - (state.showTouch ? 340 : 40));
      var dockH = compact ? 64 : 74;
      var dockX = (w - dockW) * 0.5;
      var dockY = h - dockH - 10;

      roundRect(ctx, dockX, dockY, dockW, dockH, 12);
      ctx.fillStyle = 'rgba(8, 15, 28, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // HP Bar
      var hpFrac = Math3D.clamp(local.hp / local.maxHp, 0, 1);
      var hpX = dockX + 12;
      var hpY = dockY + 10;
      var hpW = dockW - 24;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      roundRect(ctx, hpX, hpY, hpW, 12, 6);
      ctx.fill();
      ctx.fillStyle = hpFrac > 0.45 ? '#22C55E' : hpFrac > 0.22 ? '#F59E0B' : '#EF4444';
      roundRect(ctx, hpX, hpY, hpW * hpFrac, 12, 6);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 10px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(local.cfg.name + '  HP ' + Math.ceil(local.hp) + '/' + local.maxHp, hpX + 6, hpY + 6.5);
      ctx.textAlign = 'right';
      var tel = local.category === 'heli'
        ? (Math.round(local.speed * 3.6) + 'km/h  ALT ' + Math.max(0, Math.round(local.y - sim.terrain.getHeight(local.x, local.z))) + 'm')
        : (Math.round(Math.abs(local.speed) * 3.6) + 'km/h');
      ctx.fillText(tel, hpX + hpW - 6, hpY + 6.5);

      // 3 Weapon / Countermeasure Cooldown Slots
      var slotW = (hpW - 12) / 3;
      var slotY = dockY + 28;
      var slotH = dockH - 36;
      var slots = [
        {
          label: local.cfg.primary.name.slice(0, 7),
          key: '左键',
          ready: local.primaryCd <= 0.01,
          frac: 1 - Math3D.clamp(local.primaryCd / local.cfg.primary.cooldown, 0, 1),
          col: '#F97316'
        },
        {
          label: local.cfg.secondary.name.slice(0, 7),
          key: '右键',
          ready: !local.overheated && local.secondaryCd <= 0.01,
          frac: local.cfg.secondary.heatPerShot ? (1 - local.secondaryHeat) : (1 - Math3D.clamp(local.secondaryCd / local.cfg.secondary.cooldown, 0, 1)),
          col: local.overheated ? '#EF4444' : '#38BDF8'
        },
        {
          label: local.cfg.countermeasure.name.slice(0, 6),
          key: 'F键',
          ready: local.cmCd <= 0.01,
          frac: 1 - Math3D.clamp(local.cmCd / local.cfg.countermeasure.cooldown, 0, 1),
          col: '#4ADE80'
        }
      ];
      for (var sl = 0; sl < 3; sl++) {
        var sObj = slots[sl];
        var sx = hpX + sl * (slotW + 6);
        roundRect(ctx, sx, slotY, slotW, slotH, 6);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
        ctx.fill();
        ctx.fillStyle = sObj.col;
        ctx.globalAlpha = sObj.ready ? 0.34 : 0.16;
        roundRect(ctx, sx, slotY, slotW * sObj.frac, slotH, 6);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = sObj.ready ? sObj.col : 'rgba(148,163,184,0.22)';
        ctx.lineWidth = 1;
        roundRect(ctx, sx, slotY, slotW, slotH, 6);
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 ' + (compact ? 9.5 : 10.5) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sObj.label, sx + slotW * 0.5, slotY + slotH * 0.38);
        ctx.fillStyle = sObj.ready ? '#CBD5E1' : '#94A3B8';
        ctx.font = '600 9px monospace';
        ctx.fillText(sObj.ready ? ('就绪 [' + sObj.key + ']') : '装填中', sx + slotW * 0.5, slotY + slotH * 0.74);
      }

      // 8. Virtual Dual-Stick & Tactical Action Touch Controls (Mobile / WeChat Mini Program)
      if (state.showTouch && local.alive) {
        var stickR = compact ? 52 : 62;
        var stickX = stickR + 22;
        var stickY = h - stickR - 22;
        ctx.beginPath();
        ctx.arc(stickX, stickY, stickR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();

        var jx = stickX + (state.joyX || 0) * (stickR * 0.62);
        var jy = stickY - (state.joyY || 0) * (stickR * 0.62);
        ctx.beginPath();
        ctx.arc(jx, jy, stickR * 0.38, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.fill();

        // Right-side thumb combat buttons
        var fR = compact ? 34 : 40;
        var fireX = w - fR - 22;
        var fireY = h - fR - 24;
        // Primary Fire
        ctx.beginPath();
        ctx.arc(fireX, fireY, fR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.fill();
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = '900 13px "PingFang SC",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(local.category === 'heli' ? '导弹' : '主炮', fireX, fireY);
        addHit('touch_primary', fireX - fR, fireY - fR, fR * 2, fR * 2);

        // Secondary MG / Chain Gun
        var mgX = fireX - fR * 2.15;
        var mgY = fireY + 8;
        var sR = compact ? 27 : 31;
        ctx.beginPath();
        ctx.arc(mgX, mgY, sR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.68)';
        ctx.fill();
        ctx.strokeStyle = '#7DD3FC';
        ctx.stroke();
        ctx.fillStyle = '#FFF';
        ctx.font = '800 11.5px "PingFang SC",sans-serif';
        ctx.fillText(local.category === 'heli' ? '链炮' : '机枪', mgX, mgY);
        addHit('touch_secondary', mgX - sR, mgY - sR, sR * 2, sR * 2);

        // Flare / Smoke
        var flX = fireX - fR * 1.45;
        var flY = fireY - fR * 1.65;
        drawButton(ctx, 'touch_flare', flX - 28, flY - 18, 56, 36, local.category === 'heli' ? '热诱弹' : '烟幕', {
          bg: 'rgba(34, 197, 94, 0.55)', border: '#86EFAC', fontSize: 11, radius: 18
        });

        // Zoom / FLIR
        var zmX = fireX + 4;
        var zmY = fireY - fR * 2.1;
        drawButton(ctx, 'touch_zoom', zmX - 28, zmY - 18, 56, 36, state.zoomed ? '退出镜' : (local.category === 'heli' ? '热成像' : '瞄准镜'), {
          bg: state.zoomed ? 'rgba(250, 204, 21, 0.55)' : 'rgba(51, 65, 85, 0.7)', border: '#FDE047', fontSize: 11, radius: 18
        });

        // Helicopter Vertical Climb / Descend Buttons
        if (local.category === 'heli') {
          drawButton(ctx, 'touch_climb_up', stickX + stickR + 14, stickY - 46, 44, 40, '▲ 升', {
            bg: 'rgba(56, 189, 248, 0.42)', border: '#7DD3FC', fontSize: 11.5, radius: 10
          });
          drawButton(ctx, 'touch_climb_dn', stickX + stickR + 14, stickY + 4, 44, 40, '▼ 降', {
            bg: 'rgba(56, 189, 248, 0.42)', border: '#7DD3FC', fontSize: 11.5, radius: 10
          });
        }
      }

      // 9. Respawn / Quick Vehicle Switch Overlay
      if (!local.alive || state.showVehicleSwitcher) {
        var boxW = Math.min(540, w - 32);
        var boxH = 152;
        var bx = (w - boxW) * 0.5;
        var by = (h - boxH) * 0.5;
        roundRect(ctx, bx, by, boxW, boxH, 14);
        ctx.fillStyle = 'rgba(8, 15, 28, 0.88)';
        ctx.fill();
        ctx.strokeStyle = local.alive ? '#FBBF24' : '#F43F5E';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '900 15px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(
          local.alive
            ? '切换出击载具（立即重新部署）'
            : ('载具已被摧毁 · ' + Math.max(0, local.respawnTimer).toFixed(1) + 's 后重新部署（可切换坦克/直升机）'),
          w * 0.5, by + 14
        );

        var cw = (boxW - 44) / 4;
        for (var vi = 0; vi < Config.VEHICLE_LIST.length; vi++) {
          var vId = Config.VEHICLE_LIST[vi];
          var vc2 = Config.VEHICLES[vId];
          var activeV = (local.pendingVehicleId || local.vehicleId) === vId;
          var cx2 = bx + 12 + vi * (cw + 6.6);
          drawButton(ctx, 'respawn_pick_vehicle', cx2, by + 48, cw, 62, '', {
            bg: activeV ? 'rgba(56, 189, 248, 0.30)' : 'rgba(30, 41, 59, 0.72)',
            border: activeV ? '#38BDF8' : 'rgba(148,163,184,0.28)', radius: 9
          }, vId);
          ctx.fillStyle = vc2.category === 'heli' ? '#7DD3FC' : '#FDE68A';
          ctx.font = '800 11px "PingFang SC",sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(vc2.category === 'heli' ? '🚁 直升机' : '🪖 坦克', cx2 + cw * 0.5, by + 56);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = '700 11px "PingFang SC",sans-serif';
          ctx.fillText(vc2.name.slice(0, 6), cx2 + cw * 0.5, by + 76);
        }

        if (local.alive) {
          drawButton(ctx, 'close_vehicle_switcher', w * 0.5 - 55, by + 118, 110, 26, '取消', { fontSize: 12, radius: 7 });
        }
      }

      // 10. End of Match Scoreboard Overlay
      if (sim.isMatchEnded()) {
        ctx.fillStyle = 'rgba(2, 6, 14, 0.72)';
        ctx.fillRect(0, 0, w, h);
        var mw = Math.min(520, w - 32);
        var mh = Math.min(360, h - 40);
        var mx = (w - mw) * 0.5;
        var my = (h - mh) * 0.5;
        roundRect(ctx, mx, my, mw, mh, 16);
        ctx.fillStyle = 'rgba(10, 18, 34, 0.94)';
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        var won = (sim.mode === 'team' && sim.getWinner() === local.team) || (sim.mode === 'ffa' && sim.getWinner() === local.id);
        ctx.fillStyle = won ? '#4ADE80' : sim.getWinner() === 'draw' ? '#FACC15' : '#FB7185';
        ctx.font = '900 24px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(won ? '🏆 战役胜利 VICTORY' : sim.getWinner() === 'draw' ? '⚔ 势均力敌 DRAW' : '💥 战线失守 DEFEAT', w * 0.5, my + 18);

        // Top players sorted by kills
        var sorted = sim.units.slice().sort(function (a, b) { return b.kills - a.kills || a.deaths - b.deaths; });
        var rowY = my + 60;
        ctx.font = '700 11.5px "PingFang SC",sans-serif';
        for (var r = 0; r < Math.min(6, sorted.length); r++) {
          var su = sorted[r];
          roundRect(ctx, mx + 18, rowY, mw - 36, 30, 6);
          ctx.fillStyle = su.isLocal ? 'rgba(56, 189, 248, 0.24)' : 'rgba(30, 41, 59, 0.65)';
          ctx.fill();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = su.team === 'blue' ? '#7DD3FC' : '#FDA4AF';
          ctx.fillText((r + 1) + '. ' + (su.category === 'heli' ? '🚁 ' : '🪖 ') + su.name, mx + 28, rowY + 15);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText('击杀 ' + su.kills + '  阵亡 ' + su.deaths + '  得分 ' + su.score, mx + mw - 28, rowY + 15);
          rowY += 35;
        }

        drawButton(ctx, 'btn_rematch', mx + 24, my + mh - 52, (mw - 60) * 0.5, 38, '▶ 再来一局', {
          bg: 'rgba(14, 165, 233, 0.85)', border: '#7DD3FC', fontSize: 14, radius: 10
        });
        drawButton(ctx, 'btn_menu', mx + mw * 0.5 + 6, my + mh - 52, (mw - 60) * 0.5, 38, '返回机库', {
          bg: 'rgba(51, 65, 85, 0.85)', border: 'rgba(148,163,184,0.45)', fontSize: 14, radius: 10
        });
      }

      // Pointer-Lock Prompt (subtle hint on desktop if not locked yet)
      if (!state.showTouch && !state.pointerLocked && local.alive && !sim.isMatchEnded() && !state.showVehicleSwitcher) {
        ctx.fillStyle = 'rgba(8, 15, 28, 0.58)';
        roundRect(ctx, w * 0.5 - 155, h - dockH - 42, 310, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 11px "PingFang SC",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('提示：点击战场锁定鼠标瞄准（或按住拖动），ESC 释放鼠标', w * 0.5, h - dockH - 30);
      }
    }

    return {
      renderHangar: renderHangar,
      renderBattle: renderBattle,
      hitTest: hitTest
    };
  }

  var exported = {
    createHudRenderer: createHudRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.HudRenderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
