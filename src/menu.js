import { state } from './state.js';
import { dailyResetTime } from './progression.js';
import { openGalaxy } from './campaign.js';
import { openLab, bindLab } from './lab.js';
import { weapons } from './weapons.js';
import { enableAudio } from './audio.js';
import { bindSettings, drawHangarShip, showHangar, bindHangarView, showInterrupt, closeInterrupt, dismissInterrupt } from './ui.js';
import { drawMenuShip } from './render.js';
import { arena, pauseButton, startButton, playAgainButton, fullscreenButton, menuWeapon, modeSelect, dailyReset, empButton, settingsDialog, hangarDialog, dashButton, interrupt, resumeButton, restartButton } from './dom.js';
import { resizeArena, stopInput, useEmp, startDash } from './controls.js';
import { startRound, runLoadout, endRound, showWelcome, playFromMenu } from './rounds.js';

function syncFullscreenButton() {
  fullscreenButton.hidden = !document.fullscreenEnabled;
  fullscreenButton.textContent = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'Во весь экран';
}
function openSettings() {
  stopInput();
  settingsDialog.showModal();
}
function updateMenu() {
  startButton.textContent = modeSelect.value === 'campaign' ? 'Карта галактики' : modeSelect.value === 'lab' ? 'Настроить комнату' : 'Начать игру';
  dailyReset.hidden = modeSelect.value !== 'daily';
  if (!dailyReset.hidden) dailyReset.textContent = `Сброс в ${dailyResetTime()} по местному времени.`;
  const { ship, weapon } = runLoadout(modeSelect.value);
  menuWeapon.textContent = weapons[weapon].name;
  drawMenuShip(weapon, ship);
  if (hangarDialog.open) drawHangarShip();
}

function bindMenu() {
  startButton.addEventListener('click', () => modeSelect.value === 'campaign' ? openGalaxy() : modeSelect.value === 'lab' ? openLab() : playFromMenu());
  document.querySelector('#back-galaxy').addEventListener('click', openGalaxy);
  playAgainButton.addEventListener('click', playFromMenu);
  document.querySelector('#return-menu').addEventListener('click', showWelcome);
  bindSettings();
  bindLab();

  fullscreenButton.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // The arena already fills the viewport when the browser blocks fullscreen.
    }
  });
  document.addEventListener('fullscreenchange', () => {
    syncFullscreenButton();
    resizeArena();
  });
  document.querySelector('#settings-open').addEventListener('click', openSettings);
  document.querySelector('#settings-pause').addEventListener('click', openSettings);

  modeSelect.addEventListener('change', updateMenu);
  document.querySelector('#close-settings').addEventListener('click', () => settingsDialog.close());
  document.querySelector('#hangar-open').addEventListener('click', showHangar);
  bindHangarView();
  document.querySelector('#close-hangar').addEventListener('click', () => hangarDialog.close());
  empButton.addEventListener('click', useEmp);
  dashButton.addEventListener('click', startDash);
  pauseButton.addEventListener('click', () => showInterrupt());
  document.querySelector('#leave-run').addEventListener('click', () => {
    state.run.returnToPause = true;
    showInterrupt('leave');
  });
  document.querySelector('#confirm-leave').addEventListener('click', () => {
    closeInterrupt();
    endRound(false, true);
  });
  resumeButton.addEventListener('click', dismissInterrupt);
  restartButton.addEventListener('click', () => {
    closeInterrupt();
    enableAudio();
    startRound();
  });
  interrupt.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismissInterrupt();
  });
}

export { bindMenu, syncFullscreenButton, updateMenu };
