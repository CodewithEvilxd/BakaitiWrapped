// Generates BakaitiWrapped's custom crayon-and-gouache sticker library.
// Uses 2D signed distance fields, multi-octave value/gradient noise, directional
// 3D bump lighting, hue-shifted tonal bands, and hand-cut jittered contours.
// Writes standalone SVGs into public/img/stickers/ and bundles compact vector layers
// into public/js/sticker-data.js.
//
// Run: node tools/build-stickers.mjs

import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const OUT_SVG = join(ROOT, 'public', 'img', 'stickers');
const OUT_JS = join(ROOT, 'public', 'js', 'sticker-data.js');

const CANVAS = 256;
const GRID = 2;
const SIZE = CANVAS * GRID;
const CELLS = SIZE * SIZE;
const FIT_MARGIN = 14;
const SIMPLIFY_EPSILON = 0.65;
const MIN_LOOP_AREA = 3.2;

const LIGHT_DIRECTION = norm3([-0.55, -0.65, 0.6]);
const LIGHT_2D = norm2([-0.6, -0.8]);
const LIGHT_SHARE = [0.024, 0.012, 0.004];
const SHADE_SHARE = [0.16, 0.085, 0.045];
const LIGHT_PATCH = [1.3, 2.0, 2.6];
const SHADE_PATCH = [1.3, 2.0, 2.6];
const DEFAULT_FRINGE = 2.2;
const ACCENT_SHARE = 0.1;
const ACCENT_MIN_RADIUS = 24;

function norm2(v) { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

function hashSeed(...parts) {
  let h = 2166136261;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed) {
  const rng = mulberry32(seed);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255];
  const gx = new Float32Array(256);
  const gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const a = rng() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const dot = (ix, iy, dx, dy) => {
      const h = perm[perm[ix & 255] + (iy & 255)];
      return gx[h] * dx + gy[h] * dy;
    };
    const u = fade(xf), v = fade(yf);
    const top = dot(xi, yi, xf, yf) * (1 - u) + dot(xi + 1, yi, xf - 1, yf) * u;
    const bot = dot(xi, yi + 1, xf, yf - 1) * (1 - u) + dot(xi + 1, yi + 1, xf - 1, yf - 1) * u;
    return (top * (1 - v) + bot * v) * 1.41;
  };
}

function noiseField(seed, octaves) {
  const field = new Float32Array(CELLS);
  octaves.forEach(([wavelength, amp], idx) => {
    const noise = makeNoise(hashSeed(seed, idx));
    const freq = 1 / (wavelength * GRID);
    for (let y = 0; y < SIZE; y++) {
      const row = y * SIZE;
      for (let x = 0; x < SIZE; x++) field[row + x] += amp * noise(x * freq, y * freq);
    }
  });
  return field;
}

