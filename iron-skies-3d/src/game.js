(function (root) {
  'use strict';

  var Math3D = (typeof module !== 'undefined' && module.exports)
    ? require('./math3d.js')
    : root.IronSkies.Math3D;
  var Config = (typeof module !== 'undefined' && module.exports)
    ? require('./config.js')
    : root.IronSkies.Config;
  var Terrain = (typeof module !== 'undefined' && module.exports)
    ? require('./terrain.js')
    : root.IronSkies.Terrain;
  var Simulation = (typeof module !== 'undefined' && module.exports)
    ? require('./simulation.js')
    : root.IronSkies.Simulation;
  var WebGLRenderer = (typeof module !== 'undefined' && module.exports)
    ? require('./webgl-renderer.js')
    : root.IronSkies.WebGLRenderer;
  var HudRenderer = (typeof module !== 'undefined' && module.exports)
    ? require('./hud-renderer.js')
    : root.IronSkies.HudRenderer;
  var Network = (typeof module !== 'undefined' && module.exports)
    ? require('./network.js')
    : root.IronSkies.Network;

  var NAME_PRESETS = ['铁穹指挥官', '雷霆驾驶员', '苍穹鹰眼', '沙漠狂鲨'];

  function defaultRequestText(title, def, cb) {
    if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
      cb(window.prompt(title, def || ''));
      return;
    }
    cb(null);
  }

  function resolveWsUrl(explicit) {
    if (explicit) return explicit;
    if (typeof location !== 'undefined' && location.search) {
      var found = null;
      var pairs = location.search.replace(/^\?/, '').split('&');
      for (var i = 0; i < pairs.length; i++) {
        var kv = pairs[i].split('=');
        if (kv[0] === 'ws' && kv[1]) found = decodeURIComponent(kv.slice(1).join('='));
      }
      if (found) return found;
    }
    if (typeof location !== 'undefined' && location.host && location.protocol && location.protocol.indexOf('http') === 0) {
      var secure = location.protocol === 'https:';
      return (secure ? 'wss://' : 'ws://') + location.host + '/ws';
    }
    return 'ws://127.0.0.1:8086/ws';
  }

  function damp(cur, target, dt, rate) {
    var t = 1 - Math.exp(-rate * dt);
    return cur + (target - cur) * t;
  }

  function dampVec(cur, target, dt, rate) {
    return {
      x: damp(cur.x, target.x, dt, rate),
      y: damp(cur.y, target.y, dt, rate),
      z: damp(cur.z, target.z, dt, rate)
    };
  }

  function createGame(options) {
    var opts = options || {};
    var platform = opts.platform;
    var audio = opts.audio;
    var requestText = opts.requestText || defaultRequestText;
    var wsUrl = resolveWsUrl(opts.wsUrl);
    var renderer = opts.renderer || WebGLRenderer.createWebGLRenderer(platform.gl);
    var hud = HudRenderer.createHudRenderer();

    var saved = platform.getStorage('iron-skies-profile', null) || {};
    var ui = {
      playerName: (saved.name && String(saved.name).slice(0, 14)) || '指挥官',
      selectedVehicle: saved.vehicleId || 'tank_mbt',
      selectedMap: saved.mapId || 'canyon',
      selectedMode: saved.mode || 'team',
      selectedTeam: saved.team || 'blue',
      namePresets: NAME_PRESETS,
      room: null,
      roomList: [],
      netStatus: 'disconnected',
      netDetail: '离线 / 可单人出击',
      pingMs: 0,
      toast: '',
      toastTimer: 0,
      modal: null,
      isTouch: false,
      showTouch: false,
      pointerLocked: false,
      zoomed: false,
      showVehicleSwitcher: false,
      joyX: 0,
      joyY: 0,
      muted: false,
      sim: null,
      vpMat: null,
      cameraYaw: 0,
      aimDist: 120,
      barrelAimWorld: null
    };

    var phase = 'hangar';
    var battleOnline = false;
    var paused = false;
    var started = false;
    var time = 0;
    var terrain = null;
    var loadedMap = null;
    var sim = null;
    var preview = null;
    var keys = {};
    var pointers = {};
    var firePrimaryHeld = false;
    var fireSecondaryHeld = false;
    var stickActive = false;
    var joyX = 0;
    var joyY = 0;
    var climbTouch = 0;
    var cmEdge = false;
    var aimYaw = 0.4;
    var aimPitch = 0.06;
    var camPos = { x: 0, y: 12, z: 24 };
    var camTarget = { x: 0, y: 2, z: 0 };
    var camFov = 58;
    var syncAcc = 0;
    var worldAcc = 0;
    var listAcc = 0;
    var pendingNet = null;
    var reportedKills = {};

    var net = Network.createNetworkClient({
      onMessage: onNetMessage,
      onStatus: onNetStatus
    });

    function toast(text) {
      ui.toast = text;
      ui.toastTimer = 2.8;
    }

    function onNetStatus(st, mode, detail) {
      ui.netStatus = st;
      ui.netDetail = detail || (st === 'connected'
        ? (mode === 'local_tab' ? '同机双窗已连通' : '联机服已连通')
        : '离线 / 可单人出击');
      ui.pingMs = net.getPing();
      if (st === 'connected' && pendingNet) {
        var fn = pendingNet;
        pendingNet = null;
        try { fn(); } catch (_) {}
      } else if (st === 'disconnected' && pendingNet) {
        pendingNet = null;
        toast(detail || '联机服务器未连接，仍可单人出击');
      }
    }

    function connectThen(action) {
      if (net.getMode() === 'ws' && net.getStatus() === 'connected') {
        action();
        return;
      }
      pendingNet = action;
      net.connectWebSocket(wsUrl);
    }

    function playerSpec() {
      return {
        name: ui.playerName,
        vehicleId: ui.selectedVehicle,
        team: ui.selectedTeam,
        mapId: ui.selectedMap,
        mode: ui.selectedMode,
        fillBots: true
      };
    }

    function persistProfile() {
      platform.setStorage('iron-skies-profile', {
        name: ui.playerName,
        vehicleId: ui.selectedVehicle,
        mapId: ui.selectedMap,
        mode: ui.selectedMode,
        team: ui.selectedTeam
      });
    }

    function syncRoomPlayer() {
      persistProfile();
      if (!ui.room || net.getStatus() !== 'connected') return;
      net.updatePlayer(playerSpec());
    }

    function adoptRoom(room) {
      ui.room = room;
      if (!room) return;
      if (room.mapId) ui.selectedMap = room.mapId;
      if (room.mode) ui.selectedMode = room.mode;
      var me = null;
      for (var i = 0; i < room.players.length; i++) {
        if (room.players[i].id === net.getSelfId()) me = room.players[i];
      }
      if (me) {
        if (me.team) ui.selectedTeam = me.team;
        if (me.vehicleId) ui.selectedVehicle = me.vehicleId;
      }
    }

    function ensureTerrain(mapId) {
      var id = mapId || ui.selectedMap || 'canyon';
      if (terrain && loadedMap === id) return terrain;
      terrain = Terrain.createTerrain(id);
      loadedMap = id;
      try { renderer.loadTerrain(terrain); } catch (err) {
        toast('地形加载失败');
      }
      return terrain;
    }

    function distNorm(pos) {
      var local = sim && sim.getLocalUnit();
      if (!local || !pos) return 0.35;
      var dx = local.x - pos.x;
      var dy = local.y - (pos.y || 0);
      var dz = local.z - pos.z;
      return Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / 220);
    }

    function onSimEvent(evt) {
      if (!evt) return;
      var local = sim && sim.getLocalUnit();
      if (evt.type === 'fire') {
        var dn = distNorm(evt.origin);
        if (evt.weaponType === 'shell') audio.playCannon(dn);
        else if (evt.weaponType === 'missile' || evt.weaponType === 'rocket') audio.playMissile(dn);
        else audio.playAutocannon(evt.weaponType === 'flak', dn);
        if (battleOnline) {
          var owner = sim.unitMap[evt.ownerId];
          var mine = owner && owner.isLocal;
          var myBot = owner && owner.isBot && !owner.isRemote && net.isHost();
          if (mine || myBot) net.sendEvent(evt);
        }
      } else if (evt.type === 'explosion') {
        audio.playExplosion(evt.scale || 1, distNorm(evt));
        if (evt.scale && evt.scale > 1.2) platform.vibrate('medium');
      } else if (evt.type === 'countermeasure') {
        audio.playFlare();
        if (battleOnline && local && evt.ownerId === local.id) net.sendEvent(evt);
      } else if (evt.type === 'hit_confirm') {
        audio.playHit(!!evt.kill);
        platform.vibrate(evt.kill ? 'heavy' : 'light');
      } else if (evt.type === 'kill') {
        reportKill(evt);
      } else if (evt.type === 'pickup') {
        toast('补给箱：装甲与武器冷却已恢复');
      }
    }

    function reportKill(evt) {
      if (!battleOnline || !sim) return;
      var victim = sim.unitMap[evt.victimId];
      if (!victim) return;
      var key = evt.victimId + '@' + Math.floor(sim.getElapsed() * 2);
      if (reportedKills[key]) return;
      var owned = victim.isLocal || (victim.isBot && !victim.isRemote && net.isHost());
      if (!owned) return;
      reportedKills[key] = true;
      net.sendEvent({
        type: 'kill',
        attackerId: evt.attackerId,
        victimId: evt.victimId,
        weaponType: evt.weaponType,
        killEntry: evt.killEntry
      });
    }

    function pushKillFeed(entry) {
      if (!entry || !sim) return;
      for (var i = 0; i < sim.killFeed.length; i++) {
        var e = sim.killFeed[i];
        if (e.victimName === entry.victimName && e.killerName === entry.killerName && e.time > 4) return;
      }
      entry.time = entry.time || 6;
      sim.killFeed.unshift(entry);
      if (sim.killFeed.length > 5) sim.killFeed.pop();
    }

    function onNetMessage(msg) {
      if (!msg || !msg.type) return;
      if (msg.type === 'welcome') {
        if (msg.rooms) ui.roomList = msg.rooms;
        return;
      }
      if (msg.type === 'room_list') {
        ui.roomList = msg.rooms || [];
        return;
      }
      if (msg.type === 'error') {
        toast(msg.message || '联机出错');
        return;
      }
      if (msg.type === 'room_joined' || msg.type === 'room_updated') {
        if (msg.room) adoptRoom(msg.room);
        if (msg.type === 'room_joined') toast('已进入房间 #' + (msg.room ? msg.room.code : ''));
        return;
      }
      if (msg.type === 'player_left') {
        if (msg.room) adoptRoom(msg.room);
        if (sim && msg.id) sim.removeUnit(msg.id);
        return;
      }
      if (msg.type === 'left_room') {
        ui.room = null;
        return;
      }
      if (msg.type === 'match_started') {
        if (msg.room) adoptRoom(msg.room);
        beginBattle(true);
        return;
      }
      if (!sim || phase !== 'battle') return;

      if (msg.type === 'state') {
        if (msg.id && msg.id !== net.getSelfId()) sim.applyRemoteState(msg);
        return;
      }
      if (msg.type === 'bot_states') {
        if (net.isHost()) return;
        var bots = msg.bots || [];
        for (var i = 0; i < bots.length; i++) sim.applyRemoteState(bots[i]);
        if (msg.crates) {
          sim.crates.length = 0;
          for (var c = 0; c < msg.crates.length; c++) {
            var cr = msg.crates[c];
            if (cr && cr.active !== false) sim.crates.push(cr);
          }
        }
        if (msg.scores) {
          sim.scores.blue = msg.scores.blue || 0;
          sim.scores.red = msg.scores.red || 0;
        }
        return;
      }
      if (msg.type === 'fire') {
        if (msg.ownerId === net.getSelfId()) return;
        var shooter = sim.unitMap[msg.ownerId];
        if (!shooter) {
          shooter = sim.createUnit({
            id: msg.ownerId,
            name: '联机单位',
            team: msg.team || 'red',
            vehicleId: 'tank_mbt',
            isRemote: true
          });
        }
        sim.fireWeapon(shooter, msg.slot || 'primary', {
          origin: msg.origin,
          dir: msg.dir,
          targetId: msg.targetId
        });
        return;
      }
      if (msg.type === 'countermeasure') {
        if (msg.ownerId === net.getSelfId()) return;
        var cmOwner = sim.unitMap[msg.ownerId];
        if (cmOwner) sim.deployCountermeasure(cmOwner, true);
        return;
      }
      if (msg.type === 'kill') {
        if (msg.scores) {
          sim.scores.blue = msg.scores.blue || 0;
          sim.scores.red = msg.scores.red || 0;
        }
        if (msg.killEntry) pushKillFeed(msg.killEntry);
        var victim = msg.victimId ? sim.unitMap[msg.victimId] : null;
        if (victim && victim.alive && !victim.isLocal) {
          victim.hp = 0;
          victim.alive = false;
          victim.deaths += 1;
          victim.respawnTimer = Config.MATCH_CONFIG.respawnSeconds;
          victim.wreckTimer = 2.6;
          victim.hidden = false;
          sim.spawnExplosion(victim.x, victim.y + 1.4, victim.z, 1.55, true);
        }
      }
    }

    function beginBattle(online) {
      battleOnline = !!online;
      phase = 'battle';
      ui.modal = null;
      ui.showVehicleSwitcher = false;
      ui.zoomed = false;
      reportedKills = {};
      firePrimaryHeld = false;
      fireSecondaryHeld = false;
      var mapId = (ui.room && battleOnline && ui.room.mapId) || ui.selectedMap;
      var mode = (ui.room && battleOnline && ui.room.mode) || ui.selectedMode;
      var host = battleOnline ? net.isHost() : true;
      ensureTerrain(mapId);
      sim = Simulation.createSimulation({
        terrain: terrain,
        mode: mode,
        isHost: host,
        isOnline: battleOnline,
        onEvent: onSimEvent
      });
      ui.sim = sim;

      var humans;
      if (battleOnline && ui.room && ui.room.players && ui.room.players.length) {
        humans = ui.room.players;
      } else {
        humans = [{
          id: 'player',
          name: ui.playerName,
          team: ui.selectedTeam,
          vehicleId: ui.selectedVehicle
        }];
      }
      var selfId = battleOnline ? net.getSelfId() : 'player';
      var sawSelf = false;
      for (var i = 0; i < humans.length; i++) {
        var p = humans[i];
        var isMe = p.id === selfId;
        if (isMe) sawSelf = true;
        sim.createUnit({
          id: p.id,
          name: p.name || '战士',
          team: p.team || 'blue',
          vehicleId: p.vehicleId || ui.selectedVehicle,
          isLocal: isMe,
          isRemote: battleOnline && !isMe,
          isBot: false
        });
      }
      if (battleOnline && !sawSelf) {
        sim.createUnit({
          id: selfId,
          name: ui.playerName,
          team: ui.selectedTeam,
          vehicleId: ui.selectedVehicle,
          isLocal: true
        });
      }

      var botTarget = Config.MATCH_CONFIG.defaultBotCount + 1;
      var fill = !battleOnline || !ui.room || ui.room.fillBots !== false;
      var botCount = fill ? Math.max(0, botTarget - sim.units.length) : 0;
      var blueN = 0;
      var redN = 0;
      for (var u = 0; u < sim.units.length; u++) {
        if (sim.units[u].team === 'red') redN++;
        else blueN++;
      }
      var roster = ['tank_mbt', 'heli_wz10', 'tank_aa', 'heli_apache'];
      for (var b = 0; b < botCount; b++) {
        var team = blueN <= redN ? 'blue' : 'red';
        if (team === 'blue') blueN++;
        else redN++;
        sim.createUnit({
          id: 'bot_' + b,
          name: Config.BOT_NAMES[b % Config.BOT_NAMES.length],
          team: team,
          vehicleId: roster[b % roster.length],
          isBot: true,
          isRemote: battleOnline && !host,
          isLocal: false
        });
      }

      var local = sim.getLocalUnit();
      if (local) {
        aimYaw = local.yaw;
        aimPitch = local.category === 'heli' ? -0.2 : 0.06;
        camPos = { x: local.x - Math.sin(local.yaw) * 16, y: local.y + 8, z: local.z - Math.cos(local.yaw) * 16 };
        camTarget = { x: local.x, y: local.y + 2, z: local.z };
      }
      syncAcc = 0;
      worldAcc = 0;
      audio.unlock();
      toast(battleOnline ? '联机战场已展开' : '单人陆空大战开始 · 击毁敌方载具');
    }

    function updatePreview() {
      if (!terrain) return;
      var cfg = Config.VEHICLES[ui.selectedVehicle] || Config.VEHICLES.tank_mbt;
      var px = -128;
      var pz = -128;
      var ground = terrain.getHeight(px, pz);
      var py = cfg.category === 'heli' ? ground + 9 : ground;
      if (!preview) preview = {};
      preview.id = 'preview';
      preview.name = ui.playerName;
      preview.team = ui.selectedTeam;
      preview.vehicleId = cfg.id;
      preview.category = cfg.category;
      preview.x = px;
      preview.y = py;
      preview.z = pz;
      preview.yaw = time * 0.35;
      preview.pitch = cfg.category === 'heli' ? Math.sin(time * 0.8) * 0.08 : 0;
      preview.roll = cfg.category === 'heli' ? Math.sin(time * 0.6) * 0.1 : 0;
      preview.turretRelYaw = Math.sin(time * 0.55) * 0.7;
      preview.barrelPitch = 0.08 + Math.sin(time * 0.4) * 0.1;
      preview.rotorAngle = time * 14;
      preview.recoil = 0;
      preview.hitFlash = 0;
      preview.hp = cfg.maxHp;
      preview.maxHp = cfg.maxHp;
      preview.alive = true;
      preview.hidden = false;
    }

    function hangarCamera() {
      var focus = preview || { x: -128, y: 4, z: -128 };
      var ang = time * 0.22;
      var dist = focus.category === 'heli' ? 26 : 20;
      return {
        pos: {
          x: focus.x + Math.sin(ang) * dist,
          y: focus.y + 7.5,
          z: focus.z + Math.cos(ang) * dist
        },
        target: { x: focus.x, y: focus.y + 1.8, z: focus.z },
        fov: 42
      };
    }

    function updateBattleCamera(local, dt) {
      var shake = sim.getScreenShake();
      var desiredPos;
      var desiredTarget;
      var desiredFov;
      if (!local.alive) {
        var ang = time * 0.35;
        desiredPos = { x: local.x + Math.sin(ang) * 18, y: local.y + 9, z: local.z + Math.cos(ang) * 18 };
        desiredTarget = { x: local.x, y: local.y + 1.6, z: local.z };
        desiredFov = 56;
      } else {
        var zoomed = ui.zoomed;
        var heli = local.category === 'heli';
        var back = zoomed ? (heli ? 1.2 : 0.6) : (heli ? 18 : 13.2);
        var up = zoomed ? (heli ? 1.4 : 2.55) : (heli ? 6.2 : 5.2);
        var lookPitch = heli ? aimPitch * 0.35 : Math.max(-0.08, aimPitch * 0.28);
        var backDir = Math3D.forwardFromYawPitch(aimYaw, lookPitch);
        desiredPos = {
          x: local.x - backDir.x * back,
          y: local.y + up,
          z: local.z - backDir.z * back
        };
        var gh = terrain.getHeight(desiredPos.x, desiredPos.z);
        if (desiredPos.y < gh + 1.5) desiredPos.y = gh + 1.5;
        var look = Math3D.forwardFromYawPitch(aimYaw, aimPitch);
        var lookDist = zoomed ? 150 : 48;
        var eyeY = heli ? 0.3 : 2.25;
        desiredTarget = {
          x: local.x + look.x * lookDist,
          y: local.y + eyeY + look.y * lookDist,
          z: local.z + look.z * lookDist
        };
        desiredFov = zoomed ? (heli ? 32 : 24) : (heli ? 66 : 58);
      }
      if (shake > 0.01) {
        desiredPos.x += (Math.random() - 0.5) * shake * 0.7;
        desiredPos.y += (Math.random() - 0.5) * shake * 0.4;
      }
      var rate = local.alive ? 7.5 : 3.2;
      camPos = dampVec(camPos, desiredPos, dt, rate);
      camTarget = dampVec(camTarget, desiredTarget, dt, rate);
      camFov = damp(camFov, desiredFov, dt, 8);
    }

    function stickValue(px, py) {
      var w = platform.getWidth();
      var h = platform.getHeight();
      var compact = w < 860 || h < 500;
      var stickR = compact ? 52 : 62;
      var stickX = stickR + 22;
      var stickY = h - stickR - 22;
      var dx = px - stickX;
      var dy = py - stickY;
      var mag = Math.sqrt(dx * dx + dy * dy);
      var nx = dx / stickR;
      var ny = -dy / stickR;
      var len = Math.sqrt(nx * nx + ny * ny);
      if (len > 1) { nx /= len; ny /= len; }
      if (mag < 10) { nx = 0; ny = 0; }
      return { x: nx, y: ny, inside: mag <= stickR * 1.25 };
    }

    function addAim(dx, dy) {
      var sens = (ui.zoomed ? 0.00105 : 0.00255) * (ui.showTouch ? 1.35 : 1);
      aimYaw = Math3D.wrapAngle(aimYaw - dx * sens);
      aimPitch -= dy * sens * 0.82;
      var local = sim && sim.getLocalUnit();
      if (local && local.cfg) {
        if (local.category === 'tank') aimPitch = Math3D.clamp(aimPitch, local.cfg.minPitch, local.cfg.maxPitch);
        else aimPitch = Math3D.clamp(aimPitch, -0.72, 0.42);
      } else {
        aimPitch = Math3D.clamp(aimPitch, -0.8, 1.1);
      }
    }

    function refreshHeld() {
      firePrimaryHeld = false;
      fireSecondaryHeld = false;
      climbTouch = 0;
      stickActive = false;
      var ids = Object.keys(pointers);
      for (var i = 0; i < ids.length; i++) {
        var p = pointers[ids[i]];
        if (p.kind === 'button' && p.action === 'touch_primary') firePrimaryHeld = true;
        if (p.kind === 'button' && p.action === 'touch_secondary') fireSecondaryHeld = true;
        if (p.kind === 'button' && p.action === 'touch_climb_up') climbTouch += 1;
        if (p.kind === 'button' && p.action === 'touch_climb_dn') climbTouch -= 1;
        if (p.kind === 'mouse') {
          if (p.button === 2) fireSecondaryHeld = true;
          else firePrimaryHeld = true;
        }
        if (p.kind === 'stick') stickActive = true;
      }
      climbTouch = Math3D.clamp(climbTouch, -1, 1);
      if (!stickActive) { joyX = 0; joyY = 0; }
    }

    function readControl() {
      var ctrl = {
        moveX: 0,
        moveY: 0,
        climb: 0,
        firePrimary: false,
        fireSecondary: false,
        countermeasure: false,
        aimYaw: aimYaw,
        aimPitch: aimPitch,
        holdRespawn: false
      };
      var local = sim.getLocalUnit();
      if (!local) return ctrl;
      if (ui.showVehicleSwitcher && !local.alive) ctrl.holdRespawn = true;
      if (keys.KeyA || keys.ArrowLeft) ctrl.moveX -= 1;
      if (keys.KeyD || keys.ArrowRight) ctrl.moveX += 1;
      if (keys.KeyW || keys.ArrowUp) ctrl.moveY += 1;
      if (keys.KeyS || keys.ArrowDown) ctrl.moveY -= 1;
      if (stickActive) {
        ctrl.moveX = joyX;
        ctrl.moveY = joyY;
      }
      if (keys.Space) ctrl.climb += 1;
      if (keys.KeyC || keys.ControlLeft || keys.KeyQ) ctrl.climb -= 1;
      ctrl.climb = Math3D.clamp(ctrl.climb + climbTouch, -1, 1);
      ctrl.moveX = Math3D.clamp(ctrl.moveX, -1, 1);
      ctrl.moveY = Math3D.clamp(ctrl.moveY, -1, 1);
      var fighting = local.alive && !sim.isMatchEnded() && !ui.showVehicleSwitcher;
      if (fighting) {
        ctrl.firePrimary = firePrimaryHeld;
        ctrl.fireSecondary = fireSecondaryHeld;
        if (cmEdge) {
          ctrl.countermeasure = true;
          cmEdge = false;
        }
      } else if (cmEdge) {
        cmEdge = false;
      }
      return ctrl;
    }

    function syncNet(dt) {
      if (!battleOnline || !sim || net.getStatus() !== 'connected') return;
      syncAcc += dt;
      var local = sim.getLocalUnit();
      var interval = 1 / (Config.MATCH_CONFIG.netSyncHz || 20);
      if (local && syncAcc >= interval) {
        syncAcc = 0;
        net.sendState(local);
      }
      worldAcc += dt;
      if (net.isHost() && worldAcc >= 0.1) {
        worldAcc = 0;
        var bots = [];
        for (var i = 0; i < sim.units.length; i++) {
          var u = sim.units[i];
          if (!u.isBot || u.isRemote) continue;
          bots.push({
            id: u.id,
            name: u.name,
            team: u.team,
            vehicleId: u.vehicleId,
            x: Math.round(u.x * 100) / 100,
            y: Math.round(u.y * 100) / 100,
            z: Math.round(u.z * 100) / 100,
            vx: u.vx, vy: u.vy, vz: u.vz,
            yaw: u.yaw, pitch: u.pitch, roll: u.roll,
            turretRelYaw: u.turretRelYaw,
            barrelPitch: u.barrelPitch,
            hp: u.hp,
            alive: u.alive,
            kills: u.kills,
            deaths: u.deaths,
            score: u.score
          });
        }
        var crates = [];
        for (var c = 0; c < sim.crates.length; c++) {
          var cr = sim.crates[c];
          if (!cr.active) continue;
          crates.push({ x: cr.x, y: cr.y, z: cr.z, active: true });
        }
        net.sendEvent({
          type: 'bot_states',
          bots: bots,
          crates: crates,
          scores: { blue: sim.scores.blue, red: sim.scores.red }
        });
      }
    }

    function renderWorld(camera, vehicles, thermal, focus) {
      return renderer.render({
        camera: camera,
        time: time,
        thermal: !!thermal,
        vehicles: vehicles || [],
        projectiles: sim ? sim.projectiles : [],
        particles: sim ? sim.particles : [],
        flares: sim ? sim.flares : [],
        dynamicLights: sim ? sim.dynamicLights : [],
        crates: sim ? sim.crates : [],
        shadowFocus: focus || camera.target
      });
    }

    function presentHud(draw) {
      platform.beginHudFrame();
      if (platform.ctx) draw(platform.ctx, platform.getWidth(), platform.getHeight());
      if (platform.runtime === 'wx-minigame' && renderer.blitHud) {
        renderer.blitHud(platform.hudCanvas);
      }
    }

    function frame(dt) {
      if (paused) dt = 0;
      dt = Math.max(0, Math.min(0.05, dt || 0));
      time += dt;
      if (ui.toastTimer > 0) ui.toastTimer = Math.max(0, ui.toastTimer - dt);
      ui.pingMs = net.getPing();
      ui.pointerLocked = !!(platform.isPointerLocked && platform.isPointerLocked());
      ui.isTouch = !!(platform.isTouchDevice && platform.isTouchDevice());
      ui.showTouch = ui.isTouch;
      ui.joyX = joyX;
      ui.joyY = joyY;
      ui.sim = sim;

      var dpr = platform.getDpr ? platform.getDpr() : 1;
      renderer.resize(Math.round(platform.getWidth() * dpr), Math.round(platform.getHeight() * dpr));

      if (phase === 'hangar') {
        if (!terrain || loadedMap !== ui.selectedMap) ensureTerrain(ui.selectedMap);
        listAcc += dt;
        if (net.getStatus() === 'connected' && net.getMode() === 'ws' && !ui.room && listAcc > 3.2) {
          listAcc = 0;
          net.listRooms();
        }
        updatePreview();
        var hangCam = hangarCamera();
        renderWorld(hangCam, preview ? [preview] : [], false, { x: hangCam.target.x, y: hangCam.target.y, z: hangCam.target.z });
        presentHud(function (ctx, w, h) { hud.renderHangar(ctx, w, h, ui); });
        audio.updateEngine(false, 'tank', 0);
        return;
      }

      if (!sim) return;
      var ctrl = readControl();
      if (!paused) {
        sim.step(dt, ctrl);
        syncNet(dt);
      }
      var local = sim.getLocalUnit();
      if (local) {
        updateBattleCamera(local, Math.max(dt, 0.001));
        if (local.lockProgress > 0.08) audio.playLockTone(local.lockProgress >= 0.96);
        if (local.incomingWarning) audio.playRwrWarning();
        var throttle = Math.min(1, Math.abs(local.speed) / Math.max(1, local.cfg.maxSpeed));
        audio.updateEngine(local.alive && !paused, local.category, throttle);
        ui.cameraYaw = aimYaw;
        var origin = { x: local.x, y: local.y + 2, z: local.z };
        var aimDir = Math3D.forwardFromYawPitch(local.aimYaw, local.aimPitch);
        var ray = sim.terrain.raycastWorld(origin, aimDir, 420);
        ui.aimDist = ray && ray.hit ? ray.dist : 420;
        var muzzle = Math3D.forwardFromYawPitch(local.turretYaw, local.barrelPitch);
        var muzzleY = local.category === 'tank' ? 2.2 : 0.2;
        ui.barrelAimWorld = {
          x: local.x + muzzle.x * 80,
          y: local.y + muzzleY + muzzle.y * 80,
          z: local.z + muzzle.z * 80
        };
        if (!local.alive || sim.isMatchEnded()) ui.zoomed = false;
      }
      var vp = renderWorld(
        { pos: camPos, target: camTarget, fov: camFov },
        sim.units,
        ui.zoomed && local && local.category === 'heli',
        local ? { x: local.x, y: local.y, z: local.z } : camTarget
      );
      ui.vpMat = vp && vp.vp;
      presentHud(function (ctx, w, h) { hud.renderBattle(ctx, w, h, ui); });
    }

    function handleUi(id, payload) {
      if (!id || id === 'modal_blocker') return;
      if (id === 'select_vehicle') {
        ui.selectedVehicle = payload;
        syncRoomPlayer();
        return;
      }
      if (id === 'select_map') {
        if (ui.room && !net.isHost()) { toast('只有房主可以更换地图'); return; }
        ui.selectedMap = payload;
        ensureTerrain(payload);
        syncRoomPlayer();
        return;
      }
      if (id === 'select_mode') {
        if (ui.room && !net.isHost()) { toast('只有房主可以更换模式'); return; }
        ui.selectedMode = payload;
        syncRoomPlayer();
        return;
      }
      if (id === 'open_profile_modal') { ui.modal = 'profile'; return; }
      if (id === 'close_modal') { ui.modal = null; return; }
      if (id === 'profile_pick') {
        ui.playerName = String(payload || ui.playerName).slice(0, 14);
        ui.modal = null;
        syncRoomPlayer();
        return;
      }
      if (id === 'profile_custom') {
        requestText('输入呼号（最多 14 字）', ui.playerName, function (v) {
          if (!v) return;
          var name = String(v).trim().slice(0, 14);
          if (!name) return;
          ui.playerName = name;
          ui.modal = null;
          syncRoomPlayer();
        });
        return;
      }
      if (id === 'start_solo') { beginBattle(false); return; }
      if (id === 'create_room') {
        connectThen(function () { net.createRoom(playerSpec()); });
        return;
      }
      if (id === 'quick_match') {
        connectThen(function () { net.quickMatch(playerSpec()); });
        return;
      }
      if (id === 'open_join_modal') {
        requestText('输入 4 位房间号', '', function (v) {
          if (!v) return;
          var code = String(v).trim().toUpperCase();
          if (!code) return;
          connectThen(function () { net.joinRoom(code, playerSpec()); });
        });
        return;
      }
      if (id === 'join_listed_room') {
        connectThen(function () { net.joinRoom(payload, playerSpec()); });
        return;
      }
      if (id === 'local_tab_mp') {
        requestText('两个窗口输入同一个口令', 'TANK', function (v) {
          var code = String(v || 'TANK').trim().toUpperCase() || 'TANK';
          var ok = net.connectLocalTab(code, playerSpec());
          if (!ok) toast('当前环境不支持同机双窗联机');
        });
        return;
      }
      if (id === 'switch_team') {
        ui.selectedTeam = ui.selectedTeam === 'blue' ? 'red' : 'blue';
        syncRoomPlayer();
        return;
      }
      if (id === 'leave_room') {
        if (net.leaveRoom) net.leaveRoom();
        ui.room = null;
        if (phase === 'battle') {
          phase = 'hangar';
          sim = null;
          ui.sim = null;
          battleOnline = false;
          audio.updateEngine(false, 'tank', 0);
        }
        return;
      }
      if (id === 'start_online_match') {
        if (!ui.room) return;
        syncRoomPlayer();
        if (!net.isHost()) { toast('等待房主开始战斗'); return; }
        net.startMatch();
        return;
      }
      if (id === 'btn_mute') {
        ui.muted = !ui.muted;
        audio.setMuted(ui.muted);
        return;
      }
      if (id === 'btn_menu') {
        phase = 'hangar';
        sim = null;
        ui.sim = null;
        battleOnline = false;
        ui.showVehicleSwitcher = false;
        ui.zoomed = false;
        firePrimaryHeld = false;
        fireSecondaryHeld = false;
        if (platform.exitPointerLock) platform.exitPointerLock();
        audio.updateEngine(false, 'tank', 0);
        return;
      }
      if (id === 'btn_rematch') {
        if (battleOnline) {
          if (!net.isHost()) { toast('等待房主再开一局'); return; }
          net.startMatch();
        } else {
          beginBattle(false);
        }
        return;
      }
      if (id === 'btn_switch_veh') {
        ui.showVehicleSwitcher = !ui.showVehicleSwitcher;
        if (ui.showVehicleSwitcher && platform.exitPointerLock) platform.exitPointerLock();
        return;
      }
      if (id === 'touch_zoom') {
        ui.zoomed = !ui.zoomed;
        return;
      }
      if (id === 'touch_flare') {
        cmEdge = true;
        return;
      }
      if (id === 'respawn_pick_vehicle') {
        var local = sim && sim.getLocalUnit();
        if (!local || !payload) return;
        ui.selectedVehicle = payload;
        local.pendingVehicleId = payload;
        if (local.alive) {
          sim.respawnUnit(local, payload);
          local.pendingVehicleId = null;
          ui.showVehicleSwitcher = false;
          aimYaw = local.yaw;
          aimPitch = local.category === 'heli' ? -0.2 : 0.06;
        } else {
          local.respawnTimer = Math.min(local.respawnTimer, 0.35);
          ui.showVehicleSwitcher = false;
        }
        syncRoomPlayer();
        return;
      }
      if (id === 'close_vehicle_switcher') {
        ui.showVehicleSwitcher = false;
      }
    }

    function onPointerDown(id, x, y, isTouch, button) {
      audio.unlock();
      var hit = null;
      if (platform.ctx) hit = hud.hitTest(x, y);
      if (hit) {
        pointers[id] = { kind: 'button', action: hit.id, payload: hit.payload, button: button || 0 };
        if (hit.id === 'touch_primary' || hit.id === 'touch_secondary' || hit.id === 'touch_climb_up' || hit.id === 'touch_climb_dn') {
          refreshHeld();
        } else {
          handleUi(hit.id, hit.payload);
        }
        return;
      }
      if (phase !== 'battle' || !sim || sim.isMatchEnded()) return;
      var local = sim.getLocalUnit();
      if (!local || !local.alive || ui.showVehicleSwitcher) return;
      if (isTouch || ui.showTouch) {
        var stick = stickValue(x, y);
        if (stick.inside) {
          pointers[id] = { kind: 'stick' };
          joyX = stick.x;
          joyY = stick.y;
          stickActive = true;
          return;
        }
        pointers[id] = { kind: 'look' };
        return;
      }
      pointers[id] = { kind: 'mouse', button: button || 0 };
      if (platform.requestPointerLock && !platform.isPointerLocked()) platform.requestPointerLock();
      refreshHeld();
    }

    function onPointerMove(id, x, y, isTouch, dx, dy, locked) {
      var p = pointers[id];
      if (p && p.kind === 'stick') {
        var stick = stickValue(x, y);
        joyX = stick.x;
        joyY = stick.y;
        stickActive = true;
        return;
      }
      if (locked || (p && (p.kind === 'look' || p.kind === 'mouse'))) {
        addAim(dx || 0, dy || 0);
      }
    }

    function onPointerUp(id) {
      if (!pointers[id]) return;
      delete pointers[id];
      refreshHeld();
    }

    function onKeyDown(code, e) {
      if (!code) return;
      if (e && e.preventDefault && (code === 'Space' || code.indexOf('Arrow') === 0 || code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD')) {
        e.preventDefault();
      }
      var wasDown = !!keys[code];
      keys[code] = true;
      if (wasDown) return;
      if (code === 'KeyF') cmEdge = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight') ui.zoomed = !ui.zoomed;
      if (code === 'KeyV') {
        ui.showVehicleSwitcher = !ui.showVehicleSwitcher;
        if (ui.showVehicleSwitcher && platform.exitPointerLock) platform.exitPointerLock();
      }
      if (code === 'KeyM') {
        ui.muted = !ui.muted;
        audio.setMuted(ui.muted);
      }
      if (code === 'Escape') {
        ui.modal = null;
        ui.showVehicleSwitcher = false;
        if (platform.exitPointerLock) platform.exitPointerLock();
      }
      if (code === 'Enter' && phase === 'hangar' && !ui.modal) {
        if (ui.room) handleUi('start_online_match');
        else beginBattle(false);
      }
    }

    function onKeyUp(code) {
      if (code) keys[code] = false;
    }

    platform.bindInput({
      onPointerDown: onPointerDown,
      onPointerMove: onPointerMove,
      onPointerUp: onPointerUp,
      onKeyDown: onKeyDown,
      onKeyUp: onKeyUp,
      onPointerLockChange: function (locked) { ui.pointerLocked = !!locked; },
      onResize: function () {
        var dpr = platform.getDpr ? platform.getDpr() : 1;
        renderer.resize(Math.round(platform.getWidth() * dpr), Math.round(platform.getHeight() * dpr));
      }
    });

    if (opts.autoConnect !== false) {
      net.connectWebSocket(wsUrl);
    }

    function start() {
      if (started) return;
      started = true;
      ensureTerrain(ui.selectedMap);
      platform.onLoop(frame);
    }

    return {
      start: start,
      step: frame,
      pause: function () { paused = true; audio.updateEngine(false, 'tank', 0); },
      resume: function () { paused = false; },
      destroy: function () {
        paused = true;
        if (platform.stopLoop) platform.stopLoop();
        if (net.disconnect) net.disconnect();
        if (renderer.destroy) renderer.destroy();
        if (platform.destroy) platform.destroy();
      },
      getPhase: function () { return phase; },
      getSim: function () { return sim; },
      startSolo: function () { beginBattle(false); },
      setKey: function (code, down) {
        if (down) onKeyDown(code);
        else onKeyUp(code);
      },
      handleUi: handleUi
    };
  }

  var exported = { createGame: createGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Game = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
