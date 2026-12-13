import { bay, drawHangarShip } from './hangar-preview.js';
import { rareModules, moduleSets, ships, arsenalPrices, hangarPerks, equippedSet, achievementNames, achievementCredits } from '../content/hangar.js';
import { state } from '../state.js';
import { weapons } from '../weapons.js';
import { shipStats, shipTrees, shipRankCosts, buyShipRank } from '../ship-tree.js';
import { styleParts, decals, paintColors, readShipStyle } from '../content/styles.js';
import { updateMenu } from './menu-view.js';
import { writeSave } from '../services/saves.js';
import { hangarDialog } from '../dom.js';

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

export { bindHangarView, showHangar };
