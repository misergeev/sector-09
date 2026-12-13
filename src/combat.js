import { weapons, shotFlash, fireInterval, updateFirePatches, arenaContact, bounceAtArena, ricochet, leaveFirePatch } from './weapons.js';
import { state } from './state.js';
import { playSound } from './audio.js';
import { mineRadius, laserWidth, dashSpeed, mint, bossShieldSpeed, capturePoint, shockwaveDuration } from './config.js';
import { droneTypes } from './registry.js';
import { overlaps, applyStatus, damageEnemy, spawnEnemy, updateStatuses, moveDrone, enemyTerrainSpeed, spawnBoss } from './enemies.js';
import { coverIntersection } from './systems/cover.js';
import { takeHit } from './systems/hits.js';
import { stepRadio } from './radio.js';
import { stepEncounter } from './encounters.js';
import { endRound } from './rounds.js';
import { stepLab } from './systems/lab.js';
import { effectsActive, hitEffect } from './systems/feedback.js';
import { emitHullSmoke, wreckDuration } from './hull-effects.js';
import { movementDirection } from './core/input.js';
import { getSectorMotion, blastSectorObjects, barrelIntersection, explodeBarrel, hitSectorObject } from './maps.js';
import { playerMotion } from './systems/movement.js';
import { clampArenaX, clearPoint } from './content/sectors.js';
import { height, arenaBounds } from './dom.js';
import { enemyShotPool, releaseBullet, particlePool } from './core/pools.js';
import { projectileIntersection } from './systems/collisions.js';
import { lateWaveStart } from './rules.js';
import { clearDefeatedEnemies, defeatWithChain } from './systems/defeat.js';
import { recordBulletTrail, addRailAfterglow } from './effects.js';
import { showCombatStatus } from './ui/hud.js';
import { stepMission } from './objectives.js';
import { finishLevel } from './systems/level.js';

function fire() {
  const weapon = weapons[state.player.build.weapon];
  if (weapon.stepTrigger) return;
  weapon.fire(state.player.build, state.player);
  shotFlash(state.player.x + Math.cos(state.player.angle) * 23, state.player.y + Math.sin(state.player.angle) * 23,
    state.player.angle, weapon, 'muzzle');
  state.player.shotCooldown = fireInterval(state.player.build);
  playSound(weapon.sound, state.player.x);
}

function launchBullet(angle) {
  return weapons[state.player.build.weapon].launch(state.player.build, state.player, angle);
}

function updateHazards(dt, dashing) {
  for (let i = state.run.mines.length - 1; i >= 0; i--) {
    const mine = state.run.mines[i];
    mine.time -= dt;
    if (mine.time > 0) continue;
    state.run.mines.splice(i, 1);
    state.run.shockwaves.push({ x: mine.x, y: mine.y, age: 0, radius: mineRadius, color: droneTypes.miner.color, flash: true, essential: true });
    playSound('explosion', mine.x);
    if (!dashing && state.player.invulnerable <= 0 && overlaps(state.player, { ...mine, radius: mineRadius }) &&
        coverIntersection(mine.x, mine.y, state.player.x - mine.x, state.player.y - mine.y) === Infinity &&
        !takeHit()) return false;
  }
  for (let i = state.run.beams.length - 1; i >= 0; i--) {
    const beam = state.run.beams[i];
    const lengthSquared = beam.dx ** 2 + beam.dy ** 2;
    if (!dashing && !beam.hit && lengthSquared > 0 && state.player.invulnerable <= 0) {
      const x = state.player.x - beam.x;
      const y = state.player.y - beam.y;
      const along = Math.max(0, Math.min(1, (x * beam.dx + y * beam.dy) / lengthSquared));
      if (Math.hypot(x - along * beam.dx, y - along * beam.dy) <= state.player.radius + laserWidth / 2 &&
          coverIntersection(beam.x, beam.y, x, y) === Infinity) {
        beam.hit = true;
        if (!takeHit()) return false;
      }
    }
    beam.life -= dt;
    if (beam.life <= 0) state.run.beams.splice(i, 1);
  }
  return true;
}