function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Bad hex: ${hex}`);
  const val = parseInt(m[1], 16);
  const r = ((val >> 16) & 255) / 255, g = ((val >> 8) & 255) / 255, b = (val & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hue / 60)];
  const toHex = v => Math.round(clamp01(v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function toneRamp(base) {
  const [h, s, l] = hexToHsl(base);
  const warm = h <= 100 || h >= 330;
  const shadeShift = warm ? -4 : 3;
  const lightShift = warm ? 5 : -4;
  const lighten = (frac, sat) => hslToHex(h + lightShift, clamp01(s * sat), l + (1 - l) * frac);
  const darken = (amt, sat) => hslToHex(h + shadeShift, clamp01(s * sat), Math.max(0.1, l - amt));
  const accentHue = h >= 28 && h <= 85 ? h - 8 : warm ? h + 16 : h + 18;
  const accentLit = h >= 28 && h <= 85 ? Math.min(0.92, l + 0.08) : Math.min(0.96, l + 0.02);
  return {
    light1: lighten(0.36, 1),
    light2: lighten(0.58, 0.95),
    light3: lighten(0.8, 0.9),
    shadow1: darken(0.03, 1.03),
    shadow2: darken(0.075, 1),
    shadow3: darken(0.115, 0.95),
    outline1: darken(0.19, 0.8),
    outline2: darken(0.25, 0.74),
    halo: lighten(0.5, 0.9),
    accent: hslToHex(accentHue, clamp01(s * 0.78), accentLit),
  };
}

function polylineLen(pts, closed) {
  let t = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    t += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return t;
}

function resample(pts, closed, spacing = 3) {
  const total = polylineLen(pts, closed);
  if (total === 0) return pts.slice();
  const count = Math.max(closed ? 12 : 4, Math.round(total / spacing));
  const src = closed ? [...pts, pts[0]] : pts;
  const cum = [0];
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1]));
  const steps = closed ? count : count - 1;
  const out = [];
  let seg = 0;
  for (let i = 0; i <= (closed ? count - 1 : steps); i++) {
    const target = (i / steps) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const span = cum[seg + 1] - cum[seg] || 1;
    const t = (target - cum[seg]) / span;
    out.push([src[seg][0] + (src[seg + 1][0] - src[seg][0]) * t, src[seg][1] + (src[seg + 1][1] - src[seg][1]) * t]);
  }
  return out;
}

function catmullRom(pts, closed, samples = 12) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const get = i => (closed ? pts[((i % n) + n) % n] : pts[Math.min(n - 1, Math.max(0, i))]);
  const out = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let s = 0; s < samples; s++) {
      const t = s / samples, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

function ellipsePts(cx, cy, rx, ry, rot = 0) {
  const steps = Math.max(24, Math.round((Math.PI * 2 * Math.max(rx, ry)) / 3));
  const cos = Math.cos((rot * Math.PI) / 180), sin = Math.sin((rot * Math.PI) / 180);
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    pts.push([cx + x * cos - y * sin, cy + x * sin + y * cos]);
  }
  return pts;
}

function roundRectPts(x, y, w, h, r = 12, rot = 0) {
  const cr = Math.min(r, w / 2, h / 2);
  const cx = x + w / 2, cy = y + h / 2;
  const pts = [];
  const corners = [
    [x + w - cr, y + cr, -Math.PI / 2, 0],
    [x + w - cr, y + h - cr, 0, Math.PI / 2],
    [x + cr, y + h - cr, Math.PI / 2, Math.PI],
    [x + cr, y + cr, Math.PI, Math.PI * 1.5],
  ];
  for (const [kx, ky, a0, a1] of corners) {
    const segs = 5;
    for (let i = 0; i <= segs; i++) {
      const a = a0 + ((a1 - a0) * i) / segs;
      pts.push([kx + Math.cos(a) * cr, ky + Math.sin(a) * cr]);
    }
  }
  if (!rot) return pts;
  const cos = Math.cos((rot * Math.PI) / 180), sin = Math.sin((rot * Math.PI) / 180);
  return pts.map(([px, py]) => {
    const dx = px - cx, dy = py - cy;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  });
}

function starPts(cx, cy, outerR, innerR, points = 5, rotDeg = -90) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = ((rotDeg + (i * 180) / points) * Math.PI) / 180;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function strokeContour(pts, widthSpec, smooth) {
  const [w0, w1] = Array.isArray(widthSpec) ? widthSpec : [widthSpec, widthSpec];
  const path = resample(smooth ? catmullRom(pts, false) : pts, false);
  const n = path.length;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const prev = path[Math.max(0, i - 1)], next = path[Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0], ty = next[1] - prev[1], len = Math.hypot(tx, ty) || 1;
    const half = (w0 + (w1 - w0) * (i / Math.max(1, n - 1))) / 2;
    left.push([path[i][0] - (ty / len) * half, path[i][1] + (tx / len) * half]);
    right.push([path[i][0] + (ty / len) * half, path[i][1] - (tx / len) * half]);
  }
  const cap = (c, from, out, r) => {
    const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
    const steps = Math.max(4, Math.round(r));
    const sweep = d => {
      const arc = [];
      for (let i = 1; i < steps; i++) {
        const a = a0 + d * ((Math.PI * i) / steps);
        arc.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
      }
      return arc;
    };
    const tgt = [c[0] + out[0] * r, c[1] + out[1] * r];
    const dist = arc => { const m = arc[Math.floor(arc.length / 2)]; return m ? Math.hypot(m[0] - tgt[0], m[1] - tgt[1]) : 1e9; };
    const cw = sweep(1), ccw = sweep(-1);
    return dist(cw) < dist(ccw) ? cw : ccw;
  };
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  return [
    ...left,
    ...cap(path[n - 1], left[n - 1], dir(path[n - 2], path[n - 1]), w1 / 2),
    ...right.reverse(),
    ...cap(path[0], right[right.length - 1], dir(path[1], path[0]), w0 / 2),
  ];
}

function shapeToContours(shape) {
  const smooth = shape.smooth !== false;
  const contours = [];
  if (shape.ellipse) {
    const [cx, cy, rx, ry, rot] = shape.ellipse;
    contours.push(ellipsePts(cx, cy, rx, ry ?? rx, rot ?? 0));
  } else if (shape.rect) {
    const [x, y, w, h, r, rot] = shape.rect;
    contours.push(roundRectPts(x, y, w, h, r ?? 10, rot ?? 0));
  } else if (shape.star) {
    const [cx, cy, r1, r2, p, rot] = shape.star;
    contours.push(catmullRom(starPts(cx, cy, r1, r2, p ?? 5, rot ?? -90), true, 4));
  } else if (shape.poly) {
    contours.push(resample(smooth ? catmullRom(shape.poly, true) : shape.poly, true));
  } else if (shape.ring) {
    const [cx, cy, rx, ry, rot, irx, iry] = shape.ring;
    contours.push(ellipsePts(cx, cy, rx, ry, rot ?? 0));
    contours.push(ellipsePts(cx, cy, irx, iry ?? irx, rot ?? 0));
  } else if (shape.arc) {
    const [cx, cy, rx, ry, rot, a0, a1] = shape.arc;
    const cos = Math.cos(((rot ?? 0) * Math.PI) / 180), sin = Math.sin(((rot ?? 0) * Math.PI) / 180);
    const sweep = a1 - a0, steps = Math.max(4, Math.ceil(Math.abs(sweep) / 12));
    const ap = [];
    for (let i = 0; i <= steps; i++) {
      const a = ((a0 + (sweep * i) / steps) * Math.PI) / 180;
      const x = Math.cos(a) * rx, y = Math.sin(a) * (ry ?? rx);
      ap.push([cx + x * cos - y * sin, cy + x * sin + y * cos]);
    }
    contours.push(strokeContour(ap, shape.width ?? 12, true));
  } else if (shape.stroke) {
    contours.push(strokeContour(shape.stroke, shape.width ?? 12, smooth));
  } else {
    throw new Error('Invalid shape');
  }
  for (const h of shape.holes ?? []) contours.push(shapeToContours(h)[0]);
  return contours.map(pts => resample(pts, true));
}

function xform(contours, scale, ox, oy) {
  return contours.map(pts => pts.map(([x, y]) => [x * scale + ox, y * scale + oy]));
}

function fillMask(contours) {
  const mask = new Uint8Array(CELLS);
  const edges = [];
  for (const pts of contours) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (a[1] !== b[1]) edges.push([a[0], a[1], b[0], b[1]]);
    }
  }
  for (let row = 0; row < SIZE; row++) {
    const y = (row + 0.5) / GRID, xs = [];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] * GRID - 0.5));
      const to = Math.min(SIZE - 1, Math.ceil(xs[k + 1] * GRID - 0.5) - 1);
      for (let x = from; x <= to; x++) mask[row * SIZE + x] = 1;
    }
  }
  return mask;
}

function edt1d(src, n, out, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (src[q] + q * q - (src[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (src[q] + q * q - (src[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    out[q] = dx * dx + src[v[k]];
  }
}

function sqDist(mask, val) {
  const g = new Float64Array(CELLS);
  for (let i = 0; i < CELLS; i++) g[i] = mask[i] === val ? 0 : 1e20;
  const line = new Float64Array(SIZE), out = new Float64Array(SIZE);
  const v = new Int32Array(SIZE), z = new Float64Array(SIZE + 1);
  for (let x = 0; x < SIZE; x++) {
    for (let y = 0; y < SIZE; y++) line[y] = g[y * SIZE + x];
    edt1d(line, SIZE, out, v, z);
    for (let y = 0; y < SIZE; y++) g[y * SIZE + x] = out[y];
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) line[x] = g[y * SIZE + x];
    edt1d(line, SIZE, out, v, z);
    for (let x = 0; x < SIZE; x++) g[y * SIZE + x] = out[x];
  }
  return g;
}

function boxBlur(field, r, passes) {
  const tmp = new Float32Array(CELLS), win = r * 2 + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < SIZE; y++) {
      const row = y * SIZE; let sum = 0;
      for (let i = -r; i <= r; i++) sum += field[row + Math.min(SIZE - 1, Math.max(0, i))];
      for (let x = 0; x < SIZE; x++) {
        tmp[row + x] = sum / win;
        sum += field[row + Math.min(SIZE - 1, x + r + 1)] - field[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < SIZE; x++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += tmp[Math.min(SIZE - 1, Math.max(0, i)) * SIZE + x];
      for (let y = 0; y < SIZE; y++) {
        field[y * SIZE + x] = sum / win;
        sum += tmp[Math.min(SIZE - 1, y + r + 1) * SIZE + x] - tmp[Math.max(0, y - r) * SIZE + x];
      }
    }
  }
  return field;
}

function signedDistance(groups) {
  const mask = new Uint8Array(CELLS);
  for (const g of groups) {
    const gm = fillMask(g);
    for (let i = 0; i < CELLS; i++) mask[i] |= gm[i];
  }
  const inside = sqDist(mask, 0), outside = sqDist(mask, 1);
  const f = new Float32Array(CELLS);
  for (let i = 0; i < CELLS; i++) f[i] = (mask[i] ? Math.sqrt(inside[i]) - 0.5 : -(Math.sqrt(outside[i]) - 0.5)) / GRID;
  return boxBlur(f, 1, 2);
}

function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

function simplifyChain(pts, eps) {
  const keep = new Uint8Array(pts.length);
  keep[0] = 1; keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > worst) { worst = d; wi = i; }
    }
    if (worst > eps) { keep[wi] = 1; st.push([a, wi], [wi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function simplifyClosed(pts, eps) {
  if (pts.length < 6) return pts;
  let far = 0, best = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > best) { best = d; far = i; }
  }
  return [...simplifyChain(pts.slice(0, far + 1), eps).slice(0, -1), ...simplifyChain([...pts.slice(far), pts[0]], eps).slice(0, -1)];
}

function traceField(field, minArea = MIN_LOOP_AREA) {
  for (let i = 0; i < SIZE; i++) {
    field[i] = Math.min(field[i], -0.01);
    field[(SIZE - 1) * SIZE + i] = Math.min(field[(SIZE - 1) * SIZE + i], -0.01);
    field[i * SIZE] = Math.min(field[i * SIZE], -0.01);
    field[i * SIZE + SIZE - 1] = Math.min(field[i * SIZE + SIZE - 1], -0.01);
  }
  const adj = new Map();
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b); adj.get(b).push(a);
  };
  for (let y = 0; y < SIZE - 1; y++) {
    for (let x = 0; x < SIZE - 1; x++) {
      const idx = y * SIZE + x;
      const tl = field[idx], tr = field[idx + 1], bl = field[idx + SIZE], br = field[idx + SIZE + 1];
      const code = (tl > 0 ? 8 : 0) | (tr > 0 ? 4 : 0) | (br > 0 ? 2 : 0) | (bl > 0 ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const top = idx * 2, bot = (idx + SIZE) * 2, left = idx * 2 + 1, right = (idx + 1) * 2 + 1;
      switch (code) {
        case 1: case 14: link(left, bot); break;
        case 2: case 13: link(bot, right); break;
        case 3: case 12: link(left, right); break;
        case 4: case 11: link(top, right); break;
        case 6: case 9: link(top, bot); break;
        case 7: case 8: link(left, top); break;
        case 5: if ((tl + tr + bl + br) / 4 > 0) { link(left, top); link(bot, right); } else { link(left, bot); link(top, right); } break;
        case 10: if ((tl + tr + bl + br) / 4 > 0) { link(top, right); link(left, bot); } else { link(left, top); link(bot, right); } break;
      }
    }
  }
  const ptOf = id => {
    const c = id >> 1, x = c % SIZE, y = (c - x) / SIZE;
    if ((id & 1) === 0) { const a = field[c], b = field[c + 1]; return [(x + a / (a - b) + 0.5) / GRID, (y + 0.5) / GRID]; }
    const a = field[c], b = field[c + SIZE]; return [(x + 0.5) / GRID, (y + a / (a - b) + 0.5) / GRID];
  };
  const vis = new Set(), loops = [];
  for (const start of adj.keys()) {
    if (vis.has(start)) continue;
    const loop = []; let prev = -1, cur = start, g = 0;
    while (!vis.has(cur) && g++ < 200000) {
      vis.add(cur); loop.push(ptOf(cur));
      const next = adj.get(cur).find(n => n !== prev && !vis.has(n)) ?? null;
      if (next === null) break;
      prev = cur; cur = next;
    }
    if (loop.length >= 4 && Math.abs(polyArea(loop)) >= minArea) loops.push(simplifyClosed(loop, SIMPLIFY_EPSILON));
  }
  return loops.filter(l => l.length >= 3);
}

function loopsToPath(loops) {
  const parts = [];
  for (const loop of loops) {
    const rnd = [];
    for (const [x, y] of loop) {
      const p = [Math.round(x), Math.round(y)];
      const last = rnd[rnd.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) rnd.push(p);
    }
    if (rnd.length < 3) continue;
    const ds = [];
    for (let i = 1; i < rnd.length; i++) ds.push(`${rnd[i][0] - rnd[i - 1][0]} ${rnd[i][1] - rnd[i - 1][1]}`);
    parts.push(`M${rnd[0][0]} ${rnd[0][1]}l${ds.join(' ')}Z`);
  }
  return parts.join('');
}

function smoothstep(e0, e1, v) { const t = clamp01((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
function statsOf(vals) {
  let sum = 0; for (const v of vals) sum += v;
  const mean = sum / vals.length; let varr = 0;
  for (const v of vals) varr += (v - mean) ** 2;
  return { mean, std: Math.sqrt(varr / vals.length) || 1 };
}
function quantile(sorted, f) { return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(f * sorted.length)))]; }

function lightingField({ signed, maxDepth, centroid, radius, depth, patches, seed, rough, floor, cast }) {
  const puff = Math.min(Math.max(maxDepth * 0.95, 3), 70);
  const h = new Float32Array(CELLS);
  for (let i = 0; i < CELLS; i++) { const t = clamp01(signed[i] / puff); h[i] = Math.sqrt(1 - (1 - t) * (1 - t)) * puff * 0.6; }
  boxBlur(h, Math.max(3, Math.round(puff * 0.25 * GRID)), 3);

  const geo = new Float32Array(CELLS), interior = [], unit = 1 / GRID;
  for (let y = 1; y < SIZE - 1; y++) {
    for (let x = 1; x < SIZE - 1; x++) {
      const i = y * SIZE + x; if (signed[i] <= 0) continue;
      const gx = (h[i + 1] - h[i - 1]) / (2 * unit), gy = (h[i + SIZE] - h[i - SIZE]) / (2 * unit);
      const len = Math.hypot(gx, gy, 1);
      const sh = (-gx * LIGHT_DIRECTION[0] - gy * LIGHT_DIRECTION[1] + LIGHT_DIRECTION[2]) / len - LIGHT_DIRECTION[2];
      const wx = (x + 0.5) / GRID, wy = (y + 0.5) / GRID;
      const broad = ((wx - centroid[0]) / radius) * LIGHT_2D[0] + ((wy - centroid[1]) / radius) * LIGHT_2D[1];
      geo[i] = (sh > 0 ? sh * 1.6 : sh * 4.2) + broad * 0.9;
      if (signed[i] > floor) interior.push(geo[i]);
    }
  }
  const gStat = statsOf(interior.length ? interior : [0, 1]);
  const wxN = noiseField(hashSeed(seed, 'wx'), [[Math.max(10, radius * 0.45), 1]]);
  const wyN = noiseField(hashSeed(seed, 'wy'), [[Math.max(10, radius * 0.45), 1]]);
  const ws = Math.max(3, radius * 0.22) * GRID;
  const blotch = new Float32Array(CELLS);
  const octs = [
    [Math.max(11, radius * 0.42), 1],
    [Math.max(5.5, radius * 0.19), 0.75],
    [Math.max(2.8, radius * 0.09), 0.38],
  ].map(([wl, amp], idx) => ({ n: makeNoise(hashSeed(seed, 'bl', idx)), f: 1 / (wl * GRID), amp }));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x; if (signed[i] <= 0) continue;
      const sx = x + wxN[i] * ws, sy = y + wyN[i] * ws;
      let t = 0; for (const o of octs) t += o.amp * o.n(sx * o.f, sy * o.f);
      blotch[i] = t;
    }
  }
  const bVals = []; for (let i = 0; i < CELLS; i++) if (signed[i] > floor) bVals.push(blotch[i]);
  const bStat = statsOf(bVals.length ? bVals : [0, 1]);
  const tex = rough ** 0.5;
  const lit = new Float32Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    if (signed[i] <= 0) continue;
    lit[i] = ((geo[i] - gStat.mean) / gStat.std) * depth * 0.62 + ((blotch[i] - bStat.mean) / bStat.std) * tex;
  }
  boxBlur(lit, 1, 2);
  const vals = []; for (let i = 0; i < CELLS; i++) if (signed[i] > floor) vals.push(lit[i]);
  const st = statsOf(vals.length ? vals : [0, 1]);
  if (cast) for (let i = 0; i < CELLS; i++) if (signed[i] > 0) lit[i] -= cast[i] * 3.4 * st.std;
  for (const p of patches) {
    const ps = signedDistance([p.contours]);
    for (let i = 0; i < CELLS; i++) { const soft = smoothstep(-2, 5, ps[i]); if (soft > 0) lit[i] += p.strength * st.std * soft; }
  }
  return lit;
}

function bandCuts(lit, signed, floor) {
  const vals = []; for (let i = 0; i < CELLS; i++) if (signed[i] > floor) vals.push(lit[i]);
  const s = Float32Array.from(vals).sort();
  const ls = [LIGHT_SHARE[0] + LIGHT_SHARE[1] + LIGHT_SHARE[2], LIGHT_SHARE[1] + LIGHT_SHARE[2], LIGHT_SHARE[2]];
  return {
    light: ls.map(sh => quantile(s, 1 - sh)),
    shadow1: quantile(s, SHADE_SHARE[0] + SHADE_SHARE[1] + SHADE_SHARE[2]),
    shadow2: quantile(s, SHADE_SHARE[1] + SHADE_SHARE[2]),
    shadow3: quantile(s, SHADE_SHARE[2]),
  };
}

function expandFace(face) {
  const sz = face.size ?? 1, gap = face.gap ?? 34, eye = face.eye ?? '#261c18', blush = face.blush ?? '#f49aa6';
  const out = [];
  if (face.blush !== false) {
    for (const s of [-1, 1]) out.push({ fill: blush, shape: { ellipse: [face.cx + s * (gap / 2 + 12 * sz), face.cy + 10 * sz, 7.5 * sz, 5 * sz, 0] } });
  }
  for (const s of [-1, 1]) out.push({ fill: eye, shape: { ellipse: [face.cx + s * (gap / 2), face.cy, 4.5 * sz, 7 * sz, s * -10] } });
  if (face.smile) {
    out.push({ fill: eye, shape: { arc: [face.cx, face.cy + 6 * sz, 9 * sz, 7 * sz, 0, 22, 158], width: 4 * sz } });
  }
  return out;
}

function buildSticker(spec) {
  const seed = spec.seed ?? 11, rough = spec.rough ?? 1.05;
  const partContours = spec.parts.map(p => (Array.isArray(p.shape) ? p.shape : [p.shape]).map(shapeToContours));
  const detailEntries = [...(spec.details ?? []), ...(spec.face ? expandFace(spec.face) : [])];
  const detailContours = detailEntries.map(d => [shapeToContours(d.shape)]);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of [...partContours, ...detailContours].flat()) {
    for (const pts of c) for (const [x, y] of pts) {
      if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }
  }
  const w = maxX - minX, h = maxY - minY;
  const scale = Math.min((CANVAS - FIT_MARGIN * 2) / w, (CANVAS - FIT_MARGIN * 2) / h);
  const ox = CANVAS / 2 - ((minX + maxX) / 2) * scale;
  const oy = CANVAS / 2 - ((minY + maxY) / 2) * scale;

  const layers = [];
  const silhouette = new Float32Array(CELLS).fill(-1e3);

  spec.parts.forEach((part, pi) => {
    const groups = partContours[pi].map(g => xform(g, scale, ox, oy));
    const pal = { ...toneRamp(part.base), ...(part.palette ?? {}) };
    const outline = (part.outline ?? 5.5) * scale;
    const depth = part.depth ?? 1;
    const pSeed = hashSeed(seed, pi);
    const signed = signedDistance(groups);
    const jitter = noiseField(hashSeed(pSeed, 'edge'), [
      [22, 1.0 * rough], [9, 0.7 * rough], [4, 0.55 * rough], [1.8, 0.36 * rough],
    ]);
    const edged = new Float32Array(CELLS);
    let maxD = 0, area = 0, sx = 0, sy = 0;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x;
        edged[i] = signed[i] + jitter[i];
        if (signed[i] > 0) { if (signed[i] > maxD) maxD = signed[i]; area++; sx += x; sy += y; }
      }
    }
    const centroid = [(sx / area + 0.5) / GRID, (sy / area + 0.5) / GRID];
    const radius = Math.max(8, Math.sqrt(area / (GRID * GRID) / Math.PI));
    for (let i = 0; i < CELLS; i++) silhouette[i] = Math.max(silhouette[i], edged[i]);

    const patches = [
      ...(part.light ?? []).map(lp => ({ contours: xform(shapeToContours(lp.shape), scale, ox, oy), strength: LIGHT_PATCH[Math.min(2, (lp.tone ?? 1) - 1)] })),
      ...(part.shade ?? []).map(sp => ({ contours: xform(shapeToContours(sp.shape), scale, ox, oy), strength: -SHADE_PATCH[Math.min(2, (sp.tone ?? 1) - 1)] })),
    ];

    const fNoise = noiseField(hashSeed(pSeed, 'fringe'), [[18, 0.5], [6, 0.34], [2.6, 0.18]]);
    const fringe = part.fringe ?? (hexToHsl(part.base)[2] < 0.28 ? 0 : DEFAULT_FRINGE);
    const inner = new Float32Array(CELLS);
    for (let i = 0; i < CELLS; i++) inner[i] = edged[i] - fringe * scale * Math.max(0.1, 0.8 + fNoise[i]);
    if (fringe > 0) layers.push({ fill: pal.halo, field: edged, keepSmall: false });
    layers.push({ fill: part.base, field: fringe > 0 ? inner : edged, keepSmall: false });

    const floor = Math.max(1, outline * 1.1);
    if (depth > 0 || patches.length > 0) {
      let cast = null;
      const later = partContours.slice(pi + 1).flat().map(g => xform(g, scale, ox, oy));
      if (later.length && part.castShadow !== false) {
        const fs = signedDistance(later);
        cast = new Float32Array(CELLS);
        const sxOff = Math.round(3 * GRID), syOff = Math.round(5 * GRID), reach = 14 * scale;
        for (let y = syOff; y < SIZE; y++) {
          for (let x = sxOff; x < SIZE; x++) {
            const out = -fs[(y - syOff) * SIZE + (x - sxOff)];
            cast[y * SIZE + x] = out <= 0 ? 1 : out < reach ? (1 - out / reach) ** 1.4 : 0;
          }
        }
      }
      const lit = lightingField({ signed, maxDepth: maxD, centroid, radius, depth, patches, seed: pSeed, rough, floor, cast });
      const litSmooth = boxBlur(Float32Array.from(lit), 5, 2);
      const cuts = bandCuts(lit, signed, floor);
      const lCuts = bandCuts(litSmooth, signed, floor).light;
      const bands = [
        { fill: pal.shadow1, fn: i => cuts.shadow1 - lit[i] },
        { fill: pal.shadow2, fn: i => cuts.shadow2 - lit[i] },
        { fill: pal.shadow3, fn: i => cuts.shadow3 - lit[i] },
        { fill: pal.light1, minArea: 36, fn: i => Math.min(litSmooth[i] - lCuts[0], (signed[i] - floor - 4) * 0.5) },
        { fill: pal.light2, minArea: 36, fn: i => Math.min(litSmooth[i] - lCuts[1], (signed[i] - floor - 7) * 0.5) },
        { fill: pal.light3, minArea: 36, fn: i => Math.min(litSmooth[i] - lCuts[2], (signed[i] - floor - 10) * 0.5) },
      ];
      for (const b of bands) {
        const f = new Float32Array(CELLS);
        for (let i = 0; i < CELLS; i++) f[i] = Math.min(inner[i], b.fn(i) * 40);
        layers.push({ fill: b.fill, field: f, keepSmall: false, minArea: b.minArea ?? 6 });
      }

      if (part.accent ?? (radius >= ACCENT_MIN_RADIUS)) {
        const anc = Array.isArray(part.accentAt)
          ? [part.accentAt[0] * scale + ox, part.accentAt[1] * scale + oy]
          : [centroid[0] + LIGHT_2D[0] * radius * 0.3, centroid[1] + LIGHT_2D[1] * radius * 0.28];
        const an = noiseField(hashSeed(pSeed, 'acc'), [[radius * 0.9, 0.36], [radius * 0.34, 0.24], [radius * 0.14, 0.1]]);
        const sc = new Float32Array(CELLS), vals = [];
        for (let y = 0; y < SIZE; y++) {
          for (let x = 0; x < SIZE; x++) {
            const i = y * SIZE + x;
            if (signed[i] <= floor) { sc[i] = -1e3; continue; }
            const d = Math.hypot((x + 0.5) / GRID - anc[0], (y + 0.5) / GRID - anc[1]) / radius;
            sc[i] = an[i] - d * 1.5; vals.push(sc[i]);
          }
        }
        if (vals.length) {
          const cut = quantile(Float32Array.from(vals).sort(), 1 - ACCENT_SHARE);
          const f = new Float32Array(CELLS);
          for (let i = 0; i < CELLS; i++) f[i] = Math.min(inner[i], (sc[i] - cut) * 40);
          layers.push({ fill: pal.accent, field: f, keepSmall: false });
        }
      }

      if (outline > 0) {
        const rn = noiseField(hashSeed(pSeed, 'r1'), [[24, 0.34], [9, 0.26], [3.4, 0.14]]);
        const dn = noiseField(hashSeed(pSeed, 'r2'), [[20, 0.55], [8, 0.4], [3, 0.18]]);
        const r1 = new Float32Array(CELLS), r2 = new Float32Array(CELLS);
        for (let y = 0; y < SIZE; y++) {
          for (let x = 0; x < SIZE; x++) {
            const i = y * SIZE + x, wx = (x + 0.5) / GRID, wy = (y + 0.5) / GRID;
            const side = Math.max(-1, Math.min(1, ((wx - centroid[0]) / radius) * -LIGHT_2D[0] + ((wy - centroid[1]) / radius) * -LIGHT_2D[1]));
            const w1 = outline * 0.78 * Math.max(0, 0.55 + rn[i] * 1.5 + 1.3 * side);
            const w2 = outline * 0.62 * Math.max(0, -0.1 + dn[i] * 1.2 + 1.5 * side);
            r1[i] = Math.min(inner[i], w1 - inner[i]);
            r2[i] = Math.min(inner[i], w2 - inner[i]);
          }
        }
        layers.push({ fill: pal.outline1, field: r1, keepSmall: false });
        layers.push({ fill: pal.outline2, field: r2, keepSmall: false });
      }
    } else if (outline > 0) {
      const r1 = new Float32Array(CELLS);
      for (let i = 0; i < CELLS; i++) r1[i] = Math.min(inner[i], outline * 0.8 - inner[i]);
      layers.push({ fill: pal.outline1, field: r1, keepSmall: false });
    }
  });

  detailEntries.forEach((det, idx) => {
    const groups = detailContours[idx].map(g => xform(g, scale, ox, oy));
    const signed = signedDistance(groups);
    const j = noiseField(hashSeed(seed, 'det', idx), [[7, 0.45 * rough], [3, 0.3 * rough], [1.6, 0.16 * rough]]);
    const f = new Float32Array(CELLS);
    for (let i = 0; i < CELLS; i++) f[i] = signed[i] + j[i];
    layers.push({ fill: det.fill, field: f, keepSmall: true });
  });

  const finalLayers = [];
  for (const l of layers) {
    const d = loopsToPath(traceField(l.field, l.keepSmall ? 0.8 : (l.minArea ?? MIN_LOOP_AREA)));
    if (d) finalLayers.push({ fill: l.fill, d });
  }
  const inkD = loopsToPath(traceField(silhouette));
  return { layers: finalLayers, d: inkD };
}

/* 16 Custom BakaitiWrapped Sticker Specs */
const SPECS = [
  {
    id: 'chai-kulhad',
    label: 'Cutting Chai',
    cat: 'food',
    seed: 101,
    parts: [
      { base: '#f0e7d5', depth: 0.4, outline: 3, shape: { stroke: [[102, 72], [94, 52], [110, 32], [102, 16]], width: 12 } },
      { base: '#f0e7d5', depth: 0.4, outline: 3, shape: { stroke: [[148, 68], [160, 48], [142, 28], [152, 14]], width: 11 } },
      { base: '#c96a3b', depth: 1.2, outline: 6, shape: { poly: [[62, 84], [194, 84], [174, 224], [82, 224]] } },
      { base: '#d9814e', depth: 0.9, outline: 5, shape: { ellipse: [128, 86, 70, 22, 0] } },
      { base: '#4ea854', depth: 0.8, outline: 4, shape: { ellipse: [152, 78, 16, 9, -22] } },
    ],
    details: [
      { fill: '#8a4c28', shape: { ellipse: [128, 86, 56, 14, 0] } },
      { fill: '#e8c391', shape: { ellipse: [128, 88, 44, 9, 0] } },
      { fill: '#2c1d16', shape: { stroke: [[86, 122], [170, 122]], width: 4 } },
      { fill: '#2c1d16', shape: { stroke: [[89, 134], [167, 134]], width: 4 } },
    ],
    face: { cx: 128, cy: 170, gap: 36, size: 1.05, smile: true, blush: '#eb8f75' },
  },
  {
    id: 'dhol-drum',
    label: 'Dhol Drops',
    cat: 'party',
    seed: 202,
    parts: [
      { base: '#b87638', depth: 0.8, outline: 4, shape: { stroke: [[48, 40], [186, 184]], width: 13 } },
      { base: '#b87638', depth: 0.8, outline: 4, shape: { stroke: [[204, 42], [68, 184]], width: 13 } },
      { base: '#eb9628', depth: 1.25, outline: 6, shape: { rect: [42, 76, 172, 114, 34, -8] } },
      { base: '#7d3a1f', depth: 0.9, outline: 5, shape: { ellipse: [54, 138, 24, 56, -8] } },
      { base: '#7d3a1f', depth: 0.9, outline: 5, shape: { ellipse: [202, 124, 24, 56, -8] } },
      { base: '#f7ead2', depth: 0.85, outline: 5, shape: { ellipse: [205, 124, 16, 46, -8] } },
    ],
    details: [
      { fill: '#d94432', shape: { stroke: [[66, 92], [102, 174], [138, 86], [174, 170], [192, 92]], width: 7 } },
      { fill: '#ffd84d', shape: { stroke: [[64, 174], [102, 88], [138, 174], [174, 86]], width: 6 } },
    ],
  },
  {
    id: 'trophy-cup',
    label: 'Group Trophy',
    cat: 'party',
    seed: 303,
    parts: [
      { base: '#f2b824', depth: 0.9, outline: 4.5, shape: { arc: [56, 92, 34, 34, 0, 95, 275], width: 15 } },
      { base: '#f2b824', depth: 0.9, outline: 4.5, shape: { arc: [200, 92, 34, 34, 0, -95, 85], width: 15 } },
      { base: '#342c28', depth: 1.0, outline: 5, shape: { rect: [74, 198, 108, 38, 10, 0] } },
      { base: '#ffd23f', depth: 1.25, outline: 6, shape: { poly: [[58, 36], [198, 36], [182, 142], [128, 166], [74, 142]] } },
      { base: '#e69b1c', depth: 1.0, outline: 5, shape: { rect: [110, 152, 36, 48, 8, 0] } },
    ],
    details: [
      { fill: '#e84836', shape: { star: [128, 92, 27, 13, 5, -90] } },
      { fill: '#ffd84d', shape: { ellipse: [128, 217, 26, 7, 0] } },
    ],
  },
  {
    id: 'chat-lol',
    label: 'Main Thread',
    cat: 'vibes',
    seed: 404,
    parts: [
      { base: '#2db566', depth: 1.2, outline: 6, shape: { rect: [26, 38, 204, 148, 44, -3] } },
      { base: '#2db566', depth: 1.1, outline: 5, shape: { poly: [[54, 162], [44, 224], [104, 178]] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { ellipse: [78, 112, 13, 13, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [128, 109, 13, 13, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [178, 106, 13, 13, 0] } },
      { fill: '#ffd84d', shape: { star: [198, 44, 20, 9, 4, 12] } },
    ],
  },
  {
    id: 'night-owl',
    label: '3 AM Owl',
    cat: 'doodles',
    seed: 505,
    parts: [
      { base: '#624da3', depth: 1.2, outline: 6, shape: { ellipse: [128, 142, 74, 82, 0] } },
      { base: '#513c8f', depth: 1.0, outline: 4.5, shape: { poly: [[64, 72], [48, 34], [96, 56]] } },
      { base: '#513c8f', depth: 1.0, outline: 4.5, shape: { poly: [[192, 72], [208, 34], [160, 56]] } },
      { base: '#b2a1e3', depth: 0.9, outline: 4.5, shape: { ellipse: [128, 168, 44, 46, 0] } },
      { base: '#fff8e6', depth: 0.8, outline: 4, shape: { ellipse: [94, 106, 26, 26, 0] } },
      { base: '#fff8e6', depth: 0.8, outline: 4, shape: { ellipse: [162, 106, 26, 26, 0] } },
      { base: '#ffd84d', depth: 0.9, outline: 3.5, shape: { arc: [216, 40, 17, 17, -25, -55, 125], width: 11 } },
    ],
    details: [
      { fill: '#1f1c18', shape: { ellipse: [94, 106, 10, 10, 0] } },
      { fill: '#1f1c18', shape: { ellipse: [162, 106, 10, 10, 0] } },
      { fill: '#f59e0b', shape: { poly: [[116, 122], [140, 122], [128, 142]] } },
      { fill: '#f59e0b', shape: { stroke: [[92, 222], [104, 232]], width: 10 } },
      { fill: '#f59e0b', shape: { stroke: [[164, 222], [152, 232]], width: 10 } },
    ],
  },
  {
    id: 'mirchi-flame',
    label: 'Spicy Roasts',
    cat: 'vibes',
    seed: 606,
    parts: [
      { base: '#e84836', depth: 1.2, outline: 6, shape: { poly: [[124, 24], [180, 92], [198, 152], [168, 214], [104, 224], [58, 178], [72, 106], [102, 74]] } },
      { base: '#ff922e', depth: 1.0, outline: 4, shape: { poly: [[128, 92], [166, 148], [148, 202], [102, 204], [84, 156]] } },
      { base: '#ffd84d', depth: 0.9, outline: 3.5, shape: { ellipse: [126, 172, 24, 30, 0] } },
    ],
    details: [
      { fill: '#3aa655', shape: { stroke: [[124, 26], [136, 12]], width: 11 } },
      { fill: '#ffd84d', shape: { star: [56, 72, 16, 7, 4, 0] } },
    ],
  },
  {
    id: 'meme-crown',
    label: 'Crown The Legend',
    cat: 'party',
    seed: 707,
    parts: [
      { base: '#f7c12c', depth: 1.25, outline: 6, shape: { poly: [[30, 82], [74, 134], [128, 52], [182, 134], [226, 82], [208, 202], [48, 202]] } },
      { base: '#e08e16', depth: 0.9, outline: 4, shape: { rect: [46, 174, 164, 28, 10, -1] } },
    ],
    details: [
      { fill: '#e63b3b', shape: { ellipse: [128, 188, 11, 11, 0] } },
      { fill: '#2bb3c0', shape: { ellipse: [80, 188, 9, 9, 0] } },
      { fill: '#3b82f6', shape: { ellipse: [176, 188, 9, 9, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [128, 54, 11, 11, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [32, 82, 10, 10, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [224, 82, 10, 10, 0] } },
    ],
  },
  {
    id: 'clapper-reel',
    label: 'Crew Movie',
    cat: 'party',
    seed: 808,
    parts: [
      { base: '#2e2926', depth: 1.15, outline: 5.5, shape: { rect: [36, 98, 184, 122, 16, 2] } },
      { base: '#3d3733', depth: 1.0, outline: 5, shape: { rect: [32, 54, 182, 34, 10, -12] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { poly: [[58, 70], [82, 65], [92, 92], [68, 97]] } },
      { fill: '#ffd84d', shape: { poly: [[110, 58], [134, 53], [144, 80], [120, 85]] } },
      { fill: '#fff8e6', shape: { poly: [[162, 46], [186, 41], [196, 68], [172, 73]] } },
      { fill: '#ffd84d', shape: { star: [128, 162, 34, 15, 5, -90] } },
    ],
  },
  {
    id: 'golden-star',
    label: 'MVP Badge',
    cat: 'doodles',
    seed: 909,
    parts: [
      { base: '#ffd43b', depth: 1.25, outline: 6, shape: { star: [128, 132, 106, 52, 5, -92] } },
    ],
    face: { cx: 128, cy: 136, gap: 32, size: 1.0, smile: true, blush: '#f28b79' },
  },
  {
    id: 'loop-arrow',
    label: 'Drop Cue',
    cat: 'doodles',
    seed: 1010,
    parts: [
      { base: '#ff6b4a', depth: 1.0, outline: 4.5, shape: { stroke: [[40, 56], [96, 42], [136, 86], [108, 136], [76, 104], [116, 78], [176, 118], [196, 198]], width: 17 } },
      { base: '#ff6b4a', depth: 1.0, outline: 4.5, shape: { poly: [[160, 174], [218, 168], [202, 224]] } },
    ],
  },
  {
    id: 'till-receipt',
    label: 'Till Receipt',
    cat: 'vibes',
    seed: 1111,
    parts: [
      { base: '#f7f1e3', depth: 1.0, outline: 5, shape: { poly: [[56, 30], [74, 42], [92, 28], [110, 42], [128, 28], [146, 42], [164, 28], [182, 42], [200, 30], [200, 224], [182, 212], [164, 226], [146, 212], [128, 226], [110, 212], [92, 226], [74, 212], [56, 224]] } },
    ],
    details: [
      { fill: '#e84836', shape: { rect: [74, 58, 108, 16, 4, 0] } },
      { fill: '#2c2724', shape: { stroke: [[76, 98], [156, 98]], width: 7 } },
      { fill: '#2c2724', shape: { stroke: [[76, 122], [176, 122]], width: 7 } },
      { fill: '#2c2724', shape: { stroke: [[76, 146], [140, 146]], width: 7 } },
      { fill: '#ffd84d', shape: { rect: [74, 170, 108, 22, 5, 0] } },
    ],
  },
  {
    id: 'offline-lock',
    label: '100% On-Device',
    cat: 'vibes',
    seed: 1212,
    parts: [
      { base: '#a5b3bd', depth: 0.9, outline: 4.5, shape: { arc: [128, 92, 46, 54, 0, 180, 360], width: 20 } },
      { base: '#2ab573', depth: 1.25, outline: 6, shape: { rect: [48, 102, 160, 122, 26, 0] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { ellipse: [128, 152, 15, 15, 0] } },
      { fill: '#ffd84d', shape: { poly: [[120, 158], [136, 158], [140, 192], [116, 192]] } },
    ],
  },
  {
    id: 'seen-ghost',
    label: 'Seen-Zoned',
    cat: 'vibes',
    seed: 1313,
    parts: [
      { base: '#e4ebf5', depth: 1.15, outline: 5.5, shape: { poly: [[52, 128], [62, 58], [128, 32], [194, 58], [204, 128], [208, 212], [178, 190], [152, 218], [128, 190], [104, 218], [78, 190], [48, 212]] } },
    ],
    details: [
      { fill: '#f29aa8', shape: { ellipse: [80, 126, 11, 7, 0] } },
      { fill: '#f29aa8', shape: { ellipse: [176, 126, 11, 7, 0] } },
      { fill: '#22201d', shape: { ellipse: [104, 106, 8, 11, 0] } },
      { fill: '#22201d', shape: { ellipse: [152, 106, 8, 11, 0] } },
      { fill: '#2563eb', shape: { stroke: [[94, 152], [107, 165], [132, 138]], width: 7 } },
      { fill: '#3b82f6', shape: { stroke: [[116, 152], [129, 165], [156, 138]], width: 7 } },
    ],
  },
  {
    id: 'megaphone-banter',
    label: 'Voice Notes',
    cat: 'vibes',
    seed: 1414,
    parts: [
      { base: '#342e2a', depth: 1.0, outline: 4.5, shape: { rect: [74, 146, 30, 62, 10, -14] } },
      { base: '#f05a47', depth: 1.25, outline: 6, shape: { poly: [[36, 104], [168, 44], [186, 184], [44, 144]] } },
      { base: '#ffd84d', depth: 0.9, outline: 4.5, shape: { ellipse: [178, 114, 22, 66, -8] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { stroke: [[208, 86], [234, 70]], width: 10 } },
      { fill: '#ffd84d', shape: { stroke: [[212, 116], [240, 118]], width: 10 } },
      { fill: '#ffd84d', shape: { stroke: [[206, 146], [232, 164]], width: 10 } },
    ],
  },
  {
    id: 'cool-shades',
    label: 'No Cap 2026',
    cat: 'party',
    seed: 1515,
    parts: [
      { base: '#262320', depth: 1.15, outline: 5, shape: { rect: [22, 86, 98, 72, 16, -4] } },
      { base: '#262320', depth: 1.15, outline: 5, shape: { rect: [136, 78, 98, 72, 16, -4] } },
      { base: '#262320', depth: 1.0, outline: 4, shape: { rect: [108, 98, 40, 18, 6, -4] } },
    ],
    details: [
      { fill: '#4fd1ff', shape: { rect: [36, 98, 70, 48, 9, -4] } },
      { fill: '#ff6ba3', shape: { rect: [150, 90, 70, 48, 9, -4] } },
      { fill: '#fff8e6', shape: { stroke: [[48, 110], [72, 134]], width: 7 } },
      { fill: '#fff8e6', shape: { stroke: [[162, 102], [186, 126]], width: 7 } },
    ],
  },
  {
    id: 'lightning-bolt',
    label: '0.4s Replies',
    cat: 'vibes',
    seed: 1616,
    parts: [
      { base: '#ffd230', depth: 1.25, outline: 6, shape: { poly: [[148, 18], [64, 132], [122, 132], [96, 238], [192, 114], [136, 114]] } },
    ],
    details: [
      { fill: '#ff6b4a', shape: { poly: [[138, 46], [92, 120], [126, 120], [116, 196], [164, 124], [128, 124]] } },
    ],
  },
  {
    id: 'camera-snap',
    label: 'Story Snap',
    cat: 'party',
    seed: 1717,
    parts: [
      { base: '#f7f1e3', depth: 1.0, outline: 5, shape: { rect: [36, 54, 184, 144, 24, -4] } },
      { base: '#4ea8de', depth: 1.15, outline: 5, shape: { rect: [42, 60, 172, 76, 18, -4] } },
      { base: '#2c2926', depth: 1.2, outline: 5, shape: { ellipse: [128, 126, 36, 36, 0] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { rect: [164, 74, 26, 18, 5, -4] } },
      { fill: '#48bfe3', shape: { ellipse: [128, 126, 20, 20, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [119, 117, 7, 7, 0] } },
      { fill: '#e84836', shape: { stroke: [[124, 168], [124, 196]], width: 10 } },
      { fill: '#ffd84d', shape: { stroke: [[136, 167], [136, 195]], width: 10 } },
      { fill: '#2db566', shape: { stroke: [[148, 166], [148, 194]], width: 10 } },
    ],
  },
  {
    id: 'chai-biscuit',
    label: 'Biscuit Break',
    cat: 'food',
    seed: 1818,
    parts: [
      { base: '#e09f4c', depth: 1.2, outline: 6, shape: { rect: [38, 62, 180, 132, 26, 6] } },
    ],
    details: [
      { fill: '#b87628', shape: { ellipse: [68, 92, 6, 6, 0] } },
      { fill: '#b87628', shape: { ellipse: [188, 102, 6, 6, 0] } },
      { fill: '#b87628', shape: { ellipse: [62, 160, 6, 6, 0] } },
      { fill: '#b87628', shape: { ellipse: [180, 170, 6, 6, 0] } },
    ],
    face: { cx: 128, cy: 132, gap: 40, size: 1.05, smile: true, blush: '#eb836e' },
  },
  {
    id: 'rocket-send',
    label: 'Spam Streak',
    cat: 'party',
    seed: 1919,
    parts: [
      { base: '#ff942e', depth: 1.0, outline: 4, shape: { poly: [[96, 168], [128, 232], [160, 168]] } },
      { base: '#ffd84d', depth: 0.9, outline: 3.5, shape: { poly: [[112, 170], [128, 212], [144, 170]] } },
      { base: '#e84836', depth: 1.1, outline: 5, shape: { poly: [[64, 130], [88, 168], [94, 114]] } },
      { base: '#e84836', depth: 1.1, outline: 5, shape: { poly: [[192, 130], [168, 168], [162, 114]] } },
      { base: '#f7f1e3', depth: 1.25, outline: 6, shape: { poly: [[128, 24], [172, 92], [164, 172], [92, 172], [84, 92]] } },
      { base: '#e84836', depth: 1.05, outline: 4.5, shape: { poly: [[128, 24], [156, 70], [100, 70]] } },
    ],
    details: [
      { fill: '#3b82f6', shape: { ellipse: [128, 112, 22, 22, 0] } },
      { fill: '#fff8e6', shape: { ellipse: [120, 105, 7, 7, 0] } },
    ],
  },
  {
    id: 'sparkles-burst',
    label: 'Pure Magic',
    cat: 'doodles',
    seed: 2020,
    parts: [
      { base: '#ffd43b', depth: 1.2, outline: 5.5, shape: { star: [108, 128, 72, 22, 4, 0] } },
      { base: '#ff6b4a', depth: 1.1, outline: 4.5, shape: { star: [192, 74, 42, 14, 4, 12] } },
      { base: '#32b566', depth: 1.1, outline: 4.5, shape: { star: [188, 186, 36, 12, 4, -8] } },
    ],
  },
  {
    id: 'samosa-snack',
    label: 'Hot Samosa',
    cat: 'food',
    seed: 2121,
    parts: [
      { base: '#2eb866', depth: 0.9, outline: 4, shape: { ellipse: [176, 198, 42, 20, -6] } },
      { base: '#e59938', depth: 1.25, outline: 6, shape: { poly: [[124, 34], [214, 188], [40, 196]] } },
    ],
    details: [
      { fill: '#9c5218', shape: { ellipse: [96, 114, 5, 5, 0] } },
      { fill: '#9c5218', shape: { ellipse: [152, 120, 6, 5, 0] } },
      { fill: '#9c5218', shape: { ellipse: [72, 166, 5, 6, 0] } },
    ],
    face: { cx: 126, cy: 146, gap: 34, size: 1.0, smile: true, blush: '#eb836e' },
  },
  {
    id: 'chai-kettle',
    label: 'Tapri Kettle',
    cat: 'food',
    seed: 2222,
    parts: [
      { base: '#2a9d8f', depth: 0.9, outline: 4.5, shape: { arc: [128, 76, 54, 46, 0, 185, 355], width: 14 } },
      { base: '#2a9d8f', depth: 1.05, outline: 5, shape: { poly: [[166, 126], [228, 92], [232, 112], [176, 156]] } },
      { base: '#34b3a4', depth: 1.25, outline: 6, shape: { poly: [[62, 108], [190, 108], [202, 212], [50, 212]] } },
      { base: '#ffd84d', depth: 1.0, outline: 4.5, shape: { ellipse: [126, 98, 38, 12, 0] } },
      { base: '#e84836', depth: 0.9, outline: 4, shape: { ellipse: [126, 82, 14, 12, 0] } },
    ],
    face: { cx: 126, cy: 162, gap: 36, size: 1.0, smile: true, blush: '#f497aa' },
  },
  {
    id: 'pizza-slice',
    label: 'Split The Bill',
    cat: 'food',
    seed: 2323,
    parts: [
      { base: '#d98636', depth: 1.1, outline: 5.5, shape: { rect: [42, 34, 172, 36, 18, -2] } },
      { base: '#ffd23f', depth: 1.2, outline: 6, shape: { poly: [[48, 62], [206, 58], [128, 224]] } },
    ],
    details: [
      { fill: '#e13b3b', shape: { ellipse: [104, 102, 16, 15, 0] } },
      { fill: '#e13b3b', shape: { ellipse: [152, 114, 15, 14, 0] } },
      { fill: '#e13b3b', shape: { ellipse: [126, 162, 13, 13, 0] } },
      { fill: '#3aa655', shape: { ellipse: [130, 82, 10, 6, 25] } },
    ],
  },
  {
    id: 'coffee-mug',
    label: 'Late Night Brew',
    cat: 'food',
    seed: 2424,
    parts: [
      { base: '#f0e7d5', depth: 0.4, outline: 3, shape: { stroke: [[102, 62], [94, 42], [112, 22]], width: 11 } },
      { base: '#f0e7d5', depth: 0.4, outline: 3, shape: { stroke: [[144, 60], [154, 40], [138, 20]], width: 11 } },
      { base: '#3ec48f', depth: 0.9, outline: 4.5, shape: { arc: [182, 148, 28, 32, 0, -90, 90], width: 15 } },
      { base: '#3ec48f', depth: 1.25, outline: 6, shape: { rect: [56, 86, 128, 132, 24, 0] } },
      { base: '#59341d', depth: 0.85, outline: 4.5, shape: { ellipse: [120, 90, 56, 18, 0] } },
    ],
    face: { cx: 120, cy: 154, gap: 36, size: 1.0, smile: true, blush: '#f497aa' },
  },
  {
    id: 'popcorn-tub',
    label: 'Drama Watcher',
    cat: 'food',
    seed: 2525,
    parts: [
      { base: '#ffe066', depth: 1.0, outline: 4.5, shape: { ellipse: [90, 74, 28, 26, 0] } },
      { base: '#fff5d6', depth: 1.0, outline: 4.5, shape: { ellipse: [128, 60, 32, 28, 0] } },
      { base: '#ffe066', depth: 1.0, outline: 4.5, shape: { ellipse: [166, 76, 26, 24, 0] } },
      { base: '#e84836', depth: 1.25, outline: 6, shape: { poly: [[62, 96], [194, 96], [174, 224], [82, 224]] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { poly: [[88, 100], [108, 100], [104, 220], [88, 220]] } },
      { fill: '#fff8e6', shape: { poly: [[148, 100], [168, 100], [164, 220], [148, 220]] } },
      { fill: '#ffd84d', shape: { rect: [72, 134, 112, 42, 10, 0] } },
    ],
    face: { cx: 128, cy: 154, gap: 34, size: 0.9, smile: true, blush: '#f497aa' },
  },
  {
    id: 'alarm-clock',
    label: '2 PM Wakeup',
    cat: 'vibes',
    seed: 2626,
    parts: [
      { base: '#ffd84d', depth: 1.0, outline: 4.5, shape: { ellipse: [66, 60, 28, 22, -32] } },
      { base: '#ffd84d', depth: 1.0, outline: 4.5, shape: { ellipse: [190, 60, 28, 22, 32] } },
      { base: '#e84836', depth: 1.25, outline: 6, shape: { ellipse: [128, 138, 76, 76, 0] } },
      { base: '#fff8e6', depth: 0.8, outline: 4, shape: { ellipse: [128, 138, 54, 54, 0] } },
    ],
    details: [
      { fill: '#22201d', shape: { stroke: [[128, 138], [128, 104]], width: 9 } },
      { fill: '#22201d', shape: { stroke: [[128, 138], [156, 152]], width: 8 } },
      { fill: '#e84836', shape: { stroke: [[72, 208], [60, 228]], width: 13 } },
      { fill: '#e84836', shape: { stroke: [[184, 208], [196, 228]], width: 13 } },
    ],
  },
  {
    id: 'battery-low',
    label: '1% At 3 AM',
    cat: 'vibes',
    seed: 2727,
    parts: [
      { base: '#342e2a', depth: 0.9, outline: 4, shape: { rect: [104, 26, 48, 22, 7, 0] } },
      { base: '#342e2a', depth: 1.2, outline: 5.5, shape: { rect: [68, 44, 120, 186, 22, 0] } },
      { base: '#f5efe0', depth: 0.8, outline: 3.5, shape: { rect: [82, 58, 92, 158, 14, 0] } },
      { base: '#e84836', depth: 1.0, outline: 4, shape: { rect: [90, 174, 76, 34, 8, 0] } },
    ],
    face: { cx: 128, cy: 118, gap: 32, size: 0.95, smile: false, blush: '#f497aa' },
  },
  {
    id: 'brain-idea',
    label: '3 AM Overthinker',
    cat: 'vibes',
    seed: 2828,
    parts: [
      { base: '#f28da8', depth: 1.2, outline: 5.5, shape: { ellipse: [94, 134, 52, 62, -10] } },
      { base: '#f28da8', depth: 1.2, outline: 5.5, shape: { ellipse: [162, 134, 52, 62, 10] } },
      { base: '#ffd84d', depth: 1.0, outline: 4, shape: { poly: [[140, 22], [108, 72], [134, 72], [122, 118], [164, 64], [136, 64]] } },
    ],
    details: [
      { fill: '#c74c70', shape: { stroke: [[128, 104], [128, 180]], width: 6 } },
      { fill: '#c74c70', shape: { stroke: [[74, 128], [104, 138]], width: 6 } },
      { fill: '#c74c70', shape: { stroke: [[182, 128], [152, 138]], width: 6 } },
    ],
  },
  {
    id: 'paper-plane',
    label: 'Forwarded 12x',
    cat: 'vibes',
    seed: 2929,
    parts: [
      { base: '#4ea8de', depth: 1.2, outline: 5.5, shape: { poly: [[224, 40], [28, 122], [96, 154], [118, 214], [152, 174], [192, 198]] } },
      { base: '#2b7de0', depth: 1.0, outline: 4, shape: { poly: [[224, 40], [96, 154], [118, 214], [152, 174]] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { stroke: [[28, 198], [58, 184]], width: 10 } },
      { fill: '#ffd84d', shape: { stroke: [[72, 220], [92, 206]], width: 10 } },
    ],
  },
  {
    id: 'hundred-pct',
    label: '100% Real',
    cat: 'vibes',
    seed: 3030,
    parts: [
      { base: '#e84836', depth: 1.2, outline: 5, shape: { rect: [34, 184, 188, 22, 8, -5] } },
      { base: '#e84836', depth: 1.2, outline: 5, shape: { stroke: [[50, 154], [64, 52], [42, 74]], width: 22 } },
      { base: '#e84836', depth: 1.2, outline: 5, shape: { ring: [112, 104, 30, 52, 6, 13, 30] } },
      { base: '#e84836', depth: 1.2, outline: 5, shape: { ring: [184, 98, 30, 52, 6, 13, 30] } },
    ],
  },
  {
    id: 'check-badge',
    label: 'Verified Legend',
    cat: 'vibes',
    seed: 3131,
    parts: [
      { base: '#27b86e', depth: 1.25, outline: 6, shape: { star: [128, 128, 102, 84, 10, 0] } },
    ],
    details: [
      { fill: '#fffdf5', shape: { stroke: [[80, 130], [114, 164], [178, 94]], width: 22 } },
    ],
  },
  {
    id: 'smug-cat',
    label: 'Seen & Ignored Cat',
    cat: 'doodles',
    seed: 3232,
    parts: [
      { base: '#f4a24c', depth: 1.0, outline: 4.5, shape: { stroke: [[194, 184], [228, 146], [218, 96]], width: 18 } },
      { base: '#f4a24c', depth: 1.1, outline: 5, shape: { poly: [[64, 90], [54, 34], [108, 66]] } },
      { base: '#f4a24c', depth: 1.1, outline: 5, shape: { poly: [[192, 90], [202, 34], [148, 66]] } },
      { base: '#f4a24c', depth: 1.25, outline: 6, shape: { ellipse: [128, 142, 74, 74, 0] } },
      { base: '#fff3d6', depth: 0.85, outline: 3.5, shape: { ellipse: [128, 174, 42, 36, 0] } },
    ],
    details: [
      { fill: '#f497aa', shape: { poly: [[68, 76], [64, 48], [92, 66]] } },
      { fill: '#f497aa', shape: { poly: [[188, 76], [192, 48], [164, 66]] } },
      { fill: '#22201d', shape: { stroke: [[46, 136], [72, 138]], width: 5 } },
      { fill: '#22201d', shape: { stroke: [[184, 138], [210, 136]], width: 5 } },
    ],
    face: { cx: 128, cy: 126, gap: 38, size: 1.0, smile: true, blush: '#f27f8c' },
  },
  {
    id: 'sleepy-panda',
    label: 'Silent Lurker',
    cat: 'doodles',
    seed: 3333,
    parts: [
      { base: '#2c2926', depth: 1.0, outline: 4, shape: { ellipse: [66, 62, 26, 26, 0] } },
      { base: '#2c2926', depth: 1.0, outline: 4, shape: { ellipse: [190, 62, 26, 26, 0] } },
      { base: '#f6f1e6', depth: 1.2, outline: 6, shape: { ellipse: [128, 138, 84, 78, 0] } },
    ],
    details: [
      { fill: '#2c2926', shape: { ellipse: [94, 132, 20, 26, -18] } },
      { fill: '#2c2926', shape: { ellipse: [162, 132, 20, 26, 18] } },
      { fill: '#fffdf5', shape: { ellipse: [96, 128, 6, 7, 0] } },
      { fill: '#fffdf5', shape: { ellipse: [160, 128, 6, 7, 0] } },
      { fill: '#f497aa', shape: { ellipse: [74, 160, 10, 6, 0] } },
      { fill: '#f497aa', shape: { ellipse: [182, 160, 10, 6, 0] } },
      { fill: '#2c2926', shape: { ellipse: [128, 154, 10, 7, 0] } },
    ],
  },
  {
    id: 'happy-dolphin',
    label: 'Goa Trip Vibes',
    cat: 'doodles',
    seed: 3434,
    parts: [
      { base: '#3d9be8', depth: 1.1, outline: 4.5, shape: { poly: [[112, 74], [140, 32], [150, 78]] } },
      { base: '#4ea8de', depth: 1.25, outline: 6, shape: { poly: [[36, 148], [64, 92], [118, 64], [176, 78], [214, 124], [228, 144], [198, 154], [164, 132], [118, 128], [84, 158], [62, 204], [32, 184]] } },
      { base: '#b8e5ff', depth: 0.8, outline: 3.5, shape: { poly: [[78, 132], [118, 110], [166, 118], [134, 142], [90, 146]] } },
    ],
    details: [
      { fill: '#1f1c18', shape: { ellipse: [186, 108, 6, 7, 0] } },
      { fill: '#f497aa', shape: { ellipse: [176, 122, 8, 5, 0] } },
      { fill: '#7dd3fc', shape: { ellipse: [204, 186, 10, 12, 0] } },
    ],
  },
  {
    id: 'disco-saturn',
    label: '3 AM Space',
    cat: 'doodles',
    seed: 3535,
    parts: [
      { base: '#876be3', depth: 1.25, outline: 6, shape: { ellipse: [128, 128, 66, 66, 0] } },
      { base: '#ffd84d', depth: 1.0, outline: 4.5, shape: { arc: [128, 128, 106, 28, -22, -25, 205], width: 16 } },
    ],
    details: [
      { fill: '#ffd84d', shape: { star: [44, 52, 18, 7, 4, 0] } },
      { fill: '#ff6b4a', shape: { star: [208, 198, 16, 6, 4, 15] } },
    ],
    face: { cx: 128, cy: 118, gap: 32, size: 0.9, smile: true, blush: '#f497aa' },
  },
  {
    id: 'mushroom-red',
    label: 'Chaos Shroom',
    cat: 'doodles',
    seed: 3636,
    parts: [
      { base: '#f5efe0', depth: 1.15, outline: 5, shape: { rect: [86, 134, 84, 86, 24, 0] } },
      { base: '#e84836', depth: 1.25, outline: 6, shape: { poly: [[36, 138], [50, 74], [92, 42], [164, 42], [206, 74], [220, 138]] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { ellipse: [88, 90, 16, 14, -12] } },
      { fill: '#fff8e6', shape: { ellipse: [148, 76, 18, 16, 10] } },
      { fill: '#fff8e6', shape: { ellipse: [176, 114, 12, 11, 0] } },
    ],
    face: { cx: 128, cy: 176, gap: 28, size: 0.85, smile: true, blush: '#f497aa' },
  },
  {
    id: 'rainbow-arc',
    label: 'Good Vibes Only',
    cat: 'doodles',
    seed: 3737,
    parts: [
      { base: '#e84836', depth: 1.0, outline: 4, shape: { arc: [128, 160, 88, 88, 0, 180, 360], width: 22 } },
      { base: '#ffd84d', depth: 1.0, outline: 4, shape: { arc: [128, 160, 66, 66, 0, 180, 360], width: 20 } },
      { base: '#3b82f6', depth: 1.0, outline: 4, shape: { arc: [128, 160, 44, 44, 0, 180, 360], width: 18 } },
      { base: '#f7f1e3', depth: 1.15, outline: 5, shape: { ellipse: [56, 168, 34, 24, 0] } },
      { base: '#f7f1e3', depth: 1.15, outline: 5, shape: { ellipse: [200, 168, 34, 24, 0] } },
    ],
  },
  {
    id: 'heart-fire',
    label: 'Bestie Bond',
    cat: 'doodles',
    seed: 3838,
    parts: [
      { base: '#eb4655', depth: 1.25, outline: 6, shape: { poly: [[128, 76], [84, 34], [34, 62], [32, 124], [128, 222], [224, 124], [222, 62], [172, 34]] } },
    ],
    face: { cx: 128, cy: 126, gap: 36, size: 1.0, smile: true, blush: '#ff9ebb' },
  },
  {
    id: 'cassette-tape',
    label: 'Remix Beat',
    cat: 'party',
    seed: 3939,
    parts: [
      { base: '#f0674b', depth: 1.25, outline: 6, shape: { rect: [24, 64, 208, 132, 18, -3] } },
      { base: '#fff8e6', depth: 0.9, outline: 4, shape: { rect: [42, 82, 172, 66, 10, -3] } },
      { base: '#2b2623', depth: 1.0, outline: 3.5, shape: { rect: [68, 102, 120, 30, 8, -3] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { ellipse: [88, 118, 11, 11, 0] } },
      { fill: '#ffd84d', shape: { ellipse: [168, 114, 11, 11, 0] } },
      { fill: '#2b2623', shape: { poly: [[62, 192], [80, 166], [176, 162], [194, 186]] } },
    ],
  },
  {
    id: 'game-pad',
    label: 'Player Stats',
    cat: 'party',
    seed: 4040,
    parts: [
      { base: '#3b76f6', depth: 1.25, outline: 6, shape: { rect: [26, 74, 204, 104, 46, -2] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { stroke: [[66, 126], [102, 126]], width: 14 } },
      { fill: '#ffd84d', shape: { stroke: [[84, 108], [84, 144]], width: 14 } },
      { fill: '#e84836', shape: { ellipse: [176, 110, 11, 11, 0] } },
      { fill: '#2db566', shape: { ellipse: [158, 134, 11, 11, 0] } },
      { fill: '#ffd84d', shape: { ellipse: [194, 134, 11, 11, 0] } },
    ],
  },
  {
    id: 'gold-medal',
    label: 'First Place #1',
    cat: 'party',
    seed: 4141,
    parts: [
      { base: '#e13b3b', depth: 1.0, outline: 4.5, shape: { poly: [[64, 24], [108, 24], [134, 106], [96, 106]] } },
      { base: '#2563eb', depth: 1.0, outline: 4.5, shape: { poly: [[148, 24], [192, 24], [160, 106], [122, 106]] } },
      { base: '#f6be2a', depth: 1.25, outline: 6, shape: { ellipse: [128, 158, 66, 66, 0] } },
    ],
    details: [
      { fill: '#e84836', shape: { star: [128, 158, 36, 16, 5, -90] } },
    ],
  },
  {
    id: 'confetti-cone',
    label: 'Certified Legend',
    cat: 'party',
    seed: 4242,
    parts: [
      { base: '#2b5be0', depth: 1.2, outline: 5.5, shape: { poly: [[38, 212], [86, 98], [164, 174]] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { stroke: [[66, 148], [126, 192]], width: 12 } },
      { fill: '#e84836', shape: { star: [148, 62, 22, 9, 5, 0] } },
      { fill: '#2db566', shape: { ellipse: [194, 92, 12, 12, 0] } },
      { fill: '#ffd84d', shape: { ellipse: [198, 146, 13, 13, 0] } },
      { fill: '#ff6b9d', shape: { stroke: [[102, 74], [136, 40]], width: 10 } },
    ],
  },
  {
    id: 'vinyl-disc',
    label: 'Audio Drop LP',
    cat: 'party',
    seed: 4343,
    parts: [
      { base: '#24211e', depth: 1.2, outline: 5.5, shape: { ellipse: [128, 128, 98, 98, 0] } },
      { base: '#ff5a3c', depth: 1.0, outline: 4, shape: { ellipse: [128, 128, 36, 36, 0] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { ellipse: [128, 128, 10, 10, 0] } },
      { fill: '#ffd84d', shape: { arc: [128, 128, 68, 68, -45, 0, 75], width: 7 } },
      { fill: '#ffd84d', shape: { arc: [128, 128, 68, 68, 135, 0, 75], width: 7 } },
    ],
  },
  {
    id: 'mic-podcast',
    label: 'Voice Note King',
    cat: 'party',
    seed: 4444,
    parts: [
      { base: '#2c2926', depth: 1.0, outline: 4.5, shape: { stroke: [[128, 184], [128, 224]], width: 16 } },
      { base: '#2c2926', depth: 1.0, outline: 4.5, shape: { stroke: [[86, 226], [170, 226]], width: 16 } },
      { base: '#2cb573', depth: 1.15, outline: 5, shape: { rect: [88, 114, 80, 76, 16, 0] } },
      { base: '#aebbc4', depth: 1.2, outline: 5.5, shape: { ellipse: [128, 76, 42, 52, 0] } },
    ],
    details: [
      { fill: '#2c2926', shape: { stroke: [[102, 62], [154, 62]], width: 7 } },
      { fill: '#2c2926', shape: { stroke: [[98, 82], [158, 82]], width: 7 } },
      { fill: '#ffd84d', shape: { star: [188, 56, 18, 7, 4, 0] } },
    ],
  },
  {
    id: 'smart-phone',
    label: 'On-Device Phone',
    cat: 'vibes',
    seed: 4545,
    parts: [
      { base: '#2c2926', depth: 1.2, outline: 5.5, shape: { rect: [62, 26, 132, 204, 24, -2] } },
      { base: '#6fe3a8', depth: 0.9, outline: 4, shape: { rect: [74, 42, 108, 166, 14, -2] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { rect: [86, 62, 68, 28, 10, -2] } },
      { fill: '#ffd84d', shape: { rect: [98, 102, 72, 32, 10, -2] } },
      { fill: '#2c2926', shape: { ellipse: [128, 218, 7, 7, 0] } },
    ],
  },
  {
    id: 'broom-sweep',
    label: 'Zero Trackers',
    cat: 'vibes',
    seed: 4646,
    parts: [
      { base: '#9e6234', depth: 1.0, outline: 4.5, shape: { stroke: [[186, 28], [116, 128]], width: 17 } },
      { base: '#2c2926', depth: 0.9, outline: 4, shape: { rect: [94, 114, 52, 22, 7, 34] } },
      { base: '#f0b83a', depth: 1.2, outline: 5.5, shape: { poly: [[92, 124], [140, 158], [94, 228], [38, 188]] } },
    ],
    details: [
      { fill: '#9e6234', shape: { stroke: [[74, 174], [58, 202]], width: 6 } },
      { fill: '#9e6234', shape: { stroke: [[98, 188], [82, 216]], width: 6 } },
      { fill: '#4fd1ff', shape: { star: [182, 174, 18, 7, 4, 0] } },
    ],
  },
  {
    id: 'chart-bars',
    label: 'Report Stats',
    cat: 'party',
    seed: 4747,
    parts: [
      { base: '#f6f1e4', depth: 1.0, outline: 5, shape: { rect: [28, 34, 200, 188, 20, 0] } },
      { base: '#2db566', depth: 1.1, outline: 4.5, shape: { rect: [56, 126, 36, 70, 8, 0] } },
      { base: '#3b82f6', depth: 1.1, outline: 4.5, shape: { rect: [110, 86, 36, 110, 8, 0] } },
      { base: '#e84836', depth: 1.1, outline: 4.5, shape: { rect: [164, 56, 36, 140, 8, 0] } },
    ],
  },
  {
    id: 'music-note',
    label: 'Beats & Bops',
    cat: 'party',
    seed: 4848,
    parts: [
      { base: '#ff4d88', depth: 1.15, outline: 5, shape: { poly: [[96, 52], [204, 34], [204, 68], [96, 86]] } },
      { base: '#ff4d88', depth: 1.1, outline: 5, shape: { stroke: [[98, 66], [98, 182]], width: 19 } },
      { base: '#ff4d88', depth: 1.1, outline: 5, shape: { stroke: [[194, 50], [194, 166]], width: 19 } },
      { base: '#ff4d88', depth: 1.25, outline: 5.5, shape: { ellipse: [76, 188, 32, 24, -18] } },
      { base: '#ff4d88', depth: 1.25, outline: 5.5, shape: { ellipse: [172, 172, 32, 24, -18] } },
    ],
    details: [
      { fill: '#ffd84d', shape: { star: [48, 74, 18, 7, 4, 10] } },
    ],
  },
  {
    id: 'player-deck',
    label: 'Player Deck',
    cat: 'party',
    seed: 4949,
    parts: [
      { base: '#2b6ef6', depth: 1.15, outline: 5, shape: { rect: [42, 46, 118, 162, 18, -12] } },
      { base: '#ffd23f', depth: 1.25, outline: 6, shape: { rect: [94, 42, 118, 162, 18, 8] } },
    ],
    details: [
      { fill: '#e84836', shape: { star: [154, 116, 30, 14, 5, 8] } },
      { fill: '#fff8e6', shape: { stroke: [[124, 166], [176, 172]], width: 11 } },
    ],
  },
  {
    id: 'cricket-bat',
    label: 'Meme Sixer',
    cat: 'doodles',
    seed: 5050,
    parts: [
      { base: '#2c2926', depth: 0.9, outline: 4, shape: { stroke: [[194, 40], [156, 78]], width: 16 } },
      { base: '#e2ab62', depth: 1.2, outline: 5.5, shape: { poly: [[144, 70], [176, 102], [74, 212], [38, 176]] } },
      { base: '#e84836', depth: 1.25, outline: 5.5, shape: { ellipse: [184, 178, 36, 36, 0] } },
    ],
    details: [
      { fill: '#fff8e6', shape: { arc: [184, 178, 22, 22, 25, -45, 135], width: 6 } },
    ],
  },
];

await mkdir(OUT_SVG, { recursive: true });
const bundle = {};

for (const spec of SPECS) {
  const { layers, d } = buildSticker(spec);
  const paths = layers.map(l => `<path d="${l.d}" fill="${l.fill}" fill-rule="evenodd"/>`).join('\n  ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" width="${CANVAS}" height="${CANVAS}" fill="none">\n  ${paths}\n</svg>\n`;
  await writeFile(join(OUT_SVG, `${spec.id}.svg`), svg);
  bundle[spec.id] = { label: spec.label, cat: spec.cat ?? 'vibes', l: layers, d };
  console.log(`built ${spec.id}.svg (${(svg.length / 1024).toFixed(1)} KB, ${layers.length} layers)`);
}

const js = `// Auto-generated by tools/build-stickers.mjs — do not edit by hand.\nexport const STICKERS = ${JSON.stringify(bundle)};\n`;
await writeFile(OUT_JS, js);
console.log(`wrote public/js/sticker-data.js (${(js.length / 1024).toFixed(1)} KB, ${SPECS.length} stickers)`);
