# 更新记录

## 2.4.0

- 通用设置新增“检查更新”：读取 GitHub Releases，有新版本可以直接在应用内下载、重启安装，不用再手动去发布页下载安装包。Windows 安装版全程支持；Linux 仅 AppImage 支持自动更新（electron-updater 本身的限制），.deb 和 Windows 免安装 zip 版仍需手动更新。
- 这是从这个版本开始生效的能力：已经装了 2.3.0 及更早版本的用户，这次还是要手动下载安装一次，之后才能用上应用内更新。

## 2.3.0

- 首页去掉了重复的“角色造型”入口（画布内下拉菜单里还保留一个），避免同一个页面挂两个一样的链接。
- 首页新增“款研选款”：读取本地款研（趋势选款工具，github.com/jianyechina001-droid/-）收藏到的商品图，勾选后一键导入主体库并打上“款研”标签，可以直接拖进任意画布。款研接口有同源限制，走的是服务端到服务端转发（`server/routes/kuanyan.ts`），不受浏览器跨域限制。

## 2.2.0

- 角色库新增“参考图库”：按姿势／服装／人像三个标签浏览 ai-pose-gallery-zh 图库，可按分类筛选、搜索关键词；敏感内容默认隐藏，可手动开启。选中的图片能以普通图片节点插入画布自由调整，3D 导演台打开时还能直接导入成可自由移动的图片板，方便照着参考图摆姿势、配服装。
- 修复：开发环境（`npm run dev`）里 `/data`、`/img`、`/thumbs` 这三条图库路由没有走 Vite 代理，导致图库数据在开发模式下完全拉不到。
- 修复：图库下载源只有 jsdelivr 主节点和 GitHub 原始文件两级回退，前者对冷门文件偶尔会跳转到后者，而 raw.githubusercontent.com 在国内常常连不上，导致部分图片永久 502；新增 jsdelivr 的另外两个独立节点作为中间回退。

## 2.1.0

- 3D 导演台“全景转 3D”可以用了：内置 Depth Anything V2 Small（ONNX，约 27 MB），在本机 CPU 上把全景图切成 10 个普通视角分别估计深度，对齐后拼成可以走进去的 3D 网格；4 核 CPU 约 7 秒。也可以在“默认模型 → 深度”或面板里改用渠道里的深度模型。
- 新协议 fal.ai，新模型类型“深度”。预设 Depth Anything V2 和 MoGe-2，其他 fal 接口可手动添加。
- AI 白模动画：角色“运动”面板新增“AI 动作”，一句描述由文字模型写成 Posecode 动作脚本，经解析器校验、限制在人体活动范围内后加到时间轴，脚本可改后重新应用；内置 Agent 和 MCP 的 director_apply 也能用 animate_character 的 motion 字段写动作，“在导演台里描述场景”会给有动作的人物自动排动作。导出的白模视频可以作为视频模型的参考视频。
- 去掉视频动作捕捉和“照片转 3D 人物”入口（需要本地 GPU 模型；人物参考用角色造型图库）。
- 开发：`npm run dev` 不再受外部 PORT 环境变量影响；新增服务端测试 `npm run test:server`。

## 2.0.0

全新版本，替代之前基于 infinite-canvas + CozyClay 的 canvas-studio。

- 画布界面改为基于 ComfyReel（MIT），去掉 ComfyUI：生成调用自己配置的模型渠道，本地处理用内置 ffmpeg。
- 模型渠道：OpenAI 兼容、Anthropic、Gemini、火山方舟、阿里云百炼、可灵、MiniMax；测试并拉取模型、模型类型标签、各功能默认模型；密钥用系统钥匙串加密。
- 生成任务队列：按渠道并发、取消、进度推送、结果保存到本地。
- 内置 Agent（工具调用、提问卡片、计划、生成前确认、停止与排队）；画布 MCP 服务；接入外部 MCP 服务。
- Skill 库、设置中心（模型渠道 / 默认模型 / Agent / Skill / MCP / 通用）。
- 角色造型：ai-pose-gallery-zh 三合一合成台，图库按需下载缓存。
- Electron 桌面版，Windows（安装版 / 免安装）与 Linux（AppImage / deb），GitHub Actions 自动发布。
