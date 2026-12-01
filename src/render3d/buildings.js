// Turns the 2D building floor plans into 3D houses: foundations, floors,
// walls with window and door openings, ceilings, roofs, furniture and doors.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { MAT, floorMaterial } from './materials.js';
import { S, WS, FURNITURE } from '../world/tiles.js';
import { mulberry32, hash2 } from '../rng.js';
import { beamSpan, beamBoxes as beamBoxesOf } from '../world/beams.js';
import { TEMPLATES } from '../world/templates.js';

export const STOREY_H = 3.0;
export function storeysOf(b) { return TEMPLATES[b.name]?.storeys || 1; }
// height of the top of the walls (before the roof)
export function buildingTop(b) { return (b.floorY || 0) + WALL_H + (storeysOf(b) - 1) * STOREY_H; }

export const WALL_H = 2.8;
const T = 0.22;                 // wall thickness
const A = 0.5 - T / 2, B = 0.5 + T / 2;
const DOOR_H = 2.1;

const WALL_MAT = { [WS.WOOD]: 'wood', [WS.BRICK]: 'brick', [WS.PLASTER]: 'plaster', [WS.PANEL]: 'panel', [WS.CANVAS]: 'canvas', [WS.METAL]: 'metal', [WS.TARP]: 'canvas' };
const WALL_COL = { [WS.WOOD]: '#e8dccc', [WS.BRICK]: '#ffffff', [WS.PLASTER]: '#f4ece0', [WS.PANEL]: '#f0f0ea', [WS.CANVAS]: '#9aa874', [WS.METAL]: '#b8c4a8', [WS.TARP]: '#ffffff' };
// Colour corrections (linear) so each wall texture averages out to the real thing:
// weathered timber, red Russian brick, cream plaster, light grey concrete panels,
// olive army canvas, grey-green corrugated steel
const WALL_TINT = { [WS.WOOD]: [0.92, 0.781, 0.681], [WS.BRICK]: [0.893, 0.423, 0.336], [WS.PLASTER]: [3.47, 3.681, 3.855], [WS.PANEL]: [1.587, 2.061, 2.595], [WS.CANVAS]: [0.466, 0.707, 0.649], [WS.METAL]: [2.212, 2.443, 2.202], [WS.TARP]: [2.9, 3.3, 4.4] };
// plaster comes in a few colours: cream, white, pale yellow, pale blue, pale green
const PLASTER_VAR = [[1, 1, 1], [1.08, 1.08, 1.12], [1.1, 1.0, 0.72], [0.85, 0.95, 1.12], [0.9, 1.02, 0.88]];
export function wallColor(style, seed = 0) {
  const t = WALL_TINT[style] || [1, 1, 1];
  if (style === WS.PLASTER) { const v = PLASTER_VAR[seed % PLASTER_VAR.length]; return [t[0] * v[0], t[1] * v[1], t[2] * v[2]]; }
  return t;
}
const ROOF = {
  metal_rust: { mat: 'roof_rust', col: '#ffffff' }, metal_green: { mat: 'metal', col: '#c4d8b0' },
  slate: { mat: 'slate', col: '#ffffff' }, shingle: { mat: 'shingle', col: '#ffffff' }, flat: { mat: 'tar', col: '#ffffff' }, canvas: { mat: 'canvas', tint: [0.47, 0.7, 0.65] }, canvas_white: { mat: 'canvas', tint: [2.7, 3.1, 4.1] },
};

// Height of the top surface of each kind of furniture (for placing loot)
export const FURN_TOP = { B: 0.55, b: 0.55, T: 0.76, h: 0.46, K: 0.9, R: 1.75, C: 0.92, k: 0.92, A: 1.95, n: 1.85, F: 0.45, v: 0.78, t: 0.42, u: 0.56, S: 1.42, x: 0.62, o: 0.92, H: 0.92, L: 1.8, w: 0.9, r: 0.02, y: 0.62 };

export function buildingFloorY(w, b) {
  let maxH = -Infinity;
  for (const [x, z] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]]) maxH = Math.max(maxH, w.heightAt(x, z));
  return maxH + 0.18;
}

