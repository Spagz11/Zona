// First-person arms and the item in your hands. Guns are built from many small
// parts (barrels, gas tubes, receivers, grips, stocks, curved magazines) with
// working iron sights: a rear notch and a front post that line up when aiming.
// Coordinates are in camera space: -Z forward, +Y up, metres.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { MAT } from './materials.js';

const M = () => MAT.gunMetal, WD = () => MAT.gunWood, PL = () => MAT.gunPoly;
const BL = [0.32, 0.33, 0.33], BLD = [0.22, 0.23, 0.23], WOOD = [0.95, 0.75, 0.6], POLY = [0.11, 0.11, 0.105], BRASS = [0.8, 0.6, 0.3];

function zcyl(m, mat, x, y, z0, z1, r, col, n = 10, r1 = r) {
  const prev = m.matrix;
  const t = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, 0);
  m.setTransform(prev ? prev.clone().multiply(t) : t);
  m.cyl(mat, 0, -z0, 0, r, -z1, r1, n, col);
  m.setTransform(prev);
}
// box centred at (cx, cy, cz), tilted about X by rx (positive tips the front up)
function tbox(m, mat, cx, cy, cz, sx, sy, sz, rx, col) {
  const prev = m.matrix;
  m.setTransform(new THREE.Matrix4().makeRotationX(rx).setPosition(cx, cy, cz));
  m.box(mat, -sx / 2, -sy / 2, -sz / 2, sx / 2, sy / 2, sz / 2, col);
  m.setTransform(prev);
}
const box = (m, mat, a, b, c, d, e, f, col) => m.box(mat, a, b, c, d, e, f, col);

// rear sight: two blades leaving a notch exactly on the sight line S
function rearNotch(m, z, S, aperture = false) {
  box(m, M(), -0.014, S - 0.02, z - 0.006, 0.014, S - 0.01, z + 0.006, BLD);
  if (aperture) {
    box(m, M(), -0.013, S - 0.01, z - 0.003, -0.004, S + 0.012, z + 0.003, BLD);
    box(m, M(), 0.004, S - 0.01, z - 0.003, 0.013, S + 0.012, z + 0.003, BLD);
    box(m, M(), -0.013, S + 0.008, z - 0.003, 0.013, S + 0.013, z + 0.003, BLD);
    box(m, M(), -0.013, S - 0.01, z - 0.003, 0.013, S - 0.005, z + 0.003, BLD);
  } else {
    box(m, M(), -0.014, S - 0.01, z - 0.003, -0.0035, S + 0.006, z + 0.003, BLD);
    box(m, M(), 0.0035, S - 0.01, z - 0.003, 0.014, S + 0.006, z + 0.003, BLD);
  }
}
// front sight: a thin post whose top sits on the sight line, inside protective ears
function frontPost(m, z, S, base, ears = true) {
  box(m, M(), -0.009, base, z - 0.012, 0.009, S - 0.022, z + 0.012, BLD);
  box(m, M(), -0.0018, S - 0.024, z - 0.002, 0.0018, S, z + 0.002, BLD);
  if (ears) for (const s of [-1, 1]) box(m, M(), s * 0.008 - 0.002, S - 0.024, z - 0.006, s * 0.008 + 0.002, S + 0.004, z + 0.006, BLD);
}

