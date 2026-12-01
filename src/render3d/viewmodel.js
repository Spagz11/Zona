// First-person arms and the item in your hands, built from low-poly boxes and
// cylinders. Coordinates are in camera space: -Z is forward, +Y up.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';

const METAL = '#2c2e2c', METAL_L = '#454845', WOOD = '#7a4a26', POLY = '#232321';

// cylinder lying along Z
function zcyl(m, mat, x, y, z0, z1, r, col, n = 8) {
  const prev = m.matrix;
  const t = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, 0);
  m.setTransform(prev ? prev.clone().multiply(t) : t);
  m.cyl(mat, 0, -z0, 0, r, -z1, r, n, col);
  m.setTransform(prev);
}

// Each gun: { build(m), sight: height of the sight line above the bore, muzzle: z of muzzle, grip: z of front grip }
const GUNS = {
  pistol: {
    build(m) {
      m.box('grit', -0.016, -0.005, -0.17, 0.016, 0.03, 0.0, color(METAL));
      m.box('grit', -0.014, -0.04, -0.1, 0.014, -0.005, -0.02, color(METAL_L));
      m.rbox('grit', 0, -0.08, -0.01, 0.028, 0.1, 0.04, 0, color('#3a2a1e'));
      m.box('grit', -0.003, 0.03, -0.165, 0.003, 0.038, -0.155, color(METAL));
    }, sight: 0.036, muzzle: -0.17, grip: null,
  },
  smg: {
    build(m) {
      m.box('grit', -0.025, -0.02, -0.28, 0.025, 0.035, 0.02, color(METAL));
      zcyl(m, 'grit', 0, 0.01, -0.36, -0.28, 0.012, color(METAL_L));
      m.box('grit', -0.012, -0.14, -0.15, 0.012, -0.02, -0.11, color(POLY));
      m.rbox('grit', 0, -0.07, -0.04, 0.026, 0.09, 0.035, 0, color('#3a2a1e'));
      m.box('grit', -0.003, 0.035, -0.26, 0.003, 0.05, -0.25, color(METAL));
    }, sight: 0.048, muzzle: -0.36, grip: -0.2,
  },
  shotgun: {
    build(m) {
      zcyl(m, 'grit', -0.013, 0.012, -0.78, -0.05, 0.013, color(METAL));
      zcyl(m, 'grit', 0.013, 0.012, -0.78, -0.05, 0.013, color(METAL));
      m.box('grit', -0.03, -0.02, -0.4, 0.03, 0.005, -0.12, color(WOOD));
      m.box('grit', -0.03, -0.03, -0.12, 0.03, 0.03, 0.02, color(METAL));
      m.rbox('grit', 0, -0.05, 0.18, 0.045, 0.08, 0.34, -0.15, color(WOOD));
    }, sight: 0.028, muzzle: -0.78, grip: -0.3,
  },
  bolt: {
    build(m) {
      zcyl(m, 'grit', 0, 0.015, -0.85, -0.2, 0.011, color(METAL));
      m.box('grit', -0.028, -0.03, -0.62, 0.028, 0.012, 0.02, color(WOOD));
      m.box('grit', -0.02, 0.0, -0.22, 0.02, 0.035, 0.02, color(METAL));
      m.rbox('grit', 0.04, 0.02, -0.04, 0.05, 0.015, 0.015, 0, color(METAL_L));
      m.rbox('grit', 0, -0.05, 0.2, 0.045, 0.09, 0.36, -0.12, color(WOOD));
      m.box('grit', -0.003, 0.026, -0.84, 0.003, 0.04, -0.82, color(METAL));
    }, sight: 0.04, muzzle: -0.85, grip: -0.4,
  },
  rifle: {
    build(m) {
      zcyl(m, 'grit', 0, 0.015, -0.78, -0.2, 0.012, color(METAL));
      m.box('grit', -0.028, -0.03, -0.55, 0.028, 0.012, 0.02, color(WOOD));
      m.box('grit', -0.022, 0.0, -0.25, 0.022, 0.04, 0.02, color(METAL));
      m.box('grit', -0.015, -0.08, -0.2, 0.015, -0.03, -0.14, color(METAL));
      m.rbox('grit', 0, -0.05, 0.18, 0.045, 0.09, 0.34, -0.12, color(WOOD));
      m.box('grit', -0.003, 0.026, -0.76, 0.003, 0.042, -0.74, color(METAL));
    }, sight: 0.042, muzzle: -0.78, grip: -0.38,
  },
  ak: {
    build(m) {
      zcyl(m, 'grit', 0, 0.02, -0.62, -0.3, 0.011, color(METAL));
      m.box('grit', -0.026, -0.01, -0.42, 0.026, 0.04, -0.24, color(WOOD));
      m.box('grit', -0.028, -0.025, -0.24, 0.028, 0.045, 0.06, color(METAL));
      m.box('grit', -0.03, 0.045, -0.24, 0.03, 0.055, 0.02, color(METAL_L));
      // curved magazine
      for (let i = 0; i < 4; i++) m.rbox('grit', 0, -0.06 - i * 0.04, -0.13 + i * 0.012, 0.024, 0.045, 0.06, 0, color('#6a3a22'));
      m.rbox('grit', 0, -0.07, 0.04, 0.026, 0.09, 0.035, 0, color('#3a2a1e'));
      m.rbox('grit', 0, -0.03, 0.22, 0.04, 0.08, 0.3, -0.1, color(WOOD));
      m.box('grit', -0.004, 0.04, -0.6, 0.004, 0.07, -0.58, color(METAL));
    }, sight: 0.068, muzzle: -0.62, grip: -0.34,
  },
  svd: {
    build(m) {
      zcyl(m, 'grit', 0, 0.02, -0.95, -0.4, 0.011, color(METAL));
      m.box('grit', -0.026, -0.01, -0.5, 0.026, 0.04, -0.28, color(WOOD));
      m.box('grit', -0.028, -0.025, -0.28, 0.028, 0.045, 0.06, color(METAL));
      m.box('grit', -0.022, -0.12, -0.16, 0.022, -0.025, -0.08, color(METAL));
      m.box('grit', -0.03, 0.045, -0.2, 0.03, 0.055, 0.0, color(METAL_L));
      m.rbox('grit', 0, -0.07, 0.04, 0.026, 0.09, 0.035, 0, color('#3a2a1e'));
      m.box('grit', -0.03, -0.06, 0.06, 0.03, 0.04, 0.12, color(WOOD));
      m.box('grit', -0.03, -0.12, 0.12, 0.03, 0.035, 0.38, color(WOOD));
      m.box('grit', -0.032, -0.07, 0.15, 0.032, 0.0, 0.3, color('#0d0e0d'));
    }, sight: 0.068, muzzle: -0.95, grip: -0.38,
  },
  m4: {
    build(m) {
      zcyl(m, 'grit', 0, 0.02, -0.6, -0.36, 0.01, color(METAL));
      m.box('grit', -0.026, -0.01, -0.4, 0.026, 0.05, -0.2, color(POLY));
      m.box('grit', -0.026, -0.03, -0.2, 0.026, 0.055, 0.08, color('#3a3a36'));
      m.box('grit', -0.012, 0.055, -0.4, 0.012, 0.065, 0.06, color(METAL_L));
      m.rbox('grit', 0, -0.09, -0.1, 0.022, 0.13, 0.06, 0.12, color(POLY));
      m.rbox('grit', 0, -0.07, 0.06, 0.025, 0.09, 0.035, 0, color(POLY));
      m.box('grit', -0.012, 0.0, 0.08, 0.012, 0.03, 0.22, color(METAL));
      m.box('grit', -0.03, -0.07, 0.18, 0.03, 0.035, 0.3, color(POLY));
      m.box('grit', -0.004, 0.065, -0.58, 0.004, 0.09, -0.56, color(METAL));
    }, sight: 0.085, muzzle: -0.6, grip: -0.3,
  },
};

