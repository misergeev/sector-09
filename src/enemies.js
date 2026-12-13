import { coverIntersection } from './systems/cover.js';
import { recordHullHit } from './hull-effects.js';
import { state } from './state.js';
import { hitEffect, spawnParticles } from './systems/feedback.js';
import { playSound } from './audio.js';
import { waveTypeDisplay, width, height, arenaBounds, ctx } from './dom.js';
import { transmit } from './radio.js';
import { droneTypes } from './registry.js';
import { takeHit } from './systems/hits.js';
import { coral, attackColor, laserColor, bossColor, bossVolley, oppositeEdges, bossVulnerability, bossShieldSpeed, bossOpening, laserWidth, laserWindup, shooterWindup, mineFuse } from './config.js';
import { drawBossShield } from './rendering/indicators.js';
import { lateWaveStart } from './rules.js';
import { clampArenaX, clearPoint } from './content/sectors.js';
import { shuffled } from './core/random.js';
import { flightInfo } from './content/flights.js';
import { enemyShotPool } from './core/pools.js';

const motherShip = { name: 'Корабль-матка', trim: '#ff609e', shield: 'rotating', speed: 73,
  module: 'Боевые отсеки', reinforcements: ['barrier', 'laser'], afterUpdate: summonBossDrones, flagship: true };

const enemyStatuses = {
  burn: { damage: 1, interval: 0.55, color: '#ff9e65' },
  poison: { damage: 1, interval: 0.7, color: '#a5ef79' },
  slow: { speed: 0.55, color: '#84e6ff' },
  stun: { speed: 0, color: '#edc2ff' }
};

function applyStatus(enemy, type, duration) {
  if (!Object.hasOwn(enemyStatuses, type) || !(duration > 0) || enemy.health <= 0) return;
  const status = enemyStatuses[type];
  const statuses = enemy.statuses ??= {};
  const effective = enemy.type === 'boss' && status.speed !== undefined ? duration * 0.4 : duration;
  const active = statuses[type];
  if (type === 'stun' && (active || enemy.stunRecovery > 0)) return;
  if (active) active.remaining = Math.max(active.remaining, effective);
  else statuses[type] = { remaining: effective, untilDamage: status.interval };
}

function updateStatuses(enemy, dt) {
  let speed = 1;
  if (enemy.stunRecovery > 0) enemy.stunRecovery = Math.max(0, enemy.stunRecovery - dt);
  for (const type in enemy.statuses) {
    const active = enemy.statuses[type];
    const status = enemyStatuses[type];
    const elapsed = Math.min(active.remaining, dt);
    if (status.speed !== undefined) speed = Math.min(speed, status.speed);
    if (status.damage) {
      active.untilDamage -= elapsed;
      while (active.untilDamage <= 1e-9) {
        active.untilDamage += status.interval;
        damageEnemy(enemy, status.damage, enemy.x, enemy.y);
      }
    }
    active.remaining -= elapsed;
    if (active.remaining <= 1e-9) {
      delete enemy.statuses[type];
      if (type === 'stun') {
        const recovery = enemy.type === 'boss' ? 1.5 : 0.45;
        enemy.stunRecovery = Math.max(0, recovery - (dt - elapsed));
      }
    }
  }
  return speed;
}

function damageEnemy(enemy, amount, x, y, angle) {
  if (enemy.ward?.health > 0 && !enemy.ward.statuses?.stun &&
      Math.hypot(enemy.x - enemy.ward.x, enemy.y - enemy.ward.y) < 160 &&
      coverIntersection(enemy.x, enemy.y, enemy.ward.x - enemy.x, enemy.ward.y - enemy.y) === Infinity) amount *= 0.45;
  if (enemy.fleet && enemy.type === 'armored' && angle !== undefined &&
      Math.cos(angle - enemy.angle) < -0.5) amount *= 0.5;
  const dealt = Math.min(amount, enemy.health);
  if (dealt <= 0) return;
  enemy.health -= dealt;
  if (enemy.modules && enemy.health > 0) damageBossModule(enemy, x, y, dealt);
  if (enemy.health > 0) recordHullHit(enemy, x, y);
  enemy.lastDamage = state.run.runClock;
  enemy.flash = 0.085;
  if (angle !== undefined && enemy.type !== 'boss') {
    enemy.recoilX = Math.cos(angle) * 112;
    enemy.recoilY = Math.sin(angle) * 112;
  }
  hitEffect(enemy, dealt, x, y, angle);
}

function updateDrone(enemy, targetX, targetY, dt) {
  enemy.angle = steerAroundCover(enemy, targetX, targetY);
  advanceDrone(enemy, enemy.angle, enemy.speed * dt);
}

