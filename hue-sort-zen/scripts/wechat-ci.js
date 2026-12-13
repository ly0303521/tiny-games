#!/usr/bin/env node
const path = require('path');
const fs = require('fs');

let ci;
try {
  ci = require('miniprogram-ci');
} catch (err) {
  console.error('❌ 未安装 miniprogram-ci！请先切换到 Node 18/20+ 后运行：npm install -D miniprogram-ci');
  process.exit(1);
}

const action = process.argv[2] || 'preview';
const appid = process.env.WX_APPID;
const keyPath = process.env.WX_KEY;
const version = process.env.WX_VER || '0.1.0';
const desc = process.env.WX_DESC || '极简色感 · 渐变大师 (Hue Sort Zen)';

if (!appid || !keyPath) {
  console.error('❌ 请通过环境变量传入 WX_APPID 和 WX_KEY');
  process.exit(1);
}

const resolvedKey = path.resolve(process.cwd(), keyPath);
if (!fs.existsSync(resolvedKey)) {
  console.error('❌ 找不到代码上传密钥文件：' + resolvedKey);
  process.exit(1);
}

const project = new ci.Project({
  appid: appid,
  type: 'miniGame',
  projectPath: path.resolve(__dirname, '..'),
  privateKeyPath: resolvedKey,
  ignores: ['node_modules/**/*', 'web/**/*', 'scripts/**/*', 'README.md', 'package*.json']
});

(async function () {
  try {
    if (action === 'preview') {
      const qrPath = path.resolve(__dirname, '../preview-qr.jpg');
      await ci.preview({
        project: project,
        desc: desc,
        setting: { es6: true, minify: true },
        qrcodeFormat: 'image',
        qrcodeOutputDest: qrPath,
        onProgressUpdate: console.log
      });
      console.log('✅ 真机预览二维码已生成：' + qrPath);
    } else if (action === 'upload') {
      await ci.upload({
        project: project,
        version: version,
        desc: desc,
        setting: { es6: true, minify: true },
        onProgressUpdate: console.log
      });
      console.log('✅ 已成功上传微信小游戏版本 ' + version);
    } else {
      console.error('未知操作：' + action);
      process.exit(1);
    }
  } catch (e) {
    console.error('❌ 执行失败：', e);
    process.exit(1);
  }
})();
