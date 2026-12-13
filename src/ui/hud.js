import { state } from '../state.js';
import { secretStatus } from '../secret-missions.js';
import { weaponStatus, comboDisplay, timerValue, touchControls, dashButton, empButton, remainingDisplay, empStatus, dashStatus, scoreDisplay, bestDisplay, levelDisplay, shieldDisplay, dailyBoard } from '../dom.js';

function missionProgress() {
  if (state.run.mission.secret) return secretStatus(state.run.mission);
  if (state.run.mission.route) {
    const extra = state.run.mission.id === 'rescue' ? ' · ' + Math.ceil(state.run.mission.time) + ' с'
      : state.run.mission.returning ? ' · На базу' : '';
    return state.run.mission.cleared + '/' + state.run.mission.route.length + extra;
  }
  const seconds = Math.ceil(state.run.mission.time);
  if (state.run.mission.id === 'defend') return `${state.run.mission.target.health}/9 · ${seconds} с`;
  if (state.run.mission.id === 'generators') return `${state.run.mission.cleared}/${state.run.mission.generators.length} · по порядку`;
  return `${state.run.mission.collected}/${state.run.mission.crystals.length} · ${seconds} с`;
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

function showDaily(rows) {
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

export { missionProgress, showCombatStatus, showScores, showDaily };
