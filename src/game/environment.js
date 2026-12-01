// Time of day and weather. A full day lasts 3 real hours: 2 hours of daylight
// (06:00-20:00) and 1 hour of night (20:00-06:00). Weather drifts between
// clear, cloudy, overcast, fog, drizzle, rain and storms.

import * as THREE from '../../lib/three.module.min.js';
import { shared } from '../render3d/materials.js';
import * as sfx from '../audio/audio.js';

export const CYCLE = 3 * 3600;   // real seconds per in-game day
const DAY = 2 * 3600;

// In-game clock (hours, 0-24) for a time in real seconds
export function clockAt(t) {
  const c = ((t % CYCLE) + CYCLE) % CYCLE;
  return c < DAY ? 6 + (c / DAY) * 14 : (20 + ((c - DAY) / (CYCLE - DAY)) * 10) % 24;
}
export function clockString(t) {
  const h = clockAt(t);
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return `Day ${Math.floor(t / CYCLE) + 1}, ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const WEATHER = {
  clear: { cloud: 0.1, fog: 0.0, rain: 0, wind: 0.25 },
  cloudy: { cloud: 0.5, fog: 0.08, rain: 0, wind: 0.45 },
  overcast: { cloud: 0.85, fog: 0.18, rain: 0, wind: 0.5 },
  fog: { cloud: 0.75, fog: 0.85, rain: 0, wind: 0.1 },
  drizzle: { cloud: 0.9, fog: 0.35, rain: 0.35, wind: 0.4 },
  rain: { cloud: 0.95, fog: 0.3, rain: 0.75, wind: 0.65 },
  storm: { cloud: 1.0, fog: 0.3, rain: 1.0, wind: 1.0 },
};
// What tends to follow what (late autumn: more grey than blue)
const NEXT = {
  clear: { clear: 2, cloudy: 4, fog: 1 },
  cloudy: { clear: 2, cloudy: 2, overcast: 4, fog: 1 },
  overcast: { cloudy: 3, overcast: 2, drizzle: 3, rain: 1, fog: 1 },
  fog: { fog: 1, cloudy: 3, overcast: 2 },
  drizzle: { overcast: 3, drizzle: 1, rain: 3 },
  rain: { drizzle: 3, overcast: 2, storm: 1.5, rain: 1 },
  storm: { rain: 4, overcast: 1 },
};
function pick(t) { const e = Object.entries(t), s = e.reduce((a, [, w]) => a + w, 0); let r = Math.random() * s; for (const [k, w] of e) { r -= w; if (r <= 0) return k; } return e[0][0]; }

const C = (h) => new THREE.Color(h);
const SKY = {
  day: { top: C('#5f7f9c'), hor: C('#a4adb2') },
  grey: { top: C('#737c83'), hor: C('#9a9f99') },
  dusk: { top: C('#4a5470'), hor: C('#c88a5a') },
  night: { top: C('#05070c'), hor: C('#10141c') },
};

export class Environment {
  constructor(game, saved) {
    this.game = game;
    this.time = saved?.time ?? 60 * 60 * 0.15;  // start mid-morning
    this.state = saved?.weather || 'cloudy';
    this.cur = { ...WEATHER[this.state] };
    this.weatherT = saved?.weatherT ?? 600 + Math.random() * 600;
    this.thunderT = 20;
    this.flash = 0;
    const scene = game.scene;

    // Sky dome with a shader gradient
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
      vertexShader: 'varying float vy; void main(){ vy = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying float vy; void main(){ float t = pow(max(vy, 0.0), 0.55); gl_FragColor = vec4(mix(hor, top, t), 1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(420, 16, 12), this.skyMat);
    this.sky.renderOrder = -2;
    scene.add(this.sky);

    // Stars
    const sp = [];
    for (let i = 0; i < 900; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
      const y = Math.abs(u) * 0.9 + 0.08, r = Math.sqrt(1 - y * y);
      sp.push(Math.cos(a) * r * 400, y * 400, Math.sin(a) * r * 400);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.renderOrder = -1;
    scene.add(this.stars);

    // Moonlight (no shadows)
    this.moon = new THREE.DirectionalLight(0x8090b8, 0);
    this.moon.position.set(0.3, 1, 0.5);
    scene.add(this.moon);

    // Rain: falling streaks around the camera
    const N = 1400;
    this.rainN = N;
    this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * 36; this.drops[i * 3 + 1] = Math.random() * 18; this.drops[i * 3 + 2] = (Math.random() - 0.5) * 36; }
    this.rainPos = new Float32Array(N * 6);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9aa4ae, transparent: true, opacity: 0.45 }));
    this.rain.frustumCulled = false;
    scene.add(this.rain);

    this.update(0);
  }

  get clock() { return clockAt(this.time); }
  clockLabel() { return clockString(this.time); }
  get rainLevel() { return this.cur.rain; }
  get wind() { return this.cur.wind; }

  // 0 = full night, 1 = full day
  daylight() {
    const h = this.clock;
    if (h >= 7.5 && h <= 18.5) return 1;
    if (h > 18.5 && h < 21) return 1 - (h - 18.5) / 2.5;
    if (h > 4.5 && h < 7.5) return (h - 4.5) / 3;
    return 0;
  }

  // Outdoor air temperature in °C
  airTemp() {
    const h = this.clock;
    const daily = Math.cos(((h - 14) / 24) * Math.PI * 2); // warmest at 14:00
    return 5 + daily * 5 - this.cur.rain * 3 - this.cur.wind * 2 - this.cur.cloud * 1;
  }

  update(dt) {
    const g = this.game;
    this.time += dt;

    // Weather changes every 8-20 minutes, blending in over a couple of minutes
    this.weatherT -= dt;
    if (this.weatherT <= 0) { this.state = pick(NEXT[this.state]); this.weatherT = 480 + Math.random() * 720; }
    const target = WEATHER[this.state];
    const k = Math.min(1, dt / 120);
    for (const key of Object.keys(this.cur)) this.cur[key] += (target[key] - this.cur[key]) * k;
    const { cloud, fog, rain, wind } = this.cur;

    // Sun position across the day
    const h = this.clock;
    const dayT = Math.max(0, Math.min(1, (h - 6) / 14));
    const sunA = dayT * Math.PI;
    const elev = Math.sin(sunA) * 0.75 + 0.06;
    this.sunDir = new THREE.Vector3(-Math.cos(sunA) * 0.8, elev, -0.35).normalize();
    const day = this.daylight();
    const dusk = day > 0 && day < 1 ? Math.sin(day * Math.PI) : (h > 6 && h < 8.5) || (h > 17.5 && h < 20) ? 0.5 : 0;

    // Sky colours
    const base = SKY.day.top.clone().lerp(SKY.grey.top, cloud);
    const baseH = SKY.day.hor.clone().lerp(SKY.grey.hor, cloud);
    const top = SKY.night.top.clone().lerp(base, day).lerp(SKY.dusk.top, dusk * 0.5 * (1 - cloud * 0.6));
    const hor = SKY.night.hor.clone().lerp(baseH, day).lerp(SKY.dusk.hor, dusk * 0.6 * (1 - cloud * 0.6));
    if (fog > 0.3) hor.lerp(top.clone().lerp(hor, 0.7), 0);
    if (this.flash > 0) { top.lerp(C('#c8d0e0'), this.flash); hor.lerp(C('#d8dce8'), this.flash); }
    this.skyMat.uniforms.top.value.copy(top);
    this.skyMat.uniforms.hor.value.copy(hor);
    g.scene.fog.color.copy(hor).multiplyScalar(0.94);
    g.scene.background = hor;
    this.stars.material.opacity = (1 - day) * (1 - cloud) * 0.9;

    // Lights
    const sunI = day * (1 - cloud * 0.6) * 2.1;
    g.sun.intensity = sunI;
    g.sun.color.setHSL(0.09, 0.5, 0.5 + 0.45 * (1 - dusk));
    this.sunDirVec = this.sunDir;
    const amb = 0.12 + day * (1.1 + cloud * 0.35) + this.flash * 2.5;
    this.ambient = amb;
    this.moon.intensity = (1 - day) * (1 - cloud * 0.8) * 0.25;
    g.hemi.color.copy(C('#d4dade').lerp(C('#6a78a0'), 1 - day));
    g.hemi.groundColor.copy(C('#8a826c').lerp(C('#1a1c22'), 1 - day));
    if (g.ambientLight) g.ambientLight.intensity = 0.06 + day * (0.35 + cloud * 0.15);

    // Fog closes in with fog, rain and darkness
    this.visibility = (1 - fog * 0.72 - rain * 0.2) * 1.35;

    // Wind for trees and grass
    shared.wind.value = wind;

    // Rain streaks
    this.updateRain(dt, rain, wind);

    // Thunder and lightning in storms
    this.flash = Math.max(0, this.flash - dt * 4);
    if (rain > 0.85) {
      this.thunderT -= dt;
      if (this.thunderT <= 0) {
        this.thunderT = 15 + Math.random() * 40;
        const dist = 200 + Math.random() * 2500;
        if (dist < 900) this.flash = 1 - dist / 1100;
        sfx.thunder(dist);
      }
    }
  }

  updateRain(dt, rain, wind) {
    const g = this.game, cam = g.camera;
    const n = Math.floor(this.rainN * Math.min(1, rain * 1.2));
    this.rain.visible = n > 10;
    if (!this.rain.visible) return;
    const w = g.world;
    const fall = 11 * dt, slant = wind * 3;
    const P = this.rainPos, D = this.drops;
    for (let i = 0; i < this.rainN; i++) {
      let y = D[i * 3 + 1] - fall;
      if (y < -3) { y += 21; D[i * 3] = (Math.random() - 0.5) * 36; D[i * 3 + 2] = (Math.random() - 0.5) * 36; }
      D[i * 3 + 1] = y;
      const x = cam.position.x + D[i * 3] + y * slant * 0.08, z = cam.position.z + D[i * 3 + 2];
      const wy = cam.position.y + y - 4;
      let hide = i >= n;
      if (!hide) {
        // no rain under roofs
        const tx = Math.floor(x), tz = Math.floor(z);
        if (w.inBounds(tx, tz) && w.rectOwner[w.idx(tx, tz)]) { const b = w.buildings[w.rectOwner[w.idx(tx, tz)] - 1]; if (wy < (b.floorY || 0) + 5) hide = true; }
        if (wy < w.heightAt(x, z)) hide = true;
      }
      const o = i * 6;
      if (hide) { P[o] = P[o + 3] = 0; P[o + 1] = P[o + 4] = -1000; P[o + 2] = P[o + 5] = 0; continue; }
      P[o] = x; P[o + 1] = wy; P[o + 2] = z;
      P[o + 3] = x + slant * 0.06; P[o + 4] = wy + 0.45; P[o + 5] = z;
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
    this.rain.material.opacity = 0.25 + 0.3 * (this.ambient / 1.5);
  }

  toJSON() { return { time: this.time, weather: this.state, weatherT: this.weatherT }; }
}
