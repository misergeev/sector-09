import { ships, rareModules, equippedSet } from './content/hangar.js';
import { state } from './state.js';
import { writeSave } from './services/saves.js';

const shipRankCosts = [8, 16, 28];
const shipTrees = {
  storm: [
    { name: 'Разряд', nodes: [
      ['Радиус разряда +30 пикс.', { fieldRadius: 30 }],
      ['Оглушение +0,25 с', { stunTime: 0.25 }],
      ['Радиус разряда +50 пикс.', { fieldRadius: 50 }]
    ] },
    { name: 'Проводимость', nodes: [
      ['Скорость +15 пикс./с', { speed: 15 }],
      ['Длительность эффектов оружия +20%', { statusDuration: 0.2 }],
      ['Перезарядка рывка −0,35 с', { dash: -0.35 }]
    ] }
  ],
  aegis: [
    { name: 'Купол', nodes: [
      ['Радиус перехвата +35 пикс.', { fieldRadius: 35 }],
      ['Защита после рывка +0,2 с', { guardTime: 0.2 }],
      ['Радиус перехвата +45 пикс.', { fieldRadius: 45 }]
    ] },
    { name: 'Эскорт', nodes: [
      ['Скорость +20 пикс./с', { speed: 20 }],
      ['Перезарядка рывка −0,3 с', { dash: -0.3 }],
      ['Пробитие +1 цель', { pierce: 1 }]
    ] }
  ],
  scout: [
    { name: 'Перехват', nodes: [
      ['Скорость +15 пикс./с', { speed: 15 }],
      ['Скорость снарядов +90 пикс./с', { bulletSpeed: 90 }],
      ['Пробитие +1 цель', { pierce: 1 }]
    ] },
    { name: 'Манёвры', nodes: [
      ['Рывок заряжается на 0,2 с быстрее', { dash: -0.2 }],
      ['Дальность рывка +15%', { dashRange: 0.15 }],
      ['Стартовый щит +2', { shield: 2 }]
    ] }
  ],
  heavy: [
    { name: 'Броня', nodes: [
      ['Стартовый щит +1', { shield: 1 }],
      ['Защита после удара +0,3 с', { phase: 0.3 }],
      ['Щит +1 в начале каждой волны', { shieldPerLevel: 1 }]
    ] },
    { name: 'Таран', nodes: [
      ['Скорость +20 пикс./с', { speed: 20 }],
      ['Дальность рывка +20%', { dashRange: 0.2 }],
      ['Рывок наносит 2 урона при контакте', { dashDamage: 2 }]
    ] }
  ],
  runner: [
    { name: 'Форсаж', nodes: [
      ['Скорость +20 пикс./с', { speed: 20 }],
      ['Дальность рывка +15%', { dashRange: 0.15 }],
      ['Рывок заряжается на 0,3 с быстрее', { dash: -0.3 }]
    ] },
    { name: 'Холодный след', nodes: [
      ['Скорость снарядов +80 пикс./с', { bulletSpeed: 80 }],
      ['Длительность эффектов +25%', { statusDuration: 0.25 }],
      ['Пробитие +1 цель', { pierce: 1 }]
    ] }
  ],
  phantom: [
    { name: 'Фазовый сдвиг', nodes: [
      ['Неуязвимость после рывка +0,1 с', { ghost: 0.1 }],
      ['Рывок заряжается на 0,25 с быстрее', { dash: -0.25 }],
      ['Неуязвимость после рывка ещё +0,2 с', { ghost: 0.2 }]
    ] },
    { name: 'Преследование', nodes: [
      ['Скорость +15 пикс./с', { speed: 15 }],
      ['Скорость снарядов +100 пикс./с', { bulletSpeed: 100 }],
      ['Дальность рывка +25%', { dashRange: 0.25 }]
    ] }
  ],
  frost: [
    { name: 'Холодная волна', nodes: [
      ['Радиус волны +30 пикс.', { frostRadius: 30 }],
      ['Замедление волной +0,5 с', { frostTime: 0.5 }],
      ['Радиус волны ещё +45 пикс.', { frostRadius: 45 }]
    ] },
    { name: 'Ледяная броня', nodes: [
      ['Стартовый щит +1', { shield: 1 }],
      ['Защита после удара +0,25 с', { phase: 0.25 }],
      ['Рывок заряжается на 0,4 с быстрее', { dash: -0.4 }]
    ] }
  ],
  pulsar: [
    { name: 'Звёздный залп', nodes: [
      ['В кольце +2 импульса', { pulseCount: 2 }],
      ['Рывок заряжается на 0,3 с быстрее', { dash: -0.3 }],
      ['В кольце ещё +4 импульса', { pulseCount: 4 }]
    ] },
    { name: 'Ускоритель', nodes: [
      ['Скорость снарядов +80 пикс./с', { bulletSpeed: 80 }],
      ['Скорость +20 пикс./с', { speed: 20 }],
      ['Пробитие +1 цель', { pierce: 1 }]
    ] }
  ],
  phoenix: [
    { name: 'Возрождение', nodes: [
      ['При возрождении +1 щит', { reviveShield: 1 }],
      ['Защита при возрождении +0,5 с', { reviveTime: 0.5 }],
      ['При возрождении ещё +2 щита', { reviveShield: 2 }]
    ] },
    { name: 'Пламя', nodes: [
      ['Скорость +15 пикс./с', { speed: 15 }],
      ['Длительность эффектов +30%', { statusDuration: 0.3 }],
      ['Пробитие +1 цель', { pierce: 1 }]
    ] }
  ]
};

