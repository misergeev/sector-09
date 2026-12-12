import { width, height } from './dom.js';

const mint = '#a7f0d7';
const coral = '#ff9274';
const stickRadius = 36;
const stickDeadZone = 5;
const dashDuration = 0.16;
const dashSpeed = 1120;
const capturePoint = { x: width / 2, y: height / 2, radius: 85 };
const mineRadius = 64;
const mineFuse = 2;
const laserWidth = 28;
const laserWindup = 1.15;
const laserColor = '#f699ff';
const shockwaveDuration = 0.26;
const wallThickness = 24;
const attackColor = '#ff77ba';
const shooterWindup = 0.8;
const bossColor = '#c9afff';
const bossOpening = Math.PI / 3;
const bossShieldSpeed = 1.75;
const bossVulnerability = 0.8;
const bossVolley = [-0.26, 0, 0.26];
const maxShield = 12;
const openingWave = {
  label: 'Первая волна',
  roster: ['standard', 'scout', 'standard', 'scout']
};
const wavePatterns = [
  {
    label: 'Смешанная волна',
    roster: ['standard', 'scout', 'armored', 'summoner', 'barrier', 'laser']
  },
  {
    label: 'Минное поле',
    objective: 'survive',
    roster: ['scout', 'miner', 'scout', 'standard'],
    laneOffsets: [-0.12, 0, 0.12, 0],
    intervals: [0.35, 0.35, 0.6, 2.7]
  },
  {
    label: 'Фланговая атака',
    objective: 'capture',
    roster: ['flanker', 'laser'],
    laneOffsets: [0, 0],
    oppositeSides: true,
    intervals: [0.24, 1.76]
  },
  {
    label: 'Стрелки',
    roster: ['barrier', 'shooter', 'teleporter', 'kamikaze', 'miner'],
    laneOffsets: [0, -0.07, 0.07, 0.14, 0],
    intervals: [0.65, 0.55, 0.55, 0.65, 2.6]
  },
  {
    label: 'Волна босса',
    roster: ['armored', 'standard', 'shooter', 'scout', 'flanker', 'armored']
  }
];
const oppositeEdges = [1, 0, 3, 2];

export { attackColor, bossColor, bossOpening, bossShieldSpeed, bossVolley, bossVulnerability, capturePoint, coral, dashDuration, dashSpeed, laserColor, laserWidth, laserWindup, maxShield, mineFuse, mineRadius, mint, openingWave, oppositeEdges, shockwaveDuration, shooterWindup, stickDeadZone, stickRadius, wallThickness, wavePatterns };