function updateFlanker(enemy, targetX, targetY, dt) {
  enemy.angle = steerAroundCover(enemy, targetX, targetY);
  const step = enemy.speed * dt;
  if (!enemy.waypoint) {
    const distance = Math.hypot(targetX, targetY);
    const approach = Math.min(1, Math.max(0, (distance - 60) / 210));
    const angle = enemy.angle + enemy.side * approach * 0.72;
    if (moveDrone(enemy, Math.cos(angle) * step, Math.sin(angle) * step)) {
      enemy.angle = angle;
      return;
    }
  }
  advanceDrone(enemy, enemy.angle, step);
}

function updateInterceptor(enemy, dx, dy, dt) {
  if (enemy.charge > 0) {
    enemy.charge -= dt;
    if (enemy.charge <= 0) enemy.dash = 0.32;
    return;
  }
  if (enemy.dash > 0) {
    const step = enemy.speed * 2.25 * Math.min(dt, enemy.dash);
    enemy.dash -= dt;
    if (!moveDrone(enemy, Math.cos(enemy.angle) * step, Math.sin(enemy.angle) * step)) enemy.dash = 0;
    return;
  }
  enemy.cooldown -= dt;
  const distance = Math.hypot(dx, dy);
  if (enemy.cooldown <= 0 && distance > 75 && distance < 235 &&
      coverIntersection(enemy.x, enemy.y, dx, dy, enemy.radius) === Infinity) {
    enemy.angle = Math.atan2(dy, dx);
    enemy.charge = 0.38;
    enemy.cooldown = 1.6;
    return;
  }
  updateFlanker(enemy, dx, dy, dt);
}

function updateMiner(enemy, targetX, targetY, dt) {
  armMine(enemy, dt);
  updateDrone(enemy, targetX, targetY, dt);
}

const moduleBearing = 0.65;

function damageBossModule(enemy, x, y, damage) {
  const dx = x - enemy.x, dy = y - enemy.y;
  // Area damage and status ticks at the core don't target external parts.
  if (Math.hypot(dx, dy) < enemy.radius * 0.45) return;
  const bearing = Math.atan2(dy, dx) - enemy.angle;
  for (const part of enemy.modules) {
    if (!part.hp || Math.cos(bearing - part.side * moduleBearing) < Math.cos(0.39)) continue;
    part.hp = Math.max(0, part.hp - damage);
    if (!part.hp) {
      state.run.shockwaves.push({ x, y, age: 0, radius: enemy.radius, color: enemy.variant.trim, explosion: true });
      spawnParticles(x, y, enemy.variant.trim, 12, undefined, false, true);
      playSound('explosion', x);
    }
    return;
  }
}

function updateBoss(enemy, targetX, targetY, dt) {
  if (!enemy.enraged && enemy.health <= enemy.maxHealth / 2 && !(enemy.windup > 0)) {
    enemy.enraged = true;
    enemy.phaseStarted = state.run.waveTime;
    waveTypeDisplay.textContent = 'Босс · вторая фаза';
    transmit(30);
    enterDrone(enemy.variant.reinforcements[0], 2, 0.33, 1);
    enterDrone(enemy.variant.reinforcements[1], 3, 0.67, -1);
    playSound('boss', enemy.x);
  } else if (enemy.enraged && !enemy.critical && enemy.health <= enemy.maxHealth / 4 && !(enemy.windup > 0)) {
    enemy.critical = true;
    enemy.phaseStarted = state.run.waveTime;
    waveTypeDisplay.textContent = 'Босс · третья фаза';
    transmit(31);
    enemy.cooldown = Math.min(enemy.cooldown, 0.45);
    playSound('boss', enemy.x);
  }
  updateShooter(enemy, targetX, targetY, dt);
  enemy.variant.afterUpdate?.(enemy, dt);
}

function deployTurrets(enemy) {
  if (!enemy.enraged || enemy.turretsDeployed) return;
  enemy.turretsDeployed = true;
  for (const x of [width * 0.24, width * 0.76]) {
    const y = height / 2;
    if (coverIntersection(x, y, 0, 0, 18) === Infinity) {
      state.run.sectorState.hazards.push({ type: 'turret', x, y, radius: 32, phase: x < width / 2 ? 1 : 2 });
    }
  }
}

function summonBossDrones(enemy, dt) {
  enemy.summonTimer -= dt;
  if (enemy.summonTimer > 0 || state.run.enemies.length >= 7) return;
  enemy.summonTimer = enemy.critical ? 2.6 : enemy.enraged ? 3.2 : 5;
  const drones = enemy.variant.flagship ? ['interceptor', 'flanker'] : ['kamikaze', 'scout'];
  enemy.modules.forEach((part, i) => {
    if (part.hp) enterDrone(drones[i], 2 + i, i ? 0.6 : 0.4, -part.side);
  });
}

