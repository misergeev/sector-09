import { state } from './state.js';
import { damageEnemy, applyStatus } from './enemies.js';
import { fireInterval } from './upgrades.js';
import { playSound } from './audio.js';
import { clampArenaX, barrelIntersection, explodeBarrel, hitSectorObject, blastSectorObjects } from './maps.js';
import { height, arenaBounds } from './dom.js';
import { droneTypes } from './registry.js';
import { coverIntersection, projectileIntersection, clearDefeatedEnemies } from './combat.js';
import { hitEffect, shotFlash, spawnParticles } from './effects.js';

function createPool(create, capacity) {
  const free = [];
  return {
    acquire() { return free.pop() ?? create(); },
    release(value) {
      if (free.length < capacity) free.push(value);
    }
  };
}

const bulletPool = createPool(() => ({ hitEnemies: new Set(), trail: new Float32Array(24) }), 512);
const enemyShotPool = createPool(() => ({}), 512);
const particlePool = createPool(() => ({}), 768);

function releaseBullet(bullet) {
  bullet.hitEnemies.clear();
  bulletPool.release(bullet);
}

function drainPool(list, release) {
  for (const value of list) release(value);
  list.length = 0;
}

function projectileWeapon({ name, color, description, cooldown = 1, speed = 1, range = Infinity,
  damage = 0, extraShots = 0, extraTargets = 0, spread = 0.16, trailStyle = 'bolt',
  sound = 'fire', update, impact, status, statusTime, fuse = Infinity, bounces = 0, onExpire }) {
  return {
    name, color, description, cooldown, minInterval: 0.05, speed, trailStyle, sound, update, onExpire, status,
    baseBounces: bounces,
    fanSize: (build) => 1 + 2 * (build.spread + extraShots),
    targets: (build) => 1 + build.pierce + extraTargets,
    damage: (build) => build.damage + damage,
    fire(build, player) {
      const half = (this.fanSize(build) - 1) / 2;
      for (let i = -half; i <= half; i++) this.launch(build, player, player.angle + i * spread);
      if (build.rear) this.launch(build, player, player.angle + Math.PI);
      if (build.side) {
        this.launch(build, player, player.angle - Math.PI / 2);
        this.launch(build, player, player.angle + Math.PI / 2);
      }
    },
    launch(build, player, angle) {
      const bullet = bulletPool.acquire();
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const velocity = build.bulletSpeed * speed;
      Object.assign(bullet, {
        x: player.x + dx * 23, y: player.y + dy * 23,
        vx: dx * velocity, vy: dy * velocity, speed: velocity, range, angle,
        radius: build.bulletRadius, damage: this.damage(build), weapon: this,
        hitsLeft: this.targets(build), trailHead: 0, trailCount: 0, trailTimer: 0,
        bounces: (build.bounces ?? 0) + bounces, fuse, fireTime: 0.07
      });
      state.run.bullets.push(bullet);
      return bullet;
    },
    onHit(bullet, enemy, x, y) {
      const amount = bullet.damage + bullet.hitEnemies.size;
      damageEnemy(enemy, amount, x, y, bullet.angle);
      bullet.hitEnemies.add(enemy);
      if (status) applyStatus(enemy, status, statusTime * (state.player.build.statusDuration ?? 1));
      if (state.player.build.poison) applyStatus(enemy, 'poison', 2.1 * state.player.build.statusDuration);
      impact?.(bullet, enemy, x, y);
      bullet.hitsLeft--;
    }
  };
}

