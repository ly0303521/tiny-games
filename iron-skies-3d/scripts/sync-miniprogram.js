#!/usr/bin/env node
'use strict';

var fs = require('fs');
var path = require('path');

var rootDir = path.resolve(__dirname, '..');
var srcDir = path.join(rootDir, 'src');
var mpEngineDir = path.join(rootDir, 'miniprogram', 'engine');

fs.mkdirSync(mpEngineDir, { recursive: true });

var files = fs.readdirSync(srcDir).filter(function (f) {
  return f.endsWith('.js');
});

var totalBytes = 0;
for (var i = 0; i < files.length; i++) {
  var name = files[i];
  var content = fs.readFileSync(path.join(srcDir, name));
  fs.writeFileSync(path.join(mpEngineDir, name), content);
  totalBytes += content.length;
}

console.log('已同步 ' + files.length + ' 个引擎模块到 miniprogram/engine/（' + (totalBytes / 1024).toFixed(1) + ' KB）');
