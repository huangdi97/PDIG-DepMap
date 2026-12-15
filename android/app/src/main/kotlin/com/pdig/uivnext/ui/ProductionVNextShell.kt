package com.pdig.uivnext.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.shape.RoundedCornerShape
import com.pdig.uivnext.model.MediaBreakpoint
import com.pdig.app.ui.SecureWindow
import com.pdig.app.ui.screens.WebDavSyncContent
import com.pdig.uivnext.model.VScreen
import com.pdig.uivnext.production.ProductionConsumerInventory
import com.pdig.uivnext.production.ProductionVNextSession
import com.pdig.uivnext.production.VNextProductionRecordState
import com.pdig.uivnext.production.VNextProductionSnapshot
import com.pdig.uivnext.ui.components.ProductionCardAppearanceEditor
import com.pdig.uivnext.ui.components.ProductionPaymentAssetFace
import com.pdig.uivnext.theme.PdigV2Colors
import com.pdig.uivnext.theme.VRadius

/**
 * Production-bound UI vNext shell.
 *
 * IMPORTANT:
 * - R32 wires this shell into MainActivity only through the explicit
 *   productionDebug `vnext_production` rehearsal target;
 * - productionRelease still routes to the legacy lock-gated app;
 * - this shell never imports UiVNextDemoFixture;
 * - write controls exist only where a session authority is present and always
 *   delegate to AppContainer/domain owners before re-reading authoritative state;
 * - unsupported production routes render an explicit capability hold instead of
 *   silently falling back to Preview/reference data.
 */
@Composable
internal fun ProductionVNextShell(
    session: ProductionVNextSession,
    forcedViewportWidthDp: Int? = null,
) {
    val app = session.appState
    // Same WindowManager FLAG_SECURE implementation as legacy production.
    // Only the screen-classification policy differs because VNext does not use
    // legacy Route strings.
    SecureWindow(sensitive = productionVNextRequiresSecureWindow(app.screen))
    BackHandler(enabled = app.canGoBack()) { app.back() }

    BoxWithConstraints(Modifier.fillMaxSize().testTag("pdig.production-vnext.shell")) {
        val viewportWidth: Dp = forcedViewportWidthDp?.let { Dp(it.toFloat()) } ?: maxWidth
        val breakpoint = resolveMediaBreakpoint(viewportWidth)
        val wide = breakpoint != MediaBreakpoint.COMPACT

        if (wide) {
            Row(Modifier.fillMaxSize()) {
                NavigationRail(app, breakpoint)
                Column(Modifier.weight(1f)) {
                    ProductionTopBar(app)
                    if (isInfraRootScreen(app.screen)) {
                        InfraChipRow(app)
                    }
                    ProductionContent(
                        session,
                        breakpoint,
                        Modifier.weight(1f).then(
                            if (productionContentOwnsNavigationBarInset(breakpoint, app.screen))
                                Modifier.navigationBarsPadding()
                            else Modifier
                        ),
                    )
                }
            }
        } else {
            Column(Modifier.fillMaxSize()) {
                ProductionTopBar(app)
                ProductionContent(
                    session,
                    breakpoint,
                    Modifier.weight(1f).then(
                        if (productionContentOwnsNavigationBarInset(breakpoint, app.screen))
                            Modifier.navigationBarsPadding()
                        else Modifier
                    ),
                )
                if (isProductionRoot(app.screen)) BottomNav(app)
            }
        }
    }
}

