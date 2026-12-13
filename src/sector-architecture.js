import { sectorThemes } from './content/sectors.js';
import { glowSprite, drawGlow } from './rendering/sprites.js';
import { state } from './state.js';
import { width, height, welcome, ctx } from './dom.js';
import { deckPath } from './rendering/paths.js';
import { gameArt } from './art.js';
import { exhaustColor } from './player-ships.js';
import { ships } from './content/hangar.js';
import { shockwaveDuration, coral } from './config.js';

let sectorLandmarks;
function prepareLights() {
  sectorLandmarks = new Map([
    [sectorThemes.foundry, { x: 763, y: 409, radius: 300, color: '#ff9c5b', power: 0.9, draw: drawFurnace }],
    [sectorThemes.lab, { x: 478, y: 542, radius: 245, color: '#80f2df', power: 0.72, draw: drawCapsuleBay }],
    [sectorThemes.nebula, { x: 988, y: 397, radius: 270, color: '#aba7ff', power: 0.62, draw: drawHullBreach }]
  ]);
}
const sectorLights = [];

const layoutArt = {
  rail: { draw: paintRailLoop, x: 720, y: 405, color: '#ffac57', radius: 420, power: 0.38 },
  relay: { draw: paintRelayGrid, x: 720, y: 405, color: '#55d6f7', radius: 340, power: 0.45 },
  rift: { draw: paintRift, x: 725, y: 385, color: '#bc83ff', radius: 370, power: 0.69 },
  cargo: { draw: paintCargoBays, x: 720, y: 405, color: '#ffd995', radius: 480, power: 0.24 },
  core: { draw: paintReactor, x: 720, y: 405, color: '#50caff', radius: 350, power: 0.65 }
};

function railPath(p) {
  p.beginPath();
  p.roundRect(-460, -233, 920, 466, 200);
}

function paintRailLoop(p) {
  p.translate(720, 395);
  railPath(p);
  for (const [line, color] of [[85, '#635047'], [81, '#090b11'], [67, '#30232a'], [57, '#100f16']]) {
    p.lineWidth = line;
    p.strokeStyle = color;
    p.stroke();
  }
  p.setLineDash([6, 14]);
  p.strokeStyle = '#795342';
  p.lineWidth = 45;
  p.stroke();
  p.setLineDash([]);
  p.strokeStyle = '#e28c40';
  p.lineWidth = 3;
  p.stroke();
}

function relayPath(p, x) {
  p.beginPath();
  p.moveTo(x - 50, -350);
  p.lineTo(x - 50, -170);
  p.lineTo(x, -120);
  p.lineTo(x, 150);
  p.lineTo(x + 50, 200);
  p.lineTo(x + 50, 350);
}

function paintRelayGrid(p) {
  for (let i = 0; i < 5; i++) {
    p.save();
    p.translate(180 + 270 * i, 405);
    if (i % 2) p.scale(1, -1);
    for (let line = -2; line <= 2; line++) {
      relayPath(p, line * 12);
      p.lineWidth = 7;
      p.strokeStyle = '#05121e';
      p.stroke();
      p.lineWidth = 2;
      p.strokeStyle = line === 0 ? '#6dcee9' : '#366783';
      p.stroke();
    }
    drawRecess(p, 112, 90, '#42768a');
    for (let j = -3; j <= 3; j++) {
      p.fillStyle = '#294554';
      p.fillRect(-39, j * 10 - 3, 78, 6);
      p.fillStyle = '#64c3c4';
      p.fillRect(-37, j * 10 - 2, 10 + (j + 3) * 6, 2);
    }
    p.restore();
  }
}

function paintRift(p) {
  p.translate(725, 385);
  p.rotate(-0.88);
  p.scale(3.1, 0.85);
  drawHullBreach(p);
  p.scale(1 / 3.1, 1 / 0.85);
  p.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 11; i++) {
    const x = i * 95 - 475;
    p.drawImage(glowSprite('#8349de'), x - 125, Math.sin(i * 2) * 35 - 70, 250, 140);
  }
}

