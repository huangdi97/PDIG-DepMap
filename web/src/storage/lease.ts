/**
 * Browser Session Lease —— 单写者保证（§19 / B2）。
 *
 * 多标签页同时打开同一 Personal Reality 时，不允许 last-writer-wins。
 * 实现：IndexedDB 事务内 read-modify-write（跨标签页原子）+ BroadcastChannel 通知。
 *
 * 围栏语义（fencing token）：
 * - `epoch` 在**所有权变更**时单调递增，同一写者心跳续期时保持不变。
 * - Worker 侧每次落盘都要带着 (ownerId, epoch) 在同一个事务里复核，
 *   因此“失去 lease 的旧写者”无法再写入旧快照 —— UI 状态不是唯一防线。
 */
import { type LeaseRecord, type WriterFence, readLease, updateLease } from './indexed-db.ts'

const LEASE_TTL_MS = 6000
const HEARTBEAT_MS = 2000
const CHANNEL_NAME = 'pdig-web-lease'

export type LeaseState = 'acquired' | 'denied' | 'lost'

export interface LeaseHandle {
  readonly ownerId: string
  readonly epoch: number
  /** 当前写者围栏；未持有 lease 时为 null。 */
  fence: () => WriterFence | null
  state: LeaseState
  claim: () => Promise<LeaseState>
  release: () => Promise<void>
  onChange: (listener: (state: LeaseState) => void) => () => void
}

function newOwnerId(): string {
  return crypto.randomUUID()
}

/** 所有权变更才递增 epoch；自己的续期保持 epoch 稳定（否则围栏会自我失效）。 */
function nextEpoch(current: LeaseRecord | null, ownerId: string): number {
  if (current === null) return 1
  if (current.ownerId === ownerId) return current.epoch
  return current.epoch + 1
}

export function createLease(): LeaseHandle {
  const ownerId = newOwnerId()
  const listeners = new Set<(state: LeaseState) => void>()
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL_NAME) : null
  let state: LeaseState = 'denied'
  let epoch = 0
  let timer: ReturnType<typeof setInterval> | null = null

  const stopHeartbeat = (): void => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  const setState = (next: LeaseState): void => {
    if (state === next) return
    state = next
    if (next !== 'acquired') stopHeartbeat()
    for (const listener of listeners) listener(next)
  }

  const renew = async (): Promise<LeaseState> => {
    const result = await updateLease<{ outcome: LeaseState; epoch: number }>((current, now) => {
      if (current !== null && current.ownerId !== ownerId && current.expiresAt > now) {
        return { next: current, result: { outcome: 'denied', epoch: current.epoch } }
      }
      const epochNext = nextEpoch(current, ownerId)
      return {
        next: {
          id: 'lease',
          ownerId,
          epoch: epochNext,
          expiresAt: now + LEASE_TTL_MS,
          updatedAt: new Date(now).toISOString(),
        },
        result: { outcome: 'acquired', epoch: epochNext },
      }
    })
    epoch = result.epoch
    return result.outcome
  }

  /**
   * 争夺 lease。
   *
   * 为什么不是一次尝试：页面 reload / 前进后退时，上一页面实例的 `pagehide` 释放
   * 是异步的，可能还没来得及落库。若直接判定 denied，用户会看到假的
   * “已在另一个标签页打开”。这里在 TTL 窗口内重试；真正活着的另一个标签页会持续
   * 心跳续期，因此在窗口结束后仍会被正确阻断。
   */
  const claim = async (): Promise<LeaseState> => {
    const deadline = Date.now() + LEASE_TTL_MS + 2000
    for (;;) {
      const next = await renew()
      if (next === 'acquired') {
        setState('acquired')
        channel?.postMessage({ type: 'claimed', ownerId })
        return 'acquired'
      }
      if (Date.now() > deadline) {
        setState('denied')
        return 'denied'
      }
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
  }

  const heartbeat = async (): Promise<void> => {
    const next = await renew()
    if (next === 'denied' && state === 'acquired') {
      setState('lost')
      return
    }
    setState(next)
  }

  const release = async (): Promise<void> => {
    stopHeartbeat()
    await updateLease<null>((current) => {
      if (current !== null && current.ownerId !== ownerId) return { next: current, result: null }
      return { next: null, result: null }
    })
    channel?.postMessage({ type: 'released', ownerId })
  }

  if (channel) {
    channel.onmessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; ownerId?: string } | null
      if (!data || data.ownerId === ownerId) return
      if (data.type === 'claimed' && state === 'acquired') {
        void heartbeat()
      }
    }
  }

  const startHeartbeat = (): void => {
    if (timer !== null) return
    timer = setInterval(() => {
      void heartbeat().catch(() => setState('lost'))
    }, HEARTBEAT_MS)
  }

  const handle: LeaseHandle = {
    ownerId,
    get epoch() {
      return epoch
    },
    fence: () => (state === 'acquired' ? { ownerId, epoch } : null),
    get state() {
      return state
    },
    claim: async () => {
      const result = await claim()
      if (result === 'acquired') startHeartbeat()
      return result
    },
    release,
    onChange: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }

  /**
   * 页面卸载：先显式释放；若释放失败（导航中断事务），把 expiresAt 置为 0，
   * 让下一个页面实例可以立即接管。绝不影响“另一个仍然活着的标签页” —
   * 活着的标签页会用心跳续期。
   */
  const expireOwnLease = async (): Promise<void> => {
    await updateLease<null>((current) => {
      if (current === null) return { next: null, result: null }
      if (current.ownerId !== ownerId) return { next: current, result: null }
      return {
        next: { ...current, expiresAt: 0, updatedAt: new Date().toISOString() },
        result: null,
      }
    })
  }

  window.addEventListener('pagehide', () => {
    stopHeartbeat()
    void release()
    void expireOwnLease()
  })

  return handle
}

/** 只读探测：是否有其他标签页持有 lease。 */
export async function leaseHolder(): Promise<LeaseRecord | null> {
  return readLease()
}

/**
 * 仅清除**已过期**的租约记录（阻断页的自助恢复，例如页面被挂起后残留的失效锁）。
 * 在同一 IndexedDB 事务内复核 expiresAt：活写者的锁绝不被绕过，返回 false。
 */
export async function clearExpiredLease(): Promise<boolean> {
  return updateLease<boolean>((current, now) => {
    if (current !== null && current.expiresAt > now) {
      return { next: current, result: false }
    }
    return { next: null, result: true }
  })
}
