'use strict';

const sectorConditions = [
  { label: 'Плотный поток', detail: 'Дроны прибывают чаще и большими группами', spawnRate: 0.78, density: 1.25 },
  { label: 'Слепая зона', detail: 'На краю экрана ухудшается видимость', fog: true },
  { label: 'Стенной разгон', detail: 'Дроны ускоряются рядом с укрытиями и краями арены', wallBoost: true }
];

const missionTypes = [
  { id: 'defend', label: 'Защита ретранслятора', hud: 'Прочность' },
  { id: 'generators', label: 'Отключение генераторов', hud: 'Генераторы' },
  { id: 'race', label: 'Кристаллы до закрытия шлюза', hud: 'До закрытия' }
];

function conditionFor(waveLevel, map) {
  if (waveLevel < 11) return null;
  return sectorConditions[(waveLevel + arenaLayouts.indexOf(map)) % sectorConditions.length];
}

function missionFor(waveLevel, map) {
  if (waveLevel < 7 || map.objective) return null;
  return missionTypes[waveLevel % 10 - 7] ?? null;
}

function prepareMission(special) {
  if (!special) return null;
  const { id } = special;
  const candidates = [];
  const obstacles = sectorState.door ? [...cover, sectorState.door] : cover;
  for (let y = 110; y < height - 90; y += 86) {
    for (let x = 130; x < width - 95; x += 118) {
      const point = { x, y };
      if (clearPoint(point, obstacles, 50)
          && !sectorState.hazards.some((hazard) => Math.hypot(x - hazard.x, y - hazard.y) < hazard.radius + 32)
          && Math.hypot(x - player.x, y - player.y) >= 125
          && (coverIntersection(player.x, player.y, x - player.x, y - player.y, player.radius) === Infinity ||
              findCoverWaypoint(player.x, player.y, x, y, player.radius))) candidates.push(point);
    }
  }
  const points = shuffled(candidates, randomFor('objective', level, activeSector.label));
  if (!points.length) return null;
  if (id === 'defend') {
    const target = points.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) -
      Math.hypot(b.x - player.x, b.y - player.y))[0];
    return { id, target: { ...target, radius: 25, health: 9, cooldown: 0 }, time: 23 };
  }
  if (id === 'generators') {
    const generators = points.slice(0, 3).map(({ x, y }, index) => ({
      x: x - 19, y: y - 19, width: 38, height: 38, generator: index, health: 7
    }));
    cover.push(...generators);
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

function stepMission(dt) {
  if (mission.id === 'generators') return mission.cleared === mission.generators.length;
  mission.time = Math.max(0, mission.time - dt);
  if (mission.id === 'defend') {
    const target = mission.target;
    target.cooldown -= dt;
    if (target.cooldown <= 0 && enemies.some((enemy) => enemy.health > 0 && !(enemy.entryTimer > 0) &&
        overlaps(enemy, target) && coverIntersection(enemy.x, enemy.y, target.x - enemy.x, target.y - enemy.y) === Infinity)) {
      target.health--;
      target.cooldown = 0.65;
      playSound('hit', target.x);
    }
    if (target.health <= 0) endRound(false, false, 'Ретранслятор уничтожен.');
    return target.health > 0 && mission.time <= 0;
  }
  for (const crystal of mission.crystals) {
    if (crystal.collected || !overlaps(player, crystal)) continue;
    crystal.collected = true;
    mission.collected++;
    playSound('cryo', crystal.x);
  }
  if (mission.collected === mission.crystals.length && overlaps(player, mission.exit)) return true;
  if (mission.time <= 0) endRound(false, false, 'Шлюз закрылся.');
  return false;
}

function missionProgress() {
  const seconds = Math.ceil(mission.time);
  if (mission.id === 'defend') return `${mission.target.health}/9 · ${seconds} с`;
  if (mission.id === 'generators') return `${mission.cleared}/${mission.generators.length} · по порядку`;
  return `${mission.collected}/${mission.crystals.length} · ${seconds} с`;
}

function drawMission() {
  if (!mission) return;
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
  if (mission.id === 'defend') {
    const { target } = mission;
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
  if (mission.id === 'generators') {
    for (const wall of mission.generators) {
      if (wall.health <= 0) continue;
      marker({ x: wall.x + 19, y: wall.y + 19, radius: 16 },
        wall.generator === mission.cleared ? '#ffc278' : '#9daab9', 4, wall.generator + 1);
    }
  }
  if (mission.id === 'race') {
    for (const crystal of mission.crystals) {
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
    const open = mission.collected === mission.crystals.length;
    const exit = mission.exit;
    if (open && effectsActive()) {
      drawGlow(exit.x, exit.y, exit.radius * 1.85, mint, 0.42 + 0.14 * Math.sin(waveTime * 5));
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
