package com.pdig.app.data

import com.pdig.core.sync.ConflictReason
import com.pdig.core.sync.LastUploadRecord
import com.pdig.core.sync.LastDownloadRecord
import com.pdig.core.sync.LocalSyncState
import com.pdig.core.sync.RemoteProbe
import com.pdig.core.sync.RestoreDecision
import com.pdig.core.sync.RollbackEvidence
import com.pdig.core.sync.UploadDecision
import com.pdig.core.sync.WebDavSyncDecisions
import java.time.Instant

/**
 * 云端对象的读写口子。`WebDavBackupClient` 是生产实现，测试里用假实现。
 */
interface WebDavObjectStore {
    fun probe(): RemoteProbe

    fun upload(payload: ByteArray, decision: UploadDecision): UploadOutcome

    fun download(): DownloadedCiphertext
}

/** 导出当前库为 `.depmap` 密文（字节必须与手工导出的文件逐字节相同）。 */
fun interface CiphertextExporter {
    suspend fun export(password: String): ByteArray
}

/** 用一份 `.depmap` 密文替换本地库，返回恢复的行数。 */
fun interface CiphertextRestorer {
    suspend fun restore(ciphertext: ByteArray, password: String): Int
}

/** 本地同步状态（契约 §6）。实现方负责持久化，但不得存口令。 */
interface SyncStateStore {
    fun load(): LocalSyncState

    fun recordUpload(record: LastUploadRecord)

    fun recordDownload(record: LastDownloadRecord)
}

sealed interface PushResult {
    data class Uploaded(val created: Boolean, val etag: String) : PushResult

    /** 冲突：**没有上传**，需要人二选一（契约 §7.2）。 */
    data class ConflictBlocked(val reason: ConflictReason?, val remoteEtag: String?) : PushResult

    data class Failed(val status: Int, val reason: String) : PushResult
}

sealed interface PullResult {
    data class Restored(val rows: Int) : PullResult

    /** 疑似回滚：默认拒绝，只有人明确接受才会恢复（契约 §7.3）。 */
    data class RefusedRollback(val evidence: RollbackEvidence) : PullResult

    /** 云端就是本机上次推的那份，没有新内容。 */
    data object NoNewContent : PullResult

    data class Failed(val status: Int, val reason: String) : PullResult
}

/**
 * 把「导出密文 → 决策 → 传输 → 记录状态」串起来，`pull` 则是
 * 「取回 → 决策 → 恢复 → 记录」。
 *
 * 这一层不含 Android API：所有 IO 都由注入的端口完成，因此可以直接用假实现单测
 * 「冲突不上传」「回滚默认拒绝」这类**必须成立**的行为。
 */
class WebDavSyncCoordinator(
    private val store: WebDavObjectStore,
    private val exporter: CiphertextExporter,
    private val restorer: CiphertextRestorer,
    private val state: SyncStateStore,
    private val clock: () -> Instant = Instant::now,
) {
    /**
     * 推送一次。
     *
     * [overwriteRemote] 只有在**用户明确选择"用本机替换云端"**时才为 true：
     * 那时仍然用刚探测到的远端 ETag 做条件（`If-Match`），期间若又被别人改过就再次失败，
     * 而不是无条件覆盖。弱校验（`W/`）永远不给覆盖 —— 它不能做强比较，也就没有安全的条件。
     */
    suspend fun push(
        password: String,
        overwriteRemote: Boolean = false,
    ): PushResult {
        val ciphertext = exporter.export(password)
        val digest = WebDavBackupClient.sha256Hex(ciphertext)

        val probe =
            try {
                store.probe()
            } catch (e: WebDavException) {
                return PushResult.Failed(e.status, e.message.orEmpty())
            }

        var decision = WebDavSyncDecisions.decideUpload(state.load(), probe)
        if (decision is UploadDecision.Conflict) {
            val remotelyKnown = decision.remoteEtag?.takeIf { !it.startsWith("W/") }
            val mayOverwrite =
                overwriteRemote &&
                    decision.reason != ConflictReason.REMOTE_ETAG_NOT_STRONG &&
                    remotelyKnown != null
            if (!mayOverwrite) {
                return PushResult.ConflictBlocked(decision.reason, decision.remoteEtag)
            }
            // 用户选择覆盖：仍以"刚看到的远端版本"为条件。
            decision = UploadDecision.Overwrite(ifMatch = remotelyKnown)
        }

        val outcome =
            try {
                store.upload(ciphertext, decision)
            } catch (e: WebDavException) {
                return PushResult.Failed(e.status, e.message.orEmpty())
            }

        return when (outcome) {
            is UploadOutcome.RefusedConflict -> PushResult.ConflictBlocked(null, null)
            is UploadOutcome.Failed -> PushResult.Failed(outcome.status, outcome.reason)
            is UploadOutcome.Created, is UploadOutcome.Overwritten -> {
                val etag =
                    when (outcome) {
                        is UploadOutcome.Created -> outcome.etag
                        is UploadOutcome.Overwritten -> outcome.etag
                        else -> null
                    } ?: refreshEtag()
                state.recordUpload(
                    LastUploadRecord(
                        etag = etag,
                        ciphertextSha256 = digest,
                        bytes = ciphertext.size.toLong(),
                        at = clock(),
                    ),
                )
                PushResult.Uploaded(created = outcome is UploadOutcome.Created, etag = etag)
            }
        }
    }

    suspend fun pull(
        password: String,
        acceptRollback: Boolean = false,
        forceSameAsLastUpload: Boolean = false,
    ): PullResult {
        val downloaded =
            try {
                store.download()
            } catch (e: WebDavException) {
                return PullResult.Failed(e.status, e.message.orEmpty())
            }

        val decision =
            WebDavSyncDecisions.decideRestore(
                state = state.load(),
                remoteSha256 = downloaded.sha256,
                remoteLastModified = downloaded.lastModified,
            )

        when (decision) {
            is RestoreDecision.RollbackSuspect ->
                if (!acceptRollback) return PullResult.RefusedRollback(decision.evidence)
            RestoreDecision.SameAsLastUpload ->
                if (!forceSameAsLastUpload) return PullResult.NoNewContent
            is RestoreDecision.Allow -> Unit
            else -> Unit
        }

        val rows =
            try {
                restorer.restore(downloaded.bytes, password)
            } catch (e: WebDavException) {
                return PullResult.Failed(e.status, e.message.orEmpty())
            } catch (e: Exception) {
                return PullResult.Failed(0, e.message.orEmpty())
            }

        state.recordDownload(
            LastDownloadRecord(
                etag = downloaded.etag.orEmpty(),
                ciphertextSha256 = downloaded.sha256,
                bytes = downloaded.bytes.size.toLong(),
                at = clock(),
            ),
        )
        return PullResult.Restored(rows)
    }

    /** 上传成功后响应里可能没有 ETag，补一次探测；取不到就记空串，下次会走冲突分支而不是静默覆盖。 */
    private fun refreshEtag(): String =
        runCatching { store.probe().normalizedEtag() }.getOrNull().orEmpty()
}
