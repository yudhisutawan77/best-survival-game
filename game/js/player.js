// Emberlight — the survivor: movement, gathering, hunger, health and the lantern.
// One job: what the player is and what the player can do.

import {
  PLAYER_SPEED, PLAYER_RADIUS, LANTERN_BASE_RADIUS, LANTERN_OIL_DRAIN,
  HUNGER_DAY_DRAIN, HUNGER_NIGHT_DRAIN, clamp, dist,
} from './state.js';
import { walkable, nearestNode, hitNode } from './world.js';
import { sfx } from './audio.js';

export function movePlayer(game, dt, keys) {
  const p = game.player;
  let mx = 0;
  let my = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
  if (mx === 0 && my === 0) {
    p.vx *= 0.82;
    p.vy *= 0.82;
  } else {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    p.vx = mx * PLAYER_SPEED;
    p.vy = my * PLAYER_SPEED;
    p.facing = mx !== 0 ? Math.sign(mx) : p.facing;
  }
  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;
  if (walkable(game, nx, p.y)) p.x = nx;
  if (walkable(game, p.x, ny)) p.y = ny;
  p.x = clamp(p.x, 26, 2400 - 26);
  p.y = clamp(p.y, 26, 1800 - 26);
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.gatherT > 0) p.gatherT -= dt;
}

/** The lantern's light radius right now: oil, torch and the dark all matter. */
export function lanternRadius(game) {
  const p = game.player;
  if (!p.lanternOn || p.oil <= 0) return 0;
  let r = LANTERN_BASE_RADIUS * (0.45 + 0.55 * (p.oil / 100));
  if (p.torch) r += 60;
  if (game.phase === 'day') r *= 0.55;
  return r;
}

/** Drain hunger and oil, regen near fire, starve when empty. Called once a tick. */
export function tickVitals(game, dt) {
  const p = game.player;
  const night = game.phase === 'night' || game.phase === 'dusk';
  p.hunger -= (night ? HUNGER_NIGHT_DRAIN : HUNGER_DAY_DRAIN) * dt;
  if (p.lanternOn && night && p.oil > 0) {
    p.oil = Math.max(0, p.oil - LANTERN_OIL_DRAIN * dt);
    if (p.oil <= 0) pushToast(game, 'The lantern gutters out — find amber oil!', '#ffb347');
  }
  // Warmth heals: standing in campfire light mends you, slowly.
  let nearFire = false;
  for (const f of game.world.fires) {
    if (dist(p.x, p.y, f.x, f.y) < 150) { nearFire = true; break; }
  }
  if (nearFire && p.health < 100) p.health = Math.min(100, p.health + 2.2 * dt);
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.health -= 2.5 * dt;
    if (p.health <= 0) endRun(game, false, 'Starved in the dark — hunger reached zero.');
  }
  p.health = clamp(p.health, 0, 100);
  p.hunger = clamp(p.hunger, 0, 100);
}

export function hurtPlayer(game, amount, cause) {
  const p = game.player;
  if (p.hurtT > 0 || game.over) return;
  p.health -= amount;
  p.hurtT = 0.9;
  sfx('hurt');
  pushFloater(game, p.x, p.y - 26, `-${amount} HP`, '#ff6b6b');
  if (p.health <= 0) {
    p.health = 0;
    endRun(game, false, cause || 'Taken by the Hollow.');
  }
}

export function endRun(game, won, reason) {
  if (game.over) return;
  game.over = true;
  game.won = won;
  game.overReason = reason;
  sfx(won ? 'win' : 'lose');
}

/** Gather the node under the cursor (or nearest): a swing of the hand-axe. */
export function gatherAt(game, wx, wy) {
  const p = game.player;
  if (game.over || p.gatherT > 0) return;
  const node = nearestNode(game, wx, wy, 86);
  if (!node) {
    const near = nearestNode(game, p.x, p.y, 86);
    if (!near) return;
    return gatherNode(game, near);
  }
  if (dist(p.x, p.y, node.x, node.y) > 96) {
    pushToast(game, 'Too far — walk closer to gather.', '#cfd6e4');
    return;
  }
  gatherNode(game, node);
}

function gatherNode(game, node) {
  const p = game.player;
  p.gatherT = 0.34;
  p.swingT = 0.3;
  p.swingAngle = Math.atan2(node.y - p.y, node.x - p.x);
  sfx('chop');
  game.stats.chops++;
  const res = hitNode(game, node);
  if (!res.done) {
    pushFloater(game, node.x, node.y - 30, `${res.left} hits left`, '#e8e2d0');
    return;
  }
  const y = res.yield;
  for (const [k, v] of Object.entries(y)) {
    p.inv[k] = (p.inv[k] ?? 0) + v;
    const label = k === 'wood' ? 'Wood' : k === 'stone' ? 'Stone' : k === 'berry' ? 'Berries' : 'Amber Oil';
    pushFloater(game, node.x, node.y - 34, `+${v} ${label}`, '#ffd166');
  }
  p.gathered++;
  sfx('pickup');
  if (p.gathered === 1) pushToast(game, 'Gathered! Wood builds campfires — stone and oil build the Beacon.', '#ffd166');
}

/** Eat raw berries from the pack: small hunger now, cooked is better. */
export function eatBerry(game) {
  const p = game.player;
  if (p.inv.berry <= 0 || p.hunger >= 100 || game.over) return false;
  p.inv.berry -= 1;
  p.hunger = Math.min(100, p.hunger + 12);
  sfx('eat');
  pushFloater(game, p.x, p.y - 26, '+12 Hunger', '#9be15d');
  return true;
}

export function pushToast(game, text, color = '#e8e2d0') {
  game.toasts.push({ text, color, t: 4.2 });
  if (game.toasts.length > 4) game.toasts.shift();
}

export function pushFloater(game, x, y, text, color) {
  game.floaters.push({ x, y, text, color, t: 1.4 });
  if (game.floaters.length > 24) game.floaters.shift();
}
