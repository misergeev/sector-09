import { rerollButton, arenaLayoutDisplay, weaponName, weaponStatus, objectiveLabel, waveTypeDisplay, empMeter, welcome, overlay, resultActions, rewardBuild, choices, canvas } from '../dom.js';
import { state } from '../state.js';
import { weapons } from '../weapons.js';
import { missionTypes } from '../objectives.js';
import { showFlightInterface } from '../core/flight.js';
import { showScores } from './hud.js';

function showLevel(layout) {
  rerollButton.hidden = true;
  arenaLayoutDisplay.textContent = state.run.sectorCondition ? layout.label + ' · ' + state.run.sectorCondition.label : layout.label;
  weaponName.textContent = weapons[state.player.build.weapon].name;
  weaponStatus.hidden = state.player.build.weapon !== 'beam';
  objectiveLabel.textContent = state.run.mission ? missionTypes.find(type => type.id === state.run.mission.id).hud : state.run.wave.objective === 'survive' ? 'Выжить' : state.run.wave.objective === 'capture' ? 'Захват' : 'Цели';
  waveTypeDisplay.textContent = state.run.wave.label;
  empMeter.hidden = (state.run.level <= 5 && state.run.gameMode !== 'lab');
  showFlightInterface();
  welcome.hidden = true;
  overlay.hidden = true;
  resultActions.hidden = true;
  rewardBuild.hidden = true;
  rewardBuild.open = false;
  choices.hidden = true;
  choices.replaceChildren();
  overlay.classList.remove('upgrade-panel');
  overlay.setAttribute('data-loss', 'false');
  document.querySelector('#result-stats').hidden = true;
  showScores();
  canvas.focus({ preventScroll: true });
}

export { showLevel };
