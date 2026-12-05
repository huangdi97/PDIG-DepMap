/**
 * Worker 内 RPC 队列（B1：mutation serialization）。
 *
 * 为什么必须有：
 * 旧实现的 message 处理是每个请求起一个 async IIFE，因此两条 command 会交错执行：
 *   A: Core 事务 → await persist（加密/IDB）…… B 插入执行 → B 落盘 → A 落盘
 * 结果是较旧快照覆盖较新快照，并且 ack 与“已持久化 revision”不对应。
 *
 * 这里的约束：
 * - 所有 command（含生命周期操作）进入同一条串行链，前一条**完成持久化**后下一条才开始。
 * - query 不扩展串行链，但要等当前链尾；并且 mutation 会等所有在途 query 结束，
 *   因此 query 不会读到“内存已改、磁盘未写”的中间状态。
 * - 生命周期操作（create/unlock/lock/reset/restore）bump epoch，
 *   使携带旧 epoch 的请求得到 STALE_SESSION，而不是把旧会话结果混进新会话。
 */
export class RpcQueue {
  private tail: Promise<unknown> = Promise.resolve()
  private currentEpoch = 0
  private activeReads = 0
  private readWaiters: Array<() => void> = []

  get epoch(): number {
    return this.currentEpoch
  }

  /** 生命周期边界：递增 epoch，使所有在途请求失效。 */
  bumpEpoch(): number {
    this.currentEpoch += 1
    return this.currentEpoch
  }

  /** 独占执行（串行链 + 等待在途只读）。 */
  runExclusive<T>(run: () => Promise<T>): Promise<T> {
    const gate = Promise.all([this.tail, this.drainReads()])
    const next = gate.then(run, run)
    // 链本身永远不进入 rejected 状态，避免一次失败拖死后续命令。
    this.tail = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }

  /** 只读执行：等链尾，但不占用串行链（多个 query 可并行）。 */
  runRead<T>(run: () => Promise<T>): Promise<T> {
    const gate = this.tail
    this.activeReads += 1
    const settle = (): void => {
      this.activeReads -= 1
      if (this.activeReads === 0) {
        const waiters = this.readWaiters
        this.readWaiters = []
        for (const resolve of waiters) resolve()
      }
    }
    return gate.then(run, run).finally(settle)
  }

  /** 等待链尾完成（用于确认没有在途写）。 */
  async drain(): Promise<void> {
    await this.tail.catch(() => undefined)
  }

  private drainReads(): Promise<void> {
    if (this.activeReads === 0) return Promise.resolve()
    return new Promise<void>((resolve) => this.readWaiters.push(resolve))
  }
}

export class StaleSessionError extends Error {
  constructor(
    readonly expectedEpoch: number,
    readonly currentEpoch: number,
  ) {
    super('请求属于已失效的会话（会话已锁定或已重新解锁）')
    this.name = 'StaleSessionError'
  }
}
