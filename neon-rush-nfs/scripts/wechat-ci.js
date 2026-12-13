#!/usr/bin/env node
'use strict';

const path = require('path');
const fs = require('fs');

let ci;
try {
  ci = require('miniprogram-ci');
} catch (err) {
  console.error('❌ 未安装 miniprogram-ci！请先运行：npm install -D miniprogram-ci');
  process.exit(1);
}

const action = process.argv[2] || 'preview';
const appid = process.env.WX_APPID;
const keyPath = process.env.WX_KEY;
const version = process.env.WX_VER || '1.0.0';
const desc = process.env.WX_DESC || '极速霓虹 · 街头狂飙';

if (!appid || !keyPath) {
  console.error('❌ 请通过环境变量传入 WX_APPID 和 WX_KEY');
  process.exit(1);
}

const resolvedKey = path.resolve(process.cwd(), keyPath);
if (!fs.existsSync(resolvedKey)) {
  console.error('❌ 找不到代码上传密钥文件：' + resolvedKey);
  process.exit(1);
}

const isMiniProgram = action === 'mp-preview' || action === 'mp-upload';
const project = new ci.Project({
  appid: appid,
  type: isMiniProgram ? 'miniProgram' : 'miniGame',
  projectPath: isMiniProgram ? path.resolve(__dirname, '../miniprogram') : path.resolve(__dirname, '..'),
  privateKeyPath: resolvedKey,
  ignores: isMiniProgram
    ? ['node_modules/**/*']
    : ['node_modules/**/*', 'web/**/*', 'miniprogram/**/*', 'scripts/**/*', 'README.md', 'package*.json']
});

(async function () {
  try {
    if (action === 'preview' || action === 'mp-preview') {
      const qrPath = path.resolve(__dirname, isMiniProgram ? '../preview-mp-qr.jpg' : '../preview-qr.jpg');
      await ci.preview({
        project: project,
        desc: desc,
        setting: { es6: true, minify: true },
        qrcodeFormat: 'image',
        qrcodeOutputDest: qrPath,
        onProgressUpdate: console.log
      });
      console.log('✅ 真机预览二维码已生成：' + qrPath);
    } else if (action === 'upload' || action === 'mp-upload') {
      await ci.upload({
        project: project,
        version: version,
        desc: desc,
        setting: { es6: true, minify: true },
        onProgressUpdate: console.log
      });
      console.log('✅ 已成功上传版本 ' + version + ' (' + (isMiniProgram ? '微信小程序' : '微信小游戏') + ')');
    } else {
      console.error('未知操作：' + action + '（支持 preview / upload / mp-preview / mp-upload）');
      process.exit(1);
    }
  } catch (e) {
    console.error('❌ 执行失败：', e);
    process.exit(1);
  }
})();
