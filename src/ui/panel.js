// パラメータパネル。スライダを組み立て、値の表示を更新するだけの層。
// 状態は持たず、変更は onChange で呼び出し側に返す。

import { PARAM_SPECS } from '../lib/params.js'
import { PRESETS } from '../lib/presets.js'

const GROUP_ORDER = ['太陽', '大気', '雲', '視点']

/**
 * @param {HTMLElement} root
 * @param {{onChange:(key:string, value:number)=>void, onPreset:(index:number)=>void}} handlers
 */
export function createPanel(root, { onChange, onPreset }) {
  /** @type {Map<string, {input:HTMLInputElement, value:HTMLElement}>} */
  const controls = new Map()

  const presetSection = document.createElement('section')
  presetSection.className = 'group'
  presetSection.innerHTML = '<h2>プリセット</h2>'
  const presetList = document.createElement('div')
  presetList.className = 'presets'
  PRESETS.forEach((preset, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'preset'
    button.textContent = preset.name
    button.title = preset.note
    button.addEventListener('click', () => onPreset(index))
    presetList.append(button)
  })
  presetSection.append(presetList)
  root.append(presetSection)

  for (const groupName of GROUP_ORDER) {
    const section = document.createElement('section')
    section.className = 'group'
    const heading = document.createElement('h2')
    heading.textContent = groupName
    section.append(heading)

    for (const spec of PARAM_SPECS.filter((s) => s.group === groupName)) {
      const row = document.createElement('div')
      row.className = 'row'

      const label = document.createElement('label')
      label.className = 'label'
      label.htmlFor = `param-${spec.key}`
      label.textContent = spec.label

      const value = document.createElement('span')
      value.className = 'value'

      const input = document.createElement('input')
      input.type = 'range'
      input.id = `param-${spec.key}`
      input.min = String(spec.min)
      input.max = String(spec.max)
      input.step = String(spec.step)
      input.addEventListener('input', () => onChange(spec.key, Number(input.value)))

      row.append(label, value, input)
      if (spec.hint) {
        const hint = document.createElement('p')
        hint.className = 'hint'
        hint.textContent = spec.hint
        row.append(hint)
      }
      section.append(row)
      controls.set(spec.key, { input, value })
    }
    root.append(section)
  }

  /**
   * 表示をパラメータに合わせる
   * @param {Record<string, number>} params
   */
  function sync(params) {
    for (const spec of PARAM_SPECS) {
      const control = controls.get(spec.key)
      if (!control) continue
      const raw = params[spec.key]
      if (document.activeElement !== control.input) control.input.value = String(raw)
      control.value.textContent = spec.format ? spec.format(raw) : String(raw)
    }
  }

  return { sync }
}
