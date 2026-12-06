/**
 * GPU Earth renderer（WebGL2，离线、无远端资源）。
 *
 * 真实球面几何 + equirectangular 纹理（albedo / night lights / clouds），
 * 世界固定的太阳方向产生真实 terminator；大气边缘是 fresnel rim（不是体积散射）。
 *
 * 诚实状态机：LOADING → TEXTURE_READY / DEGRADED / FALLBACK / UNSUPPORTED / CONTEXT_LOST。
 * 纹理缺失或解码失败时仍然渲染球体，但状态必须是 DEGRADED（程序化着色），
 * 绝不允许把 DEGRADED 说成 TEXTURE_READY。
 */
import { cameraView, latLonToUnit, multiply, perspective, rotationMatrix } from './globe-math.ts'

export type EarthStatus =
  'LOADING' | 'TEXTURE_READY' | 'DEGRADED' | 'FALLBACK' | 'UNSUPPORTED' | 'CONTEXT_LOST'

interface EarthColors {
  oceanBase: [number, number, number]
  oceanDeep: [number, number, number]
  landBase: [number, number, number]
  landHighlight: [number, number, number]
  nightLight: [number, number, number]
  rim: [number, number, number]
  specular: [number, number, number]
  star: [number, number, number]
}

const DEFAULT_COLORS: EarthColors = {
  oceanBase: [0.043, 0.141, 0.278],
  oceanDeep: [0.027, 0.094, 0.2],
  landBase: [0.118, 0.227, 0.373],
  landHighlight: [0.173, 0.396, 0.6],
  nightLight: [1.0, 0.851, 0.541],
  rim: [0.404, 0.655, 1.0],
  specular: [0.369, 0.529, 0.784],
  star: [0.788, 0.847, 1.0],
}

const EARTH_VERT = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat3 uNormalMat;
out vec3 vNormal;
out vec3 vWorld;
out vec2 vUv;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(uNormalMat * aNormal);
  vUv = aUv;
  gl_Position = uViewProj * world;
}`

const EARTH_FRAG = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vWorld;
in vec2 vUv;
uniform sampler2D uAlbedo;
uniform sampler2D uNight;
uniform sampler2D uCloud;
uniform vec3 uSunDir;
uniform vec3 uCamPos;
uniform vec3 uOceanBase;
uniform vec3 uOceanDeep;
uniform vec3 uLandBase;
uniform vec3 uLandHighlight;
uniform vec3 uNightLight;
uniform vec3 uRim;
uniform vec3 uSpecular;
uniform float uTextureReady;
uniform float uCloudAmount;
uniform float uTime;
out vec4 outColor;

float graticule(float deg, float stepDeg, float px) {
  float halfStep = stepDeg * 0.5;
  float d = abs(mod(deg + halfStep, stepDeg) - halfStep);
  return 1.0 - smoothstep(0.0, px, d);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 viewDir = normalize(uCamPos - vWorld);
  float sunDot = dot(n, uSunDir);

  // 矢量地球：uAlbedo 现在承载加载期二值化的陆地遮罩（R 通道），不再采样照片。
  float ready = uTextureReady;
  float land = ready > 0.5 ? texture(uAlbedo, vUv).r : 0.0;

  // 海岸线：遮罩在 ~1.5 texel 外的差值 → 只在陆海交界出现一次的发丝线。
  float coast = 0.0;
  if (ready > 0.5) {
    vec2 texel = vec2(1.0 / 1024.0, 1.0 / 512.0);
    float left = texture(uAlbedo, vUv - vec2(texel.x * 1.5, 0.0)).r;
    float right = texture(uAlbedo, vUv + vec2(texel.x * 1.5, 0.0)).r;
    float up = texture(uAlbedo, vUv - vec2(0.0, texel.y * 1.5)).r;
    float down = texture(uAlbedo, vUv + vec2(0.0, texel.y * 1.5)).r;
    coast = clamp(abs(right - left) + abs(down - up), 0.0, 1.0);
  }

  vec3 surface = mix(mix(uOceanDeep, uOceanBase, 0.6), uLandBase, step(0.5, land));
  surface = mix(surface, uLandHighlight, coast * (1.0 - land) * 0.85);

  // 15° 经纬线；经线按 cos(lat) 收敛，避免极区堆叠成一片。
  float lat = (vUv.y - 0.5) * 180.0;
  float lon = (vUv.x - 0.5) * 360.0;
  float gLat = graticule(lat, 15.0, max(fwidth(lat), 0.02) * 1.1);
  float polar = smoothstep(0.05, 0.25, cos(radians(lat)));
  float gLon = graticule(lon, 15.0, max(fwidth(lon), 0.02) * 1.1) * polar;
  surface = mix(surface, uLandHighlight, max(gLat, gLon) * 0.55);

  // 平静光照：环境光为主，晨昏线只给一点点对比（世界固定太阳方向）。
  surface *= 0.88 + 0.12 * smoothstep(-0.35, 0.55, sunDot);

  // 只留一圈发丝级边缘光，不做泛光。
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);
  surface += uRim * fresnel * 0.5;

  outColor = vec4(surface, 1.0);
}`

