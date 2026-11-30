// Stage 1 test area: a small village surrounded by forest.
// The real map (Stage 4) will be generated from a hand-drawn master plan;
// this town exercises the same building blocks.

import { World } from './world.js';
import { G } from './tiles.js';
import { TILE, WORLD_SEED } from '../config.js';
import { hash2, fbm, mulberry32 } from '../rng.js';
import { TREE_TYPES, CAR_VARIANTS } from '../render/art.js';
import { dressWorld } from './dressing.js';

export const TOWN_W = 128;
export const TOWN_H = 96;

export function buildTestTown({ nature = true } = {}) {
  const w = new World(TOWN_W, TOWN_H);
  const seed = WORLD_SEED;
  const cx = 64, cy = 48, rx = 54, ry = 36;

  // --- Base ground: grass in the clearing, forest floor around it -----------
  const townness = (x, y) => {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
    return d + (fbm(x / 9, y / 9, seed) - 0.5) * 0.35;
  };
  // Continuous forest density, used both for tile types and for smooth blending
  w.forestField = (x, y) => Math.max(0, Math.min(1, (townness(x, y) - 0.9) / 0.2));
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
    w.setGround(x, y, w.forestField(x + 0.5, y + 0.5) >= 0.5 ? G.FOREST : G.GRASS);
  }

  // --- Roads -----------------------------------------------------------------
  // Main asphalt road running east-west, with gravel shoulders
  w.fillGround(0, 45, w.width, 1, G.GRAVEL);
  w.fillGround(0, 46, w.width, 4, G.ASPHALT);
  w.fillGround(0, 50, w.width, 1, G.GRAVEL);
  for (let x = 1; x < w.width; x += 3) w.decals.push({ type: 'dash', x: x * TILE, y: 48 * TILE - 1, len: 22 });

  // Dirt track north to the farm
  for (let y = 23; y < 45; y++) {
    const wob = Math.round((fbm(y / 14, 3, seed) - 0.5) * 3);
    w.fillGround(70 + wob, y, 3, 1, G.DIRT);
  }
  w.fillGround(58, 23, 18, 4, G.DIRT);

  // Dirt lane south
  for (let y = 51; y < 84; y++) {
    const wob = Math.round((fbm(y / 12, 7, seed) - 0.5) * 2);
    w.fillGround(39 + wob, y, 2, 1, G.DIRT);
  }

  // --- Buildings -------------------------------------------------------------
  // North side of the main road (doors face south onto the road)
  w.stampBuilding('cottage', 24, 37, { seed: 1 });
  w.stampBuilding('izba', 50, 37, { seed: 2 });
  w.stampBuilding('shop', 75, 36, { seed: 0 });
  w.fillGround(75, 44, 14, 1, G.CONCRETE); // shop forecourt
  w.stampBuilding('brickHouse', 96, 34, { seed: 3 });

  // South side (rotated 180° so doors face north)
  w.stampBuilding('izba', 18, 52, { rot: 2, seed: 4 });
  w.stampBuilding('brickHouse', 54, 52, { rot: 2, seed: 5 });
  w.stampBuilding('policePost', 82, 52, { rot: 2, seed: 0 });
  w.fillGround(82, 51, 12, 1, G.CONCRETE);
  w.stampBuilding('cottage', 101, 52, { rot: 2, seed: 6 });

  // Lane south
  w.stampBuilding('izba', 42, 64, { rot: 1, seed: 7 });
  w.stampBuilding('shed', 31, 68, { rot: 3, seed: 1 });
  w.stampBuilding('cottage', 42, 77, { rot: 1, seed: 8 });

  // Farm at the top of the dirt track
  w.stampBuilding('barn', 61, 14, { seed: 1 });
  w.stampBuilding('shed', 76, 18, { seed: 2 });

  // Sheds behind houses
  w.stampBuilding('shed', 60, 29, { seed: 3 });
  w.stampBuilding('shed', 26, 29, { seed: 4 });

  // --- Gardens and fences ----------------------------------------------------
  const garden = (x, y, gw, gh) => w.fillGround(x, y, gw, gh, G.GARDEN);
  garden(37, 30, 9, 8);
  w.fenceLine(36, 29, 46, 29); w.fenceLine(46, 29, 46, 39); w.fenceLine(36, 29, 36, 39, [[36, 35]]);
  w.fenceLine(36, 39, 46, 39, [[41, 39]]);

  garden(22, 60, 10, 6);
  w.fenceLine(20, 59, 33, 59); w.fenceLine(20, 59, 20, 66); w.fenceLine(33, 59, 33, 66, [[33, 62]]);
  w.fenceLine(20, 66, 33, 66);

  garden(84, 11, 13, 13);
  w.fenceLine(83, 10, 97, 10); w.fenceLine(97, 10, 97, 24); w.fenceLine(83, 24, 97, 24, [[89, 24]]);
  w.fenceLine(83, 10, 83, 24);

  garden(55, 64, 10, 5);
  w.fenceLine(53, 63, 66, 63, [[56, 63]]); w.fenceLine(53, 63, 53, 70); w.fenceLine(66, 63, 66, 70);
  w.fenceLine(53, 70, 66, 70);

  // --- Pond --------------------------------------------------------------
  for (let y = 66; y < 86; y++) for (let x = 96; x < 120; x++) {
    const d = Math.hypot((x - 108) / 9, (y - 76) / 6) + (fbm(x / 4, y / 4, seed + 5) - 0.5) * 0.5;
    if (d < 1) w.setGround(x, y, G.WATER);
  }

  // --- Props -------------------------------------------------------------
  w.props.push({ type: 'well', tx: 66, ty: 41 });
  w.blocked[w.idx(66, 41)] = 1;

  // Power line along the north shoulder
  let prev = null;
  for (let x = 4; x < w.width; x += 11) {
    const k = w.idx(x, 44);
    if (w.struct[k] || w.building[k]) continue;
    const pole = { type: 'pole', tx: x, ty: 44 };
    w.props.push(pole);
    w.blocked[k] = 1;
    if (prev) w.wires.push([prev, pole]);
    prev = pole;
  }

  // --- Wrecked cars ------------------------------------------------------
  const car = (tx, ty, horizontal, variant, jitter = 0) => {
    const cw = horizontal ? 4 : 2, ch = horizontal ? 2 : 4;
    for (let j = ty; j < ty + ch; j++) for (let i = tx; i < tx + cw; i++) w.blocked[w.idx(i, j)] = 1;
    w.cars.push({
      x: (tx + cw / 2) * TILE, y: (ty + ch / 2) * TILE,
      angle: (horizontal ? 90 : 0) + jitter + (hash2(tx, ty, 9) < 0.5 ? 180 : 0),
      variant,
    });
  };
  car(30, 46, true, 0, 4);
  car(88, 48, true, CAR_VARIANTS - 1, -6);
  car(70, 31, false, 2, 3);
  car(111, 46, true, 1, -3);
  car(84, 45, true, 4, 0);  // parked at the shop
  car(8, 48, true, 3, 8);
  car(66, 25, true, CAR_VARIANTS - 1, 12);

  // --- Trees -------------------------------------------------------------
  if (nature) placeTrees(w, seed, townness);

  // Decorative bushes (no collision)
  const rand = mulberry32(seed + 77);
  for (let i = 0; i < (nature ? 1400 : 0); i++) {
    const x = Math.floor(rand() * w.width), y = Math.floor(rand() * w.height);
    const k = w.idx(x, y);
    const g = w.ground[k];
    if (g === G.GRASS && rand() < 0.6) continue;
    if ((g === G.GRASS || g === G.FOREST) && !w.struct[k] && !w.building[k] && !w.blocked[k]) {
      w.bushes.push({ x: (x + rand()) * TILE, y: (y + rand()) * TILE, v: Math.floor(rand() * 3) });
    }
  }

  dressWorld(w, seed);

  w.spawn = { x: 12.5 * TILE, y: 47.5 * TILE };
  // Places a fresh survivor can wake up (on roads and paths at the edge of town)
  w.spawnPoints = [[3.5, 47.5], [124.5, 47.5], [12.5, 46.5], [39.5, 82.5], [71.5, 30.5], [118.5, 48.5]];
  return w;
}

