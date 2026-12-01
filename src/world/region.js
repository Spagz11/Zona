// The playable map: a 1 km x 1 km stretch of post-Soviet countryside.
// Rolling hills and mixed forest, two roads, the original village, two more
// villages, a farming hamlet, a military base and a roadside checkpoint,
// hunters' shacks and hunting stands out in the woods. 1 tile = 1 metre.

import { World } from './world.js';
import { G, NATURAL } from './tiles.js';
import { TEMPLATES } from './templates.js';
import { TILE, WORLD_SEED } from '../config.js';
import { fbm, hash2, mulberry32 } from '../rng.js';
import { buildTestTown } from './testTown.js';
import { dressBuilding, dressOutdoors } from './dressing.js';
import { markBuildingRects } from './beams.js';

export const REGION = 1024;
const OX = 448, OY = 472;            // where the original village sits
const ROAD_Y = OY + 47.5;            // east-west main road (centre line)
const ROAD_X = 300.5;                // north-south road (centre line)

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FLAT = new Set(['paper', 'papers', 'can', 'bottle', 'bag', 'leaves', 'puddle', 'oil', 'glass', 'clothes', 'plates', 'blood', 'rubble', 'dirt', 'books', 'casings', 'weeds', 'dash']);

export function buildRegion() {
  const seed = WORLD_SEED;
  const N = REGION;
  const w = new World(N, N);
  w.rects = new Map();
  w.trees = []; w.rocks = []; w.logs = []; w.stumps = []; w.stands = []; w.props3d = []; w.sandbags = [];
  w.roadY = ROAD_Y; w.roadX = ROAD_X;
  const rand = mulberry32(seed + 303);

  // Decals from the dressing code are in 2D pixels; convert to metres
  const addDecal = (d) => {
    const o = { ...d, x: d.x / TILE, y: d.y / TILE };
    if (d.len) o.len = d.len / TILE;
    if (FLAT.has(d.type)) { if (d.type !== 'oil') w.decals.push(o); } else w.props3d.push(o);
  };
  const dress = (b) => {
    const saved = w.decals; w.decals = [];
    const tv0 = w.tvs.length;
    dressBuilding(w, b, mulberry32(seed + 900 + b.id * 7));
    for (let i = tv0; i < w.tvs.length; i++) { w.tvs[i].x /= TILE; w.tvs[i].y /= TILE; }
    const out = w.decals; w.decals = saved;
    out.forEach(addDecal);
    for (const d of w.doors.values()) if (d.building === b.id && d.startOpen) d.open = true;
  };

  // ---- Settlements (planned first so terrain and forest can make room) ------
  const town = buildTestTown({ nature: false });
  const settlements = [
    { name: 'town', x0: OX, y0: OY, x1: OX + town.width, y1: OY + town.height },
    { name: 'north', x0: ROAD_X - 32, y0: 150, x1: ROAD_X + 32, y1: 330, road: 'v', n: 10 },
    { name: 'east', x0: 770, y0: ROAD_Y - 32, x1: 950, y1: ROAD_Y + 32, road: 'h', n: 12, shop: true },
    { name: 'hamlet', x0: 600, y0: 700, x1: 680, y1: 800, road: 'v2', n: 6, farm: true },
    { name: 'base', x0: 670, y0: 130, x1: 860, y1: 280 },
    { name: 'checkpoint', x0: OX + 186, y0: ROAD_Y - 24, x1: OX + 222, y1: ROAD_Y + 6 },
  ];
  const HAMLET_X = 640.5;
  const distRect = (s, x, z) => Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.y0 - z, 0, z - s.y1));

  // ---- Terrain height ------------------------------------------------------
  const base = (x, z) => 34 * fbm(x / 230, z / 230, seed + 11, 4) + 6 * fbm(x / 40, z / 40, seed + 12, 2);
  for (const s of settlements) s.h = base((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2);
  const profile = (fn) => { const a = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { let t = 0, n = 0; for (let k = -24; k <= 24; k += 4) { t += fn(i + k); n++; } a[i] = t / n; } return a; };
  const roadH = profile((x) => base(x, ROAD_Y));
  const roadVH = profile((z) => base(ROAD_X, z));
  const hamletH = profile((z) => base(HAMLET_X, z));
  const H = new Float32Array((N + 1) * (N + 1));
  for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) {
    let h = base(x, z);
    h += (roadVH[z] - h) * (1 - smooth(4, 16, Math.abs(x - ROAD_X)));
    if (z > ROAD_Y && z < 800) h += (hamletH[z] - h) * (1 - smooth(3, 12, Math.abs(x - HAMLET_X)));
    h += (roadH[x] - h) * (1 - smooth(4, 16, Math.abs(z - ROAD_Y)));
    for (const s of settlements) { const wgt = 1 - smooth(0, 30, distRect(s, x, z)); if (wgt > 0) h += (s.h - h) * wgt; }
    H[z * (N + 1) + x] = h;
  }
  w.heights = H;
  w.heightAt = (x, z) => {
    x = Math.max(0, Math.min(N - 0.001, x)); z = Math.max(0, Math.min(N - 0.001, z));
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const a = H[iz * (N + 1) + ix], b = H[iz * (N + 1) + ix + 1], c = H[(iz + 1) * (N + 1) + ix], d = H[(iz + 1) * (N + 1) + ix + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  w.townHeight = settlements[0].h;

  // ---- Forest density ------------------------------------------------------
  w.forestField = (x, z) => {
    const macro = fbm(x / 110, z / 110, seed + 21, 3);
    const clear = fbm(x / 22, z / 22, seed + 22, 2);
    let f = smooth(0.36, 0.46, macro) * (1 - smooth(0.66, 0.72, clear));
    const jitter = (fbm(x / 9, z / 9, seed, 2) - 0.5) * 10;
    for (const s of settlements) { const d = distRect(s, x, z) + jitter; if (d < 30) f *= smooth(4, 26, d); }
    f *= smooth(5, 9, Math.abs(z - ROAD_Y));
    f *= smooth(5, 9, Math.abs(x - ROAD_X));
    return f;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) w.setGround(x, y, w.forestField(x + 0.5, y + 0.5) >= 0.5 ? G.FOREST : G.GRASS);

  // ---- Copy the original village in ---------------------------------------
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
  for (const d of town.decals) addDecal({ ...d, x: d.x + OX * TILE, y: d.y + OY * TILE });
  for (const p of w.props) if (p.type === 'pole') { w.blocked[w.idx(p.tx, p.ty)] = 0; addRect(w, p.tx + 0.38, p.ty + 0.38, p.tx + 0.62, p.ty + 0.62); }
  w.tvs.length = 0; // re-collected below for every building
  w.tvs.push(...town.tvs.map((t) => ({ x: t.x / TILE + OX, y: t.y / TILE + OY })));

  // ---- Roads ----------------------------------------------------------------
  for (let x = 0; x < N; x++) {
    if (x >= OX && x < OX + town.width) continue;
    const y0 = Math.floor(ROAD_Y) - 2;
    w.setGround(x, y0 - 1, G.GRAVEL);
    for (let k = 0; k < 4; k++) w.setGround(x, y0 + k, G.ASPHALT);
    w.setGround(x, y0 + 4, G.GRAVEL);
    if (x % 3 === 1 && Math.abs(x - ROAD_X) > 4) w.decals.push({ type: 'dash', x, y: ROAD_Y - 0.06, len: 22 / TILE });
  }
  for (let y = 0; y < N; y++) {
    if (Math.abs(y - ROAD_Y) < 4) continue;
    const x0 = Math.floor(ROAD_X) - 2;
    w.setGround(x0 - 1, y, G.GRAVEL);
    for (let k = 0; k < 4; k++) w.setGround(x0 + k, y, G.ASPHALT);
    w.setGround(x0 + 4, y, G.GRAVEL);
    if (y % 3 === 1) w.decals.push({ type: 'dash', x: ROAD_X - 0.06, y, len: 22 / TILE, vert: true });
  }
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
  // hamlet lane and base access road
  track([[HAMLET_X, ROAD_Y + 3], [HAMLET_X, 800]], 3);
  track([[ROAD_X + 3, 194], [500, 196], [670, 194]], 3);
  // the original village's tracks
  track([[OX + 71, OY + 12], [OX + 64, OY - 30], [OX + 80, OY - 70], [OX + 70, OY - 104]]);
  track([[OX + 39, OY + 84], [OX + 20, OY + 120], [OX - 40, OY + 150], [OX - 70, OY + 186]]);

  // ---- New villages --------------------------------------------------------
  const vRand = mulberry32(seed + 5150);
  village(w, settlements[1], vRand, dress, track);
  village(w, settlements[2], vRand, dress, track);
  village(w, settlements[3], vRand, dress, track, HAMLET_X);

  // ---- Military base -------------------------------------------------------
  militaryBase(w, settlements[4], dress, rand);

  // ---- Checkpoint on the main road east of the village -----------------------
  const MX = OX + 196, MY = Math.floor(ROAD_Y);
  clearArea(w, MX - 6, MY - 22, 34, 17);
  w.fillGround(MX - 4, MY - 20, 30, 15, G.GRAVEL);
  for (const [tx, ty, sd] of [[MX, MY - 18, 31], [MX + 9, MY - 18, 32], [MX + 18, MY - 18, 33]]) dress(w.stampBuilding('tent', tx, ty, { seed: sd }));
  dress(w.stampBuilding('guardHut', MX + 2, MY - 9, { seed: 34 }));
  w.fenceLine(MX - 5, MY - 21, MX + 26, MY - 21);
  w.fenceLine(MX - 5, MY - 21, MX - 5, MY - 4);
  w.fenceLine(MX + 26, MY - 21, MX + 26, MY - 4);
  w.fenceLine(MX - 5, MY - 4, MX + 26, MY - 4, [[MX + 8, MY - 4], [MX + 9, MY - 4], [MX + 10, MY - 4], [MX + 11, MY - 4]]);
  for (const [x, y, len] of [[MX + 6, MY - 2.6, 3], [MX + 13, MY - 2.6, 3], [MX + 20, MY + 2.6, 4], [MX + 3, MY + 2.6, 4]]) sandbag(w, x, y, len, 0);
  tower(w, MX + 24, MY - 7, Math.PI);
  truck(w, MX + 16, MY - 11);
  w.camp = { x: MX + 10, y: MY - 12 };

  // ---- Hunters' shacks deep in the woods -------------------------------------
  const shackSpots = [[OX + 68, OY - 112], [OX - 76, OY + 188]];
  for (let tries = 0; tries < 3000 && shackSpots.length < 8; tries++) {
    const x = 30 + rand() * (N - 60), z = 30 + rand() * (N - 60);
    if (w.forestField(x, z) < 0.85) continue;
    if (settlements.some((s) => distRect(s, x, z) < 90)) continue;
    if (Math.abs(z - ROAD_Y) < 60 || Math.abs(x - ROAD_X) < 60) continue;
    if (shackSpots.some(([a, b]) => Math.hypot(a - x, b - z) < 170)) continue;
    shackSpots.push([Math.floor(x), Math.floor(z)]);
  }
  shackSpots.forEach(([x, y], i) => {
    clearArea(w, x - 3, y - 3, 11, 11);
    const b = w.stampBuilding('shack', x, y, { seed: 20 + i });
    dress(b);
    w.props3d.push({ type: 'firewood', x: x - 1.2, y: y + 2.5, r: rand() });
    if (i >= 2) {
      // a track from the nearest road
      const toRoadY = Math.abs(y - ROAD_Y), toRoadX = Math.abs(x - ROAD_X);
      const end = toRoadY < toRoadX ? [x + 2, ROAD_Y + Math.sign(y - ROAD_Y) * 4] : [ROAD_X + Math.sign(x - ROAD_X) * 4, y + 2];
      track([[x + 2, y + 6], [(x + 2 + end[0]) / 2 + (rand() - 0.5) * 30, (y + 6 + end[1]) / 2 + (rand() - 0.5) * 30], end]);
    }
  });

  // ---- Hunting stands at the edges of clearings and fields -----------------
  const stands = [];
  for (let tries = 0; tries < 20000 && stands.length < 22; tries++) {
    const x = 8 + rand() * (N - 16), z = 8 + rand() * (N - 16);
    const f = w.forestField(x, z);
    if (f < 0.55 || f > 0.8) continue;
    if (Math.abs(z - ROAD_Y) < 20 || Math.abs(x - ROAD_X) < 20) continue;
    if (settlements.some((s) => distRect(s, x, z) < 40)) continue;
    if (stands.some(([a, b]) => Math.hypot(a - x, b - z) < 90)) continue;
    let best = 0, bestOpen = 2;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const open = w.forestField(x + Math.cos(a) * 14, z + Math.sin(a) * 14);
      if (open < bestOpen) { bestOpen = open; best = a; }
    }
    stands.push([x, z, best]);
  }
  for (const [x, z, a] of stands) {
    w.stands.push({ x, z, angle: a, height: 4.2, groundY: 0 });
    for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) addRect(w, x + lx - 0.08, z + lz - 0.08, x + lx + 0.08, z + lz + 0.08);
  }

  clearDoorways(w);
  markBuildingRects(w);

  // ---- Litter and weeds everywhere outside the original village ----------------
  {
    const saved = w.decals; w.decals = [];
    // the dressing code works in 2D pixels: temporarily present cars that way
    const cars = w.cars; w.cars = [];
    dressOutdoors(w, mulberry32(seed + 4242), { x0: OX, y0: OY, x1: OX + town.width, y1: OY + town.height });
    w.cars = cars;
    const out = w.decals; w.decals = saved;
    // ferns, logs and rocks in the wild are placed separately; thin the tall grass
    out.forEach((d) => { if (['fern', 'log', 'stump', 'rock'].includes(d.type)) return; if (d.type === 'tallgrass' && hash2(Math.floor(d.x), Math.floor(d.y), 5) > 0.3) return; addDecal(d); });
    for (const c of w.cars) if (c.military || c.x < OX || c.x > OX + town.width) w.decals.push({ type: 'oil', x: c.x + (rand() - 0.5) * 0.6, y: c.y + (rand() - 0.5) * 1, r: rand() });
  }

  // ---- Trees, rocks, logs ------------------------------------------------------
  placeTrees(w, seed);
  const r2 = mulberry32(seed + 77);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = w.idx(x, y);
    const g = w.ground[k];
    if (!NATURAL.has(g) || w.struct[k] || w.building[k] || w.blocked[k] || w.rects.has(k) || w.rectOwner[k]) continue;
    const r = hash2(x, y, seed + 600);
    const forest = g === G.FOREST;
    if (r < (forest ? 0.006 : 0.002)) {
      const s = 0.5 + r2() * 1.4;
      w.rocks.push({ x: x + 0.5, z: y + 0.5, s, rot: r2() * 6.28 });
      if (s > 0.8) addRect(w, x + 0.5 - s * 0.45, y + 0.5 - s * 0.45, x + 0.5 + s * 0.45, y + 0.5 + s * 0.45);
    } else if (forest && r < 0.011) {
      w.logs.push({ x: x + 0.5, z: y + 0.5, angle: r2() * Math.PI, len: 3 + r2() * 4, r: 0.18 + r2() * 0.15 });
    } else if (forest && r < 0.016) {
      w.stumps.push({ x: x + 0.5, z: y + 0.5, r: 0.2 + r2() * 0.15 });
      addRect(w, x + 0.3, y + 0.3, x + 0.7, y + 0.7);
    }
  }
  for (const st of w.stands) st.groundY = w.heightAt(st.x, st.z);

  // ---- Where fresh survivors wake up --------------------------------------------
  w.spawnPoints = [[4, ROAD_Y + 1], [N - 4, ROAD_Y - 1], [ROAD_X + 1, 4], [ROAD_X - 1, N - 4], [60, ROAD_Y + 1], [N - 60, ROAD_Y + 1], [ROAD_X + 1, 80], [ROAD_X - 1, N - 90], [HAMLET_X, 790]];
  w.spawn = { x: 6, y: ROAD_Y + 1 };
  w.settlements = settlements;
  return w;
}