// Attachment meshes, positioned on a gun of the given model
function attachmentMeshes(m, gun, spec) {
  const opt = gun.att.optic, muz = gun.att.muzzle, light = gun.att.light;
  let sight = spec.sight;
  if (opt) {
    const a = opt.def.att;
    const y = spec.sight + (a.zoom >= 3 ? 0.035 : 0.03);
    if (a.zoom >= 3) {
      const len = opt.id === 'hunting_scope' ? 0.34 : opt.id === 'acog' ? 0.16 : 0.26;
      const r = opt.id === 'hunting_scope' ? 0.022 : 0.017;
      zcyl(m, 'grit', 0, y, -0.12 - len, -0.12, r, color('#1e201e'), 10);
      zcyl(m, 'grit', 0, y, -0.12 - len - 0.03, -0.12 - len, r * 1.35, color('#232523'), 10);
      zcyl(m, 'grit', 0, y, -0.12, -0.08, r * 1.25, color('#232523'), 10);
      m.box('grit', -0.012, spec.sight, -0.12 - len * 0.7, 0.012, y - r + 0.003, -0.12 - len * 0.3, color('#2a2c2a'));
      if (opt.id === 'pso1') m.box('grit', -0.03, spec.sight - 0.01, -0.22, -0.01, y, -0.12, color('#2a2c2a'));
    } else {
      m.box('grit', -0.022, spec.sight, -0.2, 0.022, y + 0.02, -0.12, color('#2a2c2a'));
      m.box('grit', -0.018, y - 0.012, -0.2, 0.018, y + 0.016, -0.195, color('#3a5a4a'));
    }
    sight = y;
  }
  if (muz) {
    const sup = muz.def.att.noise;
    const len = sup ? (gun.def.gun.model === 'pistol' ? 0.13 : 0.2) : 0.06;
    zcyl(m, 'grit', 0, gun.def.gun.model === 'pistol' ? 0.012 : 0.02, spec.muzzle - len, spec.muzzle + 0.01, sup ? 0.02 : 0.015, color('#1c1d1c'), 8);
  }
  if (light) {
    zcyl(m, 'grit', 0.03, -0.005, spec.muzzle * 0.6 - 0.08, spec.muzzle * 0.6, 0.014, color('#2a2a28'), 8);
  }
  return sight;
}

