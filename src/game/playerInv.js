// Everything the survivor can do with items: take, drop, wear, move, eat,
// drink, heal, repair. The inventory screen calls into this.

import { Item, Equipment, canStoreIn } from '../items/inventory.js';
import { REPAIR_KITS } from '../items/defs.js';
import * as G2 from './guns.js';
import { S, G } from '../world/tiles.js';

export const PICKUP_RANGE = 1.7; // tiles

export class PlayerInventory {
  constructor(scene, eq) {
    this.scene = scene;
    this.eq = eq || new Equipment();
    this.onChange = null;
  }

  get world() { return this.scene.world; }
  get player() { return this.scene.player; }
  changed() { this.scene.onEquipmentChanged(); if (this.onChange) this.onChange(); }

  // Ground items within reach, and not on the other side of a wall
  vicinity() {
    const p = this.player;
    const here = this.world.buildingAt(Math.floor(p.x), Math.floor(p.y));
    return this.world.items.filter((e) => {
      if (Math.hypot(e.x - p.x, e.y - p.y) > PICKUP_RANGE) return false;
      // must be at roughly the same height (hunting stand platforms)
      const ey = e.y3 !== undefined ? e.y3 : this.scene.groundAt ? this.scene.groundAt(e.x, e.y) : p.feetY;
      if (p.feetY !== undefined && Math.abs(ey - p.feetY) > 1.6) return false;
      const there = e.b ?? this.world.buildingAt(Math.floor(e.x), Math.floor(e.y));
      // Items inside a building can only be reached from inside it (doorways count)
      if (there !== here) {
        const tx = Math.floor(p.x), ty = Math.floor(p.y);
        const k = this.world.idx(tx, ty);
        const inDoorway = this.world.struct[k] === S.DOORWAY && this.world.doors.get(k)?.building === there;
        if (!inDoorway) return false;
      }
      return true;
    });
  }

  groundEntry(item) { return this.world.items.find((e) => e.item === item) || null; }
  isOnGround(item) { return !!this.groundEntry(item); }

  detach(item) {
    const g = this.groundEntry(item);
    if (g) { this.world.items.splice(this.world.items.indexOf(g), 1); return true; }
    return this.eq.remove(item);
  }

  dropAt(item, x, y) {
    const b = this.world.buildingAt(Math.floor(x), Math.floor(y));
    const e = { item, x: x + (Math.random() - 0.5) * 0.5, y: y + (Math.random() - 0.5) * 0.5, b: b >= 0 ? b : -1, t: Date.now() };
    // dropped while up on a hunting stand: it lands on the platform
    if (this.player.standing) { e.y3 = this.player.feetY + 0.02; e.st = this.world.stands.indexOf(this.player.standing); }
    this.world.items.push(e);
  }

  drop(item) {
    if (!this.detach(item)) return;
    this.dropAt(item, this.player.x, this.player.y);
    this.changed();
  }

  take(item) {
    const g = this.groundEntry(item);
    if (!g) return false;
    this.world.items.splice(this.world.items.indexOf(g), 1);
    if (this.eq.mergeStack(item)) { this.changed(); return true; }
    if (this.eq.autoStore(item, { allowEquip: true })) { this.changed(); return true; }
    this.world.items.push(g);
    this.scene.controls.toast('No room for that');
    return false;
  }

  // Wear clothing / put in hands. Whatever was there goes back where the new item came from, or to the ground.
  equip(item, slot) {
    slot = slot || item.def.slot || (item.def.shoulder ? 'shoulder' : null);
    if (!slot) return false;
    if (!Equipment.fits(item, slot)) return false;
    const current = this.eq.slots[slot];
    if (current === item) return true;
    const fromGround = this.groundEntry(item);
    const fromLoc = this.eq.locate(item);
    this.detach(item);
    this.eq.slots[slot] = item;
    if (current) {
      // Try to swap into the vacated place, else store, else drop
      let placed = false;
      if (fromLoc && fromLoc.cargo && canStoreIn(current, fromLoc.owner) && fromLoc.owner !== current) {
        const spot = fromLoc.cargo.findSpot(current);
        if (spot) { fromLoc.cargo.add(current, spot.x, spot.y); placed = true; }
      }
      if (!placed && !fromGround && current.isEmptyContainer()) placed = this.eq.autoStore(current, { allowEquip: false, allowHands: false });
      if (!placed) this.dropAt(current, this.player.x, this.player.y);
    }
    this.changed();
    return true;
  }

  unequip(item) {
    const loc = this.eq.locate(item);
    if (!loc || !loc.slot) return;
    this.eq.slots[loc.slot] = null;
    if (loc.slot === 'hands' && item.def.shoulder && !this.eq.slots.shoulder) this.eq.slots.shoulder = item;
    else if (!this.eq.autoStore(item, { allowEquip: false, allowHands: loc.slot !== 'hands' })) this.dropAt(item, this.player.x, this.player.y);
    this.changed();
  }

