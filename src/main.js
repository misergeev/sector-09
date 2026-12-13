import { prepareLights } from './sector-architecture.js';
import { prepareGroups } from './render.js';
import { preparePaint } from './campaign.js';
import { prepareLab } from './lab.js';
import { prepareRewards } from './upgrades.js';
import { prepareRegistry, arenaLayouts } from './registry.js';
import { makeArenaLayouts } from './maps.js';
import { height, width } from './dom.js';
import { wallThickness, openingWave } from './config.js';
import { makeEnemyRegistry } from './enemies.js';
import { state, createState } from './state.js';
import { loadSettings, loadBest } from './services/saves.js';
import { loadHangar } from './services/hangar.js';
import { bindInterface } from './ui.js';
import { bindMenu, syncFullscreenButton } from './menu.js';
import { bindControls, resizeArena } from './controls.js';
import { loadGameArt } from './rendering/loading.js';
import { paintOrbit } from './art.js';
import { updateMenu } from './ui/menu-view.js';
import { showScores } from './ui/hud.js';
import { frame } from './core/loop.js';

prepareLights();
prepareGroups();
preparePaint();
prepareLab();
prepareRewards();

prepareRegistry(makeArenaLayouts(height, wallThickness), makeEnemyRegistry());
Object.assign(state, createState({
  width, height, firstSector: arenaLayouts[0], openingWave,
  settings: loadSettings(), hangar: loadHangar(), now: performance.now(),
  indicators: { move: document.querySelector('#move-stick'), aim: document.querySelector('#aim-stick') }
}));
state.run.best = loadBest();

bindInterface();
bindMenu();
bindControls();

resizeArena();
loadGameArt();
paintOrbit(document.querySelector('#orbit'));
syncFullscreenButton();
updateMenu();
showScores();
requestAnimationFrame(frame);
