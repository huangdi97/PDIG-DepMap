/**
 * PDIG Web Runtime Protocol（UI ⇄ Domain Worker）。
 *
 * 铁律：
 * - UI 不认识 SQL、不认识表名、不认识 Core Repository；只消费 projection DTO。
 * - 所有 Truth（continuity / stale / readiness / findings / verification / rebase）
 *   只能由 Worker 内的 Core 计算。
 * - After（计划投影）永远不等于 Reality；DTO 上带 `projection` 显式标记。
 */
import type {
  Capability,
  Criticality,
  DepNode,
  DependencyGroup,
  DependencyGroupProposal,
  DependencyProposal,
  NodeKind,
  Relation,
} from '@core/domain/types.ts'
import type {
  IdentityAnchorProfile,
  MaintenanceProfileDecode,
  RegionFact,
} from '@core/domain/canonical-profiles.ts'
import type {
  ChangePlan,
  ChangePlanWorkflowState,
  ImpactSnapshot,
  PlanAction,
  PlanEffectiveStatus,
  PlanReadiness,
  PlanRebaseDiff,
} from '@core/domain/change-plan.ts'
import type { InfrastructureFinding } from '@core/domain/infrastructure-findings.ts'
import type { SourceInstance } from '@core/domain/source.ts'
import type { MappingProfile } from '@core/sources/types.ts'
import type { DiscoveryCandidate } from '@core/repositories/discovery-candidate-repository.ts'
import type { RealityDrift } from '@core/repositories/reality-drift-repository.ts'

// ---------------------------------------------------------------------------
// 错误模型（内部错误码；用户文案由 UI 映射，不暴露底层细节）
// ---------------------------------------------------------------------------

export type WebErrorCode =
  | 'AUTH_FAILED'
  | 'TAMPERED'
  | 'UNSUPPORTED_FORMAT'
  | 'CORRUPT_VAULT'
  | 'KDF_BOUNDS'
  | 'STORAGE_FULL'
  | 'STORAGE_ERROR'
  | 'LEASE_LOST'
  | 'STATE_LOCKED'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'IMPORT_FAILED'
  | 'FILE_TOO_LARGE'
  | 'UNKNOWN'

export interface RpcError {
  code: WebErrorCode
  message: string
  recoverable: boolean
}

// ---------------------------------------------------------------------------
// 生命周期
// ---------------------------------------------------------------------------

export type VaultLifecycle =
  | 'no_vault'
  | 'locked'
  | 'unlocking'
  | 'unlocked'
  | 'locking'
  | 'auth_failed'
  | 'corrupt_vault'
  | 'unsupported_vault'
  | 'storage_error'
  | 'lease_denied'

export interface StorageFacts {
  /** navigator.storage.persisted()；false = 浏览器可能清理本地数据。 */
  persisted: boolean
  /** 已请求 persist，返回 false 表示被拒绝。 */
  persistRequested: boolean
  usageBytes: number | null
  quotaBytes: number | null
}

export interface VaultStatus {
  lifecycle: VaultLifecycle
  hasVault: boolean
  graphRevision: number
  schemaVersion: number
  autoLockMinutes: number
  lastSavedAt: string | null
  /** 最近一次 mutation 的持久化是否成功。false = 变更未安全保存。 */
  persisted: boolean
  storage: StorageFacts
  demoMode: boolean
  errorCode: WebErrorCode | null
}

// ---------------------------------------------------------------------------
// 投影 DTO
// ---------------------------------------------------------------------------

export interface NodeSummary {
  id: string
  kind: NodeKind
  name: string
  templateId: string | null
  issuer: string | null
  last4: string | null
  archived: boolean
  dependencyCount: number
  unknownCriticalityCount: number
  /** 受治理 IdentityAnchorProfile 解出的 subtype；未确认/非法一律 null（裸 fields.subtype 不作数）。 */
  identitySubtype: string | null
  /** Region Lens 投影后的当前地区；未记录或冲突一律 null，绝不猜测。 */
  regionTerritory: string | null
}

export interface DependencyView {
  id: string
  from: string
  fromName: string
  relation: Relation
  to: string
  toName: string
  capability: Capability
  criticality: Criticality
  groupId: string | null
  state: 'active' | 'retired'
  origin: 'manual' | 'proposal'
  confirmedAt: string
  lastVerifiedAt: string
  retiredAt: string | null
  verificationBasisType: string | null
}

export interface GroupView extends DependencyGroup {
  memberEdges: DependencyView[]
}

