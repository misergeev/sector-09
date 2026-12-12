import { secretGoals, createSecret, stepSecret, secretStatus, drawSecret } from './secret-missions.js';
import { state } from './state.js';
import { arenaLayouts } from './registry.js';
import { height, width, ctx } from './dom.js';
import { endRound } from './rounds.js';
import { mint } from './config.js';
import { clearPoint } from './maps.js';
import { coverIntersection } from './combat.js';
import { findCoverWaypoint, invalidateCoverNavigation, overlaps } from './enemies.js';
import { shuffled, randomFor } from './progression.js';
import { playSound } from './audio.js';
import { effectsActive, drawGlow } from './effects.js';

const sectorConditions = [
  { label: 'Плотный поток', detail: 'Дроны прибывают чаще и большими группами', spawnRate: 0.78, density: 1.25 },
  { label: 'Слепая зона', detail: 'На краю экрана ухудшается видимость', fog: true },
  { label: 'Стенной разгон', detail: 'Дроны ускоряются рядом с укрытиями и краями арены', wallBoost: true }
];

const routeGoals = ['scan','haul','jump','cool','rescue'];
const missionTypes = [
  { id: 'defend', label: 'Защита ретранслятора', hud: 'Прочность' },
  { id: 'generators', label: 'Отключение генераторов', hud: 'Генераторы' },
  { id: 'race', label: 'Кристаллы до закрытия шлюза', hud: 'До закрытия' },
  ...routeGoals.map(id => ({ id, hud: 'Маршрут' })),
  ...Object.keys(secretGoals).map(id => ({ id, hud: 'Задача' }))
];

function conditionFor(waveLevel, map) {
  if (waveLevel < 11) return null;
  return sectorConditions[(waveLevel + arenaLayouts.indexOf(map)) % sectorConditions.length];
}

function missionFor(waveLevel, map) {
  if (waveLevel < 7 || map.objective) return null;
  return missionTypes.slice(0,3)[waveLevel % 10 - 7] ?? null;
}

function prepareMission(special) {
  if (!special) return null;
  const { id } = special;
  const candidates = [];
  const obstacles = state.run.sectorState.door ? [...state.run.cover, state.run.sectorState.door] : state.run.cover;
  for (let y = 110; y < height - 90; y += 86) {
    for (let x = 130; x < width - 95; x += 118) {
      const point = { x, y };
      if (clearPoint(point, obstacles, 50)
          && !state.run.sectorState.hazards.some((hazard) => Math.hypot(x - hazard.x, y - hazard.y) < hazard.radius + 32)
          && Math.hypot(x - state.player.x, y - state.player.y) >= 125
          && (coverIntersection(state.player.x, state.player.y, x - state.player.x, y - state.player.y, state.player.radius) === Infinity ||
              findCoverWaypoint(state.player.x, state.player.y, x, y, state.player.radius))) candidates.push(point);
    }
  }
  const points = shuffled(candidates, randomFor('objective', state.run.level, state.run.activeSector.label));
  if (!points.length) return null;
  if (Object.hasOwn(secretGoals, id)) {
    if (points.length === 1 && (id === 'cipher' || id === 'uplink')) {
      points.push({x:state.player.x, y:state.player.y});
    }
    return { ...createSecret(id, points), secret: true };
  }
  if (routeGoals.includes(id)) {
    const route = points.slice(0,3).map(point => ({ ...point, radius: 42 }));
    const home = { x: state.player.x, y: state.player.y, radius: 42 };
    return { id, route, home, returning: false, progress: 0, cleared: 0, time: 35 };
  }
  if (id === 'defend') {
    const target = points.sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) -
      Math.hypot(b.x - state.player.x, b.y - state.player.y))[0];
    return { id, target: { ...target, radius: 25, health: 9, cooldown: 0 }, time: 23 };
  }
  if (id === 'generators') {
    const generators = points.slice(0, 3).map(({ x, y }, index) => ({
      x: x - 19, y: y - 19, width: 38, height: 38, generator: index, health: 7
    }));
    state.run.cover.push(...generators);
    invalidateCoverNavigation();
    return { id, generators, cleared: 0 };
  }
  if (points.length < 2) return null;
  const route = [points.shift()];
  while (route.length < 5 && points.length) {
    const last = route[route.length - 1];
    const index = points.findIndex((point) => route.every((used) => Math.hypot(used.x - point.x, used.y - point.y) >= 160)
      && Math.hypot(last.x - point.x, last.y - point.y) <= 460);
    const [next] = points.splice(Math.max(0, index), 1);
    route.push(next);
  }
  const exit = { ...route.pop(), radius: 38 };
  return { id, crystals: route.map((point) => ({ ...point, radius: 23 })), collected: 0, exit, time: 30 };
}

function routeTarget(task) {
  return task.returning ? task.home : task.route[task.cleared];
}

function stepRoute(task, dt) {
  if (task.id === 'rescue' && (task.time -= dt) <= 0) {
    endRound(false, false, 'Время эвакуации истекло.');
    return false;
  }
  const inside = overlaps(state.player, routeTarget(task));
  if (!inside || (task.id === 'jump' && state.player.dashTime <= 0)) return false;
  if (task.id === 'scan' || task.id === 'cool') {
    if (task.id === 'cool' && (state.player.shotCooldown > 0 || state.input.pointer.held ||
        state.input.aimStick.x || state.input.aimStick.y || state.input.keys.has('KeyK'))) {
      task.progress = 0;
      return false;
    }
    task.progress += dt;
    if (task.progress < 2) return false;
    task.progress = 0;
  }
  if (task.id === 'haul') {
    task.returning = !task.returning;
    if (task.returning) return false;
  }
  return ++task.cleared === task.route.length;
}

