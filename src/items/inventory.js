// Items, storage grids and the survivor's equipment (DayZ-style).

import { ITEMS, SLOTS } from './defs.js';

let nextUid = 1;

export class Item {
  constructor(id, opts = {}) {
    const def = ITEMS[id];
    if (!def) throw new Error(`Unknown item ${id}`);
    this.id = id;
    this.def = def;
    this.uid = opts.uid || nextUid++;
    if (this.uid >= nextUid) nextUid = this.uid + 1;
    this.cond = opts.cond ?? 100;
    // qty: stack count, liquid ml, or repair-kit uses
    if (opts.qty !== undefined) this.qty = opts.qty;
    else if (def.stack) this.qty = 1;
    else if (def.liquid) this.qty = def.liquid.capacity;
    else if (def.kit) this.qty = def.uses;
    else if (def.mag) this.qty = 0;
    else if (def.battery) this.qty = 100;
    if (def.gun) {
      this.att = {};                      // attachments by slot: optic, muzzle, light
      this.mag = null;                    // attached magazine (magazine-fed guns)
      this.loaded = opts.loaded || 0;     // rounds in an internal magazine
      this.chamber = opts.chamber || 0;   // a single round loaded by hand
    }
    if (def.liquid) this.contents = opts.contents || (this.qty > 0 ? def.liquid.contents : null);
    this.cargo = def.cargo ? new Cargo(def.cargo[0], def.cargo[1]) : null;
  }
  get w() { return this.def.size[0]; }
  get h() { return this.def.size[1]; }
  get name() { return this.def.name; }
  isEmptyContainer() { return !this.cargo || this.cargo.items.length === 0; }

  toJSON() {
    const o = { id: this.id, uid: this.uid, cond: Math.round(this.cond * 10) / 10 };
    if (this.qty !== undefined) o.qty = this.qty;
    if (this.contents !== undefined) o.contents = this.contents;
    if (this.cargo && this.cargo.items.length) o.cargo = this.cargo.items.map((e) => ({ x: e.x, y: e.y, item: e.item.toJSON() }));
    if (this.def.gun) {
      if (this.loaded) o.loaded = this.loaded;
      if (this.chamber) o.chamber = this.chamber;
      if (this.mag) o.mag = this.mag.toJSON();
      const att = {};
      for (const [k, v] of Object.entries(this.att)) if (v) att[k] = v.toJSON();
      if (Object.keys(att).length) o.att = att;
    }
    return o;
  }
  static fromJSON(o) {
    if (!ITEMS[o.id]) return null;
    const it = new Item(o.id, o);
    if (o.cargo && it.cargo) for (const e of o.cargo) { const c = Item.fromJSON(e.item); if (c) it.cargo.items.push({ x: e.x, y: e.y, item: c }); }
    if (it.def.gun) {
      if (o.mag) it.mag = Item.fromJSON(o.mag);
      for (const [k, v] of Object.entries(o.att || {})) it.att[k] = Item.fromJSON(v);
    }
    return it;
  }
}

export class Cargo {
  constructor(w, h) { this.w = w; this.h = h; this.items = []; }

  fits(item, x, y, ignore = null) {
    if (x < 0 || y < 0 || x + item.w > this.w || y + item.h > this.h) return false;
    for (const e of this.items) {
      if (e.item === item || e.item === ignore) continue;
      if (x < e.x + e.item.w && x + item.w > e.x && y < e.y + e.item.h && y + item.h > e.y) return false;
    }
    return true;
  }
  findSpot(item, ignore = null) {
    for (let y = 0; y <= this.h - item.h; y++) for (let x = 0; x <= this.w - item.w; x++) if (this.fits(item, x, y, ignore)) return { x, y };
    return null;
  }
  add(item, x, y) { this.items.push({ item, x, y }); }
  remove(item) { const i = this.items.findIndex((e) => e.item === item); if (i >= 0) this.items.splice(i, 1); return i >= 0; }
  has(item) { return this.items.some((e) => e.item === item); }
}

