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
import { circleHitsRects } from './collide.js';
import * as sfx from '../audio/audio.js';

const MAX_SPEED = 46;        // m/s (about 165 km/h)
const FLY_SPEED = 11;        // below this the rotor can't hold you up
const GEAR = 0.0;            // wheels touch the ground at the model's origin
const SEAT_EYE = new THREE.Vector3(0, 1.58, -0.5);

function buildModel() {
  const m = new Mesher();
  const yellow = color('#c79a1e'), dark = color('#2b2d2e'), grey = color('#6c7072'), black = color('#151515'), seat = color('#3a3a36');
  // keel and nose pod
  m.box('grit', -0.06, 0.42, -1.7, 0.06, 0.54, 2.7, grey);
  m.box('grit', -0.34, 0.5, -2.05, 0.34, 0.86, -0.75, yellow);
  m.box('grit', -0.26, 0.86, -2.0, 0.26, 0.92, -1.25, yellow);
  m.box('glass', -0.3, 0.92, -1.24, 0.3, 1.2, -1.2, [1, 1, 1]);          // low windscreen
  m.box('grit', -0.22, 0.84, -1.12, 0.22, 0.9, -1.0, dark);               // instrument panel
  // seat
  m.box('grit', -0.26, 0.55, -0.85, 0.26, 0.7, -0.25, seat);
  m.box('grit', -0.26, 0.7, -0.3, 0.26, 1.45, -0.18, seat);
  // engine and fuel tank behind the seat
  m.box('grit', -0.28, 0.6, -0.15, 0.28, 1.25, 0.55, dark);
  m.box('grit', -0.2, 1.25, -0.1, 0.2, 1.45, 0.4, yellow);
  // mast up to the rotor head
  m.box('grit', -0.06, 1.0, 0.0, 0.06, 2.55, 0.12, grey);
  m.box('grit', -0.1, 2.5, -0.06, 0.1, 2.65, 0.18, dark);
  // tail boom, fin and stabiliser
  m.box('grit', -0.05, 0.54, 2.2, 0.05, 1.0, 2.3, grey);
  m.box('grit', -0.03, 0.95, 2.1, 0.03, 2.0, 2.85, yellow);
  m.box('grit', -0.8, 1.0, 2.35, 0.8, 1.04, 2.8, yellow);
  // landing gear
  m.box('grit', -0.95, 0.3, 0.12, 0.95, 0.36, 0.22, grey);
  for (const [x, z, r] of [[-0.95, 0.17, 0.25], [0.95, 0.17, 0.25], [0, -1.75, 0.18]]) {
    m.setTransform(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, r, z));
    m.cyl('grit', 0, -0.07, 0, r, 0.07, r, 10, black);
    m.setTransform(null);
  }
  m.box('grit', -0.03, 0.18, -1.78, 0.03, 0.5, -1.72, grey);
  const body = m.build();

  // main rotor (spins around the mast, tilted back a little)
  const rm = new Mesher();
  rm.box('grit', -4.2, -0.012, -0.08, 4.2, 0.012, 0.08, dark);
  rm.box('grit', -0.15, -0.05, -0.15, 0.15, 0.05, 0.15, grey);
  const rotor = new THREE.Group();
  rotor.add(rm.build({ castShadow: true }));
  rotor.position.set(0, 2.68, 0.06);
  rotor.rotation.x = 0.1;
  // pusher propeller behind the engine
  const pm = new Mesher();
  pm.box('grit', -0.85, -0.07, -0.015, 0.85, 0.07, 0.015, dark);
  const prop = new THREE.Group();
  prop.add(pm.build());
  prop.position.set(0, 0.95, 0.62);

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
    if (this.altitude < 9 && this.speed > 0.5) {
      const probe = { x: nx + fx * 2, y: nz + fz * 2 };
      if (circleHitsRects(g.world, probe, 1.2)) {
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
