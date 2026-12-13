import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const URL = `${import.meta.env.BASE_URL}models/humanfemale_hd.glb`;
const DECK = 0.09;

const _p = new THREE.Quaternion();
const _m = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _dir = new THREE.Vector3();

function stripAnimations(buffer) {
  const src = new DataView(buffer);
  const jsonLen = src.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen)));
  json.animations = [];
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (jsonBytes.length % 4)) % 4;
  const padded = new Uint8Array(jsonBytes.length + pad);
  padded.set(jsonBytes);
  padded.fill(0x20, jsonBytes.length);
  const binStart = 20 + jsonLen;
  const binLen = src.getUint32(binStart, true);
  const binData = new Uint8Array(buffer, binStart + 8, binLen);
  const total = 12 + 8 + padded.length + 8 + binData.length;
  const out = new ArrayBuffer(total);
  const dv = new DataView(out);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, padded.length, true);
  dv.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, padded.length).set(padded);
  const binChunk = 20 + padded.length;
  dv.setUint32(binChunk, binData.length, true);
  dv.setUint32(binChunk + 4, 0x004e4942, true);
  new Uint8Array(out, binChunk + 8, binData.length).set(binData);
  return out;
}

function standIn() {
  const person = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xd2b09a, roughness: 0.72 });
  const suit = new THREE.MeshStandardMaterial({ color: 0x243038, roughness: 0.62 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.46, 4, 8), suit);
  body.position.y = 0.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), skin);
  head.position.y = 1.42;
  person.add(body, head);
  person.position.y = 0.08;
  return person;
}

function bone(root, name) {
  let found = null;
  root.traverse((obj) => {
    if (!found && obj.name === name) found = obj;
  });
  return found;
}

function rotateWorld(part, worldRot) {
  part.parent.getWorldQuaternion(_p);
  _m.copy(_p).invert().multiply(worldRot).multiply(_p);
  part.quaternion.premultiply(_m);
}

function aim(part, child, wanted) {
  part.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _b.sub(_a);
  if (_b.lengthSq() < 1e-8) return;
  _b.normalize();
  if (_b.dot(wanted) > 0.9995) return;
  rotateWorld(part, new THREE.Quaternion().setFromUnitVectors(_b, wanted));
}

function boardDir(root, x, y, z) {
  return _dir.set(x, y, z).normalize().transformDirection(root.matrixWorld).clone();
}

export function createSurfer() {
  const root = new THREE.Group();
  root.name = 'surfer';
  let model = null;
  let rig = null;
  let footLift = 0;

  const loader = new GLTFLoader();
  fetch(URL)
    .then((res) => {
      if (!res.ok) throw new Error(`surfer model ${res.status}`);
      return res.arrayBuffer();
    })
    .then((buffer) => new Promise((resolve, reject) => {
      loader.parse(stripAnimations(buffer), URL, resolve, reject);
    }))
    .then((gltf) => mount(gltf.scene))
    .catch((err) => {
      console.error(err);
      if (!model) root.add(standIn());
    });

  function mount(scene) {
    model = scene;
    model.rotation.y = -Math.PI / 2;
    model.traverse((obj) => {
      if (obj.isMesh) obj.frustumCulled = false;
      if (/EyeGlow/i.test(obj.name)) obj.visible = false;
    });
    root.add(model);
    rig = {
      thighL: bone(model, 'bone_EXP_L1_Leg1Twist1'),
      thighR: bone(model, 'bone_EXP_R1_Leg1Twist1'),
      shinL: bone(model, 'bone_EXP_L1_Leg2Twist1'),
      shinR: bone(model, 'bone_EXP_R1_Leg2Twist1'),
      ankleL: bone(model, 'bone_20'),
      ankleR: bone(model, 'bone_19'),
      armL: bone(model, 'bone_ArmL'),
      armR: bone(model, 'bone_ArmR'),
      elbowL: bone(model, 'bone_ElbowL'),
      elbowR: bone(model, 'bone_ElbowR'),
      handL: bone(model, 'bone_HandL'),
      handR: bone(model, 'bone_HandR'),
    };
    const posed = Object.values(rig);
    for (let i = 0; i < posed.length; i += 1) {
      if (posed[i]) posed[i].userData.bind = posed[i].quaternion.clone();
    }
    root.updateMatrixWorld(true);
    const foot = new THREE.Vector3();
    rig.ankleL.getWorldPosition(foot);
    root.worldToLocal(foot);
    const other = rig.ankleR.getWorldPosition(new THREE.Vector3());
    root.worldToLocal(other);
    footLift = DECK - Math.min(foot.y, other.y);
    model.position.y = footLift;
  }

  function resetPose() {
    const parts = Object.values(rig);
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (part?.userData.bind) part.quaternion.copy(part.userData.bind);
    }
  }

  function update(mode, crouch, aerial) {
    if (!rig) return;
    model.position.y = footLift - crouch * 0.2;
    resetPose();
    root.updateMatrixWorld(true);
    const knee = 0.42 + crouch * 0.7;
    const thigh = boardDir(root, 0, -1, knee);
    aim(rig.thighL, rig.shinL, thigh);
    aim(rig.thighR, rig.shinR, boardDir(root, 0, -1, knee));
    root.updateMatrixWorld(true);
    const shin = boardDir(root, 0, -1, -0.28 - crouch * 0.35);
    aim(rig.shinL, rig.ankleL, shin);
    aim(rig.shinR, rig.ankleR, boardDir(root, 0, -1, -0.28 - crouch * 0.35));
    root.updateMatrixWorld(true);

    let upperL;
    let upperR;
    let foreL;
    let foreR;
    if (aerial) {
      upperL = boardDir(root, 0.35, 0.15, 0.45);
      upperR = boardDir(root, -0.35, 0.15, 0.45);
      foreL = boardDir(root, 0.15, -0.15, 0.35);
      foreR = boardDir(root, -0.15, -0.15, 0.35);
    } else if (mode === 'wing') {
      upperL = boardDir(root, 0.42, 0.88, 0.22);
      upperR = boardDir(root, -0.42, 0.88, 0.22);
      foreL = boardDir(root, 0.14, 0.96, 0.18);
      foreR = boardDir(root, -0.14, 0.96, 0.18);
    } else if (mode === 'sail') {
      upperL = boardDir(root, 0.25, -0.05, 0.95);
      upperR = boardDir(root, -0.45, -0.35, 0.75);
      foreL = boardDir(root, 0.05, -0.15, 1);
      foreR = boardDir(root, -0.15, -0.45, 0.85);
    } else {
      const reach = 0.25 + crouch * 0.85;
      upperL = boardDir(root, 0.7, -0.55, reach);
      upperR = boardDir(root, -0.7, -0.55, reach);
      foreL = boardDir(root, 0.25, -0.85, reach);
      foreR = boardDir(root, -0.25, -0.85, reach);
    }
    aim(rig.armL, rig.elbowL, upperL);
    aim(rig.armR, rig.elbowR, upperR);
    root.updateMatrixWorld(true);
    aim(rig.elbowL, rig.handL, foreL);
    aim(rig.elbowR, rig.handR, foreR);
  }

  return { root, update };
}
