# 画布工作台 Canvas Studio

**本地 AI 无限画布与影视创作桌面应用。** 剧本、角色、分镜、图片、视频、配音、音乐和剪辑都是同一块画布上的节点；生成调用你自己配置的模型渠道，内置 Agent 和 MCP 帮你在画布上干活。不需要显卡，不需要 ComfyUI。

支持 **Windows 10/11 x64** 和 **Linux x64**。

## 下载

在 [Releases](https://github.com/wenpengx/canvas-studio/releases/latest) 下载：

| 系统 | 文件 |
| --- | --- |
| Windows（安装版） | `CanvasStudio-Windows-x64-版本-Setup.exe` |
| Windows（免安装） | `CanvasStudio-Windows-x64-版本.zip`，解压后运行 `canvas-studio.exe`；在程序旁建一个 `data` 文件夹即可把数据放在程序目录 |
| Linux | `CanvasStudio-Linux-x86_64-版本.AppImage`（`chmod +x` 后直接运行）或 `.deb` |

每个文件都附 `.sha256` 校验。安装包内置运行环境、ffmpeg 和一个 27 MB 的深度模型（全景转 3D 用），不需要另装 Node、Python、显卡驱动或浏览器。

## 三步开始

1. 打开应用，首页点 **去添加**（或侧栏 **模型渠道**）。
2. 选协议，填接口地址和密钥，点 **测试并拉取模型**；勾选要用的模型，类型标签（文字 / 看图 / 图片 / 图片编辑 / 视频 / 配音 / 音乐 / 深度 …）可以改；保存。
3. 在 **默认模型** 里给每个功能选模型（不选就自动用第一个能用的），然后新建画布开始创作。

真正生成会消耗你所配置服务的额度；“测试并拉取模型”只调用模型列表接口。

## 模型渠道

| 协议 | 能做什么 | 拉取模型 |
| --- | --- | --- |
| OpenAI 兼容（OpenAI、DeepSeek、硅基流动、OpenRouter、各类中转站、Ollama / LM Studio …） | 对话与工具调用、看图、出图与改图（`/images`，Gemini 类图片模型走对话接口）、Sora 类视频（`/videos`）、配音、语音识别 | `/models` |
| Anthropic Claude | 对话与工具调用、看图 | `/v1/models` |
| Google Gemini | 对话、看图、Gemini 图片模型、Imagen、Veo 视频、Gemini TTS | `/v1beta/models` |
| 火山方舟 | 豆包对话、Seedream 出图与改图、SeedEdit、Seedance 视频（含 1.5 有声） | 列表接口，或校验密钥后给出预设 |
| 阿里云百炼 | 通义对话、Qwen-Image 出图与编辑、万相图片 / 视频（含首尾帧、有声）、Qwen TTS | 兼容模式列表 + 预设 |
| 可灵 Kling | 文生视频、图生视频、首尾帧、多图参考、可灵图片 | 校验 AK/SK 后给出预设 |
| MiniMax 海螺 | 对话、海螺视频（含主体参考）、image-01、语音合成、音乐 | 列表接口或预设 |
| fal.ai | 深度图（全景转 3D 可选用）：Depth Anything V2、MoGe-2；其他 fal 接口可按接口名手动添加 | 校验密钥后给出预设 |
| 透明人 | 对话、看图、出图与改图、视频（文生 / 首帧 / 首尾帧 / 参考图；异步任务，参考视频与参考音频需公网 URL） | `/v1/models` |

一个渠道里的模型可以手动添加（例如火山方舟的推理接入点 `ep-xxxx`）。密钥在 Windows 用系统 DPAPI、在 Linux 用 Secret Service（钥匙串）加密保存；没有钥匙串时用本机数据目录里的密钥文件加密。

## 能做什么

- **画布**：文本、图片、视频、音频、剧本、智能剪辑、3D 导演台和参考节点；连线就是引用；分组、故事板视图、版本历史、回收站。
- **生成**：文生图、图生图、多图参考；文生视频、图生视频、首尾帧、参考视频、关键帧串联、超长视频续写、多镜头；配音、音乐、音效。
- **图片工具**：扩图、重绘、擦除、移动物体、抠图（透明背景）、打光、多角度、高清、全景、宫格与设定图、图层拆分 —— 用“图片编辑”模型完成，并只把改动区域贴回原图。
- **视频工具**：续写、补拍、改一帧再应用到整段、去字幕与物体擦除、裁剪、变速、静音、提取音频、高清。
- **音频**：配音（音色、语速、情绪、变声与音效）、音乐、音效、降噪、粗分离人声与伴奏。
- **剧本与分镜**：从大纲、故事或参考视频到分镜、资产、分镜图、视频和配音。
- **智能剪辑**：多轨时间轴、转场、字幕标题、音频淡入淡出，导出 MP4 / WebM（本机 ffmpeg 渲染）；AI 剪辑会在有人说话时自动把音乐压低。
- **3D 导演台**：人偶、道具、灯光和机位，录制运镜，截图回传画布。
  - **全景转 3D**：连一张全景图，点“全景转3D”，在本机估计深度、生成可以走进去的 3D 空间，用来找机位和预演（内置模型，不需要渠道；也可以用 fal.ai 等渠道的深度模型）。
  - **AI 白模动画**：选中人物，在“运动”里点 **AI 动作**，用一句话描述动作（例如“走两步停下，回头，挥手”），文字模型写成 [Posecode](https://github.com/posecode-dev/posecode) 动作脚本并加到时间轴；配合 AI 运镜录成白模视频，再作为参考视频交给视频模型。
- **角色造型**：主体库里的角色造型室可以捏角色；需要姿势/服装/人像参考时，角色造型室和 3D 导演台里都能打开「参考图库」，数据来自 [ai-pose-gallery-zh](https://github.com/wenpengx/ai-pose-gallery-zh)，选中的图片能直接插入画布或导入导演台自由调整。
- **资产库**：把画布上的图片、视频、音频、文本和脚本存成可复用素材，用文件夹、标签和封面管理；最近上传的文件在「我的上传」里，生成面板、脚本资产、替换图和 Agent 附件都能用 `@` 直接挑用。
- **Agent**：画布右侧的内置 Agent 用你的文字模型和画布工具建节点、写剧本、生成、剪辑；可以向你提问、先给计划卡片、生成前请你确认。
- **Skill**：给 Agent 的做事手册（Markdown），内置一组影视类 Skill，可新建、导入、对话生成。
- **MCP**：本应用在 `http://127.0.0.1:8189/mcp` 提供画布 MCP 服务，Claude Desktop、Cursor、Codex 等客户端可以操作画布；也可以在设置里接入你自己的 MCP 服务（stdio / HTTP / SSE），内置 Agent 会把它们的工具一起用上。

## 参考图库

图库（姿势 1,439 组、服装、人像，约 1.2 GB）**不随安装包分发**：图片版权归原作者，仅限个人学习与非商业创作。打开参考图库时，需要的数据和图片才从 jsDelivr / GitHub 下载并缓存到数据目录；如果你已经克隆了 [ai-pose-gallery-zh](https://github.com/wenpengx/ai-pose-gallery-zh) 仓库，可以在设置里指向本地目录，完全离线使用。

## 与 ComfyReel 的不同

画布界面来自 [ComfyReel](https://github.com/jtydhr88/ComfyReel)（作者 Terry Jia；ComfyReel 1.9.0 起改为 GPL-3.0，本项目按 GPL-3.0 发布）。ComfyReel 在本机显卡上跑 ComfyUI 工作流；本项目去掉了 ComfyUI，改为：

- 生成调用云端（或本地 OpenAI 兼容）模型渠道；
- 裁剪、拼接、转场、字幕、变声、降噪等本地处理用内置 ffmpeg；
- 依赖本地视觉模型的步骤改为用看图模型定位（人脸、物体、字幕位置），或用图片编辑模型 + 蒙版合成完成。

因此有几项能力不同：视频动作捕捉和照片转 3D 人物已去掉（人物动作用 AI 白模动画或视频模型的参考视频，人物参考用角色造型图库）；全景转 3D 用内置的小深度模型在 CPU 上完成；人声分离、视频抠像（纯色背景）、视频物体擦除是近似效果；声音克隆取决于渠道是否支持。

## 数据

- Windows：`%APPDATA%\Canvas Studio\data`（免安装版若程序旁有 `data` 文件夹则用它）
- Linux：`~/.config/Canvas Studio/data`

可以在 **设置 → 通用** 里打开或更换数据目录。项目、生成结果、渠道、对话和 Skill 都在里面；换电脑时复制该目录，再重新填写密钥。

## 开发

```bash
npm ci
npm run fetch:models # 下载内置深度模型到 models/（全景转 3D 用）
npm run dev          # 本地服务（8189）+ Vite（5173），浏览器打开 http://127.0.0.1:5173
npm run build        # 画布、Electron 主进程与独立服务
npm start            # 用 Electron 打开构建结果
npm run serve        # 不用 Electron，只启动服务（浏览器访问 http://127.0.0.1:8189）
npm run dist:win     # Windows 安装包（在 Windows 上运行）
npm run dist:linux   # Linux AppImage / deb
npm run typecheck && npm test && npm run test:server
```

结构：`server/`（Node + Hono + `node:sqlite`，模型渠道、任务、Agent、MCP）、`src/`（画布前端，React 19 + Vite + xyflow + three.js）、`electron/`（桌面壳）。设计说明见 [docs/dev/porting.md](docs/dev/porting.md)。

推送 `v*` 标签后，GitHub Actions 在 Windows 和 Linux 上构建安装包并发布到 Releases。

## 许可证

[GPL-3.0-only](LICENSE)。画布界面基于 ComfyReel（© Terry Jia），参考图库数据来自 ai-pose-gallery-zh（© Anhao；图库素材不适用本许可证，仅限非商业使用，说明见 [LICENSE](LICENSE)）。内置的 posecode-parser 和 Depth Anything V2 Small 为 Apache-2.0，ONNX Runtime 为 MIT，说明见 [LICENSE](LICENSE) 末尾。内置 3D 人物与动作素材沿用 ComfyReel 随仓库发布的加密素材包。第三方依赖按各自许可证使用。
