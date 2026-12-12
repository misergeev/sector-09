const game = require('./harness.cjs');
function simulate(seed, cards) {
  settings.effects = settings.sound = settings.radio = false;
  startRound();
  runSeed = 'bot-' + seed;
  const report = [];
  for (level = 1; level <= 10; level++) {
    startLevel();
    arrival = null;
    let dodges = 0, peak = 0;
    for (let tick = 0; playing && tick < 120 * 90; tick++) {
      if (!(tick % 8)) {
        const {x,y} = player;
        let dx = (width/2-x)/300, dy = (height/2-y)/180, danger = false;
        if (wave.objective === 'capture') {
          dx = (capturePoint.x-x)/65;
          dy = (capturePoint.y-y)/65;
        }
        let bestDistance = Infinity;
        for (const e of enemies) {
          const a=e.x-x,b=e.y-y,d=Math.hypot(a,b)||1;
          const cost=d+(coverIntersection(x,y,a,b,3)<1 ? 900 : 0);
          if (cost < bestDistance) {
            bestDistance=cost;
            keyboardAngle=Math.atan2(b,a);
          }
          if(d<195) {
            dx-=(a+b*0.55)*260/(d*d);
            dy-=(b-a*0.55)*260/(d*d);
            if(d<e.radius+95) danger=true;
          }
        }
        for(const s of enemyShots) {
          const a=x-s.x,b=y-s.y,t=(a*s.vx+b*s.vy)/(s.vx**2+s.vy**2);
          if(t<0 || t>0.38) continue;
          const cross=a*s.vy-b*s.vx;
          if(Math.abs(cross)>55*Math.hypot(s.vx,s.vy)) continue;
          dx+=Math.sign(cross)*s.vy/45;
          dy-=Math.sign(cross)*s.vx/45;
          if(t<0.24) danger=true;
        }
        keys.clear();
        keys.add('KeyK');
        if(Math.abs(dx)>0.22) keys.add(dx>0?'KeyD':'KeyA');
        if(Math.abs(dy)>0.22) keys.add(dy>0?'KeyS':'KeyW');
        if(danger && !dashCooldown && invulnerable<=0) { startDash(); dodges++; }
        peak=Math.max(peak,enemies.length);
      }
      update(1/120);
    }
    report.push([level, +waveTime.toFixed(1), peak, dodges, score, wavesCleared===level?'clear':playing?'timeout':'death']);
    if(wavesCleared!==level) break;
    if (cards && !choices.hidden) {
      // Keep the same map sequence as the control group.
      const pick = choices.children.find(button => upgrades.some(u =>
        isSignatureUpgrade(u) && u.name === button.firstElementChild.textContent));
      (pick ?? choices.firstElementChild)?.click();
    }
  }
  return report;
}
for(let i=1;i<=Number(process.argv[2]||10);i++)
  console.log(JSON.stringify(game()('('+simulate+')('+i+','+process.argv.includes('--cards')+')')));


