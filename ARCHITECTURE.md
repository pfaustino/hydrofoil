# Architecture

The page is a chase camera over a foil board. `src/game/Game.js` only wires the loop. Numbers live in `data/`.

## Simulation

`src/sim/waves.js` evaluates a Gerstner field: height, horizontal displacement, orbital velocity, and normal. The ocean vertex shader uses the same sum. Wave rows in `data/waves.json` are uploaded as uniforms, so the board and the surface share one description. High-frequency ripples in the fragment shader are normal-only. They glitter. They do not move the hull.

`src/sim/forces.js` is the wing, the hull, and the rig.

- A submerged wing’s lift stands perpendicular to the water it is moving through. Driving the wing downward tilts that lift forward. That is the pump.
- From a standstill the attached-flow angle stalls, so a separated-flow plunge term still pushes forward.
- The hull floats, planes, and drags. Mast drag remains after the hull leaves the water.
- `none` has no wind force. `wing` is a smaller hand wing plus a flap while you pump. `sail` is a larger rig with a no-go zone into the wind.

`src/sim/step.js` integrates at 120 Hz. The rider’s push is a stroke of the foil through the water, not a shove of the whole body. Buoyancy would cancel that before any speed built up.

## What has to stay aligned

| Pair | Where |
| --- | --- |
| Gerstner formula | `src/sim/waves.js` and `src/render/ocean.js` |
| Foil offsets | `data/craft.json` `front` / `stab`, used by the sim and `craftView.js` |
| Sun direction | `src/render/skyShared.js` `SUN`, sky shader, water shader, directional light |
| Island | `ISLAND` in `scenery.js`, and the beach slowdown in `Game.js` |