function update(dt) {
  state.run.waveTime += dt;
  stepRadio(dt);
  if (state.run.gameMode === 'campaign') stepEncounter();
  state.run.runClock += dt;
  if (state.run.gameMode === 'timed' && state.run.runClock >= 300) {
    endRound(true);
    return;
  }
  state.player.empCooldown = Math.max(0, state.player.empCooldown - dt);
  state.run.comboTime = Math.max(0, state.run.comboTime - dt);
  if (state.run.comboTime === 0) state.run.combo = 0;
  const movement = stepPlayer(dt);
  if (state.run.gameMode === 'lab') stepLab(dt);
  else stepSpawns(dt);
  stepWeapon(dt);
  if (!stepEnemies(dt)) return;
  stepBullets(dt);
  if (!stepEnemyShots(dt, movement)) return;
  if (!state.run.activeSector.onUpdate(dt, movement.dashing) || !updateHazards(dt, movement.dashing)) return;
  ageEffects(dt);
  if (effectsActive()) emitHullSmoke();
  stepObjective(dt, movement.dashing);
}

function stepPlayer(dt) {
  state.player.dashCooldown = Math.max(0, state.player.dashCooldown - dt);
  state.player.invulnerable -= dt;
  const direction = movementDirection();
  const terrain = getSectorMotion(dt);
  const { moveX, moveY, dashStep } = playerMotion(state.player, direction, terrain, dt, dashSpeed);
  const margin = 30;
  const playerStartX = state.player.x;
  const playerStartY = state.player.y;
  const nextX = clampArenaX(state.player.x + moveX, margin);
  const nextY = Math.max(margin, Math.min(height - margin, state.player.y + moveY));
  if (coverIntersection(state.player.x, state.player.y, nextX - state.player.x, 0, state.player.radius) === Infinity) {
    state.player.x = nextX;
    if (dashStep > 0) hitAlongDash(playerStartX, playerStartY, state.player.x - playerStartX, 0);
  }
  if (coverIntersection(state.player.x, state.player.y, 0, nextY - state.player.y, state.player.radius) === Infinity) {
    state.player.y = nextY;
    if (dashStep > 0) hitAlongDash(state.player.x, playerStartY, 0, state.player.y - playerStartY);
  }
  const turn = Number(state.input.keys.has('KeyL')) - Number(state.input.keys.has('KeyJ'));
  if (turn) state.input.keyboardAngle = (state.input.keyboardAngle ?? state.player.angle) + turn * dt * 3.4 * state.settings.aim;
  orientToAim();

  state.player.dashTime -= dashStep;
  if (dashStep > 0 && state.player.dashTime === 0) {
    finishShipDash();
    if (state.player.build.dashBlast) finishDashBlast();
    state.player.dashTargets.clear();
  }
  state.player.trailTimer -= dt;
  if (effectsActive() && (state.player.x !== playerStartX || state.player.y !== playerStartY)) {
    const dash = dashStep > 0;
    const angle = Math.atan2(state.player.y - playerStartY, state.player.x - playerStartX);
    const last = state.run.trails[state.run.trails.length - 1];
    if (state.player.trailTimer > 0 && last && last.dash === dash && Math.abs(last.angle - angle) < .02) {
      last.endX = state.player.x;
      last.endY = state.player.y;
    } else {
      state.run.trails.push({ x: playerStartX, y: playerStartY, endX: state.player.x, endY: state.player.y,
        angle, life: .22, dash });
      state.player.trailTimer = .025;
    }
  }

  state.player.motion.startX = playerStartX;
  state.player.motion.startY = playerStartY;
  state.player.motion.dashing = dashStep > 0;
  return state.player.motion;
}

