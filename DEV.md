# Dev

```bash
npm run dev
npm test
npm run check
```

Open `http://localhost:5173/?dev=1` for the panel: wind multiplier, swell scale, grant speed, reset, fps.

The physics tests in `tests/sim.test.js` pump a bare foil for 16 seconds and expect it to build speed and lift. They also check that a descending wing thrusts, the sail is dead upwind, and the Gerstner field does not loop.

Keyboard: see README. The glow on the Push button is a 1.05s cycle with a 36% press window, the same rhythm the test uses.
