#!/usr/bin/env node
// 契约 spec/sync/webdav-v1.md §10：WebDAV 同步路径不得有任何日志输出。
//
// 原因很具体：这条路径上同时存在口令、完整 URL、用户名与密文摘要，只要有 Log/println，
// 迟早有人把其中一项拼进去。与其事后审查日志，不如让"根本没有日志调用"变成门禁。

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

const FILES = [
  'android/app/src/main/kotlin/com/pdig/app/data/WebDavBackupClient.kt',
  'android/app/src/main/kotlin/com/pdig/app/data/WebDavSyncCoordinator.kt',
  'android/app/src/main/kotlin/com/pdig/app/data/WebDavSyncStateStore.kt',
  'android/app/src/main/kotlin/com/pdig/app/security/WebDavCredentialStore.kt',
  'android/app/src/main/kotlin/com/pdig/app/security/PasswordEnvelope.kt',
]

const FORBIDDEN = [
  { pattern: /android\.util\.Log/, reason: 'android.util.Log is not allowed on the sync path' },
  { pattern: /\bprintln\(/, reason: 'println is not allowed on the sync path' },
  { pattern: /\bSystem\.(out|err)\b/, reason: 'System.out/err is not allowed on the sync path' },
  { pattern: /printStackTrace/, reason: 'printStackTrace is not allowed on the sync path' },
]

let failed = false

for (const rel of FILES) {
  let text
  try {
    text = readFileSync(resolve(ROOT, rel), 'utf8')
  } catch {
    console.error(`FAIL ${rel}: file missing (gate list must match reality)`)
    failed = true
    continue
  }
  for (const { pattern, reason } of FORBIDDEN) {
    if (pattern.test(text)) {
      console.error(`FAIL ${rel}: ${reason}`)
      failed = true
    }
  }
}

if (failed) {
  process.exit(1)
}

console.log(`SYNC_LOGGING_GATE=PASS (${FILES.length} files, 0 logging calls)`)
