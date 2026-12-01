// The infected: spawning, low-poly bodies with procedural animation, senses
// (sight and hearing), chasing, attacking and dying.

import * as THREE from '../../lib/three.module.min.js';
import { Mesher, color } from '../render3d/mesher.js';
import { MAT } from '../render3d/materials.js';
import { buildHumanoid, pose } from '../render3d/humanoid.js';
import { moveCircle } from './collide.js';
import { findPath } from './nav.js';
import { S } from '../world/tiles.js';
import { makeLoot } from '../items/loot.js';
import * as sfx from '../audio/audio.js';

const RADIUS = 0.3;
const SPEED = { wander: 0.55, investigate: 1.1, chase: 2.1 };
const SIGHT = 26, FOV_COS = Math.cos((110 / 2) * Math.PI / 180);

const LOOKS = {
  civilian: { shirts: ['#6a5a4a', '#4a5a6a', '#7a3a32', '#5a6a4a', '#8a8a7a', '#5a4a5a'], pants: ['#3a3a4a', '#4a4030', '#2a2a2a', '#3a4a5a'] },
  police: { shirts: ['#3a4a5a'], pants: ['#2e3a46'] },
  military: { shirts: ['#55553a', '#4e5236'], pants: ['#4a4a30'] },
};
const LOOT = {
  civilian: { rags: 3, bandage: 1, beans: 1, soda: 1, apple: 1, ammo_9x18: 0.6, matches: 1, knit_cap: 0.5, painkillers: 0.5, crackers: 1, mag_makarov: 0.2, kitchen_knife: 0.3 },
  police: { ammo_9x18: 2, mag_makarov: 1, bandage: 1, makarov: 0.25, weapon_light: 0.3, painkillers: 0.6 },
  military: { ammo_762x39: 1.5, mag_akm: 0.4, tushonka: 1, bandage: 1, ammo_556: 0.4, military_helmet: 0.2, canteen: 0.5 },
};

function pickWeighted(t) {
  const e = Object.entries(t), total = e.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of e) { r -= w; if (r <= 0) return k; }
  return e[0][0];
}

// ---- Model -------------------------------------------------------------------------
const SKIN = ['#8e9c80', '#9a9c86', '#7e8c76', '#a29a8a'];
function buildBody(kind, v) {
  const L = LOOKS[kind];
  const look = {
    shirt: L.shirts[v % L.shirts.length], pants: L.pants[(v * 7) % L.pants.length], skin: SKIN[v % SKIN.length],
    hair: ['#2a2018', '#4a3a28', '#1a1a1a', '#6a6a62'][v % 4], zombie: true,
    helmet: kind === 'military' && v % 2 ? '#4a5236' : null, vest: kind === 'military' ? '#3e4230' : kind === 'police' && v % 2 ? '#2a3440' : null,
    hat: kind === 'civilian' && v % 4 === 1 ? '#3a3036' : null,
  };
  const h = buildHumanoid(look);
  return { root: h.mesh, bones: h.bones };
}

// ---- Infected ---------------------------------------------------------------------
class Zombie {
  constructor(mgr, zone, x, z) {
    this.mgr = mgr; this.zone = zone;
    this.x = x; this.y = z;
    this.kind = zone.kind;
    this.v = Math.floor(Math.random() * 6);
    this.body = buildBody(this.kind, this.v);
    this.angle = Math.random() * Math.PI * 2;
    this.hp = 100;
    this.state = 'wander';
    this.target = null; this.path = null; this.pathT = 0;
    this.phase = Math.random() * 10;
    this.timer = Math.random() * 3; this.senseT = Math.random() * 0.3; this.groanT = 3 + Math.random() * 8;
    this.attackT = 0; this.stagger = 0; this.dead = false; this.deadT = 0; this.lastSeen = 0;
    this.armsOut = Math.random() < 0.5;
    this.pitch = 0.85 + Math.random() * 0.35;
    this.stepT = 0;
    mgr.scene.add(this.body.root);
    this.place();
  }

