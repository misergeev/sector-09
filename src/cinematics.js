import { effectsActive } from './systems/feedback.js';
import { state } from './state.js';
import { playSound } from './audio.js';
import { arrivalDuration, collapseDuration } from './core/arrival.js';
import { ageEffects, stepObjective } from './combat.js';

// Real time drives the camera and time scale. Simulation clocks only see combat time.
function cinematicStep(dt) {
  if (!effectsActive()) {
    state.run.arrival = state.run.collapse = null;
    return dt;
  }
  if (state.run.arrival) {
    const jumping = state.run.arrival.time < 0;
    state.run.arrival.time += dt;
    if (jumping && state.run.arrival.time >= 0) playSound('arrival');
    if (state.run.arrival.time >= arrivalDuration) state.run.arrival = null;
    return 0;
  }
  if (!state.run.collapse || state.run.hitStop > 0) return dt;
  state.run.collapse.time += dt;
  const t = Math.min(1, state.run.collapse.time / collapseDuration);
  const scaled = dt * (0.22 + 0.78 * t ** 2);
  if (t >= 1) state.run.collapse = null;
  if (state.run.gameMode !== 'lab' && !state.run.enemies.length && !state.run.unspawned) {
    // Let the wreck settle before opening the reward screen. Hazards stay frozen.
    ageEffects(scaled);
    if (!state.run.collapse) stepObjective(0, false);
    return 0;
  }
  return scaled;
}

export { cinematicStep };
