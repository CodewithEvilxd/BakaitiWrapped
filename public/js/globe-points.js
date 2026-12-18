// The globe's dots, spread evenly over the sphere (a Fibonacci lattice). Dot i always lands in the same
// place, so the land map only needs one bit per dot (see globe-land.js).
export const DOTS = 14000;
const GOLD = Math.PI * (3 - Math.sqrt(5));
// Latitude and longitude of dot i, in degrees.
export function dot(i) {
  const y = 1 - (2 * i + 1) / DOTS;
  const lon = ((i * GOLD) * 180 / Math.PI) % 360;
  return [Math.asin(y) * 180 / Math.PI, lon > 180 ? lon - 360 : lon];
}
