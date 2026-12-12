import { state } from './state.js';
import { weapons, resetPlayerBeam, leaveFirePatch, chainLightning } from './weapons.js';
import { upgrades, rareUpgrades, upgradeStats } from './upgrades.js';
import { bossVariants, spawnBoss, enterDrone, applyStatus } from './enemies.js';
import { motherShip } from './campaign.js';
import { ships } from './progression.js';
import { arenaLayouts } from './registry.js';
import { canvas, weaponName, weaponStatus, height } from './dom.js';
import { playFromMenu, startLevel, showWelcome } from './rounds.js';
import { stopInput, startDash, useEmp, showFlightInterface } from './controls.js';
import { mineFuse, mint } from './config.js';
import { effectsActive } from './effects.js';
import { sector, clearPoint } from './maps.js';
import { showScores } from './ui.js';
import { takeHit, defeatWithChain, clearDefeatedEnemies } from './combat.js';

const labField = id => document.querySelector('#lab-' + id);
const labDialog = document.querySelector('#lab');
const labBar = labField('bar');
let labWeapons;
let labMods;
let labBosses;
function prepareLab() {
  labWeapons = Object.keys(weapons);
  labMods = [...upgrades, ...rareUpgrades];
  labBosses = [...bossVariants, motherShip];
}
const labDrones = {
  standard: 'Дрон', scout: 'Разведчик', interceptor: 'Перехватчик', armored: 'Броневик', flanker: 'Фланкер',
  shooter: 'Стрелок', miner: 'Минёр', laser: 'Лазер', summoner: 'Призыватель',
  teleporter: 'Телепорт', barrier: 'Щитоносец', healer: 'Ремонтник',
  linker: 'Связной', kamikaze: 'Камикадзе'
};
const labEffects = {
  shot: 'Выстрел', dash: 'Рывок', emp: 'ЭМИ', fire: 'Огненный след',
  burn: 'Горение', slow: 'Заморозка', poison: 'Отравление', stun: 'Оглушение',
  arc: 'Цепная молния', pool: 'Токсичный разлив', explosion: 'Взрыв цели',
  mine: 'Мина', portal: 'Портал', hit: 'Попадание по кораблю', none: 'Свободный полёт'
};
const labChecks = [];

function labDefaults() {
  const ship = state.hangar.activeShip;
  return { ship, weapon: ships[ship].weapon, map: 'empty', target: 'static', effect: 'shot', speed: 1, mods: [] };
}

function bindLab() {
  function option(field, value, label) {
    const node = document.createElement('option');
    node.value = value;
    node.textContent = label;
    labField(field).append(node);
  }
  for (const [id, ship] of Object.entries(ships)) option('ship', id, ship.name);
  labWeapons.forEach((id, i) => {
    for (const field of ['quick', 'weapon']) option(field, id, (i + 1) + ' · ' + weapons[id].name);
  });
  option('map', 'empty', 'Свободная арена');
  arenaLayouts.forEach((layout, i) => option('map', i, layout.label));
  option('target', 'static', 'Неподвижные мишени');
  option('target', 'none', 'Без целей');
  for (const [id, label] of Object.entries(labDrones)) option('target', id, 'Дроны · ' + label);
  labBosses.forEach((boss, i) => option('target', 'boss' + i, 'Босс · ' + boss.name));
  for (const [id, label] of Object.entries(labEffects)) option('effect', id, label);
  for (const mod of labMods) {
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    label.title = mod.description ?? upgradeStats[mod.stat][0];
    label.append(check, mod.name);
    labChecks.push(check);
    labField('mods').append(label);
  }
  labDialog.addEventListener('change', describeLab);
  labDialog.addEventListener('close', () => {
    state.runtime.previousFrame = performance.now();
    if (state.run.playing) canvas.focus({ preventScroll: true });
  });
  labField('reset').addEventListener('click', () => fillLab(labDefaults()));
  labField('cancel').addEventListener('click', () => labDialog.close());
  labField('go').addEventListener('click', () => {
    state.run.labConfig = {
      ship: labField('ship').value, weapon: labField('weapon').value, map: labField('map').value,
      effect: labField('effect').value, target: labField('target').value, speed: Number(labField('speed').value),
      mods: labMods.filter((_, i) => labChecks[i].checked)
    };
    labDialog.close();
    playFromMenu();
  });
  labField('open').addEventListener('click', openLab);
  labField('repeat').addEventListener('click', repeatLab);
  labField('quick').addEventListener('change', event => switchLabWeapon(event.target.value));
}

