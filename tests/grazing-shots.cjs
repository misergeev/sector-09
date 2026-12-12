'use strict';

const assert = require('assert').strict;
const vm = require('vm');
const gameScripts = [new vm.Script(require('./source.cjs'))];

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const drawing = new Proxy({ createRadialGradient: gradient, createLinearGradient: gradient }, {
  get: (context, property) => context[property] ?? noop
});

function createElement() {
  const children = [];
  const listeners = new Map();
  return {
    width: 1440,
    height: 810,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 810 }),
    getContext: () => drawing,
    children,
    get firstElementChild() { return children[0]; },
    addEventListener: (type, listener) => listeners.set(type, listener),
    click: () => listeners.get('click')?.(),
    append: (...nodes) => children.push(...nodes),
    replaceChildren: () => { children.length = 0; },
    focus: noop,
    setAttribute: noop,
    classList: { add: noop, remove: noop, toggle: noop }
  };
}

function runScenario(fps, setup, outcome) {
  let nextFrame;
  const saves = new Map();
  const context = vm.createContext({
    document: { querySelector: createElement, createElement, addEventListener: noop },
    window: { addEventListener: noop },
    localStorage: { getItem: (key) => saves.get(key) ?? null, setItem: (key, value) => saves.set(key, String(value)) },
    performance: { now: () => 0 },
    requestAnimationFrame: (callback) => { nextFrame = callback; }
  });
  for (const script of gameScripts) script.runInContext(context);
  vm.runInContext(`
    startRound();
    player.x = 800;
    player.y = 250;
    nextSpawn = 99;
    ${setup}
  `, context);

  // Run the same 250 ms of game time at each frame rate.
  for (let frameNumber = 1; frameNumber <= fps / 4; frameNumber++) {
    nextFrame(frameNumber * 1000 / fps);
  }
  return vm.runInContext(outcome, context);
}

function playerShot(fps, edgeDistance) {
  return runScenario(fps, `
    build.bulletSpeed = 745 * 1.2 ** 4;
    launchBullet(0);
    const bullet = bullets[0];
    const targetRadius = 10;

    // At 120 FPS the closest point lies halfway between positions sampled by the old check.
    const target = {
      x: bullet.x + bullet.vx * 6.5 / 120,
      y: bullet.y + bullet.radius + targetRadius + (${edgeDistance}),
      radius: targetRadius,
      health: 1,
      speed: 0
    };
    enemies.push(target);
  `, 'target.health === 0');
}

function droneShot(fps) {
  return runScenario(fps, `
    shield = 1;
    const speed = 515;
    const shotRadius = 5;
    enemyShots.push({
      x: player.x - speed * 1.5 / 120,
      y: player.y + player.radius + shotRadius - 0.1,
      radius: shotRadius,
      vx: speed,
      vy: 0
    });
  `, 'shield === 0');
}

const results = [60, 120, 240].map((fps) => ({
  fps,
  checks: {
    'Касание снаряда': playerShot(fps, -0.1),
    'Точное касание границы': playerShot(fps, 0),
    'Промах за границей': !playerShot(fps, 0.1),
    'Касание снаряда дрона': droneShot(fps)
  }
}));

console.table(results.map(({ fps, checks }) => ({ 'Кадров/с': fps, ...checks })));
assert(results.every(({ checks }) => Object.values(checks).every(Boolean)),
  'Проверки касательных попаданий должны пройти при 60, 120 и 240 кадрах/с');

function checkMechanic(name, script) {
  assert(runScenario(120, `const passed = (() => { ${script} })();`, 'passed'), name);
  console.log(`✓ ${name}`);
}

checkMechanic('Перехватчик предупреждает о рывке и сохраняет курс после уклонения', `
  modeSelect.value = 'campaign';
  sortie = 1;
  startRound();
  cover = [];
  const ship = enterDrone('interceptor', 0, .5, 1);
  Object.assign(ship, { x: 400, y: 300, cooldown: 0, entryTimer: 0 });
  updateInterceptor(ship, 180, 0, .01);
  drawEnemy(ship);
  if (!ship.charge || ship.x !== 400 || ship.fleet !== fleets.swift) return false;
  updateInterceptor(ship, 0, 180, .39);
  updateInterceptor(ship, 0, 180, .05);
  return ship.x > 400 + ship.speed * .1 && ship.y === 300;
`);

checkMechanic('Литейный союз снижает лобовой урон и ремонтирует только в радиусе связи', `
  modeSelect.value = 'campaign';
  sortie = 6;
  startRound();
  cover = [];
  enemies.length = 0;
  const tank = enterDrone('armored', 0, .5, 1);
  const drone = enterDrone('healer', 0, .5, 1);
  Object.assign(tank, { x: 500, y: 300, entryTimer: 0 });
  Object.assign(drone, { x: 280, y: 300, entryTimer: 0 });
  damageEnemy(tank, 1, 510, 300, Math.PI);
  damageEnemy(tank, 1, 490, 300, 0);
  updateSupport(drone, -200, 0, .1);
  if (tank.health !== tank.maxHealth - 1.5 || drone.x <= 280 || drone.supportTarget) return false;
  drone.x = 410;
  updateSupport(drone, -200, 0, .1);
  drawEnemy(drone);
  drawEnemy(tank);
  return drone.supportTarget === tank && tank.health > tank.maxHealth - 1.5;
`);

checkMechanic('Кампания открывает обе ветки, сохраняет 25 миссий и не повторяет награды', `
  modeSelect.value = 'campaign';
  if (flightOpen(2) || flightOpen(25) || readCampaign([4, 5, 25]).length) return false;
  for (let n = 1; n <= 25; n++) {
    sortie = n;
    if (!flightOpen(n)) return false;
    startRound();
    const info = flightInfo();
    if (activeSector !== info.layout || bossPending !== (info.goal === 'boss') ||
        (wave.objective ?? (bossPending ? 'boss' : 'clear')) !== info.goal) return false;
    if (bossPending) {
      unspawned = 0;
      stepObjective(0, false);
      if (enemies.length !== 1 || enemies[0].variant !== (n === 25 ? motherShip : bossVariants[info.index])) return false;
      defeatWithChain(0);
      hitStop = 0;
    }
    if (mission?.route) {
      if (mission.route.length !== 3) return false;
      for (let i=0;i<8 && mission.cleared<3;i++) {
        const point = routeTarget(mission);
        player.x=point.x; player.y=point.y;
        dashTime=0.1;
        if (mission.cleared === 2 && (mission.id !== 'haul' || mission.returning)) break;
        stepMission(2);
      }
      mission.progress=2;
    }
    if (mission?.id === 'defend') mission.time = 0;
    if (mission?.id === 'race') {
      mission.collected = mission.crystals.length;
      player.x = mission.exit.x; player.y = mission.exit.y;
    }
    if (mission?.id === 'generators') mission.cleared = mission.generators.length;
    unspawned = 0;
    objectiveTime = objectiveDuration;
    const before = hangar.credits;
    stepObjective(0, false);
    if (!runEnded || hangar.credits !== before + info.credits || loadHangar().completed.length !== n) return false;
    if (n === 2 && !flightOpen(4)) return false;
    if (n === 1) {
      startRound(); finishLevel();
      if (hangar.credits !== before + info.credits) return false;
    }
  }
  return hangar.completed.length === 25;
`);

checkMechanic('Ветки покупаются последовательно и не влияют на ежедневный режим', `
  hangar.credits = 104;
  if (buyShipRank('scout', 0, 1) || buyShipRank('heavy', 0, 0)) return false;
  for (const branch of [1, 0]) for (let tier = 0; tier < 3; tier++) {
    if (!buyShipRank('scout', branch, tier) || buyShipRank('scout', branch, tier)) return false;
  }
  startRound();
  if (shield !== 3 || build.speed !== 290 || build.pierce !== 1 || hangar.credits !== 0 ||
      loadHangar().ranks.scout.join() !== '3,3' || shipStats(ships.heavy).speed !== 235) return false;
  modeSelect.value = 'daily';
  startRound();
  return shield === 1 && build.speed === 275 && build.pierce === 0 && build.dashRange === 1;
`);

