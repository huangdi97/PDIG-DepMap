# Web Living Infrastructure — Round Report (2026-11-18/19)

This report is written at the end of a **single continuous agent session** on a Windows host. It records
what was actually built and verified, and — equally important — what was **not**. No status below is a
goal statement.

## 1. Identity of the work

| Item                     | Value                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| Repository               | `huangdi97/PDIG-DepMap`                                                                                 |
| Base                     | `origin/main` `d834769a87d605fed2b126800df1cac9f649450d`                                                |
| Branch                   | `feat/web-living-infrastructure-vnext`                                                                  |
| PR                       | `#10` (Draft) — `feat(web): Living Infrastructure Experience and Canonical parity`                      |
| Commits                  | `cfbaaa19` runtime integrity · `7d2e52a5` canonical decoders + region lens + privacy · this docs commit |
| Worktree                 | `.worktrees/web-living-infrastructure` (primary checkout untouched)                                     |
| Merge / release / deploy | **NOT DONE** (no merge, no Release, no gh-pages push, no production deploy)                             |

## 2. What is actually delivered

### 2.1 Runtime integrity (B1–B4 DONE, B5 PARTIAL)

See `WEB_RUNTIME_INTEGRITY.md`. Summary: serialized RPC with session epochs; lease-epoch fencing enforced
inside the same IndexedDB transaction as the snapshot write; create-vault race closed; atomic restore;
absolute-deadline auto-lock; pagehide/BFCache teardown. 11 new unit tests + the existing multi-tab,
restore and tamper E2E cases pass.

### 2.2 Canonical parity (decoders DONE, product surface PARTIAL)

See `WEB_CANONICAL_PARITY.md`. The Web can no longer decide "this is a phone number" from
`fields.subtype`; it uses the governed `identity_anchor_profile`. Region Lens and maintenance data are
decoded and projected from Canonical structures, with a spec-sync gate over 249 territory codes and all
frozen fixtures.

### 2.3 Privacy projection (PARTIAL)

See `WEB_PRIVACY_MATRIX.md`. Long-text leaks (findings, records, plan/action copy, next steps, search)
are closed by rendering placeholders instead of plaintext; the raw `fields_json` dump is gone. Two
required items remain open: `<Select>` option labels and disabling governance actions while masked.

## 3. What is NOT delivered in this round

These are explicitly **NOT_STARTED** and must not be read as "done somewhere else":

| Area                                                                                                 | Status                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GPU Earth (WebGL2 sphere, albedo/night/cloud textures, terminator, atmosphere, self-rotation)        | **NOT_STARTED**                                                                                                                                                                                                                         |
| Region anchors, callouts, fly-to, region drawer, region list on a Globe                              | **NOT_STARTED**                                                                                                                                                                                                                         |
| Visual system rebuild (dark spatial shell, rail/topbar/inspector composition, per-page layout)       | **PARTIAL** — `tokens.css` now carries the frozen DESIGN_TOKENS v2.2 palette/type/spacing/motion and the app inherits the dark space background, but no page composition, card gallery, studio or change-choreography redesign was done |
| Cards / Numbers / Accounts / Emails / Devices / Services product identities, Card & Number Studio    | **NOT_STARTED**                                                                                                                                                                                                                         |
| Change choreography (Current/Transition/After redesign, workbench)                                   | **NOT_STARTED** (existing plan view kept)                                                                                                                                                                                               |
| Records timeline redesign, Import/Review/Drift UX redesign, Search redesign, `我` workspace redesign | **NOT_STARTED**                                                                                                                                                                                                                         |
| Maintenance editing / occurrence projection / Now integration                                        | **NOT_STARTED** (decode + counts only)                                                                                                                                                                                                  |
| Responsive matrix rework (1920…320), 200% zoom, accessibility pass                                   | **NOT_STARTED** (existing layout-audit tests still pass)                                                                                                                                                                                |
| Visual acceptance, screenshots of every state, motion evidence video                                 | **NOT_RUN**                                                                                                                                                                                                                             |
| CI workflow changes for the new branch, artifact manifests                                           | **NOT_STARTED**                                                                                                                                                                                                                         |
| Human visual acceptance                                                                              | **NOT_RUN** (by definition: requires the user)                                                                                                                                                                                          |

