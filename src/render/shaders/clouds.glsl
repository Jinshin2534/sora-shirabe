// ボリューメトリック雲。密度場は src/lib/clouds.js と同じ式(単位は km)。
// 雲の中も大気と同じ位相関数で散乱させるので、夕方は雲が赤く染まり、
// 厚い雲の底は自己遮蔽で暗くなる。

const float CLOUD_SCALE = 1.15;      // ノイズ1周期の水平距離 (km)
const float CLOUD_EXTINCTION = 26.0; // 密度1あたりの減衰係数 (1/km)
const float CLOUD_ALBEDO = 0.96;
const float MAX_MARCH = 32.0;        // 地平線方向の光路を打ち切る距離 (km)
const float NOISE_CONTRAST = 2.2;    // ノイズの分布を広げる強さ
const float EDGE_SOFTNESS = 0.30;    // 雲の縁のぼけ具合

float layerWindow(float height, float base, float thickness) {
  if (thickness <= 0.0) return 0.0;
  float u = (height - base) / thickness;
  if (u <= 0.0 || u >= 1.0) return 0.0;
  return sin(PI * u);
}

float cloudHash(vec3 p, float seed) {
  return fract(sin(p.x * 127.1 + p.y * 311.7 + p.z * 74.7 + seed * 43.3) * 43758.5453);
}

float valueNoise(vec3 p, float seed) {
  vec3 i = floor(p);
  vec3 f = p - i;
  f = f * f * (3.0 - 2.0 * f);

  float c000 = cloudHash(i + vec3(0.0, 0.0, 0.0), seed);
  float c100 = cloudHash(i + vec3(1.0, 0.0, 0.0), seed);
  float c010 = cloudHash(i + vec3(0.0, 1.0, 0.0), seed);
  float c110 = cloudHash(i + vec3(1.0, 1.0, 0.0), seed);
  float c001 = cloudHash(i + vec3(0.0, 0.0, 1.0), seed);
  float c101 = cloudHash(i + vec3(1.0, 0.0, 1.0), seed);
  float c011 = cloudHash(i + vec3(0.0, 1.0, 1.0), seed);
  float c111 = cloudHash(i + vec3(1.0, 1.0, 1.0), seed);

  float x00 = mix(c000, c100, f.x);
  float x10 = mix(c010, c110, f.x);
  float x01 = mix(c001, c101, f.x);
  float x11 = mix(c011, c111, f.x);
  return mix(mix(x00, x10, f.y), mix(x01, x11, f.y), f.z);
}

// オクターブごとに座標を回してから拡大する。回さないと格子に沿った
// 箱っぽい塊(バリューノイズの癖)が見えてしまう。
const mat3 OCTAVE_ROTATION = mat3(
  0.00, 0.80, 0.60,
  -0.80, 0.36, -0.48,
  -0.60, -0.48, 0.64
);

float cloudFbm(vec3 p, float seed) {
  float sum = 0.0;
  float amplitude = 0.5;
  float total = 0.0;
  vec3 q = p;
  for (int i = 0; i < 5; i++) {
    sum += valueNoise(q, seed + float(i) * 7.0) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    q = OCTAVE_ROTATION * q * 2.03;
  }
  return sum / total;
}

float cloudDensity(vec3 pos, float coverage, float base, float thickness, float density,
                   float detail, float seed) {
  if (coverage <= 0.0) return 0.0;
  float height = length(pos) - PLANET_RADIUS;
  float window = layerWindow(height, base, thickness);
  if (window <= 0.0) return 0.0;

  float scale = detail / CLOUD_SCALE;
  float noise = cloudFbm(vec3(pos.x * scale, height * scale * 0.65, pos.z * scale), seed);
  // fBm の値は中央に集まるので、分布を広げてから雲量でしきい値を切る。
  // そのままだと霧のようにのっぺりして、雲の塊と青空の切れ目ができない。
  noise = clamp((noise - 0.5) * NOISE_CONTRAST + 0.5, 0.0, 1.0);
  float threshold = 1.0 - coverage;
  float shaped = smoothstep(threshold, threshold + EDGE_SOFTNESS, noise);
  // 雲量を上げきっても濃淡を残す(一面の曇天でも真っ平らにはならない)
  return shaped * (0.72 + 0.28 * noise) * window * density;
}

