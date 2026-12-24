# 驰境 Chijing

一款在手机浏览器和 Android 上都能玩的 3D 竞速游戏：驾驶超跑探索秋谷、海岸、山城与雪岭，挑战环线、60 秒冲刺、3 分钟正式赛和联机对战。

- 网页版直接玩：https://chijing.yzz.me/play/?v=webmesh2
- Android 下载：https://github.com/langtete841/chijing-releases/releases/tag/v2.1.63
- 主页：https://chijing.yzz.me/

当前公开版本：v2.1.63（网页标记 v20261224-webmesh2）。

## 玩法与功能

- 4 张地图（秋谷 / 海岸 / 山城 / 雪岭）、普通单圈、60 秒冲刺、3 分钟正式赛、联机对战
- 联机：注册/登录、15 秒匹配 + AI 补位、位置同步、排行榜
- 结算排行榜 + 高光回放、勋章墙、成就解锁车辆
- 4 档画质（流畅 / 均衡 / 高清 / 极致）、横屏模式、漂移氮气、完美起步、贴身超车连击
- 错位发车、环绕展示、彩色喷雾、道路流光等特效

## 技术结构

- 游戏本体：`assets/` 下手写 JavaScript / WebGL，无构建步骤，`assets/index.html` 为入口
- Android 壳：`DriveActivity.java` + `AndroidManifest.xml`（Java WebView 壳，加载同一套 assets）
- 联机服：`server/server.py`（Python WebSocket 服务端，含 `server/test_server.py`）
- 第三方组件保留各自许可证，见 `assets/realism/THREE-LICENSE.txt`、`assets/models/CREDITS.md`、`assets/engines/ENGINE_CREDITS.txt`、`assets/patterns/MUSIC_CREDITS.txt` 等 credits 文件

## 本地运行（网页版）

在本仓库根目录起一个静态服务器后打开 assets 页面，例如：

```bash
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000/assets/
```

注意：本仓库公开的是全部源代码；模型、贴图、音乐等二进制素材（约 139MB、205 个文件）未随仓库分发，清单见 [ASSETS.md](ASSETS.md)。缺少素材时本地页面无法完整运行，完整可玩版本请用上面的网页版或 Android 下载。联机默认服务器地址在 `assets/multiplayer.js` 的 `MP_DEFAULT_SERVER`，自建服务器时改成自己的 `wss://` 地址并运行 `server/server.py`。

## 许可证

源代码以 MIT 许可证开源，见 [LICENSE](LICENSE)。第三方模型、音乐、贴图等素材不属于本许可证范围，权利归各自作者，见各 credits 文件；仓库中出现的第三方车标等商标归其权利人所有。

欢迎 Star、提 Issue 和 PR。
