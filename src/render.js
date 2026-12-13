import { state } from './state.js';
import { ships } from './content/hangar.js';
import { hullDesigns, exhaustColor, enginePorts, drawDriveEffect, paintedHull, shipArtwork } from './player-ships.js';
import { ctx, welcome, hangarDialog, settingsDialog, modeSelect, menuShip, interrupt, portraitView, arenaBounds, canvas, height, stationDeck, overlay, width, touchControls } from './dom.js';
import { effectsActive, shakeDuration } from './systems/feedback.js';
import { drawGlow, glowSprite, exhaustSprite } from './rendering/sprites.js';
import { drawEngine, drawBulletTrails, drawArenaFrame, drawFirePatches, drawFlightTrail, drawRailAfterglow, drawShotFlashes, drawExplosion, drawParticles, drawDamageTint } from './effects.js';
import { shipReflection, updateSectorLights, drawSectorLightSpill } from './sector-architecture.js';
import { drawMountedWeapon } from './ship-weapons.js';
import { drawHullFault, enemySpriteSize, drawHullHits, drawWrecks } from './hull-effects.js';
import { maxShield } from './rules.js';
import { gameArt, drawShipSprite, shipArtSize, shipCellSize } from './art.js';
import { labDialog } from './ui/lab-elements.js';
import { runLoadout } from './core/loadout.js';
import { mint, coral, capturePoint, laserColor, laserWidth, mineFuse, mineRadius, attackColor, shockwaveDuration } from './config.js';
import { weapons, arenaContact } from './weapons.js';
import { fleets, campaignGoals, flightInfo } from './content/flights.js';
import { barrierShieldDown, barrierHeat, enemyStatuses, moduleBearing, usesLaser, windupDuration, volleyOffsets, attackRay } from './enemies.js';
import { droneTypes } from './registry.js';
import { bossAccent, drawAttackLane } from './rendering/indicators.js';
import { deckPath } from './rendering/paths.js';
import { drawRadio } from './radio.js';
import { drawStationDeck, drawCover, drawCoverEdges, drawShipShadow } from './arena-art.js';
import { drawFloor } from './rendering/background.js';
import { drawDeckMotion } from './deck-motion.js';
import { drawMission } from './objectives.js';
import { drawSectorWarnings } from './maps.js';
import { arrivalDuration, jumpDuration, collapseDuration } from './core/arrival.js';

function drawPlayer() {
  const ship = state.player.ship ?? ships.scout;
  const design = hullDesigns[ship.hull];
  ctx.save();
  ctx.translate(state.player.x, state.player.y);
  if (state.run.playing && state.player.shield > 0) drawPlayerShield();
  ctx.rotate(state.player.angle);
  if (effectsActive() && state.run.damageFlash > 0) {
    const offset = state.run.damageFlash * 34;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = state.run.damageFlash * 2.5;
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
  if (state.player.invulnerable > 0) {
    ctx.globalAlpha = !effectsActive() ? 0.8 : 0.55 + 0.4 * Math.abs(Math.sin(state.player.invulnerable * 22));
  }
  if (effectsActive()) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(-5, 0, 29, exhaustColor(ship), 0.22 * ctx.globalAlpha);
    ctx.restore();
    const moving = state.run.trails.length > 0 && state.run.trails[state.run.trails.length - 1].life > 0.16;
    const boost = state.player.dashTime > 0 || (state.run.playing && state.run.arrival && state.run.arrival.time < 0.5);
    for (const [x, y] of enginePorts(ship)) {
      const length = boost ? 46 : moving ? 25 : 12;
      const color = exhaustColor(ship, boost);
      drawEngine(x, y, length, boost ? 10 : 7, color, y * 0.3);
      drawDriveEffect(ctx, ship, x, y, length, color, state.run.arrival?.time ?? state.run.waveTime);
    }
  }
  const weapon = state.player.build?.weapon ?? 'pulse';
  if (!drawPlayerModel(ctx, false, shipReflection(state.player))) drawPlayerHull();
  drawMountedWeapon(ctx, weapon, weapon === 'beam' && state.player.beam.overheated);
  if (state.run.playing && !state.player.shield && effectsActive()) drawHullFault(-14, 6, 1);
  ctx.restore();
}

