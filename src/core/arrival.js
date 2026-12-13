import { state } from '../state.js';
import { flightInfo } from '../content/flights.js';
import { effectsActive } from '../systems/feedback.js';
import { playSound } from '../audio.js';

const arrivalDuration = 0.78;
const jumpDuration = 1.24;
const collapseDuration = 1.35;

function beginArrival() {
  state.run.arrival = state.run.collapse = null;
  if (state.run.gameMode !== 'campaign') return;
  const { system, name } = flightInfo();
  const jump = state.runtime.lastSystem !== system;
  state.runtime.lastSystem = system;
  if (!effectsActive()) return;
  state.run.arrival = { system, name, time: jump ? -jumpDuration : 0 };
  playSound(jump ? 'jump' : 'arrival');
}

function skipArrival() {
  if (!state.run.arrival || !state.run.playing) return false;
  state.run.arrival = null;
  return true;
}

export { beginArrival, skipArrival, arrivalDuration, jumpDuration, collapseDuration };
