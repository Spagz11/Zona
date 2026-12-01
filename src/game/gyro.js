// A single-seat gyrocopter for surveying the map (spawned from the admin tools).
// Open-frame autogyro: a free-spinning rotor on a mast, a pusher propeller behind
// the seat, a small nose pod and a tail with fin and stabiliser.
//
// Controls while flying:
//   move stick up/down = throttle up/down,  left/right = turn
//   jump button (hold) = climb,  crouch button (hold) = descend
//   drag the right side to look around,  hand button = get out (once landed)

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from '../render3d/mesher.js';
import { MAT } from '../render3d/materials.js';
import { strut, tube } from '../render3d/props2.js';
import { circleHitsRects } from './collide.js';
import { buildingTop } from '../render3d/buildings.js';
import { S } from '../world/tiles.js';
import * as sfx from '../audio/audio.js';

const MAX_SPEED = 46;        // m/s (about 165 km/h)
const FLY_SPEED = 11;        // below this the rotor can't hold you up
const GEAR = 0.0;            // wheels touch the ground at the model's origin
const SEAT_EYE = new THREE.Vector3(0, 1.36, -0.5);

function buildModel() {
  // Open-frame single-seat gyroplane (Rotax 912-style pusher), forward is -Z.
  const m = new Mesher();
  const PAINT = MAT.gunPoly, ALU = MAT.gunMetal;
  const red = color('#b3261e'), white = color('#ecebe6'), alu = color('#b9bcbf'), black = color('#141516'), seatC = color('#262626'), grey = color('#55585b'), dkgrey = color('#34373a');
  // keel: square aluminium tube, nose to tail
  m.box(ALU, -0.05, 0.28, -1.75, 0.05, 0.38, 2.95, alu);
  // nose pod: tapered fibreglass shell over the pedals, painted red with a white stripe
  const pod = [[-2.05, 0.10, 0.36, 0.62], [-1.85, 0.22, 0.32, 0.84], [-1.55, 0.27, 0.30, 0.98], [-1.2, 0.30, 0.29, 1.05], [-0.95, 0.31, 0.3, 1.02]];
  for (let i = 0; i < pod.length - 1; i++) {
    const [z0, w0, y00, y10] = pod[i], [z1, w1, y01, y11] = pod[i + 1];
    const w = (w0 + w1) / 2, yb = (y00 + y01) / 2, yt = (y10 + y11) / 2;
    m.box(PAINT, -w, yb, z0, w, yt, z1, red);
    m.box(PAINT, -w - 0.005, yb + (yt - yb) * 0.45, z0, w + 0.005, yb + (yt - yb) * 0.55, z1, white);
  }
  m.box(PAINT, -0.17, 0.98, -1.25, 0.17, 1.12, -0.98, dkgrey);                 // instrument pod
  m.box('grit', -0.13, 1.0, -1.255, 0.13, 1.1, -1.25, color('#0c0d0e'));       // dials
  // windscreen: two angled perspex panes
  m.setTransform(new THREE.Matrix4().makeRotationX(-0.55).setPosition(0, 1.02, -1.18));
  m.box('glass', -0.3, 0, -0.01, 0.3, 0.42, 0.01, [1, 1, 1]);
  m.setTransform(null);
  // seat on the mast: padded pan and back with headrest
  m.box(PAINT, -0.24, 0.42, -0.85, 0.24, 0.58, -0.3, seatC);
  m.setTransform(new THREE.Matrix4().makeRotationX(0.18).setPosition(0, 0.58, -0.22));
  m.box(PAINT, -0.24, 0, -0.06, 0.24, 0.78, 0.06, seatC);
  m.box(PAINT, -0.14, 0.8, -0.05, 0.14, 1.0, 0.05, seatC);
  m.setTransform(null);
  m.box(PAINT, -0.2, 0.3, -0.75, 0.2, 0.42, -0.25, white);                       // fuel tank under the seat
  // mast: twin tubes up to the rotor head, braced to the keel
  for (const x of [-0.06, 0.06]) strut(m, ALU, [x, 0.38, -0.02], [x, 2.25, 0.02], 0.035, alu);
  strut(m, ALU, [0, 0.38, -0.75], [0, 1.3, -0.04], 0.025, alu);
  // rotor head: gimbal block, teeter bolt, pre-rotator gearbox
  m.box(ALU, -0.09, 2.25, -0.08, 0.09, 2.42, 0.1, grey);
  m.box(ALU, -0.04, 2.42, -0.1, 0.04, 2.52, 0.1, dkgrey);
  m.box(ALU, 0.06, 2.1, -0.05, 0.14, 2.28, 0.05, dkgrey);
  // engine: flat-four with cylinder heads, radiator and exhaust, behind the mast
  m.box(ALU, -0.24, 0.62, 0.12, 0.24, 0.98, 0.72, dkgrey);
  for (const x of [-0.31, 0.31]) for (const z of [0.25, 0.55]) m.box(ALU, x - 0.07, 0.72, z - 0.08, x + 0.07, 0.9, z + 0.08, grey);
  m.box(ALU, -0.18, 0.98, 0.2, 0.18, 1.12, 0.55, grey);                        // intake / airbox
  m.box(ALU, -0.22, 0.42, 0.18, 0.22, 0.62, 0.32, color('#1e2224'));          // radiator
  tube(m, ALU, [0.2, 0.68, 0.7], [0.25, 0.55, 0.95], 0.035, color('#7a6a58'), 6); // exhaust
  m.box(ALU, -0.12, 1.06, 0.72, 0.12, 1.3, 0.92, dkgrey);                       // reduction gearbox
  // engine mount struts to the keel
  for (const x of [-0.18, 0.18]) strut(m, ALU, [x, 0.62, 0.4], [0, 0.38, 0.6], 0.02, alu);
  // tail: keel to fin, big fin with rudder, low stabiliser, tail wheel
  m.box(PAINT, -0.025, 0.38, 2.25, 0.025, 1.95, 2.75, white);                  // fin
  m.box(PAINT, -0.026, 0.38, 2.75, 0.026, 1.85, 3.05, red);                     // rudder
  m.box(PAINT, -0.026, 1.65, 2.25, 0.026, 1.95, 2.75, red);
  m.box(PAINT, -0.75, 0.42, 2.4, 0.75, 0.46, 2.85, white);                      // horizontal stabiliser
  m.box(PAINT, -0.76, 0.41, 2.4, -0.72, 0.62, 2.85, red); m.box(PAINT, 0.72, 0.41, 2.4, 0.76, 0.62, 2.85, red);
  strut(m, ALU, [0, 0.28, 2.9], [0, 0.08, 3.0], 0.02, alu);
  m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.07, 3.0));
  m.cyl('grit', 0, -0.025, 0, 0.07, 0.025, 0.07, 8, black);
  m.setTransform(null);
  // main gear: sprung legs out to wheels with spats
  for (const sx of [-1, 1]) {
    strut(m, ALU, [0, 0.3, 0.05], [sx * 0.85, 0.22, 0.12], 0.03, alu);
    strut(m, ALU, [0, 0.36, -0.4], [sx * 0.85, 0.24, 0.12], 0.02, alu);
    m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(sx * 0.9, 0.2, 0.12));
    m.cyl('grit', 0, -0.06, 0, 0.2, 0.06, 0.2, 12, black);
    m.setTransform(null);
    m.box(PAINT, sx * 0.9 - 0.085, 0.12, -0.18, sx * 0.9 + 0.085, 0.42, 0.42, red);   // spat
  }
  // nose wheel with fork
  strut(m, ALU, [0, 0.3, -1.7], [0, 0.14, -1.78], 0.025, alu);
  m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.14, -1.78));
  m.cyl('grit', 0, -0.04, 0, 0.14, 0.04, 0.14, 10, black);
  m.setTransform(null);
  const body = m.build();

  // main rotor: two long aluminium blades (8.4 m), slightly drooping, coloured tips
  const rm = new Mesher();
  for (const sx of [-1, 1]) {
    rm.box(ALU, sx > 0 ? 0.15 : -4.2, -0.012, -0.095, sx > 0 ? 4.2 : -0.15, 0.012, 0.095, alu);
    rm.box(PAINT, sx > 0 ? 3.85 : -4.21, -0.013, -0.096, sx > 0 ? 4.21 : -3.85, 0.013, 0.096, red);
  }
  rm.box(ALU, -0.2, -0.03, -0.06, 0.2, 0.03, 0.06, dkgrey);
  const rotor = new THREE.Group();
  rotor.add(rm.build({ castShadow: true }));
  rotor.position.set(0, 2.5, 0.0);
  rotor.rotation.x = 0.08;
  // three-blade composite pusher propeller with a spinner
  const pm = new Mesher();
  for (let i = 0; i < 3; i++) {
    pm.setTransform(new THREE.Matrix4().makeRotationZ((i / 3) * Math.PI * 2));
    pm.box(PAINT, -0.07, 0.08, -0.012, 0.07, 0.84, 0.012, black);
    pm.setTransform(null);
  }
  const prop = new THREE.Group();
  prop.add(pm.build());
  const spinner = new Mesher();
  spinner.setTransform(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  spinner.cyl(PAINT, 0, -0.02, 0, 0.11, 0.2, 0.0, 10, white);
  spinner.setTransform(null);
  prop.add(spinner.build());
  prop.position.set(0, 1.18, 0.98);

  const g = new THREE.Group();
  g.add(body, rotor, prop);
  return { group: g, rotor, prop };
}

