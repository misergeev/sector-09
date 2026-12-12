import { state } from './state.js';
import { weapons, firePatchLifetime, particlePool } from './weapons.js';
import { ctx, reducedMotion, canvas, height, arenaBounds, welcome } from './dom.js';
import { arenaLayouts } from './registry.js';
import { coral } from './config.js';
import { gameArt } from './art.js';
import { drawSpaceScene } from './space-sectors.js';
import { exhaustColor } from './player-ships.js';
import { ships } from './progression.js';

const glowSprites = new Map();
const spaceBackdrops = new Map();

function shotFlash(x, y, angle, weapon, kind) {
  if (!effectsActive()) return;
  if (state.run.shotFlashes.length >= 48) state.run.shotFlashes.shift();
  const duration = kind === 'muzzle' ? 0.075 : 0.13;
  state.run.shotFlashes.push({ x, y, angle, color: kind === 'shield' ? '#95eaff' : weapon.color,
    kind, life: duration, duration, size: weapon === weapons.rail ? 26 : weapon === weapons.shotgun ? 19 : 15 });
}

function drawShotFlashes() {
  for (const f of state.run.shotFlashes) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    const fade = f.life / f.duration;
    const radius = f.size * (1.35 - fade);
    drawGlow(0, 0, f.size * 1.65, f.color, fade * 0.68);
    ctx.globalAlpha = fade;
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (f.kind === 'shield') {
      ctx.arc(13, 0, 13 + radius * 0.32, Math.PI - 1.1, Math.PI + 1.1);
    } else if (f.kind === 'muzzle') {
      ctx.moveTo(0, 0);
      ctx.lineTo(f.size * fade, 0);
      ctx.moveTo(6, -6 * fade);
      ctx.lineTo(0, 0);
      ctx.lineTo(6, 6 * fade);
    } else {
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.62;
        const x = -radius * Math.cos(a), y = radius * Math.sin(a);
        ctx.moveTo(x * 0.55, y * 0.55);
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    drawGlow(0, 0, 7, '#fffbea', fade);
    ctx.restore();
  }
}
const maxParticles = 320;
const shakeDuration = 0.14;

function shakeScreen(strength) {
  if (!effectsActive()) return;
  state.run.shakeStrength = Math.max(state.run.shakeTime > 0 ? state.run.shakeStrength * state.run.shakeTime / shakeDuration : 0, strength);
  state.run.shakeTime = shakeDuration;
}
const starLayers = [
  { count: 145, seed: 1, color: '#91a4be', opacity: 0.3, size: 1.4, speed: 9, parallax: 0.10 },
  { count: 60, seed: 304, color: '#d3e2f5', opacity: 0.52, size: 2.2, speed: 25, parallax: 0.22 }
].map(({ count, seed, size, ...layer }) => ({
  ...layer,
  stars: Array.from({ length: count }, (_, index) => {
    const i = index + seed;
    return {
      x: (i * 197 + i * i * 31) % 997 / 997,
      y: (i * 139 + i * i * 17) % 991 / 991,
      size: size * (0.55 + (i % 7) * 0.075)
    };
  })
}));

function effectsActive() {
  return state.settings.effects && !reducedMotion?.matches;
}

function glowSprite(color) {
  if (!glowSprites.has(color)) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const paint = sprite.getContext('2d');
    const gradient = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 64, 64);
    glowSprites.set(color, sprite);
  }
  return glowSprites.get(color);
}

function drawGlow(x, y, radius, color, opacity) {
  ctx.globalAlpha = opacity;
  ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
}

