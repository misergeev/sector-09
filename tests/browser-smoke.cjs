'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const browser = process.env.SECTOR_BROWSER_EXECUTABLE ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome'
].find(existsSync);
assert(browser, 'Укажите путь к Chromium в SECTOR_BROWSER_EXECUTABLE');

const tempRoot = realpathSync(process.env.SECTOR_BROWSER_PROFILE_ROOT || tmpdir());
const profile = mkdtempSync(path.join(tempRoot, 'sector09-browser-'));
const child = spawn(browser, [
  '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-background-networking', '--disable-gpu',
  `--user-data-dir=${profile}`, 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
const closed = once(child, 'close');

let socket;
let output = '';
let id = 0;
const pending = new Map();
const errors = [];
child.stderr.setEncoding('utf8').on('data', (data) => { output = (output + data).slice(-2000); });
async function connect() {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 80 && !existsSync(portFile); i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert(existsSync(portFile), output || 'Chromium не запустил локальный интерфейс для теста');
  const [port, endpoint] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  socket = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    pending.get(message.id)?.(message);
  });
  await once(socket, 'open');
}

function command(method, params = {}, sessionId) {
  const request = ++id;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(request);
      reject(new Error(`Тайм-аут ${method}\n${output}`));
    }, 7500);
    pending.set(request, (message) => {
      clearTimeout(timeout);
      pending.delete(request);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id: request, method, params, sessionId }));
  });
}

