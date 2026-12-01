// Road network: roads are routed across the terrain on a 40 m grid. They avoid
// steep climbs and the sea, prefer to follow existing roads (so routes merge and
// form junctions instead of running side by side), and are smoothed into curves.

const MAP = 12800;

export const ROAD_CELL = 40;
const N = MAP / ROAD_CELL;
const WIDTH = { asphalt: 7, gravel: 5, dirt: 3 };
const RANKV = { town: 3, port: 3, base: 3, airfield: 3, village: 2, camp: 2, checkpoint: 2, hamlet: 1, farm: 0.5, radar: 0.5 };

// ---- small binary heap on (cost, index) ------------------------------------------------
class Heap {
  constructor() { this.k = []; this.v = []; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0; const n = k.length;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
  get size() { return this.k.length; }
}

function state(P, base) {
  if (P._rn) return P._rn;
  const H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = base((i + 0.5) * ROAD_CELL, (j + 0.5) * ROAD_CELL);
  P._rn = { H, road: new Uint8Array(N * N), g: new Float32Array(N * N), from: new Int32Array(N * N), seen: new Uint32Array(N * N), stamp: 0 };
  return P._rn;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// A* from cell a to cell b (or to any road cell when b < 0)
function astar(S, a, b, avoidRoads = false) {
  const { H, road, g, from, seen } = S;
  const stamp = ++S.stamp;
  const bx = b % N, by = Math.floor(b / N);
  const heap = new Heap();
  g[a] = 0; from[a] = -1; seen[a] = stamp;
  heap.push(0, a);
  let found = -1;
  while (heap.size) {
    const c = heap.pop();
    if (c === b || (b < 0 && road[c] && c !== a)) { found = c; break; }
    const cx = c % N, cy = Math.floor(c / N), gc = g[c];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 1 || ny < 1 || nx >= N - 1 || ny >= N - 1) continue;
      const n = ny * N + nx;
      const d = dx && dy ? ROAD_CELL * 1.414 : ROAD_CELL;
      const s = Math.abs(H[n] - H[c]) / d;
      let cost = d * (1 + 6 * s + 260 * s * s);
      if (H[n] < 1.2) cost += 4000;                 // the sea
      if (road[n] && !avoidRoads) cost *= 0.32;      // follow existing roads
      const ng = gc + cost;
      if (seen[n] === stamp && ng >= g[n]) continue;
      seen[n] = stamp; g[n] = ng; from[n] = c;
      const h = b >= 0 ? Math.hypot(nx - bx, ny - by) * ROAD_CELL * 0.45 : 0;
      heap.push(ng + h, n);
    }
  }
  if (found < 0) return null;
  const path = [];
  for (let c = found; c >= 0; c = from[c]) path.push(c);
  return path.reverse();
}

// Ramer–Douglas–Peucker simplification
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, az] = pts[i], [bx, bz] = pts[j];
    const L = Math.hypot(bx - ax, bz - az) || 1;
    let md = 0, mi = -1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((bx - ax) * (az - pts[k][1]) - (ax - pts[k][0]) * (bz - az)) / L; if (d > md) { md = d; mi = k; } }
    if (md > eps) { keep[mi] = 1; stack.push([i, mi], [mi, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}
// Chaikin corner cutting (keeps the end points)
function chaikin(pts, iters = 3) {
  for (let it = 0; it < iters; it++) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

function nearestOnRoads(P, x, z, maxD = 200) {
  let best = null, bd = maxD;
  for (const r of P.roads) {
    const pts = r.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      if (Math.min(ax, bx) - bd > x || Math.max(ax, bx) + bd < x || Math.min(az, bz) - bd > z || Math.max(az, bz) + bd < z) continue;
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < bd) { bd = d; best = [px, pz]; }
    }
  }
  return best;
}

function mark(S, pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d <= L; d += 10) {
      const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L;
      const c = Math.floor(z / ROAD_CELL) * N + Math.floor(x / ROAD_CELL);
      if (c >= 0 && c < N * N) S.road[c] = 1;
    }
  }
}

