# History slim 2026-12-06 — ref & tag rewrite map

Companion note to the previous, smaller rewrite (that earlier map was itself superseded and is gone; see git history). This rewrite removed blobs, not semantics: both branch trees are byte-identical before and after.

## What was stripped from all history

| Path                                                                                                                                                                                                                                                                                                                       | Why                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `artifacts/runtime-evidence/**`                                                                                                                                                                                                                                                                                            | 616 MB of committed local screenshot/log snapshots (CI publishes its own artifacts) |
| `website/ios-review/**`, `website/human-review/**`                                                                                                                                                                                                                                                                         | 22.8 MB of review pages; removed from the published site by `publish-web`           |
| `docs/release-evidence/**`                                                                                                                                                                                                                                                                                                 | 3 MB download-smoke screenshots                                                     |
| `docs/ui-vnext/**`                                                                                                                                                                                                                                                                                                         | 50 round reports / screenshot lists / galleries                                     |
| `ZCODE_*`, `WORKBUDDY_*`, `START_HERE.md`, `START_MVP02.md`, `START_MVP03_FINAL_FREEZE.md`, `TONIGHT_RUNBOOK.md`, `LOCAL_AGENT_HANDOFF.md`, `AGENT_PLATFORM_HANDOFF_AUDIT.md`, `CODEBUDDY.md`, `.codebuddy/**`, `ZCode GLM-5.3-Flash｜个人数字依赖图 MVP 总 GOAL.md`, `PDIG_Android_R48-R51_LocalAgent_GOAL_2026-10-11.md` | agent-session onboarding prompts (see PRs #14/#15)                                  |
| `ANDROID_UI_VNEXT_R*_SOURCE_REPORT.md`, `ANDROID_UI_VNEXT_R46_REFERENCE_REALITY_AUDIT.md`                                                                                                                                                                                                                                  | per-round Android working reports                                                   |
| `LOCAL_FINAL_REPORT.md`, `PDIG_R35_CANONICAL_EXPANSION_EXECUTION_REPORT.md`, `VERIFICATION_ANDROID_WEB_2026-09-19.md`                                                                                                                                                                                                      | one-off round reports                                                               |

## Branches

| Branch     | Old tip    | New tip    | Tree before | Tree after              |
| ---------- | ---------- | ---------- | ----------- | ----------------------- |
| `main`     | `42b30c64` | `3d1cc0d4` | `3e8c74e6…` | `3e8c74e6…` (identical) |
| `gh-pages` | `56696a19` | `f0f05813` | `e6a76a97…` | `e6a76a97…` (identical) |

Size: mirror pack **578.98 MiB → 60.98 MiB**; GitHub-reported size updates only after the server garbage-collects (the old PR refs `refs/pull/*` keep some objects until GitHub support clears them).

## Tags (197, all rewritten)

| Old commit     | New commit     | Tag                                             |
| -------------- | -------------- | ----------------------------------------------- |
| `fe67da35d7e6` | `46c0f22e8227` | `android-ui-vnext-cutover-candidate-7aaa612`    |
| `2a07c4e43ca7` | `4ad666fdc683` | `android-ui-vnext-human-review-a3d08e63`        |
| `2ee6892f5b19` | `51322b449fb8` | `android-ui-vnext-postfreeze-candidate-2ee6892` |
| `00c746f67d70` | `e6dbdd8202b3` | `android-ui-vnext-preview-00c746f`              |
| `00c9d2907835` | `96d245179195` | `android-ui-vnext-preview-00c9d29`              |
| `0127351b7a0e` | `9bfaef8224ce` | `android-ui-vnext-preview-0127351`              |
| `01a6ce3a0cfb` | `576dcd2b54e8` | `android-ui-vnext-preview-01a6ce3`              |
| `043696ff8181` | `82d53baf5a58` | `android-ui-vnext-preview-043696f`              |
| `05552110f338` | `063111e5689b` | `android-ui-vnext-preview-0555211`              |
| `093390d60244` | `48ece52239c9` | `android-ui-vnext-preview-093390d`              |
| `0baff1378592` | `3008f803d45b` | `android-ui-vnext-preview-0baff13`              |
| `0c22ba34aa4e` | `52a7264dc923` | `android-ui-vnext-preview-0c22ba3`              |
| `0dd5c5c23109` | `26f8c2764c69` | `android-ui-vnext-preview-0dd5c5c`              |
| `10614ba676e2` | `c45b9f35d33b` | `android-ui-vnext-preview-10614ba`              |
| `1267c855cb3b` | `988931d22c53` | `android-ui-vnext-preview-1267c85`              |
| `1279f1ec10c1` | `942f2083de89` | `android-ui-vnext-preview-1279f1e`              |
| `15264e5a2146` | `e2730c3b0349` | `android-ui-vnext-preview-15264e5`              |
| `165cd17b8c9f` | `9b3e15140a6c` | `android-ui-vnext-preview-165cd17`              |
| `16a5a3921c80` | `692ac71ce49a` | `android-ui-vnext-preview-16a5a39`              |
| `16fc54a79ec8` | `3ab58de4ae44` | `android-ui-vnext-preview-16fc54a`              |
| `17a555403719` | `63cb9dc113c8` | `android-ui-vnext-preview-17a5554`              |
| `17ffdb26ddef` | `39cecaf813c2` | `android-ui-vnext-preview-17ffdb2`              |
| `193dca014726` | `df857edd93ea` | `android-ui-vnext-preview-193dca0`              |
| `1a6a7c6f5a4e` | `ef08c8310602` | `android-ui-vnext-preview-1a6a7c6`              |
| `1d49be5e56a6` | `7806ccdfbb38` | `android-ui-vnext-preview-1d49be5`              |
| `1e023fd691e9` | `e61f1ccb1cac` | `android-ui-vnext-preview-1e023fd`              |
| `1e65f53b9bd6` | `5ed0ba1ef626` | `android-ui-vnext-preview-1e65f53`              |
| `1ebebd524db0` | `fd11f93a7f2a` | `android-ui-vnext-preview-1ebebd5`              |
| `1ed1ea95d14b` | `b9cab8f2773f` | `android-ui-vnext-preview-1ed1ea9`              |
| `1fc349bc1ede` | `45a7972451c2` | `android-ui-vnext-preview-1fc349b`              |
| `2191f22ce33c` | `14534b1c7598` | `android-ui-vnext-preview-2191f22`              |
| `226e8468fa08` | `0e0ba46b48a6` | `android-ui-vnext-preview-226e846`              |
| `245dfab539ed` | `f108ee4c9421` | `android-ui-vnext-preview-245dfab`              |
| `25dddd92159b` | `a60e7312928e` | `android-ui-vnext-preview-25dddd9`              |
| `2697608dd26f` | `2f332fc1742d` | `android-ui-vnext-preview-2697608`              |
| `27168482e947` | `9c5ee7649fcf` | `android-ui-vnext-preview-2716848`              |
| `29a0f8dba819` | `01734f99f370` | `android-ui-vnext-preview-29a0f8d`              |
| `2a0f02c9587c` | `af79964610ca` | `android-ui-vnext-preview-2a0f02c`              |
| `2a770243f1ab` | `c331f461be80` | `android-ui-vnext-preview-2a77024`              |
| `2e81a3a0d7d6` | `383cf937c2c5` | `android-ui-vnext-preview-2e81a3a`              |
| `2e9bf59e8c78` | `fefdae6e6278` | `android-ui-vnext-preview-2e9bf59`              |
| `2ee9803c9212` | `287e60bb7194` | `android-ui-vnext-preview-2ee9803`              |
| `302a65d6780b` | `4f30a0c8de09` | `android-ui-vnext-preview-302a65d`              |
| `31f31304986a` | `88a44434d50e` | `android-ui-vnext-preview-31f3130`              |
| `32541cc0c98e` | `fa5fedb445f5` | `android-ui-vnext-preview-32541cc`              |
| `3257244bcd1e` | `79bedb011126` | `android-ui-vnext-preview-3257244`              |
| `37a73441dd69` | `5e639b125322` | `android-ui-vnext-preview-37a7344`              |
| `3879eaf96b8c` | `40eaf2a8ca09` | `android-ui-vnext-preview-3879eaf`              |
| `38a5cf981433` | `44da53f93b9c` | `android-ui-vnext-preview-38a5cf9`              |
| `3e642b4fe8eb` | `c959d3e07e37` | `android-ui-vnext-preview-3e642b4`              |
| `41270810d83d` | `e23d00311d39` | `android-ui-vnext-preview-4127081`              |
| `41d32bbe505e` | `76aa9182db47` | `android-ui-vnext-preview-41d32bb`              |
| `42c626fa8b32` | `61e605bf300f` | `android-ui-vnext-preview-42c626f`              |
| `4357c1cfd479` | `7aae09d574db` | `android-ui-vnext-preview-4357c1c`              |
| `44f7c105db1e` | `2cee9ed93854` | `android-ui-vnext-preview-44f7c10`              |
| `49adef0aa647` | `dc415b3be54f` | `android-ui-vnext-preview-49adef0`              |
| `4a9669ef6024` | `fef7ee452e28` | `android-ui-vnext-preview-4a9669e`              |
| `4c8e20b076f7` | `ec11c1ce5689` | `android-ui-vnext-preview-4c8e20b`              |
| `4ef48e0974b9` | `49a8e95f5565` | `android-ui-vnext-preview-4ef48e0`              |
| `510d2128939f` | `6963c19a8641` | `android-ui-vnext-preview-510d212`              |
| `51b546cc8556` | `b0c85a9de63d` | `android-ui-vnext-preview-51b546c`              |
| `5294275d69f8` | `dee3fa8055d7` | `android-ui-vnext-preview-5294275`              |
| `542ef4d1af47` | `329f5dc79175` | `android-ui-vnext-preview-542ef4d`              |
| `5467a47990e6` | `4f45ff109856` | `android-ui-vnext-preview-5467a47`              |
| `562d83f44733` | `03ebb13a61a7` | `android-ui-vnext-preview-562d83f`              |
| `5a0918546461` | `70d4a5398abc` | `android-ui-vnext-preview-5a09185`              |
| `5c271a99a48f` | `4c1faf71c359` | `android-ui-vnext-preview-5c271a9`              |
| `5ddd5582626f` | `10601f7c6c58` | `android-ui-vnext-preview-5ddd558`              |
| `5df24447f80f` | `836f8bf4de0d` | `android-ui-vnext-preview-5df2444`              |
| `5ed50bbe3255` | `da4c4a4374b7` | `android-ui-vnext-preview-5ed50bb`              |
| `615a2ce636b6` | `43896c27da82` | `android-ui-vnext-preview-615a2ce`              |
| `640dade598b8` | `fedc807f9249` | `android-ui-vnext-preview-640dade`              |
| `64d318015688` | `9fcdf38fc723` | `android-ui-vnext-preview-64d3180`              |
| `65c8869698e4` | `4b5c16e022aa` | `android-ui-vnext-preview-65c8869`              |
| `665871f9552c` | `d110b29fe019` | `android-ui-vnext-preview-665871f`              |
| `67b7d382eb28` | `e9cf4adee49a` | `android-ui-vnext-preview-67b7d38`              |
| `6a2098c2425c` | `9e7c2628683b` | `android-ui-vnext-preview-6a2098c`              |
| `6b5802351de0` | `ee397374524c` | `android-ui-vnext-preview-6b58023`              |
| `6b823fb6b5d7` | `88543ebc4617` | `android-ui-vnext-preview-6b823fb`              |
| `6c2308d35681` | `ffefa05076a0` | `android-ui-vnext-preview-6c2308d`              |
| `6d41788a3bc0` | `eaa428a84135` | `android-ui-vnext-preview-6d41788`              |
| `6ecd12b113cc` | `f15f61f3e3cd` | `android-ui-vnext-preview-6ecd12b`              |
| `6eff7b6cdf48` | `23aac50c8f0e` | `android-ui-vnext-preview-6eff7b6`              |
| `71da503e5361` | `7046f01afa6d` | `android-ui-vnext-preview-71da503`              |
| `722480239a06` | `1c198d644f8e` | `android-ui-vnext-preview-7224802`              |
| `72e43427b8e1` | `933bd2c21f5c` | `android-ui-vnext-preview-72e4342`              |
| `73fdd9da2dd7` | `ca42b13fe35c` | `android-ui-vnext-preview-73fdd9d`              |
| `762d074283f7` | `fb4c0b3e1b91` | `android-ui-vnext-preview-762d074`              |
| `7993f29d4daf` | `11956092de74` | `android-ui-vnext-preview-7993f29`              |
| `7a743f567275` | `4c2320bc57da` | `android-ui-vnext-preview-7a743f5`              |
| `7aaa612c6a6d` | `1897f673c402` | `android-ui-vnext-preview-7aaa612`              |
| `7bfb77b60bc7` | `0bff6fbc3b33` | `android-ui-vnext-preview-7bfb77b`              |
| `7c4163ca30b9` | `77f0cc71479b` | `android-ui-vnext-preview-7c4163c`              |
| `7d52dae209ad` | `87feaf2abeec` | `android-ui-vnext-preview-7d52dae`              |
| `7edd305d8397` | `7875950d0c47` | `android-ui-vnext-preview-7edd305`              |
| `85f9b4609d78` | `f3f2a16fa4a5` | `android-ui-vnext-preview-85f9b46`              |
| `86c482e4ef0f` | `b38b7595ee09` | `android-ui-vnext-preview-86c482e`              |
| `897babc271af` | `3e8a6706010b` | `android-ui-vnext-preview-897babc`              |
| `8ad1e1a64464` | `2ad37483cc22` | `android-ui-vnext-preview-8ad1e1a`              |
| `8f6742d76065` | `b8fb9f9eae35` | `android-ui-vnext-preview-8f6742d`              |
| `8fef80307c86` | `ee2373354133` | `android-ui-vnext-preview-8fef803`              |
| `90c7f368b2ee` | `993ebd2767f0` | `android-ui-vnext-preview-90c7f36`              |
| `90e29e64c00f` | `851b37fc8776` | `android-ui-vnext-preview-90e29e6`              |
| `9150a1f86dbb` | `2bd1d9d4e61e` | `android-ui-vnext-preview-9150a1f`              |
| `91cd7fca30c8` | `0a26e6a5b68b` | `android-ui-vnext-preview-91cd7fc`              |
| `920f32da3fc2` | `45c114d6eaf3` | `android-ui-vnext-preview-920f32d`              |
| `9426e362d5b6` | `4ede13e0b5e2` | `android-ui-vnext-preview-9426e36`              |
| `9500bb832aad` | `82f8bca72400` | `android-ui-vnext-preview-9500bb8`              |
| `952255fcea80` | `32eb585f0b15` | `android-ui-vnext-preview-952255f`              |
| `95d856554e7c` | `dacd78726563` | `android-ui-vnext-preview-95d8565`              |
| `9759a93720eb` | `3b1215be4049` | `android-ui-vnext-preview-9759a93`              |
| `984e1e004486` | `7ba5ad43fae7` | `android-ui-vnext-preview-984e1e0`              |
| `997075b7e658` | `00d2507c97e5` | `android-ui-vnext-preview-997075b`              |
| `9a82d165889b` | `73e1c0ab5d80` | `android-ui-vnext-preview-9a82d16`              |
| `9b7cafd94bf6` | `51322b449fb8` | `android-ui-vnext-preview-9b7cafd`              |
| `9bad55cb4f9f` | `f9815feb1a43` | `android-ui-vnext-preview-9bad55c`              |
| `9f5ad541ebc8` | `bf54b51bc432` | `android-ui-vnext-preview-9f5ad54`              |
| `a1752d4b1447` | `c7dda5e95e89` | `android-ui-vnext-preview-a1752d4`              |
| `a1ee036fab89` | `de75e07c6992` | `android-ui-vnext-preview-a1ee036`              |
| `a35b84807989` | `8bc9d0604e6a` | `android-ui-vnext-preview-a35b848`              |
| `a3a385e2bdf0` | `7e51c7e1c7f6` | `android-ui-vnext-preview-a3a385e`              |
| `a6f61b00324e` | `8345e35ed1f2` | `android-ui-vnext-preview-a6f61b0`              |
| `a70ac685eb9a` | `c8b49814878c` | `android-ui-vnext-preview-a70ac68`              |
| `a7eff89db3d9` | `57e58ca0b083` | `android-ui-vnext-preview-a7eff89`              |
| `abf0455e06e4` | `4f57738b7564` | `android-ui-vnext-preview-abf0455`              |
| `acb7aeb42c16` | `7380b3144183` | `android-ui-vnext-preview-acb7aeb`              |
| `ae5b6e22666d` | `bb7145b6f658` | `android-ui-vnext-preview-ae5b6e2`              |
| `aeb951237290` | `d00f8f617f95` | `android-ui-vnext-preview-aeb9512`              |
| `b0e752f25cce` | `e039a6f8ff32` | `android-ui-vnext-preview-b0e752f`              |
| `b2513f9e3c7b` | `ad2b27f0e2c7` | `android-ui-vnext-preview-b2513f9`              |
| `b400dd9419a6` | `2fb4bc3c7cf1` | `android-ui-vnext-preview-b400dd9`              |
| `b4353f11e89a` | `8764efa9bda1` | `android-ui-vnext-preview-b4353f1`              |
| `b4b0f95740c3` | `b06e09f6d29a` | `android-ui-vnext-preview-b4b0f95`              |
| `b54f4f78be3e` | `a15446c1103a` | `android-ui-vnext-preview-b54f4f7`              |
| `b7dcbc896684` | `e7c5aaafc8de` | `android-ui-vnext-preview-b7dcbc8`              |
| `b85c7a579939` | `efeecfabc500` | `android-ui-vnext-preview-b85c7a5`              |
| `b8f3b67d5a9f` | `92329c0ab18e` | `android-ui-vnext-preview-b8f3b67`              |
| `b92671ef9081` | `08fcf6f888a1` | `android-ui-vnext-preview-b92671e`              |
| `bc39a2f2499f` | `9e2199797709` | `android-ui-vnext-preview-bc39a2f`              |
| `bcbb6f3159d3` | `3aefedc3f762` | `android-ui-vnext-preview-bcbb6f3`              |
| `bd800e75b636` | `44af16e57706` | `android-ui-vnext-preview-bd800e7`              |
| `c035ce9a477d` | `f5df5f2c55a3` | `android-ui-vnext-preview-c035ce9`              |
| `c074bed0c9ab` | `0480874a0793` | `android-ui-vnext-preview-c074bed`              |
| `c165453f94d0` | `4eacac70532a` | `android-ui-vnext-preview-c165453`              |
| `c1f3992fc917` | `be32f513d4a7` | `android-ui-vnext-preview-c1f3992`              |
| `c40d96bde3f0` | `3823b6df2c59` | `android-ui-vnext-preview-c40d96b`              |
| `c78b6611e4ec` | `b23b1f7430c4` | `android-ui-vnext-preview-c78b661`              |
| `c7f2512a1344` | `a2048481ec8e` | `android-ui-vnext-preview-c7f2512`              |
| `c850eecf1479` | `42386014910b` | `android-ui-vnext-preview-c850eec`              |
| `c8cdf72d61c0` | `1e3736dccdbe` | `android-ui-vnext-preview-c8cdf72`              |
| `c9dcfc936192` | `491916bb4263` | `android-ui-vnext-preview-c9dcfc9`              |
| `ca499a73baf2` | `86da330165b2` | `android-ui-vnext-preview-ca499a7`              |
| `cc01a4711f60` | `fc65a4b66a96` | `android-ui-vnext-preview-cc01a47`              |
| `cc057023ca81` | `d8c771e889ca` | `android-ui-vnext-preview-cc05702`              |
| `ccfc09730a64` | `3e12a9377f41` | `android-ui-vnext-preview-ccfc097`              |
| `cdbf2f25d41b` | `8197aea145c1` | `android-ui-vnext-preview-cdbf2f2`              |
| `d1bc2cd92584` | `b6ee49147cbd` | `android-ui-vnext-preview-d1bc2cd`              |
| `d4ac48be44db` | `32a11ce66bb5` | `android-ui-vnext-preview-d4ac48b`              |
| `d5985bb97d77` | `deab76c63e1c` | `android-ui-vnext-preview-d5985bb`              |
| `d68364659b51` | `db08b9c10a0c` | `android-ui-vnext-preview-d683646`              |
| `d9bedf410813` | `5985c657e969` | `android-ui-vnext-preview-d9bedf4`              |
| `e0e71f9ca240` | `0efbe01d153e` | `android-ui-vnext-preview-e0e71f9`              |
| `e0ef4830709a` | `98872bb1f6fb` | `android-ui-vnext-preview-e0ef483`              |
| `e15f98b52563` | `abc96137a7f7` | `android-ui-vnext-preview-e15f98b`              |
| `e1c2e17a7de5` | `c84d85080130` | `android-ui-vnext-preview-e1c2e17`              |
| `e202a34966f9` | `c1178970ad3e` | `android-ui-vnext-preview-e202a34`              |
| `e235917466b8` | `8b0b2aa6289e` | `android-ui-vnext-preview-e235917`              |
| `e2e7e6dbe988` | `b80ae7caea7e` | `android-ui-vnext-preview-e2e7e6d`              |
| `e5cdbe0336c8` | `0aa52914fb45` | `android-ui-vnext-preview-e5cdbe0`              |
| `e68948d54a21` | `2e8621f6f7c1` | `android-ui-vnext-preview-e68948d`              |
| `e7a19050a7e5` | `185df7324f0f` | `android-ui-vnext-preview-e7a1905`              |
| `e81adc255bd0` | `809ac2cf01df` | `android-ui-vnext-preview-e81adc2`              |
| `e9abf7b9daeb` | `59f878890b7a` | `android-ui-vnext-preview-e9abf7b`              |
| `ea2203c14b9a` | `0e667ebcdc26` | `android-ui-vnext-preview-ea2203c`              |
| `ed14889e13e3` | `89e87a8fc54b` | `android-ui-vnext-preview-ed14889`              |
| `edc8b2f2089c` | `3ff3fe2130db` | `android-ui-vnext-preview-edc8b2f`              |
| `ef7d7bcb28a0` | `25433bee0189` | `android-ui-vnext-preview-ef7d7bc`              |
| `f24f1197a83f` | `a59e1358d39a` | `android-ui-vnext-preview-f24f119`              |
| `f48bea8d9fc0` | `5cd34c3566ad` | `android-ui-vnext-preview-f48bea8`              |
| `f58228e09ff5` | `5f42e14f8714` | `android-ui-vnext-preview-f58228e`              |
| `f88aae1a91ad` | `b89bf084241d` | `android-ui-vnext-preview-f88aae1`              |
| `f8dd58969a01` | `374132044263` | `android-ui-vnext-preview-f8dd589`              |
| `f98eff0bc2b4` | `589a5cbd3ab2` | `android-ui-vnext-preview-f98eff0`              |
| `fc9c358b9d0e` | `ff93cdfdfa6d` | `android-ui-vnext-preview-fc9c358`              |
| `fdfa86c00280` | `d82905a5e233` | `android-ui-vnext-preview-fdfa86c`              |
| `fe60a62245db` | `4807f4800138` | `android-ui-vnext-preview-fe60a62`              |
| `ffd7766f5c99` | `d6df6c3d3461` | `android-ui-vnext-preview-ffd7766`              |
| `6350c588c7e3` | `0d4489b28da2` | `product-v0.1.0`                                |
| `ca30112d72fb` | `b41fc049b2d5` | `product-v0.1.1`                                |
| `a495c0857fd9` | `5cefd66b11db` | `product-v0.1.2`                                |
| `ff69a3e07a98` | `d879b5ad64f6` | `product-v0.2.0`                                |
| `be3bc81720e6` | `c7440f79d2a5` | `product-v0.3.0`                                |
| `8805486f02ad` | `947d13b1d4a1` | `product-v0.3.1`                                |
| `9e28aa1504ec` | `0239b72a6f59` | `v0.2.0-mvp02`                                  |
| `05f9887ed994` | `8586b3211286` | `v0.3.0-android-canonical-freeze`               |
| `714d52ee47d5` | `5daacdbd0f62` | `v0.3.0-mvp03`                                  |
| `7bc0ed323ea8` | `67c3a45276a2` | `v0.3.0-uniapp-reference`                       |

Old commits remain only in local reflogs / `refs/pull/*`; every tag now points at the rewritten equivalent with the same tagger and message.
