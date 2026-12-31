import './style.css';
import { Game } from './game.js';

function showFatal(message) {
  const loading = document.getElementById('loading');
  const fill = document.getElementById('loader-fill');
  const text = document.getElementById('loader-text');
  if (fill) fill.style.width = '100%';
  if (text) text.textContent = message;
  if (loading) loading.classList.remove('hidden');
}

try {
  const game = new Game();
  window.__game = game;
  game.boot().catch((err) => {
    console.error(err);
    showFatal('Не удалось запустить игру: ' + (err && err.message ? err.message : err));
  });
} catch (err) {
  console.error(err);
  showFatal('Нужен браузер с WebGL 2 (Chrome, Edge, Firefox). Перезагрузите страницу.');
}
