package com.pdig.core.sync

import java.time.Instant
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

/**
 * 「云端此刻」相对本机记录的位置。
 *
 * 这些断言钉的是**不许含糊**的几种情形：从来没推过 ≠ 云端是坏的；弱 ETag ≠ 一致；
 * 探测不到 ≠ 云端没有（后者由调用方用 `Failed` 表达，不能走到这里）。
 */
class RemoteStandingRulesTest {
    private val lastUpload =
        LastUploadRecord(
            etag = "\"v7\"",
            ciphertextSha256 = "sha-7",
            bytes = 2048,
            at = Instant.parse("2026-12-10T10:00:00Z"),
        )

    @Test
    fun `云端没有对象时报不存在`() {
        val standing = RemoteStandingRules.describe(LocalSyncState(lastUpload = lastUpload), RemoteProbe())
        assertEquals(RemoteStanding.Absent, standing)
    }

    @Test
    fun `ETag 与本机上次推送一致时报一致`() {
        val standing =
            RemoteStandingRules.describe(
                LocalSyncState(lastUpload = lastUpload),
                RemoteProbe(etag = "\"v7\"", bytes = 2048),
            )
        assertEquals(RemoteStanding.MatchesLastUpload("\"v7\""), standing)
    }

    @Test
    fun `ETag 不一致时报不同，并说明本机推过`() {
        val modified = Instant.parse("2026-12-11T08:00:00Z")
        val standing =
            RemoteStandingRules.describe(
                LocalSyncState(lastUpload = lastUpload),
                RemoteProbe(etag = "\"v8\"", lastModified = modified),
            )
        assertEquals(
            RemoteStanding.DiffersFromRecord("\"v8\"", modified, everUploadedFromThisDevice = true),
            standing,
        )
    }

    @Test
    fun `本机从未推过但云端有对象时不得说成一致或不存在`() {
        val standing =
            RemoteStandingRules.describe(
                LocalSyncState(),
                RemoteProbe(etag = "\"someone-else\""),
            )
        assertEquals(
            RemoteStanding.DiffersFromRecord("\"someone-else\"", null, everUploadedFromThisDevice = false),
            standing,
        )
    }

    @Test
    fun `弱 ETag 只能承认判断不了`() {
        val standing =
            RemoteStandingRules.describe(
                LocalSyncState(lastUpload = lastUpload),
                RemoteProbe(etag = "W/\"v7\""),
            )
        assertEquals(RemoteStanding.CannotCompareWeakEtag, standing)
    }
}
