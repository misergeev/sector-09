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
  '/usr/bin/google-chrome', '/usr/bin/chromium'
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
  for (let i = 0; i < 300 && child.exitCode === null && !existsSync(portFile); i++) {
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

function command(method, params = {}, sessionId, timeoutMs = 7500) {
  const request = ++id;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(request);
      reject(new Error(`Тайм-аут ${method}\n${output}`));
    }, timeoutMs);
    pending.set(request, (message) => {
      clearTimeout(timeout);
      pending.delete(request);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id: request, method, params, sessionId }));
  });
}

const host = require('node:http').createServer((req,res) => {
  const name = new URL(req.url,'http://localhost').pathname.slice(1);
  const type = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg'}[path.extname(name)];
  if (!type || name.includes('..') || !/^[a-z0-9._/-]+$/i.test(name)) return res.writeHead(404).end();
  try {
    res.setHeader('Content-Type',type+'; charset=utf-8');
    if(name==='scenario.js') return res.end(require('./source.cjs'));
    if(name==='scenario.html') return res.end(readFileSync(path.join(__dirname,'../index.html'),'utf8')
      .replace(/<script>.*?<[/]script>/s,'<script src="scenario.js"></script>'));
    res.end(readFileSync(path.join(__dirname,'..',process.env.SECTOR_SITE || '.',name)));
  } catch { res.writeHead(404).end(); }
});

