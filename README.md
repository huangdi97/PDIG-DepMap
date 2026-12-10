# PDIG / DepMap — 个人数字依赖图

> 换卡、换号、换邮箱、注销账户之前，先看清三件事：哪些账户与支付路径会受影响、哪些关系还没被确认、应该先处理什么。

这个仓库不是记账软件，也不是密码管理器。它只做一件事：把你**亲手确认过**的数字依赖记下来；当你想动其中任何一环时，如实告诉你影响面——不确定的部分保持"未知"，不替你猜。

两条边界先说死：

- 不会从账单里"推断"出你必须处理什么。机器只能提出可能性，判断权在你。
- 默认不联网、不需要账号、没有遥测；**唯一出站**是你自己选择并填写的 WebDAV 端点，且只发送已加密的备份文件（见「隐私与网络」）。

---

## 装上或打开就能看

| 入口                                                         | 是什么                                                                 | 现在能到什么程度                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------- |
| [Releases] → `PDIG-Android-vNext-Production-Debug-<sha>.apk` | **真实产品面**：本地加密库、真实导入 → 提案 → 确认、真实变更计划与验证 | debug 签名，可自装；未做真机验收   |
| 同一个 Releases 页 → `…Preview-<sha>.apk`                    | 视觉 / 触感评审包，合成参考数据，不连接也不写入你的数据                | 每个 HEAD 唯一包名，可与上一版并存 |
| <https://huangdi97.github.io/PDIG-DepMap/>                   | 浏览器参照实现：同一套语义在 Web 上跑一遍                              | 由 `main` 上的构建自动发布         |
| `spec/`                                                      | Canonical 真相源（Domain / Schema / 影响语义 / UI 契约）               | 三端实现不得自行改变语义           |

两个 APK 的 applicationId 不同（`com.pdig.app` / `com.pdig.app.preview.p<sha>`），可以同时装在手机上。两者都是 debug 签名产物，**不是商店发布包**。

[Releases]: https://github.com/huangdi97/PDIG-DepMap/releases

### 直接下载（不用管 tag）

