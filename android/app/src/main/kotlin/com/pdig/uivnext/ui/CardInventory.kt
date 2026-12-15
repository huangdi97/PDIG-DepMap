package com.pdig.uivnext.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.pdig.core.generated.ChangePlanWorkflowState
import com.pdig.uivnext.model.VScreen
import com.pdig.uivnext.production.*
import com.pdig.uivnext.theme.PdigV2Colors

internal fun isOngoingPlan(state: String): Boolean =
    when (ChangePlanWorkflowState.fromWire(state)) {
        null, ChangePlanWorkflowState.COMPLETED, ChangePlanWorkflowState.CANCELLED -> false
        else -> true
    }

/** Bounded lookup, not an Impact traversal. Only confirmed payment paths are listed. */
internal fun paymentRoutes(
    id: String, edges: List<VNextProductionDependency>, accounts: Set<String>,
): List<List<String>> {
    val payment = edges.filter { it.truth == VNextProjectionTruth.CONFIRMED && it.capability == "payment" }
    val sources = payment.filter { it.relation == "funding_source" }.groupBy { it.toId }
    val paths = mutableSetOf<List<String>>()
    payment.filter { it.relation == "merchant_agreement" }.forEach { binding ->
        val funding = sources[binding.fromId].orEmpty()
        // A non-account intermediary cannot establish a wallet route. Keep its own
        // merchant agreement visible unless it loops straight back to the source.
        val viaAccount = binding.fromId in accounts && funding.isNotEmpty()
        if (!viaAccount && binding.fromId != binding.toId && funding.none { it.fromId == binding.toId } &&
            (id == binding.fromId || id == binding.toId)) {
            paths.add(listOf(binding.fromId, binding.toId))
        }
        if (!viaAccount) return@forEach
        for (edge in funding) {
            val path = listOf(edge.fromId, binding.fromId, binding.toId)
            if (id in path && path.distinct().size == 3) paths.add(path)
        }
    }
    return paths.sortedBy { it.size }
}

internal fun VAppState.canIdentify(id: String) = !privacyMask &&
    savedPresentationProfile("card", id)?.maskSensitive != true &&
    savedPresentationProfile("phoneNumber", id)?.maskSensitive != true

internal fun VNextProductionObject.pickerLabel(app: VAppState): String {
    if (!app.canIdentify(id)) return "已遮蔽"
    val phone = surfaceKind == VNextProductionSurfaceKind.PHONE_IDENTITY
    return listOfNotNull(
        if (phone) app.numberDisplayNameForScreen(id, name) else name,
        issuer, last4?.takeIf { it.length == 4 }?.let { "尾号 $it" },
        if (phone) identityIdentifierValue?.takeLast(4)?.let { "尾号 $it" } else null,
    ).distinct().joinToString(" · ")
}

private fun VAppState.visit(item: VNextProductionObject) {
    when (item.surfaceKind) {
        VNextProductionSurfaceKind.PAYMENT_ASSET -> openCard(item.id)
        VNextProductionSurfaceKind.PHONE_IDENTITY -> openNumber(item.id)
        VNextProductionSurfaceKind.ACCOUNT -> openSecondaryObject(VScreen.ACCOUNT_DETAIL, item.id)
        VNextProductionSurfaceKind.SERVICE -> openSecondaryObject(VScreen.SERVICE_DETAIL, item.id)
        VNextProductionSurfaceKind.EMAIL_IDENTITY -> openSecondaryObject(VScreen.EMAIL_DETAIL, item.id)
        VNextProductionSurfaceKind.DEVICE -> openSecondaryObject(VScreen.DEVICE_DETAIL, item.id)
        else -> navigate(VScreen.INFRASTRUCTURE)
    }
}

