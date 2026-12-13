import { enginePorts, exhaustColor, drawDriveEffect } from '../player-ships.js';
import { gameArt } from '../art.js';
import { glowSprite, exhaustSprite } from './sprites.js';
import { drawPlayerModel } from '../render.js';
import { drawMountedWeapon } from '../ship-weapons.js';

function drawInspectionShip(paint, ship, weapon, length) {
  const engines = enginePorts(ship);
  const color = exhaustColor(ship);
  for (let [x, y] of engines) {
    if (!gameArt.fleet && ship.hull === 'scout') {
      x = -24;
      y = Math.sign(y) * 5.5;
    }
    paint.drawImage(glowSprite(color), x - length, y - 7, length + 8, 14);
    paint.drawImage(exhaustSprite(color), x - length, y - 3.5, length + 3, 7);
    drawDriveEffect(paint, ship, x, y, length, color, 0.08);
  }
  drawPlayerModel(paint, true, null, ship);
  drawMountedWeapon(paint, weapon);
}

export { drawInspectionShip };
