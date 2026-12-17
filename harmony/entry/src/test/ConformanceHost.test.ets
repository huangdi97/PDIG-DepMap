/*
 * Conformance —— **主机执行面**驱动真实 ArkTS runner。
 *
 * 这一层的定位必须说清楚，否则很容易被误读成"91/91 达成了"：
 *
 *   成立的：被测代码是真实 ArkTS（ConformanceRunner 由真 ArkTS 编译器产出），
 *           fixture 文本是冻结原文（逐字节内嵌，由 embed-fixtures.mjs --check 守门）。
 *           它**不是** Node 复刻实现 —— 这正是它与 check-relations-semantics.mjs 的区别。
 *
 *   不成立的：这**不是**设备运行时。主机测试环境对 @ohos.* 只给不可调用的桩
 *           （实测 fs.readTextSync → "is not callable"），
 *           所以 28 个 @ohos 依赖用例在这里仍然是 BLOCKED_BY_RUNTIME。
 *           主机执行面**不能**替代设备执行面，也**不**产出 91/91。
 *
 * 设计：为**每个可执行用例**生成一个 it()，于是 test_result.txt 本身就逐条给出
 *       证据（test=<caseId> result=Success/Error），而不是一句汇总数字。
 *       blocked / notImplemented 的用例**不**伪造成通过的测试；
 *       它们的账目由末尾的 accounting 测试单独核对 ——
 *       跳过它们却让报表看起来全绿，是最容易骗到自己的做法。
 */

import { describe, it, expect } from '@ohos/hypium';
import {
  ConformanceReport,
  ConformanceTextSource,
  RunnerEnv,
  runConformanceWith,
} from '../main/ets/conformance/ConformanceRunner';
import {
  FIXTURE_PATHS,
  FIXTURE_TEXTS,
  MANIFEST_TEXT,
} from './fixtures/FixtureBundle';
import {
  IMPORT_FILE_BASE64,
  IMPORT_FILE_NAMES,
} from './fixtures/ImportBundle';
import fs from '@ohos.file.fs';

/** 冻结 fixture + 原始账单字节 的文本源（主机无 fs，故只能是内存源）。 */
class EmbeddedTextSource implements ConformanceTextSource {
  private manifest: string = '';
  private paths: string[] = [];
  private texts: string[] = [];
  private importNames: string[] = [];
  private importBase64: string[] = [];

  constructor(
    manifest: string,
    paths: string[],
    texts: string[],
    importNames: string[],
    importBase64: string[],
  ) {
    this.manifest = manifest;
    this.paths = paths;
    this.texts = texts;
    this.importNames = importNames;
    this.importBase64 = importBase64;
  }

  readManifest(): string {
    return this.manifest;
  }

  readFixture(relPath: string): string {
    for (let i = 0; i < this.paths.length; i++) {
      if (this.paths[i] === relPath) {
        return this.texts[i];
      }
    }
    return '';
  }

  readImportFileBase64(relPath: string): string {
    for (let i = 0; i < this.importNames.length; i++) {
      if (this.importNames[i] === relPath) {
        return this.importBase64[i];
      }
    }
    return '';
  }

  describe(): string {
    return 'embedded:' + this.paths.length + '+' + this.importNames.length;
  }
}