checkMechanic('Модули закреплены за корпусом, комплекты действуют только в паре и вне ежедневного режима', `
  writeSave('sector-09-hangar', { modules: ['injector','capacitor','plating','fake'],
    equipment: { scout: {drive:'injector',core:'capacitor'}, heavy: {drive:'plating',core:'ionizer'} } });
  Object.assign(hangar, loadHangar());
  if (hangar.modules.length !== 3 || Object.keys(hangar.equipment.heavy).length) return false;
  startRound();
  if (build.speed !== 295 || build.dashRange !== 1.2 || Math.abs(build.dashCooldown - 2.2) > 1e-6) return false;
  modeSelect.value = 'daily';
  startRound();
  if (build.speed !== 275 || build.dashRange !== 1 || build.dashCooldown !== 2.4) return false;
  const slots = hangar.equipment.scout;
  slots.core = 'plating';
  if (shipStats(ships.scout).dashRange !== 1 || shipStats(ships.scout).shield !== 2) return false;
  slots.drive = 'damper';
  if (shipStats(ships.scout).shieldPerLevel !== 1) return false;
  slots.drive = 'accelerator';
  slots.core = 'ionizer';
  return shipStats(ships.scout).pierce === 1 && shipStats(ships.heavy).pierce === 0;
`);

checkMechanic('Шторм оглушает ближнюю цель, Эгида перехватывает только близкие снаряды', `
  hangar.activeShip = 'storm';
  startRound();
  cover = [];
  enemies.push({x:player.x+80,y:player.y,health:2},{x:player.x+240,y:player.y,health:2});
  finishShipDash();
  drawPlayer();
  if (enemies[0].statuses?.stun.remaining !== 0.65 || enemies[1].statuses) return false;
  hangar.activeShip = 'aegis';
  startRound();
  for (const dx of [80,240]) enemyShots.push(Object.assign(enemyShotPool.acquire(),
    {x:player.x+dx,y:player.y,vx:0,vy:0,radius:5}));
  finishShipDash();
  drawPlayer();
  return enemyShots.length === 1 && enemyShots[0].x === player.x+240 && invulnerable === 0.35;
`);

checkMechanic('Развитые способности действуют в бою и не суммируются заново при смене сектора', `
  for (const ship of Object.values(ships)) {
    hangar.activeShip = ship.hull;
    hangar.ranks[ship.hull] = [3,3];
    startRound();
    startLevel();
    if (ship.hull === 'phantom') {
      startDash();
      if (Math.abs(invulnerable - dashDuration - 0.85) > 1e-6) return false;
    }
    if (ship.hull === 'frost') {
      cover = [];
      enemies.push({x: 945, y: 405, health: 2});
      finishShipDash();
      if (enemies[0].statuses?.slow.remaining !== 2.5) return false;
    }
    if (ship.hull === 'pulsar') {
      finishShipDash();
      if (bullets.length !== 14) return false;
    }
    if (ship.hull === 'phoenix') {
      shield = 0;
      if (!takeHit() || shield !== 5 || invulnerable !== 1.75) return false;
    }
  }
  return true;
`);

checkMechanic('Фантом остаётся неуязвимым после рывка, затем защита исчезает', `
  hangar.activeShip = 'phantom';
  startRound();
  startDash();
  stepPlayer(0.16);
  if (Math.abs(invulnerable - 0.55) > 1e-6) return false;
  stepPlayer(0.56);
  return invulnerable <= 0;
`);

checkMechanic('Иней замедляет только открытые цели в радиусе волны', `
  hangar.activeShip = 'frost';
  startRound();
  cover = [{x: 760, y: 350, width: 18, height: 110}];
  for (const x of [620, 820, 420]) enemies.push({x, y: 405, health: 3});
  finishShipDash();
  return enemies[0].statuses.slow.remaining === 2 && !enemies[1].statuses && !enemies[2].statuses;
`);

checkMechanic('Пульсар выпускает восемь импульсов за рывок без удержания огня', `
  hangar.activeShip = 'pulsar';
  startRound();
  startDash();
  for (let i = 0; i < 30; i++) stepPlayer(1/120);
  return bullets.length === 8 && bullets.every(b => b.weapon === weapons.pulse);
`);

checkMechanic('Возрождение Феникса даётся один раз за забег', `
  hangar.activeShip = 'phoenix';
  startRound();
  shield = 0;
  if (!takeHit() || shield !== 2 || player.revivalReady) return false;
  level++;
  startLevel();
  shield = 0;
  if (takeHit() || playing) return false;
  startRound();
  return player.revivalReady && runLoadout('daily').ship === ships.scout;
`);

checkMechanic('Отрезок пересекает ближайшее укрытие с учётом радиуса', `
  cover = [{ x: 100, y: 200, width: 20, height: 20 }, { x: 60, y: 200, width: 20, height: 20 }];
  return coverIntersection(0, 195, 120, 0) === Infinity
    && coverIntersection(0, 195, 120, 0, 5) === 55 / 120
    && coverIntersection(120, 210, 0, 0) === 0;
`);

checkMechanic('Пересечение снаряда учитывает касание и предел отрезка', `
  const shot = { x: 0, y: 4, radius: 1 };
  const target = { radius: 3 };
  return projectileIntersection(shot, target, 8, 0, 16, 0) === 0.5
    && projectileIntersection(shot, target, 8, 0, 7, 0) === Infinity
    && projectileIntersection(shot, target, 0, 0, 0, 0) === 0;
`);

checkMechanic('Контакт с краем арены учитывает радиус, направление и попадание в угол', `
  const shot = { x: 13, y: 13, radius: 3 };
  const side = arenaContact(shot, -20, 0);
  const corner = arenaContact(shot, -20, -20);
  const boundary = { x: width - 3, y: 250, radius: 3 };
  return side.time === 0.5 && side.reflectX && !side.reflectY
    && corner.time === 0.5 && corner.reflectX && corner.reflectY
    && arenaContact(shot, 0, 0) === null && arenaContact(shot, -9, 0) === null
    && arenaContact(boundary, 2, 0).time === 0 && arenaContact(boundary, -2, 0) === null;
`);

checkMechanic('Рывок защищает от контакта и останавливается у укрытия', `
  player.x = 530;
  player.y = 250;
  keys.add('KeyD');
  enemies.push({ x: 555, y: 250, radius: 10, health: 1, speed: 0 });
  startDash();
  for (let i = 0; i < 20; i++) update(1 / 120);
  const end = player.x;
  startDash();
  return playing && shield === 1 && end > 570 && end + player.radius < 594 && dashTime === 0;
`);

checkMechanic('Выживание завершается по таймеру даже при живых врагах', `
  level = 2;
  startLevel();
  nextSpawn = 0;
  update(1 / 120);
  objectiveTime = objectiveDuration - 0.001;
  update(1 / 120);
  return enemies.length > 0 && !playing && choices.children.length === 3 && remainingDisplay.textContent === '0 с';
`);

checkMechanic('Захват идёт только в зоне и сохраняет прогресс при выходе', `
  level = 3;
  startLevel();
  nextSpawn = 99;
  update(1 / 120);
  if (objectiveTime !== 0) return false;
  player.y = capturePoint.y;
  update(1 / 120);
  const progress = objectiveTime;
  player.y += capturePoint.radius + 20;
  update(1 / 120);
  if (progress === 0 || objectiveTime !== progress) return false;
  player.y = capturePoint.y;
  objectiveTime = objectiveDuration - 0.001;
  update(1 / 120);
  return !playing && remainingDisplay.textContent === '100%';
`);

checkMechanic('Мина срабатывает после двух секунд', `
  cover = [];
  armMine({ x: player.x, y: player.y, cooldown: 0 }, 1 / 120);
  for (let i = 0; i < 239; i++) updateHazards(1 / 120, false);
  if (mines.length !== 1 || shield !== 1) return false;
  updateHazards(1 / 120, false);
  updateHazards(1 / 120, false);
  return mines.length === 0 && shield === 0;
`);

