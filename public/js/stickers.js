import { STICKERS } from './sticker-data.js';

const NS = 'http://www.w3.org/2000/svg';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function buildSvg(def, inkColor) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 256 256');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  if (inkColor) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', def.d);
    p.setAttribute('fill', inkColor);
    p.setAttribute('fill-rule', 'evenodd');
    svg.append(p);
  } else {
    for (const layer of def.l) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', layer.d);
      p.setAttribute('fill', layer.fill);
      p.setAttribute('fill-rule', 'evenodd');
      svg.append(p);
    }
  }
  return svg;
}

function hydrate(el, mode) {
  const id = el.dataset.sticker;
  const def = STICKERS[id];
  if (!def) return;
  const old = el.querySelector('svg');
  const ink = mode === 'ink' ? (el.dataset.ink || 'currentColor') : '';
  const svg = buildSvg(def, ink);
  if (old) old.replaceWith(svg);
  else el.prepend(svg);

  if (el.dataset.note && !el.querySelector('.stk-note')) {
    const note = document.createElement('span');
    note.className = 'stk-note';
    note.setAttribute('aria-hidden', 'true');
    note.textContent = el.dataset.note;
    el.append(note);
  }
  if (!el.getAttribute('aria-label')) {
    el.setAttribute('aria-label', `${def.label} sticker — drag or tap`);
  }
  if (el.dataset.rot && !el.style.getPropertyValue('--rot')) {
    el.style.setProperty('--rot', `${el.dataset.rot}deg`);
  }
}

function wirePeel(el, onSelect) {
  let sx = 0, sy = 0, bx = 0, by = 0, moved = false, active = false;

  const wobble = () => {
    if (reduced()) return;
    el.classList.remove('stk-wobble');
    void el.offsetWidth;
    el.classList.add('stk-wobble');
  };

  el.addEventListener('animationend', e => {
    if (e.animationName === 'stkWobble') el.classList.remove('stk-wobble');
  });

  el.addEventListener('pointerdown', e => {
    if (e.button && e.button !== 0) return;
    active = true;
    moved = false;
    sx = e.clientX;
    sy = e.clientY;
    bx = parseFloat(el.dataset.dx || '0');
    by = parseFloat(el.dataset.dy || '0');
    el.setPointerCapture?.(e.pointerId);
    el.dataset.peeled = 'true';
    onSelect?.(el.dataset.sticker);
  });

  el.addEventListener('pointermove', e => {
    if (!active) return;
    const rawX = e.clientX - sx;
    const rawY = e.clientY - sy;
    if (!moved && Math.hypot(rawX, rawY) < 4) return;
    moved = true;
    const nx = Math.max(-200, Math.min(200, bx + rawX));
    const ny = Math.max(-160, Math.min(160, by + rawY));
    el.dataset.dx = String(nx);
    el.dataset.dy = String(ny);
    el.style.setProperty('--dx', `${nx}px`);
    el.style.setProperty('--dy', `${ny}px`);
    const tilt = (parseFloat(el.dataset.rot || '0')) + Math.max(-14, Math.min(14, rawX * 0.12));
    el.style.setProperty('--drag-rot', `${tilt}deg`);
  });

  const end = () => {
    if (!active) return;
    active = false;
    delete el.dataset.peeled;
    el.style.removeProperty('--drag-rot');
    if (!moved) wobble();
  };

  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => {
    el.dataset.dx = '0';
    el.dataset.dy = '0';
    el.style.setProperty('--dx', '0px');
    el.style.setProperty('--dy', '0px');
    wobble();
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect?.(el.dataset.sticker);
      wobble();
    }
  });
}

