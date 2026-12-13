import { state } from '../state.js';
import { effectsActive, shakeScreen, spawnParticles } from './feedback.js';
import { playSound } from '../audio.js';
import { applyPlayerHit } from './damage.js';
import { breakHull } from '../hull-effects.js';
import { mint } from '../config.js';
import { finishRun } from './finish-run.js';
import { showScores } from '../ui/hud.js';

function takeHit() {
  if (state.run.mission?.id === 'evade') state.run.mission.seconds = 0;
  if (effectsActive()) state.run.damageFlash = 0.23;
  shakeScreen(5);
  playSound('hit', state.player.x);
  const outcome = applyPlayerHit(state.player, state.run);
  if (outcome === 'revived') {
    state.run.shockwaves.push({ x: state.player.x, y: state.player.y, radius: 96, age: 0, color: '#ffac50', flash: true, essential: true });
  }
  if (outcome === 'destroyed') {
    breakHull(state.player);
    if (effectsActive()) {
      spawnParticles(state.player.x, state.player.y, mint, 24, undefined, false, true);
      state.run.shockwaves.push({ x: state.player.x, y: state.player.y, age: 0, radius: 48, color: mint, explosion: true });
    }
    finishRun();
    return false;
  }
  showScores();
  return true;
}

export { takeHit };
