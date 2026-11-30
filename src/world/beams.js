// Wall geometry shared by rendering and collision. Walls on the outside edge
// of a building sit flush with the building's footprint; inner walls are
// centred on their tile.

export const WALL_T = 0.22;
const C0 = 0.5 - WALL_T / 2, C1 = 0.5 + WALL_T / 2;

export function buildingOf(w, tx, ty) {
  if (!w.rectOwner || !w.inBounds(tx, ty)) return null;
  const id = w.rectOwner[w.idx(tx, ty)] - 1;
  return id >= 0 ? w.buildings[id] : null;
}

// The wall's core, in tile-local coordinates
export function beamSpan(w, tx, ty, pad = 0) {
  let x0 = C0, x1 = C1, z0 = C0, z1 = C1;
  const b = buildingOf(w, tx, ty);
  if (b) {
    if (tx === b.x) { x0 = 0; x1 = WALL_T; } else if (tx === b.x + b.w - 1) { x0 = 1 - WALL_T; x1 = 1; }
    if (ty === b.y) { z0 = 0; z1 = WALL_T; } else if (ty === b.y + b.h - 1) { z0 = 1 - WALL_T; z1 = 1; }
  }
  return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
}

// Core plus arms toward connected neighbours (conn: N=1 E=2 S=4 W=8)
export function beamBoxes(span, conn) {
  const { x0, x1, z0, z1 } = span;
  const out = [[x0, z0, x1, z1]];
  if (conn & 1) out.push([x0, 0, x1, z0]);
  if (conn & 4) out.push([x0, z1, x1, 1]);
  if (conn & 8) out.push([0, z0, x0, z1]);
  if (conn & 2) out.push([x1, z0, 1, z1]);
  return out;
}

export function markBuildingRects(w) {
  w.rectOwner = new Int16Array(w.width * w.height);
  for (const b of w.buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (w.inBounds(x, y)) w.rectOwner[w.idx(x, y)] = b.id + 1;
}
