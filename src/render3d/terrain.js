// Terrain: a heightmapped mesh in 32 m chunks. A shader blends photographic
// ground textures (meadow, forest floor, mud, gravel, asphalt, soil,
// concrete) using per-vertex weights, sharpening the borders with the
// textures' own detail so edges look natural rather than blurry.

import * as THREE from '../../lib/three.module.min.js';
import { G, NATURAL } from '../world/tiles.js';
import { buildGroundTiles } from '../render/art.js';
import { TEX } from './textures.js';
import { Mesher } from './mesher.js';

export const TCHUNK = 32;

let terrainMat = null;
function material() {
  if (terrainMat) return terrainMat;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const U = {
    tG: TEX.grass, tG2: TEX.grass2, tF: TEX.forest, tF2: TEX.forest2, tD: TEX.dirt,
    tGr: TEX.gravel, tA: TEX.asphalt, tS: TEX.soil, tC: TEX.concrete, tSa: TEX.sand,
  };
  m.onBeforeCompile = (sh) => {
    for (const [k, v] of Object.entries(U)) sh.uniforms[k] = { value: v };
    sh.vertexShader = 'attribute vec4 splatA;\nattribute vec4 splatB;\nvarying vec4 vA;\nvarying vec4 vB;\nvarying vec3 vW;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = splatA; vB = splatB; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D tG, tG2, tF, tF2, tD, tGr, tA, tS, tC, tSa;\nvarying vec4 vA;\nvarying vec4 vB;\nvarying vec3 vW;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', `
        vec2 p = vW.xz;
        float macro = texture2D(tG2, p * 0.011).g;
        // the grass photos are brown/tan: keep their detail (brightness) but give them
        // the colour of real meadow grass - muted olive green, with drier yellow patches
        const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
        vec3 g1 = texture2D(tG, p * 0.21).rgb, g2 = texture2D(tG2, p * 0.16).rgb;
        g1 = vec3(0.105, 0.135, 0.045) * (dot(g1, LW) / 0.052);
        g2 = vec3(0.15, 0.15, 0.065) * (dot(g2, LW) / 0.235);
        vec3 g = mix(g1, g2, smoothstep(0.35, 0.65, macro) * 0.6);
        g *= 0.85 + 0.3 * texture2D(tF2, p * 0.007).g;
        vec3 f = mix(texture2D(tF, p * 0.19).rgb, texture2D(tF2, p * 0.14).rgb, smoothstep(0.2, 0.6, texture2D(tF2, p * 0.009).r));
        vec3 d = texture2D(tD, p * 0.24).rgb;
        vec3 gr = texture2D(tGr, p * 0.3).rgb;
        vec3 a = texture2D(tA, vec2(p.x * 0.18, p.y * 0.18)).rgb * 0.62;
        vec3 so = texture2D(tS, p * 0.3).rgb;
        vec3 c = texture2D(tC, p * 0.25).rgb;
        vec3 sa = texture2D(tSa, p * 0.2).rgb;
        const vec3 L = vec3(0.33);
        vec4 wA = vA * vec4(dot(g, L) + 0.35, dot(f, L) + 0.35, dot(d, L) + 0.35, dot(gr, L) + 0.35);
        vec4 wB = vB * vec4(dot(a, L) + 0.35, dot(so, L) + 0.35, dot(c, L) + 0.35, dot(sa, L) + 0.35);
        wA = wA * wA * wA * wA; wB = wB * wB * wB * wB;
        float sum = dot(wA, vec4(1.0)) + dot(wB, vec4(1.0)) + 1e-5;
        vec3 col = (g * wA.x + f * wA.y + d * wA.z + gr * wA.w + a * wB.x + so * wB.y + c * wB.z + sa * wB.w) / sum;
        diffuseColor.rgb *= col * 1.05;
      `);
  };
  m.customProgramCacheKey = () => 'terrain-splat';
  terrainMat = m;
  return m;
}

// Which texture slot a ground type uses: [grass, forest, dirt, gravel, asphalt, soil, concrete]
const SLOT = {
  [G.GRASS]: 0, [G.FOREST]: 1, [G.DIRT]: 2, [G.GRAVEL]: 3, [G.ASPHALT]: 4, [G.GARDEN]: 5, [G.CONCRETE]: 6,
  [G.FLOOR_WOOD]: 6, [G.FLOOR_TILE]: 6, [G.FLOOR_CONCRETE]: 6, [G.FLOOR_LINO]: 6, [G.WATER]: 7, [G.SAND]: 7,
};

