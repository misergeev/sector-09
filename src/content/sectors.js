import { height, arenaBounds } from '../dom.js';

const sectorThemes = {
  lab: { deck: ['#223c47f2', '#14222cf1', '#101c27f5'], deckLight: '#70d4cf50', clouds: [[0.24, 0.28, 0.44, '#39728c88'], [0.65, 0.58, 0.36, '#247f7655'], [0.80, 0.20, 0.26, '#599ea146']], accent: '#a7f0d7', floor: ['#111e33', '#05080f'], wall: ['#577785', '#243945'] },
  foundry: { deck: ['#3b2e2cec', '#211e25f3', '#302326f6'], deckLight: '#ed874d6b', clouds: [[0.13, 0.72, 0.34, '#ab49396e'], [0.72, 0.52, 0.43, '#aa613d65'], [0.91, 0.38, 0.24, '#bc764552']], accent: '#ffc278', floor: ['#211622', '#09070e'], wall: ['#8d6e53', '#382a26'] },
  nebula: { deck: ['#302e49e9', '#1d2132ef', '#231d34f3'], deckLight: '#ad93fb53', clouds: [[0.19, 0.21, 0.43, '#56429486'], [0.55, 0.43, 0.34, '#8e4ba775'], [0.84, 0.71, 0.45, '#36568481']], accent: '#c4b4ff', floor: ['#201637', '#080611'], wall: ['#776796', '#302544'] }
};

const baseSpawnPoints = [
  (lane, outside) => ({ x: spawnLaneX(lane), y: -outside }),
  (lane, outside) => ({ x: spawnLaneX(lane), y: height + outside }),
  (lane, outside) => ({ x: arenaBounds.left - outside, y: 30 + lane * (height - 60) }),
  (lane, outside) => ({ x: arenaBounds.right + outside, y: 30 + lane * (height - 60) })
];
const arenaRect = (x, y, width, height) => ({ x, y, width, height });
const hazardCircle = (type, x, y, radius, extra) => ({ type, x, y, radius, ...extra });

function spawnLaneX(lane) {
  return arenaBounds.left + 30 + lane * (arenaBounds.right - arenaBounds.left - 60);
}

function clampArenaX(x, margin = 0) {
  return Math.max(arenaBounds.left + margin, Math.min(arenaBounds.right - margin, x));
}

function clearPoint(point, walls, radius) {
  return walls.every((wall) => point.x < wall.x - radius || point.x > wall.x + wall.width + radius ||
    point.y < wall.y - radius || point.y > wall.y + wall.height + radius);
}

export { sectorThemes, arenaRect, hazardCircle, clampArenaX, clearPoint, baseSpawnPoints };
