package com.pdig.uivnext.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pdig.uivnext.production.ManualRelationshipDefinitionView
import com.pdig.uivnext.production.ManualRelationshipInput
import com.pdig.uivnext.production.ManualRelationshipResultView
import com.pdig.uivnext.production.ProductionVNextSession
import com.pdig.uivnext.production.VNextProductionObject
import com.pdig.uivnext.production.supportedManualRelationshipDefinitions
import com.pdig.uivnext.theme.PdigV2Colors
import com.pdig.uivnext.theme.VRadius

/**
 * Production-authoritative manual relationship flow.
 *
 * It exposes only the CURRENT v3 runtime relation registry. Storage-known future
 * relations (verifies / bound_to) are absent because their runtime definitions do
 * not exist. Capability is derived from RelationDefinition, never entered freely.
 */
@Composable
internal fun ProductionManualRelationshipScreen(
    session: ProductionVNextSession,
    modifier: Modifier = Modifier,
) {
    // Confirming a dependency while identities are hidden is ambiguous:
    // block the entire form rather than rendering source object names or
    // permitting a blind authoritative write. The existing authority path
    // is retained unchanged when the user explicitly turns masking off.
    if (!productionManualRelationshipEditingEnabled(session.appState.privacyMask)) {
        ProductionManualRelationshipMasked(modifier)
        return
    }
    val gateway = session.authorities?.manualRelationship
    val snapshot = session.dataSource.productionSnapshot()
    if (gateway == null || snapshot == null) {
        ProductionManualRelationshipUnavailable(modifier)
        return
    }

    val definitions = remember { supportedManualRelationshipDefinitions() }
    val app = session.appState
    val choices = snapshot.objects.filter { app.canIdentify(it.id) }
    var fromId by rememberSaveable(app.relationshipOrigin) { mutableStateOf(app.relationshipOrigin.orEmpty()) }
    var relationId by rememberSaveable { mutableStateOf("") }
    var toId by rememberSaveable { mutableStateOf("") }
    var required by remember(fromId, relationId, toId) { mutableStateOf(false) }
    var result by remember { mutableStateOf<ManualRelationshipResultView?>(null) }
    var error by remember { mutableStateOf<String?>(null) }

    var fromQuery by remember { mutableStateOf("") }
    var toQuery by remember(fromId, relationId) { mutableStateOf("") }
    val from = choices.firstOrNull { it.id == fromId }
    val relation = definitions.firstOrNull { it.relation == relationId }
    val to = choices.firstOrNull { it.id == toId }

    val allowedRelations = definitions.filter { definition ->
        from != null && from.kind in definition.allowedFromKinds
    }
    val allowedTargets = choices.filter { target ->
        target.id != fromId && relation != null && target.kind in relation.allowedToKinds
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("pdig.production-vnext.manual-relationship"),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    "手工记录关系",
                    color = PdigV2Colors.TextPrimary,
                    fontSize = 23.sp,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "你确认的是一条已记录关系。方向、关系类型和关键性都不会由界面猜测。",
                    color = PdigV2Colors.TextMuted,
                    fontSize = 12.sp,
                )
            }
        }

        item {
            ManualRelationBoundary(
                "当前可直接记录的关系类型：支付来源 / 商户协议 / 恢复 / 认证 / 控制；验证与绑定关系仍不可创建。"
            )
        }

        item { ManualRelationSection("1 · 从哪个已确认对象开始？") }
        if (choices.size > 5) item {
            androidx.compose.material3.OutlinedTextField(fromQuery, { fromQuery = it }, Modifier.fillMaxWidth(),
                label = { Text("搜索名称、发卡行或尾号") }, singleLine = true)
        }
        items(choices.filter { it.id == fromId || it.pickerLabel(app).contains(fromQuery.trim(), ignoreCase = true) }
            .sortedByDescending { it.id == fromId }, key = { "from:${it.id}" }) { item ->
            ManualObjectChoice(
                display = item.pickerLabel(app),
                item = item,
                selected = item.id == fromId,
                onClick = {
                    fromQuery = if (choices.size > 5) item.pickerLabel(app) else ""
                    fromId = item.id
                    relationId = ""
                    toId = ""
                    result = null
                    error = null
                },
                tag = "pdig.production-vnext.manual-relation.from.${item.id}",
            )
        }

        if (from != null) {
            item { ManualRelationSection("2 · 选择关系") }
            if (allowedRelations.isEmpty()) {
                item {
                    ManualRelationBoundary(
                        "当前没有允许从“${productionObjectKindLabel(from.kind)}”出发的关系类型。"
                    )
                }
            } else {
                items(allowedRelations, key = { "relation:${it.relation}" }) { definition ->
                    ManualRelationDefinitionChoice(
                        definition = definition,
                        selected = definition.relation == relationId,
                        onClick = {
                            relationId = definition.relation
                            toId = ""
                            result = null
                            error = null
                        },
                    )
                }
            }
        }

        if (relation != null) {
            item {
                ManualRelationBoundary(
                    "能力由关系定义确定：${productionCapabilityLabel(relation.capability)}（${relation.capability}）。UI 不能另选一个不匹配的 capability。"
                )
            }
            item { ManualRelationSection("3 · 指向哪个已确认对象？") }
            if (allowedTargets.isEmpty()) {
                item {
                    ManualRelationBoundary("请先添加合适的账户或服务，并核对遮蔽设置。")
                }
            } else {
                if (allowedTargets.size > 5) item {
                    androidx.compose.material3.OutlinedTextField(toQuery, { toQuery = it }, Modifier.fillMaxWidth(),
                        label = { Text("搜索目标名称或尾号") }, singleLine = true)
                }
                items(allowedTargets.filter { it.id == toId || it.pickerLabel(app).contains(toQuery.trim(), ignoreCase = true) }, key = { "to:${it.id}" }) { item ->
                    ManualObjectChoice(
                        display = item.pickerLabel(app),
                        item = item,
                        selected = item.id == toId,
                        onClick = {
                            toId = item.id
                            result = null
                            error = null
                        },
                        tag = "pdig.production-vnext.manual-relation.to.${item.id}",
                    )
                }
            }
        }

        val confirmedFrom = from
        val confirmedTo = to
        val confirmedRelation = relation
        if (confirmedFrom != null && confirmedTo != null && confirmedRelation != null) {
            item { ManualRelationSection("4 · 关键性") }
            item {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    ManualCriticalityChoice(
                        title = "未知",
                        body = "默认。unknown 不等于 optional，也不等于安全。",
                        selected = !required,
                        modifier = Modifier.weight(1f),
                    ) {
                        required = false
                        result = null
                    }
                    ManualCriticalityChoice(
                        title = "已确认必需",
                        body = "只有你明确知道它是必须路径时选择。",
                        selected = required,
                        modifier = Modifier.weight(1f),
                    ) {
                        required = true
                        result = null
                    }
                }
            }

            item {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    color = PdigV2Colors.Surface,
                    shape = RoundedCornerShape(VRadius.Lg),
                    border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
                ) {
                    Column(
                        Modifier.padding(13.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text("确认预览", color = PdigV2Colors.TextPrimary,
                            fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Text(
                            "${confirmedFrom.pickerLabel(app)} → ${productionRelationLabel(confirmedRelation.relation)} → ${confirmedTo.pickerLabel(app)}",
                            color = PdigV2Colors.TextPrimary,
                            fontSize = 11.sp,
                        )
                        Text(
                            "能力：${productionCapabilityLabel(confirmedRelation.capability)} · 关键性：${if (required) "已确认必需" else "未知"} · 来源：手工确认",
                            color = PdigV2Colors.TextMuted,
                            fontSize = 9.sp,
                        )
                    }
                }
            }

            error?.let { message ->
                item {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        color = PdigV2Colors.Critical.copy(alpha = 0.08f),
                        shape = RoundedCornerShape(VRadius.Md),
                    ) {
                        Text(message, Modifier.padding(12.dp),
                            color = PdigV2Colors.Critical, fontSize = 10.sp)
                    }
                }
            }

            result?.let { saved ->
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("pdig.production-vnext.manual-relation.result"),
                        color = PdigV2Colors.PrimarySoft,
                        shape = RoundedCornerShape(VRadius.Lg),
                    ) {
                        Column(Modifier.padding(13.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                when {
                                    saved.created -> "关系已写入已确认数据"
                                    saved.reactivated -> "原关系已重新激活并重新确认"
                                    else -> "已有关系已重新确认"
                                },
                                color = PdigV2Colors.PrimaryText,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                "${productionRelationLabel(saved.relation)} · ${productionCapabilityLabel(saved.capability)} · ${productionCriticalityLabel(saved.criticality)}",
                                color = PdigV2Colors.TextPrimary,
                                fontSize = 10.sp,
                            )
                            Text(
                                "数据版本 = ${saved.graphRevision}",
                                color = PdigV2Colors.TextMuted,
                                fontSize = 9.sp,
                            )
                        }
                    }
                }
            }

            item {
                val canSubmit = fromId.isNotBlank() && relationId.isNotBlank() && toId.isNotBlank()
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("pdig.production-vnext.manual-relation.save")
                        .then(
                            if (canSubmit) {
                                Modifier.clickable {
                                    if (!app.canIdentify(fromId) || !app.canIdentify(toId)) return@clickable
                                    error = null
                                    result = null
                                    try {
                                        result = gateway.create(
                                            ManualRelationshipInput(
                                                fromNodeId = fromId,
                                                relation = relationId,
                                                toNodeId = toId,
                                                required = required,
                                            ),
                                        )
                                    } catch (_: Throwable) {
                                        error = "关系未写入。输入不符合当前支持的关系类型，或正式数据写入失败。"
                                    }
                                }
                            } else {
                                Modifier
                            },
                        ),
                    color = if (canSubmit) PdigV2Colors.PrimarySoft else PdigV2Colors.SurfaceRaised,
                    shape = RoundedCornerShape(VRadius.Lg),
                    border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
                ) {
                    Text(
                        "确认这条关系并写入",
                        Modifier.padding(horizontal = 14.dp, vertical = 13.dp),
                        color = if (canSubmit) PdigV2Colors.PrimaryText else PdigV2Colors.TextMuted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }

        item {
            ManualRelationBoundary(
                "两条关系不等于两条独立路径。故障影响、恢复路径与服务商规则仍由连续性分析判断；本页不会计算安全分或独立路径数。"
            )
        }
    }
}

