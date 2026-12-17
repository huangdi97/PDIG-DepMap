package com.pdig.app.data

import com.pdig.conformance.JdbcSqliteDriver
import com.pdig.core.domain.confirmedIdentityAnchorProfile
import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind
import com.pdig.core.schema.migrate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * 身份锚点治理写路径（spec identity-anchor-subtype-v1 §21/§22，与 web worker 同款纪律）。
 *
 * §21 subtype 重确认：分类修正，identifier 独立确认值原样保留（raw 保真，跨 subtype
 * 翻转往返不丢）；§22 identifier 补录 add path：五道 gate，已确认 identifier 不可变。
 * 两个写路径都 fail-closed（写后 re-decode），graphRevision 恰好 bump 一次。
 */
class DependencyIdentityProfileTest {
    private fun newGraph(): Pair<JdbcSqliteDriver, GraphRepository> {
        val db = JdbcSqliteDriver(":memory:")
        migrate(db, "2026-01-01T00:00:00.000Z")
        lateinit var proposals: ProposalRepository
        val graph = GraphRepository(db) { proposals.pendingProposals() }
        proposals = ProposalRepository(db, graph)
        return db to graph
    }

    private fun anchor(
        graph: GraphRepository,
        name: String,
        subtype: IdentityAnchorSubtype,
        identifier: String,
    ): String =
        graph.createManualIdentityAnchor(
            ManualIdentityAnchorCreateRequest(
                name = name,
                subtype = subtype,
                identifierValue = identifier,
            ),
        ).node.id

    @Test
    fun subtypeReconfirmationPreservesIdentifierAndBumpsRevisionOnce() {
        val (db, graph) = newGraph()
        try {
            val id = anchor(graph, "主号码", IdentityAnchorSubtype.PHONE_NUMBER, "13900000000")
            val baseline = graph.graphRevision()

            // §21：分类修正 phone → email；identifier 原样保留（值/依据/时间不变）
            graph.setIdentitySubtype(id, IdentityAnchorSubtype.EMAIL_ADDRESS.wire)
            val node = graph.nodeById(id)!!
            val profile = confirmedIdentityAnchorProfile(NodeKind.IDENTITY_ANCHOR, node.fieldsJson)!!
            assertEquals(IdentityAnchorSubtype.EMAIL_ADDRESS, profile.subtype)
            assertEquals("13900000000", profile.identifier?.value)
            assertEquals(baseline + 1, graph.graphRevision())

            // 跨 subtype 翻转往返（email → phone）：raw 保真，identifier 不丢
            graph.setIdentitySubtype(id, IdentityAnchorSubtype.PHONE_NUMBER.wire)
            val roundTrip =
                confirmedIdentityAnchorProfile(
                    NodeKind.IDENTITY_ANCHOR,
                    graph.nodeById(id)!!.fieldsJson,
                )!!
            assertEquals(IdentityAnchorSubtype.PHONE_NUMBER, roundTrip.subtype)
            assertEquals("13900000000", roundTrip.identifier?.value)
            assertEquals(baseline + 2, graph.graphRevision())
        } finally {
            db.close()
        }
    }

    @Test
    fun identifierAddPathRejectsWhenAlreadyConfirmedAndBumpsOnceOnSuccess() {
        val (db, graph) = newGraph()
        try {
            // 模拟 web 创建的「subtype-only」锚点（跨端恢复可达）：web 的 identifier 是可选的，
            // 其创建的 phone 锚点可以没有 identifier 块。Android 创建通路恒带 identifier，
            // 因此这里直接按跨端恢复后的字节写入 subtype-only profile。
            val id = anchor(graph, "空锚点", IdentityAnchorSubtype.PHONE_NUMBER, "占位")
            db.prepare("UPDATE nodes SET fields_json = ? WHERE id = ?").run(
                """{"identity_anchor_profile":{"version":1,"subtype":"phone_number",""" +
                    """"verification_basis_type":"user_confirmed",""" +
                    """"confirmed_at":"2026-01-01T00:00:00.000Z","evidence_refs":["web:manual-entry"]}}""",
                id,
            )
            val before =
                confirmedIdentityAnchorProfile(
                    NodeKind.IDENTITY_ANCHOR,
                    graph.nodeById(id)!!.fieldsJson,
                )!!
            assertEquals(IdentityAnchorSubtype.PHONE_NUMBER, before.subtype)
            assertNull(before.identifier)
            val baseline = graph.graphRevision()

            // §22 add path：null → confirmed，值生效 + revision +1
            graph.setIdentityIdentifier(id, " 13900000000 ")
            val after =
                confirmedIdentityAnchorProfile(
                    NodeKind.IDENTITY_ANCHOR,
                    graph.nodeById(id)!!.fieldsJson,
                )!!
            assertEquals("13900000000", after.identifier?.value)
            assertEquals(baseline + 1, graph.graphRevision())

            // §22 性质 1：已确认 identifier 不可变 —— 再次补录被拒绝（就地改值禁止）
            val error = assertFailsWith<IllegalArgumentException> {
                graph.setIdentityIdentifier(id, "13911111111")
            }
            assertTrue(error.message!!.contains("immutable"))
            // 拒绝不落盘：值与 revision 都不变
            assertEquals(
                "13900000000",
                confirmedIdentityAnchorProfile(
                    NodeKind.IDENTITY_ANCHOR,
                    graph.nodeById(id)!!.fieldsJson,
                )!!.identifier?.value,
            )
            assertEquals(baseline + 1, graph.graphRevision())
        } finally {
            db.close()
        }
    }

    @Test
    fun writesAreFailClosedAndKindGated() {
        val (db, graph) = newGraph()
        try {
            val card =
                graph.createManualNode(
                    ManualNodeCreateRequest(NodeKind.PAYMENT_INSTRUMENT, "普通卡", last4 = "0001"),
                ).node.id
            // 非 identity_anchor：两个写路径都拒绝
            assertFailsWith<IllegalArgumentException> {
                graph.setIdentitySubtype(card, IdentityAnchorSubtype.PHONE_NUMBER.wire)
            }
            assertFailsWith<IllegalArgumentException> {
                graph.setIdentityIdentifier(card, "13900000000")
            }
            // 非法 subtype：写前拒绝
            val id = anchor(graph, "主号码", IdentityAnchorSubtype.PHONE_NUMBER, "13900000000")
            assertFailsWith<IllegalArgumentException> {
                graph.setIdentitySubtype(id, "not_a_subtype")
            }
        } finally {
            db.close()
        }
    }
}