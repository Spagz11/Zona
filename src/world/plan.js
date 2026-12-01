// The master plan for the full 12.8 km map: coastline, settlements, roads,
// military sites, and every building placement. It is cheap to compute and
// always the same. The detailed tiles are generated later, page by page
// (see pagegen.js), only around the player.

import { TEMPLATES } from './templates.js';
import { World } from './world.js';
import { fbm, mulberry32, hash2 } from '../rng.js';

export const MAP = 12800;
export const PAGE = 256;
export const PAGES = MAP / PAGE;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- Hand-placed layout ----------------------------------------------------------
// [name, kind, x, z, axis, size]  (kind: town | village | hamlet | base | airfield | checkpoint)
const SETTLEMENTS = [
  ['Primorsk', 'town', 1900, 10850, 'h', 3],
  ['Kamenka', 'village', 4300, 10900, 'h', 12],
  ['Volnovo', 'town', 7000, 10800, 'h', 3],
  ['Mayak', 'village', 9500, 10950, 'h', 10],
  ['Belaya Gora', 'village', 11700, 10650, 'v', 10],
  ['Lesnoye', 'village', 2400, 7700, 'v', 12],
  ['Gorka', 'town', 5400, 7200, 'h', 3],
  ['Krasnoye', 'village', 8400, 7800, 'h', 12],
  ['Sosnovka', 'hamlet', 10900, 6600, 'v', 7],
  ['Zelenka', 'village', 3700, 5200, 'h', 10],
  ['Staroye', 'village', 6600, 4300, 'v', 12],
  ['Severny', 'town', 9800, 3600, 'v', 2],
  ['Dubki', 'hamlet', 2000, 2600, 'h', 7],
  ['Object 17', 'base', 5200, 1900],
  ['Aerodrom', 'airfield', 10300, 1600],
  ['Checkpoint South', 'checkpoint', 6400, 9100],
  ['Checkpoint East', 'checkpoint', 9000, 5600],
  ['Field Camp', 'camp', 3100, 3900],
];
// roads: [type, list of settlement names or [x,z] points]
const ROADS = [
  ['asphalt', ['Primorsk', 'Kamenka', 'Volnovo', 'Mayak', 'Belaya Gora']],
  ['asphalt', ['Volnovo', 'Checkpoint South', 'Gorka', 'Staroye', 'Object 17']],
  ['asphalt', ['Mayak', 'Krasnoye', 'Checkpoint East', 'Severny', 'Aerodrom']],
  ['asphalt', ['Primorsk', 'Lesnoye', 'Zelenka', 'Field Camp', 'Dubki']],
  ['gravel', ['Lesnoye', 'Gorka', 'Krasnoye', 'Sosnovka', 'Belaya Gora']],
  ['gravel', ['Kamenka', 'Zelenka']],
  ['gravel', ['Gorka', 'Zelenka']],
  ['gravel', ['Staroye', 'Severny']],
  ['dirt', ['Dubki', 'Object 17']],
  ['dirt', ['Sosnovka', 'Checkpoint East']],
];
const ROAD_W = { asphalt: 7, gravel: 5, dirt: 3 };

export function coastAt(x) { return 11250 + 380 * (fbm(x / 1600, 3.3, 777, 3) - 0.5) * 2; }

