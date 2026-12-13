import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWaveField, sampleWaves, waveSteepnessSum } from '../src/sim/waves.js';
import { aeroForce, foilForce, hullForce } from '../src/sim/forces.js';
import { createState, stepCraft } from '../src/sim/step.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const craft = JSON.parse(fs.readFileSync(path.join(root, 'data', 'craft.json'), 'utf8'));
const waveConfig = JSON.parse(fs.readFileSync(path.join(root, 'data', 'waves.json'), 'utf8'));

test('gerstner field stays single-valued and finite', () => {
  const field = createWaveField(waveConfig);
  const sum = waveSteepnessSum(field);
  assert.ok(sum < 0.85, `steepness sum ${sum}`);
  const a = sampleWaves(field, 3.2, -7.5, 1.25);
  const b = sampleWaves(field, 3.2, -7.5, 1.25);
  assert.equal(a.height, b.height);
  assert.ok(Number.isFinite(a.height));
  assert.ok(Math.abs(a.height) < 4);
  const hx = sampleWaves(field, 3.25, -7.5, 1.25).height;
  const slope = (hx - a.height) / 0.05;
  assert.ok(Math.abs(a.normal.x + slope) < 0.35);
});

test('level foil lifts and a descending foil thrusts', () => {
  const level = foilForce(craft.front, { vFwd: 6, vUp: 0, pitch: 0.02, submerged: 1 });
  assert.ok(level.up > 700, `up ${level.up}`);
  assert.ok(level.forward < level.up);

  const dive = foilForce(craft.front, { vFwd: 4, vUp: -1.1, pitch: -0.12, submerged: 1 });
  assert.ok(dive.forward > 80, `forward ${dive.forward}`);

  const parked = foilForce(craft.front, { vFwd: 0.2, vUp: -1.2, pitch: -0.1, submerged: 1 });
  assert.ok(parked.forward > 40, `plunge ${parked.forward}`);
});

test('hull buoyancy holds the board and drag opposes motion', () => {
  const weight = craft.mass * 9.81;
  const pen = weight / craft.buoyancyPerMeter;
  assert.ok(pen > 0.05 && pen < 0.16, `resting sink ${pen}`);
  const hold = hullForce({
    penetration: pen,
    vx: 0,
    vy: 0,
    vz: 0,
    normal: { x: 0, y: 1, z: 0 },
    craft,
    waterVel: { x: 0, y: 0, z: 0 },
  });
  assert.ok(Math.abs(hold.y - weight) < 1);

  const drag = hullForce({
    penetration: 0.08,
    vx: 0,
    vy: 0,
    vz: 3,
    normal: { x: 0, y: 1, z: 0 },
    craft,
    waterVel: { x: 0, y: 0, z: 0 },
  });
  assert.ok(drag.z < 0);
});

test('sail is dead upwind and alive on a beam; wing flaps from a pump', () => {
  const beam = aeroForce({
    mode: 'sail', fwdX: 0, fwdZ: 1, vx: 0, vz: 2, windX: 6.4, windZ: 0,
    pumping: false, craft,
  });
  assert.ok(beam.forward > 40, `beam ${beam.forward}`);
  assert.equal(beam.inIrons, false);

  const irons = aeroForce({
    mode: 'sail', fwdX: -1, fwdZ: 0, vx: 0, vz: 0, windX: 6.4, windZ: 0,
    pumping: false, craft,
  });
  assert.equal(irons.inIrons, true);
  assert.ok(irons.forward <= 1);

  const none = aeroForce({
    mode: 'none', fwdX: 0, fwdZ: 1, vx: 0, vz: 0, windX: 6.4, windZ: 0,
    pumping: true, craft,
  });
  assert.equal(none.forward, 0);

  const flap = aeroForce({
    mode: 'wing', fwdX: 0, fwdZ: 1, vx: 0, vz: 0, windX: 6.4, windZ: 0,
    pumping: true, craft,
  });
  const coast = aeroForce({
    mode: 'wing', fwdX: 0, fwdZ: 1, vx: 0, vz: 0, windX: 6.4, windZ: 0,
    pumping: false, craft,
  });
  assert.ok(flap.forward > coast.forward + 200);
});

function runPump(mode, seconds) {
  const field = createWaveField(waveConfig);
  const state = createState();
  const input = { pump: false, steer: 0, trim: 0, mode };
  const world = {
    craft,
    waves: field,
    waveScale: 0,
    time: 0,
    windX: 6.4,
    windZ: 0.3,
  };
  let maxSpeed = 0;
  let maxY = state.y;
  let foiled = false;
  const dt = 1 / 120;
  const steps = Math.floor(seconds * 120);
  const curve = [];
  for (let i = 0; i < steps; i += 1) {
    const t = i * dt;
    input.pump = (t * 0.95) % 1 < 0.36;
    const ev = stepCraft(state, input, world, dt);
    world.time += dt;
    assert.equal(ev.recovered, false);
    if (state.speed > maxSpeed) maxSpeed = state.speed;
    if (state.y > maxY) maxY = state.y;
    if (state.foiling) foiled = true;
    if (i % 120 === 0) curve.push(Number(state.speed.toFixed(2)));
  }
  return { maxSpeed, maxY, foiled, energy: state.energyIn, curve, y: state.y };
}

