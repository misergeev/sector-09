import { readSave, writeSave } from './saves.js';
import { ships, rareModules, arsenalPrices, achievementNames, achievementCredits, hangarPerks } from '../content/hangar.js';
import { readCampaign } from '../rules.js';
import { readSupplies } from '../content/supplies.js';
import { readShipRanks } from '../ship-tree.js';
import { readShipStyle } from '../content/styles.js';

function loadHangar() {
  const saved = readSave('sector-09-hangar');
  const known = (list, catalog) => Array.isArray(list) ? [...new Set(list.filter((key) =>
    typeof key === 'string' && Object.hasOwn(catalog, key)))] : [];
  const unlockedShips = known(saved.ships, ships);
  const modules = known(saved.modules, rareModules);
  const equipment = Object.fromEntries(Object.keys(ships).map(id => {
    const slots = {};
    for (const slot of ['drive', 'core']) {
      const key = saved.equipment?.[id]?.[slot];
      if (modules.includes(key) && rareModules[key].slot === slot) slots[slot] = key;
    }
    return [id, slots];
  }));
  const unlockedWeapons = known(saved.weapons, arsenalPrices);
  const achievements = known(saved.achievements, achievementNames);
  const credits = Number.isSafeInteger(saved.credits) ? Math.max(0, saved.credits) : 0;
  const legacyReward = saved.achievementRewards ? 0
    : achievements.reduce((total, id) => total + (id === 'timed' ? 6 : achievementCredits[id]), 0);
  const localState = {
    modules, equipment,
    completed: readCampaign(saved.completed),
    supplies: readSupplies(saved.supplies),
    ranks: readShipRanks(saved.ranks),
    styles: Object.fromEntries(Object.keys(ships).map(id => [id, readShipStyle(saved.styles?.[id])])),
    credits: credits + legacyReward, achievementRewards: true,
    ships: unlockedShips, weapons: unlockedWeapons, perks: known(saved.perks, hangarPerks),
    activeShip: unlockedShips.includes(saved.activeShip) ? saved.activeShip : 'scout',
    activeWeapon: unlockedWeapons.includes(saved.activeWeapon) ? saved.activeWeapon : '',
    achievements
  };
  if (legacyReward) writeSave('sector-09-hangar', localState);
  return localState;
}

export { loadHangar };
