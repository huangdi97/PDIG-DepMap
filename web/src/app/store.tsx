/**
 * Runtime Provider —— UI 与 DomainClient / Session Lease / 本地偏好之间的粘合层。
 *
 * 这里只做产品状态编排（loading / locked / lease / toast / 偏好），不做 Truth 计算。
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { DomainClient, userMessageFor, type DomainError } from '../runtime/client.ts'
import { createLease, type LeaseHandle, type LeaseState } from '../storage/lease.ts'
import type {
  CommandResultMap,
  CommandType,
  QueryResultMap,
  QueryType,
  VaultStatus,
  WebCommand,
  WebQuery,
} from '../runtime/protocol.ts'

const PREFS_KEY = 'pdig.web.prefs.v1'

export interface Prefs {
  privacyMask: boolean
  autoLockMinutes: number
}

const DEFAULT_PREFS: Prefs = { privacyMask: false, autoLockMinutes: 15 }

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw) as Partial<Prefs>
    return {
      privacyMask: parsed.privacyMask === true,
      autoLockMinutes:
        typeof parsed.autoLockMinutes === 'number'
          ? parsed.autoLockMinutes
          : DEFAULT_PREFS.autoLockMinutes,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export interface Toast {
  id: number
  tone: 'info' | 'error' | 'success'
  message: string
}

interface RuntimeContextValue {
  client: DomainClient
  status: VaultStatus | null
  booting: boolean
  leaseState: LeaseState
  revision: number
  prefs: Prefs
  toasts: Toast[]
  dataError: string | null
  refresh: () => Promise<void>
  runCommand: <K extends CommandType>(
    command: Extract<WebCommand, { type: K }>,
  ) => Promise<CommandResultMap[K] | null>
  runQuery: <K extends QueryType>(
    query: Extract<WebQuery, { type: K }>,
  ) => Promise<QueryResultMap[K] | null>
  setPrefs: (patch: Partial<Prefs>) => void
  lock: () => Promise<void>
  notify: (message: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
}

const RuntimeContext = createContext<RuntimeContextValue | null>(null)

export function useRuntime(): RuntimeContextValue {
  const value = useContext(RuntimeContext)
  if (!value) throw new Error('useRuntime must be used inside RuntimeProvider')
  return value
}

function makeClient(): DomainClient {
  return new DomainClient()
}

export function RuntimeProvider({ children }: { children: ReactNode }): ReactNode {
  const clientRef = useRef<DomainClient>(makeClient())
  const leaseRef = useRef<LeaseHandle | null>(null)
  const [status, setStatus] = useState<VaultStatus | null>(null)
  const [booting, setBooting] = useState(true)
  const [leaseState, setLeaseState] = useState<LeaseState>('denied')
  const [revision, setRevision] = useState(0)
  const [prefs, setPrefsState] = useState<Prefs>(() => readPrefs())
  const [toasts, setToasts] = useState<Toast[]>([])
  const [dataError, setDataError] = useState<string | null>(null)
  const toastId = useRef(1)

  const notify = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = toastId.current++
    setToasts((current) => [...current, { id, tone, message }].slice(-3))
    setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, 6000)
  }, [])

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const refresh = useCallback(async () => {
    const client = clientRef.current
    try {
      const next = await client.query({ type: 'get_status' })
      setStatus(next)
      setRevision((value) => value + 1)
      setDataError(null)
    } catch (error) {
      const domainError = error as DomainError
      setDataError(userMessageFor(domainError))
    }
  }, [])

  /**
   * 把当前标签页的写者围栏下发到 Worker。
   *
   * 只在真正持有 lease 时下发；失去 lease 时 Worker 侧凭旧 epoch 也无法落盘，
   * 因此这里失败不影响安全性，只影响后续可写性。
   */
  const pushFence = useCallback(async (client: DomainClient, handle: LeaseHandle) => {
    const fence = handle.fence()
    if (!fence) return
    try {
      await client.command({ type: 'set_lease_fence', fence })
    } catch {
      // 围栏下发失败不阻断启动：下一次真实写入会以 LEASE_LOST 明确失败。
    }
  }, [])

  const boot = useCallback(async () => {
    const lease = createLease()
    leaseRef.current = lease
    lease.onChange((next) => {
      setLeaseState(next)
      // 重新取得 lease（例如上一次被接管后上一标签页关闭）时，必须下发新的 epoch。
      if (next === 'acquired') void pushFence(clientRef.current, lease)
    })
    const claimed = await lease.claim()
    setLeaseState(claimed)
    const started = await Promise.race([
      clientRef.current.start(),
      new Promise<{
        status: null
        error: { code: 'UNKNOWN'; message: string; recoverable: boolean }
      }>((resolve) =>
        setTimeout(
          () =>
            resolve({
              status: null,
              error: {
                code: 'UNKNOWN',
                message: '本地引擎启动超时（Worker 未就绪）',
                recoverable: true,
              },
            }),
          20_000,
        ),
      ),
    ])
    if (started.error) {
      setDataError(userMessageFor(started.error))
      setStatus(null)
      setBooting(false)
      return
    }
    // Worker 只有在拿到围栏后才会接受任何真实落盘（create / mutation / restore）。
    await pushFence(clientRef.current, lease)
    let current = started.status
    setStatus(current)
    const demoRequested = new URLSearchParams(window.location.search).get('demo') === '1'
    if (
      demoRequested &&
      current &&
      (current.lifecycle === 'no_vault' || current.lifecycle === 'locked')
    ) {
      try {
        await clientRef.current.command({ type: 'seed_demo' })
        current = await clientRef.current.query({ type: 'get_status' })
        setStatus(current)
      } catch (error) {
        notify(userMessageFor(error as DomainError), 'error')
      }
    }
    // 机器提议（§10/§11）：打开即侦测备用组合候选，只产生 pending 提案、绝不确认。
    // 失败不阻断进入（辅助提议）；此后每次边/组变更命令都会再次触发侦测。
    if (current && current.lifecycle === 'unlocked') {
      try {
        await clientRef.current.command({ type: 'detect_group_proposals' })
      } catch {
        // 侦测失败不阻断启动；下一次边变更命令会再次触发。
      }
    }
    setRevision((value) => value + 1)
    setBooting(false)
  }, [notify, pushFence])

  useEffect(() => {
    void boot()
  }, [boot])

  const runCommand = useCallback(
    async <K extends CommandType>(
      command: Extract<WebCommand, { type: K }>,
    ): Promise<CommandResultMap[K] | null> => {
      try {
        const result = await clientRef.current.command(command)
        await refresh()
        return result as CommandResultMap[K]
      } catch (error) {
        notify(userMessageFor(error as DomainError), 'error')
        return null
      }
    },
    [notify, refresh],
  )

  const runQuery = useCallback(
    async <K extends QueryType>(
      query: Extract<WebQuery, { type: K }>,
    ): Promise<QueryResultMap[K] | null> => {
      try {
        const result = await clientRef.current.query(query)
        return result
      } catch (error) {
        setDataError(userMessageFor(error as DomainError))
        return null
      }
    },
    [],
  )

  const setPrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefsState((current) => {
      const next = { ...current, ...patch }
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      } catch {
        // 偏好写失败不影响产品语义（隐私遮蔽仍然只影响当前会话）。
      }
      return next
    })
  }, [])

  const lock = useCallback(async () => {
    const client = clientRef.current
    client.terminate()
    const next = makeClient()
    clientRef.current = next
    const started = await next.start()
    // 新 Worker 是干净的 locked 会话；解锁后由 UI 重新下发围栏（claim 时已持 lease）。
    const lease = leaseRef.current
    if (lease) await pushFence(next, lease)
    setStatus(started.status)
    setRevision((value) => value + 1)
  }, [pushFence])

  // Auto lock：仅在 unlocked 且真实 vault（非 demo）时启动。
  //
  // 绝对截止时间（而不是“每次事件重置 setTimeout”）：
  // 浏览器后台会节流 timer，若只看 timer，后台标签页的实际锁定时间会被无限延长。
  // 因此每次活动都记录 wall-clock 时间戳，并同时用 timer + visibilitychange 两条路径检查。
  const lastActivityRef = useRef<number>(Date.now())
  /**
   * 本 effect 在每次 status / 偏好变化时重建检查链。代际号保证：只有最新一代的
   * check() 能真正锁定 —— 旧实例的残余回调（例如尚未清理的 visibilitychange）
   * 若仍然生效，会拿旧 prefs 的 deadline 提前锁定，或在已锁定后重复触发 lock()。
   */
  const autoLockGenerationRef = useRef(0)
  useEffect(() => {
    if (!status || status.lifecycle !== 'unlocked' || status.demoMode) return
    const minutes = prefs.autoLockMinutes
    if (minutes <= 0) return
    const generation = ++autoLockGenerationRef.current
    const deadlineMs = minutes * 60_000
    lastActivityRef.current = Date.now()
    let timer: ReturnType<typeof setTimeout> | null = null
    const schedule = (): void => {
      if (timer !== null) clearTimeout(timer)
      const remaining = deadlineMs - (Date.now() - lastActivityRef.current)
      timer = setTimeout(() => void check(), Math.max(0, remaining))
    }
    const check = (): void => {
      if (autoLockGenerationRef.current !== generation) return
      if (Date.now() - lastActivityRef.current >= deadlineMs) {
        void lock()
        return
      }
      schedule()
    }
    const touch = (): void => {
      lastActivityRef.current = Date.now()
      schedule()
    }
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') check()
    }
    const events = ['pointerdown', 'keydown', 'focus'] as const
    for (const event of events) window.addEventListener(event, touch)
    document.addEventListener('visibilitychange', onVisible)
    schedule()
    return () => {
      if (timer !== null) clearTimeout(timer)
      for (const event of events) window.removeEventListener(event, touch)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [status, prefs.autoLockMinutes, lock])

  // 页面卸载 / BFCache：终止 Worker 并丢弃内存明文；从 BFCache 恢复时重新走一次 locked 启动。
  useEffect(() => {
    const onPageHide = (): void => {
      clientRef.current.terminate()
    }
    const onPageShow = (event: PageTransitionEvent): void => {
      if (event.persisted) void lock()
    }
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [lock])

  // Tab 隐藏时清空敏感 DOM（Web 无法提供 FLAG_SECURE 等价能力）。
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const onChange = (): void => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  let effectiveStatus = status
  if (status && leaseState !== 'acquired' && status.lifecycle !== 'no_vault') {
    effectiveStatus = { ...status, lifecycle: 'lease_denied' }
  }

  const value = useMemo<RuntimeContextValue>(
    () => ({
      client: clientRef.current,
      status: effectiveStatus,
      booting,
      leaseState,
      revision,
      prefs,
      toasts,
      dataError,
      refresh,
      runCommand,
      runQuery,
      setPrefs,
      lock,
      notify,
      dismissToast,
    }),
    [
      effectiveStatus,
      booting,
      leaseState,
      revision,
      prefs,
      toasts,
      dataError,
      refresh,
      runCommand,
      runQuery,
      setPrefs,
      lock,
      notify,
      dismissToast,
    ],
  )

  return (
    <RuntimeContext.Provider value={value}>
      {hidden ? <div className="privacy-veil" role="presentation" /> : null}
      {children}
    </RuntimeContext.Provider>
  )
}

export function usePrivacyMask(): boolean {
  return useRuntime().prefs.privacyMask
}
