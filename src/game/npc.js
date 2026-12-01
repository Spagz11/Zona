// Other people: bandits, soldiers and survivors.
//
// - Soldiers hold the military base and the checkpoint and shoot anyone who
//   comes close. Bandits roam in small groups and attack on sight.
// - Survivors wander between villages. They leave you alone unless you
//   threaten them (aim at them or shoot near them), and they fight the infected.
// - Everyone fires real bullets (heard across the map), takes cover poorly,
//   reloads, and drops their gear when killed.

import * as THREE from '../../lib/three.module.min.js';
import { G } from '../world/tiles.js';
import { buildHumanoid, pose } from '../render3d/humanoid.js';
import { worldGun } from '../render3d/viewmodel.js';
import { Item } from '../items/inventory.js';
import { makeLoot } from '../items/loot.js';
import { ITEMS } from '../items/defs.js';
import { moveCircle } from './collide.js';
import { findPath } from './nav.js';
import * as G2 from './guns.js';
import * as sfx from '../audio/audio.js';

const LOADOUT = {
  soldier: { guns: { akm: 6, sks: 1, svd: 0.6, m4: 0.6 }, optic: { kobra: 2, pso1: 1, none: 3 }, shirt: ['#55553a', '#4e5236'], pants: ['#4a4a30'], vest: '#3e4230', helmet: '#4a5236', skill: 0.75, hp: 120, sight: 85 },
  bandit: { guns: { makarov: 3, izh43: 2, mosin: 1.5, akm: 1, kedr: 1 }, optic: { none: 1 }, shirt: ['#2a2a2e', '#3a3026', '#4a3a3a', '#2e3a2e'], pants: ['#2a2a2a', '#3a3a4a'], hat: ['#1a1a1a', '#2a2420'], skill: 0.5, hp: 100, sight: 65 },
  survivor: { guns: { makarov: 2, izh43: 1.5, mosin: 1, none: 2 }, optic: { none: 1 }, shirt: ['#6a5a4a', '#4a5a6a', '#7a3a32', '#5a6a4a', '#c8a020'], pants: ['#3a4a6a', '#2a2a3a', '#5a5040'], skill: 0.45, hp: 100, sight: 55 },
};
const LOOT = {
  soldier: { tushonka: 1, bandage: 1.5, canteen: 1, first_aid: 0.4, gorka_pants: 0.4, military_boots: 0.4 },
  bandit: { vodka: 1, beans: 1, bandage: 1, matches: 1, hunting_knife: 0.6, tourist_bag: 0.4, painkillers: 0.6 },
  survivor: { water_bottle: 1, beans: 1, rags: 1.5, bandage: 1, apple: 1, school_bag: 0.4, sewing_kit: 0.4 },
};
function pick(t, rand = Math.random) { const e = Object.entries(t), s = e.reduce((a, [, w]) => a + w, 0); let r = rand() * s; for (const [k, w] of e) { r -= w; if (r <= 0) return k; } return e[0][0]; }
const choose = (a) => a[Math.floor(Math.random() * a.length)];

