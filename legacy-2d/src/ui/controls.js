// Touch controls and on-screen UI (joystick, buttons, settings, toasts).
// Everything here is plain HTML on top of the game canvas.

const STORE_KEY = 'zona.settings.v1';
const DEFAULTS = { controls: 'joystick', zoom: 'normal', fps: 'off' };

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
  } catch { return { ...DEFAULTS }; }
}
function saveSettings(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* ignore */ } }

const $ = (id) => document.getElementById(id);

export class Controls {
  constructor(onChange) {
    this.settings = loadSettings();
    this.onChange = onChange;
    this.move = { x: 0, y: 0 };   // joystick vector, length 0..1
    this.runToggle = false;       // tap-mode run button
    this.paused = false;
    this.interactHandler = null;
    this.inventoryOpen = false;

    this.setupJoystick();
    this.setupButtons();
    this.setupSettings();
    this.applySettings();
  }

  get mode() { return this.settings.controls; }

  // --- Joystick -----------------------------------------------------------
  setupJoystick() {
    const area = $('joystick'), base = $('joy-base'), thumb = $('joy-thumb');
    let pid = null, cx = 0, cy = 0;
    const R = 52;
    const homeLeft = base.style.left, homeBottom = base.style.bottom;
    const setThumb = (dx, dy) => { thumb.style.transform = `translate(${dx}px, ${dy}px)`; };
    const end = () => {
      pid = null; this.move.x = 0; this.move.y = 0; setThumb(0, 0);
      base.style.left = homeLeft; base.style.bottom = homeBottom; base.style.top = '';
    };
    area.addEventListener('pointerdown', (e) => {
      if (pid !== null) return;
      pid = e.pointerId;
      area.setPointerCapture(pid);
      // The joystick re-centres wherever your thumb lands in the left zone
      const rect = area.getBoundingClientRect();
      const bx = e.clientX - rect.left - 64, by = e.clientY - rect.top - 64;
      base.style.left = `${bx}px`; base.style.top = `${by}px`; base.style.bottom = 'auto';
      cx = e.clientX; cy = e.clientY;
      setThumb(0, 0);
      e.preventDefault();
    });
    area.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      setThumb(dx, dy);
      const m = Math.min(1, d / R);
      const dead = 0.12;
      const k = m < dead ? 0 : (m - dead) / (1 - dead);
      this.move.x = d > 0 ? (dx / Math.hypot(dx, dy)) * k : 0;
      this.move.y = d > 0 ? (dy / Math.hypot(dx, dy)) * k : 0;
      e.preventDefault();
    });
    area.addEventListener('pointerup', (e) => { if (e.pointerId === pid) end(); });
    area.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) end(); });
  }

  // --- Buttons ------------------------------------------------------------
  setupButtons() {
    const tap = (el, fn) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    tap($('btn-interact'), () => { if (this.interactHandler) this.interactHandler(); });
    tap($('btn-run'), () => { this.runToggle = !this.runToggle; $('btn-run').classList.toggle('on', this.runToggle); });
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
    const btn = $('btn-interact');
    btn.classList.toggle('disabled', !label);
    $('interact-label').textContent = label || '';
  }

  // --- Settings -----------------------------------------------------------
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
    $('joystick').classList.toggle('hidden', s.controls !== 'joystick');
    $('btn-run').classList.toggle('hidden', s.controls !== 'tap');
    $('fps').classList.toggle('hidden', s.fps !== 'on');
    $('controls-hint').textContent = s.controls === 'joystick'
      ? 'Joystick: touch anywhere on the left side and drag. Push a little to walk, all the way to run. The hand button opens doors and searches nearby loot. The backpack opens your inventory.'
      : 'Tap to move: tap where you want to go and your survivor will find a way there, opening doors on the way. Toggle RUN to run. Tap a door next to you to open or close it, or tap loot next to you to search it.';
    this.move.x = this.move.y = 0;
    if (this.onChange) this.onChange(s);
  }

  // --- Toast ----------------------------------------------------------------
  toast(msg, ms = 1800) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  setFps(v) { const el = $('fps'); if (!el.classList.contains('hidden')) el.textContent = `${v} fps`; }
}
