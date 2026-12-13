(function (root) {
  'use strict';

  var Math3D = (typeof module !== 'undefined' && module.exports)
    ? require('./math3d.js')
    : root.IronSkies.Math3D;
  var Config = (typeof module !== 'undefined' && module.exports)
    ? require('./config.js')
    : root.IronSkies.Config;

  // Deterministic value noise for hills & rock outcrops
  function hash2D(ix, iz, seed) {
    var n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function valueNoise2D(x, z, seed) {
    var ix = Math.floor(x);
    var iz = Math.floor(z);
    var fx = x - ix;
    var fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx);
    var uz = fz * fz * (3 - 2 * fz);

    var a = hash2D(ix, iz, seed);
    var b = hash2D(ix + 1, iz, seed);
    var c = hash2D(ix, iz + 1, seed);
    var d = hash2D(ix + 1, iz + 1, seed);

    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm2D(x, z, seed) {
    var sum = 0;
    var amp = 0.52;
    var freq = 1.0;
    for (var i = 0; i < 4; i++) {
      sum += (valueNoise2D(x * freq, z * freq, seed + i * 97) * 2 - 1) * amp;
      freq *= 2.05;
      amp *= 0.48;
    }
    return sum;
  }

  function createTerrain(mapId) {
    var mapCfg = Config.MAPS[mapId] || Config.MAPS.canyon;
    var seed = mapCfg.seed;
    var worldHalf = Config.WORLD_HALF;
    var waterLevel = mapCfg.waterLevel;
    var rand = Math3D.createPRNG(seed + 19);

    // Key flat zones (airbases, helipads, radar plateau)
    var flatZones = [
      { x: -145, z: -145, rx: 52, rz: 44, h: 1.4, feather: 26, kind: 'base' },
      { x: 145, z: 145, rx: 52, rz: 44, h: 1.4, feather: 26, kind: 'base' },
      { x: 0, z: 0, rx: 28, rz: 28, h: mapId === 'citadel' ? 14.0 : 8.5, feather: 34, kind: 'radar' },
      { x: -95, z: 85, rx: 34, rz: 30, h: 2.2, feather: 22, kind: 'town' },
      { x: 95, z: -85, rx: 34, rz: 30, h: 2.2, feather: 22, kind: 'town' }
    ];

    function riverDistance(x, z) {
      if (mapId === 'citadel') return 999;
      if (mapId === 'harbor') {
        // Coastal channel along the NW-SE edge + bay
        var curve = Math.sin(x * 0.015) * 28;
        return Math.abs(x + z - curve - 30) * 0.707;
      }
      // Canyon oasis winding river between bases
      var bend = Math.sin((x - z) * 0.012) * 32;
      return Math.abs(x + z - bend) * 0.707;
    }

    function isOnRoad(x, z) {
      // Main diagonal military highway connecting Blue Base (-145,-145) -> Center -> Red Base (145,145)
      var dDiag = Math.abs(x - z) * 0.707;
      if (dDiag < 6.2 && Math.abs(x) < 155 && Math.abs(z) < 155) return true;
      // Cross highway connecting the two town flanks
      var dCross = Math.abs(x + z) * 0.707;
      if (dCross < 5.2 && Math.abs(x) < 110 && Math.abs(z) < 110) return true;
      // Airbase runways
      if (Math.abs(x + 145) < 36 && Math.abs(z + 145) < 28) return true;
      if (Math.abs(x - 145) < 36 && Math.abs(z - 145) < 28) return true;
      return false;
    }

    function getHeight(x, z) {
      // Base rolling hills
      var hillAmp = mapId === 'citadel' ? 18 : mapId === 'harbor' ? 13 : 16;
      var h = fbm2D(x * 0.0085, z * 0.0085, seed) * hillAmp + 3.2;

      // Secondary rocky ridges
      var ridge = Math.abs(fbm2D(x * 0.017 + 11, z * 0.017 - 7, seed + 503));
      h += Math.pow(ridge, 1.6) * (mapId === 'canyon' ? 11.5 : 8.0);

      // River channel carve
      var rd = riverDistance(x, z);
      if (rd < 28) {
        var riverMask = 1 - Math3D.smoothstep(7, 28, rd);
        var targetBed = waterLevel - 2.6;
        h = Math3D.lerp(h, targetBed, riverMask * 0.88);
      }

      // Flatten key tactical zones smoothly
      for (var i = 0; i < flatZones.length; i++) {
        var fz = flatZones[i];
        var dx = Math.max(0, Math.abs(x - fz.x) - fz.rx);
        var dz = Math.max(0, Math.abs(z - fz.z) - fz.rz);
        var d = Math.sqrt(dx * dx + dz * dz);
        if (d < fz.feather) {
          var w = 1 - Math3D.smoothstep(0, fz.feather, d);
          h = Math3D.lerp(h, fz.h, w);
        }
      }

      // Smooth highway grading so tanks cross river easily (shallow causeway / low bridge)
      var dDiag = Math.abs(x - z) * 0.707;
      if (dDiag < 13 && Math.abs(x) < 155 && Math.abs(z) < 155) {
        var rw = 1 - Math3D.smoothstep(6, 13, dDiag);
        var minRoadH = Math.max(waterLevel + 1.15, h);
        h = Math3D.lerp(h, minRoadH, rw);
      }

      // Perimeter mountain canyon ring beyond playable radius
      var edgeDist = Math.max(Math.abs(x), Math.abs(z));
      if (edgeDist > worldHalf - 46) {
        var rimT = Math3D.smoothstep(worldHalf - 46, worldHalf + 26, edgeDist);
        var peakNoise = 0.65 + 0.55 * valueNoise2D(x * 0.035, z * 0.035, seed + 777);
        h += rimT * rimT * 46 * peakNoise;
      }

      return h;
    }

    function getNormal(x, z) {
      var eps = 1.6;
      var hL = getHeight(x - eps, z);
      var hR = getHeight(x + eps, z);
      var hD = getHeight(x, z - eps);
      var hU = getHeight(x, z + eps);
      return Math3D.v3Norm({
        x: hL - hR,
        y: 2 * eps,
        z: hD - hU
      });
    }

    function getSurfaceType(x, z, h, ny) {
      if (h < waterLevel + 0.35) return 'shore';
      if (isOnRoad(x, z)) return 'road';
      if (ny < 0.80 || h > 16.5) return 'rock';
      if (h < waterLevel + 3.2 && mapId !== 'citadel') return 'grass';
      return 'sand';
    }

    // Build static military structures, cover, destructible fuel tanks, and props
    var buildings = [];
    var fuelTanks = [];
    var props = [];
    var helipads = [
      { x: -122, z: -162, team: 'blue' },
      { x: 122, z: 162, team: 'red' },
      { x: 0, z: 0, team: 'neutral' }
    ];

    function addBuilding(x, z, w, h, d, kind, color) {
      var baseY = getHeight(x, z) - 0.6;
      buildings.push({
        id: 'b_' + buildings.length,
        x: x,
        y: baseY,
        z: z,
        w: w,
        h: h,
        d: d,
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: baseY,
        maxY: baseY + h,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        kind: kind || 'concrete',
        color: color || [0.56, 0.54, 0.50]
      });
    }

    function addFuelTank(x, z) {
      var baseY = getHeight(x, z);
      fuelTanks.push({
        id: 'fuel_' + fuelTanks.length,
        x: x,
        y: baseY,
        z: z,
        radius: 3.4,
        height: 6.2,
        hp: 90,
        maxHp: 90,
        alive: true,
        respawnTimer: 0
      });
    }

    // Blue Airbase structures (SW)
    addBuilding(-172, -142, 22, 10, 16, 'hangar', [0.46, 0.49, 0.52]);
    addBuilding(-172, -166, 22, 10, 16, 'hangar', [0.46, 0.49, 0.52]);
    addBuilding(-140, -178, 10, 22, 10, 'tower', [0.62, 0.60, 0.56]);
    addBuilding(-112, -132, 12, 7, 10, 'bunker', [0.48, 0.47, 0.43]);
    addFuelTank(-155, -122);
    addFuelTank(-145, -122);

    // Red Airbase structures (NE)
    addBuilding(172, 142, 22, 10, 16, 'hangar', [0.52, 0.47, 0.45]);
    addBuilding(172, 166, 22, 10, 16, 'hangar', [0.52, 0.47, 0.45]);
    addBuilding(140, 178, 10, 22, 10, 'tower', [0.60, 0.56, 0.54]);
    addBuilding(112, 132, 12, 7, 10, 'bunker', [0.48, 0.45, 0.42]);
    addFuelTank(155, 122);
    addFuelTank(145, 122);

    // Central Radar Hill Fortress
    addBuilding(0, -18, 12, 18, 12, 'radar_tower', [0.54, 0.56, 0.58]);
    addBuilding(-19, 10, 11, 6, 9, 'bunker', [0.49, 0.47, 0.43]);
    addBuilding(19, 10, 11, 6, 9, 'bunker', [0.49, 0.47, 0.43]);
    addFuelTank(-14, -14);
    addFuelTank(14, 14);

    // West Urban / Industrial Outpost (-95, 85)
    addBuilding(-108, 92, 16, 16, 14, 'office', [0.60, 0.57, 0.52]);
    addBuilding(-82, 98, 14, 12, 12, 'office', [0.56, 0.53, 0.49]);
    addBuilding(-96, 68, 18, 8, 10, 'warehouse', [0.48, 0.50, 0.52]);
    addBuilding(-74, 74, 9, 5, 14, 'container', [0.62, 0.28, 0.22]);
    addBuilding(-114, 72, 9, 5, 14, 'container', [0.22, 0.44, 0.58]);
    addFuelTank(-84, 82);

    // East Urban / Industrial Outpost (95, -85)
    addBuilding(108, -92, 16, 16, 14, 'office', [0.58, 0.56, 0.51]);
    addBuilding(82, -98, 14, 12, 12, 'office', [0.54, 0.52, 0.48]);
    addBuilding(96, -68, 18, 8, 10, 'warehouse', [0.46, 0.49, 0.51]);
    addBuilding(74, -74, 9, 5, 14, 'container', [0.24, 0.48, 0.36]);
    addBuilding(114, -72, 9, 5, 14, 'container', [0.66, 0.46, 0.20]);
    addFuelTank(84, -82);

    // Mid-field cover checkpoints along flanks
    addBuilding(-60, -52, 12, 7, 10, 'bunker', [0.52, 0.49, 0.44]);
    addBuilding(60, 52, 12, 7, 10, 'bunker', [0.52, 0.49, 0.44]);
    addBuilding(-38, 130, 14, 14, 12, 'office', [0.55, 0.53, 0.50]);
    addBuilding(38, -130, 14, 14, 12, 'office', [0.55, 0.53, 0.50]);
    addFuelTank(-46, -42);
    addFuelTank(46, 42);

    // Scatter realistic desert boulders & military pine/cypress trees outside roads and buildings
    function isClearForProp(x, z, minPad) {
      if (Math.abs(x) > worldHalf - 34 || Math.abs(z) > worldHalf - 34) return false;
      if (isOnRoad(x, z)) return false;
      var h = getHeight(x, z);
      if (h < waterLevel + 0.9) return false;
      for (var i = 0; i < buildings.length; i++) {
        var b = buildings[i];
        if (x > b.minX - minPad && x < b.maxX + minPad && z > b.minZ - minPad && z < b.maxZ + minPad) {
          return false;
        }
      }
      for (var j = 0; j < helipads.length; j++) {
        var hp = helipads[j];
        if ((x - hp.x) * (x - hp.x) + (z - hp.z) * (z - hp.z) < 22 * 22) return false;
      }
      return true;
    }

    for (var p = 0; p < 110; p++) {
      var px = (rand() * 2 - 1) * (worldHalf - 38);
      var pz = (rand() * 2 - 1) * (worldHalf - 38);
      if (!isClearForProp(px, pz, 8)) continue;
      var py = getHeight(px, pz);
      var isTree = (mapId === 'harbor' ? rand() < 0.62 : mapId === 'canyon' ? rand() < 0.42 : rand() < 0.30);
      props.push({
        kind: isTree ? 'tree' : 'rock',
        x: px,
        y: py,
        z: pz,
        scale: isTree ? (0.85 + rand() * 0.7) : (1.2 + rand() * 2.2),
        rotY: rand() * Math.PI * 2
      });
    }

    // Spawn Points
    var spawnPoints = {
      blue: [
        { x: -145, z: -145, yaw: Math.PI * 0.25 },
        { x: -130, z: -158, yaw: Math.PI * 0.25 },
        { x: -156, z: -128, yaw: Math.PI * 0.25 },
        { x: -118, z: -145, yaw: Math.PI * 0.22 },
        { x: -140, z: -115, yaw: Math.PI * 0.28 },
        { x: -102, z: -155, yaw: Math.PI * 0.20 }
      ],
      red: [
        { x: 145, z: 145, yaw: -Math.PI * 0.75 },
        { x: 130, z: 158, yaw: -Math.PI * 0.75 },
        { x: 156, z: 128, yaw: -Math.PI * 0.75 },
        { x: 118, z: 145, yaw: -Math.PI * 0.78 },
        { x: 140, z: 115, yaw: -Math.PI * 0.72 },
        { x: 102, z: 155, yaw: -Math.PI * 0.80 }
      ],
      ffa: [
        { x: -145, z: -145, yaw: Math.PI * 0.25 },
        { x: 145, z: 145, yaw: -Math.PI * 0.75 },
        { x: -95, z: 85, yaw: Math.PI * 0.75 },
        { x: 95, z: -85, yaw: -Math.PI * 0.25 },
        { x: 0, z: -150, yaw: 0 },
        { x: 0, z: 150, yaw: Math.PI },
        { x: -155, z: 0, yaw: Math.PI * 0.5 },
        { x: 155, z: 0, yaw: -Math.PI * 0.5 }
      ]
    };

    // Push a sphere/cylinder out of buildings & playable boundary
    function resolveCollision(pos, radius, height, isAir) {
      var hit = false;
      var bound = worldHalf - 28;
      if (pos.x < -bound) { pos.x = -bound; hit = true; }
      if (pos.x > bound) { pos.x = bound; hit = true; }
      if (pos.z < -bound) { pos.z = -bound; hit = true; }
      if (pos.z > bound) { pos.z = bound; hit = true; }

      for (var i = 0; i < buildings.length; i++) {
        var b = buildings[i];
        if (pos.y > b.maxY + (isAir ? 2.2 : 1.0)) continue;
        if (pos.y + height < b.minY) continue;

        var closestX = Math3D.clamp(pos.x, b.minX, b.maxX);
        var closestZ = Math3D.clamp(pos.z, b.minZ, b.maxZ);
        var dx = pos.x - closestX;
        var dz = pos.z - closestZ;
        var distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          hit = true;
          if (isAir && pos.y > b.maxY - 2.6) {
            pos.y = b.maxY + 2.2;
          } else if (distSq > 1e-5) {
            var dist = Math.sqrt(distSq);
            var push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            // Inside AABB: push out along shallowest axis
            var penLeft = pos.x - b.minX;
            var penRight = b.maxX - pos.x;
            var penBack = pos.z - b.minZ;
            var penFront = b.maxZ - pos.z;
            var minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) pos.x = b.minX - radius;
            else if (minPen === penRight) pos.x = b.maxX + radius;
            else if (minPen === penBack) pos.z = b.minZ - radius;
            else pos.z = b.maxZ + radius;
          }
        }
      }

      // Live fuel tanks
      for (var j = 0; j < fuelTanks.length; j++) {
        var ft = fuelTanks[j];
        if (!ft.alive) continue;
        if (pos.y > ft.y + ft.height + 1.5) continue;
        var fdx = pos.x - ft.x;
        var fdz = pos.z - ft.z;
        var fDistSq = fdx * fdx + fdz * fdz;
        var minR = radius + ft.radius;
        if (fDistSq < minR * minR && fDistSq > 1e-5) {
          var fd = Math.sqrt(fDistSq);
          pos.x = ft.x + (fdx / fd) * minR;
          pos.z = ft.z + (fdz / fd) * minR;
          hit = true;
        }
      }

      return hit;
    }

    // Raycast against buildings + terrain heightfield
    function raycastWorld(origin, dir, maxDist) {
      var bestT = maxDist;
      var hitType = null;
      var hitObj = null;

      // 1. Building AABBs
      for (var i = 0; i < buildings.length; i++) {
        var b = buildings[i];
        var t = Math3D.rayIntersectsAABB(origin, dir, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ, bestT);
        if (t >= 0 && t < bestT) {
          bestT = t;
          hitType = 'building';
          hitObj = b;
        }
      }

      // 2. Fuel tanks
      var endPt = {
        x: origin.x + dir.x * bestT,
        y: origin.y + dir.y * bestT,
        z: origin.z + dir.z * bestT
      };
      for (var f = 0; f < fuelTanks.length; f++) {
        var ft = fuelTanks[f];
        if (!ft.alive) continue;
        var frac = Math3D.segmentIntersectsSphere(origin, endPt, { x: ft.x, y: ft.y + ft.height * 0.5, z: ft.z }, ft.radius + 0.6);
        if (frac >= 0) {
          var ftDist = frac * bestT;
          if (ftDist < bestT) {
            bestT = ftDist;
            hitType = 'fuel';
            hitObj = ft;
          }
        }
      }

      // 3. Raymarch terrain with adaptive step + binary refinement
      var step = 3.5;
      var prevT = 0;
      for (var d = step; d <= bestT; d += step) {
        var px = origin.x + dir.x * d;
        var py = origin.y + dir.y * d;
        var pz = origin.z + dir.z * d;
        var gh = getHeight(px, pz);
        if (py <= gh) {
          // Binary search refinement
          var lo = prevT;
          var hi = d;
          for (var iter = 0; iter < 5; iter++) {
            var mid = (lo + hi) * 0.5;
            var mx = origin.x + dir.x * mid;
            var my = origin.y + dir.y * mid;
            var mz = origin.z + dir.z * mid;
            if (my <= getHeight(mx, mz)) hi = mid;
            else lo = mid;
          }
          bestT = hi;
          hitType = 'terrain';
          hitObj = null;
          break;
        }
        prevT = d;
      }

      return {
        hit: hitType !== null,
        type: hitType,
        obj: hitObj,
        dist: bestT,
        point: {
          x: origin.x + dir.x * bestT,
          y: origin.y + dir.y * bestT,
          z: origin.z + dir.z * bestT
        }
      };
    }

    return {
      mapId: mapId,
      config: mapCfg,
      worldHalf: worldHalf,
      waterLevel: waterLevel,
      buildings: buildings,
      fuelTanks: fuelTanks,
      props: props,
      helipads: helipads,
      spawnPoints: spawnPoints,
      getHeight: getHeight,
      getNormal: getNormal,
      getSurfaceType: getSurfaceType,
      isOnRoad: isOnRoad,
      resolveCollision: resolveCollision,
      raycastWorld: raycastWorld
    };
  }

  var exported = {
    createTerrain: createTerrain
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Terrain = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
