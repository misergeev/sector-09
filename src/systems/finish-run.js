import { state } from '../state.js';
import { writeSave } from '../services/saves.js';
import { earnRunCredits, unlockAchievement } from '../progression.js';
import { timedAchievementWaves } from '../content/hangar.js';
import { recordDaily } from '../services/leaderboard.js';
import { stopInput, showFlightInterface } from '../core/flight.js';
import { showResults } from '../ui/results.js';

function finishRun(timed = false, left = false, failure = '', victory = false) {
  if (state.run.runEnded) return;
  state.run.runEnded = true;
  if (state.run.gameMode === 'campaign') writeSave('sector-09-hangar', state.hangar);
  else earnRunCredits();
  if (timed && state.run.wavesCleared >= timedAchievementWaves) unlockAchievement('timed');
  const rows = state.run.gameMode === 'daily' ? recordDaily(state.run) : null;
  state.run.playing = false;
  stopInput();
  showFlightInterface();
  showResults({ timed, left, failure, victory, rows });
}

export { finishRun };
