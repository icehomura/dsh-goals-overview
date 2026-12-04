# dsh-goals-overview

DeepSeek Harness Web 插件（bundle）：右下角悬浮球显示当前运行的 profile 和运行中的
目标数，展开成卡片后列出运行中、排队中、已阻塞的目标，并给每个目标计时。

English summary: a DSH Web plugin, built with TypeScript and Vite, whose floating
ball reports the serving profile, the running goal count, the unsent queue
entries that start with `/GOAL`, and a live timer per goal (stops on
complete/blocked, restarts on resume).

![Collapsed capsule](docs/screenshot-capsule.png)

![Expanded card](docs/screenshot-card.png)

## 插件形态

这个仓库本身就是一个 DSH bundle，没有独立应用入口：

- `package.json` 声明 `dsh.bundle.patch = ./cordis.patch.yml` 与 `dsh.client.platform = web`。
- `cordis.patch.yml` 插入 host 侧插件行 `dsh-goals-overview`。
- `lib/index.js` 是 node 半边（ESM，由 Loader 加载）；`lib/client.js` 是浏览器半边
  （由 client-modules 通过 `exports["./client"]` 加载）。
- 浏览器半边的入口 `src/plugin/client.tsx` 订阅 `ctx.sessions` 并挂载悬浮球。

## 构建（TS + Vite）

浏览器半边用 Vite 的 library 模式产出 CommonJS，再由
[`tooling/vite-dsh-client.ts`](tooling/vite-dsh-client.ts) 包成 DSH 模块加载器要求的
闭包工厂：

```js
window.__ModuleLoader__.load({ id: 'dsh-goals-overview', factory: require => { … }, meta: () => ({}) })
```

React 保持 external，由平台模块表提供。

```bash
pnpm install
pnpm build        # lib/client.js + lib/index.js
pnpm release      # 构建并打包到 release/dsh-goals-overview-<version>.tgz
```

## 安装

```bash
pnpm release
dsh plugin --profile web add "file:/绝对路径/dsh-goals-overview/release/dsh-goals-overview-0.1.1.tgz"
```

已有 profile 还需要把包名加入 `$DSH_HOME/profiles/<profile>/package.json` 的
`dsh.profile.bundles`（新建 profile 时 DSH 会自动加），然后重启 `dsh web`：

```json
{
  "dsh": {
    "profile": {
      "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "dsh-goals-overview"]
    }
  }
}
```

## 功能

- **悬浮球 ⇄ 卡片**：胶囊固定显示 profile 与运行中的目标数；点击后同一元素用宽度/高度
  动画展开为圆角卡片，折叠按钮或 `Esc` 收起。
- **profile**：显示 DSH 实际启动的 profile（`web`、`desktop`、`headless` 或自定义名字），
  不再是只认 web profile。
- **目标统计**：扫描每个会话 inbox 投影的两条未发送队列（`next-turn`、`next-step`），
  只统计文本以 `/GOAL` 开头的条目；总数 = 排队中 + 运行中。
- **运行中**：目标投影 `phase === 'active'` 即计入，多轮续跑期间计时不断。
- **排队中**：显示 `/GOAL` 之后的 objective、所属会话、等待时长，以及队列消息携带的
  附件摘要（`N 张图片` / `N 个文件`）；文件名的完整列表在悬停提示里。
- **已阻塞**：单独展示，带阻塞原因与停表后的时长。
- **计时规则**：
  - 开始：目标被运行（投影的 `createdAt`；页面中途打开也从它起算）。
  - 持续：AI 未把目标标记为完成之前，中间多少轮交互都不停表。
  - 停止：`complete` / `blocked` 在投影的 `updatedAt` 停下。
  - 重启：恢复为 `active` 时新开一段计时，实时时长从 0 开始，累计总时长保留。

## 队列识别规则

- **大小写不敏感**：`/GOAL`、`/goal`、`/Goal` 都匹配。
- **前导空白可忽略**：`  /goal 做点事` 也算。
- **必须有词边界**：`/goal` 单独一条会匹配（objective 为空），`/goals`、`/goalx` 不算。
- **仅文本块**：队列项里的文本块拼接后判断前缀；纯图片、纯文件条目不计入。
- **两条队列都扫**：`next-turn` 与 `next-step`，按消息 id 去重。

