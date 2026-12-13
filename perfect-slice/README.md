# 完美一刀切 · 50/50 几何等分 (Perfect Slice)

零依赖、零美术外链的 **微信小游戏 + 浏览器双端可运行** 极简几何解压切分游戏。采用包豪斯 / 日式折纸美学，内置精确耳切三角剖分与 Sutherland-Hodgman 半平面裁剪引擎。

## 核心玩法与特色

- **精确任意多边形切分引擎 (`src/geometry.js`)**
  - 支持凸多边形与任意凹多边形（20 个精选几何体 + 无限关卡程序化凹凸晶石）。
  - 通过耳切三角剖分 (`triangulate`) + Sutherland-Hodgman 半平面裁剪计算严格面积与质心，`areaA + areaB === totalArea`。
  - 未有效切穿图形（任一侧 `< 1%`）自动反弹提示，不扣重切机会。
- **经典 50/50 闯关模式**
  - 容差逐级收紧：Lv 1 `±5.0%` → Lv 5 `±2.5%` → Lv 10+ `±1.2%`。
  - 误差 `≤ 0.3%` 触发 **💎 神级平分!** 并获得连胜加成。
  - **🔴 红点双分关卡 (Lv 4, 7, 10...)**：单刀必须同时把两颗红点分离到刀线两侧，且满足面积等分要求。
- **每日五刀挑战 (`每日五刀`)**
  - 按 `YYYY-MM-DD` 全球同种子生成 5 个固定几何图形，结算 5 刀累计总误差、平均精准度与可分享战报卡片。
- **微信小游戏完整适配 (`src/platform.js`, `src/audio.js`)**
  - `390x844` 逻辑竖屏画布，动态适配微信右上角胶囊安全区 (`menu.bottom + 6`)。
  - 零外部音频文件，基于 `wx.createWebAudioContext` / `WebAudio` 实时合成刀锋切纸、计数器滴答与神级和弦音效。
  - 内置 `wx.shareAppMessage` + 剪贴板降级分享、`wx.createRewardedVideoAd` 激励重切/保连击接口。

## 本地运行与验证

### 1. 语法与几何/端到端自检
```bash
node -c game.js src/*.js scripts/*.js
node scripts/verify-game.js
```

### 2. 浏览器试玩
```bash
npm run dev
# 访问 http://localhost:8083/web/
```

### 3. 微信开发者工具 / CI 发布
- 用微信开发者工具直接导入项目根目录 `perfect-slice/` 即可真机预览。
- CI 上传：`WX_APPID=xxx WX_KEY=./private.key npm run wx:preview`
