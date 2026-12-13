(function (root) {
  const STORAGE_KEY = 'rush_hour_metro_v2_progress';

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function emptyRunStats() {
    return {
      bagsTucked: 0,
      phonesWoken: 0,
      spilledCoffees: 0,
      squishedFaces: 0,
      seatsGrabbed: 0,
      loversMerged: 0,
      garlicBlasts: 0,
      maxDensityPct: 0,
      maxCombo: 1
    };
  }

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const levelsMod = deps.levels;
    const physicsMod = deps.physics;
    const rendererMod = deps.renderer;

    const renderer = rendererMod.createRenderer(platform.ctx, physicsMod.GEOM);
    let progress = platform.getStorage(STORAGE_KEY, {}) || {};

    const state = {
      screen: 'menu', // 'menu' | 'playing' | 'closing' | 'departing' | 'perk' | 'result'
      mode: 'campaign', // 'campaign' | 'quick' | 'endless'
      safeTop: platform.getSafeTop(),
      soundOn: true,
      stationIdx: 0,
      endlessRound: 0,
      level: levelsMod.CAMPAIGN_STATIONS[0],
      maxLives: 3,
      lives: 3,
      rescueMode: false,
      timeLeft: 28,
      lastBeepSec: 99,
      departOffsetX: 0,
      departTimer: 0,
      jamHoldTimer: 0,
      perks: {},
      perkChoices: [],
      carryOver: null,
      carryCount: 0,
      runScore: 0,
      stationsCleared: 0,
      runStats: emptyRunStats(),
      result: null,
      shareToast: '',
      shareToastTimer: 0,
      progress: progress
    };

    let world = null;

    const input = {
      down: false,
      downX: 0,
      downY: 0,
      lastX: 0,
      lastY: 0,
      downTime: 0,
      movedDist: 0,
      mode: 'none', // 'grab' | 'push' | 'none'
      grabbedId: null,
      grabbedOnPlatform: false,
      velX: 0,
      velY: 0
    };

    function getMenuButtons() {
      const topY = Math.max(40, state.safeTop + 10);
      const campaignBtn = { x: 22, y: topY + 140, w: 346, h: 74 };
      const secY = campaignBtn.y + campaignBtn.h + 178;

      // 4 iconic quick-play stations (2x2 grid)
      const quickIndices = [0, 2, 4, 5]; // 通州北苑, 世纪大道, 西二旗, 体育西路
      const quickBtns = quickIndices.map(function (lvIdx, i) {
        return {
          lvIdx: lvIdx,
          level: levelsMod.CAMPAIGN_STATIONS[lvIdx],
          rect: {
            x: 24 + (i % 2) * 176,
            y: secY + Math.floor(i / 2) * 80,
            w: 166,
            h: 72
          }
        };
      });

      const endlessBtn = { x: 24, y: Math.min(762, secY + 168), w: 342, h: 48 };
      return {
        campaignBtn: campaignBtn,
        quickBtns: quickBtns,
        endlessBtn: endlessBtn
      };
    }

    function getPlayButtons() {
      const hudTop = Math.max(10, state.safeTop);
      return {
        backBtn: { x: 18, y: hudTop + 8, w: 56, h: 24 },
        restartBtn: { x: 80, y: hudTop + 8, w: 46, h: 24 },
        soundBtn: { x: 132, y: hudTop + 8, w: 34, h: 24 },
        closeDoorBtn: { x: 18, y: 788, w: 354, h: 46 }
      };
    }

    function getPerkButtons() {
      const topY = Math.max(54, state.safeTop + 18) + 122;
      return {
        perkBtns: (state.perkChoices || []).map(function (pk, idx) {
          return {
            perk: pk,
            rect: { x: 24, y: topY + idx * 132, w: 342, h: 116 }
          };
        })
      };
    }

    function getResultButtons() {
      return {
        primaryResultBtn: { x: 40, y: 562, w: 310, h: 52 },
        shareBtn: { x: 40, y: 624, w: 310, h: 46 },
        menuResultBtn: { x: 40, y: 680, w: 310, h: 40 }
      };
    }

    function mergeStationStats() {
      if (!world) return;
      const s = world.stats;
      const rs = state.runStats;
      rs.bagsTucked += s.bagsTucked;
      rs.phonesWoken += s.phonesWoken;
      rs.spilledCoffees += s.spilledCoffees;
      rs.squishedFaces += s.squishedFaces;
      rs.seatsGrabbed += s.seatsGrabbed;
      rs.loversMerged += s.loversMerged;
      rs.garlicBlasts += s.garlicBlasts;
      if (s.maxDensityPct > rs.maxDensityPct) rs.maxDensityPct = s.maxDensityPct;
      if (s.maxCombo > rs.maxCombo) rs.maxCombo = s.maxCombo;

      // Saved coffee bonus
      const savedCoffees = world.passengers.filter(function (p) {
        return p.hasCoffee && !p.coffeeSpilled && world.isInsideCar(p);
      }).length;
      const coffeeBonus = savedCoffees * (120 + (state.perks.coffee_lid || 0) * 250);
      const timeBonus = Math.round(state.timeLeft * 18);
      state.runScore += s.score + coffeeBonus + timeBonus + 300;
    }

    function startNewRun(mode, quickIdx) {
      state.mode = mode;
      state.lives = state.maxLives;
      state.perks = {};
      state.carryOver = null;
      state.runScore = 0;
      state.stationsCleared = 0;
      state.runStats = emptyRunStats();
      state.stationIdx = mode === 'quick' ? (quickIdx || 0) : 0;
      state.endlessRound = 0;

      const lv =
        mode === 'endless'
          ? levelsMod.createEndlessStation(0)
          : levelsMod.CAMPAIGN_STATIONS[state.stationIdx];
      loadStation(lv);
    }

    function loadStation(levelObj) {
      state.level = levelObj;
      state.rescueMode = false;
      state.timeLeft = levelObj.duration + (state.perks.wait_driver || 0) * 5;
      state.lastBeepSec = 99;
      state.departOffsetX = 0;
      state.departTimer = 0;
      state.jamHoldTimer = 0;
      state.result = null;
      state.shareToast = '';
      state.screen = 'playing';

      world = physicsMod.createWorld(
        levelObj,
        levelsMod.PASSENGER_TYPES,
        {
          onPatBackpack: function (p, combo) {
            audio.playPatBackpack(combo);
            platform.vibrate('light');
          },
          onPokePhone: function () {
            audio.playPokePhone();
            platform.vibrate('light');
          },
          onSlingshot: function (power) {
            audio.playSlingshot(power);
            platform.vibrate('light');
          },
          onImpact: function (intensity) {
            audio.playImpact(intensity);
          },
          onSeatSnap: function () {
            audio.playSeatSnap();
            platform.vibrate('medium');
          },
          onLoveMerge: function () {
            audio.playLoveMerge();
            platform.vibrate('medium');
            state.timeLeft += 2.0;
          },
          onGarlicAura: function () {
            audio.playGarlicAura();
            platform.vibrate('medium');
          },
          onFeverStart: function () {
            audio.playFeverStart();
            platform.vibrate('heavy');
          },
          onCoffeeSpill: function () {
            audio.playCoffeeSpill();
            platform.vibrate('heavy');
          },
          onAlight: function () {
            audio.playAlight();
            platform.vibrate('medium');
            state.timeLeft += 1.5;
          },
          onDoorClamp: function () {
            audio.playDoorClamp();
            platform.vibrate('heavy');
          }
        },
        {
          perks: state.perks,
          carryOver: state.mode === 'quick' ? null : state.carryOver
        }
      );

      audio.playStationChime();
    }

    function beginCloseDoors() {
      if (!world || state.screen !== 'playing') return;
      state.screen = 'closing';
      world.state.doorClosing = true;
      world.state.grabbedId = null;
      world.state.dragMode = 'none';
      world.state.pointerActive = false;
      audio.playDoorBeep(true);
    }

    function triggerRescueOrFail(failReason) {
      if (state.lives > 1) {
        state.lives--;
        state.rescueMode = true;
        state.timeLeft = 5.5;
        state.lastBeepSec = 99;
        state.screen = 'playing';
        state.jamHoldTimer = 0;
        world.reopenDoors();
        audio.playDoorClamp();
        platform.vibrate('heavy');
      } else {
        state.lives = 0;
        mergeStationStats();
        finishRun(false, failReason);
      }
    }

    function finishRun(win, reason) {
      const totalScore = state.runScore;
      const density = Math.max(state.runStats.maxDensityPct, world ? world.getCounts().densityPct : 0);

      let rank = 'F';
      let title = '迟到扣全勤奖';
      let headline = '🚨 早高峰延误！';

      if (win) {
        headline = state.mode === 'campaign' ? '🏆 09:00 准点打卡！' : '🚇 完美准点发车！';
        if (totalScore >= 3200 || (state.mode === 'quick' && density >= 95 && state.runStats.spilledCoffees === 0)) {
          rank = 'S';
          title = '早高峰传说推手！';
        } else if (totalScore >= 1800 || state.mode === 'quick') {
          rank = 'A';
          title = '金牌地铁老司机';
        } else {
          rank = 'B';
          title = '惊险保住全勤奖';
        }
      }

      // Persist records
      if (totalScore > (progress.bestScore || 0)) progress.bestScore = totalScore;
      if (state.mode === 'campaign' && state.stationsCleared > (progress.bestStation || 0)) {
        progress.bestStation = state.stationsCleared;
      }
      if (state.mode === 'endless' && state.stationsCleared > (progress.endlessBest || 0)) {
        progress.endlessBest = state.stationsCleared;
      }
      state.progress = progress;
      platform.setStorage(STORAGE_KEY, progress);

      state.result = {
        win: win,
        headline: headline,
        reason: reason,
        rank: rank,
        title: title,
        totalScore: totalScore,
        densityPct: density,
        maxCombo: state.runStats.maxCombo,
        stationsCleared: state.stationsCleared,
        runStats: Object.assign({}, state.runStats)
      };
      state.screen = 'result';
    }

    function handleDown(x, y) {
      audio.unlock();
      input.down = true;
      input.downX = x;
      input.downY = y;
      input.lastX = x;
      input.lastY = y;
      input.downTime = Date.now();
      input.movedDist = 0;
      input.velX = 0;
      input.velY = 0;
      input.mode = 'none';
      input.grabbedId = null;

      if (state.screen === 'menu') {
        const btns = getMenuButtons();
        if (inRect(x, y, btns.campaignBtn)) {
          audio.playButton();
          startNewRun('campaign', 0);
          return;
        }
        for (let i = 0; i < btns.quickBtns.length; i++) {
          const qb = btns.quickBtns[i];
          if (inRect(x, y, qb.rect)) {
            audio.playButton();
            startNewRun('quick', qb.lvIdx);
            return;
          }
        }
        if (inRect(x, y, btns.endlessBtn)) {
          audio.playButton();
          startNewRun('endless', 0);
          return;
        }
        return;
      }

      if (state.screen === 'perk') {
        const pbtns = getPerkButtons();
        for (let i = 0; i < pbtns.perkBtns.length; i++) {
          const item = pbtns.perkBtns[i];
          if (inRect(x, y, item.rect)) {
            const id = item.perk.id;
            state.perks[id] = (state.perks[id] || 0) + 1;
            audio.playPerkPick();
            platform.vibrate('medium');

            if (state.mode === 'campaign') {
              state.stationIdx++;
              loadStation(levelsMod.CAMPAIGN_STATIONS[state.stationIdx]);
            } else {
              state.endlessRound++;
              loadStation(levelsMod.createEndlessStation(state.endlessRound));
            }
            return;
          }
        }
        return;
      }

      if (state.screen === 'result') {
        const rbtns = getResultButtons();
        if (inRect(x, y, rbtns.primaryResultBtn)) {
          audio.playButton();
          startNewRun(state.mode, state.stationIdx);
          return;
        }
        if (inRect(x, y, rbtns.shareBtn)) {
          audio.playButton();
          const summary =
            '我在《早高峰挤地铁 2.0》连闯 ' +
            state.result.stationsCleared +
            ' 站拿了 ' +
            state.result.totalScore +
            ' 分（' +
            state.result.rank +
            '级）！你能顶住西二旗和体育西路吗？';
          const outcome = platform.shareResult(summary);
          state.shareToast =
            outcome === 'downloaded'
              ? '✅ 监控战报图已保存到本地！'
              : outcome === 'shared'
              ? '✅ 已拉起微信分享！'
              : '截图即可发群炫耀！';
          state.shareToastTimer = 2.5;
          return;
        }
        if (inRect(x, y, rbtns.menuResultBtn)) {
          audio.playButton();
          state.screen = 'menu';
          return;
        }
        return;
      }

      if (state.screen === 'playing' && world) {
        const pbtns = getPlayButtons();
        if (inRect(x, y, pbtns.backBtn)) {
          audio.playButton();
          state.screen = 'menu';
          return;
        }
        if (inRect(x, y, pbtns.restartBtn)) {
          audio.playButton();
          startNewRun(state.mode, state.stationIdx);
          return;
        }
        if (inRect(x, y, pbtns.soundBtn)) {
          state.soundOn = audio.toggle();
          return;
        }
        if (inRect(x, y, pbtns.closeDoorBtn)) {
          audio.playButton();
          beginCloseDoors();
          return;
        }

        const p = world.findPassengerAt(x, y);
        if (p) {
          input.mode = 'grab';
          input.grabbedId = p.id;
          input.grabbedOnPlatform = p.y > world.GEOM.doorY + 4;
          world.state.grabbedId = p.id;
          world.state.pointerActive = true;
          world.state.pointerX = x;
          world.state.pointerY = y;
          world.state.slingOriginX = p.x;
          world.state.slingOriginY = p.y;
          world.state.dragMode = input.grabbedOnPlatform ? 'slingshot' : 'drag';
          audio.playGrab();
          platform.vibrate('light');
        } else if (y > 125 && y < 765) {
          input.mode = 'push';
        }
      }
    }

    function handleMove(x, y) {
      if (!input.down || state.screen !== 'playing' || !world) return;
      const dx = x - input.lastX;
      const dy = y - input.lastY;
      input.movedDist += Math.hypot(dx, dy);
      input.velX = input.velX * 0.5 + dx * 28;
      input.velY = input.velY * 0.5 + dy * 28;
      input.lastX = x;
      input.lastY = y;

      if (input.mode === 'grab') {
        world.state.pointerX = x;
        world.state.pointerY = y;
        const p = world.passengers.find(function (pp) { return pp.id === input.grabbedId; });
        if (p && input.grabbedOnPlatform) {
          // Pull backward/downward -> Slingshot! Drag forward/upward toward car -> Direct Drag!
          if (y < p.y - 16) {
            world.state.dragMode = 'drag';
          } else if (world.state.dragMode === 'slingshot' || y > p.y + 10) {
            world.state.dragMode = 'slingshot';
          }
        }
      } else if (input.mode === 'push') {
        world.applyPushWave(x, y, dx, dy);
      }
    }

    function handleUp(x, y) {
      if (!input.down) return;
      const elapsed = Date.now() - input.downTime;

      if (state.screen === 'playing' && world && input.mode === 'grab' && input.grabbedId) {
        const p = world.passengers.find(function (pp) { return pp.id === input.grabbedId; });
        if (p) {
          if (elapsed < 240 && input.movedDist < 14) {
            world.patPassenger(p);
          } else if (world.state.dragMode === 'slingshot') {
            // Slingshot launch vector = opposite of pull!
            const ldx = p.x - x;
            const ldy = p.y - y;
            const dist = Math.hypot(ldx, ldy);
            if (dist > 14) {
              const clamped = Math.min(125, dist);
              const speed = (clamped / 125) * 860;
              world.launchPassenger(p, (ldx / dist) * speed, (ldy / dist) * speed);
            }
          } else {
            p.vx += Math.max(-320, Math.min(320, input.velX * 0.48));
            p.vy += Math.max(-320, Math.min(320, input.velY * 0.48));
            audio.playSquish(0.45);
          }
        }
        world.state.grabbedId = null;
        world.state.dragMode = 'none';
        world.state.pointerActive = false;
      }

      input.down = false;
      input.mode = 'none';
      input.grabbedId = null;
    }

    function update(dt) {
      if (state.shareToastTimer > 0) {
        state.shareToastTimer = Math.max(0, state.shareToastTimer - dt);
      }

      if (state.screen === 'playing' && world) {
        state.timeLeft = Math.max(0, state.timeLeft - dt);
        world.step(dt);

        const secCeil = Math.ceil(state.timeLeft);
        if (secCeil <= 6 && secCeil > 0 && secCeil !== state.lastBeepSec) {
          state.lastBeepSec = secCeil;
          audio.playDoorBeep(secCeil <= 3 || state.rescueMode);
        }

        if (state.timeLeft <= 0) {
          beginCloseDoors();
        }
      } else if (state.screen === 'closing' && world) {
        world.step(dt);

        if (world.state.doorJammed) {
          state.jamHoldTimer += dt;
          if (state.jamHoldTimer >= 0.85) {
            triggerRescueOrFail('车门连续夹人反复弹开，列车严重延误！');
          }
        } else if (world.state.doorProgress >= 1) {
          const counts = world.getCounts();
          if (counts.alightedCount < state.level.targetOut) {
            triggerRescueOrFail('下车乘客被困在车里坐过站了！');
          } else if (counts.insideTotal < counts.targetTotalInside) {
            const miss = counts.targetTotalInside - counts.insideTotal;
            triggerRescueOrFail('还差 ' + miss + ' 名打工人没挤上车，全勤奖泡汤！');
          } else {
            // Victory for this station!
            state.screen = 'departing';
            state.departTimer = 0;
            audio.playDepartWin();
            platform.vibrate('medium');
          }
        }
      } else if (state.screen === 'departing' && world) {
        state.departTimer += dt;
        state.departOffsetX += (140 + state.departTimer * 740) * dt;
        if (state.departTimer >= 0.8) {
          state.stationsCleared++;
          mergeStationStats();
          state.carryOver = world.getCarryOverPassengers();
          state.carryCount = state.carryOver.length;

          if (state.mode === 'quick') {
            finishRun(true, '单站速玩通关！车厢载客 ' + state.carryCount + ' 人准点发车！');
          } else if (state.mode === 'campaign' && state.stationIdx >= levelsMod.CAMPAIGN_STATIONS.length - 1) {
            finishRun(true, '8 站全通！09:00 准点打卡，全车打工人保住全勤奖！');
          } else {
            // Roll 3 Roguelike Perks before next station!
            state.perkChoices = levelsMod.rollThreePerks(state.perks);
            state.screen = 'perk';
          }
        }
      }
    }

    function render(nowMs) {
      const nowSec = nowMs * 0.001;
      platform.beginFrame();
      if (state.screen === 'menu') {
        renderer.drawMenu(state, getMenuButtons(), nowSec);
      } else if (world) {
        renderer.drawGameplay(state, world, getPlayButtons(), nowSec);
        if (state.screen === 'perk') {
          renderer.drawPerkSelect(state, getPerkButtons(), nowSec);
        } else if (state.screen === 'result') {
          renderer.drawSettlement(state, world, getResultButtons(), nowSec);
        }
      }
      platform.endFrame();
    }

    function start() {
      platform.bindInput({
        onDown: handleDown,
        onMove: handleMove,
        onUp: handleUp,
        onCancel: function () {
          handleUp(input.lastX, input.lastY);
        }
      });

      platform.onLoop(function (dt, nowMs) {
        update(dt);
        render(nowMs);
      });
    }

    return {
      start: start,
      state: state
    };
  }

  const exported = { createGame: createGame };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.MetroGame = root.MetroGame || {};
    root.MetroGame.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
