import { describe, expect, it } from 'vitest'
import { sunEvents, sunPosition } from './sun.js'

const SUMMER_SOLSTICE = 172 // 6月21日
const WINTER_SOLSTICE = 355 // 12月21日
const EQUINOX = 80 // 3月21日

describe('sunPosition', () => {
  it('夏至・北緯35度の正午で高度が約78度になる', () => {
    const { altitude } = sunPosition({ dayOfYear: SUMMER_SOLSTICE, latitude: 35, solarTime: 12 })
    expect(altitude).toBeGreaterThan(77.5)
    expect(altitude).toBeLessThan(79.5)
  })

  it('冬至・北緯35度の正午は夏至よりずっと低い(約31度)', () => {
    const { altitude } = sunPosition({ dayOfYear: WINTER_SOLSTICE, latitude: 35, solarTime: 12 })
    expect(altitude).toBeGreaterThan(30)
    expect(altitude).toBeLessThan(33)
  })

  it('春分の赤道正午はほぼ天頂', () => {
    const { altitude } = sunPosition({ dayOfYear: EQUINOX, latitude: 0, solarTime: 12 })
    expect(altitude).toBeGreaterThan(89)
  })

  it('正午をはさんで高度が対称になる', () => {
    const morning = sunPosition({ dayOfYear: SUMMER_SOLSTICE, latitude: 35, solarTime: 10 })
    const afternoon = sunPosition({ dayOfYear: SUMMER_SOLSTICE, latitude: 35, solarTime: 14 })
    expect(morning.altitude).toBeCloseTo(afternoon.altitude, 6)
  })

  it('北半球の正午は太陽が南にある', () => {
    const { azimuth } = sunPosition({ dayOfYear: SUMMER_SOLSTICE, latitude: 35, solarTime: 12 })
    expect(azimuth).toBeCloseTo(180, 0)
  })

  it('午前は東寄り、午後は西寄りになる', () => {
    const morning = sunPosition({ dayOfYear: EQUINOX, latitude: 35, solarTime: 8 })
    const afternoon = sunPosition({ dayOfYear: EQUINOX, latitude: 35, solarTime: 16 })
    expect(morning.azimuth).toBeLessThan(180)
    expect(afternoon.azimuth).toBeGreaterThan(180)
  })

  it('深夜は地平線の下にある', () => {
    const { altitude } = sunPosition({ dayOfYear: EQUINOX, latitude: 35, solarTime: 0 })
    expect(altitude).toBeLessThan(0)
  })

  it('方向ベクトルは単位ベクトルで、y成分が高度のsinに一致する', () => {
    const { direction, altitude } = sunPosition({ dayOfYear: 200, latitude: 45, solarTime: 15 })
    const [x, y, z] = direction
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 10)
    expect(y).toBeCloseTo(Math.sin((altitude * Math.PI) / 180), 10)
  })

  it('午後は方向ベクトルが西(x負)を向く', () => {
    const { direction } = sunPosition({ dayOfYear: EQUINOX, latitude: 35, solarTime: 16 })
    expect(direction[0]).toBeLessThan(0)
  })

  it('南半球の正午は太陽が北にある', () => {
    const { azimuth } = sunPosition({ dayOfYear: SUMMER_SOLSTICE, latitude: -35, solarTime: 12 })
    expect(Math.min(azimuth, 360 - azimuth)).toBeCloseTo(0, 0)
  })
})

describe('sunEvents', () => {
  it('春分はどこでもほぼ6時と18時', () => {
    const events = sunEvents({ dayOfYear: EQUINOX, latitude: 35 })
    expect(events.sunrise).toBeCloseTo(6, 1)
    expect(events.sunset).toBeCloseTo(18, 1)
  })

  it('夏の北半球は昼が長い', () => {
    const summer = sunEvents({ dayOfYear: SUMMER_SOLSTICE, latitude: 35 })
    const winter = sunEvents({ dayOfYear: WINTER_SOLSTICE, latitude: 35 })
    expect(summer.sunset - summer.sunrise).toBeGreaterThan(winter.sunset - winter.sunrise)
  })

  it('正午をはさんで対称', () => {
    const { sunrise, sunset } = sunEvents({ dayOfYear: 100, latitude: 45 })
    expect(12 - sunrise).toBeCloseTo(sunset - 12, 10)
  })

  it('白夜では null', () => {
    expect(sunEvents({ dayOfYear: SUMMER_SOLSTICE, latitude: 80 })).toBeNull()
  })

  it('日の出時刻の太陽高度はほぼ0', () => {
    const { sunrise } = sunEvents({ dayOfYear: 200, latitude: 40 })
    const { altitude } = sunPosition({ dayOfYear: 200, latitude: 40, solarTime: sunrise })
    expect(Math.abs(altitude)).toBeLessThan(0.5)
  })
})
