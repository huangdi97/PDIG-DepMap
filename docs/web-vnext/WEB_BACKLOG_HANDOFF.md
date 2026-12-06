# Web vNext — 接力文档（BACKLOG + 现状）

> 目的：新会话从这里接手，不再重复讨论已经拍板的决策。
> 权威状态以本文件 + `WEB_LIVING_INFRASTRUCTURE_FINAL_REPORT.md` + `WEB_LIVING_INFRASTRUCTURE_ACCEPTANCE_MATRIX.json` 为准。

## 0. 环境与分支

- Worktree：`E:\AI\号卡管理\.worktrees\web-living-infrastructure`
- 分支：`feat/web-living-infrastructure-vnext`（base `origin/main` d834769a）
- PR：#10（draft，**未合并、未部署**）
- 最近提交：`893166e0`（矢量地球）
- 最近 CI：run 47542460196 — 六 job 全绿（Shared Core / Web source gates / chromium / firefox / webkit / visual matrix）
- 应用：`web/`（React + Vite + TS）；构建产物复制到 `website/app/`

### 常用命令（Windows PowerShell）

```powershell
cd 'E:\AI\号卡管理\.worktrees\web-living-infrastructure\web'

npm run dev                       # http://localhost:5173 ，?demo=1 载入 demo 现实
npm run typecheck
npm run build                     # 产物写到 ../website/app

$env:PW_CHANNEL='chrome'
npx playwright test --project=chromium --reporter=line
npx playwright test --project=firefox  tests/e2e/earth.spec.ts --reporter=line
npx playwright test --project=webkit   tests/e2e/earth.spec.ts --reporter=line

# core 侧（未改动 core 时可跳过）
cd ..\..\core; npm run check
```

### 单写者锁（重要）

应用是单写者模型：同一浏览器 profile 内第二个标签页会显示「PDIG 已在另一个标签页中打开」。

- 内置 Browser 面板与系统浏览器**可能是不同 profile**，也可能共享；遇到阻断先关掉旧 PDIG 标签再点「重新检查」。
- 该阻断页**无法截图**（截图接口超时是已知现象，不是页面错误）。
- 内置 Browser 面板对持续 rAF 渲染的 WebGL 画布截图会超时；用 Playwright 截图代替。

## 1. 已完成（已提交、已过 CI）

| 领域                                                                                                     | 状态                       | 证据                                                                               |
| -------------------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------- |
| 运行时完整性（命令串行化、fencing epoch 事务内校验、restore 原子化、绝对截止自动锁定、pagehide/BFCache） | DONE                       | `WEB_RUNTIME_INTEGRITY.md`；privacy-security.spec E2E-11/13/14                     |
| Canonical 解码器（`identity_anchor_profile` / `region_facts` / `maintenance_profile` + 249 ISO）         | DONE                       | 39 项一致性测试 + spec 同步门禁                                                    |
| 手机号变更资格（必须 `subtype=phone_number` 已确认）                                                     | DONE                       | 同上                                                                               |
| GPU Earth → **矢量地球**                                                                                 | DONE                       | `WEB_EARTH_RENDERING.md`（Round 3 段落）；earth.spec 三引擎 2/2                    |
| Region Lens（锚点投影 + 地区列表 + `?region=` 深链 + 地区抽屉）                                          | DONE                       | `WEB_REGION_PROJECTION.md`；`region.spec.ts` E2E-25a..e                            |
| Privacy 投影（长文本占位、移除原始 `fields_json`、`<Select>` 遮蔽、治理门控）                            | DONE                       | `WEB_PRIVACY_MATRIX.md`；`privacy-security.spec.ts` E2E-26                         |
| 四屏重构 Records / Import / Search / Me                                                                  | DONE                       | `screens.spec.ts` E2E-27..31；`layout-audit.spec.ts` 6 宽度 × 7 路由 + 搜索遮罩    |
| 维护编辑器 + occurrence 投影 + PresentationProfile                                                       | DONE                       | `maintenance.spec.ts` E2E-32..34（含 reload 持久化）                               |
| 无障碍收口 + 逐状态视觉证据 + CI 矩阵                                                                    | DONE（人眼验收仍 NOT_RUN） | `a11y.spec.ts` E2E-35..38；`states.spec.ts` E2E-39 → `artifacts/web-states/local/` |

