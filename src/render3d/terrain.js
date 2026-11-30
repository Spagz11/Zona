// Terrain: the ground is a heightmapped mesh in 32 m chunks. Each chunk gets
// its own painted texture (8 px per metre) built from the pixel-art ground
// tiles, so roads, forest floor, gardens, litter and floors blend naturally.

import * as THREE from '../../lib/three.module.min.js';
import { makeCanvas, buildGroundTiles, GROUND_VARIANTS, GROUND_EDGE, TINT_DRY, TINT_DARK } from '../render/art.js';
import { drawDecal } from '../render/decor.js';
import { G, NATURAL, FRAYS } from '../world/tiles.js';
import { hash2, fbm, valueNoise } from '../rng.js';
import { canvasTex } from './materials.js';

export const TCHUNK = 32;
const PPM = 8; // texture pixels per metre

export class Terrain {
  constructor(world) {
    this.world = world;
    this.tiles = buildGroundTiles();
    this.tilePx = this.tiles.map((vars) => vars.map((c) => c.getContext('2d').getImageData(0, 0, 16, 16).data));
    this.decalBuckets = new Map();
    for (const d of world.decals) {
      const k = `${Math.floor(d.x / TCHUNK)},${Math.floor(d.y / TCHUNK)}`;
      if (!this.decalBuckets.has(k)) this.decalBuckets.set(k, []);
      this.decalBuckets.get(k).push(d);
    }
    this.lowerWater();
  }

  // Dig the pond beds below the water line
  lowerWater() {
    const w = this.world, N = w.width;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (w.ground[w.idx(x, y)] !== G.WATER) continue;
      for (const [vx, vy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) w.heights[vy * (N + 1) + vx] = w.townHeight - 1.4;
    }
    w.waterLevel = w.townHeight - 0.3;
  }

  buildChunk(cx, cy) {
    const w = this.world, N = w.width;
    const x0 = cx * TCHUNK, y0 = cy * TCHUNK;
    const n = TCHUNK + 1;
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const vx = Math.min(N, x0 + i), vy = Math.min(N, y0 + j);
      const k = j * n + i;
      pos[k * 3] = x0 + i; pos[k * 3 + 1] = w.heights[vy * (N + 1) + vx]; pos[k * 3 + 2] = y0 + j;
      uv[k * 2] = i / TCHUNK; uv[k * 2 + 1] = 1 - j / TCHUNK;
    }
    const idx = [];
    for (let j = 0; j < TCHUNK; j++) for (let i = 0; i < TCHUNK; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const tex = canvasTex(this.paint(cx, cy), { repeat: false });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.dispose = () => { geo.dispose(); tex.dispose(); mat.dispose(); };
    return mesh;
  }

