import { state } from './state.js';
import { maxShield } from './config.js';
import { flightOpen } from './campaign.js';
import { writeSave, randomFor } from './progression.js';

const stations = ['Маяк', 'Наковальня', 'Фата', 'Рассвет', 'Ковчег'];
const cargo = [
  { id: 'armor', label: 'Стартовый щит +2', price: 4, apply() { state.player.shield = Math.min(maxShield, state.player.shield + 2); } },
  { id: 'drive', label: 'Перезарядка рывка −20%', price: 6, apply() { state.player.build.dashCooldown *= .8; } },
  { id: 'engine', label: 'Скорость +12%', price: 5, apply() { state.player.build.speed *= 1.12; } }
];

function readSupplies(saved) {
  return stations.map((_, i) => cargo.map(item => item.id)
    .filter(id => Array.isArray(saved?.[i]) && saved[i].includes(id)));
}

function buySupply(index, item) {
  const owned = state.hangar.supplies[index];
  if (!owned || !cargo.includes(item) || !flightOpen(index * 5 + 1) ||
      owned.includes(item.id) || state.hangar.credits < item.price) return false;
  state.hangar.credits -= item.price;
  owned.push(item.id);
  writeSave('sector-09-hangar', state.hangar);
  return true;
}

function showStation(index) {
  document.querySelector('#station-title').textContent =
    'Торговая станция «' + stations[index] + '» · ' + state.hangar.credits + ' кр.';
  const stock = document.querySelector('#station-stock');
  stock.replaceChildren();
  for (const item of cargo) {
    const owned = state.hangar.supplies[index].includes(item.id);
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = owned || state.hangar.credits < item.price;
    button.textContent = item.label + (owned ? ' · ✓ Куплено' : ' · ' + item.price + ' кр.');
    button.onclick = () => {
      if (buySupply(index, item)) showStation(index);
    };
    stock.append(button);
  }
}

const encounters = [
  { name: 'Звёздный ветер', text: 'Попутный поток ускорил корабль на 20% до конца вылета.',
    apply() { state.player.build.waveSpeed *= 1.2; } },
  { name: 'Ионная буря', text: 'Двигатели противника потеряли 25% скорости до конца вылета.',
    apply() {
      for (const enemy of state.run.enemies) enemy.speed *= .75;
      state.player.build.slow *= .75;
    } },
  { name: 'Полярное сияние', text: 'Магнитное поле защищает корпус на 5 секунд.',
    apply() { state.player.invulnerable = Math.max(state.player.invulnerable, 5); } }
];

function prepareEncounter(index) {
  for (const item of cargo) {
    if (state.hangar.supplies[index].includes(item.id)) item.apply();
  }
  const random = randomFor('encounter', state.run.level);
  state.run.encounter = { at: 6 + random() * 4, event: encounters[Math.floor(random() * encounters.length)] };
}

function stepEncounter() {
  if (!state.run.encounter || state.run.waveTime < state.run.encounter.at || state.runtime.radioMessage) return;
  const { event } = state.run.encounter;
  state.run.encounter = null;
  event.apply();
  state.runtime.radioMessage = { speaker: event.name, text: event.text, remaining: 4 };
}

export { readSupplies, showStation, prepareEncounter, stepEncounter };