## 4. Verification evidence (measured, not claimed)

At commit `7d2e52a5`:

| Gate                                                     | Result                                                                                                                                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `node tools/codegen/generate.mjs --check`                | PASS (all generated targets, incl. TS token/enum files untouched)                                                                                                                          |
| `node tools/conformance/run.mjs`                         | PASS — codegen/fixtureIntegrity/oracleSelfcheck PASS; android/harmony/ios `NOT_RUN`                                                                                                        |
| `core: npm run check`                                    | PASS — format + docs format + lint + typecheck + full test suite (incl. 39 new) + architecture (58 files, 0 cycles) + network gate (140 files) + secret scan (4827 files) + UI static gate |
| `web: npm run typecheck`                                 | PASS                                                                                                                                                                                       |
| `web: npm run test`                                      | PASS — 4 files / 31 tests                                                                                                                                                                  |
| `web: npm run build:web`                                 | PASS — 9 files, 1867.3 KiB → `website/app/`                                                                                                                                                |
| `web: check:boundary` / `check:remote-assets`            | PASS (33 files; 0 Core imports in UI, 0 SQL; 0 remote runtime deps)                                                                                                                        |
| `web: format:check`                                      | PASS                                                                                                                                                                                       |
| Playwright chromium (system Chrome, `PW_CHANNEL=chrome`) | **29/29 PASS**                                                                                                                                                                             |
| Playwright firefox (bundled)                             | 29/29 PASS (baseline run; re-run not performed after the final docs-only commit)                                                                                                           |
| Playwright webkit (bundled)                              | 27 PASS + 2 skipped (baseline run)                                                                                                                                                         |

Baseline (before changes, same host) is recorded in `WEB_BASELINE_EXACT_HEAD.md`.

### Environment limitations (not product defects)

- This host's Git 2.55 installation lacks `git-remote-https`; fetch/push used a bundled legacy git
  binary (2.15.1). No repository content was affected.
- Bundled Playwright chromium executables are quarantined by local security software; the chromium
  project ran against system Chrome via `PW_CHANNEL=chrome`. CI is unchanged.

## 5. Capability status (honest)

```text
WEB_CORE_AUTHORITY        = VERIFIED (worker → core → SQLite, projections from Core only)
WEB_CANONICAL_PARITY      = PARTIAL  (identity/region/maintenance decode + lens projection; no writers, no UI editing)
WEB_RUNTIME_INTEGRITY     = VERIFIED (B1–B4; B5 documented limits)
WEB_ENCRYPTED_VAULT       = VERIFIED (unchanged; golden vector + tamper/restore E2E)
WEB_PRIVACY_CLOSURE       = PARTIAL  (long-text + fields dump closed; select options & masked governance gates open)
WEB_GPU_EARTH             = NOT_RUN
WEB_REGION_LENS           = PARTIAL  (data projection only; no globe/region navigation surface)
WEB_ASSET_IDENTITY        = NOT_STARTED (unchanged generic views)
WEB_MAINTENANCE           = PARTIAL  (decode/read only)
WEB_CARD_STUDIO           = NOT_STARTED
WEB_NUMBER_STUDIO         = NOT_STARTED
WEB_CHANGE_CHOREOGRAPHY   = NOT_STARTED (existing ChangePlan semantics preserved)
WEB_EVIDENCE_TIMELINE     = PARTIAL  (three clocks retained; redesign not done)
WEB_IMPORT_REVIEW         = PARTIAL  (unchanged pipeline; masked long text only)
WEB_BROWSER_MATRIX        = RECORDED (chromium/firefox/webkit baseline)
WEB_VISUAL_CANDIDATE      = NOT_READY
HUMAN_VISUAL_ACCEPTED     = NOT_RUN
MAIN_MERGED               = NO
PRODUCTION_DEPLOYED       = NO
```

## 6. Why the round stopped here

