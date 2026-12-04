/**
 * Canonical profile decoders（spec v4 语义的 TypeScript 侧实现）。
 *
 * 这些结构在 spec/domain/domain.json 中已经冻结，Android / iOS / Harmony 均有实现，
 * 而 LEGACY TypeScript core 一直没有 decoder。Web 的产品判断必须走这里，
 * 不允许 UI 直接读 fields_json 里的裸键（例如 fields.subtype）来猜身份类型。
 *
 * 设计约束：
 * - 纯函数、确定性、无 IO、无平台 API。
 * - fail closed：非法 item 被丢弃，且不影响其它合法 item（spec: drop_invalid_item_fail_closed）。
 * - bare `fields.subtype` 永远不是确认权威（identity-anchor-subtype-v1 legacyBareSubtypePolicy）。
 * - 枚举字面量必须与 spec 一致；tests/domain/canonical-profiles.test.ts 读取 domain.json 做漂移门禁。
 */
import { isTerritoryCode, type TerritoryCode } from './canonical-territories.ts'

// ---------------------------------------------------------------------------
// 治理枚举（spec/domain/domain.json → enums）
// ---------------------------------------------------------------------------

export const IDENTITY_ANCHOR_SUBTYPES = ['phone_number', 'email_address', 'other_identity'] as const
export type IdentityAnchorSubtype = (typeof IDENTITY_ANCHOR_SUBTYPES)[number]

export const VERIFICATION_BASIS_TYPES = ['user_confirmed', 'authoritative_source'] as const
export type VerificationBasisType = (typeof VERIFICATION_BASIS_TYPES)[number]

export const REGION_FACETS = [
  'issuance_jurisdiction',
  'numbering_territory',
  'provider_jurisdiction',
  'service_market',
  'physical_location',
  'user_confirmed_context',
] as const
export type RegionFacet = (typeof REGION_FACETS)[number]

export const REGION_FACT_STATES = ['confirmed', 'retired'] as const
export type RegionFactState = (typeof REGION_FACT_STATES)[number]

export const MAINTENANCE_FACT_KINDS = [
  'card_annual_fee_amount',
  'card_annual_fee_currency',
  'card_billing_day',
  'card_payment_due_day',
  'card_autopay_mode',
  'number_billing_mode',
  'number_plan_cost',
  'number_plan_currency',
  'number_renewal_method',
] as const
export type MaintenanceFactKind = (typeof MAINTENANCE_FACT_KINDS)[number]

export const MAINTENANCE_SCHEDULE_KINDS = [
  'card_annual_fee_checkpoint',
  'card_billing_checkpoint',
  'card_payment_due_checkpoint',
  'number_keep_alive',
  'number_plan_renewal',
  'fact_freshness_review',
  'custom_maintenance',
] as const
export type MaintenanceScheduleKind = (typeof MAINTENANCE_SCHEDULE_KINDS)[number]

export const MAINTENANCE_SCHEDULE_STATES = ['active', 'paused', 'needs_review', 'retired'] as const
export type MaintenanceScheduleState = (typeof MAINTENANCE_SCHEDULE_STATES)[number]

export const MAINTENANCE_VALUE_TYPES = [
  'decimal_string',
  'currency_code',
  'integer',
  'text',
  'boolean',
] as const
export type MaintenanceValueType = (typeof MAINTENANCE_VALUE_TYPES)[number]

export const MAINTENANCE_CADENCE_KINDS = [
  'one_time',
  'monthly_day',
  'yearly_month_day',
  'interval_days',
  'manual_only',
] as const
export type MaintenanceCadenceKind = (typeof MAINTENANCE_CADENCE_KINDS)[number]

/** Region Lens 消费优先级（spec: §9 推荐默认；这是展示/查询规则，不是事实改写）。 */
export const REGION_LENS_PRECEDENCE: readonly RegionFacet[] = [
  'numbering_territory',
  'issuance_jurisdiction',
  'service_market',
  'provider_jurisdiction',
  'user_confirmed_context',
  'physical_location',
]

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function isoInstant(value: unknown): string | null {
  const raw = nonEmptyString(value)
  if (raw === null) return null
  const time = Date.parse(raw)
  return Number.isNaN(time) ? null : raw
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
}

function oneOf<T extends string>(values: readonly T[], value: unknown): T | null {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
    ? (value as T)
    : null
}

function basisType(value: unknown): VerificationBasisType | null {
  return oneOf(VERIFICATION_BASIS_TYPES, value)
}

// ---------------------------------------------------------------------------
// IdentityAnchorProfile（R37 / R38）
// ---------------------------------------------------------------------------

