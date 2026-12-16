import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  agendaOf,
  dueWithin,
  localToday,
  seedState,
  type LabCost,
  type LabEvent,
  type LabLead,
  type LabRecord,
  type LabState,
} from './model.ts'

/**
 * Web 实验室状态容器。
 *
 * - 数据只落 localStorage（pdig.web.lab.v1），与加密 vault 完全隔离；
 * - `enabled` 是显式开关（「我」页开关或 `?lab=1`）；关闭时任何页面都不渲染实验室内容；
 * - 清空 = 删除本地键（示例数据可随时由种子重建）。
 */
const STORAGE_KEY = 'pdig.web.lab.v1'

interface LabContextValue {
  state: LabState
  setEnabled: (enabled: boolean) => void
  saveCost: (cost: LabCost) => void
  trashCost: (id: string) => void
  restoreCost: (id: string) => void
  addDate: (event: Omit<LabEvent, 'id'>) => void
  markDone: (eventId: string) => void
  registerCharge: (label: string, detail: string) => void
  registerKeep: (label: string, date: string, nodeId?: string) => void
  setSkin: (nodeId: string, skin: number) => void
  setLead: (lead: LabLead) => void
  setNotify: (notify: boolean) => void
  markNotified: (onDate: string) => void
  /** 首次启用时把种子订阅按序挂到已确认支付工具（只动 lab-cost-* 且未关联的）。 */
  linkSeedCosts: (nodes: Array<{ id: string; name: string }>) => void
  clearAll: () => void
}

const LabContext = createContext<LabContextValue | null>(null)

function load(): LabState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<LabState>
      if (parsed.version === 1 && Array.isArray(parsed.costs) && Array.isArray(parsed.dates)) {
        const settings = parsed.settings
        return {
          version: 1,
          enabled: parsed.enabled === true,
          costs: parsed.costs as LabCost[],
          dates: parsed.dates as LabEvent[],
          records: Array.isArray(parsed.records) ? (parsed.records as LabRecord[]) : [],
          skins: parsed.skins ?? {},
          done: Array.isArray(parsed.done) ? parsed.done : [],
          settings:
            settings !== undefined && settings !== null && typeof settings.lead === 'string'
              ? settings
              : { lead: '提前 1 天', notify: false },
        }
      }
    }
  } catch {
    // 损坏/旧版本：按首次启用重建示例数据（实验室数据不是事实记录，可以重建）。
  }
  return seedState(localToday())
}

function persist(state: LabState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 存储不可用（隐私模式等）：实验室退化为内存态，页面仍可用。
  }
}

