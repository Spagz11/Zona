// Subtle survival notifications. Icons fade in when something changes, then
// fade away. Dangerous states (starving, freezing...) stay faintly visible.

import { SVG } from './icons.js';
import { heatState } from '../game/survival.js';

const MESSAGES = {
  hunger: { Hungry: 'I\'m getting hungry', Starving: 'I\'m starving', Fed: 'No longer hungry', Full: 'I\'m full' },
  thirst: { Thirsty: 'I\'m thirsty', Dehydrated: 'I\'m dehydrated', 'Not thirsty': 'Thirst quenched', Hydrated: 'Fully hydrated' },
  heat: { freezing: 'I\'m freezing', cold: 'I\'m cold', cool: 'I\'m getting chilly', normal: 'I feel comfortable', warm: 'I\'m warm', hot: 'I\'m overheating' },
  health: { 'Badly hurt': 'I\'m badly hurt', Hurt: 'I\'m hurt', Bruised: 'I\'m feeling a bit better', Healthy: 'I feel healthy' },
  wet: { Dry: 'I\'m dry again', Damp: 'I\'m getting wet', Soaked: 'I\'m soaked through' },
  bleed: { Bleeding: 'I\'m bleeding! Bandage it', 'Not bleeding': 'The bleeding has stopped' },
};

export class StatusHUD {
  constructor() {
    this.root = document.getElementById('status');
    this.el = {};
    for (const k of ['health', 'hunger', 'thirst', 'heat', 'bleed', 'wet']) {
      const d = document.createElement('div');
      d.className = 'stat-ico';
      d.innerHTML = `${SVG[k === 'bleed' || k === 'wet' ? 'thirst' : k]}<span></span>`;
      if (k === 'bleed') d.classList.add('blood');
      if (k === 'wet') d.classList.add('rainy');
      this.root.appendChild(d);
      this.el[k] = { d, t: null };
    }
  }

  flash(stat, text, tone) {
    const e = this.el[stat];
    e.d.classList.remove('good', 'bad', 'cold', 'hot');
    if (tone) e.d.classList.add(tone);
    e.d.querySelector('span').textContent = text || '';
    e.d.classList.add('show');
    e.d.classList.remove('pulse'); void e.d.offsetWidth; e.d.classList.add('pulse');
    clearTimeout(e.t);
    e.t = setTimeout(() => e.d.classList.remove('show'), 4500);
  }

  handle(events, sv) {
    for (const ev of events) {
      if (ev.stat === 'health' && ev.dir) { this.flash('health', '', ev.dir < 0 ? 'bad' : 'good'); continue; }
      const snap = sv.snapshot();
      const val = snap[ev.stat];
      const msg = MESSAGES[ev.stat]?.[val];
      let tone = null;
      if (ev.stat === 'heat') { tone = sv.heat < -0.12 ? 'cold' : sv.heat > 0.28 ? 'hot' : 'good'; this.setHeatIcon(sv); }
      else if (ev.stat === 'wet') tone = val === 'Dry' ? 'good' : 'cold';
      else tone = /Starving|Dehydrated|Hungry|Thirsty|hurt|^Bleeding/i.test(val) ? 'bad' : 'good';
      this.flash(ev.stat, msg, tone);
    }
    // Persistent faint reminders for dangerous states
    const crit = {
      health: sv.health < 25, hunger: sv.energy < 12, thirst: sv.water < 12, heat: sv.heat < -0.3 || sv.heat > 0.55, bleed: sv.bleed > 0,
    };
    for (const k of Object.keys(crit)) this.el[k].d.classList.toggle('crit', crit[k]);
  }

  setHeatIcon(sv) {
    const cold = heatState(sv.heat).key === 'cold' || heatState(sv.heat).key === 'freezing';
    const e = this.el.heat.d;
    const span = e.querySelector('span');
    e.innerHTML = (cold ? SVG.cold : SVG.heat);
    e.appendChild(span);
  }
}
