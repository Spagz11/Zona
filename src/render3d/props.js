// Static props: wrecked cars, power poles and wires, wells, fences, hunting
// stands, and outdoor junk like trash bags, tires and firewood.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { S } from '../world/tiles.js';
import { mulberry32 } from '../rng.js';
import { MAT } from './materials.js';
import { TCHUNK } from './terrain.js';

// typical faded Soviet car colours: beige, white, sky blue, cherry, olive green, yellow
const CAR_COLORS = ['#c4b089', '#d6d4ca', '#7f9db4', '#6e2626', '#5a6e4e', '#c9a64a'];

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

// UAZ-452 "bukhanka" van: army olive, or white with red crosses as an ambulance
function vanMesh(car, y) {
  const m = new Mesher();
  const P = MAT.gunPoly;
  const body = color(car.ambulance ? '#dcdcd2' : '#56603e'), dk = color('#151515'), glass = [1, 1, 1], red = color('#b0201a');
  // rounded loaf shape: lower body, stepped roof, short nose
  m.box(P, -0.97, 0.42, -2.0, 0.97, 1.55, 2.2, body);
  m.box(P, -0.92, 1.55, -1.6, 0.92, 2.05, 2.15, body);
  m.box(P, -0.92, 1.0, -2.2, 0.92, 1.55, -2.0, body);
  m.setTransform(new THREE.Matrix4().makeRotationX(0.35).setPosition(0, 1.55, -1.82));
  m.box(P, -0.92, 0, -0.18, 0.92, 0.5, 0.0, body);
  m.box('glass', -0.85, 0.04, -0.19, 0.85, 0.46, -0.17, glass);
  m.setTransform(null);
  for (const sx of [-1, 1]) {
    m.box('glass', sx * 0.975 - 0.01, 1.2, -1.6, sx * 0.975 + 0.01, 1.85, -0.9, glass);
    for (const z of [-0.3, 0.5, 1.3]) m.box('glass', sx * 0.975 - 0.01, 1.35, z, sx * 0.975 + 0.01, 1.85, z + 0.6, glass);
    if (car.ambulance) { m.box(P, sx * 0.98 - 0.01, 0.75, 0.35, sx * 0.98 + 0.01, 1.25, 0.55, red); m.box(P, sx * 0.98 - 0.01, 0.9, 0.2, sx * 0.98 + 0.01, 1.1, 0.7, red); m.box(P, sx * 0.98 - 0.01, 0.6, -2.0, sx * 0.98 + 0.01, 0.7, 2.2, red); }
  }
  m.box(P, -0.5, 0.6, -2.21, 0.5, 0.95, -2.19, color('#2a2a28'));
  for (const x of [-0.7, 0.7]) { m.setTransform(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.85, -2.2)); m.cyl(P, 0, -0.03, 0, 0.1, 0.0, 0.1, 10, color('#e8e6d8')); m.setTransform(null); }
  m.box(P, -1.0, 0.4, -2.3, 1.0, 0.55, -2.18, dk); m.box(P, -1.0, 0.4, 2.2, 1.0, 0.55, 2.32, dk);
  if (car.ambulance) { m.box(P, -0.3, 2.05, -1.4, 0.3, 2.2, -1.1, color('#3050c0')); }
  for (const [wx, wz] of [[-0.85, -1.35], [0.85, -1.35], [-0.85, 1.35], [0.85, 1.35]]) { m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(wx, 0.4, wz)); m.cyl('grit', 0, -0.13, 0, 0.4, 0.13, 0.4, 12, dk); m.setTransform(null); }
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