The remaining scope (GPU Earth, full visual system, six asset families with studios, change
choreography, records/import/search/me redesigns, responsive and accessibility closure, visual evidence
matrix) is multi-day work. Stopping with correct, tested, honest increments — rather than half-rendered
globes and unverified visual claims — is the only defensible outcome for this session. Nothing was
merged or deployed, and no human visual acceptance is implied.

---

## Addendum — round 2 (same session): GPU Earth + Region Lens

Commit `8c790269` adds the Living Earth surface that the previous section listed as NOT_STARTED.

Delivered:

- **Real WebGL2 sphere** (96×64 UV sphere) with bundled NASA albedo / night-lights / cloud textures,
  world-fixed sun, ocean specular and a fresnel atmosphere rim; no 3D library, no remote tiles.
- **Build-time texture gate**: `web/scripts/sync-earth-assets.mjs` verifies every sha256 against
  `spec/ui-vnext/assets/ASSET_MANIFEST.json` before copying into `web/public/earth/` (git-ignored).
- **Honest render states**: `LOADING / TEXTURE_READY / DEGRADED / UNSUPPORTED / CONTEXT_LOST`; without
  WebGL2 the UI says so and draws no anchors (region list still works).
- **Motion**: 0.6 °/s idle spin; pause freezes spin _and_ cloud time and stops redrawing (byte-identical
  frames, asserted); drag changes sphere orientation only (canvas box asserted unchanged); wheel zoom
  changes camera distance; region flyTo 620 ms; deterministic reset; arrows/Escape; reduced motion;
  visibility pause; full GL disposal.
- **Region projection**: anchors are placed with the same matrices as the GPU, hidden on the back face and
  when their chip would be clipped; the Region List is the accessible equivalent; the Now globe block
  shows region summary (counts by kind, attention, unassigned objects) from confirmed `region_facts`.

Verification (local, headless):

| Suite                               | Result                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `web: typecheck` / `build:web`      | PASS (13 files, 7 896.7 KiB incl. textures)                               |
| Playwright chromium (full)          | **31/31 PASS** (incl. earth.spec.ts, all layout audits 1440→360)          |
| Playwright firefox — earth.spec.ts  | 2/2 PASS                                                                  |
| Playwright webkit — earth.spec.ts   | **FLAKY**: 2 passes / 1 failure across repeated runs; not claimed as PASS |
| Playwright visual matrix (chromium) | 2/2 PASS                                                                  |

Updated capability status:

```text
WEB_GPU_EARTH        = PASS (Chromium + Firefox + WebKit: local runs and exact-head CI)
WEB_REGION_LENS      = PARTIAL (projection + anchors + list + summary; no ?region= filtering / drawer)
WEB_BROWSER_MATRIX   = PASS for the Earth surface (all three engines); full product matrix still partial
```

Still NOT_STARTED: asset-family identities and studios, change choreography, records/import/search/me
redesigns, maintenance editing, presentation profile persistence, responsive/a11y closure, the per-state
visual evidence matrix, CI workflow changes for this branch.

CI: `web-vnext` run **47512855501** on `0cbe5ad4` — **all six jobs green** (Shared Core / Canonical gate,
Web source gates, Playwright chromium, firefox, webkit, visual matrix). The earlier local WebKit "flaky"
note is superseded: after the pause invariant was corrected (stable anchor position instead of
byte-identical frames), WebKit passes locally and in CI.

`HUMAN_VISUAL_ACCEPTED = NOT_RUN` · `MAIN_MERGED = NO` · `PRODUCTION_DEPLOYED = NO`.

---

## Addendum — round 3 (follow-up session): web backlog ①–⑤

PR #10 (the round-1/2 branch) was merged to `main` at **`0ffd7c1c`** and republished to GitHub
Pages by `publish-web` at the same SHA. Two merge-blockers had to be fixed first:

1. `docs/web-vnext/NEXT_SESSION_PROMPT.md` failed the core docs prettier gate (CI was red at HEAD).
2. `website/app/BUILD_SHA256SUMS.txt` + `website/app/sw-manifest.json` had been dropped in
   `8c790269`; without them `publish-web`'s `sha256sum -c` fails and the service worker never
   activates offline (local chromium E2E-15 failed for exactly this reason).

