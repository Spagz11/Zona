// All of Zona's pixel art is generated here in code at startup.
// Ground tiles, walls, furniture, trees, cars, roofs and the player sprite.

import { TILE } from '../config.js';
import { G, GROUND_COUNT, WS } from '../world/tiles.js';
import { mulberry32, valueNoise, hash2 } from '../rng.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgb(r, g, b, a = 1) {
  return a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}
function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return rgb(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function shade(h, amt) {
  const [r, g, b] = hex(h);
  const f = amt >= 0 ? (v) => v + (255 - v) * amt : (v) => v * (1 + amt);
  return rgb(f(r), f(g), f(b));
}
function px(ctx, x, y, color, w = 1, h = 1) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }

// Adds a dark 1px outline around all opaque pixels of a canvas
function outline(c, color = [12, 14, 10, 150]) {
  const ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data, w = c.width, h = c.height;
  const src = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] > 40) continue;
    let near = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (src[(ny * w + nx) * 4 + 3] > 120) { near = true; break; }
    }
    if (near) { d[i] = color[0]; d[i + 1] = color[1]; d[i + 2] = color[2]; d[i + 3] = color[3]; }
  }
  ctx.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------------------
// Ground tiles: several variants per type, picked per-tile by a stable hash.
// ---------------------------------------------------------------------------

const VARIANTS = 4;

function noiseTile(rand, palette, weights) {
  const { c, ctx } = makeCanvas(TILE, TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    let r = rand(), acc = 0, col = palette[0];
    for (let i = 0; i < palette.length; i++) { acc += weights ? weights[i] : 1 / palette.length; if (r < acc) { col = palette[i]; break; } }
    px(ctx, x, y, col);
  }
  return { c, ctx };
}

function groundTile(type, v) {
  const rand = mulberry32(1000 + type * 97 + v * 13);
  switch (type) {
    case G.GRASS: {
      const t = noiseTile(rand, ['#4b5631', '#4f5a34', '#535f37', '#47522e', '#57633a'], [0.24, 0.26, 0.2, 0.18, 0.12]);
      for (let i = 0; i < 7; i++) { // blades
        const x = (rand() * 15) | 0, y = (rand() * 14) | 0;
        px(t.ctx, x, y, rand() < 0.5 ? '#3d4727' : '#65713f'); px(t.ctx, x, y + 1, '#424c2a');
      }
      return t.c;
    }
    case G.FOREST: {
      const t = noiseTile(rand, ['#3a4327', '#3f482a', '#434c2d', '#363f24', '#4a4530'], [0.25, 0.25, 0.2, 0.18, 0.12]);
      for (let i = 0; i < 6; i++) { // needles and twigs
        const x = (rand() * 14) | 0, y = (rand() * 15) | 0;
        px(t.ctx, x, y, rand() < 0.5 ? '#5a4a32' : '#4f4430', 2, 1);
      }
      return t.c;
    }
    case G.DIRT: {
      const t = noiseTile(rand, ['#6a5640', '#705b43', '#64513c', '#76604a', '#5e4c38'], [0.25, 0.25, 0.2, 0.15, 0.15]);
      for (let i = 0; i < 4; i++) px(t.ctx, (rand() * 15) | 0, (rand() * 15) | 0, rand() < 0.5 ? '#867361' : '#4f4030');
      return t.c;
    }
    case G.GRAVEL: {
      const t = noiseTile(rand, ['#77736a', '#6e6a61', '#807b71', '#625f58', '#8b867b']);
      return t.c;
    }
    case G.ASPHALT: {
      const t = noiseTile(rand, ['#3b3d3b', '#3f413e', '#373937', '#424441', '#353735'], [0.3, 0.25, 0.2, 0.15, 0.1]);
      for (let i = 0; i < 5; i++) px(t.ctx, (rand() * 16) | 0, (rand() * 16) | 0, rand() < 0.5 ? '#4f514d' : '#2c2e2c');
      return t.c;
    }
    case G.CONCRETE: {
      const t = noiseTile(rand, ['#7a7972', '#75746d', '#7f7e77', '#71706a']);
      t.ctx.fillStyle = '#5f5e58'; t.ctx.fillRect(0, 15, 16, 1); t.ctx.fillRect(15, 0, 1, 16);
      return t.c;
    }
    case G.FLOOR_WOOD: {
      const { c, ctx } = makeCanvas(TILE, TILE);
      const tones = ['#6e5034', '#735437', '#694c31', '#6b4f33'];
      for (let row = 0; row < 4; row++) {
        const col = tones[(row + v) % tones.length];
        px(ctx, 0, row * 4, col, 16, 4);
        for (let i = 0; i < 4; i++) px(ctx, (rand() * 16) | 0, row * 4 + 1 + ((rand() * 2) | 0), '#5f4429', 2 + ((rand() * 3) | 0), 1);
        px(ctx, 0, row * 4 + 3, '#4d3622', 16, 1);
        const seam = ((row * 7 + v * 5) % 16);
        px(ctx, seam, row * 4, '#4d3622', 1, 3);
      }
      return c;
    }
    case G.FLOOR_TILE: {
      const { c, ctx } = makeCanvas(TILE, TILE);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const base = (x + y) % 2 ? '#8e8f87' : '#9c9d95';
        px(ctx, x * 8, y * 8, base, 8, 8);
        px(ctx, x * 8, y * 8, shade(base, 0.08), 7, 1);
      }
      ctx.fillStyle = '#6d6e68';
      ctx.fillRect(0, 7, 16, 1); ctx.fillRect(0, 15, 16, 1); ctx.fillRect(7, 0, 1, 16); ctx.fillRect(15, 0, 1, 16);
      for (let i = 0; i < 2; i++) px(ctx, (rand() * 16) | 0, (rand() * 16) | 0, '#7a7b74');
      return c;
    }
    case G.FLOOR_CONCRETE: {
      const t = noiseTile(rand, ['#5f5f5a', '#63635e', '#5a5a55', '#666661']);
      if (v === 2) { t.ctx.fillStyle = 'rgba(30,28,22,0.25)'; t.ctx.fillRect(4, 5, 6, 4); }
      return t.c;
    }
    case G.FLOOR_LINO: {
      const { c, ctx } = makeCanvas(TILE, TILE);
      px(ctx, 0, 0, '#7a6a4c', 16, 16);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if ((x + y) % 8 === 0 || (x - y + 16) % 8 === 0) px(ctx, x, y, '#6c5d42');
        else if (rand() < 0.05) px(ctx, x, y, '#83734f');
      }
      return c;
    }
    case G.GARDEN: {
      const { c, ctx } = makeCanvas(TILE, TILE);
      for (let y = 0; y < 16; y++) {
        const ridge = y % 4 < 2;
        for (let x = 0; x < 16; x++) px(ctx, x, y, ridge ? (rand() < 0.5 ? '#55432f' : '#5b4833') : (rand() < 0.5 ? '#45362a' : '#4a3a2c'));
      }
      for (let i = 0; i < 3; i++) { // small sprouts
        const x = 1 + ((rand() * 13) | 0), y = (((rand() * 4) | 0) * 4);
        px(ctx, x, y, '#5f7036'); px(ctx, x + 1, y + 1, '#4c5c2c');
      }
      return c;
    }
    case G.WATER: {
      const t = noiseTile(rand, ['#2c4a55', '#2f4f5b', '#2a4651', '#32535e']);
      for (let i = 0; i < 2; i++) px(t.ctx, (rand() * 12) | 0, (rand() * 16) | 0, '#4c6f78', 3, 1);
      return t.c;
    }
  }
  return makeCanvas(TILE, TILE).c;
}

