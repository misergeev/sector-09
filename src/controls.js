import { arena, canvas, arenaBounds, portraitView, height, settingsDialog, hangarDialog, interrupt, choices, welcome } from './dom.js';
import { resizeStationDeck } from './arena-art.js';
import { state } from './state.js';
import { orientToAim, fire } from './combat.js';
import { stickDeadZone, stickRadius } from './config.js';
import { releaseStick, stopInput, showFlightInterface } from './core/flight.js';
import { labDialog } from './ui/lab-elements.js';
import { labKey } from './lab.js';
import { skipArrival } from './core/arrival.js';
import { useEmp, startDash } from './systems/actions.js';
import { dismissInterrupt, showInterrupt } from './ui/pause.js';
import { updateMenu } from './ui/menu-view.js';
import { enableAudio } from './audio.js';

const movementKeys = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'
]);
function resizeArena() {
  const bounds = arena.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  resizeStationDeck(bounds.width, bounds.height);
  syncPointerPosition();
}

function syncPointerPosition() {
  if (state.input.pointer.clientX === null) return;
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const x = (state.input.pointer.clientX - bounds.left) / bounds.width;
  const y = (state.input.pointer.clientY - bounds.top) / bounds.height;
  state.input.pointer.x = arenaBounds.left + canvas.width * (portraitView?.matches ? y : x);
  state.input.pointer.y = height * (portraitView?.matches ? 1 - x : y);
  state.input.pointer.inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  canvas.classList.toggle('mouse-aim', state.input.pointer.inside);
}

function aim(event) {
  state.input.keyboardAngle = state.input.touchAimAngle = null;
  state.input.pointer.clientX = event.clientX;
  state.input.pointer.clientY = event.clientY;
  syncPointerPosition();
  orientToAim();
}

function moveStickTo(stick, clientX, clientY) {
  const dx = clientX - stick.contact.x;
  const dy = clientY - stick.contact.y;
  const distance = Math.hypot(dx, dy);
  const strength = Math.min(1, Math.max(0, (distance - stickDeadZone) / (stickRadius - stickDeadZone)));
  const scale = strength / (distance || 1);
  stick.x = dx * scale;
  stick.y = dy * scale;
  stick.indicator.style.setProperty('--stick-x', `${stick.x * stickRadius}px`);
  stick.indicator.style.setProperty('--stick-y', `${stick.y * stickRadius}px`);
  if (stick === state.input.aimStick && strength > 0) {
    state.input.keyboardAngle = null;
    state.input.touchAimAngle = state.player.angle = portraitView?.matches ? Math.atan2(-dx, dy) : Math.atan2(dy, dx);
  }
}

function startTouch(event) {
  const bounds = arena.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  const stick = x < bounds.width / 2 ? state.input.moveStick : state.input.aimStick;
  if (stick.contact) return;
  stick.contact = { id: event.pointerId, x: event.clientX, y: event.clientY };
  stick.indicator.style.left = `${x}px`;
  stick.indicator.style.top = `${y}px`;
  stick.indicator.hidden = false;
  moveStickTo(stick, event.clientX, event.clientY);
  canvas.setPointerCapture(event.pointerId);
  if (stick === state.input.aimStick) {
    state.input.keyboardAngle = null;
    state.input.touchAimAngle = state.player.angle;
  }
}

function endPointer(event) {
  if (event.pointerType === 'touch') {
    const stick = state.input.touchSticks.find(({ contact }) => contact?.id === event.pointerId);
    if (stick) releaseStick(stick);
  } else if (event.type === 'pointercancel' || event.button === 0) {
    state.input.pointer.held = false;
  }
}


function bindControls() {
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || settingsDialog.open || hangarDialog.open || labDialog.open) return;
    if (state.run.playing && state.run.gameMode === 'lab' && !interrupt.open && labKey(event)) return;
    if (state.run.playing && state.run.arrival && !interrupt.open && event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) skipArrival();
      return;
    }
    if (state.run.playing && !interrupt.open && ['KeyJ', 'KeyK', 'KeyL', 'KeyQ'].includes(event.code)) {
      event.preventDefault();
      if (event.code === 'KeyQ') useEmp();
      else state.input.keys.add(event.code);
      return;
    }
    if (event.code === 'Escape' && (state.run.playing || interrupt.open)) {
      event.preventDefault();
      if (event.repeat) return;
      if (interrupt.open) dismissInterrupt();
      else showInterrupt();
    } else if (event.code === 'KeyR' && !event.repeat && state.run.interruptAction === 'pause' && (state.run.playing || !choices.hidden)) {
      state.run.returnToPause = interrupt.open;
      showInterrupt('restart');
    } else if (state.run.playing && !interrupt.open && (event.code === 'ShiftLeft' || event.code === 'ShiftRight' ||
        (event.code === 'Space' && !event.target?.closest?.('button, summary, select, input')))) {
      event.preventDefault();
      if (!event.repeat) startDash();
    } else if (state.run.playing && !interrupt.open && movementKeys.has(event.code)) {
      event.preventDefault();
      state.input.keys.add(event.code);
    }
  });
  window.addEventListener('keyup', (event) => state.input.keys.delete(event.code));
  window.addEventListener('blur', stopInput);
  window.addEventListener('resize', resizeArena);
  window.addEventListener('scroll', syncPointerPosition, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !welcome.hidden) updateMenu();
    if (!document.hidden || !state.run.playing || labDialog.open) return;
    if (state.run.interruptAction !== 'pause') state.run.returnToPause = true;
    else if (!interrupt.open) showInterrupt();
  });
  window.addEventListener('pointermove', (event) => {
    if (!state.run.playing || state.run.arrival || labDialog.open || interrupt.open || settingsDialog.open) return;
    if (event.pointerType === 'touch') {
      const stick = state.input.touchSticks.find(({ contact }) => contact?.id === event.pointerId);
      if (stick) moveStickTo(stick, event.clientX, event.clientY);
    } else if (!state.input.aimStick.contact) {
      aim(event);
    }
  });
  arena.addEventListener('pointerdown', (event) => {
    if (!state.run.playing || interrupt.open || settingsDialog.open || event.button !== 0) return;
    if (event.target !== canvas && event.target !== arena) return;
    if (skipArrival()) return;
    if (event.pointerType === 'touch') {
      enableAudio();
      state.input.touchSeen = true;
      showFlightInterface();
      startTouch(event);
      return;
    }
    if (event.target !== canvas || state.input.aimStick.contact) return;
    enableAudio();
    aim(event);
    state.input.pointer.held = true;
    if (state.player.shotCooldown <= 0) fire();
  });
  canvas.addEventListener('pointerleave', () => {
    state.input.pointer.inside = false;
    canvas.classList.remove('mouse-aim');
  });
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);

}

export { bindControls, resizeArena };