export class Gyro {
  constructor(game, x, z, heading = 0) {
    this.game = game;
    this.x = x; this.z = z; this.heading = heading;
    this.y = game.groundAt(x, z) + GEAR;
    this.speed = 0; this.vy = 0; this.throttle = 0; this.rotorSpin = 0; this.bank = 0; this.nose = 0;
    this.yawRate = 0;
    const md = buildModel();
    this.mesh = md.group; this.rotor = md.rotor; this.prop = md.prop;
    game.scene.add(this.mesh);
    this.held = { up: false, down: false };
    this.bindButtons();
    this.place();
  }

  bindButtons() {
    const hold = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', () => { this.held[key] = true; });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => { this.held[key] = false; });
    };
    hold('btn-jump', 'up'); hold('btn-crouch', 'down');
  }

  get ground() { return this.game.groundAt(this.x, this.z); }
  get onGround() { return this.y <= this.ground + GEAR + 0.05; }
  get altitude() { return this.y - this.ground; }
  near(p) { return Math.hypot(p.x - this.x, p.y - this.z) < 3.2; }

  remove() { this.game.scene.remove(this.mesh); sfx.engine({ x: this.x, y: this.y, z: this.z }, 0, 0, false); }

  enter() {
    const g = this.game, p = g.player;
    p.vehicle = this;
    g.controls.crouch = false;
    p.angle = this.heading;
    g.controls.toast('Stick: up/down = throttle, left/right = turn. Hold ↑ to climb, ↓ to descend.', 5000);
    this.updateFlightHud();
  }

  exit() {
    const g = this.game, p = g.player;
    if (!this.onGround || this.speed > 3) { g.controls.toast('Land and slow down first'); return; }
    p.vehicle = null;
    // step out to the left side
    const lx = Math.cos(this.heading - Math.PI / 2) * 1.6, lz = Math.sin(this.heading - Math.PI / 2) * 1.6;
    p.x = this.x + lx; p.y = this.z + lz;
    if (circleHitsRects(g.world, p, 0.28)) g.unstick(p);
    p.feetY = g.groundAt(p.x, p.y); p.vy = 0;
    this.throttle = 0;
    document.getElementById('flight')?.classList.add('hidden');
  }

  // called every frame (flying or parked)
  update(dt) {
    const g = this.game, c = g.controls, p = g.player;
    const flying = p.vehicle === this;
    if (flying && !c.paused && !g.isDead) {
      // throttle from the stick, steering from left/right
      const jx = c.move.x, jy = c.move.y;
      this.throttle = Math.max(0, Math.min(1, this.throttle - jy * dt * 0.7));
      const turn = Math.abs(jx) > 0.08 ? jx : 0;
      const grip = this.onGround ? Math.min(1, this.speed / 4) * 0.8 : 0.35 + 0.65 * Math.min(1, this.speed / 20);
      const yawRate = turn * 0.85 * grip;
      this.yawRate += (yawRate - this.yawRate) * Math.min(1, dt * 4);
      this.heading += this.yawRate * dt;
      p.angle += this.yawRate * dt;          // your view turns with the aircraft
    } else if (!flying) this.throttle = Math.max(0, this.throttle - dt * 0.5);

    // speed follows the throttle (with drag); brakes on the ground
    const target = this.throttle * MAX_SPEED;
    const acc = target > this.speed ? 5 : this.onGround ? 7 : 2.5;
    this.speed += Math.sign(target - this.speed) * Math.min(Math.abs(target - this.speed), acc * dt);

    // vertical: lift needs airspeed; hold altitude unless climbing or descending
    const lift = Math.min(1, Math.max(0, (this.speed - 6) / (FLY_SPEED - 6)));
    let vyT = 0;
    if (flying && this.held.up) vyT = 7 * lift;
    else if (flying && this.held.down) vyT = -7;
    if (!this.onGround && lift < 1) vyT = Math.min(vyT, -4.5 * (1 - lift));   // too slow: settle down gently
    this.vy += (vyT - this.vy) * Math.min(1, dt * 2.5);
    this.rotorSpin += ((this.speed > 2 || !this.onGround ? 0.6 + Math.min(1, this.speed / 25) : this.throttle * 0.4) - this.rotorSpin) * Math.min(1, dt * 0.8);

    // move
    const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
    const nx = this.x + fx * this.speed * dt, nz = this.z + fz * this.speed * dt;
    // low down you can hit buildings (stop dead), higher up the world is clear
    if (this.altitude < 32 && this.speed > 0.5) {
      const probe = { x: nx + fx * 2, y: nz + fz * 2 };
      if (this.blocked(probe.x, probe.y, 1.2)) {
        this.speed = 0; this.throttle = 0;
        if (flying) g.controls.toast('Crashed into something!');
      } else { this.x = nx; this.z = nz; }
    } else { this.x = nx; this.z = nz; }
    this.x = Math.max(5, Math.min(g.world.width - 5, this.x)); this.z = Math.max(5, Math.min(g.world.height - 5, this.z));
    this.y += this.vy * dt;
    const gy = this.ground + GEAR;
    if (this.y <= gy) {
      if (this.vy < -6) { this.speed *= 0.3; if (flying && !g.admin.god) g.playerHit((-this.vy - 6) * 6, false, null, 'a hard landing'); }
      this.y = gy; this.vy = Math.max(0, this.vy);
    }
    this.y = Math.min(this.y, gy + 900);

    // body attitude
    this.bank += (-this.yawRate * 0.45 * Math.min(1, this.speed / 15) - this.bank) * Math.min(1, dt * 3);
    this.nose += ((this.onGround ? 0 : -this.vy * 0.015 + (target - this.speed) * -0.004) - this.nose) * Math.min(1, dt * 2);
    this.place();
    this.rotor.rotation.y += this.rotorSpin * 38 * dt;
    this.prop.rotation.z += (0.15 + this.throttle) * 55 * dt;

    // sound, and the infected hear you coming
    const on = flying || this.throttle > 0.01;
    sfx.engine({ x: this.x, y: this.y + 1, z: this.z }, this.throttle, this.rotorSpin, on);
    if (on) {
      this.noiseT = (this.noiseT || 0) - dt;
      if (this.noiseT <= 0) { this.noiseT = 1; const loud = Math.max(0, 70 - this.altitude * 0.5); if (loud > 5) { g.infected.noise(this.x, this.z, loud); g.people.noise(this.x, this.z, loud); } }
    }
    if (flying) {
      p.x = this.x; p.y = this.z;
      this.updateFlightHud();
    }
  }

  // is there something solid at this height? (buildings, trees, props each have their own height)
  blocked(x, z, r) {
    const w = this.game.world, y = this.y + 0.3;
    for (let ty = Math.floor(z - r); ty <= Math.floor(z + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (!w.inBounds(tx, ty)) return true;
      const k = w.idx(tx, ty);
      const owner = w.rectOwner[k];
      if (owner && w.struct[k] && y < buildingTop(w.buildings[owner - 1]) + 2.5) return true;
      if (w.struct[k] === S.FENCE && y < w.heightAt(tx, ty) + 1.3) return true;
      const extra = w.rects.get(k);
      if (extra) for (const rr of extra) if (y < w.heightAt(tx, ty) + (rr.h ?? 2)) return true;
    }
    return false;
  }

  place() {
    const m = this.mesh;
    m.position.set(this.x, this.y, this.z);
    m.rotation.order = 'YXZ';
    m.rotation.y = -this.heading - Math.PI / 2;
    m.rotation.z = this.bank;
    m.rotation.x = this.nose;
  }

  // where your eyes are in the seat
  eye(out) {
    out.copy(SEAT_EYE).applyEuler(this.mesh.rotation).add(this.mesh.position);
    return out;
  }

  updateFlightHud() {
    const el = document.getElementById('flight');
    if (!el) return;
    el.classList.remove('hidden');
    const t = Math.round(this.throttle * 100);
    el.textContent = `${Math.round(this.speed * 3.6)} km/h · ${Math.round(this.altitude)} m · throttle ${t}%`;
  }

  toJSON() { return { x: +this.x.toFixed(1), z: +this.z.toFixed(1), h: +this.heading.toFixed(3) }; }
}
