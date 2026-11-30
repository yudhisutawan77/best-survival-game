// Emberlight — bootstrap: the loop, input, the day/night machine, the HUD.
// One job: wire every module together and run the game.

import { createGame, DAY_LENGTH, NIGHT_LENGTH, LAST_NIGHT, clockLabel, clamp } from './state.js';
import { generateWorld } from './world.js';
import { movePlayer, tickVitals, gatherAt, eatBerry, lanternRadius, endRun, pushToast } from './player.js';
import { spawnNight, updateEnemies, swingLantern, clearNight } from './enemies.js';
import { craft, placeBuilding, lightBeacon, canAfford } from './crafting.js';
import { render } from './render.js';
import { sfx, ensureAudio, setMuted, startFireLoop } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SCENE = params.get('scene');

let game = createGame(20261130);
generateWorld(game);
seedEmbers(game);

const keys = new Set();
const mouse = { x: 0, y: 0, inCanvas: false };
let last = performance.now();
let nightSpawnDay = 0;
let dawnDay = 0;

// --- error trap: a failed load must be visible, never silent
window.addEventListener('error', (e) => {
  document.title = 'EMBERLIGHT ERROR';
  const el = document.getElementById('err');
  if (el) el.textContent = `ERROR: ${e.message}`;
});
window.__emberlight = { game, ready: false };

function seedEmbers(g) {
  g.world.embers = [];
  for (let i = 0; i < 46; i++) {
    g.world.embers.push({
      x: Math.random() * 2400, y: Math.random() * 1800,
      r: 0.8 + Math.random() * 1.8, a: 0.12 + Math.random() * 0.3,
      c: Math.random() < 0.5 ? '#ffb347' : '#cfd6e4',
      vy: 6 + Math.random() * 14, vx: (Math.random() - 0.5) * 8,
    });
  }
}

// --- photo scenes: real game states for the screenshots (?scene=day|night|defense|beacon)
function applyScene(name) {
  const p = game.player;
  const cx = 1200;
  const cy = 900;
  p.x = cx;
  p.y = cy;
  game.started = true;
  document.getElementById('title').style.display = 'none';
  const putNode = (kind, dx, dy) => {
    const hp = kind === 'rock' ? 4 : kind === 'seep' ? 3 : kind === 'bush' ? 2 : 3;
    game.world.nodes.push({
      id: game.world.nodes.length, kind, x: cx + dx, y: cy + dy,
      hp, maxHp: hp, sway: 0.7, size: 1,
    });
  };
  /** Pull the first n enemies closer so the threat reads in the shot. */
  const pullClose = (n, radius) => {
    for (let i = 0; i < Math.min(n, game.enemies.length); i++) {
      const ang = -0.6 + i * 1.1;
      game.enemies[i].x = cx + Math.cos(ang) * radius;
      game.enemies[i].y = cy + Math.sin(ang) * radius;
    }
  };
  // Clear the middle so the staged nodes read cleanly.
  game.world.nodes = game.world.nodes.filter((n) => Math.hypot(n.x - cx, n.y - cy) > 320);
  if (name === 'day') {
    game.clock = 0.24;
    game.day = 2;
    p.inv = { wood: 6, stone: 4, berry: 5, oil: 3 };
    p.health = 96; p.hunger = 82; p.oil = 64;
    putNode('pine', -150, -70);
    putNode('pine', 190, -40);
    putNode('bush', 130, 110);
    putNode('rock', -190, 90);
    putNode('seep', 230, 130);
  } else if (name === 'night') {
    game.clock = 0.78;
    game.day = 3;
    p.inv = { wood: 12, stone: 8, berry: 4, oil: 9 };
    p.health = 88; p.hunger = 64; p.oil = 72;
    p.torch = true;
    game.world.fires.push({ x: cx - 120, y: cy + 70, lit: true, crackle: 0 });
    putNode('pine', -220, -120);
    putNode('pine', 240, -90);
    spawnNight(game);
    pullClose(2, 250);
  } else if (name === 'defense') {
    game.clock = 0.8;
    game.day = 5;
    p.inv = { wood: 18, stone: 14, berry: 6, oil: 12 };
    p.health = 74; p.hunger = 58; p.oil = 80;
    p.torch = true;
    game.world.fires.push({ x: cx - 130, y: cy + 80, lit: true, crackle: 0 });
    game.world.posts.push({ x: cx + 150, y: cy - 90, lit: true });
    game.world.posts.push({ x: cx - 160, y: cy - 110, lit: true });
    game.world.beacons.push({ x: cx + 60, y: cy + 170, lit: false });
    spawnNight(game);
    pullClose(3, 260);
  } else if (name === 'beacon') {
    game.clock = 0.965;
    game.day = 8;
    p.inv = { wood: 9, stone: 6, berry: 8, oil: 10 };
    p.health = 92; p.hunger = 71; p.oil = 88;
    game.world.fires.push({ x: cx - 140, y: cy + 90, lit: true, crackle: 0 });
    game.world.posts.push({ x: cx + 160, y: cy - 80, lit: true });
    game.world.beacons.push({ x: cx + 40, y: cy - 170, lit: true });
    spawnNight(game);
    game.enemies = game.enemies.slice(0, 3);
  }
  syncPhase();
}

