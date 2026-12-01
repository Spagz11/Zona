// The World holds every tile layer plus the objects placed on top of them.
// It knows nothing about rendering; the renderer and game logic read from it.

import { G, S, FURNITURE, FURN_CODES, FURN_INDEX } from './tiles.js';
import { TEMPLATES } from './templates.js';

export class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    const n = width * height;
    this.ground = new Uint8Array(n);       // G.*
    this.struct = new Uint8Array(n);       // S.*
    this.wallStyle = new Uint8Array(n);    // WS.*
    this.furn = new Uint8Array(n);         // FURN_INDEX (0 = none)
    this.building = new Int16Array(n);     // building id + 1 for interior tiles (0 = outside)
    this.blocked = new Uint8Array(n);      // trees, cars, props
    this.winState = new Uint8Array(n);     // windows: 1 intact, 2 broken, 3 boarded
    this.furnState = new Uint8Array(n);    // 0 normal, 1 damaged/disturbed, 2 TV switched on
    this.tvs = [];                         // TVs still on (animated)
    this.forestField = () => 0;            // continuous 0..1 forest density (for blending)
    this.doors = new Map();                // tile index -> door
    this.trees = [];
    this.bushes = [];
    this.cars = [];
    this.props = [];                       // poles, wells, etc.
    this.decals = [];                      // road paint, stains
    this.wires = [];                       // power lines between poles
    this.buildings = [];
  }

  idx(x, y) { return y * this.width + x; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }

  setGround(x, y, g) { if (this.inBounds(x, y)) this.ground[this.idx(x, y)] = g; }
  fillGround(x, y, w, h, g) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.setGround(i, j, g); }

  getFurn(x, y) {
    const f = this.furn[this.idx(x, y)];
    return f ? FURN_CODES[f - 1] : null;
  }

  isSolid(x, y) {
    if (!this.inBounds(x, y)) return true;
    const i = this.idx(x, y);
    const s = this.struct[i];
    if (s === S.WALL || s === S.WINDOW || s === S.FENCE) return true;
    if (s === S.DOORWAY) { const d = this.doors.get(i); return d ? !d.open : false; }
    if (this.blocked[i]) return true;
    if (this.ground[i] === G.WATER) return true;
    const f = this.furn[i];
    if (f && FURNITURE[FURN_CODES[f - 1]].solid) return true;
    return false;
  }

  // Wall-like neighbours used for joining wall art
  isWallLike(x, y) {
    if (!this.inBounds(x, y)) return false;
    const s = this.struct[this.idx(x, y)];
    return s === S.WALL || s === S.WINDOW || s === S.DOORWAY;
  }

  wallConn(x, y) {
    return (this.isWallLike(x, y - 1) ? 1 : 0) | (this.isWallLike(x + 1, y) ? 2 : 0) |
      (this.isWallLike(x, y + 1) ? 4 : 0) | (this.isWallLike(x - 1, y) ? 8 : 0);
  }

  fenceConn(x, y) {
    const f = (a, b) => this.inBounds(a, b) && (this.struct[this.idx(a, b)] === S.FENCE || this.isWallLike(a, b));
    return (f(x, y - 1) ? 1 : 0) | (f(x + 1, y) ? 2 : 0) | (f(x, y + 1) ? 4 : 0) | (f(x - 1, y) ? 8 : 0);
  }

  furnJoins(x, y) {
    const c = this.getFurn(x, y);
    if (!c) return 0;
    const g = FURNITURE[c].group;
    const same = (a, b) => { if (!this.inBounds(a, b)) return false; const o = this.getFurn(a, b); return o && FURNITURE[o].group === g; };
    return (same(x, y - 1) ? 1 : 0) | (same(x + 1, y) ? 2 : 0) | (same(x, y + 1) ? 4 : 0) | (same(x - 1, y) ? 8 : 0);
  }

  fence(x, y) { if (this.inBounds(x, y)) this.struct[this.idx(x, y)] = S.FENCE; }
  fenceLine(x0, y0, x1, y1, gaps = []) {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    let x = x0, y = y0;
    for (;;) {
      if (!gaps.some(([gx, gy]) => gx === x && gy === y)) this.fence(x, y);
      if (x === x1 && y === y1) break;
      x += dx; y += dy;
    }
  }

  // Rotate template rows clockwise `rot` times (0-3)
  static rotateRows(rows, rot) {
    let r = rows.slice();
    for (let k = 0; k < (rot & 3); k++) {
      const h = r.length, w = r[0].length, out = [];
      for (let x = 0; x < w; x++) {
        let line = '';
        for (let y = h - 1; y >= 0; y--) line += r[y][x];
        out.push(line);
      }
      r = out;
    }
    return r;
  }

  // Stamp a building template at tile (x, y). Returns the building record.
  stampBuilding(name, x, y, { rot = 0, roof = null, seed = 0, wall = null } = {}) {
    const t = TEMPLATES[name];
    const rows = World.rotateRows(t.rows, rot);
    const h = rows.length, w = rows[0].length;
    const id = this.buildings.length;
    const b = {
      id, name, x, y, w, h,
      roofStyle: roof || t.roofs[seed % t.roofs.length],
      seed: seed * 7919 + x * 31 + y,
    };
    this.buildings.push(b);

    // Floor char of the nearest floor neighbour (for furniture tiles)
    const floorAt = (cx, cy) => {
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const c = rows[cy + dy]?.[cx + dx];
        if (c === '.') return t.floor;
        if (c === ',') return t.floor2;
      }
      return t.floor;
    };

    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const c = rows[j][i];
        if (c === ' ') continue;
        const tx = x + i, ty = y + j;
        if (!this.inBounds(tx, ty)) continue;
        const k = this.idx(tx, ty);
        this.struct[k] = S.NONE; this.furn[k] = 0; this.blocked[k] = 0; this.furnState[k] = 0;
        this.ground[k] = floorAt(i, j);
        this.wallStyle[k] = wall ?? t.wall;
        if (c === 'W') this.struct[k] = S.WALL;
        else if (c === 'G') { this.struct[k] = S.WINDOW; this.winState[k] = 1; }
        else if (c === 'D') {
          this.struct[k] = S.DOORWAY;
          this.building[k] = id + 1;
          this.doors.set(k, { tx, ty, open: false, building: id });
        } else {
          this.building[k] = id + 1;
          if (c === ',') this.ground[k] = t.floor2;
          else if (c !== '.') {
            if (!FURN_INDEX[c]) throw new Error(`Unknown template char '${c}' in ${name}`);
            this.furn[k] = FURN_INDEX[c];
          }
        }
      }
    }
    // Door orientation: walls to the east/west means the door leaf lies horizontally
    for (const d of this.doors.values()) {
      if (d.building !== id) continue;
      d.horizontal = this.isWallLike(d.tx - 1, d.ty) || this.isWallLike(d.tx + 1, d.ty);
    }
    return b;
  }

  buildingAt(x, y) {
    if (!this.inBounds(x, y)) return -1;
    return this.building[this.idx(x, y)] - 1;
  }

  // Is the rectangle free of buildings, structures and blocking objects?
  areaClear(x, y, w, h) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      if (!this.inBounds(i, j)) return false;
      const k = this.idx(i, j);
      if (this.struct[k] || this.building[k] || this.blocked[k] || this.furn[k]) return false;
    }
    return true;
  }
}
