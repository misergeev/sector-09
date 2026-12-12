import { waveSize } from './rules.js';
import { state } from './state.js';
import { sectorRepeatWindow, prepareSector } from './maps.js';
import { modes, dailyRunSeed, ships, randomFor, unlockAchievement, writeSave, earnRunCredits, timedAchievementWaves } from './progression.js';
import { invalidateCoverNavigation } from './enemies.js';
import { flightInfo, configureSortie } from './campaign.js';
import { shipStats } from './ship-tree.js';
import { startLab, leaveLab } from './lab.js';
import { conditionFor, missionFor, prepareMission, missionTypes } from './objectives.js';
import { weapons, resetPlayerBeam, drainPool, releaseBullet, particlePool, enemyShotPool } from './weapons.js';
import { beginArrival } from './cinematics.js';
import { stopRadio } from './radio.js';
import { playWaveChord, enableAudio } from './audio.js';
import { showScores, recordDaily } from './ui.js';
import { canvas, welcome, hud, overlay, startButton, playAgainButton, dailyBoard, rerollButton, resultActions, modeSelect, weaponStatus, runTimer, empMeter, rewardBuild, waveTypeDisplay, arenaLayoutDisplay, weaponName, objectiveLabel, title, message, choices } from './dom.js';
import { maxShield, openingWave, wavePatterns } from './config.js';
import { stopInput, showFlightInterface } from './controls.js';
import { updateMenu } from './menu.js';
import { arenaLayouts } from './registry.js';

function startRound() {
  state.run.level = 1;
  state.run.wavesCleared = 0;
  state.run.sectorHistory.length = 0;
  state.run.gameMode = Object.hasOwn(modes, modeSelect.value) ? modeSelect.value : 'endless';
  if (state.run.gameMode === 'campaign') state.run.level = 1 + flightInfo().index * 2;
  state.run.runSeed = state.run.gameMode === 'daily' ? dailyRunSeed() : null;
  const { ship, weapon } = runLoadout(state.run.gameMode);
  state.run.runClock = 0;
  state.run.runStartCredits = state.hangar.credits;
  state.run.runEnded = false;
  runTimer.hidden = state.run.gameMode !== 'timed';
  state.run.score = 0;
  state.run.startedShip = ship.name;
  state.player.ship = ship;
  const stats = shipStats(ship, state.run.gameMode === 'daily');
  state.player.stats = stats;
  state.player.revivalReady = ship.hull === 'phoenix';
  document.querySelector('#ability-row').hidden = !ship.ability;
  document.querySelector('#ability-name').textContent = ship.ability ?? '';
  state.run.rerolls = Number(state.run.gameMode !== 'daily' && state.hangar.perks.includes('reroll'));
  state.player.shield = stats.shield;
  state.player.build = {
    speed: stats.speed, cooldown: 0.14, bulletSpeed: stats.bulletSpeed, bulletRadius: 3,
    radius: 15, pierce: stats.pierce, spread: 0, damage: 1, rear: false, side: false,
    slow: 1, shieldPerLevel: stats.shieldPerLevel, blast: 0,
    recharge: false, phase: stats.phase, killsSinceCharge: 0, ranks: new Map(),
    nextWaveSpeed: 1, waveSpeed: 1,
    dashCooldown: stats.dash, dashRange: stats.dashRange, dashDamage: stats.dashDamage, dashBlast: false, dashRing: false, weapon,
    empRadius: 205, empRecharge: 15, empStun: 2, empDamage: 0,
    poisonPools: false, reflect: false,
    bounces: 0, fireTrail: false, blastArc: false, poison: false, statusDuration: stats.statusDuration
  };
  hud.open = false;
  if (state.run.gameMode === 'lab') return startLab();
  startLevel(state.run.gameMode === 'campaign' ? flightInfo().layout : undefined);
}

function runLoadout(mode) {
  if (mode === 'lab' && state.run.labConfig) return { ship: ships[state.run.labConfig.ship], weapon: state.run.labConfig.weapon };
  if (mode === 'daily') return { ship: ships.scout, weapon: ships.scout.weapon };
  const ship = ships[state.hangar.activeShip];
  return { ship, weapon: ship.weapon };
}


