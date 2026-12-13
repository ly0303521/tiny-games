(function (root) {
  const STORAGE_KEY = 'hue_sort_zen_stats_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const PRNG = deps.prng;
    const HueEngine = deps.hueEngine;
    const Renderer = deps.renderer;

    const todayKey = (deps.todayKey) || PRNG.getDateKey();
    const dayNumber = PRNG.getDayNumber(todayKey);

    const savedStats = platform.getStorage(STORAGE_KEY, null) || {
      streak: 0,
      bestStreak: 0,
      lastDailyDate: '',
      totalSolved: 0,
      monetCount: 0,
      campaignLevel: 1,
      dailyDone: {},
      gallery: [],
      seenRules: false
    };

    const state = {
      screen: 'home', // 'home' | 'play'
      modal: null, // null | 'rules' | 'victory'
      todayKey: todayKey,
      dayNumber: dayNumber,
      soundEnabled: audio.isEnabled(),
      stats: savedStats,
      time: 0,
      toastMsg: '',
      toastTimer: 0,
      boardRect: null,
      hitAreas: [],
      confetti: [],
      victory: null,
      dailyPreview: HueEngine.generateLevel({ isDaily: true, dateKey: todayKey }),
      campaignPreview: HueEngine.generateLevel({
        isDaily: false,
        level: savedStats.campaignLevel || 1
      }),
      session: null,
      drag: {
        active: false,
        srcIdx: null,
        startX: 0,
        startY: 0,
        curX: 0,
        curY: 0,
        dragging: false,
        hoverIdx: null
      }
    };

    function persistStats() {
      platform.setStorage(STORAGE_KEY, state.stats);
    }

    function showToast(msg) {
      state.toastMsg = msg;
      state.toastTimer = 2.2;
    }

    function refreshPreviews() {
      state.campaignPreview = HueEngine.generateLevel({
        isDaily: false,
        level: state.stats.campaignLevel || 1
      });
    }

    function updateDailyStreak() {
      const s = state.stats;
      if (s.lastDailyDate === state.todayKey) return;
      const prev = PRNG.getPrevDateKey(state.todayKey);
      if (s.lastDailyDate === prev) {
        s.streak = (s.streak || 0) + 1;
      } else {
        s.streak = 1;
      }
      s.lastDailyDate = state.todayKey;
      if (s.streak > (s.bestStreak || 0)) s.bestStreak = s.streak;
    }

    function spawnPaletteConfetti(palette) {
      const colors = palette.corners.slice();
      // Add midpoints from OKLab so confetti harmonizes like gallery petals
      colors.push(
        HueEngine.bilinearOklab(palette.corners[0], palette.corners[1], palette.corners[2], palette.corners[3], 0.5, 0.25).css,
        HueEngine.bilinearOklab(palette.corners[0], palette.corners[1], palette.corners[2], palette.corners[3], 0.5, 0.75).css
      );
      state.confetti = [];
      for (let i = 0; i < 64; i++) {
        state.confetti.push({
          x: 195 + (Math.random() - 0.5) * 180,
          y: 110 + Math.random() * 90,
          vx: (Math.random() - 0.5) * 230,
          vy: -120 - Math.random() * 210,
          w: 6 + Math.random() * 6,
          h: 4 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 9,
          color: colors[i % colors.length]
        });
      }
    }

    function spawnGoldenSparkles(slotIdx) {
      const s = state.session;
      const rect = state.boardRect;
      if (!s || !rect) return;
      const p = Renderer.slotToXY(rect, slotIdx);
      const cx = p.x + rect.tileSize * 0.5;
      const cy = p.y + rect.tileSize * 0.5;
      const golds = ['#FDE68A', '#F59E0B', '#FFFFFF', '#FCD34D'];
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.3;
        const speed = 42 + Math.random() * 78;
        s.sparkles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          size: 4.5 + Math.random() * 5,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 8,
          life: 0.55 + Math.random() * 0.3,
          maxLife: 0.85,
          color: golds[i % golds.length]
        });
      }
    }

    function startLevel(puzzle) {
      state.session = {
        puzzle: puzzle,
        grid: puzzle.initialGrid.slice(),
        locked: puzzle.anchors.slice(),
        selectedIdx: null,
        moves: 0,
        elapsed: 0,
        peeksUsed: 0,
        autoPlacesUsed: 0,
        peekTimer: 0,
        peekDuration: 1.8,
        winWaveTimer: 0,
        winWaveDuration: 0.9,
        anchorPulseSlot: null,
        anchorPulseTimer: 0,
        history: [],
        swapAnims: [],
        sparkles: [],
        solved: false
      };

      state.screen = 'play';
      state.victory = null;
      state.boardRect = Renderer.computeBoardLayout(puzzle, platform.getSafeTop());
      state.drag.active = false;
      state.drag.dragging = false;
      state.drag.srcIdx = null;
      state.drag.hoverIdx = null;

      if (!state.stats.seenRules) {
        state.stats.seenRules = true;
        persistStats();
        state.modal = 'rules';
      } else {
        state.modal = null;
      }
    }

    function startDaily() {
      const puzzle = HueEngine.generateLevel({ isDaily: true, dateKey: state.todayKey });
      startLevel(puzzle);
    }

    function startCampaign(levelOverride) {
      const lvl = levelOverride || state.stats.campaignLevel || 1;
      const puzzle = HueEngine.generateLevel({ isDaily: false, level: lvl });
      startLevel(puzzle);
    }

    function spawnFlight(tileId, fromX, fromY, toSlot, opts) {
      const s = state.session;
      const rect = state.boardRect;
      if (!s || !rect) return;
      const dest = Renderer.slotToXY(rect, toSlot);
      const dx = dest.x - fromX;
      const dy = dest.y - fromY;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const perpX = -dy / dist;
      const perpY = dx / dist;

      // Replace any active flight targeting same slot or carrying same tile
      for (let i = s.swapAnims.length - 1; i >= 0; i--) {
        if (s.swapAnims[i].toSlot === toSlot || s.swapAnims[i].tileId === tileId) {
          s.swapAnims.splice(i, 1);
        }
      }

      const cfg = opts || {};
      s.swapAnims.push({
        tileId: tileId,
        toSlot: toSlot,
        fromX: fromX,
        fromY: fromY,
        toX: dest.x,
        toY: dest.y,
        perpX: perpX,
        perpY: perpY,
        arcOffset: cfg.arcOffset || 0,
        elapsed: 0,
        duration: cfg.duration || 0.24,
        isGold: Boolean(cfg.isGold)
      });
    }

    function finalizeVictoryModal() {
      const s = state.session;
      if (!s || !state.victory) return;
      spawnPaletteConfetti(s.puzzle.palette);
      state.modal = 'victory';
    }

    function onWin() {
      const s = state.session;
      const puzzle = s.puzzle;
      s.solved = true;
      s.selectedIdx = null;
      s.winWaveDuration = 0.88;
      s.winWaveTimer = s.winWaveDuration;

      audio.playWinCascade();
      platform.vibrate('heavy');

      const rank = HueEngine.evaluateColorRank(s.moves, puzzle.minSwaps, s.elapsed);
      const emojiBar = HueEngine.buildEmojiColorBar(puzzle.palette, 6);
      const shareText = HueEngine.buildShareText(puzzle, s.moves, s.elapsed, rank);

      const st = state.stats;
      st.totalSolved = (st.totalSolved || 0) + 1;
      if (rank.tier === 'monet') {
        st.monetCount = (st.monetCount || 0) + 1;
      }

      st.gallery = st.gallery || [];
      const alreadyInGallery = st.gallery.some(function (g) {
        return g.name === puzzle.palette.name;
      });
      if (!alreadyInGallery) {
        st.gallery.push({ name: puzzle.palette.name, corners: puzzle.palette.corners.slice() });
        if (st.gallery.length > 18) st.gallery.shift();
      }

      if (puzzle.isDaily) {
        st.dailyDone = st.dailyDone || {};
        const prev = st.dailyDone[state.todayKey];
        if (!prev || s.moves < prev.moves || (s.moves === prev.moves && s.elapsed < prev.elapsed)) {
          st.dailyDone[state.todayKey] = {
            moves: s.moves,
            minSwaps: puzzle.minSwaps,
            elapsed: Math.round(s.elapsed),
            rankBadge: rank.badge,
            tier: rank.tier
          };
        }
        updateDailyStreak();
      } else {
        st.campaignLevel = Math.max(st.campaignLevel || 1, puzzle.level + 1);
        refreshPreviews();
      }
      persistStats();

      state.victory = {
        isDaily: puzzle.isDaily,
        level: puzzle.level,
        rows: puzzle.rows,
        cols: puzzle.cols,
        palette: puzzle.palette,
        moves: s.moves,
        minSwaps: puzzle.minSwaps,
        elapsed: s.elapsed,
        rank: rank,
        emojiBar: emojiBar,
        shareText: shareText,
        nextLabel: puzzle.isDaily ? '去画廊闯关 →' : '下一关 →'
      };
    }

    function performSwap(slotA, slotB, opts) {
      const s = state.session;
      if (!s || s.solved) return false;
      if (slotA === slotB) return false;
      if (slotA < 0 || slotB < 0 || slotA >= s.grid.length || slotB >= s.grid.length) return false;
      if (s.locked[slotA] || s.locked[slotB]) return false;

      const cfg = opts || {};
      if (cfg.recordHistory !== false) {
        s.history.push({
          grid: s.grid.slice(),
          moves: s.moves,
          slotA: slotA,
          slotB: slotB
        });
        if (s.history.length > 80) s.history.shift();
      }

      const tileA = s.grid[slotA];
      const tileB = s.grid[slotB];
      s.grid[slotA] = tileB;
      s.grid[slotB] = tileA;
      s.moves += 1;
      s.selectedIdx = null;

      const rect = state.boardRect;
      if (rect) {
        const posA = Renderer.slotToXY(rect, slotA);
        const posB = Renderer.slotToXY(rect, slotB);
        if (cfg.draggedFrom) {
          spawnFlight(tileA, cfg.draggedFrom.x - rect.tileSize * 0.5, cfg.draggedFrom.y - rect.tileSize * 0.5, slotB, {
            duration: 0.16,
            arcOffset: 0
          });
          spawnFlight(tileB, posB.x, posB.y, slotA, {
            duration: 0.24,
            arcOffset: -12
          });
        } else {
          spawnFlight(tileA, posA.x, posA.y, slotB, {
            duration: 0.24,
            arcOffset: 13
          });
          spawnFlight(tileB, posB.x, posB.y, slotA, {
            duration: 0.24,
            arcOffset: -13
          });
        }
      }

      const cols = s.puzzle.cols;
      audio.playSwap(
        Math.floor(slotA / cols),
        slotA % cols,
        Math.floor(slotB / cols),
        slotB % cols,
        s.puzzle.rows,
        cols
      );
      platform.vibrate('light');

      if (HueEngine.isSolved(s.grid)) {
        onWin();
      }
      return true;
    }

    function usePeek() {
      const s = state.session;
      if (!s || s.solved || s.peekTimer > 0) return false;

      const triggerPeek = function () {
        s.selectedIdx = null;
        s.peeksUsed += 1;
        s.peekDuration = 1.8;
        s.peekTimer = 1.8;
        audio.playPeek();
        platform.vibrate('light');
      };

      if (s.peeksUsed < 1) {
        triggerPeek();
      } else {
        platform.showRewardedAd(triggerPeek, function (msg) {
          showToast(msg || '需完整观看广告才能预览原图');
        });
      }
      return true;
    }

    function useAutoPlace() {
      const s = state.session;
      if (!s || s.solved) return false;
      const move = HueEngine.getAutoPlaceMove(s.puzzle, s.grid, s.locked);
      if (!move) return false;

      const triggerAuto = function () {
        const currentMove = HueEngine.getAutoPlaceMove(s.puzzle, s.grid, s.locked);
        if (!currentMove) return;

        const fromSlot = currentMove.fromSlot;
        const toSlot = currentMove.toSlot;
        const tileMovingHome = s.grid[fromSlot];
        const displacedTile = s.grid[toSlot];

        s.grid[toSlot] = tileMovingHome;
        s.grid[fromSlot] = displacedTile;
        s.locked[toSlot] = true;
        s.moves += 1;
        s.autoPlacesUsed += 1;
        s.selectedIdx = null;
        // Clear undo stack so the locked golden tile stays cleanly anchored
        s.history = [];

        const rect = state.boardRect;
        if (rect) {
          const pFrom = Renderer.slotToXY(rect, fromSlot);
          const pTo = Renderer.slotToXY(rect, toSlot);
          spawnFlight(tileMovingHome, pFrom.x, pFrom.y, toSlot, {
            duration: 0.34,
            arcOffset: 16,
            isGold: true
          });
          spawnFlight(displacedTile, pTo.x, pTo.y, fromSlot, {
            duration: 0.28,
            arcOffset: -14
          });
        }

        spawnGoldenSparkles(toSlot);
        audio.playAutoPlace();
        platform.vibrate('medium');
        showToast('💡 已自动归位 1 块并金色锁定');

        if (HueEngine.isSolved(s.grid)) {
          onWin();
        }
      };

      if (s.autoPlacesUsed < 1) {
        triggerAuto();
      } else {
        platform.showRewardedAd(triggerAuto, function (msg) {
          showToast(msg || '需完整观看广告才能解锁自动归位');
        });
      }
      return true;
    }

    function useUndo() {
      const s = state.session;
      if (!s || s.solved || s.history.length === 0) return false;
      const snap = s.history.pop();
      const rect = state.boardRect;
      if (rect && snap.slotA !== undefined && snap.slotB !== undefined) {
        const posA = Renderer.slotToXY(rect, snap.slotA);
        const posB = Renderer.slotToXY(rect, snap.slotB);
        spawnFlight(snap.grid[snap.slotA], posB.x, posB.y, snap.slotA, {
          duration: 0.2,
          arcOffset: 10
        });
        spawnFlight(snap.grid[snap.slotB], posA.x, posA.y, snap.slotB, {
          duration: 0.2,
          arcOffset: -10
        });
      }
      s.grid = snap.grid;
      s.moves = snap.moves;
      s.selectedIdx = null;
      audio.playUndo();
      platform.vibrate('light');
      return true;
    }

    // === INPUT HANDLING ===
    function hitTestUI(x, y) {
      for (let i = state.hitAreas.length - 1; i >= 0; i--) {
        const h = state.hitAreas[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          return h;
        }
      }
      return null;
    }

    function pointToSlot(x, y) {
      const rect = state.boardRect;
      if (!rect) return null;
      if (x < rect.x || x >= rect.x + rect.w || y < rect.y || y >= rect.y + rect.h) {
        return null;
      }
      const c = Math.min(rect.cols - 1, Math.max(0, Math.floor((x - rect.x) / rect.tileSize)));
      const r = Math.min(rect.rows - 1, Math.max(0, Math.floor((y - rect.y) / rect.tileSize)));
      return r * rect.cols + c;
    }

    function handleButtonAction(id) {
      audio.unlock();
      if (id === 'modal_noop') return;

      if (id !== 'tool_peek' && id !== 'tool_autoplace' && id !== 'tool_undo') {
        audio.playTap();
      }

      if (id === 'toggle_sound') {
        state.soundEnabled = audio.toggle();
        showToast(state.soundEnabled ? '禅意音效已开启' : '音效已静音');
      } else if (id === 'go_home') {
        state.screen = 'home';
        state.modal = null;
        refreshPreviews();
      } else if (id === 'open_rules') {
        state.modal = 'rules';
      } else if (id === 'close_modal') {
        state.modal = null;
      } else if (id === 'start_daily') {
        startDaily();
      } else if (id === 'start_campaign') {
        startCampaign(state.stats.campaignLevel || 1);
      } else if (id === 'replay_lv1') {
        startCampaign(1);
      } else if (id === 'tool_peek') {
        usePeek();
      } else if (id === 'tool_autoplace') {
        useAutoPlace();
      } else if (id === 'tool_undo') {
        useUndo();
      } else if (id === 'share_victory' && state.victory) {
        const v = state.victory;
        const wxTitle =
          '🌈 极简色感 | ' +
          v.moves +
          '步还原「' +
          v.palette.name +
          '」获评 ' +
          v.rank.badge;
        const res = platform.shareResult(v.shareText, wxTitle);
        if (res === 'copied') showToast('色觉战报已复制，去微信群晒出你的评级吧！');
        else if (res === 'shared') showToast('已调起微信好友分享！');
      } else if (id === 'victory_next' && state.victory) {
        if (state.victory.isDaily) {
          startCampaign(state.stats.campaignLevel || 1);
        } else {
          startCampaign(state.victory.level + 1);
        }
      }
    }

    function handleTileTap(slotIdx) {
      const s = state.session;
      if (!s || s.solved || s.peekTimer > 0) return;

      if (s.locked[slotIdx]) {
        s.anchorPulseSlot = slotIdx;
        s.anchorPulseTimer = 0.28;
        audio.playAnchorLocked();
        platform.vibrate('light');
        if (state.toastTimer <= 0) {
          showToast(s.puzzle.anchors[slotIdx] ? '圆点 • 为固定锚点，不可移动' : '金色星标已归位锁定');
        }
        return;
      }

      const cols = s.puzzle.cols;
      if (s.selectedIdx === null) {
        s.selectedIdx = slotIdx;
        audio.playSelect(Math.floor(slotIdx / cols), slotIdx % cols, s.puzzle.rows, cols);
        platform.vibrate('light');
      } else if (s.selectedIdx === slotIdx) {
        s.selectedIdx = null;
        audio.playDeselect();
      } else {
        performSwap(s.selectedIdx, slotIdx, { recordHistory: true });
      }
    }

    function onDown(x, y) {
      audio.unlock();
      const hit = hitTestUI(x, y);
      if (hit) {
        handleButtonAction(hit.id);
        return;
      }

      if (state.modal) return;
      if (state.screen !== 'play' || !state.session) return;
      const s = state.session;
      if (s.solved || s.peekTimer > 0) return;

      const slot = pointToSlot(x, y);
      if (slot === null) {
        // Tapping outside mat frame gently deselects any selected tile
        if (s.selectedIdx !== null) {
          s.selectedIdx = null;
          audio.playDeselect();
        }
        return;
      }

      if (s.locked[slot]) {
        handleTileTap(slot);
        return;
      }

      state.drag.active = true;
      state.drag.srcIdx = slot;
      state.drag.startX = x;
      state.drag.startY = y;
      state.drag.curX = x;
      state.drag.curY = y;
      state.drag.dragging = false;
      state.drag.hoverIdx = null;
    }

    function onMove(x, y) {
      if (!state.drag.active || state.modal || state.screen !== 'play' || !state.session) return;
      const s = state.session;
      if (s.solved || s.peekTimer > 0) return;

      state.drag.curX = x;
      state.drag.curY = y;

      const dx = x - state.drag.startX;
      const dy = y - state.drag.startY;
      if (!state.drag.dragging && dx * dx + dy * dy >= 64) {
        state.drag.dragging = true;
        s.selectedIdx = null;
        const cols = s.puzzle.cols;
        audio.playSelect(
          Math.floor(state.drag.srcIdx / cols),
          state.drag.srcIdx % cols,
          s.puzzle.rows,
          cols
        );
        platform.vibrate('light');
      }

      if (state.drag.dragging) {
        const hover = pointToSlot(x, y);
        if (hover !== null && hover !== state.drag.srcIdx && !s.locked[hover]) {
          state.drag.hoverIdx = hover;
        } else {
          state.drag.hoverIdx = null;
        }
      }
    }

    function onUp(x, y) {
      if (!state.drag.active) return;
      const srcIdx = state.drag.srcIdx;
      const wasDragging = state.drag.dragging;
      const dropX = typeof x === 'number' ? x : state.drag.curX;
      const dropY = typeof y === 'number' ? y : state.drag.curY;
      const s = state.session;

      state.drag.active = false;
      state.drag.srcIdx = null;
      state.drag.dragging = false;
      state.drag.hoverIdx = null;

      if (!s || s.solved || s.peekTimer > 0) return;

      if (wasDragging) {
        const target = pointToSlot(dropX, dropY);
        if (target !== null && target !== srcIdx && !s.locked[target]) {
          performSwap(srcIdx, target, {
            recordHistory: true,
            draggedFrom: { x: dropX, y: dropY }
          });
        } else if (state.boardRect) {
          // Smoothly glide dragged tile back to its original slot
          const ts = state.boardRect.tileSize;
          spawnFlight(s.grid[srcIdx], dropX - ts * 0.5, dropY - ts * 0.5, srcIdx, {
            duration: 0.18,
            arcOffset: 0
          });
        }
      } else {
        handleTileTap(srcIdx);
      }
    }

    function onCancel() {
      if (state.drag.active && state.drag.dragging && state.session && state.boardRect) {
        const srcIdx = state.drag.srcIdx;
        const ts = state.boardRect.tileSize;
        spawnFlight(
          state.session.grid[srcIdx],
          state.drag.curX - ts * 0.5,
          state.drag.curY - ts * 0.5,
          srcIdx,
          { duration: 0.18, arcOffset: 0 }
        );
      }
      state.drag.active = false;
      state.drag.srcIdx = null;
      state.drag.dragging = false;
      state.drag.hoverIdx = null;
    }

    function update(dt) {
      const step = Math.min(0.1, Math.max(0, dt || 0));
      state.time += step;
      if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - step);

      if (state.screen === 'play' && state.session) {
        const s = state.session;
        if (!s.solved && !state.modal) {
          s.elapsed += step;
        }
        if (s.peekTimer > 0) {
          s.peekTimer = Math.max(0, s.peekTimer - step);
        }
        if (s.anchorPulseTimer > 0) {
          s.anchorPulseTimer = Math.max(0, s.anchorPulseTimer - step);
        }

        // Advance tile flight animations
        for (let i = s.swapAnims.length - 1; i >= 0; i--) {
          s.swapAnims[i].elapsed += step;
          if (s.swapAnims[i].elapsed >= s.swapAnims[i].duration) {
            s.swapAnims.splice(i, 1);
          }
        }

        // Advance golden sparkles
        for (let i = s.sparkles.length - 1; i >= 0; i--) {
          const p = s.sparkles[i];
          p.life -= step;
          p.x += p.vx * step;
          p.y += p.vy * step;
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.rot += p.vrot * step;
          if (p.life <= 0) s.sparkles.splice(i, 1);
        }

        // Victory shimmer wave -> opens Victory Modal once wave sweeps across
        if (s.winWaveTimer > 0) {
          s.winWaveTimer = Math.max(0, s.winWaveTimer - step);
          if (s.winWaveTimer === 0 && state.victory && state.modal !== 'victory') {
            finalizeVictoryModal();
          }
        }
      }

      // Confetti physics
      for (let i = 0; i < state.confetti.length; i++) {
        const p = state.confetti[i];
        p.vy += 380 * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.vrot * step;
      }
    }

    function renderFrame() {
      platform.beginFrame(Renderer.THEME.bg);
      Renderer.render(platform.ctx, state, platform.getSafeTop());
      platform.endFrame();
    }

    function start() {
      platform.bindInput({
        onDown: onDown,
        onMove: onMove,
        onUp: onUp,
        onCancel: onCancel
      });

      platform.onLoop(function (dt) {
        update(dt);
        renderFrame();
      });
    }

    return {
      start: start,
      update: update,
      renderFrame: renderFrame,
      state: state,
      startDaily: startDaily,
      startCampaign: startCampaign,
      performSwap: performSwap,
      usePeek: usePeek,
      useAutoPlace: useAutoPlace,
      useUndo: useUndo,
      handleButtonAction: handleButtonAction,
      onDown: onDown,
      onMove: onMove,
      onUp: onUp,
      onCancel: onCancel
    };
  }

  const exported = { createGame: createGame };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.HueSortZen = root.HueSortZen || {};
    root.HueSortZen.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