[**下载 production APK**](https://github.com/huangdi97/PDIG-DepMap/releases/latest/download/PDIG-Android-Production-debug.apk) —— 这条链接固定不变，永远指向最新一版。

> 需要说明的是：GitHub 的 `latest` **只解析非 prerelease 的 release**（早先标的 `--prerelease`，所以这条链接一度是 404）。
> 现在 release 标记为 latest 仅仅是为了让直链稳定；版本本身仍是 debug 签名的评估包，未做真机验收，也不是 `STORE_READY`。

> 为什么 release 页面的 URL 里一定有 tag：GitHub 的 Release 必须绑定一个 tag，tag 是版本锚点，历史版本靠它定位，所以每个 release 都在 `/releases/tag/<tag>` 下。
> 但 `releases/latest/download/<固定文件名>` 由 GitHub 解析到最新的、既非 draft 也非 prerelease 的 release；文件名固定，因此可以不写 tag 而长期有效 —— 上面那条就是。
> 每版 release 里同时保留带 sha 的文件名，便于核对具体是哪一版。

### 界面上是什么样

> 以下截图来自 `?demo=1` 的示例现实，不是任何人的真实数据。

| 变更中心                                                         | 导入与提案                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![变更中心：已分析的计划、影响与待验证项](docs/media/change.jpg) | ![导入：文件只在本地解析，产出等待你确认的提案](docs/media/import.jpg) |
| ![现在：地球、地区胶囊与「需要处理」](docs/media/now.jpg)        | ![地区视角：只收敛已确认的对象](docs/media/region.jpg)                 |

---

## 它回答的问题长什么样

以"这张卡要换了"为例，完整链路是这样的：

1. **建立基础设施** —— 导入一份账单（CSV + 显式列映射）。系统只产出**提案**：它认为这一行可能意味着什么。
2. **你逐条确认** —— 只有你点过的东西才成为依赖；机器永远不能把任何一条标成"必需"。
3. **建一个变更计划** —— 选择"更换 / 注销这张卡"，系统沿已确认的关系做影响模拟。
4. **看影响面** —— 哪些账户的支付路径会断、哪些只是"未知"、哪些需要先解绑再换。
5. **执行并验证** —— 计划里每一步可以被标记完成，但"完成"不等于"已验证"，两者永远分开记账。

![数据流：账单 → 观测 → 提案 →（你确认）→ 依赖事实 → 影响面 → 执行；完成 ≠ 已验证](docs/media/flow.svg)

这张图就是产品的边界：左边是机器能看见的，中间那道蓝色虚线只有你能过，右边才是现实。`required`、"必须处理"永远长在右边。

---

## 四条不变量（是系统约束，不是口号）

1. **Observation ≠ Dependency** —— 账单里出现过一次，不等于你现在依赖它。
2. **Proposal ≠ Reality** —— 机器只能提出"可能意味着什么"，只有人能把它变成事实。
3. **记录缺失 ≠ 现实中不存在** —— 没记录的部分保持未知，系统不补、不猜、不吓唬你。
4. **done ≠ verified**；且 **`required` 只能由人确认** —— 任何"必须处理"的结论都必须能追溯到已确认的现实状态，置信度、模糊商户匹配、单笔观测都不能直接产生它。

---

## 跑起来

### Web（最快看到东西）

```bash
cd web
npm ci
npm run dev        # http://localhost:5173/?demo=1   （?demo=1 载入示例现实，不写生产库）
npm run check      # format + lint + typecheck + vitest + boundary + remote-asset 门禁
npm run e2e:chromium
npm run build:web  # 生成 website/app，即 gh-pages 上那份静态产物
```

Web 端刻意没有 GPU / WebGL：地球是一张离线烘焙好的球体图（由 Android 着色器移植生成），地区连线用 SVG 画。

### Android（产出可安装 APK）

```bash
cd android
./gradlew :app:testDebugUnitTest :app:assembleDebug     # 前置：JDK 21 + Android SDK 36
./gradlew :app:assembleProductionDebug                  # 真实产品面（production flavor）
```

也可以直接从 [Releases] 下载现成包。

### 一致性与门禁

```bash
node tools/codegen/generate.mjs --check   # spec → Kotlin/Swift/ArkTS 枚举是否与 spec 一致
node tools/conformance/run.mjs            # 三端 conformance；结果写到 conformance/reports/*.json（不入库）
cd core && npm run check                  # legacy TS 参照实现的完整门禁
```

`conformance/reports/` 每次运行重新生成，所以仓库里不保存它——历史结果请查对应 CI run。

---

## 当前状态（照 CI 说，不照愿望说）

| 端                          | 代码     | 构建                      | 自动化测试                                     | 真机 / 设备                                         |
| --------------------------- | -------- | ------------------------- | ---------------------------------------------- | --------------------------------------------------- |
| Android（Kotlin / Compose） | 有       | CI `assembleDebug`        | JVM 单测 + conformance；模拟器像素证据 4 组    | 未做真机验收                                        |
| iOS（Swift / SwiftUI）      | 有       | CI 内 macOS 构建          | Swift 测试；模拟器 XCUITest（iPhone + iPad）   | 未做真机验收                                        |
| HarmonyOS（ArkTS / ArkUI）  | 有       | CI 只做静态校验（无 SDK） | 容器 golden 向量 / 语义镜像 / 第三方哈希       | CI 未构建、未运行；历史本机构建见 `docs/HISTORY.md` |
| Web（React / TypeScript）   | 有       | `npm run build`           | vitest + Playwright（chromium）                | 浏览器，不是设备                                    |
| `core/`（旧 TS 域）         | 冻结参照 | —                         | 全量门禁（含 property / mutation / db 完整性） | 只作行为 Oracle，不再前进                           |

状态词表：`IMPLEMENTED` → `COMPILED` → `TESTED` → `DEVICE_VERIFIED` → `STORE_RELEASE`，不得越级，也不得把"理论支持"写成"已验证"。**目前没有任何一端达到 `STORE_RELEASE`。**

---

## 仓库结构

| 路径             | 角色                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `spec/`          | **Canonical 真相源**：domain / schema / security / 影响语义 / UI 契约                                                             |
| `fixtures/`      | 三端共享的 golden fixtures                                                                                                        |
| `conformance/`   | 一致性清单；`reports/` 由 runner 生成，不入库                                                                                     |
| `tools/`         | `codegen`（spec → 三端枚举）与 conformance runner                                                                                 |
| `android/`       | Kotlin + Compose 应用（`app/` UI、`core/` 领域、`repos/` 适配）                                                                   |
| `platforms/`     | 平台安全层：Android AAR（crypto / SQLCipher）、iOS `Package.swift`、Harmony ArkTS                                                 |
| `ios/`           | Swift + SwiftUI 应用与 XCUITest                                                                                                   |
| `harmony/`       | ArkTS + ArkUI 应用（DevEco Stage 模型）                                                                                           |
| `web/`           | 浏览器参照实现，同一套语义在 Web Worker 里跑                                                                                      |
| `desktop/`       | Compose Desktop 参考端                                                                                                            |
| `core/`          | **LEGACY_REFERENCE**：旧 TypeScript 域实现 + 全量门禁，作行为 Oracle                                                              |
| `app/`           | **LEGACY_REFERENCE**：旧 uni-app x 版本，只作行为对照，不随生产演进                                                               |
| `store/`         | 商店文案与隐私披露矩阵                                                                                                            |
| `website/`       | gh-pages 发布产物（由 `web` 构建生成）                                                                                            |
| `local_private/` | 只放了一个 README —— 真实账单永不入库                                                                                             |
| `docs/`          | 分主题材料：`design/` `goals/` `status/` `quality/` `platform/` `legal/` `ops/`；轮次报告不入库，见 [HISTORY.md](docs/HISTORY.md) |

**变更顺序强制**：改 `spec/` → 重新生成 `fixtures/` 与 conformance 期望 → 改三端实现 → 跑 conformance → 更新 parity matrix。任何一端都不得先改行为再补规范。

---

## 隐私与网络

- **默认无后端、无账号、无遥测、无广告、无云同步**（`AGENTS.md` §16）。
- **唯一的出站**：你可以选填一个**自己的** WebDAV 地址（坚果云、Nextcloud、群晖等），把**已加密的 `.depmap`** 传上去或取回来。它必须满足 `spec/sync/webdav-v1.md`：只发密文、只在点击时发生、端点只由你填写、冲突不自动解决、凭据进系统密钥库。要不要用、用哪个都是你的决定，随时可以不用。
- 端点方能看到的是密文大小、传输时间和你当时的 IP —— 它解不开内容（口令不出设备），但它确实知道"发生过一次传输"。这一点不打算含糊。
- 数据只在设备本地：Android / iOS 用 SQLCipher + Keystore / Keychain，Harmony 用 ArkData 加密 + HUKS。
- 导入的账单只存在于内存会话，结束即销毁；持久化的只有指纹、证据摘要和你确认过的图实体。
- 日志里不出现原始账单行、来源流水号、密钥材料、解密后的容器内容。
- `.depmap` 容器：Argon2id v19 → 32 字节密钥 → AES-256-GCM，AAD 用 RFC 8785 JCS；V1 不允许静默变更。
- 浏览器端只写你自己的浏览器存储；`?demo=1` 的示例现实与真实库完全隔离。

---

## 文档

仓库只保留长期有效的东西：治理规则、产品语义、当前目标与状态、仍然生效的契约与运行手册。轮次报告、审计快照、交接文档**不进仓库**（`AGENTS.md` §26）——想追溯用 git 历史，或看 [docs/HISTORY.md](docs/HISTORY.md) 里已移除文档的索引与取回命令。

- [AGENTS.md](AGENTS.md) —— 给 AI / 贡献者的长期工程约束（**先读它**）
- [CANONICAL_DESIGN.md](docs/design/CANONICAL_DESIGN.md) —— 产品与语义的权威定义（技术栈部分已被 AGENTS §24.5 覆盖）
- [GOAL_MVP01.md](docs/goals/GOAL_MVP01.md) · [GOAL_PDIG_NATIVE_MIGRATION.md](docs/goals/GOAL_PDIG_NATIVE_MIGRATION.md) —— 当前交付目标与原生迁移计划
- [WORK_STATUS.md](docs/status/WORK_STATUS.md) —— 进展与证据（每轮更新）；[BLOCKERS.md](docs/status/BLOCKERS.md) —— 真正的外部阻塞
- [NATIVE_MIGRATION_STATUS.md](docs/goals/NATIVE_MIGRATION_STATUS.md) · [NATIVE_PARITY_MATRIX.md](docs/goals/NATIVE_PARITY_MATRIX.md) —— 三端迁移与一致性现状
- [QUALITY_GATES_V1.md](docs/quality/QUALITY_GATES_V1.md) —— Q0–Q19 门禁清单；[SECURITY.md](SECURITY.md) · [PRIVACY_POLICY_DRAFT.md](docs/legal/PRIVACY_POLICY_DRAFT.md)
- [FUTURE.md](docs/ops/FUTURE.md) —— 想做但**现在不做**的事（先写这里，不要写代码）
- [CONTRIBUTING.md](CONTRIBUTING.md) —— 提交与同步约定

---

## 许可

本项目采用 **MIT**，完整文本见 [LICENSE](LICENSE)。决策与取舍（包括"MIT 没有明示专利条款"这一点）记录在 [LICENSE_DECISION.md](docs/legal/LICENSE_DECISION.md)。第三方组件与内嵌地球纹理（NASA 公有领域影像）的来源见 [THIRD_PARTY_NOTICES.md](docs/legal/THIRD_PARTY_NOTICES.md) 与 `spec/ui-vnext/assets/ASSET_MANIFEST.json`。