export function LabProvider({ children }: { children: ReactNode }): ReactNode {
  const [state, setState] = useState<LabState>(() => load())

  // `?lab=1` 显式开启（与 Android 实验开关对齐的显式 opt-in）。
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('lab') === '1' && !state.enabled) {
      setState((current) => {
        const next = { ...current, enabled: true }
        persist(next)
        return next
      })
    }
    // 仅在首次挂载时读取查询参数。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const update = useCallback((patch: (current: LabState) => LabState): void => {
    setState((current) => {
      const next = patch(current)
      persist(next)
      return next
    })
  }, [])

  const value = useMemo<LabContextValue>(
    () => ({
      state,
      setEnabled: (enabled) => update((current) => ({ ...current, enabled })),
      saveCost: (cost) =>
        update((current) => ({
          ...current,
          costs: current.costs.some((item) => item.id === cost.id)
            ? current.costs.map((item) => (item.id === cost.id ? cost : item))
            : [cost, ...current.costs],
        })),
      trashCost: (id) =>
        update((current) => ({
          ...current,
          costs: current.costs.map((item) => (item.id === id ? { ...item, trash: true } : item)),
        })),
      restoreCost: (id) =>
        update((current) => ({
          ...current,
          costs: current.costs.map((item) => (item.id === id ? { ...item, trash: false } : item)),
        })),
      addDate: (event) =>
        update((current) => ({
          ...current,
          dates: [
            ...current.dates,
            { ...event, id: `lab-date-${Math.random().toString(36).slice(2)}` },
          ],
        })),
      markDone: (eventId) =>
        update((current) => ({ ...current, done: [...current.done, eventId] })),
      registerCharge: (label, detail) =>
        update((current) => ({
          ...current,
          records: [
            {
              id: `lab-rec-${Math.random().toString(36).slice(2)}`,
              kind: 'charge',
              label,
              detail,
              at: localToday(),
            },
            ...current.records,
          ],
        })),
      registerKeep: (label, date, nodeId) =>
        update((current) => ({
          ...current,
          records: [
            {
              id: `lab-rec-${Math.random().toString(36).slice(2)}`,
              kind: 'keep',
              label,
              detail: date,
              at: localToday(),
            },
            ...current.records,
          ],
          dates: [
            ...current.dates.filter((item) => !(item.title === '号码保号' && item.owner === label)),
            {
              id: `lab-date-${Math.random().toString(36).slice(2)}`,
              title: '号码保号',
              owner: label,
              date,
              ...(nodeId !== undefined ? { nodeId } : {}),
            },
          ],
        })),
      setSkin: (nodeId, skin) =>
        update((current) => ({ ...current, skins: { ...current.skins, [nodeId]: skin } })),
      setLead: (lead) =>
        update((current) => ({ ...current, settings: { ...current.settings, lead } })),
      setNotify: (notify) =>
        update((current) => ({ ...current, settings: { ...current.settings, notify } })),
      markNotified: (onDate) =>
        update((current) => ({
          ...current,
          settings: { ...current.settings, lastNotifiedOn: onDate },
        })),
      linkSeedCosts: (nodes) =>
        update((current) => {
          const byId = new Map(nodes.map((node) => [node.id, node.name]))
          let index = 0
          return {
            ...current,
            costs: current.costs.map((cost) => {
              if (!cost.id.startsWith('lab-cost-') || cost.nodeId !== undefined) return cost
              const node = nodes[index]
              index += 1
              if (node === undefined) return cost
              return { ...cost, nodeId: node.id, card: byId.get(node.id) ?? cost.card }
            }),
          }
        }),
      clearAll: () => {
        try {
          localStorage.removeItem(STORAGE_KEY)
        } catch {
          // 忽略：存储不可用时内存态会随刷新消失。
        }
        setState(seedState(localToday()))
      },
    }),
    [state, update],
  )

  // 提醒接线：应用打开期间检查（挂载时 + 每 30 分钟），每天至多一条匿名合并通知。
  // 放在 Provider 层而不是日程页 —— 用户停在任意页面都能收到；关闭页面即停止。
  useEffect(() => {
    if (!state.enabled || !state.settings.notify) return
    if (typeof window.Notification === 'undefined') return
    if (window.Notification.permission !== 'granted') return
    const check = (): void => {
      const today = localToday()
      if (state.settings.lastNotifiedOn === today) return
      const dueNow = dueWithin(agendaOf(state, today), state.settings.lead, today)
      if (dueNow.length === 0) return
      try {
        new window.Notification('个人维护提醒', {
          body: `你有 ${dueNow.length} 项日程即将到期，请解锁查看。`,
        })
        update((current) => ({
          ...current,
          settings: { ...current.settings, lastNotifiedOn: today },
        }))
      } catch {
        // 通知失败不打扰用户（浏览器策略可能拦截非前台通知）。
      }
    }
    check()
    const timer = window.setInterval(check, 30 * 60_000)
    return () => window.clearInterval(timer)
  }, [state, update])

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>
}

export function useLab(): LabContextValue {
  const value = useContext(LabContext)
  if (value === null) throw new Error('useLab 必须在 LabProvider 内使用')
  return value
}