@Composable
private fun ProductionTopBar(app: VAppState) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .height(48.dp)
            .testTag("pdig.production-vnext.topbar"),
        color = PdigV2Colors.Surface,
        border = BorderStroke(0.5.dp, PdigV2Colors.BorderSubtle),
    ) {
        Row(
            Modifier.fillMaxSize().padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (app.canNavigateUp()) {
                Surface(
                    modifier = Modifier
                        .size(48.dp)
                        .clickable { app.navigateUp() }
                        .testTag("pdig.production-vnext.up"),
                    color = androidx.compose.ui.graphics.Color.Transparent,
                    shape = RoundedCornerShape(VRadius.Sm),
                ) {
                    androidx.compose.foundation.layout.Box(
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            Icons.Filled.KeyboardArrowLeft,
                            contentDescription = "返回上一级",
                            tint = PdigV2Colors.TextSecondary,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
            Text(
                app.screen.titleZh,
                color = PdigV2Colors.TextPrimary,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f).padding(horizontal = 8.dp),
            )
            Surface(
                modifier = Modifier
                    .size(48.dp)
                    .clickable { app.navigate(VScreen.SEARCH) }
                    .testTag("pdig.production-vnext.search.open"),
                color = androidx.compose.ui.graphics.Color.Transparent,
                shape = RoundedCornerShape(VRadius.Sm),
            ) {
                androidx.compose.foundation.layout.Box(contentAlignment = Alignment.Center) {
                    Icon(
                        Icons.Filled.Search,
                        contentDescription = "搜索",
                        tint = PdigV2Colors.TextSecondary,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
            Text(
                productionBoundaryBadge(app.screen),
                color = PdigV2Colors.PrimaryText,
                fontSize = 10.sp,
                modifier = Modifier.testTag("pdig.production-vnext.truth-badge"),
            )
        }
    }
}

@Composable
private fun ProductionContent(
    session: ProductionVNextSession,
    breakpoint: MediaBreakpoint,
    modifier: Modifier = Modifier,
) {
    val app = session.appState
    // Read Compose state so authoritative writes can request a fresh production
    // projection without storing Reality in presentation state.
    app.realityRefreshVersion
    val snapshot = session.dataSource.productionSnapshot()
    val inventory = session.dataSource.productionInventory()
    val findings = session.dataSource.productionFindings()

    if (snapshot == null || inventory == null) {
        ProductionUnavailable(
            "当前已确认数据暂不可读取",
            "当前没有可读取的正式数据；不会用演示数据代替。",
            modifier,
        )
        return
    }

    session.labContainer?.let { inventoryExtension?.sync(it, snapshot, app.realityRefreshVersion) }
    when (app.screen) {
        VScreen.NOW -> ProductionNow(
            session, app, snapshot, inventory, findings, session.dataSource.productionRecords(), modifier,
        )
        VScreen.INFRASTRUCTURE, VScreen.OVERVIEW ->
            ProductionInfrastructure(app, snapshot, inventory, findings, modifier)
        VScreen.CARDS, VScreen.NUMBERS, VScreen.ACCOUNTS, VScreen.EMAILS,
        VScreen.DEVICES, VScreen.SERVICES, VScreen.WEAKNESSES ->
            ProductionInventoryCategoryScreen(session, app.screen, modifier)
        VScreen.CARD_DETAIL ->
            ProductionCardDetail(session, inventory, app.selectedCardId, modifier)
        VScreen.NUMBER_DETAIL ->
            ProductionGenericObjectDetailScreen(
                session = session,
                detailScreen = app.screen,
                objectId = app.selectedNumberId,
                modifier = modifier,
            )
        VScreen.NUMBER_CUSTOMIZATION ->
            ProductionNumberCustomizationScreen(session, modifier)
        VScreen.ACCOUNT_DETAIL, VScreen.EMAIL_DETAIL, VScreen.DEVICE_DETAIL, VScreen.SERVICE_DETAIL ->
            ProductionGenericObjectDetailScreen(
                session = session,
                detailScreen = app.screen,
                objectId = app.selectedSecondaryObjectId,
                modifier = modifier,
            )
        VScreen.CHANGE -> ProductionChange(session, snapshot, modifier)
        VScreen.CHANGE_PHONE, VScreen.CHANGE_CARD ->
            ProductionChangePlanScreen(session, app.selectedProductionPlanId, modifier)
        VScreen.RECORDS -> ProductionRecords(session, modifier)
        VScreen.ME -> ProductionMe(session, snapshot, inventory, findings, breakpoint, modifier)
        VScreen.SETTINGS, VScreen.PERSONALIZATION ->
            ProductionPreferencesScreen(app, modifier)
        // 契约 §16 的唯一网络例外：用户自备 WebDAV。入口在「设置」里，不在主路径上。
        VScreen.WEBDAV_SYNC -> WebDavSyncContent(onBack = { app.back() })
        VScreen.SOURCES -> ProductionSources(app, inventory, modifier)
        VScreen.REVIEW -> ProductionReviewScreen(session, modifier)
        VScreen.IMPORT -> ProductionEstablishScreen(session, modifier)
        VScreen.MANUAL_ADD -> ProductionManualEstablishScreen(session, modifier)
        VScreen.MANUAL_RELATION -> ProductionManualRelationshipScreen(session, modifier)
        VScreen.SEARCH -> ProductionSearchScreen(session, modifier)
        else -> ProductionUnavailable(
            title = "该页面暂时无法读取已确认数据",
            body = "当前页面不会用演示数据替代正式记录。返回五个一级入口继续查看已接入内容。",
            modifier = modifier,
        )
    }
}

/**
 * 首页的「记一条」入口。
 *
 * 记录才是这个产品的核心动词（账单只是提案的来源）。入口放在首页，而不是藏在
 * 「我 → 建立基础设施 → 手工记录」三层之后，才符合"记录优先"。
 */
@Composable
private fun ProductionQuickRecord(onClick: () -> Unit) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .testTag("pdig.production-vnext.now.quick-record"),
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Lg),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Row(
            Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text("记一条", color = PdigV2Colors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text(
                    "银行卡、手机号、邮箱 · 批量盘点账户和服务",
                    color = PdigV2Colors.TextSecondary,
                    fontSize = 10.sp,
                )
            }
            Text("记录", color = PdigV2Colors.PrimaryText, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun ProductionNow(
    session: ProductionVNextSession,
    app: VAppState,
    snapshot: VNextProductionSnapshot,
    inventory: ProductionConsumerInventory,
    findings: com.pdig.uivnext.production.VNextProductionFindingReport?,
    records: List<com.pdig.uivnext.production.VNextProductionRecordItem>,
    modifier: Modifier,
) {
    val activePlans = snapshot.plans.count { isOngoingPlan(it.workflowState) }
    val verificationAttention = productionVerificationAttentionText(records)
    val greeting = com.pdig.uivnext.ui.r9.r9Greeting(
        java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY),
    )
    ProductionPage(
        modifier,
        greeting,
        "你的数字基础设施 · 已记录的全球上下文",
    ) {
        // The globe is the product's spatial context. Do not bury it under
        // a 9-count KPI wall: the complete classified inventory lives in Infrastructure.
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ProductionCategoryEntry("我的号码", inventory.counts.phoneIdentities, "保号与续费", true,
                { app.navigate(VScreen.NUMBERS) }, Modifier.weight(1f))
            ProductionCategoryEntry("我的卡片", inventory.counts.paymentAssets, "扣款与变更", true,
                { app.navigate(VScreen.CARDS) }, Modifier.weight(1f))
        }
        session.labContainer?.let { inventoryExtension?.entry(session, snapshot, it) }
        ProductionWorldContext(app, snapshot, inventory)

        // 记录优先：一键进入手工记录（默认「支付工具」），不必先穿过「建立基础设施」。
        ProductionQuickRecord { app.navigate(VScreen.MANUAL_ADD) }

        if (app.showUpcoming) InventoryAgenda(app, snapshot)
        ProductionSection("现在需要处理")
        if (inventory.pendingReviewCount > 0) {
            ProductionFactCard(
                title = "待复核",
                subtitle = "${inventory.pendingReviewCount} 项建议 / 候选 / 可能变化等待人工决定",
                meta = "确认前不会进入已确认数据",
                onClick = { app.navigate(VScreen.REVIEW) },
            )
        }
        if (activePlans > 0) {
            ProductionFactCard(
                title = "进行中的变更",
                subtitle = "$activePlans 个已记录计划需要继续核对和验证",
                meta = "已记录完成 ≠ 验证完成",
                onClick = { app.navigate(VScreen.CHANGE) },
            )
        }
        if (verificationAttention != null) {
            ProductionFactCard(
                title = "需要验证的操作",
                subtitle = verificationAttention,
                meta = "来自已记录的操作状态 · 完成不等于验证",
                onClick = { app.openProductionVerificationAttention() },
                testTag = "pdig.production-vnext.now.verification-attention",
            )
        }
        if (findings != null && findings.findings.isNotEmpty()) {
            ProductionFactCard(
                title = "基础设施薄弱点",
                subtitle = "${findings.findings.size} 项有已确认依据的连续性发现值得关注",
                meta = "查看证据、未知边界与下一步；不是健康评分",
                onClick = { app.navigate(VScreen.WEAKNESSES) },
            )
        }
        if (inventory.pendingReviewCount == 0 && activePlans == 0 &&
            verificationAttention == null && findings?.findings.isNullOrEmpty()
        ) {
            ProductionEmpty(
                if (findings == null)
                    "当前没有已记录的待处理复核、进行中计划或待验证操作；连续性发现暂不可读取，不能据此判断安全。"
                else
                    "当前没有已记录的复核、进行中计划、待验证操作或已报告薄弱点；未知不等于安全。"
            )
        }

        val visibleTimeline = productionNowTimeline(
            snapshot = snapshot,
            showUpcoming = app.showUpcoming,
        )
        ProductionSection(if (app.showUpcoming) "接下来 / 时间节点" else "当前关键记录")
        if (visibleTimeline.isEmpty()) {
            ProductionEmpty(
                if (app.showUpcoming)
                    "当前没有可展示的时间节点；不表示没有未来事项。"
                else
                    "尚无需要关注、已逾期或今天的记录；不表示没有未来事项。"
            )
        } else {
            var expandedTimeline by remember(app.showUpcoming) { mutableStateOf(false) }
            if (visibleTimeline.size > 8) {
                androidx.compose.material3.TextButton(onClick = { expandedTimeline = !expandedTimeline }) {
                    Text(if (expandedTimeline) "收起时间节点" else "查看全部 ${visibleTimeline.size} 个时间节点")
                }
            }
            (if (expandedTimeline) visibleTimeline else visibleTimeline.take(8)).forEach { item ->
                ProductionFactCard(
                    title = productionVisibleTimelineTitle(item.title, app.privacyMask),
                    subtitle = productionVisibleTimelineDetail(
                        item.subtitle,
                        productionTimelineStatusLabel(item.status),
                        app.privacyMask,
                    ),
                    meta = listOfNotNull(
                        item.scheduledAt?.take(10),
                        productionTimelineBucketLabel(item.bucket),
                        productionTimelineStatusLabel(item.status),
                    ).joinToString(" · "),
                )
            }
        }

        ProductionSection("你的基础设施")
        // Four contextual asset entries, not an administrative statistics grid.
        val entries = listOf(
            Triple(VScreen.CARDS, inventory.counts.paymentAssets, "支付工具"),
            Triple(VScreen.NUMBERS, inventory.counts.phoneIdentities, "手机号"),
            Triple(VScreen.ACCOUNTS, inventory.counts.accounts, "账户"),
            Triple(VScreen.SERVICES, inventory.counts.services, "服务"),
        )
        entries.chunked(2).forEach { row ->
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                row.forEach { (screen, count, label) ->
                    ProductionCategoryEntry(
                        title = label,
                        count = count,
                        state = if (count > 0) "已确认对象 · 点击查看" else "当前未记录 · 点击查看",
                        enabled = true,
                        onClick = { app.navigate(screen) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
        ProductionFactCard(
            title = "查看全部基础设施",
            subtitle = "资产、通信身份、关系与弱点统一查看",
            meta = "以已确认记录为准；搜索不到不代表不存在",
            onClick = { app.navigate(VScreen.INFRASTRUCTURE) },
        )
    }
}

internal fun productionNowTimeline(
    snapshot: VNextProductionSnapshot,
    showUpcoming: Boolean,
) = if (showUpcoming) {
    snapshot.timeline
} else {
    snapshot.timeline.filter { item ->
        item.bucket in setOf("attention", "overdue", "today")
    }
}

@Composable
private fun ProductionInfrastructure(
    app: VAppState,
    snapshot: VNextProductionSnapshot,
    inventory: ProductionConsumerInventory,
    findings: com.pdig.uivnext.production.VNextProductionFindingReport?,
    modifier: Modifier,
) {
    val selectedRegion = app.regionFilter?.let { code ->
        inventory.regions.firstOrNull { it.territoryCode == code }
    }
    val selectedMemberIds = selectedRegion?.memberObjectIds?.toSet()
    val visiblePaymentAssets = inventory.paymentAssets.filter {
        selectedMemberIds == null || it.id in selectedMemberIds
    }
    val visiblePhoneIdentities = inventory.phoneIdentities.filter {
        selectedMemberIds == null || it.id in selectedMemberIds
    }
    val visibleEmailIdentities = inventory.emailIdentities.filter {
        selectedMemberIds == null || it.id in selectedMemberIds
    }
    val visibleGenericIdentities = inventory.genericIdentityAnchors.filter {
        selectedMemberIds == null || it.id in selectedMemberIds
    }

    ProductionPage(
        modifier,
        "基础设施",
        if (selectedRegion == null)
            "只展示当前正式数据模型能够明确识别的对象类型"
        else
            "地区筛选：${TerritoryPresentationCatalog.displayName(selectedRegion.territoryCode)} · 来自已确认地区记录",
    ) {
        ProductionWorldContext(app, snapshot, inventory)
        ProductionInventorySummary(inventory)

        ProductionSection("地区事实")
        if (inventory.regions.isEmpty()) {
            ProductionEmpty("尚无已确认地区；不会从币种、号码前缀、品牌或位置推测地区。")
        } else {
            if (selectedRegion != null) {
                ProductionFactCard(
                    title = "已选：${TerritoryPresentationCatalog.displayName(selectedRegion.territoryCode)}",
                    subtitle = "${selectedRegion.objectCount} 项已确认基础设施",
                    meta = "点击返回全球范围",
                    onClick = { app.clearRegion() },
                )
            }
            inventory.regions.forEach { region ->
                ProductionFactCard(
                    title = TerritoryPresentationCatalog.displayName(region.territoryCode),
                    subtitle = "${region.objectCount} 项 · ${region.paymentAssetCount} 卡 · " +
                        "${region.phoneIdentityCount} 号 · ${region.accountCount} 账户",
                    meta = if (TerritoryPresentationCatalog.anchor(region.territoryCode) != null)
                        "已确认地区 · 可在地球定位"
                    else
                        "已确认地区 · 当前仅文字展示，不伪造坐标",
                    onClick = { app.selectRegion(region.territoryCode) },
                )
            }
        }

        ProductionSection("管理分类")
        listOf(
            Triple(
                VScreen.CARDS,
                (selectedRegion?.paymentAssetCount ?: inventory.counts.paymentAssets) as Int?,
                "已绑定",
            ),
            Triple(
                VScreen.NUMBERS,
                (selectedRegion?.phoneIdentityCount ?: inventory.counts.phoneIdentities) as Int?,
                if ((selectedRegion?.phoneIdentityCount ?: inventory.counts.phoneIdentities) > 0)
                    "已确认号码类型" else "暂无已确认手机号",
            ),
            Triple(
                VScreen.ACCOUNTS,
                (selectedRegion?.accountCount ?: inventory.counts.accounts) as Int?,
                "已绑定",
            ),
            Triple(
                VScreen.EMAILS,
                (selectedRegion?.emailIdentityCount ?: inventory.counts.emailIdentities) as Int?,
                if ((selectedRegion?.emailIdentityCount ?: inventory.counts.emailIdentities) > 0)
                    "已确认邮箱类型" else "暂无已确认邮箱",
            ),
            Triple(
                VScreen.DEVICES,
                (selectedRegion?.deviceCount ?: inventory.counts.devices) as Int?,
                "已绑定",
            ),
            Triple(
                VScreen.SERVICES,
                (selectedRegion?.serviceCount ?: inventory.counts.services) as Int?,
                "已绑定",
            ),
            Triple(
                VScreen.WEAKNESSES,
                findings?.findings?.size,
                if (findings == null) "连续性发现暂不可用"
                else "${findings.supportedTypes.size} 类已确认依据",
            ),
        ).chunked(2).forEach { row ->
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                row.forEach { (screen, count, state) ->
                    ProductionCategoryEntry(
                        title = screen.titleZh,
                        count = count,
                        state = state,
                        enabled = true,
                        onClick = { app.navigate(screen) },
                        modifier = Modifier.weight(1f),
                    )
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }

        ProductionSection("支付工具")
        if (visiblePaymentAssets.isEmpty()) {
            ProductionEmpty(
                if (selectedRegion == null) "没有已确认的支付工具。"
                else "该地区当前没有已确认的支付工具。"
            )
        } else {
            visiblePaymentAssets.forEach { card ->
                val cardMasked = app.privacyMask ||
                    (app.savedPresentationProfile("card", card.id)?.maskSensitive == true)
                ProductionFactCard(
                    title = if (cardMasked) "支付工具（已遮蔽）" else card.name,
                    subtitle = listOfNotNull(
                        productionVisibleCardIssuer(card.issuer, cardMasked),
                        productionPaymentCompactTailLabel(card.last4, cardMasked),
                    ).joinToString(" · ").ifBlank { "已确认支付工具" },
                    meta = "${card.confirmedDependencyCount} 条已确认关系",
                    onClick = { app.openCard(card.id) },
                )
            }
        }

        ProductionSection("身份对象")
        if (
            visiblePhoneIdentities.isEmpty() &&
            visibleEmailIdentities.isEmpty() &&
            visibleGenericIdentities.isEmpty()
        ) {
            ProductionEmpty(
                if (selectedRegion == null) "没有已确认的身份对象。"
                else "该地区当前没有已确认的身份对象。"
            )
        } else {
            visiblePhoneIdentities.forEach { identity ->
                val item = snapshot.objects.first { it.id == identity.id }
                ProductionFactCard(
                    title = productionVisibleObjectName(item, app.privacyMask),
                    subtitle = "手机号身份 · ${productionIdentityBasisLabel(identity.verificationBasisType)}",
                    meta = "${identity.confirmedDependencyCount} 条已确认关系",
                    onClick = { app.openNumber(identity.id) },
                )
            }
            visibleEmailIdentities.forEach { identity ->
                val item = snapshot.objects.first { it.id == identity.id }
                ProductionFactCard(
                    title = productionVisibleObjectName(item, app.privacyMask),
                    subtitle = "邮箱身份 · ${productionIdentityBasisLabel(identity.verificationBasisType)}",
                    meta = "${identity.confirmedDependencyCount} 条已确认关系",
                    onClick = { app.openSecondaryObject(VScreen.EMAIL_DETAIL, identity.id) },
                )
            }
            visibleGenericIdentities.forEach { identity ->
                ProductionFactCard(
                    title = productionVisibleObjectName(
                        item = snapshot.objects.first { it.id == identity.id },
                        privacyMask = app.privacyMask,
                    ),
                    subtitle = if (app.privacyMask)
                        "通用身份对象 · 标识已按本机偏好遮蔽"
                    else
                        "通用身份对象 · 身份类型尚未确认",
                    meta = "${identity.confirmedDependencyCount} 条已确认关系",
                )
            }
        }
    }
}

@Composable
private fun ProductionCardDetail(
    session: ProductionVNextSession,
    inventory: ProductionConsumerInventory,
    cardId: String?,
    modifier: Modifier,
) {
    val card = inventory.paymentAssets.firstOrNull { it.id == cardId }
    if (card == null) {
        ProductionUnavailable(
            "未找到该支付工具",
            "对象不存在、已归档或当前正式数据不足；不会用演示卡片替代。",
            modifier,
        )
        return
    }
    val app = session.appState
    val snapshot = session.dataSource.productionSnapshot()
    val cardObject = snapshot?.objects?.firstOrNull { it.id == card.id }
    val presentation = app.savedPresentationProfile("card", card.id)
    val cardPrivacyMask = app.privacyMask || (presentation?.maskSensitive == true)
    val impact = session.dataSource.productionImpact(card.id)
    val related = snapshot?.confirmedDependencies.orEmpty().filter {
        it.fromId == card.id || it.toId == card.id
    }
    ProductionPage(modifier, if (cardPrivacyMask) "支付工具（已遮蔽）" else card.name, "支付工具 · 已确认数据") {
        if (cardObject != null) {
            ProductionPaymentAssetFace(
                asset = cardObject,
                presentation = presentation,
                privacyMask = cardPrivacyMask,
            )
            ProductionCardAppearanceEditor(
                profile = presentation ?: app.presentationProfile("card", card.id, "minimal"),
                onSave = app::savePresentationProfile,
            )
        }

        ProductionFactCard(
            title = productionVisibleCardIssuer(card.issuer, cardPrivacyMask),
            subtitle = productionPaymentTailLabel(card.last4, cardPrivacyMask),
            meta = "${card.confirmedDependencyCount} 条已确认关系",
        )

        if (snapshot != null && cardObject != null) InventoryLinks(app, snapshot, cardObject)
        ProductionSection("用卡周期")
        val lifecycleFacts = listOfNotNull(
            card.annualFeeAmount?.let { amount ->
                val currency = card.annualFeeCurrency ?: "币种未记录"
                "年费" to "$currency $amount"
            },
            card.billingDay?.let { "账单日" to "每月 $it 日" },
            card.paymentDueDay?.let { "还款日" to "每月 $it 日" },
            card.autopayMode?.let { "自动还款" to it },
        )
        if (lifecycleFacts.isEmpty() && card.annualFeeSchedule == null) {
            ProductionEmpty("尚未记录受治理的卡片生命周期资料；未知字段保持未记录。")
        } else {
            lifecycleFacts.forEach { (label, value) ->
                ProductionFactCard(
                    title = label,
                    subtitle = if (cardPrivacyMask) "已遮蔽" else value,
                    meta = "已确认的维护资料",
                )
            }
            card.annualFeeSchedule?.let { schedule ->
                ProductionFactCard(
                    title = "年费检查节点",
                    subtitle = productionMaintenanceScheduleLabel(schedule),
                    meta = if (schedule.state == "needs_review") "需要核对" else "已记录计划",
                )
            }
        }
        if (cardObject != null) {
            ProductionCardMaintenanceControls(session, cardObject)
        }

        ProductionSection("已确认关系")
        if (cardObject != null && snapshot != null && related.isNotEmpty()) {
            ProductionRelationshipConstellation(snapshot, cardObject, app)
        }
        if (related.isEmpty()) {
            ProductionEmpty("当前没有已确认关系；这不表示外部没有关联，只表示这里尚未记录。")
        } else {
            related.forEach { dep ->
                val outward = dep.fromId == card.id
                ProductionFactCard(
                    title = productionVisibleRelationPeerName(
                        snapshot, if (outward) dep.toId else dep.fromId,
                        if (outward) dep.toName else dep.fromName, app,
                    ),
                    subtitle = listOf(
                        if (outward) "从此卡指向" else "指向此卡",
                        productionRelationLabel(dep.relation),
                        productionCapabilityLabel(dep.capability),
                    ).joinToString(" · "),
                    meta = productionCriticalityLabel(dep.criticality),
                )
            }
        }

        ProductionSection("如果它发生变化？")
        if (impact == null) {
            ProductionEmpty("当前没有可用的正式影响分析；不会以关系数量代替连续性判断。")
        } else {
            val grouped = impact.targets.groupingBy { it.status }.eachCount()
            val ordered = listOf(
                "must_change" to productionImpactStatusLabel("must_change"),
                "needs_review" to productionImpactStatusLabel("needs_review"),
                "degraded" to productionImpactStatusLabel("degraded"),
                "backup_path" to productionImpactStatusLabel("backup_path"),
                "unaffected" to productionImpactStatusLabel("unaffected"),
                "unknown" to productionImpactStatusLabel("unknown"),
            )
            val facts = ordered.mapNotNull { (status, label) ->
                grouped[status]?.let { it to label }
            }
            if (facts.isEmpty()) {
                ProductionEmpty("当前影响分析没有可展示的受影响对象；这不等于安全。")
            } else {
                facts.chunked(3).forEach { ProductionMetricRow(it) }
            }

            if (impact.checklist.isNotEmpty()) {
                ProductionSection("核对清单")
                impact.checklist.forEach { item ->
                    ProductionFactCard(
                        title = productionVisibleImpactText(item.title, cardPrivacyMask, isTitle = true),
                        subtitle = productionVisibleImpactText(item.detail, cardPrivacyMask, isTitle = false),
                        meta = item.level,
                    )
                }
            }
        }

        ProductionSection("变更")
        listOf("replace_payment_card", "expiring_payment_card", "close_payment_instrument").forEach { scenario ->
            ProductionCardChangeEntry(
                session = session,
                cardId = card.id,
                scenario = scenario,
                plans = snapshot?.plans.orEmpty(),
            )
        }

        ProductionBoundaryNote(
            "年费、账单日、还款日与自动还款只来自已确认的维护资料；分期摘要仍不在正式数据范围内，不会从账单、交易或参考图推断。"
        )
    }
}

private fun productionMaintenanceScheduleLabel(
    schedule: com.pdig.uivnext.production.VNextProductionMaintenanceSchedule,
): String = when (schedule.cadenceKind) {
    "one_time" -> schedule.dueAt ?: "日期未记录"
    "monthly_day" -> schedule.dayOfMonth?.let { "每月 $it 日" } ?: "每月节点"
    "yearly_month_day" -> if (schedule.month != null && schedule.day != null)
        "每年 ${schedule.month} 月 ${schedule.day} 日"
    else "年度节点"
    "interval_days" -> if (schedule.intervalDays != null)
        "每 ${schedule.intervalDays} 天" +
            (schedule.anchorDate?.let { " · 锚点 $it" } ?: "")
    else "周期节点"
    "manual_only" -> "手动维护"
    else -> "已记录维护计划"
}

@Composable
private fun ProductionChange(
    session: ProductionVNextSession,
    snapshot: VNextProductionSnapshot,
    modifier: Modifier,
) {
    val app = session.appState
    ProductionPage(modifier, "变更", "已记录变更计划") {
        if (snapshot.plans.isEmpty()) {
            ProductionEmpty("当前没有已记录变更计划。")
        } else {
            snapshot.plans.forEach { plan ->
                val detail = session.dataSource.productionPlan(plan.id)
                val targetMasked = detail == null || productionChangeTargetMasked(
                    app, detail.scenario, detail.targetNodeId,
                )
                val routeSupported = detail?.scenario?.let(::productionPlanDestination) != null
                val routeNotice = when {
                    detail == null -> "计划详情暂不可读取 · 保留计划摘要"
                    !routeSupported -> "当前版本尚无此类型的计划详情 · 仅展示摘要"
                    else -> null
                }
                ProductionFactCard(
                    title = if (detail == null) "变更计划详情暂不可读取"
                    else productionVisiblePlanTitle(detail.title, targetMasked),
                    subtitle = "${productionScenarioLabel(plan.scenario)} · ${productionWorkflowStateLabel(plan.workflowState)}",
                    meta = listOfNotNull(
                        "数据版本 ${plan.lastAnalyzedRevision}",
                        plan.effectiveDate,
                        routeNotice,
                    ).joinToString(" · "),
                    onClick = if (routeSupported) {
                        {
                            // Change Center and Records use the same governed
                            // route policy. An earlier list read cannot authorize
                            // a later navigation if the plan changed meanwhile.
                            val latest = session.dataSource.productionPlan(plan.id)
                            if (latest != null &&
                                productionPlanDestination(latest.scenario) != null
                            ) app.openProductionPlan(latest.id, latest.scenario)
                        }
                    } else null,
                )
            }
        }
        ProductionSection("准备新变更")
        ProductionFactCard(
            title = "更换支付卡",
            subtitle = "选卡后可更换、检查到期或模拟注销",
            meta = "在卡片详情中选择变更类型",
            onClick = { app.navigate(VScreen.CARDS) },
        )
        ProductionFactCard(
            title = "更换手机号",
            subtitle = "从“号码”进入已确认手机号身份后分析影响并建立计划",
            meta = "仅已确认的手机号类型可进入；不会把通用身份对象猜成手机号",
            onClick = { app.navigate(VScreen.NUMBERS) },
        )

        ProductionBoundaryNote(
            "执行动作必须经过正式变更流程；打开页面不会自动记录完成或验证。"
        )
    }
}

@Composable
private fun ProductionRecords(
    session: ProductionVNextSession,
    modifier: Modifier,
) {
    val records = session.dataSource.productionRecords()
    val app = session.appState
    val scope = app.productionRecordsScope
    val visibleRecords = productionRecordsForScope(records, scope)
    var navigationNotice by remember(session, scope) { mutableStateOf<String?>(null) }
    ProductionPage(modifier, "记录", "已记录的操作与验证证据 · 按计划分组") {
        ProductionBoundaryNote(
            "记录按计划和动作分组，不代表按事件发生时间排序。" +
                "“已记录完成”和“已验证”是两个独立状态，缺少证据引用时如实说明。"
        )
        navigationNotice?.let { ProductionBoundaryNote(it) }
        if (records.isEmpty()) {
            ProductionEmpty("当前没有已完成或待验证的记录。没有记录不代表没有历史。")
        } else {
            ProductionSection("验证状态")
            Row(
                Modifier.fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .testTag("pdig.production-vnext.records.status-filters"),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                ProductionRecordScope.entries.forEach { option ->
                    val selected = option == scope
                    Surface(
                        modifier = Modifier.defaultMinSize(minHeight = 48.dp)
                            .selectable(
                                selected = selected,
                                role = Role.Tab,
                                onClick = { app.productionRecordsScope = option },
                            )
                            .testTag("pdig.production-vnext.records.scope.${option.name.lowercase()}"),
                        color = if (selected) PdigV2Colors.PrimarySoft else PdigV2Colors.Surface,
                        shape = RoundedCornerShape(VRadius.Md),
                        border = BorderStroke(
                            1.dp,
                            if (selected) PdigV2Colors.PrimaryBright
                            else PdigV2Colors.BorderSubtle,
                        ),
                    ) {
                        Text(
                            "${option.label} ${productionRecordScopeCount(records, option)}",
                            Modifier.padding(horizontal = 12.dp, vertical = 13.dp),
                            color = if (selected) PdigV2Colors.PrimaryText
                                else PdigV2Colors.TextSecondary,
                            fontSize = 12.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                        )
                    }
                }
            }
            if (visibleRecords.isEmpty()) {
                ProductionEmpty("当前筛选下没有已记录的操作；不表示其他状态或未记录历史不存在。")
            } else {
                ProductionSection("验证轨迹 · ${visibleRecords.size} 项")
            }
            productionRecordsByPlan(visibleRecords).forEach { group ->
                // Records are another view of the same governed ChangePlan.
                // Global-only masking would leak a locally masked phone/card
                // through the plan's cached title and action labels.
                val detail = session.dataSource.productionPlan(group.first().planId)
                val supportedRoute = detail?.scenario?.let(::productionPlanDestination) != null
                val masked = productionRecordPlanMask(
                    planReadable = detail != null,
                    targetMasked = detail?.let {
                        productionChangeTargetMasked(
                            session.appState, it.scenario, it.targetNodeId,
                        )
                    } ?: false,
                )
                ProductionRecordPlanGroup(
                    items = group,
                    privacyMask = masked,
                    onOpenPlan = if (supportedRoute) {
                        {
                            // The record is not the source of plan authority:
                            // re-read the real plan before routing to details.
                            val latest = session.dataSource.productionPlan(group.first().planId)
                            when {
                                latest == null ->
                                    navigationNotice = "该变更计划目前无法读取；记录仍保留，但不能从旧标题进入。"
                                productionPlanDestination(latest.scenario) == null ->
                                    navigationNotice = "当前版本暂不支持打开此变更类型；记录仍可核对。"
                                else -> session.appState.openProductionPlan(latest.id, latest.scenario)
                            }
                        }
                    } else null,
                    openableActionIds = if (supportedRoute) {
                        detail?.actions?.map { it.id }?.toSet() ?: emptySet()
                    } else emptySet(),
                    unavailableActionExplanation = { actionId ->
                        productionRecordNavigationNote(
                            planReadable = detail != null,
                            routeSupported = supportedRoute,
                            actionPresent = detail?.actions?.any { it.id == actionId } == true,
                        )
                    },
                    onOpenAction = if (supportedRoute) {
                        { actionId ->
                            // Re-read both plan and action at tap time: a cached
                            // record may outlive the current governed plan.
                            val latest = session.dataSource.productionPlan(group.first().planId)
                            when {
                                latest == null ->
                                    navigationNotice = "当前正式计划无法读取；记录仍可核对。"
                                productionPlanDestination(latest.scenario) == null ->
                                    navigationNotice = "当前版本暂不支持打开此变更类型的步骤。"
                                latest.actions.none { it.id == actionId } ->
                                    navigationNotice = "这条记录对应的步骤已变化；请重新核对当前正式计划。"
                                else -> session.appState.openProductionPlan(
                                    latest.id, latest.scenario, focusActionId = actionId,
                                )
                            }
                        }
                    } else null,
                )
            }
        }
        ProductionBoundaryNote(
            "发生时间未记录不等于今天；未来事项与尚未处理的关注项留在“现在”。"
        )
    }
}

@Composable
private fun ProductionMe(
    session: ProductionVNextSession,
    snapshot: VNextProductionSnapshot,
    inventory: ProductionConsumerInventory,
    findings: com.pdig.uivnext.production.VNextProductionFindingReport?,
    breakpoint: MediaBreakpoint,
    modifier: Modifier,
) {
    val app = session.appState
    val records = session.dataSource.productionRecords()
    val activePlans = snapshot.plans.count { isOngoingPlan(it.workflowState) }
    val pendingVerification = records.count {
        it.state == VNextProductionRecordState.PENDING_VERIFICATION ||
            it.state == VNextProductionRecordState.VERIFICATION_FAILED
    }
    val findingCount = findings?.findings?.size

    ProductionPage(modifier, "我", "我的数字生活 · 正式数据工作区") {
        ProductionMetricRow(
            listOf(
                snapshot.revision to "数据版本",
                activePlans to "进行中变更",
                inventory.pendingReviewCount to "待复核",
            ),
        )

        if (breakpoint == MediaBreakpoint.COMPACT) {
            Column(
                Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                ProductionMeContinuityPanel(
                    app = app,
                    activePlans = activePlans,
                    pendingReview = inventory.pendingReviewCount,
                    pendingVerification = pendingVerification,
                    findingCount = findingCount,
                    supportedFindingTypes = findings?.supportedTypes?.size,
                )
                ProductionMeInfrastructurePanel(app, inventory)
                ProductionMeControlPanel(app, inventory)
            }
        } else {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Column(
                    Modifier.weight(1.15f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    ProductionMeContinuityPanel(
                        app = app,
                        activePlans = activePlans,
                        pendingReview = inventory.pendingReviewCount,
                        pendingVerification = pendingVerification,
                        findingCount = findingCount,
                        supportedFindingTypes = findings?.supportedTypes?.size,
                    )
                    ProductionMeInfrastructurePanel(app, inventory)
                }
                Column(
                    Modifier.weight(0.85f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    ProductionMeControlPanel(app, inventory)
                    ProductionBoundaryNote(
                        "地区仍受正式能力范围限制；号码 / 邮箱只在已确认的类型范围内进入专用身份面，仍不会用名称、格式、币种或服务商猜测。"
                    )
                }
            }
        }

        ProductionBoundaryNote(
            "这里展示的对象、关系、计划、发现与记录来自当前正式数据链；预览用的生命周期和地区演示数据不会混入正式记录。"
        )
    }
}

@Composable
private fun ProductionMeContinuityPanel(
    app: VAppState,
    activePlans: Int,
    pendingReview: Int,
    pendingVerification: Int,
    findingCount: Int?,
    supportedFindingTypes: Int?,
) {
    Surface(
        modifier = Modifier.fillMaxWidth().testTag("pdig.production-vnext.me.continuity"),
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Xl),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            ProductionSection("连续性工作")
            ProductionMeLine(
                value = activePlans.toString(),
                title = "进行中的变更",
                detail = if (activePlans == 0) "当前没有已记录进行中计划" else "查看变更计划",
                onClick = { app.navigate(VScreen.CHANGE) },
            )
            ProductionMeLine(
                value = pendingReview.toString(),
                title = "待复核",
                detail = if (pendingReview == 0) "当前没有待人工决定项" else "关系建议 / 对象候选 / 现状漂移等待决定",
                onClick = { app.navigate(VScreen.REVIEW) },
            )
            ProductionMeLine(
                value = pendingVerification.toString(),
                title = "待验证 / 验证失败",
                detail = "完成不等于验证",
                onClick = { app.navigate(VScreen.RECORDS) },
            )
            ProductionMeLine(
                value = findingCount?.toString() ?: "—",
                title = "连续性发现",
                detail = if (findingCount == null)
                    "连续性发现当前不可读取"
                else "${supportedFindingTypes ?: 0} 类已确认依据 · 不产生健康分",
                onClick = { app.navigate(VScreen.WEAKNESSES) },
            )
        }
    }
}

@Composable
private fun ProductionMeInfrastructurePanel(
    app: VAppState,
    inventory: ProductionConsumerInventory,
) {
    Surface(
        modifier = Modifier.fillMaxWidth().testTag("pdig.production-vnext.me.infrastructure"),
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Xl),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            ProductionSection("我的基础设施")
            ProductionMetricRow(
                listOf(
                    inventory.counts.paymentAssets to "支付工具",
                    (inventory.counts.phoneIdentities + inventory.counts.emailIdentities +
                        inventory.counts.genericIdentityAnchors) to "身份对象",
                    inventory.counts.accounts to "账户",
                ),
            )
            ProductionMetricRow(
                listOf(
                    inventory.counts.devices to "设备",
                    inventory.counts.services to "服务",
                    inventory.counts.memberships + inventory.counts.customObjects to "其他",
                ),
            )
            ProductionFactCard(
                title = "管理基础设施",
                subtitle = "进入已确认对象、关系与影响分析",
                meta = "已确认的手机号 / 邮箱进入专用身份页；其他仍按通用身份对象处理",
                onClick = { app.navigate(VScreen.INFRASTRUCTURE) },
            )
        }
    }
}

@Composable
private fun ProductionMeControlPanel(
    app: VAppState,
    inventory: ProductionConsumerInventory,
) {
    Surface(
        modifier = Modifier.fillMaxWidth().testTag("pdig.production-vnext.me.controls"),
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Xl),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            ProductionSection("我的管理")
            if (inventory.pendingReviewCount > 0) {
                ProductionFactCard(
                    title = "待复核",
                    subtitle = "${inventory.pendingReviewCount} 项等待人工决定",
                    meta = "确认前不会进入已确认数据",
                    onClick = { app.navigate(VScreen.REVIEW) },
                )
            }
            ProductionFactCard(
                title = "数据源",
                subtitle = "${inventory.activeSourceCount} 个活跃数据源",
                meta = "查看已记录来源与边界",
                onClick = { app.navigate(VScreen.SOURCES) },
            )
            ProductionFactCard(
                title = "建立基础设施",
                subtitle = "手工记录对象 / 关系或导入文件",
                meta = "所有写入都经过正式确认",
                onClick = { app.navigate(VScreen.IMPORT) },
            )
            ProductionFactCard(
                title = "隐私与偏好",
                subtitle = if (app.privacyMask) "敏感信息遮蔽：已开启" else "敏感信息遮蔽：已关闭",
                meta = "本机显示偏好，不修改已确认记录",
                onClick = { app.navigate(VScreen.SETTINGS) },
            )
            ProductionFactCard(
                title = "搜索",
                subtitle = "搜索已确认对象 / 计划 / 数据来源",
                meta = "未找到不等于外部不存在",
                onClick = { app.navigate(VScreen.SEARCH) },
            )
        }
    }
}

@Composable
private fun ProductionMeLine(
    value: String,
    title: String,
    detail: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 62.dp)
            .clickable(onClick = onClick),
        color = PdigV2Colors.SurfaceRaised,
        shape = RoundedCornerShape(VRadius.Md),
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(11.dp),
        ) {
            Text(
                value,
                color = PdigV2Colors.PrimaryText,
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, color = PdigV2Colors.TextPrimary, fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold)
                Text(detail, color = PdigV2Colors.TextMuted, fontSize = 9.sp)
            }
            Text("›", color = PdigV2Colors.PrimaryBright, fontSize = 17.sp)
        }
    }
}

