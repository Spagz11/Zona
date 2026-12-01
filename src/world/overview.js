// A coarse picture of the whole map (heights and forest every 25 m), built once
// from the master plan. Used for the distant landscape and for the paper map.

import { MAP } from './plan.js';

export const OV_N = 512;
export const OV_CELL = MAP / OV_N;   // 25 m

let cached = null;

export function buildOverview(plan) {
  if (cached && cached.plan === plan) return cached;
  const N = OV_N, h = new Float32Array(N * N), f = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wx = (x + 0.5) * OV_CELL, wz = (y + 0.5) * OV_CELL;
    h[y * N + x] = plan.height(wx, wz);
    f[y * N + x] = plan.forestField(wx, wz);
  }
  cached = { plan, N, h, f };
  return cached;
}

// bilinear lookup in world metres
export function ovSample(ov, arr, wx, wz) {
  const N = ov.N;
  const fx = Math.max(0, Math.min(N - 1.001, wx / OV_CELL - 0.5)), fz = Math.max(0, Math.min(N - 1.001, wz / OV_CELL - 0.5));
  const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
  const a = arr[z0 * N + x0], b = arr[z0 * N + x0 + 1], c = arr[(z0 + 1) * N + x0], d = arr[(z0 + 1) * N + x0 + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}
