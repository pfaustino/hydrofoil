import test from 'node:test';
import assert from 'node:assert/strict';
import { nextCue, pumpGap } from '../src/game/chart.js';

const flying = { foiling: true, rideHeight: 0.4, frontDepth: 0.45, vy: 0.05, speed: 6 };

test('a steady hover does not ask for trim', () => {
  assert.equal(nextCue(flying), null);
});

test('a board climbing out of the water asks for nose down', () => {
  assert.equal(nextCue({ ...flying, rideHeight: 0.72, frontDepth: 0.12 }), 'KeyW');
});

test('a sinking foil asks for nose up', () => {
  assert.equal(nextCue({ ...flying, rideHeight: 0.1, vy: -0.5 }), 'KeyS');
});

test('pump spacing tightens when the hull is down and opens under sail', () => {
  assert.equal(pumpGap({ ...flying, foiling: false, rideHeight: 0 }, 'sail'), 1.05);
  assert.equal(pumpGap(flying, 'none'), 1.05);
  assert.ok(pumpGap({ ...flying, speed: 8 }, 'sail') > 1.5);
});
