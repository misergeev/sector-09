import { bindChoiceGuard, rerollRewards } from './ui/rewards.js';
import { rerollButton } from './dom.js';
import { bindBackups } from './ui/backups.js';

function bindInterface() {
  bindChoiceGuard();
  rerollButton.addEventListener('click', rerollRewards);
  bindBackups();
}

export { bindInterface };