checkMechanic('Луч показывает направление, упирается в укрытие и бьёт в открытом проходе', `
  const enemy = { type: 'laser', x: 500, y: 250, angle: 0, cooldown: 0, windup: 0, speed: 0, radius: 19 };
  player.x = 800;
  updateShooter(enemy, 300, 0, 1 / 120);
  if (enemy.windup > 0) return false;
  enemy.windup = 0.001;
  updateShooter(enemy, 300, 0, 1 / 120);
  updateHazards(1 / 120, false);
  if (shield !== 1 || beams[0].x + beams[0].dx >= 594) return false;
  cover = [];
  updateShooter(enemy, 300, 0, 3);
  if (enemy.windup !== laserWindup) return false;
  updateShooter(enemy, 0, 300, laserWindup);
  updateHazards(1 / 120, false);
  return shield === 0 && beams[1].dy === 0;
`);

checkMechanic('Босс меняет залп и вызывает подкрепление, победа даёт сменить оружие', `
  level = 5;
  startLevel();
  nextSpawn = 99;
  unspawned = 0;
  update(1 / 120);
  const boss = enemies[0];
  boss.health = boss.maxHealth / 2;
  update(1 / 120);
  if (!boss.enraged || enemies.length !== 3 || volleyOffsets(boss).length !== 5) return false;
  while (enemies.length) defeatWithChain(0);
  if (hitStop !== 0.1) return false;
  update(1 / 120);
  if (!playing) return false;
  hitStop = 0;
  update(1 / 120);
  if (playing || choices.children.length !== 3) return false;
  const weapon = choices.firstElementChild.children[0].textContent;
  choices.firstElementChild.click();
  if (playing || choices.children.length < 2) return false;
  choices.firstElementChild.click();
  return playing && level === 6 && build.weapon !== 'pulse' && weapons[build.weapon].name === weapon;
`);

checkMechanic('Оружие меняет дальность, пробитие и наведение', `
  cover = [];
  build.weapon = 'shotgun';
  fire();
  if (bullets.length !== 5 || bullets.some((bullet) => bullet.range !== 300)) return false;
  bullets.length = 0;
  build.weapon = 'rail';
  launchBullet(0);
  if (bullets[0].hitsLeft !== 3 || bullets[0].damage !== 2) return false;
  bullets.length = 0;
  build.weapon = 'homing';
  launchBullet(0);
  enemies.push({ x: player.x + 100, y: player.y + 100 });
  steerRocket(bullets[0], 1 / 120);
  return bullets[0].vy > 0 && Math.abs(Math.hypot(bullets[0].vx, bullets[0].vy) - bullets[0].speed) < 0.001;
`);

checkMechanic('Статусы продлеваются без сброса тика и действуют до конца таймера', `
  const enemy = { health: 9, x: 100, y: 120 };
  applyStatus(enemy, 'burn', 1.1);
  applyStatus(enemy, 'poison', 0.7);
  applyStatus(enemy, 'slow', 0.8);
  applyStatus(enemy, 'stun', 0.25);
  if (updateStatuses(enemy, 0.25) !== 0 || enemy.health !== 9) return false;
  applyStatus(enemy, 'burn', 1.1);
  if (updateStatuses(enemy, 0.45) !== 0.55 || enemy.health !== 7) return false;
  updateStatuses(enemy, 0.65);
  return enemy.health === 6 && Object.keys(enemy.statuses).length === 0;
`);

checkMechanic('Рикошет потребляет заряд и разворачивает снаряд от стены', `
  cover = [{ x: 860, y: 200, width: 20, height: 100 }];
  build.bounces = 1;
  const bullet = launchBullet(0);
  for (let i = 0; i < 10; i++) update(1 / 120);
  return bullets.includes(bullet) && bullet.bounces === 0 && bullet.vx < 0 && bullet.x < 857;
`);

checkMechanic('Пул переиспользует снаряд и очищает попадания и след', `
  const first = launchBullet(0);
  first.hitEnemies.add({});
  first.trailCount = 8;
  startLevel();
  const second = launchBullet(1);
  return first === second && second.hitEnemies.size === 0 && second.trailCount === 0 && second.angle === 1;
`);

checkMechanic('Выбор маршрута на 30 волнах даёт три разных варианта вне последних четырёх секторов', `
  const random = seededRandom('map-rotation');
  const history = [arenaLayouts[0]];
  for (let i = 0; i < 30; i++) {
    const choices = sectorChoices(history, random);
    if (!choices.some(map => map.space) || !choices.some(map => !map.space)) return false;
    if (new Set(choices).size !== 3 || choices.some((map) => history.slice(-4).includes(map))) return false;
    history.push(choices[0]);
  }
  return true;
`);

checkMechanic('Космические маршруты проходимы, стартовые позиции свободны', `
  const maps = arenaLayouts.filter(map => map.space);
  return maps.length === 5 && maps.every(map => isSectorConnected(map.cover, map.spawnPoints.player) &&
    map.hazards.every(h => Math.hypot(h.x - 720, h.y - 405) > h.radius + 25));
`);

checkMechanic('Склад сохраняет проходимость и воспроизводит укрытия по seed', `
  const map = arenaLayouts.find((layout) => layout.procedural);
  let generated = false;
  for (let i = 0; i < 24; i++) {
    const state = prepareSector(map, seededRandom(i));
    if (!isSectorConnected(state.walls, map.spawnPoints.player)) return false;
    generated ||= state.walls.length > map.cover.length;
    const second = prepareSector(map, seededRandom(i));
    if (JSON.stringify(state.walls) !== JSON.stringify(second.walls)) return false;
  }
  const closed = [
    { x: 310, y: 300, width: 230, height: 30 }, { x: 310, y: 490, width: 230, height: 30 },
    { x: 310, y: 330, width: 30, height: 160 }, { x: 510, y: 330, width: 30, height: 160 }
  ];
  return generated && !isSectorConnected(closed, map.spawnPoints.player);
`);

checkMechanic('Реактор переключает цель, а бочка и укрытия реагируют на попадание', `
  const reactor = arenaLayouts.find((layout) => layout.objective === 'capture');
  startLevel(reactor);
  if (wave.objective !== 'capture') return false;
  waveTime = 3.2;
  updateSector(1 / 120, false);
  if (!cover.includes(sectorState.door)) return false;
  waveTime = 5.4;
  updateSector(1 / 120, false);
  if (cover.includes(sectorState.door)) return false;
  const storage = arenaLayouts.find((layout) => layout.procedural);
  startLevel(storage);
  nextSpawn = 99;
  const barrel = sectorState.hazards[0];
  const wall = cover[0];
  cover = [wall];
  build.damage = 6;
  player.x = 275;
  player.y = 340;
  launchBullet(0);
  for (let i = 0; i < 22; i++) update(1 / 120);
  if (cover.includes(wall)) return false;
  player.x = barrel.x - 100;
  player.y = barrel.y;
  launchBullet(0);
  for (let i = 0; i < 22; i++) update(1 / 120);
  return barrel.detonated && storage.cover[0].health === 6;
`);

checkMechanic('Ежедневный забег повторяет спавн, а режим на время завершает игру и начисляет кредиты один раз', `
  modeSelect.value = 'daily';
  startRound();
  spawnEnemy();
  const first = JSON.stringify(enemies[0]);
  settings.effects = false;
  startRound();
  spawnEnemy();
  if (JSON.stringify(enemies[0]) !== first) return false;
  modeSelect.value = 'timed';
  startRound();
  score = 15;
  const previous = hangar.credits;
  runClock = 300 - 0.001;
  update(1 / 120);
  endRound(true);
  if (playing || hangar.credits !== previous + 7 || hangar.achievements.includes('timed')) return false;
  startRound();
  for (; level <= timedAchievementWaves; level++) finishLevel();
  score = 15;
  runClock = 300 - 0.001;
  const before = hangar.credits;
  update(1 / 120);
  endRound(true);
  return !playing && hangar.credits === before + runCredits(15, timedAchievementWaves) + achievementCredits.timed && hangar.achievements.includes('timed');
`);

