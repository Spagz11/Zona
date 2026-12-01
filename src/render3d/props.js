// Static props: wrecked cars, power poles and wires, wells, fences, hunting
// stands, and outdoor junk like trash bags, tires and firewood.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { S } from '../world/tiles.js';
import { mulberry32 } from '../rng.js';
import { MAT } from './materials.js';
import { TCHUNK } from './terrain.js';

const CAR_COLORS = ['#5d6b5a', '#7a6e52', '#4c5a6e', '#7d4038', '#8a8a82', '#6a5a3e'];

// Army truck: cab plus a canvas-covered cargo bed
function truckMesh(car, y) {
  const m = new Mesher();
  const MIL = MAT.military, CAN = MAT.canvas;
  const olive = color('#4a5236'), dark = color('#2e3224'), canvas = color('#5a6040');
  m.box('grit', -1.1, 0.7, -2.9, 1.1, 1.1, 2.9, dark);
  m.box(MIL, -1.05, 1.1, -2.9, 1.05, 2.3, -1.6, [1, 1, 1]);
  m.box('grit', -0.95, 1.6, -2.93, 0.95, 2.1, -2.9, color('#25313a'));
  m.box(MIL, -1.1, 1.1, -1.5, 1.1, 1.5, 2.9, [1, 1, 1]);
  m.box(CAN, -1.15, 1.5, -1.5, 1.15, 2.7, 2.9, [0.62, 0.7, 0.5]);
  for (const [wx, wz] of [[-1.05, -2.1], [1.05, -2.1], [-1.05, 1.0], [1.05, 1.0], [-1.05, 2.2], [1.05, 2.2]]) {
    const mat = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(wx, 0.5, wz);
    m.setTransform(mat);
    m.cyl('grit', 0, -0.18, 0, 0.5, 0.18, 0.5, 8, color('#151515'));
    m.setTransform(null);
  }
  const g = m.build();
  g.position.set(car.x, y, car.y);
  g.rotation.y = -(car.angle * Math.PI) / 180;
  return g;
}

export function sandbagMesh(s, y) {
  const m = new Mesher();
  const rand = mulberry32(Math.floor(s.x * 13 + s.z * 7));
  for (let row = 0; row < 3; row++) {
    const n = Math.round(s.len / 0.6);
    for (let i = 0; i < n; i++) {
      const x = -s.len / 2 + 0.3 + i * (s.len - 0.6) / Math.max(1, n - 1) + (row % 2 ? 0.15 : 0);
      if (x > s.len / 2 - 0.2) continue;
      m.blob('grit', x, 0.14 + row * 0.24, (rand() - 0.5) * 0.06, 0.32, 0.14, 0.24, color('#8a7a5a').map((v) => v * (0.85 + rand() * 0.25)), rand, 0.15, 0);
    }
  }
  const g = m.build();
  g.position.set(s.x, y, s.z);
  g.rotation.y = -s.angle;
  return g;
}

export function carMesh(car, y) {
  if (car.military) return truckMesh(car, y);
  const m = new Mesher();
  const burnt = car.variant >= CAR_COLORS.length;
  const body = color(burnt ? '#2e2a26' : CAR_COLORS[car.variant]);
  const glass = color(burnt ? '#111' : '#25313a');
  const rand = mulberry32(car.variant * 31 + Math.floor(car.x * 7));
  // long axis along local Z (front at -Z)
  m.box('grit', -0.85, 0.35, -2.1, 0.85, 0.95, 2.1, body);
  m.box('grit', -0.75, 0.95, -0.7, 0.75, 1.42, 1.05, body.map((v) => v * 1.05));
  // windows (slightly proud of the cabin)
  m.box('grit', -0.72, 1.0, -0.72, 0.72, 1.36, -0.69, glass);
  m.box('grit', -0.72, 1.0, 1.04, 0.72, 1.36, 1.07, glass);
  m.box('grit', -0.77, 1.0, -0.6, -0.74, 1.36, 0.95, glass);
  m.box('grit', 0.74, 1.0, -0.6, 0.77, 1.36, 0.95, glass);
  // wheels
  for (const [wx, wz] of [[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.35], [0.82, 1.35]]) {
    const mat = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(wx, 0.33, wz);
    m.setTransform(mat);
    m.cyl('grit', 0, -0.12, 0, 0.33, 0.12, 0.33, 8, color(burnt ? '#1a1a1a' : '#141414'));
    m.setTransform(null);
  }
  // lights and bumpers
  m.box('grit', -0.7, 0.6, -2.13, -0.4, 0.75, -2.1, color(burnt ? '#333' : '#d8d4b8'));
  m.box('grit', 0.4, 0.6, -2.13, 0.7, 0.75, -2.1, color(burnt ? '#333' : '#d8d4b8'));
  m.box('grit', -0.88, 0.35, -2.2, 0.88, 0.5, -2.1, color('#3a3a36'));
  m.box('grit', -0.88, 0.35, 2.1, 0.88, 0.5, 2.2, color('#3a3a36'));
  // rust patches
  for (let i = 0; i < (burnt ? 10 : 4); i++) m.box('grit', -0.6 + rand() * 1.0, 0.951, -2 + rand() * 1.2, -0.4 + rand() * 1.0, 0.955, -1.6 + rand() * 1.2, color('#6a4a2a'));
  const g = m.build();
  g.position.set(car.x, y + (burnt ? -0.15 : 0), car.y);
  g.rotation.y = -(car.angle * Math.PI) / 180;
  if (burnt) g.rotation.z = 0.03;
  return g;
}

