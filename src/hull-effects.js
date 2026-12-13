import { effectsActive, maxParticles } from './systems/feedback.js';
import { ctx } from './dom.js';
import { glowSprite } from './rendering/sprites.js';
import { state } from './state.js';
import { particlePool } from './core/pools.js';
import { gameArt, shipCells, shipCellSize, shipArtSize } from './art.js';
import { paintedHull, shipArtwork } from './player-ships.js';

const wreckDuration = 0.62;

function enemySpriteSize(enemy) {
  return enemy.type === 'boss' ? 34 : 43;
}

function recordHullHit(enemy, x, y) {
  if (!effectsActive() || !Number.isFinite(x + y + enemy.angle)) return;
  // Store the hit in the same local coordinates used by drawEnemy.
  const angle = Math.atan2(y - enemy.y, x - enemy.x) - enemy.angle;
  const distance = Math.min(9, Math.hypot(x - enemy.x, y - enemy.y) * 14 / enemy.radius);
  const marks = enemy.burns ??= [];
  if (marks.length >= 3) marks.shift();
  marks.push({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance });
}

function drawHullFault(x, y, strength) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= strength;
  ctx.drawImage(glowSprite('#100d12'), -6, -6, 12, 12);
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.5 + 0.5 * Math.sin(state.run.runClock * 16 + x);
  ctx.globalAlpha *= 0.54 + 0.46 * pulse;
  ctx.drawImage(glowSprite('#ff5e13'), -5, -5, 10, 10);
  ctx.fillStyle = '#ffcb65';
  ctx.fillRect(-1.6, -0.75, 3.2, 1.5);
  if (pulse > 0.76) {
    ctx.strokeStyle = '#ffae58';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(-2, i);
      ctx.lineTo(-3 - pulse * (5 + i * 2), i * 5 + Math.sin(state.run.runClock * 38));
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawHullHits(enemy) {
  const damage = 1 - enemy.health / enemy.maxHealth;
  if (!(damage > 0)) return;
  const marks = enemy.burns;
  if (!marks?.length) {
    drawHullFault(-6, 3, damage);
    return;
  }
  for (let i = 0; i < marks.length; i++) {
    const strength = Math.min(1, damage * 3 - i);
    if (strength <= 0) break;
    const hit = marks[marks.length - 1 - i];
    drawHullFault(hit.x, hit.y, strength);
  }
}

function emitHullSmoke() {
  if (!state.player.shield) emitSmokeAt(state.player, -14, 6, 0.14);
  for (const enemy of state.run.enemies) {
    if (enemy.health >= enemy.maxHealth) enemy.burns = undefined;
    if (!(enemy.health > 0 && enemy.health <= enemy.maxHealth * 0.5)) continue;
    const hit = enemy.burns?.at(-1);
    const scale = enemy.radius / 14;
    emitSmokeAt(enemy, (hit?.x ?? -6) * scale, (hit?.y ?? 3) * scale,
      enemy.health <= enemy.maxHealth * 0.25 ? 0.09 : 0.18);
  }
}

function emitSmokeAt(ship, x, y, interval) {
  // Reserve most of the particle pool for impacts and explosions.
  if (state.run.runClock < ship.nextSmoke || state.run.particles.length >= maxParticles / 3) return;
  ship.nextSmoke = state.run.runClock + interval;
  const c = Math.cos(ship.angle), s = Math.sin(ship.angle);
  const drift = Math.sin(state.run.runClock * 19 + ship.x) * 22;
  state.run.particles.push(Object.assign(particlePool.acquire(), {
    x: ship.x + x * c - y * s, y: ship.y + x * s + y * c,
    vx: -68 * c - drift * s, vy: -68 * s + drift * c,
    smoke: true, debris: false, size: 15, duration: 0.52, life: 0.52
  }));
}

function breakHull(ship) {
  if (!effectsActive() || !gameArt.ships) return;
  const pilot = ship === state.player;
  const cell = shipCells[pilot ? 'player' : ship.type];
  if (cell === undefined) return;
  if (state.run.wrecks.length >= 12) state.run.wrecks.shift();
  const angle = ship.angle;
  const painted = pilot && ship.ship && paintedHull(ship.ship);
  const custom = painted || (pilot && ship.ship && (gameArt.fleet || ship.ship.hull !== 'scout'));
  const atlas = custom ? (painted || shipArtwork(ship.ship)).sprite : gameArt.ships;
  const offset = pilot && !custom ? -4.5 : 0;
  const size = pilot ? 61 : enemySpriteSize(ship) * ship.radius / 14;
  state.run.wrecks.push({ cell, atlas, age: 0, angle, boss: ship.type === 'boss', size: custom ? 68 : size * shipCellSize / shipArtSize,
    x: ship.x + offset * Math.cos(angle), y: ship.y + offset * Math.sin(angle) });
}

function drawWrecks() {
  const half = shipCellSize / 2;
  for (const wreck of state.run.wrecks) {
    const t = wreck.age / wreckDuration;
    const spread = wreck.size * 0.25 + (1 - (1 - t) ** 3) * (wreck.boss ? 84 : 36);
    const size = wreck.size * (1 - 0.6 * t) / 2;
    ctx.save();
    ctx.translate(wreck.x, wreck.y);
    ctx.rotate(wreck.angle);
    ctx.globalAlpha = (1 - t) ** 1.4;
    for (let i = 0; i < 4; i++) {
      const col = i % 2, row = i >> 1;
      ctx.save();
      ctx.translate((2 * col - 1) * spread, (2 * row - 1) * spread);
      ctx.rotate(t * (col === row ? 3 : -4));
      ctx.drawImage(wreck.atlas, (wreck.cell % 4) * shipCellSize + col * half,
        Math.floor(wreck.cell / 4) * shipCellSize + row * half, half, half,
        -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.restore();
  }
}

export { wreckDuration, enemySpriteSize, recordHullHit, drawHullFault, drawHullHits, emitHullSmoke, breakHull, drawWrecks };