export function buildPlan(seed = 1986) {
  const rand = mulberry32(seed + 1);
  const P = {
    seed, settlements: [], roads: [], buildings: [], doors: new Map(), fences: [], groundOps: [],
    cars: [], wells: [], stands: [], sandbags: [], barriers: [], containers: [], tanks: [], flags: [], decals: [], spawnPoints: [],
  };
  const byName = {};
  for (const [name, kind, x, z, axis, size] of SETTLEMENTS) {
    const s = { name, kind, x, z, axis, size, rects: [] };
    P.settlements.push(s); byName[name] = s;
  }

  // ---- Roads: wiggly polylines between settlements --------------------------------
  for (const [type, stops] of ROADS) {
    const pts = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = byName[stops[i]], b = byName[stops[i + 1]];
      const n = Math.max(2, Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 220));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        let x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (k > 0) {
          const nx = -(b.z - a.z), nz = b.x - a.x, l = Math.hypot(nx, nz);
          const off = (fbm(x / 900, z / 900, seed + 5, 2) - 0.5) * 380 * Math.sin(t * Math.PI);
          x += nx / l * off; z += nz / l * off;
        }
        pts.push([x, z]);
      }
    }
    const last = byName[stops[stops.length - 1]];
    pts.push([last.x, last.z]);
    P.roads.push({ type, w: ROAD_W[type], pts });
  }
  // road segments in a coarse grid for distance queries
  P.segGrid = new Map();
  P.segs = [];
  for (const r of P.roads) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
    const seg = { ax, az, bx, bz, road: r, w: r.w, len: Math.hypot(bx - ax, bz - az) };
    P.segs.push(seg);
    const pad = 40;
    for (let gz = Math.floor((Math.min(az, bz) - pad) / 128); gz <= Math.floor((Math.max(az, bz) + pad) / 128); gz++)
      for (let gx = Math.floor((Math.min(ax, bx) - pad) / 128); gx <= Math.floor((Math.max(ax, bx) + pad) / 128); gx++) {
        const k = gz * 1000 + gx;
        if (!P.segGrid.has(k)) P.segGrid.set(k, []);
        P.segGrid.get(k).push(seg);
      }
  }

  // ---- Terrain functions -----------------------------------------------------------
  const base = (x, z) => {
    const coast = coastAt(x);
    const inland = smooth(coast - 300, coast - 5500, z);
    let h = 6 + 85 * fbm(x / 2000, z / 2000, seed + 11, 4) * (0.25 + 0.75 * inland) + 7 * fbm(x / 55, z / 55, seed + 12, 2);
    h += (-9 - h) * smooth(coast - 140, coast + 60, z);
    return h;
  };
  P.base = base;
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
  const settleH = new Map();
  for (const s of P.settlements) settleH.set(s, base(s.x, s.z));
  P.height = (x, z) => {
    let h = base(x, z);
    const r = P.roadInfo(x, z);
    if (r && r.d < 22) {
      const s = r.seg;
      const ux = (s.bx - s.ax) / s.len, uz = (s.bz - s.az) / s.len;
      let rh = 0;
      for (const k of [-24, -12, 0, 12, 24]) rh += base(r.px + ux * k, r.pz + uz * k);
      rh /= 5;
      h += (rh - h) * (1 - smooth(s.w * 0.6, s.w * 0.6 + 14, r.d));
    }
    for (const s of P.settlements) {
      if (!s.bounds) continue;
      const b = s.bounds;
      const d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - z, 0, z - b.y1));
      if (d < 45) h += (settleH.get(s) - h) * (1 - smooth(0, 45, d));
    }
    return h;
  };
  P.forestField = (x, z) => {
    const macro = fbm(x / 420, z / 420, seed + 21, 3);
    const clear = fbm(x / 26, z / 26, seed + 22, 2);
    let f = smooth(0.38, 0.5, macro) * (1 - smooth(0.68, 0.74, clear));
    const jitter = (fbm(x / 9, z / 9, seed, 2) - 0.5) * 12;
    for (const s of P.settlements) {
      if (!s.bounds) continue;
      const b = s.bounds;
      const d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - z, 0, z - b.y1)) + jitter;
      if (d < 260) f *= smooth(10, s.kind === 'town' || s.kind === 'village' ? 260 : 40, d) * 0.6 + (d > 40 ? 0.4 : 0.4 * smooth(10, 40, d));
    }
    const r = P.roadInfo(x, z);
    if (r) f *= smooth(r.seg.w * 0.5 + 3, r.seg.w * 0.5 + 7, r.d);
    f *= 1 - smooth(coastAt(x) - 260, coastAt(x) - 120, z);
    return f;
  };

  // ---- Settlements ---------------------------------------------------------------
  let bid = 0;
  const addBuilding = (s, name, x, y, rot, opts = {}) => {
    const t = TEMPLATES[name];
    const rows = World.rotateRows(t.rows, rot);
    const w = rows[0].length, h = rows.length;
    const b = { id: bid++, name, x: Math.floor(x), y: Math.floor(y), w, h, rot, rows, wall: opts.wall ?? t.wall, roofStyle: t.roofs[Math.floor(rand() * t.roofs.length)], seed: Math.floor(rand() * 1e6), settlement: s ? s.name : null };
    P.buildings.push(b);
    if (s) s.rects.push([b.x - 2, b.y - 2, b.x + w + 2, b.y + h + 2]);
    // doors
    const wallish = (c) => c === 'W' || c === 'G' || c === 'D';
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (rows[j][i] !== 'D') continue;
      const tx = b.x + i, ty = b.y + j;
      const horizontal = wallish(rows[j][i - 1]) || wallish(rows[j][i + 1]);
      P.doors.set(ty * MAP + tx, { tx, ty, open: rand() < 0.25, building: b.id, horizontal });
    }
    return b;
  };
  const overlaps = (s, x0, y0, x1, y1) => s.rects.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b);
  const onRoad = (x0, y0, x1, y1) => {
    for (const [x, z] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]]) { const r = P.roadInfo(x, z); if (r && r.d < r.seg.w / 2 + 2) return true; }
    return false;
  };

  for (const s of P.settlements) {
    if (s.kind === 'town' || s.kind === 'village' || s.kind === 'hamlet') buildSettlement(P, s, rand, addBuilding, overlaps, onRoad);
    else if (s.kind === 'base') militaryBase(P, s, rand, addBuilding, 190, 150);
    else if (s.kind === 'airfield') airfield(P, s, rand, addBuilding);
    else if (s.kind === 'checkpoint') checkpoint(P, s, rand, addBuilding);
    else if (s.kind === 'camp') militaryBase(P, s, rand, addBuilding, 110, 90, true);
  }
  // settlement bounds (for flattening and clearing)
  for (const s of P.settlements) {
    if (!s.rects.length) continue;
    s.bounds = { x0: Math.min(...s.rects.map((r) => r[0])), y0: Math.min(...s.rects.map((r) => r[1])), x1: Math.max(...s.rects.map((r) => r[2])), y1: Math.max(...s.rects.map((r) => r[3])) };
  }

  // ---- Hunters' shacks and hunting stands out in the woods ------------------------
  const far = (x, z, d) => !P.settlements.some((s) => s.bounds && Math.hypot(Math.max(s.bounds.x0 - x, 0, x - s.bounds.x1), Math.max(s.bounds.y0 - z, 0, z - s.bounds.y1)) < d);
  const shacks = [];
  for (let tries = 0; tries < 20000 && shacks.length < 70; tries++) {
    const x = 200 + rand() * (MAP - 400), z = 200 + rand() * (coastAt(6000) - 900);
    if (P.forestField(x, z) < 0.85 || !far(x, z, 300)) continue;
    const r = P.roadInfo(x, z); if (r && r.d < 40) continue;
    if (shacks.some(([a, b]) => Math.hypot(a - x, b - z) < 600)) continue;
    shacks.push([x, z]);
    addBuilding(null, 'shack', x, z, Math.floor(rand() * 4));
  }
  for (let tries = 0; tries < 60000 && P.stands.length < 320; tries++) {
    const x = 100 + rand() * (MAP - 200), z = 100 + rand() * (coastAt(6000) - 600);
    const f = P.forestField(x, z);
    if (f < 0.55 || f > 0.8 || !far(x, z, 60)) continue;
    const r = P.roadInfo(x, z); if (r && r.d < 20) continue;
    if (P.stands.some((st) => Math.abs(st.x - x) < 150 && Math.abs(st.z - z) < 150)) continue;
    let best = 0, bestOpen = 2;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const o = P.forestField(x + Math.cos(a) * 16, z + Math.sin(a) * 16); if (o < bestOpen) { bestOpen = o; best = a; } }
    P.stands.push({ x, z, angle: best, height: 4.2 });
  }

  // ---- Wrecks along the roads (kept away from doors) ------------------------------
  for (const r of P.roads) for (let i = 0; i < r.pts.length - 1; i++) {
    if (rand() > 0.35) continue;
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
    const t = rand(), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    const ang = Math.atan2(bz - az, bx - ax);
    const off = (rand() - 0.5) * r.w * 0.6;
    P.cars.push({ x: x - Math.sin(ang) * off, y: z + Math.cos(ang) * off, angle: 90 - ang * 180 / Math.PI + (rand() - 0.5) * 30, variant: Math.floor(rand() * 7) });
  }
  for (const s of P.settlements) if (s.street) for (let i = 0; i < 2; i++) {
    const st = s.street; const t = rand();
    const x = st.x0 + (st.x1 - st.x0) * t, z = st.y0 + (st.y1 - st.y0) * t;
    P.cars.push({ x, y: z, angle: st.x0 === st.x1 ? 0 : 90, variant: Math.floor(rand() * 7) });
  }
  const doorsArr = [...P.doors.values()];
  P.cars = P.cars.filter((c) => !doorsArr.some((d) => Math.abs(d.tx - c.x) < 6 && Math.abs(d.ty - c.y) < 6 && Math.hypot(d.tx + 0.5 - c.x, d.ty + 0.5 - c.y) < 4.5));

  // ---- Coastal spawn points ------------------------------------------------------
  for (let i = 0; i < 24; i++) {
    const x = 600 + (i / 24) * (MAP - 1200) + rand() * 200;
    P.spawnPoints.push([x, coastAt(x) - 160 - rand() * 60]);
  }
  P.byName = byName;
  return P;
}

