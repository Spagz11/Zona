// Player combat: the first-person viewmodel, firing with real bullet travel
// (velocity and drop), recoil, reloading, aiming down sights, scopes, melee.

import * as THREE from '../../lib/three.module.min.js';
import { buildViewmodel } from '../render3d/viewmodel.js';
import { lookFromEquipment } from '../render/art.js';
import { rectsAt } from './collide.js';
import * as G2 from './guns.js';
import * as sfx from '../audio/audio.js';

const FISTS = { dmg: 9, range: 1.35, rate: 0.5 };
const $ = (id) => document.getElementById(id);

export class Combat {
  constructor(game) {
    this.game = game;
    this.vmScene = new THREE.Scene();
    this.vmScene.add(new THREE.HemisphereLight(0xe8ecee, 0x6a6454, 2.4));
    this.vmScene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const d = new THREE.DirectionalLight(0xfff0dc, 1.6); d.position.set(0.5, 1, 0.3);
    this.vmScene.add(d);
    this.vmRoot = new THREE.Group();
    this.vmScene.add(this.vmRoot);
    this.vm = null; this.vmKey = '';
    this.aiming = false; this.aimT = 0; this.zoomStep = 0;
    this.cool = 0; this.trigger = false; this.firePressed = false;
    this.reload = null; this.swingT = 0; this.meleePending = 0;
    this.kick = 0; this.recoilPitch = 0;
    this.bullets = [];
    this.puffs = [];
    this.puffGeo = new THREE.IcosahedronGeometry(0.06, 0);
    this.flashLight = new THREE.PointLight(0xffd8a0, 0, 10, 2);
    game.scene.add(this.flashLight);
    this.flashT = 0;
    this.lastLook = { x: 0, y: 0 };
  }

  get held() { return this.game.inv.eq.slots.hands; }
  get gun() { const h = this.held; return G2.isGun(h) ? h : null; }

  // ---- Inputs ------------------------------------------------------------------
  pressFire() { this.trigger = true; this.firePressed = true; }
  releaseFire() { this.trigger = false; }
  toggleAim() {
    if (!this.gun) { this.aiming = false; return; }
    this.aiming = !this.aiming;
    this.zoomStep = 0;
  }
  cycleZoom() {
    const s = this.gun && G2.gunStats(this.gun);
    if (!s || !this.aiming || s.zoomMax <= s.zoom) return;
    this.zoomStep = (this.zoomStep + 1) % 3;
  }

  startReload() {
    const gun = this.gun, inv = this.game.inv;
    if (!gun || this.reload) return;
    const g = gun.def.gun;
    if (g.mag) {
      const mag = G2.bestMag(inv.eq, gun);
      const hasAmmo = G2.ammoStacks(inv.eq, g.caliber).length > 0;
      if (mag && mag.qty > 0) {
        this.reload = { t: 0, dur: 2.1, done: () => inv.insertMag(gun, mag) };
        sfx.clicks(2, 0.5, 1800);
      } else if (hasAmmo && !gun.chamber && (!gun.mag || gun.mag.qty === 0)) {
        // no loaded magazine: chamber a single round by hand
        this.reload = { t: 0, dur: 0.9, done: () => { inv.chamberRound(gun); this.game.controls.toast('Round chambered', 900); } };
        sfx.clicks(2, 0.3, 1500);
      } else { this.game.controls.toast(gun.chamber ? 'Already chambered' : mag ? 'Your magazines are empty' : `No magazine or ${g.caliber} ammo`); return; }
    } else {
      if (gun.loaded >= g.internal) return;
      if (!G2.ammoStacks(inv.eq, g.caliber).length) { this.game.controls.toast(`No ${g.caliber} ammo`); return; }
      const per = g.caliber === '12ga' ? 0.8 : 0.55;
      this.reload = { t: 0, dur: per, internal: true, per, done: () => inv.loadInternal(gun, 1) };
      sfx.clicks(1, 0, 2600);
    }
    this.aiming = false;
  }

