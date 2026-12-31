# 怎么验证这个项目

改动前后都跑下面四条，全绿才算完成：

```sh
npm run typecheck            # 前端 + 服务端/Electron 两套 tsconfig
npm test                     # vitest：src/**/*.test.ts(x)
npm run test:server          # node:test：server/**/*.test.ts
npm run build                # vite 构建 + kuanyan + 服务端/Electron 打包
```

真实界面用本机的 Chrome + `puppeteer-core` 驱动（不写进项目依赖，放在 `/tmp` 的脚本里跑）：

```sh
# 终端 1
PORT=8189 npx tsx server/standalone.ts
# 终端 2
npx vite --port 5173
# 终端 3（脚本在仓库外）
node /tmp/e2e/drag-big.mjs
```

脚本做四件事：新建画布 → 用 `useReel.getState()` 造 120 ~ 400 个节点（带 `outputs` 与 `genKey`，
让过期标记的指纹计算真的有事做）→ 拖动一个节点并统计 `requestAnimationFrame` 间隔 →
在一次编辑后连发 300 条进度事件，数一数 `/api/comfyreel/projects/:id` 的请求次数。

## 2026-12 这次的结果

机器：Linux x64 / Chrome headless / 1440×900；对照版本是 `64c7379`（2.16.0）。

| 场景 | 改前 | 改后 |
| --- | --- | --- |
| 120 节点 + 119 条连线的拖动（45 次移动） | 主线程脚本 1163 ms、任务 1513 ms | 脚本 1118 ms、任务 1408 ms |
| 400 节点 + 399 条连线的拖动（40 次移动） | 脚本 964 ms、任务 1320 ms | 脚本 905 ms、任务 1140 ms |
| 300 条进度事件（120 节点挂着） | 画布 store 订阅全部求值；脚本 19 ms | 画布 store 写入 0 次；脚本 0 ms |
| 一次编辑 + 120 条进度事件后的保存请求 | — | 恰好 1 次 `GET` + 1 次 `PUT` |
| 拖动时的帧间隔（120 节点） | p50 16.7 ms / p95 16.8 ms | p50 16.7 ms / p95 16.8 ms |

> 帧间隔在这台机器上早就被 60 Hz 上限挡住，所以**不能**拿它证明「更流畅」。真正能证明的是主线程的
> 实际工作量（上面两行脚本/任务时间）和确定性计数（进度写入 0 次、一次编辑一次保存）。
> 收益在更大的画布和长时间生成时才明显；小画布上本来就不掉帧。

## 新增的确定性回归

- `src/canvas/perf.test.ts`：进度事件不写画布 store；提示词签名在节点只移动时不变。
- `src/canvas/stale.test.ts`：拖动（只换 position、data 引用不变）复用上次指纹；数据变化才重算。
- `src/canvas/sync.test.ts`：一次编辑只保存一次；没有变化时 `flush()` 不发请求；只有进度变化不排程保存。
- `src/timeline/{model,nle,agentTotal,measured,export}.test.ts`：音频淡入淡出、音乐压低、导出尺寸、探测重试。
- `server/security.test.ts`：路径穿越、跨站 Origin、`text/plain` 请求、同源判断。
- `server/media-guard.test.ts`：远端下载超时/超限、预取消的 ffmpeg、停止后的任务提交。
- `server/maintenance.test.ts`：临时文件清理、畸形图库 URL、损坏密钥的容错。

## Electron 桌面壳（2026-12 实测）

本机没有 Xvfb，但 `DISPLAY=:0` 可用，于是直接跑真实 Electron（不是浏览器模拟）：

```sh
DISPLAY=:0 node_modules/electron/dist/electron . --no-sandbox --disable-gpu \
  --remote-debugging-port=9222 --user-data-dir=/tmp/canvas-electron-close
```

用 `puppeteer-core` 连 CDP 操作页面。验证「关窗保存」的办法是：加满 320 个节点（整份工程 86 KB，
超过 64 KiB keepalive 上限），**在最后 600 ms 防抖窗口内立刻关窗**，再看退出与数据：

| 检查 | 结果 |
| --- | --- |
| 窗口关闭后进程退出 | 208 ms，退出码 0 |
| 重新用同一数据目录起服务读工程 | 320 个节点、`rev 2`，数据完整 |
| 结论 | 关窗握手（主进程等页面 `flush()` ≤3 s）确实把大工程写进去了 |

## 还没覆盖

- **Windows**：CI（`windows-latest`）已经跑 typecheck、前端测试、服务端测试和构建，全部通过；
  释放包也由 Windows runner 出 NSIS/zip。仍没有做的是**交互式**验证（真的上传 CON 文件、删除被占用文件、
  超长时间轴导出），这些需要在 Windows 桌面上手动点一遍；相关代码已有单元测试（文件名、滤镜脚本阈值）。
- 弱网/休眠导致的 WebSocket 半开连接：服务端已加 ping/pong（30s，两周期无响应即断开）与升级 Origin 校验，但仍建议在真机上试一次。
- 透明人渠道的视频接口用本地 mock 网关验证了任务提交、轮询、错误透传；真实网关需要有效 API Key 才能跑（没有 Key 不冒充跑过）。
- `noodle start --once` 能派出调度会话，但本机 `codex` 未登录（`codex login status` = Not logged in），
  所以 orders 还是空的；登录后重跑即可。