checkMechanic('Крайняя защитная сборка ограничена 12 зарядами и теряет щит при повторных ударах', `
  for (const upgrade of [...upgrades, ...rareUpgrades]) {
    if (defensiveStats.has(upgrade.stat) && Number.isFinite(upgrade.limit)) {
      for (let i = 0; i < upgrade.limit; i++) upgrade.apply(build);
    }
  }
  shield = 100;
  startLevel();
  if (shield !== 12 || build.dashCooldown <= dashDuration) return false;
  for (let i = 0; i < 12; i++) if (!takeHit()) return false;
  return !takeHit() && !playing;
`);

checkMechanic('После 16-й волны растут число целей, темп спавна и броня без чрезмерного разгона дронов', `
  const sample = (waveLevel) => {
    level = waveLevel;
    startLevel(arenaLayouts[0]);
    sectorCondition = null;
    const armored = enterDrone('armored', 0, 0.5, 1, () => 0.99);
    const standard = enterDrone('standard', 0, 0.5, 1, () => 0.99);
    const scout = enterDrone('scout', 0, 0.5, 1, () => 0.99);
    stepSpawns(1);
    return { interval: nextSpawn, armored, standard, scout };
  };
  const mid = sample(16);
  const late = sample(26);
  if (waveSize(16) !== 108 || waveSize(200) <= waveSize(26) || waveSize(26) <= 108 ||
      late.interval >= mid.interval || late.armored.health <= mid.armored.health ||
      late.standard.speed >= ships.heavy.speed || late.scout.speed >= ships.scout.speed) return false;
  level = 26;
  build.slow = 0;
  startLevel(arenaLayouts[0]);
  invulnerable = 100;
  const expected = unspawned;
  for (let i = 0; i < 6000 && unspawned > 0 && playing; i++) update(1 / 120);
  return playing && expected > 108 && spawned === expected && unspawned === 0;
`);

checkMechanic('Сборка максимальной скорострельности сохраняет интервалы, а дробовик и рельсотрон имеют разные роли', `
  for (const upgrade of [...upgrades, ...rareUpgrades].filter(({ stat }) => stat === 'cooldown')) {
    for (let i = 0; i < upgrade.limit; i++) upgrade.apply(build);
  }
  const interval = fireInterval(build);
  upgrades.find(({ stat }) => stat === 'fanShots').apply(build);
  const shotgun = weapons.shotgun;
  const rail = weapons.rail;
  build.weapon = 'shotgun';
  const closeDamage = shotgun.damage(build) * shotgun.fanSize(build) / fireInterval(build);
  build.weapon = 'rail';
  const railDamage = rail.damage(build) * rail.fanSize(build) / fireInterval(build);
  const floors = Object.keys(weapons).every((weapon) =>
    fireInterval({ ...build, weapon, cooldown: 0.001 }) === (weapon === 'beam' ? 0.08 : 0.05));
  return interval === 0.05 && floors && closeDamage > railDamage
    && rail.targets(build) > shotgun.targets(build) && rail.launch(build, player, 0).range > shotgun.launch(build, player, 0).range;
`);

checkMechanic('Гиперпрыжок только при смене системы, прибытие не расходует время миссии', `
  modeSelect.value = 'campaign';
  sortie = 1;
  startRound();
  if (!(arrival.time < 0)) return false;
  for (let i = 0; i < 36; i++) {
    if (cinematicStep(0.05) !== 0) return false;
    draw();
  }
  if (waveTime || runClock || !skipArrival()) return false;
  sortie = 2;
  startRound();
  if (arrival.time !== 0) return false;
  startDash();
  if (arrival || dashTime) return false;
  sortie = 6;
  startRound();
  if (!(arrival.time < 0)) return false;
  settings.effects = false;
  return cinematicStep(0.01) === 0.01 && !arrival;
`);

checkMechanic('Замедление после босса удерживает экран наград до конца взрыва', `
  level = 5;
  startLevel();
  unspawned = 0;
  spawnBoss();
  defeatWithChain(0);
  for (let i = 1; i <= 20; i++) frame(i * 47);
  if (!playing || !collapse || collapse.time < 0.7 || runClock > 0) return false;
  for (let i = 21; i <= 34; i++) frame(i * 47);
  return !playing && !collapse && choices.children.length === 3;
`);

checkMechanic('Пять боссов теряют модули независимо и переходят в третью фазу', `
  modeSelect.value = 'campaign';
  for (let n = 5; n <= 25; n += 5) {
    sortie = n;
    startRound();
    cover = [];
    enemies.length = 0;
    spawnBoss();
    const boss = enemies[0];
    const [left, right] = boss.modules;
    const initial = volleyOffsets(boss).length;
    damageEnemy(boss, 1, boss.x, boss.y);
    if (left.hp !== left.maxHp || right.hp !== right.maxHp) return false;
    damageEnemy(boss, left.hp, boss.x + boss.radius * Math.cos(moduleBearing),
      boss.y - boss.radius * Math.sin(moduleBearing));
    if (left.hp || right.hp !== right.maxHp) return false;
    if (sortie !== 10 && volleyOffsets(boss).some(a => a < 0)) return false;
    if (sortie === 10 || sortie === 25) {
      boss.summonTimer = 0;
      summonBossDrones(boss, 0.01);
      if (enemies.length !== 2) return false;
    }
    boss.health = boss.maxHealth / 2;
    updateBoss(boss, 300, 0, 0.01);
    if (!boss.enraged || boss.critical) return false;
    boss.health = boss.maxHealth / 4;
    updateBoss(boss, 300, 0, 0.01);
    if (!boss.critical || baseVolleyOffsets(boss).length <= initial) return false;
    drawEnemy(boss);
    drawBossTransition(boss);
    drawBossHud(1440, 0);
    defeatWithChain(0);
  }
  return true;
`);

checkMechanic('Три новых босса используют призыв, лазерные сектора и турели', `
  cover = [];
  level = 10;
  spawnBoss();
  let boss = enemies[0];
  boss.summonTimer = 0;
  updateBoss(boss, 250, 0, 1 / 120);
  if (enemies.length !== 3 || boss.variant !== bossVariants[1]) return false;
  enemies.length = 0;
  level = 15;
  spawnBoss();
  boss = enemies[0];
  boss.windup = 0.001;
  updateShooter(boss, 250, 0, 1 / 120);
  if (beams.length !== 3) return false;
  enemies.length = 0;
  level = 20;
  spawnBoss();
  boss = enemies[0];
  boss.health = boss.maxHealth / 2;
  updateBoss(boss, 250, 0, 1 / 120);
  return boss.enraged && sectorState.hazards.filter(({ type }) => type === 'turret').length === 2;
`);

checkMechanic('Дуговая пушка с максимальными улучшениями не запирает обычного дрона и боссов в оглушении', `
  build.weapon = 'arc';
  for (const upgrade of [...upgrades, ...rareUpgrades]) {
    if (upgrade.stat !== 'cooldown' && upgrade.stat !== 'statusDuration') continue;
    for (let rank = 0; rank < upgrade.limit; rank++) upgrade.apply(build);
  }
  cover = [];
  player.x = 800;
  player.y = 405;
  const dt = 1 / 120;
  const interval = fireInterval(build);
  if (interval > 0.17) return false;
  const simulate = (enemy) => {
    enemy.x = 500;
    enemy.y = 405;
    enemy.speed = 70;
    enemies.splice(0, enemies.length, enemy);
    let remaining = 0;
    let mobile = 0;
    let window = false;
    for (let i = 0; i < 540; i++) {
      remaining -= dt;
      if (remaining <= 0) {
        applyStatus(enemy, 'stun', 0.55 * build.statusDuration);
        remaining += interval;
      }
      stepEnemies(dt);
      if (!enemy.statuses?.stun) mobile += dt;
      if (enemy.vulnerableTime > 0 &&
          !bossShieldBlocks(enemy, Math.cos(enemy.angle), Math.sin(enemy.angle), 0)) window = true;
    }
    return { mobile, window };
  };
  const drone = { type: 'standard', health: 25, radius: 14 };
  if (simulate(drone).mobile < 0.9 || drone.x < 530) return false;
  level = 5;
  spawnBoss();
  const rotating = enemies.at(-1);
  if (simulate(rotating).mobile < 2 || rotating.shieldAngle < 1) return false;
  level = 10;
  spawnBoss();
  const volley = enemies.at(-1);
  return simulate(volley).window;
`);