/** 组合提案成员视图：worker 侧把 logical key 解析成名称与活跃态，UI 不解析 key 格式。 */
export interface GroupProposalMemberView {
  key: string
  fromName: string | null
  relation: Relation
  capability: Capability
  active: boolean
}

/**
 * DependencyGroupProposal 投影：附目标与成员名称。
 * 铁律：Proposal ≠ Reality —— 只有用户确认后才会成为 DependencyGroup。
 */
export interface GroupProposalView extends DependencyGroupProposal {
  targetName: string | null
  members: GroupProposalMemberView[]
}

export interface FindingView extends InfrastructureFinding {
  relatedNodeIds: string[]
}

export interface ActionView {
  action: PlanAction
  /** 前置动作未完成 → 该动作当前不可被标记完成。 */
  blockedByPrerequisites: string[]
  /** 稳定拓扑序位（1-based）。 */
  order: number
}

export interface PlanSummary {
  id: string
  title: string
  scenario: string
  templateId: string | null
  workflowState: ChangePlanWorkflowState
  effectiveStatus: PlanEffectiveStatus
  readiness: PlanReadiness
  targetNodeId: string | null
  targetName: string | null
  lastAnalyzedGraphRevision: number
  currentGraphRevision: number
  stale: boolean
  actionCount: number
  doneCount: number
  verifiedCount: number
  pendingVerificationCount: number
  effectiveDate: string | null
  updatedAt: string
}

export interface PlanDetailView {
  plan: ChangePlan
  summary: PlanSummary
  actions: ActionView[]
  /** Current：当前 Reality 的模拟（Confirmed Now）。 */
  current: ImpactSnapshot | null
  /** After：计划投影，未发生（Plan Projection）。 */
  projection: ImpactSnapshot | null
  /** 最近一次 rebase 的真实差异（非硬编码）。 */
  lastRebase: { at: string; fromRevision: number; toRevision: number; diff: PlanRebaseDiff } | null
  dagViolations: string[]
  readiness: PlanReadiness
}

export interface RecordView {
  id: string
  kind:
    | 'action_completion'
    | 'action_verification'
    | 'change_plan'
    | 'reality_drift'
    | 'node_expiry'
    | 'source_freshness'
  title: string
  subtitle: string
  /** 现实发生时间：Core 不记录时为 null（UI 必须显示「发生时间未记录」）。 */
  occurredAt: string | null
  /** 记录时间：用户/系统写入记录的时间。 */
  recordedAt: string | null
  /** 验证时间：独立验证通过时间。 */
  verifiedAt: string | null
  status: string
  sourceType: string
  sourceId: string
  planId: string | null
  actionId: string | null
  /** 该记录归属的对象（Core 决定；无归属时 null，UI 不得猜测）。 */
  nodeId: string | null
  nodeName: string | null
  evidenceRefs: string[]
}

export interface NowProjection {
  counts: {
    nodes: number
    dependencies: number
    archivedNodes: number
    unknownCriticality: number
    unknownBoundaries: number
    pendingVerifications: number
    stalePlans: number
    activePlans: number
  }
  byKind: Array<{ kind: NodeKind; count: number }>
  keyInfrastructure: NodeSummary[]
  changes: PlanSummary[]
  attention: FindingView[]
  pendingVerification: Array<{
    planId: string
    planTitle: string
    actionId: string
    actionTitle: string
    doneAt: string | null
  }>
  nextSteps: Array<{ id: string; label: string; detail: string; route: string }>
  regionLens: RegionLensView
  /**
   * 跨越地区的已确认关系（两端都已有已确认地区事实，且地区不同）。
   * 只用于在地球上画连线：同地区关系不产生连线；没有地区事实的一端不参与。
   */
  regionLinks: Array<{ from: string; to: string; count: number; relationKinds: string[] }>
}

export interface InfrastructureProjection {
  counts: Array<{ kind: NodeKind; count: number }>
  archivedCount: number
  nodes: NodeSummary[]
  templates: Array<{ kind: NodeKind; label: string }>
  /** 身份锚点类型的受控词表（Canonical IDENTITY_ANCHOR_SUBTYPES），UI 不手写副本。 */
  identityEditor: { subtypes: string[] }
  regionLens: RegionLensView
  /**
   * 「我」页的入口数据：只统计已确认对象上的受治理资料。
   * 未记录 ≠ 没有：count 为 0 时必须由 UI 说明这一点。
   */
  materials: {
    identityAnchors: Array<{ id: string; name: string; subtype: string | null }>
    regionFacet: string | null
    regionCount: number
    unassignedCount: number
    maintenance: { nodesWithFacts: number; nodesWithSchedules: number; factCount: number }
  }
}