// ---- Helpers -------------------------------------------------------------------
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
  for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) if (w.inBounds(i, j) && NATURAL.has(w.ground[w.idx(i, j)])) w.setGround(i, j, G.GRASS);
}

function sandbag(w, x, y, len, angle) {
  w.sandbags.push({ x, z: y, len, angle });
  addRect(w, x - len / 2, y - 0.4, x + len / 2, y + 0.4).vault = true;
}
function tower(w, x, z, angle) {
  w.stands.push({ x, z, angle, height: 4.6, tower: true, groundY: 0 });
  for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) addRect(w, x + lx - 0.08, z + lz - 0.08, x + lx + 0.08, z + lz + 0.08);
}
function truck(w, tx, ty) {
  const cx = tx + 1, cy = ty + 2;
  const car = { x: cx, y: cy, angle: 0, variant: 6, military: true, blockedDone: true };
  w.cars.push(car);
  addRect(w, cx - 1.15, cy - 2.95, cx + 1.15, cy + 2.95).car = car;
}

// Can a building with this footprint go here?
function plotFree(w, x, y, ww, hh) {
  for (let j = y - 1; j <= y + hh; j++) for (let i = x - 1; i <= x + ww; i++) {
    if (!w.inBounds(i, j)) return false;
    const k = w.idx(i, j);
    if (w.struct[k] || w.building[k] || w.blocked[k]) return false;
    const g = w.ground[k];
    if (g === G.ASPHALT || g === G.GRAVEL || g === G.WATER) return false;
  }
  return true;
}

