'use strict';

const glowSprites = new Map();
const spaceBackdrops = new Map();
const damageLabels = [];
const railFlashes = [];
const maxParticles = 320;
const shakeDuration = 0.14;
let shakeTime = 0;
let shakeStrength = 0;

function shakeScreen(strength) {
  if (!effectsActive()) return;
  shakeStrength = Math.max(shakeTime > 0 ? shakeStrength * shakeTime / shakeDuration : 0, strength);
  shakeTime = shakeDuration;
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
  return settings.effects && !reducedMotion?.matches;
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
  if (!spaceBackdrops.has(activeSector)) {
    if (spaceBackdrops.size >= 3) spaceBackdrops.delete(spaceBackdrops.keys().next().value);
    spaceBackdrops.set(activeSector, createSpaceBackdrop(theme, arenaLayouts.indexOf(activeSector)));
  }
  const { image, clouds, marginX, marginY } = spaceBackdrops.get(activeSector);
  // Keep the entire canvas covered at every point in the drift.
  const driftX = animate ? marginX * (0.46 * Math.sin(runClock * 0.18) - 0.44 * flightX) : 0;
  const driftY = animate ? marginY * (0.42 * Math.sin(runClock * 0.13) - 0.44 * flightY) : 0;
  ctx.drawImage(image, Math.round(driftX * 0.42) - marginX, Math.round(driftY * 0.42) - marginY);
  ctx.drawImage(clouds, Math.round(driftX) - marginX, Math.round(driftY) - marginY, image.width, image.height);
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
  const flightX = player.x - (arenaBounds.left + canvas.width / 2);
  const flightY = player.y - height / 2;
  drawSpaceBackdrop(theme, animate, flightX * 2 / canvas.width, flightY * 2 / height);
  if (animate) drawSpaceStars(runClock, flightX, flightY);
  else drawSpaceStars(0, 0, 0);
  drawArenaFrame(theme.accent);
}

