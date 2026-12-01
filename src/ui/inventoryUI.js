// The inventory screen: vicinity (ground), gear slots + stats, and the grids
// of every worn container. Tap an item for actions, or drag it to move it.

import { SLOT_LABEL, conditionLevel } from '../items/defs.js';
import { iconURL } from '../items/icons.js';
import { Cargo, Equipment } from '../items/inventory.js';
import { rounds } from '../game/guns.js';
import { SVG } from './icons.js';
import { heatState, hungerState, thirstState, healthState } from '../game/survival.js';

const $ = (id) => document.getElementById(id);
const SLOT_ORDER = [['head', 'torso', 'vest'], ['gloves', 'legs', 'back'], ['feet', 'shoulder', 'hands']];
const VIC_W = 6;

function fmtTime(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export class InventoryUI {
  constructor(scene) {
    this.scene = scene;
    this.inv = scene.inv;
    this.root = $('inventory');
    this.selected = null;
    this.drag = null;
    this.open = false;
    this.inv.onChange = () => { if (this.open) this.render(); };
    $('btn-close-inventory').addEventListener('click', () => this.hide());
    $('inv-detail-close').addEventListener('click', () => this.select(null));
    window.addEventListener('resize', () => { if (this.open) this.render(); });
    this.root.addEventListener('pointermove', (e) => this.onDragMove(e));
    this.root.addEventListener('pointerup', (e) => this.onDragEnd(e));
    this.root.addEventListener('pointercancel', () => this.cancelDrag());
  }

  show() {
    this.open = true;
    this.root.classList.remove('hidden');
    this.select(null);
    this.render();
    clearInterval(this._t);
    this._t = setInterval(() => { if (this.open && !this.drag) this.renderStats(); }, 1000);
  }
  hide() {
    this.open = false;
    this.root.classList.add('hidden');
    clearInterval(this._t);
    this.cancelDrag();
    this.scene.controls.closePanels();
  }

  cellSize() {
    const w = window.innerWidth, h = window.innerHeight;
    // fit vicinity (6) + largest backpack (7) + the gear column
    const c = Math.floor((w - 300 - 80) / (VIC_W + 7));
    return Math.max(20, Math.min(32, c, Math.floor(h / 11)));
  }

  render() {
    this.cell = this.cellSize();
    this.root.style.setProperty('--cell', `${this.cell}px`);
    this.renderVicinity();
    this.renderSlots();
    this.renderCargo();
    this.renderStats();
    if (this.selected && !this.stillExists(this.selected)) this.select(null);
    else if (this.selected) this.renderDetail();
  }

  stillExists(item) { return this.inv.isOnGround(item) || !!this.inv.eq.locate(item); }

  // --- Item element -------------------------------------------------------
  itemEl(item, x, y) {
    const el = document.createElement('div');
    el.className = 'inv-item';
    if (item === this.selected) el.classList.add('sel');
    el.style.left = `${x * this.cell}px`; el.style.top = `${y * this.cell}px`;
    el.style.width = `${item.w * this.cell}px`; el.style.height = `${item.h * this.cell}px`;
    el.innerHTML = `<img src="${iconURL(item.def)}" draggable="false">`;
    this.decorate(el, item);
    this.bindItem(el, item);
    return el;
  }

  decorate(el, item) {
    const lvl = conditionLevel(item.cond);
    if (lvl.key !== 'pristine' && !item.def.food && !['medical', 'ammo', 'magazine'].includes(item.def.cat)) {
      const b = document.createElement('i'); b.className = 'cond'; b.style.background = lvl.color; el.appendChild(b);
    }
    if (lvl.key === 'ruined') el.classList.add('ruined');
    let q = null;
    if (item.def.stack && item.qty > 1) q = `${item.qty}`;
    else if (item.def.liquid) q = item.qty > 0 ? `${Math.round(item.qty / item.def.liquid.capacity * 100)}%` : 'empty';
    else if (item.def.kit) q = `${item.qty}×`;
    else if (item.def.mag) q = `${item.qty}`;
    else if (item.def.gun) q = item.def.gun.internal || item.mag ? `${rounds(item)}` : null;
    if (q) { const s = document.createElement('b'); s.className = 'qty'; s.textContent = q; el.appendChild(s); }
  }

  bindItem(el, item) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = el.getBoundingClientRect();
      this.drag = { item, el, startX: e.clientX, startY: e.clientY, offX: e.clientX - r.left, offY: e.clientY - r.top, active: false, pid: e.pointerId };
      try { this.root.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
  }

  // --- Vicinity -------------------------------------------------------------
  renderVicinity() {
    const host = $('inv-vicinity');
    host.innerHTML = '';
    const items = this.inv.vicinity().map((e) => e.item).sort((a, b) => b.h - a.h || b.w - a.w);
    // Pack into a virtual grid that grows as needed
    const grid = new Cargo(VIC_W, 64);
    let maxY = 0;
    for (const it of items) {
      const s = grid.findSpot(it);
      if (!s) continue;
      grid.add(it, s.x, s.y);
      maxY = Math.max(maxY, s.y + it.h);
    }
    const g = document.createElement('div');
    g.className = 'inv-grid ground';
    g.dataset.target = 'ground';
    const rows = Math.max(maxY + 1, 6);
    g.style.width = `${VIC_W * this.cell}px`; g.style.height = `${rows * this.cell}px`;
    for (const e of grid.items) g.appendChild(this.itemEl(e.item, e.x, e.y));
    host.appendChild(g);
    const src = this.inv.nearWater();
    if (src) {
      const b = document.createElement('button');
      b.className = 'inv-water';
      b.textContent = `Drink from ${src}`;
      b.addEventListener('click', () => this.inv.drinkFromSource());
      host.appendChild(b);
    }
    if (!items.length && !src) {
      const p = document.createElement('p'); p.className = 'inv-empty'; p.textContent = 'Nothing nearby. Walk up to loot to see it here.'; host.appendChild(p);
    }
  }

  // --- Gear slots -------------------------------------------------------
  renderSlots() {
    const host = $('inv-slots');
    host.innerHTML = '';
    for (const row of SLOT_ORDER) for (const slot of row) {
      const it = this.inv.eq.slots[slot];
      const box = document.createElement('div');
      box.className = 'inv-slot';
      box.dataset.target = 'slot'; box.dataset.slot = slot;
      box.innerHTML = `<label>${SLOT_LABEL[slot]}</label>`;
      if (it) {
        const el = document.createElement('div');
        el.className = 'inv-item in-slot';
        if (it === this.selected) el.classList.add('sel');
        el.innerHTML = `<img src="${iconURL(it.def)}" draggable="false">`;
        this.decorate(el, it);
        this.bindItem(el, it);
        box.appendChild(el);
      }
      host.appendChild(box);
    }
  }

  // --- Worn containers ------------------------------------------------------
  renderCargo() {
    const host = $('inv-cargo');
    host.innerHTML = '';
    const owners = this.inv.eq.containers();
    if (!owners.length) {
      host.innerHTML = '<p class="inv-empty">You have no pockets. Wear clothing or a backpack to carry things.</p>';
    }
    for (const owner of owners) {
      const sec = document.createElement('div');
      sec.className = 'inv-sec';
      const cap = owner.cargo.w * owner.cargo.h;
      const used = owner.cargo.items.reduce((a, e) => a + e.item.w * e.item.h, 0);
      sec.innerHTML = `<h4>${owner.name} <span>${used}/${cap}</span></h4>`;
      const g = document.createElement('div');
      g.className = 'inv-grid';
      g.dataset.target = 'cargo'; g.dataset.owner = owner.uid;
      g.style.width = `${owner.cargo.w * this.cell}px`; g.style.height = `${owner.cargo.h * this.cell}px`;
      for (const e of owner.cargo.items) g.appendChild(this.itemEl(e.item, e.x, e.y));
      sec.appendChild(g);
      host.appendChild(sec);
    }
    const hands = this.inv.eq.slots.hands;
    $('inv-weight').textContent = `${(this.inv.eq.weight() / 1000).toFixed(1)} kg${hands ? ` · In hands: ${hands.name}` : ''}`;
  }

  // --- Stats --------------------------------------------------------------
  renderStats() {
    const sv = this.scene.survival;
    const hs = heatState(sv.heat);
    const heatPct = Math.max(0, Math.min(100, (sv.heat + 1) * 50));
    const bar = (k, icon, pct, label, cls = '') => `
      <div class="stat-row ${cls}"><span class="ico">${icon}</span>
        <div class="bar"><i style="width:${pct}%"></i></div><em>${label}</em></div>`;
    $('inv-stats').innerHTML =
      bar('health', SVG.health, sv.health, healthState(sv.health), sv.health < 25 ? 'bad' : '') +
      bar('hunger', SVG.hunger, sv.energy, hungerState(sv.energy), sv.energy < 35 ? 'bad' : '') +
      bar('thirst', SVG.thirst, sv.water, thirstState(sv.water), sv.water < 35 ? 'bad' : '') +
      bar('heat', sv.heat < -0.12 ? SVG.cold : SVG.heat, heatPct, hs.label, sv.heat < -0.3 ? 'cold' : sv.heat > 0.55 ? 'hot' : 'heat') +
      `<div class="survived">${this.scene.env ? `${this.scene.env.clockLabel()} · ${Math.round(this.scene.env.airTemp())}°C · ` : ''}${sv.wet >= 0.15 ? (sv.wet < 0.6 ? 'Damp · ' : 'Soaked · ') : ''}Survived ${fmtTime(sv.alive)}</div>`;
  }

  // --- Detail / actions -------------------------------------------------------
  select(item) {
    this.selected = item;
    $('inv-detail').classList.toggle('hidden', !item);
    if (item) this.renderDetail();
    // refresh highlight
    this.root.querySelectorAll('.inv-item.sel').forEach((e) => e.classList.remove('sel'));
    if (this.open && item) { this.renderSlots(); this.renderCargo(); this.renderVicinity(); }
  }

  renderDetail() {
    const it = this.selected;
    const d = it.def;
    const lvl = conditionLevel(it.cond);
    const lines = [];
    if (!d.food && !['medical', 'ammo', 'magazine'].includes(d.cat)) lines.push(`<span style="color:${lvl.color}">${lvl.label}</span>`);
    if (d.insulation) lines.push(`Warmth ${Math.round(d.insulation * 100)}`);
    if (d.cargo) lines.push(`Storage ${d.cargo[0]}×${d.cargo[1]}`);
    if (d.food) lines.push(`Food +${d.food.energy}${d.food.water ? `, Water ${d.food.water > 0 ? '+' : ''}${d.food.water}` : ''}`);
    if (d.liquid) lines.push(`${it.qty} / ${d.liquid.capacity} ml${it.contents ? ` of ${it.contents}` : ''}`);
    if (d.kit) lines.push(`${it.qty} use${it.qty === 1 ? '' : 's'} left`);
    if (d.stack) lines.push(`${it.qty} / ${d.stack}`);
    if (d.gun) {
      lines.push(d.gun.internal ? `${it.loaded} / ${d.gun.internal} rounds` : it.mag ? `${it.mag.name}: ${it.mag.qty} / ${it.mag.def.mag.capacity}` : 'No magazine');
      const atts = Object.values(it.att).filter(Boolean).map((a) => a.name);
      if (atts.length) lines.push(atts.join(', '));
      lines.push(d.gun.caliber);
    }
    if (d.mag) lines.push(`${it.qty} / ${d.mag.capacity} rounds of ${d.mag.caliber}`);
    if (d.att) lines.push(d.att.zoom ? `${d.att.zoom}${d.att.zoomMax ? `-${d.att.zoomMax}` : ''}x` : d.att.slot);
    $('inv-detail-body').innerHTML = `
      <div class="det-icon" style="aspect-ratio:${it.w}/${it.h}"><img src="${iconURL(d)}"></div>
      <div class="det-text"><h3>${d.name}</h3><p class="det-meta">${lines.join(' · ')}</p><p class="det-desc">${d.desc || ''}</p></div>`;
    const btns = $('inv-detail-actions');
    btns.innerHTML = '';
    for (const a of this.inv.actions(it)) {
      const b = document.createElement('button');
      b.textContent = a.label;
      if (a.main) b.classList.add('main');
      if (a.disabled) b.disabled = true;
      else b.addEventListener('click', () => { a.fn(); if (!this.stillExists(it)) this.select(null); else this.render(); });
      btns.appendChild(b);
    }
  }

  // --- Drag and drop ------------------------------------------------------
  onDragMove(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8) return;
      d.active = true;
      const g = document.createElement('div');
      g.className = 'inv-ghost';
      g.style.width = `${d.item.w * this.cell}px`; g.style.height = `${d.item.h * this.cell}px`;
      g.innerHTML = `<img src="${iconURL(d.item.def)}">`;
      // grab from the item's centre if dragged out of a slot
      if (d.el.classList.contains('in-slot')) { d.offX = d.item.w * this.cell / 2; d.offY = d.item.h * this.cell / 2; }
      document.body.appendChild(g);
      d.ghost = g;
      d.el.classList.add('dragging');
    }
    d.ghost.style.left = `${e.clientX - d.offX}px`;
    d.ghost.style.top = `${e.clientY - d.offY}px`;
    const t = this.dropTarget(e);
    d.ghost.classList.toggle('ok', !!t && t.ok);
    d.ghost.classList.toggle('bad', !!t && !t.ok);
  }

  dropTarget(e) {
    const d = this.drag;
    d.ghost.style.display = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    d.ghost.style.display = '';
    if (!under) return null;
    const slotEl = under.closest('[data-target="slot"]');
    if (slotEl) {
      const slot = slotEl.dataset.slot;
      const ok = Equipment.fits(d.item, slot);
      return { kind: 'slot', slot, ok };
    }
    const gridEl = under.closest('.inv-grid');
    if (gridEl) {
      if (gridEl.dataset.target === 'ground') return { kind: 'ground', ok: true };
      const owner = this.inv.eq.containers().find((o) => String(o.uid) === gridEl.dataset.owner);
      if (!owner) return null;
      const r = gridEl.getBoundingClientRect();
      const x = Math.round((e.clientX - d.offX - r.left) / this.cell);
      const y = Math.round((e.clientY - d.offY - r.top) / this.cell);
      const ok = owner !== d.item && !(d.item.cargo && d.item.cargo.items.length) && owner.cargo.fits(d.item, x, y, d.item);
      return { kind: 'cargo', owner, x, y, ok };
    }
    if (under.closest('#inv-vic-col')) return { kind: 'ground', ok: true };
    return null;
  }

  onDragEnd(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    if (!d.active) { this.drag = null; this.select(this.selected === d.item ? null : d.item); return; }
    const t = this.dropTarget(e);
    this.cancelDrag();
    if (!t || !t.ok) return;
    const item = d.item;
    if (t.kind === 'ground') { if (!this.inv.isOnGround(item)) this.inv.drop(item); }
    else if (t.kind === 'slot') this.inv.equip(item, t.slot);
    else if (t.kind === 'cargo') {
      if (!this.inv.place(item, t.owner, t.x, t.y)) this.scene.controls.toast("Doesn't fit there");
    }
    this.render();
  }

  cancelDrag() {
    const d = this.drag;
    if (d) { if (d.ghost) d.ghost.remove(); if (d.el) d.el.classList.remove('dragging'); }
    this.drag = null;
  }
}
