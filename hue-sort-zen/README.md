# 🌈 极简色感 · 渐变大师 (Hue Sort Zen)

一款零依赖、画廊级极简美学、支持**微信小游戏 + 浏览器双端运行**的色彩感知排序益智游戏。

## 核心亮点

- **OKLab 感知均匀色彩插值 (`src/hue-engine.js`)**：内置精确的 sRGB ↔ OKLab 转换与四角色板双线性插值（`bilinearOklab`），过渡始终丝滑通透，彻底告别 RGB 中间区发灰发脏。
- **18 套馆藏级四角色板 + 无尽 OKLCH 程序化色板**：收录「京都日落、莫兰迪晨雾、北极极光、地中海夏风、抹茶樱花、琥珀拿铁、深海珊瑚、薰衣草田、落日熔金、青瓷烟雨、赛博桃紫、森林苔藓、热带芒果、冰川蓝调、复古胶片、霓虹紫夜、玫瑰海盐、青柚苏打」等诗意色卡，后续关卡通过 OKLCH 色彩空间自动生成色域安全的和谐画作。
- **5 种锚点阵型 & 数学精确最少步数**：支持 `corners`（四角锚点）、`borders_lr`（左右锚边）、`cross`（十字星锚）、`diagonals`（对角锚线）、`frame`（画框锚边），通过置换环分解（`minSwaps = movableCount - cycleCount`）计算严格理论最少交换步数。
- **每日色觉挑战 & 裂变战报**：按 `YYYY-MM-DD` 全网同题 `6×6` 精细色感测试，依据 `步数 / 理论最少步数` 评定色觉段位（`🎨 莫奈级绝对色觉` / `✨ 首席视觉设计师` / `👀 精准辨色大师` / `🌈 色彩探索者`），生成自带 OKLab 匹配色条的不剧透 Emoji 战绩卡。
- **丝滑双操作 & 禅意五声音阶音效**：支持**轻点互换**（浮起 + 曲线飞入动效）与**直接拖拽交换**；内置零资源 WebAudio 五声音阶马林巴/竖琴音效，音高随网格坐标平滑变化，通关触发全盘光芒波动与竖琴琶音瀑布。
- **商业化与小游戏适配就绪**：适配微信右上角胶囊安全区（`menu.bottom + 6`）；`👁 预览原图` 与 `💡 自动归位` 均享首用免费 + 激励视频广告位（`wx.createRewardedVideoAd`），支持一键分享微信群与浏览器剪贴板复制。

## 本地浏览器试玩

```bash
cd /home/ly/SPACE_HDD/tiny_games/hue-sort-zen
python3 -m http.server 8082
```

打开浏览器访问：`http://localhost:8082/web/index.html`

## 运行语法与算法验证

```bash
npm run test:game
```

## 微信小游戏上线

1. 将 `project.config.json` 中的 `"appid": "touristappid"` 替换为你的小游戏 AppID。
2. 开通流量主后，在 `game.js` 填写 `REWARDED_AD_UNIT_ID`。
3. 使用**微信开发者工具**导入本目录，或运行 `npm run wx:preview` / `npm run wx:upload` 完成预览与上传。
