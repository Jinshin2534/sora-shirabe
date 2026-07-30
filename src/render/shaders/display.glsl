// 表示パス。重ね合わせた放射輝度を平均し、露出をかけてトーンマッピングする。
// 空の計算はここでは一切しない。

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAccum;
uniform float uInvSamples;
uniform float uExposure;

vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 radiance = texture(uAccum, vUv).rgb * uInvSamples;
  vec3 color = acesFilmic(radiance * uExposure);
  // バンディング対策のディザ
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  fragColor = vec4(color + dither / 255.0, 1.0);
}
