import { state } from '../state.js';
import { labDialog } from '../ui/lab-elements.js';
import { interrupt, settingsDialog, hangarDialog } from '../dom.js';
import { syncRadio } from '../radio.js';
import { updateMusic } from '../audio.js';
import { ageEffects, update } from '../combat.js';
import { effectsActive } from '../systems/feedback.js';
import { cinematicStep } from '../cinematics.js';
import { draw, animateMenuShip } from '../render.js';

function frame(now) {
  // Small simulation steps keep collision checks reliable when frames are slow.
  const elapsed = Math.min((now - state.runtime.previousFrame) / 1000, 0.05);
  let remaining = elapsed;
  state.runtime.previousFrame = now;
  if (state.run.gameMode === 'lab') remaining *= state.run.labConfig.speed;
  const paused = labDialog.open || interrupt.open || settingsDialog.open || hangarDialog.open;
  syncRadio(paused);
  updateMusic(state.run.playing && !paused && !state.run.collapse);
  if (!state.run.playing && !paused) ageEffects(remaining);
  if (!effectsActive()) state.run.hitStop = 0;
  if (state.run.playing && !paused && state.run.hitStop > 0) {
    const frozen = Math.min(remaining, state.run.hitStop);
    state.run.hitStop -= frozen;
    remaining -= frozen;
  }
  if (state.run.playing && !paused && remaining > 0) remaining = cinematicStep(remaining);
  while (state.run.playing && !paused && state.run.hitStop <= 0 && remaining > 0) {
    const step = Math.min(remaining, 1 / 120);
    update(step);
    remaining -= step;
  }
  if (!paused) state.run.shakeTime = Math.max(0, state.run.shakeTime - elapsed);
  draw();
  animateMenuShip(now);
  requestAnimationFrame(frame);
}

export { frame };