@Composable
internal fun InventoryLinks(
    app: VAppState, snapshot: VNextProductionSnapshot, item: VNextProductionObject,
) {
    val nodes = snapshot.objects.associateBy { it.id }
    val paths = paymentRoutes(item.id, snapshot.confirmedDependencies,
        nodes.values.filter { it.kind == "account" }.mapTo(mutableSetOf()) { it.id })
    val peers = snapshot.confirmedDependencies.filter {
        it.capability != "payment" && (it.fromId == item.id || it.toId == item.id)
    }
    var expanded by remember(item.id) { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onClick = { expanded = !expanded }) {
                Text(if (expanded) "收起关联" else "查绑定与付款路径")
            }
            TextButton(enabled = app.canIdentify(item.id), onClick = { app.recordRelationship(item.id) }) {
                Text("添加关系")
            }
        }
        if (!expanded) return@Column
        if (!app.canIdentify(item.id)) {
            Text("已遮蔽，请先核对对象。")
            return@Column
        }
        val funding = snapshot.confirmedDependencies.filter {
            it.relation == "funding_source" && it.capability == "payment" &&
                (it.fromId == item.id || it.toId == item.id)
        }
        if (paths.isEmpty() && peers.isEmpty() && funding.isEmpty()) Text("尚未记录可查询的路径。")
        for (edge in peers + funding) {
            val outgoing = edge.fromId == item.id
            val peer = nodes[if (outgoing) edge.toId else edge.fromId] ?: continue
            ProductionFactCard(
                title = peer.pickerLabel(app),
                subtitle = (if (outgoing) "用于对方的" else "本项使用对方的") + productionRelationLabel(edge.relation),
                meta = productionCriticalityLabel(edge.criticality),
                onClick = { app.visit(peer) },
            )
        }
        if (paths.isNotEmpty()) {
            val services = paths.map { it.last() }.distinct().size
            Text("已记录 $services 个扣款对象 · ${paths.size} 条路径", color = PdigV2Colors.TextPrimary)
            Text("按扣款入口核对。是否需要更改，以变更分析为准。", style = MaterialTheme.typography.bodySmall)
            paths.groupBy { it[it.lastIndex - 1] }.forEach { (gate, routes) ->
                val via = nodes[gate] ?: return@forEach
                Text(via.pickerLabel(app), style = MaterialTheme.typography.titleSmall)
                routes.forEach route@{ path ->
                    val target = nodes[if (item.id == path.last()) path.first() else path.last()] ?: return@route
                    ProductionFactCard(
                        title = target.pickerLabel(app),
                        subtitle = path.joinToString(" → ") { nodes[it]?.pickerLabel(app) ?: "对象不可用" },
                        meta = if (path.size == 3) "经账户付款 · 逐项核对协议" else "直接记录的支付绑定",
                        onClick = { app.visit(target) },
                    )
                }
            }
        }
    }
}

@Composable
internal fun InventoryAgenda(app: VAppState, snapshot: VNextProductionSnapshot) {
    val upcoming = snapshot.objects.flatMap { node ->
        node.maintenanceOccurrences.map { node to it }
    }.sortedBy { it.second.dueDate ?: "9999" }
    if (upcoming.isEmpty()) return
    var expanded by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<String?>(null) }
    val groups = upcoming.map { it.second.scheduleKind }.distinct()
    ProductionFactCard("号卡日程 · ${upcoming.size} 项",
        "最近日期 · " + (upcoming.first().second.dueDate ?: "待核对"),
        if (expanded) "收起日程" else "按日期查看保号、续费与用卡事项", { expanded = !expanded })
    if (!expanded) return
    (listOf<String?>(null) + groups).chunked(3).forEach { row ->
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            row.forEach { kind ->
                FilterChip(selected == kind, { selected = kind }, {
                    Text(kind?.let(::productionMaintenanceScheduleTitle) ?: "全部")
                })
            }
        }
    }
    upcoming.filter { selected == null || selected == it.second.scheduleKind }.forEach { (node, date) ->
        ProductionFactCard(node.pickerLabel(app), productionMaintenanceScheduleTitle(date.scheduleKind),
            date.dueDate ?: "待核对日期", { app.visit(node) })
    }
}

