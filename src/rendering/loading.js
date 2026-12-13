import { gameArt, shipCellSize } from '../art.js';
import { paintedShips, hullDesigns } from '../player-ships.js';
import { updateMenu } from '../ui/menu-view.js';
import { spaceBackdrops } from '../effects.js';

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

export { loadGameArt };