export interface IdentityIdentifierProfile {
  readonly value: string
  readonly verificationBasisType: VerificationBasisType
  readonly confirmedAt: string
  readonly evidenceRefs: readonly string[]
}

export interface IdentityAnchorProfile {
  readonly version: 1
  readonly subtype: IdentityAnchorSubtype
  readonly verificationBasisType: VerificationBasisType
  readonly confirmedAt: string
  readonly evidenceRefs: readonly string[]
  /** phone_number / email_address 才会带 identifier；其它 subtype 一律为 null。 */
  readonly identifier: IdentityIdentifierProfile | null
}

export type IdentityProfileDecode =
  | { readonly confirmed: true; readonly profile: IdentityAnchorProfile }
  | { readonly confirmed: false; readonly reason: string }

const IDENTITY_KIND = 'identity_anchor'

/**
 * 解码受治理的 IdentityAnchorProfile。
 *
 * - 只有 Node.kind = identity_anchor 才可能确认。
 * - 必须存在 fields.identity_anchor_profile 且 version=1、subtype 合法、
 *   verification_basis_type 合法、confirmed_at 可解析。
 * - 裸 fields.subtype 被忽略（不是确认权威）。
 * - identifier 独立校验：非法 identifier 失败关闭，但不影响已确认的 subtype。
 */
export function decodeIdentityAnchorProfile(
  kind: string,
  fields: Readonly<Record<string, unknown>>,
): IdentityProfileDecode {
  if (kind !== IDENTITY_KIND) {
    return { confirmed: false, reason: 'node is not an identity anchor' }
  }
  const raw = fields['identity_anchor_profile']
  if (!isObject(raw)) {
    return { confirmed: false, reason: 'identity_anchor_profile is absent' }
  }
  if (raw['version'] !== 1) {
    return { confirmed: false, reason: 'unsupported identity_anchor_profile version' }
  }
  const subtype = oneOf(IDENTITY_ANCHOR_SUBTYPES, raw['subtype'])
  if (subtype === null) {
    return { confirmed: false, reason: 'identity_anchor_profile subtype is not governed' }
  }
  const verificationBasisType = basisType(raw['verification_basis_type'])
  if (verificationBasisType === null) {
    return { confirmed: false, reason: 'identity_anchor_profile verification basis is invalid' }
  }
  const confirmedAt = isoInstant(raw['confirmed_at'])
  if (confirmedAt === null) {
    return { confirmed: false, reason: 'identity_anchor_profile confirmed_at is not an instant' }
  }
  const evidenceRefs = stringArray(raw['evidence_refs'])
  const identifier =
    subtype === 'phone_number' || subtype === 'email_address'
      ? decodeIdentifier(raw['identifier'])
      : null
  return {
    confirmed: true,
    profile: {
      version: 1,
      subtype,
      verificationBasisType,
      confirmedAt,
      evidenceRefs,
      identifier,
    },
  }
}

function decodeIdentifier(value: unknown): IdentityIdentifierProfile | null {
  if (!isObject(value)) return null
  const identifierValue = nonEmptyString(value['value'])
  const verificationBasisType = basisType(value['verification_basis_type'])
  const confirmedAt = isoInstant(value['confirmed_at'])
  if (identifierValue === null || verificationBasisType === null || confirmedAt === null)
    return null
  return {
    value: identifierValue,
    verificationBasisType,
    confirmedAt,
    evidenceRefs: stringArray(value['evidence_refs']),
  }
}

// ---------------------------------------------------------------------------
// RegionFactsV1（R39）
// ---------------------------------------------------------------------------

export interface RegionFact {
  readonly id: string
  readonly facet: RegionFacet
  readonly territoryCode: TerritoryCode
  readonly subdivisionCode: string | null
  readonly state: RegionFactState
  readonly verificationBasisType: VerificationBasisType
  readonly confirmedAt: string
  readonly evidenceRefs: readonly string[]
  readonly validFrom: string | null
  readonly validUntil: string | null
  readonly retiredAt: string | null
}

export interface RegionFactsDecode {
  readonly version: 1 | null
  readonly facts: readonly RegionFact[]
  /** 被 fail-closed 丢弃的非法 item 数量（用于诊断，不能当作“现实中没有”）。 */
  readonly droppedInvalid: number
}

