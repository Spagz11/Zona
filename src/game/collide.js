// Collision for the first-person player: a circle on the ground plane against
// rectangles (wall beams, furniture, tree trunks, posts, cars...).

import { S, G, FURNITURE, FURN_CODES } from '../world/tiles.js';

const T = 0.22, A = 0.5 - T / 2 - 0.02, B = 0.5 + T / 2 + 0.02;

function beams(conn) {
  const out = [[A, A, B, B]];
  if (conn & 1) out.push([A, 0, B, A]);
  if (conn & 4) out.push([A, B, B, 1]);
  if (conn & 8) out.push([0, A, A, B]);
  if (conn & 2) out.push([B, A, 1, B]);
  return out;
}

// Rectangles (in world metres) that block movement in tile (tx, ty)
export function rectsAt(w, tx, ty, out) {
  if (!w.inBounds(tx, ty)) { out.push([tx, ty, tx + 1, ty + 1]); return; }
  const k = w.idx(tx, ty);
  const s = w.struct[k];
  if (s === S.WALL || s === S.WINDOW) for (const r of beams(w.wallConn(tx, ty))) out.push([tx + r[0], ty + r[1], tx + r[2], ty + r[3]]);
  else if (s === S.DOORWAY) {
    const d = w.doors.get(k);
    // door posts at the ends never block; a closed door blocks along its line
    if (d && !d.open) {
      if (d.horizontal) out.push([tx, ty + A, tx + 1, ty + B]);
      else out.push([tx + A, ty, tx + B, ty + 1]);
    }
  } else if (s === S.FENCE) {
    const conn = w.fenceConn(tx, ty);
    out.push([tx + 0.42, ty + 0.42, tx + 0.58, ty + 0.58]);
    if (conn & 2) out.push([tx + 0.5, ty + 0.45, tx + 1, ty + 0.55]);
    if (conn & 8) out.push([tx, ty + 0.45, tx + 0.5, ty + 0.55]);
    if (conn & 4) out.push([tx + 0.45, ty + 0.5, tx + 0.55, ty + 1]);
    if (conn & 1) out.push([tx + 0.45, ty, tx + 0.55, ty + 0.5]);
  }
  if (w.blocked[k]) out.push([tx, ty, tx + 1, ty + 1]);
  if (w.ground[k] === G.WATER) out.push([tx, ty, tx + 1, ty + 1]);
  const f = w.furn[k];
  if (f) {
    const ch = FURN_CODES[f - 1];
    if (FURNITURE[ch].solid) {
      const j = w.furnJoins(tx, ty);
      const i = 0.08;
      out.push([tx + (j & 8 ? 0 : i), ty + (j & 1 ? 0 : i), tx + 1 - (j & 2 ? 0 : i), ty + 1 - (j & 4 ? 0 : i)]);
    }
  }
  const extra = w.rects && w.rects.get(k);
  if (extra) for (const r of extra) out.push([r.x0, r.y0, r.x1, r.y1]);
}

const tmp = [];
function resolve(w, p, r) {
  tmp.length = 0;
  for (let ty = Math.floor(p.y - r); ty <= Math.floor(p.y + r); ty++) for (let tx = Math.floor(p.x - r); tx <= Math.floor(p.x + r); tx++) rectsAt(w, tx, ty, tmp);
  for (const [x0, y0, x1, y1] of tmp) {
    const cx = Math.max(x0, Math.min(p.x, x1)), cy = Math.max(y0, Math.min(p.y, y1));
    const dx = p.x - cx, dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); p.x += (dx / d) * (r - d); p.y += (dy / d) * (r - d); }
    else {
      const l = p.x - x0, rr = x1 - p.x, u = p.y - y0, dn = y1 - p.y, m = Math.min(l, rr, u, dn);
      if (m === l) p.x = x0 - r; else if (m === rr) p.x = x1 + r; else if (m === u) p.y = y0 - r; else p.y = y1 + r;
    }
  }
}

export function moveCircle(w, p, dx, dy, r) {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / (r * 0.4)));
  for (let i = 0; i < steps; i++) {
    p.x += dx / steps; resolve(w, p, r);
    p.y += dy / steps; resolve(w, p, r);
  }
}

export function circleHitsRects(w, p, r) {
  tmp.length = 0;
  for (let ty = Math.floor(p.y - r); ty <= Math.floor(p.y + r); ty++) for (let tx = Math.floor(p.x - r); tx <= Math.floor(p.x + r); tx++) rectsAt(w, tx, ty, tmp);
  return tmp.some(([x0, y0, x1, y1]) => {
    const cx = Math.max(x0, Math.min(p.x, x1)), cy = Math.max(y0, Math.min(p.y, y1));
    return (p.x - cx) ** 2 + (p.y - cy) ** 2 < r * r;
  });
}
