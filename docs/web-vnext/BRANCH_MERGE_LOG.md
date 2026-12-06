# Branch audit → `main` (2026-12-06)

Scope: every remote branch in `huangdi97/PDIG-DepMap` was re-measured **after** `git fetch --all --prune`.
Nothing here is copied from an older table; the numbers below are from this run.

Method (as mandated by `NEXT_SESSION_PROMPT.md` / `WEB_BACKLOG_HANDOFF.md` §5):

```powershell
git fetch --all --prune
git rev-list --left-right --count origin/main...origin/<branch>   # left = main-only, right = branch-only
git log --oneline origin/main..origin/<branch>
git diff --stat origin/main...origin/<branch>
```

`origin/main` at audit time: **`d834769a`** (default branch is `main`; `master` is an ancestor —
`git rev-list --left-right --count origin/main...origin/master` = `2549 0`).

## Decisions

| Branch                                 | Right column | Decision            | Basis for the decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | -----------: | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `feat/web-living-infrastructure-vnext` |           12 | **MERGED** (PR #10) | Branch head `c4f7c0c3`; all 14 CI checks green at that exact SHA. Merge commit `0ffd7c1c`; `origin/main^{tree}` == `c4f7c0c3^{tree}` (verified), so every check ran on exactly the merged content. `publish-web` succeeded at `0ffd7c1c`. Local gates at that SHA: `core npm run check` PASS, `web npm run check` PASS, chromium e2e 31/31.                                                                                                                                                                                                                                                                         |
| `feat/ios-ui-vnext-translation`        |           31 | 过期不合并          | Branch tip predates main's iOS work: `ios/Sources/PDIGApp/UIVNext/VNextProductionReadModel.swift` (423 new lines) exists on `main` but **not** on the branch, and `git diff --stat origin/<b> origin/main -- ios/Sources/PDIGApp/UIVNext/` shows main has 5 600 insertions over it. Merging would revert newer surfaces. Also no macOS → `IOS_BUILD` cannot be claimed.                                                                                                                                                                                                                                             |
| `feat/web-vnext-product`               |            7 | 过期不合并          | Adds `website/app/app.js` / `app.css` / `index.html` (vanilla shell) + a `web-vnext.yml` smoke job. `website/index.html` on `main` is already byte-identical to the branch's "primary entry" version, and `website/app/` is now the Vite build output (`outDir`): merging would overwrite the built React app with a stale shell.                                                                                                                                                                                                                                                                                   |
| `feat/android-gpu-globe-r12`           |            6 | 过期不合并          | Prototype `android/.../ui/r9/R12NativeEarth.kt` (398 lines). `main` ships the later implementation `android/.../globe/R15GpuEarth.kt` (12 044 B) + `R15WorldScene.kt` + `R16RegionLabelLayout.kt`; `R12NativeEarth` is referenced nowhere on `main`. No device → `*_RUNTIME` stays NOT_RUN regardless.                                                                                                                                                                                                                                                                                                              |
| `test/visual-baseline`                 |            5 | 已并入（等价内容）  | `git diff origin/test/visual-baseline origin/main -- .github/workflows/web-vnext.yml` is **empty**: `VISUAL_REGRESSION=1`, `if: always()` and `web/artifacts/test-results/**` are all already in `main`'s workflow. Nothing left to merge.                                                                                                                                                                                                                                                                                                                                                                          |
| `ci/contract-validators`               |            1 | 已并入（等价内容）  | `main`'s `.github/workflows/ci.yml` already contains `2. CONTRACT VALIDATORS (spec 契约)` with the same four validators and the renumbered `3-5. Conformance orchestrator` step.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `docs/scope-and-ios-issue`             |            1 | 过期不合并          | The single line ("当前产品范围（2026-11-04 确认）：Android + Web" + issue #4 link) is already present verbatim in `main`'s `WORK_STATUS.md`, which is 928 lines ahead of the branch. Re-writing the old file would delete current status.                                                                                                                                                                                                                                                                                                                                                                           |
| `test/wechat-e2e`                      |            1 | 已并入（等价内容）  | `main`'s `web/tests/e2e/import-findings.spec.ts` already contains `E2E-22 Import（微信账单）` and `import-helpers.ts` already exports `wechatBill`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `gh-pages`                             |            7 | 永不合并            | Published site output (written by `publish-web.yml` from `website/app`); merging it into `main` would fight the publisher.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 20 other branches                      |            0 | 已并入              | `rev-list --left-right --count` returns `N 0` for each: `closure/ios-xcuitest`, `engineering/baseline-v1`, `feat/android-production-release`, `feat/android-ui-vnext-translation`, `feat/global-quality-v0.1.0`, `feat/mvp02-global-source`, `feat/mvp03-living-graph`, `feat/pdig-ui-vnext`, `feat/pdig-uiux-refinement`, `feat/pdig-v0.3.0`, `feat/product-v0.2.0-usability`, `feat/web-vnext`, `fix/tablet-capture-swipe`, `merge/main-into-android`, `release/product-v0.1.0`, `release/product-v0.1.1`, `release/product-v0.2.0`, `release/product-v0.3.1`, `test/multiclient-runtime-visual-sweep`, `master`. |

No branch required a real merge besides our own, so no `-X ours/theirs`, no force push and no skipped CI
was used. **No remote branch was deleted and no PR was closed** (both irreversible → needs the user).

## Merge of this branch (PR #10)

1. Fixed two real blockers found by running the gates locally before merging:
   - `docs/web-vnext/NEXT_SESSION_PROMPT.md` failed `format:docs:check` → prettier applied (`60b36d06`).
   - `website/app/BUILD_SHA256SUMS.txt` + `website/app/sw-manifest.json` had been deleted in `8c790269`.
     Consequences: `publish-web.yml` runs `sha256sum -c BUILD_SHA256SUMS.txt` (deploy would fail) and the
     service worker has no precache list, so offline never activates (local chromium `E2E-15` failed for
     exactly this reason; CI masked it because `check:web-generated` only inspects tracked diffs).
     Restored from `build:web` in `c4f7c0c3`.
2. Gates at `c4f7c0c3` (same tree as the merge result):
   - `core: npm run check` → PASS (531 tests / 46 files, architecture 0 cycles, network, secrets, UI gate).
   - `web: npm run check` → PASS (format, typecheck, 31 unit tests, boundary, remote-assets).
   - `web: npm run build:web` → PASS (13 files, ~7.9 MiB → `website/app/`).
   - Playwright chromium (system Chrome) → **31/31 PASS**.
   - GitHub Actions on the PR → **14/14 checks green** (Shared Core / Canonical, Web source gates,
     chromium, firefox, webkit, visual matrix, Android app/core, iOS core, Harmony static, 4× phone evidence).
3. `gh pr ready 10` → `gh pr merge 10 --merge` → merge commit **`0ffd7c1c`**
   (parents `d834769a` + `c4f7c0c3`). `publish-web` run `47561690017` **success** at `0ffd7c1c`
   (so `website/app` was republished to gh-pages as an automatic consequence of merging).

## Post-merge state

> **Round 2 (2026-12-06): all remaining branches were studied and merged as history-only closures.**
> See `BRANCH_DEEP_AUDIT.md` — 28 of 29 branches are now reachable from `main`; every one of the 7
> additional merges produced a **zero tree delta**, so no superseded code was resurrected.
> `gh-pages` stays outside `main` (no merge base; it is the publish target).

- `origin/main` = `0ffd7c1c`; tree identical to the verified PR head → the PR's CI evidence applies to `main`.
- Follow-up backlog work continues on the same branch as **PR #11** (draft): region view + drawer, privacy
  closure, four screens, maintenance/occurrence/presentation, a11y + per-state evidence + CI matrix.
- `IOS_BUILD`, `*_RUNTIME`, `HUMAN_VISUAL_ACCEPTED` are still **NOT_RUN** (no macOS, no devices, no human review).