function createSpaceBackdrop(theme, sectorIndex) {
  const { width } = canvas;
  const marginX = Math.ceil(width * 0.06);
  const marginY = Math.ceil(height * 0.06);
  const image = document.createElement('canvas');
  image.width = width + marginX * 2;
  image.height = height + marginY * 2;
  const paint = image.getContext('2d');
  paint.fillStyle = '#060910';
  paint.fillRect(0, 0, image.width, image.height);
  if (gameArt.space) {
    const { naturalWidth, naturalHeight } = gameArt.space;
    const scale = Math.max(image.width / naturalWidth, image.height / naturalHeight);
    const imageWidth = naturalWidth * scale;
    const imageHeight = naturalHeight * scale;
    paint.drawImage(gameArt.space, (image.width - imageWidth) / 2, (image.height - imageHeight) / 2,
      imageWidth, imageHeight);
  }
  paint.globalAlpha = 0.34;
  paint.fillStyle = theme.floor[0];
  paint.fillRect(0, 0, image.width, image.height);
  const clouds = document.createElement('canvas');
  clouds.width = Math.ceil(image.width / 2);
  clouds.height = Math.ceil(image.height / 2);
  const fog = clouds.getContext('2d');
  for (const [index, [px, py, size, color]] of theme.clouds.entries()) {
    const x = (px + 0.1 * Math.sin(sectorIndex * 1.6 + index * 2)) * clouds.width;
    const y = (py + 0.12 * Math.cos(sectorIndex * 1.3 + index * 1.5)) * clouds.height;
    const radius = Math.max(clouds.width * 0.6, clouds.height) * size;
    const gradient = fog.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    fog.fillStyle = gradient;
    fog.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return { image, clouds, marginX, marginY };
}

function drawArenaFrame(accent) {
  const { width } = canvas;
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.strokeRect(16.5, 16.5, width - 33, height - 33);
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [x, y, dx, dy] of [[17, 17, 1, 1], [width - 17, 17, -1, 1],
    [17, height - 17, 1, -1], [width - 17, height - 17, -1, -1]]) {
    ctx.moveTo(x, y + dy * 36);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * 36, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSpaceBackdrop(theme, animate, flightX, flightY) {
  if (!spaceBackdrops.has(state.run.activeSector)) {
    if (spaceBackdrops.size >= 3) spaceBackdrops.delete(spaceBackdrops.keys().next().value);
    spaceBackdrops.set(state.run.activeSector, createSpaceBackdrop(theme, arenaLayouts.indexOf(state.run.activeSector)));
  }
  const { image, clouds, marginX, marginY } = spaceBackdrops.get(state.run.activeSector);
  // Keep the entire canvas covered at every point in the drift.
  const driftX = animate ? marginX * (0.46 * Math.sin(state.run.runClock * 0.18) - 0.44 * flightX) : 0;
  const driftY = animate ? marginY * (0.42 * Math.sin(state.run.runClock * 0.13) - 0.44 * flightY) : 0;
  ctx.drawImage(image, driftX * 0.42 - marginX, driftY * 0.42 - marginY);
  ctx.drawImage(clouds, driftX - marginX, driftY - marginY, image.width, image.height);
}

function drawSpaceStars(time, flightX, flightY) {
  const { width } = canvas;
  ctx.save();
  for (const { stars, speed, parallax, opacity, color } of starLayers) {
    const offsetX = (-time * speed - flightX * parallax) % width;
    const offsetY = (time * speed * 0.23 - flightY * parallax) % height;
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    for (const { x, y, size } of stars) {
      ctx.rect((x * width + offsetX + width) % width, (y * height + offsetY + height) % height, size, size);
    }
    ctx.fill();
  }
  ctx.restore();
}

function drawFloor(theme, animate) {
  const flightX = state.player.x - (arenaBounds.left + canvas.width / 2);
  const flightY = state.player.y - height / 2;
  drawSpaceBackdrop(theme, animate, flightX * 2 / canvas.width, flightY * 2 / height);
  if (animate) drawSpaceStars(state.run.runClock, flightX, flightY);
  else drawSpaceStars(0, 0, 0);
  if (state.run.activeSector.space && welcome.hidden) drawSpaceScene(state.run.activeSector.space, animate, flightX, flightY);
  drawArenaFrame(theme.accent);
}

// Local +X is the direction of travel. Both ends taper into the glow.
function plasmaTongue(x, y, length, width, bend, color, alpha) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - length * .22, y - width, x - length * .62, y + bend - width * .28,
    x - length, y + bend);
  ctx.bezierCurveTo(x - length * .48, y + bend + width * .18, x - length * .28, y + width, x, y);
  ctx.fill();
}

