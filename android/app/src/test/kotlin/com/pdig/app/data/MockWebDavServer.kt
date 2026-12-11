package com.pdig.app.data

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpsConfigurator
import com.sun.net.httpserver.HttpsServer
import java.math.BigInteger
import java.net.InetSocketAddress
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Date
import java.util.Locale
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import org.bouncycastle.asn1.x500.X500Name
import org.bouncycastle.asn1.x509.Extension
import org.bouncycastle.asn1.x509.GeneralName
import org.bouncycastle.asn1.x509.GeneralNames
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder

/**
 * 测试用的**真 HTTPS** WebDAV 服务器：只实现契约允许的 HEAD / PUT / GET，单一对象。
 *
 * 证书在运行时生成（自签，SAN=IP:127.0.0.1），**仓库里不存任何密钥材料**；
 * 客户端通过显式注入的 SSLContext 信任它，生产路径不走这条通道
 * （`JdkHttpTransport.sslContext` 默认为 null，也没有任何"忽略证书错误"的开关）。
 */
class MockWebDavServer {
    private val identity = TestIdentity()
    private val server: HttpsServer = HttpsServer.create(InetSocketAddress("127.0.0.1", 0), 0)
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

    init {
        server.httpsConfigurator = HttpsConfigurator(identity.serverContext())
        server.createContext("/dav/pdig.depmap") { exchange -> handle(exchange) }
        server.start()
    }

    val baseUrl: String
        get() = "https://127.0.0.1:${server.address.port}/dav"

    fun clientContext(): SSLContext {
        val trust =
            KeyStore.getInstance(KeyStore.getDefaultType()).apply {
                load(null, null)
                setCertificateEntry("dav", identity.certificate)
            }
        val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
        factory.init(trust)
        return SSLContext.getInstance("TLS").apply { init(null, factory.trustManagers, null) }
    }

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
        server.stop(0)
    }

    private fun handle(exchange: HttpExchange) {
        try {
            when (exchange.requestMethod) {
                "HEAD" -> handleHead(exchange)
                "GET" -> handleGet(exchange)
                "PUT" -> handlePut(exchange)
                else -> exchange.sendResponseHeaders(405, -1)
            }
        } finally {
            exchange.close()
        }
    }

    private fun handleHead(exchange: HttpExchange) {
        headCount++
        val current = body
        if (current == null) {
            exchange.sendResponseHeaders(404, -1)
            return
        }
        etag?.let { exchange.responseHeaders.add("ETag", it) }
        lastModified?.let { exchange.responseHeaders.add("Last-Modified", httpDate(it)) }
        exchange.sendResponseHeaders(200, -1)
    }

    private fun handleGet(exchange: HttpExchange) {
        getCount++
        val current = body
        if (current == null) {
            exchange.sendResponseHeaders(404, -1)
            return
        }
        etag?.let { exchange.responseHeaders.add("ETag", it) }
        lastModified?.let { exchange.responseHeaders.add("Last-Modified", httpDate(it)) }
        exchange.sendResponseHeaders(200, current.size.toLong())
        exchange.responseBody.use { it.write(current) }
    }

    private fun handlePut(exchange: HttpExchange) {
        putCount++
        val incoming = exchange.requestBody.readBytes()
        val ifNoneMatch = exchange.requestHeaders.getFirst("If-None-Match")
        val ifMatch = exchange.requestHeaders.getFirst("If-Match")

        val preconditionFailed =
            (ifNoneMatch == "*" && body != null) || (ifMatch != null && ifMatch != etag)
        if (preconditionFailed) {
            exchange.sendResponseHeaders(412, -1)
            return
        }

        val created = body == null
        body = incoming
        version++
        etag = "\"v$version\""
        lastModified = Instant.now()
        etag?.let { exchange.responseHeaders.add("ETag", it) }
        exchange.sendResponseHeaders(if (created) 201 else 204, -1)
    }

    private companion object {
        val HTTP_DATE: DateTimeFormatter =
            DateTimeFormatter.ofPattern("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US).withZone(ZoneOffset.UTC)

        fun httpDate(at: Instant): String = HTTP_DATE.format(at)
    }
}

/** 运行时生成的自签身份：私钥只在内存里，测试结束即丢。 */
private class TestIdentity {
    val certificate: X509Certificate
    private val privateKey: PrivateKey
    private val keyStore: KeyStore = KeyStore.getInstance("PKCS12").apply { load(null, null) }

    init {
        val generator = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }
        val keyPair = generator.generateKeyPair()
        val now = Instant.now()
        val subject = X500Name("CN=127.0.0.1")
        val builder =
            JcaX509v3CertificateBuilder(
                subject,
                BigInteger.valueOf(now.toEpochMilli()),
                Date.from(now.minusSeconds(3600)),
                Date.from(now.plusSeconds(3650L * 86_400)),
                subject,
                keyPair.public,
            ).addExtension(
                Extension.subjectAlternativeName,
                false,
                GeneralNames(arrayOf(GeneralName(GeneralName.iPAddress, "127.0.0.1"))),
            )
        val signer = JcaContentSignerBuilder("SHA256withRSA").build(keyPair.private)
        certificate = JcaX509CertificateConverter().getCertificate(builder.build(signer))
        privateKey = keyPair.private
        keyStore.setKeyEntry(ALIAS, privateKey, PASSWORD.toCharArray(), arrayOf(certificate))
    }

    fun serverContext(): SSLContext {
        val factory = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm())
        factory.init(keyStore, PASSWORD.toCharArray())
        return SSLContext.getInstance("TLS").apply { init(factory.keyManagers, null, null) }
    }

    private companion object {
        const val ALIAS = "testdav"
        const val PASSWORD = "testpass"
    }
}
