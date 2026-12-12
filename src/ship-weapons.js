import { state } from './state.js';
import { gameArt } from './art.js';

// Atlas position and visual length in arena pixels. The tip meets the projectile origin.
const weaponMounts = {
  pulse: [0, 23], shotgun: [1, 25], rail: [2, 34],
  homing: [3, 29], cryo: [4, 25], plasma: [5, 28],
  arc: [6, 28], beam: [7, 27], grenade: [8, 29]
};

function drawMountedWeapon(paint, key, overheated = false) {
  const { mounts } = gameArt;
  if (!mounts) return;
  const [index, length] = weaponMounts[key];
  const cellWidth = 256, cellHeight = 160;
  const scale = length / 240;
  const left = 23 - (cellWidth - 8) * scale;
  const height = cellHeight * scale;
  paint.drawImage(mounts, index % 3 * cellWidth, Math.floor(index / 3) * cellHeight, cellWidth, cellHeight,
    left, -height / 2, cellWidth * scale, height);
  if (overheated) {
    paint.fillStyle = '#ff8769';
    paint.beginPath();
    paint.ellipse(20, 0, 1.8, 2.8, 0, 0, Math.PI * 2);
    paint.fill();
  }
}

export { drawMountedWeapon };
