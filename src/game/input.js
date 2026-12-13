const MODES = ['none', 'wing', 'sail'];

export function createInput() {
  const state = {
    pump: false,
    steer: 0,
    trim: 0,
    jump: false,
    tack: false,
    mode: 'none',
  };
  const keys = new Set();
  let keyPump = false;
  let pointerPump = false;
  let keyTack = false;
  let pointerTack = false;

  function syncPump() {
    state.pump = keyPump || pointerPump;
  }

  function syncTack() {
    state.tack = keyTack || pointerTack;
  }

  function syncAxes() {
    let steer = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) steer += 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) steer -= 1;
    const left = document.getElementById('steer-left');
    const right = document.getElementById('steer-right');
    if (left?.dataset.held === '1') steer += 1;
    if (right?.dataset.held === '1') steer -= 1;
    state.steer = Math.max(-1, Math.min(1, steer));
    let trim = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) trim -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) trim += 1;
    state.trim = Math.max(-1, Math.min(1, trim));
  }

  function setMode(mode) {
    state.mode = MODES.includes(mode) ? mode : 'none';
  }

  function onKey(down, event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (!down) keys.delete(event.code);
    if (event.code === 'Space') {
      keyPump = down;
      syncPump();
      event.preventDefault();
    }
    if (event.code === 'KeyF' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      state.jump = down;
    }
    if (event.code === 'KeyT') {
      keyTack = down;
      syncTack();
    }
    if (down && event.code === 'Digit1') setMode('none');
    if (down && event.code === 'Digit2') setMode('wing');
    if (down && event.code === 'Digit3') setMode('sail');
    syncAxes();
  }

  function holdButton(id, flag) {
    const el = document.getElementById(id);
    if (!el) return;
    const start = (event) => {
      event.preventDefault();
      el.dataset.held = '1';
      if (flag === 'pump') {
        pointerPump = true;
        syncPump();
      }
      syncAxes();
    };
    const end = () => {
      el.dataset.held = '0';
      if (flag === 'pump') {
        pointerPump = false;
        syncPump();
      }
      syncAxes();
    };
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointerleave', end);
    el.addEventListener('pointercancel', end);
  }

  window.addEventListener('keydown', (e) => onKey(true, e));
  window.addEventListener('keyup', (e) => onKey(false, e));
  window.addEventListener('blur', () => {
    keys.clear();
    keyPump = false;
    pointerPump = false;
    keyTack = false;
    pointerTack = false;
    state.jump = false;
    syncPump();
    syncTack();
    syncAxes();
  });

  const canvas = document.getElementById('view');
  let seaPump = false;
  let seaX = 0;
  let seaY = 0;
  canvas?.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    if (event.target.closest && event.target.closest('button')) return;
    seaPump = true;
    seaX = event.clientX;
    seaY = event.clientY;
    pointerPump = true;
    syncPump();
  });
  window.addEventListener('pointermove', (event) => {
    if (!seaPump) return;
    const dx = event.clientX - seaX;
    const dy = event.clientY - seaY;
    if (dx * dx + dy * dy > 36) {
      seaPump = false;
      pointerPump = false;
      syncPump();
    }
  });
  window.addEventListener('pointerup', () => {
    seaPump = false;
    if (document.getElementById('push')?.dataset.held === '1') return;
    pointerPump = false;
    syncPump();
  });

  holdButton('push', 'pump');
  holdButton('steer-left', 'steer');
  holdButton('steer-right', 'steer');

  const tackBtn = document.getElementById('tack');
  if (tackBtn) {
    const startTack = (event) => {
      event.preventDefault();
      pointerTack = true;
      tackBtn.dataset.held = '1';
      syncTack();
    };
    const endTack = () => {
      pointerTack = false;
      tackBtn.dataset.held = '0';
      syncTack();
    };
    tackBtn.addEventListener('pointerdown', startTack);
    tackBtn.addEventListener('pointerup', endTack);
    tackBtn.addEventListener('pointerleave', endTack);
    tackBtn.addEventListener('pointercancel', endTack);
  }

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  return { state, setMode };
}