function drawPlayerShield() {
  const radius = Math.max(26, state.player.radius + 13);
  const step = Math.PI / (maxShield - 1);
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = state.player.shield === 1 ? '#ffc382' : '#93e9ff';
  ctx.globalAlpha = state.player.invulnerable > 0 ? 0.95 : 0.65;
  ctx.beginPath();
  for (let i = 0; i < state.player.shield; i++) {
    const row = Math.floor(i / 6);
    const angle = Math.PI / 2 + (row ? 1 : -1) * (i % 6 + 0.5) * step;
    ctx.moveTo(Math.cos(angle - 0.065) * radius, Math.sin(angle - 0.065) * radius);
    ctx.arc(0, 0, radius, angle - 0.065, angle + 0.065);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPlayerModel(paint, showcase = false, reflection, ship = state.player.ship ?? ships.scout) {
  const painted = paintedHull(ship);
  if (gameArt.fleet || painted || ship.hull !== 'scout') {
    const design = painted ?? shipArtwork(ship);
    if (!showcase) return drawShipSprite('player', 68 * shipArtSize / shipCellSize, paint, reflection, design.sprite);
    paint.drawImage(design.detail, -34, -34, 68, 68);
    return true;
  }
  // Keep the larger hull's nose at the existing projectile origin.
  paint.save();
  paint.translate(-4.5, 0);
  const detail = showcase ? gameArt.showcase : null;
  const drawn = Boolean(detail) || drawShipSprite('player', showcase ? 55 : 61, paint, reflection);
  if (detail) paint.drawImage(detail, -27.5, -27.5, 55, 55);
  if (drawn && !showcase) {
    for (const side of [-1, 1]) {
      const y = side * 17;
      paint.fillStyle = '#123942';
      paint.fillRect(-16, y - 2, 9, 4);
      paint.fillStyle = '#63fce5';
      paint.fillRect(-15, y - 1, 7, 2);
      paint.fillStyle = '#efffff';
      paint.fillRect(-14, y - 0.6, 4, 1.2);
      paint.drawImage(glowSprite('#47ffdf'), -20, y - 8, 16, 16);
      paint.fillRect(-28, side * 6.2 - 1.8, 3, 3.6);
    }
  }
  paint.restore();
  return drawn;
}

function animateMenuShip(now) {
  if (welcome.hidden || hangarDialog.open || settingsDialog.open || labDialog.open ||
      document.querySelector('#galaxy').open) return;
  const moving = effectsActive();
  if (!moving && !state.runtime.menuMoving) return;
  if (moving && state.runtime.menuMoving && now - state.runtime.menuFlightTime < 1000 / 60 - 1) return;
  state.runtime.menuMoving = moving;
  state.runtime.menuFlightTime = now;
  const { weapon, ship } = runLoadout(modeSelect.value);
  drawMenuShip(weapon, ship, moving ? now / 1000 : 0);
}

function drawMenuJet(p, ship, x, y, t, thrust) {
  const color = exhaustColor(ship);
  const pulse = Math.sin(t * 19 + y) + .5 * Math.sin(t * 31 - y);
  const length = 12 + 4 * thrust + pulse;
  p.save();
  p.translate(x, y);
  p.globalCompositeOperation = 'lighter';
  p.globalAlpha = .55 + .22 * thrust;
  p.drawImage(glowSprite(color), -length, -6, length + 6, 12);
  p.globalAlpha = .94;
  p.drawImage(exhaustSprite(color), -length, -3, length + 3, 6);
  p.drawImage(glowSprite(color), -4, -4, 9, 8);
  p.globalAlpha = .65;
  drawDriveEffect(p, ship, 0, 0, length * .82, color, t);
  p.fillStyle = color;
  for (let i = 0; i < 7; i++) {
    const phase = i * 2.4 + y;
    const age = (t * (1.3 + .28 * Math.sin(phase)) + i / 7 + Math.abs(y) * .17) % 1;
    p.globalAlpha = .9 * Math.sin(Math.PI * age);
    p.fillRect(-2 - age * 16, Math.sin(phase) * (1 + age * 2.6), 1.5, .18);
  }
  p.restore();
}

function drawMenuShip(weapon, ship, t = 0) {
  const paint = menuShip.getContext('2d');
  if (!paint) return;
  const { width: w, height: h } = menuShip;
  paint.clearRect(0, 0, w, h);
  if (!gameArt.fleet && !gameArt.ships && !gameArt.showcase) return;
  paint.save();
  // Keep the entire plume inside the canvas even at the widest bank.
  const thrust = .5 + .5 * Math.cos(t * 1.6);
  paint.translate(w * .56 + 23 * Math.sin(1.6 * t),
    h * .44 - 21 * Math.sin(1.6 * t) + 13 * Math.sin(2.4 * t));
  paint.rotate(-.49 + .105 * Math.sin(2.4 * t) - .04 * Math.sin(t));
  paint.scale(7.55, 7.55);
  for (const [x, y] of enginePorts(ship)) drawMenuJet(paint, ship, x, y, t, thrust);
  drawPlayerModel(paint, true, null, ship);
  drawMountedWeapon(paint, weapon);
  paint.restore();
}

function drawPlayerHull() {
  if (!state.runtime.playerPaint) {
    state.runtime.playerPaint = ctx.createLinearGradient(0, -16, 0, 16);
    state.runtime.playerPaint.addColorStop(0, '#dbfff4');
    state.runtime.playerPaint.addColorStop(0.48, '#416f7b');
    state.runtime.playerPaint.addColorStop(1, '#1a3744');
  }
  ctx.fillStyle = state.runtime.playerPaint;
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
  ctx.fillStyle = weapons[state.player.build?.weapon ?? 'pulse'].color;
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

function drawFleetArmor(enemy) {
  const { type, fleet } = enemy;
  const swift = type === 'interceptor' || fleet === fleets.swift;
  const forge = type === 'armored' || type === 'healer' || fleet === fleets.forge;
  const trim = swift ? '#56ffe0' : forge ? '#ffae55' : '#80daff';
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = trim;
  ctx.fillStyle = enemy.flash > 0 ? '#fff' : swift ? '#115759' : forge ? '#76391e' : '#303779';
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.scale(1, sign);
    ctx.beginPath();
    if (swift) {
      ctx.moveTo(15, 1);
      ctx.lineTo(-16, 14);
      ctx.lineTo(-9, 6);
      ctx.lineTo(-13, 3);
    } else if (forge) {
      ctx.moveTo(13, 2);
      ctx.lineTo(9, 12);
      ctx.lineTo(-9, 12);
      ctx.lineTo(-13, 6);
      ctx.lineTo(6, 5);
    } else {
      ctx.moveTo(15, 4);
      ctx.lineTo(-2, 15);
      ctx.lineTo(-10, 10);
      ctx.lineTo(2, 7);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = trim;
    ctx.fillRect(-7, 8, 5, 1.5);
    ctx.restore();
  }
  if (type === 'healer') {
    ctx.fillStyle = '#10282a';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.fillStyle = '#89ff9e';
    ctx.fillRect(-2, -6, 4, 12);
    ctx.fillRect(-6, -2, 12, 4);
  } else if (type === 'barrier' && !barrierShieldDown(enemy)) {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, -Math.acos(0.55), Math.acos(0.55));
    ctx.stroke();
  } else if (enemy.charge > 0) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(7, -2, 11, 4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 16 + 24 * enemy.charge, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// Two short side marks separate small drones from the deck without
// imitating circular shields, impact radii or windup warnings.
function drawTargetMarks() {
  ctx.save();
  ctx.beginPath();
  for (const enemy of state.run.enemies) {
    if (enemy.type === 'boss' || enemy.elite || enemy.entryTimer > 0 || enemy.health <= 0) continue;
    // The painted hull is larger than its collision circle.
    const r = enemySpriteSize(enemy) * enemy.radius / 28 + 7;
    for (const sign of [-1, 1]) {
      ctx.moveTo(enemy.x + sign*(r-3), enemy.y-7);
      ctx.lineTo(enemy.x + sign*r, enemy.y);
      ctx.lineTo(enemy.x + sign*(r-3), enemy.y+7);
    }
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#010812eb';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = state.settings.patterns ? '#fffade' : '#ffba7d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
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
  if (effectsActive() && !enemy.statuses?.stun) {
    const length = 11 + enemy.speed / 30;
    const color = enemy.color ?? coral;
    const phase = enemy.x * 0.015;
    if (['scout', 'interceptor', 'flanker', 'kamikaze', 'laser', 'boss'].includes(enemy.type)) {
      const offset = enemy.type === 'boss' ? 5 : 6;
      drawEngine(-12, offset, length, 5, color, phase);
      drawEngine(-12, -offset, length, 5, color, phase + 2);
    } else {
      drawEngine(-15, 0, length, 8, color, phase);
    }
  }
  ctx.fillStyle = enemy.flash > 0 ? '#fff7ed' : '#232832';
  ctx.strokeStyle = enemy.color ?? coral;
  ctx.lineWidth = 2;
  if (drawShipSprite(enemy.type ?? 'standard', enemySpriteSize(enemy), ctx, shipReflection(enemy))) {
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
      ctx.drawImage(glowSprite(enemy.color ?? coral), -5, -10, 20, 20);
      ctx.fillRect(2, -1.5, 6, 3);
      ctx.fillStyle = '#fff6db';
      ctx.fillRect(4, -0.75, 3, 1.5);
    }
    if (enemy.type === 'kamikaze') {
      ctx.fillRect(-6, -6, 4, 3);
      ctx.fillRect(-6, 3, 4, 3);
    }
  } else {
    definition.draw(enemy);
  }
  if (enemy.type === 'boss') drawBossArmor(enemy);
  else if (enemy.fleet || enemy.type === 'interceptor') drawFleetArmor(enemy);
  if (effectsActive()) drawHullHits(enemy);
  ctx.restore();
  definition.drawOuter?.(enemy);
  let offset = 0;
  for (const type in enemy.statuses) {
    ctx.fillStyle = enemyStatuses[type].color;
    ctx.fillRect(enemy.x - 7 + offset, enemy.y + enemy.radius + 5, 5, 3);
    offset += 7;
  }
}

function drawBossModules(enemy) {
  const variant = enemy.variant;
  for (const part of enemy.modules) {
    ctx.save();
    ctx.rotate(part.side * moduleBearing);
    ctx.translate(10.8, 0);
    ctx.lineWidth = 0.6;
    ctx.fillStyle = '#09111d';
    ctx.strokeStyle = part.hp ? variant.trim : '#59606b';
    ctx.beginPath();
    if (variant.laser) {
      ctx.moveTo(-4, 0);
      ctx.lineTo(0, -3.8);
      ctx.lineTo(4, 0);
      ctx.lineTo(0, 3.8);
      ctx.closePath();
    } else if (variant.turret || variant.shield === 'volley') {
      ctx.rect(-3.5, -3.4, 7, 6.8);
    } else {
      ctx.arc(0, 0, 3.6, 0, 2 * Math.PI);
    }
    ctx.fill();
    ctx.stroke();
    if (part.hp) {
      ctx.fillStyle = variant.trim;
      if (variant.flagship || variant.turret) {
        for (const y of [-2, 1]) ctx.fillRect(-1, y, 5, 1);
      } else if (variant.laser) {
        ctx.fillRect(-2, -0.65, 5, 1.3);
      } else if (variant.shield === 'volley') {
        for (let x = -2; x <= 2; x += 2) ctx.fillRect(x - 0.45, -2, 0.9, 4);
      } else ctx.fillRect(-1, -1, 5, 2);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-1, -1, 2, 2);
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, -Math.PI / 2, Math.PI * (2 * part.hp / part.maxHp - 0.5));
      ctx.stroke();
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ba6041';
      ctx.fillRect(-2, -0.4, 4, 0.8);
      ctx.fillRect(-0.4, -2, 0.8, 4);
    }
    ctx.restore();
  }
}

function drawBossArmor(enemy) {
  const accent = bossAccent(enemy);
  const variant = enemy.variant;
  ctx.save();
  const plate = ctx.createLinearGradient(0, 5, 0, 12);
  plate.addColorStop(0, '#667486');
  plate.addColorStop(0.26, '#283243');
  plate.addColorStop(0.56, '#121824');
  plate.addColorStop(0.88, '#35475a');
  plate.addColorStop(1, '#8398a4');
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.scale(1, sign);
    ctx.fillStyle = plate;
    ctx.strokeStyle = '#92a7b9';
    ctx.lineWidth = 0.55;
    if (variant?.flagship) {
      ctx.beginPath();
      ctx.moveTo(-13, 3);
      ctx.lineTo(-8, 11);
      ctx.lineTo(1, 13);
      ctx.lineTo(11, 6);
      ctx.lineTo(4, 4);
      ctx.closePath();
    } else if (variant?.laser) {
      ctx.beginPath();
      ctx.moveTo(-9, 7);
      ctx.lineTo(-2, 13);
      ctx.lineTo(11, 8);
      ctx.lineTo(1, 6);
      ctx.closePath();
    } else if (variant?.turret) {
      deckPath(ctx, -10, 5, 20, 6, 1.5);
    } else if (variant?.shield === 'volley') {
      ctx.beginPath();
      ctx.moveTo(-14, 4);
      ctx.lineTo(-10, 13);
      ctx.lineTo(4, 12);
      ctx.lineTo(8, 5);
      ctx.closePath();
    } else {
      deckPath(ctx, -11, 5, 13, 6, 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = '#080f1c99';
    for (let x = -9; x <= 9; x += 3) ctx.fillRect(x, 5, 0.6, 8);
    ctx.fillStyle = accent;
    if (variant?.flagship) {
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(-8+i*3, 5, 1.4, 4);
        ctx.fillRect(-7+i*2, 10, 1, 0.6);
      }
    } else if (variant?.shield === 'volley' && !variant.laser) {
      for (let i = 0; i < 3; i++) ctx.fillRect(-9 + i * 3.5, 7, 2.1, 2.1);
    } else {
      ctx.fillRect(-7, 7.5, variant?.turret ? 15 : 7, 1);
    }
    ctx.restore();
  }
  if (enemy.modules) drawBossModules(enemy);
  const pulse = effectsActive() ? Math.sin(state.run.waveTime * (enemy.enraged ? 10 : 4)) : 0;
  ctx.translate(-3, 0);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#0a1422';
  ctx.fillRect(-3, -3, 6, 6);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 0.65;
  ctx.strokeRect(-3, -3, 6, 6);
  ctx.fillStyle = '#fff8e4';
  ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(0, 0, 8 + pulse, accent, 0.68 + pulse * 0.16);
  ctx.restore();
}

function drawBossTransition(enemy) {
  const phase = enemy.enraged;
  const start = phase ? enemy.phaseStarted : enemy.arrived;
  if (start == null) return;
  const t = (state.run.waveTime - start) / 0.72;
  if (t < 0 || t >= 1) return;
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.globalCompositeOperation = 'lighter';
  const color = bossAccent(enemy);
  const radius = enemy.radius + 13 + (phase ? t : 1 - t) ** 2 * 75;
  drawGlow(0, 0, radius, color, 0.4 * (1 - t));
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85 * Math.sin(t * Math.PI);
  ctx.lineWidth = 3;
  const spokes = enemy.modules ? enemy.modules[0].maxHp + 4 : 8;
  for (let i = 0; i < spokes; i++) {
    const angle = i * Math.PI * 2 / spokes + t * 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, radius, angle, angle + 0.48);
    ctx.stroke();
    if (!phase) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      ctx.lineTo(Math.cos(angle) * (radius + 90 * (1-t)), Math.sin(angle) * (radius + 90 * (1-t)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawAimReticle() {
  if (!state.run.playing || interrupt.open || settingsDialog.open || hangarDialog.open) return;
  const directional = state.input.keyboardAngle !== null || state.input.touchAimAngle !== null;
  if (!directional && !state.input.pointer.inside) return;
  let { x, y } = state.input.pointer;
  if (directional) {
    const dx = Math.cos(state.player.angle) * 76;
    const dy = Math.sin(state.player.angle) * 76;
    const extent = arenaContact({ x: state.player.x, y: state.player.y, radius: 17 }, dx, dy)?.time ?? 1;
    x = state.player.x + dx * extent;
    y = state.player.y + dy * extent;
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
    drawGlow(x, y, radius * 1.7, accent, 0.16 + 0.06 * Math.sin(state.run.waveTime * 3));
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
  ctx.arc(x, y, radius, -Math.PI / 2, Math.min(1, state.run.objectiveTime / state.run.objectiveDuration) * Math.PI * 2 - Math.PI / 2);
  ctx.stroke();
  // Slowly rotating inner ring gives the zone a sense of energy.
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 12]);
  ctx.lineDashOffset = effectsActive() ? -state.run.waveTime * 22 : 0;
  ctx.beginPath();
  ctx.arc(x, y, radius - 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawAttacks() {
  ctx.save();
  for (const mine of state.run.mines) drawMineWarning(mine);
  for (const enemy of state.run.enemies) {
    if (enemy.windup > 0 && enemy.health > 0) drawWindupWarning(enemy);
  }
  for (const beam of state.run.beams) {
    ctx.globalAlpha = 0.4 + beam.life * 2.5;
    ctx.beginPath();
    ctx.moveTo(beam.x, beam.y);
    ctx.lineTo(beam.x + beam.dx, beam.y + beam.dy);
    ctx.strokeStyle = laserColor;
    ctx.lineWidth = laserWidth;
    ctx.stroke();
    if (state.settings.patterns) ctx.setLineDash([14, 10]);
    ctx.strokeStyle = '#fff2ff';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.setLineDash([]);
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

function drawHostileProjectiles() {
  if (state.run.enemyShots.length === 0) return;
  ctx.save();
  if (state.run.enemyShots.length < 70 && effectsActive()) {
    // Hot halo around hostile shots makes them readable against bright decks.
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, radius } of state.run.enemyShots) drawGlow(x, y, radius * 4.6, attackColor, 0.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = attackColor;
  ctx.strokeStyle = '#240e20';
  ctx.lineWidth = state.settings.patterns ? 5 : 3.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const { x, y, vx, vy, radius } of state.run.enemyShots) {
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
  drawProjectileDiscs(state.run.enemyShots, '#fff3fa', 0.49);
  if (state.settings.patterns) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    for (const shot of state.run.enemyShots) {
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, shot.radius + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

let projectileGroups;
function prepareGroups() {
  projectileGroups = new Map(Object.values(weapons).map((weapon) => [weapon, []]));
}

function drawProjectiles(animate) {
  ctx.save();
  ctx.globalCompositeOperation = animate ? 'lighter' : 'source-over';
  const crowded = state.run.bullets.length + state.run.enemyShots.length >= 90;
  for (const bullet of state.run.bullets) {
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
  if (!state.player.beam.visible) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(state.player.beam.x, state.player.beam.y);
  ctx.lineTo(state.player.beam.endX, state.player.beam.endY);
  if (animate) {
    ctx.globalCompositeOperation = 'lighter';
    const heat = state.player.beam.heat;
    ctx.strokeStyle = heat > 0.75 ? '#ff6a30' : '#ffae58';
    for (const scale of [7, 4, 2]) {
      ctx.globalAlpha = 0.45 / scale + heat * 0.04;
      ctx.lineWidth = state.player.build.bulletRadius * scale;
      ctx.stroke();
    }
    drawGlow(state.player.beam.x, state.player.beam.y, 26, weapons.beam.color, 0.68);
    drawGlow(state.player.beam.endX, state.player.beam.endY, 20 + 6 * heat, '#ff9644', 0.6);
    ctx.setLineDash([22, 46]);
    ctx.lineDashOffset = -(state.run.waveTime * 320 % 68);
    ctx.lineWidth = state.player.build.bulletRadius * 2.3;
    ctx.globalAlpha = 0.48;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = weapons.beam.color;
  ctx.lineWidth = Math.max(3, state.player.build.bulletRadius + 1);
  ctx.stroke();
  ctx.restore();
}

function drawBossHud(uiWidth, inset) {
  const boss = state.run.enemies.find((enemy) => enemy.type === 'boss');
  if (!boss) return;
  ctx.save();
  const center = uiWidth / 2;
  const portrait = portraitView?.matches;
  const toScreenY = ship => portrait ? ship.x - arenaBounds.left : ship.y;
  const nearTop = toScreenY(boss) < inset + 135;
  const screenHeight = portrait ? canvas.width : height;
  const y = nearTop ? screenHeight - 80 : inset + 12;
  if (Math.abs(toScreenY(state.player) - y - 28) < 70) ctx.globalAlpha = 0.42;
  const ratio = Math.max(0, boss.health / boss.maxHealth);
  ctx.fillStyle = '#08121edb';
  ctx.fillRect(center - 224, y, 448, boss.modules ? 69 : 55);
  ctx.fillStyle = '#40364a';
  ctx.fillRect(center - 210, y + 34, 420, 10);
  ctx.fillStyle = bossAccent(boss);
  ctx.fillRect(center - 210, y + 34, 420 * ratio, 10);
  ctx.fillStyle = '#08121e';
  for (const threshold of [0.25, 0.5]) ctx.fillRect(center - 212 + 420 * threshold, y + 34, 4, 10);
  ctx.textAlign = 'center';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = '#f1f7ff';
  ctx.fillText((boss.name ?? 'Страж сектора') + '  ·  Фаза ' + (boss.critical ? 'III' : boss.enraged ? 'II' : 'I')
    + '  ·  ' + Math.ceil(ratio * 100) + '%', center, y + 24, 416);
  if (boss.modules) {
    ctx.font = 'bold 14px system-ui';
    ctx.fillStyle = boss.variant.trim;
    const status = boss.modules.map(part => part.hp ? Math.ceil(part.hp / part.maxHp * 100) + '%' : '×');
    ctx.fillText(status[0] + '  ◂  ' + boss.variant.module + '  ▸  ' + status[1], center, y + 61);
  }
  ctx.restore();
}

function drawWaveBanner(accent, animate, uiWidth, inset) {
  const heading = state.run.gameMode === 'campaign' ? `Миссия ${state.run.sortie} · ${state.run.wave.label}` : `Волна ${state.run.level} · ${state.run.wave.label}`;
  const instruction = state.run.gameMode === 'campaign' ? campaignGoals[flightInfo().goal] :
    state.run.wave.objective === 'capture' ? 'Удерживай центральную зону'
    : state.run.wave.objective === 'survive' ? `Продержись ${state.run.objectiveDuration} с` : 'Уничтожь всех дронов';
  const key = heading + instruction + accent;
  if (state.runtime.waveBannerKey !== key) {
    state.runtime.waveBanner = document.createElement('canvas');
    state.runtime.waveBanner.width = 1000;
    state.runtime.waveBanner.height = 105;
    const paint = state.runtime.waveBanner.getContext('2d');
    paint.textAlign = 'center';
    paint.font = '800 48px system-ui, sans-serif';
    paint.fillStyle = accent;
    paint.fillText(heading, 500, 48);
    paint.font = '600 30px system-ui, sans-serif';
    paint.fillStyle = '#e6edf2';
    paint.fillText(instruction, 500, 90);
    state.runtime.waveBannerKey = key;
  }
  ctx.save();
  ctx.globalAlpha = animate ? Math.min(1, (2.7 - state.run.waveTime) * 2) : 1;
  const bannerWidth = Math.min(state.runtime.waveBanner.width, uiWidth - 32);
  ctx.drawImage(state.runtime.waveBanner, (uiWidth - bannerWidth) / 2, inset + 52,
    bannerWidth, state.runtime.waveBanner.height * bannerWidth / state.runtime.waveBanner.width);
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
  if (state.settings.damageNumbers) {
    ctx.textAlign = 'center';
    ctx.font = '800 21px system-ui, sans-serif';
    for (const number of state.run.damageLabels) {
      ctx.globalAlpha = animate ? Math.min(1, number.life * 3) : 1;
      ctx.fillStyle = number.color;
      const x = portrait ? height - number.y : number.x - arenaBounds.left;
      const y = portrait ? number.x : number.y;
      ctx.fillText(String(number.value), x, y - (animate ? (0.6 - number.life) * 55 : 0));
    }
    ctx.globalAlpha = 1;
  }
  drawBossHud(uiWidth, inset);
  if (state.run.playing && state.runtime.radioMessage && state.settings.captions) drawRadio(uiWidth, portrait ? canvas.width : height, inset);
  if (state.run.playing && state.run.gameMode !== 'lab' && state.run.waveTime < 2.7) drawWaveBanner(accent, animate, uiWidth, inset);
  ctx.restore();
}

function drawVignette(accent) {
  const w = canvas.width;
  const key = w + accent;
  if (state.runtime.vignetteKey !== key) {
    state.runtime.vignetteCanvas = document.createElement('canvas');
    state.runtime.vignetteCanvas.width = w;
    state.runtime.vignetteCanvas.height = height;
    const paint = state.runtime.vignetteCanvas.getContext('2d');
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
    state.runtime.vignetteKey = key;
  }
  ctx.drawImage(state.runtime.vignetteCanvas, 0, 0);
}

function draw() {
  const theme = state.run.activeSector.theme;
  const { accent } = theme;
  const animate = effectsActive();
  if (welcome.hidden && !state.run.activeSector.space) {
    drawStationDeck(theme);
    ctx.clearRect(0, 0, canvas.width, height);
    drawArenaFrame(accent);
  } else {
    if (!stationDeck.hidden) stationDeck.hidden = true;
    drawFloor(theme, animate);
  }
  updateSectorLights(theme, animate);
  if (state.run.gameMode === 'campaign' && welcome.hidden) {
    const system = flightInfo().system;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(canvas.width * 0.15, 0, height * 0.82, system.color, 0.13);
    ctx.restore();
  }
  if (animate && state.run.playing && welcome.hidden && !state.run.activeSector.space) drawDeckMotion(theme, state.run.waveTime);
  ctx.save();
  const strength = animate ? state.run.shakeTime / shakeDuration * state.run.shakeStrength : 0;
  ctx.translate(-arenaBounds.left + Math.sin(state.run.shakeTime * 210) * strength,
    Math.cos(state.run.shakeTime * 170) * strength);
  drawSectorLightSpill(animate);
  ctx.fillStyle = '#01091945';
  ctx.fillRect(arenaBounds.left, 0, canvas.width, height);
  if (state.run.wave.objective === 'capture') drawCapturePoint(accent);
  drawFirePatches(animate);
  for (const pool of state.run.poisonPools) {
    drawGlow(pool.x, pool.y, pool.radius, '#91e854', Math.min(0.6, pool.life));
    ctx.globalAlpha = 1;
  }
  drawCover(theme);
  state.run.activeSector.onDraw();
  drawCoverEdges();
  drawMission();
  for (const portal of state.run.portals) {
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
  ctx.globalAlpha = 1;
  if (animate) drawFlightTrail();
  if (!state.run.activeSector.space) for (const enemy of state.run.enemies) drawShipShadow(enemy, enemy.radius);
  if (animate) for (const enemy of state.run.enemies) {
    if (enemy.type === 'boss') drawBossTransition(enemy);
  }
  if (!state.player.playerDestroyed && !state.run.activeSector.space && !(state.run.playing && state.run.arrival)) drawShipShadow(state.player, Math.max(16, state.player.radius));
  if (animate) drawWrecks();
  for (const enemy of state.run.enemies) drawEnemy(enemy);
  if (state.run.playing && state.run.enemies.length) drawTargetMarks();
  if (!state.player.playerDestroyed && !(state.run.playing && state.run.arrival)) {
    ctx.save();
    if (state.run.playing) drawGlow(state.player.x, state.player.y, 58, '#64fff1', 0.44);
    ctx.restore();
    drawPlayer();
    if (state.run.playing) drawReadiness();
  }
  drawPlayerBeam(animate);
  if (animate) drawRailAfterglow();
  drawProjectiles(animate);
  if (animate) drawShotFlashes();
  ctx.lineWidth = 2;
  for (const shockwave of state.run.shockwaves) {
    if (shockwave.age < 0 || (!animate && !shockwave.essential)) continue;
    const progress = shockwave.age / shockwaveDuration;
    if (animate) {
      ctx.globalCompositeOperation = 'lighter';
      if (shockwave.explosion) drawExplosion(shockwave, progress);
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
  if (animate && state.run.playing && state.run.collapse) drawCollapse();
  ctx.lineWidth = 3;
  for (const arc of state.run.arcs) {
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
  if (state.run.sectorCondition?.fog && (state.run.playing || !overlay.hidden)) {
    const x = state.player.x - arenaBounds.left;
    const gradient = ctx.createRadialGradient(x, state.player.y, 195, x, state.player.y, 545);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(1, '#050815d9');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, height);
  }
  drawVignette(accent);
  if (state.run.playing && state.run.arrival) return drawArrival();
  if (animate) drawDamageTint();
  drawArenaLabels(accent, animate);
  drawTutorial();
  ctx.save();
  ctx.translate(-arenaBounds.left, 0);
  drawAimReticle();
  ctx.restore();
}


function drawReadiness() {
  ctx.save();
  ctx.translate(state.player.x, state.player.y);
  function meter(y, remaining, total, color) {
    ctx.fillStyle = '#010918';
    ctx.fillRect(-21, y-1, 42, 6);
    ctx.fillStyle = remaining > 0 ? '#bacad8' : color;
    ctx.fillRect(-20, y, 40 * Math.max(0, 1-remaining/total), 4);
  }
  const y = state.player.y > height-50 ? -44 : 33;
  ctx.beginPath();
  for (const angle of [0, Math.PI]) {
    const start = angle - 0.46;
    ctx.moveTo(32*Math.cos(start), 32*Math.sin(start));
    ctx.arc(0, 0, 32, start, angle+0.46);
  }
  ctx.strokeStyle = '#01121d';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#67fff1';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.translate(Math.max(0,22-state.player.x) - Math.max(0,state.player.x-width+22),0);
  meter(y, state.player.dashCooldown, state.player.build.dashCooldown, '#65ffdc');
  if (state.run.level > 5 || state.run.gameMode === 'lab') meter(y+7, state.player.empCooldown, state.player.build.empRecharge, '#ffdc72');
  ctx.restore();
}

function drawTutorial() {
  if (!state.run.playing || state.run.arrival || state.run.gameMode === 'lab' || state.run.waveTime > 8) return;
  const touch = state.input.touchSeen || touchControls?.matches;
  let hint = '';
  if (state.run.level === 1 && state.run.wavesCleared === 0) {
    hint = touch ? 'Слева — движение   •   Справа — огонь   •   Рывок — уклонение'
      : 'WASD — движение   •   Мышь — прицел   •   ЛКМ — огонь   •   Shift — рывок';
  } else if (state.run.level === 6 && !state.player.empCooldown) {
    hint = (touch ? 'Нажмите ЭМИ' : 'Нажмите Q') + ' — оглушить врагов и убрать снаряды';
  }
  if (!hint) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, 8-state.run.waveTime);
  ctx.font = 'bold 22px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#031322ed';
  if (state.player.y > height-125) ctx.translate(0, 170-height);
  ctx.fillRect(width/2-450,height-83,900,48);
  ctx.fillStyle = state.run.level === 6 ? '#ffe16e' : '#bcfff6';
  ctx.fillText(hint,width/2,height-51,870);
  ctx.restore();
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

export { prepareGroups, drawPlayer, drawPlayerModel, animateMenuShip, drawMenuShip, draw, drawArrival, drawCollapse };
