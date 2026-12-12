const assert = require('node:assert/strict');
const run = require('./harness.cjs')();

async function check() {
  const controls = {};
  const element = () => ({
    addEventListener(type, handler) { this[type] = handler; },
    click() {}
  });
  document.querySelector = id => controls[id] ??= element();
  document.createElement = element;
  let exported, reloads = 0;
  globalThis.Blob = class { constructor(parts) { exported = parts.join(''); } };
  globalThis.URL = { createObjectURL: () => 'blob:test' };
  globalThis.setTimeout = () => {};
  globalThis.confirm = () => true;
  globalThis.location = { reload() { reloads++; } };
  bindBackups();
  state.hangar.credits = 89;
  state.settings.patterns = true;
  state.run.best = 35;
  writeSave('sector-09-board', {day:'test',rows:[{score:11,level:2}]});
  controls['#export-save'].click();
  const file = controls['#save-file'];
  const load = async text => {
    file.files = [{size:text.length, text:async () => text}];
    await file.change();
  };
  await load('{"version":1}');
  if (reloads || !controls['#save-status'].textContent) return false;
  localStorage.setItem('sector-09-best','0');
  localStorage.setItem('sector-09-board','{}');
  await load(exported);
  if (reloads !== 1 || loadHangar().credits !== 89 || !loadSettings().patterns ||
      localStorage.getItem('sector-09-best') !== '35' ||
      readSave('sector-09-board').rows[0].score !== 11) return false;
  const previous = localStorage.setItem;
  let fail = true;
  localStorage.setItem = (key,value) => {
    if (fail && key === 'sector-09-best') { fail = false; throw Error('quota'); }
    previous(key,value);
  };
  const data = JSON.parse(exported);
  data.hangar.credits = 0;
  await load(JSON.stringify(data));
  if (reloads !== 1 || loadHangar().credits !== 89) return false;

  let filled = false;
  ctx.fill = () => { filled = true; };
  if (!drawShipSprite('player',60,ctx,null,null) || !filled) return false;
  globalThis.Image = class { set src(path) { this.onerror(); } };
  loadGameArt();
  return controls['#art-error'].hidden === false;
}

run('('+check+')()').then(result => {
  assert.ok(result);
  console.log('Backup, rollback and missing atlas OK');
}).catch(error => { console.error(error); process.exitCode = 1; });
