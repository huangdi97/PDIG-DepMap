package com.pdig.app.evidence

import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.navigation.compose.rememberNavController
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.data.AppContainer
import com.pdig.app.data.ManualIdentityAnchorCreateRequest
import com.pdig.app.platform.AndroidSqliteDriver
import com.pdig.app.security.DatabaseKeyStore
import com.pdig.app.ui.screens.InfrastructureScreen
import com.pdig.app.ui.screens.NodeDetailScreen
import com.pdig.app.ui.theme.PDIGTheme
import com.pdig.core.domain.confirmedIdentityAnchorProfile
import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind
import com.pdig.core.schema.LATEST_SCHEMA_VERSION
import com.pdig.core.schema.migrate
import java.io.File
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 身份锚点治理卡（NodeDetailScreen 内联卡，PR #99）的**模拟器 UI 行为证据**：
 * §21 修正按钮（机器永不推断，用户显式选择，identifier 原样保留）与
 * §22 补录输入（一次性 + immutable 警示）在真实 AppContainer 单例 + 设备 SQLite 上真跑。
 *
 * Compose 卡片位于长详情页中部：用 scrollUntil（root swipe + 节点探测）滚到可见。
 */
@RunWith(AndroidJUnit4::class)
class IdentityAnchorCardUiTest {
    @get:Rule
    val compose = createComposeRule()

    private fun ctx(): Context = InstrumentationRegistry.getInstrumentation().targetContext

    /** 拆单例 + 删真实 DB 文件（SQLCipher 文件、WAL/SHM 与 journal 一并），返回干净起点。 */
    private fun resetReality(): Context {
        val context = ctx()
        AppContainer.reset()
        context.deleteDatabase("pdig.db")
        listOf("pdig.db", "pdig.db-wal", "pdig.db-shm", "pdig.db-journal").forEach { name ->
            val file = File(context.filesDir, name)
            if (file.exists()) assertTrue("failed to clean $name", file.delete())
        }
        return context
    }