function placeTrees(w, seed, townness) {
  const groundOk = (x, y) => {
    if (!w.inBounds(x, y)) return false;
    const g = w.ground[w.idx(x, y)];
    return g === G.GRASS || g === G.FOREST;
  };
  const trunk = new Uint8Array(w.width * w.height);
  // Dense forest uses a fine 2-tile grid, open ground a coarser one
  for (let ty0 = 0; ty0 < w.height; ty0 += 2) {
    for (let tx0 = 0; tx0 < w.width; tx0 += 2) {
      const t = townness(tx0 + 1, ty0 + 1);
      const forest = t > 1.0;
      if (!forest && (tx0 % 4 || ty0 % 4)) continue;
      const cell = forest ? 2 : 4;
      const r = hash2(tx0, ty0, seed + 1);
      const density = t > 1.08 ? 0.82 : t > 0.94 ? 0.5 : 0.08;
      if (r > density) continue;
      const tx = tx0 + Math.floor(hash2(tx0, ty0, seed + 2) * cell);
      const ty = ty0 + Math.floor(hash2(tx0, ty0, seed + 3) * cell);
      if (!groundOk(tx, ty)) continue;
      let ok = true;
      for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) {
        if (!w.inBounds(tx + i, ty + j)) { ok = false; break; }
        const k = w.idx(tx + i, ty + j);
        const g = w.ground[k];
        if (g !== G.GRASS && g !== G.FOREST) ok = false;
        else if (w.struct[k] || w.building[k] || trunk[k] || (w.blocked[k] && !(i === 0 && j === 0 && false))) ok = false;
      }
      if (!ok) continue;
      // keep canopies off roofs
      let nearBuilding = false;
      for (let j = -2; j <= 2 && !nearBuilding; j++) for (let i = -2; i <= 2; i++) {
        if (w.inBounds(tx + i, ty + j) && w.building[w.idx(tx + i, ty + j)]) { nearBuilding = true; break; }
      }
      if (nearBuilding) continue;
      const pick = hash2(tx, ty, seed + 4);
      let type;
      if (forest) type = pick < 0.5 ? TREE_TYPES[0] : pick < 0.72 ? TREE_TYPES[1] : pick < 0.9 ? TREE_TYPES[2] : TREE_TYPES[3];
      else type = pick < 0.5 ? TREE_TYPES[2] : pick < 0.78 ? TREE_TYPES[3] : TREE_TYPES[0];
      const v = Math.floor(hash2(tx, ty, seed + 5) * type.count);
      const scale = 0.75 + hash2(tx, ty, seed + 8) * 0.55;
      w.trees.push({
        key: `${type.key}${v}`, radius: type.radius * scale, scale,
        x: (tx + 0.5) * TILE + (hash2(tx, ty, 6) - 0.5) * 6,
        y: (ty + 0.5) * TILE + (hash2(tx, ty, 7) - 0.5) * 6,
        tx, ty,
      });
      const k = w.idx(tx, ty);
      w.blocked[k] = 1; trunk[k] = 1;
    }
  }
}
