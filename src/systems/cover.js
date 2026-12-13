import { wallIntersection } from './collisions.js';
import { state } from '../state.js';

function coverIntersection(x, y, dx, dy, padding = 0) {
  return wallIntersection(state.run.cover, x, y, dx, dy, padding);
}

export { coverIntersection };
