// 大気モデルの物理定数。GLSL 側(src/render/shaders/)と同じ値を使う。
// ここを変えたら shaders/atmosphere.glsl の定義も合わせること。

/** 地球半径 (m) */
export const PLANET_RADIUS = 6371e3

/** 大気の厚み (m) */
export const ATMOSPHERE_HEIGHT = 60e3

/** 大気上端の半径 (m) */
export const ATMOSPHERE_RADIUS = PLANET_RADIUS + ATMOSPHERE_HEIGHT

/** レイリー散乱のスケールハイト (m) */
export const H_RAYLEIGH = 8e3

/** ミー散乱(エアロゾル)のスケールハイト (m) */
export const H_MIE = 1.2e3

/**
 * レイリー散乱係数 (1/m)。RGB の代表波長 680/550/440nm に対する値。
 * 波長の4乗に反比例するので、青が赤の約6倍散乱される = 空が青い理由。
 */
export const BETA_RAYLEIGH = [5.802e-6, 13.558e-6, 33.1e-6]

/** ミー散乱係数の基準値 (1/m)。エアロゾル量に比例させる。 */
export const BETA_MIE = 21e-6

/** ミー散乱の吸収込みの減衰係数は散乱係数の 1.1 倍として扱う */
export const MIE_EXTINCTION_FACTOR = 1.1

/** 太陽光の強さ(表示スケール上の任意単位) */
export const SUN_INTENSITY = 22

/** 視点の高さ (m) */
export const EYE_HEIGHT = 2
