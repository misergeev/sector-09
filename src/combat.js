'use strict';

const dashTargets = new Set();
const poisonPools = [];
const playerMotion = { startX: 0, startY: 0, dashing: false };

function fire() {
  const weapon = weapons[build.weapon];
  if (weapon.stepTrigger) return;
  weapon.fire(build, player);
  shotCooldown = fireInterval(build);
  playSound(weapon.sound, player.x);
}

function launchBullet(angle) {
  return weapons[build.weapon].launch(build, player, angle);
}

function projectileIntersection(projectile, target, x, y, dx, dy) {
  const offsetX = projectile.x - x;
  const offsetY = projectile.y - y;
  const radius = projectile.radius + target.radius;
  const distance = offsetX ** 2 + offsetY ** 2 - radius ** 2;
  if (distance <= 0) return 0;
  const approach = offsetX * dx + offsetY * dy;
  if (approach >= 0) return Infinity;
  const speedSquared = dx ** 2 + dy ** 2;
  const discriminant = approach ** 2 - speedSquared * distance;
  if (discriminant < 0) return Infinity;
  const time = distance / (-approach + Math.sqrt(discriminant));
  return time <= 1 ? time : Infinity;
}

// Fraction of the segment travelled before entering the first wall.
function coverIntersection(x, y, dx, dy, padding = 0) {
  let first = Infinity;
  for (const wall of cover) {
    const left = wall.x - padding;
    const right = wall.x + wall.width + padding;
    const top = wall.y - padding;
    const bottom = wall.y + wall.height + padding;
    let enter = 0;
    let exit = 1;
    if (dx === 0) {
      if (x < left || x > right) continue;
    } else {
      const x1 = (left - x) / dx;
      const x2 = (right - x) / dx;
      enter = Math.max(enter, Math.min(x1, x2));
      exit = Math.min(exit, Math.max(x1, x2));
    }
    if (dy === 0) {
      if (y < top || y > bottom) continue;
    } else {
      const y1 = (top - y) / dy;
      const y2 = (bottom - y) / dy;
      enter = Math.max(enter, Math.min(y1, y2));
      exit = Math.min(exit, Math.max(y1, y2));
    }
    if (enter <= exit) first = Math.min(first, enter);
    if (first === 0) break;
  }
  return first;
}

function updateHazards(dt, dashing) {
  for (let i = mines.length - 1; i >= 0; i--) {
    const mine = mines[i];
    mine.time -= dt;
    if (mine.time > 0) continue;
    mines.splice(i, 1);
    shockwaves.push({ x: mine.x, y: mine.y, age: 0, radius: mineRadius, color: droneTypes.miner.color, flash: true, essential: true });
    playSound('explosion', mine.x);
    if (!dashing && invulnerable <= 0 && overlaps(player, { ...mine, radius: mineRadius }) &&
        coverIntersection(mine.x, mine.y, player.x - mine.x, player.y - mine.y) === Infinity &&
        !takeHit()) return false;
  }
  for (let i = beams.length - 1; i >= 0; i--) {
    const beam = beams[i];
    const lengthSquared = beam.dx ** 2 + beam.dy ** 2;
    if (!dashing && !beam.hit && lengthSquared > 0 && invulnerable <= 0) {
      const x = player.x - beam.x;
      const y = player.y - beam.y;
      const along = Math.max(0, Math.min(1, (x * beam.dx + y * beam.dy) / lengthSquared));
      if (Math.hypot(x - along * beam.dx, y - along * beam.dy) <= player.radius + laserWidth / 2 &&
          coverIntersection(beam.x, beam.y, x, y) === Infinity) {
        beam.hit = true;
        if (!takeHit()) return false;
      }
    }
    beam.life -= dt;
    if (beam.life <= 0) beams.splice(i, 1);
  }
  return true;
}

function takeHit() {
  if (effectsActive()) damageFlash = 0.23;
  shakeScreen(5);
  playSound('hit', player.x);
  if (shield === 0) {
    endRound();
    return false;
  }
  shield--;
  combo = comboTime = 0;
  invulnerable = build.phase;
  showScores();
  return true;
}

