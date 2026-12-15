package com.pdig.app.data

import com.pdig.core.db.SqliteDriver
import com.pdig.core.generated.NodeKind
import com.pdig.core.sources.GenericCsvParser
import com.pdig.core.sources.MappingProfile
import com.pdig.core.sources.Observation
import com.pdig.core.sources.OfxParser
import com.pdig.core.sources.WechatParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Instant

/**
 * 导入管道（spec §150：Observation 不落库，只在导入会话内存中）。
 *
 * 落库的是：SourceInstance / ImportSession / Fingerprint / Evidence /
 *           Node（用户在 Node Resolution 步骤显式确认）/ Proposal（待确认）。
 * **绝不**直接写 dependencies —— Proposal ≠ Reality（spec §13）。
 */
class SourceRepository(
    private val driver: SqliteDriver,
    private val graph: GraphRepository,
    private val proposals: ProposalRepository,
    private val discovery: DiscoveryRepository,
) {

    fun sourceInstances(): List<SourceRow> = driver.prepare(
        "SELECT id, label, adapter_id, state, last_ingested_at FROM source_instances ORDER BY created_at",
    ).all().map {
        SourceRow(
            id = it.str("id") ?: "",
            label = it.str("label") ?: "",
            adapterId = it.str("adapter_id") ?: "",
            state = it.str("state") ?: "active",
            lastIngestedAt = it.str("last_ingested_at"),
        )
    }

    // ------------------------------------------------------------------
    // 导入（Observation 仅内存，绝不落库 —— spec §150）
    // ------------------------------------------------------------------

    suspend fun parseFile(bytes: ByteArray, adapterId: String, mapping: MappingProfile?): ParseOutcome =
        withContext(Dispatchers.Default) {
            val result = when (adapterId) {
                "wechat" -> WechatParser.parse(bytes)
                "alipay" -> com.pdig.core.sources.AlipayParser.parse(bytes)
                "generic_csv" -> GenericCsvParser.parse(bytes, mapping)
                "ofx_qfx" -> OfxParser.parse(bytes)
                else -> error("unsupported adapter: $adapterId")
            }
            ParseOutcome(result.observations, result.errors.map { "${it.line}: ${it.reason}" })
        }

    /** 预览：**不写任何库**。Node Resolution 所需的解析结果列在内存里。 */
    fun previewImport(
        observations: List<Observation>,
        errors: List<String>,
        adapterId: String,
        sourceLabel: String,
    ): ImportPreview {
        val eligible = observations.filter { it.isPaymentEvidence() }
        val instruments = eligible.asSequence()
            .map { it.paymentMethodRaw.trim() }
            .filter { it.isNotBlank() }
            .distinct().sorted()
            .map { DetectedParty(it, NodeKind.PAYMENT_INSTRUMENT, nodeIdFor(NodeKind.PAYMENT_INSTRUMENT, it)) }
            .toList()
        val counterparties = eligible.asSequence()
            .map { it.merchantRaw.trim() }
            .filter { it.isNotBlank() }
            .distinct().sorted()
            .map { DetectedParty(it, NodeKind.SERVICE, nodeIdFor(NodeKind.SERVICE, it)) }
            .toList()
        return ImportPreview(observations, errors, adapterId, sourceLabel, instruments, counterparties)
    }

    /**
     * 用户确认后提交：一次事务内完成，失败整体回滚。
     *
     * [existingSourceId] 只在用户明确选择现有 SourceInstance 时使用：
     * - 必须真实存在；
     * - adapter 必须与当前解析结果一致；
     * - label 必须与当前预览来源名一致；
     * - 不允许用一个已有来源 id 偷换成另一种来源类型。
     *
     * 未指定时保持历史行为：按 adapter + label 生成稳定 SourceInstance id。
     */
    fun commitImport(
        preview: ImportPreview,
        existingSourceId: String? = null,
    ): ImportCommitResult {
        val now = Instant.now().toString()
        val existingSource = existingSourceId?.let { id ->
            driver.prepare(
                "SELECT id, adapter_id, label, state FROM source_instances WHERE id = ?",
            ).get(id) ?: error("selected source no longer exists")
        }
        if (existingSource != null) {
            // 同一族即可：库里存 wechat_statement，解析器返回 wechat，是同一种账单。
            require(com.pdig.core.sources.SourceAdapters.sameFamily(existingSource.str("adapter_id"), preview.adapterId)) {
                "selected source adapter does not match parsed file"
            }
            require(existingSource.str("label") == preview.sourceLabel) {
                "selected source label changed before commit"
            }
            require(existingSource.str("state") == "active") {
                "selected source is not active"
            }
        }
        val sourceInstanceId = existingSourceId
            ?: ("src-" + sha256Hex(preview.adapterId + "|" + preview.sourceLabel).take(16))
        val sessionId = "imp-" + sha256Hex(sourceInstanceId + "|" + now).take(16)
        val picks = preview.resolution
        val fresh = mutableListOf<Observation>()
        val resolved = mutableMapOf<Pair<NodeKind, String>, String>()
        var newUnique = 0
        var duplicates = 0
        var nodesCreated = 0
        val keys = linkedMapOf<String, Int>()
        var pending = 0

        driver.transaction {
            if (existingSourceId == null) {
                driver.prepare(
                    """
                    INSERT INTO source_instances
                      (id, adapter_id, adapter_version, source_kind, label, currencies_json, state, created_at, updated_at, last_ingested_at)
                    VALUES (?, ?, 1, 'statement_file', ?, '[]', 'active', ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET last_ingested_at = excluded.last_ingested_at,
                                                  updated_at = excluded.updated_at
                    """.trimIndent(),
                ).run(sourceInstanceId, preview.adapterId, preview.sourceLabel, now, now, now)
            } else {
                driver.prepare(
                    """
                    UPDATE source_instances
                       SET last_ingested_at = ?, updated_at = ?
                     WHERE id = ?
                    """.trimIndent(),
                ).run(now, now, sourceInstanceId)
            }

            driver.prepare(
                """
                INSERT INTO import_sessions
                  (id, source_type, parser_id, parser_version, started_at, raw_count, new_unique_count,
                   duplicate_count, proposal_count, error_count, source_instance_id, adapter_id, adapter_version)
                VALUES (?, ?, ?, 1, ?, ?, 0, 0, 0, ?, ?, ?, 1)
                """.trimIndent(),
            ).run(
                sessionId, preview.adapterId, preview.adapterId, now,
                preview.observations.size, preview.errors.size,
                sourceInstanceId, preview.adapterId,
            )

            fun validate(id: String, kind: NodeKind): String {
                val node = graph.nodeById(id)
                require(node != null && !node.archived && node.kind == kind.wire) { "Invalid import selection" }
                return id
            }
            fun resolve(kind: NodeKind, label: String, selected: String?): String =
                resolved.getOrPut(kind to label) {
                    if (selected != null) return@getOrPut validate(selected, kind)
                    // Explicit new objects must not collide with an existing same-name account.
                    val id = if (picks == null) nodeIdFor(kind, label) else java.util.UUID.randomUUID().toString()
                    nodesCreated += graph.upsertNode(id, kind, label, now)
                    id
                }
            val wallet = picks?.walletId?.let { validate(it, NodeKind.ACCOUNT) }
            for (o in preview.observations) {
                if (picks != null && !picks.includes(o)) continue
                val fp = observationFingerprint(preview.adapterId, o)
                val seen = driver.prepare(
                    """
                    SELECT fingerprint FROM observation_fingerprints
                     WHERE source_instance_id = ? AND fingerprint_version = 1 AND fingerprint = ?
                    """.trimIndent(),
                ).get(sourceInstanceId, fp)
                if (seen != null) {
                    duplicates += 1
                    continue
                }
                newUnique += 1
                driver.prepare(
                    """
                    INSERT INTO observation_fingerprints
                      (fingerprint, source_instance_id, source, fingerprint_version, import_session_id, first_seen_at)
                    VALUES (?, ?, ?, 1, ?, ?)
                    """.trimIndent(),
                ).run(fp, sourceInstanceId, preview.adapterId, sessionId, now)

                val instrument = o.paymentMethodRaw.trim()
                val counterparty = o.merchantRaw.trim()
                if (!o.isPaymentEvidence()) continue
                val card = resolve(NodeKind.PAYMENT_INSTRUMENT, instrument, picks?.instruments?.get(instrument))
                val service = resolve(NodeKind.SERVICE, counterparty, picks?.services?.get(counterparty))
                for (key in paymentProposalKeys(card, service, wallet)) {
                    keys[key] = (keys[key] ?: 0) + 1
                }
                fresh.add(o)
            }

            for ((key, count) in keys) {
                if (proposals.upsertProposal(key, preview.adapterId, sessionId, sourceInstanceId, now, count)) pending++
            }
            // 共享生成引擎（H-16/H-17）：同一事务内为 discovery_candidates / reality_drifts
            // 生成/累计 pending/open 行。只写这两张表，绝不 bump revision、绝不改 Reality。
            discovery.generateFromObservations(fresh, preview.adapterId, sourceInstanceId, now, picks, resolved)
            driver.prepare(
                """
                UPDATE import_sessions
                   SET completed_at = ?, new_unique_count = ?, duplicate_count = ?, proposal_count = ?
                 WHERE id = ?
                """.trimIndent(),
            ).run(now, newUnique, duplicates, pending, sessionId)
        }

        return ImportCommitResult(
            sourceInstanceId = sourceInstanceId,
            importSessionId = sessionId,
            rawCount = preview.observations.size,
            newUniqueCount = newUnique,
            duplicateCount = duplicates,
            nodeCount = nodesCreated,
            proposalCount = pending,
            errorCount = preview.errors.size,
        )
    }
}

/** 跨去重指纹：限定在 (source_instance, fingerprint_version) 作用域内 —— MVP02 § constraints。 */
internal fun observationFingerprint(adapterId: String, o: Observation): String =
    sha256Hex(
        listOf(
            adapterId,
            o.sourceTxnId ?: "",
            o.occurredAt,
            o.amount.toString(),
            o.currency,
            o.merchantRaw,
            o.paymentMethodRaw,
        ).joinToString("|"),
    )
