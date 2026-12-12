import { belowLimit } from './rules.js';
import { state } from './state.js';
import { weapons } from './weapons.js';
import { maxShield, dashSpeed, dashDuration } from './config.js';

function defineUpgrade(name, description, stat, apply, limit = Infinity) {
  return { name, description, stat, apply, limit };
}

function defineTradeoff(name, benefit, cost, apply, limit, comparison) {
  return { ...defineUpgrade(name, null, benefit, apply, limit), cost, comparison };
}

let weaponRewards;
function prepareRewards() {
  weaponRewards = Object.entries(weapons).filter(([, weapon]) => weapon.description)
    .map(([weapon, { description }]) => ({
    ...defineUpgrade(weapons[weapon].name, description, 'weapon', (b) => { b.weapon = weapon; }),
    weapon
  }));
}

const heavyCharges = defineTradeoff('Тяжёлые заряды', 'damage', 'cooldown', (b) => {
  b.damage++;
  b.cooldown *= 1.45;
}, 3, 'singleHitDps');

const upgrades = [
  heavyCharges,
  defineTradeoff('Широкий веер', 'fanShots', 'cooldown', (b) => {
    b.spread += 2;
    b.cooldown *= 1.6;
  }, 1, 'fanDps'),
  defineTradeoff('Штурмовой привод', 'speed', 'radius', (b) => {
    b.speed *= 1.25;
    b.radius += 3;
  }, 2),
  defineUpgrade('Скорострельность', 'На 15% меньше времени между выстрелами', 'cooldown', (b) => { b.cooldown *= 0.85; }, 5),
  defineUpgrade('Реактивные заряды', 'Снаряды летят на 20% быстрее', 'bulletSpeed', (b) => { b.bulletSpeed *= 1.2; }, 4),
  defineUpgrade('Крупный калибр', 'Радиус попадания снаряда +2', 'bulletRadius', (b) => { b.bulletRadius += 2; }, 5),
  defineUpgrade('Форсаж', 'Скорость движения +12%', 'speed', (b) => { b.speed *= 1.12; }, 5),
  defineUpgrade('Бронебойные', 'Пробивает ещё одну цель. Урон снаряда растёт на 1 после каждого попадания', 'pierce', (b) => { b.pierce++; }, 3),
  defineUpgrade('Веер', 'Добавляет два снаряда к каждому залпу', 'volley', (b) => { b.spread++; }, 2),
  defineUpgrade('Тыловая пушка', 'При каждом выстреле выпускает снаряд назад', 'volley', (b) => { b.rear = true; }, 1),
  defineUpgrade('Бортовые пушки', 'При каждом выстреле выпускают снаряды вбок', 'volley', (b) => { b.side = true; }, 1),
  defineUpgrade('Глушитель', 'Дроны движутся на 9% медленнее', 'slow', (b) => { b.slow *= 0.91; }, 4),
  defineUpgrade('Малый силуэт', 'Радиус столкновения корабля −2', 'radius', (b) => { b.radius -= 2; }, 3),
  defineUpgrade('Резервный щит', 'Добавляет два заряда щита сразу', 'shield', (b) => { b.shield += 2; }, 3),
  defineUpgrade('Импульсный привод', 'Рывок перезаряжается на 20% быстрее', 'dashCooldown', (b) => { b.dashCooldown *= 0.8; }, 3),
  defineUpgrade('Ускоритель', 'В следующей волне корабль движется на 30% быстрее', 'nextWaveSpeed', (b) => { b.nextWaveSpeed = 1.3; }, 5),
  defineUpgrade('Генератор щита', 'Один дополнительный заряд в начале каждой волны', 'shieldPerLevel', (b) => { b.shieldPerLevel++; }, 2),
  defineUpgrade('Ударная волна', 'Каждый сбитый взрывом дрон взрывается следом', 'blast', (b) => { b.blast = 30; }, 1),
  defineUpgrade('Рикошет', 'Снаряды отскакивают от укрытия один раз', 'bounces', (b) => { b.bounces = 1; }, 1),
  defineUpgrade('Огненный след', 'Снаряды оставляют короткие участки пламени', 'fireTrail', (b) => { b.fireTrail = true; }, 1),
  defineUpgrade('Таранный рывок', 'Наносит урон каждому дрону на пути', 'dashDamage', (b) => { b.dashDamage += 2; }, 3),
  defineUpgrade('Импульс на выходе', 'В конце рывка взрыв наносит 3 урона рядом с кораблём', 'dashBlast',
    (b) => { b.dashBlast = true; }, 1),
  defineUpgrade('Широкий ЭМИ', 'Радиус ЭМИ +40 пикс.', 'empRadius', (b) => { b.empRadius += 40; }, 3),
  defineUpgrade('Быстрый ЭМИ', 'Перезарядка ЭМИ на 18% быстрее', 'empRecharge', (b) => { b.empRecharge *= 0.82; }, 3),
  defineUpgrade('Длительный ЭМИ', 'Оглушение ЭМИ дольше на 0,65 с', 'empStun', (b) => { b.empStun += 0.65; }, 3),
  defineUpgrade('Ударный ЭМИ', 'ЭМИ наносит урон всем дронам в радиусе', 'empDamage', (b) => { b.empDamage++; }, 3),
  defineUpgrade('Удлинённый рывок', 'Дальность рывка +20%', 'dashRange', (b) => { b.dashRange *= 1.2; }, 2),
  defineUpgrade('Перехватчик', 'Каждые 8 сбитых дронов дают заряд щита', 'recharge', (b) => { b.recharge = true; }, 1),
  defineUpgrade('Фазовая защита', 'После потери заряда щита неуязвимость длится на 0,5 с дольше', 'phase', (b) => { b.phase += 0.5; }, 3)
];