function paintCargoBays(p) {
  p.font = '900 40px monospace';
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 138 + col * 302, y = 163 + row * 268;
      p.strokeStyle = '#cca35b';
      p.lineWidth = 4;
      p.setLineDash([40, 14]);
      p.strokeRect(x, y, 254, 216);
      p.fillStyle = '#d7bd815e';
      p.fillText((row ? 'B' : 'A') + (col + 1), x + 104, y + 120);
      for (const left of [x + 25, x + 211]) {
        p.fillStyle = '#100f15';
        p.fillRect(left, y + 14, 18, 188);
        for (let j = 0; j < 15; j++) {
          p.fillStyle = '#68564a';
          p.fillRect(left + 2, y + 18 + j * 12, 14, 7);
        }
      }
    }
  }
}

function paintReactor(p) {
  p.translate(720, 405);
  for (let i = 0; i < 12; i++) {
    p.rotate(Math.PI / 6);
    p.fillStyle = '#07101b';
    p.fillRect(150, -25, 173, 50);
    p.fillStyle = '#39637d';
    p.fillRect(150, -19, 170, 38);
    p.fillStyle = '#0b2238';
    p.fillRect(150, -15, 170, 30);
    p.fillStyle = '#56b5ce';
    p.fillRect(150, -3, 168, 6);
  }
  for (const [r, line, color] of [[181, 75, '#071728'], [207, 5, '#689aba'],
    [177, 36, '#295677'], [177, 6, '#77dbff'], [137, 8, '#467fa4']]) {
    p.beginPath();
    p.arc(0, 0, r, 0, Math.PI * 2);
    p.strokeStyle = color;
    p.lineWidth = line;
    p.stroke();
  }
  p.drawImage(glowSprite('#288cd9'), -145, -145, 290, 290);
}

function paintSectorLandmark(paint, theme, w, h) {
  const art = layoutArt[state.run.activeSector.deckArt];
  if (art) {
    paint.save();
    paint.translate((w - width) / 2, (h - height) / 2);
    paint.globalAlpha = 0.42;
    art.draw(paint);
    paint.restore();
    return;
  }
  const landmark = sectorLandmarks.get(theme);
  if (!landmark) return;
  // Composite the entire landmark into the deck so its details share the same contrast.
  const inset = document.createElement('canvas');
  inset.width = 1080;
  inset.height = 310;
  const surface = inset.getContext('2d');
  const originX = 435;
  const originY = 150;
  surface.translate(originX, originY);
  landmark.draw(surface);
  paint.save();
  paint.globalAlpha *= 0.62;
  paint.drawImage(inset, (w - width) / 2 + landmark.x - originX,
    (h - height) / 2 + landmark.y - originY);
  // The grate is on the stationary deck, outside the camera shake transform.
  if (landmark.draw === drawFurnace) {
    const r = landmark.radius;
    paint.globalAlpha = landmark.power * 0.13;
    paint.drawImage(glowSprite(landmark.color), (w - width) / 2 + landmark.x - r,
      (h - height) / 2 + landmark.y - r, 2 * r, 2 * r);
  }
  paint.restore();
}

function drawRecess(paint, w, h, color) {
  deckPath(paint, -w / 2, -h / 2, w, h, 16);
  paint.fillStyle = '#0c111a';
  paint.fill();
  paint.lineWidth = 3;
  paint.strokeStyle = color;
  paint.stroke();
}