// Representative colour of each ground type, used for frayed edges
export const GROUND_EDGE = {
  [G.GRASS]: ['#4b5631', '#535f37', '#47522e', '#57633a'],
  [G.FOREST]: ['#3a4327', '#3f482a', '#434c2d', '#363f24'],
};

// Ground tint colours for large-scale natural variation
export const TINT_DRY = [138, 127, 74];
export const TINT_DARK = [26, 36, 20];

// ---------------------------------------------------------------------------
// Walls, windows and fences (drawn straight into chunk canvases)
// ---------------------------------------------------------------------------

const WALL_COLORS = {
  [WS.WOOD]: { top: '#7a583a', light: '#8f6c48', dark: '#3e2a1b', detail: '#664830' },
  [WS.BRICK]: { top: '#8b4c3a', light: '#a5624b', dark: '#40231a', detail: '#6e3a2c' },
  [WS.PLASTER]: { top: '#b0a68c', light: '#c8bfa4', dark: '#5c5646', detail: '#9a917a' },
  [WS.PANEL]: { top: '#8b8b84', light: '#a4a49c', dark: '#46463f', detail: '#77776f' },
};

// Wall beam geometry within a 16px tile: 6px thick, centred
const B0 = 5, BW = 6;

// conn: bitmask N=1 E=2 S=4 W=8
function beamRects(conn, inset = 0) {
  const a = B0 - inset, w = BW + inset * 2;
  const rects = [[a, a, w, w]];
  if (conn & 1) rects.push([a, 0, w, a + w]);
  if (conn & 2) rects.push([a, a, TILE - a, w]);
  if (conn & 4) rects.push([a, a, w, TILE - a]);
  if (conn & 8) rects.push([0, a, a + w, w]);
  return rects;
}

export function drawWallShadow(ctx, x, y, conn) {
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  for (const [rx, ry, rw, rh] of beamRects(conn, 0)) ctx.fillRect(x + rx + 2, y + ry + 3, rw, rh);
}

export function drawWallOutline(ctx, x, y, conn, style) {
  ctx.fillStyle = WALL_COLORS[style].dark;
  for (const [rx, ry, rw, rh] of beamRects(conn, 1)) ctx.fillRect(x + rx, y + ry, rw, rh);
}

export function drawWallTop(ctx, x, y, conn, style, isWindow, tx, ty) {
  const col = WALL_COLORS[style];
  ctx.fillStyle = col.top;
  for (const [rx, ry, rw, rh] of beamRects(conn, 0)) ctx.fillRect(x + rx, y + ry, rw, rh);
  // Highlight on the north/west edges of the beam
  ctx.fillStyle = col.light;
  for (const [rx, ry, rw, rh] of beamRects(conn, 0)) { ctx.fillRect(x + rx, y + ry, rw, 1); ctx.fillRect(x + rx, y + ry, 1, rh); }
  // Texture detail
  const horiz = (conn & 10) && !(conn & 5);
  if (style === WS.BRICK) {
    ctx.fillStyle = col.detail;
    for (let i = 0; i < 16; i += 4) {
      if (conn & 10 || !(conn & 5)) ctx.fillRect(x + i + ((ty & 1) ? 2 : 0), y + B0 + 1, 1, BW - 2);
      if (conn & 5) ctx.fillRect(x + B0 + 1, y + i + ((tx & 1) ? 2 : 0), BW - 2, 1);
    }
  } else if (style === WS.WOOD) {
    ctx.fillStyle = col.detail;
    if (horiz || !(conn & 5)) ctx.fillRect(x, y + B0 + 3, TILE, 1);
    if (conn & 5) ctx.fillRect(x + B0 + 3, y, 1, TILE);
  } else if (style === WS.PANEL) {
    ctx.fillStyle = col.detail;
    if (((tx + ty) % 3) === 0) { ctx.fillRect(x + B0, y + B0, 1, BW); }
  }
  if (isWindow) {
    const vert = (conn & 5) && !(conn & 10);
    // winState: 1 = intact, 2 = broken, 3 = boarded up
    const st = isWindow === true ? 1 : isWindow;
    const glassBack = st === 2 ? '#141a1c' : '#2f3d42';
    if (vert) {
      px(ctx, x + B0 + 1, y + 2, glassBack, BW - 2, 12);
      if (st === 1) {
        px(ctx, x + B0 + 2, y + 2, '#7f9aa3', 2, 12);
        px(ctx, x + B0 + 2, y + 4, '#b9ccd0', 1, 4);
      } else if (st === 2) {
        px(ctx, x + B0 + 2, y + 2, '#7f9aa3', 2, 2); px(ctx, x + B0 + 1, y + 12, '#7f9aa3', 2, 2);
        px(ctx, x + B0 + 3, y + 3, '#b9ccd0', 1, 1);
      }
      px(ctx, x + B0 + 1, y + 7, col.light, BW - 2, 1);
      if (st === 3) {
        for (const oy of [2, 6, 10]) { px(ctx, x + B0 - 1, y + oy, '#3a2a1a', BW + 2, 3); px(ctx, x + B0 - 1, y + oy, '#7a5c3a', BW + 2, 2); px(ctx, x + B0, y + oy, '#2a2a28', 1, 1); px(ctx, x + B0 + BW - 1, y + oy, '#2a2a28', 1, 1); }
      }
    } else {
      px(ctx, x + 2, y + B0 + 1, glassBack, 12, BW - 2);
      if (st === 1) {
        px(ctx, x + 2, y + B0 + 2, '#7f9aa3', 12, 2);
        px(ctx, x + 4, y + B0 + 2, '#b9ccd0', 4, 1);
      } else if (st === 2) {
        px(ctx, x + 2, y + B0 + 2, '#7f9aa3', 2, 2); px(ctx, x + 12, y + B0 + 1, '#7f9aa3', 2, 2);
        px(ctx, x + 3, y + B0 + 3, '#b9ccd0', 1, 1);
      }
      px(ctx, x + 7, y + B0 + 1, col.light, 1, BW - 2);
      if (st === 3) {
        for (const ox of [2, 6, 10]) { px(ctx, x + ox, y + B0 - 1, '#3a2a1a', 3, BW + 2); px(ctx, x + ox, y + B0 - 1, '#7a5c3a', 2, BW + 2); px(ctx, x + ox, y + B0, '#2a2a28', 1, 1); px(ctx, x + ox, y + B0 + BW - 1, '#2a2a28', 1, 1); }
      }
    }
  }
}

