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
import { TEX } from './textures.js';

const REPEAT = { planks: 0.4, brick: 0.55, brick2: 0.55, plaster: 0.33, panel: 0.33, canvas: 0.8, roof_metal: 0.5, roof_rust: 0.5, roof_tiles: 0.45, roof_slate: 0.45, tar: 0.33, concrete: 0.5, floor_wood: 0.5, floor_tile: 0.5, bark_pine: 1, bark: 1, rock: 0.8, metal_rust: 0.6, metal_green: 0.6 };

export function initMaterials() {
  for (const [k, r] of Object.entries(REPEAT)) { if (TEX[k]) TEX[k].repeat.set(r, r); if (TEX[k + '_n']) TEX[k + '_n'].repeat.set(r, r); }
  const lam = (map, normal, opts = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX[map], ...opts });
  MAT.wood = lam('planks', 'planks_n');
  MAT.brick = lam('brick', 'brick_n');
  MAT.plaster = lam('plaster', 'plaster_n');
  MAT.panel = lam('panel', 'panel_n');
  MAT.canvas = lam('canvas');
  MAT.metal = lam('roof_metal', 'roof_metal_n');
  MAT.roof_rust = lam('roof_rust', 'roof_metal_n');
  MAT.shingle = lam('roof_tiles', 'roof_tiles_n');
  MAT.slate = lam('roof_slate', 'roof_tiles_n');
  MAT.tar = lam('tar');
  MAT.grit = lam('concrete');
  MAT.grit.color.setScalar(1.3);
  MAT.wood.color.setScalar(1.15);
  MAT.rock = lam('rock', 'rock_n');
  MAT.car = lam('metal_rust');
  MAT.military = lam('metal_green');
  // first-person guns and hands
  MAT.gunMetal = new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.metal_plain });
  MAT.gunMetal.color.setScalar(1.1);
  const gw = TEX.floor_wood.clone(); gw.repeat.set(6, 6); gw.needsUpdate = true;
  MAT.gunWood = new THREE.MeshLambertMaterial({ vertexColors: true, map: gw });
  MAT.gunPoly = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.skin = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.cloth = lam('canvas');
  MAT.cloth.color.setScalar(1.15);
  MAT.bark = lam('bark', 'bark_n');
  MAT.bark_pine = lam('bark_pine', 'bark_pine_n');
  MAT.bark_birch = new THREE.MeshLambertMaterial({ vertexColors: true, map: TEX.bark_birch });
  MAT.glass = new THREE.MeshLambertMaterial({ color: 0x8aa0a8, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  MAT.water = new THREE.MeshPhongMaterial({ color: 0x24363c, transparent: true, opacity: 0.88, shininess: 90, specular: 0x5a6a70 });
  MAT.dark = new THREE.MeshBasicMaterial({ color: 0x0a0b0a });
  MAT.screen = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Foliage: alpha-tested cards that sway in the wind and cast leafy shadows
  const foliage = (tex, strength, fromY, opts = {}) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex, alphaTest: 0.45, side: THREE.DoubleSide, ...opts });
    addWind(m, strength, fromY);
    m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.45 });
    return m;
  };
  MAT.spruce = foliage(TEX.spruce, 0.012, 1.5);
  MAT.pine = foliage(TEX.pine, 0.012, 2.0);
  MAT.leaves = foliage(TEX.leaves_green, 0.02, 1.5);
  MAT.leaves_autumn = foliage(TEX.leaves_autumn, 0.02, 1.5);
  MAT.leaves_birch = foliage(TEX.leaves_birch, 0.024, 1.5);
  MAT.bush = foliage(TEX.leaves_green, 0.04, 0.2);
  MAT.grass = foliage(TEX.grass_card, 0.16, 0.05);
  MAT.grass_dry = foliage(TEX.grass_dry, 0.16, 0.05);
  MAT.fern = foliage(TEX.fern_card, 0.08, 0.1);
  // older names
  MAT.tree = MAT.leaves;
  return MAT;
}

// Floors inside buildings use photo textures (by floor type)
import { G } from '../world/tiles.js';
const floorCache = new Map();
export function floorMaterial(groundTiles, g) {
  if (!floorCache.has(g)) {
    const key = { [G.FLOOR_WOOD]: 'floor_wood', [G.FLOOR_TILE]: 'floor_tile', [G.FLOOR_LINO]: 'floor_tile', [G.FLOOR_CONCRETE]: 'concrete' }[g] || 'concrete';
    const tint = g === G.FLOOR_LINO ? 0xb8a888 : 0xffffff;
    floorCache.set(g, new THREE.MeshLambertMaterial({ map: TEX[key], color: tint }));
  }
  return floorCache.get(g);
}
