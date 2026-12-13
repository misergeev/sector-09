import { startButton, modeSelect, dailyReset, menuWeapon, hangarDialog, overlay, welcome } from '../dom.js';
import { dailyResetTime } from '../core/random.js';
import { runLoadout } from '../core/loadout.js';
import { weapons } from '../weapons.js';
import { drawMenuShip } from '../render.js';
import { drawHangarShip } from './hangar-preview.js';

function updateMenu() {
  startButton.textContent = modeSelect.value === 'campaign' ? 'Карта галактики' : modeSelect.value === 'lab' ? 'Настроить комнату' : 'Начать игру';
  dailyReset.hidden = modeSelect.value !== 'daily';
  if (!dailyReset.hidden) dailyReset.textContent = `Сброс в ${dailyResetTime()} по местному времени.`;
  const { ship, weapon } = runLoadout(modeSelect.value);
  menuWeapon.textContent = weapons[weapon].name;
  drawMenuShip(weapon, ship);
  if (hangarDialog.open) drawHangarShip();
}

function showWelcome() {
  overlay.hidden = true;
  welcome.hidden = false;
  welcome.scrollTop = 0;
  updateMenu();
  startButton.focus();
}

export { updateMenu, showWelcome };
