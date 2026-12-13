import { state } from '../state.js';
import { writeSave } from '../services/saves.js';
import { enableAudio } from '../audio.js';
import { overlay } from '../dom.js';

function bindSettings() {
  for (const [key, id] of Object.entries({ patterns: '#patterns', sound: '#sound-enabled', effects: '#effects', damageNumbers: '#damage-numbers',
    music: '#music-enabled', radio: '#radio-enabled', captions: '#captions-enabled',
    volume: '#volume', aim: '#aim-sensitivity' })) {
    const control = document.querySelector(id);
    const toggle = typeof state.settings[key] === 'boolean';
    if (toggle) control.checked = state.settings[key];
    else control.value = state.settings[key];
    control.addEventListener('input', () => {
      state.settings[key] = toggle ? control.checked : Number(control.value);
      writeSave('sector-09-settings', state.settings);
      if (key === 'sound' && state.settings.sound) enableAudio();
      if (key === 'effects') overlay.closest?.('main')?.classList.toggle('effects-enabled', state.settings.effects);
    });
  }
  overlay.closest?.('main')?.classList.toggle('effects-enabled', state.settings.effects);
}

export { bindSettings };
