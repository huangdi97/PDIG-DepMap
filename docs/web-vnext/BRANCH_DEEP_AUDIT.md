# Deep branch audit → `main` (2026-12-06, round 2: merge-everything closure)

Goal of this round: study **every** remote branch, then bring all of them into `main`'s history
without regressing what `main` already contains.

Base at start of the round: `origin/main` = **`8d4c1083`**. Work done on a local integration branch
`chore/merge-all-branches`, one merge commit per branch, verifying the **tree delta after every merge**.

## 1. Method (what "deep" means here)

For each branch `B`:

```powershell
git merge-base --is-ancestor origin/B origin/main          # already merged?
git rev-list --left-right --count origin/main...origin/B   # behind / ahead
git cherry origin/main origin/B                            # patch-ids already upstream (-) vs unique (+)
git diff --name-status origin/main...origin/B              # what B changes relative to the merge base
git diff --stat origin/main...origin/B                     # size of that change
git merge --no-ff origin/B ; git diff --stat HEAD^1 HEAD   # tree delta actually introduced
```

The last line is the decisive one: a branch can have dozens of "unique" commits and still contribute
**zero** tree change (already applied by cherry-pick / re-implemented later). Every merge below was
therefore judged by the tree delta, not by the commit count.

## 2. Result summary

