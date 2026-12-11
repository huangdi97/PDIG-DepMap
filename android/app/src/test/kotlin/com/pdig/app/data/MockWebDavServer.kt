package com.pdig.app.data

import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import javax.net.ssl.SSLSocketFactory
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate
import okio.Buffer

/**
 * 测试用的**真 HTTPS** WebDAV 服务器：只实现契约允许的 HEAD / PUT / GET，单一对象。
 *
 * 用 OkHttp 的 MockWebServer（纯 JVM 测试库，**不进入生产依赖**）；
 * 证书在运行时生成、私钥只在内存里，仓库不存任何密钥材料。
 * 客户端通过显式注入的 `SSLSocketFactory` 信任它，生产路径该参数为 null。
 */
class MockWebDavServer {
    private val heldCertificate = HeldCertificate.Builder().addSubjectAlternativeName("127.0.0.1").build()
    private val serverTls = HandshakeCertificates.Builder().heldCertificate(heldCertificate).build()
    private val clientTls = HandshakeCertificates.Builder().addTrustedCertificate(heldCertificate.certificate).build()
    private val server = MockWebServer()
    private var version = 0

    var body: ByteArray? = null
        private set
    var etag: String? = null
        private set
    var lastModified: Instant? = null
        private set
    var putCount = 0
        private set
    var headCount = 0
        private set
    var getCount = 0
        private set

    /** 真实服务器差异：有些实现在 HEAD 上不返回 ETag。 */
    var suppressEtagOnHead = false

    init {
        server.useHttps(serverTls.sslSocketFactory(), false)
        server.dispatcher =
            object : Dispatcher() {
                override fun dispatch(request: RecordedRequest): MockResponse = handle(request)
            }
        server.start()
    }

    val baseUrl: String
        get() = "https://127.0.0.1:${server.port}/dav"

    /** 只信任本测试证书的客户端 socket 工厂。 */
    fun clientSocketFactory(): SSLSocketFactory = clientTls.sslSocketFactory()

    /** 模拟「另一端改了云端」：内容与 ETag 都变，时间戳可指定。 */
    fun simulateExternalWrite(
        bytes: ByteArray,
        at: Instant = Instant.parse("2026-12-01T00:00:00Z"),
    ) {
        body = bytes
        etag = "\"external-${bytes.size}\""
        lastModified = at
    }

    fun close() {
        server.shutdown()
    }

    private fun handle(request: RecordedRequest): MockResponse =
        when (request.method) {
            "HEAD" -> handleHead()
            "GET" -> handleGet()
            "PUT" -> handlePut(request)
            else -> MockResponse().setResponseCode(405)
        }

    private fun handleHead(): MockResponse {
        headCount++
        val current = body ?: return MockResponse().setResponseCode(404)
        val response = MockResponse().setResponseCode(200)
        if (!suppressEtagOnHead) etag?.let { response.addHeader("ETag", it) }
        lastModified?.let { response.addHeader("Last-Modified", httpDate(it)) }
        response.addHeader("Content-Length", current.size.toString())
        return response
    }

    private fun handleGet(): MockResponse {
        getCount++
        val current = body ?: return MockResponse().setResponseCode(404)
        val response = MockResponse().setResponseCode(200).setBody(Buffer().write(current))
        etag?.let { response.addHeader("ETag", it) }
        lastModified?.let { response.addHeader("Last-Modified", httpDate(it)) }
        return response
    }

    private fun handlePut(request: RecordedRequest): MockResponse {
        putCount++
        val incoming = request.body.readByteArray()
        val ifNoneMatch = request.getHeader("If-None-Match")
        val ifMatch = request.getHeader("If-Match")

        val preconditionFailed =
            (ifNoneMatch == "*" && body != null) || (ifMatch != null && ifMatch != etag)
        if (preconditionFailed) {
            return MockResponse().setResponseCode(412)
        }

        val created = body == null
        body = incoming
        version++
        etag = "\"v$version\""
        lastModified = Instant.now()
        return MockResponse()
            .setResponseCode(if (created) 201 else 204)
            .addHeader("ETag", etag.orEmpty())
    }

    private companion object {
        val HTTP_DATE: DateTimeFormatter =
            DateTimeFormatter.ofPattern("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US).withZone(ZoneOffset.UTC)

        fun httpDate(at: Instant): String = HTTP_DATE.format(at)
    }
}