    /** 直写设备 SQLite：模拟 web 创建的 subtype-only 锚点（跨端恢复后的字节形态）。 */
    private fun seedSubtypeOnlyAnchor(context: Context): String {
        val own = AndroidSqliteDriver.open(File(context.filesDir, "pdig.db"), DatabaseKeyStore.passphrase(context))
        migrate(own, Instant.now().toString(), targetVersion = LATEST_SCHEMA_VERSION)
        val seedApp = AppContainer.forDriver(own)
        val id = seedApp.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "未填号码的锚点",
                identifierValue = "占位",
            ),
        ).node.id
        val subtypeOnly =
            """{"identity_anchor_profile":{"version":1,"subtype":"phone_number",""" +
                """"verification_basis_type":"user_confirmed",""" +
                """"confirmed_at":"2026-01-01T00:00:00.000Z",""" +
                """"evidence_refs":["web:manual-entry"]}}"""
        own.prepare("UPDATE nodes SET fields_json = ? WHERE id = ?").run(subtypeOnly, id)
        own.close()
        return id
    }

    private fun scrollUntil(matcher: androidx.compose.ui.test.SemanticsMatcher) {
        var found = compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty()
        var swipes = 0
        while (!found && swipes < 10) {
            compose.onRoot().performTouchInput { swipeUp() }
            compose.waitForIdle()
            found = compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty()
            swipes++
        }
    }

    @Test
    fun identityCardSubtypeReconfirmationFlowOnDevice() {
        val context = resetReality()
        val app = AppContainer.get(context)
        val id = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "主号码",
                identifierValue = "13900000000",
            ),
        ).node.id

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), id) } }
        compose.waitForIdle()
        scrollUntil(hasText("身份类型：手机号").or(hasText("身份类型：邮箱")))
        compose.onNodeWithText("身份类型：手机号").assertIsDisplayed()

        // §21 UI：点击「改为邮箱」→ 卡片如实更新（refresh 重载）+ identifier 原样保留
        scrollUntil(hasText("改为邮箱"))
        compose.onNodeWithText("改为邮箱").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("身份类型：邮箱")).fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("身份类型：邮箱").assertIsDisplayed()

        val profile = confirmedIdentityAnchorProfile(
            NodeKind.IDENTITY_ANCHOR,
            app.nodes(includeArchived = true).single { it.id == id }.fieldsJson,
        )
        assertEquals(IdentityAnchorSubtype.EMAIL_ADDRESS, profile?.subtype)
        assertEquals("13900000000", profile?.identifier?.value)
        assertTrue(app.dependencies().isEmpty())
    }

    @Test
    fun identityCardIdentifierAddFlowOnDevice() {
        val context = resetReality()
        val id = seedSubtypeOnlyAnchor(context)
        val app = AppContainer.get(context)

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), id) } }
        compose.waitForIdle()
        scrollUntil(hasText("身份类型：手机号"))
        compose.onNodeWithText("身份类型：手机号").assertIsDisplayed()

        // §22 UI：补录输入 + 确认 → 一次性（补录区随 identifier 确认而消失）
        scrollUntil(hasText("确认补录"))
        compose.onNodeWithText("号码").performTextInput("13900000000")
        compose.onNodeWithText("确认补录").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("确认补录")).fetchSemanticsNodes().isEmpty()
        }

        val profile = confirmedIdentityAnchorProfile(
            NodeKind.IDENTITY_ANCHOR,
            app.nodes(includeArchived = true).single { it.id == id }.fieldsJson,
        )
        assertEquals("13900000000", profile?.identifier?.value)

        // 补录区随 identifier 确认而消失（一次性语义）
        compose.onNodeWithText("确认补录").assertDoesNotExist()
    }

    /** §22 性质 1：已确认 identifier 的锚点进入详情时补录区不出现（一次性语义）。 */
    @Test
    fun identityCardIdentifierAddNeverReappearsOnDevice() {
        val context = resetReality()
        val id = seedSubtypeOnlyAnchor(context)
        AppContainer.get(context).setIdentityIdentifier(id, "13900000000")

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), id) } }
        compose.waitForIdle()
        scrollUntil(hasText("身份类型：手机号"))
        compose.onNodeWithText("确认补录").assertDoesNotExist()
    }

    /** §23 重复候选审查：只提示、不合并、不改写原始值、不 bump graphRevision。 */
    @Test
    fun identityCardDuplicateReviewIsReadOnlyOnDevice() {
        val context = resetReality()
        val app = AppContainer.get(context)
        val first = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "主号 A",
                identifierValue = "138 0000 0000",
            ),
        ).node.id
        val duplicate = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "主号 B",
                identifierValue = "13800000000",
            ),
        ).node.id
        app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "别的号码",
                identifierValue = "13900000000",
            ),
        )
        val revisionBefore = app.graphRevision()

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), first) } }
        compose.waitForIdle()
        scrollUntil(hasText("可能重复的身份锚点"))
        compose.onNodeWithText("可能重复的身份锚点").assertIsDisplayed()
        compose.onNodeWithText("系统不会自动合并", substring = true).assertExists()
        compose.onNodeWithText("主号 B", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("别的号码", useUnmergedTree = true).assertDoesNotExist()

        assertEquals(revisionBefore, app.graphRevision())
        assertEquals(3, app.nodes(includeArchived = true).size)
        assertEquals(
            "138 0000 0000",
            confirmedIdentityAnchorProfile(
                NodeKind.IDENTITY_ANCHOR,
                app.nodes(includeArchived = true).single { it.id == first }.fieldsJson,
            )?.identifier?.value,
        )
        assertEquals(
            "13800000000",
            confirmedIdentityAnchorProfile(
                NodeKind.IDENTITY_ANCHOR,
                app.nodes(includeArchived = true).single { it.id == duplicate }.fieldsJson,
            )?.identifier?.value,
        )
    }

    /** §22 性质 1 合法路径：归档旧锚点（不改值）→ 重建新锚点。 */
    @Test
    fun identityRetireRecreateFlowOnDevice() {
        val context = resetReality()
        val app = AppContainer.get(context)
        val oldId = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "旧主号",
                identifierValue = "138 0000 0000",
            ),
        ).node.id

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), oldId) } }
        compose.waitForIdle()
        scrollUntil(hasText("归档对象"))
        compose.onNodeWithText("归档对象").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("恢复对象")).fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("已归档").assertExists()
        compose.onNodeWithText("恢复对象").assertExists()

        // 旧锚点 identifier 原值保真，且从活跃列表移除
        assertEquals("138 0000 0000", confirmedIdentityAnchorProfile(
            NodeKind.IDENTITY_ANCHOR,
            app.nodes(includeArchived = true).single { it.id == oldId }.fieldsJson,
        )?.identifier?.value)
        assertTrue(app.nodes(includeArchived = false).none { it.id == oldId })

        // §17 重建：新锚点成为唯一活跃对象
        val newId = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "新主号",
                identifierValue = "13800000000",
            ),
        ).node.id
        assertEquals(newId, app.nodes(includeArchived = false).single().id)
    }

    /** §17 手动创建身份锚点 UI：显式分类 + 独立确认标识值。 */
    @Test
    fun infrastructureCreateAnchorFormOnDevice() {
        val context = resetReality()
        val app = AppContainer.get(context)
        compose.setContent { PDIGTheme { InfrastructureScreen(rememberNavController()) } }
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("新建身份锚点")).fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("新建身份锚点").performClick()
        compose.onNodeWithText("对象名称").performTextInput("表单主号")
        compose.onNodeWithText("号码").performTextInput("13900000000")
        compose.onNodeWithText("确认创建").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("表单主号")).fetchSemanticsNodes().isNotEmpty()
        }
        val node = app.nodes(includeArchived = false).single { it.name == "表单主号" }
        assertEquals("13900000000", confirmedIdentityAnchorProfile(
            NodeKind.IDENTITY_ANCHOR,
            node.fieldsJson,
        )?.identifier?.value)
    }

    /** §23 × §22：补录 identifier 后重复候选出现（此前比较键为 null，无候选）。 */
    @Test
    fun identityDuplicateAppearsAfterIdentifierAddOnDevice() {
        val context = resetReality()
        val app = AppContainer.get(context)
        app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "主号 甲",
                identifierValue = "138 0000 0000",
            ),
        )
        val subtypeOnly = seedSubtypeOnlyAnchor(context)

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), subtypeOnly) } }
        compose.waitForIdle()
        scrollUntil(hasText("身份类型：手机号"))
        compose.onNodeWithText("可能重复的身份锚点").assertDoesNotExist()

        scrollUntil(hasText("确认补录"))
        compose.onNodeWithText("号码").performTextInput("13800000000")
        compose.onNodeWithText("确认补录").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("可能重复的身份锚点")).fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("系统不会自动合并", substring = true).assertExists()
        compose.onNodeWithText("主号 甲", useUnmergedTree = true).assertExists()
        assertEquals(2, app.nodes(includeArchived = false).size)
    }

    /** §23 × §21：显式修正分类后，候选按新 subtype 重算（identifier 原值保真）。 */
    @Test
    fun identityDuplicateRecomputesAfterSubtypeReconfirmOnDevice() {
        val context = resetReality()
        val app = AppContainer.get(context)
        val phone = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "原始号码",
                identifierValue = "same@example.com",
            ),
        ).node.id
        app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.EMAIL_ADDRESS,
                name = "同值邮箱",
                identifierValue = "same@example.com",
            ),
        )

        compose.setContent { PDIGTheme { NodeDetailScreen(rememberNavController(), phone) } }
        compose.waitForIdle()
        scrollUntil(hasText("身份类型：手机号"))
        compose.onNodeWithText("可能重复的身份锚点").assertDoesNotExist()

        scrollUntil(hasText("改为邮箱"))
        compose.onNodeWithText("改为邮箱").performClick()
        compose.waitUntil(15_000) {
            compose.onAllNodes(hasText("可能重复的身份锚点")).fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText("同值邮箱", useUnmergedTree = true).assertExists()
        assertEquals("same@example.com", confirmedIdentityAnchorProfile(
            NodeKind.IDENTITY_ANCHOR,
            app.nodes(includeArchived = true).single { it.id == phone }.fieldsJson,
        )?.identifier?.value)
    }
}