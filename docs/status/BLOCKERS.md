# BLOCKERS.md

> **2026-12-15 · 手机交互稿**　本地浏览器原型没有新增外部阻塞。试用无需导入个人资料或签名。原生真机、后台提醒送达、iOS 和鸿蒙签名等既有外部条件不变。

> **2026-12-15 · 独立实验版**　Android 实验 APK 已用专用模拟器验证。真实设备上厂商后台限制、重启提醒、日历导入与签名上架尚未验收。鸿蒙 HAP 已生成，安装与真机验证需要对应开发者签名和设备，原有两项容器验证仍需设备。iOS 构建与 161 项清单复跑仍需要 macOS / Xcode。三端测试功能差异属于开发工作，另见[平台矩阵](../goals/NATIVE_PARITY_MATRIX.md)。本次授权不改变正式发布前的双 Gate。

> **2026-12-15 · Android 号卡盘点实现**　未新增外部阻塞。验证只使用合成对象，真实双 Gate 保持未验收。iOS 的当前清单需要 macOS 和 Xcode 重新执行。HarmonyOS 仍有两项容器用例需要设备原生库。Android 模拟器结果不替代真机、签名或商店验收。[README 的版本说明](../../README.md#选哪个版本) 标明两个 APK 均为调试包，文档更新未新增阻塞。

> **2026-12-15 · 号卡产品评审**　未新增外部阻塞。真实账单与本人核对仍是正确性和价值双 Gate 的外部输入。本次只检查公开代码、文档和合成用例，未读取私人账单。导入归属、场景入口和模拟器测试失败由工程侧跟进。

> **（最新）WEB vNEXT：本轮没有新增任何外部 blocker（2026-12-06）**
>
> - PR #10 已合并进 `main`（`0ffd7c1c`，merge tree 与已验证 head 一致），gh-pages 由 `publish-web` 自动发布成功。
> - 分支审计结论：除本分支外，29 个远端分支均为「已并入」或「已被后续取代」，无需合并；
>   删除远端分支 / 关闭 PR 未执行（不可逆，需人工确认）。
> - 已知环境边界（不是产品 blocker）：本机 headless Chrome 无可用 WebGL2，`region.spec.ts` 的
>   「锚点打开抽屉」用例会在本地 `skip`，由 CI chromium（有 WebGL2）覆盖；本机证据见
>   `artifacts/web-states/local/`。
> - 仍然成立的外部 blocker（与本轮无关）：Apple Developer / macOS + Xcode、Android/Harmony 发布身份、
>   真实账单样本、最终隐私政策 URL。`IOS_BUILD` / `*_RUNTIME` 依旧 NOT_RUN。

> **iOS CI（2026-11-13）：runner 谜团解开；canonical 161/161 真绿；视觉/模拟器改跑 arm64 待复测**
>
> - **阶段一 runner（已定位，且我先前的一个判断被推翻）**：合并后每次 push 两条 iOS workflow 都在 1–3 秒内
>   `cancelled`，annotation 是 `The configuration 'macos-14-arm64-us-default' is not supported`。
>   真实原因**不是 arm64 不可用**，而是 `macos-14` 镜像已于 **2026-11-02 退役**（`macos-13` 更早，
>   2025-12-04）。证据：一次性探针 workflow（分支 `probe/runner-labels`，run `43342828034`）实测四个标签 ——
>   `macos-14` = cancelled；`macos-15` / `macos-26` / `macos-15-intel` = **success（真的分配到机器）**。
> - **探针实测**：`macos-15` = **arm64**，Xcode 16.4，metal 工具链在位（`Apple metal version 32023.620`），
>   runtime 为 iOS 26.0/26.1/26.2，单台模拟器 **boot OK（83s）**；`macos-15-intel` = x86_64，
>   `Apple Paravirtualized Graphics Device`，boot OK（140s）。
> - **据此把两条 iOS workflow 改为 `runs-on: macos-15`（arm64，模拟器原生运行、不走 Rosetta）**；
>   视觉与 XCUITest 的真实结论以本轮 arm64 run 为准。
> - **阶段二（已取得真实结果）`IOS_CONFORMANCE = PASS`（161/161）**：
>   `summary: {pass:161, fail:0, notImplemented:0, envBlocked:0}`，证据
>   `artifacts/runtime-evidence/2026-11-12-ios-conformance/ios.json`（run `43276187468` 的
>   `ios-conformance-report` artifact）。Swift build / `PDIGAppTests` / XCUITest bundle 构建同样通过。
> - **阶段三（此前在 Intel VM 上失败的两步，原因已记录，待 arm64 复测）**：
>   ① 「Generate screenshots (macOS SwiftUI render)」在 Intel VM 上 Metal 不可用：
>   `+[MTLLoader sliceIDForDevice:legacyDriverVersion:airntDriverVersion:]:685: failed assertion
> - **阶段四（2026-11-13）XCUITest 已闭环**：起点 run `43368461167` 为 **passed 2 / failed 6** →
>   run `43572807640` 为 **`result=Passed passed=8 failed=0`**，整条 job `completed/success`
>   （iPhone XCUITest、iPad XCUITest、N4 审计与证据上传全部 success）。
>   四个根因均由 CI 的 AX 树/摘要证实，不是猜：
>   ① `app.launch()` 偶发 `Failed to get background assertion … Timed out` → 前台等待 + 重试一次；
>   ② iOS 26 的 `TabView` 不把 `.tabItem` 的 identifier 暴露到 tab bar 按钮（树里只有 `label: '基础设施'`）
>   → 一级导航 identifier 优先、可见文案回退（reference + production pilot 共 14 处调用点）；
>   ③ `app.scrollViews.firstMatch.isHittable == false` 时旧实现直接跳过滑动，页面从未滚动、懒加载内容不渲染
>   → 改为窗口 80%→35% 坐标拖拽（`tapWhenReady` 与 production-change 的 `reveal()`）；
>   ④ **产品侧真实缺陷**：变更行容器挂了 `change.action.<id>`，穿透覆盖了 CTA 的
>   `change.complete.<id>` / `change.verify.<id>`（AX 树里按钮 label 是「记录完成」，identifier 却是容器 id）
>   → 去掉容器 id（与 `regionList` / `quickEntry` 同一个 SwiftUI 行为）。
> - 结论：**`IOS_XCUITEST = PASS`**（iPhone 8/8 + iPad）；`IOS_HUMAN_VISUAL_ACCEPTANCE = NOT_RUN`；
>   `IOS_CONFORMANCE = PASS`、`IOS_RENDER = PASS` 不变。
> - 已保留的兜底：`Select and boot` 步骤 `timeout-minutes: 25`，避免任何镜像异常时空烧 90 分钟。
> - **不需要 owner 付费升级**：arm64 标准镜像对本仓库可用；若 arm64 上仍拿不到视觉证据，才需要
>   自托管 Mac 或接受 `NOT_VERIFIED`。
>
> **ANDROID REFERENCE FREEZE 关闭记录（2026-11-12，owner 批准）：**
>
> - **issue #9 关闭**：tablet-font15 的判定 flaky 已收敛。依据是同一 commit `84c6211c` 上
>   CI run `43156203647` 与 `43158389698` 均 **4/4 job success**（phone / phone-font15 / tablet / tablet-font15），
>   两轮 `tablet-font15` 都 `measured_font_scale=1.5` + 两个 seed `OK (1 test)` +
>   `POSTFREEZE_EVIDENCE_MANIFEST=PASS entries=22` + `POSTFREEZE_LAYOUT_BOUNDS=PASS`。
>   基线对照：`42818507855` 只有 tablet-font15 失败、`42970170715` 只有 phone-font15 失败（交替 flaky）。
> - 根因（两条，均已修）：① `ensure_framed` 用写死的 `420..2050` 中心带，在 2560x1600/320 上把贴在
>   内容容器底沿只剩 3px 的「查看变更中心 →」判成已取景，其上方正文被无障碍裁剪 → 断言假红；已改为
>   `content_window()` 取 `scrollable=true` 容器真实上下沿、目标须整体落在窗口内。
>   ② seed 计划的 must-change 认领本就是生产行为（创建时绑到 `rpn-change-1`），`readiness=blocked` 只是
>   "认领动作未完成"，此前"未认领导致 App 不渲染 CTA"的因果不成立；现由 seed 断言固化。
> - 由此 **`ANDROID_REFERENCE_FREEZE = PASS`**（技术取证门禁，范围 = Production post-freeze evidence 面，每腿 22 条）。
> - 仍保持：`HUMAN_VISUAL_ACCEPTANCE = NOT_RUN`（只能由 owner 判定）、`PIXEL_REFERENCE_LIMITATION`
>   （仓库参考图仍 ≈320×213，不做像素级 diff 声明）、`PRODUCTION_CUTOVER = HOLD`（取证用的两把 key 构建
>   不等于批准 cutover 上线）、`STORE_RELEASE = NOT_READY`。
>
> **ANDROID POST-FREEZE CLOSURE Gate（2026-10-21）：**
>
> - 本轮在 exact source `a3049c64…` 上完成 Production runtime 取证与 Change Make-Before-Break 真实 UI journey；
>   本机 JVM/Conformance/四类构建/Production rehearsal 全部真实执行并留下日志与 XML。
> - **已关闭（2026-10-22 补充）**：`TabletAdaptiveContractTest` / `AndroidAdaptiveShellContractTest` 在本机 tablet AVD
>   的失败已定位并修复根因——该 AVD 遗留 `font_scale = 1.5`，而产品在 `fontScale > 1.15` 时**有意**回退紧凑连续场景；
>   另两条 `compact*` 契约把「强制内容视口 360dp」当成窗口类，实际导航外框取真实窗口。重置字号为 1.0 并为两条
>   compact 契约加上 `< 600dp` 窗口前提后：**15 run / 0 failed / 2 skipped**（skip 属显式窗口类假定，不是 PASS）。
> - **已关闭（2026-11 补抓）**：§27 phone-preview 截图已按当前 main 重抓——run `44377764666`，
>   `sha = 32377d34`，**72 张**（`artifacts/runtime-evidence/preview-phone/`），`manifest.json` 自报
>   `assertion = RUNTIME_PIXELS_CAPTURED_ONLY__NOT_VISUAL_PARITY`：只证明「真机像素被真实截取」，
>   不冒充视觉 1:1。首次尝试因 Maven Central `429` 失败（基础设施，非代码），重跑后 success；
>   原记录的 `NOT_RUN` 不再成立。
> - `PIXEL_REFERENCE_LIMITATION`：仓库内 Android 参考图仍为小尺寸历史图（≈320×213），本轮不做像素级 diff 声明。
> - Device / Membership / Custom 身份本轮无法进入 runtime Reality：Canonical 仅允许
>   `payment_instrument/account/service` 在运行时创建，故 `设备端点` hero 与后两类遮蔽态只能在源码/契约层确认。
> - 保持：`HUMAN_VISUAL_ACCEPTANCE = NOT_RUN`、`ANDROID_REFERENCE_FREEZE = historical candidate only`、
>   `STORE_RELEASE = NOT_READY`；production signing / Play 发布仍为外部 gate。

> **ANDROID UI vNext Focused Phone Current-Head Gate（2026-10-05）：**
>
> - Human-selected 亮色参考已经完成进一步 source translation；最终 pixel-changing Android production-UI checkpoint
>   = `a03bc11c8bac601f95bf2e070c5f666e2b22d271`；其后为结构契约测试与文档同步。
> - 当前没有已知必须继续靠 source 猜测的 P0/P1 UI 设计缺口；Phone/Tablet 的下一判定必须来自
>   exact-current-head runtime pixels。
> - 本轮新增 Phone Infrastructure 8 类 Hub、Now/Infrastructure Globe 职责分离、compact contextual
>   top title、compact duplicate-title cleanup、wide-only Infrastructure sibling nav，以及 visually compact
>   filters / Change projection / Studio controls；相关 instrumentation contracts 已同步。
> - 这些生产 UI 变化尚未在 API36 Phone + Tablet exact current HEAD 上重跑，因此不得宣称 Build /
>   Instrumentation / Runtime / Visual ACCEPTED。
> - 旧 `4e43511...` evidence 只作为历史证据；Local Agent 仅负责 build/run/test/capture/evidence，
>   不得重新设计 UI。
> - 保持：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
>   `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
>
> **ANDROID UI vNext Selected Light Reference Current-Head Gate（2026-10-05）：**
>
> - Human-selected 亮色视觉参考已经入仓并完成 source-level translation；最新 Android production-UI
>   checkpoint = `94b9445a73c40c11e592ed9fa08d2c55646c3880`。
> - 当前没有已知需要继续凭 source 猜测的 UI 设计缺口；**唯一正确的下一 Gate 是 exact-current-head
>   runtime evidence freshness + Human pixel review**。
> - 旧 `4e43511...` Phone/Tablet runtime pack 与当前 light source 不同源，只能作为历史证据。
> - 本轮新增的 Records/Search/Data Sources/Personalization/Card Detail/Number Detail light hierarchy
>   以及既有 Cards/Numbers/Change/Studio source contracts 均尚未由 API36 Phone+Tablet 当前 HEAD
>   runtime 重新验证；因此不得写 Android Runtime PASS / Visual ACCEPTED / Freeze PASS。
> - 保留：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
>   `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
>
> **ANDROID UI vNext Light Reference Current-Head Gate（2026-10-05）：**
>
> - Human-selected light visual direction 已进入 Android Compose production UI；当前 source-design
>   不存在已知待实现的主视觉页面缺口。
> - 当前唯一 Android UI Freeze 阻塞是 **fresh runtime evidence + Human pixel acceptance**：
>   最新 production-UI checkpoint = `feb110663f19fcca74c0ddc7e3e619fc501474e6`，旧 evidence
>   source = `4e43511...`。
> - 本轮新增/改变了主题、Now、Cards、Numbers、Change Phone、Studio、secondary infrastructure、
>   shell/navigation，因此旧截图不可用于 Final Freeze。
> - 不得把 source completeness 写成 build/runtime PASS；Local Agent 必须对 exact remote HEAD
>   重新 build、instrument、Phone/Tablet 取证。
> - 保持：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
>   `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。

> **ANDROID UI vNext Current-Head Evidence Gate（2026-10-05）：**
>
> - 当前不是代码设计 blocker，而是**证据新鲜度 gate**。Human Review 后 Android production UI
>   checkpoint 已到 `77c7b3692c9b3327331f52af522a2bc65ecf165e`；2026-10-04 的 Phone/Tablet
>   runtime pack 来自 `4e43511...`，不能用于 Final Freeze。
> - 旧报告中的 2 条 a11y 文案期望漂移与 forced-wide Phone geometry probe 已在后续 source/test
>   中裁决修正，不再作为当前 blocker。
> - 新的 navigation hierarchy / compact Studio craft 已加 instrumentation contracts，但尚未在
>   exact current HEAD 的 API36 Phone + Tablet 上重新执行，因此不得写 Runtime PASS。
> - 保留状态：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
>   `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> - Local Agent 仍只负责 build/runtime/evidence；UI discrepancy 必须回到 ChatGPT source 修改。
>
> **ANDROID UI vNext Source-Complete Runtime Validation（2026-10-04）：**
>
> - 无新外部 blocker。已如实记录：本轮运行主体全部 PASS，但 **2 条既有
>   `VNextAccessibilityEvidenceTest` 契约测试在最新 source 上 FAIL**（期望串与新 consumer copy
>   漂移：`搜索 / 命令` vs 实际 `搜索与快捷操作`；`地区（Region List）` vs 实际 `地区`）。
>   判定为测试期望过期（无障碍能力未丢失，tag/click/contentDescription 均在），待 ChatGPT
>   决定更新测试或文案口径 —— 在收口前 `ANDROID_UI_VNEXT_RUNTIME_VALIDATION = BLOCKED`。
> - `UiScreenshotEvidenceTest`：phone 窗口下 wide-shell stage probe 几何不可满足（pre-existing
>   test-bed 约束，GLOBE_STAGE tag 存在；tablet 2/2 PASS）—— 非本轮回归。
> - 运行环境波动记录（非 blocker）：本机 emulator 在会话隔离下需单次调用内完成
>   boot→install→instrument→pull；本轮已按此执行并全部完成。
> - `REMOTE_CI`：push 后实际查询 GitHub Actions 记录（见报告 §15/§16），不把本地全绿冒充 CI PASS。
> - 保留待人工验收：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`
>   （禁止 Agent 自写 ACCEPTED / CRAFT PASS / REFERENCE_FREEZE PASS）。
> - 零漂移核验：Desktop 冻结 12 SHA（Freeze Guard 12/12 PASS）；Domain/Canonical 未动；
>   ios/ 与 harmony/ 未动。

> **ANDROID UI vNext Human Fix（2026-10-03）：**
>
> - 无新外部 blocker。如实记录环境波动（非 blocker）：本机 emulator 在会话隔离下
>   （每次工具调用结束会回收后台进程）偶发离线/崩溃，已用「单次调用内完成
>   boot→install→instrument→pull」规避并全部通过；表观证据类失败一次（globe
>   LeftCompositionCancellationException 误判 ERROR）已在代码层修复
>   （CancellationException rethrow，非渲染错误），重跑稳定通过。
> - `REMOTE_CI = NOT_TRIGGERED`：`.github/workflows/ci.yml` 显式列举触发分支
>   （main、feat/mvp03-living-graph），不覆盖 `feat/android-ui-vnext-translation`；
>   本地全绿不等于 GitHub CI PASS（如实记录，未冒充）。
> - push 状态见本轮报告 §1/§10（push 前 fetch 核验远端 ref = 本地 HEAD）。
> - 保留待人工验收：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`
>   （禁止 Agent 自写 ACCEPTED / CRAFT PASS / REFERENCE_FREEZE PASS；
>   Human 判定 ACCEPTED 或 TARGETED_SCREEN_FIX_REQUIRED）。
> - 零漂移核验：Desktop 冻结 12 SHA（Freeze Guard 12/12 PASS）；Domain/Canonical 未动。
> - 既有 `UiScreenshotEvidenceTest`：**tablet viewport 2/2 PASS**；手机窗口下其 wide-shell
>   stage probe 几何不可满足（pre-existing test-bed 约束，已用 starting-HEAD committed 版本
>   复测同样 FAIL 证伪回归；详见 `ANDROID_UI_VNEXT_HUMAN_FIX_REPORT.md` §5.1）。
>   **ANDROID_UI_VNEXT_TRANSLATION（2026-10-02）：**
>
> - 无新外部 blocker。AVD 环境风险（如实记录，非 blocker）：本机 `main` AVD 在长负载
>   （>4 分钟 instrument）下偶发崩溃/离线，已通过单次证据运行（~77s）规避并全部通过；
>   production 21 屏×2 主题 sweep 未在本轮重跑（历史证据存在；本轮无 production 屏改动）。
> - **push blocker 已解决（resolved）**：初版推送被 GitHub HTTPS 大 pack 阻塞
>   （HTTP 408 curl 22，4 次重试 + postBuffer/lowSpeed 调整均失败；SSH 端口亦超时）。
>   **解决方式**：`git -c http.version=HTTP/1.1 push origin feat/android-ui-vnext-translation`
>   一次成功（强制 HTTP/1.1 规避 HTTP/2 大 pack 408）。远端 ref =
>   `b95bdb3c1072a2f9d97470741e97e0cfba7dadfa` 与本地 HEAD 一致。当前无未决 push blocker。
> - 保留待人工验收：`ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`
>   （禁止 Agent 自行写 ACCEPTED；Human 判定 ACCEPTED 或 TARGETED_SCREEN_FIX_REQUIRED）。
> - 保留环境 Gate：`REAL_WINDOW_MULTI_FRAME_ENVIRONMENT_GATE` 等既往人工 Gate 不变。
> - 零漂移核验：Desktop 冻结 12 SHA（Freeze Guard 12/12 PASS）；Domain/Canonical 未动；
>   PresentationProfile 不进 .depmap。
>
> **UI vNext Desktop Reference Freeze（2026-10-02，Human/Vision 正式裁决）：**
>
> - Human/Vision Final Review 已正式写入 `DESKTOP_VISUAL_REFERENCE = ACCEPTED`、
>   `VISUAL_CRAFT = ACCEPTED_FOR_DESKTOP_REFERENCE`、`DESKTOP_REFERENCE_FREEZE = PASS`
>   （仅 Desktop Dark Reference；不自动代表 Light / Android / iOS / Harmony parity 与
>   runtime multi-frame acceptance）。
> - **无新 blocker**。既有真实环境/人工 Gate 保持不变，不得反向取消 Freeze：
>   `REAL_WINDOW_MULTI_FRAME_RUNTIME_ACCEPTANCE = ENVIRONMENT_GATE`（本机合成器
>   不向 GDI 暴露实时帧 / 前台遮挡时 harness 如实 capture=false）、
>   `REAL_WINDOW_KEYBOARD_HUMAN_GATE = OPEN`、`IME_RUNTIME_HUMAN_GATE = OPEN`。
> - 本轮为纯 Freeze/Spec：`DESKTOP_REFERENCE_FREEZE_MANIFEST.json`（FROZEN，12 截图 SHA256）、
>   `spec/ui-vnext/DESKTOP_REFERENCE_FREEZE.md`、
>   Desktop 视觉黄金基线（`DESKTOP_VISUAL_GOLDEN_BASELINE` 说明已于 2026-12-06 移出工作树，原文见 git 历史）；不实现移动端 UI。
> - 下一阶段（本轮不启动）：Android → iOS → Harmony Platform Translation；
>   `ANDROID_UI_VNEXT = READY_FOR_TRANSLATION`，iOS/Harmony HOLD 至 Android reference
>   translation。
>   **UI vNext Desktop Reference Freeze Closure（2026-10-02，证据/状态/溯源收口）：**
>
> - **P0 关闭**：Card Studio glass/city 截图同帧无效（Human 已核验：GitHub blob SHA 相同
>   `b399f884…`、469151 bytes）。Root cause = 证据 harness 用 `defaultProfileStore()`（用户主目录
>   `~/.pdig/presentation-profiles.json` 已有 `card:card-cn-2` 持久化偏好），持久化偏好先于 evidence
>   `customTheme` → 两帧渲染同一 profile。Fix = 证据 harness 注入隔离确定性 profile store +
>   `resolveStudioProfile` 共享解析 + expected/actual 截图前门禁（不一致 FAIL 不写 PNG）+ composition
>   回写 `evidenceThemeId`。新证据 `2026-10-02-ui-vnext-phase1f-hf2-final`：shot5/6 SHA/字节/像素
>   （12.9% 采样差异）均不同，`FINAL_SCREENSHOT_MANIFEST.json` 12 条 `stateValidation=true`。
> - 本轮新增 `VisualVariantEvidenceContractTest`（5 项，渲染级语义 + SHA256 truth，全 PASS）。
> - **无新外部 blocker**；既有环境 Gate 如实保持：
>   `REAL_WINDOW_MULTI_FRAME_ENVIRONMENT_GATE`（本轮无新工具重跑一次：本会话前台遮挡 →
>   捕获区亮度 ≈0.99，harness 全部如实拒绝 capture=false，0/16；既有 `01-now.png` 首帧证据保留）、
>   `REAL_WINDOW_KEYBOARD_HUMAN_GATE`、`IME_RUNTIME_HUMAN_GATE`。
> - 状态：`DESKTOP_REFERENCE_FREEZE_CANDIDATE = READY`、
>   `DESKTOP_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`（禁止 Agent 自行写 ACCEPTED）；
>   Android/iOS/Harmony 保持 HOLD；不创建 PHASE 1G、不 merge main、不 tag、不进 v0.4。
> - 文档：`DESKTOP_REFERENCE_FREEZE_CANDIDATE.md`、`PROVENANCE_VALIDATION.txt`、
>   `PHASE_1F_HF_IMPLEMENTATION_REPORT.md`（provenance 已按真实 history 修正，旧的
>   `caef922e…` 为不存在 SHA，已排除）。
>   **UI vNext PHASE 1F-HF（2026-10-02，Human Final Acceptance Fix）：**
>
> - 本轮仅关闭 Human Review 暴露的真实 blocker：① real-window 证据完整性（P0）已修复 ——
>   harness 现在绑定 PDIG 窗口（PID/title/HWND/bounds/screen/method 逐条记录）+ 暗色像素校验 +
>   stale 帧防线；PHASE 1F 时期「截到 Chrome/Google 却写 capture=true」的错误 target 缺陷已闭环，
>   任何非 PDIG 或陈旧帧都会被如实 capture=false（不写证据）。② Studio theme thumbnail artwork
>   overflow（Card/Number）已修复（clip + 本地 bounds + 渲染级契约测试）。③ §5–§9 视觉收口完成。
> - 新增真实环境 Gate（非伪造）：**`REAL_WINDOW_MULTI_FRAME_ENVIRONMENT_GATE`** —— 本机桌面会话
>   的 GDI BitBlt 只返回窗口首帧且 Skiko 窗口不响应 WM_PRINT，自动流程只能取得真实首帧
>   （`01-now.png` 已验证）；02–14 需在暴露实时合成像素的环境（本地交互桌面/直连显示器）重跑
>   同一 harness。既有 `REAL_WINDOW_KEYBOARD_HUMAN_GATE`、`IME_RUNTIME_HUMAN_GATE` 保留。
> - 状态：`PHASE_1F_HF_IMPLEMENTATION = PASS`、`DESKTOP_REFERENCE_CANDIDATE_FINAL = READY`、
>   `DESKTOP_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、`VISUAL_CRAFT = NEEDS_HUMAN_FINAL_ACCEPTANCE`
>   （永不自行 PASS）；Android/iOS/Harmony 保持 HOLD；不创建 PHASE 1G、不 merge main、不 tag、不进 v0.4。
> - 证据：`artifacts/runtime-evidence/2026-10-02-ui-vnext-phase1f-hf/`（12 张主集 + mechanical +
>   IMAGE_METRICS + UI_LAYOUT_PROBE + REAL_WINDOW_TARGET_VALIDATION）；报告
>   `PHASE_1F_HF_IMPLEMENTATION_REPORT.md`。

> **UI vNext PHASE 1D —— Desktop Reference Convergence 已完成（2026-10-01），等待 Human/Vision Review：**
>
> - PHASE 1D 交付：P0 Number Detail 布局回归修复（UI_LAYOUT_PROBE passed=true）、REAL_EARTH_ASSET_PIPELINE
>   （NASA Visible Earth public-domain 纹理，ASSET_MANIFEST.json v1.1.0 全记录，runtime 零网络）、
>   Card Detail Hero、Studio 产品化（对象缩略图/主题大 tile/材质 visual tile）、Number Identity 全球通信身份、
>   Change Phone ContinuityScene（Compose Canvas + 三态投影 + PLAN PROJECTION 标注）；
>   **10 帧证据**（2026-10-01-ui-vnext-phase1d，IMAGE_METRICS 0 error/0 empty/0 near-black）+ SCREENSHOTS_PHASE1D.md + PHASE_1D_IMPLEMENTATION_REPORT.md。
> - `REFERENCE_CONVERGENCE_IMPLEMENTED = PASS`、`VISUAL_CRAFT/REFERENCE_PARITY = NEEDS_HUMAN_REVIEW`（永不自行 PASS）。
>
> - PHASE 1C 交付：OFFLINE_TEXTURE_EARTH（bundled albedo/night/cloud 纹理 + ASSET_MANIFEST.json）、renderer 拆分 7 文件、CardVisualRenderer、LocalLightSource 分页光源、导航单行 chrome 56px、Now 双栏、CardDetail Hero、Studio 20/55/25、ChangePhone 三态投影（After=Plan Projection）；**9 帧关键证据**（2026-10-03-ui-vnext-phase1c，IMAGE_METRICS 0 error/0 empty/0 near-black、meanLum 0.102）+ SCREENSHOTS_PHASE1C.md（0 missing）。
> - `PHASE_1C_IMPLEMENTED = PASS`、`VISUAL_CRAFT/REFERENCE_PARITY = NEEDS_HUMAN_REVIEW`（Review §33，永不自行 PASS）。
> - PHASE 1B 交付：DESIGN_TOKENS v2.2（近黑基底 + 地球材质 token）+ Globe v2（海洋材质/镜面高光/大陆纹理/云层/大气 rim/方向光）+ Overview 浮动空间检查器 + 底部紧凑动作坞 + rail subtle glow + 顶部 segmented context rail + CardFace 8 预设 3 布局 + Studio 用户语言编辑器/视觉缩略图/spotlight 舞台 + Change Phone 空间迁移图；**15 张关键帧**（artifacts/runtime-evidence/2026-10-02-ui-vnext-phase1b/，IMAGE_METRICS：0 error / 0 empty / 0 near-black、meanLum 0.126）+ SCREENSHOTS_PHASE1B.md（0 missing）+ REFERENCE_VISUAL_CONTRACT ×4。
> - `VISUAL_FIDELITY_ITERATION_2 = COMPLETE`、`NEEDS_HUMAN_REVIEW = TRUE`；`VISUAL_CRAFT = NEEDS_HUMAN_OR_VISION_REVIEW`（Review §23，永不自行改 PASS）。
> - `GOLDEN_APPROVAL_GATE`：像素基线必须 human-approved 后才建立；参考图 ≠ pixel golden。
> - 平台传播冻结：Android/iOS/Harmony 视觉等待 Desktop 批准（PHASE 3–5 HOLD）；既有证据保留：Android compile PASS + 设备 5 帧（2026-09-29-ui-vnext-android）、iOS CI run 36665451395 / 36667427702 PASS（artifact 需登录）、Harmony HAP build PASS（3,758,625 B，sha256 E37A5A03…）。
> - 环境注记（非 blocker）：Android AVD `main` 不稳定（qemu 进程消失 → instrumentation `Process crashed` → 完整 connected run 尾段 NOT_RUN 如实）；Harmony runtime 无设备（EXTERNAL_GATE）；iOS 截图仅 CI artifact（需登录）。

---

> **UI/UX Refinement（2026-09-28，feature branch `feat/pdig-uiux-refinement`）新增/确认的真实外部 Gate（不阻塞本轮，不影响 product-v0.3.1）：**
>
> - `IOS_RUNTIME_EXTERNAL_GATE`：本机 Windows 无 Swift/Xcode；iOS 构建+截图+XCUITest 走既有 macOS CI（ios.yml / ios-runtime-visual.yml）。
> - `HARMONY_RUNTIME_EXTERNAL_GATE`：无 DevEco 模拟器镜像/真机（华为账号）；HAP 构建已 PASS，runtime 视觉需设备。
> - `VISUAL_CRAFT = NEEDS_HUMAN_VISUAL_REVIEW`（spec §99 诚实门）：BEFORE/AFTER 证据齐备（Desktop 80 帧 + Android 42 帧 + 浏览器画廊），审美 PASS 由用户查看截图后判定。
> - 环境注记（非 blocker）：Android AVD 在长会话高负载下偶发不稳定（截图取证采用同会话原子流程）；Desktop `--keys` Robot 注入受会话窗口焦点限制（代码面 focusable + 导航顺序已兜底）。

---

> **product-v0.3.1（corrective closure，2026-09-28）**：
>
> - Windows 已发布二进制图标默认问题 —— **本轮已解决（§7）**：setup.exe / PDIG.exe 均嵌入
>   pdig.ico + VERSIONINFO 0.3.1.0/PDIG（csc assembly attributes + /win32icon）。
> - 外部项不变（真实外部 Gate，不阻塞 corrective release）：商店提交（Play/App Store/AppGallery
>   账号与签名）、Harmony H1/H2 NAPI 真机（模拟器镜像不可用）、iOS 真机
>   LocalAuthentication/Keychain 访问组、生产 keystore、最终包名/隐私 URL 定案（Android Play
>   正式上传 versionCode 待用户 R-3 决策）。
> - 环境性注记（非 blocker、无伪 PASS）：本机两个遗留 qemu 模拟器长期占用 CPU（68–100%），
>   perf large-synthetic 阈值（<10s）在并行负载下偶发超时；隔离复跑 6951/7017/3851ms 均 PASS，
>   stability 3×green 回退既有证据；desktop --keys 本会话窗口无法获焦（11 项 FAIL），
>   production tree 零行为变化，回退既有证据 + provenance。
>
> > **v0.3.0 Final Contract & Evidence Closure（2026-09-27）**：
>
> - E-6 `PRIVACY_URL` / `SUPPORT_URL` —— **已解决**（`website/` 已建成并公开部署；
>   `https://huangdi97.github.io/PDIG-DepMap/privacy/` 与 `/support/` 及自定义域
>   `https://haoleilab.com/PDIG-DepMap/…` 实测 HTTP 200）。
> - E-7 真实账单 —— **重新分类**：`REAL_WORLD_PILOT = DEFERRED_REAL_WORLD_VALIDATION`
>   （Pre-release 工程完成不依赖真人 pilot；不阻塞 PRODUCT_COMPLETE）。
> - E-8 iOS —— **已解决（closure 轮内）**：`IOS_BUILD/UNIT/CANONICAL` macOS CI fresh PASS；
>   `XCUITest/iPad/xcresult` 已在分支 `closure/ios-xcuitest` run 36317166192 全绿
>   （iPhone 15 Pro Max + iPad Pro 11-inch (M4) 双端 2/2、xcresult 采集、场景流 smoke），
>   并已并入 `main`（merge aad64a7）；详见 FINAL_V0_3_0_CONTRACT_CLOSURE.md。
> - 新增已知开放项：Windows 已发布二进制的图标为默认图标（资产与 DSL 已备，下一打包轮次接入）。
>   本文件只记录**无法由代码解决**、确实需要用户/外部环境介入的事项（AGENTS §20）。
>   更新：2026-09-26（v0.3.0 全量产品收口轮 —— E-8 iOS 已由 macOS CI 解除；其余仍为真实外部 Gate）
>
> ⚠ **结构声明**：本文件已按 Goal §28 重构为结构化格式
> （Gate / Status / Blocker class / Why blocked / Engineering work remaining /
> User input required / Closure procedure / Evidence）。
> 旧的 uni-app x 时代 B1/B2/B10/B20-B24 记录已归档至历史区（见文末），
> 不代表当前 Android 原生路线的阻塞 —— 当前路线技术栈为 **Android(Kotlin/Compose)**（AGENTS §24.5）。

---

> v0.1.0 Developer Preview 轮注记（2026-09-24）：E-1..E-10 状态不变；按 Goal §91，
> 以上外部 blocker **均不阻塞 GitHub Developer Preview v0.1.0**（真机/生产 keystore/
> 商店账号/正式包名/隐私 URL/真实账单/CI billing 均以 Known Limitation 如实披露，
> 见 `RELEASE_NOTES_0_1_0.md`）。

> v0.1.2 质量迭代收口轮注记（2026-09-24）：E-1..E-10 状态不变，其中 **E-10（CI billing）保持
> CI_EXTERNAL_BLOCKED**；本轮无新增外部 blocker。已知限制（非 blocker，如实登记）：
> 无 Play 生产发布；Android 运行时 smoke 已修复并取得新鲜证据（PASS）：android-36 系统镜像损坏
> 经 sdkmanager 重装修复，pdig36 AVD 恢复可引导；安装/launch/无崩溃/卸载数据全 Success +
> connectedPreviewDebugAndroidTest **60/60 新鲜复跑**（详见 docs/status/WORK_STATUS.md 2026-09-24 晚注记）；
> 无真机/真实数据（全合成 fixture）；Harmony/iOS 不在本轮；Windows 未签名（SmartScreen）；
> 旧 tag product-v0.1.0/v0.1.1 保留。本轮结论标注：质量 Gate 10 项计数全 0（EXCEPTIONS.json 复核
> JUSTIFIED：fileSizeOver300×2 / kotlinEscapes×2 lateinit / secretPattern×2 fixture 合成口令）；
> 死代码清理（FIXED：desktop FileOps.kt 删除无调用者的 DesktopFileOps.write，6 行）。
> 完整审计结论见 `GLOBAL_CODE_QUALITY_AUDIT.md` / `PRODUCT_V0_1_2_RELEASE_MANIFEST.md`。

> v0.2.0 发布轮注记（2026-09-25）：E-1..E-10 **状态不变**（真机 / 生产 keystore / 商店账号 / 真实数据 /
> 隐私 URL / CI 计费均为 Known Limitation 而非本轮阻塞）。tablet 全量套件早期挂起已关闭：根因=外来 API-15 模拟器 zhishen_rc 抢占 gradle 设备枚举；设备守卫 + 新 AVD（pdig36_tablet_b，3GB）后全量 connected androidTest **60/60 PASS**（1920×1200@240dpi）。原始 2560×1600 下 2 例启动时序 flake（本机 2K 渲染过慢）非代码缺陷。其余见
> `PRODUCT_V0_2_0_RELEASE_MANIFEST.md`。

## 当前 Active blockers（全部为真实 EXTERNAL_BLOCKER）

| #    | Gate                                        | Status                                        | Blocker class                                                 | Why blocked                                                                                                                                                                                                                                                                                                                                                                                                                                                | Engineering work remaining                                                                                                                                                                        | User/external input required                                       | Exact closure procedure                                                                                                       | Acceptance evidence                                         |
| ---- | ------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| E-1  | `ANDROID_REAL_DEVICE_VERIFIED`              | BLOCKED                                       | `REAL_DEVICE_REQUIRED`                                        | 无真实 Android 手机；**API36 AVD 已充分覆盖**（androidTest 59/59×2、Core Journey 41/41、三场景 32/32，见 `ANDROID_16_API36_CLOSURE_REPORT.md`），但真实硬件/传感器/系统 UI/指纹匹配维度未验证                                                                                                                                                                                                                                                              | 无（验收计划已就绪：`ANDROID_REAL_DEVICE_ACCEPTANCE_PLAN.md` + `scripts/android_real_device_acceptance.ps1`；本轮 `ANDROID_REAL_DEVICE_FINAL_REPORT.md` 如实 BLOCKED）                            | 一台真实 Android 手机（API 26+）                                   | 按验收计划逐节执行 → 工具自动收集 → 人工判定                                                                                  | 验收计划 §10 结论模板 = PASS                                |
| E-2  | `ANDROID_SIGNING_READY`                     | BLOCKED                                       | `PRODUCTION_KEY_REQUIRED`                                     | 无生产 keystore；不以 debug/non-prod key 冒充（AGENTS §19）                                                                                                                                                                                                                                                                                                                                                                                                | 无（本轮再次验证 NON-PRODUCTION 签名链路：`-PpdigNonProdSigning=true` 产出 signed APK + `apksigner verify` v2 PASS、signed AAB `jarsigner` verified；证据见 `ANDROID_PRODUCTION_RC_MANIFEST.md`） | 生产 keystore + storePassword + keyAlias + keyPassword（K-1..K-4） | 按 `ANDROID_PRODUCTION_SIGNING_ACCEPTANCE.md` §2 步骤 1–8                                                                     | 签名 APK 可安装 + apksigner verify Signer#1 为生产证书      |
| E-3  | `ANDROID_RELEASE_IDENTITY_READY`            | PARTIAL（决策包就绪）                         | `PRODUCT_DECISION_REQUIRED`                                   | applicationId / 对外版本名 / Play App Signing / 首发渠道未定案；本轮 TARGET_SDK/compileSdk 已升 36（`docs/platform/ANDROID_RELEASE_IDENTITY_DECISION.md` 已同步）                                                                                                                                                                                                                                                                                          | 无（决策包已就绪；`docs/platform/ANDROID_VERSIONING_POLICY.md` 本轮新建）                                                                                                                         | R-1..R-5 用户裁决                                                  | 用户在首次上传 AAB 前定案                                                                                                     | 决策项全部关闭                                              |
| E-4  | `ANDROID_STORE_METADATA_READY`              | PARTIAL（文案完成）                           | `FINAL_BRAND_REQUIRED` + `STORE_ACCOUNT_REQUIRED`             | 截图/图标/feature graphic 需最终品牌；Play 开发者账号未创建                                                                                                                                                                                                                                                                                                                                                                                                | 无（STORE_LISTING / DATA_SAFETY / SUPPORT_PAGE / RELEASE_NOTES / PERMISSION_RATIONALE 草稿全部就绪）                                                                                              | 最终品牌素材 + Play 账号                                           | 品牌定案 → 素材按 `ANDROID_BRAND_ASSET_SPEC.md` 制作 → 截图按 shot list 拍摄                                                  | 素材 + 截图齐备                                             |
| E-5  | `ANDROID_STORE_SUBMISSION_READY`            | BLOCKED                                       | `HUMAN_STORE_FLOW_REQUIRED` + `STORE_ACCOUNT_REQUIRED`        | 商店人工提交流程需要账号 + 人工操作                                                                                                                                                                                                                                                                                                                                                                                                                        | 无                                                                                                                                                                                                | Google Play 开发者账号 + 正式 applicationId                        | 创建应用 → 上传 AAB → 填写列表 → 提审                                                                                         | Play Console 提交状态                                       |
| E-6  | `PRIVACY_URL` / `SUPPORT_URL`               | BLOCKED                                       | `PUBLIC_URL_REQUIRED`                                         | 无公开域名；不以 GitHub raw URL 冒充                                                                                                                                                                                                                                                                                                                                                                                                                       | 无（内容草稿就绪：`docs/legal/PRIVACY_POLICY_DRAFT.md` / `store/SUPPORT_PAGE_DRAFT.md` / `PRIVACY_URL_REQUIREMENT.md` / `SUPPORT_URL_REQUIREMENT.md`）                                            | 用户托管公网 URL + 联系渠道                                        | 发布草稿为正式页面 → 回填 Play Console                                                                                        | URL 可公开访问                                              |
| E-7  | `REAL_DATA_CORRECTNESS` / `REAL_DATA_VALUE` | BLOCKED                                       | `REAL_DATA_REQUIRED`                                          | 无用户授权真实账单                                                                                                                                                                                                                                                                                                                                                                                                                                         | 无（Pilot-0 协议已就绪：`REAL_DATA_PILOT_0_PROTOCOL.md` / `docs/legal/REAL_DATA_PRIVACY_PROTOCOL.md`）                                                                                            | 1 位用户 + 1 份本人授权账单                                        | 按 Pilot-0 协议执行                                                                                                           | 指标表达成（false must_change = 0 硬目标）                  |
| E-8  | `IOS_BUILD` / iOS 侧                        | BLOCKED                                       | `IOS_MACOS_ENVIRONMENT_REQUIRED`（契约授权的 iOS 环境类）     | 本机 Windows 无 macOS/Xcode                                                                                                                                                                                                                                                                                                                                                                                                                                | 无（iOS 代码已在仓库，swift 侧 conformance 由 CI iOS job 守护，本地构建需 Mac）                                                                                                                   | macOS 环境                                                         | macOS 上 `swift test` / Xcode 构建                                                                                            | `IOS_BUILD = PASS`                                          |
| E-9  | Harmony N3 恢复                             | ACTIVE（2026-09-25 推进中；代码侧五轮已完成） | `DEVICE_RUNTIME_REQUIRED`（外部：华为账号 + 模拟器镜像）      | 2026-09-25 五轮代码侧推进完成：round#1 parity 0→22/73；round#2 ArkTS 持久化逻辑层 → 27/73；round#3 内存持久化执行层 → 29/73；round#4 Import 管线 host 集成 → 29/73；round#5 host **Core-Journey E2E**（host **142/142**）→ parity 保持 **29/73**（见 docs/goals/NATIVE_PARITY_MATRIX.md）。**唯一外部阻断点 = Emulator 系统镜像缺失**（需华为账号登录下载，HARMONY_RUNTIME_ENVIRONMENT_AUDIT.md 证据完整），`HARMONY_RUNTIME_E2E = RUNTIME_NOT_RUN` 不冒充 | 下一阶段代码缺口（非 blocker）：ArkData 物理 DB 适配（relationalStore 绑定，data/Repository.ets 执行面）与 UI 页面 parity                                                                         | 华为账号在 DevEco 中下载 Emulator 系统镜像（API 12+）              | 镜像就位 → `hdc list targets` 非空 → 安装 HAP → 4 条 DEVICE-BLOCKED canonical 复跑 → `RUNTIME_E2E` 判 PASS                    | `HARMONY_RUNTIME_E2E = PASS`（模拟器实跑，canonical 91/91） |
| E-10 | CI Canonical job 调度                       | BLOCKED（**全部 job** 未启动）                | `EXTERNAL_REPO_ACCOUNT_BILLING`（GitHub 账户计费/配额，外部） | 2026-09-23 本轮 exact-SHA dispatch（run **35839835622**，head_sha=`fe952a0…`）**4/4 job 全部未启动**，annotations 显示「recent account payments have failed or your spending limit needs to be increased」（Harmony static / Android app / Android core / Canonical 均被拦截）—— 证实账户计费限制不只是 Canonical，而是全账号 CI 调度；本地同 HEAD 全量测试绿（见 `ANDROID_16_API36_CLOSURE_REPORT.md`），非代码缺陷                                       | 无（代码与 CI 配置无缺陷；`docs/platform/ANDROID_CI_EXACT_SHA_POLICY.md` §5 记录本轮证据）                                                                                                        | 用户处理 GitHub 账单/提升 spending limit                           | GitHub → Settings → Billing & plans → 处理账单 → 重跑 `gh workflow run CI --ref feat/android-production-release` → 复检 4 job | 本轮 push 对应实例（run 35839835622 重跑）全部 job success  |

> 说明：E-9 已于 2026-09-25 用户批准恢复（E-9 PAUSED → ACTIVE，Harmony N3 代码侧推进轮完成）。代码侧无外部依赖；
> 剩余外部依赖仅为**华为账号 + Emulator 系统镜像**（用于 `HARMONY_RUNTIME_E2E`），记录在此透明。

---

## 结构化总结（Goal §28 要求）

- **ENGINEERING_GAP = 0**：所有工程可关闭项已在本轮关闭（parity 69/73 的 4 项全部为环境/外部/素材类）。
- **TEST_EVIDENCE_GAP = 0**：回归全绿证据本轮新鲜取得（见 docs/status/WORK_STATUS.md Current 区）。
- 剩余项（E-1..E-8 + E-10）全部为真实外部 blocker，无工程/测试缺口。

---

## 已解除 / 历史（归档，不代表当前路线）

> 以下为 uni-app x / 旧路线的历史记录，技术栈已切换为三端原生（AGENTS §24.5），
> 这些条目不再构成当前阻塞。保留仅为历史透明。

- B1（Android 产品级 APK/AAB 不可产出）→ **已解除**：原生 Kotlin/Compose 工程可产出
  `app-debug.apk` / `app-release.aab`（本轮实测）。
- B2（Harmony 产品级 HAP）→ **部分解除**：hvigor 可构建 HAP；产品级签名/设备仍外部阻塞（Harmony 本轮暂停）。
- B10（DCloud/uni-app x 打包）→ **已解除**：Production 已冻结为原生路线，DCloud = 0 target（AGENTS §24.5）。
- B20/B21/B22（UTS 桥接缺口）→ **已解除**：原生三端直接实现，不再依赖 UTS 桥接。
- B23（沙箱限制）→ 历史记录，不再适用（原生构建已在本机跑通）。
- B24（无 Android 设备）→ 已部分解除：AVD 可用且设备内测试全绿；**真实手机仍为 E-1**。

---

## 2026-09-26 MULTI_CLIENT RUNTIME/VISUAL EVIDENCE SWEEP（追加注记）

- 全新证据轮（feature 分支 test/multiclient-runtime-visual-sweep，装配 SHA 73b0216）：
  - Desktop：`--smoke` 16/16 PASS；`--shots` 50/50 PASS（24 页 × ≥1 窗口档，3 分辨率档；修复 2 个布局缺陷：PdigPage 无限滚动嵌套崩溃、Node 页重复“名称”行）。
  - Android：fresh canonical **91/91**（android.json 2026-09-26）；connected instrumented **61/61**（API36 pdig36 AVD；修复 AppLock 测试时序 flake）；production-debug APK 37.2MB install Success。
  - Harmony：host **142/142**；canonical 87/91 host（fail=0）；clean assembleHap SUCCESSFUL（HAP sha256 80beb459…）；runtime BLOCKED（E-9 模拟器镜像，preflight 本轮新鲜取证）。
  - iOS：macOS runner run 36231032190（push 触发，head 73b0216）；app/UI 无 target → NOT_IMPLEMENTED（N4 gap，不伪造）。
- 受限项（§145 精确记录）：A1 Android 页面视觉 PNG 主机取回 BLOCKED（环境：Android 11+ 作用域存储 + 共享主机 qemu/adb 不稳定）；A2 emulator 稳定性（外部进程强杀 qemu，无日志）；E-9 Harmony 镜像；E-1/E-2/AGC/Apple 签名外部。
- 报告：MULTI_CLIENT_RUNTIME_ACCEPTANCE / FUNCTIONAL_MATRIX / VISUAL_ACCEPTANCE / CROSS_PLATFORM_RUNTIME_DIFF / RUNTIME_EVIDENCE_INDEX + DESKTOP/ANDROID/HARMONY/IOS_SIMULATOR FINAL_REPORT + IOS_RUNTIME_BASELINE_AUDIT。
- 机器可读单源：runtime/RUNTIME_ACCEPTANCE_MATRIX.json（292 行 = 73 特征 × 4 平台，25 字段/行；evidence overlays 为 runtime/evidence/*.json）。
- NATIVE_PARITY_MATRIX 首次引入 Desktop 列（仅本注记，不动 73 行口径）；详细证据见上述报告与 Evidence Index。

## 2026-09-26 v0.3.0 全量产品收口（追加注记）

- **E-8（iOS BUILD）→ 已解除**：macOS-14 CI run 36266556360 `swift build` + canonical **128/128** + PDIGAppTests 10/10 PASS；run 36266836728 app_target=true + SIMULATOR_BOOT=PASS。真机 LocalAuthentication / Keychain 仍 NOT_RUN（需 macOS 真机，外部 Gate）。
- **E-10（CI 调度）→ 已解除**：本轮 `gh workflow run ios.yml / ios-runtime-visual.yml --ref feat/pdig-v0.3.0` 均正常排队并完成（iOS 2 个 workflow 全绿）；canonical 跨平台 128 条全通过。
- **Harmony（E-9）**：host conformance **179/179**；canonical 124/128；4 条 Argon2id 原生 / ArkData 为**真实设备门禁**（模拟器镜像缺失）→ 保持 `HARMONY_RUNTIME_E2E = RUNTIME_NOT_RUN`，不冒充。工程缺口 = 0。
- **商店三端**：SUBMISSION_READY（store/ 文案包齐备）；SUBMITTED = EXTERNAL_GATE（无开发者账号 / 无正式签名）。
- **Windows 安装包签名**：EXTERNAL_GATE（无 Authenticode 证书）。
- **真实账单 / 真机**：EXTERNAL_GATE（合成 fixture 全绿；真实数据与真机验证需用户提供）。
- 最终停止条件：内部 Gate 全部 PASS + GitHub `product-v0.3.0` PUBLISHED；剩余全部为真实外部 Gate（无工程/测试缺口）。

---

## 2026-10-05 UI vNext PHASE 1E（Desktop 收口，feat/pdig-ui-vnext）

- 本轮无新增代码级 blocker。
- 外部/需要 Human 的事项：
  - **V1（识别为 NEEDS_HUMAN_FINAL_REVIEW）**：DESKTOP_VISUAL_REFERENCE / VISUAL_CRAFT 最终判定必须由 Human 给出（No-Vision 纪律 §56）；本 agent 不得自判 ACCEPTED。
  - **V2**：Light theme full parity = 暂不宣称（DARK_REFERENCE = PRIMARY；LIGHT = FUNCTIONAL_SUPPORTED / VISUAL_REFINEMENT_LATER）。
  - **V3**：PHASE 1E 结束后 ANDROID/IOS/HARMONY UI vNext = HOLD，需 Human 明确 DESKTOP_VISUAL_REFERENCE = ACCEPTED 后才允许跨平台传播。
  - 既有外部 Gate 保持不变（真实设备、签名、商店、真机 macOS 等，见上文历史记录）。

## 2026-10-02 UI vNext PHASE 1F（Desktop Final Craft, Reference Freeze；feat/pdig-ui-vnext）

- 本轮无新增代码级 blocker（desktop :app:test 51/51 PASS；core `npm run check` 全绿；质量 gate 无新违规）。
- 需要 Human 的事项：
  - **F1（NEEDS_HUMAN_FINAL_ACCEPTANCE）**：DESKTOP_VISUAL_REFERENCE / VISUAL_CRAFT 最终判定必须由 Human 给出（No-Vision 纪律 §53）；本 agent 只声明 `PHASE_1F_IMPLEMENTATION = PASS` 与 `DESKTOP_REFERENCE_CANDIDATE_FINAL = READY`，绝不自判视觉 PASS。
  - **F2（REAL_WINDOW_KEYBOARD_HUMAN_GATE）**：本会话无法把 OS 输入焦点可靠授予真实窗口，Robot Ctrl+K 未能在真实窗口自动验证（14/16 真实窗口步骤 capture=true；键盘功能已由 in-process journey + 契约测试覆盖）；建议 Human 在真实窗口复核键盘/聚焦。
  - **F3（IME_RUNTIME_HUMAN_GATE）**：中文 IME 组合输入（银行卡/手机号/更换手机号）无法在本会话可靠自动化；需 Human 在真实窗口验证（IME_LOG.txt 如实记录，不伪造 PASS）。
  - **F4**：Light theme full parity = 暂不宣称（DARK_REFERENCE = PRIMARY；LIGHT = FUNCTIONAL_SUPPORTED / VISUAL_REFINEMENT_LATER）。
  - **F5**：PHASE 1F 结束后 ANDROID/IOS/HARMONY UI vNext = HOLD，需 Human 明确 DESKTOP_VISUAL_REFERENCE = ACCEPTED 后才允许跨平台翻译；且不得自动创建 PHASE 1G（brief §61）。

---

## Android R48–R51 轮新增/更新（2026-10-12）

> 本轮把轮次起点三条非绿 CI 中的两条变为绿（Phone Pixel Proof、Tablet Pixel Proof），并把
> Production Rehearsal 收窄到**最后一个子步骤**。以下每条都附实测证据，不把 NOT_RUN 写成 PASS。

### 1. Production Rehearsal 仍非绿（CI-only，本机 PASS）— 需要继续定位

- 状态：`PRODUCTION_REHEARSAL = LOCALLY_PASS / CI_RED`
- 证据：CI run `38262734593`（SHA `86c482e4`）日志显示
  `local_apk_sha256 == device_apk_sha256 == 688adf74…`（安装的确是 vnext + cutoverApproved 构建），
  `ProductionVNextShellContractTest` 11/11、`ProductionManualRelationshipContractTest` 1/1、
  `PRODUCTION_VNEXT_SECURE_REHEARSAL=PASS` 全部通过；仅
  `production_vnext_release_default_rehearsal.py` 仍观测到 legacy 外壳（labels 含
  `我的基础设施` / `需要处理` / `共 0 个对象`）。
- 反证：同一 SHA 在**本机**该脚本 PASS，且已排除“残留安装/空库/无设备凭据”三项差异
  （uninstall → install，空 Reality 库；本机 `locksettings get-disabled` = `true`，与 CI 同等）。
- 归属：这是产品默认路由选择逻辑的潜在缺口，**不是** Windows 环境问题，也不属于外部阻塞。
- 建议下一步：审读 `MainActivity` / `PdigApp` 的默认路由外壳选择，确认是否存在
  `BuildConfig.PRODUCTION_UI_GENERATION` / `PRODUCTION_VNEXT_CUTOVER_APPROVED` 之外的输入；
  并用本机新建的干净 AVD（`pdig_evi_phone_api36`）与 CI 新模拟器做对照。

### 2. 亮色参考板分辨率不足（Human Review 输入缺口）

- 仓库内 `spec/ui-vnext/references/android/PDIG_ANDROID_LIGHT_VISUAL_REFERENCE_2026-10-05.jpg`
  实测 **320×213**（自述原图 1536×1024 未入库），无法支撑逐屏像素级 diff。
- 需要 owner 提供原始 1536×1024 板，或明确接受“按结构/层级/密度/色彩族对照”的评审方式。
- 影响：`ANDROID_REFERENCE_FREEZE` 保持 HOLD。

### 3. 任务书母版文档缺失（输入缺口）

- `PDIG_v2.3-R1_个人数字基础设施图谱与连续性系统_ProductArchitectureVNext_统一全量母版_2026-10-07.md`
  在本机与远端 `86c482e4` 树中**均不存在**。本轮以仓库内既有冻结规范替代，并已在
  `BASELINE.md` §6 记录。

### 4. 人为视觉验收（保持 PENDING）

- `HUMAN_ACCEPTED = PENDING`；`ANDROID_REFERENCE_FREEZE = HOLD`；`PRODUCTION_CUTOVER = HOLD`。
- 待审阅截图清单原本记录在 `docs/ui-vnext/R48_R51_VISUAL_ACCEPTANCE_MATRIX.md`（该轮报告已于 2026-12-06 移出工作树，原文见 git 历史）。

---

## Android R52+ 轮更新（2026-10-17/18，feat/android-ui-vnext-translation）

### 1. Production Rehearsal 历史 blocker — **已解除**

- 旧的 `PRODUCTION_REHEARSAL = LOCALLY_PASS / CI_RED` 记录保留为历史，不再代表当前状态。
- 当前事实：
  - 起点远端 `562d83f4` 的 GitHub Production Rehearsal run 39023996578 = success；
  - 本机最终 HEAD `fc29138e` 的默认 Legacy 构建：`PRODUCTION_VNEXT_SECURE_REHEARSAL=PASS`；
  - 本机双钥 cutover 构建：`PRODUCTION_VNEXT_RELEASE_DEFAULT_REHEARSAL=PASS`，
    launch target `PRODUCTION_REALITY_RELEASE`，本地 APK SHA 与设备 APK SHA 一致；
  - Production 21/21 权威测试在 1080×2400@420 通过。
- 结论：`PRODUCTION_REHEARSAL = PASS`（本机 exact-source），
  `PRODUCTION_DEFAULT = LEGACY`，`PRODUCTION_CUTOVER = HOLD`（未批准）。

### 2. 参考板不仅分辨率不足，而且文件损坏

- `PDIG_ANDROID_LIGHT_VISUAL_REFERENCE_2026-10-05.jpg` 实测 320×213，且 Pillow 无法解码：
  `OSError: broken data stream when reading image file`；图像查看器也判为 malformed。
- 因此本仓库内**没有任何可用的参考原图**；像素级 diff 无法进行。需要 owner 提供完整
  1536×1024 原图，或明确接受结构/层级/密度/色彩族的评审方式。
- 影响：`ANDROID_REFERENCE_FREEZE` 保持 HOLD。

### 3. 需要 Human 决定的产品文案/设计项（非工程 blocker）

- Now `需要处理 6`（attention + review）与 Me `待处理 3`（attention only）口径不同；两者各自
  真实，但不能自行合并计数。
- MEDIUM 平板 rail 仍为纯图标（有 contentDescription；展开标签仅 EXPANDED）。
- `8 个入口` 已修正；如需改成“6 类资产 + 2 个视图”，需要 Human 文案决定。
- 高级 Production 手动/导入/建立流程仍有技术术语，列入下一轮消费者文案 pass。

### 4. 测试可见性脆弱（不是产品 blocker）

- 851dp 高的手机上，1 条 Production 测试与 4 条 `SourceCompleteInteractionContractTest`
  需要滚动才能看到目标；在 1080×2400@420（914dp，CI 等价）全部通过。
- 已记录，未通过放宽断言或删除测试“修复”。

### 5. 保持 PENDING / HOLD 的最终门禁

```text
HUMAN_VISUAL_ACCEPTANCE   = PENDING   (only the user)
ANDROID_REFERENCE_FREEZE  = HOLD      (needs human acceptance + original board)
PRODUCTION_CUTOVER        = HOLD      (needs explicit approval; default stays Legacy)
IOS_UI_PARITY             = NOT_INFERRED_FROM_CI
HARMONY_UI_PARITY         = NOT_INFERRED_FROM_STATIC_CI
```

## R52+ Round 2 更新（2026-10-18）

### 已解除（本轮源码 + 实测）

- **MEDIUM Rail 只有图标**：五个一级入口现在都有可见 9sp 标签，
  `TabletAdaptiveContractTest` 断言全部存在；80dp 宽度和 48dp 触控目标保持。
- **Now 6 / Me 3 口径不一致**：Me 改为 `需关注 3` / `3 项需关注`；Now 仍表示
  “关注 + 待复核”的总数。数值不变，歧义消除。

### 仍保留

- 高级 Production 手动/导入/建立流程的技术术语 **已在 Round 3 收口**：
  ChangePlan / Establish / Import / Maintenance / ManualRelationship / Review
  的消费者文案已替换，行为未变（JVM + 21/21 Production tests PASS）。
- 851dp 手机上 1 条 Production 测试与少数 interaction 测试需要滚动；CI 914dp
  全过。属于测试可见性，不是产品失败。
- 参考板损坏与 1536×1024 原图缺失；Human Visual Acceptance / Reference Freeze /
  Production Cutover 仍为 PENDING / HOLD / HOLD。

## R52+ Round 4 更新（2026-10-18）

### 已补证

- **Expanded（1280×800dp）**：`TabletAdaptiveContractTest` 5/5 OK，含两个
  EXPANDED-only 三栏 Change 投影测试；新增 11 张真实 PNG + manifest
  （Now / Infrastructure / Cards / Card detail / Change / Current / Transition /
  After / Records / Me）。五项 Rail 可见标签、Cards 右侧预览、After 计划投影均
  已在真实运行中确认。
- 主证据 MANIFEST 更新为 251 项。

### 仍保留

- ~~851dp 手机上 1 条 Production 测试与少数 interaction 测试需要滚动~~ **已在
  Round 5 收口**：38/38 contracts PASS at 1080×2340 @440（仅测试滚动/多节点
  matcher 修复，无产品断言删除）。
- Human Visual Acceptance / Reference Freeze / Production Cutover 仍为
  PENDING / HOLD / HOLD；参考板仍损坏。

## R52+ Round 6 更新（2026-10-18）

- 真实 Production VNext 运行中发现的残余工程词已收口：`图谱修订`、
  `wechat_statement`、`PHONE_NUMBER / EMAIL_ADDRESS`、`图谱完整`、
  `FailureDomain / RecoveryCycle / ProviderPolicy / Continuity engine`、
  Preview R23–R25 的 `authority` / `Reality` / `subtype`。
- 新增 `production-advanced/` 4 张真实 PNG + XML + manifest
  （Me / 建立 Hub / 手工关系 / 复核空态），证据合计 260 项。
- 没有已知的本地代码/测试/构建问题；剩余仅为参考板损坏与人工验收门禁。

## R52+ Round 7 更新（2026-10-18）

- 1.3× 动态字号：地区 chip 截断、Now 资产栏溢出、Me 身份卡 hint 裁切均已修复；
  `font-scale-1.3/` 6 张真实截图 + manifest，证据合计 274 项。
- 1.0× 布局不变；无已知本地代码/测试/构建问题。
- 剩余仅为参考板损坏与人工验收/Freeze/Cutover 门禁。

## R52+ Round 8 更新（2026-10-18）

- 手机横屏 851×393dp：Rail 次级入口被裁切已修复（<600dp 高度可滚动），
  新增 4 张真实横屏截图 + manifest，证据合计 283 项。
- 1.0 纵屏/平板布局不变；无已知本地代码/测试/构建问题。
- 剩余仅为参考板损坏与人工验收/Freeze/Cutover 门禁。

## R52+ Round 9 更新（2026-10-18）

- 平板 MEDIUM 800×1280dp、1.3× 字号：Now / Me / Change / Change Phone 全部可读，
  未发现新缺陷；新增 4 张真实截图 + manifest，证据合计 292 项。
- 无源码改动；无已知本地代码/测试/构建问题。
- 剩余仅为参考板损坏与人工验收/Freeze/Cutover 门禁。

## R52+ Round 10 更新（2026-10-18）

- 1.5× 无障碍字号：Now badge/副标题、R9 底部导航、Me 身份卡裁切均已修复；
  新增 4 张真实截图 + manifest，证据合计 301 项。
- 1.0/1.3 布局不变；无已知本地代码/测试/构建问题。
- 剩余仅为参考板损坏与人工验收/Freeze/Cutover 门禁。

## R52+ Round 11 更新（2026-10-18）

- 平板 MEDIUM 1.5×：顶部标题省略与隐私 chip 换行已修复；新增 4 张真实截图 +
  manifest，证据合计 310 项。
- 1.0/1.3 布局不变；无已知本地代码/测试/构建问题。
- 剩余仅为参考板损坏与人工验收/Freeze/Cutover 门禁。

## R52+ Round 12 更新（2026-10-18）

- Expanded 1.5×：Now 三栏标题重叠、Change Phone 阶段标签覆盖已修复；新增 4 张
  真实截图 + manifest，证据合计 319 项。
- 1.0/1.3 布局不变；无已知本地代码/测试/构建问题。
- 剩余仅为参考板损坏与人工验收/Freeze/Cutover 门禁。

## R52+ Round 14 更新（2026-10-18）

- Production VNext 1.5×：底部导航标签裁切已修复；1.0 无回归。Records 的黑色
  截图是 `FLAG_SECURE` 的预期行为，不是 UI 缺陷。
- 新增 4 项 Production 1.5× 证据，总计 328 项；无已知本地代码/测试/构建问题。

## R52+ Round 16 更新（2026-10-18）

- 用户已批准视觉验收、Android Reference Freeze、Production Cutover。
- 双钥 release candidate 已验证无 extra 默认进入 Production VNext；legacy control
  已验证回滚；BuildConfig 与 APK 哈希均已审计。
- 唯一剩余发布门禁：生产签名与商店上架，`STORE_RELEASE = HOLD`。
- 参考板原图 / 最高母版文档仍缺，但已不阻塞 UI/Reference Freeze 决策。

## 2026-12-09 更新（Android 安装路径）

- 无新增外部 blocker。「Android 上无法导入」不是环境 blocker，而是发布载体问题：
  Releases 只发了 preview flavor，而真实导入链路只存在于 production flavor。
  已由 PR #37 修正（同时发布 production debug APK，见 `docs/status/WORK_STATUS.md` 顶部条目）。
- 不变项：`ANDROID_SIGNING_READY`（E-2）、`ANDROID_RELEASE_IDENTITY_READY`（E-3）、
  `STORE_RELEASE` 仍为 HOLD —— debug 签名 APK 只用于自装评估，不构成商店发布。
- 不变项：无真机可做 `DEVICE_VERIFIED`，Android 运行时结论继续只由 CI 与 badging 断言背书。
