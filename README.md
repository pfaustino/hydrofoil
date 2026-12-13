# Hydrofoil

Ride a hydrofoil on a Gerstner swell. Push the board down through the water and the wing turns that stroke into speed.

**Play:** [pfaustino.github.io/hydrofoil](https://pfaustino.github.io/hydrofoil/)

```bash
npm install
npm run dev
```

Open the page, pick a rig, and launch.

## Rigs

- **None** — no sail and no wing. Every bit of speed comes from pumping. Stop pumping and you settle back onto the hull.
- **Wing** — a hand wing. Pumping flaps it, and it also takes wind. Easiest way onto the foil.
- **Sail** — a windsurf rig. On a reach it will lift you without much pumping. Point it straight into the wind and it goes dead (in irons). Turn across the wind.

## Controls

| Input | Action |
| --- | --- |
| Space, click the water, or hold Push | Drive the foil down |
| A D or Left Right | Bank and turn. In the air, roll |
| W | Nose down. In the air, frontflip |
| S | Nose up. In the air, backflip |
| F | Jump |
| T | Tack the sail through the wind |
| Drag on the water | Orbit the camera |
| 1 2 3 | None, wing, sail |
| R | Reset the run |
| M | Mute |

Sail past a buoy to tag it. Each mark scores once. The count is under the speed readout, and the best total is saved with your distance and top speed.

The button glows at the rhythm that gets you flying. Press while it glows. Let the board rise in the gap.

Ride height is the game once you are up. Too high and the wing leaves the water and you drop. The island and the buoys are there for scale. Running into the beach scrubs your speed.

`npm run check` runs the file smoke test, the physics tests, and a production build. Add `?dev=1` for wind, swell, and a speed grant.
