// Pixel-art icons for every item, drawn in code. Each icon fills the item's
// inventory footprint: 16 px per grid cell.

import { makeCanvas } from '../render/art.js';

const CELL = 16;

function P(ctx) {
  return {
    r(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); },
    c(x, y, rad, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); },
    e(x, y, rx, ry, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); },
    poly(pts, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fill(); },
  };
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = amt >= 0 ? (v) => v + (255 - v) * amt : (v) => v * (1 + amt);
  return `rgb(${f(r) | 0},${f(g) | 0},${f(b) | 0})`;
}

function outline(c) {
  const ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data, w = c.width, h = c.height, src = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (src[i + 3] > 40) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (src[(ny * w + nx) * 4 + 3] > 120) { d[i] = 12; d[i + 1] = 13; d[i + 2] = 10; d[i + 3] = 220; break; }
    }
  }
  ctx.putImageData(img, 0, 0);
}

// --- Painters --------------------------------------------------------------
const painters = {

  gun(p, W, H, o) {
    const metal = '#2e302e', metalL = '#4a4c4a', wood = '#7a4a26', woodL = '#9a6236', poly = '#262624';
    const cy = H * 0.42;
    switch (o.model) {
      case 'pistol': {
        p.r(4, cy - 5, W - 8, 7, metal); p.r(5, cy - 5, W - 10, 2, metalL);
        p.poly([[W - 14, cy + 2], [W - 6, cy + 2], [W - 8, H - 3], [W - 15, H - 3]], '#3a2a1e');
        p.r(W - 19, cy + 2, 5, 5, metal);
        break;
      }
      case 'smg': {
        p.r(8, cy - 4, W - 16, 8, metal); p.r(4, cy - 2, 5, 3, metalL);
        p.r(W - 10, cy - 3, 8, 3, poly);
        p.r(W / 2 - 2, cy + 4, 4, H - cy - 5, poly);
        p.r(W / 2 + 6, cy + 4, 4, 7, '#3a2a1e');
        break;
      }
      case 'shotgun': {
        p.r(2, cy - 4, W * 0.62, 3, metal); p.r(2, cy - 1, W * 0.62, 3, metalL);
        p.r(W * 0.6, cy - 4, 8, 8, metal);
        p.poly([[W * 0.6 + 8, cy - 4], [W - 2, cy - 2], [W - 2, cy + 9], [W * 0.6 + 8, cy + 4]], wood);
        p.r(W * 0.45, cy + 2, W * 0.15, 4, wood);
        break;
      }
      case 'bolt': case 'rifle': {
        const stock = o.light ? '#8a5a30' : wood;
        p.r(2, cy - 2, W * 0.35, 3, metal);
        p.poly([[W * 0.28, cy - 3], [W * 0.75, cy - 3], [W - 2, cy - 1], [W - 2, cy + 8], [W * 0.8, cy + 5], [W * 0.28, cy + 3]], stock);
        p.r(W * 0.3, cy - 3, W * 0.45, 1, woodL);
        p.r(W * 0.55, cy - 6, W * 0.18, 3, metal);
        if (o.model === 'bolt') p.r(W * 0.66, cy - 4, 3, 7, metalL);
        else p.r(W * 0.58, cy + 3, 5, 5, metal);
        break;
      }
      case 'ak': {
        p.r(2, cy - 3, W * 0.3, 3, metal); p.r(W * 0.08, cy - 6, 2, 4, metal);
        p.r(W * 0.25, cy - 4, W * 0.2, 6, wood);
        p.r(W * 0.43, cy - 5, W * 0.25, 7, metal); p.r(W * 0.43, cy - 5, W * 0.25, 2, metalL);
        p.poly([[W * 0.5, cy + 2], [W * 0.58, cy + 2], [W * 0.54, H - 2], [W * 0.46, H - 4]], '#8a4a26');
        p.poly([[W * 0.62, cy + 2], [W * 0.67, cy + 2], [W * 0.66, cy + 10], [W * 0.61, cy + 10]], '#3a2a1e');
        p.poly([[W * 0.68, cy - 4], [W - 2, cy - 1], [W - 2, cy + 8], [W * 0.68, cy + 3]], wood);
        break;
      }
      case 'svd': {
        p.r(2, cy - 2, W * 0.4, 3, metal);
        p.r(W * 0.3, cy - 4, W * 0.15, 5, wood);
        p.r(W * 0.45, cy - 5, W * 0.22, 7, metal);
        p.r(W * 0.5, cy + 2, 5, 7, metal);
        p.poly([[W * 0.67, cy - 4], [W - 2, cy - 2], [W - 2, cy + 9], [W * 0.88, cy + 9], [W * 0.84, cy + 2], [W * 0.67, cy + 3]], wood);
        p.r(W * 0.74, cy - 1, W * 0.12, 3, '#0d0e0d');
        break;
      }
      case 'm4': {
        p.r(2, cy - 2, W * 0.3, 3, metal);
        p.r(W * 0.25, cy - 4, W * 0.22, 6, poly); for (let i = 0; i < 4; i++) p.r(W * 0.27 + i * 4, cy - 4, 2, 1, metalL);
        p.r(W * 0.45, cy - 6, W * 0.25, 8, '#3a3a36'); p.r(W * 0.45, cy - 7, W * 0.25, 1, metalL);
        p.r(W * 0.5, cy + 2, 5, H - cy - 4, poly);
        p.poly([[W * 0.63, cy + 2], [W * 0.68, cy + 2], [W * 0.68, cy + 10], [W * 0.62, cy + 10]], poly);
        p.r(W * 0.7, cy - 2, W * 0.12, 2, metal);
        p.r(W * 0.8, cy - 4, W * 0.18, 9, poly);
        break;
      }
    }
  },
  mag(p, W, H, o) {
    const c = o.color || '#3e3a30', h = H * o.h;
    if (o.curve) p.poly([[W / 2 - 4, 3], [W / 2 + 3, 3], [W / 2 + 6, h], [W / 2 - 1, h + 1]], c);
    else p.r(W / 2 - 4, 3, 8, h - 3, c);
    p.r(W / 2 - 3, 3, 6, 2, '#c8a040');
  },
  ammo(p, W, H, o) {
    for (let i = 0; i < o.n; i++) {
      const x = 2 + i * ((W - 4) / o.n), w = Math.max(2, (W - 4) / o.n - 1);
      const len = o.long ? H - 4 : H - 7;
      if (o.shell) { p.r(x, H - len - 2, w, len, o.color); p.r(x, H - 5, w, 3, '#c8a040'); }
      else { p.r(x, H - len - 2 + 3, w, len - 3, '#b08a30'); p.r(x, H - len - 2, w, 4, o.color === '#c8a040' ? '#8a7a5a' : '#9a7a4a'); }
    }
  },
  optic(p, W, H, o) {
    const len = W * o.len;
    const x0 = (W - len) / 2;
    if (o.tube) {
      const r = o.big ? 5 : o.thin ? 3 : 4;
      p.r(x0, H / 2 - r / 2 - 1, len, r, '#1e201e');
      p.r(x0 - 1, H / 2 - r / 2 - 2, 4, r + 2, '#2a2c2a'); p.r(x0 + len - 3, H / 2 - r / 2 - 2, 4, r + 2, '#2a2c2a');
      p.r(x0 + 2, H / 2 - r / 2 - 1, len - 4, 1, '#3a3c3a');
      p.r(x0 + len / 2 - 2, H / 2 + r / 2 - 1, 4, 3, '#2a2c2a');
    } else {
      p.r(x0, H / 2 - 4, len, 7, '#2a2c2a'); p.r(x0 + 2, H / 2 - 3, len - 4, 3, '#4a6a5a');
      p.r(x0, H / 2 + 3, len, 2, '#1e201e');
    }
  },
  can(p, W, H, o) {
    const x = 3, w = W - 6, top = 3, bot = H - 3;
    p.r(x, top + 2, w, bot - top - 4, o.color);
    p.e(W / 2, bot - 2, w / 2, 2, shade(o.color, -0.3));
    p.r(x, top + 2, w, bot - top - 4, o.color);
    p.r(x, top + 6, w, (bot - top) * 0.45, o.label);
    p.r(x + 1, top + 7, 2, (bot - top) * 0.45 - 2, shade(o.label, 0.25));
    if (o.mark) p.r(W / 2 - 2, top + 9, 4, 4, o.mark);
    p.e(W / 2, top + 2, w / 2, 2, '#b8b8b0');
    p.e(W / 2, top + 2, w / 2 - 1, 1.2, '#8a8a84');
    p.r(x, top + 2, 1, bot - top - 4, 'rgba(255,255,255,0.25)');
  },
  flatcan(p, W, H, o) {
    p.r(2, 3, W - 4, H - 6, '#9a9a92');
    p.r(3, 4, W - 6, H - 8, o.label);
    p.r(5, 6, W - 10, 2, shade(o.label, 0.3));
    if (o.mark) p.r(W - 10, H - 9, 5, 3, o.mark);
    p.r(W - 6, 4, 2, H - 8, '#c8c8c0');
  },
  bottle(p, W, H, o) {
    const neck = 4;
    p.r(W / 2 - 2, 1, 4, 3, o.cap);
    p.r(W / 2 - 1.5, 4, 3, neck, o.glass);
    p.r(3, 4 + neck, W - 6, H - 6 - neck, o.glass);
    if (o.liquid) p.r(4, H * 0.45, W - 8, H * 0.55 - 3, o.liquid);
    if (o.label) p.r(3, H * 0.5, W - 6, 6, o.label);
    p.r(4, 5 + neck, 1, H - 10 - neck, 'rgba(255,255,255,0.35)');
  },
  carton(p, W, H, o) {
    p.r(2, 3, W - 4, H - 5, o.color);
    p.r(2, 3, W - 4, 3, shade(o.color, 0.2));
    p.r(4, 8, W - 8, H - 13, o.label);
    if (o.mark) p.r(W / 2 - 2, H / 2, 4, 3, o.mark);
  },
  bar(p, W, H, o) {
    p.r(2, 4, W - 4, H - 8, o.color);
    p.r(2, 4, 3, H - 8, shade(o.color, -0.2)); p.r(W - 5, 4, 3, H - 8, shade(o.color, -0.2));
    p.r(7, 6, W - 14, H - 12, o.label);
  },
  fruit(p, W, H, o) {
    p.c(W / 2, H / 2 + 1, 5.5, o.color);
    p.c(W / 2 - 2, H / 2 - 1, 2, shade(o.color, 0.3));
    if (o.stem) { p.r(W / 2, 2, 1, 3, '#4a3020'); p.r(W / 2 + 1, 2, 3, 2, '#4a7a2a'); }
    if (o.spots) { p.r(W / 2 + 1, H / 2 + 2, 1, 1, shade(o.color, -0.35)); p.r(W / 2 - 3, H / 2 + 3, 1, 1, shade(o.color, -0.35)); }
  },
  loaf(p, W, H) {
    p.e(W / 2, H / 2, W / 2 - 2, H / 2 - 3, '#8a5a2a');
    p.e(W / 2, H / 2 - 1, W / 2 - 3, H / 2 - 5, '#b07a3a');
    for (let i = 6; i < W - 6; i += 5) p.r(i, H / 2 - 2, 2, 1, '#d8b070');
  },
  shirt(p, W, H, o) {
    const c = o.color;
    p.poly([[W * 0.3, 6], [W * 0.7, 6], [W - 4, 13], [W - 9, 18], [W * 0.75, 14], [W * 0.75, H - 4], [W * 0.25, H - 4], [W * 0.25, 14], [9, 18], [4, 13]], c);
    p.r(W * 0.42, 6, W * 0.16, 3, shade(c, -0.35));
    if (o.stripe) p.r(W * 0.25, H * 0.5, W * 0.5, 3, o.stripe);
  },
  jacket(p, W, H, o) {
    const c = o.color;
    p.poly([[W * 0.3, 5], [W * 0.7, 5], [W - 3, 12], [W - 3, H - 8], [W - 9, H - 8], [W * 0.78, 16], [W * 0.78, H - 3], [W * 0.22, H - 3], [W * 0.22, 16], [9, H - 8], [3, H - 8], [3, 12]], c);
    p.r(W / 2 - 0.5, 8, 1, H - 11, shade(c, -0.4));
    if (o.hood) p.e(W / 2, 6, W * 0.17, 4, shade(c, -0.2));
    else p.poly([[W * 0.38, 5], [W / 2, 11], [W * 0.62, 5]], shade(c, -0.25));
    if (o.quilt) for (let y = 14; y < H - 5; y += 4) p.r(W * 0.22, y, W * 0.56, 1, shade(c, -0.2));
    if (o.pockets) { p.r(W * 0.27, H * 0.62, 7, 5, shade(c, -0.15)); p.r(W * 0.73 - 7, H * 0.62, 7, 5, shade(c, -0.15)); }
    if (o.camo) for (let i = 0; i < 18; i++) p.r(W * 0.25 + ((i * 37) % (W * 0.5)), 8 + ((i * 53) % (H - 14)), 3, 2, o.camo[i % o.camo.length]);
    if (o.badge) p.r(W * 0.3, 13, 4, 3, o.badge);
  },
  pants(p, W, H, o) {
    const c = o.color;
    p.poly([[6, 4], [W - 6, 4], [W - 4, H - 3], [W / 2 + 2, H - 3], [W / 2, 14], [W / 2 - 2, H - 3], [4, H - 3]], c);
    p.r(6, 4, W - 12, 3, shade(c, -0.3));
    if (o.pockets) { p.r(5, H * 0.5, 4, 6, shade(c, -0.2)); p.r(W - 9, H * 0.5, 4, 6, shade(c, -0.2)); }
    if (o.stripe) { p.r(5, 8, 1, H - 12, o.stripe); p.r(W - 6, 8, 1, H - 12, o.stripe); }
    if (o.camo) for (let i = 0; i < 12; i++) p.r(6 + ((i * 37) % (W - 12)), 8 + ((i * 53) % (H - 12)), 3, 2, o.camo[i % o.camo.length]);
  },
  boots(p, W, H, o) {
    const c = o.color;
    for (const ox of [3, W / 2 + 1]) {
      p.r(ox, 4, W / 2 - 5, H - 12, c);
      p.r(ox, H - 9, W / 2 - 3, 6, c);
      p.r(ox, H - 4, W / 2 - 3, 2, o.sole || '#1a1814');
      p.r(ox + 1, 5, 1, H - 12, shade(c, 0.2));
      if (o.laces) for (let y = 7; y < H - 10; y += 3) p.r(ox + 2, y, W / 2 - 9, 1, o.laces);
    }
  },
  hat(p, W, H, o) {
    const c = o.color;
    if (o.kind === 'cap') {
      p.e(W / 2, H / 2, W / 2 - 4, H / 2 - 6, c);
      p.r(W / 2 - 5, H / 2 + 3, 10, 5, shade(c, -0.25));
      p.r(W / 2 - 1, H / 2 - 6, 2, 2, shade(c, 0.3));
    } else if (o.kind === 'ushanka') {
      p.e(W / 2, H / 2 - 1, W / 2 - 4, H / 2 - 6, c);
      p.r(4, H / 2, 6, 10, o.fur); p.r(W - 10, H / 2, 6, 10, o.fur);
      p.r(6, H / 2 - 3, W - 12, 5, o.fur);
      p.r(W / 2 - 2, H / 2 - 8, 4, 3, '#b89a3a');
    } else {
      p.e(W / 2, H / 2 + 2, W / 2 - 5, H / 2 - 6, c);
      p.r(6, H - 10, W - 12, 4, shade(c, -0.2));
      for (let x = 8; x < W - 8; x += 3) p.r(x, H / 2 - 2, 1, 6, shade(c, -0.15));
      p.c(W / 2, 6, 3, o.pom || shade(c, 0.3));
    }
  },
  gloves(p, W, H, o) {
    const c = o.color;
    p.r(3, 4, W / 2 - 4, H - 8, c); p.r(W / 2 + 1, 4, W / 2 - 4, H - 8, c);
    p.r(3, H - 7, W / 2 - 4, 3, shade(c, -0.3)); p.r(W / 2 + 1, H - 7, W / 2 - 4, 3, shade(c, -0.3));
    p.r(1, 8, 2, 6, c); p.r(W - 3, 8, 2, 6, c);
  },
  vest(p, W, H, o) {
    const c = o.color;
    p.poly([[W * 0.28, 4], [W * 0.4, 4], [W / 2, 12], [W * 0.6, 4], [W * 0.72, 4], [W - 5, 14], [W - 5, H - 3], [5, H - 3], [5, 14]], c);
    for (const [x, y] of [[8, H * 0.5], [W - 16, H * 0.5], [8, H * 0.72], [W - 16, H * 0.72]]) { p.r(x, y, 8, 6, shade(c, -0.2)); p.r(x, y, 8, 2, shade(c, -0.35)); }
    if (o.trim) p.r(5, H - 5, W - 10, 2, o.trim);
  },
  backpack(p, W, H, o) {
    const c = o.color;
    p.r(W * 0.2, 2, W * 0.6, 5, shade(c, -0.3));
    p.r(5, 6, W - 10, H - 9, c);
    p.r(5, 6, W - 10, 4, shade(c, 0.15));
    p.r(9, H * 0.45, W - 18, H * 0.4, shade(c, -0.15));
    p.r(9, H * 0.45, W - 18, 2, shade(c, -0.35));
    if (o.frame) { p.r(3, 8, 2, H - 12, '#5a5a56'); p.r(W - 5, 8, 2, H - 12, '#5a5a56'); }
    if (o.side) { p.r(2, H * 0.4, 4, H * 0.35, shade(c, -0.2)); p.r(W - 6, H * 0.4, 4, H * 0.35, shade(c, -0.2)); }
    if (o.roll) p.r(7, 1, W - 14, 5, o.roll);
    p.r(W / 2 - 1, 8, 2, 4, '#b8a060');
  },
  blade(p, W, H, o) {
    // vertical: handle at bottom
    const hl = o.handleLen || 7;
    p.r(W / 2 - 2, H - hl - 1, 4, hl, o.handle);
    p.r(W / 2 - 1, H - hl, 1, hl - 2, shade(o.handle, 0.25));
    p.r(W / 2 - 3, H - hl - 2, 6, 2, '#3a3a36');
    p.poly([[W / 2 - 2, H - hl - 2], [W / 2 + 2, H - hl - 2], [W / 2 + 2, 6], [W / 2, 2], [W / 2 - 2, 5]], o.blade || '#a8aaa8');
    p.r(W / 2 - 2, 6, 1, H - hl - 8, '#d8dad6');
  },
  hatchet(p, W, H) {
    p.r(W / 2 - 1.5, 4, 3, H - 6, '#7a5a34');
    p.r(W / 2 - 1, 6, 1, H - 10, '#9a7a4a');
    p.poly([[W / 2 - 1, 3], [W / 2 + 7, 1], [W / 2 + 7, 12], [W / 2 - 1, 9]], '#6a6c6a');
    p.r(W / 2 + 6, 1, 1, 11, '#c8cac6');
  },
  crowbar(p, W, H) {
    p.r(W / 2 - 1, 5, 3, H - 9, '#2a3a5a');
    p.r(W / 2 - 1, 5, 1, H - 9, '#4a5a7a');
    p.r(W / 2 - 4, 2, 5, 3, '#2a3a5a'); p.r(W / 2 - 5, 3, 2, 3, '#2a3a5a');
    p.r(W / 2 + 1, H - 5, 3, 3, '#2a3a5a');
  },
  bat(p, W, H) {
    p.poly([[W / 2 - 1, H - 2], [W / 2 + 1, H - 2], [W / 2 + 3, 4], [W / 2, 1], [W / 2 - 3, 4]], '#a8804a');
    p.r(W / 2 - 1, H - 14, 2, 12, '#3a3030');
    p.r(W / 2 - 2, 6, 1, H - 22, '#c8a06a');
  },
  shovel(p, W, H) {
    p.r(W / 2 - 1, 4, 2, H - 16, '#7a5a34');
    p.r(W / 2 - 3, 2, 6, 3, '#3a3a36');
    p.poly([[W / 2 - 5, H - 14], [W / 2 + 5, H - 14], [W / 2 + 5, H - 6], [W / 2, H - 1], [W / 2 - 5, H - 6]], '#5a5c5a');
    p.r(W / 2 - 4, H - 13, 1, 6, '#8a8c8a');
  },
  wrench(p, W, H) {
    p.r(W / 2 - 1.5, 9, 3, H - 11, '#8a2a22');
    p.r(W / 2 - 4, 2, 8, 4, '#6a6c6a'); p.r(W / 2 - 4, 6, 3, 4, '#6a6c6a'); p.r(W / 2 + 1, 7, 3, 3, '#6a6c6a');
    p.r(W / 2 - 3, 3, 6, 1, '#9a9c9a');
  },
  screwdriver(p, W, H) {
    p.r(W / 2 - 2, H - 12, 4, 10, '#c8a020');
    p.r(W / 2 - 1, H - 11, 1, 8, '#e8c840');
    p.r(W / 2 - 0.5, 4, 1.5, H - 15, '#a8aaa8');
  },
  pills(p, W, H, o) {
    p.r(3, 5, W - 6, H - 7, o.color || '#e0dcd0');
    p.r(3, 2, W - 6, 4, o.cap || '#c84a3a');
    p.r(4, 9, W - 8, 4, o.label || '#4a6a9a');
  },
  bandage(p, W, H) {
    p.c(W / 2, H / 2, 6, '#e8e4d8');
    p.c(W / 2, H / 2, 2.5, '#c8c4b8');
    p.r(W / 2 + 3, H / 2 + 2, 5, 3, '#e8e4d8');
  },
  rags(p, W, H) {
    p.poly([[2, 6], [8, 3], [14, 5], [13, 12], [7, 14], [3, 11]], '#a89a86');
    p.r(5, 7, 6, 1, '#8a7c68'); p.r(6, 10, 5, 1, '#8a7c68');
  },
  medkit(p, W, H) {
    p.r(2, 5, W - 4, H - 8, '#c83a2a');
    p.r(W / 2 - 4, 2, 8, 4, '#3a3a36');
    p.r(W / 2 - 1.5, 9, 3, H - 18, '#f0ece0'); p.r(W / 2 - 5, H / 2 - 1, 10, 3, '#f0ece0');
  },
  map(p, W, H) {
    p.poly([[2, 4], [11, 2], [21, 4], [30, 2], [30, 28], [21, 30], [11, 28], [2, 30]], '#e2d6b0');
    p.poly([[11, 2], [21, 4], [21, 30], [11, 28]], '#d2c49c');
    p.r(4, 8, 8, 7, '#8aa878'); p.r(18, 16, 9, 8, '#8aa878'); p.r(22, 6, 6, 5, '#9cc0d6');
    p.r(3, 19, 26, 1.5, '#c0392b'); p.r(15, 4, 1.5, 24, '#d08a2a');
  },
  compass(p, W, H) {
    p.c(W / 2, H / 2, 7, '#5a5040'); p.c(W / 2, H / 2, 5.5, '#ece6d4');
    p.poly([[W / 2, H / 2 - 5], [W / 2 + 1.6, H / 2], [W / 2 - 1.6, H / 2]], '#c0392b');
    p.poly([[W / 2, H / 2 + 5], [W / 2 + 1.6, H / 2], [W / 2 - 1.6, H / 2]], '#2a2a2a');
    p.r(W / 2 - 1, 0.5, 2, 2, '#8a7c68');
  },
  opener(p, W, H) {
    p.r(5, 6, 4, 9, '#3a3a3a'); p.r(9, 3, 3, 7, '#a8aaa8'); p.r(10, 9, 2, 2, '#6a6c6a');
  },
  flashlight(p, W, H) {
    p.r(W / 2 - 2.5, 7, 5, H - 9, '#2a2c2a');
    p.r(W / 2 - 4, 2, 8, 6, '#3a3c3a');
    p.r(W / 2 - 3, 2, 6, 2, '#e8e0a0');
    p.r(W / 2 - 1.5, 12, 3, 3, '#8a2a22');
  },
  battery(p, W, H) {
    p.r(5, 3, 6, 11, '#2a2a2a'); p.r(5, 3, 6, 4, '#c8a020'); p.r(7, 1, 2, 2, '#a8aaa8');
  },
  matches(p, W, H) {
    p.r(3, 4, 10, 8, '#c8b070'); p.r(4, 5, 8, 6, '#8a3a2a'); p.r(6, 7, 4, 2, '#e8d8a0');
  },
  tape(p, W, H) {
    p.c(8, 8, 6, '#8a8a8a'); p.c(8, 8, 3, '#2a2a2a'); p.c(8, 8, 2, '#c8b890');
  },
  pouch(p, W, H, o) {
    p.r(2, 4, W - 4, H - 6, o.color);
    p.r(2, 4, W - 4, 3, shade(o.color, -0.25));
    if (o.mark) p.r(W / 2 - 2, H / 2, 4, 3, o.mark);
  },
  stone(p, W, H) {
    p.r(3, 5, 10, 7, '#5a5a56'); p.r(4, 6, 8, 2, '#8a8a84');
  },
  canteen(p, W, H) {
    p.e(W / 2, H / 2 + 2, W / 2 - 2, H / 2 - 4, '#4a5a3a');
    p.e(W / 2, H / 2 + 2, W / 2 - 4, H / 2 - 6, '#5a6a46');
    p.r(W / 2 - 2, 1, 4, 4, '#2a2a28');
  },
};

const cache = new Map();

// Returns a canvas for an item definition
export function iconCanvas(def) {
  if (cache.has(def.id)) return cache.get(def.id);
  const W = def.size[0] * CELL, H = def.size[1] * CELL;
  const { c, ctx } = makeCanvas(W, H);
  const painter = painters[def.icon.type];
  if (painter) painter(P(ctx), W, H, def.icon);
  outline(c);
  cache.set(def.id, c);
  return c;
}

const urlCache = new Map();
export function iconURL(def) {
  if (!urlCache.has(def.id)) urlCache.set(def.id, iconCanvas(def).toDataURL());
  return urlCache.get(def.id);
}
