import { state } from './state.js';
import { writeSave, rareModules, moduleSets, ships, arsenalPrices, hangarPerks, equippedSet, achievementNames, achievementCredits, shuffled, randomFor, canOfferWeapon, readSave, loadHangar } from './progression.js';
import { enableAudio, playSound } from './audio.js';
import { touchControls, overlay, hangarDialog, weaponStatus, comboDisplay, timerValue, dashButton, empButton, remainingDisplay, empStatus, dashStatus, scoreDisplay, bestDisplay, levelDisplay, shieldDisplay, title, message, choices, resultActions, rewardBuild, rerollButton, interruptTitle, restartWarning, resumeButton, restartButton, pauseBuild, interrupt, canvas, dailyBoard } from './dom.js';
import { updateMenu } from './menu.js';
import { stopInput, showFlightInterface } from './controls.js';
import { startLevel } from './rounds.js';
import { upgradeStats, upgradeNumber, rareUpgrades, weaponRewards, upgrades, belowLimit, improvesBuild, bossMechanics, starterUpgrades, defensiveStats, upgradeDelta } from './upgrades.js';
import { weapons, drainPool, enemyShotPool } from './weapons.js';
import { glowSprite } from './effects.js';
import { drawInspectionShip, styleParts, decals, paintColors, readShipStyle } from './player-ships.js';
import { shipStats, shipTrees, shipRankCosts, buyShipRank } from './ship-tree.js';
import { missionProgress, conditionFor, missionFor } from './objectives.js';
import { completeSortie } from './campaign.js';
import { sectorChoices } from './maps.js';

function bindSettings() {
  for (const [key, id] of Object.entries({ patterns: '#patterns', sound: '#sound-enabled', effects: '#effects', damageNumbers: '#damage-numbers',
    music: '#music-enabled', radio: '#radio-enabled', captions: '#captions-enabled',
    volume: '#volume', aim: '#aim-sensitivity' })) {
    const control = document.querySelector(id);
    const toggle = typeof state.settings[key] === 'boolean';
    if (toggle) control.checked = state.settings[key];
    else control.value = state.settings[key];
    control.addEventListener('input', () => {
      state.settings[key] = toggle ? control.checked : Number(control.value);
      writeSave('sector-09-settings', state.settings);
      if (key === 'sound' && state.settings.sound) enableAudio();
      if (key === 'effects') overlay.closest?.('main')?.classList.toggle('effects-enabled', state.settings.effects);
    });
  }
  overlay.closest?.('main')?.classList.toggle('effects-enabled', state.settings.effects);
}

function updateBuildPanel(panel) {
  if (!state.player.build) return;
  const data = { ...state.player.build, shield: state.player.shield };
  panel.replaceChildren();
  const list = document.createElement('dl');
  list.classList.add('build-stats');
  for (const [key, [label, read, unit]] of Object.entries(upgradeStats)) {
    const name = document.createElement('dt');
    const value = document.createElement('dd');
    const stat = weapons[data.weapon].ignoredUpgrades?.includes(key) ? '—' : read(data);
    name.textContent = label;
    value.textContent = typeof stat === 'number' ? `${upgradeNumber.format(stat)}${unit ? ` ${unit}` : ''}` : stat;
    list.append(name, value);
  }
  const ranks = document.createElement('p');
  ranks.textContent = state.player.build.ranks.size ? Array.from(state.player.build.ranks, ([upgrade, rank]) => `${upgrade.name} ×${rank}`).join(', ')
    : 'Улучшений пока нет';
  panel.append(list, ranks);
}

const bay = { section: 'ships', id: '', angle: -30 };

function bayItems() {
  const section = bay.section;
  if (section === 'modules') return Object.entries(rareModules).map(([id, part]) => ({
    id, label: moduleSets[part.set].name + ' · ' + part.name, cost: part.cost,
    selected: state.hangar.equipment[state.hangar.activeShip][part.slot] === id
  }));
  if (section === 'ships') return Object.entries(ships).map(([id, ship]) =>
    ({ id, label: ship.name, cost: ship.cost, selected: state.hangar.activeShip === id }));
  if (section === 'weapons') return [
    { id: '', label: 'Без приоритета', cost: 0, selected: !state.hangar.activeWeapon },
    ...Object.entries(arsenalPrices).map(([id, cost]) =>
      ({ id, label: weapons[id].name, cost, selected: state.hangar.activeWeapon === id }))
  ];
  return Object.entries(hangarPerks).map(([id, perk]) =>
    ({ id, label: perk.label, cost: perk.cost, selected: state.hangar.perks.includes(id) }));
}

