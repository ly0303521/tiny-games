#!/usr/bin/env node
'use strict';

var assert = require('assert');
var crypto = require('crypto');
var fs = require('fs');
var http = require('http');
var net = require('net');
var path = require('path');
var child = require('child_process');

var root = path.resolve(__dirname, '..');
var Config = require('../src/config.js');
var Terrain = require('../src/terrain.js');
var Simulation = require('../src/simulation.js');
var Hud = require('../src/hud-renderer.js');
var Audio = require('../src/audio.js');
var Game = require('../src/game.js');
var Server = require('../server/server.js');

function createMockCtx() {
  var grad = { addColorStop: function () {} };
  var ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    setTransform: function () {},
    clearRect: function () {},
    fillRect: function () {},
    strokeRect: function () {},
    beginPath: function () {},
    closePath: function () {},
    moveTo: function () {},
    lineTo: function () {},
    quadraticCurveTo: function () {},
    arc: function () {},
    rect: function () {},
    fill: function () {},
    stroke: function () {},
    save: function () {},
    restore: function () {},
    clip: function () {},
    translate: function () {},
    rotate: function () {},
    fillText: function () {},
    measureText: function (t) { return { width: String(t || '').length * 8 }; },
    createLinearGradient: function () { return grad; }
  };
  return ctx;
}

function createMockPlatform() {
  return {
    runtime: 'web',
    gl: null,
    ctx: createMockCtx(),
    getWidth: function () { return 1280; },
    getHeight: function () { return 720; },
    getDpr: function () { return 1; },
    isTouchDevice: function () { return false; },
    isPointerLocked: function () { return false; },
    resize: function () {},
    bindInput: function () {},
    beginHudFrame: function () {},
    requestPointerLock: function () {},
    exitPointerLock: function () {},
    vibrate: function () {},
    getStorage: function (_key, fallback) { return fallback; },
    setStorage: function () {},
    onLoop: function () {},
    stopLoop: function () {},
    destroy: function () {}
  };
}

function finiteUnit(u) {
  assert(Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(u.z), u.id + ' position');
  assert(Number.isFinite(u.yaw) && Number.isFinite(u.hp), u.id + ' state');
}

function testTerrainAndCombat() {
  var terrain = Terrain.createTerrain('canyon');
  var h = terrain.getHeight(0, 0);
  assert(Number.isFinite(h), 'height');
  assert(terrain.spawnPoints.blue.length >= 4, 'spawns');
  assert(terrain.buildings.length > 8, 'buildings');
  var down = terrain.raycastWorld({ x: 0, y: 80, z: 0 }, { x: 0, y: -1, z: 0 }, 200);
  assert(down.hit && down.dist > 0, 'raycast ground');

  var events = [];
  var sim = Simulation.createSimulation({
    terrain: terrain,
    mode: 'team',
    isHost: true,
    isOnline: false,
    onEvent: function (evt) { events.push(evt.type); }
  });
  var tank = sim.createUnit({
    id: 'player',
    name: '测试车长',
    team: 'blue',
    vehicleId: 'tank_mbt',
    isLocal: true
  });
  var heli = sim.createUnit({
    id: 'bandit',
    name: '敌机',
    team: 'red',
    vehicleId: 'heli_wz10',
    isBot: true
  });
  var x0 = tank.x;
  var z0 = tank.z;
  var y0 = heli.y;
  var moved = 0;
  for (var i = 0; i < 90; i++) {
    sim.step(1 / 30, {
      moveY: 1,
      moveX: 0.2,
      aimYaw: tank.aimYaw,
      aimPitch: 0.05,
      firePrimary: i === 2,
      fireSecondary: i > 10 && i < 20
    });
    moved = Math.max(moved, Math.abs(tank.x - x0) + Math.abs(tank.z - z0));
    finiteUnit(tank);
    finiteUnit(heli);
  }
  assert(moved > 4, 'tank should drive, moved ' + moved.toFixed(2));
  assert(heli.y > y0 + 2, 'heli bot should take off');
  assert(events.indexOf('fire') >= 0, 'cannon should report fire');
  assert(sim.projectiles.length >= 0, 'projectiles list');
  sim.applyDamage(heli, 9999, tank.id, 'shell', { x: heli.x, y: heli.y, z: heli.z });
  assert(!heli.alive, 'heli destroyed');
  assert(sim.scores.blue === 1, 'team score');
  assert(tank.kills === 1, 'kill credit');
  assert(sim.killFeed.length === 1, 'kill feed');

  var harbor = Terrain.createTerrain('harbor');
  var citadel = Terrain.createTerrain('citadel');
  assert(harbor.waterLevel !== citadel.waterLevel, 'maps differ');
  console.log('  地形 / 坦克行驶 / 直升机起飞 / 击毁计分 通过');
}

