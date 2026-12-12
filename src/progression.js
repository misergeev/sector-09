import { runCredits } from './rules.js';
import { state } from './state.js';
import { readCampaign } from './campaign.js';
import { readSupplies } from './encounters.js';
import { readShipRanks } from './ship-tree.js';
import { readShipStyle } from './player-ships.js';

const ships = {
  scout: { hull: 'scout', name: 'Стриж', speed: 275, shield: 0, dash: 2.4, weapon: 'pulse', cost: 0 },
  heavy: { hull: 'heavy', name: 'Бастион', speed: 235, shield: 3, dash: 3, weapon: 'shotgun', cost: 36 },
  runner: { hull: 'runner', name: 'Стрела', speed: 320, shield: 2, dash: 1.85, weapon: 'cryo', cost: 32 },
  phantom: { hull: 'phantom', name: 'Фантом', speed: 300, shield: 1, dash: 2.8, weapon: 'homing', cost: 44,
    ability: 'Фазовый сдвиг', description: s => 'После рывка корабль неуязвим ещё ' + s.ghost.toLocaleString('ru-RU') + ' с.' },
  frost: { hull: 'frost', name: 'Иней', speed: 255, shield: 2, dash: 2.7, weapon: 'cryo', cost: 48,
    ability: 'Холодная волна', description: s => 'В конце рывка замедляет видимых дронов в радиусе ' + s.frostRadius + ' пикс. на ' + s.frostTime.toLocaleString('ru-RU') + ' с.' },
  pulsar: { hull: 'pulsar', name: 'Пульсар', speed: 265, shield: 1, dash: 3.1, weapon: 'rail', cost: 52,
    ability: 'Звёздный залп', description: s => 'В конце рывка выпускает ' + s.pulseCount + ' импульсов во все стороны.' },
  phoenix: { hull: 'phoenix', name: 'Феникс', speed: 245, shield: 2, dash: 2.9, weapon: 'plasma', cost: 60,
    ability: 'Возрождение', description: s => 'Раз за забег переживает смертельное попадание. Щит +' + s.reviveShield + ', защита на ' + s.reviveTime.toLocaleString('ru-RU') + ' с.' },
  storm: { hull: 'storm', name: 'Шторм', speed: 285, shield: 1, dash: 2.8, weapon: 'arc', cost: 64,
    ability: 'Ионный разряд', description: s => 'Истребитель РЭБ. После рывка оглушает дронов в прямой видимости на ' + s.stunTime.toLocaleString('ru-RU') + ' с в радиусе ' + s.fieldRadius + ' пикс.' },
  aegis: { hull: 'aegis', name: 'Эгида', speed: 225, shield: 4, dash: 3.25, weapon: 'beam', cost: 72,
    ability: 'Перехват', description: s => 'Фрегат прикрытия. После рывка уничтожает вражеские снаряды в радиусе ' + s.fieldRadius + ' пикс. и получает защиту на ' + s.guardTime.toLocaleString('ru-RU') + ' с.' }
};

const moduleSets = {
  comet: { name: 'Комета', text: 'дальность рывка +20%', bonus: { dashRange: 0.2 } },
  citadel: { name: 'Цитадель', text: 'щит +1 в начале каждой волны', bonus: { shieldPerLevel: 1 } },
  spark: { name: 'Искра', text: 'пробитие +1 цель', bonus: { pierce: 1 } }
};
const rareModules = {
  injector: { slot: 'drive', set: 'comet', name: 'Инжектор', cost: 24, text: 'Скорость +20 пикс./с', bonus: { speed: 20 } },
  capacitor: { slot: 'core', set: 'comet', name: 'Конденсатор', cost: 30, text: 'Перезарядка рывка −0,2 с', bonus: { dash: -0.2 } },
  damper: { slot: 'drive', set: 'citadel', name: 'Демпфер', cost: 26, text: 'Защита после удара +0,25 с', bonus: { phase: 0.25 } },
  plating: { slot: 'core', set: 'citadel', name: 'Бронекапсула', cost: 32, text: 'Стартовый щит +1', bonus: { shield: 1 } },
  accelerator: { slot: 'drive', set: 'spark', name: 'Ускоритель', cost: 28, text: 'Скорость снарядов +110 пикс./с', bonus: { bulletSpeed: 110 } },
  ionizer: { slot: 'core', set: 'spark', name: 'Ионизатор', cost: 34, text: 'Длительность эффектов оружия +30%', bonus: { statusDuration: 0.3 } }
};

function equippedSet(slots) {
  const set = rareModules[slots.drive]?.set;
  return set && set === rareModules[slots.core]?.set ? moduleSets[set] : null;
}

const arsenalPrices = { cryo: 16, plasma: 22, arc: 26, beam: 30, grenade: 36 };
const modes = { lab: 'Тестовая комната', endless: 'Бесконечный', campaign: 'Кампания', daily: 'Ежедневный', timed: 'На время · 5 мин' };
const hangarPerks = {
  shield: { label: 'Стартовый щит +1', cost: 20 },
  reroll: { label: 'Одно обновление карточек за забег', cost: 24 }
};
const timedAchievementWaves = 3;
const achievementCredits = { boss: 6, sector10: 8, combo10: 4, timed: 3 };
const achievementNames = { boss: 'Первый босс', sector10: 'Волна 10', combo10: 'Комбо ×10',
  timed: `Пять минут в бою · пройдено волн: ${timedAchievementWaves}` };

function readSave(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function writeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep progress in memory if the browser blocks storage.
  }
}

function loadSettings() {
  const saved = readSave('sector-09-settings');
  const number = (key, fallback, min, max) => Number.isFinite(saved[key]) ?
    Math.min(max, Math.max(min, saved[key])) : fallback;
  return {
    patterns: saved.patterns === true, sound: saved.sound !== false, effects: saved.effects !== false,
    music: saved.music !== false, radio: saved.radio !== false, captions: saved.captions !== false,
    damageNumbers: saved.damageNumbers !== false,
    volume: number('volume', 0.65, 0, 1),
    aim: number('aim', 1, 0.5, 2)
  };
}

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

function seededRandom(seed) {
  let localState = 0;
  for (const char of String(seed)) localState = (Math.imul(localState, 31) + char.charCodeAt(0)) >>> 0;
  return () => {
    localState = (localState + 0x6d2b79f5) >>> 0;
    let value = localState;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function dailyRunSeed(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'UTC', year: 'numeric', month: '2-digit',
    day: '2-digit' }).format(date);
}

function dailyResetTime(date = new Date()) {
  const midnight = new Date(date);
  midnight.setUTCHours(24, 0, 0, 0);
  return midnight.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function randomFor(stream, waveLevel, sector = '') {
  return state.run.runSeed === null ? Math.random : seededRandom(JSON.stringify([state.run.runSeed, stream, waveLevel, sector]));
}

function shuffled(values, random) {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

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

export { ships, moduleSets, rareModules, equippedSet, arsenalPrices, modes, hangarPerks, timedAchievementWaves, achievementCredits, achievementNames, readSave, writeSave, loadSettings, loadHangar, seededRandom, dailyRunSeed, dailyResetTime, randomFor, shuffled, unlockAchievement, canOfferWeapon, earnRunCredits };
