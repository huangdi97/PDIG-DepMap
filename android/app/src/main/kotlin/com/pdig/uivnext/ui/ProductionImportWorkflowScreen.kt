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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pdig.app.ui.screens.CsvMappingStepWithParser
import com.pdig.app.ui.screens.IMPORT_PARSE_FAILED_MESSAGE
import com.pdig.app.ui.screens.IMPORT_UNREADABLE_MESSAGE
import com.pdig.app.ui.screens.ImportFailReason
import com.pdig.app.ui.screens.ImportFileResult
import com.pdig.app.ui.screens.readAndParse
import com.pdig.app.workflow.FileWorkflowPurpose
import com.pdig.app.workflow.FileWorkflowStep
import com.pdig.app.workflow.LocalFileWorkflow
import com.pdig.uivnext.model.VScreen
import com.pdig.uivnext.production.ProductionVNextSession
import com.pdig.uivnext.production.mapImportCommit
import com.pdig.uivnext.production.mapImportPreview
import com.pdig.uivnext.theme.PdigV2Colors
import com.pdig.uivnext.theme.VRadius
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * R43 Production VNext import continuation.
 *
 * File selection stays Activity-owned. This screen only resumes after the normal
 * lock/re-auth boundary, consumes the pending URI once, parses in memory, previews
 * the authoritative import, and commits only after explicit human confirmation.
 */
