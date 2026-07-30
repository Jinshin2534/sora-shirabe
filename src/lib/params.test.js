import { describe, expect, it } from 'vitest'
import { DEFAULTS, PARAM_SPECS, clampParams, formatDayOfYear, parseQuery, toQuery } from './params.js'

describe('PARAM_SPECS', () => {
  it('すべての項目に既定値があり、範囲内に収まっている', () => {
    for (const spec of PARAM_SPECS) {
      const value = DEFAULTS[spec.key]
      expect(typeof value, spec.key).toBe('number')
      expect(value, spec.key).toBeGreaterThanOrEqual(spec.min)
      expect(value, spec.key).toBeLessThanOrEqual(spec.max)
    }
  })

  it('URLキーが重複していない', () => {
    const keys = PARAM_SPECS.map((s) => s.q)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('clampParams', () => {
  it('範囲外の値を範囲内に丸める', () => {
    const p = clampParams({ latitude: 999, aerosol: -5 })
    expect(p.latitude).toBe(PARAM_SPECS.find((s) => s.key === 'latitude').max)
    expect(p.aerosol).toBe(PARAM_SPECS.find((s) => s.key === 'aerosol').min)
  })

  it('未知のキーは落とす', () => {
    const p = clampParams({ nonsense: 1 })
    expect(p.nonsense).toBeUndefined()
  })

  it('数値でない値は既定値のままにする', () => {
    const p = clampParams({ latitude: 'あ', aerosol: NaN, exposure: null })
    expect(p.latitude).toBe(DEFAULTS.latitude)
    expect(p.aerosol).toBe(DEFAULTS.aerosol)
    expect(p.exposure).toBe(DEFAULTS.exposure)
  })

  it('渡していない項目は既定値で埋まる', () => {
    const p = clampParams({})
    expect(p).toEqual(DEFAULTS)
  })
})

describe('toQuery / parseQuery', () => {
  it('既定値のままならクエリは空', () => {
    expect(toQuery(DEFAULTS)).toBe('')
  })

  it('変えた項目だけがクエリに乗る', () => {
    const q = toQuery({ ...DEFAULTS, latitude: 12 })
    expect(q).toBe('lat=12')
  })

  it('往復して値が一致する', () => {
    const original = clampParams({
      dayOfYear: 300,
      latitude: -12.5,
      solarTime: 6.25,
      aerosol: 3.5,
      coverage: 0.8,
      cloudBase: 2500,
      exposure: 1.75,
    })
    const restored = parseQuery(toQuery(original))
    expect(restored).toEqual(original)
  })

  it('先頭の ? があっても読める', () => {
    expect(parseQuery('?lat=40').latitude).toBe(40)
  })

  it('空文字なら既定値', () => {
    expect(parseQuery('')).toEqual(DEFAULTS)
  })

  it('知らないキーや壊れた値は無視して既定値を返す', () => {
    const p = parseQuery('lat=abc&zzz=1')
    expect(p.latitude).toBe(DEFAULTS.latitude)
    expect(p).toEqual(DEFAULTS)
  })

  it('範囲外の値はクランプして読む', () => {
    expect(parseQuery('lat=1000').latitude).toBe(PARAM_SPECS.find((s) => s.key === 'latitude').max)
  })
})

describe('formatDayOfYear', () => {
  it('通日を月日に直す', () => {
    expect(formatDayOfYear(1)).toBe('1月1日')
    expect(formatDayOfYear(32)).toBe('2月1日')
    expect(formatDayOfYear(172)).toBe('6月21日')
    expect(formatDayOfYear(365)).toBe('12月31日')
  })

  it('範囲外でも壊れない', () => {
    expect(formatDayOfYear(0)).toBe('1月1日')
    expect(formatDayOfYear(400)).toBe('12月31日')
  })
})
