// First-person touch controls: move joystick on the left, drag anywhere on
// the right to look around, action buttons on the right. Settings panel.

const STORE_KEY = 'zona.settings.v2';
const DEFAULTS = { sens: 'med', invert: 'off', fov: '75', quality: 'med', fps: 'off', volume: 'med' };

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
  } catch { return { ...DEFAULTS }; }
}
function saveSettings(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* ignore */ } }

const $ = (id) => document.getElementById(id);

export class Controls {
  constructor() {
    this.settings = loadSettings();
    this.move = { x: 0, y: 0 };   // joystick, length 0..1
    this.look = { dx: 0, dy: 0 }; // accumulated look drag (pixels) since last frame
    this.paused = false;
    this.simPaused = false;
    this.crouch = false;
    this.jumpPressed = false;
    this.setupJoystick();
    this.setupLook();
    this.setupButtons();
    this.setupSettings();
    this.applySettings();
  }

  get sensitivity() { return { low: 0.0026, med: 0.0042, high: 0.0065 }[this.settings.sens] || 0.0042; }

  setupJoystick() {
    const area = $('joystick'), base = $('joy-base'), thumb = $('joy-thumb');
    let pid = null, cx = 0, cy = 0;
    const R = 52;
    const setThumb = (dx, dy) => { thumb.style.transform = `translate(${dx}px, ${dy}px)`; };
    const end = () => {
      pid = null; this.move.x = 0; this.move.y = 0; this.run = false; base.classList.remove('run'); setThumb(0, 0);
      base.style.left = ''; base.style.top = ''; base.style.bottom = '';
    };
    area.addEventListener('pointerdown', (e) => {
      if (pid !== null || this.paused) return;
      pid = e.pointerId;
      area.setPointerCapture(pid);
      const rect = area.getBoundingClientRect();
      base.style.left = `${e.clientX - rect.left - 64}px`; base.style.top = `${e.clientY - rect.top - 64}px`; base.style.bottom = 'auto';
      cx = e.clientX; cy = e.clientY;
      setThumb(0, 0);
      e.preventDefault();
    });
    area.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const rx = e.clientX - cx, ry = e.clientY - cy;
      const d = Math.hypot(rx, ry);
      const ux = d > 0 ? rx / d : 0, uy = d > 0 ? ry / d : 0;   // direction, before clamping
      const m = Math.min(1, d / R);
      setThumb(ux * m * R, uy * m * R);
      // zones: dead (<12%), walk (12-78%, speed grows with distance), run (beyond 78%)
      const k = m < 0.12 ? 0 : Math.min(1, (m - 0.12) / (0.78 - 0.12));
      this.move.x = ux * k; this.move.y = uy * k;
      this.run = m >= 0.78;
      base.classList.toggle('run', this.run);
      e.preventDefault();
    });
    area.addEventListener('pointerup', (e) => { if (e.pointerId === pid) end(); });
    area.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) end(); });
  }

  setupLook() {
    const area = $('lookpad');
    const ptrs = new Map();
    area.addEventListener('pointerdown', (e) => {
      if (this.paused) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      area.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    area.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      this.look.dx += e.clientX - p.x;
      this.look.dy += e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      e.preventDefault();
    });
    const end = (e) => ptrs.delete(e.pointerId);
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
  }

  setupButtons() {
    const tap = (el, fn) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    tap($('btn-interact'), () => { if (this.interactHandler) this.interactHandler(); });
    tap($('btn-jump'), () => { this.jumpPressed = true; });
    // Fire: hold to keep firing; dragging on the button also aims (look)
    const fire = $('btn-fire');
    let firePid = null, fx = 0, fy = 0;
    fire.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (this.paused) return;
      firePid = e.pointerId; fx = e.clientX; fy = e.clientY;
      fire.setPointerCapture(firePid);
      if (this.fireDown) this.fireDown();
    });
    fire.addEventListener('pointermove', (e) => {
      if (e.pointerId !== firePid) return;
      this.look.dx += e.clientX - fx; this.look.dy += e.clientY - fy;
      fx = e.clientX; fy = e.clientY;
    });
    const fireEnd = (e) => { if (e.pointerId === firePid) { firePid = null; if (this.fireUp) this.fireUp(); } };
    fire.addEventListener('pointerup', fireEnd);
    fire.addEventListener('pointercancel', fireEnd);
    tap($('btn-aim'), () => { if (this.aimHandler) this.aimHandler(); });
    tap($('btn-reload'), () => { if (this.reloadHandler) this.reloadHandler(); });
    tap($('btn-swap'), () => { if (this.swapHandler) this.swapHandler(); });
    tap($('btn-zoom'), () => { if (this.zoomHandler) this.zoomHandler(); });
    tap($('btn-light'), () => { if (this.lightHandler) this.lightHandler(); });
    tap($('btn-crouch'), () => { this.crouch = !this.crouch; $('btn-crouch').classList.toggle('on', this.crouch); });
    tap($('btn-inventory'), () => { if (this.inventoryHandler) this.inventoryHandler(); });
    tap($('btn-settings'), () => this.openPanel('settings'));
    $('btn-close-settings').addEventListener('click', () => this.closePanels());
    $('btn-new-life').addEventListener('click', () => {
      if (confirm('Abandon this survivor and start over as someone new?')) { this.closePanels(); if (this.newLifeHandler) this.newLifeHandler(); }
    });
  }

  openPanel(id) {
    this.closePanels();
    $(id).classList.remove('hidden');
    this.paused = true;
    this.simPaused = id === 'settings';
    this.move.x = this.move.y = 0;
  }
  closePanels() {
    $('settings').classList.add('hidden');
    $('inventory').classList.add('hidden');
    this.paused = false;
    this.simPaused = false;
  }

  setInteract(label) {
    $('btn-interact').classList.toggle('disabled', !label);
    $('interact-label').textContent = label || '';
  }

  setupSettings() {
    document.querySelectorAll('.seg').forEach((seg) => {
      const key = seg.dataset.setting;
      seg.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => {
          this.settings[key] = b.dataset.value;
          saveSettings(this.settings);
          this.applySettings();
        });
      });
    });
  }

  applySettings() {
    const s = this.settings;
    document.querySelectorAll('.seg').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', s[seg.dataset.setting] === b.dataset.value));
    });
    $('fps').classList.toggle('hidden', s.fps !== 'on');
    if (this.onChange) this.onChange(s);
  }

  toast(msg, ms = 1800) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  setFps(v) { const el = $('fps'); if (!el.classList.contains('hidden')) el.textContent = `${v} fps`; }
}
