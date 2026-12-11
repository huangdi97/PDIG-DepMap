package com.pdig.app.data

import com.pdig.core.sync.RemoteProbe
import com.pdig.core.sync.UploadDecision
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Base64

/**
 * `WEBDAV_SYNC_V1` 的传输层（契约见 `spec/sync/webdav-v1.md`）。
 *
 * 这个类**只做搬运**：HEAD / PUT / GET 一个固定对象，其余判断交给
 * `com.pdig.core.sync.WebDavSyncDecisions`。它没有后台任务、没有重试队列、没有遥测，
 * 除了被调用时发起的那一次请求之外不会做任何事。
 *
 * 凭据由调用方从平台密钥库取出后传入；本类不持久化、不打印、不放进异常消息。
 */

/** 端点：必须 HTTPS。`objectUrl` 是唯一被读写的对象（契约 §3）。 */
data class WebDavEndpoint(
    val baseUrl: String,
    val objectName: String = "pdig.depmap",
) {
    init {
        require(baseUrl.startsWith("https://")) { "WebDAV 端点必须是 https" }
        require(objectName.isNotBlank() && !objectName.contains('/')) { "对象名必须是单段文件名" }
    }

    val objectUrl: URL
        get() = URL(baseUrl.trimEnd('/') + "/" + objectName)
}

/** 一次传输的结果。失败时只带状态码与通用原因，不含 URL、用户名或口令。 */
sealed interface UploadOutcome {
    data class Created(val etag: String?) : UploadOutcome

    data class Overwritten(val etag: String?) : UploadOutcome

    /** 决策本身是冲突：**一个请求都没有发出**。 */
    data object RefusedConflict : UploadOutcome

    data class Failed(val status: Int, val reason: String) : UploadOutcome
}

/** 取回的密文与其摘要（摘要用于契约 §7.3 的判定）。 */
data class DownloadedCiphertext(
    val bytes: ByteArray,
    val sha256: String,
    val etag: String?,
    val lastModified: Instant?,
) {
    // ByteArray 在 data class 里的 equals 是引用比较，这里显式覆写避免误用。
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is DownloadedCiphertext) return false
        return sha256 == other.sha256 &&
            etag == other.etag &&
            lastModified == other.lastModified &&
            bytes.contentEquals(other.bytes)
    }

    override fun hashCode(): Int = sha256.hashCode()
}

/** 传输失败：状态码 + 通用原因。不得包含凭据或完整 URL。 */
class WebDavException(
    val status: Int,
    message: String,
) : Exception(message)

/** 可替换的传输实现，便于在没有真实服务器的环境里验收请求形状。 */
interface WebDavTransport {
    fun head(url: URL, authHeader: String): TransportResponse

    fun get(url: URL, authHeader: String): TransportResponse

    fun put(
        url: URL,
        authHeader: String,
        body: ByteArray,
        ifMatch: String?,
        ifNoneMatchStar: Boolean,
    ): TransportResponse
}

data class TransportResponse(
    val status: Int,
    val headers: Map<String, String> = emptyMap(),
    val body: ByteArray? = null,
)

/** 生产实现：JDK 自带 `HttpURLConnection`，不引入额外 HTTP 框架。 */
class JdkHttpTransport(
    private val timeoutMs: Int = 15_000,
    /** 仅测试注入：默认 null，生产路径始终走平台默认证书链，不提供「忽略证书错误」的开关。 */
    private val sslSocketFactory: javax.net.ssl.SSLSocketFactory? = null,
) : WebDavTransport {
    override fun head(url: URL, authHeader: String): TransportResponse =
        request(url, "HEAD", authHeader)

    override fun get(url: URL, authHeader: String): TransportResponse =
        request(url, "GET", authHeader)

    override fun put(
        url: URL,
        authHeader: String,
        body: ByteArray,
        ifMatch: String?,
        ifNoneMatchStar: Boolean,
    ): TransportResponse {
        val extra =
            buildMap {
                if (ifMatch != null) put("If-Match", ifMatch)
                if (ifNoneMatchStar) put("If-None-Match", "*")
                put("Content-Type", "application/octet-stream")
            }
        return request(url, "PUT", authHeader, body, extra)
    }

    private fun request(
        url: URL,
        method: String,
        authHeader: String,
        body: ByteArray? = null,
        extraHeaders: Map<String, String> = emptyMap(),
    ): TransportResponse {
        // 契约 §4：只允许 HTTPS。这里再挡一次，避免调用方绕过 WebDavEndpoint 的检查。
        require(url.protocol == "https") { "WebDAV 端点必须是 https" }

        val connection = openConnection(url).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            instanceFollowRedirects = false
            setRequestProperty("Authorization", authHeader)
            extraHeaders.forEach { (k, v) -> setRequestProperty(k, v) }
            if (body != null) {
                doOutput = true
                setFixedLengthStreamingMode(body.size)
            }
        }
        try {
            body?.let { connection.outputStream.use { out -> out.write(it) } }
            val status = connection.responseCode
            val headers =
                buildMap {
                    connection.headerFields.forEach { (name, values) ->
                        if (name != null) put(name, values.firstOrNull().orEmpty())
                    }
                }
            val payload =
                if (method == "GET" && status == HttpURLConnection.HTTP_OK) {
                    connection.inputStream.use { it.readBytes() }
                } else {
                    null
                }
            return TransportResponse(status = status, headers = headers, body = payload)
        } finally {
            connection.disconnect()
        }
    }

    /** 仅测试注入：生产路径不传，仍走平台默认证书链。 */
    private fun openConnection(url: URL): HttpURLConnection {
        val connection = url.openConnection() as HttpURLConnection
        if (sslSocketFactory != null) {
            (connection as? javax.net.ssl.HttpsURLConnection)?.sslSocketFactory = sslSocketFactory
        }
        return connection
    }
}

