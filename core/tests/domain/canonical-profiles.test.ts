import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  IDENTITY_ANCHOR_SUBTYPES,
  MAINTENANCE_CADENCE_KINDS,
  MAINTENANCE_FACT_KINDS,
  MAINTENANCE_SCHEDULE_KINDS,
  MAINTENANCE_SCHEDULE_STATES,
  MAINTENANCE_VALUE_TYPES,
  REGION_FACETS,
  REGION_FACT_STATES,
  VERIFICATION_BASIS_TYPES,
  currentRegionFacts,
  decodeIdentityAnchorProfile,
  decodeMaintenanceProfile,
  decodeRegionFacts,
  regionLens,
} from '../../src/domain/canonical-profiles.ts'
import { ISO_3166_ALPHA2_TERRITORY_CODES } from '../../src/domain/canonical-territories.ts'

/**
 * R37 / R38 / R39 / R40 —— Canonical profile decoder conformance。
 *
 * 两类证据：
 * 1. 冻结 fixture（fixtures/identity-profile、fixtures/region-fact）作为 oracle。
 * 2. spec-sync：直接读 spec/domain/domain.json 比较枚举/territory 集合，
 *    手写的字面量一旦漂移，本测试失败（等价于 codegen 门禁的 TS 侧替代）。
 */

const ROOT = resolve(process.cwd(), '..')
const FIXTURES = join(ROOT, 'fixtures')
const SPEC = JSON.parse(readFileSync(join(ROOT, 'spec', 'domain', 'domain.json'), 'utf8')) as {
  enums: Record<string, { values: string[] }>
  constants: { iso3166Alpha2TerritoryCodes: string[] }
}

function readFixtures(dir: string): Array<Record<string, unknown>> {
  return readdirSync(join(FIXTURES, dir))
    .filter((name) => name.endsWith('.json'))
    .map(
      (name) =>
        JSON.parse(readFileSync(join(FIXTURES, dir, name), 'utf8')) as Record<string, unknown>,
    )
}

describe('spec sync (no hand-written enum drift)', () => {
  const cases: Array<[string, readonly string[]]> = [
    ['IdentityAnchorSubtype', IDENTITY_ANCHOR_SUBTYPES],
    ['VerificationBasisType', VERIFICATION_BASIS_TYPES],
    ['RegionFacet', REGION_FACETS],
    ['RegionFactState', REGION_FACT_STATES],
    ['MaintenanceFactKind', MAINTENANCE_FACT_KINDS],
    ['MaintenanceScheduleKind', MAINTENANCE_SCHEDULE_KINDS],
    ['MaintenanceScheduleState', MAINTENANCE_SCHEDULE_STATES],
    ['MaintenanceValueType', MAINTENANCE_VALUE_TYPES],
    ['MaintenanceCadenceKind', MAINTENANCE_CADENCE_KINDS],
  ]

  it.each(cases)('%s matches spec/domain/domain.json', (name, values) => {
    const specValues = SPEC.enums[name]?.values
    expect(specValues, `enum ${name} is missing from the spec`).toBeDefined()
    expect([...values]).toEqual(specValues)
  })

  it('territory code set matches the spec constants', () => {
    expect([...ISO_3166_ALPHA2_TERRITORY_CODES]).toEqual(SPEC.constants.iso3166Alpha2TerritoryCodes)
  })
})

describe('IdentityAnchorProfile decoder conformance', () => {
  const fixtures = readFixtures('identity-profile')

  it('covers the frozen fixture set', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(9)
  })

  for (const fixture of fixtures) {
    const id = String(fixture['id'])
    it(id, () => {
      const input = fixture['input'] as { kind: string; fieldsJson: string }
      const expected = fixture['expected'] as Record<string, unknown>
      const fields = JSON.parse(input.fieldsJson) as Record<string, unknown>
      const result = decodeIdentityAnchorProfile(input.kind, fields)
      expect(result.confirmed).toBe(expected['confirmed'])
      if (!result.confirmed) return
      expect(result.profile.subtype).toBe(expected['subtype'])
      expect(result.profile.verificationBasisType).toBe(expected['verificationBasisType'])
      expect(result.profile.confirmedAt).toBe(expected['confirmedAt'])
      expect([...result.profile.evidenceRefs]).toEqual(expected['evidenceRefs'])
      expect(result.profile.identifier).toEqual(expected['identifier'] ?? null)
    })
  }
})