@Composable
private fun ManualObjectChoice(
    display: String,
    item: VNextProductionObject,
    selected: Boolean,
    onClick: () -> Unit,
    tag: String,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .testTag(tag),
        color = if (selected) PdigV2Colors.PrimarySoft else PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Md),
        border = BorderStroke(
            1.dp,
            if (selected) PdigV2Colors.PrimaryBright else PdigV2Colors.BorderSubtle,
        ),
    ) {
        Column(Modifier.padding(11.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(display, color = PdigV2Colors.TextPrimary,
                fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            Text(productionObjectKindLabel(item.kind), color = PdigV2Colors.TextMuted, fontSize = 9.sp)
        }
    }
}

@Composable
private fun ManualRelationDefinitionChoice(
    definition: ManualRelationshipDefinitionView,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .testTag("pdig.production-vnext.manual-relation.relation.${definition.relation}"),
        color = if (selected) PdigV2Colors.PrimarySoft else PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Md),
        border = BorderStroke(
            1.dp,
            if (selected) PdigV2Colors.PrimaryBright else PdigV2Colors.BorderSubtle,
        ),
    ) {
        Row(
            Modifier.fillMaxWidth().padding(11.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(productionRelationLabel(definition.relation),
                    color = PdigV2Colors.TextPrimary, fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold)
                Text(definition.relation, color = PdigV2Colors.TextMuted, fontSize = 8.sp)
            }
            Text(productionCapabilityLabel(definition.capability),
                color = PdigV2Colors.PrimaryText, fontSize = 9.sp,
                fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun ManualCriticalityChoice(
    title: String,
    body: String,
    selected: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier.clickable(onClick = onClick),
        color = if (selected) PdigV2Colors.PrimarySoft else PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Md),
        border = BorderStroke(
            1.dp,
            if (selected) PdigV2Colors.PrimaryBright else PdigV2Colors.BorderSubtle,
        ),
    ) {
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, color = PdigV2Colors.TextPrimary, fontSize = 10.sp,
                fontWeight = FontWeight.Bold)
            Text(body, color = PdigV2Colors.TextMuted, fontSize = 8.sp)
        }
    }
}

