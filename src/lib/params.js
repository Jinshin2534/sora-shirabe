// アプリの状態はこの1オブジェクトに集約する。
// URL クエリとの相互変換・範囲のクランプはすべてここで完結させる(純粋関数)。

/**
 * @typedef {{key:string, q:string, label:string, min:number, max:number, step:number,
 *            group:string, hint?:string, format?:(v:number)=>string}} ParamSpec
 */

/** @type {ParamSpec[]} */
export const PARAM_SPECS = [
  {
    key: 'dayOfYear',
    q: 'd',
    label: '日付',
    min: 1,
    max: 365,
    step: 1,
    group: '太陽',
    hint: '季節で太陽の通り道が変わる',
    format: (v) => formatDayOfYear(v),
  },
  {
    key: 'latitude',
    q: 'lat',
    label: '緯度',
    min: -66,
    max: 66,
    step: 0.5,
    group: '太陽',
    hint: '高緯度ほど太陽が低く、薄明が長い',
    format: (v) => `${v > 0 ? '北緯' : v < 0 ? '南緯' : ''}${Math.abs(v).toFixed(1)}°`,
  },
  {
    key: 'solarTime',
    q: 't',
    label: '時刻',
    min: 0,
    max: 24,
    step: 0.05,
    group: '太陽',
    hint: '地方真太陽時。12時が南中',
    format: (v) => formatClock(v),
  },
  {
    key: 'rayleighScale',
    q: 'ray',
    label: 'レイリー散乱',
    min: 0,
    max: 3,
    step: 0.01,
    group: '大気',
    hint: '空気分子による散乱。青空の原因。1.0が地球',
    format: (v) => `×${v.toFixed(2)}`,
  },
  {
    key: 'aerosol',
    q: 'aer',
    label: 'エアロゾル量',
    min: 0,
    max: 8,
    step: 0.05,
    group: '大気',
    hint: '塵・水滴によるミー散乱。白い霞と太陽まわりのハロを作る',
    format: (v) => `×${v.toFixed(2)}`,
  },
  {
    key: 'mieG',
    q: 'g',
    label: 'ミーの前方散乱',
    min: 0,
    max: 0.95,
    step: 0.01,
    group: '大気',
    hint: '大きいほど光が前へ抜け、ハロが太陽に集まる',
    format: (v) => v.toFixed(2),
  },
  {
    key: 'coverage',
    q: 'cov',
    label: '雲量',
    min: 0,
    max: 1,
    step: 0.01,
    group: '雲',
    format: (v) => `${Math.round(v * 100)}%`,
  },
  {
    key: 'cloudBase',
    q: 'cb',
    label: '雲底高度',
    min: 300,
    max: 7000,
    step: 50,
    group: '雲',
    format: (v) => `${(v / 1000).toFixed(2)} km`,
  },
  {
    key: 'cloudThickness',
    q: 'ct',
    label: '雲の厚み',
    min: 100,
    max: 5000,
    step: 50,
    group: '雲',
    hint: '厚いほど雲の底が暗くなる',
    format: (v) => `${(v / 1000).toFixed(2)} km`,
  },
  {
    key: 'cloudDensity',
    q: 'cd',
    label: '雲の濃さ',
    min: 0,
    max: 3,
    step: 0.02,
    group: '雲',
    format: (v) => `×${v.toFixed(2)}`,
  },
  {
    key: 'cloudDetail',
    q: 'cdt',
    label: '雲の細かさ',
    min: 0.3,
    max: 3,
    step: 0.02,
    group: '雲',
    format: (v) => `×${v.toFixed(2)}`,
  },
  {
    key: 'cloudSeed',
    q: 'cs',
    label: '雲のかたち',
    min: 1,
    max: 999,
    step: 1,
    group: '雲',
    hint: '同じ数字なら同じ雲が出る',
    format: (v) => `#${v}`,
  },
  {
    key: 'viewAzimuth',
    q: 'az',
    label: '見る方位',
    min: 0,
    max: 360,
    step: 0.5,
    group: '視点',
    format: (v) => `${v.toFixed(0)}° ${compass(v)}`,
  },
  {
    key: 'viewElevation',
    q: 'el',
    label: '見上げる角度',
    min: -30,
    max: 88,
    step: 0.5,
    group: '視点',
    format: (v) => `${v.toFixed(0)}°`,
  },
  {
    key: 'fov',
    q: 'fov',
    label: '画角',
    min: 25,
    max: 110,
    step: 1,
    group: '視点',
    format: (v) => `${v.toFixed(0)}°`,
  },
  {
    key: 'exposure',
    q: 'ex',
    label: '露出',
    min: 0.05,
    max: 5,
    step: 0.05,
    group: '視点',
    hint: '目やカメラの感度。空の明るさ自体は変わらない',
    format: (v) => `×${v.toFixed(2)}`,
  },
  {
    key: 'quality',
    q: 'qa',
    label: '描画品質',
    min: 0,
    max: 2,
    step: 1,
    group: '視点',
    hint: '雲のレイマーチのステップ数',
    format: (v) => ['低', '中', '高'][v] ?? '中',
  },
]

