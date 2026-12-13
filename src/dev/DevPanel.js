export function mountDevPanel(game) {
  const params = new URLSearchParams(location.search);
  const show = params.has('dev');
  if (!show) return;
  const panel = document.getElementById('dev-panel');
  panel.hidden = false;
  const wind = panel.querySelector('#dev-wind');
  const waves = panel.querySelector('#dev-waves');
  const fps = panel.querySelector('#dev-fps');
  wind.addEventListener('input', () => game.setWindMul(Number(wind.value)));
  waves.addEventListener('input', () => game.setWaveScale(Number(waves.value)));
  panel.querySelector('#dev-speed').addEventListener('click', () => game.grantSpeed());
  panel.querySelector('#dev-reset').addEventListener('click', () => game.reset());
  return {
    fps(value) {
      fps.textContent = `${Math.round(value)} fps`;
    },
  };
}
