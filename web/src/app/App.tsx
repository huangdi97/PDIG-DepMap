import { useEffect, useState, type ReactNode } from 'react'
import { useRuntime } from './store.tsx'
import { primaryKeyOf, useRoute } from './routes.ts'
import { AppShell } from './shell/AppShell.tsx'
import { ToastHost } from './shell/ToastHost.tsx'
import { SearchOverlay } from '../features/search/SearchOverlay.tsx'
import { LockScreen } from '../features/lock/LockScreen.tsx'
import { Onboarding } from '../features/onboarding/Onboarding.tsx'
import { NowView } from '../features/now/NowView.tsx'
import { InfrastructureView } from '../features/infrastructure/InfrastructureView.tsx'
import { NodeDetail } from '../features/infrastructure/NodeDetail.tsx'
import { FindingsView } from '../features/findings/FindingsView.tsx'
import { ChangeView } from '../features/change/ChangeView.tsx'
import { PlanView } from '../features/change/PlanView.tsx'
import { RecordsView } from '../features/records/RecordsView.tsx'
import { ImportView } from '../features/import/ImportView.tsx'
import { MeView } from '../features/settings/MeView.tsx'
import { LabProvider } from '../lab/store.tsx'
import { LabAgendaView, LabBillingView, LabTrashView } from '../lab/LabPages.tsx'
import { clearExpiredLease, leaseHolder } from '../storage/lease.ts'
import type { LeaseRecord } from '../storage/indexed-db.ts'

export function App(): ReactNode {
  const { status, booting, dataError } = useRuntime()

  if (booting) {
    return (
      <div className="boot">
        <div className="boot-mark" aria-hidden="true">
          P
        </div>
        <p>正在准备本地工作区…</p>
      </div>
    )
  }

  if (!status) {
    return (
      <div className="boot boot-error" role="alert">
        <h1>无法启动本地工作区</h1>
        <p>{dataError ?? '浏览器环境不支持所需的加密或存储能力。'}</p>
        <p className="boot-hint">
          请使用最新版 Chromium / Firefox / Safari，并确认未处于隐私浏览限制模式。
        </p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => window.location.reload()}
        >
          重新加载
        </button>
      </div>
    )
  }

  if (status.lifecycle === 'lease_denied') {
    return <LeaseBlocked />
  }

  if (status.lifecycle === 'no_vault') {
    return <Onboarding />
  }

  if (status.lifecycle !== 'unlocked') {
    return <LockScreen />
  }

  return <Workspace />
}

function Workspace(): ReactNode {
  const { status, refresh } = useRuntime()
  const route = useRoute()
  const [searchOpen, setSearchOpen] = useState(false)
  const primary = primaryKeyOf(route)

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 每次进入主界面拉一次数据（确保跨标签页/跨路由的读数不会陈旧）。
  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <LabProvider>
      <AppShell primary={primary} onOpenSearch={() => setSearchOpen(true)}>
        <div className="workspace-grid">
          <main className="workspace-main" id="main">
            {route.name === 'now' ? <NowView /> : null}
            {route.name === 'findings' ? <FindingsView /> : null}
            {route.name === 'infrastructure' ? <InfrastructureView /> : null}
            {route.name === 'node' ? <NodeDetail nodeId={route.id} /> : null}
            {route.name === 'change' ? <ChangeView /> : null}
            {route.name === 'plan' ? <PlanView planId={route.id} /> : null}
            {route.name === 'records' ? <RecordsView /> : null}
            {route.name === 'import' ? <ImportView /> : null}
            {route.name === 'me' ? <MeView /> : null}
            {route.name === 'lab-billing' ? <LabBillingView /> : null}
            {route.name === 'lab-agenda' ? <LabAgendaView /> : null}
            {route.name === 'lab-trash' ? <LabTrashView /> : null}
          </main>
        </div>
        {status && !status.persisted && status.lifecycle === 'unlocked' ? (
          <div className="save-banner" role="status" data-testid="unsaved-banner">
            {status.demoMode
              ? 'DEMO / SAMPLE REALITY：示例数据不会写入本地 vault。'
              : '变更尚未安全保存：浏览器存储写入未成功，请导出加密备份。'}
          </div>
        ) : null}
        {searchOpen ? <SearchOverlay onClose={() => setSearchOpen(false)} /> : null}
        <ToastHost />
      </AppShell>
    </LabProvider>
  )
}

/** 只读诊断 + 失效租约自助恢复：绝不绕过活写者的单写者围栏。 */
function LeaseBlocked(): ReactNode {
  const [lease, setLease] = useState<LeaseRecord | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [clearing, setClearing] = useState(false)

  useEffect(() => {
    let active = true
    const read = async (): Promise<void> => {
      const record = await leaseHolder()
      if (active) {
        setLease(record)
        setNow(Date.now())
      }
    }
    void read()
    const timer = setInterval(() => void read(), 1000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  const updatedAgo = lease ? Math.max(0, Math.round((now - Date.parse(lease.updatedAt)) / 1000)) : 0
  const stale = lease !== null && lease.expiresAt <= now

  return (
    <div className="boot boot-error" role="alert" data-testid="lease-blocked">
      <h1>PDIG 已在另一个标签页中打开</h1>
      <p>
        为避免两个标签页互相覆盖，这里保持只读阻断。请切换到已打开的那个标签页，或关闭它后重新加载。
      </p>
      <p className="boot-hint" data-testid="lease-status">
        {lease === null
          ? '当前没有有效租约记录，可重新检查。'
          : stale
            ? `租约已失效（更新于 ${updatedAgo} 秒前），可清除失效租约并重试。`
            : `租约仍有效：最近更新于 ${updatedAgo} 秒前，剩余约 ${Math.ceil((lease.expiresAt - now) / 1000)} 秒；若该数字持续刷新，说明另一个标签页仍在活动。`}
      </p>
      <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
        重新检查
      </button>
      {stale ? (
        <button
          type="button"
          className="btn btn-primary"
          disabled={clearing}
          onClick={() => {
            setClearing(true)
            void clearExpiredLease().finally(() => window.location.reload())
          }}
        >
          清除失效租约并重试
        </button>
      ) : null}
    </div>
  )
}
