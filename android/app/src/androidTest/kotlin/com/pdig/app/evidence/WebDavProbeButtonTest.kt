package com.pdig.app.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.printToString
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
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

        // 按钮在首屏之外：不滚到它再点，点击会落到空白处（本用例第一版就是这么"失败"的）。
        compose.onNodeWithText("现在去问一次云端").performScrollTo().performClick()
        compose.waitForIdle()

        // 失败时把整棵语义树带进断言消息：这条用例只有"点了之后页面上到底有什么"能说明问题。
        val tree = compose.onRoot(useUnmergedTree = true).printToString()
        assertTrue(
            "缺凭据时页面应写清原因；实际页面：\n$tree",
            tree.contains("先保存凭据"),
        )
        assertFalse("没有探测就不该出现一致结论：\n$tree", tree.contains("就是本机上次推送的那一版"))
        assertFalse("没有探测就不该出现不存在结论：\n$tree", tree.contains("云端现在没有这个对象"))
    }
}
