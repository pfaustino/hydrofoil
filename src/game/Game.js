import * as THREE from 'three';
import craftData from '../../data/craft.json';
import waveData from '../../data/waves.json';
import windData from '../../data/wind.json';
import { createWaveField, sampleWaves } from '../sim/waves.js';
import { createState, stepCraft } from '../sim/step.js';
import { SUN } from '../render/skyShared.js';
import { createOcean } from '../render/ocean.js';
import { createSky } from '../render/sky.js';
import { createCraftView } from '../render/craftView.js';
import { createSpray, createWake } from '../render/effects.js';
import { createScenery, ISLAND, seedBuoyReach, tagBuoys } from '../render/scenery.js';
import { createDolphins } from '../render/dolphins.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createChart } from './chart.js';
import { createAudio } from './audio.js';
import { loadSave, writeSave } from '../save/SaveData.js';

const STEP = 1 / 120;
const MAX_STEPS = 6;

function windVector(time, speedMul) {
  const gust = 1
    + windData.gust * Math.sin(time * 0.37)
    + 0.08 * Math.sin(time * 0.91);
  const dir = windData.dir + 0.08 * Math.sin(time * 0.11);
  const speed = windData.speed * gust * speedMul;
  return {
    x: Math.cos(dir) * speed,
    z: Math.sin(dir) * speed,
    angle: dir,
  };
}