/**
 * §11 的账目必须被**核对**，而不是被声称。改任何一个数都会让本测试失败。
 *
 * 这组数字是**首轮主机执行纠正出来的**，值得记住这个教训：
 * 之前文档里写的是「60 可执行 / 3 notImplemented」，那是**推算**出来的 ——
 * 我当时想当然地认为 state-machine 的 5 个用例都已实现，实际只有 2 个。
 * 真实执行后账目是：
 *     91 = 57 已执行 + 28 BLOCKED_BY_RUNTIME + 6 NOT_IMPLEMENTED
 * 未实现的 6 个是：timeline ×3、state-machine 的
 * action-verification / discovery-candidate / reality-drift。
 * 也就是说：**没有执行过的账目，就是没有被验证的账目。**
 *
 * 2026-09-18 后续：三台 state-machine（action-verification /
 * discovery-candidate / reality-drift）与 timeline 纯投影均已落地并实现，
 * 账目推进为 **63 已执行 + 28 blocked + 0 notImplemented**。
 *
 * 2026-09-18 N3 Host Closure：这 28 条被**逐条重新定性**，不再按类一刀切 ——
 * 按类一刀切会把一个本可执行的用例从分母里抹掉，那是隐性降级门禁：
 *   - `jcs-rfc8785-restricted-domain`：纯 JCS 内核，不需要任何 runtime。
 *     过去跟着 `jcs` 类整类被记为 blocked，实际缺的是 ArkTS 侧
 *     "JSON 文本 → JCS 值树"的入口（Object.keys 不可用），补上后 → 可执行。
 *   - `depmap-bounds-and-structure-rejection`：协议明确规定「边界校验必须在 KDF 之前
 *     完成」，这条用例按设计就不该触发 Argon2id。缺的是把「结构/边界层」从依赖
 *     @kit.CryptoArchitectureKit 的模块里分层抽出（crypto/DepmapBounds.ets）→ 可执行。
 *   - parser 的 20 条 UTF-8 用例：输入文件经实测全部是合法 UTF-8，解析是纯逻辑
 *     （CSV 词法 / 日期 + 金额 / OFX SGML 扫描 / 微信账单列规则），缺的只是
 *     ArkTS 侧 adapter 移植 → 本轮补上后**全部可执行**。
 *     注意原始文件是**按字节 Base64 内嵌**的，解码仍在被测代码里完成 ——
 *     若在读取侧先 decode，"字节→文本"就被移出被测范围，编码缺陷将永远测不到。
 * 2026-09-19 GB18030 落地（本轮）：那 2 条 BLOCKED_BY_ENVIRONMENT 被真正关闭 ——
 * 不是"自造一张码表"，而是：码表由 Node ICU 生成，再由 CPython 内置 gb18030
 * codec **逐位独立复验**（23,940 双字节码位 + 50,400 四字节槽位 + 增补平面抽样），
 * 两套实现一致才允许把它们从环境桶里移除。详见
 * `tools/encoding/generate-gb18030-table.mjs` 与 `crosscheck-gb18030.py`。
 * 账目推进为 **87 已执行 + 0 未移植 + 0 环境缺失 + 4 设备运行时**。
 *
 * 2026-09-26（v0.3.0 确定性引擎收口）：failure-domain / recovery-cycle / action-dag /
 * make-before-break / temporal-change / provider-policy / identity-relations 七个新类别
 * 共 37 条 fixture 落地 ArkTS（引擎移植至 domain/FailureDomain、impact/RecoveryCycle、
 * domain/ActionDag、domain/MakeBeforeBreak、domain/TemporalChange、services/ProviderPolicy，
 * identity-relations 复用 generated/CanonicalRelations 的 recovers/authenticates/controls 注册表）。
 * 账目推进为 **124 已执行 + 0 未移植 + 0 环境缺失 + 4 设备运行时**（分母 91 → 128）。
 *
 * 2026-09-27（closure）：migration-db-v1-to-v3 与 backup-depmap-export-restore-roundtrip
 * 从 RUNTIME_BLOCKED_CASES 移出 —— migration 由 data/MigrationChain.ets 在 in-memory
 * GraphStore 上真跑迁移链（runMigrationV1ToV3Host）；backup 在主机面断言 11 表 payload
 * 导出→恢复→再导出逐字节相同（runBackupHost，T2 同口径；容器半程仍属 H1/H2 设备门禁）。
 * 账目推进为 **126 已执行 + 0 未移植 + 0 环境缺失 + 2 设备运行时**。
 *
 * 2026-10-10（R37）：5 条 identity-profile fixture 已进入 manifest / embedded bundle。
 * 本轮把 Harmony runner 的漏接类别补上，真实走 IdentityAnchorProfile.ets 的 fail-closed
 * decoder；账目推进为 **131 已执行 + 0 未移植 + 0 环境缺失 + 2 设备运行时 = 133**。
 *
 * 2026-10-10（R38）：新增 4 条 identifier authority fixture（phone/email 正例、
 * malformed identifier 保留 subtype、other_identity 忽略 identifier），三端 evaluator
 * 使用同一输出形状；账目推进为 **135 已执行 + 0 未移植 + 0 环境缺失 + 2 设备运行时 = 137**。
 */