export function decodeRegionFacts(fields: Readonly<Record<string, unknown>>): RegionFactsDecode {
  const raw = fields['region_facts']
  if (!isObject(raw)) return { version: null, facts: [], droppedInvalid: 0 }
  if (raw['version'] !== 1) return { version: null, facts: [], droppedInvalid: 0 }
  const items = raw['items']
  if (!Array.isArray(items)) return { version: 1, facts: [], droppedInvalid: 0 }
  const facts: RegionFact[] = []
  let droppedInvalid = 0
  for (const item of items) {
    const fact = decodeRegionFact(item)
    if (fact === null) {
      droppedInvalid += 1
      continue
    }
    facts.push(fact)
  }
  return { version: 1, facts, droppedInvalid }
}

function decodeRegionFact(item: unknown): RegionFact | null {
  if (!isObject(item)) return null
  const id = nonEmptyString(item['id'])
  const facet = oneOf(REGION_FACETS, item['facet'])
  const territoryCode = item['territory_code']
  const state = oneOf(REGION_FACT_STATES, item['state'])
  const verificationBasisType = basisType(item['verification_basis_type'])
  const confirmedAt = isoInstant(item['confirmed_at'])
  if (id === null || facet === null || state === null) return null
  if (verificationBasisType === null || confirmedAt === null) return null
  if (!isTerritoryCode(territoryCode)) return null
  const subdivisionRaw = item['subdivision_code']
  let subdivisionCode: string | null = null
  if (subdivisionRaw !== undefined && subdivisionRaw !== null) {
    const candidate = nonEmptyString(subdivisionRaw)
    if (candidate === null) return null
    if (!candidate.startsWith(`${territoryCode}-`)) return null
    if (candidate !== candidate.toUpperCase()) return null
    subdivisionCode = candidate
  }
  return {
    id,
    facet,
    territoryCode,
    subdivisionCode,
    state,
    verificationBasisType,
    confirmedAt,
    evidenceRefs: stringArray(item['evidence_refs']),
    validFrom: isoInstant(item['valid_from']),
    validUntil: isoInstant(item['valid_until']),
    retiredAt: isoInstant(item['retired_at']),
  }
}

/**
 * 当前有效事实：state=confirmed，且落在 [valid_from, valid_until) 窗口内。
 * 时间只用于判断“是否在有效期内”，永远不会自动改写事实状态。
 */
export function currentRegionFacts(facts: readonly RegionFact[], nowIso: string): RegionFact[] {
  const now = Date.parse(nowIso)
  if (Number.isNaN(now)) return []
  return facts.filter((fact) => {
    if (fact.state !== 'confirmed') return false
    if (fact.validFrom !== null && Date.parse(fact.validFrom) > now) return false
    if (fact.validUntil !== null && Date.parse(fact.validUntil) <= now) return false
    return true
  })
}

export type RegionLens =
  | { readonly status: 'unknown' }
  | {
      readonly status: 'selected'
      readonly territoryCode: TerritoryCode
      readonly facet: RegionFacet
    }
  | { readonly status: 'needs_review'; readonly facet: RegionFacet }

/**
 * Region Lens 投影（展示/查询规则，不改写事实）。
 * 同优先级出现不同 territory → needs_review，绝不静默挑一个。
 *
 * 返回形状必须与冻结 fixture（fixtures/region-fact）完全一致：needs_review 只带 facet。
 * 需要冲突地区时用 `regionLensConflictTerritories()`，不要把诊断字段塞进 lens。
 */
export function regionLens(facts: readonly RegionFact[]): RegionLens {
  for (const facet of REGION_LENS_PRECEDENCE) {
    const matching = facts.filter((fact) => fact.facet === facet)
    if (matching.length === 0) continue
    const territories = [...new Set(matching.map((fact) => fact.territoryCode))].sort()
    if (territories.length === 1 && territories[0] !== undefined) {
      return { status: 'selected', territoryCode: territories[0], facet }
    }
    return { status: 'needs_review', facet }
  }
  return { status: 'unknown' }
}

/** 冲突诊断：needs_review 时是哪几个地区互相冲突（不参与 lens 投影本身）。 */
export function regionLensConflictTerritories(
  facts: readonly RegionFact[],
): readonly TerritoryCode[] {
  for (const facet of REGION_LENS_PRECEDENCE) {
    const matching = facts.filter((fact) => fact.facet === facet)
    if (matching.length === 0) continue
    const territories = [...new Set(matching.map((fact) => fact.territoryCode))].sort()
    return territories.length > 1 ? territories : []
  }
  return []
}

// ---------------------------------------------------------------------------
// MaintenanceProfileV1（R40 / R41）
// ---------------------------------------------------------------------------