  // Put something into pockets, or on the ground if there is no room
  storeOrDrop(item) {
    if (this.eq.mergeStack(item)) return;
    if (!this.eq.autoStore(item, { allowEquip: false, allowHands: false })) this.dropAt(item, this.player.x, this.player.y);
  }

  // --- Firearms -----------------------------------------------------------------
  insertMag(gun, mag) {
    this.detach(mag);
    const old = gun.mag;
    gun.mag = mag;
    if (old) this.storeOrDrop(old);
    this.changed();
  }
  removeMag(gun) {
    const m = gun.mag;
    if (!m) return;
    gun.mag = null;
    this.storeOrDrop(m);
    this.changed();
  }
  fillMag(mag) {
    const n = G2.loadRounds(this.eq, mag, mag.def.mag.caliber, mag.def.mag.capacity - mag.qty, Infinity, (st) => this.detach(st));
    mag.qty += n;
    this.scene.controls.toast(n ? `Loaded ${n} round${n === 1 ? '' : 's'}` : 'No matching ammo');
    this.changed();
  }
  emptyMag(mag) {
    const a = G2.makeAmmo(mag.def.mag.caliber, mag.qty);
    mag.qty = 0;
    if (a) this.storeOrDrop(a);
    this.changed();
  }
  loadInternal(gun, max = Infinity) {
    const g = gun.def.gun;
    const n = G2.loadRounds(this.eq, gun, g.caliber, g.internal - gun.loaded, max, (st) => this.detach(st));
    gun.loaded += n;
    this.changed();
    return n;
  }
  chamberRound(gun) {
    const g = gun.def.gun;
    if (gun.chamber) return 0;
    const n = G2.loadRounds(this.eq, gun, g.caliber, 1, 1, (st) => this.detach(st));
    gun.chamber += n;
    this.changed();
    return n;
  }
  unloadInternal(gun) {
    const a = G2.makeAmmo(gun.def.gun.caliber, gun.loaded);
    gun.loaded = 0;
    if (a) this.storeOrDrop(a);
    this.changed();
  }
  attach(gun, att) {
    const slot = att.def.att.slot;
    this.detach(att);
    const old = gun.att[slot];
    gun.att[slot] = att;
    if (old) this.storeOrDrop(old);
    this.changed();
  }
  detachAtt(gun, slot) {
    const a = gun.att[slot];
    if (!a) return;
    gun.att[slot] = null;
    this.storeOrDrop(a);
    this.changed();
  }

  gunActions(item) {
    const a = [];
    const all = this.eq.allItems();
    const guns = all.filter(G2.isGun);
    const def = item.def;
    if (def.gun) {
      const g = def.gun;
      if (g.mag) {
        const m = G2.bestMag(this.eq, item);
        if (m) a.push({ label: `Insert magazine (${m.qty})`, fn: () => this.insertMag(item, m), main: true });
        if (item.mag) a.push({ label: 'Remove magazine', fn: () => this.removeMag(item) });
        if (!item.chamber && G2.ammoStacks(this.eq, g.caliber).length) a.push({ label: 'Chamber a round', fn: () => this.chamberRound(item), main: !m });
      } else {
        if (item.loaded < g.internal && G2.ammoStacks(this.eq, g.caliber).length) a.push({ label: 'Load rounds', fn: () => this.loadInternal(item), main: true });
        if (item.loaded > 0) a.push({ label: 'Unload rounds', fn: () => this.unloadInternal(item) });
      }
      for (const [slot, att] of Object.entries(item.att)) if (att) a.push({ label: `Detach ${att.name}`, fn: () => this.detachAtt(item, slot) });
    }
    if (def.mag) {
      if (item.qty < def.mag.capacity && G2.ammoStacks(this.eq, def.mag.caliber).length) a.push({ label: 'Fill with ammo', fn: () => this.fillMag(item), main: true });
      if (item.qty > 0) a.push({ label: 'Empty magazine', fn: () => this.emptyMag(item) });
      for (const gun of guns) if (gun.def.gun.mag === item.id) a.push({ label: `Insert into ${gun.name}`, fn: () => this.insertMag(gun, item) });
    }
    if (def.ammo) {
      for (const m of all.filter((it) => it.def.mag && it.def.mag.caliber === def.ammo && it.qty < it.def.mag.capacity).slice(0, 2)) a.push({ label: `Load into ${m.name}`, fn: () => this.fillMag(m) });
      for (const gun of guns.filter((gg) => gg.def.gun.internal && gg.def.gun.caliber === def.ammo && gg.loaded < gg.def.gun.internal)) a.push({ label: `Load into ${gun.name}`, fn: () => this.loadInternal(gun) });
      for (const gun of guns.filter((gg) => gg.def.gun.mag && gg.def.gun.caliber === def.ammo && !gg.chamber)) a.push({ label: `Chamber in ${gun.name}`, fn: () => this.chamberRound(gun) });
    }
    if (def.id === 'battery') {
      for (const it of all.filter((x) => x.def.battery && x.qty < 95)) a.push({ label: `Put in ${it.name}`, fn: () => { it.qty = 100; this.consume(item); this.scene.controls.toast('Fresh battery'); this.changed(); }, main: true });
    }
    for (const g of guns) for (const att of Object.values(g.att)) if (att && att.def.battery && def.id === 'battery' && att.qty < 95) a.push({ label: `Put in ${g.name}'s light`, fn: () => { att.qty = 100; this.consume(item); this.changed(); } });
    if (def.att) {
      for (const gun of guns) if (G2.canMount(gun, item)) a.push({ label: `Attach to ${gun.name}`, fn: () => this.attach(gun, item), main: true });
      if (!guns.some((gun) => G2.canMount(gun, item))) a.push({ label: 'No compatible weapon', disabled: true });
    }
    return a;
  }

