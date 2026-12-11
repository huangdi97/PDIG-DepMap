package com.pdig.app.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.pdig.app.ui.screens.WebDavSyncContent
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 失败注入：**拿不到已确认数据时，同步页必须显式不可用，而不是崩掉或假装能用。**
 *
 * 锁定时这一页本来就不可达（`LockGate.locked` 时整棵导航树不被组合），所以这里注入的是
 * 解锁之后仍然会发生的情况：密钥条目失效、库损坏、迁移失败、首次没有密钥材料。
 * 之前 `AppContainer.get(context)` 直接在 `remember { }` 里抛异常 —— 整页会崩。
 */
@RunWith(AndroidJUnit4::class)
class WebDavVaultUnavailableTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun vaultUnavailableDisablesSyncAndSaysSo() {
        compose.setContent {
            MaterialTheme(colorScheme = lightColorScheme()) {
                WebDavSyncContent(onBack = {}, containerSource = { null })
            }
        }

        compose.onNodeWithText("金库当前不可用", substring = true).assertExists()
        compose.onNodeWithText("推送到云端").assertIsNotEnabled()
        compose.onNodeWithText("从云端取回").assertIsNotEnabled()
    }
}