@Composable
internal fun ProductionImportWorkflowScreen(
    session: ProductionVNextSession,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val workflow = LocalFileWorkflow.current
    val authority = session.authorities?.import
    val app = session.appState

    var pendingHead by remember { mutableStateOf<String?>(null) }
    var pendingBytes by remember { mutableStateOf<ByteArray?>(null) }

    LaunchedEffect(workflow.workflow?.pendingUri) {
        val uri = workflow.consumePendingUri(FileWorkflowPurpose.IMPORT)
            ?: return@LaunchedEffect
        val importAuthority = authority ?: run {
            workflow.statusText = "正式导入能力当前不可用。"
            return@LaunchedEffect
        }
        val sourceLabel = workflow.workflow?.requestedSourceLabel
            ?.trim()
            ?.ifBlank { null }
            ?: "文件导入"
        val requestedSourceId = workflow.workflow?.requestedSourceId
        val selectedSource = requestedSourceId?.let { id ->
            session.dataSource.productionSnapshot()?.sources?.firstOrNull { it.id == id }
        }
        if (requestedSourceId != null && selectedSource == null) {
            workflow.statusText = "已选择的来源当前已不存在或不可读取。请重新选择来源和文件。"
            workflow.markReview(null)
            return@LaunchedEffect
        }

        workflow.busy = true
        workflow.statusText = null
        workflow.launch {
            val parsed = withContext(Dispatchers.IO) {
                readAndParse(
                    context = context,
                    uri = uri,
                    fallbackLabel = sourceLabel,
                    parser = { bytes, adapterId, mapping ->
                        importAuthority.parseFile(bytes, adapterId, mapping)
                    },
                )
            }
            workflow.busy = false
            when (parsed) {
                is ImportFileResult.Failed -> {
                    pendingHead = null
                    pendingBytes = null
                    workflow.publishImportPreview(null)
                    workflow.statusText = when (parsed.reason) {
                        ImportFailReason.UNREADABLE -> IMPORT_UNREADABLE_MESSAGE
                        ImportFailReason.UNPARSEABLE -> IMPORT_PARSE_FAILED_MESSAGE
                    }
                    workflow.markReview(null)
                }

                is ImportFileResult.Ok -> {
                    if (
                        selectedSource != null &&
                        !com.pdig.core.sources.SourceAdapters.sameFamily(selectedSource.adapterId, parsed.parsed.adapterId)
                    ) {
                        pendingHead = null
                        pendingBytes = null
                        workflow.publishImportPreview(null)
                        workflow.statusText =
                            "文件格式与所选已有来源不一致。请重新选择同类型文件，或返回并新建来源名称。"
                        workflow.markReview(null)
                    } else {
                        pendingHead = parsed.parsed.head
                        pendingBytes = parsed.parsed.bytes
                        val (domainPreview, _) = importAuthority.preview(
                            observations = parsed.parsed.outcome.observations,
                            errors = parsed.parsed.outcome.errors,
                            adapterId = parsed.parsed.adapterId,
                            sourceLabel = parsed.parsed.sourceLabel,
                        )
                        workflow.publishImportPreview(domainPreview)
                        workflow.markReview(parsed.parsed.mapping)
                    }
                }
            }
        }
    }

    val done = workflow.importResult
    val preview = workflow.importPreview
    val choices = remember(preview, app.privacyMask) { ImportChoices() }
    val objects = session.dataSource.productionSnapshot()?.objects.orEmpty().filter { app.canIdentify(it.id) }
    val aliases = session.labContainer?.let { inventoryExtension?.aliases(it) }.orEmpty()
    val selection = choices.selection()
    val selectedCount = remember(preview, selection) {
        preview?.observations?.count(selection::includes) ?: 0
    }
    val visibleIds = objects.map { it.id }.toSet()
    val ready = selectedCount > 0 && choices.routeChosen &&
        (selection.instruments.values + selection.services.values + selection.walletId)
            .filterNotNull().all { it in visibleIds }
    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .testTag("pdig.production-vnext.import-workflow"),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    if (done == null) "文件导入" else "导入完成",
                    color = PdigV2Colors.TextPrimary,
                    fontSize = 23.sp,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "文件内容只在重新认证后读取；预览、提交与关系确认保持分离。",
                    color = PdigV2Colors.TextMuted,
                    fontSize = 12.sp,
                )
            }
        }

        item {
            ImportTruthBoundary(
                "文件选择由 Activity 级安全工作流负责；拿到 URI 不会自动解锁、不会自动提交，也不会直接创建已确认依赖。"
            )
        }

        if (app.privacyMask && !workflow.busy && done == null) {
            item {
                androidx.compose.material3.TextButton(onClick = {
                    app.navigate(com.pdig.uivnext.model.VScreen.SETTINGS)
                }) { Text("核对付款对象前，前往设置查看遮蔽选项") }
            }
        }
        if (workflow.busy) {
            item {
                ImportInfoCard(
                    title = "正在处理",
                    body = "正在读取并解析已选择的文件。原始内容只保留在本次内存会话中。",
                )
            }
        }

        workflow.statusText?.takeIf { it.isNotBlank() }?.let { status ->
            item {
                ImportInfoCard(
                    title = if (workflow.workflow?.step == FileWorkflowStep.INTERRUPTED)
                        "需要重新选择文件" else "当前无法继续",
                    body = status,
                    warning = true,
                )
            }
        }

        if (workflow.workflow?.step == FileWorkflowStep.INTERRUPTED) {
            item {
                ImportAction(
                    label = "重新选择文件",
                    enabled = session.hostActions.requestFileImport != null && !workflow.busy,
                    testTag = "pdig.production-vnext.import.retry",
                ) {
                    session.hostActions.requestFileImport?.invoke(
                        workflow.workflow?.requestedSourceId,
                        workflow.workflow?.requestedSourceLabel ?: "文件导入",
                    )
                }
            }
        }

        if (done != null) {
            val result = mapImportCommit(done)
            item {
                ImportInfoCard(
                    title = "已写入正式记录",
                    body = "读取 ${result.rawCount} 行；新增 ${result.newUniqueCount} 条，" +
                        "跳过重复 ${result.duplicateCount} 条；记录 ${result.nodeCount} 个对象。",
                )
            }
            item {
                ImportInfoCard(
                    title = "仍需人工确认",
                    body = if (result.proposalCount > 0)
                        "生成 ${result.proposalCount} 条待确认关系。它们在确认前不会进入已确认依赖。"
                    else
                        "本次没有生成待确认关系。没有待确认建议不代表现实中不存在关系。",
                )
            }
            item {
                ImportAction(
                    label = if (result.proposalCount > 0) "去人工复核" else "查看数据源",
                    enabled = true,
                    testTag = "pdig.production-vnext.import.done-next",
                ) {
                    workflow.clear()
                    app.navigate(
                        if (result.proposalCount > 0) VScreen.REVIEW else VScreen.SOURCES,
                    )
                }
            }
        } else if (preview != null) {
            val view = mapImportPreview(preview)
            item {
                ImportInfoCard(
                    title = "解析预览",
                    body = "来源：${productionVisibleSourceTitle(view.sourceLabel, app.privacyMask)} · ${view.observationCount} 条记录" +
                        if (view.skippedRowCount > 0) " · ${view.skippedRowCount} 行跳过" else "",
                )
            }

            if (app.privacyMask) {
                item {
                    ImportInfoCard(
                        title = "待人工核对",
                        body = "敏感信息遮蔽已开启；来源、对象与 CSV 字段映射不能完整核对。关闭遮蔽后再确认导入。",
                        warning = true,
                    )
                }
            }

            if (preview.adapterId == "generic_csv" && pendingHead == null) {
                item {
                    ImportInfoCard(
                        title = "字段对应需要重新载入",
                        body = "原始 CSV 只保留在内存；如果你在解析后再次离开应用并回锁，需要重新选择文件才能调整日期/金额列。当前预览仍可查看，但不要在无法核对字段时确认导入。",
                        warning = true,
                    )
                }
            }

            if (preview.adapterId == "generic_csv" && pendingHead != null && !app.privacyMask) {
                item {
                    CsvMappingStepWithParser(
                        head = pendingHead,
                        initialMapping = workflow.workflow?.mappingProfile,
                        bytes = pendingBytes,
                        parser = { bytes, mapping ->
                            authority?.parseFile(bytes, "generic_csv", mapping)
                                ?: error("Production import authority unavailable")
                        },
                        onReparsed = { outcome, mapping ->
                            val importAuthority = authority
                                ?: return@CsvMappingStepWithParser
                            val (updated, _) = importAuthority.preview(
                                observations = outcome.observations,
                                errors = outcome.errors,
                                adapterId = "generic_csv",
                                sourceLabel = preview.sourceLabel,
                            )
                            workflow.publishImportPreview(updated)
                            workflow.markReview(mapping)
                            workflow.statusText = null
                        },
                        onReparseFailed = {
                            workflow.statusText = IMPORT_PARSE_FAILED_MESSAGE
                        },
                    )
                }
            }

            if (!app.privacyMask) {
                item {
                    ImportInfoCard("确认付款路径", "只选择本次核实过的支出。多个钱包请分批导入，暂缓的行可重新导入。")
                    ImportChoice(
                        "通过哪个账户付款？", choices.walletId, choices.routeChosen,
                        objects.filter { it.kind == "account" }, app, !workflow.busy, route = true,
                    ) { decided, id ->
                        choices.walletId = id
                        choices.routeChosen = decided
                    }
                }
                val categories = listOf(
                    Triple("payment_instrument", view.detectedPaymentInstruments, choices.instruments),
                    Triple("service", view.detectedCounterparties, choices.services),
                )
                categories.forEach { (kind, labels, map) ->
                    val options = objects.filter { it.kind == kind }
                    item {
                        ImportInfoCard(productionObjectKindLabel(kind), "已选 ${map.size} / ${labels.size} · 同名或同尾号请逐项核对")
                    }
                    items(labels.size, key = { "$kind:${labels[it]}" }) { index ->
                        val label = labels[index]
                        val suggestion = options.singleOrNull { obj ->
                            aliases[obj.id].orEmpty().any { it.equals(label.trim(), ignoreCase = true) }
                        }
                        if (suggestion != null) androidx.compose.material3.Text(
                            "已记录别名 · 建议核对 " + suggestion.pickerLabel(app) + "，请手动选择")
                        ImportChoice(label, map[label], map.containsKey(label), options, app, !workflow.busy) { decided, id ->
                            if (decided) map[label] = id else map.remove(label)
                        }
                    }
                }
                item {
                    ImportInfoCard("本次选中 $selectedCount 行",
                        "暂缓或不符合条件 ${view.observationCount - selectedCount} 行。确认后仍会去重。")
                }
            }
            item {
                ImportTruthBoundary(
                    "确认导入会写入来源、证据与对象，并生成待确认关系；待确认关系不等于已确认事实。"
                )
            }
            item {
                ImportAction(
                    label = if (app.privacyMask) "关闭遮蔽并核对后确认导入" else "确认导入",
                    enabled = ready && productionImportConfirmationAllowed(
                        privacyMask = app.privacyMask,
                        authorityAvailable = authority != null,
                        busy = workflow.busy,
                        mappingReady = preview.adapterId != "generic_csv" || pendingHead != null,
                    ),
                    testTag = "pdig.production-vnext.import.confirm",
                ) {
                    if (app.privacyMask || !ready || workflow.busy) return@ImportAction
                    val importAuthority = authority ?: return@ImportAction
                    workflow.busy = true
                    workflow.statusText = null
                    workflow.launch {
                        val result = runCatching {
                            withContext(Dispatchers.IO) {
                                importAuthority.commitAuthoritative(
                                    preview = preview.copy(resolution = selection),
                                    existingSourceId = workflow.workflow?.requestedSourceId,
                                )
                            }
                        }
                        workflow.busy = false
                        result.onSuccess { (domainResult, _) ->
                            workflow.publishImportResult(domainResult)
                            app.requestRealityRefresh()
                        }.onFailure {
                            workflow.statusText = "导入未完成，正式记录没有被标记为成功。请重试。"
                        }
                    }
                }
            }
        } else if (
            !workflow.busy &&
            workflow.workflow?.step != FileWorkflowStep.INTERRUPTED
        ) {
            item {
                ImportInfoCard(
                    title = "等待文件",
                    body = "没有可确认的导入预览。重新选择文件继续；未记录不代表没有基础设施。",
                )
            }
            item {
                ImportAction(
                    label = "重新选择文件",
                    enabled = session.hostActions.requestFileImport != null,
                    testTag = "pdig.production-vnext.import.pick-again",
                ) {
                    session.hostActions.requestFileImport?.invoke(
                        workflow.workflow?.requestedSourceId,
                        workflow.workflow?.requestedSourceLabel ?: "文件导入",
                    )
                }
            }
        }
    }
}

