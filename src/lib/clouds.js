// 雲の密度場。高度方向は雲底〜雲頂の窓、水平方向は fBm ノイズで決める。
// GLSL 側(shaders/clouds.glsl)と同じ式・同じハッシュを使う。

/**
 * 雲層の高度方向の重み。雲底と雲頂で0、中央で1。
 * @param {number} height 地上からの高度 (m)
 * @param {number} base 雲底高度 (m)
 * @param {number} thickness 雲の厚み (m)
 */
export function layerWindow(height, base, thickness) {
  if (thickness <= 0) return 0
  const u = (height - base) / thickness
  if (u <= 0 || u >= 1) return 0
  return Math.sin(Math.PI * u)
}

function hash(x, y, z, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 43.3) * 43758.5453
  return n - Math.floor(n)
}

function smooth(t) {
  return t * t * (3 - 2 * t)
}

/** 3次元バリューノイズ (0-1) */
export function valueNoise(x, y, z, seed) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = smooth(x - ix)
  const fy = smooth(y - iy)
  const fz = smooth(z - iz)

  const c = (dx, dy, dz) => hash(ix + dx, iy + dy, iz + dz, seed)

  const x00 = c(0, 0, 0) + (c(1, 0, 0) - c(0, 0, 0)) * fx
  const x10 = c(0, 1, 0) + (c(1, 1, 0) - c(0, 1, 0)) * fx
  const x01 = c(0, 0, 1) + (c(1, 0, 1) - c(0, 0, 1)) * fx
  const x11 = c(0, 1, 1) + (c(1, 1, 1) - c(0, 1, 1)) * fx

  const y0 = x00 + (x10 - x00) * fy
  const y1 = x01 + (x11 - x01) * fy
  return y0 + (y1 - y0) * fz
}

const OCTAVES = 5

// オクターブごとに座標を回してから拡大する。回さないと格子に沿った
// 箱っぽい塊(バリューノイズの癖)が見えてしまう。
// GLSL の mat3 は列優先なので、ここでは行に直した形で持つ。
const ROTATION = [
  [0.0, -0.8, -0.6],
  [0.8, 0.36, -0.48],
  [0.6, -0.48, 0.64],
]

/** 重ね合わせたノイズ (0-1) */
export function fbm(x, y, z, seed) {
  let sum = 0
  let amplitude = 0.5
  let total = 0
  let p = [x, y, z]
  for (let i = 0; i < OCTAVES; i += 1) {
    sum += valueNoise(p[0], p[1], p[2], seed + i * 7) * amplitude
    total += amplitude
    amplitude *= 0.5
    p = ROTATION.map((row) => (row[0] * p[0] + row[1] * p[1] + row[2] * p[2]) * 2.03)
  }
  return sum / total
}

/** ノイズ1周期に対応する水平距離 (m) */
const CLOUD_SCALE = 1150

/** ノイズの分布を広げる強さ */
const NOISE_CONTRAST = 2.2

/** 雲の縁のぼけ具合 */
const EDGE_SOFTNESS = 0.3

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * ある地点の雲の密度
 * @param {[number,number,number]} position 視点を原点とする位置 (m)、y が高度
 * @param {{coverage:number, baseAltitude:number, thickness:number,
 *          density:number, detail:number, seed:number}} params
 */
export function cloudDensity([x, y, z], params) {
  const { coverage, baseAltitude, thickness, density, detail, seed } = params
  if (coverage <= 0) return 0

  const window = layerWindow(y, baseAltitude, thickness)
  if (window <= 0) return 0

  const scale = detail / CLOUD_SCALE
  // 高度方向はゆっくり変化させる(縦に伸びた塊にならないように)
  const raw = fbm(x * scale, y * scale * 0.65, z * scale, seed)

  // fBm の値は中央に集まるので、分布を広げてから雲量でしきい値を切る。
  // そのままだと霧のようにのっぺりして、雲の塊と青空の切れ目ができない。
  const noise = Math.max(0, Math.min(1, (raw - 0.5) * NOISE_CONTRAST + 0.5))
  const threshold = 1 - coverage
  const shaped = smoothstep(threshold, threshold + EDGE_SOFTNESS, noise)
  // 雲量を上げきっても濃淡を残す(一面の曇天でも真っ平らにはならない)
  return shaped * (0.72 + 0.28 * noise) * window * density
}

/** 密度1あたりの減衰係数 (1/m)。GLSL 側は 1/km なので 26.0 と書いてある。 */
export const CLOUD_EXTINCTION = 0.026

/**
 * 雲の層を真上に抜ける光の平均透過率。
 * 地面に届く直射日光がどれだけ雲に遮られるかの見積もりに使う。
 * @param {{coverage:number, baseAltitude:number, thickness:number,
 *          density:number, detail:number, seed:number}} params
 * @param {{grid?:number, steps?:number}} [options]
 * @returns {number} 0-1
 */
export function meanCloudTransmittance(params, { grid = 6, steps = 6 } = {}) {
  if (params.coverage <= 0 || params.density <= 0 || params.thickness <= 0) return 1

  const span = 8000
  const step = params.thickness / steps
  let total = 0
  let count = 0
  for (let i = 0; i < grid; i += 1) {
    for (let j = 0; j < grid; j += 1) {
      const x = -span / 2 + (span * i) / (grid - 1)
      const z = -span / 2 + (span * j) / (grid - 1)
      let depth = 0
      for (let k = 0; k < steps; k += 1) {
        const y = params.baseAltitude + (k + 0.5) * step
        depth += cloudDensity([x, y, z], params) * step
      }
      total += Math.exp(-CLOUD_EXTINCTION * depth)
      count += 1
    }
  }
  return total / count
}
