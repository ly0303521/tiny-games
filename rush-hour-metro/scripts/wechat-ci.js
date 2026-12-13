#!/usr/bin/env node
/**
 * 微信小游戏命令行预览/上传脚本（基于官方 miniprogram-ci）
 * 使用前请先：
 *   1. 使用 Node 18/20+（如 nvm use 20）
 *   2. npm install -D miniprogram-ci
 *   3. 去微信公众平台「开发管理 -> 开发设置 -> 小程序代码上传」下载私钥文件并配置 IP 白名单
 *   4. 执行示例：
 *      WX_APPID=wx你的appid WX_KEY=./private.wx你的appid.key npm run wx:preview
 *      WX_APPID=wx你的appid WX_KEY=./private.wx你的appid.key WX_VER=0.1.0 npm run wx:upload
 */
const path = require('path');
const fs = require('fs');

let ci;
try {
  ci = require('miniprogram-ci');
} catch (err) {
  console.error('❌ 未安装 miniprogram-ci！请先切换到 Node 18/20+ 后运行：');
  console.error('   npm install -D miniprogram-ci');
  process.exit(1);
}

const action = process.argv[2] || 'preview';
const appid = process.env.WX_APPID;
const keyPath = process.env.WX_KEY;
const version = process.env.WX_VER || '0.1.0';
const desc = process.env.WX_DESC || '早高峰挤地铁 MVP';

if (!appid || !keyPath) {
  console.error('❌ 请通过环境变量传入 WX_APPID 和 WX_KEY：');
  console.error('   WX_APPID=wx1234567890 WX_KEY=./private.wx1234567890.key npm run wx:' + action);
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
      console.log('✅ 已成功上传微信小游戏版本 ' + version + '！请前往公众平台提交审核或设为体验版。');
    } else {
      console.error('未知操作：' + action + '（仅支持 preview 或 upload）');
      process.exit(1);
    }
  } catch (e) {
    console.error('❌ 执行失败：', e);
    process.exit(1);
  }
})();
