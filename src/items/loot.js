// Where loot spawns and what it is. Each kind of building has its own loot
// table; furniture like fridges and wardrobes have their own too.

import { Item } from './inventory.js';
import { ITEMS } from './defs.js';
import { FURNITURE } from '../world/tiles.js';
import { G } from '../world/tiles.js';
import { coastAt } from '../world/plan.js';

// ---- Loot zones -------------------------------------------------------------------
// The further you get from the coast, the better the loot (like the coast/inland/
// north split in DayZ). Military kit is scarce near the sea and the rare rifles
// mostly turn up deep inland.
export const ZONES = [
  { name: 'Coast', tier: 'low', desc: 'common civilian loot, few military guns' },
  { name: 'Inland', tier: 'medium', desc: 'better tools, more hunting rifles' },
  { name: 'North', tier: 'high', desc: 'rare rifles, scopes and military gear' },
];
export function zoneOf(x, z) {
  const inland = coastAt(x) - z;
  return inland < 3200 ? 0 : inland < 7200 ? 1 : 2;
}
const RARE = new Set(['svd', 'm4', 'mag_svd', 'mag_stanag', 'ammo_556', 'acog', 'm4_suppressor', 'pso1', 'raid_bag', 'mountain_bag', 'hunting_scope']);
const MIL = new Set(['akm', 'mag_akm', 'kobra', 'm68', 'ak_suppressor', 'ak_compensator', 'gorka_jacket', 'gorka_pants', 'military_helmet', 'sks', 'kedr', 'mag_kedr', 'pu_scope', 'gun_kit', 'cz527', 'mag_cz527']);
const ZONE_MULT = [{ rare: 0.12, mil: 0.45, nav: 2 }, { rare: 1, mil: 1, nav: 1 }, { rare: 2.4, mil: 1.6, nav: 0.8 }];
function zoneWeight(id, w, zone) {
  if (zone === undefined) return w;
  const m = ZONE_MULT[zone];
  return w * (RARE.has(id) ? m.rare : MIL.has(id) ? m.mil : id === 'map' || id === 'compass' ? m.nav : 1);
}