const MELEE = {
  kitchen_knife(m) { m.box('grit', -0.012, -0.05, -0.02, 0.012, 0.0, 0.08, color('#222')); m.box('grit', -0.003, -0.035, -0.22, 0.003, -0.005, -0.02, color('#b8bab8')); },
  hunting_knife(m) { m.box('grit', -0.014, -0.05, -0.02, 0.014, 0.0, 0.09, color('#6a4a2a')); m.box('grit', -0.004, -0.04, -0.24, 0.004, 0.0, -0.02, color('#a8aaa8')); },
  screwdriver(m) { m.box('grit', -0.014, -0.03, -0.02, 0.014, 0.0, 0.08, color('#c8a020')); zcyl(m, 'grit', 0, -0.015, -0.2, -0.02, 0.004, color('#a8aaa8')); },
  hatchet(m) { m.box('grit', -0.014, -0.02, -0.38, 0.014, 0.01, 0.1, color('#7a5a34')); m.box('grit', -0.008, -0.02, -0.42, 0.008, 0.12, -0.32, color('#5a5c5a')); },
  crowbar(m) { m.box('grit', -0.01, -0.01, -0.55, 0.01, 0.01, 0.12, color('#2a3a5a')); m.box('grit', -0.01, -0.01, -0.6, 0.01, 0.07, -0.55, color('#2a3a5a')); },
  baseball_bat(m) { zcyl(m, 'grit', 0, 0, -0.65, 0.12, 0.028, color('#a8804a')); zcyl(m, 'grit', 0, 0, 0.0, 0.12, 0.018, color('#3a3030')); },
  shovel(m) { zcyl(m, 'grit', 0, 0, -0.75, 0.15, 0.016, color('#7a5a34')); m.box('grit', -0.09, -0.01, -1.0, 0.09, 0.01, -0.75, color('#5a5c5a')); },
  pipe_wrench(m) { m.box('grit', -0.014, -0.014, -0.35, 0.014, 0.014, 0.1, color('#8a2a22')); m.box('grit', -0.016, -0.02, -0.42, 0.016, 0.08, -0.33, color('#6a6c6a')); },
};

