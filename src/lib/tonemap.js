// 物理量(放射輝度)のままでは画面に載らないので、露出をかけてトーンマッピングする。
// ACES filmic の近似式 (Narkowicz 2015)。GLSL 側と同じ式。

/**
 * @param {[number,number,number]} rgb 線形の放射輝度
 * @param {number} exposure 露出倍率
 * @returns {[number,number,number]} 0-1 に収めた値
 */
export function tonemap(rgb, exposure = 1) {
  return rgb.map((c) => acesFilmic(Math.max(0, c) * exposure))
}

function acesFilmic(x) {
  const a = 2.51
  const b = 0.03
  const c = 2.43
  const d = 0.59
  const e = 0.14
  const y = (x * (a * x + b)) / (x * (c * x + d) + e)
  return Math.max(0, Math.min(1, y))
}
