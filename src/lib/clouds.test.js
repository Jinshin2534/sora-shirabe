import { describe, expect, it } from 'vitest'
import { cloudDensity, fbm, layerWindow, meanCloudTransmittance } from './clouds.js'

const params = (over = {}) => ({
  coverage: 0.5,
  baseAltitude: 1500,
  thickness: 1200,
  density: 1,
  detail: 1,
  seed: 1,
  ...over,
})

describe('layerWindow', () => {
  it('層の外では0', () => {
    expect(layerWindow(0, 1000, 1000)).toBe(0)
    expect(layerWindow(3000, 1000, 1000)).toBe(0)
  })

  it('層の中央で1になる', () => {
    expect(layerWindow(1500, 1000, 1000)).toBeCloseTo(1, 6)
  })

  it('雲底と雲頂で0に落ちる', () => {
    expect(layerWindow(1000, 1000, 1000)).toBeCloseTo(0, 6)
    expect(layerWindow(2000, 1000, 1000)).toBeCloseTo(0, 6)
  })

  it('厚みが0以下なら常に0', () => {
    expect(layerWindow(1500, 1000, 0)).toBe(0)
    expect(layerWindow(1500, 1000, -100)).toBe(0)
  })
})

describe('fbm', () => {
  it('0以上1以下', () => {
    for (let i = 0; i < 50; i += 1) {
      const v = fbm(i * 0.37, i * 1.13, i * 2.71, 1)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })

  it('同じ入力なら決定的', () => {
    expect(fbm(1.5, 2.5, 3.5, 7)).toBe(fbm(1.5, 2.5, 3.5, 7))
  })

  it('シードが違えば値が変わる', () => {
    expect(fbm(1.5, 2.5, 3.5, 1)).not.toBeCloseTo(fbm(1.5, 2.5, 3.5, 2), 6)
  })

  it('連続している(近い点の値は近い)', () => {
    const a = fbm(4, 4, 4, 3)
    const b = fbm(4.001, 4, 4, 3)
    expect(Math.abs(a - b)).toBeLessThan(0.05)
  })
})

describe('cloudDensity', () => {
  it('被覆率0ならどこでも0', () => {
    const p = params({ coverage: 0 })
    for (let h = 0; h < 4000; h += 250) {
      expect(cloudDensity([100, h, -50], p)).toBe(0)
    }
  })

  it('雲層の外では0', () => {
    const p = params({ coverage: 1, baseAltitude: 1500, thickness: 1000 })
    expect(cloudDensity([0, 500, 0], p)).toBe(0)
    expect(cloudDensity([0, 3000, 0], p)).toBe(0)
  })

  it('被覆率を上げると平均密度が増える', () => {
    const mean = (coverage) => {
      let sum = 0
      let n = 0
      for (let x = -6000; x <= 6000; x += 600) {
        for (let z = -6000; z <= 6000; z += 600) {
          sum += cloudDensity([x, 2100, z], params({ coverage }))
          n += 1
        }
      }
      return sum / n
    }
    const values = [0.2, 0.5, 0.8, 1].map(mean)
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeGreaterThan(values[i - 1])
    }
  })

  it('密度は常に非負かつ有限', () => {
    const p = params({ coverage: 0.9, density: 3 })
    for (let x = -3000; x <= 3000; x += 700) {
      for (let h = 1000; h <= 3000; h += 250) {
        const d = cloudDensity([x, h, x * 0.5], p)
        expect(Number.isFinite(d)).toBe(true)
        expect(d).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('密度倍率に比例する', () => {
    const pos = [1234, 2100, -567]
    const single = cloudDensity(pos, params({ coverage: 1, density: 1 }))
    const double = cloudDensity(pos, params({ coverage: 1, density: 2 }))
    expect(double).toBeCloseTo(single * 2, 10)
  })

  it('雲底高度を上げると雲もついてくる', () => {
    const low = params({ coverage: 1, baseAltitude: 1000, thickness: 800 })
    const high = params({ coverage: 1, baseAltitude: 4000, thickness: 800 })
    expect(cloudDensity([500, 1400, 500], low)).toBeGreaterThan(0)
    expect(cloudDensity([500, 1400, 500], high)).toBe(0)
    expect(cloudDensity([500, 4400, 500], high)).toBeGreaterThan(0)
  })
})

describe('meanCloudTransmittance', () => {
  it('雲がなければ全部通る', () => {
    expect(meanCloudTransmittance(params({ coverage: 0 }))).toBe(1)
    expect(meanCloudTransmittance(params({ density: 0 }))).toBe(1)
  })

  it('雲量を上げるほど通らなくなる', () => {
    const values = [0.2, 0.5, 0.8, 1].map((coverage) =>
      meanCloudTransmittance(params({ coverage })),
    )
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeLessThan(values[i - 1])
    }
  })

  it('厚く濃い雲はほとんど通さない', () => {
    const overcast = meanCloudTransmittance(
      params({ coverage: 1, thickness: 3200, density: 2 }),
    )
    expect(overcast).toBeLessThan(0.05)
  })

  it('常に0以上1以下', () => {
    for (const coverage of [0.1, 0.4, 0.7, 1]) {
      const t = meanCloudTransmittance(params({ coverage }))
      expect(t).toBeGreaterThanOrEqual(0)
      expect(t).toBeLessThanOrEqual(1)
    }
  })
})
