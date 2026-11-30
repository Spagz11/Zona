// Trees, bushes, grass, ferns, rocks, logs and stumps. Each kind is one
// low-poly model drawn many times per chunk with instancing.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { MAT } from './materials.js';
import { mulberry32, hash2 } from '../rng.js';
import { G, NATURAL } from '../world/tiles.js';
import { TCHUNK } from './terrain.js';

const VARIANTS = 3;

function geoFrom(mesher) {
  // merge all groups into one geometry (single material)
  const parts = mesher.geometries();
  if (parts.length === 1) return parts[0].geo;
  let count = 0;
  for (const p of parts) count += p.geo.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const arr = new Float32Array(count * size);
    let off = 0;
    for (const p of parts) { arr.set(p.geo.attributes[name].array, off); off += p.geo.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}

// ---- Tree models (origin at the base of the trunk, ~1 unit = 1 m) ---------
function spruce(rand) {
  const m = new Mesher();
  const trunk = color('#5e4a38');
  m.cyl('t', 0, -0.3, 0, 0.22, 2.2, 0.16, 6, trunk);
  const tiers = 5 + Math.floor(rand() * 2);
  const H = 9 + rand() * 3;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y0 = 1.4 + t * (H - 2.5), y1 = y0 + (H - 1.4) / tiers * 1.7;
    const r = (2.7 - t * 2.2) * (0.9 + rand() * 0.2);
    const g = 0.75 + rand() * 0.25 + t * 0.15;
    const col = color('#3a5a33').map((v) => v * g);
    m.cyl('t', 0, y0, 0, r, y1, 0, 8, col, { cap: false });
    // underside so you can look up into it
    m.cyl('t', 0, y0, 0, r, y0 + 0.4, r * 0.3, 8, col.map((v) => v * 0.6), { cap: false });
  }
  return geoFrom(m);
}
function pine(rand) {
  const m = new Mesher();
  const H = 8 + rand() * 3;
  m.cyl('t', 0, -0.3, 0, 0.24, H - 1, 0.12, 6, color('#7a4a2a'));
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = rand() * 1.2;
    m.blob('t', Math.cos(a) * d, H - 1.5 + rand() * 1.8, Math.sin(a) * d, 1.4 + rand() * 0.6, 0.7 + rand() * 0.3, 1.4 + rand() * 0.6, color('#3e5a36').map((v) => v * (0.85 + rand() * 0.35)), rand, 0.25, 0);
  }
  return geoFrom(m);
}
function birch(rand) {
  const m = new Mesher();
  const H = 6 + rand() * 3;
  // white bark with dark marks: stacked segments
  // white bark with thin dark marks
  for (let y = -0.3; y < H - 1;) {
    const dark = rand() < 0.35;
    const seg = dark ? 0.06 + rand() * 0.06 : 0.3 + rand() * 0.5;
    m.cyl('t', 0, y, 0, 0.13, Math.min(H - 1, y + seg), 0.125, 6, color(dark ? '#3a3632' : '#e0dcd0'), { cap: false });
    y += seg;
  }
  const n = 4 + Math.floor(rand() * 3);
  const autumn = rand() < 0.4;
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = rand() * 1.1;
    const base = autumn && rand() < 0.6 ? '#b09a36' : '#62863a';
    m.blob('t', Math.cos(a) * d, H - 2.2 + rand() * 2.4, Math.sin(a) * d, 1.2 + rand() * 0.5, 1.0 + rand() * 0.4, 1.2 + rand() * 0.5, color(base).map((v) => v * (0.85 + rand() * 0.3)), rand, 0.25, 0);
  }
  return geoFrom(m);
}
function oak(rand) {
  const m = new Mesher();
  m.cyl('t', 0, -0.3, 0, 0.42, 3.2, 0.3, 7, color('#4a3c2e'));
  const n = 6 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = 0.6 + rand() * 1.8;
    m.blob('t', Math.cos(a) * d, 4 + rand() * 2.5, Math.sin(a) * d, 1.7 + rand() * 0.7, 1.3 + rand() * 0.5, 1.7 + rand() * 0.7, color('#4e6e30').map((v) => v * (0.85 + rand() * 0.35)), rand, 0.22, 1);
  }
  return geoFrom(m);
}
function bush(rand) {
  const m = new Mesher();
  for (let i = 0; i < 3; i++) m.blob('t', (rand() - 0.5) * 0.8, 0.35 + rand() * 0.3, (rand() - 0.5) * 0.8, 0.5 + rand() * 0.3, 0.45, 0.5 + rand() * 0.3, color('#4a6a36').map((v) => v * (0.85 + rand() * 0.4)), rand, 0.25, 0);
  return geoFrom(m);
}
function rock(rand) {
  const m = new Mesher();
  m.blob('t', 0, 0.15, 0, 0.6, 0.42, 0.5, color('#7a776e'), rand, 0.3, 0);
  return geoFrom(m);
}
function log(rand) {
  const m = new Mesher();
  // lying along X, unit length (scaled per instance)
  const mat = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  m.setTransform(mat);
  m.cyl('t', 0, -0.5, 0, 1, 0.5, 1, 7, color('#5a4430'), { colTop: color('#a88a62') });
  m.setTransform(null);
  return geoFrom(m);
}
function stump() {
  const m = new Mesher();
  m.cyl('t', 0, -0.2, 0, 1.15, 0.45, 1, 7, color('#4a3a28'), { colTop: color('#a08060') });
  return geoFrom(m);
}
function crossQuads(w, h) {
  // two crossing upright quads with alpha texture
  const m = new Mesher();
  const c = [1, 1, 1];
  for (const a of [0, Math.PI / 2]) {
    const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2;
    m.quad('t', [-dx, 0, -dz], [dx, 0, dz], [dx, h, dz], [-dx, h, -dz], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
  }
  const g = geoFrom(m);
  // point normals upward so lighting is soft on both sides
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

export class Vegetation {
  constructor(world) {
    this.world = world;
    this.geos = {};
    for (const [kind, fn] of [['spruce', spruce], ['pine', pine], ['birch', birch], ['oak', oak]]) {
      this.geos[kind] = [];
      for (let v = 0; v < VARIANTS; v++) this.geos[kind].push(fn(mulberry32(1000 + v * 77 + kind.length * 13)));
    }
    this.geos.bush = [bush(mulberry32(5)), bush(mulberry32(6))];
    this.geos.rock = [rock(mulberry32(7)), rock(mulberry32(8))];
    this.geos.log = [log()];
    this.geos.stump = [stump()];
    this.geos.grass = [crossQuads(0.7, 0.38)];
    this.geos.tallgrass = [crossQuads(0.9, 0.7)];
    this.geos.fern = [crossQuads(1.0, 0.7)];
    // bucket world objects by chunk
    this.buckets = new Map();
    const add = (x, z, o) => {
      const k = `${Math.floor(x / TCHUNK)},${Math.floor(z / TCHUNK)}`;
      if (!this.buckets.has(k)) this.buckets.set(k, []);
      this.buckets.get(k).push(o);
    };
    for (const t of world.trees) add(t.x, t.z, { kind: t.kind, v: t.v, x: t.x, z: t.z, s: t.scale, rot: t.rot });
    for (const r of world.rocks) add(r.x, r.z, { kind: 'rock', v: Math.floor(r.rot) % 2, x: r.x, z: r.z, s: r.s, rot: r.rot });
    for (const l of world.logs) add(l.x, l.z, { kind: 'log', v: 0, x: l.x, z: l.z, sx: l.len, sy: l.r, sz: l.r, rot: l.angle, lift: l.r * 0.7 });
    for (const s of world.stumps) add(s.x, s.z, { kind: 'stump', v: 0, x: s.x, z: s.z, sx: s.r, sy: 1, sz: s.r, rot: 0 });
    for (const p of world.props3d) if (p.type === 'tallgrass') add(p.x, p.y, { kind: 'tallgrass', v: 0, x: p.x, z: p.y, s: 0.8 + p.r * 0.5, rot: p.r * 6.28 });
  }

  // Build the instanced meshes for one chunk. Grass only for nearby chunks.
  buildChunk(cx, cy, withGrass) {
    const w = this.world;
    const group = new THREE.Group();
    const list = (this.buckets.get(`${cx},${cy}`) || []).slice();
    // procedural undergrowth: bushes, ferns and grass tufts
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
      else if (forest && r < 0.12) list.push({ kind: 'fern', v: 0, x: tx + hash2(tx, ty, 406), z: ty + hash2(tx, ty, 407), s: 0.7 + hash2(tx, ty, 408) * 0.6, rot: r * 90 });
      if (withGrass) {
        const n = forest ? 1 : g === G.GARDEN ? 2 : 3;
        for (let i = 0; i < n; i++) {
          const rr = hash2(tx * 3 + i, ty, 409);
          if (rr > (forest ? 0.3 : 0.6)) continue;
          list.push({ kind: 'grass', v: 0, x: tx + hash2(tx, ty * 3 + i, 410), z: ty + hash2(tx * 7 + i, ty, 411), s: 0.6 + rr * 0.6, rot: rr * 40, tint: forest ? 0.75 : 1 });
        }
      }
    }
    // group by model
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
      const geo = this.geos[kind][+v];
      const mat = kind === 'grass' || kind === 'tallgrass' ? MAT.grass : kind === 'fern' ? MAT.fern : kind === 'bush' ? MAT.bush : kind === 'rock' || kind === 'log' || kind === 'stump' ? MAT.grit : MAT.tree;
      const inst = new THREE.InstancedMesh(geo, mat, objs.length);
      objs.forEach((o, i) => {
        const y = w.heightAt(o.x, o.z) + (o.lift || 0);
        p.set(o.x, y, o.z);
        q.setFromAxisAngle(up, o.rot || 0);
        if (o.sx) sc.set(o.sx, o.sy, o.sz); else sc.setScalar(o.s || 1);
        m4.compose(p, q, sc);
        inst.setMatrixAt(i, m4);
        if (kind === 'grass' || kind === 'tallgrass' || kind === 'fern') {
          const t = o.tint || 1;
          const base = kind === 'fern' ? [0.26, 0.38, 0.16] : [0.3 * t, 0.36 * t, 0.19 * t];
          const j = 0.85 + hash2(Math.floor(o.x * 10), Math.floor(o.z * 10), 1) * 0.3;
          col.setRGB(base[0] * j, base[1] * j, base[2] * j);
          inst.setColorAt(i, col);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      const small = kind === 'grass' || kind === 'tallgrass' || kind === 'fern';
      inst.castShadow = !small;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
    group.userData.dispose = () => group.children.forEach((c) => c.dispose && c.dispose());
    return group;
  }
}
