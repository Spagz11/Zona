// Health, hunger, thirst and body temperature.

export const AMBIENT = { outdoorC: 7, indoorC: 13 }; // late-autumn weather until Stage 4 adds real weather

const HEAT_STATES = [
  { max: -0.6, key: 'freezing', label: 'Freezing' },
  { max: -0.3, key: 'cold', label: 'Cold' },
  { max: -0.12, key: 'cool', label: 'Chilly' },
  { max: 0.28, key: 'normal', label: 'Comfortable' },
  { max: 0.55, key: 'warm', label: 'Warm' },
  { max: 99, key: 'hot', label: 'Overheating' },
];
export function heatState(h) { return HEAT_STATES.find((s) => h <= s.max); }

export function hungerState(e) { return e < 12 ? 'Starving' : e < 35 ? 'Hungry' : e > 85 ? 'Full' : 'Fed'; }
export function thirstState(w) { return w < 12 ? 'Dehydrated' : w < 35 ? 'Thirsty' : w > 85 ? 'Hydrated' : 'Not thirsty'; }
export function healthState(h) { return h < 25 ? 'Badly hurt' : h < 50 ? 'Hurt' : h < 85 ? 'Bruised' : 'Healthy'; }

export class Survival {
  constructor(saved) {
    this.health = saved?.health ?? 100;
    this.energy = saved?.energy ?? 70;
    this.water = saved?.water ?? 65;
    this.heat = saved?.heat ?? 0;
    this.regen = saved?.regen ?? 0;     // seconds of boosted healing left
    this.bleed = saved?.bleed ?? 0;     // number of open wounds
    this.wet = saved?.wet ?? 0;         // 0 dry .. 1 soaked
    this.alive = saved?.alive ?? 0;     // seconds survived this life
    this.lastHit = null;
    this._prev = this.snapshot();
    this._dmgAcc = 0; this._healAcc = 0;
  }

  snapshot() {
    return { hunger: hungerState(this.energy), thirst: thirstState(this.water), heat: heatState(this.heat).key, health: healthState(this.health), bleed: this.bleed > 0 ? 'Bleeding' : 'Not bleeding', wet: this.wet < 0.15 ? 'Dry' : this.wet < 0.6 ? 'Damp' : 'Soaked' };
  }

  // Returns a list of notable changes for the HUD
  update(dt, { moving, running, indoors, insulation, airC = AMBIENT.outdoorC, rain = 0, waterproof = 0 }) {
    this.alive += dt;
    const act = running ? 2.5 : moving ? 1.3 : 1;
    const hot = this.heat > 0.55;
    this.water -= dt * (100 / (45 * 60)) * act * (hot ? 1.5 : 1);
    this.energy -= dt * (100 / (75 * 60)) * act;

    // Temperature drifts toward a target set by weather, clothes and effort
    // Rain soaks you through unless your clothes keep it out; you dry off slowly
    if (!indoors && rain > 0.05) this.wet = Math.min(1, this.wet + rain * dt / 150 * (1 - waterproof));
    else this.wet = Math.max(0, this.wet - dt / (indoors ? 500 : 1200) * (running ? 1.5 : 1));
    const ambient = indoors ? Math.max(airC + 6, 11) : airC;
    const target = (ambient - 18) / 20 + insulation * 0.55 * (1 - this.wet * 0.6) + (running ? 0.35 : moving ? 0.1 : 0) - this.wet * 0.25;
    this.heat += (target - this.heat) * Math.min(1, dt * 0.006 * (target > this.heat ? 1.4 : 1));

    let dmg = 0, heal = 0;
    if (this.energy <= 0) { this.energy = 0; dmg += 0.25 * dt; this.lastHit = 'starvation'; }
    if (this.water <= 0) { this.water = 0; dmg += 0.35 * dt; this.lastHit = 'dehydration'; }
    if (this.heat < -0.6) { dmg += 0.15 * dt; this.lastHit = 'hypothermia'; }
    if (this.bleed > 0) { dmg += 0.22 * this.bleed * dt; this.lastHit = 'bleeding'; }
    if (this.energy > 40 && this.water > 40 && this.heat > -0.3 && this.health < 100 && !this.bleed) heal += 0.04 * dt * (this.regen > 0 ? 3 : 1);
    if (this.regen > 0) this.regen -= dt;
    this.health = Math.max(0, Math.min(100, this.health - dmg + heal));
    this.energy = Math.min(100, this.energy);
    this.water = Math.min(100, this.water);

    const events = [];
    this._dmgAcc += dmg; this._healAcc += heal;
    if (this._dmgAcc >= 1) { events.push({ stat: 'health', dir: -1 }); this._dmgAcc = 0; }
    if (this._healAcc >= 5) { events.push({ stat: 'health', dir: 1 }); this._healAcc = 0; }
    const now = this.snapshot();
    for (const k of ['hunger', 'thirst', 'heat', 'health', 'bleed', 'wet']) if (now[k] !== this._prev[k]) events.push({ stat: k, changed: true });
    this._prev = now;
    return events;
  }

  get dead() { return this.health <= 0; }

  toJSON() { return { health: this.health, energy: this.energy, water: this.water, heat: this.heat, regen: this.regen, alive: this.alive, bleed: this.bleed, wet: this.wet }; }
}
