package com.pdig.core.domain

import com.pdig.core.generated.Capability
import com.pdig.core.generated.DependencyState

/**
 * §4.1.1 governed kernel（spec/proposals/infrastructure-findings-vnext.md）：
 * SINGLE_POINT_OF_FAILURE 的路径多重性计算 —— 每个 (to, capability) 恰有 1 条
 * 活跃已确认入边即为 single source。
 *
 * 永久性质（由 conformance `findings-sof` 类目逐条钉住）：
 * 1. retired 边不是活跃路径（既不计入多重性，也不豁免 single source）；
 * 2. DependencyGroup 既不增加也不减少路径 —— 组是路径的已确认组合，不是路径本身；
 *    「组存在即豁免 SOF」是 §4.1 违规（web worker 2026-12-16 修复的偏差）；
 * 3. criticality 不属于 §4.1 —— 关键性未知是 §4.6 的认知类 Finding；
 * 4. capability 逐 (to, capability) 独立计数，不合并。
 */
data class SingleSourceKey(
    val nodeId: String,
    val capability: Capability,
    val sourceEdgeId: String,
)

fun computeSingleSourceKeys(dependencies: List<Dependency>): List<SingleSourceKey> {
    val activeByTarget = linkedMapOf<String, MutableList<Dependency>>()
    for (edge in dependencies) {
        if (edge.state != DependencyState.ACTIVE) continue
        val key = "${edge.to}|${edge.capability.wire}"
        activeByTarget.getOrPut(key) { mutableListOf() }.add(edge)
    }
    return activeByTarget.values
        .filter { it.size == 1 }
        .map { edge ->
            SingleSourceKey(
                nodeId = edge[0].to,
                capability = edge[0].capability,
                sourceEdgeId = edge[0].id,
            )
        }
        .sortedWith(compareBy({ it.nodeId }, { it.capability.wire }, { it.sourceEdgeId }))
}