export function buildBuilding(w, b, groundTiles) {
  const m = new Mesher().origin(b.x, b.y);
  const rand = mulberry32(b.seed);
  const fy = b.floorY ?? (b.floorY = buildingFloorY(w, b));
  b.wallStyle = b.wall ?? w.wallStyle[w.idx(b.x, b.y)];
  const top = fy + WALL_H;
  let minH = Infinity;
  for (let z = b.y; z <= b.y + b.h; z++) for (let x = b.x; x <= b.x + b.w; x++) minH = Math.min(minH, w.heightAt(x, z));

  // Foundation plinth
  m.box('panel', b.x, minH - 0.5, b.y, b.x + b.w, fy - 0.015, b.y + b.h, color('#6a6862'));

  const floors = new Map();
  for (let ty = b.y; ty < b.y + b.h; ty++) for (let tx = b.x; tx < b.x + b.w; tx++) {
    const k = w.idx(tx, ty);
    const s = w.struct[k];
    const inside = w.building[k] === b.id + 1;
    // Floors (also under walls so there are no gaps)
    if (inside || s) {
      const g = w.ground[k];
      if (!floors.has(g)) floors.set(g, []);
      floors.get(g).push([tx, ty]);
    }
    if (s === S.WALL || s === S.WINDOW) wallTile(m, w, tx, ty, fy, s === S.WINDOW ? w.winState[k] || 1 : 0, rand);
    else if (s === S.DOORWAY) doorFrame(m, w, tx, ty, fy);
    const ch = w.getFurn(tx, ty);
    if (ch) furniture(m, w, tx, ty, fy, ch, w.furnJoins(tx, ty), w.furnState[k], rand);
  }

  // Ceiling
  m.quad('grit', [b.x, top, b.y], [b.x + b.w, top, b.y], [b.x + b.w, top, b.y + b.h], [b.x, top, b.y + b.h], [0, -1, 0], [[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]], color('#77726a'));

  // Upper floors (seen from outside), roof and decorations
  const roofBase = upperFloors(m, b, fy, rand);
  roof(m, b, roofBase, rand);
  special(m, b, roofBase, rand);

  const group = m.build();
  // Floors use the pixel-art floor textures
  const fm = new Mesher();
  for (const [g, tiles] of floors) {
    const mat = floorMaterial(groundTiles, g);
    for (const [tx, ty] of tiles) {
      const u = tx - b.x, v = ty - b.y;
      fm.quad(mat, [tx, fy, ty + 1], [tx + 1, fy, ty + 1], [tx + 1, fy, ty], [tx, fy, ty], [0, 1, 0], [[u, -v - 1], [u + 1, -v - 1], [u + 1, -v], [u, -v]], [1, 1, 1]);
    }
  }
  for (const { mat, geo } of fm.geometries()) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function wallConnOf(w, tx, ty) { return w.wallConn(tx, ty); }

// Wall beam: centre post plus arms toward connected neighbours
function beamBoxes(conn) {
  const out = [[A, A, B, B]];
  if (conn & 1) out.push([A, 0, B, A]);
  if (conn & 4) out.push([A, B, B, 1]);
  if (conn & 8) out.push([0, A, A, B]);
  if (conn & 2) out.push([B, A, 1, B]);
  return out;
}

function wallTile(m, w, tx, ty, fy, win, rand) {
  const k = w.idx(tx, ty);
  const style = w.wallStyle[k];
  const mat = WALL_MAT[style], col = wallColor(style, (w.building[k] || w.rectOwner?.[k] || 0) * 7);
  const conn = wallConnOf(w, tx, ty);
  const span = beamSpan(w, tx, ty);
  const boxes = beamBoxesOf(span, conn);
  const top = fy + WALL_H;
  if (!win) {
    for (const [x0, z0, x1, z1] of boxes) m.box(mat, tx + x0, fy, ty + z0, tx + x1, top, ty + z1, col);
    return;
  }
  // Window: sill below, header above, opening in between
  const horiz = (conn & 10) || !(conn & 5);
  const sill = fy + 0.9, head = fy + 2.0;
  const xc = (span.x0 + span.x1) / 2, zc = (span.z0 + span.z1) / 2;
  for (const [x0, z0, x1, z1] of boxes) {
    m.box(mat, tx + x0, fy, ty + z0, tx + x1, sill, ty + z1, col);
    m.box(mat, tx + x0, head, ty + z0, tx + x1, top, ty + z1, col);
  }
  const frame = color('#d8d0c0');
  if (horiz) {
    m.box('grit', tx + 0.02, sill, ty + span.z0 - 0.02, tx + 0.98, sill + 0.05, ty + span.z1 + 0.02, frame);
    m.box('grit', tx + 0.47, sill, ty + zc - 0.03, tx + 0.53, head, ty + zc + 0.03, frame);
  } else {
    m.box('grit', tx + span.x0 - 0.02, sill, ty + 0.02, tx + span.x1 + 0.02, sill + 0.05, ty + 0.98, frame);
    m.box('grit', tx + xc - 0.03, sill, ty + 0.47, tx + xc + 0.03, head, ty + 0.53, frame);
  }
  const g = [1, 1, 1];
  if (win === 1) {
    if (horiz) m.quad('glass', [tx, sill, ty + zc], [tx + 1, sill, ty + zc], [tx + 1, head, ty + zc], [tx, head, ty + zc], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], g);
    else m.quad('glass', [tx + xc, sill, ty + 1], [tx + xc, sill, ty], [tx + xc, head, ty], [tx + xc, head, ty + 1], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], g);
  } else if (win === 2) {
    for (let i = 0; i < 3; i++) {
      const a = rand() * 0.8, h = 0.15 + rand() * 0.35;
      if (horiz) m.tri('glass', [tx + a, sill + 0.05, ty + zc], [tx + a + 0.22, sill + 0.05, ty + zc], [tx + a + 0.1, sill + h, ty + zc], g);
      else m.tri('glass', [tx + xc, sill + 0.05, ty + a], [tx + xc, sill + 0.05, ty + a + 0.22], [tx + xc, sill + h, ty + a + 0.1], g);
    }
  } else if (win === 3) {
    const plank = color('#7a5c3a');
    for (const yy of [sill + 0.15, sill + 0.5, sill + 0.85]) {
      for (const side of [-1, 1]) {
        if (horiz) { const zz = side < 0 ? span.z0 - 0.04 : span.z1; m.box('wood', tx - 0.05, yy, ty + zz, tx + 1.05, yy + 0.2, ty + zz + 0.04, plank); }
        else { const xx = side < 0 ? span.x0 - 0.04 : span.x1; m.box('wood', tx + xx, yy, ty - 0.05, tx + xx + 0.04, yy + 0.2, ty + 1.05, plank); }
      }
    }
  }
}

