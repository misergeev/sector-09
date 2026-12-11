'use strict';

const gameArt = { space: null, deck: null, ships: null, showcase: null, mounts: null, fire: null };
const shipCellSize = 112;
const shipArtSize = 96;
const reflectedShipAtlases = new WeakMap();
const shipCells = {
  player: 0, standard: 1, scout: 2, armored: 3,
  flanker: 4, shooter: 5, miner: 6, laser: 7,
  summoner: 8, teleporter: 9, barrier: 10, boss: 11,
  kamikaze: 2, healer: 8, linker: 10
};

function loadGameArt() {
  if (typeof Image === 'undefined') return;
  const paths = {
    space: 'assets/deep-space.jpg', deck: 'assets/deck.jpg',
    ships: 'assets/ships.png', showcase: 'assets/ship-showcase.png', mounts: 'assets/weapon-mounts.png',
    fire: 'assets/fire-trail.png'
  };
  for (const [name, path] of Object.entries(paths)) {
    const image = new Image();
    image.onload = () => {
      gameArt[name] = name === 'ships' ? lightShipAtlas(image) : image;
      if (name === 'space') spaceBackdrops.clear();
      if (name === 'ships' || name === 'showcase' || name === 'mounts') updateMenu();
    };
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
  paint.fillStyle = '#b3ccdba0';
  paint.fillRect(0, 0, canvas.width, canvas.height);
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

function drawShipSprite(type, size, paint = ctx, reflection) {
  const { ships } = gameArt;
  const index = shipCells[type];
  if (!ships || index === undefined) return false;
  const x = (index % 4) * shipCellSize;
  const y = Math.floor(index / 4) * shipCellSize;
  const extent = size * shipCellSize / shipArtSize;
  const region = [x, y, shipCellSize, shipCellSize, -extent / 2, -extent / 2, extent, extent];
  paint.drawImage(ships, ...region);
  if (reflection) {
    paint.save();
    paint.globalAlpha *= reflection.amount * 0.84;
    paint.drawImage(reflectedShipAtlas(ships, reflection.color, reflection.side), ...region);
    paint.restore();
  }
  return true;
}
