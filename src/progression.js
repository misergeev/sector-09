'use strict';

const ships = {
  scout: { name: 'Стриж', speed: 275, shield: 0, dash: 2.4, weapon: 'pulse', cost: 0 },
  heavy: { name: 'Бастион', speed: 235, shield: 3, dash: 3, weapon: 'shotgun', cost: 36 },
  runner: { name: 'Стрела', speed: 320, shield: 2, dash: 1.85, weapon: 'cryo', cost: 32 }
};

const arsenalPrices = { cryo: 16, plasma: 22, arc: 26, beam: 30, grenade: 36 };
const modes = { endless: 'Бесконечный', daily: 'Ежедневный', timed: 'На время · 5 мин' };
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
    sound: saved.sound !== false, effects: saved.effects !== false,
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
  const unlockedWeapons = known(saved.weapons, arsenalPrices);
  const achievements = known(saved.achievements, achievementNames);
  const credits = Number.isSafeInteger(saved.credits) ? Math.max(0, saved.credits) : 0;
  const legacyReward = saved.achievementRewards ? 0
    : achievements.reduce((total, id) => total + (id === 'timed' ? 6 : achievementCredits[id]), 0);
  const state = {
    credits: credits + legacyReward, achievementRewards: true,
    ships: unlockedShips, weapons: unlockedWeapons, perks: known(saved.perks, hangarPerks),
    activeShip: unlockedShips.includes(saved.activeShip) ? saved.activeShip : 'scout',
    activeWeapon: unlockedWeapons.includes(saved.activeWeapon) ? saved.activeWeapon : '',
    achievements
  };
  if (legacyReward) writeSave('sector-09-hangar', state);
  return state;
}

function seededRandom(seed) {
  let state = 0;
  for (const char of String(seed)) state = (Math.imul(state, 31) + char.charCodeAt(0)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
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
  return runSeed === null ? Math.random : seededRandom(JSON.stringify([runSeed, stream, waveLevel, sector]));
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
  if (hangar.achievements.includes(id)) return;
  hangar.achievements.push(id);
  hangar.credits += achievementCredits[id];
  writeSave('sector-09-hangar', hangar);
}

function canOfferWeapon(id) {
  return !Object.hasOwn(arsenalPrices, id) || gameMode === 'daily' || hangar.weapons.includes(id);
}

function earnRunCredits() {
  const credits = Math.floor(Math.sqrt(score)) + Math.floor(2 * Math.sqrt(wavesCleared));
  hangar.credits += credits;
  writeSave('sector-09-hangar', hangar);
  return credits;
}
