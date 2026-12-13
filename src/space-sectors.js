import { spaceNoise } from './art.js';
import { deckPath } from './rendering/paths.js';
import { seededRandom } from './core/random.js';
import { state } from './state.js';
import { canvas, ctx, height } from './dom.js';
import { drawDeckArc } from './deck-motion.js';
import { drawGlow } from './rendering/sprites.js';

function spaceLayer(w, h) {
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  return layer;
}

// Generate the distant landscape once per sector. No gameplay random numbers are used.
function makeSkyTexture(kind) {
  const ion = kind === 'ion', sun = kind === 'sun', clouds = kind === 'clouds';
  const w = ion ? 800 : 640, h = ion ? 450 : 640;
  const layer = spaceLayer(w, h);
  if (typeof ImageData === 'undefined') return layer;
  const p = layer.getContext('2d');
  const frame = p.createImageData(w, h);
  const sample = spaceNoise(sun ? 19 : ion ? 83 : clouds ? 241 : 141);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const u = x / w * 2 - 1, v = y / h * 2 - 1;
      const d = 1 - u*u - v*v;
      if (!ion && d < 0) continue;
      const z = Math.sqrt(Math.max(0, d));
      const bend = sample(x / 92, y / 75) * 2;
      const a = x / 62 + bend + z * 2, b = y / 43 + bend + z * 3;
      const n = sample(a,b) * 0.48 + sample(a*3,b*3) * 0.27 +
        sample(a*9,b*9) * 0.16 + sample(a*31,b*31) * 0.09;
      const pixels = frame.data;
      if (clouds) {
        const curl = sample(a*2, b*6 + n*4);
        pixels[i] = 192;
        pixels[i+1] = 222;
        pixels[i+2] = 245;
        pixels[i+3] = 510 * Math.max(0, n + curl*0.25 - 0.62) * Math.min(1, z*3);
      } else if (ion) {
        const band = v + 0.55 * u + 0.74 * (bend - 1);
        const density = Math.max(0, n - 0.26) * Math.exp(-band * band * 3);
        pixels[i] = 155 + 75 * u;
        pixels[i+1] = 68 + 56 * n;
        pixels[i+2] = 249;
        pixels[i+3] = 230 * density;
      } else if (sun) {
        const flame = n * (0.45 + 0.55 * Math.exp(-z * 4));
        pixels[i] = 94 + flame * 244;
        pixels[i+1] = 12 + flame * 190;
        pixels[i+2] = 14 + flame * 48;
        pixels[i+3] = 255;
      } else {
        const day = Math.max(0, Math.min(1, (u - v) * 0.81 - z * 0.43));
        const rim = Math.exp(-z * 10);
        const land = n > 0.55 ? 38 : 0;
        pixels[i] = 6 + day * (14 + land + rim * 115);
        pixels[i+1] = 16 + day * (74 + land + rim * 150);
        pixels[i+2] = 36 + day * (126 - land + rim * 165);
        pixels[i+3] = 255;
      }
    }
  }
  p.putImageData(frame, 0, 0);
  return layer;
}

function makeDebris(random, wreck) {
  const layer = spaceLayer(256, 256);
  const p = layer.getContext('2d');
  p.translate(128, 128);
  const metal = p.createLinearGradient(-55, -78, 40, 77);
  metal.addColorStop(0, wreck ? '#729399' : '#bb9271');
  metal.addColorStop(0.5, wreck ? '#303e4d' : '#554445');
  metal.addColorStop(1, '#090d19');
  p.fillStyle = metal;
  if (wreck) {
    for (const sign of [-1, 1]) {
      p.save();
      p.scale(1, sign);
      p.beginPath();
      p.moveTo(-92, 0); p.lineTo(-72, 81); p.lineTo(-31, 69);
      p.lineTo(43, 26); p.lineTo(112, 8); p.lineTo(101, 0);
      p.fill();
      p.restore();
    }
    for (let j = 0; j < 5; j++) {
      deckPath(p, -97 + j*36, -22, 35, 44, 5);
      p.fillStyle = metal;
      p.fill();
      p.strokeStyle = '#0a1422';
      p.lineWidth = 3;
      p.stroke();
      for (let k = 0; k < 5; k++) {
        p.fillStyle = random() > 0.84 ? '#ffa96b' : '#0c1820';
        p.fillRect(-90+j*36, -15+k*6, 20, 3);
      }
    }
    p.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 16; i++) p.fillRect(-64+random()*32, -90+random()*160, 12, 35);
  } else {
    p.beginPath();
    for (let i = 0; i < 18; i++) {
      const angle = i * Math.PI / 9, r = 83 + random()*40;
      p.lineTo(Math.cos(angle)*r, Math.sin(angle)*r*0.83);
    }
    p.closePath();
    p.fill();
    p.clip();
    for (let i = 0; i < 100; i++) {
      const x = random()*210-105, y = random()*180-90, r = 2+random()**4*23;
      p.beginPath();
      p.ellipse(x,y,r,r*0.74,-0.4,0,Math.PI*2);
      p.fillStyle = '#0a081645';
      p.fill();
      p.strokeStyle = '#eab99936';
      p.stroke();
    }
  }
  return layer;
}