@Composable
private fun ProductionSources(
    app: VAppState,
    inventory: ProductionConsumerInventory,
    modifier: Modifier,
) {
    ProductionPage(modifier, "数据源", "已记录数据来源") {
        if (inventory.sources.isEmpty()) {
            ProductionEmpty("当前没有已记录的数据来源。")
        } else {
            inventory.sources.forEach { source ->
                ProductionFactCard(
                    title = productionVisibleSourceTitle(source.label, app.privacyMask),
                    subtitle = productionSourceStateLabel(source.state),
                    meta = source.lastIngestedAt?.take(10) ?: "最近导入时间未记录",
                )
            }
        }
        ProductionBoundaryNote(
            "数据来源存在不等于依赖已确认；导入产生的建议、候选对象和可能变化仍需人工复核。"
        )
        ProductionFactCard(
            title = "建立基础设施",
            subtitle = "手工记录 / 文件导入 · 需明确确认",
            meta = "对象建立不自动创建依赖关系",
            onClick = { app.navigate(VScreen.IMPORT) },
        )
    }
}

@Composable
private fun ProductionCategoryEntry(
    title: String,
    count: Int?,
    state: String,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier
            .defaultMinSize(minHeight = 78.dp)
            .then(if (enabled) Modifier.clickable(onClick = onClick) else Modifier),
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Lg),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Column(
            Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    title,
                    color = PdigV2Colors.TextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                )
                if (count != null) {
                    Text(
                        count.toString(),
                        color = PdigV2Colors.PrimaryText,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
            Text(
                state,
                color = if (count != null) PdigV2Colors.TextSecondary else PdigV2Colors.TextMuted,
                fontSize = 9.sp,
            )
        }
    }
}

