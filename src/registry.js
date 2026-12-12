import { makeArenaLayouts } from './maps.js';
import { makeEnemyRegistry } from './enemies.js';
import { wallThickness } from './config.js';
import { height } from './dom.js';

let arenaLayouts, droneTypes;

function prepareRegistry() {
  arenaLayouts = makeArenaLayouts(height, wallThickness);
  droneTypes = makeEnemyRegistry();
}

export { arenaLayouts, droneTypes, prepareRegistry };
