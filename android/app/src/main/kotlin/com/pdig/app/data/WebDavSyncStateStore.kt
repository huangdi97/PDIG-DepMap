package com.pdig.app.data

import android.content.Context
import com.pdig.core.sync.LastDownloadRecord
import com.pdig.core.sync.LastUploadRecord
import com.pdig.core.sync.LocalSyncState
import java.time.Instant

/**
 * WebDAV 同步状态的落地存储（契约 §6）。
 *
 * 只存 ETag、密文摘要、字节数与时间；**不存口令、不存明文、不存完整 URL**
 * （只留 host 与 collection，避免把凭据路径拼进来）。
 * `lastKnownGood` 只保留最近 5 代，用于回滚识别。
 */
class WebDavSyncStateStore(context: Context) : SyncStateStore {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    override fun load(): LocalSyncState =
        LocalSyncState(
            lastUpload = readUpload(),
            lastKnownGood = readGood(),
        )

    override fun recordUpload(record: LastUploadRecord) {
        prefs
            .edit()
            .putString(KEY_UPLOAD_ETAG, record.etag)
            .putString(UPLOAD_SHA, record.ciphertextSha256)
            .putLong(KEY_UPLOAD_BYTES, record.bytes)
            .putString(KEY_UPLOAD_AT, record.at.epochSecond.toString())
            .apply()
        appendGood(record.ciphertextSha256)
    }

    override fun recordDownload(record: LastDownloadRecord) {
        prefs
            .edit()
            .putString(KEY_DOWNLOAD_ETAG, record.etag)
            .putString(DOWNLOAD_SHA, record.ciphertextSha256)
            .putLong(KEY_DOWNLOAD_BYTES, record.bytes)
            .putString(KEY_DOWNLOAD_AT, record.at.epochSecond.toString())
            .apply()
        appendGood(record.ciphertextSha256)
    }

    /** 记录端点身份：只留 host 与 collection（契约 §6 明确不存完整 URL）。 */
    fun recordEndpoint(
        host: String,
        collection: String,
    ) {
        prefs
            .edit()
            .putString(KEY_HOST, host)
            .putString(KEY_COLLECTION, collection)
            .apply()
    }

    /** 给界面看的状态快照：都是已发生的事实，没有任何推测。 */
    fun snapshot(): SyncStatusSnapshot =
        SyncStatusSnapshot(
            endpointHost = prefs.getString(KEY_HOST, null),
            collection = prefs.getString(KEY_COLLECTION, null),
            lastUpload = readUpload(),
            lastDownload = readDownload(),
            lastKnownGood = readGood(),
        )

    fun clear() {
        prefs.edit().clear().apply()
    }

    private fun readUpload(): LastUploadRecord? {
        val etag = prefs.getString(KEY_UPLOAD_ETAG, null) ?: return null
        val sha = prefs.getString(UPLOAD_SHA, null) ?: return null
        val at = prefs.getString(KEY_UPLOAD_AT, null) ?: return null
        return LastUploadRecord(
            etag = etag,
            ciphertextSha256 = sha,
            bytes = prefs.getLong(KEY_UPLOAD_BYTES, 0L),
            at = epochOrZero(at),
        )
    }

    private fun readDownload(): LastDownloadRecord? {
        val etag = prefs.getString(KEY_DOWNLOAD_ETAG, null) ?: return null
        val sha = prefs.getString(DOWNLOAD_SHA, null) ?: return null
        val at = prefs.getString(KEY_DOWNLOAD_AT, null) ?: return null
        return LastDownloadRecord(
            etag = etag,
            ciphertextSha256 = sha,
            bytes = prefs.getLong(KEY_DOWNLOAD_BYTES, 0L),
            at = epochOrZero(at),
        )
    }

    private fun epochOrZero(seconds: String): Instant =
        runCatching { Instant.ofEpochSecond(seconds.toLong()) }.getOrElse { Instant.EPOCH }

    private fun readGood(): List<String> =
        prefs.getString(KEY_GOOD, null)?.split(',')?.filter { it.isNotBlank() } ?: emptyList()

    private fun appendGood(digest: String) {
        val next = (listOf(digest) + readGood().filter { it != digest }).take(MAX_GOOD)
        prefs.edit().putString(KEY_GOOD, next.joinToString(",")).apply()
    }

    private companion object {
        const val PREFS = "pdig.webdav.state"
        const val KEY_HOST = "endpointHost"
        const val KEY_COLLECTION = "collection"
        const val KEY_UPLOAD_ETAG = "lastUpload.etag"
        const val UPLOAD_SHA = "lastUpload.sha256"
        const val KEY_UPLOAD_BYTES = "lastUpload.bytes"
        const val KEY_UPLOAD_AT = "lastUpload.at"
        const val KEY_DOWNLOAD_ETAG = "lastDownload.etag"
        const val DOWNLOAD_SHA = "lastDownload.sha256"
        const val KEY_DOWNLOAD_BYTES = "lastDownload.bytes"
        const val KEY_DOWNLOAD_AT = "lastDownload.at"
        const val KEY_GOOD = "lastKnownGood"
        const val MAX_GOOD = 5
    }
}

/** 契约 §6 的完整状态，供界面如实展示。 */
data class SyncStatusSnapshot(
    val endpointHost: String?,
    val collection: String?,
    val lastUpload: LastUploadRecord?,
    val lastDownload: LastDownloadRecord?,
    val lastKnownGood: List<String>,
) {
    val hasAnyTransfer: Boolean
        get() = lastUpload != null || lastDownload != null
}

/** 把已有的导出/恢复能力接到 WebDAV 客户端上。 */
object WebDavSyncFactory {
    fun coordinator(
        context: Context,
        container: AppContainer,
        credentials: com.pdig.app.security.WebDavCredentialStore.Credentials,
    ): WebDavSyncCoordinator {
        val client =
            WebDavBackupClient(
                endpoint = WebDavEndpoint(credentials.endpoint, credentials.objectName),
                username = credentials.username,
                password = String(credentials.password),
            )
        return WebDavSyncCoordinator(
            store = client,
            exporter = { password -> container.exportBackup(password).toByteArray(Charsets.UTF_8) },
            restorer = { bytes, password ->
                container.restoreBackup(String(bytes, Charsets.UTF_8), password)
            },
            state = WebDavSyncStateStore(context),
        )
    }
}
