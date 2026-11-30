// Firearm handling: magazines, ammo, attachments. Pure item logic, no visuals.

import { Item } from '../items/inventory.js';
import { ITEMS } from '../items/defs.js';

export const isGun = (it) => !!(it && it.def.gun);

export function capacity(gun) {
  const g = gun.def.gun;
  return g.internal || (gun.mag ? gun.mag.def.mag.capacity : 0);
}

export function rounds(gun) {
  if (!isGun(gun)) return 0;
  return gun.def.gun.internal ? gun.loaded : (gun.mag ? gun.mag.qty : 0) + (gun.chamber || 0);
}

// A round in the chamber fires first; magazine-fed guns can be fired one
// round at a time with no magazine by chambering loose ammo.
export function takeRound(gun) {
  if (gun.def.gun.internal) { if (gun.loaded > 0) { gun.loaded--; return true; } return false; }
  if (gun.chamber > 0) { gun.chamber--; return true; }
  if (gun.mag && gun.mag.qty > 0) { gun.mag.qty--; return true; }
  return false;
}

export function ammoIdFor(caliber) {
  return Object.values(ITEMS).find((d) => d.ammo === caliber)?.id;
}

export function canMount(gun, att) {
  return isGun(gun) && att.def.att && gun.def.gun.mounts.includes(att.def.att.mount);
}

// Effective stats with attachments applied
export function gunStats(gun) {
  const g = { ...gun.def.gun };
  const muz = gun.att.muzzle?.def.att, opt = gun.att.optic?.def.att;
  if (muz?.noise) g.noise *= muz.noise;
  if (muz?.recoil) g.recoil *= muz.recoil;
  g.suppressed = !!muz?.noise;
  g.zoom = opt ? opt.zoom : 1.25;
  g.zoomMax = opt?.zoomMax || g.zoom;
  g.reticle = opt ? opt.reticle : null;
  g.scoped = !!opt && opt.zoom >= 3;
  // worn guns are less accurate
  g.spread *= 1 + (1 - gun.cond / 100) * 1.5;
  return g;
}

// Best magazine for this gun in the inventory (most rounds)
export function bestMag(eq, gun) {
  const want = gun.def.gun.mag;
  if (!want) return null;
  let best = null;
  for (const it of eq.allItems()) if (it.id === want && it !== gun.mag && (!best || it.qty > best.qty)) best = it;
  return best;
}

export function ammoStacks(eq, caliber) {
  return eq.allItems().filter((it) => it.def.ammo === caliber && it.qty > 0);
}

// Move rounds from ammo stacks into a magazine or internal magazine. Returns rounds moved.
export function loadRounds(eq, target, caliber, room, max = Infinity, detach) {
  let moved = 0;
  for (const st of ammoStacks(eq, caliber)) {
    const n = Math.min(st.qty, room - moved, max - moved);
    if (n <= 0) break;
    st.qty -= n; moved += n;
    if (st.qty <= 0) detach(st);
  }
  return moved;
}

// Make a fresh ammo stack for rounds taken out of something
export function makeAmmo(caliber, n) {
  const id = ammoIdFor(caliber);
  return id && n > 0 ? new Item(id, { qty: n }) : null;
}
