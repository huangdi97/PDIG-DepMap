# Web — Canonical Parity (v4 product projection)

Scope: make the Web product read Canonical structures through decoders instead of guessing from
opaque `fields_json` keys, and record exactly what is still missing.

Status markers: **DONE** · **PARTIAL** · **NOT_STARTED** · **BLOCKED**.

## 1. Findings at the start of this round (verified, not assumed)

The legacy TypeScript core (`core/src`) — which the Web domain worker uses — lagged spec v4:

| Canonical structure       | Android / iOS / Harmony | `core/src` before | Web before                                    |
| ------------------------- | ----------------------- | ----------------- | --------------------------------------------- |
| `identity_anchor_profile` | implemented             | absent            | read bare `fields.subtype === 'phone'`        |
| `region_facts`            | implemented             | absent            | not read at all (no region anywhere)          |
| `maintenance_profile`     | implemented (R40/R41)   | absent            | not read; used ungoverned `fields.expiryDate` |
| `Node.expiryDate`         | column exists           | not in schema     | ungoverned `fields.expiryDate`                |

Consequences that were real product defects:

1. `changeTemplatesFor()` gated `replace_phone_number` on `node.fields['subtype'] === 'phone'` — a key the
   spec explicitly declares **non-authoritative**, using a non-canonical value.
2. `ChangeView` duplicated that rule with an even looser check (any `identity_anchor`), so the wizard could
   target an email anchor for a phone-change plan.
3. The Web had **no** governed region concept, so a Region Lens/Globe could only have been faked.
4. `NodeDetail` dumped every `fields_json` entry into the page (raw, unmasked, no allow-list).

## 2. What this branch adds

### 2.1 Decoders (DONE)

`core/src/domain/canonical-profiles.ts`:

- `decodeIdentityAnchorProfile(kind, fields)` → `{confirmed, profile}` with `subtype`,
  `verification_basis_type`, `confirmed_at`, `evidence_refs`, and an **independently validated**
  `identifier` (only for `phone_number` / `email_address`; invalid identifier fails closed while the
  confirmed subtype stays).
- `decodeRegionFacts(fields)` → items with `facet`, `territoryCode`, `subdivisionCode`, `state`,
  validity window; invalid items dropped individually (`drop_invalid_item_fail_closed`).
- `currentRegionFacts(facts, nowIso)` → `state=confirmed` **and** inside `[valid_from, valid_until)`.
  Time never mutates a fact.
- `regionLens(facts)` → `selected | needs_review | unknown`, using the spec precedence
  `numbering_territory → issuance_jurisdiction → service_market → provider_jurisdiction →
user_confirmed_context → physical_location`; same-priority disagreement → `needs_review` (never
  silently picks one). `regionLensConflictTerritories()` exposes the conflict for diagnostics only.
- `decodeMaintenanceProfile(fields)` → governed facts (`kind`, `value_type`, validated value) and
  schedules (`state`, cadence, `last_completed_at`), dropping invalid items; a missing profile is
  `version: null` (**unrecorded ≠ 0 / free / no maintenance needed**).

`core/src/domain/canonical-territories.ts`: ISO-3166 alpha-2 set mirrored from
`spec/domain/domain.json → constants.iso3166Alpha2TerritoryCodes` (249 codes), with a spec-sync gate.

### 2.2 Conformance (DONE)

`core/tests/domain/canonical-profiles.test.ts` — 39 tests:

- runs **all** frozen `fixtures/identity-profile/*.json` (9) and `fixtures/region-fact/*.json` (16)
  against the decoders, matching `expected` exactly (including the lens shape);
- spec-sync: each exported enum array and the territory set are compared with `spec/domain/domain.json`,
  so hand-written literals cannot drift silently;
- maintenance decoder positive/negative cases.

### 2.3 Worker projections (DONE)

`web/src/runtime/worker/core-authority.ts`:

- `NodeSummary.identitySubtype` and `NodeSummary.regionTerritory` come from the decoders; unknown /
  conflicting data yields `null` (never a guess).
- `changeTemplatesFor()` now requires **confirmed** `subtype = phone_number`.
- `RegionLensView` aggregate added to `NowProjection` and `InfrastructureProjection`:
  per-territory object counts, per-kind counts, attention counts, `unassignedCount` (objects without any
  current region fact), `conflictTerritories`, and lens status. Labels come from the runtime's own
  `Intl.DisplayNames` (offline) with the ISO code as fallback — presentation only.
- `NodeDetailProjection` now carries `identityProfile`, `regionFacts`, `maintenance`.

### 2.4 Web surface (PARTIAL)

- `NodeDetail` shows governed identity subtype / confirmed identifier (masked) / region facts /
  maintenance presence instead of a raw `fields` dump.
- Create dialog writes a governed `identity_anchor_profile` (and optional identifier) instead of the
  bare `subtype` key; test helper updated accordingly.
- Demo reality writes governed profiles, region facts and maintenance facts (synthetic only).

Still open:

- Region Lens is projected but the Globe/region navigation surface is **NOT_STARTED** (no GPU Earth in
  this branch — see `WEB_LIVING_INFRASTRUCTURE_FINAL_REPORT.md`).
- Maintenance **editing** (`saveMaintenanceFact`) is **NOT_STARTED**; only decoding/reading + demo data.
- Region facts cannot yet be created/edited from the Web UI (no writer command).
- `PresentationProfile` persistence is **NOT_STARTED**.
- `Node.expiryDate` still does not exist in the TS schema; the Web must not treat `fields.expiryDate` as
  authority (the old timeline string remains in the legacy core and is out of scope for this round).

## 3. Truth invariants enforced here

- Observation ≠ Reality, Proposal ≠ Reality: unchanged — decoders only read confirmed structures.
- Candidate ≠ Node, Drift ≠ automatic mutation: unchanged.
- `null ≠ 0`: missing profiles/regions render as "未记录", not zero and not "safe".
- No inference from card brand, phone prefix, currency, provider name, or display name — the ISO code
  must be an explicitly confirmed `region_fact`.
- `identity_anchor_profile` is the only subtype authority; bare `fields.subtype` is ignored everywhere in
  the Web after this branch.
