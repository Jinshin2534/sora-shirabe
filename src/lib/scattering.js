// 大気の単散乱の CPU 参照実装。
// これが「正しさの基準」であり、GLSL 側(shaders/atmosphere.glsl)はこれの移植。
//
// 視線に沿って大気を分割し、各点で「太陽から届いた光のうち視線方向へ散乱される量」を足す。
// 太陽光は太陽→サンプル点の経路で減衰し、散乱光はサンプル点→視点の経路でさらに減衰する。
// 太陽が低いと経路が長くなり、散乱されやすい青が先に失われて赤が残る = 夕焼け。

import {
  ATMOSPHERE_RADIUS,
  BETA_MIE,
  BETA_RAYLEIGH,
  EYE_HEIGHT,
  H_MIE,
  H_RAYLEIGH,
  MIE_EXTINCTION_FACTOR,
  PLANET_RADIUS,
  SUN_INTENSITY,
} from './constants.js'

const normalize = ([x, y, z]) => {
  const len = Math.hypot(x, y, z) || 1
  return [x / len, y / len, z / len]
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * 原点中心の球と ray の交差。ray の始点は球の内側にあることを前提とし、
 * 出口までの距離を返す。手前側の交点があればそれも返す。
 * @returns {{near:number, far:number}|null}
 */
export function raySphere(origin, dir, radius) {
  const b = dot(origin, dir)
  const c = dot(origin, origin) - radius * radius
  const disc = b * b - c
  if (disc < 0) return null
  const sqrtDisc = Math.sqrt(disc)
  return { near: -b - sqrtDisc, far: -b + sqrtDisc }
}

/** レイリー位相関数 */
export function rayleighPhase(cosTheta) {
  return (3 / (16 * Math.PI)) * (1 + cosTheta * cosTheta)
}

/** Henyey-Greenstein 位相関数 */
export function miePhase(cosTheta, g) {
  const gg = g * g
  const denom = 1 + gg - 2 * g * cosTheta
  return ((1 - gg) / (4 * Math.PI)) * (1 / Math.max(1e-6, denom * Math.sqrt(Math.max(1e-6, denom))))
}

/**
 * サンプルを視点近くに寄せる分割。空気の密度は指数的に減るので、
 * 一様分割だと地平線近く(光路が長い)の積分が収束しない。
 * @param {number} index 区間番号
 * @param {number} steps 分割数
 * @param {number} length 光路長
 * @returns {{t:number, segment:number}} 区間の中点と長さ
 */
export function sampleSpan(index, steps, length) {
  const warp = (u) => u * u
  const t0 = warp(index / steps) * length
  const t1 = warp((index + 1) / steps) * length
  return { t: (t0 + t1) / 2, segment: t1 - t0 }
}

/**
 * ある点から太陽方向への光学的深さ(密度の積分)。
 * 途中で地面に遮られる場合は null(=影)を返す。
 * @returns {{rayleigh:number, mie:number}|null}
 */
export function sunOpticalDepth(origin, sunDir, steps) {
  const ground = raySphere(origin, sunDir, PLANET_RADIUS)
  if (ground && ground.far > 0 && ground.near > 0) return null

  const top = raySphere(origin, sunDir, ATMOSPHERE_RADIUS)
  if (!top || top.far <= 0) return null

  let rayleigh = 0
  let mie = 0
  for (let i = 0; i < steps; i += 1) {
    const { t, segment } = sampleSpan(i, steps, top.far)
    const height =
      Math.hypot(origin[0] + sunDir[0] * t, origin[1] + sunDir[1] * t, origin[2] + sunDir[2] * t) -
      PLANET_RADIUS
    if (height < 0) return null
    rayleigh += Math.exp(-height / H_RAYLEIGH) * segment
    mie += Math.exp(-height / H_MIE) * segment
  }
  return { rayleigh, mie }
}

/**
 * ある高度に届く太陽光の色(大気で減衰したあと)。
 * 雲や地面を照らす光として使う。太陽が低いと赤くなる。
 * @param {object} input
 * @param {number} input.height 地上からの高度 (m)
 * @param {[number,number,number]} input.sunDir
 * @param {number} [input.rayleighScale]
 * @param {number} [input.aerosol]
 * @param {number} [input.steps]
 * @returns {[number,number,number]}
 */
export function sunLightAt({ height, sunDir, rayleighScale = 1, aerosol = 1, steps = 12 }) {
  const pos = [0, PLANET_RADIUS + Math.max(0, height), 0]
  const depth = sunOpticalDepth(pos, normalize(sunDir), steps)
  if (!depth) return [0, 0, 0]
  const betaMExt = BETA_MIE * aerosol * MIE_EXTINCTION_FACTOR
  return /** @type {[number,number,number]} */ (
    BETA_RAYLEIGH.map((b) =>
      Math.exp(-(b * rayleighScale * depth.rayleigh + betaMExt * depth.mie)) * SUN_INTENSITY,
    )
  )
}

/**
 * 視線方向の空の放射輝度を求める
 * @param {object} input
 * @param {[number,number,number]} input.dir 視線方向(正規化不要)
 * @param {[number,number,number]} input.sunDir 太陽方向(正規化不要)
 * @param {number} [input.rayleighScale] レイリー散乱の倍率
 * @param {number} [input.aerosol] エアロゾル量(ミー散乱の倍率)
 * @param {number} [input.mieG] ミーの異方性
 * @param {number} [input.viewSteps] 視線の分割数
 * @param {number} [input.lightSteps] 太陽方向の分割数
 * @returns {[number,number,number]} 線形 RGB の放射輝度
 */
export function skyRadiance({
  dir,
  sunDir,
  rayleighScale = 1,
  aerosol = 1,
  mieG = 0.76,
  viewSteps = 24,
  lightSteps = 8,
}) {
  const view = normalize(dir)
  const sun = normalize(sunDir)
  const origin = [0, PLANET_RADIUS + EYE_HEIGHT, 0]

  const top = raySphere(origin, view, ATMOSPHERE_RADIUS)
  if (!top || top.far <= 0) return [0, 0, 0]

  // 地面に当たる視線はそこで打ち切る(地平線より下の空気の色になる)
  const ground = raySphere(origin, view, PLANET_RADIUS)
  const tMax = ground && ground.near > 0 ? ground.near : top.far

  const betaR = BETA_RAYLEIGH.map((b) => b * rayleighScale)
  const betaM = BETA_MIE * aerosol
  const betaMExt = betaM * MIE_EXTINCTION_FACTOR

  const cosTheta = dot(view, sun)
  const phaseR = rayleighPhase(cosTheta)
  const phaseM = miePhase(cosTheta, mieG)

  const sumR = [0, 0, 0]
  const sumM = [0, 0, 0]
  let viewDepthR = 0
  let viewDepthM = 0

  for (let i = 0; i < viewSteps; i += 1) {
    const { t, segment } = sampleSpan(i, viewSteps, tMax)
    const pos = [origin[0] + view[0] * t, origin[1] + view[1] * t, origin[2] + view[2] * t]
    const height = Math.hypot(pos[0], pos[1], pos[2]) - PLANET_RADIUS
    if (height < 0) break

    const dR = Math.exp(-height / H_RAYLEIGH) * segment
    const dM = Math.exp(-height / H_MIE) * segment
    viewDepthR += dR
    viewDepthM += dM

    const light = sunOpticalDepth(pos, sun, lightSteps)
    if (!light) continue

    for (let c = 0; c < 3; c += 1) {
      const tau =
        betaR[c] * (viewDepthR + light.rayleigh) + betaMExt * (viewDepthM + light.mie)
      const attenuation = Math.exp(-tau)
      sumR[c] += attenuation * dR
      sumM[c] += attenuation * dM
    }
  }

  return /** @type {[number,number,number]} */ (
    [0, 1, 2].map(
      (c) => SUN_INTENSITY * (sumR[c] * betaR[c] * phaseR + sumM[c] * betaM * phaseM),
    )
  )
}
