// build-root.mjs 的行为测试（node --test tools/harmony/build-root.test.mjs）。
//
// 这是「构建器与读取器共用同一根目录」的回归护栏：2026-12-25 的假 PASS
// 就是两个脚本各自解析根目录造成的（读到了旧结果文件）。
import test from 'node:test'
import assert from 'node:assert/strict'
import { posix } from 'node:path'
import { homedir } from 'node:os'
import { isAsciiPath, resolveHarmonyBuildRoot } from './build-root.mjs'

function withOverride(value, fn) {
  const prev = process.env.PDIG_HARMONY_BUILD_ROOT
  if (value === undefined) delete process.env.PDIG_HARMONY_BUILD_ROOT
  else process.env.PDIG_HARMONY_BUILD_ROOT = value
  try {
    fn()
  } finally {
    if (prev === undefined) delete process.env.PDIG_HARMONY_BUILD_ROOT
    else process.env.PDIG_HARMONY_BUILD_ROOT = prev
  }
}

test('PDIG_HARMONY_BUILD_ROOT 覆盖优先，且统一为正斜杠', () => {
  withOverride('D:\\builds\\harmony', () => {
    assert.equal(resolveHarmonyBuildRoot('/any/repo'), 'D:/builds/harmony')
  })
})

test('纯 ASCII 仓库路径 → 仓库内 pdig-harmony-build', () => {
  withOverride(undefined, () => {
    assert.equal(resolveHarmonyBuildRoot('E:\\AI\\PDIG'), 'E:/AI/PDIG/pdig-harmony-build')
    assert.equal(resolveHarmonyBuildRoot('/home/runner/work/PDIG'), '/home/runner/work/PDIG/pdig-harmony-build')
  })
})

test('非 ASCII 仓库路径 → 回退用户主目录（hvigor 拒绝非 ASCII 工程路径）', () => {
  withOverride(undefined, () => {
    const expected = posix.join(homedir().replace(/\\/g, '/'), 'pdig-harmony-build')
    assert.equal(resolveHarmonyBuildRoot('E:\\AI\\号卡管理'), expected)
    assert.equal(resolveHarmonyBuildRoot('/home/用户/PDIG'), expected)
  })
})

test('空白环境变量视为未设置', () => {
  withOverride('   ', () => {
    assert.equal(resolveHarmonyBuildRoot('E:\\AI\\PDIG'), 'E:/AI/PDIG/pdig-harmony-build')
  })
})

test('isAsciiPath 口径', () => {
  assert.equal(isAsciiPath('E:/AI/PDIG'), true)
  assert.equal(isAsciiPath('E:/AI/号卡管理'), false)
})
