// 全画面クアッドのフラグメントシェーダ。ピクセルごとに視線を作り、
// 大気と雲を積分して色を決める。3Dオブジェクトは存在しない。

in vec2 vUv;
out vec4 fragColor;

uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTanHalfFov;
uniform float uAspect;

uniform vec3 uSunDir;
uniform float uRayleighScale;
uniform float uAerosol;
uniform float uMieG;

uniform float uCoverage;
uniform float uCloudBase;      // km
uniform float uCloudThickness; // km
uniform float uCloudDensity;
uniform float uCloudDetail;
uniform float uCloudSeed;

uniform vec3 uAmbient;        // 空からの散乱光(CPU参照実装で計算)
uniform vec3 uCloudSunLight;  // 雲の高さに届く太陽光
uniform vec3 uGroundSunLight; // 地面に届く太陽光
uniform float uCloudShadow;   // 雲が直射日光を通す割合

uniform int uViewSteps;
uniform int uLightSteps;
uniform int uCloudSteps;
uniform int uCloudLightSteps;

// 1 のとき、画面全体を uDebugDir 方向として描く(CPU参照実装との照合用)
uniform int uUseDebugDir;
uniform vec3 uDebugDir;
// フレームごとに変わる値。サンプル位置をずらして重ね合わせるために使う
uniform float uFrameSeed;

const float GROUND_ALBEDO = 0.045;
const float SUN_DISC_RADIANCE = 2600.0;

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uForward + uRight * (ndc.x * uTanHalfFov * uAspect) + uUp * (ndc.y * uTanHalfFov));
  if (uUseDebugDir == 1) dir = normalize(uDebugDir);

  vec3 sunDir = normalize(uSunDir);

  vec3 inscatter, transmittance;
  float tGround;
  atmosphere(dir, sunDir, uRayleighScale, uAerosol, uMieG, uViewSteps, uLightSteps,
             inscatter, transmittance, tGround);

  // 視線の先にあるもの(地面、または太陽面)
  vec3 background = vec3(0.0);
  if (tGround > 0.0) {
    // 地面の明るさ = アルベド × (太陽の直射 + 空からの照射)。
    // 空からの照射の放射照度は天頂輝度の約 π 倍なので、放射輝度に直すと係数はほぼ1になる。
    background = GROUND_ALBEDO * (uGroundSunLight * uCloudShadow * max(0.0, sunDir.y) / PI + uAmbient);
  } else {
    float mu = dot(dir, sunDir);
    float disc = smoothstep(cos(0.0056), cos(0.0042), mu);
    background = vec3(disc * SUN_DISC_RADIANCE);
  }

  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(23.14, 91.77))) * 7817.31 + uFrameSeed);

  vec3 cloudLight;
  float cloudTransmittance;
  vec3 betaExtinction = BETA_RAYLEIGH * uRayleighScale
                      + BETA_MIE * uAerosol * MIE_EXTINCTION_FACTOR;
  marchClouds(dir, sunDir, uCloudSunLight, uAmbient, tGround,
              uCoverage, uCloudBase, uCloudThickness, uCloudDensity, uCloudDetail, uCloudSeed,
              betaExtinction, inscatter,
              uCloudSteps, uCloudLightSteps, jitter, cloudLight, cloudTransmittance);

  // 雲より手前の大気の散乱光も雲で減衰させる近似
  vec3 radiance = cloudLight + cloudTransmittance * (inscatter + background * transmittance);

  // 出力は線形の放射輝度。露出とトーンマッピングは表示パス(display.frag.glsl)で行う。
  fragColor = vec4(radiance, 1.0);
}