// ---- Settlement layouts -------------------------------------------------------------
const HOUSES = ['izba', 'cottage', 'brickHouse', 'dacha', 'farmhouse', 'barak', 'izba', 'cottage', 'brickHouse', 'dacha'];
function buildSettlement(P, s, rand, addBuilding, overlaps, onRoad) {
  // streets: a main street on the settlement's axis, towns get parallel and cross streets
  const streets = [];
  const len = s.kind === 'town' ? 420 : s.kind === 'village' ? 60 + s.size * 16 : 40 + s.size * 12;
  const main = s.axis === 'h' ? { x0: s.x - len / 2, y0: s.z, x1: s.x + len / 2, y1: s.z } : { x0: s.x, y0: s.z - len / 2, x1: s.x, y1: s.z + len / 2 };
  streets.push({ ...main, type: 'asphalt', w: s.kind === 'hamlet' ? 4 : 6 });
  s.street = main;
  if (s.kind === 'town') {
    for (const off of [-60, 60]) streets.push(s.axis === 'h' ? { x0: s.x - 160, y0: s.z + off, x1: s.x + 160, y1: s.z + off, type: 'gravel', w: 5 } : { x0: s.x + off, y0: s.z - 160, x1: s.x + off, y1: s.z + 160, type: 'gravel', w: 5 });
    for (const off of [-120, 0, 120]) streets.push(s.axis === 'h' ? { x0: s.x + off, y0: s.z - 100, x1: s.x + off, y1: s.z + 100, type: 'gravel', w: 5 } : { x0: s.x - 100, y0: s.z + off, x1: s.x + 100, y1: s.z + off, type: 'gravel', w: 5 });
  }
  // add the streets to the road network and its index
  for (const st of streets) {
    const road = { type: st.type, w: st.w, pts: [[st.x0, st.y0], [st.x1, st.y1]], street: true };
    P.roads.push(road);
    const seg = { ax: st.x0, az: st.y0, bx: st.x1, bz: st.y1, w: st.w, road, len: Math.hypot(st.x1 - st.x0, st.y1 - st.y0) };
    P.segs.push(seg);
    for (let gz = Math.floor((Math.min(st.y0, st.y1) - 40) / 128); gz <= Math.floor((Math.max(st.y0, st.y1) + 40) / 128); gz++)
      for (let gx = Math.floor((Math.min(st.x0, st.x1) - 40) / 128); gx <= Math.floor((Math.max(st.x0, st.x1) + 40) / 128); gx++) {
        const k = gz * 1000 + gx; if (!P.segGrid.has(k)) P.segGrid.set(k, []); P.segGrid.get(k).push(seg);
      }
  }
  let placed = 0;
  const special = s.kind === 'town' ? ['shop', 'policePost', 'kolkhozOffice', 'shop', 'garages', 'barak', 'barak'] : s.kind === 'village' ? ['shop', 'kolkhozOffice', 'garages'] : ['barn', 'shed'];
  for (const st of streets) {
    const vertical = st.x0 === st.x1;
    const a0 = vertical ? st.y0 : st.x0, a1 = vertical ? st.y1 : st.x1;
    const c = vertical ? st.x0 : st.y0;
    for (let side = -1; side <= 1; side += 2) {
      let pos = a0 + 6 + rand() * 8;
      while (pos < a1 - 12) {
        let name = HOUSES[Math.floor(rand() * HOUSES.length)];
        if (s.kind === 'hamlet') name = ['izba', 'farmhouse', 'dacha', 'barn', 'izba'][Math.floor(rand() * 5)];
        if (placed % 5 === 2 && special.length) name = special.shift();
        const rot = vertical ? (side < 0 ? 3 : 1) : (side < 0 ? 0 : 2);
        const rows = World.rotateRows(TEMPLATES[name].rows, rot);
        const bw = rows[0].length, bh = rows.length;
        const gap = Math.ceil(st.w / 2) + 3;
        let x, y;
        if (vertical) { x = side < 0 ? Math.floor(c) - gap - bw : Math.floor(c) + gap; y = Math.floor(pos); }
        else { y = side < 0 ? Math.floor(c) - gap - bh : Math.floor(c) + gap; x = Math.floor(pos); }
        const span = vertical ? bh : bw;
        if (!overlaps(s, x - 2, y - 2, x + bw + 2, y + bh + 2) && !onRoad(x - 1, y - 1, x + bw + 1, y + bh + 1)) {
          const wallPick = ['izba', 'dacha', 'farmhouse', 'cottage'].includes(name) ? [0, 0, 2, 1][Math.floor(rand() * 4)] : undefined;
          addBuilding(s, name, x, y, rot, { wall: wallPick });
          placed++;
          // fenced garden behind ordinary houses
          if (['izba', 'cottage', 'dacha', 'farmhouse', 'brickHouse'].includes(name) && rand() < 0.7) {
            const gd = 7;
            let gx, gy, gw, gh;
            if (vertical) { gw = gd; gh = span; gy = y; gx = side < 0 ? x - gd - 2 : x + bw + 2; }
            else { gw = span; gh = gd; gx = x; gy = side < 0 ? y - gd - 2 : y + bh + 2; }
            if (!overlaps(s, gx - 1, gy - 1, gx + gw + 1, gy + gh + 1) && !onRoad(gx - 1, gy - 1, gx + gw + 1, gy + gh + 1)) {
              P.groundOps.push({ x0: gx, y0: gy, x1: gx + gw, y1: gy + gh, g: 'garden' });
              const gate = vertical ? [gx + (side < 0 ? gw : -1), gy + 2] : [gx + 2, gy + (side < 0 ? gh : -1)];
              P.fences.push([gx - 1, gy - 1, gx + gw, gy - 1, [gate]], [gx - 1, gy + gh, gx + gw, gy + gh, [gate]], [gx - 1, gy - 1, gx - 1, gy + gh, [gate]], [gx + gw, gy - 1, gx + gw, gy + gh, [gate]]);
              s.rects.push([gx - 1, gy - 1, gx + gw + 1, gy + gh + 1]);
            }
          }
          if (rand() < 0.12) P.wells.push({ tx: Math.floor(vertical ? c + side * (gap - 1.5) : x - 2), ty: Math.floor(vertical ? y - 2 : c + side * (gap - 1.5)) });
        }
        pos += span + 5 + rand() * 9;
      }
    }
  }
}

