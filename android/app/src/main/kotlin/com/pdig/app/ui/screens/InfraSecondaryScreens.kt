package com.pdig.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.NavController
import com.pdig.app.data.AppContainer
import com.pdig.app.data.DependencyRow
import com.pdig.app.data.NodeRow
import com.pdig.app.data.SourceRow
import com.pdig.app.ui.Route
import com.pdig.app.ui.components.EmptyState
import com.pdig.app.ui.components.LoadingState
import com.pdig.app.ui.components.PdigCard
import com.pdig.app.ui.components.PdigTopBar
import com.pdig.app.ui.components.SectionHeader
import com.pdig.core.domain.IdentityDuplicateCandidate
import com.pdig.core.domain.IdentityDuplicateNode
import com.pdig.core.domain.confirmedIdentityAnchorProfile
import com.pdig.core.domain.findIdentityDuplicates
import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind
import com.pdig.app.ui.theme.PdigTokens
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** 依赖图（二级视图）：只展示用户已确认的现实关系，不显示内部术语（spec §65）。 */
@Composable
fun GraphScreen(nav: NavController) {
    val context = LocalContext.current
    val container = remember { AppContainer.get(context) }
    var deps by remember { mutableStateOf<List<DependencyRow>?>(null) }
    LaunchedEffect(Unit) { deps = withContext(Dispatchers.IO) { container.dependencies() } }

    Scaffold(topBar = { PdigTopBar("依赖图", onBack = { nav.popBackStack() }) }) { pad ->
        Column(
            modifier = Modifier
                .padding(pad)
                .padding(PdigTokens.SpaceLg)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceSm),
        ) {
            when {
                deps == null -> LoadingState()
                deps?.isEmpty() == true -> EmptyState("还没有已确认的依赖关系。")
                else -> deps?.forEach { d ->
                    PdigCard(onClick = { nav.navigate(Route.NODE.replace("{nodeId}", d.to)) }) {
                        Column {
                            Text("${d.fromName} → ${d.toName}", style = PdigTokens.BodyStrong)
                            Text(
                                when (d.relation) {
                                    "funding_source" -> "资金来源"
                                    "merchant_agreement" -> "服务付费关系"
                                    else -> "关系"
                                } + " · " + if (d.criticality == "required") "必需" else "未确认",
                                style = PdigTokens.Caption,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun NodeDetailScreen(nav: NavController, nodeId: String) {
    val context = LocalContext.current
    val container = remember { AppContainer.get(context) }
    val scope = rememberCoroutineScope()
    var node by remember { mutableStateOf<NodeRow?>(null) }
    var deps by remember { mutableStateOf<List<DependencyRow>>(emptyList()) }
    var refresh by remember { mutableStateOf(0) }
    var pendingIssueCount by remember { mutableStateOf<Int?>(null) }
    var hasPendingProposals by remember { mutableStateOf(false) }
    var identityDuplicates by remember { mutableStateOf<List<IdentityDuplicateCandidate>>(emptyList()) }

    LaunchedEffect(nodeId, refresh) {
        val loaded = withContext(Dispatchers.IO) {
            val allNodes = container.nodes(true)
            val n = allNodes.firstOrNull { it.id == nodeId }
            // §23 只读重复候选审查：不写数据、不合并、不 bump graphRevision。
            val duplicates = if (n != null) {
                findIdentityDuplicates(
                    IdentityDuplicateNode(n.id, n.name, n.kind, n.archived, n.fieldsJson),
                    allNodes.map {
                        IdentityDuplicateNode(it.id, it.name, it.kind, it.archived, it.fieldsJson)
                    },
                )
            } else {
                emptyList()
            }
            val d = container.dependencies().filter { it.from == nodeId || it.to == nodeId }
            val proposals = container.pendingProposals().count { it.from == nodeId || it.to == nodeId }
            val drifts = container.openDrifts().count { it.targetNodeId == nodeId }
            NodeDetailSnapshot(n, d, proposals, drifts, duplicates)
        }
        node = loaded.node
        deps = loaded.deps
        identityDuplicates = loaded.identityDuplicates
        pendingIssueCount = loaded.pendingProposals + loaded.openDrifts
        hasPendingProposals = loaded.pendingProposals > 0
    }

    Scaffold(topBar = { PdigTopBar("对象详情", onBack = { nav.popBackStack() }) }) { pad ->
        Column(
            modifier = Modifier
                .padding(pad)
                .padding(PdigTokens.SpaceLg)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceMd),
        ) {
            when {
                node == null -> EmptyState("没有找到这个对象。")
                else -> {
                    Text(node?.name ?: "", style = PdigTokens.Title)
                    if (node?.archived == true) {
                        Text(
                            "已归档",
                            style = PdigTokens.Label,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    // 支付工具可以直接进行影响面模拟（走 core.impact，UI 不推导）
                    if (node?.kind == "payment_instrument") {
                        PdigCard(
                            onClick = { nav.navigate(Route.IMPACT.replace("{nodeId}", nodeId)) },
                        ) {
                            Text("如果这张卡停用，会影响到什么", style = PdigTokens.BodyStrong)
                        }
                    }

                    // NodeDetail 六问：① 这是什么 ② 确认了什么（③ 相关依赖见下）
                    NodeIdentityCard(node?.kind ?: "")
                    ConfirmedCard(node?.name ?: "", node?.kind ?: "", deps.size)

                    // §22 性质 1 的合法路径：归档旧锚点 → 重建新锚点；
                    // 不改写已确认 identifier、不合并节点、不自动退休依赖。
                    PdigCard {
                        Column(verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceXs)) {
                            Text("对象状态", style = PdigTokens.BodyStrong)
                            Button(onClick = {
                                scope.launch {
                                    withContext(Dispatchers.IO) {
                                        container.setNodeArchived(nodeId, node?.archived != true)
                                    }
                                    refresh += 1
                                }
                            }) {
                                Text(
                                    if (node?.archived == true) "恢复对象" else "归档对象",
                                    style = PdigTokens.Label,
                                )
                            }
                            Text(
                                "归档只改变对象是否活跃，不改写已确认的标识值；如需更正号码或邮箱，请归档后重建。",
                                style = PdigTokens.Caption,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    // 身份锚点治理写路径（spec identity-anchor-subtype-v1 §21/§22）：
                    // 分类修正（机器永不推断，用户显式选择）+ 标识值一次性补录。
                    if (node?.kind == "identity_anchor") {
                        val currentNode = node
                        val profile = confirmedIdentityAnchorProfile(
                            NodeKind.IDENTITY_ANCHOR,
                            currentNode?.fieldsJson ?: "{}",
                        )
                        PdigCard {
                            Column(verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceXs)) {
                                Text("身份锚点", style = PdigTokens.BodyStrong)
                                Text(
                                    when (profile?.subtype?.wire) {
                                        "phone_number" -> "身份类型：手机号"
                                        "email_address" -> "身份类型：邮箱"
                                        "other_identity" -> "身份类型：其他身份"
                                        else -> "身份类型：尚未确认"
                                    },
                                    style = PdigTokens.Label,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                if (profile != null) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(PdigTokens.SpaceXs)) {
                                        listOf(
                                            "phone_number" to "改为手机号",
                                            "email_address" to "改为邮箱",
                                            "other_identity" to "改为其他身份",
                                        )
                                            .filter { it.first != profile.subtype.wire }
                                            .forEach { (wire, label) ->
                                                Button(onClick = {
                                                    scope.launch {
                                                        withContext(Dispatchers.IO) {
                                                            container.setIdentitySubtype(nodeId, wire)
                                                        }
                                                        refresh += 1
                                                    }
                                                }) {
                                                    Text(label, style = PdigTokens.Label)
                                                }
                                            }
                                    }
                                }
                                if (profile != null && profile.identifier == null &&
                                    (
                                        profile.subtype == IdentityAnchorSubtype.PHONE_NUMBER ||
                                            profile.subtype == IdentityAnchorSubtype.EMAIL_ADDRESS
                                        )
                                ) {
                                    var identifierValue by remember { mutableStateOf("") }
                                    OutlinedTextField(
                                        value = identifierValue,
                                        onValueChange = { identifierValue = it },
                                        label = {
                                            Text(
                                                if (profile.subtype == IdentityAnchorSubtype.EMAIL_ADDRESS) {
                                                    "邮箱"
                                                } else {
                                                    "号码"
                                                },
                                            )
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                    Button(onClick = {
                                        scope.launch {
                                            withContext(Dispatchers.IO) {
                                                container.setIdentityIdentifier(nodeId, identifierValue)
                                            }
                                            refresh += 1
                                        }
                                    }) {
                                        Text("确认补录", style = PdigTokens.Label)
                                    }
                                    Text(
                                        "确认后标识值不可就地修改；如需更正，请退役此锚点并重建。",
                                        style = PdigTokens.Caption,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                // §23 只读重复候选审查（review, not merge）：
                                // 不合并、不退役、不改写标识值、不 bump graphRevision。
                                if (identityDuplicates.isNotEmpty()) {
                                    Text("可能重复的身份锚点", style = PdigTokens.BodyStrong)
                                    Text(
                                        "以下对象的已确认标识与当前对象比较键一致（同类型，仅忽略排版差异）。" +
                                            "系统不会自动合并，也不会改写任何一方的标识值 —— 请核对是否为同一个" +
                                            (if (profile?.subtype == IdentityAnchorSubtype.EMAIL_ADDRESS) "邮箱" else "号码") +
                                            "；若确认多余，可归档其中一个（改值请走「退役重建」）。",
                                        style = PdigTokens.Caption,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    identityDuplicates.forEach { candidate ->
                                        TextButton(
                                            onClick = {
                                                nav.navigate(Route.NODE.replace("{nodeId}", candidate.id))
                                            },
                                        ) {
                                            Text(candidate.name, style = PdigTokens.Label)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    SectionHeader("相关依赖")
                    if (deps.isEmpty()) {
                        EmptyState("暂无相关依赖。")
                    } else {
                        deps.forEach { d ->
                            PdigCard {
                                Column(verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceXs)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${d.fromName} → ${d.toName}", style = PdigTokens.Body, modifier = Modifier.weight(1f))
                                        Text(
                                            if (d.criticality == "required") "必需" else "未确认",
                                            style = PdigTokens.Label,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    // criticality=required 只能由用户显式确认（机器永不产生 required）。
                                    // 这一步属于依赖确认更新，会 bump graphRevision（见 GraphRevisionMachine）。
                                    Button(onClick = {
                                        scope.launch {
                                            withContext(Dispatchers.IO) {
                                                container.setDependencyCriticality(
                                                    d.id, d.criticality != "required",
                                                )
                                            }
                                            refresh += 1
                                        }
                                    }) {
                                        Text(if (d.criticality == "required") "取消必需" else "标记为必需")
                                    }
                                }
                            }
                        }
                    }

                    // NodeDetail 六问 · ⑥ 有没有待处理问题（④ 依据来源 / ⑤ 最近确认无字段，诚实省略）
                    SectionHeader("待处理问题")
                    PendingIssuesCard(
                        count = pendingIssueCount,
                        hasProposals = hasPendingProposals,
                        onClickProposals = { nav.navigate(Route.REVIEW) },
                        onClickDrift = { nav.navigate(Route.DRIFT) },
                    )
                }
            }
        }
    }
}

@Composable
fun SourceManagementScreen(nav: NavController) {
    val context = LocalContext.current
    val container = remember { AppContainer.get(context) }
    var rows by remember { mutableStateOf<List<SourceRow>?>(null) }
    LaunchedEffect(Unit) { rows = withContext(Dispatchers.IO) { container.sourceInstances() } }

    Scaffold(topBar = { PdigTopBar("数据来源", onBack = { nav.popBackStack() }) }) { pad ->
        Column(
            modifier = Modifier
                .padding(pad)
                .padding(PdigTokens.SpaceLg)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceMd),
        ) {
            when {
                rows == null -> LoadingState()
                rows?.isEmpty() == true -> EmptyState("还没有数据来源。")
                else -> rows?.forEach { s ->
                    PdigCard {
                        Column {
                            Text(s.label, style = PdigTokens.BodyStrong)
                            Text(
                                if (s.lastIngestedAt == null) "从未导入过数据" else "最近更新：${s.lastIngestedAt?.take(10) ?: ""}",
                                style = PdigTokens.Caption,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
            PdigCard(onClick = { nav.navigate(Route.IMPORT) }) { Text("导入账单文件") }
        }
    }
}
