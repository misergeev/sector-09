/**
 * @typedef {{x: number, y: number}} Vector2
 * @typedef {Pick<ReturnType<typeof import('../core/build.js').createBuild>, 'speed' | 'waveSpeed' | 'dashRange' | 'dashCooldown'>} MotionBuild
 * @typedef {{angle: number, build: MotionBuild, dashDirection: Vector2 | undefined,
 *   dashTargets: Set<unknown>, dashTime: number, dashCooldown: number,
 *   invulnerable: number, ship: {hull: string}, stats: {ghost: number}}} MovingPlayer
 */

/**
 * @param {MovingPlayer} player
 * @param {Vector2} direction
 * @param {number} dashDuration
 */
function activateDash(player, direction, dashDuration) {
  if (player.dashCooldown > 0) return false;
  const { x, y } = direction;
  const angle = x || y ? Math.atan2(y, x) : player.angle;
  player.dashDirection = { x: Math.cos(angle), y: Math.sin(angle) };
  player.dashTargets.clear();
  player.dashTime = dashDuration;
  player.dashCooldown = player.build.dashCooldown;
  player.invulnerable = Math.max(player.invulnerable, dashDuration + (player.ship.hull === 'phantom' ? player.stats.ghost : 0));
  return true;
}

/**
 * @param {MovingPlayer} player
 * @param {Vector2} direction
 * @param {{speed: number, dx: number, dy: number}} terrain
 * @param {number} dt Seconds elapsed in this simulation step.
 * @param {number} dashSpeed
 */
function playerMotion(player, { x: dx, y: dy }, terrain, dt, dashSpeed) {
  const step = terrain.speed * player.build.speed * player.build.waveSpeed / Math.max(1, Math.hypot(dx, dy));
  const dashStep = Math.min(player.dashTime, dt);
  const dashDistance = dashSpeed * player.build.dashRange * dashStep;
  const moveX = dx * step * (dt - dashStep) + (player.dashDirection?.x ?? 0) * dashDistance + terrain.dx;
  const moveY = dy * step * (dt - dashStep) + (player.dashDirection?.y ?? 0) * dashDistance + terrain.dy;
  return { moveX, moveY, dashStep };
}

export { activateDash, playerMotion };
