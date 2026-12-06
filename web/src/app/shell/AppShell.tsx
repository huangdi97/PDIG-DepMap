import type { ReactNode } from 'react'
import { useRuntime } from '../store.tsx'
import { navigate } from '../routes.ts'
import { PRIMARY_ROUTES } from '../routes.ts'

/**
 * 消费端外壳（Android R17 浅色设计）：
 * - 顶栏：40px 蓝色圆角方块 + PDIG / 本机预览 + 搜索 / 我
 * - 底部五项主导航：现在 / 基础设施 / 变更 / 记录 / 我（桌面与手机同一套导航）
 * - 桌面不再有左侧工程侧栏：导航只有一处，避免两套入口互相漂移。
 *
 * 锁定入口在「我」页（立即锁定）：产品把锁定当成长动作，不放在顶栏。
 */
const NAV_LABELS: Record<(typeof PRIMARY_ROUTES)[number], string> = {
  now: '现在',
  infrastructure: '基础设施',
  change: '变更',
  records: '记录',
  me: '我',
}

const NAV_ICONS: Record<(typeof PRIMARY_ROUTES)[number], { outline: ReactNode; solid: ReactNode }> =
  {
    now: {
      outline: (
        <>
          <path d="M3.5 11.2 12 4.2l8.5 7" />
          <path d="M6 10.4V20h12v-9.6" />
          <path d="M10 20v-5.2h4V20" />
        </>
      ),
      solid: (
        <>
          <path d="M12 3.1 2.6 11a1 1 0 0 0 1.3 1.5L5 11.6V20a1 1 0 0 0 1 1h4.4v-5.6h3.2V21H18a1 1 0 0 0 1-1v-8.4l1.1.9A1 1 0 0 0 21.4 11Z" />
        </>
      ),
    },
    infrastructure: {
      outline: (
        <>
          <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.6" />
        </>
      ),
      solid: (
        <>
          <path d="M12 21.4s7.6-6.6 7.6-11.6a7.6 7.6 0 1 0-15.2 0c0 5 7.6 11.6 7.6 11.6Zm0-8.4a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4Z" />
        </>
      ),
    },
    change: {
      outline: (
        <>
          <path d="M3.6 8.4a8.5 8.5 0 0 1 14.2-2.2" />
          <path d="M18.4 2.6v4.2h-4.2" />
          <path d="M20.4 15.6a8.5 8.5 0 0 1-14.2 2.2" />
          <path d="M5.6 21.4v-4.2h4.2" />
        </>
      ),
      solid: (
        <>
          <path d="M12 3a9 9 0 0 0-7.9 4.6l1.9 1.1A6.8 6.8 0 0 1 16.8 8H14v2.2h6.3V4h-2.2v2.4A9 9 0 0 0 12 3Zm7.9 12.2A9 9 0 0 1 4 15.9h2.8L4 13.8H3.5v6.2h2.2v-2.4A9 9 0 0 0 21 11.8Z" />
        </>
      ),
    },
    records: {
      outline: (
        <>
          <rect x="3.4" y="5" width="17.2" height="16" rx="3" />
          <path d="M3.4 10h17.2M8 3v3.4M16 3v3.4" />
        </>
      ),
      solid: (
        <>
          <path d="M8 2.2a1 1 0 0 1 1 1V4h6v-.8a1 1 0 1 1 2 0V4h.6a3.4 3.4 0 0 1 3.4 3.4v10.2A3.4 3.4 0 0 1 17.6 21H6.4A3.4 3.4 0 0 1 3 17.6V7.4A3.4 3.4 0 0 1 6.4 4H7v-.8a1 1 0 0 1 1-1ZM4.9 10.4v7.2a1.5 1.5 0 0 0 1.5 1.5h11.2a1.5 1.5 0 0 0 1.5-1.5v-7.2Z" />
        </>
      ),
    },
    me: {
      outline: (
        <>
          <circle cx="12" cy="8.2" r="3.9" />
          <path d="M4.6 20.4c.7-3.8 3.3-5.8 7.4-5.8s6.7 2 7.4 5.8" />
        </>
      ),
      solid: (
        <>
          <circle cx="12" cy="8" r="4.3" />
          <path d="M12 14.1c-4.6 0-7.5 2.4-8.2 6.1a1 1 0 0 0 1 1.2h14.4a1 1 0 0 0 1-1.2c-.7-3.7-3.6-6.1-8.2-6.1Z" />
        </>
      ),
    },
  }

export function AppShell({
  primary,
  onOpenSearch,
  children,
}: {
  primary: (typeof PRIMARY_ROUTES)[number]
  onOpenSearch: () => void
  children: ReactNode
}): ReactNode {
  const { status } = useRuntime()
  const demo = status?.demoMode === true

  return (
    <div className={`shell ${demo ? 'demo' : ''}`}>
      <a className="skip-link" href="#main">
        跳到主内容
      </a>
      {demo ? (
        <div className="demo-banner" role="status" data-testid="demo-banner">
          DEMO / SAMPLE REALITY — 示例数据，仅用于演示；不会写入本地 vault。
        </div>
      ) : null}

      <header className="topbar" data-testid="topbar">
        <span className="topbar-mark" aria-hidden="true">
          P
        </span>
        <div className="topbar-title">
          <strong>PDIG</strong>
          <small>本机预览 · {demo ? 'demo' : 'local vault'}</small>
        </div>
        <button
          type="button"
          className="topbar-icon"
          onClick={onOpenSearch}
          aria-label="搜索"
          aria-keyshortcuts="Control+K"
          data-testid="topbar-search"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="11" cy="11" r="6.4" />
            <path d="m16 16 4.4 4.4" />
          </svg>
        </button>
        <button
          type="button"
          className="topbar-avatar"
          onClick={() => navigate('/me')}
          aria-label="我"
          data-testid="topbar-me"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="8.4" r="3.9" />
            <path d="M4.8 20.2c.8-3.7 3.4-5.6 7.2-5.6s6.4 1.9 7.2 5.6" />
          </svg>
        </button>
      </header>

      <div className="shell-body">{children}</div>

      <nav className="bottom-nav" aria-label="主导航">
        {PRIMARY_ROUTES.map((key) => {
          const active = primary === key
          return (
            <button
              key={key}
              type="button"
              className={`bottom-item ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
              data-testid={`nav-${key}`}
              onClick={() => navigate(key === 'now' ? '/' : `/${key}`)}
            >
              <span className="bottom-icon-pill">
                <svg
                  className={`bottom-icon ${active ? 'solid' : 'outline'}`}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                >
                  {active ? NAV_ICONS[key].solid : NAV_ICONS[key].outline}
                </svg>
              </span>
              <span>{NAV_LABELS[key]}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