// Houses lined up along a road, doors facing it, gardens behind
function village(w, s, rand, dress, track, laneX) {
  const vertical = s.road !== 'h';
  const roadC = s.road === 'h' ? ROAD_Y : s.road === 'v' ? ROAD_X : laneX;
  const along0 = vertical ? s.y0 : s.x0, along1 = vertical ? s.y1 : s.x1;
  const types = s.farm ? ['izba', 'farmhouse', 'dacha', 'barn', 'shed', 'garages', 'farmhouse']
    : ['izba', 'cottage', 'brickHouse', 'dacha', 'farmhouse', 'barak', 'izba', 'cottage', 'brickHouse', 'dacha', 'garages'];
  let placed = 0;
  for (let side = -1; side <= 1; side += 2) {
    let pos = along0 + 4 + rand() * 6;
    while (pos < along1 - 10) {
      let name = types[Math.floor(rand() * types.length)];
      if (s.shop && placed === 2) name = 'shop';
      if (s.shop && placed === 7) name = 'policePost';
      if (placed === 4) name = 'kolkhozOffice';
      // rotation so the front door faces the road
      const rot = vertical ? (side < 0 ? 3 : 1) : (side < 0 ? 0 : 2);
      const rows = World.rotateRows(TEMPLATES[name].rows, rot);
      const bw = rows[0].length, bh = rows.length;
      const gap = s.road === 'v2' ? 3 : 5;
      let x, y;
      if (vertical) { x = side < 0 ? Math.floor(roadC) - gap - bw : Math.floor(roadC) + gap; y = Math.floor(pos); }
      else { y = side < 0 ? Math.floor(roadC) - gap - bh : Math.floor(roadC) + gap; x = Math.floor(pos); }
      const span = vertical ? bh : bw;
      if (plotFree(w, x, y, bw, bh)) {
        clearArea(w, x - 2, y - 2, bw + 4, bh + 4);
        // houses vary: the same plan can be timber, brick or plaster
        const wallPick = ['izba', 'dacha', 'farmhouse', 'cottage'].includes(name) ? [0, 0, 2, 1][Math.floor(rand() * 4)] : null;
        const b = w.stampBuilding(name, x, y, { rot, seed: Math.floor(rand() * 1000), wall: wallPick });
        dress(b);
        placed++;
        // garden behind the house, fenced
        const gd = 7;
        let gx, gy, gw, gh;
        if (vertical) { gw = gd; gh = span; gy = y; gx = side < 0 ? x - gd - 2 : x + bw + 2; }
        else { gw = span; gh = gd; gx = x; gy = side < 0 ? y - gd - 2 : y + bh + 2; }
        if (name !== 'shop' && name !== 'policePost' && rand() < 0.75 && plotFree(w, gx - 1, gy - 1, gw + 2, gh + 2)) {
          w.fillGround(gx, gy, gw, gh, G.GARDEN);
          w.fenceLine(gx - 1, gy - 1, gx + gw, gy - 1, vertical ? [] : side > 0 ? [[gx + 2, gy - 1]] : []);
          w.fenceLine(gx - 1, gy + gh, gx + gw, gy + gh, !vertical && side < 0 ? [[gx + 2, gy + gh]] : []);
          w.fenceLine(gx - 1, gy - 1, gx - 1, gy + gh, vertical && side > 0 ? [[gx - 1, gy + 2]] : []);
          w.fenceLine(gx + gw, gy - 1, gx + gw, gy + gh, vertical && side < 0 ? [[gx + gw, gy + 2]] : []);
        }
        // occasionally a wreck abandoned on the road (checked against doors later)
        if (rand() < 0.25) w.cars.push({ x: vertical ? roadC - side * 1.2 : x - 4, y: vertical ? y - 4 : roadC - side * 1.2, angle: vertical ? 0 : 90, variant: Math.floor(rand() * 7) });
      }
      pos += span + 6 + rand() * 7;
    }
  }
  // parked/wrecked cars need collision
  for (const c of w.cars) if (!c.blockedDone) {
    c.blockedDone = true;
    const horiz = Math.round(c.angle / 90) % 2 !== 0;
    const cw = horiz ? 4 : 2, ch = horiz ? 2 : 4;
    const tx0 = Math.round(c.x - cw / 2), ty0 = Math.round(c.y - ch / 2);
    for (let j = ty0; j < ty0 + ch; j++) for (let i = tx0; i < tx0 + cw; i++) if (w.inBounds(i, j)) w.blocked[w.idx(i, j)] = 1;
  }
}

