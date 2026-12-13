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

export { deckPath };