export function poleMesh(x, y, z) {
  const m = new Mesher();
  m.cyl('grit', 0, -0.5, 0, 0.13, 7.6, 0.1, 6, color('#5a4530'));
  m.box('grit', -0.9, 7.0, -0.06, 0.9, 7.14, 0.06, color('#5a4530'));
  for (const x of [-0.75, 0.75]) m.cyl('grit', x, 7.14, 0, 0.04, 7.3, 0.04, 5, color('#9a9a90'));
  const g = m.build();
  g.position.set(x, y, z);
  return g;
}

export function wireLines(world, scene) {
  const pts = [];
  for (const [a, b] of world.wires) {
    const ax = a.tx + 0.5, az = a.ty + 0.5, bx = b.tx + 0.5, bz = b.ty + 0.5;
    const ay = world.heightAt(ax, az) + 7.28, by = world.heightAt(bx, bz) + 7.28;
    for (const off of [-0.75, 0.75]) {
      const N = 12;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        const sag = (t) => -Math.sin(t * Math.PI) * 0.8;
        pts.push(ax + off + (bx - ax) * t0, ay + (by - ay) * t0 + sag(t0), az + (bz - az) * t0);
        pts.push(ax + off + (bx - ax) * t1, ay + (by - ay) * t1 + sag(t1), az + (bz - az) * t1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x151715 }));
  scene.add(lines);
}

export function wellMesh(x, y, z) {
  const m = new Mesher();
  m.cyl('grit', 0, -0.3, 0, 0.75, 0.8, 0.75, 10, color('#7a776c'), { colTop: color('#6a675c') });
  m.cyl('grit', 0, 0.79, 0, 0.55, 0.81, 0.55, 10, color('#1a1e20'));
  for (const s of [-1, 1]) m.box('wood', s * 0.7 - 0.06, 0.8, -0.06, s * 0.7 + 0.06, 2.1, 0.06, color('#6a4b30'));
  m.box('wood', -0.85, 2.05, -0.5, 0.85, 2.15, 0.5, color('#5a4a3a'));
  m.box('wood', -0.75, 1.5, -0.04, 0.75, 1.58, 0.04, color('#4a3a2a'));
  const g = m.build();
  g.position.set(x, y, z);
  return g;
}

export function standMesh(s, groundY) {
  const m = new Mesher();
  const H = s.height;
  const wood = color('#b08a60'), dark = color('#8a6a48');
  for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) m.box('wood', lx - 0.07, -0.3, lz - 0.07, lx + 0.07, H + 1.9, lz + 0.07, dark);
  // cross bracing
  for (const lz of [-0.8, 0.8]) m.rbox('wood', 0, H * 0.5, lz, 1.9, 0.08, 0.06, 0, wood);
  // platform, railings, roof
  m.box('wood', -1.0, H - 0.08, -1.0, 1.0, H, 1.0, wood);
  for (const [x0, z0, x1, z1] of [[-1, -1, 1, -0.92], [-1, 0.92, 1, 1], [-1, -1, -0.92, 1]]) m.box('wood', x0, H, z0, x1, H + 0.9, z1, wood.map((v) => v * 0.9));
  m.box('wood', -1.15, H + 1.9, -1.15, 1.15, H + 2.0, 1.15, color('#4a5a3a'));
  // ladder on the +X side
  for (const lz of [-0.3, 0.3]) m.rbox('wood', 1.35, H / 2, lz, 0.08, H + 0.4, 0.08, 0, dark);
  for (let y = 0.3; y < H; y += 0.35) m.box('wood', 1.31, y, -0.3, 1.39, y + 0.05, 0.3, wood);
  const g = m.build();
  g.position.set(s.x, groundY, s.z);
  g.rotation.y = -s.angle;
  return g;
}

