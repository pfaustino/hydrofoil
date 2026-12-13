import test from 'node:test';
import assert from 'node:assert/strict';
import { BUOY_RADIUS, BUOY_STEP, TAG_RADIUS, buoyWindow, seedBuoyReach, tagBuoys } from '../src/render/scenery.js';

test('buoys stay locked to the world axes as the board sails', () => {
  const here = buoyWindow(0, 0);
  const span = BUOY_RADIUS * 2 + 1;
  assert.equal(here.length, span * span);
  assert.ok(here.some((cell) => cell.x === 0 && cell.z === 0));
  assert.ok(here.some((cell) => cell.ix === 0 && cell.iz === 1));
  assert.ok(here.some((cell) => cell.ix === 1 && cell.iz === 0));

  const far = buoyWindow(840, -360);
  const nearest = far.reduce((best, cell) => {
    const d = (cell.x - 840) ** 2 + (cell.z + 360) ** 2;
    return d < best.d ? { d, cell } : best;
  }, { d: Infinity, cell: null });
  assert.ok(nearest.d <= (BUOY_STEP / 2) ** 2 * 2, `nearest ${nearest.d}`);

  const again = buoyWindow(840 + BUOY_STEP, -360);
  const shared = far.find((cell) => again.some((other) => other.ix === cell.ix && other.iz === cell.iz));
  assert.ok(shared);
  const match = again.find((cell) => cell.ix === shared.ix && cell.iz === shared.iz);
  assert.equal(match.x, shared.x);
  assert.equal(match.z, shared.z);
});

test('each buoy scores once, the first time the board reaches it', () => {
  const tagged = new Set();
  const near = new Set();
  seedBuoyReach(0, 0, near);
  assert.equal(tagBuoys(0, 0, tagged, near), 0, 'the mark under the start is not a free point');
  assert.equal(tagged.size, 0);

  assert.equal(tagBuoys(BUOY_STEP, 0, tagged, near), 1);
  assert.equal(tagBuoys(BUOY_STEP, 0, tagged, near), 0, 'staying on a mark does not score again');
  assert.equal(tagBuoys(BUOY_STEP + TAG_RADIUS + 1, 0, tagged, near), 0);
  assert.equal(tagBuoys(BUOY_STEP, 0, tagged, near), 0, 'a tagged mark stays tagged');

  assert.equal(tagBuoys(BUOY_STEP, BUOY_STEP, tagged, near), 1);
  assert.equal(tagged.size, 2);
});
