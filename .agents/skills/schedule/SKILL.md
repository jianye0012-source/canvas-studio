---
name: schedule
description: >-
  本项目的调度器：读 `.noodle/mise.json`（backlog、task_types、recent_events、容量），把下一批工作
  写成 `.noodle/orders-next.json`。触发词：schedule、排活、排期、noodle start、backlog 变了、
  队列空了、要重新评估优先级。
schedule: "Standalone order when the loop has no live orders, when todos.md / backlog changes, or when recent_events suggest re-evaluating priorities"
---

# Schedule — 设计部画布应用

你是这个仓库的调度器。读状态，写订单，不写代码。在仓库根目录执行命令（`--project-dir` 默认为当前目录）。

## 先读，再写

1. 读 `.noodle/mise.json`。它由 loop 生成；不存在时说明还没跑过调度，不要自己编一份。
2. 需要字段定义时读 `noodle schema mise` 和 `noodle schema orders`，**以命令输出为准**（v0.1.5 的字段和旧文档不一样：stage 用 `do` / `with`，没有 `skill` / `status`）。
3. 读 `.noodle.toml` 的 `[routing.defaults]`，订单里的 provider / model 要和它一致（见「路由」）。
4. 用 `noodle status` 看当前有没有在跑的 cook；有活跃订单时不要重复排同一批 backlog。
5. 只写 `.noodle/orders-next.json`。**不要**直接写 `orders.json`，不改代码，不 commit，不动 `.noodle/` 以外的文件。

## 这个项目的 backlog 形状

- backlog 来自仓库根目录的 `todos.md`（默认 backlog adapter 解析），mise 里每条只有 `id`、`title`、`status`（可选 `plan`）。
- 一条 backlog = 一个独立的小改造，标题里已经写清了现象、涉及文件和验收标准。订单的 `prompt` 要把这些原文带上，不要改写成空泛的一句话。
- 已注册的任务类型看 mise 的 `task_types`。现在是 `execute` 和 `schedule` 两个：业务订单只用 `"do": "execute"` 的**单阶段**；`schedule` 由 loop 在需要重排时单独派，不要把它塞进业务订单的 stage。不要排不存在的 `quality` / `reflect` / `plan` 类型——没有对应的 SKILL.md，派出去只会失败。
- `task_types[].schedule` 是 prose，按它的意思排位置，不要机械照抄。

## 排哪些、排几个

按「坏了会怎样」排序，不按 backlog 编号：

1. **数据丢失、安全洞、不可逆损坏**优先（例如保存失败、越权请求、破坏性迁移）。
2. **回归与验证类**其次（补齐测试、把没验证过的平台或场景实机跑一遍）。
3. **体验/性能优化**最后。

其它规则：

- 每次最多排 **2 条**订单：本机并发上限是 4，但这个项目两条 order 经常改同一批文件（`server/files.ts`、`src/canvas/*`、`server/routes/*`），并行多了 merge 必冲突。两条订单碰同一文件时只排一条。
- 一条 backlog 一条订单，`id` 用 backlog 的 id 字符串（例如 `"2"`），不要几条 backlog 合成一条。
- 已被 `status.json` 的 active、mise 的 `active_summary` 和 `recent_events` 覆盖的（同样的文件、同样的验收标准）跳过，别排重复。
- `recent_history` 里同一订单连续失败 2 次以上：先不排，在 `extra_prompt` 里写清失败现象，或留着等人工看。
- 需要本机没有的环境才能做的条目（例如标题里写「需要 Windows 实机」的验证类任务）不要派给本机 codex：把它的 id 写进 `action_needed`，等人工在对应环境做。本机是 Linux。
- 没有可排的活时，仍然写 `{"orders": []}`。空订单表示「调度跑过了」，不是没跑。

## 订单内容

按 `noodle schema orders` 的结构写。最小可用示例：

```json
{
  "orders": [
    {
      "id": "<backlog id>",
      "title": "<backlog 标题短版：现象 + 目标>",
      "rationale": "<为什么现在排它：引用上面的优先级规则，一两句>",
      "stages": [
        {
          "do": "execute",
          "with": "codex",
          "model": "gpt-6.1-sol",
          "runtime": "process",
          "prompt": "<自包含的任务说明书，见下>",
          "extra_prompt": "<可选：这次的注意事项，1000 字符以内>"
        }
      ]
    }
  ]
}
```

`prompt` 必须自包含（执行 agent 只看得到它和 execute 技能，不会去看 mise）：

- 现象和验收标准：原样带上 backlog 标题里的关键事实。
- 涉及文件：写出路径和入口函数（例如 `src/<模块>/<文件>.ts` 的某个函数、`server/routes/<文件>.ts` 的某条路由）。
- 验证方式：这次要补哪类测试（server 用 `node:test`，前端用 vitest）。
- 约束：不动无关文件、不动 `package.json` 依赖、在 worktree 里做、四条验证命令全绿再提交。

`runtime` 用 `"process"`（本机跑 codex CLI）；这个仓库没有配 sprites / cursor，mise 的 `available_runtimes` 以实际输出为准。

## 路由

- `with` 只填 `codex`（本机已装，claude 没配）。
- `model` 用 `.noodle.toml` 里 `routing.defaults.model` 的值（当前 `gpt-6.1-sol`，和本机 `~/.codex/config.toml` 一致）。改配置时订单跟着改，别在订单里写死别的型号。
- `mode = "manual"`：你只写订单，不负责触发 `noodle start`，不改 mode，不 merge。

## 写文件

写 `.noodle/orders-next.json`，JSON 必须能被 `noodle schema orders` 描述的结构解析：

- 顶层是 `{"orders": [...]}`，别加注释、别加尾逗号。
- 每个 stage 的 `do` 必须出现在 mise 的 `task_types[].key` 里；只写 schema 里有的字段（`do`、`with`、`model`、`runtime`、`prompt`、`extra_prompt`、`group`）。
- 不要写 `skill`、`status`、`task_key` 这些旧文档字段——loop 会忽略或报错。
- 写完后用 `jq . .noodle/orders-next.json` 自检一遍，确认是合法 JSON 且订单数符合预期。

不要做：不开工、不改代码、不 merge、不 commit、不清空 backlog、不伪造执行结果。
