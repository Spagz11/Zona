// Procedural textures and shared materials for the 3D world.
// Everything is generated in code; textures are low-res and crisp for a
// gritty low-poly look.

import * as THREE from '../../lib/three.module.min.js';
import { makeCanvas } from '../render/art.js';
import { mulberry32, valueNoise } from '../rng.js';

export const shared = { time: { value: 0 }, wind: { value: 0.5 } };

let anisotropy = 4;
export function setAnisotropy(a) { anisotropy = a; }

export function canvasTex(canvas, { repeat = true, nearest = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseFill(ctx, w, h, base, vary, seed, scale = 6) {
  const img = ctx.createImageData(w, h);
  const r = mulberry32(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = valueNoise(x / scale, y / scale, seed) * 0.6 + r() * 0.4;
    const f = 1 + (n - 0.5) * vary;
    const i = (y * w + x) * 4;
    img.data[i] = base[0] * f; img.data[i + 1] = base[1] * f; img.data[i + 2] = base[2] * f; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

// ---- Surface textures (each covers 1 x 1 metre) ---------------------------
function woodWall() {
  const { c, ctx } = makeCanvas(32, 32);
  const r = mulberry32(5);
  for (let b = 0; b < 4; b++) {
    const tone = 0.85 + r() * 0.3;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 32; x++) {
      const g = 0.92 + valueNoise(x / 5, (b * 8 + y) / 1.5, 3) * 0.16;
      const v = Math.floor(200 * tone * g);
      ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, b * 8 + y, 1, 1);
    }
    ctx.fillStyle = 'rgb(90,90,90)'; ctx.fillRect(0, b * 8 + 7, 32, 1);
    ctx.fillStyle = 'rgb(230,230,230)'; ctx.fillRect(0, b * 8, 32, 1);
  }
  return c;
}
function brickWall() {
  const { c, ctx } = makeCanvas(64, 64);
  ctx.fillStyle = 'rgb(150,150,145)'; ctx.fillRect(0, 0, 64, 64);
  const r = mulberry32(9);
  for (let row = 0; row < 13; row++) {
    const y = row * 5, off = row % 2 ? 6 : 0;
    for (let x = -12 + off; x < 64; x += 12) {
      const v = 170 + Math.floor(r() * 70);
      ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x + 1, y + 1, 11, 4);
      ctx.fillStyle = `rgb(${v + 15},${v + 15},${v + 15})`; ctx.fillRect(x + 1, y + 1, 11, 1);
    }
  }
  return c;
}
function plasterWall() {
  const { c, ctx } = makeCanvas(32, 32);
  noiseFill(ctx, 32, 32, [225, 225, 225], 0.18, 21, 5);
  ctx.fillStyle = 'rgba(80,70,60,0.25)'; ctx.fillRect(3, 20, 1, 8); ctx.fillRect(4, 25, 3, 1);
  return c;
}
function panelWall() {
  const { c, ctx } = makeCanvas(64, 64);
  noiseFill(ctx, 64, 64, [210, 210, 205], 0.22, 31, 4);
  ctx.fillStyle = 'rgb(120,120,115)'; ctx.fillRect(0, 63, 64, 1); ctx.fillRect(63, 0, 1, 64);
  return c;
}
function corrugated() {
  const { c, ctx } = makeCanvas(32, 32);
  for (let x = 0; x < 32; x++) {
    const v = [235, 200, 160, 200][x % 4];
    for (let y = 0; y < 32; y++) {
      const n = valueNoise(x / 6, y / 6, 41);
      ctx.fillStyle = `rgb(${v * (0.85 + n * 0.3)},${v * (0.85 + n * 0.3)},${v * (0.85 + n * 0.3)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
function shingles() {
  const { c, ctx } = makeCanvas(32, 32);
  const r = mulberry32(51);
  for (let row = 0; row < 8; row++) for (let i = -1; i < 5; i++) {
    const v = 170 + Math.floor(r() * 70);
    const x = i * 8 + (row % 2 ? 4 : 0);
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, row * 4, 8, 4);
    ctx.fillStyle = 'rgb(90,90,90)'; ctx.fillRect(x, row * 4 + 3, 8, 1); ctx.fillRect(x, row * 4, 1, 4);
  }
  return c;
}
function tarRoof() {
  const { c, ctx } = makeCanvas(32, 32);
  noiseFill(ctx, 32, 32, [200, 200, 195], 0.3, 61, 3);
  return c;
}
function grit() {
  const { c, ctx } = makeCanvas(32, 32);
  noiseFill(ctx, 32, 32, [235, 235, 235], 0.22, 71, 3);
  return c;
}
function bark() {
  const { c, ctx } = makeCanvas(16, 32);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 32; y++) {
    const n = valueNoise(x / 1.5, y / 6, 81);
    const v = 150 + n * 100;
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, y, 1, 1);
  }
  return c;
}
function leaves() {
  const { c, ctx } = makeCanvas(32, 32);
  const r = mulberry32(91);
  noiseFill(ctx, 32, 32, [200, 200, 200], 0.25, 92, 2);
  for (let i = 0; i < 90; i++) { const v = r() < 0.5 ? 140 : 255; ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(Math.floor(r() * 32), Math.floor(r() * 32), 2, 1); }
  return c;
}

// Grass blades with transparent gaps, for the instanced grass patches
function grassBlades() {
  const { c, ctx } = makeCanvas(32, 32);
  const r = mulberry32(101);
  for (let i = 0; i < 26; i++) {
    const x = 1 + r() * 30, h = 14 + r() * 18, lean = (r() - 0.5) * 6;
    const g = 150 + Math.floor(r() * 105);
    ctx.strokeStyle = `rgb(${g * 0.9},${g},${g * 0.75})`;
    ctx.lineWidth = 1 + (r() < 0.3 ? 1 : 0);
    ctx.beginPath(); ctx.moveTo(x, 32); ctx.quadraticCurveTo(x + lean * 0.4, 32 - h * 0.5, x + lean, 32 - h); ctx.stroke();
  }
  return c;
}
function fernTex() {
  const { c, ctx } = makeCanvas(32, 32);
  ctx.strokeStyle = 'rgb(220,230,200)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(16, 32); ctx.quadraticCurveTo(14, 16, 18, 1); ctx.stroke();
  for (let y = 4; y < 30; y += 2) {
    const w = 2 + (y / 32) * 11;
    ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(16 - w, y + 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(16 + w, y + 2); ctx.stroke();
  }
  return c;
}

// ---- Wind sway for foliage ---------------------------------------------------
function addWind(mat, strength, fromY) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time;
    sh.uniforms.uWind = shared.wind;
    sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float sway = max(0.0, transformed.y - ${fromY.toFixed(2)}) * ${strength.toFixed(4)} * (0.3 + uWind * 1.7);
      float gust = 1.0 + 0.5 * sin(uTime * 0.4 + ip.x * 0.02);
      transformed.x += sin(uTime * (1.0 + uWind) + ip.x * 0.35 + ip.z * 0.2) * sway * gust;
      transformed.z += cos(uTime * (0.9 + uWind * 0.8) + ip.z * 0.35) * sway * 0.7 * gust;`);
  };
  mat.customProgramCacheKey = () => `wind${strength}${fromY}`;
}

// ---- Material registry ---------------------------------------------------------
export const MAT = {};

export function initMaterials() {
  const lam = (opts) => new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });
  MAT.wood = lam({ map: canvasTex(woodWall()) });
  MAT.brick = lam({ map: canvasTex(brickWall()) });
  MAT.plaster = lam({ map: canvasTex(plasterWall()) });
  MAT.panel = lam({ map: canvasTex(panelWall()) });
  MAT.metal = lam({ map: canvasTex(corrugated()) });
  MAT.shingle = lam({ map: canvasTex(shingles()) });
  MAT.tar = lam({ map: canvasTex(tarRoof()) });
  MAT.grit = lam({ map: canvasTex(grit()) });
  MAT.bark = lam({ map: canvasTex(bark()) });
  MAT.glass = new THREE.MeshLambertMaterial({ color: 0x9ab4bc, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  MAT.water = new THREE.MeshPhongMaterial({ color: 0x2c4850, transparent: true, opacity: 0.85, shininess: 80, specular: 0x556066 });
  MAT.dark = new THREE.MeshBasicMaterial({ color: 0x0a0b0a });
  MAT.screen = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Foliage (instanced, with wind)
  MAT.tree = lam({ map: canvasTex(leaves()) });
  addWind(MAT.tree, 0.016, 2.0);
  MAT.grass = lam({ map: canvasTex(grassBlades(), { repeat: false }), alphaTest: 0.5, side: THREE.DoubleSide });
  addWind(MAT.grass, 0.18, 0.05);
  MAT.fern = lam({ map: canvasTex(fernTex(), { repeat: false }), alphaTest: 0.5, side: THREE.DoubleSide });
  addWind(MAT.fern, 0.08, 0.1);
  MAT.bush = lam({ map: canvasTex(leaves()) });
  addWind(MAT.bush, 0.03, 0.3);
  return MAT;
}

// Floor textures reuse the 2D pixel-art tiles (16 px per metre)
const floorCache = new Map();
export function floorMaterial(groundTiles, g) {
  if (!floorCache.has(g)) {
    const { c, ctx } = makeCanvas(64, 64);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) ctx.drawImage(groundTiles[g][(x * 3 + y) % 4], x * 16, y * 16);
    const t = canvasTex(c);
    t.repeat.set(0.25, 0.25);
    floorCache.set(g, new THREE.MeshLambertMaterial({ map: t }));
  }
  return floorCache.get(g);
}
