package com.pdig.app.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/**
 * WebDAV 凭据的落地存储（契约 §4）。
 *
 * - 端点 / 文件名 / 用户名：SharedPreferences 明文——它们不是秘密；
 * - 口令：用 Android Keystore 里的 AES-256-GCM 密钥封装后存 Base64，**明文永不落盘**。
 *
 * Keystore 密钥显式关闭 `setRandomizedEncryptionRequired`：IV 由 [PasswordEnvelope] 用
 * `SecureRandom` 生成并与密文一起保存，Keystore 若坚持自己产生 IV，就无法使用这条封包格式。
 */
class WebDavCredentialStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    data class Credentials(
        val endpoint: String,
        val objectName: String,
        val username: String,
        val password: CharArray,
    )

    fun save(endpoint: String, objectName: String, username: String, password: CharArray) {
        prefs
            .edit()
            .putString(KEY_ENDPOINT, endpoint)
            .putString(KEY_OBJECT, objectName)
            .putString(KEY_USERNAME, username)
            .putString(KEY_SEALED, PasswordEnvelope.seal(ensureKey(), password))
            .apply()
    }

    fun load(): Credentials? {
        val endpoint = prefs.getString(KEY_ENDPOINT, null) ?: return null
        val objectName = prefs.getString(KEY_OBJECT, null) ?: return null
        val username = prefs.getString(KEY_USERNAME, null) ?: return null
        val sealed = prefs.getString(KEY_SEALED, null) ?: return null
        return Credentials(
            endpoint = endpoint,
            objectName = objectName,
            username = username,
            password = PasswordEnvelope.open(ensureKey(), sealed),
        )
    }

    /** 用户关掉这个功能时调用：配置与 Keystore 密钥一起清掉。 */
    fun clear() {
        prefs.edit().clear().apply()
        runCatching { keyStore().deleteEntry(ALIAS) }
    }

    private fun ensureKey(): SecretKey {
        val store = keyStore()
        (store.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec
                .Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(false)
                .build(),
        )
        return generator.generateKey()
    }

    private fun keyStore(): KeyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "pdig.webdav.credentials"
        const val PREFS = "pdig.webdav"
        const val KEY_ENDPOINT = "endpoint"
        const val KEY_OBJECT = "objectName"
        const val KEY_USERNAME = "username"
        const val KEY_SEALED = "sealedPassword"
    }
}
