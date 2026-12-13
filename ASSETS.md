# Assets

The board, water, sail, and hand wing are built in code. The rider is a model.

- On this machine the surfer can be a local `public/models/*.glb`. That file is not in the public repo. If it is missing, the game draws a simple stand-in.
- The board, foil, sail, and hand wing are Three.js geometries.
- Sail color is a canvas texture drawn at startup.
- Spray uses a canvas radial gradient.
- Wind, the foil whistle, and the pump tick are Web Audio buffers and oscillators.
- The type is Palatino, Segoe UI, and Consolas, already on the machine.

The water is a shader, not a normal map: eight Gerstner waves from `data/waves.json`, fresnel reflection of the same sky the dome draws, crest foam, and sun glitter.