  paint(cx, cy) {
    const w = this.world;
    const S = TCHUNK * PPM;
    const { c, ctx } = makeCanvas(S, S);
    const tx0 = cx * TCHUNK, ty0 = cy * TCHUNK;
    const img = ctx.createImageData(S, S);
    const out = img.data;
    const cw = TCHUNK + 1;
    const forest = new Float32Array(cw * cw), tint = new Float32Array(cw * cw);
    for (let j = 0; j < cw; j++) for (let i = 0; i < cw; i++) {
      forest[j * cw + i] = w.forestField(tx0 + i, ty0 + j);
      tint[j * cw + i] = fbm((tx0 + i) / 14, (ty0 + j) / 14, 42);
    }
    const fw = S / 2 + 1;
    const fine = new Float32Array(fw * fw);
    for (let j = 0; j < fw; j++) for (let i = 0; i < fw; i++) fine[j * fw + i] = valueNoise((tx0 * 4 + i) / 3, (ty0 * 4 + j) / 3, 17);
    const lerp2 = (arr, stride, gx, gy) => {
      const ix = Math.min(stride - 2, Math.floor(gx)), iy = Math.min(stride - 2, Math.floor(gy)), fx = gx - ix, fy = gy - iy;
      const a = arr[iy * stride + ix], b = arr[iy * stride + ix + 1], cc = arr[(iy + 1) * stride + ix], d = arr[(iy + 1) * stride + ix + 1];
      return a + (b - a) * fx + (cc - a) * fy + (a - b - cc + d) * fx * fy;
    };
    for (let ty = ty0; ty < ty0 + TCHUNK; ty++) for (let tx = tx0; tx < tx0 + TCHUNK; tx++) {
      const inb = w.inBounds(tx, ty);
      const g = inb ? w.ground[w.idx(tx, ty)] : G.FOREST;
      const natural = NATURAL.has(g);
      const own = this.tilePx[g][Math.floor(hash2(tx, ty, g) * GROUND_VARIANTS)];
      const gv = this.tilePx[G.GRASS][Math.floor(hash2(tx, ty, G.GRASS) * GROUND_VARIANTS)];
      const fv = this.tilePx[G.FOREST][Math.floor(hash2(tx, ty, G.FOREST) * GROUND_VARIANTS)];
      for (let py = 0; py < PPM; py++) for (let px = 0; px < PPM; px++) {
        const ti = ((py * 2) * 16 + px * 2) * 4;
        const X = (tx - tx0) * PPM + px, Y = (ty - ty0) * PPM + py;
        const oi = (Y * S + X) * 4;
        let r, gg, b;
        if (natural) {
          const gx = (X + 0.5) / PPM, gy = (Y + 0.5) / PPM;
          const f = lerp2(forest, cw, gx, gy) + (lerp2(fine, fw, X / 4, Y / 4) - 0.5) * 0.7 + (hash2(X + tx0 * 8, Y + ty0 * 8, 5) - 0.5) * 0.12;
          const src = f > 0.5 ? fv : gv;
          r = src[ti]; gg = src[ti + 1]; b = src[ti + 2];
          const nn = lerp2(tint, cw, gx, gy);
          let tc = null, a = 0;
          if (nn > 0.55) { tc = TINT_DRY; a = Math.min(0.3, (nn - 0.55) * 1.5); }
          else if (nn < 0.45) { tc = TINT_DARK; a = Math.min(0.32, (0.45 - nn) * 1.5); }
          if (tc) { r += (tc[0] - r) * a; gg += (tc[1] - gg) * a; b += (tc[2] - b) * a; }
        } else { r = own[ti]; gg = own[ti + 1]; b = own[ti + 2]; }
        out[oi] = r; out[oi + 1] = gg; out[oi + 2] = b; out[oi + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Frayed edges where roads meet grass
    const half = PPM / 16;
    for (let ty = ty0; ty < ty0 + TCHUNK; ty++) for (let tx = tx0; tx < tx0 + TCHUNK; tx++) {
      if (!w.inBounds(tx, ty)) continue;
      const g = w.ground[w.idx(tx, ty)];
      if (!FRAYS.has(g)) continue;
      const p0x = (tx - tx0) * PPM, p0y = (ty - ty0) * PPM;
      for (const [dx, dy, d] of [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'w']]) {
        if (!w.inBounds(tx + dx, ty + dy)) continue;
        const ng = w.ground[w.idx(tx + dx, ty + dy)];
        if (!NATURAL.has(ng)) continue;
        const pal = GROUND_EDGE[ng];
        for (let i = 0; i < PPM; i++) for (let depth = 0; depth < 3; depth++) {
          const r = hash2(tx * 16 + i, ty * 16 + depth * 5 + d.charCodeAt(0), 13);
          if (r > [0.8, 0.45, 0.15][depth]) continue;
          ctx.fillStyle = pal[Math.floor(r * 97) % pal.length];
          if (d === 'n') ctx.fillRect(p0x + i, p0y + depth, 1, 1);
          if (d === 's') ctx.fillRect(p0x + i, p0y + PPM - 1 - depth, 1, 1);
          if (d === 'w') ctx.fillRect(p0x + depth, p0y + i, 1, 1);
          if (d === 'e') ctx.fillRect(p0x + PPM - 1 - depth, p0y + i, 1, 1);
        }
      }
    }

    // Flat decals: road paint, litter, puddles, glass...
    ctx.save();
    ctx.scale(half, half);
    const ox = -tx0 * 16, oy = -ty0 * 16;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const bucket = this.decalBuckets.get(`${cx + dx},${cy + dy}`);
      if (!bucket) continue;
      for (const d of bucket) {
        const X = d.x * 16 + ox, Y = d.y * 16 + oy;
        if (X < -32 || Y < -32 || X > TCHUNK * 16 + 32 || Y > TCHUNK * 16 + 32) continue;
        if (d.type === 'dash') {
          for (let i = 0; i < d.len * 16; i++) {
            if (hash2(Math.round(d.x * 16) + i, Math.round(d.y * 16), 3) < 0.3) continue;
            ctx.fillStyle = hash2(Math.round(d.x * 16) + i, 7, 4) < 0.5 ? '#b8b4a0' : '#9c9886';
            if (d.vert) ctx.fillRect(X, Y + i, 2, 1); else ctx.fillRect(X + i, Y, 1, 2);
          }
        } else drawDecal(ctx, d.type, X, Y, d.r);
      }
    }
    ctx.restore();
    return c;
  }
}
