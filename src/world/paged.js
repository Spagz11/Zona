// The streamed world. The 12.8 km map is split into 256 m pages; only pages
// near the player exist in memory. Each page is generated from the master plan
// in small slices spread over several frames, so walking never stutters.
//
// Game code reads tiles exactly as before (world.ground[k], world.struct[k]...)
// through lightweight views that look up the right page.

import { World } from './world.js';
import { G, S, NATURAL, FURN_INDEX, FURN_CODES, FURNITURE } from './tiles.js';
import { TEMPLATES } from './templates.js';
import { MAP, PAGE, PAGES, coastAt } from './plan.js';
import { hash2 } from '../rng.js';
import { propRects } from '../render3d/props2.js';

const LAYERS = [['ground', Uint8Array, G.FOREST], ['struct', Uint8Array, 0], ['wallStyle', Uint8Array, 0], ['furn', Uint8Array, 0], ['building', Int16Array, 0],
  ['blocked', Uint8Array, 1], ['winState', Uint8Array, 0], ['furnState', Uint8Array, 0], ['rectOwner', Int16Array, 0]];
const HS = 2;                    // height / forest sample spacing (m)
const HN = PAGE / HS + 1;        // samples per page side
const GROUND = { grass: G.GRASS, gravel: G.GRAVEL, concrete: G.CONCRETE, asphalt: G.ASPHALT, garden: G.GARDEN, dirt: G.DIRT };
const RANK = { [G.DIRT]: 1, [G.GRAVEL]: 2, [G.ASPHALT]: 3 };

function view(world, key, def) {
  return new Proxy({}, {
    get(_, p) {
      if (typeof p !== 'string') return undefined;
      const k = +p;
      if (k !== k) return undefined;
      const pg = world.pageAt(k);
      return pg ? pg[key][world._l] : def;
    },
    set(_, p, v) {
      const pg = world.pageAt(+p);
      if (pg) pg[key][world._l] = v;
      return true;
    },
  });
}

export class PagedWorld extends World {
  constructor(plan) {
    super(0, 0);
    this.plan = plan;
    this.width = this.height = MAP;
    this.pages = new Map();
    for (const [key, , def] of LAYERS) this[key] = view(this, key, def);
    this.rects = new Map();
    this.buildings = plan.buildings;
    this.doors = plan.doors;
    this.stands = plan.stands;
    this.cars = plan.cars;
    this.settlements = plan.settlements;
    this.spawnPoints = plan.spawnPoints;
    this.items = [];
    this.wires = []; this.props = []; this.tvs = []; this.decals = [];
    this.forestField = (x, z) => this.ffAt(x, z);
    this.queue = [];
    this.waterLevel = 0;
    // which buildings / props touch each page
    this.byPage = new Map();
    const reg = (x0, y0, x1, y1, kind, o) => {
      for (let py = Math.floor(y0 / PAGE); py <= Math.floor(y1 / PAGE); py++) for (let px = Math.floor(x0 / PAGE); px <= Math.floor(x1 / PAGE); px++) {
        if (px < 0 || py < 0 || px >= PAGES || py >= PAGES) continue;
        const k = py * PAGES + px;
        if (!this.byPage.has(k)) this.byPage.set(k, { buildings: [], fences: [], ops: [], cars: [], stands: [], misc: [] });
        this.byPage.get(k)[kind].push(o);
      }
    };
    for (const b of plan.buildings) reg(b.x - 4, b.y - 4, b.x + b.w + 4, b.y + b.h + 4, 'buildings', b);
    for (const f of plan.fences) reg(Math.min(f[0], f[2]), Math.min(f[1], f[3]), Math.max(f[0], f[2]), Math.max(f[1], f[3]), 'fences', f);
    plan.groundOps.forEach((o, i) => { o.order = i; reg(o.x0, o.y0, o.x1, o.y1, 'ops', o); });
    for (const c of plan.cars) reg(c.x - 4, c.y - 4, c.x + 4, c.y + 4, 'cars', c);
    for (const s of plan.stands) reg(s.x - 2, s.z - 2, s.x + 2, s.z + 2, 'stands', s);
    for (const [kind, list] of [['sandbag', plan.sandbags], ['barrier', plan.barriers], ['container', plan.containers], ['tank', plan.tanks], ['flag', plan.flags], ['well', plan.wells], ['prop', plan.props || []]]) {
      for (const o of list) { const x = o.x ?? o.tx, z = o.z ?? o.ty; reg(x - 4, z - 4, x + 4, z + 4, 'misc', { kind, o }); }
    }
  }