class WebDavBackupClient(
    private val endpoint: WebDavEndpoint,
    username: String,
    password: String,
    private val transport: WebDavTransport = JdkHttpTransport(),
) : WebDavObjectStore {
    private val authHeader = basicAuth(username, password)

    /** HEAD 探测：对象不存在时返回 `RemoteProbe(etag = null)`。 */
    override fun probe(): RemoteProbe {
        val response = transport.head(endpoint.objectUrl, authHeader)
        return when (response.status) {
            HttpURLConnection.HTTP_OK -> RemoteProbe(
                etag = response.headers["ETag"],
                lastModified = parseHttpDate(response.headers["Last-Modified"]),
                bytes = response.headers["Content-Length"]?.toLongOrNull(),
            )
            404 -> RemoteProbe(etag = null)
            else -> throw WebDavException(response.status, "HEAD 失败：${statusText(response.status)}")
        }
    }

    /**
     * 按决策上传。决策为冲突时**不发任何请求**（契约 §7.2：不允许静默覆盖）。
     */
    override fun upload(payload: ByteArray, decision: UploadDecision): UploadOutcome =
        when (decision) {
            is UploadDecision.Conflict -> UploadOutcome.RefusedConflict

            is UploadDecision.Create ->
                put(
                    payload = payload,
                    ifMatch = null,
                    ifNoneMatchStar = true,
                )

            is UploadDecision.Overwrite ->
                put(
                    payload = payload,
                    ifMatch = decision.ifMatch,
                    ifNoneMatchStar = false,
                )
        }

    override fun download(): DownloadedCiphertext {
        val response = transport.get(endpoint.objectUrl, authHeader)
        if (response.status != HttpURLConnection.HTTP_OK) {
            throw WebDavException(response.status, "GET 失败：${statusText(response.status)}")
        }
        val bytes = response.body ?: throw WebDavException(response.status, "响应为空")
        return DownloadedCiphertext(
            bytes = bytes,
            sha256 = sha256Hex(bytes),
            etag = response.headers["ETag"],
            lastModified = parseHttpDate(response.headers["Last-Modified"]),
        )
    }

    private fun put(
        payload: ByteArray,
        ifMatch: String?,
        ifNoneMatchStar: Boolean,
    ): UploadOutcome {
        val response =
            transport.put(
                url = endpoint.objectUrl,
                authHeader = authHeader,
                body = payload,
                ifMatch = ifMatch,
                ifNoneMatchStar = ifNoneMatchStar,
            )
        return when (response.status) {
            HttpURLConnection.HTTP_CREATED, HttpURLConnection.HTTP_OK ->
                UploadOutcome.Created(response.headers["ETag"])
            HttpURLConnection.HTTP_NO_CONTENT ->
                UploadOutcome.Overwritten(response.headers["ETag"])
            412 ->
                UploadOutcome.Failed(412, "远端在探测之后发生了变化")
            else -> UploadOutcome.Failed(response.status, statusText(response.status))
        }
    }

    private fun statusText(status: Int): String =
        when (status) {
            401, 403 -> "认证失败"
            404 -> "对象不存在"
            507 -> "服务端空间不足"
            else -> "HTTP $status"
        }

    private fun basicAuth(username: String, password: String): String {
        val raw = "$username:$password".toByteArray(Charsets.UTF_8)
        return "Basic " + Base64.getEncoder().encodeToString(raw)
    }

    override fun toString(): String = "WebDavBackupClient(endpoint=${endpoint.objectName})"

    companion object {
        private val HTTP_DATE: DateTimeFormatter =
            DateTimeFormatter.ofPattern("EEE, dd MMM yyyy HH:mm:ss zzz", java.util.Locale.US)

        fun parseHttpDate(value: String?): Instant? =
            value?.let {
                runCatching { Instant.from(HTTP_DATE.parse(it)) }.getOrNull()
            }

        fun sha256Hex(bytes: ByteArray): String =
            MessageDigest.getInstance("SHA-256")
                .digest(bytes)
                .joinToString("") { b -> "%02x".format(b) }
    }
}