function drawHangarShip() {
  const canvas = document.querySelector('#bay-ship');
  const angle = bay.angle * Math.PI / 180;
  const ship = ships[bay.section === 'ships' ? bay.id : state.hangar.activeShip];
  const weapon = bay.section === 'weapons' && bay.id ? bay.id : ship.weapon;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const p = canvas.getContext('2d');
  p.clearRect(0, 0, w, h);
  p.save();
  p.translate(w / 2, h / 2);
  const unit = Math.min(w, h) / 82;
  p.scale(unit, unit);
  p.strokeStyle = '#8eddd649';
  p.lineWidth = 0.25;
  for (const r of [31, 37]) {
    p.beginPath();
    p.arc(0, 0, r, 0, Math.PI * 2);
    p.stroke();
  }
  for (let i = 0; i < 60; i++) {
    p.rotate(Math.PI / 30);
    p.fillStyle = i % 5 ? '#72a9b775' : '#9bf3df';
    p.fillRect(0, -37, 0.35, i % 5 ? 1 : 3);
  }
  p.rotate(angle);
  p.drawImage(glowSprite(weapons[weapon].color), -35, -35, 70, 70);
  drawInspectionShip(p, ship, weapon, 11);
  p.restore();
  document.querySelector('#bay-degrees').textContent = bay.angle + '°';
}

function showShipSpecs(ship, weapon) {
  const stats = shipStats(ship);
  document.querySelector('#bay-caption').textContent = ship.name + ' · ' + weapons[weapon].name;
  document.querySelector('#bay-stats').textContent = 'Скорость ' + stats.speed + ' пикс./с · Щит ' +
    (stats.shield + stats.shieldPerLevel + Number(state.hangar.perks.includes('shield'))) +
    ' · Перезарядка рывка ' + stats.dash.toLocaleString('ru-RU') + ' с';
}

function showShipTree() {
  const ship = ships[state.hangar.activeShip];
  const id = ship.hull;
  const ranks = state.hangar.ranks[id];
  const panel = document.querySelector('.ship-branches');
  const status = document.querySelector('#tree-status');
  const buy = document.querySelector('#tree-buy');
  showShipSpecs(ship, ship.weapon);
  drawHangarShip();
  panel.replaceChildren();
  buy.disabled = true;
  buy.onclick = null;
  buy.textContent = ranks.every(rank => rank === 3) ? 'Корабль полностью улучшен' : 'Выберите улучшение';
  status.textContent = 'Изучено ' + (ranks[0] + ranks[1]) + ' из 6. Обе ветки доступны независимо.';
  document.querySelector('#bay-info').textContent = 'Улучшения постоянные. В ежедневном режиме они отключены.';
  shipTrees[id].forEach((branch, index) => {
    const column = document.createElement('section');
    column.className = 'ship-branch';
    const title = document.createElement('h3');
    title.textContent = branch.name;
    column.append(title);
    branch.nodes.forEach(([description], tier) => {
      const cost = shipRankCosts[tier];
      const complete = tier < ranks[index];
      const locked = tier > ranks[index];
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'secondary tree-node' + (complete ? ' complete' : locked ? ' locked' : '');
      node.setAttribute('aria-pressed', 'false');
      const localState = document.createElement('small');
      localState.textContent = ['I', 'II', 'III'][tier] + ' · ' + (complete ? '✓ Изучено' : cost + ' кр.');
      node.append(localState, description);
      node.onclick = () => {
        for (const other of panel.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === node));
        status.textContent = branch.name + ' · ' + description;
        buy.disabled = complete || locked || cost > state.hangar.credits;
        buy.textContent = complete ? 'Уже изучено' : locked ? 'Сначала изучите предыдущую ступень' :
          cost > state.hangar.credits ? 'Не хватает ' + (cost - state.hangar.credits) + ' кр.' : 'Улучшить за ' + cost + ' кр.';
        buy.onclick = () => {
          if (!buyShipRank(id, index, tier)) return;
          showBaySection('tree');
          status.textContent = 'Изучено · ' + description;
          panel.children[index].querySelectorAll('button')[tier].focus({ preventScroll: true });
        };
      };
      column.append(node);
    });
    panel.append(column);
  });
}

