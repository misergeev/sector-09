import { state } from './state.js';
import { flightInfo } from './campaign.js';
import { effectsActive, drawGlow } from './effects.js';
import { playSound } from './audio.js';
import { ageEffects, stepObjective } from './combat.js';
import { canvas, height, arenaBounds, ctx, portraitView } from './dom.js';
import { drawPlayer } from './render.js';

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

function drawArrival() {
  const { time, system, name } = state.run.arrival;
  const w = canvas.width, h = height;
  const x = state.player.x - arenaBounds.left, y = state.player.y;
  const t = Math.max(0, time / arrivalDuration);
  const jump = Math.min(1, 1 + time / jumpDuration);
  const fade = (1 - t) ** 3;
  ctx.save();
  ctx.fillStyle = '#030817';
  ctx.globalAlpha = fade;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(x, y, h * 0.84, system.color, fade * 0.32);
  drawGlow(x, y, h * 0.42, '#567bff', fade * 0.64);
  const extent = Math.hypot(w, h);
  for (let i = 0; i < 185; i++) {
    const a = i * 2.39996;
    const z = (i * 0.618034 + jump ** 2 * 1.7 + t * 0.45) % 1;
    const r = 18 + extent * z ** 3;
    const tail = r * (1 + 0.78 * jump * fade);
    const dx = Math.cos(a), dy = Math.sin(a);
    ctx.globalAlpha = fade * z;
    ctx.strokeStyle = i % 3 ? system.color : '#eefaff';
    ctx.lineWidth = 0.6 + z * 2;
    ctx.beginPath();
    ctx.moveTo(x + dx * r, y + dy * r);
    ctx.lineTo(x + dx * tail, y + dy * tail);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.8 * (1 - t);
  ctx.strokeStyle = system.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 35 + (1 - jump) ** 2 * h + 150 * t, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (time >= 0) {
    ctx.save();
    ctx.translate(x, y + (h - y + 70) * fade);
    ctx.scale(1 + fade, 1 + fade);
    ctx.translate(-state.player.x, -state.player.y);
    drawPlayer();
    ctx.restore();
  }
  ctx.save();
  const portrait = portraitView?.matches;
  if (portrait) {
    ctx.translate(0, h);
    ctx.rotate(-Math.PI / 2);
  }
  const cx = (portrait ? h : w) / 2;
  const bottom = portrait ? w : h;
  ctx.textAlign = 'center';
  ctx.globalAlpha = Math.min(1, (1 - t) * 2);
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 10;
  ctx.fillStyle = system.color;
  ctx.font = 'bold 22px system-ui';
  ctx.fillText((time < 0 ? 'ГИПЕРПРЫЖОК' : 'ПРИБЫТИЕ') + '  /  ' + system.name.toUpperCase(), cx, bottom * 0.22);
  ctx.fillStyle = '#f2fbff';
  ctx.font = 'bold 38px system-ui';
  ctx.fillText(name, cx, bottom * 0.22 + 48, cx * 1.8);
  ctx.font = '18px system-ui';
  ctx.fillText('Пропустить · пробел или касание', cx, bottom * 0.88);
  ctx.restore();
}

function drawCollapse() {
  const { x, y, time, color, radius } = state.run.collapse;
  const t = time / collapseDuration;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  ctx.scale(1, 0.12 + t * 0.2);
  drawGlow(0, 0, radius * (4 + 8 * t), color, 0.8 * (1 - t) ** 2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = (1 - t) ** 2;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * (1 + 9 * Math.sqrt(t)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // Tumbling armor fragments coast outward as the blast dissipates.
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.min(1, (1 - t) * 3);
  for (let i = 0; i < 16; i++) {
    const angle = 2.4 * i;
    const distance = radius * (0.45 + (2 + i % 5) * (1 - (1 - t) ** 2));
    ctx.save();
    ctx.translate(Math.cos(angle) * distance, Math.sin(angle) * distance);
    ctx.rotate(angle + (i % 2 ? -1 : 1) * (i % 4 + 2) * t);
    const size = radius * (0.06 + (i % 3) * 0.04);
    ctx.fillStyle = '#283748';
    ctx.strokeStyle = '#899aac';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(-size * 0.3, -size * 0.8);
    ctx.lineTo(size, 0);
    ctx.lineTo(size * 0.6, size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(-size * 0.5, -1, size, 1.5);
    ctx.restore();
  }
  ctx.restore();
}

export { beginArrival, skipArrival, cinematicStep, drawArrival, drawCollapse };
