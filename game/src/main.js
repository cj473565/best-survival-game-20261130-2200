// Emberfall — the game loop: state, timing, screens and the shot stager.
// The game reads ?shot=start|play|night|end&seed=N to pose a fixed scene for
// its screenshots; with no query it starts on the title screen.
import { CONFIG } from './config.js';
import { mulberry32 } from './random.js';
import { generateWorld, dayFraction } from './world.js';
import {
  makePlayer, makeWolf, makeRabbit, movePlayer, playerSwing,
  updateWolf, updateRabbit, updateVitals, updateFires,
  maybeSpawnWolves, craft, eatBerry,
} from './entities.js';
import { createInput, moveVector } from './input.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1');

// ---- Tiny synth: one oscillator blip per event, no audio assets. ----------
let audioCtx = null;
function blip(freq, dur, type = 'sine', gain = 0.08) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}
const SFX = {
  chop: () => blip(180, 0.08, 'square', 0.05),
  mine: () => blip(120, 0.1, 'square', 0.06),
  pick: () => blip(660, 0.09, 'sine', 0.06),
  hit: () => blip(220, 0.07, 'sawtooth', 0.05),
  hurt: () => blip(110, 0.25, 'sawtooth', 0.09),
  craft: () => { blip(520, 0.1, 'sine', 0.06); setTimeout(() => blip(780, 0.12, 'sine', 0.06), 90); },
  eat: () => blip(440, 0.08, 'sine', 0.05),
  swing: () => blip(300, 0.05, 'sine', 0.03),
};

// ---- State -----------------------------------------------------------------

function newState() {
  const rng = mulberry32(seed * 7919 + 13);
  const world = generateWorld(seed);
  const player = makePlayer(CONFIG.worldWidth / 2, CONFIG.worldHeight / 2);
  const rabbits = [];
  for (let i = 0; i < 4; i++) {
    rabbits.push(makeRabbit(
      CONFIG.worldWidth / 2 + (rng() - 0.5) * 700,
      CONFIG.worldHeight / 2 + (rng() - 0.5) * 500, rng,
    ));
  }
  return {
    world, player, rabbits, wolves: [],
    rng, elapsed: 0, dayFrac: 0.08, time: 0,
    camera: { x: 0, y: 0 },
    messages: [], sfx: null, over: false, won: false,
    screen: shot ? 'play' : 'title',
    coldWarned: false, spawnTimer: 0,
  };
}

const state = newState();
const input = createInput(canvas);

// Pose a fixed scene for each screenshot: same seed, same layout, and the
// resources, fire and wolves a player would have at that moment of a run.
function stageShot() {
  const p = state.player;
  if (shot === 'start') {
    state.screen = 'title';
    state.elapsed = 12;
  } else if (shot === 'play') {
    state.elapsed = 55;
    p.inv.wood = 7;
    p.inv.stone = 4;
    p.inv.berry = 3;
    p.inv.fiber = 2;
    p.gathered = 16;
    p.crafted = 1;
    p.x += 40;
    p.y -= 30;
    state.messages.push('+3 wood');
  } else if (shot === 'night') {
    state.elapsed = CONFIG.dayLengthSec * 0.78;
    p.inv.wood = 4;
    p.inv.stone = 1;
    p.inv.berry = 2;
    p.inv.meat = 2;
    p.hasTorch = true;
    p.hunger = 62;
    p.health = 81;
    p.gathered = 26;
    p.kills = 1;
    p.crafted = 2;
    state.world.fires.push({ x: p.x + 120, y: p.y - 60, burn: 200 });
    state.world.fires.push({ x: p.x - 40, y: p.y + 90, burn: 200 });
    state.wolves.push(makeWolf(p.x + 330, p.y - 140, state.rng));
    state.wolves.push(makeWolf(p.x - 300, p.y + 180, state.rng));
    state.messages.push('Wolves prowl in the dark…');
    state.messages.push('Campfire lit — its glow keeps wolves back.');
  } else if (shot === 'fight') {
    // Dusk combat: the player, spear in hand, mid-swing at a lunging wolf,
    // a lit campfire and a raised wall behind, a second wolf closing in.
    state.elapsed = CONFIG.dayLengthSec * 0.58;
    p.hasSpear = true;
    p.hasTorch = true;
    p.swingAnim = 0.22;
    p.angle = Math.atan2(20, 170);
    p.inv.wood = 8;
    p.inv.stone = 5;
    p.inv.berry = 3;
    p.inv.fiber = 2;
    p.inv.meat = 2;
    p.gathered = 31;
    p.kills = 2;
    p.crafted = 3;
    p.health = 88;
    p.hunger = 74;
    state.world.fires.push({ x: p.x + 120, y: p.y - 70, burn: 200 });
    state.world.walls.push({ x: p.x - 100, y: p.y + 50, hp: 40 });
    const w1 = makeWolf(p.x + 170, p.y + 20, state.rng);
    w1.angle = Math.atan2(p.y - (p.y + 20), p.x - (p.x + 170));
    state.wolves.push(w1);
    const w2 = makeWolf(p.x - 190, p.y - 140, state.rng);
    w2.angle = Math.atan2(p.y - (p.y - 140), p.x - (p.x - 190));
    state.wolves.push(w2);
    state.messages.push('A wolf lunges — drive it back!');
    state.messages.push('Campfire lit — its glow keeps wolves back.');
  } else if (shot === 'end') {
    state.elapsed = CONFIG.dayLengthSec * 1.32;
    p.health = 0;
    p.hunger = 8;
    p.kills = 3;
    p.gathered = 41;
    p.crafted = 3;
    state.over = true;
  }
  state.dayFrac = dayFraction(state.elapsed);
  // Staged shots hold still (no update loop), so point the camera at the
  // player here instead of waiting for the follow logic to run.
  state.camera.x = Math.max(0, Math.min(CONFIG.worldWidth - CONFIG.viewWidth, state.player.x - CONFIG.viewWidth / 2));
  state.camera.y = Math.max(0, Math.min(CONFIG.worldHeight - CONFIG.viewHeight, state.player.y - CONFIG.viewHeight / 2));
}
if (shot) stageShot();

