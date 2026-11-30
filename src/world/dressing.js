// "Set dressing": ages the world so it looks abandoned rather than pristine.
// Broken and boarded windows, ransacked furniture, litter, ivy, open doors,
// TVs left on. Deterministic: the same building always looks the same.

import { G, S, FURNITURE } from './tiles.js';
import { TILE } from '../config.js';
import { mulberry32, hash2 } from '../rng.js';

const INTERIOR_MESS = ['papers', 'paper', 'clothes', 'plates', 'bottle', 'can', 'dirt', 'books', 'box', 'trashbag', 'glass'];
const EXTERIOR_LITTER = ['paper', 'can', 'bottle', 'bag', 'trashbag', 'tire', 'box', 'planks', 'leaves', 'rubble', 'papers'];

export function dressWorld(w, seed) {
  for (const b of w.buildings) dressBuilding(w, b, mulberry32(seed * 131 + b.id * 977 + 5));
  dressOutdoors(w, mulberry32(seed + 4242));
}

export function dressBuilding(w, b, rand) {
  // How far gone is this place? 0 = tidy, 1 = trashed
  b.decay = 0.25 + rand() * 0.75;
  b.ivy = rand() < 0.5 ? 0.3 + rand() * 0.7 : 0;
  b.moss = rand();

  const floor = [];
  const furnGroupState = new Map();
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    const k = w.idx(x, y);
    // Windows
    if (w.struct[k] === S.WINDOW) {
      const r = rand();
      const boardChance = b.name === 'policePost' ? 0.35 : 0.1;
      if (r < boardChance) w.winState[k] = 3;
      else if (r < boardChance + b.decay * 0.45) {
        w.winState[k] = 2;
        // glass on both sides of the window
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx, ny = y + dy;
          if (!w.inBounds(nx, ny) || w.isSolid(nx, ny)) continue;
          w.decals.push({ type: 'glass', x: (nx + 0.5) * TILE, y: (ny + 0.5) * TILE, r: rand() });
          if (w.building[w.idx(nx, ny)] && rand() < 0.5) w.decals.push({ type: 'leaves', x: (nx + 0.5) * TILE, y: (ny + 0.5) * TILE, r: rand() });
        }
      }
    }
    // Furniture: each kind of furniture in a building shares a state
    const ch = w.getFurn(x, y);
    if (ch) {
      const g = FURNITURE[ch].group;
      if (!furnGroupState.has(g)) {
        let st = rand() < b.decay * 0.65 ? 1 : 0;
        if (ch === 'v') { const r = rand(); st = r < 0.35 ? 2 : r < 0.6 ? 1 : 0; }
        furnGroupState.set(g, st);
      }
      const st = furnGroupState.get(g);
      w.furnState[k] = st;
      if (ch === 'v' && st === 2) w.tvs.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE - 1 });
    } else if (w.building[k] && !w.struct[k]) floor.push([x, y]);
  }

  // Doors left open
  for (const d of w.doors.values()) if (d.building === b.id && rand() < 0.15 + b.decay * 0.25) d.startOpen = true;

  // Mess on the floor
  const n = Math.floor(floor.length * b.decay * 0.22);
  for (let i = 0; i < n; i++) {
    const [x, y] = floor[Math.floor(rand() * floor.length)];
    let type = INTERIOR_MESS[Math.floor(rand() * INTERIOR_MESS.length)];
    if (type === 'glass' && rand() < 0.7) type = 'papers';
    w.decals.push({ type, x: (x + 0.2 + rand() * 0.6) * TILE, y: (y + 0.2 + rand() * 0.6) * TILE, r: rand() });
  }
  if (rand() < b.decay * 0.3 && floor.length) {
    const [x, y] = floor[Math.floor(rand() * floor.length)];
    w.decals.push({ type: 'blood', x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, r: rand() });
  }

  // Junk around the outside
  const around = 2 + Math.floor(rand() * 4 * b.decay + 1);
  for (let i = 0; i < around; i++) {
    const side = Math.floor(rand() * 4);
    let x, y;
    if (side === 0) { x = b.x + rand() * b.w; y = b.y - 0.6 - rand(); }
    else if (side === 1) { x = b.x + b.w + 0.4 + rand(); y = b.y + rand() * b.h; }
    else if (side === 2) { x = b.x + rand() * b.w; y = b.y + b.h + 0.4 + rand(); }
    else { x = b.x - 0.4 - rand(); y = b.y + rand() * b.h; }
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!w.inBounds(tx, ty) || w.isSolid(tx, ty) || w.building[w.idx(tx, ty)]) continue;
    const type = ['trashbag', 'tire', 'planks', 'firewood', 'box', 'tallgrass', 'weeds', 'tallgrass'][Math.floor(rand() * 8)];
    w.decals.push({ type, x: x * TILE, y: y * TILE, r: rand() });
  }
}

export function dressOutdoors(w, rand, skip = null) {
  // Litter along roads, weeds through cracks, puddles
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
    if (skip && x >= skip.x0 && x < skip.x1 && y >= skip.y0 && y < skip.y1) continue;
    const k = w.idx(x, y);
    const g = w.ground[k];
    if (w.struct[k] || w.building[k]) continue;
    const r = hash2(x, y, 707);
    if (g === G.ASPHALT || g === G.GRAVEL || g === G.CONCRETE) {
      if (r < 0.035) w.decals.push({ type: EXTERIOR_LITTER[Math.floor(rand() * EXTERIOR_LITTER.length)], x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.06) w.decals.push({ type: 'weeds', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.075 && g === G.ASPHALT) w.decals.push({ type: 'puddle', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.085) w.decals.push({ type: 'leaves', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
    } else if (g === G.DIRT) {
      if (r < 0.05) w.decals.push({ type: 'puddle', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() * 0.6 });
      else if (r < 0.09) w.decals.push({ type: 'weeds', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
    } else if (g === G.GARDEN) {
      if (r < 0.25) w.decals.push({ type: r < 0.15 ? 'weeds' : 'tallgrass', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
    } else if (g === G.GRASS) {
      if (r < 0.06) w.decals.push({ type: 'tallgrass', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.068) w.decals.push({ type: EXTERIOR_LITTER[Math.floor(rand() * EXTERIOR_LITTER.length)], x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.072) w.decals.push({ type: 'rock', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
    } else if (g === G.FOREST) {
      if (r < 0.10) w.decals.push({ type: 'fern', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.16) w.decals.push({ type: 'tallgrass', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.175) w.decals.push({ type: 'log', x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, r: rand() });
      else if (r < 0.19) w.decals.push({ type: 'stump', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.205) w.decals.push({ type: 'rock', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
      else if (r < 0.24) w.decals.push({ type: 'leaves', x: (x + rand()) * TILE, y: (y + rand()) * TILE, r: rand() });
    }
  }
  // Oil under wrecked cars
  for (const c of w.cars) if (!skip || !(c.x >= skip.x0 && c.x < skip.x1 && c.y >= skip.y0 && c.y < skip.y1)) w.decals.push({ type: 'oil', x: c.x + (rand() - 0.5) * 10, y: c.y + (rand() - 0.5) * 16, r: rand() });
}
