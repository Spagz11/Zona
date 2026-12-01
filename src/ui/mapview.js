// The paper map (an item you find) and the compass strip.
// The map is drawn once from the master plan: forests, fields, contour lines,
// roads, buildings and place names on a 1 km grid. Drag to pan, pinch to zoom.

import { MAP, coastAt } from '../world/plan.js';
import { OV_CELL, ovSample } from '../world/overview.js';

const $ = (id) => document.getElementById(id);
const PX = 2048, S = PX / MAP;     // paper resolution: 6.25 m per pixel

function paintPaper(plan, ov) {
  const N = 1024, k = MAP / N;
  const base = document.createElement('canvas'); base.width = base.height = N;
  const bc = base.getContext('2d'), img = bc.createImageData(N, N), d = img.data;
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = ovSample(ov, ov.h, (x + 0.5) * k, (y + 0.5) * k);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, h = H[i], wx = (x + 0.5) * k, wz = (y + 0.5) * k;
    const f = ovSample(ov, ov.f, wx, wz);
    let c;
    if (h < -1.5) c = [156, 190, 210];
    else if (wz > coastAt(wx) - 110 && h < 4) c = [232, 218, 170];
    else {
      const t = Math.max(0, Math.min(1, (f - 0.3) / 0.25));
      c = [236 - 70 * t, 228 - 36 * t, 200 - 58 * t];
    }
    // hill shading and 20 m contour lines
    const hr = H[y * N + Math.min(N - 1, x + 1)], hd = H[Math.min(N - 1, y + 1) * N + x];
    const sh = Math.max(0.82, Math.min(1.08, 1 + (h - hr) * 0.012 + (h - hd) * 0.008));
    let contour = h > 0 && (Math.floor(h / 20) !== Math.floor(hr / 20) || Math.floor(h / 20) !== Math.floor(hd / 20));
    const o = i * 4;
    d[o] = c[0] * sh; d[o + 1] = c[1] * sh; d[o + 2] = c[2] * sh; d[o + 3] = 255;
    if (contour) { d[o] = d[o] * 0.78 + 30; d[o + 1] = d[o + 1] * 0.72 + 20; d[o + 2] = d[o + 2] * 0.6; }
  }
  bc.putImageData(img, 0, 0);

  const cv = document.createElement('canvas'); cv.width = cv.height = PX;
  const ctx = cv.getContext('2d');
  ctx.drawImage(base, 0, 0, PX, PX);
  // 1 km grid
  ctx.strokeStyle = 'rgba(60, 80, 120, 0.35)'; ctx.lineWidth = 1;
  ctx.font = '600 11px sans-serif'; ctx.fillStyle = 'rgba(60, 80, 120, 0.7)';
  for (let i = 0; i <= 12; i++) {
    const p = i * 1000 * S;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, PX); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(PX, p); ctx.stroke();
    if (i < 13) { ctx.fillText(String(i).padStart(2, '0'), p + 3, 12); ctx.fillText(String(i).padStart(2, '0'), 3, p + 12); }
  }
  // fields and compounds
  const GC = { garden: '#d8c8a0', concrete: '#bdb8ac', gravel: '#cfc3a4' };
  for (const o of plan.groundOps) { const c = GC[o.g]; if (!c) continue; ctx.fillStyle = c; ctx.fillRect(o.x0 * S, o.y0 * S, (o.x1 - o.x0) * S, (o.y1 - o.y0) * S); }
  // roads
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const RS = { dirt: ['#8a6a44', 1.3, [4, 3]], gravel: ['#e0a040', 2.4, null], asphalt: ['#c84a32', 3.6, null] };
  for (const type of ['dirt', 'gravel', 'asphalt']) {
    const [col, wd, dash] = RS[type];
    for (const r of plan.roads) {
      if (r.type !== type) continue;
      ctx.setLineDash(dash || []);
      if (type !== 'dirt') { ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = wd + 1.4; ctx.beginPath(); r.pts.forEach(([x, z], i) => (i ? ctx.lineTo(x * S, z * S) : ctx.moveTo(x * S, z * S))); ctx.stroke(); }
      ctx.strokeStyle = col; ctx.lineWidth = wd;
      ctx.beginPath(); r.pts.forEach(([x, z], i) => (i ? ctx.lineTo(x * S, z * S) : ctx.moveTo(x * S, z * S))); ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  // buildings
  ctx.fillStyle = '#2e2a26';
  for (const b of plan.buildings) ctx.fillRect(b.x * S, b.y * S, Math.max(1.2, b.w * S), Math.max(1.2, b.h * S));
  // hunting stands and shacks (small marks)
  ctx.fillStyle = '#6a4a2a';
  for (const s of plan.stands) ctx.fillRect(s.x * S - 1, s.z * S - 1, 2, 2);
  // loot zone boundaries (dashed), counted inland from the coast
  ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(120, 40, 120, 0.45)'; ctx.lineWidth = 2;
  for (const d of [3200, 7200]) { ctx.beginPath(); for (let x = 0; x <= MAP; x += 100) { const z = (coastAt(x) - d) * S; x ? ctx.lineTo(x * S, z) : ctx.moveTo(0, z); } ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.font = 'italic 600 13px Georgia, serif'; ctx.fillStyle = 'rgba(110, 40, 110, 0.75)'; ctx.textAlign = 'left';
  for (const [d, label] of [[1600, 'COAST ZONE · low-tier loot'], [5200, 'INLAND ZONE · medium-tier loot'], [9000, 'NORTH ZONE · high-tier loot']]) ctx.fillText(label, 60, (coastAt(60) - d) * S);
  // place names
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const s of plan.settlements) {
    if (['huntcamp', 'church', 'fuel', 'sawmill'].includes(s.kind)) {
      // small symbols: tent, cross, fuel pump, saw
      const sym = { huntcamp: '▲', church: '✝', fuel: '⛽', sawmill: '✕' }[s.kind];
      ctx.font = '600 13px sans-serif'; ctx.fillStyle = s.kind === 'huntcamp' ? '#3a5a2a' : '#2a2620';
      ctx.fillText(sym, s.x * S, s.z * S);
      continue;
    }
    const town = s.kind === 'town' || s.kind === 'port';
    const big = town ? 22 : s.kind === 'village' ? 16 : 13;
    const mil = ['base', 'airfield', 'checkpoint', 'camp', 'radar'].includes(s.kind);
    ctx.font = `${town ? '700' : s.kind === 'farm' ? 'italic 500' : '600'} ${big}px Georgia, serif`;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(240, 232, 208, 0.9)';
    const y = s.z * S - (s.bounds && s.kind !== 'airfield' ? Math.min(60, (s.bounds.y1 - s.bounds.y0) * S / 2) + big * 0.8 : 14);
    ctx.strokeText(s.name, s.x * S, y);
    ctx.fillStyle = mil ? '#6a2a20' : '#2a2620';
    ctx.fillText(s.name, s.x * S, y);
  }
  // north arrow
  ctx.fillStyle = '#2a2620'; ctx.font = '700 20px Georgia, serif';
  ctx.fillText('N', PX - 40, 40); ctx.beginPath(); ctx.moveTo(PX - 40, 52); ctx.lineTo(PX - 46, 70); ctx.lineTo(PX - 34, 70); ctx.fill();
  return cv;
}

export class MapView {
  constructor(game) {
    this.game = game;
    this.paper = null;
    this.view = { x: 0, z: 0, s: 0.2 };   // centre (m) and screen px per metre
    this.ptrs = new Map();
    const cv = $('map-canvas');
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.gesture = null; });
    cv.addEventListener('pointermove', (e) => this.move(e));
    for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => { this.ptrs.delete(e.pointerId); this.gesture = null; });
    $('btn-map-close').addEventListener('click', () => this.close());
    $('btn-map-me').addEventListener('click', () => { this.view.x = game.player.x; this.view.z = game.player.y; this.draw(); });
    $('btn-map').addEventListener('click', () => this.open());
  }

  open() {
    const g = this.game;
    if (!this.paper) { g.controls.toast('Unfolding the map...', 800); this.paper = paintPaper(g.world.plan, g.overview); }
    $('mapview').classList.remove('hidden');
    g.controls.paused = true;
    const cv = $('map-canvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr;
    this.dpr = dpr;
    this.view.x = g.player.x; this.view.z = g.player.y;
    if (!this.zoomSet) { this.view.s = 0.12; this.zoomSet = true; }
    $('map-note').textContent = 'Drag to move · pinch to zoom · red arrow is you';
    this.draw();
  }

  close() { $('mapview').classList.add('hidden'); this.game.controls.paused = false; }

  move(e) {
    const prev = this.ptrs.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    const v = this.view;
    if (this.ptrs.size === 1) {
      v.x -= (cur.x - prev.x) / v.s; v.z -= (cur.y - prev.y) / v.s;
    } else if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.entries()];
      const other = a[0] === e.pointerId ? b[1] : a[1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      if (d0 > 10) v.s = Math.max(0.04, Math.min(3, v.s * d1 / d0));
    }
    this.ptrs.set(e.pointerId, cur);
    this.draw();
  }

  draw() {
    const cv = $('map-canvas'), ctx = cv.getContext('2d'), v = this.view, dpr = this.dpr;
    const W = cv.width / dpr, H = cv.height / dpr;
    v.x = Math.max(0, Math.min(MAP, v.x)); v.z = Math.max(0, Math.min(MAP, v.z));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1a1712'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = v.s < 0.4;
    const ox = W / 2 - v.x * v.s, oz = H / 2 - v.z * v.s;
    ctx.drawImage(this.paper, ox, oz, MAP * v.s, MAP * v.s);
    // you
    const p = this.game.player, px = ox + p.x * v.s, pz = oz + p.y * v.s;
    ctx.save(); ctx.translate(px, pz); ctx.rotate(p.angle + Math.PI / 2);
    ctx.fillStyle = '#d0281c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (this.game.gyro && !p.vehicle) { const gx = ox + this.game.gyro.x * v.s, gz = oz + this.game.gyro.z * v.s; ctx.fillStyle = '#c79a1e'; ctx.beginPath(); ctx.arc(gx, gz, 5, 0, 7); ctx.fill(); }
    // scale bar
    const m = v.s > 0.5 ? 100 : v.s > 0.12 ? 1000 : 2000;
    ctx.fillStyle = '#e8e0c8'; ctx.fillRect(W - 30 - m * v.s, H - 26, m * v.s, 4);
    ctx.font = '12px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, W - 30, H - 32);
  }
}

