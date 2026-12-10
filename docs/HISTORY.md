# HISTORY — 已从工作树移除的历史文档

> 这个文件只做一件事：说明**哪些文档曾经存在、为什么被移除、怎么找回来**。
> 它不是真相源，也不记录当前状态；当前状态见 `docs/status/WORK_STATUS.md`，契约见 `spec/` 与 `docs/design/CANONICAL_DESIGN.md`。

## 规则

一次性产物不进仓库：轮次报告、审计快照、构建日志、交接文档、证据清单、验收矩阵、分支合并记录 —— 这些内容的价值随时间归零，留在工作树里只会让人误读成现状。

**需要保留的是**：治理规则（`AGENTS.md`）、产品语义（`docs/design/CANONICAL_DESIGN.md` / `spec/`）、当前目标（`GOAL_*`）、当前状态与阻塞（`docs/status/WORK_STATUS.md` / `docs/status/BLOCKERS.md`）、仍然有效的契约与运行手册（`docs/*_POLICY.md`、`docs/*_RUNBOOK.md`、`docs/*_CONTRACT.md`、`SECURITY.md`、`docs/legal/PRIVACY_POLICY_DRAFT.md`）。

## 怎么找回

```bash
git log --diff-filter=D --oneline -- docs/NETWORK_AUDIT.md   # 找到删除它的提交
git show <commit>^:docs/NETWORK_AUDIT.md                     # 取回内容
```

## 2026-12-09 移除清单

53 个文件，约 3.6k 行。删除前逐一核对：没有代码或 CI 引用它们，且内容要么是某一轮的时间点记录，要么描述的是已经不复存在的技术栈。