  // ---- tile access ------------------------------------------------------------------
  pageAt(k) {
    const y = Math.floor(k / MAP), x = k - y * MAP;
    if (x < 0 || y < 0 || x >= MAP || y >= MAP) return null;
    const pg = this.pages.get((y >> 8) * PAGES + (x >> 8));
    if (!pg) return null;
    this._l = ((y & 255) << 8) | (x & 255);
    return pg;
  }
  pageXY(x, y) { return this.pages.get((y >> 8) * PAGES + (x >> 8)); }
  ready(x, y) { const p = this.pageXY(Math.floor(x), Math.floor(y)); return !!(p && p.ready); }

  // heights from the page cache (2 m samples), or the plan where nothing is loaded
  heightAt(x, z) {
    x = Math.max(0, Math.min(MAP - 0.01, x)); z = Math.max(0, Math.min(MAP - 0.01, z));
    const pg = this.pageXY(Math.floor(x), Math.floor(z));
    if (!pg || !pg.h) return this.plan.height(x, z);
    return sample(pg.h, (x - pg.x0) / HS, (z - pg.y0) / HS);
  }
  ffAt(x, z) {
    const pg = this.pageXY(Math.floor(Math.max(0, Math.min(MAP - 1, x))), Math.floor(Math.max(0, Math.min(MAP - 1, z))));
    if (!pg || !pg.ff) return this.plan.forestField(x, z);
    return sample(pg.ff, Math.max(0, Math.min(HN - 1.001, (x - pg.x0) / HS)), Math.max(0, Math.min(HN - 1.001, (z - pg.y0) / HS)));
  }

  // ---- streaming ----------------------------------------------------------------------
  // keep pages within `radius` (m) of (x, z); generate within a time budget (ms)
  update(x, z, radius, budgetMs, onReady) {
    const pr = Math.ceil(radius / PAGE);
    const cx = Math.floor(x / PAGE), cz = Math.floor(z / PAGE);
    // queue missing pages nearest first
    const want = [];
    for (let py = cz - pr; py <= cz + pr; py++) for (let px = cx - pr; px <= cx + pr; px++) {
      if (px < 0 || py < 0 || px >= PAGES || py >= PAGES) continue;
      const d = Math.hypot((px + 0.5) * PAGE - x, (py + 0.5) * PAGE - z);
      if (d > radius + PAGE * 0.71) continue;
      const k = py * PAGES + px;
      if (!this.pages.has(k)) want.push([d, px, py, k]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, px, py, k] of want) {
      const pg = this.newPage(px, py);
      this.pages.set(k, pg);
      this.queue.push(pg);
    }
    // drop far pages
    for (const [k, pg] of this.pages) {
      const d = Math.hypot((pg.px + 0.5) * PAGE - x, (pg.py + 0.5) * PAGE - z);
      if (d > radius + PAGE * 2) this.dropPage(k, pg);
    }
    // work on the queue
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const pg = this.queue[0];
      if (pg.dropped) { this.queue.shift(); continue; }
      const r = pg.gen.next();
      if (r.done) { this.queue.shift(); pg.ready = true; if (onReady) onReady(pg); }
    }
  }

  // generate everything around a point right now (start of game, teleports)
  loadNow(x, z, radius, onReady) {
    this.update(x, z, radius, 0, onReady);
    while (this.queue.length) this.update(x, z, radius, 1e9, onReady);
  }

  newPage(px, py) {
    const pg = { px, py, x0: px * PAGE, y0: py * PAGE, ready: false, rectKeys: [], trees: [], rocks: [], logs: [], stumps: [], props3d: [], decals: [], tvs: [] };
    for (const [key, T, def] of LAYERS) { pg[key] = new T(PAGE * PAGE); if (def) pg[key].fill(def); }
    pg.blocked.fill(0);
    pg.gen = generatePage(this, pg);
    return pg;
  }

  dropPage(k, pg) {
    pg.dropped = true;
    for (const key of pg.rectKeys) this.rects.delete(key);
    this.pages.delete(k);
  }

  addRect(pg, x0, y0, x1, y1, extra) {
    const r = { x0, y0, x1, y1, ...extra };
    for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++) {
      if (tx < pg.x0 || ty < pg.y0 || tx >= pg.x0 + PAGE || ty >= pg.y0 + PAGE) continue;
      const k = ty * MAP + tx;
      if (!this.rects.has(k)) { this.rects.set(k, []); pg.rectKeys.push(k); }
      this.rects.get(k).push(r);
    }
    return r;
  }

  buildingFloorY(b) {
    if (b.floorY !== undefined) return b.floorY;
    let m = -Infinity;
    for (const [x, z] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]]) m = Math.max(m, this.plan.height(x, z));
    b.floorY = m + 0.18;
    return b.floorY;
  }
}

