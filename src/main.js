import './styles.css';
import { createGame } from './game/Game.js';
import { mountDevPanel } from './dev/DevPanel.js';

function showFatal(message) {
  const el = document.getElementById('fatal');
  el.hidden = false;
  el.querySelector('p').textContent = message;
}

const canvas = document.getElementById('view');
let game = null;

try {
  game = createGame(canvas);
} catch (err) {
  showFatal(err?.message || 'WebGL failed to start.');
}

if (game) {
  const dev = mountDevPanel(game);
  if (dev) {
    game.onFrame((dt) => dev.fps(1 / Math.max(dt, 0.0001)));
  }
  document.getElementById('launch').addEventListener('click', () => game.launch());
  document.getElementById('mute').addEventListener('click', () => {
    const muted = game.audio.toggleMute();
    document.getElementById('mute').textContent = muted ? 'Sound off' : 'Sound on';
  });
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    if (!game.launched && (event.code === 'Enter' || event.code === 'Space')) game.launch();
    if (event.code === 'KeyR') game.reset();
    if (event.code === 'KeyM') {
      const muted = game.audio.toggleMute();
      document.getElementById('mute').textContent = muted ? 'Sound off' : 'Sound on';
    }
  });
}

window.addEventListener('error', (event) => {
  console.error(event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
});
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  showFatal('The graphics context was lost. Reload the page.');
});
