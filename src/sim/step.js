import { assert } from '../lib/assert.js';
import { sampleWaves } from './waves.js';
import { foilForce, hullForce, aeroForce } from './forces.js';

const G = 9.81;
const MAX_HSPD = 22;
const MAX_VSPD = 6;
const MAX_DT = 0.05;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function createState() {
  return {
    x: 0,
    y: 0.02,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.04,
    roll: 0,
    pitchRate: 0,
    pumpHeld: false,
    pumpTime: 0,
    jumpHeld: false,
    rollRate: 0,
    airTime: 0,
    jumpedAir: false,
    ventTime: 0,
    tackHeld: false,
    tacking: 0,
    tackTime: 0,
    tackSign: 0,
    distance: 0,
    foilTime: 0,
    foiling: false,
    energyIn: 0,
    riderPower: 0,
    kinetic: 0,
    speed: 0,
    rideHeight: 0,
    inIrons: false,
    point: Math.PI / 2,
    waterY: 0,
    forwardX: 0,
    forwardZ: 1,
    frontDepth: 1,
    wet: 1,
  };
}

function offWind(yaw, windX, windZ) {
  const head = Math.atan2(windX, windZ) + Math.PI;
  return Math.atan2(Math.sin(yaw - head), Math.cos(yaw - head));
}

function offsets(pitch, localY, localZ) {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return {
    y: localY * cp + localZ * sp,
    z: -localY * sp + localZ * cp,
  };
}

function addWing(acc, state, spec, sea, fwdX, fwdZ, rightX, rightZ, craft) {
  const o = offsets(state.pitch, spec.y, spec.z);
  const rolledY = o.y * Math.cos(state.roll);
  const lateral = -o.y * Math.sin(state.roll);
  const px = state.x + fwdX * o.z + rightX * lateral;
  const py = state.y + rolledY;
  const pz = state.z + fwdZ * o.z + rightZ * lateral;
  const vUp = o.z * state.pitchRate;
  const vForward = -o.y * state.pitchRate;
  const velX = state.vx + fwdX * vForward;
  const velY = state.vy + vUp;
  const velZ = state.vz + fwdZ * vForward;
  const rvx = velX - sea.velocity.x;
  const rvy = velY - sea.velocity.y;
  const rvz = velZ - sea.velocity.z;
  const vFwd = rvx * fwdX + rvz * fwdZ;
  const depth = sea.height - py;
  let submerged = clamp(depth / craft.submergeBlend, 0, 1);
  if (state.ventTime > 0) submerged = 0;
  if (depth > 0 && depth < craft.ventDepth) {
    submerged *= clamp(depth / craft.ventDepth, 0.2, 1);
  }
  const force = foilForce(spec, {
    vFwd,
    vUp: rvy,
    pitch: state.pitch,
    submerged,
  });
  const vertical = force.up * Math.cos(state.roll);
  const side = force.up * Math.sin(state.roll);
  acc.fx += fwdX * force.forward + rightX * side;
  acc.fz += fwdZ * force.forward + rightZ * side;
  acc.fy += vertical;
  acc.moment += o.z * force.up - o.y * force.forward;
  return { depth, submerged, force, x: px, y: py, z: pz };
}

/**
 * One fixed step. Pumping pitches the nose down and drives the foil through
 * the water; release lets lift rotate back upward and the board climbs.
 */
