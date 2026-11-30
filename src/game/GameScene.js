// The main gameplay scene: world rendering, the player, doors, roofs and camera.

import { TILE, CHUNK, DEPTH, WALK_SPEED, RUN_SPEED, PLAYER_RADIUS, ZOOM_TILES } from '../config.js';
import { buildTestTown } from '../world/testTown.js';
import { ChunkRenderer } from '../render/chunks.js';
import { makePlayerSheet, repaintPlayer, lookFromEquipment, makeTrees, makeDoor, makeCars, makePole, makeWell, makeRoof, ROOF_OVERHANG, PLAYER_FRAMES } from '../render/art.js';
import { spawnAllLoot, respawnLoot, starterKit } from '../items/loot.js';
import { Equipment } from '../items/inventory.js';
import { iconCanvas } from '../items/icons.js';
import { PlayerInventory } from './playerInv.js';
import { Survival } from './survival.js';
import { StatusHUD } from '../ui/status.js';
import { InventoryUI } from '../ui/inventoryUI.js';
import { loadSave, writeSave, restoreWorld, clearSave } from './save.js';
import { moveCircle, findPath, circleOverlapsTile } from './nav.js';
import { S } from '../world/tiles.js';
import { makeTvTextures } from '../render/decor.js';

const CPX = CHUNK * TILE;

