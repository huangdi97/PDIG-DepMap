package com.pdig.core.sync

import java.time.Instant
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * `WEBDAV_SYNC_V1` 决策逻辑的契约测试。
 *
 * 每个用例对应 `spec/sync/webdav-v1.md` 的一条规则；三端实现必须跑通同一组分支，
 * 因此这里刻意只依赖纯函数，不碰文件系统、不碰网络。
 */
class WebDavSyncDecisionsTest {
    private val uploadAt: Instant = Instant.parse("2026-12-10T10:00:00Z")
    private val earlier: Instant = Instant.parse("2026-12-09T10:00:00Z")
    private val later: Instant = Instant.parse("2026-12-11T10:00:00Z")

    private val recorded =
        LastUploadRecord(
            etag = "\"etag-1\"",
            ciphertextSha256 = "sha-current",
            bytes = 1024,
            at = uploadAt,
        )

    // ---------- 上传：契约 §7.1 ----------

    @Test
    fun `首次推送到空云端是 Create 且不涉及覆盖`() {
        val decision = WebDavSyncDecisions.decideUpload(LocalSyncState(), RemoteProbe(etag = null))
        assertEquals(UploadDecision.Create(replacesMissingRecord = false), decision)
    }

    @Test
    fun `本机没有记录但云端已有对象时必须是冲突而不是覆盖`() {
        val decision =
            WebDavSyncDecisions.decideUpload(LocalSyncState(), RemoteProbe(etag = "\"someone-else\""))
        assertEquals(
            UploadDecision.Conflict(ConflictReason.REMOTE_EXISTS_WITHOUT_LOCAL_RECORD, "\"someone-else\""),
            decision,
        )
    }

    @Test
    fun `ETag 与本机记录一致时允许 If-Match 覆盖`() {
        val state = LocalSyncState(lastUpload = recorded)
        val decision = WebDavSyncDecisions.decideUpload(state, RemoteProbe(etag = "\"etag-1\""))
        assertEquals(UploadDecision.Overwrite(ifMatch = "\"etag-1\""), decision)
    }

    @Test
    fun `云端对象消失时重新创建并标记为替换缺失记录`() {
        val state = LocalSyncState(lastUpload = recorded)
        val decision = WebDavSyncDecisions.decideUpload(state, RemoteProbe(etag = null))
        assertEquals(UploadDecision.Create(replacesMissingRecord = true), decision)
    }

    @Test
    fun `ETag 不一致即视为两边都变了`() {
        val state = LocalSyncState(lastUpload = recorded)
        val decision =
            WebDavSyncDecisions.decideUpload(state, RemoteProbe(etag = "\"etag-2\""))
        assertEquals(
            UploadDecision.Conflict(ConflictReason.ETAG_MISMATCH, "\"etag-2\""),
            decision,
        )
    }

    @Test
    fun `空白 ETag 按不存在处理`() {
        val decision =
            WebDavSyncDecisions.decideUpload(LocalSyncState(), RemoteProbe(etag = "   "))
        assertEquals(UploadDecision.Create(replacesMissingRecord = false), decision)
    }

    @Test
    fun `ETag 两侧空白不影响相等判断`() {
        val state = LocalSyncState(lastUpload = recorded)
        val decision =
            WebDavSyncDecisions.decideUpload(state, RemoteProbe(etag = "  \"etag-1\"  "))
        assertEquals(UploadDecision.Overwrite(ifMatch = "\"etag-1\""), decision)
    }

    // ---------- 恢复：契约 §7.3 ----------

    @Test
    fun `取回的就是本机上次推的那份时提示没有新内容`() {
        val state = LocalSyncState(lastUpload = recorded)
        val decision =
            WebDavSyncDecisions.decideRestore(state, remoteSha256 = "sha-current", remoteLastModified = later)
        assertEquals(RestoreDecision.SameAsLastUpload, decision)
    }

