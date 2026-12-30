---
name: execute
description: >-
  本项目的实现流程：在 noodle worktree 里改代码、按四条命令验证、用英文 conventional commits
  提交、再 merge 回集成分支。触发词：execute、实现、修这个、开工、把这条 backlog 做掉、
  跑 noodle start 派到的活。
schedule: "When a backlog item is ready for implementation, i.e. a backlog order has no plan and its scope is clear enough to start"
---

# Execute — 设计部画布应用

你负责把一条 backlog 做完：改代码、补测试、跑验证、提交、merge。订单的 `prompt` 给出这次要做什么；这份技能只讲**怎么做**。

## 0. 先弄清楚范围

- 读订单的 `prompt`，确认验收标准。需要背景时读 `todos.md` 里对应那条（adapter 解析的就是它）、`docs/dev/verification.md`、`CHANGELOG.md`、`README.md`。
- 涉及的代码主要在：`src/`（React 前端，vitest 测试与源码同目录）、`server/`（Hono + Node，`*.test.ts` 用 `node:test`）、`electron/`（主进程）、`scripts/`（构建/开发脚本）。
- 范围不清楚就直接在输出里说明卡在哪，不要猜着改一大片。

## 1. 先开 worktree，永远不在主分支上改

主分支上有多人会同时改同一个文件，直接编辑会互相覆盖。流程：

```sh
noodle worktree create <短横线名字>   # 例如 upload-chunk-limit
```

- 名字用 3–5 个英文小写词，描述这次改动（`upload-chunk-limit`、`windows-file-verify`）。
- worktree 在 `.worktrees/<name>`，分支是 `noodle/<name>`，从当前 HEAD 拉出来。
- 之后的命令都在 worktree 里跑：用 `noodle worktree exec <name> <cmd>`，或先进入 worktree 再执行。**不要**在仓库主目录 `cd` 到 worktree 里跑长任务——worktree 被清理时 shell 会一起死。
- 如果你启动时已经在 `.worktrees/` 或 `.agents/worktrees/` 里（说明调度器已经给你开好了），直接用当前目录，不要再套一层。
- 不改 `.noodle/` 运行时文件，不动 `.git`。

## 2. 改代码

- 只改订单范围里的东西。顺手发现的无关问题记在输出里，不要一起改。
- 遵守现有风格：TypeScript 严格模式（`tsconfig.json` + `tsconfig.node.json` 两套），server 端错误用 `HttpError` / `badRequest` 这类现有 helper，前端文案走 `src/platform/i18n` 的 `t()`，中文注释为主。
- **不要动 `package.json` 的依赖**，除非验收标准明确要求；即使要加，也先说明理由并保持 lockfile 一致。项目刻意把 e2e 脚本放在仓库外（`/tmp`），不要为此加依赖。
- 有现成测试文件就跟它并排放：前端 `src/**/*.test.ts(x)`，服务端 `server/**/*.test.ts`。修 bug 要带一条能复现的回归测试；安全/上限类改动要测「拒绝」而不是只测「放行」。
- 不写防御性的过度设计、不加用不到的开关、不留 TODO 占位。

## 3. 验证（必须全跑，全绿才算完）

在 worktree 根目录跑这四条：

```sh
npm run typecheck     # tsc --noEmit，前端 + server/electron 两套
npm test              # vitest run：src/**/*.test.ts(x)
npm run test:server   # tsx --test 'server/**/*.test.ts'
npm run build         # vite build + kuanyan 拷贝 + server/electron 打包
```

- 任何一条红就修，修完从失败那条开始重跑，不要「只跑改动相关测试」就交。
- 不要在验证命令里加 `--force`、跳过测试、放宽 tsconfig 或 vitest 过滤来变绿。
- 真实界面验证（可选，改了画布/交互时建议做）：按 `docs/dev/verification.md` 起 `PORT=8189 npx tsx server/standalone.ts` + `npx vite`，脚本放 `/tmp` 跑。时间有限时优先保证四条命令和回归测试。

## 4. 提交

在 worktree 里提交，格式：**英文 conventional commits，正文可以中文**。

```
<type>(<scope>): <英文小写祈使句，一句话说清改了什么>

<中文正文：为什么改、改前是什么样、怎么验证的；必要时列要点>
```

- `type`：`feat` / `fix` / `refactor` / `perf` / `test` / `docs` / `chore`。
- `scope` 用模块名：`server`、`canvas`、`electron`、`timeline`、`upload`、`channels`……
- 一次逻辑改动一个提交；测试和实现放同一个提交里。不要把无关文件、格式化噪音混进来。
- 不写「update code」「fix bug」这类空话；标题不超一行，正文讲清现象、原因、验证方式。
- 不 `git commit --no-verify`，不跳过 hooks。

## 5. Merge 回集成分支

验证全绿、提交完成后：

```sh
git branch --show-current          # 先确认集成分支叫什么
noodle worktree merge <name> --into <集成分支>
```

- `noodle worktree merge` 的默认目标是 `main`（`origin/HEAD`）。**本仓库当前的工作主线是 `test-pototp`，`main` 落后很多**，所以必须显式 `--into test-pototp`，别把活 merge 进过期的 `main`。分支改名或合并后，以 `noodle worktree list` + `git branch -vv` 的实际结果为准。
- merge 冲突时先看清楚是谁的改动，不要 `-X theirs` / 强制覆盖别人的工作；冲突解决后再跑一遍第 3 步的四条命令。
- merge 完成后可用 `noodle worktree prune` 清理已合并的 worktree。
- 不要自己改 `mode`、不要触发新的 order、不要动 `.noodle/mise.json`。

## 6. 收尾

- 输出里写清：改了哪些文件、四条验证命令的真实结果（数字/失败原因）、提交哈希、merge 是否成功。
- 失败就如实报告失败和原因，不要伪造通过。卡在研究、需要决策的问题单独列出来。
- 如果是被 Noodle 派起来的（`NOODLE_SESSION_ID` 存在），收尾时发事件，避免阶段只在进程退出时才结束：

```sh
noodle event emit --session "$NOODLE_SESSION_ID" stage_yield --payload '{"message":"Implemented: <一句话>"}'
```