function showShipStyle() {
  const ship = ships[state.hangar.activeShip];
  const panel = document.querySelector('#bay-style');
  const info = document.querySelector('#bay-info');
  showShipSpecs(ship, ship.weapon);
  panel.replaceChildren();
  function refresh() {
    const style = state.hangar.styles[ship.hull];
    for (const button of panel.querySelectorAll('[data-part]')) {
      button.setAttribute('aria-pressed', String(style[button.dataset.part] === button.dataset.value));
    }
    for (const legend of panel.querySelectorAll('legend')) {
      const part = legend.dataset.part;
      const value = style[part];
      legend.textContent = styleParts[part] + ' · ' + (part === 'decal' ? decals[value] : paintColors[value][0]);
    }
    updateMenu();
    info.textContent = 'Облик сохраняется автоматически для корабля «' + ship.name + '».';
  }
  for (const [part, title] of Object.entries(styleParts)) {
    const field = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.dataset.part = part;
    const options = document.createElement('div');
    options.className = 'style-options';
    const decoration = part === 'decal';
    for (const [key, option] of Object.entries(decoration ? decals : paintColors)) {
      if (!decoration && option[2] && !state.hangar.completed.includes(option[2])) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.dataset.part = part;
      button.dataset.value = key;
      button.title = decoration ? option : option[0];
      button.setAttribute('aria-label', title + ' · ' + button.title);
      if (decoration) button.textContent = option;
      else {
        button.classList.add('style-color');
        if (option[1]) button.style.setProperty('--swatch', option[1]);
      }
      button.onclick = () => {
        state.hangar.styles[ship.hull][part] = key;
        writeSave('sector-09-hangar', state.hangar);
        refresh();
      };
      options.append(button);
    }
    field.append(legend, options);
    panel.append(field);
  }
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'secondary';
  reset.id = 'bay-reset';
  reset.textContent = 'Вернуть заводской облик';
  reset.onclick = () => {
    state.hangar.styles[ship.hull] = readShipStyle();
    writeSave('sector-09-hangar', state.hangar);
    refresh();
  };
  panel.append(reset);
  refresh();
}

function previewBayItem(id) {
  bay.id = id;
  const section = bay.section;
  const item = bayItems().find(option => option.id === id);
  const ship = ships[section === 'ships' ? id : state.hangar.activeShip];
  const weapon = section === 'weapons' && id ? id : ship.weapon;
  const owned = !item.cost || state.hangar[section].includes(id);
  for (const button of document.querySelector('#hangar-items').children) {
    button.setAttribute('aria-pressed', String(button.dataset.key === id));
  }
  showShipSpecs(ship, weapon);
  const info = document.querySelector('#bay-info');
  if (section === 'ships') {
    info.textContent = ship.ability ? ship.ability + '. ' + ship.description(shipStats(ship)) :
      'Штатное орудие — ' + weapons[ship.weapon].name + '.';
    info.textContent += ' В ежедневном режиме все начинают на «Стриже».';
  }
  if (section === 'weapons') info.textContent = (id ? weapons[id].description.replace(/\.$/, '') + '. ' : '') +
    'Выбор влияет на награды за боссов. На старте остаётся ' + weapons[ship.weapon].name.toLowerCase() + '.';
  if (section === 'perks') info.textContent = 'Щит действует и в кампании. Обновление карточек доступно в бесконечном режиме и в игре на время.';
  const apply = document.querySelector('#bay-apply');
  if (section === 'modules') {
    const part = rareModules[id];
    const slots = state.hangar.equipment[ship.hull];
    const set = moduleSets[part.set];
    const current = rareModules[slots[part.slot]];
    const pair = equippedSet({ ...slots, [part.slot]: id });
    const slot = part.slot === 'drive' ? 'Привод' : 'Ядро';
    info.textContent = 'Редкий модуль · ' + slot + '. ' + part.text + '. ' +
      '«' + set.name + '» ' + (pair ? (item.selected ? '2/2' : '2/2 после установки') : '1/2') + ' — ' +
      set.text + '. Привод и ядро подбираются для каждого корабля. В ежедневном режиме отключены.';
    apply.disabled = !owned && item.cost > state.hangar.credits;
    apply.textContent = item.selected ? 'Снять модуль' : apply.disabled ? 'Не хватает ' + (item.cost - state.hangar.credits) + ' кр.' :
      (owned ? 'Установить' : 'Купить и установить · ' + item.cost + ' кр.');
    if (current && !item.selected) info.textContent += ' Заменит модуль «' + current.name + '».';
    drawHangarShip();
    return;
  }
  apply.disabled = item.selected || (!owned && item.cost > state.hangar.credits);
  const action = section === 'weapons' ? (id ? 'Задать приоритет' : 'Снять приоритет') : 'Выбрать корабль';
  apply.textContent = item.selected ? (section === 'perks' ? 'Бонус активен' : 'Выбрано') :
    owned ? action : apply.disabled ? 'Не хватает ' + (item.cost - state.hangar.credits) + ' кр.' :
    (section === 'perks' ? 'Купить' : 'Купить и выбрать') + ' · ' + item.cost + ' кр.';
  drawHangarShip();
}

