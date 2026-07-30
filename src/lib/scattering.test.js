import { describe, expect, it } from 'vitest'
import { skyRadiance, sunLightAt } from './scattering.js'

// テストは粗いステップ数で回す(性質の検査には十分)
const FAST = { viewSteps: 12, lightSteps: 6 }

const ZENITH = [0, 1, 0]
const dirAt = (altitudeDeg, azimuthDeg = 180) => {
  const alt = (altitudeDeg * Math.PI) / 180
  const az = (azimuthDeg * Math.PI) / 180
  return [Math.cos(alt) * Math.sin(az), Math.sin(alt), -Math.cos(alt) * Math.cos(az)]
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

describe('skyRadiance', () => {
  it('太陽が高いとき天頂は青が最も強い', () => {
    const [r, g, b] = skyRadiance({ dir: ZENITH, sunDir: ZENITH, ...FAST })
    expect(b).toBeGreaterThan(g)
    expect(g).toBeGreaterThan(r)
  })

  it('レイリー散乱を切ると色が抜けて灰色になる', () => {
    const [r, g, b] = skyRadiance({ dir: ZENITH, sunDir: ZENITH, rayleighScale: 0, ...FAST })
    expect(r).toBeGreaterThan(0)
    expect(g / r).toBeCloseTo(1, 6)
    expect(b / r).toBeCloseTo(1, 6)
  })

  it('レイリー散乱を強めると天頂がより青くなる', () => {
    const weak = skyRadiance({ dir: ZENITH, sunDir: ZENITH, rayleighScale: 0.5, ...FAST })
    const strong = skyRadiance({ dir: ZENITH, sunDir: ZENITH, rayleighScale: 2, ...FAST })
    expect(strong[2] / strong[0]).toBeGreaterThan(weak[2] / weak[0])
  })

  it('太陽が沈むほど太陽方向が赤くなる(R/B比が単調増加)', () => {
    const ratios = [40, 20, 10, 3, 0].map((alt) => {
      const sunDir = dirAt(alt)
      const [r, , b] = skyRadiance({ dir: sunDir, sunDir, ...FAST })
      return r / b
    })
    for (let i = 1; i < ratios.length; i += 1) {
      expect(ratios[i]).toBeGreaterThan(ratios[i - 1])
    }
  })

  it('太陽が高いほど天頂が明るい', () => {
    const values = [5, 20, 45, 90].map((alt) =>
      luminance(skyRadiance({ dir: ZENITH, sunDir: dirAt(alt), ...FAST })),
    )
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeGreaterThan(values[i - 1])
    }
  })

  it('エアロゾルを増やすと太陽近傍が明るくなる(ハロ)', () => {
    const sunDir = dirAt(30)
    const near = dirAt(33)
    const clean = luminance(skyRadiance({ dir: near, sunDir, aerosol: 0.2, ...FAST }))
    const hazy = luminance(skyRadiance({ dir: near, sunDir, aerosol: 4, ...FAST }))
    expect(hazy).toBeGreaterThan(clean)
  })

  it('太陽が地平線下では空が暗い', () => {
    const night = luminance(skyRadiance({ dir: ZENITH, sunDir: dirAt(-20), ...FAST }))
    const day = luminance(skyRadiance({ dir: ZENITH, sunDir: dirAt(20), ...FAST }))
    expect(night).toBeLessThan(day * 0.05)
  })

  it('地平線近くは天頂より白い(光路が長く散乱が飽和する)', () => {
    const sunDir = dirAt(60)
    const zenith = skyRadiance({ dir: ZENITH, sunDir, ...FAST })
    const horizon = skyRadiance({ dir: dirAt(1, 90), sunDir, ...FAST })
    expect(horizon[2] / horizon[0]).toBeLessThan(zenith[2] / zenith[0])
  })

  it('あらゆる視線方向で有限かつ非負', () => {
    const sunDir = dirAt(15)
    for (let alt = -10; alt <= 90; alt += 10) {
      for (let az = 0; az < 360; az += 45) {
        const rgb = skyRadiance({ dir: dirAt(alt, az), sunDir, ...FAST })
        for (const c of rgb) {
          expect(Number.isFinite(c)).toBe(true)
          expect(c).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('視線方向を正規化していなくても結果が変わらない', () => {
    const sunDir = dirAt(30)
    const a = skyRadiance({ dir: [0, 2, 0], sunDir, ...FAST })
    const b = skyRadiance({ dir: ZENITH, sunDir, ...FAST })
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 10))
  })

  it('太陽の周りの散乱は方位について対称', () => {
    const sunDir = dirAt(30, 180)
    const left = skyRadiance({ dir: dirAt(30, 150), sunDir, ...FAST })
    const right = skyRadiance({ dir: dirAt(30, 210), sunDir, ...FAST })
    left.forEach((v, i) => expect(v).toBeCloseTo(right[i], 10))
  })

  it('ステップ数を増やしても結果が概ね収束している', () => {
    const sunDir = dirAt(10)
    const coarse = skyRadiance({ dir: dirAt(20, 180), sunDir, viewSteps: 16, lightSteps: 8 })
    const fine = skyRadiance({ dir: dirAt(20, 180), sunDir, viewSteps: 64, lightSteps: 16 })
    coarse.forEach((v, i) => {
      expect(Math.abs(v - fine[i]) / Math.max(fine[i], 1e-9)).toBeLessThan(0.15)
    })
  })
})

describe('sunLightAt', () => {
  it('太陽が高いほど明るい', () => {
    const low = luminance(sunLightAt({ height: 0, sunDir: dirAt(5) }))
    const high = luminance(sunLightAt({ height: 0, sunDir: dirAt(60) }))
    expect(high).toBeGreaterThan(low)
  })

  it('太陽が低いと赤くなる(夕日の色)', () => {
    const [rLow, , bLow] = sunLightAt({ height: 0, sunDir: dirAt(2) })
    const [rHigh, , bHigh] = sunLightAt({ height: 0, sunDir: dirAt(60) })
    expect(rLow / bLow).toBeGreaterThan(rHigh / bHigh)
  })

  it('太陽が地平線下なら光は届かない', () => {
    expect(sunLightAt({ height: 0, sunDir: dirAt(-10) })).toEqual([0, 0, 0])
  })

  it('高いところほど減衰が少ない', () => {
    const ground = luminance(sunLightAt({ height: 0, sunDir: dirAt(10) }))
    const cloud = luminance(sunLightAt({ height: 3000, sunDir: dirAt(10) }))
    expect(cloud).toBeGreaterThan(ground)
  })

  it('エアロゾルが多いと減る', () => {
    const clean = luminance(sunLightAt({ height: 0, sunDir: dirAt(20), aerosol: 0.2 }))
    const hazy = luminance(sunLightAt({ height: 0, sunDir: dirAt(20), aerosol: 6 }))
    expect(hazy).toBeLessThan(clean)
  })
})
