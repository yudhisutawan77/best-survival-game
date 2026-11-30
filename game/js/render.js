// Emberlight — rendering: the vale, the lantern light, the Hollow, the HUD canvas.
// One job: draw everything the player sees, in one place.

import { TILE, WORLD_W, WORLD_H, daylight, clamp, lerp } from './state.js';
import { lanternRadius } from './player.js';

let lightCanvas = null;
let lightCtx = null;

function getLightCanvas(w, h) {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCtx = lightCanvas.getContext('2d');
  }
  if (lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas.width = w;
    lightCanvas.height = h;
  }
  return lightCtx;
}

/** Draw the whole scene: world, things, creatures, light, weather. */
export function render(game, canvas, mouse) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const p = game.player;
  const camX = clamp(p.x - W / 2, 0, Math.max(0, WORLD_W - W));
  const camY = clamp(p.y - H / 2, 0, Math.max(0, WORLD_H - H));
  const sun = daylight(game.clock);

  // --- ground
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, mix('#3d5a34', '#1c2b3a', 1 - sun));
  g.addColorStop(1, mix('#2c4a28', '#141f2e', 1 - sun));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Ash, moss and ember-grass patches.
  for (const patch of game.world.patches) {
    const sx = patch.x - camX;
    const sy = patch.y - camY;
    if (sx < -70 || sy < -70 || sx > W + 70 || sy > H + 70) continue;
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = patch.tone < 0.33 ? '#c9c2ae' : patch.tone < 0.66 ? '#5d7a45' : '#8a6a2f';
    ctx.beginPath();
    ctx.ellipse(sx, sy, patch.r, patch.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The pond, south-west.
  const pond = game.world.pond;
  if (pond) {
    const sx = pond.x - camX;
    const sy = pond.y - camY;
    ctx.fillStyle = mix('#3f6d7a', '#0e1a26', 1 - sun);
    ctx.beginPath();
    ctx.ellipse(sx, sy, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,230,220,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(sx, sy, pond.r - 8, pond.r * 0.72 - 6, 0, 0.4, 2.4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220,235,225,0.5)';
    ctx.beginPath();
    ctx.ellipse(sx - 30, sy - 18, 34, 12, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Old standing stones.
  ctx.save();
  for (const s of game.world.stones || []) {
    const sx = s.x - camX;
    const sy = s.y - camY;
    if (sx < -80 || sy < -120 || sx > W + 80 || sy > H + 80) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(s.tilt);
    ctx.fillStyle = '#6f7480';
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-10, -s.h);
    ctx.lineTo(4, -s.h - 12);
    ctx.lineTo(14, -s.h + 8);
    ctx.lineTo(12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(-10, -s.h, 4, s.h);
    ctx.restore();
  }
  ctx.restore();

  // --- resource nodes
  for (const n of game.world.nodes) {
    const sx = n.x - camX;
    const sy = n.y - camY;
    if (sx < -90 || sy < -110 || sx > W + 90 || sy > H + 90) continue;
    drawNode(ctx, n, sx, sy, game.time);
  }

  // --- buildings
  for (const f of game.world.fires) drawCampfire(ctx, f.x - camX, f.y - camY, game.time);
  for (const b of game.world.posts) drawPost(ctx, b.x - camX, b.y - camY, game.time);
  for (const b of game.world.beacons) drawBeacon(ctx, b.x - camX, b.y - camY, b.lit, game.time);

  // --- enemies
  for (const e of game.enemies) drawEnemy(ctx, e, camX, camY, game.time);

  // --- the survivor
  drawPlayer(ctx, game, p.x - camX, p.y - camY);

  // --- build ghost
  if (game.buildMode && mouse && mouse.inCanvas) {
    const wx = mouse.x + camX;
    const wy = mouse.y + camY;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    const r = game.selected === 'post' ? 26 : game.selected === 'beacon' ? 40 : 30;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // --- floating texts
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px Georgia, serif';
  for (const f of game.floaters) {
    ctx.globalAlpha = clamp(f.t / 1.4, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - camX, f.y - camY - (1.4 - f.t) * 26);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // --- night darkness + lantern light
  drawLighting(ctx, game, W, H, camX, camY, sun);

  // --- embers drifting up through the air
  drawEmbers(ctx, game, W, H, camX, camY);

  // --- vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawNode(ctx, n, sx, sy, time) {
  const sway = Math.sin(time * 0.9 + n.sway) * 0.03;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(sway);
  ctx.scale(n.size, n.size);
  if (n.kind === 'pine') {
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(-4, -6, 8, 16);
    ctx.fillStyle = '#2e6b34';
    for (let i = 0; i < 3; i++) {
      const w = 34 - i * 9;
      const y = -8 - i * 16;
      ctx.beginPath();
      ctx.moveTo(0, y - 18);
      ctx.lineTo(-w / 2, y + 8);
      ctx.lineTo(w / 2, y + 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, -62);
    ctx.lineTo(-8, -38);
    ctx.lineTo(2, -40);
    ctx.closePath();
    ctx.fill();
  } else if (n.kind === 'rock') {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.moveTo(-20, 8);
    ctx.lineTo(-14, -18);
    ctx.lineTo(4, -26);
    ctx.lineTo(20, -8);
    ctx.lineTo(16, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a9adb3';
    ctx.beginPath();
    ctx.moveTo(-14, -18);
    ctx.lineTo(4, -26);
    ctx.lineTo(10, -12);
    ctx.lineTo(-6, -6);
    ctx.closePath();
    ctx.fill();
  } else if (n.kind === 'bush') {
    ctx.fillStyle = '#4a2b57';
    for (const [ox, oy, r] of [[-12, -4, 13], [10, -6, 14], [0, -14, 15], [2, 2, 12]]) {
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c65df0';
    for (const [ox, oy] of [[-14, -8], [8, -12], [0, -20], [14, 0], [-4, 2]]) {
      ctx.beginPath();
      ctx.arc(ox, oy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (n.kind === 'seep') {
    ctx.fillStyle = '#8a5a10';
    ctx.beginPath();
    ctx.ellipse(0, 2, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a91c';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(-6, -2, 3, 0, Math.PI * 2);
    ctx.arc(8, 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hits-left pips.
  if (n.hp < n.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-16, -74, 32, 6);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-16, -74, 32 * (n.hp / n.maxHp), 6);
  }
  ctx.restore();
}

function drawCampfire(ctx, x, y, time) {
  const fl = Math.sin(time * 9 + x) * 3;
  ctx.fillStyle = '#6b4a2a';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a3018';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 2);
  ctx.lineTo(x + 18, y + 8);
  ctx.moveTo(x + 18, y - 2);
  ctx.lineTo(x - 18, y + 8);
  ctx.stroke();
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 - fl);
  ctx.quadraticCurveTo(x + 11, y - 8, x + 4, y + 2);
  ctx.quadraticCurveTo(x - 2, y - 6, x - 9, y + 2);
  ctx.quadraticCurveTo(x - 10, y - 12, x, y - 26 - fl);
  ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.moveTo(x, y - 16 - fl * 0.6);
  ctx.quadraticCurveTo(x + 6, y - 4, x, y + 2);
  ctx.quadraticCurveTo(x - 6, y - 4, x, y - 16 - fl * 0.6);
  ctx.fill();
}

function drawPost(ctx, x, y, time) {
  const fl = Math.sin(time * 7 + y) * 1.5;
  ctx.fillStyle = '#4a3018';
  ctx.fillRect(x - 3, y - 34, 6, 38);
  ctx.fillStyle = '#2c1e10';
  ctx.fillRect(x - 9, y - 40, 18, 7);
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath();
  ctx.arc(x, y - 46 - fl * 0.4, 7 + fl * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(x, y - 46, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBeacon(ctx, x, y, lit, time) {
  ctx.fillStyle = '#5d6068';
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 10);
  ctx.lineTo(x - 18, y - 30);
  ctx.lineTo(x + 18, y - 30);
  ctx.lineTo(x + 26, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7d818a';
  ctx.fillRect(x - 20, y - 34, 40, 8);
  if (lit) {
    const fl = Math.sin(time * 11) * 5;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(x, y - 78 - fl);
    ctx.quadraticCurveTo(x + 20, y - 40, x + 8, y - 30);
    ctx.quadraticCurveTo(x, y - 44, x - 8, y - 30);
    ctx.quadraticCurveTo(x - 18, y - 44, x, y - 78 - fl);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.moveTo(x, y - 58);
    ctx.quadraticCurveTo(x + 9, y - 38, x, y - 30);
    ctx.quadraticCurveTo(x - 9, y - 38, x, y - 58);
    ctx.fill();
  } else {
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath();
    ctx.ellipse(x, y - 34, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEnemy(ctx, e, camX, camY, time) {
  const x = e.x - camX;
  const y = e.y - camY + Math.sin(e.bob) * 4;
  if (e.kind === 'wisp') {
    const pulse = 0.75 + Math.sin(e.flicker * 6) * 0.25;
    ctx.save();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = '#9be8ff';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#cfeeff';
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12303f';
    ctx.beginPath();
    ctx.arc(x - 4, y - 1, 2.2, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = 'rgba(155,232,255,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.quadraticCurveTo(x + Math.sin(e.bob * 2) * 12, y + 26, x - Math.sin(e.bob) * 6, y + 40);
    ctx.stroke();
    if (e.hp < 2) {
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(x - 12, y - 26, 24 * (e.hp / 2), 3);
    }
  } else {
    // The Stalker: a tall dark shape with burning eyes.
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#2a0e2e';
    ctx.beginPath();
    ctx.moveTo(x, y - 34);
    ctx.quadraticCurveTo(x + 20, y - 10, x + 14, y + 16);
    ctx.quadraticCurveTo(x, y + 24, x - 14, y + 16);
    ctx.quadraticCurveTo(x - 20, y - 10, x, y - 34);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(x - 6, y - 12, 3, 0, Math.PI * 2);
    ctx.arc(x + 6, y - 12, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a1040';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 28);
    ctx.lineTo(x - 20, y - 42);
    ctx.moveTo(x + 12, y - 28);
    ctx.lineTo(x + 20, y - 42);
    ctx.stroke();
    if (e.hp < 9) {
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(x - 16, y - 48, 32 * (e.hp / 9), 3);
    }
  }
}

function drawPlayer(ctx, game, x, y) {
  const p = game.player;
  const walking = Math.hypot(p.vx, p.vy) > 20;
  const bob = walking ? Math.sin(game.time * 11) * 2 : Math.sin(game.time * 2) * 0.8;
  ctx.save();
  ctx.translate(x, y + bob * 0.3);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = p.hurtT > 0 ? '#8a2f2f' : '#2f5d50';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(13, -12, 12, 10);
  ctx.lineTo(-12, 10);
  ctx.quadraticCurveTo(-13, -12, 0, -20);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#24473d';
  ctx.beginPath();
  ctx.arc(0, -16, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(p.facing * 2, -15, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2b26';
  ctx.fillRect(p.facing * 2 - 4, -17, 8, 3);
  // Lantern in the facing hand.
  const lx = p.facing * 14;
  const ly = -4;
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.facing * 8, -6);
  ctx.lineTo(lx, ly);
  ctx.stroke();
  ctx.fillStyle = '#2c1e10';
  ctx.fillRect(lx - 4, ly - 7, 8, 11);
  const flick = 0.8 + Math.sin(game.time * 8 + x) * 0.2;
  ctx.fillStyle = `rgba(255,207,94,${p.lanternOn && p.oil > 0 ? flick : 0.12})`;
  ctx.beginPath();
  ctx.arc(lx, ly - 1, 4, 0, Math.PI * 2);
  ctx.fill();
  // Lantern swing arc.
  if (p.swingT > 0) {
    ctx.save();
    ctx.globalAlpha = p.swingT / 0.34;
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 52, p.swingAngle - 0.9, p.swingAngle + 0.9);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawLighting(ctx, game, W, H, camX, camY, sun) {
  const lctx = getLightCanvas(W, H);
  const darkness = 1 - sun; // 0 by day, 1 at midnight
  lctx.clearRect(0, 0, W, H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(6,10,26,${(0.82 * darkness).toFixed(3)})`;
  lctx.fillRect(0, 0, W, H);
  if (darkness > 0.02) {
    lctx.globalCompositeOperation = 'destination-out';
    const p = game.player;
    const lr = lanternRadius(game);
    punchLight(lctx, p.x - camX, p.y - camY, Math.max(lr, 46), 0.96);
    for (const f of game.world.fires) punchLight(lctx, f.x - camX, f.y - camY, 170, 0.95);
    for (const b of game.world.posts) punchLight(lctx, b.x - camX, b.y - camY, 130, 0.93);
    for (const b of game.world.beacons) {
      if (b.lit) punchLight(lctx, b.x - camX, b.y - camY, 260, 0.97);
    }
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

function punchLight(lctx, x, y, r, strength) {
  const g = lctx.createRadialGradient(x, y, r * 0.12, x, y, r);
  g.addColorStop(0, `rgba(0,0,0,${strength})`);
  g.addColorStop(0.7, `rgba(0,0,0,${(strength * 0.55).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = g;
  lctx.beginPath();
  lctx.arc(x, y, r, 0, Math.PI * 2);
  lctx.fill();
}

function drawEmbers(ctx, game, W, H, camX, camY) {
  ctx.save();
  for (const e of game.world.embers) {
    const sx = ((e.x - camX) % (W + 40) + W + 40) % (W + 40) - 20;
    const sy = ((e.y - camY) % (H + 40) + H + 40) % (H + 40) - 20;
    ctx.globalAlpha = e.a;
    ctx.fillStyle = e.c;
    ctx.beginPath();
    ctx.arc(sx, sy, e.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
