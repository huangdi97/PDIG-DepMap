package com.pdig.app.evidence

import android.content.Context
import com.pdig.app.platform.AndroidSqliteDriver
import com.pdig.app.security.DatabaseKeyStore
import com.pdig.core.schema.migrate
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.data.AppContainer
import com.pdig.app.data.ManualIdentityAnchorCreateRequest
import com.pdig.core.domain.confirmedIdentityAnchorProfile
import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 身份锚点治理写路径的**设备面**验证（spec identity-anchor-subtype-v1 §21/§22）：
 * 在真实 Android SQLite（设备/模拟器）上验证 §21 分类修正（identifier 原样保留 +
 * revision 恰好一次）与 §22 性质 1（已确认 identifier 不可变 —— 就地改值 REJECT 且
 * 不落盘不 bump）。JVM 侧同语义由 :repos:test 覆盖；本测试补设备 SQLite 执行面。
 */
@RunWith(AndroidJUnit4::class)
class IdentityGovernanceDeviceTest {
    private fun ctx(): Context = InstrumentationRegistry.getInstrumentation().targetContext
    private fun app(): AppContainer = AppContainer.get(ctx())

    private fun profileOf(app: AppContainer, id: String) =
        confirmedIdentityAnchorProfile(
            NodeKind.IDENTITY_ANCHOR,
            app.nodes(includeArchived = true).single { it.id == id }.fieldsJson,
        )

    @Test
    fun identitySubtypeReconfirmationOnDevicePreservesIdentifier() {
        val app = app()
        val id = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "设备面验证号码",
                identifierValue = "13900000000",
            ),
        ).node.id
        val baseline = app.graphRevision()

        // §21：分类修正 phone → email；identifier 原样保留；revision 恰好 +1
        app.setIdentitySubtype(id, IdentityAnchorSubtype.EMAIL_ADDRESS.wire)
        val after = profileOf(app, id)!!
        assertEquals(IdentityAnchorSubtype.EMAIL_ADDRESS, after.subtype)
        assertEquals("13900000000", after.identifier?.value)
        assertEquals(app.graphRevision(), baseline + 1)

        // 往返：email → phone，raw 保真不丢值
        app.setIdentitySubtype(id, IdentityAnchorSubtype.PHONE_NUMBER.wire)
        val roundTrip = profileOf(app, id)!!
        assertEquals(IdentityAnchorSubtype.PHONE_NUMBER, roundTrip.subtype)
        assertEquals("13900000000", roundTrip.identifier?.value)
        assertEquals(app.graphRevision(), baseline + 2)
    }

    @Test
    fun identifierAddPathOnDeviceForWebCreatedSubtypeOnlyAnchor() {
        val context = ctx()
        val dbFile = java.io.File(context.filesDir, "pdig-identity-addpath-test.db")
            .apply { if (exists()) delete() }
        val driver = AndroidSqliteDriver.open(dbFile, DatabaseKeyStore.passphrase(context))
        migrate(driver, "2026-01-01T00:00:00.000Z")
        val app = AppContainer.forDriver(driver)
        try {
            val id = app.createManualIdentityAnchor(
                ManualIdentityAnchorCreateRequest(
                    subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                    name = "跨端 subtype-only 锚点",
                    identifierValue = "占位",
                ),
            ).node.id
            // 模拟 web 创建的「subtype-only」锚点（跨端恢复可达）：直接写无 identifier 块
            // 的 profile（web 的 identifier 可选，留空 = 暂未记录）。
            val subtypeOnly =
                """{"identity_anchor_profile":{"version":1,"subtype":"phone_number",""" +
                    """"verification_basis_type":"user_confirmed",""" +
                    """"confirmed_at":"2026-01-01T00:00:00.000Z",""" +
                    """"evidence_refs":["web:manual-entry"]}}"""
            driver.prepare("UPDATE nodes SET fields_json = ? WHERE id = ?").run(subtypeOnly, id)
            val baseline = app.graphRevision()

            // §22 add path：null → confirmed（trim 生效），revision 恰好一次
            app.setIdentityIdentifier(id, " 13900000000 ")
            val after = profileOf(app, id)!!
            assertEquals("13900000000", after.identifier?.value)
            assertEquals(app.graphRevision(), baseline + 1)

            // §22 性质 1：已确认 identifier 不可变 —— 再次补录 REJECT 且不落盘不 bump
            val error = runCatching {
                app.setIdentityIdentifier(id, "13911111111")
            }.exceptionOrNull()
            assertTrue(error != null && error.message!!.contains("immutable"))
            val unchanged = profileOf(app, id)!!
            assertEquals("13900000000", unchanged.identifier?.value)
            assertEquals(app.graphRevision(), baseline + 1)
        } finally {
            driver.close()
            dbFile.delete()
        }
    }

    @Test
    fun confirmedIdentifierIsImmutableOnDevice() {
        val app = app()
        val id = app.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                name = "设备面不可变验证",
                identifierValue = "13900000001",
            ),
        ).node.id
        val baseline = app.graphRevision()

        // §22 性质 1：已确认 identifier 不可变 —— 就地改值 REJECT 且不落盘不 bump
        val error = runCatching {
            app.setIdentityIdentifier(id, "13911111111")
        }.exceptionOrNull()
        assertTrue(error != null && error.message!!.contains("immutable"))
        assertEquals("13900000001", profileOf(app, id)!!.identifier?.value)
        assertEquals(app.graphRevision(), baseline)
    }
}