  swapWeapon() {
    const inv = this.game.inv, eq = inv.eq;
    const h = eq.slots.hands, sh = eq.slots.shoulder;
    if (sh && (!h || h.def.shoulder)) { eq.slots.hands = sh; eq.slots.shoulder = h || null; }
    else if (h) { inv.unequip(h); }
    else return;
    this.reload = null; this.aiming = false;
    inv.changed();
    sfx.clicks(1, 0, 900);
  }

  // ---- Per frame ------------------------------------------------------------------
  update(dt) {
    const game = this.game;
    const item = this.held;
    const look = lookFromEquipment(game.inv.eq.slots);
    const key = item ? `${item.uid}:${Object.values(item.att || {}).map((a) => a && a.id).join(',')}:${look.jacket}:${look.gloves}` : `fists:${look.jacket}`;
    if (key !== this.vmKey) this.rebuild(item, look, key);
    const gun = this.gun;
    const stats = gun ? G2.gunStats(gun) : null;
    if (!gun) this.aiming = false;
    if (game.isDead || game.controls.paused || game.player.vehicle) { this.trigger = false; this.firePressed = false; }
    if (game.player.vehicle) this.aiming = false;
    this.vmRoot.visible = !game.player.vehicle;

    this.cool -= dt;
    // Reloading
    if (this.reload) {
      this.reload.t += dt;
      if (this.reload.t >= this.reload.dur) {
        const r = this.reload;
        this.reload = null;
        r.done();
        if (r.internal && gun && gun.loaded < gun.def.gun.internal && G2.ammoStacks(game.inv.eq, gun.def.gun.caliber).length && !this.firePressed) {
          this.reload = { ...r, t: 0 }; sfx.clicks(1, 0, 2600);
        } else sfx.clicks(1, 0, 1500);
      }
    }
    // Firing
    if (this.firePressed || (this.trigger && stats && stats.auto)) {
      if (this.reload && this.reload.internal && this.firePressed) this.reload = null;
      if (!this.reload && this.cool <= 0 && !game.isDead) {
        if (gun) this.shoot(gun, stats);
        else this.melee(item);
      }
    }
    this.firePressed = false;

    // Melee hit lands a moment into the swing
    if (this.meleePending > 0) {
      this.meleePending -= dt;
      if (this.meleePending <= 0) this.meleeHit(this.meleeItem);
    }
    if (this.swingT > 0) this.swingT -= dt;

    // Recoil recovers
    const rec = Math.min(this.recoilPitch, dt * 1.8 * (this.recoilPitch + 0.02));
    this.recoilPitch -= rec;
    game.player.pitch -= rec * 0.65;
    this.kick += (0 - this.kick) * Math.min(1, dt * 14);

    this.updateBullets(dt);
    this.updatePuffs(dt);
    this.flashT -= dt;
    this.flashLight.intensity = this.flashT > 0 ? 3.5 : 0;
    if (this.npcFlash) { this.npcFlashT -= dt; this.npcFlash.intensity = this.npcFlashT > 0 ? 4 : 0; }
    if (this.vm) this.vm.flash.visible = this.flashT > 0.02;

    // Aim transition and field of view
    this.aimT += ((this.aiming ? 1 : 0) - this.aimT) * Math.min(1, dt * 10);
    const baseFov = +game.controls.settings.fov || 75;
    let zoom = 1;
    if (stats) {
      zoom = stats.zoom;
      if (stats.zoomMax > stats.zoom) zoom = [stats.zoom, (stats.zoom + stats.zoomMax) / 2, stats.zoomMax][this.zoomStep];
    }
    this.zoom = 1 + (zoom - 1) * this.aimT;
    const fov = baseFov / this.zoom;
    if (Math.abs(game.camera.fov - fov) > 0.01) { game.camera.fov = fov; game.camera.updateProjectionMatrix(); }
    this.scoped = !!(stats && stats.scoped && this.aimT > 0.85);
    this.updateHud(gun, stats);
    this.poseViewmodel(dt);
  }