function plasmaWake(length, width, bend, color, core, alpha) {
  ctx.globalAlpha = alpha * .55;
  ctx.drawImage(glowSprite(color), -length * 1.15, -width * 2, length * 1.42, width * 4);
  plasmaTongue(0, 0, length, width, bend, color, alpha);
  plasmaTongue(-length * .04, 0, length * .74, width * .38, bend * .78, core, alpha);
}

function drawFirePatches(animate) {
  if (!state.run.firePatches.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  // Repeated shots often land on the same spot. Draw only the freshest layer there.
  const visible = [];
  for (let i = state.run.firePatches.length - 1; i >= 0; i--) {
    const patch = state.run.firePatches[i];
    const { x, y, angle, life } = patch;
    if (visible.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < 32 ** 2)) continue;
    visible.push(patch);
    const heat = life / firePatchLifetime;
    const alpha = heat * (.22 + .78 * heat);
    const t = x * .17 + y * .11 + (animate ? state.run.waveTime * 6 : 0);
    const drift = Math.sin(t) * 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Overlapping wisps soften the outline without a bright central flash.
    ctx.globalAlpha = .38 * alpha;
    ctx.drawImage(glowSprite('#f14b1a'), -55, -20, 98, 40);
    ctx.globalAlpha = .48 * alpha;
    ctx.drawImage(glowSprite('#ff7426'), -39, -11 + drift, 64, 22);
    ctx.globalAlpha = .34 * alpha;
    ctx.drawImage(glowSprite('#ff9b45'), -11 + drift, -9 - drift, 30, 18);
    plasmaTongue(13, -drift, 42 + 8 * Math.cos(t), 5, drift * 2, '#ffc16a', .36 * alpha);
    if (animate) {
      const p = (t * .28) % 1;
      plasmaTongue(8 - p * 34, drift + 10 * Math.cos(t), 5, 2, 1, '#ffb754',
        .55 * alpha * Math.sin(p * Math.PI));
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawFlightTrail() {
  if (!state.run.trails.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Merge consecutive samples only along straight stretches, preserving turns at walls.
  for (let i = 0; i < state.run.trails.length;) {
    const first = state.run.trails[i++];
    let last = first;
    while (i < state.run.trails.length && state.run.trails[i].dash === first.dash &&
        Math.abs(state.run.trails[i].angle - first.angle) < .02 &&
        Math.hypot(last.endX - state.run.trails[i].x, last.endY - state.run.trails[i].y) < .1) {
      last = state.run.trails[i++];
    }
    const fade = Math.max(0, 1 - first.life / .025);
    const dx = last.endX - first.x - fade * (first.endX - first.x);
    const dy = last.endY - first.y - fade * (first.endY - first.y);
    const length = Math.hypot(dx, dy);
    const alpha = (last.life / .22) ** 1.5;
    const color = exhaustColor(state.player.ship ?? ships.scout, first.dash);
    ctx.save();
    ctx.translate(last.endX, last.endY);
    ctx.rotate(Math.atan2(dy, dx));
    if (first.dash) {
      plasmaWake(length, 18, 0, color, '#ecffff', alpha);
      for (const side of [-1, 1]) {
        plasmaTongue(-length * .06, side * 5, length * .87, 4, side * 9, color, alpha);
        for (let j = 0; j < 5; j++) {
          const p = (j * .382 + (1 - alpha) * .32) % 1;
          plasmaTongue(-length * p, side * (9 + j * 2 + p * 6), length * (.06 + j * .014),
            1.8, side * 1.5, color, alpha * (1 - p));
        }
      }
    } else {
      plasmaWake(length, 6, 0, color, '#deffff', alpha * .35);
    }
    ctx.restore();
  }
  ctx.restore();
}

function spawnParticles(x, y, color, count, angle, smoke = false, explosion = false) {
  if (!effectsActive()) return;
  for (let i = 0; i < count && state.run.particles.length < maxParticles; i++) {
    const heading = angle === undefined ? Math.random() * Math.PI * 2 : angle + (Math.random() - 0.5) * 2.4;
    const debris = explosion && i % 4 === 1;
    const speed = smoke ? 28 + Math.random() * 50 : debris ? 80 + Math.random() * 100 : 95 + Math.random() * 240;
    const life = smoke ? 0.5 + Math.random() * 0.4 : debris ? 0.62 : 0.15 + Math.random() * 0.29;
    state.run.particles.push(Object.assign(particlePool.acquire(), {
      x, y, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, life, duration: life,
      size: smoke ? 13 + Math.random() * 22 : 2 + Math.random() * 5,
      color: smoke ? '#8b9098' : i % 4 === 0 ? '#fff2dd' : color,
      angle: heading, spin: (Math.random() - 0.5) * 14, smoke, debris
    }));
  }
}

function hitEffect(enemy, amount, x, y, angle) {
  spawnParticles(x, y, enemy.color ?? coral, amount ? 4 : 7, angle === undefined ? undefined : angle + Math.PI);
  if (state.settings.damageNumbers && amount > 0 && state.run.damageLabels.length < 72) {
    state.run.damageLabels.push({ x, y: y - 10, value: amount, color: enemy.color ?? '#fff2dd', life: 0.6 });
  }
}

function recordBulletTrail(bullet, dt) {
  if (!effectsActive()) return;
  bullet.trailTimer -= dt;
  if (bullet.trailTimer > 0) return;
  const trail = bullet.trail;
  const index = bullet.trailHead * 2;
  trail[index] = bullet.x;
  trail[index + 1] = bullet.y;
  bullet.trailHead = (bullet.trailHead + 1) % (trail.length / 2);
  bullet.trailCount = Math.min(trail.length / 2, bullet.trailCount + 1);
  bullet.trailTimer += 1 / 120;
}

const trailOpacity = [0.61, 0.32, 0.14];

function drawBulletTrails(group, weapon, radius) {
  const rail = weapon.trailStyle === 'rail';
  const plasma = weapon === weapons.plasma;
  const smoke = !plasma && weapon.trailStyle === 'smoke';
  const arc = weapon === weapons.arc;
  const stride = rail || smoke || arc ? 4 : weapon === weapons.shotgun ? 1 : 2;
  ctx.save();
  if (weapon === weapons.cryo) ctx.setLineDash([4, 4]);
  ctx.strokeStyle = state.player.build.fireTrail ? '#ffa25d' : weapon.color;
  ctx.fillStyle = state.player.build.fireTrail ? '#c97950' : weapon === weapons.homing ? '#c99aff' : '#a0a5b1';
  ctx.lineCap = 'round';
  const thickness = plasma ? 2.8 : rail ? 1.8 : arc ? 0.6 : 1.25;
  for (let layer = 0; layer < trailOpacity.length; layer++) {
    ctx.lineWidth = radius * thickness * (1 - layer * 0.32);
    ctx.globalAlpha = trailOpacity[layer] * (plasma ? 0.94 : smoke ? 0.4 : 1);
    ctx.beginPath();
    const from = layer * stride;
    for (const bullet of group) {
      const { trail, trailCount, trailHead } = bullet;
      if (from >= trailCount) continue;
      const slots = trail.length / 2;
      const first = (trailHead - from + slots) % slots * 2;
      const last = Math.min(trailCount, from + stride);
      if (smoke) {
        const index = (trailHead - last + slots) % slots * 2;
        const size = plasma ? radius * (1.9 - layer * 0.55) : radius + 3 + layer * 2.5;
        ctx.moveTo(trail[index] + size, trail[index + 1]);
        ctx.arc(trail[index], trail[index + 1], size, 0, Math.PI * 2);
        continue;
      }
      const nx = arc ? -Math.sin(bullet.angle) : 0;
      const ny = arc ? Math.cos(bullet.angle) : 0;
      const start = arc && from ? Math.sin((from - 1) * 3.7 + state.run.waveTime * 55) * 5 : 0;
      ctx.moveTo(from ? trail[first] + nx * start : bullet.x, from ? trail[first + 1] + ny * start : bullet.y);
      for (let i = from; i < last; i++) {
        const index = (trailHead - i - 1 + slots) % slots * 2;
        const crackle = arc ? Math.sin(i * 3.7 + state.run.waveTime * 55) * 5 : 0;
        ctx.lineTo(trail[index] + nx * crackle, trail[index + 1] + ny * crackle);
      }
    }
    if (smoke) ctx.fill();
    else ctx.stroke();
  }
  ctx.restore();
}

function addRailAfterglow(bullet) {
  if (!effectsActive() || bullet.weapon.trailStyle !== 'rail' || !bullet.trailCount) return;
  const index = ((bullet.trailHead - bullet.trailCount + 12) % 12) * 2;
  if (state.run.railFlashes.length >= 32) state.run.railFlashes.shift();
  state.run.railFlashes.push({ x: bullet.trail[index], y: bullet.trail[index + 1], endX: bullet.x, endY: bullet.y,
    radius: bullet.radius, color: bullet.weapon.color, life: 0.12 });
}

function drawRailAfterglow() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const rail of state.run.railFlashes) {
    ctx.globalAlpha = rail.life * 4;
    ctx.lineWidth = rail.radius * 1.8;
    ctx.strokeStyle = rail.color;
    ctx.beginPath();
    ctx.moveTo(rail.x, rail.y);
    ctx.lineTo(rail.endX, rail.endY);
    ctx.stroke();
  }
  ctx.restore();
}

const exhaustSprites = new Map();
function exhaustSprite(color) {
  if (exhaustSprites.has(color)) return exhaustSprites.get(color);
  const sprite = document.createElement('canvas');
  sprite.width = 96;
  sprite.height = 40;
  const paint = sprite.getContext('2d');
  const plume = paint.createLinearGradient(0, 0, 96, 0);
  plume.addColorStop(0, 'transparent');
  plume.addColorStop(0.65, color);
  plume.addColorStop(1, '#ffffff');
  paint.fillStyle = plume;
  paint.beginPath();
  paint.moveTo(0, 20);
  paint.quadraticCurveTo(64, 15, 96, 4);
  paint.lineTo(96, 36);
  paint.quadraticCurveTo(64, 25, 0, 20);
  paint.fill();
  paint.fillStyle = '#ffffffdf';
  paint.beginPath();
  paint.moveTo(40, 20);
  paint.lineTo(96, 12);
  paint.lineTo(96, 28);
  paint.fill();
  exhaustSprites.set(color, sprite);
  return sprite;
}

function drawEngine(x, y, length, width, color, phase) {
  const flame = length * (1 + 0.11 * Math.sin(state.run.waveTime * 39 + phase)
    + 0.06 * Math.sin(state.run.waveTime * 67 - phase));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= 0.48;
  ctx.drawImage(glowSprite(color), x - flame * 1.15, y - width * 1.5, flame * 1.55, width * 3);
  ctx.globalAlpha *= 2;
  ctx.drawImage(exhaustSprite(color), x - flame, y - width / 2, flame, width);
  ctx.restore();
}

function drawExplosion(wave, progress) {
  const radius = Math.max(20, wave.radius);
  const heat = (1 - progress) ** 2;
  const spread = radius * Math.sqrt(progress);
  drawGlow(wave.x, wave.y, radius + spread, '#ff631d', heat * 0.85);
  for (let i = 0; i < 6; i++) {
    const angle = wave.x + i * 2.4;
    const offset = spread * (0.32 + i * 0.11);
    drawGlow(wave.x + Math.cos(angle) * offset, wave.y + Math.sin(angle) * offset,
      radius * (0.3 + progress * 0.45), i % 2 ? '#ffae48' : '#ff591c', heat);
  }
  drawGlow(wave.x, wave.y, radius * 0.75, '#fff5cb', Math.max(0, 1 - progress * 2));
}

function drawParticles() {
  ctx.save();
  for (const p of state.run.particles) {
    if (!p.smoke) continue;
    const fade = p.life / p.duration;
    drawGlow(p.x, p.y, p.size * (1.55 - fade), '#101521', fade * (1 - fade) * 1.8);
    if (fade > 0.66) drawGlow(p.x, p.y, p.size, '#ff782b', (fade - 0.66) * 0.65);
  }
  ctx.beginPath();
  for (const particle of state.run.particles) {
    const fade = particle.life / particle.duration;
    if (!particle.debris) continue;
    const angle = particle.angle + particle.spin * (particle.duration - particle.life);
    const size = particle.size * Math.sqrt(fade) * 1.65;
    const cos = Math.cos(angle) * size;
    const sin = Math.sin(angle) * size;
    ctx.moveTo(particle.x, particle.y);
    ctx.lineTo(particle.x + cos, particle.y + sin);
    ctx.lineTo(particle.x - sin * 0.6, particle.y + cos * 0.6);
    ctx.closePath();
  }
  ctx.globalAlpha = 0.84;
  ctx.fillStyle = '#455468';
  ctx.fill();
  ctx.strokeStyle = '#ffb566';
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  for (const p of state.run.particles) {
    if (p.smoke || p.debris) continue;
    const fade = p.life / p.duration;
    const width = p.size * 0.21 * fade;
    const x = Math.sin(p.angle) * width;
    const y = Math.cos(p.angle) * width;
    ctx.moveTo(p.x - x, p.y + y);
    ctx.lineTo(p.x + x, p.y - y);
    ctx.lineTo(p.x - p.vx * 0.049 * fade, p.y - p.vy * 0.049 * fade);
    ctx.closePath();
  }
  ctx.fillStyle = '#ffdf9a';
  ctx.fill();
  // Soft additive bloom on spark particles, capped to keep big fights cheap.
  if (state.run.particles.length < 160) {
    for (const particle of state.run.particles) {
      if (particle.smoke) continue;
      const fade = particle.life / particle.duration;
      drawGlow(particle.x, particle.y, particle.size * 2.6, particle.color, fade * 0.3);
    }
  }
  ctx.restore();
}

function drawDamageTint() {
  if (state.run.damageFlash > 0) {
    const { width } = canvas;
    ctx.save();
    ctx.globalAlpha = state.run.damageFlash * 3;
    const left = ctx.createLinearGradient(0, 0, width * 0.18, 0);
    left.addColorStop(0, '#ff507f');
    left.addColorStop(1, 'transparent');
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, width * 0.18, height);
    const right = ctx.createLinearGradient(width, 0, width * 0.82, 0);
    right.addColorStop(0, '#65d9ff');
    right.addColorStop(1, 'transparent');
    ctx.fillStyle = right;
    ctx.fillRect(width * 0.82, 0, width * 0.18, height);
    ctx.restore();
  }
}

export { spaceBackdrops, shotFlash, drawShotFlashes, maxParticles, shakeDuration, shakeScreen, effectsActive, glowSprite, drawGlow, drawArenaFrame, drawFloor, drawFirePatches, drawFlightTrail, spawnParticles, hitEffect, recordBulletTrail, drawBulletTrails, addRailAfterglow, drawRailAfterglow, exhaustSprite, drawEngine, drawExplosion, drawParticles, drawDamageTint };
