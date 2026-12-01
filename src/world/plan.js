// The master plan for the full 12.8 km map: terrain, coastline, settlements,
// the road network, military sites, and every building and landmark. It is
// always the same for a given seed. The detailed tiles are generated later,
// page by page (see paged.js), only around the player.
//
// Layout in short:
//  - a coastal plain in the south (a port town, a beach resort, fishing villages,
//    a lighthouse) joined by a coast road
//  - rolling farmland and forest in the middle, hills and mountains in the north
//  - roads are routed across the terrain (they follow valleys and avoid steep
//    climbs) and merge into each other at junctions
//  - an airfield, an army base, checkpoints, a radar station, collective farms,
//    hunting camps, churches, petrol stations and sawmills in between

import { TEMPLATES } from './templates.js';
import { World } from './world.js';
import { fbm, mulberry32 } from '../rng.js';
import { routeRoads, ROAD_CELL } from './roadnet.js';

export const MAP = 12800;
export const PAGE = 256;
export const PAGES = MAP / PAGE;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function coastAt(x) { return 11250 + 380 * (fbm(x / 1600, 3.3, 777, 3) - 0.5) * 2; }

// ---- Places -----------------------------------------------------------------------------
// [name, kind, x, z]  z < 0 means "this far inland from the coast"
const SITES = [
  // the coast
  ['Rybachye', 'village', 1300, -240], ['Kamenka', 'village', 3200, -300], ['Primorsk', 'port', 5200, -330],
  ['Peski', 'village', 7300, -230], ['Solnechny', 'town', 9400, -340], ['Mayak', 'hamlet', 11800, -170],
  // southern farmland
  ['Lesnoye', 'village', 2100, 8700], ['Lipki', 'hamlet', 3900, 9400], ['Gorka', 'town', 5600, 8150],
  ['Krasnoye', 'village', 8000, 9000], ['Sosnovka', 'hamlet', 10500, 8500], ['Zarechye', 'village', 11900, 9500],
  // the middle
  ['Dubrava', 'hamlet', 900, 6700], ['Zelenka', 'village', 3200, 6900], ['Ivanovka', 'village', 4900, 5600],
  ['Pokrovka', 'village', 6900, 6400], ['Ozerki', 'village', 9300, 7000], ['Borovoe', 'hamlet', 11500, 6300],
  // the north
  ['Gornoye', 'village', 2500, 3700], ['Polyana', 'hamlet', 4300, 3000], ['Staroye', 'village', 6300, 4300],
  ['Pavlovo', 'hamlet', 8100, 3300], ['Severny', 'town', 10000, 4200], ['Klyuchi', 'hamlet', 11900, 3900],
  ['Kedrovy', 'hamlet', 1400, 1500], ['Verkhnee', 'village', 7100, 1500], ['Medvezhye', 'hamlet', 11800, 1200],
  // military
  ['Object 17', 'base', 4300, 1500], ['Aerodrom', 'airfield', 9500, 2050], ['Field Camp', 'camp', 2000, 4900],
];
const RADIUS = { town: 300, port: 300, village: 210, hamlet: 110, base: 140, airfield: 1100, camp: 80, farm: 140, checkpoint: 30, radar: 40 };
const RANK = { town: 3, port: 3, base: 3, airfield: 3, village: 2, camp: 2, checkpoint: 2, hamlet: 1, farm: 0.5, radar: 0.5 };

