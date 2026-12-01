// Trees, bushes, grass, ferns, rocks, logs and stumps. Trees have photo bark
// and alpha-tested branch/leaf cards (like most games), in a detailed version
// for nearby chunks and a lighter one further away. Everything is instanced.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { MAT } from './materials.js';
import { mulberry32, hash2 } from '../rng.js';
import { G, NATURAL } from '../world/tiles.js';
import { TCHUNK } from './terrain.js';

const VARIANTS = 3;
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

// Merge every group in a mesher into {material: geometry}
function parts(m) {
  const out = new Map();
  for (const { mat, geo } of m.geometries()) out.set(mat, geo);
  return out;
}

// A flat card from `base` outward to `tip`, with a given width at each end
function card(m, mat, base, tip, w0, w1, up, col, normal) {
  const dx = tip[0] - base[0], dz = tip[2] - base[2];
  const len = Math.hypot(dx, dz) || 1;
  const px = -dz / len, pz = dx / len;            // sideways in the ground plane
  const ux = px * up[0], uz = pz * up[0];
  m.quad(mat,
    [base[0] - ux * w0, base[1] - up[1] * w0, base[2] - uz * w0],
    [tip[0] - ux * w1, tip[1] - up[1] * w1, tip[2] - uz * w1],
    [tip[0] + ux * w1, tip[1] + up[1] * w1, tip[2] + uz * w1],
    [base[0] + ux * w0, base[1] + up[1] * w0, base[2] + uz * w0],
    normal, [[0, 0], [1, 0], [1, 1], [0, 1]], col);
}

// Two crossing upright cards (a leaf cluster), normals pointing away from `center`
function cluster(m, mat, x, y, z, size, rot, col, center) {
  const n = [x - center[0], (y - center[1]) * 0.6 + 0.5, z - center[2]];
  const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
  for (const a of [rot, rot + Math.PI / 2, rot + Math.PI / 4]) {
    const dx = Math.cos(a) * size / 2, dz = Math.sin(a) * size / 2;
    m.quad(mat, [x - dx, y - size / 2, z - dz], [x + dx, y - size / 2, z + dz], [x + dx, y + size / 2, z + dz], [x - dx, y + size / 2, z - dz], n, UV, col);
  }
}

function trunk(m, mat, r0, r1, h, sides = 7) {
  m.cyl(mat, 0, -0.4, 0, r0, h, r1, sides, [1, 1, 1], { cap: false, uvs: 1 });
}

// ---- Tree models ---------------------------------------------------------------
function spruce(rand, lod) {
  const m = new Mesher();
  const H = 10 + rand() * 4;
  trunk(m, MAT.bark_pine, 0.24, 0.06, H, lod ? 7 : 5);
  const tiers = lod ? 18 : 9, per = lod ? 7 : 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = 1.4 + t * (H - 1.9);
    const L = Math.pow(1 - t, 0.85) * 3.3 + 0.45;
    const shade = 0.55 + t * 0.55 + (rand() - 0.5) * 0.15;
    const col = [shade * 0.9, shade, shade * 0.9];
    for (let k = 0; k < per; k++) {
      const a = (k / per) * Math.PI * 2 + i * 2.4 + rand() * 0.4;
      const tip = [Math.cos(a) * L, y - L * (0.25 + rand() * 0.15), Math.sin(a) * L];
      card(m, MAT.spruce, [0, y + 0.05, 0], tip, L * 0.16, L * 0.55, [1, 0.25], col, [Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4]);
    }
  }
  for (let k = 0; k < 3; k++) { const a = k * 2.1; card(m, MAT.spruce, [0, H - 1.2, 0], [Math.cos(a) * 0.3, H + 0.4, Math.sin(a) * 0.3], 0.15, 0.25, [1, 0], [1.1, 1.2, 1.1], [0, 1, 0]); }
  return parts(m);
}

function pine(rand, lod) {
  const m = new Mesher();
  const H = 11 + rand() * 4;
  trunk(m, MAT.bark_pine, 0.26, 0.1, H - 0.8, lod ? 7 : 5);
  const n = lod ? 26 : 11;
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = 0.3 + rand() * 1.9;
    const y = H - 4.2 + rand() * 4;
    if (lod && i < 5) { // short branches out to the tufts
      m.cyl(MAT.bark_pine, 0, y - 0.6, 0, 0.06, y, 0.04, 4, [1, 1, 1], { cap: false });
    }
    cluster(m, MAT.pine, Math.cos(a) * d, y, Math.sin(a) * d, 1.9 + rand() * 0.9, rand() * 3, [0.9, 1, 0.9], [0, H - 1.5, 0]);
  }
  return parts(m);
}