export function createGame(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0xedc29e, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.12, 7000);
  const sun = new THREE.Vector3(SUN[0], SUN[1], SUN[2]).normalize();
  const sunLight = new THREE.DirectionalLight(0xffd7b0, 3.2);
  sunLight.position.copy(sun).multiplyScalar(40);
  scene.add(sunLight);
  scene.add(new THREE.HemisphereLight(0xd5e4f5, 0x3d6a72, 1.05));
  const fill = new THREE.DirectionalLight(0x7eb8b4, 0.35);
  fill.position.set(0.2, -1, 0.4);
  scene.add(fill);

  const waves = createWaveField(waveData);
  const ocean = createOcean(waves, SUN);
  const sky = createSky(SUN);
  const view = createCraftView(craftData);
  const spray = createSpray();
  const wake = createWake();
  const scenery = createScenery();
  const dolphins = createDolphins();
  scene.add(sky.mesh, ocean.mesh, view.group, spray.points, wake.mesh, scenery.group, dolphins.group);

    const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({ color: 0x06202a, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  scene.add(shadow);

  const input = createInput();
  const hud = createHud();
  const chart = createChart();
  const audio = createAudio();
  const saved = loadSave();
  input.setMode(saved.mode);
  hud.setMode(saved.mode);
  view.setMode(saved.mode);

  const world = {
    craft: craftData,
    waves,
    waveScale: 1,
    time: 0,
    windX: windData.speed,
    windZ: 0,
  };
  let state = createState();
  const tagged = new Set();
  const near = new Set();
  let buoyScore = 0;
  seedBuoyReach(state.x, state.z, near);
  let launched = false;
  let shownMode = input.state.mode;
  let frameDt = 1 / 60;
  let frameListener = null;
  let acc = 0;
  let windMul = 1;
  let smoothFov = 58;
  let dip = 0;
  let saveTimer = 0;
  let lastFrame = performance.now();
  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();
  let orbitYaw = -0.32;
  let orbitPitch = 0.14;
  let orbitDrag = null;

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    if (event.target.closest && event.target.closest('button')) return;
    orbitDrag = { x: event.clientX, y: event.clientY };
    canvas.classList.add('is-orbiting');
  });
  window.addEventListener('pointermove', (event) => {
    if (!orbitDrag) return;
    const dx = event.clientX - orbitDrag.x;
    const dy = event.clientY - orbitDrag.y;
    orbitDrag.x = event.clientX;
    orbitDrag.y = event.clientY;
    orbitYaw -= dx * 0.006;
    orbitPitch = Math.max(0.06, Math.min(1.15, orbitPitch - dy * 0.004));
  });
  window.addEventListener('pointerup', () => {
    orbitDrag = null;
    canvas.classList.remove('is-orbiting');
  });
  window.addEventListener('pointercancel', () => {
    orbitDrag = null;
    canvas.classList.remove('is-orbiting');
  });

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  function sample(x, z) {
    return sampleWaves(waves, x, z, world.time, world.waveScale);
  }

  function beach(dt) {
    const dx = state.x - ISLAND.x;
    const dz = state.z - ISLAND.z;
    if (dx * dx + dz * dz > ISLAND.radius * ISLAND.radius) return;
    if (state.rideHeight > 0.8) return;
    const k = Math.exp(-3 * dt);
    state.vx *= k;
    state.vz *= k;
  }

  function persist() {
    const knots = state.speed * 1.943844;
    if (state.distance > saved.bestDistance) saved.bestDistance = state.distance;
    if (knots > saved.bestKnots) saved.bestKnots = knots;
    if (buoyScore > saved.bestTags) saved.bestTags = buoyScore;
    saved.mode = input.state.mode;
    writeSave(saved);
    hud.setBest(saved.bestDistance, saved.bestKnots, saved.bestTags);
  }

  function reset() {
    state = createState();
    acc = 0;
    dip = 0;
    buoyScore = 0;
    tagged.clear();
    seedBuoyReach(state.x, state.z, near);
    hud.setScore(0);
    chart.reset();
    dolphins.reset();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    world.time += dt;
    const wind = windVector(world.time, windMul);
    world.windX = wind.x;
    world.windZ = wind.z;

    let tookOff = false;
    let dropped = false;
    let slap = false;
    let pumpOn = false;
    let evJump = false;
    let evStomp = false;
    let evWash = false;
    let evTack = false;
    let evTackMiss = false;
    if (launched) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        const ev = stepCraft(state, input.state, world, STEP);
        if (ev.recovered) reset();
        else beach(STEP);
        tookOff = tookOff || ev.tookOff;
        dropped = dropped || ev.dropped;
        slap = slap || ev.slap;
        pumpOn = pumpOn || ev.pumpOn;
        evJump = evJump || ev.jumped;
        evStomp = evStomp || ev.stomp;
        evWash = evWash || ev.washed;
        evTack = evTack || ev.tacked;
        evTackMiss = evTackMiss || ev.tackMiss;
        acc -= STEP;
        steps += 1;
      }
    }

    if (input.state.mode !== shownMode) {
      shownMode = input.state.mode;
      view.setMode(shownMode);
      hud.setMode(shownMode);
    }
    const sea = sample(state.x, state.z);
    view.place(state, sea.dispX, sea.dispZ);
    const windMag = Math.hypot(world.windX, world.windZ);
    const sheetTarget = windMag > 0.2
      ? (state.forwardZ * world.windX - state.forwardX * world.windZ) / windMag
      : 0;
    view.update(state.pumpHeld && launched, dt, state.airTime > 0.05, sheetTarget);
    ocean.follow(state.x, state.z);
    ocean.setTime(world.time);
    sky.setTime(world.time);

    if (launched && state.speed > 0.6) {
      wake.push(state.x, state.z, state.foiling ? 0.16 : 0.42);
    }
    wake.update(dt, sample);
    if (slap) spray.emit(state.x + sea.dispX, sea.height + 0.2, state.z + sea.dispZ, state.vx * 0.2, 2.2, state.vz * 0.2, 28);
    if (state.foiling && state.speed > 4) {
      spray.emit(
        state.x + sea.dispX - state.forwardX * 0.2,
        sea.height + 0.15,
        state.z + sea.dispZ - state.forwardZ * 0.2,
        -state.forwardX * state.speed * 0.15,
        0.8,
        -state.forwardZ * state.speed * 0.15,
        1,
      );
    }
    dolphins.update(state, sample, dt, world.time, launched, (x, y, z) => {
      spray.emit(x, y, z, state.vx * 0.15, 2.2, state.vz * 0.15, 12);
    });
    spray.update(dt);
    let gained = 0;
    if (launched) {
      gained = tagBuoys(state.x, state.z, tagged, near);
      if (gained > 0) {
        buoyScore += gained;
        hud.setScore(buoyScore);
        if (buoyScore > saved.bestTags) {
          saved.bestTags = buoyScore;
          hud.setBest(saved.bestDistance, saved.bestKnots, saved.bestTags);
        }
      }
    }
    scenery.update(sample, world.time, state.x, state.z, tagged);

    shadow.position.set(state.x + sea.dispX, sea.height + 0.04, state.z + sea.dispZ);
    shadow.material.opacity = Math.max(0.05, 0.32 - Math.max(state.rideHeight, 0) * 0.35);

    const sailCam = input.state.mode === 'sail';
    const dist = sailCam ? 10.4 : 7.2;
    const az = state.yaw + orbitYaw;
    const horiz = Math.cos(orbitPitch) * dist;
    const focusX = state.x + sea.dispX;
    const focusY = state.y + 1.15;
    const focusZ = state.z + sea.dispZ;
    desired.set(
      focusX - Math.sin(az) * horiz,
      focusY + Math.sin(orbitPitch) * dist,
      focusZ - Math.cos(az) * horiz,
    );
    const camSea = sample(desired.x, desired.z);
    desired.y = Math.max(desired.y, camSea.height + 1.05);
    if (pumpOn) dip = 0.28;
    dip *= Math.exp(-2.5 * dt);
    desired.y -= dip;
    const blend = 1 - Math.exp(-3.2 * dt);
    if (camera.position.lengthSq() < 1) camera.position.copy(desired);
    camera.position.lerp(desired, blend);
    look.set(focusX, focusY, focusZ);
    camera.lookAt(look);
    sky.mesh.position.copy(camera.position);
    const fov = 56 + Math.min(state.speed, 14) * 1.25;
    smoothFov += (fov - smoothFov) * Math.min(1, dt * 2);
    if (Math.abs(camera.fov - smoothFov) > 0.05) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }

    if (launched) {
      chart.update(dt, state, input.state.mode);
      hud.update(state, wind.angle, dt);
      audio.update(state);
      if (pumpOn) audio.pump();
      const fallingBack = dropped && state.vy < 1.2 && state.rideHeight < 0.9;
      if (slap || fallingBack) audio.splash();
      if (evJump) hud.flash('Jump');
      else if (evStomp) hud.flash('Stomp');
      else if (evWash) hud.flash('Washed out');
      else if (evTack) hud.flash('Tack');
      else if (evTackMiss) hud.flash('Missed tack');
      else if (gained > 0) hud.flash(gained === 1 ? '+1' : `+${gained}`);
      else if (tookOff) {
        audio.lift();
        hud.flash('On foil');
      } else if (fallingBack) hud.flash('Splash');
      saveTimer += dt;
      if (saveTimer > 2) {
        saveTimer = 0;
        persist();
      }
    }

    renderer.render(scene, camera);
    frameDt = dt;
    if (frameListener) frameListener(dt);
    requestAnimationFrame(frame);
  }

  hud.setBest(saved.bestDistance, saved.bestKnots, saved.bestTags);
  hud.setScore(0);
  requestAnimationFrame(frame);

  return {
    launch() {
      if (launched) return;
      launched = true;
      document.body.classList.add('is-live');
      chart.reset();
      audio.resume();
      document.getElementById('intro')?.classList.add('gone');
    },
    reset,
    setWaveScale(scale) {
      world.waveScale = scale;
      ocean.setScale(scale);
    },
    setWindMul(mul) {
      windMul = mul;
    },
    grantSpeed() {
      state.vx = state.forwardX * 8;
      state.vz = state.forwardZ * 8;
      state.y += 0.45;
    },
    audio,
    onFrame(fn) {
      frameListener = fn;
    },
    get frameDt() {
      return frameDt;
    },
    get launched() {
      return launched;
    },
  };
}