function drawFirePatches(animate) {
  if (!firePatches.length) return;
  const { fire } = gameArt;
  const cellWidth = 160;
  const cellHeight = 96;
  const flameWidth = firePatchRadius * 2.45;
  const flameHeight = flameWidth * cellHeight / cellWidth;
  ctx.save();
  for (const { x, y, angle, life } of firePatches) {
    const remaining = life / firePatchLifetime;
    const phase = Math.min(2, (1 - remaining) * 2.35);
    const stage = Math.floor(phase);
    const mix = phase - stage;
    const opacity = 0.35 + remaining * 0.65;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (fire) {
      ctx.globalAlpha = opacity * (animate ? 1 - mix : 1);
      ctx.drawImage(fire, stage * cellWidth, 0, cellWidth, cellHeight,
        -flameWidth / 2, -flameHeight / 2, flameWidth, flameHeight);
      if (animate && mix > 0) {
        ctx.globalAlpha = opacity * mix;
        ctx.drawImage(fire, (stage + 1) * cellWidth, 0, cellWidth, cellHeight,
          -flameWidth / 2, -flameHeight / 2, flameWidth, flameHeight);
      }
    } else {
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = remaining > 0.4 ? '#ff9251' : '#c45e35';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, 3);
      ctx.quadraticCurveTo(-3, -5, 11, 0);
      ctx.moveTo(-7, 6);
      ctx.lineTo(3, 4);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function spawnParticles(x, y, color, count, angle, smoke = false) {
  if (!effectsActive()) return;
  for (let i = 0; i < count && particles.length < maxParticles; i++) {
    const heading = angle === undefined ? Math.random() * Math.PI * 2 : angle + (Math.random() - 0.5) * 2.4;
    const speed = smoke ? 18 + Math.random() * 52 : 35 + Math.random() * 160;
    const life = smoke ? 0.42 + Math.random() * 0.35 : 0.15 + Math.random() * 0.29;
    particles.push(Object.assign(particlePool.acquire(), {
      x, y, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, life, duration: life,
      size: smoke ? 13 + Math.random() * 22 : 2 + Math.random() * 5,
      color: smoke ? '#8b9098' : i % 4 === 0 ? '#fff2dd' : color,
      angle: heading, spin: (Math.random() - 0.5) * 14, smoke
    }));
  }
}

function hitEffect(enemy, amount, x, y, angle) {
  spawnParticles(x, y, enemy.color ?? coral, amount ? 4 : 7, angle === undefined ? undefined : angle + Math.PI);
  if (settings.damageNumbers && amount > 0 && damageLabels.length < 72) {
    damageLabels.push({ x, y: y - 10, value: amount, color: enemy.color ?? '#fff2dd', life: 0.6 });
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
  const smoke = weapon.trailStyle === 'smoke';
  const stride = rail || smoke ? 4 : 2;
  ctx.strokeStyle = build.fireTrail ? '#ffa25d' : weapon.color;
  ctx.fillStyle = build.fireTrail ? '#c97950' : '#a0a5b1';
  ctx.lineWidth = radius * (rail ? 1.8 : 1);
  for (let layer = 0; layer < trailOpacity.length; layer++) {
    ctx.globalAlpha = trailOpacity[layer] * (smoke ? 0.4 : 1);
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
        const size = radius + 3 + layer * 2.5;
        ctx.moveTo(trail[index] + size, trail[index + 1]);
        ctx.arc(trail[index], trail[index + 1], size, 0, Math.PI * 2);
        continue;
      }
      ctx.moveTo(from ? trail[first] : bullet.x, from ? trail[first + 1] : bullet.y);
      for (let i = from; i < last; i++) {
        const index = (trailHead - i - 1 + slots) % slots * 2;
        ctx.lineTo(trail[index], trail[index + 1]);
      }
    }
    if (smoke) ctx.fill();
    else ctx.stroke();
  }
}

function addRailAfterglow(bullet) {
  if (!effectsActive() || bullet.weapon.trailStyle !== 'rail' || !bullet.trailCount) return;
  const index = ((bullet.trailHead - bullet.trailCount + 12) % 12) * 2;
  if (railFlashes.length >= 32) railFlashes.shift();
  railFlashes.push({ x: bullet.trail[index], y: bullet.trail[index + 1], endX: bullet.x, endY: bullet.y,
    radius: bullet.radius, color: bullet.weapon.color, life: 0.12 });
}

function drawRailAfterglow() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const rail of railFlashes) {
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

function drawEngine(length, color) {
  const flame = length * (0.77 + 0.23 * Math.sin(waveTime * 90));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(-13, 0, flame, color, 0.34);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.lineTo(-10 - flame, 0);
  ctx.lineTo(-8, 4);
  ctx.fill();
  ctx.restore();
}

function drawParticles() {
  ctx.beginPath();
  for (const particle of particles) {
    const fade = particle.life / particle.duration;
    if (particle.smoke) {
      drawGlow(particle.x, particle.y, particle.size * (1.3 - fade * 0.55), particle.color, fade * 0.24);
      continue;
    }
    const angle = particle.angle + particle.spin * (particle.duration - particle.life);
    const size = particle.size * fade;
    const cos = Math.cos(angle) * size;
    const sin = Math.sin(angle) * size;
    ctx.moveTo(particle.x, particle.y);
    ctx.lineTo(particle.x + cos, particle.y + sin);
    ctx.lineTo(particle.x - sin * 0.6, particle.y + cos * 0.6);
    ctx.closePath();
  }
  ctx.globalAlpha = 0.84;
  ctx.fillStyle = '#ffe4cc';
  ctx.fill();
  // Soft additive bloom on spark particles, capped to keep big fights cheap.
  if (particles.length < 160) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of particles) {
      if (particle.smoke) continue;
      const fade = particle.life / particle.duration;
      drawGlow(particle.x, particle.y, particle.size * 2.6, particle.color, fade * 0.3);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawDamageTint() {
  if (damageFlash > 0) {
    const { width } = canvas;
    ctx.save();
    ctx.globalAlpha = damageFlash * 3;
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