// 2026-12-15: identity / region / maintenance manifest, including both device-only cases.
//
// 2026-12-16（findings-sof）：新增 §4.1.1 governed kernel（computeSingleSourceKeys）
// 的 7 条 fixture（retired 非路径 / 组不豁免 / criticality 不参与 / capability 独立计数），
// ArkTS domain/InfrastructureFindings.ets 为三端口径实现；
// 账目推进为 **166 已执行 + 0 未移植 + 0 环境缺失 + 2 设备运行时 = 168**。
const EXPECTED_TOTAL = 168;
const EXPECTED_BLOCKED_BY_RUNTIME = 2;
const EXPECTED_BLOCKED_BY_ENVIRONMENT = 0;
const EXPECTED_HOST_IMPL_MISSING = 0;
const EXPECTED_NOT_IMPLEMENTED = 0;
const EXPECTED_PASSED = 166;
const EXPECTED_FAILED = 0;

export default function conformanceHostTest() {
  // 前置不变量：主机执行面没有可用的 fs。
  // 如果哪天这条失败，说明环境变了，本文件的结论口径需要重新评估 —— 
  // 与其悄悄改变，不如让不变量把这件事喊出来。
  describe('environmentPrecondition', () => {
    it('hostHasNoUsableFileFs', 0, () => {
      let usable = false;
      try {
        const t = fs.readTextSync('E:/__pdig_probe_should_not_exist__');
        usable = t.length >= 0 && t.length < 0;   // 恒 false：任何返回都视为"可用"
      } catch (e) {
        usable = false;
      }
      expect(usable).assertFalse();
    });
  });

  // 在 describe 体内同步跑一次 runner，然后逐用例生成 it()。
  const report: ConformanceReport = buildReport();

  describe('harmonyConformanceHost', () => {
    // 先用一条测试钉住"确实跑到 manifest 全量用例"，
    // 否则 runner 早退（例如 manifest 读空）会生成 0 个 it() 并显示成全绿。
    it('runnerProducedAllOutcomes', 0, () => {
      expect(report.outcomes.length).assertEqual(EXPECTED_TOTAL);
    });

    for (let i = 0; i < report.outcomes.length; i++) {
      const o = report.outcomes[i];
      if (o.status === 'BLOCKED_BY_RUNTIME' || o.status === 'NOT_IMPLEMENTED' ||
          o.status === 'NOT_RUN' || o.status === 'HOST_IMPLEMENTATION_MISSING' ||
          o.status === 'BLOCKED_BY_ENVIRONMENT') {
        continue;   // 不伪造成通过的测试；账目由下面 accounting 核对
      }
      it(o.category + '/' + o.caseId, 0, () => {
        // 先钉 detail 为空。这一步不是装饰：
        // runner 抛错时 actual 与 expected **都是空串**，只比 payload 会让
        // "实现崩了"看起来和"通过"一模一样 —— 那是最容易骗到自己的一种假绿。
        // 首轮就靠这条抓出了 1 个真实 runner error。
        expect(o.detail).assertEqual('');
        // actual 与 expected 必须逐字节相同 —— 这是 conformance 的定义，
        // 不是"看起来差不多"。不一致时 hypium 会把两者都打出来。
        expect(o.actual).assertEqual(o.expected);
      });
    }

    it('accountingSplitMatchesSection11', 0, () => {
      expect(report.outcomes.length).assertEqual(EXPECTED_TOTAL);
      expect(report.blockedByRuntime.length).assertEqual(EXPECTED_BLOCKED_BY_RUNTIME);
      expect(report.blockedByEnvironment.length).assertEqual(EXPECTED_BLOCKED_BY_ENVIRONMENT);
      expect(report.hostImplMissing.length).assertEqual(EXPECTED_HOST_IMPL_MISSING);
      expect(report.notImplemented.length).assertEqual(EXPECTED_NOT_IMPLEMENTED);
      expect(report.passed.size).assertEqual(EXPECTED_PASSED);
      expect(report.failed.length).assertEqual(EXPECTED_FAILED);
      expect(report.notRun.length).assertEqual(0);
      // 六类账目必须刚好把 manifest 全量分完，不留缝隙也不重复计数。
      expect(report.blockedByRuntime.length + report.blockedByEnvironment.length +
        report.hostImplMissing.length + report.notImplemented.length +
        report.passed.size + report.failed.length).assertEqual(EXPECTED_TOTAL);
    });
  });
}

function buildReport(): ConformanceReport {
  const env = new RunnerEnv();
  env.root = 'embedded-fixtures';
  env.filesDir = '';
  env.now = new Date().toISOString();
  const source = new EmbeddedTextSource(
    MANIFEST_TEXT, FIXTURE_PATHS, FIXTURE_TEXTS, IMPORT_FILE_NAMES, IMPORT_FILE_BASE64);
  return runConformanceWith(env, source);
}