// Each gun: build(m), S = sight-line height, rear = z of the rear sight, muzzle z, grip z for the left hand, rail = optic base height
const GUNS = {
  pistol: {
    S: 0.036, rear: -0.006, muzzle: -0.17, grip: null, rail: 0.03,
    build(m) {
      box(m, M(), -0.015, 0.0, -0.165, 0.015, 0.03, 0.0, BL);              // slide
      for (let z = -0.03; z > -0.06; z -= 0.008) box(m, M(), -0.0155, 0.008, z - 0.002, 0.0155, 0.026, z, BLD); // serrations
      box(m, M(), -0.014, -0.012, -0.15, 0.014, 0.0, -0.01, BLD);           // frame
      zcyl(m, M(), 0, 0.014, -0.172, -0.16, 0.006, BLD);                     // muzzle
      tbox(m, PL(), 0, -0.06, 0.012, 0.027, 0.09, 0.038, -0.25, [0.32, 0.18, 0.1]); // grip
      box(m, M(), -0.003, -0.03, -0.055, 0.003, -0.012, -0.05, BLD);        // trigger guard
      box(m, M(), -0.003, -0.032, -0.06, 0.003, -0.027, -0.02, BLD);
      rearNotch(m, -0.006, 0.036); frontPost(m, -0.155, 0.036, 0.03, false);
    },
  },
  smg: {
    S: 0.05, rear: -0.04, muzzle: -0.33, grip: -0.2, rail: 0.04,
    build(m) {
      box(m, M(), -0.022, -0.02, -0.26, 0.022, 0.034, 0.02, BL);
      zcyl(m, M(), 0, 0.012, -0.335, -0.26, 0.01, BLD);
      box(m, PL(), -0.012, -0.15, -0.16, 0.012, -0.02, -0.12, POLY);          // long magazine
      tbox(m, PL(), 0, -0.06, -0.035, 0.026, 0.085, 0.034, -0.3, POLY);
      box(m, M(), -0.004, -0.018, 0.02, 0.004, 0.0, 0.2, BLD);                 // folding stock rods
      box(m, M(), -0.02, -0.03, 0.19, 0.02, 0.02, 0.205, BLD);
      rearNotch(m, -0.04, 0.05); frontPost(m, -0.25, 0.05, 0.034);
    },
  },
  shotgun: {
    S: 0.036, rear: -0.05, muzzle: -0.78, grip: -0.32, rail: 0.03, bead: true,
    build(m) {
      zcyl(m, M(), -0.013, 0.012, -0.78, -0.05, 0.013, BL); zcyl(m, M(), 0.013, 0.012, -0.78, -0.05, 0.013, BL);
      box(m, M(), -0.004, 0.024, -0.78, 0.004, 0.028, -0.06, BLD);           // rib
      m.blob(M(), 0, 0.031, -0.765, 0.0035, 0.0035, 0.0035, BRASS, Math.random, 0, 1); // bead
      box(m, WD(), -0.028, -0.025, -0.42, 0.028, 0.004, -0.16, WOOD);         // fore-end
      box(m, M(), -0.03, -0.035, -0.16, 0.03, 0.03, 0.02, BL);                 // action
      tbox(m, WD(), 0, -0.06, 0.06, 0.036, 0.06, 0.1, -0.35, WOOD);            // wrist
      tbox(m, WD(), 0, -0.07, 0.23, 0.045, 0.1, 0.28, -0.16, WOOD);            // stock
    },
  },
  bolt: {
    S: 0.048, rear: -0.3, muzzle: -0.85, grip: -0.45, rail: 0.04,
    build(m) {
      zcyl(m, M(), 0, 0.017, -0.86, -0.2, 0.011, BL, 10, 0.013);
      box(m, WD(), -0.026, -0.03, -0.72, 0.026, 0.012, -0.08, WOOD);         // fore stock
      box(m, WD(), -0.02, 0.012, -0.72, 0.02, 0.026, -0.36, WOOD);           // handguard over the barrel
      box(m, M(), -0.018, -0.005, -0.2, 0.018, 0.034, 0.02, BL);               // receiver
      zcyl(m, M(), 0.02, 0.02, -0.02, 0.02, 0.008, BLD);                       // bolt
      tbox(m, M(), 0.045, 0.0, 0.0, 0.006, 0.045, 0.008, 0, BLD);               // bent bolt handle
      m.blob(M(), 0.047, -0.025, 0.0, 0.008, 0.008, 0.008, BLD, Math.random, 0, 1);
      tbox(m, WD(), 0, -0.05, 0.06, 0.032, 0.06, 0.12, -0.35, WOOD);
      tbox(m, WD(), 0, -0.06, 0.24, 0.042, 0.1, 0.28, -0.14, WOOD);
      box(m, M(), -0.003, -0.035, -0.07, 0.003, -0.03, -0.02, BLD);            // trigger guard
      rearNotch(m, -0.3, 0.048); frontPost(m, -0.835, 0.048, 0.027);
    },
  },
  rifle: {
    S: 0.05, rear: -0.3, muzzle: -0.78, grip: -0.42, rail: 0.04,
    build(m) {
      zcyl(m, M(), 0, 0.017, -0.79, -0.22, 0.011, BL);
      zcyl(m, M(), 0, 0.037, -0.55, -0.25, 0.008, BL);                         // gas tube
      box(m, WD(), -0.026, -0.03, -0.6, 0.026, 0.012, -0.1, WOOD);
      box(m, M(), -0.02, -0.005, -0.24, 0.02, 0.036, 0.03, BL);
      box(m, M(), -0.014, -0.07, -0.16, 0.014, -0.03, -0.09, BL);              // fixed magazine
      tbox(m, M(), 0, -0.008, -0.66, 0.008, 0.008, 0.2, 0.05, BLD);            // folded bayonet
      tbox(m, WD(), 0, -0.05, 0.07, 0.032, 0.06, 0.12, -0.35, WOOD);
      tbox(m, WD(), 0, -0.06, 0.25, 0.042, 0.1, 0.28, -0.14, WOOD);
      rearNotch(m, -0.3, 0.05); frontPost(m, -0.765, 0.05, 0.027);
    },
  },
  ak: {
    S: 0.07, rear: -0.22, muzzle: -0.62, grip: -0.34, rail: 0.05,
    build(m) {
      zcyl(m, M(), 0, 0.02, -0.63, -0.3, 0.0105, BL);
      zcyl(m, M(), 0, 0.02, -0.655, -0.62, 0.014, BLD, 8);                     // muzzle nut / brake
      zcyl(m, M(), 0, 0.046, -0.5, -0.26, 0.009, BL);                          // gas tube
      box(m, WD(), -0.027, -0.012, -0.44, 0.027, 0.034, -0.245, WOOD);        // lower handguard
      box(m, WD(), -0.021, 0.036, -0.44, 0.021, 0.056, -0.27, WOOD);          // upper handguard
      for (let z = -0.42; z < -0.27; z += 0.03) box(m, M(), -0.0275, 0.0, z, 0.0275, 0.006, z + 0.008, BLD); // vent slots
      box(m, M(), -0.026, -0.032, -0.245, 0.026, 0.046, 0.06, BL);             // receiver
      box(m, M(), -0.023, 0.046, -0.2, 0.023, 0.054, 0.05, BL);                 // dust cover
      box(m, M(), 0.026, 0.01, -0.2, 0.031, 0.028, -0.08, BLD);                 // charging handle / selector
      box(m, M(), -0.003, -0.05, -0.12, 0.003, -0.032, -0.045, BLD);          // trigger guard
      // curved magazine
      for (let i = 0; i < 6; i++) tbox(m, M(), 0, -0.055 - i * 0.026, -0.155 + i * 0.011, 0.024, 0.03, 0.062, 0.12 + i * 0.07, [0.45, 0.22, 0.12]);
      tbox(m, WD(), 0, -0.075, 0.03, 0.028, 0.09, 0.036, -0.3, [0.5, 0.28, 0.15]); // pistol grip
      tbox(m, WD(), 0, -0.035, 0.22, 0.04, 0.075, 0.3, -0.12, WOOD);         // stock
      box(m, M(), -0.022, -0.09, 0.36, 0.022, 0.0, 0.372, BLD);                // butt plate
      rearNotch(m, -0.22, 0.07); frontPost(m, -0.585, 0.07, 0.028);
    },
  },
  svd: {
    S: 0.07, rear: -0.24, muzzle: -0.95, grip: -0.4, rail: 0.05,
    build(m) {
      zcyl(m, M(), 0, 0.02, -0.96, -0.4, 0.0105, BL);
      zcyl(m, M(), 0, 0.02, -1.0, -0.95, 0.013, BLD, 8);
      zcyl(m, M(), 0, 0.046, -0.55, -0.27, 0.009, BL);
      box(m, PL(), -0.027, -0.015, -0.52, 0.027, 0.058, -0.27, [0.5, 0.28, 0.15]);
      box(m, M(), -0.026, -0.03, -0.27, 0.026, 0.046, 0.06, BL);
      box(m, M(), -0.023, 0.046, -0.22, 0.023, 0.053, 0.04, BL);
      box(m, M(), -0.03, 0.0, -0.18, -0.026, 0.04, -0.05, BLD);                  // scope rail on the side
      box(m, M(), -0.016, -0.12, -0.16, 0.016, -0.03, -0.08, BL);
      // skeleton stock
      tbox(m, WD(), 0, 0.0, 0.18, 0.034, 0.032, 0.25, -0.05, WOOD);
      tbox(m, WD(), 0, -0.09, 0.17, 0.034, 0.03, 0.27, 0.22, WOOD);
      box(m, WD(), -0.017, -0.12, 0.3, 0.017, 0.02, 0.34, WOOD);
      tbox(m, WD(), 0, -0.07, 0.03, 0.028, 0.08, 0.036, -0.25, WOOD);
      rearNotch(m, -0.24, 0.07); frontPost(m, -0.93, 0.07, 0.028);
    },
  },
  m4: {
    S: 0.088, rear: -0.03, muzzle: -0.6, grip: -0.3, rail: 0.066,
    build(m) {
      zcyl(m, M(), 0, 0.022, -0.61, -0.38, 0.009, BL);
      zcyl(m, M(), 0, 0.022, -0.64, -0.6, 0.012, BLD, 8);                       // flash hider
      zcyl(m, PL(), 0, 0.025, -0.38, -0.2, 0.026, POLY, 12);                      // round handguard
      box(m, M(), -0.024, -0.025, -0.2, 0.024, 0.052, 0.07, [0.16, 0.16, 0.15]); // receiver
      box(m, M(), -0.011, 0.052, -0.19, 0.011, 0.066, 0.05, BLD);               // flat-top rail
      for (let z = -0.18; z < 0.04; z += 0.012) box(m, M(), -0.012, 0.066, z, 0.012, 0.069, z + 0.006, BLD);
      tbox(m, PL(), 0, -0.1, -0.09, 0.022, 0.12, 0.06, 0.1, POLY);              // magazine
      tbox(m, PL(), 0, -0.07, 0.06, 0.026, 0.085, 0.032, -0.3, POLY);           // grip
      zcyl(m, M(), 0, 0.012, 0.07, 0.24, 0.014, BLD);                            // buffer tube
      box(m, PL(), -0.02, -0.06, 0.18, 0.02, 0.03, 0.3, POLY);                   // collapsible stock
      // front sight tower and folding rear aperture
      box(m, M(), -0.008, 0.035, -0.37, 0.008, 0.06, -0.355, BLD);
      frontPost(m, -0.362, 0.088, 0.06);
      rearNotch(m, -0.03, 0.088, true);
    },
  },
};

