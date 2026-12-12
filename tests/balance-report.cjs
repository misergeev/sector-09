const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const groups = ['density', 'cards'].map(name =>
  fs.readFileSync(path.join(__dirname, name + '.jsonl'), 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line))
);
assert.equal(groups[0].length, groups[1].length);
assert.equal(groups[0].length, 12);

function summary(runs, wave) {
  const rows = runs.map(run => run[wave-1]).filter(Boolean);
  if (!rows.length) return ['—','—','—'];
  assert.ok(rows.every(row => row[0] === wave));
  const cleared = rows.filter(row => row[5] === 'clear').length;
  const mean = rows.reduce((sum,row) => sum + row[1],0) / rows.length;
  return [cleared + '/' + rows.length, mean.toFixed(1).replace('.',','), Math.max(...rows.map(row => row[2]))];
}

const table = [
  '| Волна | Прошли без карт | Время, с | Пик | Прошли с картами | Время, с | Пик |',
  '|---|---|---|---|---|---|---|'
];
const last = Math.max(...groups.flat().map(run => run.length));
for (let wave = 1; wave <= last; wave++) {
  table.push('| ' + [wave, ...groups.flatMap(group => summary(group,wave))].join(' | ') + ' |');
}
const file = path.join(__dirname,'../README.md');
const original = fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
const region = /<!-- balance -->[\s\S]*?<!-- end balance -->/;
assert.match(original,region);
const expected = original.replace(region, ['<!-- balance -->',...table,'<!-- end balance -->'].join('\n'));
if (process.argv.includes('--write')) fs.writeFileSync(file,expected);
else assert.ok(original === expected, 'Run node tests/balance-report.cjs --write');
console.log('Balance table OK');
