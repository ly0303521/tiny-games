(function (root) {
  'use strict';

  var Math3D = (typeof module !== 'undefined' && module.exports)
    ? require('./math3d.js')
    : root.IronSkies.Math3D;
  var MeshBuilder = (typeof module !== 'undefined' && module.exports)
    ? require('./mesh-builder.js')
    : root.IronSkies.MeshBuilder;

  var PRECISION_HDR = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif'
  ].join('\n');

  // --- SHADER 1: Atmospheric Sky Dome + Sun + Procedural Clouds ---
  var SKY_VS = [
    'attribute vec2 aPos;',
    'varying vec2 vNdc;',
    'void main() {',
    '  vNdc = aPos;',
    '  gl_Position = vec4(aPos, 0.9999, 1.0);',
    '}'
  ].join('\n');

  var SKY_FS = PRECISION_HDR + '\n' + [
    'varying vec2 vNdc;',
    'uniform vec3 uCamRight;',
    'uniform vec3 uCamUp;',
    'uniform vec3 uCamFwd;',
    'uniform float uTanHalfFov;',
    'uniform float uAspect;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSkyTop;',
    'uniform vec3 uSkyHorizon;',
    'uniform vec3 uFogColor;',
    'uniform float uTime;',
    'uniform float uThermal;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash(i);',
    '  float b = hash(i + vec2(1.0, 0.0));',
    '  float c = hash(i + vec2(0.0, 1.0));',
    '  float d = hash(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float v = 0.0;',
    '  float a = 0.5;',
    '  for (int i = 0; i < 4; i++) {',
    '    v += a * vnoise(p);',
    '    p = p * 2.04 + vec2(13.7, 7.3);',
    '    a *= 0.5;',
    '  }',
    '  return v;',
    '}',
    'void main() {',
    '  vec3 dir = normalize(uCamFwd + uCamRight * (vNdc.x * uAspect * uTanHalfFov) + uCamUp * (vNdc.y * uTanHalfFov));',
    '  float elev = clamp(dir.y, 0.0, 1.0);',
    '  vec3 sky = mix(uSkyHorizon, uSkyTop, pow(elev, 0.52));',
    '  if (dir.y < 0.0) {',
    '    sky = mix(uSkyHorizon, uFogColor * 0.65, clamp(-dir.y * 4.0, 0.0, 1.0));',
    '  }',
    '  vec3 sDir = normalize(uSunDir);',
    '  float sunDot = max(dot(dir, sDir), 0.0);',
    '  // Warm Mie atmospheric glow + blazing sun disc',
    '  sky += vec3(1.0, 0.68, 0.35) * pow(sunDot, 7.0) * 0.42;',
    '  sky += vec3(1.0, 0.92, 0.78) * pow(sunDot, 220.0) * 1.4;',
    '  sky += vec3(1.0, 0.98, 0.92) * smoothstep(0.9985, 0.9996, sunDot) * 2.2;',
    '  // High-altitude drifting military sky clouds',
    '  if (dir.y > 0.025) {',
    '    vec2 cloudUv = dir.xz / (dir.y + 0.14) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);',
    '    float c = fbm(cloudUv);',
    '    float cloudMask = smoothstep(0.50, 0.78, c) * smoothstep(0.025, 0.22, dir.y) * (1.0 - smoothstep(0.7, 0.98, dir.y));',
    '    vec3 cloudLit = mix(uSkyHorizon * 1.08 + vec3(0.18, 0.15, 0.12), vec3(1.0, 0.92, 0.80), pow(sunDot, 3.0) * 0.65);',
    '    sky = mix(sky, cloudLit, cloudMask * 0.62);',
    '  }',
    '  if (uThermal > 0.5) {',
    '    float g = dot(sky, vec3(0.299, 0.587, 0.114));',
    '    sky = vec3(0.03, 0.14 + g * 0.22, 0.08 + g * 0.12);',
    '  }',
    '  gl_FragColor = vec4(sky, 1.0);',
    '}'
  ].join('\n');

  // --- SHADER 2: Shadow Depth Pass (RGBA-packed 24-bit depth, 100% WebGL1 portable) ---
  var SHADOW_VS = [
    'attribute vec3 aPos;',
    'uniform mat4 uLightVP;',
    'uniform mat4 uModel;',
    'varying float vDepth;',
    'void main() {',
    '  vec4 pos = uLightVP * uModel * vec4(aPos, 1.0);',
    '  gl_Position = pos;',
    '  vDepth = pos.z * 0.5 + 0.5;',
    '}'
  ].join('\n');

  var SHADOW_FS = PRECISION_HDR + '\n' + [
    'varying float vDepth;',
    'vec4 packDepth(float d) {',
    '  vec4 bitShift = vec4(1.0, 255.0, 65025.0, 16581375.0);',
    '  vec4 bitMask = vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);',
    '  vec4 rgba = fract(d * bitShift);',
    '  rgba -= rgba.gbaa * bitMask;',
    '  return rgba;',
    '}',
    'void main() {',
    '  gl_FragColor = packDepth(clamp(vDepth, 0.0, 1.0));',
    '}'
  ].join('\n');

  // --- SHADER 3: PBR-Lite Lit World, Terrain & Vehicles with Shadows + Dynamic Combat Lights ---
  var WORLD_VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNorm;',
    'attribute vec2 aUv;',
    'attribute vec4 aCol;',
    'uniform mat4 uVP;',
    'uniform mat4 uModel;',
    'uniform mat4 uLightVP;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'varying vec2 vUv;',
    'varying vec4 vCol;',
    'varying vec4 vShadowPos;',
    'void main() {',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vNormal = normalize((uModel * vec4(aNorm, 0.0)).xyz);',
    '  vUv = aUv;',
    '  vCol = aCol;',
    '  vShadowPos = uLightVP * wp;',
    '  gl_Position = uVP * wp;',
    '}'
  ].join('\n');

  var WORLD_FS = PRECISION_HDR + '\n' + [
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'varying vec2 vUv;',
    'varying vec4 vCol;',
    'varying vec4 vShadowPos;',
    '',
    'uniform sampler2D uDetailTex;',
    'uniform sampler2D uShadowMap;',
    'uniform float uHasShadow;',
    'uniform float uShadowTexel;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform vec3 uAmbientSky;',
    'uniform vec3 uAmbientGround;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform vec3 uTint;',
    'uniform float uDamage;',
    'uniform float uHitFlash;',
    'uniform float uThermal;',
    'uniform float uHeatGlow;',
    'uniform vec4 uLightsPos[4];', // xyz = pos, w = radius
    'uniform vec3 uLightsCol[4];',
    '',
    'float unpackDepth(vec4 rgba) {',
    '  return dot(rgba, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));',
    '}',
    '',
    'float sampleShadow(vec4 sp, float ndl) {',
    '  if (uHasShadow < 0.5) return 1.0;',
    '  vec3 proj = sp.xyz * 0.5 + 0.5;',
    '  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.995) return 1.0;',
    '  float bias = max(0.0022 * (1.0 - ndl), 0.0009);',
    '  float cur = proj.z - bias;',
    '  float s = 0.0;',
    '  float t = uShadowTexel;',
    '  s += cur > unpackDepth(texture2D(uShadowMap, proj.xy)) ? 0.0 : 1.0;',
    '  s += cur > unpackDepth(texture2D(uShadowMap, proj.xy + vec2(t, 0.0))) ? 0.0 : 1.0;',
    '  s += cur > unpackDepth(texture2D(uShadowMap, proj.xy + vec2(-t, 0.0))) ? 0.0 : 1.0;',
    '  s += cur > unpackDepth(texture2D(uShadowMap, proj.xy + vec2(0.0, t))) ? 0.0 : 1.0;',
    '  s += cur > unpackDepth(texture2D(uShadowMap, proj.xy + vec2(0.0, -t))) ? 0.0 : 1.0;',
    '  float edgeFade = smoothstep(0.01, 0.12, min(min(proj.x, 1.0 - proj.x), min(proj.y, 1.0 - proj.y)));',
    '  return mix(1.0, 0.36 + 0.64 * (s * 0.2), edgeFade);',
    '}',
    '',
    'void main() {',
    '  vec3 N = normalize(vNormal);',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 L = normalize(uSunDir);',
    '  float texVal = texture2D(uDetailTex, vUv).r;',
    '  vec3 albedo = vCol.rgb * uTint * mix(0.76, 1.18, texVal);',
    '  // Battle damage scorch darkening',
    '  albedo = mix(albedo, albedo * vec3(0.32, 0.28, 0.25), uDamage * 0.72);',
    '  float metal = vCol.a;',
    '',
    '  float ndl = max(dot(N, L), 0.0);',
    '  float shadow = sampleShadow(vShadowPos, ndl);',
    '  vec3 hemi = mix(uAmbientGround, uAmbientSky, N.y * 0.5 + 0.5);',
    '  vec3 diffuse = albedo * (hemi * 0.85 + uSunColor * ndl * shadow);',
    '',
    '  // Specular + Fresnel metallic sky gleam',
    '  vec3 H = normalize(L + V);',
    '  float shininess = mix(10.0, 76.0, metal);',
    '  float spec = pow(max(dot(N, H), 0.0), shininess) * mix(0.08, 0.92, metal) * shadow;',
    '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4) * metal * 0.42;',
    '  vec3 color = diffuse + uSunColor * spec + uAmbientSky * fresnel;',
    '',
    '  // Dynamic combat point lights (explosions, muzzle flash, rockets)',
    '  for (int i = 0; i < 4; i++) {',
    '    float rad = uLightsPos[i].w;',
    '    if (rad > 0.1) {',
    '      vec3 ld = uLightsPos[i].xyz - vWorldPos;',
    '      float d = length(ld);',
    '      if (d < rad) {',
    '        float att = 1.0 - d / rad;',
    '        att = att * att;',
    '        float plNdl = max(dot(N, ld / max(d, 0.01)), 0.15);',
    '        color += albedo * uLightsCol[i] * plNdl * att * 1.45;',
    '      }',
    '    }',
    '  }',
    '',
    '  // Hit flash & emissive headlights/beacons',
    '  if (vCol.r > 1.05 || vCol.g > 1.05) {',
    '    color = vCol.rgb;',
    '  }',
    '  color = mix(color, vec3(1.0, 0.55, 0.28), uHitFlash * 0.65);',
    '',
    '  // Exponential aerial perspective fog',
    '  float dist = length(uCamPos - vWorldPos);',
    '  float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.55));',
    '  color = mix(color, uFogColor, clamp(fog, 0.0, 0.92));',
    '',
    '  // Subtle filmic tone mapping for realism',
    '  color = color / (color + vec3(0.85)) * 1.65;',
    '',
    '  // Helicopter FLIR Thermal Imaging mode',
    '  if (uThermal > 0.5) {',
    '    float lum = dot(color, vec3(0.299, 0.587, 0.114));',
    '    float heat = clamp(lum * 0.42 + uHeatGlow * 0.85, 0.0, 1.0);',
    '    color = mix(vec3(0.02, 0.14, 0.07), vec3(0.85, 1.0, 0.72), heat);',
    '    if (uHeatGlow > 0.5) color = mix(color, vec3(1.0, 0.96, 0.82), 0.55);',
    '  }',
    '  gl_FragColor = vec4(color, 1.0);',
    '}'
  ].join('\n');

  // --- SHADER 4: Animated Reflective Water ---
  var WATER_VS = [
    'attribute vec3 aPos;',
    'attribute vec2 aUv;',
    'uniform mat4 uVP;',
    'uniform float uTime;',
    'varying vec3 vWorldPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec3 p = aPos;',
    '  p.y += sin(p.x * 0.12 + uTime * 1.9) * 0.10 + cos(p.z * 0.15 + uTime * 1.5) * 0.08;',
    '  vWorldPos = p;',
    '  vUv = aUv;',
    '  gl_Position = uVP * vec4(p, 1.0);',
    '}'
  ].join('\n');

  var WATER_FS = PRECISION_HDR + '\n' + [
    'varying vec3 vWorldPos;',
    'varying vec2 vUv;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform vec3 uWaterColor;',
    'uniform vec3 uSkyHorizon;',
    'uniform vec3 uFogColor;',
    'uniform float uFogDensity;',
    'uniform float uTime;',
    'uniform float uThermal;',
    'void main() {',
    '  float w1 = sin(vWorldPos.x * 0.35 + uTime * 2.2) * cos(vWorldPos.z * 0.28 - uTime * 1.8);',
    '  float w2 = sin(vWorldPos.x * 0.78 - uTime * 3.1 + vWorldPos.z * 0.62);',
    '  vec3 N = normalize(vec3((w1 + w2 * 0.5) * 0.14, 1.0, (w1 - w2 * 0.5) * 0.14));',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 L = normalize(uSunDir);',
    '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
    '  vec3 base = mix(uWaterColor, uSkyHorizon * 0.85, clamp(fresnel * 0.85 + 0.15, 0.0, 0.92));',
    '  vec3 H = normalize(L + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 96.0) * 1.8;',
    '  vec3 col = base + uSunColor * spec;',
    '  float dist = length(uCamPos - vWorldPos);',
    '  float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.55));',
    '  col = mix(col, uFogColor, clamp(fog, 0.0, 0.92));',
    '  if (uThermal > 0.5) col = vec3(0.01, 0.09, 0.05);',
    '  gl_FragColor = vec4(col, 0.86);',
    '}'
  ].join('\n');

  // --- SHADER 5: 3D Volumetric Billboard Particles, Tracers & Ground Shadows ---
  var FX_VS = [
    'attribute vec3 aPos;',
    'attribute vec2 aUv;',
    'attribute vec4 aCol;',
    'uniform mat4 uVP;',
    'varying vec2 vUv;',
    'varying vec4 vCol;',
    'void main() {',
    '  vUv = aUv;',
    '  vCol = aCol;',
    '  gl_Position = uVP * vec4(aPos, 1.0);',
    '}'
  ].join('\n');

  var FX_FS = PRECISION_HDR + '\n' + [
    'varying vec2 vUv;',
    'varying vec4 vCol;',
    'uniform sampler2D uAtlas;',
    'void main() {',
    '  vec4 tex = texture2D(uAtlas, vUv);',
    '  float a = tex.a * vCol.a;',
    '  if (a < 0.01) discard;',
    '  gl_FragColor = vec4(vCol.rgb * tex.rgb, a);',
    '}'
  ].join('\n');

  // Screen-space HUD blit used by the WeChat Mini Game single-canvas path.
  var HUD_VS = [
    'attribute vec2 aPos;',
    'attribute vec2 aUv;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aUv;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var HUD_FS = PRECISION_HDR + '\n' + [
    'varying vec2 vUv;',
    'uniform sampler2D uHud;',
    'void main() {',
    '  gl_FragColor = texture2D(uHud, vUv);',
    '}'
  ].join('\n');

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('WebGL shader compile error: ' + log);
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      var log = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('WebGL program link error: ' + log);
    }
    return prog;
  }

  function createTexture(gl, texObj, repeat) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, texObj.width, texObj.height, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, texObj.data
    );
    var wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, repeat ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (repeat) gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  function uploadMesh(gl, mesh) {
    var posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

    var normBuf = null;
    if (mesh.normals) {
      normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
    }

    var uvBuf = null;
    if (mesh.uvs) {
      uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
    }

    var colBuf = null;
    if (mesh.colors) {
      colBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);
    }

    var idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    return {
      posBuf: posBuf,
      normBuf: normBuf,
      uvBuf: uvBuf,
      colBuf: colBuf,
      idxBuf: idxBuf,
      indexCount: mesh.indexCount,
      indexType: (mesh.indices instanceof Uint32Array) ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
    };
  }

  function createWebGLRenderer(gl) {
    var state = {
      gl: gl,
      width: 1280,
      height: 720,
      ready: false,
      shadowSize: 1024,
      hasShadow: false
    };

    if (!gl) {
      return {
        ready: false,
        resize: function () {},
        loadTerrain: function () {},
        render: function () { return { vp: Math3D.mat4Create() }; },
        blitHud: function () {},
        destroy: function () {}
      };
    }

    gl.getExtension('OES_element_index_uint');

    // Compile all 5 WebGL1 programs
    var skyProg = createProgram(gl, SKY_VS, SKY_FS);
    var shadowProg = createProgram(gl, SHADOW_VS, SHADOW_FS);
    var worldProg = createProgram(gl, WORLD_VS, WORLD_FS);
    var waterProg = createProgram(gl, WATER_VS, WATER_FS);
    var fxProg = createProgram(gl, FX_VS, FX_FS);

    var loc = {
      sky: {
        aPos: gl.getAttribLocation(skyProg, 'aPos'),
        uCamRight: gl.getUniformLocation(skyProg, 'uCamRight'),
        uCamUp: gl.getUniformLocation(skyProg, 'uCamUp'),
        uCamFwd: gl.getUniformLocation(skyProg, 'uCamFwd'),
        uTanHalfFov: gl.getUniformLocation(skyProg, 'uTanHalfFov'),
        uAspect: gl.getUniformLocation(skyProg, 'uAspect'),
        uSunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
        uSkyTop: gl.getUniformLocation(skyProg, 'uSkyTop'),
        uSkyHorizon: gl.getUniformLocation(skyProg, 'uSkyHorizon'),
        uFogColor: gl.getUniformLocation(skyProg, 'uFogColor'),
        uTime: gl.getUniformLocation(skyProg, 'uTime'),
        uThermal: gl.getUniformLocation(skyProg, 'uThermal')
      },
      shadow: {
        aPos: gl.getAttribLocation(shadowProg, 'aPos'),
        uLightVP: gl.getUniformLocation(shadowProg, 'uLightVP'),
        uModel: gl.getUniformLocation(shadowProg, 'uModel')
      },
      world: {
        aPos: gl.getAttribLocation(worldProg, 'aPos'),
        aNorm: gl.getAttribLocation(worldProg, 'aNorm'),
        aUv: gl.getAttribLocation(worldProg, 'aUv'),
        aCol: gl.getAttribLocation(worldProg, 'aCol'),
        uVP: gl.getUniformLocation(worldProg, 'uVP'),
        uModel: gl.getUniformLocation(worldProg, 'uModel'),
        uLightVP: gl.getUniformLocation(worldProg, 'uLightVP'),
        uDetailTex: gl.getUniformLocation(worldProg, 'uDetailTex'),
        uShadowMap: gl.getUniformLocation(worldProg, 'uShadowMap'),
        uHasShadow: gl.getUniformLocation(worldProg, 'uHasShadow'),
        uShadowTexel: gl.getUniformLocation(worldProg, 'uShadowTexel'),
        uCamPos: gl.getUniformLocation(worldProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(worldProg, 'uSunDir'),
        uSunColor: gl.getUniformLocation(worldProg, 'uSunColor'),
        uAmbientSky: gl.getUniformLocation(worldProg, 'uAmbientSky'),
        uAmbientGround: gl.getUniformLocation(worldProg, 'uAmbientGround'),
        uFogColor: gl.getUniformLocation(worldProg, 'uFogColor'),
        uFogDensity: gl.getUniformLocation(worldProg, 'uFogDensity'),
        uTint: gl.getUniformLocation(worldProg, 'uTint'),
        uDamage: gl.getUniformLocation(worldProg, 'uDamage'),
        uHitFlash: gl.getUniformLocation(worldProg, 'uHitFlash'),
        uThermal: gl.getUniformLocation(worldProg, 'uThermal'),
        uHeatGlow: gl.getUniformLocation(worldProg, 'uHeatGlow'),
        uLightsPos: gl.getUniformLocation(worldProg, 'uLightsPos'),
        uLightsCol: gl.getUniformLocation(worldProg, 'uLightsCol')
      },
      water: {
        aPos: gl.getAttribLocation(waterProg, 'aPos'),
        aUv: gl.getAttribLocation(waterProg, 'aUv'),
        uVP: gl.getUniformLocation(waterProg, 'uVP'),
        uTime: gl.getUniformLocation(waterProg, 'uTime'),
        uCamPos: gl.getUniformLocation(waterProg, 'uCamPos'),
        uSunDir: gl.getUniformLocation(waterProg, 'uSunDir'),
        uSunColor: gl.getUniformLocation(waterProg, 'uSunColor'),
        uWaterColor: gl.getUniformLocation(waterProg, 'uWaterColor'),
        uSkyHorizon: gl.getUniformLocation(waterProg, 'uSkyHorizon'),
        uFogColor: gl.getUniformLocation(waterProg, 'uFogColor'),
        uFogDensity: gl.getUniformLocation(waterProg, 'uFogDensity'),
        uThermal: gl.getUniformLocation(waterProg, 'uThermal')
      },
      fx: {
        aPos: gl.getAttribLocation(fxProg, 'aPos'),
        aUv: gl.getAttribLocation(fxProg, 'aUv'),
        aCol: gl.getAttribLocation(fxProg, 'aCol'),
        uVP: gl.getUniformLocation(fxProg, 'uVP'),
        uAtlas: gl.getUniformLocation(fxProg, 'uAtlas')
      }
    };

    // Fullscreen sky quad
    var skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Shadow Map FBO (1024x1024 RGBA)
    var shadowFBO = gl.createFramebuffer();
    var shadowTex = gl.createTexture();
    var shadowRB = gl.createRenderbuffer();
    try {
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, state.shadowSize, state.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindRenderbuffer(gl.RENDERBUFFER, shadowRB);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, state.shadowSize, state.shadowSize);

      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, shadowRB);

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        state.hasShadow = true;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } catch (_) {
      state.hasShadow = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // Procedural Textures
    var terrainTex = createTexture(gl, MeshBuilder.createDetailTextureData(256, 42), true);
    var armorTex = createTexture(gl, MeshBuilder.createArmorTextureData(256), true);
    var particleAtlas = createTexture(gl, MeshBuilder.createParticleAtlasData(256), false);

    // Pre-build & upload all 4 articulated 3D vehicle models
    var rawMbt = MeshBuilder.buildTankParts('tank_mbt');
    var rawAa = MeshBuilder.buildTankParts('tank_aa');
    var rawWz10 = MeshBuilder.buildHeliParts('heli_wz10');
    var rawApache = MeshBuilder.buildHeliParts('heli_apache');

    var vehicleMeshes = {
      tank_mbt: {
        hull: uploadMesh(gl, rawMbt.hull),
        turret: uploadMesh(gl, rawMbt.turret),
        barrel: uploadMesh(gl, rawMbt.barrel),
        turretOffset: rawMbt.turretOffset,
        barrelOffset: rawMbt.barrelOffset
      },
      tank_aa: {
        hull: uploadMesh(gl, rawAa.hull),
        turret: uploadMesh(gl, rawAa.turret),
        barrel: uploadMesh(gl, rawAa.barrel),
        turretOffset: rawAa.turretOffset,
        barrelOffset: rawAa.barrelOffset
      },
      heli_wz10: {
        fuselage: uploadMesh(gl, rawWz10.fuselage),
        mainRotor: uploadMesh(gl, rawWz10.mainRotor),
        tailRotor: uploadMesh(gl, rawWz10.tailRotor),
        chinTurret: uploadMesh(gl, rawWz10.chinTurret),
        mainRotorOffset: rawWz10.mainRotorOffset,
        tailRotorOffset: rawWz10.tailRotorOffset,
        chinOffset: rawWz10.chinOffset
      },
      heli_apache: {
        fuselage: uploadMesh(gl, rawApache.fuselage),
        mainRotor: uploadMesh(gl, rawApache.mainRotor),
        tailRotor: uploadMesh(gl, rawApache.tailRotor),
        chinTurret: uploadMesh(gl, rawApache.chinTurret),
        mainRotorOffset: rawApache.mainRotorOffset,
        tailRotorOffset: rawApache.tailRotorOffset,
        chinOffset: rawApache.chinOffset
      }
    };

    var fuelMesh = uploadMesh(gl, MeshBuilder.buildFuelTankMesh());
    var radarMesh = uploadMesh(gl, MeshBuilder.buildRadarDishMesh());
    var crateMesh = uploadMesh(gl, MeshBuilder.buildSupplyCrateMesh());

    // Terrain & structures (loaded per map)
    var terrainMesh = null;
    var structuresMesh = null;
    var waterMesh = null;
    var currentTerrain = null;

    // Dynamic FX quad batch buffers (up to 1600 simultaneous 3D quads = 6400 verts!)
    var MAX_QUADS = 1600;
    var fxPosData = new Float32Array(MAX_QUADS * 4 * 3);
    var fxUvData = new Float32Array(MAX_QUADS * 4 * 2);
    var fxColData = new Float32Array(MAX_QUADS * 4 * 4);
    var fxIdxData = new Uint16Array(MAX_QUADS * 6);
    for (var qi = 0; qi < MAX_QUADS; qi++) {
      var v0 = qi * 4;
      var i0 = qi * 6;
      fxIdxData[i0] = v0;
      fxIdxData[i0 + 1] = v0 + 1;
      fxIdxData[i0 + 2] = v0 + 2;
      fxIdxData[i0 + 3] = v0;
      fxIdxData[i0 + 4] = v0 + 2;
      fxIdxData[i0 + 5] = v0 + 3;
    }
    var fxPosBuf = gl.createBuffer();
    var fxUvBuf = gl.createBuffer();
    var fxColBuf = gl.createBuffer();
    var fxIdxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fxIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, fxIdxData, gl.STATIC_DRAW);

    // Scratch matrices
    var projMat = Math3D.mat4Create();
    var viewMat = Math3D.mat4Create();
    var vpMat = Math3D.mat4Create();
    var lightProj = Math3D.mat4Create();
    var lightView = Math3D.mat4Create();
    var lightVP = Math3D.mat4Create();
    var identMat = Math3D.mat4Create();
    var mHull = Math3D.mat4Create();
    var mPart = Math3D.mat4Create();
    var mSub = Math3D.mat4Create();
    var lightsPosArr = new Float32Array(16);
    var lightsColArr = new Float32Array(12);

    function deleteMeshGPU(m) {
      if (!m) return;
      if (m.posBuf) gl.deleteBuffer(m.posBuf);
      if (m.normBuf) gl.deleteBuffer(m.normBuf);
      if (m.uvBuf) gl.deleteBuffer(m.uvBuf);
      if (m.colBuf) gl.deleteBuffer(m.colBuf);
      if (m.idxBuf) gl.deleteBuffer(m.idxBuf);
    }

    function loadTerrain(terrain) {
      deleteMeshGPU(terrainMesh);
      deleteMeshGPU(structuresMesh);
      deleteMeshGPU(waterMesh);
      currentTerrain = terrain;
      terrainMesh = uploadMesh(gl, MeshBuilder.buildTerrainMesh(terrain));
      structuresMesh = uploadMesh(gl, MeshBuilder.buildStructuresMesh(terrain));
      waterMesh = uploadMesh(gl, MeshBuilder.buildWaterMesh(terrain));
    }

    function resize(w, h) {
      state.width = Math.max(2, Math.floor(w));
      state.height = Math.max(2, Math.floor(h));
    }

    function drawShadowMesh(mesh, modelMat) {
      gl.uniformMatrix4fv(loc.shadow.uModel, false, modelMat);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(loc.shadow.aPos);
      gl.vertexAttribPointer(loc.shadow.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, mesh.indexType, 0);
    }

    function drawWorldMesh(mesh, modelMat, tint, damage, hitFlash, heatGlow, tex) {
      if (tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
      }
      gl.uniformMatrix4fv(loc.world.uModel, false, modelMat);
      gl.uniform3f(loc.world.uTint, tint[0], tint[1], tint[2]);
      gl.uniform1f(loc.world.uDamage, damage || 0);
      gl.uniform1f(loc.world.uHitFlash, hitFlash || 0);
      gl.uniform1f(loc.world.uHeatGlow, heatGlow || 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
      gl.enableVertexAttribArray(loc.world.aPos);
      gl.vertexAttribPointer(loc.world.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuf);
      gl.enableVertexAttribArray(loc.world.aNorm);
      gl.vertexAttribPointer(loc.world.aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuf);
      gl.enableVertexAttribArray(loc.world.aUv);
      gl.vertexAttribPointer(loc.world.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colBuf);
      gl.enableVertexAttribArray(loc.world.aCol);
      gl.vertexAttribPointer(loc.world.aCol, 4, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idxBuf);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, mesh.indexType, 0);
    }

    function computeVehicleMatrices(v) {
      Math3D.mat4FromYawPitchRoll(mHull, v.x, v.y, v.z, v.yaw, v.pitch, v.roll, 1, 1, 1);
      var vm = vehicleMeshes[v.vehicleId] || vehicleMeshes.tank_mbt;
      return vm;
    }

    function drawVehicle(v, isShadow, time) {
      var vm = computeVehicleMatrices(v);
      var tint = v.team === 'blue' ? [0.92, 0.99, 1.08] : [1.08, 0.93, 0.90];
      if (!v.alive) tint = [0.28, 0.26, 0.25];
      var dmg = v.alive ? Math3D.clamp(1 - v.hp / v.maxHp, 0, 1) : 1.0;
      var heat = v.alive ? 0.95 : 0.45;
      var flash = v.hitFlash > 0 ? Math3D.clamp(v.hitFlash * 5, 0, 1) : 0;

      if (v.category === 'tank') {
        if (isShadow) {
          drawShadowMesh(vm.hull, mHull);
        } else {
          drawWorldMesh(vm.hull, mHull, tint, dmg, flash, heat, armorTex);
        }

        // Turret relative to hull
        Math3D.mat4Copy(mPart, mHull);
        Math3D.mat4Translate(mPart, mPart, vm.turretOffset[0], vm.turretOffset[1], vm.turretOffset[2]);
        Math3D.mat4RotateY(mPart, mPart, v.turretRelYaw || 0);
        if (isShadow) {
          drawShadowMesh(vm.turret, mPart);
        } else {
          drawWorldMesh(vm.turret, mPart, tint, dmg, flash, heat, armorTex);
        }

        // Elevating barrel with physical recoil slide!
        Math3D.mat4Copy(mSub, mPart);
        Math3D.mat4Translate(mSub, mSub, vm.barrelOffset[0], vm.barrelOffset[1], vm.barrelOffset[2]);
        Math3D.mat4RotateX(mSub, mSub, -(v.barrelPitch || 0));
        if (v.recoil > 0.001) {
          Math3D.mat4Translate(mSub, mSub, 0, 0, -v.recoil * 0.72);
        }
        if (isShadow) {
          drawShadowMesh(vm.barrel, mSub);
        } else {
          drawWorldMesh(vm.barrel, mSub, tint, dmg, flash, heat, armorTex);
        }
      } else {
        // Helicopter: fuselage + spinning main rotor + tail rotor + gimbaled chin gun
        if (isShadow) {
          drawShadowMesh(vm.fuselage, mHull);
        } else {
          drawWorldMesh(vm.fuselage, mHull, tint, dmg, flash, heat, armorTex);
        }

        // Main rotor spinning around Y
        Math3D.mat4Copy(mPart, mHull);
        Math3D.mat4Translate(mPart, mPart, vm.mainRotorOffset[0], vm.mainRotorOffset[1], vm.mainRotorOffset[2]);
        Math3D.mat4RotateY(mPart, mPart, v.rotorAngle || (time * 24));
        if (isShadow) {
          drawShadowMesh(vm.mainRotor, mPart);
        } else {
          drawWorldMesh(vm.mainRotor, mPart, [1, 1, 1], dmg * 0.4, flash, 0.3, armorTex);
        }

        // Tail rotor spinning around X
        Math3D.mat4Copy(mPart, mHull);
        Math3D.mat4Translate(mPart, mPart, vm.tailRotorOffset[0], vm.tailRotorOffset[1], vm.tailRotorOffset[2]);
        Math3D.mat4RotateX(mPart, mPart, (v.rotorAngle || (time * 24)) * 2.4);
        if (!isShadow) {
          drawWorldMesh(vm.tailRotor, mPart, [1, 1, 1], dmg * 0.4, flash, 0.3, armorTex);
        }

        // Nose chin turret
        if (!isShadow) {
          Math3D.mat4Copy(mPart, mHull);
          Math3D.mat4Translate(mPart, mPart, vm.chinOffset[0], vm.chinOffset[1], vm.chinOffset[2]);
          Math3D.mat4RotateY(mPart, mPart, Math3D.clamp(v.turretRelYaw || 0, -0.7, 0.7));
          Math3D.mat4RotateX(mPart, mPart, -Math3D.clamp(v.barrelPitch || -0.1, -0.75, 0.25));
          drawWorldMesh(vm.chinTurret, mPart, tint, dmg, flash, heat, armorTex);
        }
      }
    }

    // FX Quad batching helpers
    var fxCount = 0;

    function resetFX() {
      fxCount = 0;
    }

    function pushQuad(p0, p1, p2, p3, u0, v0, u1, v1, r, g, b, a) {
      if (fxCount >= MAX_QUADS) return;
      var vi = fxCount * 4;
      var pi = vi * 3;
      var ti = vi * 2;
      var ci = vi * 4;

      fxPosData[pi] = p0.x; fxPosData[pi + 1] = p0.y; fxPosData[pi + 2] = p0.z;
      fxPosData[pi + 3] = p1.x; fxPosData[pi + 4] = p1.y; fxPosData[pi + 5] = p1.z;
      fxPosData[pi + 6] = p2.x; fxPosData[pi + 7] = p2.y; fxPosData[pi + 8] = p2.z;
      fxPosData[pi + 9] = p3.x; fxPosData[pi + 10] = p3.y; fxPosData[pi + 11] = p3.z;

      fxUvData[ti] = u0; fxUvData[ti + 1] = v0;
      fxUvData[ti + 2] = u1; fxUvData[ti + 3] = v0;
      fxUvData[ti + 4] = u1; fxUvData[ti + 5] = v1;
      fxUvData[ti + 6] = u0; fxUvData[ti + 7] = v1;

      for (var k = 0; k < 4; k++) {
        fxColData[ci + k * 4] = r;
        fxColData[ci + k * 4 + 1] = g;
        fxColData[ci + k * 4 + 2] = b;
        fxColData[ci + k * 4 + 3] = a;
      }
      fxCount++;
    }

    function pushBillboard(x, y, z, size, camRight, camUp, quadIdx, r, g, b, a) {
      var hs = size * 0.5;
      var rx = camRight.x * hs, ry = camRight.y * hs, rz = camRight.z * hs;
      var ux = camUp.x * hs, uy = camUp.y * hs, uz = camUp.z * hs;
      var u0 = (quadIdx & 1) ? 0.5 : 0.0;
      var v0 = (quadIdx >= 2) ? 0.5 : 0.0;
      pushQuad(
        { x: x - rx - ux, y: y - ry - uy, z: z - rz - uz },
        { x: x + rx - ux, y: y + ry - uy, z: z + rz - uz },
        { x: x + rx + ux, y: y + ry + uy, z: z + rz + uz },
        { x: x - rx + ux, y: y - ry + uy, z: z - rz + uz },
        u0, v0, u0 + 0.5, v0 + 0.5, r, g, b, a
      );
    }

    function pushGroundDisc(x, y, z, radius, quadIdx, r, g, b, a) {
      var u0 = (quadIdx & 1) ? 0.5 : 0.0;
      var v0 = (quadIdx >= 2) ? 0.5 : 0.0;
      pushQuad(
        { x: x - radius, y: y, z: z - radius },
        { x: x + radius, y: y, z: z - radius },
        { x: x + radius, y: y, z: z + radius },
        { x: x - radius, y: y, z: z + radius },
        u0, v0, u0 + 0.5, v0 + 0.5, r, g, b, a
      );
    }

    // 3D oriented tracer ribbon between pStart and pEnd
    function pushRibbon(pStart, pEnd, halfWidth, camPos, r, g, b, a) {
      var dx = pEnd.x - pStart.x;
      var dy = pEnd.y - pStart.y;
      var dz = pEnd.z - pStart.z;
      var mx = (pStart.x + pEnd.x) * 0.5;
      var my = (pStart.y + pEnd.y) * 0.5;
      var mz = (pStart.z + pEnd.z) * 0.5;
      var vx = camPos.x - mx;
      var vy = camPos.y - my;
      var vz = camPos.z - mz;
      // side = normalize(cross(dir, viewDir))
      var sx = dy * vz - dz * vy;
      var sy = dz * vx - dx * vz;
      var sz = dx * vy - dy * vx;
      var sl = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      sx = (sx / sl) * halfWidth;
      sy = (sy / sl) * halfWidth;
      sz = (sz / sl) * halfWidth;
      pushQuad(
        { x: pStart.x - sx, y: pStart.y - sy, z: pStart.z - sz },
        { x: pStart.x + sx, y: pStart.y + sy, z: pStart.z + sz },
        { x: pEnd.x + sx, y: pEnd.y + sy, z: pEnd.z + sz },
        { x: pEnd.x - sx, y: pEnd.y - sy, z: pEnd.z - sz },
        0.5, 0.0, 1.0, 0.5, r, g, b, a
      );
    }

    var hudProg = null;
    var hudTex = null;
    var hudBuf = null;
    var hudLoc = null;

    function ensureHudOverlay() {
      if (hudProg) return true;
      try {
        hudProg = createProgram(gl, HUD_VS, HUD_FS);
        hudLoc = {
          aPos: gl.getAttribLocation(hudProg, 'aPos'),
          aUv: gl.getAttribLocation(hudProg, 'aUv'),
          uHud: gl.getUniformLocation(hudProg, 'uHud')
        };
        hudTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, hudTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        hudBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, hudBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
          -1, -1, 0, 0,
           1, -1, 1, 0,
          -1,  1, 0, 1,
           1,  1, 1, 1
        ]), gl.STATIC_DRAW);
        return true;
      } catch (_) {
        hudProg = null;
        return false;
      }
    }

    function drawHudOverlay(canvas) {
      if (!canvas || canvas.width < 2 || canvas.height < 2) return;
      if (!ensureHudOverlay()) return;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.bindTexture(gl.TEXTURE_2D, hudTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(hudProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, hudTex);
      gl.uniform1i(hudLoc.uHud, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, hudBuf);
      gl.enableVertexAttribArray(hudLoc.aPos);
      gl.vertexAttribPointer(hudLoc.aPos, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(hudLoc.aUv);
      gl.vertexAttribPointer(hudLoc.aUv, 2, gl.FLOAT, false, 16, 8);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    function flushFX(additive) {
      if (fxCount === 0) return;
      gl.useProgram(fxProg);
      gl.uniformMatrix4fv(loc.fx.uVP, false, vpMat);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, particleAtlas);
      gl.uniform1i(loc.fx.uAtlas, 0);

      gl.enable(gl.BLEND);
      gl.depthMask(false);
      if (additive) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, fxPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, fxPosData.subarray(0, fxCount * 12), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.fx.aPos);
      gl.vertexAttribPointer(loc.fx.aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, fxUvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, fxUvData.subarray(0, fxCount * 8), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.fx.aUv);
      gl.vertexAttribPointer(loc.fx.aUv, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, fxColBuf);
      gl.bufferData(gl.ARRAY_BUFFER, fxColData.subarray(0, fxCount * 16), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.fx.aCol);
      gl.vertexAttribPointer(loc.fx.aCol, 4, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fxIdxBuf);
      gl.drawElements(gl.TRIANGLES, fxCount * 6, gl.UNSIGNED_SHORT, 0);

      gl.depthMask(true);
      gl.disable(gl.BLEND);
      fxCount = 0;
    }

    function render(scene) {
      if (!currentTerrain || !terrainMesh) return { vp: vpMat };
      var cfg = currentTerrain.config;
      var cam = scene.camera;
      var time = scene.time || 0;
      var thermal = scene.thermal ? 1.0 : 0.0;

      // Camera matrices
      var aspect = state.width / Math.max(1, state.height);
      var fovRad = (cam.fov || 58) * Math3D.DEG2RAD;
      Math3D.mat4Perspective(projMat, fovRad, aspect, 0.6, 820);
      Math3D.mat4LookAt(viewMat, cam.pos, cam.target, { x: 0, y: 1, z: 0 });
      Math3D.mat4Multiply(vpMat, projMat, viewMat);

      var camFwd = Math3D.v3Norm(Math3D.v3Sub(cam.target, cam.pos));
      var camRight = Math3D.v3Norm(Math3D.v3Cross(camFwd, { x: 0, y: 1, z: 0 }));
      var camUp = Math3D.v3Cross(camRight, camFwd);

      var sunNorm = Math3D.v3Norm({ x: cfg.sunDir[0], y: cfg.sunDir[1], z: cfg.sunDir[2] });

      // --- PASS 1: Real-Time Shadow Map ---
      var focus = scene.shadowFocus || cam.target;
      var snap = 4.0;
      var fx = Math.round(focus.x / snap) * snap;
      var fz = Math.round(focus.z / snap) * snap;
      var fy = Math.round(Math.max(0, focus.y * 0.4) / snap) * snap;
      var sunEye = {
        x: fx + sunNorm.x * 165,
        y: fy + sunNorm.y * 165,
        z: fz + sunNorm.z * 165
      };
      Math3D.mat4Ortho(lightProj, -92, 92, -92, 92, 15, 340);
      Math3D.mat4LookAt(lightView, sunEye, { x: fx, y: fy, z: fz }, { x: 0, y: 1, z: 0 });
      Math3D.mat4Multiply(lightVP, lightProj, lightView);

      if (state.hasShadow) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
        gl.viewport(0, 0, state.shadowSize, state.shadowSize);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);

        gl.useProgram(shadowProg);
        gl.uniformMatrix4fv(loc.shadow.uLightVP, false, lightVP);

        drawShadowMesh(structuresMesh, identMat);

        var vehiclesS = scene.vehicles || [];
        for (var sv = 0; sv < vehiclesS.length; sv++) {
          var vS = vehiclesS[sv];
          if (vS.hidden) continue;
          drawVehicle(vS, true, time);
        }

        // Fuel tanks shadow
        for (var sf = 0; sf < currentTerrain.fuelTanks.length; sf++) {
          var ftS = currentTerrain.fuelTanks[sf];
          if (!ftS.alive) continue;
          Math3D.mat4FromYawPitchRoll(mPart, ftS.x, ftS.y, ftS.z, 0, 0, 0, 1, 1, 1);
          drawShadowMesh(fuelMesh, mPart);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      // --- PASS 2: Main Viewport ---
      gl.viewport(0, 0, state.width, state.height);
      gl.clearColor(cfg.fogColor[0], cfg.fogColor[1], cfg.fogColor[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 2A. Atmospheric Sky Dome
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(skyProg);
      gl.uniform3f(loc.sky.uCamRight, camRight.x, camRight.y, camRight.z);
      gl.uniform3f(loc.sky.uCamUp, camUp.x, camUp.y, camUp.z);
      gl.uniform3f(loc.sky.uCamFwd, camFwd.x, camFwd.y, camFwd.z);
      gl.uniform1f(loc.sky.uTanHalfFov, Math.tan(fovRad * 0.5));
      gl.uniform1f(loc.sky.uAspect, aspect);
      gl.uniform3f(loc.sky.uSunDir, sunNorm.x, sunNorm.y, sunNorm.z);
      gl.uniform3f(loc.sky.uSkyTop, cfg.skyTop[0], cfg.skyTop[1], cfg.skyTop[2]);
      gl.uniform3f(loc.sky.uSkyHorizon, cfg.skyHorizon[0], cfg.skyHorizon[1], cfg.skyHorizon[2]);
      gl.uniform3f(loc.sky.uFogColor, cfg.fogColor[0], cfg.fogColor[1], cfg.fogColor[2]);
      gl.uniform1f(loc.sky.uTime, time);
      gl.uniform1f(loc.sky.uThermal, thermal);

      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      gl.enableVertexAttribArray(loc.sky.aPos);
      gl.vertexAttribPointer(loc.sky.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);

      // 2B. Lit World, Terrain, Buildings & Articulated Vehicles
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      gl.useProgram(worldProg);
      gl.uniformMatrix4fv(loc.world.uVP, false, vpMat);
      gl.uniformMatrix4fv(loc.world.uLightVP, false, lightVP);
      gl.uniform1i(loc.world.uDetailTex, 0);
      gl.uniform1i(loc.world.uShadowMap, 1);
      gl.uniform1f(loc.world.uHasShadow, state.hasShadow ? 1.0 : 0.0);
      gl.uniform1f(loc.world.uShadowTexel, 1.0 / state.shadowSize);
      gl.uniform3f(loc.world.uCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
      gl.uniform3f(loc.world.uSunDir, sunNorm.x, sunNorm.y, sunNorm.z);
      gl.uniform3f(loc.world.uSunColor, cfg.sunColor[0], cfg.sunColor[1], cfg.sunColor[2]);
      gl.uniform3f(loc.world.uAmbientSky, cfg.ambientSky[0], cfg.ambientSky[1], cfg.ambientSky[2]);
      gl.uniform3f(loc.world.uAmbientGround, cfg.ambientGround[0], cfg.ambientGround[1], cfg.ambientGround[2]);
      gl.uniform3f(loc.world.uFogColor, cfg.fogColor[0], cfg.fogColor[1], cfg.fogColor[2]);
      gl.uniform1f(loc.world.uFogDensity, cfg.fogDensity);
      gl.uniform1f(loc.world.uThermal, thermal);

      if (state.hasShadow) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      }

      // Upload up to 4 dynamic combat point lights
      var dLights = scene.dynamicLights || [];
      for (var li = 0; li < 4; li++) {
        if (li < dLights.length) {
          var dl = dLights[li];
          lightsPosArr[li * 4] = dl.x;
          lightsPosArr[li * 4 + 1] = dl.y;
          lightsPosArr[li * 4 + 2] = dl.z;
          lightsPosArr[li * 4 + 3] = dl.radius;
          lightsColArr[li * 3] = dl.r;
          lightsColArr[li * 3 + 1] = dl.g;
          lightsColArr[li * 3 + 2] = dl.b;
        } else {
          lightsPosArr[li * 4 + 3] = 0;
        }
      }
      gl.uniform4fv(loc.world.uLightsPos, lightsPosArr);
      gl.uniform3fv(loc.world.uLightsCol, lightsColArr);

      // Draw terrain & static buildings
      drawWorldMesh(terrainMesh, identMat, [1, 1, 1], 0, 0, 0.0, terrainTex);
      drawWorldMesh(structuresMesh, identMat, [1, 1, 1], 0, 0, 0.05, armorTex);

      // Spinning radar dishes atop towers
      for (var bi = 0; bi < currentTerrain.buildings.length; bi++) {
        var b = currentTerrain.buildings[bi];
        if (b.kind === 'radar_tower' || b.kind === 'tower') {
          Math3D.mat4FromYawPitchRoll(mPart, b.x, b.y + b.h, b.z, time * (b.kind === 'radar_tower' ? 1.4 : 0.8), 0, 0, 1, 1, 1);
          drawWorldMesh(radarMesh, mPart, [1, 1, 1], 0, 0, 0.2, armorTex);
        }
      }

      // Destructible explosive red fuel tanks
      for (var fi = 0; fi < currentTerrain.fuelTanks.length; fi++) {
        var ft = currentTerrain.fuelTanks[fi];
        if (!ft.alive) continue;
        Math3D.mat4FromYawPitchRoll(mPart, ft.x, ft.y, ft.z, 0, 0, 0, 1, 1, 1);
        drawWorldMesh(fuelMesh, mPart, [1, 1, 1], 1 - ft.hp / ft.maxHp, 0, 0.65, armorTex);
      }

      // Supply Drop Crates
      var crates = scene.crates || [];
      for (var ci = 0; ci < crates.length; ci++) {
        var cr = crates[ci];
        if (!cr.active) continue;
        var bob = Math.sin(time * 3.0 + ci) * 0.25;
        Math3D.mat4FromYawPitchRoll(mPart, cr.x, cr.y + bob, cr.z, time * 1.1, 0, 0, 1, 1, 1);
        drawWorldMesh(crateMesh, mPart, [1, 1, 1], 0, 0, 0.55, armorTex);
      }

      // Articulated Vehicles (Tanks & Helicopters)
      var vehicles = scene.vehicles || [];
      for (var vi = 0; vi < vehicles.length; vi++) {
        var v = vehicles[vi];
        if (v.hidden) continue;
        drawVehicle(v, false, time);
      }

      // 2C. Animated Reflective Water
      if (waterMesh && currentTerrain.mapId !== 'citadel') {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);
        gl.useProgram(waterProg);
        gl.uniformMatrix4fv(loc.water.uVP, false, vpMat);
        gl.uniform1f(loc.water.uTime, time);
        gl.uniform3f(loc.water.uCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
        gl.uniform3f(loc.water.uSunDir, sunNorm.x, sunNorm.y, sunNorm.z);
        gl.uniform3f(loc.water.uSunColor, cfg.sunColor[0], cfg.sunColor[1], cfg.sunColor[2]);
        gl.uniform3f(loc.water.uWaterColor, cfg.waterColor[0], cfg.waterColor[1], cfg.waterColor[2]);
        gl.uniform3f(loc.water.uSkyHorizon, cfg.skyHorizon[0], cfg.skyHorizon[1], cfg.skyHorizon[2]);
        gl.uniform3f(loc.water.uFogColor, cfg.fogColor[0], cfg.fogColor[1], cfg.fogColor[2]);
        gl.uniform1f(loc.water.uFogDensity, cfg.fogDensity);
        gl.uniform1f(loc.water.uThermal, thermal);

        gl.bindBuffer(gl.ARRAY_BUFFER, waterMesh.posBuf);
        gl.enableVertexAttribArray(loc.water.aPos);
        gl.vertexAttribPointer(loc.water.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, waterMesh.uvBuf);
        gl.enableVertexAttribArray(loc.water.aUv);
        gl.vertexAttribPointer(loc.water.aUv, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, waterMesh.idxBuf);
        gl.drawElements(gl.TRIANGLES, waterMesh.indexCount, waterMesh.indexType, 0);
        gl.disable(gl.BLEND);
      }

      // 2D. Alpha-Blended FX (Ground contact shadows, helicopter spinning rotor blur disc, smoke, dust)
      gl.disable(gl.CULL_FACE);
      resetFX();
      // Contact shadows & high-RPM rotor motion-blur disc
      for (var hi = 0; hi < vehicles.length; hi++) {
        var hv = vehicles[hi];
        if (hv.hidden) continue;
        var gh = currentTerrain.getHeight(hv.x, hv.z) + 0.16;
        if (hv.category === 'heli') {
          var agl = Math.max(0, hv.y - gh);
          var shadowAlpha = Math3D.clamp(0.46 - agl * 0.0048, 0.06, 0.46);
          var shadowRad = 5.4 + agl * 0.065;
          pushGroundDisc(hv.x, gh, hv.z, shadowRad, 0, 0.04, 0.05, 0.06, shadowAlpha);
          // Translucent spinning rotor motion-blur disc above fuselage!
          if (hv.alive) {
            pushGroundDisc(hv.x, hv.y + 1.84, hv.z, 6.2, 2, 0.15, 0.17, 0.18, 0.24);
          }
        } else {
          pushGroundDisc(hv.x, gh, hv.z, 4.6, 0, 0.03, 0.03, 0.03, 0.34);
        }
      }

      var particles = scene.particles || [];
      for (var pi = 0; pi < particles.length; pi++) {
        var pt = particles[pi];
        if (pt.additive) continue;
        var lifeT = 1 - pt.life / pt.maxLife;
        var alpha = pt.alpha * (1 - lifeT * lifeT);
        if (alpha <= 0.01) continue;
        var sz = Math3D.lerp(pt.size0, pt.size1, lifeT);
        pushBillboard(pt.x, pt.y, pt.z, sz, camRight, camUp, pt.sprite || 0, pt.r, pt.g, pt.b, alpha);
      }
      flushFX(false);

      // 2E. Additive Blazing FX (Fireballs, Shockwave rings, Muzzle Flashes, Supersonic Tracers, Missiles, Flares!)
      resetFX();
      for (var ai = 0; ai < particles.length; ai++) {
        var ap = particles[ai];
        if (!ap.additive) continue;
        var aLife = 1 - ap.life / ap.maxLife;
        var aAlpha = ap.alpha * (1 - aLife);
        if (aAlpha <= 0.01) continue;
        var aSz = Math3D.lerp(ap.size0, ap.size1, aLife);
        if (ap.groundRing) {
          pushGroundDisc(ap.x, ap.y, ap.z, aSz * 0.65, 2, ap.r, ap.g, ap.b, aAlpha);
        } else {
          pushBillboard(ap.x, ap.y, ap.z, aSz, camRight, camUp, ap.sprite || 1, ap.r, ap.g, ap.b, aAlpha);
        }
      }

      // Active Projectiles & Missiles as high-contrast glowing 3D tracer streaks!
      var projectiles = scene.projectiles || [];
      for (var pri = 0; pri < projectiles.length; pri++) {
        var prj = projectiles[pri];
        var tailLen = prj.type === 'shell' ? 0.085 : prj.type === 'missile' ? 0.065 : 0.055;
        var pTail = {
          x: prj.x - prj.vx * tailLen,
          y: prj.y - prj.vy * tailLen,
          z: prj.z - prj.vz * tailLen
        };
        var pHead = { x: prj.x, y: prj.y, z: prj.z };
        if (prj.type === 'shell') {
          pushRibbon(pTail, pHead, 0.34, cam.pos, 1.0, 0.85, 0.38, 0.98);
          pushBillboard(prj.x, prj.y, prj.z, 2.2, camRight, camUp, 3, 1.0, 0.82, 0.45, 0.95);
        } else if (prj.type === 'missile' || prj.type === 'rocket') {
          pushRibbon(pTail, pHead, 0.42, cam.pos, 1.0, 0.56, 0.18, 0.95);
          pushBillboard(prj.x, prj.y, prj.z, 2.8, camRight, camUp, 3, 1.0, 0.72, 0.30, 1.0);
        } else {
          // AA Flak & 30mm / 12.7mm tracers
          var tc = prj.team === 'blue' ? [0.60, 0.92, 1.0] : [1.0, 0.74, 0.32];
          pushRibbon(pTail, pHead, prj.type === 'flak' ? 0.24 : 0.16, cam.pos, tc[0], tc[1], tc[2], 0.92);
        }
      }

      // Sizzling Thermal IR Flares!
      var flares = scene.flares || [];
      for (var fli = 0; fli < flares.length; fli++) {
        var fl = flares[fli];
        pushBillboard(fl.x, fl.y, fl.z, 3.6, camRight, camUp, 3, 1.0, 0.95, 0.72, 1.0);
      }

      flushFX(true);

      if (scene.hudCanvas) drawHudOverlay(scene.hudCanvas);

      return {
        vp: vpMat,
        view: viewMat,
        proj: projMat,
        camFwd: camFwd,
        camRight: camRight,
        camUp: camUp
      };
    }

    state.ready = true;

    return {
      ready: true,
      hasShadow: state.hasShadow,
      resize: resize,
      loadTerrain: loadTerrain,
      render: render,
      blitHud: drawHudOverlay,
      destroy: function () {
        deleteMeshGPU(terrainMesh);
        deleteMeshGPU(structuresMesh);
        deleteMeshGPU(waterMesh);
      }
    };
  }

  var exported = {
    createWebGLRenderer: createWebGLRenderer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.IronSkies = root.IronSkies || {};
    root.IronSkies.WebGLRenderer = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : global);