const T = {
  home: { map: 0.7, compass: 0.3, makarov: 0.4, mag_makarov: 0.9, ammo_9x18: 1, izh43: 0.2, ammo_12ga: 0.8, beans: 6, tushonka: 4, sardines: 4, peaches: 4, crackers: 5, chocolate: 4, bread: 5, soda: 5, water_bottle: 5, vodka: 3, bandage: 3, rags: 5, painkillers: 3, vitamins: 2, can_opener: 3, kitchen_knife: 3, screwdriver: 2, flashlight: 2, battery: 3, matches: 4, sewing_kit: 2, duct_tape: 2, knit_cap: 2, baseball_cap: 2, tshirt: 3, striped_shirt: 2, hoodie: 3, track_jacket: 2, raincoat: 1, quilted_jacket: 1, jeans: 3, track_pants: 3, sneakers: 2, wool_gloves: 2, ushanka: 1, school_bag: 3, tourist_bag: 1.5, hunting_bag: 0.3, baseball_bat: 1, first_aid: 0.4 },
  fridge: { beans: 2, tushonka: 2, peaches: 3, soda: 6, water_bottle: 5, vodka: 4, bread: 3, apple: 3, potato: 2 },
  wardrobe: { compass: 0.3, tshirt: 3, striped_shirt: 2, hoodie: 3, track_jacket: 2, raincoat: 2, quilted_jacket: 2, jeans: 3, track_pants: 3, cargo_pants: 1, sneakers: 2, work_boots: 1, knit_cap: 2, ushanka: 1.5, baseball_cap: 2, wool_gloves: 2, school_bag: 4, tourist_bag: 2.5, hunting_bag: 0.6, hunting_vest: 1, sewing_kit: 1 },
  shop: { map: 1.6, compass: 0.6, ammo_9x18: 0.8, ammo_12ga: 1, beans: 6, tushonka: 5, sardines: 6, peaches: 5, crackers: 6, chocolate: 6, bread: 3, soda: 8, water_bottle: 7, vodka: 5, matches: 4, battery: 4, duct_tape: 2, can_opener: 2, painkillers: 2, vitamins: 2 },
  farm: { map: 0.4, compass: 0.6, izh43: 1, ammo_12ga: 2, mosin: 0.35, ammo_762x54: 0.7, cz527: 0.25, ammo_762x39: 0.4, hatchet: 3, shovel: 3, crowbar: 2, pipe_wrench: 2, screwdriver: 3, duct_tape: 3, whetstone: 3, leather_kit: 2, work_gloves: 4, rubber_boots: 3, work_boots: 2, quilted_jacket: 3, cargo_pants: 3, hunting_vest: 1.5, hunting_bag: 1.3, tourist_bag: 2, school_bag: 1, canteen: 1.5, potato: 4, apple: 2, matches: 3, flashlight: 2, battery: 2, vodka: 2, rags: 3 },
  military: { map: 0.8, compass: 1, akm: 2, mag_akm: 4.5, raid_bag: 0.35, mountain_bag: 0.4, hunting_bag: 0.8, tourist_bag: 1, ammo_762x39: 4, svd: 0.25, mag_svd: 0.4, ammo_762x54: 1.5, m4: 0.3, mag_stanag: 0.6, ammo_556: 1.5, kobra: 1, pso1: 0.4, acog: 0.2, m68: 0.4, ak_suppressor: 0.3, ak_compensator: 0.6, m4_suppressor: 0.2, weapon_light: 0.6, gorka_jacket: 1, gorka_pants: 1, military_boots: 1.5, military_helmet: 1.2, first_aid: 1, bandage: 2, canteen: 1.5, tushonka: 2, mosin: 0.6, pu_scope: 0.4, sks: 0.8, kedr: 0.6, makarov: 0.8, gun_kit: 0.8 },
  mess: { tushonka: 4, beans: 3, crackers: 2, water_bottle: 2, canteen: 2, soda: 1, bread: 2, kitchen_knife: 1, can_opener: 1 },
  medical: { first_aid: 2, bandage: 4, painkillers: 3, vitamins: 2, rags: 2, water_bottle: 1 },
  // the platform at the top of a hunting stand
  stand: { map: 0.3, compass: 0.6, raid_bag: 0.08, mosin: 1, cz527: 0.9, sks: 0.4, izh43: 0.4, ammo_762x54: 3, ammo_762x39: 3, ammo_12ga: 1.5, hunting_scope: 1.3, pu_scope: 1.1, mag_cz527: 1.6, hunting_vest: 1.2, hunting_bag: 0.6, canteen: 1, hunting_knife: 1, tushonka: 1, gun_kit: 0.6, quilted_jacket: 0.5, matches: 0.8, water_bottle: 0.8 },
  hunter: { map: 0.8, compass: 1.4, mosin: 0.7, cz527: 0.5, sks: 0.4, izh43: 0.7, ammo_762x54: 1.5, ammo_762x39: 1.5, ammo_12ga: 1.5, mag_cz527: 1.5, hunting_scope: 1, pu_scope: 0.9, hunting_knife: 1, hunting_vest: 1, hunting_bag: 0.6, canteen: 1, matches: 1.5, tushonka: 1.5, gun_kit: 0.4, quilted_jacket: 0.8, rubber_boots: 0.6 },
  police: { map: 1.5, compass: 1, makarov: 2.5, mag_makarov: 3.5, mag_kedr: 1.5, ammo_9x18: 3, kedr: 1.2, mag_kedr: 1, pistol_suppressor: 0.3, weapon_light: 1, akm: 0.3, mag_akm: 0.3, ammo_762x39: 1, gun_kit: 0.6, military_helmet: 0.4, police_jacket: 4, first_aid: 2, bandage: 4, painkillers: 3, flashlight: 4, battery: 4, canteen: 3, crowbar: 2, military_boots: 1.5, gorka_jacket: 0.6, gorka_pants: 0.6, hunting_knife: 1.5, duct_tape: 2, water_bottle: 3, tushonka: 3, baseball_cap: 1, mountain_bag: 0.25, cargo_pants: 2 },
};

