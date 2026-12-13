import { arenaRect, hazardCircle, sectorThemes, baseSpawnPoints, clearPoint } from './content/sectors.js';
import { shuffled } from './core/random.js';
import { arenaLayouts, droneTypes } from './registry.js';
import { width, height, ctx } from './dom.js';
import { capturePoint, laserWidth } from './config.js';
import { state } from './state.js';
import { invalidateCoverNavigation, attackRay, damageEnemy } from './enemies.js';
import { takeHit } from './systems/hits.js';
import { coverIntersection } from './systems/cover.js';
import { projectileIntersection } from './systems/collisions.js';
import { spawnParticles, shakeScreen, effectsActive } from './systems/feedback.js';
import { playSound } from './audio.js';
import { drawAttackLane } from './rendering/indicators.js';

function spaceSectors() {
  function spaceMap(label, kind, palette, color, x, y, walls, hazards = []) {
    const space = { kind, light: { x, y, color, radius: 800, power: 0.62, spill: 0.065 } };
    const map = sector(label, palette, 405, walls, { space, hazards });
    map.theme = { ...map.theme, accent: color };
    if (hazards.length) Object.assign(map, { difficulty: 'Повышенная', reward: 1 });
    return map;
  }
  return [
    spaceMap('Орбита планеты', 'orbit', 'lab', '#77dcff', 280, 620, [
      arenaRect(430, 180, 26, 192), arenaRect(984, 438, 26, 192),
      arenaRect(670, 157, 212, 24), arenaRect(558, 629, 212, 24)
    ]),
    spaceMap('Астероидный пояс', 'belt', 'foundry', '#ffcc91', 1100, 195, [
      arenaRect(300, 240, 150, 36), arenaRect(600, 562, 164, 34),
      arenaRect(882, 170, 35, 155), arenaRect(1060, 483, 148, 38)
    ], [hazardCircle('meteor', 458, 480, 78), hazardCircle('meteor', 1050, 315, 68)]),
    spaceMap('Ионная туманность', 'ion', 'nebula', '#d2a3ff', 970, 260, [
      arenaRect(388, 295, 26, 215), arenaRect(1026, 295, 26, 215)
    ], [hazardCircle('electric', 720, 207, 82), hazardCircle('electric', 720, 603, 82)]),
    spaceMap('Корона звезды', 'sun', 'foundry', '#ffad62', 1100, 772, [
      arenaRect(205, 378, 238, 24), arenaRect(997, 378, 238, 24),
      arenaRect(698, 133, 44, 104), arenaRect(698, 573, 44, 104)
    ], [hazardCircle('meteor', 552, 405, 66), hazardCircle('meteor', 888, 405, 66)]),
    spaceMap('Кладбище кораблей', 'wreck', 'lab', '#93e9ce', 350, 260, [
      arenaRect(274, 154, 34, 266), arenaRect(312, 154, 163, 30),
      arenaRect(1132, 390, 34, 266), arenaRect(965, 626, 163, 30),
      arenaRect(521, 505, 142, 25), arenaRect(777, 280, 142, 25)
    ])
  ];
}
const barrelBody = { radius: 14 };

function sector(label, theme, spawnY, cover, extras = {}) {
  return {
    label, theme: sectorThemes[theme], spawnPoints: { player: { x: 720, y: spawnY }, edges: baseSpawnPoints },
    cover, hazards: [], onUpdate: updateSector, onDraw: drawSector,
    difficulty: 'Обычная', reward: 0, ...extras
  };
}

