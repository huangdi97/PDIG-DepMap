package com.pdig.app.data

import com.pdig.conformance.JdbcSqliteDriver
import com.pdig.core.generated.Capability
import com.pdig.core.generated.Criticality
import com.pdig.core.generated.NodeKind
import com.pdig.core.generated.Relation
import com.pdig.core.schema.migrate
import kotlin.test.Test
import kotlin.test.assertEquals

/**
 * criticality 决策更新（PR #93 web 对齐）：用户修正自己对已确认关系的 asserted 强度。
 *
 * §12 语义（GraphRepository.setDependencyCriticality）：
 * - required 只能来自用户显式选择（机器永不产生 required）；
 * - 值真正变化才 bump graphRevision（同值重复设置必须幂等不 bump）；
 * - unknown ↔ required 双向都可由用户显式完成。
 */
class DependencyCriticalityTest {
    @Test
    fun criticalityDecisionUpdateBumpsRevisionOnlyOnChange() {
        val db = JdbcSqliteDriver(":memory:")
        try {
            migrate(db, "2026-01-01T00:00:00.000Z")
            lateinit var proposals: ProposalRepository
            val graph = GraphRepository(db) { proposals.pendingProposals() }
            proposals = ProposalRepository(db, graph)
            val card =
                graph.createManualNode(
                    ManualNodeCreateRequest(NodeKind.PAYMENT_INSTRUMENT, "主卡", last4 = "0001"),
                ).node.id
            val service = graph.createManualNode(ManualNodeCreateRequest(NodeKind.ACCOUNT, "订阅账户")).node.id
            val dep =
                graph.createManualDependency(
                    ManualDependencyCreateRequest(
                        fromNodeId = card,
                        relation = Relation.FUNDING_SOURCE,
                        toNodeId = service,
                        capability = Capability.PAYMENT,
                        required = false,
                    ),
                ).dependency.id

            fun currentCriticality(): String =
                graph.dependencies().single { it.id == dep }.criticality

            val baseline = graph.graphRevision()
            assertEquals(Criticality.UNKNOWN.wire, currentCriticality())

            // unknown → required（用户显式升级）：值生效 + revision +1
            graph.setDependencyCriticality(dep, true)
            assertEquals(Criticality.REQUIRED.wire, currentCriticality())
            assertEquals(baseline + 1, graph.graphRevision())

            // 同值重复设置：幂等，不 bump
            graph.setDependencyCriticality(dep, true)
            assertEquals(Criticality.REQUIRED.wire, currentCriticality())
            assertEquals(baseline + 1, graph.graphRevision())

            // required → unknown（用户显式降级）：双向可用 + revision 再 +1
            graph.setDependencyCriticality(dep, false)
            assertEquals(Criticality.UNKNOWN.wire, currentCriticality())
            assertEquals(baseline + 2, graph.graphRevision())
        } finally {
            db.close()
        }
    }
}