# 从 ComfyReel 移植：设计与进度

本项目的前端基于 [ComfyReel](https://github.com/jtydhr88/ComfyReel)（MIT），剥离了 ComfyUI，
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
  - 都不行的（视频动作捕捉、全景转 3D）给出明确提示。

### 模型渠道

渠道 = 协议 + 接口地址 + 密钥（系统钥匙串加密）+ 模型列表。协议：OpenAI 兼容、Anthropic、Gemini、
火山方舟、阿里云百炼、可灵、MiniMax。填写后“测试并拉取模型”会调用服务商的模型列表接口；
没有列表接口的协议先校验密钥，再给出内置预设。每个模型带类型标签（文字 / 看图 / 图片 / 图片编辑 /
视频 / 配音 / 音乐 / 音效 / 识别），按模型名自动推断，用户可改。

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

### 已知不同

- 视频动作捕捉、全景图转 3D：需要本地 3D 模型，提示暂不可用。
- 人声分离（立体声中置提取）、视频抠像（纯色背景抠色）、视频物体擦除（delogo）为近似实现。
- 点选 / 框选分割用看图模型定位为矩形区域。
- 调色板色彩迁移暂未实现（风格仍通过提示词生效）。
- 声音克隆取决于渠道；通用接口下用最接近的预设音色。
