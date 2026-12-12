import { state } from './state.js';
import { gameArt, shipCellSize } from './art.js';
import { glowSprite, exhaustSprite } from './effects.js';
import { drawPlayerModel } from './render.js';
import { drawMountedWeapon } from './ship-weapons.js';

const styleParts = { paint: 'Корпус', engine: 'Двигатели', lights: 'Подсветка', decal: 'Эмблема' };
const paintColors = {
  stock: ['Заводской цвет', null], ice: ['Ледяной', '#74dfff'], mint: ['Мята', '#4bffb5'],
  gold: ['Янтарь', '#ffb338'], red: ['Коралл', '#ff5562'], violet: ['Аметист', '#b28aff'],
  pearl: ['Жемчуг', '#edf6ff']
};
const decals = { stock: 'Нет', stripes: 'Полосы', star: 'Звезда', code: '09' };

function readShipStyle(raw) {
  const result = {};
  for (const part of Object.keys(styleParts)) {
    const value = raw?.[part];
    result[part] = typeof value === 'string' && Object.hasOwn(part === 'decal' ? decals : paintColors, value)
      ? value : 'stock';
  }
  return result;
}

function exhaustColor(ship, boost = false) {
  const color = paintColors[state.hangar.styles[ship.hull].engine][1];
  return color ?? (boost ? '#65bfff' : hullDesigns[ship.hull].color);
}

// Keep one painted version per hull. Changing exhaust does not rebuild the artwork.
const paintedShips = new Map();
function paintedHull(ship) {
  const id = ship.hull;
  const { paint, lights, decal } = state.hangar.styles[id];
  if (paint === 'stock' && lights === 'stock' && decal === 'stock') return null;
  const key = [paint, lights, decal].join('/');
  const cached = paintedShips.get(id);
  if (cached?.key === key) return cached;
  const scout = id === 'scout';
  const original = scout && !gameArt.fleet ? gameArt.showcase : shipArtwork(ship).detail;
  if (!original) return null;
  const detail = document.createElement('canvas');
  detail.width = detail.height = 680;
  const p = detail.getContext('2d');
  p.translate(340, 340);
  p.scale(10, 10);
  if (scout && !gameArt.fleet) p.drawImage(original, -32, -27.5, 55, 55);
  else p.drawImage(original, -34, -34, 68, 68);
  p.globalCompositeOperation = 'source-atop';
  if (paint !== 'stock') {
    const color = paintColors[paint][1];
    const finish = p.createLinearGradient(-18, -20, 7, 18);
    finish.addColorStop(0, color + '99');
    finish.addColorStop(0.45, color + '48');
    finish.addColorStop(1, color + '94');
    p.fillStyle = finish;
    p.fillRect(-34, -34, 68, 68);
  }
  const accent = paintColors[lights][1] ?? hullDesigns[id].color;
  for (const side of [-1, 1]) {
    p.save();
    p.scale(1, side);
    if (lights !== 'stock') {
      const [x, y] = hullDesigns[id].light ?? (scout ? [-24, 6.5] : id === 'heavy' ? [-14, 18] : [-21, 6]);
      p.fillStyle = '#0c1825';
      p.fillRect(x-0.4, y-1.2, 8.8, 2.4);
      p.fillStyle = accent;
      p.fillRect(x, y-0.72, 8, 1.44);
      p.fillStyle = '#ffffffce';
      p.fillRect(x+1, y-0.22, 6, 0.44);
      p.drawImage(glowSprite(accent), x-3, y-7, 14, 14);
      p.fillStyle = accent;
      p.fillRect(-9, 3.95, 7, 0.7);
    }
    if (decal !== 'stock') {
      const runner = id === 'runner';
      const [x, y] = hullDesigns[id].badge ?? [scout ? -14 : runner ? -10 : -1, runner ? 11 : 13];
      p.translate(x, y);
      if (runner) {
        p.rotate(-0.43);
        p.scale(0.78, 0.68);
      }
      if (side < 0) p.scale(1, -1);
      p.fillStyle = '#f6faff';
      p.strokeStyle = '#101b2c';
      p.lineWidth = 0.6;
      if (decal === 'code') {
        p.font = '900 5px monospace';
        p.strokeText('09', -3, 1.7);
        p.fillText('09', -3, 1.7);
      } else if (decal === 'star') {
        p.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 1.5 : 3.6;
          p.lineTo(r * Math.cos(i*Math.PI/5), r * Math.sin(i*Math.PI/5));
        }
        p.closePath();
        p.stroke();
        p.fill();
      } else {
        p.rotate(side * 0.32);
        for (const x of [-2, 0.5]) {
          p.strokeRect(x, -4, 1.35, 8);
          p.fillRect(x, -4, 1.35, 8);
        }
      }
    }
    p.restore();
  }
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = shipCellSize;
  const small = sprite.getContext('2d');
  small.imageSmoothingQuality = 'high';
  small.drawImage(detail, 0, 0, shipCellSize, shipCellSize);
  const art = { key, detail, sprite };
  paintedShips.set(id, art);
  return art;
}

