// Makes public/js/globe-land.js: which of the globe's evenly spread dots sit on land.
// Input: land-50m.json from the npm package world-atlas (Natural Earth, public domain), e.g.
//   npm pack world-atlas@2 && tar xzf world-atlas-*.tgz && node tools/make-globe-land.mjs package/land-50m.json
// The site never loads the map itself, only this bit list (one bit per dot), so it stays tiny and offline.
import { readFile, writeFile } from 'node:fs/promises';
import { DOTS, dot } from '../../public/js/globe-points.js';

const file = process.argv[2];
if (!file) { console.error('Usage: node tools/make-globe-land.mjs path/to/land-50m.json'); process.exit(1); }
const topo = JSON.parse(await readFile(file, 'utf8'));

// TopoJSON arcs are quantised and delta-encoded: undo both to get [lon, lat] points.
const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]); });
const ring = ids => ids.flatMap(i => (i < 0 ? arcs[~i].slice().reverse() : arcs[i]));
const rings = [];
for (const g of topo.objects.land.geometries) {
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  for (const p of polys) for (const r of p) rings.push(ring(r));
}
// Bounding boxes make the point-in-polygon test fast.
const boxes = rings.map(r => { let a = 180, b = 90, c = -180, d = -90; for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; });

// Even-odd over every ring, so lakes and inland seas (holes) come out as water.
function onLand(lon, lat) {
  let inside = false;
  rings.forEach((r, k) => {
    const [a, b, c, d] = boxes[k];
    if (lon < a || lon > c || lat < b || lat > d) return;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
  });
  return inside;
}

const bits = new Uint8Array(Math.ceil(DOTS / 8));
let land = 0;
for (let i = 0; i < DOTS; i++) {
  const [lat, lon] = dot(i);
  if (lat < -62) continue; // Antarctica only adds a white cap at the bottom
  if (onLand(lon, lat)) { bits[i >> 3] |= 1 << (i & 7); land++; }
}
const b64 = Buffer.from(bits).toString('base64');
await writeFile(new URL('../../public/js/globe-land.js', import.meta.url), `// Made by tools/make-globe-land.mjs from Natural Earth land (public domain). Do not edit.
// One bit per dot of globe-points.js: 1 means the dot is on land (${land} of ${DOTS}).
export const LAND = '${b64}';
`);
console.log(`${land} of ${DOTS} dots on land, ${b64.length} characters.`);