function doorFrame(m, w, tx, ty, fy) {
  const k = w.idx(tx, ty);
  const style = w.wallStyle[k];
  const mat = WALL_MAT[style], col = wallColor(style, (w.building[k] || w.rectOwner?.[k] || 0) * 7);
  const d = w.doors.get(k);
  const sp = beamSpan(w, tx, ty);
  const top = fy + WALL_H;
  if (d && d.horizontal) {
    m.box(mat, tx, fy + DOOR_H, ty + sp.z0, tx + 1, top, ty + sp.z1, col);
    m.box('grit', tx, fy, ty + sp.z0, tx + 1, fy + 0.03, ty + sp.z1, color('#4a3a2a'));
  } else {
    m.box(mat, tx + sp.x0, fy + DOOR_H, ty, tx + sp.x1, top, ty + 1, col);
    m.box('grit', tx + sp.x0, fy, ty, tx + sp.x1, fy + 0.03, ty + 1, color('#4a3a2a'));
  }
}

// Door leaf mesh with its pivot at the hinge
export function buildDoor(w, d, fy) {
  const m = new Mesher();
  const col = color(['#6a4b30', '#5a4a3a', '#4a5a4a', '#6a5a48'][d.tx % 4]);
  m.box('wood', 0, 0, -0.025, 0.96, DOOR_H - 0.02, 0.025, col, { uvs: 1 });
  m.box('grit', 0.8, 0.95, -0.06, 0.86, 1.0, 0.06, color('#c2b28a'));
  const leaf = m.build();
  const pivot = new THREE.Group();
  pivot.add(leaf);
  const sp = beamSpan(w, d.tx, d.ty);
  if (d.horizontal) { pivot.position.set(d.tx + 0.02, fy, d.ty + (sp.z0 + sp.z1) / 2); d.closedRot = 0; }
  else { pivot.position.set(d.tx + (sp.x0 + sp.x1) / 2, fy, d.ty + 0.02); d.closedRot = -Math.PI / 2; }
  pivot.rotation.y = d.closedRot;
  leaf.traverse((o) => { o.userData.door = d; });
  return pivot;
}

function roof(m, b, top, rand) {
  const style = ROOF[b.roofStyle] || ROOF.metal_rust;
  const col = style.tint || color(style.col);
  const o = 0.35; // overhang
  const x0 = b.x - o, x1 = b.x + b.w + o, z0 = b.y - o, z1 = b.y + b.h + o;
  if (b.roofStyle === 'flat') {
    m.box('tar', b.x - 0.1, top, b.y - 0.1, b.x + b.w + 0.1, top + 0.25, b.y + b.h + 0.1, col);
    m.box('panel', b.x - 0.1, top + 0.25, b.y - 0.1, b.x + b.w + 0.1, top + 0.55, b.y + 0.1, color('#8a8a82'));
    m.box('panel', b.x - 0.1, top + 0.25, b.y + b.h - 0.1, b.x + b.w + 0.1, top + 0.55, b.y + b.h + 0.1, color('#8a8a82'));
    m.box('panel', b.x - 0.1, top + 0.25, b.y, b.x + 0.1, top + 0.55, b.y + b.h, color('#8a8a82'));
    m.box('panel', b.x + b.w - 0.1, top + 0.25, b.y, b.x + b.w + 0.1, top + 0.55, b.y + b.h, color('#8a8a82'));
    for (let i = 0; i < 2; i++) { const vx = b.x + 1.5 + rand() * (b.w - 3), vz = b.y + 1.5 + rand() * (b.h - 3); m.box('grit', vx, top + 0.25, vz, vx + 0.6, top + 0.7, vz + 0.6, color('#6a6a64')); }
    return;
  }
  const ridgeX = b.w >= b.h;
  const span = ridgeX ? b.h : b.w;
  const rise = Math.min(2.6, span * 0.38);
  const ry = top + rise;
  const wall = wallColor(b.wallStyle ?? 0, (b.id + 1) * 7);
  const wm = WALL_MAT[b.wallStyle ?? 0] || 'wood';
  if (ridgeX) {
    const zm = b.y + b.h / 2;
    // north and south slopes (top side and underside)
    m.quad(style.mat, [x0, top - 0.1, z0], [x0, ry, zm], [x1, ry, zm], [x1, top - 0.1, z0], [0, 0.8, -0.6], uvRect(x1 - x0, Math.hypot(rise, zm - z0)), col.map((v) => v * 1.08));
    m.quad(style.mat, [x1, top - 0.1, z1], [x1, ry, zm], [x0, ry, zm], [x0, top - 0.1, z1], [0, 0.8, 0.6], uvRect(x1 - x0, Math.hypot(rise, z1 - zm)), col.map((v) => v * 0.85));
    m.quad('grit', [x1, top - 0.1, z0], [x1, ry - 0.05, zm], [x0, ry - 0.05, zm], [x0, top - 0.1, z0], [0, -1, 0], uvRect(1, 1), color('#4a443c'));
    m.quad('grit', [x0, top - 0.1, z1], [x0, ry - 0.05, zm], [x1, ry - 0.05, zm], [x1, top - 0.1, z1], [0, -1, 0], uvRect(1, 1), color('#4a443c'));
    // gable ends
    for (const gx of [b.x, b.x + b.w]) {
      m.tri(wm, [gx, top, b.y], [gx, top, b.y + b.h], [gx, ry - 0.05, zm], wall);
      m.tri(wm, [gx, top, b.y + b.h], [gx, top, b.y], [gx, ry - 0.05, zm], wall);
    }
    // ridge cap
    m.box(style.mat, x0, ry - 0.05, zm - 0.12, x1, ry + 0.06, zm + 0.12, col.map((v) => v * 0.7));
    const cx = b.x + 1 + rand() * (b.w - 2.5);
    m.box('brick', cx, top + rise * 0.4, zm - 1.4, cx + 0.6, ry + 0.9, zm - 0.8, color('#8a4a38'));
  } else {
    const xm = b.x + b.w / 2;
    m.quad(style.mat, [x0, top - 0.1, z1], [xm, ry, z1], [xm, ry, z0], [x0, top - 0.1, z0], [-0.6, 0.8, 0], uvRect(z1 - z0, Math.hypot(rise, xm - x0)), col.map((v) => v * 1.08));
    m.quad(style.mat, [x1, top - 0.1, z0], [xm, ry, z0], [xm, ry, z1], [x1, top - 0.1, z1], [0.6, 0.8, 0], uvRect(z1 - z0, Math.hypot(rise, x1 - xm)), col.map((v) => v * 0.85));
    m.quad('grit', [x0, top - 0.1, z0], [xm, ry - 0.05, z0], [xm, ry - 0.05, z1], [x0, top - 0.1, z1], [0, -1, 0], uvRect(1, 1), color('#4a443c'));
    m.quad('grit', [x1, top - 0.1, z1], [xm, ry - 0.05, z1], [xm, ry - 0.05, z0], [x1, top - 0.1, z0], [0, -1, 0], uvRect(1, 1), color('#4a443c'));
    for (const gz of [b.y, b.y + b.h]) {
      m.tri(wm, [b.x, top, gz], [b.x + b.w, top, gz], [xm, ry - 0.05, gz], wall);
      m.tri(wm, [b.x + b.w, top, gz], [b.x, top, gz], [xm, ry - 0.05, gz], wall);
    }
    m.box(style.mat, xm - 0.12, ry - 0.05, z0, xm + 0.12, ry + 0.06, z1, col.map((v) => v * 0.7));
  }
}
function uvRect(w, h) { return [[0, 0], [0, h], [w, h], [w, 0]]; }

