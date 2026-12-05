# 新会话开场提示词（自包含，整段复制即可）

> 本文件是唯一需要复制的内容：把分支合并（任务 A）与 web 待办（任务 B）都收敛在一起。
> 与其它文档冲突时，以本文件 + AGENTS.md 为准。

```text
接手 PDIG 的 web 工作与分支收口。

[定位]
- worktree: E:\AI\号卡管理\.worktrees\web-living-infrastructure
- 分支: feat/web-living-infrastructure-vnext (最新 4ca87364)，PR #10 = draft、未合并、未部署
- 先读: AGENTS.md → 本文件 → docs/web-vnext/WEB_BACKLOG_HANDOFF.md → WEB_LIVING_INFRASTRUCTURE_FINAL_REPORT.md
- 命令/坑（单写者锁、WebGL 截图超时、PW_CHANNEL）见 HANDOFF 第 0 节

[任务 A: 分支审计 → 合并到 main，先做]
1. git fetch --all --prune。默认分支是 main；master 是 main 的祖先，不要把工作合到 master。
2. 逐分支: git rev-list --left-right --count origin/main...origin/<b>
   左列 = main 有而分支没有；右列 = 分支有而 main 没有（右列 > 0 才算有待合并提交）。
3. 右列 > 0 的分支，先看 git log --oneline origin/main..origin/<b> 与
   git diff --stat origin/main...origin/<b>，判断提交是否已被后续取代。
   已被取代 → 只登记不合并（把过期文档写回去是负收益）；确有价值 → 进入合并。
4. 合并: worktree 里 git merge --no-ff origin/<b>，冲突逐个人工解决。
   禁止 -X ours/theirs 一把梭、禁止强推 main、禁止跳过 CI。
5. 触及 core/ spec/ fixtures/ conformance/ 的分支，合前必须跑 core/npm run check 与
   node tools/conformance/run.mjs；合后必须绿: core/npm run check + web/npm run typecheck + chromium e2e。
   任何一项不过 → git merge --abort，记录原因，不硬合。
6. 一次一个分支、一个 PR，CI 绿再合。gh-pages 永不合并进 main。
7. 删除远端分支或关闭 PR 必须单独问我（不可逆）。
8. 已知盘点（以重跑实测为准）：有待合并提交的是 本分支10 / feat/ios-ui-vnext-translation 31 /
   feat/web-vnext-product 7 / feat/android-gpu-globe-r12 6 / test/visual-baseline 5 /
   ci/contract-validators、docs/scope-and-ios-issue、test/wechat-e2e 各 1 / gh-pages 7(不合并)；
   其余约 20 个分支已完全并入 main，只登记不合并。
   本分支自己也要合进 main（PR #10 走完 draft→ready→merge）。
9. 产出 docs/web-vnext/BRANCH_MERGE_LOG.md: 每分支一行——结论（已并入/已合并/过期不合并/冲突挂起）
   + 依据（右列提交数 + diff 摘要）+ 合并后验证结果。

[任务 B: web 待办 ①→⑤，按序逐项收口]
① ?region= 深链过滤 + 地区抽屉: 只作用于已确认实体；空结果显式写"没有该地区的已确认对象"，
   不得回退到未确认数据；锚点点击与列表项都打开抽屉；验收 web/tests/e2e/region.spec.ts；
   完成后把 Region Lens 在验收矩阵里从 PARTIAL 改 PASS。
② Privacy 收口: <Select> 选项不泄露长文本；masked 字段不得渲染原值（占位 + 可访问名）；
   在 privacy-security.spec.ts 增补断言；WEB_PRIVACY_MATRIX.md 改 DONE。
③ 四屏重构 Records / Import / Search / Me: Records 证据≠流水；Import 不把原始行进 DOM；
   Search 结果标注来源与确认状态；Me 作为入口；每屏一条 e2e（含空态 + "未确认不出现"）；
   layout audit 在 1440/1024/768/430/390/360 无溢出。
④ 维护编辑器 + occurrence 投影 + PresentationProfile 持久化: 只走既有 command 通道
   （不得绕过 fencing/epoch）；未知日期不得编造；展示偏好写 vault 内文档，不写 localStorage 明文。
⑤ 收口: 响应式与无障碍（焦点顺序、aria-live 播报、对比度、prefers-reduced-motion 全覆盖）；
   逐状态视觉证据矩阵（空/加载/降级/阻断/错误）入库 artifacts/；CI 把 region/privacy 用例并入矩阵。

[每项 Definition of Done]
typecheck → 对应 e2e（chromium 必跑；改 GPU/布局加 firefox+webkit）→ npm run build →
提交 → 推送 → CI 绿。收口时更新 WORK_STATUS.md / BLOCKERS.md / 相关 docs。

[纪律，违反即返工]
- 不把 NOT_RUN 写成 PASS；没有 macOS 不写 IOS_BUILD PASS；没有真机不写 *_RUNTIME PASS。
- 不弱化测试换绿色: 暂停不变式 = 可见锚点位置 900ms 内不变；自转 = 恢复后 chromium 像素差；
  禁止加像素相等断言（CI 合成器抖动会假失败）。
- 不加依赖、不引远端资源；纹理走 scripts/sync-earth-assets.mjs 的 sha256 门禁。
- 不在 web/ 手写会漂移的 spec 枚举；Canonical 语义只在 spec/ 改。
- 委派子代理易空转（实测 40 分钟零落盘）：委派后必须 git status 核对，没落盘就当没做。
- 长任务连续推进，不要每步问是否继续；只有不可逆操作（删分支、关 PR、force push）先问。

[当前已验证状态]
chromium 31/31 · earth.spec 三引擎各 2/2 · CI run 47542460196 六 job 全绿 @893166e0 · build PASS。
```

## 覆盖度自查

| 任务                                            | 提示词位置         |
| ----------------------------------------------- | ------------------ |
| 逐分支审计（30 个远端分支）                     | 任务 A §1–§3、§8   |
| 合并到 main（含本分支 PR #10）                  | 任务 A §4、§8      |
| 合并前后验证                                    | 任务 A §5          |
| 不可逆操作先问                                  | 任务 A §7          |
| gh-pages 特例                                   | 任务 A §6          |
| 审计产出物                                      | 任务 A §9          |
| ① region 深链 + 抽屉                            | 任务 B ①           |
| ② Privacy 收口                                  | 任务 B ②           |
| ③ 四屏重构                                      | 任务 B ③           |
| ④ 维护编辑器 / occurrence / PresentationProfile | 任务 B ④           |
| ⑤ 响应式 + 无障碍 + 视觉证据矩阵 + CI           | 任务 B ⑤           |
| 完成定义 / 文档同步                             | Definition of Done |
| 不伪造状态 / 不弱化测试 / 不加依赖 / 委派核对   | 纪律               |
| 基线证据                                        | 已验证状态         |