export class Terrain {
  constructor(world) {
    this.world = world;
    this.tiles = buildGroundTiles();   // still used by a few 2D helpers
    this.paint = new THREE.MeshLambertMaterial({ color: 0xc8c6b8, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }

  buildChunk(cx, cy) {
    const w = this.world, N = w.width;
    const x0 = cx * TCHUNK, y0 = cy * TCHUNK;
    const n = TCHUNK + 1;
    const pos = new Float32Array(n * n * 3), sa = new Float32Array(n * n * 4), sb = new Float32Array(n * n * 4);
    const wts = new Float32Array(8);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const vx = Math.min(N, x0 + i), vy = Math.min(N, y0 + j);
      const k = j * n + i;
      pos[k * 3] = x0 + i; pos[k * 3 + 1] = w.heightAt(vx, vy); pos[k * 3 + 2] = y0 + j;
      wts.fill(0);
      for (const [tx, ty] of [[vx - 1, vy - 1], [vx, vy - 1], [vx - 1, vy], [vx, vy]]) {
        if (!w.inBounds(tx, ty)) { wts[1] += 0.25; continue; }
        const g = w.ground[w.idx(tx, ty)];
        if (NATURAL.has(g)) {
          const f = Math.max(0, Math.min(1, (w.forestField(tx + 0.5, ty + 0.5) - 0.3) / 0.4));
          wts[0] += 0.25 * (1 - f); wts[1] += 0.25 * f;
        } else wts[SLOT[g] ?? 0] += 0.25;
      }
      sa.set([wts[0], wts[1], wts[2], wts[3]], k * 4);
      sb.set([wts[4], wts[5], wts[6], wts[7]], k * 4);
    }
    const idx = [];
    for (let j = 0; j < TCHUNK; j++) for (let i = 0; i < TCHUNK; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('splatA', new THREE.BufferAttribute(sa, 4));
    geo.setAttribute('splatB', new THREE.BufferAttribute(sb, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material());
    mesh.receiveShadow = true;

    // Road paint and helipad markings
    const page = w.pageXY ? w.pageXY(x0, y0) : null;
    const decals = page ? page.decals.filter((d) => d.x >= x0 && d.x < x0 + TCHUNK && d.y >= y0 && d.y < y0 + TCHUNK) : null;
    let paintMesh = null;
    if (decals) {
      const m = new Mesher();
      const c = [1, 1, 1];
      for (const d of decals) {
        if (d.type === 'dash') {
          const a = d.angle || 0, ca = Math.cos(a), sa = Math.sin(a);
          const ex = ca * d.len / 2, ez = sa * d.len / 2, wx = -sa * 0.07, wz = ca * 0.07;
          const h0 = w.heightAt(d.x - ex, d.y - ez) + 0.03, h1 = w.heightAt(d.x + ex, d.y + ez) + 0.03;
          m.quad(this.paint, [d.x - ex - wx, h0, d.y - ez - wz], [d.x - ex + wx, h0, d.y - ez + wz], [d.x + ex + wx, h1, d.y + ez + wz], [d.x + ex - wx, h1, d.y + ez - wz], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
        } else if (d.type === 'rect') {
          // painted rectangle (runway and taxiway markings)
          const a = d.angle || 0, ca = Math.cos(a), sa = Math.sin(a);
          const ex = ca * d.l / 2, ez = sa * d.l / 2, wx = -sa * d.w / 2, wz = ca * d.w / 2;
          const h0 = w.heightAt(d.x - ex, d.y - ez) + 0.035, h1 = w.heightAt(d.x + ex, d.y + ez) + 0.035;
          const col = d.col === 'yellow' ? [1.1, 0.85, 0.2] : c;
          m.quad(this.paint, [d.x - ex - wx, h0, d.y - ez - wz], [d.x - ex + wx, h0, d.y - ez + wz], [d.x + ex + wx, h1, d.y + ez + wz], [d.x + ex - wx, h1, d.y + ez - wz], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], col);
        } else if (d.type === 'helipad') {
          const h = w.heightAt(d.x, d.y) + 0.03;
          for (let s = 0; s < 32; s++) {
            const a0 = (s / 32) * Math.PI * 2, a1 = ((s + 1) / 32) * Math.PI * 2;
            const r0 = 6.2, r1 = 6.7;
            m.quad(this.paint, [d.x + Math.cos(a0) * r0, h, d.y + Math.sin(a0) * r0], [d.x + Math.cos(a0) * r1, h, d.y + Math.sin(a0) * r1], [d.x + Math.cos(a1) * r1, h, d.y + Math.sin(a1) * r1], [d.x + Math.cos(a1) * r0, h, d.y + Math.sin(a1) * r0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
          }
          for (const [qx0, qz0, qx1, qz1] of [[-2, -3, -1.2, 3], [1.2, -3, 2, 3], [-1.2, -0.4, 1.2, 0.4]]) {
            m.quad(this.paint, [d.x + qx0, h, d.y + qz1], [d.x + qx1, h, d.y + qz1], [d.x + qx1, h, d.y + qz0], [d.x + qx0, h, d.y + qz0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
          }
        }
      }
      paintMesh = m.build({ castShadow: false });
      mesh.add(paintMesh);
    }
    mesh.userData.dispose = () => { geo.dispose(); if (paintMesh) paintMesh.traverse((o) => o.geometry && o.geometry.dispose()); };
    return mesh;
  }
}