// A proper base: barracks, HQ, mess hall, hangar, warehouses, medical tent,
// a tent camp, motor pool, helipad, fuel tanks, containers and watchtowers.
function militaryBase(w, s, dress, rand) {
  const { x0, y0, x1, y1 } = s;
  w.containers = w.containers || []; w.tanks = w.tanks || []; w.barriers = w.barriers || []; w.flags = w.flags || [];
  // ground: grass with gravel roads and concrete pads
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) w.setGround(x, y, G.GRASS);
  const gate = y0 + 64;
  w.fillGround(x0, gate - 2, x1 - x0, 5, G.GRAVEL);            // main east-west road
  w.fillGround(x0 + 94, y0 + 6, 5, y1 - y0 - 12, G.GRAVEL);   // north-south road
  w.fillGround(x0 + 6, y0 + 28, x1 - x0 - 12, 4, G.GRAVEL);   // north service road
  w.fillGround(x0 + 6, y0 + 112, x1 - x0 - 12, 4, G.GRAVEL);  // south service road
  const pad = (x, y, ww, hh) => w.fillGround(x - 2, y - 2, ww + 4, hh + 4, G.CONCRETE);
  // perimeter fence, gate on the west
  w.fenceLine(x0, y0, x1 - 1, y0);
  w.fenceLine(x0, y1 - 1, x1 - 1, y1 - 1);
  w.fenceLine(x1 - 1, y0, x1 - 1, y1 - 1);
  w.fenceLine(x0, y0, x0, y1 - 1, [[x0, gate - 2], [x0, gate - 1], [x0, gate], [x0, gate + 1], [x0, gate + 2]]);
  let sd = 60;
  const put = (name, x, y, rot = 0) => { const t = TEMPLATES[name]; const rw = rot % 2 ? t.h : t.w, rh = rot % 2 ? t.w : t.h; pad(x, y, rw, rh); dress(w.stampBuilding(name, x, y, { rot, seed: sd++ })); };
  // north row: three barracks, HQ, mess hall
  put('barracks', x0 + 8, y0 + 12, 2);
  put('barracks', x0 + 34, y0 + 12, 2);
  put('barracks', x0 + 60, y0 + 12, 2);
  put('hq', x0 + 104, y0 + 10, 2);
  put('messHall', x0 + 126, y0 + 10, 2);
  w.flags.push({ x: x0 + 100, z: y0 + 36 });
  // south: hangar and warehouses facing the south service road
  put('hangar', x0 + 8, y0 + 120);
  put('warehouse', x0 + 34, y0 + 122);
  put('warehouse', x0 + 54, y0 + 122);
  // centre: medical tent and a tent camp
  put('medTent', x0 + 104, y0 + 72);
  for (let i = 0; i < 6; i++) put('tent', x0 + 116 + (i % 3) * 10, y0 + 72 + Math.floor(i / 3) * 9, i % 2 ? 0 : 2);
  // gate: guard huts, barriers, sandbags
  put('guardHut', x0 + 4, gate - 8);
  put('guardHut', x0 + 4, gate + 5);
  for (let i = 0; i < 3; i++) barrier(w, x0 + 12 + i * 2.2, gate - 3.4, 0), barrier(w, x0 + 12 + i * 2.2, gate + 3.6, 0);
  sandbag(w, x0 + 18, gate - 6, 4, 0); sandbag(w, x0 + 18, gate + 7, 4, 0);
  // motor pool
  w.fillGround(x0 + 102, y0 + 92, 30, 16, G.CONCRETE);
  truck(w, x0 + 104, y0 + 94); truck(w, x0 + 110, y0 + 94); truck(w, x0 + 116, y0 + 94);
  w.cars.push({ x: x0 + 18, y: y0 + 127, angle: 0, variant: 6, military: true, blockedDone: true }); // truck in the hangar
  // helipad
  w.fillGround(x0 + 150, y0 + 40, 16, 16, G.CONCRETE);
  w.decals.push({ type: 'helipad', x: x0 + 158, y: y0 + 48, r: 0 });
  // fuel tanks and containers
  tank(w, x0 + 160, y0 + 122); tank(w, x0 + 160, y0 + 128);
  for (const [cx, cy, a] of [[x0 + 80, y0 + 70, 0], [x0 + 80, y0 + 76, 0], [x0 + 140, y0 + 100, 1], [x0 + 170, y0 + 75, 1], [x0 + 70, y0 + 100, 0]]) container(w, cx, cy, a, rand);
  // watchtowers on the corners and gate
  tower(w, x0 + 3, y0 + 3, Math.PI * 0.25);
  tower(w, x1 - 4, y0 + 3, Math.PI * 0.75);
  tower(w, x1 - 4, y1 - 4, Math.PI * 1.25);
  tower(w, x0 + 3, y1 - 4, Math.PI * 1.75);
  tower(w, x0 + 10, gate - 14, Math.PI);
  w.base = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

