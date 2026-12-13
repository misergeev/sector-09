import { readSave, writeSave } from './saves.js';

/** @typedef {{score:number, level:number}} DailyScore */

/** @param {DailyScore & {runSeed:string}} run */
function recordDaily(run) {
  const saved = readSave('sector-09-board');
  /** @type {DailyScore[]} */
  const previous = saved.day === run.runSeed && Array.isArray(saved.rows) ? saved.rows : [];
  const rows = previous.filter(row => Number.isSafeInteger(row?.score) && Number.isSafeInteger(row.level));
  rows.push({ score: run.score, level: run.level });
  rows.sort((a, b) => b.score - a.score || b.level - a.level);
  rows.length = Math.min(10, rows.length);
  writeSave('sector-09-board', { day: run.runSeed, rows });
  return rows;
}

export { recordDaily };
