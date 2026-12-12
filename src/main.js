import { prepareLights } from './sector-architecture.js';
import { prepareGroups, draw, animateMenuShip } from './render.js';
import { preparePaint } from './campaign.js';
import { prepareLab, labDialog } from './lab.js';
import { prepareRewards } from './upgrades.js';
import { state, createState } from './state.js';
import { loadSettings, loadHangar } from './progression.js';
import { ageEffects, update } from './combat.js';
import { cinematicStep } from './cinematics.js';
import { syncRadio } from './radio.js';
import { updateMusic } from './audio.js';
import { bindChoiceGuard, showScores, rerollRewards, bindBackups } from './ui.js';
import { effectsActive } from './effects.js';
import { loadGameArt, paintOrbit } from './art.js';
import { rerollButton, settingsDialog, hangarDialog, interrupt, width, height } from './dom.js';
import { openingWave } from './config.js';
import { prepareRegistry, arenaLayouts } from './registry.js';
import { resizeArena, bindControls } from './controls.js';
import { syncFullscreenButton, updateMenu, bindMenu } from './menu.js';

prepareLights();
prepareGroups();
preparePaint();
prepareLab();
prepareRewards();

prepareRegistry();
Object.assign(state, createState({
  width, height, firstSector: arenaLayouts[0], openingWave,
  settings: loadSettings(), hangar: loadHangar(), now: performance.now(),
  indicators: { move: document.querySelector('#move-stick'), aim: document.querySelector('#aim-stick') }
}));
try {
  state.run.best = Number(localStorage.getItem('sector-09-best')) || 0;
} catch {
  // Some browsers restrict storage for files opened directly.
}

bindChoiceGuard();
bindMenu();
bindControls();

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


rerollButton.addEventListener('click', rerollRewards);
bindBackups();
resizeArena();
loadGameArt();
paintOrbit(document.querySelector('#orbit'));
syncFullscreenButton();
updateMenu();
showScores();
requestAnimationFrame(frame);
