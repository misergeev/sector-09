import { systems, flightInfo, flightOpen, secretFlights, campaignGoals } from './content/flights.js';
import { paintColors } from './content/styles.js';
import { state } from './state.js';
import { endRound, playFromMenu } from './rounds.js';
import { showStation } from './encounters.js';

function preparePaint() {
  systems.forEach((system, i) => {
    paintColors['system' + i] = [system.reward, system.color, i * 5 + 5];
  });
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

export { preparePaint, completeSortie, openGalaxy };
