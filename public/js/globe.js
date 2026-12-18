// The spinning globe of example groups. The land is drawn on a canvas from globe-points.js and
// globe-land.js: no map service, no images, nothing loaded from anywhere else. Pins are real buttons
// laid over the canvas, so they can be tapped, tabbed to and read by screen readers.
import { DOTS, dot } from './globe-points.js';
import { LAND } from './globe-land.js';

const RAD = Math.PI / 180;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const vec = (lat, lon) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = k => 1 - Math.pow(1 - k, 3);
const wrap = d => ((d + 540) % 360) - 180; // shortest way round, in degrees

let land = null;
function landDots() {
  if (land) return land;
  const bin = atob(LAND), out = [];
  for (let i = 0; i < DOTS; i++) if ((bin.charCodeAt(i >> 3) >> (i & 7)) & 1) out.push(...vec(...dot(i)));
  return (land = new Float32Array(out));
}

// pins: [{ id, lat, lon, label, icon (SVG), name }]; view: [lat, lon] to face first; onPick(id) when a pin is chosen.
export function makeGlobe(stage, { pins, view = [20, 0], onPick = () => {} }) {
  const L = landDots();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const layer = document.createElement('div');
  layer.className = 'gl-pins';
  stage.append(canvas, layer);
  const ctx = canvas.getContext('2d');

  // Where the globe faces: lat0 and lon0 are the point at its centre.
  let lat0 = clamp(view[0], -50, 50), lon0 = view[1] - (reduced ? 0 : 70);
  let size = 0, dpr = 1, selected = null, fly = null, last = 0, raf = 0, onScreen = false;
  let idleUntil = 0, idleT = 0, spinIn = !reduced, velocity = 0;

  const P = pins.map(p => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gl-pin';
    b.dataset.id = p.id;
    b.setAttribute('aria-label', `${p.label}: ${p.name}, a made-up group`);
    b.innerHTML = `<span class="gl-pin-e" aria-hidden="true">${p.icon}</span><span class="gl-pin-l" aria-hidden="true"></span>`;
    b.lastChild.textContent = p.label;
    b.addEventListener('click', () => { if (dragged) return; pick(p.id); });
    // Tabbing to a pin turns the globe to it, so keyboard users never land on one hidden at the back.
    b.addEventListener('focus', () => { if (!pointerDown) flyTo(p.lat, p.lon); });
    layer.append(b);
    return { ...p, v: vec(p.lat, p.lon), el: b };
  });

  function pick(id) {
    const p = P.find(q => q.id === id);
    if (!p) return;
    select(id);
    flyTo(p.lat, p.lon);
    onPick(id);
  }
  function select(id) {
    selected = id;
    P.forEach(p => { p.el.classList.toggle('on', p.id === id); p.el.setAttribute('aria-pressed', p.id === id); });
    wake();
  }
  function flyTo(lat, lon, ms = 900) {
    idleUntil = performance.now() + 8000;
    spinIn = false; velocity = 0;
    const to = [clamp(lat, -50, 50), lon];
    if (reduced) { lat0 = to[0]; lon0 = to[1]; fly = null; wake(); return; }
    fly = { t0: performance.now(), ms, from: [lat0, lon0], d: [to[0] - lat0, wrap(to[1] - lon0)] };
    wake();
  }

  function resize() {
    const w = stage.clientWidth;
    if (!w) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    size = w;
    canvas.width = canvas.height = Math.round(w * dpr);
    canvas.style.width = canvas.style.height = w + 'px';
    draw();
  }

  const css = getComputedStyle(stage);
  const col = name => css.getPropertyValue(name).trim();
  function draw() {
    if (!size) return;
    const W = canvas.width, R = W * 0.44, cx = W / 2, cy = W / 2;
    const cl = Math.cos(lon0 * RAD), sl = Math.sin(lon0 * RAD), ct = Math.cos(lat0 * RAD), st = Math.sin(lat0 * RAD);
    ctx.clearRect(0, 0, W, W);
    // A sticker: hard offset shadow, ink sea, thick outline.
    const sh = W * 0.018;
    ctx.fillStyle = col('--gl-line') || '#16130d';
    ctx.beginPath(); ctx.arc(cx + sh, cy + sh, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col('--gl-sea') || '#16130d';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    // Land dots: brighter and bigger facing you, fading towards the edge.
    const r0 = Math.max(1, R * 0.0085);
    const bands = [[], [], []];
    for (let i = 0; i < L.length; i += 3) {
      const x = L[i], y = L[i + 1], z = L[i + 2];
      const x1 = x * cl - z * sl, z1 = x * sl + z * cl;
      const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
      if (z2 <= 0.02) continue;
      bands[z2 > 0.55 ? 0 : z2 > 0.25 ? 1 : 2].push(cx + R * x1, cy - R * y2);
    }
    const land = col('--gl-land') || '#ffe14d';
    [[1, 1], [0.7, 0.85], [0.38, 0.7]].forEach(([a, s], b) => {
      ctx.globalAlpha = a; ctx.fillStyle = land; ctx.beginPath();
      const pts = bands[b], r = r0 * s;
      for (let j = 0; j < pts.length; j += 2) { ctx.moveTo(pts[j] + r, pts[j + 1]); ctx.arc(pts[j], pts[j + 1], r, 0, Math.PI * 2); }
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.lineWidth = W * 0.008;
    ctx.strokeStyle = col('--gl-line') || '#16130d';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    // Pins follow the globe; the ones round the back fade out and can't be tapped.
    const k = size / W;
    for (const p of P) {
      const [x, y, z] = p.v;
      const x1 = x * cl - z * sl, z1 = x * sl + z * cl;
      const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
      const front = z2 > 0.12;
      p.el.classList.toggle('back', !front);
      p.el.style.transform = `translate(${((cx + R * x1) * k).toFixed(1)}px,${((cy - R * y2) * k).toFixed(1)}px) scale(${(0.7 + 0.3 * Math.max(0, z2)).toFixed(3)})`;
      p.el.style.zIndex = Math.round(z2 * 100) + (p.id === selected ? 1000 : 100); // the chosen pin stays on top
    }
  }

  // Dragging spins and tilts the globe. On phones a swipe that starts up or down still scrolls the page (touch-action:
  // pan-y), so the globe never traps the scroll; one that starts sideways or diagonally is the globe's, in every direction.
  let pointerDown = false, dragged = false, sx = 0, sy = 0, lastX = 0, lastY = 0, lastT = 0;
  stage.addEventListener('pointerdown', e => {
    pointerDown = true; dragged = false; sx = lastX = e.clientX; sy = lastY = e.clientY; lastT = performance.now();
    fly = null; spinIn = false; velocity = 0;
  });
  addEventListener('pointermove', e => {
    if (!pointerDown) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY, now = performance.now();
    if (!dragged && Math.hypot(e.clientX - sx, e.clientY - sy) > 6) { dragged = true; stage.classList.add('drag'); }
    if (!dragged) return;
    const per = 180 / Math.max(200, size); // degrees per pixel
    lon0 -= dx * per;
    lat0 = clamp(lat0 + dy * per, -50, 50);
    velocity = clamp(-dx * per * 16 / Math.max(16, now - lastT), -4, 4); // degrees per frame, for the flick after letting go
    lastX = e.clientX; lastY = e.clientY; lastT = now;
    idleUntil = now + 8000;
    wake();
  });
  const up = () => {
    if (!pointerDown) return;
    pointerDown = false; stage.classList.remove('drag');
    if (dragged) setTimeout(() => { dragged = false; }, 0);
    if (reduced || performance.now() - lastT > 80) velocity = 0; // held still before letting go: no flick
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', () => { up(); velocity = 0; });

  function frame(now) {
    raf = 0;
    const dt = Math.min(50, now - (last || now)); last = now;
    let moving = false;
    if (fly) {
      const k = Math.min(1, (now - fly.t0) / fly.ms), e = ease(k);
      lat0 = fly.from[0] + fly.d[0] * e; lon0 = fly.from[1] + fly.d[1] * e;
      if (k >= 1) fly = null; else moving = true;
    } else if (spinIn) {
      // First look: the globe swings round to the visitor's own part of the world.
      const d = wrap(view[1] - lon0);
      lon0 += d * Math.min(1, dt / 420);
      if (Math.abs(d) < 0.2) { spinIn = false; idleUntil = now + 2500; } else moving = true;
    } else if (Math.abs(velocity) > 0.01 && !pointerDown) {
      lon0 += velocity; velocity *= 0.92; moving = true;
    } else if (!reduced && !pointerDown) {
      // A slow drift, about one turn every 90 seconds, once nobody has touched it for a while.
      if (now > idleUntil) { lon0 += dt * 0.004; moving = true; }
      else { clearTimeout(idleT); idleT = setTimeout(wake, idleUntil - now + 20); }
    }
    draw();
    if ((moving || pointerDown) && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  resize();
  return { select, flyTo, pick };
}
