import { state } from '../state.js';
import { ships } from '../content/hangar.js';

function runLoadout(mode) {
  if (mode === 'lab' && state.run.labConfig) return { ship: ships[state.run.labConfig.ship], weapon: state.run.labConfig.weapon };
  if (mode === 'daily') return { ship: ships.scout, weapon: ships.scout.weapon };
  const ship = ships[state.hangar.activeShip];
  return { ship, weapon: ship.weapon };
}

export { runLoadout };