/**
 * Import confirmation is an irreversible authoritative action. Masking may
 * preserve counts and a safe preview, but never authorizes blind confirmation.
 */
internal fun productionImportConfirmationAllowed(
    privacyMask: Boolean,
    authorityAvailable: Boolean,
    busy: Boolean,
    mappingReady: Boolean,
): Boolean = !privacyMask && authorityAvailable && !busy && mappingReady

internal fun isProductionImportWorkflowActive(
    purpose: FileWorkflowPurpose?,
    step: FileWorkflowStep?,
    hasPreview: Boolean,
    hasResult: Boolean,
): Boolean =
    purpose == FileWorkflowPurpose.IMPORT &&
        (step != FileWorkflowStep.IDLE || hasPreview || hasResult)

@Composable
private fun ImportInfoCard(
    title: String,
    body: String,
    warning: Boolean = false,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = if (warning) PdigV2Colors.Warning.copy(alpha = 0.10f)
        else PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Lg),
        border = BorderStroke(
            1.dp,
            if (warning) PdigV2Colors.Warning.copy(alpha = 0.45f)
            else PdigV2Colors.BorderSubtle,
        ),
    ) {
        Column(
            Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(title, color = PdigV2Colors.TextPrimary, fontSize = 13.sp,
                fontWeight = FontWeight.Bold)
            Text(body, color = PdigV2Colors.TextSecondary, fontSize = 11.sp)
        }
    }
}

@Composable
private fun ImportTruthBoundary(text: String) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = PdigV2Colors.PrimarySoft,
        shape = RoundedCornerShape(VRadius.Md),
    ) {
        Text(
            text,
            Modifier.padding(12.dp),
            color = PdigV2Colors.TextSecondary,
            fontSize = 11.sp,
        )
    }
}

@Composable
private fun ImportAction(
    label: String,
    enabled: Boolean,
    testTag: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .testTag(testTag)
            .then(if (enabled) Modifier.clickable(onClick = onClick) else Modifier),
        color = if (enabled) PdigV2Colors.PrimaryBright else PdigV2Colors.BorderSubtle,
        shape = RoundedCornerShape(VRadius.Md),
    ) {
        Row(
            Modifier.padding(horizontal = 14.dp, vertical = 13.dp),
            horizontalArrangement = Arrangement.Center,
        ) {
            Text(
                label,
                color = if (enabled) androidx.compose.ui.graphics.Color.White
                else PdigV2Colors.TextMuted,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}
