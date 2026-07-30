// キャンバスのドラッグで視線を振る。ホイール/ピンチで画角を変える。
// 角度の計算だけを行い、値の保持は呼び出し側に任せる。

import { specOf } from '../lib/params.js'

const AZIMUTH = specOf('viewAzimuth')
const ELEVATION = specOf('viewElevation')
const FOV = specOf('fov')

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{getParams:()=>Record<string,number>, onLook:(next:{viewAzimuth:number, viewElevation:number})=>void,
 *          onFov:(fov:number)=>void}} handlers
 */
export function attachLook(canvas, { getParams, onLook, onFov }) {
  let dragging = false
  let lastX = 0
  let lastY = 0

  const degreesPerPixel = () => getParams().fov / canvas.clientHeight

  function start(x, y) {
    dragging = true
    lastX = x
    lastY = y
    canvas.classList.add('dragging')
  }

  function move(x, y) {
    if (!dragging) return
    const params = getParams()
    const scale = degreesPerPixel()
    const azimuth = wrap(params.viewAzimuth - (x - lastX) * scale)
    const elevation = clamp(params.viewElevation + (y - lastY) * scale, ELEVATION.min, ELEVATION.max)
    lastX = x
    lastY = y
    onLook({ viewAzimuth: azimuth, viewElevation: elevation })
  }

  function end() {
    dragging = false
    canvas.classList.remove('dragging')
  }

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId)
    start(event.clientX, event.clientY)
  })
  canvas.addEventListener('pointermove', (event) => move(event.clientX, event.clientY))
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('pointercancel', end)

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const params = getParams()
      onFov(clamp(params.fov + Math.sign(event.deltaY) * 2, FOV.min, FOV.max))
    },
    { passive: false },
  )

  return { wrap, clamp }
}

function wrap(azimuth) {
  const span = AZIMUTH.max - AZIMUTH.min
  return ((((azimuth - AZIMUTH.min) % span) + span) % span) + AZIMUTH.min
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}
