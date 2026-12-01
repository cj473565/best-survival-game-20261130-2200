// Emberfall — everything the player sees: the island, its creatures, the
// campfire light, the night darkness and the HUD. All drawing is flat canvas
// shapes in one palette, so the game needs no image assets at all.
import { CONFIG } from './config.js';
import { clockLabel, darknessAt } from './world.js';

const GRASS_A = '#5a8547';
const GRASS_B = '#557e44';
const GRASS_C = '#63914f';

// A soft radial glow, drawn with a cached gradient per light.
function glow(ctx, x, y, radius, color) {
  const g = ctx.createRadialGradient(x, y, 8, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 0.9 + t.sway) * 2;
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(t.x - 3, t.y - 4, 6, 16);
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath();
  ctx.moveTo(t.x + sway - 20 * t.size, t.y - 2);
  ctx.lineTo(t.x + sway, t.y - 46 * t.size);
  ctx.lineTo(t.x + sway + 20 * t.size, t.y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a7d33';
  ctx.beginPath();
  ctx.moveTo(t.x + sway - 14 * t.size, t.y - 18);
  ctx.lineTo(t.x + sway, t.y - 52 * t.size);
  ctx.lineTo(t.x + sway + 14 * t.size, t.y - 18);
  ctx.closePath();
  ctx.fill();
  if (t.hp < t.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(t.x - 14, t.y - 62, 28, 5);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(t.x - 14, t.y - 62, 28 * (t.hp / t.maxHp), 5);
  }
}

function drawRock(ctx, r) {
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y, 20 * r.size, 14 * r.size, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.ellipse(r.x - 4, r.y - 4, 11 * r.size, 7 * r.size, 0.4, 0, Math.PI * 2);
  ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(r.x - 14, r.y - 26, 28, 5);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(r.x - 14, r.y - 26, 28 * (r.hp / r.maxHp), 5);
  }
}

