import { flightInfo } from '../content/flights.js';
import { prepareEncounter } from '../encounters.js';
import { state } from '../state.js';
import { prepareMission, missionTypes, conditionFor, missionFor } from '../objectives.js';
import { arenaLayouts } from '../registry.js';
import { sectorRepeatWindow, prepareSector } from '../maps.js';
import { randomFor } from '../core/random.js';
import { invalidateCoverNavigation } from '../enemies.js';
import { resetPlayerBeam } from '../weapons.js';
import { drainPool, releaseBullet, particlePool, enemyShotPool } from '../core/pools.js';
import { stopInput } from '../core/flight.js';
import { openingWave, wavePatterns } from '../config.js';
import { waveSize, maxShield } from '../rules.js';
import { unlockAchievement } from '../progression.js';
import { beginArrival } from '../core/arrival.js';
import { stopRadio } from '../radio.js';
import { playWaveChord } from '../audio.js';
import { showLevel } from '../ui/level.js';

function configureSortie() {
  const { system, index, slot, name, goal } = flightInfo();
  prepareEncounter(index);
  state.run.bossPending = goal === 'boss';
  state.run.mission = prepareMission(missionTypes.find(type => type.id === goal));
  const objective = state.run.mission?.id ?? (goal === 'capture' || goal === 'survive' ? goal : undefined);
  state.run.wave = { label: name, fleet: system.fleet, roster: system.roster, objective };
  state.run.unspawned = objective ? 0 : (state.run.bossPending ? 5 : 10) + index * 3 + slot;
  state.run.objectiveDuration = (goal === 'capture' ? 8 : 18) + index * 2;
}

function startLevel(layout = arenaLayouts[(state.run.level - 1) % arenaLayouts.length]) {
  state.run.activeSector = layout;
  state.run.sectorCondition = conditionFor(state.run.level, layout);
  state.run.mission = null;
  state.run.rewardRoll = 0;
  state.run.sectorHistory.push(layout);
  if (state.run.sectorHistory.length > sectorRepeatWindow) state.run.sectorHistory.shift();
  state.run.spawnRandom = randomFor('spawn', state.run.level);
  state.run.spawnMixRandom = randomFor('roster', state.run.level);
  state.run.behaviorRandom = randomFor('behavior', state.run.level);
  state.run.sectorState = prepareSector(layout, randomFor('cover', state.run.level, layout.label));
  state.run.cover = state.run.sectorState.walls;
  invalidateCoverNavigation();
  resetPlayerBeam();
  state.player.x = layout.spawnPoints.player.x;
  state.player.y = layout.spawnPoints.player.y;
  state.player.angle = -Math.PI / 2;
  state.input.touchAimAngle = null;
  drainPool(state.run.bullets, releaseBullet);
  drainPool(state.run.particles, particlePool.release);
  state.run.wrecks.length = 0;
  state.player.playerDestroyed = false;
  state.player.nextSmoke = 0;
  drainPool(state.run.enemyShots, enemyShotPool.release);
  state.run.enemies.length = state.run.arcs.length = state.run.firePatches.length = 0;
  state.run.shockwaves.length = state.run.damageLabels.length = state.run.railFlashes.length = state.run.shotFlashes.length = 0;
  state.run.hitStop = state.run.damageFlash = state.run.shakeTime = 0;
  state.run.mines.length = state.run.beams.length = state.run.portals.length = state.run.trails.length = state.run.poisonPools.length = 0;
  state.player.dashTargets.clear();
  stopInput();
  state.player.radius = state.player.build.radius;
  state.player.shotCooldown = state.player.invulnerable = 0;
  state.player.dashTime = state.player.dashCooldown = state.player.trailTimer = state.run.waveTime = state.run.objectiveTime = 0;
  state.run.bossPending = state.run.level % 5 === 0;
  state.run.wave = state.run.level === 1 ? openingWave : wavePatterns[(state.run.level - 1) % wavePatterns.length];
  if (layout.objective && !state.run.bossPending) {
    state.run.wave = { label: 'Захват реактора', objective: layout.objective, roster: ['barrier', 'laser', 'summoner'],
      intervals: [0.45, 0.75, 2.4] };
  }
  const special = state.run.gameMode === 'campaign' ? null : missionFor(state.run.level, layout);
  state.run.mission = prepareMission(special);
  if (state.run.mission) state.run.wave = { ...state.run.wave, label: special.label, objective: state.run.mission.id, laneOffsets: undefined };
  state.run.unspawned = state.run.wave.objective ? 0 : Math.ceil(waveSize(state.run.level) * (state.run.sectorCondition?.density ?? 1));
  state.run.objectiveDuration = state.run.wave.objective === 'capture' ? Math.min(15, 8 + Math.floor(state.run.level / 5))
    : Math.min(44, 22 + Math.floor(state.run.level / 5) * 3);
  if (state.run.gameMode === 'campaign') configureSortie();
  if (state.run.gameMode === 'lab') { state.run.mission = null; state.run.wave = { label: 'Полигон' }; state.run.unspawned = 0; }
  state.run.spawned = 0;
  state.player.build.waveSpeed = state.player.build.nextWaveSpeed;
  state.player.build.nextWaveSpeed = 1;
  state.player.shield = Math.min(maxShield, Math.max(1, state.player.shield) + state.player.build.shieldPerLevel + layout.reward +
    Number((state.run.level === 1 || state.run.gameMode === 'campaign') && state.run.gameMode !== 'daily' && state.hangar.perks.includes('shield')));
  state.run.nextSpawn = state.run.level === 1 && !['campaign','lab'].includes(state.run.gameMode) ? 2 : 0.4;
  state.run.combo = state.run.comboTime = state.player.empCooldown = 0;
  if (state.run.level >= 10) unlockAchievement('sector10');
  state.run.playing = true;
  beginArrival();
  stopRadio();
  state.runtime.musicStep = 0;
  if (state.run.level > 1 && state.run.gameMode !== 'campaign') playWaveChord();
  state.input.keyboardAngle = null;
  showLevel(layout);
}

export { configureSortie, startLevel };
