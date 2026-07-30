// 大気の単散乱。src/lib/scattering.js の移植。
// 視線を分割し、各点で太陽光が視線方向へ散乱される量を積む。
// 太陽光は太陽→サンプル点で減衰し、散乱光はサンプル点→視点でさらに減衰する。

// ある点から太陽方向への光学的深さ。地面に遮られていたら false。
bool sunOpticalDepth(vec3 pos, vec3 sunDir, int steps, out float depthR, out float depthM) {
  depthR = 0.0;
  depthM = 0.0;

  float gNear, gFar;
  if (raySphere(pos, sunDir, PLANET_RADIUS, gNear, gFar) && gNear > 0.0) return false;

  float tNear, tFar;
  if (!raySphere(pos, sunDir, ATMOSPHERE_RADIUS, tNear, tFar) || tFar <= 0.0) return false;

  for (int i = 0; i < MAX_STEPS; i++) {
    if (i >= steps) break;
    float t, segment;
    sampleSpan(i, steps, tFar, t, segment);
    float height = length(pos + sunDir * t) - PLANET_RADIUS;
    if (height < 0.0) return false;
    depthR += exp(-height / H_RAYLEIGH) * segment;
    depthM += exp(-height / H_MIE) * segment;
  }
  return true;
}

// 太陽から地表付近のある点まで届く光の色(減衰後)
vec3 sunLightAt(vec3 pos, vec3 sunDir, float rayleighScale, float aerosol, int steps) {
  float depthR, depthM;
  if (!sunOpticalDepth(pos, sunDir, steps, depthR, depthM)) return vec3(0.0);
  vec3 tau = BETA_RAYLEIGH * rayleighScale * depthR
           + BETA_MIE * aerosol * MIE_EXTINCTION_FACTOR * depthM;
  return exp(-tau) * SUN_INTENSITY;
}

// 視線方向の大気の色。inscatter は散乱光、transmittance は視線方向の透過率、
// tGround は地面までの距離(当たらなければ -1)。
void atmosphere(
  vec3 dir,
  vec3 sunDir,
  float rayleighScale,
  float aerosol,
  float mieG,
  int viewSteps,
  int lightSteps,
  out vec3 inscatter,
  out vec3 transmittance,
  out float tGround
) {
  inscatter = vec3(0.0);
  transmittance = vec3(1.0);
  tGround = -1.0;

  vec3 origin = vec3(0.0, PLANET_RADIUS + EYE_HEIGHT, 0.0);

  float tNear, tFar;
  if (!raySphere(origin, dir, ATMOSPHERE_RADIUS, tNear, tFar) || tFar <= 0.0) return;

  float gNear, gFar;
  if (raySphere(origin, dir, PLANET_RADIUS, gNear, gFar) && gNear > 0.0) tGround = gNear;

  float tMax = tGround > 0.0 ? tGround : tFar;

  vec3 betaR = BETA_RAYLEIGH * rayleighScale;
  float betaM = BETA_MIE * aerosol;
  float betaMExt = betaM * MIE_EXTINCTION_FACTOR;

  float mu = dot(dir, sunDir);
  float phaseR = rayleighPhase(mu);
  float phaseM = miePhase(mu, mieG);

  vec3 sumR = vec3(0.0);
  vec3 sumM = vec3(0.0);
  float viewDepthR = 0.0;
  float viewDepthM = 0.0;

  for (int i = 0; i < MAX_STEPS; i++) {
    if (i >= viewSteps) break;
    float t, segment;
    sampleSpan(i, viewSteps, tMax, t, segment);
    vec3 pos = origin + dir * t;
    float height = length(pos) - PLANET_RADIUS;
    if (height < 0.0) break;

    float dR = exp(-height / H_RAYLEIGH) * segment;
    float dM = exp(-height / H_MIE) * segment;
    viewDepthR += dR;
    viewDepthM += dM;

    float lightR, lightM;
    if (!sunOpticalDepth(pos, sunDir, lightSteps, lightR, lightM)) continue;

    vec3 tau = betaR * (viewDepthR + lightR) + betaMExt * (viewDepthM + lightM);
    vec3 attenuation = exp(-tau);
    sumR += attenuation * dR;
    sumM += attenuation * dM;
  }

  inscatter = SUN_INTENSITY * (sumR * betaR * phaseR + sumM * betaM * phaseM);
  transmittance = exp(-(betaR * viewDepthR + betaMExt * viewDepthM));
}
