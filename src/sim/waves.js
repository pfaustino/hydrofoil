import { assert } from '../lib/assert.js';

const G = 9.81;
export const MAX_WAVES = 8;

/**
 * Gerstner swell. Height, horizontal displacement, orbital velocity, and
 * normal are the same formulas uploaded as ocean-shader uniforms.
 * Micro-ripples in the shader are normal-only and are not part of this field.
 */
export function createWaveField(config) {
  assert(config && Array.isArray(config.waves), 'waves-config');
  assert(config.waves.length > 0 && config.waves.length <= MAX_WAVES, 'waves-count');
  const waves = config.waves.map((w, i) => {
    assert(w.length > 0.5 && w.amplitude >= 0, `wave-${i}`);
    const k = (2 * Math.PI) / w.length;
    const amplitude = w.amplitude;
    const omega = Math.sqrt(G * k);
    const steepness = Math.min(Math.max(w.steepness, 0), 1);
    return {
      k,
      amplitude,
      omega,
      dirX: Math.cos(w.dir),
      dirZ: Math.sin(w.dir),
      steepness,
    };
  });
  return { waves };
}

/** Sum of Q*k*A. Above 1 the surface can loop through itself. */
export function waveSteepnessSum(field) {
  let sum = 0;
  for (let i = 0; i < field.waves.length; i += 1) {
    const w = field.waves[i];
    sum += w.steepness * w.k * w.amplitude;
  }
  return sum;
}

export function sampleWaves(field, x, z, t, scale = 1) {
  let height = 0;
  let dispX = 0;
  let dispZ = 0;
  let velX = 0;
  let velY = 0;
  let velZ = 0;
  let dhdx = 0;
  let dhdz = 0;

  const waves = field.waves;
  for (let i = 0; i < waves.length; i += 1) {
    const w = waves[i];
    const A = w.amplitude * scale;
    const phase = w.k * (w.dirX * x + w.dirZ * z) - w.omega * t;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const Q = w.steepness;
    height += A * s;
    dispX += Q * A * w.dirX * c;
    dispZ += Q * A * w.dirZ * c;
    velY += A * c * -w.omega;
    velX += Q * A * w.dirX * s * w.omega;
    velZ += Q * A * w.dirZ * s * w.omega;
    dhdx += A * c * w.k * w.dirX;
    dhdz += A * c * w.k * w.dirZ;
  }

  const nx = -dhdx;
  const ny = 1;
  const nz = -dhdz;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return {
    height,
    dispX,
    dispZ,
    velocity: { x: velX, y: velY, z: velZ },
    normal: { x: nx * inv, y: ny * inv, z: nz * inv },
  };
}
