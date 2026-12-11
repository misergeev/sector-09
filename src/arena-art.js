'use strict';

let deckViewport;
let deckFrame;
const coverSprites = new WeakMap();

function deckPath(paint, x, y, w, h, cut) {
  paint.beginPath();
  paint.moveTo(x + cut, y);
  paint.lineTo(x + w - cut, y);
  paint.lineTo(x + w, y + cut);
  paint.lineTo(x + w, y + h - cut);
  paint.lineTo(x + w - cut, y + h);
  paint.lineTo(x + cut, y + h);
  paint.lineTo(x, y + h - cut);
  paint.lineTo(x, y + cut);
  paint.closePath();
}

function paintStationDeck(paint, theme, w, h) {
  paint.fillStyle = theme.floor[0];
  paint.fillRect(0, 0, w, h);
  const base = paint.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, theme.deck[0]);
  base.addColorStop(0.52, theme.deck[1]);
  base.addColorStop(1, theme.deck[2]);
  paint.fillStyle = base;
  paint.fillRect(0, 0, w, h);
  paint.save();
  const deckTexture = gameArt.deck;
  if (deckTexture) {
    paint.globalAlpha = 0.18;
    paint.globalCompositeOperation = 'soft-light';
    paint.drawImage(deckTexture, 0, 0, deckTexture.naturalWidth, deckTexture.naturalHeight, 0, 0, w, h);
    paint.globalCompositeOperation = 'source-over';
    paint.globalAlpha = 1;
  }
  for (let band = 0, row = -52; row < h; band++, row += 103) {
    for (let tile = 0, column = -106 - (band % 2) * 106; column < w; tile++, column += 211) {
      deckPath(paint, column, row, 207, 100, 8);
      paint.fillStyle = (tile + band * 2) % 5 === 0 ? '#9aadb512' : '#03070c10';
      paint.fill();
      paint.lineWidth = 2;
      paint.strokeStyle = '#0308118e';
      paint.stroke();
      paint.fillStyle = '#95b3b521';
      paint.fillRect(column + 13, row + 2, 181, 1);
      paint.fillStyle = '#040910ad';
      paint.fillRect(column + 9, row + 12, 4, 4);
      paint.fillRect(column + 193, row + 85, 4, 4);
      paint.fillStyle = '#a4b7bf4b';
      paint.fillRect(column + 9, row + 12, 4, 1);
      paint.fillRect(column + 193, row + 85, 4, 1);
      const wear = (tile * 37 + band * 17) % 41;
      paint.fillStyle = '#c9ccd01a';
      paint.fillRect(column + 28 + wear, row + 82, 15 + wear / 3, 1);
      paint.fillStyle = '#04081151';
      paint.fillRect(column + 32 + wear, row + 84, 12 + wear / 2, 1);
      if ((tile * 3 + band * 2) % 7 === 0) drawDeckGrille(paint, column + 127, row + 23);
    }
  }

  const pool = paint.createRadialGradient(w * 0.32, h * 0.38, 0, w * 0.32, h * 0.38, Math.max(w, h) * 0.53);
  pool.addColorStop(0, '#9bb7ce26');
  pool.addColorStop(0.65, '#556a8210');
  pool.addColorStop(1, '#0405092f');
  paint.fillStyle = pool;
  paint.fillRect(0, 0, w, h);

  for (const edge of [27, h - 49]) drawDeckChannel(paint, theme, 0, edge, w);
  // Diffuse spill from the edge channels keeps the middle of the arena darker.
  const lighting = paint.createLinearGradient(0, 0, 0, h);
  lighting.addColorStop(0, theme.deckLight);
  lighting.addColorStop(0.23, 'transparent');
  lighting.addColorStop(0.76, 'transparent');
  lighting.addColorStop(1, theme.deckLight);
  paint.fillStyle = lighting;
  paint.fillRect(0, 0, w, h);
  paintSectorLandmark(paint, theme, w, h);
  paint.restore();
}

function drawDeckGrille(paint, x, y) {
  paint.fillStyle = '#77909d33';
  paint.fillRect(x, y, 56, 32);
  paint.fillStyle = '#090e1799';
  paint.fillRect(x + 2, y + 2, 52, 28);
  paint.fillStyle = '#989d9e3b';
  paint.fillRect(x + 4, y + 27, 48, 1);
  for (let slit = 0; slit < 8; slit++) {
    paint.fillStyle = '#161e2a';
    paint.fillRect(x + 6 + slit * 5.5, y + 5, 2, 20);
  }
}

