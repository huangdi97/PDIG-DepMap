package com.pdig.app.data

import android.content.Context
import com.pdig.core.sync.LastUploadRecord
import com.pdig.core.sync.LocalSyncState
import java.time.Instant

/**
 * WebDAV 同步状态的落地存储（契约 §6）。
 *
 * 只存 ETag、密文摘要、字节数与时间；**不存口令、不存明文**。
 * `lastKnownGood` 只保留最近 5 代，用于回滚识别。
 */
class WebDavSyncStateStore(context: Context) : SyncStateStore {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    override fun load(): LocalSyncState {
        val etag = prefs.getString(KEY_ETAG, null)
        val sha = prefs.getString(KEY_SHA, null)
        val at = prefs.getString(KEY_AT, null)
        val bytes = prefs.getLong(KEY_BYTES, 0L)
        val lastUpload =
            if (etag != null && sha != null && at != null) {
                LastUploadRecord(
                    etag = etag,
                    ciphertextSha256 = sha,
                    bytes = bytes,
                    at = runCatching { Instant.ofEpochSecond(at.toLong()) }.getOrElse { Instant.EPOCH },
                )
            } else {
                null
            }
        return LocalSyncState(
            lastUpload = lastUpload,
            lastKnownGood = readGood(),
        )
    }

    override fun recordUpload(record: LastUploadRecord) {
        prefs
            .edit()
            .putString(KEY_ETAG, record.etag)
            .putString(KEY_SHA, record.ciphertextSha256)
            .putLong(KEY_BYTES, record.bytes)
            .putString(KEY_AT, record.at.epochSecond.toString())
            .apply()
        appendGood(record.ciphertextSha256)
    }

    override fun recordDownload(digest: String, at: Instant) {
        prefs.edit().putString(KEY_LAST_DOWNLOAD_AT, at.epochSecond.toString()).apply()
        appendGood(digest)
    }

    fun clear() {
        prefs.edit().clear().apply()
    }

    private fun readGood(): List<String> =
        prefs.getString(KEY_GOOD, null)?.split(',')?.filter { it.isNotBlank() } ?: emptyList()

    private fun appendGood(digest: String) {
        val next = (listOf(digest) + readGood().filter { it != digest }).take(MAX_GOOD)
        prefs.edit().putString(KEY_GOOD, next.joinToString(",")).apply()
    }

    private companion object {
        const val PREFS = "pdig.webdav.state"
        const val KEY_ETAG = "lastUpload.etag"
        const val KEY_SHA = "lastUpload.sha256"
        const val KEY_BYTES = "lastUpload.bytes"
        const val KEY_AT = "lastUpload.at"
        const val KEY_GOOD = "lastKnownGood"
        const val KEY_LAST_DOWNLOAD_AT = "lastDownload.at"
        const val MAX_GOOD = 5
    }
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