function broadleaf(rand, lod, kind) {
  const m = new Mesher();
  const birch = kind === 'birch';
  const H = birch ? 8 + rand() * 3 : 7 + rand() * 2;
  const bark = birch ? MAT.bark_birch : MAT.bark;
  trunk(m, bark, birch ? 0.15 : 0.42, birch ? 0.07 : 0.22, birch ? H - 1 : 3.6, lod ? 7 : 5);
  const cx = 0, cy = birch ? H - 2.8 : 5, R = birch ? 1.9 : 3.0, RY = birch ? 2.6 : 2.2;
  if (!birch && lod) for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + rand();
    const mat = new THREE.Matrix4().makeRotationZ(0.7).premultiply(new THREE.Matrix4().makeRotationY(a)).setPosition(0, 3.2, 0);
    m.setTransform(mat); m.cyl(MAT.bark, 0, 0, 0, 0.16, 2.4, 0.07, 5, [1, 1, 1], { cap: false }); m.setTransform(null);
  }
  const n = lod ? (birch ? 28 : 36) : 12;
  const mat = birch ? MAT.leaves_birch : (rand() < 0.35 ? MAT.leaves_autumn : MAT.leaves);
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, r = Math.sqrt(rand()) * R, y = cy + (rand() - 0.5) * 2 * RY * 0.8;
    const shade = 0.7 + (y - cy + RY) / (2 * RY) * 0.5;
    cluster(m, mat, Math.cos(a) * r, y, Math.sin(a) * r, (lod ? 2.1 : 3.0) + rand() * 0.9, rand() * 3, [shade, shade, shade], [cx, cy, 0]);
  }
  return parts(m);
}

function bush(rand) {
  const m = new Mesher();
  for (let i = 0; i < 5; i++) cluster(m, MAT.bush, (rand() - 0.5) * 0.9, 0.45 + rand() * 0.35, (rand() - 0.5) * 0.9, 0.9 + rand() * 0.4, rand() * 3, [0.75, 0.8, 0.75], [0, 0, 0]);
  return parts(m);
}
function rockGeo(rand) {
  const m = new Mesher();
  m.blob(MAT.rock, 0, 0.15, 0, 0.6, 0.42, 0.5, [1.1, 1.1, 1.1], rand, 0.3, 1);
  return parts(m);
}
function logGeo() {
  const m = new Mesher();
  m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  m.cyl(MAT.bark, 0, -0.5, 0, 1, 0.5, 1, 7, [1, 1, 1], { colTop: color('#c8a878') });
  m.setTransform(null);
  return parts(m);
}
function stumpGeo() {
  const m = new Mesher();
  m.cyl(MAT.bark, 0, -0.2, 0, 1.15, 0.45, 1, 7, [1, 1, 1], { colTop: color('#c8a878') });
  return parts(m);
}
function crossQuads(mat, w, h, n = 2) {
  const m = new Mesher();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI;
    const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2;
    m.quad(mat, [-dx, 0, -dz], [dx, 0, dz], [dx, h, dz], [-dx, h, -dz], [0, 1, 0], UV, [1, 1, 1]);
  }
  return parts(m);
}

export class Vegetation {
  constructor(world) {
    this.world = world;
    this.models = {};
    const gen = (name, fn, n = VARIANTS) => {
      for (const lod of [1, 0]) {
        this.models[`${name}:${lod}`] = [];
        for (let v = 0; v < n; v++) this.models[`${name}:${lod}`].push(fn(mulberry32(1000 + v * 77 + name.length * 13), lod, name));
      }
    };
    gen('spruce', spruce); gen('pine', pine); gen('birch', broadleaf); gen('oak', broadleaf);
    this.models['bush:1'] = this.models['bush:0'] = [bush(mulberry32(5)), bush(mulberry32(6))];
    this.models['rock:1'] = this.models['rock:0'] = [rockGeo(mulberry32(7)), rockGeo(mulberry32(8))];
    this.models['log:1'] = this.models['log:0'] = [logGeo()];
    this.models['stump:1'] = this.models['stump:0'] = [stumpGeo()];
    this.models['grass:1'] = [crossQuads(MAT.grass, 0.8, 0.5), crossQuads(MAT.grass_dry, 0.8, 0.55)];
    this.models['tallgrass:1'] = this.models['tallgrass:0'] = [crossQuads(MAT.grass_dry, 1.0, 0.8, 3)];
    this.models['fern:1'] = this.models['fern:0'] = [crossQuads(MAT.fern, 0.9, 0.75, 3)];
  }

