const assert = require('node:assert/strict');
const game = require('./harness.cjs');

for (let sortie = 26; sortie <= 30; sortie++) {
  const run = game();
  run(`
    settings.effects = settings.sound = false;
    modeSelect.value = 'campaign';
    hangar.completed = Array.from({length:25}, (_,i) => i+1);
    state.run.sortie = ${sortie};
    startRound();
    const task = state.run.mission;
    const visit = i => { player.x = task.nodes[i].x; player.y = task.nodes[i].y; stepObjective(0,false); };
    const kill = () => defeatEnemy({type:'standard',x:600,y:300,radius:14});
  `);
  assert.ok(run('task.secret && task.nodes.length === 3'));
  switch (sortie) {
    case 26:
      run('visit(0); player.x += 70; stepObjective(11,false)');
      assert.equal(run('task.progress'),0);
      run('visit(0); visit(1); visit(0)');
      break;
    case 27:
      run('kill(); kill(); kill(); stepObjective(0,false)');
      assert.equal(run('task.progress'),3);
      run('kill(); stepObjective(0,false)');
      break;
    case 28:
      run('visit(2); visit(2); visit(1)');
      assert.equal(run('task.progress'),0);
      run('task.code.forEach(visit)');
      break;
    case 29:
      run('stepObjective(13,false); takeHit(); stepObjective(1,false)');
      assert.equal(run('task.seconds'),1);
      run('stepObjective(13,false)');
      break;
    case 30:
      run('kill()');
      assert.equal(run('task.progress'),0);
      run('visit(0); for(let i=0;i<5;i++) kill(); stepObjective(0,false)');
      break;
  }
  assert.ok(run('runEnded && loadHangar().completed.includes(sortie)'), 'Sortie '+sortie);
}
console.log('Secret missions OK');