function stepMission(dt) {
  if (state.run.mission.secret) return stepSecret(state.run.mission, state.player, dt, state.run.combo);
  if (state.run.mission.route) return stepRoute(state.run.mission, dt);
  if (state.run.mission.id === 'generators') return state.run.mission.cleared === state.run.mission.generators.length;
  state.run.mission.time = Math.max(0, state.run.mission.time - dt);
  if (state.run.mission.id === 'defend') {
    const target = state.run.mission.target;
    target.cooldown -= dt;
    if (target.cooldown <= 0 && state.run.enemies.some((enemy) => enemy.health > 0 && !(enemy.entryTimer > 0) &&
        overlaps(enemy, target) && coverIntersection(enemy.x, enemy.y, target.x - enemy.x, target.y - enemy.y) === Infinity)) {
      target.health--;
      target.cooldown = 0.65;
      playSound('hit', target.x);
    }
    if (target.health <= 0) endRound(false, false, 'Ретранслятор уничтожен.');
    return target.health > 0 && state.run.mission.time <= 0;
  }
  for (const crystal of state.run.mission.crystals) {
    if (crystal.collected || !overlaps(state.player, crystal)) continue;
    crystal.collected = true;
    state.run.mission.collected++;
    playSound('cryo', crystal.x);
  }
  if (state.run.mission.collected === state.run.mission.crystals.length && overlaps(state.player, state.run.mission.exit)) return true;
  if (state.run.mission.time <= 0) endRound(false, false, 'Шлюз закрылся.');
  return false;
}

function missionProgress() {
  if (state.run.mission.secret) return secretStatus(state.run.mission);
  if (state.run.mission.route) {
    const extra = state.run.mission.id === 'rescue' ? ' · ' + Math.ceil(state.run.mission.time) + ' с'
      : state.run.mission.returning ? ' · На базу' : '';
    return state.run.mission.cleared + '/' + state.run.mission.route.length + extra;
  }
  const seconds = Math.ceil(state.run.mission.time);
  if (state.run.mission.id === 'defend') return `${state.run.mission.target.health}/9 · ${seconds} с`;
  if (state.run.mission.id === 'generators') return `${state.run.mission.cleared}/${state.run.mission.generators.length} · по порядку`;
  return `${state.run.mission.collected}/${state.run.mission.crystals.length} · ${seconds} с`;
}

function drawMission() {
  if (!state.run.mission) return;
  ctx.save();
  ctx.lineWidth = 3;
  const marker = (point, color, sides, label) => {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const angle = -Math.PI / 2 + i * Math.PI * 2 / sides;
      ctx.lineTo(point.x + Math.cos(angle) * point.radius, point.y + Math.sin(angle) * point.radius);
    }
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    if (label == null) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 16px system-ui';
    ctx.fillText(label, point.x, point.y);
  };
  if (state.run.mission.secret) {
    drawSecret(state.run.mission, marker, ctx, width);
    ctx.restore();
    return;
  }
  if (state.run.mission.route) {
    const target = routeTarget(state.run.mission);
    if (target) {
      marker(target, '#ffe47d', 8, state.run.mission.returning ? 'База' : state.run.mission.cleared+1);
      ctx.beginPath();
      ctx.arc(target.x,target.y,48,-Math.PI/2,Math.PI*(state.run.mission.progress-0.5));
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (state.run.mission.id === 'defend') {
    const { target } = state.run.mission;
    const color = target.health <= 3 ? '#ff9274' : mint;
    marker(target, color, 6);
    ctx.fillStyle = color;
    ctx.fillRect(target.x - 3, target.y - 11, 6, 22);
    ctx.fillRect(target.x - 11, target.y - 3, 22, 6);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.radius + 6, -Math.PI / 2, -Math.PI / 2 + target.health / 9 * 2 * Math.PI);
    ctx.stroke();
    ctx.lineWidth = 3;
  }
  if (state.run.mission.id === 'generators') {
    for (const wall of state.run.mission.generators) {
      if (wall.health <= 0) continue;
      marker({ x: wall.x + 19, y: wall.y + 19, radius: 16 },
        wall.generator === state.run.mission.cleared ? '#ffc278' : '#9daab9', 4, wall.generator + 1);
    }
  }
  if (state.run.mission.id === 'race') {
    for (const crystal of state.run.mission.crystals) {
      if (crystal.collected) continue;
      marker(crystal, '#a3eaff', 4);
      ctx.fillStyle = '#d1f6ff';
      ctx.beginPath();
      ctx.moveTo(crystal.x, crystal.y - 13);
      ctx.lineTo(crystal.x + 7, crystal.y);
      ctx.lineTo(crystal.x, crystal.y + 13);
      ctx.lineTo(crystal.x + 2, crystal.y);
      ctx.closePath();
      ctx.fill();
    }
    const open = state.run.mission.collected === state.run.mission.crystals.length;
    const exit = state.run.mission.exit;
    if (open && effectsActive()) {
      drawGlow(exit.x, exit.y, exit.radius * 1.85, mint, 0.42 + 0.14 * Math.sin(state.run.waveTime * 5));
      ctx.globalAlpha = 1;
    }
    ctx.setLineDash(open ? [] : [5, 4]);
    marker(exit, open ? mint : '#af7685', 8, open ? 'Выход' : 'Закрыт');
    ctx.setLineDash([]);
    if (open) {
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(exit.x + side * 48, exit.y - 10);
        ctx.lineTo(exit.x + side * 41, exit.y);
        ctx.lineTo(exit.x + side * 48, exit.y + 10);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export { missionTypes, conditionFor, missionFor, prepareMission, stepMission, missionProgress, drawMission };
