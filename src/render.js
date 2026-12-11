'use strict';

let playerPaint;
function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  if (playing && shield > 0) drawPlayerShield();
  ctx.rotate(player.angle);
  if (effectsActive() && damageFlash > 0) {
    const offset = damageFlash * 34;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = damageFlash * 2.5;
    ctx.strokeStyle = '#ff507f';
    ctx.translate(0, -offset);
    tracePlayer();
    ctx.stroke();
    ctx.strokeStyle = '#65d9ff';
    ctx.translate(0, offset * 2);
    tracePlayer();
    ctx.stroke();
    ctx.restore();
  }
  if (invulnerable > 0) {
    ctx.globalAlpha = !effectsActive() ? 0.8 : 0.55 + 0.4 * Math.abs(Math.sin(invulnerable * 22));
  }
  if (effectsActive()) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(-5, 0, 29, mint, 0.22 * ctx.globalAlpha);
    ctx.restore();
    drawEngine(dashTime > 0 ? 31 : 15, mint);
  }
  const weapon = build?.weapon ?? 'pulse';
  if (!drawPlayerModel(ctx, false, shipReflection(player))) drawPlayerHull();
  drawMountedWeapon(ctx, weapon, weapon === 'beam' && playerBeam.overheated);
  ctx.restore();
}

