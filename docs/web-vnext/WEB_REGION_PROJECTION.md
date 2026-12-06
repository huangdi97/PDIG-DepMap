# Web — Region Projection & Lens

Status: data projection **DONE**; Earth anchors + Region List **DONE**; `?region=` deep-link filtering,
region drawer and per-view region scoping **DONE** (verified by `web/tests/e2e/region.spec.ts`).

## 1. Authority chain

```
Node.fields.region_facts (confirmed, validity-checked)
  → decodeRegionFacts / currentRegionFacts        (core/src/domain/canonical-profiles.ts)
  → regionLens (facet precedence, conflict rule)
  → RegionLensView { status, facet, regions[], unassignedCount, conflictTerritories[] }
  → NowProjection / InfrastructureProjection
  → EarthView (anchors + region list)
```

No step invents a region: a node with no current `region_fact` is counted as **unassigned**, never
placed on the globe, and never assigned from currency, phone prefix, brand, or display name.

## 2. Projection contract (as implemented)

| Field                        | Meaning                                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `regions[].territoryCode`    | ISO-3166 alpha-2 from a confirmed fact                                                                                  |
| `regions[].label`            | consumer label from the runtime's `Intl.DisplayNames` (offline), fallback to the code — presentation only               |
| `regions[].objectCount`      | confirmed, non-archived objects whose lens resolves to this territory                                                   |
| `regions[].byKind[]`         | per-kind counts inside that territory                                                                                   |
| `regions[].attentionCount`   | of those objects, how many appear in Core findings (`relatedNodeIds`)                                                   |
| `regions[].needsReviewCount` | reserved; currently `0` (object-level conflicts are excluded from region buckets and surfaced in `conflictTerritories`) |
| `unassignedCount`            | confirmed objects with **no** current region fact                                                                       |
| `conflictTerritories`        | territories involved in same-priority disagreements                                                                     |
| `status`                     | `selected` (no conflicts), `needs_review` (conflicts present), `unknown` (no regional data)                             |

Facet precedence is the spec's recommendation:
`numbering_territory → issuance_jurisdiction → service_market → provider_jurisdiction →
user_confirmed_context → physical_location`.

## 3. Earth behaviour

- Only territories with a presentation coordinate (CN/HK/MO/GB/US/SG, per IA) get an anchor. Any other
  territory still appears in the Region List with real counts, but is **not** drawn — no invented position.
- An anchor is visible only while its surface normal faces the camera **and** the whole chip fits inside
  the stage; otherwise it is `visibility:hidden` (not merely transparent), so it can neither be read nor
  create layout overflow.
- Selecting a region (anchor or list row) focuses the globe (620 ms flyTo, instant under reduced motion)
  and opens the **region drawer** (`RegionAggregate.objects`, grouped by kind, with the unassigned note).
  The same click sets the region view (`?region=`), so the drawer's object list and the filtered
  collections are always the same bucket.
- Escape clears the selection globally; `回到全球` resets the camera deterministically.

## 4. Explicit non-claims

- Region anchors are **not** dependency edges; no decorative cross-region arcs are drawn.
- The globe is not the only path: the Region List is keyboard reachable and screen-reader readable.
- No geolocation API, no IP lookup, no map tiles, no remote place data.
- Deep-link filtering never widens the data set: it only narrows confirmed projections. There is no
  fallback to unconfirmed proposals, other territories, or inferred regions.

## 5. Region view (`?region=`) — contract

| Aspect         | Implementation                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| URL form       | `?region=HK` (primary) and `#/now?region=HK` (hash query, normalised into the search part on the next write)                    |
| Validation     | only two-letter codes, upper-cased; anything else is treated as "no region view" (no guessing)                                  |
| Character      | a _view_ over confirmed projections, never a fact: it creates no RegionFact and changes no object                               |
| Now            | key infrastructure, findings (by `relatedNodeIds`) and change plans (by `targetNodeId`) are scoped to the region bucket         |
| Infrastructure | object table + chip counts are scoped to the region bucket; archived objects are excluded (the Region Lens does not count them) |
| Drawer         | opens from an anchor **or** a Region List row; lists `RegionAggregate.objects` grouped by kind; count == the list row's count   |
| Empty          | "没有该地区的已确认对象" with an explicit note that nothing is back-filled from other territories or unconfirmed data           |
| Exit           | `回到全球` on the banner (and in the drawer footer) clears the parameter and the selection                                      |

Evidence: `web/tests/e2e/region.spec.ts` — E2E-25a (deep link + selection parity), E2E-25b (list → drawer,
count matches), E2E-25c (anchor → same drawer; skipped only on runners without WebGL2, where anchors are
honestly absent), E2E-25d (`region=ZZ` empty, no fallback, no invented anchor), E2E-25e (Infrastructure
scoping + exit).