function showBaySection(section, preview) {
  bay.section = section;
  for (const tab of document.querySelectorAll('[data-bay]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.bay === section));
  }
  document.querySelector('#hangar-credits').textContent = 'Кредиты ' + state.hangar.credits;
  const list = document.querySelector('#hangar-items');
  const styling = section === 'style';
  const tree = section === 'tree';
  document.querySelector('#bay-tree').hidden = !tree;
  list.classList.toggle('ship-list', section === 'ships');
  list.classList.toggle('module-list', section === 'modules');
  document.querySelector('#bay-style').hidden = !styling;
  document.querySelector('#bay-apply').hidden = list.hidden = styling || tree;
  list.replaceChildren();
  if (tree) return showShipTree();
  if (styling) {
    showShipStyle();
    return;
  }
  const items = bayItems();
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.dataset.key = item.id;
    button.textContent = item.label;
    const badge = document.createElement('span');
    const owned = !item.cost || state.hangar[section].includes(item.id);
    badge.textContent = item.selected ? (section === 'perks' ? 'Активен' : 'Выбрано') :
      owned ? 'Доступно' : item.cost + ' кр.';
    if (owned) badge.className = 'owned';
    if (section === 'modules' && item.selected) {
      button.classList.add('installed');
      badge.textContent = 'Установлен';
    }
    button.append(badge);
    button.onclick = () => previewBayItem(item.id);
    list.append(button);
  }
  previewBayItem(preview ?? items.find(item => item.selected)?.id ?? items[0].id);
}

function bindHangarView() {
  const canvas = document.querySelector('#bay-ship');
  const slider = document.querySelector('#bay-angle');
  let drag;
  slider.oninput = () => {
    bay.angle = Number(slider.value);
    drawHangarShip();
  };
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { start: event.clientX, angle: bay.angle, id: event.pointerId };
  };
  canvas.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId) return;
    const change = Math.round((event.clientX - drag.start) * 360 / canvas.clientWidth);
    bay.angle = ((drag.angle + change + 180) % 360 + 360) % 360 - 180;
    slider.value = bay.angle;
    drawHangarShip();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => { if (hangarDialog.open) drawHangarShip(); }).observe(canvas);
  }
  document.querySelector('#bay-apply').onclick = () => {
    const { section, id } = bay;
    const item = bayItems().find(option => option.id === id);
    if (item.selected && section !== 'modules') return;
    if (item.cost && !state.hangar[section].includes(id)) {
      if (item.cost > state.hangar.credits) return;
      state.hangar.credits -= item.cost;
      state.hangar[section].push(id);
    }
    if (section === 'ships') state.hangar.activeShip = id;
    if (section === 'modules') {
      const slots = state.hangar.equipment[state.hangar.activeShip];
      const slot = rareModules[id].slot;
      if (item.selected) delete slots[slot];
      else slots[slot] = id;
    }
    if (section === 'weapons') state.hangar.activeWeapon = id;
    writeSave('sector-09-hangar', state.hangar);
    updateMenu();
    showBaySection(section, id);
    document.querySelector('#hangar-items [aria-pressed="true"]').focus({ preventScroll: true });
  };
}

