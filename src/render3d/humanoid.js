// A skinned low-poly human used for the infected and for other survivors,
// bandits and soldiers. One mesh + a small skeleton per character, so it is
// cheap to draw, and it can be posed: walking, running, shambling, aiming.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from './mesher.js';
import { MAT } from './materials.js';
import { mulberry32 } from '../rng.js';

// bone name -> [parent, rest position relative to the parent]
const RIG = {
  root: [null, [0, 0, 0]],
  hips: ['root', [0, 0.95, 0]],
  spine: ['hips', [0, 0.05, 0]],
  head: ['spine', [0, 0.6, 0]],
  uArmL: ['spine', [-0.24, 0.47, 0]],
  lArmL: ['uArmL', [0, -0.3, 0]],
  uArmR: ['spine', [0.24, 0.47, 0]],
  lArmR: ['uArmR', [0, -0.3, 0]],
  thighL: ['hips', [-0.1, 0, 0]],
  shinL: ['thighL', [0, -0.46, 0]],
  thighR: ['hips', [0.1, 0, 0]],
  shinR: ['thighR', [0, -0.46, 0]],
};
const NAMES = Object.keys(RIG);

const geoCache = new Map();

// look: { shirt, pants, boots, skin, hair, hat, helmet, vest, backpack, zombie }
function buildGeometry(look, key) {
  if (geoCache.has(key)) return geoCache.get(key);
  const rand = mulberry32(key.length * 31 + key.charCodeAt(1));
  const parts = [];   // [mesher, boneIndex]
  const part = (bone, fn) => { const m = new Mesher(); fn(m); parts.push([m, NAMES.indexOf(bone)]); };
  const C = (h) => color(h);
  const shirt = C(look.shirt), pants = C(look.pants), skin = C(look.skin), boots = C(look.boots || '#2a241e');
  const dark = shirt.map((v) => v * 0.75);
  const cyl = (m, x, y0, y1, r0, r1, col, z = 0) => m.cyl(MAT.cloth, x, y0, z, r0, y1, r1, 7, col, { cap: true });

  part('hips', (m) => { m.box(MAT.cloth, -0.17, 0.84, -0.11, 0.17, 1.03, 0.11, pants); m.box(MAT.cloth, -0.175, 0.98, -0.115, 0.175, 1.04, 0.115, C('#2a2420')); });
  part('spine', (m) => {
    m.box(MAT.cloth, -0.18, 1.02, -0.115, 0.18, 1.32, 0.115, shirt);           // belly
    m.box(MAT.cloth, -0.21, 1.3, -0.125, 0.21, 1.5, 0.125, shirt);             // chest
    m.box(MAT.cloth, -0.24, 1.44, -0.11, 0.24, 1.52, 0.11, dark);              // shoulders
    m.box(MAT.cloth, -0.05, 1.3, -0.128, 0.05, 1.48, -0.12, dark);             // zip / collar
    m.cyl(MAT.skin, 0, 1.5, 0, 0.05, 1.6, 0.05, 7, skin, { cap: true });                                        // neck
    if (look.vest) { m.box(MAT.cloth, -0.215, 1.12, -0.14, 0.215, 1.46, 0.14, C(look.vest)); for (const x of [-0.12, 0.06]) m.box(MAT.cloth, x, 1.16, -0.16, x + 0.07, 1.26, -0.14, C(look.vest).map((v) => v * 0.8)); }
    if (look.backpack) m.box(MAT.cloth, -0.17, 1.1, 0.12, 0.17, 1.48, 0.32, C(look.backpack));
    if (look.zombie) for (let i = 0; i < 3; i++) { const x = -0.15 + rand() * 0.25, y = 1.05 + rand() * 0.35; m.box(MAT.cloth, x, y, -0.128, x + 0.06 + rand() * 0.08, y + 0.05 + rand() * 0.1, -0.12, C('#3a0e0a')); }
  });
  part('head', (m) => {
    m.blob(MAT.skin, 0, 1.72, -0.01, 0.105, 0.125, 0.115, skin, rand, 0.06, 1);
    m.box(MAT.cloth, -0.06, 1.72, -0.12, -0.025, 1.745, -0.105, look.zombie ? C('#1a0605') : C('#1e1a16'));
    m.box(MAT.cloth, 0.025, 1.72, -0.12, 0.06, 1.745, -0.105, look.zombie ? C('#1a0605') : C('#1e1a16'));
    m.box(MAT.skin, -0.012, 1.68, -0.13, 0.012, 1.715, -0.11, skin.map((v) => v * 0.9));
    m.box(MAT.cloth, -0.035, 1.645, -0.122, 0.035, 1.66, -0.112, look.zombie ? C('#2a0806') : skin.map((v) => v * 0.7));
    if (look.helmet) m.blob(MAT.cloth, 0, 1.79, 0, 0.135, 0.09, 0.14, C(look.helmet), rand, 0.03, 1);
    else if (look.hat) m.blob(MAT.cloth, 0, 1.8, 0.01, 0.115, 0.075, 0.12, C(look.hat), rand, 0.05, 1);
    else m.blob(MAT.cloth, 0, 1.79, 0.02, 0.11, 0.065, 0.11, C(look.hair || '#2a2018'), rand, 0.08, 1);
  });
  for (const s of ['L', 'R']) {
    const x = s === 'L' ? -0.25 : 0.25;
    part('uArm' + s, (m) => cyl(m, x, 1.17, 1.48, 0.05, 0.06, shirt));
    part('lArm' + s, (m) => { if (look.zombie) m.cyl(MAT.skin, x, 0.92, 0, 0.042, 1.17, 0.05, 7, skin, { cap: true }); else cyl(m, x, 0.92, 1.17, 0.042, 0.05, shirt); m.box(look.gloves ? MAT.cloth : MAT.skin, x - 0.035, 0.8, -0.03, x + 0.035, 0.92, 0.04, look.gloves ? C(look.gloves) : skin); });
    const lx = s === 'L' ? -0.1 : 0.1;
    part('thigh' + s, (m) => cyl(m, lx, 0.5, 0.96, 0.065, 0.085, pants));
    part('shin' + s, (m) => { cyl(m, lx, 0.1, 0.5, 0.055, 0.065, pants); m.box(MAT.cloth, lx - 0.06, 0, -0.15, lx + 0.06, 0.12, 0.07, boots); });
  }
  // merge into one skinned geometry with two material groups (clothes, skin)
  const mats = [MAT.cloth, MAT.skin];
  const A = mats.map(() => ({ position: [], normal: [], uv: [], color: [], skinIndex: [], skinWeight: [] }));
  for (const [m, bone] of parts) for (const { mat, geo } of m.geometries()) {
    const arrays = A[mat === MAT.skin ? 1 : 0];
    const n = geo.attributes.position.count;
    for (const a of ['position', 'normal', 'uv', 'color']) arrays[a].push(...geo.attributes[a].array);
    for (let i = 0; i < n; i++) { arrays.skinIndex.push(bone, 0, 0, 0); arrays.skinWeight.push(1, 0, 0, 0); }
    geo.dispose();
  }
  const cat = (k) => A[0][k].concat(A[1][k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(cat('position'), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(cat('normal'), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(cat('uv'), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cat('color'), 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cat('skinIndex'), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(cat('skinWeight'), 4));
  const n0 = A[0].position.length / 3, n1 = A[1].position.length / 3;
  g.addGroup(0, n0, 0); g.addGroup(n0, n1, 1);
  g.computeBoundingSphere();
  geoCache.set(key, g);
  return g;
}

export function buildHumanoid(look) {
  const key = JSON.stringify(look);
  const geo = buildGeometry(look, key);
  const bones = {};
  for (const n of NAMES) {
    const b = new THREE.Bone();
    b.name = n;
    b.position.set(...RIG[n][1]);
    bones[n] = b;
    if (RIG[n][0]) bones[RIG[n][0]].add(b);
  }
  const mesh = new THREE.SkinnedMesh(geo, [MAT.cloth, MAT.skin]);
  mesh.add(bones.root);
  mesh.bind(new THREE.Skeleton(NAMES.map((n) => bones[n])));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return { mesh, bones };
}

// Pose the skeleton. mode: walk | run | zombie | aim | idle; phase advances with distance walked.
export function pose(b, { phase = 0, amount = 0, mode = 'walk', lean = 0, attack = 0, crouch = 0 }) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const stride = mode === 'run' ? 0.8 : mode === 'zombie' ? 0.45 : 0.55;
  b.thighL.rotation.x = s * stride * amount + crouch * 0.9;
  b.thighR.rotation.x = -s * stride * amount + crouch * 0.9;
  b.shinL.rotation.x = -Math.max(0, -c) * 0.9 * amount - crouch * 1.6;
  b.shinR.rotation.x = -Math.max(0, c) * 0.9 * amount - crouch * 1.6;
  b.hips.position.y = 0.95 - crouch * 0.35 + Math.abs(c) * 0.03 * amount;
  b.spine.rotation.x = -(lean + (mode === 'run' ? 0.15 : 0)) - crouch * 0.3;
  b.spine.rotation.y = Math.sin(phase) * 0.06 * amount;
  b.head.rotation.x = mode === 'zombie' ? -0.25 : -lean * 0.5;
  b.head.rotation.z = mode === 'zombie' ? Math.sin(phase * 0.4) * 0.25 : 0;
  b.uArmL.rotation.set(0, 0, 0); b.uArmR.rotation.set(0, 0, 0); b.lArmL.rotation.set(0, 0, 0); b.lArmR.rotation.set(0, 0, 0);
  if (mode === 'zombie') {
    const reach = 1.25 + attack * 0.8;
    b.uArmL.rotation.x = reach + s * 0.2 * amount; b.uArmR.rotation.x = reach - s * 0.2 * amount;
    b.lArmL.rotation.x = 0.15; b.lArmR.rotation.x = 0.15 - attack * 0.4;
  } else if (mode === 'aim') {
    b.uArmR.rotation.x = 1.4; b.uArmR.rotation.z = 0.15; b.lArmR.rotation.x = 0.25;
    b.uArmL.rotation.x = 1.45; b.uArmL.rotation.z = -0.55; b.lArmL.rotation.x = 0.45;
    b.spine.rotation.y = 0.15;
  } else {
    const sw = mode === 'run' ? 0.9 : 0.5;
    b.uArmL.rotation.x = -s * sw * amount; b.uArmR.rotation.x = s * sw * amount;
    b.uArmL.rotation.z = -0.08; b.uArmR.rotation.z = 0.08;
    b.lArmL.rotation.x = 0.2 + (mode === 'run' ? 0.9 : 0.2); b.lArmR.rotation.x = 0.2 + (mode === 'run' ? 0.9 : 0.2);
  }
}