const weapons = {
  pulse: projectileWeapon({ name: 'Импульсная пушка', color: '#a7f0d7' }),
  shotgun: projectileWeapon({
    name: 'Дробовик', color: '#ffd385', description: 'Пять снарядов в широком веере, дальность 300 пикс.',
    extraShots: 2, cooldown: 1.8, range: 300, sound: 'shotgun'
  }),
  rail: projectileWeapon({
    name: 'Рельсотрон', color: '#a8ddff', description: 'Урон +1, пробитие +2 и высокая скорость снаряда',
    cooldown: 2.6, extraTargets: 2, damage: 1, speed: 2.1, trailStyle: 'rail', sound: 'rail'
  }),
  homing: projectileWeapon({
    name: 'Самонаводящиеся ракеты', color: '#e5afff', description: 'Ракеты доворачивают к видимым целям',
    cooldown: 1.5, speed: 0.68, update: steerRocket, trailStyle: 'smoke', sound: 'homing'
  }),
  cryo: projectileWeapon({
    name: 'Криоизлучатель', color: '#84e6ff', description: 'Быстрые заряды замедляют цель на 1,7 с',
    cooldown: 1.15, speed: 1.25, range: 490, status: 'slow', statusTime: 1.7, sound: 'cryo'
  }),
  plasma: projectileWeapon({
    name: 'Плазмомёт', color: '#ff986b', description: 'Ближние сгустки плазмы поджигают цель на 2,2 с',
    cooldown: 2.2, speed: 0.78, range: 295, damage: 1, status: 'burn', statusTime: 2.2,
    trailStyle: 'smoke', sound: 'plasma'
  }),
  arc: projectileWeapon({
    name: 'Дуговая пушка', color: '#e3b8ff', description: 'Заряд оглушает цель и перескакивает на ближайшего дрона',
    cooldown: 2.8, range: 410, status: 'stun', statusTime: 0.55, impact: arcImpact, sound: 'arc'
  }),
  beam: {
    name: 'Тепловой луч', color: '#ffdf91',
    description: 'Луч упирается в укрытия и нагревается с каждым импульсом. Серия попаданий перегревает фронтальный щит дрона.',
    cooldown: 0.95, minInterval: 0.08, heatPerTick: 0.075, stepTrigger: stepBeam,
    ignoredUpgrades: ['bounces', 'fireTrail'],
    fanSize: () => 1,
    volley: () => 1,
    targets: (build) => 1 + build.pierce,
    damage: (build) => build.damage
  },
  grenade: {
    ...projectileWeapon({
      name: 'Гранатомёт', color: '#ffb16e',
      description: 'Гранаты рикошетят и взрываются при попадании или через 0,9 с. На краю взрыва урон ниже.',
      cooldown: 4.8, speed: 0.62, damage: 2, spread: 0.24, trailStyle: 'smoke', sound: 'grenade',
      fuse: 0.9, bounces: 3, onExpire: detonateGrenade
    }),
    boundaryBounce: true,
    explosive: true,
    targets: () => 1,
    onHit(grenade) { grenade.hitsLeft = 0; }
  }
};

const beamContacts = [];
const beamProbe = { x: 0, y: 0, radius: 4 };

function resetPlayerBeam() {
  state.player.beam.heat = state.player.beam.charge = 0;
  state.player.beam.visible = state.player.beam.overheated = false;
}

function stepBeam(dt, held) {
  state.player.beam.visible = false;
  if (!held || state.player.beam.overheated) {
    state.player.beam.heat = Math.max(0, state.player.beam.heat - dt * 0.65);
    if (state.player.beam.heat <= 0.23) state.player.beam.overheated = false;
    return;
  }

  const interval = fireInterval(state.player.build);
  state.player.beam.charge += dt;
  const tick = state.player.beam.charge >= interval;
  if (tick) {
    state.player.beam.charge -= interval;
    state.player.beam.heat = Math.min(1, state.player.beam.heat + weapons.beam.heatPerTick);
    state.player.beam.overheated = state.player.beam.heat >= 1;
    playSound('beam', state.player.x);
  }
  traceBeam(tick);
}

