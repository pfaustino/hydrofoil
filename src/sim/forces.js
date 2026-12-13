const RHO_WATER = 1025;
const RHO_AIR = 1.225;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

const ZERO_FOIL = {
  forward: 0, up: 0, alpha: 0, cl: 0, speed: 0,
};

/**
 * One submerged wing.
 * Forward thrust while descending is the Knoller-Betz effect: lift stands
 * perpendicular to the relative flow, so a downward plunge tilts lift ahead.
 * plungeCoeff covers the separated-flow push that still works from a standstill,
 * where the attached-flow angle of attack is past stall.
 */
export function foilForce(spec, motion) {
  const submerged = motion.submerged;
  if (submerged <= 0.001) return ZERO_FOIL;

  const vFwd = motion.vFwd;
  const vUp = motion.vUp;
  const pitch = motion.pitch;
  const speed = Math.hypot(vFwd, vUp);
  let forward = 0;
  let up = 0;
  let alpha = pitch + spec.incidence;
  let cl = 0;

  if (speed > 0.2 && vFwd > 0.15) {
    alpha = pitch + spec.incidence - Math.atan2(vUp, vFwd);
    cl = spec.clAlpha * alpha;
    const aAbs = Math.abs(alpha);
    if (aAbs > spec.stallAlpha) {
      const sign = Math.sign(alpha) || 1;
      const clStall = spec.clAlpha * spec.stallAlpha * sign;
      const fade = clamp(1 - (aAbs - spec.stallAlpha) * 1.5, 0.15, 1);
      cl = clStall * fade;
    }
    cl = clamp(cl, -spec.clMax, spec.clMax);
    const cd = spec.cd0 + spec.induced * cl * cl;
    const q = 0.5 * RHO_WATER * speed * speed * spec.area * submerged;
    const lift = q * cl;
    const drag = q * cd;
    const inv = 1 / speed;
    forward += (-vUp * inv) * lift - (vFwd * inv) * drag;
    up += (vFwd * inv) * lift - (vUp * inv) * drag;
  }

  const plunge = Math.max(-vUp, 0);
  const lowSpeed = clamp(1 - Math.max(vFwd - 5.2, 0) / 3.2, 0, 1);
  const align = clamp(1 - Math.abs(pitch) * 1.1, 0.2, 1);
  if (plunge > 0 && vFwd > -0.3) {
    forward += 0.5 * RHO_WATER * plunge * plunge * spec.area * spec.plungeCoeff * submerged * lowSpeed * align;
  }

  return { forward, up, alpha, cl, speed };
}

export function hullForce(args) {
  const {
    penetration, vx, vy, vz, normal, craft, waterVel,
  } = args;
  if (penetration <= 0) {
    return { x: 0, y: 0, z: 0, wet: 0, penetration: 0 };
  }
  const wet = clamp(penetration / 0.12, 0, 1);
  const b = Math.min(penetration, 0.5) * craft.buoyancyPerMeter;
  const relX = vx - (waterVel?.x || 0);
  const relZ = vz - (waterVel?.z || 0);
  const sp = Math.hypot(relX, relZ);
  const vPlane = craft.planingSpeed || 1.8;
  const planing = 1 / (1 + (sp * sp) / (vPlane * vPlane));
  const drag = 0.5 * RHO_WATER * sp * sp * craft.hullDragArea * wet * planing;
  let fx = normal.x * b;
  let fy = normal.y * b;
  let fz = normal.z * b;
  if (sp > 0.05) {
    fx -= (relX / sp) * drag;
    fz -= (relZ / sp) * drag;
  }
  fy += -vy * craft.hullDamp * wet;
  if (vy < -0.4) fy += -vy * craft.slap * wet * 0.35;
  return { x: fx, y: fy, z: fz, wet, penetration };
}

/**
 * Sail: windsurfer rig, dead upwind (in irons).
 * Wing: handheld wing, weaker area, still pulls upwind a little,
 * and a flap thrust while the rider pumps.
 * None: no aerodynamic force. All speed comes from the foil.
 */
export function aeroForce(args) {
  const { mode, fwdX, fwdZ, vx, vz, windX, windZ, pumping, craft } = args;
  const empty = { forward: 0, inIrons: false, point: 0, windPower: 0 };
  if (mode === 'none') return empty;

  const trueSpeed = Math.hypot(windX, windZ);
  if (trueSpeed < 0.2 && !(mode === 'wing' && pumping)) return empty;
  const windDirX = windX / Math.max(trueSpeed, 0.001);
  const windDirZ = windZ / Math.max(trueSpeed, 0.001);
  const cosRun = clamp(fwdX * windDirX + fwdZ * windDirZ, -1, 1);
  const point = Math.acos(cosRun);
  const intoWind = Math.PI - point;

  const awX = windX - vx;
  const awZ = windZ - vz;
  const awSpeed = Math.hypot(awX, awZ);
  const area = mode === 'sail' ? craft.sailArea : craft.wingArea;
  const eff = mode === 'sail' ? craft.sailEff : craft.wingEff;
  const q = 0.5 * RHO_AIR * awSpeed * awSpeed * area;

  let drive = 0;
  let inIrons = false;
  if (mode === 'sail') {
    if (intoWind < 0.72) {
      inIrons = true;
      drive = 0;
    } else {
      const beam = Math.sin(point);
      const run = Math.max(cosRun, 0);
      drive = (0.62 * beam + 0.95 * run * (1 - 0.25 * run)) * eff;
    }
  } else {
    const beam = Math.sin(point);
    const run = Math.max(cosRun, 0) * 0.75;
    const closeHauled = Math.max(-cosRun, 0) * 0.38;
    drive = (0.72 * beam + run + closeHauled) * eff;
  }

  let forward = q * Math.max(drive, 0);
  forward -= q * (mode === 'sail' ? 0.08 : 0.05);
  if (mode === 'wing' && pumping) forward += craft.wingFlap;
  if (mode === 'sail' && pumping && !inIrons) forward += craft.sailPump;

  const forwardSpeed = vx * fwdX + vz * fwdZ;
  const windPower = Math.max(forward, 0) * Math.max(forwardSpeed, 0);
  return { forward, inIrons, point, windPower };
}
