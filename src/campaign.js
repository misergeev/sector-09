import { secretGoals } from './secret-missions.js';
import { readCampaign, canEnterFlight } from './rules.js';
import { state } from './state.js';
import { paintColors } from './player-ships.js';
import { summonBossDrones } from './enemies.js';
import { arenaLayouts } from './registry.js';
import { endRound, playFromMenu } from './rounds.js';
import { prepareEncounter, showStation } from './encounters.js';
import { prepareMission, missionTypes } from './objectives.js';

const fleets = {
  swift: { name: 'Стрижи', hint: 'Уходи в сторону, когда перехватчик вспыхнет перед рывком.' },
  forge: { name: 'Литейный союз', hint: 'Сначала сбей ремонтника с зелёным крестом, затем зайди броненосцу в тыл.' },
  prism: { name: 'Орден граней', hint: 'Синие дуги прикрывают нос корабля. Обойди щит сбоку.' },
  joint: { name: 'Объединённый флот', hint: 'Стрижи прикрывают бронегруппу Союза и щитоносцев Ордена.' }
};

// Each sortie has a title, arena index, objective and briefing.
const systems = [
  { name: 'Лира', fleet: fleets.swift, color: '#64e8dc', reward: 'Аврора', roster: ['standard','scout','standard','interceptor','flanker'], flights: [
    ['Первый сигнал', 8, 'clear', 'Над Лирой замолчал патруль. Расчисти орбиту, чтобы принять его последнюю передачу.'],
    ['Голос станции', 0, 'defend', 'Станция всё ещё передаёт координаты. Удержи связь, пока идёт расшифровка.'],
    ['Чёрный ящик', 12, 'race', 'Среди обломков остались фрагменты бортового журнала. Собери их до закрытия шлюза.'],
    ['Обратный отсчёт', 1, 'scan', 'Сканируй три маяка по 2 секунды.'],
    ['Чужой приказ', 2, 'boss', 'Страж сектора блокирует выход. Пробей его защиту через разрыв в щите.']
  ] },
  { name: 'Феррит', fleet: fleets.forge, color: '#ff9257', reward: 'Раскалённая медь', roster: ['armored','healer','miner','standard','scout'], flights: [
    ['След в камне', 9, 'haul', 'Перевези три груза на базу по одному.'],
    ['Тихий цех', 6, 'generators', 'Завод собирает дронов без экипажа. Отключи питание сборочных линий.'],
    ['Грузовой рейс', 3, 'race', 'Перехвати модули навигации с кольцевого конвейера и доставь их к шлюзу.'],
    ['Сердце завода', 7, 'capture', 'Останови реактор через центральный терминал. Уходи от разрядов и возвращайся в зону.'],
    ['Хозяин роя', 1, 'boss', 'Командир роя прикрывает эвакуацию машин. Его щит открывается после залпа.']
  ] },
  { name: 'Мираж', fleet: fleets.swift, color: '#e18bff', reward: 'Орхидея', roster: ['teleporter','interceptor','flanker','laser','standard'], flights: [
    ['Слепой прыжок', 10, 'survive', 'Навигация отказала в ионном облаке. Продержись до восстановления датчиков.'],
    ['Эхо', 4, 'defend', 'Ретранслятор поймал сигнал с другой стороны разлома. Защити приёмник.'],
    ['Ложные звёзды', 2, 'generators', 'Голографические маяки скрывают маршрут роя. Погаси их по порядку.'],
    ['На границе', 5, 'jump', 'Пройди трое ворот рывком.'],
    ['Спектр', 10, 'boss', 'Призма направляет лучи сразу по трём линиям. Уклонись и атакуй в паузе.']
  ] },
  { name: 'Гелиос', fleet: fleets.prism, color: '#ffe46e', reward: 'Солнечный свет', roster: ['shooter','linker','barrier','kamikaze'], flights: [
    ['Зона жара', 11, 'cool', 'Охлади три узла без стрельбы по 2 секунды.'],
    ['Орбитальный ключ', 8, 'race', 'Собери части ключа доступа к верфи и пройди через шлюз.'],
    ['Последний пост', 0, 'defend', 'Передай ключ союзникам. Не дай рою разрушить передатчик.'],
    ['Затмение', 6, 'generators', 'Погаси генераторы оборонительного поля верфи.'],
    ['Зенит', 3, 'boss', 'На выходе из дока стоит тяжёлая турель. Следи за подкреплением во второй фазе.']
  ] },
  { name: 'Надир', fleet: fleets.joint, color: '#ff609e', reward: 'Сердце роя', roster: ['laser','interceptor','summoner','armored','healer','barrier','shooter'], flights: [
    ['Мёртвый флот', 12, 'survive', 'По следу с верфи мы нашли пропавший флот. Дождись ответа спасательных капсул.'],
    ['Путь домой', 9, 'rescue', 'Спаси три капсулы за 35 секунд.'],
    ['Защитный контур', 7, 'capture', 'Захвати реактор, питающий внешний щит корабля-матки.'],
    ['Разрыв связи', 4, 'generators', 'Отключи последние узлы связи. Корабль-матка останется без удалённого управления.'],
    ['Сердце роя', 12, 'boss', 'Источник сигнала перед нами. Уничтожь корабль-матку и освободи пять систем.']
  ] }
];

