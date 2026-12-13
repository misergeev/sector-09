import { state } from '../state.js';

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

export { seededRandom, dailyRunSeed, dailyResetTime, randomFor, shuffled };
