# Web vNext — Design Source Ledger

Status legend: **AUTHORITY** (frozen, governs code) · **REFERENCE** (historical/precedent) · **SUPERSEDED**.

Base: `origin/main` @ `d834769a87d605fed2b126800df1cac9f649450d` (2026-11-18).
Branch: `feat/web-living-infrastructure-vnext`.

## 1. Authority order used in this round

1. Latest explicit user product decision (this Goal).
2. Frozen Canonical / Schema / Conformance (`spec/domain/domain.json`, `spec/proposals/*`, `fixtures/`, `conformance/`).
3. Frozen product IA + interaction contracts (`spec/ui-vnext/IA.md`, `INTERACTION_CONTRACT.md`, `LAYOUT_CONTRACT.json`, `RESPONSIVE_CONTRACT.json`).
4. Current real code + tests (`web/`, `core/`).
5. Historical design documents and visual references.
6. Historical prototypes (v7/v8/v9 HTML) — interaction direction only, never a code or visual source.

## 2. Source register

| #   | Source                                                                                              | Version / date                                     | Scope                                                             | Class          | Notes                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| S1  | `spec/ui-vnext/DESIGN_TOKENS.json`                                                                  | specVersion 2.2.0 (2026-09-30 Human Visual Review) | Color, type, spacing, radius, motion, globe, nav geometry         | **AUTHORITY**  | Code-generated into Android/iOS/Harmony/desktop (`GeneratedPdigV2Tokens.*`); values in it are the ones shipped. |
| S2  | `spec/ui-vnext/LAYOUT_CONTRACT.json`                                                                | 2.0.0                                              | Shell geometry, stage ratios, grids                               | **AUTHORITY**  | Declares itself "geometry truth".                                                                               |
| S3  | `spec/ui-vnext/RESPONSIVE_CONTRACT.json`                                                            | 2.0.0                                              | Breakpoints, columns, touch targets                               | **AUTHORITY**  |                                                                                                                 |
| S4  | `spec/ui-vnext/IA.md`                                                                               | current                                            | Five primaries, deep links, region model                          | **AUTHORITY**  | `/now /infrastructure/* /change /records /me`.                                                                  |
| S5  | `spec/ui-vnext/INTERACTION_CONTRACT.md`                                                             | current                                            | Globe state machine, keyboard, focus, navigation                  | **AUTHORITY**  |                                                                                                                 |
| S6  | `spec/ui-vnext/MOTION_CONTRACT.json`                                                                | 2.0.0                                              | Durations, easings, reduced motion                                | **AUTHORITY**  |                                                                                                                 |
| S7  | `spec/ui-vnext/components/globe.md`, `region-node.md`                                               | 2026-09-29 prose                                   | Globe/region behaviour and honesty rules                          | **REFERENCE**  | Prose values are stale against S1 (see §3). Behavioural rules still binding.                                    |
| S8  | `spec/ui-vnext/assets/ASSET_MANIFEST.json`                                                          | 1.1.0                                              | Bundled Earth textures, licence, sha256                           | **AUTHORITY**  | NASA public-domain, 2048×1024, offline only.                                                                    |
| S9  | `spec/proposals/identity-anchor-subtype-v1.md`                                                      | v1                                                 | `identity_anchor_profile` + bare-subtype policy                   | **AUTHORITY**  | Bare `fields.subtype` is _never_ confirmation authority.                                                        |
| S10 | `spec/proposals/region-facts-v1.md`                                                                 | v1                                                 | `region_facts`, facets, lens precedence, conflict rule            | **AUTHORITY**  |                                                                                                                 |
| S11 | `spec/proposals/asset-lifecycle-maintenance-v1.md` + `spec/ui-vnext/MAINTENANCE_CONTROL_SURFACE.md` | v1 / frozen                                        | Maintenance facts, schedules, editor boundaries                   | **AUTHORITY**  | No sixth primary tab.                                                                                           |
| S12 | `docs/`-level Android/Desktop implementation + evidence                                             | R15–R61                                            | Precedent for Earth rendering, region labels, maintenance editors | **REFERENCE**  | Source of proven approaches, not code to copy.                                                                  |
| S13 | `spec/ui-vnext/references/*.png` + Android light reference                                          | 2026-10-05/06                                      | Visual direction boards                                           | **REFERENCE**  | Not re-opened in this round (see §4).                                                                           |
| S14 | v7/v8/v9 HTML prototypes                                                                            | historical                                         | Interaction sketch                                                | **SUPERSEDED** | Never used as production source.                                                                                |

## 3. Resolved conflicts (documented, not silently picked)

| Conflict               | Sources                                                                                         | Resolution applied in Web                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Canvas/surface palette | `VISUAL_DNA.md` prose (#061225/#0B1A33/#102340) vs S1 (#04060D/#10141E/#1A2231)                 | **S1** — S1 is code-generated into all native platforms. Prose treated as retired.                                          |
| borderSubtle           | `globe.md` `rgba(148,180,234,.13)` vs S1 `rgba(140,170,220,.12)`                                | **S1**                                                                                                                      |
| displayGlobe size      | `globe.md` 15 vs S1 18                                                                          | **S1**                                                                                                                      |
| Region anchor          | doc 22 px vs S1 24 px active                                                                    | **S1**                                                                                                                      |
| Rail collapsed width   | LAYOUT/RESPONSIVE 80 vs S1 68                                                                   | **80** (two geometry documents agree; `tokens.css` exposes both `--rail-collapsed:80` and the 188 expanded width)           |
| Cards grid at 1920     | LAYOUT 4 cols vs S1 3 cols                                                                      | **4** (geometry truth) — not yet re-implemented as a gallery in this round (see final report)                               |
| Idle globe rotation    | MOTION 0.8 °/s, S1 0.6 °/s, S1 companion 90000 ms (=4 °/s), VISUAL_DNA ≤1 °/s                   | **0.6 °/s** — only value consistent with the code-generated token and the ≤1 °/s rule. 90000 ms treated as stale companion. |
| Earth texture use      | `globe.md` "no photo textures" vs S1 v2.2 changelog + ASSET_MANIFEST + shipped native renderers | **Bundled NASA textures allowed**; the prohibition is on _remote_ tiles/CDN and on fake/screenshot Earth.                   |
| Light theme            | VISUAL_DNA prose "Android light-first"                                                          | No light token block exists in S1. Web stays on the frozen dark palette; no invented hexes.                                 |

## 4. Reference board availability

- `spec/ui-vnext/references/*.png` and the Android light visual reference **exist in the repository** at this HEAD.
- They were **not opened / re-reviewed** in this round. Therefore no claim of "original board comparison" is made.
- Status: `ORIGINAL_REFERENCE_BOARD_REVIEW = NOT_RUN`.
- Work proceeded from S1–S12 (frozen tokens/contracts + native precedent), which is what the Goal authorises when original boards cannot be reviewed in-session.

## 5. What the Web may never take from these sources

- No presentation value becomes Canonical truth (S1 policy: PresentationProfile never enters `.depmap`).
- No prose hex is copied into components; every color comes from `tokens.css`, which mirrors S1.
- No invented region, brand, issuer, carrier, MFA or recovery relationship (see `WEB_CANONICAL_PARITY.md`).