export interface MaintenanceFact {
  readonly id: string
  readonly kind: MaintenanceFactKind
  readonly valueType: MaintenanceValueType
  readonly value: string | number | boolean
  readonly state: 'confirmed' | 'retired'
  readonly verificationBasisType: VerificationBasisType
  readonly confirmedAt: string
  readonly validUntil: string | null
}

export interface MaintenanceSchedule {
  readonly id: string
  readonly kind: MaintenanceScheduleKind
  readonly state: MaintenanceScheduleState
  readonly cadenceKind: MaintenanceCadenceKind | null
  readonly cadenceValue: string | null
  readonly lastCompletedAt: string | null
  readonly nextDueAt: string | null
}

export interface MaintenanceProfileDecode {
  readonly version: 1 | null
  readonly facts: readonly MaintenanceFact[]
  readonly schedules: readonly MaintenanceSchedule[]
  readonly droppedInvalid: number
}

export function decodeMaintenanceProfile(
  fields: Readonly<Record<string, unknown>>,
): MaintenanceProfileDecode {
  const raw = fields['maintenance_profile']
  if (!isObject(raw) || raw['version'] !== 1) {
    return { version: null, facts: [], schedules: [], droppedInvalid: 0 }
  }
  let droppedInvalid = 0
  const facts: MaintenanceFact[] = []
  const factItems = Array.isArray(raw['facts']) ? raw['facts'] : []
  for (const item of factItems) {
    const fact = decodeMaintenanceFact(item)
    if (fact === null) droppedInvalid += 1
    else facts.push(fact)
  }
  const schedules: MaintenanceSchedule[] = []
  const scheduleItems = Array.isArray(raw['schedules']) ? raw['schedules'] : []
  for (const item of scheduleItems) {
    const schedule = decodeMaintenanceSchedule(item)
    if (schedule === null) droppedInvalid += 1
    else schedules.push(schedule)
  }
  return { version: 1, facts, schedules, droppedInvalid }
}

function decodeMaintenanceFact(item: unknown): MaintenanceFact | null {
  if (!isObject(item)) return null
  const id = nonEmptyString(item['id'])
  const kind = oneOf(MAINTENANCE_FACT_KINDS, item['kind'])
  const valueType = oneOf(MAINTENANCE_VALUE_TYPES, item['value_type'])
  const state = oneOf(['confirmed', 'retired'] as const, item['state'])
  const verificationBasisType = basisType(item['verification_basis_type'])
  const confirmedAt = isoInstant(item['confirmed_at'])
  if (id === null || kind === null || valueType === null) return null
  if (state === null || verificationBasisType === null || confirmedAt === null) return null
  const value = decodeMaintenanceValue(valueType, item['value'])
  if (value === null) return null
  return {
    id,
    kind,
    valueType,
    value,
    state,
    verificationBasisType,
    confirmedAt,
    validUntil: isoInstant(item['valid_until']),
  }
}

function decodeMaintenanceValue(
  valueType: MaintenanceValueType,
  value: unknown,
): string | number | boolean | null {
  switch (valueType) {
    case 'decimal_string': {
      if (typeof value !== 'string') return null
      const trimmed = value.trim()
      if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
      return trimmed
    }
    case 'currency_code': {
      if (typeof value !== 'string') return null
      const upper = value.trim().toUpperCase()
      return /^[A-Z]{3}$/.test(upper) ? upper : null
    }
    case 'integer': {
      if (typeof value === 'number' && Number.isInteger(value)) return value
      if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim())
      return null
    }
    case 'boolean':
      return typeof value === 'boolean' ? value : null
    case 'text':
      return nonEmptyString(value)
    default:
      return null
  }
}

function decodeMaintenanceSchedule(item: unknown): MaintenanceSchedule | null {
  if (!isObject(item)) return null
  const id = nonEmptyString(item['id'])
  const kind = oneOf(MAINTENANCE_SCHEDULE_KINDS, item['kind'])
  const state = oneOf(MAINTENANCE_SCHEDULE_STATES, item['state'])
  if (id === null || kind === null || state === null) return null
  const cadenceRaw = item['cadence']
  const cadenceKind = isObject(cadenceRaw)
    ? oneOf(MAINTENANCE_CADENCE_KINDS, cadenceRaw['kind'])
    : null
  const cadenceValue = isObject(cadenceRaw) ? nonEmptyString(cadenceRaw['value']) : null
  return {
    id,
    kind,
    state,
    cadenceKind,
    cadenceValue,
    lastCompletedAt: isoInstant(item['last_completed_at']),
    nextDueAt: isoInstant(item['next_due_at']),
  }
}
