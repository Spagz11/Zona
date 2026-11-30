// Saving and loading. Everything lives in the browser's local storage on
// your phone, so progress survives closing the app.

import { Item } from '../items/inventory.js';

const KEY = 'zona.save.v2';

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s && s.v === 2 ? s : null;
  } catch { return null; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

export function writeSave(scene) {
  const w = scene.world;
  const data = {
    v: 2,
    savedAt: Date.now(),
    player: { x: scene.player.x, y: scene.player.y, angle: scene.player.angle },
    survival: scene.survival.toJSON(),
    equipment: scene.inv.eq.toJSON(),
    items: w.items.map((e) => ({ x: +e.x.toFixed(2), y: +e.y.toFixed(2), b: e.b, item: e.item.toJSON() })),
    doors: [...w.doors.entries()].filter(([, d]) => d.open).map(([k]) => k),
    loot: w.buildings.map((b) => b.lootTime || 0),
    bodies: scene.bodies || [],
    lives: scene.lives || 1,
    dead: scene.isDead || false,
  };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
}

export function restoreWorld(w, data) {
  w.items = [];
  for (const e of data.items || []) {
    const it = Item.fromJSON(e.item);
    if (it) w.items.push({ x: e.x, y: e.y, b: e.b, item: it });
  }
  const open = new Set(data.doors || []);
  for (const [k, d] of w.doors) { d.open = open.has(k); d.startOpen = false; }
  (data.loot || []).forEach((t, i) => { if (w.buildings[i]) w.buildings[i].lootTime = t; });
}
