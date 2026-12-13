(function (root) {
  const STORAGE_KEY = 'neon_rush_nfs_profile_v1';

  function createGame(deps) {
    const platform = deps.platform;
    const audio = deps.audio;
    const config = deps.config;
    const prng = deps.prng;
    const trackApi = deps.trackApi;
    const engine = deps.engine;
    const renderer = deps.renderer;

    let profile = engine.normalizeProfile(platform.getStorage(STORAGE_KEY, null));
    let selectedTrackId = config.TRACKS[0].id;
    let lastRaceMode = 'race';

    const appState = {
      screen: 'home', // 'home' | 'tracks' | 'garage' | 'race' | 'paused' | 'result'
      time: 0,
      profile: profile,
      soundEnabled: audio ? audio.isEnabled() : true,
      garageCarIndex: 0,
      garageTab: 'upgrades',
      session: null,
      demoSession: null,
      hitAreas: [],
      input: {
        steer: 0,
        drift: false,
        nitro: false,
        brake: false
      },
      toast: null
    };

    // Multi-touch & keyboard state
    const activeTouches = {};
    const keys = {};

    function saveProfile() {
      platform.setStorage(STORAGE_KEY, appState.profile);
    }

    function showToast(text) {
      appState.toast = { text: text, life: 2.1 };
    }

    function rebuildDemoSession() {
      appState.demoSession = engine.createRaceSession({
        config: config,
        trackApi: trackApi,
        prng: prng,
        mode: 'demo',
        trackId: selectedTrackId,
        profile: appState.profile
      });
    }

    function syncGarageIndexToSelectedCar() {
      for (let i = 0; i < config.CARS.length; i++) {
        if (config.CARS[i].id === appState.profile.selectedCar) {
          appState.garageCarIndex = i;
          return;
        }
      }
      appState.garageCarIndex = 0;
    }

    rebuildDemoSession();
    syncGarageIndexToSelectedCar();

    function startRace(mode, trackId) {
      lastRaceMode = mode || 'race';
      if (trackId) selectedTrackId = trackId;
      clearInputs();
      appState.session = engine.createRaceSession({
        config: config,
        trackApi: trackApi,
        prng: prng,
        mode: lastRaceMode,
        trackId: selectedTrackId,
        profile: appState.profile
      });
      appState.screen = 'race';
      if (audio) audio.playButton();
    }

    function clearInputs() {
      const ids = Object.keys(activeTouches);
      for (let i = 0; i < ids.length; i++) delete activeTouches[ids[i]];
      appState.input.steer = 0;
      appState.input.drift = false;
      appState.input.nitro = false;
      appState.input.brake = false;
    }

    function recomputeControls() {
      let touchSteer = 0;
      let hasTouchSteer = false;
      let drift = !!(keys.Space || keys.ArrowDown || keys.KeyS);
      let nitro = !!(keys.ShiftLeft || keys.ShiftRight || keys.ArrowUp || keys.KeyW);

      const ids = Object.keys(activeTouches);
      for (let i = 0; i < ids.length; i++) {
        const t = activeTouches[ids[i]];
        if (t.role === 'drift') drift = true;
        else if (t.role === 'nitro') nitro = true;
        else if (t.role === 'steer') {
          hasTouchSteer = true;
          if (t.dragged) {
            const delta = (t.curX - t.startX) / 68;
            touchSteer = Math.max(-1, Math.min(1, delta));
          } else {
            if (t.curX < 185) touchSteer = -0.9;
            else if (t.curX > 205) touchSteer = 0.9;
          }
        }
      }

      let keySteer = 0;
      if (keys.ArrowLeft || keys.KeyA) keySteer -= 1;
      if (keys.ArrowRight || keys.KeyD) keySteer += 1;

      appState.input.steer = keySteer !== 0 ? keySteer : hasTouchSteer ? touchSteer : 0;
      appState.input.drift = drift;
      appState.input.nitro = nitro;
      appState.input.brake = false;
    }

    function findHit(x, y) {
      const hits = appState.hitAreas;
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          return h;
        }
      }
      return null;
    }

    function handleButtonHit(hit) {
      if (!hit) return;
      if (audio) audio.unlock();

      if (hit.id === 'toggle_sound' || hit.id === 'hud_sound') {
        if (audio) {
          appState.soundEnabled = audio.toggle();
          if (appState.soundEnabled) audio.playButton();
        }
        return;
      }

      if (hit.id === 'hud_pause') {
        if (appState.screen === 'race') {
          appState.screen = 'paused';
          clearInputs();
          if (audio) {
            audio.stopEngine();
            audio.playButton();
          }
        }
        return;
      }

      if (hit.id === 'resume_race') {
        if (appState.screen === 'paused') {
          appState.screen = 'race';
          if (audio) audio.playButton();
        }
        return;
      }

      if (hit.id === 'restart_race') {
        startRace(lastRaceMode, selectedTrackId);
        return;
      }

      if (hit.id === 'go_home') {
        clearInputs();
        if (audio) {
          audio.stopEngine();
          audio.playButton();
        }
        rebuildDemoSession();
        appState.screen = 'home';
        return;
      }

      if (hit.id === 'mode_race') {
        if (audio) audio.playButton();
        appState.screen = 'tracks';
        return;
      }

      if (hit.id === 'mode_pursuit') {
        startRace('pursuit', 'midnight_express');
        return;
      }

      if (hit.id === 'mode_daily') {
        startRace('daily', 'daily');
        return;
      }

      if (hit.id === 'quick_start') {
        startRace('race', selectedTrackId);
        return;
      }

      if (hit.id === 'open_garage') {
        clearInputs();
        if (audio) {
          audio.stopEngine();
          audio.playButton();
        }
        syncGarageIndexToSelectedCar();
        appState.screen = 'garage';
        return;
      }

      if (hit.id === 'select_track') {
        if (!hit.unlocked) {
          if (audio) audio.playError();
          showToast('需赢得更多赛道星星才能解锁！');
          return;
        }
        startRace('race', hit.trackId);
        return;
      }

      if (hit.id === 'garage_prev') {
        appState.garageCarIndex = (appState.garageCarIndex - 1 + config.CARS.length) % config.CARS.length;
        if (audio) audio.playButton();
        return;
      }

      if (hit.id === 'garage_next') {
        appState.garageCarIndex = (appState.garageCarIndex + 1) % config.CARS.length;
        if (audio) audio.playButton();
        return;
      }

      if (hit.id === 'garage_tab') {
        appState.garageTab = hit.tab;
        if (audio) audio.playButton();
        return;
      }

      if (hit.id === 'garage_car_action') {
        const res = engine.buyOrSelectCar(appState.profile, hit.carId, config);
        appState.profile = res.profile;
        if (res.ok) {
          saveProfile();
          rebuildDemoSession();
          if (audio) audio.playBuy();
          showToast(res.action === 'bought' ? '🎉 购车成功！已设为出战座驾' : '✓ 已切换出战座驾');
        } else {
          if (audio) audio.playError();
          showToast(res.reason);
        }
        return;
      }

      if (hit.id === 'buy_upgrade') {
        const res = engine.buyUpgrade(appState.profile, hit.carId, hit.key, config);
        appState.profile = res.profile;
        if (res.ok) {
          saveProfile();
          if (audio) audio.playBuy();
          platform.vibrate('light');
          showToast('⚡ 改装升级成功！Lv.' + res.level);
        } else {
          if (audio) audio.playError();
          showToast(res.reason);
        }
        return;
      }

      if (hit.id === 'pick_paint') {
        const res = engine.selectOrBuyPaint(appState.profile, hit.carId, hit.paintId, config);
        appState.profile = res.profile;
        if (res.ok) {
          saveProfile();
          rebuildDemoSession();
          if (audio) audio.playBuy();
          showToast('🎨 车漆已涂装！');
        } else {
          if (audio) audio.playError();
          showToast(res.reason);
        }
        return;
      }

      if (hit.id === 'pick_neon') {
        const res = engine.selectOrBuyNeon(appState.profile, hit.carId, hit.neonId, config);
        appState.profile = res.profile;
        if (res.ok) {
          saveProfile();
          rebuildDemoSession();
          if (audio) audio.playBuy();
          showToast('✨ 底盘霓虹灯已装配！');
        } else {
          if (audio) audio.playError();
          showToast(res.reason);
        }
        return;
      }

      if (hit.id === 'ad_free_cash') {
        platform.showRewardedAd(
          function () {
            appState.profile.cash += 1500;
            saveProfile();
            if (audio) audio.playBuy();
            showToast('💰 奖励已到账：+1500 金币！');
          },
          function (msg) {
            showToast(msg || '未完成视频观看');
          }
        );
        return;
      }

      if (hit.id === 'ad_double_cash') {
        const res = appState.session && appState.session.result;
        if (!res || res.doubledByAd) return;
        platform.showRewardedAd(
          function () {
            const extra = res.cashEarned;
            res.cashEarned *= 2;
            res.doubledByAd = true;
            appState.profile.cash += extra;
            saveProfile();
            if (audio) audio.playBuy();
            showToast('🔥 赏金已翻倍！额外获得 +¥' + extra);
          },
          function (msg) {
            showToast(msg || '未完成视频观看');
          }
        );
        return;
      }

      if (hit.id === 'share_result') {
        const res = appState.session && appState.session.result;
        const shareText = res
          ? '🏎️《极速霓虹》战报｜' +
            res.trackName +
            ' 极速 ' +
            res.topSpeedKmh +
            ' km/h · 漂移分 ' +
            res.driftScore +
            ' · 擦车 ' +
            res.nearMissCount +
            '次 · 击毁警车 ' +
            res.takedownCount +
            '台！敢来刷新我的记录吗？'
          : '🏎️ 来玩《极速霓虹》，街头漂移+警匪追击太上头了！';
        const status = platform.shareResult(shareText, shareText);
        if (audio) audio.playButton();
        if (status === 'copied') showToast('战报已复制，快发给好友飙车！');
        else if (status === 'miniprogram_share') showToast('战报已复制，也可点右上角转发给好友！');
        return;
      }
    }

    function handlePointerDown(id, x, y) {
      if (audio) audio.unlock();
      const hit = findHit(x, y);

      if (appState.screen === 'race') {
        if (hit && (hit.id === 'hud_pause' || hit.id === 'hud_sound')) {
          handleButtonHit(hit);
          return;
        }
        if (hit && hit.id === 'ctrl_drift') {
          activeTouches[id] = { role: 'drift', startX: x, curX: x, dragged: false };
          platform.vibrate('light');
          recomputeControls();
          return;
        }
        if (hit && hit.id === 'ctrl_nitro') {
          activeTouches[id] = { role: 'nitro', startX: x, curX: x, dragged: false };
          if (appState.session) engine.triggerNitroTap(appState.session);
          platform.vibrate('medium');
          recomputeControls();
          return;
        }
        // Anywhere else on screen -> analog steer touch!
        activeTouches[id] = { role: 'steer', startX: x, curX: x, dragged: false };
        recomputeControls();
        return;
      }

      if (hit) {
        handleButtonHit(hit);
      }
    }

    function handlePointerMove(id, x, y) {
      const t = activeTouches[id];
      if (!t) return;
      t.curX = x;
      if (Math.abs(x - t.startX) > 14) t.dragged = true;
      recomputeControls();
    }

    function handlePointerUp(id) {
      if (activeTouches[id]) {
        delete activeTouches[id];
        recomputeControls();
      }
    }

    function handleKeyDown(code, ev) {
      if (audio) audio.unlock();
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'Space'
      ) {
        if (ev && ev.preventDefault) ev.preventDefault();
      }

      if ((code === 'Escape' || code === 'KeyP') && appState.screen === 'race') {
        appState.screen = 'paused';
        clearInputs();
        if (audio) audio.stopEngine();
        return;
      }
      if ((code === 'Escape' || code === 'KeyP') && appState.screen === 'paused') {
        appState.screen = 'race';
        return;
      }
      if (code === 'KeyR' && (appState.screen === 'race' || appState.screen === 'result' || appState.screen === 'paused')) {
        startRace(lastRaceMode, selectedTrackId);
        return;
      }

      keys[code] = true;
      if ((code === 'ShiftLeft' || code === 'ShiftRight' || code === 'ArrowUp' || code === 'KeyW') && appState.screen === 'race' && appState.session) {
        engine.triggerNitroTap(appState.session);
      }
      recomputeControls();
    }

    function handleKeyUp(code) {
      delete keys[code];
      recomputeControls();
    }

    function processEngineEvents(events) {
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.type === 'countdown') {
          if (audio) audio.playCountdown(ev.value);
        } else if (ev.type === 'nitro_start') {
          if (audio) audio.playNitro();
          platform.vibrate('medium');
        } else if (ev.type === 'gear_shift') {
          if (audio) audio.playGearShift();
        } else if (ev.type === 'drift_boost') {
          if (audio) audio.playDriftBoost();
          platform.vibrate('light');
        } else if (ev.type === 'near_miss') {
          if (audio) audio.playNearMiss(ev.combo);
          platform.vibrate('light');
        } else if (ev.type === 'crash') {
          if (audio) audio.playCrash(ev.heavy);
          platform.vibrate(ev.heavy ? 'heavy' : 'medium');
        } else if (ev.type === 'takedown') {
          if (audio) audio.playTakedown();
          platform.vibrate('heavy');
        } else if (ev.type === 'checkpoint') {
          if (audio) audio.playCheckpoint();
        } else if (ev.type === 'finish' || ev.type === 'busted') {
          if (audio) {
            audio.stopEngine();
            audio.playFinish(ev.type === 'finish' && (ev.rank <= 3 || appState.session.mode !== 'race'));
          }
          platform.vibrate(ev.type === 'busted' ? 'heavy' : 'medium');
          if (appState.session && appState.session.result) {
            appState.profile = engine.applyResultToProfile(appState.profile, appState.session.result, config, prng);
            saveProfile();
          }
          clearInputs();
          appState.screen = 'result';
        }
      }
    }

    function tick(dt) {
      appState.time += dt;
      if (appState.toast) {
        appState.toast.life -= dt;
        if (appState.toast.life <= 0) appState.toast = null;
      }

      if (appState.screen === 'home' && appState.demoSession) {
        engine.step(appState.demoSession, dt, {}, config, trackApi);
      } else if (appState.screen === 'race' && appState.session) {
        if (appState.session.result) {
          if (appState.session.events.length === 0) {
            appState.session.events.push({
              type: appState.session.phase === 'busted' ? 'busted' : 'finish',
              rank: appState.session.rank,
              stars: appState.session.result.stars
            });
          }
          processEngineEvents(appState.session.events);
        } else {
          engine.step(appState.session, dt, appState.input, config, trackApi);
          processEngineEvents(appState.session.events);
        }
        if (audio && appState.screen === 'race') {
          audio.updateEngine(
            appState.session.kmh,
            appState.session.rpm,
            appState.session.nitroActive,
            appState.session.drifting,
            appState.session.policeWarning,
            dt
          );
        }
      } else if (appState.screen === 'result' && appState.session) {
        engine.step(appState.session, dt, {}, config, trackApi);
      }

      platform.beginFrame('#050814');
      appState.hitAreas = renderer.render(platform.ctx, appState, {
        platform: platform,
        config: config,
        trackApi: trackApi,
        engine: engine
      });
      platform.endFrame();
    }

    function start() {
      platform.bindInput({
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onKeyDown: handleKeyDown,
        onKeyUp: handleKeyUp
      });
      platform.onLoop(function (dt) {
        tick(dt);
      });
    }

    function pause() {
      if (appState.screen === 'race') {
        appState.screen = 'paused';
      }
      clearInputs();
      if (audio) audio.stopEngine();
    }

    function resume() {
      // Keep paused modal visible so user isn't ambushed when switching back to WeChat!
    }

    function destroy() {
      clearInputs();
      if (audio && audio.destroy) audio.destroy();
      if (platform && platform.destroy) platform.destroy();
    }

    function getSharePayload() {
      const res = appState.session && appState.session.result;
      if (res) {
        return {
          title: '🏎️《极速霓虹》' + res.trackName + ' 极速 ' + res.topSpeedKmh + ' km/h，来单挑！',
          path: '/pages/race/race'
        };
      }
      return {
        title: '🏎️《极速霓虹》微信里的极品飞车：漂移氮气+警匪追击！',
        path: '/pages/race/race'
      };
    }

    return {
      start: start,
      tick: tick,
      pause: pause,
      resume: resume,
      destroy: destroy,
      startRace: startRace,
      handleTap: function (x, y) {
        handlePointerDown(999, x, y);
        handlePointerUp(999);
      },
      handlePointerDown: handlePointerDown,
      handlePointerMove: handlePointerMove,
      handlePointerUp: handlePointerUp,
      handleKeyDown: handleKeyDown,
      handleKeyUp: handleKeyUp,
      getState: function () { return appState; },
      getSharePayload: getSharePayload
    };
  }

  const exported = {
    createGame: createGame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.NeonRush = root.NeonRush || {};
    root.NeonRush.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