| 文件                                                       | 原标题                                                                    | 最后修改   | 行数 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- | ---------- | ---- |
| `docs/CLEAN_CLONE_REPORT.md`                               | CLEAN_CLONE_REPORT.md — Clean Clone 模拟（RC PHASE AJ）                   | 2026-09-24 | 19   |
| `docs/FAIL_CLOSED_MATRIX.md`                               | FAIL_CLOSED_MATRIX.md — 失败封闭矩阵（Engineering Baseline V1）           | 2026-09-14 | 26   |
| `docs/CROSS_PLATFORM_CONTRACT_AUDIT.md`                    | CROSS_PLATFORM_CONTRACT_AUDIT.md — 跨平台契约审计（RC PHASE Y）           | 2026-09-14 | 28   |
| `docs/NETWORK_AUDIT.md`                                    | NETWORK_AUDIT.md — 网络审计（RC PHASE AK）                                | 2026-09-12 | 31   |
| `docs/SECRET_SCAN_REPORT.md`                               | SECRET_SCAN_REPORT.md — Secret 扫描（RC PHASE O）                         | 2026-09-14 | 35   |
| `docs/UI_SOURCE_AUDIT.md`                                  | UI_SOURCE_AUDIT.md — UI 源码审计（RC PHASE T + U）                        | 2026-09-14 | 35   |
| `docs/CRYPTO_RC_AUDIT.md`                                  | CRYPTO_RC_AUDIT.md — Crypto RC 审计（RC PHASE R）                         | 2026-09-14 | 36   |
| `docs/TYPE_SAFETY_AUDIT.md`                                | TYPE_SAFETY_AUDIT.md — 类型逃逸审计（RC PHASE F）                         | 2026-09-14 | 47   |
| `docs/TYPE_SAFETY_BASELINE.md`                             | TYPE_SAFETY_BASELINE.md — Type Escape 审计基线（Engineering Baseline V1） | 2026-09-14 | 34   |
| `docs/PRIVACY_DATAFLOW_AUDIT.md`                           | PRIVACY_DATAFLOW_AUDIT.md — 隐私数据流审计（RC PHASE Q）                  | 2026-09-14 | 59   |
| `docs/PRIVACY_RELEASE_AUDIT.md`                            | PRIVACY_RELEASE_AUDIT.md — PDIG 发布隐私审计（Production RC V1）          | 2026-09-14 | 93   |
| `docs/FRONTEND_ARCHITECTURE_AUDIT.md`                      | FRONTEND_ARCHITECTURE_AUDIT.md — PDIG 前端架构审计（Production RC V1）    | 2026-09-14 | 165  |
| `docs/HARMONY_TOOLCHAIN_AUDIT.md`                          | HARMONY_TOOLCHAIN_AUDIT.md — HarmonyOS 工具链与工程就绪度审计             | 2026-09-24 | 207  |
| `docs/ANDROID_PERMISSION_AUDIT.md`                         | ANDROID_PERMISSION_AUDIT.md — Android 权限审计                            | 2026-09-15 | 96   |
| `docs/SECURITY_PRIVACY_REGRESSION_MATRIX.md`               | SECURITY_PRIVACY_REGRESSION_MATRIX.md — 安全/隐私回归矩阵                 | 2026-10-13 | 24   |
| `docs/HARMONY_BUILD_REPORT.md`                             | HARMONY_BUILD_REPORT.md — HarmonyOS 真实构建报告                          | 2026-09-24 | 169  |
| `docs/ANDROID_BUILD_REPORT.md`                             | ANDROID_BUILD_REPORT.md — Android 原生核心真实构建报告                    | 2026-09-24 | 268  |
| `docs/PERFORMANCE_BASELINE.md`                             | PERFORMANCE_BASELINE.md — 性能基线（Engineering Baseline V1）             | 2026-09-14 | 37   |
| `docs/MVP03_MIGRATION_MATRIX.md`                           | MVP03_MIGRATION_MATRIX.md — 迁移矩阵（Freeze §56–§61）                    | 2026-09-14 | 35   |
| `docs/MVP03_TEST_MATRIX.md`                                | MVP03_TEST_MATRIX.md — 测试矩阵（MVP03）                                  | 2026-09-14 | 56   |
| `docs/TEST_MATRIX_MVP02.md`                                | TEST_MATRIX_MVP02.md（MVP02 测试矩阵 → 实测映射）                         | 2026-09-14 | 74   |
| `docs/RELEASE_VERSION_MATRIX.md`                           | RELEASE_VERSION_MATRIX.md — PDIG 版本矩阵（Production RC V1）             | 2026-09-24 | 96   |
| `docs/VERSION_MATRIX.md`                                   | VERSION_MATRIX.md — 版本矩阵（RC PHASE AG）                               | 2026-09-14 | 25   |
| `docs/UTS_COMPILE_VERIFICATION.md`                         | UTS_COMPILE_VERIFICATION.md — UTS 三端编译验证                            | 2026-09-15 | 100  |
| `docs/IOS_MAC_HANDOFF.md`                                  | IOS_MAC_HANDOFF.md — iOS Mac 交接（RC PHASE X）                           | 2026-09-12 | 50   |
| `docs/runtime/RUNTIME_PAGE_INVENTORY.md`                   | RUNTIME_PAGE_INVENTORY.md                                                 | 2026-09-26 | 130  |
| `docs/user/GETTING_STARTED.md`                             | 快速开始                                                                  | 2026-09-27 | 72   |
| `docs/user/IMPORT_GUIDE.md`                                | 导入指南                                                                  | 2026-09-27 | 49   |
| `docs/user/SCENARIO_GUIDE.md`                              | 场景指南                                                                  | 2026-09-27 | 77   |
| `docs/user/IDENTITY_RECOVERY_GUIDE.md`                     | 身份与恢复指南                                                            | 2026-09-27 | 51   |
| `docs/user/BACKUP_RESTORE_GUIDE.md`                        | 备份与恢复指南                                                            | 2026-09-27 | 55   |
| `docs/user/PRIVACY_AND_SECURITY.md`                        | 隐私与安全                                                                | 2026-09-27 | 43   |
| `docs/uiux/LOCAL_DOWNLOAD_AUDIT.md`                        | LOCAL_DOWNLOAD_AUDIT.md                                                   | 2026-09-28 | 30   |
| `docs/uiux/LOCAL_ENV_INVENTORY.md`                         | LOCAL_ENV_INVENTORY.md                                                    | 2026-09-28 | 49   |
| `docs/uiux/UIUX_SKILL_USAGE_AUDIT.md`                      | UIUX_SKILL_USAGE_AUDIT.md                                                 | 2026-09-28 | 58   |
| `docs/uiux/PDIG_UIUX_BASELINE_AUDIT.md`                    | PDIG_UIUX_BASELINE_AUDIT.md                                               | 2026-09-28 | 86   |
| `docs/uiux/UIUX_IMPLEMENTATION_REPORT.md`                  | UIUX_IMPLEMENTATION_REPORT.md                                             | 2026-09-28 | 104  |
| `docs/uiux/UIUX_FINAL_ACCEPTANCE.md`                       | UIUX_FINAL_ACCEPTANCE.md                                                  | 2026-09-28 | 98   |
| `docs/uiux/PAGE_STATE_MATRIX.md`                           | PAGE_STATE_MATRIX.md                                                      | 2026-09-28 | 67   |
| `docs/uiux/PLATFORM_UIUX_PARITY_MATRIX.md`                 | PLATFORM_UIUX_PARITY_MATRIX.md                                            | 2026-09-28 | 47   |
| `docs/uiux/gallery/BEFORE_AFTER.md`                        | PDIG 0.3.1 UI/UX Refinement — BEFORE / AFTER 截图对照                     | 2026-10-02 | 71   |
| `docs/web-vnext/NEXT_SESSION_PROMPT.md`                    | 新会话开场提示词                                                          | 2026-12-06 | 85   |
| `docs/web-vnext/BRANCH_DEEP_AUDIT.md`                      | Deep branch audit → main                                                  | 2026-12-06 | 146  |
| `docs/web-vnext/BRANCH_MERGE_LOG.md`                       | Branch audit → main                                                       | 2026-12-06 | 66   |
| `docs/web-vnext/WEB_BASELINE_EXACT_HEAD.md`                | Web — Baseline at exact head                                              | 2026-12-05 | 59   |
| `docs/web-vnext/WEB_BACKLOG_HANDOFF.md`                    | Web vNext — 接力文档                                                      | 2026-12-06 | 146  |
| `docs/web-vnext/WEB_DESIGN_SOURCE_LEDGER.md`               | Web vNext — Design Source Ledger                                          | 2026-12-05 | 61   |
| `docs/web-vnext/WEB_LIVING_INFRASTRUCTURE_FINAL_REPORT.md` | Web Living Infrastructure — Round Report                                  | 2026-12-06 | 214  |
| `docs/web-vnext/WEB_PRIVACY_MATRIX.md`                     | Web — Privacy Matrix                                                      | 2026-12-06 | 61   |
| `docs/web-vnext/WEB_REGION_PROJECTION.md`                  | Web — Region Projection & Lens                                            | 2026-12-06 | 75   |
| `docs/web-vnext/WEB_RUNTIME_INTEGRITY.md`                  | Web — Runtime Integrity (B1–B5)                                           | 2026-12-05 | 84   |
| `docs/web-vnext/WEB_CANONICAL_PARITY.md`                   | Web — Canonical Parity                                                    | 2026-12-05 | 102  |
| `docs/web-vnext/WEB_EARTH_RENDERING.md`                    | Web — GPU Earth Rendering                                                 | 2026-12-06 | 102  |