@Composable
private fun ManualRelationSection(title: String) {
    Text(title, color = PdigV2Colors.TextPrimary, fontSize = 13.sp,
        fontWeight = FontWeight.Bold)
}

@Composable
private fun ManualRelationBoundary(text: String) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = PdigV2Colors.PrimarySoft.copy(alpha = 0.58f),
        shape = RoundedCornerShape(VRadius.Lg),
    ) {
        Text(text, Modifier.padding(12.dp), color = PdigV2Colors.TextSecondary, fontSize = 10.sp)
    }
}

@Composable
private fun ProductionManualRelationshipUnavailable(modifier: Modifier) {
    Column(
        modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("手工记录关系当前不可用", color = PdigV2Colors.TextPrimary,
            fontSize = 18.sp, fontWeight = FontWeight.Bold)
        Text(
            "不会提供假的确认按钮，也不会直接写 SQL。",
            color = PdigV2Colors.TextSecondary,
            fontSize = 12.sp,
        )
    }
}


/** Display masking is a presentation safety gate, not a persisted graph fact. */
internal fun productionManualRelationshipEditingEnabled(privacyMask: Boolean): Boolean = !privacyMask

@Composable
private fun ProductionManualRelationshipMasked(modifier: Modifier) {
    Column(
        modifier = modifier.fillMaxSize()
            .padding(24.dp)
            .testTag("pdig.production-vnext.manual-relation.masked-gate"),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            "手工关系暂不可编辑",
            color = PdigV2Colors.TextPrimary,
            fontSize = 18.sp,
            fontWeight = FontWeight.Bold,
        )
        Text(
            "敏感信息遮蔽已开启。为避免在对象名称不可见时误选关联对象，请先到「我」关闭遮蔽，核对双方身份后再确认写入。",
            color = PdigV2Colors.TextSecondary,
            fontSize = 13.sp,
        )
    }
}