function hand(m, x, y, z, skin, glove) {
  m.rbox('grit', x, y, z, 0.07, 0.07, 0.09, 0, color(glove || skin));
}

// Build the whole first-person view for what you're holding
export function buildViewmodel(item, look) {
  const group = new THREE.Group();
  const holder = new THREE.Group();      // animated (recoil, swing, reload)
  group.add(holder);
  const m = new Mesher();
  const sleeve = look.jacket || '#b8907a', skin = look.skin || '#c99d7d', glove = look.gloves;
  const info = { group, holder, sight: 0, muzzle: new THREE.Vector3(0, 0, -0.5), kind: 'fists', ads: new THREE.Vector3(0, -0.06, -0.3), hip: new THREE.Vector3(0.2, -0.2, -0.42) };
  const def = item?.def;
  if (def && def.gun) {
    const spec = GUNS[def.gun.model] || GUNS.rifle;
    spec.build(m);
    const sight = attachmentMeshes(m, item, spec);
    info.kind = 'gun';
    info.muzzle.set(0, 0.015, spec.muzzle - 0.02);
    // right hand on the grip, left hand on the foregrip
    hand(m, 0, -0.07, 0.02, skin, glove);
    m.rbox('grit', 0.03, -0.12, 0.16, 0.08, 0.08, 0.26, 0.25, color(sleeve));
    if (spec.grip) {
      hand(m, -0.01, -0.04, spec.grip, skin, glove);
      m.rbox('grit', -0.09, -0.1, spec.grip + 0.17, 0.08, 0.08, 0.34, -0.5, color(sleeve));
    } else {
      hand(m, -0.03, -0.08, 0.0, skin, glove);
      m.rbox('grit', -0.1, -0.13, 0.15, 0.08, 0.08, 0.26, -0.35, color(sleeve));
    }
    info.ads.set(0, -sight, def.gun.model === 'pistol' ? -0.33 : -0.2);
    info.hip.set(0.2, -0.15, def.gun.model === 'pistol' ? -0.42 : -0.36);
  } else if (def && MELEE[def.id]) {
    MELEE[def.id](m);
    hand(m, 0, -0.015, 0.04, skin, glove);
    m.rbox('grit', 0.05, -0.07, 0.2, 0.08, 0.08, 0.28, 0.3, color(sleeve));
    info.kind = 'melee';
    info.hip.set(0.2, -0.2, -0.38);
  } else if (def) {
    // any other item: held up in the right hand
    hand(m, 0, -0.03, 0.02, skin, glove);
    m.rbox('grit', 0.05, -0.08, 0.17, 0.08, 0.08, 0.26, 0.3, color(sleeve));
    info.kind = 'item';
    info.hip.set(0.2, -0.22, -0.4);
  } else {
    // fists
    hand(m, 0.12, 0, 0, skin, glove);
    m.rbox('grit', 0.16, -0.06, 0.16, 0.08, 0.08, 0.28, 0.3, color(sleeve));
    hand(m, -0.12, 0, 0.02, skin, glove);
    m.rbox('grit', -0.16, -0.06, 0.18, 0.08, 0.08, 0.28, -0.3, color(sleeve));
    info.hip.set(0, -0.42, -0.38);
  }
  const g = m.build({ castShadow: false, receiveShadow: false });
  holder.add(g);
  // a small card for held non-weapon items
  if (def && info.kind === 'item' && item.iconMaterial) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(def.size[0] * 0.07, def.size[1] * 0.07), item.iconMaterial);
    card.position.set(0, 0.03, -0.03); card.rotation.y = 0.3;
    holder.add(card);
  }
  // muzzle flash (hidden until firing)
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), flashMat);
  flash.scale.set(1, 1, 2.2);
  flash.position.copy(info.muzzle);
  flash.visible = false;
  holder.add(flash);
  info.flash = flash;
  group.position.copy(info.hip);
  return info;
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
