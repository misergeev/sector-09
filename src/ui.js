'use strict';

function bindSettings() {
  for (const [key, id] of Object.entries({ sound: '#sound-enabled', effects: '#effects', damageNumbers: '#damage-numbers',
    volume: '#volume', aim: '#aim-sensitivity' })) {
    const control = document.querySelector(id);
    const toggle = typeof settings[key] === 'boolean';
    if (toggle) control.checked = settings[key];
    else control.value = settings[key];
    control.addEventListener('input', () => {
      settings[key] = toggle ? control.checked : Number(control.value);
      writeSave('sector-09-settings', settings);
      if (key === 'sound' && settings.sound) enableAudio();
      if (key === 'effects') overlay.closest?.('main')?.classList.toggle('effects-enabled', settings.effects);
    });
  }
  overlay.closest?.('main')?.classList.toggle('effects-enabled', settings.effects);
}

function updateBuildPanel(panel) {
  if (!build) return;
  const data = { ...build, shield };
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
  ranks.textContent = build.ranks.size ? Array.from(build.ranks, ([upgrade, rank]) => `${upgrade.name} ×${rank}`).join(', ')
    : 'Улучшений пока нет';
  panel.append(list, ranks);
}

function showHangar() {
  const buttons = document.querySelector('#hangar-items');
  const credits = document.querySelector('#hangar-credits');
  const completed = document.querySelector('#achievements');
  function refresh(focusLabel) {
    buttons.replaceChildren();
    credits.textContent = `Кредиты: ${hangar.credits}`;
    completed.textContent = hangar.achievements.length ?
      hangar.achievements.map((id) => achievementNames[id] + ' (+' + achievementCredits[id] + ' кр.)').join(' · ')
      : 'Награды за достижения: ' + Object.entries(achievementNames)
        .map(([id, name]) => name + ' +' + achievementCredits[id] + ' кр.').join(' · ');
    let nextFocus;
    function addItem(catalog, id, label, cost, unlocked, selected) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label + (selected ? ' · выбран' : unlocked ? '' : ` · ${cost} кр.`);
      button.disabled = selected || (!unlocked && cost > hangar.credits);
      if (label === focusLabel && !button.disabled) nextFocus = button;
      button.addEventListener('click', () => {
        if (!unlocked) {
          hangar.credits -= cost;
          hangar[catalog].push(id);
        }
        if (catalog === 'ships') hangar.activeShip = id;
        if (catalog === 'weapons') hangar.activeWeapon = id;
        writeSave('sector-09-hangar', hangar);
        updateMenu();
        refresh(label);
      });
      buttons.append(button);
    }
    for (const [id, ship] of Object.entries(ships)) {
      addItem('ships', id, ship.name, ship.cost, !ship.cost || hangar.ships.includes(id), hangar.activeShip === id);
    }
    addItem('weapons', '', 'Награды за боссов · без приоритета', 0, true, !hangar.activeWeapon);
    for (const [id, cost] of Object.entries(arsenalPrices)) {
      addItem('weapons', id, weapons[id].name, cost, hangar.weapons.includes(id), hangar.activeWeapon === id);
    }
    for (const [id, perk] of Object.entries(hangarPerks)) {
      const owned = hangar.perks.includes(id);
      addItem('perks', id, perk.label, perk.cost, owned, owned);
    }
    if (focusLabel) (nextFocus ?? document.querySelector('#close-hangar')).focus();
  }
  refresh();
  document.querySelector('#hangar').showModal();
}

function showCombatStatus() {
  if (!weaponStatus.hidden) {
    const heat = Math.round(playerBeam.heat * 100);
    const text = playerBeam.overheated ? `Охлаждение · ${heat}%` : `Нагрев · ${heat}%`;
    if (weaponStatus.textContent !== text) weaponStatus.textContent = text;
  }
  const comboText = combo > 1 ? '×' + combo : '—';
  if (comboDisplay.textContent !== comboText) comboDisplay.textContent = comboText;
  if (gameMode === 'timed') {
    const time = Math.max(0, Math.ceil(300 - runClock));
    const clock = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
    if (timerValue.textContent !== clock) timerValue.textContent = clock;
  }
  const empReady = empCooldown <= 0;
  if (empButton.disabled === empReady) empButton.disabled = !empReady;
  const progress = mission ? missionProgress() : wave.objective === 'survive' ? `${Math.ceil(Math.max(0, objectiveDuration - objectiveTime))} с`
    : wave.objective === 'capture' ? `${Math.floor(Math.min(1, objectiveTime / objectiveDuration) * 100)}%`
    : String(unspawned + enemies.length + Number(bossPending)).padStart(2, '0');
  if (remainingDisplay.textContent !== progress) remainingDisplay.textContent = progress;
  const empText = empReady ? 'Готов' : Math.ceil(empCooldown) + ' с';
  if (empStatus.textContent !== empText) empStatus.textContent = empText;
  const ready = dashCooldown <= 0;
  const status = ready ? 'Готов' : `${(Math.ceil(dashCooldown * 10) / 10).toFixed(1).replace('.', ',')} с`;
  if (dashStatus.textContent !== status) {
    dashStatus.textContent = status;
    dashButton.setAttribute('data-ready', String(ready));
  }
}

function showScores() {
  scoreDisplay.textContent = String(score).padStart(2, '0');
  bestDisplay.textContent = String(best).padStart(2, '0');
  levelDisplay.textContent = String(level).padStart(2, '0');
  shieldDisplay.textContent = String(shield).padStart(2, '0');
  showCombatStatus();
}