test('pushing down on a bare foil builds speed and lift', () => {
  const result = runPump('none', 16);
  assert.ok(result.energy > 1000, `energy ${result.energy}`);
  assert.ok(
    result.maxSpeed > 3.2,
    `speed ${result.maxSpeed} curve ${result.curve.join(',')}`,
  );
  assert.ok(
    result.foiled || result.maxY > 0.28,
    `y ${result.maxY} foiled ${result.foiled} curve ${result.curve.join(',')}`,
  );
});

test('a wing gets on foil sooner than pumping alone', () => {
  const bare = runPump('none', 10);
  const wing = runPump('wing', 10);
  assert.ok(
    wing.maxSpeed > bare.maxSpeed,
    `wing ${wing.maxSpeed} bare ${bare.maxSpeed}`,
  );
});

test('a jump clears the water and a held nose-up flips past vertical', () => {
  const field = createWaveField(waveConfig);
  const state = createState();
  state.vz = 6;
  state.y = 0.45;
  state.speed = 6;
  const input = { pump: false, steer: 0, trim: 1, jump: true, mode: 'none' };
  const world = { craft, waves: field, waveScale: 0, time: 0, windX: 0, windZ: 0 };
  const dt = 1 / 120;
  const pop = stepCraft(state, input, world, dt);
  assert.equal(pop.jumped, true);
  input.jump = false;
  let peak = state.y;
  let maxPitch = state.pitch;
  for (let i = 0; i < 140; i += 1) {
    const ev = stepCraft(state, input, world, dt);
    assert.equal(ev.recovered, false);
    if (state.y > peak) peak = state.y;
    if (state.pitch > maxPitch) maxPitch = state.pitch;
  }
  assert.ok(peak > 1.2, `peak ${peak}`);
  assert.ok(maxPitch > Math.PI / 2, `pitch ${maxPitch}`);
});

test('steering banks and turns while the hull is up, and a jump is what rolls', () => {
  const field = createWaveField(waveConfig);
  const state = createState();
  state.vz = 8;
  state.y = 1.1;
  state.speed = 8;
  const input = { pump: false, steer: 1, trim: 0, jump: false, tack: false, mode: 'none' };
  const world = { craft, waves: field, waveScale: 0, time: 0, windX: 0, windZ: 0 };
  const dt = 1 / 120;
  let maxRoll = 0;
  for (let i = 0; i < 120 * 2; i += 1) {
    const ev = stepCraft(state, input, world, dt);
    assert.equal(ev.recovered, false);
    if (Math.abs(state.roll) > maxRoll) maxRoll = Math.abs(state.roll);
  }
  assert.ok(Math.abs(state.yaw) > 0.45, `yaw ${state.yaw}`);
  assert.ok(maxRoll < 0.7, `roll ${maxRoll}`);
  assert.equal(state.airTime, 0);
  assert.equal(state.jumpedAir, false);
});

test('a tack brings the bow through the wind onto the other tack', () => {
  const field = createWaveField(waveConfig);
  const state = createState();
  state.vz = 8;
  state.y = 0.5;
  const input = { pump: false, steer: 0, trim: 0, jump: false, tack: false, mode: 'sail' };
  const world = { craft, waves: field, waveScale: 0, time: 0, windX: 6.4, windZ: 0 };
  const dt = 1 / 120;
  for (let i = 0; i < 180; i += 1) {
    const ev = stepCraft(state, input, world, dt);
    world.time += dt;
    assert.equal(ev.recovered, false);
  }
  const yawBefore = state.yaw;
  assert.equal(state.inIrons, false);
  assert.ok(state.speed > 4, `speed before tack ${state.speed}`);

  input.tack = true;
  let tacked = false;
  let sawTacking = false;
  for (let i = 0; i < 120 * 8; i += 1) {
    const ev = stepCraft(state, input, world, dt);
    world.time += dt;
    input.tack = false;
    if (state.tacking !== 0) sawTacking = true;
    if (ev.tacked) {
      tacked = true;
      break;
    }
    assert.equal(ev.tackMiss, false);
    assert.equal(ev.recovered, false);
  }
  assert.equal(sawTacking, true);
  assert.equal(tacked, true);
  assert.equal(state.inIrons, false);
  assert.equal(state.tacking, 0);
  assert.ok(state.speed > 3, `speed after tack ${state.speed}`);
  assert.ok(state.yaw < yawBefore - 1.2, `yaw ${state.yaw} from ${yawBefore}`);
  assert.ok(Math.sin(state.yaw) < -0.4, `sin ${Math.sin(state.yaw)}`);
  assert.ok(Math.cos(state.yaw) < -0.2, `cos ${Math.cos(state.yaw)}`);

  const yawAfter = state.yaw;
  input.tack = true;
  let back = false;
  for (let i = 0; i < 120 * 8; i += 1) {
    const ev = stepCraft(state, input, world, dt);
    world.time += dt;
    input.tack = false;
    if (ev.tacked) {
      back = true;
      break;
    }
  }
  assert.equal(back, true);
  assert.ok(state.yaw > yawAfter + 1.2, `return yaw ${state.yaw} from ${yawAfter}`);
  assert.equal(state.inIrons, false);

  input.mode = 'none';
  input.tack = true;
  state.tackHeld = false;
  state.speed = 6;
  const ignored = stepCraft(state, input, world, dt);
  assert.equal(ignored.tacked, false);
  assert.equal(state.tacking, 0);
});