export function buildPlan(seed = 1986) {
  const rand = mulberry32(seed + 1);
  const P = {
    seed, settlements: [], roads: [], buildings: [], doors: new Map(), fences: [], groundOps: [], quays: [],
    cars: [], wells: [], stands: [], sandbags: [], barriers: [], containers: [], tanks: [], flags: [], decals: [], spawnPoints: [], props: [],
  };
  const byName = {};
  const addSite = (name, kind, x, z, extra = {}) => {
    const s = { name, kind, x, z, size: 10, rects: [], r: RADIUS[kind] || 100, ...extra };
    P.settlements.push(s); byName[name] = s; return s;
  };
  for (const [name, kind, x, z] of SITES) addSite(name, kind, x, z < 0 ? Math.round(coastAt(x) + z) : z);

  // ---- Terrain ------------------------------------------------------------------------
  // hills grow towards the north; places people live sit on calmer ground
  const rawBase = (x, z) => {
    const coast = coastAt(x);
    const inland = smooth(coast - 250, coast - 8500, z);
    const hills = fbm(x / 2300, z / 2300, seed + 11, 4);
    const r = fbm(x / 1400, z / 1400, seed + 13, 3);
    const ridge = Math.pow(1 - Math.abs(r * 2 - 1), 3);
    let h = 5 + (hills - 0.32) * 150 * (0.25 + 0.75 * inland) + ridge * 130 * inland * inland;
    h += 14 * (fbm(x / 380, z / 380, seed + 14, 3) - 0.5) * (0.4 + inland) + 3 * fbm(x / 55, z / 55, seed + 12, 2);
    return h;
  };
  const calmList = [];
  const calmGrid = new Map();
  const addCalm = (x, z, r) => {
    const c = { x, z, r };
    calmList.push(c);
    for (let gz = Math.floor((z - r - 200) / 1000); gz <= Math.floor((z + r + 200) / 1000); gz++) for (let gx = Math.floor((x - r - 200) / 1000); gx <= Math.floor((x + r + 200) / 1000); gx++) {
      const k = gz * 100 + gx; if (!calmGrid.has(k)) calmGrid.set(k, []); calmGrid.get(k).push(c);
    }
  };
  // collective farms go on the flattest open ground near villages
  const farmSpots = [];
  for (const v of P.settlements.filter((s) => s.kind === 'village' || s.kind === 'town')) {
    if (rand() > 0.42) continue;
    let best = null, bs = Infinity;
    for (let k = 0; k < 14; k++) {
      const a = rand() * 6.28, d = 480 + rand() * 320;
      const x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      if (x < 300 || x > MAP - 300 || z < 300 || z > coastAt(x) - 500) continue;
      const slope = Math.abs(rawBase(x + 60, z) - rawBase(x - 60, z)) + Math.abs(rawBase(x, z + 60) - rawBase(x, z - 60));
      if (slope < bs && !P.settlements.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 260)) { bs = slope; best = [x, z]; }
    }
    if (best) farmSpots.push([`Kolkhoz ${['Rassvet', 'Zarya', 'Pobeda', 'Oktyabr', 'Mir', 'Iskra', 'Rodina', 'Put Lenina', 'Druzhba', 'Kommunar'][farmSpots.length % 10]}`, best]);
  }
  for (const [name, [x, z]] of farmSpots) addSite(name, 'farm', Math.round(x), Math.round(z));
  for (const s of P.settlements) if (s.kind !== 'airfield') addCalm(s.x, s.z, s.r);
  const AF = byName.Aerodrom;
  addCalm(AF.x, AF.z - 250, 1300);
  const calm = (x, z) => {
    let c = 0;
    for (const o of calmGrid.get(Math.floor(z / 1000) * 100 + Math.floor(x / 1000)) || []) {
      const d = Math.hypot(o.x - x, o.z - z);
      c = Math.max(c, 1 - smooth(o.r * 0.7, o.r + 250, d));
    }
    return c;
  };
  const calmH = new Map();
  for (const o of calmList) calmH.set(o, rawBase(o.x, o.z));
  const base = (x, z) => {
    let h = rawBase(x, z);
    // pull hills towards the level of nearby villages so they sit on gentle ground
    let best = null, bc = 0;
    for (const o of calmGrid.get(Math.floor(z / 1000) * 100 + Math.floor(x / 1000)) || []) {
      const c = 1 - smooth(o.r * 0.7, o.r + 250, Math.hypot(o.x - x, o.z - z));
      if (c > bc) { bc = c; best = o; }
    }
    if (best) h += (calmH.get(best) + (h - calmH.get(best)) * 0.25 - h) * bc;
    const coast = coastAt(x);
    h = Math.max(h, 1.6 + Math.max(0, coast - 200 - z) * 0.002);         // no dips below sea level inland
    h += (-9 - h) * smooth(coast - 140, coast + 60, z);
    // quays and piers stick out into the sea
    for (const q of P.quays) if (x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1) return q.h;
    return h;
  };
  P.base = base;
  P.calm = calm;

  // ---- Coastal port: quays and piers (they shape the terrain, so they come first) -------
  const PT = byName.Primorsk;
  const shore = coastAt(PT.x);
  PT.shore = shore;
  P.quays.push({ x0: PT.x - 260, x1: PT.x + 220, z0: shore - 150, z1: shore + 45, h: 2.0 });
  P.quays.push({ x0: PT.x - 180, x1: PT.x - 160, z0: shore + 40, z1: shore + 190, h: 1.8 });
  P.quays.push({ x0: PT.x + 40, x1: PT.x + 62, z0: shore + 40, z1: shore + 220, h: 1.8 });
  // a small fishing pier at the resort and at the villages on the shore
  for (const n of ['Solnechny', 'Rybachye', 'Peski']) { const s = byName[n], c = coastAt(s.x + 120); P.quays.push({ x0: s.x + 110, x1: s.x + 118, z0: c - 40, z1: c + 90, h: 1.5 }); }

  // ---- Roads ------------------------------------------------------------------------
  // checkpoints sit on the two highways; the base and airfield connect at their gates
  const ob = byName['Object 17'];
  ob.gate = [ob.x - 125, ob.z - 11];
  AF.gate = [AF.x - 120, AF.z - 525];
  byName['Field Camp'].gate = [byName['Field Camp'].x - 85, byName['Field Camp'].z - 7];
  PT.gate = [PT.x, PT.z - 60];
  const highways = [
    ['asphalt', ['Rybachye', 'Kamenka', 'Primorsk', 'Peski', 'Solnechny', 'Mayak']],          // coast road
    ['asphalt', ['Primorsk', 'Gorka', 'Ivanovka', 'Staroye', 'Object 17']],                    // western highway
    ['asphalt', ['Solnechny', 'Krasnoye', 'Ozerki', 'Severny', 'Aerodrom']],                  // eastern highway
    ['asphalt', ['Gorka', 'Krasnoye']], ['asphalt', ['Staroye', 'Pavlovo', 'Severny']],
  ];
  const nodes = P.settlements.filter((s) => s.kind !== 'farm');
  routeRoads(P, base, byName, nodes, highways, rand);
  P.segGrid = new Map();
  P.segs = [];
  P.addRoad = (road) => {
    if (road.indexed) return;
    road.indexed = true;
    if (!P.roads.includes(road)) P.roads.push(road);
    for (let i = 0; i < road.pts.length - 1; i++) {
      const [ax, az] = road.pts[i], [bx, bz] = road.pts[i + 1];
      const seg = { ax, az, bx, bz, road, w: road.w, len: Math.max(0.01, Math.hypot(bx - ax, bz - az)) };
      P.segs.push(seg);
      for (let gz = Math.floor((Math.min(az, bz) - 40) / 128); gz <= Math.floor((Math.max(az, bz) + 40) / 128); gz++)
        for (let gx = Math.floor((Math.min(ax, bx) - 40) / 128); gx <= Math.floor((Math.max(ax, bx) + 40) / 128); gx++) {
          const k = gz * 1000 + gx; if (!P.segGrid.has(k)) P.segGrid.set(k, []); P.segGrid.get(k).push(seg);
        }
    }
  };
  for (const r of P.roads) P.addRoad(r);
  P.roadInfo = (x, z) => {
    const segs = P.segGrid.get(Math.floor(z / 128) * 1000 + Math.floor(x / 128));
    let best = null, bd = Infinity;
    if (segs) for (const s of segs) {
      const dx = s.bx - s.ax, dz = s.bz - s.az;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (s.len * s.len)));
      const px = s.ax + dx * t, pz = s.az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < bd) { bd = d; best = { d, seg: s, t, px, pz }; }
    }
    return best;
  };

  // ---- Final height: roads are graded smooth across the hills -------------------------
  P.height = (x, z) => {
    let h = base(x, z);
    for (const q of P.quays) if (x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1) return q.h;
    const r = P.roadInfo(x, z);
    if (r && r.d < 24) {
      const s = r.seg;
      const ux = (s.bx - s.ax) / s.len, uz = (s.bz - s.az) / s.len;
      let rh = 0;
      for (const k of [-30, -15, 0, 15, 30]) rh += base(r.px + ux * k, r.pz + uz * k);
      rh /= 5;
      h += (rh - h) * (1 - smooth(s.w * 0.6, s.w * 0.6 + 16, r.d));
    }
    for (const o of P.flats) {
      if (x < o.x0 - 30 || x > o.x1 + 30 || z < o.z0 - 30 || z > o.z1 + 30) continue;
      const d = Math.hypot(Math.max(o.x0 - x, 0, x - o.x1), Math.max(o.z0 - z, 0, z - o.z1));
      h += (o.h - h) * (1 - smooth(0, 30, d));
    }
    return h;
  };
  P.flats = [];   // flattened areas (airfield, base) [x0, z0, x1, z1, h]

  // ---- Forests: big woods on the hills, fields around villages and farms ---------------
  P.forestField = (x, z) => {
    const coast = coastAt(x);
    const inland = smooth(coast - 300, coast - 6000, z);
    const macro = fbm(x / 520, z / 520, seed + 21, 3);
    const clear = fbm(x / 30, z / 30, seed + 22, 2);
    let f = smooth(0.46 - inland * 0.1, 0.56 - inland * 0.1, macro) * (1 - smooth(0.68, 0.74, clear));
    f *= 1 - 0.85 * calm(x, z);
    const r = P.roadInfo(x, z);
    if (r) f *= smooth(r.seg.w * 0.5 + 3, r.seg.w * 0.5 + 8, r.d);
    for (const b of P.clearings) if (x > b[0] && x < b[2] && z > b[1] && z < b[3]) return 0;
    f *= 1 - smooth(coast - 320, coast - 150, z);
    return f;
  };
  P.clearings = [];

  // ---- Buildings ------------------------------------------------------------------------
  let bid = 0;
  const addBuilding = (s, name, x, y, rot, opts = {}) => {
    const t = TEMPLATES[name];
    const rows = World.rotateRows(t.rows, rot);
    const w = rows[0].length, h = rows.length;
    const b = { id: bid++, name, x: Math.floor(x), y: Math.floor(y), w, h, rot, rows, wall: opts.wall ?? t.wall, roofStyle: t.roofs[Math.floor(rand() * t.roofs.length)], seed: Math.floor(rand() * 1e6), settlement: s ? s.name : null };
    P.buildings.push(b);
    if (s) s.rects.push([b.x - 2, b.y - 2, b.x + w + 2, b.y + h + 2]);
    putRect([b.x - 2, b.y - 2, b.x + w + 2, b.y + h + 2]);
    const wallish = (c) => c === 'W' || c === 'G' || c === 'D';
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (rows[j][i] !== 'D') continue;
      const tx = b.x + i, ty = b.y + j;
      const horizontal = wallish(rows[j][i - 1]) || wallish(rows[j][i + 1]);
      P.doors.set(ty * MAP + tx, { tx, ty, open: rand() < 0.25, building: b.id, horizontal });
    }
    return b;
  };
  // occupied rectangles, bucketed on a 64 m grid
  const rectGrid = new Map();
  const putRect = (r) => {
    for (let gz = Math.floor(r[1] / 64); gz <= Math.floor(r[3] / 64); gz++) for (let gx = Math.floor(r[0] / 64); gx <= Math.floor(r[2] / 64); gx++) {
      const k = gz * 1000 + gx; if (!rectGrid.has(k)) rectGrid.set(k, []); rectGrid.get(k).push(r);
    }
  };
  const hitRect = (x0, y0, x1, y1) => {
    for (let gz = Math.floor(y0 / 64); gz <= Math.floor(y1 / 64); gz++) for (let gx = Math.floor(x0 / 64); gx <= Math.floor(x1 / 64); gx++)
      for (const [a, b, c, d] of rectGrid.get(gz * 1000 + gx) || []) if (x0 < c && x1 > a && y0 < d && y1 > b) return true;
    return false;
  };
  const ctx = {
    P, rand, addBuilding, byName,
    free(x0, y0, x1, y1, margin = 0) {
      if (hitRect(x0 - margin, y0 - margin, x1 + margin, y1 + margin)) return false;
      for (const [x, z] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]]) {
        const r = P.roadInfo(x, z); if (r && r.d < r.seg.w / 2 + 1.5) return false;
        if (z > coastAt(x) - 70 && !P.quays.some((q) => x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1)) return false;
      }
      return true;
    },
    reserve(x0, y0, x1, y1, s) { putRect([x0, y0, x1, y1]); if (s) s.rects.push([x0, y0, x1, y1]); },
    prop(type, x, z, a = 0) { P.props.push({ type, x, z, a }); putRect([x - 3, z - 3, x + 3, z + 3]); },
    street(s, type, w, pts) { const road = { type, w, pts, street: true }; P.addRoad(road); return road; },
  };

  // special sites first (they need room), then towns and villages
  port(ctx, PT);
  airfield(ctx, AF);
  militaryBase(ctx, ob, 190, 150);
  militaryBase(ctx, byName['Field Camp'], 110, 90, true);
  for (const s of P.settlements) if (s.kind === 'town' || s.kind === 'port' || s.kind === 'village' || s.kind === 'hamlet') settlement(ctx, s);
  for (const s of P.settlements) if (s.kind === 'farm') farm(ctx, s);

  // settlement bounds (for clearing forests and for the infected)
  const bounds = (s) => {
    if (!s.rects.length) return;
    s.bounds = { x0: Math.min(...s.rects.map((r) => r[0])), y0: Math.min(...s.rects.map((r) => r[1])), x1: Math.max(...s.rects.map((r) => r[2])), y1: Math.max(...s.rects.map((r) => r[3])) };
  };
  for (const s of P.settlements) bounds(s);

  // ---- Out in the countryside -----------------------------------------------------------
  const farFrom = (x, z, d) => !P.settlements.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + d);
  const nearRoad = (x, z, d) => { const r = P.roadInfo(x, z); return r && r.d < d; };
  // checkpoints on the highways, about a third of the way north
  for (const [name, along] of [['Checkpoint West', 2], ['Checkpoint East', 3], ['Checkpoint North', 5]]) {
    const road = P.roads.find((r) => r.highway === along);
    if (!road) continue;
    // the point on this highway furthest from any town or village
    let bi = -1, bd = 0, broad = road;
    for (const rr of P.roads.filter((r) => r.highway === along)) for (let k = 1; k < rr.pts.length - 1; k++) {
      const [px, pz] = rr.pts[k];
      const d = Math.min(...P.settlements.map((q) => Math.hypot(q.x - px, q.z - pz) - q.r));
      if (d > bd) { bd = d; bi = k; broad = rr; }
    }
    if (bi < 0) continue;
    const [x, z] = broad.pts[bi], [x2, z2] = broad.pts[bi + 1];
    const s = addSite(name, 'checkpoint', Math.round(x), Math.round(z));
    checkpoint(ctx, s, Math.atan2(z2 - z, x2 - x));
    bounds(s);
  }
  // radar station on the highest hill in the north
  {
    let best = null, bh = -Infinity;
    for (let k = 0; k < 400; k++) {
      const x = 1500 + rand() * (MAP - 3000), z = 600 + rand() * 3600;
      const h = base(x, z);
      if (h > bh && farFrom(x, z, 400)) { bh = h; best = [x, z]; }
    }
    const s = addSite('Radar Hill', 'radar', Math.round(best[0]), Math.round(best[1]));
    ctx.prop('radar', s.x, s.z);
    addBuilding(s, 'guardHut', s.x + 8, s.z - 2, 0);
    addBuilding(s, 'tent', s.x - 14, s.z + 4, 0);
    const R = 20; P.fences.push([s.x - R, s.z - R, s.x + R, s.z - R, []], [s.x - R, s.z + R, s.x + R, s.z + R, [[s.x, s.z + R], [s.x + 1, s.z + R], [s.x + 2, s.z + R]]], [s.x - R, s.z - R, s.x - R, s.z + R, []], [s.x + R, s.z - R, s.x + R, s.z + R, []]);
    s.rects.push([s.x - R, s.z - R, s.x + R, s.z + R]);
    bounds(s);
    s.track = true;
  }
  // hunting camps deep in the woods
  let camps = 0;
  for (let tries = 0; tries < 6000 && camps < 24; tries++) {
    const x = 400 + rand() * (MAP - 800), z = 400 + rand() * (coastAt(6000) - 1500);
    if (P.forestField(x, z) < 0.8 || !farFrom(x, z, 450) || nearRoad(x, z, 120)) continue;
    const s = addSite(`Hunting camp ${camps + 1}`, 'huntcamp', Math.round(x), Math.round(z));
    s.r = 40; s.track = true;
    huntCamp(ctx, s);
    bounds(s);
    camps++;
  }
  // lone hilltop churches with a graveyard
  let churches = 0;
  for (let tries = 0; tries < 3000 && churches < 4; tries++) {
    const v = P.settlements.filter((s) => s.kind === 'village')[Math.floor(rand() * 14)];
    if (!v) continue;
    const a = rand() * 6.28, d = 300 + rand() * 300, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
    if (!farFrom(x, z, 120) || !ctx.free(x - 30, z - 30, x + 30, z + 30) || base(x, z) < base(v.x, v.z) + 6) continue;
    const s = addSite(`St. ${['Nikolai', 'Ilya', 'Georgy', 'Pantelei'][churches]} church`, 'church', Math.round(x), Math.round(z));
    s.r = 40; s.track = true;
    addBuilding(s, 'church', x - 6, z - 7, Math.floor(rand() * 4));
    graveyard(ctx, s, x + 12, z - 10, 16, 20);
    P.clearings.push([x - 50, z - 50, x + 50, z + 50]);
    bounds(s);
    churches++;
  }
  // sawmills by the gravel roads in the forest
  let mills = 0;
  for (let tries = 0; tries < 4000 && mills < 3; tries++) {
    const seg = P.segs[Math.floor(rand() * P.segs.length)];
    if (seg.road.type !== 'gravel' && seg.road.type !== 'dirt') continue;
    const t = rand(), x = seg.ax + (seg.bx - seg.ax) * t + 40, z = seg.az + (seg.bz - seg.az) * t;
    if (P.forestField(x, z) < 0.5 || !farFrom(x, z, 300) || !ctx.free(x - 10, z - 10, x + 30, z + 20)) continue;
    const s = addSite(`Sawmill ${mills + 1}`, 'sawmill', Math.round(x), Math.round(z)); s.r = 50; s.track = true;
    addBuilding(s, 'sawmill', x, z, 0);
    ctx.prop('tractor', x + 26, z + 4, 0.4);
    for (let i = 0; i < 3; i++) P.containers.push({ x: x + 4 + i * 7, z: z + 16, rot: 0, color: '#6a5a40' });
    P.clearings.push([x - 25, z - 25, x + 45, z + 35]);
    s.rects.push([x - 10, z - 10, x + 35, z + 25]);
    bounds(s);
    mills++;
  }
  // petrol stations on the highways between towns
  let fuel = 0;
  for (const road of P.roads.filter((r) => r.highway)) {
    for (const t of [0.3, 0.7]) {
      if (fuel >= 6) break;
      const i = Math.floor(road.pts.length * t);
      const [x, z] = road.pts[i], [x2, z2] = road.pts[Math.min(road.pts.length - 1, i + 1)];
      const a = Math.atan2(z2 - z, x2 - x), nx = -Math.sin(a), nz = Math.cos(a);
      const cx = x + nx * 22, cz = z + nz * 22;
      if (!farFrom(cx, cz, 60) || !ctx.free(cx - 12, cz - 10, cx + 12, cz + 10)) continue;
      const s = addSite(`Fuel station ${fuel + 1}`, 'fuel', Math.round(cx), Math.round(cz)); s.r = 30;
      P.groundOps.push({ x0: Math.floor(cx - 14), y0: Math.floor(cz - 10), x1: Math.ceil(cx + 14), y1: Math.ceil(cz + 10), g: 'asphalt' });
      P.props.push({ type: 'canopy', x: cx, z: cz, a: Math.abs(nx) > Math.abs(nz) ? Math.PI / 2 : 0 });
      addBuilding(s, 'gasKiosk', cx + (Math.abs(nx) > Math.abs(nz) ? nx * 12 - 4 : 9), cz + (Math.abs(nx) > Math.abs(nz) ? -3 : nz * 9 - 2), 0);
      P.cars.push({ x: cx - 3, y: cz + 2, angle: Math.abs(nx) > Math.abs(nz) ? 0 : 90, variant: Math.floor(rand() * 7) });
      s.rects.push([cx - 15, cz - 12, cx + 15, cz + 12]);
      bounds(s);
      fuel++;
    }
  }
  // tracks (dirt roads) out to remote places
  routeRoads(P, base, byName, null, null, rand, P.settlements.filter((s) => s.track || s.kind === 'farm'));
  for (const r of [...P.roads]) P.addRoad(r);

  // ---- Hunters' shacks and hunting stands -----------------------------------------------
  let shacks = 0;
  for (let tries = 0; tries < 20000 && shacks < 45; tries++) {
    const x = 200 + rand() * (MAP - 400), z = 200 + rand() * (coastAt(6000) - 900);
    if (P.forestField(x, z) < 0.85 || !farFrom(x, z, 250) || nearRoad(x, z, 40) || !ctx.free(x - 4, z - 4, x + 9, z + 9)) continue;
    addBuilding(null, 'shack', x, z, Math.floor(rand() * 4));
    shacks++;
  }
  for (let tries = 0; tries < 60000 && P.stands.length < 340; tries++) {
    const x = 100 + rand() * (MAP - 200), z = 100 + rand() * (coastAt(6000) - 600);
    const f = P.forestField(x, z);
    if (f < 0.5 || f > 0.8 || !farFrom(x, z, 40) || nearRoad(x, z, 20)) continue;
    if (P.stands.some((st) => Math.abs(st.x - x) < 150 && Math.abs(st.z - z) < 150)) continue;
    let best = 0, bestOpen = 2;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const o = P.forestField(x + Math.cos(a) * 16, z + Math.sin(a) * 16); if (o < bestOpen) { bestOpen = o; best = a; } }
    P.stands.push({ x, z, angle: best, height: 4.2 });
  }

  // ---- Wrecks along the roads ---------------------------------------------------------
  for (const r of P.roads) for (let i = 0; i < r.pts.length - 1; i++) {
    if (rand() > (r.street ? 0.25 : 0.14)) continue;
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
    const t = rand(), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    const ang = Math.atan2(bz - az, bx - ax);
    const off = (rand() < 0.5 ? -1 : 1) * (r.w * 0.5 + 0.6);
    P.cars.push({ x: x - Math.sin(ang) * off, y: z + Math.cos(ang) * off, angle: ang * 180 / Math.PI - 90 + (rand() - 0.5) * 20, variant: Math.floor(rand() * 7) });
  }
  const doorsArr = [...P.doors.values()];
  P.cars = P.cars.filter((c) => !doorsArr.some((d) => Math.abs(d.tx - c.x) < 6 && Math.abs(d.ty - c.y) < 6 && Math.hypot(d.tx + 0.5 - c.x, d.ty + 0.5 - c.y) < 4.5)
    && !P.buildings.some((b) => c.x > b.x - 3 && c.x < b.x + b.w + 3 && c.y > b.y - 3 && c.y < b.y + b.h + 3));

  // ---- Where new survivors wake up: the port and the coastal villages ------------------
  for (const s of P.settlements.filter((s) => s.kind === 'port' || ((s.kind === 'village' || s.kind === 'town' || s.kind === 'hamlet') && s.z > coastAt(s.x) - 500))) {
    const n = s.kind === 'port' ? 6 : 3;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 30; k++) {
        const a = rand() * 6.28, d = 30 + rand() * s.r;
        const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
        if (z > coastAt(x) - 60 || !ctx.free(x - 2, z - 2, x + 2, z + 2)) continue;
        P.spawnPoints.push([x, z]);
        break;
      }
    }
  }
  P.byName = byName;
  return P;
}

