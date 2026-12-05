/// <reference lib="webworker" />
/**
 * Domain Worker —— UI 与 Truth 之间的唯一边界。
 *
 * UI 只发送 typed command / query；Worker 内持有：
 * SQLite WASM（内存库）→ Core Repository/Service → projection DTO。
 *
 * 该 Worker 在 lock 时由主线程 terminate（§16），重启后为干净的 locked worker。
 *
 * 并发契约（B1）：
 * - command 串行执行（含 await 持久化）。较旧快照不可能覆盖较新快照。
 * - query 等当前链尾后并发执行，不读取尚未落盘的中间状态。
 * - create/unlock/lock/reset/restore 是生命周期边界：执行时 bump epoch，
 *   使携带旧 epoch 的请求得到 STALE_SESSION，而不是把旧会话结果混进新会话。
 */
import { RpcQueue, StaleSessionError } from './rpc-queue.ts'
import { VaultRuntime } from './vault-runtime.ts'
import { AuthorityError } from './core-authority.ts'
import { DepmapWebError } from '../../crypto/depmap-web.ts'
import type { RequestBody, ResponseBody, RpcError, WebErrorCode } from '../protocol.ts'

const runtime = new VaultRuntime({ now: () => new Date().toISOString() })
const queue = new RpcQueue()
const scope = self as unknown as DedicatedWorkerGlobalScope

const LIFECYCLE_COMMANDS = new Set([
  'create_vault',
  'unlock',
  'lock',
  'reset_local_data',
  'restore_backup',
  'seed_demo',
])

function toRpcError(error: unknown): RpcError {
  if (error instanceof StaleSessionError) {
    return { code: 'STATE_LOCKED', message: error.message, recoverable: true }
  }
  if (error instanceof AuthorityError) {
    const code: WebErrorCode = error.code === 'IMPORT_FAILED' ? 'IMPORT_FAILED' : error.code
    return { code, message: error.message, recoverable: true }
  }
  if (error instanceof DepmapWebError) {
    const code: WebErrorCode =
      error.code === 'auth_failed'
        ? 'AUTH_FAILED'
        : error.code === 'unsupported'
          ? 'UNSUPPORTED_FORMAT'
          : error.code === 'bounds'
            ? 'KDF_BOUNDS'
            : 'CORRUPT_VAULT'
    return { code, message: error.message, recoverable: true }
  }
  const message = error instanceof Error ? error.message : String(error)
  return { code: 'UNKNOWN', message, recoverable: false }
}

async function handle(request: RequestBody): Promise<unknown> {
  if (request.kind === 'command') {
    return runtime.command(request.command)
  }
  return runtime.query(request.query)
}

scope.addEventListener('message', (event: MessageEvent<RequestBody>) => {
  const request = event.data
  const enqueuedEpoch = queue.epoch
  const isLifecycle = request.kind === 'command' && LIFECYCLE_COMMANDS.has(request.command.type)

  const execute = async (): Promise<unknown> => {
    if (queue.epoch !== enqueuedEpoch) {
      throw new StaleSessionError(enqueuedEpoch, queue.epoch)
    }
    if (isLifecycle) queue.bumpEpoch()
    return handle(request)
  }

  const task = request.kind === 'command' ? queue.runExclusive(execute) : queue.runRead(execute)

  void task.then(
    (data) => {
      const response: ResponseBody = { id: request.id, ok: true, data, epoch: queue.epoch }
      scope.postMessage(response)
    },
    (error: unknown) => {
      const response: ResponseBody = {
        id: request.id,
        ok: false,
        error: toRpcError(error),
        epoch: queue.epoch,
      }
      scope.postMessage(response)
    },
  )
})

const ready = (async () => {
  const status = await runtime.boot()
  const message: ResponseBody = {
    id: -1,
    ok: true,
    data: { ready: true, status },
    epoch: queue.epoch,
  }
  scope.postMessage(message)
})().catch((error: unknown) => {
  const response: ResponseBody = { id: -1, ok: false, error: toRpcError(error), epoch: queue.epoch }
  scope.postMessage(response)
})

void ready
