// Emberfall — tuning constants for the survival game.
// One place for every number the designer tunes: world size, day length,
// costs, damage, spawn rates. Nothing here touches the DOM or the canvas.
export const CONFIG = {
  worldWidth: 2600,
  worldHeight: 1900,
  viewWidth: 1280,
  viewHeight: 800,
  // A full day (dawn to dawn) in seconds of real time.
  dayLengthSec: 150,
  player: {
    radius: 16,
    speed: 205,
    maxHealth: 100,
    maxHunger: 100,
    // Hunger drains from full to empty in about four minutes.
    hungerDrainPerSec: 0.42,
    // Health lost per second while starving or freezing.
    starveDps: 3,
    freezeDps: 2.5,
    // Slow heal while fed and warm.
    regenPerSec: 1.6,
    swingArc: Math.PI * 0.85,
    swingRange: 62,
    swingCooldownSec: 0.38,
    baseDamage: 8,
  },
  wolf: {
    radius: 15,
    speed: 148,
    maxHealth: 34,
    biteDamage: 9,
    biteCooldownSec: 1.1,
    // Wolves keep this far from a burning campfire.
    fireKeepAway: 150,
    // How many wolves may hunt at once, plus one per day survived.
    basePack: 2,
  },
  rabbit: {
    radius: 10,
    speed: 190,
    maxHealth: 10,
    fleeRadius: 170,
  },
  gather: {
    treeHits: 3,
    treeWood: 3,
    rockHits: 3,
    rockStone: 3,
    bushBerries: 2,
    grassFiber: 2,
    // How close the player must stand to gather or hit.
    reach: 78,
  },
  craft: {
    campfire: { wood: 5, stone: 3, label: 'Campfire' },
    torch: { wood: 2, fiber: 1, label: 'Torch' },
    spear: { wood: 3, stone: 2, label: 'Spear' },
    wall: { wood: 6, label: 'Wooden wall' },
    meal: { berry: 2, label: 'Cooked meal' },
  },
  fire: {
    lightRadius: 300,
    warmRadius: 190,
    // A campfire burns out after this many seconds unless fed.
    burnSec: 240,
  },
  torchLightRadius: 190,
  // Night runs from this fraction of the day to this one.
  nightStart: 0.62,
  nightEnd: 0.96,
  duskStart: 0.52,
  dawnEnd: 0.04,
};
