// Emberfall — the living things: the player, wolves and rabbits.
// Movement, combat swings, gathering hits, hunger and warmth all live here;
// drawing lives in render.js and the loop lives in main.js.
import { CONFIG } from './config.js';
import { mulberry32, randFloat } from './random.js';
import { darknessAt, isNight, nearestNode } from './world.js';

export function makePlayer(x, y) {
  return {
    x, y, angle: -Math.PI / 2, vx: 0, vy: 0,
    health: CONFIG.player.maxHealth,
    hunger: CONFIG.player.maxHunger,
    swingTimer: 0, swingAnim: 0, hurtTimer: 0,
    hasTorch: false, hasSpear: false,
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0 },
    kills: 0, gathered: 0, crafted: 0,
  };
}

export function makeWolf(x, y, rng) {
  return {
    x, y, angle: randFloat(rng, 0, Math.PI * 2),
    health: CONFIG.wolf.maxHealth, biteTimer: 0, hurtTimer: 0,
    state: 'hunt', wanderAngle: randFloat(rng, 0, Math.PI * 2),
    wanderTimer: randFloat(rng, 1, 3),
  };
}

export function makeRabbit(x, y, rng) {
  return {
    x, y, angle: randFloat(rng, 0, Math.PI * 2),
    health: CONFIG.rabbit.maxHealth,
    fleeTimer: 0, hopTimer: randFloat(rng, 0, 0.6),
  };
}

// Keep a point inside the island with a soft margin.
function clampToWorld(e, radius) {
  e.x = Math.max(radius, Math.min(CONFIG.worldWidth - radius, e.x));
  e.y = Math.max(radius, Math.min(CONFIG.worldHeight - radius, e.y));
}

// Move the player by a normalized input vector for dt seconds.
export function movePlayer(player, ix, iy, dt) {
  const len = Math.hypot(ix, iy);
  if (len > 0.01) {
    const nx = ix / len;
    const ny = iy / len;
    player.x += nx * CONFIG.player.speed * dt;
    player.y += ny * CONFIG.player.speed * dt;
    player.angle = Math.atan2(ny, nx);
  }
  clampToWorld(player, CONFIG.player.radius);
}

// The player swings at whatever is in front of them: a resource node, a
// wolf or a rabbit. Returns a short event line for the message feed.
export function playerSwing(state) {
  const p = state.player;
  if (p.swingTimer > 0) return null;
  p.swingTimer = CONFIG.player.swingCooldownSec;
  p.swingAnim = 0.22;
  const range = p.hasSpear ? CONFIG.player.swingRange + 26 : CONFIG.player.swingRange;
  const dmg = p.hasSpear ? 20 : CONFIG.player.baseDamage;
  const ax = p.x + Math.cos(p.angle) * (range * 0.6);
  const ay = p.y + Math.sin(p.angle) * (range * 0.6);

  const node = nearestNode(state.world, ax, ay, range);
  if (node) return gatherHit(state, node);

  for (const w of state.wolves) {
    if (Math.hypot(w.x - ax, w.y - ay) < range * 0.7 + CONFIG.wolf.radius) {
      return hurtWolf(state, w, dmg);
    }
  }
  for (const r of state.rabbits) {
    if (Math.hypot(r.x - ax, r.y - ay) < range * 0.6 + CONFIG.rabbit.radius) {
      return hurtRabbit(state, r, dmg);
    }
  }
  state.sfx = 'swing';
  return null;
}

// One hit on a tree, rock, bush or grass tuft.
function gatherHit(state, node) {
  const p = state.player;
  if (node.kind === 'tree' || node.kind === 'rock') {
    node.hp -= 1;
    state.sfx = node.kind === 'tree' ? 'chop' : 'mine';
    if (node.hp <= 0) {
      const gain = node.kind === 'tree' ? CONFIG.gather.treeWood : CONFIG.gather.rockStone;
      const key = node.kind === 'tree' ? 'wood' : 'stone';
      p.inv[key] += gain;
      p.gathered += gain;
      removeNode(state.world, node);
      return `+${gain} ${key}`;
    }
    return null;
  }
  if (node.kind === 'bush') {
    node.berries -= 1;
    p.inv.berry += 1;
    p.gathered += 1;
    state.sfx = 'pick';
    return '+1 berry';
  }
  node.fiber -= 1;
  p.inv.fiber += 1;
  p.gathered += 1;
  state.sfx = 'pick';
  return '+1 fiber';
}