  get pos() { return { x: this.x, y: this.y }; }
  feet() { return this.mgr.game.groundAt(this.x, this.y); }
  place() {
    const r = this.body.root;
    r.position.set(this.x, this.feet(), this.y);
    r.rotation.y = -this.angle - Math.PI / 2;
  }

  // Hit spheres in world space: [x, y, z, radius, part]
  hitSpheres() {
    const fy = this.feet();
    if (this.dead) return [];
    const lean = this.state === 'chase' ? 0.15 : 0.08;
    const fx = Math.cos(this.angle) * lean, fz = Math.sin(this.angle) * lean;
    return [
      [this.x + fx * 1.8, fy + 1.66, this.y + fz * 1.8, 0.15, 'head'],
      [this.x + fx, fy + 1.3, this.y + fz, 0.27, 'body'],
      [this.x, fy + 0.95, this.y, 0.25, 'body'],
      [this.x, fy + 0.5, this.y, 0.22, 'legs'],
    ];
  }

  hear(x, z, loud) {
    if (this.dead) return;
    if (loud && Math.hypot(x - this.x, z - this.y) < 14) { this.chaseTarget(); return; }
    if (this.state !== 'chase') { this.state = 'investigate'; this.target = { x, y: z }; this.path = null; }
  }

  chaseTarget() {
    if (this.state !== 'chase') sfx.groan(this.soundPos(), { angry: true, pitch: this.pitch });
    this.state = 'chase';
    this.lastSeen = 0;
  }

  soundPos() { return { x: this.x, y: this.feet() + 1.6, z: this.y }; }

  damage(dmg, part, fromX, fromZ) {
    if (this.dead) return;
    const mult = part === 'head' ? 3.5 : part === 'legs' ? 0.6 : 1;
    this.hp -= dmg * mult;
    this.stagger = Math.min(0.5, 0.15 + dmg / 200);
    if (this.hp <= 0) { this.die(fromX, fromZ); return; }
    this.chaseTarget();
  }

  die(fromX, fromZ) {
    this.dead = true; this.deadT = 0;
    this.fallDir = fromX !== undefined ? Math.atan2(this.y - fromZ, this.x - fromX) : this.angle + Math.PI;
    // drop what they had on them
    const n = Math.random() < 0.45 ? 1 : Math.random() < 0.15 ? 2 : 0;
    for (let i = 0; i < n; i++) {
      const it = makeLoot(pickWeighted(LOOT[this.kind]));
      this.mgr.game.inv.dropAt(it, this.x, this.y);
    }
    this.zone.alive--;
    this.zone.respawnAt.push(performance.now() + 5 * 60 * 1000);
  }