function barrier(w, x, z, angle) {
  w.barriers.push({ x, z, angle });
  addRect(w, x - 1, z - 0.3, x + 1, z + 0.3).vault = true;
}
function tank(w, x, z) {
  w.tanks.push({ x, z });
  addRect(w, x - 3, z - 1.3, x + 3, z + 1.3);
}
function container(w, x, z, rot, rand) {
  w.containers.push({ x, z, rot, color: ['#5a6a4a', '#7a3a2a', '#3a4a6a', '#6a6a60'][Math.floor(rand() * 4)] });
  if (rot) addRect(w, x - 1.25, z - 3.05, x + 1.25, z + 3.05); else addRect(w, x - 3.05, z - 1.25, x + 3.05, z + 1.25);
}

// Remove any car that blocks a doorway (or sits right in front of one)
function clearDoorways(w) {
  const doors = [...w.doors.values()];
  w.cars = w.cars.filter((c) => {
    const near = doors.some((d) => Math.hypot(d.tx + 0.5 - c.x, d.ty + 0.5 - c.y) < 4.2);
    if (!near) return true;
    // undo its collision
    for (let j = Math.floor(c.y - 3); j <= Math.ceil(c.y + 3); j++) for (let i = Math.floor(c.x - 3); i <= Math.ceil(c.x + 3); i++) {
      if (!w.inBounds(i, j)) continue;
      const k = w.idx(i, j);
      if (w.blocked[k] && !w.props.some((p) => p.tx === i && p.ty === j)) w.blocked[k] = 0;
      const rs = w.rects.get(k);
      if (rs) { const keep = rs.filter((r) => !(r.car === c)); if (keep.length) w.rects.set(k, keep); else w.rects.delete(k); }
    }
    return false;
  });
}

