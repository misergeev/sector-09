import { bossVariants, motherShip, spawnBoss, enterDrone } from '../enemies.js';
import { state } from '../state.js';
import { height } from '../dom.js';
import { clearPoint } from '../content/sectors.js';

const labBosses = [...bossVariants, motherShip];

function spawnLabTargets() {
  const id = state.run.labConfig.target;
  if (id === 'none') return;
  if (id.startsWith('boss')) return spawnBoss(labBosses[Number(id.slice(4))]);
  if (id !== 'static') {
    for (let i = 0; i < 4; i++) enterDrone(id, i, .3 + .1 * i, i % 2 ? 1 : -1);
    return;
  }
  const center = state.run.activeSector.spawnPoints.player;
  for (let i = 0; i < 5 && state.run.enemies.length < 5; i++) {
    if (state.run.enemies.some(e => e.labSlot === i)) continue;
    for (let j = 0; j < 32; j++) {
      const a = (i - 2) * .32 - Math.PI / 2 + j * .51;
      const x = center.x + Math.cos(a) * 186, y = center.y + Math.sin(a) * 186;
      if (y < 30 || y > height - 30 || !clearPoint({ x, y }, state.run.cover, 24) ||
          state.run.enemies.some(e => Math.hypot(e.x - x, e.y - y) < 48) || Math.hypot(state.player.x - x, state.player.y - y) < 55) continue;
      const target = enterDrone('armored', 0, .5, 1);
      state.run.portals.pop();
      Object.assign(target, { x, y, angle: a + Math.PI, entryTimer: 0, stationary: true, labSlot: i });
      break;
    }
  }
}

function stepLab(dt) {
  if (state.run.enemies.length >= (state.run.labConfig.target === 'static' ? 5 : 1)) state.run.nextSpawn = .75;
  else if (state.run.labConfig.target !== 'none' && (state.run.nextSpawn -= dt) <= 0) {
    spawnLabTargets();
    state.run.nextSpawn = .75;
  }
  if (state.run.labBurst > 0) {
    state.run.labBurst = Math.max(0, state.run.labBurst - dt);
    if (state.run.enemies.length) state.player.angle = Math.atan2(state.run.enemies[0].y - state.player.y, state.run.enemies[0].x - state.player.x);
  }
}

export { stepLab, labBosses, spawnLabTargets };