function prepareSpaceScene(space) {
  const random = seededRandom(space.kind);
  const wreck = space.kind === 'wreck';
  if (!wreck && space.kind !== 'belt') {
    space.texture = makeSkyTexture(space.kind);
    if (space.kind === 'orbit') space.clouds = makeSkyTexture('clouds');
    return;
  }
  const sprites = Array.from({ length: 5 }, () => makeDebris(random, wreck));
  space.debris = Array.from({ length: wreck ? 38 : 95 }, (_, i) => {
    const depth = random() ** 3;
    return { sprite: sprites[i % sprites.length], x: random(), y: random(), depth,
      size: (wreck ? 230 : 132) * depth + 12, speed: (random() - 0.5) * 0.28 };
  }).sort((a,b) => a.depth - b.depth);
}

function drawSpaceScene(space, animate, flightX, flightY) {
  if (!space.texture && !space.debris) prepareSpaceScene(space);
  const t = animate ? state.run.waveTime : 0;
  const dx = animate ? -flightX * 0.035 : 0, dy = animate ? -flightY * 0.035 : 0;
  const w = canvas.width;
  ctx.save();
  ctx.translate(w/2 + dx, height/2 + dy);
  if (space.debris) {
    for (const rock of space.debris) {
      const x = (rock.x - 0.5) * (w + 240) + dx * rock.depth * 2;
      const y = (rock.y - 0.5) * (height + 260) + dy * rock.depth * 2;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.x * 17 + t * rock.speed);
      ctx.globalAlpha = 0.23 + rock.depth * 0.37;
      ctx.drawImage(rock.sprite, -rock.size/2, -rock.size/2, rock.size, rock.size);
      ctx.restore();
    }
  } else if (space.kind === 'ion') {
    ctx.drawImage(space.texture, -w*0.56 + 22*Math.sin(t*0.1), -490, w*1.12, 980);
    if (animate) for (const side of [-1, 1]) {
      const phase = (t + side + 1) % 4;
      if (phase < 0.7) drawDeckArc(side * 458, -side * 140, 110, t, '#c69aff',
        Math.sin(phase*Math.PI/0.7)*0.58);
    }
  } else {
    const sun = space.kind === 'sun';
    const r = sun ? 655 : 490;
    ctx.translate(sun ? 430 : -496, sun ? 820 : 476);
    drawGlow(0, 0, r*1.42, space.light.color, sun ? 0.7 : 0.46);
    ctx.globalAlpha = 1;
    if (sun) {
      for (let i = 0; i < 24; i++) {
        ctx.save();
        const group = Math.floor(i / 4);
        ctx.rotate(-0.88 + group*0.31 + Math.sin(group*11)*0.08 + i%4*0.014);
        const lift = (40 + 75*Math.sin(group*7.6)**2) *
          (0.85 + 0.32*Math.sin(t*0.85 + group*2.7) + i%4*0.08);
        const lean = 85*Math.cos(group*9 + t*0.28);
        const span = 30 + 24*Math.sin(i*1.67);
        ctx.beginPath();
        ctx.moveTo(-span,-r+12);
        ctx.bezierCurveTo(lean-span,-r-lift, lean+span,-r-lift*1.35, span,-r+9);
        ctx.strokeStyle = '#ff68211f';
        ctx.lineWidth = 19;
        ctx.stroke();
        ctx.strokeStyle = '#ffad546e';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.drawImage(space.texture, -r, -r, r*2, r*2);
    ctx.beginPath();
    ctx.arc(0,0,r-1,0,Math.PI*2);
    ctx.clip();
    if (!sun) {
      ctx.rotate(t * 0.012);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.68;
      ctx.drawImage(space.clouds, -r, -r, r*2, r*2);
    }
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = space.light.color;
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  ctx.restore();
}

export { drawSpaceScene };
