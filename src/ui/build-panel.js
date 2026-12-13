import { state } from '../state.js';
import { upgradeStats, upgradeNumber } from '../upgrades.js';
import { weapons } from '../weapons.js';

function updateBuildPanel(panel) {
  if (!state.player.build) return;
  const data = { ...state.player.build, shield: state.player.shield };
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
  ranks.textContent = state.player.build.ranks.size ? Array.from(state.player.build.ranks, ([upgrade, rank]) => `${upgrade.name} ×${rank}`).join(', ')
    : 'Улучшений пока нет';
  panel.append(list, ranks);
}

export { updateBuildPanel };