export function drawFence(ctx, x, y, conn) {
  const dark = '#33261a', wood = '#6b5238', light = '#86694a';
  const a = 7, w = 2;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  if (conn & 2) ctx.fillRect(x + a + 1, y + a + 2, TILE - a, w);
  if (conn & 8) ctx.fillRect(x + 1, y + a + 2, a + w, w);
  if (conn & 4) ctx.fillRect(x + a + 1, y + a + 2, w, TILE - a);
  if (conn & 1) ctx.fillRect(x + a + 1, y + 2, w, a + w);
  ctx.fillStyle = wood;
  if (conn & 2) ctx.fillRect(x + a, y + a, TILE - a, w);
  if (conn & 8) ctx.fillRect(x, y + a, a + w, w);
  if (conn & 4) ctx.fillRect(x + a, y + a, w, TILE - a);
  if (conn & 1) ctx.fillRect(x + a, y, w, a + w);
  ctx.fillStyle = light;
  if (conn & 10) for (let i = 1; i < 16; i += 3) if ((i < 8 && conn & 8) || (i >= 8 && conn & 2)) ctx.fillRect(x + i, y + a, 1, 1);
  if (conn & 5) for (let i = 1; i < 16; i += 3) if ((i < 8 && conn & 1) || (i >= 8 && conn & 4)) ctx.fillRect(x + a, y + i, 1, 1);
  // post
  px(ctx, x + 6, y + 6, dark, 4, 4);
  px(ctx, x + 7, y + 7, light, 2, 2);
}

// ---------------------------------------------------------------------------
// Furniture (one tile each; tiles of the same group join together)
// joins: bitmask N=1 E=2 S=4 W=8
// ---------------------------------------------------------------------------

function box(ctx, x, y, joins, inset, fill, edge, light) {
  const l = joins & 8 ? 0 : inset, r = joins & 2 ? 0 : inset;
  const t = joins & 1 ? 0 : inset, b = joins & 4 ? 0 : inset;
  const bx = x + l, by = y + t, bw = TILE - l - r, bh = TILE - t - b;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(bx + 1, by + 2, bw, bh);
  ctx.fillStyle = edge; ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = fill;
  ctx.fillRect(bx + (joins & 8 ? 0 : 1), by + (joins & 1 ? 0 : 1), bw - (joins & 8 ? 0 : 1) - (joins & 2 ? 0 : 1), bh - (joins & 1 ? 0 : 1) - (joins & 4 ? 0 : 1));
  if (light) {
    ctx.fillStyle = light;
    if (!(joins & 1)) ctx.fillRect(bx + 1, by + 1, bw - 2, 1);
    if (!(joins & 8)) ctx.fillRect(bx + 1, by + 1, 1, bh - 2);
  }
  return { bx, by, bw, bh };
}

