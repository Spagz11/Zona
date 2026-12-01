// Admin / developer tools: god mode, infinite ammo, invisibility, speed,
// teleporting, time and weather, spawning items, kits and AI.

import { ITEMS } from '../items/defs.js';
import { Item } from '../items/inventory.js';
import { makeLoot, zoneOf, ZONES } from '../items/loot.js';
import { clockAt } from '../game/environment.js';

const $ = (id) => document.getElementById(id);

const KITS = {
  'Military kit': ['akm', 'pso1', 'mag_akm', 'mag_akm', 'mag_akm', 'ammo_762x39', 'gorka_jacket', 'gorka_pants', 'military_boots', 'military_helmet', 'raid_bag', 'bandage', 'first_aid', 'canteen', 'tushonka'],
  'Sniper kit': ['svd', 'pso1', 'mag_svd', 'mag_svd', 'ammo_762x54', 'hunting_bag', 'bandage', 'water_bottle'],
  'Hunter kit': ['cz527', 'hunting_scope', 'mag_cz527', 'mag_cz527', 'ammo_762x39', 'hunting_vest', 'hunting_bag', 'hunting_knife', 'canteen', 'matches'],
  'Survivor kit': ['hoodie', 'jeans', 'work_boots', 'tourist_bag', 'water_bottle', 'beans', 'can_opener', 'bandage', 'flashlight', 'battery', 'kitchen_knife'],
};

export class Admin {
  constructor(game) {
    this.game = game;
    $('btn-admin').addEventListener('click', () => { game.controls.closePanels(); this.open(); });
    $('btn-close-admin').addEventListener('click', () => this.close());
  }

  open() {
    $('admin').classList.remove('hidden');
    this.game.controls.paused = true;
    this.render();
  }
  close() { $('admin').classList.add('hidden'); this.game.controls.paused = false; }

  render() {
    const g = this.game, a = g.admin, p = g.player, w = g.world;
    const nearest = w.settlements.reduce((best, s) => { const d = Math.hypot(s.x - p.x, s.z - p.y); return !best || d < best.d ? { s, d } : best; }, null);
    const toggle = (key, label) => `<button class="tog ${a[key] ? 'on' : ''}" data-tog="${key}">${label}</button>`;
    $('admin-body').innerHTML = `
      <p class="hint">Position ${p.x.toFixed(0)}, ${p.y.toFixed(0)} · ${nearest ? `${Math.round(nearest.d)} m from ${nearest.s.name}` : ''} · ${g.env.clockLabel()} · ${g.env.state} · loot zone: ${ZONES[zoneOf(p.x, p.y)].name} (${ZONES[zoneOf(p.x, p.y)].desc}) · areas loaded ${w.pages.size}</p>
      <h3>Player</h3>
      <div class="admin-row">${toggle('god', 'God mode')}${toggle('infAmmo', 'Infinite ammo')}${toggle('invisible', 'Invisible to AI')}${toggle('hitboxes', 'Show hitboxes')}
        <button class="tog ${a.speed > 1 ? 'on' : ''}" data-act="speed">Speed ×${a.speed}</button>
        <button data-act="heal">Heal &amp; feed</button><button data-act="kill">Kill nearby</button></div>
      <h3>Vehicles</h3>
      <div class="admin-row"><button data-act="gyro">Spawn gyrocopter</button><button data-act="mapcompass">Give map &amp; compass</button></div>
      <h3>Teleport</h3>
      <div class="admin-row">${w.settlements.map((s, i) => `<button data-tp="${i}">${s.name}</button>`).join('')}<button data-act="coast">Random coast</button></div>
      <h3>Time &amp; weather</h3>
      <div class="admin-row">${[['Dawn', 6.5], ['Noon', 12], ['Dusk', 19.5], ['Midnight', 0]].map(([n, h]) => `<button data-time="${h}">${n}</button>`).join('')}</div>
      <div class="admin-row">${['clear', 'cloudy', 'overcast', 'fog', 'drizzle', 'rain', 'storm'].map((n) => `<button data-wx="${n}">${n}</button>`).join('')}</div>
      <h3>Spawn AI (in front of you)</h3>
      <div class="admin-row">${['zombie', 'soldier', 'bandit', 'survivor'].map((n) => `<button data-ai="${n}">${n}</button>`).join('')}</div>
      <h3>Kits</h3>
      <div class="admin-row">${Object.keys(KITS).map((n) => `<button data-kit="${n}">${n}</button>`).join('')}</div>
      <h3>Items</h3>
      <input id="admin-search" placeholder="Search items..." autocomplete="off">
      <div id="admin-items" class="admin-row"></div>`;
    const list = () => {
      const q = ($('admin-search').value || '').toLowerCase();
      $('admin-items').innerHTML = Object.values(ITEMS).filter((d) => !q || d.name.toLowerCase().includes(q)).slice(0, 60).map((d) => `<button data-item="${d.id}">${d.name}</button>`).join('');
    };
    list();
    $('admin-search').addEventListener('input', list);
    $('admin-body').onclick = (e) => this.click(e.target.closest('button'));
  }

