#!/usr/bin/env node
'use strict';

// 打包纯静态试玩包：只收运行必需文件（web/ 入口 + src/ 脚本），
// 不带 node_modules、scripts、server、miniprogram 等源码/服务端内容。

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var root = __dirname ? path.resolve(__dirname, '..') : process.cwd();
var dist = path.join(root, 'dist');

var GAMES = [
  'arrow-escape-pop',
  'daily-logic-puzzles',
  'drop7-chain',
  'hue-sort-zen',
  'iron-skies-3d',
  'neon-laser-box',
  'neon-rush-nfs',
  'perfect-slice',
  'rush-hour-metro',
  'sandtris-flow'
];

function rmrf(p) {
  if (!fs.existsSync(p)) return;
  fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(from, to, filter) {
  if (!fs.existsSync(from)) return 0;
  fs.mkdirSync(to, { recursive: true });
  var count = 0;
  var entries = fs.readdirSync(from, { withFileTypes: true });
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    var src = path.join(from, e.name);
    var dst = path.join(to, e.name);
    if (e.isDirectory()) {
      count += copyDir(src, dst, filter);
      continue;
    }
    if (filter && !filter(e.name)) continue;
    fs.copyFileSync(src, dst);
    count++;
  }
  return count;
}

function onlyJs(name) {
  return /\.js$/.test(name);
}

// GitHub Pages 也直接提供源码目录下的 web 入口，复制前同步其脚本版本。
function versionScripts(gameDir) {
  var entry = path.join(gameDir, 'web', 'index.html');
  var html = fs.readFileSync(entry, 'utf8');
  var updated = html.replace(
    /(<script\s+src=["']\.\.\/src\/)([\w.-]+\.js)(?:\?v=[\w.-]+)?(?=["'])/g,
    function (match, prefix, file) {
      var content = fs.readFileSync(path.join(gameDir, 'src', file));
      var version = crypto.createHash('sha256').update(content).digest('hex').slice(0, 12);
      return prefix + file + '?v=' + version;
    }
  );
  if (updated !== html) fs.writeFileSync(entry, updated);
}

// 云端塔按依赖顺序更新 ES 模块引用，子模块变化时入口版本也会更新。
function versionTower(gameDir) {
  const versions = new Map();
  function visit(file) {
    if (versions.has(file)) {
      if (!versions.get(file)) throw new Error('模块循环引用 ' + file);
      return versions.get(file);
    }
    versions.set(file, null);
    const source = fs.readFileSync(file, 'utf8');
    let updated = source;
    if (file.endsWith('.html') || file.startsWith(path.join(gameDir, 'src') + path.sep)) {
      const refs = file.endsWith('.html')
        ? /((?:href|src)=["'])(\.\/[\w./-]+\.(?:js|css))(?:\?v=[\w.-]+)?(?=["'])/g
        : /(\bfrom\s+["'])(\.\/[\w./-]+\.js)(?:\?v=[\w.-]+)?(?=["'])/g;
      updated = source.replace(refs, function (_, prefix, dep) {
        return prefix + dep + '?v=' + visit(path.resolve(path.dirname(file), dep));
      });
      if (updated !== source) fs.writeFileSync(file, updated);
    }
    const hash = crypto.createHash('sha256').update(updated).digest('hex').slice(0, 12);
    versions.set(file, hash);
    return hash;
  }
  visit(path.join(gameDir, 'index.html'));
}

rmrf(dist);
fs.mkdirSync(dist, { recursive: true });

var report = [];
var total = 0;

for (var g = 0; g < GAMES.length; g++) {
  var id = GAMES[g];
  var srcGame = path.join(root, id);
  var dstGame = path.join(dist, id);
  if (!fs.existsSync(path.join(srcGame, 'web', 'index.html'))) {
    report.push(['跳过', id, '0 KB']);
    continue;
  }
  var n = 0;
  if (['arrow-escape-pop', 'daily-logic-puzzles', 'drop7-chain'].indexOf(id) !== -1) versionScripts(srcGame);
  n += copyDir(path.join(srcGame, 'web'), path.join(dstGame, 'web'), null);
  n += copyDir(path.join(srcGame, 'src'), path.join(dstGame, 'src'), onlyJs);
  if (id === 'drop7-chain') {
    n += copyDir(path.join(srcGame, 'assets'), path.join(dstGame, 'assets'), function (name) {
      return name === 'orbit.mp3';
    });
  }
  var bytes = 0;
  function walk(p) {
    fs.readdirSync(p, { withFileTypes: true }).forEach(function (e) {
      var f = path.join(p, e.name);
      if (e.isDirectory()) walk(f);
      else bytes += fs.statSync(f).size;
    });
  }
  walk(dstGame);
  total += bytes;
  report.push(['打包', id, (bytes / 1024).toFixed(0) + ' KB', n + ' 文件']);
}

// wobble-sky-tower 结构与其它项目不同（没有 web/ 子目录）
var wobSrc = path.join(root, 'wobble-sky-tower');
if (fs.existsSync(path.join(wobSrc, 'index.html'))) {
  versionTower(wobSrc);
  var wobDst = path.join(dist, 'wobble-sky-tower');
  fs.mkdirSync(wobDst, { recursive: true });
  fs.copyFileSync(path.join(wobSrc, 'index.html'), path.join(wobDst, 'index.html'));
  if (fs.existsSync(path.join(wobSrc, 'style.css'))) {
    fs.copyFileSync(path.join(wobSrc, 'style.css'), path.join(wobDst, 'style.css'));
  }
  copyDir(path.join(wobSrc, 'src'), path.join(wobDst, 'src'), onlyJs);
  copyDir(path.join(wobSrc, 'vendor'), path.join(wobDst, 'vendor'), onlyJs);
  var wobBytes = 0;
  (function walk2(p) {
    fs.readdirSync(p, { withFileTypes: true }).forEach(function (e) {
      var f = path.join(p, e.name);
      if (e.isDirectory()) walk2(f);
      else wobBytes += fs.statSync(f).size;
    });
  })(wobDst);
  total += wobBytes;
  report.push(['打包', 'wobble-sky-tower', (wobBytes / 1024).toFixed(0) + ' KB']);
}

// 试玩中心首页
var indexSrc = path.join(root, 'index.html');
if (fs.existsSync(indexSrc)) {
  fs.copyFileSync(indexSrc, path.join(dist, 'index.html'));
  report.push(['复制', 'index.html', '']);
}

for (var r = 0; r < report.length; r++) {
  console.log(report[r].join('  '));
}
console.log('---');
console.log('输出目录: ' + dist);
console.log('总计: ' + (total / 1024).toFixed(0) + ' KB');
