(function (root) {
  const STORAGE_KEY = 'sandtris_flow_stats_v1';

  function createHomeDemo() {
    const colors = ['#FB7185', '#38BDF8', '#FBBF24', '#34D399'];
    const grains = [];
    for (let i = 0; i < 42; i++) {
      grains.push({
        x: 24 + ((i * 37) % 294),
        y: (i * 19) % 210,
        vy: 28 + (i % 5) * 12,
        vx: ((i % 3) - 1) * 4,
        color: colors[i % colors.length]
      });
    }
    const motes = [];
    for (let i = 0; i < 24; i++) {
      motes.push({
        x: (i * 53) % 380,
        y: (i * 89) % 830,
        vy: 10 + (i % 4) * 5,
        size: 3 + (i % 2) * 2,
        alpha: 0.12 + (i % 4) * 0.05,
        color: colors[i % colors.length]
      });
    }
    const dunes = [
      { x: 0, w: 96, h: 36, color: colors[0] },
      { x: 74, w: 112, h: 48, color: colors[1] },
      { x: 168, w: 104, h: 42, color: colors[2] },
      { x: 246, w: 96, h: 34, color: colors[3] }
    ];
    return { grains: grains, motes: motes, dunes: dunes };
  }

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const SandEngine = deps.sandEngine;
    const RendererModule = deps.renderer;

    const renderer =
      RendererModule && typeof RendererModule.createRenderer === 'function'
        ? RendererModule.createRenderer(platform)
        : RendererModule;

    const todayKey = PRNG.getDateKey();
    const rawStats = platform.getStorage(STORAGE_KEY, null);
    const savedStats = {
      bestScore: (rawStats && rawStats.bestScore) || 0,
      bestCombo: (rawStats && rawStats.bestCombo) || 0,
      totalGrains: (rawStats && rawStats.totalGrains) || 0,
      dailyBest: (rawStats && rawStats.dailyBest) || {},
      seenRules: Boolean(rawStats && rawStats.seenRules)
    };

    const state = {
      screen: 'home', // 'home' | 'play'
      modal: null, // null | 'rules' | 'gameover'
      todayKey: todayKey,
      soundEnabled: audio.isEnabled(),
      stats: savedStats,
      time: 0,
      toastMsg: '',
      toastTimer: 0,
      hitAreas: [],
      layout: renderer.computeLayout(platform.getSafeTop()),
      heldButton: null,
      holdDir: 0,
      holdTimer: 0,
      holdRepeatTimer: 0,
      keysDown: {},
      gesture: null,
      homeDemo: createHomeDemo(),
      play: null
    };

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg) {
      state.toastMsg = msg;
      state.toastTimer = 2.3;
    }

    function getBestForMode(mode) {
      if (mode === 'daily') {
        return (state.stats.dailyBest && state.stats.dailyBest[state.todayKey]) || 0;
      }
      return state.stats.bestScore || 0;
    }

    function syncStatsFromEngine() {
      const p = state.play;
      if (!p) return;
      const e = p.engine;
      let changed = false;

      if (e.score > (state.stats.bestScore || 0)) {
        state.stats.bestScore = e.score;
        changed = true;
      }
      if (p.mode === 'daily') {
        state.stats.dailyBest = state.stats.dailyBest || {};
        if (e.score > (state.stats.dailyBest[state.todayKey] || 0)) {
          state.stats.dailyBest[state.todayKey] = e.score;
          changed = true;
        }
      }
      if (e.score > p.bestScore) {
        p.bestScore = e.score;
        if (e.score > p.startBestScore) {
          p.isNewRecord = true;
        }
      }
      if (e.maxCombo > (state.stats.bestCombo || 0)) {
        state.stats.bestCombo = e.maxCombo;
        changed = true;
      }
      if (changed) {
        persistStats();
      }
    }

    function startRun(mode, customSeed) {
      const m = mode === 'daily' ? 'daily' : 'classic';
      const seed =
        customSeed !== undefined
          ? customSeed
          : m === 'daily'
            ? 'sandtris-daily-' + state.todayKey
            : 'sandtris-classic-' + Date.now() + '-' + Math.floor(Math.random() * 999999);

      const engine = SandEngine.createEngine({ seed: seed, mode: m });
      const currentBest = getBestForMode(m);

      state.play = {
        mode: m,
        seed: seed,
        engine: engine,
        freeBombs: 1,
        bestScore: currentBest,
        startBestScore: currentBest,
        isNewRecord: false,
        countedGrains: 0
      };

      state.screen = 'play';
      state.heldButton = null;
      state.holdDir = 0;
      state.gesture = null;

      if (!state.stats.seenRules) {
        state.modal = 'rules';
      } else {
        state.modal = null;
      }
    }

    function processEngineEvents(events) {
      const p = state.play;
      if (!p || !events || events.length === 0) return;

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.type === 'dissolve') {
          audio.playDissolve(ev.isHardDrop);
          platform.vibrate(ev.isHardDrop ? 'medium' : 'light');
        } else if (ev.type === 'clear_start') {
          audio.playClearFlash(ev.combo);
          platform.vibrate('light');
        } else if (ev.type === 'clear_vaporize') {
          audio.playVaporize(ev.combo);
          platform.vibrate(ev.combo >= 2 ? 'heavy' : 'medium');
          state.stats.totalGrains = (state.stats.totalGrains || 0) + ev.count;
          p.countedGrains += ev.count;
          syncStatsFromEngine();
          persistStats();
        } else if (ev.type === 'bomb') {
          audio.playBomb();
          platform.vibrate('heavy');
        } else if (ev.type === 'danger_tick') {
          audio.playDangerTick();
        } else if (ev.type === 'gameover') {
          audio.playGameOver();
          platform.vibrate('heavy');
          syncStatsFromEngine();
          persistStats();
          state.heldButton = null;
          state.holdDir = 0;
          state.gesture = null;
          state.modal = 'gameover';
        }
      }
    }

    function actionMove(dx) {
      const p = state.play;
      if (!p || state.screen !== 'play' || state.modal) return 0;
      const moved = SandEngine.movePiece(p.engine, dx);
      if (moved !== 0) {
        audio.playMove();
      }
      return moved;
    }

    function actionRotate() {
      const p = state.play;
      if (!p || state.screen !== 'play' || state.modal) return false;
      const ok = SandEngine.rotatePiece(p.engine, 1);
      if (ok) {
        audio.playRotate();
        platform.vibrate('light');
      }
      return ok;
    }

    function actionHardDrop() {
      const p = state.play;
      if (!p || state.screen !== 'play' || state.modal) return 0;
      const events = [];
      const grains = SandEngine.hardDrop(p.engine, events);
      processEngineEvents(events);
      return grains;
    }

    function actionBombBottom() {
      const p = state.play;
      if (!p || state.screen !== 'play' || state.modal) return;
      const runBomb = function () {
        const events = [];
        SandEngine.clearBottomRows(p.engine, 20, false, events);
        processEngineEvents(events);
        showToast('⚡ 已轰炸清除底部 20 行流沙！');
      };

      if (p.freeBombs > 0) {
        p.freeBombs--;
        runBomb();
      } else {
        platform.showRewardedAd(runBomb, function (msg) {
          showToast(msg || '未完成观看，暂未解锁轰炸清底');
        });
      }
    }

    function actionReviveAd() {
      const p = state.play;
      if (!p) return;
      platform.showRewardedAd(
        function () {
          const events = [];
          SandEngine.clearBottomRows(p.engine, 28, true, events);
          processEngineEvents(events);
          state.modal = null;
          showToast('🌈 已清除底部 28 行沙层，继续冲刺新高分！');
        },
        function (msg) {
          showToast(msg || '完整观看后才可清底复活');
        }
      );
    }

    function actionShareScore() {
      const p = state.play;
      if (!p) return;
      const e = p.engine;
      const modeLabel = p.mode === 'daily' ? '每日流沙种子 (' + state.todayKey + ')' : '经典无尽模式';
      const shareText =
        '🏖️ 流沙方块 · 像素解压 (' + modeLabel + ')\n' +
        '🏆 得分：' + e.score + ' 分 | 🔥 最高雪崩 ×' + e.maxCombo + ' | ✨ 汽化 ' + e.clearedGrains + ' 粒沙\n' +
        '落地化沙太上头了，敢来打破我的流沙纪录吗？';
      const titleText =
        '流沙方块：我触发了 ×' + Math.max(1, e.maxCombo) + ' 雪崩连击狂砍 ' + e.score + ' 分，你能超我吗？';
      const res = platform.shareResult(shareText, titleText);
      if (res === 'copied') showToast('战绩卡已复制到剪贴板，快去微信群炫耀！');
      else if (res === 'shared') showToast('已调起微信分享！');
      else showToast('战报已生成：' + e.score + ' 分！');
    }

    function hitTestUI(x, y) {
      for (let i = state.hitAreas.length - 1; i >= 0; i--) {
        const h = state.hitAreas[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          return h;
        }
      }
      return null;
    }

    function handleButton(id) {
      audio.unlock();
      if (id === 'modal_noop') return;

      // Action buttons during play
      if (id === 'ctrl_left') {
        state.heldButton = 'ctrl_left';
        state.holdDir = -1;
        state.holdTimer = 0;
        state.holdRepeatTimer = 0;
        actionMove(-4);
        return;
      }
      if (id === 'ctrl_right') {
        state.heldButton = 'ctrl_right';
        state.holdDir = 1;
        state.holdTimer = 0;
        state.holdRepeatTimer = 0;
        actionMove(4);
        return;
      }
      if (id === 'ctrl_rotate') {
        state.heldButton = 'ctrl_rotate';
        actionRotate();
        return;
      }
      if (id === 'ctrl_down') {
        state.heldButton = 'ctrl_down';
        // Snappy nudge on tap + continuous fast soft drop while held
        const p = state.play;
        if (p && p.engine && p.engine.piece && !state.modal) {
          for (let step = 0; step < 3; step++) {
            if (SandEngine.canPlacePiece(p.engine, p.engine.piece.shape, p.engine.piece.rot, p.engine.piece.x, p.engine.piece.y + 1)) {
              p.engine.piece.y += 1;
            } else {
              break;
            }
          }
        }
        return;
      }

      audio.playButton();

      if (id === 'toggle_sound') {
        state.soundEnabled = audio.toggle();
        showToast(state.soundEnabled ? '解压音效已开启' : '音效已静音');
      } else if (id === 'open_rules') {
        state.modal = 'rules';
      } else if (id === 'close_rules') {
        state.stats.seenRules = true;
        persistStats();
        state.modal = null;
      } else if (id === 'go_home') {
        syncStatsFromEngine();
        state.screen = 'home';
        state.modal = null;
        state.heldButton = null;
        state.holdDir = 0;
        state.gesture = null;
      } else if (id === 'start_classic') {
        startRun('classic');
      } else if (id === 'start_daily') {
        startRun('daily');
      } else if (id === 'tool_bomb') {
        actionBombBottom();
      } else if (id === 'restart_game' && state.play) {
        startRun(state.play.mode);
      } else if (id === 'revive_ad') {
        actionReviveAd();
      } else if (id === 'share_score') {
        actionShareScore();
      }
    }

    function isInsideBoard(x, y) {
      const l = state.layout;
      if (!l) return false;
      return x >= l.boardX - 8 && x <= l.boardX + l.boardW + 8 && y >= l.boardY - 8 && y <= l.boardY + l.boardH + 8;
    }

    function onPointerDown(x, y) {
      audio.unlock();
      const hit = hitTestUI(x, y);
      if (hit) {
        handleButton(hit.id);
        return;
      }
      if (state.modal) return;
      if (state.screen === 'play' && state.play && isInsideBoard(x, y)) {
        state.gesture = {
          startX: x,
          startY: y,
          lastX: x,
          lastY: y,
          startTime: Date.now(),
          accumX: 0,
          movedHoriz: false,
          softDropping: false
        };
      }
    }

    function onPointerMove(x, y) {
      const g = state.gesture;
      if (!g || state.screen !== 'play' || state.modal) return;

      const dxStep = x - g.lastX;
      g.lastX = x;
      g.lastY = y;

      g.accumX += dxStep;
      const cells = Math.trunc(g.accumX / 4);
      if (cells !== 0) {
        actionMove(cells);
        g.accumX -= cells * 4;
      }

      const totalDx = x - g.startX;
      const totalDy = y - g.startY;
      if (Math.abs(totalDx) >= 10) {
        g.movedHoriz = true;
      }
      if (totalDy > 30 && totalDy > Math.abs(totalDx) * 1.15) {
        g.softDropping = true;
      } else if (totalDy < 18) {
        g.softDropping = false;
      }
    }

    function onPointerUp(x, y) {
      state.heldButton = null;
      state.holdDir = 0;

      const g = state.gesture;
      if (!g) return;
      state.gesture = null;

      if (state.screen !== 'play' || state.modal) return;

      const dx = x - g.startX;
      const dy = y - g.startY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const dur = Date.now() - g.startTime;

      if (!g.movedHoriz && dist < 14 && dur < 280) {
        actionRotate();
      } else if (dy > 42 && dur < 240 && Math.abs(dy) > Math.abs(dx) * 1.4) {
        actionHardDrop();
      }
    }

    function onKeyDown(code, isRepeat) {
      audio.unlock();
      state.keysDown[code] = true;

      if (code === 'Escape' || code === 'KeyH') {
        if (state.modal === 'rules') {
          handleButton('close_rules');
        } else if (!state.modal) {
          state.modal = 'rules';
        }
        return;
      }

      if (state.screen !== 'play' || state.modal) {
        if ((code === 'Space' || code === 'Enter') && state.modal === 'rules') {
          handleButton('close_rules');
        }
        return;
      }

      if (code === 'ArrowLeft' || code === 'KeyA') {
        if (!isRepeat) {
          state.holdDir = -1;
          state.holdTimer = 0;
          state.holdRepeatTimer = 0;
          actionMove(-4);
        }
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        if (!isRepeat) {
          state.holdDir = 1;
          state.holdTimer = 0;
          state.holdRepeatTimer = 0;
          actionMove(4);
        }
      } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'KeyX') {
        if (!isRepeat) actionRotate();
      } else if (code === 'Space' || code === ' ') {
        if (!isRepeat) actionHardDrop();
      } else if (code === 'KeyB') {
        if (!isRepeat) actionBombBottom();
      } else if (code === 'KeyR') {
        if (!isRepeat) handleButton('restart_game');
      }
    }

    function onKeyUp(code) {
      delete state.keysDown[code];
      if ((code === 'ArrowLeft' || code === 'KeyA') && state.holdDir === -1) {
        state.holdDir = state.keysDown.ArrowRight || state.keysDown.KeyD ? 1 : 0;
      }
      if ((code === 'ArrowRight' || code === 'KeyD') && state.holdDir === 1) {
        state.holdDir = state.keysDown.ArrowLeft || state.keysDown.KeyA ? -1 : 0;
      }
    }

    function updateHomeDemo(dt) {
      const demo = state.homeDemo;
      if (!demo) return;
      for (let i = 0; i < demo.grains.length; i++) {
        const g = demo.grains[i];
        g.y += g.vy * dt;
        g.x += g.vx * dt;
        if (g.y > 218) {
          g.y = 8;
          g.x = 24 + ((g.x + 73) % 294);
        }
        if (g.x < 12) g.x = 320;
        if (g.x > 330) g.x = 18;
      }
      for (let i = 0; i < demo.motes.length; i++) {
        const m = demo.motes[i];
        m.y += m.vy * dt;
        if (m.y > 844) {
          m.y = -8;
        }
      }
    }

    function update(dt) {
      const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      state.time += safeDt;
      if (state.toastTimer > 0) {
        state.toastTimer = Math.max(0, state.toastTimer - safeDt);
      }

      if (state.screen === 'home') {
        updateHomeDemo(safeDt);
        return;
      }

      const p = state.play;
      if (!p) return;

      // Pause simulation while Rules modal is open; allow subtle particle decay on Game Over
      if (state.modal === 'rules') {
        return;
      }

      // Auto-repeat horizontal movement for held thumb buttons or keyboard arrows
      if (state.holdDir !== 0 && !state.modal) {
        state.holdTimer += safeDt;
        if (state.holdTimer >= 0.15) {
          state.holdRepeatTimer += safeDt;
          while (state.holdRepeatTimer >= 0.065) {
            state.holdRepeatTimer -= 0.065;
            actionMove(state.holdDir * 4);
          }
        }
      }

      const softDrop =
        state.heldButton === 'ctrl_down' ||
        Boolean(state.keysDown.ArrowDown || state.keysDown.KeyS) ||
        Boolean(state.gesture && state.gesture.softDropping);

      const events = SandEngine.update(p.engine, safeDt, { softDrop: softDrop });
      processEngineEvents(events);
    }

    function renderFrame() {
      platform.beginFrame(renderer.THEME.bg);
      renderer.render(platform.ctx, state, platform.getSafeTop());
      platform.endFrame();
    }

    function start() {
      platform.bindInput({
        onPointerDown: onPointerDown,
        onPointerMove: onPointerMove,
        onPointerUp: onPointerUp,
        onKeyDown: onKeyDown,
        onKeyUp: onKeyUp
      });
      platform.onLoop(function (dt) {
        update(dt);
        renderFrame();
      });
    }

    return {
      start: start,
      state: state,
      startRun: startRun,
      update: update,
      render: renderFrame,
      handleButton: handleButton,
      onPointerDown: onPointerDown,
      onPointerMove: onPointerMove,
      onPointerUp: onPointerUp,
      onKeyDown: onKeyDown,
      onKeyUp: onKeyUp,
      actionMove: actionMove,
      actionRotate: actionRotate,
      actionHardDrop: actionHardDrop
    };
  }

  const exported = { createGame: createGame };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.SandtrisFlow = root.SandtrisFlow || {};
    root.SandtrisFlow.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
