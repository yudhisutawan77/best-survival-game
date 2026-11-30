// Emberlight — the vale: procedural world generation and resource nodes.
// One job: build the map the player walks on, and answer "what is here?".

import { WORLD_W, WORLD_H, mulberry32, dist } from './state.js';

export const NODE_KINDS = {
  pine: { hp: 3, yield: { wood: 2 }, label: 'Pine', color: '#2e6b34' },
  rock: { hp: 4, yield: { stone: 2 }, label: 'Stone', color: '#8d9299' },
  bush: { hp: 2, yield: { berry: 3 }, label: 'Berry Bush', color: '#7a3b8f' },
  seep: { hp: 3, yield: { oil: 3 }, label: 'Amber Seep', color: '#d9931e' },
};

/** Scatter the vale: pines, rocks, bushes, amber seeps, a pond and old stones. */
export function generateWorld(game) {
  const rnd = mulberry32(game.seed);
  const nodes = [];
  const clearOf = (x, y, r) => dist(x, y, WORLD_W / 2, WORLD_H / 2) > r;
  const farFromOthers = (x, y, min) => nodes.every((n) => dist(x, y, n.x, n.y) > min);

  const scatter = (kind, count, minGap) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard++;
      const x = 90 + rnd() * (WORLD_W - 180);
      const y = 90 + rnd() * (WORLD_H - 180);
      if (!clearOf(x, y, 170) || !farFromOthers(x, y, minGap)) continue;
      const def = NODE_KINDS[kind];
      nodes.push({
        id: nodes.length, kind, x, y,
        hp: def.hp, maxHp: def.hp,
        sway: rnd() * Math.PI * 2,
        size: 0.85 + rnd() * 0.45,
      });
      placed++;
    }
  };

  scatter('pine', 64, 74);
  scatter('rock', 34, 84);
  scatter('bush', 30, 90);
  scatter('seep', 16, 120);

  // The still pond, south-west: water you cannot walk through, ringed with reeds.
  game.world.pond = { x: WORLD_W * 0.2, y: WORLD_H * 0.78, r: 150 };
  // Old standing stones, north-east: cover, and a landmark to navigate by.
  game.world.stones = [];
  for (let i = 0; i < 5; i++) {
    game.world.stones.push({
      x: WORLD_W * 0.78 + (rnd() - 0.5) * 220,
      y: WORLD_H * 0.2 + (rnd() - 0.5) * 140,
      h: 46 + rnd() * 40, tilt: (rnd() - 0.5) * 0.3,
    });
  }
  // Ground texture: deterministic patches of ash, moss and ember-grass.
  game.world.patches = [];
  for (let i = 0; i < 260; i++) {
    game.world.patches.push({
      x: rnd() * WORLD_W, y: rnd() * WORLD_H,
      r: 14 + rnd() * 46,
      tone: rnd(),
    });
  }
  game.world.nodes = nodes;
}

/** The nearest node within reach of (x, y), or null. */
export function nearestNode(game, x, y, reach = 74) {
  let best = null;
  let bestD = reach;
  for (const n of game.world.nodes) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

/** Is (x, y) walkable? The pond blocks, the map edge blocks. */
export function walkable(game, x, y) {
  if (x < 26 || y < 26 || x > WORLD_W - 26 || y > WORLD_H - 26) return false;
  const p = game.world.pond;
  if (p && dist(x, y, p.x, p.y) < p.r - 6) return false;
  return true;
}

/** Chop/mine/pick a node: returns what it yielded, or null when out of reach. */
export function hitNode(game, node) {
  node.hp -= 1;
  const def = NODE_KINDS[node.kind];
  if (node.hp > 0) return { done: false, kind: node.kind, left: node.hp };
  const idx = game.world.nodes.indexOf(node);
  if (idx >= 0) game.world.nodes.splice(idx, 1);
  return { done: true, kind: node.kind, yield: { ...def.yield } };
}

/** Total light radius at (x, y) from fires, posts and beacons — the safe ground. */
export function lightAt(game, x, y) {
  let best = 0;
  for (const f of game.world.fires) {
    const d = dist(x, y, f.x, f.y);
    if (d < 170) best = Math.max(best, 170 - d);
  }
  for (const p of game.world.posts) {
    const d = dist(x, y, p.x, p.y);
    if (d < 130) best = Math.max(best, 130 - d);
  }
  for (const b of game.world.beacons) {
    const d = dist(x, y, b.x, b.y);
    if (d < 260 && b.lit) best = Math.max(best, 260 - d);
  }
  return best;
}
