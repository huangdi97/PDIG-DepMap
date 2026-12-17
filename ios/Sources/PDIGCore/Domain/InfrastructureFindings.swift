import Foundation

/// §4.1.1 governed kernel（spec/proposals/infrastructure-findings-vnext.md）：
/// SINGLE_POINT_OF_FAILURE 的路径多重性计算 —— 每个 (to, capability) 恰有 1 条
/// 活跃已确认入边即为 single source。
///
/// 永久性质（由 conformance `findings-sof` 类目逐条钉住）：
/// 1. retired 边不是活跃路径（既不计入多重性，也不豁免 single source）；
/// 2. DependencyGroup 既不增加也不减少路径 —— 组是路径的已确认组合，不是路径本身；
///    「组存在即豁免 SOF」是 §4.1 违规（web worker 2026-12-16 修复的偏差）；
/// 3. criticality 不属于 §4.1 —— 关键性未知是 §4.6 的认知类 Finding；
/// 4. capability 逐 (to, capability) 独立计数，不合并。
public struct SingleSourceKey: Equatable, Sendable {
    public let nodeId: String
    public let capability: Capability
    public let sourceEdgeId: String

    public init(nodeId: String, capability: Capability, sourceEdgeId: String) {
        self.nodeId = nodeId
        self.capability = capability
        self.sourceEdgeId = sourceEdgeId
    }
}

public func computeSingleSourceKeys(_ dependencies: [Dependency]) -> [SingleSourceKey] {
    var activeByTarget: [String: [Dependency]] = [:]
    var keyOrder: [String] = []
    for edge in dependencies where edge.state == .active {
        let key = "\(edge.to)|\(edge.capability.wire)"
        if activeByTarget[key] == nil { keyOrder.append(key) }
        activeByTarget[key, default: []].append(edge)
    }
    var keys: [SingleSourceKey] = []
    for key in keyOrder {
        guard let edges = activeByTarget[key], edges.count == 1, let edge = edges.first else { continue }
        keys.append(
            SingleSourceKey(
                nodeId: edge.to,
                capability: edge.capability,
                sourceEdgeId: edge.id
            )
        )
    }
    return keys.sorted { lhs, rhs in
        if lhs.nodeId != rhs.nodeId { return lhs.nodeId < rhs.nodeId }
        if lhs.capability.wire != rhs.capability.wire { return lhs.capability.wire < rhs.capability.wire }
        return lhs.sourceEdgeId < rhs.sourceEdgeId
    }
}