// ---- Towns, villages and hamlets ---------------------------------------------------------
const HOUSES = ['izba', 'cottage', 'brickHouse', 'dacha', 'farmhouse', 'izba', 'cottage', 'brickHouse', 'dacha', 'barak'];
const PUBLIC = {
  town: ['church', 'hospital', 'school', 'policePost', 'postOffice', 'fireStation', 'shop', 'shop', 'canteen', 'apartment', 'apartment', 'apartment', 'apartment', 'kolkhozOffice', 'garages', 'barak'],
  port: ['portOffice', 'church', 'hospital', 'school', 'policePost', 'postOffice', 'shop', 'shop', 'canteen', 'apartment', 'apartment', 'apartment', 'fireStation', 'garages'],
  village: ['shop', 'kolkhozOffice', 'church', 'postOffice', 'garages', 'canteen'],
  hamlet: ['barn', 'shed'],
};

function settlement(ctx, s) {
  const { P, rand, addBuilding } = ctx;
  const big = s.kind === 'town' || s.kind === 'port';
  const R = s.r;
  // streets: towns get a grid of streets around a central square, villages a few lanes
  if (big) {
    P.groundOps.push({ x0: s.x - 22, y0: s.z - 22, x1: s.x + 22, y1: s.z + 22, g: 'concrete' });
    ctx.reserve(s.x - 22, s.z - 22, s.x + 22, s.z + 22, s);
    // radial streets that wander outwards from the square, and a ring road
    const zmax = s.shore ? s.shore - 165 : Infinity;
    const clampZ = ([x, z]) => [x, Math.min(z, zmax)];
    const nRad = 6 + Math.floor(rand() * 3);
    const a0 = rand() * 6.28;
    for (let i = 0; i < nRad; i++) {
      const a = a0 + (i / nRad) * Math.PI * 2 + (rand() - 0.5) * 0.4, L = R * (0.75 + rand() * 0.25);
      const pts = [];
      let ang = a;
      for (let k = 0; k <= 8; k++) { const t = k / 8; ang += (rand() - 0.5) * 0.25; pts.push(clampZ([s.x + Math.cos(a) * 24 + Math.cos(ang) * L * t, s.z + Math.sin(a) * 24 + Math.sin(ang) * L * t])); }
      ctx.street(s, i % 2 ? 'gravel' : 'asphalt', i % 2 ? 5 : 6, pts);
    }
    for (const rr of [0.5, 0.85]) {
      const ring = [];
      for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2; const j = 1 + (fbm(Math.cos(a) * 2 + s.x, Math.sin(a) * 2, 9, 2) - 0.5) * 0.35; ring.push(clampZ([s.x + Math.cos(a) * R * rr * j, s.z + Math.sin(a) * R * rr * j])); }
      ctx.street(s, rr < 0.6 ? 'asphalt' : 'gravel', rr < 0.6 ? 6 : 5, ring);
    }
    P.props.push({ type: 'watertower', x: s.x + R * 0.6, z: s.z - R * 0.55, a: 0 });
  } else {
    const n = s.kind === 'village' ? 2 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.28, L = R * (0.6 + rand() * 0.4);
      const pts = [];
      for (let k = 0; k <= 6; k++) { const t = k / 6, bend = Math.sin(t * 3.1) * 18 * (rand() - 0.5); pts.push([s.x + Math.cos(a) * L * t - Math.sin(a) * bend, s.z + Math.sin(a) * L * t + Math.cos(a) * bend]); }
      ctx.street(s, rand() < 0.5 ? 'dirt' : 'gravel', 4, pts);
    }
    if (rand() < 0.6) P.props.push({ type: 'watertower', x: s.x + (rand() - 0.5) * R, z: s.z + (rand() - 0.5) * R, a: 0 });
  }
  // houses along every road and street inside the settlement
  const special = [...(PUBLIC[s.kind] || [])];
  const roads = P.roads.filter((r) => r.pts.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < R + 40));
  // centre-out: sort the sample points by distance so public buildings end up in the middle
  const spots = [];
  for (const r of roads) {
    const pts = r.pts;
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (let d = (4 - acc % 4); d < L; d += 4) {
        const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L;
        const dc = Math.hypot(x - s.x, z - s.z);
        if (dc > R) continue;
        spots.push({ x, z, dx: (bx - ax) / L, dz: (bz - az) / L, w: r.w, dc });
      }
      acc += L;
    }
  }
  spots.sort((a, b) => a.dc - b.dc);
  const hamlet = s.kind === 'hamlet';
  for (const sp of spots) {
    for (const side of [-1, 1]) {
      // thin out towards the edge of the village
      if (!big && rand() < (sp.dc / R) * 0.4) continue;
      if (rand() < 0.15) continue;
      const plain = hamlet ? ['izba', 'farmhouse', 'dacha', 'izba', 'barn'][Math.floor(rand() * 5)] : big && sp.dc < R * 0.45 && rand() < 0.35 ? ['apartment', 'barak', 'brickHouse', 'shop'][Math.floor(rand() * 4)] : HOUSES[Math.floor(rand() * HOUSES.length)];
      const names = special.length && sp.dc < R * 0.7 ? [special[0], plain] : [plain];
      const nx = -sp.dz * side, nz = sp.dx * side;
      const rot = Math.abs(nz) > Math.abs(nx) ? (nz < 0 ? 0 : 2) : (nx > 0 ? 1 : 3);
      let name = null, x, y, bw, bh;
      for (const nm of names) {
        const t = TEMPLATES[nm];
        bw = rot % 2 ? t.h : t.w; bh = rot % 2 ? t.w : t.h;
        const reach = (bw / 2) * Math.abs(nx) + (bh / 2) * Math.abs(nz);
        const off = sp.w / 2 + 3 + reach + (big ? 0.5 : rand() * 4);
        const cx = sp.x + nx * off, cz = sp.z + nz * off;
        x = Math.round(cx - bw / 2); y = Math.round(cz - bh / 2);
        if (ctx.free(x, y, x + bw, y + bh, 2)) { name = nm; break; }
      }
      if (!name) continue;
      if (special.length && name === special[0]) special.shift();
      const wallPick = ['izba', 'dacha', 'farmhouse', 'cottage'].includes(name) ? [0, 0, 2, 1][Math.floor(rand() * 4)] : undefined;
      addBuilding(s, name, x, y, rot, { wall: wallPick });
      // fenced vegetable garden behind ordinary houses
      if (['izba', 'cottage', 'dacha', 'farmhouse', 'brickHouse'].includes(name) && rand() < 0.65) {
        const gd = 8 + Math.floor(rand() * 6);
        let gx, gy, gw, gh;
        if (rot === 0) { gx = x; gy = y - gd - 4; gw = bw; gh = gd; }
        else if (rot === 2) { gx = x; gy = y + bh + 4; gw = bw; gh = gd; }
        else if (rot === 1) { gx = x + bw + 4; gy = y; gw = gd; gh = bh; }
        else { gx = x - gd - 4; gy = y; gw = gd; gh = bh; }
        if (ctx.free(gx, gy, gx + gw, gy + gh, 1)) {
          P.groundOps.push({ x0: gx, y0: gy, x1: gx + gw, y1: gy + gh, g: 'garden' });
          const gate = rot === 0 ? [gx + 2, gy + gh] : rot === 2 ? [gx + 2, gy - 1] : rot === 1 ? [gx - 1, gy + 2] : [gx + gw, gy + 2];
          P.fences.push([gx - 1, gy - 1, gx + gw, gy - 1, [gate]], [gx - 1, gy + gh, gx + gw, gy + gh, [gate]], [gx - 1, gy - 1, gx - 1, gy + gh, [gate]], [gx + gw, gy - 1, gx + gw, gy + gh, [gate]]);
          ctx.reserve(gx - 1, gy - 1, gx + gw + 1, gy + gh + 1, s);
        }
      }
      if (!big && rand() < 0.1) P.wells.push({ tx: Math.floor(sp.x + nx * (sp.w / 2 + 1.6)), ty: Math.floor(sp.z + nz * (sp.w / 2 + 1.6)) });
      if (big && rand() < 0.03) ctx.prop('busstop', Math.round(sp.x + nx * (sp.w / 2 + 1.8)), Math.round(sp.z + nz * (sp.w / 2 + 1.8)), rot === 1 || rot === 3 ? Math.PI / 2 * (rot === 1 ? -1 : 1) : rot === 2 ? Math.PI : 0);
    }
  }
  // a graveyard at the edge of villages and towns
  if (!hamlet && rand() < 0.75) {
    for (let k = 0; k < 20; k++) {
      const a = rand() * 6.28, x = s.x + Math.cos(a) * (R + 30), z = s.z + Math.sin(a) * (R + 30);
      if (!ctx.free(x - 2, z - 2, x + 22, z + 18)) continue;
      graveyard(ctx, s, x, z, 20, 16);
      if (rand() < 0.5) addBuilding(s, 'chapel', x + 22, z + 4, 0);
      break;
    }
  }
}