function drawFurnace(paint) {
  // Feed pipes turn into the same recessed chamber as the grate.
  const metal = paint.createLinearGradient(0, -17, 0, 17);
  metal.addColorStop(0, '#916947');
  metal.addColorStop(0.35, '#4d3025');
  metal.addColorStop(1, '#1d171a');
  for (const flip of [-1, 1]) {
    paint.save();
    paint.scale(flip, flip);
    paint.lineJoin = 'round';
    const pipe = (color, line, y) => {
      paint.strokeStyle = color;
      paint.lineWidth = line;
      paint.beginPath();
      paint.moveTo(163, y);
      paint.lineTo(281, y);
      paint.lineTo(319, y - 53);
      paint.lineTo(396, y - 53);
      paint.stroke();
    };
    pipe('#1a1b22', 45, 0);
    pipe(metal, 33, 0);
    pipe('#8f5b38', 4, -7);
    pipe('#d48148a3', 2, -3);
    for (const x of [198, 250, 356]) {
      const y = x < 280 ? 0 : -53;
      paint.fillStyle = '#302822';
      paint.fillRect(x - 5, y - 20, 10, 40);
      paint.fillStyle = '#ac7653';
      paint.fillRect(x - 5, y - 20, 2, 39);
    }
    paint.restore();
  }

  drawRecess(paint, 370, 168, '#694a38');
  paint.save();
  deckPath(paint, -174, -73, 348, 146, 12);
  paint.clip();
  const heat = paint.createRadialGradient(-32, 2, 8, 0, 0, 175);
  heat.addColorStop(0, '#ffc86e');
  heat.addColorStop(0.43, '#d86f3e');
  heat.addColorStop(0.76, '#682d2d');
  heat.addColorStop(1, '#24151b');
  paint.fillStyle = heat;
  paint.fillRect(-175, -75, 350, 150);
  paint.lineWidth = 2;
  for (let stream = 0; stream < 6; stream++) {
    paint.strokeStyle = stream % 2 ? '#f3a55c9e' : '#572a269e';
    paint.beginPath();
    for (let i = 0; i < 17; i++) {
      const x = -174 + i * 22;
      const y = -53 + stream * 20 + Math.sin(i * 0.76 + stream * 1.7) * 7;
      if (i === 0) paint.moveTo(x, y);
      else paint.lineTo(x, y);
    }
    paint.stroke();
  }
  for (let x = -173; x < 174; x += 16) {
    paint.fillStyle = '#1c2128ea';
    paint.fillRect(x, -75, 9, 150);
    paint.fillStyle = '#785143';
    paint.fillRect(x, -75, 1.5, 150);
  }
  for (const y of [-27, 21]) {
    paint.fillStyle = '#1b1b20';
    paint.fillRect(-176, y, 352, 6);
    paint.fillStyle = '#ab715a';
    paint.fillRect(-176, y, 352, 1);
  }
  paint.restore();
  paint.fillStyle = '#cc9061';
  for (const x of [-158, 158]) for (const y of [-79, 78]) paint.fillRect(x - 4, y - 2, 8, 3);
}

function drawCapsuleBay(paint) {
  for (const y of [-38, 0, 38]) {
    paint.strokeStyle = '#08171c';
    paint.lineWidth = 13;
    paint.beginPath();
    paint.moveTo(172, y);
    paint.lineTo(272, y);
    paint.lineTo(345, y + 71);
    paint.lineTo(595, y + 71);
    paint.stroke();
    paint.strokeStyle = '#4d9d9a83';
    paint.lineWidth = 3;
    paint.stroke();
  }
  drawRecess(paint, 348, 172, '#588c93');
  const bay = paint.createLinearGradient(0, -78, 0, 78);
  bay.addColorStop(0, '#224849');
  bay.addColorStop(0.6, '#101f2a');
  bay.addColorStop(1, '#1b3c44');
  paint.fillStyle = bay;
  paint.fillRect(-158, -70, 316, 140);
  for (const x of [-108, -36, 36, 108]) {
    paint.fillStyle = '#081319';
    paint.beginPath();
    paint.ellipse(x + 4, 6, 26, 58, 0, 0, Math.PI * 2);
    paint.fill();
    const glass = paint.createLinearGradient(x - 22, 0, x + 24, 0);
    glass.addColorStop(0, '#2b6f73');
    glass.addColorStop(0.34, '#7bc9bb');
    glass.addColorStop(0.63, '#459d9b');
    glass.addColorStop(1, '#234a54');
    paint.fillStyle = glass;
    paint.beginPath();
    paint.ellipse(x, 0, 22, 53, 0, 0, Math.PI * 2);
    paint.fill();
    paint.fillStyle = '#302f3cbd';
    paint.beginPath();
    paint.ellipse(x + 5, 4, 9, 30, -0.15, 0, Math.PI * 2);
    paint.fill();
    paint.strokeStyle = '#d7fff387';
    paint.lineWidth = 2;
    paint.beginPath();
    paint.ellipse(x, 0, 17, 46, 0, Math.PI * 0.72, Math.PI * 1.48);
    paint.stroke();
    paint.fillStyle = '#1f3943';
    paint.fillRect(x - 21, -47, 42, 8);
    paint.fillRect(x - 21, 39, 42, 9);
  }
  paint.fillStyle = '#82e9ec35';
  paint.beginPath();
  paint.moveTo(-145, -68);
  paint.lineTo(-113, -68);
  paint.lineTo(39, 70);
  paint.lineTo(7, 70);
  paint.closePath();
  paint.fill();
  paint.strokeStyle = '#8ed2dc75';
  paint.strokeRect(-158, -71, 316, 142);
}