## 同轮第二批（根目录剩余项）

按同一判据又删 5 份，都是"当时是合同 / 登记表，现在已经有更权威或更新的载体"：

| 文件                                             | 原标题                          | 最后修改   | 行数 | 替代它的东西                                                                                               |
| ------------------------------------------------ | ------------------------------- | ---------- | ---- | ---------------------------------------------------------------------------------------------------------- |
| `CROSS_PLATFORM_CONFORMANCE_MATRIX.md`           | 跨端 Conformance 矩阵           | 2026-09-24 | 319  | `conformance/reports/`（CI 生成）+ `docs/goals/NATIVE_PARITY_MATRIX.md`                                    |
| `ANDROID_VISUAL_CONTRACT.md`                     | Android Human Main Set 视觉契约 | 2026-10-13 | 243  | `spec/ui-vnext/`、`docs/DESIGN_SYSTEM.md`、`docs/uiux/PDIG_UIUX_DIRECTION_FREEZE.md`                       |
| `NATIVE_EXTERNAL_BLOCKERS.md`                    | 外部 blocker 登记表             | 2026-09-24 | 54   | `docs/status/BLOCKERS.md`（同一批条目早已并入）                                                            |
| `PLATFORM_TRANSLATION_CONTRACT.md`               | 跨端翻译合同                    | 2026-10-02 | 57   | `spec/ui-vnext/` 与三端实现                                                                                |
| `个人数字基础设施图谱_…_v2.0-R1_…_2026-09-15.md` | 完整设计与工程母版 v2.0-R1      | 2026-09-15 | 2192 | `docs/design/CANONICAL_DESIGN.md`（产品语义）+ `spec/`（契约）+ `docs/goals/GOAL_PDIG_NATIVE_MIGRATION.md` |

`docs/platform/ANDROID_NATIVE_CORE_FREEZE.md` 保留：`harmony/` 的 `Entities.ets` / `Relations.ets` 与
`tools/codegen/generate.mjs` 直接引用它作为生成代码的依据。

同轮还移除了三个已失去依赖的产物：`docs/uiux/gallery/index.html`（引用的 `artifacts/runtime-evidence/...`
目录早已删除，整页都是断图）、`docs/web-vnext/WEB_LIVING_INFRASTRUCTURE_ACCEPTANCE_MATRIX.json`、
`docs/web-vnext/WEB_LIVING_INFRASTRUCTURE_VISUAL_MANIFEST.json`。

## 刻意保留的「旧」文档

- `docs/PERMISSION_AUDIT.md` —— 被 `spec/security/security-policy.md` 与 `store/` 引用，删掉会产生 spec 级死链；内容仍在生效范围内。
- `docs/FAIL_CLOSED_AUDIT.md`、`docs/LOGGING_AUDIT.md`、`docs/FLAKY_TEST_REPORT.md`、`docs/MUTATION_TEST_REPORT.md`、`docs/PERFORMANCE_SMOKE.md`、`docs/EVIDENCE_CAPABILITY_MATRIX.md` —— 被 `core/` 的测试、`eslint.config.js`、`ci.yml` 直接引用（作为阈值与理由的出处），删除会把代码注释变成死链。
- `docs/IOS_RELEASE_HANDOFF.md` —— 被 `platforms/ios/Package.swift` 引用。
- `docs/uiux/PDIG_UIUX_DIRECTION_FREEZE.md`、`docs/uiux/PDIG_DESIGN_SYSTEM.md`、`docs/DESIGN_SYSTEM.md` —— 被代码引用，是仍然生效的视觉方向与设计系统。
