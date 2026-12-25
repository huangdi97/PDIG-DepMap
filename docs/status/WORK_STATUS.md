> **2026-12-26 · Web 租约阻断页诊断与失效租约自助恢复（E2E-L14b）**　针对「PDIG 已在另一个
> 标签页中打开」难以判断是真有活标签页还是失效残留的问题：`storage/lease.ts` 新增
> `clearExpiredLease()`（IndexedDB 事务内复核 `expiresAt`，只清已过期租约，活写者锁绝不被绕过）；
> `App.tsx` 阻断页新增每秒只读租约状态（`data-testid="lease-status"`：显示「租约仍有效 · 最近更新
> X 秒前 · 剩余约 Y 秒」，或「租约已失效」/「当前没有有效租约记录」，不显示 ownerId），
> 仅当租约失效时提供「清除失效租约并重试」按钮。
> 验证：`lease.test.ts` +2 例（活写者不可清、过期可清）；E2E-L14b 新增
> `lease-stale-recovery.spec.ts` 与 E2E-L14 双标签页围栏合计三引擎 **6/6 PASSED**；
> `web npm run check` 全绿（含 `website/app` 产物同步）。
>
> **2026-12-26 · 归档状态与「退役重建」在备份往返中的双端保真（Web E2E-L22 / Android JVM）**　
> 补全 §11 备份往返对 §22 性质 1 / §23 性质 4 的覆盖：归档旧锚点 → 重建新锚点 → 导出 .depmap →
> 删除本地 → 恢复后，旧锚点仍为已归档（不复活）、identifier 原值保真、§23 归档排除语义仍成立。
> **Web**：新增 `identity-archive-roundtrip.spec.ts`（E2E-L22），三引擎 **3/3 PASSED**
> （chromium 系统 Chrome channel、firefox、webkit）；**Android**：`NodeArchiveTest` 新增
> `archivedStateSurvivesGraphExportImport`（exportGraph → importGraph 到全新 DB），
> `:repos:test --tests NodeArchiveTest` **2/2 PASSED**。无产品代码改动。
>
> **2026-12-25 · Android §23 × §21/§22 联动 Compose UI 证据（8/8）**　与 Web E2E-L21 对称，
> `IdentityAnchorCardUiTest` 新增 `identityDuplicateAppearsAfterIdentifierAddOnDevice`（§22 补录前无候选、
> 补录后候选出现且披露「系统不会自动合并」）与 `identityDuplicateRecomputesAfterSubtypeReconfirmOnDevice`
> （§21 显式修正分类后候选按新 subtype 重算、identifier 原值保真）。顺带修复测试夹具两处隐患：
> `seedSubtypeOnlyAnchor` 的 `migrate` 目标与 AppContainer 对齐至 `LATEST_SCHEMA_VERSION`（4），
> `resetReality` 一并清理 WAL/SHM/journal 并断言删除成功（消除测试间旧 schema_version=4 残留）。
> 验证：CI x86_64 模拟器 `IdentityAnchorCardUiTest` **8/8 PASSED**（0 skipped/failed）、
> instrumented 66/66 PASSED；状态 = RUNTIME_VERIFIED。
>
> **2026-12-25 · §23 重复候选与 §21/§22 联动 + 遮蔽边界（Web E2E-L21）**　补全 §23
> 审查与身份治理写路径的语义联动证据：`web/tests/e2e/identity-duplicate-governance.spec.ts`
> 两例三引擎（chromium/firefox/webkit，6/6 PASSED）——① 未补录 identifier 时无候选
> （比较键为 null），§22 补录与原值仅排版不同后候选出现且披露「系统不会自动合并」；
> 遮蔽下回到同一详情时候选名经 `Sensitive` 渲染，`••••••` 可见而候选明文不出现；
> ② subtype 不同时即使原始字符串相同也不互为候选，§21 显式修正分类后 identifier 原值
> 保真且 §23 候选按新 subtype 重算（纯只读，不改任何标识值）。无产品代码改动。
>
> **2026-12-25 · Android 身份锚点「归档 → 退役重建」合法路径（§22 性质 1 / §17）**　补齐
> Web E2E-L19 同款故事在 Android 的缺口：此前 Android 只有 `archived` 只读字段，无归档写路径、
> 无重建 UI。新增 `GraphRepository.setNodeArchived(nodeId, archived)`（只写 `nodes.archived`，
> 不改写已确认 identifier、不合并节点、不自动退休依赖；状态真正变化时事务内 bump graphRevision
> 恰好一次）+ `AppContainer` 转发；`InfrastructureScreen` 提供「显示已归档」开关与「新建身份锚点」
> 表单（§17 显式选手机号/邮箱 + 独立确认标识值，机器永不推断）；`NodeDetailScreen` 增加
> 「已归档」标记与「归档对象 / 恢复对象」按钮并明示「归档不改写已确认标识值」。
> 新增 `NodeArchiveTest`（`:repos:test` JVM，覆盖归档保真、幂等不 bump、重建、§23 联动与恢复）
> 与 `IdentityAnchorCardUiTest` 两条 instrumented 用例（归档重建旅程 + 新建表单）。
> 验证：`:repos:test` 全量 PASSED（含新 1 例）；`:app:compileProductionDebugKotlin` /
> `:app:compilePreviewDebugKotlin` / `:app:compileProductionDebugAndroidTestKotlin` BUILD SUCCESSFUL；
> CI 模拟器 `IdentityAnchorCardUiTest` **6/6 PASSED**（含 §23 只读审查、归档重建、新建表单与
> 一次性补录不重现）、instrumented 66/66 PASSED，均以 `ui_test_classes` 定向真跑。
> **状态如实声明**：数据层 = TESTED（JVM）；UI = RUNTIME_VERIFIED（CI x86_64 模拟器 Compose UI 证据）。
> 本轮仅 Android，Web 侧 E2E-L19 已存在。
>
> **2026-12-25 · 身份标识重复候选审查（§23，Web + Android，review not merge）**　落实
> `spec/proposals/identity-anchor-subtype-v1.md` §23 / IAS-08：重复标识只创建人工复核，不静默合并。
> 先冻结 spec §23（保守比较键：phone 仅去排版分隔符 `[空白,-,(,),.]`，不推断国家码/拨号上下文；
> email 按最后一个 `@` 拆分、local part 区分大小写、domain 小写；`other_identity` / 无已确认
> identifier / 裸 `fields.subtype` 均不参与；已归档排除；同名按 id 确定性排序；纯只读，不落盘比较键、
> 不 bump graphRevision），再双端实现。
> **Core TS**：`core/src/domain/identity-duplicates.ts`（`identityComparisonKey` /
> `findIdentityDuplicates`）+ 11 例单测；`core npm run check` 全绿。
> **Web**：worker `NodeDetailProjection.identityDuplicates` 只读投影、`NodeDetail.tsx` 审查提示
> （披露「系统不会自动合并」、候选经 `Sensitive` 渲染并支持跳转）、E2E-L20
> `identity-duplicate-review.spec.ts`（含双向审查、不静默合并、email 大小写边界、归档后候选消失）；
> E2E-L20 三引擎通过（chromium 用系统 Chrome channel、firefox、webkit），
> `web npm run check` 全绿（含 `website/app` 产物同步门禁）。
> **Android**：`android/core` 新增同语义纯 Kotlin `IdentityDuplicates.kt` + 9 例 JVM 单测
> （`:core:test` 9/9 PASSED）；`NodeDetailScreen` / `NodeDetailSnapshot` 接入 §23 只读审查卡，
> `IdentityAnchorCardUiTest` 新增 `identityCardDuplicateReviewIsReadOnlyOnDevice`
> 断言不合并、不改写原始值、graphRevision 不变；`:app:compileProductionDebugKotlin` /
> `:app:compilePreviewDebugKotlin` / `:app:compileProductionDebugAndroidTestKotlin` 全通过。
> **状态如实声明**：Android core = TESTED；Android UI 证据 = COMPILED（本机无 adb 设备，
> instrumented 测试尚未 DEVICE_VERIFIED）；Web = RUNTIME_VERIFIED。
> 本轮聚焦 Web + Android，未改 iOS / Harmony。
>
> **2026-12-25 · E2E 时间炸弹修复（lab-extended / lab-journey 硬编码日期）**　PR #110 CI 抓出存量失败：
> `lab-extended.spec.ts`（E2E-L6）把「到期日」写死 `2026-12-20`，实验室日程表单拒绝过去日期
> （`date < today` → 「请核对日期、提醒内容和对象」）→ 保存被拒、对话框不关 → chromium/firefox/webkit
> 三浏览器同一用例确定性失败（12-18 之前该日期还在未来，所以历史全绿）。同款隐患：`lab-journey.spec.ts`
> 的「下次保号日」写死 `2027-01-20`（2027-01-20 之后必炸）。修法：`helpers.ts` 新增
> `localDateOffset(days)` / `currentMonthDate(days)`（相对今天计算；后者保证落在当前月历内），两处改用。
> 验证：本地 chromium 两 spec 通过（`STEP OK | 手动日程进日历 | manual event visible: true`）；
> web `npm run check` 全绿（含产物同步门禁）；CI 三浏览器复跑。
>
> **2026-12-18 · 本地环境收拢：仓库迁移至 E:\AI\PDIG 并三链验证**　按「本地环境收拢到纯 ASCII 路径」决策，
> 整库由 `E:\AI\号卡管理` 复制至 **`E:\AI\PDIG`**（robocopy /E，git 状态健康、HEAD 与 origin/main 对齐
> `048669ad`）。迁移验证三链全绿：**core `npm run check`**——537/537 测试 + format/lint/typecheck +
> architecture/network/secrets/UI 四门；**web `npm run check`**——49/49 测试 + boundary/remote-assets/
> web-generated（website/app 产物逐字节复现）三门；**Android `:repos:test --rerun`**——27 例真实执行
> 全过（`--rerun` 强制非缓存）。旧路径残留清零：`号卡管理` 目录内容（≈2.3 GB）删除、空壳目录经 .NET
> POSIX 语义删除收尾（Remove-Item 受 harness shell CWD 句柄所阻，`[System.IO.Directory]::Delete`
> 走 POSIX 语义成功）；C 盘 `pdig-harmony-build` 空壳、`pdig-build`、`D:\Code\pdig-temp` 均已删除。
> 顺带修复：`tools/harmony/run-conformance-host.mjs` 的 BUILD_ROOT 默认值改为「仓库内
> `pdig-harmony-build/` 优先、家目录兜底」（迁移后无需再设 `PDIG_HARMONY_BUILD_ROOT`）；该目录
> 加入 .gitignore（构建产物不入库）。> **2026-12-18 · Android 身份治理数据备份往返保真（PR #109，§11 JVM）**　补全 §11 三端 parity 的
> Android 侧：新增 `IdentityBackupRoundtripTest`（android/repos JVM）——§17 创建（模拟 web 创建的
> subtype-only 锚点跨端恢复）→ §21 修正 other→phone → §22 补录 identifier → `exportGraph` →
> 全新 DB `importGraph` → **三项治理结果逐一保真**（subtype 修正存活 / identifier 存活 /
> kind gate 存活）。验证：本机 `:repos:test` BUILD SUCCESSFUL（27 测试全过，含 4 个身份治理
> 测试）。PR #109 15/15 全绿（一次通过）。合并 `afb6c62c`。至此 §11 备份往返保真三端钉住：
> web E2E-L18 / Android JVM / Harmony 已有 + iOS swift test。
> **2026-12-18 · 遮蔽下身份对话框门控（PR #108）**　E2E-26 探针发现治理不一致：§21/§22 对话框
> （修正身份类型/补录标识值）在遮蔽下没有门控——与「添加关系」对话框（disabled + masked note）
> 的治理语义不一致，遮蔽模式下用户看不到明文却可以盲操作身份写路径。修法与「添加关系」一致：
> `IdentitySubtypeDialog` / `IdentityIdentifierDialog` 加 `useMaskedGovernance` 门控（disabled +
> title 遮蔽原因 + MaskedGovernanceNote）。E2E-26 新增 ⑤.5 段（遮蔽下打开修正对话框 → masked
> note + 保存 disabled + title 遮蔽 + 无 canary 泄漏）。验证：privacy-security 5/5、全量
> chromium **77/77**、身份治理 4 spec × 3 浏览器 **12/12**、web check 全绿（含产物门禁）。
> PR #108 15/15 全绿（一次通过）。合并 `a53b173e`。
> **2026-12-18 · 「改值 = 退役重建」合法路径旅程（PR #107，E2E-L19）**　补全 §22 性质 1 的完整故事：
> E2E-L17 钉住了「已确认 identifier 不可变」（补录区不出现），但**唯一合法出路——退役重建**——在
> UI 上的完整旅程此前未验证。E2E-L19 五段：① 创建 + identifier 已确认 → 补录区不出现（不可变
> 语义）；② 归档旧锚点 → 详情如实显示「已归档」；③ §17 重建新锚点（新 identifier，subtype 由
> 用户显式再确认）→ 新锚点确认；④ 基础设施列表勾选「显示已归档」→ 旧锚点如实显示；⑤ vault
> 口令重新解锁（会话一致性顺手钉住）。验证：chromium/firefox/webkit 全过；web check 全绿
> （含产物门禁）。PR #107 15/15 全绿（tablet-font15 evidence 一腿 Maven 429 抖动——与仅 web
> E2E 改动无关——重跑通过）。合并 `8a28af8b`。至此 §22 的完整故事钉住：**不可变（L17）+
> 合法出路（L19）**，用户改值的每一步都在 UI 上真实可走且如实反馈。
> **2026-12-18 · 身份治理数据备份往返保真（PR #106，E2E-L18）**　补全 spec identity-anchor-subtype-v1
> §11 "subtype survives backup/restore" 的**端到端**验证（decoder fixture 与 JVM/host 测试已覆盖，
> UI 治理写路径 → .depmap 导出 → 删除本地 → 恢复的完整旅程此前未验证）。E2E-L18 四段：§17 创建
> other_identity（subtype-only）→ §21 分类修正为 phone → §22 补录 identifier → 导出 .depmap →
> 删除本地 → 恢复 → **三项治理结果逐一保真**（subtype 修正存活「手机号」；identifier 存活明文可见；
> 补录一次性语义在恢复后仍成立；subtype gate 语义存活——更换手机号模板出现）。验证：chromium/
> firefox/webkit 全过；web check 全绿（含产物门禁）。PR #106 15/15 全绿（tablet evidence 一腿
> Maven 429 限流抖动——与仅 web E2E 改动无关——重跑通过）。合并 `903419e8`。至此身份治理旅程的
> 全链路（创建 → 修正 → 补录 → **备份往返**）在 web 端 E2E 钉住。
> **2026-12-18 · Android 身份锚点卡 UI 行为证据（PR #105）**　收尾 PR #99 的最后一格：身份锚点治理卡
> （NodeDetailScreen 内联卡）从 COMPILED 推进到 **RUNTIME_VERIFIED（模拟器）**。新增
> `IdentityAnchorCardUiTest`（androidTest，createComposeRule + 真实 AppContainer 单例 + 真实
> NodeDetailScreen 渲染）：① **§21 UI 行为**——断言「身份类型：手机号」→ 点「改为邮箱」→ 卡片
> 如实更新为「身份类型：邮箱」→ repo 回读 subtype=email + **identifier 原样保留** + 无依赖自动
> 产生；② **§22 UI 行为**——直写设备 SQLite seed subtype-only 锚点（模拟 web 创建数据跨端恢复，
> `AppContainer.reset()` + 独立 driver 直写 + `get()` 重开同文件）→ 补录输入 + 确认 → 补录区
> 消失（一次性语义）→ repo 回读 identifier 已确认 + 再渲染断言补录区不出现。技术：长详情页
> scrollUntil（root swipe + 节点探测）；本地 Kotlin 增量编译缓存跨盘符问题用
> `-Pkotlin.incremental=false` 绕过（CI Ubuntu 无此问题）。PR #105 15/15 全绿（一次通过，
> Instrumented + UI contract 模拟器腿真跑新测试）。合并 `bd510297`。状态推进：**Android 身份
> 治理全链路（repo + UI）RUNTIME_VERIFIED（模拟器）**；真机执行面仍属设备桶。
> **2026-12-18 · §22 正向 add 的 Android 设备面（PR #104）**　收尾 PR #102 的显式边界：Android 创建
> 通路恒带 identifier，null 态只能来自 web 创建数据。本轮用 `AppContainer.forDriver` 测试工厂 +
> 直写设备 SQLite（按跨端恢复后的字节形态写入无 identifier 块的 subtype-only profile），在真实
> 设备 SQLite 上打通 §22 正向 add：null → confirmed（trim 生效）+ revision 恰好一次 + 再次补录
> REJECT（immutable）不落盘不 bump。验证：本机 androidTest 编译通过；**CI Instrumented 腿
> （x86_64 emulator）真跑全绿**。PR #104 15/15 全绿（iOS core 一腿 15m 失败为与 androidTest 改动
> 无关的基建抖动，重跑通过）。合并 `89763b01`。状态推进：**§21/§22 全部语义（含 §22 正向 add）
> 在 Android 设备 SQLite 执行面 RUNTIME_VERIFIED（模拟器）**；跨端 .depmap 容器恢复链路仍属
> 设备桶（与 Argon2id 同）。
> **2026-12-18 · vitest 5 升级 + 全树 audit 清零（PR #103，里程碑收口轮抓获）**　三端身份治理收口后
> 按 §25 跑里程碑 `check:full`——**deps gate 真实失败**：全树 audit 6 high/critical。定性：全部在
> dev 工具链（`--omit=dev` = 0 证实）；vitest 3 链从 DEPENDENCY_POLICY 已登记的 moderate **升级为
> critical**（tinypool RCE，GHSA-5gmw-xhrv-c9v3 / GHSA-85c8-ppgw-ccpr）。按规则 5 预留的
> 「vitest 5 计划性升级轮」当轮完成：core vitest/@vitest/coverage-v8 3.2.7 → **5.1.2**（成对解
> ERESOLVE）；web vitest → 5.1.2 + **vite 7.3.7 → 7.3.8**（dev server RCE patch）；非破坏性
> audit fix 清 brace-expansion/cross-spawn/source-map-js/semver；DEPENDENCY_POLICY 表+规则 4/5/6
> 同步。验证：**core check:full 全绿（全树 audit 0）**；vitest 5 零破坏——core 47 文件/**537 测试**
> 全过、web 6 文件/**49 测试**全过、web check 全绿。PR #103 15/15 全绿（phone@1.0 evidence 一腿
> Maven 429 限流抖动，重跑通过）。合并 `14977320`。里程碑口径：本轮（PR #90–#103）的
> 身份治理三端收口 + SOF 内核 Canonical 化在 check:full 口径下验证通过。
> **2026-12-17 · Android 身份治理写路径设备面验证（PR #102）**　收尾 PR #99 的状态缺口：写路径当时
> 如实记「repo TESTED(JVM) / UI COMPILED」，缺设备 SQLite 执行面。新增 instrumented 测试
> `IdentityGovernanceDeviceTest`（androidTest，AppContainer 真实单例 + 真实设备 SQLite，CI 模拟器
> 腿 x86_64 真跑）：① **§21 设备面**——创建 phone+identifier 锚点 → setIdentitySubtype email →
> identifier 原样保留 + revision 恰好 +1 → 往返 phone → raw 保真不丢值 + revision 再 +1；
> ② **§22 性质 1 设备面**——已确认 identifier 不可变，就地改值 REJECT（"immutable"）且不落盘
> 不 bump。边界如实：§22 正向 add 的设备面留待跨端恢复证据轮（Android 创建通路恒带 identifier，
> null 态只能来自 web 创建数据经 .depmap 恢复进设备，与 Argon2id/容器链路同属设备桶）。
> 验证：本机 `:app:compileProductionDebugAndroidTestKotlin` 编译通过；**CI Instrumented 腿
> （x86_64 emulator）真跑全绿**。PR #102 15/15 全绿（一次通过）。合并 `e93ab140`。状态推进：
> §21/§22 写路径设备 SQLite 执行面 **RUNTIME_VERIFIED（模拟器）**；真机执行面仍属设备桶。
> **2026-12-17 · iOS XCUITest 腿 flake 定性（重跑绿）**　PR #101 轮记录的「存量红」经定性修正为
> **flaky**：① 两次失败挂**不同用例**（privacy masks vs session-projection）；② **纯 docs 提交**
> （ebc9f3c/51a6e34/b621587）同样失败——与代码无关；③ **main @ cb75d81 同 commit 重跑 → SUCCESS**
> （run 50141684891，fail → rerun 绿完成瞬态判据）。定性：XCUITest 模拟器 UI 自动化时序敏感的
> flaky 套件（iPad 腿高发），非代码回归；回溯性确认 PR #101 的合并判断正确（其真实验证 =
> iOS core 腿 swift test，全绿）。该腿后续仍会偶发瞬态失败，按既定协议 `gh run rerun --failed`
> 处理；若单用例开始稳定失败再升级为定性轮。
> **2026-12-17 · iOS 身份治理写路径对齐（PR #101，spec §21/§22）**　三端收口的最后一端。实现与
> web/Android/Harmony 同款纪律：**GraphRepository.setIdentitySubtype**（§21：kind/词表 gate →
> identifier 原样保留 raw 保真 → 写后 confirmedIdentityAnchorProfile re-decode fail-closed →
> driver.transaction + bumpRevisionIfNeeded(mutNodeUpdate) 恰好一次）；**setIdentityIdentifier**
> （§22 add path：五道 gate，已确认 identifier immutable REJECT）；`replaceIdentityProfileJson`
> 同名键替换 + 可注入 nowIso（确定性测试）。验证：新增 `IdentityAnchorWritePathsTests` 3 例
> （XCTest，swift test 于 CI macOS 腿真跑）——§21 identifier 保真 + 往返 + revision 两次写各 +1；
> §22 补录 trim 生效 + 一次性 + immutable REJECT 不落盘不 bump；fail-closed + kind gate——
> **iOS core 腿全绿**。PR #101 合并 `07f2e711`。盲写 Swift 的三轮 CI 往返修复如实记录：
> ① fieldsJson 可选解包 4 处 + Json.str 显式限定（首轮全文件替换误伤既有行，已按
> 「revert origin/main + 重新纯追加」恢复干净 diff）；② 测试缺参数标签；③ 局部变量遮蔽同名函数。
> **存量红如实记录**：`iOS fresh canonical + XCUITest closure` 腿在本轮之前的 main @ b621587
> 已是 failure（时间戳证据），失败用例 `testProductionVNextPilotReadsSessionProjectionAndHonorsPrivacy`
> （session-projection/privacy 的存量 UI 断言，与本轮纯增量方法无关）——属**预存失败，非本轮引入**，
> 需单独定性轮处理。
> **2026-12-17 · Harmony 身份治理写路径对齐（PR #100，spec §21/§22）**　三端收口：web（#97/#98）与
> Android（#99）落地后，Harmony 生产层实现同款纪律。**GraphRepository.setIdentitySubtype**（§21：
> kind/词表 gate → identifier 原样保留 raw 保真 → 写后 confirmedIdentityAnchorProfile re-decode
> fail-closed → withTransaction + bumpRevision 恰好一次）；**setIdentityIdentifier**（§22 add path：
> 五道 gate，已确认 identifier immutable REJECT）；模块级 replaceIdentityProfileJson（fields_json
> 同名键替换）。验证：**本机 DevEco hvigor host 测试 239/239 全过**（新增 4 例：§21 identifier 保真 +
> 往返 + revision 一次；未知 subtype REJECT 不落盘不 bump；§22 补录 trim 生效 + 一次性 + immutable
> REJECT 不落盘不 bump；kind gate 双路径拒绝）——真实 ArkTS 运行时执行；canonical 分母 168 不变
> （166 执行 + 2 设备桶如实分账）；`REPOSITORY_HOST_TEST_COUNT` 17 → 21 账目同步。PR #100 15/15
> 全绿（iOS 腿一次 CANCELLED 为 runner 抖动，重跑通过）。合并 `e18fb23a`。状态如实：Harmony 写路径
> **TESTED（host ArkTS）**；设备执行面仍无（ArkData 属设备桶，如实记录）。三端身份治理写路径至此
> 口径一致：创建（§17）→ 分类修正（§21）→ 标识补录（§22）；唯一不变式三端同守：已确认 identifier
> 永不就地改值。
> **2026-12-17 · Android 身份治理写路径对齐（PR #99，spec §21/§22）**　web 落地 §21/§22 后的 Android
> 对齐轮（跨端恢复使 web 创建的 identifier-less / 分类修正过的锚点在 Android 真实可达）。实现与 web
> worker 同款纪律：**GraphRepository.setIdentitySubtype**（§21：kind/词表 gate → identifier 原样保留
> raw 保真——跨 subtype 翻转往返不丢值 → 写后 confirmedIdentityAnchorProfile re-decode fail-closed →
> UPDATE + bumpRevision 同事务）；**GraphRepository.setIdentityIdentifier**（§22 add path：五道 gate，
> 已确认 identifier 不可变 REJECT）；AppContainer 转发；生产 UI（NodeDetail 六问屏）新增「身份锚点」卡
> （当前类型如实展示 + 其余 subtype 显式修正按钮 + §22 一次性补录输入与不可变警示）。验证：JVM
> `:repos:test` BUILD SUCCESSFUL——DependencyIdentityProfileTest 3 例（§21 identifier 保真 + 往返 +
> revision 恰好一次；§22 模拟 web 创建的 subtype-only 锚点跨端恢复 → 补录生效 → 再补录 REJECT
> immutable 不落盘不 bump；fail-closed + kind gate）；生产 UI `:app:compileProductionDebugKotlin`
> 编译通过（**COMPILED**，Compose 行为的模拟器/真机证据属后续 UI 证据轮）；`:app:assembleDebug`
>
> - 模拟器 instrumented/UI contract 腿随 CI 全绿。PR #99 15/15 全绿（一次通过）。合并 `251f8353`。
>   状态如实：repo 写路径 **TESTED（JVM）**；生产 UI **COMPILED**（待 UI 证据轮）。
>   **2026-12-17 · 标识值补录 add path（PR #98，spec §22 spec-first）**　收尾 §21 显式留白：创建锚点时
>   identifier 可选（留空 = 暂未记录），但此后**没有任何补录入口**，只能退役重建。本轮走 spec-first：
>   identity-anchor-subtype-v1.md 新增 **§22 Identifier confirmation (add path)**——五道 gate（kind /
>   profile 已确认 / **当前 identifier == null（否则 REJECT）** / subtype ∈ phone|email（other_identity
>   不携带 identifier，decoder 规则）/ value 非空）→ 写 identifier 块（user_confirmed + now，profile
>   其余字段原样保留）→ 写后 fail-closed 复验 → graphRevision 恰好一次。永久性质：**已确认 identifier
>   不可变**（§21 out-of-scope 维持：改值 = 退役重建，永不就地改值）。实现：worker 新命令
>   `set_identity_identifier` + 对象详情「补录标识值」对话框（一次性动作，补录后按钮消失）。顺带修复
>   规则违规：建库对话框手写的 subtype 联合类型副本 → InfrastructureProjection.identityEditor 词表
>   投影（对话框打开时自取，AppShell 快速添加入口同样受益）。验证：E2E-L17——phone 无号码 → 补录 →
>   详情显示标识值 → 按钮消失 → 持久；chromium/firefox/webkit 全过；chromium 全量 **75/75**；
>   web/core check 全绿。PR #98 15/15 全绿（一次通过）。合并 `62a69dd3`，publish-web 成功，线上实测
>   bundle index-CvLV4KSU.js 含「补录标识值」/set_identity_identifier 标记。至此身份锚点治理旅程完整：
>   创建（§17）→ 分类修正（§21）→ 标识补录（§22）；唯一不变式：已确认 identifier 永不就地改值。
>   **2026-12-17 · 身份类型重确认（PR #97，spec §21 spec-first）**　收尾身份锚点旅程缺口：spec §17 冻结了
>   创建事务，但**分类修正**无治理写路径——误选 other_identity 的锚点永远是 other_identity，更换手机号
>   模板被 §6 subtype gate 永久挡住。本轮走 spec-first：identity-anchor-subtype-v1.md 新增 **§21
>   Subtype re-confirmation**（kind gate → 词表 gate → 写 profile v1 + user_confirmed + now →
>   **identifier 原样保留**（§14 独立确认值，UI 如实披露；保守替代 = 退役重建）→ 写后 fail-closed
>   复验 → graphRevision 恰好一次；机器永不推断 §3 不变；out of scope：已确认 identifier 的补录/改值，
>   换号由退役重建/变更计划建模）。实现（set_region_fact 同款纪律）：worker 新命令 `set_identity_subtype`
>
> * NodeDetailProjection 新增 identityEditor 词表（IDENTITY_ANCHOR_SUBTYPES，UI 零手写副本）+
>   对象详情「修正身份类型」对话框。验证：E2E-L16——误选 other_identity → 修正 phone_number →
>   详情如实更新 → **更换手机号模板随 gate 解锁** → 切走切回持久；chromium/firefox/webkit 全过；
>   chromium 全量 **74/74**；web/core check 全绿。PR #97 15/15 全绿（一次通过）。合并 `765c3f40`，
>   publish-web 成功，线上实测 bundle index-MKP-n9v4.js 含「修正身份类型」/set_identity_subtype 标记。
>   流程插曲：提交误落在本地 main，已按「分支快照 + main 回退 origin/main + 分支重推」恢复，未污染远端。
>   **2026-12-17 · web findings 调用方采用 §4.1.1 内核（PR #96）**　收尾 PR #94 边界注记的 web 对齐：
>   worker findings() 改调 Canonical 内核 `computeSingleSourceKeys`（web 不再手写第二份路径多重性
>   实现），调用方 lens **显式化**（只对 required 路径浮现 SOF——§4.6 管关键性认知，INV12：
>   unknown 只 needs_review），行为与改动前完全一致；删除 coveredKeys 死代码（#87 收紧后不可达：
>   ≥2 活跃组员 ⟹ 入边数 ≥2，`incoming.length !== 1` 已先行排除）。验证：SOF 语义 E2E 全过
>   （L9 四步含组确认→SOF 消失→成员退役→SOF 重现）；chromium **73/73**；web check 全绿
>   （含产物门禁）。PR #96 15/15 全绿（一次通过）。合并 `d71c489f`，publish-web 成功，
>   线上 bundle index-QphbqIrI.js。剩余调用方对齐：Android/iOS/Harmony 生产 findings 的
>   lens 范围（各自产品级轮次）。
>   **2026-12-17 · criticality 决策更新补钉 + PR #93 注记勘误（PR #95）**　复查发现 PR #93 的治理注记
>   「Android 同样未暴露 criticality 更新」**不准确**——按 `setDependencyCriticality` 检索，Android 生产层
>   早已完整实现（GraphRepository 含 §12 注释与 bumpRevision 语义 + AppContainer + 生产 UI
>   「标记为必需 / 取消必需」按钮，InfraSecondaryScreens.kt）；真实缺口是**零专属测试**（仅截图证据
>   测试顺带调用一次）。本轮新增 JVM 测试 `DependencyCriticalityTest` 钉住 §12 语义：unknown→required
>   （值生效 + revision +1）→ 同值重复设置幂等不 bump → required→unknown 双向。验证：本机
>   `:repos:test` BUILD SUCCESSFUL；`:repos:test` 由 android-ui-vnext-preview（main push）在 CI 复跑；
>   PR #95 15/15 全绿（phone@1.0 evidence 腿一次模拟器 boot 超时，重跑通过）。合并 `efe169df`。
>   教训：检索生产实现时枚举动词变体（set/update/confirm），避免「未暴露」误判。
>   **2026-12-16 · SOF 路径多重性内核 parity（PR #94，§4.1.1 spec-first 全流程）**　收尾 PR #87 治理注记：
>   SOF×组语义此前无共享 fixtures 钉住，三端 findings 各自实现可再漂回「组存在即豁免」。本轮按
>   变更顺序走全流程：spec（infrastructure-findings-vnext.md **§4.1.1 冻结** `computeSingleSourceKeys`，
>   四性质：retired 非路径 / 组不豁免 / criticality 不参与 §4.1 / capability 独立计数）→ core 纯函数
>
> - 6 单测 → conformance `findings-sof` **7 例**（manifest **161 → 168**）→ 三端口径实现
>   （Kotlin/Swift/ArkTS 各自 core domain + runner 端口）。验证：Android `:conformance:run` **168/168**
>   （本机 JDK17 实跑）；**Harmony host conformance PASS**（166/168 执行 fail=0，2 条如实设备桶，
>   三处账目分母同步）；**iOS macOS CI 腿复现 PASS**；core check 全绿；PR #94 全绿（Android 两腿
>   模拟器 boot 超时为 docs-only commit 上的基建抖动，重跑通过）。合并 `71068a80`。
>   顺带修复生成器缺陷：再生时静默丢弃手工类目 manifest 登记 → 自动合并保留。
>   边界：三端生产 findings 调用方的 lens 范围（capability/criticality 过滤）本轮未改——内核口径
>   已冻结，调用方对齐是各端后续轮的产品级变更。
>   **2026-12-16 · criticality 决策更新（PR #93）**　旅程探针发现又一个「Core 有、UI 无」断点：Core 仓库
>   早有 `DependencyRepository.updateCriticality`（§9：值真正变化才 bump graphRevision），但 web 协议/UI
>   均未暴露——criticality 只能在确认那一刻选择，之后无法修正；用户默认 unknown 确认后意识到
>   「这条路径必须保留」只能**销毁重录**（丢 confirmedAt/evidence/origin），Now 页
>   「关键性未知的关系」注意项因此没有天然解决路径。**定性：无需 Canonical 变更**——criticality 是
>   用户对自身已确认关系的 asserted 强度，更新 = 用户对自己数据的决策修正；§9（机器永不产生 required）
>   与 INV12（unknown 只 needs_review）不变式完全不受影响。实现：协议新增 `update_criticality` 命令
>   （worker 直调 deps.updateCriticality 原子 commit）+ 对象详情入/出边行「关键性改为 required / unknown」
>   按钮（仅活跃边）。E2E-L15：unknown → Now 注意项 = 1 → 升级 required → 归零 → 第二条 required 降级
>   unknown（双向可用）→ 切走切回持久。chromium **73/73**、firefox/webkit 新用例通过、web check 全绿
>   （含产物门禁）、core check 全绿。PR #93 15/15 全绿（一次通过）。合并 `84d45b8a`，publish-web 成功，
>   线上实测 bundle index-CWKxEL8i.js 含「关键性改为」/update_criticality 标记。治理注：Android 同样
>   未暴露 criticality 更新（与 PR #87 同款 parity 注记，后续如需对齐随 Android 轮处理）。
>   **2026-12-16 · 双标签页写者围栏旅程钉住（PR #92）**　旅程覆盖盘点发现：单写者保证（§19/B2）此前
>   只有 unit（lease.test.ts 状态机断言），真实浏览器两标签页旅程从未实测。新增 E2E-L14 钉住四步：
>   Tab B 打开同一份 Reality → **显式阻断屏**（lease-blocked，非静默降级）；A 心跳续期期间点
>   「重新检查」→ 仍被阻断；A 关闭（pagehide → release+expire）→ B 重新检查 → 接管解锁；
>   接管后 A 的数据可见且 B 可真实写入（新 epoch 围栏写路径）。**本轮为纯钉住轮，无源码改动**——
>   旅程闭环无断点：claim 重试窗口（TTL+2s）正确吸收 pagehide 异步释放竞态，阻断文案如实。
>   验证：chromium **72/72**（71+1）、firefox/webkit 新用例通过、web check 全绿（产物无变化）、
>   core check 全绿。PR #92 15/15 全绿（一次通过）。合并 `c597087c`；publish-web 按路径过滤未触发
>   （无产物变化，线上应用本就未变）。
>   **2026-12-16 · 自动锁定：陈旧链修复 + E2E-L13（PR #91）**　锁定旅程中唯一无 E2E 的面。代码探针发现
>   两个真实缺陷：① **`visibilitychange` 监听泄漏**——effect 依赖 `[status, prefs.autoLockMinutes, lock]`，
>   每次命令后的 refresh 都重建检查链，cleanup 只移除 pointerdown/keydown/focus，匿名 visibilitychange
>   闭包永不移除、长会话持续累积；② **陈旧链提前锁定**——泄漏闭包持旧 prefs 的 deadlineMs，改长超时后
>   累计空闲超过旧值时一次标签页切回即按旧值锁定，多条陈旧链还会并发触发 lock()（重复 terminate/重建
>   worker）。修法：**代际号守卫**（autoLockGenerationRef，check() 只在最新一代行动）+ cleanup 补齐
>   visibilitychange。E2E-L13（此前零覆盖）：UI 选项最小 5 分钟不可真实等待，用 prefs 读取契约
>   （localStorage pdig.web.prefs.v1 接受任意正数）播种 0.05 分钟驱动真实 timer→lock()→锁定屏→解锁恢复
>   全链路；a=到期锁定→解锁恢复，b=真实 UI 选项「0=不自动锁定」，c=demo 数据豁免。验证：chromium
>   **71/71**（68+3）、firefox/webkit 新用例 6/6、web check 全绿（含产物门禁）、core check 全绿。
>   PR #91 15/15 全绿（一次通过）。合并 `f6ff72a7`，publish-web 成功，线上实测新 bundle
>   index-BrO_6QgA.js（「自动锁定」/prefs key 标记在；代际守卫为局部变量 minify 后不可见，行为由
>   CI E2E-L13 实测）。
>   **2026-12-16 · 组合提案到达用户（PR #90）**　旅程探针发现逻辑断点：Core 的 GroupProposal 生命周期
>   （detect/accept/reject，§10/§11）在 web worker 三条命令与 state 投影俱全，但 **UI 从未渲染、
>   侦测从未触发**——机器的备用组合提案永远不可见，用户只能凭手工组构建器自己想到。修法（web-only，
>   不动 Canonical）：boot 解锁后 + 五个边/组变更命令（confirm_dependency、accept_proposal、
>   retire_dependency、create_group、retire_group）在同一 commit 原子追加侦测；投影新增
>   GroupProposalView（worker 解析成员 logical key → 名称/活跃态，UI 零 key 解析、零枚举副本），
>   只下发**可行动**提案（pending + ≥2 活跃成员 + 未被活跃组覆盖）；呈现两处——对象详情组构建器上方
>   「系统检测的备用组合候选」（接受 → DependencyGroup + SOF 消失；拒绝 → §11，无显著新证据不重提）
>   与导入页「备用组合候选（未进入 Reality）」区。验证：E2E-L12（单边不提议 → 候选出现 → 对象详情
>   接受 → 已确认组合；第二对在导入页拒绝 → 切走切回不重现）；chromium **68/68**、firefox/webkit
>   新用例通过、web check 全绿（含产物门禁）、core check 全绿（circular=0 / network / secrets）。
>   PR #90 15/15 全绿（一次通过，零重跑）。合并 `3fcc5fc8`，publish-web 成功，线上实测 bundle
>   含「系统检测的备用组合候选」/detect_group_proposals 标记。
>   **2026-12-16 · 对象资料编辑（PR #89）**　补上旅程实测暴露的「录错无法修正」缺口：对象详情新增
>   **「编辑资料」对话框**——名称必填；issuer / last4 仅支付工具可见（last4 限 4 位数字，明示
>   「不要填写完整卡号；PDIG 不存储支付凭证」）。走 worker 现有 `update_node` 通路（写后复验照旧）；
>   身份锚点受治理字段（subtype/identifier）不进对话框（改锚点需 spec）。对话框如实说明：修改只影响
>   展示资料，已确认关系与地区事实不受影响。验证：E2E-L11（node-edit.spec.ts）——录错卡 → 编辑更正 →
>   详情（含 •••• 8888 遮蔽展示）与基础设施列表同步；本地 chromium **67/67**、unit **49/49**、
>   web check 全绿（含产物门禁）。PR #89 15/15 全绿。合并 `1c4a9b42`，publish-web 成功，
>   线上实测 bundle 含「编辑资料」/update_node 标记。
>   **2026-12-16 · 地区冲突告警 + 多地区正路（PR #88）**　旅程五两个结论：
>   ① **诚实性补强**：worker 的 regionLensView 在单节点同优先级地区冲突时把对象从所有地区桶剔除，
>   conflictTerritories 与 status=needs_review 存在但 Now 页从未渲染——冲突对象会从地球/地区视图
>   静默消失。现在 Now 页渲染**「地区事实冲突待复核」告警**（列出冲突地区 + 去向说明 + 指引到
>   对象详情复核），不再无声（spec 意图「绝不静默挑一个」的展示侧补全）。
>   ② **多地区正路实测**（旅程前提修正）：卡A=CN + 卡B=HK 是健康的多地区分布而非冲突——
>   实测**两个真实胶囊同时亮起**（CN/HK 各 1 对象），胶囊 → 地区视图 → 各自对象可见
>   （Esc 关地区抽屉后切第二个胶囊）。转正 region-conflict.spec.ts（E2E-L10 两步全过）。
>   web check 全绿；chromium **66/66**。PR #88 15/15 全绿（webkit 一次单用例失败重跑通过）。
>   合并 `2303ff16`。
>   **2026-12-16 · SOF 组豁免对齐 Canonical §4.1（PR #87）**　旅程四发现的「ANY 组名存实亡仍抑制 SOF」
>   经三端排查**定性为 web worker 偏离 Canonical**（非 Core 语义缺口，无需走 spec/fixture 流程）：
>   Canonical findings §4.1 = 「一条活跃路径 且 无第二条已确认活跃路径」（退役边不是活跃路径）；
>   **Android** 只数活跃入边、无组豁免（一直正确）；**web worker** 的 coveredKeys 只判断组存在、
>   不查成员状态（过度抑制）。修法：coveredKeys 豁免收紧为**组活跃成员边 ≥ 2**（成员状态由依赖
>   仓库实时判定）。行为变化：组成员退役到只剩 1 条活跃边时 **SOF 重新触发**——这正是产品该说的
>   话（「你确认过的备用已经没了」）。E2E-L9 G3 断言翻转为 returns: true（4 步全过）；
>   web check 全绿；chromium **65/65**；Harmony/iOS findings 各自实现随 CI 全绿。
>   PR #87 15/15 全绿（Android 两腿 Maven 429 限流重跑通过）。合并 `f10bd520`。
>   治理注：Android 与 web 现均对齐 §4.1；Harmony/iOS 的 findings 实现各自独立，后续 parity
>   矩阵如需覆盖 SOF×组用例，随 Canonical fixtures 扩展另行处理。
>   **2026-12-16 · 备用组确认旅程（PR #86）**　旅程四实测从未验证的核心产品语义
>   **DependencyGroup**（NodeDetail 组构建器）：两条 required 资金来源 → 勾选 + ANY → 确认组合成功；
>   **SOF finding 随组确认消失**（Core 规则：组存在即抑制单点告警）；组内成员退役后 SOF 仍被抑制
>   ——**Core 语义边角如实记录**：coveredKeys 只判断组存在、不查成员状态，ANY 组名存实亡是否降级
>   告警属 Core finding 规则，改动需 spec-first 全流程（Canonical → fixtures → 三端 conformance），
>   不在 web 循环擅自改；现状缓解 = 组/关系列表如实显示「已终止」成员（E2E 断言）。转正
>   `lab-group.spec.ts`（E2E-L9 四步全过）。web check 全绿（含产物同步门禁）。合并 `a67d68bc`。
>   治理提醒：后续若产品决定收紧该语义，须从 Canonical finding 规则改起，勿在端上绕过。
>   **2026-12-16 · 地区事实确认上 web（PR #85）**　补上**真实数据永远到不了的签名面**：地球地区胶囊 /
>   地区视角 / 地区深链此前只有 demo 种子能填充——web 协议没有写入 RegionFact 的通路（core 有治理结构
>   `fields['region_facts']` v1 + fail-closed decoder，update_node 能写 fields，但 UI 从未暴露）。
>   实现：Worker 新命令 **`set_region_fact`**（读原始 fields → decode → 同 facet 旧 confirmed 如实
>   retired 历史保留 → 追加 confirmed/user_confirmed → **decoder 写后复验**，照 update_maintenance_fact
>   fail-closed 先例）；NodeDetailProjection 新增 **regionEditor 词表**（REGION_FACETS 6 值 + ISO 3166
>   alpha-2 全表，来自 core/domain，UI 零手写枚举，照 maintenanceEditor 先例）；对象详情新增**「地区」区**
>   （当前事实展示 + 确认地区对话框，空态明示「不由号码/币种推断」）。facet 中文词是 presentation，
>   可选值仍以 Core 投影为准。
>   验证：E2E-L8（新增）——确认地区 → 详情显示签发地区/CN → **现在页地球出现真实 CN 胶囊**（非 demo）→
>   点胶囊进地区视角含该对象；web check 全绿（含 artifact-sync）；chromium **64/64**。
>   PR #85 15/15 全绿（iOS 腿一次 runner 容量未领取，重跑通过）。合并 `0b914e3d`，publish-web 成功，
>   线上实测新包含 set_region_fact / 确认地区标记。写入仍经 WriterFence/lease；RegionLens 只聚合
>   confirmed 事实、永不推断。
>   **2026-12-16 · 本地 check 并入产物同步门禁（PR #84）**　#83 的教训落地：`check:web-generated`
>   （重建 + git diff，约 4.5s）并入 web 本地 `npm run check`——产物失同步这类错误以后**本地就拦**，
>   不再等 CI。顺带删除单列改版后无引用的死文件 `ContextPanel.tsx`。行为无变化；
>   web check 全绿（含新门禁）；chromium 实验室面 5/5。PR #84 15/15 全绿（iOS 腿两次遇 macOS
>   runner 容量未领取，第三次通过——同款基建抖动），合并 `9038aff6`。
>   **2026-12-16 · 节奏文案补齐（PR #83）**　#82 时文案行未随源码重建产物（CI `generated artifact in sync`
>   门禁拦截：源码新、website/app 旧）。补 build:web + 文案行「应用打开期间约每 30 分钟检查一次 ·
>   关闭页面即停止」，15/15 全绿后合并 `27c344c5`，线上已含该标记。流程教训：**改 src 后必须
>   build:web 再提交**（产物同步门禁会如实拦截）。
>   **2026-12-16 · 提醒上移 Provider + 文案对齐 + 周期补测（PR #82）**　自查发现两个真实问题：
>   ① **提醒只在日程页挂载期间检查**——用户停在任意其他页面时提醒不触发，与「应用打开期间」预期
>   不符 → 检查逻辑上移 **LabProvider 层**（挂载 + 每 30 分钟；关页面即停；lastNotifiedOn 每日至多
>   一条去重兜底，Provider/日程页双 interval 也不会重复打扰）；日程页只留设置 UI 与窗口预览。
>   ② 设置区文案与实际节奏对齐（「应用打开期间约每 30 分钟检查一次 · 关闭页面即停止」），
>   不再使用与实现不符的「每天 09:00」表述。另补周期推算单测：**每周（7 天锚点对齐）/ 每季 /
>   每半年**（此前零验证），unit **49/49**。CI 期间 firefox 430 布局审计两次瞬态失败 → 用一次性
>   诊断 spec 实测（稳定后 0 溢出）定性为 **boot 竞态**（审计 600ms 即测量，worker/首帧未稳）→
>   审计稳定等待 600→1200ms（断言不变），**同 commit web-vnext 连跑两次全绿**后合并。
>   web check 全绿；chromium 63/63；合并 `f4b8f381`，publish-web 成功，线上实测含新文案标记。
>   **2026-12-16 · 深链门 + 归档关联如实显示（PR #81）**　旅程三实测再修 2 个真实问题：
>   ① **关闭态深链绕过**——`#/lab/billing` 等直链在实验室关闭时仍渲染完整内容，违反「我」页
>   "关闭时不渲染任何实验室内容"的承诺 → 三个实验室页统一加**关闭态门（LabGate）**：深链/书签直达
>   只显示边界横幅 + 开启按钮（Hooks 规则下门置于各视图 Hook 链之后）。② **归档关联静默误导**——
>   订阅关联的卡归档后，编辑时下拉里链接静默消失（select 无匹配项显示为空）但 nodeId 仍在，
>   UI 与数据不一致 → 如实保留选项并标注「（已归档或不可用）」。`?lab=1` 深链自动开启实测通过。
>   探针转正 `lab-edge.spec.ts`（E2E-L7：gated while disabled: false 泄漏 / query param true /
>   archived link honestly: true）。web check 全绿；chromium **63/63**；PR #81 **15/15 检查全绿**；
>   合并 `8a273efa`，publish-web 成功，线上实测新包含「实验室未开启 /（已归档或不可用）」标记。
>   **2026-12-16 · 互动面补全 + 发现性修复（PR #80）**　旅程二（换肤/手动日程/ICS/提醒授权/提案确认/
>   锁定持久）实测后修掉第 5 个互动断点：**对象详情在实验室未开启时没有任何实验室痕迹**（用户建卡后
>   打开详情，看不到换肤/订阅/充值/日程能力的存在）→ 未开启时显示「实验室（未开启）」入口卡 +
>   「在这个对象上开启实验室」一键开启（显式 opt-in，入口放到能力所在处）。旅程二转正为
>   `lab-extended.spec.ts`（E2E-L6）：换肤跨刷新/解锁持久、手动日程进日历、ICS 真实下载（PDIG-lab.ics）、
>   提醒授权落盘（notify + lastNotifiedOn）、提案接受进 Reality（merchant_agreement 入详情）、锁定持久。
>   过程中修掉一个**诚实性设计问题**：提醒勾选框原把「用户偏好」与「浏览器权限」耦合（权限未批则勾选
>   拒绝变化，CI 无头环境必挂）→ 解耦：勾选框只反映偏好（始终可切），浏览器授权状态单独一行如实展示
>   （已授权/未申请/被拒/不支持），通知只在真正授权时弹出。Webkit J6 锁定腿改为 hash 直达（消除按钮
>   查找依赖）。web check 全绿；chromium **62/62**；PR #80 **15/15 检查全绿**（一次 Maven 429 重跑通过）。
>   合并 `4f9b1678`，publish-web 成功，线上实测新包含「在这个对象上开启实验室 / lab-notify-status」标记。
>   **2026-12-16 · 实验室逻辑闭环（PR #79）**　用「新用户全旅程探针」（12 步：空态 → 顶栏快速添加 →
>   建关系 → 首页可见 → 订阅关联真实卡 → 日程出现续费 → 点日期事件详情 → 卡片详情关联订阅 →
>   手机号充值/保号 → 记录可见 → 变更计划 → 遮蔽不泄漏）实测整条路径后修掉 4 个真实断点：
>   ① 实验室三页无互通导航 → 页内 tab（订阅与费用/日程与提醒/回收站）；② 充值/保号记录错放在回收站页 →
>   挪到日程与提醒页（只读），回收站只管回收站；③ 种子订阅全部「未关联对象」→ 首次开启实验室时自动
>   按序挂到已确认支付工具（只动 `lab-cost-*` 且未关联的）；④ 日历点某天只开第一条事件 → 事件详情展示
>   当天全部（逐条核对/登记/查看对象），首页实验室日程条目可点直达。探针转为正式 E2E
>   `lab-journey.spec.ts`（E2E-LJ，12 步全过）。web check 全绿；chromium **61/61**。
>   PR #79 **15/15 检查全绿**（Android/iOS 工作流未触发属 path 过滤），合并 `8ee8c8d5`，
>   `publish-web` 成功，线上实测新包含 `lab-tab-billing` / `lab-maintenance-records` 等 v3 标记。
>   **2026-12-16 · 实验室 v2：对象关联 + 互动 + 提醒接线（PR #78）**　响应「逻辑不通、互动没有」：
>   订阅可关联**已确认支付工具对象**（受控下拉、遮蔽感知；不产生新现实关系、不参与 Impact），费用按对象
>   汇总（隐私投影 + 「查看对象 →」跳转；未关联/对象不可用回退「未关联对象」桶）；月历**日期可点** →
>   事件详情（标记已核对 / 号码保号登记 / 查看对象）；对象详情实验室区列出关联订阅并预填添加；提醒接线：
>   提前量偏好（当天/1/3/7 天）+ 窗口预览 + 显式授权后的**本页**匿名合并通知（仅页面打开期间检查，
>   每天至多一条，无后台推送）。词表收口：币种/周期/预设由 `tools/codegen/inventory-lab.mjs` 从
>   `inventory-lab.json` 生成 `web/src/lab/catalog.generated.ts`（`--verify`），UI 不再手写枚举；
>   `INVENTORY_LAB.md` 增补「Web 试用面」边界。边界不变：数据仍只存本机 `pdig.web.lab.v1`。
>   验证：web `npm run check` 全绿；unit **46/46**（+dueWithin/groupByNode/续费携带关联对象）；
>   chromium E2E **L1–L5 全过**（新增：订阅关联真实对象→按对象汇总→跳转详情；月历可点→事件详情→核对后消失）。
>   PR #78 **15/15 检查全绿**（Android/iOS 工作流未触发属 path 过滤；Android app 腿首跑遇 Maven Central
>   429 限流，重跑通过，与 #77 同款基础设施抖动）。合并 `d5b2cd76`，`publish-web` 成功，线上实测
>   新包 `index-GP2WUj6l.js` 含「查看对象 / 提前 7 天 / 未关联对象」等 v2 标记。
>   **2026-12-15 · PR #77 合并 + 线上部署**　`codex/inventory-tools`（12 提交：号卡实验室 →
>   手机交互原型 → Web 呈现层对齐 → Web 实验室）经 [PR #77](https://github.com/huangdi97/PDIG-DepMap/pull/77)
>   合入 main（merge commit `ab1f985d`）。**PR 18/18 检查全绿**：Canonical/Shared Core、Android
>   JVM+conformance+模拟器 instrumented+UI 契约子集、四条 postfreeze 取证腿、Playwright
>   chromium/firefox/webkit + 视觉矩阵、iOS core + XCUITest 闭环、Harmony 静态。过程中两起
>   **基础设施抖动**均已定性并重跑通过（未改代码、未降断言）：phone-font15 连续两次被
>   Maven Central 429 限流（同一构件 kotlin-reflect-1.9.23.pom，同 run 其余腿全过，第三次 17m7s 通过）；
>   iOS XCUITest 腿因 macOS hosted runner 容量不足未被领取（当天 main 自己的同 workflow 同样失败）。
>   合并后 `publish-web` 从 `ab1f985` 发布 gh-pages；线上复验（github.io 与刷新后的自定义域）：
>   新设计令牌 #1561ed/#f4f7fb/#11233d 在部署 CSS 中，实验室能力（`pdig.web.lab.v1`、订阅与费用）
>   在部署 JS 包中。旧分支 `codex/inventory-tools`、`codex/readme-card-guide`、`codex/card-inventory`
>   已从远端与本地清理，仓库只剩 main + gh-pages。main push 触发的常规 CI 为同一棵树的重复验证。
>   **2026-12-15 · Web 实验室（号卡实验室试用面）**　按 `spec/ui-vnext/INVENTORY_LAB.md`
>   的隔离原则把实验室能力接到 Web：`web/src/lab/`（model/store/LabPages），「我 → 实验室」显式开关
>   （默认关，`?lab=1` 可开启）+ `#/lab/billing|agenda|trash` 三个路由。订阅与费用（周/月/季/半年/年
>   推算、月底取当月末、按原币分位聚合、不折算）、日程与提醒（月历 + 手工日期 + 续费推算 + 试用到期 +
>   匿名 ICS 按天导出）、回收站（订阅移入/恢复 + 维护登记 + 清空）、对象详情实验室区（卡面外观 5 色
>   presentation-only、充值登记/完成保号写实验室日程）。**边界**：示例数据只存本机浏览器
>   `pdig.web.lab.v1`（未加密），不写入加密 vault、不产生提案、不参与 Impact 判定；每页有实验室横幅；
>   关闭时不渲染任何实验室内容；首页「近期日程（实验室）」仅开关开启时出现。未改 Core/Schema/协议；
>   vault 与实验室数据零共享。验证：web `npm run check` 全绿（typecheck/lint/unit 41——新增 lab-model
>   10 条：锚点/月底/年度/跨年/分币种/ICS 去重与匿名/validDate 往返）；playwright chromium **59/59**
>   （56 原有 + E2E-L1~L3：默认关闭不渲染、订阅页种子与月份切换、日程/回收站）；build:web 重生成
>   SW 预缓存。对象-订阅关联、提醒提前量/锁屏预览、系统通知接线与多语言预设目录随实验室后续接入；
>   鸿蒙/iOS 试用页与 Android 实验包状态见上条与 NATIVE_PARITY_MATRIX。
>   **2026-12-15 · Web 呈现层对齐手机原型**　呈现层重做：`web/` 的设计令牌与组件语言改为
>   prototype/ 手机交互稿（R10 浅色消费端）方向——纸面 #f4f7fb、主蓝 #1561ed、白卡 20px 无边框极轻阴影、
>   41px 字形块、软色标签、白色胶囊筛选、整宽 CTA、深色 toast；顶栏改为「返回 / 页面标题（首页附当天日期）/
>   遮蔽 / 搜索 / 蓝色加号」的上下文头部，底部五项导航改白玻璃 + 蓝色激活；首页地球（WorldHero）与
>   earth.css 未动。基础设施页新增「全球资产」入口卡；对象详情新增 CSS 渐变卡面/号码面（遮蔽感知）；
>   计划行与计划页加进度条；「快速添加」入口进顶栏（复用既有 NodeCreateDialog，命令与 fence 不变）。
>   未改 Core、Schema、协议、导入与提案语义；ContextPanel 暂退（单列版式），组件文件保留。
>   原型中的订阅与费用 / 日历 / 提醒 / 卡面皮肤 / 充值保号属号卡实验室范围，未在 Web 产品面伪造。
>   验证：web `npm run check` 全绿（format / lint / typecheck / unit 31 / boundary / remote-assets）；
>   playwright chromium **56/56**（`PW_CHANNEL=chrome` 本机 Chrome）；states + visual 截图证据已更新
>   （`artifacts/web-states/local` 11 张、`web/artifacts/visual` 21 张 + visual-matrix.json）；
>   layout audit 6 档视口全过；core `npm run check` 全绿（网络原语 0 / 生产密钥 0 / UI gate PASS）。
>   教训：web 构建必须走 `npm run build:web`（重生成 SW 预缓存清单 + 同步地球纹理）——裸 `vite build`
>   会让离线用例失败，本轮已复现并修复。Firefox / WebKit 本机未跑（未下载 Playwright 浏览器，CI 覆盖）；
>   新呈现的人眼视觉验收 NOT_RUN（截图材料已就位）。
>   **2026-12-15 · 完整体验交互原型**　[prototype/](../../prototype/README.md) 是独立浏览器演示，沿用 R10 浅色方向与五入口。按[风险分级](../CHANGE_RISK_POLICY.md)与[完成定义](../DEFINITION_OF_DONE.md)分开记录示例验证和原生验收。只用虚构资料和内存状态，刷新即重置。日历可下载匿名样例，导入、通知、锁定和备份只展示流程。未更改原生端、生产数据库、Impact 内核或协议。核心 npm run check 通过 531/531，架构循环 0，网络门禁与密钥扫描通过。手机模板 28 个受保护文件校验通过，构建、4 项投影用例和 4 项静态服务测试通过。浏览器检查覆盖卡片、支付关系、单卡与多项失效、验证清单、换号预览、订阅、日期、导入核对、卡面、记录、遮蔽、排序与回收站。选用 2026-12-15 固定样例日期。Vite 提示单个 JS 包超过 500 kB，离线 HTML 含内嵌图片约 8 MB。

> **2026-12-15 · 号卡实验室**　用户仅授权在独立测试版本提前试用新增能力。分支 `codex/inventory-tools`，基线 `0029f80b`。见[构建和使用说明](../../spec/ui-vnext/INVENTORY_LAB.md)及[平台矩阵](../goals/NATIVE_PARITY_MATRIX.md)。按[风险分级](../CHANGE_RISK_POLICY.md)对提醒的本地密钥存储按 HIGH 复核，并对照[工程标准](../ENGINEERING_STANDARDS.md)、[完成定义](../DEFINITION_OF_DONE.md)、[开发协议](../AGENT_DEVELOPMENT_PROTOCOL.md)、[质量门禁](../quality/QUALITY_GATES_V1.md)和[失败处理](../FAIL_CLOSED_AUDIT.md)。未改正式 Schema、加密容器、Impact 传播、关系注册表和确认规则。仅使用合成资料。
>
> Android 在 SQLCipher 节点字段的 `inventory_v1` 保存手工资料。写入时核对原记录、挂载对象、引用、槽位与别名，事务保留其他资料字段，冲突拒写。模拟只读，恢复对照逐个去掉一个能力键后重算。用途不自动建边，批量绑定按用户逐项勾选创建 unknown 关系，已存在的关系不降级。路径查看设置深度与分支上限，循环或共享设备不推断独立。跨来源别名只提示用户再次选择，不存账单行。设备、槽位、过期归档和回收站只作用于实验资料。
>
> 提醒默认关闭，使用独立 Keystore AES-GCM 密钥保护无对象标识的日期集合。广播接收器不导出、不打开个人库。到期日通知无对象、金额或账号。导出匿名 ICS 需用户确认，只写日期和通用标题。调试包签名 v2 已验证，确认无网络或短信权限。关闭实验开关后重新合并普通 Manifest，包名为 `com.pdig.app`，没有通知权限、重启权限和实验接收器。Android API 36 专用模拟器确认与 `com.pdig.app` 并装。第一轮费用断言发现默认每周会产生多次扣费，改为每月并加严周期与金额断言后，两项新测试及七项相关回归通过。覆盖加密日期存取、重新调度与取消、订阅保存、移除和恢复、费用、逐条绑定、节点跳转和模拟。没有做真实重启送达或第三方日历导入验收。
>
> Android 应用单测 304/304，仓库 22/22，Android conformance 161/161。HarmonyOS DevEco 主机 228/228，新加三项，含 159 个可执行一致性用例。鸿蒙实验包已编译未签名，修复了首次构建的预设解码弃用警告并重新打包。复查了 APK 与 HAP 内置的资源字节和包名。iOS 本轮没有 macOS 和 Xcode，未编译，非支付模拟拒绝执行。跨端汇总 `node tools/conformance/run.mjs` 为 FAIL，现有 iOS 报告缺 33 个结果，未将缺失算作实测错误。Oracle 128 项逐字节复现。三端目录规范化后 7 种表单及 201 条预设一致。
>
> 本地文件 SHA-256，Android `f247cd60798ffca0f78ee0809e134c7d2e58792b27a0ffaf6a0f3c31d52096ab`，HarmonyOS `4256260e0cbb03548288eb077b486083d4c012e1f2420b273844d2543ccd2a00`。二进制与本机报告不加入 Git，不变更正式发布。核心 `npm run check` 与 `npm run check:full` 均通过，46 个文件 531 项，循环依赖 0、网络原语 0、生产密钥 0。数据库完整性 6/6，覆盖率复跑 531/531，行覆盖率 92.96%，性能 16/16，依赖门禁通过。

> **2026-12-15 · README 使用指引**　文档低风险变更。[首页](../../README.md) 以一张卡的直扣与钱包扣款为例说明如何手录、反查、模拟注销和验证，补充号码与导入流程。明确 Web 示例、Android 两种调试包与源码的区别。构建 vNext 时需同时传入两个 Gradle 参数，省略时会进入旧界面。未更改应用、规范或发布配置。核对了 30 个仓库内链接、5 张图片、Web 演示与 APK 下载入口，检查了 390 和 1280 像素宽的本地预览。`core/ npm run check` 通过，46 个文件共 531 项测试，密钥扫描发现 0 项。未新增平台验收结论。

> **2026-12-15 · Android 号卡盘点实现**　基于 `origin/main@d17920be`，使用 Kotlin / Compose production vNext。按 [变更风险](../CHANGE_RISK_POLICY.md) 中的仓库与导入流程要求复核，另覆盖提案、关系与隐私边界。遵循 [工程标准](../ENGINEERING_STANDARDS.md)、[完成定义](../DEFINITION_OF_DONE.md)、[开发协议](../AGENT_DEVELOPMENT_PROTOCOL.md) 和 [质量门禁](../quality/QUALITY_GATES_V1.md)。未更改 Schema、协议、指纹、影响规则和关系注册表。
>
> 使用入口见 [号卡盘点契约](../../spec/ui-vnext/CARD_INVENTORY.md)。现在页新增号码与卡片入口、按日期和类型查看维护日程。记一条可按账户或服务批量建立昵称，继续逐条记录关系。详情可双向查已确认的扣款路径，卡片支持换卡、到期、模拟注销及恢复进行中的计划。来源和核对清单不再截断。
>
> 导入只在本次预览内选择已有对象、新建或暂缓。一次选定直接付款或经一个账户，多个钱包需分批核对。同尾不合并，暂缓不消费指纹，重导去重。付款来源与商户协议分别复核。来源按各自的证据计数，展示最大单来源观察数。切换关系端点清除“必需”草稿，遮蔽对象不可盲选。没有后台和新增权限，未使用真实账单。
>
> 首轮高负载时模拟器进程启动超时两次。专用 API 36 模拟器分组重跑，2 项新增交互及 29 项相关回归通过，含此前线上失败的 3 项。新增非账户中转反例首次暴露回环被列为直扣，修正后复测。最终版 Gradle productionDebug 通过（应用 304/304、仓库 16/16、Android 一致性 161/161）。APK v2 签名校验通过，重新安装后重点复跑上述 7 项，全部通过，不重复计数。HarmonyOS 主机 225/225，包括当前 161 项中的 159 项，其余 2 项需要设备。三端汇总仍为 FAIL，iOS 旧报告缺 33 项，不能推断为 33 个已复现的代码错误。下一步需 macOS 重跑、鸿蒙设备验证与真实双 Gate。
>
> 本轮 `core/ npm run check` 首跑 530/531，加密变异矩阵超过 5 秒。结束并发构建与模拟器测试后，原断言、原超时完整重跑 46 文件 531/531，含 invariant、property 和性能检查，格式、lint、类型检查、架构、网络、密钥扫描、静态 UI 均通过。循环依赖 0，生产密钥发现 0。Oracle 128 项逐字节复现。仅本地调试包，包名 `com.pdig.app`，APK SHA-256 为 `ab92a08a49d54a68e000c13fc452163babfb797677337c274c31896eacb936d9`。

> **2026-12-15 · 多号多卡产品评审**　文档低风险变更。本地 `72499a04` 落后 GitHub `d17920be` 96 个提交。对照原生规范和 Android production vNext 源码，优先复核手录与导入的对象归属、支付路径、切换关系后“必需”的确认范围，以及销卡入口。验收用例见 `FUTURE.md` 的“多号码、多银行卡用户的评审用例”。未改业务代码或规范，未运行真实双 Gate。
>
> 本地参照实现最初缺少 esbuild 可执行文件，按锁文件校验并恢复。首次全量运行 530/531 通过，漂移性能用例超过预算且 Vitest 报工作进程通信超时。换用工作区临时目录单跑性能文件 4/4 通过。保留全部断言，使用相同临时目录和单个 Vitest 工作进程复跑 `core/ npm run check` 通过（46 文件、531 测试、循环依赖 0、网络原语 0、密钥发现 0）。远端模拟器结果见 `NATIVE_MIGRATION_STATUS.md`。

> **（最新）模拟器关键子集进入 PR 门禁（2026-12-13 · PR #76）**
> —— 之前 emulator workflow 只在 `push main` 与 dispatch 跑，所以**默认值类改动**（如遮蔽默认开启）
> 在 PR 阶段完全看不见：上一轮就是 CI 全绿、手动 dispatch 才发现 4 个设备用例失败。
> —— 现在加了 `pull_request` 触发（paths: `android/**` 与 workflow 自身），PR 上只跑关键子集：
> `ProductionVNextShellContractTest`（身份/默认值/设置页）+ `WebDavVaultUnavailableTest`，
> 以及 instrumented 侧的 `WebDavRestoreAtomicityTest`（真库 + 原子性）。
> —— 全量仍是 dispatch（`ui_test_classes` / `test_classes` 不变）。

> **（最新）首页「记一条」：记录优先的入口（2026-12-13 · PR #75）**
> —— 记录是这个产品的核心动词（账单只产生提案），但入口原来在「我 → 建立基础设施 → 手工记录」三层之后。
> 现在首页地球下方有一条「记一条」：文案写明「银行卡 / 账户 / 服务；只有名称必填」，点一下直达手工记录
> （默认类型仍是「支付工具」）。
> —— 设备用例 `nowOffersAOneTapRecordEntry`：真壳 390dp → 点入口 → 断言 `screen == MANUAL_ADD`。
> —— 未新增业务能力：只是把已有能力放到首页；对象/关系/依赖的语义与原来完全一致。

> **（最新）支付宝 xlsx 判定与解析（2026-12-13 · PR #74）**
> —— 上一轮我说"支付宝 xlsx 也能走通"是**推断**，没有测试。这轮补成有保证的行为：
> 判定从 UI 挪进 core（`AdapterDetection`），并明确"先判支付宝、再判微信"的顺序。
> —— `AlipayParser` 表头改成**前缀匹配**：真实导出里是「金额（元）」「收/支 」，全等会判成没有表头。
> —— `AlipayXlsxTest` 走完整链路：xlsx → 网格 → CSV → 判定为 alipay → 解析出一条 Observation。
> —— `AdapterDetectionTest` 3 条：支付宝优先于微信、微信仍判微信、OFX/未知文件归类。

> **（最新）微信账单 xlsx 可导入了（2026-12-13 · PR #73）**
> —— 微信官方导出的 xlsx 之前完全进不来：探测把 zip 当文本，直接落到 generic_csv 后解析失败。
> —— 新增 `XlsxReader`：只读 zip 里的 `sharedStrings.xml` + 第一张表，支持共享字符串 / 内联字符串 / 数字，
> 并按列引用（`r="C7"`）还原网格；不引 POI。
> —— 探测阶段先把 xlsx 转成 CSV 文本，再走原有表头识别；`WechatParser` 也会自行处理 zip。
> —— Excel **日期序列号**（时间被存成数字）可识别：只在 20000–60000 区间内转换，否则宁可报错。
> —— 仍未支持：微信 **PDF** 导出（通常带打开密码，需要 PDF 库 + 解密，收益低）。
> —— 测试：`XlsxReaderTest`（共享/内联字符串、列补齐、CSV 引号、非 zip 不误判）+ `WechatXlsxTest`
> （说明行 + 序列号时间 → 一条完整 Observation；坏 zip 必须报错）。

> **（最新）来源类型按"族"比较，不再误判为不一致（2026-12-13 · PR #72）**
> —— 库里 `source_instances.adapter_id` 存的是 `wechat_statement` / `alipay_statement`，
> 解析器返回的是 `wechat` / `alipay`；严格相等比较会把同一种账单判成"类型不一致"，
> 用户看到的是"往微信来源导入微信账单，却要求重新选择来源"。
> —— 新增 `SourceAdapters.family()/sameFamily()`：只用于**比较**，不改库里已存的 id，
> 也不改 fingerprint 的输入（改 id 会改掉已有指纹，需要单独迁移）。
> —— 两处比较点改为按族：UI 预检查与 `SourceRepository` 的提交前 `require`。
> —— 3 条 core 单测：历史 id 与解析器 id 同族 / 不同族仍不同 / 未知 id 归一化但不乱匹配。

> **（最新）支付宝账单可导入了（2026-12-13 · PR #71）**
> —— 之前支付宝 CSV 与微信都含「交易时间 / 收/支」，探测把支付宝也送进微信解析器，列序不同 → 直接失败。
> 现在先认支付宝自己的列（交易对方 / 交易分类）→ `alipay` 适配器。
> —— `AlipayParser` **按表头名定位列**（不硬编码顺序）、跳过前导说明行、UTF-8 失败回退 GBK、
> `不计收支` 记为 neutral 而不是猜成收入/支出。
> —— 3 条 core 单测：按列名解析 / 收入与中性不误判 / 无表头必须报错。
> —— 仍未支持：微信账单的 **xlsx / PDF** 导出（现有 `wechat` 解析器只吃 CSV）。

> **（最新）production 发 vNext + 返回逻辑修正 + 遮蔽默认开启（2026-12-13 · PR #70）**
> —— **两个 APK 不一致的根因**：release 工作流调 `assembleProductionDebug` 时没传
> `-PpdigProductionUiGeneration=vnext -PpdigProductionVNextCutoverApproved=true`，所以
> production 包一直是 legacy 界面，preview 才是 vNext。已把这组参数加进 release 工作流。
> —— **返回逻辑**：地区筛选此前只是一次状态写入，System Back 会直接弹栈离开当前页
> （在「基础设施」点「中国大陆」再返回 → 回到别的页面）。现在 `back()` 把地区筛选当成一层：
> 先退出筛选、留在原页，再按一次才离开。新增 `backLeavesRegionFilterBeforeItLeavesThePage`。
> —— **遮蔽默认开启**：`WorkspacePreferences` / 偏好存储 / `VGlobalUiState` 三处默认 `true`。
> —— 截图证据链改为在启动时用 **debug-only Intent extra** `privacy_mask_off=true` 关闭遮蔽
> （release 构建忽略该 extra）；产品默认仍是隐藏，证据仍能看清真实字段。
> 截图证据链改为在 `unlock()` 之后**显式关掉遮蔽**（`disable_privacy_mask`），并以「已关闭」断言钉住，
> 这样产品默认是隐藏的，而证据仍能看清真实字段。

> **（最新）首页地球 300dp + 文案精简 + 遮蔽补齐（2026-12-12 · PR #68）**
> —— 首页地球 374/382dp → **300dp**（`R17FramelessWorldHero` 与 `CompactWorldHero` 两处）。
> —— Now 三条空态删掉自我解释的半句，只保留「未记录 ≠ 无风险」这一规则。
> —— **修掉一个真缺口**：legacy 卡片详情（`CardDetailScreen` / `R9CardDetail`）把尾号、有效期、年费
> 直接打印，完全无视遮蔽开关。现在统一走 `sensitiveTail / sensitiveExpiry / sensitiveMoney`，
> 并且「未记录」不会被改写成「已遮蔽」（那等于凭空造出"我们知道但不说"的事实）。
> —— **默认开启已回退**：把 `privacyMask` 默认设为 true 会让 production 证据脚本整条链路
> （详情 → 变更中心 → 变更全程）按隐藏后的名称导航失败，逐处修补会把失败一步步往后推。
> 已记为后续工作：默认开启 + 证据脚本改为按 testTag/位置导航，两者必须同一轮完成。
> —— 测试：`SensitiveTextTest`（开关门控 / 遮蔽不泄露原值 / 缺失仍是缺失）；CI 与 phone evidence 全绿。

> **（最新）WebDAV 第 15 步：覆盖云端也先看后果（2026-12-12 · PR #67）**
> —— 对称补齐：点「用本机内容替换云端」不再直接覆盖，先走预览——展示**将被覆盖的云端那份**
> 与本机会写上去的规模对照，再点「确认：用本机覆盖云端」才执行 `push(overwriteRemote = true)`。
> —— 冲突面板因此变简单：两个按钮都只负责"去看一眼"，确认动作都在预览面板里（各自的按钮文案不同）。
> —— 两端预览共用同一次「下载 + 解密 + 读规模」（`loadRemoteSnapshot`），不再各写一遍。
> —— 3 条设备用例（云端侧标注"将被覆盖"、确认一次、取消不覆盖）+ 冲突面板用例按新语义更新。
> 设备实测（run 49008577055）：三个面板类共 9 用例 / 0 失败（覆盖预览 2.773s / 6.599s / 3.487s；
> 冲突面板 1.497s / 2.167s / 1.525s；取回预览 1.996s / 1.401s / 2.036s）。

> **（最新）WebDAV 第 14 步：取回前先看后果（2026-12-12 · PR #66）**
> —— 「以云端为准」原本一键就替换本机库，用户只能凭一句文案决定。现在先走**后果预览**：
> 解密云端那份、只读 `schemaVersion` 与各表行数，展示「云端那份 vs 本机现在」的规模对照，
> 再点「确认：用云端那份替换本机」才真正执行 `pull`。
> —— 预览只给数量，不给任何具体条目；口令错 / 容器非法时**抛错**并说明原因，绝不显示成"云端 0 个对象"。
> —— 冲突面板的第一个按钮改为「先看云端那份，再决定要不要取回」；旧的一键直接替换已移除。
> —— 3 条 JVM 单测（数字来自载荷 / 非法载荷抛错 / 非对象抛错）+ 3 条设备用例（两侧数字不串位、确认一次、取消不确认）。
> 设备实测（run 48995422453）：`WebDavRestorePreviewTest` + `WebDavConflictActionsTest` 共 6 用例 / 0 失败
> （预览三条 16.349s 合计；冲突面板三条：预览步、二次确认、弱校验无入口）。

> **（最新）WebDAV 第 13 步：冲突有出口了（2026-12-12 · PR #65）**
> —— 之前 `ConflictBlocked` 只有一句"没有上传"，用户没有任何下一步。现在给两条明确出口：
> 「以云端为准，取回并覆盖本机」与「用本机内容替换云端」。
> —— 覆盖云端必须**两步确认**，且 `push(overwriteRemote = true)` 仍以刚看到的远端 ETag 做 `If-Match`：
> 期间又被改过会再次失败，而不是无条件覆盖。
> —— **弱校验（`W/`）根本不给替换入口**：不能做强比较就没有安全条件；面板直接说明原因。
> 设备实测（run 48983529980）：`WebDavConflictActionsTest` 4 用例 / 0 失败（3 条新用例 4.421s / 2.461s / 2.559s）。
> 第一次设备运行失败，暴露的是**产品侧**问题：面板把子节点平铺进调用方作用域，离开页面的 Column 就会互相重叠 ——
> 已让面板自带 `Column` 布局，测试随后通过。
> —— 3 条协调器单测（不选不覆盖 / 覆盖仍带 ETag / 弱校验即便要求覆盖也拒绝）+ 3 条设备用例
> （一次点击取回 / 二次确认才替换 / 弱校验无入口）。

> **（最新）WebDAV 第 12 步：点击式「问一次云端」，把记录与现状分开（2026-12-12 · PR #64）**
> —— 补上 `Recorded ≠ current remote state`：新增纯判断 `RemoteStandingRules.describe(state, probe)`，
> 四种结论（不存在 / 与上次推送一致 / 另一版 / 弱校验判断不了）；本机从未推过时单列，不说成"同步失败"。
> —— 界面新增「现在去问一次云端」按钮：**只在点击时**发一次 `HEAD`，结果写"刚刚问过云端：…"；
> 设备实测（run 48966471910）：该 suite 4 用例 / 0 失败（`probingWithoutCredentials…` 4.883s，同批 `WebDavSyncStatusTest` 2.597s / 2.678s、
> `WebDavVaultUnavailableTest` 3.036s）。第一版设备用例先失败两次：一次是断言无诊断信息，一次是**按钮在视口外没滚到就点**——
> 加 `performScrollTo()` 后通过（测试的错，不是产品的错）。
> 没有凭据时直接说"先保存凭据"，不出现任何"云端此刻"的结论（因为那时确实没探测过）。
> —— 探测失败文案明确「这不代表云端没有内容」，不把网络错误说成远端为空。
> —— 5 条 core 单测（`RemoteStandingRulesTest`）+ 5 条文案单测（`WebDavStandingTextTest`）+ 1 条设备用例
> （`WebDavProbeButtonTest`，无凭据点击 → 说清原因且不编造结论）。

> **（最新）WebDAV 第 11 步：把 §6 的状态真正存全、并如实显示（2026-12-12 · PR #62）**
> —— 发现存储只写了 §6 的一部分：`lastDownload` 只有时间（没有 etag/bytes/摘要），`endpointHost` / `collection`
> 完全没存。`recordDownload` 原来只收 `(digest, at)`，信息在到达存储前就丢了。
> —— `SyncStateStore.recordDownload` 改为收完整的 `LastDownloadRecord`；协调器从 `DownloadedCiphertext` 填全四项。
> —— 存储补齐 §6 全部字段，新增 `snapshot()`；界面新增「同步状态（本机记录）」：端点 host·collection、上次推送/取回
> 的时间 · 字节 · 密文摘要前缀、已知良好代数。
> —— 两条边界文案：没有记录时写「这台设备还没有与云端交换过内容」；有记录时写「这是本机记录，不代表云端现在
> 就是你上次推的那份」——`Recorded ≠ current remote state`。
> —— `WebDavSyncStatusTest`（instrumented，真 SharedPreferences + 真界面）覆盖"有记录"与"无记录"两种呈现；
> emulator 实测该 suite 3 用例 / 0 失败（`recordedUploadIsShownAsAFact` 7.566s、`noHistorySaysSoInsteadOfImplyingSuccess` 3.866s、
> `vaultUnavailableDisablesSyncAndSaysSo` 5.597s）。

> **（最新）WebDAV 第 10 步：金库不可用时的失败注入（2026-12-12 · PR #61）**
> —— `WebDavSyncContent` 原来在 `remember { AppContainer.get(context) }` 里直接取容器：密钥条目失效 / 库损坏 /
> 迁移失败会**在组合期抛异常**，整页崩掉。锁定时这页不可达，所以真实会命中的失败是"解锁后仍然读不出库"。
> —— 容器改为可注入的 `VaultContainerSource`，默认实现 `runCatching` 退化为 `null`；`null` 时页面写清"金库当前不可用"
> 与可能原因，并**禁用推送 / 取回**（凭据保存仍可用，那是独立的事）。
> —— 设备侧 `WebDavVaultUnavailableTest` 注入 `{ null }`，断言提示存在 + 两个按钮 `assertIsNotEnabled`；
> emulator 实测 19 用例 / 0 失败，该用例 7.002s。

> **（最新）WebDAV 第 9 步：把入口接进 vNext 壳（2026-12-12 · PR #59）**
> —— 发现：这一页此前只挂在 legacy `NavHost`（`Route.WEBDAV_SYNC`）。vNext 壳把
> `VScreen.SETTINGS` 换成了自己的设置页，于是功能、凭据、契约测试全在，**用户根本点不到**。
> —— 新增 `VScreen.WEBDAV_SYNC`（`VSection.SETTINGS`）+ 壳路由 + 设置页入口卡片；
> `WebDavSyncScreen` 拆成 `WebDavSyncContent(onBack)`，legacy 与壳共用同一份 UI，不复制第二套。
> —— 安全窗口策略把它列为**需要 FLAG_SECURE**（端点、用户名、应用专用密码都在这块屏上）；
> 顶部徽标改说「自备端点 · 只在你点击时上传」，不再冒充「已确认数据」。
> —— 契约 §11 增补「UI 入口」条款：只挂在旧路由上的实现不算交付。
> —— 新增 `VNextWebDavEntryTest`（3 条 JVM 断言：分区 / 导航选中 / 安全窗口）。
> —— **设备侧证据**：`ProductionVNextShellContractTest#settingsEntryOpensTheSelfHostedWebDavScreen`（真壳 390dp → 设置 →
> 点入口卡 → 断言 `webdav_sync_screen` 渲染）在 emulator 上通过：18 用例 / 0 失败，该用例 11.063s。

> **（最新）WebDAV 第 8 步：真实服务器差异 + 失败注入 + 日志门禁（2026-12-12 · PR #57）**
> —— **弱 ETag**（`W/` 前缀）不再进入 `If-Match`：契约 §7.1 增补第 5/6 条，决策层新增
> `ConflictReason.REMOTE_ETAG_NOT_STRONG`，2 个新单测覆盖"有/无本地记录"两种情形。
> —— **HEAD 不返回 ETag** 的实现：端到端新增用例，断言只能失败（412）且云端内容不变，绝不退化成覆盖。
> —— **恢复原子性**：新增设备侧 `WebDavRestoreAtomicityTest`（真加密 SQLite + 临时库）：先导出，
> 再用非法容器触发失败，然后断言库仍可导出且内容与失败前逐字节相同；已加入 emulator E2E 默认类清单。
> 第一次上模拟器就失败（`no such table: meta`）：裸驱动必须先 `migrate(...)` 才有 schema，已修正。
> 第二次仍失败 —— 这次是**断言写错**：容器每次导出都带随机 nonce / salt，拿容器字节比相等与内容无关；
> 改为比较解出的明文载荷。顺带修了模拟器的 XML 汇总脚本（文件名含空格被 IFS 拆开，grep 一直找不到文件）。
> —— **日志门禁**：`tools/quality/check-sync-logging.mjs` 扫 5 个同步源文件，禁止 `android.util.Log` /
> `println` / `System.out|err` / `printStackTrace`，接入 CI canonical job（`2b. SYNC LOGGING GATE`）。
> 本地实测输出 `SYNC_LOGGING_GATE=PASS (5 files, 0 logging calls)`。
> —— 仍未验证：真实第三方网盘（坚果云 / Nextcloud）互通，以及 iOS / Harmony 的对应实现。

> **（最新）WebDAV 第 7 步：真 TLS 端到端测试（2026-12-12 · PR #56）**
> —— 新增 `MockWebDavServer`（OkHttp `MockWebServer`，**仅测试依赖**）：实现契约允许的 HEAD / PUT / GET，
> 支持 `If-None-Match` / `If-Match`、外部改写模拟与请求计数。证书在**运行时生成**（`HeldCertificate`，
> SAN=IP:127.0.0.1），私钥只在内存，仓库不存任何密钥材料。（先把 `com.sun.net.httpserver` 试了一遍，
> 它被 Android 单测的 `android.jar` 屏蔽，编译不过，因此改用 MockWebServer。）
> —— `JdkHttpTransport` 增加 `sslSocketFactory` 注入参数，**默认 null**：生产路径仍走平台默认证书链，
> 不提供任何"忽略证书错误"的开关，注入仅用于测试信任自签证书。
> —— `WebDavEndToEndTest` 5 个用例，全部走真 HTTPS + 真 HTTP：字节逐字节相同、第二次走 `If-Match` 覆盖、
> 外部改动后**不再发 PUT** 且云端内容不被改、旧远端副本被拒绝恢复、新设备首次恢复。
> —— 仍未验证：真网盘（第三方服务端）互通；iOS / Harmony 无对应实现。

> **（最新）WebDAV 第 6 步：接上 vault + 设置入口 + 设备侧 Keystore 测试（2026-12-12 · PR #55）**
> —— `WebDavSyncStateStore`（SharedPreferences）：只存 ETag / 密文摘要 / 字节数 / 时间 / `lastKnownGood`（保留 5 代），
> **不存口令、不存明文**。
> —— `WebDavSyncFactory`：把 `AppContainer.exportBackup / restoreBackup` 接成 exporter / restorer，编排层无需知道 vault 细节。
> —— 设置页新增「我的 WebDAV」→ 新屏 `WebDavSyncScreen`：端点 / 云端文件名 / 用户名 / 应用密码 / `.depmap` 口令，
> 四个动作（保存凭据 / 推送 / 取回 / 确认恢复旧备份）；**冲突时只提示，不提供"合并"**。
> —— 设备侧新增 `WebDavCredentialStoreTest`（3 个用例：Keystore 往返、clear 清空、明文不落偏好），
> 并已加入 `android-emulator-e2e.yml` 的默认类清单 —— 这样它是真在模拟器上跑的，而不是只存在于源码里。
> —— **仍未验证**：屏幕本身没有 Compose UI 测试（只保证编译）；真网盘端到端要人工或 mock server 的 instrumented 测试。

> **（最新）WebDAV 第 5 步：编排层 + 凭据加密（2026-12-12 · PR #54）**
> —— `WebDavSyncCoordinator`（不含 Android API）：`push` = 导出密文 → 探测 → 决策 → 上传 → 记录 ETag/摘要；
> `pull` = 取回 → 决策 → 恢复 → 记录。冲突与疑似回滚都在**调用上传/恢复之前**被挡住。
> —— 9 个契约测试（假 transport + 假 vault）：冲突零上传、回滚默认拒绝且**不碰数据库**、接受回滚才恢复、
> 云端就是自己那份时提示"无新内容"（可显式 force）、新设备首次恢复、恢复失败不得记为已同步。
> —— `PasswordEnvelope`（纯 JVM，AES-256-GCM + 随机 IV）：4 个测试覆盖往返、IV 不重复、换密钥失败、篡改拒绝。
> —— `WebDavCredentialStore`（Android）：端点/文件名/用户名进 SharedPreferences，**口令用 Keystore 密钥封装后才落盘**；
> Keystore 密钥显式 `setRandomizedEncryptionRequired(false)` 以配合自带 IV（原因写在注释里）。**未做设备验证**。
> —— 仍然没做：Compose 界面 —— UI 只能靠模拟器/真机验收，不交"能编译就算完成"的界面。

> **（最新）WebDAV 第 4 步：传输层 + 契约验收测试（2026-12-10 · PR #53）**
> —— `android/app` 新增 `com.pdig.app.data.WebDavBackupClient`（平台层 Adapter）：`HEAD` 探测、按决策 `PUT`、
> `GET` 取回并算密文摘要；没有后台任务、没有重试队列、没有遥测，**只有被调用时那一次请求**。
> —— 传输可注入（`WebDavTransport`），生产实现用 JDK `HttpURLConnection`（**不引入 OkHttp 等框架**）。
> 端点强制 HTTPS（`WebDavEndpoint` 与 transport 双重校验），凭据只以 `Basic` 头出现，不进异常消息与 `toString`。
> —— 契约 §14 前置项验收（10 个 JUnit4 用例，全部离线）：上传字节与导出密文逐字节相同、`If-None-Match: *` / `If-Match` 各自正确、
> **冲突决策下零请求**、`412` 映射为明确失败、`HEAD` 解析 ETag/Last-Modified/Length、404 → 空探测、
> `GET` 摘要正确、`http://` 端点被拒、`Basic` 头正确、失败信息不含用户名/口令。
> —— **未做**：凭据的密钥库读写、设置页 UI、把上传/恢复接到真实 vault（下一步）；§14 的后三项（恢复原子性、
> 回滚默认拒绝的端到端、日志扫描）要等接上 vault 后才能验。

> **（最新）WebDAV 第 3 步：决策逻辑 + 契约测试（2026-12-10 · PR #52）**
> —— 落在 `android/core`（纯 Kotlin JVM 模块，禁 Compose/Context/SQLite/Keystore），
> 新增 `com.pdig.core.sync.WebDavSyncDecisions`：**只做判断，不做网络与 IO**。
> —— 上传侧覆盖契约 §7.1：空云端 → `Create`；云端有对象但本机无记录 → `Conflict(REMOTE_EXISTS_WITHOUT_LOCAL_RECORD)`；
> ETag 一致 → `Overwrite(If-Match)`；ETag 不一致 → `Conflict(ETAG_MISMATCH)`；空白 ETag 按不存在处理。
> —— 恢复侧覆盖契约 §7.3：等于上次上传 → `SameAsLastUpload`；命中 `lastKnownGood` → `Allow(KNOWN_GOOD)`；
> 没见过的旧摘要 → `RollbackSuspect`（默认拒绝，需人确认）；没见过但更新的摘要 → `Allow(NEWER_UNKNOWN)`；
> 云端没给 `Last-Modified` → `Allow(UNKNOWN_TIMESTAMP)`，**如实标注来源未知，不假装可信**。
> —— 13 个 JUnit5 用例，全部纯函数（无网络、无文件系统）；三端可按同一组分支实现，不必各自发挥。
> —— 未做：HTTP 客户端、UI、三端 adapter 接线（下一步）。

> **（最新）WebDAV 第二步：取消 `vaultId`，改为"对象名由用户配置"（2026-12-10 · PR #51）**
> —— 原计划第 1 步是「`vaultId` 进 Schema」。动手前核实现状：`spec/schema/` 同时存在 **v3 与 v4** 两份
> （v4 还挂着 `tools/validate-identity-anchor-profile-contract.mjs`，CI 在跑），且 `.depmap` 导出会
> **携带全部 meta 行** —— 加字段会改 payload 形状并牵动 golden 向量。**收益不成比例，放弃。**
> —— 改为：对象名**由用户配置**（默认 `pdig.depmap`）；两台设备靠"同一个名字"互相发现，不依赖库内身份。
> 代价如实写入契约：两个不同 vault 指向同一 collection 同名时会触发「潜在冲突」并要求人确认，不会静默合并/覆盖。
> —— 契约 `spec/sync/webdav-v1.md` §3 重写、§6 本地状态去掉 `vaultId`；ADR §3 增补被否决方案（含证据）、
> §8 问题 1 标为**已决**。
> —— 因此**本轮没有 Schema 变更**，也没有 `fixtures/` 与 `conformance/expected/` 变化；三端实现从「纯决策逻辑」直接开始。

> **（最新）决策 C：WebDAV 备份同步（先契约，不写实现）（2026-12-10 · PR #50）**
> —— 产品负责人选择「正式支持 WebDAV」。按 spec-first 执行：本轮只落**决策 + 契约**，不写实现代码。
> —— 新增 `docs/ADR_WEBDAV_SYNC.md`：范围（只搬运 `.depmap` 密文、只由用户触发、只去用户填的端点）、
> 被否决备选（WebView 内嵌网盘、后台自动同步、我方托管）、8 条不可让步护栏、与现有安全模型的关系
> （云端解不开内容，但能看到密文大小/时间/IP）、落地顺序（Android → iOS/Harmony → Web 可选）。
> —— 新增 `spec/sync/webdav-v1.md`（`WEBDAV_SYNC_V1`）：对象命名 `pdig-<vaultId>.depmap`、仅 HTTPS + Basic、
> 方法白名单（HEAD/GET/PUT/MKCOL/显式 DELETE）、ETag 冲突二选一、`lastKnownGood` 回滚检测、
> 恢复的原子顺序与错误分级、失败不动本地、日志禁令、`core/` 保持零网络、与手工导入的等价性验收线。
> —— 治理文件同步收窄：`AGENTS.md` §16 的 `NO CLOUD SYNC` 由绝对改为**默认**并写入 6 条硬约束；
> §22 从禁止清单移除「WebDAV / cloud sync」，改为禁止「云端聚合 / 多端并发合并 / 后台自动同步 / 我方托管服务」。
> —— `README` 隐私章节、`docs/ops/FUTURE.md`、`spec/README.md` 目录表同步。
> —— **未做**：任何 HTTP 客户端、任何 UI、任何 Schema 变更（`vaultId` 落库属 Schema 变更，ADR §8 已列为未决问题）。

> **（最新）根目录瘦身：26 份文档按主题进 `docs/`（2026-12-10 · PR #49）**
> —— 根目录从 32 份 md 降到 **6 份**：`README.md`、`AGENTS.md`、`CONTRIBUTING.md`、`SECURITY.md`、
> 以及 `LEGACY_REFERENCE_MANIFEST.md` / `LEGACY_BEHAVIOR_CORRECTIONS.md`。
> —— 迁入 `docs/design/`（CANONICAL_DESIGN、DESIGN、PRODUCT、PRODUCT_ERROR_CATALOG）、
> `docs/goals/`（GOAL_* ×2、NATIVE_MIGRATION_STATUS、NATIVE_PARITY_MATRIX）、
> `docs/status/`（WORK_STATUS、BLOCKERS）、`docs/quality/`（QUALITY_GATES_V1）、
> `docs/platform/`（Android 6 份）、`docs/legal/`（LICENSE_DECISION、THIRD_PARTY_NOTICES、隐私 2 份）、
> `docs/ops/`（FUTURE、DECISION_LOG、GIT_OPS、WEB_ARCHITECTURE、SOURCE_ADAPTER_CONTRACT）。
> —— **为什么 LEGACY 两份留在根目录**：`fixtures/` 里 131 个 JSON 用 `LEGACY_REFERENCE_MANIFEST.md`
> 作为来源标注、3 个用 `LEGACY_BEHAVIOR_CORRECTIONS.md`；改文件名等于改 fixtures 字节，
> 必须连同 conformance expected 一起重生成 —— 不值得为一个路径做这件事。
> —— 引用同步：71 个文件里的路径已改写（含 `core/src/**`、`platforms/**`、`tools/**` 的注释与
> `tools/runtime/extract-parity.mjs` 的真实路径常量）；README 索引改指新路径；
> 顺手修掉 3 处指向已不存在 `STORE_EXTERNAL_BLOCKERS.md` 的死引用（改指 `docs/status/BLOCKERS.md`）。
> —— 新增 `AGENTS.md` §26.1 目录约定：根目录不是分类树，新文档先归主题。
> —— 验证：全仓 md 相对链接扫描仅剩 1 处历史遗留（`third_party/argon2/README.md` → `argon2-specs.pdf`，
> 与本次改动无关）；`prettier --check` 文档门禁全绿。

> **（最新）License 定为 MIT + 稳定直链 + README 配图（2026-12-09 · PR #47）**
> —— License：新增 MIT `LICENSE`；`docs/legal/LICENSE_DECISION.md` 从 TBD 改为 **DECIDED — MIT**（保留"为什么曾经 TBD"的
> 历史，并写明 MIT 无明示专利条款这一取舍）；`core/`、`web/` 的 `package.json` 加 `"license": "MIT"`；
> README 许可段改为指向 `LICENSE`。
> —— 下载：release 除带 sha 的文件名外，额外上传固定名 `PDIG-Android-Production-debug.apk`，
> 于是 `releases/latest/download/<固定名>` 成为不随 tag 变化的直链。GitHub 的 Release 必须绑 tag（版本锚点），
> 这是平台模型；README 里把这一点和直链的关系写清楚了。
> —— README 配图：4 张本地 demo 截图（1240×820，`?demo=1`，JPEG ≈100KB）+ 1 张手写 SVG 数据流图
> （机器侧 / 人的闸门 / 现实侧，含"完成 ≠ 已验证"）。截图明示是示例数据。
> —— 验证：SVG 可被 XML 解析；README 22 个相对链接全部存在；`prettier --check` 文档门禁全绿；
> release workflow YAML 解析通过且步骤表未变。

> **（最新）README 重写 + 最后一个沉睡工作流（2026-12-09 · PR #46）**
> —— README 从"目录说明"改成"读完就知道这是什么、怎么装、能干什么、现在到什么程度"：一句话定位 + 两条边界、
> 五步真实链路（导入 → 提案 → 确认 → 变更计划 → 验证）、四条不变量、可执行命令（web / android / conformance）、
> **照 CI 写的平台状态矩阵**、仓库结构表、强制变更顺序、隐私条款、文档地图。
> —— 状态矩阵口径按实际证据写：Android / iOS 有 CI 构建与测试（含模拟器像素与 XCUITest）但**无真机验收**；
> HarmonyOS 的 CI 只做静态校验（无 SDK），**未构建、未运行**；Web 有 vitest + Playwright（chromium）；
> `core/` 是 LEGACY oracle。没有任何一端 `STORE_RELEASE`。
> —— 同批修掉最后一处"沉睡工作流"：`web-vnext.yml` 的 push 触发写着 `feat/web-vnext`（该分支不存在），
> 意味着 **main 上 web 门禁从未因 push 运行过** → 改为 `main` + 与 PR 相同的 paths。
> —— 验证：README 内相对链接逐个核过都存在；`prettier --check` 全绿；workflow YAML 解析通过，
> diff 只动 `on.push`（原 `pull_request` 分支未变）。

> **（最新）文档准入第二批：根目录再删 5 份（2026-12-09 · PR #45）**
> —— 上一轮标为"未决"的四份 + `CROSS_PLATFORM_CONFORMANCE_MATRIX.md`，按同一判据全部删除：
> Conformance 矩阵 → `conformance/reports/`（CI 生成）+ `docs/goals/NATIVE_PARITY_MATRIX.md`；Android 视觉契约 →
> `spec/ui-vnext/` + `docs/DESIGN_SYSTEM.md` + `docs/uiux/PDIG_UIUX_DIRECTION_FREEZE.md`；
> 外部 blocker 登记表 → `docs/status/BLOCKERS.md`；跨端翻译合同 → `spec/ui-vnext/` 与三端实现；
> 中文母版 v2.0-R1（2192 行）→ `docs/design/CANONICAL_DESIGN.md` + `spec/` + `docs/goals/GOAL_PDIG_NATIVE_MIGRATION.md`。
> —— **保留** `docs/platform/ANDROID_NATIVE_CORE_FREEZE.md`：`harmony/` 的 `Entities.ets` / `Relations.ets` 与
> `tools/codegen/generate.mjs` 直接引用它作为生成代码依据，删除会让生成器失去出处。
> —— 引用同步（语义改写，不是机械替换）：`CONTRIBUTING` / `GOAL_PDIG_NATIVE_MIGRATION` / `NATIVE_MIGRATION_STATUS` /
> `docs/CONFORMANCE` / `docs/NATIVE_MIGRATION` 指向 `conformance/reports/`；`NATIVE_MIGRATION_STATUS` 的
> 外部 blocker 指向 `docs/status/BLOCKERS.md`；`docs/status/BLOCKERS.md` 里的翻译合同指向 `spec/ui-vnext/`；`WORK_STATUS` 的历史条目加"已移除"标注。
> —— 结果：根目录 md **37 → 32**，`docs/` **123 → 71**（含新增的 `docs/HISTORY.md` 索引）。

> **（最新）文档准入：清掉 56 份历史产物，并把它变成规则（2026-12-09 · PR #44）**
> —— 触发：产品负责人指出"很多三个月前的文档根本不该在 GitHub 上"。复查成立 —— 160 份 md 里绝大多数是
> 某一轮的报告 / 审计 / 交接 / 分支合并记录，内容随轮次过期，却被新读者当成现状。
> —— 判据不再用"有没有人引用"，而是"三个月后还是行动依据吗"：轮次报告、审计快照、构建日志、交接文档、
> 证据清单、验收矩阵、分支合并记录一律不入库；只留治理规则、产品语义、当前目标/状态/阻塞、仍在生效的契约与运行手册。
> —— 删除 56 份（-4200 行左右）：`docs/` 下 53 份历史文档（RC 各 PHASE 审计、三端构建报告、版本/测试矩阵、
> UIUX 轮次报告、`docs/user/*`、`docs/web-vnext/*` 全部），外加 `docs/uiux/gallery/index.html`
> （引用早已删除的 `artifacts/runtime-evidence/…`，整页断图）与两份 web-vnext JSON 清单。
> —— **不机械替换**：27 处"保留文档 → 已删文档"的引用逐处改写成语义正确的指向（例如性能基线 →
> `core/tests/perf/performance-smoke.test.ts`、权限 → `AndroidManifest.xml`、fail-closed → `docs/HISTORY.md`），
> 不写"基线固化于 HISTORY.md"这种假指针。
> —— 保留 7 份被代码/CI/spec 直接引用的"旧"文档（`PERMISSION_AUDIT`、`FAIL_CLOSED_AUDIT`、`LOGGING_AUDIT`、
> `FLAKY_TEST_REPORT`、`MUTATION_TEST_REPORT`、`PERFORMANCE_SMOKE`、`EVIDENCE_CAPABILITY_MATRIX`、
> `IOS_RELEASE_HANDOFF`），删除会把 `core/` 注释与 `ci.yml` 变成死链。
> —— 新增治理规则 `AGENTS.md` §26「文档准入」；新增 `docs/HISTORY.md` 作为已移除文档的索引 + 取回命令
> （`git log --diff-filter=D` / `git show <commit>:<path>`）；README 文档段落同步。
> —— 验证：`prettier --check "../*.md" "../docs/**/*.md" "../store/**/*.md"` 全绿；`git grep` 复查无残留
> 死引用（仅 WORK_STATUS 历史条目保留"（已移除，见 docs/HISTORY.md）"标注）；目录 `docs/web-vnext`、
> `docs/uiux/gallery`、`docs/user`、`docs/runtime` 已空。

> **（最新）根文档审计：删 8 份已失效文档 + 修复 README 安装指引（2026-12-09 · PR #43）**
> —— 方法：根目录 45 个 `.md` 逐个统计"被多少其它文件引用"（`git grep`）并读内容。**引用数不是唯一依据**，
> `CONTRIBUTING.md` 零引用仍保留（GitHub 惯例），`LEGACY_REFERENCE_MANIFEST.md` 138 处引用当然保留。
> —— 删除 8 份（-2110 行，均可从 git 历史取回）：`QUALITY_GATES.md`（自述被 V1 取代）、
> `TAG_REWRITE_MAP.md`（被 `docs/TAG_REWRITE_MAP_2026-12-06.md` 取代，且它映射的 ref 之后又被重写两次）、
> `SCHEMA_V2_MIGRATION_SPEC.md`（零引用，内容被 `docs/SCHEMA_V2.md` + `docs/MIGRATION_V1_V2.md` 覆盖）、
> `NEXT_BACKLOG.md`（被 `docs/ops/FUTURE.md` 取代）、`MVP_ACCEPTANCE.md`（MVP01 期清单，零引用）、
> `CODEBASE_ARCHITECTURE_MAP.md`（09-23 快照，缺 `ios/` `harmony/` `web/`，引用已删除的 `GLOBAL_ARCHITECTURE_AUDIT.md`）、
> `个人数字依赖图_完整设计母版_v0.4_截至2026-09-06.md`（与 `docs/design/CANONICAL_DESIGN.md` 只差 89 增 / 21 删）、
> `个人数字基础设施图谱_母版差异说明_v2.0-R1_to_v2.1-R1_2026-09-22.md`（对应的 v2.1-R1 母版在仓库里不存在）。
> —— 引用同步：`feature_request.yml`、`docs/SCENARIO_CATALOG_FUTURE.md` 改指 `docs/ops/FUTURE.md`；
> `docs/quality/QUALITY_GATES_V1.md` 与 `docs/TAG_REWRITE_MAP_2026-12-06.md` 的措辞改为指向 git 历史。
> —— 假陈述修正：`docs/design/CANONICAL_DESIGN.md` 头部仍写"应用层改为 uni-app x Vapor + UTS"作为工程路线，
> 与 AGENTS §24.5（三端原生冻结）冲突 → 加注说明技术栈部分被 §24.5 覆盖、最高真相源是 `spec/`；
> 产品 / Schema / Impact / 安全语义**一字未改**。
> —— README：安装表原先只列 preview APK，读者找不到真实产品面 → 现在两个 APK 都列、写清哪个会写入自己的数据、
> 加线上 Web 地址（`https://huangdi97.github.io/PDIG-DepMap/` 实测 HTTP 200）、文档索引补原生迁移两份。
> —— 验证：PR #43 九项检查全绿；`prettier --check "../*.md" "../docs/**/*.md"` 全绿（与 core 的
> `format:docs:check` 同款）；删除后无脚本/CI 枚举根文档清单。
> —— 当时标为"未决"的四份，已在随后一轮按同一判据删除（见本文件顶部条目）：`个人数字基础设施图谱_…_v2.0-R1_…`（2192 行，
> 与 `CANONICAL_DESIGN` 零共享标题、覆盖更全，但无人引用且不在必读清单，构成第二个"真相源"）、
> `ANDROID_VISUAL_CONTRACT.md`（引用已删除的 `artifacts/runtime-evidence/…`）、
> `NATIVE_EXTERNAL_BLOCKERS.md`（与 `docs/status/BLOCKERS.md` 重复）、`PLATFORM_TRANSLATION_CONTRACT.md`。

> **（最新）CI 真相修复：重新点亮四个指向已删分支的工作流（2026-12-09 · PR #41 已合并 `main` = `e782044a`）**
> —— 发现：`phone-pixels` / `tablet-pixels` / `production-rehearsal` / `postfreeze-production-evidence`
> 四个工作流的 `push.branches` 仍写 `feat/android-ui-vnext-translation`。该分支并入 main 后被删除，
> 因此它们**从那时起在 push 上永不触发**，只有手动 dispatch 才会跑 —— 过去那些"证据"能出现，靠的是人工 dispatch。
> —— 同轮修掉的假 provenance：`android-ui-vnext-preview.yml` 生成的 `BUILD_PROVENANCE.json` 里
> `"branch"` 是写死的已删分支名（假事实），且清单只描述 preview，不描述同在 release 里的 production APK。
> —— 改法：四个工作流 `push.branches` → `main`（`workflow_dispatch` 保留，postfreeze 的 `pull_request: main` 不动）；
> `branch` 改用 `$GITHUB_REF_NAME`；新增 `productionApk` 块（applicationId / launcherActivity / buildVariant /
> apkFile / apkBytes / sha256）。
> —— 证据：PR #41 九项检查全绿；合并后 main `e782044a` 上四个工作流**首次因 push 真正运行并 success**
> （run `48286177483` / `48286177551` / `48286177548` / `48286177684`），CI `48286177581` success，
> APK 发布 `48286177533` success，iOS `48286177464` success，iOS Runtime Visual `48286177438` success。
> 新 release `android-ui-vnext-preview-e782044` 的 `BUILD_PROVENANCE.json` 实测 `branch=main`、
> `productionApk.sha256=b6b1b508…`。
> —— 顺带记录一次**未复现的 flake**：main `03144321` 的 iOS Runtime Visual（run `48257861346`）在 **iPad 腿**
> 挂在 `testVNextGlobalPrivacyMasksCardAndNumberSurfaces`，而改动只是文档；重跑被并发组取消，
> 于是在 `e782044a` 上重跑，同一用例通过。结论记为 iPad 腿 flake，**不当产品缺陷**，也**不据此修改断言**。

> **（最新）ANDROID 安装路径：Releases 同时发布 production debug APK（2026-12-09 · PR #37 已合并 `main` = `a7a31e4b`）**
> —— 起因：此前 Releases 只有一个 APK，且是 preview flavor（`com.pdig.app.preview.p<sha>`，纯合成数据），
> 其「建立基础设施」路由到参考屏 `R23ImportReferenceScreen`，所以现象是"Android 上导入不可用"。
> 真实导入链路本来就在 production flavor 里：`ProductionVNextImport` / `ProductionImportWorkflowScreen` /
> `AppContainer.parseFile|previewImport|commitImport` / `PendingReviewScreen`，只是没有任何安装路径能到达它。
> —— `.github/workflows/android-ui-vnext-preview.yml` 现在同时打包并发布两个 APK：
> `PDIG-Android-vNext-Production-Debug-<sha>.apk`（`com.pdig.app`，**真实产品面**：本地 SQLCipher vault、
> 真实导入 → 提案 → 确认、真实变更计划与验证）与 `PDIG-Android-vNext-Preview-<sha>.apk`
> （唯一 preview 包名，合成数据，视觉/触感评审）。两者 applicationId 不同，可并存安装。
> —— 新增 release blocker 断言 `PRODUCTION_APK_IDENTITY=PASS`：production APK 必须是
> `package: name='com.pdig.app'` + `launchable-activity: name='com.pdig.app.MainActivity'`；
> preview 既有断言（唯一包名 / `PreviewLauncherActivity` / legacy `MainActivity` 不得逃逸）保持不变。
> —— `BUILD_PROVENANCE.txt` 与 release notes 的 `branch` 字段不再写已删除的 `feat/android-ui-vnext-translation`，
> 改用 `$GITHUB_REF_NAME`；release notes 改为"两个 APK，按你要做什么选"，并写明只有 production 会写入你自己的数据。
> —— 证据（以 CI 为准）：PR #37 的 9 项检查全绿（CI run `48225193999`、iOS run `48225193985`、
> `phone-production-evidence` run `48225193948` 四个 job 全 pass，13–17 分钟）；合并后 main push 触发
> run `48227702367` **success**，release `android-ui-vnext-preview-a7a31e4` 资产含两个 APK
> （preview 45,323,013 B；production 45,289,753 B）+ `SHA256SUMS.txt`（两条哈希，production 为
> `ce1d7104…`）+ badging/provenance；同一时间 main 上 iOS run `48227702039` success。
> —— 后续（PR #39，merge `45096274`）：旧文案里"整包叫 Preview"的说法一并纠正 —— workflow `name` 改为
> `Android UI vNext APK (production + preview)`，`RELEASE_NOTES.md` 标题改为「PDIG Android · 双包发布」，
> `gh release create --title` 不再写 Preview；tag 名保留 `android-ui-vnext-preview-<sha>` 以免旧链接失效。
> 已存在的 release `android-ui-vnext-preview-a7a31e4` 的标题/正文也同步纠正（**资产未动**，哈希不变）。
> 新 release `android-ui-vnext-preview-4509627`（run `48249498482` success）已核验：标题为双包、两个 APK
> （preview 45,323,017 B / production 45,289,753 B）、`SHA256SUMS.txt` 两条（production 为 `6329a930…`）、
> 日志打印 `PREVIEW_APK_LAUNCHER_IDENTITY=PASS` 与 `PRODUCTION_APK_IDENTITY=PASS`。
> —— **未声明**：`ANDROID_DEVICE_VERIFIED`（无真机，仅 CI + badging 断言）、`STORE_RELEASE`
> （两个包都是 debug 签名；生产 keystore 与商店上架仍是外部 gate）。
> **（最新）WEB vNEXT 收口（2026-12-06 · PR #10 + PR #11 均已合并 `main`）**
> —— PR #10 已合并进 `main`（merge commit `0ffd7c1c`，tree 与已验证 head `c4f7c0c3` **完全一致**），
> `publish-web` 在同一 SHA 重新发布 gh-pages。
> —— PR #11 已合并进 `main`（merge commit **`96b8152b`**，tree 与已验证 head `fe343b30` **完全一致**）；
> `publish-web` run `47595052533` 在 `96b8152b` **success**，main 上的 `CI` run 亦 success。
> —— 合并前修掉两个真实阻塞：`docs/web-vnext/NEXT_SESSION_PROMPT.md`（已移除，见 `docs/HISTORY.md`）让 core docs prettier gate 变红；
> `website/app/BUILD_SHA256SUMS.txt` + `sw-manifest.json` 在 `8c790269` 被删除（会让 publish 的
> `sha256sum -c` 失败，且离线 SW 永不激活 —— 本地 chromium E2E-15 就是因此失败）。
> —— 分支审计：29 个远端分支逐一 `rev-list --left-right --count` 实测，除本分支外全部为
> 「已并入」或「已被后续取代」，无一需要合并；`gh-pages` 按约定永不合并。详见
> `docs/web-vnext/BRANCH_MERGE_LOG.md`（已移除，见 `docs/HISTORY.md`）。
> —— PR #11（后续分支工作）逐项收口 web backlog ①–⑤：`?region=` 深链 + 地区抽屉 / privacy 收口 /
> 四屏重构（Records·Import·Search·Me）/ 维护编辑器 + occurrence 投影 + PresentationProfile 持久化 /
> 无障碍与逐状态视觉证据 + CI 矩阵。
> —— 本地证据：`web: npm run check` PASS；chromium 全量 e2e PASS（数字见 PR #11 CI）；
> `artifacts/web-states/local/` 11 张状态截图 + `MANIFEST.json`（**仅本机证据，不是 CI 像素基线**）。
> —— 明确未声明：`IOS_BUILD` / `*_RUNTIME` / `HUMAN_VISUAL_ACCEPTED`（无 macOS、无真机、无人工验收）。
> —— 2026-12-06 仓库瘦身（第二次）：agent 会话提示、轮次报告、运行时截图快照、评审页与下载冒烟证据
> 已从工作树移除（`docs/ui-vnext/**`、`artifacts/runtime-evidence/**`、`website/human-review/**`、
> `website/ios-review/**`、`docs/release-evidence/**`）。本文档中出现这些路径的句子属于历史记录，
> 指向 git 历史而不是当前工作树；当前可信来源是 CI run 与本文档的结论。
> —— 同轮第三批：根目录 158 个轮次报告/审计（`ANDROID_*`、`HARMONY_*`、`*_FINAL_REPORT.md`、
> `*_AUDIT.md`、`PHASE_*`、`*_MATRIX.md` 等）也已移除，根目录只保留 40 个长期真相/契约文档；
> 这些路径出现在旧文中时同样指 git 历史。
> —— 同一轮的**历史瘦身**（不可逆，已执行）：`git filter-repo` 从全部历史删除上述路径，main
> `42b30c64` → `3d1cc0d4`、gh-pages `56696a19` → `f0f05813`，两分支 tree 逐字节不变；197 个 tag 全部
> 重写（tagger/message 不变），对照表见 `docs/TAG_REWRITE_MAP_2026-12-06.md`。镜像 pack 578.98 MiB → 60.98 MiB。

> **（最新）WEB 视觉方向变更：按 Android R17 浅色设计重做，并移除 GPU 地球（2026-12-06 · 分支 `feat/web-r17-light-ui`）**
> —— 产品负责人明确：web 参照实现要长得像真机 R17，且**不要 GPU/WebGL 地球、不要 3D 渲染、
> 不要"加载/不支持"状态文案**。
> — 已删除 `web/src/earth/{earth-renderer.ts,globe-math.ts,EarthView.tsx}`（WebGL2 球体、投影数学、
> canvas 组件），改用 `WorldHero.tsx`：**预渲染球体图**（`web/scripts/render-globe.py` 逐行移植 Android
> `R15GpuEarth.kt` 着色器：天空渐变 + 双层大气光晕 + 固定太阳 + 海洋掩膜/镜面高光 + 云 + 夜灯 +
> 菲涅尔边缘 + gamma，相机 `focusCamera(16°,107°)`）+ 缩放/复位 + 地区胶囊（背面地区不画）
> （胶囊只来自已确认 `RegionFact`，数量 = 该地区已确认对象数）。
> — `tokens.css` 改为 Android R9 浅色调色板（Ink #112646 / Muted #617896 / Blue #176EF2 /
> Line #CFE1F8 / Mist #EAF4FF / Ice #F5FAFF + Amber/Green/Purple），变量名不变；
> `spec/ui-vnext/DESIGN_TOKENS.json` 仍描述旧的 dark reference，**本轮未改 spec**。
> — Now 页按 R17 顺序重排（问候/地区副标题/4 张统计卡/事实计数/关键基础设施/需要处理/正在变化/下一步）；
> 统计卡数字全部来自 Core `byKind`，无新分类。
> — 顶栏改为 R17 形态（40px 蓝块 `P`、`PDIG`、`本机预览 · demo|local vault`、搜索、我），
> 删除桌面 rail，底部五项导航；锁定入口移到「我」，解锁后落点由 `/` 变为 `/me`。
> — e2e 同步改断言（非删测试）：canvas 计数必须为 0、旧状态文案计数为 0、贴图必须 2:1 且真的加载、
> 胶囊数 = 地区列表行数、`data-zoom` 1→1.2→1、胶囊→抽屉等价、无 infinite 动画。
> — 诚实缺口：手机端英雄区 169px（等距圆柱不裁切）；demo 无派生发现故需要处理为空态；
> `web/` 无 eslint 依赖，`npm run lint` 在本仓库**本来就跑不了**（未在本次修）。

> **（最新）ANDROID TABLET FONT-1.5 已在 CI 闭环（2026-11-12 · 分支 `fix/tablet-capture-swipe` · HEAD `84c6211c`）**
> —— 因果更正：`PostFreezeEvidenceSeedTest.seedPhoneMakeBeforeBreakJourney` 建计划时**已经**认领 must-change
> （诊断行 `SEEDED_PLAN_ACTIONS=…rpn-change-1:change:done=false:claims=<account>|authentication/<service>|recovery`，
> `SEEDED_PLAN_MUST_CHANGE=[<service>|authentication, <account>|recovery]`）。因此 `readiness=blocked` 是
> 「认领动作尚未完成」的正常态，**不是「未认领」**；11-10 记的「seed 不认领 must-change → 计划阻断 → App 不渲染 CTA」不成立。
> 为防回归，该 seed 现在断言「每条 must-change 都必须被某个 CHANGE 步骤显式声明」，并打印 readiness / mustChangeKeys / 每个动作的 claims。
> —— 第 12 张真正的卡点：`ensure_framed` 用写死的中心带 `420..2050` 判"已取景"，在 2560x1600/320 上会把贴在内容容器底沿、
> 只剩 3px 的「查看变更中心 →」判成已取景，其上方卡片正文随即被无障碍裁剪，`production-*-detail-change-boundary` 断言假红。
> 已改为 `content_window()` 取屏上 `scrollable=true` 最大节点的真实上下沿，目标必须整体落在内容窗口内（24px 边距）才算取景。
> —— AVD 身份核实：`pdig_tablet_api36.ini` 的 `path.rel` 指向 `avd\pdig_api36.avd`，即"平板 AVD"只是同一台设备配置的别名；
> tablet / phone 在本机只差 `wm size` + `wm density` 覆盖（`pdig_tablet_api36` 单独启动会以
> "Running multiple emulators with the same AVD" 失败，与其并行更不可能）。因此 tablet 证据的口径就是"同设备 + 覆盖几何"。
> —— 本地 HEAD 实跑（JDK21；tablet = `wm size 2560x1600` / `density 320`；phone = 物理 1080x2400 / 420；
> **每个 job 都先 `pm clear` 再重新 seed**，`fontScaleSource = device`）：
> `prod-journey` **tablet font-1.5 = PASS ×3（各 19/19 张，exit 0，`assertionsMissing = 0`）**、
> **tablet font-1.0 = PASS（19/19 张）**、**phone font-1.0 = PASS（19/19 张）**；
> 五个 job 同一安装 APK sha256 `1a49c16f…`（构建产物 = 设备包，`sha256sum` 已比对）；其中 t15 第 3 轮在整包重装后重跑。
> —— **CI 口径本地复跑（`tablet-font15`，2026-11-12）**：按 `.github/workflows/android-ui-vnext-postfreeze-production-evidence.yml`
> 的两把 key 做 `:app:clean` 构建（BuildConfig 实测 `PRODUCTION_UI_GENERATION="vnext"` /
> `PRODUCTION_VNEXT_CUTOVER_APPROVED=true`，APK sha256 `c2a91fee…`），并以 **`PDIG_PRODUCTION_DEFAULT=true`（无 extra 的默认路由）**
> 跑完 `prod-journey`（`tablet-font15`，19 张）+ 第二个 seed `seedStalePhoneChange` 后的 `prod-stale`
> （`tablet-font15-stale-reanalysis`，3 张）。随后用 CI 脚本内自带的同一个校验器（`ci_postfreeze_production_evidence.sh`
> 的 python heredoc，`safe_bottom` 取 `scrollable=true` 容器真实底部）本地复核：
> `POSTFREEZE_EVIDENCE_MANIFEST=PASS entries=22`、`POSTFREEZE_LAYOUT_BOUNDS=PASS`，
> `sourceHead`/`apkSha256`/`fontScale(=1.5)`/`humanReview=NOT_RUN` 全部一致。
> 注意口径差别：上面那五个 job 用的是 legacy 默认构建 + `--ez vnext_production true` 的演练入口，
> 只证明同一套 VNext 界面；**cutover 默认路由**的闭环证据是这一组（两把 key + 无 extra）。
> —— **CI 实跑（workflow_dispatch，同一 commit `84c6211c` 连跑两次）**：
> run `43156203647` 与 run `43158389698` 均为 **4/4 job success**（phone / phone-font15 / tablet / tablet-font15）；
> 两次 `tablet-font15` 都打印 `measured_font_scale=1.5`、两个 seed `OK (1 test)`、
> `POSTFREEZE_EVIDENCE_MANIFEST=PASS entries=22`、`POSTFREEZE_LAYOUT_BOUNDS=PASS`
> （APK 分别 `5b99073f…` / `232988cc…`，各自与当轮构建产物一致）。
> 对照基线：run `42818507855` = 仅 tablet-font15 失败；run `42970170715` = 仅 phone-font15 失败（交替 flaky）。
> 因此 issue #9 要求的"同一 commit 连跑两次全绿"已满足，`tablet-font15` 不再是 NOT_RUN。
> —— Gate 更新（owner 2026-11-12 批准）：**`ANDROID_REFERENCE_FREEZE = PASS`**，范围 = Production post-freeze
> evidence 面（每腿 22 条）；issue #9 关闭。**不**包含 `HUMAN_VISUAL_ACCEPTANCE`（仍 `NOT_RUN`，只能由 owner 判定）、
> `PIXEL_REFERENCE_LIMITATION`（仓库参考图仍 ≈320×213）、`PRODUCTION_CUTOVER`（取证用的两把 key 构建
> 不等于批准 cutover 上线，仍 HOLD）、`STORE_RELEASE = NOT_READY`。
> —— **并入 main（2026-11-12）**：`fix/tablet-capture-swipe` 已 merge 进 main（merge commit `3c60fc6c`；唯一冲突
> `docs/status/WORK_STATUS.md` 的 2026-10-30 Web 段已按 main 的 11-10 重跑口径解决并留注），随后 `c07e5a85`（文档 prettier 门修复）、
> `33a53359`（证据语义子集入库）。合并后 main 的验证：
> CI（push `33a53359`）**4/4 success**（Android core JVM+conformance / Android app JVM tests + assembleDebug / Canonical / Harmony static）；
> web-vnext（`c07e5a85`）**success**（Web source gates / Core·Canonical / Playwright chromium·firefox·webkit / 视觉矩阵）；
> Post-Freeze Evidence（`3c60fc6c`）**4/4 success**，语义子集 `artifacts/runtime-evidence/2026-11-12-android-postfreeze-3c60fc6c/`
> （88 XML + 4 MANIFEST + seed 日志，无 PNG/APK）；本地 `cd core && npm run check` = EXIT 0。
> iOS：runner 谜团解开 —— "`configuration 'macos-14-arm64-us-default' is not supported`" 的真实原因是
> **该镜像 2026-11-02 已退役**（`macos-13` 2025-12-04 退役），**不是 arm64 不可用**。一次性探针
> （分支 `probe/runner-labels`，run `43342828034`，分支已删）实测：`macos-14` = cancelled，
> `macos-15`(arm64, Xcode 16.4, metal 工具链在位) / `macos-26` / `macos-15-intel` 均 success，
> arm64 单台模拟器启动 83s。据此两条 iOS workflow 改为 `runs-on: macos-15`。arm64 上的结果：
> **① `IOS_CONFORMANCE = PASS`（161/161）**；**② `IOS_RENDER = PASS`** —— macOS SwiftUI 真实渲染
> 60 张（30 屏×light/dark）已入库 `artifacts/runtime-evidence/ios-n4-20261113015244/`，
> `iOS` run `43347855211` 全步骤 success（Intel VM 上的 Metal SIGABRT 已消失）；**③ `IOS_XCUITEST`** 经 5 轮定位后
> **8 例：最初 passed 2 / failed 6 → 最终 `result=Passed passed=8 failed=0`**（run `43572807640`，
> 整条 job `completed/success`；摘要见小 artifact `ios-xcuitest-summary`）。四个根因都由 CI 的 AX 树/摘要证实：
> ① `app.launch()` 偶发 `Failed to get background assertion ... Timed out` → 前台等待 + 重试一次；
> ② iOS 26 的 `TabView` **不把 `.tabItem` 的 identifier 暴露到 tab bar 按钮** → 一级导航 identifier 优先、
> 按可见文案回退（reference 与 production pilot 共 14 处调用点）；
> ③ 页面因 `app.scrollViews.firstMatch.isHittable == false` 从未滚动 → 改为窗口 80%→35% 坐标拖拽
> （`tapWhenReady` 与 production-change 的局部 `reveal()` 都改）；
> ④ **产品侧**：变更行容器挂了 `change.action.<id>`，穿透覆盖了按钮自己的
> `change.complete.<id>` / `change.verify.<id>` → 去掉容器 id，CTA 恢复契约 id（`ProductionVNextPilotView`）。
> 结果：**`IOS_XCUITEST = PASS`**，两次独立整条 success：run `43572807640`、`43606405863`
> （后者仍是 `result=Passed passed=8 failed=0`，iPad 腿连同 N4 审计一起 success）。
> 期间出现过一次 flake（run `43601199495`：`元素存在但不可点击: pdig.nav.infrastructure`），
> 属动画/滚动收尾期 `isHittable` 短暂为 false；`tapWhenReady` 改为先轮询可点击（5s）→ 有限滚动 →
> 最后按元素中心坐标点击兜底，**没有放宽任何断言**（是否真的点到，仍由各用例屏幕断言判定）。
> 模拟器运行期证据已可取出：workflow 新增 `Export XCUITest screenshot attachments` 步骤，
> 用 `xcresulttool export attachments` 导出 **35 帧 × 2 腿**，落到独立小 artifact
> `ios-xcuitest-screenshots`，不再被 100MB+ 的 xcresult 锁住。
> 验收材料：只读证据页 `website/ios-review/`（60 张 macOS 渲染 + 70 帧模拟器运行期，页面副本
> 按 660px 缩放、原图留在 artifact），已随 `publish-web` 发到 gh-pages `/ios-review/`；
> `IOS_HUMAN_VISUAL_ACCEPTANCE = NOT_RUN`、`IOS_DEVICE_RUNTIME = NOT_RUN`（模拟器 ≠ 真机）。
> 三端证据能力盘点（T0 源码 → T7 商店，逐格写「现在有什么证据 / 升一格缺什么 / 是不是代码能解」）：
> `docs/EVIDENCE_CAPABILITY_MATRIX.md`。同时更正了 `ci.yml` 里已过时的 `IOS_CI = NOT_ESTABLISHED`。
>
> **ANDROID EMULATOR E2E 进 CI（2026-11-14）**：新增 `.github/workflows/android-emulator-e2e.yml`，
> `ubuntu-latest` + `/dev/kvm` + x86_64 API 34 镜像，**两个 job，整条 run success**（`43813068619`）：
> ① 非 UI 18 类 = **62 tests / 0 failures**（`43679686872`）；② UI 契约 10 类 = **17 tests / 0 failures**
> （`PhoneChangeLayout` · `ContinuityFindingsR27` ×3 · `EstablishImportR23` ×2 ·
> `ManualRelationshipR25` ×2 · `ManualEstablishR24` ×2 · `HumanReviewR22` ×3 ·
> `PhoneNumbersListVisibility` · `PhoneStudioLayout`（1 例）· `PhoneCardsLayout` · `StudioThumbnailDistinct`）。
> 修掉的三类测试侧问题（都没降级断言）：① `onNodeWithText` 的唯一性假设 →
> `onAllNodesWithText(...).onFirst()`；② `assertIsDisplayed` 依赖窗口高度 → 对**内容节点**先
> `performScrollTo()` 再断言 displayed（踩坑：`pdig.r25.manual-relationship` /
> `pdig.r23.import-reference` 本身就是滚动容器，对容器 scrollTo 会报
> `Semantic Node has no parent layout with a Scroll SemanticsAction`）；③ 两条断言写的是源码里
> 已不存在的文案/元素（R25 旧句已改成实际渲染的「unknown 表示尚未确认它是不是必须路径…」；
> `pdig.r10.top.back` 只在 preview flavor 渲染）。
> 因此 `ANDROID_EMULATOR_E2E` 记**子集 PASS（49/52 类，198 例）**，全量仍 `NOT_RUN`。
> **一条被推翻的结论**：`PhoneStudioLayout#compactCardDetail` 曾记为「产品缺陷」（`pdig.card.detail.change-art`
> 量出 0.0×0.0dp）。logcat 完整树（run `44023339937`）证明它真实存在且正确：
> `Node #148 (l=762,t=3927,r=1041,b=4053)px, Actions=[OnClick]` → 279×126px @2.625 = **106.3×48.0dp**；
> 只是位于视口下方，而 `boundsInRoot` 会把越界节点裁剪成 0×0。加 `performScrollTo()` 后通过
> （run `44027630529`，该用例已进 main 门禁，UI 契约 31 类 / **136 例**）。
> 剩余 3 项隔离（均为 GLES 门槛）：`AndroidGlobeGestureContractTest` + `AndroidGlobeEvidenceContractTest`（都需 GLES 的
> `pdig.globe.canvas`，软渲染下不存在）、`NumberDetailVerticalFlowContractTest`（`修改名称 →` 已不存在 +
> gap 量到 869dp 属 bounds 坐标失真）、`NumberDetailLayoutProbe`（测量探针，需设备矩阵单跑）。
> macos-15 路线已实测排除：`HVF error: HV_UNSUPPORTED`（托管 macOS runner 无嵌套虚拟化）→
> `Timeout waiting for emulator to boot`，不要再挪回去。
>
> **（最新）ANDROID POST-FREEZE CLOSURE（2026-10-21）**
> —— Local Agent 已从 exact source `a3049c64…`（本机原 `5668c3f9` 落后 401，fast-forward 同步）完成本轮收口：
> Change Kernel 三条约序不变量补齐可执行证明（prerequisite / verify-after-done / terminal plan frozen）、
> Change Workbench 增加唯一「下一步」主 CTA 且 AFTER 明确写「未发生」；Production 全链路 exact-HEAD runtime 取证 31 张
> （lock → Now → Infrastructure → 账户/邮箱/服务身份 → Change CURRENT/TRANSITION/AFTER → MBB blocked/eligible/retired →
> Records → stale→reanalyzed → privacy on/off → tablet expanded/medium），每张绑定 sourceHead + 安装 APK sha256 + UIAutomator 断言。
> JVM/Conformance 全绿：core 108 / repos 13 / app 240 / app 240，Android conformance 161/161 PASS；production rehearsal PASS；
> Production 契约 24/24 PASS。仍未关闭：§27 phone-preview 目录已用官方 harness 重跑并采纳 21 张
> （`phone-preview/`，preview 包 `com.pdig.app.preview.pcd355b5`），余 7 张 phone-change 状态序列记 `NOT_RUN`
> （其等价状态在 Production 面已取证，未用异源截图顶替）；
> tablet 自适应契约已修根因（AVD 遗留 font_scale=1.5 + 两条 compact 契约缺窗口前提）并转绿（15 run / 0 failed / 2 skipped）；
> 证据已扩到 **51 张真实捕获 / 28 NOT_RUN / 120 文件入册**，手机与平板全部改读设备真实字号
> （1.0 / 1.3 / 1.5，`fontScaleSource = device`），并补手机横向 + 三档字号 + 平板 font-1.5 大字号组；
> 参考图像素级对比受 `PIXEL_REFERENCE_LIMITATION` 限制。
> 当前唯一正确 Gate：`VISUAL_CANDIDATE = READY_FOR_HUMAN`、`HUMAN_VISUAL_ACCEPTANCE = NOT_RUN`、
> `PREVIOUS_FREEZE = historical approved candidate`、`CURRENT_POST_FREEZE_CANDIDATE = awaiting human confirmation`、`STORE_RELEASE = NOT_READY`。
> 详见 `docs/ui-vnext/ANDROID_POST_FREEZE_CLOSURE_2026-10-21.md`、`docs/ui-vnext/ANDROID_POST_FREEZE_VISUAL_MATRIX_2026-10-21.md`、
> `artifacts/runtime-evidence/2026-10-21-android-postfreeze-closure/`。
>
> **（最新）ANDROID UI vNext · Round 5 Human Pixel Acceptance（2026-10-07）**
> —— Local Agent 已从 exact source `0b305e48...` 完成 Round5：Phone 24 + Tablet 24 + Empty 10、
> Globe TEXTURE_READY、真实 Region/Search/Studio 路径、PresentationProfile / workspace restart persistence、
> APK built==installed provenance、accessibility、Desktop Freeze Guard；evidence commit = `2d4045c2...`。
> ChatGPT 已通过 6+6 个分片 contact sheets + empty sheet 实际审完全部 58 张 runtime pixels：Phone 24、
> Tablet 24、Empty 10 均无剩余 P0/P1 视觉/产品/自适应问题，`ANDROID_VISUAL_REFERENCE = ACCEPTED`。
> Round5 唯一 FAIL 是旧 `TabletAdaptiveContractTest` 把正式 `NumberSummaryStrip` 误计为 hero→services
> dead space（212dp）；真实像素并无空白，且 `NumberDetailVerticalFlowContractTest` 已在双设备通过。
> ChatGPT 已直接纠正该 stale contract 为 Hero→Summary→Services 两段 <=32dp；production pixels 未改。
> 因此当前 `ANDROID_REFERENCE_FREEZE = HOLD` 仅等待一次 targeted exact-head TabletAdaptive 重跑；
> 若通过即可 Freeze PASS，无需重抓 58 张像素。iOS/Harmony 继续 HOLD 到 Android Reference Freeze。
>
> **（最新）ANDROID UI vNext · Human Pixel Review Round 2 + Source Remediation（2026-10-06）**
> —— ChatGPT 已直接打开并逐屏审阅 exact-source `b659ae4...` 的 Phone 24 + Tablet 24 runtime PNG，
> 没有接受 Agent 的 READY/PASS 标签作为视觉结论。该 pack **不允许 Freeze**：Global Globe 仍出现
> loading/fallback 深色球；Phone Region Detail 与 Search Query 截图状态错误；Phone Change Current
> 被截成迁移中；Tablet Numbers/Number Detail 与 Change Current/Transition 存在 byte-identical
> 证据，Number Studio 也未真正进入 Studio；10 个空态未产出。完整审图记录：
> `docs/ui-vnext/android/ANDROID_LIGHT_REFERENCE_HUMAN_PIXEL_REVIEW_ROUND2_2026-10-06.md`。
>
> ChatGPT 随后已直接在 GitHub 完成 source remediation：Globe HIGH 纹理预算 768→512、首帧
> TEXTURE_READY 前禁止 idle-yaw cancellation storm、官方 screenshot gate 30s bounded wait；
> Now/Overview Globe overlay 与 metrics 恢复 light-first 可读层级；Expanded Cards 改为真正
> gallery/list + persistent asset inspector；修复 Compose assertion API 漂移、Number Detail
> Hero→Summary→Services 契约、density-correct accessibility target 测量，并纠正 selected reference
> SHA provenance。**当前最后 pixel-changing Android production checkpoint =
> `0dd0cee29d3b9410f211942283d96f893149dc39`.**
>
> 当前唯一正确 Gate：`ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、
> `ANDROID_SOURCE_REMEDIATION_AFTER_PIXEL_REVIEW = COMPLETE`、
> `ANDROID_RUNTIME_EVIDENCE_FOR_CURRENT_HEAD = REQUIRED`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
> `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> Local Agent 下一轮只允许 pull exact remote HEAD → build/test → official Phone/Tablet 24 + 10 empty
> states → interaction/probe/manifests/logs/evidence；不得修改 production UI 或自行作视觉结论。
>
> **（最新）ANDROID UI vNext · Focused Phone Light Reference Closure（2026-10-05）**
> —— Human-selected 亮色参考图已作为 Android Visual Direction Reference 入仓，ChatGPT 继续直接在
> `feat/android-ui-vnext-translation` 完成 Phone 信息架构与视觉密度收口。Android production-UI
> checkpoint = `a03bc11c8bac601f95bf2e070c5f666e2b22d271`；其后为结构契约测试与文档同步。
>
> 本轮 source 变化：Now 保留大 Globe 世界观入口；Phone Infrastructure 改为 8 类管理 Hub +
> 小型地区 Globe + Region/Attention 上下文，不再成为第二个 Now；Phone 子页不再常驻 8 项
> Infrastructure 横向 strip；只有 Now 顶栏显示 PDIG 品牌，其余 Phone 页面使用上下文标题并移除
> 重复正文标题；Cards/Numbers filter、Change projection、Studio controls 保留 48dp hit target
> 但视觉 pill 收紧；Medium 保持 rail + single-pane，Expanded 保留 rail + content sibling nav。
> 对应 `AndroidLightVisualSourceContractTest` / `AndroidAdaptiveShellContractTest` 已增加防回退契约。
>
> Product truth 未动：Primary IA、Infrastructure 8 类、PresentationProfile != PersonalReality !=
> Canonical、Unknown != safe、Change After = Plan Projection、Desktop Dark Reference Freeze 均保持。
>
> 当前唯一正确 Gate：`ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、
> `ANDROID_LIGHT_VISUAL_TRANSLATION_SOURCE = COMPLETE`、
> `ANDROID_RUNTIME_EVIDENCE_FOR_CURRENT_HEAD = REQUIRED`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
> `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> 旧 `4e43511...` runtime screenshots 继续仅作历史证据；Local Agent 下一轮只允许 exact-HEAD
> build/test/API36 Phone+Tablet/runtime screenshot/evidence，不得 redesign。
>
> **（最新）ANDROID UI vNext · Selected Light Reference Source Closure（2026-10-05）**
> —— Human-selected 亮色 Android 参考图已正式入仓：
> `spec/ui-vnext/references/android/PDIG_ANDROID_LIGHT_VISUAL_REFERENCE_2026-10-05.jpg` +
> 同名 visual contract。ChatGPT 直接在 GitHub 完成第二轮 light-reference source craft：
> Now/Overview、Cards/Detail/Studio、Numbers/Detail/Studio、Change Phone、Records、Search、
> Personalization、Data Sources、secondary infrastructure 与 shell/navigation 统一到 light-first
> tonal hierarchy；新增 Records task summary、Data Sources fact-boundary hero、Personalization
> preview-first surface、Card/Number detail identity summary，并扩展
> `AndroidLightVisualSourceContractTest` 防止回退。最新 Android production-UI checkpoint =
> `94b9445a73c40c11e592ed9fa08d2c55646c3880`；其后仅文档同步。
>
> 当前状态：`ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、
> `ANDROID_LIGHT_VISUAL_TRANSLATION_SOURCE = COMPLETE`、
> `ANDROID_RUNTIME_EVIDENCE_FOR_CURRENT_HEAD = REQUIRED`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
> `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> 旧 `4e43511...` runtime screenshots 继续仅作历史证据；下一步只能由本地执行 Agent 对 exact
> current remote HEAD 做 build/test/API36 Phone+Tablet/runtime screenshot/evidence，不得 redesign。
>
> **（最新）ANDROID UI vNext · Light Visual Reference Source Closure（2026-10-05）**
> —— Human 已选定亮色 Android 参考图并入仓：
> `spec/ui-vnext/references/android/PDIG_ANDROID_LIGHT_VISUAL_REFERENCE_2026-10-05.jpg`。
> ChatGPT 已直接在 `feat/android-ui-vnext-translation` 完成对应 source translation：
> light-first Material shell、Globe-led Now、Cards 资产化列表 + 卡种/地区浏览、Numbers
> communication-identity 缩略面 + wide NumberFace inspector、Phone Change continuity scene、
> Preview-led Studio、Secondary Infrastructure summary hierarchy、compact PDIG brand top bar、
> quieter wide primary rail，以及对应防回退 contracts。Canonical / PersonalReality /
> PresentationProfile 边界、Desktop Dark Freeze、Change After = Plan Projection 均未改变。
>
> **当前 production-UI checkpoint = `feb110663f19fcca74c0ddc7e3e619fc501474e6`.**
> 由于 production UI 已继续修改，所有来自 `4e43511...` 的 2026-10-04 Phone/Tablet runtime
> screenshots 仅为历史证据。当前状态：
> `ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、
> `ANDROID_LIGHT_VISUAL_TRANSLATION_SOURCE = COMPLETE`、
> `ANDROID_RUNTIME_EVIDENCE_FOR_CURRENT_HEAD = REQUIRED`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
> `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> Local Agent 下一轮仅允许 exact-HEAD build/test/AVD/runtime/evidence，不得自行 redesign。
>
> **（最新）ANDROID UI vNext · Human Pixel Review + Adaptive Craft Closure（2026-10-05）**
> —— ChatGPT 已直接审阅 2026-10-04 committed Phone 24 + Tablet runtime pixels，并核对 source /
> manifests / contracts；未机械接受 Agent PASS。该证据包 source = `4e43511...`，Human Review
> 后 Android presentation source 已继续前进。最新 production-UI checkpoint =
> `77c7b3692c9b3327331f52af522a2bc65ecf165e`：Region Detail Back 层级、Wide Overview 高度、
> Change Phone truth copy、Globe TEXTURE_READY evidence、compact Studio density 已收口；进一步把
> Tablet NavigationRail 恢复为四个 product-level destinations，8 个 Infrastructure categories
> 移至 content-level sibling navigation；Phone top chrome 降噪；Phone Studio 主题改为横向 visual
> gallery；新增 Tablet/Phone adaptive craft contracts。Domain/Canonical/PersonalReality/.depmap
> 与 Desktop Freeze 均未改。
>
> **旧 2026-10-04 runtime pack 现在仅为历史证据。** 当前唯一正确 UI gate：
> `ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、
> `ANDROID_RUNTIME_EVIDENCE_FOR_CURRENT_HEAD = REQUIRED`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
> `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> 本地 Agent 只允许 pull exact HEAD → build/test → API36 Phone/Tablet → interaction/screenshots/
> evidence；不得自行 redesign。
>
> **（最新）ANDROID UI vNext · Source-Complete Runtime Validation（2026-10-04）**
> —— 本地执行/验证 Agent 在 `feat/android-ui-vnext-translation` @ `4e43511` 完成 source-complete
> 运行时验证与证据收口（BUILD/RUN/TEST/CAPTURE/EVIDENCE ONLY，未设计/未改 UI）。结果：Android
> build PASS（APK SHA `76df2dda…`）；core `npm run check` 全绿（487 tests / cycles=0 / network /
> secrets）；Desktop Freeze Guard 12/12 PASS；Android JVM unit 98/98 PASS；真实 API36 Phone(main)
>
> - Tablet(pdig_tablet_api36) runtime：24 屏 ×2 + 10 空态 + Number Detail dp probe + 15 项交互
>   契约 + PresentationProfile/workspace 磁盘持久化（force-stop 后 XML 仍在）全 PASS；搜索/地区/
>   System Back/Change 三态/Globe TEXTURE_READY/Records/长尾基础设施/个性化/数据源全部验证。
>   **已知待收口**：2 条既有 `VNextAccessibilityEvidenceTest` 期望串与新 consumer copy 漂移
>   （phone+tablet 均 FAIL，无障碍能力未丢失）；`UiScreenshotEvidenceTest` phone 侧为 pre-existing
>   test-bed 约束（tablet 2/2 PASS）。证据：
>   `artifacts/runtime-evidence/2026-10-04-android-ui-vnext-source-complete-validation/` +
>   `ANDROID_UI_VNEXT_SOURCE_COMPLETE_RUNTIME_VALIDATION_REPORT.md`。状态：
>   `ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、`ANDROID_UI_VNEXT_RUNTIME_VALIDATION = BLOCKED`
>   （2 条 a11y 契约漂移待 ChatGPT 收口）、`ANDROID_RUNTIME_EVIDENCE = READY`、
>   `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、`ANDROID_REFERENCE_FREEZE = HOLD`、
>   `IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
>
> **（最新）ANDROID UI vNext · Source Design Completion（2026-10-04）**
> —— ChatGPT 直接在 `feat/android-ui-vnext-translation` 完成 Android UI source-design 收口：
> 一级/二级 IA、Now/Globe、Cards/Detail/Studio、Numbers/Detail/Studio、Accounts/Emails/Devices/
> Services/Weaknesses、Change Phone 三投影、Records timeline、Search/Command、Settings/Personalization、
> Data Sources、Region context 全部具备正式 consumer UI；PresentationProfile 与 workspace preferences
> 已接入本地表现层持久化，Grid/Detail/Studio 共用保存后的表现状态，仍与 PersonalReality/Canonical
> 严格隔离；内部 review/engineering 文案、假跳转与地区裸码已清理；大 UI 文件按职责拆分，Globe
> 冻结 renderer 不改视觉算法。**重要：此前 2026-10-03 runtime evidence 现为历史证据，不能证明
> 2026-10-04 新 source HEAD 的视觉通过。** 当前状态：
> `ANDROID_UI_VNEXT_SOURCE_DESIGN = COMPLETE`、
> `ANDROID_UI_VNEXT_RUNTIME_VALIDATION = REQUIRED`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、
> `ANDROID_REFERENCE_FREEZE = HOLD`、iOS/Harmony 继续 HOLD。
> 详见 `docs/ui-vnext/android/ANDROID_UI_VNEXT_DESIGN_COMPLETION.md`。

# WORK_STATUS.md

> **（当前）Web VNext Product Candidate，2026-10-30** —— 产品面切换为 **Web-first**：`web/` 是源码真源，`website/app/` 是构建产物；Android / iOS / HarmonyOS 保持既有 baseline，本轮未推进。
>
> - 分支 `feat/web-vnext`（PR #2）已于 2026-11-04 **合并进 main**，merge commit `28e8fb0f`；未 force-push。
> - Shared Truth（如实）：`fixtures/`、`conformance/`、canonical `spec/`（非 ui-vnext）与该分支 **0 差异**；`spec/ui-vnext/` 63 篇 + 4 个 contract 校验器已并入 main；**UI 代码（android/ ios/ harmony/）仍只在分支上**，且该分支缺 main 的两处 Core 修复（`authenticates`/`controls`、`plans.updateActions` 持久化）。
> - 修掉 3 个真实 Core 缺陷：`Relation` 缺 `authenticates`/`controls`；`replace_phone_number` 动作未持久化；三处与 v4 语义不一致的测试断言。
> - 门禁（本地实跑）：codegen PASS；conformance PASS（128）；`cd core && npm run check` PASS（492 tests / 0 circular / 0 network / 0 secrets）；web typecheck PASS；web unit 20/20；`build:web` 9 files/1847 KiB；Chromium 功能 E2E 16/16；布局审计 6/6；视觉矩阵 2/2（21 shots）；boundary PASS；remote-assets PASS。
> - 浏览器矩阵（本地实跑）：Chromium 29/29；Firefox 29/29；WebKit 27/29（离线两例为浏览器边界，标 UNSUPPORTED）——三浏览器于 2026-11-10 全量重跑；同日 tsc / boundary / remote-assets / unit 20 亦全绿。`check:web-generated`、`check-boundary`、`check-remote-assets` 均 PASS。
> - 合并冲突处置（2026-11-12，并入 `fix/tablet-capture-swipe`）：本段保留 main 的 2026-11-10 三浏览器重跑口径；分支侧同一段是更早的 Web 快照（Chromium 28/28、conformance 161），已被 main 取代，故不保留。
> - **NOT_RUN（不得写成 PASS）**：视觉回归基线（需 Ubuntu CI）、人眼视觉验收、WeChat 账单适配器的浏览器 E2E、ESLint（未采用）。
> - CI（exact HEAD `41a1f306`）：web-vnext 六 job + `ci.yml` 五 job 全 PASS；main `b7367f9d` 的 CI / iOS / iOS Runtime Visual / Publish Web 全 PASS；main `702e51e7` 并入 `spec/ui-vnext` + 校验器（4 个校验器本地实跑 PASS）。
> - **部署（2026-11-04）**：GitHub Pages 发布源是 `gh-pages` 分支（非 main/website）；已发布 `gh-pages` `b389245c`：`/app` = main `28e8fb0f` 的 `website/app` 构建产物，根 `index.html` 指向 `./app/`，并加 `.nojekyll`。
> - 线上地址 `https://haoleilab.com/PDIG-DepMap/app/`（`https://huangdi97.github.io/PDIG-DepMap/app/` 同源可达）；线上冒烟：建库 → 建对象 → reload → 解锁 → 数据留存 → 对象详情 **全 PASS，0 console/page error**。Pages `https_enforced=false`（需人工在 Settings → Pages 开启）。
> - `spec/ui-vnext/`（63 篇 UI 契约）与 4 个 contract 校验器已并入 main（`702e51e7`）：`validate-identity-anchor-profile-contract` / `validate-maintenance-profile-contract` / `validate-region-fact-contract` / `validate-canonical-v4-expansion-plan` 本地实跑全部 PASS。
> - 分支同步：已把 main 合并进 `feat/android-ui-vnext-translation`（**用 merge 而非 rebase**，分支领先 2077 提交），产出 PR #3（`merge/main-into-android`，`f40a0828`）。合并中保留了 main 的两处 Core 修复（`authenticates`/`controls`、`plans.updateActions` 持久化）。
> - **当前产品范围（2026-11-04 确认）：Android + Web**。iOS / HarmonyOS 的 UI vNext 维持 `HOLD`，不作为当前迭代任务；Core/Canonical 三端共享真值照常维持。
> - **PR #3 阻塞（真实缺陷，非本轮引入）**：`ios-runtime-visual.yml` 的 `PDIGAppUITests.testProductionVNextChangeAuthorityUnlocksOnlyAfterPrerequisite()` 失败；证据：该用例在合并前的 `a53bc633` / `a412fd9c` / `2a07c4e4`（2026-10-29）三次运行中同样失败。PR #3 其余 13 个 check 全 PASS。**在修好该 iOS UI 用例前不合并 PR #3**，否则会把红灯带入 main。诊断与完成定义见 issue #4（https://github.com/huangdi97/PDIG-DepMap/issues/4）。
> - 工程门禁（2026-11-04）：4 个 spec 契约校验器已接入 CI `Canonical` job（`cd4fddaf`）：`IDENTITY_ANCHOR_PROFILE_CONTRACT` / `MAINTENANCE_PROFILE_CONTRACT` / `REGION_FACT_CONTRACT` / `CANONICAL_V4_EXPANSION_PLAN`，CI 日志逐个 PASS，spec 漂移会直接红。
> - Web 导入覆盖补齐（`f844c0cd`）：E2E-22 覆盖 `wechat_statement`（真实导出格式 + 3 笔月付）→ `merchant_agreement` 与支付方式推断的 `funding_source` 两条提案。三浏览器：Chromium 29 / Firefox 29 / WebKit 27（+2 skip）。
> - **视觉像素回归：实测否决**（`febb98c6`）。数据：同一运行内两张截图 0 差异；跨运行 `privacy-on` 3%、`change-mobile` 8% 差异，两图平均亮度差 <1（CJK 抗锯齿噪声，非布局变化）。阈值压到 2%/5% 都会随机红，提到 8% 则抓不到真实回归。故不入库像素基线、不启用 `toHaveScreenshot`；结构不变量继续由 layout-audit 保障。保留改进：visual job 的 manifest 与 artifact 上传改为 `if: always()`，并把 `test-results/**`（actual/diff PNG）一并上传。
> - Android 分支再次同步 main（`64bf16a3`）：与 main 的 `core/src`、`tools/conformance`、`fixtures`、`conformance`、`spec` **零差异**；PR #3 仍为 Draft，待 issue #4 解决后再转正（main 继续前进时它会周期性变成 DIRTY，属预期）。
> - **Android 取证（2026-11-05）**：`phone 1.0`、`phone 1.5`、**`tablet 1.0`** 三个 job PASS（tablet 首次通过：布局按宽度 dp 判定、平板直接点顶部分类选项卡、滑动坐标按设备高度等比缩放，手机数值保持不变）。**`tablet-font15` 仍 FAIL**：22 张抓完后收尾判定差 3px（`[436,1451][1444,1523]` vs 安全带 `120..1520`），已登记 issue #9（https://github.com/huangdi97/PDIG-DepMap/issues/9），三条候选修法均实测导致其它 job 回归并已 revert。因此 `ANDROID_REFERENCE_FREEZE = HOLD`，唯一等待项为 #9；不得把 tablet 1.5 写成 PASS。
> - **更正（2026-11-05）：Android 两个 tablet 取证 job 是**非确定性（flaky）**，不是布局缺陷。同一份代码（`174472f0` 与回滚后的 `c0c98fb1`，树逐字节相同）两次实跑结果反转：`tablet 1.0` ✅→❌、`tablet-font15` ❌→✅（phone 1.0/1.5 两次均 ✅）。此前「结构性张力」的判断与四个候选修法（卡片 padding / 容器 contentPadding / content 边界 / 底部导航感知）**全部作废**。方向改为让 collector 确定化（两次 dump 一致才判定 + framing 有限重试 + manifest 记录稳定性），并要求同一 commit 连跑两次全绿才算闭环。详见 issue #9。
> - **Android 取证（2026-11-10 收口）**：`tablet 1.0` 在 CI 通过（run 42818507855）；`tablet-font15` 记为 **NOT_RUN**，原因有实测证据：1.5 字号下计划呈现「准备状态：有阻断项」，App 不渲染执行类 CTA（`记录完成这一步`），采集流程因此停在第 12 张。判定依据：该页面 3 次大幅滑动后 `uiautomator` 标签集**完全不变**（22→22，新增 0），说明不是"在折叠线以下"，而是未渲染。
>   **（该结论已于 2026-11-12 被推翻并保留为历史记录）**：根因不是 must-change 未认领，而是 `ensure_framed` 用写死中心带把贴底 3px 的 CTA 判成已取景；修复后同一 commit `84c6211c` 两轮 CI 均 4/4 全 green，`tablet-font15` PASS（run `43156203647` / `43158389698`）。
> - 同轮修复并验证：① `safe_bottom` 由 `height-80` 改为内容容器真实底部（实测 1523 ≤ 1536，"3px 越界"确认为误判）；② 采集脚本 3 处设备几何（`am start -W`、`device_metrics`、`device_size_wh` 的 Physical→Override）；③ 取证确定性（`pm clear` + 重新 seed）；④ 计划 stale（版本 6 vs 8）时先点「重新分析当前影响」，已验证版本对齐。
> - 由此 `ANDROID_REFERENCE_FREEZE` **保持 HOLD**，唯一未关闭项为 tablet 1.5 的阻断态渲染问题；`HUMAN_VISUAL_ACCEPTANCE` 仍 `NOT_RUN`。
>   **（2026-11-12 更新）**：该等待项已关闭，`ANDROID_REFERENCE_FREEZE = PASS`（owner 批准，范围=Production post-freeze evidence 面）；`HUMAN_VISUAL_ACCEPTANCE` 仍 `NOT_RUN`。
> - 验收矩阵：`WEB_VNEXT_ACCEPTANCE_MATRIX.json`；报告：`WEB_VNEXT_FINAL_REPORT.md`；架构/安全/运行时/产品/视觉：`docs/ops/WEB_ARCHITECTURE.md`、`WEB_SECURITY_MODEL.md`、`WEB_RUNTIME_ACCEPTANCE.md`、`WEB_PRODUCT_ACCEPTANCE.md`、`WEB_VISUAL_ACCEPTANCE.md`。
> - 自动发布：`.github/workflows/publish-web.yml` 已在 main 上；`website/app/**` 变更即发布到 `gh-pages/app`，其它页面不动，无变化时自动跳过。

> **（当前）ANDROID UI vNext · Human Fix（2026-10-03，Human Review 定向修复轮）**
> —— 关闭 Human Review 已发现的 Android 视觉与 adaptive layout 缺口（Phone Cards 两列挤压/
> 竖排、Card Identity 退化、Phone Numbers 嵌 Inspector、Tablet Globe 黑球、Tablet Change
> 死空白、Number Detail 死空白、Phone 6 步 stepper 裁剪、Studio 内部 id/蓝色方块、工程词、
> Back 层级），新增 9 组 Human Fix 布局契约测试，并在真实 API36 Phone（main）+ Tablet
> （pdig_tablet_api36）上重跑 runtime evidence（phone 14 + tablet 14 张，commit 0a3a4b6，
> Globe 前置 TEXTURE_READY、Cards verticalTextRegression=false、Numbers visibleRows>=3、
> Tablet Change old/services/new 三列可见）。门禁：Android instrumentation
> `com.pdig.uivnext.evidence` phone + tablet 26/26 PASS；`AccessibilitySemanticsTest`
> 14/14 PASS；core `npm run check` 全绿（487 tests / cycles=0 / network / secrets）；
> Android unit PASS；Desktop Freeze Guard 12/12 PASS；零漂移（core/spec/fixtures/
> conformance 未动）。证据包：
> `artifacts/runtime-evidence/2026-10-03-android-ui-vnext-human-fix/` +
> `ANDROID_UI_VNEXT_HUMAN_FIX_SCREENSHOT_MANIFEST.json`（28 条）。
> 状态：`ANDROID_UI_VNEXT_HUMAN_FIX_IMPLEMENTATION = PASS`、
> `ANDROID_RUNTIME_EVIDENCE = READY`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`（STOP，等待人工验收）、
> `ANDROID_REFERENCE_FREEZE = HOLD`、`IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。
> 详见 `ANDROID_UI_VNEXT_HUMAN_FIX_REPORT.md`。

> **（当前）ANDROID_UI_VNEXT_TRANSLATION（2026-10-02，Android 原生翻译轮）**
> —— 将冻结 Desktop Reference 翻译为 Android 原生 Compose/Material，产出 Phone + Tablet
> 运行时证据与 Human Review Candidate。成果：① 自适应壳（COMPACT/MEDIUM/EXPANDED；手机
> BottomNav + chips；展开 NavigationRail + list-detail）；② 纹理地球（bundled NASA 资产
> 逐像素投影 + day/night/云层 + 质量档 + 相机缓存）；③ 全部屏幕翻译（Now/Overview/Cards/Detail/
> 两个 Studio/Numbers/Detail/Change Phone 三投影/记录/账户/邮箱/设备/服务/薄弱点/搜索命令）；
> ④ 空态 6 类（honest unknown）；⑤ BackHandler + ViewModel 状态恢复；⑥ 无障碍基线；
> ⑦ Variant Truth（glass≠city、country≠travel≠recovery、current≠transition≠after、
> global≠region；SHA 互异 + expected==actual）；⑧ 14 屏 Human Main Set phone + tablet
> （instrumentation captureToImage 真实 runtime；manifest 28 条）；⑨ Desktop Freeze Guard
> （12/12 PASS）。门禁：core `npm run check` 全绿（487 tests / architecture cycles=0 /
> network / secrets）；Android unit tests PASS；证据测试 phone+tablet PASS；既有 vNext
> 截图 + a11y 测试 PASS。状态：`ANDROID_UI_VNEXT_TRANSLATION_IMPLEMENTATION = PASS`、
> `ANDROID_UI_VNEXT_RUNTIME_CANDIDATE = READY`、
> `ANDROID_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`（STOP，等待人工验收）；
> `IOS_UI_VNEXT = HOLD`、`HARMONY_UI_VNEXT = HOLD`。零漂移：Domain/Canonical 未动、
> Desktop 冻结 12 SHA 未动、PresentationProfile 不进 .depmap。证据包：
> `artifacts/runtime-evidence/2026-10-02-android-ui-vnext-translation/`。

> **（当前）product-v0.3.1 RC（corrective closure），2026-09-28** —— v0.3.0 capability set + post-release corrective closure，禁止 v0.4.0 / 新功能 / 新 Scenario / 新 Capability / Domain 扩展；旧 tag（product-v0.2.0、product-v0.3.0）immutable，无历史改写。
>
> **（此前）PDIG UI vNext · Desktop Reference Freeze…**
> —— Human/Vision Final Review 已完成并正式写入：
> `DESKTOP_VISUAL_REFERENCE = ACCEPTED`、`VISUAL_CRAFT = ACCEPTED_FOR_DESKTOP_REFERENCE`、
> `DESKTOP_REFERENCE_FREEZE = PASS`（来源：Human/Vision Final Review, 2026-10-02；
> 记录见 `DESKTOP_REFERENCE_FREEZE_CANDIDATE.md`）。本轮为纯 Freeze/Spec 轮：**不实现
> 移动端 UI、不 redesign、不创建 PHASE 1G**。产出：① `DESKTOP_REFERENCE_FREEZE_MANIFEST.json`
> （status=FROZEN，12 张 1920×1080@1.0 截图 + SHA256，acceptedSourceHead
> `da0937b9…`，designSystem / runtimeGates / platformTranslationAllowed=true，
> immutable identity = manifest + commit SHA，不建 tag）；② `spec/ui-vnext/DESKTOP_REFERENCE_FREEZE.md`
> （Freeze 设计契约：Product IA / Primary Nav / Infrastructure Secondary / Globe / Cards /
> Number / Card Studio / Number Studio / Continuity（After = Plan Projection, NOT reality）/
> Empty State / Command Palette；Presentation Boundary：
> PresentationProfile ≠ PersonalReality ≠ Canonical，平台可 translate presentation、
> 不可 fork domain truth / Canonical / change semantics / recovery semantics）；
> ③ 原 `PLATFORM_TRANSLATION_CONTRACT.md`（Desktop Reference → Platform Translation，已移除，见 `docs/HISTORY.md`，
> 非 Pixel Copy；保留 information hierarchy / object identity / semantic prominence /
> color-material family / state semantics / continuity semantics / navigation intent；
> 允许平台原生 navigation / sheet / bottom bar / gesture / safe area / typography metric /
> density / interaction convention；优先级 Android → iOS → Harmony，本轮不实现）；
> ④ `docs/ui-vnext/DESKTOP_VISUAL_GOLDEN_BASELINE.md`（仅 deterministic dark reference 冻结
> 档为 golden；real-window 不稳定帧不作 pixel golden；unexpected drift → FAIL，
> intentional change → explicit reference revision）。**Acceptance 只针对 Desktop Dark
> Reference**：Light parity / Android parity / iOS parity / Harmony parity / Runtime
> multi-frame acceptance 不自动代表；real-window 三 Gate 保持
> （`REAL_WINDOW_MULTI_FRAME_RUNTIME_ACCEPTANCE = ENVIRONMENT_GATE`、
> `REAL_WINDOW_KEYBOARD_HUMAN_GATE = OPEN`、`IME_RUNTIME_HUMAN_GATE = OPEN`）。
> 门禁：desktop `:app:test` 61/61（含 VisualVariantEvidenceContractTest）；freeze manifest
> 12 SHA256 与文件逐一核验一致（0 mismatch）；core `npm run check` 引用上一轮全绿证据
> （487 tests + architecture/network/secrets/UI，core 零改动）并复验 format:docs:check。
> 状态：`ANDROID_UI_VNEXT = READY_FOR_TRANSLATION`、`IOS_UI_VNEXT = HOLD_UNTIL_ANDROID_REFERENCE_TRANSLATION`、
> `HARMONY_UI_VNEXT = HOLD_UNTIL_ANDROID_REFERENCE_TRANSLATION`；STOP。
> **（当前）PDIG UI vNext · Desktop Reference Freeze Closure（2026-10-02，证据/状态/溯源收口轮）**
> —— Human Review 核验发现 HF 轮 12 张主集里 Card Studio glass/city 同帧无效（GitHub blob SHA
> 相同 `b399f884…`、469151 bytes）后，本轮只做证据修复并重生成可信 Final Review Pack，**不是新设计
> Phase**（无 PHASE 1G / 2）。① **P0 修复**：证据 harness 原用 `defaultProfileStore()`，用户主目录
> `~/.pdig/presentation-profiles.json` 已存在 `card:card-cn-2` 持久化偏好（themeId=glass + imported
> 本地背景），持久化偏好先于 evidence `customTheme` → 两帧渲染同一 profile。Fix = harness 注入隔离
> 确定性 profile store（不读用户主目录）+ 共享 `resolveStudioProfile`（load → override → fallback，
> UI/evidence 同源防 drift）+ 截图前 expected/actual 门禁（不一致 FAIL 不写 PNG）+ composition 回写
> `evidenceThemeId`。② 新增 `VisualVariantEvidenceContractTest`（5 项：card glass/city、number
> country/travel/recovery、change current/transition/after、region global/HK —— semantic + 渲染
> SHA256 双重断言 + P0 回归）。③ 重生成 **12 张主集 → `2026-10-02-ui-vnext-phase1f-hf2-final`**
> （shot5 glass SHA `ae378d81…` ≠ shot6 city `17cde3fb…`，字节 553550≠532519，采样像素差异 ≈12.9%，
> Glass/City 人眼可区分）+ `FINAL_SCREENSHOT_MANIFEST.json`（12 条 stateValidation=true，studio 帧
> actual=composition-readback）+ IMAGE_METRICS（0 error/0 empty/0 near-black）+ UI_LAYOUT_PROBE（§4/§8/§11
> 全 passed）+ EVIDENCE_SHA256SUMS（37 帧）+ mechanical 20 + empty 4。④ **Provenance 修正**：
> `PHASE_1F_HF_IMPLEMENTATION_REPORT.md` 的 ending HEAD 由不存在 SHA `caef922e…` 修正为真实
> `21de0bfe…`（真实链 e9fdaf4→9d828e0→185c96c→df98135→21de0bfe 全部 `git cat-file -e` 验证）；
> 新增 `PROVENANCE_VALIDATION.txt`（all_reported_commits_exist = true）。⑤ **Real-window 诚实分层**：
> freeze 依据 = deterministic render + Human-approved 截图 + probe/test；`REAL_WINDOW_MULTI_FRAME_
RUNTIME_ACCEPTANCE = ENVIRONMENT_GATE`（本轮无新工具重跑一次：前台遮挡 → 0/16 如实 capture=false，
> 既有 `01-now.png` 首帧证据保留）；15/16 键盘 + IME Human Gate 保留。证据：
> `DESKTOP_REFERENCE_FREEZE_CANDIDATE.md`。`desktop :app:test` **61/61 PASS**（含新增 5 项）；
> core `npm run check` 全绿（core 零改动）。状态：`DESKTOP_REFERENCE_FREEZE_CANDIDATE = READY`、
> `DESKTOP_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`（禁止 Agent 自行写 ACCEPTED）、
> `DESKTOP_REFERENCE_FREEZE = HOLD`；Android/iOS/Harmony 继续 HOLD；不创建 PHASE 1G；等待
> Human 最终裁决（ACCEPTED → 才启动 Platform Translation）。
> **（当前）PDIG UI vNext · PHASE 1F-HF —— Human Final Acceptance Fix（2026-10-02）**
> —— Human/Vision Review 裁决 `DESKTOP_VISUAL_REFERENCE = TARGETED_SCREEN_FIX_REQUIRED`、
> `VISUAL_CRAFT = NOT_ACCEPTED_YET` 后，本轮只关闭少量真实 blocker 并重生成可信 Desktop 证据。
> ① **P0 修复 real-window 证据完整性**：`VNextWindowSmoke1FHF` + `Win32WindowCapture`（JNA
> FindWindowW/GetWindowRect/SetWindowPos TOPMOST/ShowWindow/SetForegroundWindow/InvalidateRect/
> UpdateWindow/PrintWindow）——截图 target 绑定 PDIG 窗口（PID/title/HWND/bounds/screen/method 逐条记录），
> 捕获后暗色主题像素校验带 + **stale 帧防线**（screen 变化但帧逐字节相同 → capture=false 且不写证据）。
> 本机实测：窗口身份全命中；但本机桌面会话（GPU/DComp + Skiko 不响应 WM_PRINT）下 GDI 只返回首帧 →
> `01-now.png` = 真实 PDIG 首帧（已验证），02–14 如实 capture=false，15/16 键盘 Human Gate 保留；
> 新增 `REAL_WINDOW_MULTI_FRAME_ENVIRONMENT_GATE`（环境性，非伪造）。② **P0 Studio artwork overflow**：
> 根因 = `drawBehind` 未裁剪 + w 相对大圆半径在 104dp tile 上垂直越界；修复 = `Modifier.clip` +
> 渲染器 `clipRect` + 半径本地 bounds 约束（Card 104→112dp / Number 84→96dp）；新增渲染级
> `ThemeThumbnailBoundsContractTest`（5 项，修复前 FAIL）。③ §5 Studio consumer craft（LEFT 双滚动区 /
> CENTER object stage / RIGHT 材质默认展开）；§6 ICBC 拉丝强化（双尺度成立）；§7 Number 通信身份
> （信号条+拨号弧，无卡语法）；§8 Continuity node>path（路径 2.0/1.5/1.0、node 强化、更少穿越）；
> §9 Cards Empty 居中 480–600px 紧凑构图。证据：`artifacts/runtime-evidence/2026-10-02-ui-vnext-phase1f-hf/`
> （12 张主集 + 20 mechanical + 4 empty + IMAGE_METRICS 0 error/0 empty/0 near-black + UI_LAYOUT_PROBE
> §4/§8/§11 新增检查全 passed + EVIDENCE_SHA256SUMS 37 + REAL_WINDOW_TARGET_VALIDATION）。
> `desktop :app:test` **56/56 PASS**；core `npm run check` 全绿（487 tests / circular=0 / network 0 / secrets 0）。
> 状态：`PHASE_1F_HF_IMPLEMENTATION = PASS`、`DESKTOP_REFERENCE_CANDIDATE_FINAL = READY`、
> `DESKTOP_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、`VISUAL_CRAFT = NEEDS_HUMAN_FINAL_ACCEPTANCE`；
> Android/iOS/Harmony 继续 HOLD；不创建 PHASE 1G；等待 Human/Vision 最终裁决。详见
> `PHASE_1F_HF_IMPLEMENTATION_REPORT.md` + `docs/ui-vnext/SCREENSHOTS_PHASE1F_HF.md`。

> **（当前）PDIG UI vNext · PHASE 1F Desktop Final Craft, Reference Freeze & Acceptance Candidate（2026-10-02）**
> —— PHASE 1F：最后一次 broad Desktop 设计迭代（§6–61 全量）。**CardIdentitySystem（§9 issuer 合成身份：CMB 酒红铜环 / ICBC 石墨红线 / BOC 冷石墨拉丝 / HSBC 港夜 / BOCHK 轮廓 / Monzo 深炭珊瑚 / Revolut 玻璃色散 / Chase 海军拉丝 / Capital One 午夜红 sweep / DBS 新加坡夜）** —— 无近黑空占位、每卡 ≥3 身份要素（契约测试）；Card Detail 下区两栏信息工作区；Studio 预览 660–740px + 材质默认展开 + 自定义背景（选择/替换/移除/缩略图）；Number Detail 通信语法（+86 36sp 最强元素、角色簇、唯一恢复路径、continuity ring）；ContinuityScene 新权重（OLD/NEW 252.6px、服务节点 143px 信息盒、路径 2.5/2/1.5px、After 投影徽标「计划完成后的预期状态 / 不代表已经完成或验证」）；空态 6 种（紧凑组合 ≤600px + 语义剪影）+ 诚实健康文案（禁伪安全词）；产品化拷贝（vNext → 个人数字基础设施）；键盘/焦点可达性 + 启动即聚焦;mechanical 五档 + 真实窗口 16 步 smoke。`PHASE_1F_IMPLEMENTATION = PASS`、`DESKTOP_REFERENCE_CANDIDATE_FINAL = READY`、`DESKTOP_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_ACCEPTANCE`、`VISUAL_CRAFT = NEEDS_HUMAN_FINAL_ACCEPTANCE`；`REAL_WINDOW_KEYBOARD_HUMAN_GATE` + `IME_RUNTIME_HUMAN_GATE` 如实登记。证据：artifacts/runtime-evidence/2026-10-02-ui-vnext-phase1f/（12 主图 + mechanical + journey + real-window + IMAGE_METRICS 0 error/0 empty/0 near-black）+ PHASE_1F_IMPLEMENTATION_REPORT.md + SCREENSHOTS_PHASE1F.md + PHASE1F_SKILL_USAGE.md + gallery-phase1f。desktop :app:test 51/51 PASS；core `npm run check` 全绿。
> —— PHASE 1D：只做 Desktop 参考图收敛 + 视觉产品化。**P0 Number Detail 布局回归修复**（三栏 identity 36%/summary 32%/recovery 32%，UI_LAYOUT_PROBE summary 538px ≥300dp passed=true、verticalTextRegression=0、clippedPrimaryLabels=0）；**REAL_EARTH_ASSET_PIPELINE**（NASA Visible Earth public-domain albedo/night/cloud → 2048×1024，ASSET_MANIFEST.json specVersion 1.1.0 记录 source/license/sha256/resolution/retrievedAt/usage，runtime 零网络；默认 Earth 不再 procedural-baked）；Globe label 收敛（Global 默认只显 active/hovered/attention）；Cards issuerVisualProfile 按 §13 synthetic 冻结 + MATTE/GLASS/METAL/MINIMAL perceptual contract + 多层城市天际线；Card Detail Hero（左 42% 大卡舞台 spotlight+floor+soft depth / 右 58% 身份+主操作）；Studio 产品化（对象缩略图、主题大 tile、预览 0.75×/700dp、材质 visual tile）；Number Identity 全球通信身份（NumberIdentitySurface + continuity ring）；Change Phone 独立 ContinuityScene（Compose Canvas，OLD←服务卫星→NEW，Bezier，migrated/waiting/blocked/not_started，after=PLAN PROJECTION）；10 帧证据（2026-10-01-ui-vnext-phase1d，IMAGE_METRICS 0 error/0 empty/0 near-black，meanLum 0.071–0.158）+ SCREENSHOTS_PHASE1D.md + PHASE_1D_IMPLEMENTATION_REPORT.md。`REFERENCE_CONVERGENCE_IMPLEMENTED = PASS`、`VISUAL_CRAFT/REFERENCE_PARITY = NEEDS_HUMAN_REVIEW`。
> —— PHASE 1B 记录（历史）：第二轮评审（2026-10-01）：STRUCTURE/功能可接受，**VISUAL FIDELITY = FAIL / REFERENCE PARITY = FAIL** → PHASE 1B 只收敛 Desktop 视觉层：DESIGN_TOKENS v2.2（近黑基底 + 地球材质 token + rail 68 + spatialInspector 320/28 + cardsGrid 3 列）、Globe v2（海洋材质/镜面高光/大陆纹理/云层/大气 rim/方向光；plain sphere 仅 LOW_POWER_FALLBACK）、Overview 浮动空间检查器 + 底部紧凑动作坞、rail subtle glow + 顶部 segmented context rail、CardFace 8 预设 3 布局、Studio 用户语言编辑器 + 视觉缩略图 + spotlight 舞台、Change Phone 空间迁移图（OLD→NEW + 5 状态 icon/label/color）。**15 张关键帧**（2026-10-02-ui-vnext-phase1b，IMAGE_METRICS：0 error / 0 empty / 0 near-black、meanLum 0.126）+ SCREENSHOTS_PHASE1B.md（0 missing）+ REFERENCE_VISUAL_CONTRACT ×4。`VISUAL_FIDELITY_ITERATION_2 = COMPLETE`、`NEEDS_HUMAN_REVIEW = TRUE`、`VISUAL_CRAFT = NEEDS_HUMAN_OR_VISION_REVIEW`（永不 PASS）。
> —— 评审结论：旧实现 `VISUAL_DIRECTION = FAIL` / `VISUAL_CONTRACT_IMPLEMENTATION = NOT_ACCEPTED`，定为 `REJECTED_ENGINEERING_PROTOTYPE`（保留为 BEFORE：artifacts/runtime-evidence/2026-09-29-ui-vnext/VISUAL_STATUS.json，不删）。
> —— 目标 = Global Digital Infrastructure **Spatial Product**（非 admin dashboard）：vector-Earth Globe 签名组件（bundled 简化海岸线 + ~90 城市夜间灯光 + 程序化大气/明暗/星空/跨区弧线；plain sphere 仅保留 LOW_POWER_FALLBACK）、edge-to-edge 空间舞台（globe 52–64% 宽 × 64–78% 高；L0 env → L1 globe → L2 floating chrome → L3 solid data → L4 asset identity → L5 status）、Primary Rail（现在/基础设施/变更/记录 + 数据源/设置；基础设施 8 二级项进 context subnav）、放大字阶（pageTitle 36 / majorNumber 30 / sectionTitle 20 / body 16 / ≤12 仅 metadata）、卡/号码资产身份面（CardFace 1.586 + NumberFace）+ PresentationProfile<Card>/<PhoneNumber> 定制工作室（三栏 22/46/32 对象库/实时预览/分组编辑器、live preview、保存只写 PresentationProfile 绝不写 .depmap）、Change Phone flagship（顶部 6-stage + 中央旧→迁移→新 + 左右迁移列 + migrated/waiting/manual/blocked/not-started 同屏）。
> —— 交付（PHASE 1 Desktop 9 屏完成，STOP）：`artifacts/runtime-evidence/2026-10-01-ui-vnext-phase1/` **100 帧**（9 核心屏 + overview/now × 5 相机 global/cn/hk/gb/us + card/number customization before+customized 变体 + 5 分辨率档案）+ UI_LAYOUT_PROBE.json + EVIDENCE_SHA256SUMS.txt + IMAGE_METRICS.json（100 帧：0 error / 0 empty bbox / 0 near-black；meanLum 0.18）；gallery 重建 docs/ui-vnext/gallery/index.html + SCREENSHOTS.md（0 missing）。
> —— 本机闭环：`gradlew :app:compileKotlin` BUILD SUCCESSFUL（仅既有 ArrowForward deprecation 警告）；新增 globe/WorldCoastlines.kt、WorldCityLights.kt、EarthScene.kt、EarthOverlay.kt、EnvironmentBackdrop.kt、components/CardFace.kt、NumberFaceKit.kt、screens/PageChrome.kt、StudioFrame.kt；DESIGN_TOKENS.json v2.1.0 → tools/codegen 四端零漂移（CODEGEN GATE PASS）。
> —— Gate（Review §V）：LAYOUT_CONTRACT / TOKENS / FUNCTIONAL_INTERACTION / GLOBE_INTERACTION / SCREENSHOTS_GENERATED = **PASS**；**VISUAL_CRAFT = NEEDS_HUMAN_OR_VISION_REVIEW（永不自行改 PASS）**。
> —— 参考图 = HUMAN-APPROVED VISUAL TARGET（spec/ui-vnext/references/ 4 张，REFERENCE_MANIFEST.json humanApproved=true，1672×941）；Golden 只在 production 截图获批准后建立。
> —— 平台冻结（Review §T）：Android/iOS/Harmony 视觉传播等待 Human/Vision 批准 Desktop 参考实现后启动（PHASE 3–5）；既有平台证据保留（Android compile + 设备 5 帧、iOS CI run 36665451395/36667427702 PASS、Harmony HAP 3,758,625 B PASS）。
> —— core 回归：`npm run check` 全绿（487 tests / architecture circular=0 / network 0 / secrets 0）；Domain/Core/状态机/数据模型/测试零改动。
> —— 分支纪律：`feat/pdig-ui-vnext` 推送后 STOP；不 merge main、不建 tag、不发布、不进 v0.4；不动 product-v0.3.1 冻结物。

---

> **（当前）PDIG v0.3.1 UI/UX Visual Design Refinement（2026-09-28，feature branch `feat/pdig-uiux-refinement`）**
> —— 冻结方向「Quiet Infrastructure / Calm Control Plane」，Signature Motif = Continuity Rail。四平台落地：Desktop（主题+壳+旗舰屏全量重构）、Android（screens 层重构）、iOS（PdigTheme+PdigComponents 源码落地）、Harmony（Index 首页工程化，assembleHap PASS）。spec/ui tokens v1.1 + copy-zh uiuxV031 additive。回归：core 487 tests 全绿（architecture 0 环 / network 0 / secrets 0 / UI gate PASS）、desktop smoke PASS + profiles 80 帧、android compile+unit 绿 + AVD 42 帧、harmony HAP build PASS。外部门禁如实：iOS runtime 走 macOS CI、Harmony runtime 无设备、VISUAL_CRAFT = NEEDS_HUMAN_VISUAL_REVIEW（诚实门，BEFORE/AFTER 证据齐备待人工复核）。详见 docs/uiux/（10 份）+ artifacts/runtime-evidence/2026-09-28-uiux-{baseline,refinement}/。

---

> - 基线：`5781ce6`（= 进入本轮的 HEAD/main/origin/main）；release 分支 `release/product-v0.3.1`。
> - 变更审计：`V0_3_0_TO_V0_3_1_CHANGE_AUDIT.md`（187 文件分类；NO_V0_4_SCOPE / NO_NEW_SCENARIO / NO_NEW_CAPABILITY / NO_DOMAIN_SCOPE_EXPANSION = PASS）；`PRE_RELEASE_BASELINE.md`。
> - 四端版本对齐：Android production versionCode 2 / 0.3.1（Play 定案前占位，正式上传码待用户 R-3 决策）、preview 200005/0.3.1；iOS MARKETING_VERSION 0.3.1 / CURRENT_PROJECT_VERSION 2；Harmony 1000001 / 0.3.1；Desktop 0.3.1。
> - **§7 Windows 品牌链闭合**：安装器（NSIS Icon + VIProductVersion）与便携版启动器 `PDIG.exe`（csc assembly attributes + /win32icon，一步生成图标 + VERSIONINFO 0.3.1.0/PDIG/"PDIG 0.3.1"）→ setup.exe / PDIG.exe 图标 ✓ + 版本信息 ✓；PDIG.exe 启动冒烟 PASS（javaw 子进程）。portable zip 内含 PDIG.exe + pdig.ico + PDIG.cmd（回退）。
> - 门禁（RC SHA 原生）：`npm run check` 全绿（45 files / 487 tests + architecture/network/secrets/UI）；conformance 128/128；schema-v4 persistence 11/11；desktop smoke 17/17 + profiles 5×16 PASS；Android unit + assembleRelease/bundleRelease + APK versionCode 核验（production 2/0.3.1、preview 200005/0.3.1）+ codegen drift check PASS；Harmony host conformance 181/181（canonical 126/128 executed + 2 DEVICE-BLOCKED 真实 NAPI EXTERNAL_GATE）+ HAP 构建 PASS；iOS CI（run 36339136775，branch ref）16 步全绿。
> - **desktop --keys 本轮受环境限制**（本会话窗口无法获焦，Robot 注入无效 → 11 项 FAIL）：production tree 零行为变化（本轮 desktop 仅版本常量 0.3.0→0.3.1），回退既有证据 `desktop__keys__focus-visible.png` + provenance（v0.3.0 closure）。**stability 3×green 复跑受本机高负载（两个遗留 qemu 模拟器占用 CPU 68–100%）影响**：perf large-synthetic 隔离复跑 6951/7017/3851ms 均 < 10s 阈值，判定为环境性而非回归；既有 stability 3×green 证据留档。
> - 网站：product/support 页更新为 0.3.1 + corrective 说明；gh-pages 已推送（38f7aab）；Pages + haoleilab 自定义域 200 复验。
> - 完成（2026-09-28）：RC SHA 8805486 冻结 → ff-only 合回 main → annotated tag product-v0.3.1（582edb9）→ push → RC SHA 重生成制品（Windows/APK/AAB/HAP/SHA256SUMS/SBOM/THIRD-PARTY-NOTICES）→ GitHub Release 发布（13 assets，isDraft=false / isPrerelease=true）→ 下载 smoke PASS（SHA256 MATCH + 品牌核验 + 便携启动）→ PRODUCT_V0_3_1_RELEASE_MANIFEST.md / FINAL_V0_3_1_RELEASE_CLOSURE.md 已提交（post-tag docs，tag 未动）。
>   **v0.3.0 Final Contract & Evidence Closure（2026-09-27）**—— 本轮不做新功能，只收口证据。
>
> - P0 三版本语义 RESOLVED：DEPMAP_CONTAINER_VERSION=1 / 逻辑 Schema v4（DB 级）/ PAYLOAD_SCHEMA_VERSION=3
>   （spec payloadNote 明示元数据表不导出；.depmap 图载荷 11 表字节兼容 + 容器 V1 冻结）。
>   新增 `core/tests/integration/schema-v4-persistence.test.ts`（11 条：DB 级 close→reopen 无损、
>   迁移链 v1→v4/v2→v4/v3→v4、v4 reopen、future reject、corrupt rollback、容器 round-trip、
>   Unicode/large）；core 测试 487/487；conformance 128/128（working tree 与 release tag 双绿）。
> - GitHub Release `product-v0.3.0`：从 draft **原位发布**为 Pre-release（tag/assets/digest 未动）。
> - Desktop closure：新增 `--profiles`（5 档：1280×720 / 1920×1080 / 2560×1440 / 125% / 150%，80 帧渲染 PASS）
>   与 `--keys`（Tab/Shift+Tab/Enter/Space/Escape，8 顶层页键盘可达，focus-visible）→ DESKTOP_RUNTIME PASS。
> - Android closure：conformance 128/128、unit、APK build、release APK SHA256 一致、API36 安装/启动/明暗截图
>   （tablet fresh 复跑受本会话 emulator 不稳定限制，既有证据留档）。
> - Harmony closure：H3/H4 由 ENGINEERING_GAP **闭环为 host-executed PASS**（ConformanceRunner 新增
>   migration/backup 分支，用既有 in-memory 引擎）；host 181/181，canonical 126/128 executed，
>   H1/H2 = 真实 NAPI EXTERNAL_GATE，`HARMONY_ENGINEERING_GAP = 0`。
> - Fresh Clone RC：released SHA 除 `format:docs:check`（9 md，docs commit 后未跑 gate）外全绿；
>   该 gate 漂移已修复（`npm run format:docs` 后 `npm run check` 全绿）并留档，不改写历史。
> - 网站：`website/` 建成并公开部署（product/pdig、privacy、support 三页 HTTP 200，GitHub Pages + 自定义域）。
> - Branding：Android adaptive/monochrome、Windows pdig.ico（已接 DSL）、iOS AppIcon 13 张+Contents.json、
>   store feature-graphic/release-artwork（重生成，非空白）= BRANDING_COMPLETE PASS。
> - **iOS XCUITest 已闭环（轮内）**：分支 `closure/ios-xcuitest` run 36317166192 全绿
>   （iPhone 15 Pro Max + iPad Pro 11-inch (M4) XCUITest 2/2、xcresult 双端、场景流 smoke），
>   已并入 `main`（merge `aad64a7`）→ `IOS_FINAL_RUNTIME = PASS`；
>   `PDIG_V0_3_0_PRODUCT_COMPLETE / RELEASE_READY = PASS`（内部工程 gate 全部闭环；
>   仅剩合法 EXTERNAL/DEFERRED 项：Harmony H1/H2 NAPI 设备、商店账号/签名、真人/真机验证）；
>   `GITHUB_PRODUCT_V0_3_0 = PUBLISHED`。完整矩阵见 `FINAL_V0_3_0_CONTRACT_CLOSURE.md`。
>   本文件由执行 Agent 持续更新。不要删除历史关键结论。

> **（当前）iOS N4：PDIGApp SwiftUI 产品 App（v0.3.0）落地，2026-10-04**
> —— 新增 `ios/Sources/PDIGApp/`（@main App + Home/Lock/Onboarding/Findings/
> Infrastructure/NodeDetail/Scenario/ChangePlan/Verification/Timeline/Import 八步/
> Backup/DeleteAll/Settings）+ `ios/Tests/PDIGAppTests/`（8 条纯逻辑单测：导航、
> Findings 组合、换号闸门、CTA 映射、导入流水线）+ `Package.swift` 新增 PDIGApp
> 可执行/测试 target + `ios.yml`/`ios-runtime-visual.yml` 增加 app 构建、app 单测、
> macOS 渲染截图步骤（保留 canonical 91+37=128 条不变）。
> **IOS_BUILD / APP_TESTS / SCREENSHOTS 均 NOT_RUN（本机无 Swift，等 macOS CI 验证）**；
> SQLCipher = NOT_RUN、截图 = MACOS_RENDER、真机 Keychain/LocalAuthentication = NOT_RUN。
> `spec/`、`fixtures/`、`conformance/expected/`、`core/`（TS）、`android/`、`harmony/` 零改动。
> **（当前）iOS N4 前置：v0.3.0 确定性引擎移植 + conformance 128 条，2026-10-02**
> —— iOS Swift core（PDIGCore）移植 v0.3.0 六个确定性引擎（failure-domain /
> recovery-cycle / action-dag / make-before-break / temporal-change / provider-policy，
> 逐行对齐 core TS reference）+ RelationRegistry 新增 recovers/authenticates/controls +
> Evaluators 新增 7 分类 + ConformanceTests 断言 91→128。
> **本机（Windows）无 Swift 工具链：IOS_BUILD / conformance 均 NOT_RUN**，等 macOS CI
> 执行（E-8），不得写成 PASS。`spec/`、`fixtures/`、`conformance/` 零改动。
> **（本轮 Harmony 收口）2026-10-02：`HARMONY_CONFORMANCE_HOST = PASS`（179/179 host checks，0 fail）**，
> `HARMONY_HOST_PASS = 124/128`（87 旧 + 37 新 canonical 在真实 ArkTS 运行时逐字节复现冻结 expected；
> 4 DEVICE-BLOCKED 不变）。落地：domain/FailureDomain、impact/RecoveryCycle、domain/ActionDag、
> domain/MakeBeforeBreak、domain/TemporalChange、services/ProviderPolicy 六个纯 ArkTS 引擎 +
> ConformanceRunner 七个新类别分发 + ConformanceHost 断言 91→128；identity-relations 复用
> generated/CanonicalRelations 的 recovers/authenticates/controls 注册表。`HARMONY_COMPILE_REACHABILITY
= PASS`（--build）。`spec/`、`fixtures/`、`conformance/` 零改动。
> **⚠ 2026-09-15 技术栈已变更**：Production 切换为三端原生（Kotlin/Swift/ArkTS），
> 彻底退出 uni-app x / UTS / DCloud。本文件 2026-09-15 之前的内容属于
> **Legacy 阶段**，其结论对旧实现仍然有效，但**不再是产品未来**。
> 当前进度见 `docs/goals/NATIVE_MIGRATION_STATUS.md`。
> 详见 `docs/goals/GOAL_PDIG_NATIVE_MIGRATION.md`、`docs/ADR_NATIVE_MIGRATION.md`。
> 分支历史：`feat/mvp02-global-source`（MVP02，tag v0.2.0-mvp02）→ `engineering/baseline-v1`
> （Engineering Baseline V1 PASS，2026-09-13）→ `feat/mvp03-living-graph`（MVP03，tag v0.3.0-mvp03）
> → `feat/mvp03-living-graph`（Production RC V1，2026-09-13）
> → `feat/mvp03-living-graph`（FINAL PRODUCTION CLOSURE V1，2026-09-14）
> → `feat/mvp03-living-graph`（PLATFORM BRINGUP，2026-09-15，**成果零提交**）
> → `feat/mvp03-living-graph`（AGENT HANDOFF PLATFORM BRINGUP / PRODUCTION RC CONTINUE）
> → **PDIG NATIVE MIGRATION N1 Android 垂直切片 + N2 全量 parity**
> → **`feat/mvp03-living-graph`（ANDROID N1 / N2 RUNTIME CLOSURE，2026-09-15，当前）**
> —— 本轮只做运行时取证与构建链收口，**不新增功能、不进入 Harmony N3**。
> 结论：`N1 = PARTIAL_WITH_REPORT`、`N2 = PARTIAL_WITH_REPORT`、parity **58/62**、
> `ANDROID_PRODUCTION_RELEASE_READY = BLOCKED_BY_PRODUCTION_SIGNING`。
> 完整 27 Gate 见 `ANDROID_N1_N2_FINAL_CLOSURE_REPORT.md`。

> **（当前）ANDROID 冻结 + 正式进入 Harmony N3，2026-09-17 第二场**
> —— 人工 Final Acceptance 结论已落地：`N1 = PASS`、`N2 = PARTIAL_WITH_REPORT (62/73)`、
> `ANDROID_PRODUCTION_RELEASE_READY = BLOCKED_BY_PRODUCTION_SIGNING`、D-16 CLOSED。
> 本轮**不再把 Android 62/73 往 73/73 堆**。
> ① 新增 `ANDROID_NATIVE_CORE_HANDOFF = PASS`（**不替代** N2 / release readiness）
> → `docs/platform/ANDROID_NATIVE_CORE_FREEZE.md`；Android 转入 `CORE_FROZEN / MAINTENANCE_ONLY`；
> 剩余 11 格按 ENGINEERING_NOT_YET_VERIFIED(7) / RUNTIME_ENVIRONMENT_BLOCKED(2) /
> RELEASE_EXTERNAL_BLOCKED(1) / STORE_PREPARATION(1) 分类保留在 N2 Backlog。
> ② **Git 尾项收口**：实查 HEAD `bc2eeb8` → 提交 `6053f3c`（三端 codegen 产物 + `legacy/README.md` 入库，
> 均为 `codegen --check` 验证的正式产物）；`.pi/` 保持 intentionally-untracked（gitignore 覆盖）。
> ⚠ 本轮再次复现既有 Git 故障：`git commit` 成功建对象但 HEAD 不推进 —— 已核实
> `6053f3c` 的 parent/tree 后用 `.git/packed-refs` + loose ref 修正并复核通过。
> ⚠ `packed-refs` 必须写**完整 40 位 SHA**（曾误写短哈希导致 HEAD 无法解析，已修复）。
> ③ **Android 取证口径修正（重要）**：`android/settings.gradle.kts` 把构建输出重定向到
> `%USERPROFILE%/pdig-build/<module>`，**`android/**/build/**` 是自重定向后的过期残留**。
> 既往报告里 `d84d8900…` / `bf378ec6…` 等 APK 哈希来源不明，本轮起作废。
> 本轮实测：`:core:test` 71/71、`:app:testDebugUnitTest` 9/9、`:conformance:run` 91/91、
> 设备内 androidTest 51/51（emulator-5554），APK/AAB 哈希见冻结报告。
> ④ **正式进入 Harmony N3**：`harmony/` 由「仅 1 个 codegen 文件」建成可真实构建的
> Stage Model 工程 —— hvigor 全清重建 `BUILD SUCCESSFUL`，产出 HAP **60,133 B**；
> 首个纯 ArkTS Domain（`Relations.ets`）已编译并打包进 HAP。
> `HARMONY_BUILD = PASS`；`HARMONY_DEPMAP = BLOCKED`（cryptoFramework 无 Argon2）；
> `HARMONY_RUNTIME_E2E = RUNTIME_NOT_RUN`（无模拟器镜像，`hdc list targets = [Empty]`）。
> 按 stop condition **未进入 iOS N4**，等 Harmony Gate 复核。
>
> **（当前）PART A GitHub 发布收口 + PART B Harmony N3 Argon2 深挖，2026-09-18**
> —— ① **GitHub 发布完成**：历史净化门禁全 PASS 后首次 push 到 `huangdi97/PDIG-DepMap`
> （PRIVATE，5 分支 + 3 标签，**全程快进、无 force**）。
> CI 三轮：首轮 FAIL（2 个真实仓库缺陷）→ 二轮 FAIL（Android job 转绿，Canonical 仅剩
> `fixtureIntegrity`）→ **三轮全绿**（`cases 91/91`、`imports 28/28`、oracle PASS、
> `platform android PASS 91/91`、`VERDICT: PASS`）。
> 产出 `GITHUB_SECRET_PRIVACY_AUDIT.md` / `GITHUB_HISTORY_SANITIZATION_REPORT.md` /
> `GITHUB_PUBLICATION_REPORT.md`。
> ② **定因并修复了既有 fixture 缺陷**：`fixtures/import` 12/28 的 sha256 与清单不一致，
> 根因**不是字节漂移**，而是清单记录了生成机 `core.autocrlf=true` **检出态的 CRLF 假象**
> （blob 级取证：12 个文件 HEAD blob == 引入提交 `97a0348` blob、均无 CR；
> 对照 `csv-cr-only.csv` 净化后仍保留 CR → 净化不剥离 CR；12/12 命中
> `sha256(CRLF(当前字节)) == 清单原值`）。按 canonical blob 字节**修正清单 12 条哈希**
> （`oracle.commit` 未动），不改字节、不降门禁。
> ③ **Harmony N3 Argon2 深挖**：`cryptoFramework` / `HUKS` 无 Argon2（证据级排除）；
> `hash-wasm` 的 `argon2.c` 是 WASM 实现**不能**作原生源；**NDK 路径可行** ——
> 主机侧 PHC 参考实现**逐字节复现 Golden Vector**（`MATCH=YES`，version 19），
> OHOS arm64 交叉编译产出 `libargon2_ohos.so`（ELF64/AArch64/仅依赖 libc.so）
> 与 NAPI 桥接 `libpdiargon2.so`（8 个 `napi_*` 由 Ark 运行时解析）。
> `HARMONY_DEPMAP`：`BLOCKED` → **`BLOCKED_BY_NATIVE_VERIFICATION`**；
> `HARMONY_RUNTIME_E2E` 仍为 `RUNTIME_NOT_RUN`（无设备/镜像）。
> Android 保持 **CORE_FROZEN**，**未进入 iOS N4**。
> 完整内容见 `HARMONY_ARGON2_FEASIBILITY.md`。
>
> **（历史）ANDROID FINAL BLOCKER CLOSURE — D-16 关闭轮，2026-09-17**
> —— 关闭 D-16（导入 / 恢复向导在"锁定—解锁"过程中被整体丢弃），采用**方案 A**：
> 把 Import / Restore 的外部文件工作流状态提升到 Activity 作用域
> （`FileWorkflowCoordinator` + `LocalFileWorkflow`），并把 `ActivityResult` 注册
> 移到 `MainActivity`（不随 NavHost 的 uncompose 被注销）。
> **明确不采用**方案 B（锁定时继续组合 NavHost 靠遮罩隐藏）与方案 C（拉起
> DocumentsUI 时不锁定）——两者都会削弱"敏感内容结构性不可达"这一安全事实。
> 复验（全部实跑）：`:app` JVM **9/9** · 设备内 4 批 **51/51**（新增 `FileWorkflowD16Test` 6/6）·
> `:core:test` **71/71** · `:conformance:run` **91/91** · E2E v4
> **`core-journey-v4-20260917-184856` = 41/41 PASS / 0 FAIL** ·
> assembleDebug / assembleRelease / bundleRelease 全部 SUCCESSFUL。
> parity **62 / 73**（原 56）；`N1 = PASS`、`N2 = PARTIAL_WITH_REPORT`、
> `ANDROID_PRODUCTION_RELEASE_READY = BLOCKED_BY_PRODUCTION_SIGNING`。
> 完整内容见 `ANDROID_N1_N2_FINAL_CLOSURE_REPORT_V2.md`（**就地更新，未生成 V3/V4**）§3.4。
>
> → **（历史）ANDROID FINAL BLOCKER CLOSURE，2026-09-16**
> —— 关闭 App Lock 的真实接线缺口、备份导出 UI 误报、无障碍标签与滚动容器 hitbox；
> 重跑核心 E2E 与全量回归；**重新计算** N1 / N2。
> 结论见 `ANDROID_N1_N2_FINAL_CLOSURE_REPORT_V2.md`（**不沿用旧的 58/62 与旧 PASS 数量**）。
>
> **Production 依赖目标（明确冻结，不再动摇）**：
> `DCloud = 0 target` · `UTS = 0 target` · `uni-app / uni-app x = 0 target`。
> 这三者只作为 **LEGACY_REFERENCE / BEHAVIOR ORACLE** 留在仓库中，
> **不再出现在 Current 路线的任何 blocker、门禁或 Next 里**。

## Current

- **2026-09-26 v0.3.0 全量产品收口（Goal 契约执行完毕）**：
  - **Canonical / Schema / Fixtures**：spec/domain/domain.json additive vNext（5 capabilities、3 新 relations、7 类 finding、replace_phone_number）；logical-schema-v4.json 冻结；128 fixtures（旧 91 逐字节未动 + 37 新），oracle selfcheck 128/128。
  - **四端 conformance**：Android 128/128 PASS；Harmony host 179/179（canonical 124/128，4 条 Argon2id 原生/ArkData 为设备门禁，`PASS_WITH_EXTERNAL_GATES`）；iOS macOS CI **128/128 PASS**（run 36266556360）+ app_target audit true + SIMULATOR_BOOT PASS（run 36266836728）；Desktop smoke 17/17 + shots 53/53。
  - **产品四端 UI**：replace_phone_number（Make-Before-Break 前置人话）、基础设施薄弱点页、服务商能力解释、Action DAG 前置展示——Desktop/Android/iOS 实现 + 截图证据；Harmony ArkTS 引擎全移植。
  - **质量门禁**：`npm run check` / `check:full` 全绿（476 tests）；quality gate VERDICT PASS（file-size/cycle/complexity/escape/todo/secret/senslog 全 0）；Android :core:test 71/71、connected instrumentation 61/61；stability 3×green。
  - **Release**：`PDIG-0.3.0` GitHub Release（Pre-release=YES）已发布；Windows setup+portable、APK+AAB、SHA256SUMS、SBOM（CycloneDX 45 components）、THIRD-PARTY-NOTICES、RELEASE_NOTES、PRODUCT_V0_3_0_RELEASE_MANIFEST 齐备；`product-v0.2.0`=ff69a3e 未动。
  - **商店**：三端 SUBMISSION_READY（store/ 文案包），SUBMITTED = EXTERNAL_GATE（无账号/正式签名）。
  - 零生产源码改动；新增 `CoreJourneyHost.test.ets`（8 条 E2E）：导入→提案→确认→影响→备份/恢复往返。
  - **`HARMONY_CONFORMANCE_HOST = PASS`（142/142）**：87 canonical + 3 元测试 + 1 domain 自检 +
    14 persistence + 17 repository + 12 import-pipeline + **8 core-journey**，0 fail。
  - E2E 断言：proposal-only 永不 must_change（AGENTS §9）· confirmed required 边失效 →
    must_change(required_edge_no_alternative) · 未确认备用 → needs_review · 管线全链路无 required ·
    备份→恢复逐字节相同且影响一致 · 事务注入失败边与 revision 一并回滚。
  - HAP 3,569,752 B（生产源码与 round#4 同源）；`spec/`、`fixtures/`、`conformance/expected/` 零改动。
- **2026-09-25 Harmony N3 连续推进轮 #4（Import 管线 host 集成）**：parity 保持 29/73（工程深度集成轮）。
  - 新增 3 个纯 ArkTS 模块（`data/MerchantResolver` / `data/RecurrenceDetector` / `data/ImportPipeline`），
    零 @ohos、真实编译进 HAP；`check-compiled-reachability --build` **38/38 PASS**。
  - **`HARMONY_CONFORMANCE_HOST = PASS`（134/134）**：+12 条管线测试 —— 真实微信 CSV（base64 内嵌）→
    WechatParser → 商户分组/resolver（alias/normalized/fuzzy/ambiguous/unresolved）→ 指纹（哈希缝 mock，
    deterministic + secret 敏感）→ recurrence → merchant_agreement proposal/evidence/fingerprint/session
    同事务落库 → 幂等重导全 dup → revision 不 bump。
  - HAP 3,569,752 B（sha256 `9987c443…`，clean 30s）；`spec/`、`fixtures/`、`conformance/expected/` 零改动。
  - 诚实边界：指纹哈希（cryptoFramework）与 funding_source 路由建议属设备层；未 resolution / 非 recurring
    商户不产生 Proposal（AGENTS §15 / GOAL §14）。
- **2026-09-25 Harmony N3 连续推进轮 #3（ArkTS 内存持久化执行层）**：parity 27/73 → **29/73**。
  - 新增 4 个纯 ArkTS 模块（`data/GraphStore` / `data/GraphRepository` / `data/MigrationChain` /
    `data/RepositorySelfCheck`），零 @ohos、真实编译进 HAP；`check-compiled-reachability --build` **35/35 PASS**。
  - **`HARMONY_CONFORMANCE_HOST = PASS`（122/122）**：+17 条仓库测试（logical-key 唯一 / verify 不重复建边 /
    retire-reactivate 同 id / retire 幂等 / criticality 缺省 unknown 且永不自动 required / revision 同事务 /
    group 成员回填 / proposal UPSERT 生命周期 / evidence·fingerprint 唯一键 / export-import 逐字节往返 /
    原子回滚 / 迁移链 ×50 幂等 + 失败回滚停在旧版本）。
  - HAP 3,511,091 B（sha256 `1213f05a…`，clean 16s）；`spec/`、`fixtures/`、`conformance/expected/` 零改动。
  - 诚实边界：ArkData 物理 DB、crypto 哈希、change_plans/reality_drifts/discovery_candidates 行数据属设备层 →
    相关格保持 ICNR / NOT_STARTED；`RUNTIME_E2E=RUNTIME_NOT_RUN`（华为账号+镜像 E-9）。
- **2026-09-25 Harmony N3 连续推进轮 #2（ArkTS 持久化逻辑层）**：在 round#1 基础上继续；parity 22/73 → **27/73**。
  - 新增 5 个纯 ArkTS 模块（`data/SchemaV3` / `data/PayloadCodec` / `data/PayloadMigration` /
    `domain/SourceInstance` / `data/PersistenceSelfCheck`），零 @ohos、真实编译进 HAP；
    `check-compiled-reachability --build` **31/31 PASS**（Gate 首跑抓出 SourceInstance 缺入边 →
    由 PersistenceSelfCheck 以 data→domain 正确方向接入）。
  - **`HARMONY_CONFORMANCE_HOST = PASS`（105/105）**：87 canonical + 3 元测试 + 1 domain 自检 +
    **14 条新持久化测试**（schema 契约逐字断言 / v1→v2→v3 迁移 / evidence provenance / build-validate
    roundtrip / 5 项孤儿完整性 / 版本 fail-closed 拒绝 / SRC-01 作用域隔离 / legacy 工厂确定性）。
  - HAP 3,438,086 B（sha256 `96c974fb…`，clean 17s）；`spec/`、`fixtures/`、`conformance/expected/` 零改动。
  - 诚实边界：DB 原子导入（ArkData）、crypto 哈希、evidence repository 属设备层 → 相关格保持 ICNR /
    NOT_STARTED，主机测试不冒充设备运行时；`RUNTIME_E2E=RUNTIME_NOT_RUN`（华为账号+镜像 E-9）。
- **2026-09-25 Harmony N3 恢复轮（代码侧推进）**：用户批准重启 E-9（PAUSED → ACTIVE）；把 Harmony parity 从
  「表格未同步」归位为「与真实源码 + 真实执行一致」，**0/73 → 22/73**。全部证据本轮新鲜实跑：
  - `hvigorw assembleHap`（ASCII 镜像 + --clean）→ BUILD SUCCESSFUL 67s；HAP `entry-default-unsigned.hap`
    **3,380,659 B**，SHA-256 `610701e006a857dde7e6cd16a4dba57b4d74158a551ba25fe54edb82a9057c21`
    （HAP 非字节可复现：zip 时间戳，同源码两轮 clean 为 86f1bc53… / 610701e0…，字节数一致）。
  - `check-compiled-reachability.mjs --build` PASS：**26/26 required 模块** reachable + 全入
    `modules.abc`（432,560 B）；负向 probe（注入类型错误必须 fail clean 构建）PASS；孤儿模块 = **0**。
  - `run-conformance-host.mjs` PASS：**91/91 host checks**（87 canonical + 3 元测试 + 1 domain 自检）；
    `HARMONY_HOST_PASS = 87/91`（87 条 canonical 真实 ArkTS 运行时逐字节复现 expected，0 fail）。
  - `codegen --check` PASS（spec→generated 无漂移）；`tools/conformance/run.mjs`：android **PASS 91/91** 保持、
    harmony 87/91（4 条 DEVICE-BLOCKED：golden/utf8-norm/migration-db/backup-roundtrip，如实记 FAIL
    「no result reported」**不写 PASS**）、ios 91/91（2026-09-19 旧记录）。
  - **Parity 归位口径**：`CONFORMANCE_PASS`（host 执行面）= 源码入 HAP + canonical 用例在真实 ArkTS 运行时 PASS；
    `IMPLEMENTED_COMPILED_NOT_RUN` = 只有源码 + 编译证据；**RUNTIME_VERIFIED 一格未增**（设备面不可用，
    `HARMONY_RUNTIME_E2E = RUNTIME_NOT_RUN`，华为账号 + 模拟器镜像为唯一外部依赖 E-9）。
    明细：§1 12 CP + 3 ICNR · §2 0（无 ArkTS repository 层）· §3 2 CP + 3 ICNR · §4 7 CP（parser 22/22）·
    §5 0（UI 仅 Index.ets）· §6 1 TESTED（host 单测 91 checks）。逐格见 `docs/goals/NATIVE_PARITY_MATRIX.md`。
  - 回归：core `npm run check` 全绿（453/453，architecture circular=0，network/secrets/ui 全 PASS）；
    修复 1 个 v0.2.0 既有文档格式回归（desktop-download-smoke.md prettier 空行，仅格式零内容）；
    `spec/`、`fixtures/`、`conformance/expected/` 零改动；未进入 iOS N4（E-8 需 macOS）。
- **v0.2.0 Product Usability & Dual-Client Maturity 轮（2026-09-25）**：产品体验/double-client 一致性/发布收口。
  - 基线对齐：main 5069df9 起于 `feat/product-v0.2.0-usability`，ff 合入 main=origin/main=release/product-v0.2.0
    = tag `product-v0.2.0`（SHA 见 git；全程无 force）。
  - 环境取证（A3/§6）：v0.1.2 GitHub 下载 smoke —— **Android PASS**（SHA 匹配 + install/launch/uninstall +
    60/60 复跑）；**Desktop FAIL 取证**：v0.1.2 portable/installer 的 jpackage runtime 缺 java.exe/javaw.exe
    （399 条目唯一 exe 是 PDIG.exe），进程存活无窗口无 JVM 子进程，根因=v0.1.2 打包链路残 defect 未被发现。
    `V0_1_2_RELEASE_TRAIN = CLOSED`（记录见 docs/release-evidence/v0_1_2_download_smoke/）。
  - 打包链路重写（修复根因）：`scripts/release/build-desktop-package.ps1` = gradle jar → jdeps（--multi-release
    base + ASCII 清单解析）→ jlink（本机验证产出 java.exe/javaw.exe）→ 手工 app-image + PDIG.cmd launcher →
    打包后自检（JVM launcher 必须存在）→ NSIS/portable zip。实测 portable 解压启动出真实窗口
    `PDIG 0.2.0 Preview`（javaw pid）。
  - Android 产品改造：Home 聚合 blocked/review_required/needs_revalidation/verifying 计划卡（plansNeedingHandling +
    5 单测）；ChangePlanScreen 重复标题修复 + EVIDENCE_SUGGESTED→「发现新的依据，请确认」；Impact 每级稳定解释文案
    （needs_review 不上错误色）；Infrastructure 搜索+kind 分组（nodeKindGroupLabel + groupedNodes）；NodeDetail
    六问卡（是什么/确认了什么/待处理问题；依据与最近确认因模型无字段诚实省略）；CSV 字段对应可改步骤
    （ExposedDropdownMenuBox，自动建议+人工可改+示例值+重新解析）；导入错误分层
    （UNREADABLE/UNPARSEABLE 文案 + 跳过错行说明）；隐私声明统一；ImportScreen 拆分 ≤200 行 composable。
  - Desktop 产品改造：一级导航 16→7（HOME/ATTENTION/SOURCES/INFRA/SCENARIOS/TIMELINE/SETTINGS）+ 新增
    AttentionScreen（待确认关系/待确认服务/可能发生了变化/需要处理的计划四卡）；Infrastructure 双栏
    （左列表右 NodeDetailPane）；内部术语清零（Humanize.kt：kind/relation/capability/criticality/readiness/
    phase/verification 全人话，ImpactScreen/PlanScreen/VerificationScreen 的 wire 上屏点清掉、actionId/nodeId
    泄漏清除、graphRevision 三行移除）；版本 0.2.0 全端统一；内容区 focusable（键盘可达）。
  - 双端一致性文档：PRODUCT_TERMINOLOGY_V0_2.md（术语词典）、PRODUCT_EXPERIENCE_MAP_V0_2.md（14 用户任务×八问）、
    DUAL_CLIENT_EXPERIENCE_MATRIX_V0_2.md、docs/design/PRODUCT_ERROR_CATALOG.md（10 类错误×四问）、docs/user/ 五份用户指南、
    README v0.2.0 安装/场景章节。
  - 门禁与测试（全部真实执行）：core `npm run check` PASS（453/453 + architecture 0 + network 0 + secrets 0）；
    quality `check-quality.mjs` VERDICT **PASS**（10 项计数 0）；Android `:core:test` 71/71、`:app:testDebugUnitTest`
    63/63、`:conformance:run` 91/91、仪器化 pdig36 **60/60**×2；API36 tablet 全量 connected 套件 **60/60 PASS**（pdig36_tablet_b，1920×1200@240dpi/3GB；设备守卫排除外来 API-15 模拟器后取得；根因与 2560×1600 时序 flake 见 FINAL GATES）
    ；Desktop :app:test 14/14 +
    `--smoke` 16/16（Desktop Core Journey：launch/import/confirm/scenario/plan/complete/verify/backup/restore）；
    Fresh Clone 最终回归（C:\pdig-fresh-020）Android JVM+conformance 91/91+签名 APK+仪器化 60/60、
    Desktop compile/test/smoke 全 PASS。
  - 发布：versionName 0.2.0 / versionCode 200004（NON-PROD 签名 apksigner v2 Verified）；
    artifacts：setup.exe（ecad6055…）、portable.zip（2adc08ed…）、APK（ff13e51b…）、
    SBOM CycloneDX 1.5 151 components、THIRD-PARTY-NOTICES、SHA256SUMS、Manifest、Release Notes。
  - 详情见 `PRODUCT_V0_2_0_RELEASE_MANIFEST.md` / `RELEASE_NOTES_0_2_0.md` / 各审计文档。
- **v0.1.2 质量迭代收口轮（2026-09-24）**：质量 Gate 复证 + 死代码清理 + Windows 0.1.2 打包。
  - 质量 Gate：`node scripts/quality/check-quality.mjs` → **VERDICT PASS exit 0**（2026-09-24T06:56Z），
    10 项计数全 0（UNJUSTIFIED_PRODUCTION_FILE_GT_300 / CRITICAL_COMPLEXITY_VIOLATION / RAW_TODO /
    FORBIDDEN_SUPPRESSION / DEPENDENCY_CYCLE / HARDCODED_SECRET / SENSITIVE_LOGGING /
    UNJUSTIFIED_KOTLIN_ESCAPE / KNOWN_DEAD_CODE / ENGINEERING_GAP 全 = 0）；file-size OK（exempted 3）；
    scope=`android/app,core,conformance,repos` + desktop。EXCEPTIONS.json 复核合法 UTF-8 JSON、reason 无乱码：
    fileSizeOver300 2 条（Migrations.kt=migration、GraphSerialize.kt=schema）、kotlinEscapes 2 条
    （MainActivity lateinit、conformance Main lateinit，均 JUSTIFIED）、secretPattern 2 条
    （SmokeRunner.kt:39、DepmapFileStoreTest.kt:21，fixture 合成口令）。
  - 纯格式轮：121 个 md 经 prettier 规范化，commit `a9c1cab`（纯格式，`git diff -w` 复核无业务语义变化）。
  - 死代码（FIXED）：desktop `io/FileOps.kt` 删除无调用者的 `DesktopFileOps.write`（6 行；Grep 确认
    desktop 全树无 `.write(` 调用者、无实现覆盖），保留 pickOpen/pickSave/readBytes。
  - 回归全绿：core `npm run check` **453 tests / 43 files PASS**、architecture circular=0、
    network gate 0 primitives（130 文件）、secret scan **988 files PASS**、UI gate 30 .uvue PASS；
    conformance fresh SUMMARY（2026-09-24）android **91/91 PASS**（pass=91 fail=0 total=91）；
    `:core:test` **71/71**、`:app:testDebugUnitTest` **9/9**（--rerun-tasks fresh，0 failure）；
    仪器化基线 `TEST-pdig36(AVD)-16-_app-preview.xml` **60/60 PASS**（2026-09-24 11:39）；
    desktop `:app:test` BUILD SUCCESSFUL（27s，0 failure）+ `--smoke` **16/16 PASS**（app-0.1.2.jar）。
  - Android 版本：preview flavor versionCode 200002→**200003**、versionName "0.1.1"→"0.1.2"；
    `assemblePreviewRelease -PpdigNonProdSigning=true` BUILD SUCCESSFUL（1m19s，52 tasks）；
    APK `com.pdig.app.preview` versionCode=200003 versionName=0.1.2 platformBuild API 36；
    apksigner verify v2 scheme Verified（NON-PROD 测试签名，非生产签名）。
  - Android 运行时 smoke：环境修复后 **A5 全流程取得新鲜证据（PASS）**（2026-09-24 晚）：
    （1）根因修复——android-36 系统镜像损坏（`system-images/android-36/google_apis/x86_64` 目录仅剩
    `.installer` 锁文件，kernel-ranchu/system.img 缺失），经 sdkmanager 重装
    `system-images;android-36;google_apis;x86_64`（system.img 4.4GB 就位）后 `pdig36` AVD 恢复可引导
    （~90s）；另确认两个环境特性：模拟器子进程随启动它的 shell 退出即被回收（故一切设备操作须在
    单命令内完成：启动→引导→操作），PATH 中旧 `C:\Android\adb.exe` 1.0.32 与 platform-tools 1.0.41
    冲突（统一前缀 platform-tools 解决）。
    （2）新鲜证据：pdig36(API36) `adb install` preview-release APK **Success**
    （com.pdig.app.preview versionCode=200003 versionName=0.1.2 targetSdk=36；sha256
    5406d9e7…与 Release Manifest 一致）；launch MainActivity 成功、进程存活（pid=3204）、
    topResumedActivity=MainActivity、crash buffer 为空；截图
    `.tmp_audit/android-smoke-v012-pdig36-home.png`（1080×2340）；
    `:app:connectedPreviewDebugAndroidTest` **BUILD SUCCESSFUL**（1m57s）→ TEST XML
    **60/60 PASS（0 failure/0 error/0 skipped，pdig36 AVD 新鲜复跑）**；
    卸载数据（install→uninstall→确认包与数据移除）全 Success、crash buffer 空。
  - Desktop 版本与产物：packageVersion/version/描述字符串 0.1.1→0.1.2；PDIG.exe GUI 启动 20s 无崩溃
    （窗口 1100×720 固定，分辨率覆盖以默认窗口实跑）；Windows 打包：
    NSIS installer `PDIG-0.1.2-windows-x64-setup.exe` 149,537,743 B（sha256
    92baac291afbd8d41da5cfebb3451593458b9afeee3066540b93b0967ff973a6）+ portable zip
    `PDIG-0.1.2-windows-x64-portable.zip` 149,769,364 B
    （fa3a229355f273e1121c534b0243525f2caed9622f624e694beb00a671545b01）；
    SBOM `PDIG-0.1.2-SBOM.cyclonedx.json`（CycloneDX 1.5，151 components，由 jpackage-libs +
    Gradle previewReleaseRuntimeClasspath 依赖树生成）+ THIRD-PARTY-NOTICES.md + SHA256SUMS.txt。
  - 发布物哈希：APK sha256 `5406d9e7edd6f274b5de23752d98451ded94716c88ff049589e4afe6b4716c8e`；
    SBOM `fc5448782262e007a20f050c56043af6b5bfc197d5c2891774e341d7376eada9`；
    NOTICES `7275ec5b40aa5bd659e9938d8fc4491afbcc9ff095d1fa138f25b0e5deaee944`。
    新文件 `RELEASE_NOTES_0_1_2.md`、`PRODUCT_V0_1_2_RELEASE_MANIFEST.md` 已创建。
  - 已知限制：无 Play 生产发布；Android 运行时 smoke 已在本轮修复并取得新鲜证据
    （API36 AVD PASS，见上；真实手机仍为外部 blocker E-1）；无真机/真实数据
    （全合成 fixture）；Harmony/iOS 不在本轮；Windows 未签名（SmartScreen）；
    CI billing E-10（CI_EXTERNAL_BLOCKED）；旧 tag product-v0.1.0/v0.1.1 保留。
- **v0.1.1 质量迭代轮（2026-09-24）**：共享发现引擎 + 桌面验证补全 + 代码卫生。
  - 引擎：`DiscoveryRepository`（:repos）在 `commitImport` 内生成/累计 DiscoveryCandidate /
    RealityDrift（Android/Desktop 共用）；宁可漏报、机器不自动确认、不 bump revision；
    Desktop smoke 与 Android 仪器化证据链全绿（引擎单测 8 条 + smoke 2 步 + androidTest 1 条）。
  - Desktop 验证：默认 1100×720、1280×720、1920×1080、最大化/恢复、最小 420×320、
    键盘 Tab/Shift+Tab/Enter/Escape、高 DPI（120%）缩放全部真实执行，截图+日志证据；
    唯一登记限制：Compose Desktop UIA 暴露有限。
  - 代码卫生：2 处 Kotlin 死条件警告消除；slf4j-nop 静默 sqlite-jdbc 噪音；
    遗留清单 #1（Android 平台绑定结论）与 #3（发现生成）关闭。
  - 版本：Android Preview versionCode 200002 / 0.1.1；Desktop PDIG 0.1.1。

- **v0.1.0 Developer Preview 轮（2026-09-24）**：全仓工程治理复核收尾 + Windows Desktop + Android GitHub Preview
  **已发布**（GitHub Pre-release `product-v0.1.0`，详见 `PRODUCT_V0_1_0_RELEASE_MANIFEST.md`）。
  - 复核结论（本地真实运行）：Quality Gate PASS（10 counter 全 0）；`:conformance:run` 91/91；`:core:test` 71/71；
    `:app:testDebugUnitTest` 9/9；desktop `:app:test` 9/9 + `--smoke` 14/14 步骤 PASS；API36 AVD 仪器化 59/59（0 crash）。
  - 产物：`PDIG-0.1.0-windows-x64-setup.exe` / `-portable.zip`（未签名，SmartScreen 提示如实披露）、
    `PDIG-0.1.0-android-preview.apk`（`com.pdig.app.preview`，versionCode 200001，NON-PROD 测试签名，明确非 Play 版）。
  - `DESKTOP_V0_1_0_SCOPE_ADDENDUM.md` 声明 Desktop 不是 Canonical Truth Source；打包/SBOM 工具入仓
    （`scripts/release/`），可复现。
- Phase: **ANDROID API36 工程全速收口（ANDROID_2026_PRODUCTION_REALITY_CLOSURE）** —— Harmony/iOS **PAUSED**（契约 Boundary）
- 本轮 Gate：**`ANDROID_CANONICAL_FREEZE = PASS`**（基线 tag `v0.3.0-android-canonical-freeze`）+ **`ANDROID_API36_READY = PASS`（工程可验证范围）**
- 本轮新增/更新的文档：`docs/platform/ANDROID_PLATFORM_BASELINE.md`（新建）· `docs/platform/ANDROID_VERSIONING_POLICY.md`（新建）·
  `ANDROID_16_API36_CLOSURE_REPORT.md`（新建）· `ANDROID_PLAY_CONSOLE_READINESS.md`（新建）·
  `ANDROID_STORE_COMPLIANCE_REPORT.md`（新建）· `ANDROID_CLOSED_TEST_PLAN.md`（新建）·
  `ANDROID_REAL_DEVICE_FINAL_REPORT.md`（新建，如实 BLOCKED）· `REAL_DATA_PILOT_0_REPORT.md`（新建，如实未执行）·
  `ANDROID_PRODUCTION_RC_MANIFEST.md`（新建，NON-PROD 签名产物）· `docs/platform/ANDROID_RELEASE_IDENTITY_DECISION.md`（TARGET_SDK→36）·
  `docs/goals/NATIVE_PARITY_MATRIX.md` / `NATIVE_RELEASE_MATRIX.md` / `docs/goals/NATIVE_MIGRATION_STATUS.md`（API36 轮注记）
- Current gate focus: **`ANDROID_PRODUCT_COMPLETE = PASS`** / **`N2_ANDROID_FULL_PARITY = PARTIAL_WITH_REPORT（69/73）`** /
  **`ANDROID_SIGNING_READY = BLOCKED_BY_MISSING_PRODUCTION_KEYSTORE`**（NON-PROD 签名链路已验证，不以 non-prod 冒充）/
  **`ANDROID_REAL_DEVICE_VERIFIED = BLOCKED_BY_MISSING_REAL_DEVICE`**
- This round results（本轮实跑，HEAD `b13f2f7`，**API36 AVD phone + tablet**）：`:core:test` **71/71** ·
  `:app:testDebugUnitTest` **9/9** · `:conformance:run` **91/91** · connectedDebugAndroidTest **59/59 × 2**（phone + tablet）·
  **Core Journey E2E 41/41** · **三场景 E2E 32/32** · assembleDebug / assembleRelease / bundleRelease **SUCCESSFUL** ·
  **NON-PROD signed APK（apksigner v2 verify PASS）+ signed AAB（jarsigner verified）** · crash-scan 0
- **API36 行为 Gate（见 `ANDROID_16_API36_CLOSURE_REPORT.md`）**：`EDGE_TO_EDGE_API36 = PASS` /
  `PREDICTIVE_BACK_API36 = PASS` / `ANDROID16_ADAPTIVE_LAYOUT = PASS` / D-16 **PASS**（无内容压系统栏、无绕过锁）
- **CI**：基准 HEAD `89b653a` push CI 全绿记录仍有效（run 35700579040/35700579087）；
  本轮工程 HEAD（b13f2f7 + 文档 commit）CI 验证见 `git push` 结果与 `docs/platform/ANDROID_CI_EXACT_SHA_POLICY.md`；
  E-10（GitHub 计费/配额）阻塞与否以本轮 push 后 run 为准，如实记录
- Secret/privacy：`check-secrets.mjs` PASS（**896** 文件 0 production secrets）；无新增 INTERNET/analytics/telemetry
- Parity 保持 **69/73**：剩余 4 项逐格确认仍为外部 blocker / 政策项（TalkBack 实机 / production keystore / 最终品牌素材 / R8·minify 未开）
- 外部项（全部真实 BLOCKED，见 `docs/status/BLOCKERS.md`）：applicationId/品牌决策（OPEN）、生产 keystore、真机、真实账单 Pilot-0、
  Play 开发者账号、隐私/支持公网 URL、closed test、E-10 CI 计费
- Global status: **`ALL_DONE = NO`**（剩余项全部为真实 EXTERNAL_BLOCKER）· **`TASK_COMPLETE = YES`（本轮契约完成）**
- 诚实声明：**`ANDROID_GOOGLE_PLAY_RELEASED` 非 PASS**（无 Play 账号/身份验证/付款、无 applicationId 定案、
  无生产 keystore、无真机、无真实数据、closed test 未启动 —— 本轮不宣称上架）
- CURRENT_HEAD: `b13f2f7` + 本轮文档 commit（以 `git rev-parse HEAD` 为准）· CURRENT_BRANCH: `feat/android-production-release`
- NEXT_GATE: 由用户解除外部 Gate（R-1..R-5 / keystore / Play 账号 / 真机 / 账单 / 公网 URL / closed test）后继续
  Play 提交轨；解除后按 `ANDROID_PLAY_CONSOLE_READINESS.md` 顺序执行（Internal → Closed → Production）
- NEXT_COMMAND（下一位 Agent 的第一步）：

  ```bash
  git fetch origin && git rev-parse HEAD && git status --short -uall
  # Android 回归（canonical freeze 后仍应全绿）
  cd android && ./gradlew --no-daemon :core:test :app:testDebugUnitTest :conformance:run
  # 设备：（如 AVD 在线）59 个 androidTest
  # CI 引用必须带 exact-SHA：gh api repos/huangdi97/PDIG-DepMap/actions/runs?event=push（head_sha + run URL + all jobs）
  ```

> 说明：Android 收口轮已按人工批准把 Android 从 CORE_FROZEN 临时解除；本轮完成后保持冻结范围
> （仅发布/外部项可继续），不进入 MVP04 或新业务 Domain。

- NEXT_COMMAND（下一位 Agent 的第一步）：

  ```bash
  git rev-parse HEAD && git status --short -uall
  # Harmony：先跑五道 gate（前四道不需要设备）
  PDIG_DEVECO_HOME="<DEVECO_HOME>" node tools/harmony/check-third-party-hashes.mjs
  PDIG_DEVECO_HOME="<DEVECO_HOME>" node tools/harmony/check-argon2-native-build.mjs
  PDIG_DEVECO_HOME="<DEVECO_HOME>" node tools/harmony/check-compiled-reachability.mjs --build
  # 主机执行面：63/63 运行时无关用例（真实 ArkTS，无设备）→ 期望 PASS
  PDIG_DEVECO_HOME="<DEVECO_HOME>" node tools/harmony/run-conformance-host.mjs
  # 产物符号反查
  PDIG_HARMONY_BUILD_ROOT="C:/Users/Kaiser/pdig-harmony-build" node tools/harmony/probe-abc-symbols.mjs
  # Android（冻结，仅回归）
  cd android && ./gradlew --no-daemon :core:test :conformance:run
  ```

  > 需要 `ohpm install` 先跑过一次（生成 `oh_modules`），否则镜像缺依赖、测试代码编不过。
  > 另：本仓库 `on.push` **不自动触发** CI，需 `gh workflow run CI --ref <branch>` 手动调度。

### Current 只保留这 6 个关注面（其它内容一律属于 Historical / Legacy）

| #   | 关注面                     | 状态                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Native Migration           | 进行中（**Android 已冻结 CORE_FROZEN；N3 Harmony 为唯一活跃主线**）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2   | Android N1 / N2            | **N1 = PASS**，`N2 = PARTIAL_WITH_REPORT` 62/73 —— 见 `ANDROID_N1_N2_FINAL_CLOSURE_REPORT_V2.md`（**冻结，不再推进**）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 3   | Harmony N3                 | **ACTIVE**：`HARMONY_BUILD` = **PASS**（clean assembleHap，含 native）；`HARMONY_MODULE_COMPILED` = **PASS**（A/B/C/D 四判据，**22/22** required 模块，`modules.abc` 243,556 B，0 孤儿）；`HARMONY_CRYPTO` = **COMPILED**（JCS / AAD / AES-256-GCM）；**`HARMONY_DOMAIN` = COMPILED**（11 组纯 ArkTS 全部落地，15 项自检可从产物反查；`RelationRegistry` 按对齐 Android 冻结版的决定**不实现**）；`HARMONY_DEPMAP` = **NATIVE_BUILD_PASS / ON_DEVICE_NOT_RUN**（Argon2 NAPI 全链路已打通：vendored 溯源 + 交叉编译 arm64/x86_64 + 打包进 HAP 且符号表恰好只导出 NAPI 入口）；**`HARMONY_CONFORMANCE_RUNNER` = PASS**（真实 ArkTS runner 已落地并进编译图：`conformance/` 4 模块 2,031 行，`modules.abc` 符号取证齐全；**非 Node 镜像**）；`HARMONY_CONFORMANCE` = **NOT_RUN**（runner 已就绪但**无运行时，一次都没执行**，**执行计数仍 pass=0**，不得记 PASS —— 见 `HARMONY_N3_CONFORMANCE_REPORT.md` §0.2）；`HARMONY_ARKUI` = PARTIAL_WITH_REPORT；`HARMONY_RUNTIME_E2E` = **RUNTIME_NOT_RUN**（无模拟器镜像，见 `HARMONY_RUNTIME_ENVIRONMENT_AUDIT.md`）—— 见 `HARMONY_N3_IMPLEMENTATION_STATUS.md` / `HARMONY_ARGON2_INTEGRATION_REPORT.md` |
| 4   | iOS N4                     | `BLOCKED_BY_MACOS`（真实外部 blocker，不是工程缺口）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 5   | Cross-platform Conformance | Android **91/91**（本轮实跑 + **CI 远真复验**双证）；Harmony **设备侧 NOT_RUN（0 执行 / 91）**，但**主机执行面 `HARMONY_CONFORMANCE_HOST = PASS`：63/63 运行时无关用例在真实 ArkTS 下逐字节复现**（另有 `HARMONY_DOMAIN_HOST` = PASS 15/15）；其余 **28 全部 blockedByRuntime，0 notImplemented**；timeline ×3 的 fixture 欠定见报告 §7.5.1；**LC-003 `bound_to` 已裁决为 Canonical correction：三端判定一致（均为 registry 查找，非各自 wire 枚举），`bound_to → reject` 早已由既有 2 条 fixture 永久固化，用例总数维持 91**（见 `LEGACY_BEHAVIOR_CORRECTIONS.md` §LC-003、报告 §7.8 —— 该节原文曾误报为跨端差异，已撤回）；iOS 无报告                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 6   | Legacy Cutover             | **NOT_STARTED**（Cutover 条件未满足）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### 当前真实外部 blocker（只有这些）

见 `docs/status/BLOCKERS.md`：

- **B3** 无 macOS / Xcode → iOS 无法编译验证（N4）
- **B4** 无生产 release keystore → `ANDROID_PRODUCTION_RELEASE_READY = BLOCKED_BY_PRODUCTION_SIGNING`
- **B5 / B6 / B7 / B11 / B12 / B12b / B14–B17** 商店账号、正式包名、隐私政策 URL、品牌与素材
- **B13** 真实账单（仅 REAL_DATA Gate 需要）
- **B18** 真实设备（当前只有 AVD）
- **B19** 是否需要真实数据验证的决策
- **B23** 本机沙箱限制（clean clone 闭环 / 破坏性 `npm ci`）

### 已从 Current blocker 列表移除（不再阻断当前路线）

- **B10 / DCloud 账号**、**B1 / B2（uni-app x 产品级产物）**：
  只阻断 **LEGACY uni-app x 路线**的产品级打包。Production 已退出该路线，
  `DCloud = 0 target`，因此它们**不再出现在 Next / Current Gate 里**。
- **B20 / B21 / B22**：这是 **LEGACY UTS 路线**的桥接缺口
  （账单解析桥接 / `.depmap` 加解密桥接 / 设备端 Impact 镜像）。
  原生 Android 已各自具备**真实实现 + 设备内证据**（见 `ANDROID_REMAINING_7_AUDIT.md`、
  `ANDROID_CORE_USER_JOURNEY_E2E_REPORT.md`），**对新路线不构成 blocker**。
  旧记录完整保留在下方 Historical / Legacy 区，不删除。

---

## HISTORICAL / LEGACY（不再代表当前 Production 路线）

> 本节及以下全部内容描述的是 **uni-app x / UTS / DCloud 路线**（2026-09-15 之前）。
> 其结论对旧实现仍然有效，**但不再是产品未来**，也不再出现在 Current 区。
> 保留原因：Legacy 实现仍在仓库中充当 **BEHAVIOR ORACLE**
> （见 `LEGACY_REFERENCE_MANIFEST.md`、`LEGACY_BEHAVIOR_CORRECTIONS.md`），
> 在 Cutover 条件满足前**绝不删除**。

### 已过期的 Current 叙述（2026-09-18 归档，内容原样保留不改写）

以下三段曾经出现在 Current 区，**现已不再成立**。归档而非删除，
是为了让「当时据何判断」可追溯 —— 这也是本项目对 absence ≠ nonexistence 的一贯处理方式。

1. **「N3_HARMONY_FULL_PARITY = NOT_STARTED（HARMONY_BUILD = PASS，其余多未开工/阻塞）」**
   —— 过期。实际：N3 已是唯一活跃主线，`HARMONY_BUILD` = PASS，
   `HARMONY_MODULE_COMPILED` = PASS（A/B/C/D 四判据），
   Argon2 NAPI 全链路打通并已打包进 HAP。见 `HARMONY_N3_IMPLEMENTATION_STATUS.md`。

2. **「NEXT_GATE: N3_HARMONY_FULL_PARITY —— 未开工；只有在 N1 / N2 双双 PASS
   且人工 Final Acceptance 通过之后才进入」**
   —— 过期。该前置条件已被实际推进覆盖：N3 工作自 2026-09-18 起持续进行，
   并未等待 N1/N2 的 Final Acceptance。Android 侧现为 **CORE_FROZEN / MAINTENANCE_ONLY**，
   N2 保持 62/73 不再推进；N3 不以其为前置。

3. **「本轮已按 stop condition 停止：D-16 关闭 + 全回归 + parity 重算 + Git 收口均已完成，
   **不进入 Harmony N3 / iOS N4 / MVP04**，等待人工 Final Acceptance」**
   —— 过期。D-16 关闭与全回归确已完成，但「不进入 Harmony N3」这一约束在后续轮次
   已被解除，N3 现为活跃工作。**iOS N4 与 MVP04 的禁止仍然有效。**

### LEGACY 接力轮（2026-09-15）做了什么

1. **恢复现场并保全前序工作（最重要）**：进入时工作区**不 clean** —— 上一轮
   PLATFORM BRINGUP 的**全部**产物（源码改动 + 23 份文档 + AAR）都在工作区、**零提交**。
   逐文件判读后按 11 个逻辑提交全部入库（用 plumbing 建链，见下「Git 故障」）。
2. **独立复验，不采信旧报告**：逐项复算产物哈希、重跑门禁、重跑 Android 构建、复查环境。
3. **推翻 B10 的旧定性**：`cli pack` 是 DCloud 官方定义、支持 uni-app x 的打包命令；
   真正闸门是**账号**。旧结论「CLI 无 build 命令 ⇒ 只能靠 GUI」**不成立**（`docs/status/BLOCKERS.md` B10 已改）。
4. **UTS 层首次获得真实编译证据**：发现 UTS 编译器公开在 npm 上，实测 **15/15** 通过
   （5 插件 × Android→Kotlin / iOS→Swift / HarmonyOS→ArkTS），并**因此查出并修复 2 个
   iOS UTS 语法错误**（`do { try } catch` 非法 + `DepmapSchemaV1.shared` 不存在）。新增门禁
   `npm run check:uts`。
5. **修掉上一轮登记的欠账 T-1**：不变量测试的临时目录泄漏（`rmSync`），实测 delta = 0。
6. **修掉本轮开始时发现的真实回归**：7 份平台文档未过 `format:docs:check`（`npm run check` 原本失败）。
7. **修正过期数据**：`docs/ANDROID_BUILD_REPORT.md`（已移除）的 AAR 字节数/class 数（44,147→72,376、23→37）。

### 本轮 quality state（实跑）

- `npm run check` → **EXIT=0**
  - format:check PASS；format:docs:check PASS；lint PASS；typecheck PASS
  - **453 passed / 453（43 文件）**
  - architecture PASS（48 files，circular 0）；network PASS（0 原语）；secrets PASS（0）
  - UI 静态门 PASS（30 `.uvue`，24 pages，5 components，34 色）
- `npm run check:uts` → **15/15 compiled, PASS**（本轮新增；未装编译器时 SKIPPED + exit 0）
- `npm run check:invariants` → **18 passed**，`%TEMP%/depmap-inv-*` 泄漏 **delta = 0**（T-1 修复验证）
- **Android 原生构建复现**：`assembleDebug assembleRelease collectArtifacts --rerun-tasks`
  → `BUILD SUCCESSFUL in 7m 50s`，`49 actionable tasks: 49 executed`（无 FROM-CACHE）
  → AAR 字节数与 SHA-256 与 `RELEASE_CANDIDATE_MANIFEST.md` **逐字节一致**
- **HarmonyOS 原生构建复现**：见「本轮 Platform 复现」小节（本轮以 Python 复刻 `build.sh`
  的 ASCII 镜像流程，因为本环境 bash 缺失 `dirname/grep/mkdir/tar/cp`）

### 本轮 Platform 复现（实测口径）

| 平台     | 命令（可直接复制）                                                                                                                                                                                                        | 结果                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Core     | `cd core && npm run check`                                                                                                                                                                                                | EXIT=0（453/453）                                         |
| UTS 三端 | `cd core && npm run check:uts`                                                                                                                                                                                            | 15/15 PASS                                                |
| Android  | `cd platforms/android && JAVA_HOME="<ANDROID_STUDIO_HOME>/jbr" ANDROID_HOME="<ANDROID_SDK_ROOT>" "<GRADLE_HOME>/bin/gradle.bat" --no-daemon assembleDebug assembleRelease collectArtifacts --rerun-tasks --console=plain` | BUILD SUCCESSFUL in 7m 50s；AAR 逐字节复现                |
| Harmony  | 见 `docs/HARMONY_RELEASE_RUNBOOK.md`；本环境需用 Python 复刻 ASCII 镜像（`build.sh` 依赖 bash 工具）                                                                                                                      | 见 `docs/HISTORY.md`（原 Harmony 构建报告）+ 本轮复现记录 |
| iOS      | 不可执行（非 macOS）                                                                                                                                                                                                      | `IOS_TOOLCHAIN_READY = BLOCKED (B3)`                      |

### Git 故障与规避（本工作区特有，务必先读）

`git commit` / `git update-ref` 在本工作区**会成功创建对象但无法推进 HEAD**：`.git/refs/heads/**`
的 loose ref 被外部进程回收，`git update-ref` 返回 0 却不变更 HEAD。实测连续两次 `git commit`
产生的提交**父节点都是基线**，即提交之间不成链。

**规避方式（本轮使用，未用任何被禁止命令）**：

```
git add <paths> && git write-tree
git commit-tree <tree> -p <parent> -m "<msg>"     # 显式建链
# 然后写 .git/packed-refs（packed-refs 稳定；loose ref 被删也不影响 HEAD 解析）
```

每次提交后必须校验 `git rev-parse HEAD` 与 `git status --short -uall`。
**禁止**：`git reset --hard`、`git clean -fd`、`git checkout .`、`git restore .`、force push。

### 本轮 Git 收口

- **前序零提交工作已全部入库**：19 个已跟踪文件 + 52 项未跟踪内容 → 11 个逻辑提交
  （gitignore / Android 原生 / UTS 桥接 / HarmonyOS 骨架 / iOS 修复 / 占位资产 / AAR 产物 /
  平台文档 / 收口报告 / 文档格式回归修复 / 本轮 UTS+交接文档）
- `git status --short -uall` = **0 行**；`git diff --check` = PASS
- **未 push**（用户未授权）；**未创建 RC tag**（三端均无产品级可安装包，打 RC 标会造成误读）
- `.tmp_audit/`（前序会话的临时工具与探测输出）已加入 `.gitignore`，**保留在磁盘**供复用

### 本轮未提交 / 未做（诚实清单）

- 未安装 HBuilderX 的打包插件、未登录 DCloud 账号（§110：账号登录属真正的用户交互闸门）
- 未下载 Android system-image（约 1.5 GB；即使装上 AVD 可启动，**仍无 APK**，B10 未解则无意义）
- 未删除 `%TEMP%` 中 2498 个历史 `depmap-inv-*` 残留目录（批量删除违反本环境 safe-delete 纪律；
  T-1 已修复，后续不再增长）
- 未实现 iOS `DepmapContainerV1.swift`（G-1，需 macOS 才能验证，写不可编译的加密实现风险过高；
  已写入 `docs/IOS_RELEASE_HANDOFF.md` 作为 Mac 侧首要待办）

## Platform Matrix（本轮口径）

| Platform               | IMPLEMENTED | STATIC_AUDITED    | COMPILED                 | TESTED     | DEVICE_VERIFIED | STORE_READY |
| ---------------------- | ----------- | ----------------- | ------------------------ | ---------- | --------------- | ----------- |
| Core（Node 22）        | YES         | YES               | YES                      | YES（453） | N/A             | N/A         |
| UTS（5 插件 × 3 平台） | YES         | YES               | **YES（15/15，降级层）** | N/A        | N/A             | N/A         |
| UI（uni-app x，24 页） | YES         | YES（9 类静态门） | **NO（B10）**            | —          | NO              | NO          |
| Android（原生核心）    | YES         | YES               | **YES（AAR，可复现）**   | YES（8/8） | NO              | NO          |
| Android（产品包）      | YES（源码） | YES               | **NO（B10）**            | NO         | NO              | NO          |
| HarmonyOS（原生验证）  | YES         | YES               | **YES（HAP，ArkTS）**    | NO         | NO              | NO          |
| HarmonyOS（产品包）    | YES（源码） | YES               | **NO（B10）**            | NO         | NO              | NO          |
| iOS（原生）            | YES         | YES               | **NO（B3，非 macOS）**   | NO         | NO              | NO          |

## Current failures

**无失败测试。** 未执行项全部是外部闸门（B10 账号 / B3 macOS / B18·B24 设备 / B4·B7·B8·B9 签名 /
B5·B6 商店账号）或 Real Data（NOT_RUN），**不虚报、也不为凑数降门禁**。

## External blockers

见 `docs/status/BLOCKERS.md`（B10 已按本轮实测重写为 AUTH 类）与 `STORE_EXTERNAL_BLOCKERS.md`：

- 阻断产品级构建：**B10（DCloud 账号）**、B1（keystore）、B2（AGC 签名）
- 阻断真机：**B18 / B24（无设备；现有 AVD 缺 system image）**
- 阻断 iOS：B3（macOS）、B8/B9（Apple 账号与证书）
- 阻断商店：B5/B6/B11/B12/B12b/B14–B17
- 环境：B23（沙箱拦截 clean clone / 破坏性 `npm ci`）
- 工程缺口（非用户可解）：B20（账单解析桥接）、B21（`.depmap` 加解密桥接）、B22（设备端 Impact 镜像）

## Next

1. **解除 B10**（唯一能同时解锁 Android/Harmony 产品级产物与 UI 编译的闸门）：
   `cli open` → `cli user login` → `cli project open --path "<repo>\app"` →
   `cli pack --project app --platform android --android.packagename <正式包名> --android.androidpacktype 1`
   （或 GUI「发行 → 原生App-云打包」）。首次需在 DCloud 后台换取正式 appid
   （当前 `app/manifest.json` 是离线占位 `__UNI__DEPMAP01`）。
2. **B24**：接真机，或在 SDK Manager 安装
   `system-images;android-35;google_apis_playstore;x86_64` 让现有 AVD `Medium_Phone_API_35` 可启动。
3. **B4**：生成 release keystore（放 `signing/`，已 gitignore），配置 Gradle signingConfig。
4. **iOS（不依赖账号，可并行）**：补 `platforms/ios/swift/DepmapContainerV1.swift`（G-1）、
   把 SQLCipher 接入 SPM（G-2）、把 `XCTSkip` 换成真实断言（G-3）；按 `docs/IOS_RELEASE_HANDOFF.md` 执行。
5. **B13**：真实账单双 Gate（`validate-real-bill.ts` 就绪；Real Data 保持 NOT_RUN）。

**进入 MVP04 的前提**：至少一台真实设备完整 E2E PASS + 产品级 Build artifact PASS +
Backup/Restore PASS + UI device QA PASS + Release blockers 清晰。**当前均未满足。**

---

## 历史：PLATFORM BRINGUP（2026-09-15，成果零提交，本轮已入库）

- Android 原生核心真实编译：AAR 产出，黄金向量 8/8 PASS；修复 D-1..D-10（含 2 个 P0：
  跨端 Base64 契约破裂、容器解析字段冲突使 Android **无法解密任何容器**）。
- HarmonyOS：原工程只有 3 文件且 `app.json5` 缺 Stage 模型 `"app"` 顶层键，
  **从未被 hvigor 解析过**；补齐 9/9 骨架后 `BUILD SUCCESSFUL`，产出 HAP（ArkTS 字节码）。
- UI：修复 3 类「首次编译必炸」的 UTS 缺陷（R-1 文件被截断、R-2 引用不存在的模块、
  R-3 UTS 调 Kotlin `suspend fun`），新增 Kotlin 侧回调桥接 `UtsSecurityBridge`。
- iOS：修 `Package.swift` 空 target（`exclude` 导致无源文件）与 `LAPolicy()` 实例化错误。
- 生成 `PLATFORM_BRINGUP_PRE_AUDIT.md` / `PLATFORM_RELEASE_MATRIX.md` /
  `PRODUCTION_RUNTIME_UI_AUDIT.md` / `RELEASE_CANDIDATE_MANIFEST.md` +
  `docs/ANDROID_*`（4 份）+ `docs/HARMONY_*`（3 份）+ `docs/IOS_RELEASE_HANDOFF.md`。

## 历史：FINAL PRODUCTION CLOSURE V1（2026-09-14）

- 新增 docs 格式门禁（`.prettierrc.json` + `format:docs`）；删 3 个死导出；18 处 `obj`→`record`；
  `.gitignore` 补 Gradle/Android 本地状态。
- B1/B2 旧前提（「无 JDK / 无 SDK / 无 DevEco」）被实测推翻并按实测重写。
- 登记 T-1（不变量测试临时目录泄漏）→ **本轮已修**。

## 历史：Production RC V1（2026-09-13）

- UI 产品化：新增 Application Service（唯一数据边界）+ 纯规则层；修复 12 页直连 SQLite、
  4 页复算领域逻辑、`drift.uvue` 裸 SQL 手动 bump revision；新增 5 个 `dp-*` 组件与设计 token；
  17 页重写 + 7 页新增（共 24 页）；新增 tabBar 一级导航；去假功能；新增手动声明支付关系；
  修复 4 处依赖方向错误；`check-ui.mjs` 从 0 → 9 类。
- 质量：`check:full` FINAL_EXIT=0；453/453；覆盖率 93.74/82.2/94.28；Stryker 重跑与基线一致。

## 历史：MVP03 FINAL FREEZE（2026-09-13，tag v0.3.0-mvp03）

- P0 修复：PlanReadiness 废除减法，改由 `PlanAction.resolvesImpactKeys[]` 显式 resolution。
- 冻结补测：FR-GR-012 revision property、4 状态机非法迁移负向、rebase 原子性、10k Timeline smoke。
- Targeted mutation 10/10 KILLED，0 critical survived（PARTIAL_WITH_REPORT）。
- 实测：453/453（43 文件）；stability ×3 + focused ×10 全绿。

## 历史：MVP03 交付 Gate 级结论

| Gate                                                       | 结果         |
| ---------------------------------------------------------- | ------------ |
| A Graph Revision（GR-001..012，同事务 bump）               | PASS         |
| B ChangePlan Rebase（PRB-001..011）                        | PASS         |
| C PlanReadiness（三值纯规则，无 confidence/absence 通道）  | PASS         |
| D ScenarioCoverage（四级 + 可解释）                        | PASS         |
| E RealityDrift（RD-001..010，absence 永不触发）            | PASS         |
| F DiscoveryCandidate（不进 Impact / 不 bump revision）     | PASS         |
| G ScenarioTemplate（3 active + planned gate + 政策）       | PASS         |
| H Timeline（确定性投影，可溯源）                           | PASS         |
| I Verification（done ≠ verified，两段式）                  | PASS         |
| J Migration v2→v3（MIG3-001..006）                         | PASS         |
| K depmap compat（golden 不变；payload v3 + v1/v2 migrate） | PASS         |
| L/M/N 回归（MVP01/MVP02/Baseline）                         | PASS         |
| O Security/Privacy（新对象只存引用/ID）                    | PASS         |
| P UI（24 页源码级；UTS 三端已编译；页面编译 BLOCKED B10）  | PASS（静态） |
| Q Documentation                                            | PASS         |

## 产品可用性（诚实口径，未变）

| 能力                                      | 状态                             |
| ----------------------------------------- | -------------------------------- |
| 手动建立对象（卡 / 账户 / 服务）          | **可用**                         |
| 手动声明支付关系（含 required / unknown） | **可用**                         |
| 影响模拟（选中卡 → 受影响下游）           | **可用**                         |
| 创建变更计划 + 计划内影响清单 + 动作/验证 | **可用**（保守口径）             |
| 时间轴 / 待确认项 / 数据来源 / 数据清空   | **可用**                         |
| 账单导入                                  | **不可用**（B20；UI 已如实标注） |
| 加密备份导出 / 恢复                       | **不可用**（B21；UI 已如实标注） |

> 当前构建**在解除 B10 后可以真实安装并真实使用**（不依赖导入即可完成主流程），
> 但覆盖范围小于 MVP01 完整设计。这是 B20/B21 的直接后果，不做粉饰。

## 仓库运维注意（重要）

分支 loose ref（`.git/refs/heads/<branch>/`）在本工作区会被外部进程反复删除，
且 `git commit` 无法推进 HEAD。**规避：用 `commit-tree` 建链并把分支写进 `.git/packed-refs`。**
若出现 "branch has no commits"，从 reflog 取哈希后重写 packed-refs；
**不要**执行 `git reset --hard` / `git clean`。

---

## 本轮：PDIG NATIVE MIGRATION — 阶段 N0 完成 + N1 领域层（2026-09-15）

### 决策

用户最终决策：**彻底退出 uni-app x / UTS / DCloud**，切换为
Android(Kotlin/Compose) / iOS(Swift/SwiftUI) / HarmonyOS(ArkTS/ArkUI) 三端原生。
旧实现保留为 `LEGACY_REFERENCE / BEHAVIOR_ORACLE`，**未删除**。

### 本轮实测（本机，非声称）

| 项                    | 命令                                            | 结果                          |
| --------------------- | ----------------------------------------------- | ----------------------------- |
| Legacy oracle 基线    | `cd core && npm test`                           | **43 files / 453 tests PASS** |
| Codegen Gate          | `node tools/codegen/generate.mjs --check`       | **PASS**（3 端 generated）    |
| Oracle 自检           | `core/scripts/generate-conformance.ts --verify` | **PASS（64 用例逐字节复现）** |
| Android 领域层编译    | `gradle :core:compileKotlin`                    | **BUILD SUCCESSFUL**          |
| Android Conformance   | `gradle :conformance:run --args="<repo>"`       | **pass=64 fail=0**            |
| 跨端 Conformance Gate | `node tools/conformance/run.mjs`                | **VERDICT: PASS**             |

### 本轮产出（新增）

**Canonical Spec（`spec/`）**

- `README.md`、`domain/domain.json`（机器可读）、`domain/entities.md`、
  `domain/invariants.md`
- `schema/logical-schema.json`、`schema/persistence-contract.md`
- `state-machines/change-plan.json` + `state-machines.json`（7 台状态机）
- `errors/error-codes.json`
- `security/depmap-container-v1.json`（含 Golden Vector + UTF-8 + JCS 向量）、
  `security/security-policy.md`
- `ui/design-tokens.json`、`ui/copy-zh.json`
- `migration/migration-spec.md`

**Fixtures / Conformance**

- `fixtures/`：64 个平台中立用例（impact 13 / readiness 16 / coverage 6 /
  relations 18 / depmap 3 / jcs 1 / scenario 1 / migration 1 / state-machine 5）
- `fixtures/import/`：28 个原始输入（CSV/OFX/QFX）三端共用
- `conformance/CONFORMANCE_MANIFEST.json`（含 sha256 与 oracle 提交）
- `tools/conformance/run.mjs`：统一 Gate（codegen → 完整性 → oracle → 三端报告）

**Codegen**

- `tools/codegen/generate.mjs` → 三端 `generated/CanonicalEnums.{kt,swift,ets}`

**Android（新工程 `android/`，非旧 `platforms/android`）**

- `core`：domain / impact / plan / scenario / statemachine / schema / json（纯 Kotlin JVM）
- `core/.../crypto`：JCS + `DepmapContainer`（BouncyCastle Argon2id + JDK JCE）
- `conformance`：读取 fixtures → 产出 `conformance/reports/android.json`

**Legacy 冻结与控制文件**

- `LEGACY_REFERENCE_MANIFEST.md`、`legacy/README.md`、
  `LEGACY_BEHAVIOR_CORRECTIONS.md`（6 条，含 **2 条真实功能性缺陷**）
- tag `v0.3.0-uniapp-reference` → `7bc0ed3`
- `docs/goals/GOAL_PDIG_NATIVE_MIGRATION.md`、`docs/goals/NATIVE_MIGRATION_STATUS.md`、
  `NATIVE_MIGRATION_ACCEPTANCE.md`、`docs/goals/NATIVE_PARITY_MATRIX.md`、
  `docs/HISTORY.md`（原 Conformance 矩阵与 Release 矩阵，已移除）、`docs/ADR_NATIVE_MIGRATION.md`、
  `docs/HISTORY.md`（原外部 blocker 登记表，已移除）、`docs/ADR_NATIVE_MIGRATION.md`

### 本轮发现并**修复**的真实缺陷

| 编号   | 缺陷                                                                      | 处置                                   |
| ------ | ------------------------------------------------------------------------- | -------------------------------------- |
| LC-001 | `csv-utf8-bom.csv` 实际不含 BOM（该测试路径从未真正覆盖）                 | 记录；Native fixture 另用真实 BOM 文件 |
| LC-002 | `csv-missing-required-column.csv` 并未缺失必需列（命名误导）              | 记录                                   |
| LC-003 | legacy UI 暴露 runtime registry 不承认的 `bound_to`（用户可选到会被拒绝） | **Canonical Spec 锁定 2 值**           |
| LC-004 | `relationLabel` 含不存在的 `wallet_binding`                               | 记录                                   |
| LC-005 | readiness 文案两处不一致                                                  | 以 `copy-zh.json` 为准                 |
| FIX-6  | golden fixture 的 wrongPasswordOutcome 误用正确口令                       | **已修**（错误口令 + 增补篡改场景）    |
| FIX-7  | JCS reject case 含 NaN（JSON 无法表达，必然假失败）                       | **已修**（移除）                       |
| FIX-8  | conformance harness 从 manifest 读 expected（manifest 不含）              | **已修**（改读 fixture 本体）          |

### 未做（诚实清单）

- Android：**持久化 / Keystore / Biometric / Compose UI / APK** 全部未开始
- HarmonyOS：**仅 codegen 产物**，Domain/UI/Crypto 未开始
- iOS：**仅 codegen 产物**，build = `BLOCKED_BY_MACOS`
- Timeline / Migration / Parser / Backup-Restore 的 Conformance fixture **尚未建立**
- Production 仍依赖 DCloud/UTS/uni-app（未 Cutover，符合计划）

### Next

见 `docs/goals/NATIVE_MIGRATION_STATUS.md` § NEXT。

---

## 本轮：ANDROID N1 / N2 RUNTIME CLOSURE（2026-09-15）

### 定位

本轮**不是功能轮**。目标只有一个：用**真实运行时证据**判断 Android N1 / N2 能否 PASS，
并把上一轮遗留的「构建链依赖本机绝对路径」永久收口。

用户明确约束：**不进入 Harmony N3，不进入 MVP04，不新增业务 Domain，不重设计 UI。**

### 1. 构建链（本轮最大的隐性 blocker）

| 项                            | 发现                                                                                                                                                    | 处置                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Gradle Wrapper                | `android/` **完全没有** `gradlew` / `gradlew.bat` / `gradle-wrapper.jar` / `gradle-wrapper.properties`；构建只靠绝对路径 `<GRADLE_HOME>/bin/gradle.bat` | 生成标准 Wrapper（Gradle 8.9，官方 `distributionUrl`），已提交 `68f506c`                         |
| `android/local.properties`    | 含机器 SDK 路径                                                                                                                                         | 保持 gitignore（`.gitignore:86`），**未提交**（已用 `git ls-files --error-unmatch` 验证 exit=1） |
| `:conformance:run` 默认仓库根 | `rootProject.dir("../..")` 算错一级 → `<repo_parent>` → `FATAL: <repo_parent>/conformance\CONFORMANCE_MANIFEST.json not found`                          | 改为 `dir("..")`                                                                                 |
| JVM 代理                      | JVM 不读 `HTTP_PROXY` 环境变量，Wrapper 自举下载报 `Connection refused`                                                                                 | 用 `GRADLE_OPTS="-Dhttp.proxyHost=… -Dhttps.proxyPort=…"`（端口 10808 可通）                     |

`gradlew clean` / `assembleDebug` / `assembleDebugAndroidTest` / `:conformance:run` 全部 **BUILD SUCCESSFUL**。

### 2. 运行时实测（本机 AVD，非声称）

| 项                  | 命令                                                   | 结果                                                  |
| ------------------- | ------------------------------------------------------ | ----------------------------------------------------- |
| Conformance         | `./gradlew --no-daemon :conformance:run`               | **pass=91 fail=0 notImplemented=0 total=91**          |
| 设备内 androidTest  | `./gradlew --no-daemon :app:connectedDebugAndroidTest` | **19 / 19 PASS**（0 skipped / 0 failed）              |
| `:core` 纯 JVM 单测 | `./gradlew :core:test`                                 | **NO-SOURCE（0 个）** —— 记为真实欠账，不粉饰         |
| 真机 E2E            | `local_private/e2e_drive.py`（串行单次干净运行）       | 13 类步骤 PASS；业务写入链路等 NOT_RUN                |
| 性能 smoke          | `PerfSmokeEvidenceTest`                                | `csvRowsParsed=10000`、`csvParseErrors=0`，强断言通过 |
| logcat 隐私扫描     | PID/UID 归属扫描                                       | `appLines=44`，6 类敏感关键字命中 **全 0**            |

产物：`app-debug.apk` 36,794,370 B（SHA-256 `d84d8900…30879`）；
`app-release.aab` 20,734,935 B（SHA-256 `f10cc60d…0f76c`，**未签名**）。

### 3. 本轮修掉的真实缺陷（8 项）

| #   | 类别         | 缺陷                                                               | 修复                                                     |
| --- | ------------ | ------------------------------------------------------------------ | -------------------------------------------------------- |
| 1   | 构建链       | `android/` 完全没有 Gradle Wrapper                                 | 生成标准 Wrapper（Gradle 8.9）                           |
| 2   | 构建链       | conformance 默认仓库根算错一级                                     | `../..` → `..`                                           |
| 3   | 运行时       | SQLCipher native 库未加载 → `UnsatisfiedLinkError`                 | `System.loadLibrary("sqlcipher")`                        |
| 4   | 运行时       | Cursor 惰性视图越界 → `CursorIndexOutOfBoundsException`            | 改用 `MaterializedRow`                                   |
| 5   | 运行时       | 查询不存在的列 `criticality` → `SQLiteException`                   | 从 `acceptProposal` 的 SELECT 中移除                     |
| 6   | **取证方法** | 性能 smoke 数据**无效**（`csvRowsParsed=0`）                       | 修正 `dateFormats` + 强断言 `assertEquals(10_000, rows)` |
| 7   | **取证方法** | logcat 扫描把 Launcher3 的 `password:false` 系统字段误判为应用泄露 | 改 PID/UID 归属扫描                                      |
| 8   | 运行时       | 单进程跑 19 个 androidTest 被 OOM kill（signal 9）                 | 按类分批 + 类间 `pm clear` / `logcat -c`                 |

> 第 6、7 项尤其值得记住：**上一轮报出的性能数字和"日志泄露"结论都是假的**，
> 一个因为数据根本没解析进去，一个因为扫了别人的日志。旧数字已作废。

### 4. 三个判定（分别回答，不混为一谈）

| 判定                               | 结果                              | 一句话理由                                                                                                             |
| ---------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `N1_ANDROID_VERTICAL_SLICE`        | **PARTIAL_WITH_REPORT**           | 分层证据很硬（91 + 19 全绿），但核心链路 import→proposal→reality→impact→changeplan→verification **设备级一次都没跑通** |
| `N2_ANDROID_FULL_PARITY`           | **PARTIAL_WITH_REPORT**           | **58 / 62**；截图保护 / App Lock / Biometric 属于"只有实现没有运行时证据"                                              |
| `ANDROID_PRODUCTION_RELEASE_READY` | **BLOCKED_BY_PRODUCTION_SIGNING** | 缺生产 keystore；且非生产签名流水线本轮**未生效**（产物与未签名版同 SHA-256）                                          |

**最终：判定 B —— 不进入 Harmony N3。**

### 5. 本轮报告（7 份，全部新写）

`ANDROID_BUILD_REPRODUCIBILITY_REPORT.md`、`ANDROID_PERFORMANCE_SMOKE_REPORT.md`、
`ANDROID_RUNTIME_E2E_REPORT.md`、`ANDROID_SECURITY_RUNTIME_AUDIT.md`、
`ANDROID_REMAINING_7_AUDIT.md`、`ANDROID_STORE_METADATA.md`、
`ANDROID_N1_N2_FINAL_CLOSURE_REPORT.md`

### 6. 本轮状态文档更新

- `docs/goals/NATIVE_MIGRATION_STATUS.md`：55/62 → **58/62**；N1 由 PASS **降级**为 PARTIAL_WITH_REPORT；可复现命令改用 `./gradlew`
- `docs/goals/NATIVE_PARITY_MATRIX.md`：截图保护 / 设备 E2E / 性能 smoke / 无障碍 / Store metadata / Release 签名 逐格更新；新增 `PARTIAL` 标注口径声明
- 原 Conformance 矩阵（已移除，见 `docs/HISTORY.md`）：用例总数 **64 → 91**（早期版本漏统计 Parser 22 / Timeline 3 / Migration-Backup 2），Android 91 PASS

### 7. 本轮 Git 收口

- 提交 `68f506c`：`android/gradlew`、`android/gradlew.bat`、
  `android/gradle/wrapper/gradle-wrapper.jar`、`android/gradle/wrapper/gradle-wrapper.properties`
  —— **仅这 4 个路径**，工作树中其余未提交内容**未动**。
- **⚠ 本轮复现了本工作区的既有 Git 故障**：`git commit` 成功创建了对象 `68f506c`
  并返回 0，但 **HEAD 未推进**（`git rev-parse HEAD` 仍是 `7bc0ed3`），
  4 个文件只停留在 index（`A`）。
  **处置**：沿用既有规避方式——确认 `68f506c` 的 parent 确为 `7bc0ed3`、tree 正确后，
  直接改写 `.git/packed-refs` 中 `refs/heads/feat/mvp03-living-graph` 的指向。
  复核：`git rev-parse --short HEAD` = `68f506c`，`git ls-files` 能列出全部 4 个 wrapper 文件。
  **下次提交后务必复查 HEAD，不要只看 `git commit` 的返回码。**
- **未 push**（用户未授权）。

### 8. 本轮自我纠偏（必须记录）

上一轮曾出现**循环检测**：反复读取同一个临时结果文件（`_adb.txt` / `_st.txt`）导致上下文空转。
本轮改为**每次产出唯一结果文件 + 直接捕获 stdout**，未再发生。
另有一次 E2E 因**两个驱动实例并发**而污染结果（首页标记为空、crashes=2），
已改为串行单次运行后取得干净结果集。

### 9. Next（仅清 blocker，不做新功能）

见 `docs/goals/NATIVE_MIGRATION_STATUS.md` § NEXT（P0：打通应用层写入路径 + 给 `:core` 补 JVM 单测）。
**P0 关闭前不进入 Harmony N3。**

---

## 2026-09-16 Android P0 Runtime Closure（实跑结果）

被测 APK：`app-debug.apk`，SHA256
`bf378ec6678f04bf988921528b73ab879d9381a418d3a094ece2e60490305ff1`（36,887,249 B）。
设备：`emulator-5554`（API 34）。

### P0-1 真机 E2E —— 21/21 PASS，App 崩溃 0

`local_private/core_journey_e2e_v2.py`，证据 `local_private/e2e/core-journey-v2-20260916-172044.*`。
J1 全新安装 → J2 导入（SAF 选真实 CSV）→ J3 候选 → J4 确认 Reality → J5 标记必需 + 影响面
（必须处理（2））→ J6 变更计划 → J7 done → J8 verified → J9 进程死亡后数据仍在
（共 5 个对象）→ J10 导出 .depmap + 错误密码恢复被拒。
报告：`ANDROID_CORE_USER_JOURNEY_E2E_REPORT.md`。

### P0-2 `:core:test` —— 71/71

报告：`ANDROID_CORE_JVM_TEST_REPORT.md`。

### P0-3 运行时安全取证

- **Gate 1 FLAG_SECURE：PASS（6/6 路由）**。双证据：窗口 `fl=` 含 `SECURE` +
  `screencap` 被抹黑（均值 0.17 vs 非敏感页 244.64）。
  敏感：SOURCES / IMPORT / INFRASTRUCTURE / BACKUP；非敏感：HOME / SETTINGS。
- **Gate 2 App Lock：PARTIAL，且有真实缺口**。`AppLock.state()` 在设备上返回
  **`NOT_CONFIGURED`**（fail-closed，符合预期）；但 `MainActivity` 固定
  `startDestination=HOME`，全仓库无 `nav.navigate(Route.LOCK)` —— **LockScreen 写好了
  却没有任何入口能调起它**。
- **Gate 3 备份加密 / Keystore：PASS**（`sqlcipher_plainSqliteCannotRead`、
  `keystore_rawKeyNeverReachesDisk`、`depmap_tamperedCiphertextIsRejected` 等）。
- 报告：`ANDROID_RUNTIME_SECURITY_EVIDENCE.md`。

### P0-4 全回归

| 项                               | 结果                                           |
| -------------------------------- | ---------------------------------------------- |
| `:core:test`                     | 71/71 PASS                                     |
| `:app:testDebugUnitTest`         | **NO-SOURCE**（app 模块无 JVM 单测，如实记录） |
| `:conformance:run`               | **pass=91 fail=0 total=91**                    |
| `:app:assembleDebug`             | BUILD SUCCESSFUL（APK 见上）                   |
| `:app:connectedDebugAndroidTest` | **19/19 PASS**（0 skipped）                    |

### P0-5 Git HEAD

- HEAD = `68f506c`，branch `feat/mvp03-living-graph`，**无删除、无 staged 残留**。
- 已跟踪修改：`AGENTS.md`、`docs/status/WORK_STATUS.md`。
- **未跟踪**：`android/`（全部原生源码）、`conformance/`、`fixtures/`、`spec/`、
  `harmony/`、`ios/`、`legacy/`、`tools/` 及本轮新增报告。
- **未提交**：范围太大且用户未授权；提交前需确认是"只提 android/ + 报告"还是整体入库。
- **未 push**。

### 本轮发现的两个真实缺陷（未修，只记录）

1. **备份导出 UI 误报失败**（2/2 复现）：App 显示「备份失败：无法写入文件。」，
   但 `/sdcard/Download/pdig-backup.depmap` 已完整写入，且用正确密码可成功恢复
   （「已恢复 29 条记录。」）。不丢数据，但会误导用户。
2. **「确认导入」按钮的有效点击区低于其可见范围**：点语义 `Button` 中心无效
   （DB 大小/mtime 完全不变），点外层 clickable View 经底部裁剪后的落点才生效。
   产品侧是否需要补滚动容器底部 padding 待评估。

### 本轮自我纠偏（必须记录）

- **取证口径 bug 差点造成误判**：`dumpsys` 输出的 flag 是裸名 `SECURE`，
  之前 grep `FLAG_SECURE` 恒为 0，一度被当成"截图保护未生效"。修正口径后 Gate 1 全 PASS。
  **结论：检测口径本身也要先自证。**
- **断言过松会放过 FAIL**：J5 第一版只判断"存在『必须处理（』"，被 `（0）` 蒙混通过，
  导致 J6~J8 连锁假失败。已改为断言数量 ≥ 1。
- **E2E 行程缺了"用户显式标记必需"这一步**：`criticality=required` 只能由用户设置
  （机器永不产生），漏掉后影响面恒为 0。已补进 J5。

---

## 本轮：ANDROID FINAL BLOCKER CLOSURE — D-16 关闭（2026-09-17）

### 决策：D-16 采用方案 A

- **根因**：外部文件选择器（DocumentsUI）是独立任务 → `MainActivity.onStop` →
  `LockGate.lockNow()` → NavHost 离开组合树 → 页面级 `remember` **与**
  `rememberLauncherForActivityResult` 的待投递结果一起丢失。
  丢的不是几个变量，而是**状态 + 投递通道**两样东西；只提升状态、launcher 留在页面级修不好。
- **做法**：`workflow/FileWorkflowState.kt`（纯状态机）+ `workflow/FileWorkflowCoordinator.kt`
  （Activity 作用域 ViewModel）+ `workflow/LocalFileWorkflow.kt`（CompositionLocal）；
  `ActivityResultContracts.OpenDocument()` 提到 **`MainActivity.onCreate`** 注册。
- **明确不采用**：方案 B（锁定时继续组合 NavHost 靠遮罩隐藏）、
  方案 C（拉起 DocumentsUI 时不锁定）。理由见 V2 报告 §3.4.3。

### 安全不变量（一条都没让）

拿到文件 ≠ 解锁 · 拿到文件 ≠ 自动 commit/restore · **口令不跨锁保留** ·
URI grant 最小化（`ACTION_OPEN_DOCUMENT` + 只读 + 用完归还） ·
进程死亡保守恢复（SavedState 只存 metadata，文件结果作废 → `INTERRUPTED`） ·
消费型投递（`consumePendingUri` 取到即清空，不会重复提交）。

### 复验（全部实跑）

| 项                                              | 结果                                        |
| ----------------------------------------------- | ------------------------------------------- |
| `:core:test`                                    | 71 / 71                                     |
| `:conformance:run`                              | 91 / 91                                     |
| `:app:testDebugUnitTest`（新增）                | 9 / 9（`FileWorkflowStateTest`）            |
| `:app:connectedDebugAndroidTest`（4 批）        | 51 / 51（含新增 `FileWorkflowD16Test` 6/6） |
| E2E v4（`core-journey-v4-20260917-184856`）     | **41 / 41 PASS / 0 FAIL**                   |
| assembleDebug / assembleRelease / bundleRelease | 全部 BUILD SUCCESSFUL                       |

parity：**56 / 73 → 62 / 73**；`N1 = PASS`；`N2 = PARTIAL_WITH_REPORT`。

### 本轮踩到并修掉的**取证脚本**缺陷（都不是产品问题，必须记下来）

1. **子串定位命中提示文案**：恢复页提示「…请输入备份密码后点「**开始恢复**」。」也含
   "开始恢复"，且在 a11y 树里排在按钮之前 → 点击落点落在只读 TextView 上 →
   表现为"恢复挂死"。改用 `restore_confirm()`（精确匹配）。定点探针
   `probe_restore_d16.py` 抓到对照证据：改用精确匹配后 5 秒内出现「已恢复 29 条记录。」
2. **`adb push` 绕过 MediaStore**：DocumentsUI 会列出该文件，但**点它没有任何反应**
   （24s 选择器不关闭）→ `unlocks=0` → 把「picker 期间必须回锁」打成 FAIL。
   补一次 `MEDIA_SCANNER_SCAN_FILE` 广播后 2 秒即选中并回锁（`probe_tamper_pick.py` 对照）。
3. 顺带：`saf_pick` 改为以 `topResumedActivity` 判断选择器是否真的关闭，不用固定 sleep 猜。

### 未跟踪项逐项判定（Git 收口）

| 项                                                        | 判定       | 理由                                                                |
| --------------------------------------------------------- | ---------- | ------------------------------------------------------------------- |
| `android/app/src/main/.../workflow/*.kt`（3 个）          | **入库**   | D-16 产品源码                                                       |
| `android/app/src/androidTest/.../FileWorkflowD16Test.kt`  | **入库**   | D-16 设备取证                                                       |
| `android/app/src/test/.../FileWorkflowStateTest.kt`       | **入库**   | D-16 JVM 单测                                                       |
| `harmony/entry/src/main/ets/generated/CanonicalEnums.ets` | **不入库** | N3 未开始（stop condition 明确不进入）；本机无 Harmony 工具链可验证 |
| `ios/Sources/PDIGCore/Generated/CanonicalEnums.swift`     | **不入库** | N4 `BLOCKED_BY_MACOS`，本机无法编译验证，入库等于声称已验证         |
| `legacy/README.md`                                        | **不入库** | LEGACY_REFERENCE，与本轮范围无关；历史多轮均保持未跟踪              |

### 停止条件

D-16 关闭 + 全回归 + parity 重算 + Git 收口均已完成，**到此停止**，
等待人工 Final Acceptance；**不进入 Harmony N3 / iOS N4 / MVP04**。

---

## 本轮：PART A GitHub 发布收口 + PART B Harmony Argon2 深挖（2026-09-18）

### PART A：发布与 CI

| 项               | 结果                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 历史净化门禁     | **全 PASS**（`SECRET/PRIVATE_KEY/TOKEN/RAW_FINANCIAL/PERSONAL_PATH_IN_HISTORY` 均为 NO；1,259 个可达 blob 复扫残留 **0**；`REACHABLE_OLD_SHA_COUNT=0`） |
| 首次 push        | **完成**，PRIVATE，5 分支 + 3 标签，**无 force**                                                                                                        |
| 二次 / 三次 push | 均快进：`443bd7e9..d9e5319`、`d9e5319..0b38bd40`、`0b38bd4..42b59a1`                                                                                    |
| `GITHUB_CI`      | **PASS**（第三次运行 `35303432883`：两个 job 全绿）                                                                                                     |

**首次 CI 暴露的两个真实仓库缺陷（均已修复并远真复验）**

| 缺陷                                 | 根因                                                      | 处置                                                  |
| ------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------- |
| `fixtures/coverage/` 6 个用例被忽略  | `.gitignore` 的 `coverage/` 匹配**任意层级**同名目录      | 增加 `!fixtures/coverage/`；6 个用例入库              |
| `csv-crlf.csv` 的 CRLF 被归一化      | `.gitattributes` 的 `* text=auto eol=lf` 动了被测语义本身 | `fixtures/import/*`、`fixtures/coverage/*` 加 `-text` |
| Android job `Setup Android SDK` 失败 | `:core`/`:conformance` 是**纯 JVM 模块**，本不需要 SDK    | 改为 JDK 21 + `--configure-on-demand`                 |

**既有 fixture 缺陷的定因（推翻"清单过期"的粗判，给出机制）**

见 `GITHUB_PUBLICATION_REPORT.md` §6.3。核心证据链：

1. 12 个文件 HEAD blob == 引入提交 `97a0348` blob，**均无 CR**；
2. 对照 `csv-cr-only.csv` 净化后**仍保留 CR** → 净化不剥离 CR；
3. 12/12 命中 `sha256(CRLF(当前字节)) == 清单原值`。

⇒ **仓库字节从未漂移**，是清单记录了 `core.autocrlf=true` 检出态假象。
按 canonical blob 字节修正 12 条哈希，`oracle.commit` 保持 `7bc0ed32…` 未动。

> 说明：本轮再次复现本工作区 Git 故障 —— `git commit` 建对象成功但 HEAD 不推进。
> 已用 `.workbuddy/advance_refs.mjs`（写 loose ref + `packed-refs` + `show-ref` 复核）
> 修正三次，**未使用任何 `reset --hard` / `clean` / force push**。

### PART B：Harmony N3 Argon2

结论与证据见 `HARMONY_ARGON2_FEASIBILITY.md`。要点：

- 托管路径（`cryptoFramework` / `HUKS`）**证据级排除**；
- `hash-wasm/src/argon2.c` 是 **WASM 实现**，不能作原生源（本轮新排除的候选）；
- **NDK 路径可行**：clang 15.0.4 + sysroot + Node-API 头 + `ohos.toolchain.cmake` 齐备；
- 主机侧 PHC 参考实现**逐字节复现 Golden Vector**（`MATCH=YES`，`ARGON2_VERSION_13 = 19`）；
- OHOS arm64 交叉编译通过：`.so` 为 ELF64 / AArch64 / 仅 `NEEDED libc.so`；
- **`HARMONY_ARGON2_ON_DEVICE = NOT_RUN`** —— 编译通过**不等于**设备上通过，未虚报。

**可移植性教训（记下来）**：PHC 参考实现的 `opt.c` 是 x86 SSE2 实现，
arm64 必须用可移植的 `ref.c`；漏掉会直接 `undefined reference to 'fill_segment'`。

### 本轮未做（诚实清单）

- Harmony Domain 11 组、conformance 91/91、ArkData、HUKS、ArkUI —— **未开工**（Argon2 先行）
- Argon2 源码**未入库**（PoC 源码在仓库外临时目录），依赖登记 / `THIRD_PARTY_NOTICES` 未更新
- 设备上 Argon2 复验 —— **NOT_RUN**（无设备与模拟器镜像）
- iOS N4 —— **未进入**（保持 `BLOCKED_BY_MACOS`）

---

## 本轮：PART B Harmony N3 — AES / JCS / container（2026-09-18）

结论与证据见 `HARMONY_CONTAINER_V1_POC.md`。要点：

| 项                             | 结果                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| Harmony AES-256-GCM + AAD 能力 | **具备**（`GcmParamsSpec{iv,aad,authTag}`，tag 由 `doFinalSync` 取、解密时经 `initSync` 传入） |
| 主机侧黄金校验                 | **5/5 PASS**（`tools/harmony/verify-container-golden.mjs`，仅用 `node:crypto`）                |
| ArkTS 实现                     | `Jcs.ets` / `DepmapContainerV1.ets` / `ContainerSelfCheck.ets`                                 |
| ArkTS 编译                     | **COMPILED**（真实编译，非假信号，见下）                                                       |
| 运行时                         | **NOT_RUN**（无设备）                                                                          |
| `.depmap` 协议                 | **未改动**                                                                                     |

### 本轮抓到的最严重问题：编译门曾是假信号

顺序如下，必须记住：

1. 新加两个 `.ets` 后 `assembleHap` 直接 `BUILD SUCCESSFUL` —— 可疑；
2. 负向对照一：在文件里放**类型错误** → 仍 `BUILD SUCCESSFUL`；
3. 负向对照二：放**语法错误** → 仍 `BUILD SUCCESSFUL`；
4. `modules.abc` 符号取证 → 只含 `Relations` / `EntryAbility` / `CanonicalEnums` / `Index` 四个模块，
   `jcsStringify`、`gateProbe` 命中数 **0**。

⇒ **hvigor 的 `CompileArkTS` 只编译从 ability / page 可达的模块**，未被 `import` 的 `.ets` 不进编译图。
在此之前任何"Harmony 编译通过"的表述都不构成证据。

处置：新增 `ContainerSelfCheck.ets` 并由 `Index.ets` 引用，建立真实 import 边
（`Index → ContainerSelfCheck → DepmapContainerV1 → Jcs`）。

处置后的双向证据：

- **负**：重建立即报出并拦截两条真实 ArkTS 错误
  （`arkts-no-obj-literals-as-types` / `arkts-no-untyped-obj-literals`），
  改为显式 `export interface AesGcmSealed` 后通过；
- **正**：`modules.abc` 42,916 B → 69,036 B，符号取证确认三个 crypto 模块及全部函数在内，
  并含 `@ohos:security.cryptoFramework` 导入（`tools/harmony/probe-abc-symbols.mjs` → `ABC_VERDICT=PRESENT`）。

### 本轮顺手修掉的工具缺陷

| 缺陷                                                                                             | 处置                                         |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `build-ascii-mirror.mjs --clean` 只在注释里存在，代码从未实现 → 想做干净构建的人拿到的是增量假绿 | 补上真实实现（构建前 `rmSync` 镜像目录）     |
| 符号取证脚本只存在于 `.workbuddy/`（不受版本控制）                                               | 固化为 `tools/harmony/probe-abc-symbols.mjs` |

### 新增产物

- `HARMONY_CONTAINER_V1_POC.md`
- `harmony/entry/src/main/ets/crypto/Jcs.ets`
- `harmony/entry/src/main/ets/crypto/DepmapContainerV1.ets`
- `harmony/entry/src/main/ets/crypto/ContainerSelfCheck.ets`
- `tools/harmony/verify-container-golden.mjs`
- `tools/harmony/probe-abc-symbols.mjs`

### 下一步（按 PART B 顺序）

1. Argon2id 绑定前置 Gate：依赖策略登记、License 选择（CC0-1.0 / Apache-2.0）、vendoring 决策；
2. hvigor/CMake 集成 + `-fvisibility=hidden`，`p = 1..4` 重新验证；
3. 设备上依次跑：`ContainerSelfCheck`（规范化层）→ Argon2id 黄金向量 → 完整容器加解密；
4. Domain 11 组 → conformance 向 91/91 → ArkData → HUKS → ArkUI；
5. `HARMONY_RUNTIME_ENVIRONMENT_AUDIT.md`。

---

## 本轮：Harmony N3 Conformance Runner — 设计决策（2026-09-18）

> 本轮**先落设计再落代码**。以下三条决策是后续所有 Harmony conformance 工作的前提，
> 写在文件里而不是留在会话里 —— 因为它们直接决定「什么才算 PASS」。

### 决策 1：ArkTS runner 读**原始源文件**，不做通用 JSON 解析

ArkTS（Stage Model / ArkTS 1.1）**没有** `JSON.parse` 到强类型对象的可用路径：
ArkTS 禁止 `any`/动态索引，`JSON.parse` 的结果无法安全地映射到 `class`。
因此「把 fixture 解析成对象再喂给 Domain」这条路在 ArkTS 上**不存在**。

处置：runner 用 `@ohos.file.fs` 读 fixture **原始文本**，用正则/受限扫描在源码侧
直接取出 `expected` 子串，再把 ArkTS 自己算出的结果序列化成同形状 JSON 做**文本比对**。

后果（必须显式记录，不得含糊）：**比对键序敏感**。
runner 侧的 `serialize` 必须逐字段复刻 fixture 的 key 顺序；
顺序不同即 FAIL —— 这是正确的，因为"逐字节复现"本就是本项目的跨端合同，
不是宽松的语义等价。verdict 措辞因此严格限定为
「expected 由 Android 端口**逐字节**复现」。

### 决策 2：runtime-independent 用例必须**真正执行** `simulateScenario`

最容易滑向"假 runner"的一步，是让 runner 只做形状检查
（"expected 里有 targets 字段吗？"）而从不调用真实的 Impact 内核。
那样跑出来的 13/13 毫无证据力。

硬性要求：`impact` 分类必须经 fixture 的 `input` 重建 `ImpactGraph`，
**真正调用 `impact/ImpactKernel.simulateScenario`**，再比对输出。
重建依赖的即时解析量（`parseJsonStringMap` / `parseDependencyArray` /
`parseGroupArray` / `parseProposalArray`）是**受控解析**，不是通用 JSON 解析：
它只认与自身契约完全一致的输入，任何结构偏离都直接失败，不猜、不兜底。

### 决策 3：runner 必须挂在可达 import 图内

runner 若不被 `pages/Index.ets` 引用，就是上一轮已经踩过的坑：
源文件存在 + `BUILD SUCCESSFUL` ≠ 已编译（见
`tools/harmony/check-compiled-reachability.mjs` 顶部的成因说明）。
因此 runner 必须由 `Index` 可达，并把自己登记进该 Gate 的 `REQUIRED_MODULES`，
否则"ArkTS runner 已实现"这句话本身不成立。

### 因此：runtime-dependent 用例如实记 `BLOCKED_BY_RUNTIME`

`parser`（22）/ `depmap`（3）/ `jcs`（1）/ `backup`（1）/ `migration-db-v1-to-v3`（1）
需要 Argon2 native 执行或 relationalStore，在无设备条件下一律记 `BLOCKED_BY_RUNTIME`，
**不计入 pass**。`HARMONY_CONFORMANCE` 只有在 91/91 全绿时才允许写 PASS。

### 落地结果（实跑，非声称）

| 项                    | 结果                                                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新增文件              | `conformance/JsonText.ets`(590) · `HarnessFs.ets`(135) · `ConformanceRunner.ets`(**1189**) · `ConformanceSelfCheck.ets`(117)                                                |
| 接线                  | `pages/Index.ets` 增 `conformanceProbe`；可达链 `Index → ConformanceSelfCheck → ConformanceRunner → {JsonText, HarnessFs, 9 个 Domain 模块}`                                |
| 门禁登记              | `check-compiled-reachability.mjs` 的 `REQUIRED_MODULES` **18 → 22**（+JsonText/HarnessFs/ConformanceRunner/ConformanceSelfCheck）                                           |
| 编译                  | `--clean assembleHap` → **BUILD SUCCESSFUL in 15 s 350 ms**（EXIT=0）                                                                                                       |
| `modules.abc`         | 243,556 B / 23 个模块声明；4 个 conformance 模块**全部在内**；`runConformance`/`computeCase`/`runImpactSingle`/`locateConformanceRoot`/`conformanceSummaryLine` 等逐个可查  |
| 可达性门禁            | **22/22 required**，A + B + C + D 四判据 **全部 PASS**；24 模块 0 孤儿                                                                                                      |
| 负向探针              | `--probe-module ConformanceRunner`：注入类型错误后构建**真的失败**（7 类错误，`COMPILE RESULT:FAIL`）→ 证明它确实在编译图内；探针残留已清零（`grep __pdiTypeProbe` 无命中） |
| `HARMONY_CONFORMANCE` | **NOT_RUN**（**执行计数仍 pass=0**，一次都没在设备上跑过）                                                                                                                  |

**本轮最重要的一条证据链**（值得单独记住）：

接线**之前**构建成功（15 s 102 ms）—— 因为文件不在编译图里，`CompileArkTS` 根本没碰它；
接线**之后**构建立即 `COMPILE RESULT:FAIL {ERROR:8 WARN:2}`，报出 7 类真实 ArkTS 错误
（`arkts-no-any-unknown` / `CanonicalWire` 无此导出 / `CoverageSourceInput` 实为
`CoverageSourceInfo` / `RelationValidationResult` 导入自错模块 / `root` 字段缺失 /
`string` 不可赋给 `ChangePlanWorkflowState` 与 `PlanActionPhase`）。
修复后恢复绿。这一组对照把「源文件存在 + BUILD SUCCESSFUL = 已编译」这个假结论
**在同一个文件上正反各证了一次**。

**本轮明确不主张**：不主张任何用例通过；不主张比对逻辑（键序/序列化顺序）正确
—— 本机无 ArkTS 运行时，无法自证；不主张 60 这个可执行数字会变成 60/60。
详见 `HARMONY_N3_CONFORMANCE_REPORT.md` §0.2 与 §6。

---

## 本轮：Harmony Host Closure — parser 移植，账目 65 → 85/91（2026-09-18）

### 结论（实跑，非声称）

| 项                             | 结果                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| host 测试                      | **89/89**（85 canonical + 3 条 conformance 元测试 + 1 条 domain 自检），fail=0 error=0 |
| canonical 账目                 | **85/91** = 85 已执行 + 0 未移植 + 2 环境缺失 + 4 设备运行时                           |
| `HARMONY_CONFORMANCE_HOST`     | **PASS**                                                                               |
| `HARMONY_COMPILE_REACHABILITY` | **PASS**（A 可达 + B clean build + C modules.abc + D 负向探针）                        |
| `CODEGEN GATE`                 | PASS                                                                                   |

### 做了什么

1. 新增 `harmony/entry/src/main/ets/sources/Parsers.ets` 与 `sources/Utf8.ets`：
   纯 ArkTS 移植 CSV 词法 / 日期+金额 / OFX SGML 扫描 / 微信账单列规则。
2. `ConformanceTextSource` 契约新增 `readImportFileBase64(relPath)`：
   导入文件以**原始字节的 Base64** 提供，字节 → 文本的解码留在被测代码内。
3. `tools/conformance/embed-import-files.mjs`（新增）：把 28 个导入文件嵌入测试 bundle，
   带 `--check` 自校验，防止内嵌数据与冻结原件漂移。
4. 20 条 parser 用例从 `HOST_IMPLEMENTATION_MISSING` 迁入已执行。

### 两个真实缺陷（都不是"设备才能测"）

**1. `decodeBase64` 尾部截断**（`crypto/DepmapBounds.ets`）

原实现按完整 4 字符组分配输出长度 `(digits.length / 4 | 0) * 3`，忽略尾部残缺组。
Base64 末尾 2 个有效字符 + `==` 仍编码 1 个真实字节，3 个有效字符 + `=` 编码 2 个，
旧公式把这部分静默丢弃 → **长度 mod 3 ≠ 0 的文件丢失最后 1–2 字节**。

表现极隐蔽：只错最后一行，金额列解析正常 —— `EUR` → `EU`、`JPY` → `JP`。
命中 `parser-csv-eu-semicolon` 与 `parser-csv-multi-currency`。

修法：`rem = digits.length % 4`，`(digits.length >> 2) * 3 + (rem === 0 ? 0 : rem - 1)`，
`rem === 1` 判为非法 base64。已用 28 个导入文件逐一 round-trip 校验通过。

此前不暴露，是因为只有 depmap 的 salt / tag / ciphertext 走过这条路径，而那些字段
长度恰好整除。**这正是 D-006 存在的理由**（见 `docs/ops/DECISION_LOG.md`）。

**2. `export { X } from './Y'` 不产生局部绑定**（`crypto/DepmapContainerV1.ets`）

分层抽出 `DepmapBounds.ets` 时只做了 re-export，未补 import，于是
`kdfJcs(kdf: DepmapKdfHeader)` / `cipherJcs(cipher: DepmapCipherHeader)` 报
`Cannot find name`。

**为什么之前没暴露**：主机 test 构建的编译图**不覆盖**该文件（它依赖
`@kit.CryptoArchitectureKit`），只有 `--clean assembleHap` 才会编译到它。
⇒ **改 `main/ets` 后必须单独跑一次 `check-compiled-reachability.mjs --build`**，
只跑 test 会漏掉只在 hap 图里的编译错误。

### 账目迁移（分母 91 全程未变）

| 阶段                            | 已执行 | 未移植 | 环境缺失 | 设备运行时 |
| ------------------------------- | ------ | ------ | -------- | ---------- |
| N3 基线（按类一刀切）           | 57     | —      | —        | 28（整类） |
| 逐条重新定性后                  | 63     | 20     | 2        | 4          |
| state-machine + timeline 落地后 | 65     | 20     | 2        | 4          |
| **本轮（ArkTS parser 落地）**   | **85** | **0**  | **2**    | **4**      |

`HOST_IMPL_MISSING_CASES` 保留为**空数组**而非删除分支 —— 下次有人往回塞一条
必须写明理由。

### 文档与工具修正

- 新增 `HARMONY_REMAINING_6_AUDIT.md`：此前 `ConformanceRunner.ets` 与
  `run-conformance-host.mjs` 都引用 `HARMONY_REMAINING_24_AUDIT.md`，而**该文件不存在**
  —— 一个指向不存在文档的引用等于无法核查的承诺。现已补齐并改指。
- `docs/ops/DECISION_LOG.md` 增 **D-005**（未执行用例按性质分桶，禁按类一刀切）、
  **D-006**（导入文件 Base64 内嵌、解码留在被测代码内）。
- `tools/harmony/build-ascii-mirror.mjs`：hvigor 超时由 15 min 降到 4 min，
  并允许对**超时**重试一次（不对编译失败重试）。本机 hvigor 存在间歇性永久挂起，
  原设置会让一次门禁卡住 15 分钟才被发现；实测本次挂了 16 分钟。

### 明确不主张

不主张 Harmony 已 91/91；不主张 4 条 `BLOCKED_BY_RUNTIME` 与 2 条
`BLOCKED_BY_ENVIRONMENT` 有任何一条被验证 —— 它们**一次都没执行过**。
`HARMONY_HOST_PASS=85/91` 是分子，分母仍是 91。

---

## 本轮：REMOTE FRESH CLONE REPRODUCTION + main 集成（2026-09-19）

上一轮工作区发生过 Git 对象库损坏（见 `docs/ops/GIT_OPS_INCIDENT_AND_RULES.md`），
因此本轮不信任旧工作区，改为**从远端全新 clone 复现全部证据**后推进 main。
旧工作区自此只作为参考，未再执行 rebase / gc / prune / reset --hard / clean -fd / force push。

### 1. Fresh clone 与 git 完整性

| 项                   | 值                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------ |
| clone 目录           | `C:/Users/Kaiser/pdig-fresh-clone`（ASCII-only，全新，无旧 `.git` / objects / index 复用） |
| checkout             | `feat/mvp03-living-graph`                                                                  |
| `git rev-parse HEAD` | `c8ad43f29270251475e6aca489d508f69d2dde75` ✓                                               |
| `git status --short` | 空 ✓                                                                                       |
| `git fsck --full`    | exit 0，无任何输出 ✓ → **FRESH_CLONE_GIT_FSCK = PASS**                                     |

### 2. Portable gates（在 fresh clone 内实跑）

| gate                                    | 结果                                         |
| --------------------------------------- | -------------------------------------------- |
| `tools/codegen/generate.mjs --check`    | **PASS**（4 个 generated 文件一致）          |
| fixture integrity                       | **91/91** + imports **28/28**                |
| oracle selfcheck                        | **PASS**（91 cases reproduce exactly）       |
| `embed-import-files.mjs --check`        | **PASS 28/28**                               |
| `embed-fixtures.mjs --check`            | **PASS**（91 fixtures 无漂移）               |
| Android `:core:test + :conformance:run` | **pass=91 fail=0 notImplemented=0 total=91** |

→ **FRESH_CLONE_PORTABLE_GATES = PASS**

### 3. Harmony 本机工具链独立复验

全新构建根 `C:/Users/Kaiser/pdig-fresh-build`（不复用旧镜像、旧 `modules.abc`、
旧 HAP、旧日志），源码来自 fresh clone：

```
[conformance-host] 执行面 : hvigor 本地单元测试（ArkTS，无设备）
[conformance-host] 用例   : 89 条（含 3 条元测试）
[conformance-host] 汇总   : run=89 pass=89 fail=0 error=0
[ canonical ] HARMONY_HOST_EXECUTED = 85   (fail=0)
[ canonical ] HARMONY_HOST_IMPL_MISSING = 0 / ENV_BLOCKED = 2 / DEVICE_BLOCKED = 4
HARMONY_CONFORMANCE_HOST=PASS
```

结构仍为 **85 canonical + 3 meta + 1 domain selfcheck = 89**
→ **FRESH_CLONE_HARMONY_HOST = PASS 89/89**

### 4. Compile Reachability 独立复验（全新 clean build）

- 28 个 ets 模块，28 个从 `entryability/EntryAbility.ets` / `pages/Index.ets` 可达（A）
- `--clean assembleHap` 真实重建成功（B）
- `modules.abc` = 356496 bytes，26 个必需模块符号全部在列（C）
- 负向 probe：向目标文件注入类型错误后 clean build 确实在 CompileArkTS 失败（D）
- **额外定向验证本轮新增模块**：`--probe-module Parsers` / `Utf8` / `ConformanceRunner`
  三者均 PASS —— 新模块不是"碰巧在 abc 里"，而是真在编译图里

→ **FRESH_CLONE_COMPILE_REACHABILITY = PASS**

### 5. 新增模块与依赖洁净性

fresh clone 中存在且可达：`sources/Parsers.ets`、`sources/Utf8.ets`、
`generated/CanonicalRelations.ets`（`CANONICAL_RELATION_DEFINITIONS`，即 relation mapping）、
`generated/CanonicalEnums.ets`、`crypto/Jcs.ets`、`crypto/DepmapBounds.ets`、
`crypto/DepmapContainerV1.ets`、`conformance/ConformanceRunner.ets`，
以及本轮 tooling `tools/conformance/embed-import-files.mjs`。

- `.workbuddy/`：**未被 git 跟踪**（`git ls-files | grep -c '^\.workbuddy/'` = 0），
  fresh clone 内不存在该目录。
- `local_private/`：仅被两个**文档注释/可选只读脚本**提及，正式源码与门禁零引用。
- 未跟踪文件：fresh clone `git status` 为空，不存在"靠本地未跟踪文件才能跑"的情况。
- 注：`domain/RelationRegistry.ets` 在门禁里 `required: false` → **NOT_IMPLEMENTED**，
  不是本轮交付物；本轮的 relation registry 是 generated 的
  `CANONICAL_RELATION_DEFINITIONS`。

### 6. Fresh Clone Gate 结论

```
FRESH_CLONE_GIT_FSCK              = PASS
FRESH_CLONE_PORTABLE_GATES        = PASS
FRESH_CLONE_HARMONY_HOST          = PASS 89/89
FRESH_CLONE_COMPILE_REACHABILITY  = PASS
→ MAIN_INTEGRATION_GATE           = PASS
```

### 7. main 集成（fast-forward，无 force）

- `git merge-base --is-ancestor origin/main origin/feat/mvp03-living-graph` → **exit 0**
- `git merge --ff-only origin/feat/mvp03-living-graph`（在 fresh clone 内执行）
- `git push origin main` → `f6b4e01..c8ad43f`，**fast-forward**
- 远端确认 `origin/main = c8ad43f29270251475e6aca489d508f69d2dde75` ✓

### 8. main 上重新运行远端 CI

run **35415381696**（head `c8ad43f2`，手工 `workflow_dispatch` 触发）：

| job                                     | 结论             |
| --------------------------------------- | ---------------- |
| Android core (JVM tests + conformance)  | success（91/91） |
| Harmony static (no SDK, no device)      | success          |
| Canonical (codegen / fixtures / oracle) | success          |

`SUMMARY.json`：codegen PASS / fixtureIntegrity PASS（91+28）/ oracleSelfcheck PASS /
android PASS 91/0/91 / harmony **NOT_RUN** / ios NOT_RUN / verdict PASS。

### 9. CI 口径（永久分离，四条独立账）

```
GITHUB_PORTABLE_CI                  = PASS
HARMONY_HOST_CONFORMANCE_LOCAL      = PASS 89/89      (canonical 85/91)
HARMONY_COMPILE_REACHABILITY_LOCAL  = PASS            (A/B/C/D)
HARMONY_GITHUB_HOSTED_NATIVE_BUILD  = NOT_AVAILABLE
HARMONY_DEVICE_RUNTIME              = NOT_RUN
```

禁止把 `GITHUB_PORTABLE_CI = PASS` 写成「Harmony native verification PASS」；
也禁止因 hosted runner 无 DevEco 而永久阻止 main 集成。
同样口径已写入 `.github/workflows/ci.yml` 头部与 `docs/ops/GIT_OPS_INCIDENT_AND_RULES.md` §4。

### 10. workflow 触发修正

`on: push: branches: ["**"]` 在本仓库**从未触发过一次**运行 ——
历史运行全是 `workflow_dispatch`，包括多次真实 push。

已改为显式列举 `push: [main, feat/mvp03-living-graph]` + `pull_request: [main]`。
**但改动落地后 push 依然不触发**，如实记录证据：

- `repos/<repo>/events`：02:28:34Z 的 `PushEvent`（含该 workflow 改动）**存在**；
- `actions/runs?event=push`：`total_count = 0`；
- 该 commit 的 check-runs：`0`。

即 GitHub 收到了 push 却没启动任何运行；分支过滤器不是原因（`["**"]`
与显式列举表现一致）。API 侧已排除：Actions `enabled:true / allowed_actions:all`、
workflow 解析正常（同一文件的 dispatch 能跑）、无 `[skip ci]`、非 fork、未归档、
main 为默认分支。

**当前生效规则**：在出现第一条 `event=push` 运行之前，远端验证一律手工
`gh workflow run CI --ref <branch>` 并核对 `head_sha`。
"配了 push 触发"不得写成"push 已被验证"。

### 11. Final Status（本轮之后唯一可写的口径）

```
HARMONY_CONFORMANCE_HOST = PASS
canonical  = 85 / 91 executed
host suite = 89 / 89 PASS   (85 canonical + 3 meta + 1 domain selfcheck)
remaining  = 6              (2 = environment missing, 4 = device/runtime required)
```

不得写：`HARMONY_CONFORMANCE = 91/91`；不得写：`N3_HARMONY_FULL_PARITY = PASS`。
Harmony 尚未完成 Runtime Closure —— 下一阶段才是 **HARMONY RUNTIME / REMAINING-6 CLOSURE**。

---

## 本轮：iOS N4 canonical 全移植 + Harmony GB18030 闭合（2026-09-19）

分支 `feat/mvp03-living-graph`，末提交 `9cd55f5`。

### 1. Harmony：GB18030 字符集 ENV_BLOCKED 闭合（85 → 87）

两条 `parser-*-gb18030` 此前记 ENV_BLOCKED。本轮以**可复现证据**闭合：

| 环节     | 实现                                                              | 结果                                                                                        |
| -------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 表生成   | Node ICU `TextDecoder('gb18030', {fatal:true})`                   | 双字节 23940 全定义；BMP 四字节 50400 槽（有效 39420 / 209 游程）；增补平面复验 7656 条     |
| 独立验算 | CPython `gb18030` codec（`tools/encoding/crosscheck-gb18030.py`） | mismatch = 0 → `GB18030_CROSSCHECK = PASS`                                                  |
| 分歧仲裁 | JDK `Charset.forName("GB18030")`（Android 冻结口径）              | 21 个分歧码位，JAVA 同意 ICU 20 / 同意 CPython 1 / 都不 0；仅 `A3A0` 采用 override `U+E5E5` |

产物：`tools/encoding/gb18030-divergences.json`（21 条逐条记录）、
`Gb18030Table.ets` / `Gb18030Table.swift`（生成物，未手抄）。
解析侧是**声明驱动**的：先严格 UTF-8，仅当 mapping 声明了 GB18030 系列
charset 才回退，不做静默兜底。

```
HARMONY_CONFORMANCE_HOST=PASS
HARMONY_HOST_PASS=87/91   fail=0
HARMONY_ENV_BLOCKED=0
HARMONY_DEVICE_BLOCKED=4  (Argon2id 原生 / ArkData)
```

### 2. iOS N4：canonical 91 条全部真实执行

PDIGCore 移植模块（均为 Android 冻结源的忠实移植，非重新设计）：
`Models / Relations / ImpactKernel / PlanRules / ScenarioRegistry /
StateMachines / GraphRevision / Json / Jcs / DepmapContainer / Schema /
Migrations（由 Kotlin 源生成）/ SchemaMigrator / Parsers / Gb18030 /
Timeline / SqliteDriver / GraphSerialize`；
`PDIGConformance` 为 fixture 驱动执行器；`PDIGArgon2` 通过转发头接
vendored Argon2（不复制源码进包，VENDOR.json 哈希校验才成立）。

CI（macos-14，run **35427324918**，head `9cd55f5`）：

```
IOS_TOTAL_CANONICAL      = 91
IOS_HOST_EXECUTED        = 91   (fail=0)
IOS_HOST_IMPL_MISSING    = 0
IOS_ENV_BLOCKED          = 0
IOS_CONFORMANCE_HOST     = PASS
IOS_HOST_PASS            = 91/91
```

分类账（逐项，不用汇总值代替）：relations 18 / jcs 1 / scenario 1 /
parser 22 / impact 13 / readiness 16 / coverage 6 / timeline 3 /
state-machine 5 / depmap 3 / migration 2 / backup 1 = **91**。

### 3. 本轮修掉的两个真缺陷（都不是"改测试让它绿"）

1. **门禁假绿**：`swift build 2>&1 | tail -40` 的退出码取自 `tail`，
   编译错误被吞掉、job 仍报 success。已去掉管道，退出码直接透传。
2. **Swift `Character` 是字素簇**：`"\r\n"` 是**一个** Character，
   `Array(text)` + `ch == "\r"` 永远匹配不到 CRLF → `parser-csv-crlf`
   表头最后一列变成 `currency\r\n`。已改为按 `unicodeScalars` 扫描
   （`splitLines` / `parseCsvLine` / `parseCsv`），是解析层修复，非用例规避。

另有 codegen 侧三处：保留字 case 未加反引号（`in` / `any` / `open`）、
`dq()` 未转义控制字符（TAB 分隔符字面量进源码）、raw-value enum 缺
Equatable 合成条件 —— 全部修在生成器 `tools/codegen/generate.mjs`，
不手改生成物。

### 4. 口径边界（必须照此书写，不得升级）

- iOS 91/91 证明的是 **canonical 逻辑一致性**，**不是**以下任何一项：
  - 不是「iOS App 已接入 SQLCipher」——host harness 用系统 sqlite3，
    仅覆盖 payload 序列化与迁移逻辑；at-rest 加密仍是 App 层未完成项；
  - 不是「iOS UI / Keychain / LocalAuthentication 已完成」——SwiftUI、
    生物识别解锁、Keychain 尚未开工；
  - 不是「iOS 真机跑过」——全部结论来自 macos-14 runner 的编译 + 单测，
    **无设备运行时证据**。
- Harmony 仍为 87/91（4 条设备运行时：Argon2id 原生 / ArkData）。

### 5. 跨平台差分（N5）

三份报告各自独立产生，差分工具 `tools/conformance/diff-reports.mjs` 只做比对、
**不重算任何用例**：

| 平台    | 报告                               | 产生方式                                                                        | 结果                                       |
| ------- | ---------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------ |
| android | `conformance/reports/android.json` | `JAVA_HOME="D:/Code/Android Studio/jbr" ./gradlew --no-daemon :conformance:run` | `pass=91 fail=0 notImplemented=0 total=91` |
| harmony | `conformance/reports/harmony.json` | 真 ArkTS 运行时（hvigor 本地单测）                                              | `executed=87 pass=87 fail=0`               |
| ios     | `conformance/reports/ios.json`     | macOS runner `swift test`（run 35427846349，head `61fb69d`）                    | `91/91`                                    |

```
CROSS_PLATFORM_VERDICT_MATRIX     = PASS   （0 条判定分歧）
CROSS_PLATFORM_ACTUAL_ANDROID_IOS = PASS   （91/91 actual 逐字节相同）
CROSS_PLATFORM_DIFFERENTIAL       = PASS
```

- `actual` 比对用自带的规范化序列化器（保留数字原始文本与对象键顺序）——
  `JSON.parse` 会把 `1.0` 与 `1` 合成同一个 number，正是这类差异会被漏掉。
- Harmony **只参加判定矩阵，不参加字节比对**：ArkTS 主机测试不保证可写文件，
  故不产出 `actual`。这是能力边界，已在工具与输出里明示，未用占位值填补。
- `conformance/reports/` 被 `.gitignore` 排除（生成物），证据留在运行输出与
  本报告里，不入库。

### 6. 当前唯一可写口径

```
GITHUB_PORTABLE_CI                  = PASS
HARMONY_HOST_CONFORMANCE_LOCAL      = PASS  (canonical 87/91, ENV_BLOCKED 0, DEVICE_BLOCKED 4)
IOS_CI_COMPILE_AND_HOST_CONFORMANCE = PASS  (canonical 91/91, fail 0)
ANDROID_CONFORMANCE                 = PASS 91/91 (JVM, 本机 JDK21 复跑)
ANDROID_CORE_TEST                   = PASS 71/71 (6 类, 本机 --rerun 实测)
ANDROID_DEBUG_BUILD                 = PASS (:app:clean :app:assembleDebug, APK 36,958,501 B)
ANDROID_DEVICE_RUNTIME_EMULATOR     = PASS (AVD Android 34 x86_64, install+start+home UI 无崩溃)
WEB_CORE_STATIC_GATES               = PASS (typecheck/lint/format:check/architecture/network/secrets/ui)
WEB_CORE_UNIT_TESTS                 = PASS 453/453 (43 files)
WEB_CORE_ORACLE_SELFCHECK           = PASS 91/91
WEB_UTS_COMPILE_GATE                = PASS 15/15
WEB_APP_H5_BUILD                    = NOT_AVAILABLE (BLOCKERS B10: 无 HBuilderX/uni-app x CLI)
CROSS_PLATFORM_DIFFERENTIAL         = PASS  (verdict 0 分歧；Android×iOS actual 91/91 逐字节相同)
NATIVE_MIGRATION                    = NOT PASS（11 条 Cutover 条件 8 PASS / 3 未满足，
                                       见 NATIVE_MIGRATION_ACCEPTANCE_2026-09-19.md）
IOS_DEVICE_RUNTIME                  = NOT_RUN
HARMONY_DEVICE_RUNTIME              = NOT_RUN
```

> 安卓端和 web(core) 端复验细节见 `VERIFICATION_ANDROID_WEB_2026-09-19.md`。
> 复验同时修掉 3 个真缺陷：
>
> 1. `scripts/generate-conformance.ts` 编译失败（WeChatStatementAdapter 缺 driver + any 扩散）；
> 2. `scripts/check-secrets.mjs` 误报 `spec/ui/design-tokens.json`；
> 3. `tests/integration/multi-source-e2e.test.ts` K6 在并发 perf 饱和下默认 5s flaky。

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

---

## 本轮：UI vNext PHASE 1 Desktop 视觉重建（2026-10-01，分支 feat/pdig-ui-vnext）

Human Visual Review 后的强制重做：目标从「深蓝工程后台」改为 **Global Digital Infrastructure Spatial Product**。
只重构 PRESENTATION / LAYOUT / SPATIAL UI；功能/状态机/数据模型/测试/导航能力全部保留。

### 视觉重建（G1–G13 逐条）

- **G1 Globe = SIGNATURE**：默认渲染器 = 真实地球感 vector Earth。新增 bundled 数据
  `globe/WorldCoastlines.kt`（9 块简化海岸线：北美/南美/非洲/欧亚/澳洲 + 格陵兰/马达加斯加/英伦/日本/新西兰）
  与 `globe/WorldCityLights.kt`（约 90 个主要城市坐标）。渲染分层（`globe/EarthScene.kt` +
  `globe/EarthOverlay.kt`）：海洋径向（oceanBase/oceanDeep）、大陆多边形按深度+terminator 着色、
  夜间城市灯光（nightCityLight+光晕，暗面增强）、大气 rim、sunlight/terminator 暗面、确定性星点、
  极淡经纬网格、地区锚点+label、连接弧。旧 plain sphere 保留为 LOW_POWER_FALLBACK（lowPower 开关）。
  全部 token 色、零网络、零远程 tiles。
- **G2 Globe 舞台**：Overview = LEFT rail / CENTER globe 舞台（62% 宽、填充主行高，edge-to-edge 无卡片 chrome）/
  RIGHT activity rail（300–380px，solid）/ BOTTOM 快捷动作（glass 96px）+ Region Drawer。
- **G3 去 Dashboard**：`ui/EnvironmentBackdrop.kt`（L0：canvas→canvasDeep 深空渐变 + 大气辉光 + earth light +
  subtle 星点）；数据面板 solid 高可读；glass 仅用于导航/浮动控制/区域抽屉。
- **G4 字阶与留白**：`theme/PdigV2Theme.kt` 新增 VType（pageTitle 36 / majorNumber 30 / sectionTitle 20 /
  body 16 / secondary 14 / label 13 / meta 12 / mono 14，含 line-height）与 VSpacing 扩展
  （xxxl/xxxxl/sectionGapWide/gridGapWide）；`PageChrome.PageHeader` 统一各屏标题。
- **G5 导航重做**：Primary Rail 只保留 现在/基础设施/变更/记录，Secondary 数据源/设置；
  基础设施二级（总览/卡片/号码/账户/邮箱/设备/服务/薄弱点）移到 ContextSubnav 窄条（152px，
  仅进入基础设施时显示）。
- **G6 Cards**：`components/CardFace.kt` — 卡面=真实支付卡资产身份：1.586 ratio、issuer/nickname/
  masked number/network/category 明确位置、region/currency/status 在 metadata 层、实体/虚拟克制区分、
  7 个 preset 各有底色/材质/图案（glass/metal/abstract/region/city/deep-space/minimal），
  由 PresentationProfile 驱动（含 accent、mask、layout）。
- **G7 Card Customization Studio**：`screens/StudioFrame.kt` 三栏（对象库 22% / 大尺寸实时预览 46% /
  属性编辑器 32%）；编辑器分组：卡面设计（材质/主题/布局/强调色/遮蔽）/内容信息/样式/高级；
  每次修改 live preview；保存=本地偏好（绝不写 .depmap）。
- **G8 Numbers**：桌面高密度 list + inspector；`components/NumberFaceKit.kt` NUMBER IDENTITY FACE
  （region code 色块 flag、masked number 大号、carrier、SIM/eSIM、role、usage、recovery、status）。
- **G9 Number Customization Studio**：三栏同构；Preset Country/City/Minimal/Banking/Travel/Recovery/Work/Private；
  界面注明「视觉预设 ≠ 语义角色」。
- **G10 Infrastructure Overview**：globe 上直接绘制地区锚点 label（region code + 名称 + 计数，不用 emoji）；
  点击聚焦 → 过滤 → Region Drawer（Cards/Numbers/Accounts/Services + 查看全部/卡片/号码）。
- **G11 Now**：Globe Context + Need Attention（3 项）+ Active Change（「更换手机号 2/6 · 下一步：验证新号码」）
  - Upcoming；无 KPI 卡。
- **G12 Change Phone flagship**：顶部 6-stage ContinuityRail（completed/verifying/not_started/blocked +
  明文闸门原因）；中央 旧号码→关键服务→新号码；左=仍依赖旧号码、右=等待验证/已迁移；
  状态 migrated/waiting/manual/blocked/not-started 全部支持。
- **G13 Glass 规则**：glass 仅用于导航/顶部指令条/快捷入口/Region Drawer；数据面板 solid。

### 证据

- 编译：`android\gradlew.bat -p desktop --no-daemon --offline :app:compileKotlin` → **BUILD SUCCESSFUL**。
- 截图：`:app:run --args=--vnext-shots` → **90 帧**写至
  `artifacts/runtime-evidence/2026-10-01-ui-vnext-phase1/`（5 profiles × 18 屏；
  overview/now 各 5 camera 预设）；含 `UI_LAYOUT_PROBE.json` + `EVIDENCE_SHA256SUMS.txt`。
  旧 `2026-09-29-ui-vnext` 目录保留为 REJECTED baseline，未覆盖。
- 像素取证（1920×1080 采样）：overview-global 帧 globe 中心为 landHighlight 色（陆地）、
  海洋/陆地/大气/星点色值命中；cards 帧不同网格单元卡面底色各异（preset 差异可见）；
  暖色城市灯光在 globe 帧可检出。
- 未改动：spec/、fixtures/、core/、canonical、数据层/状态机/模型语义、测试；
  无新依赖；Desktop 仅限（Android/iOS/Harmony 未动）。

---

## ���֣�UI vNext PHASE 1E �� Desktop Final Visual Acceptance & Interaction Closure��2026-10-05��feat/pdig-ui-vnext��

### ״̬

- PHASE_1E_IMPLEMENTATION = PASS��DESKTOP_REFERENCE_CANDIDATE = READY��
- DESKTOP_VISUAL_REFERENCE = NEEDS_HUMAN_FINAL_REVIEW��VISUAL_CRAFT = NEEDS_HUMAN_FINAL_REVIEW��No-Vision ���ɣ������� ACCEPTED����

### �������

- Command Palette��Ctrl+K ��ʵ���ã�������Ƭ/���롢�򿪻�����ʩ�������ֻ��š����Ի���+ ��������·�ɣ�routeKey / KeyboardFocusState��Tab/Shift+Tab/Enter/Space/Escape 7 ����
- PresentationProfile �־û� store + 4 ����ԣ��༭��������ؿ�������canonical .depmap ��仯��
- �Զ��屳������ LocalBackgroundImporter + 7 �ȫ���ԣ�SVG/α��չ��/����/���ߴ�ܾ����� app-managed storage��
- Interaction states��Card hover tilt��NumberRow / DockAction / MaterialTile / ThemeThumb / ProjectionSelector hover/pressed/selected
- ��״̬��Cards ��45 / Numbers ��46 �İ�����UI copy �Ϲ棨�Ƴ� PresentationProfile/PersonalReality/make-before-break/PLAN PROJECTION ���ڲ����
- ContinuityScene ����ڵ㺬��ɫ+״̬��compact risk notice���ƻ�ͶӰ�� After
- Studio �۵� inspector ���顢6�C8 curated accent swatches��30dp ring��������Ԥ�� 620�C720px @1920
- Numbers ���˹��ܻ���ʵ��/���⿨�������֣�chip vs VirtualMark��
- ֤�ݣ�16 ������ͼ + mechanical��1280/2560/1.25/1.5��+ 15 �� journey + keyboard log + persistence evidence + IMAGE_METRICS��0 error/0 empty/0 near-black��+ layout probe
- �޸� NowScreen ���޸߶�Լ���ع飨1C ��������PdigImageMetrics JSON ת���޸�
- ���ԣ�desktop :app:test ȫ PASS������ 17 ���core 487 PASS��architecture/secrets/network ��
- �ĵ���SCREENSHOTS_PHASE1E.md��gallery-phase1e/index.html��PHASE1E_SKILL_USAGE.md��PHASE_1E_IMPLEMENTATION_REPORT.md

### ֤��Ŀ¼

- artifacts/runtime-evidence/2026-10-05-ui-vnext-phase1e/

### ƽ̨״̬

- ANDROID/IOS/HARMONY UI vNext = HOLD���ȴ� Human DESKTOP_VISUAL_REFERENCE = ACCEPTED��
- Light theme��DARK_REFERENCE = PRIMARY��LIGHT = FUNCTIONAL_SUPPORTED / VISUAL_REFINEMENT_LATER��δ�ѳ� full parity��

---

## Android R48–R51 本地执行轮（2026-10-11/12，feat/android-ui-vnext-translation）

### 起点事实（核验，不沿用历史状态）

- 本机 HEAD 曾为 `2d4045c`（2026-10-07），实测为远端 `5a09185` 的**严格祖先**：`compare` →
  `status=ahead, behind_by=0, merge_base=2d4045c`，即 **1182 提交的纯 fast-forward**。已用
  `git fetch --prune` + `git merge --ff-only` 同步；stash `user-doc-changes-preserved-20261004`
  保留未动；未重建 SDK/AVD/证据目录；未 force push、未 merge PR #1。
- 轮次起点 CI（`5a09185`）实测：CI / iOS / Preview APK = success；
  **Phone Pixel Proof / Tablet Pixel Proof / Production Rehearsal = failure**。

### 已修复（源码）

- `R21ChangeCardScreen`：迁移阶段的阻断原因原先只挂在整条变更流程**下方**的说明面板，在紧凑手机上
  不可见；现在该原因出现在用户点开的阶段内（同样两行高度，零布局位移）。
- `SinglePaneOverview`：平板/Medium 的快速入口原先被追加在已占满视口的列之后，实测
  `size=1008x255px` 但 `boundsInRoot=Rect.Zero`（完全在首屏之外），真实平板用户看不到
  查看卡片 / 查看号码 / 更换手机号 / 薄弱点；现在位于地球舞台正下方、任何非紧凑断点的首屏内。

### 已修复（测试与证据工具，未削弱任何断言）

- `SourceCompleteScreenshotEvidenceTest`：按真实断点（EXPANDED ≥840dp）而非 ≥600dp 的
  `deviceClass` 分支；其 quick-entry 断言现在打印实测几何与视口，便于定位。
- `ProductionManualRelationshipContractTest`：先对真实 `LazyColumn` 执行
  `performScrollToNode` 再点击（首屏外的 lazy 项根本没有 semantics 节点）。
- `ui_vnext_pixel_capture.py`：以真实滚动替代固定坐标；断言改为源码当前文案；迁移目标必须是真正
  `active` 的卡；底部导航必须命中真实底部栏热区。
- 两个 production rehearsal 脚本：等待真正标识“已解锁 Reality 外壳”的标记，并把该标记同时加入
  锁定态与 legacy 路由的禁止列表（更严格）。
- `ci_emulator_production_rehearsal.sh`：`connectedAndroidTest` 后重新安装 APK（AGP 会卸载），
  并在解释 cutover 界面之前比对设备 `base.apk` 与本地构建 APK 的 SHA-256。

### 本机 exact-HEAD 通过

`:core:test`、`:app:testDebugUnitTest`、Debug/Preview/Production 三套 assembly 与测试 APK、
`ui_vnext_pixel_capture.py`（65 张真实 PNG）、`TabletAdaptiveContractTest` 5/5、
`SourceCompleteScreenshotEvidenceTest`（35 张）、`ProductionVNextShellContractTest` 11/11、
`ProductionManualRelationshipContractTest` 1/1、`PRODUCTION_VNEXT_SECURE_REHEARSAL=PASS`、
`PRODUCTION_VNEXT_RELEASE_DEFAULT_REHEARSAL=PASS`。全部日志见
`artifacts/runtime-evidence/2026-10-11-r48-r51/logs/`。

### 远端同 SHA 结果

- `bc39a2f2`：CI / iOS / Preview APK / **Phone Pixel Proof / Tablet Pixel Proof** = success；
  Production Rehearsal = failure。
- `86c482e4`：CI / iOS / Preview APK = success；Production Rehearsal = failure。该提交不触发
  phone/tablet 工作流路径过滤，因此这两条工作流未在其上重跑。
- Production 作业内部：11/11 与 1/1 测试、secure rehearsal 均通过；仅最后一步
  `production_vnext_release_default_rehearsal.py` 仍观测到 legacy 外壳，而同 SHA 本机该步骤 PASS，
  且 CI 日志已证明安装的 APK SHA 与本地构建一致（`688adf74…`）。已按**未通过**记录。

### 平台状态（本轮）

```
SOURCE_IMPLEMENTED          = YES（本轮列出的缺陷均已在源码修复）
EXACT_HEAD_TESTED           = YES（bc39a2f2 本机全部门禁）
RUNTIME_VERIFIED            = YES（手机 / 平板 / Production 锁定-授权-secure rehearsal 路径）
VISUAL_CANDIDATE            = READY_FOR_HUMAN_REVIEW
HUMAN_ACCEPTED              = PENDING
ANDROID_REFERENCE_FREEZE    = HOLD
PRODUCTION_CUTOVER          = HOLD（未执行；Production 默认入口保持 legacy 未变）
```

### 交付物

- 该轮的实现报告与视觉验收矩阵、运行时证据快照（`docs/ui-vnext/R48…R51*`、`artifacts/runtime-evidence/2026-10-11-r48-r51/`）
  已于 2026-12-06 从工作树移除，避免把轮次工作日志与截图快照长期放在仓库；原文仍在 git 历史中。

---

## Android R52+ 收口轮（2026-10-17/18，feat/android-ui-vnext-translation）

### 起点事实（GitHub + 本地双向核验）

- 本地起点 `508ee709108598e56f76670ac472a93b0ccf80ee`；远端起点
  `562d83f44733def5c805c64e4ed53f8746ddbce4`。本地是严格祖先，0 ahead / 99 behind，
  已用 `git fetch --prune` + `git merge --ff-only` 同步；未 force push / reset / clean，
  stash `user-doc-changes-preserved-20261004` 与未跟踪 `IMAGE_METRICS.json` 原样保留。
- 起点远端 6 个 workflow / 9 个 check 全部 success（含 Production Rehearsal run 39023996578）；
  R51 handoff 中的 Production CI_RED 是历史状态，不沿用。
- 本轮最终 source HEAD：`fc29138e92295f98c29c657cd3dedd4d9072b2c8`。
- Preview 视觉证据来自最后一个改动 Preview UI 的提交 `067388f9`；`fc29138e` 只改
  ProductionWorldContext 消费者文案与对应断言，不改变任何 Preview 画面。

### 本轮修复（源码 + 证据）

1. 平板截图管线：Compose `captureToImage()` 不包含 GLSurfaceView，旧平板证据的地球是
   缺失的；改为 shell `screencap` + 等待真实首帧（SwiftShader 首帧实测约 4.8s）+ 地球蓝色
   像素门禁（中心区域 >10%），并补 `01/02/03` 三个地球页的硬断言。
2. 号码列表：未命名号码不再同时把号码作为标题和副标题重复显示；隐私遮蔽开启时标题也使用
   遮蔽值；新增 instrumentation 断言。
3. 账户详情：状态使用 `statusLabelZh`（`active → 使用中`），不再输出 wire enum。
4. 卡片更换文案：`active` → `使用中`。
5. 薄弱点/连续性发现：Preview 与 Production 的消费者文案去除 `Reality` / `FailureDomain` /
   `RecoveryCycle` / `core RecoveryCycle` / `Proposal` / `ChangePlan` / `done=true`；
   新增 JVM 测试禁止这些 token；参考卡片 badge 改为 `参考事实`。
6. 基础设施入口数：`8 类资产` → `8 个入口`（8 个入口里有 2 个不是资产类别）。
7. Production 主路径文案：Now / Me / 集合 / 详情去除 `RegionFact` / `Region Lens` /
   `maintenance_profile` / `identity_anchor_profile` / `Canonical v1` / `Finding` /
   `Proposal / Candidate / Drift` / 原始 bucket 名。
8. 手机取证脚本：按 serial 定位专用 AVD、UIAutomator dump 瞬时失败重试、详情页 top/bottom
   两个真实滚动位置取证；未删除或弱化任何业务断言。

### 本机 exact-HEAD 实测

- `:core:test`、`:app:testPreviewDebugUnitTest`、`:app:testProductionDebugUnitTest`：PASS。
- `:app:assemblePreviewDebug`、默认 `:app:assembleProductionDebug`、双钥
  `:app:assembleProductionDebug`：PASS。
- Production 权威测试 21/21 PASS（1080×2400@420，CI 等价视口）：
  `ProductionVNextShellContractTest` + `ProductionRecordNavigationContractTest` +
  `ProductionManualRelationshipContractTest`。
- `SourceCompleteScreenshotEvidenceTest`：PASS，平板 34 屏 + manifest（1200×1920@240）。
- `ui_vnext_pixel_capture.py`：PASS，手机 68 张 + 手工搜索 2 张 = 70 张（1080×2340@440）。
- `PRODUCTION_VNEXT_SECURE_REHEARSAL=PASS`（默认 Legacy 构建：
  `REALITY_DEBUG_FAIL_CLOSED` / 五入口 / 背景重锁 / resume / 进程重启重锁 /
  DEFAULT_PRODUCTION_REMAINS_LEGACY）。
- `PRODUCTION_VNEXT_RELEASE_DEFAULT_REHEARSAL=PASS`（双钥 cutover 构建：无 extra 默认
  锁定 → 解锁 Reality 五入口 → 背景重锁 → resume → 进程重启锁定；launch target
  `PRODUCTION_REALITY_RELEASE`）。
- 双钥 APK 本地 SHA `897ca38b76fa120f4503f711b3fb862cd2bc0630d9e51af98f8e336e4e66872f`
  与设备安装 SHA 一致；默认 APK `d1315f6f...` 与设备一致；设备最终恢复默认 Legacy 安装。

### 已知未满足项（不写成 PASS）

- `HUMAN_ACCEPTED = PENDING`；`ANDROID_REFERENCE_FREEZE = HOLD`；
  `PRODUCTION_CUTOVER = HOLD`。
- 参考板 `PDIG_ANDROID_LIGHT_VISUAL_REFERENCE_2026-10-05.jpg` 实测 320×213 且数据流损坏
  （Pillow：`broken data stream`），无法做像素级 diff；1536×1024 原图仍缺失。
- Now `需要处理 6`（attention + review）与 Me `待处理 3`（attention only）口径不同，
  两者各自真实但需 Human 决定文案；未静默改数。
- MEDIUM 平板 rail 仍为纯图标（有 contentDescription；展开标签只在 EXPANDED）。
- 851dp 高的手机上，1 条 Production 测试与 4 条 interaction 测试需要滚动才能看到目标；
  在 CI 914dp 视口全部通过。这是测试可见性脆弱，不是产品回归。
- 高级 Production 手动/导入/建立流程仍有部分技术术语，列入下一轮文案 pass。

### 交付物

- `docs/ui-vnext/R52_PLUS_FINAL_IMPLEMENTATION_REPORT.md`
- `docs/ui-vnext/R52_PLUS_VISUAL_ACCEPTANCE_MATRIX.md`
- `docs/ui-vnext/R52_PLUS_PRODUCTION_RUNTIME_REPORT.md`
- `docs/ui-vnext/R52_PLUS_LOCAL_TO_GITHUB_HANDOFF.md`
- `artifacts/runtime-evidence/2026-10-17-r61-plus/`（251 项，MANIFEST.json +
  EVIDENCE_SHA256SUMS.txt；手机 70 PNG / 平板 34 PNG / Expanded 11 PNG /
  Production 4 PNG + 2 个 rehearsal 目录）

---

## R52+ Round 2 — 五项 Rail 可读性与 Me 口径收口（2026-10-18）

### 改动

- **MEDIUM 平板 Rail**：80dp rail 仍然是 icon-first，但五个一级入口现在都有
  9sp 可见标签（现在 / 基础设施 / 变更 / 记录 / 我），保持 48dp 触控目标；
  `TabletAdaptiveContractTest` 断言五个 label 全部存在。此前 MEDIUM 只有图标，
  用户必须靠图标记忆判断入口。
- **Me 口径**：`待处理 3` → `需关注 3`，连续性概览 `3 项待处理` →
  `3 项需关注`。Now 的 `需要处理 6` 仍表示“关注 + 待复核”的总数；Me 只显示关注项。
  数值未改，只消除两个页面的口径歧义。
- 无 Production 默认、LockGate、Canonical、安全策略变化。

### exact-source 实测（6b823fb6）

- `:app:testPreviewDebugUnitTest` / `:app:testProductionDebugUnitTest` / Preview
  build / androidTest build：PASS。
- 平板 `TabletAdaptiveContractTest` + `SourceCompleteScreenshotEvidenceTest`：
  PASS（含五 Rail label 断言；34 屏真实截图，GPU 地球存在）。
- 手机 70 张真实截图（含搜索），Me 显示 `需关注`。
- Production 权威测试 21/21 PASS（1080×2400@420）。
- `PRODUCTION_VNEXT_SECURE_REHEARSAL=PASS`；
  `PRODUCTION_VNEXT_RELEASE_DEFAULT_REHEARSAL=PASS`；
  默认 APK `e65a6435…`、cutover APK `df576561…`，本地与设备 SHA 一致。
- 证据重生成：261 个文件，`MANIFEST.json` + `EVIDENCE_SHA256SUMS.txt`。

### 仍未完成

- `HUMAN_ACCEPTED = PENDING`；`ANDROID_REFERENCE_FREEZE = HOLD`；
  `PRODUCTION_CUTOVER = HOLD`。
- 320×213 参考 JPEG 数据流损坏；1536×1024 原图缺失。
- 高级 Production 手动/导入/建立文案仍有技术术语；851dp 手机上少数测试需滚动
  （CI 914dp 全过）。这些不阻塞本轮 rail/Me 收口；高级文案已在 Round 3 收口。

---

## R52+ Round 3 — 高级 Production 消费者文案收口（2026-10-18）

- 最终源码 HEAD：`7993f29d4dafdffe4791c7bf450169dfcba1558e`。
- 覆盖：ProductionChangePlan（完成/版本文案）、Establish、Import、Maintenance、
  ManualRelationship、Review、ChangeEntry。
- 去除：`Plan Projection`、`Reality`、`Canonical v3`、`runtime registry`、
  `graphRevision`、`Proposal`、`authority`、`subtype` 等用户可见工程词；
  行为、闸门、失败关闭语义未变。
- 验证：JVM tests PASS；Production 权威测试 21/21 PASS（CI 等价视口）；
  `ProductionChangeStageSummaryTest` 更新为 `当前数据版本 / 分析基准`。
- 截图/Production 证据仍来自 `6b823fb6`；后续源码 delta 仅为 rail testTag 与
  Production 文案，不改变已采集的 Now / Me / lock / cutover 画面。
- 仍保留：851dp 测试可见性；参考板损坏；Human Acceptance / Freeze / Cutover
  PENDING / HOLD / HOLD。

---

## R52+ Round 4 — Expanded（1280×800dp）真实视觉证据（2026-10-18）

- 最终源码 HEAD 保持 `7993f29d`；本轮**没有改源码**，只补 Expanded 断点证据。
- 在 `pdig_tablet_api36` 上设置 2560×1600 @320（1280×800dp 横屏），
  `TabletAdaptiveContractTest` **5/5 OK**，包括在 800dp 会被 skip 的两个
  EXPANDED-only 三栏 Change 投影测试。
- 新增 `tablet-expanded/` 11 张真实 PNG + `MANIFEST.json`：
  Now / Infrastructure / Cards / Cards-selected / Card-detail / Change /
  Change Phone Current / Transition / After / Records / Me。
- 观察到：五项 Rail 标签可见；Cards 有右侧详情预览；Change Phone 是
  Current / Transition / After 三投影；After 明确显示“计划”且未验证服务仍待处理。
- 主 MANIFEST 更新为 **251 项**（70 phone / 34 tablet / 11 Expanded / 4 Production）。
- 仍保留：851dp 测试可见性；参考板损坏；Human Acceptance / Freeze / Cutover
  PENDING / HOLD / HOLD。

---

## R52+ Round 5 — 851dp 手机测试收口（2026-10-18）

- 最终源码 HEAD：`8fef80307c86b89958f82798f61d3ea3fab386c1`（仅 androidTest）。
- 在 1080×2340 @440（851dp 高）上：
  - Production 权威测试 **21/21 PASS**；
  - `SourceCompleteInteractionContractTest` **17/17 PASS**；
  - 合计 **38/38 PASS**，此前 851dp 的 4 类失败全部消除。
- 修复方式：对 LazyColumn 的 change-entry 先 `performScrollToNode`；多节点文本用
  `onAllNodesWithText(...).onFirst()`；手机宽度改断言 compact orbit +
  `pdig.change.projection.after`，不再要求只存在于 MEDIUM/EXPANDED 的
  `pdig.change.new`；Records 的底部说明先 `performScrollTo()`。
- 没有删除测试、没有降低产品断言；这些测试在 CI 914dp 仍通过。
- 证据截图仍来自 `7993f29d`；`8fef8030` 只改测试代码，不改变任何渲染页面。

---

## R52+ Round 6 — Production 真实运行文案审计与高级页证据（2026-10-18）

- 最终源码 HEAD：`226e8468fa08a517684743e0999ad029a012e915`（脚本断言收口；`302a65d6` 为 R24/R25 文案 +
  手机取证脚本对齐；此前 `c035ce9a` 为 Production 主页面文案）。
- 在真实安装的 Production VNext 上运行并逐屏检查，发现并修复主页面未覆盖的
  残余工程词：
  - Me：`图谱修订` → `数据版本`；
  - Me：`PHONE_NUMBER / EMAIL_ADDRESS` → `手机号 / 邮箱`；
  - Me：`所有写入走正式 authority` → `所有写入都经过正式确认`；
  - 建立 Hub：`wechat_statement` → `微信账单`；
  - 复核空态：`空队列不代表图谱完整` → `不代表已记录关系完整`；
  - 手工关系：`FailureDomain / RecoveryCycle / ProviderPolicy / Continuity engine`
    → `故障影响 / 恢复路径 / 服务商规则 / 连续性分析`；
  - Preview R23–R25 的 `authority` / `Reality` / `subtype` / `From/To` /
    `runtime relation registry` / 原始 capability 枚举同步消费者化；
  - 对齐 `ui_vnext_pixel_capture.py` 与 R24/R25 测试，重新采集手机 70 屏。
- 行为、闸门、Schema、Production 默认未变；JVM tests PASS；38/38 contracts PASS；
  手机 capture 脚本在 302a65d6 重新跑通（EXIT=0）。
- 新增 `production-advanced/` 4 张真实 PNG + XML + manifest：
  Me / 建立 Hub / 手工关系 / 复核空态。证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 7 — 1.3× 动态字号真实运行与修复（2026-10-18）

- 最终源码 HEAD：`b85c7a579939e5466a086fd751eae770fd0a6d0d`。
- 在真实手机 1080×2340@440、`font_scale=1.3` 下逐屏运行，发现并修复：
  - 地球地区 chip `中国大陆` 被截断为 `中国…`：chip 尺寸按 fontScale 放大；
  - Now 四张资产卡在单行溢出/第四张被裁：>1.15× 改为 2×2 资产栏；
  - Me 身份 mini 卡的 `恢复用途 · 唯一性未知` / `受信任` 被固定 66dp 裁掉：
    > 1.15× 时 mini 卡 108dp、号码卡 224dp，文本 ellipsis + 2 行。
- 1.0× 分支不变；JVM tests PASS。
- 新增 `font-scale-1.3/` 6 张真实 PNG + XML + manifest（Now / Infrastructure /
  Cards / Card detail / Change / Me），证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 8 — 手机横屏 851×393dp 与短高度 Rail（2026-10-18）

- 最终源码 HEAD：`32541cc0c98ecf4fd2621594fdbf8608cffa96d8`。
- 在 2340×1080@440（851×393dp）真实横屏下发现：宽度进入 EXPANDED，但 393dp
  高度容不下底部对齐的 `数据源 / 设置`，次级入口被裁切。
- 修复：`NavigationRail` 使用 `BoxWithConstraints`；高度 <600dp 时 Column 可滚动
  并跳过 weight spacer，所有一级/次级入口可达；高平板保持原底部对齐。
- 新增 `phone-landscape/` 4 张真实 PNG + XML + manifest
  （Now / rail-scrolled / Infrastructure / Change），证据合计 **344 项**。
- JVM/编译 PASS；1.0 纵屏与平板布局不变。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 9 — 平板 MEDIUM 1.3× 真实运行（2026-10-18）

- 源码 HEAD 保持 `32541cc0c98ecf4fd2621594fdbf8608cffa96d8`；本轮为验证，无源码改动。
- 在 1200×1920@240（800×1280dp MEDIUM）、`font_scale=1.3` 下运行：
  - Now：五项 Rail 标签、地球、四计数正常；
  - Me：身份卡 hint、六计数网格正常；
  - Change / Change Phone：MEDIUM 单列，Tabs、阶段行、服务列表不裁切。
- 未发现新的布局缺陷；平板 1.3× 可读。
- 新增 `tablet-font-scale-1.3/` 4 张真实 PNG + XML + manifest，证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 10 — 1.5× 无障碍字号真实运行与修复（2026-10-18）

- 最终源码 HEAD：`edc8b2f2089c04ec95cbae0046bd38ff264ad050`。
- 在 1080×2340@440、`font_scale=1.5` 下发现并修复：
  - Now 的 `需要处理 6` badge 竖排三行：greeting Column 加 weight，badge 单行；
  - 副标题被裁：允许两行；
  - 预览底部导航文字被 68dp 固定高度裁切：>1.15× 提高到 84dp，并去掉
    双重 `navigationBarsPadding`；
  - Me 两列身份卡在 1.5× 下 email/hint 被裁：>1.35× 改为全宽堆叠
    （号码卡 180dp，email/device 卡 136dp）。
- 1.0/1.3 分支不变；JVM tests PASS。
- 新增 `font-scale-1.5/` 4 张真实 PNG + XML + manifest，证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 11 — 平板 MEDIUM 1.5× 真实运行与修复（2026-10-18）

- 最终源码 HEAD：`e202a34966f9c04062bd14f0f6473ef9b821518d`。
- 在 1200×1920@240（800×1280dp）、`font_scale=1.5` 下发现：
  - 顶部区块标题被省略为 `现…`，因 PDIG 字标与搜索占用整行；
  - 隐私 chip `隐私遮蔽已关闭` 换行并覆盖锁图标。
- 修复：>1.15× 隐藏 PDIG 字标（保留 P 标记）；隐私 chip 缩短为 `已遮蔽 / 未遮蔽`。
- 1.0/1.3 分支不变；JVM/build PASS。
- 新增 `tablet-font-scale-1.5/` 4 张真实 PNG + XML + manifest，证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 12 — Expanded 1.5× 真实运行与修复（2026-10-18）

- 最终源码 HEAD：`fe60a62245db17e5fba4d8dc2bbf399ae26c881f`。
- 在 2560×1600@320（1280×800dp EXPANDED）、`font_scale=1.5` 下发现：
  - Now 三栏标题重叠（其他需要你处理 / 进行中的变更 / 即将到来挤在一行）；
  - Change Phone 六阶段 Rail 标签互相覆盖。
- 修复：>1.15× 时 Now 改用单列区块；Change Phone 改用 CompactStepper 与
  CompactContinuityScene，即使宽屏也不强行三栏。1.0/1.3 不变。
- 新增 `expanded-1.5/` 4 张真实 PNG + XML + manifest，证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 14 — Production VNext 1.5× 真实运行与修复（2026-10-18）

- 最终源码 HEAD：`7aaa612c6a6dfdd0ef431a8a67879f1caef63f96`。
- 在 1080×2400@420、`font_scale=1.5` 的真实 Production VNext（双钥调试入口）下：
  - 发现共享 BottomNav 的五个标签被系统手势 inset 裁切；
  - 修复：`navigationBarsPadding()` 放在 80/96dp 高度之前，让 inset 位于内容外。
  - 1.0 复核：标签完整，无回归。
- Production Records 为 `FLAG_SECURE`，截图为黑色属于安全策略；XML 证明页面已渲染，
  未尝试绕过该 flag。
- 新增 `production-1.5/` 3 张可读 PNG + 1 张安全黑屏证明 + XML + manifest，
  证据合计 **344 项**。
- 仍保留：参考板损坏；Human Acceptance / Freeze / Cutover PENDING / HOLD / HOLD。

---

## R52+ Round 16 — 用户批准与 Production 双钥 Cutover（2026-10-18）

用户明确批准：1 视觉验收、2 Android Reference Freeze、3 Production Cutover。

- 源码树：`7aaa612c6a6dfdd0ef431a8a67879f1caef63f96`。
- 双钥 release APK（非生产测试签名）：
  - BuildConfig：`release` / `DEBUG=false` / `vnext` / `true`；
  - APK SHA-256：`cd8afab1e5981ac844c55a648c75c921016d84fcd5a221efc997a91e0be99d9c`；
  - 安装后 base.apk 哈希与 candidate 一致；
  - 无 extra 启动：LockGate → Production VNext，五项一级入口存在；
  - 旧/回滚 control：`287afd58…`，无 extra 启动进入 Legacy，回滚安装验证通过。
- 仓库 Gradle 默认仍为 `legacy` / `false`；cutover 由 artifact 携带，未改路由逻辑。
- `STORE_RELEASE = HOLD`：无生产 keystore，不能上架。
- 新增 `production-cutover/` 6 PNG + 4 XML + 2 BuildConfig dump + APK identity +
  2 build logs + manifest，证据合计 **344 项**；Freeze 记录：
  `docs/ui-vnext/ANDROID_REFERENCE_FREEZE_2026-10-18.md`。
- 新增承认事项：参考板仍缺原图；master 文档仍缺。

---

## Android Production VNext — 本地最终运行验收（2026-10-28，exact HEAD `e68948d5`）

本轮只做验收与取证，未新增业务能力，**未发现 P0/P1 缺陷，产品源码 0 变更**。

- 远端基线：`e68948d54a21ca5c894a54e2435396fcd327daed`（`origin/feat/android-ui-vnext-translation`，开工时重新核验，与任务书一致）。
- 本地构建（用户目录工具链 JDK21 / Gradle 8.9 / SDK platform-36 / build-tools 36.0.0）：
  `:repos:test :app:testProductionDebugUnitTest :app:assembleProductionDebug :app:assembleProductionDebugAndroidTest`
  → `BUILD SUCCESSFUL in 14m 2s`；JVM 用例 **264 / 0 失败 / 0 跳过**。
- BuildConfig 实测：`PRODUCTION_UI_GENERATION="vnext"`、`PRODUCTION_VNEXT_CUTOVER_APPROVED=true`、`GIT_SHA=e68948d5`。
- 本地 APK：`com.pdig.app` 0.3.1(2)，SHA-256 `942358fdbc571ae24fd7eaa86b718898e20c1af451bed585ddb4207e72d234a7`，debug 证书（非上架件）。
- 运行时：本地 API36 模拟器在无 WHPX/Hyper-V 宿主上两次崩溃（`-accel-check`=6，qemu 0xC0000005），
  按已批准 fallback 使用 exact-HEAD CI 证据（run `40640200788`，phone 1.0 / 1.5 各 22 entries，
  `assertionsMissing=[]`、`humanReview=NOT_RUN`）。
- 语义验收 PASS：三条 Change boundary、Device truthful empty、Make-Before-Break 七状态、
  stale fail-closed（stale 页无 `记录完成这一步`/`确认验证这一步`）、reanalysis delta（6→8，新增 1）、
  Records 三时钟（`发生时间未记录 · 记录于 …`、`验证证据未记录`）、FLAG_SECURE、五项一级入口含"我"、
  System Back 真实历史、Header Up 父级映射（静态）。
- 未验收（如实标注）：`PRODUCTION_ANDROID_TEST_RUN`、Medium/Expanded、真机、隐私遮罩运行时、像素级视觉
  （本会话无图像读取能力 + FLAG_SECURE）。
- 状态：`HUMAN_VISUAL_CANDIDATE = READY`、`HUMAN_VISUAL_ACCEPTANCE = NOT_RUN`、
  `ANDROID_REFERENCE_FREEZE = HOLD`、`STORE_RELEASE = HOLD`、`PR_MERGED = NO`。
- 详细报告：`LOCAL_FINAL_REPORT.md`；证据实体已入库（`8bf7431d`，103 文件 / 4.02 MB / 44 PNG / 44 XML，无 APK 二进制）：
  `artifacts/runtime-evidence/local-final-e68948d/`（含 `EVIDENCE.md` 与 `analysis/xml-bounds.csv`）。
