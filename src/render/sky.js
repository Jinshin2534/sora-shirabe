// three.js は WebGL のラッパとしてだけ使う。シーンには全画面クアッド1枚しかない。
// 空の色はすべてフラグメントシェーダで決まる。
//
// 雲のレイマーチはサンプル位置をピクセルごとにずらすためざらつく。そこで、
// パラメータが変わっていない間はフレームを足し込んで平均し、静止画として収束させる。
// 操作中は1枚目だけを見せるので反応は落ちない。

import {
  AdditiveBlending,
  FloatType,
  NoBlending,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  GLSL3,
} from 'three'

import commonGlsl from './shaders/common.glsl?raw'
import atmosphereGlsl from './shaders/atmosphere.glsl?raw'
import cloudsGlsl from './shaders/clouds.glsl?raw'
import fragMain from './shaders/sky.frag.glsl?raw'
import displayFrag from './shaders/display.glsl?raw'
import vertexShader from './shaders/sky.vert.glsl?raw'

import { meanCloudTransmittance } from '../lib/clouds.js'
import { skyRadiance, sunLightAt } from '../lib/scattering.js'
import { directionFromAngles, sunPosition } from '../lib/sun.js'

const fragmentShader = [commonGlsl, atmosphereGlsl, cloudsGlsl, fragMain].join('\n')

/** 品質ごとの積分ステップ数・描画解像度・重ね合わせる枚数 */
const QUALITY = [
  { viewSteps: 12, lightSteps: 6, cloudSteps: 32, cloudLightSteps: 4, scale: 0.55, samples: 8 },
  { viewSteps: 20, lightSteps: 8, cloudSteps: 72, cloudLightSteps: 6, scale: 0.8, samples: 20 },
  { viewSteps: 30, lightSteps: 10, cloudSteps: 112, cloudLightSteps: 8, scale: 1, samples: 32 },
]

/**
 * @param {HTMLCanvasElement} canvas
 */