export function drawFurniture(ctx, x, y, ch, joins, tx, ty, state = 0) {
  const h = hash2(tx, ty, 77);
  if (state) { if (drawFurnitureDamaged(ctx, x, y, ch, joins, tx, ty, h)) return; }
  switch (ch) {
    case 'B': case 'b': {
      const blanket = ['#5b6b7a', '#7a5450', '#5e6e52', '#6f6a5a'][Math.floor(hash2(tx >> 1, ty >> 1, 3) * 4)];
      const r = box(ctx, x, y, joins, 1, blanket, '#3a2a1c', shade(blanket, 0.15));
      if (ch === 'B') {
        // pillow on the side away from the rest of the bed
        const pc = '#d6d0bd';
        if (joins & 2) px(ctx, r.bx + 2, r.by + 2, pc, 5, r.bh - 4);
        else if (joins & 8) px(ctx, r.bx + r.bw - 7, r.by + 2, pc, 5, r.bh - 4);
        else if (joins & 4) px(ctx, r.bx + 2, r.by + 2, pc, r.bw - 4, 5);
        else px(ctx, r.bx + 2, r.by + r.bh - 7, pc, r.bw - 4, 5);
      } else {
        // folded sheet edge
        if (joins & 8) px(ctx, r.bx, r.by + 1, '#cfc9b6', 2, r.bh - 2);
        else if (joins & 1) px(ctx, r.bx + 1, r.by, '#cfc9b6', r.bw - 2, 2);
      }
      break;
    }
    case 'T': {
      const r = box(ctx, x, y, joins, 2, '#6b4a2e', '#3a2717', '#7d5a3a');
      if (h < 0.3) px(ctx, r.bx + 4, r.by + 4, '#c8c4b4', 4, 4); // plate
      else if (h < 0.45) { px(ctx, r.bx + 3, r.by + 5, '#2f5a6a', 3, 3); }
      break;
    }
    case 'h': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 5, y + 6, 7, 7);
      px(ctx, x + 4, y + 4, '#3a2717', 8, 8);
      px(ctx, x + 5, y + 5, '#6a4a2e', 6, 6);
      px(ctx, x + 4, y + 4, '#4e3520', 8, 2);
      break;
    }
    case 'K': {
      const r = box(ctx, x, y, joins, 1, '#c9c6bb', '#55534c', '#dedbd0');
      for (const [ox, oy] of [[3, 3], [9, 3], [3, 9], [9, 9]]) { px(ctx, r.bx + ox - 1, r.by + oy - 1, '#2b2b29', 4, 4); px(ctx, r.bx + ox, r.by + oy, '#444440', 2, 2); }
      break;
    }
    case 'R': {
      const r = box(ctx, x, y, joins, 1, '#d3d1c8', '#5a5952', '#e6e4dc');
      px(ctx, r.bx + 2, r.by + r.bh - 4, '#8f8d85', r.bw - 4, 1);
      px(ctx, r.bx + r.bw - 3, r.by + 3, '#9a988f', 1, 5);
      break;
    }
    case 'C': case 'k': {
      const r = box(ctx, x, y, joins, 1, '#8d8b82', '#45433d', '#a4a299');
      if (ch === 'k') { px(ctx, r.bx + 3, r.by + 3, '#5d6366', r.bw - 6, r.bh - 6); px(ctx, r.bx + 4, r.by + 4, '#7c8487', r.bw - 8, r.bh - 8); px(ctx, r.bx + (r.bw >> 1), r.by + 2, '#c2c4c4', 1, 2); }
      else if (h < 0.35) px(ctx, r.bx + 5, r.by + 5, '#a5503a', 4, 3);
      break;
    }
    case 'A': {
      const r = box(ctx, x, y, joins, 1, '#5e4127', '#2e1f12', '#73522f');
      px(ctx, r.bx + (r.bw >> 1), r.by + 1, '#2e1f12', 1, r.bh - 2);
      break;
    }
    case 'n': {
      const r = box(ctx, x, y, joins, 1, '#4f3723', '#2a1c10', '#634630');
      const books = ['#7a3a2a', '#3a5a6a', '#6a6a3a', '#5a3a5a', '#3a6a4a', '#8a7a5a'];
      for (let i = 2; i < r.bw - 2; i += 2) px(ctx, r.bx + i, r.by + 2, books[Math.floor(hash2(tx * 9 + i, ty, 5) * books.length)], 2, r.bh - 4);
      break;
    }
    case 'F': {
      const col = ['#5a4a3a', '#4a5a4a', '#6a4a42'][Math.floor(hash2(tx >> 2, ty >> 2, 9) * 3)];
      const r = box(ctx, x, y, joins, 1, col, '#2a221a', shade(col, 0.12));
      // backrest on the north side unless joined there
      if (!(joins & 1)) px(ctx, r.bx, r.by, shade(col, -0.25), r.bw, 4);
      break;
    }
    case 'v': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 3, y + 5, 12, 9);
      px(ctx, x + 2, y + 3, '#2a2724', 12, 9);
      px(ctx, x + 3, y + 4, '#3d4448', 10, 6);
      px(ctx, x + 4, y + 5, '#56636a', 3, 2);
      break;
    }
    case 't': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 5, y + 4, 8, 11);
      px(ctx, x + 4, y + 2, '#bdbab0', 8, 4);
      px(ctx, x + 4, y + 6, '#d6d3c9', 8, 8);
      px(ctx, x + 6, y + 8, '#a6a49c', 4, 4);
      break;
    }
    case 'u': {
      const r = box(ctx, x, y, joins, 1, '#d6d3c9', '#7a776e', '#e6e3da');
      px(ctx, r.bx + 2, r.by + 2, '#b9c3c4', r.bw - 4 + (joins & 2 ? 2 : 0) - (joins & 8 ? 0 : 0), r.bh - 4);
      break;
    }
    case 'S': {
      const r = box(ctx, x, y, joins, 2, '#6d6c66', '#33322e', '#86857e');
      const goods = ['#a5503a', '#c4a24a', '#4a6a8a', '#6a8a4a', '#8a6a4a', '#b8b0a0'];
      for (let i = 0; i < 4; i++) {
        const g = hash2(tx * 4 + i, ty, 11);
        if (g < 0.55) px(ctx, r.bx + 2 + (i % 2) * 5, r.by + 2 + Math.floor(i / 2) * 5, goods[Math.floor(g * 11) % goods.length], 4, 4);
      }
      break;
    }
    case 'x': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + 3, y + 4, 12, 12);
      px(ctx, x + 2, y + 2, '#4a3a22', 12, 12);
      px(ctx, x + 3, y + 3, '#7a6240', 10, 10);
      px(ctx, x + 3, y + 7, '#5e4a2e', 10, 2);
      px(ctx, x + 7, y + 3, '#5e4a2e', 2, 10);
      break;
    }
    case 'o': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(x + 9, y + 10, 6, 0, Math.PI * 2); ctx.fill();
      const col = h < 0.5 ? '#4e5a3e' : '#6a3a2a';
      ctx.fillStyle = '#22251c'; ctx.beginPath(); ctx.arc(x + 8, y + 8, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + 8, y + 8, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + 8, y + 8, 3, 0, Math.PI * 2); ctx.stroke();
      px(ctx, x + 6, y + 5, shade(col, 0.25), 2, 1);
      break;
    }
    case 'H': {
      const r = box(ctx, x, y, joins, 1, '#a8924e', '#5e4e26', '#c0aa62');
      for (let i = 0; i < 6; i++) px(ctx, r.bx + ((hash2(tx, ty * 7 + i, 2) * (r.bw - 3)) | 0) + 1, r.by + ((hash2(tx * 3 + i, ty, 4) * (r.bh - 2)) | 0) + 1, '#8c7a3e', 2, 1);
      break;
    }
    case 'L': {
      const r = box(ctx, x, y, joins, 1, '#56604e', '#262b22', '#68735e');
      px(ctx, r.bx + 2, r.by + 2, '#3a4236', r.bw - 4, 1); px(ctx, r.bx + 2, r.by + 4, '#3a4236', r.bw - 4, 1);
      break;
    }
    case 'w': {
      const r = box(ctx, x, y, joins, 1, '#6a5a44', '#2e2618', '#7e6c52');
      if (h < 0.5) px(ctx, r.bx + 3, r.by + 4, '#6e7478', 6, 2);
      break;
    }
    case 'r': {
      const col = ['#6a3a32', '#3a4a5a', '#5a4a2a'][Math.floor(hash2(tx >> 2, ty >> 2, 21) * 3)];
      const l = joins & 8 ? 0 : 1, rr = joins & 2 ? 0 : 1, t = joins & 1 ? 0 : 1, b = joins & 4 ? 0 : 1;
      px(ctx, x + l, y + t, col, TILE - l - rr, TILE - t - b);
      ctx.fillStyle = shade(col, 0.15);
      for (let i = 0; i < 16; i += 4) { ctx.fillRect(x + i + 1, y + 7, 2, 2); }
      ctx.fillStyle = shade(col, -0.25);
      if (!(joins & 1)) ctx.fillRect(x + l, y + t + 1, TILE - l - rr, 1);
      if (!(joins & 4)) ctx.fillRect(x + l, y + TILE - b - 2, TILE - l - rr, 1);
      break;
    }
    case 'y': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 2, y + 7, 13, 5);
      px(ctx, x + 1, y + 5, '#8f8d85', 14, 5);
      for (let i = 2; i < 15; i += 2) px(ctx, x + i, y + 5, '#6f6d66', 1, 5);
      break;
    }
  }
}

