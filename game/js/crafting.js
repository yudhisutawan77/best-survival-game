// Emberlight — making and building: recipes, campfires, lantern posts, the Beacon.
// One job: turn gathered stuff into things that keep you alive.

import { RECIPES, dist } from './state.js';
import { pushToast, pushFloater } from './player.js';
import { sfx } from './audio.js';

export function canAfford(game, id) {
  const r = RECIPES[id];
  const inv = game.player.inv;
  return (inv.wood ?? 0) >= r.wood && (inv.stone ?? 0) >= r.stone && (inv.oil ?? 0) >= r.oil && (inv.berry ?? 0) >= r.berry;
}

function pay(game, id) {
  const r = RECIPES[id];
  const inv = game.player.inv;
  inv.wood -= r.wood;
  inv.stone -= r.stone;
  inv.oil -= r.oil;
  inv.berry -= r.berry;
}

function costText(id) {
  const r = RECIPES[id];
  const parts = [];
  if (r.wood) parts.push(`${r.wood} wood`);
  if (r.stone) parts.push(`${r.stone} stone`);
  if (r.oil) parts.push(`${r.oil} oil`);
  if (r.berry) parts.push(`${r.berry} berries`);
  return parts.join(' + ') || 'free';
}

/** Craft something carried: torch, meal, bandage. Returns true when it worked. */
export function craft(game, id) {
  const p = game.player;
  if (game.over) return false;
  if (id === 'meal') {
    let nearFire = false;
    for (const f of game.world.fires) if (dist(p.x, p.y, f.x, f.y) < 190) { nearFire = true; break; }
    if (!nearFire) {
      pushToast(game, 'Cooked berries need a lit campfire nearby.', '#ffb347');
      return false;
    }
  }
  if (!canAfford(game, id)) {
    pushToast(game, `Not enough: ${RECIPES[id].name} needs ${costText(id)}.`, '#ff9d9d');
    return false;
  }
  pay(game, id);
  if (id === 'torch') {
    p.torch = true;
    pushToast(game, 'Torch lit — your light reaches further now.', '#ffd166');
  } else if (id === 'meal') {
    p.hunger = Math.min(100, p.hunger + 38);
    game.stats.cooked++;
    pushFloater(game, p.x, p.y - 26, '+38 Hunger (cooked)', '#9be15d');
    sfx('eat');
  } else if (id === 'bandage') {
    p.health = Math.min(100, p.health + 30);
    pushFloater(game, p.x, p.y - 26, '+30 Health', '#9be15d');
    sfx('heal');
  }
  sfx('craft');
  return true;
}

/** Place a building at (wx, wy): campfire, lantern post or the Signal Beacon. */
export function placeBuilding(game, id, wx, wy) {
  const p = game.player;
  if (game.over) return false;
  if (id === 'beacon' && game.world.beacons.length > 0) {
    pushToast(game, 'The Beacon already stands.', '#cfd6e4');
    return false;
  }
  if (dist(p.x, p.y, wx, wy) > 150) {
    pushToast(game, 'Too far — build within reach of your hands.', '#cfd6e4');
    return false;
  }
  if (!canAfford(game, id)) {
    pushToast(game, `Not enough: ${RECIPES[id].name} needs ${costText(id)}.`, '#ff9d9d');
    return false;
  }
  // Keep buildings out of the pond and off each other.
  const pond = game.world.pond;
  if (pond && dist(wx, wy, pond.x, pond.y) < pond.r + 20) {
    pushToast(game, 'Too wet to build here.', '#cfd6e4');
    return false;
  }
  for (const f of [...game.world.fires, ...game.world.posts, ...game.world.beacons]) {
    if (dist(wx, wy, f.x, f.y) < 46) {
      pushToast(game, 'Something already stands there.', '#cfd6e4');
      return false;
    }
  }
  pay(game, id);
  if (id === 'campfire') {
    game.world.fires.push({ x: wx, y: wy, lit: true, crackle: Math.random() * 10 });
    pushToast(game, 'Campfire built — warmth heals, light holds the Hollow back.', '#ffd166');
  } else if (id === 'post') {
    game.world.posts.push({ x: wx, y: wy, lit: true });
    pushToast(game, 'Lantern Post raised — a circle of safety that burns all night.', '#ffd166');
  } else if (id === 'beacon') {
    game.world.beacons.push({ x: wx, y: wy, lit: false });
    pushToast(game, 'The Beacon stands! Light it with [L] and survive to dawn of Day 8.', '#ffd166');
  }
  p.built++;
  sfx('build');
  return true;
}

/** Light the Beacon (key L): the endgame begins — hold until dawn of Day 8. */
export function lightBeacon(game) {
  const p = game.player;
  const b = game.world.beacons[0];
  if (!b || b.lit || game.over) return false;
  if (dist(p.x, p.y, b.x, b.y) > 120) {
    pushToast(game, 'Walk up to the Beacon to light it.', '#cfd6e4');
    return false;
  }
  b.lit = true;
  pushToast(game, 'THE BEACON IS LIT — its fire can be seen for miles. Survive to dawn!', '#ffd166');
  sfx('beacon');
  return true;
}