function syncPhase() {
  const c = game.clock;
  game.phase = c < 0.55 ? 'day' : c < 0.66 ? 'dusk' : c < 0.93 ? 'night' : 'dawn';
}

// --- the clock
function tickClock(dt) {
  const total = DAY_LENGTH + NIGHT_LENGTH;
  const prev = game.clock;
  game.clock += dt / total;
  if (game.clock >= 1) {
    game.clock -= 1;
    game.day += 1;
  }
  syncPhase();
  // Dusk: the Hollow wakes.
  if (prev < 0.66 && game.clock >= 0.66 && nightSpawnDay !== game.day) {
    nightSpawnDay = game.day;
    spawnNight(game);
    pushToast(game, `Night ${game.day} falls — the wisps are coming. Keep your lantern lit.`, '#9be8ff');
    sfx('dusk');
  }
  // Dawn: the night burns away; a lit Beacon on Day 8 means rescue.
  if (prev < 0.93 && game.clock >= 0.93 && dawnDay !== game.day) {
    dawnDay = game.day;
    clearNight(game);
    sfx('dawn');
    if (game.day >= LAST_NIGHT + 1 && game.world.beacons.some((b) => b.lit)) {
      endRun(game, true, 'Dawn of Day 8 — the rescue boat saw your Beacon. You survived the Ashen Vale!');
    } else if (game.day <= LAST_NIGHT) {
      pushToast(game, `You survived Night ${game.day}! ${LAST_NIGHT - game.day} night(s) left — build the Beacon.`, '#ffd166');
    }
  }
}

// --- input
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  ensureAudio();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyF') {
    game.player.lanternOn = !game.player.lanternOn;
    pushToast(game, game.player.lanternOn ? 'Lantern lit.' : 'Lantern doused — the dark is closer now.', '#cfd6e4');
    sfx('click');
  }
  if (e.code === 'KeyM') {
    game.muted = !game.muted;
    setMuted(game.muted);
  }
  if (e.code === 'KeyP') game.paused = !game.paused;
  if (e.code === 'KeyE') {
    const n = nearestNodeNearPlayer();
    if (n) gatherAt(game, n.x, n.y);
  }
  if (e.code === 'KeyQ') {
    game.buildMode = !game.buildMode && ['campfire', 'post', 'beacon'].includes(game.selected);
  }
  if (e.code === 'KeyL') lightBeacon(game);
  if (e.code === 'Space') {
    const w = screenToWorld(mouse.x, mouse.y);
    swingLantern(game, w.x, w.y);
  }
  if (e.code === 'KeyR' && game.over) restart();
  const selKeys = { Digit1: 'torch', Digit2: 'campfire', Digit3: 'post', Digit4: 'meal', Digit5: 'bandage', Digit6: 'beacon' };
  if (selKeys[e.code]) {
    selectSlot(selKeys[e.code]);
    sfx('click');
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
  mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  mouse.inCanvas = true;
});
canvas.addEventListener('mouseleave', () => { mouse.inCanvas = false; });
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  if (!game.started || game.over || game.paused) return;
  const w = screenToWorld(mouse.x, mouse.y);
  if (game.buildMode) {
    if (placeBuilding(game, game.selected, w.x, w.y)) game.buildMode = false;
    return;
  }
  const node = nearestNodeAt(w.x, w.y);
  if (node) gatherAt(game, node.x, node.y);
  else swingLantern(game, w.x, w.y);
});

