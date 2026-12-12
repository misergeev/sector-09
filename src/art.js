import { state } from './state.js';
import { paintedShips, hullDesigns } from './player-ships.js';
import { updateMenu } from './menu.js';
import { ctx } from './dom.js';
import { spaceBackdrops } from './effects.js';

function spaceNoise(seed) {
  const noise = new Float32Array(65536);
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = seed / 4294967296;
  }
  return function sample(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const i = ix + iy * 256;
    const u = x - ix, v = y - iy;
    return (noise[i & 65535] * (1-u) + noise[(i+1) & 65535] * u) * (1-v)
      + (noise[(i+256) & 65535] * (1-u) + noise[(i+257) & 65535] * u) * v;
  };
}

function paintOrbit(canvas) {
  const paint = canvas.getContext('2d');
  if (!paint || typeof ImageData === 'undefined') return;
  const sample = spaceNoise(907);
  const frame = paint.createImageData(canvas.width, canvas.height);
  const pixels = frame.data;
  for (let y = 0, i = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, i += 4) {
      const dx = x - 1000, dy = y - 1040;
      const altitude = Math.sqrt(dx * dx + dy * dy) - 687;
      const warp = sample(x / 88, y / 84) * 55;
      const u = (x + warp) / 52, v = (y + warp) / 30;
      const clouds = sample(u, v) * 0.46 + sample(u*3, v*3) * 0.28
        + sample(u*9, v*9) * 0.17 + sample(u*27, v*27) * 0.09;
      if (altitude > 0) {
        const band = (y + x * 0.56 - 575 + warp * 2) / 142;
        const mist = Math.max(0, clouds - 0.23) * Math.exp(-band * band);
        const glow = Math.exp(-altitude / 24) + Math.exp(-altitude / 3);
        pixels[i] = 60 * mist + 55 * glow;
        pixels[i+1] = 120 * mist + 129 * glow;
        pixels[i+2] = 202 * mist + 172 * glow;
        pixels[i+3] = 255 * Math.min(1, mist * 1.5 + glow);
      } else {
        const haze = Math.exp(altitude / 6);
        const bands = sample(x / 100, Math.sqrt(-altitude) * 2 + clouds * 3);
        const light = Math.exp(altitude / 63) * (clouds * 0.85 + bands * 0.8);
        pixels[i] = 5 + light * 43 + haze * 133;
        pixels[i+1] = 11 + light * 103 + haze * 182;
        pixels[i+2] = 27 + light * 151 + haze * 196;
        pixels[i+3] = 255;
      }
    }
  }
  paint.putImageData(frame, 0, 0);
  for (let i = 0; i < 980; i++) {
    const x = sample(i, 0) * canvas.width, y = sample(i+1000, 0) * canvas.height;
    if (Math.hypot(x - 1000, y - 1040) < 687) continue;
    paint.fillStyle = i % 8 ? '#bce2ff66' : '#f2fbffcf';
    const size = i % 8 ? 0.8 : 1.45;
    paint.fillRect(x, y, size, size);
  }
}

const gameArt = { space: null, deck: null, ships: null, showcase: null, mounts: null, fleet: null };
const shipCellSize = 112;
const shipArtSize = 96;
const reflectedShipAtlases = new WeakMap();
const shipCells = {
  player: 0, standard: 1, scout: 2, armored: 3,
  flanker: 4, shooter: 5, miner: 6, laser: 7,
  summoner: 8, teleporter: 9, barrier: 10, boss: 11,
  interceptor: 2, kamikaze: 2, healer: 8, linker: 10
};

function loadGameArt() {
  if (typeof Image === 'undefined') return;
  const paths = {
    space: 'assets/deep-space.webp', deck: 'assets/deck.webp',
    fleet: 'assets/fleet.webp', ships: 'assets/ships.webp', showcase: 'assets/ship-showcase.webp', mounts: 'assets/weapon-mounts.webp'
  };
  for (const [name, path] of Object.entries(paths)) {
    const image = new Image();
    image.onload = () => {
      gameArt[name] = name === 'ships' ? lightShipAtlas(image) : image;
      if (name === 'fleet') {
        paintedShips.clear();
        for (const design of Object.values(hullDesigns)) design.detail = design.sprite = null;
        updateMenu();
      }
      if (name === 'space') spaceBackdrops.clear();
      if (name === 'ships' || name === 'showcase' || name === 'mounts') updateMenu();
    };
    image.onerror = () => { document.querySelector('#art-error').hidden = false; };
    image.src = path;
  }
}