function extraSectors() {
  return [
    sector('Кольцевой перегон', 'foundry', 650, [
      arenaRect(445, 247, 480, 26), arenaRect(513, 525, 480, 26),
      arenaRect(445, 273, 26, 142), arenaRect(967, 382, 26, 143)
    ], { deckArt: 'rail', hazards: [hazardCircle('belt', 690, 162, 86, { vx: 115, vy: 0 }),
      hazardCircle('belt', 750, 628, 86, { vx: -115, vy: 0 })] }),
    sector('Лабиринт ретрансляторов', 'lab', 390, [
      arenaRect(295, 101, 28, 437), arenaRect(540, 293, 28, 404),
      arenaRect(873, 110, 28, 397), arenaRect(1120, 291, 28, 415)
    ], { deckArt: 'relay', hazards: [hazardCircle('slow', 452, 190, 86), hazardCircle('slow', 998, 585, 92)],
      difficulty: 'Повышенная', reward: 1 }),
    sector('Разлом', 'nebula', 610, [
      arenaRect(248, 164, 34, 400), arenaRect(685, 230, 430, 30),
      arenaRect(1010, 490, 28, 170), arenaRect(1170, 520, 175, 30)
    ], { deckArt: 'rift', hazards: [hazardCircle('teleport', 442, 218, 37, { exit: 1 }),
      hazardCircle('teleport', 1180, 384, 37, { exit: 0 }), hazardCircle('meteor', 725, 385, 73)],
      difficulty: 'Повышенная', reward: 1 }),
    sector('Склад', 'foundry', 405, [
      { ...arenaRect(396, 273, 32, 235), health: 6 },
      { ...arenaRect(990, 289, 32, 212), health: 6 }
    ], { deckArt: 'cargo', procedural: true, hazards: [hazardCircle('barrel', 470, 240, 66),
      hazardCircle('barrel', 956, 552, 66)], difficulty: 'Повышенная', reward: 1 }),
    sector('Реактор', 'lab', 635, [
      arenaRect(280, 245, 196, 25), arenaRect(964, 245, 196, 25),
      arenaRect(300, 555, 165, 25), arenaRect(975, 555, 165, 25)
    ], { deckArt: 'core', hazards: [hazardCircle('electric', 480, 408, 76), hazardCircle('turret', 960, 408, 90)],
      door: arenaRect(704, 183, 32, 95), objective: 'capture', difficulty: 'Высокая', reward: 2 })
  ];
}

const sectorRepeatWindow = 4;

function sectorChoices(history, random) {
  const recent = new Set(history.slice(-sectorRepeatWindow));
  const available = shuffled(arenaLayouts, random).filter(map => !recent.has(map));
  const picks = available.slice(0, 3);
  if (picks.every(map => Boolean(map.space) === Boolean(picks[0].space))) {
    picks[2] = available.find(map => Boolean(map.space) !== Boolean(picks[0].space));
  }
  return picks;
}

function isSectorConnected(walls, spawn) {
  const step = 30;
  const columns = Math.floor((width - 60) / step) + 1;
  const rows = Math.floor((height - 60) / step) + 1;
  const cells = Array.from({ length: columns * rows }, (_, i) => ({
    x: 30 + (i % columns) * step, y: 30 + Math.floor(i / columns) * step
  }));
  const free = cells.map((cell) => clearPoint(cell, walls, 24));
  let start = -1;
  let nearest = Infinity;
  for (let i = 0; i < free.length; i++) {
    if (!free[i]) continue;
    const distance = Math.hypot(cells[i].x - spawn.x, cells[i].y - spawn.y);
    if (distance < nearest) {
      start = i;
      nearest = distance;
    }
  }
  if (start < 0 || nearest > step || !clearPoint(spawn, walls, 25)) return false;
  const pending = [start];
  free[start] = false;
  for (let i = 0; i < pending.length; i++) {
    const cell = pending[i];
    const col = cell % columns;
    for (const neighbor of [col > 0 ? cell - 1 : -1, col < columns - 1 ? cell + 1 : -1,
      cell - columns, cell + columns]) {
      if (!free[neighbor]) continue;
      const midpoint = { x: (cells[cell].x + cells[neighbor].x) / 2, y: (cells[cell].y + cells[neighbor].y) / 2 };
      if (!clearPoint(midpoint, walls, 24)) continue;
      free[neighbor] = false;
      pending.push(neighbor);
    }
  }
  return !free.includes(true) && clearPoint(capturePoint, walls, 85);
}

function prepareSector(map, random) {
  const walls = map.cover.map((wall) => ({ ...wall }));
  if (map.procedural) {
    for (let i = 0; i < 12 && walls.length < map.cover.length + 4; i++) {
      const wall = arenaRect(110 + Math.floor(random() * 37) * 30, 95 + Math.floor(random() * 16) * 30,
        random() < 0.5 ? 105 : 28, 28 + Math.floor(random() * 4) * 27);
      if (map.hazards.some((hazard) => !clearPoint(hazard, [wall], hazard.radius + 22))) continue;
      if (isSectorConnected([...walls, wall], map.spawnPoints.player)) walls.push(wall);
    }
  }
  return { walls, hazards: map.hazards.map((hazard, i) => ({
    ...hazard, phase: (i * 1.7 + 1.1) % 4.8, detonated: false
  })), door: map.door && { ...map.door }, teleportExit: null };
}

