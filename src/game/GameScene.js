// The main gameplay scene: world rendering, the player, doors, roofs and camera.

import { TILE, CHUNK, DEPTH, WALK_SPEED, RUN_SPEED, PLAYER_RADIUS, ZOOM_TILES } from '../config.js';
import { buildTestTown } from '../world/testTown.js';
import { ChunkRenderer } from '../render/chunks.js';
import { makePlayerSheet, makeTrees, makeDoor, makeCars, makePole, makeWell, makeRoof, ROOF_OVERHANG, PLAYER_FRAMES } from '../render/art.js';
import { moveCircle, findPath, circleOverlapsTile } from './nav.js';
import { S } from '../world/tiles.js';

const SAVE_KEY = 'zona.player.v1';
const CPX = CHUNK * TILE;

export class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  init(data) { this.controls = data.controls; }

  create() {
    this.world = buildTestTown();
    const w = this.world;

    makePlayerSheet(this);
    makeTrees(this);
    makeDoor(this);
    makeCars(this);
    makePole(this);
    makeWell(this);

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
      this.doorSprites.push(s);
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
    const saved = this.loadPlayer();
    this.player = {
      x: saved ? saved.x : w.spawn.x / TILE,
      y: saved ? saved.y : w.spawn.y / TILE,
      angle: saved ? saved.angle : 0,
      animT: 0,
      path: null,
      stuckT: 0,
    };
    this.anims.create({ key: 'walk', frames: this.anims.generateFrameNumbers('player', { start: 1, end: PLAYER_FRAMES - 1 }), frameRate: 9, repeat: -1 });
    this.anims.create({ key: 'run', frames: this.anims.generateFrameNumbers('player', { start: 1, end: PLAYER_FRAMES - 1 }), frameRate: 15, repeat: -1 });
    this.playerSprite = this.add.sprite(0, 0, 'player', 0).setDepth(DEPTH.actors);
    this.playerShadow = this.add.ellipse(0, 0, 12, 10, 0x000000, 0.28).setDepth(DEPTH.actors - 1);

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
          const img = this.add.image(o.t.x, o.t.y, o.t.key).setDepth(DEPTH.canopy + (o.t.y / 100000));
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
    const d = this.usableDoor();
    if (d) this.toggleDoor(d);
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

    // Interact prompt (joystick mode)
    const door = this.usableDoor();
    c.setInteract(door ? (door.open ? 'Close door' : 'Open door') : null);

    // Marker pulse
    if (this.marker.visible) this.marker.setScale(1 + Math.sin(time / 150) * 0.15);

    // Periodic save
    this.saveT += dt;
    if (this.saveT > 3) { this.saveT = 0; this.savePlayer(); }
    this.fpsT += dt;
    if (this.fpsT > 0.5) { this.fpsT = 0; c.setFps(Math.round(this.game.loop.actualFps)); }
  }

  savePlayer() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ x: this.player.x, y: this.player.y, angle: this.player.angle })); } catch { /* ignore */ }
  }
  loadPlayer() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && Number.isFinite(s.x) && !this.world.isSolid(Math.floor(s.x), Math.floor(s.y))) return s;
    } catch { /* ignore */ }
    return null;
  }
}
