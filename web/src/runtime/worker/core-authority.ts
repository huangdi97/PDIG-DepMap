/**
 * CoreAuthority —— Worker 内的唯一 Truth 权威。
 *
 * 所有 projection / command 都经真实 PDIG Core（Repository + Service + Kernel）。
 * 此处不允许出现任何“UI 级推断”：
 * - 不写 SQL 语义规则（只用 Core Repository / Service 的公开方法）
 * - 不计算 readiness / stale / verification（用 Core 的纯函数）
 * - findings 由 Core `generateInfrastructureFindings` 产出，输入只来自已确认 Reality
 */
import {
  currentRegionFacts,
  decodeIdentityAnchorProfile,
  decodeMaintenanceProfile,
  decodeRegionFacts,
  MAINTENANCE_FACT_KINDS,
  MAINTENANCE_VALUE_TYPES,
  IDENTITY_ANCHOR_SUBTYPES,
  REGION_FACETS,
  regionLens,
  regionLensConflictTerritories,
  type IdentityAnchorProfile,
  type IdentityAnchorSubtype,
  type RegionFacet,
  type RegionFact,
} from '@core/domain/canonical-profiles.ts'
import { ISO_3166_ALPHA2_TERRITORY_CODES } from '@core/domain/canonical-territories.ts'
import { findIdentityDuplicates } from '@core/domain/identity-duplicates.ts'
import type { SqliteDriver } from '@core/db/driver.ts'
import { LATEST_SCHEMA_VERSION, currentSchemaVersion, migrate } from '@core/schema/migrations.ts'
import { checkGraphIntegrity, exportGraph, importGraph } from '@core/services/graph-serialize.ts'
import { getGraphRevision } from '@core/repositories/graph-revision.ts'
import { NodeRepository } from '@core/repositories/node-repository.ts'
import { DependencyRepository } from '@core/repositories/dependency-repository.ts'
import { DependencyGroupRepository } from '@core/repositories/group-repository.ts'
import { DependencyProposalRepository } from '@core/repositories/proposal-repository.ts'
import { DependencyGroupProposalRepository } from '@core/repositories/group-proposal-repository.ts'
import { DiscoveryCandidateRepository } from '@core/repositories/discovery-candidate-repository.ts'
import { RealityDriftRepository } from '@core/repositories/reality-drift-repository.ts'
import { ChangePlanRepository } from '@core/repositories/change-plan-repository.ts'
import { SourceInstanceRepository } from '@core/repositories/source-instance-repository.ts'
import { ImportSessionRepository } from '@core/repositories/import-session-repository.ts'
import { MetaRepository } from '@core/repositories/meta-repository.ts'
import { ChangePlanService } from '@core/services/change-plan-service.ts'
import {
  analyzePlanImpact,
  claimUnassignedImpacts,
  rebasePlan,
} from '@core/services/plan-analysis.ts'
import { computePlanReadiness } from '@core/services/plan-readiness.ts'
import { ConfirmationService } from '@core/services/confirmation-service.ts'
import { DiscoveryService } from '@core/services/discovery-service.ts'
import { RealityDriftService } from '@core/services/reality-drift-service.ts'
import { ImportCoordinator } from '@core/services/import-coordinator.ts'
import { buildTimeline } from '@core/services/timeline.ts'
import { instantiateScenario, listActiveTemplates } from '@core/scenarios/registry.ts'
import {
  computeSingleSourceKeys,
  generateInfrastructureFindings,
} from '@core/domain/infrastructure-findings.ts'
import { detectRecoveryCycles } from '@core/impact/recovery-cycle.ts'
import { validateActionDag } from '@core/domain/action-dag.ts'
import { evaluateMakeBeforeBreak } from '@core/domain/make-before-break.ts'
import { effectiveStatus, isPlanStale } from '@core/domain/change-plan.ts'
import { WeChatStatementAdapter } from '@core/sources/wechat/adapter.ts'
import { GenericCsvAdapter } from '@core/sources/generic-csv/adapter.ts'
import { OfxQfxAdapter } from '@core/sources/ofx/adapter.ts'
import type { EvidenceSourceAdapter } from '@core/sources/types.ts'
import type {
  Capability,
  DepNode,
  Dependency,
  DependencyGroup,
  NodeKind,
} from '@core/domain/types.ts'
import { dependencyLogicalKey } from '@core/domain/types.ts'
import type { ChangePlan, PlanRebaseDiff } from '@core/domain/change-plan.ts'
import type {
  ActionView,
  DependencyView,
  DiagnosticsProjection,
  FindingView,
  FindingsProjection,
  GroupProposalView,
  GroupView,
  ImportStateProjection,
  InfrastructureProjection,
  NodeDetailProjection,
  NodeSummary,
  NowProjection,
  PlanDetailView,
  PlanSummary,
  PlansProjection,
  RecordView,
  RecordsProjection,
  SearchProjection,
  WebCommand,
  WebQuery,
  RegionAggregate,
  RegionLensView,
  MaintenanceOccurrence,
  PresentationProfile,
} from '../protocol.ts'
import { isRecord } from '../protocol.ts'

/** meta 表里的展示偏好文档 key（vault 内文档，随加密快照持久化）。 */
const PRESENTATION_PROFILE_KEY = 'presentation_profile_v1'

const NODE_KIND_LABELS: Array<{ kind: NodeKind; label: string }> = [
  { kind: 'identity_anchor', label: '身份锚点' },
  { kind: 'payment_instrument', label: '支付工具' },
  { kind: 'account', label: '账户' },
  { kind: 'service', label: '服务' },
  { kind: 'membership', label: '会员' },
  { kind: 'device', label: '设备' },
  { kind: 'custom', label: '自定义' },
]

const REGION_LABEL_FORMATTER: Intl.DisplayNames | null = (() => {
  try {
    return new Intl.DisplayNames(['zh-Hans'], { type: 'region' })
  } catch {
    return null
  }
})()

/**
 * 消费端地区展示名。
 *
 * 这是 presentation，不是 Canonical 事实：用运行环境自带的 Intl 数据（离线、无网络），
 * 取不到就退回 ISO 代码本身，绝不推断用户所在地区。
 */
function regionLabel(territoryCode: string): string {
  if (REGION_LABEL_FORMATTER !== null) {
    try {
      const label = REGION_LABEL_FORMATTER.of(territoryCode)
      if (typeof label === 'string' && label !== '' && label !== territoryCode) return label
    } catch {
      // 非法代码：退回代码本身。
    }
  }
  return territoryCode
}

const CHANGE_BOUNDARY_BY_KIND: Partial<Record<NodeKind, string>> = {
  account: '账户变更尚未开放正式可执行模板；不会用通用步骤替代真实变更语义。',
  service: '服务迁移尚未开放正式可执行模板；不会把关系数量当作迁移计划。',
  membership: '会员变更尚未开放正式可执行模板；影响不会由界面自行推断。',
  device: '设备变更尚未开放正式可执行模板；不会伪造设备关系。',
  custom: '此对象暂不能直接创建变更计划。',
}

const MBB_CAPABILITIES: Capability[] = ['access', 'authentication', 'recovery', 'communication']
const STALE_DEPENDENCY_DAYS = 90

export class AuthorityError extends Error {
  readonly code:
    | 'VALIDATION'
    | 'NOT_FOUND'
    | 'CONFLICT'
    | 'STATE_LOCKED'
    | 'IMPORT_FAILED'
    | 'UNSUPPORTED_FORMAT'
    | 'FILE_TOO_LARGE'
    | 'LEASE_LOST'

  constructor(code: AuthorityError['code'], message: string) {
    super(message)
    this.name = 'AuthorityError'
    this.code = code
  }
}

export interface AuthorityHooks {
  /** 每次图变更后：exportGraph 的结果交给加密持久化层。失败必须抛出。 */
  persist: (payloadJson: string, graphRevision: number) => Promise<void>
}

export class CoreAuthority {
  readonly driver: SqliteDriver
  private readonly nodes: NodeRepository
  private readonly deps: DependencyRepository
  private readonly groups: DependencyGroupRepository
  private readonly proposals: DependencyProposalRepository
  private readonly groupProposals: DependencyGroupProposalRepository
  private readonly candidates: DiscoveryCandidateRepository
  private readonly drifts: RealityDriftRepository
  private readonly plans: ChangePlanRepository
  private readonly sources: SourceInstanceRepository
  private readonly sessions: ImportSessionRepository
  private readonly changePlans: ChangePlanService
  private readonly confirmations: ConfirmationService
  private readonly discovery: DiscoveryService
  private readonly driftService: RealityDriftService
  private readonly hooks: AuthorityHooks
  private readonly now: () => string
  private readonly meta: MetaRepository

  private importPending: {
    coordinator: ImportCoordinator
    sessionId: string
    adapterId: string
  } | null = null
  private lastImportSummary: ImportStateProjection['lastSession'] = null
  private readonly lastRebase = new Map<
    string,
    { at: string; fromRevision: number; toRevision: number; diff: PlanRebaseDiff }
  >()

  constructor(driver: SqliteDriver, hooks: AuthorityHooks, now: () => string) {
    this.driver = driver
    this.hooks = hooks
    this.now = now
    this.nodes = new NodeRepository(driver)
    this.meta = new MetaRepository(driver)
    this.deps = new DependencyRepository(driver)
    this.groups = new DependencyGroupRepository(driver)
    this.proposals = new DependencyProposalRepository(driver)
    this.groupProposals = new DependencyGroupProposalRepository(driver)
    this.candidates = new DiscoveryCandidateRepository(driver)
    this.drifts = new RealityDriftRepository(driver)
    this.plans = new ChangePlanRepository(driver)
    this.sources = new SourceInstanceRepository(driver)
    this.sessions = new ImportSessionRepository(driver)
    this.changePlans = new ChangePlanService(driver)
    this.confirmations = new ConfirmationService(driver)
    this.discovery = new DiscoveryService(driver)
    this.driftService = new RealityDriftService(driver)
  }

