package com.pdig.app.evidence

import android.content.Context
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.data.WebDavSyncStateStore
import com.pdig.app.ui.screens.WebDavSyncContent
import com.pdig.core.sync.LastUploadRecord
import java.time.Instant
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 契约 §6：界面必须把**已发生**的同步事实如实展示，没有记录时也要说清"没有"。
 *
 * 用真实的 store（SharedPreferences）写入，再渲染同一份内容 —— 不新增生产 seam，
 * 也就不会出现"测试走的是另一条路"的情况。结束后清空，避免污染其它用例。
 */
@RunWith(AndroidJUnit4::class)
class WebDavSyncStatusTest {
    @get:Rule
    val compose = createComposeRule()

    private val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
    private val store = WebDavSyncStateStore(context)

    @After
    fun clearState() {
        store.clear()
    }

    @Test
    fun recordedUploadIsShownAsAFact() {
        store.clear()
        store.recordEndpoint("dav.example.com", "/pdig")
        store.recordUpload(
            LastUploadRecord(
                etag = "\"v1\"",
                ciphertextSha256 = "a".repeat(64),
                bytes = 4096,
                at = Instant.parse("2026-12-10T10:00:00Z"),
            ),
        )

        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavSyncContent(onBack = {}, containerSource = { null })
            }
        }

        compose.onNodeWithText("同步状态（本机记录）").assertExists()
        compose.onNodeWithText("dav.example.com", substring = true).assertExists()
        compose.onNodeWithText("上次推送", substring = true).assertExists()
        compose.onNodeWithText("4096 字节", substring = true).assertExists()
        compose.onNodeWithText("这是本机记录，不代表云端现在就是你上次推的那份", substring = true).assertExists()
    }

    @Test
    fun noHistorySaysSoInsteadOfImplyingSuccess() {
        store.clear()

        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavSyncContent(onBack = {}, containerSource = { null })
            }
        }

        compose.onNodeWithText("这台设备还没有与云端交换过内容。").assertExists()
    }
}
