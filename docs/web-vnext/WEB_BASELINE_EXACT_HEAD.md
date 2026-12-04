# Web — Baseline at exact head

Base commit: `origin/main` `d834769a87d605fed2b126800df1cac9f649450d` (2026-11-18).
Worktree: `.worktrees/web-living-infrastructure` (separate worktree; the primary checkout's uncommitted
changes were not touched).

## Environment (this host)

| Item       | Value                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OS         | Windows (PowerShell 7)                                                                                                                                                                                  |
| Node       | v22.15.0                                                                                                                                                                                                |
| npm        | 11.3.0                                                                                                                                                                                                  |
| git        | 2.55.0.windows.5 — **its `git-remote-https` helper is missing**, so fetch/push used a bundled legacy git 2.15.1 binary                                                                                  |
| Playwright | 1.63.0 (expects chromium 1243)                                                                                                                                                                          |
| Browsers   | bundled chromium/headless-shell executables are quarantined by local security software → chromium project ran with `PW_CHANNEL=chrome` (system Chrome). Firefox and WebKit bundled builds ran normally. |

These are **environment limitations**, not product defects. CI (Ubuntu) is unchanged and still uses the
bundled Playwright builds.

## Commands and results

### At base (`d834769a`), before any change

| Command                                   | Result                                                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `node tools/codegen/generate.mjs --check` | PASS                                                                                                                       |
| `node tools/conformance/run.mjs`          | PASS (codegen/fixtureIntegrity/oracleSelfcheck); android/harmony/ios `NOT_RUN`                                             |
| `cd core && npm ci && npm run check`      | PASS — 45 files / 492 tests; architecture 56 files, 0 cycles; network gate 138 files; secret scan 4815 files; UI gate PASS |
| `cd web && npm run typecheck`             | PASS                                                                                                                       |
| `cd web && npm run test`                  | PASS — 3 files / 20 tests                                                                                                  |
| `cd web && npm run build:web`             | PASS — 9 files, 1848.5 KiB → `website/app/`                                                                                |
| `cd web && npm run check:boundary`        | PASS (32 files; 0 Core imports in UI, 0 SQL)                                                                               |
| `cd web && npm run check:remote-assets`   | PASS (8 built files, 0 remote runtime dependencies)                                                                        |
| `cd web && npm run format:check`          | PASS                                                                                                                       |
| Playwright chromium                       | 29/29 PASS                                                                                                                 |
| Playwright firefox                        | 29/29 PASS                                                                                                                 |
| Playwright webkit                         | 27 PASS + 2 skipped                                                                                                        |

`cd web && npm run lint` is **not** a real gate: `eslint` is not a dependency of `web/package.json`.
It was therefore **not run and not claimed**.

## Baseline defects found (classified)

| #   | Class               | Finding                                                                                                                                                                           |
| --- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Runtime defect      | `domain.worker.ts` handled every message in an independent async IIFE → commands interleave across `await persist`, older snapshot can overwrite newer, ack ≠ persisted revision. |
| 2   | Runtime defect      | `writeVault()` wrote unconditionally; the lease was only enforced in the UI, so a tab that lost the lease could still persist.                                                    |
| 3   | Runtime defect      | `createVault()` had no absence check → two tabs could both "create" (last write wins).                                                                                            |
| 4   | Runtime defect      | `restore_backup()` swapped the in-memory authority before key derivation and before the fenced commit.                                                                            |
| 5   | Runtime defect      | Auto-lock reset a `setTimeout` on every event; background timer throttling could extend the real lock indefinitely. No `pagehide` teardown, no BFCache re-lock.                   |
| 6   | Product/Core defect | `replace_phone_number` eligibility used bare `fields['subtype'] === 'phone'`, a key the Canonical spec declares non-authoritative; the Change wizard used an even looser rule.    |
| 7   | Core gap            | `core/src` had no decoders for `identity_anchor_profile`, `region_facts`, `maintenance_profile` (all shipped on Android/iOS/Harmony).                                             |
| 8   | Privacy defect      | `NodeDetail` printed every `fields_json` entry raw; findings/records/plan long texts and non-node search titles were unmasked.                                                    |
| 9   | Test defect         | E2E helper selected the old non-canonical subtype values (`phone`/`email`) — updated to the governed vocabulary as part of defect 6's fix (assertions were not weakened).         |

Items 1–4, 6, 8, 9 are fixed in this branch (see `WEB_RUNTIME_INTEGRITY.md`,
`WEB_CANONICAL_PARITY.md`, `WEB_PRIVACY_MATRIX.md`). Item 7 is fixed at decoder/projection level only;
region/globe UI and maintenance editing remain `NOT_STARTED`.
