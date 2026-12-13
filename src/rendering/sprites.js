import { ctx } from '../dom.js';

const glowSprites = new Map();

function glowSprite(color) {
  if (!glowSprites.has(color)) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const paint = sprite.getContext('2d');
    const gradient = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 64, 64);
    glowSprites.set(color, sprite);
  }
  return glowSprites.get(color);
}

function drawGlow(x, y, radius, color, opacity) {
  ctx.globalAlpha = opacity;
  ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
}

const exhaustSprites = new Map();
function exhaustSprite(color) {
  if (exhaustSprites.has(color)) return exhaustSprites.get(color);
  const sprite = document.createElement('canvas');
  sprite.width = 96;
  sprite.height = 40;
  const paint = sprite.getContext('2d');
  const plume = paint.createLinearGradient(0, 0, 96, 0);
  plume.addColorStop(0, 'transparent');
  plume.addColorStop(0.65, color);
  plume.addColorStop(1, '#ffffff');
  paint.fillStyle = plume;
  paint.beginPath();
  paint.moveTo(0, 20);
  paint.quadraticCurveTo(64, 15, 96, 4);
  paint.lineTo(96, 36);
  paint.quadraticCurveTo(64, 25, 0, 20);
  paint.fill();
  paint.fillStyle = '#ffffffdf';
  paint.beginPath();
  paint.moveTo(40, 20);
  paint.lineTo(96, 12);
  paint.lineTo(96, 28);
  paint.fill();
  exhaustSprites.set(color, sprite);
  return sprite;
}

export { glowSprite, drawGlow, exhaustSprite };
