function createPool(create, capacity) {
  const free = [];
  return {
    acquire() { return free.pop() ?? create(); },
    release(value) {
      if (free.length < capacity) free.push(value);
    }
  };
}

const bulletPool = createPool(() => ({ hitEnemies: new Set(), trail: new Float32Array(24) }), 512);
const enemyShotPool = createPool(() => ({}), 512);
const particlePool = createPool(() => ({}), 768);

function releaseBullet(bullet) {
  bullet.hitEnemies.clear();
  bulletPool.release(bullet);
}

function drainPool(list, release) {
  for (const value of list) release(value);
  list.length = 0;
}

export { enemyShotPool, particlePool, releaseBullet, drainPool, bulletPool };