function describeLab() {
  const weapon = weapons[labField('weapon').value];
  const target = labField('target').value;
  const effect = labField('effect');
  for (const option of effect.options) {
    const needsTarget = ['explosion', 'arc', 'burn', 'slow', 'poison', 'stun'].includes(option.value);
    option.disabled = (needsTarget && target === 'none') || (option.value === 'arc' && target.startsWith('boss'));
  }
  if (effect.selectedOptions[0]?.disabled) effect.value = 'shot';
  const fireSelected = effect.value === 'fire';
  labField('count').textContent = labChecks.filter(c => c.checked).length;
  labField('info').textContent = (weapon.description ?? 'Одиночные импульсы без ограничения дальности.') +
    (fireSelected ? ' Огненный след включён для всех снарядов до смены эффекта.' : '') +
    (effect.value === 'burn' ? ' Горение поджигает цель. Для пламени за снарядами выберите «Огненный след».' : '') +
    (weapon.stepTrigger ? ' Луч не оставляет огненный след и не рикошетит.' : '') +
    (target === 'none' ? ' Для эффектов попадания выберите цели.' : '');
  labField('warning').textContent = effectsActive() ? '' : 'Часть анимации отключена в настройках игры или системы.';
}

function fillLab(config) {
  for (const key of ['ship', 'weapon', 'map', 'target', 'effect', 'speed']) labField(key).value = config[key];
  labChecks.forEach((check, i) => { check.checked = config.mods.includes(labMods[i]); });
  describeLab();
}

function openLab() {
  stopInput();
  fillLab(state.run.labConfig ?? labDefaults());
  labField('go').textContent = state.run.playing ? 'Перезапустить' : 'Запустить';
  labDialog.showModal();
  labDialog.scrollTop = 0;
}

function labKey(event) {
  if (event.target.tagName === 'SELECT') return false;
  const weapon = labWeapons[Number(event.code.replace('Digit', '')) - 1];
  if (!weapon && !['KeyT', 'KeyF'].includes(event.code)) return false;
  event.preventDefault();
  if (!event.repeat) {
    if (weapon) switchLabWeapon(weapon);
    else if (event.code === 'KeyT') openLab();
    else repeatLab();
  }
  return true;
}

function switchLabWeapon(id) {
  state.run.labConfig.weapon = state.player.build.weapon = labField('quick').value = id;
  weaponName.textContent = weapons[id].name;
  weaponStatus.hidden = id !== 'beam';
  resetPlayerBeam();
  state.player.shotCooldown = state.run.labBurst = 0;
  canvas.focus({ preventScroll: true });
}

function startLab() {
  state.player.build.shield = state.player.shield;
  const activeMods = new Set(state.run.labConfig.mods);
  if (state.run.labConfig.effect === 'fire') activeMods.add(labMods.find(mod => mod.stat === 'fireTrail'));
  for (const mod of activeMods) {
    mod.apply(state.player.build);
    state.player.build.ranks.set(mod, 1);
  }
  state.player.shield = state.player.build.shield;
  const layout = state.run.labConfig.map === 'empty' ? sector('Полигон', 'lab', height / 2, []) : arenaLayouts[state.run.labConfig.map];
  startLevel(layout);
  switchLabWeapon(state.player.build.weapon);
  spawnLabTargets();
  showScores();
  repeatLab();
}

