// InfrastructureFindings — Canonical v0.3.0（port of core/src/domain/infrastructure-findings.ts §4.1.1）。
//
// 铁律（由 conformance `findings-sof` 类目逐条钉住）：
// 1. retired 边不是活跃路径（既不计入多重性，也不豁免 single source）；
// 2. DependencyGroup 既不增加也不减少路径 —— 组是路径的已确认组合，不是路径本身；
//    「组存在即豁免 SOF」是 §4.1 违规（web worker 2026-12-16 修复的偏差）；
// 3. criticality 不属于 §4.1 —— 关键性未知是 §4.6 的认知类 Finding；
// 4. capability 逐 (to, capability) 独立计数，不合并。
//
// 分层约束：本模块是 domain 层纯逻辑，零 @ohos 依赖，只 import generated 枚举与
// domain/Entities 的 Dependency。结果字段全部确定性排序，供 conformance 逐字节比对。

import { Capability, DependencyState } from '../generated/CanonicalEnums';
import { Dependency } from './Entities';

/** §4.1 single source key：(to, capability) 恰有 1 条活跃已确认入边。 */
export class SingleSourceKey {
  nodeId: string = '';
  capability: Capability = Capability.PAYMENT;
  sourceEdgeId: string = '';
}

export function computeSingleSourceKeys(dependencies: Dependency[]): SingleSourceKey[] {
  const keys: string[] = [];
  const byTarget = new Map<string, Dependency[]>();
  for (let i = 0; i < dependencies.length; i++) {
    const edge = dependencies[i];
    if (edge.state !== DependencyState.ACTIVE) {
      continue;
    }
    const key = edge.to + '|' + (edge.capability as string);
    const list = byTarget.get(key);
    if (list === undefined) {
      keys.push(key);
      byTarget.set(key, [edge]);
    } else {
      list.push(edge);
    }
  }
  const out: SingleSourceKey[] = [];
  for (let i = 0; i < keys.length; i++) {
    const edges = byTarget.get(keys[i]);
    if (edges === undefined || edges.length !== 1) {
      continue;
    }
    const edge = edges[0];
    const k = new SingleSourceKey();
    k.nodeId = edge.to;
    k.capability = edge.capability;
    k.sourceEdgeId = edge.id;
    out.push(k);
  }
  out.sort((a: SingleSourceKey, b: SingleSourceKey): number => {
    if (a.nodeId !== b.nodeId) {
      return a.nodeId < b.nodeId ? -1 : 1;
    }
    const ca = a.capability as string;
    const cb = b.capability as string;
    if (ca !== cb) {
      return ca < cb ? -1 : 1;
    }
    if (a.sourceEdgeId !== b.sourceEdgeId) {
      return a.sourceEdgeId < b.sourceEdgeId ? -1 : 1;
    }
    return 0;
  });
  return out;
}