private val secretPattern = Regex("""(?:\d[ -]*){11,}|密码|密钥|验证码|password|token=|cvv|https?://""", RegexOption.IGNORE_CASE)

internal fun inventoryNames(input: String): List<String> =
    input.lineSequence().map { it.trim() }.filter {
        it.length in 1..48 && !secretPattern.containsMatchIn(it) && it.none(Char::isISOControl)
    }.distinct().take(50).toList()

@Composable
internal fun BatchInventory(session: ProductionVNextSession, kind: String) {
    val gateway = session.authorities?.manualEstablish ?: return
    val app = session.appState
    if (kind !in listOf("account", "service")) return
    if (app.privacyMask) {
        TextButton(onClick = { app.navigate(VScreen.SETTINGS) }) {
            Text("批量盘点需核对名称，前往设置查看遮蔽选项")
        }
        return
    }
    var show by remember(kind) { mutableStateOf(false) }
    var names by remember(kind) { mutableStateOf("") }
    var saved by remember(kind) { mutableStateOf<List<ManualEstablishResultView>>(emptyList()) }
    var failed by remember(kind) { mutableStateOf(false) }
    val suggestions = if (kind == "account")
        listOf("微信", "支付宝", "Apple 账户", "Google", "PayPal", "Microsoft", "淘宝", "京东")
    else listOf("腾讯视频", "爱奇艺", "优酷", "哔哩哔哩", "QQ 音乐", "网易云音乐", "百度网盘", "iCloud+", "美团", "滴滴出行", "京东 PLUS", "淘宝 88VIP")
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        OutlinedButton({ show = !show }, Modifier.fillMaxWidth().testTag("inventory.batch")) {
            Text(if (show) "收起批量盘点" else "批量盘点 · ${productionObjectKindLabel(kind)}")
        }
        if (!show) return@Column
        val choices = inventoryNames(names)
        val known = session.dataSource.productionSnapshot()?.objects.orEmpty()
            .filter { it.kind == kind }.map { it.name }.toSet() + saved.map { it.name }
        suggestions.chunked(3).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                row.forEach { label ->
                    FilterChip(label in choices, {
                        names = if (label in choices) names.lines().filterNot { it.trim() == label }.joinToString("\n")
                            else (names.trimEnd() + "\n" + label).trimStart()
                    }, { Text(label) }, modifier = Modifier.weight(1f), enabled = label !in known)
                }
            }
        }
        OutlinedTextField(names, { names = it.take(2500) }, Modifier.fillMaxWidth(),
            label = { Text("每行一个名称，可编辑昵称") }, minLines = 2, maxLines = 6)
        val fresh = choices.filterNot { it in known }
        Text("同平台可写成「微信 · 工作」「微信 · 个人」。仅填名称，无需账号密码。最多 50 项。",
            style = MaterialTheme.typography.bodySmall)
        if (names.lines().count { it.isNotBlank() } > fresh.size) {
            Text("已排除同名、重复、过长、超限或含敏感信息的行。")
        }
        if (fresh.isNotEmpty()) Text(fresh.joinToString("、"))
        Button({
            if (!app.privacyMask) {
                failed = false
                for (name in fresh) {
                    try {
                        saved = saved + gateway.create(ManualEstablishInput(kind, name))
                    } catch (_: Exception) {
                        failed = true
                        break
                    }
                }
                names = fresh.filterNot { label -> saved.any { it.name == label } }.joinToString("\n")
            }
        }, enabled = fresh.isNotEmpty()) { Text("确认新建 ${fresh.size} 项 · 不建立关系") }
        if (failed) Text("部分未写入，请核对保留的名称后重试。")
        saved.forEach { node ->
            TextButton({ app.recordRelationship(node.objectId) }) { Text("已保存 · ${node.name} · 继续记录关系") }
        }
    }
}
