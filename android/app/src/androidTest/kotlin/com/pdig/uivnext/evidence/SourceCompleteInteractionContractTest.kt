package com.pdig.uivnext.evidence

import android.app.Application
import android.content.Context
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.uivnext.VNextApp
import com.pdig.uivnext.VNextShellViewModel
import com.pdig.uivnext.createVNextAppState
import com.pdig.uivnext.model.PresentationProfile
import com.pdig.uivnext.model.VGlobeState
import com.pdig.uivnext.model.VScreen
import com.pdig.uivnext.model.VTestIds
import com.pdig.uivnext.ui.PresentationProfileStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Source-complete interaction validation（任务书 §19/§20/§21/§22/§32/§33/§35）。
 *
 * 使用真实生产路径 [VNextShellViewModel]（真实 PresentationProfileStore /
 * WorkspacePreferenceStore）验证：
 * - card/number profile 保存 → 磁盘 store → 全新 ViewModel（模拟进程重启）恢复 → 渲染复用；
 * - workspace 偏好跨重建保留；
 * - Studio Save 按钮真实点击 → 落盘；
 * - Search 结果导航 + Back 回 Search；
 * - Region select / filter 传播 / clear；
 * - Card / Number Detail back stack；
 * - Region Drawer Back 仅关闭详情层并保留地区上下文；
 * - Change 三投影（After = Plan Projection）。
 */
@RunWith(AndroidJUnit4::class)
class SourceCompleteInteractionContractTest {

    @get:Rule
    val compose = createComposeRule()

    private fun target() = InstrumentationRegistry.getInstrumentation().targetContext
    private fun app(): Application = target().applicationContext as Application

    private fun clearStores() {
        target().getSharedPreferences("pdig_ui_vnext_presentation", Context.MODE_PRIVATE)
            .edit().clear().commit()
        target().getSharedPreferences("pdig_ui_vnext_workspace", Context.MODE_PRIVATE)
            .edit().clear().commit()
    }

    private fun cardOceanProfile(): PresentationProfile =
        PresentationProfile.defaultFor("card", "card-cn-2", "region").copy(
            backgroundKind = "r10-art",
            backgroundValue = "ocean",
            maskSensitive = true,
        )

    private fun numberTravelProfile(): PresentationProfile =
        PresentationProfile.defaultFor("phoneNumber", "num-cn-1", "country").copy(
            themeId = "travel",
            backgroundValue = "travel",
            material = "paper",
            maskSensitive = true,
        )

    @Test
    fun cardProfileSavePersistsAcrossRecreationAndRenders() {
        clearStores()
        val vm1 = VNextShellViewModel(app())
        vm1.app.savePresentationProfile(cardOceanProfile())

        // 1) 保存后立即存在于真实 store
        val saved = PresentationProfileStore(target()).loadAll()["card::card-cn-2"]
        assertNotNull("profile must be in store after save", saved)
        assertEquals("r10-art", saved!!.backgroundKind)
        assertEquals("ocean", saved.backgroundValue)
        assertTrue("mask must persist", saved.maskSensitive)

        // 2) 全新 ViewModel（= 进程重启后从磁盘重建）恢复同一 profile
        val vm2 = VNextShellViewModel(app())
        val restored = vm2.app.savedPresentationProfile("card", "card-cn-2")
        assertNotNull("restart must restore card profile", restored)
        assertEquals("r10-art", restored!!.backgroundKind)
        assertEquals("ocean", restored.backgroundValue)
        assertTrue(restored.maskSensitive)

        // 3) 重启后的 Card Detail 渲染不崩溃且使用保存后的主题（identity 节点存在）
        vm2.app.openCard("card-cn-2")
        compose.setContent { VNextApp(vm2.app) }
        compose.waitForIdle()
        val identityNodes = compose.onAllNodesWithTag(VTestIds.CARD_DETAIL_IDENTITY, useUnmergedTree = true)
            .fetchSemanticsNodes()
        assertTrue("card detail identity must render", identityNodes.isNotEmpty())
        assertEquals("ocean", vm2.app.presentationProfile("card", "card-cn-2", "region").backgroundValue)
    }

