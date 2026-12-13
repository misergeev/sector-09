import { state } from '../state.js';
import { coverIntersection } from './cover.js';
import { damageEnemy, applyStatus, moduleBearing } from '../enemies.js';
import { breakHull } from '../hull-effects.js';
import { atNode } from '../secret-missions.js';
import { unlockAchievement } from '../progression.js';
import { maxShield } from '../rules.js';
import { writeSave } from '../services/saves.js';
import { coral, bossColor } from '../config.js';
import { spawnParticles, effectsActive, shakeScreen } from './feedback.js';
import { playSound } from '../audio.js';
import { stopRadio } from '../radio.js';
import { drainPool, enemyShotPool } from '../core/pools.js';
import { showScores } from '../ui/hud.js';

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

function clearDefeatedEnemies() {
  let index;
  while ((index = state.run.enemies.findIndex((enemy) => enemy.health <= 0)) !== -1) defeatWithChain(index);
}

function defeatEnemy(enemy) {
  breakHull(enemy);
  enemy.health = 0;
  if (state.player.build.poisonPools) {
    if (state.run.poisonPools.length >= 30) state.run.poisonPools.shift();
    state.run.poisonPools.push({ x: enemy.x, y: enemy.y, life: 3, radius: 48 });
  }
  state.run.score++;
  state.run.combo++;
  const task = state.run.mission;
  if (task?.id === 'beacon' && atNode(state.player, task.nodes[0])) task.progress++;
  state.run.comboTime = 2.6;
  if (state.run.combo % 5 === 0) state.player.dashCooldown = Math.max(0, state.player.dashCooldown - 0.6);
  if (state.run.combo >= 10) unlockAchievement('combo10');
  if (state.player.build.recharge && ++state.player.build.killsSinceCharge === 8) {
    state.player.shield = Math.min(maxShield, state.player.shield + 1);
    state.player.build.killsSinceCharge = 0;
  }
  if (state.run.gameMode !== 'lab' && state.run.score > state.run.best) {
    state.run.best = state.run.score;
    writeSave('sector-09-best', state.run.best);
  }
  const boss = enemy.type === 'boss';
  const color = enemy.color ?? coral;
  spawnParticles(enemy.x, enemy.y, color, boss ? 45 : 15, undefined, false, true);
  spawnParticles(enemy.x, enemy.y, color, boss ? 16 : 5, undefined, true);
  state.run.shockwaves.push({ x: enemy.x, y: enemy.y, age: 0, radius: enemy.radius * 1.8, color, explosion: true });
}

function defeatWithChain(index) {
  const defeated = state.run.enemies.splice(index, 1);
  playSound('explosion', defeated[0].x);
  for (let i = 0; i < defeated.length; i++) {
    const enemy = defeated[i];
    defeatEnemy(enemy);
    if (enemy.type === 'boss') {
      unlockAchievement('boss');
      stopRadio();
      drainPool(state.run.enemyShots, enemyShotPool.release);
      if (effectsActive()) state.run.hitStop = 0.1;
      const accent = enemy.variant?.trim ?? bossColor;
      if (effectsActive()) state.run.collapse = { x: enemy.x, y: enemy.y, radius: enemy.radius, color: accent, time: 0 };
      state.run.shockwaves.push({ x: enemy.x, y: enemy.y, age: 0, radius: enemy.radius * 3.2, color: accent, flash: true });
      if (effectsActive()) {
        for (const part of enemy.modules ?? []) {
          if (!part.hp) continue;
          const angle = enemy.angle + part.side * moduleBearing;
          spawnParticles(enemy.x + Math.cos(angle) * enemy.radius * 0.8,
            enemy.y + Math.sin(angle) * enemy.radius * 0.8, accent, 15, angle, false, true);
        }
        const bursts = enemy.variant?.flagship ? 9 : 5;
        for (let j = 0; j < bursts; j++) {
          const angle = enemy.angle + j * 2.4;
          const distance = enemy.radius * (0.6 + j / bursts);
          state.run.shockwaves.push({ x: enemy.x + Math.cos(angle) * distance,
            y: enemy.y + Math.sin(angle) * distance, age: -0.045 * (j + 1),
            radius: enemy.radius + 4 + j * 4, color: accent, explosion: true });
        }
      }
      shakeScreen(9);
    }
    if (state.player.build.blastArc) chainLightning(enemy, 128);
    if (state.player.build.blast === 0) continue;

    state.run.shockwaves.push({ x: enemy.x, y: enemy.y, age: -Math.min(i * 0.04, 0.2),
      radius: state.player.build.blast, color: enemy.color ?? coral });
    for (let j = state.run.enemies.length - 1; j >= 0; j--) {
      const nearby = state.run.enemies[j];
      if (nearby.type !== 'boss' && Math.hypot(nearby.x - enemy.x, nearby.y - enemy.y) <= state.player.build.blast) {
        if (nearby.elite && nearby.health > 0) damageEnemy(nearby, 3, nearby.x, nearby.y);
        if (!nearby.elite || nearby.health <= 0) defeated.push(state.run.enemies.splice(j, 1)[0]);
      }
    }
  }
  showScores();
}

export { chainLightning, clearDefeatedEnemies, defeatWithChain };
