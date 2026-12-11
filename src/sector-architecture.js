'use strict';

const sectorLandmarks = new Map([
  [sectorThemes.foundry, { x: 763, y: 409, radius: 300, color: '#ff9c5b', power: 0.9, draw: drawFurnace }],
  [sectorThemes.lab, { x: 478, y: 542, radius: 245, color: '#80f2df', power: 0.72, draw: drawCapsuleBay }],
  [sectorThemes.nebula, { x: 988, y: 397, radius: 270, color: '#aba7ff', power: 0.62, draw: drawHullBreach }]
]);
const sectorLights = [];

function paintSectorLandmark(paint, theme, w, h) {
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
  paint.globalAlpha *= 0.48;
  paint.drawImage(inset, (w - width) / 2 + landmark.x - originX,
    (h - height) / 2 + landmark.y - originY);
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
  const landmark = sectorLandmarks.get(theme);
  if (landmark) sectorLights.push(landmark);
  for (const hazard of sectorState.hazards) {
    if (hazard.type !== 'electric' || hazard.phase < 3.8) continue;
    const power = animate ? 0.77 + 0.19 * Math.sin(waveTime * 34) : 0.77;
    sectorLights.push({ x: hazard.x, y: hazard.y, radius: hazard.radius * 2.45, color: '#83e7ff', power });
  }
}

function drawSectorLightSpill(animate) {
  ctx.save();
  for (const light of sectorLights) {
    const isArc = light.color === '#83e7ff';
    const flicker = animate && isArc ? 0.8 + 0.2 * Math.sin(waveTime * 27) : 1;
    drawGlow(light.x, light.y, light.radius, light.color,
      light.power * flicker * (isArc ? 0.35 : 0.085));
  }
  ctx.restore();
}

function sectorLightAt(x, y) {
  let nearest = null;
  let amount = 0;
  for (const light of sectorLights) {
    const intensity = Math.max(0, 1 - Math.hypot(x - light.x, y - light.y) / light.radius) * light.power;
    if (intensity <= amount) continue;
    nearest = light;
    amount = intensity;
  }
  return nearest ? { x: nearest.x, y: nearest.y, color: nearest.color, amount } : null;
}

function shipReflection(ship) {
  const reflection = sectorLightAt(ship.x, ship.y);
  if (!reflection) return null;
  const direction = Math.atan2(reflection.y - ship.y, reflection.x - ship.x) - ship.angle;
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
