# LICENSE_DECISION.md

> 状态：**DECIDED — MIT**
> 决定时间：2026-12-09（由项目所有者指定）
> 落地：`LICENSE`（完整 MIT 文本）已入库；`README.md` 与包清单同步。

---

## 1. 决定

本项目采用 **MIT**。

理由：

- 产品是 local-first，**无后端、无云同步**，不需要 AGPL 那种"网络交互即触发"的传染条款。
- `.depmap` 容器格式（`DEPMAP_CONTAINER_V1`）希望被第三方自由实现，宽松许可比 Copyleft 更合适。
- MIT 采用门槛最低、文本最短，不引入 `NOTICE` 维护负担。

已知取舍：MIT **没有明示专利授权**。若将来出现专利风险或企业合规要求需要专利条款，应升级为
Apache-2.0 —— 那是一次显式的许可变更（需要更新 `LICENSE`、本文件与 README，并保留历史）。

---

## 2. 影响

| 面向               | 结果                             |
| ------------------ | -------------------------------- |
| 复制 / 修改 / 分发 | 允许，只需保留版权声明与许可声明 |
| 商业使用           | 允许                             |
| 派生开源义务       | 无（MIT 非 Copyleft）            |
| 专利授权           | **无明示条款**（见 §1 取舍）     |
| 担保 / 责任        | 全部免责（"AS IS"）              |

---

## 3. 第三方与 Legacy 部分

- 仓库根目录的 `docs/legal/THIRD_PARTY_NOTICES.md` 记录第三方组件；内嵌地球纹理来自 NASA 公有领域影像，
  清单与 sha256 见 `spec/ui-vnext/assets/ASSET_MANIFEST.json`。
- `app/`（LEGACY_REFERENCE，旧 uni-app x 版本）与 `platforms/` 下的 UTS 产物依赖 DCloud 的运行时与
  工具链。**MIT 只覆盖本项目自己的代码**，不改变 DCloud 组件的授权条款；若要分发这些产物，需另行
  确认上游条款允许。
- 若将来清理 Legacy 目录，本节的约束随之消失。

---

## 4. 已完成的落地动作

- [x] 写入 `LICENSE`（MIT 完整文本，未做删改）
- [x] `core/package.json`、`web/package.json` 的 `license` 字段设为 `MIT`
- [x] `README.md` 的许可段落改为指向 `LICENSE`
- [x] 本文件保留为决策记录（README 中链接）
- [ ] 仓库可见性：由所有者决定何时公开；本文件不再把"未定 License"当作保持 PRIVATE 的理由

---

## 5. 历史（为什么曾经是 TBD）

在 2026-09-17 至 2026-12-09 之间，项目刻意不选择 License：当时涉及跨平台密码学容器契约、
个人金融数据处理与尚未发布的移动端产品，License 选择会实质影响商业边界与第三方互操作义务。
期间仓库保持 PRIVATE，默认状态是 "all rights reserved"。此段历史保留在此，便于理解旧文档中
`License: TBD` 的来历。