checkMechanic('Огненный след поджигает цель, тик учитывает длительность статуса, стена блокирует поджог', `
  build.statusDuration = 1.35 ** 2;
  build.fireTrail = true;
  cover = [];
  launchBullet(0);
  for (let i = 0; i < 12; i++) stepBullets(1 / 120);
  const patch = firePatches[0];
  if (!patch) return false;
  const angled = launchBullet(Math.PI / 3);
  for (let i = 0; i < 12; i++) stepBullets(1 / 120);
  if (!bullets.includes(angled) || Math.abs(firePatches.at(-1).angle - Math.PI / 3) > 1e-8) return false;
  const target = { x: patch.x + 18, y: patch.y, radius: 10, health: 10 };
  enemies.push(target);
  cover = [{ x: patch.x + 7, y: patch.y - 20, width: 4, height: 40 }];
  updateFirePatches(0.01);
  if (target.statuses?.burn) return false;
  cover = [];
  updateFirePatches(0.01);
  target.x += 60;
  updateStatuses(target, 1.7);
  return target.health === 7 && target.statuses.burn.remaining > 0;
`);

checkMechanic('Граф маршрутов используется повторно и сбрасывается при двери и разрушении стены', `
  startLevel(arenaLayouts.find((map) => map.door));
  const graph = coverVisibilityGraph(14);
  if (graph !== coverVisibilityGraph(14) || graph === coverVisibilityGraph(16)) return false;
  waveTime = 3.2;
  updateSector(1 / 120, false);
  const closed = coverVisibilityGraph(14);
  if (closed === graph || closed.length <= graph.length) return false;
  waveTime = 5.4;
  updateSector(1 / 120, false);
  if (coverVisibilityGraph(14).length !== graph.length) return false;
  const wall = { x: 900, y: 200, width: 20, height: 100, health: 1 };
  cover = [wall];
  const before = coverVisibilityGraph(14);
  const path = findCoverWaypoint(800, 250, 1000, 250, 14);
  if (!path || coverIntersection(800, 250, path.x - 800, path.y - 250, 14) !== Infinity) return false;
  hitSectorObject({ x: 800, y: 250, radius: 3, damage: 1 }, 97 / 200, 200, 0);
  return before.length === 4 && coverVisibilityGraph(14).length === 0;
`);

checkMechanic('Действия врагов и расход RNG в одной волне не меняют ежедневные награды и спавн следующей', `
  modeSelect.value = 'daily';
  const snapshot = (extraActions) => {
    startRound();
    level = 4;
    startLevel();
    if (extraActions) {
      for (let i = 0; i < 20; i++) {
        spawnEnemy();
        enterDrone('scout', i % 4, behaviorRandom(), 1);
      }
    }
    finishLevel();
    const rewards = choices.children.map((button) => button.children[0].textContent);
    choices.firstElementChild.click();
    const routes = choices.children.map((button) => button.children[0].textContent);
    choices.firstElementChild.click();
    if (extraActions) {
      for (let i = 0; i < 9; i++) enterDrone('scout', i % 4, behaviorRandom(), 1);
    }
    spawnEnemy();
    const { type, x, y, speed } = enemies.at(-1);
    return JSON.stringify({ rewards, routes, type, x, y, speed, walls: cover });
  };
  return snapshot(false) === snapshot(true)
    && dailyRunSeed(new Date('2026-12-10T23:59:59Z')) !== dailyRunSeed(new Date('2026-12-11T00:00:00Z'));
`);

checkMechanic('Ангар восстанавливает корабль и приоритет орудия для награды за босса', `
  writeSave('sector-09-hangar', { ships: ['heavy'], weapons: ['beam'], activeShip: 'heavy', activeWeapon: 'beam' });
  const unlocked = loadHangar();
  writeSave('sector-09-hangar', { activeShip: 'heavy', activeWeapon: 'beam' });
  const locked = loadHangar();
  if (unlocked.activeShip !== 'heavy' || unlocked.activeWeapon !== 'beam' ||
      locked.activeShip !== 'scout' || locked.activeWeapon !== '') return false;
  Object.assign(hangar, unlocked);
  startRound();
  if (shield !== 3 || build.weapon !== 'shotgun') return false;
  hangar.activeShip = 'runner';
  startRound();
  if (shield !== 2 || build.weapon !== 'cryo') return false;
  level = 5;
  startLevel();
  finishLevel();
  if (choices.firstElementChild.firstElementChild.textContent !== weapons.beam.name) return false;
  choices.firstElementChild.click();
  if (build.weapon !== 'beam') return false;
  const dailyRewards = () => {
    modeSelect.value = 'daily';
    startRound();
    if (shield !== 1 || build.weapon !== 'pulse') throw new Error('Старт ежедневного забега изменился');
    level = 5;
    startLevel();
    finishLevel();
    return choices.children.map((button) => button.firstElementChild.textContent).join('|');
  };
  const daily = dailyRewards();
  hangar.activeWeapon = '';
  hangar.weapons.length = 0;
  return daily === dailyRewards();
`);

checkMechanic('Луч блокируется стеной, перегревается и возобновляет огонь после охлаждения', `
  build.weapon = 'beam';
  build.cooldown = 0.02;
  player.angle = 0;
  cover = [{ x: 930, y: 210, width: 18, height: 84 }];
  const target = { x: 976, y: 250, radius: 10, health: 100 };
  enemies.push(target);
  pointer.held = true;
  for (let i = 0; i < 24; i++) stepWeapon(1 / 120);
  if (target.health !== 100 || playerBeam.endX >= 930 || bullets.length) return false;
  cover = [];
  for (let i = 0; i < 280 && !playerBeam.overheated; i++) stepWeapon(1 / 120);
  if (!playerBeam.overheated || target.health >= 100 || fireInterval(build) !== 0.08) return false;
  const health = target.health;
  for (let i = 0; i < 45; i++) stepWeapon(1 / 120);
  if (playerBeam.visible || target.health !== health) return false;
  for (let i = 0; i < 120; i++) stepWeapon(1 / 120);
  return !playerBeam.overheated && playerBeam.visible && target.health < health;
`);

checkMechanic('Луч заканчивается на границе арены и пропускает входящего дрона', `
  build.weapon = 'beam';
  cover = [];
  player.x = width - 120;
  player.angle = 0;
  const entering = { x: width - 40, y: player.y, radius: 12, health: 3, entryTimer: 0.1 };
  const outside = { x: width + 15, y: player.y, radius: 10, health: 3 };
  enemies.push(entering, outside);
  traceBeam(true);
  if (entering.health !== 3 || outside.health !== 3 || playerBeam.endX !== width) return false;
  entering.entryTimer = 0;
  traceBeam(true);
  if (entering.health !== 2 || playerBeam.endX >= entering.x) return false;
  player.x = width - 15;
  traceBeam(false);
  return playerBeam.x === width && playerBeam.endX === width;
`);

checkMechanic('Скорострельный луч быстрее перегревается после того же числа импульсов', `
  build.weapon = 'beam';
  cover = [];
  const target = { x: 900, y: player.y, radius: 10, health: 100 };
  enemies.push(target);
  player.angle = 0;
  function burst(cooldown) {
    build.cooldown = cooldown;
    target.health = 100;
    resetPlayerBeam();
    let frames = 0;
    while (!playerBeam.overheated && frames < 600) {
      stepBeam(1 / 120, true);
      frames++;
    }
    return { frames, hits: 100 - target.health };
  }
  const standard = burst(0.14);
  const rapid = burst(0.14 * 0.75);
  return standard.hits === 14 && rapid.hits === standard.hits && rapid.frames < standard.frames;
`);