// A planned base: barracks, HQ, mess hall, hangar, warehouses, medical tent,
// tent camp, motor pool, helipad, fuel tanks, containers and watchtowers.
function militaryBase(P, s, rand, addBuilding, W, H, small) {
  const x0 = Math.floor(s.x - W / 2), y0 = Math.floor(s.z - H / 2), x1 = x0 + W, y1 = y0 + H;
  const gate = y0 + Math.floor(H * 0.43);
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
  for (const [cx, cy, a] of [[x0 + 80, y0 + 70, 0], [x0 + 80, y0 + 76, 0], [x0 + 140, y0 + 100, 1], [x0 + 170, y0 + 75, 1], [x0 + 70, y0 + 100, 0]]) P.containers.push({ x: cx, z: cy, rot: a, color: ['#5a6a4a', '#7a3a2a', '#3a4a6a', '#6a6a60'][Math.floor(rand() * 4)] });
  tower(x0 + 3, y0 + 3, Math.PI * 0.25); tower(x1 - 4, y0 + 3, Math.PI * 0.75); tower(x1 - 4, y1 - 4, Math.PI * 1.25); tower(x0 + 3, y1 - 4, Math.PI * 1.75); tower(x0 + 10, gate - 14, Math.PI);
  s.rects.push([x0, y0, x1, y1]);
}