class NPC {
  constructor(mgr, faction, x, z, home) {
    this.mgr = mgr; this.faction = faction; this.home = home;
    const L = LOADOUT[faction];
    this.x = x; this.y = z; this.angle = Math.random() * 6.28;
    this.hp = L.hp; this.skill = L.skill * (0.8 + Math.random() * 0.4);
    this.state = 'patrol'; this.hostile = faction !== 'survivor';
    this.target = null; this.goal = null; this.path = null; this.pathT = 0;
    this.phase = 0; this.senseT = Math.random() * 0.3; this.aimT = 0; this.fireT = 0; this.reloadT = 0; this.burst = 0;
    this.strafe = 0; this.strafeT = 0; this.stuck = 0; this.dead = false; this.deadT = 0; this.lastSeen = 99; this.provoked = 0;
    // weapon and ammo
    const gid = pick(L.guns);
    if (gid !== 'none') {
      this.gun = new Item(gid, { cond: 50 + Math.random() * 50 });
      const opt = pick(L.optic);
      if (opt !== 'none' && G2.canMount(this.gun, new Item(opt))) this.gun.att.optic = new Item(opt);
      const g = this.gun.def.gun;
      if (g.mag) this.gun.mag = new Item(g.mag, { qty: ITEMS[g.mag].mag.capacity });
      else this.gun.loaded = g.internal;
      this.spare = (g.mag ? ITEMS[g.mag].mag.capacity : g.internal) * (1 + Math.floor(Math.random() * 3));
    }
    const look = {
      shirt: choose(L.shirt), pants: choose(L.pants), skin: choose(['#c99d7d', '#b88a6a', '#d8ae8e', '#a87858']),
      hair: choose(['#2a2018', '#4a3a28', '#1a1a1a', '#8a7a5a']), vest: L.vest || null, helmet: L.helmet || null,
      hat: L.hat ? choose(L.hat) : null, backpack: Math.random() < 0.5 ? choose(['#4a4a30', '#6a3a2a', '#3a4a5a']) : null,
      gloves: faction === 'survivor' ? null : '#2a2622',
    };
    const h = buildHumanoid(look);
    this.mesh = h.mesh; this.bones = h.bones;
    if (this.gun) {
      this.gunMesh = worldGun(this.gun);
      this.gunMesh.rotation.x = -Math.PI / 2;
      this.gunMesh.position.set(0.02, -0.2, -0.06);
      this.bones.lArmR.add(this.gunMesh);
    }
    mgr.scene.add(this.mesh);
    this.place();
  }

  feet() { return this.mgr.game.groundAt(this.x, this.y); }
  place() {
    this.mesh.position.set(this.x, this.feet(), this.y);
    this.mesh.rotation.y = -this.angle - Math.PI / 2;
  }
  soundPos() { return { x: this.x, y: this.feet() + 1.5, z: this.y }; }
  rounds() { return this.gun ? G2.rounds(this.gun) : 0; }

  hitSpheres() {
    if (this.dead) return [];
    const fy = this.feet();
    const cr = this.state === 'combat' && this.crouch ? 0.35 : 0;
    return [
      [this.x, fy + 1.7 - cr, this.y, 0.13, 'head'],
      [this.x, fy + 1.3 - cr, this.y, 0.26, 'body'],
      [this.x, fy + 0.95 - cr, this.y, 0.24, 'body'],
      [this.x, fy + 0.5 - cr * 0.6, this.y, 0.2, 'legs'],
    ];
  }

  damage(dmg, part, fromX, fromZ, byPlayer) {
    if (this.dead) return;
    const mult = part === 'head' ? (this.faction === 'soldier' ? 2.2 : 3.5) : part === 'legs' ? 0.6 : 1;
    this.hp -= dmg * mult * (this.faction === 'soldier' && part === 'body' ? 0.75 : 1);
    if (byPlayer) { this.hostile = true; this.provoked = 60; }
    this.state = 'combat';
    this.lastKnown = { x: fromX, y: fromZ };
    this.lastSeen = 0;
    this.angle = Math.atan2(fromZ - this.y, fromX - this.x);
    this.aimT = Math.max(this.aimT, 0.4);
    if (this.hp <= 0) this.die(fromX, fromZ);
    else if (this.faction === 'survivor' && this.hp < 45) this.state = 'flee';
  }