// Lada-style Soviet sedan (VAZ "Zhiguli" proportions): long bonnet and boot, upright
// greenhouse with thin pillars, chrome bumpers, round headlights, wheel arches.
export function carMesh(car, y) {
  if (car.van) return vanMesh(car, y);
  if (car.military) return truckMesh(car, y);
  const m = new Mesher();
  const burnt = car.variant >= CAR_COLORS.length;
  const rand = mulberry32(car.variant * 31 + Math.floor(car.x * 7));
  const PAINT = MAT.gunPoly;
  const body = burnt ? color('#3a3430') : color(CAR_COLORS[car.variant]);
  const glass = [1, 1, 1], chrome = color(burnt ? '#2a2a28' : '#b8bab8'), black = color('#121314'), trim = color('#2a2b2c');
  const L = 2.05, W = 0.81;            // half length / half width
  // lower body (sills to waistline), slightly tapered ends
  m.box(PAINT, -W, 0.3, -L + 0.12, W, 0.86, L - 0.1, body);
  m.box(PAINT, -W + 0.04, 0.34, -L, W - 0.04, 0.8, -L + 0.12, body);
  m.box(PAINT, -W + 0.04, 0.34, L - 0.1, W - 0.04, 0.84, L, body);
  // bonnet and boot lids (slightly raised panels)
  m.box(PAINT, -W + 0.06, 0.86, -L + 0.08, W - 0.06, 0.9, -0.62, body.map((v) => v * 1.04));
  m.box(PAINT, -W + 0.06, 0.86, 0.98, W - 0.06, 0.92, L - 0.06, body.map((v) => v * 1.04));
  // greenhouse: pillars, roof, and glass set just inside
  const cab = [[-0.62, 0.9], [0.98, 0.9]], top = 1.36;
  m.box(PAINT, -W + 0.1, top, -0.3, W - 0.1, top + 0.05, 0.78, body);                         // roof
  for (const sx of [-1, 1]) {
    m.box(PAINT, sx * (W - 0.12) - 0.035, 0.9, -0.62, sx * (W - 0.12) + 0.035, top, -0.3 - 0.02, body);   // A pillar (slanted look)
    m.box(PAINT, sx * (W - 0.1) - 0.035, 0.9, 0.2, sx * (W - 0.1) + 0.035, top, 0.27, body);            // B pillar
    m.box(PAINT, sx * (W - 0.1) - 0.05, 0.9, 0.72, sx * (W - 0.1) + 0.05, top, 0.98, body);              // C pillar
    m.box('glass', sx * (W - 0.11) - 0.01, 0.92, -0.58, sx * (W - 0.11) + 0.01, top - 0.02, 0.72, glass); // side windows
    m.box(PAINT, sx * W - 0.012, 0.6, -1.2, sx * W + 0.012, 0.64, 1.6, chrome);                           // side moulding
    m.box(PAINT, sx * (W + 0.05) - 0.03, 0.92, -0.58, sx * (W + 0.05) + 0.03, 1.0, -0.48, black);         // mirror
  }
  m.setTransform(new THREE.Matrix4().makeRotationX(0.5).setPosition(0, 0.9, -0.48));
  m.box('glass', -W + 0.12, 0, -0.01, W - 0.12, 0.52, 0.01, glass);                           // windscreen (raked)
  m.setTransform(null);
  m.setTransform(new THREE.Matrix4().makeRotationX(-0.45).setPosition(0, 0.92, 0.88));
  m.box('glass', -W + 0.12, 0, -0.01, W - 0.12, 0.5, 0.01, glass);                            // rear window
  m.setTransform(null);
  m.box(PAINT, -W + 0.15, 0.6, -0.5, W - 0.15, 0.9, 0.9, color('#2a2420'));                   // interior shadow
  // wheel arches (dark) and wheels with hubcaps
  for (const [wx, wz] of [[-1, -1.28], [1, -1.28], [-1, 1.25], [1, 1.25]]) {
    m.box('grit', wx * W - 0.02, 0.3, wz - 0.42, wx * W + 0.02, 0.72, wz + 0.42, black);
    const mat = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(wx * (W - 0.1), 0.3, wz);
    m.setTransform(mat);
    m.cyl('grit', 0, -0.11, 0, 0.3, 0.11, 0.3, 12, color('#161616'));
    m.cyl(PAINT, 0, 0.11 * wx, 0, 0.16, 0.115 * wx, 0.16, 10, burnt ? black : color('#a8aaa8'));
    m.setTransform(null);
  }
  // front: grille, round twin headlights, chrome bumper with over-riders
  m.box(PAINT, -0.5, 0.56, -L - 0.01, 0.5, 0.76, -L + 0.02, trim);
  for (let i = 0; i < 4; i++) m.box(PAINT, -0.48, 0.58 + i * 0.05, -L - 0.02, 0.48, 0.6 + i * 0.05, -L, chrome);
  for (const x of [-0.66, -0.52, 0.52, 0.66]) {
    m.setTransform(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.66, -L));
    m.cyl(PAINT, 0, -0.03, 0, 0.065, 0.0, 0.065, 10, burnt ? trim : color('#e8e6d8'));
    m.setTransform(null);
  }
  m.box(PAINT, -W + 0.02, 0.36, -L - 0.1, W - 0.02, 0.48, -L + 0.02, chrome);
  for (const x of [-0.35, 0.35]) m.box(PAINT, x - 0.04, 0.33, -L - 0.12, x + 0.04, 0.56, -L - 0.08, chrome);
  m.box(PAINT, -0.26, 0.38, -L - 0.11, 0.26, 0.5, -L - 0.1, color('#e8e6dc'));                // number plate
  // back: tail lights, bumper, plate
  for (const sx of [-1, 1]) { m.box(PAINT, sx * 0.72 - 0.14, 0.6, L - 0.01, sx * 0.72 + 0.14, 0.78, L + 0.01, color(burnt ? '#2a1a18' : '#8a1a14')); m.box(PAINT, sx * 0.72 - 0.14, 0.56, L - 0.01, sx * 0.72 + 0.14, 0.6, L + 0.01, color('#c8a040')); }
  m.box(PAINT, -W + 0.02, 0.36, L - 0.02, W - 0.02, 0.48, L + 0.1, chrome);
  m.box(PAINT, -0.26, 0.5, L + 0.01, 0.26, 0.62, L + 0.02, color('#e8e6dc'));
  // rust and dirt patches along the sills and wheel arches
  const rust = color('#6a3e22');
  for (let i = 0; i < (burnt ? 14 : 5); i++) { const sx = rand() < 0.5 ? -1 : 1, z = -L + rand() * 2 * L, h = 0.06 + rand() * 0.15; m.box(PAINT, sx * W - 0.013, 0.31, z, sx * W + 0.013, 0.31 + h, z + 0.15 + rand() * 0.3, rust); }
  if (burnt) for (let i = 0; i < 8; i++) { const x = -0.6 + rand() * 1.2, z = -1.8 + rand() * 3.4; m.box(PAINT, x, 0.905, z, x + 0.2 + rand() * 0.3, 0.915, z + 0.2 + rand() * 0.3, rust); }
  const g = m.build();
  g.position.set(car.x, y + (burnt ? -0.12 : 0), car.y);
  g.rotation.y = -(car.angle * Math.PI) / 180;
  if (burnt || rand() < 0.3) g.rotation.z = (rand() - 0.5) * 0.06;     // a flat tyre or two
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