  /** 新建空图（迁移到最新 schema）。 */
  static initialize(driver: SqliteDriver, hooks: AuthorityHooks, now: () => string): CoreAuthority {
    migrate(driver, now(), LATEST_SCHEMA_VERSION)
    return new CoreAuthority(driver, hooks, now)
  }

  /** 从 payload 恢复（restore / unlock 后重建内存图）。 */
  static fromPayload(
    driver: SqliteDriver,
    payloadJson: string,
    hooks: AuthorityHooks,
    now: () => string,
  ): CoreAuthority {
    migrate(driver, now(), LATEST_SCHEMA_VERSION)
    importGraph(driver, payloadJson)
    return new CoreAuthority(driver, hooks, now)
  }

  schemaVersion(): number {
    return currentSchemaVersion(this.driver)
  }

  graphRevision(): number {
    return getGraphRevision(this.driver)
  }

  exportPayload(): string {
    return exportGraph(this.driver).payloadJson
  }

  /** 持久化当前图（persist-before-ack 的落盘步骤）。 */
  async persistNow(): Promise<void> {
    const payload = this.exportPayload()
    await this.hooks.persist(payload, this.graphRevision())
  }

  // -------------------------------------------------------------------------
  // Commands
  // -------------------------------------------------------------------------

  async command(command: WebCommand): Promise<unknown> {
    switch (command.type) {
      case 'create_node': {
        const node = this.nodes.create({
          kind: command.payload.kind,
          name: command.payload.name,
          templateId: command.payload.templateId ?? null,
          issuer: command.payload.issuer ?? null,
          last4: command.payload.last4 ?? null,
          fields: command.payload.fields ?? {},
        })
        await this.commit()
        return { id: node.id }
      }
      case 'update_node': {
        const node = this.nodes.update(command.id, command.patch)
        await this.commit()
        return { id: node.id }
      }
      case 'archive_node': {
        const node = this.nodes.update(command.id, { archived: command.archived })
        await this.commit()
        return { id: node.id }
      }
      case 'confirm_dependency': {
        const result = this.confirmations.addManualDependency({
          from: command.from,
          relation: command.relation,
          to: command.to,
          capability: command.capability,
          criticality: command.criticality,
        })
        this.confirmations.detectGroupProposals()
        await this.commit()
        return { id: result.id, reactivated: false, verified: false }
      }
      case 'retire_dependency': {
        this.assertMakeBeforeBreak(command.id)
        const dependency = this.confirmations.retireDependency(command.id)
        this.confirmations.detectGroupProposals()
        await this.commit()
        return { id: dependency.id }
      }
      case 'update_criticality': {
        // 用户对自己已确认关系的 criticality 决策更新（§9：机器永不产生 required；
        // INV12：unknown 只 needs_review）。值真正变化时 repository 内部 bump graphRevision。
        const updated = this.deps.updateCriticality(command.id, command.criticality)
        await this.commit()
        return { id: updated.id }
      }
      case 'create_group': {
        if (command.memberEdgeIds.length < 2) {
          throw new AuthorityError('VALIDATION', '备用路径组合至少需要两条已确认关系')
        }
        const members = command.memberEdgeIds.map((id) => {
          const edge = this.deps.getById(id)
          if (!edge) throw new AuthorityError('NOT_FOUND', `dependency not found: ${id}`)
          return edge
        })
        for (const edge of members) {
          if (edge.to !== command.targetNodeId || edge.capability !== command.capability) {
            throw new AuthorityError('VALIDATION', '组合成员必须与目标对象和 capability 一致')
          }
        }
        const result = this.groups.confirm(
          {
            targetNodeId: command.targetNodeId,
            capability: command.capability,
            mode: command.mode,
            memberEdgeIds: command.memberEdgeIds,
          },
          members.map((edge) =>
            dependencyLogicalKey({
              from: edge.from,
              relation: edge.relation,
              to: edge.to,
              capability: edge.capability,
            }),
          ),
        )
        for (const edge of members) this.deps.setGroupId(edge.id, result.group.id)
        this.confirmations.detectGroupProposals()
        await this.commit()
        return { id: result.group.id, reactivated: result.reactivated }
      }
      case 'retire_group': {
        const group = this.groups.retire(command.id)
        this.confirmations.detectGroupProposals()
        await this.commit()
        return { id: group.id }
      }
      case 'accept_proposal': {
        const result = this.confirmations.acceptProposal(command.key, command.criticality)
        this.confirmations.detectGroupProposals()
        await this.commit()
        return { id: result.dependency.id, created: result.created }
      }
      case 'reject_proposal': {
        this.confirmations.rejectProposal(command.key)
        await this.commit()
        return { ok: true }
      }
      case 'detect_group_proposals': {
        const keys = this.confirmations.detectGroupProposals()
        await this.commit()
        return { keys }
      }
      case 'accept_group_proposal': {
        const group = this.confirmations.acceptGroupProposal(command.key)
        await this.commit()
        return { id: group.id }
      }
      case 'reject_group_proposal': {
        this.confirmations.rejectGroupProposal(command.key)
        await this.commit()
        return { ok: true }
      }
      case 'create_plan': {
        const plan = instantiateScenario(this.driver, command.templateId, command.inputs)
        this.analyze(plan.id)
        await this.commit()
        return { id: plan.id }
      }
      case 'analyze_plan': {
        const result = this.analyze(command.planId)
        await this.commit()
        return {
          id: command.planId,
          revisionChanged: result.revisionChanged,
          addedImpacts: result.diff.addedImpacts.length,
        }
      }
      case 'transition_plan': {
        const plan = this.changePlans.transition(command.planId, command.state)
        await this.commit()
        return { id: plan.id, state: plan.workflowState }
      }
      case 'complete_action': {
        this.assertPlanActionsAllowed(command.planId)
        const plan = this.changePlans.completeAction(command.planId, command.actionId)
        await this.commit()
        return { id: plan.id }
      }
      case 'verify_action': {
        this.assertPlanActionsAllowed(command.planId)
        const plan = this.changePlans.verifyActionManually(command.planId, command.actionId)
        await this.commit()
        return { id: plan.id }
      }
      case 'import_file': {
        const result = await this.importFile(command)
        await this.commit()
        return result
      }
      case 'resolve_merchant': {
        if (!this.importPending) throw new AuthorityError('CONFLICT', '没有正在进行的导入')
        this.importPending.coordinator.resolveMerchant(command.merchantRaw, command.nodeId)
        return { ok: true }
      }
      case 'finalize_import': {
        if (!this.importPending) throw new AuthorityError('CONFLICT', '没有正在进行的导入')
        const pending = this.importPending
        this.importPending = null
        const outcome = await pending.coordinator.finalize()
        this.lastImportSummary = {
          id: outcome.session.id,
          adapterId: outcome.session.adapterId,
          startedAt: outcome.session.startedAt,
          completedAt: outcome.session.completedAt,
          rawCount: outcome.session.rawCount,
          newUniqueCount: outcome.newUniqueCount,
          duplicateCount: outcome.duplicateCount,
          proposalCount: outcome.proposalKeys.length,
          errorCount: outcome.errorCount,
        }
        // 正向证据 → 漂移信号（Core RealityDriftService）。
        // 只产生「可能发生了变化」的候选，**不改写 Reality**；由用户在 Import 页显式确认。
        for (const key of outcome.proposalKeys) {
          const proposal = this.proposals.getByKey(key)
          if (!proposal) continue
          this.driftService.detectFromEvidence({
            targetNodeId: proposal.to,
            capability: proposal.capability,
            signals: [
              {
                fromNodeId: proposal.from,
                observations: proposal.observationCount,
                evidenceRef: proposal.evidenceRefs[0] ?? proposal.key,
                proposalKey: proposal.key,
              },
            ],
          })
        }
        await this.commit()
        return {
          sessionId: outcome.session.id,
          newUniqueCount: outcome.newUniqueCount,
          duplicateCount: outcome.duplicateCount,
          proposalKeys: outcome.proposalKeys,
          unresolvedMerchants: outcome.unresolvedMerchants,
        }
      }
      case 'accept_candidate': {
        const result = this.discovery.accept(command.id)
        await this.commit()
        return { nodeId: result.nodeId }
      }
      case 'dismiss_candidate': {
        this.discovery.dismiss(command.id)
        await this.commit()
        return { ok: true }
      }
      case 'resolve_drift': {
        if (command.resolution === 'dismiss') {
          this.driftService.dismiss(command.driftId)
        } else if (command.resolution === 'replacement') {
          this.driftService.resolveAsReplacement(command.driftId)
        } else {
          this.driftService.resolveAsAdditionalPath(command.driftId)
        }
        await this.commit()
        return { ok: true }
      }
      case 'update_maintenance_fact': {
        this.updateMaintenanceFact(command.nodeId, command.kind, command.valueType, command.value)
        await this.commit()
        return { nodeId: command.nodeId, kind: command.kind }
      }
      case 'set_region_fact': {
        this.setRegionFact(command.nodeId, command.facet as RegionFacet, command.territoryCode)
        await this.commit()
        return {
          nodeId: command.nodeId,
          facet: command.facet,
          territoryCode: command.territoryCode,
        }
      }
      case 'set_identity_subtype': {
        this.setIdentitySubtype(command.id, command.subtype as IdentityAnchorSubtype)
        await this.commit()
        return { id: command.id, subtype: command.subtype }
      }
      case 'set_identity_identifier': {
        this.setIdentityIdentifier(command.id, command.value)
        await this.commit()
        return { id: command.id }
      }
      case 'complete_maintenance': {
        this.completeMaintenance(command.nodeId, command.scheduleId)
        await this.commit()
        return { nodeId: command.nodeId, scheduleId: command.scheduleId }
      }
      case 'set_presentation': {
        const profile = this.writePresentation(command.globePaused)
        await this.commit()
        return profile
      }
      default: {
        const unknown = command as { type: string }
        throw new AuthorityError('VALIDATION', `unsupported command: ${unknown.type}`)
      }
    }
  }