const breachRim = [[-218, -29], [-184, -89], [-106, -77], [-32, -122], [29, -101], [92, -113],
  [127, -80], [199, -62], [211, 2], [181, 31], [192, 69], [111, 66], [56, 106], [-6, 83],
  [-82, 94], [-115, 59], [-191, 55], [-182, 11]];

function drawHullBreach(paint) {
  const outline = () => {
    paint.beginPath();
    breachRim.forEach(([x, y], i) => i ? paint.lineTo(x, y) : paint.moveTo(x, y));
    paint.closePath();
  };
  outline();
  paint.lineWidth = 5;
  paint.strokeStyle = '#514960';
  paint.stroke();

  paint.save();
  paint.clip();
  paint.fillStyle = '#070916';
  paint.fillRect(-224, -128, 450, 246);
  const space = gameArt.space;
  if (space) {
    paint.globalAlpha = 0.83;
    paint.drawImage(space, -232, -129, 464, 249);
    paint.globalAlpha = 1;
  }
  const cloud = paint.createRadialGradient(64, -35, 7, 55, -34, 180);
  cloud.addColorStop(0, '#9394ec8f');
  cloud.addColorStop(0.43, '#61549b62');
  cloud.addColorStop(1, 'transparent');
  paint.fillStyle = cloud;
  paint.fillRect(-220, -126, 446, 239);
  for (let i = 0; i < 100; i++) {
    paint.fillStyle = i % 8 ? '#aec3e386' : '#dbebf7c7';
    const size = i % 8 ? 1 : 2;
    paint.fillRect(-220 + (i * 197 + i * i * 31) % 446, -126 + (i * 99 + i * i * 17) % 239, size, size);
  }
  paint.strokeStyle = '#1b2337';
  paint.lineWidth = 7;
  paint.beginPath();
  paint.moveTo(-182, -65);
  paint.lineTo(-72, 96);
  paint.moveTo(80, -118);
  paint.lineTo(163, 98);
  paint.stroke();
  paint.strokeStyle = '#8a90bb8c';
  paint.lineWidth = 1.5;
  paint.stroke();
  paint.restore();

  paint.strokeStyle = '#6e618590';
  paint.lineWidth = 2;
  outline();
  paint.stroke();
  for (const [x, y] of [[-207, -56], [-128, 76], [-19, -117], [111, 89], [198, 45]]) {
    paint.fillStyle = '#222435';
    paint.fillRect(x - 10, y - 3, 21, 6);
    paint.fillStyle = '#887490';
    paint.fillRect(x - 10, y - 3, 21, 1);
  }
}

