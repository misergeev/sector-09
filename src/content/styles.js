const styleParts = { paint: 'Корпус', engine: 'Двигатели', lights: 'Подсветка', decal: 'Эмблема' };
const paintColors = {
  stock: ['Заводской цвет', null], ice: ['Ледяной', '#74dfff'], mint: ['Мята', '#4bffb5'],
  gold: ['Янтарь', '#ffb338'], red: ['Коралл', '#ff5562'], violet: ['Аметист', '#b28aff'],
  pearl: ['Жемчуг', '#edf6ff']
};
const decals = { stock: 'Нет', stripes: 'Полосы', star: 'Звезда', code: '09' };

function readShipStyle(raw) {
  const result = {};
  for (const part of Object.keys(styleParts)) {
    const value = raw?.[part];
    result[part] = typeof value === 'string' && Object.hasOwn(part === 'decal' ? decals : paintColors, value)
      ? value : 'stock';
  }
  return result;
}

export { styleParts, paintColors, decals, readShipStyle };
