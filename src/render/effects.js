import * as THREE from 'three';

const SPRAY = 280;

function softDot() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createSpray() {
  const positions = new Float32Array(SPRAY * 3);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    map: softDot(),
    color: 0xf4fbff,
    size: 0.18,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.85,
  });
  const points = new THREE.Points(geom, material);
  points.frustumCulled = false;
  const vel = new Float32Array(SPRAY * 3);
  const life = new Float32Array(SPRAY);
  for (let i = 0; i < SPRAY; i += 1) positions[i * 3 + 1] = -30;
  let cursor = 0;

  return {
    points,
    emit(x, y, z, vx, vy, vz, count) {
      const n = Math.min(count, SPRAY);
      for (let i = 0; i < n; i += 1) {
        const p = cursor % SPRAY;
        cursor += 1;
        positions[p * 3] = x + (Math.random() - 0.5) * 0.2;
        positions[p * 3 + 1] = y;
        positions[p * 3 + 2] = z + (Math.random() - 0.5) * 0.2;
        vel[p * 3] = vx + (Math.random() - 0.5) * 0.8;
        vel[p * 3 + 1] = vy + Math.random() * 1.2;
        vel[p * 3 + 2] = vz + (Math.random() - 0.5) * 0.8;
        life[p] = 0.35 + Math.random() * 0.45;
      }
    },
    update(dt) {
      for (let i = 0; i < SPRAY; i += 1) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        vel[i * 3 + 1] -= 6 * dt;
        positions[i * 3] += vel[i * 3] * dt;
        positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
        positions[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (life[i] <= 0) positions[i * 3 + 1] = -20;
      }
      geom.attributes.position.needsUpdate = true;
    },
  };
}

const WAKE = 36;

export function createWake() {
  const positions = new Float32Array(WAKE * 2 * 3);
  const colors = new Float32Array(WAKE * 2 * 4);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const indices = [];
  for (let i = 0; i < WAKE - 1; i += 1) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geom.setIndex(indices);
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const samples = [];

  return {
    mesh,
    push(x, z, wide) {
      const last = samples[samples.length - 1];
      if (last) {
        const dx = x - last.x;
        const dz = z - last.z;
        if (dx * dx + dz * dz < 0.12) return;
      }
      samples.push({ x, z, wide, age: 0 });
      if (samples.length > WAKE) samples.shift();
    },
    update(dt, sampleFn) {
      for (let i = 0; i < samples.length; i += 1) samples[i].age += dt;
      for (let i = 0; i < WAKE; i += 1) {
        const s = samples[i];
        const o = i * 2;
        if (!s) {
          positions[o * 3 + 1] = -10;
          positions[(o + 1) * 3 + 1] = -10;
          continue;
        }
        const sea = sampleFn(s.x, s.z);
        const fade = Math.max(0, 1 - s.age / 2.4);
        const dx = i > 0 && samples[i - 1]
          ? s.x - samples[i - 1].x
          : 0;
        const dz = i > 0 && samples[i - 1]
          ? s.z - samples[i - 1].z
          : 1;
        const len = Math.hypot(dx, dz) || 1;
        const rx = -dz / len;
        const rz = dx / len;
        const half = s.wide * (0.7 + i / WAKE);
        const y = sea.height + 0.035;
        positions[o * 3] = s.x + sea.dispX + rx * half;
        positions[o * 3 + 1] = y;
        positions[o * 3 + 2] = s.z + sea.dispZ + rz * half;
        positions[(o + 1) * 3] = s.x + sea.dispX - rx * half;
        positions[(o + 1) * 3 + 1] = y;
        positions[(o + 1) * 3 + 2] = s.z + sea.dispZ - rz * half;
        for (let k = 0; k < 2; k += 1) {
          const c = (o + k) * 4;
          colors[c] = 0.9;
          colors[c + 1] = 0.95;
          colors[c + 2] = 0.97;
          colors[c + 3] = fade * 0.65;
        }
      }
      geom.attributes.position.needsUpdate = true;
      geom.attributes.color.needsUpdate = true;
    },
  };
}
