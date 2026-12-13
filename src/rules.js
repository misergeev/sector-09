const firstWaveSize = 12;

const lateWaveStart = 16;

/** @param {number} waveLevel */
function waveSize(waveLevel) {
  const late = Math.max(0, waveLevel - lateWaveStart);
  if (waveLevel === 1) return firstWaveSize;
  return 18 + (Math.min(waveLevel, lateWaveStart) - 1) * 6 + Math.floor(48 * late / (late + 16));
}

/** @param {number} points @param {number} cleared */
function runCredits(points, cleared) {
  return Math.floor(Math.sqrt(points)) + Math.min(points, 4) + Math.floor(3 * Math.sqrt(cleared));
}

/** @param {number} n @param {number[]} done */
function canEnterFlight(n, done) {
  if (Number.isInteger(n) && n >= 26 && n <= 30) {
    const first = (n - 26) * 5 + 1;
    return done.includes(first + 1) && done.includes(first + 2);
  }
  if (!Number.isInteger(n) || n < 1 || n > 25) return false;
  const first = n - (n - 1) % 5;
  if (n === first) return n === 1 || done.includes(n - 1);
  if (n === first + 3) return done.includes(first + 1) || done.includes(first + 2);
  return done.includes(n === first + 4 ? n - 1 : first);
}

/** @param {unknown} list */
function readCampaign(list) {
  /** @type {number[]} */
  const done = [];
  if (Array.isArray(list)) for (let n = 1; n <= 30; n++) {
    if (list.includes(n) && canEnterFlight(n, done)) done.push(n);
  }
  return done;
}

/**
 * @template {{limit:number}} T
 * @param {T} upgrade
 * @param {Map<T, number>} ranks
 */
function belowLimit(upgrade, ranks) {
  return (ranks.get(upgrade) ?? 0) < upgrade.limit;
}
const maxShield = 12;

export { firstWaveSize, lateWaveStart, waveSize, runCredits, canEnterFlight, readCampaign, belowLimit, maxShield };