function finishShipDash() {
  const { x, y, ship } = state.player;
  if (ship.hull === 'aegis') {
    const radius = state.player.stats.fieldRadius;
    for (let i = state.run.enemyShots.length - 1; i >= 0; i--) {
      const shot = state.run.enemyShots[i];
      if (Math.hypot(shot.x - x, shot.y - y) > radius) continue;
      state.run.enemyShots.splice(i, 1);
      enemyShotPool.release(shot);
    }
    state.player.invulnerable = Math.max(state.player.invulnerable, state.player.stats.guardTime);
    state.run.shockwaves.push({ x, y, radius, age: 0, color: '#ffcb65', essential: true });
    playSound('beam', x);
  } else if (ship.hull === 'storm') {
    const radius = state.player.stats.fieldRadius;
    for (const enemy of state.run.enemies) {
      if (enemy.entryTimer > 0 || Math.hypot(enemy.x - x, enemy.y - y) > radius) continue;
      if (coverIntersection(x, y, enemy.x - x, enemy.y - y) === Infinity) applyStatus(enemy, 'stun', state.player.stats.stunTime);
    }
    state.run.shockwaves.push({ x, y, radius, age: 0, color: '#bd9aff', essential: true });
    playSound('arc', x);
  } else if (ship.hull === 'frost') {
    const radius = state.player.stats.frostRadius;
    for (const enemy of state.run.enemies) {
      if (enemy.entryTimer > 0 || Math.hypot(enemy.x - x, enemy.y - y) > radius) continue;
      if (coverIntersection(x, y, enemy.x - x, enemy.y - y) === Infinity) applyStatus(enemy, 'slow', state.player.stats.frostTime);
    }
    state.run.shockwaves.push({ x, y, radius, age: 0, color: '#80ecff', essential: true });
    playSound('cryo', x);
  } else if (ship.hull === 'pulsar') {
    const count = state.player.stats.pulseCount;
    for (let i = 0; i < count; i++) weapons.pulse.launch(state.player.build, state.player, state.player.angle + i * 2 * Math.PI / count);
    playSound('fire', x);
  } else if (ship.hull === 'phantom') {
    state.run.shockwaves.push({ x, y, radius: 46, age: 0, color: '#c19aff' });
  }
}

function hitAlongDash(x, y, dx, dy) {
  if (!state.player.build.dashDamage || (!dx && !dy)) return;
  for (const enemy of state.run.enemies) {
    if (state.player.dashTargets.has(enemy) || enemy.entryTimer > 0 ||
        projectileIntersection({ x, y, radius: state.player.radius }, enemy, enemy.x, enemy.y, dx, dy) === Infinity ||
        coverIntersection(x, y, enemy.x - x, enemy.y - y) !== Infinity) continue;
    state.player.dashTargets.add(enemy);
    damageEnemy(enemy, state.player.build.dashDamage, enemy.x, enemy.y);
  }
}

function finishDashBlast() {
  const { x, y } = state.player;
  const radius = 72;
  state.run.shockwaves.push({ x, y, radius, age: 0, color: mint, flash: true, essential: true });
  for (const enemy of state.run.enemies) {
    if (Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius &&
        coverIntersection(x, y, enemy.x - x, enemy.y - y) === Infinity) damageEnemy(enemy, 3, enemy.x, enemy.y);
  }
  blastSectorObjects(x, y, radius, 3);
  playSound('explosion', x);
}

function orientToAim() {
  const direction = state.input.keyboardAngle ?? state.input.touchAimAngle;
  const dx = state.input.pointer.x - state.player.x;
  const dy = state.input.pointer.y - state.player.y;
  if (direction !== null) state.player.angle = direction;
  else if (dx || dy) state.player.angle = Math.atan2(dy, dx);
}

function stepSpawns(dt) {
  state.run.nextSpawn -= dt;
  const density = state.run.sectorCondition?.density ?? 1;
  const late = Math.max(0, state.run.level - lateWaveStart);
  const objectiveCap = Math.min(20, 7 + Math.floor(state.run.level / 3)) + Math.floor(8 * late / (late + 16));
  // Pause the queue, preserving the roster and total kill requirement.
  if (state.run.gameMode !== 'campaign' && state.run.gameMode !== 'lab') {
    if (state.run.level === 3 && state.run.enemies.length >= 6) return;
    if (state.run.level === 4 && state.run.enemies.length >= 9) return;
  }
  const waveHasSpawns = state.run.wave.objective
    ? state.run.enemies.length < Math.ceil(objectiveCap * density) : state.run.unspawned > 0;
  if (waveHasSpawns && state.run.nextSpawn <= 0) {
    const interval = spawnEnemy();
    if (!state.run.wave.objective) state.run.unspawned--;
    const tempo = Math.max(0.25, 0.8 - (state.run.level - 1) * 0.055) - 0.09 * late / (late + 20);
    state.run.nextSpawn = tempo * interval * (state.run.sectorCondition?.spawnRate ?? 1);
  }
}

