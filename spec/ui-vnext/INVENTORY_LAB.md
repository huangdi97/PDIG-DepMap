# 独立号卡实验版 V1

2026-12-15 授权仅限隔离测试。生产入口、Schema、容器和 Impact 判定不变。应用标识及加密存储与正式版隔离。所有资料由用户确认。实验资料放在已有节点 fields_json.inventory_v1 数组，保留其他字段。每项有本地唯一 id、分类 type、显示次序 rank、状态 trash 和字符串表 values。未知版本或结构拒写。分类、表单约束与内置图标见 inventory-lab.json。引用用同库有效节点 ID。禁止记录整卡号、激活码、账单行、密码或密钥。

- SIM 与 eSIM 归属手机号，可关联设备与槽位。只有用户选定的激活截止日过期后才自动移入归档视图。可更新期限、取消自动归档或恢复回收站项目。均不改变图。
- 用途和账单别名只作用户标签，跨来源精确匹配只建议且需重新选择。批量关系逐对勾选，走手工确认入口，保留已有关系强度。
- 金额为非负十进制，余额和套餐是手工快照，充值与保号仅保留用户主动登记的维护记录。周期支出从首次付费日按原锚点推算，月底取当月末，试用结束单列。按自然月、扣款卡和原币汇总，不折算，不推断真实交易。
- Android 到期日按本地自然日。后台通知自愿开启，无对象、金额和账户信息。导出仅含匿名全天日期，经确认交给用户选择的日历文件。禁止明文导出明细。
- 关系浏览只展示已确认且有效的边，双向可查。按能力独立寻找上游来源，循环、截断、共享中间点均不能证明独立性。多选模拟使用原 simulateScenario，恢复一项后重算作对照，不写回现实。
- 各端对照向量包含闰年、月底、分币种、过期归档和重复恢复。独立实验向量不计入原生迁移 Gate。

## 构建与试用

实验版的构建产物只保存在本机。三个版本都只用于试用，禁止在测试环境使用真实账单或凭据。应用、运营商、银行共 201 条预设，使用本地文字徽标。预设来自名称清单，没有使用其他项目的商标图片或账户数据。维护表单后，在仓库根目录执行 `node tools/codegen/inventory-lab.mjs`，用 `--verify` 检查输出。

### Android

进入 `android/`，用 JDK 21 和 Android SDK 36 执行以下命令。无实验开关时正常版不合入实验 Manifest、权限、入口和资源。

```sh
sh gradlew -PpdigProductionUiGeneration=vnext -PpdigProductionVNextCutoverApproved=true -PpdigInventoryLab=true :repos:test :conformance:run :app:testProductionDebugUnitTest :app:assembleProductionDebug :app:assembleProductionDebugAndroidTest
```

- 安装 `com.pdig.app.inventory` 后，本机数据库和 Keystore 命名空间与正常版隔离。实验包使用调试签名。不会自动读取或迁移另一包的数据。
- 日程按本地时间上午 9 点左右提醒。通知需要用户授权。只持久化由 Keystore 保护的匿名日期集合。重启、更新和时区变化触发重新调度。系统节电、强制停止、通知权限及厂商后台限制可能影响送达。打开应用会刷新未来一年的日期。按间隔执行的维护需要用户确认完成才能得到下次日期。
- 日历按天去重，全天事件不携带对象 ID、名称、金额、内容或订阅名称。Android 10 及以上写入下载目录，旧版使用存储选择器。导出后由用户管理文件，应用内关闭提醒不会删除已导出的文件或日历事件。
- 设备以用户填写的昵称区分。名称相同视为同一台设备，槽位按同名设备内唯一检查。到期归档仅改变分区。长按排序仅调整实验资料。手工记录保号与充值不会自动更新运营商余额或替用户完成维护计划。回收站不操作正式节点与已确认关系。
- 查询基于已确认关系，按能力分别展开。每方向最多遍历 512 条分支，每条路径最多 32 个节点。循环、超界或路径不完整时不证明独立。即使图上没有共用节点与设备，也需要核实运营商、账户归属等实际条件。模拟按能力调用现有内核，恢复对照只表示该情景下的计算结果。

### HarmonyOS

在已配置 DevEco Studio 的 PowerShell 中执行。脚本只在隔离的构建镜像中替换入口、包名与名称。HAP 需要匹配的鸿蒙签名才能安装。使用 `com.pdig.depmap.inventory`，独立测试界面支持七种资料表单、预设、回收站、费用与时间线、确认直接扣款关系、多卡支付模拟与逐卡恢复。

```powershell
$env:PDIG_HARMONY_BUILD_ROOT = "$HOME/pdig-build/harmony-inventory-lab"
$env:PDIG_INVENTORY_LAB = "1"
node tools/harmony/build-ascii-mirror.mjs
Remove-Item Env:PDIG_INVENTORY_LAB
```

### iOS

在 macOS 的 `ios/` 运行 `xcodegen generate`。以 Debug 配置为模拟器构建 `PDIGApp`，将构建参数 `PRODUCT_BUNDLE_IDENTIFIER` 设为 `com.pdig.depmap.inventory`，启动参数为 `--inventory-lab`。两个条件同时满足才进入独立页面。本轮 Windows 工作区没有编译该端。Swift 源码按鸿蒙试用页范围编写，非支付模拟会拒绝执行。请在 macOS 执行 `swift test --filter InventoryLabTests` 以及 Xcode 模拟器验证。

### 跨端差异

两端内存试用页的默认日期和自动归档按 UTC 判断。只有当前进程内的手工记录，采用测试昵称作为对象标识。请使用互不相同的昵称。两端未接入 Android 实验版的加密持久化、系统通知、日历、编辑和拖动排序、导入提示、多层图和设备共享分析。无三端功能一致或商店就绪结论。

## Web 试用面（`web/src/lab/`）

Web 端实验室与原生试用同界：示例数据只存本机浏览器 `pdig.web.lab.v1`（未加密），不写入加密 vault、不产生提案、不参与 Impact 判定。显式开关（「我 → 实验室」，默认关，`?lab=1`）。

- **对象关联（v2）**：订阅可选关联一个已确认 `payment_instrument` 对象（用户在受控下拉里选，遮蔽时不渲染原值）。费用汇总与日程展示按关联对象名呈现（走隐私遮蔽投影），提供「查看对象」入口。对象归档/删除后回退到「未关联对象」桶，绝不冒充现实。
- **互动（v2）**：月历上有日程的日期可点，打开事件详情（标记已核对 / 号码保号可登记 / 关联对象可查看）。订阅行可编辑、可移入回收站并恢复。
- **提醒（v2）**：提前量（当天/1/3/7 天）为本机偏好；通知仅在用户显式授权 + 页面打开期间检查（打开时与每 30 分钟），按提前量合并为一条匿名通知（不含对象名与金额），每天至多一条。无后台推送、无 Service Worker 推送。
- **词表来源**：币种、周期、预设一律由 `tools/codegen/inventory-lab.mjs` 从本文件同目录 `inventory-lab.json` 生成到 `web/src/lab/catalog.generated.ts`（`--verify` 进门禁），UI 不手写枚举副本。
