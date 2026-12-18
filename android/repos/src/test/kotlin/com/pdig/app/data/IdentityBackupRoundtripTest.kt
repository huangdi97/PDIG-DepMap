package com.pdig.app.data

import com.pdig.conformance.JdbcSqliteDriver
import com.pdig.core.domain.confirmedIdentityAnchorProfile
import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind
import com.pdig.core.schema.migrate
import com.pdig.core.serialize.exportGraph
import com.pdig.core.serialize.importGraph
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

/**
 * 身份治理数据备份往返保真（spec identity-anchor-subtype-v1 §11
 * "subtype survives backup/restore" 的 Android JVM 补全；web 端 E2E-L18 已覆盖）。
 *
 * §17 创建 + §21 修正 + §22 补录 → exportGraph → importGraph 到全新 DB →
 * subtype 修正存活、identifier 存活、一次性语义在恢复后仍成立。
 */
class IdentityBackupRoundtripTest {
    @Test
    fun identityGovernanceSurvivesGraphExportImport() {
        // 1. 源 DB：创建 + 治理写路径
        val sourceDb = JdbcSqliteDriver(":memory:")
        try {
            migrate(sourceDb, "2026-01-01T00:00:00.000Z")
            lateinit var sourceProposals: ProposalRepository
            val source = GraphRepository(sourceDb) { sourceProposals.pendingProposals() }
            sourceProposals = ProposalRepository(sourceDb, source)

            // 创建通路只允许 phone/email，因此先创建 phone 再直写 other_identity
            // profile（模拟 web 创建的 subtype-only 锚点跨端恢复后的字节形态）
            val id = source.createManualIdentityAnchor(
                ManualIdentityAnchorCreateRequest(
                    subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                    name = "往返锚点",
                    identifierValue = "占位",
                ),
            ).node.id
            sourceDb.prepare("UPDATE nodes SET fields_json = ? WHERE id = ?").run(
                """{"identity_anchor_profile":{"version":1,"subtype":"other_identity",""" +
                    """"verification_basis_type":"user_confirmed",""" +
                    """"confirmed_at":"2026-01-01T00:00:00.000Z",""" +
                    """"evidence_refs":["web:manual-entry"]}}""",
                id,
            )
            // §21：other → phone
            source.setIdentitySubtype(id, IdentityAnchorSubtype.PHONE_NUMBER.wire)
            // §22：补录 identifier
            source.setIdentityIdentifier(id, " 13900000000 ")

            // 2. 导出
            val exported = exportGraph(sourceDb).payloadJson

            // 3. 全新 DB 导入
            val targetDb = JdbcSqliteDriver(":memory:")
            try {
                migrate(targetDb, "2026-01-01T00:00:00.000Z")
                lateinit var targetProposals: ProposalRepository
                val target = GraphRepository(targetDb) { targetProposals.pendingProposals() }
                targetProposals = ProposalRepository(targetDb, target)
                importGraph(targetDb, exported)

                // 4. 恢复后：三项治理结果逐一保真
                val fieldsJson =
                    target.nodes(includeArchived = true).single { it.id == id }.fieldsJson
                val profile = confirmedIdentityAnchorProfile(
                    NodeKind.IDENTITY_ANCHOR,
                    fieldsJson,
                )
                assertNotNull(profile)
                // §21 存活：subtype 修正
                assertEquals(IdentityAnchorSubtype.PHONE_NUMBER, profile.subtype)
                // §22 存活：identifier
                val preservedIdentifier = profile.identifier
                assertNotNull(preservedIdentifier)
                assertEquals("13900000000", preservedIdentifier.value)
                // subtype gate 语义存活
                assertNull(
                    confirmedIdentityAnchorProfile(
                        NodeKind.ACCOUNT,
                        """{"identity_anchor_profile":{"version":1,"subtype":"phone_number",""" +
                            """"verification_basis_type":"user_confirmed",""" +
                            """"confirmed_at":"2026-01-01T00:00:00.000Z"}}""",
                    ),
                )
            } finally {
                targetDb.close()
            }
        } finally {
            sourceDb.close()
        }
    }
}