function graveyard(ctx, s, x, z, w, h) {
  const { P, rand } = ctx;
  x = Math.floor(x); z = Math.floor(z);
  P.fences.push([x, z, x + w, z, [[x + 2, z]]], [x, z + h, x + w, z + h, []], [x, z, x, z + h, []], [x + w, z, x + w, z + h, []]);
  for (let gz = z + 3; gz < z + h - 2; gz += 4) for (let gx = x + 2; gx < x + w - 1; gx += 3) if (rand() < 0.8) P.props.push({ type: 'grave', x: gx + 0.5, z: gz + 0.5, a: 0 });
  ctx.reserve(x - 1, z - 1, x + w + 1, z + h + 1, s);
}

// ---- Collective farm: cowsheds, barns, silos, a water tower and fields -------------------
function farm(ctx, s) {
  const { P, rand, addBuilding } = ctx;
  const x0 = s.x - 60, z0 = s.z - 40;
  P.groundOps.push({ x0: x0 - 6, y0: z0 - 6, x1: x0 + 110, y1: z0 + 80, g: 'dirt' });
  addBuilding(s, 'cowshed', x0, z0, 0);
  addBuilding(s, 'cowshed', x0, z0 + 16, 0);
  addBuilding(s, 'barn', x0 + 36, z0 + 34, 0);
  addBuilding(s, 'shed', x0 + 52, z0 + 36, 0);
  addBuilding(s, 'kolkhozOffice', x0 + 62, z0 + 2, 0);
  ctx.prop('silo', x0 + 85, z0 + 40); ctx.prop('silo', x0 + 93, z0 + 40);
  ctx.prop('watertower', x0 + 82, z0 + 58);
  ctx.prop('tractor', x0 + 20, z0 + 40, rand() * 6); ctx.prop('tractor', x0 + 8, z0 + 46, rand() * 6);
  for (let i = 0; i < 5; i++) ctx.prop('haystack', x0 + 4 + i * 6, z0 + 62 + (i % 2) * 5);
  s.rects.push([x0 - 6, z0 - 6, x0 + 110, z0 + 80]);
  ctx.reserve(x0 - 6, z0 - 6, x0 + 110, z0 + 80);
  // ploughed fields around it
  for (let i = 0; i < 3; i++) {
    const a = rand() * 6.28, d = 140 + rand() * 60;
    const fx = s.x + Math.cos(a) * d, fz = s.z + Math.sin(a) * d, fw = 90 + rand() * 80, fh = 70 + rand() * 60;
    if (fz + fh > coastAt(fx) - 200) continue;
    P.groundOps.unshift({ x0: Math.floor(fx - fw / 2), y0: Math.floor(fz - fh / 2), x1: Math.floor(fx + fw / 2), y1: Math.floor(fz + fh / 2), g: 'garden' });
    P.clearings.push([fx - fw / 2 - 10, fz - fh / 2 - 10, fx + fw / 2 + 10, fz + fh / 2 + 10]);
  }
  P.clearings.push([x0 - 30, z0 - 30, x0 + 140, z0 + 110]);
}

