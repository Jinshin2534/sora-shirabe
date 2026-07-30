// 組み込みプリセット。「まず何をいじればいいか分からない」を防ぐための入口。
// 値は DEFAULTS からの差分で書く。

/** @type {{name:string, note:string, params:Record<string, number>}[]} */
export const PRESETS = [
  {
    name: '真夏の正午',
    note: '太陽が高く、天頂が最も濃い青になる',
    params: { dayOfYear: 200, latitude: 35, solarTime: 12, aerosol: 0.9, coverage: 0.25, viewElevation: 45 },
  },
  {
    name: 'マジックアワー',
    note: '日没直前。低い太陽が雲を下から染める',
    params: {
      dayOfYear: 172,
      solarTime: 19.05,
      aerosol: 1.4,
      coverage: 0.5,
      cloudBase: 2200,
      cloudThickness: 900,
      viewAzimuth: 285,
      viewElevation: 10,
      exposure: 1.4,
    },
  },
  {
    name: '霞んだ都市の空',
    note: 'エアロゾルが多いと青が薄れ、太陽まわりが白く光る',
    params: { solarTime: 9.5, aerosol: 5.5, coverage: 0.15, exposure: 0.8, viewAzimuth: 120 },
  },
  {
    name: '積雲の午後',
    note: '厚い雲の底は自己遮蔽で暗くなる',
    params: {
      solarTime: 14.5,
      coverage: 0.6,
      cloudBase: 1200,
      cloudThickness: 2000,
      cloudDensity: 1,
      cloudDetail: 1.3,
      viewElevation: 25,
      viewAzimuth: 200,
    },
  },
  {
    name: '一面の曇天',
    note: '雲量を上げきると空が見えなくなる',
    params: { solarTime: 11, coverage: 1, cloudBase: 900, cloudThickness: 2400, cloudDensity: 1.4, exposure: 1.8 },
  },
  {
    name: '薄明',
    note: '太陽は地平線の下。上空の空気だけが照らされている',
    params: { solarTime: 19.7, coverage: 0.3, cloudBase: 5000, cloudThickness: 700, exposure: 3.2, viewAzimuth: 285 },
  },
  {
    name: '冬の低い太陽',
    note: '同じ正午でも季節で光路の長さが違う',
    params: { dayOfYear: 355, solarTime: 12, aerosol: 1.6, coverage: 0.35, cloudBase: 2600 },
  },
  {
    name: '高緯度の白夜',
    note: '緯度66度の夏。真夜中でも太陽が沈みきらない',
    params: { dayOfYear: 172, latitude: 66, solarTime: 23.5, coverage: 0.3, exposure: 2, viewAzimuth: 340 },
  },
  {
    name: '青くない空',
    note: 'レイリー散乱を弱めてエアロゾルを増やすと、地球の空でなくなる',
    params: { rayleighScale: 0.12, aerosol: 6, solarTime: 15, coverage: 0.2, exposure: 1.2 },
  },
]