async function main() {
  host.listen(0,'127.0.0.1');
  await once(host,'listening');
  const root='http://127.0.0.1:'+host.address().port+'/';

  await connect();
  const { targetId } = await command('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  await command('Runtime.enable', {}, sessionId);
  const evaluate = async (expression, userGesture = false, timeoutMs) => {
    const result = await command('Runtime.evaluate', { expression, userGesture, awaitPromise: true, returnByValue: true }, sessionId, timeoutMs);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async (condition, label) => {
    const deadline = Date.now() + 15000;
    do {
      try {
        if (await evaluate(condition)) return;
      } catch (error) {
        if (!/Execution context was destroyed|Cannot find context/.test(error.message)) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    } while (Date.now() < deadline);
    throw new Error(`Тайм-аут ожидания: ${label}`);
  };
  const navigate = async (url) => {
    const { errorText } = await command('Page.navigate', { url }, sessionId);
    if (errorText) throw new Error(`${url}: ${errorText}`);
    await waitFor(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'
      && !!document.querySelector('#start')`, url);
  };
  for (const url of [pathToFileURL(path.resolve(__dirname,'../index.html')).href,root+'index.html']) {
    await navigate(url);
    assert(await evaluate(`(async()=>{
      if(location.protocol==='http:') {
        const {state}=await import('./src/state.js');
        await import('./src/start.js');
        if(!state.player || !state.settings) return false;
        state.settings.patterns=true;
        state.settings.sound=false;
        document.querySelector('#game-mode').value='daily';
        document.querySelector('#start').click();
        state.run.arrival=null;
        const { update } = await import('./src/combat.js');
        const { draw } = await import('./src/render.js');
        for (let i=0;i<360;i++) update(1/120);
        draw();
        if (!state.run.playing || state.run.gameMode!=='daily' || !state.run.enemies.length) return false;
        const {startRound} = await import('./src/rounds.js');
        const {flightInfo} = await import('./src/content/flights.js');
        document.querySelector('#game-mode').value='campaign';
        for(let number=1;number<=30;number++) {
          state.run.sortie=number;
          startRound();
          state.run.arrival=null;
          update(1/120);
          draw();
          const objective=state.run.wave.objective ?? (state.run.bossPending ? 'boss' : 'clear');
          if (flightInfo().goal!==objective || !state.run.playing) return false;
        }
        return true;

      }
      document.querySelector('#game-mode').value='endless';
      document.querySelector('#start').click();
      return document.querySelector('.arena').classList.contains('in-flight');
    })()`), url);
  }
  await navigate(root+'scenario.html');
  await waitFor("typeof droneTypes === 'object' && typeof frame === 'function'", 'scenario.js');
  await waitFor('Object.values(gameArt).every(Boolean)', 'загрузка графики');
  assert(await evaluate('gameArt.space?.naturalWidth > 1000 && gameArt.deck?.naturalWidth > 1000'
    + ' && gameArt.ships?.width === 448 && gameArt.ships?.height === 336 && gameArt.showcase?.naturalWidth === 303'
    + ' && gameArt.fleet?.naturalWidth === 1263 && Object.values(ships).every(s => shipArtwork(s).sprite.width === shipCellSize) && gameArt.mounts?.naturalWidth === 768 && gameArt.mounts?.naturalHeight === 480'),
  'Графика арены, кораблей и орудий загружается при прямом открытии файла');
  if (process.argv.includes('--preview')) {
    await command('Emulation.setDeviceMetricsOverride',
      { width: 1440, height: 810, deviceScaleFactor: 1, mobile: false }, sessionId);
    const preview = await evaluate(`(() => {
      settings.sound=false;
      modeSelect.value='endless';
      startRound();
      resizeArena();
      waveTime=10;
      arrival=null;
      player.x=680; player.y=480;
      for(const [i,type] of ['standard','scout','shooter','armored','laser','flanker','standard','miner'].entries()){
        const drone=enterDrone(type,0,0.5,1,()=>0.5);
        Object.assign(drone,{x:200+i%4*330,y:200+Math.floor(i/4)*340,entryTimer:0});
      }
      draw();
      const shot=document.createElement('canvas');
      shot.width=1080; shot.height=608;
      const paint=shot.getContext('2d');
      for(const layer of [stationDeck,canvas]) paint.drawImage(layer,0,0,1080,608);
      return shot.toDataURL('image/png').split(',')[1];
    })()`);
    require('node:fs').writeFileSync(path.join(__dirname,'../combat-preview.png'),Buffer.from(preview,'base64'));
    return;
  }
  await command('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Kolkata' }, sessionId);
  await command('Emulation.setDeviceMetricsOverride',
    { width: 320, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  assert(await evaluate(`(() => {
    const saved = () => JSON.stringify([hangar, best, localStorage.getItem('sector-09-best'), localStorage.getItem('sector-09-hangar')]);
    const before = saved();
    modeSelect.value = 'lab';
    modeSelect.dispatchEvent(new Event('change'));
    startButton.click();
    if (!labDialog.open || labDialog.scrollWidth > labDialog.clientWidth) return false;
    labField('effect').value = 'fire';
    labField('effect').dispatchEvent(new Event('change', { bubbles: true }));
    labField('go').click();
    if (!firePatches.length) return false;
    for (let i = 0; i < 160; i++) update(1 / 120);
    if (firePatches.length) return false;
    keys.add('KeyK');
    keyboardAngle = 0;
    for (let i = 0; i < 16; i++) update(1 / 120);
    keys.delete('KeyK');
    if (!firePatches.some(p => p.x > player.x && p.life > 1)) return false;
    labField('open').click();
    labField('effect').value = 'shot';
    labField('go').click();
    if (build.fireTrail) return false;
    labField('open').click();
    labField('ship').value = 'pulsar';
    labChecks[labMods.findIndex(m => m.stat === 'fireTrail')].checked = true;
    labField('go').click();
    if (!playing || labBar.hidden || !build.fireTrail || player.ship !== ships.pulsar || enemies.length !== 5) return false;
    for (const id of labWeapons) {
      switchLabWeapon(id);
      repeatLab();
      update(1 / 120);
      draw();
      if (build.weapon !== id || (id === 'beam' ? !playerBeam.visible : !bullets.length)) return false;
    }
    for (const effect of Object.keys(labEffects)) {
      labConfig.effect = effect;
      repeatLab();
      update(1 / 120);
      draw();
    }
    labConfig.effect = 'none';
    for (const target of Object.keys(labDrones)) {
      labConfig.target = target;
      startRound();
      if (enemies[0].type !== target) return false;
      for (let n = 0; n < 36; n++) update(1 / 120);
      draw();
    }
    labConfig.target = 'boss4';
    startRound();
    if (!enemies[0].variant.flagship) return false;
    defeatWithChain(0);
    stepLab(1);
    if (!enemies.length) return false;
    labConfig.target = 'static';
    labConfig.mods = labMods;
    for (const map of arenaLayouts.keys()) {
      labConfig.map = String(map);
      startRound();
      update(1 / 120);
      draw();
    }
    shield = 0;
    takeHit();
    if (!playing || shield <= 0) return false;
    endRound(false, true);
    return labBar.hidden && !welcome.hidden && before === saved();
  })()`), 'Полигон проверяет оружие, эффекты, дронов и карты без записи прогресса');
  assert(await evaluate(`(() => {
    modeSelect.value = 'campaign';
    modeSelect.dispatchEvent(new Event('change'));
    startButton.click();
    const map = document.querySelector('#galaxy');
    const nodes = document.querySelector('#flight-nodes');
    if (!map.open || map.scrollWidth > map.clientWidth || !nodes.children[1].disabled) return false;
    document.querySelector('#flight-launch').click();
    if (!playing || activeSector !== flightInfo(1).layout) return false;
    if (effectsActive()) {
      if (!arrival || arrival.time >= 0) return false;
      draw();
      cinematicStep(jumpDuration + 0.35);
      draw();
      window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Space'}));
      if (arrival || dashTime || runClock) return false;
    }
    finishLevel();
    document.querySelector('#back-galaxy').click();
    const unlocked = map.open && !nodes.children[1].disabled && !nodes.children[2].disabled &&
      nodes.children[3].disabled && loadHangar().completed.includes(1);
    map.close();
    showWelcome();
    return unlocked;
  })()`), 'Карта кампании на мобильном экране открывает обе ветки после первой победы');
  assert(await evaluate(`(() => {
    const saved = JSON.stringify(hangar);
    hangar.completed = Array.from({length: 24}, (_, i) => i + 1);
    sortie = 25;
    startRound();
    unspawned = 0;
    stepObjective(0, false);
    const boss = enemies[0];
    if (!boss.variant.flagship || boss.radius !== 70) return false;
    skipArrival();
    boss.health = boss.maxHealth / 2;
    updateBoss(boss, player.x, player.y, 0);
    draw();
    if (!boss.enraged) return false;
    enemies.splice(1);
    defeatWithChain(0);
    hitStop = 0;
    if (effectsActive()) {
      cinematicStep(0.35);
      draw();
      if (!collapse || !playing) return false;
      cinematicStep(collapseDuration);
    }
    stepObjective(0, false);
    const won = title.textContent === 'Кампания завершена' && loadHangar().completed.includes(25);
    showWelcome();
    showHangar();
    showBaySection('style');
    const unlocked = document.querySelectorAll('button[data-value="system4"]').length === 3;
    hangarDialog.close();
    Object.assign(hangar, JSON.parse(saved));
    writeSave('sector-09-hangar', hangar);
    sortie = 1;
    return won && unlocked;
  })()`), 'Корабль-матка меняет фазу, финал сохраняется и открывает цвет в ангаре');
  assert(await evaluate(`(() => {
    const saved = JSON.stringify(hangar);
    hangar.credits = 200;
    showHangar();
    const install = id => {
      document.querySelector('#hangar-items [data-key="' + id + '"]').click();
      document.querySelector('#bay-apply').click();
    };
    install('storm');
    showBaySection('modules');
    install('injector');
    install('capacitor');
    install('damper');
    install('injector');
    install('injector');
    const removed = !loadHangar().equipment.storm.drive;
    install('injector');
    const result = loadHangar();
    const fits = hangarDialog.scrollWidth <= hangarDialog.clientWidth;
    showBaySection('ships', 'aegis');
    hangarDialog.close();
    Object.assign(hangar, JSON.parse(saved));
    writeSave('sector-09-hangar', hangar);
    updateMenu();
    return removed && fits && result.credits === 56 && result.activeShip === 'storm'
      && equippedSet(result.equipment.storm) === moduleSets.comet;
  })()`), 'Мобильный ангар покупает, заменяет и снимает модули без повторной оплаты');
  assert(await evaluate(`
    modeSelect.value = 'daily';
    modeSelect.dispatchEvent(new Event('change'));
    !dailyReset.hidden && dailyReset.textContent.includes('05:30')
      && startButton.getBoundingClientRect().bottom <= welcome.getBoundingClientRect().bottom;
  `), 'На узком экране видна кнопка запуска и показано локальное время сброса');
  await command('Emulation.clearDeviceMetricsOverride', {}, sessionId);
  assert(await evaluate(`(async () => {
    for (let i = 0; i < transmissions.length; i++) {
      const clip = new Audio('assets/radio/' + i + '.mp3');
      const ok = await new Promise(resolve => {
        clip.onloadeddata = () => resolve(clip.duration > 0 && clip.duration < 5.2);
        clip.onerror = () => resolve(false);
      });
      if (!ok) return false;
    }
    return true;
  })()`), 'Все записи радио загружаются по HTTP и помещаются в окно субтитров');
  await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const menuSample = `[getComputedStyle(welcome.querySelector('.welcome-sky'), '::before').transform,
    menuFlightTime]`;
  const initialMenuMotion = await evaluate(menuSample);
  await evaluate('new Promise(resolve => setTimeout(resolve, 220))');
  assert((await evaluate(menuSample)).every((value, i) => value !== initialMenuMotion[i]),
    'Звёзды дрейфуют, двигатели и корпус обновляются');
  assert(await evaluate(`(() => {
    const p = menuShip.getContext('2d');
    const original = p.drawImage;
    const poses = [];
    let safe = true;
    p.drawImage = function(image, ...args) {
      if (image === shipArtwork(ships.aegis).detail) poses.push(this.getTransform().toString());
      if (image !== exhaustSprite(exhaustColor(ships.aegis))) return;
      const [x,y,w,h] = args;
      for (const u of [x,x+w]) for (const v of [y,y+h]) {
        const point = this.getTransform().transformPoint({x:u,y:v});
        if (point.x < 5 || point.x > 715 || point.y < 5 || point.y > 643) safe = false;
      }
    };
    try {
      const sample = t => drawMenuShip('beam', ships.aegis, t);
      sample(0);
      welcome.dispatchEvent(new PointerEvent('pointermove', {pointerType:'mouse',clientX:300}));
      sample(0);
      for (let i=1;i<=320;i++) sample(i/10);
      return safe && poses.length === 322 && poses[0] === poses[1] && poses[0] !== poses[12];
    } finally { p.drawImage = original; }
  })()`), 'Эгида маневрирует независимо от мыши, все пять струй остаются в кадре');
  await command('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
  await evaluate('new Promise(resolve => setTimeout(resolve, 100))');
  const stillMenu = await evaluate(menuSample);
  await evaluate('new Promise(resolve => setTimeout(resolve, 100))');
  assert(stillMenu[0] === 'none' && (await evaluate(menuSample))[1] === stillMenu[1],
    'Анимация меню отключается при reduced motion');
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
    const applyBay = document.querySelector('#bay-apply');
    const freePreview = hangar.credits === 60 && hangar.activeShip === 'scout'
      && document.querySelector('#bay-caption').textContent.includes('Дробовик');
    const rotation = document.querySelector('#bay-angle');
    rotation.value = '72';
    rotation.dispatchEvent(new Event('input'));
    const rotatedShip = document.querySelector('#bay-degrees').textContent === '72°';
    applyBay.click();
    document.querySelector('[data-bay="weapons"]').click();
    [...items.children].find((button) => button.textContent.startsWith('Криоизлучатель')).click();
    const previewOnly = hangar.credits === 24 && !hangar.activeWeapon;
    applyBay.click();
    items.querySelector('[data-key="beam"]').click();
    const blockedPurchase = applyBay.disabled && hangar.credits === 8;
    document.querySelector('[data-bay="style"]').click();
    for (const [part, value] of Object.entries({paint:'red', engine:'ice', lights:'gold', decal:'star'})) {
      document.querySelector('button[data-part="' + part + '"][data-value="' + value + '"]').click();
    }
    const themed = loadHangar().styles;
    const styleSaved = themed.heavy.paint === 'red' && themed.heavy.engine === 'ice'
      && themed.heavy.lights === 'gold' && themed.heavy.decal === 'star'
      && themed.scout.paint === 'stock' && paintedHull(ships.heavy).sprite.width === shipCellSize;
    document.querySelector('#bay-reset').click();
    const savedLoadout = loadHangar();
    document.querySelector('[data-bay="tree"]').click();
    const treeBuy = document.querySelector('#tree-buy');
    const branch = () => document.querySelectorAll('.ship-branch:first-child button');
    branch()[1].click();
    const lockedRank = treeBuy.disabled;
    branch()[0].click();
    const previewRank = hangar.credits === 8 && !treeBuy.disabled;
    treeBuy.click();
    branch()[1].click();
    const rankSaved = treeBuy.disabled && loadHangar().ranks.heavy[0] === 1 && hangar.credits === 0;
    document.querySelector('#close-hangar').click();
    const previewMatches = menuWeapon.textContent === weapons.shotgun.name;
    document.querySelector('#start').click();
    settingsVisible && dailyReset.hidden && settingsWorked && stored && menuStill && hangarWorked && playing && !effectsActive()
      && previewMatches && welcome.hidden && !hud.hidden && !hud.open
      && savedLoadout.activeShip === 'heavy' && savedLoadout.activeWeapon === 'cryo'
      && freePreview && rotatedShip && previewOnly && blockedPurchase && savedLoadout.credits === 8
      && styleSaved && Object.values(savedLoadout.styles.heavy).every(v => v === 'stock')
      && lockedRank && previewRank && rankSaved
      && build.weapon === 'shotgun' && shield === 4 && player.ship === ships.heavy
      && runLoadout('daily').ship === ships.scout;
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
  await waitFor('keyboardAngle !== null && bullets.length > 0', 'стрельба с клавиатуры');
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
    return deck.width === 1920 && deck.height === innerHeight && stationDeck.width === 1440
      && r.left === 320 && r.top === 0 && r.width === 1920 && r.height === innerHeight
      && canvas.width === 1440 && arenaBounds.left === 0 && arenaBounds.right === 1440
      && sideSpawn.x === -15;
  })()`), 'На экране 2560×1080 сохраняются границы 16:9');
  assert(await evaluate(`(() => {
    aim({clientX:160,clientY:530});
    if (pointer.inside) return false;
    aim({clientX:480,clientY:530});
    return pointer.inside && pointer.x === 120 &&
      arenaContact({x:15,y:200,radius:3},-24,0).time===0.5;
  })()`), 'Боковая полоса не входит в игровую область');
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
  await evaluate('level=6; arrival=null; dashCooldown=empCooldown=0; showFlightInterface(); showCombatStatus()');
  for (const id of ['dash', 'touch-emp']) {
    const point = await evaluate(`(() => {
      const r=document.getElementById('${id}').getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height/2};
    })()`);
    await command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]},sessionId);
    await touch('touchEnd',0);
  }
  assert(await evaluate('dashCooldown>0 && empCooldown>0'), 'Касания активируют рывок и ЭМИ');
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
    const original = drawDeckMotion;
    const enabled = settings.effects;
    let frames = 0;
    try {
      drawDeckMotion = (theme, time) => {
        frames++;
        original(theme, time);
      };
      settings.effects = true;
      for (const map of arenaLayouts) {
        startLevel(map);
        const before = frames;
        const particleCount = particles.length;
        for (const t of [0.35, 2.9, 4.5, 6.4]) {
          waveTime = t;
          draw();
        }
        if (particles.length !== particleCount) return false;
        if (map.space) {
          if (!stationDeck.hidden || frames !== before || !spaceBackdrops.has(map)) return false;
        } else if (stationDeck.hidden || frames !== before + 4 || deckFrame.layout !== map) return false;
      }
      const before = frames;
      settings.effects = false;
      startLevel(arenaLayouts[0]);
      draw();
      return frames === before;
    } finally {
      settings.effects = enabled;
      drawDeckMotion = original;
    }
  })()`), 'Анимация палубы работает на всех картах, отключается и не расходует боевые частицы');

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
    const foundry = arenaLayouts.find((map) => map.theme === sectorThemes.foundry);
    startLevel(foundry);
    const furnace = sectorLandmarks.get(foundry.theme);
    updateSectorLights(foundry.theme, true);
    // Isolate pixel reads from the file:// sprite atlas used by previous frames.
    furnaceTint = null;
    const hull = document.createElement('canvas');
    hull.width = hull.height = shipCellSize;
    hull.getContext('2d').fillRect(0, 0, shipCellSize, shipCellSize);
    const sample = (x, y, angle) => {
      const light = shipReflection({ x: furnace.x + x, y: furnace.y + y, angle });
      return drawFurnaceTint(hull, 0, 0, light).getContext('2d').getImageData(88, 56, 1, 1).data[3];
    };
    const angle = Math.PI / 4;
    if (Math.abs(sample(-90, 0, angle - 0.01) - sample(-90, 0, angle + 0.01)) > 4 ||
        Math.abs(sample(-0.5, 0, 0) - sample(0.5, 0, 0)) > 4 ||
        !(sample(-90, 0, 0) > sample(0, 0, 0) && sample(0, 0, 0) > sample(90, 0, 0))) return false;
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
    const drone = enterDrone('armored', 0, 0.5, 1);
    Object.assign(drone, { x: 500, y: 380, angle: Math.PI / 2, entryTimer: 0 });
    damageEnemy(drone, drone.health / 2, 500, 390);
    emitHullSmoke();
    draw();
    if (!(drone.burns[0].x > 0) || !particles.some(p => p.smoke)) return false;
    drone.health = drone.maxHealth;
    ageEffects(1);
    emitHullSmoke();
    if (drone.burns || particles.length) return false;
    defeatWithChain(enemies.indexOf(drone));
    ageEffects(0.15);
    draw();
    if (wrecks.length !== 1) return false;
    ageEffects(1);
    if (wrecks.length) return false;
    shield = 0;
    takeHit();
    draw();
    if (!playerDestroyed || wrecks.length !== 1) return false;
    startRound();
    settings.effects = false;
    breakHull(player);
    settings.effects = true;
    return !playerDestroyed && !wrecks.length && !particles.length;
  })()`), 'Повреждения следуют за корпусом, исчезают после ремонта и сбрасываются при перезапуске');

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
  `, false, 45000);
  const effectsOff = await profileFrame(false);
  const effectsOn = await profileFrame(true);
  await command('Emulation.setCPUThrottlingRate', { rate: 4 }, sessionId);
  const throttled = await profileFrame(true);
  console.table({ effectsOff, effectsOn, throttled });
  await command('Emulation.setCPUThrottlingRate', { rate: 1 }, sessionId);
  await command('Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 810, deviceScaleFactor: 1, mobile: false }, sessionId);
  await evaluate("modeSelect.value='endless'; startRound(); arrival=null; finishLevel()");
  const cardPoint = () => evaluate(`(() => {
    const rect = choices.children[1].getBoundingClientRect();
    return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  })()`);
  const pressCard = (type,point) => command('Input.dispatchMouseEvent',
    {type, ...point, button:'left', clickCount:1},sessionId);
  const card = await cardPoint();
  await pressCard('mousePressed',card);
  await new Promise(resolve => setTimeout(resolve,560));
  await pressCard('mouseReleased',card);
  assert(await evaluate('build.ranks.size===0'), 'Раннее нажатие с поздним отпусканием игнорируется');
  await evaluate('choices.firstElementChild.focus()');
  await key('keyDown',' ','Space');
  await key('keyUp',' ','Space');
  assert(await evaluate('build.ranks.size===0'), 'Пробел не выбирает улучшение');
  await pressCard('mousePressed',card);
  await pressCard('mouseReleased',card);
  assert(await evaluate('build.ranks.size===1 && document.activeElement===choices'));
  const sector = await cardPoint();
  await pressCard('mousePressed',sector);
  await pressCard('mouseReleased',sector);
  assert(await evaluate('!playing && level===1'), 'Второй клик не выбирает сектор');
  await new Promise(resolve => setTimeout(resolve,460));
  await evaluate('choices.children[1].focus()');
  await key('keyDown',' ','Space');
  await key('keyUp',' ','Space');
  assert(await evaluate('!playing && level===1'), 'Пробел не выбирает сектор');
  await command('Input.dispatchKeyEvent', {type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, text:'\r'},sessionId);
  await key('keyUp','Enter','Enter');
  assert(await evaluate('playing && level===2'), 'Enter подтверждает выбранный сектор');
  assert(await evaluate(`(async () => {
    modeSelect.value='campaign';
    sortie=1;
    settings.sound=settings.radio=true;
    settings.volume=0.25;
    settings.music=false;
    startRound();
    arrival=null;
    waveTime=1;
    enableAudio();
    await audio.resume();
    const before=activeVoices;
    playSound('dash',player.x);
    if(activeVoices<=before) return false;
    transmit(0);
    const voice=radioVoice;
    await voice.play();
    for(let i=0;i<30 && !voice.currentTime;i++) await new Promise(r=>setTimeout(r,40));
    if(!voice.currentTime || voice.paused || !radioMessage) return false;
    syncRadio(true);
    if(!voice.paused) return false;
    syncRadio(false);
    if(voice.paused) return false;
    stopRadio();
    return voice.paused && radioVoice===null;
  })()`,true),'Синтез звука, воспроизведение, пауза и остановка радио');
  assert.deepEqual(errors, [], 'Браузер сообщил ошибки выполнения');
  console.log('✓ Запуск через HTTP и file://, настройки, ангар, клавиатура, мобильный ввод и reduced motion');
}

main().catch((error) => {
  console.error(error);
  if (errors.length) console.error(errors);
  if (process.env.GITHUB_ACTIONS) {
    const detail = [error.stack, errors[0]?.exception?.description].filter(Boolean).join('\n');
    console.error('::error::' + detail.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'));
  }
  process.exitCode = 1;
}).finally(async () => {
  host.close();
  if (socket?.readyState === WebSocket.OPEN) {
    try { await command('Browser.close'); } catch { socket.close(); }
  }
  if (child.exitCode === null) child.kill();
  await closed;
  const resolved = realpathSync(profile);
  assert.equal(path.dirname(resolved), tempRoot);
  rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
