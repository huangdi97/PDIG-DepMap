package com.pdig.app.data

import com.pdig.conformance.JdbcSqliteDriver
import com.pdig.core.domain.IdentityDuplicateNode
import com.pdig.core.domain.confirmedIdentityAnchorProfile
import com.pdig.core.domain.findIdentityDuplicates
import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind
import com.pdig.core.schema.migrate
import com.pdig.core.serialize.exportGraph
import com.pdig.core.serialize.importGraph
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * §22 性质 1「改值 = 退役重建」的 Android 数据层证据：
 * 归档只写 nodes.archived，不改写已确认 identifier、不合并、不自动退休依赖；
 * graphRevision 在状态真正变化时恰好 bump 一次；归档锚点不再参与 §23 重复候选。
 */
class NodeArchiveTest {
    @Test
    fun archiveAndRecreateIdentityAnchorPreservesConfirmedValues() {
        val db = JdbcSqliteDriver(":memory:")
        try {
            migrate(db, "2026-01-01T00:00:00.000Z")
            lateinit var proposals: ProposalRepository
            val graph = GraphRepository(db) { proposals.pendingProposals() }
            proposals = ProposalRepository(db, graph)

            val old = graph.createManualIdentityAnchor(
                ManualIdentityAnchorCreateRequest(
                    subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                    name = "旧主号",
                    identifierValue = "138 0000 0000",
                ),
            ).node.id
            val revCreated = graph.graphRevision()

            // 归档：活跃列表消失，全量列表保留且 identifier 原值保真，revision +1
            graph.setNodeArchived(old, true)
            assertEquals(revCreated + 1, graph.graphRevision())
            assertFalse(graph.nodes(includeArchived = false).any { it.id == old })
            val archivedNode = graph.nodes(includeArchived = true).single { it.id == old }
            assertTrue(archivedNode.archived)
            val oldProfile = confirmedIdentityAnchorProfile(NodeKind.IDENTITY_ANCHOR, archivedNode.fieldsJson)
            assertNotNull(oldProfile)
            assertEquals("138 0000 0000", oldProfile.identifier?.value)

            // 幂等：重复归档不 bump revision
            graph.setNodeArchived(old, true)
            assertEquals(revCreated + 1, graph.graphRevision())

            // 按 §22 合法出路重建新锚点（新 identifier）
            val created = graph.createManualIdentityAnchor(
                ManualIdentityAnchorCreateRequest(
                    subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                    name = "新主号",
                    identifierValue = "13800000000",
                ),
            )
            val revRecreated = graph.graphRevision()
            assertEquals(revCreated + 2, revRecreated)
            assertNotNull(created.node)
            assertEquals(2, graph.nodes(includeArchived = true).size)
            assertEquals(1, graph.nodes(includeArchived = false).size)

            // §23 联动：已归档的旧锚点不是重复候选
            val all = graph.nodes(includeArchived = true).map {
                IdentityDuplicateNode(it.id, it.name, it.kind, it.archived, it.fieldsJson)
            }
            val fresh = all.single { it.id == created.node.id }
            assertEquals(emptyList(), findIdentityDuplicates(fresh, all))

            // 恢复旧锚点：revision +1，两个活跃锚点重新互为 §23 候选
            graph.setNodeArchived(old, false)
            assertEquals(revRecreated + 1, graph.graphRevision())
            val activeAgain = graph.nodes(includeArchived = true).map {
                IdentityDuplicateNode(it.id, it.name, it.kind, it.archived, it.fieldsJson)
            }
            assertEquals(listOf("旧主号"), findIdentityDuplicates(fresh, activeAgain).map { it.name })
        } finally {
            db.close()
        }
    }

    /**
     * §11 备份往返 + §22 性质 1 / §23 性质 4：归档状态经 exportGraph/importGraph 保真，
     * 旧锚点不复活、identifier 原值保真、归档排除在恢复后仍成立。
     */
    @Test
    fun archivedStateSurvivesGraphExportImport() {
        val sourceDb = JdbcSqliteDriver(":memory:")
        try {
            migrate(sourceDb, "2026-01-01T00:00:00.000Z")
            lateinit var sourceProposals: ProposalRepository
            val source = GraphRepository(sourceDb) { sourceProposals.pendingProposals() }
            sourceProposals = ProposalRepository(sourceDb, source)

            val old = source.createManualIdentityAnchor(
                ManualIdentityAnchorCreateRequest(
                    subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                    name = "旧主号",
                    identifierValue = "138 0000 0000",
                ),
            ).node.id
            source.setNodeArchived(old, true)
            val fresh = source.createManualIdentityAnchor(
                ManualIdentityAnchorCreateRequest(
                    subtype = IdentityAnchorSubtype.PHONE_NUMBER,
                    name = "新主号",
                    identifierValue = "13800000000",
                ),
            ).node.id
            val exported = exportGraph(sourceDb).payloadJson

            val targetDb = JdbcSqliteDriver(":memory:")
            try {
                migrate(targetDb, "2026-01-01T00:00:00.000Z")
                lateinit var targetProposals: ProposalRepository
                val target = GraphRepository(targetDb) { targetProposals.pendingProposals() }
                targetProposals = ProposalRepository(targetDb, target)
                importGraph(targetDb, exported)

                assertEquals(2, target.nodes(includeArchived = true).size)
                assertEquals(1, target.nodes(includeArchived = false).size)
                assertEquals(fresh, target.nodes(includeArchived = false).single().id)
                val restoredOld = target.nodes(includeArchived = true).single { it.id == old }
                assertTrue(restoredOld.archived)
                assertEquals(
                    "138 0000 0000",
                    confirmedIdentityAnchorProfile(
                        NodeKind.IDENTITY_ANCHOR,
                        restoredOld.fieldsJson,
                    )?.identifier?.value,
                )
                val all = target.nodes(includeArchived = true).map {
                    IdentityDuplicateNode(it.id, it.name, it.kind, it.archived, it.fieldsJson)
                }
                assertEquals(emptyList(), findIdentityDuplicates(all.single { it.id == fresh }, all))
            } finally {
                targetDb.close()
            }
        } finally {
            sourceDb.close()
        }
    }
}
