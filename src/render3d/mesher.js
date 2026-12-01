// Builds low-poly geometry out of boxes, prisms and cylinders, grouped by
// material, then turns each group into one mesh (few draw calls).

import * as THREE from '../../lib/three.module.min.js';
import { MAT } from './materials.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3();

export function color(hex) {
  // THREE.Color already converts the sRGB hex code to linear (colour management is on)
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

export class Mesher {
  constructor() { this.groups = new Map(); this.matrix = null; this.nmatrix = null; this.ox = 0; this.oz = 0; }

  // texture coordinates are measured from here (keeps them small far from the map origin)
  origin(x, z) { this.ox = Math.floor(x / 8) * 8; this.oz = Math.floor(z / 8) * 8; return this; }

  g(mat) {
    if (!this.groups.has(mat)) this.groups.set(mat, { pos: [], nrm: [], uv: [], col: [] });
    return this.groups.get(mat);
  }

  // Temporarily transform everything added (rotation / translation)
  setTransform(m) {
    this.matrix = m;
    this.nmatrix = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
  }

  // One quad: 4 corners (counter-clockwise seen from the front)
  quad(mat, p0, p1, p2, p3, n, uvs, col) {
    const g = this.g(mat);
    const pts = [p0, p1, p2, p0, p2, p3];
    const tuv = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]];
    for (let i = 0; i < 6; i++) {
      _v.set(pts[i][0], pts[i][1], pts[i][2]);
      _n.set(n[0], n[1], n[2]);
      if (this.matrix) { _v.applyMatrix4(this.matrix); _n.applyMatrix3(this.nmatrix).normalize(); }
      g.pos.push(_v.x, _v.y, _v.z); g.nrm.push(_n.x, _n.y, _n.z);
      g.uv.push(tuv[i][0], tuv[i][1]); g.col.push(col[0], col[1], col[2]);
    }
  }

  tri(mat, p0, p1, p2, col, uvs = [[0, 0], [1, 0], [0.5, 1]]) {
    const g = this.g(mat);
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), c = new THREE.Vector3(...p2);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    for (const [p, uv] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]]]) {
      _v.copy(p); _n.copy(n);
      if (this.matrix) { _v.applyMatrix4(this.matrix); _n.applyMatrix3(this.nmatrix).normalize(); }
      g.pos.push(_v.x, _v.y, _v.z); g.nrm.push(_n.x, _n.y, _n.z); g.uv.push(uv[0], uv[1]); g.col.push(col[0], col[1], col[2]);
    }
  }

  // Axis-aligned box with world-space UVs (1 texture repeat per metre * uvs)
  box(mat, X0, y0, Z0, X1, y1, Z1, col, { uvs = 1, faces = 63, colTop = null } = {}) {
    const s = uvs;
    // positions stay in world space; uv coordinates use local (origin-relative) values
    const ox = this.matrix ? 0 : this.ox, oz = this.matrix ? 0 : this.oz;
    const x0 = X0 - ox, x1 = X1 - ox, z0 = Z0 - oz, z1 = Z1 - oz;
    const P = (x, y, z) => [x + ox, y, z + oz];
    const top = colTop || col;
    if (faces & 1) this.quad(mat, P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), [1, 0, 0], [[z1 * s, y0 * s], [z0 * s, y0 * s], [z0 * s, y1 * s], [z1 * s, y1 * s]], col); // +x
    if (faces & 2) this.quad(mat, P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [-1, 0, 0], [[z0 * s, y0 * s], [z1 * s, y0 * s], [z1 * s, y1 * s], [z0 * s, y1 * s]], col); // -x
    if (faces & 4) this.quad(mat, P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), [0, 1, 0], [[x0 * s, z1 * s], [x1 * s, z1 * s], [x1 * s, z0 * s], [x0 * s, z0 * s]], top); // +y
    if (faces & 8) this.quad(mat, P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), [0, -1, 0], [[x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]], col); // -y
    if (faces & 16) this.quad(mat, P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, 0, 1], [[x0 * s, y0 * s], [x1 * s, y0 * s], [x1 * s, y1 * s], [x0 * s, y1 * s]], col); // +z
    if (faces & 32) this.quad(mat, P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), [0, 0, -1], [[x1 * s, y0 * s], [x0 * s, y0 * s], [x0 * s, y1 * s], [x1 * s, y1 * s]], col); // -z
  }

  // Box centred at (cx, cy, cz), rotated around Y
  rbox(mat, cx, cy, cz, sx, sy, sz, rotY, col, opts) {
    const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(cx, cy, cz);
    const prev = this.matrix;
    this.setTransform(prev ? prev.clone().multiply(m) : m);
    this.box(mat, -sx / 2, -sy / 2, -sz / 2, sx / 2, sy / 2, sz / 2, col, opts);
    this.setTransform(prev);
  }

  // Vertical cylinder / cone (radius r0 at bottom, r1 at top), n sides
  cyl(mat, cx, y0, cz, r0, y1, r1, n, col, { colTop = null, cap = true, uvs = 1 } = {}) {
    const ct = colTop || col;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p0 = [cx + c0 * r0, y0, cz + s0 * r0], p1 = [cx + c1 * r0, y0, cz + s1 * r0];
      const p2 = [cx + c1 * r1, y1, cz + s1 * r1], p3 = [cx + c0 * r1, y1, cz + s0 * r1];
      const am = (a0 + a1) / 2;
      const slope = (r0 - r1) / Math.max(0.001, y1 - y0);
      const nn = new THREE.Vector3(Math.cos(am), slope, Math.sin(am)).normalize();
      const u0 = (i / n) * uvs * 2, u1 = ((i + 1) / n) * uvs * 2;
      if (r1 > 0.001) this.quad(mat, p1, p0, p3, p2, [nn.x, nn.y, nn.z], [[u1, y0 * uvs], [u0, y0 * uvs], [u0, y1 * uvs], [u1, y1 * uvs]], col);
      else this.tri(mat, p1, p0, [cx, y1, cz], col);
      if (cap && r1 > 0.001) this.tri(mat, [cx, y1, cz], p2, p3, ct);
    }
  }

  // Low-poly blob (squashed octahedron-ish sphere) for canopies, bushes, rocks
  blob(mat, cx, cy, cz, rx, ry, rz, col, rand, jitter = 0.18, detail = 1) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const pos = geo.attributes.position;
    // jitter vertices consistently (shared positions)
    const map = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      if (!map.has(k)) map.set(k, 1 + (rand() - 0.5) * jitter * 2);
      const j = map.get(k);
      pos.setXYZ(i, cx + pos.getX(i) * rx * j, cy + pos.getY(i) * ry * j, cz + pos.getZ(i) * rz * j);
    }
    const g = this.g(mat);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      n.subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
      // lighter on top, darker underneath
      const shadeF = 0.75 + Math.max(-0.25, n.y) * 0.35;
      for (const p of [a, b, c]) {
        _v.copy(p); _n.copy(n);
        if (this.matrix) { _v.applyMatrix4(this.matrix); _n.applyMatrix3(this.nmatrix).normalize(); }
        g.pos.push(_v.x, _v.y, _v.z); g.nrm.push(_n.x, _n.y, _n.z);
        g.uv.push(p.x * 0.7 + p.z * 0.3, p.y * 0.7);
        g.col.push(col[0] * shadeF, col[1] * shadeF, col[2] * shadeF);
      }
    }
    geo.dispose();
  }

  geometries() {
    const out = [];
    for (const [mat, g] of this.groups) {
      if (!g.pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3));
      geo.computeBoundingSphere();
      out.push({ mat, geo });
    }
    return out;
  }

  // Build meshes into a group
  build({ castShadow = true, receiveShadow = true } = {}) {
    const group = new THREE.Group();
    for (const { mat, geo } of this.geometries()) {
      const m = new THREE.Mesh(geo, typeof mat === 'string' ? MAT[mat] : mat);
      m.castShadow = castShadow && mat !== 'glass';
      m.receiveShadow = receiveShadow;
      group.add(m);
    }
    return group;
  }
}