function spawnLabTargets() {
  const id = state.run.labConfig.target;
  if (id === 'none') return;
  if (id.startsWith('boss')) return spawnBoss(labBosses[Number(id.slice(4))]);
  if (id !== 'static') {
    for (let i = 0; i < 4; i++) enterDrone(id, i, .3 + .1 * i, i % 2 ? 1 : -1);
    return;
  }
  const center = state.run.activeSector.spawnPoints.player;
  for (let i = 0; i < 5 && state.run.enemies.length < 5; i++) {
    if (state.run.enemies.some(e => e.labSlot === i)) continue;
    for (let j = 0; j < 32; j++) {
      const a = (i - 2) * .32 - Math.PI / 2 + j * .51;
      const x = center.x + Math.cos(a) * 186, y = center.y + Math.sin(a) * 186;
      if (y < 30 || y > height - 30 || !clearPoint({ x, y }, state.run.cover, 24) ||
          state.run.enemies.some(e => Math.hypot(e.x - x, e.y - y) < 48) || Math.hypot(state.player.x - x, state.player.y - y) < 55) continue;
      const target = enterDrone('armored', 0, .5, 1);
      state.run.portals.pop();
      Object.assign(target, { x, y, angle: a + Math.PI, entryTimer: 0, stationary: true, labSlot: i });
      break;
    }
  }
}

function stepLab(dt) {
  if (state.run.enemies.length >= (state.run.labConfig.target === 'static' ? 5 : 1)) state.run.nextSpawn = .75;
  else if (state.run.labConfig.target !== 'none' && (state.run.nextSpawn -= dt) <= 0) {
    spawnLabTargets();
    state.run.nextSpawn = .75;
  }
  if (state.run.labBurst > 0) {
    state.run.labBurst = Math.max(0, state.run.labBurst - dt);
    if (state.run.enemies.length) state.player.angle = Math.atan2(state.run.enemies[0].y - state.player.y, state.run.enemies[0].x - state.player.x);
  }
}

function repeatLab() {
  canvas.focus({ preventScroll: true });
  const effect = state.run.labConfig.effect;
  if (effect === 'none') return;
  if (!state.run.enemies.length) spawnLabTargets();
  const target = state.run.enemies[0];
  const angle = target ? Math.atan2(target.y - state.player.y, target.x - state.player.x) : state.player.angle;
  const x = state.player.x + 120 * Math.cos(angle), y = state.player.y + 120 * Math.sin(angle);
  if (effect === 'shot') {
    state.player.shotCooldown = 0;
    state.run.labBurst = state.player.build.weapon === 'beam' ? .65 : .04;
  } else if (effect === 'dash') {
    state.player.dashCooldown = 0;
    startDash();
  } else if (effect === 'emp') {
    state.player.empCooldown = 0;
    useEmp();
  } else if (effect === 'hit') takeHit();
  else if (effect === 'mine') state.run.mines.push({ x, y, time: mineFuse });
  else if (effect === 'portal') state.run.portals.push({ x, y, color: mint, life: .36 });
  else if (effect === 'fire') {
    for (let d = 45; d < 270; d += 45) leaveFirePatch(state.player.x + d * Math.cos(angle), state.player.y + d * Math.sin(angle), angle);
  } else if (effect === 'pool') {
    if (state.run.poisonPools.length >= 30) state.run.poisonPools.shift();
    state.run.poisonPools.push({ x: target?.x ?? x, y: target?.y ?? y, life: 3, radius: 48 });
  } else if (effect === 'explosion' && target) defeatWithChain(0);
  else if (effect === 'arc' && target) {
    chainLightning(state.player, Infinity);
    chainLightning(target, 128);
    clearDefeatedEnemies();
  }
  else if (target) applyStatus(target, effect, 2.1);
}

function leaveLab() {
  state.run.playing = false;
  state.run.runEnded = true;
  stopInput();
  showFlightInterface();
  showWelcome();
}

export { prepareLab, labDialog, labBar, bindLab, openLab, labKey, startLab, stepLab, leaveLab };