const bossVariants = [
  { name: 'Страж сектора', trim: '#c6a5ff', shield: 'rotating', speed: 155, reinforcements: ['scout', 'flanker'], module: 'Орудия' },
  { name: 'Командир роя', trim: '#ffcb68', shield: 'volley', speed: 122, reinforcements: ['summoner', 'scout'],
    module: 'Ангары', hangarsOnly: true, afterUpdate: summonBossDrones },
  { name: 'Призма', trim: '#74eaff', shield: 'volley', speed: 127, reinforcements: ['laser', 'teleporter'],
    module: 'Излучатели', laser: true, rays: [-0.38, 0, 0.38] },
  { name: 'Турель «Зенит»', trim: '#ff9672', shield: 'rotating', speed: 54, reinforcements: ['barrier', 'miner'],
    module: 'Батареи', turret: true, afterUpdate: deployTurrets }
];

function usesLaser(enemy) {
  return Boolean(enemy.variant?.laser || droneTypes[enemy.type]?.laser);
}

function updateSummoner(enemy, targetX, targetY, dt) {
  enemy.cooldown -= dt;
  if (enemy.cooldown <= 0 && state.run.enemies.length < 26 && enemy.summons < 3) {
    enemy.summons++;
    enemy.cooldown = 2.8;
    enterDrone('scout', Math.floor(state.run.behaviorRandom() * state.run.activeSector.spawnPoints.edges.length), state.run.behaviorRandom(), 1);
  }
  updateDrone(enemy, targetX, targetY, dt);
}

function updateTeleporter(enemy, targetX, targetY, dt) {
  enemy.cooldown -= dt;
  if (enemy.cooldown <= 0) {
    enemy.cooldown = 2.6;
    const angle = state.run.behaviorRandom() * Math.PI * 2;
    const x = state.player.x + Math.cos(angle) * 200;
    const y = state.player.y + Math.sin(angle) * 200;
    if (x > arenaBounds.left + 40 && x < arenaBounds.right - 40 && y > 40 && y < height - 40 &&
        coverIntersection(x, y, 0, 0, enemy.radius) === Infinity) {
      state.run.portals.push({ x: enemy.x, y: enemy.y, color: enemy.color, life: 0.36 });
      enemy.x = enemy.startX = x;
      enemy.y = enemy.startY = y;
      enemy.waypoint = null;
      state.run.portals.push({ x, y, color: enemy.color, life: 0.36 });
    }
  }
  updateDrone(enemy, state.player.x - enemy.x, state.player.y - enemy.y, dt);
}

function barrierBlocks(enemy, x, y) {
  return !barrierShieldDown(enemy) &&
    x * Math.cos(enemy.angle) + y * Math.sin(enemy.angle) > Math.hypot(x, y) * 0.55;
}

function barrierShieldDown(enemy) {
  return enemy.barrierDisabledUntil > state.run.runClock;
}

function barrierHeat(enemy) {
  if (!enemy.barrierHeat) return 0;
  return Math.max(0, enemy.barrierHeat - (state.run.runClock - enemy.barrierHeatTime) * 0.6);
}

function heatBarrier(enemy) {
  const heat = barrierHeat(enemy) + 0.34;
  enemy.barrierHeat = heat < 1 ? heat : 0;
  enemy.barrierHeatTime = state.run.runClock;
  if (heat >= 1) enemy.barrierDisabledUntil = state.run.runClock + 1.8;
}

function updateKamikaze(enemy, targetX, targetY, dt) {
  if (Math.hypot(targetX, targetY) < 112 && coverIntersection(enemy.x, enemy.y, targetX, targetY) === Infinity) {
    enemy.cooldown -= dt;
    enemy.flash = 0.04;
    if (enemy.cooldown <= 0) {
      enemy.health = 0;
      state.run.shockwaves.push({ x: enemy.x, y: enemy.y, age: 0, radius: 112, color: enemy.color, flash: true });
      playSound('explosion', enemy.x);
      if (state.player.dashTime <= 0 && state.player.invulnerable <= 0) return takeHit();
    }
    return;
  }
  enemy.cooldown = 0.42;
  updateDrone(enemy, targetX, targetY, dt);
}

function droneShape(points, detail) {
  return (enemy) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = enemy.color ?? coral;
    if (detail) detail(enemy);
    else ctx.fillRect(1, -3, 6, 6);
  };
}