    @Test
    fun numberProfileSavePersistsAcrossRecreationAndRenders() {
        clearStores()
        val vm1 = VNextShellViewModel(app())
        vm1.app.savePresentationProfile(numberTravelProfile())

        val saved = PresentationProfileStore(target()).loadAll()["phoneNumber::num-cn-1"]
        assertNotNull("profile must be in store after save", saved)
        assertEquals("travel", saved!!.themeId)
        assertEquals("paper", saved.material)
        assertTrue("mask must persist", saved.maskSensitive)

        val vm2 = VNextShellViewModel(app())
        val restored = vm2.app.savedPresentationProfile("phoneNumber", "num-cn-1")
        assertNotNull("restart must restore number profile", restored)
        assertEquals("travel", restored!!.themeId)
        assertEquals("paper", restored.material)
        assertTrue(restored.maskSensitive)

        vm2.app.openNumber("num-cn-1")
        compose.setContent { VNextApp(vm2.app) }
        compose.waitForIdle()
        compose.onNodeWithTag(VTestIds.NUMBER_DETAIL_HERO, useUnmergedTree = true).fetchSemanticsNode()
        assertEquals("travel", vm2.app.presentationProfile("phoneNumber", "num-cn-1", "country").themeId)
    }

    @Test
    fun workspacePreferencesPersistAcrossRecreation() {
        clearStores()
        val vm1 = VNextShellViewModel(app())
        vm1.app.privacyMask = false
        vm1.app.reduceMotion = true
        vm1.app.railExpanded = false
        vm1.app.showUpcoming = false

        // VAppState setter 同步调用 persistWorkspacePreferences() → 真实 store
        val vm2 = VNextShellViewModel(app())
        assertFalse("privacyMask restored", vm2.app.privacyMask)
        assertTrue("reduceMotion restored", vm2.app.reduceMotion)
        assertFalse("railExpanded restored", vm2.app.railExpanded)
        assertFalse("showUpcoming restored", vm2.app.showUpcoming)
    }

    @Test
    fun cardImageSaveFlowPersistsThroughSaveButton() {
        clearStores()
        val vm = VNextShellViewModel(app())
        vm.app.evidenceThemeId = "ocean"
        vm.app.openCardCustomization("card-cn-2")
        compose.setContent { VNextApp(vm.app) }
        compose.waitForIdle()

        compose.onNodeWithTag("pdig.r10.card-art.choice.ocean", useUnmergedTree = true)
            .fetchSemanticsNode()
        compose.onNodeWithTag("pdig.r10.card-art.choose-photo", useUnmergedTree = true)
            .fetchSemanticsNode()

        compose.onNodeWithText("保存卡面并返回", useUnmergedTree = true).performClick()
        compose.waitForIdle()

        val saved = PresentationProfileStore(target()).loadAll()["card::card-cn-2"]
        assertNotNull("save button must persist profile", saved)
        assertEquals("r10-art", saved!!.backgroundKind)
        assertEquals("ocean", saved.backgroundValue)
    }

    @Test
    fun searchResultNavigationAndBackToSearch() {
        val app = createVNextAppState()
        app.navigate(VScreen.SEARCH)
        app.navigateFromSearch(VScreen.CARDS)
        assertEquals("CARDS", app.screen.name)
        app.back()
        assertEquals("SEARCH", app.screen.name)
    }

    @Test
    fun searchQueryShowsCardResult() {
        val app = createVNextAppState().apply { navigate(VScreen.SEARCH) }
        compose.setContent { VNextApp(app) }
        compose.waitForIdle()
        compose.onNode(SemanticsMatcher.expectValue(SemanticsProperties.EditableText, AnnotatedString(""))).performTextInput("招商")
        compose.waitForIdle()
        val results = compose.onAllNodesWithTag("pdig.search.result", useUnmergedTree = true)
            .fetchSemanticsNodes()
        assertTrue("query 招商 must produce results", results.isNotEmpty())
    }

    @Test
    fun unnamedNumberShowsItsIdentityOnceAndMaskedValueNeverEchoesRawNumber() {
        val app = createVNextAppState().apply { privacyMask = false; navigate(VScreen.NUMBERS) }
        compose.setContent { VNextApp(app, forcedViewportWidthDp = 360) }
        compose.waitForIdle()
        // No alias: the number is the title, so the same text must not appear on a
        // second line. This was a real duplicate identity row on phone and tablet.
        compose.onAllNodesWithText("+86 138****8823", useUnmergedTree = true)
            .assertCountEquals(1)

        app.privacyMask = true
        compose.waitForIdle()
        compose.onAllNodesWithText("+86 138****8823", useUnmergedTree = true)
            .assertCountEquals(0)
        assertTrue(
            "masked number rows must render a masked identity",
            compose.onAllNodesWithText("号码已遮蔽", useUnmergedTree = true)
                .fetchSemanticsNodes().isNotEmpty(),
        )
    }

