'use strict';

const assert = require('assert').strict;
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const gamePath = path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(gamePath, 'utf8');
const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/);
assert(inlineScript, 'В index.html не найден игровой скрипт');
const gameScript = new vm.Script(inlineScript[1], { filename: gamePath });

const noop = () => {};
const drawing = new Proxy({ createRadialGradient: () => ({ addColorStop: noop }) }, {
  get: (context, property) => context[property] ?? noop
});

function createElement() {
  return {
    width: 1440,
    height: 810,
    getContext: () => drawing,
    addEventListener: noop,
    replaceChildren: noop,
    classList: { add: noop, remove: noop }
  };
}

function runScenario(fps, setup, outcome) {
  let nextFrame;
  const context = vm.createContext({
    document: { querySelector: createElement, createElement, addEventListener: noop },
    window: { addEventListener: noop },
    localStorage: { getItem: () => null, setItem: noop },
    performance: { now: () => 0 },
    requestAnimationFrame: (callback) => { nextFrame = callback; }
  });
  gameScript.runInContext(context);
  vm.runInContext(`
    startRound();
    player.x = 800;
    player.y = 250;
    nextSpawn = 99;
    ${setup}
  `, context);

  // Run the same 250 ms of game time at each frame rate.
  for (let frameNumber = 1; frameNumber <= fps / 4; frameNumber++) {
    nextFrame(frameNumber * 1000 / fps);
  }
  return vm.runInContext(outcome, context);
}

function playerShot(fps, edgeDistance) {
  return runScenario(fps, `
    build.bulletSpeed = 745 * 1.2 ** 4;
    launchBullet(0);
    const bullet = bullets[0];
    const targetRadius = 10;

    // At 120 FPS the closest point lies halfway between positions sampled by the old check.
    const target = {
      x: bullet.x + bullet.vx * 6.5 / 120,
      y: bullet.y + bullet.radius + targetRadius + (${edgeDistance}),
      radius: targetRadius,
      health: 1,
      speed: 0
    };
    enemies.push(target);
  `, 'target.health === 0');
}

function droneShot(fps) {
  return runScenario(fps, `
    shield = 1;
    const speed = 515;
    const shotRadius = 5;
    enemyShots.push({
      x: player.x - speed * 1.5 / 120,
      y: player.y + player.radius + shotRadius - 0.1,
      radius: shotRadius,
      vx: speed,
      vy: 0
    });
  `, 'shield === 0');
}

const results = [60, 120, 240].map((fps) => ({
  fps,
  checks: {
    'Касание снаряда': playerShot(fps, -0.1),
    'Точное касание границы': playerShot(fps, 0),
    'Промах за границей': !playerShot(fps, 0.1),
    'Касание снаряда дрона': droneShot(fps)
  }
}));

console.table(results.map(({ fps, checks }) => ({ 'Кадров/с': fps, ...checks })));
assert(results.every(({ checks }) => Object.values(checks).every(Boolean)),
  'Проверки касательных попаданий должны пройти при 60, 120 и 240 кадрах/с');
