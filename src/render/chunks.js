// Draws the world in 32x32-tile chunks. Only chunks near the camera exist at
// any time, which is what will let the full 13 km map run on a phone.

import { TILE, CHUNK, DEPTH } from '../config.js';
import { G, S, NATURAL, FRAYS } from '../world/tiles.js';
import { hash2, fbm } from '../rng.js';
import {
  makeCanvas, buildGroundTiles, GROUND_VARIANTS, GROUND_EDGE, TINT_DRY, TINT_DARK,
  drawWallShadow, drawWallOutline, drawWallTop, drawFence, drawFurniture, drawGrassDecal, drawCrack,
} from './art.js';

const CPX = CHUNK * TILE; // chunk size in pixels

export class ChunkRenderer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.tiles = buildGroundTiles();
    this.live = new Map(); // "cx,cy" -> image
    this.cols = Math.ceil(world.width / CHUNK);
    this.rows = Math.ceil(world.height / CHUNK);
    // Bucket trees by chunk for quick lookup of shadows
    this.treeBuckets = new Map();
    for (const t of world.trees) {
      const k = `${Math.floor(t.x / CPX)},${Math.floor(t.y / CPX)}`;
      if (!this.treeBuckets.has(k)) this.treeBuckets.set(k, []);
      this.treeBuckets.get(k).push(t);
    }
  }

  update(view) {
    const m = TILE * 6;
    const x0 = Math.max(0, Math.floor((view.x - m) / CPX));
    const y0 = Math.max(0, Math.floor((view.y - m) / CPX));
    const x1 = Math.min(this.cols - 1, Math.floor((view.right + m) / CPX));
    const y1 = Math.min(this.rows - 1, Math.floor((view.bottom + m) / CPX));
    const want = new Set();
    let built = 0;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const key = `${cx},${cy}`;
      want.add(key);
      if (!this.live.has(key) && built < 2) { this.live.set(key, this.build(cx, cy)); built++; }
    }
    // Free chunks that are well off-screen
    for (const [key, img] of this.live) {
      if (want.has(key)) continue;
      const [cx, cy] = key.split(',').map(Number);
      if (cx < x0 - 1 || cx > x1 + 1 || cy < y0 - 1 || cy > y1 + 1) {
        img.destroy();
        this.scene.textures.remove(`chunk_${key}`);
        this.live.delete(key);
      }
    }
  }

  // Build every chunk in view right now (used at startup to avoid pop-in)
  warm(view) {
    for (let i = 0; i < 40; i++) {
      const before = this.live.size;
      this.update(view);
      if (this.live.size === before) break;
    }
  }

  build(cx, cy) {
    const { c, ctx } = makeCanvas(CPX, CPX);
    const w = this.world;
    const tx0 = cx * CHUNK, ty0 = cy * CHUNK;
    const tx1 = Math.min(w.width, tx0 + CHUNK), ty1 = Math.min(w.height, ty0 + CHUNK);

    // 1. Ground tiles
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const g = w.ground[w.idx(tx, ty)];
      const v = Math.floor(hash2(tx, ty, g) * GROUND_VARIANTS);
      ctx.drawImage(this.tiles[g][v], (tx - tx0) * TILE, (ty - ty0) * TILE);
    }

    // 2. Large-scale tint for natural ground (patches of dry and lush grass)
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      if (!NATURAL.has(w.ground[w.idx(tx, ty)])) continue;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        const wx = tx + sx / 4 + 0.125, wy = ty + sy / 4 + 0.125;
        const n = fbm(wx / 10, wy / 10, 42);
        let col = null, a = 0;
        if (n > 0.56) { col = TINT_DRY; a = Math.min(0.28, (n - 0.56) * 1.6); }
        else if (n < 0.44) { col = TINT_DARK; a = Math.min(0.3, (0.44 - n) * 1.6); }
        if (!col) continue;
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${a.toFixed(3)})`;
        ctx.fillRect((tx - tx0) * TILE + sx * 4, (ty - ty0) * TILE + sy * 4, 4, 4);
      }
    }

    // 3. Frayed edges where roads and soil meet grass
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const g = w.ground[w.idx(tx, ty)];
      if (!FRAYS.has(g)) continue;
      const px0 = (tx - tx0) * TILE, py0 = (ty - ty0) * TILE;
      const dirs = [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'w']];
      for (const [dx, dy, d] of dirs) {
        if (!w.inBounds(tx + dx, ty + dy)) continue;
        const ng = w.ground[w.idx(tx + dx, ty + dy)];
        if (!NATURAL.has(ng)) continue;
        const pal = GROUND_EDGE[ng];
        for (let i = 0; i < TILE; i++) for (let depth = 0; depth < 3; depth++) {
          const r = hash2(tx * 16 + i, ty * 16 + depth * 5 + d.charCodeAt(0), 13);
          if (r > [0.75, 0.4, 0.12][depth]) continue;
          ctx.fillStyle = pal[Math.floor(r * 97) % pal.length];
          if (d === 'n') ctx.fillRect(px0 + i, py0 + depth, 1, 1);
          if (d === 's') ctx.fillRect(px0 + i, py0 + TILE - 1 - depth, 1, 1);
          if (d === 'w') ctx.fillRect(px0 + depth, py0 + i, 1, 1);
          if (d === 'e') ctx.fillRect(px0 + TILE - 1 - depth, py0 + i, 1, 1);
        }
      }
    }

    // 3b. Soft border between open grass and forest floor
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      if (w.ground[w.idx(tx, ty)] !== G.GRASS) continue;
      const px0 = (tx - tx0) * TILE, py0 = (ty - ty0) * TILE;
      for (let sy = 0; sy < TILE; sy += 2) for (let sx = 0; sx < TILE; sx += 2) {
        // distance-weighted chance of forest floor showing through
        const fx = tx + (sx + 1) / TILE, fy = ty + (sy + 1) / TILE;
        let near = 99;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const nx = tx + i, ny = ty + j;
          if (!w.inBounds(nx, ny) || w.ground[w.idx(nx, ny)] !== G.FOREST) continue;
          const dx = Math.max(nx - fx, 0, fx - (nx + 1)), dy = Math.max(ny - fy, 0, fy - (ny + 1));
          near = Math.min(near, Math.hypot(dx, dy));
        }
        if (near > 2) continue;
        const r = hash2(tx * 16 + sx, ty * 16 + sy, 57);
        if (r < (1 - near / 2) * 0.85) {
          ctx.fillStyle = GROUND_EDGE[G.FOREST][Math.floor(r * 97) % 4];
          ctx.fillRect(px0 + sx, py0 + sy, 2, 2);
        }
      }
    }

    // 3c. Occasional cracks in asphalt
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      if (w.ground[w.idx(tx, ty)] !== G.ASPHALT) continue;
      const r = hash2(tx, ty, 91);
      if (r < 0.07) drawCrack(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, r * 14);
    }

    // 4. Small grass decals
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const k = w.idx(tx, ty);
      const g = w.ground[k];
      if (!NATURAL.has(g) || w.struct[k] || w.blocked[k]) continue;
      const r = hash2(tx, ty, 31);
      if (r < 0.6) drawGrassDecal(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, r);
    }

    const ox = -tx0 * TILE, oy = -ty0 * TILE; // world px -> chunk px
    const inChunk = (x, y, pad) => x > tx0 * TILE - pad && x < tx1 * TILE + pad && y > ty0 * TILE - pad && y < ty1 * TILE + pad;

    // 5. Road paint
    for (const d of w.decals) {
      if (!inChunk(d.x, d.y, 32)) continue;
      if (d.type === 'dash') {
        for (let i = 0; i < d.len; i++) {
          if (hash2(d.x + i, d.y, 3) < 0.3) continue; // worn paint
          ctx.fillStyle = hash2(d.x + i, d.y, 4) < 0.5 ? '#b8b4a0' : '#9c9886';
          ctx.fillRect(d.x + i + ox, d.y + oy, 1, 2);
        }
      }
    }

    // 6. Shadows: buildings, trees, cars, props
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    for (const b of w.buildings) {
      const bx = b.x * TILE + ox, by = b.y * TILE + oy, bw = b.w * TILE, bh = b.h * TILE;
      if (bx > CPX || by > CPX || bx + bw + 8 < 0 || by + bh + 8 < 0) continue;
      ctx.fillRect(bx + bw, by + 6, 6, bh);
      ctx.fillRect(bx + 6, by + bh, bw, 6);
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const bucket = this.treeBuckets.get(`${cx + dx},${cy + dy}`);
      if (!bucket) continue;
      for (const t of bucket) {
        if (!inChunk(t.x, t.y, 48)) continue;
        ctx.fillStyle = 'rgba(8,12,6,0.30)';
        ctx.beginPath();
        ctx.ellipse(t.x + ox + 6, t.y + oy + 7, t.radius * 0.85, t.radius * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        // trunk base
        ctx.fillStyle = '#2e2418';
        ctx.fillRect(t.x + ox - 2, t.y + oy - 2, 4, 4);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    for (const car of w.cars) {
      if (!inChunk(car.x, car.y, 48)) continue;
      ctx.save();
      ctx.translate(car.x + ox + 3, car.y + oy + 4);
      ctx.rotate((car.angle * Math.PI) / 180);
      ctx.fillRect(-14, -30, 28, 60);
      ctx.restore();
    }

    // 7. Furniture
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const ch = w.getFurn(tx, ty);
      if (ch) drawFurniture(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, ch, w.furnJoins(tx, ty), tx, ty);
    }

    // 8. Walls, windows (3 passes so joints are seamless) and fences.
    // Include a 1-tile border so shadows/outlines crossing chunk edges are drawn.
    const bx0 = Math.max(0, tx0 - 1), by0 = Math.max(0, ty0 - 1);
    const bx1 = Math.min(w.width, tx1 + 1), by1 = Math.min(w.height, ty1 + 1);
    const walls = [];
    for (let ty = by0; ty < by1; ty++) for (let tx = bx0; tx < bx1; tx++) {
      const s = w.struct[w.idx(tx, ty)];
      if (s === S.WALL || s === S.WINDOW) walls.push([tx, ty, s, w.wallConn(tx, ty), w.wallStyle[w.idx(tx, ty)]]);
      else if (s === S.DOORWAY) walls.push([tx, ty, s, 0, w.wallStyle[w.idx(tx, ty)]]);
    }
    for (const [tx, ty, s, conn] of walls) if (s !== S.DOORWAY) drawWallShadow(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, conn);
    for (const [tx, ty, s, conn, st] of walls) if (s !== S.DOORWAY) drawWallOutline(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, conn, st);
    for (const [tx, ty, s, conn, st] of walls) if (s !== S.DOORWAY) drawWallTop(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, conn, st, s === S.WINDOW, tx, ty);
    // Door thresholds
    for (const [tx, ty, s] of walls) {
      if (s !== S.DOORWAY) continue;
      const d = w.doors.get(w.idx(tx, ty));
      const x = (tx - tx0) * TILE, y = (ty - ty0) * TILE;
      ctx.fillStyle = '#3a3026';
      if (d && d.horizontal) ctx.fillRect(x, y + 6, TILE, 4); else ctx.fillRect(x + 6, y, 4, TILE);
    }
    for (let ty = by0; ty < by1; ty++) for (let tx = bx0; tx < bx1; tx++) {
      if (w.struct[w.idx(tx, ty)] === S.FENCE) drawFence(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, w.fenceConn(tx, ty));
    }

    const key = `chunk_${cx},${cy}`;
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.scene.textures.addCanvas(key, c);
    const img = this.scene.add.image(cx * CPX, cy * CPX, key).setOrigin(0, 0).setDepth(DEPTH.ground);
    return img;
  }

  destroy() {
    for (const [key, img] of this.live) { img.destroy(); this.scene.textures.remove(`chunk_${key}`); }
    this.live.clear();
  }
}