  update(dt, player, game) {
    // the nearest living thing to go after: you, or another survivor
    const npc = game.people ? game.people.nearest(this.x, this.y, 16) : null;
    if (npc && npc.d < Math.hypot(player.x - this.x, player.y - this.y)) player = { x: npc.n.x, y: npc.n.y, feetY: npc.n.feet(), npc: npc.n };
    const b = this.body;
    if (this.dead) {
      this.deadT += dt;
      // topple over
      const t = Math.min(1, this.deadT / 0.7);
      b.root.rotation.order = 'YXZ';
      b.root.rotation.y = -this.fallDir - Math.PI / 2;
      b.root.rotation.x = -t * t * Math.PI / 2;
      b.root.position.y = this.feet() + 0.12 * t;
      pose(b.bones, { phase: 0, amount: 0, mode: 'zombie', attack: -t * 0.6 });
      return this.deadT < 150;
    }
    const w = game.world;
    const dx = player.x - this.x, dz = player.y - this.y;
    const dist = Math.hypot(dx, dz);

    // Senses
    this.senseT -= dt;
    if (this.senseT <= 0) {
      this.senseT = 0.3;
      if ((player.npc || !game.isDead) && this.canSee(player, dist, game)) {
        if (this.state !== 'chase') this.chaseTarget();
        this.lastSeen = 0;
        this.target = { x: player.x, y: player.y };
      }
    }
    if (this.state === 'chase') {
      this.lastSeen += dt;
      if (game.isDead || this.lastSeen > 9) { this.state = 'investigate'; this.target = { x: player.x, y: player.y }; }
      else if (this.lastSeen < 3) this.target = { x: player.x, y: player.y };
    }

    // Decide where to go
    let speed = 0, goal = null;
    if (this.state === 'wander') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 4 + Math.random() * 8;
        if (Math.random() < 0.6) {
          const a = Math.random() * 6.28, r = 2 + Math.random() * 7;
          this.target = { x: this.x + Math.cos(a) * r, y: this.y + Math.sin(a) * r };
        } else this.target = null;
      }
      if (this.target) { goal = this.target; speed = SPEED.wander; }
    } else if (this.state === 'investigate') {
      goal = this.target; speed = SPEED.investigate;
      if (!goal || Math.hypot(goal.x - this.x, goal.y - this.y) < 1.2) { this.state = 'wander'; this.target = null; this.timer = 3; }
    } else if (this.state === 'chase') {
      goal = this.target; speed = SPEED.chase;
      // attack
      this.attackT -= dt;
      const reach = Math.abs(player.feetY - this.feet()) < 1.6;
      if (dist < 1.25 && reach && (player.npc || !game.isDead)) {
        speed = 0;
        this.angle = Math.atan2(dz, dx);
        if (this.attackT <= 0) { this.attackT = 1.35; this.swingT = 0.35; this.pendingHit = true; sfx.groan(this.soundPos(), { angry: true, pitch: this.pitch * 1.1 }); }
      }
    }
    if (this.swingT > 0) {
      this.swingT -= dt;
      if (this.swingT <= 0.12 && this.pendingHit) {
        this.pendingHit = false;
        if (dist < 1.5 && player.npc) player.npc.damage(14, 'body', this.x, this.y, false);
        else if (dist < 1.5 && !game.isDead) game.playerHit(7 + Math.random() * 7, Math.random() < 0.3, this);
      }
    }
    if (this.stagger > 0) { this.stagger -= dt; speed *= 0.2; }

    // Move (with simple path finding when blocked or indoors)
    let moved = 0;
    if (goal && speed > 0) {
      let tx = goal.x, ty = goal.y;
      this.pathT -= dt;
      const needPath = this.stuck > 0.6 || w.buildingAt(Math.floor(goal.x), Math.floor(goal.y)) !== w.buildingAt(Math.floor(this.x), Math.floor(this.y));
      if (needPath && this.pathT <= 0 && dist < 60) {
        this.pathT = 1.2;
        this.path = findPath(w, this.x, this.y, goal.x, goal.y, 2500);
        this.stuck = 0;
      }
      if (this.path && this.path.length) {
        const wp = this.path[0];
        if (Math.hypot(wp.x - this.x, wp.y - this.y) < 0.4) this.path.shift();
        if (this.path.length) { tx = this.path[0].x; ty = this.path[0].y; }
      }
      const ddx = tx - this.x, ddz = ty - this.y, dd = Math.hypot(ddx, ddz);
      if (dd > 0.05) {
        const want = Math.atan2(ddz, ddx);
        let diff = want - this.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.angle += diff * Math.min(1, dt * 5);
        const step = Math.min(dd, speed * dt);
        const bx = this.x, by = this.y;
        this.openDoorAhead(game, ddx / dd, ddz / dd);
        const p = { x: this.x, y: this.y };
        moveCircle(w, p, (ddx / dd) * step, (ddz / dd) * step, RADIUS);
        this.x = p.x; this.y = p.y;
        moved = Math.hypot(this.x - bx, this.y - by);
        this.stuck = moved < step * 0.3 ? (this.stuck || 0) + dt : Math.max(0, (this.stuck || 0) - dt);
      }
    }
    // keep apart from the player and each other
    if (dist < 0.75 && dist > 0.001) { const push = (0.75 - dist); this.x -= dx / dist * push; this.y -= dz / dist * push; }

    // Animate: lurching walk
    const pace = moved / Math.max(dt, 0.001);
    this.phase += dt * (1.5 + pace * 2.6);
    const sw = Math.min(1, pace / 1.5);
    const s = Math.sin(this.phase);
    const reachOut = this.state === 'chase' || this.armsOut;
    const attack = this.swingT > 0 ? Math.sin((0.35 - this.swingT) / 0.35 * Math.PI) : 0;
    pose(b.bones, { phase: this.phase, amount: sw, mode: reachOut ? 'zombie' : 'walk', lean: (this.state === 'chase' ? 0.3 : 0.15) - (this.stagger > 0 ? 0.3 : 0), attack });
    if (!reachOut) { b.bones.uArmL.rotation.x = 0.3; b.bones.uArmR.rotation.x = 0.1; }
    b.root.rotation.x = 0;
    this.place();

    // Sounds
    this.groanT -= dt;
    if (this.groanT <= 0 && dist < 40) {
      this.groanT = this.state === 'chase' ? 2.5 + Math.random() * 3 : 6 + Math.random() * 10;
      sfx.groan(this.soundPos(), { angry: this.state === 'chase', pitch: this.pitch });
    }
    if (moved > 0 && dist < 25) {
      this.stepT += moved;
      if (this.stepT > 0.7) { this.stepT = 0; sfx.footstep({ x: this.x, y: this.feet(), z: this.y }, game.surfaceAt(this.x, this.y), 0.5); }
    }
    return true;
  }

  openDoorAhead(game, fx, fz) {
    const w = game.world;
    const tx = Math.floor(this.x + fx * 0.8), ty = Math.floor(this.y + fz * 0.8);
    if (!w.inBounds(tx, ty)) return;
    const k = w.idx(tx, ty);
    if (w.struct[k] !== S.DOORWAY) return;
    const d = w.doors.get(k);
    if (d && !d.open) game.toggleDoor(d, { x: this.x, y: this.y });
  }

  canSee(player, dist, game) {
    let range = SIGHT;
    if (game.controls.crouch) range *= 0.5;
    const inside = game.world.buildingAt(Math.floor(player.x), Math.floor(player.y)) >= 0;
    if (inside) range *= 0.6;
    // darkness and fog hide you, unless your torch gives you away
    if (game.env) { if (!game.lightOn) range *= 0.35 + 0.65 * game.env.daylight(); range *= 0.5 + 0.5 * game.env.visibility; }
    if (dist > range) return false;
    if (dist < 2.2) return true; // too close not to notice
    const fx = Math.cos(this.angle), fz = Math.sin(this.angle);
    if (((player.x - this.x) * fx + (player.y - this.y) * fz) / dist < FOV_COS) return false;
    return game.lineOfSight(this.x, this.y, this.feet() + 1.6, player.x, player.y, player.feetY + 1.5);
  }

  remove() { this.mgr.scene.remove(this.body.root); }
}