function nearestNodeAt(wx, wy) {
  let best = null;
  let bestD = 60;
  for (const n of game.world.nodes) {
    const d = Math.hypot(n.x - wx, n.y - wy);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function nearestNodeNearPlayer() {
  let best = null;
  let bestD = 96;
  for (const n of game.world.nodes) {
    const d = Math.hypot(n.x - game.player.x, n.y - game.player.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function screenToWorld(sx, sy) {
  const camX = clamp(game.player.x - canvas.width / 2, 0, Math.max(0, 2400 - canvas.width));
  const camY = clamp(game.player.y - canvas.height / 2, 0, Math.max(0, 1800 - canvas.height));
  return { x: sx + camX, y: sy + camY };
}

function selectSlot(id) {
  game.selected = id;
  if (id === 'meal' || id === 'bandage' || id === 'torch') {
    craft(game, id);
    game.buildMode = false;
  } else {
    game.buildMode = true;
  }
  updateHotbar();
}

document.querySelectorAll('#hotbar .slot').forEach((el) => {
  el.addEventListener('click', () => {
    ensureAudio();
    selectSlot(el.dataset.id);
  });
});
document.getElementById('startBtn').addEventListener('click', () => {
  ensureAudio();
  startFireLoop();
  game.started = true;
  document.getElementById('title').style.display = 'none';
  pushToast(game, 'Day 1 — gather wood, stone, berries and amber oil before dark.', '#ffd166');
  sfx('dawn');
});
document.getElementById('againBtn').addEventListener('click', restart);
document.getElementById('eatBtn').addEventListener('click', () => eatBerry(game));

function restart() {
  game = createGame(20261130 + Math.floor(Math.random() * 1000));
  generateWorld(game);
  seedEmbers(game);
  nightSpawnDay = 0;
  dawnDay = 0;
  window.__emberlight.game = game;
  document.getElementById('gameover').style.display = 'none';
  document.getElementById('title').style.display = 'none';
  game.started = true;
}

// --- HUD
const $ = (id) => document.getElementById(id);
function updateHud() {
  const p = game.player;
  $('hpFill').style.width = `${p.health}%`;
  $('hpText').textContent = `${Math.ceil(p.health)}`;
  $('huFill').style.width = `${p.hunger}%`;
  $('huText').textContent = `${Math.ceil(p.hunger)}`;
  $('oilFill').style.width = `${p.oil}%`;
  $('oilText').textContent = `${Math.ceil(p.oil)}`;
  $('clock').textContent = clockLabel(game);
  $('invWood').textContent = p.inv.wood;
  $('invStone').textContent = p.inv.stone;
  $('invBerry').textContent = p.inv.berry;
  $('invOil').textContent = p.inv.oil;
  const beacon = game.world.beacons[0];
  let obj;
  if (game.over) obj = game.won ? 'Rescued!' : 'The Vale took you.';
  else if (beacon && beacon.lit) obj = `Beacon lit — survive to dawn of Day ${LAST_NIGHT + 1}! Nights left: ${Math.max(0, LAST_NIGHT - game.day + 1)}`;
  else if (beacon) obj = 'Beacon built — light it with [L], then survive to dawn of Day 8.';
  else obj = `Survive ${LAST_NIGHT} nights — gather, build a campfire, then raise the Signal Beacon (25 wood, 10 stone, 8 oil).`;
  $('objective').textContent = obj;
  $('nightBadge').textContent = game.phase === 'night' || game.phase === 'dusk' ? `NIGHT ${game.day} / ${LAST_NIGHT}` : `DAY ${game.day}`;
  $('nightBadge').className = game.phase === 'night' || game.phase === 'dusk' ? 'badge night' : 'badge day';
  // Toasts.
  const box = $('toasts');
  box.innerHTML = game.toasts.map((t) => `<div style="color:${t.color}">${t.text}</div>`).join('');
  updateHotbar();
}

function updateHotbar() {
  document.querySelectorAll('#hotbar .slot').forEach((el) => {
    const id = el.dataset.id;
    el.classList.toggle('selected', game.selected === id);
    el.classList.toggle('cant', !canAfford(game, id));
  });
}

// --- main loop
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (game.started && !game.paused && !game.over) {
    game.time += dt;
    tickClock(dt);
    movePlayer(game, dt, keys);
    tickVitals(game, dt);
    updateEnemies(game, dt);
    for (const e of game.world.embers) {
      e.y -= e.vy * dt;
      e.x += e.vx * dt + Math.sin(game.time + e.r * 9) * 6 * dt;
      if (e.y < -20) { e.y = 1820; e.x = Math.random() * 2400; }
    }
    for (const t of game.toasts) t.t -= dt;
    for (const f of game.floaters) f.t -= dt;
    game.toasts = game.toasts.filter((t) => t.t > 0);
    game.floaters = game.floaters.filter((f) => f.t > 0);
  }
  render(game, canvas, mouse);
  updateHud();
  if (game.over) {
    $('overTitle').textContent = game.won ? 'RESCUED — You Survived!' : 'THE VALE TOOK YOU';
    $('overReason').textContent = game.overReason;
    $('overStats').textContent = `Survived to Day ${game.day} • Gathered ${game.player.gathered} times • Built ${game.player.built} things • Wisps slain: ${game.player.wispsSlain}`;
    document.getElementById('gameover').style.display = 'flex';
  }
  requestAnimationFrame(frame);
}

function fitCanvas() {
  canvas.width = 1280;
  canvas.height = 720;
}
fitCanvas();
syncPhase();
if (SCENE) applyScene(SCENE);
updateHotbar();
window.__emberlight.ready = true;
requestAnimationFrame(frame);
