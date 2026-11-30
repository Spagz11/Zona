// Small details that make the world feel abandoned: litter, debris, plants,
// ivy, puddles and so on. All drawn straight into chunk canvases.

import { hash2 } from '../rng.js';
import { makeCanvas } from './art.js';

function px(ctx, x, y, c, w = 1, h = 1) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
function shadow(ctx, x, y, w, h, a = 0.25) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(Math.round(x) + 1, Math.round(y) + 1, w, h); }
const pickc = (arr, r) => arr[Math.floor(r * 1000) % arr.length];

// Draw one decal. x/y are the centre in canvas pixels, r a stable random 0..1.
export function drawDecal(ctx, kind, x, y, r) {
  const vert = r * 7 % 1 < 0.5;
  switch (kind) {
    case 'paper': {
      const c = pickc(['#d8d4c4', '#c8c2ae', '#e0dccd', '#b8b29e'], r);
      shadow(ctx, x - 2, y - 2, 4, 3, 0.15); px(ctx, x - 2, y - 2, c, vert ? 3 : 4, vert ? 4 : 3); px(ctx, x - 1, y - 1, '#8a8676', 2, 1);
      break;
    }
    case 'papers':
      for (let i = 0; i < 4; i++) drawDecal(ctx, 'paper', x + (hash2(r * 99, i, 1) - 0.5) * 10, y + (hash2(i, r * 99, 2) - 0.5) * 8, hash2(i, r * 77, 3));
      break;
    case 'can': {
      const c = pickc(['#8a3a2a', '#6a7a7e', '#a8a08a', '#3a5a7a'], r);
      shadow(ctx, x - 1, y - 1, vert ? 2 : 3, vert ? 3 : 2); px(ctx, x - 1, y - 1, c, vert ? 2 : 3, vert ? 3 : 2); px(ctx, x - 1, y - 1, '#c8c8c0', 1, 1);
      break;
    }
    case 'bottle': {
      const c = pickc(['#3a5a32', '#5a3a1e', '#7a8a6a'], r);
      const w = vert ? 2 : 5, h = vert ? 5 : 2;
      shadow(ctx, x - 1, y - 1, w, h); px(ctx, x - 1, y - 1, c, w, h); px(ctx, x - 1, y - 1, '#a8c0a0', 1, 1);
      break;
    }
    case 'bag': {
      shadow(ctx, x - 2, y - 2, 5, 4, 0.15);
      px(ctx, x - 2, y - 2, '#c8c8c2', 5, 4); px(ctx, x - 1, y - 1, '#a8a8a2', 2, 1); px(ctx, x + 1, y, '#e0e0da', 1, 1);
      break;
    }
    case 'trashbag': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 1, y + 2, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#18191a'; ctx.beginPath(); ctx.ellipse(x, y, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      px(ctx, x - 3, y - 2, '#3a3c3e', 2, 1); px(ctx, x - 1, y - 3, '#2e3032', 2, 1); px(ctx, x + 3, y - 4, '#2a2b2c', 2, 2);
      break;
    }
    case 'tire': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x + 1, y + 2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a2a28'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a4a46'; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'box': {
      shadow(ctx, x - 3, y - 3, 7, 6, 0.3);
      px(ctx, x - 3, y - 3, '#5a4630', 7, 6); px(ctx, x - 2, y - 2, '#9a7c54', 5, 4); px(ctx, x - 2, y - 1, '#7a6040', 5, 1); px(ctx, x + 2, y - 4, '#9a7c54', 3, 2);
      break;
    }
    case 'planks': {
      const w = vert ? 2 : 12, h = vert ? 12 : 2;
      for (let i = 0; i < 2; i++) {
        const ox = vert ? x - 3 + i * 3 : x - 6 + i, oy = vert ? y - 6 + i : y - 3 + i * 3;
        shadow(ctx, ox, oy, w, h, 0.3); px(ctx, ox, oy, '#6a5034', w, h); px(ctx, ox, oy, '#86684a', vert ? 1 : w, vert ? h : 1);
      }
      break;
    }
    case 'leaves':
      for (let i = 0; i < 9; i++) px(ctx, x + (hash2(r * 99, i, 4) - 0.5) * 10, y + (hash2(i, r * 99, 5) - 0.5) * 7, pickc(['#9a6a2a', '#a8873a', '#7a4a24', '#8a5a26'], hash2(i, r * 33, 6)), 2, 1);
      break;
    case 'puddle': {
      ctx.fillStyle = 'rgba(24,34,40,0.55)';
      ctx.beginPath(); ctx.ellipse(x, y, 6 + r * 6, 3 + r * 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 4, y + 2, 4, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      px(ctx, x - 3, y - 1, 'rgba(140,160,170,0.35)', 4, 1);
      break;
    }
    case 'oil': {
      ctx.fillStyle = 'rgba(8,8,6,0.45)';
      ctx.beginPath(); ctx.ellipse(x, y, 5 + r * 4, 3 + r * 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x - 3, y + 2, 2, 1.5, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'glass':
      for (let i = 0; i < 6; i++) px(ctx, x + (hash2(r * 99, i, 7) - 0.5) * 10, y + (hash2(i, r * 99, 8) - 0.5) * 8, i % 2 ? '#a8c4cc' : '#7a9aa4');
      break;
    case 'clothes': {
      const c = pickc(['#5a4a6a', '#6a3a32', '#3a5a4a', '#8a8070', '#3a4a6a'], r);
      shadow(ctx, x - 3, y - 2, 7, 5, 0.2);
      px(ctx, x - 3, y - 2, c, 6, 4); px(ctx, x, y - 3, c, 4, 2); px(ctx, x - 2, y - 1, 'rgba(255,255,255,0.12)', 3, 1); px(ctx, x - 1, y + 1, 'rgba(0,0,0,0.25)', 4, 1);
      break;
    }
    case 'plates':
      for (let i = 0; i < 5; i++) px(ctx, x + (hash2(r * 99, i, 9) - 0.5) * 8, y + (hash2(i, r * 99, 10) - 0.5) * 6, i % 2 ? '#d6d2c4' : '#b8b4a6', 2, 1);
      break;
    case 'blood': {
      ctx.fillStyle = 'rgba(70,14,10,0.5)';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + (hash2(r * 99, i, 11) - 0.5) * 9, y + (hash2(i, r * 99, 12) - 0.5) * 7, 1 + hash2(i, i, r * 50) * 2.5, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'rubble':
      for (let i = 0; i < 6; i++) { const ox = x + (hash2(r * 99, i, 13) - 0.5) * 10, oy = y + (hash2(i, r * 99, 14) - 0.5) * 8; shadow(ctx, ox, oy, 2, 2, 0.3); px(ctx, ox, oy, i % 2 ? '#7a776c' : '#8e8a7e', 2, 2); }
      break;
    case 'dirt': {
      ctx.fillStyle = 'rgba(60,46,30,0.35)';
      ctx.beginPath(); ctx.ellipse(x, y, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'books':
      for (let i = 0; i < 3; i++) { const ox = x - 4 + i * 3, oy = y - 2 + (i % 2); shadow(ctx, ox, oy, 3, 4, 0.25); px(ctx, ox, oy, pickc(['#7a3a2a', '#3a5a6a', '#6a6a3a', '#5a3a5a'], hash2(i, r * 9, 15)), 3, 4); }
      break;
    case 'weeds': {
      for (let i = 0; i < 7; i++) {
        const ox = x + (hash2(r * 99, i, 16) - 0.5) * 6, oy = y + (hash2(i, r * 99, 17) - 0.5) * 6;
        px(ctx, ox, oy, i % 2 ? '#5d6b36' : '#46522a', 1, 2); px(ctx, ox + 1, oy - 1, '#6e7c40');
      }
      break;
    }
    case 'tallgrass': {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x + 1, y + 2, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 22; i++) {
        const a = hash2(r * 99, i, 18) * Math.PI * 2, d = hash2(i, r * 99, 19) * 6;
        const ox = x + Math.cos(a) * d, oy = y + Math.sin(a) * d * 0.8;
        px(ctx, ox, oy, pickc(['#6a7640', '#56622f', '#7a843f', '#4a5428', '#8a8a48'], hash2(i, r * 41, 20)), 1, 2);
      }
      break;
    }
    case 'fern': {
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(x + 1, y + 2, 6, 0, Math.PI * 2); ctx.fill();
      const n = 6;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r * 3;
        for (let d = 1; d < 7; d++) {
          const ox = x + Math.cos(a) * d, oy = y + Math.sin(a) * d;
          px(ctx, ox, oy, d < 3 ? '#3e5226' : d < 5 ? '#4e6630' : '#5e7a38');
          if (d % 2 === 0) px(ctx, ox + Math.cos(a + 1.5), oy + Math.sin(a + 1.5), '#47602c');
        }
      }
      break;
    }
    case 'log': {
      const L = 18 + Math.floor(r * 8);
      if (vert) {
        shadow(ctx, x - 2, y - L / 2, 5, L, 0.35);
        px(ctx, x - 2, y - L / 2, '#3a2a1a', 5, L); px(ctx, x - 1, y - L / 2, '#5a4430', 3, L);
        for (let i = 2; i < L; i += 3) px(ctx, x - 1, y - L / 2 + i, '#4a3624', 2, 1);
        px(ctx, x - 2, y - L / 2, '#8a7050', 5, 2); px(ctx, x - 1, y - L / 2, '#a88a62', 3, 1);
        px(ctx, x - 1, y - 2, '#4a6a2a', 2, 3);
      } else {
        shadow(ctx, x - L / 2, y - 2, L, 5, 0.35);
        px(ctx, x - L / 2, y - 2, '#3a2a1a', L, 5); px(ctx, x - L / 2, y - 1, '#5a4430', L, 3);
        for (let i = 2; i < L; i += 3) px(ctx, x - L / 2 + i, y - 1, '#4a3624', 1, 2);
        px(ctx, x + L / 2 - 2, y - 2, '#8a7050', 2, 5); px(ctx, x + L / 2 - 1, y - 1, '#a88a62', 1, 3);
        px(ctx, x - 2, y - 2, '#4a6a2a', 3, 2);
      }
      break;
    }
    case 'stump': {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(x + 1, y + 2, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a7050'; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      px(ctx, x - 1, y - 1, '#6a5438', 2, 2); px(ctx, x - 3, y + 2, '#4a6a2a', 2, 1);
      break;
    }
    case 'rock': {
      const w = 6 + Math.floor(r * 6), h = 4 + Math.floor(r * 4);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 2, w / 2 + 1, h / 2 + 1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4e4c46'; ctx.beginPath(); ctx.ellipse(x, y, w / 2 + 0.5, h / 2 + 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#76736a'; ctx.beginPath(); ctx.ellipse(x - 0.5, y - 0.5, w / 2 - 0.5, h / 2 - 0.5, 0, 0, Math.PI * 2); ctx.fill();
      px(ctx, x - w / 4, y - h / 4, '#929086', 2, 1);
      px(ctx, x + 1, y + h / 4 - 1, '#4a5e2a', 2, 1);
      break;
    }
    case 'firewood': {
      shadow(ctx, x - 6, y - 3, 12, 7, 0.35);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - (j === 2 ? 1 : 0); i++) {
        const ox = x - 6 + i * 3 + (j === 2 ? 1.5 : 0), oy = y - 3 + j * 2;
        px(ctx, ox, oy, '#3a2a1a', 3, 3); px(ctx, ox + 0.5, oy + 0.5, '#a08060', 2, 2);
      }
      break;
    }
    case 'casings':
      for (let i = 0; i < 4; i++) px(ctx, x + (hash2(r * 99, i, 21) - 0.5) * 8, y + (hash2(i, r * 99, 22) - 0.5) * 6, '#b8983a', 1, 1);
      break;
  }
}

// Ivy on an exterior wall tile. outside: bitmask of directions that face outdoors.
export function drawIvy(ctx, x, y, outside, tx, ty, amount) {
  const greens = ['#2e4a1e', '#3a5a24', '#4a6a2c', '#5a7a34', '#26401a'];
  const n = Math.floor(10 + amount * 18);
  for (let i = 0; i < n; i++) {
    const a = hash2(tx * 31 + i, ty, 41), b = hash2(tx, ty * 31 + i, 42);
    // on the wall beam
    px(ctx, x + a * 16, y + 5 + b * 6, greens[i % greens.length], 1 + (i % 2), 1);
  }
  // spilling onto the ground on the outdoor side
  for (let i = 0; i < n / 2; i++) {
    const a = hash2(tx * 13 + i, ty, 43), b = hash2(tx, ty * 13 + i, 44);
    const c = greens[(i + 2) % greens.length];
    if (outside & 1) px(ctx, x + a * 16, y + 1 + b * 4, c, 2, 1);
    if (outside & 4) px(ctx, x + a * 16, y + 11 + b * 4, c, 2, 1);
    if (outside & 8) px(ctx, x + 1 + b * 4, y + a * 16, c, 1, 2);
    if (outside & 2) px(ctx, x + 11 + b * 4, y + a * 16, c, 1, 2);
  }
}

// Animated static for TVs that are still on, plus a soft light glow texture
export function makeTvTextures(scene) {
  const frames = 4;
  const { c, ctx } = makeCanvas(10 * frames, 6);
  for (let f = 0; f < frames; f++) for (let y = 0; y < 6; y++) for (let x = 0; x < 10; x++) {
    const v = 90 + Math.floor(hash2(x + f * 10, y, 99) * 150);
    ctx.fillStyle = `rgb(${v},${v},${v + 12})`;
    ctx.fillRect(f * 10 + x, y, 1, 1);
  }
  if (scene.textures.exists('tvstatic')) scene.textures.remove('tvstatic');
  scene.textures.addSpriteSheet('tvstatic', c, { frameWidth: 10, frameHeight: 6 });

  const g = makeCanvas(64, 64);
  const grad = g.ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(170,190,220,0.55)');
  grad.addColorStop(1, 'rgba(170,190,220,0)');
  g.ctx.fillStyle = grad; g.ctx.fillRect(0, 0, 64, 64);
  if (scene.textures.exists('glow')) scene.textures.remove('glow');
  scene.textures.addCanvas('glow', g.c);
}