checkMechanic('Тепловой луч перегревает фронтальный щит дрона и добивает его в бою', `
  build.weapon = 'beam';
  cover = [];
  pointer.x = player.x + 450;
  pointer.y = player.y;
  pointer.held = true;
  const enemy = { type: 'barrier', x: player.x + 280, y: player.y, angle: Math.PI,
    radius: droneTypes.barrier.radius, health: droneTypes.barrier.health, speed: droneTypes.barrier.speed };
  enemies.push(enemy);
  for (let frame = 0; frame < 38; frame++) update(1 / 120);
  if (enemy.health !== 3 || !barrierBlocks(enemy, -10, 0) || barrierHeat(enemy) <= 0) return false;
  for (let frame = 38; frame < 68; frame++) update(1 / 120);
  if (enemy.health !== 3 || !barrierShieldDown(enemy)) return false;
  for (let frame = 0; frame < 120 && enemies.includes(enemy); frame++) update(1 / 120);
  return playing && enemy.health === 0 && !enemies.includes(enemy) && score === 1;
`);

checkMechanic('Щит дрона остывает между импульсами и восстанавливается после отключения', `
  build.weapon = 'beam';
  cover = [];
  player.angle = 0;
  const enemy = { type: 'barrier', x: player.x + 200, y: player.y, angle: Math.PI, radius: 19, health: 3 };
  enemies.push(enemy);
  for (let i = 0; i < 4; i++) {
    traceBeam(true);
    runClock += 1;
  }
  if (!barrierBlocks(enemy, -10, 0) || barrierHeat(enemy) !== 0 || enemy.health !== 3) return false;
  for (let i = 0; i < 4; i++) {
    traceBeam(true);
    runClock += fireInterval(build);
  }
  if (barrierBlocks(enemy, -10, 0) || enemy.health !== 3) return false;
  runClock += 1.9;
  return barrierBlocks(enemy, -10, 0) && barrierHeat(enemy) === 0;
`);

checkMechanic('Непрерывный луч добивает босса с большим запасом здоровья через уязвимый сектор', `
  build.weapon = 'beam';
  cover = [];
  player.angle = 0;
  pointer.held = true;
  const boss = { type: 'boss', x: player.x + 240, y: player.y, radius: 38, health: 42, maxHealth: 42,
    shieldMode: 'rotating', shieldAngle: 0 };
  enemies.push(boss);
  for (let i = 0; i < 8; i++) traceBeam(true);
  if (boss.health !== boss.maxHealth || barrierShieldDown(boss)) return false;
  boss.shieldAngle = Math.PI;
  for (let frame = 0; frame < 12 * 120 && enemies.includes(boss); frame++) stepWeapon(1 / 120);
  return boss.health === 0 && !enemies.includes(boss) && score === 1 && hangar.achievements.includes('boss');
`);

checkMechanic('Пул наград учитывает текущее орудие и минимальный интервал луча', `
  const excluded = ['Широкий веер', 'Веер', 'Тыловая пушка', 'Бортовые пушки',
    'Реактивные заряды', 'Рикошет', 'Огненный след', 'Тяжёлый залп'];
  const pool = [...upgrades, ...rareUpgrades];
  const stats = { ...build, shield, weapon: 'beam' };
  const excludedForBeam = pool.filter((upgrade) => excluded.includes(upgrade.name));
  if (excludedForBeam.length !== excluded.length || excludedForBeam.some((upgrade) => improvesBuild(upgrade, stats))) return false;
  if (excludedForBeam.some((upgrade) => !improvesBuild(upgrade, { ...stats, weapon: 'pulse' }))) return false;
  const pierce = upgrades.find((upgrade) => upgrade.stat === 'pierce');
  if (!improvesBuild(pierce, stats) || improvesBuild(pierce, { ...stats, weapon: 'grenade' })) return false;
  const rapid = upgrades.find((upgrade) => upgrade.stat === 'cooldown');
  if (!improvesBuild(rapid, stats) || improvesBuild(rapid, { ...stats, cooldown: 0.08 })) return false;
  const duration = rareUpgrades.find((upgrade) => upgrade.stat === 'statusDuration');
  if (improvesBuild(duration, { ...stats, fireTrail: true })
      || !improvesBuild(duration, { ...stats, poison: true })
      || !improvesBuild(duration, { ...stats, weapon: 'cryo' })) return false;
  build.weapon = 'beam';
  for (let i = 0; i < 40; i++) {
    runSeed = 'reward-test-' + i;
    choices.replaceChildren();
    finishLevel();
    const names = choices.children.map((button) => button.children[0].textContent);
    if (names.length !== 3 || names.some((name) => excluded.includes(name))) return false;
  }
  return true;
`);

checkMechanic('Ускоритель можно снова взять после расходования бонуса на волну', `
  const upgrade = upgrades.find((item) => item.stat === 'nextWaveSpeed');
  if (!improvesBuild(upgrade, build)) return false;
  upgrade.apply(build);
  build.ranks.set(upgrade, 1);
  if (improvesBuild(upgrade, build)) return false;
  level++;
  startLevel();
  return build.waveSpeed === 1.3 && build.nextWaveSpeed === 1 && improvesBuild(upgrade, build);
`);

checkMechanic('Граната рикошетит, подрывается по таймеру или контакту, урон не проходит через стену', `
  build.weapon = 'grenade';
  cover = [{ x: 895, y: 200, width: 12, height: 100 }];
  const grenade = launchBullet(0);
  for (let i = 0; i < 30; i++) stepBullets(1 / 120);
  if (!bullets.includes(grenade) || grenade.bounces !== 2 || grenade.vx >= 0) return false;
  for (let i = 0; i < 81; i++) stepBullets(1 / 120);
  if (bullets.length !== 0 || !shockwaves.some((wave) => wave.radius === 84)) return false;
  const near = { x: 868, y: 250, startX: 868, startY: 250, radius: 12, health: 6 };
  const blocked = { x: 920, y: 250, startX: 920, startY: 250, radius: 10, health: 6 };
  const fringe = { x: 868, y: 317, radius: 10, health: 6 };
  const outside = { x: 868, y: 351, radius: 10, health: 6 };
  enemies.push(near, blocked, fringe, outside);
  launchBullet(0);
  for (let i = 0; i < 12; i++) stepBullets(1 / 120);
  if (near.health !== 3 || blocked.health !== 6 || fringe.health !== 5 || outside.health !== 6 ||
      bullets.length !== 0) return false;
  cover = [];
  player.x = width - 32;
  player.y = 400;
  const edge = launchBullet(0);
  for (let i = 0; i < 6; i++) stepBullets(1 / 120);
  return edge.bounces === 2 && edge.vx < 0;
`);

checkMechanic('Взрыв гранаты зажигает видимую бочку и разрушает укрытие без урона за ним', `
  build.weapon = 'grenade';
  const front = { x: 880, y: 235, width: 22, height: 35, health: 3 };
  const back = { x: 920, y: 235, width: 22, height: 35, health: 6 };
  const clear = { type: 'barrel', x: 860, y: 285, radius: 66 };
  const blocked = { type: 'barrel', x: 927, y: 250, radius: 66 };
  cover = [front, back];
  sectorState.hazards = [clear, blocked];
  const target = { x: 907, y: 250, radius: 6, health: 10 };
  enemies.push(target);
  const grenade = launchBullet(0);
  grenade.x = 855;
  detonateGrenade(grenade);
  if (!clear.detonated || blocked.detonated || cover.includes(front) || back.health !== 6 || target.health !== 10) return false;
  releaseBullet(bullets.pop());
  cover = [];
  const direct = { type: 'barrel', x: 865, y: 250, radius: 66 };
  sectorState.hazards = [direct];
  launchBullet(0);
  for (let i = 0; i < 10; i++) stepBullets(1 / 120);
  if (!direct.detonated || bullets.length !== 0 ||
      shockwaves.filter((wave) => wave.radius === direct.radius && wave.x === direct.x).length !== 1) return false;
  const wall = { x: 851, y: 235, width: 22, height: 35, health: 6 };
  cover = [wall];
  const lastBounce = launchBullet(0);
  lastBounce.bounces = 0;
  for (let i = 0; i < 10; i++) stepBullets(1 / 120);
  return bullets.length === 0 && wall.health === 3;
`);