// Optics and muzzle devices on the gun. Returns the new sight line height.
function attachmentMeshes(m, gun, spec) {
  const opt = gun.att.optic, muz = gun.att.muzzle, light = gun.att.light;
  let sight = spec.S;
  if (opt) {
    const a = opt.def.att;
    const base = spec.rail;
    if (a.zoom >= 3) {
      const len = opt.id === 'hunting_scope' ? 0.34 : opt.id === 'acog' ? 0.16 : 0.26;
      const r = opt.id === 'hunting_scope' ? 0.02 : 0.016;
      const y = base + 0.045;
      zcyl(m, M(), 0, y, -0.12 - len, -0.12, r, BLD, 12);
      zcyl(m, M(), 0, y, -0.12 - len - 0.04, -0.12 - len, r * 1.45, BLD, 12, r);
      zcyl(m, M(), 0, y, -0.12, -0.07, r * 1.3, BLD, 12);
      box(m, M(), -0.01, base, -0.12 - len * 0.75, 0.01, y - r, -0.12 - len * 0.25, BLD);
      if (opt.id === 'pso1') box(m, M(), -0.034, base - 0.02, -0.22, -0.012, y, -0.12, BLD);
      sight = y;
    } else {
      // open red-dot sight: a frame you look through, with nothing in the middle
      const y = base + 0.035;
      box(m, M(), -0.016, base, -0.2, 0.016, base + 0.012, -0.1, BLD);
      if (opt.id === 'm68') {
        const prev = m.matrix;
        m.setTransform(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y, 0));
        m.cyl(M(), 0, 0.1, 0, 0.02, 0.2, 0.02, 12, BLD, { cap: false });
        m.setTransform(prev);
      } else {
        box(m, M(), -0.021, base + 0.012, -0.2, -0.017, y + 0.022, -0.17, BLD);
        box(m, M(), 0.017, base + 0.012, -0.2, 0.021, y + 0.022, -0.17, BLD);
        box(m, M(), -0.021, y + 0.018, -0.2, 0.021, y + 0.022, -0.17, BLD);
      }
      sight = y;
    }
  }
  if (muz) {
    const sup = muz.def.att.noise;
    const len = sup ? (gun.def.gun.model === 'pistol' ? 0.13 : 0.2) : 0.06;
    zcyl(m, M(), 0, gun.def.gun.model === 'pistol' ? 0.014 : 0.02, spec.muzzle - len, spec.muzzle + 0.01, sup ? 0.02 : 0.015, BLD, 12);
  }
  if (light) zcyl(m, M(), 0.032, -0.005, spec.muzzle * 0.6 - 0.08, spec.muzzle * 0.6, 0.014, BLD, 8);
  return sight;
}