// ---- Furniture --------------------------------------------------------------
function furniture(m, w, tx, ty, fy, ch, joins, state, rand) {
  const x = tx, z = ty, y = fy;
  const h = hash2(tx, ty, 77);
  // inset on sides that don't join another tile of the same piece
  const ins = (d) => [joins & 8 ? 0 : d, joins & 1 ? 0 : d, joins & 2 ? 1 : 1 - d, joins & 4 ? 1 : 1 - d];
  const wood = color('#6a4a2e'), dark = color('#3a2717');
  switch (ch) {
    case 'B': case 'b': {
      const [a, c, e, f] = ins(0.06);
      const blanket = color(['#5b6b7a', '#7a5450', '#5e6e52', '#6f6a5a'][Math.floor(hash2(tx >> 1, ty >> 1, 3) * 4)]);
      m.box('grit', x + a, y, z + c, x + e, y + 0.35, z + f, dark);
      if (state === 1) { m.box('grit', x + a + 0.05, y + 0.35, z + c + 0.05, x + e - 0.05, y + 0.5, z + f - 0.05, color('#8a8474')); m.rbox('grit', x + 0.5, y + 0.56, z + 0.5, 0.7, 0.1, 0.5, h * 3, blanket); }
      else m.box('grit', x + a + 0.03, y + 0.35, z + c + 0.03, x + e - 0.03, y + 0.55, z + f - 0.03, blanket);
      if (ch === 'B') {
        const px = joins & 2 ? 0.15 : joins & 8 ? 0.85 : 0.5, pz = joins & 4 ? 0.2 : joins & 1 ? 0.8 : 0.5;
        m.rbox('grit', x + px, y + 0.6, z + pz, 0.5, 0.12, 0.35, joins & 10 ? Math.PI / 2 : 0, color('#d6d0bd'));
      }
      break;
    }
    case 'T': {
      if (state === 1) { // flipped over
        m.rbox('grit', x + 0.5, y + 0.05, z + 0.5, 1, 0.06, 1, 0, color('#4a3320'));
        for (const [lx, lz] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) m.box('grit', x + lx - 0.04, y + 0.08, z + lz - 0.04, x + lx + 0.04, y + 0.75, z + lz + 0.04, wood);
        break;
      }
      const [a, c, e, f] = ins(0.06);
      m.box('wood', x + a, y + 0.72, z + c, x + e, y + 0.78, z + f, wood);
      for (const [lx, lz, need] of [[a + 0.05, c + 0.05, 9], [e - 0.05, c + 0.05, 3], [a + 0.05, f - 0.05, 12], [e - 0.05, f - 0.05, 6]]) {
        if (joins & need) continue;
        m.box('grit', x + lx - 0.03, y, z + lz - 0.03, x + lx + 0.03, y + 0.72, z + lz + 0.03, dark);
      }
      if (h < 0.3) m.box('grit', x + 0.4, y + 0.78, z + 0.4, x + 0.6, y + 0.8, z + 0.6, color('#c8c4b4'));
      break;
    }
    case 'h': {
      if (state === 1) { m.rbox('grit', x + 0.5, y + 0.2, z + 0.5, 0.42, 0.42, 0.42, h * 6, wood); break; }
      m.box('grit', x + 0.3, y + 0.42, z + 0.3, x + 0.7, y + 0.47, z + 0.7, wood);
      for (const [lx, lz] of [[0.32, 0.32], [0.68, 0.32], [0.32, 0.68], [0.68, 0.68]]) m.box('grit', x + lx - 0.02, y, z + lz - 0.02, x + lx + 0.02, y + 0.42, z + lz + 0.02, dark);
      m.box('grit', x + 0.3, y + 0.47, z + 0.3, x + 0.7, y + 0.95, z + 0.34, wood);
      break;
    }
    case 'K': {
      m.box('grit', x + 0.05, y, z + 0.05, x + 0.95, y + 0.88, z + 0.95, color('#c9c6bb'));
      for (const [bx, bz] of [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]]) m.cyl('grit', x + bx, y + 0.88, z + bz, 0.12, y + 0.9, 0.12, 8, color('#2b2b29'));
      break;
    }
    case 'R': {
      m.box('grit', x + 0.08, y, z + 0.08, x + 0.92, y + 1.75, z + 0.92, color(state === 1 ? '#bdbbb2' : '#d3d1c8'));
      if (state === 1) m.rbox('grit', x + 0.95, y + 0.9, z + 0.5, 0.05, 1.6, 0.8, 0.9, color('#d3d1c8'));
      break;
    }
    case 'C': case 'k': {
      const [a, c, e, f] = ins(0.04);
      m.box('wood', x + a, y, z + c, x + e, y + 0.86, z + f, color('#6a5a48'));
      m.box('grit', x + a - 0.01, y + 0.86, z + c - 0.01, x + e + 0.01, y + 0.92, z + f + 0.01, color('#8d8b82'));
      if (ch === 'k') m.box('grit', x + 0.25, y + 0.88, z + 0.25, x + 0.75, y + 0.925, z + 0.75, color('#5d6366'));
      break;
    }
    case 'A': {
      m.box('wood', x + 0.06, y, z + 0.08, x + 0.94, y + 1.95, z + 0.92, color('#5e4127'));
      if (state === 1) { m.box('grit', x + 0.1, y, z + 0.1, x + 0.9, y + 0.15, z + 0.9, color('#6a3a32')); }
      break;
    }
    case 'n': {
      m.box('wood', x + 0.05, y, z + 0.2, x + 0.95, y + 1.85, z + 0.8, color('#4f3723'));
      const books = ['#7a3a2a', '#3a5a6a', '#6a6a3a', '#5a3a5a', '#3a6a4a', '#8a7a5a'];
      for (let s = 0; s < 4; s++) for (let i = 0; i < 6; i++) {
        if (hash2(tx * 9 + i, ty * 4 + s, 5) < 0.25) continue;
        m.box('grit', x + 0.1 + i * 0.13, y + 0.1 + s * 0.45, z + 0.15, x + 0.21 + i * 0.13, y + 0.4 + s * 0.45, z + 0.22, color(books[(i + s + tx) % books.length]));
      }
      break;
    }
    case 'F': {
      const [a, c, e, f] = ins(0.05);
      const col = color(['#5a4a3a', '#4a5a4a', '#6a4a42'][Math.floor(hash2(tx >> 2, ty >> 2, 9) * 3)]);
      m.box('grit', x + a, y, z + c, x + e, y + 0.42, z + f, col);
      if (!(joins & 1)) m.box('grit', x + a, y + 0.42, z + c, x + e, y + 0.85, z + c + 0.2, col.map((v) => v * 0.8));
      if (state === 1) for (let i = 0; i < 3; i++) m.blob('grit', x + 0.2 + rand() * 0.6, y + 0.44, z + 0.3 + rand() * 0.5, 0.08, 0.05, 0.08, color('#d8d0b4'), rand, 0.3, 0);
      break;
    }
    case 'v': {
      m.box('wood', x + 0.1, y, z + 0.3, x + 0.9, y + 0.45, z + 0.8, color('#3a2a1a'));
      m.box('grit', x + 0.15, y + 0.45, z + 0.35, x + 0.85, y + 0.95, z + 0.75, color('#2a2724'));
      if (state !== 2) m.box('grit', x + 0.2, y + 0.5, z + 0.34, x + 0.8, y + 0.9, z + 0.35, color(state === 1 ? '#141618' : '#2d3438'));
      break;
    }
    case 't': {
      m.box('grit', x + 0.3, y, z + 0.15, x + 0.7, y + 0.4, z + 0.7, color('#d6d3c9'));
      m.box('grit', x + 0.28, y + 0.4, z + 0.12, x + 0.72, y + 0.8, z + 0.25, color('#c6c3b9'));
      break;
    }
    case 'u': {
      const [a, c, e, f] = ins(0.04);
      m.box('grit', x + a, y, z + c, x + e, y + 0.55, z + f, color('#d6d3c9'));
      m.box('grit', x + a + 0.08, y + 0.5, z + c + 0.08, x + e - 0.08, y + 0.56, z + f - 0.08, color('#9aa8aa'));
      break;
    }
    case 'S': {
      const [a, c, e, f] = ins(0.1);
      const metal = color('#6d6c66');
      for (const sy of [0.05, 0.5, 0.95, 1.4]) m.box('grit', x + a, y + sy, z + c, x + e, y + sy + 0.03, z + f, metal);
      for (const [lx, lz] of [[a, c], [e - 0.04, c], [a, f - 0.04], [e - 0.04, f - 0.04]]) m.box('grit', x + lx, y, z + lz, x + lx + 0.04, y + 1.45, z + lz + 0.04, color('#45443e'));
      if (state !== 1) {
        const goods = ['#a5503a', '#c4a24a', '#4a6a8a', '#6a8a4a', '#8a6a4a', '#b8b0a0'];
        for (const sy of [0.08, 0.53, 0.98]) for (let i = 0; i < 3; i++) {
          if (hash2(tx * 3 + i, ty * 7 + Math.round(sy * 10), 11) < 0.45) continue;
          const gx = x + 0.2 + i * 0.25;
          m.box('grit', gx, y + sy, z + 0.3, gx + 0.18, y + sy + 0.25, z + 0.7, color(goods[(i + tx + ty) % goods.length]));
        }
      }
      break;
    }
    case 'x': {
      if (state === 1) { m.rbox('wood', x + 0.5, y + 0.15, z + 0.5, 0.6, 0.3, 0.6, h * 3, color('#7a6240')); m.rbox('wood', x + 0.7, y + 0.03, z + 0.3, 0.6, 0.04, 0.12, h * 9, color('#7a6240')); break; }
      m.rbox('wood', x + 0.5, y + 0.3, z + 0.5, 0.62, 0.6, 0.62, h * 0.6, color('#7a6240'));
      break;
    }
    case 'o': {
      m.cyl('metal', x + 0.5, y, z + 0.5, 0.3, y + 0.9, 0.3, 10, color(h < 0.5 ? '#4e5a3e' : '#6a3a2a'), { colTop: color('#3a3a34') });
      break;
    }
    case 'H': {
      const [a, c, e, f] = ins(0.04);
      m.box('grit', x + a, y, z + c, x + e, y + 0.9, z + f, color('#a8924e'));
      break;
    }
    case 'L': {
      m.box('grit', x + 0.08, y, z + 0.15, x + 0.92, y + 1.8, z + 0.85, color('#56604e'));
      for (const lx of [0.3, 0.7]) m.box('grit', x + lx - 0.01, y + 0.2, z + 0.14, x + lx + 0.01, y + 1.7, z + 0.15, color('#2a3026'));
      break;
    }
    case 'w': {
      const [a, c, e, f] = ins(0.05);
      m.box('wood', x + a, y + 0.82, z + c, x + e, y + 0.9, z + f, color('#7a6a52'));
      m.box('grit', x + a + 0.05, y, z + c + 0.05, x + e - 0.05, y + 0.82, z + f - 0.05, color('#4e4232'));
      if (h < 0.5) m.box('grit', x + 0.3, y + 0.9, z + 0.4, x + 0.6, y + 0.96, z + 0.5, color('#6e7478'));
      break;
    }
    case 'r': {
      const [a, c, e, f] = ins(0.05);
      const col = color(['#6a3a32', '#3a4a5a', '#5a4a2a'][Math.floor(hash2(tx >> 2, ty >> 2, 21) * 3)]);
      m.box('grit', x + a, y + 0.005, z + c, x + e, y + 0.025, z + f, col);
      break;
    }
    case 'y': {
      m.box('metal', x + 0.05, y + 0.1, z + 0.4, x + 0.95, y + 0.62, z + 0.55, color('#bdbbb2'));
      break;
    }
  }
}