  // -------------------------------------------------------------------------
  // 维护资料（occurrence 投影 / 受控编辑）与展示偏好
  // -------------------------------------------------------------------------

  /**
   * 到期项投影：只按 Core 记录过的 `next_due_at` 判定状态。
   *
   * 没有记录 → `no_date`（不得用 cadence + 上次完成时间推算，那会编造日期）。
   */
  private maintenanceOccurrencesOf(node: DepNode): MaintenanceOccurrence[] {
    const decoded = decodeMaintenanceProfile(node.fields)
    const nowMs = Date.parse(this.now())
    const soonMs = nowMs + 30 * 24 * 60 * 60 * 1000
    const rank: Record<MaintenanceOccurrence['status'], number> = {
      overdue: 0,
      due_soon: 1,
      scheduled: 2,
      no_date: 3,
    }
    return decoded.schedules
      .filter((schedule) => schedule.state !== 'retired')
      .map((schedule): MaintenanceOccurrence => {
        const due = schedule.nextDueAt
        const dueMs = due === null ? Number.NaN : Date.parse(due)
        const status: MaintenanceOccurrence['status'] = Number.isNaN(dueMs)
          ? 'no_date'
          : dueMs < nowMs
            ? 'overdue'
            : dueMs <= soonMs
              ? 'due_soon'
              : 'scheduled'
        return {
          scheduleId: schedule.id,
          kind: schedule.kind,
          status,
          dueAt: status === 'no_date' ? null : due,
          basis: status === 'no_date' ? 'not_recorded' : 'recorded_next_due_at',
          lastCompletedAt: schedule.lastCompletedAt,
          state: schedule.state,
        }
      })
      .sort(
        (a, b) => rank[a.status] - rank[b.status] || (a.dueAt ?? '').localeCompare(b.dueAt ?? ''),
      )
  }

  /** 维护事实写入：只接受 Canonical 词表内的 kind/valueType，写后由 decoder 复验。 */
  private updateMaintenanceFact(
    nodeId: string,
    kind: string,
    valueType: string,
    value: string,
  ): void {
    const node = this.nodes.getById(nodeId)
    if (!node) throw new AuthorityError('NOT_FOUND', `对象不存在: ${nodeId}`)
    if (!(MAINTENANCE_FACT_KINDS as readonly string[]).includes(kind)) {
      throw new AuthorityError('VALIDATION', `unsupported maintenance fact kind: ${kind}`)
    }
    if (!(MAINTENANCE_VALUE_TYPES as readonly string[]).includes(valueType)) {
      throw new AuthorityError('VALIDATION', `unsupported maintenance value type: ${valueType}`)
    }
    const fields = isRecord(node.fields) ? { ...node.fields } : {}
    const profile: Record<string, unknown> = isRecord(fields['maintenance_profile'])
      ? { ...fields['maintenance_profile'] }
      : { version: 1, facts: [], schedules: [] }
    const facts: Array<Record<string, unknown>> = Array.isArray(profile['facts'])
      ? profile['facts'].filter((entry): entry is Record<string, unknown> => isRecord(entry))
      : []
    const item = {
      id: `maintenance:fact:${kind}`,
      kind,
      value_type: valueType,
      value: this.encodeMaintenanceValue(valueType, value),
      state: 'confirmed',
      verification_basis_type: 'user_confirmed',
      confirmed_at: this.now(),
    }
    const index = facts.findIndex(
      (entry) => isRecord(entry) && (entry['kind'] === kind || entry['id'] === item.id),
    )
    if (index >= 0) facts[index] = item
    else facts.push(item)
    profile['facts'] = facts
    fields['maintenance_profile'] = profile
    // 写后复验：decoder 不认可的值一律不落盘（宁可漏报，不写不确定）。
    const probe = decodeMaintenanceProfile(fields)
    if (!probe.facts.some((fact) => fact.kind === kind)) {
      throw new AuthorityError('VALIDATION', `维护事实无效: ${kind}`)
    }
    this.nodes.update(nodeId, { fields })
  }

  private encodeMaintenanceValue(valueType: string, value: string): string | number | boolean {
    if (valueType === 'integer') return Number.parseInt(value, 10)
    if (valueType === 'boolean') return value === 'true'
    return value
  }

  /**
   * 确认一条地区事实（governed region_facts v1，写后复验）。
   * - 同一 facet 的旧 confirmed 事实先置 retired（一个 facet 一个当前地区，不静默并存）；
   * - 新事实一律 state=confirmed + user_confirmed，由 Core decoder fail-closed 复验后才落盘。
   */
  private setRegionFact(nodeId: string, facet: RegionFacet, territoryCode: string): void {
    const node = this.nodes.getById(nodeId)
    if (!node) throw new AuthorityError('NOT_FOUND', `对象不存在: ${nodeId}`)
    if (!(REGION_FACETS as readonly string[]).includes(facet)) {
      throw new AuthorityError('VALIDATION', `unsupported region facet: ${facet}`)
    }
    if (!(ISO_3166_ALPHA2_TERRITORY_CODES as readonly string[]).includes(territoryCode)) {
      throw new AuthorityError('VALIDATION', `unsupported territory code: ${territoryCode}`)
    }
    const fields = isRecord(node.fields) ? { ...node.fields } : {}
    const decoded = decodeRegionFacts(fields)
    const existing: Array<Record<string, unknown>> = decoded.facts.map((fact) => ({
      id: fact.id,
      facet: fact.facet,
      territory_code: fact.territoryCode,
      state: fact.state,
      verification_basis_type: fact.verificationBasisType,
      confirmed_at: fact.confirmedAt,
      evidence_refs: [...fact.evidenceRefs],
      ...(fact.subdivisionCode !== null ? { subdivision_code: fact.subdivisionCode } : {}),
      ...(fact.validFrom !== null ? { valid_from: fact.validFrom } : {}),
      ...(fact.validUntil !== null ? { valid_until: fact.validUntil } : {}),
      ...(fact.retiredAt !== null ? { retired_at: fact.retiredAt } : {}),
    }))
    const now = this.now()
    for (const item of existing) {
      if (item['facet'] === facet && item['state'] === 'confirmed') {
        item['state'] = 'retired'
        item['retired_at'] = now
      }
    }
    existing.push({
      id: `region:${facet}:${territoryCode}`,
      facet,
      territory_code: territoryCode,
      state: 'confirmed',
      verification_basis_type: 'user_confirmed',
      confirmed_at: now,
      evidence_refs: ['web:manual-region'],
    })
    fields['region_facts'] = { version: 1, items: existing }
    // 写后复验：decoder 不认可的结构一律不落盘（宁可漏报，不写不确定）。
    const probe = decodeRegionFacts(fields)
    if (
      !probe.facts.some(
        (fact) =>
          fact.facet === facet &&
          fact.territoryCode === territoryCode &&
          fact.state === 'confirmed',
      )
    ) {
      throw new AuthorityError('VALIDATION', `地区事实无效: ${facet}/${territoryCode}`)
    }
    this.nodes.update(nodeId, { fields })
  }

  /**
   * 身份类型重确认（spec identity-anchor-subtype-v1 §21，set_region_fact 同款纪律）：
   * 只重写分类，不触碰独立确认的 identifier（§14 原样保留）；写后 fail-closed 复验。
   */
  private setIdentitySubtype(nodeId: string, subtype: IdentityAnchorSubtype): void {
    const node = this.nodes.getById(nodeId)
    if (!node) throw new AuthorityError('NOT_FOUND', `对象不存在: ${nodeId}`)
    if (node.kind !== 'identity_anchor') {
      throw new AuthorityError('VALIDATION', '身份类型重确认只适用于身份锚点')
    }
    if (!(IDENTITY_ANCHOR_SUBTYPES as readonly string[]).includes(subtype)) {
      throw new AuthorityError('VALIDATION', `unsupported identity subtype: ${subtype}`)
    }
    const fields = isRecord(node.fields) ? { ...node.fields } : {}
    const current = decodeIdentityAnchorProfile(node.kind, fields)
    const profile: Record<string, unknown> = {
      version: 1,
      subtype,
      verification_basis_type: 'user_confirmed',
      confirmed_at: this.now(),
      evidence_refs: ['web:subtype-reconfirm'],
    }
    if (current.confirmed && current.profile.identifier !== null) {
      profile['identifier'] = {
        value: current.profile.identifier.value,
        verification_basis_type: current.profile.identifier.verificationBasisType,
        confirmed_at: current.profile.identifier.confirmedAt,
        evidence_refs: [...current.profile.identifier.evidenceRefs],
      }
    }
    fields['identity_anchor_profile'] = profile
    // 写后复验：decoder 不认可的结构一律不落盘（宁可漏报，不写不确定）。
    const probe = decodeIdentityAnchorProfile(node.kind, fields)
    if (!probe.confirmed || probe.profile.subtype !== subtype) {
      throw new AuthorityError('VALIDATION', `身份类型无效: ${subtype}`)
    }
    this.nodes.update(nodeId, { fields })
  }

