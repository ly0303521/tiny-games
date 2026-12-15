(function (root) {
  const STORAGE_KEY = 'drop7_chain_stats_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const Engine = deps.engine;
    const Renderer = deps.renderer;

    const todayKey = PRNG.getDateKey();
    const defaultStats = {
      bestNormal: 0,
      bestHardcore: 0,
      bestChain: 0,
      totalFullClears: 0,
      gamesPlayed: 0,
      dailyScores: {},
      seenRules: false
    };
    const rawStats = platform.getStorage(STORAGE_KEY, null);
    const savedStats = rawStats
      ? Object.assign({}, defaultStats, rawStats)
      : defaultStats;

    const state = {
      screen: 'home', // 'home' | 'play'
      modal: null, // null | 'rules' | 'gameover'
      todayKey: todayKey,
      soundEnabled: audio.isEnabled(),
      musicEnabled: audio.isMusicEnabled(),
      get musicBlocked() { return audio.needsMusicGesture(); },
      stats: savedStats,
      time: 0,
      toastMsg: '',
      toastTimer: 0,
      hitAreas: [],
      demoTime: 0,
      demoPaused: false,
      play: null
    };

    let pointerConsumed = false;

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg) {
      state.toastMsg = msg;
      state.toastTimer = 2.2;
    }

    function triggerShake(p, mag, dur) {
      if (!p) return;
      p.shakeMag = Math.max(p.shakeMag || 0, mag || 4);
      p.shakeDur = dur || 0.22;
      p.shakeTimer = Math.max(p.shakeTimer || 0, dur || 0.22);
    }

    function spawnParticles(p, x, y, color, count, opts) {
      const o = opts || {};
      const n = count || 12;
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.55;
        const spd = (o.minSpd || 65) + Math.random() * (o.maxSpd || 155);
        p.particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (o.lift || 45),
          gravity: o.gravity !== undefined ? o.gravity : 420,
          size: (o.minSize || 4) + Math.random() * (o.maxSize || 5),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          color: color,
          shape: o.shape || (i % 2 === 0 ? 'circle' : 'rect'),
          life: (o.life || 0.55) + Math.random() * 0.25,
          maxLife: (o.life || 0.55) + 0.25
        });
      }
    }

    function spawnConfetti(p, count) {
      const colors = ['#10B981', '#FACC15', '#F43F5E', '#0EA5E9', '#F97316', '#D946EF', '#8B5CF6'];
      for (let i = 0; i < (count || 44); i++) {
        p.particles.push({
          x: 40 + Math.random() * 310,
          y: 120 + Math.random() * 140,
          vx: (Math.random() - 0.5) * 260,
          vy: -160 - Math.random() * 200,
          gravity: 340,
          size: 6 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          color: colors[i % colors.length],
          shape: 'rect',
          life: 1.1 + Math.random() * 0.6,
          maxLife: 1.7
        });
      }
    }

    function spawnRing(p, x, y, color, r0, r1, life) {
      p.rings.push({
        x: x,
        y: y,
        color: color || '#FFFFFF',
        r0: r0 || 12,
        r1: r1 || 50,
        life: life || 0.34,
        maxLife: life || 0.34
      });
    }

    function spawnFloatText(p, x, y, text, color, size) {
      p.floatTexts.push({
        x: x,
        y: y,
        vy: -56,
        text: text,
        color: color || '#FEF08A',
        size: size || 17,
        life: 0.92,
        maxLife: 0.92
      });
    }

    function showBanner(p, text, color, dur) {
      p.bannerText = text;
      p.bannerColor = color || '#FEF08A';
      p.bannerDur = dur || 1.05;
      p.bannerTimer = p.bannerDur;
    }

    function syncStatsFromPlay(p) {
      if (!p) return;
      const eng = p.engine;
      const s = state.stats;
      let changed = false;

      if (eng.maxChain > (s.bestChain || 0)) {
        s.bestChain = eng.maxChain;
        changed = true;
      }

      if (eng.mode === 'normal') {
        if (eng.score > (s.bestNormal || 0)) {
          s.bestNormal = eng.score;
          p.isNewRecord = true;
          changed = true;
        }
      } else if (eng.mode === 'hardcore') {
        if (eng.score > (s.bestHardcore || 0)) {
          s.bestHardcore = eng.score;
          p.isNewRecord = true;
          changed = true;
        }
      } else if (eng.mode === 'daily') {
        s.dailyScores = s.dailyScores || {};
        const prev = s.dailyScores[eng.dateKey];
        if (!prev || eng.score > prev.score || (eng.score === prev.score && eng.maxChain > prev.maxChain)) {
          s.dailyScores[eng.dateKey] = {
            score: eng.score,
            maxChain: Math.max(eng.maxChain, prev ? prev.maxChain : 0),
            level: eng.level
          };
          if (!prev || eng.score > prev.score) p.isNewRecord = true;
          changed = true;
        }
      }

      if (changed) persistStats();
    }

    function startMode(mode, options) {
      const opts = options || {};
      const actualMode = mode || 'normal';
      const eng = Engine.createEngineState({
        mode: actualMode,
        dateKey: state.todayKey,
        seed: opts.seed
      });
      const layout = Renderer.computeLayout(platform.getSafeTop());
      const startCol = 3;
      const startX = Renderer.cellCenter(layout, 0, startCol).x;

      state.play = {
        engine: eng,
        layout: layout,
        hoverCol: startCol,
        smoothHoverX: startX,
        aimingOnBoard: false,
        displayScore: 0,
        lastTurnChain: 0,
        isNewRecord: false,
        bombMode: false,
        freeBombs: 1,
        freeUndos: 1,
        undoStack: [],
        animQueue: [],
        activeAnim: null,
        bounces: {},
        particles: [],
        rings: [],
        floatTexts: [],
        shakeTimer: 0,
        shakeDur: 0.2,
        shakeMag: 0,
        bannerText: '',
        bannerColor: '#FEF08A',
        bannerTimer: 0,
        bannerDur: 1
      };

      state.stats.gamesPlayed = (state.stats.gamesPlayed || 0) + 1;
      persistStats();

      state.screen = 'play';
      if (!state.stats.seenRules && !opts.skipAutoRules) {
        openDemo();
      } else {
        state.modal = null;
      }
    }

    function isBusy() {
      const p = state.play;
      if (!p) return false;
      return Boolean(p.activeAnim || p.animQueue.length > 0);
    }

    function pushChainAnims(p, chainSteps, fullClear) {
      for (let i = 0; i < chainSteps.length; i++) {
        const st = chainSteps[i];
        p.animQueue.push({
          type: 'explode',
          duration: st.chain >= 3 ? 0.34 : 0.27,
          elapsed: 0,
          chain: st.chain,
          exploded: st.exploded,
          cracked: st.cracked,
          perDisc: st.perDisc,
          scoreDelta: st.scoreDelta,
          boardBefore: st.boardBefore,
          boardAfterExplode: st.boardAfterExplode
        });
        if (st.falls && st.falls.length > 0) {
          p.animQueue.push({
            type: 'gravity',
            duration: 0.14,
            elapsed: 0,
            falls: st.falls,
            boardAfterGravity: st.boardAfterGravity
          });
        }
      }
      if (fullClear) {
        p.animQueue.push({
          type: 'full_clear',
          duration: 0.55,
          elapsed: 0,
          bonus: fullClear.bonus
        });
      }
    }

    function startNextAnim(p) {
      if (p.animQueue.length === 0) {
        p.activeAnim = null;
        syncStatsFromPlay(p);
        if (p.engine.gameOver && state.modal !== 'gameover') {
          state.modal = 'gameover';
        }
        return;
      }

      const anim = p.animQueue.shift();
      anim.elapsed = 0;
      p.activeAnim = anim;
      const layout = p.layout || Renderer.computeLayout(platform.getSafeTop());

      if (anim.type === 'explode') {
        audio.playChain(anim.chain);
        platform.vibrate(anim.chain >= 3 ? 'heavy' : 'medium');
        triggerShake(p, Math.min(11, 2.2 + anim.chain * 1.6), 0.22);

        let sumX = 0;
        let sumY = 0;
        for (let i = 0; i < anim.exploded.length; i++) {
          const m = anim.exploded[i];
          const pt = Renderer.cellCenter(layout, m.r, m.c);
          sumX += pt.x;
          sumY += pt.y;
          const pal = Engine.DISC_PALETTE[m.val] || Engine.DISC_PALETTE[4];
          spawnParticles(p, pt.x, pt.y, pal.main, 12, { maxSpd: 185 });
          spawnRing(p, pt.x, pt.y, pal.light, 14, 52 + anim.chain * 6, 0.34);
          spawnFloatText(p, pt.x, pt.y - 6, '+' + anim.perDisc, '#FFFFFF', 14);
        }

        if (anim.chain >= 2 && anim.exploded.length > 0) {
          const cx = sumX / anim.exploded.length;
          const cy = sumY / anim.exploded.length;
          const chainLabels = [
            '',
            '',
            '×2 连锁!',
            '×3 超级连击!',
            '×4 惊天连锁!',
            '×5 神级连爆!',
            '×6 宇宙大爆炸!'
          ];
          const label = chainLabels[Math.min(chainLabels.length - 1, anim.chain)] || '×' + anim.chain + ' 连锁神话!';
          const col = anim.chain >= 4 ? '#F472B6' : anim.chain >= 3 ? '#FACC15' : '#38BDF8';
          showBanner(p, label, col, 0.95);
          spawnFloatText(p, cx, cy - 26, '+' + Renderer.formatNumber(anim.scoreDelta), '#FEF08A', 20);
        }

        if (anim.cracked && anim.cracked.length > 0) {
          let anyRevealed = false;
          for (let i = 0; i < anim.cracked.length; i++) {
            const cr = anim.cracked[i];
            const pt = Renderer.cellCenter(layout, cr.r, cr.c);
            if (cr.to === 'num') {
              anyRevealed = true;
              const pal = Engine.DISC_PALETTE[cr.val] || Engine.DISC_PALETTE[2];
              spawnParticles(p, pt.x, pt.y, pal.light, 10, { maxSpd: 130 });
              spawnRing(p, pt.x, pt.y, '#FACC15', 10, 38, 0.3);
            } else {
              spawnParticles(p, pt.x, pt.y, '#CBD5E1', 7, { maxSpd: 110 });
            }
          }
          audio.playCrack(anyRevealed);
        }
      } else if (anim.type === 'full_clear') {
        audio.playFullClear();
        platform.vibrate('heavy');
        triggerShake(p, 8, 0.35);
        spawnConfetti(p, 52);
        showBanner(p, '✨ 全屏清空 +70,000! ✨', '#6EE7B7', 1.5);
        state.stats.totalFullClears = (state.stats.totalFullClears || 0) + 1;
        persistStats();
      } else if (anim.type === 'rise') {
        audio.playRise();
        platform.vibrate('medium');
        triggerShake(p, 3.5, 0.2);
        spawnFloatText(p, 195, layout.boardY + 34, '⬆ Lv.' + anim.level + '  +7,000', '#7DD3FC', 20);
      } else if (anim.type === 'overflow') {
        audio.playGameOver();
        platform.vibrate('heavy');
        triggerShake(p, 10, 0.38);
      } else if (anim.type === 'bomb' || anim.type === 'revive_blast') {
        audio.playBomb();
        platform.vibrate('heavy');
        triggerShake(p, anim.type === 'revive_blast' ? 10 : 7, 0.28);
        for (let i = 0; i < anim.targets.length; i++) {
          const tg = anim.targets[i];
          const pt = Renderer.cellCenter(layout, tg.r, tg.c);
          spawnParticles(p, pt.x, pt.y, '#F97316', 14, { maxSpd: 210 });
          spawnParticles(p, pt.x, pt.y, '#FACC15', 8, { maxSpd: 150 });
          spawnRing(p, pt.x, pt.y, '#FEF08A', 12, 58, 0.36);
        }
      }
    }

    function finishCurrentAnim(p) {
      const anim = p.activeAnim;
      if (!anim) return;

      if (anim.type === 'drop') {
        audio.playDrop(anim.toRow);
        platform.vibrate('light');
        p.bounces[anim.disc.id] = 0.18;
      } else if (anim.type === 'gravity') {
        audio.playDrop(2);
        for (let i = 0; i < anim.falls.length; i++) {
          p.bounces[anim.falls[i].id] = 0.15;
        }
      } else if (anim.type === 'overflow') {
        syncStatsFromPlay(p);
        state.modal = 'gameover';
      }

      startNextAnim(p);
    }

    function performDrop(col) {
      const p = state.play;
      if (!p || state.modal !== null || isBusy() || p.engine.gameOver) return false;
      if (col < 0 || col >= Engine.GRID_SIZE) return false;

      const snap = Engine.snapshotState(p.engine);
      const res = Engine.dropColumn(p.engine, col);
      if (!res.ok) {
        audio.playInvalid();
        platform.vibrate('light');
        triggerShake(p, 3.5, 0.14);
        showToast('这一列已经堆满了，换一列落子吧！');
        return false;
      }

      // Push snapshot to Undo stack (keep up to 10)
      p.undoStack.push(snap);
      if (p.undoStack.length > 10) p.undoStack.shift();

      p.hoverCol = col;
      p.lastTurnChain = res.maxChainInTurn;
      p.bombMode = false;

      // Queue animations
      p.animQueue.push({
        type: 'drop',
        duration: 0.11 + (res.toRow / 6) * 0.08,
        elapsed: 0,
        col: col,
        toRow: res.toRow,
        disc: res.droppedDisc,
        boardBefore: res.boardBeforeDrop
      });

      pushChainAnims(p, res.chainSteps, res.fullClear);

      if (res.riseEvent) {
        if (res.riseEvent.overflow) {
          p.animQueue.push({
            type: 'overflow',
            duration: 0.55,
            elapsed: 0,
            overflowCols: res.riseEvent.overflowCols,
            boardBeforeRise: res.riseEvent.boardBeforeRise
          });
        } else {
          p.animQueue.push({
            type: 'rise',
            duration: 0.26,
            elapsed: 0,
            level: res.riseEvent.level,
            newRow: res.riseEvent.newRow,
            boardBeforeRise: res.riseEvent.boardBeforeRise
          });
          pushChainAnims(p, res.riseChainSteps, res.riseFullClear);
        }
      } else if (res.gameOver && res.gameOverReason === 'board_full') {
        p.animQueue.push({
          type: 'overflow',
          duration: 0.45,
          elapsed: 0,
          overflowCols: [0, 1, 2, 3, 4, 5, 6],
          boardBeforeRise: Engine.cloneGrid(p.engine.grid)
        });
      }

      startNextAnim(p);
      return true;
    }

    function performBombAt(r, c) {
      const p = state.play;
      if (!p || state.modal !== null || isBusy() || p.engine.gameOver) return false;
      if (!p.engine.grid[r] || !p.engine.grid[r][c]) {
        showToast('请点击一颗已有数字球或灰石球！');
        return false;
      }

      const snap = Engine.snapshotState(p.engine);
      const res = Engine.bombCell(p.engine, r, c);
      if (!res.ok) return false;

      p.undoStack.push(snap);
      if (p.undoStack.length > 10) p.undoStack.shift();

      p.bombMode = false;
      p.freeBombs = Math.max(0, p.freeBombs - 1);
      p.lastTurnChain = res.maxChainInTurn;

      p.animQueue.push({
        type: 'bomb',
        duration: 0.24,
        elapsed: 0,
        targets: [{ r: r, c: c }],
        boardBefore: res.boardBefore
      });
      if (res.falls && res.falls.length > 0) {
        p.animQueue.push({
          type: 'gravity',
          duration: 0.14,
          elapsed: 0,
          falls: res.falls,
          boardAfterGravity: res.boardAfterGravity
        });
      }
      pushChainAnims(p, res.chainSteps, res.fullClear);

      startNextAnim(p);
      return true;
    }

    function useBombTool() {
      const p = state.play;
      if (!p || isBusy() || p.engine.gameOver) return;
      if (p.bombMode) {
        p.bombMode = false;
        audio.playButton();
        return;
      }
      if (Engine.countDiscs(p.engine.grid) === 0) {
        showToast('棋盘空空如也，无需炸球！');
        return;
      }
      if (p.freeBombs > 0) {
        p.bombMode = true;
        audio.playButton();
        showToast('点击棋盘任意一颗球即可将其炸毁！');
      } else {
        platform.showRewardedAd(
          function () {
            p.freeBombs++;
            p.bombMode = true;
            audio.playButton();
            showToast('已解锁 1 次炸球，点击目标球将其炸毁！');
          },
          function (msg) {
            showToast(msg || '完整观看视频即可获赠炸球道具');
          }
        );
      }
    }

    function useUndoTool() {
      const p = state.play;
      if (!p || isBusy() || p.engine.gameOver) return;
      if (p.undoStack.length === 0) {
        showToast('还没有可悔棋的上一步哦！');
        return;
      }

      const doUndo = function () {
        const snap = p.undoStack.pop();
        if (!snap) return;
        Engine.restoreState(p.engine, snap);
        p.displayScore = p.engine.score;
        p.bombMode = false;
        p.lastTurnChain = 0;
        audio.playUndo();
        platform.vibrate('light');
        showToast('已撤回上一步落子！');
      };

      if (p.freeUndos > 0) {
        p.freeUndos--;
        doUndo();
      } else {
        platform.showRewardedAd(doUndo, function (msg) {
          showToast(msg || '完整观看视频即可悔棋一步');
        });
      }
    }

    function useRevive() {
      const p = state.play;
      if (!p || !p.engine.gameOver) return;
      if (p.engine.revivesUsed >= 1) {
        showToast('本局已使用过复活机会！');
        return;
      }

      platform.showRewardedAd(
        function () {
          const res = Engine.reviveClearTopTwoRows(p.engine);
          state.modal = null;
          p.bombMode = false;
          p.lastTurnChain = res.maxChainInTurn;
          p.animQueue.push({
            type: 'revive_blast',
            duration: 0.34,
            elapsed: 0,
            targets: res.clearedDiscs.map(function (it) {
              return { r: it.r, c: it.c };
            }),
            boardBefore: res.boardBefore
          });
          pushChainAnims(p, res.chainSteps, res.fullClear);
          startNextAnim(p);
          showToast('💣 已轰掉顶部 2 行！继续冲刺高分！');
        },
        function (msg) {
          showToast(msg || '完整观看后即可轰掉顶部 2 行复活');
        }
      );
    }

    function shareScoreCard() {
      const p = state.play;
      const eng = p ? p.engine : null;
      let text;
      let title;
      if (eng) {
        const modeName =
          eng.mode === 'hardcore'
            ? '极速硬核'
            : eng.mode === 'daily'
            ? '每日同种子 ' + eng.dateKey
            : '经典模式';
        text =
          '🎯《要爆啦》[' +
          modeName +
          '] 狂砍 ' +
          Renderer.formatNumber(eng.score) +
          ' 分！最高 ×' +
          eng.maxChain +
          ' 连锁爆裂 · 闯到 Lv.' +
          eng.level +
          '，你能破我的纪录吗？';
        title =
          '《要爆啦》我在' +
          modeName +
          '狂砍 ' +
          Renderer.formatNumber(eng.score) +
          ' 分（×' +
          eng.maxChain +
          '连锁），来破纪录！';
      } else {
        text =
          '🎯《要爆啦》经典 7×7 数字连锁消除，历史最高 ' +
          Renderer.formatNumber(Math.max(state.stats.bestNormal || 0, state.stats.bestHardcore || 0)) +
          ' 分！';
        title = '《要爆啦》挑战数字连锁消除！';
      }

      const r = platform.shareResult(text, title);
      audio.playButton();
      if (r === 'copied') showToast('战绩卡已复制到剪贴板，快去发给好友吧！');
      else if (r === 'shared') showToast('已调起微信分享！');
      else showToast(text);
    }

    function hitTest(x, y) {
      for (let i = state.hitAreas.length - 1; i >= 0; i--) {
        const h = state.hitAreas[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          return h;
        }
      }
      return null;
    }

    function openDemo() {
      state.toastTimer = 0;
      if (state.play) state.play.aimingOnBoard = false;
      state.modal = 'rules';
      state.hitAreas = [];
      state.demoTime = 0;
      state.demoPaused = false;
    }

    function handleButtonAction(hit) {
      if (!hit) return false;
      const id = hit.id;

      if (id === 'toggle_music') {
        if (state.musicBlocked) {
          audio.unlock();
          return true;
        }
        state.musicEnabled = audio.toggleMusic();
        showToast(state.musicEnabled ? '音乐已开启 · 星环漫步' : '音乐已关闭');
        return true;
      }

      if (id === 'toggle_sound') {
        state.soundEnabled = audio.toggle();
        if (state.soundEnabled) audio.playButton();
        showToast(state.soundEnabled ? '音效已开启' : '音效已静音');
        return true;
      }

      if (id === 'home_rules' || id === 'btn_rules') {
        audio.playButton();
        openDemo();
        return true;
      }

      if (id === 'replay_rules') {
        openDemo();
        return true;
      }

      if (id === 'pause_rules') {
        state.demoPaused = !state.demoPaused;
        return true;
      }

      if (id === 'modal_close_rules') {
        state.hitAreas = [];
        audio.playButton();
        state.modal = null;
        if (!state.stats.seenRules) {
          state.stats.seenRules = true;
          persistStats();
        }
        return true;
      }

      if (id === 'start_normal') {
        audio.playButton();
        startMode('normal');
        return true;
      }
      if (id === 'start_hardcore') {
        audio.playButton();
        startMode('hardcore');
        return true;
      }
      if (id === 'start_daily') {
        audio.playButton();
        startMode('daily');
        return true;
      }

      if (id === 'btn_home' || id === 'modal_home') {
        audio.playButton();
        if (state.play) syncStatsFromPlay(state.play);
        state.modal = null;
        state.screen = 'home';
        return true;
      }

      if (id === 'tool_bomb') {
        useBombTool();
        return true;
      }
      if (id === 'tool_undo') {
        useUndoTool();
        return true;
      }
      if (id === 'tool_share' || id === 'modal_share') {
        shareScoreCard();
        return true;
      }
      if (id === 'tool_restart' || id === 'modal_restart') {
        audio.playButton();
        const mode = state.play ? state.play.engine.mode : 'normal';
        startMode(mode, { skipAutoRules: true });
        return true;
      }
      if (id === 'modal_revive') {
        useRevive();
        return true;
      }

      return false;
    }

    function getColFromX(layout, x) {
      const c = Math.floor((x - layout.gridX) / layout.cellSize);
      return Math.max(0, Math.min(Engine.GRID_SIZE - 1, c));
    }

    function isInsideDropZone(layout, x, y) {
      return (
        x >= layout.boardX - 10 &&
        x <= layout.boardX + layout.boardSize + 10 &&
        y >= layout.railY - 12 &&
        y <= layout.boardY + layout.boardSize + 16
      );
    }

    function onDown(x, y) {
      const hit = hitTest(x, y);
      if (!hit || hit.id !== 'toggle_music') audio.unlock();
      pointerConsumed = false;

      if (state.modal !== null) {
        if (hit && handleButtonAction(hit)) {
          pointerConsumed = true;
          return;
        }
        return;
      }

      if (hit && handleButtonAction(hit)) {
        pointerConsumed = true;
        return;
      }

      if (state.screen === 'play' && state.play) {
        const p = state.play;
        const layout = p.layout || Renderer.computeLayout(platform.getSafeTop());
        if (isBusy() || p.engine.gameOver) return;

        if (p.bombMode) {
          if (
            x >= layout.gridX &&
            x < layout.gridX + layout.cellSize * 7 &&
            y >= layout.gridY &&
            y < layout.gridY + layout.cellSize * 7
          ) {
            const c = Math.floor((x - layout.gridX) / layout.cellSize);
            const r = Math.floor((y - layout.gridY) / layout.cellSize);
            performBombAt(r, c);
            pointerConsumed = true;
          }
          return;
        }

        if (isInsideDropZone(layout, x, y)) {
          const col = getColFromX(layout, x);
          if (col !== p.hoverCol) {
            p.hoverCol = col;
            audio.playMoveCol();
          }
          p.aimingOnBoard = true;
        }
      }
    }

    function onMove(x, y, isDown) {
      if (state.screen !== 'play' || state.modal !== null || !state.play) return;
      const p = state.play;
      if (p.bombMode || p.engine.gameOver) return;
      const layout = p.layout || Renderer.computeLayout(platform.getSafeTop());
      if (isInsideDropZone(layout, x, y)) {
        const col = getColFromX(layout, x);
        if (col !== p.hoverCol) {
          p.hoverCol = col;
          if (isDown) audio.playMoveCol();
        }
      }
    }

    function onUp(x, y) {
      if (pointerConsumed) {
        pointerConsumed = false;
        return;
      }
      if (state.screen !== 'play' || state.modal !== null || !state.play) return;
      const p = state.play;
      if (!p.aimingOnBoard) return;
      p.aimingOnBoard = false;

      const layout = p.layout || Renderer.computeLayout(platform.getSafeTop());
      if (
        x >= layout.boardX - 24 &&
        x <= layout.boardX + layout.boardSize + 24 &&
        y >= layout.railY - 26 &&
        y <= layout.boardY + layout.boardSize + 36
      ) {
        const col = getColFromX(layout, x);
        p.hoverCol = col;
        performDrop(col);
      }
    }

    function onCancel() {
      pointerConsumed = false;
      if (state.play) state.play.aimingOnBoard = false;
    }

    function onTap(x, y) {
      onDown(x, y);
      onUp(x, y);
    }

    function onKey(key, ev) {
      if (state.screen !== 'play' || !state.play) return;
      audio.unlock();
      if (state.modal === 'rules') {
        if (key === 'Enter' || key === ' ' || key === 'Escape') {
          if (ev && ev.preventDefault) ev.preventDefault();
          handleButtonAction({ id: 'modal_close_rules' });
        }
        return;
      }
      if (state.modal !== null) return;

      const p = state.play;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        p.hoverCol = Math.max(0, p.hoverCol - 1);
        audio.playMoveCol();
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        p.hoverCol = Math.min(Engine.GRID_SIZE - 1, p.hoverCol + 1);
        audio.playMoveCol();
      } else if (key === ' ' || key === 'Enter' || key === 'ArrowDown') {
        if (ev && ev.preventDefault) ev.preventDefault();
        performDrop(p.hoverCol);
      } else if (key >= '1' && key <= '7') {
        const col = parseInt(key, 10) - 1;
        p.hoverCol = col;
        performDrop(col);
      } else if (key === 'z' || key === 'Z') {
        useUndoTool();
      } else if (key === 'b' || key === 'B') {
        useBombTool();
      } else if (key === 'Escape' && p.bombMode) {
        p.bombMode = false;
      }
    }

    function step(dt) {
      state.time += dt;
      if (state.modal === 'rules') {
        if (!state.demoPaused) state.demoTime += dt;
        return;
      }
      if (state.toastTimer > 0) {
        state.toastTimer = Math.max(0, state.toastTimer - dt);
      }

      const p = state.play;
      if (!p) return;

      // Smoothly glide hovering disc X toward selected column center
      const layout = p.layout || Renderer.computeLayout(platform.getSafeTop());
      const targetHoverX = Renderer.cellCenter(layout, 0, p.hoverCol).x;
      p.smoothHoverX += (targetHoverX - p.smoothHoverX) * Math.min(1, dt * 22);

      // Smooth score roll-up
      const diff = p.engine.score - p.displayScore;
      if (Math.abs(diff) < 1) {
        p.displayScore = p.engine.score;
      } else {
        p.displayScore += diff * Math.min(1, dt * 12);
      }

      // Decay squash bounces
      const bounceKeys = Object.keys(p.bounces);
      for (let i = 0; i < bounceKeys.length; i++) {
        const k = bounceKeys[i];
        p.bounces[k] -= dt;
        if (p.bounces[k] <= 0) delete p.bounces[k];
      }

      // Shake & Banner timers
      if (p.shakeTimer > 0) p.shakeTimer = Math.max(0, p.shakeTimer - dt);
      if (p.bannerTimer > 0) p.bannerTimer = Math.max(0, p.bannerTimer - dt);

      // Particles
      for (let i = p.particles.length - 1; i >= 0; i--) {
        const pt = p.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          p.particles.splice(i, 1);
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vrot * dt;
      }

      // Shockwave rings
      for (let i = p.rings.length - 1; i >= 0; i--) {
        const rg = p.rings[i];
        rg.life -= dt;
        if (rg.life <= 0) p.rings.splice(i, 1);
      }

      // Floating texts
      for (let i = p.floatTexts.length - 1; i >= 0; i--) {
        const ft = p.floatTexts[i];
        ft.life -= dt;
        if (ft.life <= 0) {
          p.floatTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * dt;
        ft.vy *= 0.96;
      }

      // Advance active animation
      if (p.activeAnim) {
        p.activeAnim.elapsed += dt;
        if (p.activeAnim.elapsed >= p.activeAnim.duration) {
          finishCurrentAnim(p);
        }
      }
    }

    function start() {
      platform.bindInput({
        onDown: onDown,
        onMove: onMove,
        onUp: onUp,
        onCancel: onCancel,
        onTap: onTap,
        onKey: onKey
      });

      platform.onLoop(function (dt) {
        step(dt);
        platform.beginFrame(Renderer.THEME.bg);
        Renderer.render(platform.ctx, state, platform.getSafeTop());
        platform.endFrame();
      });
    }

    return {
      state: state,
      start: start,
      startMode: startMode,
      performDrop: performDrop,
      performBombAt: performBombAt,
      useBombTool: useBombTool,
      useUndoTool: useUndoTool,
      useRevive: useRevive,
      shareScoreCard: shareScoreCard,
      isBusy: isBusy,
      step: step
    };
  }

  const exported = {
    createGame: createGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.Drop7Chain = root.Drop7Chain || {};
    root.Drop7Chain.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