function showHangar() {
  for (const tab of document.querySelectorAll('[data-bay]')) {
    tab.onclick = () => showBaySection(tab.dataset.bay);
  }
  document.querySelector('#achievements').textContent = Object.entries(achievementNames)
    .map(([id, name]) => (state.hangar.achievements.includes(id) ? '✓ ' : '') + name + ' +' + achievementCredits[id] + ' кр.')
    .join(' · ');
  hangarDialog.showModal();
  showBaySection('ships');
  hangarDialog.scrollTop = 0;
}

function showCombatStatus() {
  if (!weaponStatus.hidden) {
    const heat = Math.round(state.player.beam.heat * 100);
    const text = state.player.beam.overheated ? `Охлаждение · ${heat}%` : `Нагрев · ${heat}%`;
    if (weaponStatus.textContent !== text) weaponStatus.textContent = text;
  }
  const comboText = state.run.combo > 1 ? '×' + state.run.combo : '—';
  if (comboDisplay.textContent !== comboText) comboDisplay.textContent = comboText;
  if (state.run.gameMode === 'timed') {
    const time = Math.max(0, Math.ceil(300 - state.run.runClock));
    const clock = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
    if (timerValue.textContent !== clock) timerValue.textContent = clock;
  }
  if (state.input.touchSeen || touchControls?.matches) {
    const dash = state.player.dashCooldown > 0 ? Math.ceil(state.player.dashCooldown) + ' с' : 'Рывок';
    const emp = state.player.empCooldown > 0 ? Math.ceil(state.player.empCooldown) + ' с' : 'ЭМИ';
    if (dashButton.textContent !== dash) dashButton.textContent = dash;
    if (empButton.textContent !== emp) empButton.textContent = emp;
  }
  const empReady = state.player.empCooldown <= 0;
  if (empButton.disabled === empReady) empButton.disabled = !empReady;
  const progress = state.run.mission ? missionProgress() : state.run.wave.objective === 'survive' ? `${Math.ceil(Math.max(0, state.run.objectiveDuration - state.run.objectiveTime))} с`
    : state.run.wave.objective === 'capture' ? `${Math.floor(Math.min(1, state.run.objectiveTime / state.run.objectiveDuration) * 100)}%`
    : String(state.run.unspawned + state.run.enemies.length + Number(state.run.bossPending)).padStart(2, '0');
  if (remainingDisplay.textContent !== progress) remainingDisplay.textContent = progress;
  const empText = empReady ? 'Готов' : Math.ceil(state.player.empCooldown) + ' с';
  if (empStatus.textContent !== empText) empStatus.textContent = empText;
  const ready = state.player.dashCooldown <= 0;
  const status = ready ? 'Готов' : `${(Math.ceil(state.player.dashCooldown * 10) / 10).toFixed(1).replace('.', ',')} с`;
  if (state.player.ship?.ability) {
    const label = document.querySelector('#ability-status');
    const text = state.player.ship.hull === 'phoenix' ? (state.player.revivalReady ? 'Готово' : 'Использовано') : 'При рывке';
    if (label.textContent !== text) label.textContent = text;
  }
  if (dashStatus.textContent !== status) {
    dashStatus.textContent = status;
    dashButton.setAttribute('data-ready', String(ready));
  }
}

function showScores() {
  scoreDisplay.textContent = String(state.run.score).padStart(2, '0');
  bestDisplay.textContent = String(state.run.best).padStart(2, '0');
  levelDisplay.textContent = String(state.run.gameMode === 'campaign' ? state.run.sortie : state.run.level).padStart(2, '0');
  shieldDisplay.textContent = String(state.player.shield).padStart(2, '0');
  document.querySelector('#quick-level').textContent = levelDisplay.textContent;
  document.querySelector('#quick-score').textContent = scoreDisplay.textContent;
  document.querySelector('#shield-meter').value = state.player.shield;
  document.querySelector('#shield-state').setAttribute('data-state', state.player.shield === 0 ? 'empty' : state.player.shield === 1 ? 'low' : 'normal');
  showCombatStatus();
}

