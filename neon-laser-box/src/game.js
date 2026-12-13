(function (root) {
  const STORAGE_KEY = 'neon_laser_box_stats_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const OpticsEngine = deps.opticsEngine;
    const BlackBoxEngine = deps.blackBoxEngine;
    const Renderer = deps.renderer;

    const todayKey = PRNG.getDateKey();
    const saved = platform.getStorage(STORAGE_KEY, null) || {};
    const stats = {
      opticsLevel: saved.opticsLevel || 1,
      opticsCleared: saved.opticsCleared || 0,
      opticsDailyDone: saved.opticsDailyDone || {},
      bbPlayed: saved.bbPlayed || 0,
      bbPerfect: saved.bbPerfect || 0,
      bbDailyDone: saved.bbDailyDone || {},
      seenOpticsRules: Boolean(saved.seenOpticsRules),
      seenBlackBoxRules: Boolean(saved.seenBlackBoxRules)
    };

    const state = {
      screen: 'home', // 'home' | 'optics' | 'blackbox'
      modal: null,    // null | 'rules-optics' | 'rules-blackbox' | 'optics-win' | 'bb-result'
      todayKey: todayKey,
      soundEnabled: audio && typeof audio.isEnabled === 'function' ? audio.isEnabled() : true,
      stats: stats,
      time: 0,
      toastMsg: '',
      toastTimer: 0,
      particles: [],
      hitAreas: [],
      optics: null,
      blackbox: null
    };

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg, duration) {
      state.toastMsg = msg;
      state.toastTimer = duration || 2.1;
    }

    function spawnBurst(x, y, color, count) {
      const n = count || 12;
      for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n + Math.random() * 0.5;
        const speed = 35 + Math.random() * 110;
        const life = 0.35 + Math.random() * 0.4;
        state.particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 2.2 + Math.random() * 2.5,
          color: color || '#38BDF8',
          life: life,
          maxLife: life
        });
      }
    }

    function targetAngleForOrient(orient) {
      return orient === '/' ? -Math.PI * 0.25 : Math.PI * 0.25;
    }

    function startOptics(levelNum, isDaily, options) {
      const opts = options || {};
      const num = levelNum || state.stats.opticsLevel || 1;
      const lv = OpticsEngine.generateLevel(num, {
        isDaily: Boolean(isDaily),
        dateKey: opts.dateKey || state.todayKey,
        seed: opts.seed
      });
      const tr = OpticsEngine.traceLasers(lv);
      const angles = {};
      for (let i = 0; i < lv.optics.length; i++) {
        angles[lv.optics[i].id] = targetAngleForOrient(lv.optics[i].orient);
      }

      state.optics = {
        level: lv,
        trace: tr,
        opticAngles: angles,
        moves: 0,
        elapsed: 0,
        freeHints: 1,
        solved: false,
        winDelayTimer: 0
      };
      state.screen = 'optics';
      state.modal = null;

      if (!state.stats.seenOpticsRules && !opts.skipAutoRules) {
        state.stats.seenOpticsRules = true;
        persistStats();
        state.modal = 'rules-optics';
      }
    }

    function triggerOpticsWin() {
      const op = state.optics;
      if (!op || op.solved) return;
      op.solved = true;
      op.winDelayTimer = 0.48;

      if (audio) audio.playWin();
      platform.vibrate('heavy');

      spawnBurst(120, 320, '#38BDF8', 18);
      spawnBurst(270, 320, '#34D399', 18);
      spawnBurst(195, 250, '#FBBF24', 18);

      const s = state.stats;
      s.opticsCleared = (s.opticsCleared || 0) + 1;
      if (op.level.isDaily) {
        s.opticsDailyDone = s.opticsDailyDone || {};
        s.opticsDailyDone[state.todayKey] = {
          moves: op.moves,
          time: Math.round(op.elapsed)
        };
      } else {
        s.opticsLevel = Math.max(s.opticsLevel || 1, op.level.levelNum + 1);
      }
      persistStats();
    }

    function startBlackBox(options) {
      const opts = options || {};
      const session = BlackBoxEngine.createSession({
        size: opts.size || (opts.isDaily ? 8 : 6),
        atomCount: opts.atomCount,
        isDaily: Boolean(opts.isDaily),
        dateKey: opts.dateKey || state.todayKey,
        seed: opts.seed,
        fixedAtoms: opts.fixedAtoms
      });

      state.blackbox = {
        session: session,
        placedCount: 0,
        elapsed: 0,
        toolMode: 'atom', // 'atom' | 'mark'
        freeHints: 1,
        highlightPorts: {},
        highlightTimer: 0,
        revealProgress: 0,
        resultModalShownOnce: false
      };
      state.screen = 'blackbox';
      state.modal = null;

      if (!state.stats.seenBlackBoxRules && !opts.skipAutoRules) {
        state.stats.seenBlackBoxRules = true;
        persistStats();
        state.modal = 'rules-blackbox';
      }
    }

    function useOpticsHint() {
      const op = state.optics;
      if (!op || op.solved) return;

      const execute = function () {
        const res = OpticsEngine.applyHint(op.level);
        if (!res.applied) {
          showToast('当前镜面角度已对齐或无可提示目标');
          return;
        }
        op.trace = res.trace;
        op.moves++;
        if (audio) audio.playHint();
        platform.vibrate('medium');
        showToast('💡 已将 1 枚关键镜面锁定至正确角度！');

        if (op.trace.solved) {
          triggerOpticsWin();
        }
      };

      if (op.freeHints > 0) {
        op.freeHints--;
        execute();
      } else {
        platform.showRewardedAd(
          function () { execute(); },
          function (msg) { showToast(msg || '未完成视频观看'); }
        );
      }
    }

    function useBlackBoxHint() {
      const bb = state.blackbox;
      if (!bb || bb.session.revealed) return;

      const execute = function () {
        const res = BlackBoxEngine.applyAtomHint(bb.session);
        if (!res.applied) {
          showToast('全部隐藏原子位置均已标记！');
          return;
        }
        bb.placedCount = res.placedCount;
        if (audio) audio.playHint();
        platform.vibrate('medium');
        showToast('💡 量子扫描锁定 1 枚隐藏原子！');
      };

      if (bb.freeHints > 0) {
        bb.freeHints--;
        execute();
      } else {
        platform.showRewardedAd(
          function () { execute(); },
          function (msg) { showToast(msg || '未完成视频观看'); }
        );
      }
    }

    function triggerBlackBoxReveal() {
      const bb = state.blackbox;
      if (!bb || bb.session.revealed) return null;
      const placed = BlackBoxEngine.getPlacedAtomCount(bb.session);
      bb.placedCount = placed;

      if (placed < bb.session.atomCount) {
        const remain = bb.session.atomCount - placed;
        showToast('请再放置 ' + remain + ' 个 ⚛️ 原子后再揭晓验证');
        platform.vibrate('light');
        return null;
      }

      const res = BlackBoxEngine.verifyReveal(bb.session);
      bb.revealProgress = 0;
      bb.resultModalShownOnce = false;

      if (audio) audio.playRevealShow(res.perfect);
      platform.vibrate('heavy');

      if (res.perfect) {
        spawnBurst(195, 310, '#34D399', 24);
        spawnBurst(195, 310, '#38BDF8', 18);
      }

      const s = state.stats;
      s.bbPlayed = (s.bbPlayed || 0) + 1;
      if (res.perfect) s.bbPerfect = (s.bbPerfect || 0) + 1;
      if (bb.session.isDaily) {
        s.bbDailyDone = s.bbDailyDone || {};
        s.bbDailyDone[state.todayKey] = {
          perfect: res.perfect,
          probes: res.probeCount,
          rank: res.rank.title
        };
      }
      persistStats();
      return res;
    }

    function handleOpticsCellTap(r, c, hitRect) {
      const op = state.optics;
      if (!op || op.solved) return;
      const prevLit = op.trace.litCount;
      const res = OpticsEngine.toggleOptic(op.level, r, c);

      if (res.locked) {
        if (audio) audio.playLocked();
        showToast('该镜面已由提示锁定为正确角度');
        return;
      }
      if (!res.changed) return;

      op.trace = res.trace;
      op.moves++;
      if (audio) audio.playMirrorFlip(res.cell.type === 'splitter');
      platform.vibrate('light');

      if (hitRect) {
        spawnBurst(
          hitRect.x + hitRect.w * 0.5,
          hitRect.y + hitRect.h * 0.5,
          res.cell.type === 'splitter' ? '#A78BFA' : '#38BDF8',
          8
        );
      }

      if (op.trace.litCount > prevLit && !op.trace.solved) {
        if (audio) audio.playTargetLit(op.trace.litCount);
      }
      if (op.trace.solved) {
        triggerOpticsWin();
      }
    }

    function handleBlackBoxPortTap(portId, hitRect) {
      const bb = state.blackbox;
      if (!bb || bb.session.revealed) return;
      const res = BlackBoxEngine.fireLaser(bb.session, portId);

      if (res.alreadyFired && res.existing) {
        bb.highlightPorts = {};
        bb.highlightPorts[portId] = true;
        if (res.existing.partnerPort) bb.highlightPorts[res.existing.partnerPort] = true;
        bb.highlightTimer = 1.6;
        if (audio) audio.playButton();
        const desc =
          res.existing.outcome === 'H'
            ? '🔴 吸收 (H)'
            : res.existing.outcome === 'R'
              ? '🟡 反射 (R)'
              : '🌈 偏转配对 #' + res.existing.pairNum;
        showToast('该端口已探测：' + desc, 1.6);
        return;
      }

      if (!res.probe) return;
      const probe = res.probe;
      bb.highlightPorts = {};
      bb.highlightPorts[probe.entryPort] = true;
      if (probe.exitPort) bb.highlightPorts[probe.exitPort] = true;
      bb.highlightTimer = 2.0;

      if (audio) {
        audio.playLaserFire();
        if (probe.outcome === 'H') audio.playHitAbsorb();
        else if (probe.outcome === 'R') audio.playReflectPing();
        else audio.playExitPair(probe.pairNum);
      }
      platform.vibrate(probe.outcome === 'H' ? 'medium' : 'light');

      if (hitRect) {
        spawnBurst(hitRect.x + hitRect.w * 0.5, hitRect.y + hitRect.h * 0.5, probe.color, 9);
      }

      if (bb.session.probeCount <= 3) {
        if (probe.outcome === 'H') showToast('🔴 H 吸收：光束正面击中了隐藏原子！', 1.9);
        else if (probe.outcome === 'R') showToast('🟡 R 反射：入口斜邻或双侧夹击反射！', 1.9);
        else showToast('🌈 #' + probe.pairNum + ' 配对穿出：追踪光线弯折位置！', 1.9);
      }
    }

    function handleBlackBoxCellTap(r, c, mode) {
      const bb = state.blackbox;
      if (!bb || bb.session.revealed) return;
      const effectiveMode = mode || (bb.toolMode === 'mark' ? 'mark' : 'cycle');
      const res = BlackBoxEngine.toggleCell(bb.session, r, c, effectiveMode);
      if (!res.changed) return;

      bb.placedCount = res.placedCount;
      if (audio) audio.playAtomPlace(res.newState);
      platform.vibrate('light');

      if (res.atLimit) {
        showToast('已放满 ' + bb.session.atomCount + ' 枚原子，该格标记为 × 安全位', 1.7);
      }
    }

    function findHit(x, y) {
      for (let i = state.hitAreas.length - 1; i >= 0; i--) {
        const h = state.hitAreas[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          return h;
        }
      }
      return null;
    }

    function handleTap(x, y) {
      if (audio) audio.unlock();
      const hit = findHit(x, y);
      if (!hit) return;

      const id = hit.id;
      const data = hit.data;

      if (id === 'toggle-sound') {
        if (audio) {
          state.soundEnabled = audio.toggle();
          if (state.soundEnabled) audio.playButton();
        }
        return;
      }

      if (id === 'close-modal') {
        if (audio) audio.playButton();
        state.modal = null;
        return;
      }

      if (id === 'go-home') {
        if (audio) audio.playButton();
        state.screen = 'home';
        state.modal = null;
        return;
      }

      if (id === 'open-rules') {
        if (audio) audio.playButton();
        state.modal = state.screen === 'optics' ? 'rules-optics' : 'rules-blackbox';
        return;
      }

      // Home actions
      if (id === 'start-optics') {
        if (audio) audio.playButton();
        startOptics(state.stats.opticsLevel || 1, false);
        return;
      }
      if (id === 'start-optics-daily') {
        if (audio) audio.playButton();
        startOptics(1, true);
        return;
      }
      if (id === 'start-bb-daily') {
        if (audio) audio.playButton();
        startBlackBox({ isDaily: true, size: 8, atomCount: 4 });
        return;
      }
      if (id === 'start-bb-6') {
        if (audio) audio.playButton();
        startBlackBox({ isDaily: false, size: 6, atomCount: 3 });
        return;
      }
      if (id === 'start-bb-8') {
        if (audio) audio.playButton();
        startBlackBox({ isDaily: false, size: 8, atomCount: 4 });
        return;
      }

      // Optics actions
      if (id === 'optics-cell' && data) {
        handleOpticsCellTap(data.r, data.c, hit);
        return;
      }
      if (id === 'optics-hint') {
        useOpticsHint();
        return;
      }
      if (id === 'optics-reset' && state.optics) {
        if (audio) audio.playButton();
        state.optics.trace = OpticsEngine.resetLevel(state.optics.level);
        state.optics.moves = 0;
        showToast('已重置本关镜面角度');
        return;
      }
      if (id === 'optics-next' && state.optics) {
        if (audio) audio.playButton();
        startOptics(state.optics.level.levelNum + 1, false);
        return;
      }
      if (id === 'switch-to-bb') {
        if (audio) audio.playButton();
        startBlackBox({ isDaily: false, size: 6, atomCount: 3 });
        return;
      }
      if (id === 'optics-share' && state.optics) {
        if (audio) audio.playButton();
        const op = state.optics;
        const text =
          (op.level.isDaily
            ? '🪞 暗盒激光 · 今日光路 (' + state.todayKey + ')'
            : '🪞 暗盒激光 · 第 ' + op.level.levelNum + ' 关 (' + op.level.title + ')') +
          '\n✨ ' + op.moves + ' 步点亮全部 ' + op.level.targets.length + ' 枚霓虹晶体！\n来挑战《暗盒激光 · 霓虹光路》！';
        const res = platform.shareResult(text, '我用 ' + op.moves + ' 步贯通了霓虹光路，你能更快吗？');
        showToast(res === 'copied' ? '战绩已复制到剪贴板！' : '已调起分享卡片！');
        return;
      }

      // Black Box actions
      if (id === 'bb-port' && data) {
        handleBlackBoxPortTap(data.portId, hit);
        return;
      }
      if (id === 'bb-cell' && data) {
        handleBlackBoxCellTap(data.r, data.c);
        return;
      }
      if (id === 'bb-toggle-tool' && state.blackbox) {
        if (audio) audio.playButton();
        state.blackbox.toolMode = state.blackbox.toolMode === 'atom' ? 'mark' : 'atom';
        showToast(
          state.blackbox.toolMode === 'mark'
            ? '已切换：点击格子快速标记 × 安全位'
            : '已切换：点击放 ⚛️ 原子，再点标 ×'
        );
        return;
      }
      if (id === 'bb-hint') {
        useBlackBoxHint();
        return;
      }
      if (id === 'bb-clear' && state.blackbox) {
        if (audio) audio.playButton();
        BlackBoxEngine.clearMarks(state.blackbox.session);
        state.blackbox.placedCount = 0;
        showToast('已清空暗盒内所有猜测与排除标记');
        return;
      }
      if (id === 'bb-verify') {
        triggerBlackBoxReveal();
        return;
      }
      if (id === 'bb-show-result' && state.blackbox && state.blackbox.session.revealed) {
        if (audio) audio.playButton();
        state.modal = 'bb-result';
        return;
      }
      if (id === 'bb-new-game' && state.blackbox) {
        if (audio) audio.playButton();
        const sz = state.blackbox.session.size;
        startBlackBox({ isDaily: false, size: sz, atomCount: sz === 6 ? 3 : 4 });
        return;
      }
      if (id === 'bb-share' && state.blackbox && state.blackbox.session.result) {
        if (audio) audio.playButton();
        const res = state.blackbox.session.result;
        const status = platform.shareResult(
          res.shareText,
          res.rank.title + '！我在《暗盒激光》用 ' + res.probeCount + ' 束激光破译了暗盒！'
        );
        showToast(status === 'copied' ? '暗盒战绩卡已复制到剪贴板！' : '已调起战绩分享！');
      }
    }

    function handleAltTap(x, y) {
      if (audio) audio.unlock();
      if (state.modal || state.screen !== 'blackbox') return;
      const hit = findHit(x, y);
      if (hit && hit.id === 'bb-cell' && hit.data) {
        handleBlackBoxCellTap(hit.data.r, hit.data.c, 'rightclick');
      }
    }

    function update(dt) {
      const stepDt = Math.min(0.1, Math.max(0, dt || 0));
      state.time += stepDt;

      if (state.toastTimer > 0) {
        state.toastTimer = Math.max(0, state.toastTimer - stepDt);
      }

      // Particles
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= stepDt;
        if (p.life <= 0) state.particles.splice(i, 1);
      }

      // Optics animations & win transition
      if (state.screen === 'optics' && state.optics) {
        const op = state.optics;
        if (!state.modal && !op.solved) {
          op.elapsed += stepDt;
        }
        const lerpFactor = Math.min(1, 1 - Math.exp(-22 * stepDt));
        for (let i = 0; i < op.level.optics.length; i++) {
          const cell = op.level.optics[i];
          const target = targetAngleForOrient(cell.orient);
          const cur = op.opticAngles[cell.id] !== undefined ? op.opticAngles[cell.id] : target;
          op.opticAngles[cell.id] = cur + (target - cur) * lerpFactor;
        }
        if (op.solved && op.winDelayTimer > 0) {
          op.winDelayTimer -= stepDt;
          if (op.winDelayTimer <= 0 && !state.modal) {
            state.modal = 'optics-win';
          }
        }
      }

      // Black Box timer & reveal neon light show progression
      if (state.screen === 'blackbox' && state.blackbox) {
        const bb = state.blackbox;
        if (!state.modal && !bb.session.revealed) {
          bb.elapsed += stepDt;
        }
        if (bb.highlightTimer > 0) {
          bb.highlightTimer -= stepDt;
          if (bb.highlightTimer <= 0) bb.highlightPorts = {};
        }
        if (bb.session.revealed && bb.revealProgress < 1) {
          bb.revealProgress = Math.min(1, bb.revealProgress + stepDt / 0.9);
          if (bb.revealProgress >= 1 && !bb.resultModalShownOnce) {
            bb.resultModalShownOnce = true;
            state.modal = 'bb-result';
          }
        }
      }
    }

    function renderFrame() {
      platform.beginFrame('#070B14');
      Renderer.render(platform.ctx, state, platform);
      platform.endFrame();
    }

    function start() {
      platform.bindInput({
        onTap: handleTap,
        onAltTap: handleAltTap
      });

      // Render immediately so hitAreas exist on frame 0
      renderFrame();

      platform.onLoop(function (dt) {
        update(dt);
        renderFrame();
      });
    }

    return {
      start: start,
      step: function (dt) {
        update(dt);
        renderFrame();
      },
      renderFrame: renderFrame,
      handleTap: handleTap,
      handleAltTap: handleAltTap,
      startOptics: startOptics,
      startBlackBox: startBlackBox,
      triggerBlackBoxReveal: triggerBlackBoxReveal,
      getState: function () { return state; }
    };
  }

  const exported = { createGame: createGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonLaserBox = root.NeonLaserBox || {};
    root.NeonLaserBox.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