const hull = [[14, 0], [5, 12], [-9, 10], [-13, 0], [-9, -10], [5, -12]];
const arrowHull = [[17, 0], [-12, 8], [-7, 0], [-12, -8]];
const armoredHull = [[13, 8], [7, 12], [-12, 12], [-14, 7], [-14, -7], [-12, -12], [7, -12], [13, -8]];
const turretHull = [[9, 8], [0, 13], [-11, 8], [-11, -8], [0, -13], [9, -8]];
const spikedHull = [[15, 0], [8, 6], [9, 15], [1, 10], [-9, 13], [-8, 6], [-15, 0],
  [-8, -6], [-9, -13], [1, -10], [9, -15], [8, -6]];
const laserHull = [[14, 11], [5, 8], [-12, 12], [-9, 0], [-12, -12], [5, -8], [14, -11], [8, 0]];
const summonerHull = [[14, 0], [1, 14], [-12, 12], [-17, 5], [-8, 0], [-17, -5], [-12, -12], [1, -14]];
const bossHull = [[14, 7], [5, 9], [1, 15], [-10, 13], [-14, 7], [-11, 0],
  [-14, -7], [-10, -13], [1, -15], [5, -9], [14, -7], [10, 0]];

function centerCore() {
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drone(radius, speed, health, color, draw, update = updateDrone, extra = {}) {
  return { radius, speed, health, color, draw, update, cooldown: 0.5, ...extra };
}

function makeEnemyRegistry() {
  return {
    standard: drone(14, 144, 1, coral, droneShape(hull)),
    interceptor: drone(12, 240, 1, '#54ffdf', droneShape(arrowHull), updateInterceptor),
    scout: drone(10, 225, 1, '#f6d36b', droneShape(arrowHull)),
    armored: drone(21, 109, 3, '#b3a5ff', droneShape(armoredHull, (enemy) => {
      for (let i = 0; i < enemy.health; i++) ctx.fillRect(-8, -7 + i * 6, 15, 3);
    })),
    flanker: drone(14, 175, 1, '#68d9f5', droneShape([[14, 0], [5, 16], [-12, 10], [-8, 0],
      [-12, -10], [5, -16]]), updateFlanker),
    shooter: drone(16, 135, 1, attackColor, droneShape(turretHull, () => ctx.fillRect(0, -3, 18, 6)), updateShooter),
    miner: drone(17, 114, 2, '#ffcb75', droneShape(spikedHull, centerCore), updateMiner, { cooldown: 0.9 }),
    laser: drone(19, 123, 2, laserColor, droneShape(laserHull, () => {
      ctx.fillRect(-6, -6, 22, 3);
      ctx.fillRect(-6, 3, 22, 3);
    }), updateShooter, { laser: true }),
    summoner: drone(21, 104, 3, '#8ee9a7', droneShape(summonerHull, () => {
      ctx.fillRect(-8, -9, 10, 4);
      ctx.fillRect(-8, 5, 10, 4);
      ctx.fillRect(4, -2, 5, 4);
    }), updateSummoner, { cooldown: 1.7 }),
    teleporter: drone(13, 158, 2, '#cda2ff', droneShape([[15, 0], [0, 13], [-15, 0], [0, -13]], centerCore),
      updateTeleporter, { cooldown: 1.3 }),
    barrier: drone(19, 112, 3, '#8bd9ff', droneShape(armoredHull, () => ctx.fillRect(9, -12, 4, 24)),
      updateDrone, { blocks: barrierBlocks, onBeamBlock: heatBarrier }),
    healer: drone(17, 103, 4, '#a8ff98', droneShape(summonerHull, centerCore), updateSupport),
    linker: drone(18, 107, 4, '#75e7ff', droneShape(armoredHull, centerCore), updateSupport),
    kamikaze: drone(12, 210, 1, '#ff735e', droneShape(arrowHull, centerCore), updateKamikaze, { cooldown: 0.42 }),
    boss: drone(38, 155, 16, bossColor, droneShape(bossHull, () => {
      ctx.fillRect(-6, -7, 8, 14);
      ctx.fillRect(3, -4, 6, 8);
      ctx.fillRect(-9, -12, 3, 6);
      ctx.fillRect(-9, 6, 3, 6);
    }), updateBoss,
      { blocks: bossShieldBlocks, drawOuter: drawBossShield, volley: bossVolley, persistent: true })
  };
}

function spawnEnemy() {
  const slot = state.run.spawned % state.run.wave.roster.length;
  if (slot === 0) state.run.waveRoster = varyRoster(state.run.wave, state.run.spawnMixRandom);
  let type = state.run.waveRoster[slot];
  const late = Math.max(0, state.run.level - 10);
  if (!state.run.wave.fleet && late && state.run.spawned % Math.max(6, 12 - Math.floor(late / 4)) === 4) {
    type = Math.floor(state.run.spawnMixRandom() * 2) === 0 ? 'healer' : 'linker';
  }
  if (slot === 0 || !state.run.wave.laneOffsets) {
    state.run.formationEdge = Math.floor(state.run.spawnRandom() * state.run.activeSector.spawnPoints.edges.length);
    state.run.formationLane = state.run.wave.laneOffsets ? 0.2 + state.run.spawnRandom() * 0.6 : state.run.spawnRandom();
    state.run.formationSide = state.run.spawnRandom() < 0.5 ? -1 : 1;
  }
  const edge = state.run.wave.oppositeSides && slot === 1 ? oppositeEdges[state.run.formationEdge] : state.run.formationEdge;
  const lane = state.run.formationLane + (state.run.wave.laneOffsets?.[slot] ?? 0);
  const eliteChance = Math.min(0.42, 0.06 + late * 0.013);
  const elite = late && type !== 'kamikaze' && state.run.spawnMixRandom() < eliteChance
    ? (state.run.spawnMixRandom() < 0.5 ? 'plated' : 'regenerating') : null;
  const enemy = enterDrone(type, edge, lane, state.run.formationSide, state.run.spawnRandom, elite);
  enemy.assault = state.run.mission?.id === 'defend' && state.run.spawned % 3 < 2 && ['standard', 'scout', 'armored', 'barrier'].includes(type);
  state.run.spawned++;
  return state.run.wave.intervals?.[slot] ?? 1;
}

function enterDrone(type, edge, lane, side, random = state.run.behaviorRandom, elite = null) {
  const definition = droneTypes[type];
  const { speed, cooldown } = definition;
  const radius = definition.radius * (elite ? 1.24 : 1);
  const late = Math.max(0, state.run.level - 10);
  const durabilityBonus = definition.health > 1 ? Math.min(3, Math.floor(Math.max(0, state.run.level - lateWaveStart) / 8)) : 0;
  const eliteBonus = elite ? 2 + Math.floor(Math.sqrt(late)) + Number(elite === 'plated') * 2 : 0;
  const health = definition.health + durabilityBonus + eliteBonus;
  const speedBonus = Math.min((state.run.level - 1) * 5, 65, Math.max(22, 225 - speed));
  const color = elite === 'plated' ? '#ffd176' : elite === 'regenerating' ? '#82ff9f' : definition.color;
  const { x, y } = state.run.activeSector.spawnPoints.edges[edge](lane, radius + 3);
  const enemy = {
    x, y, type, fleet: state.run.wave.fleet, radius, health, maxHealth: health, color, elite, angle: 0,
    side, entryTimer: 0.23,
    speed: (speed + random() * 20 + speedBonus) * state.player.build.slow,
    windup: 0, cooldown, summons: 0
  };
  state.run.enemies.push(enemy);
  state.run.portals.push({ x: clampArenaX(x, 12), y: Math.max(12, Math.min(height - 12, y)),
    color, life: 0.36, edge });
  return enemy;
}

const relatedDrones = {
  standard: 'scout', scout: 'standard', armored: 'barrier', barrier: 'armored',
  shooter: 'laser', laser: 'shooter', miner: 'armored', flanker: 'scout',
  summoner: 'barrier', teleporter: 'flanker', kamikaze: 'scout'
};

function varyRoster(pattern, random) {
  if (state.run.level === 1) return pattern.roster;
  const roster = pattern.laneOffsets ? pattern.roster.slice() : shuffled(pattern.roster, random);
  if (!pattern.fleet && !pattern.oppositeSides && random() < 0.65) {
    const slot = Math.floor(random() * roster.length);
    roster[slot] = relatedDrones[roster[slot]] ?? roster[slot];
  }
  return roster;
}

function updateSupport(enemy, targetX, targetY, dt) {
  const repair = enemy.fleet && enemy.type === 'healer';
  let nearest = repair ? 340 : 150;
  let ally;
  for (const other of state.run.enemies) {
    if (other === enemy || other.health <= 0 || other.type === 'boss' || other.entryTimer > 0 ||
        other.type === 'healer' || other.type === 'linker') continue;
    if (enemy.type === 'healer' && !(other.health < other.maxHealth)) continue;
    const dx = other.x - enemy.x;
    const dy = other.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= nearest || coverIntersection(enemy.x, enemy.y, dx, dy) !== Infinity) continue;
    nearest = distance;
    ally = other;
  }
  if (enemy.supportTarget?.ward === enemy) enemy.supportTarget.ward = null;
  if (repair && ally && nearest > 120) {
    enemy.supportTarget = null;
    updateDrone(enemy, ally.x - enemy.x, ally.y - enemy.y, dt);
    return;
  }
  enemy.supportTarget = ally;
  if (ally && enemy.type === 'linker') ally.ward = enemy;
  if (ally && enemy.type === 'healer') ally.health = Math.min(ally.maxHealth, ally.health + dt * 1.45);
  if (repair && ally) {
    enemy.angle = Math.atan2(ally.y - enemy.y, ally.x - enemy.x);
    return;
  }
  if (Math.hypot(targetX, targetY) > 180) updateDrone(enemy, targetX, targetY, dt);
  else if (Math.hypot(targetX, targetY) < 105) updateDrone(enemy, -targetX, -targetY, dt);
}