export class Infected {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.list = [];
    const w = game.world;
    const tc = w.buildings.find((b) => b.name === 'shop');
    const S = Object.fromEntries((w.settlements || []).map((s) => [s.name, s]));
    const mid = (s) => ({ x: (s.x0 + s.x1) / 2, z: (s.y0 + s.y1) / 2, r: Math.max(s.x1 - s.x0, s.y1 - s.y0) / 2 });
    const extra = [];
    if (S.north) extra.push({ ...mid(S.north), count: 9, kind: 'civilian' });
    if (S.east) extra.push({ ...mid(S.east), count: 11, kind: 'civilian' }, { ...mid(S.east), r: 20, count: 2, kind: 'police' });
    if (S.hamlet) extra.push({ ...mid(S.hamlet), count: 5, kind: 'civilian' });
    if (S.base) extra.push({ ...mid(S.base), count: 14, kind: 'military' });
    this.zones = [
      ...extra,
      { x: tc.x + 4, z: tc.y + 8, r: 45, count: 12, kind: 'civilian' },
      { x: tc.x - 40, z: tc.y + 20, r: 30, count: 5, kind: 'civilian' },
      { x: w.buildings.find((b) => b.name === 'policePost').x + 6, z: w.buildings.find((b) => b.name === 'policePost').y + 3, r: 10, count: 3, kind: 'police' },
      { x: w.camp.x, z: w.camp.y, r: 14, count: 7, kind: 'military' },
      ...w.buildings.filter((b) => b.name === 'shack').map((b) => ({ x: b.x + 2, z: b.y + 2, r: 10, count: 2, kind: 'civilian' })),
      { x: w.width * 0.2, z: w.height * 0.25, r: 90, count: 4, kind: 'civilian' },
      { x: w.width * 0.8, z: w.height * 0.8, r: 90, count: 4, kind: 'civilian' },
      { x: w.width * 0.2, z: w.height * 0.8, r: 90, count: 4, kind: 'civilian' },
      { x: w.width * 0.55, z: w.height * 0.2, r: 90, count: 3, kind: 'civilian' },
    ];
    for (const z of this.zones) { z.alive = 0; z.respawnAt = []; }
    this.spawnT = 0;
  }

  update(dt) {
    const g = this.game, p = g.player;
    this.list = this.list.filter((z) => {
      const keep = z.update(dt, p, g);
      const far = Math.hypot(z.x - p.x, z.y - p.y) > 175;
      if (!keep || (far && !z.dead)) {
        if (far && !z.dead) z.zone.alive--;
        z.remove();
        return false;
      }
      return true;
    });
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1.5; this.trySpawn(); }
  }

  trySpawn() {
    const g = this.game, p = g.player, w = g.world;
    const now = performance.now();
    if (this.list.filter((z) => !z.dead).length >= 30) return;
    for (const zone of this.zones) {
      zone.respawnAt = zone.respawnAt.filter((t) => t > now);
      if (zone.alive + zone.respawnAt.length >= zone.count) continue;
      if (Math.hypot(zone.x - p.x, zone.z - p.y) > 160) continue;
      for (let tries = 0; tries < 6; tries++) {
        const a = Math.random() * 6.28, r = Math.random() * zone.r;
        const x = zone.x + Math.cos(a) * r, z = zone.z + Math.sin(a) * r;
        const d = Math.hypot(x - p.x, z - p.y);
        if (d < 32) continue;
        const tx = Math.floor(x), ty = Math.floor(z);
        if (!w.inBounds(tx, ty) || w.isSolid(tx, ty)) continue;
        // not right in front of you, unless far away
        const fx = Math.cos(p.angle), fz = Math.sin(p.angle);
        if (d < 70 && ((x - p.x) * fx + (z - p.y) * fz) / d > 0.5) continue;
        this.list.push(new Zombie(this, zone, x, z));
        zone.alive++;
        return;
      }
    }
  }

  // Something made a noise: those in range come to look
  noise(x, z, radius) {
    for (const zb of this.list) {
      if (zb.dead) continue;
      const d = Math.hypot(zb.x - x, zb.y - z);
      if (d < radius) zb.hear(x, z, d < radius * 0.35);
    }
  }

  // Bullet / melee hit test along a segment. Returns { zombie, part, t } for the closest hit.
  raycast(ax, ay, az, bx, by, bz) {
    let best = null;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len2 = dx * dx + dy * dy + dz * dz;
    for (const zb of this.list) {
      if (zb.dead) continue;
      if (Math.abs(zb.x - ax) > 200 && Math.abs(zb.x - bx) > 200) continue;
      for (const [sx, sy, sz, r, part] of zb.hitSpheres()) {
        // closest point on segment to sphere centre
        const t = Math.max(0, Math.min(1, ((sx - ax) * dx + (sy - ay) * dy + (sz - az) * dz) / len2));
        const cx = ax + dx * t - sx, cy = ay + dy * t - sy, cz = az + dz * t - sz;
        if (cx * cx + cy * cy + cz * cz < r * r && (!best || t < best.t)) best = { zombie: zb, part, t, x: sx, y: sy, z: sz };
      }
    }
    return best;
  }

  nearestAlive(x, z) {
    let best = null, bd = Infinity;
    for (const zb of this.list) if (!zb.dead) { const d = Math.hypot(zb.x - x, zb.y - z); if (d < bd) { bd = d; best = zb; } }
    return { zombie: best, dist: bd };
  }
}

export { S };