    @Test
    fun globalPrivacyMasksSecondaryCollectionAndDetailIdentities() {
        val app = createVNextAppState().apply {
            privacyMask = true
            navigate(VScreen.ACCOUNTS)
        }
        compose.setContent { VNextApp(app, forcedViewportWidthDp = 360) }
        compose.waitForIdle()

        compose.onAllNodesWithText("微信账户", useUnmergedTree = true)
            .assertCountEquals(0)
        compose.onAllNodesWithText("腾讯", useUnmergedTree = true)
            .assertCountEquals(0)
        assertTrue(
            "masked account identities must remain visible as typed placeholders",
            compose.onAllNodesWithText("账户（已遮蔽）", useUnmergedTree = true)
                .fetchSemanticsNodes().isNotEmpty(),
        )

        app.openSecondaryObject(VScreen.ACCOUNT_DETAIL, "acc-cn-1")
        compose.waitForIdle()
        compose.onAllNodesWithText("微信账户", useUnmergedTree = true)
            .assertCountEquals(0)
        compose.onAllNodesWithText("腾讯", useUnmergedTree = true)
            .assertCountEquals(0)
        compose.onAllNodesWithText("账户（已遮蔽）", useUnmergedTree = true)
            .onFirst().assertIsDisplayed()

        app.navigate(VScreen.SERVICES)
        compose.waitForIdle()
        compose.onAllNodesWithText("微信支付", useUnmergedTree = true)
            .assertCountEquals(0)
        assertTrue(
            "masked service identities must remain visible as typed placeholders",
            compose.onAllNodesWithText("服务（已遮蔽）", useUnmergedTree = true)
                .fetchSemanticsNodes().isNotEmpty(),
        )

        app.openSecondaryObject(VScreen.SERVICE_DETAIL, "svc-wxpay")
        compose.waitForIdle()
        compose.onAllNodesWithText("微信支付", useUnmergedTree = true)
            .assertCountEquals(0)
        compose.onAllNodesWithText("服务（已遮蔽）", useUnmergedTree = true)
            .onFirst().assertIsDisplayed()
    }

    @Test
    fun regionSelectPropagatesAndClears() {
        val app = createVNextAppState()
        app.selectRegion("CN")
        assertEquals("CN", app.regionFilter)
        assertEquals(VGlobeState.REGION_SELECTED, app.globe.state)
        app.navigate(VScreen.CARDS)
        assertEquals("region filter must persist into Cards", "CN", app.regionFilter)
        app.navigate(VScreen.NUMBERS)
        assertEquals("region context consistent into Numbers", "CN", app.regionFilter)
        app.clearRegion()
        assertNull("clear restores global", app.regionFilter)
    }

    @Test
    fun cardDetailBackStackFlow() {
        val app = createVNextAppState().apply { navigate(VScreen.CARDS) }
        app.openCard("card-cn-2")
        app.openCardCustomization("card-cn-2")
        assertEquals("CARD_CUSTOMIZATION", app.screen.name)
        app.back()
        assertEquals("CARD_DETAIL", app.screen.name)
        app.back()
        assertEquals("CARDS", app.screen.name)
    }

    @Test
    fun numberDetailBackStackFlow() {
        val app = createVNextAppState().apply { navigate(VScreen.NUMBERS) }
        app.openNumber("num-cn-1")
        app.openNumberCustomization("num-cn-1")
        assertEquals("NUMBER_CUSTOMIZATION", app.screen.name)
        app.back()
        assertEquals("NUMBER_DETAIL", app.screen.name)
        app.back()
        assertEquals("NUMBERS", app.screen.name)
    }