function enemyTerrainSpeed(enemy) {
  if (!state.run.sectorCondition?.wallBoost) return 1;
  if (enemy.x - arenaBounds.left < 72 || arenaBounds.right - enemy.x < 72 ||
      enemy.y < 72 || height - enemy.y < 72 || !clearPoint(enemy, state.run.cover, 45)) return 1.27;
  return 1;
}

function overlaps(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= (a.radius + b.radius) ** 2;
}

function spawnBoss(testVariant) {
  const tier = testVariant ? 0 : state.run.gameMode === 'campaign' ? flightInfo().index : state.run.level / 5 - 1;
  const variant = testVariant ?? (state.run.gameMode === 'campaign' && state.run.sortie === 25 ? motherShip : bossVariants[tier % bossVariants.length]);
  const radius = variant.flagship ? 70 : 38;
  const y = state.player.y < height / 2 ? height - radius - 20 : radius + 20;
  const x = [width / 2, width / 4, width * 0.75].find((candidate) =>
    coverIntersection(candidate, y, 0, 0, radius + 2) === Infinity) ?? width / 2;
  const maxHealth = variant.flagship ? 48 : 16 + Math.min(26, tier * 4) + Math.floor(12 * Math.log1p(Math.max(0, tier - 7) / 3));
  const shieldMode = variant.shield;
  state.run.enemies.push({
    type: 'boss', name: variant.name, variant, x, y, radius, speed: variant.speed * state.player.build.slow, color: bossColor,
    modules: [-1, 1].map(side => ({ side, hp: Math.ceil(maxHealth / 8), maxHp: Math.ceil(maxHealth / 8) })),
    summonTimer: 4, arrived: state.run.waveTime,
    health: maxHealth, maxHealth, angle: 0, shieldMode, shieldAngle: 0,
    vulnerableTime: 0, windup: 0, cooldown: 0.8
  });
  if (shieldMode === 'volley') waveTypeDisplay.textContent = 'Босс уязвим после залпа';
  state.run.bossPending = false;
  state.run.portals.push({ x, y, color: variant.trim, life: 0.36 });
  if (state.run.gameMode === 'campaign') transmit(25 + flightInfo().index);
  playSound('boss', x);
}