@Composable
private fun ProductionInventorySummary(inventory: ProductionConsumerInventory) {
    val facts = listOf(
        inventory.counts.paymentAssets to "支付工具",
        inventory.counts.phoneIdentities to "号码",
        inventory.counts.emailIdentities to "邮箱",
        inventory.counts.genericIdentityAnchors to "通用身份",
        inventory.counts.accounts to "账户",
        inventory.counts.services to "服务",
        inventory.counts.devices to "设备",
        inventory.counts.memberships to "会员",
        inventory.counts.customObjects to "其他",
    )
    facts.chunked(3).forEach { row ->
        ProductionMetricRow(row)
    }
}

@Composable
private fun ProductionPage(
    modifier: Modifier,
    title: String,
    subtitle: String,
    content: @Composable () -> Unit,
) {
    androidx.compose.foundation.lazy.LazyColumn(
        modifier = modifier.fillMaxSize().testTag("pdig.production-vnext.page"),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(title, color = PdigV2Colors.TextPrimary, fontSize = 23.sp, fontWeight = FontWeight.Bold)
                Text(subtitle, color = PdigV2Colors.TextMuted, fontSize = 12.sp)
            }
        }
        item { content() }
        item { Spacer(Modifier.height(8.dp)) }
    }
}

@Composable
private fun ProductionMetricRow(facts: List<Pair<Int, String>>) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        facts.forEach { (value, label) ->
            Surface(
                modifier = Modifier.weight(1f).defaultMinSize(minHeight = 68.dp),
                color = PdigV2Colors.Surface,
                shape = RoundedCornerShape(VRadius.Lg),
                border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
            ) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(value.toString(), color = PdigV2Colors.TextPrimary, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    Text(label, color = PdigV2Colors.TextMuted, fontSize = 10.sp)
                }
            }
        }
    }
}

