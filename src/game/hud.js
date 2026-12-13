function knots(ms) {
  return ms * 1.943844;
}

export function createHud() {
  const speed = document.getElementById('speed');
  const ride = document.getElementById('ride');
  const power = document.getElementById('power');
  const work = document.getElementById('work');
  const status = document.getElementById('status');
  const distance = document.getElementById('distance');
  const score = document.getElementById('score');
  const best = document.getElementById('best');
  const wind = document.getElementById('wind-arrow');
  const flash = document.getElementById('flash');
  let flashTimer = 0;
  let smoothPower = 0;

  function setMode(mode) {
    document.querySelectorAll('#modes button, #intro-modes button').forEach((btn) => {
      btn.classList.toggle('is-on', btn.dataset.mode === mode);
    });
    document.body.dataset.mode = mode;
  }

  return {
    setMode,
    setScore(tags) {
      score.textContent = String(tags);
    },
    setBest(meters, bestKnots, bestTags = 0) {
      best.textContent = `${bestTags} tagged · ${Math.round(meters)} m · ${bestKnots.toFixed(1)} kn`;
    },
    flash(text) {
      flash.textContent = text;
      flash.classList.add('show');
      flashTimer = 1.1;
    },
    update(state, windAngle, dt) {
      speed.textContent = knots(state.speed).toFixed(1);
      const cm = Math.round(state.rideHeight * 100);
      const rideLabel = state.airTime > 0.05 ? 'air' : state.foiling ? 'ride' : 'hull';
      ride.textContent = `${rideLabel} ${cm} cm`;
      smoothPower += (state.riderPower - smoothPower) * Math.min(1, dt * 6);
      power.textContent = `${Math.round(smoothPower)} W`;
      power.classList.toggle('hot', smoothPower > 180);
      work.textContent = `${(state.energyIn / 1000).toFixed(1)} kJ`;
      distance.textContent = `${Math.round(state.distance)} m`;
      if (state.airTime > 0.05) status.textContent = 'Air — W S flip, A D roll';
      else if (state.tacking) status.textContent = 'Tacking through the wind';
      else if (state.inIrons) status.textContent = 'In irons — T to tack';
      else if (state.foiling) status.textContent = 'On foil';
      else if (state.speed < 1.2) status.textContent = 'Push down, then let it rise';
      else status.textContent = 'Hull dragging — keep the rhythm';
      const rel = windAngle - state.yaw;
      wind.style.transform = `rotate(${rel}rad)`;
      document.body.classList.toggle('pumping', state.pumpHeld);
      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) flash.classList.remove('show');
      }
    },
  };
}