function preparePaint() {
  systems.forEach((system, i) => {
    paintColors['system' + i] = [system.reward, system.color, i * 5 + 5];
  });
}

const campaignGoals = {
  ...secretGoals,
  rescue: 'Спаси три капсулы за 35 секунд',
  cool: 'Охлади три узла без стрельбы по 2 секунды',
  jump: 'Пройди трое ворот рывком',
  haul: 'Перевези три груза на базу по одному',
  scan: 'Сканируй три маяка по 2 секунды',
  clear: 'Уничтожь всех дронов', survive: 'Продержись до конца отсчёта',
  capture: 'Удерживай центральную зону', defend: 'Защищай ретранслятор',
  generators: 'Отключи генераторы по порядку', race: 'Собери кристаллы и достигни шлюза',
  boss: 'Разбей охрану и уничтожь босса'
};
const motherShip = { name: 'Корабль-матка', trim: '#ff609e', shield: 'rotating', speed: 73,
  module: 'Боевые отсеки', reinforcements: ['barrier', 'laser'], afterUpdate: summonBossDrones, flagship: true };
const secretFlights = [
  ['Тихая частота', 4, 'uplink', 'Передай сигнал от А к Б и обратно. На каждый перелёт есть десять секунд.'],
  ['Золотая жила', 9, 'streak', 'Охрана рудника вызывает подкрепление. Сбей четырёх дронов в одном комбо.'],
  ['Осколки памяти', 10, 'cipher', 'Восстанови карту по коду. Коснись маяков в указанном порядке. Ошибка сбрасывает код.'],
  ['Ночная сторона', 12, 'evade', 'Уходи от преследования. Любое попадание заново запускает отсчёт в 14 секунд.'],
  ['Последний свидетель', 8, 'beacon', 'Капсула выходит на связь. Оставайся в круге и сбей пять дронов.']
];
function flightInfo(number = state.run.sortie) {
  const secret = number > 25;
  const index = secret ? number - 26 : Math.floor((number - 1) / 5);
  const system = systems[index];
  const slot = secret ? 5 : (number - 1) % 5;
  const [name, map, goal, story] = secret ? secretFlights[index] : system.flights[slot];
  return { system, index, slot, name, layout: arenaLayouts[map], goal, story,
    credits: (secret ? 10 : slot === 4 ? 12 : 4) + index * 2 };
}

function flightOpen(n, done = state.hangar.completed) {
  return canEnterFlight(n, done);
}


function configureSortie() {
  const { system, index, slot, name, goal } = flightInfo();
  prepareEncounter(index);
  state.run.bossPending = goal === 'boss';
  state.run.mission = prepareMission(missionTypes.find(type => type.id === goal));
  const objective = state.run.mission?.id ?? (goal === 'capture' || goal === 'survive' ? goal : undefined);
  state.run.wave = { label: name, fleet: system.fleet, roster: system.roster, objective };
  state.run.unspawned = objective ? 0 : (state.run.bossPending ? 5 : 10) + index * 3 + slot;
  state.run.objectiveDuration = (goal === 'capture' ? 8 : 18) + index * 2;
}

