import { rerollButton, dailyBoard, playAgainButton, title, message, overlay, resultActions } from '../dom.js';
import { showDaily } from './hud.js';
import { state } from '../state.js';

function showResults({ timed, left, failure, victory, rows }) {
  rerollButton.hidden = true;
  dailyBoard.hidden = !rows;
  if (rows) showDaily(rows);
  const campaign = state.run.gameMode === 'campaign';
  const back = document.querySelector('#back-galaxy');
  back.hidden = !campaign;
  playAgainButton.textContent = campaign ? 'Повторить' : 'Играть снова';
  playAgainButton.classList.toggle('secondary', campaign && victory);
  title.textContent = victory ? (state.run.sortie === 25 ? 'Кампания завершена' : 'Миссия выполнена') :
    timed ? 'Время вышло' : left ? 'Забег завершён' : 'Сектор потерян';
  message.textContent = failure;
  overlay.setAttribute('data-loss', String(!timed && !left && !victory));
  document.querySelector('#result-level').textContent = campaign ? state.run.sortie : state.run.level;
  document.querySelector('#result-score').textContent = state.run.score;
  document.querySelector('#result-best').textContent = state.run.best;
  document.querySelector('#result-credits').textContent = '+' + (state.hangar.credits - state.run.runStartCredits);
  document.querySelector('#result-stats').hidden = false;
  resultActions.hidden = false;
  overlay.hidden = false;
  (victory ? back : playAgainButton).focus();
}

export { showResults };
