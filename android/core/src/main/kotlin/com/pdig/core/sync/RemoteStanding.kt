package com.pdig.core.sync

/**
 * 一次 `HEAD` 探测之后，云端**此刻**相对本机记录的位置。
 *
 * 这是纯判断：不联网、不写状态。界面只有在用户点击时才调用它，
 * 目的不是"证明同步正常"，而是把「本机记录」与「云端现状」分开说清楚。
 */
sealed interface RemoteStanding {
    /** 云端没有这个对象。 */
    data object Absent : RemoteStanding

    /** 云端的 ETag 与本机上次推送记录一致。 */
    data class MatchesLastUpload(val etag: String) : RemoteStanding

    /** 云端有对象，但与本机上次推送的不是同一版本（或本机从未推过）。 */
    data class DiffersFromRecord(
        val remoteEtag: String,
        val lastModified: java.time.Instant?,
        val everUploadedFromThisDevice: Boolean,
    ) : RemoteStanding

    /** 远端给的是弱校验（`W/`）：无法做强比对，只能承认"判断不了"。 */
    data object CannotCompareWeakEtag : RemoteStanding
}

object RemoteStandingRules {
    fun describe(
        state: LocalSyncState,
        remote: RemoteProbe,
    ): RemoteStanding {
        val remoteEtag = remote.normalizedEtag() ?: return RemoteStanding.Absent
        if (remoteEtag.startsWith("W/")) return RemoteStanding.CannotCompareWeakEtag

        val lastUpload = state.lastUpload
            ?: return RemoteStanding.DiffersFromRecord(
                remoteEtag = remoteEtag,
                lastModified = remote.lastModified,
                everUploadedFromThisDevice = false,
            )

        return if (lastUpload.etag == remoteEtag) {
            RemoteStanding.MatchesLastUpload(remoteEtag)
        } else {
            RemoteStanding.DiffersFromRecord(
                remoteEtag = remoteEtag,
                lastModified = remote.lastModified,
                everUploadedFromThisDevice = true,
            )
        }
    }
}
