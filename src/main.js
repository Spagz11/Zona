// Zona entry point (first-person build).

import { Controls } from './ui/controls.js';
import { Game } from './game/game3d.js';
import { initAudio } from './audio/audio.js';

const controls = new Controls();
let game = null;

document.getElementById('btn-start').addEventListener('click', () => {
  if (game) return;
  initAudio();
  const btn = document.getElementById('btn-start');
  btn.textContent = 'Loading...';
  btn.disabled = true;
  // let the button repaint before the heavy world build
  setTimeout(async () => {
    try {
      game = new Game(controls);
      await game.init((p) => { btn.textContent = `Loading textures ${Math.round(p * 100)}%`; });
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
// iOS sometimes suspends audio; any touch resumes it
document.addEventListener('pointerdown', () => initAudio(), { passive: true });
document.addEventListener('dblclick', (e) => e.preventDefault());

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
