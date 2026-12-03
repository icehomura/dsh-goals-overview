/**
 * Standalone preview of the goals overview. It renders a DSH-like shell and
 * mounts the production overlay through the same mount path the plugin uses.
 */

import { StrictMode, type JSX } from 'react'
import { createRoot } from 'react-dom/client'
import { mountOverview } from '../ui/mount.tsx'
import { MockOverviewSource } from './mock-source.ts'
import './demo.css'

const SESSIONS = [
  { title: 'release-0.2.3', active: true, idle: false },
  { title: 'docs-refresh', active: false, idle: false },
  { title: 'flaky-tests', active: false, idle: true },
  { title: 'cleanup', active: false, idle: true },
]

/** The fake application behind the overlay. */
function DemoShell(): JSX.Element {
  return (
    <div className="demo">
      <aside className="demo-side">
        <div className="demo-brand">
          <span className="demo-logo" aria-hidden="true" />
          <span>DeepSeek Harness</span>
        </div>
        <div>
          <div className="demo-sectionTitle">Sessions</div>
          <div className="demo-sessions">
            {SESSIONS.map(session => (
              <div
                key={session.title}
                className="demo-session"
                data-active={session.active}
                data-idle={session.idle}
              >
                <span className="demo-sessionDot" aria-hidden="true" />
                <span>{session.title}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="demo-sideFoot">preview · dsh-goals-overview</div>
      </aside>

      <main className="demo-main">
        <header className="demo-topbar">
          <span className="demo-title">release-0.2.3</span>
          <span className="demo-chip">web profile</span>
          <span className="demo-chip">/GOAL queue</span>
        </header>

        <div className="demo-chat">
          <div className="demo-msg">
            <span className="demo-msgAvatar" data-me="true" aria-hidden="true" />
            <div className="demo-msgBody">
              <strong>You</strong>
              <div>/GOAL 整理 0.2.3 发布清单并验证桌面端安装包</div>
            </div>
          </div>

          <div className="demo-msg">
            <span className="demo-msgAvatar" aria-hidden="true" />
            <div className="demo-msgBody">
              <strong>DSH</strong>
              <div>已核对发布清单的前 6 轮：npm 包版本、插件兼容性矩阵都已确认，正在补齐桌面端安装包的签名校验。</div>
              <div className="demo-tool">$ pnpm build:plugin &amp;&amp; pnpm test</div>
            </div>
          </div>

          <div className="demo-msg">
            <span className="demo-msgAvatar" data-me="true" aria-hidden="true" />
            <div className="demo-msgBody">
              <strong>You</strong>
              <div>/GOAL 修复登录页在窄屏下的回归问题</div>
              <div>/goal 给 CLI 增加 --profile 的帮助说明</div>
              <div>顺便看一下 CI 的缓存命中率</div>
            </div>
          </div>
        </div>

        <div className="demo-composer">Message the harness…</div>
      </main>
    </div>
  )
}

const source = new MockOverviewSource()
source.start()
window.addEventListener('pagehide', () => { source.stop() })
mountOverview(source, { defaultExpanded: true })

/** Hint card that explains the preview and restarts its timeline. */
function Hint(): JSX.Element {
  return (
    <div className="demo-hint">
      <div className="demo-hintTitle">dsh-goals-overview 预览</div>
      <div>
        右下角是插件真实挂载的悬浮球：胶囊显示当前 profile 与运行中的目标数，
        展开后列出运行中、排队中与已阻塞的目标，计时每秒刷新。
      </div>
      <div className="demo-actions">
        <button type="button" className="demo-button" onClick={() => { source.restart() }}>
          重播时间线
        </button>
      </div>
    </div>
  )
}

createRoot(document.getElementById('app') as HTMLElement).render(
  <StrictMode>
    <DemoShell />
    <Hint />
  </StrictMode>,
)
