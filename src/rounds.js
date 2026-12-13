import { state } from './state.js';
import { modes } from './content/hangar.js';
import { modeSelect, runTimer, hud } from './dom.js';
import { flightInfo } from './content/flights.js';
import { dailyRunSeed } from './core/random.js';
import { runLoadout } from './core/loadout.js';
import { shipStats } from './ship-tree.js';
import { createBuild } from './core/build.js';
import { startLab, leaveLab } from './lab.js';
import { startLevel } from './systems/start-level.js';
import { finishRun } from './systems/finish-run.js';
import { enableAudio } from './audio.js';

function startRound() {
  state.run.level = 1;
  state.run.wavesCleared = 0;
  state.run.sectorHistory.length = 0;
  state.run.gameMode = Object.hasOwn(modes, modeSelect.value) ? modeSelect.value : 'endless';
  if (state.run.gameMode === 'campaign') state.run.level = 1 + flightInfo().index * 2;
  state.run.runSeed = state.run.gameMode === 'daily' ? dailyRunSeed() : null;
  const { ship, weapon } = runLoadout(state.run.gameMode);
  state.run.runClock = 0;
  state.run.runStartCredits = state.hangar.credits;
  state.run.runEnded = false;
  runTimer.hidden = state.run.gameMode !== 'timed';
  state.run.score = 0;
  state.run.startedShip = ship.name;
  state.player.ship = ship;
  const stats = shipStats(ship, state.run.gameMode === 'daily');
  state.player.stats = stats;
  state.player.revivalReady = ship.hull === 'phoenix';
  document.querySelector('#ability-row').hidden = !ship.ability;
  document.querySelector('#ability-name').textContent = ship.ability ?? '';
  state.run.rerolls = Number(state.run.gameMode !== 'daily' && state.hangar.perks.includes('reroll'));
  state.player.shield = stats.shield;
  state.player.build = createBuild(stats, weapon);
  hud.open = false;
  if (state.run.gameMode === 'lab') return startLab();
  startLevel(state.run.gameMode === 'campaign' ? flightInfo().layout : undefined);
}

function endRound(timed = false, left = false, failure = '', victory = false) {
  if (state.run.runEnded) return;
  if (state.run.gameMode === 'lab') return leaveLab();
  finishRun(timed, left, failure, victory);
}

function playFromMenu() {
  enableAudio();
  startRound();
}

export { endRound, playFromMenu, startRound };
