# Canvas Studio 内置款研

当前集成源自 Windows 便携版 **1.2.0-20261130** 提供的源码快照。该快照没有 Git 元数据。`.upstream-sha` 记录上一次可追溯的款研上游提交，供以后比较。

在 Canvas Studio 首页打开「款研选款」，点击「打开完整款研」进入本机工作台。完整界面支持品牌管理、83 类面料与 36 类风格检索、收藏和趋势证据。每个搜索任务最多选择 200 个品牌。选款面板继续提供快捷搜索和导入主体库。

## 本地视觉模型（Windows）

Canvas Studio 安装包提供款研源码和启动服务。FashionSigLIP 和 Qwen3-VL 的 Python、Ollama 及模型文件由款研 Windows 便携版提供。启动 Canvas Studio 前，把用户环境变量 `KUANYAN_AI_RUNTIME_DIR` 指向便携版的 `.ai-runtime` 目录，然后重新启动 Canvas Studio。也可以把便携版的 `python`、`ollama` 和 `models` 目录放进 Canvas Studio 数据目录下的 `kuanyan/.ai-runtime/`。图片缓存和选款记录保存在 Canvas Studio 的款研数据目录。

同机独立款研也使用 4175 端口。要使用 Canvas Studio 内置的新版，先退出独立款研，再启动 Canvas Studio。浏览器助手由内置服务启动时生成在款研数据目录的「浏览器助手」文件夹，按其中的说明安装。

## 自检

在仓库根目录执行 `node --test "kuanyan/tool/*.test.mjs"`。浏览器集成测试需要 Windows 上的 Microsoft Edge。Canvas Studio 的 Windows 打包沿用根目录 README 的构建方式。
