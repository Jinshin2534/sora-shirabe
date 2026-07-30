// 全画面クアッド。行列変換はしない。
// position / uv などの attribute は three が宣言するので、ここでは宣言しない。
out vec2 vUv;

void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