const BUILDING_TABLE = { church: 'home', chapel: 'home', hospital: 'medical', school: 'home', apartment: 'home', postOffice: 'shop', fireStation: 'farm', gasKiosk: 'shop', cowshed: 'farm', portOffice: 'home', bigWarehouse: 'farm', terminal: 'shop', controlTower: 'military', sawmill: 'farm', canteen: 'mess', huntLodge: 'hunter', dacha: 'home', farmhouse: 'home', barak: 'home', kolkhozOffice: 'home', garages: 'farm', barracks: 'military', hq: 'military', messHall: 'mess', hangar: 'military', warehouse: 'military', medTent: 'medical', izba: 'home', cottage: 'home', brickHouse: 'home', shop: 'shop', barn: 'farm', shed: 'farm', policePost: 'police', shack: 'hunter', tent: 'military', guardHut: 'military' };
const FURN_TABLE = { R: 'fridge', A: 'wardrobe', w: 'farm' };
// Furniture you can find things on or in
const SURFACES = new Set(['T', 'C', 'k', 'S', 'A', 'R', 'L', 'w', 'x', 'n', 'K', 'o', 'v', 'B', 'b', 'F', 'H']);

function weighted(table, rand, zone) {
  const entries = Object.entries(table).filter(([id]) => ITEMS[id]).map(([id, w]) => [id, zoneWeight(id, w, zone)]);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = rand() * total;
  for (const [id, w] of entries) { r -= w; if (r <= 0) return id; }
  return entries[0][0];
}

// Randomise condition, fill level and stack size like found loot
export function makeLoot(id, rand = Math.random) {
  const def = ITEMS[id];
  const r = rand();
  const cond = r < 0.4 ? 70 + rand() * 30 : r < 0.7 ? 50 + rand() * 20 : r < 0.9 ? 30 + rand() * 20 : 5 + rand() * 25;
  const opts = { cond: ['food', 'medical', 'ammo', 'magazine'].includes(def.cat) ? 100 : cond };
  if (def.stack) opts.qty = 1 + Math.floor(rand() * def.stack);
  if (def.liquid) { const f = rand(); opts.qty = f < 0.3 ? 0 : Math.round(def.liquid.capacity * (0.25 + rand() * 0.75) / 50) * 50; }
  if (def.kit) opts.qty = 1 + Math.floor(rand() * def.uses);
  if (def.battery) opts.qty = Math.round(15 + rand() * 85);
  if (def.mag) opts.qty = rand() < 0.5 ? 0 : Math.floor(rand() * def.mag.capacity * 0.7);
  if (def.ammo) opts.qty = 3 + Math.floor(rand() * (def.stack * 0.4));
  const it = new Item(id, opts);
  // guns sometimes still have a magazine in them
  if (def.gun && def.gun.mag && rand() < 0.4) it.mag = makeLoot(def.gun.mag, rand);
  if (def.gun && def.gun.internal && rand() < 0.3) it.loaded = Math.floor(rand() * def.gun.internal);
  return it;
}

// Fill one building with loot. Returns the number of items placed.
export function spawnBuildingLoot(world, b, rand = Math.random, scale = 1) {
  const table = BUILDING_TABLE[b.name] || 'home';
  const zone = zoneOf(b.x + b.w / 2, b.y + b.h / 2);
  const spots = [];
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    if (world.buildingAt(x, y) !== b.id) continue;
    const ch = world.getFurn(x, y);
    if (ch && SURFACES.has(ch)) spots.push({ x, y, ch, weight: 3 });
    else if (!world.isSolid(x, y) && !world.doors.has(world.idx(x, y))) spots.push({ x, y, ch: null, weight: 1 });
  }
  if (!spots.length) return 0;
  const n = Math.max(1, Math.round(spots.length * 0.13 * (0.6 + rand() * 0.8) * scale));
  const totalW = spots.reduce((a, s) => a + s.weight, 0);
  let placed = 0;
  for (let i = 0; i < n; i++) {
    let r = rand() * totalW, spot = spots[0];
    for (const s of spots) { r -= s.weight; if (r <= 0) { spot = s; break; } }
    const tableKey = (spot.ch && FURN_TABLE[spot.ch]) || table;
    const id = weighted(T[tableKey], rand, zone);
    world.items.push({ item: makeLoot(id, rand), x: spot.x + 0.2 + rand() * 0.6, y: spot.y + 0.2 + rand() * 0.6, b: b.id, on: spot.ch || null, spawned: true, t: Date.now() });
    placed++;
  }
  return placed;
}

