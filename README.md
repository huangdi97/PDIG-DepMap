# PDIG · 个人数字依赖图

**注销这张卡前，哪些扣款得先改？停用副号后，哪些账户可能找不回来？**

把手机号、银行卡和关联的账户、服务记在一起，平时查绑定、看保号和续费日期。换卡或换号前，PDIG 会根据你确认过的关系列出清单，方便你逐项处理和验证。

[**在线演示**](https://huangdi97.github.io/PDIG-DepMap/app/?demo=1) · [**下载 Android APK**](https://github.com/huangdi97/PDIG-DepMap/releases/latest/download/PDIG-Android-Production-debug.apk) · [所有版本](https://github.com/huangdi97/PDIG-DepMap/releases)

无需注册 PDIG 账户。数据默认保存在本机，无广告、无遥测。**不用导入账单，也可以从一张卡开始。**

## 先试一次模拟销卡

假设你的云盘和音乐会员都用「日常卡」续费。云盘直接扣卡，音乐会员通过微信扣款。销卡前，分别去哪里改？

| 你确认过的付款路径              | 先去哪里核对                                       |
| ------------------------------- | -------------------------------------------------- |
| 日常卡 → 云盘                   | 打开云盘的续费设置，查看绑定的银行卡。             |
| 日常卡 → 微信 · 个人 → 音乐会员 | 查看微信账户的付款来源，再核对音乐会员的扣款约定。 |

在 Android 新版界面（vNext）里，用这张「日常卡」试一遍。

1. **添加卡片、账户和服务。** 在「现在 → 记一条」选择「支付工具」，添加「日常卡」。再添加一个账户「微信 · 个人」和两个服务「云盘」「音乐会员」。账户和服务支持批量盘点，每行一个名称。
2. **记录关系。** 在「我的卡片 → 日常卡 → 添加关系」中，把日常卡记为微信的「资金来源」，再记录日常卡与云盘的「商户 / 扣款约定」。最后打开微信账户详情，添加它与音乐会员的扣款约定。拿不准是否必需，就保留「未知」。
3. **查看扣款路径。** 回到卡片详情，展开「查绑定与付款路径」。也可以从音乐会员详情反查，看看它经过哪个账户、关联哪张卡。
4. **模拟变更。** 在卡片详情的「变更」下选择「注销银行卡」。也可以选择「更换支付卡」或「银行卡到期检查」。在对应服务里实际处理后，回到计划记录完成情况，核实生效后再标为已验证。

> Android 默认遮蔽敏感信息。若无法辨认卡片或选择对象，可在「我 → 隐私与偏好」检查遮蔽设置。PDIG 不会代你解绑、扣款或销卡。**即使清单为空，也可能有尚未记录的绑定。**

## 号码和卡片多了，怎么整理？

- **查副号。** 从「现在 → 我的号码」打开号码详情，查看哪些账户用它登录或找回密码。银行留过这个号码，也可能只是用来接收通知。
- **看日程。** 在「现在」展开「号卡日程」，按日期查看已记录的保号、套餐续费和用卡事项。若已记录日程却看不到，请检查「我 → 隐私与偏好 → 显示即将到来」。
- **区分同平台账户。** 批量盘点时用「微信 · 个人」「微信 · 工作」这样的昵称区分。批量新建只保存对象，绑定关系逐条确认。

## 已有账单，怎么减少手工录入？

在 Android 打开「我 → 建立基础设施 → 文件导入」。选择文件后，按提示重新验证身份即可预览。支持微信、支付宝账单、通用 CSV 和 OFX/QFX。通用 CSV 需核对列映射。

1. **核对卡片和服务。** 不同账单里的「甲行储蓄卡」和「甲行（0427）」可以指向同一张手录卡。两张卡尾号相同也不会自动合并。无法辨认的条目先选「暂缓」，以后可以重新导入。
2. **核对付款路径。** 每批选择直接付款或经一个已有账户付款。多个钱包分批处理。确认导入后，到「我 → 待复核」分别核对付款来源和商户扣款约定。
3. **只确认仍然成立的关系。** 一次消费只能说明曾经付过款。只有你能确认当前依赖并将其标为「必需」，系统不会凭单笔消费生成「必须处理」的结论。

![账单产生待复核的建议，用户确认关系后才能用于影响分析，完成与验证分别记录](docs/media/flow.svg)

## 选哪个版本？

| 入口                                                                                                                             | 适合做什么                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [Web 示例](https://huangdi97.github.io/PDIG-DepMap/app/?demo=1)                                                                  | 免安装，用示例数据了解变更计划和待复核流程。下方截图来自 Web 示例。                     |
| [Android Production 调试包](https://github.com/huangdi97/PDIG-DepMap/releases/latest/download/PDIG-Android-Production-debug.apk) | 在本机建档、导入、确认关系和建立计划。包名为 `com.pdig.app`。                           |
| [Android Preview 包](https://github.com/huangdi97/PDIG-DepMap/releases)                                                          | 在发布附件中选择文件名带 `Preview` 的 APK。只使用合成数据，可与 Production 包同时安装。 |

两个 APK 都是调试签名的评估包，要求 Android 8.0 或更高版本，尚未完成真机和商店验收。下载链接指向最近发布的版本，可能还不包含 `main` 上的新功能。可在发布页核对 `build source` 和 `SHA256SUMS.txt`。

上述号卡盘点流程以 Android vNext 为准。Web、iOS、HarmonyOS 的功能和界面各有差异，具体见[平台对照表](docs/goals/NATIVE_PARITY_MATRIX.md)和[原生端验证记录](docs/goals/NATIVE_MIGRATION_STATUS.md)。

| Web · 变更中心                                           | Web · 导入与复核                                 |
| -------------------------------------------------------- | ------------------------------------------------ |
| ![查看变更计划、影响和待验证事项](docs/media/change.jpg) | ![导入文件后核对关系建议](docs/media/import.jpg) |

<details>
<summary>查看 Web 首页和地区视图</summary>

| 现在                                              | 地区视图                                         |
| ------------------------------------------------- | ------------------------------------------------ |
| ![首页的地球视图与待处理事项](docs/media/now.jpg) | ![从地区查看已确认的对象](docs/media/region.jpg) |

</details>

### 号卡实验室（独立测试版）

在 `codex/inventory-tools` 分支单独构建。Android 包名 `com.pdig.app.inventory`，可和上面的版本并装，首次启动是空库。实验功能还没有并入正式版。请先用虚构资料试用。

1. 打开「现在 → 号卡实验室」。默认遮蔽时，先在「我 → 隐私与偏好」确认是否关闭遮蔽。通过「录入对象」添加号码、银行卡和服务。
2. 在「资料」给号码添加实体 SIM 或 eSIM，记录设备昵称、槽位、激活期限、用途、套餐和保号记录。需要到期归档时主动选择「是」。不要输入激活码、卡片密钥或完整银行卡号。
3. 给银行卡添加订阅，填入**首次扣费日**和周期。到「费用」切换月份，查看每张卡按原币汇总的预计扣费。试用结束单独显示。金额来自手工登记。
4. 在「批量绑定」逐项勾选已经核实的关系。到「关系图」点选节点查看上下游，再到「模拟」同时选择多个对象及能力，比较单独恢复其中一项后的结果。账单别名只会在导入时提示候选。
5. 「提醒」可开启匿名通知，或将未来一年的日期导出为 `.ics`。日历文件可由其他应用读取，只含日期和通用标题。「回收站」只恢复实验资料，移除实验资料不会解绑账户。

[构建步骤、通知限制和各端范围](spec/ui-vnext/INVENTORY_LAB.md) · Android 为加密本机试用，鸿蒙和 iOS 试用页只在内存保存数据。

## 数据和备份

- Android 将个人资料保存在本地加密数据库中。导入时在内存中解析账单，不长期保存逐笔流水。保留用于去重的指纹、证据摘要、导入与复核状态，以及你确认的对象和关系。
- 备份采用加密的 [`.depmap` 格式](spec/security/depmap-container-v1.json)。更换设备或卸载应用前，请先备份并妥善保管备份口令。
- 如需把备份放到自己的服务器，可在「我 → 隐私与偏好 → 我的 WebDAV」配置[自备端点](spec/sync/webdav-v1.md)。只有你主动操作时才会传输加密备份，不在后台同步。服务器仍能看到连接 IP、传输时间和文件大小。
- 提交问题时请使用合成示例，勿附真实账单、完整卡号、验证码或备份口令。参见[安全说明](SECURITY.md)和[隐私政策草案](docs/legal/PRIVACY_POLICY_DRAFT.md)。

## 本地运行

以下命令分别从仓库根目录执行。Web 和核心检查需要 Node.js 22.5+ 和 npm，Android 需要 JDK 21 和 Android SDK 36。

### Android vNext

```bash
cd android
sh gradlew -PpdigProductionUiGeneration=vnext -PpdigProductionVNextCutoverApproved=true :app:testProductionDebugUnitTest :app:assembleProductionDebug
```

Windows PowerShell 下将 `sh gradlew` 换成 `.\gradlew.bat`。省略两个 `-P` 参数会使用旧版生产界面。构建后查找 `app-production-debug.apk`，输出目录规则见 [Android 工程配置](android/settings.gradle.kts)。

### Web

```bash
cd web
npm ci
npm run dev
```

在终端显示的本地地址后加 `?demo=1` 即可进入示例。另开终端在 `web/` 下执行 `npm run check` 检查代码，或执行 `npm run build:web` 生成 `website/app/`。

### 核心检查与跨端一致性

```bash
cd core
npm ci
npm run check
cd ..
node tools/codegen/generate.mjs --check
node tools/conformance/run.mjs
```

一致性工具读取 `conformance/reports/` 中各端已有的报告。缺少报告的端显示 `NOT_RUN`。要生成 Android 报告，先在 `android/` 下运行 `sh gradlew :core:test :conformance:run`。

## 代码与文档

| 你想了解           | 从这里开始                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 产品设计与使用场景 | [设计母版](docs/design/CANONICAL_DESIGN.md) · [号卡盘点契约](spec/ui-vnext/CARD_INVENTORY.md) · [后续方向](docs/ops/FUTURE.md)                      |
| 代码结构           | [Android](android/) · [iOS](ios/) · [HarmonyOS](harmony/) · [Web](web/) · [桌面参考端](desktop/) · [平台安全层](platforms/)                         |
| 共享规则与测试     | [规范](spec/README.md) · [测试样例](fixtures/) · [一致性清单](conformance/CONFORMANCE_MANIFEST.json) · [质量检查](docs/quality/QUALITY_GATES_V1.md) |
| 进展与限制         | [开发状态](docs/status/WORK_STATUS.md) · [外部阻塞](docs/status/BLOCKERS.md) · [历史文档](docs/HISTORY.md)                                          |
| 参与开发           | [贡献指南](CONTRIBUTING.md) · [工程约定](AGENTS.md) · [工程标准](docs/ENGINEERING_STANDARDS.md) · [完成定义](docs/DEFINITION_OF_DONE.md)            |

PDIG 的项目代号是 DepMap。跨端行为以 `spec/` 为准。修改时先更新规范和测试样例，再改原生实现、运行一致性检查并更新平台对照表。`core/` 和 `app/` 保留为旧版行为参照。

## 许可

[MIT](LICENSE) · [许可说明](docs/legal/LICENSE_DECISION.md) · [第三方组件与地球纹理来源](docs/legal/THIRD_PARTY_NOTICES.md)