// Fences, junk props: built per terrain chunk
export function chunkProps(world, cx, cy) {
  const m = new Mesher();
  const x0 = cx * TCHUNK, y0 = cy * TCHUNK;
  const wood = color('#a8875f');
  for (let ty = y0; ty < y0 + TCHUNK; ty++) for (let tx = x0; tx < x0 + TCHUNK; tx++) {
    if (!world.inBounds(tx, ty) || world.struct[world.idx(tx, ty)] !== S.FENCE) continue;
    const conn = world.fenceConn(tx, ty);
    const y = world.heightAt(tx + 0.5, ty + 0.5);
    m.box('wood', tx + 0.44, y - 0.2, ty + 0.44, tx + 0.56, y + 1.15, ty + 0.56, wood.map((v) => v * 0.8));
    for (const ry of [0.35, 0.85]) {
      if (conn & 2) m.box('wood', tx + 0.5, y + ry, ty + 0.47, tx + 1, y + ry + 0.1, ty + 0.53, wood);
      if (conn & 8) m.box('wood', tx, y + ry, ty + 0.47, tx + 0.5, y + ry + 0.1, ty + 0.53, wood);
      if (conn & 4) m.box('wood', tx + 0.47, y + ry, ty + 0.5, tx + 0.53, y + ry + 0.1, ty + 1, wood);
      if (conn & 1) m.box('wood', tx + 0.47, y + ry, ty, tx + 0.53, y + ry + 0.1, ty + 0.5, wood);
    }
  }
  if (!world.props3dBuckets) {
    world.props3dBuckets = new Map();
    for (const p of world.props3d) {
      const k = `${Math.floor(p.x / TCHUNK)},${Math.floor(p.y / TCHUNK)}`;
      if (!world.props3dBuckets.has(k)) world.props3dBuckets.set(k, []);
      world.props3dBuckets.get(k).push(p);
    }
  }
  for (const p of world.props3dBuckets.get(`${cx},${cy}`) || []) {
    const r = mulberry32(Math.floor(p.r * 1e6));
    const y = world.heightAt(p.x, p.y);
    const b = world.buildingAt(Math.floor(p.x), Math.floor(p.y));
    const fy = b >= 0 && world.buildings[b].floorY ? world.buildings[b].floorY : y;
    switch (p.type) {
      case 'trashbag': m.blob('grit', p.x, fy + 0.22, p.y, 0.35, 0.28, 0.3, color('#1a1b1c'), r, 0.25, 0); break;
      case 'tire': {
        const mat = new THREE.Matrix4().makeRotationY(p.r * 6).setPosition(p.x, fy, p.y);
        m.setTransform(mat);
        m.cyl('grit', 0, 0, 0, 0.33, 0.22, 0.33, 10, color('#151515'), { colTop: color('#222') });
        m.setTransform(null);
        break;
      }
      case 'box': m.rbox('grit', p.x, fy + 0.18, p.y, 0.45, 0.36, 0.38, p.r * 6, color('#9a7c54')); break;
      case 'planks': for (let i = 0; i < 3; i++) m.rbox('wood', p.x + i * 0.12, fy + 0.03 + i * 0.03, p.y, 2.0, 0.04, 0.12, p.r * 6 + i * 0.1, color('#6a5034')); break;
      case 'firewood': {
        for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) {
          const mat = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(p.x - 0.35 + i * 0.22 + j * 0.11, fy + 0.11 + j * 0.2, p.y);
          m.setTransform(mat);
          m.cyl('grit', 0, -0.4, 0, 0.1, 0.4, 0.1, 6, color('#4a3a26'), { colTop: color('#a08060') });
          m.setTransform(null);
        }
        break;
      }
    }
  }
  const g = m.build();
  return g;
}

// ---- Military base props ---------------------------------------------------------
export function containerMesh(c, y) {
  const m = new Mesher();
  const col = color(c.color).map((v) => v * 1.9);
  m.box(MAT.car, -3.0, 0, -1.2, 3.0, 2.55, 1.2, col);
  for (let i = -2.8; i <= 2.8; i += 0.35) m.box(MAT.car, i, 0.1, -1.24, i + 0.12, 2.45, -1.2, col.map((v) => v * 0.85));
  for (let i = -2.8; i <= 2.8; i += 0.35) m.box(MAT.car, i, 0.1, 1.2, i + 0.12, 2.45, 1.24, col.map((v) => v * 0.85));
  const g = m.build();
  g.position.set(c.x, y, c.z);
  g.rotation.y = c.rot ? Math.PI / 2 : 0;
  return g;
}
export function tankMesh(t, y) {
  const m = new Mesher();
  m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 1.4, 0));
  m.cyl(MAT.car, 0, -2.9, 0, 1.15, 2.9, 1.15, 14, [1.5, 1.55, 1.4], { colTop: [1.3, 1.3, 1.2] });
  m.setTransform(null);
  for (const x of [-2, 0, 2]) m.box('grit', x - 0.15, 0, -0.9, x + 0.15, 0.6, 0.9, [0.5, 0.5, 0.48]);
  const g = m.build();
  g.position.set(t.x, y, t.z);
  return g;
}
export function barrierMesh(b, y) {
  const m = new Mesher();
  m.box('grit', -1, 0, -0.32, 1, 0.25, 0.32, [0.8, 0.8, 0.76]);
  m.box('grit', -1, 0.25, -0.16, 1, 0.85, 0.16, [0.8, 0.8, 0.76]);
  const g = m.build();
  g.position.set(b.x, y, b.z);
  g.rotation.y = b.angle;
  return g;
}
export function flagMesh(f, y) {
  const m = new Mesher();
  m.cyl('grit', 0, 0, 0, 0.06, 8, 0.04, 6, [0.9, 0.9, 0.88]);
  m.box(MAT.cloth, 0.05, 6.6, -0.01, 1.85, 7.8, 0.01, [1.4, 0.4, 0.3]);
  const g = m.build();
  g.position.set(f.x, y, f.z);
  return g;
}