// Damaged / disturbed versions of furniture. Returns true if handled.
function drawFurnitureDamaged(ctx, x, y, ch, joins, tx, ty, h) {
  switch (ch) {
    case 'T': { // flipped table: underside showing, legs in the air
      const r = box(ctx, x, y, joins, 2, '#4a3320', '#2a1b10', null);
      px(ctx, r.bx + 2, r.by + 2, '#3c2918', r.bw - 4, 1);
      const legs = [];
      if (!(joins & 1) && !(joins & 8)) legs.push([r.bx + 1, r.by + 1]);
      if (!(joins & 1) && !(joins & 2)) legs.push([r.bx + r.bw - 4, r.by + 1]);
      if (!(joins & 4) && !(joins & 8)) legs.push([r.bx + 1, r.by + r.bh - 4]);
      if (!(joins & 4) && !(joins & 2)) legs.push([r.bx + r.bw - 4, r.by + r.bh - 4]);
      for (const [lx, ly] of legs) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(lx + 2, ly + 3, 3, 3); px(ctx, lx, ly, '#2a1b10', 3, 3); px(ctx, lx, ly, '#8a6644', 2, 2); }
      return true;
    }
    case 'h': { // chair knocked over
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 4, y + 8, 10, 5);
      px(ctx, x + 3, y + 6, '#3a2717', 10, 5);
      px(ctx, x + 4, y + 7, '#6a4a2e', 8, 3);
      px(ctx, x + 12, y + 4, '#4e3520', 2, 8);
      return true;
    }
    case 'F': { // torn sofa with stuffing
      const col = '#5a4a3a';
      const r = box(ctx, x, y, joins, 1, col, '#2a221a', shade(col, 0.12));
      if (!(joins & 1)) px(ctx, r.bx, r.by, shade(col, -0.25), r.bw, 4);
      for (let i = 0; i < 5; i++) {
        const ox = r.bx + 1 + Math.floor(hash2(tx, ty * 5 + i, 3) * (r.bw - 3)), oy = r.by + 3 + Math.floor(hash2(tx * 5 + i, ty, 4) * (r.bh - 5));
        px(ctx, ox, oy, i % 2 ? '#d8d0b4' : '#bfb595', 2, 1);
      }
      px(ctx, r.bx + 3, r.by + 6, '#1e1812', 5, 1);
      return true;
    }
    case 'A': { // wardrobe hanging open, clothes spilling out
      const r = box(ctx, x, y, joins, 1, '#241810', '#2e1f12', null);
      const cols = ['#5a4a6a', '#6a3a32', '#3a5a4a', '#8a8070'];
      for (let i = 0; i < 4; i++) px(ctx, r.bx + 2 + i * 3, r.by + 2, cols[(i + tx) % 4], 2, r.bh - 5);
      px(ctx, r.bx + 1, r.by + r.bh - 1, '#73522f', r.bw - 2, 2);
      px(ctx, r.bx + 3, r.by + r.bh + 1, cols[(tx + ty) % 4], 4, 2);
      return true;
    }
    case 'R': { // fridge door open, dark inside
      const r = box(ctx, x, y, joins, 1, '#3a3a36', '#5a5952', null);
      px(ctx, r.bx + 2, r.by + 2, '#2a2a27', r.bw - 4, r.bh - 4);
      px(ctx, r.bx + 2, r.by + 6, '#77756d', r.bw - 4, 1);
      px(ctx, r.bx + 3, r.by + 3, '#5a6a3a', 2, 2);
      px(ctx, r.bx + r.bw - 2, r.by + r.bh - 1, '#d3d1c8', 2, 4);
      return true;
    }
    case 'v': { // smashed TV
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 3, y + 5, 12, 9);
      px(ctx, x + 2, y + 3, '#2a2724', 12, 9);
      px(ctx, x + 3, y + 4, '#141618', 10, 6);
      px(ctx, x + 5, y + 5, '#6a7a80', 1, 1); px(ctx, x + 6, y + 6, '#6a7a80', 1, 1); px(ctx, x + 7, y + 7, '#6a7a80', 2, 1); px(ctx, x + 9, y + 6, '#6a7a80', 1, 1);
      px(ctx, x + 4, y + 13, '#8a9aa0', 1, 1); px(ctx, x + 10, y + 14, '#8a9aa0', 1, 1);
      return true;
    }
    case 'S': { // ransacked shelf
      box(ctx, x, y, joins, 2, '#6d6c66', '#33322e', '#86857e');
      if (h < 0.4) px(ctx, x + 3, y + 3, '#a5503a', 3, 3);
      return true;
    }
    case 'B': case 'b': { // messy bed
      const r = box(ctx, x, y, joins, 1, '#8a8474', '#3a2a1c', null);
      px(ctx, r.bx + 2, r.by + 3, '#5b6b7a', r.bw - 5, r.bh - 6);
      px(ctx, r.bx + 4, r.by + 5, '#4a5866', 3, 2);
      if (ch === 'B') px(ctx, r.bx + r.bw - 6, r.by + 1, '#d6d0bd', 4, 4);
      return true;
    }
    case 'x': { // broken crate
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + 3, y + 4, 12, 12);
      px(ctx, x + 2, y + 2, '#4a3a22', 12, 12);
      px(ctx, x + 3, y + 3, '#2a2016', 10, 10);
      px(ctx, x + 3, y + 3, '#7a6240', 10, 2); px(ctx, x + 3, y + 3, '#7a6240', 2, 10);
      px(ctx, x + 9, y + 12, '#7a6240', 6, 2);
      return true;
    }
    case 'C': case 'k': { // dirty counter with clutter
      const r = box(ctx, x, y, joins, 1, '#7d7b72', '#45433d', '#949288');
      px(ctx, r.bx + 3, r.by + 3, '#c8c4b4', 3, 3); px(ctx, r.bx + 8, r.by + 5, '#4a6a5a', 2, 4);
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Ground decals (flowers, stones, leaves, oil stains, road paint)
// ---------------------------------------------------------------------------

export function drawCrack(ctx, x, y, r) {
  let cx = x + 2 + ((r * 97) % 10 | 0), cy = y + 1;
  const dir = r * 1000 % 2 < 1 ? 1 : -1;
  for (let i = 0; i < 14; i++) {
    px(ctx, cx, cy, '#262826');
    const k = (r * (i + 3) * 7919) % 1;
    if (k < 0.45) cx += dir; else if (k < 0.55) cx -= dir;
    cy += 1;
  }
}

export function drawGrassDecal(ctx, x, y, r) {
  const k = r * 10;
  if (k < 3) { // tuft
    const c1 = '#606c3a', c2 = '#3c4626';
    const ox = x + ((r * 97) % 10 | 0) + 2, oy = y + ((r * 53) % 10 | 0) + 3;
    px(ctx, ox, oy, c2, 1, 3); px(ctx, ox + 1, oy - 1, c1, 1, 3); px(ctx, ox + 2, oy, c2, 1, 2); px(ctx, ox - 1, oy + 1, c1, 1, 2);
  } else if (k < 4.2) { // flowers
    const col = ['#d8d4c0', '#c9b545', '#8a6aa0'][Math.floor(r * 300) % 3];
    for (let i = 0; i < 3; i++) px(ctx, x + 2 + ((r * (31 + i * 17)) % 12 | 0), y + 2 + ((r * (43 + i * 13)) % 12 | 0), col);
  } else if (k < 5) { // stone
    const ox = x + ((r * 71) % 11 | 0) + 2, oy = y + ((r * 37) % 11 | 0) + 2;
    px(ctx, ox + 1, oy + 2, 'rgba(0,0,0,0.3)', 3, 2);
    px(ctx, ox, oy, '#77746a', 3, 2); px(ctx, ox, oy, '#8d8a7f', 1, 1);
  } else if (k < 6) { // leaves
    const cols = ['#9a6a2a', '#a8873a', '#7a4a24'];
    for (let i = 0; i < 4; i++) px(ctx, x + ((r * (19 + i * 29)) % 14 | 0) + 1, y + ((r * (23 + i * 31)) % 14 | 0) + 1, cols[i % 3], 2, 1);
  }
}

// ---------------------------------------------------------------------------
// Phaser textures: player, trees, door, cars, poles
// ---------------------------------------------------------------------------

function addCanvasTexture(scene, key, canvas) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
}