function clearDefeatedEnemies() {
  let index;
  while ((index = enemies.findIndex((enemy) => enemy.health <= 0)) !== -1) defeatWithChain(index);
}

function defeatEnemy(enemy) {
  enemy.health = 0;
  if (build.poisonPools) {
    if (poisonPools.length >= 30) poisonPools.shift();
    poisonPools.push({ x: enemy.x, y: enemy.y, life: 3, radius: 48 });
  }
  score++;
  combo++;
  comboTime = 2.6;
  if (combo % 5 === 0) dashCooldown = Math.max(0, dashCooldown - 0.6);
  if (combo >= 10) unlockAchievement('combo10');
  if (build.recharge && ++build.killsSinceCharge === 8) {
    shield = Math.min(maxShield, shield + 1);
    build.killsSinceCharge = 0;
  }
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('sector-09-best', String(best));
    } catch {
      // Keep the record in memory when storage is unavailable.
    }
  }
  spawnParticles(enemy.x, enemy.y, enemy.color ?? coral, enemy.type === 'boss' ? 45 : 12);
  spawnParticles(enemy.x, enemy.y, enemy.color ?? coral, enemy.type === 'boss' ? 16 : 4, undefined, true);
  shockwaves.push({ x: enemy.x, y: enemy.y, age: 0, radius: enemy.radius * 1.8, color: enemy.color ?? coral });
}

function defeatWithChain(index) {
  const defeated = enemies.splice(index, 1);
  playSound('explosion', defeated[0].x);
  for (let i = 0; i < defeated.length; i++) {
    const enemy = defeated[i];
    defeatEnemy(enemy);
    if (enemy.type === 'boss') {
      unlockAchievement('boss');
      drainPool(enemyShots, enemyShotPool.release);
      if (effectsActive()) hitStop = 0.1;
      shockwaves.push({ x: enemy.x, y: enemy.y, age: 0, radius: 120, color: bossColor, flash: true });
      shakeScreen(9);
    }
    if (build.blastArc) chainLightning(enemy, 128);
    if (build.blast === 0) continue;

    shockwaves.push({ x: enemy.x, y: enemy.y, age: -Math.min(i * 0.04, 0.2),
      radius: build.blast, color: enemy.color ?? coral });
    for (let j = enemies.length - 1; j >= 0; j--) {
      const nearby = enemies[j];
      if (nearby.type !== 'boss' && Math.hypot(nearby.x - enemy.x, nearby.y - enemy.y) <= build.blast) {
        if (nearby.elite && nearby.health > 0) damageEnemy(nearby, 3, nearby.x, nearby.y);
        if (!nearby.elite || nearby.health <= 0) defeated.push(enemies.splice(j, 1)[0]);
      }
    }
  }
  showScores();
}

function update(dt) {
  waveTime += dt;
  runClock += dt;
  if (gameMode === 'timed' && runClock >= 300) {
    endRound(true);
    return;
  }
  empCooldown = Math.max(0, empCooldown - dt);
  comboTime = Math.max(0, comboTime - dt);
  if (comboTime === 0) combo = 0;
  const movement = stepPlayer(dt);
  stepSpawns(dt);
  stepWeapon(dt);
  if (!stepEnemies(dt)) return;
  stepBullets(dt);
  if (!stepEnemyShots(dt, movement)) return;
  if (!activeSector.onUpdate(dt, movement.dashing) || !updateHazards(dt, movement.dashing)) return;
  ageEffects(dt);
  stepObjective(dt, movement.dashing);
}

