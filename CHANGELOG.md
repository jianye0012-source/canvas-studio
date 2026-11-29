# 更新记录

## 2.0.0

全新版本，替代之前基于 infinite-canvas + CozyClay 的 canvas-studio。

- 画布界面改为基于 ComfyReel（MIT），去掉 ComfyUI：生成调用自己配置的模型渠道，本地处理用内置 ffmpeg。
- 模型渠道：OpenAI 兼容、Anthropic、Gemini、火山方舟、阿里云百炼、可灵、MiniMax；测试并拉取模型、模型类型标签、各功能默认模型；密钥用系统钥匙串加密。
- 生成任务队列：按渠道并发、取消、进度推送、结果保存到本地。
- 内置 Agent（工具调用、提问卡片、计划、生成前确认、停止与排队）；画布 MCP 服务；接入外部 MCP 服务。
- Skill 库、设置中心（模型渠道 / 默认模型 / Agent / Skill / MCP / 通用）。
- 角色造型：ai-pose-gallery-zh 三合一合成台，图库按需下载缓存。
- Electron 桌面版，Windows（安装版 / 免安装）与 Linux（AppImage / deb），GitHub Actions 自动发布。
