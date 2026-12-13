import { state } from './state.js';
import { achievementCredits, arsenalPrices } from './content/hangar.js';
import { writeSave } from './services/saves.js';
import { runCredits } from './rules.js';

function unlockAchievement(id) {
  if (state.run.gameMode === 'lab') return;
  if (state.hangar.achievements.includes(id)) return;
  state.hangar.achievements.push(id);
  state.hangar.credits += achievementCredits[id];
  writeSave('sector-09-hangar', state.hangar);
}

function canOfferWeapon(id) {
  return !Object.hasOwn(arsenalPrices, id) || state.run.gameMode === 'daily' || state.hangar.weapons.includes(id);
}


function earnRunCredits() {
  const credits = runCredits(state.run.score, state.run.wavesCleared);
  state.hangar.credits += credits;
  writeSave('sector-09-hangar', state.hangar);
  return credits;
}

export { unlockAchievement, canOfferWeapon, earnRunCredits };
