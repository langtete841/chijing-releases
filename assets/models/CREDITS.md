# 3D 生物层素材与许可

本目录 GLB 均为 **CC0 1.0 Universal（公共领域）**，可商用、无需署名（此处仍列出以注明来源）。

| 文件 | 来源（GitHub） | 许可 | 动画 |
|---|---|---|---|
| Dragon.glb | johnisking/free-3d-game-animations · `creatures/dragon_all_motions.glb` | CC0-1.0 | fly-loop / glide-loop / roar / walk / run / idle / swipe |
| Fish.glb | johnisking/free-3d-game-animations · `creatures/fish_all_motions.glb` | CC0-1.0 | swim-loop / fast-loop / turn-loop / bite / idle |
| Shark.glb | Ariescar/gobkit-free-assets · `animal/Shark.glb`（gobkit.com 免费动物包） | CC0-1.0 | idle / attack / walk / dead |
| Jellyfish.glb | Ariescar/gobkit-free-assets · `animal/Jellyfish.glb` | CC0-1.0 | 同上（备用，未接入） |

- 仓库地址：
  - https://github.com/johnisking/free-3d-game-animations
  - https://github.com/Ariescar/gobkit-free-assets
- `realism/SkeletonUtils.js`：three.js r164 `examples/jsm/utils/SkeletonUtils.js`，MIT，import 已改为 `./three.module.js`。
- 美人鱼：GitHub 上未找到许可明确的模型，由 `creatures3d.js` 用 three.js 基本体程序化拼装（原创，无外部素材）。
- 所有模型仅做颜色/材质调整（龙改金色、鱼改配色、鲨鱼压暗），未改动网格。


## 地标（程序化几何，不占模型体积）

| 地标 | 来源 | 许可 |
|---|---|---|
| 广州塔（小蛮腰 600 m，24 柱+斜撑+环梁网格、核心筒、观光层、桅杆） | `lwl-ManchesterCity/guangzhou-tower-3d` · `src/tower.js`（改编：去掉高度分级发光贴图，改为统一暖色自发光） | **MIT** |
| 东方明珠（三柱+斜撑、三球体、太空舱、天线） | `mawwalker/3d_city` · `shanghai_3d/site/src/world/landmarks.js`（`orientalPearl`，改编为顶点色三角形） | **Apache-2.0** |
| 上海中心 / 环球金融中心 / 金茂 | 同上（`shanghaiTower` / `swfc` / `jinMao`，简化截面点数） | **Apache-2.0** |

- https://github.com/lwl-ManchesterCity/guangzhou-tower-3d
- https://github.com/mawwalker/3d_city
- 改写方式：在 `creatures3d.js` 内用 three.js 直接搭几何（顶点色 MeshStandardMaterial / MeshBasicMaterial），没有复制仓库的着色器与贴图；位置与比例（1:1 米制）由本工程自行计算。


## 路边自然景观（CC0 模型）

- 来源：kayquer/nature-countryside-low-poly-3d-models (https://github.com/kayquer/nature-countryside-low-poly-3d-models)
- 许可：CC0 1.0
- 文件（models/scenery/）：broadleaf_tree.glb、pine_tree.glb、pine_tree_snowy.glb、palm_tree.glb、dead_tree.glb、bush_green.glb、rock.glb、grass_tuft_green.glb
- 用法：creatures3d.js 按道路采样点用 InstancedMesh 沿路两侧布置（3D 高画质层），隧道段隐藏

- 建筑（同仓库、CC0）：barn、country_cabin、small_farmhouse、farm_windmill、mountain_cabin_snowy、old_wooden_house、stone_ruin、farm_gate、grain_silo（湖岸环线 / 雪域天路，沿路 16–52 m）

## Kenney City Kit（CC0）

- 来源：Kenney (www.kenney.nl) City Kit (Commercial) / (Industrial)，CC0 1.0；经 danwbr/dwsim10 仓库的 CC0 资产镜像取用（ui/DWSIM.Viewer3D/assets/models/kenney）
- 文件（models/scenery/kenney/）：commercial/building-c,e,k.glb；industrial/building-a,b,e,i,j,m,o.glb、water-tower.glb；各带 Textures/colormap.png 与 License.txt
- 用法：creatures3d.js 的 SCENERY 列表，按地图分配（九州龙行的城市段 / 湖岸环线的水塔）

## 外部贴图（CC0 · ambientCG）

- 来源：ambientCG（https://ambientcg.com），CC0 1.0
- Asphalt025A（1K JPG）→ textures/asphalt_col.jpg、asphalt_rough.jpg（路面）
- Concrete034（1K JPG）→ textures/concrete_col.jpg、concrete_rough.jpg（建筑）
- 用法：render.js 主着色器在 7/8 号贴图单元按世界坐标平铺采样（无 UV，三向投影）

- 法线贴图（同 ambientCG CC0）：textures/asphalt_nrm.jpg、concrete_nrm.jpg（512px，GL 法线），11/12 号贴图单元，按世界坐标三向采样并扰动法线
- 新增方向光阴影贴图（render.js passId=3 深度 pass，1024²，±150 m 正交范围，主通道 0.52 压暗）

## 音乐（CC BY 4.0）

- Kevin MacLeod (incompetech.com) — Carefree、Vibing Over Venus、Aitech、Neon Laser Horizon
  许可：Creative Commons Attribution 4.0 International (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/
- 用法：radio.js 曲目表新增 4 首（carefree.mp3 / venus.mp3 / aitech.mp3 / neon.mp3）
