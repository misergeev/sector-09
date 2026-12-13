import { canvas, height, ctx, arenaBounds, welcome } from '../dom.js';
import { gameArt } from '../art.js';
import { spaceBackdrops, drawArenaFrame } from '../effects.js';
import { state } from '../state.js';
import { arenaLayouts } from '../registry.js';
import { drawSpaceScene } from '../space-sectors.js';

const starLayers = [
  { count: 145, seed: 1, color: '#91a4be', opacity: 0.3, size: 1.4, speed: 9, parallax: 0.10 },
  { count: 60, seed: 304, color: '#d3e2f5', opacity: 0.52, size: 2.2, speed: 25, parallax: 0.22 }
].map(({ count, seed, size, ...layer }) => ({
  ...layer,
  stars: Array.from({ length: count }, (_, index) => {
    const i = index + seed;
    return {
      x: (i * 197 + i * i * 31) % 997 / 997,
      y: (i * 139 + i * i * 17) % 991 / 991,
      size: size * (0.55 + (i % 7) * 0.075)
    };
  })
}));

function createSpaceBackdrop(theme, sectorIndex) {
  const { width } = canvas;
  const marginX = Math.ceil(width * 0.06);
  const marginY = Math.ceil(height * 0.06);
  const image = document.createElement('canvas');
  image.width = width + marginX * 2;
  image.height = height + marginY * 2;
  const paint = image.getContext('2d');
  paint.fillStyle = '#060910';
  paint.fillRect(0, 0, image.width, image.height);
  if (gameArt.space) {
    const { naturalWidth, naturalHeight } = gameArt.space;
    const scale = Math.max(image.width / naturalWidth, image.height / naturalHeight);
    const imageWidth = naturalWidth * scale;
    const imageHeight = naturalHeight * scale;
    paint.drawImage(gameArt.space, (image.width - imageWidth) / 2, (image.height - imageHeight) / 2,
      imageWidth, imageHeight);
  }
  paint.globalAlpha = 0.34;
  paint.fillStyle = theme.floor[0];
  paint.fillRect(0, 0, image.width, image.height);
  const clouds = document.createElement('canvas');
  clouds.width = Math.ceil(image.width / 2);
  clouds.height = Math.ceil(image.height / 2);
  const fog = clouds.getContext('2d');
  for (const [index, [px, py, size, color]] of theme.clouds.entries()) {
    const x = (px + 0.1 * Math.sin(sectorIndex * 1.6 + index * 2)) * clouds.width;
    const y = (py + 0.12 * Math.cos(sectorIndex * 1.3 + index * 1.5)) * clouds.height;
    const radius = Math.max(clouds.width * 0.6, clouds.height) * size;
    const gradient = fog.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    fog.fillStyle = gradient;
    fog.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return { image, clouds, marginX, marginY };
}

function drawSpaceBackdrop(theme, animate, flightX, flightY) {
  if (!spaceBackdrops.has(state.run.activeSector)) {
    if (spaceBackdrops.size >= 3) spaceBackdrops.delete(spaceBackdrops.keys().next().value);
    spaceBackdrops.set(state.run.activeSector, createSpaceBackdrop(theme, arenaLayouts.indexOf(state.run.activeSector)));
  }
  const { image, clouds, marginX, marginY } = spaceBackdrops.get(state.run.activeSector);
  // Keep the entire canvas covered at every point in the drift.
  const driftX = animate ? marginX * (0.46 * Math.sin(state.run.runClock * 0.18) - 0.44 * flightX) : 0;
  const driftY = animate ? marginY * (0.42 * Math.sin(state.run.runClock * 0.13) - 0.44 * flightY) : 0;
  ctx.drawImage(image, driftX * 0.42 - marginX, driftY * 0.42 - marginY);
  ctx.drawImage(clouds, driftX - marginX, driftY - marginY, image.width, image.height);
}

function drawSpaceStars(time, flightX, flightY) {
  const { width } = canvas;
  ctx.save();
  for (const { stars, speed, parallax, opacity, color } of starLayers) {
    const offsetX = (-time * speed - flightX * parallax) % width;
    const offsetY = (time * speed * 0.23 - flightY * parallax) % height;
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    for (const { x, y, size } of stars) {
      ctx.rect((x * width + offsetX + width) % width, (y * height + offsetY + height) % height, size, size);
    }
    ctx.fill();
  }
  ctx.restore();
}

function drawFloor(theme, animate) {
  const flightX = state.player.x - (arenaBounds.left + canvas.width / 2);
  const flightY = state.player.y - height / 2;
  drawSpaceBackdrop(theme, animate, flightX * 2 / canvas.width, flightY * 2 / height);
  if (animate) drawSpaceStars(state.run.runClock, flightX, flightY);
  else drawSpaceStars(0, 0, 0);
  if (state.run.activeSector.space && welcome.hidden) drawSpaceScene(state.run.activeSector.space, animate, flightX, flightY);
  drawArenaFrame(theme.accent);
}

export { drawFloor };