  die(fromX, fromZ) {
    this.dead = true; this.deadT = 0;
    this.fallDir = Math.atan2(this.y - fromZ, this.x - fromX);
    const inv = this.mgr.game.inv;
    // drop their weapon, spare ammo and a few belongings
    if (this.gun) {
      if (this.gunMesh) this.bones.lArmR.remove(this.gunMesh);
      inv.dropAt(this.gun, this.x, this.y);
      const ammo = G2.makeAmmo(this.gun.def.gun.caliber, Math.min(this.spare, ITEMS[G2.ammoIdFor(this.gun.def.gun.caliber)].stack));
      if (ammo && Math.random() < 0.8) inv.dropAt(ammo, this.x, this.y);
      if (this.gun.def.gun.mag && Math.random() < 0.6) inv.dropAt(new Item(this.gun.def.gun.mag, { qty: Math.floor(Math.random() * ITEMS[this.gun.def.gun.mag].mag.capacity) }), this.x, this.y);
    }
    for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) inv.dropAt(makeLoot(pick(LOOT[this.faction])), this.x, this.y);
    this.mgr.onDeath(this);
  }

  // ---- AI ----------------------------------------------------------------------
  update(dt, game) {
    if (this.dead) {
      this.deadT += dt;
      const t = Math.min(1, this.deadT / 0.6);
      this.mesh.rotation.order = 'YXZ';
      this.mesh.rotation.y = -this.fallDir - Math.PI / 2;
      this.mesh.rotation.x = -t * t * Math.PI / 2;
      this.mesh.position.y = this.feet() + 0.12 * t;
      pose(this.bones, { amount: 0, mode: 'walk' });
      return this.deadT < 180;
    }
    const p = game.player;
    this.provoked = Math.max(0, this.provoked - dt);
    if (this.faction === 'survivor' && this.provoked <= 0 && this.state !== 'flee') this.hostile = false;

    // ---- senses
    this.senseT -= dt;
    if (this.senseT <= 0) {
      this.senseT = 0.25;
      this.target = this.pickTarget(game);
    }
    if (this.target) this.lastSeen = 0; else this.lastSeen += dt;

    // ---- decide
    let goal = null, speed = 0, mode = 'walk', aiming = false;
    if (this.state === 'flee') {
      const tx = this.lastKnown ? this.lastKnown.x : p.x, ty = this.lastKnown ? this.lastKnown.y : p.y;
      const a = Math.atan2(this.y - ty, this.x - tx);
      goal = { x: this.x + Math.cos(a) * 20, y: this.y + Math.sin(a) * 20 };
      speed = 4.2; mode = 'run';
      if (Math.hypot(this.x - tx, this.y - ty) > 90) this.state = 'patrol';
    } else if (this.target) {
      this.state = 'combat';
      const t = this.target;
      const d = Math.hypot(t.x - this.x, t.y - this.y);
      this.angle = turn(this.angle, Math.atan2(t.y - this.y, t.x - this.x), dt * 6);
      if (this.gun && this.rounds() > 0 && d < 140) {
        aiming = true; mode = 'aim';
        // keep a fighting distance; strafe a little
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafeT = 1 + Math.random() * 2; this.strafe = Math.random() < 0.5 ? -1 : Math.random() < 0.5 ? 1 : 0; this.crouch = Math.random() < 0.3 && this.faction !== 'bandit'; }
        const side = this.angle + Math.PI / 2 * this.strafe;
        if (d < 7) { goal = { x: this.x - Math.cos(this.angle) * 3, y: this.y - Math.sin(this.angle) * 3 }; speed = 1.8; }
        else if (this.strafe && !this.crouch) { goal = { x: this.x + Math.cos(side) * 2, y: this.y + Math.sin(side) * 2 }; speed = 1.4; }
        this.shoot(dt, t, d, game);
      } else if (this.gun && this.rounds() === 0) {
        this.reload(dt);
        goal = { x: this.x - Math.cos(this.angle) * 3, y: this.y - Math.sin(this.angle) * 3 }; speed = 2;
      } else {
        // unarmed or out of range: close in (or keep away if a survivor)
        if (this.faction === 'survivor' && !this.gun) { this.state = 'flee'; this.lastKnown = { x: t.x, y: t.y }; }
        else { goal = t; speed = 4; mode = 'run'; }
      }
      this.lastKnown = { x: t.x, y: t.y };
    } else if (this.state === 'combat' && this.lastKnown && this.lastSeen < 25) {
      goal = this.lastKnown; speed = 2.6; mode = 'run';
      if (Math.hypot(goal.x - this.x, goal.y - this.y) < 2) this.state = 'patrol';
      if (this.gun && G2.rounds(this.gun) < 3) this.reload(dt);
    } else {
      this.state = 'patrol';
      if (!this.goal || Math.hypot(this.goal.x - this.x, this.goal.y - this.y) < 2 || this.stuck > 3) { this.goal = this.mgr.nextWaypoint(this); this.stuck = 0; this.path = null; }
      goal = this.goal; speed = this.faction === 'soldier' ? 1.3 : 1.6;
      if (this.gun && G2.rounds(this.gun) < 3) this.reload(dt);
    }

    // ---- move
    let moved = 0;
    if (goal && speed > 0) {
      let tx = goal.x, ty = goal.y;
      const w = game.world;
      this.pathT -= dt;
      if ((this.stuck > 0.6 || w.buildingAt(Math.floor(tx), Math.floor(ty)) !== w.buildingAt(Math.floor(this.x), Math.floor(this.y))) && this.pathT <= 0) {
        this.pathT = 1.5; this.path = findPath(w, this.x, this.y, tx, ty, 2500);
      }
      if (this.path && this.path.length) {
        if (Math.hypot(this.path[0].x - this.x, this.path[0].y - this.y) < 0.5) this.path.shift();
        if (this.path.length) { tx = this.path[0].x; ty = this.path[0].y; }
      }
      const dx = tx - this.x, dz = ty - this.y, dd = Math.hypot(dx, dz);
      if (dd > 0.1) {
        if (!aiming) this.angle = turn(this.angle, Math.atan2(dz, dx), dt * 5);
        const step = Math.min(dd, speed * dt);
        const o = { x: this.x, y: this.y };
        moveCircle(w, o, dx / dd * step, dz / dd * step, 0.3);
        moved = Math.hypot(o.x - this.x, o.y - this.y);
        this.stuck = moved < step * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt);
        this.x = o.x; this.y = o.y;
        // open doors on the way
        const fx = Math.floor(this.x + dx / dd * 0.8), fy = Math.floor(this.y + dz / dd * 0.8);
        if (w.inBounds(fx, fy)) { const door = w.doors.get(w.idx(fx, fy)); if (door && !door.open) game.toggleDoor(door, { x: this.x, y: this.y }); }
      }
    }
    // ---- animate
    const pace = moved / Math.max(dt, 0.001);
    this.phase += dt * (1.5 + pace * 2.4);
    pose(this.bones, { phase: this.phase, amount: Math.min(1, pace / 1.6), mode: aiming ? 'aim' : pace > 3 ? 'run' : 'walk', crouch: aiming && this.crouch ? 1 : 0 });
    if (aiming && pace > 0.3) { this.bones.thighL.rotation.x = Math.sin(this.phase) * 0.4; this.bones.thighR.rotation.x = -Math.sin(this.phase) * 0.4; }
    if (!aiming && this.gunMesh) { this.bones.uArmR.rotation.x = 0.5; this.bones.lArmR.rotation.x = 0.9; }
    this.place();
    if (moved > 0) { this.stepT = (this.stepT || 0) + moved; if (this.stepT > (pace > 3 ? 1.2 : 0.8) && Math.hypot(this.x - p.x, this.y - p.y) < 45) { this.stepT = 0; sfx.footstep({ x: this.x, y: this.feet() + 0.1, z: this.y }, game.surfaceAt(this.x, this.y), pace > 3 ? 1.3 : 0.9); } }
    return true;
  }

  // Who to fight: the player (if hostile and seen) or the nearest infected that's close
  pickTarget(game) {
    const p = game.player;
    let best = null, bd = Infinity;
    const L = LOADOUT[this.faction];
    if (!game.isDead && this.hostile && !game.unseen) {
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      let range = L.sight * (0.35 + 0.65 * game.env.daylight()) * (0.5 + 0.5 * game.env.visibility);
      if (game.controls.crouch) range *= 0.6;
      if (game.lightOn) range = Math.max(range, 70);
      const fwd = ((p.x - this.x) * Math.cos(this.angle) + (p.y - this.y) * Math.sin(this.angle)) / Math.max(d, 0.01);
      const alerted = this.state === 'combat' && this.lastSeen < 6;
      if (d < range && (fwd > -0.1 || alerted || d < 6) && game.lineOfSight(this.x, this.y, this.feet() + 1.6, p.x, p.y, p.feetY + 1.4)) { best = { x: p.x, y: p.y, ent: 'player', feet: p.feetY }; bd = d; }
    }
    for (const z of game.infected.list) {
      if (z.dead) continue;
      const d = Math.hypot(z.x - this.x, z.y - this.y);
      if (d < 28 && d < bd && (d < 12 || this.faction !== 'bandit')) { best = { x: z.x, y: z.y, ent: z, feet: z.feet() }; bd = d; }
    }
    return best;
  }

  shoot(dt, t, d, game) {
    if (this.reloadT > 0) return;
    this.aimT += dt;
    const reaction = 0.6 + (1 - this.skill) * 0.9;
    this.fireT -= dt;
    if (this.aimT < reaction || this.fireT > 0) return;
    const g = this.gun.def.gun;
    if (!G2.takeRound(this.gun)) return;
    const stats = G2.gunStats(this.gun);
    const auto = g.auto && d < 40;
    if (auto && this.burst <= 0) this.burst = 2 + Math.floor(Math.random() * 4);
    this.burst--;
    this.fireT = auto && this.burst > 0 ? 60 / g.rpm : 60 / g.rpm + 0.5 + Math.random() * (1.4 - this.skill);
    // accuracy: skill, distance, and whether the target is moving
    const fy = this.feet() + (this.crouch ? 1.15 : 1.45);
    const ty = (t.feet ?? 0) + (t.ent === 'player' && game.controls.crouch ? 0.9 : 1.2);
    let ax = t.x - this.x, ay = ty - fy, az = t.y - this.y;
    const len = Math.hypot(ax, ay, az);
    const err = (0.012 + (1 - this.skill) * 0.05) * (t.ent === 'player' && game.lastMoving ? 1.6 : 1) * (stats.zoom > 2 ? 0.5 : 1);
    ax /= len; ay /= len; az /= len;
    // aim slightly above for bullet drop at range
    ay += (9.8 * len) / (2 * stats.vel * stats.vel);
    const pellets = g.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      const sp = pellets > 1 ? g.spread : err;
      const vx = ax + (Math.random() - 0.5) * 2 * sp, vy = ay + (Math.random() - 0.5) * 2 * sp, vz = az + (Math.random() - 0.5) * 2 * sp;
      const n = Math.hypot(vx, vy, vz);
      const ox = this.x + Math.cos(this.angle) * 0.5, oz = this.y + Math.sin(this.angle) * 0.5;
      game.combat.bullets.push({ x: ox, y: fy, z: oz, vx: vx / n * stats.vel, vy: vy / n * stats.vel, vz: vz / n * stats.vel, dmg: stats.dmg, life: 2.5, travelled: 0, owner: this });
    }
    const rifle = stats.vel > 600;
    sfx.gunshot(this.soundPos(), { power: stats.suppressed ? 0.6 : rifle ? 1 : 0.75, suppressed: stats.suppressed, rifle });
    game.infected.noise(this.x, this.y, stats.noise);
    game.combat.muzzleFlash(this.x + Math.cos(this.angle) * 0.7, fy, this.y + Math.sin(this.angle) * 0.7);
  }

  reload(dt) {
    if (!this.gun || this.spare <= 0) return;
    if (this.reloadT <= 0) this.reloadT = 2.4;
    this.reloadT -= dt;
    if (this.reloadT <= 0) {
      const g = this.gun.def.gun;
      const cap = g.mag ? ITEMS[g.mag].mag.capacity : g.internal;
      const n = Math.min(cap, this.spare);
      this.spare -= n;
      if (g.mag) { if (!this.gun.mag) this.gun.mag = new Item(g.mag); this.gun.mag.qty = n; } else this.gun.loaded = n;
      this.aimT = 0;
    }
  }

  remove() { this.mgr.scene.remove(this.mesh); }
}