function airfield(P, s, rand, addBuilding) {
  const x0 = Math.floor(s.x - 800), z = Math.floor(s.z);
  P.groundOps.push({ x0: x0 - 30, y0: z - 70, x1: x0 + 1630, y1: z + 120, g: 'grass' });
  P.groundOps.push({ x0, y0: z - 22, x1: x0 + 1600, y1: z + 22, g: 'asphalt' });
  P.groundOps.push({ x0: x0 + 500, y0: z + 22, x1: x0 + 520, y1: z + 70, g: 'asphalt' });
  P.groundOps.push({ x0: x0 + 300, y0: z + 70, x1: x0 + 900, y1: z + 110, g: 'concrete' });
  for (let i = 0; i < 40; i++) P.decals.push({ type: 'dash', x: x0 + 20 + i * 40, y: z - 0.1, len: 18, angle: 0 });
  for (let i = 0; i < 4; i++) addBuilding(s, 'hangar', x0 + 320 + i * 60, z + 76, 2);
  addBuilding(s, 'hq', x0 + 580, z + 80, 2); addBuilding(s, 'barracks', x0 + 610, z + 82, 2);
  addBuilding(s, 'messHall', x0 + 640, z + 80, 2); addBuilding(s, 'warehouse', x0 + 670, z + 82, 2);
  for (let i = 0; i < 3; i++) addBuilding(s, 'tent', x0 + 700 + i * 10, z + 84, 2);
  P.stands.push({ x: x0 + 560, z: z + 60, angle: -Math.PI / 2, height: 6, tower: true });
  P.tanks.push({ x: x0 + 760, z: z + 90 }, { x: x0 + 760, z: z + 97 });
  for (let i = 0; i < 4; i++) P.containers.push({ x: x0 + 800 + i * 7, z: z + 95, rot: 1, color: ['#5a6a4a', '#7a3a2a', '#3a4a6a', '#6a6a60'][i] });
  P.cars.push({ x: x0 + 450, y: z + 90, angle: 0, variant: 6, military: true }, { x: x0 + 470, y: z + 90, angle: 0, variant: 6, military: true });
  s.rects.push([x0 - 30, z - 70, x0 + 1630, z + 120]);
}