function bossShieldBlocks(enemy, impactX, impactY, timeToStepEnd) {
  let openAngle;
  if (enemy.shieldMode === 'volley') {
    // Check the window at impact, including steps that cross the volley or recovery end.
    const remaining = enemy.vulnerableTime + timeToStepEnd;
    if (remaining <= 0 || remaining > bossVulnerability) return true;
    openAngle = enemy.angle;
  } else {
    openAngle = enemy.shieldAngle - timeToStepEnd * bossShieldSpeed;
  }
  const impact = Math.atan2(impactY, impactX);
  const difference = impact - openAngle;
  return Math.cos(difference) < Math.cos(bossOpening);
}

// Fraction of the step before a moving projectile first touches a moving target.
function moveDrone(enemy, dx, dy) {
  if (coverIntersection(enemy.x, enemy.y, dx, dy, enemy.radius) !== Infinity) return false;
  enemy.x += dx;
  enemy.y += dy;
  return true;
}

function steerAroundCover(enemy, targetX, targetY) {
  if (state.runtime.navigationCover !== state.run.cover) invalidateCoverNavigation();
  if (enemy.navigationRevision !== state.runtime.navigationRevision) {
    enemy.waypoint = null;
    enemy.routeRetry = 0;
    enemy.navigationRevision = state.runtime.navigationRevision;
  }
  const { x, y, radius } = enemy;
  if (coverIntersection(x, y, targetX, targetY, radius) === Infinity) {
    enemy.waypoint = null;
    return Math.atan2(targetY, targetX);
  }

  let goalX = x + targetX;
  let goalY = y + targetY;
  // Large drones may need to approach a player who is hugging a wall.
  for (const wall of state.run.cover) {
    const left = goalX - (wall.x - radius);
    const right = wall.x + wall.width + radius - goalX;
    const top = goalY - (wall.y - radius);
    const bottom = wall.y + wall.height + radius - goalY;
    if (Math.min(left, right, top, bottom) < 0) continue;
    if (Math.min(left, right) < Math.min(top, bottom)) {
      goalX += left < right ? -left - 1 : right + 1;
    } else {
      goalY += top < bottom ? -top - 1 : bottom + 1;
    }
    if (coverIntersection(x, y, goalX - x, goalY - y, radius) === Infinity) {
      enemy.waypoint = null;
      return Math.atan2(goalY - y, goalX - x);
    }
    break;
  }

  if (!enemy.waypoint && (enemy.routeRetry ?? 0) <= state.run.waveTime) {
    enemy.waypoint = findCoverWaypoint(x, y, goalX, goalY, radius);
    if (!enemy.waypoint) enemy.routeRetry = state.run.waveTime + 0.12;
  }
  const waypoint = enemy.waypoint;
  return waypoint ? Math.atan2(waypoint.y - y, waypoint.x - x) : Math.atan2(targetY, targetX);
}