function lightShipAtlas(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const paint = canvas.getContext('2d');
  if (!paint) return image;

  // Bake reflected light into the alpha outline so rendering a ship still takes one draw call.
  for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) {
    paint.drawImage(image, x, y);
  }
  paint.globalCompositeOperation = 'source-in';
  for (let y = 0; y < canvas.height; y += shipCellSize) {
    const rim = paint.createLinearGradient(0, y, 0, y + shipCellSize);
    rim.addColorStop(0, '#dbfafff0');
    rim.addColorStop(0.45, '#a8c9dad0');
    rim.addColorStop(0.75, '#52789385');
    rim.addColorStop(1, '#addaf2cc');
    paint.fillStyle = rim;
    paint.fillRect(0, y, canvas.width, shipCellSize);
  }
  paint.globalCompositeOperation = 'source-over';
  paint.filter = 'brightness(1.3) contrast(1.05)';
  paint.drawImage(image, 0, 0);
  return canvas;
}

function reflectedShipAtlas(ships, color, side) {
  let variants = reflectedShipAtlases.get(ships);
  if (!variants) {
    variants = new Map();
    reflectedShipAtlases.set(ships, variants);
  }
  const key = color + side;
  if (variants.has(key)) return variants.get(key);
  const sprite = document.createElement('canvas');
  sprite.width = ships.width;
  sprite.height = ships.height;
  const paint = sprite.getContext('2d');
  paint.drawImage(ships, 0, 0);
  paint.globalCompositeOperation = 'source-atop';
  const gradients = [
    [0, 0, 1, 0], [0, 0, 0, 1], [1, 0, 0, 0], [0, 1, 0, 0]
  ];
  const [x0, y0, x1, y1] = gradients[side];
  for (let y = 0; y < sprite.height; y += shipCellSize) {
    for (let x = 0; x < sprite.width; x += shipCellSize) {
      const rim = paint.createLinearGradient(x + x0 * shipCellSize, y + y0 * shipCellSize,
        x + x1 * shipCellSize, y + y1 * shipCellSize);
      rim.addColorStop(0.37, 'transparent');
      rim.addColorStop(0.7, color + '88');
      rim.addColorStop(0.88, color);
      paint.fillStyle = rim;
      paint.fillRect(x, y, shipCellSize, shipCellSize);
    }
  }
  variants.set(key, sprite);
  return sprite;
}

function drawFurnaceTint(ships, x, y, reflection) {
  const n = shipCellSize;
  if (!state.runtime.furnaceTint) {
    const cell = document.createElement('canvas');
    cell.width = cell.height = n;
    state.runtime.furnaceTint = cell.getContext('2d');
  }
  const p = state.runtime.furnaceTint;
  p.globalCompositeOperation = 'copy';
  p.drawImage(ships, x, y, n, n, 0, 0, n, n);
  p.globalCompositeOperation = 'source-in';
  const { u, v, color } = reflection;
  // Project intensity directly onto the hull, including a uniform tint at zero.
  const magnitudeSquared = u * u + v * v;
  if (magnitudeSquared < 1e-6) {
    p.fillStyle = color + '55';
  } else {
    const mid = n / 2;
    const scale = mid / magnitudeSquared;
    const gradient = p.createLinearGradient(mid - scale * u, mid - scale * v,
      mid + scale * u, mid + scale * v);
    gradient.addColorStop(0.18, color + '00');
    gradient.addColorStop(0.5, color + '55');
    gradient.addColorStop(0.92, color);
    p.fillStyle = gradient;
  }
  p.fillRect(0, 0, n, n);
  return p.canvas;
}

function drawShipSprite(type, size, paint = ctx, reflection, ships = gameArt.ships) {
  const index = shipCells[type];
  if (!ships || index === undefined) {
    // Enemy definitions have individual vector silhouettes.
    if (type !== 'player') return false;
    paint.save();
    paint.scale(size / 54, size / 54);
    paint.beginPath();
    paint.moveTo(23, 0);
    for (const [x,y] of [[-16,16],[-9,0],[-16,-16]]) paint.lineTo(x,y);
    paint.closePath();
    paint.fillStyle = '#14647b';
    paint.strokeStyle = '#96ffeb';
    paint.lineWidth = 2;
    paint.fill();
    paint.stroke();
    paint.restore();
    return true;
  }
  const x = (index % 4) * shipCellSize;
  const y = Math.floor(index / 4) * shipCellSize;
  const extent = size * shipCellSize / shipArtSize;
  const region = [x, y, shipCellSize, shipCellSize, -extent / 2, -extent / 2, extent, extent];
  paint.drawImage(ships, ...region);
  if (reflection) {
    paint.save();
    paint.globalAlpha *= reflection.amount * 0.84;
    if (reflection.furnace) {
      paint.drawImage(drawFurnaceTint(ships, x, y, reflection), -extent / 2, -extent / 2, extent, extent);
    } else {
      paint.drawImage(reflectedShipAtlas(ships, reflection.color, reflection.side), ...region);
    }
    paint.restore();
  }
  return true;
}

export { spaceNoise, paintOrbit, gameArt, shipCellSize, shipArtSize, shipCells, loadGameArt, drawShipSprite };
