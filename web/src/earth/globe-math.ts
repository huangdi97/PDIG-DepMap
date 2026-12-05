/**
 * 球面/相机数学（纯函数，无 DOM / 无 GPU 依赖）。
 *
 * 约定（与纹理方向强绑定，改动前先读测试）：
 * - 单位球，半径 1，中心在原点；相机在 +Z 方向看向原点。
 * - 经度 0° 面向相机（+Z），纬度 0° 是赤道。
 * - equirectangular UV：u = (lon + 180) / 360，v = (90 - lat) / 180。
 * 因此「地理坐标 → 球面点 → 纹理 UV」三者一致，锚点不会与大陆错位。
 */

export const DEG = Math.PI / 180

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

/** 经纬度（度）→ 单位球面点（右手系，相机在 +Z 观察）。 */
export function latLonToUnit(latDeg: number, lonDeg: number): [number, number, number] {
  const lat = latDeg * DEG
  const lon = lonDeg * DEG
  const cosLat = Math.cos(lat)
  return [cosLat * Math.sin(lon), Math.sin(lat), cosLat * Math.cos(lon)]
}

/** 先绕 Y（经度/偏航）再绕 X（纬度/俯仰）。 */
export function applyRotation(
  point: readonly [number, number, number],
  yawDeg: number,
  pitchDeg: number,
): [number, number, number] {
  const yaw = yawDeg * DEG
  const pitch = pitchDeg * DEG
  const [x, y, z] = point
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const rx = x * cy + z * sy
  const rz = -x * sy + z * cy
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  const ry = y * cp - rz * sp
  const rz2 = y * sp + rz * cp
  return [rx, ry, rz2]
}

/** 透视投影矩阵（列主序，WebGL 约定）。 */
export function perspective(
  fovYDeg: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  const f = 1 / Math.tan((fovYDeg * DEG) / 2)
  const nf = 1 / (near - far)
  const m = new Float32Array(16)
  m[0] = f / aspect
  m[5] = f
  m[10] = (far + near) * nf
  m[11] = -1
  m[14] = 2 * far * near * nf
  return m
}

/** 相机放在 +Z（看向原点）的视图矩阵。 */
export function cameraView(cameraZ: number): Float32Array<ArrayBuffer> {
  const m = new Float32Array(16)
  m[0] = 1
  m[5] = 1
  m[10] = 1
  m[14] = -cameraZ
  m[15] = 1
  return m
}

/** 列主序 4x4 乘法：out = a * b。 */
export function multiply(a: Float32Array, b: Float32Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(16)
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0
      for (let k = 0; k < 4; k += 1) {
        sum += a[k * 4 + row]! * b[col * 4 + k]!
      }
      out[col * 4 + row] = sum
    }
  }
  return out
}

/** 模型旋转矩阵（与 applyRotation 完全一致的顺序：先 Y 后 X）。 */
export function rotationMatrix(yawDeg: number, pitchDeg: number): Float32Array<ArrayBuffer> {
  const yaw = yawDeg * DEG
  const pitch = pitchDeg * DEG
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  // Ry(yaw) * Rx(pitch)，列主序
  const m = new Float32Array(16)
  m[0] = cy
  m[2] = -sy
  m[4] = sy * sp
  m[5] = cp
  m[6] = cy * sp
  m[8] = sy * cp
  m[9] = -sp
  m[10] = cy * cp
  m[15] = 1
  return m
}

export interface ScreenPoint {
  x: number
  y: number
  /** 在相机前方且落在裁剪体内。 */
  onScreen: boolean
  /** 位于可见半球（背面的锚点必须隐藏，不能"穿透"地球）。 */
  facing: boolean
}

/**
 * 把一个（已旋转的）世界点投影到 canvas 像素坐标。
 *
 * 只用于锚点布局与可见性判断；地球本体由 GPU 用同一套矩阵绘制，
 * 因此标签与大陆不会漂移。相机在 +Z：z 越大越靠近观察者。
 */
export function projectPoint(
  world: readonly [number, number, number],
  viewProj: Float32Array,
  width: number,
  height: number,
  facingThreshold = 0.12,
): ScreenPoint {
  const [px, py, pz] = world
  const clipX = viewProj[0]! * px + viewProj[4]! * py + viewProj[8]! * pz + viewProj[12]!
  const clipY = viewProj[1]! * px + viewProj[5]! * py + viewProj[9]! * pz + viewProj[13]!
  const clipZ = viewProj[2]! * px + viewProj[6]! * py + viewProj[10]! * pz + viewProj[14]!
  const clipW = viewProj[3]! * px + viewProj[7]! * py + viewProj[11]! * pz + viewProj[15]!
  const facing = pz > facingThreshold
  if (clipW <= 0) {
    return { x: 0, y: 0, onScreen: false, facing }
  }
  const ndcX = clipX / clipW
  const ndcY = clipY / clipW
  const ndcZ = clipZ / clipW
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (1 - (ndcY * 0.5 + 0.5)) * height,
    onScreen: ndcZ >= -1 && ndcZ <= 1 && Math.abs(ndcX) <= 1.05 && Math.abs(ndcY) <= 1.05,
    facing,
  }
}

/** 目标 camera 方向（yaw/pitch）for a region：把该经纬度转到面向相机。 */
export function cameraForRegion(latDeg: number, lonDeg: number): { yaw: number; pitch: number } {
  return { yaw: -lonDeg, pitch: clamp(latDeg, -60, 60) }
}
