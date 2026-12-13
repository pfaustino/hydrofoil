import * as THREE from 'three';
import { createSurfer } from './surfer.js';

const FOIL = 0x8d97a1;
const DECK = 0xf3efe4;

function std(color, roughness, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function sailTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#c4342c';
  g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#f4ead7';
  g.beginPath();
  g.moveTo(30, 40);
  g.lineTo(210, 70);
  g.lineTo(180, 470);
  g.lineTo(48, 450);
  g.fill();
  g.fillStyle = '#c4342c';
  g.font = '700 120px Georgia';
  g.fillText('4', 78, 300);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function boardGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.76);
  shape.bezierCurveTo(0.2, -0.72, 0.27, -0.15, 0.24, 0.2);
  shape.bezierCurveTo(0.2, 0.55, 0.1, 0.82, 0, 0.9);
  shape.bezierCurveTo(-0.1, 0.82, -0.2, 0.55, -0.24, 0.2);
  shape.bezierCurveTo(-0.27, -0.15, -0.2, -0.72, 0, -0.76);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI);
  geo.translate(0, 0.02, 0);
  geo.computeVertexNormals();
  return geo;
}

function wingGeometry(span, chord) {
  const s = new THREE.Shape();
  s.moveTo(0, -chord * 0.42);
  s.quadraticCurveTo(span * 0.48, -chord * 0.15, span * 0.5, chord * 0.02);
  s.quadraticCurveTo(span * 0.42, chord * 0.32, 0, chord * 0.4);
  s.quadraticCurveTo(-span * 0.42, chord * 0.32, -span * 0.5, chord * 0.02);
  s.quadraticCurveTo(-span * 0.48, -chord * 0.15, 0, -chord * 0.42);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function wingPlan(u) {
  const span = Math.sin(u * Math.PI);
  return {
    x: (u - 0.5) * 1.8,
    lead: 0.82 * span ** 0.65,
    trail: 0.05 * span,
    tip: (1 - span) * 0.14,
  };
}

function wingClothTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f3f6f4';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#128f86';
  g.fillRect(0, 0, 512, 36);
  g.fillStyle = '#e36a32';
  g.beginPath();
  g.moveTo(36, 48);
  g.lineTo(210, 44);
  g.lineTo(176, 220);
  g.lineTo(48, 210);
  g.fill();
  g.fillStyle = '#d5eef2';
  g.beginPath();
  g.ellipse(360, 140, 78, 52, -0.25, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#12343a';
  g.lineWidth = 6;
  g.stroke();
  g.strokeStyle = 'rgba(18, 40, 46, 0.35)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(256, 36);
  g.lineTo(256, 256);
  g.moveTo(0, 150);
  g.lineTo(512, 150);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function handheldWing() {
  const group = new THREE.Group();
  const spanSegs = 28;
  const chordSegs = 10;
  const cols = spanSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= chordSegs; i += 1) {
    const v = i / chordSegs;
    for (let j = 0; j <= spanSegs; j += 1) {
      const u = j / spanSegs;
      const p = wingPlan(u);
      const z = p.trail + (p.lead - p.trail) * v;
      const billow = Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.13;
      positions.push(p.x, billow + p.tip * (0.3 + 0.7 * v), z);
      uvs.push(u, v);
    }
  }
  for (let i = 0; i < chordSegs; i += 1) {
    for (let j = 0; j < spanSegs; j += 1) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: wingClothTexture(),
      roughness: 0.72,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
  group.add(cloth);

  const leadPts = [];
  for (let j = 0; j <= 24; j += 1) {
    const p = wingPlan(j / 24);
    leadPts.push(new THREE.Vector3(p.x, 0.05 + p.tip, p.lead));
  }
  const lead = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leadPts), 28, 0.055, 8, false),
    std(0x128f86, 0.42, 0.08),
  );
  group.add(lead);
  const tipMat = std(0x0e6f68, 0.4, 0.08);
  const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), tipMat);
  tipL.position.copy(leadPts[0]);
  const tipR = tipL.clone();
  tipR.position.copy(leadPts[leadPts.length - 1]);
  group.add(tipL, tipR);

  const strut = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0.08),
      new THREE.Vector3(0, 0.1, 0.4),
      new THREE.Vector3(0, 0.06, 0.78),
    ]), 8, 0.018, 6, false),
    std(0x1c2428, 0.45, 0.2),
  );
  group.add(strut);
  const gripMat = std(0x1a1d22, 0.55);
  for (const x of [-0.16, 0.16]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), gripMat);
    grip.position.set(x, 0.08, 0.1);
    group.add(grip);
  }
  return group;
}