function getSectorMotion(dt) {
  let dx = 0;
  let dy = 0;
  let speed = 1;
  for (const hazard of state.run.sectorState.hazards) {
    if (Math.hypot(state.player.x - hazard.x, state.player.y - hazard.y) > hazard.radius) continue;
    if (hazard.type === 'slow') speed = 0.55;
    if (hazard.type === 'belt') {
      dx += hazard.vx * dt;
      dy += hazard.vy * dt;
    }
  }
  return { dx, dy, speed };
}

function updateSector(dt, dashing) {
  const localState = state.run.sectorState;
  if (localState.teleportExit && Math.hypot(state.player.x - localState.teleportExit.x, state.player.y - localState.teleportExit.y) >
      state.player.radius + localState.teleportExit.radius) localState.teleportExit = null;
  if (localState.door) {
    const index = state.run.cover.indexOf(localState.door);
    const closed = state.run.waveTime % 6 >= 3 && state.run.waveTime % 6 < 5.2;
    if (!closed && index !== -1) {
      state.run.cover.splice(index, 1);
      invalidateCoverNavigation();
    }
    if (closed && index === -1 && [state.player, ...state.run.enemies].every((entity) =>
      clearPoint(entity, [localState.door], entity.radius + 2))) {
      state.run.cover.push(localState.door);
      invalidateCoverNavigation();
    }
  }
  for (const hazard of localState.hazards) {
    const inside = Math.hypot(state.player.x - hazard.x, state.player.y - hazard.y) <= state.player.radius + hazard.radius;
    if (hazard.type === 'teleport' && inside && !localState.teleportExit) {
      const exit = localState.hazards[hazard.exit];
      state.player.x = exit.x;
      state.player.y = exit.y;
      localState.teleportExit = exit;
    }
    const previous = hazard.phase;
    hazard.phase = (previous + dt) % 4.8;
    if (hazard.type === 'turret' && (hazard.angle === undefined || previous < 3.08)) {
      hazard.angle = Math.atan2(state.player.y - hazard.y, state.player.x - hazard.x);
    }
    const activated = previous < 3.8 && hazard.phase >= 3.8;
    if (activated && hazard.type === 'turret') {
      state.run.beams.push({ ...attackRay(hazard, 0, laserWidth / 2), life: 0.19, hit: false });
    }
    if (activated && hazard.type === 'meteor') {
      state.run.shockwaves.push({ x: hazard.x, y: hazard.y, radius: hazard.radius, color: '#ffac78', age: 0, flash: true, essential: true });
    }
    const dangerous = (activated && hazard.type === 'meteor') || (hazard.type === 'electric' && hazard.phase >= 3.8);
    if (inside && dangerous && !dashing && state.player.invulnerable <= 0 && !takeHit()) return false;
  }
  return true;
}

function hitSectorObject(bullet, time, dx, dy) {
  if (time === Infinity) return;
  const x = bullet.x + dx * time;
  const y = bullet.y + dy * time;
  const wall = state.run.cover.find((part) => part.health !== undefined && !clearPoint({ x, y }, [part], bullet.radius + 0.01));
  if (wall) damageCover(wall, bullet.damage, x, y);
}

function damageCover(wall, damage, x, y) {
  if (wall.generator !== undefined && wall.generator !== state.run.mission?.cleared) return;
  wall.health -= damage;
  if (wall.health > 0) return;
  if (wall.generator !== undefined) state.run.mission.cleared++;
  state.run.cover.splice(state.run.cover.indexOf(wall), 1);
  invalidateCoverNavigation();
  state.run.shockwaves.push({ x, y, radius: 54, color: '#ffc278', age: 0 });
}

function blastSectorObjects(x, y, radius, damage) {
  for (const hazard of state.run.sectorState.hazards) {
    if (hazard.type !== 'barrel' || hazard.detonated) continue;
    const dx = hazard.x - x;
    const dy = hazard.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius + barrelBody.radius) continue;
    const contact = distance > barrelBody.radius ? 1 - barrelBody.radius / distance : 0;
    if (coverIntersection(x, y, dx * contact, dy * contact) === Infinity) explodeBarrel(hazard);
  }

  const impacts = [];
  for (const wall of state.run.cover) {
    if (wall.health === undefined || (wall.generator !== undefined && wall.generator !== state.run.mission?.cleared)) continue;
    const hitX = Math.max(wall.x, Math.min(x, wall.x + wall.width));
    const hitY = Math.max(wall.y, Math.min(y, wall.y + wall.height));
    const dx = hitX - x;
    const dy = hitY - y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius || (distance > 0 && coverIntersection(x, y, dx, dy) < 1)) continue;
    impacts.push({ wall, hitX, hitY, amount: Math.max(1, damage - Number(distance > radius * 0.55)) });
  }
  for (const { wall, hitX, hitY, amount } of impacts) damageCover(wall, amount, hitX, hitY);
}