function stepWeapon(dt) {
  const held = Boolean((state.run.gameMode === 'lab' && state.run.labBurst > 0) || state.input.pointer.held || state.input.aimStick.x || state.input.aimStick.y || state.input.keys.has('KeyK'));
  const weapon = weapons[state.player.build.weapon];
  if (state.player.build.dashRing && state.player.motion.dashing && held) {
    state.player.beam.visible = false;
    state.player.shotCooldown -= dt;
    if (state.player.shotCooldown <= 0) {
      for (let i = 0; i < 8; i++) weapons.pulse.launch(state.player.build, state.player, state.player.angle + i * Math.PI / 4);
      state.player.shotCooldown = Math.max(0.18, fireInterval(state.player.build));
      playSound('fire', state.player.x);
    }
    return;
  }
  if (weapon.stepTrigger) {
    state.player.shotCooldown = Math.max(0, state.player.shotCooldown - dt);
    weapon.stepTrigger(dt, held);
    return;
  }
  state.player.shotCooldown -= dt;
  if (held && state.player.shotCooldown <= 0) fire();
}

function stepEnemies(dt) {
  updateFirePatches(dt);
  for (let i = state.run.poisonPools.length - 1; i >= 0; i--) {
    state.run.poisonPools[i].life -= dt;
    if (state.run.poisonPools[i].life <= 0) state.run.poisonPools.splice(i, 1);
  }
  for (const enemy of state.run.enemies) {
    enemy.startX = enemy.x;
    enemy.startY = enemy.y;
    if (enemy.entryTimer > 0) {
      enemy.entryTimer -= dt;
      continue;
    }
    enemy.flash = Math.max(0, (enemy.flash ?? 0) - dt);
    if (state.run.poisonPools.some((pool) => overlaps(enemy, pool) &&
        coverIntersection(pool.x, pool.y, enemy.x - pool.x, enemy.y - pool.y) === Infinity)) {
      applyStatus(enemy, 'poison', 2.1 * state.player.build.statusDuration);
    }
    const speed = updateStatuses(enemy, dt);
    if (enemy.health <= 0 || enemy.stationary) continue;
    if (enemy.elite === 'regenerating' && speed > 0 && state.run.runClock - (enemy.lastDamage ?? 0) > 1.5) {
      enemy.health = Math.min(enemy.maxHealth, enemy.health + dt * 0.9);
    }
    if (enemy.recoilX || enemy.recoilY) {
      moveDrone(enemy, enemy.recoilX * dt, enemy.recoilY * dt);
      const decay = Math.max(0, 1 - dt * 13);
      enemy.recoilX *= decay;
      enemy.recoilY *= decay;
      if (Math.hypot(enemy.recoilX, enemy.recoilY) < 1) enemy.recoilX = enemy.recoilY = 0;
    }
    if (enemy.shieldMode === 'rotating') {
      enemy.shieldAngle = (enemy.shieldAngle + dt * bossShieldSpeed) % (2 * Math.PI);
    }
    if (speed === 0) {
      if (enemy.shieldMode === 'volley' && enemy.vulnerableTime > 0) enemy.vulnerableTime -= dt;
      continue;
    }
    const definition = droneTypes[enemy.type] ?? droneTypes.standard;
    const originalSpeed = enemy.speed;
    enemy.speed *= speed * enemyTerrainSpeed(enemy);
    const target = state.run.mission?.id === 'defend' && enemy.assault ? state.run.mission.target : state.player;
    const updated = definition.update(enemy, target.x - enemy.x, target.y - enemy.y, dt);
    enemy.speed = originalSpeed;
    if (updated === false || !state.run.playing) return false;
  }
  clearDefeatedEnemies();

  return true;
}

