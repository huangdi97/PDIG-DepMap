package com.pdig.uivnext.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.data.AppContainer
import com.pdig.app.data.ManualNodeCreateRequest
import com.pdig.app.platform.AndroidSqliteDriver
import com.pdig.core.generated.NodeKind
import com.pdig.core.schema.migrate
import com.pdig.uivnext.production.createProductionVNextSession
import com.pdig.uivnext.ui.*
import java.io.File
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class CardInventoryDeviceTest {
    @get:Rule val compose = createComposeRule()

    @Test fun changingDestinationClearsRequiredAndPreservesOrigin() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val path = File(context.cacheDir, "inventory-${System.nanoTime()}.db")
        val driver = AndroidSqliteDriver.open(path, "synthetic-ui")
        try {
            migrate(driver, "2026-01-01T00:00:00.000Z")
            val app = AppContainer.forDriver(driver)
            val card = app.createManualNode(ManualNodeCreateRequest(NodeKind.PAYMENT_INSTRUMENT, "卡片")).node.id
            val first = app.createManualNode(ManualNodeCreateRequest(NodeKind.SERVICE, "音乐")).node.id
            val second = app.createManualNode(ManualNodeCreateRequest(NodeKind.SERVICE, "视频")).node.id
            val session = createProductionVNextSession(app)
            session.appState.privacyMask = false
            session.appState.recordRelationship(card)
            compose.setContent { MaterialTheme { ProductionManualRelationshipScreen(session) } }
            fun click(matcher: SemanticsMatcher) {
                compose.onNodeWithTag("pdig.production-vnext.manual-relationship")
                    .performScrollToNode(matcher)
                compose.onNode(matcher).performClick()
                compose.waitForIdle()
            }
            val prefix = "pdig.production-vnext.manual-relation."
            click(hasTestTag(prefix + "relation.merchant_agreement"))
            click(hasTestTag(prefix + "to." + first))
            click(hasText("已确认必需"))
            click(hasTestTag(prefix + "to." + second))
            click(hasTestTag(prefix + "save"))
            val edge = app.dependencies().single()
            assertEquals(card, edge.from)
            assertEquals(second, edge.to)
            assertEquals("unknown", edge.criticality)
        } finally {
            driver.close()
            path.delete()
        }
    }

    @Test fun batchSelectionSavesOnlyExplicitObjects() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val path = File(context.cacheDir, "inventory-${System.nanoTime()}.db")
        val driver = AndroidSqliteDriver.open(path, "synthetic-batch")
        try {
            migrate(driver, "2026-01-01T00:00:00.000Z")
            val app = AppContainer.forDriver(driver)
            val session = createProductionVNextSession(app)
            session.appState.privacyMask = false
            compose.setContent { MaterialTheme { BatchInventory(session, "account") } }
            compose.onNodeWithTag("inventory.batch").performClick()
            compose.onNodeWithText("微信").performClick()
            compose.onNodeWithText("支付宝").performClick()
            compose.onNodeWithText("确认新建 2 项 · 不建立关系").performClick()
            compose.waitForIdle()
            assertEquals(setOf("微信", "支付宝"), app.nodes().map { it.name }.toSet())
            assertTrue(app.dependencies().isEmpty())
        } finally {
            driver.close()
            path.delete()
        }
    }
}