function drawPlayerShield() {
  const radius = Math.max(26, player.radius + 13);
  const step = Math.PI / (maxShield - 1);
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = shield === 1 ? '#ffc382' : '#93e9ff';
  ctx.globalAlpha = invulnerable > 0 ? 0.95 : 0.65;
  ctx.beginPath();
  for (let i = 0; i < shield; i++) {
    const row = Math.floor(i / 6);
    const angle = Math.PI / 2 + (row ? 1 : -1) * (i % 6 + 0.5) * step;
    ctx.moveTo(Math.cos(angle - 0.065) * radius, Math.sin(angle - 0.065) * radius);
    ctx.arc(0, 0, radius, angle - 0.065, angle + 0.065);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPlayerModel(paint, showcase = false, reflection) {
  // Keep the larger hull's nose at the existing projectile origin.
  paint.save();
  paint.translate(-4.5, 0);
  const detail = showcase ? gameArt.showcase : null;
  const drawn = Boolean(detail) || drawShipSprite('player', 55, paint, reflection);
  if (detail) paint.drawImage(detail, -27.5, -27.5, 55, 55);
  if (drawn) {
    paint.fillStyle = '#d9fff6';
    paint.fillRect(-12, -16, 4, 3);
    paint.fillRect(-12, 13, 4, 3);
  }
  paint.restore();
  return drawn;
}

function drawMenuShip(weapon) {
  const paint = menuShip.getContext('2d');
  if (!paint) return;
  const { width: w, height: h } = menuShip;
  paint.clearRect(0, 0, w, h);
  if (!gameArt.ships && !gameArt.showcase) return;
  paint.save();
  paint.translate(w / 2, h / 2);
  paint.rotate(-0.54);
  paint.scale(5, 5);
  drawPlayerModel(paint, true);
  drawMountedWeapon(paint, weapon);
  paint.restore();
}

function drawPlayerHull() {
  if (!playerPaint) {
    playerPaint = ctx.createLinearGradient(0, -16, 0, 16);
    playerPaint.addColorStop(0, '#dbfff4');
    playerPaint.addColorStop(0.48, '#416f7b');
    playerPaint.addColorStop(1, '#1a3744');
  }
  ctx.fillStyle = playerPaint;
  ctx.strokeStyle = mint;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  tracePlayer();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#101d2a';
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(1, 4.5);
  ctx.lineTo(-5, 0);
  ctx.lineTo(1, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = weapons[build?.weapon ?? 'pulse'].color;
  ctx.fillRect(0, -1.5, 7, 3);
  ctx.fillRect(-10, -9, 3, 3);
  ctx.fillRect(-10, 6, 3, 3);
}

function tracePlayer() {
  ctx.beginPath();
  ctx.moveTo(23, 0);
  ctx.lineTo(2, 8);
  ctx.lineTo(-6, 15);
  ctx.lineTo(-15, 11);
  ctx.lineTo(-10, 4);
  ctx.lineTo(-13, 0);
  ctx.lineTo(-10, -4);
  ctx.lineTo(-15, -11);
  ctx.lineTo(-6, -15);
  ctx.lineTo(2, -8);
  ctx.closePath();
}

function drawEnemy(enemy) {
  const definition = droneTypes[enemy.type] ?? droneTypes.standard;
  ctx.save();
  const linked = enemy.supportTarget;
  if (linked?.health > 0 && !enemy.statuses?.stun && Math.hypot(enemy.x - linked.x, enemy.y - linked.y) < 160) {
    ctx.strokeStyle = enemy.color;
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(enemy.x, enemy.y);
    ctx.lineTo(linked.x, linked.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  if (enemy.type === 'kamikaze') {
    const warning = enemy.cooldown < 0.4;
    drawGlow(enemy.x, enemy.y, warning ? 39 : 27, '#ff342a', warning ? 0.95 : 0.62);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ff6551';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (enemy.elite) {
    ctx.strokeStyle = enemy.color;
    ctx.lineWidth = 2;
    ctx.setLineDash(enemy.elite === 'plated' ? [10, 4] : [3, 5]);
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = enemy.color;
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(enemy.elite === 'plated' ? 'Бронированный' : 'Регенерирующий', enemy.x, enemy.y - enemy.radius - 11);
    const barWidth = enemy.radius * 1.5;
    ctx.fillRect(enemy.x - barWidth / 2, enemy.y + enemy.radius + 10, barWidth * enemy.health / enemy.maxHealth, 2);
  }
  ctx.translate(enemy.x, enemy.y);
  ctx.rotate(enemy.angle);
  ctx.scale(enemy.radius / 14, enemy.radius / 14);
  if (effectsActive() && !enemy.statuses?.stun) drawEngine(8 + enemy.speed / 35, enemy.color ?? coral);
  ctx.fillStyle = enemy.flash > 0 ? '#fff7ed' : '#232832';
  ctx.strokeStyle = enemy.color ?? coral;
  ctx.lineWidth = 2;
  if (drawShipSprite(enemy.type ?? 'standard', enemy.type === 'boss' ? 29 : 38, ctx, shipReflection(enemy))) {
    ctx.fillStyle = enemy.flash > 0 ? '#fff7ed' : (enemy.color ?? coral);
    if (enemy.type === 'armored') {
      for (let i = 0; i < enemy.health; i++) ctx.fillRect(-6 + i * 5, -1.5, 3, 3);
    } else if (enemy.type === 'barrier') {
      ctx.fillStyle = barrierShieldDown(enemy) ? '#33444f' : enemy.color;
      ctx.fillRect(11, -7, 3, 14);
      const heatedHeight = barrierHeat(enemy) * 14;
      ctx.fillStyle = '#ffae65';
      ctx.fillRect(11, 7 - heatedHeight, 3, heatedHeight);
    } else {
      ctx.fillRect(4, -2, 6, 4);
    }
    if (enemy.type === 'kamikaze') {
      ctx.fillRect(-6, -6, 4, 3);
      ctx.fillRect(-6, 3, 4, 3);
    }
  } else {
    definition.draw(enemy);
  }
  ctx.restore();
  definition.drawOuter?.(enemy);
  let offset = 0;
  for (const type in enemy.statuses) {
    ctx.fillStyle = enemyStatuses[type].color;
    ctx.fillRect(enemy.x - 7 + offset, enemy.y + enemy.radius + 5, 5, 3);
    offset += 7;
  }
}

function drawBossShield(enemy) {
  const { x, y, radius } = enemy;
  const rotating = enemy.shieldMode === 'rotating';
  const open = rotating || enemy.vulnerableTime > 0;
  const openAngle = rotating ? enemy.shieldAngle : enemy.angle;
  const opening = open ? bossOpening : 0;
  ctx.lineWidth = 5;
  ctx.strokeStyle = bossColor;
  ctx.beginPath();
  ctx.arc(x, y, radius + 3, openAngle + opening, openAngle + 2 * Math.PI - opening);
  ctx.stroke();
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
}

function drawAimReticle() {
  if (!playing || interrupt.open || settingsDialog.open || hangarDialog.open) return;
  const directional = keyboardAngle !== null || touchAimAngle !== null;
  if (!directional && !pointer.inside) return;
  let { x, y } = pointer;
  if (directional) {
    const dx = Math.cos(player.angle) * 76;
    const dy = Math.sin(player.angle) * 76;
    const extent = arenaContact({ x: player.x, y: player.y, radius: 17 }, dx, dy)?.time ?? 1;
    x = player.x + dx * extent;
    y = player.y + dy * extent;
  }
  const radius = directional ? 8 : 10;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(dx * (radius + 2), dy * (radius + 2));
    ctx.lineTo(dx * (radius + 8), dy * (radius + 8));
  }
  ctx.strokeStyle = '#091017';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#edfffa';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#edfffa';
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();
}

function drawCapturePoint(accent) {
  const { x, y, radius } = capturePoint;
  ctx.save();
  if (effectsActive()) {
    drawGlow(x, y, radius * 1.7, accent, 0.16 + 0.06 * Math.sin(waveTime * 3));
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 3;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, Math.min(1, objectiveTime / objectiveDuration) * Math.PI * 2 - Math.PI / 2);
  ctx.stroke();
  // Slowly rotating inner ring gives the zone a sense of energy.
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 12]);
  ctx.lineDashOffset = effectsActive() ? -waveTime * 22 : 0;
  ctx.beginPath();
  ctx.arc(x, y, radius - 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawAttacks() {
  ctx.save();
  for (const mine of mines) drawMineWarning(mine);
  for (const enemy of enemies) {
    if (enemy.windup > 0 && enemy.health > 0) drawWindupWarning(enemy);
  }
  for (const beam of beams) {
    ctx.globalAlpha = 0.4 + beam.life * 2.5;
    ctx.beginPath();
    ctx.moveTo(beam.x, beam.y);
    ctx.lineTo(beam.x + beam.dx, beam.y + beam.dy);
    ctx.strokeStyle = laserColor;
    ctx.lineWidth = laserWidth;
    ctx.stroke();
    ctx.strokeStyle = '#fff2ff';
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMineWarning(mine) {
  const progress = Math.max(0, Math.min(1, 1 - mine.time / mineFuse));
  const color = progress > 0.75 ? '#ff8667' : droneTypes.miner.color;
  const { x, y } = mine;
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, mineRadius, 0, Math.PI * 2);
  ctx.globalAlpha = 0.08 + 0.09 * progress;
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#281b25';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.setLineDash([5, 7]);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, mineRadius - 3, -Math.PI / 2, -Math.PI / 2 + progress * 2 * Math.PI);
  ctx.stroke();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#211b22';
  ctx.fillRect(-8, -8, 16, 16);
  ctx.strokeRect(-8, -8, 16, 16);
  ctx.fillStyle = color;
  ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();
}

function drawWindupWarning(enemy) {
  const laser = usesLaser(enemy);
  const color = laser ? laserColor : attackColor;
  const span = laser ? laserWidth / 2 : 5;
  const progress = Math.max(0, Math.min(1, 1 - enemy.windup / windupDuration(enemy)));
  ctx.save();
  ctx.strokeStyle = color;
  for (const offset of volleyOffsets(enemy)) {
    drawAttackLane(attackRay(enemy, offset, span), laser, color, progress);
  }
  ctx.globalAlpha = 0.88;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(enemy.x, enemy.y, enemy.radius + 8, -Math.PI / 2, -Math.PI / 2 + progress * 2 * Math.PI);
  ctx.stroke();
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

function drawHostileProjectiles() {
  if (enemyShots.length === 0) return;
  ctx.save();
  if (enemyShots.length < 70 && effectsActive()) {
    // Hot halo around hostile shots makes them readable against bright decks.
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, radius } of enemyShots) drawGlow(x, y, radius * 4.6, attackColor, 0.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = attackColor;
  ctx.strokeStyle = '#240e20';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const { x, y, vx, vy, radius } of enemyShots) {
    const speed = Math.hypot(vx, vy);
    const ax = speed > 0 ? vx / speed * radius : radius;
    const ay = speed > 0 ? vy / speed * radius : 0;
    ctx.moveTo(x + ax * 1.12, y + ay * 1.12);
    ctx.lineTo(x - ay * 0.85, y + ax * 0.85);
    ctx.lineTo(x - ax * 2.6, y - ay * 2.6);
    ctx.lineTo(x + ay * 0.85, y - ax * 0.85);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.fill();
  drawProjectileDiscs(enemyShots, '#fff3fa', 0.49);
  ctx.restore();
}

const projectileGroups = new Map(Object.values(weapons).map((weapon) => [weapon, []]));

function drawProjectiles(animate) {
  ctx.save();
  ctx.globalCompositeOperation = animate ? 'lighter' : 'source-over';
  const crowded = bullets.length + enemyShots.length >= 90;
  for (const bullet of bullets) {
    projectileGroups.get(bullet.weapon).push(bullet);
  }
  for (const [weapon, group] of projectileGroups) {
    if (group.length === 0) continue;
    if (animate) {
      drawBulletTrails(group, weapon, group[0].radius);
      drawProjectileGlow(group, weapon.color, crowded);
    }
    drawProjectileDiscs(group, weapon.color);
    group.length = 0;
  }
  ctx.restore();
}

function drawProjectileGlow(group, color, crowded) {
  if (group.length === 0) return;
  if (crowded) {
    drawProjectileDiscs(group, color, 2.45, 0.19);
    return;
  }
  const sprite = glowSprite(color);
  ctx.globalAlpha = 0.65;
  for (const shot of group) {
    const extent = shot.radius * 4.5;
    ctx.drawImage(sprite, Math.round(shot.x - extent), Math.round(shot.y - extent), extent * 2, extent * 2);
  }
}

function drawProjectileDiscs(group, color, scale = 1, alpha = 1) {
  if (group.length === 0) return;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (const shot of group) {
    const radius = shot.radius * scale;
    ctx.moveTo(shot.x + radius, shot.y);
    ctx.arc(shot.x, shot.y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawPlayerBeam(animate) {
  if (!playerBeam.visible) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(playerBeam.x, playerBeam.y);
  ctx.lineTo(playerBeam.endX, playerBeam.endY);
  if (animate) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#ffae58';
    ctx.lineWidth = build.bulletRadius * 5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = weapons.beam.color;
  ctx.lineWidth = Math.max(3, build.bulletRadius + 1);
  ctx.stroke();
  ctx.restore();
}

function drawBossHud(uiWidth, inset) {
  const boss = enemies.find((enemy) => enemy.type === 'boss');
  if (!boss) return;
  ctx.save();
  ctx.fillStyle = '#211b32';
  ctx.fillRect(uiWidth / 2 - 235, inset + 32, 470, 13);
  ctx.fillStyle = bossColor;
  ctx.fillRect(uiWidth / 2 - 235, inset + 32, 470 * boss.health / boss.maxHealth, 13);
  ctx.textAlign = 'center';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(boss.name ?? 'Страж сектора', uiWidth / 2, inset + 75);
  ctx.restore();
}

let waveBanner;
let waveBannerKey;
function drawWaveBanner(accent, animate, uiWidth, inset) {
  const heading = `Волна ${level} · ${wave.label}`;
  const instruction = wave.objective === 'capture' ? 'Удерживай центральную зону'
    : wave.objective === 'survive' ? `Продержись ${objectiveDuration} с` : 'Уничтожь всех дронов';
  const key = heading + instruction + accent;
  if (waveBannerKey !== key) {
    waveBanner = document.createElement('canvas');
    waveBanner.width = 1000;
    waveBanner.height = 105;
    const paint = waveBanner.getContext('2d');
    paint.textAlign = 'center';
    paint.font = '800 48px system-ui, sans-serif';
    paint.fillStyle = accent;
    paint.fillText(heading, 500, 48);
    paint.font = '600 30px system-ui, sans-serif';
    paint.fillStyle = '#e6edf2';
    paint.fillText(instruction, 500, 90);
    waveBannerKey = key;
  }
  ctx.save();
  ctx.globalAlpha = animate ? Math.min(1, (2.7 - waveTime) * 2) : 1;
  const bannerWidth = Math.min(waveBanner.width, uiWidth - 32);
  ctx.drawImage(waveBanner, (uiWidth - bannerWidth) / 2, inset + 52,
    bannerWidth, waveBanner.height * bannerWidth / waveBanner.width);
  ctx.restore();
}

function drawArenaLabels(accent, animate) {
  const portrait = portraitView?.matches;
  const uiWidth = portrait ? height : canvas.width;
  const inset = portrait ? 95 : 0;
  ctx.save();
  if (portrait) {
    ctx.translate(0, height);
    ctx.rotate(-Math.PI / 2);
  }
  if (settings.damageNumbers) {
    ctx.textAlign = 'center';
    ctx.font = '800 21px system-ui, sans-serif';
    for (const number of damageLabels) {
      ctx.globalAlpha = animate ? Math.min(1, number.life * 3) : 1;
      ctx.fillStyle = number.color;
      const x = portrait ? height - number.y : number.x - arenaBounds.left;
      const y = portrait ? number.x : number.y;
      ctx.fillText(String(number.value), x, y - (animate ? (0.6 - number.life) * 55 : 0));
    }
    ctx.globalAlpha = 1;
  }
  drawBossHud(uiWidth, inset);
  if (playing && waveTime < 2.7) drawWaveBanner(accent, animate, uiWidth, inset);
  ctx.restore();
}

let vignetteCanvas;
let vignetteKey;
function drawVignette(accent) {
  const w = canvas.width;
  const key = w + accent;
  if (vignetteKey !== key) {
    vignetteCanvas = document.createElement('canvas');
    vignetteCanvas.width = w;
    vignetteCanvas.height = height;
    const paint = vignetteCanvas.getContext('2d');
    const radius = Math.hypot(w, height) / 2;
    const dark = paint.createRadialGradient(w / 2, height / 2, radius * 0.42, w / 2, height / 2, radius);
    dark.addColorStop(0, 'transparent');
    dark.addColorStop(0.7, '#03060c55');
    dark.addColorStop(1, '#02040ab8');
    paint.fillStyle = dark;
    paint.fillRect(0, 0, w, height);
    const tint = paint.createRadialGradient(w / 2, height / 2, radius * 0.7, w / 2, height / 2, radius * 1.05);
    tint.addColorStop(0, 'transparent');
    tint.addColorStop(1, accent + '2a');
    paint.fillStyle = tint;
    paint.fillRect(0, 0, w, height);
    vignetteKey = key;
  }
  ctx.drawImage(vignetteCanvas, 0, 0);
}

function draw() {
  const theme = activeSector.theme;
  const { accent } = theme;
  const animate = effectsActive();
  if (welcome.hidden) {
    drawStationDeck(theme);
    ctx.clearRect(0, 0, canvas.width, height);
    drawArenaFrame(accent);
  } else {
    if (!stationDeck.hidden) stationDeck.hidden = true;
    drawFloor(theme, animate);
  }
  updateSectorLights(theme, animate);
  ctx.save();
  const strength = animate ? shakeTime / shakeDuration * shakeStrength : 0;
  ctx.translate(-arenaBounds.left + Math.sin(shakeTime * 210) * strength,
    Math.cos(shakeTime * 170) * strength);
  drawSectorLightSpill(animate);
  if (wave.objective === 'capture') drawCapturePoint(accent);
  drawFirePatches(animate);
  for (const pool of poisonPools) {
    drawGlow(pool.x, pool.y, pool.radius, '#91e854', Math.min(0.6, pool.life));
    ctx.globalAlpha = 1;
  }
  drawCover(theme);
  activeSector.onDraw();
  drawCoverEdges();
  drawMission();
  for (const portal of portals) {
    if (portal.edge !== undefined) {
      ctx.save();
      ctx.translate(portal.x, portal.y);
      ctx.rotate([Math.PI / 2, -Math.PI / 2, 0, Math.PI][portal.edge]);
      ctx.fillStyle = portal.color;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(3, -9);
      ctx.lineTo(3, 9);
      ctx.fill();
      ctx.restore();
    }
    if (!animate) continue;
    ctx.globalAlpha = portal.life / 0.36;
    ctx.strokeStyle = portal.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, 34 - portal.life * 64, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = mint;
  for (const trail of trails) {
    ctx.globalAlpha = trail.life / 0.22 * (trail.dash ? 0.65 : 0.38);
    ctx.beginPath();
    ctx.arc(trail.x, trail.y, trail.life * (trail.dash ? 46 : 24), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const enemy of enemies) drawShipShadow(enemy, enemy.radius);
  drawShipShadow(player, Math.max(16, player.radius));
  for (const enemy of enemies) drawEnemy(enemy);
  drawPlayer();
  drawPlayerBeam(animate);
  if (animate) drawRailAfterglow();
  drawProjectiles(animate);
  ctx.lineWidth = 2;
  for (const shockwave of shockwaves) {
    if (shockwave.age < 0 || (!animate && !shockwave.essential)) continue;
    const progress = shockwave.age / shockwaveDuration;
    if (animate) {
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(shockwave.x, shockwave.y, shockwave.radius * (0.6 + progress), shockwave.color, (1 - progress) ** 3 * 0.22);
      const flash = Math.max(0, 1 - shockwave.age / 0.085);
      if (shockwave.flash && flash > 0) {
        drawGlow(shockwave.x, shockwave.y, shockwave.radius * 0.73, shockwave.color, flash ** 2 * 0.5);
        drawGlow(shockwave.x, shockwave.y, shockwave.radius * 0.28, '#fff3da', flash ** 2 * 0.88);
      }
    }
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = shockwave.color;
    ctx.beginPath();
    ctx.arc(shockwave.x, shockwave.y, shockwave.radius * (animate ? progress : 1), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  if (animate) drawParticles();
  ctx.lineWidth = 3;
  for (const arc of arcs) {
    ctx.globalAlpha = animate ? arc.life / 0.15 : 0.8;
    ctx.strokeStyle = '#e3b8ff';
    ctx.beginPath();
    ctx.moveTo(arc.x, arc.y);
    ctx.lineTo(arc.endX, arc.endY);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawSectorWarnings();
  drawAttacks();
  drawHostileProjectiles();
  ctx.restore();
  if (sectorCondition?.fog && (playing || !overlay.hidden)) {
    const x = player.x - arenaBounds.left;
    const gradient = ctx.createRadialGradient(x, player.y, 195, x, player.y, 545);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(1, '#050815d9');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, height);
  }
  drawVignette(accent);
  if (animate) drawDamageTint();
  drawArenaLabels(accent, animate);
  ctx.save();
  ctx.translate(-arenaBounds.left, 0);
  drawAimReticle();
  ctx.restore();
}

