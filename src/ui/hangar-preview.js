import { ships } from '../content/hangar.js';
import { state } from '../state.js';
import { glowSprite } from '../rendering/sprites.js';
import { weapons } from '../weapons.js';
import { drawInspectionShip } from '../rendering/inspection.js';

const bay = { section: 'ships', id: '', angle: -30 };

function drawHangarShip() {
  const canvas = document.querySelector('#bay-ship');
  const angle = bay.angle * Math.PI / 180;
  const ship = ships[bay.section === 'ships' ? bay.id : state.hangar.activeShip];
  const weapon = bay.section === 'weapons' && bay.id ? bay.id : ship.weapon;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const p = canvas.getContext('2d');
  p.clearRect(0, 0, w, h);
  p.save();
  p.translate(w / 2, h / 2);
  const unit = Math.min(w, h) / 82;
  p.scale(unit, unit);
  p.strokeStyle = '#8eddd649';
  p.lineWidth = 0.25;
  for (const r of [31, 37]) {
    p.beginPath();
    p.arc(0, 0, r, 0, Math.PI * 2);
    p.stroke();
  }
  for (let i = 0; i < 60; i++) {
    p.rotate(Math.PI / 30);
    p.fillStyle = i % 5 ? '#72a9b775' : '#9bf3df';
    p.fillRect(0, -37, 0.35, i % 5 ? 1 : 3);
  }
  p.rotate(angle);
  p.drawImage(glowSprite(weapons[weapon].color), -35, -35, 70, 70);
  drawInspectionShip(p, ship, weapon, 11);
  p.restore();
  document.querySelector('#bay-degrees').textContent = bay.angle + '°';
}

export { drawHangarShip, bay };