export function createSky(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: false })
  renderer.setClearColor(0x000000, 1)
  renderer.autoClear = false

  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const uniforms = {
    uForward: { value: new Vector3(0, 0, -1) },
    uRight: { value: new Vector3(1, 0, 0) },
    uUp: { value: new Vector3(0, 1, 0) },
    uTanHalfFov: { value: Math.tan((75 * Math.PI) / 360) },
    uAspect: { value: 1 },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uRayleighScale: { value: 1 },
    uAerosol: { value: 1 },
    uMieG: { value: 0.76 },
    uCoverage: { value: 0.45 },
    uCloudBase: { value: 1.6 },
    uCloudThickness: { value: 1.4 },
    uCloudDensity: { value: 1 },
    uCloudDetail: { value: 1 },
    uCloudSeed: { value: 7 },
    uAmbient: { value: new Vector3() },
    uCloudSunLight: { value: new Vector3() },
    uGroundSunLight: { value: new Vector3() },
    uCloudShadow: { value: 1 },
    uViewSteps: { value: 20 },
    uLightSteps: { value: 8 },
    uCloudSteps: { value: 56 },
    uCloudLightSteps: { value: 6 },
    uUseDebugDir: { value: 0 },
    uDebugDir: { value: new Vector3(0, 1, 0) },
    uFrameSeed: { value: 0 },
  }

  const skyMaterial = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new PlaneGeometry(2, 2)
  scene.add(new Mesh(quad, skyMaterial))

  const displayUniforms = {
    uAccum: { value: null },
    uInvSamples: { value: 1 },
    uExposure: { value: 1 },
  }
  const displayScene = new Scene()
  displayScene.add(
    new Mesh(
      quad,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader,
        fragmentShader: displayFrag,
        uniforms: displayUniforms,
        depthTest: false,
        depthWrite: false,
      }),
    ),
  )

  let quality = QUALITY[1]
  let viewport = new Vector2(1, 1)
  /** @type {WebGLRenderTarget|null} */
  let accum = null
  /** @type {WebGLRenderTarget|null} */
  let debugTarget = null
  let samples = 0
  /** @type {{altitude:number, azimuth:number}} */
  let sun = { altitude: 0, azimuth: 0 }

  function resize() {
    const width = canvas.clientWidth || 1
    const height = canvas.clientHeight || 1
    viewport = new Vector2(width, height)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    renderer.setPixelRatio(1)
    renderer.setSize(width, height, false)
    uniforms.uAspect.value = width / height

    const bufferWidth = Math.max(1, Math.round(width * dpr * quality.scale))
    const bufferHeight = Math.max(1, Math.round(height * dpr * quality.scale))
    accum?.dispose()
    accum = new WebGLRenderTarget(bufferWidth, bufferHeight, {
      type: FloatType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    })
    displayUniforms.uAccum.value = accum.texture
    samples = 0
  }

  /**
   * パラメータを uniform に反映する。
   * 雲や地面を照らす光・空からの散乱光は CPU 参照実装(src/lib/scattering.js)で計算し、
   * 1回だけ求めて渡す(ピクセルごとに計算する必要がない量なので)。
   * @param {Record<string, number>} params
   */
  function setParams(params) {
    const next = QUALITY[Math.round(params.quality)] ?? QUALITY[1]
    const qualityChanged = next !== quality
    quality = next

    const position = sunPosition({
      dayOfYear: params.dayOfYear,
      latitude: params.latitude,
      solarTime: params.solarTime,
    })
    sun = { altitude: position.altitude, azimuth: position.azimuth }
    const sunDir = position.direction
    uniforms.uSunDir.value.set(...sunDir)

    const forward = new Vector3(...directionFromAngles(params.viewElevation, params.viewAzimuth))
    const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize()
    const up = new Vector3().crossVectors(right, forward).normalize()
    uniforms.uForward.value.copy(forward)
    uniforms.uRight.value.copy(right)
    uniforms.uUp.value.copy(up)
    uniforms.uTanHalfFov.value = Math.tan((params.fov * Math.PI) / 360)

    uniforms.uRayleighScale.value = params.rayleighScale
    uniforms.uAerosol.value = params.aerosol
    uniforms.uMieG.value = params.mieG

    uniforms.uCoverage.value = params.coverage
    uniforms.uCloudBase.value = params.cloudBase / 1000
    uniforms.uCloudThickness.value = params.cloudThickness / 1000
    uniforms.uCloudDensity.value = params.cloudDensity
    uniforms.uCloudDetail.value = params.cloudDetail
    uniforms.uCloudSeed.value = params.cloudSeed

    const optics = { sunDir, rayleighScale: params.rayleighScale, aerosol: params.aerosol }
    const ambient = skyRadiance({
      dir: [0, 1, 0],
      mieG: params.mieG,
      viewSteps: 16,
      lightSteps: 8,
      ...optics,
    })
    uniforms.uAmbient.value.set(...ambient)
    uniforms.uCloudSunLight.value.set(
      ...sunLightAt({ height: params.cloudBase + params.cloudThickness / 2, ...optics }),
    )
    uniforms.uGroundSunLight.value.set(...sunLightAt({ height: 0, ...optics }))
    // 地面に届く直射日光は雲に遮られる。遮られ具合は雲の密度場から見積もる。
    uniforms.uCloudShadow.value = meanCloudTransmittance({
      coverage: params.coverage,
      baseAltitude: params.cloudBase,
      thickness: params.cloudThickness,
      density: params.cloudDensity,
      detail: params.cloudDetail,
      seed: params.cloudSeed,
    })

    displayUniforms.uExposure.value = params.exposure
    uniforms.uViewSteps.value = quality.viewSteps
    uniforms.uLightSteps.value = quality.lightSteps
    uniforms.uCloudSteps.value = quality.cloudSteps
    uniforms.uCloudLightSteps.value = quality.cloudLightSteps

    if (qualityChanged) resize()
    // 露出だけの変更でも作り直すが、蓄積のやり直しは1フレームで済む
    samples = 0
  }

  /**
   * 1枚足し込んで表示する。収束したら false を返す。
   * @returns {boolean} まだ足し込む余地があるか
   */
  function step() {
    if (!accum) resize()
    if (samples === 0) {
      renderer.setRenderTarget(accum)
      renderer.clear(true, false, false)
    }

    skyMaterial.blending = samples === 0 ? NoBlending : AdditiveBlending
    uniforms.uFrameSeed.value = samples * 0.618034
    renderer.setRenderTarget(accum)
    renderer.render(scene, camera)
    samples += 1

    displayUniforms.uInvSamples.value = 1 / samples
    renderer.setRenderTarget(null)
    renderer.clear(true, false, false)
    renderer.render(displayScene, camera)

    return samples < quality.samples
  }

  /** 蓄積をやり直す */
  function invalidate() {
    samples = 0
  }

  /**
   * GPU が実際に出した放射輝度を1点だけ読み出す(CPU参照実装との照合用)。
   * 雲は外し、蓄積もトーンマッピングも通さない生の値を返す。
   * @param {[number,number,number]} dir
   * @returns {[number,number,number]}
   */
  function sampleGpuRadiance(dir) {
    if (!debugTarget) debugTarget = new WebGLRenderTarget(1, 1, { type: FloatType })

    const savedCoverage = uniforms.uCoverage.value
    const savedBlending = skyMaterial.blending
    uniforms.uCoverage.value = 0
    uniforms.uUseDebugDir.value = 1
    uniforms.uDebugDir.value.set(...dir)
    skyMaterial.blending = NoBlending

    renderer.setRenderTarget(debugTarget)
    renderer.clear(true, false, false)
    renderer.render(scene, camera)
    const buffer = new Float32Array(4)
    renderer.readRenderTargetPixels(debugTarget, 0, 0, 1, 1, buffer)
    renderer.setRenderTarget(null)

    uniforms.uUseDebugDir.value = 0
    uniforms.uCoverage.value = savedCoverage
    skyMaterial.blending = savedBlending
    samples = 0
    return [buffer[0], buffer[1], buffer[2]]
  }

  resize()

  return {
    renderer,
    uniforms,
    setParams,
    step,
    invalidate,
    resize,
    sampleGpuRadiance,
    get sun() {
      return sun
    },
    get progress() {
      return { samples, total: quality.samples }
    },
    get steps() {
      return { viewSteps: uniforms.uViewSteps.value, lightSteps: uniforms.uLightSteps.value }
    },
    get size() {
      return viewport
    },
  }
}