function startLevel(layout = arenaLayouts[(state.run.level - 1) % arenaLayouts.length]) {
  state.run.activeSector = layout;
  state.run.sectorCondition = conditionFor(state.run.level, layout);
  state.run.mission = null;
  state.run.rewardRoll = 0;
  rerollButton.hidden = true;
  state.run.sectorHistory.push(layout);
  if (state.run.sectorHistory.length > sectorRepeatWindow) state.run.sectorHistory.shift();
  state.run.spawnRandom = randomFor('spawn', state.run.level);
  state.run.spawnMixRandom = randomFor('roster', state.run.level);
  state.run.behaviorRandom = randomFor('behavior', state.run.level);
  state.run.sectorState = prepareSector(layout, randomFor('cover', state.run.level, layout.label));
  state.run.cover = state.run.sectorState.walls;
  invalidateCoverNavigation();
  arenaLayoutDisplay.textContent = state.run.sectorCondition ? layout.label + ' · ' + state.run.sectorCondition.label : layout.label;
  weaponName.textContent = weapons[state.player.build.weapon].name;
  resetPlayerBeam();
  weaponStatus.hidden = state.player.build.weapon !== 'beam';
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
  objectiveLabel.textContent = state.run.mission ? missionTypes.find(type => type.id === state.run.mission.id).hud : state.run.wave.objective === 'survive' ? 'Выжить' : state.run.wave.objective === 'capture' ? 'Захват' : 'Цели';
  waveTypeDisplay.textContent = state.run.wave.label;
  state.run.spawned = 0;
  state.player.build.waveSpeed = state.player.build.nextWaveSpeed;
  state.player.build.nextWaveSpeed = 1;
  state.player.shield = Math.min(maxShield, Math.max(1, state.player.shield) + state.player.build.shieldPerLevel + layout.reward +
    Number((state.run.level === 1 || state.run.gameMode === 'campaign') && state.run.gameMode !== 'daily' && state.hangar.perks.includes('shield')));
  state.run.nextSpawn = state.run.level === 1 && !['campaign','lab'].includes(state.run.gameMode) ? 2 : 0.4;
  state.run.combo = state.run.comboTime = state.player.empCooldown = 0;
  empMeter.hidden = (state.run.level <= 5 && state.run.gameMode !== 'lab');
  if (state.run.level >= 10) unlockAchievement('sector10');
  state.run.playing = true;
  beginArrival();
  stopRadio();
  state.runtime.musicStep = 0;
  if (state.run.level > 1 && state.run.gameMode !== 'campaign') playWaveChord();
  showFlightInterface();
  welcome.hidden = true;
  overlay.hidden = true;
  resultActions.hidden = true;
  rewardBuild.hidden = true;
  rewardBuild.open = false;
  state.input.keyboardAngle = null;
  choices.hidden = true;
  choices.replaceChildren();
  overlay.classList.remove('upgrade-panel');
  overlay.setAttribute('data-loss', 'false');
  document.querySelector('#result-stats').hidden = true;
  showScores();
  canvas.focus({ preventScroll: true });
}

function endRound(timed = false, left = false, failure = '', victory = false) {
  if (state.run.runEnded) return;
  if (state.run.gameMode === 'lab') return leaveLab();
  state.run.runEnded = true;
  if (state.run.gameMode === 'campaign') writeSave('sector-09-hangar', state.hangar);
  else earnRunCredits();
  if (timed && state.run.wavesCleared >= timedAchievementWaves) unlockAchievement('timed');
  rerollButton.hidden = true;
  dailyBoard.hidden = state.run.gameMode !== 'daily';
  if (!dailyBoard.hidden) recordDaily();
  state.run.playing = false;
  stopInput();
  showFlightInterface();
  const campaign = state.run.gameMode === 'campaign';
  const back = document.querySelector('#back-galaxy');
  back.hidden = !campaign;
  playAgainButton.textContent = campaign ? 'Повторить' : 'Играть снова';
  playAgainButton.classList.toggle('secondary', campaign && victory);
  title.textContent = victory ? (state.run.sortie === 25 ? 'Кампания завершена' : 'Миссия выполнена') :
    timed ? 'Время вышло' : left ? 'Забег завершён' : 'Сектор потерян';
  message.textContent = failure;
  overlay.setAttribute('data-loss', String(!timed && !left && !victory));
  document.querySelector('#result-level').textContent = campaign ? state.run.sortie : state.run.level;
  document.querySelector('#result-score').textContent = state.run.score;
  document.querySelector('#result-best').textContent = state.run.best;
  document.querySelector('#result-credits').textContent = '+' + (state.hangar.credits - state.run.runStartCredits);
  document.querySelector('#result-stats').hidden = false;
  resultActions.hidden = false;
  overlay.hidden = false;
  (victory ? back : playAgainButton).focus();
}

function showWelcome() {
  overlay.hidden = true;
  welcome.hidden = false;
  welcome.scrollTop = 0;
  updateMenu();
  startButton.focus();
}

function playFromMenu() {
  enableAudio();
  startRound();
}

export { endRound, playFromMenu, runLoadout, showWelcome, startLevel, startRound };
