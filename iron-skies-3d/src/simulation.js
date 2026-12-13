(function (root) {
  'use strict';

  var Math3D = (typeof module !== 'undefined' && module.exports)
    ? require('./math3d.js')
    : root.IronSkies.Math3D;
  var Config = (typeof module !== 'undefined' && module.exports)
    ? require('./config.js')
    : root.IronSkies.Config;

  function createSimulation(options) {
    var opts = options || {};
    var terrain = opts.terrain;
    var mode = opts.mode || 'team'; // 'team' or 'ffa'
    var onEvent = opts.onEvent || function () {};
    var isHost = opts.isHost !== undefined ? opts.isHost : true;
    var isOnline = !!opts.isOnline;

    var units = [];
    var unitMap = {};
    var projectiles = [];
    var particles = [];
    var flares = [];
    var dynamicLights = [];
    var crates = [];
    var killFeed = [];

    var scores = { blue: 0, red: 0 };
    var matchTime = Config.MATCH_CONFIG.durationSeconds;
    var elapsed = 0;
    var matchEnded = false;
    var winner = null;
    var nextProjId = 1;
    var crateTimer = 12;
    var spawnCounter = 0;
    var screenShake = 0;
    var hitMarkerTimer = 0;
    var hitMarkerKill = false;
    var damageFlashTimer = 0;
    var damageDirAngle = 0;

    function addLight(x, y, z, r, g, b, radius, life) {
      if (dynamicLights.length >= 12) dynamicLights.shift();
      dynamicLights.push({
        x: x, y: y, z: z,
        r: r, g: g, b: b,
        radius: radius,
        life: life,
        maxLife: life
      });
    }

    function addParticle(p) {
      if (particles.length > 750) particles.shift();
      particles.push(p);
    }

    function spawnExplosion(x, y, z, scale, silent) {
      var s = scale || 1.0;
      addLight(x, y + 1.5, z, 1.8, 0.95, 0.35, 34 * s, 0.45);

      // Expanding bright shockwave ring
      addParticle({
        x: x, y: Math.max(y, terrain.getHeight(x, z) + 0.4), z: z,
        vx: 0, vy: 0.5, vz: 0,
        size0: 2.0 * s, size1: 19.0 * s,
        r: 1.0, g: 0.78, b: 0.42, alpha: 0.85,
        life: 0.38, maxLife: 0.38,
        sprite: 2, additive: true, groundRing: true
      });

      // Blazing fireball core
      var fireCount = Math.min(18, Math.round(9 * s));
      for (var i = 0; i < fireCount; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = (2 + Math.random() * 11) * s;
        addParticle({
          x: x + (Math.random() - 0.5) * 1.6 * s,
          y: y + Math.random() * 1.4 * s,
          z: z + (Math.random() - 0.5) * 1.6 * s,
          vx: Math.cos(ang) * spd,
          vy: (3.5 + Math.random() * 10) * s,
          vz: Math.sin(ang) * spd,
          drag: 2.2,
          gravity: 3.5,
          size0: (2.2 + Math.random() * 2.2) * s,
          size1: (6.5 + Math.random() * 4.5) * s,
          r: 1.0, g: 0.52 + Math.random() * 0.36, b: 0.14,
          alpha: 0.96,
          life: 0.35 + Math.random() * 0.42,
          maxLife: 0.77,
          sprite: 1, additive: true
        });
      }

      // Billowing dark military smoke plume rising skyward
      var smokeCount = Math.min(20, Math.round(10 * s));
      for (var k = 0; k < smokeCount; k++) {
        var ang2 = Math.random() * Math.PI * 2;
        var spd2 = (1.5 + Math.random() * 7.5) * s;
        var shade = 0.14 + Math.random() * 0.16;
        addParticle({
          x: x + (Math.random() - 0.5) * 2.2 * s,
          y: y + 0.6 + Math.random() * 1.8 * s,
          z: z + (Math.random() - 0.5) * 2.2 * s,
          vx: Math.cos(ang2) * spd2,
          vy: (4.5 + Math.random() * 7.5) * s,
          vz: Math.sin(ang2) * spd2,
          drag: 1.5,
          gravity: -1.6,
          size0: (3.0 + Math.random() * 2.5) * s,
          size1: (12.0 + Math.random() * 7.0) * s,
          r: shade, g: shade * 0.96, b: shade * 0.92,
          alpha: 0.72,
          life: 1.4 + Math.random() * 1.5,
          maxLife: 2.9,
          sprite: 0, additive: false
        });
      }

      // Sparks / flying debris
      var sparkCount = Math.min(14, Math.round(7 * s));
      for (var m = 0; m < sparkCount; m++) {
        var ang3 = Math.random() * Math.PI * 2;
        var spd3 = (10 + Math.random() * 22) * s;
        addParticle({
          x: x, y: y + 0.8, z: z,
          vx: Math.cos(ang3) * spd3,
          vy: (8 + Math.random() * 18) * s,
          vz: Math.sin(ang3) * spd3,
          drag: 0.7,
          gravity: 22,
          size0: 1.1 * s, size1: 0.25 * s,
          r: 1.0, g: 0.86, b: 0.45,
          alpha: 1.0,
          life: 0.45 + Math.random() * 0.55,
          maxLife: 1.0,
          sprite: 3, additive: true
        });
      }

      if (!silent) {
        onEvent({ type: 'explosion', x: x, y: y, z: z, scale: s });
      }
    }

    function spawnMuzzleFlash(x, y, z, dir, scale) {
      var s = scale || 1.0;
      addLight(x, y, z, 1.5, 0.95, 0.42, 18 * s, 0.10);
      addParticle({
        x: x, y: y, z: z,
        vx: dir.x * 8, vy: dir.y * 8, vz: dir.z * 8,
        size0: 2.2 * s, size1: 4.5 * s,
        r: 1.0, g: 0.86, b: 0.48, alpha: 0.95,
        life: 0.11, maxLife: 0.11,
        sprite: 1, additive: true
      });
      if (s >= 0.8) {
        for (var i = 0; i < 4; i++) {
          addParticle({
            x: x, y: y, z: z,
            vx: dir.x * (6 + Math.random() * 8) + (Math.random() - 0.5) * 5,
            vy: dir.y * 4 + 1.5 + Math.random() * 2,
            vz: dir.z * (6 + Math.random() * 8) + (Math.random() - 0.5) * 5,
            drag: 2.6, gravity: -0.6,
            size0: 1.6 * s, size1: 5.5 * s,
            r: 0.62, g: 0.60, b: 0.56, alpha: 0.45,
            life: 0.65, maxLife: 0.65,
            sprite: 0, additive: false
          });
        }
      }
    }

    function pickSpawnPoint(team, category) {
      var pool = mode === 'ffa'
        ? terrain.spawnPoints.ffa
        : (terrain.spawnPoints[team] || terrain.spawnPoints.blue);
      var idx = (spawnCounter++) % pool.length;
      var sp = pool[idx];
      var jitterX = (Math.random() - 0.5) * 14;
      var jitterZ = (Math.random() - 0.5) * 14;
      var sx = sp.x + jitterX;
      var sz = sp.z + jitterZ;
      var gh = terrain.getHeight(sx, sz);
      var sy = category === 'heli' ? gh + 18 : gh;
      return { x: sx, y: sy, z: sz, yaw: sp.yaw };
    }

    function createUnit(spec) {
      var vCfg = Config.VEHICLES[spec.vehicleId] || Config.VEHICLES.tank_mbt;
      var team = spec.team || 'blue';
      var sp = spec.pos || pickSpawnPoint(team, vCfg.category);

      var u = {
        id: spec.id,
        name: spec.name || '战士',
        team: team,
        vehicleId: vCfg.id,
        category: vCfg.category,
        cfg: vCfg,
        isLocal: !!spec.isLocal,
        isBot: !!spec.isBot,
        isRemote: !!spec.isRemote,

        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        speed: 0,
        yaw: sp.yaw || 0,
        pitch: 0,
        roll: 0,
        turretYaw: sp.yaw || 0,
        turretRelYaw: 0,
        barrelPitch: 0,
        aimYaw: sp.yaw || 0,
        aimPitch: vCfg.category === 'heli' ? -0.14 : 0.04,
        rotorAngle: Math.random() * Math.PI * 2,
        recoil: 0,

        hp: vCfg.maxHp,
        maxHp: vCfg.maxHp,
        alive: true,
        hidden: false,
        respawnTimer: 0,
        wreckTimer: 0,
        hitFlash: 0,

        primaryCd: 0,
        secondaryCd: 0,
        secondaryHeat: 0,
        overheated: false,
        cmCd: 0,
        cmActiveTimer: 0,

        lockTargetId: null,
        lockProgress: 0,
        incomingWarning: false,

        kills: 0,
        deaths: 0,
        score: 0,
        dustTimer: 0,
        smokeTimer: 0,

        // Remote interpolation targets
        netX: sp.x, netY: sp.y, netZ: sp.z,
        netVx: 0, netVy: 0, netVz: 0,
        netYaw: sp.yaw || 0, netPitch: 0, netRoll: 0,
        netTurretRelYaw: 0, netBarrelPitch: 0,

        // Bot AI state
        ai: {
          waypointX: 0,
          waypointZ: 0,
          repathTimer: 0,
          targetId: null,
          orbitDir: Math.random() < 0.5 ? 1 : -1,
          prefAlt: 24 + Math.random() * 24,
          fireBurstTimer: 0
        }
      };

      units.push(u);
      unitMap[u.id] = u;
      return u;
    }

    function removeUnit(id) {
      var u = unitMap[id];
      if (!u) return;
      delete unitMap[id];
      for (var i = 0; i < units.length; i++) {
        if (units[i].id === id) {
          units.splice(i, 1);
          break;
        }
      }
    }

    function respawnUnit(u, newVehicleId) {
      if (newVehicleId && Config.VEHICLES[newVehicleId]) {
        u.vehicleId = newVehicleId;
        u.cfg = Config.VEHICLES[newVehicleId];
        u.category = u.cfg.category;
        u.maxHp = u.cfg.maxHp;
      }
      var sp = pickSpawnPoint(u.team, u.category);
      u.x = sp.x; u.y = sp.y; u.z = sp.z;
      u.vx = 0; u.vy = 0; u.vz = 0; u.speed = 0;
      u.yaw = sp.yaw;
      u.pitch = 0; u.roll = 0;
      u.turretYaw = sp.yaw;
      u.turretRelYaw = 0;
      u.barrelPitch = u.category === 'heli' ? -0.14 : 0.04;
      u.aimYaw = sp.yaw;
      u.aimPitch = u.category === 'heli' ? -0.14 : 0.04;
      u.hp = u.maxHp;
      u.alive = true;
      u.hidden = false;
      u.respawnTimer = 0;
      u.wreckTimer = 0;
      u.primaryCd = 0.5;
      u.secondaryCd = 0;
      u.secondaryHeat = 0;
      u.overheated = false;
      u.cmCd = 0;
      u.cmActiveTimer = 0;
      u.lockTargetId = null;
      u.lockProgress = 0;
      u.netX = u.x; u.netY = u.y; u.netZ = u.z;
    }

    function isHostile(a, b) {
      if (!a || !b || a.id === b.id) return false;
      if (mode === 'ffa') return true;
      return a.team !== b.team;
    }

    function getMuzzlePose(u, isSecondary) {
      var fwd, origin;
      if (u.category === 'tank') {
        var yaw = u.turretYaw;
        var pitch = u.barrelPitch;
        fwd = Math3D.forwardFromYawPitch(yaw, pitch);
        var dist = isSecondary ? u.cfg.secondary.muzzleOffset : u.cfg.primary.muzzleOffset;
        origin = {
          x: u.x + fwd.x * dist,
          y: u.y + 2.2 + fwd.y * dist,
          z: u.z + fwd.z * dist
        };
      } else {
        var yawH = Math3D.wrapAngle(u.yaw + (isSecondary ? Math3D.clamp(u.turretRelYaw, -0.6, 0.6) : 0));
        var pitchH = isSecondary ? Math3D.clamp(u.barrelPitch, -0.75, 0.25) : Math3D.clamp(u.aimPitch, -0.65, 0.35);
        fwd = Math3D.forwardFromYawPitch(yawH, pitchH);
        var distH = isSecondary ? u.cfg.secondary.muzzleOffset : u.cfg.primary.muzzleOffset;
        origin = {
          x: u.x + fwd.x * distH,
          y: u.y - 0.5 + fwd.y * distH,
          z: u.z + fwd.z * distH
        };
      }
      return { origin: origin, dir: fwd };
    }

    function fireWeapon(u, slot, remoteSpec) {
      if (!u || !u.alive) return null;
      var wCfg = slot === 'secondary' ? u.cfg.secondary : u.cfg.primary;
      if (!wCfg) return null;

      if (!remoteSpec) {
        if (slot === 'primary') {
          if (u.primaryCd > 0) return null;
          u.primaryCd = wCfg.cooldown;
        } else {
          if (u.secondaryCd > 0 || u.overheated) return null;
          u.secondaryCd = wCfg.cooldown;
          if (wCfg.heatPerShot) {
            u.secondaryHeat = Math.min(1.0, u.secondaryHeat + wCfg.heatPerShot);
            if (u.secondaryHeat >= 0.99) u.overheated = true;
          }
        }
      }

      var pose = remoteSpec
        ? { origin: remoteSpec.origin, dir: remoteSpec.dir }
        : getMuzzlePose(u, slot === 'secondary');

      var burst = wCfg.burstSize || 1;
      var spawned = null;

      for (var b = 0; b < burst; b++) {
        var sp = wCfg.spread || 0;
        var dx = pose.dir.x + (sp ? (Math.random() - 0.5) * sp * 2 : 0);
        var dy = pose.dir.y + (sp ? (Math.random() - 0.5) * sp * 2 : 0);
        var dz = pose.dir.z + (sp ? (Math.random() - 0.5) * sp * 2 : 0);
        var dNorm = Math3D.v3Norm({ x: dx, y: dy, z: dz });

        var sideOff = 0;
        if (burst > 1 || wCfg.type === 'flak') {
          var right = Math3D.rightFromYaw(u.category === 'tank' ? u.turretYaw : u.yaw);
          sideOff = (b % 2 === 0 ? -1 : 1) * (u.category === 'heli' ? 2.1 : 1.4);
          pose.origin = {
            x: pose.origin.x + right.x * sideOff,
            y: pose.origin.y,
            z: pose.origin.z + right.z * sideOff
          };
        }

        var lockedId = remoteSpec
          ? (remoteSpec.targetId || null)
          : (wCfg.type === 'missile' && u.lockProgress >= 0.95 ? u.lockTargetId : null);

        var prj = {
          id: 'p_' + (nextProjId++),
          ownerId: u.id,
          team: u.team,
          slot: slot,
          type: wCfg.type,
          damage: wCfg.damage,
          splashRadius: wCfg.splashRadius || 0,
          proximityRadius: wCfg.proximityRadius || 0,
          x: pose.origin.x,
          y: pose.origin.y,
          z: pose.origin.z,
          vx: dNorm.x * wCfg.speed,
          vy: dNorm.y * wCfg.speed,
          vz: dNorm.z * wCfg.speed,
          speed: wCfg.speed,
          gravity: wCfg.gravity || 0,
          turnRate: wCfg.turnRate || 0,
          targetId: lockedId,
          life: (wCfg.range || 300) / Math.max(40, wCfg.speed),
          smokeTimer: 0
        };
        projectiles.push(prj);
        spawned = prj;
      }

      // Recoil & Muzzle Flash
      if (wCfg.recoil) {
        u.recoil = Math.min(1.0, u.recoil + wCfg.recoil);
        if (u.isLocal) screenShake = Math.min(1.0, screenShake + wCfg.recoil * 0.42);
      }
      var flashScale = wCfg.type === 'shell' ? 1.35 : wCfg.type === 'missile' || wCfg.type === 'rocket' ? 1.1 : 0.55;
      spawnMuzzleFlash(pose.origin.x, pose.origin.y, pose.origin.z, pose.dir, flashScale);

      if (!remoteSpec) {
        onEvent({
          type: 'fire',
          ownerId: u.id,
          slot: slot,
          weaponType: wCfg.type,
          origin: pose.origin,
          dir: pose.dir,
          targetId: spawned ? spawned.targetId : null
        });
      }
      return spawned;
    }

    function deployCountermeasure(u, isRemoteEvt) {
      if (!u || !u.alive) return false;
      var cm = u.cfg.countermeasure;
      if (!isRemoteEvt) {
        if (u.cmCd > 0) return false;
        u.cmCd = cm.cooldown;
      }
      u.cmActiveTimer = cm.duration;

      if (cm.id === 'ir_flares') {
        var count = cm.flareCount || 6;
        var right = Math3D.rightFromYaw(u.yaw);
        for (var i = 0; i < count; i++) {
          var side = (i % 2 === 0 ? -1 : 1) * (5 + Math.random() * 8);
          flares.push({
            ownerId: u.id,
            x: u.x + (Math.random() - 0.5) * 1.5,
            y: u.y - 0.6,
            z: u.z + (Math.random() - 0.5) * 1.5,
            vx: u.vx * 0.4 + right.x * side + (Math.random() - 0.5) * 4,
            vy: -3 - Math.random() * 5,
            vz: u.vz * 0.4 + right.z * side + (Math.random() - 0.5) * 4,
            life: 2.8 + Math.random() * 0.7,
            smokeTimer: 0
          });
        }
        // Decoy any enemy missile currently locked onto this helicopter!
        for (var m = 0; m < projectiles.length; m++) {
          var prj = projectiles[m];
          if (prj.type === 'missile' && prj.targetId === u.id) {
            prj.targetId = null;
            prj.decoyed = true;
            prj.vy -= 18;
          }
        }
      } else {
        // Tank Reactive Armor Smoke Screen
        for (var s = 0; s < 16; s++) {
          var ang = (s / 16) * Math.PI * 2 + Math.random() * 0.3;
          var spd = 5 + Math.random() * 7;
          addParticle({
            x: u.x + Math.cos(ang) * 2.5,
            y: u.y + 2.2,
            z: u.z + Math.sin(ang) * 2.5,
            vx: Math.cos(ang) * spd,
            vy: 3.5 + Math.random() * 2.5,
            vz: Math.sin(ang) * spd,
            drag: 1.8, gravity: -0.5,
            size0: 3.2, size1: 12.5,
            r: 0.76, g: 0.78, b: 0.80,
            alpha: 0.78,
            life: 3.8 + Math.random() * 1.2,
            maxLife: 5.0,
            sprite: 0, additive: false
          });
        }
        for (var m2 = 0; m2 < projectiles.length; m2++) {
          if (projectiles[m2].type === 'missile' && projectiles[m2].targetId === u.id) {
            projectiles[m2].targetId = null;
          }
        }
      }

      if (!isRemoteEvt) {
        onEvent({ type: 'countermeasure', ownerId: u.id, cmId: cm.id, x: u.x, y: u.y, z: u.z });
      }
      return true;
    }

    function applyDamage(target, amount, attackerId, weaponType, hitPos) {
      if (!target || !target.alive) return;
      var dmg = amount;
      // Tank active armor smoke reduces incoming damage
      if (target.cmActiveTimer > 0 && target.cfg.countermeasure.damageReduction) {
        dmg *= (1 - target.cfg.countermeasure.damageReduction);
      }
      dmg = Math.max(4, Math.round(dmg));
      target.hp -= dmg;
      target.hitFlash = 0.22;

      var attacker = attackerId ? unitMap[attackerId] : null;
      if (attacker && attacker.isLocal && target.id !== attacker.id) {
        hitMarkerTimer = 0.22;
        hitMarkerKill = target.hp <= 0;
        onEvent({ type: 'hit_confirm', kill: target.hp <= 0, damage: dmg });
      }

      if (target.isLocal) {
        damageFlashTimer = 0.42;
        screenShake = Math.min(1.0, screenShake + Math.min(0.65, dmg / 240));
        if (hitPos) {
          damageDirAngle = Math.atan2(hitPos.x - target.x, hitPos.z - target.z);
        }
      }

      if (target.hp <= 0) {
        target.hp = 0;
        target.alive = false;
        target.deaths += 1;
        target.respawnTimer = Config.MATCH_CONFIG.respawnSeconds;
        target.wreckTimer = 2.6;
        spawnExplosion(target.x, target.y + 1.4, target.z, 1.55);

        if (attacker && attacker.id !== target.id) {
          attacker.kills += 1;
          attacker.score += 100;
          if (mode === 'team') {
            scores[attacker.team] = (scores[attacker.team] || 0) + 1;
          }
        }

        var killEntry = {
          killerName: attacker ? attacker.name : '战场爆炸',
          killerTeam: attacker ? attacker.team : 'neutral',
          killerCategory: attacker ? attacker.category : 'boom',
          victimName: target.name,
          victimTeam: target.team,
          victimCategory: target.category,
          weapon: weaponType || 'cannon',
          time: 6.0
        };
        killFeed.unshift(killEntry);
        if (killFeed.length > 5) killFeed.pop();

        onEvent({
          type: 'kill',
          attackerId: attackerId || null,
          victimId: target.id,
          weaponType: weaponType || 'cannon',
          killEntry: killEntry
        });

        checkWinCondition();
      }
    }

    function applySplashDamage(cx, cy, cz, radius, maxDamage, ownerId, weaponType, directTargetId) {
      if (radius <= 0.1) return;
      var owner = ownerId ? unitMap[ownerId] : null;

      // Damage vehicles in splash radius
      for (var i = 0; i < units.length; i++) {
        var u = units[i];
        if (!u.alive) continue;
        if (u.id === directTargetId) continue;
        if (owner && !isHostile(owner, u) && u.id !== owner.id) continue;
        var d = Math3D.v3Dist({ x: cx, y: cy, z: cz }, { x: u.x, y: u.y + 1.2, z: u.z });
        if (d < radius + u.cfg.radius) {
          var falloff = Math3D.clamp(1 - d / (radius + u.cfg.radius), 0.18, 1.0);
          var dmg = maxDamage * falloff * (u.id === ownerId ? 0.35 : 0.85);
          // Only authoritative host/offline deals damage to remote bots; in online mode local shooter reports hits
          if (!isOnline || isHost || (owner && owner.isLocal) || u.isLocal) {
            applyDamage(u, dmg, ownerId, weaponType, { x: cx, y: cy, z: cz });
          }
        }
      }

      // Trigger explosive red fuel tanks in blast radius!
      for (var f = 0; f < terrain.fuelTanks.length; f++) {
        var ft = terrain.fuelTanks[f];
        if (!ft.alive) continue;
        var fd = Math3D.v3Dist({ x: cx, y: cy, z: cz }, { x: ft.x, y: ft.y + 3.0, z: ft.z });
        if (fd < radius + ft.radius) {
          damageFuelTank(ft, maxDamage * 0.9, ownerId);
        }
      }
    }

    function damageFuelTank(ft, dmg, attackerId) {
      if (!ft.alive) return;
      ft.hp -= dmg;
      if (ft.hp <= 0) {
        ft.alive = false;
        ft.respawnTimer = 35.0;
        spawnExplosion(ft.x, ft.y + 2.8, ft.z, 2.2);
        applySplashDamage(ft.x, ft.y + 2.5, ft.z, 22.0, 230, attackerId, 'fuel_blast', null);
      }
    }

    function checkWinCondition() {
      if (matchEnded) return;
      if (mode === 'team') {
        if (scores.blue >= Config.MATCH_CONFIG.scoreLimitTeam) {
          matchEnded = true; winner = 'blue';
        } else if (scores.red >= Config.MATCH_CONFIG.scoreLimitTeam) {
          matchEnded = true; winner = 'red';
        }
      } else {
        for (var i = 0; i < units.length; i++) {
          if (units[i].kills >= Config.MATCH_CONFIG.scoreLimitFFA) {
            matchEnded = true; winner = units[i].id;
            break;
          }
        }
      }
    }

    // Update Missile Lock-On Scanner for a unit
    function updateLockOn(u, dt) {
      var lockWeapon = (u.cfg.primary && u.cfg.primary.type === 'missile')
        ? u.cfg.primary
        : (u.cfg.secondary && u.cfg.secondary.type === 'missile') ? u.cfg.secondary : null;

      if (!lockWeapon || !u.alive) {
        u.lockTargetId = null;
        u.lockProgress = 0;
        return;
      }

      var aimDir = Math3D.forwardFromYawPitch(u.aimYaw, u.aimPitch);
      var bestId = null;
      var bestScore = 999;

      for (var i = 0; i < units.length; i++) {
        var other = units[i];
        if (!other.alive || !isHostile(u, other)) continue;
        // Smoke screen or active flares block radar/IR lock!
        if (other.cmActiveTimer > 0) continue;

        var dx = other.x - u.x;
        var dy = (other.y + 1.2) - (u.y + 1.5);
        var dz = other.z - u.z;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > lockWeapon.lockRange || dist < 12) continue;

        var dot = (dx * aimDir.x + dy * aimDir.y + dz * aimDir.z) / dist;
        if (dot < 0.945) continue; // ~19 deg acquisition cone
        var score = (1 - dot) * 400 + dist * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestId = other.id;
        }
      }

      if (bestId && bestId === u.lockTargetId) {
        u.lockProgress = Math.min(1.0, u.lockProgress + dt / lockWeapon.lockTime);
      } else if (bestId) {
        u.lockTargetId = bestId;
        u.lockProgress = 0.12;
      } else {
        u.lockTargetId = null;
        u.lockProgress = Math.max(0, u.lockProgress - dt * 1.8);
      }
    }

    // Update Tank Movement, Suspension Pitch/Roll & Independent Turret
    function updateTankPhysics(u, ctrl, dt) {
      var cfg = u.cfg;
      var throttle = Math3D.clamp(ctrl.moveY || 0, -1, 1);
      var steer = Math3D.clamp(ctrl.moveX || 0, -1, 1);

      // Neutral pivot steering (A turns left = +yaw in our RH coords, D turns right = -yaw)
      u.yaw = Math3D.wrapAngle(u.yaw - steer * cfg.turnRate * dt);

      var targetSpeed = throttle >= 0 ? throttle * cfg.maxSpeed : throttle * cfg.reverseSpeed;
      var rate = Math.abs(targetSpeed) > Math.abs(u.speed) ? cfg.accel : cfg.accel * 1.65;
      if (u.speed < targetSpeed) u.speed = Math.min(targetSpeed, u.speed + rate * dt);
      else u.speed = Math.max(targetSpeed, u.speed - rate * dt);

      var fwdX = Math.sin(u.yaw);
      var fwdZ = Math.cos(u.yaw);
      u.vx = fwdX * u.speed;
      u.vz = fwdZ * u.speed;

      var prevX = u.x, prevZ = u.z;
      u.x += u.vx * dt;
      u.z += u.vz * dt;

      var gh = terrain.getHeight(u.x, u.z);
      // Avoid diving into deep water (allow shallow river crossing up to waterLevel - 0.6)
      if (gh < terrain.waterLevel - 0.9) {
        u.x = prevX; u.z = prevZ; u.speed *= 0.25;
        gh = terrain.getHeight(u.x, u.z);
      }
      u.y = gh;

      var hitWall = terrain.resolveCollision(u, cfg.radius, cfg.height, false);
      if (hitWall) u.speed *= 0.4;
      u.y = terrain.getHeight(u.x, u.z);

      // Realistic terrain suspension pitch & roll aligned to ground slope normal!
      var n = terrain.getNormal(u.x, u.z);
      var right = Math3D.rightFromYaw(u.yaw);
      var slopeFwd = -(n.x * fwdX + n.z * fwdZ);
      var slopeRight = n.x * right.x + n.z * right.z;
      var targetPitch = Math3D.clamp(Math.asin(Math3D.clamp(slopeFwd, -0.55, 0.55)) + u.recoil * 0.055, -0.45, 0.45);
      var targetRoll = Math3D.clamp(Math.asin(Math3D.clamp(slopeRight, -0.55, 0.55)), -0.42, 0.42);
      u.pitch = Math3D.lerp(u.pitch, targetPitch, Math.min(1, dt * 8));
      u.roll = Math3D.lerp(u.roll, targetRoll, Math.min(1, dt * 8));

      // Independent turret slew & gun elevation
      u.turretYaw = Math3D.moveTowardsAngle(u.turretYaw, u.aimYaw, cfg.turretTurnRate * dt);
      u.turretRelYaw = Math3D.wrapAngle(u.turretYaw - u.yaw);
      var targetBarrel = Math3D.clamp(u.aimPitch, cfg.minPitch, cfg.maxPitch);
      u.barrelPitch = Math3D.lerp(u.barrelPitch, targetBarrel, Math.min(1, dt * 10));

      // Tread dust particles while driving
      if (Math.abs(u.speed) > 4.0) {
        u.dustTimer -= dt;
        if (u.dustTimer <= 0) {
          u.dustTimer = 0.09;
          addParticle({
            x: u.x - fwdX * 2.8 + (Math.random() - 0.5) * 3.0,
            y: u.y + 0.5,
            z: u.z - fwdZ * 2.8 + (Math.random() - 0.5) * 3.0,
            vx: (Math.random() - 0.5) * 2.5,
            vy: 1.4 + Math.random() * 1.4,
            vz: (Math.random() - 0.5) * 2.5,
            drag: 1.4, gravity: -0.2,
            size0: 1.5, size1: 5.2,
            r: 0.72, g: 0.62, b: 0.48, alpha: 0.34,
            life: 0.95, maxLife: 0.95,
            sprite: 0, additive: false
          });
        }
      }
    }

    // Update Helicopter 3D Flight Dynamics, Banking, Hover & Rotor Downwash
    function updateHeliPhysics(u, ctrl, dt) {
      var cfg = u.cfg;
      var moveFwd = Math3D.clamp(ctrl.moveY || 0, -1, 1);
      var strafe = Math3D.clamp(ctrl.moveX || 0, -1, 1);
      var climb = Math3D.clamp(ctrl.climb || 0, -1, 1);

      // Smooth yaw tracking toward aimYaw (like War Thunder / Battlefield simplified-realistic heli)
      u.yaw = Math3D.lerpAngle(u.yaw, u.aimYaw, Math.min(1, dt * cfg.turnRate * 2.1));
      u.turretRelYaw = Math3D.wrapAngle(u.aimYaw - u.yaw);
      u.barrelPitch = Math3D.clamp(u.aimPitch, -0.78, 0.25);

      var fwdX = Math.sin(u.yaw);
      var fwdZ = Math.cos(u.yaw);
      var right = Math3D.rightFromYaw(u.yaw);

      // Desired 3D velocity
      var desVx = fwdX * moveFwd * cfg.maxSpeed + right.x * strafe * cfg.strafeSpeed;
      var desVz = fwdZ * moveFwd * cfg.maxSpeed + right.z * strafe * cfg.strafeSpeed;
      var desVy = climb * cfg.climbSpeed;

      var blend = Math.min(1, dt * 2.8);
      u.vx = Math3D.lerp(u.vx, desVx, blend);
      u.vz = Math3D.lerp(u.vz, desVz, blend);
      u.vy = Math3D.lerp(u.vy, desVy, Math.min(1, dt * 4.2));
      u.speed = Math.sqrt(u.vx * u.vx + u.vz * u.vz);

      u.x += u.vx * dt;
      u.y += u.vy * dt;
      u.z += u.vz * dt;

      // Ground cushion & altitude envelope
      var gh = terrain.getHeight(u.x, u.z);
      var minH = Math.max(gh, terrain.waterLevel) + cfg.minAltitude;
      if (u.y < minH) {
        u.y = minH;
        if (u.vy < 0) u.vy = 0;
      }
      if (u.y > cfg.maxAltitude) {
        u.y = cfg.maxAltitude;
        if (u.vy > 0) u.vy = 0;
      }

      var hitBuilding = terrain.resolveCollision(u, cfg.radius, cfg.height, true);
      if (hitBuilding) {
        u.vx *= -0.3;
        u.vz *= -0.3;
      }

      // Realistic cyclic nose-down pitch & lateral bank roll!
      var localFwdSpd = u.vx * fwdX + u.vz * fwdZ;
      var localRightSpd = u.vx * right.x + u.vz * right.z;
      var targetPitch = Math3D.clamp(-localFwdSpd / cfg.maxSpeed * 0.34, -0.36, 0.26);
      var targetRoll = Math3D.clamp(localRightSpd / cfg.strafeSpeed * 0.42 - u.turretRelYaw * 0.25, -0.48, 0.48);
      u.pitch = Math3D.lerp(u.pitch, targetPitch, Math.min(1, dt * 5.2));
      u.roll = Math3D.lerp(u.roll, targetRoll, Math.min(1, dt * 5.2));

      // High-RPM Main Rotor spin
      u.rotorAngle = (u.rotorAngle + dt * (25 + Math.abs(climb) * 5)) % (Math.PI * 2);

      // Rotor downwash desert dust ring when flying low (< 16m AGL)
      var agl = u.y - gh;
      if (agl < 16 && gh > terrain.waterLevel) {
        u.dustTimer -= dt;
        if (u.dustTimer <= 0) {
          u.dustTimer = 0.08;
          var a = Math.random() * Math.PI * 2;
          var rad = 2.5 + Math.random() * 2.5;
          addParticle({
            x: u.x + Math.cos(a) * rad,
            y: gh + 0.4,
            z: u.z + Math.sin(a) * rad,
            vx: Math.cos(a) * (9 + Math.random() * 5),
            vy: 1.5 + Math.random() * 1.5,
            vz: Math.sin(a) * (9 + Math.random() * 5),
            drag: 2.0, gravity: 0.4,
            size0: 2.2, size1: 6.5,
            r: 0.74, g: 0.64, b: 0.50,
            alpha: (1 - agl / 16) * 0.38,
            life: 0.75, maxLife: 0.75,
            sprite: 0, additive: false
          });
        }
      }
    }

    // Tactical AI Controller for Bot Tanks & Helicopters
    function computeBotControl(u, dt) {
      var ai = u.ai;
      var ctrl = { moveX: 0, moveY: 0, climb: 0, firePrimary: false, fireSecondary: false, countermeasure: false };

      // Pop flares / smoke if incoming missile or low HP!
      if (u.incomingWarning || (u.hp < u.maxHp * 0.42 && u.cmCd <= 0)) {
        ctrl.countermeasure = true;
      }

      // Find nearest hostile unit
      var target = null;
      var bestDist = 9999;
      for (var i = 0; i < units.length; i++) {
        var o = units[i];
        if (!o.alive || !isHostile(u, o)) continue;
        var d = Math3D.v3Dist(u, o);
        // AA tank prioritizes helicopters!
        var weight = d;
        if (u.vehicleId === 'tank_aa' && o.category === 'heli') weight *= 0.55;
        if (weight < bestDist) {
          bestDist = weight;
          target = o;
        }
      }

      ai.repathTimer -= dt;
      if (ai.repathTimer <= 0) {
        ai.repathTimer = 3.5 + Math.random() * 3.0;
        if (Math.random() < 0.25) ai.orbitDir *= -1;
        // Patrol near center or flank
        ai.waypointX = (Math.random() - 0.5) * 260;
        ai.waypointZ = (Math.random() - 0.5) * 260;
      }

      if (target) {
        var dx = target.x - u.x;
        var dy = (target.y + 1.2) - (u.y + 1.8);
        var dz = target.z - u.z;
        var horizDist = Math.sqrt(dx * dx + dz * dz) || 1;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;

        // Ballistic lead prediction!
        var projSpd = u.cfg.primary.speed || 180;
        var tFlight = Math.min(1.6, dist / projSpd);
        var leadX = target.x + (target.vx || 0) * tFlight * 0.75;
        var leadY = (target.y + 1.1) + (target.vy || 0) * tFlight * 0.6 + 0.5 * (u.cfg.primary.gravity || 0) * tFlight * tFlight * 0.72;
        var leadZ = target.z + (target.vz || 0) * tFlight * 0.75;

        var aimDx = leadX - u.x;
        var aimDy = leadY - (u.y + (u.category === 'tank' ? 2.2 : -0.4));
        var aimDz = leadZ - u.z;
        var aimHoriz = Math.sqrt(aimDx * aimDx + aimDz * aimDz) || 1;
        u.aimYaw = Math.atan2(aimDx, aimDz);
        u.aimPitch = Math.atan2(aimDy, aimHoriz);

        if (u.category === 'tank') {
          var desYaw = Math.atan2(dx, dz);
          if (horizDist < 55) desYaw = Math3D.wrapAngle(desYaw + ai.orbitDir * 1.1);
          else if (horizDist < 95) desYaw = Math3D.wrapAngle(desYaw + ai.orbitDir * 0.55);
          var diff = Math3D.wrapAngle(desYaw - u.yaw);
          ctrl.moveX = Math3D.clamp(-diff * 1.6, -1, 1);
          ctrl.moveY = horizDist > 42 ? 0.85 : 0.35;

          // Fire weapons if lined up
          var turretErr = Math.abs(Math3D.wrapAngle(u.aimYaw - u.turretYaw));
          if (turretErr < 0.20 && dist < 245) {
            if (target.category === 'heli' && u.vehicleId === 'tank_mbt') {
              ctrl.fireSecondary = true;
              if (dist < 130 && target.y - terrain.getHeight(target.x, target.z) < 28) ctrl.firePrimary = true;
            } else {
              ctrl.firePrimary = true;
              if (u.vehicleId === 'tank_aa' && u.lockProgress >= 0.96) ctrl.fireSecondary = true;
              else if (dist < 145) ctrl.fireSecondary = true;
            }
          }
        } else {
          // Helicopter AI: circle-strafe at combat altitude!
          var gh = terrain.getHeight(u.x, u.z);
          var targetAlt = Math.max(gh + 18, Math.min(62, (target.y || 0) + ai.prefAlt));
          ctrl.climb = Math3D.clamp((targetAlt - u.y) * 0.14, -0.8, 0.8);
          if (horizDist > 115) ctrl.moveY = 0.85;
          else if (horizDist < 58) ctrl.moveY = -0.45;
          else ctrl.moveY = 0.2;
          ctrl.moveX = ai.orbitDir * 0.78;

          var yawErr = Math.abs(Math3D.wrapAngle(u.aimYaw - u.yaw));
          if (yawErr < 0.32 && dist < 245) {
            if (u.cfg.primary.type === 'missile') {
              if (u.lockProgress >= 0.96 || dist < 120) ctrl.firePrimary = true;
            } else {
              ctrl.firePrimary = true;
            }
            if (dist < 185) ctrl.fireSecondary = true;
          }
        }
      } else {
        // Patrol waypoint
        var wdx = ai.waypointX - u.x;
        var wdz = ai.waypointZ - u.z;
        u.aimYaw = Math.atan2(wdx, wdz);
        u.aimPitch = 0;
        var wDiff = Math3D.wrapAngle(u.aimYaw - u.yaw);
        ctrl.moveX = Math3D.clamp(-wDiff * 1.4, -1, 1);
        ctrl.moveY = 0.7;
        if (u.category === 'heli') {
          var targetY = terrain.getHeight(u.x, u.z) + ai.prefAlt;
          ctrl.climb = Math3D.clamp((targetY - u.y) * 0.15, -0.7, 0.7);
        }
      }

      return ctrl;
    }

    function updateProjectiles(dt) {
      // Clear incoming warnings first
      for (var ui = 0; ui < units.length; ui++) units[ui].incomingWarning = false;

      for (var i = projectiles.length - 1; i >= 0; i--) {
        var p = projectiles[i];
        p.life -= dt;
        if (p.life <= 0) {
          projectiles.splice(i, 1);
          continue;
        }

        // Guided missile homing steering!
        if (p.type === 'missile' && p.targetId && !p.decoyed) {
          var tgt = unitMap[p.targetId];
          if (tgt && tgt.alive) {
            tgt.incomingWarning = true;
            var toTgt = Math3D.v3Norm({
              x: tgt.x - p.x,
              y: (tgt.y + 1.2) - p.y,
              z: tgt.z - p.z
            });
            var curDir = Math3D.v3Norm({ x: p.vx, y: p.vy, z: p.vz });
            var blended = Math3D.v3Norm({
              x: Math3D.lerp(curDir.x, toTgt.x, Math.min(1, p.turnRate * dt)),
              y: Math3D.lerp(curDir.y, toTgt.y, Math.min(1, p.turnRate * dt)),
              z: Math3D.lerp(curDir.z, toTgt.z, Math.min(1, p.turnRate * dt))
            });
            p.vx = blended.x * p.speed;
            p.vy = blended.y * p.speed;
            p.vz = blended.z * p.speed;
          }
        }

        p.vy -= p.gravity * dt;
        var prev = { x: p.x, y: p.y, z: p.z };
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        var next = { x: p.x, y: p.y, z: p.z };

        // Missile / Rocket white smoke trail
        if (p.type === 'missile' || p.type === 'rocket') {
          p.smokeTimer -= dt;
          if (p.smokeTimer <= 0) {
            p.smokeTimer = 0.025;
            addParticle({
              x: p.x, y: p.y, z: p.z,
              vx: (Math.random() - 0.5) * 2,
              vy: 0.8 + Math.random() * 1.2,
              vz: (Math.random() - 0.5) * 2,
              drag: 1.4, gravity: -0.3,
              size0: 1.2, size1: 5.5,
              r: 0.88, g: 0.86, b: 0.82, alpha: 0.52,
              life: 0.85, maxLife: 0.85,
              sprite: 0, additive: false
            });
          }
        }

        var hitSomething = false;
        var directTarget = null;
        var owner = unitMap[p.ownerId];

        // 1. Check collision against enemy vehicles
        for (var j = 0; j < units.length; j++) {
          var u = units[j];
          if (!u.alive || u.id === p.ownerId) continue;
          if (owner && !isHostile(owner, u)) continue;
          var hitRad = u.cfg.radius + (p.proximityRadius && u.category === 'heli' ? p.proximityRadius : 0.7);
          var tHit = Math3D.segmentIntersectsSphere(prev, next, { x: u.x, y: u.y + 1.3, z: u.z }, hitRad);
          if (tHit >= 0) {
            p.x = Math3D.lerp(prev.x, next.x, tHit);
            p.y = Math3D.lerp(prev.y, next.y, tHit);
            p.z = Math3D.lerp(prev.z, next.z, tHit);
            hitSomething = true;
            directTarget = u;
            break;
          }
        }

        // 2. Check collision against explosive red fuel tanks
        if (!hitSomething) {
          for (var f = 0; f < terrain.fuelTanks.length; f++) {
            var ft = terrain.fuelTanks[f];
            if (!ft.alive) continue;
            var fHit = Math3D.segmentIntersectsSphere(prev, next, { x: ft.x, y: ft.y + 3.0, z: ft.z }, ft.radius + 0.6);
            if (fHit >= 0) {
              hitSomething = true;
              damageFuelTank(ft, p.damage, p.ownerId);
              break;
            }
          }
        }

        // 3. Check collision against buildings & terrain
        if (!hitSomething) {
          var gh = terrain.getHeight(p.x, p.z);
          if (p.y <= gh) {
            p.y = gh + 0.15;
            hitSomething = true;
          } else {
            for (var b = 0; b < terrain.buildings.length; b++) {
              var bld = terrain.buildings[b];
              if (p.x >= bld.minX && p.x <= bld.maxX && p.y >= bld.minY && p.y <= bld.maxY && p.z >= bld.minZ && p.z <= bld.maxZ) {
                hitSomething = true;
                break;
              }
            }
          }
        }

        if (hitSomething) {
          if (directTarget) {
            if (!isOnline || isHost || (owner && owner.isLocal) || directTarget.isLocal) {
              applyDamage(directTarget, p.damage, p.ownerId, p.type, { x: p.x, y: p.y, z: p.z });
            }
          }
          if (p.splashRadius > 2.5) {
            var expScale = p.type === 'shell' ? 1.15 : p.type === 'missile' ? 1.05 : p.type === 'rocket' ? 0.85 : 0.45;
            spawnExplosion(p.x, p.y, p.z, expScale, p.type === 'flak');
            applySplashDamage(p.x, p.y, p.z, p.splashRadius, p.damage, p.ownerId, p.type, directTarget ? directTarget.id : null);
          } else {
            // Crisp bullet impact spark & puff
            addParticle({
              x: p.x, y: p.y, z: p.z,
              vx: 0, vy: 2, vz: 0,
              size0: 1.2, size1: 3.0,
              r: 1.0, g: 0.82, b: 0.38, alpha: 0.9,
              life: 0.16, maxLife: 0.16,
              sprite: 1, additive: true
            });
          }
          projectiles.splice(i, 1);
        }
      }
    }

    function updateFlaresAndCrates(dt) {
      // Thermal IR Flares
      for (var i = flares.length - 1; i >= 0; i--) {
        var fl = flares[i];
        fl.life -= dt;
        if (fl.life <= 0) { flares.splice(i, 1); continue; }
        fl.vy -= 5.5 * dt;
        fl.vx *= Math.max(0, 1 - 0.8 * dt);
        fl.vz *= Math.max(0, 1 - 0.8 * dt);
        fl.x += fl.vx * dt;
        fl.y += fl.vy * dt;
        fl.z += fl.vz * dt;
        var gh = terrain.getHeight(fl.x, fl.z);
        if (fl.y < gh + 0.3) { fl.y = gh + 0.3; fl.vy = 0; }
        fl.smokeTimer -= dt;
        if (fl.smokeTimer <= 0) {
          fl.smokeTimer = 0.04;
          addParticle({
            x: fl.x, y: fl.y, z: fl.z,
            vx: 0, vy: 1.0, vz: 0,
            drag: 1.2, gravity: -0.2,
            size0: 0.9, size1: 3.4,
            r: 0.95, g: 0.93, b: 0.88, alpha: 0.55,
            life: 0.75, maxLife: 0.75,
            sprite: 0, additive: false
          });
        }
      }

      // Fuel tank respawn timers
      for (var f = 0; f < terrain.fuelTanks.length; f++) {
        var ft = terrain.fuelTanks[f];
        if (!ft.alive) {
          ft.respawnTimer -= dt;
          if (ft.respawnTimer <= 0) {
            ft.alive = true;
            ft.hp = ft.maxHp;
          }
        }
      }

      // Supply crates are spawned by the authoritative host (or the solo sim)
      // and mirrored to other clients, so two machines never heal off different drops.
      if (!isOnline || isHost) {
        crateTimer -= dt;
        if (crateTimer <= 0 && crates.length < 3) {
          crateTimer = 24;
          var spots = [
            { x: 0, z: 0 },
            { x: -95, z: 85 },
            { x: 95, z: -85 },
            { x: -45, z: -45 },
            { x: 45, z: 45 }
          ];
          var sp = spots[Math.floor(Math.random() * spots.length)];
          var cx = sp.x + (Math.random() - 0.5) * 14;
          var cz = sp.z + (Math.random() - 0.5) * 14;
          crates.push({
            x: cx,
            y: terrain.getHeight(cx, cz),
            z: cz,
            active: true
          });
        }
      }

      for (var c = crates.length - 1; c >= 0; c--) {
        var cr = crates[c];
        if (!cr.active) { crates.splice(c, 1); continue; }
        for (var ui = 0; ui < units.length; ui++) {
          var u = units[ui];
          if (!u.alive) continue;
          if (Math3D.v3Dist(u, cr) < 10.5) {
            u.hp = Math.min(u.maxHp, u.hp + 180);
            u.primaryCd = 0;
            u.cmCd = 0;
            u.secondaryHeat = 0;
            u.overheated = false;
            cr.active = false;
            if (u.isLocal) onEvent({ type: 'pickup', kind: 'repair' });
            break;
          }
        }
      }
    }

    function updateParticlesAndLights(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        if (p.drag) {
          var damp = Math.max(0, 1 - p.drag * dt);
          p.vx *= damp; p.vy *= damp; p.vz *= damp;
        }
        if (p.gravity) p.vy -= p.gravity * dt;
        p.x += (p.vx || 0) * dt;
        p.y += (p.vy || 0) * dt;
        p.z += (p.vz || 0) * dt;
      }

      for (var l = dynamicLights.length - 1; l >= 0; l--) {
        var dl = dynamicLights[l];
        dl.life -= dt;
        if (dl.life <= 0) { dynamicLights.splice(l, 1); continue; }
      }

      for (var k = killFeed.length - 1; k >= 0; k--) {
        killFeed[k].time -= dt;
        if (killFeed[k].time <= 0) killFeed.splice(k, 1);
      }
    }

    function step(dt, localCtrl) {
      elapsed += dt;
      if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 2.4);
      if (hitMarkerTimer > 0) hitMarkerTimer = Math.max(0, hitMarkerTimer - dt);
      if (damageFlashTimer > 0) damageFlashTimer = Math.max(0, damageFlashTimer - dt);

      if (!matchEnded) {
        matchTime = Math.max(0, matchTime - dt);
        if (matchTime <= 0) {
          matchEnded = true;
          if (mode === 'team') {
            winner = scores.blue > scores.red ? 'blue' : scores.red > scores.blue ? 'red' : 'draw';
          } else {
            var top = null;
            for (var wi = 0; wi < units.length; wi++) {
              if (!top || units[wi].kills > top.kills) top = units[wi];
            }
            winner = top ? top.id : 'draw';
          }
        }
      }

      for (var i = 0; i < units.length; i++) {
        var u = units[i];
        if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
        if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 2.8);
        if (u.primaryCd > 0) u.primaryCd = Math.max(0, u.primaryCd - dt);
        if (u.secondaryCd > 0) u.secondaryCd = Math.max(0, u.secondaryCd - dt);
        if (u.cmCd > 0) u.cmCd = Math.max(0, u.cmCd - dt);
        if (u.cmActiveTimer > 0) u.cmActiveTimer = Math.max(0, u.cmActiveTimer - dt);

        if (u.secondaryHeat > 0) {
          u.secondaryHeat = Math.max(0, u.secondaryHeat - dt * (u.overheated ? 0.34 : 0.28));
          if (u.overheated && u.secondaryHeat < 0.25) u.overheated = false;
        }

        if (!u.alive) {
          if (u.wreckTimer > 0) {
            u.wreckTimer -= dt;
            // Wreck falls to terrain if helicopter
            if (u.category === 'heli') {
              var ghW = terrain.getHeight(u.x, u.z);
              if (u.y > ghW + 0.8) {
                u.vy -= 26 * dt;
                u.y = Math.max(ghW + 0.8, u.y + u.vy * dt);
                u.roll += dt * 3.5;
              }
            }
            u.smokeTimer -= dt;
            if (u.smokeTimer <= 0) {
              u.smokeTimer = 0.14;
              addParticle({
                x: u.x, y: u.y + 1.4, z: u.z,
                vx: (Math.random() - 0.5) * 2, vy: 5.5, vz: (Math.random() - 0.5) * 2,
                drag: 0.8, gravity: -0.6,
                size0: 2.0, size1: 8.0,
                r: 0.14, g: 0.13, b: 0.13, alpha: 0.65,
                life: 1.5, maxLife: 1.5,
                sprite: 0, additive: false
              });
            }
          } else {
            u.hidden = true;
          }

          u.respawnTimer -= dt;
          if (u.respawnTimer <= 0 && !matchEnded && !u.isRemote) {
            if (!u.isLocal || !localCtrl || !localCtrl.holdRespawn) {
              respawnUnit(u, u.pendingVehicleId);
              u.pendingVehicleId = null;
            }
          }
          continue;
        }

        // Damaged vehicle smoke trail (< 42% HP)
        if (u.hp < u.maxHp * 0.42) {
          u.smokeTimer -= dt;
          if (u.smokeTimer <= 0) {
            u.smokeTimer = 0.12;
            addParticle({
              x: u.x + (Math.random() - 0.5) * 1.4,
              y: u.y + 1.6,
              z: u.z + (Math.random() - 0.5) * 1.4,
              vx: (Math.random() - 0.5) * 1.5, vy: 3.5, vz: (Math.random() - 0.5) * 1.5,
              drag: 1.0, gravity: -0.5,
              size0: 1.4, size1: 5.8,
              r: 0.22, g: 0.20, b: 0.19, alpha: 0.55,
              life: 1.1, maxLife: 1.1,
              sprite: 0, additive: false
            });
          }
        }

        if (u.isRemote) {
          // Smooth 60fps interpolation + slight velocity extrapolation for remote online players
          var tNet = Math.min(1, dt * 13);
          u.netX += u.netVx * dt * 0.4;
          u.netY += u.netVy * dt * 0.4;
          u.netZ += u.netVz * dt * 0.4;
          u.x = Math3D.lerp(u.x, u.netX, tNet);
          u.y = Math3D.lerp(u.y, u.netY, tNet);
          u.z = Math3D.lerp(u.z, u.netZ, tNet);
          u.yaw = Math3D.lerpAngle(u.yaw, u.netYaw, tNet);
          u.pitch = Math3D.lerp(u.pitch, u.netPitch, tNet);
          u.roll = Math3D.lerp(u.roll, u.netRoll, tNet);
          u.turretRelYaw = Math3D.lerpAngle(u.turretRelYaw, u.netTurretRelYaw, tNet);
          u.turretYaw = Math3D.wrapAngle(u.yaw + u.turretRelYaw);
          u.barrelPitch = Math3D.lerp(u.barrelPitch, u.netBarrelPitch, tNet);
          if (u.category === 'heli') u.rotorAngle = (u.rotorAngle + dt * 26) % (Math.PI * 2);
          continue;
        }

        var ctrl = u.isLocal ? (localCtrl || {}) : (u.isBot && isHost ? computeBotControl(u, dt) : {});
        if (u.isLocal && localCtrl) {
          if (localCtrl.aimYaw !== undefined) u.aimYaw = localCtrl.aimYaw;
          if (localCtrl.aimPitch !== undefined) u.aimPitch = localCtrl.aimPitch;
        }

        if (u.category === 'tank') {
          updateTankPhysics(u, ctrl, dt);
        } else {
          updateHeliPhysics(u, ctrl, dt);
        }

        updateLockOn(u, dt);

        if (!matchEnded) {
          if (ctrl.firePrimary) fireWeapon(u, 'primary');
          if (ctrl.fireSecondary) fireWeapon(u, 'secondary');
          if (ctrl.countermeasure) deployCountermeasure(u);
        }
      }

      // Soft vehicle-to-vehicle separation so tanks never clip inside each other
      for (var a = 0; a < units.length; a++) {
        var ua = units[a];
        if (!ua.alive) continue;
        for (var b = a + 1; b < units.length; b++) {
          var ub = units[b];
          if (!ub.alive) continue;
          if (Math.abs(ua.y - ub.y) > 4.5) continue;
          var dx = ub.x - ua.x;
          var dz = ub.z - ua.z;
          var dSq = dx * dx + dz * dz;
          var minR = ua.cfg.radius + ub.cfg.radius;
          if (dSq < minR * minR && dSq > 0.01) {
            var d = Math.sqrt(dSq);
            var overlap = (minR - d) * 0.5;
            var nx = dx / d, nz = dz / d;
            if (!ua.isRemote) { ua.x -= nx * overlap; ua.z -= nz * overlap; }
            if (!ub.isRemote) { ub.x += nx * overlap; ub.z += nz * overlap; }
          }
        }
      }

      updateProjectiles(dt);
      updateFlaresAndCrates(dt);
      updateParticlesAndLights(dt);
    }

    function applyRemoteState(msg) {
      var u = unitMap[msg.id];
      if (!u) {
        u = createUnit({
          id: msg.id,
          name: msg.name || '联机玩家',
          team: msg.team || 'red',
          vehicleId: msg.vehicleId || 'tank_mbt',
          isRemote: true,
          pos: { x: msg.x || 0, y: msg.y || 2, z: msg.z || 0, yaw: msg.yaw || 0 }
        });
      }
      if (msg.vehicleId && msg.vehicleId !== u.vehicleId && Config.VEHICLES[msg.vehicleId]) {
        u.vehicleId = msg.vehicleId;
        u.cfg = Config.VEHICLES[msg.vehicleId];
        u.category = u.cfg.category;
        u.maxHp = u.cfg.maxHp;
      }
      u.netX = msg.x; u.netY = msg.y; u.netZ = msg.z;
      u.netVx = msg.vx || 0; u.netVy = msg.vy || 0; u.netVz = msg.vz || 0;
      u.netYaw = msg.yaw || 0;
      u.netPitch = msg.pitch || 0;
      u.netRoll = msg.roll || 0;
      u.netTurretRelYaw = msg.turretRelYaw || 0;
      u.netBarrelPitch = msg.barrelPitch || 0;
      if (msg.hp !== undefined) u.hp = msg.hp;
      if (msg.alive !== undefined) {
        u.alive = msg.alive;
        if (u.alive) u.hidden = false;
      }
      if (msg.kills !== undefined) u.kills = msg.kills;
      if (msg.deaths !== undefined) u.deaths = msg.deaths;
      if (msg.score !== undefined) u.score = msg.score;
      if (msg.team) u.team = msg.team;
      if (msg.name) u.name = msg.name;
    }

    function getLocalUnit() {
      for (var i = 0; i < units.length; i++) {
        if (units[i].isLocal) return units[i];
      }
      return null;
    }

    return {
      terrain: terrain,
      mode: mode,
      units: units,
      unitMap: unitMap,
      projectiles: projectiles,
      particles: particles,
      flares: flares,
      dynamicLights: dynamicLights,
      crates: crates,
      killFeed: killFeed,
      scores: scores,
      getMatchTime: function () { return matchTime; },
      getElapsed: function () { return elapsed; },
      isMatchEnded: function () { return matchEnded; },
      getWinner: function () { return winner; },
      getScreenShake: function () { return screenShake; },
      getHitMarker: function () { return { timer: hitMarkerTimer, kill: hitMarkerKill }; },
      getDamageFlash: function () { return { timer: damageFlashTimer, angle: damageDirAngle }; },
      createUnit: createUnit,
      removeUnit: removeUnit,
      respawnUnit: respawnUnit,
      fireWeapon: fireWeapon,
      deployCountermeasure: deployCountermeasure,
      applyDamage: applyDamage,
      spawnExplosion: spawnExplosion,
      applyRemoteState: applyRemoteState,
      getLocalUnit: getLocalUnit,
      isHostile: isHostile,
      step: step
    };
  }

  var exported = {
    createSimulation: createSimulation
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Simulation = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
