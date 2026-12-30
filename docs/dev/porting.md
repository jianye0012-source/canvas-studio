# 从 ComfyReel 移植：设计与进度

本项目的前端基于 [ComfyReel](https://github.com/jtydhr88/ComfyReel)（作者 Terry Jia；ComfyReel 从 1.9.0 起改为 GPL-3.0），剥离了 ComfyUI，
生成全部改为调用用户自己配置的模型渠道（云端 API），本地处理改用内置 ffmpeg。

## 架构

| 层 | 位置 | 说明 |
| --- | --- | --- |
| 桌面壳 | `electron/` | Electron 主进程：启动内置服务、窗口、托盘、钥匙串加密 |
| 本地服务 | `server/` | Node + Hono + `node:sqlite`，端口默认 8189，只监听 127.0.0.1 |
| 画布前端 | `src/` | React 19 + Vite + xyflow + zustand + three.js（来自 ComfyReel） |
| 角色造型 | `character/` | 基于 ai-pose-gallery-zh 的三合一合成台，生成走本地服务 |

### 接口约定（保持与 ComfyReel 前端兼容）

- `/api/view`、`/api/upload/image`、`/api/userdata`：ComfyUI 风格的文件接口，前端的媒体地址仍是 `/api/view?filename=&subfolder=&type=`。
- `/comfyreel/*`（及 `/api/comfyreel/*`）：项目、版本、偏好、集合、历史、音色、Skill、字体、缩略图、内置素材。
  - 实体库（2.16.0 起，对齐 ComfyReel 1.10.1）：`/comfyreel/folders`（`scope=subjects|assets`，支持层级、封面、移动）、`/comfyreel/uploads`（「我的上传」最近文件，上限 3000 条）、`/comfyreel/media-assets`（媒体素材集合，`folder` 存列）、`/comfyreel/media-assets/import-subjects`（老主体一次性迁成素材，幂等）。
  - 老数据升级：旧 items 集合 `asset-folders` 与旧 `asset-tags` 会在启动时迁移到 `folders` 表与 `media-asset-tags` 偏好（带 kv 标记只做一次）；迁移前备份 `data.db.before-assets`。
- `/ws?clientId=`：事件推送，帧格式 `{type, data}`；生成任务事件 `cs-task`。
- `/api/channels*`、`/api/models`、`/api/model-defaults`：模型渠道。
- `/api/tasks*`：生成任务。`kind` 为 image / video / speech / music / sfx / transcribe / media（本地 ffmpeg）。

### 生成：从“节点图”到“任务”

ComfyReel 在前端拼 ComfyUI 节点图（`PromptGraph`），提交到 `/prompt`。
移植后前端拼的是任务（`TaskSpec`）：

```ts
{ kind: 'image', model: '渠道ID::模型ID', params: { prompt, images, width, height, count }, post: { fit, composite, chromakey } }
```

- `model` 留空时用“模型渠道 → 默认模型”里对应功能的模型。
- 依赖本地模型的节点（SAM 分割、深度、姿态、LaMa 修复、超分模型、人声分离等）改为：
  - 能用图片编辑模型完成的（扩图、重绘、擦除、打光、多角度、抠图），用编辑模型 + 提示词，再用 `post.composite` 只把蒙版区域贴回原图；
  - 能用 ffmpeg 完成的（裁剪、拼接、变速、响度、降噪、字幕、导出），走 `media` 任务；
  - 全景转 3D：内置 Depth Anything V2 Small（ONNX Runtime，CPU）做深度，服务端生成 GLB（见下文）；
  - 视频动作捕捉、照片转 3D 人物（SAM 3D Body）已去掉。

### 模型渠道

渠道 = 协议 + 接口地址 + 密钥（系统钥匙串加密）+ 模型列表。协议：OpenAI 兼容、Anthropic、Gemini、
火山方舟、阿里云百炼、可灵、MiniMax。填写后“测试并拉取模型”会调用服务商的模型列表接口；
没有列表接口的协议先校验密钥，再给出内置预设。每个模型带类型标签（文字 / 看图 / 图片 / 图片编辑 /
视频 / 配音 / 音乐 / 音效 / 识别），按模型名自动推断，用户可改。

## 上游同步记录

- 2.16.0：ComfyReel 1.10.1。
- 2.17.0：ComfyReel 1.12.1 中与动效无关的部分（音频淡入淡出、音乐自动压低、导出尺寸、探测重试等）。
  Code2Video 动效（`src/motion/**`、`actionkit/film`）不移植，逐文件取舍见 `docs/dev/upstream-sync.md`。

## 进度

- [x] 本地服务、文件与项目接口、缩略图、字体、内置素材
- [x] 模型渠道（7 种协议）与默认模型
- [x] 任务队列与 ffmpeg 本地处理（含时间轴渲染）
- [x] 前端生成层与全部工具改为任务
- [x] 内置 Agent、画布 MCP 服务、外部 MCP 客户端、Skill
- [x] 设置中心
- [x] Electron 桌面壳
- [x] 角色造型（图库按需下载）
- [x] Windows / Linux 打包与 GitHub Actions
- [x] 全景转 3D（内置深度模型 / fal 等渠道的深度模型）
- [x] AI 白模动画（Posecode）
- [x] 素材库（媒体素材、我的上传、@ 选择器、文件夹/标签/封面，服务端存储）

### 素材库（`src/library/**`，对齐 ComfyReel 1.10.1）

- 素材是节点快照（`AssetItem`：类型 + 去掉运行时字段的节点数据），存在 `media-assets` 集合里，`folder` 单独存列；文件夹在 `folders` 表（`scope=assets`），标签列表在偏好 `media-asset-tags`。
- `assets.ts` 负责 CRUD 与 `importSubjects()`；`assetTree.ts` 是纯函数（目录树、勾选、分组命名），`placeAssets.ts`/`nodeDrop.ts` 负责把素材落到画布（图片/视频/音频/文本/脚本节点，拖动到画布时带 MIME `application/x-canvas-asset`）。
- 「我的上传」（`uploads.ts`）只记 URL/类型/名字/项目，最近 3000 条，写操作串行化；拖动或选择文件进画布时自动记录。
- 角色库（`SubjectLibrary.tsx`）按类型平铺；角色以外的主体由 `import-subjects` 一次性迁成媒体素材（`type` 取 subject 的 kind，`items` 含首图/视频与多角度图），迁移幂等并先备份数据库。
- 与上游的差别：上游关键帧的音频引导依赖 ComfyUI 的 `MiniMaxH3` 引导节点，本 fork 只做成片配乐（`joinGraph` 铺音轨 + 覆盖段静音），不承诺逐镜对口型。

### 全景转 3D（`server/tasks/pano3d.ts`，媒体操作 `pano.mesh`）

1. 全景图切成 10 个 100° 视角（水平 8 个、上下各 1 个），每个 518×518 送进 Depth Anything V2 Small（`models/depth-anything-v2-small-q8.onnx`，打包前由 `scripts/fetch-models.mjs` 按 SHA-256 下载）。
2. 每个视角的输出是相对逆深度，差一个比例和偏移；20 个未知数一起解最小二乘：重叠处各视角要一致，地面（水平线下 35°~72°）要在相机下方一个身高处，地面上的家具按离群值剔除。
3. 各视角按到边缘的距离加权混合成每条视线的距离，生成 512×256 的球面网格，贴全景图纹理，写成不受光照、双面的 GLB；导演台按“地面在眼睛下方 1.6 m”缩放。
4. 渠道深度模型（任务类型 `depth`，如 fal.ai）只对整张全景估计一次，按深度图读入（自动判断近亮还是远亮），再走同样的网格生成。

### AI 白模动画（`src/director3d/posecode.ts`）

文字模型写 Posecode → `posecode-parser` 校验并把角度限制在人体活动范围 → 每个关节换算到导演台人偶（`toJointAngles`，正负方向由 `posecode.test.ts` 用程序人偶验证）→ 每步按缓动取 4 个关键帧，`travel` / `turn` 换算成角色自己朝向下的位置和转向关键帧。导演台 Agent 命令 `animate_character` 的 `motion` 字段走同一条路径。

### 已知不同

- 全景转 3D 的几何是单目深度估计的结果：墙角和远处会拉伸，适合预演和找机位，不是精确建模。
- 白模动作没有手腕、脚踝和手指；躺姿（plank / supine / prone）按站姿显示。
- 人声分离（立体声中置提取）、视频抠像（纯色背景抠色）、视频物体擦除（delogo）为近似实现。
- 点选 / 框选分割用看图模型定位为矩形区域。
- 调色板色彩迁移暂未实现（风格仍通过提示词生效）。
- 声音克隆取决于渠道；通用接口下用最接近的预设音色。
