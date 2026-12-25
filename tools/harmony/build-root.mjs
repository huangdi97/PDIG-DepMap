// Harmony 构建根目录（ASCII 镜像 + 产物）的统一解析。
//
// 为什么需要它：hvigor 5.13.2 会校验工程路径，**拒绝含非 ASCII 的路径**，
// 因此 Harmony 构建走「镜像到 ASCII 目录」的流程（见 build-ascii-mirror.mjs）。
// 仓库迁移到纯 ASCII 路径（E:\AI\PDIG）之后，镜像默认放在仓库内
// `pdig-harmony-build/`（已 gitignore，构建产物不入库）；仓库路径若仍含
// 非 ASCII（旧路径 / 中文目录克隆），回退到用户主目录。
//
// 所有 tools/harmony/* 脚本必须共用本解析器。构建器（build-ascii-mirror）与
// 读取器（run-conformance-host / probe-abc-symbols / check-compiled-reachability /
// check-argon2-native-build）若各自解析，可能一边构建到 A、一边读 B 的旧产物。
// 2026-12-25 实测过这种假 PASS：run-conformance-host 选仓库内根目录（读迁移时
// 遗留的 test_result.txt），build-ascii-mirror 却仍构建到家目录 —— 新构建成功，
// 被读取的却是 7 天前的旧结果。
//
// 优先级：
//   1. PDIG_HARMONY_BUILD_ROOT 环境变量（显式覆盖，最高优先级）
//   2. 仓库路径为纯 ASCII → <repo>/pdig-harmony-build
//   3. 仓库路径含非 ASCII → <home>/pdig-harmony-build
import { posix } from 'node:path'
import { homedir } from 'node:os'

/** 路径是否只含 ASCII 字符（hvigor 的工程路径校验口径）。 */
export function isAsciiPath(value) {
  return !/[^\x00-\x7f]/.test(value)
}

/**
 * 解析 Harmony 构建根目录（posix 风格字符串，可直接传给 join/posix.join）。
 * @param {string} [repo] 仓库根目录，默认 process.cwd()
 */
export function resolveHarmonyBuildRoot(repo = process.cwd()) {
  const override = process.env.PDIG_HARMONY_BUILD_ROOT?.trim()
  if (override) return override.replace(/\\/g, '/')
  const repoPosix = repo.replace(/\\/g, '/')
  if (isAsciiPath(repoPosix)) return posix.join(repoPosix, 'pdig-harmony-build')
  return posix.join(homedir().replace(/\\/g, '/'), 'pdig-harmony-build')
}