function traceBeam(tick) {
  const weapon = weapons.beam;
  const ax = Math.cos(state.player.angle);
  const ay = Math.sin(state.player.angle);
  const x = clampArenaX(state.player.x + ax * 22);
  const y = Math.max(0, Math.min(height, state.player.y + ay * 22));
  const dx = ax * 460;
  const dy = ay * 460;
  beamProbe.x = x;
  beamProbe.y = y;
  beamProbe.radius = state.player.build.bulletRadius + 1;
  const edge = arenaContact({ x, y, radius: 0 }, dx, dy)?.time ?? Infinity;
  const wall = coverIntersection(x, y, dx, dy, beamProbe.radius);
  const barrel = barrelIntersection(beamProbe, dx, dy, Math.min(edge, wall));
  const limit = barrel?.time ?? Math.min(edge, wall);
  let end = Math.min(1, limit);
  beamContacts.length = 0;
  for (const enemy of state.run.enemies) {
    if (enemy.health <= 0 || enemy.entryTimer > 0) continue;
    const time = projectileIntersection(beamProbe, enemy, enemy.x, enemy.y, dx, dy);
    if (time < limit) beamContacts.push({ enemy, time });
  }
  if (beamContacts.length > 1) beamContacts.sort((a, b) => a.time - b.time);
  let hitsLeft = weapon.targets(state.player.build);
  for (const { enemy, time } of beamContacts) {
    const impactX = x + dx * time;
    const impactY = y + dy * time;
    const defense = droneTypes[enemy.type];
    if (defense?.blocks?.(enemy, impactX - enemy.x, impactY - enemy.y, 0)) {
      if (tick) {
        defense.onBeamBlock?.(enemy);
        hitEffect(enemy, 0, impactX, impactY, state.player.angle);
        shotFlash(impactX, impactY, state.player.angle, weapon, 'shield');
      }
      hitsLeft = 0;
    } else {
      if (tick) {
        damageEnemy(enemy, weapon.damage(state.player.build), impactX, impactY);
        shotFlash(impactX, impactY, state.player.angle, weapon, 'impact');
        if (state.player.build.poison) applyStatus(enemy, 'poison', 2.1 * state.player.build.statusDuration);
      }
      hitsLeft--;
    }
    if (hitsLeft <= 0) {
      end = time;
      break;
    }
  }
  if (tick) {
    if (hitsLeft > 0) {
      if (barrel) explodeBarrel(barrel.hit);
      else if (wall < edge) hitSectorObject({ ...beamProbe, damage: weapon.damage(state.player.build) }, wall, dx, dy);
    }
    clearDefeatedEnemies();
  }
  beamContacts.length = 0;
  Object.assign(state.player.beam, { x, y, endX: x + dx * end, endY: y + dy * end, visible: true });
}

function detonateGrenade(grenade) {
  const { x, y, damage, weapon } = grenade;
  const radius = 84 + (grenade.radius - 3) * 2;
  state.run.shockwaves.push({ x, y, radius, age: 0, color: weapon.color, essential: true, flash: true });
  spawnParticles(x, y, weapon.color, 16);
  spawnParticles(x, y, weapon.color, 6, undefined, true);
  playSound('explosion', x);
  for (const enemy of state.run.enemies) {
    const dx = enemy.x - x;
    const dy = enemy.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius + enemy.radius || coverIntersection(x, y, dx, dy) !== Infinity ||
        droneTypes[enemy.type]?.blocks?.(enemy, -dx, -dy, 0)) continue;
    const falloff = distance > radius * 0.55 ? 2 : 0;
    damageEnemy(enemy, Math.max(1, damage - falloff), enemy.x, enemy.y, Math.atan2(dy, dx));
    if (state.player.build.poison) applyStatus(enemy, 'poison', 2.1 * state.player.build.statusDuration);
  }
  blastSectorObjects(x, y, radius, damage);
  clearDefeatedEnemies();
}

function arenaContact(bullet, dx, dy) {
  const { x, y, radius } = bullet;
  const tx = dx ? ((dx < 0 ? arenaBounds.left + radius : arenaBounds.right - radius) - x) / dx : Infinity;
  const ty = dy ? ((dy < 0 ? radius : height - radius) - y) / dy : Infinity;
  const first = Math.min(tx, ty);
  if (first > 1) return null;
  return { time: Math.max(0, first), reflectX: tx <= ty + 1e-8, reflectY: ty <= tx + 1e-8 };
}

function bounceAtArena(bullet, dx, dy, contact) {
  if (!bullet.bounces) return false;
  if (contact.reflectX) bullet.vx *= -1;
  if (contact.reflectY) bullet.vy *= -1;
  bullet.angle = Math.atan2(bullet.vy, bullet.vx);
  const margin = bullet.radius + 0.01;
  bullet.x = clampArenaX(bullet.x + dx * contact.time, margin);
  bullet.y = Math.max(margin, Math.min(height - margin, bullet.y + dy * contact.time));
  bullet.bounces--;
  return true;
}

