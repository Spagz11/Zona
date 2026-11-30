// Draws the world in 32x32-tile chunks. Only chunks near the camera exist at
// any time, which is what will let the full 13 km map run on a phone.

import { TILE, CHUNK, DEPTH } from '../config.js';
import { G, S, NATURAL, FRAYS } from '../world/tiles.js';
import { hash2, fbm, valueNoise } from '../rng.js';
import { drawDecal, drawIvy } from './decor.js';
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
    this.tilePx = this.tiles.map((vars) => vars.map((c) => c.getContext('2d').getImageData(0, 0, TILE, TILE).data));
    this.decalBuckets = new Map();
    for (const d of world.decals) {
      const k = `${Math.floor(d.x / CPX)},${Math.floor(d.y / CPX)}`;
      if (!this.decalBuckets.has(k)) this.decalBuckets.set(k, []);
      this.decalBuckets.get(k).push(d);
    }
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

    // 1-2. Ground, built pixel by pixel so natural ground blends smoothly
    this.paintGround(ctx, tx0, ty0, tx1, ty1);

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

    // 6b. Decals: road paint, litter, debris, plants
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const bucket = this.decalBuckets.get(`${cx + dx},${cy + dy}`);
      if (!bucket) continue;
      for (const d of bucket) {
        if (!inChunk(d.x, d.y, 24)) continue;
        if (d.type === 'dash') {
          for (let i = 0; i < d.len; i++) {
            if (hash2(d.x + i, d.y, 3) < 0.3) continue; // worn paint
            ctx.fillStyle = hash2(d.x + i, d.y, 4) < 0.5 ? '#b8b4a0' : '#9c9886';
            ctx.fillRect(d.x + i + ox, d.y + oy, 1, 2);
          }
        } else drawDecal(ctx, d.type, d.x + ox, d.y + oy, d.r);
      }
    }

    // 7. Furniture
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const ch = w.getFurn(tx, ty);
      if (ch) drawFurniture(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, ch, w.furnJoins(tx, ty), tx, ty, w.furnState[w.idx(tx, ty)] === 1 ? 1 : 0);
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
    for (const [tx, ty, s, conn, st] of walls) if (s !== S.DOORWAY) drawWallTop(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, conn, st, s === S.WINDOW ? w.winState[w.idx(tx, ty)] || 1 : false, tx, ty);
    // Ivy creeping over the outside walls of some buildings
    for (const [tx, ty, s, conn] of walls) {
      if (s === S.DOORWAY) continue;
      const bid = this.wallOwner(tx, ty);
      if (bid < 0) continue;
      const b = w.buildings[bid];
      if (!b.ivy || hash2(tx, ty, 61) > b.ivy * 0.8) continue;
      let outside = 0;
      const outdoor = (x, y) => w.inBounds(x, y) && !w.building[w.idx(x, y)] && !w.struct[w.idx(x, y)];
      if (outdoor(tx, ty - 1)) outside |= 1; if (outdoor(tx + 1, ty)) outside |= 2;
      if (outdoor(tx, ty + 1)) outside |= 4; if (outdoor(tx - 1, ty)) outside |= 8;
      if (outside) drawIvy(ctx, (tx - tx0) * TILE, (ty - ty0) * TILE, outside, tx, ty, b.ivy);
    }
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

  // Which building does a wall tile belong to?
  wallOwner(tx, ty) {
    const w = this.world;
    for (const b of w.buildings) if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) return b.id;
    return -1;
  }

  paintGround(ctx, tx0, ty0, tx1, ty1) {
    const w = this.world;
    const W = (tx1 - tx0) * TILE, H = (ty1 - ty0) * TILE;
    const img = ctx.createImageData(W, H);
    const out = img.data;
    const cw = tx1 - tx0 + 1, ch = ty1 - ty0 + 1;
    // Sample smooth fields at tile corners, interpolate per pixel
    const forest = new Float32Array(cw * ch), tint = new Float32Array(cw * ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      forest[j * cw + i] = w.forestField(tx0 + i, ty0 + j);
      tint[j * cw + i] = fbm((tx0 + i) / 10, (ty0 + j) / 10, 42);
    }
    // Finer noise (every 4px) gives the forest edge a ragged, organic shape
    const nw = W / 4 + 1, nh = H / 4 + 1;
    const fine = new Float32Array(nw * nh);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) fine[j * nw + i] = valueNoise((tx0 * 4 + i) / 3, (ty0 * 4 + j) / 3, 17);
    const lerp2 = (arr, stride, gx, gy) => {
      const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
      const a = arr[iy * stride + ix], b = arr[iy * stride + ix + 1], c = arr[(iy + 1) * stride + ix], d = arr[(iy + 1) * stride + ix + 1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const g = w.ground[w.idx(tx, ty)];
      const natural = NATURAL.has(g);
      const v = Math.floor(hash2(tx, ty, g) * GROUND_VARIANTS);
      const own = this.tilePx[g][v];
      const gv = this.tilePx[G.GRASS][Math.floor(hash2(tx, ty, G.GRASS) * GROUND_VARIANTS)];
      const fv = this.tilePx[G.FOREST][Math.floor(hash2(tx, ty, G.FOREST) * GROUND_VARIANTS)];
      for (let py = 0; py < TILE; py++) for (let pxl = 0; pxl < TILE; pxl++) {
        const ti = (py * TILE + pxl) * 4;
        const X = (tx - tx0) * TILE + pxl, Y = (ty - ty0) * TILE + py;
        const oi = (Y * W + X) * 4;
        let r, gg, b;
        if (natural) {
          const gx = (X + 0.5) / TILE, gy = (Y + 0.5) / TILE;
          const f = lerp2(forest, cw, gx, gy) + (lerp2(fine, nw, X / 4, Y / 4) - 0.5) * 0.7 + (hash2(X + tx0 * 16, Y + ty0 * 16, 5) - 0.5) * 0.12;
          const src = f > 0.5 ? fv : gv;
          r = src[ti]; gg = src[ti + 1]; b = src[ti + 2];
          // Smooth dry/lush tint
          const n = lerp2(tint, cw, gx, gy);
          let tc = null, a = 0;
          if (n > 0.55) { tc = TINT_DRY; a = Math.min(0.3, (n - 0.55) * 1.5); }
          else if (n < 0.45) { tc = TINT_DARK; a = Math.min(0.32, (0.45 - n) * 1.5); }
          if (tc) { r += (tc[0] - r) * a; gg += (tc[1] - gg) * a; b += (tc[2] - b) * a; }
        } else {
          r = own[ti]; gg = own[ti + 1]; b = own[ti + 2];
        }
        out[oi] = r; out[oi + 1] = gg; out[oi + 2] = b; out[oi + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  destroy() {
    for (const [key, img] of this.live) { img.destroy(); this.scene.textures.remove(`chunk_${key}`); }
    this.live.clear();
  }
}