// 雲の位相関数。前方散乱(太陽を透かした縁が光る)と後方散乱を混ぜる。
float cloudPhase(float mu) {
  return mix(miePhase(mu, 0.8), miePhase(mu, -0.2), 0.4);
}

// 雲の中の多重散乱の近似。単散乱だけだと厚い雲の内部が真っ黒になるので、
// 減衰の効き方が違う2つの項を足して「奥まで回り込む光」を表す。
float cloudShadow(float depth) {
  return 0.62 * exp(-CLOUD_EXTINCTION * depth) + 0.38 * exp(-CLOUD_EXTINCTION * 0.18 * depth);
}

// 視線に沿って雲をレイマーチする。
// sunLight は雲の位置に届く太陽光、ambient は空からの散乱光。
void marchClouds(
  vec3 dir,
  vec3 sunDir,
  vec3 sunLight,
  vec3 ambient,
  float tGround,
  float coverage,
  float base,
  float thickness,
  float density,
  float detail,
  float seed,
  vec3 betaExtinction,
  vec3 haze,
  int steps,
  int lightSteps,
  float jitter,
  out vec3 light,
  out float transmittance
) {
  light = vec3(0.0);
  transmittance = 1.0;
  if (coverage <= 0.0 || density <= 0.0) return;

  vec3 origin = vec3(0.0, PLANET_RADIUS + EYE_HEIGHT, 0.0);

  float bNear, bFar, tNear, tFar;
  bool hitBase = raySphere(origin, dir, PLANET_RADIUS + base, bNear, bFar);
  if (!raySphere(origin, dir, PLANET_RADIUS + base + thickness, tNear, tFar) || tFar <= 0.0) return;

  float entry = (hitBase && bFar > 0.0) ? bFar : 0.0;
  float exitT = tFar;
  if (tGround > 0.0) exitT = min(exitT, tGround);
  exitT = min(exitT, entry + MAX_MARCH);
  if (entry >= exitT) return;

  float marchLength = exitT - entry;
  float stepLength = marchLength / float(steps);
  float lightStep = thickness / float(lightSteps);
  float mu = dot(dir, sunDir);
  float phase = cloudPhase(mu);

  for (int i = 0; i < MAX_STEPS; i++) {
    if (i >= steps) break;
    if (transmittance < 0.003) break;

    // サンプル位置をピクセルごとにずらす。等間隔だと縞になる。
    float travelled = (float(i) + jitter) * stepLength;
    vec3 pos = origin + dir * (entry + travelled);
    float d = cloudDensity(pos, coverage, base, thickness, density, detail, seed);
    if (d <= 0.0) continue;

    // 打ち切り距離の手前でなめらかに消す(硬い切れ目を作らないため)
    d *= 1.0 - smoothstep(MAX_MARCH * 0.5, MAX_MARCH, travelled);
    if (d <= 0.0) continue;

    // 太陽方向の自己遮蔽
    float shadowDepth = 0.0;
    for (int j = 0; j < 16; j++) {
      if (j >= lightSteps) break;
      vec3 sp = pos + sunDir * ((float(j) + jitter) * lightStep);
      shadowDepth += cloudDensity(sp, coverage, base, thickness, density, detail, seed) * lightStep;
    }

    float extinction = CLOUD_EXTINCTION * d;
    float stepTransmittance = exp(-extinction * stepLength);

    vec3 scattered = CLOUD_ALBEDO * (sunLight * cloudShadow(shadowDepth) * phase + ambient * 0.6);

    // 雲と視点の間の空気(空気遠近)。遠い雲は減衰して空の色に溶ける。
    float airDensity = exp(-(length(pos) - PLANET_RADIUS) / H_RAYLEIGH);
    vec3 aerial = exp(-betaExtinction * (entry + travelled) * airDensity);
    vec3 seen = scattered * aerial + haze * (1.0 - aerial);

    // 区間内で解析的に積分する(ステップ数が少なくても破綻しない)
    light += transmittance * seen * (1.0 - stepTransmittance);
    transmittance *= stepTransmittance;
  }
}