checkMechanic('Радио реагирует на миссию, паузу и фазы босса, субтитры работают без звука', `
  modeSelect.value = 'campaign';
  sortie = 5;
  startRound();
  skipArrival();
  window.Audio = class {
    constructor(url) { this.url = url; }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  };
  waveTime = 0.25;
  stepRadio(0.01);
  if (!radioVoice.url.endsWith('/4.mp3')) return false;
  syncRadio(true);
  if (!radioVoice.paused) return false;
  syncRadio(false);
  if (radioVoice.paused) return false;
  settings.sound = false;
  spawnBoss();
  const boss = enemies[0];
  if (radioVoice || radioMessage.text !== transmissions[25][1]) return false;
  boss.health = boss.maxHealth / 2;
  updateBoss(boss, 250, 0, 0.01);
  if (radioMessage.text !== transmissions[30][1]) return false;
  boss.health /= 2;
  updateBoss(boss, 250, 0, 0.01);
  if (radioMessage.text !== transmissions[31][1]) return false;
  defeatWithChain(0);
  return !radioMessage && !radioVoice;
`);

checkMechanic('Пять музыкальных тем меняют темп в бою и замолкают по настройке', `
  modeSelect.value = 'campaign';
  const notes = [];
  const param = {setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
  audio = {state:'running',currentTime:1,destination:{},
    createGain:()=>({gain:param,connect(){}}),
    createOscillator:()=>({frequency:{},connect:n=>n,start(){notes.push(this.frequency.value)},stop(){}})};
  const roots = new Set();
  for (const n of [1,6,11,16,21]) {
    settings.sound = false;
    sortie = n;
    startRound();
    settings.sound = true;
    updateMusic(false);
    notes.length = 0;
    updateMusic(true);
    roots.add(notes[0]);
    const calm = nextMusicNote;
    updateMusic(false);
    enemies.push({type:'boss',critical:true});
    updateMusic(true);
    if (nextMusicNote >= calm) return false;
  }
  enemies.length = 0;
  settings.music = false;
  updateMusic(true);
  return roots.size === 5 && playingNotes.size === 0;
`);

checkMechanic('Web Audio планирует ноты вперёд и сохраняет такт между неровными кадрами', `
  const starts = [];
  let stops = 0;
  const parameter = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  audio = {
    state: 'running', currentTime: 10, destination: {},
    createGain: () => ({ gain: parameter, connect() {} }),
    createOscillator: () => ({
      frequency: parameter, connect: (node) => node,
      start: (time) => starts.push(time), stop: () => { stops++; }
    })
  };
  updateMusic(true);
  audio.currentTime = 10.317;
  updateMusic(true);
  audio.currentTime = 10.763;
  updateMusic(true);
  const seen = starts.length === 3 && Math.abs(starts[1] - starts[0] - 0.43) < 1e-8
    && Math.abs(starts[2] - starts[1] - 0.43) < 1e-8;
  updateMusic(false);
  return seen && nextMusicNote === 0 && playingNotes.size === 0 && stops === 6;
`);

if (process.argv.includes('--balance')) {
  const weaponsToCompare = ['pulse', 'beam', 'grenade'];
  const builds = [
    { name: 'Стартовая', upgrades: [] },
    { name: 'Скорострельность ×2 + перегрузка', upgrades: ['Скорострельность', 'Скорострельность', 'Перегрузка орудий'] }
  ];
  console.table(weaponsToCompare.flatMap((weapon) => builds.map((preset) => {
    const prepareBuild = `
      build.weapon = ${JSON.stringify(weapon)};
      for (const name of ${JSON.stringify(preset.upgrades)}) {
        [...upgrades, ...rareUpgrades].find((item) => item.name === name).apply(build);
      }
    `;
    const damagePerSecond = (spread) => runScenario(120, `
      ${prepareBuild}
      cover = [];
      settings.effects = false;
      player.angle = 0;
      const targets = ${JSON.stringify(spread)}.map((offset) => {
        const x = player.x + 140, y = player.y + offset;
        return { x, y, startX: x, startY: y, radius: 12, health: 1000 };
      });
      enemies.push(...targets);
      pointer.held = true;
      for (let frame = 0; frame < 20 * 120; frame++) {
        stepWeapon(1 / 120);
        stepBullets(1 / 120);
      }
      const damage = targets.reduce((total, target) => total + 1000 - target.health, 0);
      playing = false;
    `, 'damage / 20');
    const opening = runScenario(120, `
      gameMode = 'daily';
      runSeed = '2026-01-01';
      ${prepareBuild}
      startLevel();
      nextSpawn = 0.4;
      pointer.held = true;
      for (let frame = 0; playing && frame < 35 * 120; frame++) {
        const target = enemies.filter((enemy) => enemy.entryTimer <= 0 &&
          coverIntersection(player.x, player.y, enemy.x - player.x, enemy.y - player.y, 3) === Infinity)
          .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
        if (target) Object.assign(pointer, { x: target.x, y: target.y });
        pointer.held = Boolean(target);
        update(1 / 120);
      }
      const opening = { kills: score, shield, seconds: Math.round(waveTime * 10) / 10 };
      playing = false;
    `, 'opening');
    return {
      Орудие: weapon, Сборка: preset.name,
      'Урон/с по одной цели': damagePerSecond([0]),
      'Урон/с по группе': damagePerSecond([-70, -35, 0, 35, 70]),
      'Сбито в волне 1': opening.kills,
      'Щит после волны 1': opening.shield,
      'Длительность, с': opening.seconds
    };
  })));
}

checkMechanic('Защита, генераторы и гонка завершаются по своим условиям', `
  const map = arenaLayouts[0];
  level = 7;
  startLevel(map);
  if (mission.id !== 'defend' || !clearPoint(mission.target, cover, 25)) return false;
  mission.target.health = 1;
  enemies.push({ ...mission.target, type: 'scout', health: 1, entryTimer: 0 });
  if (stepMission(1 / 120) || playing || !runEnded) return false;

  startRound();
  level = 8;
  startLevel(map);
  if (mission.id !== 'generators') return false;
  const [first, second, third] = mission.generators;
  damageCover(second, 20, second.x, second.y);
  if (second.health !== 7 || mission.cleared !== 0) return false;
  for (const target of [first, second, third]) damageCover(target, 20, target.x, target.y);
  stepObjective(1 / 120, false);
  if (playing || runEnded || mission.cleared !== 3 || cover.includes(third)) return false;

  level = 9;
  startLevel(map);
  if (mission.id !== 'race') return false;
  Object.assign(player, { x: mission.exit.x, y: mission.exit.y });
  if (stepMission(1 / 120)) return false;
  for (const crystal of mission.crystals) {
    Object.assign(player, { x: crystal.x, y: crystal.y });
    if (stepMission(1 / 120)) return false;
  }
  Object.assign(player, { x: mission.exit.x, y: mission.exit.y });
  stepObjective(1 / 120, false);
  return !playing && !runEnded && mission.collected === 4;
`);

checkMechanic('На поздней волне появляются элита и поддержка, а ежедневный состав повторяется', `
  modeSelect.value = 'daily';
  const snapshot = () => {
    startRound();
    level = 21;
    startLevel(arenaLayouts[0]);
    for (let i = 0; i < 80; i++) spawnEnemy();
    return enemies.map(({ type, elite, radius, health }) => ({ type, elite, radius, health }));
  };
  const first = snapshot();
  const second = snapshot();
  return JSON.stringify(first) === JSON.stringify(second)
    && first.some(({ type }) => type === 'healer' || type === 'linker')
    && first.some(({ type, elite, radius, health }) => elite && radius > droneTypes[type].radius && health > droneTypes[type].health)
    && sectorCondition.spawnRate < 1;
`);