function completeSortie() {
  if (state.run.runEnded) return;
  const { system, name, credits, slot } = flightInfo();
  const first = !state.hangar.completed.includes(state.run.sortie);
  if (first) {
    state.hangar.completed.push(state.run.sortie);
    state.hangar.credits += credits;
  }
  const reward = first ? 'Первая победа +' + credits + ' кр.' +
    (slot === 4 ? ' В ангаре открыт цвет «' + system.reward + '».' : '') : 'Миссия пройдена повторно.';
  endRound(false, false, (state.run.sortie === 25 ? 'Сигнал погас. Спасательные корабли возвращаются на Лиру. ' : name + '. ') + reward, true);
}

function openGalaxy() {
  const dialog = document.querySelector('#galaxy');
  const done = state.hangar.completed;
  const options = Array.from({ length: 25 }, (_, i) => i + 1).filter(n => flightOpen(n) && !done.includes(n));
  const next = options.find(n => !done.includes(Math.ceil(n / 5) * 5)) ?? options[0] ?? 25;
  document.querySelector('#galaxy-progress').textContent = done.filter(n => n <= 25).length + ' / 25';
  function select(number) {
    const { system, index, name, layout, goal, story, credits, slot } = flightInfo(number);
    dialog.style.setProperty('--system', system.color);
    const tabs = document.querySelector('#systems');
    const nodes = document.querySelector('#flight-nodes');
    tabs.replaceChildren();
    nodes.replaceChildren();
    systems.forEach((s, i) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.style.setProperty('--planet', s.color);
      tab.textContent = s.name;
      tab.disabled = !flightOpen(5*i+1);
      tab.setAttribute('aria-pressed', String(i === index));
      tab.onclick = () => select(5*i + ([1,2,3,4,5].find(k => flightOpen(5*i+k) && !done.includes(5*i+k)) ?? 1));
      tabs.append(tab);
    });
    system.flights.forEach(([label], i) => {
      const n = index * 5 + i + 1;
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !flightOpen(n);
      button.textContent = (done.includes(n) ? '✓ ' : '') + String(n).padStart(2, '0');
      button.title = label;
      button.setAttribute('aria-label', button.textContent + ' · ' + label);
      button.setAttribute('aria-pressed', String(n === number));
      button.onclick = () => select(n);
      nodes.append(button);
    });
    const signal = document.querySelector('#secret-flight');
    const id = 26 + index;
    signal.disabled = !flightOpen(id);
    signal.textContent = signal.disabled ? 'Секретный сигнал · пройди миссии ' + (index*5+2) + ' и ' + (index*5+3) :
      (done.includes(id) ? '✓ ' : '✧ ') + 'Секретная миссия · ' + secretFlights[index][0];
    signal.setAttribute('aria-pressed', String(number === id));
    signal.onclick = () => select(id);
    showStation(index);
    document.querySelector('#flight-title').textContent = number + '. ' + name;
    document.querySelector('#flight-goal').textContent = layout.label + ' · ' + campaignGoals[goal];
    document.querySelector('#flight-story').textContent = story + ' ' + system.fleet.name + '. ' + system.fleet.hint;
    document.querySelector('#flight-reward').textContent = done.includes(number) ? 'Награда получена' :
      'Первая победа +' + credits + ' кр.' + (slot === 4 ? ' · Цвет «' + system.reward + '»' : '');
    const launch = document.querySelector('#flight-launch');
    launch.textContent = done.includes(number) ? 'Повторить миссию' : 'Начать миссию';
    launch.onclick = () => {
      if (!flightOpen(number)) return;
      state.run.sortie = number;
      dialog.close();
      playFromMenu();
    };
    if (dialog.open) (nodes.children[slot] ?? signal).focus({ preventScroll: true });
  }
  select(state.run.sortie > 25 && flightOpen(state.run.sortie) ? state.run.sortie : next);
  dialog.showModal();
  dialog.scrollTop = 0;
}

export { preparePaint, fleets, campaignGoals, motherShip, flightInfo, flightOpen, readCampaign, configureSortie, completeSortie, openGalaxy };
