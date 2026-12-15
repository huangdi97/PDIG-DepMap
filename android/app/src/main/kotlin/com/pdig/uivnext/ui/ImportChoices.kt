package com.pdig.uivnext.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.pdig.app.data.ImportResolution
import com.pdig.uivnext.production.VNextProductionObject
import com.pdig.uivnext.theme.PdigV2Colors

/** Null is explicit creation. A missing key leaves the label unresolved. */
internal class ImportChoices {
    val instruments = mutableStateMapOf<String, String?>()
    val services = mutableStateMapOf<String, String?>()
    var walletId by mutableStateOf<String?>(null)
    var routeChosen by mutableStateOf(false)
    fun selection() = ImportResolution(instruments.toMap(), services.toMap(), walletId)
}

@Composable
internal fun ImportChoice(
    label: String,
    selected: String?,
    decided: Boolean,
    options: List<VNextProductionObject>,
    app: VAppState,
    enabled: Boolean,
    route: Boolean = false,
    onChoose: (Boolean, String?) -> Unit,
) {
    var open by remember(label) { mutableStateOf(false) }
    var query by remember(label) { mutableStateOf("") }
    val create = if (route) "已核对为直接付款" else "按此名称新建"
    val value = when {
        !decided -> if (route) "请选择已核对的路径" else "暂缓 · 未计入本次导入"
        selected == null -> create
        else -> options.find { it.id == selected }?.pickerLabel(app) ?: "请重新选择"
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        ProductionFactCard(label, value, if (open) "收起" else "选择或更改",
            if (enabled) ({ open = !open }) else null)
        if (open && enabled) {
            Row {
                TextButton({ onChoose(false, null); open = false }) { Text("暂缓") }
                if (route || inventoryNames(label) == listOf(label)) {
                    TextButton({ onChoose(true, null); open = false }) { Text(create) }
                }
            }
            if (options.size > 5) {
                OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(),
                    label = { Text("搜索已有对象或尾号") }, singleLine = true)
            }
            if (route && options.isEmpty()) {
                Text("经钱包支付时，请先手录对应的支付账户，再导入。", color = PdigV2Colors.TextSecondary)
            }
            val groups = options.groupBy { it.pickerLabel(app) }
            groups.filterKeys { it.contains(query.trim(), ignoreCase = true) }.forEach { (name, matches) ->
                if (matches.size > 1) {
                    Text("$name · 有 ${matches.size} 项无法区分，先暂缓并核对昵称")
                    return@forEach
                }
                val item = matches.single()
                OutlinedButton({
                    if (app.canIdentify(item.id)) {
                        onChoose(true, item.id)
                        open = false
                    }
                }, Modifier.fillMaxWidth()) { Text(item.pickerLabel(app)) }
            }
        }
    }
}
