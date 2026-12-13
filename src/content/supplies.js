import { state } from '../state.js';
import { maxShield } from '../rules.js';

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

export { readSupplies, cargo, stations };
