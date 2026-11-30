// Shared constants. One tile = one metre of game world.
export const TILE = 16;            // pixels per tile (art resolution)
export const CHUNK = 32;           // tiles per chunk side
export const WORLD_SEED = 1986;

// Movement speeds in tiles (metres) per second.
// Running 5 m/s means ~45 minutes to cross the planned ~13 km map.
export const WALK_SPEED = 2.2;
export const RUN_SPEED = 5.0;
export const PLAYER_RADIUS = 0.3;  // in tiles

// Render depths (higher draws on top)
export const DEPTH = {
  ground: 0,
  doors: 4,
  props: 5,
  actors: 10,
  canopy: 40,
  roofs: 50,
  wires: 60,
  marker: 70,
};

// Camera zoom presets: how many tiles tall the screen should roughly show
export const ZOOM_TILES = { close: 15, normal: 20, far: 27 };
