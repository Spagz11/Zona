// Loads the photo textures (CC0, from Poly Haven) and builds foliage cards:
// spruce branches, pine tufts and grass are drawn in code; leaf clusters and
// ferns are assembled from real photographed leaves.

import * as THREE from '../../lib/three.module.min.js';
import { makeCanvas } from '../render/art.js';
import { mulberry32 } from '../rng.js';

const SURFACES = ['sand', 'metal_plain', 'grass', 'grass2', 'forest', 'forest2', 'dirt', 'gravel', 'asphalt', 'soil', 'planks', 'brick', 'brick2', 'plaster', 'panel', 'canvas',
  'roof_metal', 'roof_rust', 'roof_tiles', 'roof_slate', 'tar', 'floor_wood', 'floor_tile', 'concrete', 'bark_pine', 'bark', 'rock', 'metal_rust', 'metal_green'];
const NORMALS = ['grass', 'forest', 'dirt', 'gravel', 'asphalt', 'planks', 'brick', 'plaster', 'panel', 'roof_metal', 'roof_tiles', 'bark_pine', 'bark', 'rock'];

export const TEX = {};
let aniso = 8;

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

function toTexture(img, srgb) {
  const t = new THREE.Texture(img);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export async function loadTextures(maxAniso, onProgress) {
  aniso = Math.min(8, maxAniso || 8);
  const jobs = [];
  let done = 0;
  const total = SURFACES.length + NORMALS.length + 2;
  const tick = () => { done++; if (onProgress) onProgress(done / total); };
  for (const n of SURFACES) jobs.push(loadImage(`assets/tex/${n}_d.jpg`).then((img) => { TEX[n] = toTexture(img, true); tick(); }));
  for (const n of NORMALS) jobs.push(loadImage(`assets/tex/${n}_n.jpg`).then((img) => { TEX[n + '_n'] = toTexture(img, false); tick(); }));
  let leavesImg, fernImg;
  jobs.push(loadImage('assets/tex/leaves.png').then((i) => { leavesImg = i; tick(); }));
  jobs.push(loadImage('assets/tex/fern.png').then((i) => { fernImg = i; tick(); }));
  await Promise.all(jobs);
  buildFoliage(leavesImg, fernImg);
  return TEX;
}

// ---- Foliage cards ---------------------------------------------------------------
function cardTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Separate the individual leaves in the photo atlas (connected regions of alpha)
function extractSprites(img, minArea) {
  const S = 128;
  const { c, ctx } = makeCanvas(img.width, img.height);
  ctx.drawImage(img, 0, 0);
  const full = ctx.getImageData(0, 0, img.width, img.height).data;
  const k = img.width / S;
  const solid = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) solid[y * S + x] = full[((Math.floor(y * k + k / 2)) * img.width + Math.floor(x * k + k / 2)) * 4 + 3] > 140 ? 1 : 0;
  const seen = new Uint8Array(S * S), boxes = [];
  for (let i = 0; i < S * S; i++) {
    if (!solid[i] || seen[i]) continue;
    let x0 = S, y0 = S, x1 = 0, y1 = 0, area = 0;
    const stack = [i]; seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % S, y = (j / S) | 0;
      area++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      for (const n of [j - 1, j + 1, j - S, j + S]) if (n >= 0 && n < S * S && solid[n] && !seen[n] && Math.abs((n % S) - x) <= 1) { seen[n] = 1; stack.push(n); }
    }
    if (area >= minArea) boxes.push({ x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k, area });
  }
  return { canvas: c, boxes };
}

function leafCluster(sprites, seed, tint) {
  const { c, ctx } = makeCanvas(256, 256);
  const rand = mulberry32(seed);
  // a few twigs
  ctx.strokeStyle = 'rgba(70,55,40,1)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(128, 250); ctx.quadraticCurveTo(128 + (rand() - 0.5) * 120, 150, 40 + rand() * 176, 30 + rand() * 120); ctx.stroke(); }
  const leaves = sprites.boxes.filter((b) => b.w > 20 && b.h > 20 && b.w < 200 && b.h < 200);
  for (let i = 0; i < 90; i++) {
    const b = leaves[Math.floor(rand() * leaves.length)];
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 105;
    const x = 128 + Math.cos(a) * r, y = 120 + Math.sin(a) * r * 0.9;
    const s = (22 + rand() * 18) / Math.max(b.w, b.h);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rand() * Math.PI * 2);
    // vary the colour: shade and, for autumn, yellow/orange
    const t = tint[Math.floor(rand() * tint.length)];
    ctx.filter = t;
    ctx.drawImage(sprites.canvas, b.x, b.y, b.w, b.h, -b.w * s / 2, -b.h * s / 2, b.w * s, b.h * s);
    ctx.restore();
  }
  ctx.filter = 'none';
  return c;
}

