#!/usr/bin/env node
'use strict';

// 只对外提供 dist/ 构建产物的极简静态服务器，专供公网隧道使用。
// 安全约束：
//   1) 默认只绑定 127.0.0.1，局域网内其它设备无法直连，只有隧道能访问。
//   2) 只服务 dist/ 目录，源码、server/、scripts/、package.json 一律不可达。
//   3) 禁止目录列表，未知路径统一 404。
//   4) 拒绝路径穿越，只放行白名单后缀。

var http = require('http');
var fs = require('fs');
var path = require('path');

var ROOT = path.resolve(__dirname, '..', 'dist');
var PORT = parseInt(process.env.PORT, 10) || 8090;
var HOST = process.env.HOST || '127.0.0.1';
// 可选访问口令：设置后需 HTTP Basic Auth 才能访问，避免隧道链接被转发后任人进入。
var AUTH_USER = process.env.BASIC_USER || '';
var AUTH_PASS = process.env.BASIC_PASS || '';

var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function resolveSafe(urlPath) {
  var decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch (_) {
    return null;
  }
  if (decoded.indexOf('\0') >= 0) return null;
  var rel = path.normalize(decoded).replace(/^([/\\])+/, '');
  var full = path.join(ROOT, rel);
  var resolved = path.resolve(full);
  // 必须是 dist 内部路径，且不能是 dist 之外的软链目标
  if (resolved !== ROOT && resolved.indexOf(ROOT + path.sep) !== 0) return null;
  return resolved;
}

function checkAuth(req, res) {
  if (!AUTH_USER) return true;
  var header = req.headers.authorization || '';
  if (header.indexOf('Basic ') === 0) {
    var decoded = '';
    try {
      decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    } catch (_) {
      decoded = '';
    }
    var sep = decoded.indexOf(':');
    if (sep >= 0 && decoded.slice(0, sep) === AUTH_USER && decoded.slice(sep + 1) === AUTH_PASS) {
      return true;
    }
  }
  res.writeHead(401, {
    'WWW-Authenticate': 'Basic realm="iron-skies-preview", charset="UTF-8"',
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end('需要访问口令');
  return false;
}

function handle(req, res) {
  if (!checkAuth(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method Not Allowed');
    return;
  }
  var urlPath = req.url || '/';
  var target = resolveSafe(urlPath);
  if (!target) {
    send(res, 400, 'Bad Request');
    return;
  }

  var stat;
  try {
    stat = fs.statSync(target);
  } catch (_) {
    send(res, 404, 'Not Found');
    return;
  }

  if (stat.isDirectory()) {
    var indexFile = path.join(target, 'index.html');
    if (!fs.existsSync(indexFile)) {
      // 不提供目录列表
      send(res, 404, 'Not Found');
      return;
    }
    target = indexFile;
    try { stat = fs.statSync(target); } catch (_) { send(res, 404, 'Not Found'); return; }
  }

  var ext = path.extname(target).toLowerCase();
  if (!MIME[ext]) {
    send(res, 404, 'Not Found');
    return;
  }

  res.writeHead(200, {
    'Content-Type': MIME[ext],
    'Content-Length': stat.size,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(target).pipe(res);
}

if (!fs.existsSync(ROOT)) {
  console.error('找不到构建产物目录：' + ROOT + '，请先运行 node scripts/build-dist.js');
  process.exit(1);
}

http.createServer(handle).listen(PORT, HOST, function () {
  console.log('静态试玩服务已启动');
  console.log('  目录: ' + ROOT);
  console.log('  地址: http://' + HOST + ':' + PORT + '/');
  console.log('  目录列表: 已禁用');
  console.log('  访问口令: ' + (AUTH_USER ? '已启用（用户 ' + AUTH_USER + '）' : '未启用（建议隧道场景设置 BASIC_USER / BASIC_PASS）'));
});