function initStickers() {
  const tray = document.getElementById('stk-tray');
  const pickedEl = document.getElementById('stk-picked');
  const spotEl = document.getElementById('stk-spot');
  const dlBtn = document.getElementById('stk-dl');
  const copyBtn = document.getElementById('stk-copy');
  const randBtn = document.getElementById('stk-random');
  const modeBtn = document.getElementById('stk-mode');
  const resetBtn = document.getElementById('stk-reset');
  const shuffleBtn = document.getElementById('stk-shuffle');
  const catBtns = [...document.querySelectorAll('[data-stk-cat]')];

  let mode = 'mix';
  let activeCat = 'all';
  let selectedId = 'chai-kulhad';

  const svgMarkup = id => {
    const def = STICKERS[id];
    if (!def) return '';
    const inner = mode === 'ink'
      ? `<path d="${def.d}" fill="#16130d" fill-rule="evenodd"/>`
      : def.l.map(l => `<path d="${l.d}" fill="${l.fill}" fill-rule="evenodd"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">${inner}</svg>`;
  };

  const selectSticker = id => {
    if (!id || !STICKERS[id]) return;
    selectedId = id;
    if (pickedEl) pickedEl.textContent = `${STICKERS[id].label} (${id}.svg)`;
    if (spotEl) {
      spotEl.innerHTML = '';
      spotEl.append(buildSvg(STICKERS[id], mode === 'ink' ? 'currentColor' : ''));
    }
    tray?.querySelectorAll('.stk-tile').forEach(b => {
      b.classList.toggle('is-picked', b.dataset.sticker === id);
    });
  };

  const nodes = [...document.querySelectorAll('[data-sticker]')];
  if (tray && !tray.children.length) {
    Object.entries(STICKERS).forEach(([id, def], i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stk stk-tile';
      btn.dataset.sticker = id;
      btn.dataset.cat = def.cat || 'vibes';
      btn.dataset.note = def.label;
      btn.dataset.rot = String(((i % 7) - 3) * 2.8);
      tray.append(btn);
      nodes.push(btn);
    });
  }

  for (const el of nodes) {
    hydrate(el, el.dataset.mode || 'mix');
    el.addEventListener('bw:swap', e => {
      if (e.detail && STICKERS[e.detail]) {
        el.dataset.sticker = e.detail;
        hydrate(el, el.dataset.mode || 'mix');
      }
    });
    if (el.classList.contains('stk')) wirePeel(el, selectSticker);
  }
  selectSticker(selectedId);

  catBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.stkCat || 'all';
      catBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      tray?.querySelectorAll('.stk-tile').forEach(tile => {
        const show = activeCat === 'all' || tile.dataset.cat === activeCat;
        tile.hidden = !show;
      });
    });
  });

  modeBtn?.addEventListener('click', () => {
    mode = mode === 'mix' ? 'ink' : 'mix';
    modeBtn.setAttribute('aria-pressed', String(mode === 'ink'));
    modeBtn.querySelector('span').textContent = mode === 'ink' ? 'Switch to Full Crayon' : 'Stamp Ink Mode';
    document.querySelectorAll('[data-sticker]').forEach(el => {
      if (el.dataset.lockMode) return;
      hydrate(el, mode);
    });
    selectSticker(selectedId);
  });

  randBtn?.addEventListener('click', () => {
    const keys = Object.keys(STICKERS);
    const next = keys[Math.floor(Math.random() * keys.length)];
    if (activeCat !== 'all') {
      activeCat = 'all';
      catBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.stkCat === 'all')));
      tray?.querySelectorAll('.stk-tile').forEach(t => { t.hidden = false; });
    }
    selectSticker(next);
    const tile = tray?.querySelector(`.stk-tile[data-sticker="${next}"]`);
    if (tile && !reduced()) {
      tile.classList.remove('stk-wobble');
      void tile.offsetWidth;
      tile.classList.add('stk-wobble');
    }
  });

  copyBtn?.addEventListener('click', async () => {
    const svg = svgMarkup(selectedId);
    if (!svg) return;
    try {
      await navigator.clipboard.writeText(svg);
      const label = copyBtn.querySelector('span');
      if (label) {
        label.textContent = 'Copied SVG!';
        setTimeout(() => { label.textContent = 'Copy SVG'; }, 1600);
      }
    } catch {}
  });

  shuffleBtn?.addEventListener('click', () => {
    if (!tray) return;
    const kids = [...tray.children];
    for (let i = kids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      tray.append(kids[j]);
      kids.splice(j, 1, kids[i]);
    }
    tray.querySelectorAll('.stk-tile').forEach(tile => {
      const rot = (Math.random() * 18 - 9).toFixed(1);
      tile.dataset.rot = rot;
      tile.style.setProperty('--rot', `${rot}deg`);
      if (!reduced()) {
        tile.classList.remove('stk-wobble');
        void tile.offsetWidth;
        tile.classList.add('stk-wobble');
      }
    });
  });

  resetBtn?.addEventListener('click', () => {
    document.querySelectorAll('.stk').forEach(el => {
      el.dataset.dx = '0';
      el.dataset.dy = '0';
      el.style.setProperty('--dx', '0px');
      el.style.setProperty('--dy', '0px');
      el.classList.remove('stk-wobble');
      void el.offsetWidth;
      if (!reduced()) el.classList.add('stk-wobble');
    });
  });

  dlBtn?.addEventListener('click', () => {
    const svg = svgMarkup(selectedId);
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `bakaitiwrapped-${selectedId}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initStickers, { once: true });
} else {
  initStickers();
}