  /**
   * 标识值补录（spec identity-anchor-subtype-v1 §22，add path）：
   * 只允许向「已确认 subtype 且尚无 identifier」的锚点补录一次；
   * 已确认的 identifier 不可就地修改（保守路径 = 退役重建）。写后 fail-closed 复验。
   */
  private setIdentityIdentifier(nodeId: string, value: string): void {
    const node = this.nodes.getById(nodeId)
    if (!node) throw new AuthorityError('NOT_FOUND', `对象不存在: ${nodeId}`)
    if (node.kind !== 'identity_anchor') {
      throw new AuthorityError('VALIDATION', '标识值补录只适用于身份锚点')
    }
    const trimmed = value.trim()
    if (trimmed === '') {
      throw new AuthorityError('VALIDATION', '标识值不能为空')
    }
    const fields = isRecord(node.fields) ? { ...node.fields } : {}
    const current = decodeIdentityAnchorProfile(node.kind, fields)
    if (!current.confirmed) {
      throw new AuthorityError('VALIDATION', '身份类型尚未确认，无法补录标识值')
    }
    if (current.profile.identifier !== null) {
      throw new AuthorityError(
        'VALIDATION',
        '已确认的标识值不可就地修改；如需更正，请退役此锚点并重建',
      )
    }
    if (current.profile.subtype !== 'phone_number' && current.profile.subtype !== 'email_address') {
      throw new AuthorityError('VALIDATION', 'other_identity 不携带标识值')
    }
    const profile: Record<string, unknown> = {
      version: 1,
      subtype: current.profile.subtype,
      verification_basis_type: current.profile.verificationBasisType,
      confirmed_at: current.profile.confirmedAt,
      evidence_refs: [...current.profile.evidenceRefs],
      identifier: {
        value: trimmed,
        verification_basis_type: 'user_confirmed',
        confirmed_at: this.now(),
        evidence_refs: ['web:identifier-add'],
      },
    }
    fields['identity_anchor_profile'] = profile
    // 写后复验：decoder 不认可的结构一律不落盘（宁可漏报，不写不确定）。
    const probe = decodeIdentityAnchorProfile(node.kind, fields)
    if (!probe.confirmed || probe.profile.identifier === null) {
      throw new AuthorityError('VALIDATION', '标识值无效')
    }
    this.nodes.update(nodeId, { fields })
  }

  /**
   * 记录一次维护动作完成：只写 `last_completed_at = now`。
   * 不推算下一次到期日（`next_due_at` 保持原样，没有记录就继续没有记录）。
   */
  private completeMaintenance(nodeId: string, scheduleId: string): void {
    const node = this.nodes.getById(nodeId)
    if (!node) throw new AuthorityError('NOT_FOUND', `对象不存在: ${nodeId}`)
    const fields = isRecord(node.fields) ? { ...node.fields } : {}
    const profile: Record<string, unknown> | null = isRecord(fields['maintenance_profile'])
      ? { ...fields['maintenance_profile'] }
      : null
    if (!profile) throw new AuthorityError('VALIDATION', '该对象还没有维护资料')
    const schedules: Array<Record<string, unknown>> = Array.isArray(profile['schedules'])
      ? profile['schedules'].filter((entry): entry is Record<string, unknown> => isRecord(entry))
      : []
    const index = schedules.findIndex((entry) => isRecord(entry) && entry['id'] === scheduleId)
    if (index < 0) throw new AuthorityError('NOT_FOUND', `维护节点不存在: ${scheduleId}`)
    const schedule = { ...(schedules[index] as Record<string, unknown>) }
    schedule['last_completed_at'] = this.now()
    schedules[index] = schedule
    profile['schedules'] = schedules
    fields['maintenance_profile'] = profile
    this.nodes.update(nodeId, { fields })
  }