const starterUpgrades = upgrades.slice(0, 3);

const bossMechanics = [
  defineUpgrade('Токсичный разлив', 'Сбитые дроны оставляют лужи, отравляющие соседей', 'poisonPools',
    (b) => { b.poisonPools = true; }, 1),
  defineUpgrade('Зеркальный щит', 'Активный щит возвращает вражеские снаряды без потери заряда', 'reflect',
    (b) => { b.reflect = true; }, 1),
  defineUpgrade('Кольцевой залп', 'Выстрел во время рывка заменяется кольцом из восьми импульсов', 'dashRing',
    (b) => { b.dashRing = true; }, 1)
];

const rareUpgrades = [
  ...bossMechanics,
  defineUpgrade('Токсичная оболочка', 'Попадания отравляют дрона на 2,1 с', 'poison', (b) => { b.poison = true; }, 1),
  defineUpgrade('Стабилизатор статусов', 'Эффекты орудий и улучшений длятся на 35% дольше', 'statusDuration',
    (b) => { b.statusDuration *= 1.35; }, 2),
  defineUpgrade('Грозовой разряд', 'При взрыве сбитого дрона молния бьёт ближайшую цель', 'blastArc',
    (b) => { b.blastArc = true; }, 1),
  defineUpgrade('Плазменные заряды', 'Урон каждого снаряда +1', 'damage', (b) => { b.damage++; }, 4),
  defineUpgrade('Аварийный резерв', 'Четыре заряда щита сразу', 'shield', (b) => { b.shield += 4; }, 2),
  defineUpgrade('Двойной форсаж', 'Скорость движения +25%', 'speed', (b) => { b.speed *= 1.25; }, 2),
  defineUpgrade('Перегрузка орудий', 'На 25% меньше времени между выстрелами', 'cooldown', (b) => { b.cooldown *= 0.75; }, 2),
  defineUpgrade('Тяжёлый залп', 'Два дополнительных снаряда в веере', 'volley', (b) => { b.spread++; }, 2),
  defineUpgrade('Энергетическое ядро', 'Два дополнительных заряда щита в начале каждой волны', 'shieldPerLevel', (b) => { b.shieldPerLevel += 2; }, 1)
];

const defensiveStats = new Set(['shield', 'shieldPerLevel', 'radius', 'speed', 'slow',
  'nextWaveSpeed', 'recharge', 'phase', 'dashCooldown', 'dashRange']);
const upgradeNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const upgradeDelta = new Intl.NumberFormat('ru-RU', {
  style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1
});
const fanShots = (b) => weapons[b.weapon].fanSize(b);
const fireInterval = (b) => Math.max(weapons[b.weapon].minInterval ?? 0, b.cooldown * weapons[b.weapon].cooldown);
const bulletDamage = (b) => weapons[b.weapon].damage(b);
const upgradeStats = {
  cooldown: ['Интервал выстрела или импульса луча', (b) => fireInterval(b) * 1000, 'мс'],
  bulletSpeed: ['Скорость снаряда', (b) => weapons[b.weapon].stepTrigger ? '—' :
    b.bulletSpeed * weapons[b.weapon].speed, 'пикс./с'],
  bulletRadius: ['Радиус снаряда', (b) => b.bulletRadius, 'пикс.'],
  speed: ['Скорость корабля', (b) => b.speed, 'пикс./с'],
  pierce: ['Целей на снаряд', (b) => weapons[b.weapon].targets(b)],
  volley: ['Снарядов в залпе', (b) => weapons[b.weapon].volley?.(b) ?? (fanShots(b) + Number(b.rear) + 2 * Number(b.side))],
  fanShots: ['Снарядов в веере', fanShots],
  slow: ['Скорость дронов от исходной', (b) => 100 * b.slow, '%'],
  radius: ['Радиус корабля', (b) => b.radius, 'пикс.'],
  shield: ['Щит в начале следующей волны', (b) => Math.min(maxShield, Math.max(1, b.shield) + b.shieldPerLevel)],
  nextWaveSpeed: ['Скорость в следующей волне', (b) => b.speed * b.nextWaveSpeed, 'пикс./с'],
  shieldPerLevel: ['Пополнение щита за волну', (b) => b.shieldPerLevel],
  blast: ['Радиус взрыва', (b) => b.blast, 'пикс.'],
  recharge: ['Подзарядка за сбитых дронов', (b) => b.recharge ? '1 заряд за 8 дронов' : 'выкл.'],
  phase: ['Неуязвимость после попадания', (b) => b.phase, 'с'],
  damage: ['Урон попадания', bulletDamage],
  dashCooldown: ['Перезарядка рывка', (b) => b.dashCooldown, 'с'],
  dashRange: ['Дальность рывка', (b) => dashSpeed * dashDuration * b.dashRange, 'пикс.'],
  dashDamage: ['Урон при пролёте', (b) => b.dashDamage],
  dashBlast: ['Взрыв в конце рывка', (b) => b.dashBlast ? 'вкл.' : 'выкл.'],
  dashRing: ['Кольцевой залп', (b) => b.dashRing ? 'вкл.' : 'выкл.'],
  empRadius: ['Радиус ЭМИ', (b) => b.empRadius, 'пикс.'],
  empRecharge: ['Перезарядка ЭМИ', (b) => b.empRecharge, 'с'],
  empStun: ['Оглушение ЭМИ', (b) => b.empStun, 'с'],
  empDamage: ['Урон ЭМИ', (b) => b.empDamage],
  reflect: ['Отражение щитом', (b) => b.reflect ? 'вкл.' : 'выкл.'],
  poisonPools: ['Токсичный разлив', (b) => b.poisonPools ? 'вкл.' : 'выкл.'],
  bounces: ['Рикошеты', (b) => (weapons[b.weapon].baseBounces ?? 0) + b.bounces],
  fireTrail: ['Огненный след', (b) => b.fireTrail ? 'вкл.' : 'выкл.'],
  poison: ['Отравление', (b) => b.poison ? 'вкл.' : 'выкл.'],
  blastArc: ['Грозовой разряд', (b) => b.blastArc ? 'вкл.' : 'выкл.'],
  statusDuration: ['Длительность статусов', (b) =>
    weapons[b.weapon].status || b.poison || b.poisonPools || b.blastArc || (b.fireTrail && !weapons[b.weapon].stepTrigger)
      ? b.statusDuration * 100 : '—', '%'],
  weapon: ['Орудие', (b) => weapons[b.weapon].name],
  singleHitDps: ['Урон/с при одном попадании за залп', (b) => bulletDamage(b) / fireInterval(b)],
  fanDps: ['Урон/с при попадании всего веера', (b) => fanShots(b) * bulletDamage(b) / fireInterval(b)]
};

function improvesBuild(upgrade, current) {
  if (weapons[current.weapon].ignoredUpgrades?.includes(upgrade.stat)) return false;
  const next = { ...current };
  upgrade.apply(next);
  const [, readStat] = upgradeStats[upgrade.stat];
  return readStat(current) !== readStat(next);
}



export { prepareRewards, weaponRewards, upgrades, starterUpgrades, bossMechanics, rareUpgrades, defensiveStats, upgradeNumber, upgradeDelta, fireInterval, upgradeStats, improvesBuild, belowLimit };
