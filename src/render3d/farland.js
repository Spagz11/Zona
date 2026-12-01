// The distant landscape: one low-detail mesh of the whole 12.8 km map, painted
// with a texture of fields, forests, roads and rooftops. Wherever the detailed
// terrain is loaded the far mesh cuts itself out, so it only fills the distance.

import * as THREE from '../../lib/three.module.min.js';
import { MAP, coastAt } from '../world/plan.js';
import { OV_CELL, ovSample } from '../world/overview.js';
import { TCHUNK } from './terrain.js';
import { fbm } from '../rng.js';

const GRID = 256;           // 50 m between vertices
const MASK = 64;            // detailed chunks tracked around you (64 x 32 m = 2 km)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const canopyLift = (f) => 11 * smooth(0.3, 0.65, f);

export class FarLand {
  constructor(plan, ov) {
    this.plan = plan; this.ov = ov;
    this.mesh = new THREE.Mesh(this.geometry(), this.material());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.maskKey = '';
  }

  geometry() {
    const ov = this.ov, S = GRID, step = MAP / S;
    const pos = new Float32Array((S + 1) * (S + 1) * 3), uv = new Float32Array((S + 1) * (S + 1) * 2);
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
      const x = i * step, z = j * step, k = j * (S + 1) + i;
      const h = ovSample(ov, ov.h, x, z), f = ovSample(ov, ov.f, x, z);
      pos[k * 3] = x; pos[k * 3 + 1] = h + canopyLift(f) - 0.4; pos[k * 3 + 2] = z;
      uv[k * 2] = x / MAP; uv[k * 2 + 1] = 1 - z / MAP;
    }
    const idx = [];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = j * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // 1024 x 1024 painting of the map (12.5 m per pixel)
  paint() {
    const ov = this.ov, N = ov.N, P = this.plan;
    const small = document.createElement('canvas'); small.width = small.height = N;
    const sc = small.getContext('2d'), img = sc.createImageData(N, N);
    const grass = [104, 112, 64], meadow = [126, 120, 72], forest = [40, 54, 30], sand = [176, 160, 120], sea = [52, 70, 76];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, h = ov.h[k], f = ov.f[k];
      const wx = (x + 0.5) * OV_CELL, wz = (y + 0.5) * OV_CELL;
      let c;
      if (h < -1.5) c = sea;
      else if (wz > coastAt(wx) - 110 && h < 4) c = sand;
      else {
        const m = fbm(wx / 300, wz / 300, 5, 2);
        const g0 = grass.map((v, i) => v + (meadow[i] - v) * m);
        const t = smooth(0.25, 0.6, f);
        c = g0.map((v, i) => v + (forest[i] - v) * t);
      }
      // hill shading
      const hl = ov.h[y * N + Math.max(0, x - 1)], hr = ov.h[y * N + Math.min(N - 1, x + 1)];
      const hu = ov.h[Math.max(0, y - 1) * N + x];
      const shade = Math.max(0.7, Math.min(1.25, 1 + (hl - hr) * 0.018 + (hu - h) * 0.012));
      img.data[k * 4] = c[0] * shade; img.data[k * 4 + 1] = c[1] * shade; img.data[k * 4 + 2] = c[2] * shade; img.data[k * 4 + 3] = 255;
    }
    sc.putImageData(img, 0, 0);
    const T = 1024, s = T / MAP;
    const cv = document.createElement('canvas'); cv.width = cv.height = T;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small, 0, 0, T, T);
    const GC = { garden: '#5a4a34', concrete: '#7c7a72', gravel: '#8a8270', grass: null, asphalt: '#4a4a48', dirt: '#6e5e48' };
    for (const o of P.groundOps) { const col = GC[o.g]; if (!col) continue; ctx.fillStyle = col; ctx.fillRect(o.x0 * s, o.y0 * s, (o.x1 - o.x0) * s, (o.y1 - o.y0) * s); }
    const RC = { asphalt: '#55565a', gravel: '#8f876f', dirt: '#6f5f47' };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const type of ['dirt', 'gravel', 'asphalt']) for (const r of P.roads) {
      if (r.type !== type) continue;
      ctx.strokeStyle = RC[type]; ctx.lineWidth = Math.max(1, r.w * s * 1.3);
      ctx.beginPath(); r.pts.forEach(([x, z], i) => (i ? ctx.lineTo(x * s, z * s) : ctx.moveTo(x * s, z * s))); ctx.stroke();
    }
    for (const b of P.buildings) {
      ctx.fillStyle = ['#6a4a3e', '#5e5a56', '#4e5248', '#6e5040'][b.seed % 4];
      ctx.fillRect(b.x * s, b.y * s, Math.max(1, b.w * s), Math.max(1, b.h * s));
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  material() {
    const m = new THREE.MeshLambertMaterial({ map: this.paint() });
    this.maskData = new Uint8Array(MASK * MASK);
    this.maskTex = new THREE.DataTexture(this.maskData, MASK, MASK, THREE.RedFormat, THREE.UnsignedByteType);
    this.maskTex.magFilter = this.maskTex.minFilter = THREE.NearestFilter;
    this.maskTex.needsUpdate = true;
    this.uniforms = { uMask: { value: this.maskTex }, uMaskOrigin: { value: new THREE.Vector2(-1e6, -1e6) }, uMaskSize: { value: MASK * TCHUNK } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = 'varying vec3 vFW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvFW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vFW;\nuniform sampler2D uMask;\nuniform vec2 uMaskOrigin;\nuniform float uMaskSize;\n' +
        sh.fragmentShader.replace('void main() {', `void main() {
  vec2 mc = (vFW.xz - uMaskOrigin) / uMaskSize;
  if (mc.x > 0.0 && mc.y > 0.0 && mc.x < 1.0 && mc.y < 1.0 && texture2D(uMask, mc).r > 0.5) discard;`);
    };
    return m;
  }

  // mark which 32 m chunks have detailed terrain (the far mesh hides there)
  updateMask(chunks, px, pz) {
    const ox = Math.floor(px / TCHUNK) - MASK / 2, oz = Math.floor(pz / TCHUNK) - MASK / 2;
    const key = `${ox},${oz},${chunks.size},${this.version || 0}`;
    if (key === this.maskKey) return;
    this.maskKey = key;
    this.maskData.fill(0);
    for (const k of chunks.keys()) {
      const [cx, cy] = k.split(',').map(Number);
      const mx = cx - ox, my = cy - oz;
      if (mx >= 0 && my >= 0 && mx < MASK && my < MASK) this.maskData[my * MASK + mx] = 255;
    }
    this.uniforms.uMaskOrigin.value.set(ox * TCHUNK, oz * TCHUNK);
    this.maskTex.needsUpdate = true;
  }
}
