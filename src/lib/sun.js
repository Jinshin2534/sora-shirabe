// 日付・緯度・地方真太陽時から太陽の位置を求める。
// 赤緯は Spencer (1971) のフーリエ近似、そこから時角を使って地平座標に変換する。
//
// 座標系: +Y が天頂、+X が東、-Z が北(three.js の既定カメラが -Z を向くのに合わせる)。
// 方位角は北を0度として東回り(北0 / 東90 / 南180 / 西270)。

const DEG = Math.PI / 180

/**
 * 太陽の赤緯を求める (rad)
 * @param {number} dayOfYear 通日 (1-365)
 */
export function solarDeclination(dayOfYear) {
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1)
  return (
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)
  )
}

/**
 * 太陽の高度・方位・方向ベクトルを求める
 * @param {{dayOfYear:number, latitude:number, solarTime:number}} input
 *   solarTime は地方真太陽時 (0-24、12が南中)
 * @returns {{altitude:number, azimuth:number, direction:[number,number,number]}}
 *   altitude/azimuth は度
 */
export function sunPosition({ dayOfYear, latitude, solarTime }) {
  const decl = solarDeclination(dayOfYear)
  const lat = latitude * DEG
  const hourAngle = (solarTime - 12) * 15 * DEG

  const sinDecl = Math.sin(decl)
  const cosDecl = Math.cos(decl)
  const sinLat = Math.sin(lat)
  const cosLat = Math.cos(lat)
  const cosH = Math.cos(hourAngle)

  // 地平座標の各成分
  const up = cosDecl * cosLat * cosH + sinDecl * sinLat
  const north = sinDecl * cosLat - cosDecl * sinLat * cosH
  const east = -cosDecl * Math.sin(hourAngle)

  const altitude = Math.asin(Math.max(-1, Math.min(1, up))) / DEG
  let azimuth = Math.atan2(east, north) / DEG
  if (azimuth < 0) azimuth += 360

  return {
    altitude,
    azimuth,
    direction: [east, up, -north],
  }
}

/**
 * 高度と方位(度)から方向ベクトルを作る
 * @returns {[number,number,number]}
 */
export function directionFromAngles(altitudeDeg, azimuthDeg) {
  const alt = altitudeDeg * DEG
  const az = azimuthDeg * DEG
  const horizontal = Math.cos(alt)
  return [horizontal * Math.sin(az), Math.sin(alt), -horizontal * Math.cos(az)]
}

/**
 * その日の日の出・日の入りの地方真太陽時。
 * 太陽が一日中沈まない/昇らない場合は null を返す。
 * @param {{dayOfYear:number, latitude:number}} input
 * @returns {{sunrise:number, sunset:number}|null}
 */
export function sunEvents({ dayOfYear, latitude }) {
  const decl = solarDeclination(dayOfYear)
  const cosHourAngle = -Math.tan(latitude * DEG) * Math.tan(decl)
  if (cosHourAngle < -1 || cosHourAngle > 1) return null
  const hours = Math.acos(cosHourAngle) / DEG / 15
  return { sunrise: 12 - hours, sunset: 12 + hours }
}