// Traditional Russian village well: a square log frame, two posts with a little
// gable roof, a winch drum with a crank, and a bucket on the rim
export function wellMesh(x, y, z) {
  const m = new Mesher();
  const log = color('#8a6a4a'), dark = color('#4a3a2a'), roofC = color('#5a6a5a');
  // log frame: alternating rounds of logs, ends crossing at the corners
  for (let k = 0; k < 7; k++) {
    const yy = k * 0.14 + 0.07, along = k % 2 === 0;
    for (const side of [-1, 1]) {
      const mat = along ? new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, yy, side * 0.5) : new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(side * 0.5, yy, 0);
      m.setTransform(mat);
      m.cyl('wood', 0, -0.68, 0, 0.075, 0.68, 0.075, 7, log.map((v) => v * (0.9 + (k % 3) * 0.06)), { colTop: color('#b09070') });
      m.setTransform(null);
    }
  }
  m.box('grit', -0.42, 0.85, -0.42, 0.42, 0.86, 0.42, color('#0c0e10'));        // the dark water shaft
  // posts and roof
  for (const s of [-1, 1]) m.box('wood', s * 0.62 - 0.06, 0, -0.06, s * 0.62 + 0.06, 2.0, 0.06, dark);
  for (const s of [-1, 1]) {
    const rm = new THREE.Matrix4().makeRotationX(s * 0.62).setPosition(0, 2.18, s * 0.33);
    m.setTransform(rm);
    m.box('wood', -0.85, -0.02, -0.42, 0.85, 0.02, 0.42, roofC);
    m.setTransform(null);
  }
  for (const s of [-1, 1]) { m.tri('wood', [s * 0.8, 1.92, -0.66], [s * 0.8, 1.92, 0.66], [s * 0.8, 2.45, 0], dark); m.tri('wood', [s * 0.8, 1.92, 0.66], [s * 0.8, 1.92, -0.66], [s * 0.8, 2.45, 0], dark); }
  // winch drum, crank, chain and bucket
  const drum = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 1.45, 0);
  m.setTransform(drum); m.cyl('wood', 0, -0.56, 0, 0.11, 0.56, 0.11, 8, log); m.setTransform(null);
  m.box('grit', 0.62, 1.42, -0.02, 0.85, 1.48, 0.02, color('#3a3a38'));
  m.box('grit', 0.82, 1.2, -0.02, 0.86, 1.48, 0.02, color('#3a3a38'));
  m.box('grit', -0.01, 1.0, -0.01, 0.01, 1.34, 0.01, color('#5a5a58'));
  m.cyl(MAT.car, 0.3, 0.98, 0.32, 0.13, 1.22, 0.15, 10, color('#8a8e8a'));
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
  const m = new Mesher().origin(cx * TCHUNK, cy * TCHUNK);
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
  const pg = world.pageXY ? world.pageXY(x0, y0) : null;
  for (const p of pg ? pg.props3d : []) {
    if (p.x < x0 || p.x >= x0 + TCHUNK || p.y < y0 || p.y >= y0 + TCHUNK) continue;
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
  // 20 ft shipping container: painted corrugated steel, door end with locking bars
  const col = color(c.color).map((v) => v * 1.6), P = MAT.gunPoly;
  m.box(P, -3.0, 0, -1.2, 3.0, 2.55, 1.2, col);
  for (let i = -2.8; i <= 2.8; i += 0.3) { m.box(P, i, 0.1, -1.235, i + 0.13, 2.45, -1.2, col.map((v) => v * 0.82)); m.box(P, i, 0.1, 1.2, i + 0.13, 2.45, 1.235, col.map((v) => v * 0.82)); }
  m.box(P, -3.04, 0, -1.24, -2.9, 2.6, 1.24, col.map((v) => v * 0.7)); m.box(P, 2.9, 0, -1.24, 3.04, 2.6, 1.24, col.map((v) => v * 0.7));
  for (const z of [-0.8, -0.35, 0.35, 0.8]) m.box(P, 3.04, 0.1, z - 0.025, 3.07, 2.45, z + 0.025, color('#2a2a28'));
  for (let i = 0; i < 4; i++) m.box(P, -2.5 + i * 1.4, 2.0, -1.24, -2.1 + i * 1.4, 2.5, -1.236, color('#6a3e22'));   // rust streaks
  const g = m.build();
  g.position.set(c.x, y, c.z);
  g.rotation.y = c.rot ? Math.PI / 2 : 0;
  return g;
}
export function tankMesh(t, y) {
  const m = new Mesher();
  m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 1.4, 0));
  m.cyl(MAT.gunPoly, 0, -2.9, 0, 1.15, 2.9, 1.15, 16, color('#b8bcb4'), { colTop: color('#a8aca4') });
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
