import { stopInput } from '../core/flight.js';
import { state } from '../state.js';
import { interruptTitle, restartWarning, resumeButton, restartButton, pauseBuild, interrupt, canvas } from '../dom.js';
import { updateBuildPanel } from './build-panel.js';

function showInterrupt(action = 'pause') {
  stopInput();
  state.run.interruptAction = action;
  const confirming = action !== 'pause';
  interruptTitle.textContent = action === 'restart' ? 'Начать заново?' : action === 'leave' ? 'Завершить забег?' : 'Пауза';
  restartWarning.hidden = !confirming;
  restartWarning.textContent = state.run.gameMode === 'lab' ? 'Прогресс тестов не сохраняется.' : action === 'leave' ? 'Кредиты за этот забег будут начислены.' : 'Текущий забег будет сброшен.';
  resumeButton.textContent = confirming ? 'Отмена' : 'Продолжить';
  restartButton.hidden = action !== 'restart';
  document.querySelector('#settings-pause').hidden = confirming;
  document.querySelector('#leave-run').hidden = confirming;
  document.querySelector('#confirm-leave').hidden = action !== 'leave';
  pauseBuild.hidden = confirming || !state.player.build;
  if (!pauseBuild.hidden) updateBuildPanel(document.querySelector('#pause-stats'));
  if (!interrupt.open) interrupt.showModal();
  resumeButton.focus();
}

function closeInterrupt() {
  state.run.interruptAction = 'pause';
  interrupt.close();
  state.runtime.previousFrame = performance.now();
  if (state.run.playing) canvas.focus({ preventScroll: true });
}

function dismissInterrupt() {
  if (state.run.interruptAction !== 'pause' && state.run.returnToPause) showInterrupt();
  else closeInterrupt();
}

export { showInterrupt, closeInterrupt, dismissInterrupt };