function stepBullets(dt) {
  for (let i = state.run.bullets.length - 1; i >= 0; i--) {
    const bullet = state.run.bullets[i];
    recordBulletTrail(bullet, dt);
    bullet.weapon.update?.(bullet, dt);
    const travelTime = Math.min(dt, bullet.range / bullet.speed, bullet.fuse);
    bullet.fuse -= travelTime;
    const moveX = bullet.vx * travelTime;
    const moveY = bullet.vy * travelTime;
    const fraction = travelTime / dt;
    const coverHit = coverIntersection(bullet.x, bullet.y, moveX, moveY, bullet.radius);
    const edge = bullet.weapon.boundaryBounce ? arenaContact(bullet, moveX, moveY) : null;
    const hitsEdge = edge !== null && edge.time < coverHit;
    const wall = hitsEdge ? edge.time : coverHit;
    const barrel = barrelIntersection(bullet, moveX, moveY, wall);
    const limit = barrel?.time ?? wall;
    let extent = Math.min(1, limit);
    const hits = state.run.projectileHits;
    hits.length = 0;
    for (const enemy of state.run.enemies) {
      if (bullet.hitEnemies.has(enemy)) continue;
      const relativeX = moveX - (enemy.x - enemy.startX) * fraction;
      const relativeY = moveY - (enemy.y - enemy.startY) * fraction;
      const time = projectileIntersection(bullet, enemy, enemy.startX, enemy.startY, relativeX, relativeY);
      if (time < limit) hits.push({ enemy, time, relativeX, relativeY });
    }
    if (hits.length > 1) hits.sort((a, b) => a.time - b.time);
    for (const { enemy, time, relativeX, relativeY } of hits) {
      const index = state.run.enemies.indexOf(enemy);
      if (index === -1) continue;
      const x = bullet.x + moveX * time;
      const y = bullet.y + moveY * time;
      if (droneTypes[enemy.type]?.blocks?.(enemy,
        bullet.x - enemy.startX + relativeX * time,
        bullet.y - enemy.startY + relativeY * time,
        dt - time * travelTime)) {
        hitEffect(enemy, 0, x, y, bullet.angle);
        shotFlash(x, y, bullet.angle, bullet.weapon, 'shield');
        bullet.hitsLeft = 0;
        extent = time;
        break;
      }
      shotFlash(x, y, bullet.angle, bullet.weapon, 'impact');
      bullet.weapon.onHit(bullet, enemy, x, y);
      if (enemy.health <= 0) defeatWithChain(index);
      clearDefeatedEnemies();
      if (bullet.hitsLeft === 0) {
        extent = time;
        break;
      }
    }
    let bounced = false;
    if (bullet.hitsLeft > 0) {
      if (barrel) {
        if (!bullet.weapon.explosive) {
          explodeBarrel(barrel.hit);
          clearDefeatedEnemies();
        }
        bullet.hitsLeft = 0;
      } else if (wall !== Infinity) {
        if (!hitsEdge) shotFlash(bullet.x + moveX * wall, bullet.y + moveY * wall,
          bullet.angle, bullet.weapon, 'impact');
        const generatorHit = !hitsEdge && state.run.mission?.id === 'generators' &&
          state.run.mission.generators.some((target) => target.health > 0 &&
            !clearPoint({ x: bullet.x + moveX * wall, y: bullet.y + moveY * wall }, [target], bullet.radius + 0.01));
        bounced = generatorHit ? false : hitsEdge ? bounceAtArena(bullet, moveX, moveY, edge) : ricochet(bullet, wall, moveX, moveY);
        if (!bounced && !hitsEdge && !bullet.weapon.explosive) hitSectorObject(bullet, wall, moveX, moveY);
      }
    }
    if (!bounced) {
      bullet.x += moveX * extent;
      bullet.y += moveY * extent;
    }
    if (state.player.build.fireTrail && (bullet.fireTime -= travelTime) <= 0) {
      leaveFirePatch(bullet.x, bullet.y, Math.atan2(moveY, moveX));
      bullet.fireTime = 0.14;
    }
    bullet.range -= bullet.speed * travelTime * extent;
    if ((!bounced && wall !== Infinity) || bullet.hitsLeft === 0 || bullet.range <= 0.001 || bullet.fuse <= 1e-9 ||
        bullet.x < arenaBounds.left || bullet.x > arenaBounds.right || bullet.y < 0 || bullet.y > height) {
      bullet.weapon.onExpire?.(bullet);
      addRailAfterglow(bullet);
      state.run.bullets.splice(i, 1);
      releaseBullet(bullet);
    }
  }
}

