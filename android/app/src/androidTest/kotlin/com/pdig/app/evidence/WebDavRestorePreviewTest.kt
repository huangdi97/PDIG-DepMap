package com.pdig.app.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.pdig.app.data.GraphSummary
import com.pdig.app.data.RestorePreview
import com.pdig.app.ui.screens.WebDavRestorePreview
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 取回前的后果预览：数字必须来自真实摘要，确认按钮必须说清"替换本机"。
 *
 * 这里刻意用**两端不同的数字**：如果面板错把本地数字当成云端的（或反之），
 * 断言会立刻失败 —— 这类串位在真实使用中等于让用户看着自己的数据做别人的决定。
 */
@RunWith(AndroidJUnit4::class)
class WebDavRestorePreviewTest {
    @get:Rule
    val compose = createComposeRule()

    private var confirmed = 0
    private var cancelled = 0

    private fun render() {
        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavRestorePreview(
                    preview =
                        RestorePreview(
                            local = GraphSummary(4, mapOf("nodes" to 2, "dependencies" to 1, "plans" to 0)),
                            remote = GraphSummary(4, mapOf("nodes" to 7, "dependencies" to 9, "plans" to 3)),
                            remoteBytes = 54321,
                        ),
                    enabled = true,
                    onConfirm = { confirmed++ },
                    onCancel = { cancelled++ },
                )
            }
        }
    }

    @Test
    fun showsBothSidesWithTheirOwnNumbers() {
        render()

        compose.onNodeWithText("云端那份：7 个对象 · 9 条依赖 · 3 个计划（schema v4，54321 字节）").assertExists()
        compose.onNodeWithText("本机现在：2 个对象 · 1 条依赖 · 0 个计划（schema v4）").assertExists()
        compose.onNodeWithText("本机独有的内容不会自动合并", substring = true).assertExists()
    }

    @Test
    fun confirmingSaysWhatItDoesAndFiresOnce() {
        confirmed = 0
        render()

        compose.onNodeWithText("确认：用云端那份替换本机").performClick()

        assertEquals(1, confirmed)
    }

    @Test
    fun cancellingDoesNotConfirm() {
        cancelled = 0
        confirmed = 0
        render()

        compose.onNodeWithText("取消").performClick()

        assertEquals(1, cancelled)
        assertEquals(0, confirmed)
    }
}