const STAR_VERT = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.999, 1.0);
}`

const STAR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uStar;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  float stars = 0.0;
  for (int layer = 0; layer < 3; layer += 1) {
    float scale = 220.0 * pow(2.0, float(layer));
    vec2 grid = floor(vUv * scale);
    vec2 local = fract(vUv * scale) - 0.5;
    float h = hash(grid + float(layer) * 37.0);
    float threshold = 0.9955 - float(layer) * 0.0008;
    if (h > threshold) {
      float radius = 0.09 + 0.05 * hash(grid + 11.0);
      float d = length(local);
      stars += smoothstep(radius, 0.0, d) * (0.35 + 0.65 * hash(grid + 5.0));
    }
  }
  vec3 color = uStar * clamp(stars, 0.0, 1.0);
  outColor = vec4(color, 1.0);
}`

export interface EarthFrame {
  yawDeg: number
  pitchDeg: number
  zoom: number
}

export interface EarthRendererOptions {
  /** public 下的纹理基路径，例如 './earth/'。 */
  textureBase: string
  colors?: EarthColors
}

// 相机距离与视场必须让半径 1 的球连同标签边距完整落在画面内：
// 3.15 / sin(21°) ≈ 2.8 → 球面半角 17.6°，21° 半视场留出余量。
const CAMERA_Z = 3.15
const FOV_Y = 42
const SPHERE_RADIUS = 1

export class EarthRenderer {
  readonly canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext | null = null
  private readonly options: EarthRendererOptions
  private readonly colors: EarthColors
  private earthProgram: WebGLProgram | null = null
  private starProgram: WebGLProgram | null = null
  private sphere: { vao: WebGLVertexArrayObject; count: number } | null = null
  private quadVao: WebGLVertexArrayObject | null = null
  private textures: { mask: WebGLTexture } | null = null
  private viewProj: Float32Array<ArrayBuffer> = new Float32Array(16)
  private aspect = 1
  private zoom = 1
  private status: EarthStatus = 'LOADING'
  private readonly listeners = new Set<(status: EarthStatus) => void>()
  private disposed = false

  constructor(canvas: HTMLCanvasElement, options: EarthRendererOptions) {
    this.canvas = canvas
    this.options = options
    this.colors = options.colors ?? DEFAULT_COLORS
  }

  getStatus(): EarthStatus {
    return this.status
  }

  onStatus(listener: (status: EarthStatus) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private setStatus(next: EarthStatus): void {
    if (this.status === next) return
    this.status = next
    for (const listener of this.listeners) listener(next)
  }

  async init(): Promise<EarthStatus> {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: true,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    })
    if (!gl) {
      this.setStatus('UNSUPPORTED')
      return this.status
    }
    this.gl = gl
    this.earthProgram = this.buildProgram(EARTH_VERT, EARTH_FRAG)
    this.starProgram = this.buildProgram(STAR_VERT, STAR_FRAG)
    this.buildSphere()
    this.buildQuad()
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    this.resize()

