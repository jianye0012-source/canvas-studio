# 从 ComfyReel 同步：1.10.1 → 1.12.1

本 fork 的前端来自 [ComfyReel](https://github.com/jtydhr88/ComfyReel)。上一次同步是 v1.10.1（对应 2.16.0），
这次对到 v1.12.1。上游这 3 个提交里大部分是 Code2Video 动效，依赖本 fork 已经删掉的 ComfyUI / actionkit，
所以不能整包合；下面是逐块的取舍，下次同步可以直接沿用结论。

## 上游改了什么

| 版本 | 提交 | 内容 |
| --- | --- | --- |
| 1.11.0 | `1a2f8a6` | 新增 `src/motion/**`（约 1400 行）与 `actionkit/film`：文字模型产出「film」JSON，画成动效节点，时间轴加透明叠加轨；同时带了一批与动效无关的修复（见下表） |
| 1.12.0 | `5ce4b61` | Agent 输入条加「子 Agent」开关，发送请求带 `subagents`；服务端配合 `turn_tool_progress` 与 `/bot/tool_titles` |
| 1.12.1 | `80e1873` | 子 Agent 开关从文字按钮改成图标按钮 |

上游同时把前端路由统一到 `/api/comfyreel/*`。本 fork 的 `server/app.ts` 早就会把 `/api/comfyreel/*`
重写成 `/comfyreel/*`，`src/platform/gateway/api.ts` 也会自动补前缀，所以这类改动在本 fork 没有意义。

## 已移植

| 上游 | 本地落点 | 说明 |
| --- | --- | --- |
| `timeline/model.ts` 的 `fadeIn/fadeOut`、`fadesOf`、`heardUntil`、`refit` 的 `least`、切分清内侧淡变、`setSpeed` 的 1 倍下限 | `src/timeline/model.ts` | 音频淡入淡出的数据基础 |
| 编辑面板两个滑杆、轨道斜切标记、预览按 `heardUntil` 淡出 | `src/timeline/{Panels,Tracks,Preview}.tsx`、`src/locales/timeline/*`、`src/styles/timeline.css` | 所见即所得 |
| 导出音频带 `fadeIn/fadeOut`；剪映 `audio_fades`；Premiere 电平关键帧 | `src/timeline/{export,nle,jianying,premiere}.ts`、`server/tasks/timeline.ts` | **服务端 ffmpeg 必须一起改**，否则「界面有、成片没有」 |
| `agent/musicBed.ts`、`assemble.ts` 的 `spoken` / `music_lowered` | `src/agent/{musicBed.ts,assemble.ts}` | 有人说话时音乐降到 -12 dB，0.3 s 交叉淡化 |
| `outSize.ts` 的 `widestOf`、`trimmed`（1088/2160 补边） | `src/timeline/outSize.ts`、`export.ts`、`aiModes.ts` | 竖屏+横屏混剪取最宽片段 |
| `sources.ts` 的 `measured()`、`webp` 胶片条 | `src/timeline/sources.ts`、`agent.ts` | 读不出时长的文件重试一次，不再当成 0 秒 |
| `agent.ts` 最短片段 1 帧、`in` 越界报错 | `src/timeline/agent.ts` | 0.168 s 的音效、淡出尾巴不再被撑长 |
| `editData()` 默认 1080p、`add_node` 让 agent 的 settings 覆盖默认值 | `src/canvas/store.ts`、`src/agent/commands/add_node.ts` | 新剪辑默认分辨率；agent 传的参数不再被冲掉 |
| Agent 输入条发送锁、Context 压缩失败的处理、剧本划词发送等待结果 | `src/agent/ui/{AgentComposer,AgentContext}.tsx`、`src/script/ui/{Screenplay,ScreenplayReview}.tsx` | 只是取这三处，没有带 `motion` 相关依赖 |
| 上传大小常量 `FILE_MAX` 等本地已有改动 | — | 保持本 fork 自己的实现，不按上游覆盖 |

## 未移植

| 上游 | 原因 |
| --- | --- |
| `src/motion/**`、`actionkit/{film,actionFilm,preview,jsonInput}`、`actions/numberLimits`、`agent/commands/{place_film,film_values}` | 依赖本 fork 已删除的 `src/actionkit`、`actions/registry` 与 ComfyUI 工作流 |
| 透明叠加轨 `over`（`layOver`、`liesOver`、`covers(tl, clip)`） | 判定依据是动效节点产出的 `.webm`，没有动效就没有这个轨道 |
| 子 Agent 开关、`turn_tool_progress`、`tool_titles`、`ToolAsk`、缩略图按时间取帧 | 本地服务端没有对应实现；只搬客户端会得到空开关、永远不出现的卡片，甚至把正常工具步骤误判为「被拒绝」 |
| `actions/actionkit` 的其它修复（参数默认值、COLOR 类型、json input 路径） | 本地没有这些文件 |
| `dist/**` 构建产物 | 仓库不提交构建产物 |

## 对现有功能的影响

- **导出尺寸会变**：混剪竖屏+横屏时按最宽片段；1080/2160 附近多出来的几行（1088、2176）按标准行数算。旧工程重新导出可能尺寸不同，宽高比不变。
- **新剪辑默认 1080p**：以前跟随「默认模型 → 视频分辨率」（常见 720p）。已有工程不受影响。
- **最短片段从 0.5 s 降到 1 帧**：以前短于 0.5 s 的材料会被拉长，现在按原长。
- **`assemble_cut` 返回值多了 `music_lowered`**：老的调用方忽略即可。
- 音频淡入淡出只作用于音频片段；视频自带的声音仍受轨道静音与音量控制。

## 下次怎么查

```sh
curl -fsSL https://api.github.com/repos/jtydhr88/ComfyReel/releases/latest | grep tag_name
git clone --depth 1 --branch <新版本> https://github.com/jtydhr88/ComfyReel /tmp/comfyreel
diff -ru <旧版本目录>/src /tmp/comfyreel/src > /tmp/upstream.diff
```

先按「是否依赖 `src/actionkit`、`src/motion`、ComfyUI 节点图」把 diff 分两堆；不依赖的那堆再逐文件对照本地
同名文件（本 fork 的 `src/canvas/**`、`src/timeline/**`、`src/agent/**` 大多与上游同名同构）。