export function createCraftView(craft) {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  const hull = new THREE.Mesh(boardGeometry(), std(DECK, 0.42, 0.04));
  group.add(hull);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.72), std(0x1c2328, 0.9));
  pad.position.set(0, 0.055, 0.02);
  group.add(pad);

  const foil = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.86, 8), std(0x22262b, 0.35, 0.4));
  mast.position.y = -0.45;
  foil.add(mast);
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.95, 8), std(FOIL, 0.28, 0.7));
  fuse.rotation.x = Math.PI / 2;
  fuse.position.set(0, craft.front.y, -0.28);
  foil.add(fuse);
  const front = new THREE.Mesh(wingGeometry(0.92, 0.2), std(0xd5dbe3, 0.22, 0.75));
  front.position.set(0, craft.front.y, craft.front.z);
  foil.add(front);
  const stab = new THREE.Mesh(wingGeometry(0.36, 0.09), std(FOIL, 0.25, 0.7));
  stab.position.set(0, craft.stab.y, craft.stab.z);
  foil.add(stab);
  group.add(foil);

  const surfer = createSurfer();
  group.add(surfer.root);

  const sail = new THREE.Group();
  const mastSail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 4.7, 8), std(0xf2f2f2, 0.4));
  mastSail.position.y = 2.4;
  sail.add(mastSail);
  const clothW = 2.15;
  const clothH = 3.9;
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(clothW, clothH, 1, 12),
    new THREE.MeshStandardMaterial({
      map: sailTexture(),
      roughness: 0.65,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
  const pos = cloth.geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const billow = Math.sin(((y + clothH / 2) / clothH) * Math.PI) * 0.42;
    pos.setZ(i, billow);
  }
  cloth.geometry.computeVertexNormals();
  cloth.position.set(clothW / 2, 2.15, 0.12);
  cloth.rotation.y = 0.42;
  sail.add(cloth);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, clothW, 6), std(0x222222, 0.5));
  boom.rotation.z = Math.PI / 2;
  boom.position.set(clothW / 2, 1.2, 0.18);
  sail.add(boom);
  sail.position.set(0, 0.05, 0.05);
  group.add(sail);

  const wing = handheldWing();
  wing.scale.setScalar(1.85);
  wing.position.set(0, 1.68, 0.16);
  wing.rotation.x = -0.5;
  group.add(wing);

  let crouch = 0;
  let mode = 'none';
  let sheet = 1;

  function applyMode(next) {
    mode = next;
    sail.visible = mode === 'sail';
    wing.visible = mode === 'wing';
  }
  applyMode('none');

  return {
    group,
    setMode: applyMode,
    update(pumping, dt, aerial, sheetTarget = 1) {
      const target = aerial || pumping ? 1 : 0;
      crouch += (target - crouch) * Math.min(1, dt * (aerial ? 18 : pumping ? 14 : 8));
      hull.position.y = -crouch * 0.05;
      foil.position.y = -crouch * 0.05;
      if (mode === 'wing') wing.rotation.x = -0.5 + crouch * 0.2;
      else if (mode === 'sail') {
        const aim = Math.max(-1, Math.min(1, sheetTarget));
        sheet += (aim - sheet) * Math.min(1, dt * 2.4);
        sail.scale.x = sheet;
        sail.rotation.z = -0.04 - crouch * 0.08;
      }
      surfer.update(mode, crouch, aerial);
    },
    place(state, dispX, dispZ) {
      group.position.set(state.x + dispX, state.y, state.z + dispZ);
      group.rotation.y = state.yaw;
      group.rotation.x = -state.pitch;
      group.rotation.z = -state.roll;
    },
  };
}