## 2. 待办（按顺序逐项收口；①–⑤ 已在 2026-12-06 全部完成，证据见下表与 `BRANCH_MERGE_LOG.md`）

每项 Definition of Done：`typecheck` 通过 → 对应 e2e 通过（chromium 必跑，改动 GPU/布局时加 firefox+webkit）→ `npm run build` → 提交 → 推送 → CI 绿。

### ① `?region=` 深链 + 地区抽屉 —— 把 Region Lens 推到闭合

- 需求：`?region=HK`（以及 `#/…?region=`）打开时，Now/Infrastructure 的相关集合按地区过滤，且顶部有明确的"地区视角"标识与"回到全球"出口；点击地球锚点或地区列表项 → 打开地区抽屉（该地区的已确认对象、按 kind 分组、未记录项标注）。
- 不允许：把地区当成新的事实来源；过滤只作用于**已确认**实体；空结果必须显式写"没有该地区的已确认对象"，不得回退到未确认数据。
- 验收：`web/tests/e2e/region.spec.ts` —— 深链进入 → 选中态与列表一致；锚点点击 → 抽屉打开且对象数等于列表数；`?region=ZZ`（无数据）→ 空态文案 + 无锚点；`Region Lens` 状态更新为 PASS。
- 文件线索：`web/src/features/now/NowView.tsx`、`web/src/earth/EarthView.tsx`、`web/src/features/*`（Infrastructure 集合）、路由在 `web/src/app`（grep `hashchange` / `#/`）。

### ② Privacy 收口

- `<Select>` 的 option 标签不得泄露长文本（改为受控截断或改用受控列表）。
- masked 治理门控：`fields` 被 mask 时，UI 不得渲染其原值，渲染占位并保留可访问名称。
- 验收：`privacy-security.spec.ts` 增补断言（DOM 文本扫描不含明文样本），`WEB_PRIVACY_MATRIX.md` 更新为 DONE。

### ③ 四屏重构：Records / Import / Search / Me

- Records：对象→记录的分组、时间线语义（证据 ≠ 流水），空态与"未记录 ≠ 不存在"的措辞。
- Import：导入审查动线（会话内存 → fingerprint → 建议），禁止把原始行渲染进 DOM。
- Search：按节点/地区/能力检索，结果必须标注来源与确认状态。
- Me：身份锚点、地区事实、维护资料的入口（编辑在 ④）。
- 验收：每屏一条 e2e（含空态、含"未确认不出现"），layout audit 在 1440/1024/768/430/390/360 无溢出。

### ④ 维护资料编辑器 + occurrence 投影 + PresentationProfile 持久化

- 编辑器只写 `maintenance_profile` 的受控字段，走既有 command 通道（不得绕过 fencing/epoch）。
- occurrence 投影：到期项按状态分组，未知日期不得编造。
- PresentationProfile（地区视角/自转偏好等）持久化到 vault 内的 presentation 文档，不得写 localStorage 明文。

### ⑤ 收口项

- 响应式与无障碍：焦点顺序、aria-live 状态播报、对比度、`prefers-reduced-motion` 全量覆盖。
- 逐状态视觉证据矩阵：为每个 UI 状态（空/加载/降级/阻断/错误）产出截图并入库 `artifacts/`。
- CI：本分支的 lint/format/build 与 visual matrix 保持必需，新增 region/privacy 用例进矩阵。

## 3. 禁止事项（不要重犯）

- 不得把 `NOT_RUN` 写成 `PASS`；没有真机/没有 macOS 不得声明平台运行时通过。
- 不得弱化测试换取绿色：暂停不变式是"可见锚点位置 900ms 内不变"，自转是"恢复后 chromium 像素差"，不要加像素相等断言（CI 合成器抖动会假失败）。
- 不得引入新依赖或远端资源；纹理走 `scripts/sync-earth-assets.mjs` 的 sha256 门禁。
- 不得在 `web/` 手写会漂移的 spec 枚举；Canonical 语义只在 `spec/` 改。
- 子代理在本机环境易空转（两次实测：40+ 分钟零落盘）：需要委派时给极窄边界并在完成后核对 `git status`，不要让委派结果未经核对就当作已完成。

