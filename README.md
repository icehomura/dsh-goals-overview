# dsh-goals-overview

DeepSeek Harness Web 插件（bundle）：右下角悬浮球显示当前运行的 profile 和运行中的
目标数，展开成卡片后列出运行中、已阻塞与**已持久化保存的已完成目标**，并给每个目标计时。
目标原文保存到 Host 的文件里，可复制、可单条删除、可清空已完成列表。

English summary: a DSH Web plugin whose floating ball reports the serving profile
and live goal timers. Exact objectives are persisted by the host in a JSON
archive so they survive goal replacement, and the completed list supports copy
and delete.

![Collapsed capsule](docs/screenshot-capsule.png)

![Expanded card](docs/screenshot-card.png)

![Settings modal](docs/screenshot-settings.png)

> **快速安装（AI 可直接照做）**：
> `git clone https://github.com/icehomura/dsh-goals-overview.git && cd dsh-goals-overview && pnpm install && pnpm release && node scripts/install.mjs web`，
> 然后重启 `dsh web --profile web`。详见[安装到 DSH](#安装到-dsh)。

## 插件形态

这个仓库本身就是一个 DSH bundle，没有独立应用入口：

- `package.json` 声明 `dsh.bundle.patch = ./cordis.patch.yml` 与 `dsh.client.platform = web`。
- `cordis.patch.yml` 插入 host 侧插件行 `dsh-goals-overview`。
- `lib/index.js` 是 node 半边（ESM）：注入 profile、提供存档路由。
- `lib/client.js` 是浏览器半边（client-modules 通过 `exports["./client"]` 加载）：
  订阅 `ctx.sessions`，挂载悬浮球。

## 构建（TS + Vite）

浏览器半边用 Vite 的 library 模式产出 CommonJS，再由
[`tooling/vite-dsh-client.ts`](tooling/vite-dsh-client.ts) 包成 DSH 模块加载器要求的
闭包工厂：`window.__ModuleLoader__.load({ id, factory, meta })`。React 保持 external。

```bash
pnpm install
pnpm build        # lib/client.js + lib/index.js
pnpm release      # 构建并打包到 release/dsh-goals-overview-<version>.tgz
```

## 安装到 DSH

> **AI / 自动化安装**：按「一键安装」顺序执行 4 条命令，再重启 DSH 进程即可。命令在
> macOS、Linux、Git Bash、PowerShell 下通用；安装脚本幂等，可重复执行。

前置条件：

- Node.js ≥ 20，`pnpm --version` 有输出（`npm i -g pnpm` 或 `corepack enable`）
- 已安装 DSH，且 `dsh --version` 能输出版本；`dsh` 必须在 PATH 里
- 目标 profile 已经初始化过（最常见的是 `web`；不存在时安装命令会自动创建）

### 一键安装

```bash
git clone https://github.com/icehomura/dsh-goals-overview.git
cd dsh-goals-overview
pnpm install
pnpm release
node scripts/install.mjs web
```

`scripts/install.mjs` 做三件事：

1. 取 `release/` 里最新的 `dsh-goals-overview-<version>.tgz`（没有就先 `pnpm release`）
2. 执行 `dsh plugin --profile web add "file:<tgz>"`
3. 把 `dsh-goals-overview` 写进 `$DSH_HOME/profiles/web/package.json` 的
   `dsh.profile.bundles`（已存在则跳过）

可用环境变量覆盖默认值：`DSH_HOME`（默认 `~/.dsh`）、`DSH_BIN`（默认 `dsh`，
可传绝对路径）。装到其它 profile 就换参数：`node scripts/install.mjs headless`。

### 重启 DSH（必须）

DSH 只在进程启动时组合 bundle，装完必须重启对应 profile 的进程：

```bash
# 先停掉正在运行的 dsh web / 桌面端窗口，再启动
dsh web --profile web
```

桌面端：完全退出后重新打开。

### 验证

- `$DSH_HOME/profiles/web/package.json` 的 `dsh.profile.bundles` 含 `dsh-goals-overview`
- `$DSH_HOME/profiles/web/node_modules/dsh-goals-overview/package.json` 存在且版本匹配
- 打开 Web UI，右下角出现悬浮球；浏览器控制台无报错

### 手工安装（不用脚本）

```bash
pnpm release
TGZ="$(ls release/dsh-goals-overview-*.tgz | tail -n 1)"
dsh plugin --profile web add "file:$PWD/$TGZ"
```

再把 `"dsh-goals-overview"` 加入 `$DSH_HOME/profiles/web/package.json` 的 bundles：

```json
{
  "dsh": {
    "profile": {
      "bundles": ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "dsh-goals-overview"]
    }
  }
}
```

然后重启 DSH。

### 升级 / 卸载

```bash
# 升级
git pull
pnpm install
pnpm release
node scripts/install.mjs web
# 重启 dsh

# 卸载
dsh plugin --profile web remove dsh-goals-overview
# 再从 dsh.profile.bundles 删掉 dsh-goals-overview，然后重启
```

### 常见问题

| 现象 | 处理 |
|---|---|
| `dsh: command not found` | 把 DSH CLI 加入 PATH，或 `DSH_BIN=/绝对路径/dsh node scripts/install.mjs web` |
| 装完没有悬浮球 | 确认已重启进程；确认 bundles 含 `dsh-goals-overview` |
| 卡片里的 profile 显示 `unknown` | node 半边未加载：检查 bundles 并重启 |
| 升级后还是旧界面 | 重新 `pnpm release` → 安装 → 重启；bundle 组合不热更新 |

## 功能

- **悬浮球 ⇄ 卡片**：胶囊显示 profile 与运行中的目标数；点击展开为圆角卡片，
  折叠按钮或 `Esc` 收起。
- **可拖动**：按住胶囊拖动可移动位置；展开后按住卡片头部（避开关闭按钮）也能拖动。
  位置记在浏览器 `localStorage`，并自动夹取到视口内。覆盖层宿主不接收页面点击，
  只有球/卡片本身的区域会拦截鼠标。
- **尺寸可调**：展开后拖动任意边或四角调整宽高（最小 300×320），松手即记忆，
  刷新后保持；窗口缩小时自动夹取回视口。
- **跟随 DSH 主题**：所有颜色取自 `--dsw-alias-*` 主题令牌（无固定品牌色），
  浅色、深色、跟随系统都由 DSH 的外观设置决定；已在真实实例中验证两种模式。
- **点击跳转会话**：点击目标原文即打开对应会话。DSH 里目标与会话严格一对一，所以直接
  用目标所属的 sessionId 导航（node 侧不参与）。
- **搜索**：卡片头部有一个严格居中、带搜索图标的输入框，按目标原文实时过滤列表；左侧是
  状态与 profile 名，右侧是设置/关闭按钮。
- **设置**：卡片右上角齿轮打开卡内设置模态框，两个自定义开关分别控制
  「显示已完成目标」与「显示已存档目标」；打开“已存档”后，归档会话里的目标会以
  「已存档」分组列出（没有时显示空状态提示）。
- **运行中**：目标投影 `phase === 'active'` 即计入；多轮续跑期间计时不断。
- **所属项目**：每行标注目标所在项目——优先用 Workspace 标题，找不到时用会话目录名
  （不再显示 session 标题）。
- **已阻塞**：单独展示，带阻塞原因与停表后的时长。
- **已完成（持久化）**：目标完成时把原文、项目、耗时、完成时间写进 Host 存档；
  卡片里可**复制原文**、**删除单条**、**清空全部**。
- **profile**：显示 DSH 实际启动的 profile（`web`、`desktop`、`headless` 或自定义名字）。

> 排队统计已移除：DSH 的目标无法真正排队，排队条目不会再被扫描或展示。

## 计时规则

- 开始：目标被运行（投影的 `createdAt`；页面中途打开也从它起算）。
- 持续：AI 未把目标标记为完成之前，中间多少轮交互都不停表。
- 停止：`complete` / `blocked` 在投影的 `updatedAt` 停下。
- 重启：目标从阻塞/完成恢复为 `active` 时**继续累计**——运行中的计时显示此前所有运行段
  之和再加上当前这一段，不会归零。
- 会话归档（DSH 的“删除会话”实际就是归档）：该会话的目标会被**隐藏**，不再计时、
  不计入运行中，也**不会**被插件改写成已完成或写入存档；解除归档后目标重新出现，
  从解除时刻开始新一段计时，此前累计的时长保留。
- 已完成记录显示同一份**累计总时长**（跨多次运行累加），不因结束或重启而重置；
  除非你在列表里手动删除或清空，否则不会消失。

## 目标原文存在哪

- Host 半边把记录写到 `$DSH_HOME/goals-overview/archive.json`
  （默认 `~/.dsh/goals-overview/archive.json`，`DSH_HOME` 优先）。
- 浏览器半边通过精确路由 `/dsh-goals-overview/archive` 读写；该路由要求 DSH 已认证的
  Peer（`auth: required`），不会对局域网匿名开放。
- 文件是原子写入（临时文件 + rename），并发写入串行化，最多保留 500 条。
- 删除采用 tombstone：记录仍留在文件里但不再展示，因此同一个已完成目标不会被下次
  观测重新加回；当目标再次发生真实变化（恢复运行、改写目标）时会重新出现。
- 只有新的真实变化才会触发写盘；未变化的目标不会重复上传。

## 数据来源

- 目标：`ctx.sessions.list` 的 `SessionListState` 中每个会话的 summary 投影
  （`goal` 不是 `summary: false`），不需要打开会话。
- 项目：`ctx.workspaces.list` 的 `items[].sessionIds` 建立“会话 → Workspace 标题”映射；
  未归入 Workspace 的会话回退到其 `cwd` 目录名，再回退到会话标题。
- 已完成列表：Host 存档文件，经插件路由读取；打开页面时先加载，再与实时投影合并。
- profile：node 半边在 `webserver/index-inject` 时写入
  `globalThis.__DSH_GOALS_OVERVIEW__ = { profile }`。

## 验证

```bash
pnpm test        # 48 个单元测试：计时、存档合并、投影读取、看板、数据源、Host 文件存储
pnpm typecheck
pnpm verify      # 用假模块加载器物化 lib/client.js，并检查 node 半边的 profile 注入
```

集成验证（需要本机 `dsh`）：另起实例，用 Playwright 打开页面，检查路由读写与悬浮球渲染：

```bash
dsh --profile <tmp-profile> --port 6099 --no-open
node scripts/verify-live.mjs "http://127.0.0.1:6099/?token=..."
```

## 结构

| 目录 | 职责 |
|---|---|
| `src/core` | 纯逻辑：领域类型、存档合并、计时状态机、投影读取、看板组装 |
| `src/ui` | React 界面：胶囊/卡片、目标行、复制/删除、Shadow DOM 宿主、时钟 hook |
| `src/plugin` | 插件两半与存档传输：浏览器半边、node 半边、HTTP transport |
| `tooling` | Vite 适配器：把入口 chunk 包成 DSH 模块加载器的闭包工厂 |
| `tests` | Vitest 单元测试 |

## 已知取舍

- “运行中”只统计 `phase === 'active'`；用户主动 `paused` 的目标不进入卡片。
- 页面在目标运行中途才打开时，计时起点用投影的 `createdAt`（DSH 不投影每轮真实开始时间）。
- 已完成列表只展示 `complete`；被清除但未完成的目标只留在存档文件里。
- `docs/goal-lifecycle.md` 记录了对 DSH goal 生命周期的调研：目标完成后不会在数据层
  消失，只是 Web 的目标条不再渲染它。