    const mask = await this.buildLandMaskTexture(`${this.options.textureBase}earth_albedo_2048.png`)
    if (this.disposed) return this.status
    if (mask === null) {
      this.setStatus('DEGRADED')
    } else {
      this.textures = { mask }
      this.setStatus('TEXTURE_READY')
    }
    return this.status
  }

  resize(): void {
    const gl = this.gl
    if (!gl) return
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * dpr))
    const height = Math.max(1, Math.floor(this.canvas.clientHeight * dpr))
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    this.aspect = width / height
    this.updateProjection()
  }

  /** 投影矩阵随 zoom 变化：wheel 缩放改变相机距离，而不是缩放画布。 */
  private updateProjection(): void {
    const distance = CAMERA_Z / this.zoom
    this.viewProj = multiply(perspective(FOV_Y, this.aspect, 0.1, 20), cameraView(distance))
  }

  /** 与 GPU 完全一致的投影矩阵（供锚点布局复用）。 */
  getViewProjection(): Float32Array {
    return this.viewProj
  }

  project(
    latDeg: number,
    lonDeg: number,
    frame: EarthFrame,
  ): { x: number; y: number; facing: boolean } {
    const [x, y, z] = latLonToUnit(latDeg, lonDeg)
    const cosPitch = Math.cos((frame.pitchDeg * Math.PI) / 180)
    const sinPitch = Math.sin((frame.pitchDeg * Math.PI) / 180)
    const cosYaw = Math.cos((frame.yawDeg * Math.PI) / 180)
    const sinYaw = Math.sin((frame.yawDeg * Math.PI) / 180)
    const rx = x * cosYaw + z * sinYaw
    const rz = -x * sinYaw + z * cosYaw
    const ry = y * cosPitch - rz * sinPitch
    const rz2 = y * sinPitch + rz * cosPitch
    const gl = this.gl
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
    const width = gl ? this.canvas.width : 1
    const height = gl ? this.canvas.height : 1
    void dpr
    const m = this.viewProj
    const clipX = m[0]! * rx + m[4]! * ry + m[8]! * rz2 + m[12]!
    const clipY = m[1]! * rx + m[5]! * ry + m[9]! * rz2 + m[13]!
    const clipW = m[3]! * rx + m[7]! * ry + m[11]! * rz2 + m[15]!
    const facing = rz2 > 0.12
    if (clipW <= 0) return { x: 0, y: 0, facing }
    const ndcX = clipX / clipW
    const ndcY = clipY / clipW
    return {
      x: (ndcX * 0.5 + 0.5) * width,
      y: (1 - (ndcY * 0.5 + 0.5)) * height,
      facing,
    }
  }

  draw(frame: EarthFrame, elapsedMs: number): void {
    const gl = this.gl
    if (!gl || !this.earthProgram || !this.starProgram || !this.sphere) return
    // zoom 只改变相机距离（不是画布缩放），锚点投影必须与之一致。
    this.zoom = frame.zoom
    this.updateProjection()
    gl.clearColor(0.008, 0.012, 0.031, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    // Stars（无深度写入）
    gl.disable(gl.DEPTH_TEST)
    gl.useProgram(this.starProgram)
    gl.uniform3fv(gl.getUniformLocation(this.starProgram, 'uStar'), this.colors.star)
    if (this.quadVao) {
      gl.bindVertexArray(this.quadVao)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    gl.enable(gl.DEPTH_TEST)

    gl.useProgram(this.earthProgram)
    const model = rotationMatrix(frame.yawDeg, frame.pitchDeg)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.earthProgram, 'uModel'), false, model)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.earthProgram, 'uViewProj'), false, this.viewProj)
    gl.uniformMatrix3fv(
      gl.getUniformLocation(this.earthProgram, 'uNormalMat'),
      false,
      new Float32Array([
        model[0]!,
        model[1]!,
        model[2]!,
        model[4]!,
        model[5]!,
        model[6]!,
        model[8]!,
        model[9]!,
        model[10]!,
      ]),
    )
    // 世界固定的太阳方向（与自转独立）。
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uSunDir'), [0.62, 0.34, 0.7])
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uCamPos'), [0, 0, CAMERA_Z])
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uOceanBase'), this.colors.oceanBase)
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uOceanDeep'), this.colors.oceanDeep)
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uLandBase'), this.colors.landBase)
    gl.uniform3fv(
      gl.getUniformLocation(this.earthProgram, 'uLandHighlight'),
      this.colors.landHighlight,
    )
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uNightLight'), this.colors.nightLight)
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uRim'), this.colors.rim)
    gl.uniform3fv(gl.getUniformLocation(this.earthProgram, 'uSpecular'), this.colors.specular)
    gl.uniform1f(
      gl.getUniformLocation(this.earthProgram, 'uTextureReady'),
      this.textures === null ? 0 : 1,
    )
    gl.uniform1f(gl.getUniformLocation(this.earthProgram, 'uCloudAmount'), 1)
    gl.uniform1f(gl.getUniformLocation(this.earthProgram, 'uTime'), elapsedMs)
    if (this.textures) {
      this.bindTexture(this.earthProgram, 'uAlbedo', this.textures.mask, 0)
    }
    gl.bindVertexArray(this.sphere.vao)
    gl.drawElements(gl.TRIANGLES, this.sphere.count, gl.UNSIGNED_INT, 0)
    gl.bindVertexArray(null)
  }

  dispose(): void {
    this.disposed = true
    const gl = this.gl
    if (!gl) return
    if (this.sphere) gl.deleteVertexArray(this.sphere.vao)
    if (this.quadVao) gl.deleteVertexArray(this.quadVao)
    if (this.textures) {
      gl.deleteTexture(this.textures.mask)
    }
    if (this.earthProgram) gl.deleteProgram(this.earthProgram)
    if (this.starProgram) gl.deleteProgram(this.starProgram)
    this.gl = null
  }

  markContextLost(): void {
    this.setStatus('CONTEXT_LOST')
  }

  // ---------------------------------------------------------------------------
  // GL helpers
  // ---------------------------------------------------------------------------

  private buildProgram(vertexSource: string, fragmentSource: string): WebGLProgram {
    const gl = this.gl
    if (!gl) throw new Error('webgl2 context is not available')
    const compile = (type: number, source: string): WebGLShader => {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('failed to create shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) ?? 'unknown shader error'
        gl.deleteShader(shader)
        throw new Error(`shader compile failed: ${log}`)
      }
      return shader
    }
    const program = gl.createProgram()
    if (!program) throw new Error('failed to create program')
    const vs = compile(gl.VERTEX_SHADER, vertexSource)
    const fs = compile(gl.FRAGMENT_SHADER, fragmentSource)
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? 'unknown link error'
      gl.deleteProgram(program)
      throw new Error(`program link failed: ${log}`)
    }
    return program
  }

  private buildSphere(): void {
    const gl = this.gl
    const program = this.earthProgram
    if (!gl || !program) return
    const rings = 96
    const segments = 64
    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    for (let y = 0; y <= rings; y += 1) {
      const v = y / rings
      const lat = (0.5 - v) * Math.PI
      const cosLat = Math.cos(lat)
      const sinLat = Math.sin(lat)
      for (let x = 0; x <= segments; x += 1) {
        const u = x / segments
        const lon = (u - 0.5) * 2 * Math.PI
        const px = cosLat * Math.sin(lon) * SPHERE_RADIUS
        const py = sinLat * SPHERE_RADIUS
        const pz = cosLat * Math.cos(lon) * SPHERE_RADIUS
        positions.push(px, py, pz)
        normals.push(px, py, pz)
        uvs.push(u, v)
      }
    }
    for (let y = 0; y < rings; y += 1) {
      for (let x = 0; x < segments; x += 1) {
        const a = y * (segments + 1) + x
        const b = a + segments + 1
        indices.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
    const vao = gl.createVertexArray()
    if (!vao) return
    gl.bindVertexArray(vao)
    const bind = (data: number[], loc: number, size: number): void => {
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
    }
    bind(positions, gl.getAttribLocation(program, 'aPosition'), 3)
    bind(normals, gl.getAttribLocation(program, 'aNormal'), 3)
    bind(uvs, gl.getAttribLocation(program, 'aUv'), 2)
    const indexBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW)
    gl.bindVertexArray(null)
    this.sphere = { vao, count: indices.length }
  }

  private buildQuad(): void {
    const gl = this.gl
    const program = this.starProgram
    if (!gl || !program) return
    const vao = gl.createVertexArray()
    if (!vao) return
    gl.bindVertexArray(vao)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'aPosition')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.quadVao = vao
  }

  private bindTexture(
    program: WebGLProgram,
    uniform: string,
    texture: WebGLTexture,
    unit: number,
  ): void {
    const gl = this.gl
    if (!gl) return
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.uniform1i(gl.getUniformLocation(program, uniform), unit)
  }

  private async buildLandMaskTexture(url: string): Promise<WebGLTexture | null> {
    const gl = this.gl
    if (!gl) return null
    try {
      const response = await fetch(url)
      if (!response.ok) return null
      const bitmap = await createImageBitmap(await response.blob())
      const width = 1024
      const height = 512
      const canvas = globalThis.document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) {
        bitmap.close()
        return null
      }
      ctx.drawImage(bitmap, 0, 0, width, height)
      bitmap.close()
      const { data } = ctx.getImageData(0, 0, width, height)
      // 海洋在 albedo 里是蓝色主导的暗部；其余（陆地/冰盖）算陆地。
      const raw = new Uint8Array(width * height)
      for (let i = 0; i < raw.length; i += 1) {
        const o = i * 4
        const red = data[o] ?? 0
        const green = data[o + 1] ?? 0
        const blue = data[o + 2] ?? 0
        const ocean = blue > red + 6 && blue >= green
        raw[i] = ocean ? 0 : 255
      }
      // 3x3 多数表决：去掉散点与细碎噪点，海岸线才干净。
      const mask = new Uint8Array(raw.length)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          let votes = 0
          for (let dy = -1; dy <= 1; dy += 1) {
            const yy = (y + dy + height) % height
            for (let dx = -1; dx <= 1; dx += 1) {
              const xx = (x + dx + width) % width
              if (raw[yy * width + xx] !== 0) votes += 1
            }
          }
          mask[y * width + x] = votes >= 5 ? 255 : 0
        }
      }
      const texture = gl.createTexture()
      if (!texture) return null
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, mask)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      return texture
    } catch {
      return null
    }
  }
}
