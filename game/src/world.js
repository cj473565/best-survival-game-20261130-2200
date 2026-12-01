// Emberfall — the island: terrain, resources and the day/night clock.
// World generation is pure and seeded: given a seed it always lays out the
// same pines, rocks, berry bushes, grass, ponds and flowers.
import { CONFIG } from './config.js';
import { mulberry32, randFloat, randInt } from './random.js';

// Scatter `count` points inside the world, keeping clear of the spawn clearing.
function scatter(rng, count, margin) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const x = randFloat(rng, margin, CONFIG.worldWidth - margin);
    const y = randFloat(rng, margin, CONFIG.worldHeight - margin);
    const dx = x - CONFIG.worldWidth / 2;
    const dy = y - CONFIG.worldHeight / 2;
    if (Math.hypot(dx, dy) < 150) continue; // keep the spawn clearing open
    pts.push({ x, y });
  }
  return pts;
}

// Build the whole world from a seed. Every node carries its own hit points
// so gathering can wear it down and remove it.
export function generateWorld(seed) {
  const rng = mulberry32(seed);
  const trees = scatter(rng, 110, 60).map((p) => ({
    ...p, kind: 'tree', hp: CONFIG.gather.treeHits, maxHp: CONFIG.gather.treeHits,
    size: randFloat(rng, 0.85, 1.3), sway: randFloat(rng, 0, Math.PI * 2),
  }));
  const rocks = scatter(rng, 46, 60).map((p) => ({
    ...p, kind: 'rock', hp: CONFIG.gather.rockHits, maxHp: CONFIG.gather.rockHits,
    size: randFloat(rng, 0.8, 1.35),
  }));
  const bushes = scatter(rng, 40, 60).map((p) => ({
    ...p, kind: 'bush', berries: CONFIG.gather.bushBerries,
    size: randFloat(rng, 0.9, 1.2),
  }));
  const grass = scatter(rng, 60, 50).map((p) => ({
    ...p, kind: 'grass', fiber: CONFIG.gather.grassFiber,
    size: randFloat(rng, 0.8, 1.25),
  }));
  const ponds = scatter(rng, 4, 220).map((p) => ({
    ...p, kind: 'pond', rx: randFloat(rng, 70, 120), ry: randFloat(rng, 46, 74),
  }));
  const flowers = scatter(rng, 70, 40).map((p) => ({
    ...p, kind: 'flower', hue: randInt(rng, 0, 3),
  }));
  return { seed, trees, rocks, bushes, grass, ponds, flowers, fires: [], walls: [] };
}

// ---- Day and night -------------------------------------------------------

// Fraction of the day that has passed, 0 at dawn.
export function dayFraction(elapsedSec) {
  return (elapsedSec / CONFIG.dayLengthSec) % 1;
}

// 0 in full daylight, 1 in the dead of night; smooth ramps at dusk and dawn.
export function darknessAt(frac) {
  const { duskStart, nightStart, nightEnd, dawnEnd } = CONFIG;
  if (frac >= nightStart && frac < nightEnd) return 1;
  if (frac >= duskStart && frac < nightStart) {
    return (frac - duskStart) / (nightStart - duskStart);
  }
  if (frac >= nightEnd) {
    return 1 - (frac - nightEnd) / (1 - nightEnd);
  }
  if (frac < dawnEnd) return 1 - frac / dawnEnd;
  return 0;
}

export function isNight(frac) {
  return darknessAt(frac) > 0.55;
}

// Short clock label for the HUD, e.g. "Day 2 · 21:40".
export function clockLabel(elapsedSec) {
  const day = 1 + Math.floor(elapsedSec / CONFIG.dayLengthSec);
  const frac = dayFraction(elapsedSec);
  const hour = Math.floor(6 + frac * 24) % 24;
  const minute = Math.floor(((6 + frac * 24) % 1) * 60);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `Day ${day} · ${hh}:${mm}`;
}

// Find the nearest gatherable node of any kind within reach of (x, y).
export function nearestNode(world, x, y, reach) {
  let best = null;
  let bestD = reach;
  const consider = (node) => {
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) { best = node; bestD = d; }
  };
  for (const t of world.trees) consider(t);
  for (const r of world.rocks) consider(r);
  for (const b of world.bushes) if (b.berries > 0) consider(b);
  for (const g of world.grass) if (g.fiber > 0) consider(g);
  return best;
}
