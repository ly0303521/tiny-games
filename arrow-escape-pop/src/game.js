(function (root) {
  const STORAGE_KEY = 'arrow_escape_pop_stats_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const LevelGen = deps.levelGen;
    const Physics = deps.physics;
    const Renderer = deps.renderer;

    const todayKey = PRNG.getDateKey();
    const savedStats = platform.getStorage(STORAGE_KEY, null) || {
      currentLevel: 1,
      levelsCleared: 0,
      totalArrows: 0,
      bestCombo: 0,
      dailyDone: {}
    };

    const state = {
      screen: 'home', // 'home' | 'play'
      modal: null, // null | 'win' | 'fail' | 'help'
      todayKey: todayKey,
      isWX: platform.isWX,
      hasRewardedAd: platform.hasRewardedAd,
      soundEnabled: audio.isEnabled(),
      stats: savedStats,
      time: 0,
      toastMsg: '',
      toastTimer: 0,
      hitAreas: [],
      demo: null,
      play: null
    };

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg) {
      state.toastMsg = msg;
      state.toastTimer = 2.2;
    }

    // An isolated 6 × 3 board runs the same collision and escape code as a real level.
    function startDemo() {
      const blocks = [
        { id: 1, r: 1, c: 1, w: 2, h: 1, dir: 'R', colorIdx: 1, cells: [[1, 1], [1, 2]] },
        { id: 2, r: 1, c: 4, w: 1, h: 2, dir: 'U', colorIdx: 2, cells: [[1, 4], [2, 4]] }
      ];
      const world = Physics.createWorld({ rows: 3, cols: 6, blocks }, { x: 0, y: -66, size: 264 });
      state.demo = { world, time: 0, step: 0, tapped: false, paused: false, hit: false };
    }

    function updateDemo(dt) {
      const demo = state.demo;
      if (demo.paused) return;
      demo.time += dt;
      if (demo.time >= 3) {
        if (demo.step === 2) return startDemo();
        demo.step++;
        demo.time -= 3;
        demo.tapped = false;
      }
      if (!demo.tapped && demo.time >= 1.35) {
        Physics.tapBlock(demo.world, demo.world.blocks[demo.step === 1 ? 1 : 0], false);
        demo.tapped = true;
      }
      // Slow down the tap response so the rebound and direction are easy to follow.
      Physics.step(demo.world, dt * 0.32, function () { demo.hit = true; });
    }

    function startLevel(levelNum, isDaily) {
      state.demo = null;
      const levelData = LevelGen.generateLevel(levelNum, { isDaily: Boolean(isDaily) });
      const boardRect = { x: 18, y: 236, size: 354 };
      const world = Physics.createWorld(levelData, boardRect);

      state.play = {
        levelData: levelData,
        boardRect: boardRect,
        world: world,
        totalBlocks: levelData.blocks.length,
        remaining: levelData.blocks.length,
        hearts: levelData.hearts,
        maxHearts: levelData.hearts,
        elapsed: 0,
        combo: 0,
        maxCombo: 0,
        comboTimer: 0,
        hammerMode: false,
        hintBlockId: 0,
        freeHints: 1,
        freeHammers: 1,
        freeShuffles: 1,
        finished: false
      };

      state.toastTimer = 0;
      state.screen = 'play';
      state.modal = null;
    }

    function triggerWin() {
      const p = state.play;
      if (!p || p.finished) return;
      p.finished = true;
      p.hammerMode = false;
      audio.playWin();
      platform.vibrate('heavy');

      // Celebratory neon shatter burst
      for (let i = 0; i < 4; i++) {
        const pal = LevelGen.BLOCK_COLORS[i % LevelGen.BLOCK_COLORS.length];
        Physics.spawnShatterShards(p.world, 70 + i * 70, 180, 40, 40, pal.main, 14);
      }

      const s = state.stats;
      s.levelsCleared = (s.levelsCleared || 0) + 1;
      if (p.maxCombo > (s.bestCombo || 0)) s.bestCombo = p.maxCombo;
      if (p.levelData.isDaily) {
        s.dailyDone = s.dailyDone || {};
        s.dailyDone[state.todayKey] = { time: Math.round(p.elapsed), hearts: p.hearts };
      } else {
        s.currentLevel = Math.max(s.currentLevel || 1, p.levelData.levelNum + 1);
      }
      persistStats();

      state.toastTimer = 0;
      state.modal = 'win';
    }

    function triggerFail() {
      const p = state.play;
      if (!p || p.finished) return;
      p.finished = true;
      p.hammerMode = false;
      audio.playFail();
      platform.vibrate('heavy');
      state.toastTimer = 0;
      state.modal = 'fail';
    }

    function useHintTool() {
      const p = state.play;
      if (!p || p.finished) return;
      const run = function () {
        const movable = Physics.findMovableBlock(p.world);
        if (!movable) {
          showToast('当前无直接畅通箭，试试洗牌或粉碎！');
          return;
        }
        p.hintBlockId = movable.id;
        p.hammerMode = false;
        audio.playButton();
        platform.vibrate('light');
        state.toastTimer = 0;
      };

      if (p.freeHints > 0) {
        p.freeHints--;
        run();
      } else {
        platform.showRewardedAd(run, function (msg) {
          showToast(msg || '未完成观看，暂未解锁提示');
        });
      }
    }

    function useHammerTool() {
      const p = state.play;
      if (!p || p.finished) return;
      p.hintBlockId = 0;
      if (p.hammerMode) {
        p.hammerMode = false;
        return;
      }
      if (p.freeHammers > 0) {
        p.hammerMode = true;
        audio.playButton();
        state.toastTimer = 0;
      } else {
        platform.showRewardedAd(
          function () {
            p.freeHammers++;
            p.hammerMode = true;
            audio.playButton();
            state.toastTimer = 0;
          },
          function (msg) {
            showToast(msg || '未完成观看，暂未获得粉碎锤');
          }
        );
      }
    }

    function useShuffleTool() {
      const p = state.play;
      if (!p || p.finished) return;
      const run = function () {
        const active = Physics.getActiveBlocks(p.world);
        if (active.length === 0) return;
        const dirMap = LevelGen.reshuffleBlocks(p.world.rows, p.world.cols, active, p.world.pillars, Date.now());
        if (!dirMap) {
          showToast('当前格局过紧，建议用物理粉碎打开缺口！');
          return;
        }
        for (let i = 0; i < active.length; i++) {
          const b = active[i];
          if (dirMap[b.id]) b.dir = dirMap[b.id];
          if (b.ice > 0) b.ice = Math.max(0, b.ice - 1);
          if (b.locked) b.locked = false;
          b.scaleX = 1.15;
          b.scaleY = 0.85;
          b.flashWhite = 0.25;
        }
        p.hintBlockId = 0;
        p.hammerMode = false;
        audio.playShuffle();
        platform.vibrate('medium');
        showToast('已重新排列方向，解除锁链并削去一层冰');
      };

      if (p.freeShuffles > 0) {
        p.freeShuffles--;
        run();
      } else {
        platform.showRewardedAd(run, function (msg) {
          showToast(msg || '未完成观看，暂未解锁洗向');
        });
      }
    }

    function handleBlockTap(x, y) {
      const p = state.play;
      if (!p || p.finished) return;
      const world = p.world;

      let target = null;
      for (let i = 0; i < world.blocks.length; i++) {
        const b = world.blocks[i];
        if (b.state !== 'idle') continue;
        if (x >= b.x && x <= b.x + b.pw && y >= b.y && y <= b.y + b.ph) {
          target = b;
          break;
        }
      }
      if (!target) return;

      state.toastTimer = 0;
      const usingHammer = p.hammerMode;
      const ev = Physics.tapBlock(world, target, usingHammer);

      if (ev.type === 'shattered') {
        p.hammerMode = false;
        p.freeHammers = Math.max(0, p.freeHammers - 1);
        p.hintBlockId = 0;
        p.remaining = Physics.countRemaining(world);
        state.stats.totalArrows = (state.stats.totalArrows || 0) + 1;
        audio.playShatter();
        if (ev.thawed && ev.thawed.length > 0) audio.playIceCrack();
        if (ev.unlocked && ev.unlocked.length > 0) audio.playUnlock();
        platform.vibrate('heavy');
        if (p.remaining === 0) triggerWin();
      } else if (ev.type === 'locked') {
        audio.playLocked();
        platform.vibrate('light');
      } else if (ev.type === 'frozen') {
        audio.playFrozen();
        platform.vibrate('light');
      } else if (ev.type === 'escape') {
        p.hintBlockId = 0;
        p.combo = p.comboTimer > 0 ? p.combo + 1 : 1;
        if (ev.isBomb) p.combo++;
        p.comboTimer = 2.2;
        if (p.combo > p.maxCombo) p.maxCombo = p.combo;

        state.stats.totalArrows = (state.stats.totalArrows || 0) + 1;
        if (ev.isBomb) {
          audio.playBomb();
          platform.vibrate('heavy');
          Physics.spawnFloatText(world, target.homeX + target.pw * 0.5, target.homeY, '爆破！', '#FDE047');
        } else {
          audio.playEscape(p.combo);
          platform.vibrate('light');
          if (p.combo >= 3) {
            Physics.spawnFloatText(
              world,
              target.homeX + target.pw * 0.5,
              target.homeY,
              (p.combo >= 4 ? '超燃 ×' : '连击 ×') + p.combo,
              p.combo >= 4 ? '#FDE047' : '#7DD3FC'
            );
          }
        }

        if (ev.thawed && ev.thawed.length > 0) audio.playIceCrack();
        if (ev.unlocked && ev.unlocked.length > 0) audio.playUnlock();
      } else if (ev.type === 'blocked') {
        p.combo = 0;
        p.comboTimer = 0;
      }
    }

    function hitTestUI(x, y) {
      for (let i = state.hitAreas.length - 1; i >= 0; i--) {
        const h = state.hitAreas[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
      }
      return null;
    }

    function handleButton(id) {
      audio.unlock();
      audio.playButton();

      if (id === 'toggle_sound') {
        state.soundEnabled = audio.toggle();
        showToast(state.soundEnabled ? '音效已开启' : '音效已静音');
      } else if (id === 'show_help') {
        state.toastTimer = 0;
        state.modal = 'help';
        startDemo();
      } else if (id === 'demo_pause') {
        state.demo.paused = !state.demo.paused;
      } else if (id === 'demo_replay') {
        startDemo();
      } else if (id === 'close_help') {
        state.demo = null;
        state.modal = null;
      } else if (id === 'go_home') {
        state.toastTimer = 0;
        state.screen = 'home';
        state.modal = null;
      } else if (id === 'start_campaign') {
        startLevel(state.stats.currentLevel || 1, false);
      } else if (id === 'jump_lv1') {
        startLevel(1, false);
      } else if (id === 'jump_lv3') {
        startLevel(3, false);
      } else if (id === 'jump_lv5') {
        startLevel(5, false);
      } else if (id === 'jump_lv8') {
        startLevel(8, false);
      } else if (id === 'start_daily') {
        startLevel(1, true);
      } else if (id === 'tool_hint') {
        useHintTool();
      } else if (id === 'tool_hammer') {
        useHammerTool();
      } else if (id === 'tool_shuffle') {
        useShuffleTool();
      } else if (id === 'restart_level' && state.play) {
        startLevel(state.play.levelData.levelNum, state.play.levelData.isDaily);
      } else if (id === 'revive_hearts' && state.play) {
        platform.showRewardedAd(
          function () {
            state.play.hearts = 3;
            state.play.finished = false;
            state.modal = null;
            audio.playShuffle();
            showToast('已恢复 3 颗红心，继续挑战！');
          },
          function (msg) {
            showToast(msg || '未完成观看，暂未复活');
          }
        );
      } else if (id === 'next_level' && state.play) {
        if (state.play.levelData.isDaily) {
          startLevel(state.stats.currentLevel || 1, false);
        } else {
          startLevel(state.play.levelData.levelNum + 1, false);
        }
      } else if (id === 'share_win' && state.play) {
        const p = state.play;
        const shareText =
          '🎯 箭箭脱困 · ' + p.levelData.title + '\n' +
          '⏱ 用时 ' + Math.round(p.elapsed) + '秒 | 🔥 最高连击 ×' + p.maxCombo + ' | ❤️ 剩' + p.hearts + '心\n' +
          '清空了 ' + p.totalBlocks + ' 根箭，来挑战我的纪录吧！';
        const res = platform.shareResult(shareText, '箭箭脱困：我 ' + Math.round(p.elapsed) + ' 秒清空「' + p.levelData.title + '」，来挑战我的纪录吧！');
        if (res === 'copied') showToast('战报已复制到剪贴板');
        else if (res === 'shared') showToast('已调起微信分享！');
      }
    }

    function onTap(x, y) {
      if (!state.hitAreas.length) return;
      audio.unlock();
      const hit = hitTestUI(x, y);
      if (hit) {
        const screen = state.screen;
        const modal = state.modal;
        handleButton(hit.id);
        // A second touch before the next frame must not use a dismissed panel.
        if (state.screen !== screen || state.modal !== modal) state.hitAreas = [];
        return;
      }
      if (state.modal) return;
      if (state.screen === 'play') {
        handleBlockTap(x, y);
      }
    }

    function update(dt) {
      state.time += dt;
      if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - dt);

      if (state.demo) updateDemo(dt);
      if (state.screen === 'home') return;

      const p = state.play;
      if (!p) return;

      if (!p.finished && !state.modal) {
        p.elapsed += dt;
        if (p.comboTimer > 0) {
          p.comboTimer = Math.max(0, p.comboTimer - dt);
          if (p.comboTimer === 0) p.combo = 0;
        }
      }

      Physics.step(p.world, dt, function () {
        // Triggered right at exact collision impact frame!
        audio.playBonk();
        platform.vibrate('medium');
        if (!p.finished) {
          p.hearts = Math.max(0, p.hearts - 1);
          if (p.hearts === 0) {
            triggerFail();
          }
        }
      });

      const rem = Physics.countRemaining(p.world);
      p.remaining = rem;
      if (rem === 0 && !p.finished) {
        triggerWin();
      }
    }

    function start() {
      platform.bindInput({ onTap: onTap });
      platform.onLoop(function (dt) {
        update(dt);
        platform.beginFrame(Renderer.THEME.bg);
        Renderer.render(platform.ctx, state, platform.getView());
        platform.endFrame();
      });
    }

    return {
      start: start,
      state: state,
      startLevel: startLevel
    };
  }

  const exported = { createGame: createGame };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.ArrowPop = root.ArrowPop || {};
    root.ArrowPop.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
