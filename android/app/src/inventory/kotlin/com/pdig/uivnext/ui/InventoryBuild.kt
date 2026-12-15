package com.pdig.uivnext.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.*
import com.pdig.app.data.*
import com.pdig.core.generated.NodeKind
import com.pdig.uivnext.model.VScreen
import com.pdig.uivnext.production.*
import java.time.*
import kotlin.math.roundToInt

internal val inventoryExtension: InventoryExtension? =
    if (com.pdig.app.BuildConfig.DEBUG) Lab else null

private object Lab : InventoryExtension {
    override fun clear(context: android.content.Context) = LabAlarms(context).stop()
    @Composable private fun repository(container: AppContainer): InventoryLabRepository {
        val context = LocalContext.current
        return remember(container) {
            container.inventoryLab(context.assets.open("inventory.json").bufferedReader().use { it.readText() })
        }
    }

    @Composable override fun aliases(container: AppContainer): Map<String,List<String>> {
        val repo = repository(container)
        return remember(repo,container.graphRevision()) {
            runCatching { repo.list().filter { !it.trash && it.type == "alias" }
                .groupBy({ it.owner },{ it["name"] }) }.getOrDefault(emptyMap())
        }
    }

    @Composable override fun sync(container: AppContainer, snapshot: VNextProductionSnapshot, version: Int) {
        val context = LocalContext.current.applicationContext
        val repo = repository(container)
        LaunchedEffect(container, version, snapshot.revision, LocalDate.now()) {
            val alarms = LabAlarms(context)
            if (alarms.enabled) runCatching {
                alarms.save(reminderDays(repo,repo.list(),LocalDate.now()))
            }.onFailure { context.getSharedPreferences("inventory_schedule",0).edit().putBoolean("failed",true).apply() }
        }
    }

