(function (root) {
  'use strict';

  var DEG2RAD = Math.PI / 180;
  var RAD2DEG = 180 / Math.PI;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function lerpAngle(a, b, t) {
    return wrapAngle(a + wrapAngle(b - a) * t);
  }

  function moveTowardsAngle(cur, target, maxDelta) {
    var diff = wrapAngle(target - cur);
    if (Math.abs(diff) <= maxDelta) return wrapAngle(target);
    return wrapAngle(cur + (diff > 0 ? maxDelta : -maxDelta));
  }

  function vec3(x, y, z) {
    return { x: x || 0, y: y || 0, z: z || 0 };
  }

  function v3Add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
  }

  function v3Sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }

  function v3Scale(a, s) {
    return { x: a.x * s, y: a.y * s, z: a.z * s };
  }

  function v3Dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  function v3Cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }

  function v3LenSq(a) {
    return a.x * a.x + a.y * a.y + a.z * a.z;
  }

  function v3Len(a) {
    return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  }

  function v3Dist(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    var dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function v3DistSq(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    var dz = a.z - b.z;
    return dx * dx + dy * dy + dz * dz;
  }

  function v3Norm(a) {
    var len = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    if (len < 1e-6) return { x: 0, y: 1, z: 0 };
    var inv = 1 / len;
    return { x: a.x * inv, y: a.y * inv, z: a.z * inv };
  }

  function v3Lerp(a, b, t) {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t
    };
  }

  // Forward unit vector given yaw (around Y, 0 = -Z? Convention: yaw=0 faces +Z, pitch>0 aims UP)
  // Let's standardize across the entire engine:
  // Right-handed Y-up:
  //   yaw = 0 -> forward = (0, 0, 1)
  //   yaw increases counter-clockwise when viewed from +Y:
  //   forward = (sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch))
  //   right   = (-cos(yaw), 0, sin(yaw))  (Wait: cross(up, forward) = (cos(yaw), 0, -sin(yaw)) is LEFT in RH,
  //                                        cross(forward, up) = (-cos(yaw), 0, sin(yaw)) is RIGHT in RH!)
  function forwardFromYawPitch(yaw, pitch) {
    var cp = Math.cos(pitch || 0);
    return {
      x: Math.sin(yaw) * cp,
      y: Math.sin(pitch || 0),
      z: Math.cos(yaw) * cp
    };
  }

  function rightFromYaw(yaw) {
    // cross(forward, up(0,1,0)) = (sin(y), 0, cos(y)) x (0, 1, 0) = (-cos(y), 0, sin(y))
    return {
      x: -Math.cos(yaw),
      y: 0,
      z: Math.sin(yaw)
    };
  }

  // Column-major 4x4 Matrix (WebGL standard)
  function mat4Create() {
    var out = new Float32Array(16);
    out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
    return out;
  }

  function mat4Identity(out) {
    out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = 1; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = 1; out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  }

  function mat4Copy(out, a) {
    for (var i = 0; i < 16; i++) out[i] = a[i];
    return out;
  }

  function mat4Multiply(out, a, b) {
    var a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    var a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    var a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    var a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    var b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  }

  function mat4Translate(out, a, x, y, z) {
    if (out !== a) mat4Copy(out, a);
    out[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
    out[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
    out[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
    out[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
    return out;
  }

  function mat4Scale(out, a, x, y, z) {
    out[0] = a[0] * x; out[1] = a[1] * x; out[2] = a[2] * x; out[3] = a[3] * x;
    out[4] = a[4] * y; out[5] = a[5] * y; out[6] = a[6] * y; out[7] = a[7] * y;
    out[8] = a[8] * z; out[9] = a[9] * z; out[10] = a[10] * z; out[11] = a[11] * z;
    out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
    return out;
  }

  function mat4RotateX(out, a, rad) {
    var s = Math.sin(rad), c = Math.cos(rad);
    var a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    var a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    if (out !== a) {
      out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = a[3];
      out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
    }
    out[4] = a10 * c + a20 * s;
    out[5] = a11 * c + a21 * s;
    out[6] = a12 * c + a22 * s;
    out[7] = a13 * c + a23 * s;
    out[8] = a20 * c - a10 * s;
    out[9] = a21 * c - a11 * s;
    out[10] = a22 * c - a12 * s;
    out[11] = a23 * c - a13 * s;
    return out;
  }

  function mat4RotateY(out, a, rad) {
    var s = Math.sin(rad), c = Math.cos(rad);
    var a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    var a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    if (out !== a) {
      out[4] = a[4]; out[5] = a[5]; out[6] = a[6]; out[7] = a[7];
      out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
    }
    out[0] = a00 * c - a20 * s;
    out[1] = a01 * c - a21 * s;
    out[2] = a02 * c - a22 * s;
    out[3] = a03 * c - a23 * s;
    out[8] = a00 * s + a20 * c;
    out[9] = a01 * s + a21 * c;
    out[10] = a02 * s + a22 * c;
    out[11] = a03 * s + a23 * c;
    return out;
  }

  function mat4RotateZ(out, a, rad) {
    var s = Math.sin(rad), c = Math.cos(rad);
    var a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    var a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    if (out !== a) {
      out[8] = a[8]; out[9] = a[9]; out[10] = a[10]; out[11] = a[11];
      out[12] = a[12]; out[13] = a[13]; out[14] = a[14]; out[15] = a[15];
    }
    out[0] = a00 * c + a10 * s;
    out[1] = a01 * c + a11 * s;
    out[2] = a02 * c + a12 * s;
    out[3] = a03 * c + a13 * s;
    out[4] = a10 * c - a00 * s;
    out[5] = a11 * c - a01 * s;
    out[6] = a12 * c - a02 * s;
    out[7] = a13 * c - a03 * s;
    return out;
  }

  // Compose model matrix from pos + yaw(Y) + pitch(X, negative lifts +Z nose up!) + roll(Z)
  // Note: around X axis, rotating (0,0,1) by angle -pitch gives (0, sin(pitch), cos(pitch)),
  // so positive pitch tilts nose (+Z) UP!
  function mat4FromYawPitchRoll(out, x, y, z, yaw, pitch, roll, sx, sy, sz) {
    mat4Identity(out);
    mat4Translate(out, out, x, y, z);
    if (yaw) mat4RotateY(out, out, yaw);
    if (pitch) mat4RotateX(out, out, -pitch);
    if (roll) mat4RotateZ(out, out, roll);
    if (sx !== undefined && (sx !== 1 || sy !== 1 || sz !== 1)) {
      mat4Scale(out, out, sx, sy !== undefined ? sy : sx, sz !== undefined ? sz : sx);
    }
    return out;
  }

  function mat4Perspective(out, fovyRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovyRad * 0.5);
    var nf = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = (2 * far * near) * nf; out[15] = 0;
    return out;
  }

  function mat4Ortho(out, left, right, bottom, top, near, far) {
    var lr = 1 / (left - right);
    var bt = 1 / (bottom - top);
    var nf = 1 / (near - far);
    out[0] = -2 * lr; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = -2 * bt; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = 2 * nf; out[11] = 0;
    out[12] = (left + right) * lr;
    out[13] = (top + bottom) * bt;
    out[14] = (far + near) * nf;
    out[15] = 1;
    return out;
  }

  function mat4LookAt(out, eye, center, up) {
    var zx = eye.x - center.x;
    var zy = eye.y - center.y;
    var zz = eye.z - center.z;
    var zlen = Math.sqrt(zx * zx + zy * zy + zz * zz);
    if (zlen < 1e-6) {
      zz = 1;
    } else {
      zx /= zlen; zy /= zlen; zz /= zlen;
    }

    var xx = up.y * zz - up.z * zy;
    var xy = up.z * zx - up.x * zz;
    var xz = up.x * zy - up.y * zx;
    var xlen = Math.sqrt(xx * xx + xy * xy + xz * xz);
    if (xlen < 1e-6) {
      xx = 1; xy = 0; xz = 0;
    } else {
      xx /= xlen; xy /= xlen; xz /= xlen;
    }

    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye.x + xy * eye.y + xz * eye.z);
    out[13] = -(yx * eye.x + yy * eye.y + yz * eye.z);
    out[14] = -(zx * eye.x + zy * eye.y + zz * eye.z);
    out[15] = 1;
    return out;
  }

  // Transform a 3D point by a 4x4 matrix
  function mat4TransformPoint(m, p) {
    var x = p.x, y = p.y, z = p.z;
    var w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (Math.abs(w) < 1e-6) w = 1;
    return {
      x: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
      y: (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
      z: (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
      w: w
    };
  }

  // Project 3D world coordinate into screen pixels [0..screenW, 0..screenH]
  function projectToScreen(vpMatrix, worldPos, screenW, screenH) {
    var x = worldPos.x, y = worldPos.y, z = worldPos.z;
    var cx = vpMatrix[0] * x + vpMatrix[4] * y + vpMatrix[8] * z + vpMatrix[12];
    var cy = vpMatrix[1] * x + vpMatrix[5] * y + vpMatrix[9] * z + vpMatrix[13];
    var cz = vpMatrix[2] * x + vpMatrix[6] * y + vpMatrix[10] * z + vpMatrix[14];
    var cw = vpMatrix[3] * x + vpMatrix[7] * y + vpMatrix[11] * z + vpMatrix[15];

    var behind = cw <= 0.05;
    var invW = 1 / Math.max(0.05, Math.abs(cw));
    var ndcX = cx * invW;
    var ndcY = cy * invW;
    var ndcZ = cz * invW;

    if (behind) {
      ndcX = -ndcX;
      ndcY = -ndcY;
    }

    var sx = (ndcX * 0.5 + 0.5) * screenW;
    var sy = (0.5 - ndcY * 0.5) * screenH;
    var inFront = !behind && ndcZ >= -1 && ndcZ <= 1;
    var onScreen = inFront && sx >= 0 && sx <= screenW && sy >= 0 && sy <= screenH;

    return {
      x: sx,
      y: sy,
      ndcX: ndcX,
      ndcY: ndcY,
      depth: cw,
      behind: behind,
      inFront: inFront,
      onScreen: onScreen
    };
  }

  // Ray vs AABB intersection (returns t >= 0 or -1)
  function rayIntersectsAABB(origin, dir, minX, minY, minZ, maxX, maxY, maxZ, maxDist) {
    var tmin = 0;
    var tmax = maxDist !== undefined ? maxDist : 1e9;

    // X slab
    if (Math.abs(dir.x) < 1e-7) {
      if (origin.x < minX || origin.x > maxX) return -1;
    } else {
      var invX = 1 / dir.x;
      var t1 = (minX - origin.x) * invX;
      var t2 = (maxX - origin.x) * invX;
      if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }

    // Y slab
    if (Math.abs(dir.y) < 1e-7) {
      if (origin.y < minY || origin.y > maxY) return -1;
    } else {
      var invY = 1 / dir.y;
      var t3 = (minY - origin.y) * invY;
      var t4 = (maxY - origin.y) * invY;
      if (t3 > t4) { var tmp2 = t3; t3 = t4; t4 = tmp2; }
      if (t3 > tmin) tmin = t3;
      if (t4 < tmax) tmax = t4;
      if (tmin > tmax) return -1;
    }

    // Z slab
    if (Math.abs(dir.z) < 1e-7) {
      if (origin.z < minZ || origin.z > maxZ) return -1;
    } else {
      var invZ = 1 / dir.z;
      var t5 = (minZ - origin.z) * invZ;
      var t6 = (maxZ - origin.z) * invZ;
      if (t5 > t6) { var tmp3 = t5; t5 = t6; t6 = tmp3; }
      if (t5 > tmin) tmin = t5;
      if (t6 < tmax) tmax = t6;
      if (tmin > tmax) return -1;
    }

    return tmin >= 0 ? tmin : -1;
  }

  // Segment vs Sphere intersection (returns t in [0,1] or -1)
  function segmentIntersectsSphere(p0, p1, center, radius) {
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var dz = p1.z - p0.z;
    var fx = p0.x - center.x;
    var fy = p0.y - center.y;
    var fz = p0.z - center.z;

    var a = dx * dx + dy * dy + dz * dz;
    if (a < 1e-8) {
      return (fx * fx + fy * fy + fz * fz) <= radius * radius ? 0 : -1;
    }
    var b = 2 * (fx * dx + fy * dy + fz * dz);
    var c = fx * fx + fy * fy + fz * fz - radius * radius;
    if (c <= 0) return 0;

    var disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    var t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t >= 0 && t <= 1) return t;
    return -1;
  }

  // Deterministic PRNG (Mulberry32)
  function createPRNG(seed) {
    var s = (seed >>> 0) || 1337;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var exported = {
    DEG2RAD: DEG2RAD,
    RAD2DEG: RAD2DEG,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    wrapAngle: wrapAngle,
    lerpAngle: lerpAngle,
    moveTowardsAngle: moveTowardsAngle,
    vec3: vec3,
    v3Add: v3Add,
    v3Sub: v3Sub,
    v3Scale: v3Scale,
    v3Dot: v3Dot,
    v3Cross: v3Cross,
    v3LenSq: v3LenSq,
    v3Len: v3Len,
    v3Dist: v3Dist,
    v3DistSq: v3DistSq,
    v3Norm: v3Norm,
    v3Lerp: v3Lerp,
    forwardFromYawPitch: forwardFromYawPitch,
    rightFromYaw: rightFromYaw,
    mat4Create: mat4Create,
    mat4Identity: mat4Identity,
    mat4Copy: mat4Copy,
    mat4Multiply: mat4Multiply,
    mat4Translate: mat4Translate,
    mat4Scale: mat4Scale,
    mat4RotateX: mat4RotateX,
    mat4RotateY: mat4RotateY,
    mat4RotateZ: mat4RotateZ,
    mat4FromYawPitchRoll: mat4FromYawPitchRoll,
    mat4Perspective: mat4Perspective,
    mat4Ortho: mat4Ortho,
    mat4LookAt: mat4LookAt,
    mat4TransformPoint: mat4TransformPoint,
    projectToScreen: projectToScreen,
    rayIntersectsAABB: rayIntersectsAABB,
    segmentIntersectsSphere: segmentIntersectsSphere,
    createPRNG: createPRNG
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.Math3D = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