function testHudAndGameLoop() {
  var hud = Hud.createHudRenderer();
  var ctx = createMockCtx();
  hud.renderHangar(ctx, 1280, 720, {
    playerName: '指挥官',
    selectedVehicle: 'heli_apache',
    selectedMap: 'harbor',
    selectedMode: 'team',
    selectedTeam: 'red',
    room: null,
    roomList: [{ code: 'AB12', playerCount: 1, maxPlayers: 12, status: 'lobby' }],
    netStatus: 'disconnected',
    netDetail: '离线',
    pingMs: 0,
    toast: '',
    toastTimer: 0,
    isTouch: false
  });
  var foundSolo = false;
  var foundHeli = false;
  for (var y = 0; y < 720; y += 8) {
    for (var x = 0; x < 1280; x += 8) {
      var hit = hud.hitTest(x, y);
      if (!hit) continue;
      if (hit.id === 'start_solo') foundSolo = true;
      if (hit.id === 'select_vehicle' && hit.payload === 'heli_wz10') foundHeli = true;
    }
  }
  assert(foundSolo, 'hangar exposes solo deploy');
  assert(foundHeli, 'hangar exposes helicopter card');

  var platform = createMockPlatform();
  var audio = Audio.createAudio();
  var game = Game.createGame({
    platform: platform,
    audio: audio,
    autoConnect: false
  });
  game.step(0.016);
  assert.strictEqual(game.getPhase(), 'hangar');
  game.handleUi('select_vehicle', 'tank_mbt');
  game.handleUi('select_map', 'canyon');
  game.startSolo();
  assert.strictEqual(game.getPhase(), 'battle');
  var sim = game.getSim();
  assert(sim.getLocalUnit(), 'local commander exists');
  assert(sim.units.length >= 8, '4v4 roster, got ' + sim.units.length);
  var tanks = 0;
  var helis = 0;
  for (var i = 0; i < sim.units.length; i++) {
    if (sim.units[i].category === 'heli') helis++;
    else tanks++;
  }
  assert(tanks >= 2 && helis >= 2, 'both arms present');
  game.setKey('KeyW', true);
  game.setKey('KeyD', true);
  var start = { x: sim.getLocalUnit().x, z: sim.getLocalUnit().z };
  var travel = 0;
  for (var s = 0; s < 75; s++) {
    game.step(1 / 30);
    var local = sim.getLocalUnit();
    finiteUnit(local);
    for (var u = 0; u < sim.units.length; u++) finiteUnit(sim.units[u]);
    travel = Math.max(travel, Math.abs(local.x - start.x) + Math.abs(local.z - start.z));
  }
  assert(travel > 3, 'player drives in the match loop, travel ' + travel.toFixed(2));
  assert(sim.getMatchTime() < Config.MATCH_CONFIG.durationSeconds, 'clock runs');

  var heliGame = Game.createGame({
    platform: createMockPlatform(),
    audio: Audio.createAudio(),
    autoConnect: false
  });
  heliGame.handleUi('select_vehicle', 'heli_wz10');
  heliGame.startSolo();
  var pilot = heliGame.getSim().getLocalUnit();
  assert.strictEqual(pilot.category, 'heli');
  var alt0 = pilot.y;
  heliGame.setKey('Space', true);
  heliGame.setKey('KeyW', true);
  for (var f = 0; f < 60; f++) heliGame.step(1 / 30);
  assert(pilot.y > alt0 + 3, 'helicopter climbs, dy ' + (pilot.y - alt0).toFixed(2));
  finiteUnit(pilot);
  console.log('  机库点击 / 单人对战循环 / 直升机爬升 通过');
}

