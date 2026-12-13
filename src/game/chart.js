/** Seconds for a note to fall from the top of the highway to the hit line. */
export const TRAVEL = 1.35;
const HIT = 0.13;
const PERFECT = 0.06;
const MAX_NOTES = 14;

const LABEL = { KeyW: 'W', Space: 'Space', KeyS: 'S' };

/**
 * How long to wait between pump notes.
 * A bare foil and a sinking board need the tested 1.05s stroke.
 * A flying sail can coast longer between pumps.
 */
export function pumpGap(state, mode) {
  const sinking = !state.foiling || state.rideHeight < 0.16 || state.vy < -0.4;
  if (sinking || mode === 'none') return 1.05;
  if (mode === 'wing') return state.speed > 7 ? 1.4 : 1.05;
  return state.speed > 5 ? 1.75 : 1.15;
}

/** The trim key that keeps the foil in the hover band, or null when height is fine. */
export function nextCue(state) {
  const tooHigh = state.rideHeight > 0.58 || (state.foiling && state.frontDepth < 0.2);
  const tooLow = state.foiling && state.rideHeight < 0.16 && state.vy < 0;
  if (tooHigh) return 'KeyW';
  if (tooLow) return 'KeyS';
  return null;
}

function alias(code) {
  if (code === 'ArrowUp') return 'KeyW';
  if (code === 'ArrowDown') return 'KeyS';
  if (code === 'Space' || code === 'KeyW' || code === 'KeyS') return code;
  return null;
}

export function createChart() {
  const track = document.getElementById('chart-notes');
  const judge = document.getElementById('chart-judge');
  const keys = {
    KeyW: document.querySelector('#chart-keys [data-key="KeyW"]'),
    Space: document.querySelector('#chart-keys [data-key="Space"]'),
    KeyS: document.querySelector('#chart-keys [data-key="KeyS"]'),
  };
  const notes = [];
  let time = 0;
  let nextPump = TRAVEL;
  let judgeUntil = 0;
  let ready = false;

  function spawn(key, hitAt, hold) {
    if (notes.length >= MAX_NOTES) return;
    if (notes.some((n) => !n.judged && n.key === key && Math.abs(n.hitAt - hitAt) < 0.35)) return;
    const el = document.createElement('div');
    el.className = `chart-note ${key === 'Space' ? 'is-pump' : 'is-trim'}`;
    const tail = document.createElement('i');
    const label = document.createElement('span');
    label.textContent = LABEL[key];
    el.append(tail, label);
    track.append(el);
    notes.push({ key, hitAt, hold, judged: false, result: '', el, tail });
  }

  function upcoming(key) {
    return notes.some((n) => !n.judged && n.key === key && n.hitAt > time && n.hitAt < time + TRAVEL + 0.05);
  }

  function press(code) {
    const key = alias(code);
    if (!key || !ready) return;
    let best = null;
    let bestDist = HIT;
    for (let i = 0; i < notes.length; i += 1) {
      const note = notes[i];
      if (note.judged || note.key !== key) continue;
      const dist = Math.abs(note.hitAt - time);
      if (dist < bestDist) {
        best = note;
        bestDist = dist;
      }
    }
    if (!best) return;
    best.judged = true;
    best.result = bestDist < PERFECT ? 'perfect' : 'good';
    judge.textContent = best.result === 'perfect' ? 'Perfect' : 'Good';
    judge.className = best.result;
    judgeUntil = time + 0.6;
  }

  function onKey(event) {
    if (event.repeat) return;
    press(event.code);
  }

  window.addEventListener('keydown', onKey);
  document.getElementById('push')?.addEventListener('pointerdown', () => press('Space'));

  function reset() {
    time = 0;
    nextPump = TRAVEL;
    judgeUntil = 0;
    ready = true;
    if (judge) {
      judge.textContent = '';
      judge.className = '';
    }
    for (let i = 0; i < notes.length; i += 1) notes[i].el.remove();
    notes.length = 0;
  }

  function update(dt, state, mode) {
    if (!ready || !track) return;
    time += dt;
    const gap = pumpGap(state, mode);
    const spaceQueued = notes.some((n) => n.key === 'Space' && !n.judged);
    const sinking = !state.foiling || state.rideHeight < 0.16 || state.vy < -0.4;
    if (sinking && !spaceQueued && nextPump > time + TRAVEL) nextPump = time + TRAVEL;
    let guard = 0;
    while (nextPump <= time + TRAVEL && guard < 4) {
      spawn('Space', nextPump, 0.34);
      nextPump += gap;
      guard += 1;
    }
    if (time > 0.4) {
      const cue = nextCue(state);
      if (cue && !upcoming(cue) && !upcoming(cue === 'KeyW' ? 'KeyS' : 'KeyW')) {
        let hitAt = time + TRAVEL;
        if (notes.some((n) => Math.abs(n.hitAt - hitAt) < 0.22)) hitAt += 0.4;
        spawn(cue, hitAt, cue === 'KeyS' ? 0.18 : 0.14);
      }
    }

    for (let i = notes.length - 1; i >= 0; i -= 1) {
      const note = notes[i];
      if (!note.judged && time > note.hitAt + HIT) {
        note.judged = true;
        note.result = 'miss';
        if (judge.className !== 'perfect' && judge.className !== 'good') {
          judge.textContent = 'Miss';
          judge.className = 'miss';
          judgeUntil = time + 0.45;
        }
      }
      const lead = note.hitAt - time;
      const along = 1 - lead / TRAVEL;
      if (along > 1.35) {
        note.el.remove();
        notes.splice(i, 1);
        continue;
      }
      const head = 32 + (1 - along) * 140;
      note.el.style.bottom = `${head}px`;
      note.el.dataset.lane = note.key;
      note.tail.style.height = `${(note.hold / TRAVEL) * 140}px`;
      note.el.classList.toggle('is-hit', note.result === 'good' || note.result === 'perfect');
      note.el.classList.toggle('is-miss', note.result === 'miss');
    }

    const lanes = ['KeyW', 'Space', 'KeyS'];
    for (let i = 0; i < lanes.length; i += 1) {
      const key = lanes[i];
      const hot = notes.some((n) => n.key === key && !n.judged && Math.abs(n.hitAt - time) <= HIT);
      keys[key]?.classList.toggle('is-hot', hot);
    }
    if (judge && time > judgeUntil) {
      judge.textContent = '';
      judge.className = '';
    }
  }

  return { update, reset, press };
}
