package com.pdig.app.data

import com.pdig.core.sync.LastUploadRecord
import com.pdig.core.sync.LastDownloadRecord
import com.pdig.core.sync.LocalSyncState
import com.pdig.core.sync.RemoteProbe
import com.pdig.core.sync.UploadDecision
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 编排层的契约测试：这些行为必须成立，且不需要真实网盘或真实 vault。
 *
 * 覆盖 `spec/sync/webdav-v1.md` §14 的 3（冲突不上传）、4（回滚默认拒绝）、5（拒绝时不动本地）。
 */
class WebDavSyncCoordinatorTest {
    private val ciphertext = "DEPMAP-CONTAINER-V1-CIPHERTEXT".toByteArray(Charsets.UTF_8)
    private val digest = WebDavBackupClient.sha256Hex(ciphertext)
    private val uploadAt: Instant = Instant.parse("2026-12-10T10:00:00Z")
    private val older: Instant = Instant.parse("2026-12-09T10:00:00Z")

    private fun coordinator(
        store: FakeStore,
        state: FakeState = FakeState(),
        restorer: FakeRestorer = FakeRestorer(),
        exporter: FakeExporter = FakeExporter(ciphertext),
    ) = WebDavSyncCoordinator(
        store = store,
        exporter = exporter,
        restorer = restorer,
        state = state,
        clock = { uploadAt },
    )

    // ---------- push ----------

    @Test
    fun pushBlocksOnConflictAndUploadsNothing() =
        runBlocking {
            val store = FakeStore(probe = RemoteProbe(etag = "\"someone-else\""))
            val result = coordinator(store).push(password = "pw")

            assertTrue(result is PushResult.ConflictBlocked)
            assertTrue("冲突时不允许上传", store.uploads.isEmpty())
        }

    @Test
    fun pushCreatesObjectAndRecordsTheDigestItSent() =
        runBlocking {
            val store = FakeStore(probe = RemoteProbe(etag = null), createdEtag = "\"e1\"")
            val state = FakeState()
            val result = coordinator(store, state).push(password = "pw")

            assertEquals(PushResult.Uploaded(created = true, etag = "\"e1\""), result)
            val sent = store.uploads.single()
            assertTrue(sent.first.contentEquals(ciphertext))
            assertEquals(UploadDecision.Create(replacesMissingRecord = false), sent.second)
            assertEquals(digest, state.lastUpload?.ciphertextSha256)
            assertEquals("\"e1\"", state.lastUpload?.etag)
        }

    @Test
    fun pushOverwritesWhenRemoteMatchesOurRecord() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val store = FakeStore(probe = RemoteProbe(etag = "\"e1\""), createdEtag = "\"e2\"")
            val result = coordinator(store, state).push(password = "pw")