// Player: top-down, facing east (rotation 0). 7 frames: idle + 6 walk.
export const PLAYER_FRAME = 24;
export const PLAYER_FRAMES = 7;

function drawPerson(ctx, ox, oy, phase, moving, colors) {
  const cx = ox + 12, cy = oy + 12;
  const swing = moving ? Math.sin(phase) : 0;
  const leg = Math.round(swing * 4);
  const arm = Math.round(-swing * 3);
  const hands = colors.gloves || colors.skin;
  // legs/boots (only visible when stepping)
  const legY1 = cy - 3, legY2 = cy + 1;
  px(ctx, cx - 2 + leg, legY1, colors.pants, 4, 3);
  px(ctx, cx - 2 - leg, legY2, colors.pants, 4, 3);
  px(ctx, cx + 1 + leg, legY1, colors.boots, 2, 3);
  px(ctx, cx + 1 - leg, legY2, colors.boots, 2, 3);
  // backpack sits behind the shoulders (west, since we face east)
  if (colors.backpack) {
    const bw = colors.backpackSize || 4;
    px(ctx, cx - 4 - bw, cy - 4, shade(colors.backpack, -0.35), bw + 1, 8);
    px(ctx, cx - 4 - bw, cy - 4, colors.backpack, bw, 7);
    px(ctx, cx - 3 - bw, cy - 3, shade(colors.backpack, 0.15), bw - 2, 1);
  }
  // arms
  px(ctx, cx - 2 + arm, cy - 7, colors.jacketDark, 4, 3);
  px(ctx, cx - 2 - arm, cy + 4, colors.jacketDark, 4, 3);
  px(ctx, cx + 2 + arm, cy - 7, hands, 2, 2);
  px(ctx, cx + 2 - arm, cy + 5, hands, 2, 2);
  // torso (shoulders span north-south when facing east)
  ctx.fillStyle = colors.jacket;
  ctx.beginPath(); ctx.ellipse(cx - 0.5, cy, 3.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  px(ctx, cx - 3, cy - 4, colors.jacketLight, 2, 3);
  px(ctx, cx + 1, cy - 1, colors.jacketDark, 2, 3); // collar/zip
  if (colors.vest) { px(ctx, cx - 3, cy - 3, colors.vest, 5, 2); px(ctx, cx - 3, cy + 2, colors.vest, 5, 2); }
  if (colors.backpack) { px(ctx, cx - 2, cy - 5, shade(colors.backpack, -0.3), 1, 10); }
  // head
  ctx.fillStyle = colors.skin;
  ctx.beginPath(); ctx.arc(cx + 0.5, cy, 3, 0, Math.PI * 2); ctx.fill();
  if (colors.hat) {
    ctx.fillStyle = colors.hat;
    ctx.beginPath(); ctx.arc(cx - 0.2, cy, 3, Math.PI * 0.4, Math.PI * 1.6); ctx.fill();
    px(ctx, cx - 3, cy - 2, colors.hat, 3, 4);
    px(ctx, cx - 2, cy - 1, shade(colors.hat, 0.2), 1, 1);
  } else {
    ctx.fillStyle = colors.hair;
    ctx.beginPath(); ctx.arc(cx - 0.3, cy, 2.8, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
    px(ctx, cx - 2, cy - 2, colors.hair, 2, 4);
    px(ctx, cx - 1, cy - 1, shade(colors.hair, 0.2), 1, 1);
  }
}

export const SURVIVOR_COLORS = {
  jacket: '#3d4a5c', jacketDark: '#2c3645', jacketLight: '#4f5f74',
  pants: '#3b4252', boots: '#241f1a', skin: '#c99d7d', hair: '#3a2a1e',
};

// Colours for the player sprite based on what they're wearing
export function lookFromEquipment(slots) {
  const skin = '#c99d7d';
  const torso = slots.torso?.def.look;
  const c = {
    skin, hair: '#3a2a1e',
    jacket: torso || '#b8907a',
    pants: slots.legs?.def.look || '#8a7466',
    boots: slots.feet?.def.look || '#b8907a',
    hat: slots.head?.def.look || null,
    gloves: slots.gloves ? '#5a4a3a' : null,
    vest: slots.vest?.def.look || null,
    backpack: slots.back?.def.look || null,
    backpackSize: slots.back ? Math.min(6, slots.back.def.cargo[0] - 1) : 0,
  };
  c.jacketDark = shade(c.jacket, -0.25);
  c.jacketLight = shade(c.jacket, 0.15);
  return c;
}

function paintPlayer(ctx, colors) {
  ctx.clearRect(0, 0, PLAYER_FRAME * PLAYER_FRAMES, PLAYER_FRAME);
  for (let i = 0; i < PLAYER_FRAMES; i++) {
    const phase = i === 0 ? 0 : ((i - 1) / (PLAYER_FRAMES - 1)) * Math.PI * 2;
    drawPerson(ctx, i * PLAYER_FRAME, 0, phase, i > 0, colors);
  }
  outline(ctx.canvas, [10, 12, 9, 170]);
}

export function makePlayerSheet(scene, key = 'player', colors = SURVIVOR_COLORS) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, PLAYER_FRAME * PLAYER_FRAMES, PLAYER_FRAME);
  for (let i = 0; i < PLAYER_FRAMES; i++) tex.add(i, 0, i * PLAYER_FRAME, 0, PLAYER_FRAME, PLAYER_FRAME);
  paintPlayer(tex.getContext(), colors);
  tex.refresh();
  return tex;
}

export function repaintPlayer(tex, colors) {
  paintPlayer(tex.getContext(), colors);
  tex.refresh();
}

// Trees ---------------------------------------------------------------

function paletteIndex(palette, t) {
  return palette[Math.max(0, Math.min(palette.length - 1, Math.floor(t * palette.length)))];
}