// ---- Loop ------------------------------------------------------------------

function update(dt) {
  state.time += dt;
  if (state.screen === 'title') {
    // The island idles behind the title: slow pan, dawn light.
    state.elapsed += dt * 0.2;
    state.dayFrac = dayFraction(state.elapsed);
    return;
  }
  if (state.over) return;
  state.elapsed += dt;
  state.dayFrac = dayFraction(state.elapsed);

  const p = state.player;
  p.swingTimer = Math.max(0, p.swingTimer - dt);
  p.swingAnim = Math.max(0, p.swingAnim - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);

  // Aim at the mouse; move with WASD or arrows.
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = input.mouseX;
  const my = input.mouseY;
  const worldMouseX = state.camera.x + mx;
  const worldMouseY = state.camera.y + my;
  if (Math.hypot(worldMouseX - p.x, worldMouseY - p.y) > 24) {
    p.angle = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);
  }
  const mv = moveVector(input);
  movePlayer(p, mv.x, mv.y, dt);

  if (input.clicked) {
    input.clicked = false;
    const msg = playerSwing(state);
    if (msg) state.messages.push(msg);
  }
  // Crafting keys and eating, consumed once per press.
  for (const [key, name] of [['1', 'campfire'], ['2', 'torch'], ['3', 'spear'], ['4', 'wall'], ['5', 'meal']]) {
    if (input.keys.has(key)) {
      input.keys.delete(key);
      const msg = craft(state, name);
      if (msg) state.messages.push(msg);
    }
  }
  if (input.keys.has('e')) {
    input.keys.delete('e');
    const msg = eatBerry(state);
    if (msg) state.messages.push(msg);
  }

  updateVitals(state, dt);
  updateFires(state, dt);
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = 1.5;
    maybeSpawnWolves(state);
  }
  for (const w of [...state.wolves]) updateWolf(state, w, dt);
  for (const r of [...state.rabbits]) updateRabbit(state, r, dt);

  // Camera follows the player, clamped to the island.
  state.camera.x = Math.max(0, Math.min(CONFIG.worldWidth - CONFIG.viewWidth, p.x - CONFIG.viewWidth / 2));
  state.camera.y = Math.max(0, Math.min(CONFIG.worldHeight - CONFIG.viewHeight, p.y - CONFIG.viewHeight / 2));

  if (state.sfx && SFX[state.sfx]) SFX[state.sfx]();
  state.sfx = null;
  if (state.messages.length > 6) state.messages.splice(0, state.messages.length - 6);
}

function drawTitle() {
  render(ctx, state);
  ctx.fillStyle = 'rgba(6,10,24,0.62)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERFALL', CONFIG.viewWidth / 2, 300);
  ctx.fillStyle = '#fff';
  ctx.font = '28px Georgia, serif';
  ctx.fillText('Survive the Long Night', CONFIG.viewWidth / 2, 348);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#d8dee9';
  ctx.fillText('Gather wood, stone and berries by day. Build a campfire before dark.', CONFIG.viewWidth / 2, 410);
  ctx.fillText('Wolves hunt at night — firelight and a spear are your friends.', CONFIG.viewWidth / 2, 438);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('WASD move · Click / Space gather & fight · 1–5 craft · E eat', CONFIG.viewWidth / 2, 500);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('— Click to begin —', CONFIG.viewWidth / 2, 560);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#9aa5b1';
  ctx.fillText('How many days can you last?', CONFIG.viewWidth / 2, 600);
}

function drawGameOver() {
  render(ctx, state);
  ctx.fillStyle = 'rgba(10,4,6,0.72)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('THE NIGHT TOOK YOU', CONFIG.viewWidth / 2, 300);
  const days = Math.floor(state.elapsed / CONFIG.dayLengthSec);
  ctx.fillStyle = '#fff';
  ctx.font = '26px Georgia, serif';
  ctx.fillText(`You survived ${days} day${days === 1 ? '' : 's'} on the island.`, CONFIG.viewWidth / 2, 360);
  ctx.font = '19px sans-serif';
  ctx.fillStyle = '#d8dee9';
  ctx.fillText(`Gathered ${state.player.gathered} resources · ${state.player.kills} creatures beaten · ${state.player.crafted} things crafted`, CONFIG.viewWidth / 2, 408);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Press R to try again', CONFIG.viewWidth / 2, 480);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot && state.screen === 'play' && !state.over) {
    // A staged screenshot: hold the posed scene still so the capture is
    // exactly the composition the stager built, frame after frame.
    render(ctx, state);
    requestAnimationFrame(frame);
    return;
  }
  if (state.screen === 'title') {
    if (input.clicked) {
      input.clicked = false;
      state.screen = 'play';
      state.messages.push('Gather wood & stone — build a campfire before dark');
    }
    update(dt);
    drawTitle();
  } else if (state.over) {
    if (input.keys.has('r')) {
      location.reload();
    }
    drawGameOver();
  } else {
    update(dt);
    render(ctx, state);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
