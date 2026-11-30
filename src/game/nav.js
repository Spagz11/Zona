// Collision against the tile grid, and A* pathfinding for tap-to-move.
// Positions here are in tiles (1 tile = 1 metre).

import { S } from '../world/tiles.js';

// Push a circle out of any solid tiles it overlaps
function resolve(world, p, r) {
  const minX = Math.floor(p.x - r), maxX = Math.floor(p.x + r);
  const minY = Math.floor(p.y - r), maxY = Math.floor(p.y + r);
  for (let ty = minY; ty <= maxY; ty++) for (let tx = minX; tx <= maxX; tx++) {
    if (!world.isSolid(tx, ty)) continue;
    const cx = Math.max(tx, Math.min(p.x, tx + 1));
    const cy = Math.max(ty, Math.min(p.y, ty + 1));
    const dx = p.x - cx, dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    if (d2 > 1e-9) {
      const d = Math.sqrt(d2);
      p.x += (dx / d) * (r - d);
      p.y += (dy / d) * (r - d);
    } else {
      // centre is inside the tile: push out along the shortest axis
      const left = p.x - tx, right = tx + 1 - p.x, up = p.y - ty, down = ty + 1 - p.y;
      const m = Math.min(left, right, up, down);
      if (m === left) p.x = tx - r; else if (m === right) p.x = tx + 1 + r;
      else if (m === up) p.y = ty - r; else p.y = ty + 1 + r;
    }
  }
}

export function moveCircleGrid(world, p, dx, dy, r) {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / (r * 0.5)));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    p.x += sx; resolve(world, p, r);
    p.y += sy; resolve(world, p, r);
  }
}

export function circleOverlapsTileGrid(p, r, tx, ty) {
  const cx = Math.max(tx, Math.min(p.x, tx + 1));
  const cy = Math.max(ty, Math.min(p.y, ty + 1));
  return (p.x - cx) ** 2 + (p.y - cy) ** 2 < r * r;
}

// Treat closed doors as walkable for planning: the player opens them on the way
function passable(world, x, y) {
  if (!world.inBounds(x, y)) return false;
  if (world.struct[world.idx(x, y)] === S.DOORWAY) return true;
  return !world.isSolid(x, y);
}

class MinHeap {
  constructor() { this.a = []; }
  push(n) { const a = this.a; a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

// Returns a list of waypoints (tile centres) or null
export function findPath(world, sx, sy, gx, gy, maxNodes = 12000) {
  sx = Math.floor(sx); sy = Math.floor(sy); gx = Math.floor(gx); gy = Math.floor(gy);
  if (!passable(world, gx, gy)) {
    // Aim for the nearest walkable tile to the target
    let best = null, bd = Infinity;
    for (let r = 1; r <= 3 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (passable(world, gx + i, gy + j)) { const d = i * i + j * j; if (d < bd) { bd = d; best = [gx + i, gy + j]; } }
    }
    if (!best) return null;
    [gx, gy] = best;
  }
  const W = world.width;
  const key = (x, y) => y * W + x;
  const g = new Map(), came = new Map(), closed = new Set();
  const h = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const open = new MinHeap();
  g.set(key(sx, sy), 0);
  open.push({ x: sx, y: sy, f: h(sx, sy) });
  let expanded = 0;
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (open.size) {
    const n = open.pop();
    const nk = key(n.x, n.y);
    if (closed.has(nk)) continue;
    if (n.x === gx && n.y === gy) {
      const path = [];
      let k = nk;
      while (k !== undefined) { path.push({ x: (k % W) + 0.5, y: Math.floor(k / W) + 0.5 }); k = came.get(k); }
      path.reverse();
      return smooth(world, path);
    }
    closed.add(nk);
    if (++expanded > maxNodes) return null;
    for (const [dx, dy, cost] of dirs) {
      const x = n.x + dx, y = n.y + dy;
      if (!passable(world, x, y)) continue;
      if (dx && dy && (!passable(world, n.x + dx, n.y) || !passable(world, n.x, n.y + dy))) continue;
      const k = key(x, y);
      if (closed.has(k)) continue;
      const isDoor = world.struct[world.idx(x, y)] === S.DOORWAY;
      const ng = g.get(nk) + cost + (isDoor ? 0.5 : 0);
      if (ng < (g.get(k) ?? Infinity)) {
        g.set(k, ng); came.set(k, nk);
        open.push({ x, y, f: ng + h(x, y) });
      }
    }
  }
  return null;
}

// Clear straight line for a body of radius r?
function lineClear(world, a, b, r = 0.32) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return true;
  const nx = -dy / len, ny = dx / len;
  const steps = Math.ceil(len / 0.2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + dx * t, y = a.y + dy * t;
    for (const o of [-r, 0, r]) {
      const px = Math.floor(x + nx * o), py = Math.floor(y + ny * o);
      if (!world.inBounds(px, py)) return false;
      // doorways must be passed through their centre line, so treat as blocked here
      if (world.struct[world.idx(px, py)] === S.DOORWAY) return false;
      if (world.isSolid(px, py)) return false;
    }
  }
  return true;
}

function smooth(world, path) {
  if (path.length <= 2) return path.slice(1);
  const out = [];
  let anchor = path[0];
  let i = 1;
  while (i < path.length) {
    let j = i;
    while (j + 1 < path.length && lineClear(world, anchor, path[j + 1])) j++;
    out.push(path[j]);
    anchor = path[j];
    i = j + 1;
  }
  return out;
}
