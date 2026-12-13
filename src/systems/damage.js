/**
 * @typedef {{shield:number, revivalReady:boolean, invulnerable:number,
 *   playerDestroyed:boolean, ship:{hull:string}, build:{phase:number},
 *   stats:{shield:number, reviveShield:number, reviveTime:number}}} DamageTarget
 */

/**
 * @param {DamageTarget} player
 * @param {{gameMode:string, combo:number, comboTime:number}} run
 * @returns {'revived' | 'destroyed' | 'hit'}
 */
function applyPlayerHit(player, run) {
  const revive = player.shield === 0 && player.revivalReady;
  if (revive) {
    player.revivalReady = false;
    player.shield = player.stats.reviveShield;
  } else if (player.shield === 0 && run.gameMode === 'lab') {
    player.shield = Math.max(1, player.stats.shield);
    player.revivalReady = player.ship.hull === 'phoenix';
  } else if (player.shield === 0) {
    player.playerDestroyed = true;
    return 'destroyed';
  } else {
    player.shield--;
  }
  run.combo = run.comboTime = 0;
  player.invulnerable = revive ? Math.max(player.build.phase, player.stats.reviveTime) : player.build.phase;
  return revive ? 'revived' : 'hit';
}

export { applyPlayerHit };
