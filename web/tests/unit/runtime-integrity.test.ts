/**
 * B1 / B2 —— Worker 侧串行化与写者围栏的负向测试。
 *
 * 这些测试不需要浏览器：RpcQueue 与 IndexedDB 围栏都是纯逻辑 + fake-indexeddb。
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { RpcQueue, StaleSessionError } from '../../src/runtime/worker/rpc-queue.ts'
import { releaseAny } from './lease-harness.ts'
import {
  deleteVault,
  readLease,
  readVault,
  updateLease,
  writeVaultFenced,
  type VaultRecord,
} from '../../src/storage/indexed-db.ts'

const TTL = 6000

function record(revision: number): VaultRecord {
  return {
    id: 'active',
    containerJson: `{"ciphertext":"c${revision}"}`,
    updatedAt: new Date(revision).toISOString(),
    graphRevision: revision,
    schemaVersion: 4,
    demo: false,
  }
}

async function seedLease(
  ownerId: string,
  epoch: number,
  expiresAt = Date.now() + TTL,
): Promise<void> {
  await updateLease<null>(() => ({
    next: { id: 'lease', ownerId, epoch, expiresAt, updatedAt: new Date().toISOString() },
    result: null,
  }))
}

beforeEach(async () => {
  await releaseAny()
  await deleteVault()
})

describe('RpcQueue serialization (B1)', () => {
  it('never interleaves two mutations', async () => {
    const queue = new RpcQueue()
    const trace: string[] = []
    const slow = async (tag: string): Promise<void> => {
      trace.push(`${tag}:start`)
      await new Promise((resolve) => setTimeout(resolve, 15))
      trace.push(`${tag}:end`)
    }
    await Promise.all([queue.runExclusive(() => slow('a')), queue.runExclusive(() => slow('b'))])
    expect(trace).toEqual(['a:start', 'a:end', 'b:start', 'b:end'])
  })

  it('keeps running after a failed command (a failure never poisons the chain)', async () => {
    const queue = new RpcQueue()
    const first = queue.runExclusive(async () => {
      throw new Error('persist failed')
    })
    await expect(first).rejects.toThrow('persist failed')
    await expect(queue.runExclusive(async () => 'after')).resolves.toBe('after')
  })

  it('lets reads wait for the in-flight mutation (no uncommitted read)', async () => {
    const queue = new RpcQueue()
    const order: string[] = []
    const mutation = queue.runExclusive(async () => {
      order.push('mutation:start')
      await new Promise((resolve) => setTimeout(resolve, 20))
      order.push('mutation:end')
    })
    const read = queue.runRead(async () => {
      order.push('read')
      return 'snapshot'
    })
    await Promise.all([mutation, read])
    expect(order).toEqual(['mutation:start', 'mutation:end', 'read'])
  })

  it('never lets a mutation start while a read is still in flight', async () => {
    const queue = new RpcQueue()
    let readDone = false
    const read = queue.runRead(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25))
      readDone = true
    })
    const mutation = queue.runExclusive(async () => {
      expect(readDone).toBe(true)
      return 'ok'
    })
    await Promise.all([read, mutation])
    await expect(mutation).resolves.toBe('ok')
  })

  it('rejects requests that straddle a lifecycle epoch bump', async () => {
    const queue = new RpcQueue()
    const captured = queue.epoch
    queue.bumpEpoch()
    const run = async (): Promise<string> => {
      if (queue.epoch !== captured) throw new StaleSessionError(captured, queue.epoch)
      return 'stale'
    }
    await expect(queue.runExclusive(run)).rejects.toBeInstanceOf(StaleSessionError)
  })
})

describe('fenced vault write (B2)', () => {
  it('rejects a writer whose lease epoch was superseded', async () => {
    await seedLease('tab-a', 1)
    await expect(writeVaultFenced(record(1), { ownerId: 'tab-a', epoch: 2 })).resolves.toBe(
      'lease_denied',
    )
    await expect(writeVaultFenced(record(1), { ownerId: 'tab-b', epoch: 1 })).resolves.toBe(
      'lease_denied',
    )
  })

  it('rejects a writer with no lease at all', async () => {
    await releaseAny()
    await expect(writeVaultFenced(record(1), { ownerId: 'tab-a', epoch: 1 })).resolves.toBe(
      'lease_denied',
    )
    expect(await readVault()).toBeNull()
  })

  it('rejects an expired lease (tab resumed after the takeover window)', async () => {
    await seedLease('tab-a', 1, Date.now() - 1)
    await expect(writeVaultFenced(record(1), { ownerId: 'tab-a', epoch: 1 })).resolves.toBe(
      'lease_denied',
    )
  })

  it('writes when the fence matches and refuses an older snapshot overwrite', async () => {
    await seedLease('tab-a', 1)
    await expect(writeVaultFenced(record(5), { ownerId: 'tab-a', epoch: 1 })).resolves.toBe(
      'written',
    )
    expect((await readVault())?.graphRevision).toBe(5)
    await expect(writeVaultFenced(record(3), { ownerId: 'tab-a', epoch: 1 })).resolves.toBe(
      'conflict',
    )
    expect((await readVault())?.graphRevision).toBe(5)
  })

  it('refuses vault creation when one already exists (two-tab create race)', async () => {
    await seedLease('tab-a', 1)
    await expect(writeVaultFenced(record(1), { ownerId: 'tab-a', epoch: 1 })).resolves.toBe(
      'written',
    )
    // 第二个标签页也认为“还没有 vault”，它的 create 必须被拒绝而不是覆盖
    await expect(
      writeVaultFenced(record(1), { ownerId: 'tab-a', epoch: 1 }, { expectAbsent: true }),
    ).resolves.toBe('conflict')
  })

  it('extends the lease inside the same transaction as the write', async () => {
    await seedLease('tab-a', 1, Date.now() + 100)
    const before = (await readLease())?.expiresAt ?? 0
    await writeVaultFenced(record(1), { ownerId: 'tab-a', epoch: 1 }, { extendLeaseMs: 5000 })
    const after = (await readLease())?.expiresAt ?? 0
    expect(after).toBeGreaterThan(before)
    expect((await readLease())?.epoch).toBe(1)
  })
})