/**
 * Region Lens 投影（只聚合已确认 RegionFact，永不推断）。
 *
 * - `selected`：所有 confirmed 对象收敛到同一地区（按 facet 优先级取最高优先级）。
 * - `needs_review`：同优先级出现不同地区，绝不静默挑一个。
 * - `unknown`：没有可用地区事实。
 * - `unassigned`：存在对象但没有任何当前地区事实（未记录 ≠ 现实中不存在）。
 */
export interface RegionLensView {
  status: 'selected' | 'needs_review' | 'unknown'
  facet: string | null
  regions: RegionAggregate[]
  unassignedCount: number
  conflictTerritories: string[]
}
export interface RegionAggregate {
  territoryCode: string
  /** 消费端展示名；地区展示名是 presentation，不是 Canonical 事实。 */
  label: string
  objectCount: number
  /**
   * 该地区 bucket 里的已确认对象（与 `objectCount` 一一对应）。
   * 抽屉与筛选只读这里 —— 计数与清单不可能互相漂移。
   */
  objects: NodeSummary[]
  byKind: Array<{ kind: NodeKind; count: number }>
  attentionCount: number
  /** 该地区内部的地区事实冲突数（需要复核，不改变事实）。 */
  needsReviewCount: number
}

export interface RegionLensView {
  status: 'selected' | 'needs_review' | 'unknown'
  facet: string | null
  regions: RegionAggregate[]
  unassignedCount: number
  conflictTerritories: string[]
}

/**
 * 维护到期项（occurrence）投影。
 *
 * 铁律：只有 Core 记录过 `next_due_at` 才有到期日。
 * 没有记录时状态必须是 `no_date` —— 不允许用 cadence + 上次完成时间推算（那是编造日期）。
 */
export interface MaintenanceOccurrence {
  scheduleId: string
  kind: string
  status: 'overdue' | 'due_soon' | 'scheduled' | 'no_date'
  dueAt: string | null
  basis: 'recorded_next_due_at' | 'not_recorded'
  lastCompletedAt: string | null
  state: string
}

/** 展示偏好（自转暂停等）：存 vault 内文档，不写 localStorage 明文。 */
export interface PresentationProfile {
  globePaused: boolean
  updatedAt: string | null
}

export interface NodeDetailProjection {
  node: DepNode
  outgoing: DependencyView[]
  incoming: DependencyView[]
  groups: GroupView[]
  findings: FindingView[]
  plans: PlanSummary[]
  records: RecordView[]
  changeTemplates: Array<{ id: string; title: string; requiredInputs: string[] }>
  changeBoundary: string | null
  /** 受治理 IdentityAnchorProfile（未确认时为 null，不是"默认 phone"）。 */
  identityProfile: IdentityAnchorProfile | null
  /**
   * 与当前锚点「可能重复」的其他活跃身份锚点（spec §23：同 subtype + 同比较键）。
   * 只读审查投影 —— 不合并、不退役、不 bump revision；UI 必须披露「系统不会自动合并」。
   */
  identityDuplicates: Array<{ id: string; name: string }>
  /** 当前有效的地区事实（已确认且在有效期内）。 */
  regionFacts: RegionFact[]
  /** 受治理的维护资料；version=null 表示未记录（≠ 0 / 免费 / 无需维护）。 */
  maintenance: MaintenanceProfileDecode
  /** 维护到期项投影（按 Core 记录的状态分组，未知日期不编造）。 */
  maintenanceOccurrences: MaintenanceOccurrence[]
  /**
   * 维护编辑器的受控词表：来自 Core 的 Canonical 枚举，UI 不手写枚举副本。
   * 写入仍然只走 `update_maintenance_fact` 命令（fencing/epoch 与其它命令一致）。
   */
  maintenanceEditor: {
    /** Canonical 维护事实种类（来自 core/domain/canonical-profiles）。 */
    factKinds: string[]
    /** Canonical 值类型词表；UI 不手写枚举副本。 */
    valueTypes: string[]
  }
  /** Canonical 地区词表（facet + ISO 3166 alpha-2），由 Core 投影，UI 不手写副本。 */
  regionEditor: { facets: string[]; territories: string[] }
  /** 针对该对象的待决组合提案（已按「≥2 活跃成员 + 未被活跃组覆盖」过滤）。 */
  groupProposals: GroupProposalView[]
  /** 身份类型重确认的受控词表（Canonical IDENTITY_ANCHOR_SUBTYPES），UI 不手写副本。 */
  identityEditor: { subtypes: string[] }
}