describe('RegionFacts decoder conformance', () => {
  const fixtures = readFixtures('region-fact')
  // fixture 里的 confirmed_at / valid_* 都在 2026-10 之后；取一个稳定的投影时刻。
  const NOW = '2026-11-01T00:00:00Z'

  it('covers the frozen fixture set', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(16)
  })

  for (const fixture of fixtures) {
    const id = String(fixture['id'])
    it(id, () => {
      const input = fixture['input'] as { fieldsJson: string }
      const expected = fixture['expected'] as {
        facts: Array<Record<string, unknown>>
        currentIds: string[]
        lens: Record<string, unknown>
      }
      const fields = JSON.parse(input.fieldsJson) as Record<string, unknown>
      const decoded = decodeRegionFacts(fields)

      const projected = decoded.facts.map((fact) => {
        const base: Record<string, unknown> = {
          id: fact.id,
          facet: fact.facet,
          territoryCode: fact.territoryCode,
          state: fact.state,
        }
        if (fact.subdivisionCode !== null) base['subdivisionCode'] = fact.subdivisionCode
        return base
      })
      expect(projected).toEqual(expected.facts)

      const current = currentRegionFacts(decoded.facts, NOW)
      expect(current.map((fact) => fact.id)).toEqual(expected.currentIds)

      expect(regionLens(current)).toEqual(expected.lens)
    })
  }
})

describe('MaintenanceProfile decoder', () => {
  it('decodes governed card facts and refuses illegal values', () => {
    const fields = {
      maintenance_profile: {
        version: 1,
        facts: [
          {
            id: 'maintenance:fact:card_billing_day',
            kind: 'card_billing_day',
            value_type: 'integer',
            value: 12,
            state: 'confirmed',
            verification_basis_type: 'user_confirmed',
            confirmed_at: '2026-10-10T00:00:00Z',
          },
          {
            id: 'maintenance:fact:card_annual_fee_amount',
            kind: 'card_annual_fee_amount',
            value_type: 'decimal_string',
            value: '-5',
            state: 'confirmed',
            verification_basis_type: 'user_confirmed',
            confirmed_at: '2026-10-10T00:00:00Z',
          },
          {
            id: 'maintenance:fact:number_plan_currency',
            kind: 'number_plan_currency',
            value_type: 'currency_code',
            value: 'hkd',
            state: 'confirmed',
            verification_basis_type: 'user_confirmed',
            confirmed_at: '2026-10-10T00:00:00Z',
          },
        ],
        schedules: [
          {
            id: 'maintenance:schedule:number_keep_alive',
            kind: 'number_keep_alive',
            state: 'active',
            cadence: { kind: 'interval_days', value: '180' },
            last_completed_at: '2026-08-01T00:00:00Z',
          },
        ],
      },
    }
    const decoded = decodeMaintenanceProfile(fields)
    expect(decoded.version).toBe(1)
    expect(decoded.facts.map((fact) => fact.id)).toEqual([
      'maintenance:fact:card_billing_day',
      'maintenance:fact:number_plan_currency',
    ])
    expect(decoded.facts[1]?.value).toBe('HKD')
    expect(decoded.droppedInvalid).toBe(1)
    expect(decoded.schedules[0]?.cadenceKind).toBe('interval_days')
    // 未记录 ≠ 0：没有 last_completed_at 的 schedule 保持 null，不会补当前时间。
    expect(decoded.schedules[0]?.lastCompletedAt).toBe('2026-08-01T00:00:00Z')
  })

  it('treats a missing profile as unrecorded, not as zero', () => {
    const decoded = decodeMaintenanceProfile({})
    expect(decoded.version).toBeNull()
    expect(decoded.facts).toEqual([])
    expect(decoded.schedules).toEqual([])
  })
})
