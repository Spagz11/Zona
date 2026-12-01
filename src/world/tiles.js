// Tile type definitions shared by the world, renderer and collision code.

// Ground layer
export const G = {
  GRASS: 0,
  DIRT: 1,
  GRAVEL: 2,
  ASPHALT: 3,
  CONCRETE: 4,
  FLOOR_WOOD: 5,
  FLOOR_TILE: 6,
  FLOOR_CONCRETE: 7,
  FLOOR_LINO: 8,
  GARDEN: 9,
  WATER: 10,
  FOREST: 11,
  SAND: 12,
};
export const GROUND_COUNT = 13;

// Ground types that have soft, natural edges (they fray into neighbours)
export const NATURAL = new Set([G.GRASS, G.FOREST]);
// Ground types whose edges get frayed by neighbouring natural ground
export const FRAYS = new Set([G.DIRT, G.GRAVEL, G.ASPHALT, G.GARDEN]);

// Structure layer
export const S = {
  NONE: 0,
  WALL: 1,
  WINDOW: 2,
  DOORWAY: 3, // a door object sits here; solidity depends on the door state
  FENCE: 4,
};

// Wall styles
export const WS = {
  WOOD: 0,
  BRICK: 1,
  PLASTER: 2,
  PANEL: 3,
  CANVAS: 4,
  METAL: 5,
  TARP: 6,     // white field-hospital canvas
};

// Furniture characters used in building templates.
// solid: blocks movement. group: tiles of the same group visually join.
export const FURNITURE = {
  B: { name: 'bed', solid: true, group: 'bed' },
  b: { name: 'bed', solid: true, group: 'bed' },
  T: { name: 'table', solid: true, group: 'table' },
  h: { name: 'chair', solid: false, group: 'chair' },
  K: { name: 'stove', solid: true, group: 'stove' },
  R: { name: 'fridge', solid: true, group: 'fridge' },
  C: { name: 'counter', solid: true, group: 'counter' },
  k: { name: 'sink', solid: true, group: 'counter' },
  A: { name: 'wardrobe', solid: true, group: 'wardrobe' },
  n: { name: 'bookshelf', solid: true, group: 'bookshelf' },
  F: { name: 'sofa', solid: true, group: 'sofa' },
  v: { name: 'tv', solid: true, group: 'tv' },
  t: { name: 'toilet', solid: true, group: 'toilet' },
  u: { name: 'bathtub', solid: true, group: 'tub' },
  S: { name: 'shelf', solid: true, group: 'shelf' },
  x: { name: 'crate', solid: true, group: 'crate' },
  o: { name: 'barrel', solid: true, group: 'barrel' },
  H: { name: 'hay', solid: true, group: 'hay' },
  L: { name: 'locker', solid: true, group: 'locker' },
  w: { name: 'workbench', solid: true, group: 'workbench' },
  r: { name: 'rug', solid: false, group: 'rug' },
  y: { name: 'radiator', solid: true, group: 'radiator' },
};
export const FURN_CODES = Object.keys(FURNITURE);
export const FURN_INDEX = Object.fromEntries(FURN_CODES.map((c, i) => [c, i + 1])); // 0 = none