export interface FindingsProjection {
  findings: FindingView[]
  counts: Record<string, number>
}
export interface PlansProjection {
  plans: PlanSummary[]
  templates: Array<{
    id: string
    title: string
    description: string
    requiredInputs: Array<{ key: string; description: string }>
    supportedCapabilities: Capability[]
  }>
  graphRevision: number
}

export interface RecordsProjection {
  records: RecordView[]
}

export interface ImportStateProjection {
  sources: SourceInstance[]
  candidates: DiscoveryCandidate[]
  proposals: Array<DependencyProposal & { fromName: string; toName: string }>
  groupProposals: GroupProposalView[]
  drifts: Array<RealityDrift & { targetName: string; fromName: string }>
  adapters: Array<{ id: string; label: string; requiresMapping: boolean }>
  lastSession: {
    id: string
    adapterId: string | null
    startedAt: string
    completedAt: string | null
    rawCount: number
    newUniqueCount: number
    duplicateCount: number
    proposalCount: number
    errorCount: number
  } | null
}

export interface SearchResult {
  type: 'node' | 'plan' | 'finding' | 'record' | 'source'
  id: string
  title: string
  detail: string
  route: string
  /** 结果来自哪类记录（Core 给出，不由 UI 推断）。 */
  source:
    'confirmed_reality' | 'change_plan' | 'derived_finding' | 'evidence_record' | 'import_source'
  /** 确认状态：只有 Reality 是 confirmed；计划是 projection；记录/来源是 evidence。 */
  confirmation: 'confirmed' | 'projection' | 'derived' | 'evidence'
}

export interface SearchProjection {
  query: string
  results: SearchResult[]
}

export interface DiagnosticsProjection {
  graphRevision: number
  schemaVersion: number
  counts: Record<string, number>
  integrityOrphans: Record<string, number>
  templates: string[]
  lastSavedAt: string | null
  storage: StorageFacts
}

// ---------------------------------------------------------------------------
// Commands / Queries
// ---------------------------------------------------------------------------

export interface NodeCreatePayload {
  kind: NodeKind
  name: string
  templateId?: string | null
  issuer?: string | null
  last4?: string | null
  fields?: Record<string, unknown>
}

export interface NodePatchPayload {
  name?: string
  issuer?: string | null
  last4?: string | null
  fields?: Record<string, unknown>
  archived?: boolean
}

export interface WriterFencePayload {
  ownerId: string
  epoch: number
}

export type WebCommand =
  | { type: 'set_lease_fence'; fence: WriterFencePayload }
  | { type: 'create_vault'; password: string }
  | { type: 'unlock'; password: string }
  | { type: 'lock' }
  | { type: 'create_node'; payload: NodeCreatePayload }
  | { type: 'update_node'; id: string; patch: NodePatchPayload }
  | { type: 'archive_node'; id: string; archived: boolean }
  | {
      type: 'confirm_dependency'
      from: string
      relation: Relation
      to: string
      capability: Capability
      criticality: Criticality
    }
  | { type: 'retire_dependency'; id: string }
  | { type: 'update_criticality'; id: string; criticality: Criticality }
  | {
      type: 'create_group'
      targetNodeId: string
      capability: Capability
      mode: 'ANY' | 'ALL'
      memberEdgeIds: string[]
    }
  | { type: 'retire_group'; id: string }
  | { type: 'accept_proposal'; key: string; criticality: Criticality }
  | { type: 'reject_proposal'; key: string }
  | { type: 'detect_group_proposals' }
  | { type: 'accept_group_proposal'; key: string }
  | { type: 'reject_group_proposal'; key: string }
  | { type: 'create_plan'; templateId: string; inputs: Record<string, string> }
  | { type: 'analyze_plan'; planId: string }
  | { type: 'transition_plan'; planId: string; state: ChangePlanWorkflowState }
  | { type: 'complete_action'; planId: string; actionId: string }
  | { type: 'verify_action'; planId: string; actionId: string }
  | {
      type: 'import_file'
      fileName: string
      dataBase64: string
      adapterId: string
      /** 这份账单属于哪个账户（Core 的路由建议依赖 SourceInstance.accountNodeId）。 */
      accountNodeId?: string
      /** Generic CSV 必须由用户显式给出字段映射（禁止自动猜测）。 */
      mapping?: MappingProfile
    }
  | { type: 'resolve_merchant'; merchantRaw: string; nodeId: string }
  | { type: 'finalize_import' }
  | { type: 'accept_candidate'; id: string }
  | { type: 'dismiss_candidate'; id: string }
  | { type: 'resolve_drift'; driftId: string; resolution: 'replacement' | 'additional' | 'dismiss' }
  | { type: 'export_backup'; password: string | null }
  | { type: 'restore_backup'; fileText: string; password: string; newVaultPassword: string | null }
  | { type: 'reset_local_data' }
  | { type: 'seed_demo' }
  | {
      type: 'update_maintenance_fact'
      nodeId: string
      kind: string
      valueType: string
      value: string
    }
  | { type: 'set_region_fact'; nodeId: string; facet: string; territoryCode: string }
  | { type: 'set_identity_subtype'; id: string; subtype: string }
  | { type: 'set_identity_identifier'; id: string; value: string }
  | { type: 'complete_maintenance'; nodeId: string; scheduleId: string }
  | { type: 'set_presentation'; globePaused: boolean }