@Composable
private fun ProductionSection(title: String) {
    Text(title, color = PdigV2Colors.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold)
}

@Composable
internal fun ProductionFactCard(
    title: String,
    subtitle: String,
    meta: String,
    onClick: (() -> Unit)? = null,
    testTag: String? = null,
) {
    val cardModifier = Modifier
        .fillMaxWidth()
        .defaultMinSize(minHeight = 48.dp)
        .then(if (onClick == null) Modifier else Modifier.clickable(onClick = onClick))
        .then(if (testTag == null) Modifier else Modifier.testTag(testTag))
    Surface(
        modifier = cardModifier,
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Lg),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Column(Modifier.padding(13.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, color = PdigV2Colors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            Text(subtitle, color = PdigV2Colors.TextSecondary, fontSize = 11.sp)
            if (meta.isNotBlank()) Text(meta, color = PdigV2Colors.TextMuted, fontSize = 10.sp)
        }
    }
}

@Composable
private fun ProductionBoundaryNote(text: String) {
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
private fun ProductionEmpty(text: String) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = PdigV2Colors.SurfaceRaised,
        shape = RoundedCornerShape(VRadius.Md),
    ) {
        Text(text, Modifier.padding(13.dp), color = PdigV2Colors.TextMuted, fontSize = 11.sp)
    }
}

