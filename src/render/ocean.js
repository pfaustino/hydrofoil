import * as THREE from 'three';
import { skyGlsl } from './skyShared.js';

const SIZE = 520;
const SEG = 176;

const vertexShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vHeight;

uniform float uTime;
uniform vec4 uWaveA[8];
uniform vec4 uWaveB[8];

void gerstner(vec2 xz, out vec3 displaced, out vec3 normal, out float foam, out float height) {
  float h = 0.0;
  float dx = 0.0;
  float dz = 0.0;
  float dhdx = 0.0;
  float dhdz = 0.0;
  float jac = 0.0;
  for (int i = 0; i < 8; i++) {
    vec2 dir = uWaveA[i].xy;
    float k = uWaveA[i].z;
    float amp = uWaveA[i].w;
    float omega = uWaveB[i].x;
    float steep = uWaveB[i].y;
    float phase = k * dot(dir, xz) - omega * uTime;
    float s = sin(phase);
    float c = cos(phase);
    h += amp * s;
    dx += steep * amp * dir.x * c;
    dz += steep * amp * dir.y * c;
    dhdx += amp * c * k * dir.x;
    dhdz += amp * c * k * dir.y;
    jac += steep * k * amp * s;
  }
  height = h;
  foam = jac;
  normal = normalize(vec3(-dhdx, 1.0, -dhdz));
  displaced = vec3(xz.x + dx, h, xz.y + dz);
}

void main() {
  vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 displaced;
  vec3 normal;
  float foam;
  float height;
  gerstner(world.xz, displaced, normal, foam, height);
  vWorld = displaced;
  vNormal = normal;
  vFoam = foam;
  vHeight = height;
  gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
}
`;

const fragmentShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying float vFoam;
varying float vHeight;

uniform vec3 uSunDir;
uniform float uTime;
uniform vec3 uHorizon;
uniform float uFade;

${skyGlsl}

void ripple(vec2 xz, out float dhdx, out float dhdz) {
  dhdx = 0.0;
  dhdz = 0.0;
  vec2 d1 = vec2(0.86, 0.32);
  vec2 d2 = vec2(-0.25, 0.92);
  float p1 = dot(d1, xz) * 5.5 - uTime * 1.7;
  float p2 = dot(d2, xz) * 9.0 - uTime * 2.4;
  dhdx += cos(p1) * d1.x * 0.035 + cos(p2) * d2.x * 0.018;
  dhdz += cos(p1) * d1.y * 0.035 + cos(p2) * d2.y * 0.018;
}

void main() {
  float rdx;
  float rdz;
  ripple(vWorld.xz, rdx, rdz);
  vec3 n = normalize(vNormal + vec3(rdx, 0.0, rdz));
  vec3 viewDir = normalize(cameraPosition - vWorld);
  vec3 sun = normalize(uSunDir);
  float ndv = clamp(dot(n, viewDir), 0.0, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 refl = skyColor(reflect(-viewDir, n));

  vec3 deep = vec3(0.004, 0.035, 0.08);
  vec3 shallow = vec3(0.015, 0.3, 0.34);
  float shallowness = clamp(ndv * 0.9 + vHeight * 0.12 + 0.08, 0.0, 1.0);
  vec3 water = mix(deep, shallow, shallowness);
  float wrap = pow(clamp(dot(n, sun) * 0.45 + 0.55, 0.0, 1.0), 1.8);
  water += vec3(0.04, 0.25, 0.2) * wrap * smoothstep(-0.15, 0.6, vHeight) * 0.55;
  float ca = skyNoise(vWorld.xz * 1.35 + vec2(uTime * 0.18, -uTime * 0.11));
  water += vec3(0.1, 0.32, 0.28) * ca * pow(ndv, 2.4) * 0.28;

  vec3 col = mix(water, refl, fres);
  vec3 halfVec = normalize(sun + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 900.0);
  vec3 glintN = normalize(vNormal + vec3(rdx, 0.0, rdz) * 2.4);
  float glint = pow(max(dot(glintN, halfVec), 0.0), 48.0);
  col += vec3(1.0, 0.97, 0.9) * spec * 3.4;
  col += vec3(1.0, 0.9, 0.72) * glint * 0.32;

  float foam = smoothstep(0.38, 1.05, vFoam);
  foam += smoothstep(0.42, 0.95, vHeight) * 0.35;
  foam = clamp(foam, 0.0, 1.0);
  vec3 foamCol = vec3(0.84, 0.9, 0.92);
  col = mix(col, foamCol, foam * (0.4 + 0.45 * fres));

  float dist = distance(vWorld.xz, cameraPosition.xz);
  float fog = 1.0 - exp(-dist * 0.0032);
  float edge = smoothstep(uFade * 0.42, uFade * 0.9, dist);
  col = mix(col, uHorizon, clamp(max(fog, edge), 0.0, 1.0));

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function buildUniforms(field) {
  const uWaveA = [];
  const uWaveB = [];
  for (let i = 0; i < 8; i += 1) {
    const w = field.waves[i];
    uWaveA.push(new THREE.Vector4(
      w ? w.dirX : 0,
      w ? w.dirZ : 0,
      w ? w.k : 1,
      w ? w.amplitude : 0,
    ));
    uWaveB.push(new THREE.Vector4(w ? w.omega : 0, w ? w.steepness : 0, 0, 0));
  }
  return { uWaveA, uWaveB };
}

export function createOcean(field, sun) {
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const base = buildUniforms(field);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(sun[0], sun[1], sun[2]).normalize() },
    uHorizon: { value: new THREE.Color(0xedc29e) },
    uFade: { value: SIZE * 0.5 },
    uWaveA: { value: base.uWaveA },
    uWaveB: { value: base.uWaveB },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = true;
  const cell = SIZE / SEG;

  return {
    mesh,
    follow(x, z) {
      mesh.position.x = Math.floor(x / cell) * cell;
      mesh.position.z = Math.floor(z / cell) * cell;
    },
    setTime(t) {
      uniforms.uTime.value = t;
    },
    setScale(scale) {
      for (let i = 0; i < 8; i += 1) {
        const w = field.waves[i];
        uniforms.uWaveA.value[i].w = w ? w.amplitude * scale : 0;
      }
    },
  };
}