// ---- Hunting camp: lodge, tents, campfire, a stand nearby ---------------------------------
function huntCamp(ctx, s) {
  const { P, rand, addBuilding } = ctx;
  const x = s.x, z = s.z;
  addBuilding(s, rand() < 0.5 ? 'huntLodge' : 'shack', x - 4, z - 10, Math.floor(rand() * 4));
  addBuilding(s, 'tent', x + 8, z - 4, 1);
  if (rand() < 0.6) addBuilding(s, 'tent', x - 14, z + 2, 3);
  ctx.prop('campfire', x + 2, z + 6);
  P.stands.push({ x: x + 30, z: z + 20, angle: rand() * 6.28, height: 4.2 });
  P.clearings.push([x - 24, z - 20, x + 24, z + 18]);
  s.rects.push([x - 20, z - 16, x + 20, z + 14]);
}

// ---- The port: quays, cranes, warehouses, ships and boats ---------------------------------
function port(ctx, s) {
  const { P, rand, addBuilding } = ctx;
  const sh = s.shore;
  // concrete on the quay, a road along it
  P.groundOps.push({ x0: s.x - 260, y0: Math.floor(sh - 150), x1: s.x + 220, y1: Math.floor(sh + 45), g: 'concrete' });
  for (const q of P.quays) P.groundOps.push({ x0: Math.floor(q.x0), y0: Math.floor(q.z0), x1: Math.ceil(q.x1), y1: Math.ceil(q.z1), g: 'concrete' });
  ctx.street(s, 'asphalt', 8, [[s.x - 250, sh - 120], [s.x + 210, sh - 120]]);
  ctx.street(s, 'asphalt', 8, [[s.x, sh - 120], [s.x, s.z - 60]]);
  // cranes along the quay edge, jibs out over the water
  for (const cx of [s.x - 220, s.x - 120, s.x - 20, s.x + 110]) ctx.prop('crane', cx, sh + 34, Math.PI);
  // warehouses and the port office behind the quay
  addBuilding(s, 'bigWarehouse', s.x - 250, Math.floor(sh - 108), 0);
  addBuilding(s, 'bigWarehouse', s.x - 140, Math.floor(sh - 108), 0);
  addBuilding(s, 'bigWarehouse', s.x + 80, Math.floor(sh - 108), 0);
  addBuilding(s, 'portOffice', s.x + 20, Math.floor(sh - 104), 0);
  addBuilding(s, 'garages', s.x + 140, Math.floor(sh - 140), 0);
  addBuilding(s, 'warehouse', s.x - 200, Math.floor(sh - 146), 0);
  addBuilding(s, 'warehouse', s.x - 90, Math.floor(sh - 146), 0);
  addBuilding(s, 'canteen', s.x + 60, Math.floor(sh - 146), 0);
  ctx.reserve(s.x - 262, sh - 150, s.x + 222, sh + 50, s);
  // stacks of containers
  const cols = ['#5a6a4a', '#7a3a2a', '#3a4a6a', '#6a6a60', '#2a5a6a', '#8a6a2a'];
  for (let i = 0; i < 26; i++) { const row = i % 2, col = Math.floor(i / 2); P.containers.push({ x: s.x - 200 + col * 7, z: sh - 40 + row * 3, rot: 1, color: cols[Math.floor(rand() * cols.length)] }); }
  for (let i = 0; i < 10; i++) P.containers.push({ x: s.x + 60 + (i % 5) * 7, z: sh - 14 + Math.floor(i / 5) * 3, rot: 1, color: cols[Math.floor(rand() * cols.length)] });
  P.tanks.push({ x: s.x + 180, z: sh - 60 }, { x: s.x + 180, z: sh - 52 }, { x: s.x + 180, z: sh - 44 });
  for (let x = s.x - 250; x < s.x + 210; x += 18) P.props.push({ type: 'bollard', x, z: sh + 43, a: 0 });
  // a freighter alongside the long pier, fishing boats at the short one and on the beach
  P.props.push({ type: 'ship', x: s.x + 51 + 12, z: sh + 150, a: 0 });
  for (let i = 0; i < 4; i++) P.props.push({ type: 'boat', x: s.x - 160 + 5 + (i % 2) * 7, z: sh + 70 + i * 22, a: 0, water: true });
  for (let i = 0; i < 5; i++) { const bx = s.x + 260 + i * 14 + rand() * 6; P.props.push({ type: 'boat', x: bx, z: coastAt(bx) - 38 - rand() * 10, a: rand() * 0.8 - 0.4 }); }
  // lighthouse on the far end of the eastern pier
  P.props.push({ type: 'lighthouse', x: s.x + 51, z: sh + 212, a: 0 });
  P.clearings.push([s.x - 300, sh - 200, s.x + 260, sh + 60]);
  s.rects.push([s.x - 262, sh - 150, s.x + 222, sh + 50]);
}