export class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  init(data) { this.controls = data.controls; }

  create() {
    this.world = buildTestTown();
    const w = this.world;

    // Restore a saved game, or set up a fresh world
    const save = loadSave();
    if (save) restoreWorld(w, save);
    else {
      for (const d of w.doors.values()) if (d.startOpen) d.open = true;
      spawnAllLoot(w);
    }
    this.bodies = save?.bodies || [];
    this.lives = save?.lives || 1;

    this.playerTex = makePlayerSheet(this);
    makeTrees(this);
    makeDoor(this);
    makeCars(this);
    makePole(this);
    makeWell(this);
    makeTvTextures(this);

    this.chunks = new ChunkRenderer(this, w);
    this.objectsByChunk = this.bucketObjects();
    this.liveObjects = new Map();

    // Roofs, one image per building
    this.roofs = w.buildings.map((b) => {
      const key = `roof_${b.id}`;
      makeRoof(this, key, b.w, b.h, b.roofStyle, b.seed);
      const img = this.add.image(b.x * TILE - ROOF_OVERHANG, b.y * TILE - ROOF_OVERHANG, key).setOrigin(0, 0).setDepth(DEPTH.roofs);
      return { b, img, alpha: 1 };
    });

    // Doors
    this.doorSprites = [];
    for (const d of w.doors.values()) {
      const s = this.add.image(0, 0, 'door').setDepth(DEPTH.doors).setOrigin(0, 0.5);
      if (d.horizontal) { s.setPosition(d.tx * TILE, d.ty * TILE + TILE / 2); s.angle = 0; }
      else { s.setPosition(d.tx * TILE + TILE / 2, d.ty * TILE); s.angle = 90; }
      d.sprite = s; d.closedAngle = s.angle;
      if (d.open) s.angle = d.horizontal ? (d.tx % 2 ? 90 : -90) : (d.ty % 2 ? 0 : 180);
      this.doorSprites.push(s);
    }

    // TVs that are somehow still on: flickering static and a cold glow
    this.anims.create({ key: 'static', frames: this.anims.generateFrameNumbers('tvstatic', { start: 0, end: 3 }), frameRate: 12, repeat: -1 });
    this.tvGlows = [];
    for (const tv of w.tvs) {
      this.add.sprite(tv.x, tv.y, 'tvstatic').setDepth(DEPTH.doors).play('static');
      const glow = this.add.image(tv.x, tv.y + 6, 'glow').setDepth(DEPTH.doors).setScale(1.3).setBlendMode(Phaser.BlendModes.ADD);
      this.tvGlows.push(glow);
    }

    // Power lines
    const g = this.add.graphics().setDepth(DEPTH.wires);
    for (const [a, b] of w.wires) {
      for (const off of [-7, 7]) {
        g.lineStyle(1, 0x111311, 0.55);
        g.lineBetween(a.tx * TILE + 8 + off, a.ty * TILE + 8, b.tx * TILE + 8 + off, b.ty * TILE + 8);
      }
    }

    // Player
    const saved = save && !save.dead && !w.isSolid(Math.floor(save.player.x), Math.floor(save.player.y)) ? save.player : null;
    const spawn = saved || this.randomSpawn();
    this.player = { x: spawn.x, y: spawn.y, angle: spawn.angle || 0, path: null, stuckT: 0 };
    this.survival = new Survival(saved ? save.survival : null);
    this.inv = new PlayerInventory(this, saved ? Equipment.fromJSON(save.equipment) : new Equipment());
    if (!saved) this.inv.wearStarter(starterKit());
    this.status = new StatusHUD();
    this.invUI = new InventoryUI(this);
    this.itemSprites = new Map();
    this.bodySprites = [];
    this.anims.create({ key: 'walk', frames: this.anims.generateFrameNumbers('player', { start: 1, end: PLAYER_FRAMES - 1 }), frameRate: 9, repeat: -1 });
    this.anims.create({ key: 'run', frames: this.anims.generateFrameNumbers('player', { start: 1, end: PLAYER_FRAMES - 1 }), frameRate: 15, repeat: -1 });
    this.playerSprite = this.add.sprite(0, 0, 'player', 0).setDepth(DEPTH.actors);
    this.playerShadow = this.add.ellipse(0, 0, 12, 10, 0x000000, 0.28).setDepth(DEPTH.actors - 1);
    this.onEquipmentChanged();
    this.drawBodies();

    // Tap-to-move target marker
    this.marker = this.add.graphics().setDepth(DEPTH.marker).setVisible(false);
    this.marker.lineStyle(1, 0xdfe3d2, 0.8).strokeCircle(0, 0, 5);
    this.marker.fillStyle(0xdfe3d2, 0.8).fillCircle(0, 0, 1.5);

    // Camera
    const cam = this.cameras.main;
    cam.setBackgroundColor('#0d0f0c');
    cam.setBounds(0, 0, w.width * TILE, w.height * TILE);
    cam.setRoundPixels(true);
    this.applyZoom();
    cam.centerOn(this.player.x * TILE, this.player.y * TILE);
    this.camPos = { x: this.player.x * TILE, y: this.player.y * TILE };
    this.chunks.warm(cam.worldView);
    this.syncObjects(cam.worldView);

    // Input: tap to move / tap doors
    this.input.on('pointerdown', (p) => this.onTap(p));

    this.controls.interactHandler = () => this.interact();
    this.controls.inventoryHandler = () => this.openInventory();
    this.controls.newLifeHandler = () => this.newLife(true);
    document.getElementById('btn-respawn').onclick = () => this.newLife(false);
    window.__zonaScene = this;
    const saveNow = () => { if (!this.isDead) writeSave(this); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
    window.addEventListener('pagehide', saveNow);
    if (!saved) this.time.delayedCall(800, () => this.controls.toast(save ? 'You wake up somewhere new...' : 'You wake up on the road. Find food, water and warm clothes.', 4000));
    this.lootT = 0;
    this.itemSyncT = 0;
    this.controls.onChange = () => { this.applyZoom(); this.player.path = null; this.marker.setVisible(false); };

    this.scale.on('resize', () => this.applyZoom());
    this.saveT = 0;
    this.fpsT = 0;
  }

  // --- Objects that live with chunks (trees, bushes, cars, props) ---------
  bucketObjects() {
    const map = new Map();
    const add = (x, y, o) => {
      const k = `${Math.floor(x / CPX)},${Math.floor(y / CPX)}`;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(o);
    };
    const w = this.world;
    for (const t of w.trees) add(t.x, t.y, { kind: 'tree', t });
    for (const b of w.bushes) add(b.x, b.y, { kind: 'bush', b });
    for (const c of w.cars) add(c.x, c.y, { kind: 'car', c });
    for (const p of w.props) add((p.tx + 0.5) * TILE, (p.ty + 0.5) * TILE, { kind: 'prop', p });
    return map;
  }

  syncObjects(view) {
    const m = TILE * 8;
    const x0 = Math.floor((view.x - m) / CPX), x1 = Math.floor((view.right + m) / CPX);
    const y0 = Math.floor((view.y - m) / CPX), y1 = Math.floor((view.bottom + m) / CPX);
    const want = new Set();
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const key = `${cx},${cy}`;
      want.add(key);
      if (this.liveObjects.has(key)) continue;
      const list = this.objectsByChunk.get(key) || [];
      const made = [];
      for (const o of list) {
        if (o.kind === 'tree') {
          const img = this.add.image(o.t.x, o.t.y, o.t.key).setDepth(DEPTH.canopy + (o.t.y / 100000)).setScale(o.t.scale || 1);
          img.setAngle(((o.t.tx * 37 + o.t.ty * 11) % 4) * 90);
          made.push(img); o.t.img = img;
        } else if (o.kind === 'bush') {
          made.push(this.add.image(o.b.x, o.b.y, `bush${o.b.v}`).setDepth(DEPTH.props));
        } else if (o.kind === 'car') {
          made.push(this.add.image(o.c.x, o.c.y, `car${o.c.variant}`).setAngle(o.c.angle).setDepth(DEPTH.props));
        } else if (o.kind === 'prop') {
          made.push(this.add.image((o.p.tx + 0.5) * TILE, (o.p.ty + 0.5) * TILE, o.p.type).setDepth(o.p.type === 'pole' ? DEPTH.wires - 1 : DEPTH.props));
        }
      }
      this.liveObjects.set(key, { made, list });
    }
    for (const [key, entry] of this.liveObjects) {
      if (want.has(key)) continue;
      for (const img of entry.made) img.destroy();
      for (const o of entry.list) if (o.kind === 'tree') o.t.img = null;
      this.liveObjects.delete(key);
    }
  }

  // --- Camera -------------------------------------------------------------
  applyZoom() {
    const cam = this.cameras.main;
    const h = this.scale.height;
    const tiles = ZOOM_TILES[this.controls.settings.zoom] || ZOOM_TILES.normal;
    // integer zoom keeps the pixel art crisp
    const z = Math.max(1, Math.round(h / (tiles * TILE)));
    cam.setZoom(z);
  }

  // --- Input --------------------------------------------------------------
  onTap(pointer) {
    if (this.controls.paused) return;
    const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tx = Math.floor(wp.x / TILE), ty = Math.floor(wp.y / TILE);
    const p = this.player;

    if (this.controls.mode !== 'tap') return;

    // Tapping a door you're standing next to toggles it
    const door = this.doorNear(tx, ty, 1);
    if (door && Math.hypot(door.tx + 0.5 - p.x, door.ty + 0.5 - p.y) < 1.8) {
      this.toggleDoor(door);
      return;
    }
    // Tapping loot right next to you opens the inventory
    const tapped = this.world.items.find((e) => Math.hypot(e.x - wp.x / TILE, e.y - wp.y / TILE) < 0.8);
    if (tapped && this.inv.vicinity().includes(tapped)) { this.openInventory(); return; }
    const path = findPath(this.world, p.x, p.y, wp.x / TILE, wp.y / TILE);
    if (path && path.length) {
      p.path = path;
      p.stuckT = 0;
      const last = path[path.length - 1];
      this.marker.setPosition(last.x * TILE, last.y * TILE).setVisible(true).setAlpha(1);
    } else {
      this.controls.toast("Can't get there");
    }
  }

  doorNear(tx, ty, r) {
    let best = null, bd = Infinity;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (!this.world.inBounds(tx + i, ty + j)) continue;
      const d = this.world.doors.get(this.world.idx(tx + i, ty + j));
      if (d) { const dd = i * i + j * j; if (dd < bd) { bd = dd; best = d; } }
    }
    return best;
  }

  // Nearest door the player could use right now
  usableDoor() {
    const p = this.player;
    let best = null, bd = Infinity;
    const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const tx = Math.floor(p.x) + i, ty = Math.floor(p.y) + j;
      if (!this.world.inBounds(tx, ty)) continue;
      const d = this.world.doors.get(this.world.idx(tx, ty));
      if (!d) continue;
      const dx = tx + 0.5 - p.x, dy = ty + 0.5 - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.6) continue;
      const facing = dist > 0.01 ? (dx * fx + dy * fy) / dist : 1;
      const score = dist - facing * 0.5;
      if (score < bd) { bd = score; best = d; }
    }
    return best;
  }

  interact() {
    if (this.isDead) return;
    const d = this.usableDoor();
    const near = this.inv.vicinity().length;
    if (d && (!near || Math.hypot(d.tx + 0.5 - this.player.x, d.ty + 0.5 - this.player.y) < 1.1)) this.toggleDoor(d);
    else if (near) this.openInventory();
    else if (this.inv.nearWater()) { this.inv.drinkFromSource(); this.controls.toast('You drink some water'); }
  }

  interactLabel() {
    const d = this.usableDoor();
    const near = this.inv.vicinity().length;
    if (d && (!near || Math.hypot(d.tx + 0.5 - this.player.x, d.ty + 0.5 - this.player.y) < 1.1)) return d.open ? 'Close door' : 'Open door';
    if (near) return `Search (${near})`;
    if (this.inv.nearWater()) return 'Drink water';
    return null;
  }

  toggleDoor(d) {
    const p = this.player;
    if (d.open) {
      if (circleOverlapsTile(p, PLAYER_RADIUS, d.tx, d.ty)) { this.controls.toast('Step out of the doorway first'); return; }
      d.open = false;
      this.tweens.add({ targets: d.sprite, angle: d.closedAngle, duration: 180, ease: 'Quad.easeOut' });
    } else {
      d.open = true;
      // swing away from the player
      let target;
      if (d.horizontal) target = p.y < d.ty + 0.5 ? 90 : -90;
      else target = p.x < d.tx + 0.5 ? 0 : 180;
      this.tweens.add({ targets: d.sprite, angle: target, duration: 200, ease: 'Quad.easeOut' });
    }
  }

  // --- Main loop ----------------------------------------------------------
  update(time, deltaMs) {
    const dt = Math.min(0.05, deltaMs / 1000);
    const p = this.player;
    const c = this.controls;
    let mx = 0, my = 0, running = false;

    if (!c.paused) {
      if (c.mode === 'joystick') {
        mx = c.move.x; my = c.move.y;
        const m = Math.hypot(mx, my);
        running = m > 0.85;
        if (m > 0) { mx /= m; my /= m; }
        p.path = null;
        this.marker.setVisible(false);
        if (m > 0) { const speed = running ? RUN_SPEED : WALK_SPEED * Math.min(1, 0.35 + m); mx *= speed; my *= speed; }
      } else if (p.path && p.path.length) {
        running = c.runToggle;
        const target = p.path[0];
        const dx = target.x - p.x, dy = target.y - p.y;
        const dist = Math.hypot(dx, dy);
        // Open closed doors along the way
        const ntx = Math.floor(p.x + (dx / (dist || 1)) * 0.9), nty = Math.floor(p.y + (dy / (dist || 1)) * 0.9);
        const k = this.world.idx(ntx, nty);
        if (this.world.inBounds(ntx, nty) && this.world.struct[k] === S.DOORWAY) {
          const d = this.world.doors.get(k);
          if (d && !d.open) this.toggleDoor(d);
        }
        if (dist < 0.12) {
          p.path.shift();
          if (!p.path.length) { p.path = null; this.marker.setVisible(false); }
        } else {
          const speed = running ? RUN_SPEED : WALK_SPEED;
          mx = (dx / dist) * speed; my = (dy / dist) * speed;
        }
      }
    }

    const moving = Math.hypot(mx, my) > 0.01;
    if (moving) {
      const bx = p.x, by = p.y;
      moveCircle(this.world, p, mx * dt, my * dt, PLAYER_RADIUS);
      const moved = Math.hypot(p.x - bx, p.y - by);
      // Turn smoothly toward the direction of travel
      const want = Math.atan2(my, mx);
      let diff = Phaser.Math.Angle.Wrap(want - p.angle);
      p.angle += diff * Math.min(1, dt * 14);
      // Give up on a path if blocked
      if (p.path) {
        if (moved < Math.hypot(mx, my) * dt * 0.2) p.stuckT += dt; else p.stuckT = 0;
        if (p.stuckT > 0.7) { p.path = null; this.marker.setVisible(false); }
      }
      const anim = running ? 'run' : 'walk';
      if (this.playerSprite.anims.currentAnim?.key !== anim || !this.playerSprite.anims.isPlaying) this.playerSprite.play(anim, true);
    } else if (this.playerSprite.anims.isPlaying) {
      this.playerSprite.stop();
      this.playerSprite.setFrame(0);
    }

    const px = p.x * TILE, py = p.y * TILE;
    this.playerSprite.setPosition(px, py).setRotation(p.angle);
    this.playerShadow.setPosition(px + 2, py + 3);

    // Camera: smooth follow with a little look-ahead in the walking direction
    const cam = this.cameras.main;
    const look = moving ? 1.2 : 0;
    const tx = px + Math.cos(p.angle) * TILE * look * (running ? 2 : 1);
    const ty = py + Math.sin(p.angle) * TILE * look * (running ? 2 : 1);
    const k = 1 - Math.exp(-dt * 6);
    this.camPos.x += (tx - this.camPos.x) * k;
    this.camPos.y += (ty - this.camPos.y) * k;
    cam.centerOn(Math.round(this.camPos.x), Math.round(this.camPos.y));

    this.chunks.update(cam.worldView);
    this.syncObjects(cam.worldView);

    // Roofs fade out for the building you're inside
    const inside = this.world.buildingAt(Math.floor(p.x), Math.floor(p.y));
    for (const r of this.roofs) {
      const target = r.b.id === inside ? 0 : 1;
      r.alpha += (target - r.alpha) * Math.min(1, dt * 8);
      r.img.setAlpha(r.alpha).setVisible(r.alpha > 0.01);
    }

    // Tree canopies thin out when you walk under them
    for (const entry of this.liveObjects.values()) {
      for (const o of entry.list) {
        if (o.kind !== 'tree' || !o.t.img) continue;
        const d = Math.hypot(o.t.x - px, o.t.y - py);
        const target = d < o.t.radius + 4 ? 0.4 : 1;
        const a = o.t.img.alpha + (target - o.t.img.alpha) * Math.min(1, dt * 8);
        o.t.img.setAlpha(a);
      }
    }

    // Interact prompt
    this.labelT = (this.labelT || 0) + dt;
    if (this.labelT > 0.15) { this.labelT = 0; c.setInteract(this.isDead ? null : this.interactLabel()); }

    // Survival
    if (!c.simPaused && !this.isDead) {
      const indoors = inside >= 0;
      const events = this.survival.update(dt, { moving, running, indoors, insulation: this.inv.eq.insulation() });
      if (events.length || (this.statusT = (this.statusT || 0) + dt) > 1) { this.statusT = 0; this.status.handle(events, this.survival); }
      this.wearClothes(dt, moving, running);
      if (this.survival.dead) this.die();
    }

    // Loot on the ground, and loot respawning in places you've left
    this.itemSyncT += dt;
    if (this.itemSyncT > 0.25) { this.itemSyncT = 0; this.syncItems(); }
    this.lootT += dt;
    if (this.lootT > 20) { this.lootT = 0; respawnLoot(this.world, p); }

    // TV flicker
    for (const g of this.tvGlows) g.setAlpha(0.55 + Math.random() * 0.45);

    // Marker pulse
    if (this.marker.visible) this.marker.setScale(1 + Math.sin(time / 150) * 0.15);

    // Periodic save
    this.saveT += dt;
    if (this.saveT > 5 && !this.isDead) { this.saveT = 0; writeSave(this); }
    this.fpsT += dt;
    if (this.fpsT > 0.5) { this.fpsT = 0; c.setFps(Math.round(this.game.loop.actualFps)); }
  }

  // Worn clothes slowly wear out; shoes wear faster when you walk and run
  wearClothes(dt, moving, running) {
    const slots = this.inv.eq.slots;
    let changed = false;
    for (const [slot, it] of Object.entries(slots)) {
      if (!it || slot === 'hands' || !it.def.slot) continue;
      let rate = 100 / (8 * 3600);
      if (slot === 'feet') rate *= running ? 4 : moving ? 2 : 0.5;
      const before = it.cond;
      it.cond = Math.max(0, it.cond - rate * dt);
      if (Math.floor(before / 10) !== Math.floor(it.cond / 10)) changed = true;
      if (before > 0 && it.cond <= 0) this.controls.toast(`Your ${it.name.toLowerCase()} fell apart`);
    }
    if (changed && this.invUI.open) this.invUI.render();
  }

  // --- Items on the ground ---------------------------------------------------
  itemTexture(def) {
    const key = `item_${def.id}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, iconCanvas(def));
    return key;
  }

  syncItems() {
    const view = this.cameras.main.worldView;
    const m = TILE * 2;
    const seen = new Set();
    for (const e of this.world.items) {
      const x = e.x * TILE, y = e.y * TILE;
      if (x < view.x - m || x > view.right + m || y < view.y - m || y > view.bottom + m) continue;
      const uid = e.item.uid;
      seen.add(uid);
      let spr = this.itemSprites.get(uid);
      if (!spr) {
        const def = e.item.def;
        const big = Math.max(def.size[0], def.size[1]);
        const scale = Math.min(0.45, 18 / (big * 16));
        spr = this.add.image(x, y, this.itemTexture(def)).setScale(scale).setDepth(e.on ? DEPTH.doors + 0.5 : DEPTH.doors - 0.5);
        spr.setAngle(((uid * 7) % 4) * 90);
        this.itemSprites.set(uid, spr);
      }
      spr.setPosition(x, y);
    }
    for (const [uid, spr] of this.itemSprites) if (!seen.has(uid)) { spr.destroy(); this.itemSprites.delete(uid); }
  }

  // --- Survivor ---------------------------------------------------------------
  randomSpawn() {
    const pts = this.world.spawnPoints || [[this.world.spawn.x / TILE, this.world.spawn.y / TILE]];
    const [x, y] = pts[Math.floor(Math.random() * pts.length)];
    return { x, y, angle: Math.random() * Math.PI * 2 };
  }

  onEquipmentChanged() {
    if (this.playerTex) repaintPlayer(this.playerTex, lookFromEquipment(this.inv.eq.slots));
    this.syncItems();
  }

  openInventory() {
    if (this.isDead) return;
    this.controls.paused = true;
    this.controls.move.x = this.controls.move.y = 0;
    this.player.path = null;
    this.marker.setVisible(false);
    this.invUI.show();
  }

  drawBodies() {
    for (const s of this.bodySprites) s.destroy();
    this.bodySprites = [];
    for (const b of this.bodies) {
      const blood = this.add.ellipse(b.x * TILE + 2, b.y * TILE + 2, 22, 14, 0x3a0a06, 0.55).setDepth(DEPTH.doors - 1).setAngle((b.angle * 180) / Math.PI);
      const s = this.add.image(b.x * TILE, b.y * TILE, 'player', 0).setRotation(b.angle).setDepth(DEPTH.doors).setTint(0x8a8078);
      this.bodySprites.push(blood, s);
    }
  }

  die() {
    if (this.isDead) return;
    this.isDead = true;
    const sv = this.survival;
    const p = this.player;
    // Your body and everything you carried stays where you fell
    this.inv.dropEverything();
    this.bodies.push({ x: p.x, y: p.y, angle: p.angle + Math.PI / 2 });
    if (this.bodies.length > 5) this.bodies.shift();
    this.drawBodies();
    this.playerSprite.setVisible(false); this.playerShadow.setVisible(false);
    this.invUI.hide();
    const causes = { starvation: 'You starved to death', dehydration: 'You died of thirst', hypothermia: 'You froze to death' };
    document.getElementById('death-cause').textContent = causes[sv.lastHit] || 'You died';
    const h = Math.floor(sv.alive / 3600), m = Math.floor((sv.alive % 3600) / 60);
    document.getElementById('death-time').textContent = `Survived ${h ? `${h}h ` : ''}${m}m`;
    document.getElementById('death').classList.remove('hidden');
    this.controls.paused = true;
    writeSave(this);
  }

  // Start over as a fresh survivor (permadeath)
  newLife(abandon) {
    if (abandon && !this.isDead) {
      this.survival.lastHit = null;
      this.inv.dropEverything();
      this.bodies.push({ x: this.player.x, y: this.player.y, angle: this.player.angle + Math.PI / 2 });
      this.drawBodies();
    }
    this.isDead = false;
    this.lives += 1;
    document.getElementById('death').classList.add('hidden');
    const sp = this.randomSpawn();
    Object.assign(this.player, { x: sp.x, y: sp.y, angle: sp.angle, path: null });
    this.camPos.x = sp.x * TILE; this.camPos.y = sp.y * TILE;
    this.survival = new Survival(null);
    this.inv.eq = new Equipment();
    this.inv.wearStarter(starterKit());
    this.onEquipmentChanged();
    this.playerSprite.setVisible(true); this.playerShadow.setVisible(true);
    this.controls.paused = false;
    writeSave(this);
    this.controls.toast('You wake up somewhere unfamiliar...', 3500);
  }
}