    @Test
    fun `历史摘要命中 lastKnownGood 时允许恢复`() {
        val state =
            LocalSyncState(
                lastUpload = recorded,
                lastKnownGood = listOf("sha-current", "sha-older"),
            )
        val decision =
            WebDavSyncDecisions.decideRestore(state, remoteSha256 = "sha-older", remoteLastModified = earlier)
        assertEquals(RestoreDecision.Allow(Provenance.KNOWN_GOOD), decision)
    }

    @Test
    fun `没见过的摘要且早于本机上次上传即疑似回滚`() {
        val state = LocalSyncState(lastUpload = recorded, lastKnownGood = listOf("sha-current"))
        val decision =
            WebDavSyncDecisions.decideRestore(state, remoteSha256 = "sha-stranger", remoteLastModified = earlier)
        assertEquals(
            RestoreDecision.RollbackSuspect(
                RollbackEvidence(
                    remoteSha256 = "sha-stranger",
                    remoteLastModified = earlier,
                    localLastUploadAt = uploadAt,
                ),
            ),
            decision,
        )
    }

    @Test
    fun `没见过的摘要但晚于本机上次上传时按另一台设备的新备份处理`() {
        val state = LocalSyncState(lastUpload = recorded, lastKnownGood = listOf("sha-current"))
        val decision =
            WebDavSyncDecisions.decideRestore(state, remoteSha256 = "sha-new-device", remoteLastModified = later)
        assertEquals(RestoreDecision.Allow(Provenance.NEWER_UNKNOWN), decision)
    }

    @Test
    fun `云端没给 Last-Modified 时允许恢复但必须标注来源未知`() {
        val state = LocalSyncState(lastUpload = recorded, lastKnownGood = listOf("sha-current"))
        val decision =
            WebDavSyncDecisions.decideRestore(state, remoteSha256 = "sha-stranger", remoteLastModified = null)
        assertEquals(RestoreDecision.Allow(Provenance.UNKNOWN_TIMESTAMP), decision)
        assertTrue(decision is RestoreDecision.Allow)
    }

    @Test
    fun `新设备首次取回没有任何本地参照时允许恢复`() {
        val decision =
            WebDavSyncDecisions.decideRestore(
                LocalSyncState(),
                remoteSha256 = "sha-whatever",
                remoteLastModified = earlier,
            )
        assertEquals(RestoreDecision.Allow(Provenance.NEWER_UNKNOWN), decision)
    }

    @Test
    fun `决策不修改传入状态`() {
        val state = LocalSyncState(lastUpload = recorded, lastKnownGood = listOf("sha-current"))
        WebDavSyncDecisions.decideUpload(state, RemoteProbe(etag = "\"etag-1\""))
        WebDavSyncDecisions.decideRestore(state, remoteSha256 = "sha-current", remoteLastModified = later)
        assertEquals(recorded, state.lastUpload)
        assertEquals(listOf("sha-current"), state.lastKnownGood)
    }

    // ---------- 真实服务器差异：弱校验（RFC 7232 里 If-Match 必须用强比较） ----------

    @Test
    fun `弱 ETag 不进入 If-Match`() {
        val state = LocalSyncState(lastUpload = recorded)

        val decision = WebDavSyncDecisions.decideUpload(state, RemoteProbe(etag = "W/\"etag-1\""))

        assertEquals(
            UploadDecision.Conflict(ConflictReason.REMOTE_ETAG_NOT_STRONG, "W/\"etag-1\""),
            decision,
        )
    }

    @Test
    fun `没有本地记录时弱 ETag 同样按无法确认处理`() {
        val decision = WebDavSyncDecisions.decideUpload(LocalSyncState(), RemoteProbe(etag = "W/\"x\""))

        assertEquals(
            UploadDecision.Conflict(ConflictReason.REMOTE_ETAG_NOT_STRONG, "W/\"x\""),
            decision,
        )
    }
}
