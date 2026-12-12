import assert from 'node:assert/strict';
import { canEnterFlight, readCampaign, runCredits, waveSize, belowLimit } from '../src/rules.js';

assert.equal(canEnterFlight(26, [1,2]), false);
assert.equal(canEnterFlight(26, [1,2,3]), true);
assert.equal(canEnterFlight(4, [1,3]), true);
assert.equal(canEnterFlight(31, []), false);
assert.deepEqual(readCampaign([8,3,1,1,4,26]), [1,3,4]);
assert.deepEqual(readCampaign(null), []);
assert.deepEqual([1,2,16,32].map(waveSize), [12,24,108,132]);
assert.equal(runCredits(0,0), 0);
assert.equal(runCredits(4,0), 6);
assert.equal(runCredits(25,4), 15);
const upgrade = {limit:2};
assert.ok(belowLimit(upgrade,new Map([[upgrade,1]])));
assert.ok(!belowLimit(upgrade,new Map([[upgrade,2]])));
console.log('Pure rules OK');

// No DOM or mutable collections from an earlier session should be required.
import { createState } from '../src/state.js';
const options = { width:1440, height:810, firstSector:{cover:[]}, openingWave:{roster:[]}, now:0 };
const a = createState(options);
const b = createState(options);
a.player.dashTargets.add(1);
a.input.keys.add('KeyW');
a.run.enemies.push({});
a.player.beam.heat = 1;
a.runtime.playingNotes.add({});
assert.equal(b.player.dashTargets.size,0);
assert.equal(b.input.keys.size,0);
assert.equal(b.run.enemies.length,0);
assert.equal(b.player.beam.heat,0);
assert.equal(b.runtime.playingNotes.size,0);
