// Zona entry point (first-person build).

import { Controls } from './ui/controls.js';
import { Game } from './game/game3d.js';

const controls = new Controls();
let game = null;

document.getElementById('btn-start').addEventListener('click', () => {
  if (game) return;
  const btn = document.getElementById('btn-start');
  btn.textContent = 'Loading...';
  btn.disabled = true;
  // let the button repaint before the heavy world build
  setTimeout(() => {
    try {
      game = new Game(controls);
      game.init();
      document.getElementById('title').classList.add('hidden');
      document.getElementById('hud').classList.remove('hidden');
    } catch (e) {
      btn.textContent = 'Something went wrong';
      console.error(e);
      throw e;
    }
  }, 50);
});

document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