function encodeClientFrame(text) {
  var payload = Buffer.from(text, 'utf8');
  var mask = crypto.randomBytes(4);
  var header;
  if (payload.length < 126) {
    header = Buffer.alloc(6);
    header[0] = 0x81;
    header[1] = 0x80 | payload.length;
    mask.copy(header, 2);
  } else {
    header = Buffer.alloc(8);
    header[0] = 0x81;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
    mask.copy(header, 4);
  }
  var masked = Buffer.alloc(payload.length);
  for (var i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
  return Buffer.concat([header, masked]);
}

function WsClient(port) {
  var self = this;
  this.socket = net.connect(port, '127.0.0.1');
  this.buf = Buffer.alloc(0);
  this.upgraded = false;
  this.messages = [];
  this.pending = [];
  this.socket.on('data', function (chunk) { self._onData(chunk); });
  this.socket.on('error', function (err) { self._fail(err); });
  this.socket.on('connect', function () {
    var key = crypto.randomBytes(16).toString('base64');
    self.socket.write(
      'GET /ws HTTP/1.1\r\n' +
      'Host: 127.0.0.1:' + port + '\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      'Sec-WebSocket-Key: ' + key + '\r\n' +
      'Sec-WebSocket-Version: 13\r\n\r\n'
    );
  });
}

WsClient.prototype._fail = function (err) {
  while (this.pending.length) this.pending.shift().reject(err);
};

WsClient.prototype._emit = function (msg) {
  if (this.pending.length) this.pending.shift().resolve(msg);
  else this.messages.push(msg);
};

WsClient.prototype._consumeFrames = function () {
  while (this.buf.length >= 2) {
    var b1 = this.buf[1];
    var len = b1 & 0x7f;
    var offset = 2;
    if (len === 126) {
      if (this.buf.length < 4) return;
      len = this.buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (this.buf.length < 10) return;
      len = this.buf.readUInt32BE(6);
      offset = 10;
    }
    if (this.buf.length < offset + len) return;
    var opcode = this.buf[0] & 0x0f;
    var payload = this.buf.slice(offset, offset + len);
    this.buf = this.buf.slice(offset + len);
    if (opcode === 0x1) {
      try { this._emit(JSON.parse(payload.toString('utf8'))); } catch (_) {}
    }
  }
};

WsClient.prototype._onData = function (chunk) {
  this.buf = Buffer.concat([this.buf, chunk]);
  if (!this.upgraded) {
    var text = this.buf.toString('utf8');
    var cut = text.indexOf('\r\n\r\n');
    if (cut < 0) return;
    this.upgraded = true;
    this.buf = this.buf.slice(Buffer.byteLength(text.slice(0, cut + 4)));
  }
  this._consumeFrames();
};

WsClient.prototype.send = function (obj) {
  this.socket.write(encodeClientFrame(JSON.stringify(obj)));
};

WsClient.prototype.next = function (timeoutMs) {
  var self = this;
  if (this.messages.length) return Promise.resolve(this.messages.shift());
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () {
      reject(new Error('websocket message timeout'));
    }, timeoutMs || 2000);
    self.pending.push({
      resolve: function (msg) { clearTimeout(timer); resolve(msg); },
      reject: function (err) { clearTimeout(timer); reject(err); }
    });
  });
};

WsClient.prototype.close = function () {
  try { this.socket.end(); } catch (_) {}
};

function waitFor(client, type) {
  return client.next(2500).then(function again(msg) {
    if (msg.type === type) return msg;
    return client.next(2500).then(again);
  });
}

