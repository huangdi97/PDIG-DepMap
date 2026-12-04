/**
 * lease 单元测试夹具：直接复用生产逻辑的事务语义（不启动 window / BroadcastChannel）。
 *
 * 与 src/storage/lease.ts 保持同一围栏语义：所有权变更时 epoch +1，自己的续期保持 epoch。
 */
import { updateLease, readLease, type LeaseRecord } from '../../src/storage/indexed-db.ts'

const TTL = 6000

export type LeaseOutcome = 'acquired' | 'denied' | 'lost'

export interface HarnessClaim {
  outcome: LeaseOutcome
  epoch: number
}

async function renewFor(ownerId: string): Promise<HarnessClaim> {
  return updateLease<HarnessClaim>((current, now) => {
    if (current !== null && current.ownerId !== ownerId && current.expiresAt > now) {
      return { next: current, result: { outcome: 'denied', epoch: current.epoch } }
    }
    const epoch =
      current === null || current.ownerId !== ownerId ? (current?.epoch ?? 0) + 1 : current.epoch
    return {
      next: {
        id: 'lease',
        ownerId,
        epoch,
        expiresAt: now + TTL,
        updatedAt: new Date(now).toISOString(),
      },
      result: { outcome: 'acquired', epoch },
    }
  })
}

export async function claimFor(ownerId: string): Promise<LeaseOutcome> {
  return (await renewFor(ownerId)).outcome
}

export async function claimWithEpoch(ownerId: string): Promise<HarnessClaim> {
  return renewFor(ownerId)
}

export async function heartbeatFor(ownerId: string): Promise<LeaseOutcome> {
  return (await renewFor(ownerId)).outcome
}

export async function releaseFor(ownerId: string): Promise<void> {
  await updateLease<null>((current) => {
    if (current !== null && current.ownerId !== ownerId) return { next: current, result: null }
    return { next: null, result: null }
  })
}

export async function readLeaseRecord(): Promise<LeaseRecord | null> {
  return readLease()
}

/** 测试隔离：无条件清空 lease 记录。 */
export async function releaseAny(): Promise<void> {
  await updateLease<null>(() => ({ next: null, result: null }))
}
