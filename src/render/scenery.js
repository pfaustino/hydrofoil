import * as THREE from 'three';

export const ISLAND = { x: 58, z: 86, radius: 14 };
export const BUOY_STEP = 40;
export const BUOY_RADIUS = 4;
/** Close enough to tag a mark. Wider than the clip hide, so the can is still visible. */
export const TAG_RADIUS = 3.5;

export function buoyKey(ix, iz) {
  return `${ix},${iz}`;
}

function onIsland(x, z) {
  const dx = x - ISLAND.x;
  const dz = z - ISLAND.z;
  return dx * dx + dz * dz < (ISLAND.radius + 3) ** 2;
}

/** Marks whose cell center is inside the tag radius. Island cells are not marks. */
export function buoysInReach(x, z) {
  const cells = buoyWindow(x, z);
  const r2 = TAG_RADIUS * TAG_RADIUS;
  const hits = [];
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    if (onIsland(cell.x, cell.z)) continue;
    const dx = cell.x - x;
    const dz = cell.z - z;
    if (dx * dx + dz * dz <= r2) hits.push(cell);
  }
  return hits;
}

/** Remember which marks the board is already touching, without awarding them. */
export function seedBuoyReach(x, z, near) {
  near.clear();
  const hits = buoysInReach(x, z);
  for (let i = 0; i < hits.length; i += 1) near.add(buoyKey(hits[i].ix, hits[i].iz));
}

/**
 * One point the first time the board enters a mark.
 * `near` is the set of keys occupied last frame; it is replaced with this frame.
 */
export function tagBuoys(x, z, tagged, near) {
  const hits = buoysInReach(x, z);
  const now = new Set();
  let gained = 0;
  for (let i = 0; i < hits.length; i += 1) {
    const key = buoyKey(hits[i].ix, hits[i].iz);
    now.add(key);
    if (near.has(key) || tagged.has(key)) continue;
    tagged.add(key);
    gained += 1;
  }
  near.clear();
  now.forEach((key) => near.add(key));
  return gained;
}

/** World-locked buoy cells around a point. Lines run with both axes, and the window follows the board. */
export function buoyWindow(x, z) {
  const cx = Math.round(x / BUOY_STEP);
  const cz = Math.round(z / BUOY_STEP);
  const cells = [];
  for (let dz = -BUOY_RADIUS; dz <= BUOY_RADIUS; dz += 1) {
    for (let dx = -BUOY_RADIUS; dx <= BUOY_RADIUS; dx += 1) {
      const ix = cx + dx;
      const iz = cz + dz;
      cells.push({ ix, iz, x: ix * BUOY_STEP, z: iz * BUOY_STEP });
    }
  }
  return cells;
}

function rock(radius, height, color, x, z) {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(radius, height, 7),
    new THREE.MeshStandardMaterial({ color, roughness: 0.92 }),
  );
  mesh.position.set(x, height * 0.35, z);
  return mesh;
}

export function createScenery() {
  const group = new THREE.Group();
  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND.radius, ISLAND.radius * 1.08, 1.4, 20),
    new THREE.MeshStandardMaterial({ color: 0xc4b091, roughness: 0.95 }),
  );
  sand.position.set(ISLAND.x, 0.2, ISLAND.z);
  group.add(sand);
  group.add(rock(4.2, 5.5, 0x8d7b68, ISLAND.x - 1, ISLAND.z + 1));
  group.add(rock(2.4, 3.2, 0x6f6256, ISLAND.x + 4, ISLAND.z - 2));
  group.add(rock(1.6, 2.2, 0x7e7264, ISLAND.x - 4, ISLAND.z - 3));

  const far = new THREE.Mesh(
    new THREE.ConeGeometry(9, 7, 8),
    new THREE.MeshStandardMaterial({ color: 0x7f7468, roughness: 1 }),
  );
  far.position.set(-80, 3.2, 160);
  far.material.color.set(0xc2b5a4);
  group.add(far);

  const canGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.1, 8);
  const bandGeo = new THREE.CylinderGeometry(0.47, 0.47, 0.16, 8);
  const red = new THREE.MeshStandardMaterial({ color: 0xd94a32, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd7b15a, roughness: 0.35, metalness: 0.2 });
  const buoys = [];
  const count = buoyWindow(0, 0).length;
  for (let i = 0; i < count; i += 1) {
    const buoy = new THREE.Group();
    const body = new THREE.Mesh(canGeo, red);
    body.position.y = 0.4;
    const band = new THREE.Mesh(bandGeo, white);
    band.position.y = 0.55;
    buoy.add(body, band);
    group.add(buoy);
    buoys.push({ mesh: buoy, body, band });
  }

  return {
    group,
    update(sampleFn, time, x = 0, z = 0, tagged = null) {
      const cells = buoyWindow(x, z);
      for (let i = 0; i < buoys.length; i += 1) {
        const b = buoys[i];
        const cell = cells[i];
        const nearBoard = (cell.x - x) ** 2 + (cell.z - z) ** 2 < 2.89;
        const dx = cell.x - ISLAND.x;
        const dz = cell.z - ISLAND.z;
        const onIslandCell = dx * dx + dz * dz < (ISLAND.radius + 3) ** 2;
        if (nearBoard || onIslandCell) {
          b.mesh.visible = false;
          continue;
        }
        b.mesh.visible = true;
        const done = tagged !== null && tagged.has(buoyKey(cell.ix, cell.iz));
        const northSouth = (cell.ix & 1) === 0;
        const rangeMark = cell.ix % 4 === 0 && cell.iz % 4 === 0;
        b.body.material = done ? gold : (northSouth ? red : white);
        b.band.material = done ? white : (rangeMark ? gold : (northSouth ? white : red));
        b.mesh.scale.setScalar(!done && rangeMark ? 1.4 : 1);
        const sea = sampleFn(cell.x, cell.z);
        b.mesh.position.set(
          cell.x + sea.dispX,
          sea.height + Math.sin(time * 1.4 + cell.ix * 0.6 + cell.iz) * 0.05,
          cell.z + sea.dispZ,
        );
      }
      const shore = sampleFn(ISLAND.x, ISLAND.z);
      sand.position.y = shore.height - 0.4;
    },
  };
}
