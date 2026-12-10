package com.pdig.app.data

import com.pdig.core.sync.ConflictReason
import com.pdig.core.sync.UploadDecision
import java.net.URL
import java.security.MessageDigest
import java.time.Instant
import java.util.Base64
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * `WEBDAV_SYNC_V1` 传输层的契约测试（`spec/sync/webdav-v1.md` §14 的前 4 项 + 安全约束）。
 *
 * 用可替换的 transport 记录"到底发了什么请求"，因此不需要真实网盘、也不联网。
 */
class WebDavBackupClientTest {
    private val username = "user@example.invalid"
    private val password = "s3cret-app-password"
    private val endpoint = WebDavEndpoint("https://dav.example.invalid/pdig")
    private val payload = "DEPMAP-CONTAINER-V1-CIPHERTEXT-BYTES".toByteArray(Charsets.UTF_8)

    private fun client(transport: FakeTransport) =
        WebDavBackupClient(endpoint, username, password, transport)

    // ---------- §14.1 只有密文出站 ----------

    @Test
    fun createSendsExactlyTheCiphertextWithIfNoneMatchStar() {
        val transport = FakeTransport(putResponse = TransportResponse(201, mapOf("ETag" to "\"new\"")))
        val outcome = client(transport).upload(payload, UploadDecision.Create(replacesMissingRecord = false))

        assertEquals(UploadOutcome.Created("\"new\""), outcome)
        assertEquals(1, transport.puts.size)
        val put = transport.puts.single()
        assertTrue("上传字节必须与导出密文逐字节相同", put.body.contentEquals(payload))
        assertTrue(put.ifNoneMatchStar)
        assertNull(put.ifMatch)
    }

    @Test
    fun overwriteSendsIfMatchWithKnownEtag() {
        val transport = FakeTransport(putResponse = TransportResponse(204))
        val outcome = client(transport).upload(payload, UploadDecision.Overwrite("\"etag-1\""))

        assertEquals(UploadOutcome.Overwritten(null), outcome)
        val put = transport.puts.single()
        assertEquals("\"etag-1\"", put.ifMatch)
        assertFalse(put.ifNoneMatchStar)
    }

    // ---------- §14.3 冲突不覆盖 ----------

    @Test
    fun conflictDecisionIssuesNoRequestAtAll() {
        val transport = FakeTransport()
        val outcome =
            client(transport).upload(
                payload,
                UploadDecision.Conflict(ConflictReason.ETAG_MISMATCH, "\"other\""),
            )

        assertEquals(UploadOutcome.RefusedConflict, outcome)
        assertTrue("冲突时不允许发出任何请求", transport.puts.isEmpty())
        assertEquals(0, transport.headCalls)
    }

    @Test
    fun preconditionFailedBecomesExplicitFailure() {
        val transport = FakeTransport(putResponse = TransportResponse(412))
        val outcome = client(transport).upload(payload, UploadDecision.Overwrite("\"etag-1\""))

        assertEquals(UploadOutcome.Failed(412, "远端在探测之后发生了变化"), outcome)
    }

    // ---------- 探测 ----------

    @Test
    fun probeParsesEtagLastModifiedAndLength() {
        val transport =
            FakeTransport(
                headResponse =
                    TransportResponse(
                        200,
                        mapOf(
                            "ETag" to "\"etag-1\"",
                            "Last-Modified" to "Thu, 10 Dec 2026 10:00:00 GMT",
                            "Content-Length" to "128",
                        ),
                    ),
            )
        val probe = client(transport).probe()

        assertEquals("\"etag-1\"", probe.etag)
        assertEquals(128L, probe.bytes)
        assertEquals(Instant.parse("2026-12-10T10:00:00Z"), probe.lastModified)
    }

    @Test
    fun probeOfMissingObjectYieldsNullEtag() {
        val transport = FakeTransport(headResponse = TransportResponse(404))
        val probe = client(transport).probe()
        assertNull(probe.etag)
        assertNull(probe.bytes)
    }

    // ---------- 取回 ----------

    @Test
    fun downloadReturnsBytesAndTheirSha256() {
        val transport =
            FakeTransport(
                getResponse =
                    TransportResponse(
                        200,
                        mapOf("ETag" to "\"etag-9\"", "Last-Modified" to "Thu, 10 Dec 2026 10:00:00 GMT"),
                        payload,
                    ),
            )
        val downloaded = client(transport).download()

        assertTrue(downloaded.bytes.contentEquals(payload))
        assertEquals(expectedSha256(payload), downloaded.sha256)
        assertEquals("\"etag-9\"", downloaded.etag)
        assertEquals(Instant.parse("2026-12-10T10:00:00Z"), downloaded.lastModified)
    }

    // ---------- 安全约束（§4 / §10） ----------

    @Test
    fun plainHttpEndpointIsRejected() {
        val error =
            assertThrows(IllegalArgumentException::class.java) {
                WebDavEndpoint("http://dav.example.invalid/pdig")
            }
        assertEquals("WebDAV 端点必须是 https", error.message)
    }

    @Test
    fun authorizationUsesBasicSchemeWithProvidedCredentials() {
        val transport = FakeTransport()
        client(transport).probe()

        val expected =
            "Basic " +
                Base64.getEncoder().encodeToString("$username:$password".toByteArray(Charsets.UTF_8))
        assertEquals(expected, transport.lastAuthHeader)
    }

    @Test
    fun failuresAndToStringNeverContainCredentials() {
        val transport = FakeTransport(getResponse = TransportResponse(401))
        val client = client(transport)

        val error = assertThrows(WebDavException::class.java) { client.download() }
        val text = "${error.message} ${client}"
        assertFalse(text.contains(password))
        assertFalse(text.contains(username))
        assertEquals("GET 失败：认证失败", error.message)
        assertEquals(401, error.status)
    }

    private fun expectedSha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256")
            .digest(bytes)
            .joinToString("") { b -> "%02x".format(b) }
}

private class FakeTransport(
    var headResponse: TransportResponse = TransportResponse(404),
    var putResponse: TransportResponse = TransportResponse(201),
    var getResponse: TransportResponse = TransportResponse(500),
) : WebDavTransport {
    data class PutCall(
        val url: URL,
        val body: ByteArray,
        val ifMatch: String?,
        val ifNoneMatchStar: Boolean,
    )

    val puts = mutableListOf<PutCall>()
    var headCalls = 0
    var getCalls = 0
    var lastAuthHeader: String? = null

    override fun head(url: URL, authHeader: String): TransportResponse {
        headCalls++
        lastAuthHeader = authHeader
        return headResponse
    }

    override fun get(url: URL, authHeader: String): TransportResponse {
        getCalls++
        lastAuthHeader = authHeader
        return getResponse
    }

    override fun put(
        url: URL,
        authHeader: String,
        body: ByteArray,
        ifMatch: String?,
        ifNoneMatchStar: Boolean,
    ): TransportResponse {
        lastAuthHeader = authHeader
        puts += PutCall(url, body, ifMatch, ifNoneMatchStar)
        return putResponse
    }
}