function drawDeckChannel(paint, theme, x, y, w) {
  const trench = paint.createLinearGradient(0, y, 0, y + 20);
  trench.addColorStop(0, '#060a10');
  trench.addColorStop(0.52, '#0b1019');
  trench.addColorStop(1, '#28313b');
  paint.fillStyle = trench;
  paint.fillRect(x, y, w, 20);
  paint.fillStyle = '#a6b0bd48';
  paint.fillRect(x, y + 20, w, 2);

  const glowing = paint.createLinearGradient(0, y + 2, 0, y + 19);
  glowing.addColorStop(0, 'transparent');
  glowing.addColorStop(0.53, theme.deckLight);
  glowing.addColorStop(1, 'transparent');
  paint.fillStyle = glowing;
  paint.fillRect(x + 2, y + 2, w - 4, 17);

  if (theme === sectorThemes.foundry) {
    paint.fillStyle = '#da793666';
    paint.fillRect(x, y + 8, w, 5);
    for (let offset = 4; offset < w - 10; offset += 14) {
      paint.fillStyle = '#11131a';
      paint.fillRect(x + offset, y + 3, 5, 14);
      paint.fillStyle = '#f1a26d61';
      paint.fillRect(x + offset, y + 3, 1, 13);
    }
  } else {
    const interval = theme === sectorThemes.lab ? 96 : 148;
    for (let offset = 14; offset < w - 27; offset += interval) {
      paint.fillStyle = '#090e18';
      paint.fillRect(x + offset, y + 3, 34, 14);
      paint.fillStyle = theme.deckLight;
      paint.fillRect(x + offset + 4, y + 4, 26, 12);
      paint.fillStyle = theme.accent + '99';
      paint.fillRect(x + offset + 7, y + 7, 20, 2);
    }
  }
}

function resizeStationDeck(viewWidth, viewHeight) {
  const rotated = Boolean(portraitView?.matches);
  const landscapeWidth = rotated ? viewHeight : viewWidth;
  const landscapeHeight = rotated ? viewWidth : viewHeight;
  const scale = Math.max(canvas.width / landscapeWidth, height / landscapeHeight);
  const w = Math.ceil(landscapeWidth * scale);
  const h = Math.ceil(landscapeHeight * scale);
  if (deckViewport?.w === w && deckViewport.h === h && deckViewport.rotated === rotated) return;
  deckViewport = { w, h, rotated };
  deckFrame = null;
}

function drawStationDeck(theme) {
  if (stationDeck.hidden) stationDeck.hidden = false;
  const { deck: texture, space } = gameArt;
  if (!deckViewport || (deckFrame?.theme === theme && deckFrame.texture === texture && deckFrame.space === space)) return;
  const { w, h, rotated } = deckViewport;
  stationDeck.width = rotated ? h : w;
  stationDeck.height = rotated ? w : h;
  if (rotated) {
    stationPaint.translate(h, 0);
    stationPaint.rotate(Math.PI / 2);
  }
  paintStationDeck(stationPaint, theme, w, h);
  deckFrame = { theme, texture, space };
}

const coverMargin = 24;
const coverDepth = 7;

function createCoverSprite(wall, theme, texture) {
  const sprite = document.createElement('canvas');
  const w = Math.ceil(wall.width);
  const h = Math.ceil(wall.height);
  sprite.width = w + coverMargin * 2;
  sprite.height = h + coverMargin * 2;
  const paint = sprite.getContext('2d');
  paint.translate(coverMargin, coverMargin);

  paint.save();
  paint.shadowColor = '#020508ed';
  paint.shadowBlur = 13;
  paint.shadowOffsetX = 7;
  paint.shadowOffsetY = 9;
  deckPath(paint, 1, 1, w + 4, h + 4, 4);
  paint.fillStyle = '#060b11';
  paint.fill();
  paint.restore();

  deckPath(paint, 1, 1, w + coverDepth - 1, h + coverDepth - 1, 5);
  const side = paint.createLinearGradient(0, h - 4, 0, h + coverDepth);
  side.addColorStop(0, theme.wall[1]);
  side.addColorStop(1, '#080d16');
  paint.fillStyle = side;
  paint.fill();
  paint.strokeStyle = '#070a10';
  paint.lineWidth = 1.5;
  paint.stroke();

  deckPath(paint, 0, 0, w, h, 4);
  const surface = paint.createLinearGradient(0, 0, w > h ? 0 : w, w > h ? h : 0);
  surface.addColorStop(0, theme.wall[0]);
  surface.addColorStop(0.18, theme.wall[1]);
  surface.addColorStop(0.74, theme.wall[1]);
  surface.addColorStop(1, '#141d27');
  paint.fillStyle = surface;
  paint.fill();
  paint.save();
  paint.clip();
  if (texture) {
    paint.globalAlpha = 0.24;
    paint.globalCompositeOperation = 'soft-light';
    paint.drawImage(texture, 0, 0, texture.naturalWidth, texture.naturalHeight, 0, 0, w, h);
    paint.globalCompositeOperation = 'source-over';
    paint.globalAlpha = 1;
  }
  paint.fillStyle = '#c9e6f38c';
  paint.fillRect(4, 1, w - 8, 1.5);
  paint.fillRect(1, 4, 1.5, h - 8);
  paint.fillStyle = '#02050bc0';
  paint.fillRect(3, h - 3, w - 7, 2);
  paint.fillRect(w - 3, 3, 2, h - 7);

  const horizontal = w >= h;
  if (!horizontal) {
    paint.translate(w, 0);
    paint.rotate(Math.PI / 2);
  }
  const length = horizontal ? w : h;
  const depth = horizontal ? h : w;
  drawCoverModules(paint, theme, length, depth);
  for (const px of [4, length - 12]) {
    paint.fillStyle = theme.accent + '42';
    paint.fillRect(px, depth / 2 - 4, 8, 8);
    paint.fillStyle = theme.accent;
    paint.fillRect(px + 1, depth / 2 - 1, 6, 2);
  }
  paint.restore();
  return sprite;
}