  /** 展示偏好存在 vault 内的 meta 文档（随快照/备份持久化，不写 localStorage）。 */
  private presentation(): PresentationProfile {
    const raw = this.meta.get(PRESENTATION_PROFILE_KEY)
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw) as unknown
        if (isRecord(parsed) && typeof parsed['globePaused'] === 'boolean') {
          return {
            globePaused: parsed['globePaused'],
            updatedAt: typeof parsed['updatedAt'] === 'string' ? parsed['updatedAt'] : null,
          }
        }
      } catch {
        // 损坏的展示偏好按「未记录」处理，不猜测用户意图。
      }
    }
    return { globePaused: false, updatedAt: null }
  }

  private writePresentation(globePaused: boolean): PresentationProfile {
    const profile: PresentationProfile = { globePaused, updatedAt: this.now() }
    this.meta.set(PRESENTATION_PROFILE_KEY, JSON.stringify(profile))
    return profile
  }
  private async commit(): Promise<void> {
    await this.persistNow()
  }

  /**
   * 分析 / 重新分析：
   * - 从未分析过（snapshot=null 且 revision 未变）→ Core `analyzePlanImpact` + `claimUnassignedImpacts`
   * - 图已变化 → Core `rebasePlan`（真实 diff）
   * - 都无变化 → no-op（不伪造 diff）
   */
  private analyze(planId: string): { revisionChanged: boolean; diff: PlanRebaseDiff } {
    const plan = this.plans.getExisting(planId)
    const currentRevision = getGraphRevision(this.driver)
    if (isPlanStale(plan, currentRevision)) {
      const result = rebasePlan(this.driver, this.impactRepos(), planId)
      this.lastRebase.set(planId, {
        at: this.now(),
        fromRevision: plan.lastAnalyzedGraphRevision,
        toRevision: currentRevision,
        diff: result.diff,
      })
      return { revisionChanged: result.revisionChanged, diff: result.diff }
    }
    if (plan.impactSnapshot === null) {
      const snapshot = analyzePlanImpact(this.driver, this.impactRepos(), plan)
      const actions = claimUnassignedImpacts(plan.actions, snapshot, plan.scenario)
      this.plans.updateAnalysis(plan.id, snapshot, currentRevision, actions)
      const diff: PlanRebaseDiff = {
        addedImpacts: snapshot.targets.map((target) => ({
          nodeId: target.nodeId,
          capability: target.capability,
          status: target.status,
          reasonCode: target.reasonCode,
        })),
        removedImpacts: [],
        changedImpacts: [],
        addedActions: [],
        removedActions: [],
        changedActions: [],
      }
      this.lastRebase.set(planId, {
        at: this.now(),
        fromRevision: plan.lastAnalyzedGraphRevision,
        toRevision: currentRevision,
        diff,
      })
      return { revisionChanged: false, diff }
    }
    return {
      revisionChanged: false,
      diff: {
        addedImpacts: [],
        removedImpacts: [],
        changedImpacts: [],
        addedActions: [],
        removedActions: [],
        changedActions: [],
      },
    }
  }

  private impactRepos(): {
    deps: DependencyRepository
    groups: DependencyGroupRepository
    proposals: DependencyProposalRepository
    plans: ChangePlanRepository
  } {
    return { deps: this.deps, groups: this.groups, proposals: this.proposals, plans: this.plans }
  }

  /** stale 计划 fail closed：禁止完成/验证动作。 */
  private assertPlanActionsAllowed(planId: string): void {
    const plan = this.plans.getExisting(planId)
    if (isPlanStale(plan, getGraphRevision(this.driver))) {
      throw new AuthorityError(
        'CONFLICT',
        '基础设施已发生变化，必须先重新分析计划，才能继续记录或验证动作',
      )
    }
  }

  /**
   * Make-Before-Break gate（§49）：当存在针对该对象的未结变更计划时，
   * recovery/access/authentication/communication 旧路径的 retire 必须等新路径验证通过。
   */
  private assertMakeBeforeBreak(dependencyId: string): void {
    const edge = this.deps.getById(dependencyId)
    if (!edge || edge.state !== 'active') return
    if (!MBB_CAPABILITIES.includes(edge.capability)) return
    const related = this.plans
      .listAll()
      .filter(
        (plan) =>
          plan.workflowState !== 'completed' &&
          plan.workflowState !== 'cancelled' &&
          (plan.targetNodeId === edge.to || plan.targetNodeId === edge.from),
      )
    if (related.length === 0) return
    const actions = related.flatMap((plan) => plan.actions)
    const changeActions = actions.filter((action) => action.phase === 'change')
    const verifyActionIds = new Set(
      actions.filter((action) => action.phase === 'verify').map((action) => action.id),
    )
    // 「停用旧路径」类动作以「验证动作」为前置（BREAK 必须发生在 VERIFY 之后），
    // 它们不是“建立新路径”的动作，不能参与 make-before-break 的 make 判定。
    const newPathActions = changeActions.filter(
      (action) => !(action.prerequisiteActionIds ?? []).some((id) => verifyActionIds.has(id)),
    )
    const result = evaluateMakeBeforeBreak({
      newPathActions,
      verificationActions: actions.filter((action) => action.phase === 'verify'),
      retireActionId: dependencyId,
      retireAlreadyDone: false,
    })
    if (result.status === 'blocked') {
      throw new AuthorityError(
        'CONFLICT',
        `新路径尚未完成真实验证，旧路径仍受保护（${result.reason}）`,
      )
    }
  }

  // -------------------------------------------------------------------------
  // Import
  // -------------------------------------------------------------------------

  private adapterFor(adapterId: string): EvidenceSourceAdapter {
    if (adapterId === 'wechat_statement') return new WeChatStatementAdapter(this.driver)
    if (adapterId === 'generic_csv') return new GenericCsvAdapter()
    if (adapterId === 'ofx_qfx') return new OfxQfxAdapter()
    throw new AuthorityError('VALIDATION', `不支持的数据来源: ${adapterId}`)
  }

  private ensureSourceInstance(adapter: EvidenceSourceAdapter, accountNodeId?: string): string {
    const existing = this.sources
      .listByAdapter(adapter.id)
      .filter((source) => source.state === 'active')
    const found = existing[0]
    if (found) {
      // 账单归属账户是 Core 路由建议（merchant_agreement from accountNodeId）的前提。
      // 未绑定时显式绑定；已绑定到不同账户则视为另一个来源实例。
      if (accountNodeId !== undefined) {
        if (found.accountNodeId === undefined || found.accountNodeId === null) {
          return this.sources.bindAccountNode(found.id, accountNodeId).id
        }
        if (found.accountNodeId !== accountNodeId) {
          return this.sources.create({
            adapterId: adapter.id,
            adapterVersion: adapter.version,
            sourceKind: adapter.sourceKind,
            label: `${adapter.id} · ${accountNodeId.slice(0, 8)}`,
            accountNodeId,
          }).id
        }
      }
      return found.id
    }
    const created = this.sources.create({
      adapterId: adapter.id,
      adapterVersion: adapter.version,
      sourceKind: adapter.sourceKind,
      label: adapter.id,
      ...(accountNodeId === undefined ? {} : { accountNodeId }),
    })
    return created.id
  }

  private async importFile(command: Extract<WebCommand, { type: 'import_file' }>): Promise<{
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
  }> {
    const adapter = this.adapterFor(command.adapterId)
    const data = base64ToBytes(command.dataBase64)
    if (data.length > 32 * 1024 * 1024) {
      throw new AuthorityError('FILE_TOO_LARGE', '导入文件超过 32 MiB 上限')
    }
    const sourceInstanceId = this.ensureSourceInstance(adapter, command.accountNodeId)
    const coordinator = new ImportCoordinator(this.driver)
    const input =
      command.mapping === undefined
        ? { data, fileName: command.fileName }
        : { data, fileName: command.fileName, mapping: command.mapping }
    const begin = await coordinator.begin(sourceInstanceId, adapter, input)
    this.importPending = { coordinator, sessionId: begin.session.id, adapterId: adapter.id }
    this.lastImportSummary = {
      id: begin.session.id,
      adapterId: adapter.id,
      startedAt: begin.session.startedAt,
      completedAt: null,
      rawCount: begin.rawCount,
      newUniqueCount: 0,
      duplicateCount: 0,
      proposalCount: 0,
      errorCount: begin.errors.length,
    }
    const unresolved = begin.candidates.filter((candidate) => candidate.resolvedNodeId === null)
    return {
      sessionId: begin.session.id,
      rawCount: begin.rawCount,
      candidateCount: begin.candidates.length,
      unresolvedCount: unresolved.length,
      errorCount: begin.errors.length,
      merchants: begin.candidates.map((candidate) => ({
        merchantRaw: candidate.merchantRaw,
        resolvedNodeId: candidate.resolvedNodeId,
        observationCount: candidate.observationCount,
        resolution: candidate.resolution,
      })),
    }
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  query(query: WebQuery): unknown {
    switch (query.type) {
      case 'get_status':
        return {
          graphRevision: this.graphRevision(),
          schemaVersion: this.schemaVersion(),
          counts: exportGraph(this.driver).counts,
        }
      case 'get_now':
        return this.nowProjection()
      case 'get_infrastructure':
        return this.infrastructureProjection()
      case 'get_node_detail':
        return this.nodeDetail(query.id)
      case 'get_findings':
        return this.findings()
      case 'get_plans':
        return this.plansProjection()
      case 'get_plan_detail':
        return this.planDetail(query.id)
      case 'get_records':
        return this.records()
      case 'get_import_state':
        return this.importState()
      case 'search':
        return this.search(query.query)
      case 'get_diagnostics':
        return this.diagnostics()
      case 'get_presentation':
        return this.presentation()
      default: {
        const unknown = query as { type: string }
        throw new AuthorityError('VALIDATION', `unsupported query: ${unknown.type}`)
      }
    }
  }

  // -------------------------------------------------------------------------
  // Projections
  // -------------------------------------------------------------------------

  private allNodes(includeArchived = true): DepNode[] {
    return this.nodes.list(includeArchived ? {} : { archived: false })
  }

  private nodeName(id: string): string {
    const node = this.nodes.getById(id)
    return node ? node.name : id
  }

  private dependencyView(edge: Dependency): DependencyView {
    return {
      id: edge.id,
      from: edge.from,
      fromName: this.nodeName(edge.from),
      relation: edge.relation,
      to: edge.to,
      toName: this.nodeName(edge.to),
      capability: edge.capability,
      criticality: edge.criticality,
      groupId: edge.groupId,
      state: edge.state,
      origin: edge.origin,
      confirmedAt: edge.confirmedAt,
      lastVerifiedAt: edge.lastVerifiedAt,
      retiredAt: edge.retiredAt,
      verificationBasisType: edge.verificationBasis?.type ?? null,
    }
  }

  private nodeSummary(node: DepNode): NodeSummary {
    const edges = this.deps
      .listAll()
      .filter((edge) => edge.state === 'active' && (edge.from === node.id || edge.to === node.id))
    return {
      id: node.id,
      kind: node.kind,
      name: node.name,
      templateId: node.templateId,
      issuer: node.issuer,
      last4: node.last4,
      archived: node.archived,
      dependencyCount: edges.length,
      unknownCriticalityCount: edges.filter((edge) => edge.criticality === 'unknown').length,
      identitySubtype: this.identitySubtypeOf(node),
      regionTerritory: this.regionTerritoryOf(node),
    }
  }

  /** 受治理 subtype：只认 identity_anchor_profile，裸 fields.subtype 不作数。 */
  private identitySubtypeOf(node: DepNode): string | null {
    const decoded = decodeIdentityAnchorProfile(node.kind, node.fields)
    return decoded.confirmed ? decoded.profile.subtype : null
  }

  private identityProfileOf(node: DepNode): IdentityAnchorProfile | null {
    const decoded = decodeIdentityAnchorProfile(node.kind, node.fields)
    return decoded.confirmed ? decoded.profile : null
  }

  /**
   * §23 重复候选（review, not merge）：同 subtype + 同比较键的其他活跃锚点。
   * 只读投影 —— 不合并、不改写原始值、不 bump graphRevision。
   */
  private identityDuplicatesOf(node: DepNode): Array<{ id: string; name: string }> {
    if (node.kind !== 'identity_anchor' || node.archived) return []
    return findIdentityDuplicates(node, this.nodes.list({ kind: 'identity_anchor' }))
  }

  /** 当前地区事实（confirmed + 有效期内）。未记录/冲突返回 null，绝不猜测。 */
  private currentRegionFactsOf(node: DepNode): RegionFact[] {
    const decoded = decodeRegionFacts(node.fields)
    return currentRegionFacts(decoded.facts, this.now())
  }

  private regionTerritoryOf(node: DepNode): string | null {
    const lens = regionLens(this.currentRegionFactsOf(node))
    return lens.status === 'selected' ? lens.territoryCode : null
  }

  private groupView(group: DependencyGroup): GroupView {
    const edges = group.memberEdgeIds
      .map((id) => this.deps.getById(id))
      .filter((edge): edge is Dependency => edge !== null)
      .map((edge) => this.dependencyView(edge))
    return { ...group, memberEdges: edges }
  }

  private findings(): FindingsProjection {
    const nowIso = this.now()
    const activeDeps = this.deps.listActive()
    // §4.1.1 governed kernel（PR #94 冻结）：路径多重性由 Canonical 内核统一计算 ——
    // retired 非路径 / 组不豁免 / capability 独立计数，web 不再手写第二份实现。
    // 本调用方的 lens（产品范围）：只对 required 路径浮现 SOF（§4.6 管关键性认知，
    // INV12：unknown 只 needs_review）；内核本身不按 criticality 过滤。
    const singleSourceKeys = computeSingleSourceKeys(this.deps.listAll()).filter((key) => {
      const edge = this.deps.getById(key.sourceEdgeId)
      return edge !== null && edge.criticality === 'required'
    })
    const activePlans = this.plans
      .listAll()
      .filter((plan) => plan.workflowState !== 'completed' && plan.workflowState !== 'cancelled')
    const planTargets = new Set(activePlans.map((plan) => plan.targetNodeId ?? ''))

    const unknownCriticalPaths = activeDeps
      .filter((edge) => edge.criticality === 'unknown' && planTargets.has(edge.to))
      .map((edge) => ({
        what: `「${this.nodeName(edge.to)}」的 ${edge.capability} 路径关键性尚未确认`,
        evidenceRefs: [edge.id],
        capability: edge.capability,
      }))

    const staleThreshold = Date.parse(nowIso) - STALE_DEPENDENCY_DAYS * 86_400_000
    const staleRecoveryItems = activeDeps
      .filter(
        (edge) =>
          (edge.capability === 'recovery' || edge.capability === 'authentication') &&
          Date.parse(edge.lastVerifiedAt) < staleThreshold,
      )
      .map((edge) => ({
        what: `「${this.nodeName(edge.to)}」的 ${edge.capability} 关系超过 ${STALE_DEPENDENCY_DAYS} 天未重新确认`,
        evidenceRefs: [edge.id],
        capability: edge.capability,
      }))

    const pendingVerifications: Array<{
      what: string
      evidenceRefs: string[]
      capability: Capability
    }> = []
    for (const plan of activePlans) {
      for (const action of plan.actions) {
        if (!action.done) continue
        const status = action.verification?.status
        if (status !== 'pending' && status !== 'evidence_suggested') continue
        pendingVerifications.push({
          what: `「${plan.title}」中的动作「${action.title}」仍未验证`,
          evidenceRefs: [plan.id, action.id],
          capability: 'payment',
        })
      }
    }

    const recoveryDeps = activeDeps.filter((edge) => edge.capability === 'recovery')
    const pendingProposals = this.proposals
      .listByDecision('pending')
      .filter((proposal) => proposal.capability === 'recovery')
    const cycles = detectRecoveryCycles({
      capability: 'recovery',
      dependencies: recoveryDeps,
      hintedEdges: pendingProposals.map((proposal) => ({ from: proposal.from, to: proposal.to })),
    })
    const recoveryCycles =
      cycles.status === 'confirmed_cycle'
        ? cycles.confirmedCycles.map((cycle) => ({
            what: `恢复关系形成环：${cycle.map((id) => this.nodeName(id)).join(' → ')}`,
            evidenceRefs: [...cycle],
            capability: 'recovery' as Capability,
          }))
        : []
    const unconfirmedFallbacks = cycles.potentialCycles.map((cycle) => ({
      what: `可能存在恢复环（尚未确认）：${cycle.map((id) => this.nodeName(id)).join(' → ')}`,
      evidenceRefs: [...cycle],
      capability: 'recovery' as Capability,
    }))

    const raw = generateInfrastructureFindings({
      now: nowIso,
      criticalPaths: singleSourceKeys.map((key) => ({
        nodeId: key.nodeId,
        capability: key.capability,
      })),
      singleSourceKeys,
      sharedFailureDomains: [],
      recoveryCycles,
      unconfirmedFallbacks,
      staleRecoveryItems,
      unknownCriticalPaths,
      pendingVerifications,
    })

    const views: FindingView[] = raw.map((finding) => ({
      ...finding,
      relatedNodeIds: this.relatedNodesForFinding(finding.evidenceRefs),
    }))
    const counts: Record<string, number> = {}
    for (const finding of views) counts[finding.type] = (counts[finding.type] ?? 0) + 1
    return { findings: views, counts }
  }

  private relatedNodesForFinding(evidenceRefs: string[]): string[] {
    const ids = new Set<string>()
    for (const ref of evidenceRefs) {
      const edge = this.deps.getById(ref)
      if (edge) {
        ids.add(edge.from)
        ids.add(edge.to)
        continue
      }
      const node = this.nodes.getById(ref)
      if (node) ids.add(node.id)
    }
    return [...ids].sort()
  }

  private planSummary(plan: ChangePlan): PlanSummary {
    const currentRevision = this.graphRevision()
    const doneCount = plan.actions.filter((action) => action.done).length
    const verifiedCount = plan.actions.filter(
      (action) => action.verification?.status === 'verified',
    ).length
    const pendingVerificationCount = plan.actions.filter(
      (action) =>
        action.done &&
        (action.verification?.status === 'pending' ||
          action.verification?.status === 'evidence_suggested'),
    ).length
    return {
      id: plan.id,
      title: plan.title,
      scenario: plan.scenario,
      templateId: plan.templateId,
      workflowState: plan.workflowState,
      effectiveStatus: effectiveStatus(plan, currentRevision),
      readiness: this.changePlans.getReadiness(plan.id),
      targetNodeId: plan.targetNodeId,
      targetName: plan.targetNodeId ? this.nodeName(plan.targetNodeId) : null,
      lastAnalyzedGraphRevision: plan.lastAnalyzedGraphRevision,
      currentGraphRevision: currentRevision,
      stale: isPlanStale(plan, currentRevision),
      actionCount: plan.actions.length,
      doneCount,
      verifiedCount,
      pendingVerificationCount,
      effectiveDate: plan.effectiveDate,
      updatedAt: plan.updatedAt,
    }
  }

  private actionViews(plan: ChangePlan): ActionView[] {
    const dag = validateActionDag({ actions: plan.actions })
    const order = new Map<string, number>()
    dag.topologicalOrder.forEach((id, index) => order.set(id, index + 1))
    return plan.actions.map((action) => {
      const blockedByPrerequisites = (action.prerequisiteActionIds ?? []).filter((id) => {
        const prerequisite = plan.actions.find((candidate) => candidate.id === id)
        return !prerequisite || !prerequisite.done
      })
      return { action, blockedByPrerequisites, order: order.get(action.id) ?? 0 }
    })
  }

  private nowProjection(): NowProjection {
    const nodes = this.allNodes(false)
    const summaries = nodes.map((node) => this.nodeSummary(node))
    const activeDeps = this.deps.listActive()
    const plans = this.plans.listAll().map((plan) => this.planSummary(plan))
    const openPlans = plans.filter(
      (plan) => plan.workflowState !== 'completed' && plan.workflowState !== 'cancelled',
    )
    const findings = this.findings().findings
    const pendingVerification = this.plans
      .listAll()
      .filter((plan) => plan.workflowState !== 'completed' && plan.workflowState !== 'cancelled')
      .flatMap((plan) =>
        plan.actions
          .filter(
            (action) =>
              action.done &&
              (action.verification?.status === 'pending' ||
                action.verification?.status === 'evidence_suggested'),
          )
          .map((action) => ({
            planId: plan.id,
            planTitle: plan.title,
            actionId: action.id,
            actionTitle: action.title,
            doneAt: action.doneAt,
          })),
      )

    const byKind = NODE_KIND_LABELS.map((entry) => ({
      kind: entry.kind,
      count: summaries.filter((summary) => summary.kind === entry.kind).length,
    })).filter((entry) => entry.count > 0)

    // 跨地区连线：只来自已确认依赖，且两端都必须有已确认地区事实（没有地区的一端不参与）。
    const territoryOf = new Map<string, string | null>()
    for (const node of nodes) territoryOf.set(node.id, this.regionTerritoryOf(node))
    const linkMap = new Map<
      string,
      { from: string; to: string; count: number; kinds: Set<string> }
    >()
    for (const edge of activeDeps) {
      const fromTerritory = territoryOf.get(edge.from) ?? null
      const toTerritory = territoryOf.get(edge.to) ?? null
      if (fromTerritory === null || toTerritory === null || fromTerritory === toTerritory) continue
      const [from, to] =
        fromTerritory < toTerritory ? [fromTerritory, toTerritory] : [toTerritory, fromTerritory]
      const key = `${from}|${to}`
      const entry = linkMap.get(key) ?? { from, to, count: 0, kinds: new Set<string>() }
      entry.count += 1
      entry.kinds.add(edge.relation)
      linkMap.set(key, entry)
    }
    const regionLinks: NowProjection['regionLinks'] = [...linkMap.values()]
      .map((entry) => ({
        from: entry.from,
        to: entry.to,
        count: entry.count,
        relationKinds: [...entry.kinds].sort(),
      }))
      .sort((a, b) => b.count - a.count || `${a.from}|${a.to}`.localeCompare(`${b.from}|${b.to}`))

    const nextSteps: NowProjection['nextSteps'] = []
    const stalePlan = openPlans.find((plan) => plan.stale)
    if (stalePlan) {
      nextSteps.push({
        id: `reanalyze-${stalePlan.id}`,
        label: `重新分析「${stalePlan.title}」`,
        detail: '基础设施已发生变化，旧影响快照不能继续作为当前依据。',
        route: `/change/${stalePlan.id}`,
      })
    }
    const pending = pendingVerification[0]
    if (pending) {
      nextSteps.push({
        id: `verify-${pending.actionId}`,
        label: `验证「${pending.actionTitle}」`,
        detail: '动作已记录完成，但尚未通过独立验证（done ≠ verified）。',
        route: `/change/${pending.planId}`,
      })
    }
    const attention = findings[0]
    if (attention && nextSteps.length < 3) {
      nextSteps.push({
        id: `finding-${attention.id}`,
        label: attention.recommendedNextAction,
        detail: attention.what,
        route: '/findings',
      })
    }
    if (nextSteps.length === 0 && nodes.length === 0) {
      nextSteps.push({
        id: 'first-node',
        label: '添加第一个基础设施对象',
        detail: '从手机号、邮箱、银行卡或账户开始。',
        route: '/infrastructure',
      })
    }

    return {
      counts: {
        nodes: nodes.length,
        dependencies: activeDeps.length,
        archivedNodes: this.allNodes(true).filter((node) => node.archived).length,
        unknownCriticality: activeDeps.filter((edge) => edge.criticality === 'unknown').length,
        unknownBoundaries: new Set(
          activeDeps.filter((edge) => edge.criticality === 'unknown').map((edge) => edge.to),
        ).size,
        pendingVerifications: pendingVerification.length,
        stalePlans: openPlans.filter((plan) => plan.stale).length,
        activePlans: openPlans.length,
      },
      byKind,
      regionLens: this.regionLensView(nodes),
      regionLinks,
      keyInfrastructure: [...summaries]
        .sort((a, b) => b.dependencyCount - a.dependencyCount || (a.name < b.name ? -1 : 1))
        .slice(0, 6),
      changes: openPlans,
      attention: findings.slice(0, 4),
      pendingVerification,
      nextSteps: nextSteps.slice(0, 3),
    }
  }

  /** 基础设施投影：对象清单 + 地区聚合 + 「我」页的入口资料（只统计已确认对象）。 */
  private infrastructureProjection(): InfrastructureProjection {
    const nodes = this.allNodes(true)
    const active = nodes.filter((node) => !node.archived)
    const lens = this.regionLensView(nodes)
    let nodesWithFacts = 0
    let nodesWithSchedules = 0
    let factCount = 0
    for (const node of active) {
      const decoded = decodeMaintenanceProfile(node.fields)
      if (decoded.facts.length > 0) {
        nodesWithFacts += 1
        factCount += decoded.facts.length
      }
      if (decoded.schedules.length > 0) nodesWithSchedules += 1
    }
    return {
      counts: NODE_KIND_LABELS.map((entry) => ({
        kind: entry.kind,
        count: active.filter((node) => node.kind === entry.kind).length,
      })),
      archivedCount: nodes.filter((node) => node.archived).length,
      nodes: nodes.map((node) => this.nodeSummary(node)),
      templates: NODE_KIND_LABELS,
      identityEditor: { subtypes: [...IDENTITY_ANCHOR_SUBTYPES] },
      regionLens: lens,
      materials: {
        identityAnchors: active
          .filter((node) => node.kind === 'identity_anchor')
          .map((node) => ({
            id: node.id,
            name: node.name,
            subtype: this.identitySubtypeOf(node),
          })),
        regionFacet: lens.facet,
        regionCount: lens.regions.length,
        unassignedCount: lens.unassignedCount,
        maintenance: {
          nodesWithFacts,
          nodesWithSchedules,
          factCount,
        },
      },
    }
  }
  /**
   * Region Lens 聚合：只统计已确认且当前有效的 RegionFact。
   *
   * 规则（spec/proposals/region-facts-v1.md §9–§10）：
   * - 未记录地区的对象进入 unassignedCount（未记录 ≠ 现实中不存在）。
   * - 同优先级地区冲突：该对象不进入任何地区计数，并标记 needs_review。
   * - 聚合本身不改写任何事实，也不产生 ChangePlan / Dependency。
   */
  private regionLensView(nodes: DepNode[]): RegionLensView {
    const byTerritory = new Map<string, DepNode[]>()
    const conflicts = new Set<string>()
    let unassignedCount = 0
    let facet: RegionFacet | null = null

    for (const node of nodes) {
      if (node.archived) continue
      const facts = this.currentRegionFactsOf(node)
      if (facts.length === 0) {
        unassignedCount += 1
        continue
      }
      const lens = regionLens(facts)
      if (lens.status === 'selected') {
        facet ??= lens.facet
        const bucket = byTerritory.get(lens.territoryCode) ?? []
        bucket.push(node)
        byTerritory.set(lens.territoryCode, bucket)
        continue
      }
      if (lens.status === 'needs_review') {
        facet ??= lens.facet
        for (const code of regionLensConflictTerritories(facts)) conflicts.add(code)
      }
    }

    const attentionIds = new Set(this.attentionNodeIds())
    const regions: RegionAggregate[] = [...byTerritory.entries()]
      .map(([territoryCode, bucket]) => ({
        territoryCode,
        label: regionLabel(territoryCode),
        objectCount: bucket.length,
        // 抽屉/筛选消费的同一 bucket；排序只影响展示顺序，不改变成员。
        objects: bucket
          .map((node) => this.nodeSummary(node))
          .sort(
            (a, b) =>
              NODE_KIND_LABELS.findIndex((entry) => entry.kind === a.kind) -
                NODE_KIND_LABELS.findIndex((entry) => entry.kind === b.kind) ||
              a.name.localeCompare(b.name),
          ),
        byKind: NODE_KIND_LABELS.map((entry) => ({
          kind: entry.kind,
          count: bucket.filter((node) => node.kind === entry.kind).length,
        })).filter((entry) => entry.count > 0),
        attentionCount: bucket.filter((node) => attentionIds.has(node.id)).length,
        needsReviewCount: 0,
      }))
      .sort(
        (a, b) => b.objectCount - a.objectCount || a.territoryCode.localeCompare(b.territoryCode),
      )

    return {
      status: regions.length === 0 ? 'unknown' : conflicts.size > 0 ? 'needs_review' : 'selected',
      facet,
      regions,
      unassignedCount,
      conflictTerritories: [...conflicts].sort(),
    }
  }

  /** 需要关注的对象集合（来自 Core findings，不由 UI 计算）。 */
  private attentionNodeIds(): string[] {
    return this.findings().findings.flatMap((finding) => finding.relatedNodeIds)
  }

  private changeTemplatesFor(
    node: DepNode,
  ): Array<{ id: string; title: string; requiredInputs: string[] }> {
    return listActiveTemplates()
      .filter((template) => {
        if (template.id === 'replace_phone_number') {
          // 场景资格来自受治理确认：必须是 identity_anchor 且已确认 subtype=phone_number。
          // 裸 fields.subtype 永远不是 authority（identity-anchor-subtype-v1）。
          return this.identitySubtypeOf(node) === 'phone_number'
        }
        return node.kind === 'payment_instrument'
      })
      .map((template) => ({
        id: template.id,
        title: template.title,
        requiredInputs: template.requiredInputs.map((input) => input.key),
      }))
  }

  private nodeDetail(id: string): NodeDetailProjection {
    const node = this.nodes.getById(id)
    if (!node) throw new AuthorityError('NOT_FOUND', `对象不存在: ${id}`)
    const allDeps = this.deps.listAll()
    const outgoing = allDeps
      .filter((edge) => edge.from === id)
      .map((edge) => this.dependencyView(edge))
    const incoming = allDeps
      .filter((edge) => edge.to === id)
      .map((edge) => this.dependencyView(edge))
    const groups = this.groups
      .listAllActive()
      .filter((group) => group.targetNodeId === id)
      .map((group) => this.groupView(group))
    const findings = this.findings().findings.filter((finding) =>
      finding.relatedNodeIds.includes(id),
    )
    const plans = this.plans
      .listAll()
      .filter((plan) => plan.targetNodeId === id)
      .map((plan) => this.planSummary(plan))
    const relatedRecords = this.records().records.filter(
      (record) =>
        record.sourceId === id ||
        (record.planId !== null && plans.some((p) => p.id === record.planId)),
    )
    const templates = this.changeTemplatesFor(node)
    const boundary =
      templates.length === 0
        ? node.kind === 'identity_anchor'
          ? '邮箱/其他身份锚点变更尚未开放正式可执行模板；恢复与认证影响不会由界面自行猜测。'
          : (CHANGE_BOUNDARY_BY_KIND[node.kind] ?? '此对象暂不能直接创建变更计划。')
        : null
    return {
      node,
      outgoing,
      incoming,
      groups,
      findings,
      plans,
      records: relatedRecords.slice(0, 20),
      changeTemplates: templates,
      changeBoundary: boundary,
      identityProfile: this.identityProfileOf(node),
      identityDuplicates: this.identityDuplicatesOf(node),
      regionFacts: this.currentRegionFactsOf(node),
      maintenance: decodeMaintenanceProfile(node.fields),
      maintenanceOccurrences: this.maintenanceOccurrencesOf(node),
      maintenanceEditor: {
        factKinds: [...MAINTENANCE_FACT_KINDS],
        valueTypes: [...MAINTENANCE_VALUE_TYPES],
      },
      regionEditor: {
        facets: [...REGION_FACETS],
        territories: [...ISO_3166_ALPHA2_TERRITORY_CODES],
      },
      identityEditor: { subtypes: [...IDENTITY_ANCHOR_SUBTYPES] },
      groupProposals: this.displayableGroupProposals().filter(
        (proposal) => proposal.targetNodeId === id,
      ),
    }
  }

  private plansProjection(): PlansProjection {
    const templates = listActiveTemplates().map((template) => ({
      id: template.id,
      title: template.title,
      description: template.description,
      requiredInputs: template.requiredInputs.map((input) => ({
        key: input.key,
        description: input.description,
      })),
      supportedCapabilities: [...template.supportedCapabilities],
    }))
    return {
      plans: this.plans.listAll().map((plan) => this.planSummary(plan)),
      templates,
      graphRevision: this.graphRevision(),
    }
  }

  private planDetail(id: string): PlanDetailView {
    const plan = this.plans.getExisting(id)
    const current = plan.targetNodeId
      ? analyzePlanImpact(this.driver, this.impactRepos(), plan)
      : null
    const dag = validateActionDag({ actions: plan.actions })
    const readinessInput = this.changePlans.assembleReadinessInput(plan)
    return {
      plan,
      summary: this.planSummary(plan),
      actions: this.actionViews(plan),
      current,
      projection: plan.impactSnapshot,
      lastRebase: this.lastRebase.get(id) ?? null,
      dagViolations: dag.ok ? [] : [dag.violation],
      readiness: computePlanReadiness(readinessInput),
    }
  }

  private records(): RecordsProjection {
    const records: RecordView[] = []
    for (const plan of this.plans.listAll()) {
      records.push({
        id: `plan-${plan.id}`,
        kind: 'change_plan',
        title: plan.title,
        subtitle: `变更计划（${plan.scenario}）已记录`,
        occurredAt: null,
        recordedAt: plan.createdAt,
        verifiedAt: null,
        status: plan.workflowState,
        sourceType: 'change_plan',
        sourceId: plan.id,
        planId: plan.id,
        actionId: null,
        nodeId: plan.targetNodeId,
        nodeName: plan.targetNodeId ? this.nodeName(plan.targetNodeId) : null,
        evidenceRefs: [],
      })
      for (const action of plan.actions) {
        if (action.done) {
          records.push({
            id: `done-${plan.id}-${action.id}`,
            kind: 'action_completion',
            title: action.title,
            subtitle: `「${plan.title}」中的动作已记录完成（未验证不等于已验证）`,
            occurredAt: null,
            recordedAt: action.doneAt,
            verifiedAt: action.verification?.verifiedAt ?? null,
            status: 'done',
            sourceType: 'change_plan',
            sourceId: plan.id,
            planId: plan.id,
            actionId: action.id,
            nodeId: plan.targetNodeId,
            nodeName: plan.targetNodeId ? this.nodeName(plan.targetNodeId) : null,
            evidenceRefs: action.verification?.evidenceRefs ?? [],
          })
        }
        if (action.verification?.status === 'verified') {
          records.push({
            id: `verified-${plan.id}-${action.id}`,
            kind: 'action_verification',
            title: action.title,
            subtitle: `独立验证通过（方法：${action.verification.method}）`,
            occurredAt: null,
            recordedAt: action.doneAt,
            verifiedAt: action.verification.verifiedAt,
            status: 'verified',
            sourceType: 'change_plan',
            sourceId: plan.id,
            planId: plan.id,
            actionId: action.id,
            nodeId: plan.targetNodeId,
            nodeName: plan.targetNodeId ? this.nodeName(plan.targetNodeId) : null,
            evidenceRefs: action.verification.evidenceRefs,
          })
        }
      }
    }

    for (const drift of this.drifts.listAll()) {
      records.push({
        id: `drift-${drift.id}`,
        kind: 'reality_drift',
        title: `可能发生了变化：${this.nodeName(drift.targetNodeId)}`,
        subtitle: '证据显示可能出现新路径，Reality 尚未改变',
        occurredAt: null,
        recordedAt: drift.updatedAt,
        verifiedAt: null,
        status: drift.status,
        sourceType: 'reality_drift',
        sourceId: drift.id,
        planId: null,
        actionId: null,
        nodeId: drift.targetNodeId,
        nodeName: this.nodeName(drift.targetNodeId),
        evidenceRefs: drift.evidenceRefs ?? [],
      })
    }

    for (const item of buildTimeline(this.driver, this.now())) {
      if (item.sourceType === 'change_plan' || item.sourceType === 'action_verification') continue
      records.push({
        id: `timeline-${item.id}`,
        kind: item.sourceType === 'node_expiry' ? 'node_expiry' : 'source_freshness',
        title: item.title,
        subtitle: item.subtitle,
        occurredAt: item.scheduledAt,
        recordedAt: null,
        verifiedAt: null,
        status: item.status,
        sourceType: item.sourceType,
        sourceId: item.sourceId,
        planId: null,
        actionId: null,
        nodeId: item.sourceType === 'node_expiry' ? (item.actionTarget ?? item.sourceId) : null,
        nodeName:
          item.sourceType === 'node_expiry'
            ? this.nodeName(item.actionTarget ?? item.sourceId)
            : null,
        evidenceRefs: [],
      })
    }

    records.sort((a, b) => {
      const aTime = a.verifiedAt ?? a.recordedAt ?? a.occurredAt ?? ''
      const bTime = b.verifiedAt ?? b.recordedAt ?? b.occurredAt ?? ''
      return aTime < bTime ? 1 : aTime > bTime ? -1 : 0
    })
    return { records }
  }

  /** 组合提案视图：worker 侧解析成员 logical key → 名称与活跃态（UI 不解析 key 格式）。 */
  private groupProposalViews(): GroupProposalView[] {
    return this.groupProposals.listAll().map((proposal) => {
      const members = proposal.memberDependencyKeys.flatMap((key) => {
        const parts = key.split('|')
        if (parts.length !== 4) return []
        const [from, relation, to, capability] = parts
        if (!from || !relation || !to || !capability) return []
        const edge = this.deps.findByLogicalKey(from, relation, to, capability)
        return [
          {
            key,
            fromName: this.nodes.getById(from)?.name ?? null,
            relation: relation as GroupProposalView['members'][number]['relation'],
            capability: capability as GroupProposalView['members'][number]['capability'],
            active: edge?.state === 'active',
          },
        ]
      })
      return {
        ...proposal,
        targetName: this.nodes.getById(proposal.targetNodeId)?.name ?? null,
        members,
      }
    })
  }

  /**
   * 可呈现的组合提案（Proposal ≠ Reality，只提议不确认）：
   * pending 且仍有 ≥2 条活跃成员边，且目标未被活跃组覆盖 —— 其余情形对用户不可行动，
   * 继续展示只会误导（成员已退役的提案由下次 detect 依 §11 生命周期处理）。
   */
  private displayableGroupProposals(): GroupProposalView[] {
    const activeGroups = this.groups.listAllActive()
    return this.groupProposalViews().filter((proposal) => {
      if (proposal.decision !== 'pending') return false
      if (proposal.members.filter((member) => member.active).length < 2) return false
      return !activeGroups.some(
        (group) =>
          group.targetNodeId === proposal.targetNodeId && group.capability === proposal.capability,
      )
    })
  }

  private importState(): ImportStateProjection {
    const sources = this.sources.listAll()
    const candidates = this.candidates.listAll()
    const proposals = this.proposals.listAll().map((proposal) => ({
      ...proposal,
      fromName: this.nodeName(proposal.from),
      toName: this.nodeName(proposal.to),
    }))
    const groupProposals = this.displayableGroupProposals()
    const drifts = this.drifts.listAll().map((drift) => ({
      ...drift,
      targetName: this.nodeName(drift.targetNodeId),
      fromName: drift.candidateFrom === null ? '（未知来源）' : this.nodeName(drift.candidateFrom),
    }))
    const last = this.lastImportSummary
    return {
      sources,
      candidates,
      proposals,
      groupProposals,
      drifts,
      adapters: [
        { id: 'wechat_statement', label: '微信账单（CSV）', requiresMapping: false },
        { id: 'generic_csv', label: '通用 CSV（需显式字段映射）', requiresMapping: true },
        { id: 'ofx_qfx', label: 'OFX / QFX', requiresMapping: false },
      ],
      lastSession: last
        ? {
            id: last.id,
            adapterId: last.adapterId,
            startedAt: last.startedAt,
            completedAt: last.completedAt,
            rawCount: last.rawCount,
            newUniqueCount: last.newUniqueCount,
            duplicateCount: last.duplicateCount,
            proposalCount: last.proposalCount,
            errorCount: last.errorCount,
          }
        : null,
    }
  }

  private search(query: string): SearchProjection {
    const normalized = query.trim().toLowerCase()
    if (normalized === '') return { query, results: [] }
    const results: SearchProjection['results'] = []
    for (const node of this.allNodes(true)) {
      const haystack = `${node.name} ${node.issuer ?? ''} ${node.last4 ?? ''}`.toLowerCase()
      if (!haystack.includes(normalized)) continue
      results.push({
        type: 'node',
        id: node.id,
        title: node.name,
        detail: `对象 · ${NODE_KIND_LABELS.find((entry) => entry.kind === node.kind)?.label ?? node.kind}`,
        route: `/infrastructure/${node.id}`,
        source: 'confirmed_reality',
        confirmation: 'confirmed',
      })
    }
    for (const plan of this.plans.listAll()) {
      if (!plan.title.toLowerCase().includes(normalized)) continue
      results.push({
        type: 'plan',
        id: plan.id,
        title: plan.title,
        detail: `变更 · ${plan.workflowState}`,
        route: `/change/${plan.id}`,
        source: 'change_plan',
        confirmation: 'projection',
      })
    }
    for (const finding of this.findings().findings) {
      if (!finding.what.toLowerCase().includes(normalized)) continue
      results.push({
        type: 'finding',
        id: finding.id,
        title: finding.what,
        detail: `发现 · ${finding.type}`,
        route: '/findings',
        source: 'derived_finding',
        confirmation: 'derived',
      })
    }
    for (const record of this.records().records) {
      if (!record.title.toLowerCase().includes(normalized)) continue
      results.push({
        type: 'record',
        id: record.id,
        title: record.title,
        detail: `记录 · ${record.status}`,
        route: '/records',
        source: 'evidence_record',
        confirmation: 'evidence',
      })
    }
    for (const source of this.sources.listAll()) {
      if (!source.label.toLowerCase().includes(normalized)) continue
      results.push({
        type: 'source',
        id: source.id,
        title: source.label,
        detail: `来源 · ${source.adapterId}`,
        route: '/import',
        source: 'import_source',
        confirmation: 'evidence',
      })
    }
    return { query, results: results.slice(0, 40) }
  }

  private diagnostics(): DiagnosticsProjection {
    const orphans = checkGraphIntegrity(this.driver)
    const counts: Record<string, number> = {}
    for (const [key, value] of Object.entries(orphans)) {
      counts[key] = typeof value === 'number' ? value : Array.isArray(value) ? value.length : 0
    }
    return {
      graphRevision: this.graphRevision(),
      schemaVersion: this.schemaVersion(),
      counts: exportGraph(this.driver).counts,
      integrityOrphans: counts,
      templates: listActiveTemplates().map((template) => template.id),
      lastSavedAt: null,
      storage: { persisted: false, persistRequested: false, usageBytes: null, quotaBytes: null },
    }
  }
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