function turn(a, want, k) {
  let d = want - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, k);
}

export class People {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.list = [];
    const w = game.world;
    this.groups = [];
    // soldiers hold every military site: some stand guard, some patrol the base roads
    const SOLDIERS = { base: 8, airfield: 7, checkpoint: 3, camp: 4, radar: 2 };
    for (const st of w.settlements) if (SOLDIERS[st.kind] && st.bounds) this.groups.push({ faction: 'soldier', count: SOLDIERS[st.kind], area: st.bounds, site: st, respawn: 12 });
    // bandits and survivors travel the roads near you
    this.groups.push({ faction: 'bandit', count: 3, roads: true, respawn: 10 });
    this.groups.push({ faction: 'survivor', count: 3, roads: true, respawn: 6 });
    for (const g of this.groups) { g.alive = 0; g.respawnAt = []; }
    this.spawnT = 2;
  }

  // admin tools: someone right here
  spawnAt(faction, x, z) {
    const grp = { faction, count: 0, alive: 1, respawnAt: [], respawn: 999, roads: true };
    const n = new NPC(this, faction, x, z);
    n.group = grp; n.leader = n;
    const ri = this.game.world.plan.roadInfo(x, z);
    if (ri) { n.route = ri.seg.road; let bd = Infinity; n.route.pts.forEach(([px, pz], i) => { const dd = Math.hypot(px - x, pz - z); if (dd < bd) { bd = dd; n.routeIdx = i; } }); n.routeDir = Math.random() < 0.5 ? 1 : -1; }
    this.list.push(n);
    return n;
  }

  nextWaypoint(n) {
    const g = n.group, w = this.game.world;
    if (n.faction === 'soldier') {
      if (n.post) return n.post;
      // patrol: somewhere on the base's roads and concrete
      const a = g.area;
      for (let i = 0; i < 20; i++) {
        const x = a.x0 + 4 + Math.random() * (a.x1 - a.x0 - 8), y = a.y0 + 4 + Math.random() * (a.y1 - a.y0 - 8);
        const tx = Math.floor(x), ty = Math.floor(y);
        if (!w.ready(x, y) || w.isSolid(tx, ty)) continue;
        const gr = w.ground[w.idx(tx, ty)];
        if (gr === G.GRAVEL || gr === G.CONCRETE || gr === G.ASPHALT) return { x, y };
      }
      return { x: n.x, y: n.y };
    }
    // follow the road you're on, one bend at a time
    if (n.faction === 'bandit' && n.leader && !n.leader.dead && n.leader !== n) return { x: n.leader.x + (Math.random() - 0.5) * 6, y: n.leader.y + (Math.random() - 0.5) * 6 };
    if (n.route) {
      let pts = n.route.pts;
      n.routeIdx += n.routeDir;
      if (n.routeIdx < 0 || n.routeIdx >= pts.length) {
        // end of this stretch: turn onto a road that joins here (or turn back)
        const [ex, ez] = pts[Math.max(0, Math.min(pts.length - 1, n.routeIdx - n.routeDir))];
        const P = w.plan, options = [];
        for (const r of P.roads) {
          if (r === n.route || r.street && Math.random() < 0.5) continue;
          for (let i = 0; i < r.pts.length; i += 2) if (Math.abs(r.pts[i][0] - ex) < 18 && Math.abs(r.pts[i][1] - ez) < 18) { options.push([r, i]); break; }
        }
        if (options.length) {
          const [r, i] = options[Math.floor(Math.random() * options.length)];
          n.route = r; pts = r.pts; n.routeIdx = i;
          n.routeDir = i < 2 ? 1 : i > pts.length - 3 ? -1 : (Math.random() < 0.5 ? 1 : -1);
        } else { n.routeDir *= -1; n.routeIdx += n.routeDir * 2; }
      }
      n.routeIdx = Math.max(0, Math.min(pts.length - 1, n.routeIdx));
      const [x, y] = pts[n.routeIdx];
      // keep to the right-hand side of the road, relative to the direction of travel
      const [nx2, ny2] = pts[Math.max(0, Math.min(pts.length - 1, n.routeIdx + n.routeDir))];
      const dx = nx2 - x, dy = ny2 - y, L = Math.hypot(dx, dy) || 1;
      const off = n.faction === 'bandit' ? 0 : n.route.w / 2 + 0.8;
      return { x: x - (dy / L) * off, y: y + (dx / L) * off };
    }
    return { x: n.x + (Math.random() - 0.5) * 20, y: n.y + (Math.random() - 0.5) * 20 };
  }

  onDeath(n) {
    n.group.alive--;
    n.group.respawnAt.push(performance.now() + n.group.respawn * 60 * 1000);
  }

  update(dt) {
    const g = this.game, p = g.player;
    this.list = this.list.filter((n) => {
      const keep = n.update(dt, g);
      const far = Math.hypot(n.x - p.x, n.y - p.y) > 260;
      if (!keep || (far && !n.dead)) { if (far && !n.dead) n.group.alive--; n.remove(); return false; }
      return true;
    });
    // survivors notice you aiming at them
    const gun = g.combat.gun;
    if (gun && g.combat.aimT > 0.8) {
      const fx = Math.cos(p.angle), fz = Math.sin(p.angle);
      for (const n of this.list) {
        if (n.dead || n.faction !== 'survivor') continue;
        const dx = n.x - p.x, dz = n.y - p.y, d = Math.hypot(dx, dz);
        if (d < 45 && (dx * fx + dz * fz) / d > 0.985) { n.aimedAt = (n.aimedAt || 0) + dt; if (n.aimedAt > 1.2) { n.hostile = true; n.provoked = 40; } }
      }
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 3; this.trySpawn(); }
  }

  trySpawn() {
    const g = this.game, p = g.player, w = g.world, now = performance.now();
    const P = w.plan;
    for (const grp of this.groups) {
      grp.respawnAt = grp.respawnAt.filter((t) => t > now);
      if (grp.alive + grp.respawnAt.length >= grp.count) continue;
      let leader = this.list.find((n) => n.group === grp && !n.dead && n.faction === 'bandit');
      let x, y, route = null, idx = 0;
      if (grp.site) {
        const a = grp.area;
        const cx = Math.max(a.x0, Math.min(p.x, a.x1)), cy = Math.max(a.y0, Math.min(p.y, a.y1));
        if (Math.hypot(cx - p.x, cy - p.y) > 230) continue;
        x = a.x0 + 4 + Math.random() * (a.x1 - a.x0 - 8); y = a.y0 + 4 + Math.random() * (a.y1 - a.y0 - 8);
      } else if (leader) {
        x = leader.x + (Math.random() - 0.5) * 8; y = leader.y + (Math.random() - 0.5) * 8; route = leader.route; idx = leader.routeIdx;
      } else {
        // a point on a road 100-220 m away
        const a = Math.random() * Math.PI * 2, d = 100 + Math.random() * 120;
        const ri = P.roadInfo(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
        if (!ri || ri.d > 60) continue;
        x = ri.px; y = ri.pz; route = ri.seg.road;
        let bd = Infinity;
        route.pts.forEach(([px, pz], i) => { const dd = Math.hypot(px - x, pz - y); if (dd < bd) { bd = dd; idx = i; } });
      }
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < 70 || d > 250 || !w.ready(x, y) || w.isSolid(Math.floor(x), Math.floor(y))) continue;
      const n = new NPC(this, grp.faction, x, y);
      n.group = grp;
      n.leader = leader || n;
      if (route) { n.route = route; n.routeIdx = idx; n.routeDir = Math.random() < 0.5 ? 1 : -1; }
      // some soldiers stand guard where they spawned, watching outwards
      if (grp.site && Math.random() < 0.4) n.post = { x, y };
      this.list.push(n);
      grp.alive++;
      return;
    }
  }

  raycast(ax, ay, az, bx, by, bz, ignore) {
    let best = null;
    const dx = bx - ax, dy = by - ay, dz = bz - az, len2 = dx * dx + dy * dy + dz * dz;
    for (const n of this.list) {
      if (n.dead || n === ignore) continue;
      for (const [sx, sy, sz, r, part] of n.hitSpheres()) {
        const t = Math.max(0, Math.min(1, ((sx - ax) * dx + (sy - ay) * dy + (sz - az) * dz) / len2));
        const cx = ax + dx * t - sx, cy = ay + dy * t - sy, cz = az + dz * t - sz;
        if (cx * cx + cy * cy + cz * cz < r * r && (!best || t < best.t)) best = { npc: n, part, t, x: sx, y: sy, z: sz };
      }
    }
    return best;
  }

  nearest(x, z, maxD) {
    let best = null, bd = maxD;
    for (const n of this.list) { if (n.dead) continue; const d = Math.hypot(n.x - x, n.y - z); if (d < bd) { bd = d; best = n; } }
    return best ? { n: best, d: bd } : null;
  }

  // Someone made a noise (footsteps, gunfire, doors): the hostile come to look
  noise(x, z, radius, fromPlayer = true) {
    for (const n of this.list) {
      if (n.dead || !n.hostile || n.target) continue;
      if (Math.hypot(n.x - x, n.y - z) < radius) { n.state = 'combat'; n.lastKnown = { x, y: z }; n.lastSeen = Math.min(n.lastSeen, 3); n.angle = Math.atan2(z - n.y, x - n.x); }
    }
  }

  // gunfire near survivors makes them nervous
  heardShot(x, z) {
    for (const n of this.list) if (!n.dead && n.faction === 'survivor' && Math.hypot(n.x - x, n.y - z) < 25) { n.hostile = true; n.provoked = 30; }
  }
}