  rebuild(item, look, key) {
    if (this.vm) { this.vmRoot.remove(this.vm.group); this.vm.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    if (item && !item.def.gun) item.iconMaterial = this.game.itemMaterial(item.def);
    this.vm = buildViewmodel(item, look);
    this.vmRoot.add(this.vm.group);
    this.vmKey = key;
    if (this.vmItem !== item) this.reload = null;
    this.vmItem = item;
  }

  poseViewmodel(dt) {
    const cam = this.game.camera, vm = this.vm, p = this.game.player;
    this.vmRoot.position.copy(cam.position);
    this.vmRoot.quaternion.copy(cam.quaternion);
    if (!vm) return;
    vm.group.visible = !this.scoped;
    // look sway
    const lx = this.game.lookDX || 0, ly = this.game.lookDY || 0;
    this.lastLook.x += (Math.max(-0.05, Math.min(0.05, -lx * 0.0006)) - this.lastLook.x) * Math.min(1, dt * 8);
    this.lastLook.y += (Math.max(-0.05, Math.min(0.05, ly * 0.0006)) - this.lastLook.y) * Math.min(1, dt * 8);
    const a = this.aimT;
    const bob = (1 - a * 0.85);
    const bx = Math.sin(p.bob) * 0.012 * bob, by = -Math.abs(Math.cos(p.bob)) * 0.012 * bob;
    const target = vm.hip.clone().lerp(vm.ads, a);
    vm.group.position.set(target.x + bx + this.lastLook.x * (1 - a), target.y + by + this.lastLook.y * (1 - a), target.z + this.kick * 0.06);
    const h = vm.holder;
    h.rotation.set(this.kick * 0.25, 0, 0);
    // reload: dip and tilt
    if (this.reload) {
      const t = this.reload.t / this.reload.dur;
      const dip = Math.sin(t * Math.PI);
      h.position.set(0, -dip * 0.12, 0);
      h.rotation.x -= dip * 0.5; h.rotation.z = dip * 0.6;
    } else h.position.set(0, 0, 0);
    // melee swing: an arc from right to left
    if (this.swingT > 0) {
      const t = 1 - this.swingT / 0.38;
      const k = Math.sin(t * Math.PI);
      if (vm.kind === 'fists') { h.position.set(0, 0.2 * k, -0.18 * k); }
      else { h.rotation.y = 0.9 - t * 1.8; h.rotation.x += -0.5 * k; h.position.set(-0.12 * k, 0.05 * k, -0.05 * k); }
    }
  }

  // ---- Shooting ------------------------------------------------------------------------
  shoot(gun, stats) {
    const game = this.game;
    this.cool = 60 / stats.rpm;
    if (game.admin.infAmmo) { if (gun.def.gun.internal) gun.loaded = Math.max(gun.loaded, 1); else if (gun.mag) gun.mag.qty = Math.max(gun.mag.qty, 1); else gun.chamber = 1; }
    if (!G2.takeRound(gun)) {
      sfx.dryFire();
      this.cool = 0.25;
      if (!this.reload) this.game.controls.toast('Out of ammo. Tap reload.', 1200);
      return;
    }
    const cam = game.camera;
    const origin = cam.position.clone();
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const moving = game.lastMoving;
    let spread = stats.spread * (this.aimT > 0.8 ? 1 : 3.5) * (moving ? 2 : 1) * (game.controls.crouch ? 0.7 : 1);
    const pellets = stats.pellets || 1;
    if (pellets > 1) spread = stats.spread;
    for (let i = 0; i < pellets; i++) {
      const d = dir.clone();
      d.x += (Math.random() - 0.5) * 2 * spread; d.y += (Math.random() - 0.5) * 2 * spread; d.z += (Math.random() - 0.5) * 2 * spread;
      d.normalize();
      this.bullets.push({ x: origin.x, y: origin.y, z: origin.z, vx: d.x * stats.vel, vy: d.y * stats.vel, vz: d.z * stats.vel, dmg: stats.dmg, life: 2.5, travelled: 0 });
    }
    // recoil and feedback
    const kick = stats.recoil * (this.aimT > 0.8 ? 0.7 : 1) * (game.controls.crouch ? 0.75 : 1);
    game.player.pitch += kick; this.recoilPitch += kick;
    game.player.angle += (Math.random() - 0.5) * kick * 0.6;
    this.kick = Math.min(1, this.kick + 0.6 + stats.recoil * 4);
    if (!stats.suppressed) { this.flashT = 0.05; this.flashLight.position.copy(origin).addScaledVector(dir, 1); }
    const rifle = stats.vel > 600;
    sfx.gunshot(null, { power: stats.suppressed ? 0.6 : rifle ? 1 : 0.75, suppressed: stats.suppressed, rifle });
    game.infected.noise(game.player.x, game.player.y, stats.noise);
    if (game.people) { if (!stats.suppressed) game.people.heardShot(game.player.x, game.player.y); game.people.noise(game.player.x, game.player.y, stats.noise * 0.8); }
    gun.cond = Math.max(0, gun.cond - 0.08);
    if (stats.bolt) setTimeout(() => sfx.clicks(2, 0.22, 1400), 250);
    if (gun.cond <= 0 && Math.random() < 0.3) { this.cool = 1.2; game.controls.toast('Your weapon jammed'); }
  }

  updateBullets(dt) {
    const game = this.game, w = game.world;
    const tmp = [];
    this.bullets = this.bullets.filter((b) => {
      b.life -= dt;
      if (b.life <= 0) return false;
      const dist = Math.hypot(b.vx, b.vy, b.vz) * dt;
      const steps = Math.max(1, Math.ceil(dist / 1.5));
      for (let s = 0; s < steps; s++) {
        const h = dt / steps;
        const ax = b.x, ay = b.y, az = b.z;
        b.vy -= 9.8 * h;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        // the infected, other people, and you
        let hit = game.infected.raycast(ax, ay, az, b.x, b.y, b.z);
        const ph = game.people ? game.people.raycast(ax, ay, az, b.x, b.y, b.z, b.owner) : null;
        if (ph && (!hit || ph.t < hit.t)) hit = ph;
        if (b.owner && !game.isDead) {
          const me = this.playerSpheres();
          const len2 = (b.x - ax) ** 2 + (b.y - ay) ** 2 + (b.z - az) ** 2;
          for (const [sx, sy, sz, r, part] of me) {
            const t = Math.max(0, Math.min(1, ((sx - ax) * (b.x - ax) + (sy - ay) * (b.y - ay) + (sz - az) * (b.z - az)) / len2));
            const cx = ax + (b.x - ax) * t - sx, cy = ay + (b.y - ay) * t - sy, cz = az + (b.z - az) * t - sz;
            if (cx * cx + cy * cy + cz * cz < r * r && (!hit || t < hit.t)) hit = { player: true, part, t, x: sx, y: sy, z: sz };
          }
        }
        // the world (terrain, walls, trees...)
        const wt = this.worldHit(ax, ay, az, b.x, b.y, b.z, tmp);
        if (hit && (wt === null || hit.t <= wt)) {
          const falloff = Math.max(0.5, 1 - b.travelled / 600);
          const fx = b.owner ? b.owner.x : game.player.x, fz = b.owner ? b.owner.y : game.player.y;
          if (hit.player) {
            const mult = hit.part === 'head' ? 2.5 * (1 - (game.inv.eq.slots.head?.def.armor || 0) * 0.6) : hit.part === 'legs' ? 0.6 : 1;
            game.playerHit(b.dmg * falloff * mult * 0.55, Math.random() < 0.75, b.owner, 'shot');
          } else if (hit.npc) hit.npc.damage(b.dmg * falloff, hit.part, fx, fz, !b.owner);
          else hit.zombie.damage(b.dmg * falloff, hit.part, fx, fz);
          this.puff(ax + (b.x - ax) * hit.t, ay + (b.y - ay) * hit.t, az + (b.z - az) * hit.t, 0x6a1410, 6);
          sfx.hit({ x: hit.x, y: hit.y, z: hit.z }, true);
          if (!b.owner) this.hitMarker(hit.part === 'head');
          return false;
        }
        // a bullet cracking past you
        if (b.owner && !b.cracked) {
          const d = Math.hypot(b.x - game.player.x, b.z - game.player.y);
          if (d < 4) { b.cracked = true; sfx.impact({ x: b.x, y: b.y, z: b.z }); }
        }
        if (wt !== null) {
          const ix = ax + (b.x - ax) * wt, iy = ay + (b.y - ay) * wt, iz = az + (b.z - az) * wt;
          this.puff(ix, iy, iz, 0x8a8070, 4);
          sfx.impact({ x: ix, y: iy, z: iz });
          if (Math.hypot(ix - game.player.x, iz - game.player.y) > 6) game.infected.noise(ix, iz, 5);
          return false;
        }
        b.travelled += Math.hypot(b.x - ax, b.y - ay, b.z - az);
      }
      return true;
    });
  }

  // Fraction along the segment where it hits the world, or null
  worldHit(ax, ay, az, bx, by, bz, tmp) {
    const w = this.game.world;
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.max(1, Math.ceil(len / 0.25));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (x < 0 || z < 0 || x >= w.width || z >= w.height) return t;
      if (y < w.heightAt(x, z) - 0.05) return t;
      const tx = Math.floor(x), tz = Math.floor(z);
      tmp.length = 0;
      rectsAt(w, tx, tz, tmp);
      if (!tmp.length) continue;
      const base = this.game.groundAt(x, z);
      const k = w.idx(tx, tz);
      const top = w.rects.has(k) ? 9 : w.building[k] || w.struct[k] ? 2.8 : 1.5;
      for (const [x0, z0, x1, z1] of tmp) if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && y < base + top) {
        // windows: bullets pass through the glass part
        if (w.struct[k] === 2 && y > base + 0.9 && y < base + 2.0) continue;
        return t;
      }
    }
    return null;
  }

  playerSpheres() {
    const p = this.game.player;
    const c = this.game.controls.crouch ? 0.5 : 0;
    return [[p.x, p.feetY + 1.62 - c, p.y, 0.13, 'head'], [p.x, p.feetY + 1.25 - c, p.y, 0.26, 'body'], [p.x, p.feetY + 0.85 - c * 0.6, p.y, 0.24, 'body'], [p.x, p.feetY + 0.45, p.y, 0.2, 'legs']];
  }

  muzzleFlash(x, y, z) {
    if (!this.npcFlash) { this.npcFlash = new THREE.PointLight(0xffd8a0, 0, 12, 2); this.game.scene.add(this.npcFlash); }
    this.npcFlash.position.set(x, y, z);
    this.npcFlash.intensity = 4;
    this.npcFlashT = 0.06;
  }

  // ---- Melee -----------------------------------------------------------------------------
  melee(item) {
    const m = item?.def.melee || FISTS;
    this.cool = m.rate;
    this.swingT = 0.38;
    this.meleePending = 0.14;
    this.meleeItem = item;
    sfx.swing();
  }

  meleeHit(item) {
    const game = this.game;
    const m = item?.def.melee || FISTS;
    const cam = game.camera;
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const o = cam.position;
    // aimed swing first (can land headshots), then a forgiving cone
    let hit = game.infected.raycast(o.x, o.y, o.z, o.x + dir.x * m.range, o.y + dir.y * m.range, o.z + dir.z * m.range);
    const ph = game.people && game.people.raycast(o.x, o.y, o.z, o.x + dir.x * m.range, o.y + dir.y * m.range, o.z + dir.z * m.range);
    if (ph && (!hit || ph.t < hit.t)) { ph.npc.damage(m.dmg, ph.part, game.player.x, game.player.y, true); sfx.hit({ x: ph.x, y: ph.y, z: ph.z }, true); this.hitMarker(ph.part === 'head'); if (item) item.cond = Math.max(0, item.cond - 0.6); return; }
    if (!hit) {
      let best = null, bd = Infinity;
      for (const zb of game.infected.list) {
        if (zb.dead) continue;
        const dx = zb.x - game.player.x, dz = zb.y - game.player.y, d = Math.hypot(dx, dz);
        if (d > m.range + 0.35 || d < 0.01) continue;
        const dot = (dx * Math.cos(game.player.angle) + dz * Math.sin(game.player.angle)) / d;
        if (dot > 0.7 && d < bd) { bd = d; best = zb; }
      }
      if (best) hit = { zombie: best, part: 'body', x: best.x, y: best.feet() + 1.2, z: best.y };
    }
    if (!hit) return;
    const worn = item ? 0.5 + 0.5 * (item.cond / 100) : 1;
    hit.zombie.damage(m.dmg * worn, hit.part, game.player.x, game.player.y);
    this.puff(hit.x, hit.y, hit.z, 0x6a1410, 4);
    sfx.hit({ x: hit.x, y: hit.y, z: hit.z }, true);
    this.hitMarker(hit.part === 'head');
    if (item) item.cond = Math.max(0, item.cond - 0.6);
  }

  // ---- Effects -------------------------------------------------------------------------
  puff(x, y, z, colorHex, n) {
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }));
      mesh.position.set(x, y, z);
      this.game.scene.add(mesh);
      this.puffs.push({ mesh, vx: (Math.random() - 0.5) * 1.6, vy: Math.random() * 1.4, vz: (Math.random() - 0.5) * 1.6, t: 0 });
    }
  }
  updatePuffs(dt) {
    this.puffs = this.puffs.filter((p) => {
      p.t += dt;
      p.vy -= 3 * dt;
      p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      p.mesh.material.opacity = Math.max(0, 0.9 - p.t * 2);
      p.mesh.scale.setScalar(1 + p.t * 3);
      if (p.t > 0.45) { this.game.scene.remove(p.mesh); p.mesh.material.dispose(); return false; }
      return true;
    });
  }

  hitMarker(head) {
    const c = $('crosshair');
    c.classList.remove('hit', 'headshot'); void c.offsetWidth;
    c.classList.add(head ? 'headshot' : 'hit');
  }

  // ---- HUD -------------------------------------------------------------------------------
  updateHud(gun, stats) {
    const ammo = $('ammo');
    if (gun) {
      const cap = G2.capacity(gun);
      const r = G2.rounds(gun);
      const label = gun.def.gun.mag && !gun.mag ? (gun.chamber ? '1 chambered' : 'no mag') : `${r} / ${cap}`;
      const text = `${gun.name} · ${label}${this.reload ? ' · reloading' : ''}`;
      if (ammo.textContent !== text) ammo.textContent = text;
    } else {
      const text = this.held ? this.held.name : 'Fists';
      if (ammo.textContent !== text) ammo.textContent = text;
    }
    document.body.classList.toggle('has-gun', !!gun);
    document.body.classList.toggle('aiming', this.aiming);
    $('btn-zoom').classList.toggle('hidden', !(this.aiming && stats && stats.zoomMax > stats.zoom));
    const scope = $('scope');
    const want = this.scoped ? `scope ${stats.reticle}` : 'scope hidden';
    if (scope.className !== want) scope.className = want;
    $('crosshair').classList.toggle('hidden', this.scoped || (this.aimT > 0.6 && !!gun));
    $('reddot').classList.toggle('hidden', !(stats && stats.reticle === 'dot' && this.aimT > 0.85));
  }
}
