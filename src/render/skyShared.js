/** Direction toward the sun. Shared by the sky, the water, and the sun light. */
export const SUN = [-0.52, 0.34, 0.7];

/** Keep this in the water shader and the sky dome so reflections match the sky. */
export const skyGlsl = /* glsl */ `
float skyHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = skyHash(i);
  float b = skyHash(i + vec2(1.0, 0.0));
  float c = skyHash(i + vec2(0.0, 1.0));
  float d = skyHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float skyFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * skyNoise(p);
    p = p * 2.05 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
vec3 skyColor(vec3 rd) {
  vec3 r = normalize(rd);
  float h = r.y;
  vec3 zenith = vec3(0.07, 0.24, 0.58);
  vec3 mid = vec3(0.45, 0.64, 0.88);
  vec3 horizon = vec3(0.97, 0.78, 0.58);
  vec3 below = vec3(0.62, 0.64, 0.66);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.32, h));
  col = mix(col, zenith, smoothstep(0.18, 0.8, h));
  col = mix(col, below, clamp(-h * 1.6, 0.0, 1.0));
  vec3 sun = normalize(uSunDir);
  float sunDisk = pow(max(dot(r, sun), 0.0), 1600.0);
  float glow = pow(max(dot(r, sun), 0.0), 6.0);
  col += vec3(1.0, 0.95, 0.82) * sunDisk * 3.4;
  col += vec3(1.0, 0.58, 0.28) * glow * 0.5;
  if (r.y > 0.02) {
    vec2 cuv = r.xz / (r.y + 0.16) * 0.48;
    cuv += vec2(uTime * 0.005, 0.2);
    float cl = skyFbm(cuv);
    float clouds = smoothstep(0.56, 0.8, cl);
    float shade = smoothstep(0.5, 0.75, skyFbm(cuv + vec2(0.2, -0.08)));
    vec3 cloudCol = mix(vec3(0.93, 0.74, 0.58), vec3(1.0, 0.98, 0.97), shade);
    col = mix(col, cloudCol, clouds * smoothstep(0.0, 0.18, r.y) * 0.9);
  }
  return col;
}
`;