// ---- Airfield: runway, taxiway, apron, hangars, terminal, tower, fuel farm, wrecks --------
function airfield(ctx, s) {
  const { P, rand, addBuilding } = ctx;
  const cx = s.x, rz = s.z;                       // runway centre
  const L = 2000, RW = 50;
  const x0 = cx - L / 2, x1 = cx + L / 2;
  const h = P.base(cx, rz);
  P.flats.push({ x0: x0 - 80, z0: rz - 520, x1: x1 + 80, z1: rz + 90, h });
  P.clearings.push([x0 - 150, rz - 600, x1 + 150, rz + 160]);
  P.groundOps.push({ x0: x0 - 80, y0: rz - 520, x1: x1 + 80, y1: rz + 90, g: 'grass' });
  P.groundOps.push({ x0, y0: rz - RW / 2, x1, y1: rz + RW / 2, g: 'concrete' });                 // runway
  const tz = rz - 150;
  P.groundOps.push({ x0: x0 + 60, y0: tz - 11, x1: x1 - 60, y1: tz + 11, g: 'asphalt' });         // taxiway
  for (const tx of [x0 + 60, cx - 300, cx + 300, x1 - 82]) P.groundOps.push({ x0: tx, y0: tz, x1: tx + 22, y1: rz - RW / 2, g: 'asphalt' });
  const ax0 = cx - 380, ax1 = cx + 220, az0 = tz - 160, az1 = tz - 11;
  P.groundOps.push({ x0: ax0, y0: az0, x1: ax1, y1: az1, g: 'concrete' });                      // apron
  // runway markings: threshold piano keys, centreline, edge lines, touchdown blocks
  for (const [ex, dir] of [[x0, 1], [x1, -1]]) {
    for (let i = 0; i < 8; i++) { const zz = rz - RW / 2 + 4 + i * 5.6 + (i >= 4 ? 2 : 0); P.decals.push({ type: 'rect', x: ex + dir * 25, y: zz, l: 40, w: 1.8, angle: 0 }); }
    for (const off of [150, 300]) for (const zz of [rz - 9, rz + 9]) P.decals.push({ type: 'rect', x: ex + dir * off, y: zz, l: 45, w: 4, angle: 0 });
  }
  for (let x = x0 + 80; x < x1 - 80; x += 60) P.decals.push({ type: 'rect', x, y: rz, l: 30, w: 0.9, angle: 0 });
  for (const zz of [rz - RW / 2 + 1, rz + RW / 2 - 1]) for (let x = x0; x < x1; x += 100) P.decals.push({ type: 'rect', x: x + 50, y: zz, l: 100, w: 0.6, angle: 0 });
  for (let x = x0 + 60; x < x1 - 60; x += 8) P.decals.push({ type: 'rect', x: x + 2, y: tz, l: 4, w: 0.3, angle: 0, col: 'yellow' });
  // hangars along the back of the apron, doors facing it
  for (let i = 0; i < 4; i++) addBuilding(s, 'hangar', ax0 + 20 + i * 34, az0 - 15, 0);
  addBuilding(s, 'warehouse', ax0 + 160, az0 - 11, 0);
  addBuilding(s, 'terminal', ax1 - 120, az0 - 12, 0);
  addBuilding(s, 'controlTower', ax1 - 30, az0 + 6, 0);
  addBuilding(s, 'barracks', ax1 + 30, az0 - 10, 0);
  addBuilding(s, 'messHall', ax1 + 60, az0 - 12, 0);
  addBuilding(s, 'fireStation', ax1 + 30, az0 + 30, 0);
  for (let i = 0; i < 3; i++) addBuilding(s, 'tent', ax1 + 85 + i * 10, az0 + 4, 0);
  // fuel farm
  for (let i = 0; i < 4; i++) P.tanks.push({ x: ax0 - 60, z: az0 + 20 + i * 8 });
  P.groundOps.push({ x0: ax0 - 70, y0: az0 + 10, x1: ax0 - 46, y1: az0 + 56, g: 'concrete' });
  // aircraft on the apron and in the grass
  P.props.push({ type: 'mig', x: ax0 + 60, z: az1 - 40, a: Math.PI });
  P.props.push({ type: 'mig', x: ax0 + 100, z: az1 - 40, a: Math.PI });
  P.props.push({ type: 'mig', x: ax0 + 140, z: az1 - 40, a: Math.PI + 0.2 });
  P.props.push({ type: 'an2', x: ax0 + 240, z: az1 - 60, a: Math.PI * 0.9 });
  P.props.push({ type: 'an2', x: cx + 600, z: rz - 70, a: 0.4 });
  P.props.push({ type: 'heli', x: ax0 + 330, z: az1 - 70, a: 0.3 });
  P.props.push({ type: 'radar', x: ax1 + 140, z: tz - 100, a: 0 });
  P.props.push({ type: 'windsock', x: cx - 200, z: rz + 45, a: 0 });
  P.props.push({ type: 'windsock', x: cx + 700, z: rz - 45, a: 0 });
  P.cars.push({ x: ax0 + 200, y: az0 + 30, angle: 0, variant: 6, military: true }, { x: ax0 + 212, y: az0 + 30, angle: 0, variant: 6, military: true });
  for (let i = 0; i < 6; i++) P.containers.push({ x: ax1 + 40 + i * 7, z: az0 + 55, rot: 1, color: ['#5a6a4a', '#6a6a60'][i % 2] });
  P.stands.push({ x: ax1 + 100, z: tz + 30, angle: Math.PI / 2, height: 6, tower: true });
  P.stands.push({ x: ax0 - 20, z: tz + 30, angle: Math.PI / 2, height: 6, tower: true });
  // ---- Since the outbreak: the airfield is an army base with a field hospital ----------
  const gX = Math.floor(s.gate[0]), fz0b = rz - 510;
  const hesco = (x, z, a = 0) => P.props.push({ type: 'hesco', x, z, a });
  const hescoLine = (ax, az, bx, bz, gaps = []) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 4.4), a = Math.atan2(bz - az, bx - ax);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (gaps.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 5)) continue; hesco(x, z, a); }
  };
  const flood = (x, z) => P.props.push({ type: 'floodlight', x, z, a: 0 });
  const tower = (x, z, a) => P.stands.push({ x, z, angle: a, height: 5, tower: true });
  const truck = (x, z, a = 0) => P.cars.push({ x, y: z, angle: a, variant: 6, military: true });
  // entrance: chicane of HESCO and barriers, bunkers either side, hedgehogs outside the fence
  const ez = fz0b + 6;
  for (let i = 0; i < 4; i++) hesco(gX - 7 + (i % 2) * 6, ez + 10 + i * 7, 0);
  hescoLine(gX - 30, ez + 2, gX - 8, ez + 2); hescoLine(gX + 8, ez + 2, gX + 30, ez + 2);
  addBuilding(s, 'guardHut', gX - 14, ez + 6, 0); addBuilding(s, 'guardHut', gX + 10, ez + 6, 0);
  P.sandbags.push({ x: gX - 10, z: ez - 1, len: 4, angle: 0 }, { x: gX + 10, z: ez - 1, len: 4, angle: 0 });
  P.barriers.push({ x: gX - 2, z: ez + 4, angle: 0 }, { x: gX + 3, z: ez + 18, angle: 0 });
  tower(gX - 26, ez + 8, -Math.PI / 2); tower(gX + 26, ez + 8, -Math.PI / 2);
  for (let i = 0; i < 10; i++) P.props.push({ type: 'hedgehog', x: gX - 45 + i * 10 + (i % 2) * 3, z: fz0b - 12 - (i % 3) * 4, a: i * 0.7 });
  flood(gX - 18, ez + 20); flood(gX + 18, ez + 20);
  // army camp west of the gate: tent city, barracks, HQ and a vehicle park inside a HESCO wall
  const cx1 = gX - 40, cx0 = cx1 - 520, cz0 = fz0b + 14, cz1 = rz - 340;
  hescoLine(cx0, cz0, cx1, cz0); hescoLine(cx0, cz1, cx1, cz1, [[cx1 - 60, cz1]]); hescoLine(cx0, cz0, cx0, cz1); hescoLine(cx1, cz0, cx1, cz1, [[cx1, (cz0 + cz1) / 2]]);
  // gravel lanes between the rows of tents
  for (let j = 0; j < 6; j++) P.groundOps.push({ x0: cx0 + 8, y0: cz0 + 8 + j * 11, x1: cx0 + 190, y1: cz0 + 11 + j * 11, g: 'gravel' });
  P.groundOps.push({ x0: cx0 + 8, y0: cz0 + 140, x1: cx1 - 8, y1: cz0 + 146, g: 'gravel' });
  P.groundOps.push({ x0: cx0 + 240, y0: cz0 + 8, x1: cx0 + 330, y1: cz0 + 60, g: 'gravel' });
  for (let i = 0; i < 14; i++) for (let j = 0; j < 5; j++) {
    if (rand() < 0.08) continue;
    addBuilding(s, 'tent', cx0 + 10 + i * 13, cz0 + 12 + j * 11, 0);
  }
  for (let i = 0; i < 6; i++) addBuilding(s, 'medTent', cx0 + 10 + i * 12, cz0 + 72, 0);
  addBuilding(s, 'barracks', cx0 + 10, cz0 + 90, 0); addBuilding(s, 'barracks', cx0 + 36, cz0 + 90, 0); addBuilding(s, 'barracks', cx0 + 62, cz0 + 90, 0);
  addBuilding(s, 'hq', cx0 + 92, cz0 + 90, 0); addBuilding(s, 'messHall', cx0 + 110, cz0 + 88, 0);
  addBuilding(s, 'warehouse', cx0 + 132, cz0 + 88, 0); addBuilding(s, 'warehouse', cx0 + 150, cz0 + 88, 0);
  addBuilding(s, 'garages', cx0 + 200, cz0 + 92, 0);
  P.flags.push({ x: cx0 + 100, z: cz0 + 125 });
  for (let i = 0; i < 8; i++) truck(cx0 + 250 + i * 6, cz0 + 22);
  for (let i = 0; i < 6; i++) P.cars.push({ x: cx0 + 250 + i * 7, y: cz0 + 40, angle: 0, variant: 6, military: true, van: true });
  for (let i = 0; i < 10; i++) P.containers.push({ x: cx0 + 330 + (i % 5) * 7, z: cz0 + 15 + Math.floor(i / 5) * 4, rot: 1, color: ['#5a6a4a', '#6a6a60', '#4a5a3a'][i % 3] });
  for (let i = 0; i < 6; i++) P.tanks.push({ x: cx0 + 420, z: cz0 + 12 + i * 4 });
  for (let i = 0; i < 6; i++) flood(cx0 + 40 + i * 120, cz0 + 70);
  tower(cx0 + 4, cz0 + 4, Math.PI * 0.25); tower(cx0 + 4, cz1 - 4, -Math.PI * 0.25); tower(cx1 - 6, cz0 + 4, Math.PI * 0.75);
  P.decals.push({ type: 'helipad', x: cx0 + 470, y: cz0 + 70 });
  // field hospital east of the gate: white ward tents, medical tents, ambulances, a helipad
  const hx0 = gX + 40, hx1 = gX + 260, hz0 = fz0b + 14, hz1 = rz - 340;
  P.fences.push([hx0, hz0, hx1, hz0, []], [hx0, hz1, hx1, hz1, [[hx0 + 40, hz1], [hx0 + 41, hz1], [hx0 + 42, hz1], [hx0 + 43, hz1]]], [hx0, hz0, hx0, hz1, [[hx0, hz0 + 50], [hx0, hz0 + 51], [hx0, hz0 + 52], [hx0, hz0 + 53]]], [hx1, hz0, hx1, hz1, []]);
  P.groundOps.push({ x0: hx0 + 6, y0: hz0 + 30, x1: hx1 - 6, y1: hz0 + 33, g: 'gravel' }, { x0: hx0 + 6, y0: hz0 + 54, x1: hx1 - 6, y1: hz0 + 57, g: 'gravel' });
  for (let i = 0; i < 6; i++) addBuilding(s, 'fieldHospital', hx0 + 14 + (i % 3) * 22, hz0 + 10 + Math.floor(i / 3) * 22, 0);
  for (let i = 0; i < 4; i++) addBuilding(s, 'medTent', hx0 + 86 + i * 12, hz0 + 12, 0);
  for (let i = 0; i < 5; i++) P.cars.push({ x: hx0 + 92 + i * 6, y: hz0 + 34, angle: 0, variant: 6, military: true, van: true, ambulance: true });
  P.decals.push({ type: 'helipad', x: hx0 + 160, y: hz0 + 40 });
  P.props.push({ type: 'heli', x: hx0 + 200, z: hz0 + 60, a: 1.2 });
  // the morgue row: body bags and stretchers outside the last tents
  for (let i = 0; i < 18; i++) P.props.push({ type: 'bodybag', x: hx0 + 90 + (i % 9) * 1.4, z: hz0 + 52 + Math.floor(i / 9) * 2.6, a: 0 });
  for (let i = 0; i < 6; i++) P.props.push({ type: 'stretcher', x: hx0 + 120 + i * 1.6, z: hz0 + 52, a: 0 });
  for (let i = 0; i < 4; i++) P.containers.push({ x: hx0 + 230, z: hz0 + 10 + i * 4, rot: 1, color: '#d8d8d0' });
  for (let i = 0; i < 4; i++) flood(hx0 + 20 + i * 60, hz0 + 75);
  tower(hx1 - 5, hz0 + 5, Math.PI * 0.75); tower(hx1 - 5, hz1 - 5, -Math.PI * 0.75);
  // quarantine: a fenced pen of tents ringed with HESCO
  const qx0 = hx1 + 40, qx1 = hx1 + 160, qz0 = fz0b + 20, qz1 = rz - 360;
  P.fences.push([qx0, qz0, qx1, qz0, []], [qx0, qz1, qx1, qz1, [[qx0 + 10, qz1], [qx0 + 11, qz1]]], [qx0, qz0, qx0, qz1, []], [qx1, qz0, qx1, qz1, []]);
  hescoLine(qx0 - 4, qz0 - 4, qx1 + 4, qz0 - 4); hescoLine(qx0 - 4, qz0 - 4, qx0 - 4, qz1 + 4); hescoLine(qx1 + 4, qz0 - 4, qx1 + 4, qz1 + 4);
  for (let i = 0; i < 8; i++) addBuilding(s, 'tent', qx0 + 8 + (i % 4) * 26, qz0 + 10 + Math.floor(i / 4) * 40, 0);
  for (let i = 0; i < 10; i++) P.props.push({ type: 'bodybag', x: qx0 + 20 + i * 1.4, z: qz1 - 8, a: 0 });
  tower(qx0 + 3, qz0 + 3, Math.PI * 0.25);
  // the runway is blocked against landings: hedgehogs, wrecks and HESCO
  for (const ex of [x0 + 300, x1 - 300]) for (let i = 0; i < 8; i++) P.props.push({ type: 'hedgehog', x: ex + (i % 2) * 6, z: rz - RW / 2 + 3 + i * 6, a: i });
  for (let i = 0; i < 6; i++) P.cars.push({ x: cx - 600 + i * 220 + rand() * 30, y: rz + (rand() - 0.5) * 30, angle: rand() * 360, variant: 6 + Math.floor(rand() * 2) });
  hescoLine(ax0 - 30, az0 - 40, ax0 - 30, az1);
  for (let i = 0; i < 5; i++) flood(ax0 + 40 + i * 120, az0 + 6);
  P.sandbags.push({ x: ax1 - 50, z: tz - 20, len: 4, angle: 0 }, { x: ax0 + 100, z: tz - 20, len: 4, angle: 0 });
  s.rects.push([cx0, cz0, qx1 + 10, cz1]);

  // perimeter fence with a gate by the road
  const fx0 = x0 - 70, fx1 = x1 + 70, fz0 = rz - 510, fz1 = rz + 80;
  const gx = Math.floor(s.gate[0]), gz = fz0;
  const gate = [];
  for (let i = -4; i <= 4; i++) gate.push([gx + i, gz]);
  P.fences.push([fx0, fz0, fx1, fz0, gate], [fx0, fz1, fx1, fz1, []], [fx0, fz0, fx0, fz1, []], [fx1, fz0, fx1, fz1, []]);
  s.gate = [gx, gz - 15];
  P.groundOps.push({ x0: gx - 4, y0: gz - 2, x1: gx + 4, y1: az0, g: 'asphalt' });
  s.rects.push([fx0, fz0, fx1, fz1]);
  ctx.reserve(fx0, fz0, fx1, fz1);
}