function barrelIntersection(bullet, moveX, moveY, extent) {
  let hit;
  let time = extent;
  for (const hazard of state.run.sectorState.hazards) {
    if (hazard.type !== 'barrel' || hazard.detonated) continue;
    const contact = projectileIntersection(bullet, barrelBody, hazard.x, hazard.y, moveX, moveY);
    if (contact >= time) continue;
    hit = hazard;
    time = contact;
  }
  return hit ? { hit, time } : null;
}

function explodeBarrel(hazard) {
  hazard.detonated = true;
  state.run.shockwaves.push({ x: hazard.x, y: hazard.y, radius: hazard.radius, color: '#ffc278', age: 0, flash: true, essential: true });
  spawnParticles(hazard.x, hazard.y, '#ffc278', 19);
  playSound('explosion', hazard.x);
  shakeScreen(6);
  for (const enemy of state.run.enemies) {
    const x = enemy.x - hazard.x;
    const y = enemy.y - hazard.y;
    if (Math.hypot(x, y) <= hazard.radius + enemy.radius &&
        coverIntersection(hazard.x, hazard.y, x, y) === Infinity && !droneTypes[enemy.type]?.persistent) {
      damageEnemy(enemy, 3, enemy.x, enemy.y, Math.atan2(y, x));
    }
  }
}

function drawSector() {
  ctx.save();
  for (const hazard of state.run.sectorState.hazards) {
    if (hazard.detonated) continue;
    const hot = hazard.phase >= 3.8;
    const warning = hazard.type === 'meteor' && hazard.phase >= 2.4 && !hot;
    const colors = { belt: '#ffc278', slow: '#7bd4ff', teleport: '#c4b4ff', meteor: '#ffac78',
      barrel: '#ffc278', electric: '#80e7ff', turret: '#ff8cb4' };
    ctx.fillStyle = ctx.strokeStyle = colors[hazard.type];
    ctx.lineWidth = 2;
    ctx.globalAlpha = hot ? 0.35 : warning ? 0.3 : 0.15;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.type === 'barrel' ? barrelBody.radius : hazard.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = hot || warning ? 0.85 : 0.48;
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    drawHazardCore(hazard, hot);
  }
  const door = state.run.sectorState.door;
  if (door && !state.run.cover.includes(door)) {
    ctx.fillStyle = '#789e8e91';
    const { x, y, width: w, height: h } = door;
    if (w < h) {
      ctx.fillRect(x + 5, y, w - 10, 4);
      ctx.fillRect(x + 5, y + h - 4, w - 10, 4);
    } else {
      ctx.fillRect(x, y + 5, 4, h - 10);
      ctx.fillRect(x + w - 4, y + 5, 4, h - 10);
    }
  }
  ctx.restore();
}

