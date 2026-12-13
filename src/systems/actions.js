import { skipArrival } from '../core/arrival.js';
import { state } from '../state.js';
import { interrupt, settingsDialog } from '../dom.js';
import { shakeScreen } from './feedback.js';
import { enemyShotPool } from '../core/pools.js';
import { applyStatus, damageEnemy } from '../enemies.js';
import { clearDefeatedEnemies } from './defeat.js';
import { playSound } from '../audio.js';
import { activateDash } from './movement.js';
import { movementDirection } from '../core/input.js';
import { dashDuration } from '../config.js';
import { showCombatStatus } from '../ui/hud.js';

function useEmp() {
  if (skipArrival()) return;
  if (!state.run.playing || interrupt.open || settingsDialog.open || (state.run.level <= 5 && state.run.gameMode !== 'lab') || state.player.empCooldown > 0) return;
  state.player.empCooldown = state.player.build.empRecharge;
  const radius = state.player.build.empRadius;
  shakeScreen(5);
  state.run.shockwaves.push({ x: state.player.x, y: state.player.y, radius, age: 0, color: '#b5edff', flash: true, essential: true });
  for (let i = state.run.enemyShots.length - 1; i >= 0; i--) {
    const shot = state.run.enemyShots[i];
    if (Math.hypot(shot.x - state.player.x, shot.y - state.player.y) > radius) continue;
    state.run.enemyShots.splice(i, 1);
    enemyShotPool.release(shot);
  }
  for (const enemy of state.run.enemies) {
    if (Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) > radius) continue;
    applyStatus(enemy, 'stun', state.player.build.empStun);
    if (state.player.build.empDamage) damageEnemy(enemy, state.player.build.empDamage, enemy.x, enemy.y);
  }
  clearDefeatedEnemies();
  playSound('arc', state.player.x);
}

function startDash() {
  if (skipArrival()) return;
  if (!state.run.playing || interrupt.open) return;
  if (!activateDash(state.player, movementDirection(), dashDuration)) return;
  playSound('dash', state.player.x);
  showCombatStatus();
}

export { startDash, useEmp };
