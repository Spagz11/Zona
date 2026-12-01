// Larger landmark props: harbour cranes, ships and boats, the lighthouse, aircraft
// wrecks, radar, windsock, fuel station canopy and pumps, Soviet water tower,
// silo, bus stop, graves, campfires, haystacks. Each has a builder (local
// coordinates, y = 0 at the ground) and collision footprints [x0, z0, x1, z1, height].

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { MAT } from './materials.js';

const C = color;
const rot = (m, ax, ay, az, x, y, z, fn) => { const prev = m.matrix; m.setTransform(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ax, ay, az, 'YXZ')).setPosition(x, y, z)); fn(); m.setTransform(prev); };
// a tube between two points (square section, cheap)
export function strut(m, mat, a, b, r, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  const prev = m.matrix;
  m.setTransform(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1)));
  m.box(mat, -r, -len / 2, -r, r, len / 2, r, col);
  m.setTransform(prev);
}
export function tube(m, mat, a, b, r, col, n = 8) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  const prev = m.matrix;
  m.setTransform(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)));
  m.cyl(mat, 0, 0, 0, r, len, r, n, col, { cap: true });
  m.setTransform(prev);
}

export const PROPS = {
  // HESCO barrier: four wire-mesh baskets filled with earth
  hesco: {
    rects: [[-2.2, -0.55, 2.2, 0.55, 1.4]],
    build(m) {
      const tan = C('#9c8a64'), wire = C('#5a5a52');
      for (let i = 0; i < 4; i++) {
        const x = -2.2 + i * 1.1;
        m.box(MAT.canvas, x + 0.02, 0, -0.55, x + 1.08, 1.37, 0.55, tan.map((v) => v * (0.92 + (i % 2) * 0.1)));
        for (const y of [0.35, 0.7, 1.05]) { m.box('grit', x, y, -0.565, x + 1.1, y + 0.02, -0.55, wire); m.box('grit', x, y, 0.55, x + 1.1, y + 0.02, 0.565, wire); }
        for (const xx of [0.0, 0.37, 0.73]) { m.box('grit', x + xx, 0, -0.565, x + xx + 0.02, 1.38, -0.55, wire); m.box('grit', x + xx, 0, 0.55, x + xx + 0.02, 1.38, 0.565, wire); }
        m.box(MAT.canvas, x + 0.05, 1.37, -0.5, x + 1.05, 1.42, 0.5, C('#6a5a3e'));
      }
    },
  },
  // Czech hedgehog anti-vehicle obstacle
  hedgehog: {
    rects: [[-0.7, -0.7, 0.7, 0.7, 1.2]],
    build(m) {
      const s = C('#3a3430');
      strut(m, MAT.car, [-0.75, 0.05, -0.4], [0.75, 1.2, 0.4], 0.07, s);
      strut(m, MAT.car, [0.75, 0.05, -0.4], [-0.75, 1.2, 0.4], 0.07, s);
      strut(m, MAT.car, [0, 0.05, 0.8], [0, 1.2, -0.8], 0.07, s);
    },
  },
  // portable floodlight mast with a generator
  floodlight: {
    rects: [[-0.9, -0.6, 0.9, 0.6, 7]],
    build(m) {
      const y = C('#c8a030'), dk = C('#2a2a28');
      m.box(MAT.car, -0.9, 0.25, -0.6, 0.9, 1.1, 0.6, y);
      for (const x of [-0.6, 0.6]) rot(m, 0, 0, Math.PI / 2, x, 0.25, 0.62, () => m.cyl('grit', 0, -0.06, 0, 0.25, 0.06, 0.25, 8, dk));
      m.box(MAT.car, -0.06, 1.1, -0.06, 0.06, 7, 0.06, C('#9a9a94'));
      m.box(MAT.car, -1.0, 6.8, -0.1, 1.0, 6.9, 0.1, C('#9a9a94'));
      for (const x of [-0.8, -0.27, 0.27, 0.8]) { m.box(MAT.car, x - 0.2, 6.9, -0.2, x + 0.2, 7.3, 0.1, dk); m.box('grit', x - 0.16, 6.95, -0.21, x + 0.16, 7.25, -0.2, C('#f0ecd8')); }
    },
  },
  // body bag (the field hospital is overwhelmed)
  bodybag: {
    rects: [],
    build(m) { m.box(MAT.gunPoly, -0.28, 0, -0.95, 0.28, 0.22, 0.95, C('#1c1e1c')); m.box(MAT.gunPoly, -0.02, 0.22, -0.9, 0.02, 0.23, 0.9, C('#7a7a74')); },
  },
  // stretcher / camp cot outside
  stretcher: {
    rects: [],
    build(m) { m.box(MAT.canvas, -0.3, 0.45, -1, 0.3, 0.5, 1, C('#5a6a4a')); for (const [x, z] of [[-0.28, -0.95], [0.28, -0.95], [-0.28, 0.95], [0.28, 0.95]]) m.box('grit', x - 0.02, 0, z - 0.02, x + 0.02, 0.45, z + 0.02, C('#3a3a38')); },
  },

  // Harbour crane on rails: portal legs, slewing cab, long lattice jib
  crane: {
    rects: [[-4.5, -4.5, -3.3, -3.3, 30], [3.3, -4.5, 4.5, -3.3, 30], [-4.5, 3.3, -3.3, 4.5, 30], [3.3, 3.3, 4.5, 4.5, 30]],
    build(m) {
      const yel = C('#c8962a'), dk = C('#3a3632'), rust = C('#7a4a2e');
      for (const [x, z] of [[-3.9, -3.9], [3.9, -3.9], [-3.9, 3.9], [3.9, 3.9]]) { strut(m, MAT.car, [x, 0, z], [x * 0.35, 9, z * 0.35], 0.32, yel); m.box('grit', x - 0.7, 0, z - 0.9, x + 0.7, 0.6, z + 0.9, dk); }
      m.box(MAT.car, -1.8, 9, -1.8, 1.8, 10, 1.8, yel);
      m.cyl(MAT.car, 0, 10, 0, 1.4, 16, 1.2, 10, yel);
      m.box(MAT.car, -2.2, 16, -2.5, 2.2, 19.5, 2.8, yel);                 // machine house / cab
      m.box('glass', -2.21, 17.2, -2.51, 2.21, 18.8, -1.2, [1, 1, 1]);
      m.box(MAT.car, -1.0, 19.5, 1.0, 1.0, 26, 2.2, yel);                  // A-frame
      // jib: two lattice chords angled out over the water
      const tip = [0, 31, -30];
      for (const sx of [-0.9, 0.9]) { strut(m, MAT.car, [sx, 19, -2.4], [sx * 0.4, tip[1], tip[2]], 0.18, yel); strut(m, MAT.car, [sx, 17.6, -2.4], [sx * 0.4, tip[1] - 1.2, tip[2]], 0.15, yel); }
      for (let i = 1; i < 9; i++) { const t = i / 9; strut(m, MAT.car, [-0.9 + 0.5 * t, 17.6 + (tip[1] - 18.8) * t, -2.4 + (tip[2] + 2.4) * t], [0.9 - 0.5 * t, 19 + (tip[1] - 19) * t, -2.4 + (tip[2] + 2.4) * t], 0.07, yel); }
      strut(m, 'grit', [0, 26, 1.6], tip, 0.04, dk);                                         // stay cable
      strut(m, 'grit', [0, tip[1] - 1.2, tip[2]], [0, 6, tip[2]], 0.03, dk);                // hoist rope
      m.box(MAT.car, -0.5, 5.4, tip[2] - 0.5, 0.5, 6, tip[2] + 0.5, rust);                  // hook block
      m.box('grit', -2.0, 16.5, 2.8, 2.0, 19, 5.5, C('#4a4a46'));                           // counterweight
    },
  },

  // Rusty coastal freighter moored at the quay (sits in the water)
  ship: {
    water: true, rects: [],
    build(m) {
      const hull = C('#3a2a24'), red = C('#7a2a22'), white = C('#d8d4c8'), deck = C('#5a4a3a');
      // hull: a box with a pointed bow and a rounded stern, red below the waterline
      m.box(MAT.car, -5, -2.5, -22, 5, 3.5, 18, hull);
      m.box(MAT.car, -5.02, -2.5, -22, 5.02, 0.4, 18, red);
      for (let i = 0; i < 6; i++) { const t = i / 6, w = 5 * (1 - t * 0.9); m.box(MAT.car, -w, -2.5 + t * 1.5, 18 + i * 1.6, w, 3.6 + t * 0.4, 19.6 + i * 1.6, hull); }
      m.box('grit', -4.8, 3.5, -21.8, 4.8, 3.6, 18, deck);
      // hatch covers
      for (let i = 0; i < 3; i++) m.box(MAT.car, -3.5, 3.6, -8 + i * 8.5, 3.5, 4.5, -2 + i * 8.5, C('#4a5a4a'));
      // superstructure aft
      m.box('panel', -4.2, 3.6, -21, 4.2, 6.6, -14, white);
      m.box('panel', -3.6, 6.6, -20.5, 3.6, 9.4, -15.5, white);
      m.box('panel', -5.5, 9.4, -19.5, 5.5, 11.4, -15.5, white);
      m.box('glass', -5.51, 10.0, -15.51, 5.51, 11.1, -15.49, [1, 1, 1]);
      m.box(MAT.car, -0.8, 11.4, -19, 0.8, 15.5, -17.4, C('#2a2a28'));       // funnel
      m.box(MAT.car, -0.82, 14.2, -19.02, 0.82, 14.9, -17.38, red);
      m.box('grit', -0.08, 11.4, -16.2, 0.08, 17, -16.0, C('#d0d0c8'));      // mast
      // cargo derricks
      for (const z of [-4, 9]) { m.box(MAT.car, -0.25, 3.6, z - 0.25, 0.25, 13, z + 0.25, C('#c8a040')); strut(m, MAT.car, [0, 5, z], [0, 11, z + 8], 0.12, C('#c8a040')); }
    },
  },

  // Small wooden fishing boat (on the beach or in the water)
  boat: {
    rects: [[-1.3, -4, 1.3, 4, 1.4]],
    build(m) {
      const hull = C(['#3a5a6a', '#6a3a2a', '#4a6a4a'][0]), wood = C('#8a6a48');
      for (let i = 0; i < 8; i++) { const t = (i - 3.5) / 4, w = 1.25 * Math.sqrt(1 - t * t * 0.85); m.box('wood', -w, 0.05 + Math.abs(t) * 0.35, -4 + i, w, 1.1 + Math.abs(t) * 0.25, -3 + i, hull); }
      m.box('wood', -1.0, 0.7, -3, 1.0, 0.76, 3, wood);
      for (const z of [-1.5, 0.8]) m.box('wood', -1.1, 0.75, z, 1.1, 0.85, z + 0.3, wood);
      m.box('wood', -0.6, 0.76, 1.5, 0.6, 2.1, 2.9, C('#d8d0c0'));             // wheelhouse
      m.box('glass', -0.61, 1.5, 1.49, 0.61, 1.95, 1.51, [1, 1, 1]);
    },
  },

  // Striped lighthouse with a lamp room and gallery
  lighthouse: {
    rects: [[-2.6, -2.6, 2.6, 2.6, 26]],
    build(m) {
      const w = C('#ecebe4'), r = C('#b8352a');
      for (let i = 0; i < 6; i++) m.cyl('plaster', 0, i * 3.6, 0, 2.6 - i * 0.22, (i + 1) * 3.6, 2.6 - (i + 1) * 0.22, 16, i % 2 ? r : w, { cap: false });
      m.cyl('grit', 0, 21.6, 0, 2.3, 21.9, 2.3, 16, C('#3a3a38'));
      for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; m.box('grit', Math.cos(t) * 2.15 - 0.03, 21.9, Math.sin(t) * 2.15 - 0.03, Math.cos(t) * 2.15 + 0.03, 22.9, Math.sin(t) * 2.15 + 0.03, C('#2a2a28')); }
      m.cyl('glass', 0, 21.9, 0, 1.3, 24.0, 1.3, 12, [1, 1, 1], { cap: false });
      m.cyl('grit', 0, 22.2, 0, 0.5, 23.6, 0.5, 8, C('#f0e0a0'));
      m.cyl(MAT.car, 0, 24.0, 0, 1.55, 25.4, 0.2, 12, r);
      m.box('wood', -0.5, 0, -2.62, 0.5, 2.1, -2.5, C('#3a4a3a'));
    },
  },

  // An-2 biplane, abandoned at the airfield
  an2: {
    rects: [[-1.0, -6.5, 1.0, 6.0, 4], [-9, -2.4, 9, -0.6, 4]],
    build(m) {
      const g = C('#5d6b4e'), dk = C('#2e2e2a'), glass = [1, 1, 1];
      m.box(MAT.military, -0.85, 0.9, -5.5, 0.85, 2.6, 1.0, g);                    // fuselage
      m.box(MAT.military, -0.7, 1.0, 1.0, 0.7, 2.4, 3.5, g);
      m.box(MAT.military, -0.45, 1.3, 3.5, 0.45, 2.2, 6.0, g);
      m.box('glass', -0.86, 1.9, -5.0, 0.86, 2.5, -3.6, glass);                     // cockpit
      m.cyl(MAT.car, 0, -6.4, 0, 0.75, -5.5, 0.85, 10, dk);                        // engine cowling (along z)
      rot(m, Math.PI / 2, 0, 0, 0, 1.8, -6.2, () => m.cyl(MAT.car, 0, 0, 0, 0.78, 0.9, 0.78, 10, dk));
      for (const [y, half] of [[1.0, 7.0], [3.2, 9.0]]) m.box(MAT.military, -half, y, -3.6, half, y + 0.18, -1.6, g);   // two wings
      for (const x of [-5, 5]) { m.box('grit', x - 0.06, 1.18, -3.0, x + 0.06, 3.2, -2.9, dk); m.box('grit', x - 0.06, 1.18, -2.2, x + 0.06, 3.2, -2.1, dk); }
      m.box(MAT.military, -2.8, 1.8, 5.2, 2.8, 1.95, 6.3, g);                       // tailplane
      m.box(MAT.military, -0.06, 2.0, 5.0, 0.06, 4.2, 6.3, g);                      // fin
      for (const x of [-1.6, 1.6]) { strut(m, 'grit', [x * 0.4, 1.0, -3], [x, 0.5, -3.2], 0.06, dk); rot(m, 0, 0, Math.PI / 2, x, 0.48, -3.2, () => m.cyl('grit', 0, -0.12, 0, 0.48, 0.12, 0.48, 10, dk)); }
      rot(m, 0, 0, Math.PI / 2, 0, 0.9, 5.8, () => m.cyl('grit', 0, -0.06, 0, 0.18, 0.06, 0.18, 8, dk));
      // three-blade... it's a four-blade prop on the An-2
      for (let i = 0; i < 4; i++) rot(m, 0, 0, i * Math.PI / 2 + 0.3, 0, 1.8, -6.45, () => m.box('grit', -0.08, 0, -0.02, 0.08, 1.7, 0.02, dk));
    },
  },

  // MiG-21 fighter on the apron (no engines, tyres flat)
  mig: {
    rects: [[-0.8, -7, 0.8, 7, 4], [-3.6, 0, 3.6, 4, 2]],
    build(m) {
      const s = C('#9aa0a2'), dk = C('#2a2c2e');
      rot(m, Math.PI / 2, 0, 0, 0, 1.6, -7, () => { m.cyl(MAT.car, 0, 0, 0, 0.35, 2.5, 0.62, 10, s); m.cyl(MAT.car, 0, 2.5, 0, 0.62, 13.2, 0.55, 10, s); });
      m.cyl('grit', 0, -7.4, 0, 0.0, -7.0, 0.3, 8, dk);
      m.box('glass', -0.4, 2.0, -3.8, 0.4, 2.5, -2.0, [1, 1, 1]);
      // delta wings (triangles both sides, top and bottom)
      for (const sx of [-1, 1]) {
        m.tri(MAT.car, [0, 1.45, -1], [sx * 3.6, 1.45, 4.0], [0, 1.45, 4.2], s);
        m.tri(MAT.car, [0, 1.45, -1], [0, 1.45, 4.2], [sx * 3.6, 1.45, 4.0], s);
        m.tri(MAT.car, [0, 1.6, 4.5], [sx * 1.8, 1.6, 6.2], [0, 1.6, 6.2], s);
        m.tri(MAT.car, [0, 1.6, 4.5], [0, 1.6, 6.2], [sx * 1.8, 1.6, 6.2], s);
      }
      m.tri(MAT.car, [0, 2.1, 3.0], [0, 4.0, 6.0], [0, 2.1, 6.2], s); m.tri(MAT.car, [0, 2.1, 3.0], [0, 2.1, 6.2], [0, 4.0, 6.0], s);
      for (const [x, z] of [[-1.3, 1.6], [1.3, 1.6], [0, -4.5]]) { m.box('grit', x - 0.05, 0.4, z - 0.05, x + 0.05, 1.3, z + 0.05, dk); rot(m, 0, 0, Math.PI / 2, x, 0.32, z, () => m.cyl('grit', 0, -0.1, 0, 0.32, 0.1, 0.32, 8, dk)); }
      m.box(MAT.car, -0.6, 1.0, 6.6, 0.6, 2.2, 6.8, C('#3a3028'));
    },
  },

  // Mi-8 helicopter wreck, lying on its side
  heli: {
    rects: [[-1.6, -9, 1.6, 9, 4]],
    build(m) {
      const g = C('#56603e'), dk = C('#2a2a26');
      rot(m, 0, 0, 1.2, 0, 1.3, 0, () => {
        m.box(MAT.military, -1.2, -1.2, -6, 1.2, 1.4, 4, g);
        m.box('glass', -1.21, 0.2, -6.01, 1.21, 1.1, -5, [1, 1, 1]);
        m.box(MAT.military, -0.4, -0.2, 4, 0.4, 0.8, 11, g);
        m.box(MAT.military, -0.08, 0.2, 10, 0.08, 2.4, 11.4, g);
        m.box(MAT.military, -0.9, 1.4, -3.5, 0.9, 2.2, 2.2, g);
      });
      for (const a of [0.4, 1.9, 3.5]) rot(m, 0, a, 0.15, Math.cos(a) * 4, 0.3, Math.sin(a) * 4, () => m.box('grit', -4, 0, -0.25, 4, 0.06, 0.25, dk));
    },
  },

  // Radar station: lattice mast and a dish
  radar: {
    rects: [[-2, -2, 2, 2, 18]],
    build(m) {
      const w = C('#d0d2ce'), dk = C('#3a3c3a');
      for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) strut(m, MAT.car, [x, 0, z], [x * 0.3, 12, z * 0.3], 0.12, dk);
      for (let y = 2; y < 12; y += 2.5) { const k = 1 - y / 14; m.box(MAT.car, -1.8 * k, y, -1.8 * k, 1.8 * k, y + 0.12, 1.8 * k, dk); }
      m.box('panel', -1, 12, -1, 1, 13.2, 1, w);
      rot(m, -0.25, 0.6, 0, 0, 14.5, 0, () => {
        for (let i = 0; i < 9; i++) { const y = -2 + i * 0.5, half = 3.6 * Math.sqrt(1 - Math.pow((i - 4) / 4.6, 2)); m.box(MAT.car, -half, y, -0.2 + Math.abs(y) * 0.05, half, y + 0.45, -0.1 + Math.abs(y) * 0.05, w); }
        m.box(MAT.car, -0.15, -0.2, -0.2, 0.15, 0.2, 1.6, dk);
      });
    },
  },

  windsock: {
    rects: [[-0.2, -0.2, 0.2, 0.2, 6]],
    build(m) {
      m.cyl('grit', 0, 0, 0, 0.06, 6, 0.05, 6, C('#d0d0c8'));
      rot(m, Math.PI / 2 + 0.25, 0, 0, 0, 5.8, 0, () => { for (let i = 0; i < 5; i++) m.cyl(MAT.cloth, 0, i * 0.6, 0, 0.42 - i * 0.05, (i + 1) * 0.6, 0.37 - i * 0.05, 10, i % 2 ? C('#f0ece0') : C('#e05a20'), { cap: false }); });
    },
  },

  // Petrol station canopy over the pumps
  canopy: {
    rects: [[-6.2, -3.2, -5.6, -2.6, 5], [5.6, -3.2, 6.2, -2.6, 5], [-6.2, 2.6, -5.6, 3.2, 5], [5.6, 2.6, 6.2, 3.2, 5], [-4, -0.6, -2.6, 0.6, 1.8], [2.6, -0.6, 4, 0.6, 1.8]],
    build(m) {
      const w = C('#e4e2da'), red = C('#a8302a'), dk = C('#3a3a38');
      for (const [x, z] of [[-5.9, -2.9], [5.9, -2.9], [-5.9, 2.9], [5.9, 2.9]]) m.box('panel', x - 0.3, 0, z - 0.3, x + 0.3, 4.6, z + 0.3, w);
      m.box('panel', -7, 4.6, -4, 7, 5.3, 4, w);
      m.box(MAT.car, -7.02, 4.65, -4.02, 7.02, 5.05, 4.02, red);
      for (const x of [-3.3, 3.3]) {
        m.box('grit', x - 0.7, 0, -0.6, x + 0.7, 0.25, 0.6, C('#9a9890'));       // island
        m.box(MAT.car, x - 0.4, 0.25, -0.35, x + 0.4, 1.8, 0.35, C('#d8d4c8'));   // pump
        m.box(MAT.car, x - 0.41, 1.2, -0.36, x + 0.41, 1.6, 0.36, red);
        m.box('grit', x - 0.3, 1.25, -0.37, x + 0.3, 1.5, -0.36, C('#1a2a2a'));
        tube(m, 'grit', [x + 0.42, 1.0, 0], [x + 0.7, 0.4, 0.2], 0.03, dk, 5);
      }
    },
  },

  // Soviet "Rozhnovsky" water tower: steel tank on a pipe column
  watertower: {
    rects: [[-0.8, -0.8, 0.8, 0.8, 20]],
    build(m) {
      const rust = C('#7a5a42'), dk = C('#4a3a30');
      m.box('grit', -1.4, 0, -1.4, 1.4, 0.5, 1.4, C('#8a8880'));
      m.cyl(MAT.car, 0, 0.5, 0, 0.7, 15, 0.7, 12, rust);
      m.cyl(MAT.car, 0, 15, 0, 0.7, 16.2, 2.6, 14, rust, { cap: false });
      m.cyl(MAT.car, 0, 16.2, 0, 2.6, 19.2, 2.6, 14, rust, { cap: false });
      m.cyl(MAT.car, 0, 19.2, 0, 2.7, 20.4, 0.3, 14, dk);
      m.box('grit', -0.04, 0.5, 0.7, 0.04, 16, 0.78, dk);                     // ladder rail
    },
  },

  silo: {
    rects: [[-3, -3, 3, 3, 16]],
    build(m) {
      const c = C('#b8b4a8');
      m.cyl('grit', 0, 0, 0, 3, 14, 3, 16, c, { cap: false });
      m.cyl('metal', 0, 14, 0, 3.1, 16.4, 0.4, 16, C('#9aa09a'));
      for (let y = 1.5; y < 14; y += 2.5) m.cyl('grit', 0, y, 0, 3.04, y + 0.15, 3.04, 16, c.map((v) => v * 0.8), { cap: false });
    },
  },

  // concrete Soviet bus shelter with a bench
  busstop: {
    rects: [[-2.6, 0.6, 2.6, 1.0, 2.6], [-2.6, -1, -2.3, 1, 2.6], [2.3, -1, 2.6, 1, 2.6]],
    build(m) {
      const c = C('#c8c4b8'), blue = C('#5a7a9a');
      m.box('panel', -2.6, 0, 0.6, 2.6, 2.5, 1.0, c);
      m.box('panel', -2.6, 0, -1, -2.3, 2.5, 1, c); m.box('panel', 2.3, 0, -1, 2.6, 2.5, 1, c);
      m.box('panel', -2.9, 2.5, -1.3, 2.9, 2.75, 1.1, c);
      for (let i = 0; i < 5; i++) m.box('grit', -2.2 + i * 0.9, 0.9, 0.58, -1.6 + i * 0.9, 2.0, 0.6, [blue, C('#c8a040'), C('#a84a3a')][i % 3]);   // mosaic tiles
      m.box('wood', -1.8, 0.45, 0.2, 1.8, 0.52, 0.58, C('#6a4a30'));
    },
  },

  grave: {
    rects: [],
    build(m) {
      const dk = C('#3a3c3e');
      m.box('grit', -0.5, 0, -1.0, 0.5, 0.25, 1.0, C('#5a4a38'));
      m.box('grit', -0.04, 0, -1.0, 0.04, 1.4, -0.92, dk);
      m.box('grit', -0.3, 1.0, -1.0, 0.3, 1.06, -0.92, dk);
      m.box('grit', -0.2, 1.22, -1.0, 0.2, 1.28, -0.92, dk);
      m.box('grit', -0.6, 0, -1.1, 0.6, 0.5, -1.06, C('#4a5a6a'));
      m.box('grit', -0.6, 0, 1.06, 0.6, 0.5, 1.1, C('#4a5a6a'));
      m.box('grit', -0.6, 0, -1.1, -0.56, 0.5, 1.1, C('#4a5a6a'));
      m.box('grit', 0.56, 0, -1.1, 0.6, 0.5, 1.1, C('#4a5a6a'));
    },
  },

  campfire: {
    rects: [],
    build(m) {
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; m.box('rock', Math.cos(a) * 0.65 - 0.14, 0, Math.sin(a) * 0.65 - 0.12, Math.cos(a) * 0.65 + 0.14, 0.2, Math.sin(a) * 0.65 + 0.12, C('#6a6862')); }
      m.cyl('grit', 0, 0, 0, 0.5, 0.04, 0.5, 10, C('#1a1816'));
      for (let i = 0; i < 4; i++) rot(m, 0.9, i * 1.6, 0, 0, 0.05, 0, () => m.cyl('wood', 0, 0, 0, 0.05, 0.6, 0.04, 5, C('#2a2018')));
      for (const [x, z, a] of [[1.4, 0, 0], [-1.2, 0.9, 1.1]]) rot(m, 0, a, Math.PI / 2, x, 0.2, z, () => m.cyl('wood', 0, -0.9, 0, 0.2, 0.9, 0.2, 8, C('#5a4632')));
    },
  },

  haystack: {
    rects: [[-1.6, -1.6, 1.6, 1.6, 3.5]],
    build(m) { m.cyl('grit', 0, 0, 0, 1.7, 2.0, 1.5, 12, C('#a8904e')); m.cyl('grit', 0, 2.0, 0, 1.5, 3.6, 0.15, 12, C('#9a8446')); },
  },

  // rusty Belarus tractor
  tractor: {
    rects: [[-1.1, -2, 1.1, 2, 2.6]],
    build(m) {
      const red = C('#8a3a2a'), dk = C('#1c1c1a');
      m.box(MAT.car, -0.5, 0.8, -2.0, 0.5, 1.6, 0.6, red);
      m.box(MAT.car, -0.8, 0.9, 0.4, 0.8, 2.7, 1.8, red);
      m.box('glass', -0.81, 1.8, 0.39, 0.81, 2.5, 1.81, [1, 1, 1]);
      for (const [x, z, r] of [[-0.85, -1.4, 0.45], [0.85, -1.4, 0.45], [-0.95, 1.2, 0.8], [0.95, 1.2, 0.8]]) rot(m, 0, 0, Math.PI / 2, x, r, z, () => m.cyl('grit', 0, -0.2, 0, r, 0.2, r, 12, dk));
      m.box('grit', -0.05, 1.6, -1.6, 0.05, 2.5, -1.5, dk);
    },
  },

  // stack of shipping pallets / bollard on a quay
  bollard: {
    rects: [[-0.3, -0.3, 0.3, 0.3, 0.8]],
    build(m) { m.cyl(MAT.car, 0, 0, 0, 0.25, 0.6, 0.22, 10, C('#2a2a28')); m.cyl(MAT.car, 0, 0.6, 0, 0.32, 0.75, 0.32, 10, C('#2a2a28')); },
  },
};

// Build a prop's mesh at its place
export function propMesh(p, groundY) {
  const def = PROPS[p.type];
  const m = new Mesher();
  def.build(m);
  const g = m.build({ castShadow: !def.water });
  g.position.set(p.x, def.water ? -0.6 : groundY, p.z);
  g.rotation.y = -(p.a || 0);
  return g;
}

// Footprints in world space (axis-aligned bounds of the rotated rectangles)
export function propRects(p) {
  const def = PROPS[p.type], out = [];
  const ca = Math.cos(-(p.a || 0)), sa = Math.sin(-(p.a || 0));
  for (const [x0, z0, x1, z1, h] of def.rects) {
    let mnx = Infinity, mnz = Infinity, mxx = -Infinity, mxz = -Infinity;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      // three.js rotation.y = θ maps (x, z) to (x cosθ + z sinθ, -x sinθ + z cosθ)
      const wx = x * ca + z * sa, wz = -x * sa + z * ca;
      mnx = Math.min(mnx, wx); mxx = Math.max(mxx, wx); mnz = Math.min(mnz, wz); mxz = Math.max(mxz, wz);
    }
    out.push([p.x + mnx, p.z + mnz, p.x + mxx, p.z + mxz, h]);
  }
  return out;
}