function finishLevel() {
  wavesCleared = level;
  playing = false;
  drainPool(enemyShots, enemyShotPool.release);
  mines.length = beams.length = 0;
  stopInput();
  showFlightInterface();
  playSound('clear');
  const bossWave = level % 5 === 0;
  title.textContent = bossWave ? 'Босс повержен' : `Уровень ${level} пройден`;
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

function showRewardOptions(bossWave, previous = []) {
  choices.replaceChildren();
  rerollButton.hidden = true;
  const pool = bossWave ? [...rareUpgrades, ...weaponRewards] : upgrades;
  const current = { ...build, shield };
  const available = shuffled(pool, randomFor('rewards', level, rewardRoll)).filter((upgrade) =>
    (level >= 5 || !upgrade.stat.startsWith('emp')) &&
    (build.ranks.get(upgrade) ?? 0) < upgrade.limit && improvesBuild(upgrade, current) &&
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
    const preferredWeapon = gameMode === 'daily' ? '' : hangar.activeWeapon;
    if (!pick((upgrade) => upgrade.weapon && upgrade.weapon === preferredWeapon)) {
      pick((upgrade) => upgrade.weapon);
    }
    pick((upgrade) => bossMechanics.includes(upgrade));
  } else if (level === 1) pick((upgrade) => starterUpgrades.includes(upgrade));
  else pick((upgrade) => !defensiveStats.has(upgrade.stat));
  pick((upgrade) => defensiveStats.has(upgrade.stat));
  while (options.length < 3 && pick((upgrade) => !upgrade.weapon)) {
    // Fill remaining slots from the same pool without repeats.
  }
  for (const upgrade of options) {
    const { name, description, stat, cost, comparison, apply, limit } = upgrade;
    const rank = build.ranks.get(upgrade) ?? 0;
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
      if (playing || runEnded || !Array.from(choices.children).includes(button)) return;
      const { shield: nextShield, ...nextBuild } = next;
      shield = nextShield;
      build = nextBuild;
      build.ranks.set(upgrade, rank + 1);
      showSectorChoices();
    });
    choices.append(button);
  }
  overlay.scrollTop = 0;
  if (!options.length) {
    showSectorChoices();
    return;
  }
  rerollButton.hidden = rerolls <= 0 || available.length === 0;
  choices.firstElementChild.focus({ preventScroll: true });
}

function rerollRewards() {
  if (playing || runEnded || rerollButton.hidden || rerolls <= 0) return;
  rerolls--;
  rewardRoll++;
  const previous = Array.from(choices.children, (button) => button.firstElementChild.textContent);
  showRewardOptions(level % 5 === 0, previous);
}

function showSectorChoices() {
  rerollButton.hidden = true;
  choices.classList.remove('rare');
  choices.replaceChildren();
  title.textContent = 'Следующий сектор';
  updateBuildPanel(document.querySelector('#reward-stats'));
  message.textContent = 'Выбери следующий сектор';
  for (const map of sectorChoices(sectorHistory, randomFor('route', level))) {
    const button = document.createElement('button');
    const label = document.createElement('strong');
    const details = document.createElement('span');
    label.textContent = map.label;
    details.textContent = map.reward ? `Сложность: ${map.difficulty} · Щит +${map.reward}` : `Сложность: ${map.difficulty}`;
    const condition = conditionFor(level + 1, map);
    const special = missionFor(level + 1, map);
    if (special) details.textContent += ' · ' + special.label;
    if (condition) details.textContent += ' · ' + condition.label + '. ' + condition.detail;
    button.type = 'button';
    button.append(label, details);
    button.addEventListener('click', () => {
      if (playing) return;
      level++;
      startLevel(map);
    });
    choices.append(button);
  }
  choices.firstElementChild.focus({ preventScroll: true });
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
  interruptAction = action;
  const confirming = action !== 'pause';
  interruptTitle.textContent = action === 'restart' ? 'Начать заново?' : action === 'leave' ? 'Завершить забег?' : 'Пауза';
  restartWarning.hidden = !confirming;
  restartWarning.textContent = action === 'leave' ? 'Кредиты за этот забег будут начислены.' : 'Текущий забег будет сброшен.';
  resumeButton.textContent = confirming ? 'Отмена' : 'Продолжить';
  restartButton.hidden = action !== 'restart';
  document.querySelector('#settings-pause').hidden = confirming;
  document.querySelector('#leave-run').hidden = confirming;
  document.querySelector('#confirm-leave').hidden = action !== 'leave';
  pauseBuild.hidden = confirming || !build;
  if (!pauseBuild.hidden) updateBuildPanel(document.querySelector('#pause-stats'));
  if (!interrupt.open) interrupt.showModal();
  resumeButton.focus();
}

function closeInterrupt() {
  interruptAction = 'pause';
  interrupt.close();
  previousFrame = performance.now();
  if (playing) canvas.focus({ preventScroll: true });
}

function dismissInterrupt() {
  if (interruptAction !== 'pause' && returnToPause) showInterrupt();
  else closeInterrupt();
}


function dailyResultText() {
  if (gameMode !== 'daily') return '';
  const ranks = Array.from(build.ranks, ([upgrade, rank]) => upgrade.name + (rank > 1 ? ' ×' + rank : ''));
  return [
    'Сектор 09 · Ежедневный забег · ' + runSeed + ' UTC',
    'Уровень ' + level + ' · Сбито дронов ' + score,
    'Сборка: ' + startedShip + ' · ' + weapons[build.weapon].name,
    ...(ranks.length ? ['Улучшения: ' + ranks.join(', ')] : [])
  ].join('\n');
}

async function copyDailyResult() {
  if (!resultText || copyResultButton.hidden) return;
  try {
    await navigator.clipboard.writeText(resultText);
    copyResultButton.textContent = 'Результат скопирован';
  } catch {
    window.prompt('Скопируйте результат ежедневного забега', resultText);
  }
}