除了数量，插件读取并展示的详细信息：

| 字段 | 来源 | 展示位置 |
|---|---|---|
| objective | `/GOAL` 之后的文本 | 卡片行主标题（两行截断，悬停看全文） |
| 会话 | 会话 summary 的 `displayTitle` | 行副标题 |
| 队列车道 | `next-turn` / `next-step` | 内部字段（用于去重与排序） |
| 图片/文件数 | 消息 `content` 里的 `image`/`file` 块 | 行副标题 |
| 文件名 | file 块的 `attachment.name` | 悬停提示 |
| 等待时长 | 页面首次观察到该条目 | 行右侧计时 |

## 用户修改目标时

改动能实时读到，因为插件每次都重算 inbox / goal 投影，而不是缓存一份文本：

| 用户操作 | 读到的结果 |
|---|---|
| 在输入框队列里内联编辑 `/goal` 文本 | 行内 objective 立即更新；消息 id 不变，等待时长继续累计；编辑后不再以 `/goal` 开头就从列表消失 |
| 把普通排队消息改成 `/goal ...` | 立即出现在“排队中”，等待时长从这次观测开始 |
| 编辑时删掉附件 | 只保留文本（DSH 的队列编辑只接受文本块），图片/文件计数随之归零 |
| `/goal edit <objective>` 修改正在运行的目标 | 运行中行的 objective 更新，goal id 与 phase 不变，计时不重置（仍是同一轮运行） |
| `/goal clear` 或新建目标替换 | 旧目标从投影消失，计时停止并从卡片移除 |

链路：队列编辑走 `updateQueue(edit)` → host `agent.inbox.replace(itemId, …)`（同 id）
→ `agent/inbox/spliced` → `inbox` 投影更新 → control 帧 → 客户端投影存储 →
`ctx.sessions.list` 通知 → 插件重算看板。

## 数据来源

- 全部来自客户端已有的投影，不额外开连接：`ctx.sessions.list` 的 `SessionListState`
  里带有每个会话的 summary 投影，`goal` 与 `inbox` 都不是 `summary: false`，因此
  不需要打开会话。
- profile 由 node 半边在 `webserver/index-inject` 时写入
  `globalThis.__DSH_GOALS_OVERVIEW__ = { profile }`，浏览器半边读取。已验证真实实例中
  该全局与卡片中的 profile 名一致。

## 验证

```bash
pnpm test        # 47 个单元测试：队列解析、计时状态机、投影读取、看板、数据源
pnpm typecheck
pnpm verify      # 用假模块加载器物化 lib/client.js，并检查 node 半边的 profile 注入
```

集成验证（需要本机 `dsh`）：另起一个实例，用 Playwright 确认悬浮球真实渲染：

```bash
dsh --profile <tmp-profile> --port 6099 --no-open
node scripts/verify-live.mjs "http://127.0.0.1:6099/?token=..."
```

已在真实 DSH Web 实例中验证：悬浮球挂载成功、无控制台错误、卡片显示
`profile = goalsverify`（node 半边注入）与 0 个运行中目标（该 profile 下确实没有 goal）。

## 结构

| 目录 | 职责 |
|---|---|
| `src/core` | 纯逻辑：领域类型、`/GOAL` 队列解析、计时状态机、投影读取、看板组装 |
| `src/ui` | React 界面：胶囊/卡片、目标行、Shadow DOM 宿主、时钟 hook、文案 |
| `src/plugin` | 插件两半：浏览器半边订阅 `ctx.sessions`，node 半边注入 profile |
| `tooling` | Vite 适配器：把入口 chunk 包成 DSH 模块加载器的闭包工厂 |
| `tests` | Vitest 单元测试 |

## 已知取舍

- “运行中”只统计 `phase === 'active'`；用户主动 `paused` 的目标不进入卡片。
- 页面在目标运行中途才打开时，计时起点用投影的 `createdAt`（DSH 不投影每轮真实开始时间）。
- 排队目标的等待时长从本页面首次观察到该条目开始计，刷新页面会重新计时。
- 只有文本块会被识别 `/GOAL` 前缀；纯图片的队列项不计入。
- `docs/goal-lifecycle.md` 记录了对 DSH goal 生命周期的调研：目标完成后不会在数据层
  消失，只是 Web 的目标条不再渲染它。
