/**
 * @param {{speed:number, bulletSpeed:number, pierce:number, shieldPerLevel:number,
 *   phase:number, dash:number, dashRange:number, dashDamage:number, statusDuration:number}} stats
 * @param {string} weapon
 */
function createBuild(stats, weapon) {
  return {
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
}

export { createBuild };
