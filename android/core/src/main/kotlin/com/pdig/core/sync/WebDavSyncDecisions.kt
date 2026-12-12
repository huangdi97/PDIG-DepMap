package com.pdig.core.sync

import java.time.Instant

/**
 * `WEBDAV_SYNC_V1` 的纯决策逻辑（契约见 `spec/sync/webdav-v1.md` §7）。
 *
 * 本文件**不做任何网络与 IO**：输入是「本地记录」与「远端探测结果」，输出是「下一步该做什么」。
 * 真正的 HTTP 调用在平台 Adapter 里，因此这段逻辑可以被 JVM 单测完整覆盖，
 * 三端也可以照着同一组用例实现，而不会各自发挥。
 */

/** 上一次成功上传的记录（对应契约 §6 的 `lastUpload`）。 */
data class LastUploadRecord(
    val etag: String,
    val ciphertextSha256: String,
    val bytes: Long,
    val at: Instant,
)

/** 上一次成功取回的记录（对应契约 §6 的 `lastDownload`）。 */
data class LastDownloadRecord(
    val etag: String,
    val ciphertextSha256: String,
    val bytes: Long,
    val at: Instant,
)

/** 本地同步状态（对应契约 §6）。 */
data class LocalSyncState(
    val lastUpload: LastUploadRecord? = null,
    /** 最近若干代成功传输过的密文摘要，用于 §7.3 的回滚识别。 */
    val lastKnownGood: List<String> = emptyList(),
) {
    fun remembers(digest: String): Boolean = lastKnownGood.contains(digest)
}

/** 对云端对象做 `HEAD` 之后的探测结果。 */
data class RemoteProbe(
    /** `null` 表示对象不存在。 */
    val etag: String? = null,
    val lastModified: Instant? = null,
    val bytes: Long? = null,
) {
    /** 空白 ETag 按「不存在」处理：某些服务端会用空串表示未知。 */
    fun normalizedEtag(): String? = etag?.trim()?.takeIf { it.isNotEmpty() }
}

sealed interface UploadDecision {
    /** 远端没有该对象：用 `If-None-Match: *` 上传。 */
    data class Create(
        /** 本机推过、但云端对象已消失（被删或被替换掉）。 */
        val replacesMissingRecord: Boolean,
    ) : UploadDecision

    /** 远端与本机上次推的一致：用 `If-Match` 覆盖。 */
    data class Overwrite(val ifMatch: String) : UploadDecision

    /** 不能自动决定，必须由人二选一（契约 §7.2）。 */
    data class Conflict(
        val reason: ConflictReason,
        val remoteEtag: String?,
    ) : UploadDecision
}

enum class ConflictReason {
    /** 本机没推过，云端却已有对象 —— 可能是别人的，或更早的备份。 */
    REMOTE_EXISTS_WITHOUT_LOCAL_RECORD,

    /** 本机推过另一版，云端也不是那一版 —— 两边都变了。 */
    ETAG_MISMATCH,

    /** 远端给的是弱校验（`W/` 前缀）：不能用于 `If-Match` 的强比较，因此拒绝自动覆盖。 */
    REMOTE_ETAG_NOT_STRONG,
}

sealed interface RestoreDecision {
    data class Allow(val provenance: Provenance) : RestoreDecision

    /** 云端就是本机上次推的那份：可以恢复，但要提示「没有新内容」。 */
    data object SameAsLastUpload : RestoreDecision

    /** 疑似回滚或被替换：默认拒绝，需要用户显式确认（契约 §7.3）。 */
    data class RollbackSuspect(val evidence: RollbackEvidence) : RestoreDecision
}

enum class Provenance {
    /** 摘要在 `lastKnownGood` 里。 */
    KNOWN_GOOD,

    /** 没见过的摘要，但时间上不早于本机上次上传 —— 可能是另一台设备的新备份。 */
    NEWER_UNKNOWN,

    /** 没见过的摘要，且云端没给 `Last-Modified` —— 无法判断新旧。 */
    UNKNOWN_TIMESTAMP,
}

data class RollbackEvidence(
    val remoteSha256: String,
    val remoteLastModified: Instant,
    val localLastUploadAt: Instant,
)

object WebDavSyncDecisions {
    /** 契约 §7.1 / §7.2：决定这次上传该怎么做。 */
    fun decideUpload(state: LocalSyncState, remote: RemoteProbe): UploadDecision {
        val remoteEtag = remote.normalizedEtag()
        val lastUpload = state.lastUpload

        if (remoteEtag == null) {
            return UploadDecision.Create(replacesMissingRecord = lastUpload != null)
        }

        // 契约 §7.1 补充：弱校验（`W/"…"`）不能用于 `If-Match` 的强比较 —— 确认不了就不覆盖。
        if (remoteEtag.startsWith("W/")) {
            return UploadDecision.Conflict(
                reason = ConflictReason.REMOTE_ETAG_NOT_STRONG,
                remoteEtag = remoteEtag,
            )
        }
        if (lastUpload == null) {
            return UploadDecision.Conflict(
                reason = ConflictReason.REMOTE_EXISTS_WITHOUT_LOCAL_RECORD,
                remoteEtag = remoteEtag,
            )
        }
        if (lastUpload.etag == remoteEtag) {
            return UploadDecision.Overwrite(ifMatch = remoteEtag)
        }
        return UploadDecision.Conflict(
            reason = ConflictReason.ETAG_MISMATCH,
            remoteEtag = remoteEtag,
        )
    }

    /**
     * 契约 §7.3：决定取回之后是否允许恢复。
     *
     * 顺序刻意如此：先认「就是本机上次推的那份」，再认历史摘要，最后才用时间判断回滚。
     * 任何情况下都不会因为判断不了就放行 —— 判断不了时返回带 provenance 的 `Allow`，
     * 由界面把「来源未知」如实说清，而不是假装它是可信的新备份。
     */
    fun decideRestore(
        state: LocalSyncState,
        remoteSha256: String,
        remoteLastModified: Instant?,
    ): RestoreDecision {
        val lastUpload = state.lastUpload

        if (lastUpload != null && lastUpload.ciphertextSha256 == remoteSha256) {
            return RestoreDecision.SameAsLastUpload
        }
        if (state.remembers(remoteSha256)) {
            return RestoreDecision.Allow(Provenance.KNOWN_GOOD)
        }
        if (remoteLastModified == null) {
            return RestoreDecision.Allow(Provenance.UNKNOWN_TIMESTAMP)
        }
        if (lastUpload != null && remoteLastModified.isBefore(lastUpload.at)) {
            return RestoreDecision.RollbackSuspect(
                RollbackEvidence(
                    remoteSha256 = remoteSha256,
                    remoteLastModified = remoteLastModified,
                    localLastUploadAt = lastUpload.at,
                ),
            )
        }
        return RestoreDecision.Allow(Provenance.NEWER_UNKNOWN)
    }
}
