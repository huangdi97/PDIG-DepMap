package com.pdig.app.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 设备侧验证 `WebDavCredentialStore`：口令进出 Android Keystore 必须完整往返，
 * 且明文不能出现在 SharedPreferences 里。
 *
 * 这段只能在模拟器/真机上跑 —— 单元测试用不了 Keystore，所以不放在 `test/`。
 */
@RunWith(AndroidJUnit4::class)
class WebDavCredentialStoreTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val store = WebDavCredentialStore(context)

    @Test
    fun savesAndReloadsThroughKeystore() {
        store.clear()
        val password = "app-specific-password-9f3a".toCharArray()

        store.save(
            endpoint = "https://dav.example.invalid/pdig",
            objectName = "pdig.depmap",
            username = "user@example.invalid",
            password = password,
        )

        val loaded = store.load()
        assertEquals("https://dav.example.invalid/pdig", loaded?.endpoint)
        assertEquals("pdig.depmap", loaded?.objectName)
        assertEquals("user@example.invalid", loaded?.username)
        assertArrayEquals(password, loaded?.password)
    }

    @Test
    fun clearRemovesConfigAndKey() {
        store.clear()
        store.save("https://dav.example.invalid/pdig", "pdig.depmap", "u", "p".toCharArray())

        store.clear()

        assertNull(store.load())
    }

    @Test
    fun plaintextPasswordNeverLandsInPreferences() {
        store.clear()
        val password = "plaintext-must-not-appear-7b1c"
        store.save("https://dav.example.invalid/pdig", "pdig.depmap", "u", password.toCharArray())

        val prefs = context.getSharedPreferences("pdig.webdav", android.content.Context.MODE_PRIVATE)
        val dump = prefs.all.entries.joinToString("|") { "${it.key}=${it.value}" }

        assertTrue("偏好设置里不得出现明文口令", !dump.contains(password))
    }

    private fun assertTrue(message: String, condition: Boolean) {
        org.junit.Assert.assertTrue(message, condition)
    }
}
