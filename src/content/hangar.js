const ships = {
  scout: { hull: 'scout', name: 'Стриж', speed: 275, shield: 0, dash: 2.4, weapon: 'pulse', cost: 0 },
  heavy: { hull: 'heavy', name: 'Бастион', speed: 235, shield: 3, dash: 3, weapon: 'shotgun', cost: 36 },
  runner: { hull: 'runner', name: 'Стрела', speed: 320, shield: 2, dash: 1.85, weapon: 'cryo', cost: 32 },
  phantom: { hull: 'phantom', name: 'Фантом', speed: 300, shield: 1, dash: 2.8, weapon: 'homing', cost: 44,
    ability: 'Фазовый сдвиг', description: s => 'После рывка корабль неуязвим ещё ' + s.ghost.toLocaleString('ru-RU') + ' с.' },
  frost: { hull: 'frost', name: 'Иней', speed: 255, shield: 2, dash: 2.7, weapon: 'cryo', cost: 48,
    ability: 'Холодная волна', description: s => 'В конце рывка замедляет видимых дронов в радиусе ' + s.frostRadius + ' пикс. на ' + s.frostTime.toLocaleString('ru-RU') + ' с.' },
  pulsar: { hull: 'pulsar', name: 'Пульсар', speed: 265, shield: 1, dash: 3.1, weapon: 'rail', cost: 52,
    ability: 'Звёздный залп', description: s => 'В конце рывка выпускает ' + s.pulseCount + ' импульсов во все стороны.' },
  phoenix: { hull: 'phoenix', name: 'Феникс', speed: 245, shield: 2, dash: 2.9, weapon: 'plasma', cost: 60,
    ability: 'Возрождение', description: s => 'Раз за забег переживает смертельное попадание. Щит +' + s.reviveShield + ', защита на ' + s.reviveTime.toLocaleString('ru-RU') + ' с.' },
  storm: { hull: 'storm', name: 'Шторм', speed: 285, shield: 1, dash: 2.8, weapon: 'arc', cost: 64,
    ability: 'Ионный разряд', description: s => 'Истребитель РЭБ. После рывка оглушает дронов в прямой видимости на ' + s.stunTime.toLocaleString('ru-RU') + ' с в радиусе ' + s.fieldRadius + ' пикс.' },
  aegis: { hull: 'aegis', name: 'Эгида', speed: 225, shield: 4, dash: 3.25, weapon: 'beam', cost: 72,
    ability: 'Перехват', description: s => 'Фрегат прикрытия. После рывка уничтожает вражеские снаряды в радиусе ' + s.fieldRadius + ' пикс. и получает защиту на ' + s.guardTime.toLocaleString('ru-RU') + ' с.' }
};

const moduleSets = {
  comet: { name: 'Комета', text: 'дальность рывка +20%', bonus: { dashRange: 0.2 } },
  citadel: { name: 'Цитадель', text: 'щит +1 в начале каждой волны', bonus: { shieldPerLevel: 1 } },
  spark: { name: 'Искра', text: 'пробитие +1 цель', bonus: { pierce: 1 } }
};
const rareModules = {
  injector: { slot: 'drive', set: 'comet', name: 'Инжектор', cost: 24, text: 'Скорость +20 пикс./с', bonus: { speed: 20 } },
  capacitor: { slot: 'core', set: 'comet', name: 'Конденсатор', cost: 30, text: 'Перезарядка рывка −0,2 с', bonus: { dash: -0.2 } },
  damper: { slot: 'drive', set: 'citadel', name: 'Демпфер', cost: 26, text: 'Защита после удара +0,25 с', bonus: { phase: 0.25 } },
  plating: { slot: 'core', set: 'citadel', name: 'Бронекапсула', cost: 32, text: 'Стартовый щит +1', bonus: { shield: 1 } },
  accelerator: { slot: 'drive', set: 'spark', name: 'Ускоритель', cost: 28, text: 'Скорость снарядов +110 пикс./с', bonus: { bulletSpeed: 110 } },
  ionizer: { slot: 'core', set: 'spark', name: 'Ионизатор', cost: 34, text: 'Длительность эффектов оружия +30%', bonus: { statusDuration: 0.3 } }
};

function equippedSet(slots) {
  const set = rareModules[slots.drive]?.set;
  return set && set === rareModules[slots.core]?.set ? moduleSets[set] : null;
}

const arsenalPrices = { cryo: 16, plasma: 22, arc: 26, beam: 30, grenade: 36 };
const modes = { lab: 'Тестовая комната', endless: 'Бесконечный', campaign: 'Кампания', daily: 'Ежедневный', timed: 'На время · 5 мин' };
const hangarPerks = {
  shield: { label: 'Стартовый щит +1', cost: 20 },
  reroll: { label: 'Одно обновление карточек за забег', cost: 24 }
};
const timedAchievementWaves = 3;
const achievementCredits = { boss: 6, sector10: 8, combo10: 4, timed: 3 };
const achievementNames = { boss: 'Первый босс', sector10: 'Волна 10', combo10: 'Комбо ×10',
  timed: `Пять минут в бою · пройдено волн: ${timedAchievementWaves}` };

export { ships, moduleSets, rareModules, equippedSet, arsenalPrices, modes, hangarPerks, timedAchievementWaves, achievementCredits, achievementNames };