const hullDesigns = {
  storm: { color: '#c691ff', engines: [[-25, -12], [-25, 12]], light: [-15, 12], badge: [-4, 10] },
  aegis: { color: '#ffcb65', engines: [[-22, -16], [-27, -4], [-27, 4], [-22, 16]], light: [-13, 16], badge: [1, 13] },
  scout: { color: '#32fbd8', engines: [[-27, -6.2], [-27, 6.2]] },
  heavy: { color: '#ffa844', engines: [[-24, -13], [-27, 0], [-24, 13]] },
  runner: { color: '#50cfff', engines: [[-28, -4], [-28, 4]] },
  phantom: { color: '#b28aff', engines: [[-25, -10], [-25, 10]], light: [-16, 10], badge: [-6, 14] },
  frost: { color: '#69efff', engines: [[-25, 0], [-18, -17], [-18, 17]], light: [-11, 17], badge: [0, 12] },
  pulsar: { color: '#81ffc1', engines: [[-27, -5], [-27, 5]], light: [-15, 5], badge: [0, 14] },
  phoenix: { color: '#ff7542', engines: [[-27, 0], [-20, -9], [-20, 9]], light: [-13, 9], badge: [0, 13] }
};

// Source rectangle in fleet.webp followed by local exhaust offsets.
const fleetRegions = {
  scout:   [20, 24, 376, 350, [-5,5]],
  heavy:   [428, 50, 390, 292, [-9,0,9]],
  runner:  [846, 44, 400, 302, [-5,5]],
  phantom: [24, 397, 382, 354, [-5,5]],
  frost:   [426, 402, 392, 340, [-5,5]],
  pulsar:  [838, 433, 410, 272, [-6,6]],
  phoenix: [24, 783, 376, 370, [-5,5]],
  storm:   [416, 828, 392, 278, [-7,7]],
  aegis:   [834, 770, 418, 398, [-16,-7,0,7,16]]
};
const fleetPorts = Object.fromEntries(Object.entries(fleetRegions)
  .map(([id, region]) => [id, region[4].map(y => [-26, y])]));

