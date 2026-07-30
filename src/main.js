// 配線層。状態(params)を1箇所で持ち、変更のたびに URL・パネル・描画を更新する。

import { DEFAULTS, clampParams, formatClock, compass, parseQuery, toQuery } from './lib/params.js'
import { PRESETS } from './lib/presets.js'
import { sunEvents } from './lib/sun.js'
import { skyRadiance } from './lib/scattering.js'
import { createSky } from './render/sky.js'
import { attachLook } from './ui/look.js'
import { createPanel } from './ui/panel.js'

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('sky'))
const panelRoot = /** @type {HTMLElement} */ (document.getElementById('panel-body'))
const readout = /** @type {HTMLElement} */ (document.getElementById('readout'))
const shareButton = /** @type {HTMLButtonElement} */ (document.getElementById('share'))
const resetButton = /** @type {HTMLButtonElement} */ (document.getElementById('reset'))
const playButton = /** @type {HTMLButtonElement} */ (document.getElementById('play'))
const toggleButton = /** @type {HTMLButtonElement} */ (document.getElementById('toggle-panel'))
const panel = /** @type {HTMLElement} */ (document.getElementById('panel'))

let params = parseQuery(window.location.search)
// 収束しきっていない間だけ描き足す
let pending = true
/** @type {number|null} */
let playingFrom = null

const sky = createSky(canvas)
const ui = createPanel(panelRoot, {
  onChange: (key, value) => update({ [key]: value }),
  onPreset: (index) => update({ ...DEFAULTS, ...PRESETS[index].params }),
})

attachLook(canvas, {
  getParams: () => params,
  onLook: (next) => update(next),
  onFov: (fov) => update({ fov }),
})

/**
 * パラメータを部分更新する。ここを通らない状態変更はない。
 * @param {Record<string, number>} patch
 */
function update(patch) {
  params = clampParams({ ...params, ...patch })
  sky.setParams(params)
  ui.sync(params)
  updateReadout()
  writeUrl()
  sky.invalidate()
  pending = true
}

function writeUrl() {
  const query = toQuery(params)
  const url = query ? `${window.location.pathname}?${query}` : window.location.pathname
  window.history.replaceState(null, '', url)
}

function updateReadout() {
  const { altitude, azimuth } = sky.sun
  const events = sunEvents(params)
  const daylight = events
    ? `日の出 ${formatClock(events.sunrise)} / 日の入り ${formatClock(events.sunset)}`
    : altitude > 0
      ? '一日中沈まない(白夜)'
      : '一日中昇らない(極夜)'
  const state = altitude > 0 ? '地平線の上' : altitude > -18 ? '薄明' : '夜'
  readout.innerHTML = `
    <span><b>太陽</b> 高度 ${altitude.toFixed(1)}° / 方位 ${azimuth.toFixed(0)}° ${compass(azimuth)}(${state})</span>
    <span>${daylight}</span>
    <span><b>視線</b> ${params.viewAzimuth.toFixed(0)}° ${compass(params.viewAzimuth)} / 仰角 ${params.viewElevation.toFixed(0)}°</span>
  `
}

shareButton.addEventListener('click', async () => {
  const url = window.location.href
  try {
    await navigator.clipboard.writeText(url)
    flash(shareButton, 'URLをコピーしました')
  } catch {
    flash(shareButton, 'コピーできませんでした')
  }
})

resetButton.addEventListener('click', () => update(DEFAULTS))

playButton.addEventListener('click', () => {
  playingFrom = playingFrom === null ? performance.now() : null
  playButton.textContent = playingFrom === null ? '時刻を流す' : '停止'
  playButton.classList.toggle('active', playingFrom !== null)
})

toggleButton.addEventListener('click', () => {
  const hidden = panel.classList.toggle('hidden')
  toggleButton.textContent = hidden ? 'つまみを出す' : 'つまみを隠す'
})

function flash(button, message) {
  const original = button.dataset.label ?? button.textContent
  button.dataset.label = original
  button.textContent = message
  setTimeout(() => {
    button.textContent = button.dataset.label ?? original
  }, 1400)
}

window.addEventListener('resize', () => {
  sky.resize()
  pending = true
})

// 1分あたりに進める太陽時(時間)
const PLAY_HOURS_PER_SECOND = 0.6

let lastFrame = performance.now()
function frame(now) {
  const dt = (now - lastFrame) / 1000
  lastFrame = now
  if (playingFrom !== null) {
    const next = (params.solarTime + dt * PLAY_HOURS_PER_SECOND) % 24
    update({ solarTime: next })
  }
  if (pending) pending = sky.step()
  requestAnimationFrame(frame)
}

update(params)
requestAnimationFrame(frame)

// ヘッドレス検証用。GPU が出した放射輝度と CPU 参照実装を突き合わせられる。
window.__app = {
  get params() {
    return { ...params }
  },
  setParams: (patch) => update(patch),
  // 収束しきるまで描き切る(ヘッドレスで絵を確かめるとき用)
  render: () => {
    let more = true
    let guard = 0
    while (more && guard < 64) {
      more = sky.step()
      guard += 1
    }
    pending = false
    return sky.progress
  },
  sun: () => sky.sun,
  sampleGpuRadiance: (dir) => sky.sampleGpuRadiance(dir),
  sampleCpuRadiance: (dir) => {
    const sunDir = sky.uniforms.uSunDir.value
    return skyRadiance({
      dir,
      sunDir: [sunDir.x, sunDir.y, sunDir.z],
      rayleighScale: params.rayleighScale,
      aerosol: params.aerosol,
      mieG: params.mieG,
      ...sky.steps,
    })
  },
}
