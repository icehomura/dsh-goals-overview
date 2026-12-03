# dsh-goals-overview

DeepSeek Harness Web 的悬浮球目标概览：胶囊显示当前运行的 profile 与运行中的目标数，
展开成卡片后列出运行中、排队中、已阻塞的目标，并给每个目标计时。

English summary: a floating ball for the DSH Web client that reports the serving
profile, the number of running goals, the unsent queue entries that start with
`/GOAL`, and a live timer per goal (stops on complete/blocked, restarts on resume).

![Collapsed capsule](docs/screenshot-capsule.png)

![Expanded card](docs/screenshot-card.png)

## 功能

- **悬浮球 ⇄ 卡片**：右下角胶囊固定显示 profile 名与运行中的目标数；点击后同一元素
  以宽度/高度动画展开为圆角卡片，卡片内折叠按钮或 `Esc` 收起。
- **profile**：胶囊和卡片都显示 DSH 实际启动的 profile（`web`、`desktop`、
  `headless` 或自定义名字），不再只认 web profile。
- **目标统计**：扫描每个会话 inbox 投影里的两条未发送队列（`next-turn`、
  `next-step`），只统计文本以 `/GOAL` 开头的条目；数量 = 排队中 + 运行中。
- **运行中列表**：目标投影 `phase === 'active'` 即计入运行中，多轮续跑期间计时不断。
- **排队中列表**：显示 `/GOAL` 之后的 objective，以及本页面观察到它的等待时长。
- **已阻塞列表**：阻塞目标单独展示，带阻塞原因与停表后的时长。
- **计时规则**：
  - 开始：目标被运行（使用投影的 `createdAt`；如果页面在目标运行后才打开，也从
    `createdAt` 起算）。
  - 持续：AI 未把目标标记为完成之前，中间经过多少轮交互都不停表。
  - 停止：`complete` 或 `blocked` 时在投影的 `updatedAt` 停下。
  - 重启：目标从阻塞/完成恢复为运行（`active`）时新开一段计时，实时时长从 0 开始，
    累计总时长继续保留。

## 快速开始

```bash
pnpm install

# 只预览界面（不依赖 DSH，使用脚本化的 mock 会话）
pnpm dev            # http://localhost:5273

# 测试与类型检查
pnpm test
pnpm typecheck

# 构建插件两半：lib/client.js + lib/index.js
pnpm build:plugin

# 冒烟检查构建产物：模块加载器注册 + host 侧 profile 注入
pnpm verify
```

### 安装到 DSH profile

```bash
pnpm install
pnpm build:plugin
dsh plugin --profile web add "file:/绝对路径/dsh-goals-overview"
# 重启 dsh web 后打开页面，右下角出现悬浮球
```

> 只安装了 browser 半边时悬浮球仍可用，但 profile 会显示为 `unknown`：profile 由
> node 半边通过页面注入提供。

## 结构与数据来源

| 目录 | 职责 |
|---|---|
| `src/core` | 纯逻辑：领域类型、`/GOAL` 队列解析、目标计时状态机、投影读取、看板组装、文案 |
| `src/ui` | React 界面：胶囊/卡片、目标行、Shadow DOM 宿主、时钟 hook |
| `src/plugin` | DSH 插件两半：browser 半边订阅 `ctx.sessions`，node 半边注入 profile |
| `src/dev` | 独立预览页与脚本化 mock 会话（走与线上相同的 core 逻辑） |
| `tooling` | Vite 适配器，把入口 chunk 包成 DSH 模块加载器认的闭包工厂 |
| `tests` | Vitest 单元测试（队列、计时、投影、看板、数据源、bundle 包装） |

数据都来自客户端已有的投影，不额外开连接：

- `ctx.sessions.list` 的 `SessionListState` 中含每个会话的 summary 投影；
  `goal` 与 `inbox` 都不是 `summary: false`，所以不必打开会话即可读取。
- profile 由 node 半边在 `webserver/index-inject` 时写入
  `globalThis.__DSH_GOALS_OVERVIEW__ = { profile }`，browser 半边直接读取。

## 工程说明

- `lib/client.js` 是 DSH 浏览器模块加载器要求的闭包工厂格式：
  `window.__ModuleLoader__.load({ id, factory: require => …, meta: () => ({}) })`，
  React 由平台的模块表提供，因此保持 external。
- 界面样式全部注入 Shadow DOM，避免与宿主页面互相污染；颜色优先使用
  `--dsw-alias-*` 主题变量，并有暗色兜底。
- `docs/goal-lifecycle.md` 记录了对 DSH goal 生命周期的调研：目标完成后不会在数据层
  消失，只是 Web 的目标条不再渲染它。

## 已知取舍

- “运行中”只统计 `phase === 'active'`；用户主动 `paused` 的目标不进入卡片。
- 页面在目标运行中途才打开时，计时起点使用投影的 `createdAt`（DSH 不投影每轮真实
  开始时间）。
- 排队目标的等待时长从本页面首次观察到该条目开始计，刷新页面会重新计时。
- 只有文本块会被识别 `/GOAL` 前缀；纯图片的队列项不计入。