## 4. 交接检查表

```text
[x] PR #10 已合并 main (0ffd7c1c)   [x] publish-web 已发布 gh-pages
[x] chromium 全量 54 passed/1 skip（本地 @5f67787b）+ 修复后定向复跑全绿  [x] states 7/7
[x] CI 全绿见 PR #11 最终 run       [x] region 深链/抽屉
[x] privacy 收口                   [x] 四屏重构
[x] 维护编辑器/occurrence/展示偏好  [x] 视觉证据矩阵（本地）+ CI 矩阵
[ ] HUMAN_VISUAL_ACCEPTED（需人工）  [ ] 删远端分支/关 PR（需人工确认）
```

## 5. 分支审计 → 合并到 main（新会话第一件事）

审计时间点：`origin/main` = `d834769a`（默认分支确实是 `main`；`master` 是 main 的**祖先**，早已并入，不要把工作合到 master）。
判定方法：`git rev-list --left-right --count origin/main...origin/<b>` —— **左列 = main 有而分支没有；右列 = 分支有而 main 没有（右列才是待合并提交数）**。

实测分类（右列 = 未合并提交数）：

| 类别            | 分支                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 未合并       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 本工作          | `feat/web-living-infrastructure-vnext`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 10（PR #10） |
| 有待合并提交    | `feat/ios-ui-vnext-translation`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 31           |
|                 | `feat/web-vnext-product`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 7            |
|                 | `feat/android-gpu-globe-r12`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 6            |
|                 | `test/visual-baseline`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 5            |
|                 | `ci/contract-validators` / `docs/scope-and-ios-issue` / `test/wechat-e2e`                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 各 1         |
| 已完全并入 main | `closure/ios-xcuitest` `engineering/baseline-v1` `feat/android-production-release` `feat/android-ui-vnext-translation` `feat/global-quality-v0.1.0` `feat/mvp02-global-source` `feat/mvp03-living-graph` `feat/pdig-ui-vnext` `feat/pdig-uiux-refinement` `feat/pdig-v0.3.0` `feat/product-v0.2.0-usability` `feat/web-vnext` `fix/tablet-capture-swipe` `merge/main-into-android` `release/product-v0.1.0` `release/product-v0.1.1` `release/product-v0.2.0` `release/product-v0.3.1` `test/multiclient-runtime-visual-sweep` `master` | 0            |
| 特殊            | `gh-pages`（站点产物，永不合并进 main）                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 7            |

左右列都要在新会话里重跑确认，不要照抄本表。

### 合并纪律（逐分支执行，不许一把梭）

1. 先 `git fetch --all --prune`，逐分支重跑 `rev-list --left-right --count`，右列 > 0 才进入合并。
2. 看右列提交到底改了什么：`git log --oneline origin/main..origin/<b>`、`git diff --stat origin/main...origin/<b>`。
   只要触及 `core/`、`spec/`、`fixtures/`、`conformance/` 的语义，就必须补跑 `core/npm run check` 与 `node tools/conformance/run.mjs`。
3. worktree 里 `git merge --no-ff origin/<b>`，冲突逐个人工解决；禁止 `-X ours/theirs` 一把梭，禁止强推 main。
4. 合并后必须绿：`core/npm run check` + `web/npm run typecheck` + chromium e2e；任何一项不过就 `git merge --abort` 并记录原因。
5. 一次一个分支、一个 PR，CI 绿再合，结果回写本文件。
6. 删远端分支必须单独确认（不可逆），不顺手删。
7. 冲突无法判断语义时停下来问，不要猜。

### 已知风险

- "1 个未合并提交"的老分支多半是历史文档/截图尾提交，可能已被后续取代：判定过期就只记录、不合并。
- `feat/ios-ui-vnext-translation`（31 个提交、落后两千余）风险最高，放最后单独评审。
- Android/iOS 分支合并后不得声称 `IOS_BUILD` / `*_RUNTIME` 通过：本机没有 macOS 与真机。
