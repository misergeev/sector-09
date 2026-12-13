import { weapons, resetPlayerBeam, leaveFirePatch } from './weapons.js';
import { upgrades, rareUpgrades, upgradeStats } from './upgrades.js';
import { state } from './state.js';
import { ships } from './content/hangar.js';
import { labField, labDialog } from './ui/lab-elements.js';
import { arenaLayouts } from './registry.js';
import { labBosses, spawnLabTargets } from './systems/lab.js';
import { canvas, weaponName, weaponStatus, height } from './dom.js';
import { effectsActive } from './systems/feedback.js';
import { stopInput, showFlightInterface } from './core/flight.js';
import { sector } from './maps.js';
import { startLevel } from './systems/start-level.js';
import { showScores } from './ui/hud.js';
import { startDash, useEmp } from './systems/actions.js';
import { takeHit } from './systems/hits.js';
import { mineFuse, mint } from './config.js';
import { defeatWithChain, chainLightning, clearDefeatedEnemies } from './systems/defeat.js';
import { applyStatus } from './enemies.js';
import { showWelcome } from './ui/menu-view.js';

let labWeapons;
let labMods;
function prepareLab() {
  labWeapons = Object.keys(weapons);
  labMods = [...upgrades, ...rareUpgrades];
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

function bindLab(playFromMenu) {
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

export { prepareLab, bindLab, openLab, labKey, startLab, leaveLab };
