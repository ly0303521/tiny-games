#!/usr/bin/env node
'use strict';

// 《铁翼雷霆 3D》零依赖多人实时联机 WebSocket + HTTP 服务器
// 原生兼容：浏览器 WebSocket (ws://) + 微信小程序 wx.connectSocket (wss://)
// 支持 Node.js v10+ 到 v22+，无需 npm install

var http = require('http');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
var ROOT_DIR = path.resolve(__dirname, '..');
var DEFAULT_PORT = parseInt(process.env.PORT, 10) || 8086;

var MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function encodeWsFrame(payloadBuf, opcode) {
  var op = opcode !== undefined ? opcode : 0x1;
  var len = payloadBuf.length;
  var header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | op;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | op;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | op;
    header[1] = 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  }
  return Buffer.concat([header, payloadBuf]);
}

function createMultiplayerServer(options) {
  var opts = options || {};
  var port = opts.port !== undefined ? opts.port : DEFAULT_PORT;
  var silent = !!opts.silent;

  var clients = {};
  var rooms = {};
  var nextClientSeq = 1;

  function randomRoomCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var attempt = 0; attempt < 20; attempt++) {
      var code = '';
      for (var i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      if (!rooms[code]) return code;
    }
    return String(1000 + Math.floor(Math.random() * 8999));
  }

  function sendJson(client, obj) {
    if (!client || client.closed || !client.socket || client.socket.destroyed) return;
    try {
      var buf = Buffer.from(JSON.stringify(obj), 'utf8');
      client.socket.write(encodeWsFrame(buf, 0x1));
    } catch (_) {}
  }

  function broadcastRoom(room, obj, excludeId) {
    if (!room) return;
    var payload = encodeWsFrame(Buffer.from(JSON.stringify(obj), 'utf8'), 0x1);
    var ids = Object.keys(room.players);
    for (var i = 0; i < ids.length; i++) {
      var pid = ids[i];
      if (excludeId && pid === excludeId) continue;
      var c = clients[pid];
      if (c && !c.closed && c.socket && !c.socket.destroyed) {
        try { c.socket.write(payload); } catch (_) {}
      }
    }
  }

  function serializeRoom(room) {
    var list = [];
    var ids = Object.keys(room.players);
    for (var i = 0; i < ids.length; i++) {
      var p = room.players[ids[i]];
      list.push({
        id: p.id,
        name: p.name,
        team: p.team,
        vehicleId: p.vehicleId,
        ready: p.ready,
        isHost: p.id === room.hostId,
        kills: p.kills,
        deaths: p.deaths
      });
    }
    return {
      code: room.code,
      name: room.name,
      mapId: room.mapId,
      mode: room.mode,
      fillBots: room.fillBots,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: room.maxPlayers,
      scores: room.scores,
      players: list
    };
  }

  function getPublicRoomList() {
    var out = [];
    var codes = Object.keys(rooms);
    for (var i = 0; i < codes.length; i++) {
      var r = rooms[codes[i]];
      var count = Object.keys(r.players).length;
      if (count === 0) continue;
      out.push({
        code: r.code,
        name: r.name,
        mapId: r.mapId,
        mode: r.mode,
        status: r.status,
        playerCount: count,
        maxPlayers: r.maxPlayers
      });
    }
    return out;
  }

  function chooseBalancedTeam(room) {
    var blue = 0, red = 0;
    var ids = Object.keys(room.players);
    for (var i = 0; i < ids.length; i++) {
      if (room.players[ids[i]].team === 'red') red++;
      else blue++;
    }
    return blue <= red ? 'blue' : 'red';
  }

  function leaveCurrentRoom(client) {
    if (!client.roomCode) return;
    var room = rooms[client.roomCode];
    client.roomCode = null;
    if (!room) return;
    delete room.players[client.id];
    var remaining = Object.keys(room.players);
    if (remaining.length === 0) {
      delete rooms[room.code];
      return;
    }
    if (room.hostId === client.id) {
      room.hostId = remaining[0];
    }
    broadcastRoom(room, { type: 'player_left', id: client.id, room: serializeRoom(room) });
  }

  function joinRoomInternal(client, room, msg) {
    var count = Object.keys(room.players).length;
    if (count >= room.maxPlayers) {
      sendJson(client, { type: 'error', message: '房间已满 (' + room.maxPlayers + '人)' });
      return;
    }
    leaveCurrentRoom(client);
    client.roomCode = room.code;
    var team = (msg.team === 'blue' || msg.team === 'red') ? msg.team : chooseBalancedTeam(room);
    var p = {
      id: client.id,
      name: String(msg.name || client.name || ('指挥官' + client.seq)).slice(0, 14),
      team: team,
      vehicleId: msg.vehicleId || 'tank_mbt',
      ready: true,
      kills: 0,
      deaths: 0
    };
    room.players[client.id] = p;
    var snap = serializeRoom(room);
    sendJson(client, { type: 'room_joined', selfId: client.id, room: snap });
    broadcastRoom(room, { type: 'room_updated', room: snap }, client.id);
    if (room.status === 'playing') {
      sendJson(client, { type: 'match_started', room: snap });
    }
  }

  function handleMessage(client, rawText) {
    var msg;
    try {
      msg = JSON.parse(rawText);
    } catch (_) {
      return;
    }
    if (!msg || !msg.type) return;

    if (msg.type === 'ping') {
      sendJson(client, { type: 'pong', t: msg.t || Date.now() });
      return;
    }

    if (msg.type === 'list_rooms') {
      sendJson(client, { type: 'room_list', rooms: getPublicRoomList() });
      return;
    }

    if (msg.type === 'create_room') {
      leaveCurrentRoom(client);
      var code = randomRoomCode();
      var room = {
        code: code,
        name: String(msg.roomName || ((msg.name || '指挥官') + '的战区')).slice(0, 20),
        mapId: msg.mapId || 'canyon',
        mode: msg.mode === 'ffa' ? 'ffa' : 'team',
        fillBots: msg.fillBots !== false,
        status: 'lobby',
        hostId: client.id,
        maxPlayers: 12,
        scores: { blue: 0, red: 0 },
        players: {}
      };
      rooms[code] = room;
      joinRoomInternal(client, room, msg);
      return;
    }

    if (msg.type === 'join_room') {
      var targetCode = String(msg.code || '').trim().toUpperCase();
      var targetRoom = rooms[targetCode];
      if (!targetRoom) {
        sendJson(client, { type: 'error', message: '未找到房间号 ' + targetCode });
        return;
      }
      joinRoomInternal(client, targetRoom, msg);
      return;
    }

    if (msg.type === 'quick_match') {
      var codes = Object.keys(rooms);
      var openRoom = null;
      for (var i = 0; i < codes.length; i++) {
        var r = rooms[codes[i]];
        if (Object.keys(r.players).length < r.maxPlayers) {
          openRoom = r;
          break;
        }
      }
      if (openRoom) {
        joinRoomInternal(client, openRoom, msg);
      } else {
        handleMessage(client, JSON.stringify({
          type: 'create_room',
          name: msg.name,
          vehicleId: msg.vehicleId,
          mapId: msg.mapId || 'canyon',
          mode: msg.mode || 'team',
          fillBots: msg.fillBots !== false
        }));
      }
      return;
    }

    if (msg.type === 'leave_room') {
      leaveCurrentRoom(client);
      sendJson(client, { type: 'left_room' });
      return;
    }

    var curRoom = client.roomCode ? rooms[client.roomCode] : null;
    if (!curRoom) return;
    var selfPlayer = curRoom.players[client.id];
    if (!selfPlayer) return;

    if (msg.type === 'update_player') {
      if (msg.name) selfPlayer.name = String(msg.name).slice(0, 14);
      if (msg.vehicleId) selfPlayer.vehicleId = String(msg.vehicleId);
      if (msg.team === 'blue' || msg.team === 'red') selfPlayer.team = msg.team;
      if (msg.mapId && client.id === curRoom.hostId) curRoom.mapId = String(msg.mapId);
      if (msg.mode && client.id === curRoom.hostId) curRoom.mode = msg.mode === 'ffa' ? 'ffa' : 'team';
      if (msg.fillBots !== undefined && client.id === curRoom.hostId) curRoom.fillBots = !!msg.fillBots;
      broadcastRoom(curRoom, { type: 'room_updated', room: serializeRoom(curRoom) });
      return;
    }

    if (msg.type === 'start_match') {
      if (client.id !== curRoom.hostId) {
        sendJson(client, { type: 'error', message: '只有房主可以开始战斗' });
        return;
      }
      curRoom.status = 'playing';
      curRoom.scores = { blue: 0, red: 0 };
      var resetIds = Object.keys(curRoom.players);
      for (var ri = 0; ri < resetIds.length; ri++) {
        curRoom.players[resetIds[ri]].kills = 0;
        curRoom.players[resetIds[ri]].deaths = 0;
      }
      broadcastRoom(curRoom, { type: 'match_started', room: serializeRoom(curRoom) });
      return;
    }

    if (msg.type === 'state') {
      msg.id = client.id;
      msg.name = selfPlayer.name;
      msg.team = selfPlayer.team;
      if (msg.vehicleId) selfPlayer.vehicleId = msg.vehicleId;
      broadcastRoom(curRoom, msg, client.id);
      return;
    }

    if (msg.type === 'bot_states') {
      if (client.id === curRoom.hostId) {
        broadcastRoom(curRoom, msg, client.id);
      }
      return;
    }

    if (msg.type === 'fire' || msg.type === 'countermeasure' || msg.type === 'explosion' || msg.type === 'hit') {
      msg.senderId = client.id;
      broadcastRoom(curRoom, msg, client.id);
      return;
    }

    if (msg.type === 'kill') {
      msg.senderId = client.id;
      if (msg.attackerId && curRoom.players[msg.attackerId]) {
        curRoom.players[msg.attackerId].kills += 1;
        var aTeam = curRoom.players[msg.attackerId].team;
        if (curRoom.mode === 'team') curRoom.scores[aTeam] = (curRoom.scores[aTeam] || 0) + 1;
      }
      if (msg.victimId && curRoom.players[msg.victimId]) {
        curRoom.players[msg.victimId].deaths += 1;
      }
      msg.scores = curRoom.scores;
      broadcastRoom(curRoom, msg, client.id);
      return;
    }
  }

  function handleWsConnection(socket) {
    var seq = nextClientSeq++;
    var id = 'p_' + seq + '_' + Math.random().toString(36).slice(2, 6);
    var client = {
      id: id,
      seq: seq,
      name: '指挥官' + seq,
      socket: socket,
      roomCode: null,
      buffer: Buffer.alloc(0),
      closed: false
    };
    clients[id] = client;

    sendJson(client, { type: 'welcome', id: id, rooms: getPublicRoomList() });

    socket.on('data', function (chunk) {
      if (client.closed) return;
      client.buffer = Buffer.concat([client.buffer, chunk]);

      while (client.buffer.length >= 2) {
        var b0 = client.buffer[0];
        var b1 = client.buffer[1];
        var opcode = b0 & 0x0f;
        var masked = (b1 & 0x80) !== 0;
        var payloadLen = b1 & 0x7f;
        var offset = 2;

        if (payloadLen === 126) {
          if (client.buffer.length < 4) break;
          payloadLen = client.buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (client.buffer.length < 10) break;
          payloadLen = client.buffer.readUInt32BE(6);
          offset = 10;
        }

        if (payloadLen > 262144) {
          socket.destroy();
          return;
        }

        var maskLen = masked ? 4 : 0;
        var frameLen = offset + maskLen + payloadLen;
        if (client.buffer.length < frameLen) break;

        var maskKey = masked ? client.buffer.slice(offset, offset + 4) : null;
        var payload = Buffer.alloc(payloadLen);
        var dataStart = offset + maskLen;
        for (var i = 0; i < payloadLen; i++) {
          payload[i] = masked ? (client.buffer[dataStart + i] ^ maskKey[i & 3]) : client.buffer[dataStart + i];
        }
        client.buffer = client.buffer.slice(frameLen);

        if (opcode === 0x8) {
          try { socket.write(encodeWsFrame(Buffer.alloc(0), 0x8)); } catch (_) {}
          socket.end();
          return;
        } else if (opcode === 0x9) {
          try { socket.write(encodeWsFrame(payload, 0xA)); } catch (_) {}
        } else if (opcode === 0x1) {
          handleMessage(client, payload.toString('utf8'));
        }
      }
    });

    function onDisconnect() {
      if (client.closed) return;
      client.closed = true;
      leaveCurrentRoom(client);
      delete clients[id];
    }

    socket.on('close', onDisconnect);
    socket.on('error', onDisconnect);
  }

  var server = http.createServer(function (req, res) {
    var cleanUrl = (req.url || '/').split('?')[0];

    if (cleanUrl === '/api/rooms') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({ ok: true, rooms: getPublicRoomList(), online: Object.keys(clients).length }));
      return;
    }

    if (cleanUrl === '/' || cleanUrl === '/index.html') {
      cleanUrl = '/web/index.html';
    }

    var safePath = path.normalize(cleanUrl).replace(/^(\.\.[/\\])+/, '');
    var fullPath = path.join(ROOT_DIR, safePath);
    if (fullPath.indexOf(ROOT_DIR) !== 0) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(fullPath, function (err, stat) {
      if (err || !stat.isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      var ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(fullPath).pipe(res);
    });
  });

  server.on('upgrade', function (req, socket) {
    var key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }
    var accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    var headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      'Sec-WebSocket-Accept: ' + accept,
      '', ''
    ].join('\r\n');
    socket.write(headers);
    socket.setNoDelay(true);
    handleWsConnection(socket);
  });

  function start(cb) {
    server.listen(port, function () {
      var addr = server.address();
      if (!silent) {
        console.log('======================================================');
        console.log(' 🚁《铁翼雷霆 3D》多人实时联机服务器已启动！');
        console.log(' 🌐 浏览器游戏入口: http://localhost:' + addr.port + '/web/index.html');
        console.log(' 🔌 WebSocket 地址: ws://localhost:' + addr.port + '/ws');
        console.log(' 📱 微信小程序对接: 部署 HTTPS 后填入 wss://你的域名/ws');
        console.log('======================================================');
      }
      if (cb) cb(addr.port);
    });
  }

  function close(cb) {
    var ids = Object.keys(clients);
    for (var i = 0; i < ids.length; i++) {
      try { clients[ids[i]].socket.destroy(); } catch (_) {}
    }
    server.close(cb || function () {});
  }

  return {
    server: server,
    start: start,
    close: close,
    getRooms: getPublicRoomList
  };
}

if (require.main === module) {
  createMultiplayerServer({ port: DEFAULT_PORT }).start();
}

module.exports = {
  createMultiplayerServer: createMultiplayerServer,
  encodeWsFrame: encodeWsFrame
};
