package com.pdig.app.data

import com.pdig.core.sync.LastUploadRecord
import com.pdig.core.sync.LastDownloadRecord
import com.pdig.core.sync.LocalSyncState
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/**
 * 端到端：真 TLS + 真 HTTP + 真 HEAD/PUT/GET，只在本地回环上跑。
 *
 * 这一层回答的是单测回答不了的问题：字节是不是真的按契约发出去了、条件请求头是不是真的生效、
 * 409/412 这类协议行为被服务器拒绝时我们会不会误判为成功。
 */
class WebDavEndToEndTest {
    private lateinit var server: MockWebDavServer

    private val ciphertext = "DEPMAP-CONTAINER-V1-END-TO-END-PAYLOAD".toByteArray(Charsets.UTF_8)
    private val uploadedAt: Instant = Instant.parse("2026-12-10T10:00:00Z")
    private val longAgo: Instant = Instant.parse("2026-12-01T00:00:00Z")

    @Before
    fun setUp() {
        server = MockWebDavServer()
    }

    @After
    fun tearDown() {
        server.close()
    }

    @Test
    fun pushOverTlsSendsTheExactCiphertextAndRecordsTheEtag() =
        runBlocking {
            val state = E2eState()

            val result = coordinator(state, E2eRestorer()).push("pw")

            assertTrue(result is PushResult.Uploaded)
            assertTrue((result as PushResult.Uploaded).created)
            assertArrayEquals("上传字节必须与导出密文逐字节相同", ciphertext, server.body)
            assertEquals(server.etag, state.state.lastUpload?.etag)
            assertEquals(1, server.putCount)
        }

    @Test
    fun secondPushUsesIfMatchAndOverwrites() =
        runBlocking {
            val state = E2eState()
            val coordinator = coordinator(state, E2eRestorer())

            val first = coordinator.push("pw") as PushResult.Uploaded
            val second = coordinator.push("pw") as PushResult.Uploaded

            assertTrue(first.created)
            assertTrue("第二次应当是覆盖而不是新建", !second.created)
            assertEquals(2, server.putCount)
            assertEquals(server.etag, state.state.lastUpload?.etag)
        }

    @Test
    fun externalChangeBlocksTheUploadBeforeAnyPut() =
        runBlocking {
            val state = E2eState()
            val coordinator = coordinator(state, E2eRestorer())
            coordinator.push("pw")
            val putsAfterFirstPush = server.putCount

            server.simulateExternalWrite("someone-else-was-here".toByteArray(), at = longAgo)
            val result = coordinator.push("pw")

            assertTrue(result is PushResult.ConflictBlocked)
            assertEquals("冲突时不允许再发 PUT", putsAfterFirstPush, server.putCount)
            assertArrayEquals("云端内容不得被改动", "someone-else-was-here".toByteArray(), server.body)
        }

    @Test
    fun pullRefusesAnOlderRemoteCopy() =
        runBlocking {
            val state = E2eState()
            val coordinator = coordinator(state, E2eRestorer())
            coordinator.push("pw")
            val restorer = E2eRestorer()
            val restoring = coordinator(state, restorer)

            server.simulateExternalWrite("older-and-different".toByteArray(), at = longAgo)
            val result = restoring.pull("pw")

            assertTrue(result is PullResult.RefusedRollback)
            assertEquals("疑似回滚时不得恢复", 0, restorer.calls)
        }

    @Test
    fun pullRestoresARemoteCopyOnAFreshDevice() =
        runBlocking {
            val remoteBytes = "backup-from-another-device".toByteArray(Charsets.UTF_8)
            server.simulateExternalWrite(remoteBytes, at = longAgo)
            val restorer = E2eRestorer(rows = 12)

            val result = coordinator(E2eState(), restorer).pull("pw")

            assertEquals(PullResult.Restored(12), result)
            assertArrayEquals(remoteBytes, restorer.received)
            assertEquals(1, server.getCount)
        }

    @Test
    fun `HEAD 不返回 ETag 时绝不盲覆盖`() =
        runBlocking {
            val remoteBytes = "someone-else-was-here".toByteArray(Charsets.UTF_8)
            server.simulateExternalWrite(remoteBytes, at = longAgo)
            server.suppressEtagOnHead = true

            val result = coordinator(E2eState(), E2eRestorer()).push("pw")

            assertTrue("没有 ETag 就无法确认，必须失败而不是覆盖", result is PushResult.Failed)
            assertEquals(412, (result as PushResult.Failed).status)
            assertArrayEquals("云端内容不得被改动", remoteBytes, server.body)
        }

    private fun coordinator(
        state: SyncStateStore,
        restorer: CiphertextRestorer,
    ): WebDavSyncCoordinator {
        val client =
            WebDavBackupClient(
                endpoint = WebDavEndpoint(server.baseUrl),
                username = "user",
                password = "pass",
                transport = JdkHttpTransport(sslSocketFactory = server.clientSocketFactory()),
            )
        return WebDavSyncCoordinator(
            store = client,
            exporter = { ciphertext },
            restorer = restorer,
            state = state,
            clock = { uploadedAt },
        )
    }
}

private class E2eState(initial: LocalSyncState = LocalSyncState()) : SyncStateStore {
    var state: LocalSyncState = initial

    override fun load(): LocalSyncState = state

    override fun recordUpload(record: LastUploadRecord) {
        state = state.copy(lastUpload = record, lastKnownGood = remembered(record.ciphertextSha256))
    }

    override fun recordDownload(record: LastDownloadRecord) {
        state = state.copy(lastKnownGood = remembered(record.ciphertextSha256))
    }

    private fun remembered(digest: String): List<String> =
        (listOf(digest) + state.lastKnownGood).distinct().take(5)
}

private class E2eRestorer(private val rows: Int = 4) : CiphertextRestorer {
    var calls = 0
    var received: ByteArray? = null

    override suspend fun restore(ciphertext: ByteArray, password: String): Int {
        calls++
        received = ciphertext
        return rows
    }
}