function finishLevel() {
  state.run.wavesCleared = state.run.level;
  state.run.playing = false;
  drainPool(state.run.enemyShots, enemyShotPool.release);
  state.run.mines.length = state.run.beams.length = 0;
  stopInput();
  showFlightInterface();
  playSound('clear');
  if (state.run.gameMode === 'campaign') return completeSortie();
  const bossWave = state.run.level % 5 === 0;
  title.textContent = bossWave ? 'Босс повержен' : `Уровень ${state.run.level} пройден`;
  message.textContent = bossWave ? 'Выбери одно редкое улучшение' : 'Выбери одно улучшение';
  choices.classList.toggle('rare', bossWave);
  resultActions.hidden = true;
  rewardBuild.hidden = false;
  updateBuildPanel(document.querySelector('#reward-stats'));
  overlay.classList.add('upgrade-panel');
  choices.hidden = false;
  overlay.hidden = false;

  showRewardOptions(bossWave);
}

function isSignatureUpgrade(upgrade) {
  return ['Тыловая пушка', 'Рикошет', 'Огненный след'].includes(upgrade.name);
}

// A shot or dash can still be in progress when the wave ends.
// Require a fresh press on the same button after each panel change.
function armChoices(delay) {
  state.input.choiceReadyAt = performance.now() + delay;
  state.input.pressedChoice = null;
  choices.focus({ preventScroll: true });
}

