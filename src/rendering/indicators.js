import { bossColor, bossVulnerability, bossOpening, mint, laserWidth } from '../config.js';
import { ctx } from '../dom.js';
import { effectsActive } from '../systems/feedback.js';
import { state } from '../state.js';

function bossAccent(enemy) {
  return enemy.critical ? '#ff524e' : enemy.variant?.trim ?? bossColor;
}

function drawBossShield(enemy) {
  const { x, y, radius } = enemy;
  const rotating = enemy.shieldMode === 'rotating';
  const open = rotating || (enemy.vulnerableTime > 0 && enemy.vulnerableTime <= bossVulnerability);
  const openAngle = rotating ? enemy.shieldAngle : enemy.angle;
  const opening = open ? bossOpening : 0;
  ctx.save();
  ctx.strokeStyle = bossAccent(enemy);
  ctx.beginPath();
  ctx.arc(x, y, radius + 3, openAngle + opening, openAngle + 2 * Math.PI - opening);
  if (effectsActive()) {
    ctx.lineWidth = 14;
    ctx.globalAlpha = 0.18;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#fff7ed';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([9, 7]);
  ctx.lineDashOffset = effectsActive() ? -(state.run.waveTime * 28 % 16) : 0;
  ctx.stroke();
  ctx.lineDashOffset = 0;
  ctx.setLineDash([]);
  if (open) {
    ctx.lineWidth = rotating ? 2 : 4;
    ctx.strokeStyle = mint;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(x, y, radius + 3, openAngle - opening, openAngle + opening);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (!rotating && open) {
    ctx.fillStyle = mint;
    ctx.fillRect(x - radius, y - radius - 7, radius * 2 * enemy.vulnerableTime / bossVulnerability, 3);
  }
  ctx.restore();
}

function drawAttackLane({ x, y, dx, dy }, laser, color, progress) {
  const length = Math.hypot(dx, dy);
  if (length <= 1) return;
  const span = laserWidth / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  if (laser) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.08 + 0.12 * progress;
    ctx.fillRect(0, -span, length, 2 * span);
    ctx.beginPath();
    for (const edge of [-span, span]) {
      ctx.moveTo(0, edge);
      ctx.lineTo(length, edge);
    }
    ctx.globalAlpha = 0.88;
    ctx.strokeStyle = '#281a31';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 0.65 + 0.3 * progress;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.globalAlpha = 0.62 + 0.36 * progress;
  ctx.strokeStyle = color;
  ctx.lineWidth = laser ? 1.5 : 2;
  ctx.setLineDash(laser ? [8, 8] : [14, 8]);
  ctx.stroke();
  ctx.restore();
}

export { drawBossShield, drawAttackLane, bossAccent };