const visibilityGraphs = new Map();

function invalidateCoverNavigation() {
  visibilityGraphs.clear();
  state.runtime.navigationCover = state.run.cover;
  state.runtime.navigationRevision++;
}

function coverVisibilityGraph(radius) {
  if (state.runtime.navigationCover !== state.run.cover) invalidateCoverNavigation();
  if (visibilityGraphs.has(radius)) return visibilityGraphs.get(radius);
  const margin = radius + 6;
  const corners = [];
  for (const wall of state.run.cover) {
    for (const cx of [wall.x - margin, wall.x + wall.width + margin]) {
      for (const cy of [wall.y - margin, wall.y + wall.height + margin]) {
        if (coverIntersection(cx, cy, 0, 0, radius) === Infinity) {
          corners.push({ x: cx, y: cy, index: corners.length, edges: [] });
        }
      }
    }
  }
  for (const corner of corners) {
    for (let i = corner.index + 1; i < corners.length; i++) {
      const other = corners[i];
      const dx = other.x - corner.x;
      const dy = other.y - corner.y;
      if (coverIntersection(corner.x, corner.y, dx, dy, radius) !== Infinity) continue;
      const cost = Math.hypot(dx, dy);
      corner.edges.push({ index: i, cost });
      other.edges.push({ index: corner.index, cost });
    }
  }
  visibilityGraphs.set(radius, corners);
  return corners;
}

function findCoverWaypoint(x, y, goalX, goalY, radius) {
  const corners = coverVisibilityGraph(radius);
  const distances = new Float64Array(corners.length);
  const visited = new Uint8Array(corners.length);
  const firstCorners = new Int32Array(corners.length);
  for (const corner of corners) {
    const dx = corner.x - x;
    const dy = corner.y - y;
    const distance = Math.hypot(dx, dy);
    distances[corner.index] = distance >= 1 && coverIntersection(x, y, dx, dy, radius) === Infinity ?
      distance : Infinity;
    firstCorners[corner.index] = corner.index;
  }

  let bestDistance = Infinity;
  let waypoint = null;
  while (true) {
    let next = -1;
    let distance = bestDistance;
    for (let i = 0; i < corners.length; i++) {
      if (!visited[i] && distances[i] < distance) {
        next = i;
        distance = distances[i];
      }
    }
    if (next === -1) return waypoint;
    visited[next] = 1;
    const { x: cx, y: cy, edges } = corners[next];
    const total = distance + Math.hypot(goalX - cx, goalY - cy);
    if (total < bestDistance && coverIntersection(cx, cy, goalX - cx, goalY - cy, radius) === Infinity) {
      bestDistance = total;
      waypoint = corners[firstCorners[next]];
    }
    for (const edge of edges) {
      const total = distance + edge.cost;
      if (visited[edge.index] || total >= distances[edge.index]) continue;
      distances[edge.index] = total;
      firstCorners[edge.index] = firstCorners[next];
    }
  }
}

function advanceDrone(enemy, angle, step) {
  const waypoint = enemy.waypoint;
  if (waypoint) step = Math.min(step, Math.hypot(waypoint.x - enemy.x, waypoint.y - enemy.y));
  moveDrone(enemy, Math.cos(angle) * step, Math.sin(angle) * step);
  if (waypoint && Math.hypot(waypoint.x - enemy.x, waypoint.y - enemy.y) < 1) enemy.waypoint = null;
}

