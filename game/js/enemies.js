// Emberlight — the Hollow: wisps and the Stalker that hunt in the dark.
// One job: the threat. Wisps fear light; the dark is their country.

import { WORLD_W, WORLD_H, clamp, dist, mulberry32 } from './state.js';
import { lightAt } from './world.js';
import { hurtPlayer, lanternRadius, pushFloater } from './player.js';
import { sfx } from './audio.js';

/** Spawn tonight's wisps: more each night, plus a Stalker from night 3 on. */
export function spawnNight(game) {
  const count = 3 + game.day; // night 1: 4 wisps … night 7: 10
  const rnd = mulberry32(game.seed * 31 + game.day * 977);
  game.nightSpawned = count;
  for (let i = 0; i < count; i++) {
    const angle = rnd() * Math.PI * 2;
    const r = 420 + rnd() * 260;
    game.enemies.push(makeWisp(game, game.player.x + Math.cos(angle) * r, game.player.y + Math.sin(angle) * r, rnd));
  }
  if (game.day >= 3) {
    const angle = rnd() * Math.PI * 2;
    game.enemies.push(makeStalker(game, game.player.x + Math.cos(angle) * 640, game.player.y + Math.sin(angle) * 640));
  }
}

function makeWisp(game, x, y, rnd) {
  return {
    kind: 'wisp', x: clamp(x, 40, WORLD_W - 40), y: clamp(y, 40, WORLD_H - 40),
    hp: 2, speed: 62 + game.day * 5, r: 13,
    bob: rnd() * Math.PI * 2, touchCd: 0, flicker: rnd() * 10,
  };
}

function makeStalker(game, x, y) {
  return {
    kind: 'stalker', x: clamp(x, 40, WORLD_W - 40), y: clamp(y, 40, WORLD_H - 40),
    hp: 9, speed: 96, r: 22, bob: 0, touchCd: 0, flicker: 0,
  };
}

/** One tick of the hunt: drift, avoid light, close in, strike. */
export function updateEnemies(game, dt) {
  const p = game.player;
  const lr = lanternRadius(game);
  for (const e of game.enemies) {
    e.bob += dt * 2.2;
    e.flicker += dt;
    if (e.touchCd > 0) e.touchCd -= dt;
    const d = dist(e.x, e.y, p.x, p.y);
    const inLantern = d < lr + 6;
    const inBuiltLight = lightAt(game, e.x, e.y) > 4;
    const lit = inLantern || inBuiltLight;
    // Light burns the Hollow: standing in it eats their health.
    if (lit) {
      e.hp -= (e.kind === 'wisp' ? 0.9 : 0.45) * dt;
      if (e.hp <= 0) {
        killEnemy(game, e, 'burned in the light');
        continue;
      }
    }
    // Steering: wisps circle the light's edge, then dart in when it shrinks.
    let tx = p.x;
    let ty = p.y;
    if (lit && e.kind === 'wisp') {
      // Back off to just outside the lantern's edge and prowl.
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      tx = p.x + Math.cos(ang) * (lr + 42);
      ty = p.y + Math.sin(ang) * (lr + 42);
    }
    const dx = tx - e.x;
    const dy = ty - e.y;
    const len = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(e.bob * 1.7) * 0.55;
    const px = -dy / len;
    const py = dx / len;
    const sp = e.speed * (lit ? 0.55 : 1);
    e.x += (dx / len + px * wob) * sp * dt;
    e.y += (dy / len + py * wob) * sp * dt;
    e.x = clamp(e.x, 30, WORLD_W - 30);
    e.y = clamp(e.y, 30, WORLD_H - 30);
    // Touch: a cold hand on the shoulder.
    if (d < e.r + 15 && e.touchCd <= 0) {
      e.touchCd = 1.1;
      hurtPlayer(game, e.kind === 'wisp' ? 9 : 16, e.kind === 'wisp' ? 'A wisp drank your warmth.' : 'The Stalker caught you.');
    }
  }
  game.enemies = game.enemies.filter((e) => e.hp > 0);
}

function killEnemy(game, e, how) {
  e.hp = 0;
  game.player.wispsSlain++;
  pushFloater(game, e.x, e.y - 20, e.kind === 'wisp' ? 'Wisp ' + how + '!' : 'Stalker ' + how + '!', '#9be8ff');
  sfx('wispDie');
}

/** The lantern swing: a short arc that scatters wisps and hurts them up close. */
export function swingLantern(game, wx, wy) {
  const p = game.player;
  if (game.over || p.swingT > 0) return;
  p.swingT = 0.34;
  p.swingAngle = Math.atan2(wy - p.y, wx - p.x);
  game.stats.swings++;
  sfx('swing');
  let hitAny = false;
  for (const e of game.enemies) {
    const d = dist(p.x, p.y, e.x, e.y);
    if (d > 92) continue;
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let diff = Math.abs(ang - p.swingAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.25) continue;
    hitAny = true;
    e.hp -= 1;
    // Knock the thing back into the dark.
    e.x += Math.cos(ang) * 46;
    e.y += Math.sin(ang) * 46;
    if (e.hp <= 0) killEnemy(game, e, 'struck down');
  }
  if (hitAny) sfx('hit');
}

/** At dawn the Hollow burns away — what is left of the night flees. */
export function clearNight(game) {
  for (const e of game.enemies) {
    pushFloater(game, e.x, e.y - 18, 'Dawn burns it away', '#ffd166');
  }
  game.enemies = [];
}