            assertTrue(result is PushResult.Uploaded)
            assertEquals(UploadDecision.Overwrite("\"e1\""), store.uploads.single().second)
        }

    @Test
    fun pushSurfacesUploadFailure() =
        runBlocking {
            val store = FakeStore(probe = RemoteProbe(etag = null), outcome = UploadOutcome.Failed(412, "变了"))
            val result = coordinator(store).push(password = "pw")

            assertEquals(PushResult.Failed(412, "变了"), result)
        }

    // ---------- pull ----------

    @Test
    fun pullRefusesRollbackByDefaultAndNeverTouchesTheDatabase() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val restorer = FakeRestorer()
            val store =
                FakeStore(
                    downloaded =
                        DownloadedCiphertext(
                            bytes = ciphertext,
                            sha256 = "sha-stranger",
                            etag = "\"e0\"",
                            lastModified = older,
                        ),
                )

            val result = coordinator(store, state, restorer).pull(password = "pw")

            assertTrue(result is PullResult.RefusedRollback)
            assertTrue("疑似回滚时不得恢复", restorer.calls == 0)
            assertTrue("也不得记为已同步", state.downloads == 0)
        }

    @Test
    fun pullRestoresRollbackOnlyWhenTheHumanAcceptsIt() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val restorer = FakeRestorer(rows = 7)
            val store =
                FakeStore(
                    downloaded =
                        DownloadedCiphertext(ciphertext, "sha-stranger", "\"e0\"", older),
                )

            val result = coordinator(store, state, restorer).pull(password = "pw", acceptRollback = true)

            assertEquals(PullResult.Restored(7), result)
            assertEquals(1, restorer.calls)
            assertEquals(1, state.downloads)
        }

    @Test
    fun pullReportsNoNewContentWhenCloudIsOurOwnUpload() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val restorer = FakeRestorer()
            val store = FakeStore(downloaded = DownloadedCiphertext(ciphertext, digest, "\"e1\"", uploadAt))

            val result = coordinator(store, state, restorer).pull(password = "pw")

            assertEquals(PullResult.NoNewContent, result)
            assertEquals(0, restorer.calls)
        }

    @Test
    fun pullCanForceRestoreOfOurOwnUpload() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val restorer = FakeRestorer(rows = 2)
            val store = FakeStore(downloaded = DownloadedCiphertext(ciphertext, digest, "\"e1\"", uploadAt))

            val result = coordinator(store, state, restorer).pull(password = "pw", forceSameAsLastUpload = true)

            assertEquals(PullResult.Restored(2), result)
        }

    @Test
    fun pullOnFreshDeviceRestoresWithoutAnyLocalHistory() =
        runBlocking {
            val restorer = FakeRestorer(rows = 5)
            val store = FakeStore(downloaded = DownloadedCiphertext(ciphertext, "sha-any", "\"e9\"", older))

            val result = coordinator(store, FakeState(), restorer).pull(password = "pw")

            assertEquals(PullResult.Restored(5), result)
            assertEquals(1, restorer.calls)
        }

    @Test
    fun failedRestoreIsReportedAndNotRecordedAsSynced() =
        runBlocking {
            val restorer = FakeRestorer(failure = IllegalStateException("容器校验失败"))
            val state = FakeState()
            val store = FakeStore(downloaded = DownloadedCiphertext(ciphertext, "sha-any", "\"e9\"", older))

            val result = coordinator(store, state, restorer).pull(password = "pw")

            assertTrue(result is PullResult.Failed)
            assertNull(state.lastUpload)
            assertEquals(0, state.downloads)
        }

    // ---------- 冲突处置：只有用户明确选择才覆盖，且弱校验永远不给覆盖 ----------

    @Test
    fun conflictWithoutExplicitChoiceNeverUploads() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val store = FakeStore(probe = RemoteProbe(etag = "\"e2\""))

            val result = coordinator(store, state).push(password = "pw")

            assertTrue(result is PushResult.ConflictBlocked)
            assertEquals(0, store.uploads.size)
        }

    @Test
    fun explicitOverwriteStillCarriesTheObservedRemoteEtag() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val store =
                FakeStore(
                    probe = RemoteProbe(etag = "\"e2\""),
                    outcome = UploadOutcome.Overwritten("\"e3\""),
                )

            val result = coordinator(store, state).push(password = "pw", overwriteRemote = true)

            assertTrue("应按用户选择覆盖并成功", result is PushResult.Uploaded)
            assertEquals(false, (result as PushResult.Uploaded).created)
            assertEquals(1, store.uploads.size)
            assertEquals(
                "覆盖必须仍以刚看到的远端版本为条件，不能无条件覆盖",
                UploadDecision.Overwrite(ifMatch = "\"e2\""),
                store.uploads.single().second,
            )
        }

    @Test
    fun weakEtagRefusesOverwriteEvenWhenTheUserAsks() =
        runBlocking {
            val state = FakeState(recorded(etag = "\"e1\""))
            val store = FakeStore(probe = RemoteProbe(etag = "W/\"e2\""))

            val result = coordinator(store, state).push(password = "pw", overwriteRemote = true)

            assertTrue(
                "弱校验不能做强比较，就不存在安全的覆盖条件",
                result is PushResult.ConflictBlocked,
            )
            assertEquals(0, store.uploads.size)
        }

    private fun recorded(etag: String) =
        LocalSyncState(
            lastUpload =
                LastUploadRecord(
                    etag = etag,
                    ciphertextSha256 = digest,
                    bytes = ciphertext.size.toLong(),
                    at = uploadAt,
                ),
            lastKnownGood = listOf(digest),
        )
}

private class FakeStore(
    var probe: RemoteProbe = RemoteProbe(etag = null),
    var downloaded: DownloadedCiphertext = DownloadedCiphertext(ByteArray(0), "", null, null),
    var createdEtag: String? = null,
    var outcome: UploadOutcome? = null,
) : WebDavObjectStore {
    val uploads = mutableListOf<Pair<ByteArray, UploadDecision>>()

    override fun probe(): RemoteProbe = probe

    override fun upload(payload: ByteArray, decision: UploadDecision): UploadOutcome {
        uploads += payload to decision
        return outcome ?: UploadOutcome.Created(createdEtag)
    }

    override fun download(): DownloadedCiphertext = downloaded
}

private class FakeExporter(private val bytes: ByteArray) : CiphertextExporter {
    var calls = 0

    override suspend fun export(password: String): ByteArray {
        calls++
        return bytes
    }
}

private class FakeRestorer(
    private val rows: Int = 0,
    private val failure: Exception? = null,
) : CiphertextRestorer {
    var calls = 0
    var received: ByteArray? = null

    override suspend fun restore(ciphertext: ByteArray, password: String): Int {
        calls++
        received = ciphertext
        failure?.let { throw it }
        return rows
    }
}

private class FakeState(initial: LocalSyncState = LocalSyncState()) : SyncStateStore {
    var state: LocalSyncState = initial
    var lastUpload: LastUploadRecord? = null
    var downloads = 0

    override fun load(): LocalSyncState = state

    override fun recordUpload(record: LastUploadRecord) {
        lastUpload = record
        state = state.copy(lastUpload = record)
    }

    override fun recordDownload(record: LastDownloadRecord) {
        downloads++
    }
}
