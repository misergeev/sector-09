// Secret sorties share the campaign's reachable placement grid.
const secretGoals = {
  uplink: 'Свяжи А и Б за 10 секунд, затем вернись к А за 10 секунд',
  streak: 'Сбей четырёх дронов в одном комбо',
  cipher: 'Посети маяки в порядке кода на экране',
  evade: 'Избегай попаданий 14 секунд подряд',
  beacon: 'Сбей пять дронов, находясь в зоне капсулы'
};

function createSecret(id, points) {
  const nodes = [];
  for (const point of points) {
    if (nodes.every(n => Math.hypot(n.x-point.x, n.y-point.y) > 180)) {
      nodes.push({ ...point, radius: 40 });
    }
    if (nodes.length === 3) break;
  }
  // The placement grid already guarantees clearance. Relax spacing on tight layouts.
  for (const point of points) {
    if (nodes.length === 3) break;
    if (nodes.every(n => Math.hypot(n.x-point.x, n.y-point.y) > 80)) nodes.push({ ...point, radius: 40 });
  }
  const task = { id, nodes, progress: 0, seconds: 0, contact: -1 };
  if (id === 'cipher') task.code = nodes.length >= 3 ? [2, 0, 1, 0, 2] : [0, 1, 0, 1, 0];
  if (id === 'beacon') nodes[0].radius = 90;
  return task;
}

function atNode(player, node) {
  return Math.hypot(player.x-node.x, player.y-node.y) <= node.radius;
}

function stepSecret(task, player, dt, combo) {
  if (task.id === 'evade') {
    task.seconds += dt;
    return task.seconds >= 14;
  }
  if (task.id === 'beacon') return task.progress >= 5;
  if (task.id === 'streak') {
    task.progress = combo;
    return combo >= 4;
  }
  if (task.id === 'uplink') {
    if (task.progress && (task.seconds -= dt) <= 0) task.progress = 0;
    if (atNode(player, task.nodes[task.progress % 2])) {
      task.seconds = 10;
      task.progress++;
    }
    return task.progress === 3;
  }
  const node = task.nodes.findIndex(n => atNode(player, n));
  if (node !== task.contact && node !== -1) {
    task.progress = node === task.code[task.progress] ? task.progress + 1 : Number(node === task.code[0]);
  }
  task.contact = node;
  return task.progress === task.code.length;
}

function secretStatus(task) {
  switch (task.id) {
    case 'uplink': return task.progress ? (task.progress === 1 ? 'Б' : 'А') + ' · ' + Math.ceil(task.seconds) + ' с' : 'К точке А';
    case 'cipher': return task.code.slice(task.progress).map(i => i+1).join(' → ') || 'Готово';
    case 'evade': return Math.max(0, Math.ceil(14-task.seconds)) + ' с без урона';
    case 'beacon': return task.progress + '/5 в зоне';
    case 'streak': return task.progress + '/4 подряд';
  }
}

function drawSecret(task, marker, ctx, width) {
  if (task.id === 'uplink') {
    for (let i=0; i<2; i++) marker(task.nodes[i], i === task.progress % 2 ? '#ffe678' : '#8aa5bb', 6, i ? 'Б' : 'А');
  }
  if (task.id === 'cipher') task.nodes.forEach((point,i) => marker(point, '#a2f4ff', 5, i+1));
  if (task.id === 'beacon') marker(task.nodes[0], '#7effce', 12, 'Капсула');
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#041422ed';
  ctx.fillRect(width/2-160, 90, 320, 38);
  ctx.font = 'bold 21px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe678';
  ctx.fillText(secretStatus(task), width/2, 109);
}

export { secretGoals, createSecret, stepSecret, secretStatus, drawSecret, atNode };