function makeConifer(size, seed, palette) {
  const { c, ctx } = makeCanvas(size, size);
  const rand = mulberry32(seed);
  const R0 = size / 2 - 1, cx = size / 2, cy = size / 2;
  const spokes = 7 + Math.floor(rand() * 4), phase = rand() * 6;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const wob = 0.8 + 0.2 * Math.cos(a * spokes + phase) + (valueNoise(a * 3 + 10, r * 0.3, seed) - 0.5) * 0.18;
    const R = R0 * wob;
    if (r > R) continue;
    // tiers of branches give ring-shaped shading
    const tier = (r / R0) * 4;
    const tierShade = 0.25 * (tier - Math.floor(tier));
    const light = (-(dx + dy) / (R0 * 2.2));
    const spoke = 0.12 * Math.cos(a * spokes * 2 + phase * 2);
    let t = 0.55 + light + spoke - tierShade - (r / R0) * 0.2 + (rand() - 0.5) * 0.16;
    if (r > R - 1.3) t = 0;
    px(ctx, x, y, paletteIndex(palette, t));
  }
  // tip
  px(ctx, cx - 1, cy - 1, palette[palette.length - 1], 2, 2);
  return c;
}

function makeBlobTree(size, seed, palette, opts = {}) {
  const { c, ctx } = makeCanvas(size, size);
  const rand = mulberry32(seed);
  const cx = size / 2, cy = size / 2, R = size / 2 - 2;
  const blobs = [];
  const n = opts.blobs || 9;
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, d = rand() * R * 0.55;
    blobs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: R * (0.38 + rand() * 0.25) });
  }
  blobs.push({ x: cx, y: cy, r: R * 0.55 });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let best = -1, bb = null;
    for (const b of blobs) {
      const d = Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y);
      const h = 1 - d / b.r;
      if (h > best) { best = h; bb = b; }
    }
    if (best <= 0) continue;
    const nx = (x + 0.5 - bb.x) / bb.r, ny = (y + 0.5 - bb.y) / bb.r;
    let t = 0.35 + best * 0.45 - (nx + ny) * 0.28 + (rand() - 0.5) * 0.2;
    if (best < 0.08) t = 0;
    let col = paletteIndex(palette, t);
    if (opts.speckle && rand() < opts.speckle) col = opts.speckleColors[Math.floor(rand() * opts.speckleColors.length)];
    px(ctx, x, y, col);
  }
  return c;
}

const SPRUCE_PAL = ['#141f15', '#1c2a1c', '#233423', '#2b3f2a', '#344a31', '#3f5639'];
const PINE_PAL = ['#16201a', '#1f2d22', '#29392b', '#334636', '#3e5340', '#4a6049'];
const BIRCH_PAL = ['#232f17', '#33431f', '#435628', '#556a31', '#6a7d3a', '#829044'];
const OAK_PAL = ['#1e2814', '#2a3a1b', '#384b22', '#47602b', '#587236', '#6b8240'];
const BUSH_PAL = ['#1e2814', '#2c3c1c', '#3a4d24', '#4a5f2c', '#5b7036'];

export const TREE_TYPES = [
  { key: 'spruce', count: 3, size: 46, radius: 21, trunk: 0.45 },
  { key: 'pine', count: 2, size: 50, radius: 23, trunk: 0.45 },
  { key: 'birch', count: 3, size: 38, radius: 17, trunk: 0.4 },
  { key: 'oak', count: 2, size: 52, radius: 24, trunk: 0.5 },
];

export function makeTrees(scene) {
  for (let i = 0; i < 3; i++) addCanvasTexture(scene, `spruce${i}`, makeConifer(46, 500 + i * 7, SPRUCE_PAL));
  for (let i = 0; i < 2; i++) addCanvasTexture(scene, `pine${i}`, makeBlobTree(50, 600 + i * 7, PINE_PAL, { blobs: 14 }));
  for (let i = 0; i < 3; i++) addCanvasTexture(scene, `birch${i}`, makeBlobTree(38, 700 + i * 7, BIRCH_PAL, { blobs: 8, speckle: 0.06, speckleColors: ['#a8913a', '#9a7a2e', '#b8a24a'] }));
  for (let i = 0; i < 2; i++) addCanvasTexture(scene, `oak${i}`, makeBlobTree(52, 800 + i * 7, OAK_PAL, { blobs: 12, speckle: 0.02, speckleColors: ['#8a6a2a'] }));
  for (let i = 0; i < 3; i++) addCanvasTexture(scene, `bush${i}`, makeBlobTree(18, 900 + i * 7, BUSH_PAL, { blobs: 5 }));
}

// Door leaf: 16x4, hinge on the left
export function makeDoor(scene) {
  const { c, ctx } = makeCanvas(16, 4);
  px(ctx, 0, 0, '#2e2014', 16, 4);
  px(ctx, 1, 1, '#6a4b30', 14, 2);
  px(ctx, 1, 1, '#7d5a3b', 14, 1);
  px(ctx, 12, 1, '#c2b28a', 1, 2);
  addCanvasTexture(scene, 'door', c);
}

// Cars: 32x64, front facing up (north)
const CAR_COLORS = ['#5d6b5a', '#7a6e52', '#4c5a6e', '#7d4038', '#8a8a82', '#6a5a3e'];
export const CAR_VARIANTS = CAR_COLORS.length + 1; // +1 burnt wreck