@Composable
private fun ProductionUnavailable(title: String, body: String, modifier: Modifier) {
    Column(
        modifier.fillMaxSize().padding(24.dp).testTag("pdig.production-vnext.unavailable"),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(title, color = PdigV2Colors.TextPrimary, fontSize = 18.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        Text(body, color = PdigV2Colors.TextSecondary, fontSize = 12.sp)
    }
}

private fun productionBoundaryBadge(screen: VScreen): String = when (screen) {
    VScreen.REVIEW -> "待复核 · 未进入已确认数据"
    VScreen.SETTINGS, VScreen.PERSONALIZATION -> "本机呈现偏好"
    VScreen.IMPORT, VScreen.MANUAL_ADD, VScreen.MANUAL_RELATION -> "建立 · 需明确确认"
    VScreen.SEARCH -> "搜索已记录数据"
    // 这一页不展示已确认数据，展示的是你自己填的端点与凭据状态。
    VScreen.WEBDAV_SYNC -> "自备端点 · 只在你点击时上传"
    VScreen.CHANGE_PHONE, VScreen.CHANGE_CARD -> "变更计划 · 正式状态"
    else -> "已确认数据"
}

/**
 * Bottom system-inset ownership:
 * - compact primary roots delegate it to BottomNav;
 * - compact child/detail screens have no BottomNav, so content owns it;
 * - medium/expanded use the rail instead of BottomNav, so content owns it.
 */
internal fun productionContentOwnsNavigationBarInset(
    breakpoint: MediaBreakpoint,
    screen: VScreen,
): Boolean = breakpoint != MediaBreakpoint.COMPACT || !isProductionRoot(screen)

private fun isProductionRoot(screen: VScreen): Boolean =
    screen in setOf(
        VScreen.NOW,
        VScreen.INFRASTRUCTURE,
        VScreen.CHANGE,
        VScreen.RECORDS,
        VScreen.ME,
    )
