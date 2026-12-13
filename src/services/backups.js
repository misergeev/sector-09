import { readSave } from './saves.js';
import { loadHangar } from './hangar.js';

const backupKeys = ['sector-09-settings', 'sector-09-hangar', 'sector-09-best', 'sector-09-board'];

function createBackup({ settings, hangar, run }) {
  return { version: 1, settings, hangar, best: run.best, board: readSave(backupKeys[3]) };
}

function parseBackup(text) {
  const data = JSON.parse(text);
  if (data.version !== 1 || typeof data.settings?.sound !== 'boolean' ||
      !Array.isArray(data.hangar?.ships) || !Number.isSafeInteger(data.hangar.credits) ||
      !Number.isSafeInteger(data.best) || data.best < 0) throw Error('Invalid save');
  return data;
}

function restoreBackup(data) {
  const previous = backupKeys.map(key => localStorage.getItem(key));
  try {
    [data.settings, data.hangar, data.best, data.board ?? {}].forEach((value, i) =>
      localStorage.setItem(backupKeys[i], JSON.stringify(value)));
    loadHangar();
  } catch (error) {
    backupKeys.forEach((key, i) => previous[i] === null
      ? localStorage.removeItem(key) : localStorage.setItem(key, previous[i]));
    throw error;
  }
}

export { createBackup, parseBackup, restoreBackup };
