import { createBackup, parseBackup, restoreBackup } from '../services/backups.js';
import { state } from '../state.js';

function bindBackups() {
  const file = document.querySelector('#save-file');
  const status = document.querySelector('#save-status');
  document.querySelector('#export-save').addEventListener('click', () => {
    const data = createBackup(state);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], {type:'application/json'}));
    link.download = 'sector-09.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  document.querySelector('#import-save').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const source = file.files[0];
    file.value = '';
    if (!source) return;
    try {
      if (source.size > 1000000) throw Error();
      const data = parseBackup(await source.text());
      if (!confirm('Заменить текущий прогресс и настройки? Игра перезапустится.')) return;
      restoreBackup(data);
      location.reload();
    } catch {
      status.textContent = 'Импорт не удался. Проверьте файл и доступ к хранилищу.';
    }
  });
}

export { bindBackups };
