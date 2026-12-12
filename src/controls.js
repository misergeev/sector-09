import { state } from './state.js';
import { applyStatus, damageEnemy } from './enemies.js';
import { labBar, labDialog, labKey } from './lab.js';
import { enemyShotPool } from './weapons.js';
import { orientToAim, clearDefeatedEnemies, fire } from './combat.js';
import { skipArrival } from './cinematics.js';
import { playSound, enableAudio } from './audio.js';
import { showCombatStatus, showInterrupt, dismissInterrupt } from './ui.js';
import { shakeScreen } from './effects.js';
import { resizeStationDeck } from './arena-art.js';
import { canvas, arena, welcome, hud, pauseButton, empButton, settingsDialog, hangarDialog, touchActions, choices, interrupt, arenaBounds, touchControls, portraitView, height } from './dom.js';
import { stickRadius, stickDeadZone, dashDuration } from './config.js';
import { updateMenu } from './menu.js';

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

function movementDirection() {
  const { x, y } = state.input.moveStick.contact ? state.input.moveStick : {
    x: Number(state.input.keys.has('KeyD') || state.input.keys.has('ArrowRight')) - Number(state.input.keys.has('KeyA') || state.input.keys.has('ArrowLeft')),
    y: Number(state.input.keys.has('KeyS') || state.input.keys.has('ArrowDown')) - Number(state.input.keys.has('KeyW') || state.input.keys.has('ArrowUp'))
  };
  return portraitView?.matches ? { x: y, y: -x } : { x, y };
}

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
  if (!state.run.playing || interrupt.open || state.player.dashCooldown > 0) return;
  const { x, y } = movementDirection();
  const angle = x || y ? Math.atan2(y, x) : state.player.angle;
  state.player.dashDirection = { x: Math.cos(angle), y: Math.sin(angle) };
  state.player.dashTargets.clear();
  state.player.dashTime = dashDuration;
  state.player.dashCooldown = state.player.build.dashCooldown;
  state.player.invulnerable = Math.max(state.player.invulnerable, dashDuration + (state.player.ship.hull === 'phantom' ? state.player.stats.ghost : 0));
  playSound('dash', state.player.x);
  showCombatStatus();
}

function releaseStick(stick) {
  if (!stick.contact) return;
  const { id } = stick.contact;
  stick.contact = null;
  stick.x = stick.y = 0;
  stick.indicator.hidden = true;
  if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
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

export { bindControls, movementDirection, resizeArena, showFlightInterface, startDash, stopInput, useEmp };