function stepPlayer(dt) {
  dashCooldown = Math.max(0, dashCooldown - dt);
  invulnerable -= dt;
  const { x: dx, y: dy } = movementDirection();
  const terrain = getSectorMotion(dt);
  const step = terrain.speed * build.speed * build.waveSpeed / Math.max(1, Math.hypot(dx, dy));
  const dashStep = Math.min(dashTime, dt);
  const dashDistance = dashSpeed * build.dashRange * dashStep;
  const moveX = dx * step * (dt - dashStep) + (dashDirection?.x ?? 0) * dashDistance + terrain.dx;
  const moveY = dy * step * (dt - dashStep) + (dashDirection?.y ?? 0) * dashDistance + terrain.dy;
  const margin = 30;
  const playerStartX = player.x;
  const playerStartY = player.y;
  const nextX = clampArenaX(player.x + moveX, margin);
  const nextY = Math.max(margin, Math.min(height - margin, player.y + moveY));
  if (coverIntersection(player.x, player.y, nextX - player.x, 0, player.radius) === Infinity) {
    player.x = nextX;
    if (dashStep > 0) hitAlongDash(playerStartX, playerStartY, player.x - playerStartX, 0);
  }
  if (coverIntersection(player.x, player.y, 0, nextY - player.y, player.radius) === Infinity) {
    player.y = nextY;
    if (dashStep > 0) hitAlongDash(player.x, playerStartY, 0, player.y - playerStartY);
  }
  const turn = Number(keys.has('KeyL')) - Number(keys.has('KeyJ'));
  if (turn) keyboardAngle = (keyboardAngle ?? player.angle) + turn * dt * 3.4 * settings.aim;
  orientToAim();

  dashTime -= dashStep;
  if (dashStep > 0 && dashTime === 0) {
    if (build.dashBlast) finishDashBlast();
    dashTargets.clear();
  }
  trailTimer -= dt;
  if (effectsActive() && trailTimer <= 0 && (player.x !== playerStartX || player.y !== playerStartY)) {
    const distance = Math.hypot(player.x - playerStartX, player.y - playerStartY);
    const scale = (dashStep > 0 ? 6 : 8) / distance;
    trails.push({ x: playerStartX - (player.x - playerStartX) * scale,
      y: playerStartY - (player.y - playerStartY) * scale, life: 0.22, dash: dashStep > 0 });
    trailTimer = 0.025;
  }

  playerMotion.startX = playerStartX;
  playerMotion.startY = playerStartY;
  playerMotion.dashing = dashStep > 0;
  return playerMotion;
}

function hitAlongDash(x, y, dx, dy) {
  if (!build.dashDamage || (!dx && !dy)) return;
  for (const enemy of enemies) {
    if (dashTargets.has(enemy) || enemy.entryTimer > 0 ||
        projectileIntersection({ x, y, radius: player.radius }, enemy, enemy.x, enemy.y, dx, dy) === Infinity ||
        coverIntersection(x, y, enemy.x - x, enemy.y - y) !== Infinity) continue;
    dashTargets.add(enemy);
    damageEnemy(enemy, build.dashDamage, enemy.x, enemy.y);
  }
}

function finishDashBlast() {
  const { x, y } = player;
  const radius = 72;
  shockwaves.push({ x, y, radius, age: 0, color: mint, flash: true, essential: true });
  for (const enemy of enemies) {
    if (Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius &&
        coverIntersection(x, y, enemy.x - x, enemy.y - y) === Infinity) damageEnemy(enemy, 3, enemy.x, enemy.y);
  }
  blastSectorObjects(x, y, radius, 3);
  playSound('explosion', x);
}

function orientToAim() {
  const direction = keyboardAngle ?? touchAimAngle;
  const dx = pointer.x - player.x;
  const dy = pointer.y - player.y;
  if (direction !== null) player.angle = direction;
  else if (dx || dy) player.angle = Math.atan2(dy, dx);
}

function stepSpawns(dt) {
  nextSpawn -= dt;
  const density = sectorCondition?.density ?? 1;
  const late = Math.max(0, level - lateWaveStart);
  const objectiveCap = Math.min(20, 7 + Math.floor(level / 3)) + Math.floor(8 * late / (late + 16));
  const waveHasSpawns = wave.objective
    ? enemies.length < Math.ceil(objectiveCap * density) : unspawned > 0;
  if (waveHasSpawns && nextSpawn <= 0) {
    const interval = spawnEnemy();
    if (!wave.objective) unspawned--;
    const tempo = Math.max(0.25, 0.8 - (level - 1) * 0.055) - 0.09 * late / (late + 20);
    nextSpawn = tempo * interval * (sectorCondition?.spawnRate ?? 1);
  }
}