function enginePorts(ship) {
  return gameArt.fleet ? fleetPorts[ship.hull] : hullDesigns[ship.hull].engines;
}
function shipArtwork(ship) {
  const design = hullDesigns[ship.hull];
  if (design.detail || (!gameArt.fleet && ship.hull === 'scout')) return design;
  if (gameArt.fleet) {
    const [x,y,w,h] = fleetRegions[ship.hull];
    for (const [key,size] of [['detail',680],['sprite',shipCellSize]]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const p = canvas.getContext('2d');
      const scale = size * 54 / (68 * w);
      p.imageSmoothingQuality = 'high';
      p.drawImage(gameArt.fleet, x,y,w,h, size*5/68, (size-h*scale)/2, w*scale,h*scale);
      design[key] = canvas;
    }
    return design;
  }
  // Fallback while the atlas is unavailable.
  const detail = document.createElement('canvas');
  detail.width = detail.height = 680;
  const p = detail.getContext('2d');
  p.translate(340, 340);
  p.scale(10, 10);
  p.lineJoin = 'round';
  const heavy = ship.hull === 'heavy';
  const accent = design.color;
  const ink = '#09121e';
  function metal(y, h, colors) {
    const fill = p.createLinearGradient(0, y, 0, y + h);
    colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
    return fill;
  }
  function plate(points, fill, edge = ink, line = 0.42) {
    p.beginPath();
    p.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) p.lineTo(points[i], points[i+1]);
    p.closePath();
    p.fillStyle = fill;
    p.fill();
    p.strokeStyle = edge;
    p.lineWidth = line;
    p.stroke();
  }
  function strip(x, y, w, h, color) {
    p.fillStyle = color;
    p.fillRect(x, y, w, h);
  }
  function lamp(x, y, w, h) {
    strip(x - 0.35, y - 0.35, w + 0.7, h + 0.7, ink);
    strip(x, y, w, h, accent);
    strip(x, y + h * 0.3, w, h * 0.35, '#fffbea');
  }
  for (const [x, y] of design.engines) {
    const r = heavy ? 4.1 : 3.1;
    const steel = metal(y-r, 2*r, ['#101928','#9aa8b2','#384557','#111825']);
    plate([x,y-r+1,x+2,y-r,x+13,y-r,x+13,y+r,x+2,y+r,x,y+r-1], steel);
    for (let i = 2; i < 7; i += 1.4) strip(x+i, y-r, 0.6, 2*r, '#0f1825');
    lamp(x, y-r+1.3, 0.95, r*2-2.6);
  }
  for (const sign of [-1, 1]) {
    p.save();
    p.scale(1, sign);
    const steel = metal(0, 20, ['#172231','#647182','#2b3747','#121f2b']);
    const armor = metal(6, 15, heavy
      ? ['#6b7888','#c0c6c5','#737f88','#394857','#738491']
      : ['#466995','#ccdfee','#789aba','#34507a','#8caaca']);
    if (ship.hull === 'storm') {
      const violet = metal(3, 18, ['#252a46','#ab99d7','#4e4684','#171834','#9071d3']);
      plate([-20,4,9,2,20,19,10,16,-18,16,-22,11], steel);
      plate([-18,6,6,3,14,12,-16,15], violet);
      plate([-16,15,0,14,22,22,3,21,-8,19], violet, '#a995e6');
      plate([-8,16,2,16,17,21,3,19], accent);
      lamp(-15,12,10,1);
      for (let i=0; i<4; i++) strip(-11+i*2, 7, 1, 3, ink);
    } else if (ship.hull === 'aegis') {
      const brass = metal(4, 19, ['#574532','#ecd5a2','#947341','#3c3330','#d3ac69']);
      plate([-20,2,16,3,21,11,14,22,-12,23,-19,18], steel);
      plate([-15,6,12,4,16,11,9,18,-15,18], brass);
      plate([-15,7,9,6,5,11,-16,13], armor);
      plate([20,6,23,10,15,23,-8,24,-14,20,11,18], brass);
      lamp(-13,16,9,1.3);
      lamp(4,12,8,1);
      for (let i=0; i<5; i++) strip(-10+i*2, 8, 1, 3, ink);
    } else if (ship.hull === 'phantom') {
      const stealth = metal(3, 20, ['#161728','#635a85','#292640','#151629','#8263a8']);
      plate([-18,3,14,2,5,11,-14,23,-22,21,-12,16,-21,14], stealth);
      plate([-19,7,10,3,-4,12,-20,14], steel);
      plate([-12,15,12,4,0,14,-20,22], stealth, '#8a7db5');
      plate([-20,21,0,13,-12,20], accent);
      lamp(-16, 10, 8, 1);
      for (let i = 0; i < 4; i++) strip(-11+i*2, 6, 1, 2, ink);
    } else if (ship.hull === 'frost') {
      plate([-14,1,14,3,17,14,6,23,-10,21,-16,15], steel);
      plate([-13,14,-5,5,9,6,13,14,5,20,-11,19], armor);
      plate([-12,14,-10,7,5,5,-2,14], '#cee5ee');
      plate([-13,15,-9,21,4,24,17,14,4,19], '#90b7c8');
      plate([3,16,10,4,21,9,14,10], '#d7faff');
      lamp(-11, 17, 8, 1.2);
      lamp(-6, 8, 7, 1);
      plate([-1,21,5,21,12,16,5,23], accent);
    } else if (ship.hull === 'pulsar') {
      plate([-20,1,13,1,8,7,1,10,-10,9,-20,7], steel);
      plate([-10,7,-4,7,6,10,11,18,0,21,-12,17], steel);
      plate([-14,14,-6,9,13,10,21,14,10,17,-8,18], armor);
      plate([-5,11,8,11,17,14,8,15,-5,15], '#123a44');
      lamp(3, 13, 10, 0.9);
      lamp(-15, 5, 8, 1);
      for (let i = 0; i < 3; i++) strip(-9+i*2, 12, 0.85, 4, ink);
      plate([-8,18,7,18,0,21], accent);
    } else if (ship.hull === 'phoenix') {
      const copper = metal(3, 20, ['#702627','#ed8953','#a43729','#521627','#e4a34a']);
      plate([-19,3,13,2,6,12,-9,23,-23,25,-13,15,-18,12], copper);
      plate([-16,8,15,3,4,9,-20,20,-13,11], '#f4b65d');
      plate([-18,6,2,4,-5,10,-16,12], steel);
      plate([-23,24,5,10,-5,19], copper);
      plate([-16,26,8,11,3,20], '#cc522d');
      plate([-14,24,5,14,-4,21], '#ffd47c');
      lamp(-13, 9, 8, 1);
    } else if (heavy) {
      plate([-18,0,16,0,19,10,12,19,0,23,-16,21,-21,16,-18,8], steel);
      plate([-19,9,-11,6,9,7,17,11,11,18,0,21,-17,19], armor);
      plate([-18,9,-12,7,-4,8,-6,16,-17,17], steel);
      for (let j = 0; j < 5; j++) {
        strip(-15+j*1.6,10,1,5,ink);
        strip(-15+j*1.6,10,0.28,5,'#c7d0cf');
      }
      plate([-3,8,2,8,0,20,-5,19], '#d67423');
      plate([3,8,9,8,17,11,11,17,1,19], armor);
      plate([10,9,16,11,11,16,8,16], '#384554');
      lamp(3, 13, 5, 1.1);
      lamp(-14, 18, 8, 0.9);
      for (const x of [-16,-7,4,9]) strip(x, 9.2, 0.65, 0.65, ink);
      plate([-19,1,-17,6,-5,10,12,7,17,3,14,0], steel);
      plate([-17,3,-12,6,-5,8,5,6,8,3], armor);
    } else {
      plate([-21,3,17,1,6,8,-25,23,-17,12,-21,11], steel);
      plate([-17,8,11,3,4,8,-23,21,-13,11], armor);
      plate([-15,13,6,6,-19,18], '#185ea4');
      plate([-21,19,-9,13,-12,16,-23,21], accent, '#356a92', 0.22);
      plate([-23,2,9,1,1,6,-22,11,-17,7], armor);
      plate([-22,6,-9,4,-13,7,-24,9], '#1c3455');
      lamp(-21, 5.2, 7, 0.85);
    }
    p.restore();
  }
  const body = metal(-6, 12, ['#23344a','#9bafbf','#e3edf2','#73899e','#273546']);
  plate([-21,-3,-14,-6,5,-5,21,-2,23,0,21,2,5,5,-14,6,-21,3], body);
  plate([-19,-2,-12,-4,4,-3,10,0,4,3,-12,4,-19,2], ink);
  const glass = metal(-3, 6, ['#223442',heavy ? '#ffb550' : '#6ce7ff','#205372','#0b172b']);
  plate([-15,-2,-9,-3,-2,-1.7,0,0,-2,1.7,-9,3,-15,2], glass);
  strip(-13,-1.6,6,0.38,'#ffffffaa');
  for (const sign of [-1, 1]) lamp(-9, sign * 4.3 - 0.35, 7, 0.7);
  // Bake brushed metal and fine scratches into the hull without changing its outline.
  p.globalCompositeOperation = 'source-atop';
  let seed = heavy ? 73 : 19;
  function grain() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 8500; i++) {
    const x = grain() * 52 - 28, y = grain() * 46 - 23;
    const length = i % 31 ? 0.15 + grain() * 0.85 : grain() * 3.2;
    strip(x, y, length, grain() * 0.2, i % 2 ? '#f2fbff2d' : '#03071842');
  }
  for (let i = 0; i < 48; i++) {
    const x = grain() * 40 - 22, y = grain() * 40 - 20;
    strip(x, y, 0.35, 0.35, '#050917aa');
    strip(x, y + 0.35, 0.35, 0.12, '#d0ebff8c');
  }
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = shipCellSize;
  const small = sprite.getContext('2d');
  small.imageSmoothingQuality = 'high';
  small.drawImage(detail, 0, 0, shipCellSize, shipCellSize);
  design.detail = detail;
  design.sprite = sprite;
  return design;
}

function drawDriveEffect(paint, ship, x, y, length, color, time) {
  if (ship.hull !== 'storm' && ship.hull !== 'aegis') return;
  paint.save();
  paint.translate(x, y);
  paint.strokeStyle = color;
  paint.globalCompositeOperation = 'lighter';
  paint.lineWidth = 0.9;
  if (ship.hull === 'storm') {
    paint.beginPath();
    paint.moveTo(0, 0);
    for (let i = 1; i <= 8; i++) {
      paint.lineTo(-length * i / 6, Math.sin(i * 11 + y + time * 28) * (4 - i / 3));
    }
    paint.stroke();
  } else {
    for (let i = 0; i < 3; i++) {
      const t = (time * 1.8 + i / 3) % 1;
      paint.globalAlpha = 1 - t;
      paint.beginPath();
      paint.ellipse(-length * t, 0, 1 + t, 3 + t * 3, 0, 0, Math.PI * 2);
      paint.stroke();
    }
  }
  paint.restore();
}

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

export { styleParts, paintColors, decals, readShipStyle, exhaustColor, paintedShips, paintedHull, hullDesigns, enginePorts, shipArtwork, drawDriveEffect, drawInspectionShip };