export function spawnGardenLoot(world, rand = Math.random) {
  for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) {
    if (world.ground[world.idx(x, y)] !== G.GARDEN || world.isSolid(x, y)) continue;
    if (rand() < 0.035) world.items.push({ item: makeLoot(rand() < 0.75 ? 'potato' : 'apple', rand), x: x + 0.5, y: y + 0.5, b: -1, spawned: true, garden: true, t: Date.now() });
  }
}

export function spawnStandLoot(world, s, idx, rand = Math.random) {
  if (rand() > 0.75) return;
  const n = 1 + (rand() < 0.35 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28;
    world.items.push({
      item: makeLoot(weighted(T.stand, rand, zoneOf(s.x, s.z)), rand), x: s.x + Math.cos(a) * 0.4, y: s.z + Math.sin(a) * 0.4,
      b: -1, st: idx, y3: s.groundY + s.height + 0.02, spawned: true, t: Date.now(),
    });
  }
}

export function spawnAllLoot(world) {
  world.items = [];
  const now = Date.now();
  for (const b of world.buildings) { b.lootTime = now; spawnBuildingLoot(world, b); }
  world.stands.forEach((s, i) => { s.lootTime = now; spawnStandLoot(world, s, i); });
  spawnGardenLoot(world);
  world.gardenTime = now;
}

// Every 10 minutes, places you're not standing in get fresh loot: whatever
// was lying there is removed and something new spawns. Things dropped by
// players or the infected disappear after 30 minutes.
export const LOOT_CYCLE = 10 * 60 * 1000;
export function respawnLoot(world, player, now = Date.now()) {
  const far = (x0, y0, x1, y1, d) => {
    const dx = Math.max(x0 - player.x, 0, player.x - x1), dy = Math.max(y0 - player.y, 0, player.y - y1);
    return Math.hypot(dx, dy) > d;
  };
  const loaded = (x0, y0, x1, y1) => !world.ready || (world.ready(x0, y0) && world.ready(x1, y1));
  for (const b of world.buildings) {
    if (b.lootTime === undefined && world.ready) continue;
    if (now - (b.lootTime || 0) < LOOT_CYCLE || !far(b.x, b.y, b.x + b.w, b.y + b.h, 25) || !loaded(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1)) continue;
    world.items = world.items.filter((e) => !(e.spawned && e.b === b.id));
    spawnBuildingLoot(world, b);
    b.lootTime = now;
  }
  world.stands.forEach((s, i) => {
    if ((s.lootTime === undefined && world.ready) || now - (s.lootTime || 0) < LOOT_CYCLE || !far(s.x, s.z, s.x, s.z, 20) || !loaded(s.x, s.z, s.x, s.z)) return;
    world.items = world.items.filter((e) => !(e.spawned && e.st === i));
    spawnStandLoot(world, s, i);
    s.lootTime = now;
  });
  if (!world.pages && now - (world.gardenTime || 0) >= LOOT_CYCLE) {
    world.items = world.items.filter((e) => !(e.garden && far(e.x, e.y, e.x, e.y, 30)));
    const before = world.items.length;
    spawnGardenLoot(world);
    // don't pop new vegetables up right next to the player
    world.items = world.items.filter((e, i) => i < before || far(e.x, e.y, e.x, e.y, 30));
    world.gardenTime = now;
  }
  world.items = world.items.filter((e) => e.spawned || !e.t || now - e.t < 30 * 60 * 1000 || !far(e.x, e.y, e.x, e.y, 30));
}

// What a fresh survivor wakes up wearing
export function starterKit(rand = Math.random) {
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const worn = () => 45 + rand() * 45;
  const items = {
    torso: new Item(pick(['tshirt', 'tshirt', 'striped_shirt', 'hoodie', 'track_jacket']), { cond: worn() }),
    legs: new Item(pick(['jeans', 'track_pants', 'track_pants']), { cond: worn() }),
    feet: new Item('sneakers', { cond: worn() }),
  };
  const extras = [new Item('rags', { qty: 2 })];
  if (rand() < 0.5) extras.push(new Item('apple'));
  return { items, extras };
}

export function isSurface(ch) { return ch && SURFACES.has(ch) && FURNITURE[ch]; }
