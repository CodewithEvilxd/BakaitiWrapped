// Loading helpers, zip reading, card-to-image rendering and getting files to the person.

const loaded = {};
export function loadScript(src, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  return loaded[src] || (loaded[src] = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => ok(window[globalName]);
    s.onerror = () => { delete loaded[src]; no(new Error('Could not load ' + src)); };
    document.head.appendChild(s);
  }));
}
const fflate = () => loadScript(new URL('../vendor/fflate-0.8.2.min.js', import.meta.url).href, 'fflate');
const h2c = () => loadScript(new URL('../vendor/html2canvas-1.4.1.min.js', import.meta.url).href, 'html2canvas');

// Reads only the chat .txt out of a WhatsApp zip, even a multi-gigabyte "with media" one,
// by reading the zip's directory from the end of the file and slicing out that one entry.
export async function chatFromZip(file) {
  const ff = await fflate();
  try {
    const tailSize = Math.min(file.size, 65557);
    const tail = new DataView(await file.slice(file.size - tailSize).arrayBuffer());
    let eocd = -1;
    for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw 0;
    const cdSize = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
    const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
    const dec = new TextDecoder();
    const entries = [];
    for (let p = 0; p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50;) {
      const method = cd.getUint16(p + 10, true), csize = cd.getUint32(p + 20, true);
      const nlen = cd.getUint16(p + 28, true), xlen = cd.getUint16(p + 30, true), clen = cd.getUint16(p + 32, true);
      const off = cd.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen));
      if (/\.txt$/i.test(name)) entries.push({ name, method, csize, off });
      p += 46 + nlen + xlen + clen;
    }
    entries.sort((a, b) => (/chat/i.test(b.name) - /chat/i.test(a.name)) || b.csize - a.csize);
    const e = entries[0];
    if (!e) throw new Error('nochat');
    const lh = new DataView(await file.slice(e.off, e.off + 30).arrayBuffer());
    const start = e.off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const data = new Uint8Array(await file.slice(start, start + e.csize).arrayBuffer());
    const out = e.method === 0 ? data : ff.inflateSync(data);
    return new TextDecoder().decode(out);
  } catch (err) {
    if (err && err.message === 'nochat') throw new Error('No chat text inside that zip. Export the chat again from WhatsApp.');
    // Fallback: read the whole zip (small files, unusual zips).
    const files = ff.unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: x => /\.txt$/i.test(x.name) });
    const keys = Object.keys(files).sort((a, b) => (/chat/i.test(b) - /chat/i.test(a)) || files[b].length - files[a].length);
    if (!keys.length) throw new Error('No chat text inside that zip. Export the chat again from WhatsApp.');
    return new TextDecoder().decode(files[keys[0]]);
  }
}

// Renders one card's HTML to an image Blob, at 1080x1920 by default.
export async function cardToBlob(card, { scale = 3, type = 'image/png', quality = .92 } = {}) {
  const canvas = await cardToCanvas(card, scale);
  return new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error('blank')), type, quality));
}

// The page's own CSS as text, with every url() made absolute so it still works pasted inline.
let cssText = null;
function pageCss() {
  if (cssText !== null) return cssText;
  try {
    cssText = [...document.styleSheets].filter(s => s.href && new URL(s.href).origin === location.origin)
      .map(s => [...s.cssRules].map(r => r.cssText).join('\n')
        .replace(/url\((['"]?)(?!data:|blob:|https?:)([^'")]+)\1\)/g, (_, q, u) => `url("${new URL(u, s.href).href}")`))
      .join('\n');
  } catch { cssText = ''; }
  return cssText;
}

// Firefox doesn't load fonts into that copy either, so html2canvas measured text with a fallback
// font and drew it with the real one (squashed headings, gaps between words). For Firefox, the
// fonts go in as data: URLs: read once from this site (often the offline cache), nothing sent anywhere.
const needsDataFonts = /Firefox\//.test(navigator.userAgent);
let fontCss = null;
async function cardCss() {
  const css = pageCss();
  if (!needsDataFonts || !css) return css;
  if (fontCss) return fontCss;
  const urls = [...new Set([...css.matchAll(/url\("([^"]+\.woff2)"\)/g)].map(m => m[1]))];
  const data = {};
  await Promise.all(urls.map(async u => {
    try {
      const b = await (await fetch(u)).blob();
      data[u] = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(new Blob([b], { type: 'font/woff2' })); });
    } catch { /* keep the plain url */ }
  }));
  fontCss = css.replace(/url\("([^"]+\.woff2)"\)/g, (m, u) => data[u] ? `url("${data[u]}")` : m);
  return fontCss;
}

// Renders one card to a canvas (360x640 times scale).
export async function cardToCanvas(card, scale = 3) {
  const html2canvas = await h2c();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const cloneCss = await cardCss();
  const stage = document.getElementById('stage');
  stage.innerHTML = card.html;
  const el = stage.firstElementChild;
  el.classList.add('flat');
  try {
    return await html2canvas(el, {
      scale, backgroundColor: card.bg, logging: false, scrollX: 0, scrollY: -window.scrollY,
      // The copy only needs the card inside #stage: skip stylesheets (inlined below), external page images,
      // and main/header/footer DOM subtrees so large SVG/sticker libraries never slow down card or video exports.
      ignoreElements: n => (cloneCss && n.tagName === 'LINK' && n.rel === 'stylesheet') || (n.tagName === 'IMG' && !stage.contains(n)) || ((n.tagName === 'MAIN' || n.tagName === 'HEADER' || n.tagName === 'FOOTER') && !n.contains(stage)),
      onclone: async d => {
        d.getElementById('stage').style.opacity = '1';
        // Firefox won't load the stylesheet into html2canvas's copy of the page (the security policy's
        // 'self' doesn't match there), so cards came out unstyled. Give the copy the same CSS inline.
        const css = cloneCss;
        if (css) { d.querySelectorAll('link[rel="stylesheet"]').forEach(l => l.remove()); const st = d.createElement('style'); st.textContent = css; d.head.appendChild(st); }
        // Measure text only once every font is in (html2canvas waits for this promise).
        if (d.fonts) { await Promise.all([...d.fonts].map(f => f.load().catch(() => {}))); await d.fonts.ready; }
      },
    });
  } finally { stage.innerHTML = ''; }
}

export async function zipFiles(files) {
  const ff = await fflate();
  const input = {};
  for (const f of files) input[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }];
  return new Blob([ff.zipSync(input)], { type: 'application/zip' });
}

export function canShareFiles(files) {
  try { return !!navigator.canShare && navigator.canShare({ files }); } catch { return false; }
}

export async function shareFiles(files, text) {
  try { await navigator.share({ files, text }); return 'shared'; }
  catch (e) { return e && e.name === 'AbortError' ? 'cancelled' : 'failed'; }
}

// Returns 'saved', 'cancelled', or 'manual' (the caller then shows the image to long-press).
export async function saveFile(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'saved';
}
