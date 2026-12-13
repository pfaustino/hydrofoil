import * as THREE from 'three';

const SLOTS = [
  { side: -2.3, fore: 4.0, phase: 0.2 },
  { side: 2.6, fore: 5.2, phase: 2.3 },
  { side: -3.5, fore: 2.9, phase: 4.0 },
];

/** Where a dolphin aims, in the board's frame: side is to the right, fore is ahead. */
export function podOffset(time, index) {
  const slot = SLOTS[index];
  const lead = Math.sin(time * 0.45 + slot.phase) * 1.6;
  return { side: slot.side, fore: slot.fore + lead };
}

function dampAngle(current, target, dt) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * (1 - Math.exp(-5 * dt));
}

function makeDolphin(scale, tint) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.48, metalness: 0.06 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xd5dad6, roughness: 0.62 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x243036, roughness: 0.45 });

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), bodyMat);
  body.scale.set(0.82, 0.7, 2.25);
  root.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bellyMat);
  belly.scale.set(0.7, 0.42, 1.55);
  belly.position.set(0, -0.08, 0.05);
  root.add(belly);

  const beak = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bodyMat);
  beak.scale.set(0.62, 0.38, 2.15);
  beak.position.set(0, 0.02, 0.82);
  root.add(beak);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 5), dark);
  dorsal.position.set(0, 0.26, -0.02);
  root.add(dorsal);

  const tail = new THREE.Group();
  const peduncle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bodyMat);
  peduncle.scale.set(0.45, 0.7, 1.5);
  peduncle.position.z = 0.1;
  tail.add(peduncle);
  const fluke = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), bodyMat);
  fluke.scale.set(2.5, 0.16, 0.62);
  fluke.position.z = -0.1;
  tail.add(fluke);
  tail.position.set(0, 0.02, -0.74);
  root.add(tail);

  const finGeo = new THREE.SphereGeometry(0.09, 6, 5);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, dark);
    fin.scale.set(1.7, 0.18, 0.65);
    fin.position.set(side * 0.26, -0.06, 0.18);
    fin.rotation.z = side * -0.6;
    root.add(fin);
  }

  const eyeGeo = new THREE.SphereGeometry(0.022, 6, 5);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, dark);
    eye.position.set(side * 0.1, 0.07, 0.46);
    root.add(eye);
  }

  root.scale.setScalar(scale);
  return { root, tail };
}

export function createDolphins() {
  const group = new THREE.Group();
  const tints = [0x8b969e, 0x7e8b94, 0x98a3aa];
  const scales = [1.05, 1.22, 0.9];
  const pod = SLOTS.map((slot, index) => {
    const built = makeDolphin(scales[index], tints[index]);
    group.add(built.root);
    built.root.visible = false;
    return {
      ...built,
      phase: slot.phase,
      x: 0,
      z: 0,
      yaw: 0,
      joined: 0,
      leap: 0,
      cool: index * 1.4,
      placed: false,
    };
  });

  return {
    group,
    reset() {
      for (let i = 0; i < pod.length; i += 1) {
        pod[i].placed = false;
        pod[i].joined = 0;
        pod[i].leap = 0;
        pod[i].root.visible = false;
      }
    },
    update(state, sample, dt, time, launched, onLeap) {
      const fwdX = state.forwardX;
      const fwdZ = state.forwardZ;
      const rightX = Math.cos(state.yaw);
      const rightZ = -Math.sin(state.yaw);
      const racing = launched && state.speed > 1.7;

      for (let i = 0; i < pod.length; i += 1) {
        const d = pod[i];
        const aim = podOffset(time, i);
        const aheadX = state.x + fwdX * aim.fore + rightX * aim.side;
        const aheadZ = state.z + fwdZ * aim.fore + rightZ * aim.side;
        const homeX = state.x - fwdX * 9 + rightX * aim.side * 1.4;
        const homeZ = state.z - fwdZ * 9 + rightZ * aim.side * 1.4;
        d.joined = racing
          ? Math.min(1, d.joined + dt * 0.45)
          : Math.max(0, d.joined - dt * 0.35);
        const tx = homeX + (aheadX - homeX) * d.joined;
        const tz = homeZ + (aheadZ - homeZ) * d.joined;

        if (launched && !d.placed) {
          d.x = homeX;
          d.z = homeZ;
          d.yaw = state.yaw;
          d.placed = true;
        }

        const gap = Math.hypot(tx - d.x, tz - d.z);
        const gain = gap > 8 ? 4.2 : 2.8;
        const k = 1 - Math.exp(-gain * dt);
        d.x += (tx - d.x) * k;
        d.z += (tz - d.z) * k;

        d.cool -= dt;
        if (racing && state.foiling && d.joined > 0.8 && d.leap === 0 && d.cool <= 0) {
          if (Math.sin(time * 0.62 + d.phase) > 0.93) {
            d.leap = 0.001;
            d.cool = 5.5;
          }
        }

        const prevLeap = d.leap;
        if (d.leap > 0) {
          d.leap += dt / 0.9;
          if (d.leap >= 1) d.leap = 0;
        }
        const arc = d.leap > 0 ? Math.sin(d.leap * Math.PI) : 0;
        const nose = d.leap > 0 ? Math.cos(d.leap * Math.PI) * 0.85 : 0.04;

        const sea = sample(d.x, d.z);
        if (onLeap && prevLeap < 0.5 && d.leap >= 0.5) {
          onLeap(d.x + sea.dispX, sea.height + 0.15, d.z + sea.dispZ);
        }

        d.root.visible = launched && d.placed;
        d.root.position.set(
          d.x + sea.dispX,
          sea.height - 0.04 + arc * 1.35,
          d.z + sea.dispZ,
        );
        const face = Math.atan2(tx - d.x, tz - d.z);
        d.yaw = gap > 0.4 ? dampAngle(d.yaw, face, dt) : dampAngle(d.yaw, state.yaw, dt);
        d.root.rotation.y = d.yaw;
        d.root.rotation.x = -nose;
        d.root.rotation.z = Math.sin(time * 0.7 + d.phase) * 0.08;
        const wag = 5.5 + Math.min(state.speed, 12) * 0.45;
        d.tail.rotation.x = Math.sin(time * wag + d.phase) * (0.45 + arc * 0.35);
      }
    },
  };
}
