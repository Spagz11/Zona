// The playable region for the first-person build: rolling hills and mixed
// forest with the test village in the middle, plus hunting stands, lone
// shacks and forest tracks out in the woods. 1 tile = 1 metre.

import { World } from './world.js';
import { G, NATURAL } from './tiles.js';
import { TILE, WORLD_SEED } from '../config.js';
import { fbm, hash2, mulberry32 } from '../rng.js';
import { buildTestTown } from './testTown.js';
import { dressBuilding } from './dressing.js';
import { markBuildingRects } from './beams.js';

export const REGION = 384;
const OX = 128, OY = 140;          // where the village sits in the region
const ROAD_Y = OY + 47.5;          // centre line of the main road (metres)

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildRegion() {
  const seed = WORLD_SEED;
  const N = REGION;
  const w = new World(N, N);
  w.rects = new Map();   // tile index -> extra colliders [{x0,y0,x1,y1}]
  w.trees = []; w.rocks = []; w.logs = []; w.stumps = []; w.stands = []; w.props3d = [];

  // ---- Village -----------------------------------------------------------
  const town = buildTestTown({ nature: false });
  const tcx = OX + town.width / 2, tcy = OY + town.height / 2;

  // ---- Terrain height ----------------------------------------------------
  const base = (x, z) => 26 * fbm(x / 170, z / 170, seed + 11, 4) + 5 * fbm(x / 34, z / 34, seed + 12, 2);
  const townH = base(tcx, tcy);
  const roadProfile = new Float32Array(N + 1);
  for (let x = 0; x <= N; x++) {
    let s = 0, n = 0;
    for (let k = -24; k <= 24; k += 4) { s += base(x + k, ROAD_Y); n++; }
    roadProfile[x] = s / n;
  }
  const distTown = (x, z) => {
    const dx = Math.max(OX + 4 - x, 0, x - (OX + town.width - 4));
    const dz = Math.max(OY + 4 - z, 0, z - (OY + town.height - 4));
    return Math.hypot(dx, dz);
  };
  const H = new Float32Array((N + 1) * (N + 1));
  for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) {
    let h = base(x, z);
    const rw = 1 - smooth(4, 16, Math.abs(z - ROAD_Y));
    const rx = Math.min(N, Math.max(0, x));
    h += (roadProfile[rx] - h) * rw;
    const tw = 1 - smooth(0, 30, distTown(x, z));
    h += (townH - h) * tw;
    H[z * (N + 1) + x] = h;
  }
  w.heights = H;
  w.heightAt = (x, z) => {
    x = Math.max(0, Math.min(N - 0.001, x)); z = Math.max(0, Math.min(N - 0.001, z));
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const a = H[iz * (N + 1) + ix], b = H[iz * (N + 1) + ix + 1], c = H[(iz + 1) * (N + 1) + ix], d = H[(iz + 1) * (N + 1) + ix + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  w.townHeight = townH;

  // ---- Forest density (continuous, used for blending and tree placement) --
  const townEll = (x, z) => Math.hypot((x - tcx) / 66, (z - tcy) / 46);
  w.forestField = (x, z) => {
    const macro = fbm(x / 90, z / 90, seed + 21, 3);      // forest vs open meadow
    const clear = fbm(x / 22, z / 22, seed + 22, 2);      // little clearings
    let f = smooth(0.36, 0.46, macro) * (1 - smooth(0.66, 0.72, clear));
    f *= smooth(0.95, 1.25, townEll(x, z) + (fbm(x / 9, z / 9, seed, 2) - 0.5) * 0.3);
    f *= smooth(5, 9, Math.abs(z - ROAD_Y));
    return f;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    w.setGround(x, y, w.forestField(x + 0.5, y + 0.5) >= 0.5 ? G.FOREST : G.GRASS);
  }

  // ---- Copy the village in ------------------------------------------------
  for (let y = 0; y < town.height; y++) for (let x = 0; x < town.width; x++) {
    const s = town.idx(x, y), d = w.idx(x + OX, y + OY);
    if (!NATURAL.has(town.ground[s])) w.ground[d] = town.ground[s];
    w.struct[d] = town.struct[s]; w.wallStyle[d] = town.wallStyle[s];
    w.furn[d] = town.furn[s]; w.building[d] = town.building[s];
    w.blocked[d] = town.blocked[s]; w.winState[d] = town.winState[s]; w.furnState[d] = town.furnState[s];
  }
  for (const [k, door] of town.doors) {
    const tx = (k % town.width) + OX, ty = Math.floor(k / town.width) + OY;
    door.tx = tx; door.ty = ty;
    w.doors.set(w.idx(tx, ty), door);
  }
  for (const b of town.buildings) { b.x += OX; b.y += OY; w.buildings.push(b); }
  for (const c of town.cars) w.cars.push({ x: c.x / TILE + OX, y: c.y / TILE + OY, angle: c.angle, variant: c.variant });
  for (const p of town.props) { p.tx += OX; p.ty += OY; w.props.push(p); }
  w.wires = town.wires;
  for (const t of town.tvs) w.tvs.push({ x: t.x / TILE + OX, y: t.y / TILE + OY });
  const FLAT = new Set(['paper', 'papers', 'can', 'bottle', 'bag', 'leaves', 'puddle', 'oil', 'glass', 'clothes', 'plates', 'blood', 'rubble', 'dirt', 'books', 'casings', 'weeds', 'dash']);
  for (const d of town.decals) {
    const o = { ...d, x: d.x / TILE + OX, y: d.y / TILE + OY };
    if (d.len) o.len = d.len / TILE;
    if (FLAT.has(d.type)) w.decals.push(o);
    else w.props3d.push(o);   // trash bags, tires, boxes, planks, firewood, tall grass...
  }
  // the village's poles are thin: collide with a post, not the whole tile
  for (const p of w.props) if (p.type === 'pole') { w.blocked[w.idx(p.tx, p.ty)] = 0; addRect(w, p.tx + 0.38, p.ty + 0.38, p.tx + 0.62, p.ty + 0.62); }

  // ---- Main road continues through the whole region -------------------
  for (let x = 0; x < N; x++) {
    if (x >= OX && x < OX + town.width) continue;
    const y0 = Math.floor(ROAD_Y) - 2;
    w.setGround(x, y0 - 1, G.GRAVEL);
    for (let k = 0; k < 4; k++) w.setGround(x, y0 + k, G.ASPHALT);
    w.setGround(x, y0 + 4, G.GRAVEL);
    if (x % 3 === 1) w.decals.push({ type: 'dash', x: x, y: ROAD_Y - 0.06, len: 22 / TILE });
  }

  // ---- Forest tracks to remote spots ---------------------------------------
  const rand = mulberry32(seed + 303);
  const track = (pts, width = 2) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      for (let s = 0; s <= len; s += 0.5) {
        const t = s / len;
        const wob = (fbm((x0 + s) / 15, y0 / 15, seed + 7, 2) - 0.5) * 3;
        const x = x0 + (x1 - x0) * t + wob * (y1 - y0) / len, y = y0 + (y1 - y0) * t - wob * (x1 - x0) / len;
        for (let a = 0; a < width; a++) for (let b = 0; b < width; b++) {
          const tx = Math.floor(x + a - width / 2), ty = Math.floor(y + b - width / 2);
          if (w.inBounds(tx, ty) && NATURAL.has(w.ground[w.idx(tx, ty)])) w.setGround(tx, ty, G.DIRT);
        }
      }
    }
  };
  // north from the farm to a shack
  track([[OX + 71, OY + 12], [OX + 64, OY - 30], [OX + 80, OY - 70], [OX + 70, OY - 104]]);
  // south-west from the lane to another shack
  track([[OX + 39, OY + 84], [OX + 20, OY + 120], [OX - 40, OY + 150], [OX - 70, OY + 186]]);
  // east logging track
  track([[OX + 125, OY + 44], [OX + 170, OY + 20], [OX + 220, OY - 10]]);

  const shacks = [[OX + 68, OY - 112], [OX - 76, OY + 188], [OX + 222, OY - 20]];
  for (let i = 0; i < shacks.length; i++) {
    const [x, y] = shacks[i];
    clearArea(w, x - 3, y - 3, 11, 11);
    const b = w.stampBuilding('shack', x, y, { seed: 20 + i });
    dressBuilding(w, b, mulberry32(seed + 900 + i));
    for (const d of w.doors.values()) if (d.building === b.id && d.startOpen) d.open = true;
    w.props3d.push({ type: 'firewood', x: x - 1.2, y: y + 2.5, r: rand() });
  }

  // ---- Military checkpoint and camp on the road east of the village -------
  const MX = OX + 196, MY = Math.floor(ROAD_Y);
  clearArea(w, MX - 6, MY - 22, 34, 17);
  clearArea(w, MX - 6, MY + 4, 34, 6);
  w.fillGround(MX - 4, MY - 20, 30, 15, G.GRAVEL);
  const camp = [];
  camp.push(w.stampBuilding('tent', MX, MY - 18, { seed: 31 }));
  camp.push(w.stampBuilding('tent', MX + 9, MY - 18, { seed: 32 }));
  camp.push(w.stampBuilding('tent', MX + 18, MY - 18, { seed: 33 }));
  camp.push(w.stampBuilding('guardHut', MX + 2, MY - 9, { seed: 34 }));
  for (const b of camp) {
    dressBuilding(w, b, mulberry32(seed + 700 + b.id));
    for (const d of w.doors.values()) if (d.building === b.id && d.startOpen) d.open = true;
  }
  // perimeter fence with a gap at the road
  w.fenceLine(MX - 5, MY - 21, MX + 26, MY - 21);
  w.fenceLine(MX - 5, MY - 21, MX - 5, MY - 4);
  w.fenceLine(MX + 26, MY - 21, MX + 26, MY - 4);
  w.fenceLine(MX - 5, MY - 4, MX + 26, MY - 4, [[MX + 8, MY - 4], [MX + 9, MY - 4], [MX + 10, MY - 4], [MX + 11, MY - 4]]);
  // sandbag walls and barriers at the road checkpoint
  w.sandbags = [];
  for (const [x, y, len, ang] of [[MX + 6, MY - 2.6, 3, 0], [MX + 13, MY - 2.6, 3, 0], [MX + 20, MY + 2.6, 4, 0], [MX + 3, MY + 2.6, 4, 0]]) {
    w.sandbags.push({ x, z: y, len, angle: ang });
    addRect(w, x - len / 2, y - 0.4, x + len / 2, y + 0.4);
  }
  w.stands.push({ x: MX + 24, z: MY - 7, angle: Math.PI, height: 4.6, tower: true });
  for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) addRect(w, MX + 24 + lx - 0.08, MY - 7 + lz - 0.08, MX + 24 + lx + 0.08, MY - 7 + lz + 0.08);
  w.cars.push({ x: MX + 14, y: MY - 12, angle: 90, variant: 6, military: true });
  for (let j = MY - 14; j < MY - 10; j++) for (let i = MX + 12; i < MX + 16; i++) w.blocked[w.idx(i, j)] = 1;
  w.camp = { x: MX + 10, y: MY - 12 };

  // ---- Hunting stands at the edges of clearings and fields -----------------
  const standSpots = [];
  for (let tries = 0; tries < 4000 && standSpots.length < 7; tries++) {
    const x = 8 + rand() * (N - 16), z = 8 + rand() * (N - 16);
    const f = w.forestField(x, z);
    if (f < 0.55 || f > 0.8) continue;                     // forest edge
    if (Math.abs(z - ROAD_Y) < 20 || townEll(x, z) < 1.4) continue;
    if (standSpots.some(([a, b]) => Math.hypot(a - x, b - z) < 60)) continue;
    // face the most open direction
    let best = 0, bestOpen = 2;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const open = w.forestField(x + Math.cos(a) * 14, z + Math.sin(a) * 14);
      if (open < bestOpen) { bestOpen = open; best = a; }
    }
    standSpots.push([x, z, best]);
  }
  for (const [x, z, a] of standSpots) {
    const s = { x, z, angle: a, height: 4.2 };
    w.stands.push(s);
    for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) addRect(w, x + lx - 0.08, z + lz - 0.08, x + lx + 0.08, z + lz + 0.08);
  }

  markBuildingRects(w);

  // ---- Trees ------------------------------------------------------------
  placeTrees(w, seed);

  // ---- Rocks, logs, stumps, bushes, grass ------------------------------
  const r2 = mulberry32(seed + 77);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = w.idx(x, y);
    const g = w.ground[k];
    if (!NATURAL.has(g) || w.struct[k] || w.building[k] || w.blocked[k] || w.rects.has(k)) continue;
    const r = hash2(x, y, seed + 600);
    const forest = g === G.FOREST;
    if (r < (forest ? 0.006 : 0.002)) {
      const s = 0.5 + r2() * 1.4;
      w.rocks.push({ x: x + 0.5, z: y + 0.5, s, rot: r2() * 6.28 });
      if (s > 0.8) addRect(w, x + 0.5 - s * 0.45, y + 0.5 - s * 0.45, x + 0.5 + s * 0.45, y + 0.5 + s * 0.45);
    } else if (forest && r < 0.011) {
      const ang = r2() * Math.PI, len = 3 + r2() * 4;
      w.logs.push({ x: x + 0.5, z: y + 0.5, angle: ang, len, r: 0.18 + r2() * 0.15 });
    } else if (forest && r < 0.016) {
      w.stumps.push({ x: x + 0.5, z: y + 0.5, r: 0.2 + r2() * 0.15 });
      addRect(w, x + 0.3, y + 0.3, x + 0.7, y + 0.7);
    }
  }

  // ---- Spawn points: on the road at the edges, and on forest tracks ----
  w.spawnPoints = [[3, ROAD_Y + 1], [N - 3, ROAD_Y - 1], [12, ROAD_Y + 1], [N - 14, ROAD_Y + 1], [OX - 40, OY + 150], [OX + 80, OY - 70], [OX + 170, OY + 20]];
  w.spawn = { x: 6, y: ROAD_Y + 1 };
  w.roadY = ROAD_Y;
  return w;
}

