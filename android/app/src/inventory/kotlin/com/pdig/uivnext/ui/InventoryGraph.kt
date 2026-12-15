package com.pdig.uivnext.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.pdig.app.data.*
import com.pdig.core.domain.*
import com.pdig.core.generated.*
import com.pdig.core.impact.simulateScenario
import com.pdig.uivnext.production.*
import java.time.LocalDate

@Composable
internal fun LabGraph(
    page: String, db: AppContainer, snapshot: VNextProductionSnapshot, nodes: Map<String,VNextProductionObject>,
    labels: Map<String,String>, rows: List<LabRow>, refresh: () -> Unit, message: (String) -> Unit,
) {
    val edges = snapshot.confirmedDependencies.filter { it.truth == VNextProjectionTruth.CONFIRMED }
    if (page == "模拟") {
        LabScenario(db,edges,labels)
        return
    }
    var owner by remember { mutableStateOf("") }
    LabPicker(if (page == "批量绑定") "提供能力的对象" else "查看对象",labels,owner) { owner = it; message("") }
    val source = nodes[owner] ?: return
    val relations = RELATION_DEFINITIONS.filter { NodeKind.fromWire(source.kind) in it.fromKinds }
    if (page == "批量绑定" && relations.isEmpty()) {
        Text("此类对象暂不支持作为来源。")
        return
    }
    key(owner) {
        if (page == "批量绑定") {
            var relation by remember { mutableStateOf(relations.first()) }
            LabTabs(relations.map { productionRelationLabel(it.id.wire) },
                productionRelationLabel(relation.id.wire)) { choice ->
                relation = relations.single { productionRelationLabel(it.id.wire) == choice }
            }
            val rel = relation
            val selected = remember(owner,rel) { mutableStateListOf<String>() }
            val existing = edges.filter { it.fromId == owner && it.relation == rel.id.wire }.map { it.toId }.toSet()
            val targets = nodes.values.filter { it.id != owner && it.id !in existing &&
                NodeKind.fromWire(it.kind) in rel.toKinds }
            Text("逐项确认下列对象正在使用这个来源。关系强度保留为未知，已存在的绑定已排除。")
            if (targets.isEmpty()) Text("暂无可新增的对象")
            targets.groupBy { labels[it.id] }.forEach { (label,matches) ->
                if (matches.size > 1) Text("$label · 请先区分同名对象")
                else {
                    val id = matches.single().id
                    Row(Modifier.fillMaxWidth().clickable {
                        if (!selected.remove(id)) selected.add(id)
                    }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(id in selected,null,Modifier.padding(12.dp))
                        Text(labels.getValue(owner)+" → "+label)
                    }
                }
            }
            Button({
                val total = selected.size
                var saved = 0
                for (target in selected.toList()) {
                    if (runCatching {
                        if (db.dependencies().none { it.from == owner && it.to == target &&
                            it.relation == rel.id.wire && it.state == "active" }) {
                            db.createManualDependency(ManualDependencyCreateRequest(owner,rel.id,target,rel.capability))
                        }
                    }.isSuccess) { selected.remove(target); saved++ }
                }
                message("已确认 $saved / $total 项"+if (saved == total) "" else "，其余项请重新核对")
                refresh()
            },enabled = selected.isNotEmpty()) { Text("确认建立 "+selected.size+" 条关系") }
        } else {
            val related = edges.filter { it.fromId == owner || it.toId == owner }
            val devices = rows.filter { it.type == "sim" && !it.trash && !it.archived(LocalDate.now()) &&
                it["device"].isNotEmpty() }.groupBy { it.owner }.mapValues { it.value.map { r -> r["device"] }.toSet() }
            if (related.isEmpty()) Text("没有已记录的直接关系。可到批量绑定逐项确认。")
            Text("点击任意节点切换中心。箭头从来源指向使用它的对象，路径只表示关联。")
            related.map { it.capability }.distinct().forEach { capability ->
                val scope = edges.filter { it.capability == capability }
                Text(productionCapabilityLabel(capability),style = MaterialTheme.typography.titleMedium)
                val up = labPaths(owner,scope.groupBy({it.toId},{it.fromId}))
                val down = labPaths(owner,scope.groupBy({it.fromId},{it.toId}))
                val paths = up.paths.map { it.reversed() } + down.paths
                val visiblePaths = paths.filter { path -> path.all { it in labels } }
                if (visiblePaths.size != paths.size) Text("包含遮蔽对象的路径已隐藏")
                if (up.incomplete || down.incomplete) Text("存在环或路径过多，仅显示部分结果")
                if (up.paths.size >= 2 && visiblePaths.size == paths.size) {
                    Text(if (up.disjoint(devices)) "有两条路径未见共用节点或已登记设备，仍需核对实际备用条件。"
                        else "上游可能共用来源、设备或信息不全，无法确认独立备用。")
                }
                val render = (visiblePaths + related.filter { it.capability == capability &&
                    it.fromId in labels && it.toId in labels }.map { listOf(it.fromId,it.toId) }).distinct()
                render.forEach { path ->
                    Row(Modifier.horizontalScroll(rememberScrollState()),verticalAlignment = Alignment.CenterVertically) {
                        path.forEachIndexed { i,id ->
                            if (i > 0) {
                                val relation = scope.filter { it.fromId == path[i-1] && it.toId == id }
                                Text("  "+relation.joinToString("/") { productionRelationLabel(it.relation) }+" →  ",
                                    style = MaterialTheme.typography.labelSmall)
                            }
                            FilterChip(id == owner,{ owner = id },{ Text(labels.getValue(id)) })
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LabScenario(db: AppContainer, edges: List<VNextProductionDependency>, labels: Map<String,String>) {
    val selected = remember { mutableStateListOf<ImpactStateKey>() }
    var run by remember { mutableStateOf(false) }
    Text("同时停用哪些能力？",style = MaterialTheme.typography.titleMedium)
    Text("按对象和能力逐项选择。模拟不会停卡、修改绑定或推断其他能力失效。")
    val choices = edges.filter { it.fromId in labels }.mapNotNull { edge ->
        Capability.fromWire(edge.capability)?.let { ImpactStateKey(edge.fromId,it) }
    }.distinct()
    if (choices.isEmpty()) Text("先记录已确认的关系再试。")
    fun label(k: ImpactStateKey) = labels[k.nodeId].orEmpty()+" · "+productionCapabilityLabel(k.capability.wire)
    choices.forEach { k ->
        FilterChip(k in selected, {
            if (!selected.remove(k)) selected.add(k)
            run = false
        },{ Text(label(k)) })
    }
    Button({ run = true },enabled = selected.isNotEmpty()) { Text("模拟同时失效 · "+selected.size+" 项") }
    if (!run) return
    val graph = remember(db,edges) {
        val g = db.loadImpactGraph()
        g.copy(nodeNames = g.nodeNames.mapValues { labels[it.key] ?: "已遮蔽" })
    }
    val initial = selected.toList()
    val result = remember(graph,initial) { simulateScenario(graph,initial) }
    val comparisons = remember(graph,initial) {
        initial.associateWith { item -> simulateScenario(graph,initial-item).targets.associateBy {
            ImpactStateKey(it.nodeId,it.capability)
        } }
    }
    if (result.targets.isEmpty()) Text("本次没有发现下游影响，请核对未记录的关系。")
    result.targets.forEach { target ->
        val k = ImpactStateKey(target.nodeId,target.capability)
        if (k.nodeId !in labels) Text("一项结果已遮蔽")
        else Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp),verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(label(k)+" · "+productionImpactStatusLabel(target.status.wire),
                    style = MaterialTheme.typography.titleSmall)
                Text(target.reasonText)
                initial.filter { it.capability == k.capability }.forEach { item ->
                    val after = comparisons.getValue(item)[k]
                    Text("仅恢复 "+label(item)+" 后 · "+
                        (after?.let { productionImpactStatusLabel(it.status.wire) } ?: "本次不再列为受影响，需实际核对"))
                }
            }
        }
    }
}
