# 🚇 早高峰挤地铁（Rush Hour Metro Squeeze）

一款专为 **微信小游戏** 打造的零依赖 2D 软体物理挤压休闲游戏。支持**本地浏览器直接试玩**与**直接导入微信开发者工具 / `miniprogram-ci` 预览上线**。

## 玩法特色
* **软体人群物理**：自研 PBD 弹性人群挤压引擎，人挤人时会产生形变、脸贴玻璃、吐槽气泡与站台监控抓拍结算。
* **6 种真实打工人角色**：
  * **普通社畜 / 实习瘦子**：找缝就能塞。
  * **双肩包侠**：占巨大体积，**点击拍肩**让他抱包胸前，体积瞬间缩小！
  * **低头门神**：堵在门口摩擦力极大，**点击戳醒**他才会往里挪步。
  * **冰美式侠**：被挤过头会泼洒咖啡，触发周围人“嫌弃弹开”的连锁反应！
  * **买菜大妈**：超重质量，可当推土机顶开人群。
  * **下车乘客（红圈）**：中转站必须先把喊“借过！我要下车！”的人拖出车厢。
* **空地滑屏当推手**：在空地板上滑动即可化身日本“地铁推手”，一波把人群往里推！
* **全国地狱级地铁站**：北京通州北苑 → 上海世纪大道 → 北京西二旗 → 广州体育西路 → 深圳五和/车公庙 → 无尽早高峰模式。

---

## 一、 本地浏览器快速试玩（Linux 即可直接玩）
在项目根目录运行：
```bash
cd /home/ly/SPACE_HDD/tiny_games/rush-hour-metro
python3 -m http.server 8080
```
浏览器打开：`http://localhost:8080/web/index.html`

---

## 二、 放到微信上线的注意事项（小游戏 vs 小程序）
1. **账号类型提醒**：纯游戏上线微信平台需注册 **微信小游戏**（个人主体即可注册并开通广告流量主变现）；普通非游戏类目的微信小程序上架纯游戏通常会被审核驳回。本项目已直接按**微信小游戏标准目录结构**（`game.json` + `game.js` + `project.config.json`）构建，整包体积不到 60KB，零第三方运行时依赖。
2. **方式 A：微信开发者工具（推荐，Windows / macOS）**
   * 将 `project.config.json` 中的 `"appid": "touristappid"` 替换为你的小游戏 AppID。
   * 打开微信开发者工具 → 导入项目 → 选择本目录 `rush-hour-metro`，即可真机预览、调试、一键上传提审。
3. **方式 B：Linux 命令行直接真机预览/上传（`miniprogram-ci`）**
   * 切换到现代 Node 版本并安装官方 CI 依赖：
     ```bash
     export PATH="$HOME/.nvm/versions/node/v20.19.6/bin:$PATH"
     npm install -D miniprogram-ci
     ```
   * 前往微信公众平台「开发管理 → 开发设置 → 小程序代码上传」下载密钥 `private.<你的AppID>.key` 并配置本机 IP 白名单。
   * 生成真机扫码预览二维码或上传体验版：
     ```bash
     WX_APPID=wx你的AppID WX_KEY=./private.wx你的AppID.key npm run wx:preview
     WX_APPID=wx你的AppID WX_KEY=./private.wx你的AppID.key WX_VER=0.1.0 npm run wx:upload
     ```
