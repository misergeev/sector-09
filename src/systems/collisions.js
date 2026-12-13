/**
 * @param {{x:number, y:number, radius:number}} projectile
 * @param {{radius:number}} target
 * @param {number} x
 * @param {number} y
 * @param {number} dx
 * @param {number} dy
 * @returns {number} First contact in [0, 1], or Infinity for a miss.
 */
function projectileIntersection(projectile, target, x, y, dx, dy) {
  const offsetX = projectile.x - x;
  const offsetY = projectile.y - y;
  const radius = projectile.radius + target.radius;
  const distance = offsetX ** 2 + offsetY ** 2 - radius ** 2;
  if (distance <= 0) return 0;
  const approach = offsetX * dx + offsetY * dy;
  if (approach >= 0) return Infinity;
  const speedSquared = dx ** 2 + dy ** 2;
  const discriminant = approach ** 2 - speedSquared * distance;
  if (discriminant < 0) return Infinity;
  const time = distance / (-approach + Math.sqrt(discriminant));
  return time <= 1 ? time : Infinity;
}

// Fraction of the segment travelled before entering the first wall.
/**
 * @param {Array<{x:number, y:number, width:number, height:number}>} walls
 * @param {number} x
 * @param {number} y
 * @param {number} dx
 * @param {number} dy
 */
function wallIntersection(walls, x, y, dx, dy, padding = 0) {
  let first = Infinity;
  for (const wall of walls) {
    const left = wall.x - padding;
    const right = wall.x + wall.width + padding;
    const top = wall.y - padding;
    const bottom = wall.y + wall.height + padding;
    let enter = 0;
    let exit = 1;
    if (dx === 0) {
      if (x < left || x > right) continue;
    } else {
      const x1 = (left - x) / dx;
      const x2 = (right - x) / dx;
      enter = Math.max(enter, Math.min(x1, x2));
      exit = Math.min(exit, Math.max(x1, x2));
    }
    if (dy === 0) {
      if (y < top || y > bottom) continue;
    } else {
      const y1 = (top - y) / dy;
      const y2 = (bottom - y) / dy;
      enter = Math.max(enter, Math.min(y1, y2));
      exit = Math.min(exit, Math.max(y1, y2));
    }
    if (enter <= exit) first = Math.min(first, enter);
    if (first === 0) break;
  }
  return first;
}

export { projectileIntersection, wallIntersection };
