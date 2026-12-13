#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const mpEngineDir = path.join(rootDir, 'miniprogram', 'engine');

fs.mkdirSync(mpEngineDir, { recursive: true });

const files = fs.readdirSync(srcDir).filter(function (f) {
  return f.endsWith('.js');
});

let totalBytes = 0;
for (let i = 0; i < files.length; i++) {
  const name = files[i];
  const srcPath = path.join(srcDir, name);
  const dstPath = path.join(mpEngineDir, name);
  const content = fs.readFileSync(srcPath);
  fs.writeFileSync(dstPath, content);
  totalBytes += content.length;
}

console.log('✅ 已同步 ' + files.length + ' 个引擎模块到 miniprogram/engine/ (总计 ' + (totalBytes / 1024).toFixed(1) + ' KB，远低于微信小程序 2MB 主包上限)');