async function main() {
  await connect();
  const { targetId } = await command('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  await command('Runtime.enable', {}, sessionId);
  const evaluate = async (expression) => {
    const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await command('Page.navigate', { url: pathToFileURL(path.resolve(__dirname, '../index.html')).href }, sessionId);
  for (let i = 0; i < 20; i++) {
    if (await evaluate("typeof droneTypes === 'object' && typeof frame === 'function'")) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  for (let i = 0; i < 20; i++) {
    if (await evaluate('Object.values(gameArt).every(Boolean)')) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert(await evaluate('gameArt.space?.naturalWidth > 1000 && gameArt.deck?.naturalWidth > 1000'
    + ' && gameArt.ships?.width === 448 && gameArt.ships?.height === 336 && gameArt.showcase?.naturalWidth === 303'
    + ' && gameArt.mounts?.naturalWidth === 768 && gameArt.mounts?.naturalHeight === 480'
    + ' && gameArt.fire?.naturalWidth === 480 && gameArt.fire?.naturalHeight === 96'),
  'Графика арены, кораблей, орудий и огненного следа загружается при прямом открытии файла');
  await command('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Kolkata' }, sessionId);
  await command('Emulation.setDeviceMetricsOverride',
    { width: 320, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  assert(await evaluate(`
    modeSelect.value = 'daily';
    modeSelect.dispatchEvent(new Event('change'));
    !dailyReset.hidden && dailyReset.textContent.includes('05:30')
      && startButton.getBoundingClientRect().bottom <= welcome.getBoundingClientRect().bottom;
  `), 'На узком экране видна кнопка запуска и показано локальное время сброса');
  await command('Emulation.clearDeviceMetricsOverride', {}, sessionId);
  await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const menuSample = `[getComputedStyle(welcome.querySelector('.welcome-sky'), '::before').transform,
    getComputedStyle(menuShip).transform]`;
  const initialMenuMotion = await evaluate(menuSample);
  const menuPointer = await evaluate(`(() => {
    const r = welcome.getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.8), y: Math.round(r.top + r.height * 0.65) };
  })()`);
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', pointerType: 'mouse', ...menuPointer }, sessionId);
  await evaluate('new Promise((resolve) => setTimeout(resolve, 220))');
  assert((await evaluate(menuSample)).every((value, i) => value !== initialMenuMotion[i]),
    'Звёзды дрейфуют, корабль покачивается');
  assert(await evaluate(`parseFloat(menuFlight.style.getPropertyValue('--ship-x')) > 0
    && parseFloat(menuFlight.style.getPropertyValue('--ship-y')) > 0`),
  'Корабль наклоняется и смещается к курсору');
  await evaluate(`welcome.dispatchEvent(new PointerEvent('pointerleave'))`);
  assert(await evaluate("menuFlight.style.getPropertyValue('--ship-x') === '0px'"));
  await command('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
  assert((await evaluate(menuSample)).every((value) => value === 'none')
    && await evaluate("getComputedStyle(menuFlight).transform === 'none'"),
  'Анимация меню и движение за курсором отключаются при reduced motion');
  await command('Emulation.setEmulatedMedia', { features: [] }, sessionId);
  assert(await evaluate(`
    const settingsVisible = document.querySelector('#settings-open').getBoundingClientRect().width > 0;
    modeSelect.value = 'endless';
    modeSelect.dispatchEvent(new Event('change'));
    document.querySelector('#settings-open').click();
    const settingsWorked = settingsDialog.open;
    const effectsControl = document.querySelector('#effects');
    effectsControl.checked = false;
    effectsControl.dispatchEvent(new Event('input'));
    const stored = JSON.parse(localStorage.getItem('sector-09-settings')).effects === false;
    document.querySelector('#close-settings').click();
    const menuStill = getComputedStyle(menuShip).animationName === 'none'
      && getComputedStyle(welcome.querySelector('.welcome-sky'), '::before').animationName === 'none';
    hangar.credits = 60;
    document.querySelector('#hangar-open').click();
    const hangarWorked = hangarDialog.open;
    const items = document.querySelector('#hangar-items');
    [...items.children].find((button) => button.textContent.startsWith('Бастион')).click();
    [...items.children].find((button) => button.textContent.startsWith('Криоизлучатель')).click();
    const savedLoadout = loadHangar();
    document.querySelector('#close-hangar').click();
    const previewMatches = menuWeapon.textContent === weapons.shotgun.name;
    document.querySelector('#start').click();
    settingsVisible && dailyReset.hidden && settingsWorked && stored && menuStill && hangarWorked && playing && !effectsActive()
      && previewMatches && welcome.hidden && !hud.hidden && !hud.open
      && savedLoadout.activeShip === 'heavy' && savedLoadout.activeWeapon === 'cryo'
      && build.weapon === 'shotgun' && shield === 3;
  `));
  assert(await evaluate(`(() => {
    const bounds = arena.getBoundingClientRect();
    const stats = hud.querySelector('.hud-panel');
    const fits = bounds.left === 0 && bounds.top === 0 && bounds.width === innerWidth && bounds.height === innerHeight;
    const collapsed = stats.getBoundingClientRect().height === 0;
    hud.querySelector('summary').click();
    const expanded = stats.getBoundingClientRect().height > 0 && weaponName.textContent === weapons.shotgun.name;
    hud.querySelector('summary').click();
    return fits && collapsed && expanded && !hud.open
      && Object.keys(weapons).every((key) => Object.hasOwn(weaponMounts, key));
  })()`), 'Арена заполняет окно, показатели сворачиваются, у всех орудий есть модель');
  const key = (type, key, code) => command('Input.dispatchKeyEvent', { type, key, code }, sessionId);
  await key('keyDown', 'j', 'KeyJ');
  await key('keyDown', 'k', 'KeyK');
  await evaluate('new Promise((resolve) => setTimeout(resolve, 100))');
  assert(await evaluate('keyboardAngle !== null && bullets.length > 0'));
  await key('keyUp', 'j', 'KeyJ');
  await key('keyUp', 'k', 'KeyK');
  await key('keyDown', 'Escape', 'Escape');
  assert(await evaluate('interrupt.open && !pauseBuild.hidden'));
  await key('keyUp', 'Escape', 'Escape');
  const pausedTime = await evaluate('runClock');
  await evaluate('new Promise((resolve) => setTimeout(resolve, 70))');
  assert.equal(await evaluate('runClock'), pausedTime, 'На паузе фоновый дрейф останавливается');
  assert(await evaluate(`
    document.querySelector('#settings-pause').click();
    const nestedSettings = settingsDialog.open && interrupt.open;
    document.querySelector('#close-settings').click();
    nestedSettings && interrupt.open && !settingsDialog.open;
  `));
  await evaluate('resumeButton.click()');
  assert(await evaluate(`(() => {
    const sample = (animate) => {
      const position = {};
      const drawImage = ctx.drawImage, rect = ctx.rect, strokeRect = ctx.strokeRect;
      ctx.drawImage = function (image, ...args) {
        (position.layers ??= []).push([...args, image.width, image.height]);
        position.sky = position.layers.at(-1);
        return drawImage.call(this, image, ...args);
      };
      ctx.rect = function (...args) {
        position.star ??= args;
        return rect.apply(this, args);
      };
      ctx.strokeRect = function (...args) {
        position.frame = args;
        return strokeRect.apply(this, args);
      };
      try {
        drawFloor(activeSector.theme, animate);
        return position;
      } finally {
        ctx.drawImage = drawImage;
        ctx.rect = rect;
        ctx.strokeRect = strokeRect;
      }
    };
    const time = runClock, x = player.x;
    try {
      const start = sample(true), still = sample(false);
      runClock += 2;
      const drift = sample(true);
      player.x += 120;
      const moving = sample(true), laterStill = sample(false);
      return start.sky[0] !== drift.sky[0] && start.star[0] !== drift.star[0]
        && moving.sky[0] !== drift.sky[0] && moving.star[0] !== drift.star[0]
        && moving.frame.join() === start.frame.join() && moving.sky[0] <= 0
        && moving.sky[0] + moving.sky[2] >= canvas.width
        && start.layers.length === 2 && start.layers[0][0] !== drift.layers[0][0]
        && still.sky.join() === laterStill.sky.join() && still.star.join() === laterStill.star.join();
    } finally {
      runClock = time;
      player.x = x;
    }
  })()`), 'Звёзды и фон реагируют на время и полёт, рамка и фон без эффектов остаются на месте');
  const mouseAim = await evaluate(`(() => {
    settings.aim = 1.8;
    cover = [];
    player.x = 1010; player.y = 560;
    nextSpawn = 99;
    shotCooldown = 0;
    drainPool(bullets, releaseBullet);
    const r = canvas.getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.26), y: Math.round(r.top + r.height * 0.46) };
  })()`);
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...mouseAim, button: 'left', clickCount: 1 }, sessionId);
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...mouseAim, button: 'left', clickCount: 1 }, sessionId);
  assert(await evaluate(`(() => {
    const r = canvas.getBoundingClientRect();
    const x = (${mouseAim.x} - r.left) * width / r.width;
    const y = (${mouseAim.y} - r.top) * height / r.height;
    const angle = Math.atan2(y - player.y, x - player.x);
    return pointer.inside && getComputedStyle(canvas).cursor === 'none'
      && Math.abs(pointer.x - x) < 1e-6 && Math.abs(pointer.y - y) < 1e-6
      && bullets.some((bullet) => Math.abs(Math.atan2(bullet.vy, bullet.vx) - angle) < 1e-6);
  })()`), 'Выстрел проходит через курсор даже при изменённой скорости поворота клавишами');
  await command('Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
  assert(await evaluate(`(() => {
    resizeArena();
    draw();
    const deck = stationDeck.getBoundingClientRect();
    const field = canvas.getBoundingClientRect();
    return !stationDeck.hidden && deck.left === 0 && deck.top === 0
      && deck.width === innerWidth && deck.height === innerHeight
      && field.top > deck.top && field.bottom < deck.bottom
      && stationDeck.width === 1440 && stationDeck.height === 900;
  })()`), 'Палуба заполняет полосы сверху и снизу за пределами игрового поля');
  await command('Emulation.setDeviceMetricsOverride',
    { width: 2560, height: 1080, deviceScaleFactor: 1, mobile: false }, sessionId);
  assert(await evaluate(`(() => {
    resizeArena();
    const r = canvas.getBoundingClientRect();
    const sideSpawn = activeSector.spawnPoints.edges[2](0.5, 15);
    draw();
    const deck = stationDeck.getBoundingClientRect();
    return deck.width === innerWidth && deck.height === innerHeight && stationDeck.width === 1920
      && r.left === 0 && r.top === 0 && r.width === innerWidth && r.height === innerHeight
      && canvas.width === 1920 && arenaBounds.left === -240 && arenaBounds.right === 1680
      && sideSpawn.x === -255;
  })()`), 'Арена 2560×1080 занимает всё окно и расширяет игровые границы');
  await evaluate(`
    player.x = 140; player.y = 430;
    shotCooldown = 0;
    drainPool(bullets, releaseBullet);
  `);
  const outerAim = { x: 160, y: 530, button: 'left', clickCount: 1 };
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...outerAim }, sessionId);
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...outerAim }, sessionId);
  assert(await evaluate(`pointer.inside && pointer.x === -120
    && bullets.some(b => Math.abs(Math.atan2(b.vy, b.vx) - Math.atan2(pointer.y - player.y, pointer.x - player.x)) < 1e-6)`),
  'Мышь прицеливается в дополнительную область слева от прежней границы');
  assert(await evaluate(`(() => {
    player.x = -100;
    keys.add('KeyA');
    stepPlayer(1 / 120);
    keys.delete('KeyA');
    return player.x < -100 && arenaContact({ x: -225, y: 200, radius: 3 }, -24, 0).time === 0.5;
  })()`), 'В расширенной зоне можно летать, отскок происходит от новой границы');
  await command('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await command('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }, sessionId);
  await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  assert(await evaluate(`(() => {
    const r = canvas.getBoundingClientRect();
    const deck = stationDeck.getBoundingClientRect();
    return portraitView.matches && r.height > 680 && Math.abs(r.width - innerWidth) < 1
      && arenaBounds.left === 0 && canvas.width === 1440 && player.x >= 30
      && deck.width === innerWidth && deck.height === innerHeight
      && stationDeck.height > canvas.width;
  })()`), 'На телефоне арена разворачивается под вертикальное окно');
  const positions = await evaluate(`
    (() => {
      const bounds = canvas.getBoundingClientRect();
      return { x: Math.round(bounds.left + bounds.width * 0.25), y: Math.round(bounds.top + bounds.height * 0.5) };
    })()
  `);
  const touch = (type, dx) => command('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ ...positions, x: positions.x + dx }]
  }, sessionId);
  await touch('touchStart', 0);
  await touch('touchMove', 32);
  assert(await evaluate('Boolean(moveStick.contact) && moveStick.x > 0 && movementDirection().y < 0 && !touchActions.hidden && dashButton.offsetHeight >= 44'));
  await touch('touchEnd', 0);
  await command('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: 65, y: 810 }]
  }, sessionId);
  assert(await evaluate('Boolean(moveStick.contact)'), 'Свободное место под полем работает как сенсорная зона');
  await touch('touchEnd', 0);
  assert(await evaluate('moveStick.contact === null'));
  const rightStick = await evaluate(`(() => {
    player.x = width / 2; player.y = height / 2;
    shotCooldown = 0;
    drainPool(bullets, releaseBullet);
    const r = canvas.getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.7), y: Math.round(r.top + r.height * 0.6) };
  })()`);
  await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [rightStick] }, sessionId);
  await evaluate('new Promise((resolve) => setTimeout(resolve, 70))');
  assert(await evaluate('Boolean(aimStick.contact) && bullets.length === 0'), 'Касание без отклонения не стреляет');
  await command('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: rightStick.x + 30, y: rightStick.y - 30 }]
  }, sessionId);
  await evaluate('new Promise((resolve) => setTimeout(resolve, 70))');
  assert(await evaluate('bullets.some(({ vx, vy }) => vx < 0 && vy < 0 && Math.abs(vx - vy) < 1e-6)'),
    'Огонь начинается в направлении жеста');
  await touch('touchEnd', 0);
  await command('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
  assert(await evaluate('settings.effects = true; !effectsActive()'));
  await command('Emulation.setEmulatedMedia', { features: [] }, sessionId);
  await command('Emulation.clearDeviceMetricsOverride', {}, sessionId);
  assert(await evaluate(`(() => {
    pauseButton.click();
    document.querySelector('#leave-run').click();
    resumeButton.click();
    if (!playing || !interrupt.open || interruptAction !== 'pause') return false;
    document.querySelector('#leave-run').click();
    document.querySelector('#confirm-leave').click();
    const resultVisible = !playing && !overlay.hidden && title.textContent === 'Забег завершён';
    document.querySelector('#return-menu').click();
    return resultVisible && !welcome.hidden && overlay.hidden && hud.hidden;
  })()`), 'Выход из забега возвращает в главное меню после подтверждения');

  assert(await evaluate(`(() => {
    startRound();
    for (const theme of Object.values(sectorThemes)) {
      const map = arenaLayouts.find((candidate) => candidate.theme === theme);
      startLevel(map);
      const landmark = sectorLandmarks.get(theme);
      player.x = landmark.x + 35;
      player.y = landmark.y;
      draw();
      if (deckFrame.theme !== theme || shipReflection(player)?.color !== landmark.color) return false;
    }
    const reactor = arenaLayouts.find((map) => map.hazards.some((hazard) => hazard.type === 'electric'));
    startLevel(reactor);
    const hazard = sectorState.hazards.find((item) => item.type === 'electric');
    hazard.phase = 4;
    player.x = hazard.x;
    player.y = hazard.y;
    draw();
    if (shipReflection(player)?.color !== '#83e7ff') return false;
    hazard.phase = 1;
    draw();
    return shipReflection(player)?.color !== '#83e7ff';
  })()`), 'Темы получают свои источники света, ЭМИ-ловушка освещает корабль только при разряде');

  assert(await evaluate(`(() => {
    startRound();
    settings.effects = true;
    const originalGlow = drawGlow;
    const originalWarnings = drawAttacks;
    const originalShots = drawHostileProjectiles;
    const passes = [];
    shockwaves.push({ x: 700, y: 430, age: 0.04, radius: 100, color: '#ffc278', flash: true });
    drawGlow = (...args) => {
      if (args[3] === '#fff3da') passes.push('flash');
      originalGlow(...args);
    };
    drawAttacks = () => { passes.push('warnings'); originalWarnings(); };
    drawHostileProjectiles = () => { passes.push('shots'); originalShots(); };
    try {
      draw();
      if (passes.join() !== 'flash,warnings,shots') return false;
      passes.length = 0;
      shockwaves[0].age = 0.1;
      draw();
      if (passes.join() !== 'warnings,shots') return false;
      passes.length = 0;
      settings.effects = false;
      draw();
      return passes.join() === 'warnings,shots';
    } finally {
      drawGlow = originalGlow;
      drawAttacks = originalWarnings;
      drawHostileProjectiles = originalShots;
      settings.effects = true;
    }
  })()`), 'Боевые предупреждения и вражеские снаряды рисуются поверх короткой вспышки и видны без эффектов');

  const profileFrame = (effects) => evaluate(`
    new Promise((resolve) => {
      startRound();
      build.weapon = 'pulse';
      cover = [];
      nextSpawn = 99;
      settings.effects = ${effects};
      const samples = [];
      const scriptedLoad = () => {
        while (bullets.length < 110) {
          const angle = bullets.length * 2.4;
          const bullet = launchBullet(angle);
          bullet.x = 280 + (bullets.length * 79 % 880);
          bullet.y = 90 + (bullets.length * 53 % 620);
        }
        if (settings.effects && particles.length < 120) spawnParticles(700, 400, '#ffc278', 120 - particles.length);
      };
      let previous;
      function sample(now) {
        scriptedLoad();
        if (previous !== undefined) samples.push(now - previous);
        previous = now;
        if (samples.length < 100) requestAnimationFrame(sample);
        else {
          const elapsed = samples.reduce((sum, value) => sum + value, 0);
          samples.sort((a, b) => a - b);
          resolve({ fps: Math.round(samples.length * 1000 / elapsed), p95Ms: samples[94], bullets: bullets.length, particles: particles.length });
        }
      }
      requestAnimationFrame(sample);
    })
  `);
  const effectsOff = await profileFrame(false);
  const effectsOn = await profileFrame(true);
  await command('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  const throttled = await profileFrame(true);
  console.table({ effectsOff, effectsOn, throttled });
  assert.deepEqual(errors, [], 'Браузер сообщил ошибки выполнения');
  console.log('✓ Запуск через file://, настройки, ангар, клавиатура, мобильный ввод и reduced motion');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  if (socket?.readyState === WebSocket.OPEN) {
    try { await command('Browser.close'); } catch { socket.close(); }
  }
  if (child.exitCode === null) child.kill();
  await closed;
  const resolved = realpathSync(profile);
  assert.equal(path.dirname(resolved), tempRoot);
  rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