function stepWeapon(dt) {
  const held = Boolean(pointer.held || aimStick.x || aimStick.y || keys.has('KeyK'));
  const weapon = weapons[build.weapon];
  if (build.dashRing && playerMotion.dashing && held) {
    playerBeam.visible = false;
    shotCooldown -= dt;
    if (shotCooldown <= 0) {
      for (let i = 0; i < 8; i++) weapons.pulse.launch(build, player, player.angle + i * Math.PI / 4);
      shotCooldown = Math.max(0.18, fireInterval(build));
      playSound('fire', player.x);
    }
    return;
  }
  if (weapon.stepTrigger) {
    shotCooldown = Math.max(0, shotCooldown - dt);
    weapon.stepTrigger(dt, held);
    return;
  }
  shotCooldown -= dt;
  if (held && shotCooldown <= 0) fire();
}

function stepEnemies(dt) {
  updateFirePatches(dt);
  for (let i = poisonPools.length - 1; i >= 0; i--) {
    poisonPools[i].life -= dt;
    if (poisonPools[i].life <= 0) poisonPools.splice(i, 1);
  }
  for (const enemy of enemies) {
    enemy.startX = enemy.x;
    enemy.startY = enemy.y;
    if (enemy.entryTimer > 0) {
      enemy.entryTimer -= dt;
      continue;
    }
    enemy.flash = Math.max(0, (enemy.flash ?? 0) - dt);
    if (poisonPools.some((pool) => overlaps(enemy, pool) &&
        coverIntersection(pool.x, pool.y, enemy.x - pool.x, enemy.y - pool.y) === Infinity)) {
      applyStatus(enemy, 'poison', 2.1 * build.statusDuration);
    }
    const speed = updateStatuses(enemy, dt);
    if (enemy.health <= 0) continue;
    if (enemy.elite === 'regenerating' && speed > 0 && runClock - (enemy.lastDamage ?? 0) > 1.5) {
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
    const target = mission?.id === 'defend' && enemy.assault ? mission.target : player;
    const updated = definition.update(enemy, target.x - enemy.x, target.y - enemy.y, dt);
    enemy.speed = originalSpeed;
    if (updated === false || !playing) return false;
  }
  clearDefeatedEnemies();

  return true;
}

function stepBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i];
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
    const hits = projectileHits;
    hits.length = 0;
    for (const enemy of enemies) {
      if (bullet.hitEnemies.has(enemy)) continue;
      const relativeX = moveX - (enemy.x - enemy.startX) * fraction;
      const relativeY = moveY - (enemy.y - enemy.startY) * fraction;
      const time = projectileIntersection(bullet, enemy, enemy.startX, enemy.startY, relativeX, relativeY);
      if (time < limit) hits.push({ enemy, time, relativeX, relativeY });
    }
    if (hits.length > 1) hits.sort((a, b) => a.time - b.time);
    for (const { enemy, time, relativeX, relativeY } of hits) {
      const index = enemies.indexOf(enemy);
      if (index === -1) continue;
      const x = bullet.x + moveX * time;
      const y = bullet.y + moveY * time;
      if (droneTypes[enemy.type]?.blocks?.(enemy,
        bullet.x - enemy.startX + relativeX * time,
        bullet.y - enemy.startY + relativeY * time,
        dt - time * travelTime)) {
        hitEffect(enemy, 0, x, y, bullet.angle);
        bullet.hitsLeft = 0;
        extent = time;
        break;
      }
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
        const generatorHit = !hitsEdge && mission?.id === 'generators' &&
          mission.generators.some((target) => target.health > 0 &&
            !clearPoint({ x: bullet.x + moveX * wall, y: bullet.y + moveY * wall }, [target], bullet.radius + 0.01));
        bounced = generatorHit ? false : hitsEdge ? bounceAtArena(bullet, moveX, moveY, edge) : ricochet(bullet, wall, moveX, moveY);
        if (!bounced && !hitsEdge && !bullet.weapon.explosive) hitSectorObject(bullet, wall, moveX, moveY);
      }
    }
    if (!bounced) {
      bullet.x += moveX * extent;
      bullet.y += moveY * extent;
    }
    if (build.fireTrail && (bullet.fireTime -= travelTime) <= 0) {
      leaveFirePatch(bullet.x, bullet.y, Math.atan2(moveY, moveX));
      bullet.fireTime = 0.14;
    }
    bullet.range -= bullet.speed * travelTime * extent;
    if ((!bounced && wall !== Infinity) || bullet.hitsLeft === 0 || bullet.range <= 0.001 || bullet.fuse <= 1e-9 ||
        bullet.x < arenaBounds.left || bullet.x > arenaBounds.right || bullet.y < 0 || bullet.y > height) {
      bullet.weapon.onExpire?.(bullet);
      addRailAfterglow(bullet);
      bullets.splice(i, 1);
      releaseBullet(bullet);
    }
  }
}