function steerRocket(bullet, dt) {
  let nearest = 380;
  let heading = bullet.angle;
  for (const enemy of state.run.enemies) {
    if (bullet.hitEnemies.has(enemy)) continue;
    const x = enemy.x - bullet.x;
    const y = enemy.y - bullet.y;
    const distance = Math.hypot(x, y);
    if (distance >= nearest || coverIntersection(bullet.x, bullet.y, x, y, bullet.radius) !== Infinity) continue;
    nearest = distance;
    heading = Math.atan2(y, x);
  }
  const angle = heading - bullet.angle;
  const delta = Math.atan2(Math.sin(angle), Math.cos(angle));
  bullet.angle += Math.max(-4.5 * dt, Math.min(4.5 * dt, delta));
  bullet.vx = Math.cos(bullet.angle) * bullet.speed;
  bullet.vy = Math.sin(bullet.angle) * bullet.speed;
}

function arcImpact(bullet, enemy) {
  chainLightning(enemy, 110);
}

function chainLightning(enemy, radius) {
  let target;
  let shortest = radius;
  for (const other of state.run.enemies) {
    if (other === enemy || other.health <= 0 || other.type === 'boss') continue;
    const dx = other.x - enemy.x;
    const dy = other.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= shortest || coverIntersection(enemy.x, enemy.y, dx, dy) !== Infinity) continue;
    shortest = distance;
    target = other;
  }
  if (!target) return;
  damageEnemy(target, 1, target.x, target.y);
  applyStatus(target, 'stun', 0.25 * (state.player.build.statusDuration ?? 1));
  state.run.arcs.push({ x: enemy.x, y: enemy.y, endX: target.x, endY: target.y, life: 0.15 });
}

function ricochet(bullet, contact, dx, dy) {
  if (!bullet.bounces) return false;
  const radius = bullet.radius;
  const x = bullet.x + dx * contact;
  const y = bullet.y + dy * contact;
  for (const wall of state.run.cover) {
    const left = wall.x - radius;
    const right = wall.x + wall.width + radius;
    const top = wall.y - radius;
    const bottom = wall.y + wall.height + radius;
    const tolerance = 0.001;
    if (x < left - tolerance || x > right + tolerance || y < top - tolerance || y > bottom + tolerance) continue;
    const reflectX = (dx > 0 && Math.abs(x - left) < tolerance) || (dx < 0 && Math.abs(x - right) < tolerance);
    const reflectY = (dy > 0 && Math.abs(y - top) < tolerance) || (dy < 0 && Math.abs(y - bottom) < tolerance);
    if (!reflectX && !reflectY) continue;
    if (reflectX) bullet.vx *= -1;
    if (reflectY) bullet.vy *= -1;
    bullet.angle = Math.atan2(bullet.vy, bullet.vx);
    bullet.x = x + Math.cos(bullet.angle) * 0.01;
    bullet.y = y + Math.sin(bullet.angle) * 0.01;
    bullet.bounces--;
    return true;
  }
  return false;
}

const firePatchRadius = 22;
const firePatchLifetime = 1.15;

function leaveFirePatch(x, y, angle) {
  if (state.run.firePatches.length >= 44) state.run.firePatches.shift();
  state.run.firePatches.push({ x, y, angle, life: firePatchLifetime });
}

function updateFirePatches(dt) {
  for (let i = state.run.firePatches.length - 1; i >= 0; i--) {
    const patch = state.run.firePatches[i];
    patch.life -= dt;
    if (patch.life <= 0) {
      state.run.firePatches.splice(i, 1);
      continue;
    }
    for (const enemy of state.run.enemies) {
      if (enemy.type !== 'boss' && Math.hypot(enemy.x - patch.x, enemy.y - patch.y) < enemy.radius + firePatchRadius &&
          coverIntersection(patch.x, patch.y, enemy.x - patch.x, enemy.y - patch.y) === Infinity) {
        applyStatus(enemy, 'burn', 1.1 * state.player.build.statusDuration);
      }
    }
  }
}

export { enemyShotPool, particlePool, releaseBullet, drainPool, weapons, resetPlayerBeam, arenaContact, bounceAtArena, chainLightning, ricochet, firePatchLifetime, leaveFirePatch, updateFirePatches };