function testMultiplayer() {
  var server = Server.createMultiplayerServer({ port: 0, silent: true });
  return new Promise(function (resolve, reject) {
    server.start(function (port) {
      var httpDone = new Promise(function (res, rej) {
        http.get({ host: '127.0.0.1', port: port, path: '/api/rooms' }, function (response) {
          var data = '';
          response.on('data', function (c) { data += c; });
          response.on('end', function () {
            var body = JSON.parse(data);
            assert.strictEqual(body.ok, true);
            assert(Array.isArray(body.rooms));
            res();
          });
        }).on('error', rej);
      });

      var alpha = new WsClient(port);
      var bravo = new WsClient(port);
      var flow = httpDone.then(function () {
        return waitFor(alpha, 'welcome');
      }).then(function () {
        alpha.send({
          type: 'create_room',
          name: '蓝军指挥',
          vehicleId: 'tank_mbt',
          team: 'blue',
          mapId: 'canyon',
          mode: 'team',
          fillBots: true
        });
        return waitFor(alpha, 'room_joined');
      }).then(function (joined) {
        assert(joined.room && joined.room.code, 'room code');
        assert.strictEqual(joined.room.players.length, 1);
        bravo.send({
          type: 'join_room',
          code: joined.room.code,
          name: '红军飞行员',
          vehicleId: 'heli_wz10',
          team: 'red'
        });
        return Promise.all([
          waitFor(bravo, 'room_joined'),
          waitFor(alpha, 'room_updated')
        ]);
      }).then(function (pair) {
        var room = pair[0].room;
        assert.strictEqual(room.players.length, 2);
        var vehicles = {};
        for (var i = 0; i < room.players.length; i++) vehicles[room.players[i].vehicleId] = true;
        assert(vehicles.tank_mbt && vehicles.heli_wz10, 'tank and heli both deployed');
        bravo.send({ type: 'start_match' });
        return waitFor(bravo, 'error');
      }).then(function (errMsg) {
        assert(errMsg.message.indexOf('房主') >= 0, 'non-host cannot start');
        alpha.send({ type: 'start_match' });
        return Promise.all([
          waitFor(alpha, 'match_started'),
          waitFor(bravo, 'match_started')
        ]);
      }).then(function (started) {
        assert.strictEqual(started[0].room.status, 'playing');
        assert.strictEqual(started[1].room.players.length, 2);
        alpha.close();
        bravo.close();
      });

      flow.then(function () {
        server.close(function () { resolve(); });
      }).catch(function (err) {
        try { alpha.close(); bravo.close(); } catch (_) {}
        server.close(function () { reject(err); });
      });
    });
  });
}

function testMiniprogramSync() {
  child.execSync('node scripts/sync-miniprogram.js', { cwd: root, stdio: 'inherit' });
  var engineGame = path.join(root, 'miniprogram', 'engine', 'game.js');
  assert(fs.existsSync(engineGame), 'miniprogram engine synced');
  var page = fs.readFileSync(path.join(root, 'miniprogram', 'pages', 'battle', 'battle.js'), 'utf8');
  assert(page.indexOf('wx-miniprogram') >= 0, 'page boots miniprogram runtime');
  assert(page.indexOf('glCanvas') >= 0 && page.indexOf('hudCanvas') >= 0, 'dual canvas');
  var wxml = fs.readFileSync(path.join(root, 'miniprogram', 'pages', 'battle', 'battle.wxml'), 'utf8');
  assert(wxml.indexOf('type="webgl"') >= 0 && wxml.indexOf('type="2d"') >= 0, 'wxml canvases');
  console.log('  微信小程序双画布壳已同步');
}

function main() {
  console.log('铁翼雷霆 3D 验证');
  testTerrainAndCombat();
  testHudAndGameLoop();
  testMiniprogramSync();
  return testMultiplayer().then(function () {
    console.log('  双人房间（坦克 + 直升机）开局 通过');
    console.log('全部通过');
  });
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