// Compass strip at the top of the screen
export class Compass {
  constructor() { this.el = $('compass'); this.cv = this.el.querySelector('canvas'); this.ctx = this.cv.getContext('2d'); this.last = null; }
  show(on) { this.el.classList.toggle('hidden', !on); this.visible = on; }
  update(angle) {
    if (!this.visible) return;
    // map north is -z: heading in degrees clockwise from north
    let deg = ((angle * 180) / Math.PI + 90) % 360; if (deg < 0) deg += 360;
    const r = Math.round(deg);
    if (r === this.last) return;
    this.last = r;
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10, 12, 10, 0.45)'; ctx.fillRect(0, 0, W, H);
    const pxPerDeg = 2.4;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let a = Math.floor((deg - 80) / 5) * 5; a <= deg + 80; a += 5) {
      const x = W / 2 + (a - deg) * pxPerDeg, n = ((a % 360) + 360) % 360;
      if (names[n] !== undefined) { ctx.fillStyle = n === 0 ? '#ff6a50' : '#f0ead8'; ctx.font = '700 17px sans-serif'; ctx.fillText(names[n], x, H / 2 + 1); }
      else { ctx.fillStyle = 'rgba(240, 234, 216, 0.7)'; ctx.fillRect(x - 1, n % 15 === 0 ? 8 : 12, 2, n % 15 === 0 ? 18 : 10); }
    }
    ctx.fillStyle = '#ff6a50'; ctx.fillRect(W / 2 - 1.5, 0, 3, 6);
    ctx.fillStyle = '#f0ead8'; ctx.font = '600 11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`${r}°`, W - 4, H / 2);
  }
}
