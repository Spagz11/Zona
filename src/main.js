// Zona entry point: sets up the Phaser game, controls and offline support.

import { GameScene } from './game/GameScene.js';
import { Controls } from './ui/controls.js';

const dpr = () => Math.min(window.devicePixelRatio || 1, 3);
const size = () => ({ w: Math.round(window.innerWidth * dpr()), h: Math.round(window.innerHeight * dpr()) });

const controls = new Controls();
let game = null;

function startGame() {
  const { w, h } = size();
  game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: w,
    height: h,
    backgroundColor: '#0d0f0c',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    disableContextMenu: true,
    banner: false,
    fps: { target: 60 },
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr() },
    input: { activePointers: 3 },
    scene: [],
  });
  game.scene.add('game', GameScene, true, { controls });
  window.__zona = game;

  const onResize = () => {
    const s = size();
    game.scale.resize(s.w, s.h);
    game.scale.setZoom(1 / dpr());
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
}

document.getElementById('btn-start').addEventListener('click', () => {
  document.getElementById('title').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  if (!game) startGame();
});

// Stop iOS pinch-zoom and double-tap zoom gestures
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// Offline support
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