function checkpoint(P, s, rand, addBuilding) {
  const MX = Math.floor(s.x) - 10, MY = Math.floor(s.z) - 8;
  P.groundOps.push({ x0: MX - 4, y0: MY - 20, x1: MX + 26, y1: MY - 5, g: 'gravel' });
  addBuilding(s, 'tent', MX, MY - 18); addBuilding(s, 'tent', MX + 9, MY - 18); addBuilding(s, 'tent', MX + 18, MY - 18);
  addBuilding(s, 'guardHut', MX + 2, MY - 9);
  P.fences.push([MX - 5, MY - 21, MX + 26, MY - 21, []], [MX - 5, MY - 21, MX - 5, MY - 4, []], [MX + 26, MY - 21, MX + 26, MY - 4, []], [MX - 5, MY - 4, MX + 26, MY - 4, [[MX + 8, MY - 4], [MX + 9, MY - 4], [MX + 10, MY - 4], [MX + 11, MY - 4]]]);
  P.sandbags.push({ x: s.x - 6, z: s.z - 5, len: 3, angle: 0 }, { x: s.x + 6, z: s.z + 5, len: 3, angle: 0 });
  P.stands.push({ x: MX + 24, z: MY - 7, angle: Math.PI, height: 4.6, tower: true });
  P.cars.push({ x: MX + 17, y: MY - 9, angle: 0, variant: 6, military: true });
  s.rects.push([MX - 6, MY - 22, MX + 28, MY - 3]);
}