export function isSurfaceChar(ch) { return ch && FURNITURE[ch]; }

// Distant version of a building: four walls, dark windows and the roof
export function buildShell(b) {
  const m = new Mesher().origin(b.x, b.y);
  const rand = mulberry32(b.seed);
  const fy = b.floorY, top = fy + WALL_H;
  b.wallStyle = b.wall;
  const mat = WALL_MAT[b.wall] || 'wood', col = wallColor(b.wall, (b.id + 1) * 7);
  m.box(mat, b.x, fy - 0.6, b.y, b.x + b.w, top, b.y + b.h, col, { faces: 1 | 2 | 16 | 32 });
  // windows as dark panes on the outside
  const dark = [0.05, 0.06, 0.07];
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
    if (b.rows[j][i] !== 'G') continue;
    const x = b.x + i, z = b.y + j;
    if (j === 0) m.quad('grit', [x + 0.9, fy + 0.9, z - 0.01], [x + 0.1, fy + 0.9, z - 0.01], [x + 0.1, fy + 2, z - 0.01], [x + 0.9, fy + 2, z - 0.01], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
    else if (j === b.h - 1) m.quad('grit', [x + 0.1, fy + 0.9, z + 1.01], [x + 0.9, fy + 0.9, z + 1.01], [x + 0.9, fy + 2, z + 1.01], [x + 0.1, fy + 2, z + 1.01], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
    else if (i === 0) m.quad('grit', [x - 0.01, fy + 0.9, z + 0.1], [x - 0.01, fy + 0.9, z + 0.9], [x - 0.01, fy + 2, z + 0.9], [x - 0.01, fy + 2, z + 0.1], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
    else if (i === b.w - 1) m.quad('grit', [x + 1.01, fy + 0.9, z + 0.9], [x + 1.01, fy + 0.9, z + 0.1], [x + 1.01, fy + 2, z + 0.1], [x + 1.01, fy + 2, z + 0.9], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
  }
  const roofBase = upperFloors(m, b, fy, rand, true);
  roof(m, b, roofBase, rand);
  special(m, b, roofBase, rand);
  return m.build({ castShadow: false });
}

// ---- Upper storeys: an outer shell with rows of windows and floor ledges -----------
function upperFloors(m, b, fy, rand, shell = false) {
  const n = storeysOf(b);
  const top = fy + WALL_H;
  if (n <= 1) return top;
  const mat = WALL_MAT[b.wall] || 'plaster', col = wallColor(b.wall, (b.id + 1) * 7);
  const x0 = b.x + 0.39, x1 = b.x + b.w - 0.39, z0 = b.y + 0.39, z1 = b.y + b.h - 0.39;
  const y1 = top + (n - 1) * STOREY_H;
  m.box(mat, x0, top - 0.05, z0, x1, y1, z1, col, { faces: 1 | 2 | 16 | 32 });
  // floor ledges
  const ledge = col.map((v) => v * 0.8);
  for (let f = 0; f < n; f++) {
    const y = top - 0.05 + f * STOREY_H - (f === 0 ? 0 : 0);
    m.box(mat, x0 - 0.06, y - 0.12, z0 - 0.06, x1 + 0.06, y, z1 + 0.06, ledge, { faces: 1 | 2 | 16 | 32 | 4 });
  }
  // windows above every ground-floor window (and in long blank walls)
  const pane = color('#2a3236'), frame = color('#d8d4c8');
  const winAt = (i, j) => { const c = b.rows[j][i]; return c === 'G' || c === 'D' || (c === 'W' && (i + j) % 3 === 1 && i > 0 && j > 0 && i < b.w - 1 && j < b.h - 1) || (c === 'W' && (j === 0 || j === b.h - 1) && i % 3 === 1 && i > 1 && i < b.w - 2) || (c === 'W' && (i === 0 || i === b.w - 1) && j % 3 === 1 && j > 1 && j < b.h - 2); };
  for (let f = 1; f < n; f++) {
    const ya = top + (f - 1) * STOREY_H + 0.85, yb = ya + 1.25;
    for (let i = 1; i < b.w - 1; i++) {
      for (const [j, z, nz] of [[0, z0 - 0.02, -1], [b.h - 1, z1 + 0.02, 1]]) {
        if (!winAt(i, j)) continue;
        const x = b.x + i;
        const dark = hash2(x, f * 31 + j, b.seed) < 0.12 ? color('#0e1012') : pane;
        if (nz < 0) m.quad('grit', [x + 0.88, ya, z], [x + 0.12, ya, z], [x + 0.12, yb, z], [x + 0.88, yb, z], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
        else m.quad('grit', [x + 0.12, ya, z], [x + 0.88, ya, z], [x + 0.88, yb, z], [x + 0.12, yb, z], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
        if (!shell) m.box('grit', x + 0.08, ya - 0.08, Math.min(z, z + nz * 0.08), x + 0.92, ya, Math.max(z, z + nz * 0.08), frame);
      }
    }
    for (let j = 1; j < b.h - 1; j++) {
      for (const [i, x, nx] of [[0, x0 - 0.02, -1], [b.w - 1, x1 + 0.02, 1]]) {
        if (!winAt(i, j)) continue;
        const z = b.y + j;
        const dark = hash2(z, f * 17 + i, b.seed) < 0.12 ? color('#0e1012') : pane;
        if (nx < 0) m.quad('grit', [x, ya, z + 0.12], [x, ya, z + 0.88], [x, yb, z + 0.88], [x, yb, z + 0.12], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
        else m.quad('grit', [x, ya, z + 0.88], [x, ya, z + 0.12], [x, yb, z + 0.12], [x, yb, z + 0.88], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
      }
    }
  }
  // top of the shell (seen from the air under a flat roof's parapet)
  m.quad('tar', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], color('#5a5852'));
  return y1;
}

// ---- Church domes and bell tower, chapel dome, control tower cab -----------------------
function onion(m, cx, cy, cz, R, col, mat = 'metal') {
  const prof = [[0, 0.62], [0.25, 0.95], [0.5, 1.08], [0.8, 1.0], [1.1, 0.72], [1.35, 0.4], [1.55, 0.14], [1.75, 0.02]];
  for (let i = 0; i < prof.length - 1; i++) m.cyl(mat, cx, cy + prof[i][0] * R, cz, prof[i][1] * R, cy + prof[i + 1][0] * R, prof[i + 1][1] * R, 14, col, { cap: false });
  cross(m, cx, cy + 1.75 * R, cz, R * 0.9);
}
function cross(m, x, y, z, s) {
  const g = color('#d8b450');
  m.box('metal', x - 0.04, y, z - 0.04, x + 0.04, y + s * 1.4, z + 0.04, g);
  m.box('metal', x - s * 0.35, y + s * 0.95, z - 0.035, x + s * 0.35, y + s * 1.03, z + 0.035, g);
  m.box('metal', x - s * 0.22, y + s * 0.5, z - 0.035, x + s * 0.22, y + s * 0.57, z + 0.035, g);
}
function frontSide(b) {
  // the side with the most doors on it (0 north, 1 east, 2 south, 3 west)
  const c = [0, 0, 0, 0];
  for (let i = 0; i < b.w; i++) { if (b.rows[0][i] === 'D') c[0]++; if (b.rows[b.h - 1][i] === 'D') c[2]++; }
  for (let j = 0; j < b.h; j++) { if (b.rows[j][0] === 'D') c[3]++; if (b.rows[j][b.w - 1] === 'D') c[1]++; }
  return c.indexOf(Math.max(...c));
}
function special(m, b, top, rand) {
  const sp = TEMPLATES[b.name]?.special;
  if (!sp) return;
  const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
  const white = color('#f2ece0'), green = color('#4e7a5a'), gold = color('#c9a23a');
  const domeCol = b.seed % 3 === 0 ? gold : green;
  if (sp === 'church') {
    const span = Math.min(b.w, b.h);
    const rise = Math.min(2.6, span * 0.38);
    // drum and main onion dome over the middle of the nave
    m.cyl('plaster', cx, top + rise - 0.5, cz, 2.0, top + rise + 2.6, 2.0, 12, white);
    m.cyl('metal', cx, top + rise + 2.6, cz, 2.15, top + rise + 2.8, 2.15, 12, domeCol);
    onion(m, cx, top + rise + 2.8, cz, 2.1, domeCol);
    // bell tower over the entrance
    const f = frontSide(b);
    const tx = f === 1 ? b.x + b.w - 2.5 : f === 3 ? b.x + 2.5 : cx;
    const tz = f === 0 ? b.y + 2.5 : f === 2 ? b.y + b.h - 2.5 : cz;
    const tb = top - 0.2, th = 9;
    m.box('plaster', tx - 2, tb, tz - 2, tx + 2, tb + th, tz + 2, white);
    // belfry: open arches (dark recesses) and a cornice
    for (const [dx, dz, nx, nz] of [[0, -2.01, 0, -1], [0, 2.01, 0, 1], [-2.01, 0, -1, 0], [2.01, 0, 1, 0]]) {
      const y0 = tb + th - 3.2, y1 = tb + th - 0.8;
      if (nz) m.box('grit', tx - 0.8, y0, tz + dz - 0.02, tx + 0.8, y1, tz + dz + 0.02, color('#1c1a18'));
      else m.box('grit', tx + dx - 0.02, y0, tz - 0.8, tx + dx + 0.02, y1, tz + 0.8, color('#1c1a18'));
    }
    m.box('plaster', tx - 2.2, tb + th, tz - 2.2, tx + 2.2, tb + th + 0.3, tz + 2.2, color('#e0d8c8'));
    m.cyl('metal', tx, tb + th + 0.3, tz, 1.9, tb + th + 3.6, 0.25, 8, domeCol);
    onion(m, tx, tb + th + 3.4, tz, 0.75, gold);
    return;
  }
  if (sp === 'redcross') {
    // red crosses on all four walls of the hospital tent
    const red = color('#b0201a'), y = top - 1.3;
    for (const [px, pz, nx, nz] of [[cx, b.y - 0.02, 0, -1], [cx, b.y + b.h + 0.02, 0, 1], [b.x - 0.02, cz, -1, 0], [b.x + b.w + 0.02, cz, 1, 0]]) {
      const t = 0.03;
      if (nz) { m.box('grit', px - 0.9, y - 0.3, pz - t, px + 0.9, y + 0.3, pz + t, red); m.box('grit', px - 0.3, y - 0.9, pz - t, px + 0.3, y + 0.9, pz + t, red); }
      else { m.box('grit', px - t, y - 0.3, pz - 0.9, px + t, y + 0.3, pz + 0.9, red); m.box('grit', px - t, y - 0.9, pz - 0.3, px + t, y + 0.9, pz + 0.3, red); }
    }
    return;
  }
  if (sp === 'chapel') { onion(m, cx, top + Math.min(2.6, Math.min(b.w, b.h) * 0.38) - 0.2, cz, 0.9, domeCol); return; }
  if (sp === 'tower') {
    // glass control cab with a wide overhanging roof and aerials
    const y0 = top + 0.3, y1 = y0 + 2.6;
    m.box('panel', b.x - 0.6, top, b.y - 0.6, b.x + b.w + 0.6, y0, b.y + b.h + 0.6, color('#d8d8d0'));
    m.box('grit', b.x - 0.4, y0, b.y - 0.4, b.x + b.w + 0.4, y0 + 0.9, b.y + b.h + 0.4, color('#e8e8e0'));
    for (const [ax, az] of [[b.x - 0.4, b.y - 0.4], [b.x + b.w + 0.3, b.y - 0.4], [b.x - 0.4, b.y + b.h + 0.3], [b.x + b.w + 0.3, b.y + b.h + 0.3]]) m.box('grit', ax, y0 + 0.9, az, ax + 0.1, y1, az + 0.1, color('#3a3c3e'));
    m.box('glass', b.x - 0.35, y0 + 0.9, b.y - 0.35, b.x + b.w + 0.35, y1, b.y + b.h + 0.35, [1, 1, 1], { faces: 1 | 2 | 16 | 32 });
    m.box('panel', b.x - 1.0, y1, b.y - 1.0, b.x + b.w + 1.0, y1 + 0.35, b.y + b.h + 1.0, color('#c8c8c0'));
    m.box('grit', cx - 0.04, y1 + 0.35, cz - 0.04, cx + 0.04, y1 + 4.5, cz + 0.04, color('#b0b0a8'));
    m.box('grit', cx + 1.2, y1 + 0.35, cz - 0.04, cx + 1.28, y1 + 2.5, cz + 0.04, color('#b0b0a8'));
  }
}
