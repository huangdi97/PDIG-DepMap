# FUTURE.md — v0.5+ Backlog

这些想法允许记录，但 MVP01 禁止实现。

- access / recovery / identity 跨 capability Impact
- N-of-M DependencyGroup
- SPOF / dominator / SCC 高级分析
- 更多银行 Parser
- 支付宝 Parser
- 通用 CSV mapper
- Clock mechanics / semantics 重构
- 活动追踪 / 持卡净值
- membership 深化
- 时间轴
- Web 无状态工作台
- BYOC 自动同步 / 后台推送 / 多端并发合并（V1 只做用户显式手动搬运，见 `spec/sync/webdav-v1.md`）
- 家庭成员 / 多主体空间
- 桌面小组件
- 小程序只读端
- 更多可视化 Graph
- 商户 alias 社区贡献
- 更完善的 Entity Resolution

- 身份治理写路径的各端 UI 层产品轮（Android 详情卡已 COMPILED 待证据轮；iOS/Harmony
  详情写入口待产品 UI 建设——repo 层三端已收口，见 NATIVE_PARITY_MATRIX §21/§22 行）
- findings lens 对齐（各端生产 findings 的 capability/criticality 范围目前是各自产品
  lens：web 全 capability required-only、Android/iOS 恢复域——对齐需产品决策，SOF 内核
  已在 §4.1.1 冻结供各端调用方采用）

明确不默认进入：

- LLM
- Agent
- GraphRAG
- Neo4j
- embedding/vector DB
- GNN
- CRDT
- event sourcing

只有真实需求证明必要时再评审。

## 多号码、多银行卡用户的评审用例

> 2026-12-15 更新。Android vNext 已接入下述建档、显式归属、路径查询和三种卡片计划入口，详见 [号卡盘点契约](../../spec/ui-vnext/CARD_INVENTORY.md)。仍需验证真实核对耗时、每条依赖及备用路径。暂不新增 SIM 载体与设备槽位、eSIM 开通、通知用途、跨来源永久别名或自动扣款权限。

以下用于评审已有流程和筛选后续需求，不改动 `spec/`、当前交付范围或双 Gate。先验证一件事：用户从手录的一张卡出发，能否查清要去哪里改扣款、哪些仍待核对、改完如何验证？

### 先验证换卡与销卡

用合成的 3 个号码、5 张卡做回归。安排两张同尾卡、两个同平台账户、一张在微信和支付宝账单中写法不同的手录卡。只模拟变更，不要求真实停卡。

1. **找准对象。** 从手录卡继续记录关系时保留选中的对象。在允许展示的范围内用机构、别名和脱敏尾号消歧。遮蔽时无法分辨就先核对。起点、关系或终点变化后，草稿的“必需”选择须重新确认，不改写已有事实。
2. **核对导入。** 支持查看全部待核对象，逐项选已有对象、另建或暂缓。同尾不自动合并，异名不自动拆卡，未解决归属的条目不生成依赖提案。重导不得重复计入。分别放入收入、退款、失败、一次消费，检查其是否被误当成持续扣款依据。
3. **找准改动位置。** 样本含一项卡直扣、两项经同一钱包扣款、一项只有历史线索。分别问“这张卡仍给这个钱包付款吗”和“这个服务仍通过它续费吗”。分列受影响服务与改动入口，保留逐项验证。只有用户确认的同能力备用关系才可显示备用覆盖。
4. **走完计划。** 分别从卡详情发起更换、注销和到期检查，验证不强制存在替代卡。逐项检查完成与验证的区别、关系变更后的重新分析、终态计划退出进行中列表。原卡停用动作排在最后。

### 日常使用与后续候选

- 保留“现在 / 基础设施 / 变更 / 记录 / 我”。首屏优先试验找号、找卡、记一条和临近事项的顺序。用“找出本月要保号的副号”和“找出某服务从哪张卡扣款”比较地区浏览与直接检索的耗时和错选次数。
- 允许批量挑选要盘点的服务，同平台的不同账户使用各自别名。批量选择只缩短录入步骤，具体用途、必需性与备用关系分别确认。
- 把“银行留了这个号码”和“银行账户靠这个号码登录或找回”分开问。仅预留、通知、用途未知，以及同号补卡或迁移设备，均不能据此推出支付中断。新增用途仅列为后续研究，先验证现有语义能否满足需求。

### 价值对照

先独立写下凭记忆会处理的事项并计时，再用产品排查，最后逐项对照实际设置。区分首次建档和已有资料复查，分别计入录入、消歧、复核与验证时间。只保留匿名计数与耗时。手工核对每条“必须处理”，同时记录漏掉的已知依赖、待核对数量和误选次数。空结果无法证明查全。真实双 Gate 仍按设计母版 §11.5 执行，合成回归不能替代真实数据验证。

交互参考：[IdentiDeck 的迁移清单](https://github.com/BANANAROCKET12345/identideck/blob/5f40f8d5b2b0a3dd1562a0f6f2ca40d11c30a57f/src/store/useVaultStore.ts#L221-L263)、[账号星图的多选与昵称](https://github.com/Ckxkx/account-atlas/blob/5becf40c2a210c15e575e042e62a60dfc8c92af2/app.js#L1677-L1690)、[Magpie 的直扣与中间账户分组](https://github.com/huangguang1999/magpie-account-map/blob/358d735ba8cbc951e3699fbf3daede44823bd775/lib/view-model.mjs#L473-L519)、[ieSIM 的保号与套餐期限](https://github.com/Yeats33/iesim#已实现)。

---

## 已识别但本轮不实现（登记原因：不扩大 RC 范围 / 依赖 B10 工具链）

- **真删除（crypto-erase）**：删除数据库文件 + 销毁 Keystore/Keychain/HUKS 中的数据库密钥。
  现状：`resetLocalData()` 只清空表数据（`DELETE FROM`），不删文件与密钥，界面文案已如实对齐。
  不实现原因：需要为 `SecureDb` 接口新增 `destroy()` 并在三端原生实现；在当前无编译器（B10）条件下
  属"未经验证的原生代码"，且只删密钥不删文件会让应用无法再打开既有数据库（比不删更糟）。
  另注：SQLite 删除行后 free page 可能残留，但数据库整体由设备绑定密钥加密，残留内容不可读。

- **离开后自动锁定 / 自动锁定超时可配置**：需要前台计时 + 重新鉴权流程。
  现状：设置页原先的开关**无实际效果**，已移除（禁止假开关），仅保留「启动验证始终开启」的只读说明。

- **手动声明 access / recovery / identity capability 的关系**：
  现状：MVP 影响分析只支持 `payment`（AGENTS §13），手动声明固定 capability = payment。

- **Core → 平台代码生成**：未评估；原 UTS 方案已随 `AGENTS.md` §24.5 废弃。
