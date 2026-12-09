# PDIG / DepMap — 个人数字依赖图

> 在换卡、换号、换邮箱、注销账户之前，告诉你**哪些账户、支付路径和恢复方式会受影响**，以及**哪些关系还没有被确认**。

这个仓库不是记账软件，也不是密码管理器。它只做一件事：把你**亲手确认过**的数字依赖记下来，然后在你想动其中任何一环时，如实告诉你影响面——不确定的部分保持"未知"，绝不替你猜。

---

## 现在能看什么

| 入口                                                                                      | 是什么                                                                 | 状态                               |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------- |
| **<https://huangdi97.github.io/PDIG-DepMap/>**                                            | 浏览器参照实现：示例现实、零 GPU、零后端                               | 由 `main` 自动发布                 |
| [Releases](https://github.com/huangdi97/PDIG-DepMap/releases) → `…Production-Debug-*.apk` | **真实产品面**：本地加密库、真实导入 → 提案 → 确认、真实变更计划与验证 | debug 签名，仅供自装               |
| 同一个 Releases 页 → `…Preview-*.apk`                                                     | 视觉/触感评审包：合成参考数据，不连接也不写入你的数据                  | 每个 HEAD 唯一包名，可与上一版并存 |
| `spec/`                                                                                   | **Canonical 真相源**（Domain / Schema / UI 契约 / Fixtures）           | 三端实现不得自行改变语义           |

两个 APK 的 applicationId 不同（`com.pdig.app` / `com.pdig.app.preview.p<sha>`），可以同时装在手机上：
想走真实流程装第一个，只想看界面第二个就够。两者都是 debug 签名产物，**不是商店发布包**，也不联网、不需要账号。

---

## 三条不可违反的语义

1. **Observation ≠ Dependency** — 账单里出现过一次，不等于你现在依赖它。
2. **Proposal ≠ Reality** — 机器只能提出"可能意味着什么"，只有你能把它变成事实。
3. **记录缺失 ≠ 现实中不存在** — 没记录的部分保持未知，系统不补、不猜、不吓唬你。

推论：`required` 关键性只能由用户确认产生；任何"必须处理"的结论都必须能追溯到已确认的现实状态。

---

## 仓库结构

```
spec/                 Canonical 规范（Domain / Schema / UI 契约 / Fixtures 的唯一真相源）
android/              Kotlin + Compose 原生实现（生产端之一）
ios/                  Swift + SwiftUI 原生实现
harmony/              ArkTS + ArkUI 原生实现
web/                  浏览器参照实现（TypeScript，无 GPU、无后端）
core/                 LEGACY_REFERENCE / 行为 Oracle（旧 TypeScript 域，保留用于一致性对照）
fixtures/             三端共享的 Golden Fixtures
conformance/          跨端一致性检查与期望结果
tools/                codegen / conformance runner 等工程工具
```

**变更顺序强制**：改 `spec/` → 重新生成 `fixtures/` 与 `conformance/expected/` → 改三端实现 → 跑 conformance → 更新 parity matrix。任何一端都不得先改行为再补规范。

---

## 本地跑起来

### Android（产出可安装 APK）

```bash
cd android
./gradlew :app:assembleDebug        # 产物在 app/build/outputs/apk/**/*.apk
./gradlew :core:test :app:testDebugUnitTest
```

或者在 Actions 里下载，或直接用 [Releases](https://github.com/huangdi97/PDIG-DepMap/releases) 里的 Android 包。

### Web 参照实现

```bash
cd web
npm ci
npm run dev            # http://localhost:5173/?demo=1  （?demo=1 载入示例现实）
npm run preview        # 生产构建预览 http://localhost:4173
npm run check          # format + lint + typecheck + vitest + boundary + remote-asset 门禁
```

Web 端刻意**没有 GPU/WebGL**：地球是一张离线烘焙好的球体图（由 Android 着色器移植生成），地区连线用 SVG 绘制。

### 一致性

```bash
node tools/conformance/run.mjs       # 三端 conformance
cd core && npm run check             # 旧参照实现的完整门禁
```

---

## 隐私与网络

- **无后端、无账号、无遥测、无广告、无云同步**（MVP 默认策略）。
- 数据只在你设备本地：Android/iOS 用 SQLCipher + Keystore/Keychain，Harmony 用 ArkData 加密 + HUKS。
- `.depmap` 容器：Argon2id v19 → 32 字节密钥 → AES-256-GCM，AAD 用 RFC 8785 JCS，V1 不允许静默变更。
- 导入的账单只在内存中存在，会话结束销毁；持久化的只有指纹、证据摘要和你确认过的图实体。
- 日志里不出现原始账单行、密钥材料、解密后的容器内容。

---

## 状态声明

项目把"能力"拆成五个级别，缺一不可越级：`IMPLEMENTED` → `COMPILED` → `TESTED` → `DEVICE_VERIFIED` → `STORE_READY`。

当前仓库**不声称**任何一端已经 `STORE_READY`；`DEVICE_VERIFIED` 只对 CI 里真实跑过的模拟器证据成立，真机验证由使用者自行完成。

---

## 文档

仓库只保留长期有效的东西：治理规则、产品语义、当前目标与状态、仍然生效的契约与运行手册。轮次报告、审计快照、交接文档不进仓库（AGENTS §26）—— 想追溯用 git 历史，或看 [docs/HISTORY.md](docs/HISTORY.md) 里已移除文档的索引。

- [AGENTS.md](AGENTS.md) — 给 AI/贡献者的长期工程约束（先读它）
- [CANONICAL_DESIGN.md](CANONICAL_DESIGN.md) — 产品与语义的权威定义（技术栈部分已被 AGENTS §24.5 覆盖）
- [GOAL_MVP01.md](GOAL_MVP01.md) · [GOAL_PDIG_NATIVE_MIGRATION.md](GOAL_PDIG_NATIVE_MIGRATION.md) — 交付目标与原生迁移计划
- [WORK_STATUS.md](WORK_STATUS.md) — 当前进展与证据（每轮更新）
- [BLOCKERS.md](BLOCKERS.md) — 真正的外部阻塞项
- [NATIVE_MIGRATION_STATUS.md](NATIVE_MIGRATION_STATUS.md) · [NATIVE_PARITY_MATRIX.md](NATIVE_PARITY_MATRIX.md) — 三端迁移与一致性现状
- [QUALITY_GATES_V1.md](QUALITY_GATES_V1.md) — Q0–Q19 门禁清单
- [SECURITY.md](SECURITY.md) · [PRIVACY_POLICY_DRAFT.md](PRIVACY_POLICY_DRAFT.md) · [CONTRIBUTING.md](CONTRIBUTING.md)
- [FUTURE.md](FUTURE.md) — 想做但**现在不做**的事（先写这里，不要写代码）

---

## 许可

代码与资产许可见 [LICENSE_DECISION.md](LICENSE_DECISION.md) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。内嵌地球纹理来自 NASA 公有领域影像，清单与 sha256 见 `spec/ui-vnext/assets/ASSET_MANIFEST.json`。