function updateShooter(enemy, targetX, targetY, dt) {
  if (enemy.shieldMode === 'volley') {
    const recovering = enemy.vulnerableTime > 0;
    enemy.vulnerableTime = Math.max(0, enemy.vulnerableTime) - dt;
    if (recovering) {
      enemy.cooldown -= dt;
      return;
    }
  }
  if (enemy.windup > 0) {
    enemy.windup -= dt;
    if (enemy.windup <= 0) {
      if (usesLaser(enemy)) {
        for (const offset of volleyOffsets(enemy)) {
          state.run.beams.push({ ...attackRay(enemy, offset, laserWidth / 2), life: 0.19, hit: false });
        }
        playSound('laser', enemy.x);
      } else fireEnemyVolley(enemy);
      if (enemy.shieldMode === 'volley') enemy.vulnerableTime = bossVulnerability + enemy.windup;
      enemy.cooldown = usesLaser(enemy) ? (enemy.enraged ? 1.65 : 2.2) : enemy.enraged ? 1.05 : 1.65;
      if (enemy.critical) enemy.cooldown *= 0.76;
    }
    return;
  }
  enemy.angle = Math.atan2(targetY, targetX);
  enemy.cooldown -= dt;
  const range = Math.hypot(targetX, targetY);
  const laser = usesLaser(enemy);
  const clear = coverIntersection(enemy.x, enemy.y, targetX, targetY, laser ? laserWidth / 2 : 5) === Infinity;
  if (enemy.variant?.turret && enemy.cooldown <= 0 && range < 615 && clear) {
    enemy.windup = 0.65;
    return;
  }
  if (range >= 235 && range <= (laser ? 560 : 400) && clear && enemy.cooldown <= 0) {
    enemy.windup = windupDuration(enemy);
    return;
  }
  const step = enemy.speed * dt;
  if (range < 235 && clear) {
    enemy.waypoint = null;
    const x = clampArenaX(enemy.x - Math.cos(enemy.angle) * step, enemy.radius);
    const y = Math.max(enemy.radius, Math.min(height - enemy.radius, enemy.y - Math.sin(enemy.angle) * step));
    moveDrone(enemy, x - enemy.x, y - enemy.y);
  } else if (range > 330 || !clear) {
    advanceDrone(enemy, steerAroundCover(enemy, targetX, targetY), step);
  }
}

function windupDuration(enemy) {
  if (enemy.variant?.turret) return 0.65;
  return usesLaser(enemy) ? laserWindup : enemy.enraged ? 0.62 : shooterWindup;
}

function volleyOffsets(enemy) {
  const offsets = baseVolleyOffsets(enemy);
  if (!enemy.modules || enemy.variant.hangarsOnly) return offsets;
  return offsets.filter(offset => !offset || enemy.modules[offset < 0 ? 0 : 1].hp > 0);
}

function baseVolleyOffsets(enemy) {
  if (enemy.critical) {
    if (enemy.variant.laser) return [-0.64, -0.32, 0, 0.32, 0.64];
    if (enemy.variant.turret) return [-0.92, -0.69, -0.46, -0.23, 0, 0.23, 0.46, 0.69, 0.92];
    if (enemy.variant.flagship) return [-1.4, -1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05, 1.4];
    return [-0.78, -0.52, ...bossVolley, 0.52, 0.78];
  }
  if (enemy.variant?.rays) return enemy.variant.rays;
  if (enemy.variant?.turret) return enemy.enraged ? [-0.69, -0.46, -0.23, 0, 0.23, 0.46, 0.69]
    : [-0.46, -0.23, 0, 0.23, 0.46];
  if (enemy.enraged) return [-0.52, ...bossVolley, 0.52];
  return droneTypes[enemy.type]?.volley ?? [0];
}

function fireEnemyVolley(enemy) {
  for (const offset of volleyOffsets(enemy)) {
    const angle = enemy.angle + offset;
    state.run.enemyShots.push(Object.assign(enemyShotPool.acquire(), {
      x: enemy.x, y: enemy.y, radius: 5,
      vx: Math.cos(angle) * 515, vy: Math.sin(angle) * 515
    }));
  }
}

function attackRay(enemy, offset, padding) {
  const angle = enemy.angle + offset;
  const range = (arenaBounds.right - arenaBounds.left) * 2;
  const dx = Math.cos(angle) * range;
  const dy = Math.sin(angle) * range;
  const extent = Math.min(1, coverIntersection(enemy.x, enemy.y, dx, dy, padding));
  return { x: enemy.x, y: enemy.y, dx: dx * extent, dy: dy * extent };
}

function armMine(enemy, dt) {
  enemy.cooldown -= dt;
  if (enemy.cooldown > 0 || enemy.x < arenaBounds.left + 30 || enemy.x > arenaBounds.right - 30 ||
      enemy.y < 30 || enemy.y > height - 30) return;
  state.run.mines.push({ x: enemy.x, y: enemy.y, time: mineFuse });
  enemy.cooldown = 2.65;
}

export { motherShip, enemyStatuses, applyStatus, updateStatuses, damageEnemy, moduleBearing, summonBossDrones, bossVariants, usesLaser, barrierShieldDown, barrierHeat, makeEnemyRegistry, spawnEnemy, enterDrone, enemyTerrainSpeed, overlaps, spawnBoss, moveDrone, invalidateCoverNavigation, findCoverWaypoint, windupDuration, volleyOffsets, attackRay };
