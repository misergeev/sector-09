import { state } from '../state.js';
import { arena, hud, pauseButton, touchActions, touchControls, empButton, canvas } from '../dom.js';
import { labBar } from '../ui/lab-elements.js';

function stopInput() {
  state.input.keys.clear();
  state.input.pointer.held = false;
  state.player.beam.visible = false;
  if (!state.run.playing) state.player.dashTime = 0;
  state.input.touchSticks.forEach(releaseStick);
}

function showFlightInterface() {
  arena.classList.toggle('in-flight', state.run.playing);
  labBar.hidden = !state.run.playing || state.run.gameMode !== 'lab';
  hud.hidden = pauseButton.hidden = !state.run.playing;
  touchActions.hidden = !state.run.playing || !(touchControls?.matches || state.input.touchSeen);
  empButton.hidden = (state.run.level <= 5 && state.run.gameMode !== 'lab');
}

function releaseStick(stick) {
  if (!stick.contact) return;
  const { id } = stick.contact;
  stick.contact = null;
  stick.x = stick.y = 0;
  stick.indicator.hidden = true;
  if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

export { showFlightInterface, stopInput, releaseStick };