function drawSectorWarnings() {
  ctx.save();
  for (const hazard of state.run.sectorState.hazards) {
    const { x, y, radius, phase, type } = hazard;
    if (phase >= 3.8) continue;
    if (type === 'turret' && phase >= 2.9) {
      drawAttackLane(attackRay(hazard, 0, laserWidth / 2), true, '#ff8cb4', (phase - 2.9) / 0.9);
    }
    if (type === 'meteor' && phase >= 2.4) {
      const progress = (phase - 2.4) / 1.4;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#30202a';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#ffac78';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x, y, radius - 4, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}


function getBarrelSprite() {
  if (state.runtime.barrelSprite) return state.runtime.barrelSprite;
  state.runtime.barrelSprite = document.createElement('canvas');
  state.runtime.barrelSprite.width = state.runtime.barrelSprite.height = 40;
  const paint = state.runtime.barrelSprite.getContext('2d');
  const steel = paint.createLinearGradient(8, 0, 32, 0);
  steel.addColorStop(0, '#4b3027');
  steel.addColorStop(0.38, '#ce9664');
  steel.addColorStop(0.58, '#fab675');
  steel.addColorStop(1, '#573425');
  paint.fillStyle = '#080b10b0';
  paint.fillRect(7, 9, 29, 27);
  paint.fillStyle = steel;
  paint.fillRect(8, 6, 24, 27);
  paint.fillStyle = '#3e332e';
  for (const y of [6, 13, 26, 31]) paint.fillRect(7, y, 26, 3);
  paint.strokeStyle = '#ffdb8d';
  paint.strokeRect(8.5, 6.5, 23, 26);
  paint.fillStyle = '#342720';
  paint.beginPath();
  paint.moveTo(20, 15);
  paint.lineTo(26, 24);
  paint.lineTo(14, 24);
  paint.closePath();
  paint.fill();
  return state.runtime.barrelSprite;
}

function drawHazardCore(hazard, hot) {
  const { x, y, type, radius } = hazard;
  const time = effectsActive() ? state.run.waveTime : 0;
  ctx.save();
  ctx.translate(x, y);
  if (type === 'barrel') {
    ctx.drawImage(getBarrelSprite(), -21, -21, 42, 42);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if (type === 'belt') {
    ctx.scale(Math.sign(hazard.vx), 1);
    const offset = (time * 46) % 25;
    for (let i = -2; i < 2; i++) {
      const px = i * 25 + offset;
      ctx.moveTo(px - 6, -12);
      ctx.lineTo(px + 6, 0);
      ctx.lineTo(px - 6, 12);
    }
  } else if (type === 'electric' || type === 'slow') {
    const spokes = type === 'electric' ? 8 : 6;
    ctx.rotate(type === 'electric' ? 0 : -Math.PI / 2);
    for (let i = 0; i < spokes; i++) {
      ctx.rotate(Math.PI * 2 / spokes);
      ctx.moveTo(7, 0);
      ctx.lineTo(radius * 0.37, type === 'electric' ? Math.sin(time * 61 + i) * 13 : 0);
      ctx.lineTo(radius * 0.7, hot ? Math.cos(time * 47 + i) * 14 : 0);
    }
    ctx.lineWidth = hot ? 3 : 1.5;
  } else if (type === 'teleport') {
    ctx.rotate(time * 2.4);
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate(Math.PI * 2 / 3);
      ctx.moveTo(3, 0);
      for (let i = 1; i < 20; i++) {
        const a = i * 0.13;
        const r = 3 + i * radius / 24;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    }
  } else {
    ctx.rotate(type === 'turret' ? hazard.angle ?? 0 : Math.PI / 2);
    ctx.strokeRect(-11, -9, 22, 18);
    ctx.moveTo(3, 0);
    ctx.lineTo(24, 0);
    if (type === 'meteor') {
      ctx.moveTo(15, -7);
      ctx.lineTo(24, 0);
      ctx.lineTo(15, 7);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function makeArenaLayouts(height, wallThickness) {
    return [
      sector('Центральный проход', 'lab', height / 2, [
          { x: 594, y: 145, width: wallThickness, height: 225 },
          { x: 822, y: 275, width: wallThickness, height: 95 },
          { x: 594, y: 495, width: wallThickness, height: 95 },
          { x: 822, y: 495, width: wallThickness, height: 170 }
        ]),
      sector('Открытый центр', 'foundry', height / 2, [
          { x: 155, y: 145, width: 225, height: wallThickness },
          { x: 1060, y: 145, width: 225, height: wallThickness },
          { x: 155, y: 655, width: 225, height: wallThickness },
          { x: 1060, y: 655, width: 225, height: wallThickness },
          { x: 178, y: 280, width: wallThickness, height: 250 },
          { x: 1238, y: 280, width: wallThickness, height: 250 }
        ]),
      sector('Периметр с проходами', 'nebula', height - 58, [
          { x: 190, y: 128, width: 400, height: wallThickness },
          { x: 850, y: 128, width: 400, height: wallThickness },
          { x: 190, y: 658, width: 400, height: wallThickness },
          { x: 850, y: 658, width: 400, height: wallThickness },
          { x: 144, y: 235, width: wallThickness, height: 115 },
          { x: 1272, y: 235, width: wallThickness, height: 115 },
          { x: 144, y: 460, width: wallThickness, height: 115 },
          { x: 1272, y: 460, width: wallThickness, height: 115 },
          { x: 430, y: 310, width: 250, height: wallThickness },
          { x: 760, y: 480, width: 250, height: wallThickness }
        ]), ...extraSectors(), ...spaceSectors()
    ];
}

export { spaceSectors, sector, sectorRepeatWindow, sectorChoices, prepareSector, getSectorMotion, hitSectorObject, blastSectorObjects, barrelIntersection, explodeBarrel, drawSectorWarnings, makeArenaLayouts };