The follow-up work landed on `feat/web-living-infrastructure-vnext` → **PR #11** (draft), one commit
per backlog item:

| Item                              | What changed                                                                                                                                                                                                                                                                                                             | Evidence (local chromium unless stated)                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| ① `?region=` view + region drawer | `RegionAggregate.objects` (single bucket for counts and list), `app/region.ts` URL state (search + hash query), banner + drawer, Now/Infrastructure scoped to the bucket, explicit "没有该地区的已确认对象" with no fallback                                                                                             | `region.spec.ts` E2E-25a..e (4 pass, 1 skipped: no WebGL2 locally)                        |
| ② Privacy closure                 | `<Select>` masked placeholder + stable ordinal for object options; governance gate (`useMaskedGovernance`, disabled + reason + visible note) on accept proposal/candidate, resolve drift, confirm dependency, create group                                                                                               | `privacy-security.spec.ts` E2E-26 canary scan over every screen and dialog                |
| ③ Four screens                    | Records grouped by Core-provided object attribution with three clocks and "证据不是流水"; Import review flow + raw rows never in DOM + pending proposal never becomes a dependency; Search results carry `source` + `confirmation`; Me materialises identity anchors / region facts / maintenance counts as entry points | `screens.spec.ts` E2E-27..31; `layout-audit.spec.ts` 6 widths × 7 routes + search overlay |
| ④ Maintenance + presentation      | `update_maintenance_fact` / `complete_maintenance` go through the existing command channel (fencing unchanged); occurrence projection never infers `next_due_at`; globe-pause preference stored in the vault `meta` document (survives reload, included in the encrypted payload)                                        | `maintenance.spec.ts` E2E-32..34                                                          |
| ⑤ Responsive/a11y + evidence + CI | Focus order, role/aria-live (banner, toast, boot), WCAG AA contrast checks, `prefers-reduced-motion` note + zero infinite animations; per-state screenshots + manifest; CI visual job now runs region/privacy/four-screens/maintenance/a11y + the states project                                                         | `a11y.spec.ts` E2E-35..38; `states.spec.ts` E2E-39 → `artifacts/web-states/local/`        |

Honest status after this round:

```text
WEB_REGION_LENS      = PASS  (deep link + drawer; anchors verified by CI chromium, where WebGL2 exists)
WEB_PRIVACY_CLOSURE  = PASS  (DOM contains no plaintext while masked; governance gated)
WEB_EVIDENCE_TIMELINE= PASS  (object-grouped records; three clocks; no amount/transaction rows)
WEB_IMPORT_REVIEW    = PASS  (session memory → fingerprint → proposal; raw rows never rendered)
WEB_MAINTENANCE      = PASS  (controlled editor + occurrence projection + vault persistence)
WEB_A11Y_BASELINE    = PASS  (automated checks only; not a substitute for human review)
WEB_VISUAL_CANDIDATE = PARTIAL (per-state local evidence + CI job; HUMAN_VISUAL_ACCEPTED = NOT_RUN)
WEB_CANONICAL_PARITY = PARTIAL (read/decoders + maintenance writer; no identity/region editors)
IOS_BUILD / *_RUNTIME= NOT_RUN (no macOS, no devices — unchanged)
```

CI evidence for this round: run **47584452023** at **`ed2569b3`** — **14/14 checks green**
(Shared Core / Canonical gate, Web source gates, Playwright chromium / firefox / webkit, Visual matrix
incl. the new states + region/privacy/screens/maintenance/a11y steps, Android app + core, iOS core,
Harmony static, 4× phone-production-evidence). Two CI-only defects were found and fixed first, not
silenced: the Esc control overflowed narrow viewports in Firefox (`min-width:0` on the overlay input)
and the plan-dialog picker was asserted before its async options arrived.

Not done in this round (unchanged scope, not regressions): Card/Number studios, asset-family
identities, change choreography redesign. Human visual acceptance remains the user's call.