function placeTrees(w, seed) {
  const N = w.width;
  const taken = new Uint8Array(N * N);
  // tiles too close to buildings for a tree
  const near = new Uint8Array(N * N);
  for (const b of w.buildings) for (let y = b.y - 3; y < b.y + b.h + 3; y++) for (let x = b.x - 3; x < b.x + b.w + 3; x++) if (w.inBounds(x, y)) near[w.idx(x, y)] = 1;
  const ok = (x, y) => {
    if (near[w.idx(x, y)]) return false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!w.inBounds(x + i, y + j)) return false;
      const k = w.idx(x + i, y + j);
      if (!NATURAL.has(w.ground[k]) || w.struct[k] || w.building[k] || w.blocked[k] || taken[k]) return false;
    }
    for (const s of w.stands) {
      const dx = x + 0.5 - s.x, dz = y + 0.5 - s.z, d = Math.hypot(dx, dz);
      if (d < 4.5) return false;
      if (d < 40 && !s.tower && (dx * Math.cos(s.angle) + dz * Math.sin(s.angle)) / d > 0.85) return false;
    }
    return true;
  };
  for (let y0 = 0; y0 < N; y0 += 2) for (let x0 = 0; x0 < N; x0 += 2) {
    const f = w.forestField(x0 + 1, y0 + 1);
    const dense = f > 0.5;
    const density = dense ? 0.62 + f * 0.25 : f > 0.2 ? 0.12 : 0.012;
    if (hash2(x0, y0, seed + 1) > density) continue;
    const x = x0 + Math.floor(hash2(x0, y0, seed + 2) * 2), y = y0 + Math.floor(hash2(x0, y0, seed + 3) * 2);
    if (x >= N || y >= N || !ok(x, y)) continue;
    const zone = fbm(x / 60, y / 60, seed + 31, 2);
    const hgt = w.heightAt(x, y);
    const p = hash2(x, y, seed + 4);
    let kind;
    if (!dense) kind = p < 0.45 ? 'oak' : p < 0.8 ? 'birch' : 'spruce';
    else if (zone > 0.6) kind = p < 0.75 ? 'birch' : 'spruce';
    else if (hgt > w.townHeight + 8) kind = p < 0.65 ? 'pine' : 'spruce';
    else kind = p < 0.7 ? 'spruce' : p < 0.85 ? 'pine' : 'birch';
    const scale = 0.75 + hash2(x, y, seed + 8) * 0.6;
    const tx = x + 0.3 + hash2(x, y, 6) * 0.4, tz = y + 0.3 + hash2(x, y, 7) * 0.4;
    w.trees.push({ kind, x: tx, z: tz, scale, rot: hash2(x, y, 9) * 6.283, v: Math.floor(hash2(x, y, 10) * 3) });
    taken[w.idx(x, y)] = 1;
    const tr = kind === 'oak' ? 0.32 : 0.2 * scale + 0.08;
    addRect(w, tx - tr, tz - tr, tx + tr, tz + tr);
  }
}

export const TREE_KINDS = ['spruce', 'pine', 'birch', 'oak'];