const cellOf = (x, z) => Math.max(0, Math.min(N - 1, Math.floor(z / ROAD_CELL))) * N + Math.max(0, Math.min(N - 1, Math.floor(x / ROAD_CELL)));
const centre = (c) => [(c % N + 0.5) * ROAD_CELL, (Math.floor(c / N) + 0.5) * ROAD_CELL];
const posOf = (s) => (s.gate ? s.gate : [s.x, s.z]);

// Route one connection and add only the new stretches as roads
function connect(P, S, ax, az, bx, bz, type, extra = {}, toRoad = false) {
  const path = astar(S, cellOf(ax, az), toRoad ? -1 : cellOf(bx, bz));
  if (!path) return;
  // split into runs that are not already road
  const runs = [];
  let cur = null;
  for (let i = 0; i < path.length; i++) {
    const c = path[i];
    const onRoad = S.road[c] && i > 0 && i < path.length - 1;
    if (!onRoad) {
      if (!cur) { cur = []; if (i > 0) cur.push({ c: path[i - 1], join: true }); }
      cur.push({ c });
    } else if (cur) { cur.push({ c, join: true }); runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  for (const run of runs) {
    if (run.length < 2) continue;
    let pts = run.map((p) => centre(p.c));
    // exact end points: the place itself, or a point on the road we join
    if (run[0].c === path[0]) pts[0] = [ax, az];
    else if (run[0].join) { const q = nearestOnRoads(P, ...pts[0]); if (q) pts[0] = q; }
    const last = run[run.length - 1];
    if (last.c === path[path.length - 1] && !toRoad) pts[pts.length - 1] = [bx, bz];
    else if (last.join || toRoad) { const q = nearestOnRoads(P, ...pts[pts.length - 1]); if (q) pts[pts.length - 1] = q; }
    pts = chaikin(simplify(pts, 14), 3);
    const road = { type, w: WIDTH[type], pts, ...extra };
    P.roads.push(road);
    mark(S, pts);
  }
}

export function routeRoads(P, base, byName, nodes, highways, rand, tracks) {
  const S = state(P, base);
  if (highways) {
    highways.forEach(([type, names], hi) => {
      for (let i = 0; i < names.length - 1; i++) {
        const [ax, az] = posOf(byName[names[i]]), [bx, bz] = posOf(byName[names[i + 1]]);
        connect(P, S, ax, az, bx, bz, type, { highway: hi + 1 });
      }
    });
  }
  if (nodes) {
    // relative neighbourhood graph: link two places unless a third is closer to both
    const edges = [];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const [ax, az] = posOf(a), [bx, bz] = posOf(b);
      const d = Math.hypot(bx - ax, bz - az);
      if (d > 3600) continue;
      let ok = true;
      for (const c of nodes) {
        if (c === a || c === b) continue;
        const [cx, cz] = posOf(c);
        if (Math.max(Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) < d * 0.95) { ok = false; break; }
      }
      if (!ok) continue;
      const rs = (RANKV[a.kind] || 1) + (RANKV[b.kind] || 1);
      edges.push({ a, b, d, type: rs >= 5 ? 'asphalt' : rs >= 3 ? 'gravel' : 'dirt' });
    }
    const order = { asphalt: 0, gravel: 1, dirt: 2 };
    edges.sort((e, f) => order[e.type] - order[f.type] || e.d - f.d);
    for (const e of edges) { const [ax, az] = posOf(e.a), [bx, bz] = posOf(e.b); connect(P, S, ax, az, bx, bz, e.type); }
  }
  if (tracks) for (const s of tracks) { const [x, z] = posOf(s); connect(P, S, x, z, 0, 0, s.kind === 'farm' ? 'gravel' : 'dirt', {}, true); }
}