function spruceBranch(seed) {
  const { c, ctx } = makeCanvas(256, 128);
  const rand = mulberry32(seed);
  const greens = ['#1f3322', '#26402a', '#2d4a30', '#355536', '#1a2b1d', '#3d5f3a'];
  const twig = (x0, y0, x1, y1, w) => {
    ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(len / 1.6);
    for (let i = 0; i < n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const nl = (5 + rand() * 4) * (1 - t * 0.5);
      for (const side of [-1, 1]) {
        const a = Math.atan2(y1 - y0, x1 - x0) + side * (0.9 + rand() * 0.5);
        ctx.strokeStyle = greens[Math.floor(rand() * greens.length)]; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * nl, y + Math.sin(a) * nl); ctx.stroke();
      }
    }
  };
  twig(4, 64, 250, 70, 3);
  for (let i = 0; i < 11; i++) {
    const t = 0.08 + i * 0.08, x = 4 + 246 * t, y = 64 + 6 * t;
    const len = (1 - t) * 70 + 15;
    twig(x, y, x + len * 0.7, y - len * (0.45 + rand() * 0.2), 1.5);
    twig(x, y, x + len * 0.7, y + len * (0.45 + rand() * 0.2), 1.5);
  }
  return c;
}

function pineTuft(seed) {
  const { c, ctx } = makeCanvas(128, 128);
  const rand = mulberry32(seed);
  for (let t = 0; t < 7; t++) {
    const cx = 20 + rand() * 88, cy = 20 + rand() * 88;
    for (let i = 0; i < 60; i++) {
      const a = rand() * Math.PI * 2, l = 10 + rand() * 18;
      ctx.strokeStyle = ['#2a4228', '#34502e', '#3e5c36', '#24381f'][Math.floor(rand() * 4)]; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); ctx.stroke();
    }
  }
  return c;
}

function grassBlades(seed, dry) {
  const { c, ctx } = makeCanvas(128, 128);
  const rand = mulberry32(seed);
  for (let i = 0; i < 70; i++) {
    const x = 4 + rand() * 120, h = 40 + rand() * 85, lean = (rand() - 0.5) * 30;
    const g = ctx.createLinearGradient(0, 128, 0, 128 - h);
    const top = dry && rand() < 0.5 ? '#a49660' : ['#6c7f3e', '#788c46', '#5e7336', '#83924c'][Math.floor(rand() * 4)];
    g.addColorStop(0, '#2c3a1e'); g.addColorStop(1, top);
    ctx.strokeStyle = g; ctx.lineWidth = 1.5 + rand() * 1.5;
    ctx.beginPath(); ctx.moveTo(x, 128); ctx.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); ctx.stroke();
  }
  return c;
}

function fernCard(img) {
  const sp = extractSprites(img, 30);
  const b = sp.boxes.sort((a, b2) => b2.area - a.area)[0];
  const { c, ctx } = makeCanvas(128, 256);
  if (b) ctx.drawImage(sp.canvas, b.x, b.y, b.w, b.h, 0, 0, 128, 256);
  return c;
}

function buildFoliage(leavesImg, fernImg) {
  const sprites = extractSprites(leavesImg, 12);
  const green = ['brightness(0.7) saturate(0.9)', 'brightness(0.85)', 'brightness(0.6) saturate(0.8)', 'brightness(0.95) saturate(0.9)'];
  const autumn = ['brightness(0.8) hue-rotate(-35deg) saturate(1.2)', 'brightness(0.9) hue-rotate(-55deg) saturate(1.3)', 'brightness(0.65)', 'brightness(0.75) hue-rotate(-20deg)'];
  TEX.leaves_green = cardTex(leafCluster(sprites, 11, green));
  TEX.leaves_autumn = cardTex(leafCluster(sprites, 12, autumn));
  TEX.leaves_birch = cardTex(leafCluster(sprites, 13, ['brightness(0.95) saturate(0.85) hue-rotate(-10deg)', 'brightness(1.05) hue-rotate(-30deg) saturate(1.2)', 'brightness(0.8)']));
  TEX.spruce = cardTex(spruceBranch(21));
  TEX.pine = cardTex(pineTuft(22));
  TEX.grass_card = cardTex(grassBlades(23, false));
  TEX.grass_dry = cardTex(grassBlades(24, true));
  TEX.fern_card = cardTex(fernCard(fernImg));
  // birch bark: white with dark marks
  const { c, ctx } = makeCanvas(64, 128);
  ctx.fillStyle = '#d8d6cc'; ctx.fillRect(0, 0, 64, 128);
  const r = mulberry32(31);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = r() < 0.7 ? '#2a2826' : '#8a8478'; ctx.fillRect(r() * 64, r() * 128, 4 + r() * 18, 1 + r() * 3); }
  const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; bt.wrapS = bt.wrapT = THREE.RepeatWrapping;
  TEX.bark_birch = bt;
}
