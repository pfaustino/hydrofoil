import test from 'node:test';
import assert from 'node:assert/strict';
import { podOffset } from '../src/render/dolphins.js';

test('the pod races on both sides and trades the lead', () => {
  const at = (time) => [0, 1, 2].map((i) => podOffset(time, i));
  const start = at(0);
  assert.ok(start.some((d) => d.side < 0));
  assert.ok(start.some((d) => d.side > 0));
  for (let i = 0; i < start.length; i += 1) {
    assert.ok(start[i].fore > 0.5, `fore ${start[i].fore}`);
  }

  function leader(time) {
    const pack = at(time);
    let best = 0;
    for (let i = 1; i < pack.length; i += 1) {
      if (pack[i].fore > pack[best].fore) best = i;
    }
    return best;
  }

  const leads = new Set([0, 3.5, 7, 10.5].map(leader));
  assert.ok(leads.size > 1, `leaders ${[...leads].join(',')}`);
});
