package com.pdig.app.data

import com.pdig.conformance.JdbcSqliteDriver
import com.pdig.core.generated.NodeKind
import com.pdig.core.schema.migrate
import com.pdig.core.sources.Observation
import com.pdig.core.sources.ObservationDirection
import kotlin.test.*
import org.junit.jupiter.api.Test

class InventoryIntegrationTest {
    @Test fun manualCardAndTwoStatementsAgreeWithoutGuessingFromLastFour() {
        val db = JdbcSqliteDriver(":memory:")
        try {
            migrate(db, "2026-01-01T00:00:00.000Z")
            lateinit var proposals: ProposalRepository
            val graph = GraphRepository(db) { proposals.pendingProposals() }
            proposals = ProposalRepository(db, graph)
            val repo = SourceRepository(db, graph, proposals, DiscoveryRepository(db))
            fun node(kind: NodeKind, label: String) = graph.createManualNode(
                ManualNodeCreateRequest(kind, label, last4 = if (kind == NodeKind.PAYMENT_INSTRUMENT) "0427" else null),
            ).node.id
            val card = node(NodeKind.PAYMENT_INSTRUMENT, "日常卡")
            val other = node(NodeKind.PAYMENT_INSTRUMENT, "差旅卡")
            val wallet = node(NodeKind.ACCOUNT, "工作账户")
            val service = node(NodeKind.SERVICE, "音乐")
            val row = Observation("wechat", "synthetic-a", null, "2026-01-01", "音乐", "", 1.0,
                "CNY", ObservationDirection.OUT, "甲行(0427)", "支付成功", "")
            val selection = ImportResolution(mapOf(row.paymentMethodRaw to card), mapOf("音乐" to service), wallet)
            val preview = repo.previewImport(listOf(row, row.copy(status = "退款", sourceTxnId = "synthetic-b")),
                emptyList(), "wechat", "测试来源").copy(resolution = selection)
            val original = graph.graphRevision()
            assertEquals(0, repo.commitImport(preview.copy(resolution = selection.copy(services = emptyMap()))).newUniqueCount)
            assertFailsWith<IllegalArgumentException> {
                repo.commitImport(preview.copy(resolution = selection.copy(walletId = other)))
            }
            val imported = repo.commitImport(preview)
            assertEquals(2, imported.proposalCount)
            assertEquals(1, imported.newUniqueCount)
            assertEquals(1, repo.commitImport(preview).duplicateCount)
            assertEquals(original, graph.graphRevision())
            assertTrue(graph.dependencies().isEmpty())
            val second = row.copy(source = "alipay", paymentMethodRaw = "甲行储蓄卡", status = "交易成功")
            repo.commitImport(repo.previewImport(listOf(second), emptyList(), "alipay", "第二来源")
                .copy(resolution = selection.copy(instruments = mapOf(second.paymentMethodRaw to card), walletId = null)))
            assertEquals(4, graph.nodes().size)
            val pending = proposals.pendingProposals()
            assertEquals(setOf(card to wallet, wallet to service, card to service), pending.map { it.from to it.to }.toSet())
            assertTrue(pending.all { it.observationCount == 1 })
            pending.forEach { proposals.acceptProposal(it.id) }
            assertEquals(3, graph.dependencies().size)
            assertTrue(graph.dependencies().all { it.criticality == "unknown" && it.from != other })
            val plans = PlanRepository(db, graph, proposals)
            for (scenario in listOf("close_payment_instrument", "expiring_payment_card", "replace_payment_card")) {
                val id = plans.createPlanForScenario(ScenarioPlanRequest(scenario, card))
                assertEquals(scenario, plans.plans().single { it.id == id }.scenario)
            }
        } finally {
            db.close()
        }
    }
}
