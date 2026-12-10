package com.pdig.app.security

import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * WebDAV 口令的加密封包（AES-256-GCM，随机 IV）。
 *
 * 这一层只做"用给定密钥封/拆"：密钥从哪来由 [WebDavCredentialStore] 决定
 * （Android Keystore），因此本文件是纯 JVM 的，可以在单测里用临时密钥验证往返与篡改检测。
 *
 * 格式：`Base64(IV(12) || ciphertext||tag)`，IV 每次随机，绝不复用。
 */
object PasswordEnvelope {
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val IV_BYTES = 12
    private const val TAG_BITS = 128

    private val random = SecureRandom()

    fun seal(key: SecretKey, plaintext: CharArray): String {
        val iv = ByteArray(IV_BYTES).also { random.nextBytes(it) }
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
        val ciphertext = cipher.doFinal(String(plaintext).toByteArray(Charsets.UTF_8))
        val envelope = ByteArray(iv.size + ciphertext.size)
        iv.copyInto(envelope)
        ciphertext.copyInto(envelope, iv.size)
        return Base64.getEncoder().encodeToString(envelope)
    }

    fun open(key: SecretKey, sealed: String): CharArray {
        val envelope = Base64.getDecoder().decode(sealed)
        require(envelope.size > IV_BYTES) { "封包长度非法" }
        val iv = envelope.copyOfRange(0, IV_BYTES)
        val ciphertext = envelope.copyOfRange(IV_BYTES, envelope.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
        val plaintext = cipher.doFinal(ciphertext)
        return String(plaintext, Charsets.UTF_8).toCharArray()
    }
}