export function stepCraft(state, input, world, dt) {
  assert(dt > 0 && dt <= MAX_DT, 'step-dt');
  const craft = world.craft;
  const pump = Boolean(input.pump);
  const edgeOn = pump && !state.pumpHeld;
  const edgeOff = !pump && state.pumpHeld;
  state.pumpHeld = pump;
  state.pumpTime = pump ? state.pumpTime + dt : 0;

  if (edgeOn) {
    state.pitchRate -= craft.pumpPitchImpulse;
    state.vy -= craft.pumpPlunge;
    state.energyIn += 0.5 * craft.mass * craft.pumpPlunge * craft.pumpPlunge;
  }
  if (edgeOff) state.pitchRate += craft.pumpReleasePitch;
  if (state.ventTime > 0) state.ventTime = Math.max(0, state.ventTime - dt);

  const fwdX = Math.sin(state.yaw);
  const fwdZ = Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);
  const scale = world.waveScale;
  const center = sampleWaves(world.waves, state.x, state.z, world.time, scale);

  const nose = sampleWaves(
    world.waves,
    state.x + fwdX * craft.noseZ,
    state.z + fwdZ * craft.noseZ,
    world.time,
    scale,
  );
  const tail = sampleWaves(
    world.waves,
    state.x + fwdX * craft.tailZ,
    state.z + fwdZ * craft.tailZ,
    world.time,
    scale,
  );

  const acc = { fx: 0, fy: 0, fz: 0, moment: 0 };
  const frontSea = sampleWaves(world.waves, state.x + fwdX * craft.front.z, state.z + fwdZ * craft.front.z, world.time, scale);
  const stabSea = sampleWaves(world.waves, state.x + fwdX * craft.stab.z, state.z + fwdZ * craft.stab.z, world.time, scale);
  const front = addWing(acc, state, craft.front, frontSea, fwdX, fwdZ, rightX, rightZ, craft);
  addWing(acc, state, craft.stab, stabSea, fwdX, fwdZ, rightX, rightZ, craft);

  const bottomAt = (zLocal) => state.y + Math.sin(state.pitch) * zLocal - craft.boardHalfThick;
  const penetration = Math.max(
    0,
    center.height - bottomAt(0),
    nose.height - bottomAt(craft.noseZ),
    tail.height - bottomAt(craft.tailZ),
  );
  const hull = hullForce({
    penetration,
    vx: state.vx,
    vy: state.vy,
    vz: state.vz,
    normal: center.normal,
    craft,
    waterVel: center.velocity,
  });
  acc.fx += hull.x;
  acc.fy += hull.y;
  acc.fz += hull.z;

  const mastWet = clamp((center.height - (state.y + craft.front.y)) / Math.abs(craft.front.y), 0, 1);
  const hvx = state.vx - center.velocity.x;
  const hvz = state.vz - center.velocity.z;
  const hsp0 = Math.hypot(hvx, hvz);
  if (hsp0 > 0.05 && mastWet > 0) {
    const md = 0.5 * 1025 * hsp0 * hsp0 * craft.mastDragArea * mastWet;
    acc.fx -= (hvx / hsp0) * md;
    acc.fz -= (hvz / hsp0) * md;
  }

  acc.fy -= craft.mass * G;

  const hspNow = Math.hypot(state.vx, state.vz);
  // The rider drives the foil down through the water during the push. That
  // relative plunge is what tilts lift forward. It is not a shove on the
  // whole body, which buoyancy would cancel before any thrust built up.
  const pushing = pump && state.pumpTime < craft.pumpMaxHold;
  let riderPower = 0;
  if (pushing) {
    const driven = foilForce(craft.front, {
      vFwd: Math.max(hspNow, 0.45),
      vUp: -(craft.plungeSpeed || 1),
      pitch: craft.pumpPitch,
      submerged: clamp(front.depth / craft.submergeBlend, 0, 1),
    });
    const thrust = Math.max(driven.forward, 0);
    acc.fx += fwdX * thrust;
    acc.fz += fwdZ * thrust;
    acc.moment -= craft.pumpTorque;
    riderPower += Math.max(driven.up, 0) * (craft.plungeSpeed || 1);
  }

  const mode = input.mode === 'sail' || input.mode === 'wing' ? input.mode : 'none';
  const windX = world.windX;
  const windZ = world.windZ;
  const aero = aeroForce({
    mode,
    fwdX,
    fwdZ,
    vx: state.vx,
    vz: state.vz,
    windX,
    windZ,
    pumping: pushing,
    craft,
  });
  const sailPush = state.tacking !== 0 ? Math.max(aero.forward, 0) : aero.forward;
  acc.fx += fwdX * sailPush;
  acc.fz += fwdZ * sailPush;
  if (pushing && mode === 'wing') riderPower += craft.wingFlap * 0.35;
  if (pushing && mode === 'sail') riderPower += craft.sailPump * 0.25;

  const heightNow = state.y - center.height;
  const jumpEdge = Boolean(input.jump) && !state.jumpHeld;
  state.jumpHeld = Boolean(input.jump);
  let jumped = false;
  let stomp = false;
  let washed = false;
  const canPop = state.speed > 3.2 && heightNow > 0.08 && heightNow < 0.95 && state.airTime === 0;
  if (jumpEdge && canPop) {
    state.vy = Math.max(state.vy, 5.5);
    state.pitchRate += 0.6;
    state.ventTime = 0.5;
    state.jumpedAir = true;
    jumped = true;
  }
  const foilOut = front.depth < 0.1 && penetration < 0.02;
  const aloft = heightNow > 0.55 && foilOut;
  let flying = state.jumpedAir && aloft;
  const canTack = mode === 'sail'
    && state.speed > 2.2
    && Math.hypot(windX, windZ) > 0.2
    && front.depth > 0.05
    && penetration < 0.05;

  let steer = clamp(input.steer || 0, -1, 1);
  let tacked = false;
  let tackMiss = false;
  const tackEdge = Boolean(input.tack) && !state.tackHeld;
  state.tackHeld = Boolean(input.tack);
  const leftWater = front.depth < -0.02 && heightNow > 0.85 && penetration < 0.02;
  if (state.tacking !== 0 && (mode !== 'sail' || leftWater)) {
    state.tacking = 0;
  } else if (tackEdge && state.tacking === 0 && canTack) {
    const off = offWind(state.yaw, windX, windZ);
    state.tackTime = 0;
    if (Math.abs(off) > 0.25) {
      state.tacking = off > 0 ? -1 : 1;
      state.tackSign = Math.sign(off);
    } else {
      state.tacking = steer !== 0 ? Math.sign(steer) : 1;
      state.tackSign = 0;
    }
  }
  if (state.tacking !== 0) {
    flying = false;
    state.airTime = 0;
    steer = state.tacking;
    state.tackTime += dt;
    const off = offWind(state.yaw, windX, windZ);
    const filled = state.tackSign !== 0 && state.tackSign * off < 0 && Math.abs(off) > 0.95;
    const escaped = state.tackSign === 0 && Math.abs(off) > 0.95;
    if (filled || escaped) {
      state.tacking = 0;
      steer = clamp(input.steer || 0, -1, 1);
      state.roll *= 0.15;
      tacked = true;
    } else if (state.tackTime > 6 || state.speed < 1.5) {
      tackMiss = state.tackTime > 0.35;
      state.tacking = 0;
    }
  }
  if (flying) {
    state.airTime += dt;
    const flip = clamp(input.trim || 0, -1, 1);
    const barrel = steer;
    state.pitchRate = clamp(state.pitchRate + flip * 26 * dt, -14, 14);
    state.rollRate = clamp(state.rollRate + barrel * 26 * dt, -14, 14);
    const keep = Math.exp(-0.35 * dt);
    if (flip === 0) state.pitchRate *= keep;
    if (barrel === 0) state.rollRate *= keep;
    state.pitch += state.pitchRate * dt;
    state.roll += state.rollRate * dt;
  } else {
    const rising = state.jumpedAir && state.vy > 1.2 && state.airTime < 0.08;
    if (!rising && state.airTime > 0.1) {
      const flat = Math.cos(state.pitch) > 0.55 && Math.cos(state.roll) > 0.55;
      state.pitch = Math.atan2(Math.sin(state.pitch), Math.cos(state.pitch));
      state.roll = Math.atan2(Math.sin(state.roll), Math.cos(state.roll));
      if (flat) {
        state.pitchRate *= 0.15;
        state.rollRate = 0;
        state.ventTime = 0;
        if (state.vy < 0) state.vy *= 0.35;
        stomp = true;
      } else {
        state.vx *= 0.4;
        state.vz *= 0.4;
        state.vy = Math.min(state.vy, -0.5);
        state.pitch = 0.04;
        state.roll = 0;
        state.pitchRate = 0;
        state.rollRate = 0;
        state.ventTime = 0;
        washed = true;
      }
      state.jumpedAir = false;
    } else if (!rising) {
      state.jumpedAir = false;
    }
    if (!state.jumpedAir) state.airTime = 0;
    state.rollRate = 0;
    const assistAuth = clamp((hspNow - 3.2) / 1.8, 0, 1);
    const assist = clamp((front.depth - craft.targetDepth) * craft.assistGain, -0.14, 0.2) * assistAuth;
    const assistScale = pushing ? 0.2 : 1;
    const trim = clamp(input.trim || 0, -1, 1) * craft.trimPitch;
    const targetPitch = assist * assistScale + trim + (pushing ? craft.pumpPitch : craft.glidePitch);
    const moment = clamp(acc.moment, -900, 900) - state.pitchRate * craft.hydroPitchDamp * (1 + hspNow * 0.35);
    const pitchAcc = (targetPitch - state.pitch) * craft.pitchStiffness
      - state.pitchRate * craft.pitchDamp
      + moment / craft.inertia;
    state.pitchRate = clamp(state.pitchRate + pitchAcc * dt, -4, 4);
    state.pitch = clamp(state.pitch + state.pitchRate * dt, -0.55, 0.42);
    const targetRoll = steer * craft.maxRoll;
    state.roll += (targetRoll - state.roll) * Math.min(1, craft.rollResponse * dt);
  }

  const invM = 1 / craft.mass;
  state.vx += acc.fx * invM * dt;
  state.vy += acc.fy * invM * dt;
  state.vz += acc.fz * invM * dt;
  state.vy = clamp(state.vy, -MAX_VSPD, MAX_VSPD);

  const hsp = Math.hypot(state.vx, state.vz);
  let yawRate = 0;
  if (flying) yawRate = 0;
  else if (hsp > 0.7) {
    yawRate = (G * Math.tan(state.roll * 0.9)) / Math.max(hsp, 2.2);
  } else {
    yawRate = steer * 0.55;
  }
  if (state.airTime === 0 && state.tacking !== 0) yawRate += state.tacking * 0.45;
  const dyaw = yawRate * dt;
  const cy = Math.cos(dyaw);
  const sy = Math.sin(dyaw);
  const nvx = state.vx * cy + state.vz * sy;
  const nvz = -state.vx * sy + state.vz * cy;
  state.vx = nvx;
  state.vz = nvz;
  if (state.airTime === 0 && state.tacking === 0 && hsp > 0.2) {
    const bleed = Math.abs(state.roll) * craft.carveBleed * hsp * dt;
    const hs = Math.hypot(state.vx, state.vz) || 1;
    state.vx -= (state.vx / hs) * bleed;
    state.vz -= (state.vz / hs) * bleed;
  }
  state.yaw += dyaw;

  const fX = Math.sin(state.yaw);
  const fZ = Math.cos(state.yaw);
  const forwardSpeed = state.vx * fX + state.vz * fZ;
  const latX = state.vx - fX * forwardSpeed;
  const latZ = state.vz - fZ * forwardSpeed;
  const foiling = penetration < 0.012 && hsp > 3.1 && front.depth > 0.02 && front.depth < 1.15;
  const grip = Math.min(1, (foiling ? 7 : 3) * dt);
  state.vx -= latX * grip;
  state.vz -= latZ * grip;

  const hs2 = Math.hypot(state.vx, state.vz);
  if (hs2 > MAX_HSPD) {
    const s = MAX_HSPD / hs2;
    state.vx *= s;
    state.vz *= s;
  }

  state.x += state.vx * dt;
  state.y += state.vy * dt;
  state.z += state.vz * dt;
  const floor = center.height - 0.85;
  if (state.y < floor) {
    state.y = floor;
    if (state.vy < 0) state.vy = 0;
  }

  const wasFoiling = state.foiling;
  state.foiling = foiling;
  state.distance += hs2 * dt;
  if (foiling) state.foilTime += dt;
  state.riderPower = riderPower;
  state.energyIn += riderPower * dt;
  state.kinetic = 0.5 * craft.mass * (state.vx * state.vx + state.vy * state.vy + state.vz * state.vz);
  state.speed = Math.hypot(state.vx, state.vz);
  state.rideHeight = state.y - center.height;
  state.inIrons = aero.inIrons;
  state.point = aero.point;
  state.waterY = center.height;
  state.forwardX = fX;
  state.forwardZ = fZ;
  state.frontDepth = front.depth;
  state.wet = hull.wet;
  state.windForward = aero.forward;

  if (!Number.isFinite(state.x) || !Number.isFinite(state.y) || !Number.isFinite(state.vx) || !Number.isFinite(state.pitch)) {
    return { recovered: true, tookOff: false, dropped: false, slap: false, pumpOn: edgeOn, jumped: false, stomp: false, washed: false, tacked: false, tackMiss: false };
  }
  return {
    recovered: false,
    tookOff: foiling && !wasFoiling,
    dropped: wasFoiling && !foiling,
    slap: penetration > 0.05 && state.vy < -1.1,
    pumpOn: edgeOn,
    jumped,
    stomp,
    washed,
    tacked,
    tackMiss,
  };
}
