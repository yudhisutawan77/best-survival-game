// Emberlight — shared state: constants, the world clock, and the game factory.
// One job: hold every number the other modules agree on, and nothing else.

export const TILE = 48;
export const WORLD_W = 2400;
export const WORLD_H = 1800;

export const DAY_LENGTH = 95; // seconds of daylight per day
export const NIGHT_LENGTH = 65; // seconds of night per day
export const LAST_NIGHT = 7; // survive nights 1..7, light the beacon, dawn of day 8 rescues you

export const PLAYER_SPEED = 205;
export const PLAYER_RADIUS = 16;

export const LANTERN_BASE_RADIUS = 150;
export const LANTERN_OIL_DRAIN = 0.85; // oil per second while the lantern burns at night
export const CAMPFIRE_RADIUS = 170;
export const POST_RADIUS = 130;

export const HUNGER_DAY_DRAIN = 0.32;
export const HUNGER_NIGHT_DRAIN = 0.5;
export const WISP_TOUCH_DAMAGE = 9;
export const STALKER_TOUCH_DAMAGE = 16;

export const RECIPES = {
  torch: { name: 'Torch', wood: 2, oil: 1, stone: 0, berry: 0, desc: 'Hand light: +60 lantern radius, wisps keep their distance' },
  campfire: { name: 'Campfire', wood: 5, stone: 3, oil: 0, berry: 0, desc: 'Build: warm light, heals you nearby, cooks berries' },
  post: { name: 'Lantern Post', wood: 4, oil: 2, stone: 0, berry: 0, desc: 'Build: a standing lantern that burns all night' },
  meal: { name: 'Cooked Berries', wood: 0, stone: 0, oil: 0, berry: 2, desc: 'Cook at a campfire: +38 hunger. Needs a lit campfire nearby' },
  bandage: { name: 'Moss Bandage', wood: 0, stone: 0, oil: 0, berry: 1, desc: 'Field dressing: +30 health right now' },
  beacon: { name: 'Signal Beacon', wood: 25, stone: 10, oil: 8, berry: 0, desc: 'Build: light it and survive to dawn of Day 8 to be rescued' },
};

/** Mulberry32 — small deterministic PRNG so a seeded world always looks the same. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const lerp = (a, b, t) => a + (b - a) * t;

/** A fresh run. `seed` fixes the vale; the demo scenes override fields after this. */
export function createGame(seed = 20261130) {
  return {
    seed,
    time: 0, // seconds since the run started
    day: 1,
    phase: 'day', // 'day' | 'dusk' | 'night' | 'dawn'
    phaseT: 0, // seconds inside the current phase
    clock: 0.12, // 0..1 across one full day+night; 0 = sunrise
    paused: false,
    over: false,
    won: false,
    overReason: '',
    started: false,
    muted: false,
    player: {
      x: WORLD_W / 2, y: WORLD_H / 2,
      vx: 0, vy: 0, facing: 1,
      health: 100, hunger: 100, oil: 60,
      lanternOn: true, torch: false,
      swingT: 0, swingAngle: 0, hurtT: 0, gatherT: 0,
      inv: { wood: 0, stone: 0, berry: 2, oil: 0 },
      gathered: 0, built: 0, wispsSlain: 0,
    },
    world: { nodes: [], posts: [], fires: [], beacons: [], embers: [] },
    enemies: [],
    floaters: [], // floating "+2 wood" texts
    toasts: [],
    log: [],
    selected: 'campfire', // build/craft selection id
    buildMode: false,
    nightSpawned: 0,
    stats: { swings: 0, chops: 0, cooked: 0 },
  };
}

/** Daylight 0..1 from the clock: 1 at noon, 0 at midnight, with dawn/dusk ramps. */
export function daylight(clock) {
  // clock 0..1: day occupies 0..0.59, dusk 0.59..0.66, night 0.66..0.95, dawn 0.95..1
  if (clock < 0.55) return 1;
  if (clock < 0.66) return 1 - (clock - 0.55) / 0.11;
  if (clock < 0.93) return 0;
  return (clock - 0.93) / 0.07;
}

/** Human clock label for the HUD, e.g. "Day 3 · 21:40". */
export function clockLabel(game) {
  const hours = Math.floor(6 + game.clock * 24) % 24;
  const mins = Math.floor(((6 + game.clock * 24) % 1) * 60);
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const word = game.phase === 'night' || game.phase === 'dusk' ? 'Night' : 'Day';
  return `${word} ${game.day} · ${hh}:${mm}`;
}