function stepEnemyShots(dt, { startX, startY, dashing }) {
  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const shot = enemyShots[i];
    const moveX = shot.vx * dt;
    const moveY = shot.vy * dt;
    const wall = coverIntersection(shot.x, shot.y, moveX, moveY, shot.radius);
    const time = projectileIntersection(shot, player, startX, startY,
      moveX - (player.x - startX), moveY - (player.y - startY));
    const hit = time < wall;
    const reflected = hit && !dashing && shield > 0 && build.reflect;
    if (reflected) {
      const angle = Math.atan2(-shot.vy, -shot.vx);
      const bullet = weapons.pulse.launch(build, player, angle);
      bullet.x = shot.x + moveX * time;
      bullet.y = shot.y + moveY * time;
      bullet.damage = Math.max(2, bullet.damage);
      playSound('cryo', player.x);
    }
    shot.x += moveX;
    shot.y += moveY;
    if (wall !== Infinity || hit || shot.x < arenaBounds.left || shot.x > arenaBounds.right || shot.y < 0 || shot.y > height) {
      enemyShots.splice(i, 1);
      enemyShotPool.release(shot);
    }
    if (hit && !reflected && !dashing && invulnerable <= 0 && !takeHit()) return false;
  }

  return true;
}

function stepObjective(dt, dashing) {
  const collision = enemies.findIndex((enemy) => overlaps(player, enemy));
  if (collision !== -1 && !dashing && invulnerable <= 0) {
    if (!takeHit()) return;
    if (!droneTypes[enemies[collision].type]?.persistent && !enemies[collision].elite) defeatWithChain(collision);
  }
  if (mission) {
    if (stepMission(dt)) finishLevel();
    showCombatStatus();
  } else if (wave.objective) {
    if (wave.objective === 'survive' ||
        Math.hypot(player.x - capturePoint.x, player.y - capturePoint.y) <= capturePoint.radius) objectiveTime += dt;
    showCombatStatus();
    if (objectiveTime >= objectiveDuration) finishLevel();
  } else {
    if (unspawned === 0 && enemies.length === 0) {
      if (bossPending) spawnBoss();
      else if (hitStop <= 0) finishLevel();
    }
    showCombatStatus();
  }
}

function ageEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
    if (particle.life <= 0) {
      particles.splice(i, 1);
      particlePool.release(particle);
    }
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    shockwaves[i].age += dt;
    if (shockwaves[i].age >= shockwaveDuration) shockwaves.splice(i, 1);
  }
  for (const effects of [trails, portals, arcs, damageLabels, railFlashes]) {
    for (let i = effects.length - 1; i >= 0; i--) {
      effects[i].life -= dt;
      if (effects[i].life <= 0) effects.splice(i, 1);
    }
  }
  damageFlash = Math.max(0, damageFlash - dt);
}

