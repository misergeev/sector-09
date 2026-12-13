import { ctx, arenaBounds, height, width, canvas } from './dom.js';
import { state } from './state.js';
import { layoutArt, sectorLandmarks, railPath, relayPath } from './sector-architecture.js';
import { drawGlow } from './rendering/sprites.js';
import { sectorThemes } from './content/sectors.js';

// Draw in deck coordinates before camera shake. All phases follow simulation time.
function drawDeckMotion(theme, time) {
  ctx.save();
  ctx.translate(-arenaBounds.left, 0);
  ctx.globalCompositeOperation = 'lighter';
  drawVentSteam(time, theme);
  const art = state.run.activeSector.deckArt;
  const source = layoutArt[art] ?? sectorLandmarks.get(theme);
  if (art === 'core') {
    const pulse = (1 - Math.cos(time * 2.8)) / 2;
    drawGlow(source.x, source.y, 135 + pulse * 55, source.color, 0.1 + pulse * 0.24);
    ctx.beginPath();
    ctx.arc(source.x, source.y, 177, 0, Math.PI * 2);
    drawEnergyFlow(time, source.color, Math.PI * 354 / 6, 105);
    for (const hazard of state.run.sectorState.hazards) {
      if (hazard.type === 'electric' && hazard.phase >= 3.8) {
        drawDeckArc(hazard.x, hazard.y, hazard.radius * 0.8, time, '#83e7ff',
          Math.sin((hazard.phase - 3.8) * Math.PI) * 0.64);
      }
    }
  } else if (art === 'rail') {
    ctx.translate(720, 395);
    railPath(ctx);
    const perimeter = 2 * (920 + 466 - 800) + 400 * Math.PI;
    drawEnergyFlow(time, source.color, perimeter / 8, 115);
  } else if (art === 'relay') {
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(180 + 270 * i, 405);
      if (i % 2) ctx.scale(1, -1);
      relayPath(ctx, 0);
      drawEnergyFlow(time + i * 0.48, source.color, 320, 130);
      drawGlow(0, 0, 64, source.color, 0.12 + 0.09 * Math.sin(time * 3 + i));
      ctx.restore();
    }
  } else if (art === 'cargo') {
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 4; i++) {
        const x = 265 + 302 * i, y = 163 + row * 268;
        const power = (0.5 + 0.5 * Math.cos(time * 2.1 - i * 1.57 + row * Math.PI)) ** 4;
        drawGlow(x, y, 52, '#ff9838', power * 0.32);
        ctx.fillStyle = '#ffc469';
        ctx.globalAlpha = 0.12 + power * 0.6;
        ctx.fillRect(x - 12, y - 2, 24, 4);
      }
    }
  } else if (theme === sectorThemes.nebula) {
    const rift = art === 'rift';
    ctx.translate(source.x, source.y);
    if (rift) ctx.rotate(-0.88);
    for (let i = -1; i <= 1; i++) {
      const age = (time + 3 + i * 1.2) % 3.6;
      if (age >= 0.66) continue;
      // Keep the meteor warning at the centre of the rift unobstructed.
      const x = rift ? [-360, -165, 310][i + 1] : i * 100;
      drawDeckArc(x, 0, rift ? 78 : 48, time, source.color,
        Math.sin(age * Math.PI / 0.66) * 0.5);
    }
  } else if (theme === sectorThemes.lab) {
    for (let i = 0; i < 4; i++) {
      const phase = (time * 0.35 + i / 4) % 1;
      const x = source.x - 108 + i * 72, y = source.y + 35 - phase * 70;
      drawGlow(x, y, 32, source.color, 0.28 * Math.sin(phase * Math.PI));
      ctx.fillStyle = source.color;
      ctx.globalAlpha = 0.5 * Math.sin(phase * Math.PI);
      ctx.fillRect(x - 17, y, 34, 2);
    }
  }
  ctx.restore();
}

function drawEnergyFlow(time, color, spacing, speed) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineDashOffset = -(time * speed % spacing);
  ctx.setLineDash([48, spacing - 48]);
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.globalAlpha = 0.62;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawDeckArc(x, y, length, time, color, power) {
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const offset = Math.sin(i * Math.PI / 12) *
      (Math.sin(i * 4.1 + time * 18) * 11 + Math.sin(i * 1.6 - time * 11) * 8);
    const px = x + length * (i / 6 - 1);
    if (!i) ctx.moveTo(px, y);
    else ctx.lineTo(px, y + offset);
  }
  ctx.strokeStyle = color;
  ctx.globalAlpha = power * 0.22;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.globalAlpha = power;
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawVentSteam(time, theme) {
  const edge = height / 2 - 84;
  const industrial = theme === sectorThemes.foundry;
  for (const side of [-1, 1]) {
    const x = width / 2 - side * (canvas.width / 2 - 32);
    for (const row of [-1, 1]) {
      const y = height / 2 + row * edge * 0.55;
      const phase = time + (side + 1) * 1.6 + (row + 1) * 0.8;
      const lamp = (0.5 + 0.5 * Math.cos(phase * 2.6)) ** 5;
      const color = industrial || theme === sectorThemes.nebula ? '#ff784c' : theme.accent;
      drawGlow(x, y - side * 56, 49, color, 0.32 * lamp);
      ctx.fillStyle = color;
      ctx.globalAlpha = lamp * 0.86;
      ctx.fillRect(x - 10, y - side * 56 - 1.5, 20, 3);
      const elapsed = phase % 6.4;
      if (elapsed > 2.2) continue;
      for (let i = 0; i < 9; i++) {
        const age = (elapsed - i * 0.08) / 1.5;
        if (age <= 0 || age >= 1) continue;
        const drift = age * (industrial ? 135 : 92);
        const radius = 13 + age * 45;
        drawGlow(x + side * drift, y - age * 37 + Math.sin(4 * age + i * 2.4) * 18,
          radius, '#b8d5ea', Math.sin(age * Math.PI) * 0.095);
      }
    }
  }
}

export { drawDeckMotion, drawDeckArc };