function updateSectorLights(theme, animate) {
  sectorLights.length = 0;
  if (!welcome.hidden) return;
  const landmark = state.run.activeSector.space?.light ?? layoutArt[state.run.activeSector.deckArt] ?? sectorLandmarks.get(theme);
  if (landmark) sectorLights.push(landmark);
  for (const hazard of state.run.sectorState.hazards) {
    if (hazard.type !== 'electric' || hazard.phase < 3.8) continue;
    const power = animate ? 0.77 + 0.19 * Math.sin(state.run.waveTime * 34) : 0.77;
    sectorLights.push({ x: hazard.x, y: hazard.y, radius: hazard.radius * 2.45, color: '#83e7ff', power });
  }
  if (!animate || !state.run.playing) return;
  const boosting = state.player.dashTime > 0;
  const offset = boosting ? 43 : 32;
  sectorLights.push({
    x: state.player.x - Math.cos(state.player.angle) * offset,
    y: state.player.y - Math.sin(state.player.angle) * offset,
    radius: boosting ? 145 : 96, color: exhaustColor(state.player.ship ?? ships.scout, boosting),
    power: boosting ? 0.94 : 0.56 + 0.035 * Math.sin(state.run.runClock * 13),
    owner: state.player, spill: 0.34
  });
  // Bound the cost of reflections during chain reactions.
  let remaining = 8;
  for (let i = state.run.shockwaves.length - 1; i >= 0 && remaining; i--) {
    const wave = state.run.shockwaves[i];
    if (wave.age < 0 || wave.age >= shockwaveDuration) continue;
    sectorLights.push({
      x: wave.x, y: wave.y, color: wave.color,
      radius: Math.min(240, 85 + wave.radius * 1.4),
      power: (wave.flash ? 1 : 0.76) * (1 - wave.age / shockwaveDuration) ** 2,
      spill: 0.38
    });
    remaining--;
  }
}

function drawSectorLightSpill(animate) {
  ctx.save();
  for (const light of sectorLights) {
    if (light.draw === drawFurnace) continue;
    const isArc = !light.spill && light.color === '#83e7ff';
    const flicker = animate && isArc ? 0.8 + 0.2 * Math.sin(state.run.waveTime * 27) : 1;
    drawGlow(light.x, light.y, light.radius, light.color,
      light.power * flicker * (light.spill ?? (isArc ? 0.35 : 0.13)));
  }
  if (animate && state.run.playing) {
    for (const enemy of state.run.enemies) {
      drawGlow(enemy.x, enemy.y, enemy.radius * 3.6, enemy.color ?? coral, 0.15);
    }
  }
  ctx.restore();
}

function sectorLightAt(x, y, ship) {
  let nearest = null;
  let amount = 0;
  for (const light of sectorLights) {
    if (light.owner && light.owner === ship) continue;
    const intensity = Math.max(0, 1 - Math.hypot(x - light.x, y - light.y) / light.radius) * light.power;
    if (intensity <= amount) continue;
    nearest = light;
    amount = intensity;
  }
  return nearest ? { x: nearest.x, y: nearest.y, color: nearest.color, amount,
    furnace: nearest.draw === drawFurnace } : null;
}

function shipReflection(ship) {
  const reflection = sectorLightAt(ship.x, ship.y, ship);
  if (!reflection) return null;
  const dx = reflection.x - ship.x;
  const dy = reflection.y - ship.y;
  if (reflection.furnace) {
    // A broad emitter lights both sides near its centre. Rotate into hull space.
    const spread = Math.sqrt(dx * dx + dy * dy + 48 * 48);
    const c = Math.cos(ship.angle), s = Math.sin(ship.angle);
    reflection.u = (dx * c + dy * s) / spread;
    reflection.v = (dy * c - dx * s) / spread;
    return reflection;
  }
  const direction = Math.atan2(dy, dx) - ship.angle;
  reflection.side = Math.round(direction / (Math.PI / 2)) & 3;
  return reflection;
}

function drawCoverReflection(wall) {
  for (const light of sectorLights) {
    const x = Math.max(wall.x, Math.min(light.x, wall.x + wall.width));
    const y = Math.max(wall.y, Math.min(light.y, wall.y + wall.height));
    const distance = Math.hypot(light.x - x, light.y - y);
    if (distance >= light.radius) continue;
    ctx.save();
    deckPath(ctx, wall.x, wall.y, wall.width, wall.height, 4);
    ctx.clip();
    drawGlow(light.x, light.y, light.radius, light.color, light.power * 0.34);
    ctx.restore();
  }
}

export { prepareLights, sectorLandmarks, sectorLights, layoutArt, railPath, relayPath, paintSectorLandmark, updateSectorLights, drawSectorLightSpill, shipReflection, drawCoverReflection };
