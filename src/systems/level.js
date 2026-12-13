import { state } from '../state.js';
import { drainPool, enemyShotPool } from '../core/pools.js';
import { stopInput, showFlightInterface } from '../core/flight.js';
import { playSound } from '../audio.js';
import { completeSortie } from '../campaign.js';
import { showLevelRewards } from '../ui/rewards.js';

function finishLevel() {
  state.run.wavesCleared = state.run.level;
  state.run.playing = false;
  drainPool(state.run.enemyShots, enemyShotPool.release);
  state.run.mines.length = state.run.beams.length = 0;
  stopInput();
  showFlightInterface();
  playSound('clear');
  if (state.run.gameMode === 'campaign') completeSortie();
  else showLevelRewards();
}

export { finishLevel };