function drawCoverModules(paint, theme, length, depth) {
  const coolant = depth / 2;
  for (let x = 10; x < length - 14; x += 54) {
    const w = Math.min(46, length - x - 8);
    const h = Math.max(4, depth - 10);
    if (theme === sectorThemes.foundry) {
      paint.fillStyle = '#140f14';
      paint.fillRect(x, 5, w, h);
      paint.fillStyle = '#b2684161';
      paint.fillRect(x, coolant - 3, w, 6);
      for (let rib = 2; rib < w - 3; rib += 6) {
        paint.fillStyle = '#332e2d';
        paint.fillRect(x + rib, 5, 4, h);
        paint.fillStyle = '#d1996c8c';
        paint.fillRect(x + rib, 5, 1, h);
      }
    } else if (theme === sectorThemes.lab) {
      deckPath(paint, x, 4, w, h + 2, Math.min(4, w / 3));
      paint.fillStyle = '#456f78';
      paint.fill();
      paint.fillStyle = '#10242f';
      paint.fillRect(x + 4, coolant - 4, w - 8, 8);
      paint.fillStyle = '#7ce4d6';
      paint.fillRect(x + 6, coolant - 1, Math.max(2, w - 15), 2);
      paint.fillStyle = '#a1e2d447';
      paint.fillRect(x + 4, 5, Math.max(1, w - 8), 1);
    } else {
      const chip = 4 + (Math.floor(x / 54) % 3) * 2;
      paint.beginPath();
      paint.moveTo(x, 6);
      paint.lineTo(x + w - chip, 5);
      paint.lineTo(x + w, coolant - 2);
      paint.lineTo(x + w - chip - 3, coolant + 3);
      paint.lineTo(x + w - chip, depth - 6);
      paint.lineTo(x + 3, depth - 5);
      paint.closePath();
      paint.fillStyle = '#534b65';
      paint.fill();
      paint.strokeStyle = '#9a86b5a0';
      paint.lineWidth = 1;
      paint.stroke();
      paint.fillStyle = '#201c2b';
      paint.fillRect(x + 4, coolant + 1, Math.max(0, w - 13), 3);
    }
  }
}

function drawCover(theme) {
  for (const wall of cover) {
    const texture = gameArt.deck;
    let cached = coverSprites.get(wall);
    if (!cached || cached.texture !== texture) {
      cached = { texture, image: createCoverSprite(wall, theme, texture) };
      coverSprites.set(wall, cached);
    }
    ctx.drawImage(cached.image, wall.x - coverMargin, wall.y - coverMargin);
    drawCoverReflection(wall);
    if (wall.health === undefined) continue;
    const horizontal = wall.width > wall.height;
    const length = horizontal ? wall.width : wall.height;
    const bar = (length - 12) * Math.max(0, wall.health / (wall.generator === undefined ? 6 : 7));
    ctx.fillStyle = '#10131d';
    ctx.fillRect(wall.x + 5, wall.y + 5, horizontal ? length - 10 : 4, horizontal ? 4 : length - 10);
    ctx.fillStyle = '#ffc278';
    ctx.fillRect(wall.x + 6, wall.y + 6, horizontal ? bar : 2, horizontal ? 2 : bar);
  }
}

function drawCoverEdges() {
  ctx.save();
  ctx.strokeStyle = '#cbdde8';
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = 1;
  for (const { x, y, width: w, height: h } of cover) {
    // The entire bright outline sits inside the collision rectangle.
    ctx.strokeRect(x + 1.25, y + 1.25, w - 2.5, h - 2.5);
    ctx.fillStyle = '#eef5f7';
    if (w >= h) {
      ctx.fillRect(x + 2.5, y + 5, 3, h - 10);
      ctx.fillRect(x + w - 5.5, y + 5, 3, h - 10);
    } else {
      ctx.fillRect(x + 5, y + 2.5, w - 10, 3);
      ctx.fillRect(x + 5, y + h - 5.5, w - 10, 3);
    }
  }
  ctx.restore();
}

function drawShipShadow(ship, size) {
  const r = size * 1.45;
  ctx.save();
  ctx.globalAlpha = 0.68;
  ctx.drawImage(glowSprite('#01030a'), ship.x + size * 0.24 - r,
    ship.y + size * 0.37 - r * 0.74, r * 2, r * 1.48);
  ctx.restore();
}
