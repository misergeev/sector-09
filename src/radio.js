import { state } from './state.js';
import { playSound } from './audio.js';
import { flightInfo } from './content/flights.js';
import { portraitView, arenaBounds, ctx } from './dom.js';
import { effectsActive } from './systems/feedback.js';

// Each sortie has a dispatch. Boss contacts and pilot replies follow the 25 missions.
const transmissions = [
  ["Лира", "Патруль пропал с радаров. Девятый, слышишь меня?"],
  ["Лира", "Держи станцию. Я почти разобрала запись патруля."],
  ["Девятый", "Нашёл обломки. Бортовой журнал разлетелся на части."],
  ["Лира", "Дроны сменили частоту. Дай мне время засечь источник."],
  ["Девятый", "Вижу Стража. На нём опознавательные знаки патруля."],
  ["Лира", "Код Стража ведёт к рудникам. Проверь пояс астероидов."],
  ["Девятый", "Цех пустой. А со стапелей всё ещё сходят дроны."],
  ["Лира", "Нужны навигационные модули. Выход через грузовой шлюз."],
  ["Девятый", "Вижу терминал реактора. Захожу между разрядами."],
  ["Лира", "Рой вывозит оборудование. Перехвати командира."],
  ["Девятый", "Прыжок вслепую. Датчики молчат. Лира, приём!"],
  ["Лира", "Слышу тебя через ретранслятор. Не дай им его разбить."],
  ["Девятый", "На карте две одинаковые звезды. Отключаю ложные маяки."],
  ["Лира", "У порталов скопился целый флот. Нам нужен коридор."],
  ["Девятый", "Нашёл источник помех. Это Призма."],
  ["Лира", "За звездой прячется верфь. Сними охрану с орбиты."],
  ["Девятый", "Ключ разбит на фрагменты. Соберу их по пути к шлюзу."],
  ["Лира", "Ключ принят. Прикрой передатчик, пока идёт копирование."],
  ["Девятый", "Вижу контур верфи. Начинаю с генераторов."],
  ["Лира", "Зенит перекрыл выход из дока. Берегись перекрёстного огня."],
  ["Девятый", "Лира, это наш флот! Слышу маяки спасательных капсул."],
  ["Лира", "Спасатели на подходе. Расчисти им путь через пояс."],
  ["Девятый", "Нашёл питание внешнего щита. Захожу на реактор."],
  ["Лира", "Остались узлы связи. Отключи их, и рой ослепнет."],
  ["Девятый", "Вижу корабль-матку. Лира, уводи спасателей."],
  ["Лира", "В щите Стража есть разрыв. Следи за зелёной дугой."],
  ["Девятый", "После залпа щит открыт. Бью по ангарам."],
  ["Лира", "Вижу линии наведения. Уходи в просвет между лучами!"],
  ["Девятый", "У Зенита две батареи. Начну с одной стороны."],
  ["Лира", "Спасатели вышли. Можешь бить по боевым отсекам."],
  ["Лира", "Девятый, вижу подкрепление на флангах!"],
  ["Девятый", "Осталась четверть корпуса. Иду на последний заход."],
  ["Девятый", "Слышу тебя, Лира. Иду по следу патруля."],
  ["Лира", "Девятый, я здесь. Держись, восстанавливаю навигацию."],
  ["Лира", "Сигнал приняла. Спасатели уже в пути."]
];


function stopRadio() {
  state.runtime.radioVoice?.pause();
  state.runtime.radioVoice = null;
  state.runtime.radioMessage = null;
}

function syncRadio(paused) {
  if (!state.runtime.radioMessage) return;
  if (!state.run.playing || state.run.gameMode !== 'campaign') return stopRadio();
  if (!state.runtime.radioVoice) return;
  if (!state.settings.sound || !state.settings.radio || !state.settings.volume) {
    state.runtime.radioVoice.pause();
    state.runtime.radioVoice = null;
    return;
  }
  state.runtime.radioVoice.volume = state.settings.volume;
  if (paused && !state.runtime.radioVoice.paused) {
    state.runtime.radioVoice.pause();
    state.runtime.radioMessage.resume = true;
  } else if (!paused && state.runtime.radioMessage.resume) {
    state.runtime.radioMessage.resume = false;
    state.runtime.radioVoice.play().catch(() => {});
  }
}

function transmit(id) {
  if (state.run.gameMode !== 'campaign' || !state.run.playing) return;
  stopRadio();
  const [speaker, text] = transmissions[id];
  state.runtime.radioMessage = { speaker, text, remaining: 5.2 };
  if (!state.settings.sound || !state.settings.radio || !state.settings.volume || !window.Audio) return;
  playSound('radio');
  state.runtime.radioVoice = new window.Audio('assets/radio/' + id + '.mp3');
  state.runtime.radioVoice.volume = state.settings.volume;
  state.runtime.radioVoice.play().catch(() => {}); // Captions remain available if playback is blocked.
}

function stepRadio(dt) {
  if (state.run.gameMode !== 'campaign') return;
  if (state.runtime.radioMessage && (state.runtime.radioMessage.remaining -= dt) <= 0) stopRadio();
  if (state.run.waveTime >= 0.25 && state.run.waveTime - dt < 0.25 && !state.runtime.radioMessage) {
    if (state.run.sortie <= 25) transmit(state.run.sortie - 1);
    else state.runtime.radioMessage = { speaker: 'Закрытый канал', text: flightInfo().story, remaining: 5.2 };
  }
  const reply = { 1: 32, 11: 33, 21: 34 }[state.run.sortie];
  if (reply && state.run.waveTime >= 5.8 && state.run.waveTime - dt < 5.8 && !state.runtime.radioMessage) transmit(reply);
}

function drawRadio(width, screenHeight, inset) {
  const { speaker, text } = state.runtime.radioMessage;
  const accent = speaker === 'Лира' ? '#78e8ff' : '#ffda91';
  const w = Math.min(660, width - 36);
  const x = (width - w) / 2;
  const pilotY = portraitView?.matches ? state.player.x - arenaBounds.left : state.player.y;
  const y = pilotY > screenHeight * 0.67 ? inset + (state.run.waveTime < 2.7 ? 165 : 90) : screenHeight - 166;
  ctx.save();
  ctx.fillStyle = '#04101de8';
  ctx.fillRect(x, y, w, 67);
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, 4, 67);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px system-ui';
  ctx.fillText('СВЯЗЬ  /  ' + speaker.toUpperCase(), x + 17, y + 23);
  for (let i = 0; i < 13; i++) {
    const h = 3 + 10 * Math.abs(Math.sin(i * 1.7 + (effectsActive() ? state.run.waveTime * 9 : 0)));
    ctx.fillRect(x + w - 80 + i * 5, y + 17 - h / 2, 2, h);
  }
  ctx.fillStyle = '#eef8ff';
  ctx.font = '18px system-ui';
  ctx.fillText(text, x + 17, y + 49, w - 34);
  ctx.restore();
}

export { stopRadio, syncRadio, transmit, stepRadio, drawRadio };