|   # | Branch                                  | Behind | Ahead | Unique patch-ids | Files vs base | Outcome                                      |
| --: | --------------------------------------- | -----: | ----: | ---------------: | ------------: | -------------------------------------------- |
|   1 | `feat/ios-ui-vnext-translation`         |   2042 |    31 |               31 |            36 | merged (content superseded → main kept)      |
|   2 | `feat/web-vnext-product`                |    214 |     7 |                1 |             7 | merged (content superseded → main kept)      |
|   3 | `feat/android-gpu-globe-r12`            |   1931 |     6 |                6 |             6 | merged (content superseded → main kept)      |
|   4 | `test/visual-baseline`                  |   2253 |     5 |                4 |             1 | merged (intent already in main)              |
|   5 | `ci/contract-validators`                |   2255 |     1 |                0 |             1 | merged (patch already upstream)              |
|   6 | `test/wechat-e2e`                       |   2261 |     1 |                0 |             2 | merged (patch already upstream)              |
|   7 | `docs/scope-and-ios-issue`              |   2256 |     1 |                0 |             1 | merged (line already in main)                |
|   8 | `closure/ios-xcuitest`                  |   2311 |     0 |                0 |             0 | already an ancestor of `main`                |
|   9 | `engineering/baseline-v1`               |   2553 |     0 |                0 |             0 | already an ancestor                          |
|  10 | `feat/android-production-release`       |   2403 |     0 |                0 |             0 | already an ancestor                          |
|  11 | `feat/android-ui-vnext-translation`     |    214 |     0 |                0 |             0 | already an ancestor                          |
|  12 | `feat/global-quality-v0.1.0`            |   2393 |     0 |                0 |             0 | already an ancestor                          |
|  13 | `feat/mvp02-global-source`              |   2567 |     0 |                0 |             0 | already an ancestor                          |
|  14 | `feat/mvp03-living-graph`               |   2411 |     0 |                0 |             0 | already an ancestor                          |
|  15 | `feat/pdig-ui-vnext`                    |   2230 |     0 |                0 |             0 | already an ancestor                          |
|  16 | `feat/pdig-uiux-refinement`             |   2274 |     0 |                0 |             0 | already an ancestor                          |
|  17 | `feat/pdig-v0.3.0`                      |   2334 |     0 |                0 |             0 | already an ancestor                          |
|  18 | `feat/product-v0.2.0-usability`         |   2373 |     0 |                0 |             0 | already an ancestor                          |
|  19 | `feat/web-living-infrastructure-vnext`  |      1 |     0 |                0 |             0 | already an ancestor (PR #10/#11/#12)         |
|  20 | `feat/web-vnext`                        |   2261 |     0 |                0 |             0 | already an ancestor                          |
|  21 | `fix/tablet-capture-swipe`              |    145 |     0 |                0 |             0 | already an ancestor                          |
|  22 | `merge/main-into-android`               |    152 |     0 |                0 |             0 | already an ancestor                          |
|  23 | `master`                                |   2574 |     0 |                0 |             0 | already an ancestor (main's ancestor branch) |
|  24 | `release/product-v0.1.0`                |   2393 |     0 |                0 |             0 | already an ancestor                          |
|  25 | `release/product-v0.1.1`                |   2385 |     0 |                0 |             0 | already an ancestor                          |
|  26 | `release/product-v0.2.0`                |   2373 |     0 |                0 |             0 | already an ancestor                          |
|  27 | `release/product-v0.3.1`                |   2296 |     0 |                0 |             0 | already an ancestor                          |
|  28 | `test/multiclient-runtime-visual-sweep` |   2364 |     0 |                0 |             0 | already an ancestor                          |
|  29 | `gh-pages`                              |   2592 |     9 |                9 |           n/a | **not merged** — see §4                      |

After this round **28 of 29 branches are reachable from `main`** (`git branch -r --merged origin/main`
lists them). Only `gh-pages` stays outside, by design and by evidence.

## 3. What each of the 7 merges actually changed

Every one of them produced **tree delta = 0** (`git diff --name-only HEAD^1 HEAD` empty), i.e. `main`'s
content is byte-identical before and after. What was resolved:

### 3.1 `ci/contract-validators` (1 commit, patch already upstream)

`main`'s `.github/workflows/ci.yml` already runs the four contract validators
(`validate-identity-anchor-profile-contract`, `validate-maintenance-profile-contract`,
`validate-region-fact-contract`, `validate-canonical-v4-expansion-plan`). Merge was clean (auto-merged
identical hunks), no conflict, no delta.

### 3.2 `docs/scope-and-ios-issue` (1 commit)

Conflict in `WORK_STATUS.md` (main is 928 lines ahead). `main` already contains the branch's exact line
(`当前产品范围（2026-11-04 确认）：Android + Web` + issue #4). Resolved by keeping `main`; the branch
side of the conflict hunk was empty.

### 3.3 `test/wechat-e2e` (1 commit, patch already upstream)

`main`'s `web/tests/e2e/import-findings.spec.ts` already has `E2E-22 Import（微信账单）` and
`import-helpers.ts` already exports `wechatBill`. Clean merge, no delta.

### 3.4 `test/visual-baseline` (5 commits, 4 unique patch-ids)

Only file against the merge base: `.github/workflows/web-vnext.yml`. Conflict because `main`'s workflow
has since grown (states / region / privacy / a11y steps). Kept `main`; verified the branch's intent is
present: `VISUAL_REGRESSION: '1'`, two `if: always()` evidence steps, `web/artifacts/test-results/**` in
the upload path.

### 3.5 `feat/web-vnext-product` (7 commits, 1 unique patch-id)

Adds a **hand-written vanilla shell** (`website/app/app.js`, `app.css`, `smoke.mjs`) plus an early
`web-vnext.yml`, and rewrites `website/index.html` / `website/product/pdig/index.html`.
The two website pages already match `main` (auto-merged, no change). Kept `main` for
`website/app/index.html` (it is the Vite build output), dropped the three shell files and kept `main`'s
6-job workflow. Deleting the shell is what prevents `publish-web` from shipping a stale app.

### 3.6 `feat/android-gpu-globe-r12` (6 commits)

Modifies `R9NowScreen.kt` / `R9InfrastructureScreen.kt` / `ui_vnext_pixel_capture.py` and adds
`R12NativeEarth.kt`. `main` renders the world through `R17FramelessWorldHero` + `R13WorldExperience`
and ships `globe/R15GpuEarth.kt` + `R15WorldScene.kt` + `R16RegionLabelLayout.kt`; `R12NativeEarth` is
referenced nowhere on `main`. Kept `main` for the screens and the capture script, dropped the prototype
file, kept `main`'s Android workflows (the branch only added itself to trigger lists and changed the
preview concurrency group).

### 3.7 `feat/ios-ui-vnext-translation` (31 commits, 19 conflicting files)

`main`'s iOS UI is newer: it contains `UIVNext/VNextProductionReadModel.swift` (423 lines) and the
post-R12 screens, while the branch is the 2026-10-08 translation surface. Kept `main` for all 19
conflicts and for `ios.yml` / `ios-runtime-visual.yml` (macOS-15 arm64 runner change), and dropped the
11 branch-only files (`InfrastructureHubView`, `InfrastructureSupportViews`, `RecordsSearchSourcesViews`,
`VEarthTextureRenderer`, `VNextPreferencesStore`, `VNextModelTests`, `PDIGUIVNextUITests`, 3 Earth PNGs
≈4.5 MB, and `docs/ui-vnext/ios/IOS_UI_VNEXT_DESIGN_COMPLETION.md`, which documents a state that is no
longer current).

No iOS build was run for this merge (no macOS on this host); `IOS_BUILD` stays **NOT_RUN**.

## 4. Why `gh-pages` is the one exception

- `git merge-base origin/main origin/gh-pages` → **no merge base**: it is an unrelated root history
  (the Pages output), not a development line.
- Merging it would require `--allow-unrelated-histories` and would try to materialise the entire built
  site (9 deployment commits, thousands of files) at the repository root.
- `gh-pages` is written by `.github/workflows/publish-web.yml` from `website/app` on every `main` push;
  merging it back would fight the publisher and could not be "verified" by any product gate.

It stays outside `main`. If a history marker is ever wanted, it must be an explicit
`git merge -s ours --allow-unrelated-histories` decision — not done here, because the standing project
rule is "gh-pages 永不合并进 main".

## 5. Verification

| Check                                         | Result                                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Integration branch tree vs `origin/main` tree | **identical** (`614092fc0c6d9bc8d7635bf0e887fc4d05932cef`)                                             |
| Tree delta of each of the 7 merges            | **0 files**                                                                                            |
| `git branch -r --merged origin/main`          | **22 before the PR → 29 after** (all but `gh-pages`)                                                   |
| Content regression risk                       | none by construction: the integration tree equals the tree whose CI was green at `96b8152b`/`8d4c1083` |
| Required CI before merging the integration PR | `core check`, `web typecheck/build`, `chromium e2e` (see PR)                                           |

Because the tree is byte-identical, no product behaviour changed in this round; the merges are
**history/topology only**, deliberately, instead of resurrecting superseded code.
