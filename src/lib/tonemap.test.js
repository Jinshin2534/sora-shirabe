import { describe, expect, it } from 'vitest'
import { tonemap } from './tonemap.js'

describe('tonemap', () => {
  it('黒は黒のまま', () => {
    expect(tonemap([0, 0, 0], 1)).toEqual([0, 0, 0])
  })

  it('出力が0以上1以下に収まる', () => {
    for (const v of [0.01, 0.5, 1, 10, 1000]) {
      for (const c of tonemap([v, v, v], 2)) {
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThanOrEqual(1)
      }
    }
  })

  it('入力が増えれば出力も増える(単調)', () => {
    const values = [0.1, 0.3, 1, 3, 10].map((v) => tonemap([v, v, v], 1)[0])
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeGreaterThan(values[i - 1])
    }
  })

  it('露出を上げると明るくなる', () => {
    const dim = tonemap([0.2, 0.2, 0.2], 0.5)[0]
    const bright = tonemap([0.2, 0.2, 0.2], 2)[0]
    expect(bright).toBeGreaterThan(dim)
  })

  it('チャンネルごとに独立して処理される', () => {
    const [r, g, b] = tonemap([0.5, 0.1, 0.9], 1)
    expect(r).toBe(tonemap([0.5, 0.5, 0.5], 1)[0])
    expect(g).toBe(tonemap([0.1, 0.1, 0.1], 1)[0])
    expect(b).toBe(tonemap([0.9, 0.9, 0.9], 1)[0])
  })

  it('負の入力は0に落とす', () => {
    expect(tonemap([-1, -0.5, 0], 1)).toEqual([0, 0, 0])
  })
})
