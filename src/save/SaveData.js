const KEY = 'hydrofoil.save.v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { v: 1, bestDistance: 0, bestKnots: 0, bestTags: 0, mode: 'none' };
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return { v: 1, bestDistance: 0, bestKnots: 0, bestTags: 0, mode: 'none' };
    return {
      v: 1,
      bestDistance: Number(data.bestDistance) || 0,
      bestKnots: Number(data.bestKnots) || 0,
      bestTags: Number(data.bestTags) || 0,
      mode: data.mode === 'wing' || data.mode === 'sail' ? data.mode : 'none',
    };
  } catch {
    return { v: 1, bestDistance: 0, bestKnots: 0, bestTags: 0, mode: 'none' };
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, v: 1 }));
  } catch {
    /* private mode or a full disk — the run still plays */
  }
}
