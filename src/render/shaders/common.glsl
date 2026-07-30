// 大気モデルの定数と共通関数。
// 単位は km(float の精度を考えて m ではなく km で計算する)。
// 値は src/lib/constants.js と一致させること。

#define PI 3.141592653589793

const float PLANET_RADIUS = 6371.0;
const float ATMOSPHERE_RADIUS = 6431.0;
const float H_RAYLEIGH = 8.0;
const float H_MIE = 1.2;
const vec3 BETA_RAYLEIGH = vec3(5.802e-3, 13.558e-3, 33.1e-3); // 1/km
const float BETA_MIE = 21.0e-3;                                 // 1/km
const float MIE_EXTINCTION_FACTOR = 1.1;
const float SUN_INTENSITY = 22.0;
const float EYE_HEIGHT = 0.002;

const int MAX_STEPS = 128;

bool raySphere(vec3 origin, vec3 dir, float radius, out float tNear, out float tFar) {
  float b = dot(origin, dir);
  float c = dot(origin, origin) - radius * radius;
  float disc = b * b - c;
  if (disc < 0.0) return false;
  float s = sqrt(disc);
  tNear = -b - s;
  tFar = -b + s;
  return true;
}

float rayleighPhase(float mu) {
  return 3.0 / (16.0 * PI) * (1.0 + mu * mu);
}

float miePhase(float mu, float g) {
  float gg = g * g;
  float d = 1.0 + gg - 2.0 * g * mu;
  return (1.0 - gg) / (4.0 * PI) / max(1e-6, d * sqrt(max(1e-6, d)));
}

// 視点近くにサンプルを寄せる分割(空気の密度は指数的に減るため)
void sampleSpan(int index, int steps, float pathLength, out float t, out float segment) {
  float u0 = float(index) / float(steps);
  float u1 = float(index + 1) / float(steps);
  float t0 = u0 * u0 * pathLength;
  float t1 = u1 * u1 * pathLength;
  t = (t0 + t1) * 0.5;
  segment = t1 - t0;
}
