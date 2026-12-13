(function (root) {
  'use strict';

  var Math3D = (typeof module !== 'undefined' && module.exports)
    ? require('./math3d.js')
    : root.IronSkies.Math3D;

  // Dynamic mesh accumulator producing WebGL1 typed arrays
  // Vertex layout: pos(3), norm(3), uv(2), color(4: r, g, b, specMetal)
  function createMeshBuilder() {
    var pos = [];
    var norm = [];
    var uv = [];
    var col = [];
    var idx = [];

    function pushVert(x, y, z, nx, ny, nz, u, v, r, g, b, m) {
      var i = pos.length / 3;
      pos.push(x, y, z);
      norm.push(nx, ny, nz);
      uv.push(u, v);
      col.push(r, g, b, m !== undefined ? m : 0.25);
      return i;
    }

    function addQuad(p0, p1, p2, p3, color, metal, uvScale) {
      var ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      var vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
      var nx = uy * vz - uz * vy;
      var ny = uz * vx - ux * vz;
      var nz = ux * vy - uy * vx;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;

      var s = uvScale || 0.25;
      var w = Math.sqrt(ux * ux + uy * uy + uz * uz) * s;
      var h = Math.sqrt(vx * vx + vy * vy + vz * vz) * s;
      var r = color[0], g = color[1], b = color[2];
      var m = metal !== undefined ? metal : 0.3;

      var i0 = pushVert(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0, r, g, b, m);
      var i1 = pushVert(p1[0], p1[1], p1[2], nx, ny, nz, w, 0, r, g, b, m);
      var i2 = pushVert(p2[0], p2[1], p2[2], nx, ny, nz, w, h, r, g, b, m);
      var i3 = pushVert(p3[0], p3[1], p3[2], nx, ny, nz, 0, h, r, g, b, m);
      idx.push(i0, i1, i2, i0, i2, i3);
    }

    function addTri(p0, p1, p2, color, metal) {
      var ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      var vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      var nx = uy * vz - uz * vy;
      var ny = uz * vx - ux * vz;
      var nz = ux * vy - uy * vx;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;
      var r = color[0], g = color[1], b = color[2];
      var m = metal !== undefined ? metal : 0.3;
      var i0 = pushVert(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0, r, g, b, m);
      var i1 = pushVert(p1[0], p1[1], p1[2], nx, ny, nz, 1, 0, r, g, b, m);
      var i2 = pushVert(p2[0], p2[1], p2[2], nx, ny, nz, 0.5, 1, r, g, b, m);
      idx.push(i0, i1, i2);
    }

    // Sloped trapezoidal prism: ideal for composite tank armor, turrets, stealth fuselages
    function addPrism(bMinX, bMaxX, bMinZ, bMaxZ, tMinX, tMaxX, tMinZ, tMaxZ, yBot, yTop, color, metal, uvScale) {
      var b0 = [bMinX, yBot, bMinZ];
      var b1 = [bMaxX, yBot, bMinZ];
      var b2 = [bMaxX, yBot, bMaxZ];
      var b3 = [bMinX, yBot, bMaxZ];

      var t0 = [tMinX, yTop, tMinZ];
      var t1 = [tMaxX, yTop, tMinZ];
      var t2 = [tMaxX, yTop, tMaxZ];
      var t3 = [tMinX, yTop, tMaxZ];

      // Top (+Y), Bottom (-Y), Front (+Z), Back (-Z), Right (+X), Left (-X)
      addQuad(t3, t2, t1, t0, color, metal, uvScale);
      addQuad(b0, b1, b2, b3, color, metal, uvScale);
      addQuad(b3, b2, t2, t3, color, metal, uvScale);
      addQuad(b1, b0, t0, t1, color, metal, uvScale);
      addQuad(b2, b1, t1, t2, color, metal, uvScale);
      addQuad(b0, b3, t3, t0, color, metal, uvScale);
    }

    function addBox(cx, cy, cz, w, h, d, color, metal, uvScale) {
      var hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      addPrism(
        cx - hw, cx + hw, cz - hd, cz + hd,
        cx - hw, cx + hw, cz - hd, cz + hd,
        cy - hh, cy + hh, color, metal, uvScale
      );
    }

    // Smooth cylinder along axis 'x', 'y', or 'z'
    function addCylinder(cx, cy, cz, r0, r1, len, axis, segs, color, metal) {
      var n = segs || 12;
      var half = len * 0.5;
      var r = color[0], g = color[1], b = color[2];
      var m = metal !== undefined ? metal : 0.45;
      var ring0 = [];
      var ring1 = [];

      for (var i = 0; i <= n; i++) {
        var ang = (i / n) * Math.PI * 2;
        var ca = Math.cos(ang), sa = Math.sin(ang);
        var u = i / n;
        var p0x, p0y, p0z, p1x, p1y, p1z, nx, ny, nz;
        if (axis === 'z') {
          p0x = cx + ca * r0; p0y = cy + sa * r0; p0z = cz - half;
          p1x = cx + ca * r1; p1y = cy + sa * r1; p1z = cz + half;
          nx = ca; ny = sa; nz = 0;
        } else if (axis === 'x') {
          p0x = cx - half; p0y = cy + sa * r0; p0z = cz + ca * r0;
          p1x = cx + half; p1y = cy + sa * r1; p1z = cz + ca * r1;
          nx = 0; ny = sa; nz = ca;
        } else {
          p0x = cx + ca * r0; p0y = cy - half; p0z = cz + sa * r0;
          p1x = cx + ca * r1; p1y = cy + half; p1z = cz + sa * r1;
          nx = ca; ny = 0; nz = sa;
        }
        ring0.push(pushVert(p0x, p0y, p0z, nx, ny, nz, u, 0, r, g, b, m));
        ring1.push(pushVert(p1x, p1y, p1z, nx, ny, nz, u, 1, r, g, b, m));
      }

      for (var j = 0; j < n; j++) {
        if (axis === 'y') {
          idx.push(ring0[j], ring1[j], ring1[j + 1]);
          idx.push(ring0[j], ring1[j + 1], ring0[j + 1]);
        } else {
          idx.push(ring0[j], ring0[j + 1], ring1[j + 1]);
          idx.push(ring0[j], ring1[j + 1], ring1[j]);
        }
      }

      // End caps
      if (r0 > 0.01) {
        var c0;
        if (axis === 'z') c0 = pushVert(cx, cy, cz - half, 0, 0, -1, 0.5, 0.5, r, g, b, m);
        else if (axis === 'x') c0 = pushVert(cx - half, cy, cz, -1, 0, 0, 0.5, 0.5, r, g, b, m);
        else c0 = pushVert(cx, cy - half, cz, 0, -1, 0, 0.5, 0.5, r, g, b, m);

        var cap0 = [];
        for (var k = 0; k <= n; k++) {
          var a0 = (k / n) * Math.PI * 2;
          var cA = Math.cos(a0), sA = Math.sin(a0);
          if (axis === 'z') cap0.push(pushVert(cx + cA * r0, cy + sA * r0, cz - half, 0, 0, -1, 0.5, 0.5, r, g, b, m));
          else if (axis === 'x') cap0.push(pushVert(cx - half, cy + sA * r0, cz + cA * r0, -1, 0, 0, 0.5, 0.5, r, g, b, m));
          else cap0.push(pushVert(cx + cA * r0, cy - half, cz + sA * r0, 0, -1, 0, 0.5, 0.5, r, g, b, m));
        }
        for (var k2 = 0; k2 < n; k2++) {
          if (axis === 'y') idx.push(c0, cap0[k2], cap0[k2 + 1]);
          else idx.push(c0, cap0[k2 + 1], cap0[k2]);
        }
      }

      if (r1 > 0.01) {
        var c1;
        if (axis === 'z') c1 = pushVert(cx, cy, cz + half, 0, 0, 1, 0.5, 0.5, r, g, b, m);
        else if (axis === 'x') c1 = pushVert(cx + half, cy, cz, 1, 0, 0, 0.5, 0.5, r, g, b, m);
        else c1 = pushVert(cx, cy + half, cz, 0, 1, 0, 0.5, 0.5, r, g, b, m);

        var cap1 = [];
        for (var k3 = 0; k3 <= n; k3++) {
          var a1 = (k3 / n) * Math.PI * 2;
          var cB = Math.cos(a1), sB = Math.sin(a1);
          if (axis === 'z') cap1.push(pushVert(cx + cB * r1, cy + sB * r1, cz + half, 0, 0, 1, 0.5, 0.5, r, g, b, m));
          else if (axis === 'x') cap1.push(pushVert(cx + half, cy + sB * r1, cz + cB * r1, 1, 0, 0, 0.5, 0.5, r, g, b, m));
          else cap1.push(pushVert(cx + cB * r1, cy + half, cz + sB * r1, 0, 1, 0, 0.5, 0.5, r, g, b, m));
        }
        for (var k4 = 0; k4 < n; k4++) {
          if (axis === 'y') idx.push(c1, cap1[k4 + 1], cap1[k4]);
          else idx.push(c1, cap1[k4], cap1[k4 + 1]);
        }
      }
    }

    function addCone(cx, cy, cz, radius, height, segs, color, metal) {
      addCylinder(cx, cy + height * 0.5, cz, radius, 0.01, height, 'y', segs || 8, color, metal);
    }

    function build() {
      var useUint32 = (pos.length / 3) > 65530;
      return {
        positions: new Float32Array(pos),
        normals: new Float32Array(norm),
        uvs: new Float32Array(uv),
        colors: new Float32Array(col),
        indices: useUint32 ? new Uint32Array(idx) : new Uint16Array(idx),
        vertexCount: pos.length / 3,
        indexCount: idx.length
      };
    }

    return {
      pushVert: pushVert,
      addQuad: addQuad,
      addTri: addTri,
      addPrism: addPrism,
      addBox: addBox,
      addCylinder: addCylinder,
      addCone: addCone,
      build: build
    };
  }

  // Build articulated Main Battle Tank (99A MBT) or Anti-Air Tank (Gepard SPAAG)
  function buildTankParts(variant) {
    var isAA = variant === 'tank_aa';
    var baseCol = isAA ? [0.36, 0.40, 0.35] : [0.35, 0.40, 0.29];
    var darkCol = isAA ? [0.22, 0.25, 0.23] : [0.22, 0.26, 0.19];
    var steelCol = [0.18, 0.19, 0.20];
    var trackCol = [0.11, 0.11, 0.12];
    var wheelCol = [0.24, 0.26, 0.22];
    var gunCol = [0.23, 0.25, 0.22];
    var headlightCol = [1.45, 1.35, 0.95];
    var taillightCol = [1.25, 0.18, 0.14];

    // 1. HULL & TRACKS
    var hull = createMeshBuilder();
    // Main lower armored tub
    hull.addPrism(-1.45, 1.45, -3.2, 3.1, -1.62, 1.62, -3.4, 2.7, 0.55, 1.35, baseCol, 0.42);
    // Sloped composite upper glacis deck
    hull.addPrism(-1.60, 1.60, -3.35, 2.75, -1.42, 1.42, -3.1, 1.65, 1.35, 1.72, baseCol, 0.48);
    // Front ERA reactive armor wedge blocks
    for (var f = -2; f <= 2; f++) {
      hull.addBox(f * 0.54, 1.46, 2.55, 0.46, 0.28, 0.62, darkCol, 0.52);
    }
    // Rear engine deck louvers & twin cylindrical auxiliary fuel drums
    hull.addBox(0, 1.75, -2.35, 2.1, 0.12, 1.35, steelCol, 0.6);
    hull.addBox(-0.6, 1.79, -2.35, 0.72, 0.08, 1.15, darkCol, 0.5);
    hull.addBox(0.6, 1.79, -2.35, 0.72, 0.08, 1.15, darkCol, 0.5);
    if (!isAA) {
      hull.addCylinder(-0.68, 1.42, -3.52, 0.28, 0.28, 1.05, 'x', 10, darkCol, 0.45);
      hull.addCylinder(0.68, 1.42, -3.52, 0.28, 0.28, 1.05, 'x', 10, darkCol, 0.45);
    }
    // Armored side skirts + ERA skirt tiles
    var sides = [-1, 1];
    for (var s = 0; s < 2; s++) {
      var sx = sides[s];
      // Track block
      hull.addPrism(
        sx * 1.66 - 0.38, sx * 1.66 + 0.38, -2.95, 2.95,
        sx * 1.66 - 0.40, sx * 1.66 + 0.40, -3.35, 3.32,
        0.04, 1.18, trackCol, 0.22
      );
      // Heavy armored side skirt covering top half of tracks
      hull.addBox(sx * 2.08, 1.15, 0.0, 0.16, 0.72, 6.45, baseCol, 0.44);
      // Segmented ERA side blocks
      for (var k = -3; k <= 3; k++) {
        hull.addBox(sx * 2.18, 1.18, k * 0.85, 0.10, 0.54, 0.72, darkCol, 0.50);
      }
      // 6 detailed road wheels + sprocket + idler
      for (var w = 0; w < 6; w++) {
        var wz = -2.35 + w * 0.94;
        hull.addCylinder(sx * 1.72, 0.46, wz, 0.41, 0.41, 0.74, 'x', 10, wheelCol, 0.35);
        hull.addCylinder(sx * 2.08, 0.46, wz, 0.18, 0.18, 0.14, 'x', 8, steelCol, 0.65);
      }
      // Drive sprocket & front idler higher up
      hull.addCylinder(sx * 1.72, 0.86, -3.12, 0.35, 0.35, 0.74, 'x', 10, steelCol, 0.5);
      hull.addCylinder(sx * 1.72, 0.86, 3.05, 0.35, 0.35, 0.74, 'x', 10, steelCol, 0.5);
      // Mudguards
      hull.addBox(sx * 1.72, 1.38, 3.22, 0.88, 0.14, 0.62, darkCol, 0.4);
      // Headlights & taillights
      hull.addBox(sx * 1.28, 1.54, 2.95, 0.26, 0.18, 0.16, headlightCol, 0.95);
      hull.addBox(sx * 1.32, 1.48, -3.38, 0.24, 0.14, 0.12, taillightCol, 0.90);
    }

    // 2. ROTATING TURRET (origin at turret ring pivot y = 1.72)
    var turret = createMeshBuilder();
    if (!isAA) {
      // 99A iconic arrowhead composite turret
      turret.addPrism(-1.42, 1.42, -2.05, 1.25, -1.18, 1.18, -1.85, 0.92, 0.0, 0.76, baseCol, 0.52);
      // Arrowhead angled front cheek armor wedges
      turret.addPrism(-1.35, 1.35, 0.85, 1.98, -0.82, 0.82, 0.85, 1.62, 0.05, 0.72, darkCol, 0.58);
      // Turret rear bustle ammo rack
      turret.addBox(0, 0.42, -2.28, 2.25, 0.52, 0.72, darkCol, 0.45);
      turret.addBox(0, 0.46, -2.72, 2.05, 0.38, 0.22, steelCol, 0.6);
      // Commander cupola & hatch + gunner sight box
      turret.addCylinder(-0.56, 0.90, -0.35, 0.40, 0.36, 0.30, 'y', 10, darkCol, 0.52);
      turret.addBox(0.58, 0.92, 0.45, 0.44, 0.34, 0.56, steelCol, 0.65);
      // Roof 12.7mm AA MG on cupola
      turret.addCylinder(-0.56, 1.18, 0.25, 0.05, 0.04, 1.35, 'z', 6, steelCol, 0.75);
      turret.addBox(-0.56, 1.12, -0.35, 0.20, 0.22, 0.46, steelCol, 0.65);
      // Smoke grenade discharger pods on both turret cheeks
      turret.addBox(-1.48, 0.48, 0.65, 0.24, 0.26, 0.46, steelCol, 0.62);
      turret.addBox(1.48, 0.48, 0.65, 0.24, 0.26, 0.46, steelCol, 0.62);
      // Whip radio antenna
      turret.addCylinder(0.95, 1.75, -1.65, 0.025, 0.015, 2.2, 'y', 5, steelCol, 0.7);
    } else {
      // Gepard SPAAG armored radar turret
      turret.addPrism(-1.32, 1.32, -1.75, 1.35, -1.16, 1.16, -1.55, 1.05, 0.0, 0.96, baseCol, 0.50);
      // Front tracking radar dish dome
      turret.addCylinder(0, 0.62, 1.48, 0.46, 0.36, 0.38, 'z', 10, [0.46, 0.48, 0.44], 0.55);
      // Rear search radar mast + parabolic bar
      turret.addCylinder(0, 1.25, -1.10, 0.18, 0.16, 0.62, 'y', 8, steelCol, 0.65);
      turret.addBox(0, 1.62, -1.10, 2.15, 0.44, 0.22, [0.44, 0.47, 0.45], 0.65);
      // Side 4-tube SAM missile launcher pod
      turret.addBox(1.45, 0.82, -0.55, 0.56, 0.56, 1.42, darkCol, 0.52);
      // Side gun pods
      turret.addBox(-1.52, 0.46, 0.22, 0.52, 0.54, 1.15, steelCol, 0.6);
      turret.addBox(1.52, 0.46, 0.22, 0.52, 0.54, 1.15, steelCol, 0.6);
    }

    // 3. ELEVATING GUN BARREL(S) (origin at mantlet pivot: y = 2.12, z = 0.85)
    var barrel = createMeshBuilder();
    if (!isAA) {
      // Heavy gun mantlet
      barrel.addBox(0, 0, 0.2, 0.92, 0.52, 0.85, darkCol, 0.55);
      // Main 120mm smoothbore gun tube
      barrel.addCylinder(0, 0, 2.45, 0.165, 0.135, 4.55, 'z', 12, gunCol, 0.72);
      // Bore evacuator (fume extractor bulge)
      barrel.addCylinder(0, 0, 2.05, 0.24, 0.24, 0.95, 'z', 12, darkCol, 0.68);
      // Muzzle reference collar & brake tip
      barrel.addCylinder(0, 0, 4.65, 0.175, 0.175, 0.34, 'z', 10, steelCol, 0.82);
    } else {
      // Twin 35mm Oerlikon barrels on left & right of turret
      var xs = [-1.52, 1.52];
      for (var b = 0; b < 2; b++) {
        var bx = xs[b];
        barrel.addCylinder(bx, 0, 1.75, 0.12, 0.085, 3.65, 'z', 10, steelCol, 0.78);
        barrel.addCylinder(bx, 0, 3.55, 0.125, 0.11, 0.36, 'z', 8, [0.14, 0.15, 0.16], 0.85);
        // Barrel cooling shroud
        barrel.addBox(bx, 0, 0.42, 0.32, 0.34, 1.05, darkCol, 0.55);
      }
    }

    return {
      hull: hull.build(),
      turret: turret.build(),
      barrel: barrel.build(),
      turretOffset: [0, 1.72, -0.10],
      barrelOffset: isAA ? [0, 0.46, 0.35] : [0, 0.40, 1.05]
    };
  }

  // Build articulated Attack Helicopter (WZ-10 or AH-64 Apache)
  function buildHeliParts(variant) {
    var isApache = variant === 'heli_apache';
    var bodyCol = isApache ? [0.29, 0.32, 0.26] : [0.22, 0.25, 0.24];
    var darkCol = isApache ? [0.19, 0.21, 0.18] : [0.14, 0.16, 0.16];
    var glassCol = [0.06, 0.12, 0.18];
    var steelCol = [0.17, 0.18, 0.20];
    var missileCol = [0.76, 0.78, 0.75];
    var tipCol = [0.85, 0.24, 0.18];

    // 1. FUSELAGE + STUB WINGS + WEAPON PODS + TAIL BOOM
    var fuse = createMeshBuilder();
    var fw = isApache ? 0.92 : 0.78;
    // Lower armored belly
    fuse.addPrism(-fw * 0.85, fw * 0.85, -2.6, 3.1, -fw, fw, -2.9, 3.6, -0.68, 0.18, bodyCol, 0.50);
    // Upper faceted spine
    fuse.addPrism(-fw, fw, -2.9, 2.9, -fw * 0.62, fw * 0.62, -2.6, 1.2, 0.18, 1.02, bodyCol, 0.52);
    // Pointed armored nose cone
    fuse.addPrism(-fw * 0.72, fw * 0.72, 3.1, 4.7, -0.36, 0.36, 3.0, 4.3, -0.46, 0.26, darkCol, 0.55);
    // Tandem stepped reflective armored cockpit canopy (shiny metallic glass!)
    fuse.addPrism(-fw * 0.66, fw * 0.66, 0.85, 3.45, -0.44, 0.44, 1.05, 2.75, 0.22, 1.08, glassCol, 0.95);
    // Cockpit frame strut divider
    fuse.addBox(0, 0.68, 2.15, fw * 1.15, 0.14, 0.14, darkCol, 0.5);

    // Side avionics sponsons (bigger on Apache)
    var sw = isApache ? 0.58 : 0.36;
    fuse.addBox(-(fw + sw * 0.45), -0.22, 0.85, sw, 0.46, 2.85, darkCol, 0.48);
    fuse.addBox((fw + sw * 0.45), -0.22, 0.85, sw, 0.46, 2.85, darkCol, 0.48);

    // Twin turbine engine nacelles with intake & exhaust nozzles
    var sides = [-1, 1];
    for (var s = 0; s < 2; s++) {
      var sx = sides[s];
      fuse.addCylinder(sx * (fw + 0.32), 0.58, -0.75, 0.40, 0.34, 2.85, 'z', 10, darkCol, 0.58);
      fuse.addCylinder(sx * (fw + 0.32), 0.58, -2.28, 0.24, 0.28, 0.45, 'z', 8, steelCol, 0.75);

      // Swept stub wings
      var wingSpan = isApache ? 2.55 : 2.25;
      fuse.addPrism(
        sx > 0 ? fw * 0.7 : -(fw * 0.7 + wingSpan),
        sx > 0 ? (fw * 0.7 + wingSpan) : -fw * 0.7,
        -0.75, 0.85,
        sx > 0 ? fw * 0.7 : -(fw * 0.7 + wingSpan * 0.94),
        sx > 0 ? (fw * 0.7 + wingSpan * 0.94) : -fw * 0.7,
        -0.55, 0.65,
        -0.08, 0.14, bodyCol, 0.52
      );

      // Outer pylon: 4-rail Hellfire/Blue-Arrow ATGM rack
      var pxOuter = sx * (fw + wingSpan * 0.72);
      fuse.addBox(pxOuter, -0.34, 0.12, 0.55, 0.46, 0.82, steelCol, 0.6);
      fuse.addCylinder(pxOuter - 0.16, -0.24, 0.22, 0.09, 0.09, 1.75, 'z', 6, missileCol, 0.5);
      fuse.addCylinder(pxOuter + 0.16, -0.24, 0.22, 0.09, 0.09, 1.75, 'z', 6, missileCol, 0.5);
      fuse.addCylinder(pxOuter - 0.16, -0.48, 0.22, 0.09, 0.09, 1.75, 'z', 6, missileCol, 0.5);
      fuse.addCylinder(pxOuter + 0.16, -0.48, 0.22, 0.09, 0.09, 1.75, 'z', 6, missileCol, 0.5);

      // Inner pylon: 19-tube Hydra rocket pod
      var pxInner = sx * (fw + wingSpan * 0.34);
      fuse.addCylinder(pxInner, -0.40, 0.15, 0.28, 0.28, 1.62, 'z', 10, darkCol, 0.62);
      fuse.addCylinder(pxInner, -0.40, 0.98, 0.24, 0.24, 0.08, 'z', 8, tipCol, 0.5);

      // Navigation wingtip lights (red port, green starboard)
      fuse.addBox(sx * (fw + wingSpan * 0.96), 0.04, 0.15, 0.16, 0.12, 0.22, sx < 0 ? [1.4, 0.2, 0.2] : [0.2, 1.4, 0.35], 0.95);

      // Landing gear struts + wheels
      fuse.addBox(sx * 1.15, -0.95, 1.35, 0.14, 0.72, 0.22, steelCol, 0.65);
      fuse.addCylinder(sx * 1.24, -1.28, 1.35, 0.32, 0.32, 0.24, 'x', 10, [0.10, 0.10, 0.11], 0.25);
    }

    // Tapered tail boom extending to -Z
    fuse.addPrism(-0.56, 0.56, -2.6, -2.5, -0.46, 0.46, -2.6, -2.5, -0.35, 0.72, bodyCol, 0.5);
    fuse.addPrism(-0.46, 0.46, -6.9, -2.5, -0.26, 0.26, -6.9, -2.5, -0.18, 0.62, bodyCol, 0.50);
    // Vertical tail fin
    fuse.addPrism(-0.14, 0.14, -7.55, -5.85, -0.09, 0.09, -7.95, -6.55, -0.15, 2.05, darkCol, 0.52);
    // Horizontal stabilizer tailplane
    fuse.addBox(0, 0.32, -6.65, 2.75, 0.12, 0.76, darkCol, 0.52);
    // Tail wheel
    fuse.addCylinder(0, -0.62, -6.85, 0.18, 0.18, 0.16, 'x', 8, [0.10, 0.10, 0.11], 0.25);

    // Rotor mast column
    fuse.addCylinder(0, 1.35, 0.0, 0.24, 0.20, 0.85, 'y', 10, steelCol, 0.72);

    // Apache Longbow mast-mounted fire control radar dome!
    if (isApache) {
      fuse.addCylinder(0, 2.22, 0.0, 0.68, 0.62, 0.42, 'y', 12, darkCol, 0.58);
    }

    // 2. MAIN ROTOR (origin at mast hub: [0, 1.80, 0])
    var mainRotor = createMeshBuilder();
    mainRotor.addCylinder(0, 0, 0, 0.38, 0.32, 0.28, 'y', 10, steelCol, 0.78);
    var bladeLen = isApache ? 6.4 : 6.0;
    // 4 swept airfoil blades
    mainRotor.addBox(0, 0.04, 0, bladeLen * 2, 0.06, 0.34, [0.14, 0.15, 0.16], 0.60);
    mainRotor.addBox(0, 0.04, 0, 0.34, 0.06, bladeLen * 2, [0.14, 0.15, 0.16], 0.60);
    // Yellow high-vis rotor tip markings!
    mainRotor.addBox(bladeLen - 0.35, 0.05, 0, 0.55, 0.07, 0.35, [0.92, 0.78, 0.18], 0.5);
    mainRotor.addBox(-(bladeLen - 0.35), 0.05, 0, 0.55, 0.07, 0.35, [0.92, 0.78, 0.18], 0.5);
    mainRotor.addBox(0, 0.05, bladeLen - 0.35, 0.35, 0.07, 0.55, [0.92, 0.78, 0.18], 0.5);
    mainRotor.addBox(0, 0.05, -(bladeLen - 0.35), 0.35, 0.07, 0.55, [0.92, 0.78, 0.18], 0.5);

    // 3. TAIL ROTOR (origin at [-0.26, 1.45, -7.2])
    var tailRotor = createMeshBuilder();
    tailRotor.addCylinder(0, 0, 0, 0.14, 0.14, 0.22, 'x', 8, steelCol, 0.75);
    tailRotor.addBox(-0.08, 0, 0, 0.05, 2.35, 0.18, [0.15, 0.16, 0.17], 0.6);
    tailRotor.addBox(-0.08, 0, 0, 0.05, 0.18, 2.35, [0.15, 0.16, 0.17], 0.6);

    // 4. NOSE CHIN TURRET & 30mm CHAIN GUN (origin at [0, -0.58, 3.35])
    var chinTurret = createMeshBuilder();
    chinTurret.addBox(0, 0.12, 0.35, 0.56, 0.42, 0.68, steelCol, 0.65);
    // FLIR lens
    chinTurret.addCylinder(0, 0.14, 0.72, 0.16, 0.16, 0.14, 'z', 8, [0.10, 0.22, 0.32], 0.95);
    // 30mm chain gun barrel
    chinTurret.addCylinder(0, -0.18, 0.95, 0.065, 0.055, 2.1, 'z', 8, [0.18, 0.19, 0.20], 0.80);

    return {
      fuselage: fuse.build(),
      mainRotor: mainRotor.build(),
      tailRotor: tailRotor.build(),
      chinTurret: chinTurret.build(),
      mainRotorOffset: [0, 1.80, 0],
      tailRotorOffset: [-0.26, 1.45, -7.2],
      chinOffset: [0, -0.58, 3.35]
    };
  }

  // Build high-resolution 3D Terrain Heightmap Mesh (96x96 = 18,432 triangles)
  function buildTerrainMesh(terrain) {
    var segs = 96;
    var extent = terrain.worldHalf + 35;
    var step = (extent * 2) / segs;
    var cfg = terrain.config;
    var vertCount = (segs + 1) * (segs + 1);

    var pos = new Float32Array(vertCount * 3);
    var norm = new Float32Array(vertCount * 3);
    var uv = new Float32Array(vertCount * 2);
    var col = new Float32Array(vertCount * 4);
    var idx = new Uint16Array(segs * segs * 6);

    var vi = 0;
    for (var gz = 0; gz <= segs; gz++) {
      var wz = -extent + gz * step;
      for (var gx = 0; gx <= segs; gx++) {
        var wx = -extent + gx * step;
        var wy = terrain.getHeight(wx, wz);
        var n = terrain.getNormal(wx, wz);
        var surf = terrain.getSurfaceType(wx, wz, wy, n.y);

        var r, g, b, metal;
        if (surf === 'road') {
          r = cfg.roadColor[0]; g = cfg.roadColor[1]; b = cfg.roadColor[2];
          metal = 0.28;
          // Crisp painted dashed yellow/white road & runway markings!
          var dDiag = Math.abs(wx - wz) * 0.707;
          if (dDiag < 0.75 && (Math.floor((wx + wz) * 0.12) & 1) === 0) {
            r = 0.85; g = 0.78; b = 0.42;
          }
          // Airbase runway stripes
          if ((Math.abs(wx + 145) < 32 && Math.abs(wz + 145) < 1.2) ||
              (Math.abs(wx - 145) < 32 && Math.abs(wz - 145) < 1.2)) {
            r = 0.86; g = 0.88; b = 0.90;
          }
        } else if (surf === 'rock') {
          r = cfg.rockColor[0]; g = cfg.rockColor[1]; b = cfg.rockColor[2];
          metal = 0.14;
        } else if (surf === 'grass') {
          r = cfg.grassColor[0]; g = cfg.grassColor[1]; b = cfg.grassColor[2];
          metal = 0.10;
        } else if (surf === 'shore') {
          r = cfg.sandColor[0] * 0.65; g = cfg.sandColor[1] * 0.65; b = cfg.sandColor[2] * 0.62;
          metal = 0.32;
        } else {
          r = cfg.sandColor[0]; g = cfg.sandColor[1]; b = cfg.sandColor[2];
          metal = 0.12;
        }

        // Subtle height & micro tonal variation for realism
        var tone = 0.92 + 0.14 * Math.sin(wx * 0.045) * Math.cos(wz * 0.045);
        if (wy > 22) tone *= 0.88;

        pos[vi * 3] = wx;
        pos[vi * 3 + 1] = wy;
        pos[vi * 3 + 2] = wz;

        norm[vi * 3] = n.x;
        norm[vi * 3 + 1] = n.y;
        norm[vi * 3 + 2] = n.z;

        uv[vi * 2] = wx * 0.06;
        uv[vi * 2 + 1] = wz * 0.06;

        col[vi * 4] = Math3D.clamp(r * tone, 0, 1);
        col[vi * 4 + 1] = Math3D.clamp(g * tone, 0, 1);
        col[vi * 4 + 2] = Math3D.clamp(b * tone, 0, 1);
        col[vi * 4 + 3] = metal;
        vi++;
      }
    }

    var ii = 0;
    var row = segs + 1;
    for (var z = 0; z < segs; z++) {
      for (var x = 0; x < segs; x++) {
        var a = z * row + x;
        var b2 = a + 1;
        var c = a + row;
        var d = c + 1;
        idx[ii++] = a; idx[ii++] = c; idx[ii++] = b2;
        idx[ii++] = b2; idx[ii++] = c; idx[ii++] = d;
      }
    }

    return {
      positions: pos,
      normals: norm,
      uvs: uv,
      colors: col,
      indices: idx,
      vertexCount: vertCount,
      indexCount: idx.length
    };
  }

  // Build static buildings, hangars, helipads, towers, trees, and rocks
  function buildStructuresMesh(terrain) {
    var mb = createMeshBuilder();
    var roofCol = [0.32, 0.34, 0.36];
    var darkDoor = [0.10, 0.11, 0.13];
    var winCol = [0.14, 0.24, 0.34];
    var accentYellow = [0.88, 0.72, 0.20];

    for (var i = 0; i < terrain.buildings.length; i++) {
      var b = terrain.buildings[i];
      var cy = b.y + b.h * 0.5;

      if (b.kind === 'hangar') {
        // Military aircraft hangar with beveled roof & recessed dark bay entrance
        mb.addBox(b.x, b.y + b.h * 0.38, b.z, b.w, b.h * 0.76, b.d, b.color, 0.35, 0.12);
        mb.addPrism(
          b.x - b.w * 0.52, b.x + b.w * 0.52, b.z - b.d * 0.52, b.z + b.d * 0.52,
          b.x - b.w * 0.32, b.x + b.w * 0.32, b.z - b.d * 0.52, b.z + b.d * 0.52,
          b.y + b.h * 0.76, b.y + b.h * 1.05, roofCol, 0.45, 0.12
        );
        // Dark hangar door facing inward
        var doorX = b.x < 0 ? b.x + b.w * 0.505 : b.x - b.w * 0.505;
        mb.addBox(doorX, b.y + b.h * 0.34, b.z, 0.35, b.h * 0.62, b.d * 0.68, darkDoor, 0.25);
        // Yellow warning strip above hangar door
        mb.addBox(doorX, b.y + b.h * 0.69, b.z, 0.40, 0.45, b.d * 0.74, accentYellow, 0.4);
      } else if (b.kind === 'tower' || b.kind === 'radar_tower') {
        // Air traffic / radar control tower
        mb.addPrism(
          b.x - b.w * 0.5, b.x + b.w * 0.5, b.z - b.d * 0.5, b.z + b.d * 0.5,
          b.x - b.w * 0.36, b.x + b.w * 0.36, b.z - b.d * 0.36, b.z + b.d * 0.36,
          b.y, b.y + b.h * 0.78, b.color, 0.28, 0.14
        );
        // Glass observation cab
        mb.addBox(b.x, b.y + b.h * 0.87, b.z, b.w * 0.98, b.h * 0.16, b.d * 0.98, winCol, 0.92, 0.2);
        // Overhanging roof slab + antenna mast
        mb.addBox(b.x, b.y + b.h * 0.97, b.z, b.w * 1.12, b.h * 0.06, b.d * 1.12, roofCol, 0.45);
      } else if (b.kind === 'bunker') {
        // Sloped concrete pillbox bunker with dark firing slit
        mb.addPrism(
          b.x - b.w * 0.52, b.x + b.w * 0.52, b.z - b.d * 0.52, b.z + b.d * 0.52,
          b.x - b.w * 0.42, b.x + b.w * 0.42, b.z - b.d * 0.42, b.z + b.d * 0.42,
          b.y, b.y + b.h, b.color, 0.18, 0.16
        );
        mb.addBox(b.x, b.y + b.h * 0.65, b.z, b.w * 0.96, 1.1, b.d * 0.96, darkDoor, 0.2);
        mb.addBox(b.x, b.y + b.h + 0.35, b.z, b.w * 0.90, 0.75, b.d * 0.90, roofCol, 0.22);
      } else if (b.kind === 'container') {
        mb.addBox(b.x, cy, b.z, b.w, b.h, b.d, b.color, 0.48, 0.25);
        mb.addBox(b.x, b.y + b.h + 0.1, b.z, b.w * 0.96, 0.2, b.d * 0.96, roofCol, 0.4);
      } else {
        // Multi-story urban office / warehouse with window bands & rooftop parapet
        mb.addBox(b.x, cy, b.z, b.w, b.h, b.d, b.color, 0.22, 0.14);
        mb.addBox(b.x, b.y + b.h + 0.3, b.z, b.w * 1.03, 0.65, b.d * 1.03, roofCol, 0.30);
        // Recessed horizontal window ribbons per floor
        var floors = Math.max(1, Math.floor(b.h / 4.2));
        for (var fl = 0; fl < floors; fl++) {
          var fy = b.y + 2.4 + fl * 3.8;
          if (fy < b.y + b.h - 1.2) {
            mb.addBox(b.x, fy, b.z, b.w + 0.16, 1.35, b.d * 0.84, winCol, 0.85);
            mb.addBox(b.x, fy, b.z, b.w * 0.84, 1.35, b.d + 0.16, winCol, 0.85);
          }
        }
        // Rooftop HVAC unit
        mb.addBox(b.x - b.w * 0.2, b.y + b.h + 1.1, b.z + b.d * 0.15, 2.8, 1.3, 2.2, [0.42, 0.44, 0.46], 0.4);
      }
    }

    // Helipad concrete pads + bold yellow "H" markings
    for (var h = 0; h < terrain.helipads.length; h++) {
      var hp = terrain.helipads[h];
      var hy = terrain.getHeight(hp.x, hp.z) + 0.08;
      var ringCol = hp.team === 'blue' ? [0.22, 0.68, 0.95] : hp.team === 'red' ? [0.92, 0.26, 0.32] : accentYellow;
      mb.addCylinder(hp.x, hy, hp.z, 11.5, 11.5, 0.25, 'y', 16, [0.24, 0.26, 0.28], 0.30);
      // H bars
      mb.addBox(hp.x - 3.2, hy + 0.16, hp.z, 1.2, 0.08, 8.2, ringCol, 0.45);
      mb.addBox(hp.x + 3.2, hy + 0.16, hp.z, 1.2, 0.08, 8.2, ringCol, 0.45);
      mb.addBox(hp.x, hy + 0.16, hp.z, 7.2, 0.08, 1.3, ringCol, 0.45);
    }

    // Trees & Desert Boulders
    var trunkCol = [0.30, 0.22, 0.14];
    var leafCol1 = terrain.mapId === 'harbor' ? [0.16, 0.32, 0.19] : [0.22, 0.34, 0.18];
    var leafCol2 = terrain.mapId === 'harbor' ? [0.20, 0.38, 0.23] : [0.28, 0.40, 0.22];
    var rockCol = terrain.config.rockColor;

    for (var p = 0; p < terrain.props.length; p++) {
      var pr = terrain.props[p];
      var sc = pr.scale;
      if (pr.kind === 'tree') {
        mb.addCylinder(pr.x, pr.y + 1.8 * sc, pr.z, 0.42 * sc, 0.26 * sc, 3.8 * sc, 'y', 6, trunkCol, 0.08);
        mb.addCone(pr.x, pr.y + 2.6 * sc, pr.z, 2.7 * sc, 4.6 * sc, 7, leafCol1, 0.08);
        mb.addCone(pr.x, pr.y + 5.2 * sc, pr.z, 2.1 * sc, 4.2 * sc, 7, leafCol2, 0.08);
        mb.addCone(pr.x, pr.y + 7.6 * sc, pr.z, 1.35 * sc, 3.2 * sc, 6, leafCol1, 0.08);
      } else {
        mb.addPrism(
          pr.x - 1.5 * sc, pr.x + 1.5 * sc, pr.z - 1.3 * sc, pr.z + 1.3 * sc,
          pr.x - 0.8 * sc, pr.x + 1.0 * sc, pr.z - 0.9 * sc, pr.z + 0.7 * sc,
          pr.y - 0.3, pr.y + 1.6 * sc, rockCol, 0.14, 0.22
        );
      }
    }

    return mb.build();
  }

  // Explosive Red Military Fuel Tank mesh (reusable instanced via model matrix)
  function buildFuelTankMesh() {
    var mb = createMeshBuilder();
    mb.addCylinder(0, 3.0, 0, 2.6, 2.6, 5.6, 'y', 12, [0.78, 0.18, 0.16], 0.55);
    mb.addCylinder(0, 3.0, 0, 2.66, 2.66, 0.9, 'y', 12, [0.92, 0.88, 0.82], 0.45);
    mb.addCylinder(0, 5.95, 0, 2.55, 1.4, 0.55, 'y', 12, [0.58, 0.14, 0.13], 0.55);
    mb.addBox(0, 0.22, 0, 5.8, 0.44, 5.8, [0.28, 0.30, 0.32], 0.35);
    return mb.build();
  }

  // Spinning Radar Dish (mounted atop control & radar towers)
  function buildRadarDishMesh() {
    var mb = createMeshBuilder();
    mb.addCylinder(0, 0.8, 0, 0.35, 0.28, 1.6, 'y', 8, [0.32, 0.34, 0.36], 0.6);
    mb.addBox(0, 2.1, 0, 6.2, 1.35, 0.35, [0.78, 0.80, 0.82], 0.65);
    mb.addBox(-2.9, 2.1, 0.22, 0.5, 1.35, 0.32, [0.88, 0.26, 0.22], 0.55);
    mb.addBox(2.9, 2.1, 0.22, 0.5, 1.35, 0.32, [0.88, 0.26, 0.22], 0.55);
    return mb.build();
  }

  // Supply Drop Crate (Repair + Ammo)
  function buildSupplyCrateMesh() {
    var mb = createMeshBuilder();
    mb.addBox(0, 1.1, 0, 2.6, 2.1, 2.6, [0.22, 0.38, 0.26], 0.35);
    mb.addBox(0, 1.15, 0, 2.72, 0.45, 1.15, [0.24, 0.92, 0.62], 0.85);
    mb.addBox(0, 1.15, 0, 1.15, 0.45, 2.72, [0.24, 0.92, 0.62], 0.85);
    mb.addBox(0, 2.25, 0, 1.35, 0.16, 0.42, [0.95, 0.98, 1.0], 0.9);
    mb.addBox(0, 2.25, 0, 0.42, 0.16, 1.35, [0.95, 0.98, 1.0], 0.9);
    return mb.build();
  }

  // Water Surface Mesh
  function buildWaterMesh(terrain) {
    var segs = 32;
    var extent = terrain.worldHalf + 25;
    var step = (extent * 2) / segs;
    var y = terrain.waterLevel;
    var vertCount = (segs + 1) * (segs + 1);
    var pos = new Float32Array(vertCount * 3);
    var uv = new Float32Array(vertCount * 2);
    var idx = new Uint16Array(segs * segs * 6);

    var vi = 0;
    for (var gz = 0; gz <= segs; gz++) {
      var wz = -extent + gz * step;
      for (var gx = 0; gx <= segs; gx++) {
        var wx = -extent + gx * step;
        pos[vi * 3] = wx;
        pos[vi * 3 + 1] = y;
        pos[vi * 3 + 2] = wz;
        uv[vi * 2] = wx * 0.04;
        uv[vi * 2 + 1] = wz * 0.04;
        vi++;
      }
    }

    var ii = 0;
    var row = segs + 1;
    for (var z = 0; z < segs; z++) {
      for (var x = 0; x < segs; x++) {
        var a = z * row + x;
        var b = a + 1;
        var c = a + row;
        var d = c + 1;
        idx[ii++] = a; idx[ii++] = c; idx[ii++] = b;
        idx[ii++] = b; idx[ii++] = c; idx[ii++] = d;
      }
    }
    return { positions: pos, uvs: uv, indices: idx, indexCount: idx.length };
  }

  // Procedural RGBA Texture Generators (Uint8Array - 100% DOM-free, WeChat WebGL compatible!)
  function createDetailTextureData(size, seed) {
    var rand = Math3D.createPRNG(seed || 42);
    var data = new Uint8Array(size * size * 4);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var idx = (y * size + x) * 4;
        // Multi-scale crisp grain & subtle military grit
        var n1 = rand();
        var wave = Math.sin(x * 0.14 + Math.sin(y * 0.08) * 2.0) * 0.5 + 0.5;
        var v = Math.floor(Math3D.clamp((0.84 + (n1 - 0.5) * 0.24 + (wave - 0.5) * 0.12) * 255, 160, 255));
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    return { width: size, height: size, data: data };
  }

  function createArmorTextureData(size) {
    var rand = Math3D.createPRNG(909);
    var data = new Uint8Array(size * size * 4);
    var tile = 64;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var idx = (y * size + x) * 4;
        var lx = x % tile;
        var ly = y % tile;
        var v = 232 + Math.floor((rand() - 0.5) * 20);
        // Subtle panel seam lines
        if (lx === 0 || ly === 0) v = 162;
        else if (lx === 1 || ly === 1) v = 248;
        // Corner rivets
        var rx = Math.min(lx, tile - 1 - lx);
        var ry = Math.min(ly, tile - 1 - ly);
        if (rx >= 4 && rx <= 6 && ry >= 4 && ry <= 6) v = 188;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    return { width: size, height: size, data: data };
  }

  // 2x2 Procedural Particle Sprite Atlas:
  // (0,0) Soft Volumetric Smoke Puff
  // (1,0) Blazing Fire/Explosion Glow Core
  // (0,1) Crisp Expanding Shockwave Ring
  // (1,1) Bright Tracer / Flare Star Glow
  function createParticleAtlasData(size) {
    var data = new Uint8Array(size * size * 4);
    var half = size / 2;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var qx = x >= half ? 1 : 0;
        var qy = y >= half ? 1 : 0;
        var u = ((x % half) + 0.5) / half * 2 - 1;
        var v = ((y % half) + 0.5) / half * 2 - 1;
        var r = Math.sqrt(u * u + v * v);
        var idx = (y * size + x) * 4;
        var lum = 1.0;
        var alpha = 0.0;

        if (qx === 0 && qy === 0) {
          // Soft fluffy smoke puff with subtle billow modulation
          var ang = Math.atan2(v, u);
          var edge = 0.88 + 0.10 * Math.sin(ang * 5) * Math.cos(ang * 3);
          var t = Math3D.clamp(1 - r / edge, 0, 1);
          alpha = t * t * (3 - 2 * t);
          lum = 0.72 + 0.28 * t;
        } else if (qx === 1 && qy === 0) {
          // Blazing fire/muzzle glow core
          var f = Math3D.clamp(1 - r, 0, 1);
          alpha = Math.pow(f, 1.55);
          lum = 0.8 + 0.2 * f;
        } else if (qx === 0 && qy === 1) {
          // Expanding shockwave ring
          var ringDist = Math.abs(r - 0.72);
          alpha = Math3D.clamp(1 - ringDist / 0.20, 0, 1);
          alpha = alpha * alpha;
          lum = 1.0;
        } else {
          // Flare / Star glow
          var core = Math.pow(Math3D.clamp(1 - r, 0, 1), 2.4);
          var cross = Math.exp(-Math.abs(u) * 14) * Math.exp(-r * 2.5) +
                      Math.exp(-Math.abs(v) * 14) * Math.exp(-r * 2.5);
          alpha = Math3D.clamp(core + cross * 0.75, 0, 1);
          lum = 1.0;
        }

        var c = Math.floor(Math3D.clamp(lum * 255, 0, 255));
        data[idx] = c;
        data[idx + 1] = c;
        data[idx + 2] = c;
        data[idx + 3] = Math.floor(Math3D.clamp(alpha * 255, 0, 255));
      }
    }
    return { width: size, height: size, data: data };
  }

  var exported = {
    createMeshBuilder: createMeshBuilder,
    buildTankParts: buildTankParts,
    buildHeliParts: buildHeliParts,
    buildTerrainMesh: buildTerrainMesh,
    buildStructuresMesh: buildStructuresMesh,
    buildFuelTankMesh: buildFuelTankMesh,
    buildRadarDishMesh: buildRadarDishMesh,
    buildSupplyCrateMesh: buildSupplyCrateMesh,
    buildWaterMesh: buildWaterMesh,
    createDetailTextureData: createDetailTextureData,
    createArmorTextureData: createArmorTextureData,
    createParticleAtlasData: createParticleAtlasData
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.MeshBuilder = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