// A planned base: barracks, HQ, mess hall, hangar, warehouses, medical tent,
// tent camp, motor pool, helipad, fuel tanks, containers and watchtowers.
function militaryBase(ctx, s, W, H, small) {
  const { P, rand, addBuilding } = ctx;
  const x0 = Math.floor(s.x - W / 2), y0 = Math.floor(s.z - H / 2), x1 = x0 + W, y1 = y0 + H;
  const gate = y0 + Math.floor(H * 0.43);
  s.gate = [x0 - 30, gate];
  P.flats.push({ x0: x0 - 10, z0: y0 - 10, x1: x1 + 10, z1: y1 + 10, h: P.base(s.x, s.z) });
  P.clearings.push([x0 - 40, y0 - 40, x1 + 40, y1 + 40]);
  P.groundOps.push({ x0, y0, x1, y1, g: 'grass' });
  P.groundOps.push({ x0: x0 - 40, y0: gate - 2, x1, y1: gate + 3, g: 'gravel' });
  if (!small) {
    P.groundOps.push({ x0: x0 + 94, y0: y0 + 6, x1: x0 + 99, y1: y1 - 6, g: 'gravel' });
    P.groundOps.push({ x0: x0 + 6, y0: y0 + 28, x1: x1 - 6, y1: y0 + 32, g: 'gravel' });
    P.groundOps.push({ x0: x0 + 6, y0: y0 + 112, x1: x1 - 6, y1: y0 + 116, g: 'gravel' });
  }
  const fence = (ax, ay, bx, by, gaps = []) => P.fences.push([ax, ay, bx, by, gaps]);
  fence(x0, y0, x1 - 1, y0); fence(x0, y1 - 1, x1 - 1, y1 - 1); fence(x1 - 1, y0, x1 - 1, y1 - 1);
  fence(x0, y0, x0, y1 - 1, [[x0, gate - 2], [x0, gate - 1], [x0, gate], [x0, gate + 1], [x0, gate + 2]]);
  const put = (name, x, y, rot = 0) => {
    const t = TEMPLATES[name]; const rw = rot % 2 ? t.h : t.w, rh = rot % 2 ? t.w : t.h;
    P.groundOps.push({ x0: x - 2, y0: y - 2, x1: x + rw + 2, y1: y + rh + 2, g: 'concrete' });
    addBuilding(s, name, x, y, rot);
  };
  const tower = (x, z, a) => P.stands.push({ x, z, angle: a, height: 4.6, tower: true });
  const truck = (x, z) => P.cars.push({ x, y: z, angle: 0, variant: 6, military: true });
  ctx.reserve(x0 - 2, y0 - 2, x1 + 2, y1 + 2);
  if (small) {
    put('barracks', x0 + 8, y0 + 10, 2); put('hq', x0 + 34, y0 + 10, 2);
    for (let i = 0; i < 4; i++) put('tent', x0 + 10 + i * 11, y0 + 56, 0);
    put('medTent', x0 + 60, y0 + 56); put('guardHut', x0 + 4, gate - 8);
    truck(x0 + 80, y0 + 30); tower(x0 + 3, y0 + 3, Math.PI * 0.25); tower(x1 - 4, y1 - 4, Math.PI * 1.25);
    P.containers.push({ x: x0 + 85, z: y0 + 60, rot: 0, color: '#5a6a4a' });
    s.rects.push([x0, y0, x1, y1]);
    return;
  }
  put('barracks', x0 + 8, y0 + 12, 2); put('barracks', x0 + 34, y0 + 12, 2); put('barracks', x0 + 60, y0 + 12, 2);
  put('hq', x0 + 104, y0 + 10, 2); put('messHall', x0 + 126, y0 + 10, 2);
  P.flags.push({ x: x0 + 100, z: y0 + 36 });
  put('hangar', x0 + 8, y0 + 120); put('warehouse', x0 + 34, y0 + 122); put('warehouse', x0 + 54, y0 + 122);
  put('medTent', x0 + 104, y0 + 72);
  for (let i = 0; i < 6; i++) put('tent', x0 + 116 + (i % 3) * 10, y0 + 72 + Math.floor(i / 3) * 9, i % 2 ? 0 : 2);
  put('guardHut', x0 + 4, gate - 8); put('guardHut', x0 + 4, gate + 5);
  for (let i = 0; i < 3; i++) { P.barriers.push({ x: x0 + 12 + i * 2.2, z: gate - 3.4, angle: 0 }, { x: x0 + 12 + i * 2.2, z: gate + 3.6, angle: 0 }); }
  P.sandbags.push({ x: x0 + 18, z: gate - 6, len: 4, angle: 0 }, { x: x0 + 18, z: gate + 7, len: 4, angle: 0 });
  P.groundOps.push({ x0: x0 + 102, y0: y0 + 92, x1: x0 + 132, y1: y0 + 108, g: 'concrete' });
  truck(x0 + 105, y0 + 96); truck(x0 + 111, y0 + 96); truck(x0 + 117, y0 + 96); truck(x0 + 18, y0 + 127);
  P.groundOps.push({ x0: x0 + 150, y0: y0 + 40, x1: x0 + 166, y1: y0 + 56, g: 'concrete' });
  P.decals.push({ type: 'helipad', x: x0 + 158, y: y0 + 48 });
  P.tanks.push({ x: x0 + 160, z: y0 + 122 }, { x: x0 + 160, z: y0 + 128 });
  P.props.push({ type: 'radar', x: x0 + 175, z: y0 + 100, a: 0 });
  for (const [cx, cy, a] of [[x0 + 80, y0 + 70, 0], [x0 + 80, y0 + 76, 0], [x0 + 140, y0 + 100, 1], [x0 + 170, y0 + 75, 1], [x0 + 70, y0 + 100, 0]]) P.containers.push({ x: cx, z: cy, rot: a, color: ['#5a6a4a', '#7a3a2a', '#3a4a6a', '#6a6a60'][Math.floor(rand() * 4)] });
  tower(x0 + 3, y0 + 3, Math.PI * 0.25); tower(x1 - 4, y0 + 3, Math.PI * 0.75); tower(x1 - 4, y1 - 4, Math.PI * 1.25); tower(x0 + 3, y1 - 4, Math.PI * 1.75); tower(x0 + 10, gate - 14, Math.PI);
  s.rects.push([x0, y0, x1, y1]);
}

