package com.pdig.app.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.printToString
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.pdig.app.data.PushResult
import com.pdig.app.ui.screens.WebDavConflictActions
import com.pdig.core.sync.ConflictReason
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 冲突面板：两条出口都必须**明确、可见、不可跳过确认**。
 *
 * 特别是「用本机替换云端」——它是唯一会覆盖别处内容的动作，必须经过二次确认；
 * 弱校验根本没有入口，因为不存在安全的覆盖条件。
 */
@RunWith(AndroidJUnit4::class)
class WebDavConflictActionsTest {
    @get:Rule
    val compose = createComposeRule()

    private var tookRemote = 0
    private var tookLocal = 0

    private fun render(reason: ConflictReason?) {
        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavConflictActions(
                    conflict = PushResult.ConflictBlocked(reason, "\"e2\""),
                    enabled = true,
                    onPreviewRemote = { tookRemote++ },
                    onTakeLocal = { tookLocal++ },
                )
            }
        }
    }

    @Test
    fun askingForTheRemoteCopyGoesThroughThePreviewStep() {
        tookRemote = 0
        render(ConflictReason.ETAG_MISMATCH)

        compose.onNodeWithText("云端在上次推送之后被改过。").assertExists()
        val takeRemote = compose.onNodeWithText("先看云端那份，再决定要不要取回")
        takeRemote.assertIsDisplayed()
        takeRemote.performClick()

        assertEquals("点击后应回调一次；实际树：\n" + compose.onRoot(useUnmergedTree = true).printToString(), 1, tookRemote)
    }

    @Test
    fun replacingTheRemoteCopyRequiresASecondConfirmation() {
        tookLocal = 0
        render(ConflictReason.ETAG_MISMATCH)

        compose.onNodeWithText("用本机内容替换云端").performClick()
        assertEquals("只点一次不得覆盖云端", 0, tookLocal)
        compose.onNodeWithText("替换会覆盖云端那一份", substring = true).assertExists()

        compose.onNodeWithText("确认：替换云端那份").performClick()
        assertEquals(1, tookLocal)
    }

    @Test
    fun weakEtagOffersNoReplaceActionAtAll() {
        tookLocal = 0
        render(ConflictReason.REMOTE_ETAG_NOT_STRONG)

        compose.onNodeWithText("用本机内容替换云端").assertDoesNotExist()
        compose.onNodeWithText("这个版本不能安全替换", substring = true).assertExists()
        assertTrue(tookLocal == 0)
    }
}