export type WebQuery =
  | { type: 'get_status' }
  | { type: 'get_now' }
  | { type: 'get_infrastructure' }
  | { type: 'get_node_detail'; id: string }
  | { type: 'get_findings' }
  | { type: 'get_plans' }
  | { type: 'get_plan_detail'; id: string }
  | { type: 'get_records' }
  | { type: 'get_import_state' }
  | { type: 'search'; query: string }
  | { type: 'get_diagnostics' }
  | { type: 'get_presentation' }

export interface CommandResultMap {
  create_vault: VaultStatus
  set_lease_fence: { ok: true; epoch: number }
  unlock: VaultStatus
  lock: VaultStatus
  create_node: { id: string }
  update_node: { id: string }
  archive_node: { id: string }
  confirm_dependency: { id: string; reactivated: boolean; verified: boolean }
  retire_dependency: { id: string }
  update_criticality: { id: string }
  create_group: { id: string; reactivated: boolean }
  retire_group: { id: string }
  accept_proposal: { id: string; created: boolean }
  reject_proposal: { ok: true }
  detect_group_proposals: { keys: string[] }
  accept_group_proposal: { id: string }
  reject_group_proposal: { ok: true }
  create_plan: { id: string }
  analyze_plan: { id: string; revisionChanged: boolean; addedImpacts: number }
  transition_plan: { id: string; state: ChangePlanWorkflowState }
  complete_action: { id: string }
  verify_action: { id: string }
  set_region_fact: { nodeId: string; facet: string; territoryCode: string }
  set_identity_subtype: { id: string; subtype: string }
  set_identity_identifier: { id: string }
  import_file: {
    sessionId: string
    rawCount: number
    candidateCount: number
    unresolvedCount: number
    errorCount: number
    merchants: Array<{
      merchantRaw: string
      resolvedNodeId: string | null
      observationCount: number
      resolution: string
    }>
  }
  resolve_merchant: { ok: true }
  finalize_import: {
    sessionId: string
    newUniqueCount: number
    duplicateCount: number
    proposalKeys: string[]
    unresolvedMerchants: string[]
  }
  accept_candidate: { nodeId: string | null }
  dismiss_candidate: { ok: true }
  resolve_drift: { ok: true }
  export_backup: { fileName: string; containerJson: string; formatVersion: number }
  restore_backup: { graphRevision: number; counts: Record<string, number> }
  reset_local_data: { ok: true }
  seed_demo: { ok: true }
  update_maintenance_fact: { nodeId: string; kind: string }
  complete_maintenance: { nodeId: string; scheduleId: string }
  set_presentation: PresentationProfile
}

export interface QueryResultMap {
  get_status: VaultStatus
  get_now: NowProjection
  get_infrastructure: InfrastructureProjection
  get_node_detail: NodeDetailProjection
  get_findings: FindingsProjection
  get_plans: PlansProjection
  get_plan_detail: PlanDetailView
  get_records: RecordsProjection
  get_import_state: ImportStateProjection
  search: SearchProjection
  get_diagnostics: DiagnosticsProjection
  get_presentation: PresentationProfile
}

export type RequestBody =
  | { id: number; kind: 'command'; command: WebCommand }
  | { id: number; kind: 'query'; query: WebQuery }

export type ResponseBody =
  | { id: number; ok: true; data: unknown; epoch?: number }
  | { id: number; ok: false; error: RpcError; epoch?: number }

export type { ImpactSnapshot } from '@core/domain/change-plan.ts'

export type CommandType = WebCommand['type']
export type QueryType = WebQuery['type']

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
