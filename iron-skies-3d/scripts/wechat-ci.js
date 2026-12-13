#!/usr/bin/env node
'use strict';

var path = require('path');
var fs = require('fs');

var ci;
try {
  ci = require('miniprogram-ci');
} catch (err) {
  console.error('未安装 miniprogram-ci。请先运行：npm install -D miniprogram-ci');
  process.exit(1);
}

var action = process.argv[2] || 'preview';
var appid = process.env.WX_APPID;
var keyPath = process.env.WX_KEY;
var version = process.env.WX_VER || '1.0.0';
var desc = process.env.WX_DESC || '铁翼雷霆 3D';

if (!appid || !keyPath) {
  console.error('请通过环境变量传入 WX_APPID 和 WX_KEY');
  process.exit(1);
}

var resolvedKey = path.resolve(process.cwd(), keyPath);
if (!fs.existsSync(resolvedKey)) {
  console.error('找不到代码上传密钥：' + resolvedKey);
  process.exit(1);
}

var isMiniProgram = action === 'mp-preview' || action === 'mp-upload';
var project = new ci.Project({
  appid: appid,
  type: isMiniProgram ? 'miniProgram' : 'miniGame',
  projectPath: isMiniProgram ? path.resolve(__dirname, '../miniprogram') : path.resolve(__dirname, '..'),
  privateKeyPath: resolvedKey,
  ignores: isMiniProgram
    ? ['node_modules/**/*']
    : ['node_modules/**/*', 'web/**/*', 'miniprogram/**/*', 'scripts/**/*', 'server/**/*', 'README.md', 'package*.json']
});

var preview = action === 'preview' || action === 'mp-preview';
var task = preview
  ? ci.preview({ project: project, desc: desc, setting: { es6: true, minify: true }, qrcodeFormat: 'image', qrcodeOutputDest: path.resolve(__dirname, '../preview.jpg') })
  : ci.upload({ project: project, version: version, desc: desc, setting: { es6: true, minify: true } });

task.then(function () {
  console.log(preview ? '预览二维码已生成' : '上传完成 ' + version);
}).catch(function (err) {
  console.error(err);
  process.exit(1);
});