  // objects for one chunk, from the page that holds it
  chunkObjects(cx, cy) {
    const w = this.world;
    const x0 = cx * TCHUNK, y0 = cy * TCHUNK;
    const pg = w.pageXY(x0, y0);
    if (!pg) return [];
    if (!pg.vegBuckets) {
      pg.vegBuckets = new Map();
      const add = (x, z, o) => { const k = `${Math.floor(x / TCHUNK)},${Math.floor(z / TCHUNK)}`; if (!pg.vegBuckets.has(k)) pg.vegBuckets.set(k, []); pg.vegBuckets.get(k).push(o); };
      for (const t of pg.trees) add(t.x, t.z, { kind: t.kind, v: t.v, x: t.x, z: t.z, s: t.scale, rot: t.rot });
      for (const r of pg.rocks) add(r.x, r.z, { kind: 'rock', v: Math.floor(r.rot) % 2, x: r.x, z: r.z, s: r.s, rot: r.rot });
      for (const l of pg.logs) add(l.x, l.z, { kind: 'log', v: 0, x: l.x, z: l.z, sx: l.len, sy: l.r, sz: l.r, rot: l.angle, lift: l.r * 0.7 });
      for (const st of pg.stumps) add(st.x, st.z, { kind: 'stump', v: 0, x: st.x, z: st.z, sx: st.r, sy: 1, sz: st.r, rot: 0 });
    }
    return pg.vegBuckets.get(`${cx},${cy}`) || [];
  }

  // detail: 0 far, 1 near, 2 near with grass
  buildChunk(cx, cy, detail) {
    const w = this.world;
    const lod = detail >= 1 ? 1 : 0;
    const group = new THREE.Group();
    const list = this.chunkObjects(cx, cy).slice();
    const x0 = cx * TCHUNK, y0 = cy * TCHUNK;
    for (let ty = y0; ty < y0 + TCHUNK; ty++) for (let tx = x0; tx < x0 + TCHUNK; tx++) {
      if (!w.inBounds(tx, ty)) continue;
      const k = w.idx(tx, ty);
      const g = w.ground[k];
      if (!NATURAL.has(g) && g !== G.GARDEN) continue;
      if (w.struct[k] || w.building[k] || w.blocked[k]) continue;
      const r = hash2(tx, ty, 404);
      const forest = g === G.FOREST;
      if (r < (forest ? 0.05 : 0.012)) list.push({ kind: 'bush', v: Math.floor(r * 1000) % 2, x: tx + 0.5, z: ty + 0.5, s: 0.7 + hash2(tx, ty, 405) * 0.8, rot: r * 60 });
      else if (forest && r < 0.12 && lod) list.push({ kind: 'fern', v: 0, x: tx + hash2(tx, ty, 406), z: ty + hash2(tx, ty, 407), s: 0.7 + hash2(tx, ty, 408) * 0.6, rot: r * 90 });
      if (detail === 2) {
        const n = forest ? 1 : g === G.GARDEN ? 2 : 4;
        for (let i = 0; i < n; i++) {
          const rr = hash2(tx * 3 + i, ty, 409);
          if (rr > (forest ? 0.3 : 0.75)) continue;
          list.push({ kind: 'grass', v: hash2(tx, ty * 5 + i, 412) < 0.3 ? 1 : 0, x: tx + hash2(tx, ty * 3 + i, 410), z: ty + hash2(tx * 7 + i, ty, 411), s: 0.7 + rr * 0.7, rot: rr * 40, tint: forest ? 0.7 : 1 });
        }
      }
    }
    const byKey = new Map();
    for (const o of list) {
      const key = `${o.kind}:${o.v}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(o);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    for (const [key, objs] of byKey) {
      const [kind, v] = key.split(':');
      const variants = this.models[`${kind}:${lod}`] || this.models[`${kind}:1`];
      if (!variants) continue;
      const model = variants[+v % variants.length];
      const small = kind === 'grass' || kind === 'tallgrass' || kind === 'fern';
      for (const [mat, geo] of model) {
        const inst = new THREE.InstancedMesh(geo, mat, objs.length);
        objs.forEach((o, i) => {
          p.set(o.x, w.heightAt(o.x, o.z) + (o.lift || 0), o.z);
          q.setFromAxisAngle(up, o.rot || 0);
          if (o.sx) sc.set(o.sx, o.sy, o.sz); else sc.setScalar(o.s || 1);
          m4.compose(p, q, sc);
          inst.setMatrixAt(i, m4);
          if (small || kind === 'bush') {
            const j = (0.62 + hash2(Math.floor(o.x * 10), Math.floor(o.z * 10), 1) * 0.35) * (o.tint || 1);
            col.setRGB(j, j, j * 0.95);
            inst.setColorAt(i, col);
          }
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = !small;
        inst.receiveShadow = true;
        if (mat.userData.depth) inst.customDepthMaterial = mat.userData.depth;
        inst.computeBoundingSphere();
        group.add(inst);
      }
    }
    group.userData.dispose = () => group.children.forEach((c) => c.dispose && c.dispose());
    return group;
  }
}