export function addRect(w, x0, y0, x1, y1) {
  const r = { x0, y0, x1, y1 };
  for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++) {
    if (!w.inBounds(tx, ty)) continue;
    const k = w.idx(tx, ty);
    if (!w.rects.has(k)) w.rects.set(k, []);
    w.rects.get(k).push(r);
  }
  return r;
}

function clearArea(w, x, y, ww, hh) {
  for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (w.inBounds(i, j)) w.setGround(i, j, G.GRASS);
}

const TREE_KINDS = ['spruce', 'pine', 'birch', 'oak'];

function placeTrees(w, seed) {
  const N = w.width;
  const taken = new Uint8Array(N * N);
  const ok = (x, y) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!w.inBounds(x + i, y + j)) return false;
      const k = w.idx(x + i, y + j);
      if (!NATURAL.has(w.ground[k]) || w.struct[k] || w.building[k] || w.blocked[k] || taken[k]) return false;
    }
    // keep canopies off roofs
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (w.inBounds(x + i, y + j) && w.building[w.idx(x + i, y + j)]) return false;
    // keep hunting stands clear, with an open lane of sight in front of them
    for (const s of w.stands) {
      const dx = x + 0.5 - s.x, dz = y + 0.5 - s.z, d = Math.hypot(dx, dz);
      if (d < 4.5) return false;
      if (d < 40) {
        const dot = (dx * Math.cos(s.angle) + dz * Math.sin(s.angle)) / d;
        if (dot > 0.85) return false;
      }
    }
    return true;
  };
  for (let y0 = 0; y0 < N; y0 += 2) for (let x0 = 0; x0 < N; x0 += 2) {
    const f = w.forestField(x0 + 1, y0 + 1);
    const dense = f > 0.5;
    const density = dense ? 0.62 + f * 0.25 : f > 0.2 ? 0.12 : 0.012;
    if (hash2(x0, y0, seed + 1) > density) continue;
    const x = x0 + Math.floor(hash2(x0, y0, seed + 2) * 2), y = y0 + Math.floor(hash2(x0, y0, seed + 3) * 2);
    if (!ok(x, y)) continue;
    // species zones: birch groves, pine on high ground, spruce elsewhere, oaks in the open
    const zone = fbm(x / 60, y / 60, seed + 31, 2);
    const hgt = w.heightAt(x, y);
    const p = hash2(x, y, seed + 4);
    let kind;
    if (!dense) kind = p < 0.45 ? 'oak' : p < 0.8 ? 'birch' : 'spruce';
    else if (zone > 0.6) kind = p < 0.75 ? 'birch' : 'spruce';
    else if (hgt > w.townHeight + 6) kind = p < 0.65 ? 'pine' : 'spruce';
    else kind = p < 0.7 ? 'spruce' : p < 0.85 ? 'pine' : 'birch';
    const scale = 0.75 + hash2(x, y, seed + 8) * 0.6;
    const tx = x + 0.3 + hash2(x, y, 6) * 0.4, tz = y + 0.3 + hash2(x, y, 7) * 0.4;
    w.trees.push({ kind, x: tx, z: tz, scale, rot: hash2(x, y, 9) * 6.283, v: Math.floor(hash2(x, y, 10) * 3) });
    taken[w.idx(x, y)] = 1;
    const tr = kind === 'oak' ? 0.32 : 0.2 * scale + 0.08;
    addRect(w, tx - tr, tz - tr, tx + tr, tz + tr);
  }
}

export { TREE_KINDS };