    @Composable override fun entry(session: ProductionVNextSession, snapshot: VNextProductionSnapshot, container: AppContainer) {
        val app = session.appState
        val repo = repository(container)
        var open by remember { mutableStateOf(false) }
        ProductionFactCard("号卡实验室", "SIM 与套餐 · 订阅 · 关系图 · 提醒",
            if (app.privacyMask) "先到偏好关闭遮蔽" else "独立测试版", {
                if (app.privacyMask) app.navigate(VScreen.SETTINGS) else open = true
            })
        if (!open || app.privacyMask) return
        Dialog({ open = false },properties = DialogProperties(usePlatformDefaultWidth = false,
            securePolicy = SecureFlagPolicy.SecureOn)) {
            Surface(Modifier.fillMaxSize()) {
                Column(Modifier.safeDrawingPadding().imePadding().padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
                        Text("号卡实验室",Modifier.weight(1f),style = MaterialTheme.typography.titleLarge)
                        TextButton({ open = false; app.navigate(VScreen.MANUAL_ADD) }) { Text("录入对象") }
                        TextButton({ open = false }) { Text("关闭") }
                    }
                    var page by remember { mutableStateOf("资料") }
                    LabTabs(listOf("资料","费用","关系图","批量绑定","模拟","提醒","回收站"),page) { page = it }
                    val rows = remember(app.realityRefreshVersion,repo) { runCatching { repo.list() }.getOrNull() }
                    if (rows == null) {
                        Text("资料版本或内容异常，已停止写入。")
                        return@Column
                    }
                    val nodes = snapshot.objects.filter { app.canIdentify(it.id) }.associateBy { it.id }
                    val labels = nodes.mapValues { it.value.pickerLabel(app) }
                    val visible = rows.filter { it.owner in nodes && (it["peer"].isBlank() || it["peer"] in nodes) }
                    var status by remember(page) { mutableStateOf("") }
                    fun save(message: String, block: () -> Unit): Boolean {
                        return runCatching {
                            block()
                            app.requestRealityRefresh()
                            status = message
                            true
                        }.getOrElse {
                            status = "未能保存，请检查必填项、日期、金额、重复名称或槽位冲突。"
                            false
                        }
                    }
                    if (status.isNotEmpty()) Text(status,color = MaterialTheme.colorScheme.primary)
                    key(page) {
                        Column(Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                            .testTag("lab.content").padding(bottom = 28.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            when (page) {
                                "资料","回收站" -> LabRecords(repo,container,nodes,labels,visible,rows,
                                    page == "回收站", ::save)
                                "费用" -> LabCosts(visible.filterNot { it.trash },labels)
                                "提醒" -> ReminderPanel(remember(rows,snapshot.revision,LocalDate.now()) {
                                    reminderDays(repo,rows,LocalDate.now())
                                })
                                "关系图","批量绑定","模拟" -> LabGraph(page,container,snapshot,nodes,labels,visible,
                                    { app.requestRealityRefresh() },{ status = it })
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun LabTabs(choices: List<String>, selected: String, change: (String) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        choices.forEach { value -> FilterChip(value == selected,{ change(value) },{ Text(value) }) }
    }
}

@Composable
internal fun LabPicker(title: String, labels: Map<String,String>, selected: String, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    OutlinedButton({ open = !open },Modifier.fillMaxWidth()) {
        Text(title + " · " + (labels[selected] ?: if (labels.isEmpty()) "请先录入对象" else "请选择"))
    }
    if (open) {
        if (labels.size > 6) OutlinedTextField(query,{ query = it },label = { Text("搜索名称或尾号") },singleLine = true)
        labels.entries.groupBy { it.value }.filterKeys { it.contains(query.trim(),true) }.forEach { (name, matches) ->
            if (matches.size == 1) TextButton({ onSelect(matches.single().key); open = false }) { Text(name) }
            else Text("$name · 有重名，请先修改昵称")
        }
    }
}

@Composable
private fun Presets(repo: InventoryLabRepository, group: String, choose: (String) -> Unit) {
    var query by remember(group) { mutableStateOf("") }
    var open by remember(group) { mutableStateOf(false) }
    val list = repo.presets.filter { it.group == group }
    TextButton({ open = !open }) { Text(if (open) "收起预设" else "从 "+list.size+" 个"+group+"预设中选择") }
    if (!open) return
    OutlinedTextField(query,{ query = it },label = { Text("搜索"+group) },singleLine = true)
    val palette = listOf(0xff17685c,0xff80553f,0xff385599,0xff914266,0xff684d97,0xff35637a)
    list.filter { it.name.contains(query.trim(),true) }.chunked(2).forEach { pair ->
        Row(Modifier.fillMaxWidth()) {
            pair.forEach { p ->
                Row(Modifier.weight(1f).clickable { choose(p.name); open = false }.padding(6.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(34.dp).background(Color(palette[p.tint]),CircleShape),
                        contentAlignment = Alignment.Center) { Text(p.glyph,color = Color.White) }
                    Text(p.name,Modifier.padding(start = 6.dp))
                }
            }
        }
    }
}

private typealias LabSave = (String, () -> Unit) -> Boolean

@Composable
private fun LabRecords(
    repo: InventoryLabRepository, db: AppContainer, nodes: Map<String,VNextProductionObject>,
    labels: Map<String,String>, rows: List<LabRow>, all: List<LabRow>, trash: Boolean, save: LabSave,
) {
    val today = LocalDate.now()
    var form by remember { mutableStateOf<LabForm?>(null) }
    var editing by remember { mutableStateOf<LabRow?>(null) }
    var owner by remember { mutableStateOf("") }
    var archive by remember { mutableStateOf(false) }
    var undo by remember { mutableStateOf<LabRow?>(null) }
    var filter by remember { mutableStateOf("") }
    val f = form
    if (!trash && f != null) {
        val previous = editing
        val eligible = nodes.filterValues {
            when (f.scope) {
                "phone" -> it.surfaceKind == VNextProductionSurfaceKind.PHONE_IDENTITY
                "card" -> it.kind == "payment_instrument"
                else -> it.kind in listOf("payment_instrument","service")
            }
        }
        val values = remember(f,previous) {
            mutableStateMapOf<String,String>().apply {
                previous?.let { putAll(it.values) } ?: run {
                    f.fields.forEach { name -> repo.options[name]?.firstOrNull()?.let { put(name,it) } }
                    if ("cycle" in f.fields) put("cycle","每月")
                    if ("date" in f.fields) put("date",today.toString())
                }
            }
        }
        Text(f.title,style = MaterialTheme.typography.titleMedium)
        Text("只记录昵称和维护资料。请勿填写密码、整卡号、ICCID 或激活码。",style = MaterialTheme.typography.bodySmall)
        if (previous == null) LabPicker(when(f.scope) {
            "phone" -> "所属号码"; "card" -> "扣款卡"; else -> "已确认对象"
        },labels.filterKeys { it in eligible },owner) { owner = it; values.remove("peer") }
        else Text(labels[owner].orEmpty())
        f.fields.forEach { raw ->
            val field = raw.removeSuffix("?")
            val title = when {
                field == "date" && f.id == "sub" -> "首次扣费日"
                field == "date" && f.id == "plan" -> "核对日期"
                field == "device" -> "设备昵称"
                field == "name" && f.id == "alias" -> "账单上的别名"
                else -> repo.labels.getValue(field)
            } + if (raw.endsWith("?")) "（可选）" else ""
            val options = repo.options[field]
            if (options != null) {
                Text(title)
                LabTabs(options,values[field].orEmpty()) { values[field] = it }
            } else if (field == "peer") {
                LabPicker(title, labels.filterKeys { it != owner },values[field].orEmpty()) { values[field] = it }
                Text("用途只作分类。如需分析影响，请单独确认关系。")
            } else {
                val date = field in setOf("date","expires","trial","end","next")
                OutlinedTextField(values[field].orEmpty(), { values[field] = it.take(64) },
                    Modifier.fillMaxWidth().testTag("lab."+field), label = { Text(title) },
                    placeholder = if (date) ({ Text("YYYY-MM-DD") }) else null,singleLine = true)
                if (field == "carrier") Presets(repo,"运营商") { values[field] = it }
                if (field == "name" && f.id in setOf("alias","sub")) {
                    Presets(repo,if (f.id == "alias" && nodes[owner]?.kind == "payment_instrument") "银行" else "应用") {
                        values[field] = it
                    }
                }
            }
        }
        Row {
            Button({
                val clean = values.mapValues { it.value.trim() }.filterValues { it.isNotBlank() }
                val updated = previous?.copy(values = clean) ?: LabRow(owner,f.id,clean,rank = (all.maxOfOrNull { it.rank } ?: -1) + 1)
                if (save("已保存"+f.title) { repo.replace(previous,updated) }) {
                    form = null; editing = null; owner = ""; archive = updated.archived(today)
                }
            },enabled = owner in eligible && f.fields.filterNot { it.endsWith("?") }.all { !values[it].isNullOrBlank() }) {
                Text("确认保存")
            }
            TextButton({ form = null; editing = null; owner = "" }) { Text("取消") }
        }
        return
    }
    if (!trash) {
        Text("添加资料",style = MaterialTheme.typography.titleMedium)
        repo.forms.chunked(3).forEach { group ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                group.forEach { spec -> OutlinedButton({ form = spec },contentPadding = PaddingValues(10.dp)) {
                    Text(spec.title)
                } }
            }
        }
        var presets by remember { mutableStateOf(false) }
        TextButton({ presets = !presets }) { Text("预设库 · 快速建立卡片、账户和服务") }
        if (presets) {
            var kind by remember { mutableStateOf("服务") }
            var name by remember { mutableStateOf("") }
            var tail by remember { mutableStateOf("") }
            LabTabs(listOf("服务","账户","银行卡"),kind) { kind = it; name = ""; tail = "" }
            val bank = kind == "银行卡"
            Presets(repo,if (bank) "银行" else "应用") { name = it }
            Text(name)
            if (bank) OutlinedTextField(tail,{ tail = it.filter(Char::isDigit).take(4) },label = { Text("尾号四位") })
            Button({
                if (save("已建立"+kind) {
                    val type = when(kind) {
                        "服务" -> NodeKind.SERVICE
                        "账户" -> NodeKind.ACCOUNT
                        else -> NodeKind.PAYMENT_INSTRUMENT
                    }
                    require(db.nodes().none { it.kind == type.wire && it.name == name && (!bank || it.last4 == tail) })
                    db.createManualNode(ManualNodeCreateRequest(type,name,if (bank) name else null,if (bank) tail else null))
                }) name = ""
            },enabled = name.isNotEmpty() && (!bank || tail.length == 4)) { Text("确认新建"+kind) }
        }
        LabTabs(listOf("在用","已归档"),if (archive) "已归档" else "在用") { archive = it == "已归档" }
        undo?.let { old ->
            TextButton({ if (save("已撤销") { repo.replace(old.copy(trash = true),old) }) undo = null }) {
                Text("撤销上次移除")
            }
        }
    }
    val shown = rows.filter { it.trash == trash && (trash || it.archived(today) == archive) }
    if (shown.isEmpty()) Text(if (trash) "回收站暂无实验资料" else "此处暂无资料")
    if (shown.size > 3 || filter.isNotEmpty()) OutlinedTextField(filter,{ filter = it },label = { Text("搜索设备、用途、对象") })
    val filtered = shown.filter { row -> (labels[row.owner]+row.values.map { labels[it.value] ?: it.value }.joinToString())
        .contains(filter.trim(),true) }
    filtered.forEachIndexed { index,row ->
        key(row) {
            val spec = repo.forms.single { it.id == row.type }
            var distance by remember { mutableFloatStateOf(0f) }
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(spec.title + " · " + labels[row.owner],style = MaterialTheme.typography.titleSmall)
                    Text(row.values.entries.joinToString("  ·  ") {
                        repo.labels[it.key]+" "+if (it.key == "peer") labels[it.value] else it.value
                    })
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (!trash) TextButton({ editing = row; form = spec; owner = row.owner }) { Text("编辑") }
                        TextButton({
                            if (save(if (trash) "已恢复" else "已移至回收站") {
                                repo.replace(row,row.copy(trash = !trash))
                            }) undo = if (trash) null else row
                        }) { Text(if (trash) "恢复" else "移除") }
                        if (!trash && filtered.size > 1) {
                            Text(if (distance == 0f) "☰ 长按排序" else "移至第 "+((index+(distance/240).roundToInt()).coerceIn(filtered.indices)+1)+" 位",
                                Modifier.pointerInput(filtered,all) {
                                    detectDragGesturesAfterLongPress(onDragEnd = {
                                        val target = (index + (distance / 240).roundToInt()).coerceIn(filtered.indices)
                                        distance = 0f
                                        if (target != index) save("已调整顺序") {
                                            val order = all.toMutableList()
                                            val dest = order.indexOf(filtered[target])
                                            order.remove(row); order.add(dest,row)
                                            repo.reorder(order)
                                            undo = null
                                        }
                                    },onDragCancel = { distance = 0f }) { change,offset ->
                                        change.consume(); distance += offset.y
                                    }
                                }.padding(12.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LabCosts(rows: List<LabRow>, labels: Map<String,String>) {
    var month by remember { mutableStateOf(YearMonth.now()) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton({ month = month.minusMonths(1) }) { Text("上月") }
        Text(month.toString(),style = MaterialTheme.typography.titleMedium)
        TextButton({ month = month.plusMonths(1) }) { Text("下月") }
    }
    Text("预计订阅 · 按扣款卡和原币汇总",style = MaterialTheme.typography.titleMedium)
    val totals = labTotals(rows,month)
    if (totals.isEmpty()) Text("本月暂无已登记的扣款计划")
    totals.forEach { (key,sum) -> Text(labels[key.substringBeforeLast('/')].orEmpty()+"  ·  "+key.substringAfterLast('/')+" "+sum) }
    Text("时间线",style = MaterialTheme.typography.titleMedium)
    Text("订阅为按首次扣费日推算的计划。充值、套餐和保号来自手工记录。")
    val timeline = mutableListOf<Pair<LocalDate,String>>()
    rows.forEach { row ->
        val owner = labels[row.owner].orEmpty()
        val money = row["currency"]+" "+row["amount"]
        row.dates(month.atDay(1),month.atEndOfMonth()).forEach {
            timeline.add(it to "预计扣费 · "+row["name"]+" · "+money+" · "+owner)
        }
        row.values["trial"]?.let { timeline.add(LocalDate.parse(it) to ("试用结束 · "+row["name"])) }
        if (row.type in setOf("topup","keep","plan")) timeline.add(LocalDate.parse(row["date"]) to
            (owner + " · " + when(row.type) {
                "topup" -> "充值 "+money
                "plan" -> row["name"]+" · "+row["currency"]+" 月租 "+row["cost"]+" · 余额 "+row["balance"]
                else -> "已保号"
            }))
    }
    timeline.sortedBy { it.first }.filter { YearMonth.from(it.first) == month }.forEach {
        HorizontalDivider()
        Text(it.first.toString(),style = MaterialTheme.typography.labelMedium)
        Text(it.second)
    }
}
