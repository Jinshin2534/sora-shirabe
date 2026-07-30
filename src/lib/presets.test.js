import { describe, expect, it } from 'vitest'
import { PRESETS } from './presets.js'
import { PARAM_SPECS, clampParams, specOf } from './params.js'

describe('PRESETS', () => {
  it('名前が重複していない', () => {
    const names = PRESETS.map((p) => p.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('すべてのプリセットに説明がある', () => {
    for (const preset of PRESETS) {
      expect(preset.note.length, preset.name).toBeGreaterThan(0)
    }
  })

  it('知らないキーを含まない', () => {
    const known = new Set(PARAM_SPECS.map((s) => s.key))
    for (const preset of PRESETS) {
      for (const key of Object.keys(preset.params)) {
        expect(known.has(key), `${preset.name}: ${key}`).toBe(true)
      }
    }
  })

  it('すべての値が範囲内にある(クランプで変化しない)', () => {
    for (const preset of PRESETS) {
      for (const [key, value] of Object.entries(preset.params)) {
        const spec = specOf(key)
        expect(value, `${preset.name}: ${key}`).toBeGreaterThanOrEqual(spec.min)
        expect(value, `${preset.name}: ${key}`).toBeLessThanOrEqual(spec.max)
      }
      const applied = clampParams(preset.params)
      for (const [key, value] of Object.entries(preset.params)) {
        expect(applied[key], `${preset.name}: ${key}`).toBe(value)
      }
    }
  })
})