checkMechanic('Рывок наносит урон один раз за пролёт, ЭМИ применяет параметры сборки', `
  level = 6;
  startLevel();
  cover = [];
  player.x = 700;
  player.y = 420;
  player.angle = 0;
  Object.assign(build, { dashDamage: 2, dashBlast: true, empDamage: 2, empRadius: 280, empStun: 3, empRecharge: 10 });
  const a = { x: 755, y: player.y, radius: 12, health: 20 };
  const b = { x: 880, y: player.y + 48, radius: 12, health: 20 };
  const c = { x: 1130, y: player.y, radius: 12, health: 20 };
  enemies.push(a, b, c);
  startDash();
  for (let i = 0; i < 24; i++) stepPlayer(1 / 120);
  if (a.health !== 18 || b.health !== 17 || c.health !== 20) return false;
  useEmp();
  return empCooldown === 10 && c.health === 18 && c.statuses.stun.remaining === 3;
`);

checkMechanic('Ангар даёт заряд и одно обновление, ежедневный забег сохраняет фиксированный старт', `
  hangar.perks.push('shield', 'reroll');
  startRound();
  if (shield !== 2 || rerolls !== 1) return false;
  finishLevel();
  const first = choices.children.map((button) => button.firstElementChild.textContent);
  rerollRewards();
  const second = choices.children.map((button) => button.firstElementChild.textContent);
  if (rerolls || !rerollButton.hidden || second.every((name) => first.includes(name))) return false;
  modeSelect.value = 'daily';
  startRound();
  score = 11;
  endRound();
  return shield === 1 && rerolls === 0 && !dailyBoard.hidden
    && dailyBoard.firstElementChild.textContent.includes(runSeed) && readSave('sector-09-board').rows[0].score === 11;
`);

checkMechanic('Комбо ускоряет рывок на пятом и десятом сбитом дроне и сбрасывается при уроне', `
  const enemy = { x: 900, y: 250, radius: 10 };
  dashCooldown = 1;
  for (let i = 0; i < 4; i++) defeatEnemy(enemy);
  if (dashCooldown !== 1) return false;
  defeatEnemy(enemy);
  if (dashCooldown !== 0.4) return false;
  for (let i = 0; i < 5; i++) defeatEnemy(enemy);
  return dashCooldown === 0 && hangar.achievements.includes('combo10') && takeHit() && combo === 0 && comboTime === 0;
`);

checkMechanic('Зеркальный щит отражает снаряд, а смертельная атака камикадзе завершает шаг', `
  cover = [];
  player.x = 700;
  player.y = 420;
  shield = 1;
  build.reflect = true;
  enemyShots.push({ x: 678, y: 420, vx: 800, vy: 0, radius: 4 });
  stepEnemyShots(1 / 120, { startX: 700, startY: 420, dashing: false });
  if (shield !== 1 || enemyShots.length || bullets.length !== 1 || bullets[0].vx >= 0) return false;
  shield = 0;
  const kamikaze = { x: 650, y: 420, type: 'kamikaze', radius: 12, speed: 210, health: 1, cooldown: 0 };
  enemies.push(kamikaze);
  return !stepEnemies(1 / 120) && runEnded && score === 0;
`);

checkMechanic('Новые цели размещаются на каждом доступном маршруте', `
  modeSelect.value = 'daily';
  startRound();
  runSeed = 'objective-placement';
  for (const map of arenaLayouts.filter((candidate) => !candidate.objective)) {
    level = 7;
    startLevel(map);
    const reachable = (x, y) => coverIntersection(player.x, player.y, x - player.x, y - player.y, player.radius) === Infinity
      || findCoverWaypoint(player.x, player.y, x, y, player.radius);
    if (!Number.isFinite(mission.target.x) || !reachable(mission.target.x, mission.target.y)) {
      throw new Error(map.label + ' defend');
    }
    level++;
    startLevel(map);
    if (mission.generators.length !== 3) throw new Error(map.label + ' generators');
    for (const generator of mission.generators) {
      const x = generator.x + 19;
      const y = generator.y + 19;
      const openSide = [[x - 42, y], [x + 42, y], [x, y - 42], [x, y + 42]].some(([px, py]) => reachable(px, py));
      if (!openSide) throw new Error(map.label + ' generator ' + generator.generator);
    }
    level++;
    startLevel(map);
    if (mission.crystals.length !== 4 || ![...mission.crystals, mission.exit].every((point) =>
      Number.isFinite(point.x) && clearPoint(point, cover, point.radius) && reachable(point.x, point.y))) {
      throw new Error(map.label + ' race');
    }
  }
  return true;
`);

checkMechanic('На тесной карте маршрут сокращается, а без точек остаётся базовая цель волны', `
  const map = sector('Тест миссии', 'lab', 650, []);
  const baseClearPoint = clearPoint;
  let allowed = [130, 248, 366];
  clearPoint = (point, walls, radius) => baseClearPoint(point, walls, radius) &&
    (radius !== 50 || (point.y === 110 && allowed.includes(point.x)));
  level = 9;
  startLevel(map);
  if (wave.objective !== 'race' || mission.crystals.length !== 2 ||
      ![...mission.crystals, mission.exit].every(({ x, y }) => allowed.includes(x) && y === 110)) return false;
  allowed = [130];
  startLevel(map);
  if (mission !== null || wave.objective !== wavePatterns[3].objective || unspawned !== waveSize(level)) return false;
  allowed = [];
  for (level = 7; level <= 9; level++) {
    startLevel(map);
    if (mission !== null || wave !== wavePatterns[(level - 1) % wavePatterns.length]) return false;
  }
  return true;
`);

checkMechanic('Старое сохранение один раз получает кредиты за прежние достижения', `
  writeSave('sector-09-hangar', { credits: 5, achievements: ['boss', 'combo10', 'timed'] });
  const first = loadHangar();
  const second = loadHangar();
  return first.credits === 5 + achievementCredits.boss + achievementCredits.combo10 + 6
    && first.credits === second.credits && second.perks.length === 0;
`);

checkMechanic('Секретные вылеты требуют обеих веток и дают награду один раз', `
  modeSelect.value = 'campaign';
  if (readCampaign([1, 2, 26]).includes(26)) return false;
  hangar.completed = Array.from({length: 25}, (_, i) => i + 1);
  for (let n = 26; n <= 30; n++) {
    sortie = n;
    if (!flightOpen(n)) return false;
    const before = hangar.credits;
    startRound();
    waveTime = .25;
    stepRadio(.01);
    if (radioMessage.text !== flightInfo().story || (wave.objective ?? 'clear') !== flightInfo().goal) return false;
    finishLevel();
    startRound();
    finishLevel();
    if (hangar.credits !== before + flightInfo().credits || !loadHangar().completed.includes(n)) return false;
  }
  return true;
`);

checkMechanic('Станция сохраняет покупку только для своей системы, событие срабатывает один раз', `
  modeSelect.value = 'campaign';
  hangar.credits = 4;
  if (buySupply(0, cargo[1]) || !buySupply(0, cargo[0]) || hangar.credits !== 0) return false;
  hangar.credits = 10;
  if (buySupply(0, cargo[0]) || loadHangar().supplies[0][0] !== 'armor') return false;
  shield = 1;
  prepareEncounter(1);
  if (shield !== 1) return false;
  prepareEncounter(0);
  if (shield !== 3) return false;
  startRound();
  encounter = {at: 7, event: encounters[0]};
  waveTime = 6;
  stepEncounter();
  if (build.waveSpeed !== 1) return false;
  waveTime = 7;
  stepEncounter();
  stopRadio();
  stepEncounter();
  return build.waveSpeed === 1.2 && !encounter && !radioMessage;
`);
