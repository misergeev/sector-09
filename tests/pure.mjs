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

import { activateDash, playerMotion } from '../src/systems/movement.js';
import { applyPlayerHit } from '../src/systems/damage.js';
import { projectileIntersection, wallIntersection } from '../src/systems/collisions.js';

import { parseBackup } from '../src/services/backups.js';
import { createBuild } from '../src/core/build.js';

assert.throws(() => parseBackup('{"version":1}'));
const stats = {speed: 100, dashRange: 1, dash: 2, phase: 0.4};
const { player, run } = createState(options);
player.build = createBuild(stats, 'pulse');
assert.notEqual(player.build.ranks, createBuild(stats, 'pulse').ranks);
player.ship = { hull: 'phantom' };
player.stats = { ghost: 0.5, shield: 2, reviveShield: 1, reviveTime: 1.5 };
assert.ok(activateDash(player, {x: 1, y: 0}, 0.125));
assert.equal(player.invulnerable, 0.625);
assert.equal(activateDash(player, {x: 0, y: 1}, 0.125), false);
// The part of the frame after the dash uses normal movement.
assert.deepEqual(playerMotion(player, {x: 0, y: 1}, {speed: 1, dx: 1, dy: 0}, 0.25, 800),
  {moveX: 101, moveY: 12.5, dashStep: 0.125});

player.shield = 1;
run.combo = 3;
assert.equal(applyPlayerHit(player, run), 'hit');
assert.equal(run.combo, 0);
player.revivalReady = true;
assert.equal(applyPlayerHit(player, run), 'revived');
assert.equal(player.invulnerable, 1.5);
assert.equal(player.revivalReady, false);
player.shield = 0;
run.gameMode = 'lab';
assert.equal(applyPlayerHit(player, run), 'hit');
assert.equal(player.shield, 2);
player.shield = 0;
run.gameMode = 'endless';
assert.equal(applyPlayerHit(player, run), 'destroyed');
assert.ok(player.playerDestroyed);

const walls = [{x: 5, y: 1, width: 3, height: 2}];
assert.equal(wallIntersection(walls, 0, 0, 10, 0), Infinity);
assert.equal(wallIntersection(walls, 0, 0, 10, 0, 1), 0.4);
assert.equal(projectileIntersection({x: 0, y: 2, radius: 1}, {radius: 1}, 5, 0, 10, 0), 0.5);
console.log('Pure rules and combat OK');