function readShipRanks(saved) {
  return Object.fromEntries(Object.keys(ships).map(id => [id, shipTrees[id].map((branch, i) => {
    const rank = saved?.[id]?.[i];
    return Number.isInteger(rank) && rank >= 0 && rank <= branch.nodes.length ? rank : 0;
  })]));
}

function shipStats(ship, daily = false) {
  const stats = { speed: ship.speed, shield: Math.max(1, ship.shield), dash: ship.dash,
    bulletSpeed: 745, phase: 0.7, statusDuration: 1, dashRange: 1, dashDamage: 0,
    shieldPerLevel: 0, pierce: 0, ghost: 0.55, frostRadius: 165, frostTime: 2,
    fieldRadius: 155, stunTime: 0.65, guardTime: 0.35, pulseCount: 8, reviveShield: 2, reviveTime: 1.25 };
  if (daily) return stats;
  const slots = state.hangar.equipment[ship.hull];
  for (const item of [rareModules[slots.drive], rareModules[slots.core], equippedSet(slots)]) {
    if (item) for (const [key, value] of Object.entries(item.bonus)) stats[key] += value;
  }
  shipTrees[ship.hull].forEach((branch, i) => {
    for (const [, bonus] of branch.nodes.slice(0, state.hangar.ranks[ship.hull][i])) {
      for (const [key, value] of Object.entries(bonus)) stats[key] += value;
    }
  });
  return stats;
}

function buyShipRank(id, branch, tier) {
  if (id !== state.hangar.activeShip || !Object.hasOwn(ships, id) ||
      (ships[id].cost && !state.hangar.ships.includes(id))) return false;
  const ranks = state.hangar.ranks[id];
  if (!Number.isInteger(branch) || !Number.isInteger(tier) || ranks[branch] !== tier ||
      !shipTrees[id][branch]?.nodes[tier] || state.hangar.credits < shipRankCosts[tier]) return false;
  state.hangar.credits -= shipRankCosts[tier];
  ranks[branch]++;
  writeSave('sector-09-hangar', state.hangar);
  return true;
}

export { shipRankCosts, shipTrees, readShipRanks, shipStats, buyShipRank };