const MELEE = {
  kitchen_knife(m) { box(m, PL(), -0.012, -0.05, -0.02, 0.012, 0.0, 0.08, POLY); box(m, M(), -0.002, -0.035, -0.22, 0.002, -0.005, -0.02, [0.8, 0.8, 0.8]); },
  hunting_knife(m) { box(m, WD(), -0.014, -0.05, -0.02, 0.014, 0.0, 0.09, WOOD); box(m, M(), -0.003, -0.04, -0.24, 0.003, 0.0, -0.02, [0.75, 0.75, 0.75]); },
  screwdriver(m) { box(m, PL(), -0.014, -0.03, -0.02, 0.014, 0.0, 0.08, [0.8, 0.6, 0.05]); zcyl(m, M(), 0, -0.015, -0.2, -0.02, 0.004, [0.7, 0.7, 0.7]); },
  hatchet(m) { box(m, WD(), -0.014, -0.02, -0.38, 0.014, 0.01, 0.1, WOOD); box(m, M(), -0.008, -0.02, -0.42, 0.008, 0.12, -0.32, BL); },
  crowbar(m) { box(m, M(), -0.01, -0.01, -0.55, 0.01, 0.01, 0.12, [0.1, 0.15, 0.3]); box(m, M(), -0.01, -0.01, -0.6, 0.01, 0.07, -0.55, [0.1, 0.15, 0.3]); },
  baseball_bat(m) { zcyl(m, WD(), 0, 0, -0.65, 0.12, 0.028, WOOD, 10, 0.018); },
  shovel(m) { zcyl(m, WD(), 0, 0, -0.75, 0.15, 0.016, WOOD); box(m, M(), -0.09, -0.01, -1.0, 0.09, 0.01, -0.75, BL); },
  pipe_wrench(m) { box(m, M(), -0.014, -0.014, -0.35, 0.014, 0.014, 0.1, [0.5, 0.08, 0.06]); box(m, M(), -0.016, -0.02, -0.42, 0.016, 0.08, -0.33, BL); },
};