function removeNode(world, node) {
  for (const list of [world.trees, world.rocks, world.bushes, world.grass]) {
    const i = list.indexOf(node);
    if (i >= 0) { list.splice(i, 1); return; }
  }
}

function hurtWolf(state, wolf, dmg) {
  wolf.health -= dmg;
  wolf.hurtTimer = 0.18;
  state.sfx = 'hit';
  if (wolf.health <= 0) {
    state.wolves.splice(state.wolves.indexOf(wolf), 1);
    state.player.inv.meat += 2;
    state.player.kills += 1;
    return 'Wolf down! +2 meat';
  }
  return null;
}

function hurtRabbit(state, rabbit, dmg) {
  rabbit.health -= dmg;
  rabbit.hurtTimer = 0.18;
  state.sfx = 'hit';
  if (rabbit.health <= 0) {
    state.rabbits.splice(state.rabbits.indexOf(rabbit), 1);
    state.player.inv.meat += 2;
    state.player.kills += 1;
    return 'Rabbit caught! +2 meat';
  }
  return null;
}

// ---- Wolves and rabbits --------------------------------------------------

// Steer one wolf for dt seconds: hunt the player, but keep away from fire.
export function updateWolf(state, wolf, dt) {
  const p = state.player;
  wolf.biteTimer -= dt;
  wolf.hurtTimer -= dt;
  const dx = p.x - wolf.x;
  const dy = p.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  // A burning campfire pushes wolves back: they circle outside its glow.
  let tx = p.x;
  let ty = p.y;
  for (const f of state.world.fires) {
    const fd = Math.hypot(wolf.x - f.x, wolf.y - f.y);
    if (fd < CONFIG.wolf.fireKeepAway + 40) {
      const push = (CONFIG.wolf.fireKeepAway + 40 - fd) / (CONFIG.wolf.fireKeepAway + 40);
      tx += (wolf.x - f.x) * push * 2;
      ty += (wolf.y - f.y) * push * 2;
    }
  }
  const mx = tx - wolf.x;
  const my = ty - wolf.y;
  const md = Math.hypot(mx, my) || 1;
  const speed = CONFIG.wolf.speed * (dist < 260 ? 1.15 : 1);
  wolf.x += (mx / md) * speed * dt;
  wolf.y += (my / md) * speed * dt;
  wolf.angle = Math.atan2(my, mx);
  clampToWorld(wolf, CONFIG.wolf.radius);
  // Bite when close enough and the cooldown has passed.
  if (dist < CONFIG.wolf.radius + CONFIG.player.radius + 8 && wolf.biteTimer <= 0) {
    wolf.biteTimer = CONFIG.wolf.biteCooldownSec;
    damagePlayer(state, CONFIG.wolf.biteDamage, 'A wolf bites you!');
  }
}

// Rabbits hop around and flee anything that comes close.
export function updateRabbit(state, rabbit, dt) {
  const p = state.player;
  rabbit.hurtTimer -= dt;
  rabbit.hopTimer -= dt;
  const dx = rabbit.x - p.x;
  const dy = rabbit.y - p.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist < CONFIG.rabbit.fleeRadius) {
    rabbit.angle = Math.atan2(dy, dx);
    rabbit.x += Math.cos(rabbit.angle) * CONFIG.rabbit.speed * dt;
    rabbit.y += Math.sin(rabbit.angle) * CONFIG.rabbit.speed * dt;
  } else if (rabbit.hopTimer <= 0) {
    rabbit.hopTimer = randFloat(state.rng, 1.2, 3);
    rabbit.angle = randFloat(state.rng, 0, Math.PI * 2);
    rabbit.x += Math.cos(rabbit.angle) * 26;
    rabbit.y += Math.sin(rabbit.angle) * 26;
  }
  clampToWorld(rabbit, CONFIG.rabbit.radius);
}

export function damagePlayer(state, amount, message) {
  const p = state.player;
  p.health -= amount;
  p.hurtTimer = 0.4;
  state.sfx = 'hurt';
  if (message) state.messages.push(message);
  if (p.health <= 0) {
    p.health = 0;
    state.over = true;
  }
}