function drawBush(ctx, b) {
  ctx.fillStyle = '#3c7a34';
  ctx.beginPath();
  ctx.arc(b.x, b.y, 15 * b.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4c9440';
  ctx.beginPath();
  ctx.arc(b.x - 7, b.y - 4, 9 * b.size, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.arc(b.x - 5, b.y - 2, 3.4, 0, Math.PI * 2);
    ctx.arc(b.x + 5, b.y + 2, 3.4, 0, Math.PI * 2);
    ctx.arc(b.x + 1, b.y - 7, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrassTuft(ctx, g) {
  ctx.strokeStyle = '#7fb069';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = -1; i <= 1; i++) {
    ctx.moveTo(g.x + i * 5, g.y + 4);
    ctx.lineTo(g.x + i * 6, g.y - 8 * g.size);
  }
  ctx.stroke();
}

function drawPond(ctx, p) {
  ctx.fillStyle = '#3f7fa8';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5b9ec4';
  ctx.beginPath();
  ctx.ellipse(p.x - 12, p.y - 8, p.rx * 0.55, p.ry * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFlower(ctx, f) {
  const colors = ['#f2c14e', '#e8839b', '#ffffff', '#c99df2'];
  ctx.fillStyle = colors[f.hue];
  ctx.beginPath();
  ctx.arc(f.x, f.y, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawFire(ctx, f, time) {
  const flame = 1 + Math.sin(time * 9 + f.x) * 0.12;
  ctx.fillStyle = '#5b4636';
  ctx.beginPath();
  ctx.ellipse(f.x, f.y + 6, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (f.burn > 0) {
    glow(ctx, f.x, f.y, 60 * flame, 'rgba(255,150,40,0.55)');
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.moveTo(f.x - 11, f.y + 4);
    ctx.quadraticCurveTo(f.x - 6, f.y - 26 * flame, f.x, f.y - 12 * flame);
    ctx.quadraticCurveTo(f.x + 6, f.y - 26 * flame, f.x + 11, f.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(f.x - 6, f.y + 4);
    ctx.quadraticCurveTo(f.x, f.y - 14 * flame, f.x + 6, f.y + 4);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#3a3a3a';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWall(ctx, w) {
  ctx.fillStyle = '#8a6b42';
  ctx.fillRect(w.x - 26, w.y - 8, 52, 16);
  ctx.fillStyle = '#a8845a';
  for (let i = 0; i < 4; i++) ctx.fillRect(w.x - 24 + i * 13, w.y - 8, 3, 16);
}

// A few embers drift up from a burning fire: the night's warmest detail.
function drawEmbers(ctx, f, time) {
  if (f.burn <= 0) return;
  for (let i = 0; i < 5; i++) {
    const rise = ((time * 14 + i * 23) % 52);
    const x = f.x + Math.sin(time * 1.7 + i * 2.4) * 9 + (i - 2) * 5;
    const y = f.y - 8 - rise;
    ctx.fillStyle = `rgba(255,${150 + (i % 2) * 60},40,${0.85 * (1 - rise / 52)})`;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- Creatures -----------------------------------------------------------

function drawPlayer(ctx, p, time) {
  const bob = Math.sin(time * 6) * 1.5;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak and hood.
  ctx.fillStyle = p.hurtTimer > 0 ? '#ff6b5e' : '#c96f2e';
  ctx.beginPath();
  ctx.arc(0, 0, CONFIG.player.radius, 0, Math.PI * 2);
  ctx.fill();
  // Pale rim so the survivor reads against grass and night alike.
  ctx.strokeStyle = 'rgba(255,235,200,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8a4d1d';
  ctx.beginPath();
  ctx.arc(0, -3, 10, 0, Math.PI * 2);
  ctx.fill();
  // Face and eyes look where the player aims.
  const ex = Math.cos(p.angle) * 4;
  const ey = Math.sin(p.angle) * 4;
  ctx.fillStyle = '#ffe0b3';
  ctx.beginPath();
  ctx.arc(ex, ey - 3, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.arc(ex + 2, ey - 4, 1.4, 0, Math.PI * 2);
  ctx.arc(ex + 2, ey - 1, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand, torch glow handled by the lighting pass.
  if (p.hasSpear) {
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(p.angle) * 12, Math.sin(p.angle) * 12);
    ctx.lineTo(Math.cos(p.angle) * 34, Math.sin(p.angle) * 34);
    ctx.stroke();
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath();
    ctx.moveTo(Math.cos(p.angle) * 42, Math.sin(p.angle) * 42);
    ctx.lineTo(Math.cos(p.angle + 2.6) * 32, Math.sin(p.angle + 2.6) * 32);
    ctx.lineTo(Math.cos(p.angle - 2.6) * 32, Math.sin(p.angle - 2.6) * 32);
    ctx.closePath();
    ctx.fill();
  }
  // Swing arc while attacking.
  if (p.swingAnim > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 46, p.angle - 0.9, p.angle + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWolf(ctx, w, hunting) {
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(w.angle);
  ctx.fillStyle = w.hurtTimer > 0 ? '#ff8a7a' : '#6f7680';
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Dark outline so the wolf reads against grass and night alike.
  ctx.strokeStyle = '#2b2f36';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Snout and ears.
  ctx.fillStyle = w.hurtTimer > 0 ? '#ff8a7a' : '#6f7680';
  ctx.beginPath();
  ctx.moveTo(16, -6);
  ctx.lineTo(30, 0);
  ctx.lineTo(16, 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, -9);
  ctx.lineTo(-2, -19);
  ctx.lineTo(3, -9);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 9);
  ctx.lineTo(-2, 19);
  ctx.lineTo(3, 9);
  ctx.closePath();
  ctx.fill();
  // Eyes glow red at night.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(11, -4, 2.8, 0, Math.PI * 2);
  ctx.arc(11, 4, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // A hunting wolf warns you: red mark above it while it closes in.
  if (hunting) {
    ctx.save();
    ctx.translate(w.x, w.y - 30);
    ctx.fillStyle = '#ff3b30';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 0);
    ctx.restore();
  }
}

function drawRabbit(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(r.angle);
  ctx.fillStyle = '#d8cfc0';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9bda9';
  ctx.beginPath();
  ctx.ellipse(-8, -4, 4, 7, -0.4, 0, Math.PI * 2);
  ctx.ellipse(-8, 4, 4, 7, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- The whole scene -----------------------------------------------------

// Draw the world inside the camera view, then the night darkness with light
// holes, then the HUD. `state` is the game state from main.js.
export function render(ctx, state) {
  const { world, player, camera, time } = state;
  const vw = CONFIG.viewWidth;
  const vh = CONFIG.viewHeight;
  ctx.save();
  ctx.clearRect(0, 0, vw, vh);
  ctx.translate(-camera.x, -camera.y);

  // Ground: two-tone checker of soft grass, then the ponds.
  for (let gx = 0; gx < CONFIG.worldWidth; gx += 130) {
    for (let gy = 0; gy < CONFIG.worldHeight; gy += 130) {
      ctx.fillStyle = ((gx + gy) / 130) % 2 === 0 ? GRASS_A : GRASS_B;
      ctx.fillRect(gx, gy, 130, 130);
    }
  }
  ctx.fillStyle = GRASS_C;
  for (let i = 0; i < 40; i++) {
    const x = ((i * 397) % CONFIG.worldWidth) + 40;
    const y = ((i * 251) % CONFIG.worldHeight) + 30;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of world.ponds) drawPond(ctx, p);
  for (const f of world.flowers) drawFlower(ctx, f);
  for (const g of world.grass) drawGrassTuft(ctx, g);
  for (const w of world.walls) drawWall(ctx, w);
  for (const f of world.fires) drawFire(ctx, f, time);
  for (const f of world.fires) drawEmbers(ctx, f, time);

  // Creatures sorted by y so nearer ones overlap farther ones.
  const actors = [
    ...world.trees.map((t) => ({ y: t.y, draw: () => drawTree(ctx, t, time) })),
    ...world.rocks.map((r) => ({ y: r.y, draw: () => drawRock(ctx, r) })),
    ...world.bushes.map((b) => ({ y: b.y, draw: () => drawBush(ctx, b) })),
    ...state.rabbits.map((r) => ({ y: r.y, draw: () => drawRabbit(ctx, r) })),
    ...state.wolves.map((w) => ({
      y: w.y,
      draw: () => drawWolf(ctx, w, Math.hypot(w.x - player.x, w.y - player.y) < 340),
    })),
    { y: player.y, draw: () => drawPlayer(ctx, player, time) },
  ];
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw();

  // Night darkness with holes cut where the fires and the torch burn.
  const dark = darknessAt(state.dayFrac);
  if (dark > 0.02) {
    const light = document.createElement('canvas');
    light.width = vw;
    light.height = vh;
    const lctx = light.getContext('2d');
    lctx.fillStyle = `rgba(8,12,34,${0.78 * dark})`;
    lctx.fillRect(0, 0, vw, vh);
    lctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const f of world.fires) {
      if (f.burn > 0) holes.push([f.x - camera.x, f.y - camera.y, CONFIG.fire.lightRadius]);
    }
    if (player.hasTorch) holes.push([player.x - camera.x, player.y - camera.y, CONFIG.torchLightRadius]);
    holes.push([player.x - camera.x, player.y - camera.y, 90]);
    for (const [hx, hy, hr] of holes) {
      const g = lctx.createRadialGradient(hx, hy, 10, hx, hy, hr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(hx, hy, hr, 0, Math.PI * 2);
      lctx.fill();
    }
    ctx.drawImage(light, camera.x, camera.y);
  }
  ctx.restore();

  drawHud(ctx, state);
}

// ---- HUD -----------------------------------------------------------------

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2);
}

function drawHud(ctx, state) {
  const p = state.player;
  const vw = CONFIG.viewWidth;
  // Top-left: health, hunger and the clock.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  bar(ctx, 18, 16, 220, 20, p.health / 100, '#e5484d', `♥ ${Math.ceil(p.health)}`);
  bar(ctx, 18, 42, 220, 20, p.hunger / 100, '#f2a93b', `🍗 ${Math.ceil(p.hunger)}`);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(18, 68, 220, 26);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(clockLabel(state.elapsed), 28, 86);
  const day = 1 + Math.floor(state.elapsed / CONFIG.dayLengthSec);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(state.over ? '— the run is over —' : objectiveLine(state), 28, 106);
  void day;

  // Top-right: score and kills.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(vw - 218, 16, 200, 52);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`Days survived: ${day - 1}`, vw - 28, 36);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`Wolves beaten: ${p.kills} · Gathered: ${p.gathered}`, vw - 28, 56);

  // Bottom: inventory and crafting.
  const invY = CONFIG.viewHeight - 92;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(18, invY, 430, 74);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('INVENTORY', 30, invY + 18);
  ctx.font = '15px sans-serif';
  const items = [
    ['🪵', p.inv.wood], ['🪨', p.inv.stone], ['🌾', p.inv.fiber],
    ['🫐', p.inv.berry], ['🍖', p.inv.meat],
  ];
  items.forEach(([icon, n], i) => {
    ctx.fillText(`${icon} ${n}`, 30 + i * 82, invY + 46);
  });
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#cfd6dd';
  ctx.fillText('E: eat berry · Click / Space: gather & fight', 30, invY + 64);

  // Crafting panel, bottom-right.
  const crafts = [
    ['1', 'Campfire', '5🪵 3🪨'],
    ['2', 'Torch', '2🪵 1🌾'],
    ['3', 'Spear', '3🪵 2🪨'],
    ['4', 'Wall', '6🪵'],
    ['5', 'Cooked meal', '2🫐/1🍖 @ fire'],
  ];
  const cx = vw - 268;
  const cy = CONFIG.viewHeight - 172;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(cx, cy, 250, 154);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('CRAFT  (press 1–5)', cx + 12, cy + 18);
  ctx.font = '13px sans-serif';
  crafts.forEach(([key, name, cost], i) => {
    const owned = (key === '2' && p.hasTorch) || (key === '3' && p.hasSpear);
    ctx.fillStyle = owned ? '#7ee787' : '#fff';
    ctx.fillText(`[${key}] ${name}`, cx + 12, cy + 42 + i * 22);
    ctx.fillStyle = '#cfd6dd';
    ctx.fillText(cost, cx + 150, cy + 42 + i * 22);
  });

  // Recent messages, above the inventory.
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'left';
  state.messages.slice(-3).forEach((m, i) => {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    const w = ctx.measureText(m).width + 16;
    ctx.fillRect(18, invY - 30 - i * 24, w, 20);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(m, 26, invY - 15 - i * 24);
  });
}

// One-line objective that changes with the run's state.
function objectiveLine(state) {
  const p = state.player;
  if (state.elapsed < 20) return 'Gather wood & stone — build a campfire before dark';
  if (!state.world.fires.some((f) => f.burn > 0)) return 'Build a campfire [1] before night falls';
  if (state.dayFrac > 0.5 && state.dayFrac < 0.7) return 'Dusk — get to your fire, wolves are coming';
  if (state.dayFrac >= 0.62) return 'Night — stay in the firelight!';
  return 'Survive — gather, craft, eat, endure';
}
