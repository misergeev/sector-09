import { state } from '../state.js';
import { title, message, choices, resultActions, rewardBuild, overlay, rerollButton } from '../dom.js';
import { updateBuildPanel } from './build-panel.js';
import { rareUpgrades, weaponRewards, upgrades, improvesBuild, bossMechanics, starterUpgrades, defensiveStats, upgradeStats, upgradeNumber, upgradeDelta } from '../upgrades.js';
import { shuffled, randomFor } from '../core/random.js';
import { belowLimit } from '../rules.js';
import { canOfferWeapon } from '../progression.js';
import { sectorChoices } from '../maps.js';
import { conditionFor, missionFor } from '../objectives.js';
import { startLevel } from '../systems/start-level.js';

function showLevelRewards() {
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

export { showLevelRewards, bindChoiceGuard, rerollRewards };