export function makeCars(scene) {
  for (let i = 0; i < CAR_VARIANTS; i++) {
    const burnt = i === CAR_COLORS.length;
    const body = burnt ? '#2e2a26' : CAR_COLORS[i];
    const rand = mulberry32(3000 + i);
    const { c, ctx } = makeCanvas(32, 64);
    // wheels
    for (const wy of [10, 44]) { px(ctx, 2, wy, '#141414', 3, 10); px(ctx, 27, wy, '#141414', 3, 10); }
    // body
    ctx.fillStyle = '#16140f';
    roundRect(ctx, 3, 3, 26, 58, 4); ctx.fill();
    ctx.fillStyle = body;
    roundRect(ctx, 4, 4, 24, 56, 3); ctx.fill();
    // light from top-left
    px(ctx, 5, 5, shade(body, 0.12), 2, 52);
    px(ctx, 25, 6, shade(body, -0.2), 2, 52);
    // hood seams
    px(ctx, 9, 5, shade(body, -0.15), 1, 12); px(ctx, 22, 5, shade(body, -0.15), 1, 12);
    // windshield, roof, rear window
    const glass = burnt ? '#141210' : '#25313a';
    ctx.fillStyle = glass; ctx.beginPath(); ctx.moveTo(7, 24); ctx.lineTo(25, 24); ctx.lineTo(23, 18); ctx.lineTo(9, 18); ctx.closePath(); ctx.fill();
    if (!burnt) px(ctx, 11, 19, '#5f7480', 6, 1);
    px(ctx, 7, 24, burnt ? '#3a3631' : shade(body, 0.08), 18, 20);
    px(ctx, 7, 24, burnt ? '#2a2622' : shade(body, 0.18), 18, 1);
    ctx.fillStyle = glass; ctx.beginPath(); ctx.moveTo(7, 44); ctx.lineTo(25, 44); ctx.lineTo(23, 49); ctx.lineTo(9, 49); ctx.closePath(); ctx.fill();
    // side windows
    px(ctx, 5, 25, glass, 2, 18); px(ctx, 25, 25, glass, 2, 18);
    // lights
    px(ctx, 6, 4, burnt ? '#3a3631' : '#d8d4b8', 4, 2); px(ctx, 22, 4, burnt ? '#3a3631' : '#d8d4b8', 4, 2);
    px(ctx, 6, 58, '#6a2a22', 4, 2); px(ctx, 22, 58, '#6a2a22', 4, 2);
    // rust and grime
    const rust = burnt ? ['#5a3a22', '#4a2e1c', '#1e1c1a'] : ['#6a4a2a', '#5a3a22', '#7a5a32'];
    const spots = burnt ? 60 : 14;
    for (let k = 0; k < spots; k++) {
      const x = 4 + Math.floor(rand() * 24), y = 4 + Math.floor(rand() * 56);
      if (!burnt && y > 18 && y < 50 && x > 6 && x < 26) continue;
      px(ctx, x, y, rust[Math.floor(rand() * rust.length)], 1 + Math.floor(rand() * 2), 1);
    }
    addCanvasTexture(scene, `car${i}`, c);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

// Utility pole seen from above: post + crossarm
export function makePole(scene) {
  const { c, ctx } = makeCanvas(18, 18);
  px(ctx, 1, 7, '#2a1f14', 16, 4);
  px(ctx, 2, 8, '#5a4530', 14, 2);
  px(ctx, 2, 8, '#6d5639', 14, 1);
  ctx.fillStyle = '#2a1f14'; ctx.beginPath(); ctx.arc(9, 9, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5e4a32'; ctx.beginPath(); ctx.arc(9, 9, 2.5, 0, Math.PI * 2); ctx.fill();
  px(ctx, 8, 8, '#7a6244', 1, 1);
  for (const x of [2, 15]) px(ctx, x, 8, '#9a9a90', 1, 2);
  addCanvasTexture(scene, 'pole', c);
}

// Well: round stone ring with a little roof
export function makeWell(scene) {
  const { c, ctx } = makeCanvas(24, 24);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(14, 15, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a4740'; ctx.beginPath(); ctx.arc(12, 12, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a776c'; ctx.beginPath(); ctx.arc(12, 12, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1e20'; ctx.beginPath(); ctx.arc(12, 12, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a3a40'; ctx.beginPath(); ctx.arc(12, 12, 4, 0, Math.PI * 2); ctx.fill();
  // little wooden roof beam across
  px(ctx, 1, 10, '#2e2014', 22, 4); px(ctx, 2, 11, '#6a4b30', 20, 2);
  outline(c);
  addCanvasTexture(scene, 'well', c);
}

// Roofs -----------------------------------------------------------------

export const ROOF_STYLES = ['metal_rust', 'metal_green', 'slate', 'shingle', 'flat'];
export const ROOF_OVERHANG = 3;

export function makeRoof(scene, key, wT, hT, style, seed) {
  const W = wT * TILE + ROOF_OVERHANG * 2, H = hT * TILE + ROOF_OVERHANG * 2;
  const { c, ctx } = makeCanvas(W, H);
  const rand = mulberry32(seed);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const ridgeH = W >= H; // ridge runs east-west
  const base = {
    metal_rust: '#7d4a36', metal_green: '#4e5e48', slate: '#5c6066', shingle: '#5e4a3a', flat: '#56564f',
  }[style];
  const [br, bg, bb] = hex(base);
  const rustC = [112, 66, 38];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let f = 1;
    if (style !== 'flat') {
      // which slope are we on? north/west slope is lit
      const along = ridgeH ? y / H : x / W;
      const lit = along < 0.5;
      f *= lit ? 1.12 : 0.78;
      // darken towards the eaves slightly
      const toEdge = Math.abs(along - 0.5) * 2;
      f *= 1 - toEdge * 0.08;
      // ridge cap
      if (Math.abs(along - 0.5) * (ridgeH ? H : W) < 1.5) f = 1.3;
      if (style.startsWith('metal')) {
        const k = ridgeH ? x : y;
        if (k % 3 === 0) f *= 0.82; else if (k % 3 === 1) f *= 1.08;
      } else {
        const rowSize = 3;
        const pa = ridgeH ? y : x, pb = ridgeH ? x : y;
        const row = Math.floor(pa / rowSize);
        if (pa % rowSize === 0) f *= 0.75;
        const tileIdx = Math.floor((pb + (row % 2) * 2) / 4);
        if ((pb + (row % 2) * 2) % 4 === 0) f *= 0.85;
        f *= 0.92 + hash2(tileIdx, row, seed) * 0.16;
      }
    } else {
      f *= 0.94 + rand() * 0.1;
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (edge < 3) f = edge === 0 ? 0.6 : 1.18;
      else if (edge === 3) f = 0.7;
    }
    let r = br * f, g = bg * f, b = bb * f;
    // weathering / rust patches
    const n = valueNoise(x / 9, y / 9, seed);
    if (style.startsWith('metal') && n > 0.62) {
      const t = Math.min(1, (n - 0.62) * 3);
      r += (rustC[0] * f - r) * t; g += (rustC[1] * f - g) * t; b += (rustC[2] * f - b) * t;
    } else if (n < 0.3) { const t = (0.3 - n) * 0.6; r *= 1 - t; g *= 1 - t * 0.8; b *= 1 - t; }
    // outline
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { r = 20; g = 18; b = 15; }
    const i = (y * W + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (style !== 'flat') {
    // chimney
    const cxp = Math.floor(W * (0.25 + rand() * 0.5)), cyp = ridgeH ? Math.floor(H * 0.3) : Math.floor(H * (0.25 + rand() * 0.5));
    const chx = ridgeH ? cxp : Math.floor(W * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(chx + 2, cyp + 3, 8, 8);
    px(ctx, chx, cyp, '#3a1e16', 8, 8);
    px(ctx, chx + 1, cyp + 1, '#8a4a38', 6, 6);
    px(ctx, chx + 2, cyp + 2, '#1a1412', 4, 4);
  } else {
    // vents and stains
    for (let i = 0; i < 3; i++) {
      const vx = 6 + Math.floor(rand() * (W - 18)), vy = 6 + Math.floor(rand() * (H - 18));
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(vx + 2, vy + 2, 7, 7);
      px(ctx, vx, vy, '#2a2a26', 7, 7); px(ctx, vx + 1, vy + 1, '#7a7a72', 5, 5); px(ctx, vx + 2, vy + 2, '#5a5a54', 3, 3);
    }
  }
  addCanvasTexture(scene, key, c);
  return { w: W, h: H };
}

// Build all ground tile canvases: groundTiles[type][variant]
export function buildGroundTiles() {
  const tiles = [];
  for (let t = 0; t < GROUND_COUNT; t++) {
    tiles[t] = [];
    for (let v = 0; v < VARIANTS; v++) tiles[t][v] = groundTile(t, v);
  }
  return tiles;
}
export const GROUND_VARIANTS = VARIANTS;