  // Put an item at a specific grid position inside a worn container
  place(item, owner, x, y) {
    if (!owner.cargo || !canStoreIn(item, owner)) return false;
    // can't put a container inside one of its own items
    if (item.cargo && item.cargo.has(owner)) return false;
    if (!owner.cargo.fits(item, x, y, item)) return false;
    const inThis = owner.cargo.has(item);
    if (inThis) { const e = owner.cargo.items.find((q) => q.item === item); e.x = x; e.y = y; this.changed(); return true; }
    // Unequipping a worn item into a pocket is only allowed if it isn't the owner itself
    if (this.eq.locate(owner) === null) return false;
    this.detach(item);
    owner.cargo.add(item, x, y);
    this.changed();
    return true;
  }

  // --- Using items ----------------------------------------------------------

  findTool(pred) { return this.eq.allItems().find((it) => pred(it) && it.cond > 0) || null; }

  consume(item, n = 1) {
    if (item.def.stack && item.qty > n) { item.qty -= n; return; }
    this.detach(item);
  }

  eat(item) {
    const sv = this.scene.survival;
    const f = item.def.food;
    let mult = 1, msg = null;
    if (f.canned) {
      const clean = this.findTool((it) => it.def.opener === 'clean');
      const knife = clean ? null : this.findTool((it) => it.def.opener === 'knife');
      const rough = clean || knife ? null : this.findTool((it) => it.def.opener === 'rough');
      if (clean) mult = 1;
      else if (knife) { mult = 0.95; knife.cond = Math.max(0, knife.cond - 2); }
      else if (rough) { mult = 0.8; rough.cond = Math.max(0, rough.cond - 3); msg = 'Pried it open. Spilled some.'; }
      else { mult = 0.55; msg = 'Smashed it open. Lost a lot of it.'; }
    }
    sv.energy = Math.min(100, sv.energy + f.energy * mult);
    sv.water = Math.max(0, Math.min(100, sv.water + f.water * mult));
    this.consume(item);
    if (msg) this.scene.controls.toast(msg);
    this.scene.status.handle([{ stat: 'hunger', changed: true }], sv);
    this.changed();
  }

  drink(item) {
    const sv = this.scene.survival;
    const sip = Math.min(250, item.qty);
    if (sip <= 0) return;
    item.qty -= sip;
    if (item.contents === 'vodka') {
      sv.water = Math.max(0, sv.water - 4);
      sv.energy = Math.min(100, sv.energy + 3);
      sv.heat = Math.min(0.6, sv.heat + 0.22);
      this.scene.controls.toast('Burns going down. You feel warmer.');
    } else {
      sv.water = Math.min(100, sv.water + sip / 250 * 16);
    }
    if (item.qty <= 0) item.contents = null;
    this.scene.status.handle([{ stat: 'thirst', changed: true }], sv);
    this.changed();
  }

