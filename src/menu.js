import { fullscreenButton, settingsDialog, startButton, modeSelect, playAgainButton, hangarDialog, empButton, dashButton, pauseButton, resumeButton, restartButton, interrupt } from './dom.js';
import { stopInput } from './core/flight.js';
import { openGalaxy } from './campaign.js';
import { openLab, bindLab } from './lab.js';
import { playFromMenu, endRound, startRound } from './rounds.js';
import { showWelcome, updateMenu } from './ui/menu-view.js';
import { bindSettings } from './ui/settings.js';
import { resizeArena } from './controls.js';
import { showHangar, bindHangarView } from './ui/hangar.js';
import { useEmp, startDash } from './systems/actions.js';
import { showInterrupt, closeInterrupt, dismissInterrupt } from './ui/pause.js';
import { state } from './state.js';
import { enableAudio } from './audio.js';

function syncFullscreenButton() {
  fullscreenButton.hidden = !document.fullscreenEnabled;
  fullscreenButton.textContent = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'Во весь экран';
}
function openSettings() {
  stopInput();
  settingsDialog.showModal();
}

function bindMenu() {
  startButton.addEventListener('click', () => modeSelect.value === 'campaign' ? openGalaxy() : modeSelect.value === 'lab' ? openLab() : playFromMenu());
  document.querySelector('#back-galaxy').addEventListener('click', openGalaxy);
  playAgainButton.addEventListener('click', playFromMenu);
  document.querySelector('#return-menu').addEventListener('click', showWelcome);
  bindSettings();
  bindLab(playFromMenu);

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

export { bindMenu, syncFullscreenButton };