/** @type {Record<string, number>} */
export const DEFAULTS = {
  dayOfYear: 172,
  latitude: 35,
  solarTime: 17.6,
  rayleighScale: 1,
  aerosol: 1,
  mieG: 0.76,
  coverage: 0.45,
  cloudBase: 1600,
  cloudThickness: 1400,
  cloudDensity: 1,
  cloudDetail: 1,
  cloudSeed: 7,
  viewAzimuth: 270,
  viewElevation: 12,
  fov: 75,
  exposure: 1,
  quality: 1,
}

const BY_KEY = new Map(PARAM_SPECS.map((s) => [s.key, s]))
const BY_QUERY = new Map(PARAM_SPECS.map((s) => [s.q, s]))

/**
 * 既定値で埋め、範囲外をクランプし、未知のキーを落とす
 * @param {Record<string, unknown>} raw
 * @returns {Record<string, number>}
 */
export function clampParams(raw = {}) {
  const out = {}
  for (const spec of PARAM_SPECS) {
    const value = Number(raw?.[spec.key])
    out[spec.key] =
      raw?.[spec.key] === null || raw?.[spec.key] === undefined || !Number.isFinite(value)
        ? DEFAULTS[spec.key]
        : Math.min(spec.max, Math.max(spec.min, value))
  }
  return out
}

/**
 * 既定値と違う項目だけを URL クエリにする
 * @param {Record<string, number>} params
 * @returns {string}
 */
export function toQuery(params) {
  const search = new URLSearchParams()
  for (const spec of PARAM_SPECS) {
    const value = params[spec.key]
    if (!Number.isFinite(value) || value === DEFAULTS[spec.key]) continue
    search.set(spec.q, String(round(value, 4)))
  }
  return search.toString()
}

/**
 * URL クエリからパラメータを復元する
 * @param {string} query
 * @returns {Record<string, number>}
 */
export function parseQuery(query = '') {
  const search = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query)
  const raw = {}
  for (const [key, value] of search) {
    const spec = BY_QUERY.get(key)
    if (spec) raw[spec.key] = value
  }
  return clampParams(raw)
}

/** @param {string} key */
export function specOf(key) {
  return BY_KEY.get(key)
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/**
 * 通日を「M月D日」に直す
 * @param {number} dayOfYear
 */
export function formatDayOfYear(dayOfYear) {
  let remaining = Math.min(365, Math.max(1, Math.round(dayOfYear)))
  for (let month = 0; month < MONTH_DAYS.length; month += 1) {
    if (remaining <= MONTH_DAYS[month]) return `${month + 1}月${remaining}日`
    remaining -= MONTH_DAYS[month]
  }
  return '12月31日'
}

/** 小数時刻を時計表示にする */
export function formatClock(hours) {
  const total = Math.round(hours * 60)
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 方位角を十六方位…ではなく八方位の日本語にする */
export function compass(azimuth) {
  const names = ['北', '北東', '東', '南東', '南', '南西', '西', '北西']
  const index = Math.round((((azimuth % 360) + 360) % 360) / 45) % 8
  return names[index]
}

function round(value, digits) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}
