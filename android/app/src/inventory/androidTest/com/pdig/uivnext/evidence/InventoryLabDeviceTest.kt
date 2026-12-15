package com.pdig.uivnext.evidence

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.data.*
import com.pdig.app.platform.AndroidSqliteDriver
import com.pdig.core.generated.*
import com.pdig.core.schema.migrate
import com.pdig.uivnext.production.createProductionVNextSession
import com.pdig.uivnext.ui.*
import java.io.File
import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class InventoryLabDeviceTest {
    @get:Rule val compose = createComposeRule()
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext

    @Test fun encryptedAnonymousDatesCanRescheduleAndCancel() {
        assertEquals("com.pdig.app.inventory",context.packageName)
        val alarms = LabAlarms(context)
        try {
            alarms.save(listOf(LocalDate.now().plusDays(3)))
            LabAlarms(context).dispatch()
            assertTrue(alarms.enabled)
            val storage = context.getSharedPreferences("inventory_schedule",0)
            assertFalse(storage.getString("days","")!!.contains(LocalDate.now().year.toString()+"-"))
        } finally { alarms.stop() }
        assertFalse(alarms.enabled)
    }

    @Test fun addArchiveRestoreAndBatchThenSimulate() {
        val path = File(context.cacheDir,"lab-"+System.nanoTime()+".db")
        val driver = AndroidSqliteDriver.open(path,"synthetic-lab")
        try {
            migrate(driver,"2026-01-01T00:00:00.000Z")
            val db = AppContainer.forDriver(driver)
            val card = db.createManualNode(ManualNodeCreateRequest(NodeKind.PAYMENT_INSTRUMENT,"测试卡")).node.id
            db.createManualNode(ManualNodeCreateRequest(NodeKind.SERVICE,"月刊"))
            val session = createProductionVNextSession(db)
            val app = session.appState
            app.privacyMask = false
            compose.setContent {
                MaterialTheme {
                    app.realityRefreshVersion
                    inventoryExtension!!.entry(session,session.dataSource.productionSnapshot()!!,db)
                }
            }
            fun click(label: String) {
                val node = compose.onNodeWithText(label)
                node.performScrollTo().performClick()
                compose.waitForIdle()
            }
            compose.onNodeWithText("号卡实验室").performClick()
            click("订阅")
            click("扣款卡 · 请选择")
            click("测试卡")
            compose.onNodeWithTag("lab.name").performScrollTo().performTextInput("月刊")
            compose.onNodeWithTag("lab.amount").performScrollTo().performTextInput("9.99")
            compose.onNodeWithText("每月").assertIsSelected()
            click("确认保存")
            val lab = db.inventoryLab(context.assets.open("inventory.json").bufferedReader().use { it.readText() })
            assertEquals(card,lab.list().single().owner)
            assertEquals("每月",lab.list().single()["cycle"])
            assertEquals("9.99",lab.list().single()["amount"])
            click("移除")
            assertTrue(lab.list().single().trash)
            click("回收站")
            click("恢复")
            assertFalse(lab.list().single().trash)
            click("费用")
            compose.onNodeWithText("测试卡  ·  CNY 9.99").assertExists()
            click("批量绑定")
            click("提供能力的对象 · 请选择")
            click("测试卡")
            click(productionRelationLabel("merchant_agreement"))
            click("测试卡 → 月刊")
            click("确认建立 1 条关系")
            assertEquals("unknown",db.dependencies().single().criticality)
            click("关系图")
            click("查看对象 · 请选择")
            click("测试卡")
            click("月刊")
            compose.onNodeWithText("查看对象 · 月刊").assertExists()
            click("模拟")
            click("测试卡 · "+productionCapabilityLabel("payment"))
            click("模拟同时失效 · 1 项")
            compose.onNodeWithText("仅恢复",substring = true).assertExists()
        } finally {
            driver.close()
            path.delete()
        }
    }
}
