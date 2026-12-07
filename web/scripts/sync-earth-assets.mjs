#!/usr/bin/env node
/**
 * 把仓库内已在 ASSET_MANIFEST 登记的地球纹理同步到 Web 的公开目录。
 *
 * 为什么复制而不是直接引用 spec/：
 * - Vite 只能从 project root 内提供静态资源；spec/ 在 web/ 之外；
 * - 纹理必须离线可用、可被 Service Worker 缓存、且不经过任何远端请求；
 * - 复制前逐字节比对 sha256，一旦资产被替换或损坏，构建直接失败（licence/hash gate）。
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const WEB_ROOT = resolve(HERE, '..')
const REPO_ROOT = resolve(WEB_ROOT, '..')
const MANIFEST_PATH = join(REPO_ROOT, 'spec', 'ui-vnext', 'assets', 'ASSET_MANIFEST.json')
const TARGET_DIR = join(WEB_ROOT, 'public', 'earth')

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
const COPIED_TYPES = new Set(['texture-equirect-rgb', 'texture-globe-baked'])
const entries = (manifest.assets ?? []).filter((asset) => COPIED_TYPES.has(asset?.type))

if (entries.length === 0) {
  console.error('[earth-assets] FAIL: no equirectangular textures found in ASSET_MANIFEST.json')
  process.exit(1)
}

mkdirSync(TARGET_DIR, { recursive: true })

let copied = 0
for (const entry of entries) {
  const source = join(REPO_ROOT, entry.file)
  if (!existsSync(source)) {
    console.error(`[earth-assets] FAIL: manifest file is missing: ${entry.file}`)
    process.exit(1)
  }
  const bytes = readFileSync(source)
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (entry.sha256 && digest !== entry.sha256) {
    console.error(
      `[earth-assets] FAIL: sha256 mismatch for ${entry.file}\n  manifest ${entry.sha256}\n  actual   ${digest}`,
    )
    process.exit(1)
  }
  const target = join(TARGET_DIR, `${entry.id}.png`)
  copyFileSync(source, target)
  copied += 1
  console.log(
    `[earth-assets] ok ${entry.id} ${statSync(target).size} B ${entry.resolution ?? ''}`.trim(),
  )
}

writeFileSync(
  join(TARGET_DIR, 'MANIFEST.json'),
  `${JSON.stringify(
    {
      generatedFrom: 'spec/ui-vnext/assets/ASSET_MANIFEST.json',
      manifestVersion: manifest.specVersion ?? null,
      license: entries[0]?.license ?? null,
      textures: entries.map((entry) => ({
        id: entry.id,
        file: `earth/${entry.id}.png`,
        sha256: entry.sha256,
        resolution: entry.resolution,
        usage: entry.usage,
      })),
    },
    null,
    2,
  )}\n`,
  'utf8',
)

console.log(`[earth-assets] ${copied} texture(s) → web/public/earth`)
