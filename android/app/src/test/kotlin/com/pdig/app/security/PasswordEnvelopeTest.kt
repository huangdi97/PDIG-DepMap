package com.pdig.app.security

import javax.crypto.KeyGenerator
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Assert.assertThrows
import org.junit.Test

/**
 * 口令封包的往返与篡改检测。用临时 AES-256 密钥，不依赖 Android Keystore。
 */
class PasswordEnvelopeTest {
    private fun newKey() = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    @Test
    fun roundTripsThePassword() {
        val key = newKey()
        val sealed = PasswordEnvelope.seal(key, "应用专用密码-1234".toCharArray())

        assertArrayEquals("应用专用密码-1234".toCharArray(), PasswordEnvelope.open(key, sealed))
    }

    @Test
    fun twoSealsOfTheSamePasswordDiffer() {
        val key = newKey()
        val first = PasswordEnvelope.seal(key, "same".toCharArray())
        val second = PasswordEnvelope.seal(key, "same".toCharArray())

        assertNotEquals("IV 必须随机：相同内容不能产生相同封包", first, second)
    }

    @Test
    fun wrongKeyCannotOpen() {
        val sealed = PasswordEnvelope.seal(newKey(), "secret".toCharArray())

        val error =
            assertThrows(Exception::class.java) {
                PasswordEnvelope.open(newKey(), sealed)
            }
        assertTrue(
            "换一把密钥必须失败，而不是返回明文",
            error is java.security.GeneralSecurityException,
        )
    }

    @Test
    fun tamperedEnvelopeIsRejected() {
        val key = newKey()
        val sealed = PasswordEnvelope.seal(key, "secret".toCharArray()).toCharArray()
        val last = sealed.lastIndex
        sealed[last] = if (sealed[last] == 'A') 'B' else 'A'

        try {
            PasswordEnvelope.open(key, String(sealed))
            fail("被篡改的封包必须拒绝")
        } catch (expected: Exception) {
            assertTrue("篡改必须导致失败", expected is java.security.GeneralSecurityException)
        }
    }
}