  nearWater() {
    const p = this.player;
    for (const pr of this.world.plan ? this.world.plan.wells : this.world.props) if ((pr.type === 'well' || this.world.plan) && Math.hypot(pr.tx + 0.5 - p.x, pr.ty + 0.5 - p.y) < 2.3) return 'well';
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const x = Math.floor(p.x) + i, y = Math.floor(p.y) + j;
      if (this.world.inBounds(x, y) && this.world.ground[this.world.idx(x, y)] === G.WATER && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 1.9) return 'pond';
    }
    return null;
  }

  fill(item) {
    if (item.contents && item.contents !== 'water') { this.scene.controls.toast('Empty it first'); return; }
    item.qty = item.def.liquid.capacity;
    item.contents = 'water';
    this.scene.controls.toast('Filled with water');
    this.changed();
  }

  drinkFromSource() {
    const sv = this.scene.survival;
    sv.water = Math.min(100, sv.water + 20);
    this.scene.status.handle([{ stat: 'thirst', changed: true }], sv);
    this.changed();
  }

  emptyOut(item) { item.qty = 0; item.contents = null; this.changed(); }

  useMedical(item) {
    const sv = this.scene.survival;
    if (item.def.heal) sv.health = Math.min(100, sv.health + item.def.heal);
    if (item.def.regen) sv.regen = Math.max(sv.regen, item.def.regen);
    const wasBleeding = sv.bleed > 0;
    if (item.id === 'bandage' || item.id === 'first_aid') sv.bleed = 0;
    else if (item.id === 'rags') sv.bleed = Math.max(0, sv.bleed - 1);
    this.consume(item);
    if (wasBleeding && sv.bleed === 0) this.scene.status.handle([{ stat: 'bleed', changed: true }], sv);
    this.scene.status.flash('health', item.def.regen ? 'Healing faster' : 'Patched up', 'good');
    this.changed();
  }

  kitFor(item) {
    const type = item.def.repair;
    if (!type) return null;
    return this.eq.allItems().find((it) => it.def.kit === type && it.qty > 0) || null;
  }

  repair(item) {
    const kit = this.kitFor(item);
    if (!kit) return;
    item.cond = Math.min(80, item.cond + 35);
    kit.qty -= 1;
    if (kit.qty <= 0) { this.detach(kit); this.scene.controls.toast(`Used up the ${kit.name}`); }
    else this.scene.controls.toast(`Repaired. ${kit.qty} use${kit.qty === 1 ? '' : 's'} left on the ${kit.name}`);
    this.changed();
  }

  // Actions offered for an item in the UI
  actions(item) {
    const a = [];
    const def = item.def;
    const onGround = this.isOnGround(item);
    const loc = this.eq.locate(item);
    const worn = loc && loc.slot && loc.slot !== 'hands' && loc.slot !== 'shoulder';
    const inHands = loc && loc.slot === 'hands';

    if (def.food) a.push({ label: def.food.drink ? 'Drink' : def.food.canned ? 'Open & eat' : 'Eat', fn: () => this.eat(item), main: true });
    if (def.liquid) {
      if (item.qty > 0) a.push({ label: 'Drink', fn: () => this.drink(item), main: true });
      const src = this.nearWater();
      if (src && (item.qty < def.liquid.capacity || item.contents !== 'water')) a.push({ label: `Fill at ${src}`, fn: () => this.fill(item) });
      if (item.qty > 0) a.push({ label: 'Empty', fn: () => this.emptyOut(item) });
    }
    if (def.cat === 'medical') a.push({ label: 'Use', fn: () => this.useMedical(item), main: true });
    a.push(...this.gunActions(item));
    if (def.slot && !worn) a.push({ label: 'Wear', fn: () => this.equip(item), main: !def.food });
    if (def.shoulder && !(loc && loc.slot === 'shoulder')) a.push({ label: 'Sling on shoulder', fn: () => this.equip(item, 'shoulder') });
    if (worn) a.push({ label: 'Take off', fn: () => this.unequip(item) });
    if (onGround) a.push({ label: 'Take', fn: () => this.take(item), main: !def.slot });
    if (!inHands && (def.cat === 'melee' || def.cat === 'tool' || def.cat === 'firearm')) a.push({ label: 'Put in hands', fn: () => this.equip(item, 'hands'), main: def.cat === 'firearm' && !a.some((x) => x.main) });
    if (inHands) a.push({ label: 'Put away', fn: () => this.unequip(item) });
    if (def.repair && item.cond > 0 && item.cond < 70) {
      const kit = this.kitFor(item);
      if (kit) a.push({ label: `Repair (${kit.name})`, fn: () => this.repair(item) });
      else a.push({ label: `Needs ${REPAIR_KITS[def.repair]}`, disabled: true });
    }
    if (!onGround) a.push({ label: 'Drop', fn: () => this.drop(item) });
    return a;
  }

  // Lose everything on death: it all ends up on the ground where you fell
  dropEverything() {
    const p = this.player;
    for (const s of Object.keys(this.eq.slots)) {
      const it = this.eq.slots[s];
      if (it) { this.eq.slots[s] = null; this.dropAt(it, p.x, p.y); }
    }
  }

  wearStarter(kit) {
    for (const [slot, it] of Object.entries(kit.items)) this.eq.slots[slot] = it;
    for (const it of kit.extras) this.eq.autoStore(it, { allowEquip: false });
  }
}

export { Item };
