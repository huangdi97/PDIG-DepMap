package com.pdig.app.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.pdig.app.data.GraphSummary
import com.pdig.app.data.OverwritePreview
import com.pdig.app.ui.screens.WebDavOverwritePreview
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 覆盖云端的后果预览：必须说清**将被覆盖的是云端那份**，并且两端数字不能串位。
 *
 * 这是唯一会毁掉别处内容的动作，所以文案里必须出现"被覆盖"，确认按钮必须写明"覆盖云端"。
 */
@RunWith(AndroidJUnit4::class)
class WebDavOverwritePreviewTest {
    @get:Rule
    val compose = createComposeRule()

    private var confirmed = 0
    private var cancelled = 0

    private fun render() {
        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavOverwritePreview(
                    preview =
                        OverwritePreview(
                            local = GraphSummary(4, mapOf("nodes" to 11, "dependencies" to 6, "plans" to 1)),
                            remote = GraphSummary(4, mapOf("nodes" to 4, "dependencies" to 2, "plans" to 0)),
                            remoteBytes = 9001,
                        ),
                    enabled = true,
                    onConfirm = { confirmed++ },
                    onCancel = { cancelled++ },
                )
            }
        }
    }

    @Test
    fun namesTheCloudSideAsTheOneBeingOverwritten() {
        render()

        compose.onNodeWithText("云端那份（将被覆盖）：4 个对象 · 2 条依赖 · 0 个计划（schema v4，9001 字节）")
            .assertExists()
        compose.onNodeWithText("本机会写上去的：11 个对象 · 6 条依赖 · 1 个计划（schema v4）").assertExists()
        compose.onNodeWithText("覆盖后云端那份就不在了", substring = true).assertExists()
    }

    @Test
    fun confirmingOverwriteFiresOnce() {
        confirmed = 0
        render()

        compose.onNodeWithText("确认：用本机覆盖云端").performClick()

        assertEquals(1, confirmed)
    }

    @Test
    fun cancelDoesNotOverwrite() {
        cancelled = 0
        confirmed = 0
        render()

        compose.onNodeWithText("取消").performClick()

        assertEquals(1, cancelled)
        assertEquals(0, confirmed)
    }
}
