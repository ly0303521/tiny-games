(function (root) {
  'use strict';

  // Unified Multiplayer Network Client:
  // 1) WebSocket (Standard Browser WebSocket OR WeChat wx.connectSocket)
  // 2) BroadcastChannel (Zero-server local multi-tab LAN multiplayer in browser!)
  // 3) Offline mode fallback

  function createNetworkClient(options) {
    var opts = options || {};
    var onMessage = opts.onMessage || function () {};
    var onStatus = opts.onStatus || function () {};

    var mode = 'offline'; // 'offline' | 'ws' | 'local_tab'
    var status = 'disconnected'; // 'disconnected' | 'connecting' | 'connected'
    var ws = null;
    var wxTask = null;
    var bc = null;
    var selfId = 'local_' + Math.random().toString(36).slice(2, 8);
    var currentRoom = null;
    var pingMs = 0;
    var pingTimer = null;
    var localRoomHost = false;
    var localRoomCode = null;
    var localPlayers = {};
    var lastUrl = '';

    function setStatus(st, detail) {
      status = st;
      onStatus(st, mode, detail || '');
    }

    function sendRaw(obj) {
      if (mode === 'ws') {
        var str = JSON.stringify(obj);
        if (wxTask && status === 'connected') {
          try { wxTask.send({ data: str }); } catch (_) {}
        } else if (ws && ws.readyState === 1) {
          try { ws.send(str); } catch (_) {}
        }
      } else if (mode === 'local_tab' && bc) {
        obj._from = selfId;
        obj._room = localRoomCode;
        try { bc.postMessage(obj); } catch (_) {}
      }
    }

    function disconnect() {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      if (ws) {
        try { ws.onclose = null; ws.onerror = null; ws.close(); } catch (_) {}
        ws = null;
      }
      if (wxTask) {
        try { wxTask.close({}); } catch (_) {}
        wxTask = null;
      }
      if (bc) {
        try { bc.close(); } catch (_) {}
        bc = null;
      }
      currentRoom = null;
      localRoomCode = null;
      localPlayers = {};
      mode = 'offline';
      setStatus('disconnected');
    }

    function connectWebSocket(url) {
      disconnect();
      mode = 'ws';
      lastUrl = url;
      setStatus('connecting', url);

      function handleIncoming(text) {
        var msg;
        try { msg = JSON.parse(text); } catch (_) { return; }
        if (!msg || !msg.type) return;
        if (msg.type === 'welcome') {
          selfId = msg.id || selfId;
        } else if (msg.type === 'pong') {
          pingMs = Math.max(1, Date.now() - (msg.t || Date.now()));
          return;
        } else if (msg.type === 'room_joined' || msg.type === 'room_updated' || msg.type === 'match_started' || msg.type === 'player_left') {
          if (msg.room) currentRoom = msg.room;
          if (msg.selfId) selfId = msg.selfId;
        }
        onMessage(msg);
      }

      function startPing() {
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(function () {
          if (status === 'connected') sendRaw({ type: 'ping', t: Date.now() });
        }, 4000);
      }

      // WeChat Mini Program / Mini Game wx.connectSocket
      if (typeof wx !== 'undefined' && typeof wx.connectSocket === 'function') {
        try {
          wxTask = wx.connectSocket({ url: url });
          wxTask.onOpen(function () {
            setStatus('connected', url);
            startPing();
          });
          wxTask.onMessage(function (res) {
            if (res && typeof res.data === 'string') handleIncoming(res.data);
          });
          wxTask.onClose(function () {
            setStatus('disconnected', '连接已断开');
          });
          wxTask.onError(function () {
            setStatus('disconnected', '无法连接服务器');
          });
        } catch (err) {
          setStatus('disconnected', '连接失败');
        }
        return;
      }

      // Standard Browser WebSocket
      if (typeof WebSocket !== 'undefined') {
        try {
          ws = new WebSocket(url);
          ws.onopen = function () {
            setStatus('connected', url);
            startPing();
          };
          ws.onmessage = function (ev) {
            if (ev && typeof ev.data === 'string') handleIncoming(ev.data);
          };
          ws.onclose = function () {
            if (mode === 'ws') setStatus('disconnected', '联机服务器未连接');
          };
          ws.onerror = function () {
            if (mode === 'ws') setStatus('disconnected', '联机服务器不可达');
          };
        } catch (err2) {
          setStatus('disconnected', 'WebSocket 初始化失败');
        }
      } else {
        setStatus('disconnected', '当前环境不支持 WebSocket');
      }
    }

    // Zero-Server Browser Multi-Tab Multiplayer via BroadcastChannel!
    function connectLocalTab(roomCode, playerSpec) {
      disconnect();
      if (typeof BroadcastChannel === 'undefined') {
        setStatus('disconnected', '浏览器不支持多窗口联机');
        return false;
      }
      mode = 'local_tab';
      localRoomCode = String(roomCode || 'TAB1').toUpperCase();
      bc = new BroadcastChannel('iron-skies-3d-' + localRoomCode);
      localPlayers = {};
      localPlayers[selfId] = {
        id: selfId,
        name: (playerSpec && playerSpec.name) || '窗口玩家',
        team: (playerSpec && playerSpec.team) || 'blue',
        vehicleId: (playerSpec && playerSpec.vehicleId) || 'tank_mbt',
        ready: true,
        isHost: true,
        kills: 0,
        deaths: 0
      };
      localRoomHost = true;

      function emitLocalRoom(evType) {
        var ids = Object.keys(localPlayers).sort();
        var hostId = ids[0] || selfId;
        localRoomHost = (hostId === selfId);
        var list = [];
        for (var i = 0; i < ids.length; i++) {
          var p = localPlayers[ids[i]];
          p.isHost = (p.id === hostId);
          list.push(p);
        }
        currentRoom = {
          code: localRoomCode,
          name: '本地双窗联机 #' + localRoomCode,
          mapId: (playerSpec && playerSpec.mapId) || 'canyon',
          mode: (playerSpec && playerSpec.mode) || 'team',
          fillBots: true,
          status: 'lobby',
          hostId: hostId,
          maxPlayers: 8,
          scores: { blue: 0, red: 0 },
          players: list
        };
        onMessage({ type: evType, selfId: selfId, room: currentRoom });
      }

      bc.onmessage = function (ev) {
        var msg = ev.data;
        if (!msg || msg._from === selfId) return;
        if (msg.type === 'tab_hello') {
          var theirTeam = msg.player.team;
          if (localPlayers[selfId] && theirTeam === localPlayers[selfId].team && Object.keys(localPlayers).length === 1) {
            msg.player.team = theirTeam === 'blue' ? 'red' : 'blue';
          }
          localPlayers[msg.player.id] = msg.player;
          sendRaw({ type: 'tab_welcome', player: localPlayers[selfId], status: currentRoom ? currentRoom.status : 'lobby' });
          emitLocalRoom('room_updated');
        } else if (msg.type === 'tab_welcome') {
          localPlayers[msg.player.id] = msg.player;
          emitLocalRoom('room_updated');
          if (msg.status === 'playing') {
            currentRoom.status = 'playing';
            onMessage({ type: 'match_started', room: currentRoom });
          }
        } else if (msg.type === 'update_player') {
          if (localPlayers[msg._from]) {
            if (msg.name) localPlayers[msg._from].name = msg.name;
            if (msg.vehicleId) localPlayers[msg._from].vehicleId = msg.vehicleId;
            if (msg.team) localPlayers[msg._from].team = msg.team;
            emitLocalRoom('room_updated');
          }
        } else if (msg.type === 'start_match') {
          if (currentRoom) currentRoom.status = 'playing';
          onMessage({ type: 'match_started', room: currentRoom });
        } else if (msg.type === 'tab_bye') {
          delete localPlayers[msg._from];
          emitLocalRoom('player_left');
        } else {
          onMessage(msg);
        }
      };

      setStatus('connected', '同机多窗 #' + localRoomCode);
      emitLocalRoom('room_joined');
      sendRaw({ type: 'tab_hello', player: localPlayers[selfId] });
      return true;
    }

    function createRoom(spec) {
      sendRaw({
        type: 'create_room',
        name: spec.name,
        vehicleId: spec.vehicleId,
        team: spec.team,
        mapId: spec.mapId,
        mode: spec.mode,
        fillBots: spec.fillBots !== false
      });
    }

    function joinRoom(code, spec) {
      sendRaw({
        type: 'join_room',
        code: String(code || '').trim().toUpperCase(),
        name: spec.name,
        vehicleId: spec.vehicleId,
        team: spec.team
      });
    }

    function quickMatch(spec) {
      sendRaw({
        type: 'quick_match',
        name: spec.name,
        vehicleId: spec.vehicleId,
        mapId: spec.mapId,
        mode: spec.mode,
        fillBots: spec.fillBots !== false
      });
    }

    function listRooms() {
      sendRaw({ type: 'list_rooms' });
    }

    function updatePlayer(patch) {
      if (mode === 'local_tab' && localPlayers[selfId]) {
        if (patch.name) localPlayers[selfId].name = patch.name;
        if (patch.vehicleId) localPlayers[selfId].vehicleId = patch.vehicleId;
        if (patch.team) localPlayers[selfId].team = patch.team;
      }
      sendRaw({
        type: 'update_player',
        name: patch.name,
        vehicleId: patch.vehicleId,
        team: patch.team,
        mapId: patch.mapId,
        mode: patch.mode,
        fillBots: patch.fillBots
      });
    }

    function leaveRoom() {
      if (mode === 'local_tab') {
        sendRaw({ type: 'tab_bye' });
        disconnect();
        return;
      }
      sendRaw({ type: 'leave_room' });
    }

    function startMatch() {
      if (mode === 'local_tab' && currentRoom) {
        currentRoom.status = 'playing';
        sendRaw({ type: 'start_match' });
        onMessage({ type: 'match_started', room: currentRoom });
        return;
      }
      sendRaw({ type: 'start_match' });
    }

    function sendState(u) {
      if (status !== 'connected') return;
      sendRaw({
        type: 'state',
        id: selfId,
        vehicleId: u.vehicleId,
        team: u.team,
        name: u.name,
        x: Math.round(u.x * 100) / 100,
        y: Math.round(u.y * 100) / 100,
        z: Math.round(u.z * 100) / 100,
        vx: Math.round((u.vx || 0) * 10) / 10,
        vy: Math.round((u.vy || 0) * 10) / 10,
        vz: Math.round((u.vz || 0) * 10) / 10,
        yaw: Math.round(u.yaw * 1000) / 1000,
        pitch: Math.round(u.pitch * 1000) / 1000,
        roll: Math.round(u.roll * 1000) / 1000,
        turretRelYaw: Math.round((u.turretRelYaw || 0) * 1000) / 1000,
        barrelPitch: Math.round((u.barrelPitch || 0) * 1000) / 1000,
        hp: Math.round(u.hp),
        alive: u.alive,
        kills: u.kills,
        deaths: u.deaths
      });
    }

    function sendEvent(evt) {
      if (status !== 'connected') return;
      sendRaw(evt);
    }

    return {
      connectWebSocket: connectWebSocket,
      connectLocalTab: connectLocalTab,
      disconnect: disconnect,
      createRoom: createRoom,
      joinRoom: joinRoom,
      quickMatch: quickMatch,
      listRooms: listRooms,
      updatePlayer: updatePlayer,
      leaveRoom: leaveRoom,
      startMatch: startMatch,
      sendState: sendState,
      sendEvent: sendEvent,
      getMode: function () { return mode; },
      getStatus: function () { return status; },
      getSelfId: function () { return selfId; },
      getRoom: function () { return currentRoom; },
      getPing: function () { return pingMs; },
      getLastUrl: function () { return lastUrl; },
      isHost: function () {
        if (!currentRoom) return true;
        return currentRoom.hostId === selfId || localRoomHost;
      }
    };
  }

  var exported = {
    createNetworkClient: createNetworkClient
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Network = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
