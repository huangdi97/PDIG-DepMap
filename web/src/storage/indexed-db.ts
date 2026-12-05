/**
 * IndexedDB 持久化层（只存**加密**快照与非敏感元数据）。
 *
 * 绝不存放：明文 nodes/dependencies、邮箱、手机号、服务名、搜索历史、口令、派生密钥。
 *
 * 写者围栏（§19 / B2）：vault 写入与 lease 权威检查必须在**同一个 IndexedDB 事务**内完成，
 * 否则“检查通过 → 另一个标签页接管 → 旧写者落盘”会静默覆盖新快照。
 */
export const DB_NAME = 'pdig-web'
export const DB_VERSION = 1
export const STORE_VAULT = 'vault'
export const STORE_LEASE = 'lease'

export interface VaultRecord {
  id: 'active'
  /** 完整 DEPMAP_CONTAINER_V1 容器 JSON（已加密）。 */
  containerJson: string
  updatedAt: string
  graphRevision: number
  schemaVersion: number
  demo: boolean
}

export interface LeaseRecord {
  id: 'lease'
  ownerId: string
  /** 单调递增 fencing token：所有权变更时 +1，同一写者续期时保持不变。 */
  epoch: number
  expiresAt: number
  updatedAt: string
}

export interface WriterFence {
  ownerId: string
  epoch: number
}

export type VaultWriteOutcome = 'written' | 'lease_denied' | 'conflict'

export interface VaultWriteOptions {
  /** 创建 vault：库里已有 active 记录时视为冲突（两标签页同时创建的竞争）。 */
  expectAbsent?: boolean
  /** 在同一事务内把 lease 续期到 now + 该值；0 表示不续期。 */
  extendLeaseMs?: number
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_VAULT))
        db.createObjectStore(STORE_VAULT, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORE_LEASE))
        db.createObjectStore(STORE_LEASE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('indexedDB open failed'))
  })
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('indexedDB request failed'))
  })
}

export async function readVault(): Promise<VaultRecord | null> {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE_VAULT, 'readonly')
    const record = await requestToPromise(tx.objectStore(STORE_VAULT).get('active'))
    return (record as VaultRecord | undefined) ?? null
  } finally {
    db.close()
  }
}

/**
 * 无围栏写入（仅用于没有写者语义的路径：demo / 兼容旧调用）。
 * 生产 vault 的每一次快照写入必须走 `writeVaultFenced`。
 */
export async function writeVault(record: VaultRecord): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE_VAULT, 'readwrite')
    await requestToPromise(tx.objectStore(STORE_VAULT).put(record))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('vault write failed'))
      tx.onabort = () => reject(tx.error ?? new Error('vault write aborted'))
    })
  } finally {
    db.close()
  }
}

/**
 * 受围栏保护的原子写入。
 *
 * 单个 readwrite 事务同时覆盖 vault 与 lease 两个 store：
 *   1. lease 缺失 / owner 不匹配 / epoch 不匹配 / 已过期 → lease_denied（不写）
 *   2. expectAbsent 且已存在 active → conflict（不写，两标签页创建竞争）
 *   3. 已存记录的 graphRevision 大于本次写入 → conflict（旧快照不得覆盖新快照）
 *   4. 通过 → put，并在同一事务内续期 lease
 */
export async function writeVaultFenced(
  record: VaultRecord,
  fence: WriterFence,
  options: VaultWriteOptions = {},
): Promise<VaultWriteOutcome> {
  const db = await openDb()
  try {
    const tx = db.transaction([STORE_VAULT, STORE_LEASE], 'readwrite')
    const vaultStore = tx.objectStore(STORE_VAULT)
    const leaseStore = tx.objectStore(STORE_LEASE)
    const now = Date.now()
    const lease = (await requestToPromise(leaseStore.get('lease'))) as LeaseRecord | undefined
    const existing = (await requestToPromise(vaultStore.get('active'))) as VaultRecord | undefined

    let outcome: VaultWriteOutcome
    if (lease === undefined) {
      outcome = 'lease_denied'
    } else if (lease.ownerId !== fence.ownerId || lease.epoch !== fence.epoch) {
      outcome = 'lease_denied'
    } else if (lease.expiresAt <= now) {
      outcome = 'lease_denied'
    } else if (options.expectAbsent === true && existing !== undefined) {
      outcome = 'conflict'
    } else if (existing !== undefined && existing.graphRevision > record.graphRevision) {
      outcome = 'conflict'
    } else {
      outcome = 'written'
      await requestToPromise(vaultStore.put(record))
      const extend = options.extendLeaseMs ?? 0
      if (extend > 0) {
        const renewed: LeaseRecord = {
          ...lease,
          expiresAt: now + extend,
          updatedAt: new Date(now).toISOString(),
        }
        await requestToPromise(leaseStore.put(renewed))
      }
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('vault write failed'))
      tx.onabort = () => reject(tx.error ?? new Error('vault write aborted'))
    })
    return outcome
  } finally {
    db.close()
  }
}

export async function deleteVault(): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE_VAULT, 'readwrite')
    await requestToPromise(tx.objectStore(STORE_VAULT).delete('active'))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('vault delete failed'))
    })
  } finally {
    db.close()
  }
}

/** 事务内读-改-写：多标签页 lease 的原子性依赖这一点。 */
export async function updateLease<T>(
  decide: (current: LeaseRecord | null, now: number) => { next: LeaseRecord | null; result: T },
): Promise<T> {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE_LEASE, 'readwrite')
    const store = tx.objectStore(STORE_LEASE)
    const current = (await requestToPromise(store.get('lease'))) as LeaseRecord | undefined
    const decision = decide(current ?? null, Date.now())
    if (decision.next === null) {
      await requestToPromise(store.delete('lease'))
    } else {
      await requestToPromise(store.put(decision.next))
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('lease write failed'))
    })
    return decision.result
  } finally {
    db.close()
  }
}

export async function readLease(): Promise<LeaseRecord | null> {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE_LEASE, 'readonly')
    const record = await requestToPromise(tx.objectStore(STORE_LEASE).get('lease'))
    return (record as LeaseRecord | undefined) ?? null
  } finally {
    db.close()
  }
}