// Can `item` be put inside `cargoOwner`'s cargo at all?
export function canStoreIn(item, cargoOwner) {
  if (item === cargoOwner) return false;
  // Clothing with things inside can't be stuffed into another container
  if (item.cargo && item.cargo.items.length) return false;
  return true;
}

export class Equipment {
  constructor() {
    this.slots = Object.fromEntries(SLOTS.map((s) => [s, null]));
  }

  // Every wearable container, in the order loot is auto-stored
  containers() {
    const order = ['back', 'vest', 'torso', 'legs'];
    return order.map((s) => this.slots[s]).filter((it) => it && it.cargo);
  }

  // Location of an item: { slot } or { owner, cargo }
  locate(item) {
    for (const s of SLOTS) if (this.slots[s] === item) return { slot: s };
    for (const owner of SLOTS.map((s) => this.slots[s]).filter(Boolean)) {
      if (owner.cargo && owner.cargo.has(item)) return { owner, cargo: owner.cargo };
    }
    return null;
  }

  remove(item) {
    const loc = this.locate(item);
    if (!loc) return false;
    if (loc.slot) this.slots[loc.slot] = null;
    else loc.cargo.remove(item);
    return true;
  }

  // Put an item somewhere sensible. Returns true if stored.
  autoStore(item, { allowHands = true, allowEquip = true } = {}) {
    if (allowEquip && item.def.slot && !this.slots[item.def.slot]) { this.slots[item.def.slot] = item; return true; }
    if (allowEquip && item.def.shoulder && !this.slots.shoulder) { this.slots.shoulder = item; return true; }
    for (const owner of this.containers()) {
      if (!canStoreIn(item, owner)) continue;
      const spot = owner.cargo.findSpot(item);
      if (spot) { owner.cargo.add(item, spot.x, spot.y); return true; }
    }
    if (allowHands && !this.slots.hands) { this.slots.hands = item; return true; }
    return false;
  }

  // Try to merge a stackable item into existing stacks
  mergeStack(item) {
    if (!item.def.stack) return false;
    for (const it of this.allItems()) {
      if (it === item || it.id !== item.id) continue;
      const room = item.def.stack - it.qty;
      if (room <= 0) continue;
      const n = Math.min(room, item.qty);
      it.qty += n; item.qty -= n;
      if (item.qty <= 0) return true;
    }
    return false;
  }

  allItems() {
    const out = [];
    for (const s of SLOTS) {
      const it = this.slots[s];
      if (!it) continue;
      out.push(it);
      if (it.cargo) for (const e of it.cargo.items) out.push(e.item);
    }
    return out;
  }

  // Can this item go in this equipment slot?
  static fits(item, slot) {
    if (slot === 'hands') return true;
    if (slot === 'shoulder') return !!item.def.shoulder;
    return item.def.slot === slot;
  }

  insulation() {
    let total = 0;
    for (const s of SLOTS) {
      const it = this.slots[s];
      if (it && it.def.insulation) total += it.def.insulation * (it.cond <= 0 ? 0.2 : 0.5 + 0.5 * (it.cond / 100));
    }
    return total;
  }

  // 0..1 how well your clothes keep the rain out
  waterproof() {
    const W = { torso: 0.55, legs: 0.2, feet: 0.1, head: 0.1, vest: 0.05 };
    let w = 0;
    for (const [slot, f] of Object.entries(W)) { const it = this.slots[slot]; if (it && it.def.waterproof) w += f * it.def.waterproof * (it.cond > 0 ? 1 : 0.3); }
    return Math.min(0.95, w);
  }

  weight() {
    let g = 0;
    for (const it of this.allItems()) g += (it.def.weight || 0) * (it.def.stack ? it.qty : 1) + (it.def.liquid ? it.qty : 0);
    return g;
  }

  toJSON() {
    const o = {};
    for (const s of SLOTS) if (this.slots[s]) o[s] = this.slots[s].toJSON();
    return o;
  }
  static fromJSON(o) {
    const eq = new Equipment();
    for (const s of SLOTS) if (o && o[s]) eq.slots[s] = Item.fromJSON(o[s]);
    return eq;
  }
}