// Checkpoint beside a highway: barriers and sandbags on the road, a fenced compound beside it
function checkpoint(ctx, s, ang) {
  const { P, rand, addBuilding } = ctx;
  const nx = -Math.sin(ang), nz = Math.cos(ang);
  const side = Math.abs(nz) > Math.abs(nx) ? (nz > 0 ? 2 : 0) : (nx > 0 ? 1 : 3);
  const cx = Math.round(s.x + nx * 24), cz = Math.round(s.z + nz * 24);
  const MX = cx - 14, MY = cz - 9;
  P.groundOps.push({ x0: MX - 2, y0: MY - 2, x1: MX + 30, y1: MY + 20, g: 'gravel' });
  addBuilding(s, 'tent', MX, MY, 0); addBuilding(s, 'tent', MX + 9, MY, 0); addBuilding(s, 'tent', MX + 18, MY, 0);
  addBuilding(s, 'guardHut', MX + 2, MY + 10, 0);
  P.fences.push([MX - 3, MY - 3, MX + 29, MY - 3, []], [MX - 3, MY + 19, MX + 29, MY + 19, [[MX + 12, MY + 19], [MX + 13, MY + 19], [MX + 14, MY + 19]]], [MX - 3, MY - 3, MX - 3, MY + 19, []], [MX + 29, MY - 3, MX + 29, MY + 19, []]);
  const ux = Math.cos(ang), uz = Math.sin(ang);
  P.sandbags.push({ x: s.x + ux * 8 + nx * 4, z: s.z + uz * 8 + nz * 4, len: 3, angle: ang }, { x: s.x - ux * 8 - nx * 4, z: s.z - uz * 8 - nz * 4, len: 3, angle: ang });
  P.barriers.push({ x: s.x + ux * 3 - nx * 2, z: s.z + uz * 3 - nz * 2, angle: -ang }, { x: s.x - ux * 3 + nx * 2, z: s.z - uz * 3 + nz * 2, angle: -ang });
  P.stands.push({ x: MX + 26, z: MY + 16, angle: ang, height: 4.6, tower: true });
  P.cars.push({ x: MX + 20, y: MY + 13, angle: 0, variant: 6, military: true });
  s.rects.push([MX - 4, MY - 4, MX + 30, MY + 20]);
  ctx.reserve(MX - 4, MY - 4, MX + 30, MY + 20);
  P.clearings.push([MX - 20, MY - 20, MX + 50, MY + 40]);
}

export { ROAD_CELL };
