package com.pdig.app.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.security.WebDavCredentialStore
import com.pdig.app.ui.screens.WebDavSyncContent
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 「现在去问一次云端」不得在缺少凭据时伪造结果。
 *
 * 这条用例刻意**不联网**：没有凭据时按钮必须直接说"先保存凭据"，并且不能出现任何
 * 「云端此刻……」的结论 —— 因为那时根本没有任何探测发生过。
 */
@RunWith(AndroidJUnit4::class)
class WebDavProbeButtonTest {
    @get:Rule
    val compose = createComposeRule()

    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val credentials = WebDavCredentialStore(context)

    @Before
    fun clearCredentials() {
        credentials.clear()
    }

    @After
    fun restore() {
        credentials.clear()
    }

    @Test
    fun probingWithoutCredentialsSaysSoInsteadOfInventingAnAnswer() {
        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavSyncContent(onBack = {}, containerSource = { null })
            }
        }

        compose.onNodeWithText("现在去问一次云端").performClick()
        compose.waitForIdle()

        compose.onNodeWithText("先保存凭据，才能去问云端").assertExists()
        compose.onNodeWithText("云端此刻就是本机上次推送的那一版", substring = true).assertDoesNotExist()
        compose.onNodeWithText("云端现在没有这个对象", substring = true).assertDoesNotExist()
    }
}
