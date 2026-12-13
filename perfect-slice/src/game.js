(function (root) {
  const STORAGE_KEY = 'perfect_slice_stats_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const Geometry = deps.geometry;
    const Levels = deps.levels;
    const Renderer = deps.renderer;

    const todayKey = PRNG.getDateKey();
    const defaultStats = {
      currentLevel: 1,
      levelsCleared: 0,
      perfectCuts: 0,
      streak: 0,
      bestStreak: 0,
      seenRules: false,
      dailyBest: {}
    };
    const loadedStats = platform.getStorage(STORAGE_KEY, null);
    const stats = Object.assign({}, defaultStats, loadedStats || {});
    stats.dailyBest = stats.dailyBest || {};

    // Subtle ambient floating Bauhaus shapes on Home screen
    const bgShapes = [];
    const bgRng = PRNG.createRng('perfect-slice-home-bg');
    for (let i = 0; i < 9; i++) {
      bgShapes.push({
        x: bgRng() * platform.DESIGN_W,
        y: bgRng() * platform.DESIGN_H,
        size: 20 + bgRng() * 26,
        kind: i % 3,
        rot: bgRng() * Math.PI * 2,
        vrot: (bgRng() - 0.5) * 0.35,
        vy: -8 - bgRng() * 12,
        color: Levels.PALETTES[i % Levels.PALETTES.length].main
      });
    }

    const state = {
      screen: 'home', // 'home' | 'play'
      modal: null,    // null | 'rules' | 'daily_summary'
      todayKey: todayKey,
      soundEnabled: audio.isEnabled(),
      stats: stats,
      time: 0,
      toastMsg: '',
      toastTimer: 0,
      hitAreas: [],
      bgShapes: bgShapes,
      play: null
    };

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg, duration) {
      state.toastMsg = msg;
      state.toastTimer = duration || 2.2;
    }

    function makePlayState(level, extra) {
      const prev = extra || {};
      return {
        level: level,
        phase: 'aim', // 'aim' | 'sliced'
        drag: { active: false, x1: 0, y1: 0, x2: 0, y2: 0 },
        sliceResult: null,
        evalResult: null,
        sliceTime: 0,
        sepProgress: 0,
        revealProgress: 0,
        slashFlash: 0,
        shakeTimer: 0,
        shakeDuration: 0.16,
        shakeMag: 5,
        soundResultPlayed: false,
        lastTickBucket: -1,
        particles: [],
        streak: prev.streak !== undefined ? prev.streak : state.stats.streak || 0,
        freeRetries: prev.freeRetries !== undefined ? prev.freeRetries : 1,
        levelCountedClear: Boolean(prev.levelCountedClear),
        perfectCounted: Boolean(prev.perfectCounted),
        dailyData: prev.dailyData || null,
        dailyResults: prev.dailyResults || [],
        dailyMulligansLeft: prev.dailyMulligansLeft !== undefined ? prev.dailyMulligansLeft : 1,
        dailyPerfectTracked: prev.dailyPerfectTracked || {},
        dailySummary: prev.dailySummary || null
      };
    }

    function maybeAutoOpenRules() {
      if (!state.stats.seenRules) {
        state.stats.seenRules = true;
        persistStats();
        state.modal = 'rules';
      }
    }

    function startClassic(levelNum) {
      const lv = levelNum || state.stats.currentLevel || 1;
      const level = Levels.generateClassicLevel(lv, platform.getSafeTop());
      state.play = makePlayState(level, {
        streak: state.stats.streak || 0,
        freeRetries: 1
      });
      state.screen = 'play';
      state.modal = null;
      maybeAutoOpenRules();
    }

    function startDaily(dateKey) {
      const key = dateKey || state.todayKey;
      const dailyData = Levels.generateDailyChallenge(key, platform.getSafeTop());
      state.play = makePlayState(dailyData.levels[0], {
        dailyData: dailyData,
        dailyResults: [],
        dailyMulligansLeft: 1,
        dailyPerfectTracked: {},
        dailySummary: null
      });
      state.screen = 'play';
      state.modal = null;
      maybeAutoOpenRules();
    }

    function spawnSliceParticles(sliceRes, palette) {
      const particles = [];
      const segs =
        sliceRes.seamSegments && sliceRes.seamSegments.length
          ? sliceRes.seamSegments
          : [sliceRes.line];
      const colors = ['#FFFFFF', palette.main, palette.light, '#F59E0B', '#1C1917'];
      const total = 30;

      for (let i = 0; i < total; i++) {
        const seg = segs[i % segs.length];
        const t = Math.random();
        const px = seg.x1 + (seg.x2 - seg.x1) * t;
        const py = seg.y1 + (seg.y2 - seg.y1) * t;
        const side = i % 2 === 0 ? 1 : -1;
        const spread = (Math.random() - 0.5) * 1.4;
        const speed = 75 + Math.random() * 190;
        const vx =
          (sliceRes.normal.x * side * 0.78 + sliceRes.tangent.x * spread) * speed;
        const vy =
          (sliceRes.normal.y * side * 0.78 + sliceRes.tangent.y * spread) * speed - 35;

        particles.push({
          x: px,
          y: py,
          vx: vx,
          vy: vy,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          size: 3 + Math.random() * 4.5,
          kind: i % 3 === 0 ? 'shard' : 'spark',
          color: colors[i % colors.length],
          life: 0.42 + Math.random() * 0.45,
          maxLife: 0.87
        });
      }
      return particles;
    }

    function executeSlice(line) {
      const p = state.play;
      if (!p || p.phase !== 'aim') return { valid: false, reason: 'not_aiming' };
      const level = p.level;
      const sliceRes = Geometry.slicePolygon(level.poly, level.triangles, line);

      if (!sliceRes.valid) {
        audio.playInvalid();
        platform.vibrate('light');
        p.shakeTimer = 0.28;
        p.shakeDuration = 0.28;
        p.shakeMag = 7;
        showToast('刀线未切中图形，请一刀划穿！', 2.0);
        return sliceRes;
      }

      const evalRes = Levels.evaluateCut(sliceRes, level);
      p.phase = 'sliced';
      p.sliceResult = sliceRes;
      p.evalResult = evalRes;
      p.sliceTime = 0;
      p.sepProgress = 0;
      p.revealProgress = 0;
      p.slashFlash = 1.0;
      p.shakeTimer = 0.14;
      p.shakeDuration = 0.14;
      p.shakeMag = 4.5;
      p.soundResultPlayed = false;
      p.lastTickBucket = -1;
      p.particles = spawnSliceParticles(sliceRes, level.palette);

      audio.playSlash();
      platform.vibrate('medium');

      if (level.mode === 'classic') {
        if (evalRes.passed) {
          if (!p.levelCountedClear) {
            p.levelCountedClear = true;
            state.stats.levelsCleared = (state.stats.levelsCleared || 0) + 1;
            state.stats.currentLevel = Math.max(
              state.stats.currentLevel || 1,
              level.levelNum + 1
            );
            const streakInc = evalRes.isPerfect ? 2 : 1;
            p.streak = (p.streak || 0) + streakInc;
            state.stats.streak = p.streak;
          }
          if (evalRes.isPerfect && !p.perfectCounted) {
            p.perfectCounted = true;
            state.stats.perfectCuts = (state.stats.perfectCuts || 0) + 1;
          }
          if (p.streak > (state.stats.bestStreak || 0)) {
            state.stats.bestStreak = p.streak;
          }
          persistStats();
        }
      } else if (level.mode === 'daily') {
        const idx = level.dailyIndex;
        p.dailyResults[idx] = {
          shapeName: level.shapeName,
          pctA: sliceRes.pctA,
          pctB: sliceRes.pctB,
          error: sliceRes.error,
          accuracy: evalRes.accuracy,
          tier: evalRes.tier
        };
        if (evalRes.isPerfect && !p.dailyPerfectTracked[idx]) {
          p.dailyPerfectTracked[idx] = true;
          state.stats.perfectCuts = (state.stats.perfectCuts || 0) + 1;
        }
        if (idx >= 4) {
          const summary = Levels.summarizeDaily(p.dailyData.dateKey, p.dailyResults);
          p.dailySummary = summary;
          const prevBest = state.stats.dailyBest[summary.dateKey];
          if (!prevBest || summary.totalError < prevBest.totalError) {
            state.stats.dailyBest[summary.dateKey] = {
              totalError: Number(summary.totalError.toFixed(2)),
              avgAccuracy: Number(summary.avgAccuracy.toFixed(2)),
              rankTitle: summary.rankTitle
            };
          }
        }
        persistStats();
      }

      return sliceRes;
    }

    function retryCurrentCut(consumeFreeRetry) {
      const p = state.play;
      if (!p) return;
      if (consumeFreeRetry && p.freeRetries > 0) {
        p.freeRetries--;
      }
      p.phase = 'aim';
      p.drag = { active: false, x1: 0, y1: 0, x2: 0, y2: 0 };
      p.sliceResult = null;
      p.evalResult = null;
      p.sliceTime = 0;
      p.sepProgress = 0;
      p.revealProgress = 0;
      p.slashFlash = 0;
      p.particles = [];
      p.soundResultPlayed = false;
    }

    function advanceDailyCut() {
      const p = state.play;
      if (!p || !p.dailyData) return;
      const nextIdx = p.level.dailyIndex + 1;
      if (nextIdx >= p.dailyData.levels.length) {
        openDailySummary();
        return;
      }
      const nextLevel = p.dailyData.levels[nextIdx];
      state.play = makePlayState(nextLevel, {
        dailyData: p.dailyData,
        dailyResults: p.dailyResults,
        dailyMulligansLeft: p.dailyMulligansLeft,
        dailyPerfectTracked: p.dailyPerfectTracked,
        dailySummary: p.dailySummary
      });
    }

    function openDailySummary() {
      const p = state.play;
      if (!p || !p.dailyData) return;
      if (!p.dailySummary && p.dailyResults.length >= 5) {
        p.dailySummary = Levels.summarizeDaily(p.dailyData.dateKey, p.dailyResults);
      }
      if (p.dailySummary) {
        audio.playDailyFinish();
        platform.vibrate('heavy');
        state.modal = 'daily_summary';
      }
    }

    function shareCurrentResult() {
      const p = state.play;
      let text = '📐 完美一刀切 · 你能一刀切出 50.0% : 50.0% 吗？来挑战！';
      let title = text;

      if (p && p.dailySummary) {
        text = p.dailySummary.shareText;
        title = p.dailySummary.shareHeadline;
      } else if (p && p.sliceResult && p.evalResult) {
        const dispA = Math.round(p.sliceResult.pctA * 10) / 10;
        const dispB = Number((100 - dispA).toFixed(1));
        title =
          '📐 完美一刀切 第' +
          p.level.levelNum +
          '关「' +
          p.level.shapeName +
          '」一刀切出 ' +
          dispA.toFixed(1) +
          '% : ' +
          dispB.toFixed(1) +
          '% ' +
          p.evalResult.stamp;
        text = title + ' | 来试试你能有多准！';
      }

      const res = platform.shareResult(text, title);
      if (res === 'copied') {
        showToast('战绩已复制到剪贴板，快去炫耀吧！');
      } else if (res === 'shared') {
        showToast('已拉起微信好友分享！');
      } else {
        showToast('已生成战绩卡片！');
      }
      return { status: res, text: text, title: title };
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

    function handleButton(hit) {
      audio.playButton();
      platform.vibrate('light');

      switch (hit.id) {
        case 'btn_sound':
          state.soundEnabled = audio.toggle();
          showToast(state.soundEnabled ? '音效已开启' : '音效已静音', 1.4);
          break;
        case 'btn_rules':
          state.modal = 'rules';
          break;
        case 'modal_close_rules':
          state.modal = null;
          break;
        case 'home_start_classic':
          startClassic(state.stats.currentLevel || 1);
          break;
        case 'home_start_daily':
          startDaily(state.todayKey);
          break;
        case 'btn_home':
        case 'modal_daily_home':
          // If leaving after an unresolved classic fail, reset streak cleanly
          if (
            state.play &&
            state.play.level.mode === 'classic' &&
            state.play.phase === 'sliced' &&
            state.play.evalResult &&
            !state.play.evalResult.passed
          ) {
            state.stats.streak = 0;
            persistStats();
          }
          state.screen = 'home';
          state.modal = null;
          break;
        case 'btn_next':
          if (state.play) {
            startClassic(state.play.level.levelNum + 1);
          }
          break;
        case 'btn_retry':
          retryCurrentCut(true);
          showToast('已重置刀线，再来一刀！', 1.4);
          break;
        case 'btn_ad_retry':
          platform.showRewardedAd(
            function () {
              retryCurrentCut(false);
              showToast('激励重切已就绪，保留连胜继续切！', 1.8);
            },
            function (msg) {
              showToast(msg || '未完成观看，暂未解锁重切');
            }
          );
          break;
        case 'btn_reset_level':
          state.stats.streak = 0;
          persistStats();
          if (state.play) {
            startClassic(state.play.level.levelNum);
            showToast('已重置本关，再接再厉！', 1.5);
          }
          break;
        case 'btn_daily_mulligan':
          if (state.play && state.play.dailyMulligansLeft > 0) {
            platform.showRewardedAd(
              function () {
                state.play.dailyMulligansLeft--;
                state.play.dailyResults[state.play.level.dailyIndex] = undefined;
                state.play.dailySummary = null;
                retryCurrentCut(false);
                showToast('已解锁本刀重切机会，瞄准 50.0%！', 1.8);
              },
              function (msg) {
                showToast(msg || '未完成观看，暂未解锁重切');
              }
            );
          }
          break;
        case 'btn_daily_next':
          advanceDailyCut();
          break;
        case 'btn_daily_summary':
          openDailySummary();
          break;
        case 'btn_share':
        case 'modal_daily_share':
          shareCurrentResult();
          break;
        case 'modal_daily_replay':
          startDaily(state.todayKey);
          break;
        default:
          break;
      }
    }

    function handlePointerDown(x, y) {
      audio.unlock();
      const hit = hitTest(x, y);
      if (hit) {
        handleButton(hit);
        return;
      }

      if (state.modal) {
        // Tapping backdrop of rules closes rules cleanly
        if (state.modal === 'rules') {
          state.modal = null;
        }
        return;
      }

      if (state.screen === 'play' && state.play && state.play.phase === 'aim') {
        const st = state.play.level.stage;
        if (y >= st.y - 26 && y <= st.y + st.height + 26) {
          state.play.drag = { active: true, x1: x, y1: y, x2: x, y2: y };
          audio.playAimStart();
        }
      }
    }

    function handlePointerMove(x, y) {
      if (
        state.screen === 'play' &&
        !state.modal &&
        state.play &&
        state.play.phase === 'aim' &&
        state.play.drag &&
        state.play.drag.active
      ) {
        state.play.drag.x2 = x;
        state.play.drag.y2 = y;
      }
    }

    function handlePointerUp(x, y) {
      if (
        state.screen === 'play' &&
        !state.modal &&
        state.play &&
        state.play.phase === 'aim' &&
        state.play.drag &&
        state.play.drag.active
      ) {
        const d = state.play.drag;
        d.x2 = x;
        d.y2 = y;
        d.active = false;

        const len = Math.sqrt((d.x2 - d.x1) * (d.x2 - d.x1) + (d.y2 - d.y1) * (d.y2 - d.y1));
        if (len >= 26) {
          executeSlice({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 });
        }
      }
    }

    function handlePointerCancel() {
      if (state.play && state.play.drag) {
        state.play.drag.active = false;
      }
    }

    function step(dt) {
      state.time += dt;
      if (state.toastTimer > 0) {
        state.toastTimer = Math.max(0, state.toastTimer - dt);
      }

      // Animate home ambient origami silhouettes
      if (state.screen === 'home') {
        for (let i = 0; i < state.bgShapes.length; i++) {
          const s = state.bgShapes[i];
          s.y += s.vy * dt;
          s.rot += s.vrot * dt;
          if (s.y < -60) {
            s.y = platform.DESIGN_H + 60;
          }
        }
      }

      // Animate play state physics & counters
      const p = state.play;
      if (state.screen === 'play' && p) {
        if (p.shakeTimer > 0) {
          p.shakeTimer = Math.max(0, p.shakeTimer - dt);
        }

        if (p.phase === 'sliced') {
          p.sliceTime += dt;
          p.sepProgress = Math.min(1, p.sliceTime / 0.48);
          p.revealProgress = Math.min(1, p.sliceTime / 0.52);
          p.slashFlash = Math.max(0, p.slashFlash - dt * 3.1);

          // Subtle rolling caliper ticks during percentage reveal
          if (p.revealProgress < 0.96) {
            const bucket = Math.floor(p.revealProgress * 6);
            if (bucket > p.lastTickBucket) {
              p.lastTickBucket = bucket;
              audio.playCountTick(p.revealProgress);
            }
          }

          // Trigger result sound stamp when counter settles
          if (p.sliceTime >= 0.48 && !p.soundResultPlayed && p.evalResult) {
            p.soundResultPlayed = true;
            if (p.evalResult.tier === 'perfect') {
              audio.playPerfect();
              platform.vibrate('heavy');
            } else if (p.evalResult.tier === 'great') {
              audio.playGreat();
              platform.vibrate('medium');
            } else if (p.evalResult.passed || p.level.mode === 'daily') {
              audio.playPass();
            } else {
              audio.playFail();
              platform.vibrate('heavy');
            }
          }

          // Step geometric sparks & origami shards
          for (let i = p.particles.length - 1; i >= 0; i--) {
            const pt = p.particles[i];
            pt.life -= dt;
            if (pt.life <= 0) {
              p.particles.splice(i, 1);
              continue;
            }
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.vy += 320 * dt;
            pt.vx *= 0.97;
            pt.rot += pt.vrot * dt;
          }
        }
      }
    }

    function start() {
      platform.bindInput({
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel
      });

      platform.onLoop(function (dt) {
        step(dt);
        platform.beginFrame('#FAF8F5');
        Renderer.render(platform.ctx, state, platform);
        platform.endFrame();
      });
    }

    return {
      state: state,
      start: start,
      startClassic: startClassic,
      startDaily: startDaily,
      openRules: function () {
        state.modal = 'rules';
      },
      closeModal: function () {
        state.modal = null;
      },
      executeSlice: executeSlice,
      openDailySummary: openDailySummary,
      shareCurrentResult: shareCurrentResult
    };
  }

  const exported = { createGame: createGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.PerfectSlice = root.PerfectSlice || {};
    root.PerfectSlice.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