function stepEnemyShots(dt, { startX, startY, dashing }) {
  for (let i = state.run.enemyShots.length - 1; i >= 0; i--) {
    const shot = state.run.enemyShots[i];
    const moveX = shot.vx * dt;
    const moveY = shot.vy * dt;
    const wall = coverIntersection(shot.x, shot.y, moveX, moveY, shot.radius);
    const time = projectileIntersection(shot, state.player, startX, startY,
      moveX - (state.player.x - startX), moveY - (state.player.y - startY));
    const hit = time < wall;
    const reflected = hit && !dashing && state.player.shield > 0 && state.player.build.reflect;
    if (reflected) {
      const angle = Math.atan2(-shot.vy, -shot.vx);
      const bullet = weapons.pulse.launch(state.player.build, state.player, angle);
      bullet.x = shot.x + moveX * time;
      bullet.y = shot.y + moveY * time;
      bullet.damage = Math.max(2, bullet.damage);
      playSound('cryo', state.player.x);
    }
    shot.x += moveX;
    shot.y += moveY;
    if (wall !== Infinity || hit || shot.x < arenaBounds.left || shot.x > arenaBounds.right || shot.y < 0 || shot.y > height) {
      state.run.enemyShots.splice(i, 1);
      enemyShotPool.release(shot);
    }
    if (hit && !reflected && !dashing && state.player.invulnerable <= 0 && !takeHit()) return false;
  }

  return true;
}

function stepObjective(dt, dashing) {
  const collision = state.run.enemies.findIndex((enemy) => overlaps(state.player, enemy));
  if (collision !== -1 && !dashing && state.player.invulnerable <= 0) {
    if (!takeHit()) return;
    if (!droneTypes[state.run.enemies[collision].type]?.persistent && !state.run.enemies[collision].elite) defeatWithChain(collision);
  }
  if (state.run.gameMode === 'lab') return showCombatStatus();
  if (state.run.mission) {
    if (stepMission(dt)) finishLevel();
    showCombatStatus();
  } else if (state.run.wave.objective) {
    if (state.run.wave.objective === 'survive' ||
        Math.hypot(state.player.x - capturePoint.x, state.player.y - capturePoint.y) <= capturePoint.radius) state.run.objectiveTime += dt;
    showCombatStatus();
    if (state.run.objectiveTime >= state.run.objectiveDuration) finishLevel();
  } else {
    if (state.run.unspawned === 0 && state.run.enemies.length === 0) {
      if (state.run.bossPending) spawnBoss();
      else if (state.run.hitStop <= 0) finishLevel();
    }
    showCombatStatus();
  }
}

function ageEffects(dt) {
  for (let i = state.run.wrecks.length - 1; i >= 0; i--) {
    if ((state.run.wrecks[i].age += dt) >= wreckDuration) state.run.wrecks.splice(i, 1);
  }
  for (let i = state.run.particles.length - 1; i >= 0; i--) {
    const particle = state.run.particles[i];
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    const drag = Math.exp(-(particle.smoke ? 1 : particle.debris ? 2 : 3.2) * dt);
    particle.vx *= drag;
    particle.vy *= drag;
    particle.life -= dt;
    if (particle.life <= 0) {
      state.run.particles.splice(i, 1);
      particlePool.release(particle);
    }
  }
  for (let i = state.run.shockwaves.length - 1; i >= 0; i--) {
    state.run.shockwaves[i].age += dt;
    if (state.run.shockwaves[i].age >= shockwaveDuration) state.run.shockwaves.splice(i, 1);
  }
  for (const effects of [state.run.trails, state.run.portals, state.run.arcs, state.run.damageLabels, state.run.railFlashes, state.run.shotFlashes]) {
    for (let i = effects.length - 1; i >= 0; i--) {
      effects[i].life -= dt;
      if (effects[i].life <= 0) effects.splice(i, 1);
    }
  }
  state.run.damageFlash = Math.max(0, state.run.damageFlash - dt);
}

export { fire, update, orientToAim, stepObjective, ageEffects };
