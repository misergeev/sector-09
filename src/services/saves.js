/** @param {string} key */
function readSave(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

/** @param {string} key @param {unknown} value */
function writeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep progress in memory if the browser blocks storage.
  }
}

function loadSettings() {
  const saved = readSave('sector-09-settings');
  /** @param {string} key @param {number} fallback @param {number} min @param {number} max */
  const number = (key, fallback, min, max) => Number.isFinite(saved[key]) ?
    Math.min(max, Math.max(min, saved[key])) : fallback;
  return {
    patterns: saved.patterns === true, sound: saved.sound !== false, effects: saved.effects !== false,
    music: saved.music !== false, radio: saved.radio !== false, captions: saved.captions !== false,
    damageNumbers: saved.damageNumbers !== false,
    volume: number('volume', 0.65, 0, 1),
    aim: number('aim', 1, 0.5, 2)
  };
}

function loadBest() {
  try {
    return Number(localStorage.getItem('sector-09-best')) || 0;
  } catch {
    return 0;
  }
}

export { readSave, writeSave, loadSettings, loadBest };