function sample(arr, gx, gy) {
  const ix = Math.min(HN - 2, Math.floor(gx)), iy = Math.min(HN - 2, Math.floor(gy)), fx = gx - ix, fy = gy - iy;
  const a = arr[iy * HN + ix], b = arr[iy * HN + ix + 1], c = arr[(iy + 1) * HN + ix], d = arr[(iy + 1) * HN + ix + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// ---- Page generation (a generator: each yield is a short slice of work) ---------------
function* generatePage(w, pg) {
  const P = w.plan;
  const { x0, y0 } = pg;
  const L = (x, y) => (y - y0) * PAGE + (x - x0);
  const inPage = (x, y) => x >= x0 && y >= y0 && x < x0 + PAGE && y < y0 + PAGE;
  const reg = w.byPage.get(pg.py * PAGES + pg.px) || { buildings: [], fences: [], ops: [], cars: [], stands: [], misc: [] };

  // 1. heights and forest density on a 2 m grid
  const h = new Float32Array(HN * HN), ff = new Float32Array(HN * HN);
  for (let j = 0; j < HN; j++) {
    for (let i = 0; i < HN; i++) {
      const x = x0 + i * HS, z = y0 + j * HS;
      h[j * HN + i] = P.height(x, z);
      ff[j * HN + i] = P.forestField(x, z);
    }
    if (j % 16 === 15) yield;
  }
  // buildings sit on flat ground: flatten under footprints
  for (const b of reg.buildings) {
    const fy = w.buildingFloorY(b) - 0.18;
    for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
      const x = x0 + i * HS, z = y0 + j * HS;
      const d = Math.hypot(Math.max(b.x - 2 - x, 0, x - (b.x + b.w + 2)), Math.max(b.y - 2 - z, 0, z - (b.y + b.h + 2)));
      if (d < 6) h[j * HN + i] += (fy - h[j * HN + i]) * (1 - d / 6);
    }
  }
  pg.h = h; pg.ff = ff;
  yield;

  // 2. natural ground: forest, meadow, beach, sea
  const coastNear = Math.abs(coastAt(x0 + 128) - (y0 + 128)) < 700;
  for (let y = y0; y < y0 + PAGE; y++) {
    for (let x = x0; x < x0 + PAGE; x++) {
      const gx = (x + 0.5 - x0) / HS, gy = (y + 0.5 - y0) / HS;
      let g = sample(ff, gx, gy) >= 0.5 ? G.FOREST : G.GRASS;
      if (coastNear) {
        const hh = sample(h, gx, gy);
        if (hh < -0.6) g = G.WATER; else if (hh < 1.6 && y > coastAt(x) - 260) g = G.SAND;
      }
      pg.ground[L(x, y)] = g;
    }
    if ((y - y0) % 64 === 63) yield;
  }

  // 3. roads (never downgrade asphalt to gravel at junctions)
  const segs = new Set();
  for (let gz = Math.floor(y0 / 128); gz <= Math.floor((y0 + PAGE) / 128); gz++) for (let gx = Math.floor(x0 / 128); gx <= Math.floor((x0 + PAGE) / 128); gx++) for (const s of P.segGrid.get(gz * 1000 + gx) || []) segs.add(s);
  for (const s of segs) {
    const type = GROUND[s.road.type];
    const half = s.w / 2, sh = s.road.type === 'asphalt' ? 1.4 : 0;
    const bx0 = Math.max(x0, Math.floor(Math.min(s.ax, s.bx) - half - 2)), bx1 = Math.min(x0 + PAGE - 1, Math.ceil(Math.max(s.ax, s.bx) + half + 2));
    const by0 = Math.max(y0, Math.floor(Math.min(s.az, s.bz) - half - 2)), by1 = Math.min(y0 + PAGE - 1, Math.ceil(Math.max(s.az, s.bz) + half + 2));
    const dx = s.bx - s.ax, dz = s.bz - s.az, len2 = s.len * s.len;
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
      const t = Math.max(0, Math.min(1, ((x + 0.5 - s.ax) * dx + (y + 0.5 - s.az) * dz) / len2));
      const d = Math.hypot(x + 0.5 - s.ax - dx * t, y + 0.5 - s.az - dz * t);
      const k = L(x, y), cur = pg.ground[k];
      if (d <= half) { if ((RANK[cur] || 0) < RANK[type]) pg.ground[k] = type; }
      else if (d <= half + sh && !(RANK[cur] >= 2)) pg.ground[k] = G.GRAVEL;
    }
    // centre-line paint on asphalt roads, every 3 m (not at junctions)
    if (s.road.type === 'asphalt' && !s.road.street) {
      const ang = Math.atan2(dz, dx);
      for (let d = 0; d < s.len; d += 3) {
        const px = s.ax + dx * (d / s.len), pz = s.az + dz * (d / s.len);
        if (!inPage(Math.floor(px), Math.floor(pz))) continue;
        const ri = P.roadInfo(px + Math.cos(ang + Math.PI / 2) * 6, pz + Math.sin(ang + Math.PI / 2) * 6);
        if (ri && ri.seg !== s && ri.d < 5) continue;
        pg.decals.push({ type: 'dash', x: px, y: pz, len: 1.4, angle: ang });
      }
    }
    yield;
  }
  for (const d of P.decals) if (inPage(Math.floor(d.x), Math.floor(d.y))) pg.decals.push(d);

  // 4. planned ground areas (bases, gardens, airfield)
  for (const o of reg.ops.sort((a, b) => a.order - b.order)) {
    const g = GROUND[o.g];
    for (let y = Math.max(y0, o.y0); y < Math.min(y0 + PAGE, o.y1); y++) for (let x = Math.max(x0, o.x0); x < Math.min(x0 + PAGE, o.x1); x++) {
      if (o.g === 'grass' && RANK[pg.ground[L(x, y)]] === 3) continue;
      pg.ground[L(x, y)] = g;
    }
  }
  yield;

  // 5. buildings (only the part inside this page)
  for (const b of reg.buildings) {
    const t = TEMPLATES[b.name];
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
      const x = b.x + i, y = b.y + j;
      if (!inPage(x, y)) continue;
      const c = b.rows[j][i];
      const k = L(x, y);
      pg.rectOwner[k] = b.id + 1;
      if (c === ' ') continue;
      // floor type from the nearest floor tile
      let fl = t.floor;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const cc = b.rows[j + dy]?.[i + dx]; if (cc === ',') { fl = t.floor2; break; } if (cc === '.') break; }
      pg.ground[k] = c === ',' ? t.floor2 : fl;
      pg.wallStyle[k] = b.wall;
      pg.struct[k] = 0; pg.furn[k] = 0; pg.blocked[k] = 0;
      if (c === 'W') pg.struct[k] = S.WALL;
      else if (c === 'G') {
        pg.struct[k] = S.WINDOW;
        const r = hash2(x, y, b.seed);
        pg.winState[k] = r < 0.1 ? 3 : r < 0.42 ? 2 : 1;
      } else if (c === 'D') { pg.struct[k] = S.DOORWAY; pg.building[k] = b.id + 1; }
      else {
        pg.building[k] = b.id + 1;
        if (c !== '.' && c !== ',') {
          pg.furn[k] = FURN_INDEX[c];
          const grp = FURNITURE[c].group;
          const r = hash2(b.id, grp.length * 31 + grp.charCodeAt(0), 9);
          let st = r < 0.45 ? 1 : 0;
          if (c === 'v') st = r < 0.35 ? 2 : r < 0.6 ? 1 : 0;
          pg.furnState[k] = st;
          if (c === 'v' && st === 2) pg.tvs.push({ x: x + 0.5, y: y + 0.5 });
        }
      }
    }
    // a little junk outside (once, from the page holding the top-left corner)
    if (inPage(b.x, b.y)) for (let i = 0; i < 3; i++) {
      const r = hash2(b.id, i, 4);
      const side = Math.floor(r * 4);
      const x = side === 1 ? b.x + b.w + 1 : side === 3 ? b.x - 1.2 : b.x + hash2(b.id, i, 5) * b.w;
      const y = side === 0 ? b.y - 1.2 : side === 2 ? b.y + b.h + 1 : b.y + hash2(b.id, i, 6) * b.h;
      pg.props3d.push({ type: ['trashbag', 'tire', 'planks', 'firewood', 'box', 'trashbag'][Math.floor(hash2(b.id, i, 7) * 6)], x, y, r: hash2(b.id, i, 8) });
    }
  }
  yield;

  // 6. fences
  for (const [ax, ay, bx, by, gaps] of reg.fences) {
    const dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
    let x = ax, y = ay;
    for (;;) {
      if (inPage(x, y) && !gaps.some(([gx, gy]) => gx === x && gy === y) && !pg.struct[L(x, y)]) pg.struct[L(x, y)] = S.FENCE;
      if (x === bx && y === by) break;
      x += dx; y += dy;
    }
  }

  // 7. cars, props, stands
  // a rotated box as a chain of small squares along its long axis (collision is axis-aligned)
  const oriented = (cx, cz, ux, uz, halfLen, halfW, extra) => {
    if (Math.abs(ux) > 0.97 || Math.abs(uz) > 0.97) {
      const ex = Math.abs(ux) > 0.97 ? halfLen : halfW, ez = Math.abs(ux) > 0.97 ? halfW : halfLen;
      w.addRect(pg, cx - ex, cz - ez, cx + ex, cz + ez, extra);
      return;
    }
    const n = Math.max(1, Math.ceil(halfLen / halfW));
    for (let i = -n; i <= n; i++) {
      const t = (i / n) * (halfLen - halfW * 0.7), x = cx + ux * t, z = cz + uz * t, r = halfW * 0.92;
      w.addRect(pg, x - r, z - r, x + r, z + r, extra);
    }
  };
  for (const c of reg.cars) {
    // the car model's long axis (local Z) after rotation.y = -angle
    const th = c.angle * Math.PI / 180, ux = -Math.sin(th), uz = Math.cos(th);
    oriented(c.x, c.y, ux, uz, c.van ? 2.25 : c.military ? 2.95 : 2.2, c.van ? 1.0 : c.military ? 1.15 : 0.85, { car: c, h: c.van ? 2.2 : c.military ? 3 : 1.6 });
  }
  for (const s of reg.stands) {
    s.groundY = w.heightAt(s.x, s.z);
    // legs, rotated like the model (rotation.y = -angle)
    const ca = Math.cos(-s.angle), sa = Math.sin(-s.angle);
    for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const x = s.x + lx * ca + lz * sa, z = s.z - lx * sa + lz * ca;
      w.addRect(pg, x - 0.09, z - 0.09, x + 0.09, z + 0.09, { h: s.height + 2.6 });
    }
  }
  for (const { kind, o } of reg.misc) {
    if (kind === 'sandbag') oriented(o.x, o.z, Math.cos(o.angle), Math.sin(o.angle), o.len / 2, 0.38, { vault: true, h: 0.8 });
    else if (kind === 'barrier') oriented(o.x, o.z, Math.cos(o.angle), -Math.sin(o.angle), 1, 0.32, { vault: true, h: 0.9 });
    else if (kind === 'container') { if (o.rot) w.addRect(pg, o.x - 1.25, o.z - 3.05, o.x + 1.25, o.z + 3.05, { h: 2.6 }); else w.addRect(pg, o.x - 3.05, o.z - 1.25, o.x + 3.05, o.z + 1.25, { h: 2.6 }); }
    else if (kind === 'tank') w.addRect(pg, o.x - 3, o.z - 1.3, o.x + 3, o.z + 1.3, { h: 2.6 });
    else if (kind === 'prop') for (const [a, b, c, d, h] of propRects(o)) w.addRect(pg, a, b, c, d, { h });
    else if (kind === 'well') w.addRect(pg, o.tx + 0.5 - 0.72, o.ty + 0.5 - 0.72, o.tx + 0.5 + 0.72, o.ty + 0.5 + 0.72, { h: 2.4 });
  }
  yield;

  // 8. trees, rocks, logs, stumps
  const near = new Uint8Array(PAGE * PAGE);
  for (const b of reg.buildings) for (let y = b.y - 3; y < b.y + b.h + 3; y++) for (let x = b.x - 3; x < b.x + b.w + 3; x++) if (inPage(x, y)) near[L(x, y)] = 1;
  const free = (x, y) => {
    if (!inPage(x, y)) return false;
    const k = L(x, y);
    return NATURAL.has(pg.ground[k]) && !pg.struct[k] && !pg.building[k] && !pg.blocked[k] && !near[k] && !w.rects.has(y * MAP + x);
  };
  const seed = P.seed;
  for (let yy = y0; yy < y0 + PAGE; yy += 3) {
    for (let xx = x0; xx < x0 + PAGE; xx += 3) {
      const f = sample(ff, (xx + 1.5 - x0) / HS, (yy + 1.5 - y0) / HS);
      const dense = f > 0.5;
      const density = dense ? 0.5 + f * 0.3 : f > 0.2 ? 0.1 : 0.01;
      if (hash2(xx, yy, seed + 1) > density) continue;
      const x = xx + Math.floor(hash2(xx, yy, seed + 2) * 3), y = yy + Math.floor(hash2(xx, yy, seed + 3) * 3);
      if (!free(x, y) || !free(x + 1, y) || !free(x - 1, y) || !free(x, y + 1) || !free(x, y - 1)) continue;
      let ok = true;
      for (const s of reg.stands) { const d = Math.hypot(x - s.x, y - s.z); if (d < 4.5 || (d < 40 && !s.tower && ((x - s.x) * Math.cos(s.angle) + (y - s.z) * Math.sin(s.angle)) / d > 0.85)) { ok = false; break; } }
      if (!ok) continue;
      const zone = hash2(Math.floor(x / 60), Math.floor(y / 60), seed + 31);
      const hgt = sample(h, (x - x0) / HS, (y - y0) / HS);
      const p = hash2(x, y, seed + 4);
      let kind;
      if (!dense) kind = p < 0.45 ? 'oak' : p < 0.8 ? 'birch' : 'spruce';
      else if (zone > 0.65) kind = p < 0.75 ? 'birch' : 'spruce';
      else if (hgt > 45) kind = p < 0.65 ? 'pine' : 'spruce';
      else kind = p < 0.7 ? 'spruce' : p < 0.85 ? 'pine' : 'birch';
      const scale = 0.75 + hash2(x, y, seed + 8) * 0.6;
      const tx = x + 0.3 + hash2(x, y, 6) * 0.4, tz = y + 0.3 + hash2(x, y, 7) * 0.4;
      pg.trees.push({ kind, x: tx, z: tz, scale, rot: hash2(x, y, 9) * 6.283, v: Math.floor(hash2(x, y, 10) * 3) });
      // slim trunks so walking through the woods is possible
      // trunk radius at chest height, matching the model
      const tr = ({ oak: 0.36, birch: 0.13, pine: 0.22, spruce: 0.2 }[kind]) * scale;
      w.addRect(pg, tx - tr, tz - tr, tx + tr, tz + tr, { h: (kind === 'oak' ? 8 : 12) * scale + 1, tree: true });
    }
    if ((yy - y0) % 48 === 45) yield;
  }
  for (let y = y0; y < y0 + PAGE; y++) for (let x = x0; x < x0 + PAGE; x++) {
    const r = hash2(x, y, seed + 600);
    if (r > 0.016) continue;
    if (!free(x, y)) continue;
    const forest = pg.ground[L(x, y)] === G.FOREST;
    if (r < (forest ? 0.006 : 0.002)) {
      const s = 0.5 + hash2(x, y, 601) * 1.4;
      pg.rocks.push({ x: x + 0.5, z: y + 0.5, s, rot: hash2(x, y, 602) * 6.28 });
      if (s > 0.6) w.addRect(pg, x + 0.5 - s * 0.5, y + 0.5 - s * 0.5, x + 0.5 + s * 0.5, y + 0.5 + s * 0.5, { h: s * 0.8 });
    } else if (forest && r < 0.011) pg.logs.push({ x: x + 0.5, z: y + 0.5, angle: hash2(x, y, 603) * Math.PI, len: 3 + hash2(x, y, 604) * 4, r: 0.18 + hash2(x, y, 605) * 0.15 });
    else if (forest) { const sr = 0.2 + hash2(x, y, 606) * 0.15; pg.stumps.push({ x: x + 0.5, z: y + 0.5, r: sr }); w.addRect(pg, x + 0.5 - sr, y + 0.5 - sr, x + 0.5 + sr, y + 0.5 + sr, { h: 0.5 }); }
  }
}

export { HS, HN };
