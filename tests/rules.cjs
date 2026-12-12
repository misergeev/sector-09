const assert = require('node:assert/strict');
const run = require('./harness.cjs')();
assert.ok(run('upgrades.every(u => belowLimit(u,new Map()) && (!Number.isFinite(u.limit) || !belowLimit(u,new Map([[u,u.limit]]))))'));
assert.ok(run(`(() => {
  modeSelect.value='daily';
  const original=Math.random;
  Math.random=()=>{throw Error('Unseeded gameplay')};
  try {
    settings.sound=settings.effects=false;
    startRound();
    arrival=null;
    for(let i=0;i<420;i++) update(1/120);
    finishLevel();
    return choices.children.some(button => upgrades.some(u =>
      isSignatureUpgrade(u) && u.name===button.firstElementChild.textContent));
  } finally { Math.random=original; }
})()`));
for (const [wave,cap] of [[3,6],[4,9]]) {
  const simulate = require('./harness.cjs')();
  simulate('startRound(); level='+wave+'; startLevel(); nextSpawn=0; enemies.length='+cap);
  const queued = simulate('unspawned');
  simulate('stepSpawns(1)');
  assert.equal(simulate('unspawned'),queued);
  assert.equal(simulate('enemies.length'),cap);
  simulate('enemies.length=0; stepSpawns(1)');
  assert.equal(simulate('enemies.length'),1);
  if (wave === 4) assert.equal(simulate('unspawned'),queued-1);
}
console.log('Rules OK');