  give(id) {
    if (!ITEMS[id]) return;
    const it = makeLoot(id);
    it.cond = 100;
    if (it.def.mag) it.qty = it.def.mag.capacity;
    if (it.def.ammo) it.qty = it.def.stack;
    if (it.def.liquid) { it.qty = it.def.liquid.capacity; it.contents = it.def.liquid.contents; }
    const inv = this.game.inv;
    if (!inv.eq.mergeStack(it) && !inv.eq.autoStore(it)) inv.dropAt(it, this.game.player.x, this.game.player.y);
    inv.changed();
  }

  click(b) {
    if (!b) return;
    const g = this.game, a = g.admin, p = g.player, d = b.dataset;
    if (d.tog) a[d.tog] = !a[d.tog];
    else if (d.act === 'speed') a.speed = a.speed === 1 ? 2 : a.speed === 2 ? 4 : 1;
    else if (d.act === 'gyro') { this.close(); g.spawnGyro(); return; }
    else if (d.act === 'mapcompass') { this.give('map'); this.give('compass'); g.controls.toast('Added a map and a compass'); }
    else if (d.act === 'heal') Object.assign(g.survival, { health: 100, energy: 100, water: 100, heat: 0, bleed: 0, wet: 0 });
    else if (d.act === 'kill') {
      for (const z of g.infected.list) if (!z.dead && Math.hypot(z.x - p.x, z.y - p.y) < 80) z.damage(999, 'head', p.x, p.y);
      for (const n of g.people.list) if (!n.dead && Math.hypot(n.x - p.x, n.y - p.y) < 80) n.damage(999, 'head', p.x, p.y, false);
    } else if (d.act === 'coast') { const [x, z] = g.world.spawnPoints[Math.floor(Math.random() * g.world.spawnPoints.length)]; g.teleport(x, z); }
    else if (d.tp !== undefined) { const s = g.world.settlements[+d.tp]; g.teleport(s.x + 4, s.z + 8); }
    else if (d.time !== undefined) {
      const h = +d.time;
      const day = Math.floor(g.env.time / 10800) * 10800;
      g.env.time = day + (h >= 6 && h < 20 ? (h - 6) / 14 * 7200 : 7200 + ((h - 20 + 24) % 24) / 10 * 3600);
    } else if (d.wx) g.env.setWeather(d.wx);
    else if (d.ai) {
      const x = p.x + Math.cos(p.angle) * 8, z = p.y + Math.sin(p.angle) * 8;
      if (d.ai === 'zombie') g.infected.spawnAt(x, z); else g.people.spawnAt(d.ai, x, z);
    } else if (d.kit) for (const id of KITS[d.kit]) this.give(id);
    else if (d.item) { this.give(d.item); g.controls.toast(`Added ${ITEMS[d.item].name}`); }
    this.render();
  }
}

export { clockAt };
