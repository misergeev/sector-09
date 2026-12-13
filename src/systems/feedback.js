import { state } from '../state.js';
import { reducedMotion } from '../dom.js';
import { particlePool } from '../core/pools.js';
import { coral } from '../config.js';

const maxParticles = 320;
const shakeDuration = 0.14;

function shakeScreen(strength) {
  if (!effectsActive()) return;
  state.run.shakeStrength = Math.max(state.run.shakeTime > 0 ? state.run.shakeStrength * state.run.shakeTime / shakeDuration : 0, strength);
  state.run.shakeTime = shakeDuration;
}

function effectsActive() {
  return state.settings.effects && !reducedMotion?.matches;
}

function spawnParticles(x, y, color, count, angle, smoke = false, explosion = false) {
  if (!effectsActive()) return;
  for (let i = 0; i < count && state.run.particles.length < maxParticles; i++) {
    const heading = angle === undefined ? Math.random() * Math.PI * 2 : angle + (Math.random() - 0.5) * 2.4;
    const debris = explosion && i % 4 === 1;
    const speed = smoke ? 28 + Math.random() * 50 : debris ? 80 + Math.random() * 100 : 95 + Math.random() * 240;
    const life = smoke ? 0.5 + Math.random() * 0.4 : debris ? 0.62 : 0.15 + Math.random() * 0.29;
    state.run.particles.push(Object.assign(particlePool.acquire(), {
      x, y, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, life, duration: life,
      size: smoke ? 13 + Math.random() * 22 : 2 + Math.random() * 5,
      color: smoke ? '#8b9098' : i % 4 === 0 ? '#fff2dd' : color,
      angle: heading, spin: (Math.random() - 0.5) * 14, smoke, debris
    }));
  }
}

function hitEffect(enemy, amount, x, y, angle) {
  spawnParticles(x, y, enemy.color ?? coral, amount ? 4 : 7, angle === undefined ? undefined : angle + Math.PI);
  if (state.settings.damageNumbers && amount > 0 && state.run.damageLabels.length < 72) {
    state.run.damageLabels.push({ x, y: y - 10, value: amount, color: enemy.color ?? '#fff2dd', life: 0.6 });
  }
}

export { maxParticles, shakeDuration, shakeScreen, effectsActive, spawnParticles, hitEffect };