function hand(m, x, y, z, skin, glove) {
  m.rbox(MAT.skin, x, y, z, 0.07, 0.07, 0.09, 0, color(glove || skin));
}
function sleeve(m, x, y, z, rot, col) { m.rbox(MAT.cloth, x, y, z, 0.085, 0.085, 0.3, rot, color(col)); }

export function buildViewmodel(item, look) {
  const group = new THREE.Group();
  const holder = new THREE.Group();      // animated (recoil, swing, reload)
  group.add(holder);
  const m = new Mesher();
  const jacket = look.jacket || '#b8907a', skin = look.skin || '#c99d7d', glove = look.gloves;
  const info = { group, holder, sight: 0, muzzle: new THREE.Vector3(0, 0, -0.5), kind: 'fists', ads: new THREE.Vector3(0, -0.06, -0.3), hip: new THREE.Vector3(0.2, -0.2, -0.42) };
  const def = item?.def;
  if (def && def.gun) {
    const spec = GUNS[def.gun.model] || GUNS.rifle;
    spec.build(m);
    const sight = attachmentMeshes(m, item, spec);
    info.kind = 'gun';
    info.muzzle.set(0, 0.02, spec.muzzle - 0.03);
    const pistol = def.gun.model === 'pistol';
    hand(m, 0, -0.07, pistol ? 0.02 : 0.03, skin, glove);
    sleeve(m, 0.03, -0.12, pistol ? 0.17 : 0.18, 0.25, jacket);
    if (spec.grip) { hand(m, -0.012, -0.03, spec.grip, skin, glove); sleeve(m, -0.09, -0.09, spec.grip + 0.18, -0.5, jacket); }
    else { hand(m, -0.03, -0.08, 0.005, skin, glove); sleeve(m, -0.1, -0.13, 0.16, -0.35, jacket); }
    // aiming: the sight line goes through your eye, with some eye relief behind the rear sight
    const relief = pistol ? 0.36 : opticRelief(item) ?? 0.26;
    const rear = item.att.optic ? -0.12 : spec.rear;
    info.ads.set(0, -sight, -relief - rear);
    info.hip.set(0.19, -0.15, pistol ? -0.42 : -0.3);
  } else if (def && MELEE[def.id]) {
    MELEE[def.id](m);
    hand(m, 0, -0.015, 0.04, skin, glove);
    sleeve(m, 0.05, -0.07, 0.2, 0.3, jacket);
    info.kind = 'melee';
    info.hip.set(0.2, -0.2, -0.38);
  } else if (def) {
    hand(m, 0, -0.03, 0.02, skin, glove);
    sleeve(m, 0.05, -0.08, 0.17, 0.3, jacket);
    info.kind = 'item';
    info.hip.set(0.2, -0.22, -0.4);
  } else {
    hand(m, 0.12, 0, 0, skin, glove); sleeve(m, 0.16, -0.06, 0.16, 0.3, jacket);
    hand(m, -0.12, 0, 0.02, skin, glove); sleeve(m, -0.16, -0.06, 0.18, -0.3, jacket);
    info.hip.set(0, -0.42, -0.38);
  }
  const g = m.build({ castShadow: false, receiveShadow: false });
  holder.add(g);
  if (def && info.kind === 'item' && item.iconMaterial) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(def.size[0] * 0.07, def.size[1] * 0.07), item.iconMaterial);
    card.position.set(0, 0.03, -0.03); card.rotation.y = 0.3;
    holder.add(card);
  }
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), flashMat);
  flash.scale.set(1, 1, 2.4);
  flash.position.copy(info.muzzle);
  flash.visible = false;
  holder.add(flash);
  info.flash = flash;
  group.position.copy(info.hip);
  return info;
}

function opticRelief(item) {
  const o = item.att.optic;
  if (!o) return null;
  return o.def.att.zoom >= 3 ? 0.1 : 0.16;
}

// A gun on its own (for other people to carry), barrel along -Z
export function worldGun(item) {
  const m = new Mesher();
  const spec = GUNS[item.def.gun.model] || GUNS.rifle;
  spec.build(m);
  attachmentMeshes(m, item, spec);
  const g = m.build({ castShadow: true, receiveShadow: false });
  g.userData.muzzle = spec.muzzle;
  return g;
}