// Hunger, warmth and healing, once per tick.
export function updateVitals(state, dt) {
  const p = state.player;
  const frac = state.dayFrac;
  const dark = darknessAt(frac);
  p.hunger = Math.max(0, p.hunger - CONFIG.player.hungerDrainPerSec * dt);
  const nearFire = state.world.fires.some(
    (f) => Math.hypot(p.x - f.x, p.y - f.y) < CONFIG.fire.warmRadius && f.burn > 0,
  );
  const freezing = dark > 0.55 && !nearFire && !p.hasTorch;
  let hpDelta = 0;
  if (p.hunger <= 0) hpDelta -= CONFIG.player.starveDps;
  if (freezing) hpDelta -= CONFIG.player.freezeDps;
  if (hpDelta === 0 && p.hunger > 25 && p.health < CONFIG.player.maxHealth) {
    hpDelta += CONFIG.player.regenPerSec;
  }
  p.health = Math.max(0, Math.min(CONFIG.player.maxHealth, p.health + hpDelta * dt));
  if (freezing && !state.coldWarned) {
    state.coldWarned = true;
    state.messages.push('Freezing! Get to a fire or light a torch.');
  }
  if (!freezing) state.coldWarned = false;
  if (p.health <= 0) state.over = true;
}

// Spawn the night's wolves, up to the pack limit for the current day.
export function maybeSpawnWolves(state) {
  const day = 1 + Math.floor(state.elapsed / CONFIG.dayLengthSec);
  const want = Math.min(CONFIG.wolf.basePack + day - 1, 6);
  if (!isNight(state.dayFrac)) return;
  if (state.wolves.length >= want) return;
  const p = state.player;
  const angle = randFloat(state.rng, 0, Math.PI * 2);
  const dist = randFloat(state.rng, 420, 620);
  const x = Math.max(30, Math.min(CONFIG.worldWidth - 30, p.x + Math.cos(angle) * dist));
  const y = Math.max(30, Math.min(CONFIG.worldHeight - 30, p.y + Math.sin(angle) * dist));
  state.wolves.push(makeWolf(x, y, state.rng));
  if (state.wolves.length === 1) state.messages.push('Wolves prowl in the dark…');
}

// A campfire burns down; a spent one goes cold and dark.
export function updateFires(state, dt) {
  for (const f of state.world.fires) {
    if (f.burn > 0) f.burn -= dt;
  }
}

// ---- Crafting ------------------------------------------------------------

// Try to craft `key` ('campfire' | 'torch' | 'spear' | 'wall' | 'meal').
// Returns a message line, or null when the player cannot afford it.
export function craft(state, key) {
  const p = state.player;
  const recipe = CONFIG.craft[key];
  if (!recipe) return null;
  if (key === 'meal') {
    const nearFire = state.world.fires.some(
      (f) => Math.hypot(p.x - f.x, p.y - f.y) < 130 && f.burn > 0,
    );
    if (!nearFire) return 'Cooking needs a burning campfire nearby.';
    if (p.inv.meat < 1 && p.inv.berry < 2) return 'Need 2 berries or 1 meat to cook.';
    if (p.inv.meat >= 1) { p.inv.meat -= 1; p.hunger = Math.min(100, p.hunger + 55); }
    else { p.inv.berry -= 2; p.hunger = Math.min(100, p.hunger + 40); }
    p.health = Math.min(100, p.health + 8);
    p.crafted += 1;
    state.sfx = 'craft';
    return 'Cooked meal! Hunger restored.';
  }
  const cost = { wood: recipe.wood || 0, stone: recipe.stone || 0, fiber: recipe.fiber || 0 };
  for (const [res, n] of Object.entries(cost)) {
    if (p.inv[res] < n) return `Need ${n} ${res} for a ${recipe.label}.`;
  }
  for (const [res, n] of Object.entries(cost)) p.inv[res] -= n;
  if (key === 'campfire') {
    state.world.fires.push({ x: p.x + Math.cos(p.angle) * 44, y: p.y + Math.sin(p.angle) * 44, burn: CONFIG.fire.burnSec });
    state.messages.push('Campfire lit — its glow keeps wolves back.');
  } else if (key === 'torch') {
    p.hasTorch = true;
  } else if (key === 'spear') {
    p.hasSpear = true;
  } else if (key === 'wall') {
    state.world.walls.push({ x: p.x + Math.cos(p.angle) * 44, y: p.y + Math.sin(p.angle) * 44, hp: 40 });
    state.messages.push('Wooden wall raised.');
  }
  p.crafted += 1;
  state.sfx = 'craft';
  return `${recipe.label} crafted!`;
}

// Eat one berry straight from the pack.
export function eatBerry(state) {
  const p = state.player;
  if (p.inv.berry < 1) return 'No berries to eat.';
  if (p.hunger >= 100) return 'Already full.';
  p.inv.berry -= 1;
  p.hunger = Math.min(100, p.hunger + 25);
  state.sfx = 'eat';
  return '+25 hunger';
}
