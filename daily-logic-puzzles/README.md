# 👑⚡☀️ 每日逻辑 · 皇冠 / 连线 / 日月平衡 (Queens & Zip & Tango)

一款专为个人开发者打造的**零美术、零文案、算法无限出题**的极简每日益智微信小游戏，集合三款海外极度火爆的社交逻辑玩法：**皇冠谜题 (Queens)**、**极速连线 (Zip)** 与 **日月平衡 (Tango)**。

## 核心亮点
* **全网每日三连题**：基于当日日期（`YYYY-MM-DD`）的确定性随机种子，所有玩家每天解完全相同的三道题，自带群聊对比手速的社交属性。
* **100% 数学验证唯一解**：
  * **Queens 引擎**（`src/queens-engine.js`）：MRV 精确求解器校验，保证每道题有且仅有 1 个唯一解；支持单击标 `×`、再点放 `👑`、按住拖动批量标 `×`、右键直放皇冠、实时冲突检测与「自动标×」开关。
  * **Zip 引擎**（`src/zip-engine.js`）：Backbite 哈密顿路径生成 + 墙壁/关键点迭代收紧算法，保证唯一解；支持丝滑一笔画拖动、反向拖动/点击旧格快速回退，漏格自动黄框高亮提醒。
  * **Tango 引擎**（`src/tango-engine.js`）：约束传播 + 唯一解回溯生成 `4×4 / 6×6 / 8×8` 日月平衡题，支持 `=`（同）/ `×`（异）边缘线索、矢量太阳月亮图标与实时三连/超额冲突高亮。
* **裂变与广告变现就绪**：
  * 通关自动生成**不剧透 Emoji 战绩卡**与连胜天数统计，支持一键分享微信群（浏览器端自动复制到剪贴板）。
  * 前 2 次提示免费，之后自动走 `platform.showRewardedAd` 激励视频广告位（开通流量主后在 `game.js` 填入 `REWARDED_AD_UNIT_ID` 即可变现）。

## 本地浏览器试玩
```bash
cd /home/ly/SPACE_HDD/tiny_games/daily-logic-puzzles
python3 -m http.server 8081
```
浏览器打开：`http://localhost:8081/web/index.html`

## 运行算法正确性压测
```bash
npm run test:puzzles
```

## 微信小游戏上线
1. 将 `project.config.json` 中的 `"appid": "touristappid"` 改为你的微信小游戏 AppID。
2. 开通流量主后，在 `game.js` 填写 `REWARDED_AD_UNIT_ID`。
3. 直接用**微信开发者工具**导入本目录即可预览、真机调试和提审上传。