    @Test
    fun secondaryObjectDetailBackStackFlow() {
        val app = createVNextAppState().apply { navigate(VScreen.ACCOUNTS) }
        app.openSecondaryObject(VScreen.ACCOUNT_DETAIL, "acc-hk-1")
        assertEquals(VScreen.ACCOUNT_DETAIL, app.screen)
        assertEquals("acc-hk-1", app.selectedSecondaryObjectId)

        compose.setContent { VNextApp(app) }
        compose.waitForIdle()
        compose.onNodeWithTag("pdig.r20.secondary-detail.account-detail", useUnmergedTree = true)
            .assertIsDisplayed()
        compose.onNodeWithTag("pdig.r19.impact-lens", useUnmergedTree = true)
            .assertIsDisplayed()
        // A consumer detail must never print the raw wire enum ("active").
        compose.onNodeWithText("使用中", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("active", useUnmergedTree = true).assertDoesNotExist()

        app.back()
        compose.waitForIdle()
        assertEquals(VScreen.ACCOUNTS, app.screen)
    }

    @Test
    fun regionDrawerBackClosesDetail() {
        val app = createVNextAppState().apply { navigate(VScreen.OVERVIEW) }
        app.selectRegion("CN")
        app.openRegionDetail()
        assertEquals(VGlobeState.REGION_DETAIL, app.globe.state)
        app.back()
        assertEquals(VGlobeState.REGION_SELECTED, app.globe.state)
        assertEquals("CN", app.regionFilter)
    }

    @Test
    fun regionListSecondTapOpensDrawerAndBackPreservesRegion() {
        val app = createVNextAppState().apply {
            reduceMotion = true
            navigate(VScreen.OVERVIEW)
        }
        compose.setContent { VNextApp(app) }
        compose.waitForIdle()

        compose.onNodeWithTag("pdig.region.CN", useUnmergedTree = true)
            .performScrollTo()
            .performSemanticsAction(SemanticsActions.OnClick)
        compose.waitForIdle()
        assertEquals("CN", app.regionFilter)
        assertEquals(VGlobeState.REGION_SELECTED, app.globe.state)

        compose.onNodeWithTag("pdig.region.CN", useUnmergedTree = true)
            .performScrollTo()
            .performSemanticsAction(SemanticsActions.OnClick)
        compose.waitForIdle()
        assertEquals(VGlobeState.REGION_DETAIL, app.globe.state)
        compose.onNodeWithTag("pdig.region.drawer", useUnmergedTree = true).assertIsDisplayed()

        app.back()
        compose.waitForIdle()
        assertEquals(VGlobeState.REGION_SELECTED, app.globe.state)
        assertEquals("CN", app.regionFilter)
    }

    @Test
    fun changePrimaryRootIsAWorkCenterNotPhoneFlowAlias() {
        val app = createVNextAppState().apply { navigate(VScreen.CHANGE) }
        compose.setContent { VNextApp(app) }
        compose.waitForIdle()
        compose.onNodeWithTag("pdig.r20.change-center", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("正在进行的变更", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("准备改变", useUnmergedTree = true).assertIsDisplayed()
    }

    @Test
    fun cardChangeFlowUsesSupportedScenarioShapeWithoutPretendingExecution() {
        val app = createVNextAppState().apply {
            navigate(VScreen.CARDS)
            openCard("card-cn-2")
            openCardChange("card-cn-2")
        }
        assertEquals(VScreen.CHANGE_CARD, app.screen)
        assertEquals(VScreen.CHANGE, app.upDestination())
        assertNull(app.selectedReplacementCardId)

        app.chooseReplacementCard("card-cn-3")
        app.cardChangeProjection = "after"

        compose.setContent { VNextApp(app, forcedViewportWidthDp = 360) }
        compose.waitForIdle()

        compose.onNodeWithTag("pdig.r21.change-card", useUnmergedTree = true)
            .assertIsDisplayed()
        compose.onAllNodesWithText("更换银行卡", useUnmergedTree = true).onFirst().assertIsDisplayed()
        compose.onNodeWithText("完成后（计划）", useUnmergedTree = true).assertIsDisplayed()
        assertEquals("card-cn-3", app.selectedReplacementCardId)
        assertEquals("after", app.cardChangeProjection)
    }

    @Test
    fun recordsIsEvidenceTraceRatherThanSecondAttentionFeed() {
        val app = createVNextAppState().apply { navigate(VScreen.RECORDS) }
        compose.setContent { VNextApp(app, forcedViewportWidthDp = 360) }
        compose.waitForIdle()

        compose.onNodeWithTag("pdig.r21.records", useUnmergedTree = true)
            .assertIsDisplayed()
        compose.onAllNodesWithText("已记录完成", useUnmergedTree = true).onFirst().assertIsDisplayed()
        compose.onAllNodesWithText("已验证", useUnmergedTree = true).onFirst().assertIsDisplayed()
        compose.onAllNodesWithText("待验证", useUnmergedTree = true).onFirst().assertIsDisplayed()
        compose.onNodeWithText("完成 ≠ 已验证", useUnmergedTree = true)
            .performScrollTo()
            .assertIsDisplayed()
    }

    @Test
    fun changeProjectionStatesAreDistinctAndRender() {
        val app = createVNextAppState()
        app.changeProjection = "current"
        app.navigate(VScreen.CHANGE_PHONE)
        assertEquals("current", app.changeProjection)
        app.changeProjection = "transition"
        assertEquals("transition", app.changeProjection)
        app.changeProjection = "after"
        assertEquals("after", app.changeProjection)

        // After = Plan Projection（非现实）。At phone width the continuity scene
        // is the compact orbit, not the three-pane OLD/SERVICES/NEW row; assert
        // the phone surface plus the selected projection instead of a tag that
        // only exists at MEDIUM/EXPANDED.
        compose.setContent { VNextApp(app) }
        compose.waitForIdle()
        compose.onNodeWithTag("pdig.change.continuity-orbit", useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithTag("pdig.change.projection.after", useUnmergedTree = true)
            .assertIsDisplayed()
    }
}