function bindChoiceGuard() {
  function choiceButton(event) {
    const button = event.target.closest('button');
    return button && (button === rerollButton || choices.contains(button)) ? button : null;
  }
  overlay.addEventListener('pointerdown', event => {
    state.input.pressedChoice = event.button === 0 && event.timeStamp >= state.input.choiceReadyAt
      ? choiceButton(event) : null;
  }, true);
  overlay.addEventListener('pointercancel', () => { state.input.pressedChoice = null; }, true);
  overlay.addEventListener('click', event => {
    const button = choiceButton(event);
    if (!button) return;
    const validPress = event.detail === 0 || state.input.pressedChoice === button;
    state.input.pressedChoice = null;
    if (!validPress || event.timeStamp < state.input.choiceReadyAt) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  function guardKey(event) {
    if (!choices.contains(event.target) && event.target !== rerollButton) return;
    if (event.code === 'Space' || (event.key === 'Enter' &&
        (event.repeat || event.timeStamp < state.input.choiceReadyAt))) event.preventDefault();
  }
  overlay.addEventListener('keydown', guardKey, true);
  overlay.addEventListener('keyup', guardKey, true);
}

function showRewardOptions(bossWave, previous = []) {
  choices.replaceChildren();
  rerollButton.hidden = true;
  const pool = bossWave ? [...rareUpgrades, ...weaponRewards] : upgrades;
  const current = { ...state.player.build, shield: state.player.shield };
  const available = shuffled(pool, randomFor('rewards', state.run.level, state.run.rewardRoll)).filter((upgrade) =>
    (state.run.level >= 5 || !upgrade.stat.startsWith('emp')) &&
    belowLimit(upgrade, state.player.build.ranks) && improvesBuild(upgrade, current) &&
    (!upgrade.weapon || canOfferWeapon(upgrade.weapon)));
  const options = [];
  function pick(predicate) {
    let index = available.findIndex((upgrade) => predicate(upgrade) && !previous.includes(upgrade.name));
    if (index === -1) index = available.findIndex(predicate);
    if (index === -1) return false;
    const [upgrade] = available.splice(index, 1);
    options.push(upgrade);
    return true;
  }
  if (bossWave) {
    const preferredWeapon = state.run.gameMode === 'daily' ? '' : state.hangar.activeWeapon;
    if (!pick((upgrade) => upgrade.weapon && upgrade.weapon === preferredWeapon)) {
      pick((upgrade) => upgrade.weapon);
    }
    pick((upgrade) => bossMechanics.includes(upgrade));
  } else if (state.run.level === 1) pick((upgrade) => starterUpgrades.includes(upgrade));
  else pick((upgrade) => !defensiveStats.has(upgrade.stat));
  if (!bossWave && !options.some(isSignatureUpgrade)) pick(isSignatureUpgrade);
  if (options.length < 3) pick((upgrade) => defensiveStats.has(upgrade.stat));
  while (options.length < 3 && pick((upgrade) => !upgrade.weapon)) {
    // Fill remaining slots from the same pool without repeats.
  }
  for (const upgrade of options) {
    const { name, description, stat, cost, comparison, apply, limit } = upgrade;
    const rank = state.player.build.ranks.get(upgrade) ?? 0;
    const next = { ...current };
    apply(next);
    const button = document.createElement('button');
    const label = document.createElement('strong');
    const rankLabel = document.createElement('span');
    label.textContent = name;
    rankLabel.textContent = `Ранг ${rank} → ${rank + 1}${Number.isFinite(limit) ? ` из ${limit}` : ''}`;
    button.type = 'button';
    button.append(label);
    if (!upgrade.weapon) button.append(rankLabel);
    if (description) {
      const detail = document.createElement('span');
      detail.textContent = description;
      button.append(detail);
    }
    button.append(upgradePreview(stat, current, next));
    if (cost) button.append(upgradePreview(cost, current, next, 'cost'));
    if (comparison) button.append(upgradePreview(comparison, current, next, 'comparison'));
    button.addEventListener('click', () => {
      if (state.run.playing || state.run.runEnded || !Array.from(choices.children).includes(button)) return;
      const { shield: nextShield, ...nextBuild } = next;
      state.player.shield = nextShield;
      state.player.build = nextBuild;
      state.player.build.ranks.set(upgrade, rank + 1);
      showSectorChoices();
    });
    choices.append(button);
  }
  overlay.scrollTop = 0;
  if (!options.length) {
    showSectorChoices();
    return;
  }
  rerollButton.hidden = state.run.rerolls <= 0 || available.length === 0;
  armChoices(500);
}

function rerollRewards() {
  if (state.run.playing || state.run.runEnded || rerollButton.hidden || state.run.rerolls <= 0) return;
  state.run.rerolls--;
  state.run.rewardRoll++;
  const previous = Array.from(choices.children, (button) => button.firstElementChild.textContent);
  showRewardOptions(state.run.level % 5 === 0, previous);
}

function showSectorChoices() {
  rerollButton.hidden = true;
  choices.classList.remove('rare');
  choices.replaceChildren();
  title.textContent = 'Следующий сектор';
  updateBuildPanel(document.querySelector('#reward-stats'));
  message.textContent = 'Выбери следующий сектор';
  for (const map of sectorChoices(state.run.sectorHistory, randomFor('route', state.run.level))) {
    const button = document.createElement('button');
    const label = document.createElement('strong');
    const details = document.createElement('span');
    label.textContent = map.label;
    details.textContent = map.reward ? `Сложность: ${map.difficulty} · Щит +${map.reward}` : `Сложность: ${map.difficulty}`;
    const condition = conditionFor(state.run.level + 1, map);
    if (map.space) details.textContent = 'Открытый космос · ' + details.textContent;
    const special = missionFor(state.run.level + 1, map);
    if (special) details.textContent += ' · ' + special.label;
    if (condition) details.textContent += ' · ' + condition.label + '. ' + condition.detail;
    button.type = 'button';
    button.append(label, details);
    button.addEventListener('click', () => {
      if (state.run.playing) return;
      state.run.level++;
      startLevel(map);
    });
    choices.append(button);
  }
  armChoices(400);
}

function upgradePreview(stat, current, next, kind) {
  const [name, readStat, unit] = upgradeStats[stat];
  const before = readStat(current);
  const after = readStat(next);
  const preview = document.createElement('span');
  const values = document.createElement('strong');
  preview.className = 'upgrade-preview';
  preview.textContent = name;
  values.textContent = typeof before === 'number'
    ? `${upgradeNumber.format(before)} → ${upgradeNumber.format(after)}${unit ? ` ${unit}` : ''}`
    : `${before} → ${after}`;
  if (kind === 'cost') {
    preview.classList.add('upgrade-cost');
    preview.textContent = `Цена · ${name}`;
  } else if (kind === 'comparison') {
    preview.classList.add('upgrade-comparison');
  }
  if (kind) {
    const relativeChange = after / before - 1;
    if (relativeChange < 0) preview.classList.add('upgrade-cost');
    values.textContent += ` (${upgradeDelta.format(relativeChange)})`;
  }
  preview.append(values);
  return preview;
}

function showInterrupt(action = 'pause') {
  stopInput();
  state.run.interruptAction = action;
  const confirming = action !== 'pause';
  interruptTitle.textContent = action === 'restart' ? 'Начать заново?' : action === 'leave' ? 'Завершить забег?' : 'Пауза';
  restartWarning.hidden = !confirming;
  restartWarning.textContent = state.run.gameMode === 'lab' ? 'Прогресс тестов не сохраняется.' : action === 'leave' ? 'Кредиты за этот забег будут начислены.' : 'Текущий забег будет сброшен.';
  resumeButton.textContent = confirming ? 'Отмена' : 'Продолжить';
  restartButton.hidden = action !== 'restart';
  document.querySelector('#settings-pause').hidden = confirming;
  document.querySelector('#leave-run').hidden = confirming;
  document.querySelector('#confirm-leave').hidden = action !== 'leave';
  pauseBuild.hidden = confirming || !state.player.build;
  if (!pauseBuild.hidden) updateBuildPanel(document.querySelector('#pause-stats'));
  if (!interrupt.open) interrupt.showModal();
  resumeButton.focus();
}

function closeInterrupt() {
  state.run.interruptAction = 'pause';
  interrupt.close();
  state.runtime.previousFrame = performance.now();
  if (state.run.playing) canvas.focus({ preventScroll: true });
}

function dismissInterrupt() {
  if (state.run.interruptAction !== 'pause' && state.run.returnToPause) showInterrupt();
  else closeInterrupt();
}


function recordDaily() {
  const saved = readSave('sector-09-board');
  const rows = saved.day === state.run.runSeed && Array.isArray(saved.rows)
    ? saved.rows.filter(row => Number.isSafeInteger(row?.score) && Number.isSafeInteger(row.level)) : [];
  rows.push({ score: state.run.score, level: state.run.level });
  rows.sort((a,b) => b.score-a.score || b.level-a.level);
  rows.length = Math.min(10,rows.length);
  writeSave('sector-09-board', {day:state.run.runSeed, rows});
  dailyBoard.replaceChildren();
  const heading = document.createElement('strong');
  heading.textContent = 'Топ на этом устройстве · ' + state.run.runSeed + ' UTC';
  dailyBoard.append(heading);
  rows.forEach((row,i) => {
    const line = document.createElement('div');
    line.textContent = (i+1) + '.   ' + row.score + ' очк.   ·   Ур. ' + row.level;
    dailyBoard.append(line);
  });
}

function bindBackups() {
  const file = document.querySelector('#save-file');
  const status = document.querySelector('#save-status');
  const keys = ['sector-09-settings','sector-09-hangar','sector-09-best','sector-09-board'];
  document.querySelector('#export-save').addEventListener('click', () => {
    const data = { version: 1, settings: state.settings, hangar: state.hangar, best: state.run.best, board: readSave(keys[3]) };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:'application/json'}));
    link.download = 'sector-09.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  document.querySelector('#import-save').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const source = file.files[0];
    file.value = '';
    if (!source) return;
    try {
      if (source.size > 1000000) throw Error();
      const data = JSON.parse(await source.text());
      if (data.version !== 1 || typeof data.settings?.sound !== 'boolean' ||
          !Array.isArray(data.hangar?.ships) || !Number.isSafeInteger(data.hangar.credits) ||
          !Number.isSafeInteger(data.best) || data.best < 0) throw Error();
      if (!confirm('Заменить текущий прогресс и настройки? Игра перезапустится.')) return;
      const previous = keys.map(key => localStorage.getItem(key));
      try {
        [data.settings,data.hangar,data.best,data.board ?? {}].forEach((value,i) =>
          localStorage.setItem(keys[i], JSON.stringify(value)));
        loadHangar();
        location.reload();
      } catch (error) {
        keys.forEach((key,i) => previous[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key,previous[i]));
        throw error;
      }
    } catch {
      status.textContent = 'Импорт не удался. Проверьте файл и доступ к хранилищу.';
    }
  });
}

export { bindChoiceGuard, bindSettings, drawHangarShip, bindHangarView, showHangar, showCombatStatus, showScores, finishLevel, rerollRewards, showInterrupt, closeInterrupt, dismissInterrupt, recordDaily, bindBackups };
