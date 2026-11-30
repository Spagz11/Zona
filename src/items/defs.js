// Every item in Zona. Sizes are inventory grid cells [width, height].
//
// slot:      clothing slot it can be worn in
// cargo:     storage grid [w, h] when worn (clothing / backpacks)
// insulation 0..1 warmth when worn
// repair:    which kit repairs it (textile, leather, blade, general)
// kit:       for repair kits, which type they repair
// food:      { energy, water, canned }
// liquid:    { capacity (ml), contents }
// heal:      health restored when used
// stack:     how many fit in one stack

export const SLOTS = ['head', 'torso', 'vest', 'back', 'gloves', 'legs', 'feet', 'hands'];
export const SLOT_LABEL = { head: 'Head', torso: 'Torso', vest: 'Vest', back: 'Back', gloves: 'Gloves', legs: 'Legs', feet: 'Feet', hands: 'Hands' };

export const REPAIR_KITS = { textile: 'Sewing Kit', leather: 'Leather Sewing Kit', blade: 'Sharpening Stone', general: 'Duct Tape' };

const D = [
  // ---- Food -----------------------------------------------------------
  { id: 'beans', name: 'Canned Beans', cat: 'food', size: [1, 2], weight: 400, food: { energy: 30, water: 5, canned: true }, icon: { type: 'can', color: '#8a8a82', label: '#8a4a2a', mark: '#e0c060' }, desc: 'Baked beans in tomato sauce. Needs opening.' },
  { id: 'tushonka', name: 'Canned Tushonka', cat: 'food', size: [1, 2], weight: 400, food: { energy: 42, water: 0, canned: true }, icon: { type: 'can', color: '#8a8a82', label: '#3a4a6a', mark: '#d8c890' }, desc: 'Stewed beef. Army surplus, still good. Needs opening.' },
  { id: 'sardines', name: 'Sardines', cat: 'food', size: [2, 1], weight: 150, food: { energy: 20, water: 2, canned: true }, icon: { type: 'flatcan', label: '#2a5a7a', mark: '#c8c8c0' }, desc: 'Small tin of sardines in oil. Needs opening.' },
  { id: 'peaches', name: 'Canned Peaches', cat: 'food', size: [1, 2], weight: 400, food: { energy: 20, water: 22, canned: true }, icon: { type: 'can', color: '#8a8a82', label: '#d88a2a', mark: '#f0d070' }, desc: 'Sweet peaches in syrup. Food and drink in one. Needs opening.' },
  { id: 'crackers', name: 'Crackers', cat: 'food', size: [2, 1], weight: 200, food: { energy: 15, water: -6 }, icon: { type: 'bar', color: '#c8a04a', label: '#e8d8a0' }, desc: 'Dry crackers. Filling, but they make you thirsty.' },
  { id: 'chocolate', name: 'Chocolate Bar', cat: 'food', size: [2, 1], weight: 100, food: { energy: 16, water: -2 }, icon: { type: 'bar', color: '#5a2a1a', label: '#c83a2a' }, desc: 'A "Alyonka" style milk chocolate bar.' },
  { id: 'bread', name: 'Stale Bread', cat: 'food', size: [2, 1], weight: 300, food: { energy: 25, water: -4 }, icon: { type: 'loaf' }, desc: 'Hard as a brick, but edible.' },
  { id: 'apple', name: 'Apple', cat: 'food', size: [1, 1], weight: 150, food: { energy: 8, water: 10 }, icon: { type: 'fruit', color: '#a83a2a', stem: true }, desc: 'A small, sour apple.' },
  { id: 'potato', name: 'Potato', cat: 'food', size: [1, 1], weight: 200, food: { energy: 10, water: 2 }, icon: { type: 'fruit', color: '#9a7a4a', spots: true }, desc: 'Raw potato. Better cooked, but it will do.' },
  { id: 'soda', name: 'Soda Can', cat: 'food', size: [1, 1], weight: 330, food: { energy: 6, water: 22, drink: true }, icon: { type: 'can', color: '#c83a2a', label: '#e8e0d0', mark: '#c83a2a' }, desc: 'Flat, warm, sugary. Still a drink.' },

  // ---- Drinks (refillable) ------------------------------------------------
  { id: 'water_bottle', name: 'Water Bottle', cat: 'drink', size: [1, 2], weight: 60, liquid: { capacity: 1000, contents: 'water' }, icon: { type: 'bottle', cap: '#2a5a9a', glass: '#a8c0c8', liquid: '#6a9ab0' }, desc: 'Plastic bottle. Refill at wells, pumps and ponds.' },
  { id: 'canteen', name: 'Canteen', cat: 'drink', size: [2, 2], weight: 300, liquid: { capacity: 1500, contents: 'water' }, repair: 'general', icon: { type: 'canteen' }, desc: 'Army canteen. Holds more than a bottle.' },
  { id: 'vodka', name: 'Vodka', cat: 'drink', size: [1, 2], weight: 600, liquid: { capacity: 500, contents: 'vodka' }, icon: { type: 'bottle', cap: '#c8b040', glass: '#c8d8d8', label: '#e8e8e0' }, desc: 'Warms you up. Dehydrates you, too.' },

  // ---- Medical --------------------------------------------------------
  { id: 'bandage', name: 'Bandage', cat: 'medical', size: [1, 1], weight: 50, heal: 12, stack: 4, icon: { type: 'bandage' }, desc: 'Sterile bandage. Patches you up a little.' },
  { id: 'rags', name: 'Rags', cat: 'medical', size: [1, 1], weight: 50, heal: 5, stack: 6, icon: { type: 'rags' }, desc: 'Torn cloth. A poor bandage.' },
  { id: 'painkillers', name: 'Painkillers', cat: 'medical', size: [1, 1], weight: 50, heal: 10, icon: { type: 'pills', cap: '#c84a3a', label: '#4a6a9a' }, desc: 'Takes the edge off.' },
  { id: 'vitamins', name: 'Vitamins', cat: 'medical', size: [1, 1], weight: 50, regen: 600, icon: { type: 'pills', cap: '#3a8a4a', label: '#d8b040' }, desc: 'Speeds up natural healing for 10 minutes.' },
  { id: 'first_aid', name: 'First Aid Kit', cat: 'medical', size: [2, 2], weight: 600, heal: 45, icon: { type: 'medkit' }, desc: 'A proper medical kit. Restores a lot of health.' },

  // ---- Clothing: head ---------------------------------------------------
  { id: 'knit_cap', name: 'Knitted Cap', cat: 'clothing', slot: 'head', size: [2, 2], weight: 100, insulation: 0.35, repair: 'textile', icon: { type: 'hat', color: '#5a3a3a' }, look: '#5a3a3a', desc: 'Warm wool beanie.' },
  { id: 'ushanka', name: 'Ushanka', cat: 'clothing', slot: 'head', size: [2, 2], weight: 250, insulation: 0.6, repair: 'textile', icon: { type: 'hat', kind: 'ushanka', color: '#3a3a3c', fur: '#6a5a4a' }, look: '#5a4a3a', desc: 'Fur hat with ear flaps. Very warm.' },
  { id: 'baseball_cap', name: 'Baseball Cap', cat: 'clothing', slot: 'head', size: [2, 2], weight: 80, insulation: 0.1, repair: 'textile', icon: { type: 'hat', kind: 'cap', color: '#2a4a6a' }, look: '#2a4a6a', desc: 'Keeps the sun out of your eyes.' },

  // ---- Clothing: torso ----------------------------------------------------
  { id: 'tshirt', name: 'T-Shirt', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 200, insulation: 0.1, cargo: [2, 2], repair: 'textile', icon: { type: 'shirt', color: '#7a7a6a' }, look: '#7a7a6a', desc: 'Thin cotton shirt.' },
  { id: 'striped_shirt', name: 'Telnyashka', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 220, insulation: 0.15, cargo: [2, 2], repair: 'textile', icon: { type: 'shirt', color: '#d8d8d0', stripe: '#2a3a6a' }, look: '#a8a8b0', desc: 'Striped undershirt.' },
  { id: 'hoodie', name: 'Hoodie', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 500, insulation: 0.35, cargo: [3, 2], repair: 'textile', icon: { type: 'jacket', color: '#4a4a52', hood: true }, look: '#4a4a52', desc: 'Warm cotton hoodie with a front pocket.' },
  { id: 'track_jacket', name: 'Tracksuit Jacket', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 400, insulation: 0.25, cargo: [3, 2], repair: 'textile', icon: { type: 'jacket', color: '#2a3a7a', pockets: true }, look: '#2a3a7a', desc: 'Classic three-stripe style tracksuit top.' },
  { id: 'raincoat', name: 'Raincoat', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 500, insulation: 0.2, cargo: [3, 3], repair: 'textile', icon: { type: 'jacket', color: '#c8a020', hood: true, pockets: true }, look: '#a88a20', desc: 'Waterproof. Will keep you dry when the weather turns.' },
  { id: 'quilted_jacket', name: 'Quilted Jacket', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 1200, insulation: 0.65, cargo: [3, 3], repair: 'textile', icon: { type: 'jacket', color: '#3a4030', quilt: true }, look: '#3a4030', desc: 'A padded work jacket (telogreika). Very warm.' },
  { id: 'police_jacket', name: 'Police Jacket', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 1000, insulation: 0.5, cargo: [3, 3], repair: 'textile', icon: { type: 'jacket', color: '#3a4a5a', pockets: true, badge: '#c8b040' }, look: '#3a4a5a', desc: 'Militsiya patrol jacket.' },
  { id: 'gorka_jacket', name: 'Gorka Jacket', cat: 'clothing', slot: 'torso', size: [3, 3], weight: 1300, insulation: 0.6, cargo: [4, 3], repair: 'textile', icon: { type: 'jacket', color: '#5a5a3a', hood: true, pockets: true, camo: ['#4a4a2e', '#6a6a44', '#3e3e28'] }, look: '#55553a', desc: 'Military mountain jacket. Warm and roomy.' },

  // ---- Clothing: vest -------------------------------------------------
  { id: 'hunting_vest', name: 'Hunting Vest', cat: 'clothing', slot: 'vest', size: [3, 3], weight: 600, insulation: 0.1, cargo: [3, 2], repair: 'textile', icon: { type: 'vest', color: '#5a5a3a', trim: '#c86a20' }, look: '#5a5a3a', desc: 'Lots of pockets.' },

  // ---- Clothing: back ---------------------------------------------------
  { id: 'school_bag', name: 'School Backpack', cat: 'clothing', slot: 'back', size: [4, 4], weight: 500, cargo: [4, 3], repair: 'textile', icon: { type: 'backpack', color: '#3a6a5a' }, look: '#3a6a5a', desc: 'Small kids\' backpack.' },
  { id: 'tourist_bag', name: 'Tourist Backpack', cat: 'clothing', slot: 'back', size: [4, 5], weight: 900, cargo: [5, 4], repair: 'textile', icon: { type: 'backpack', color: '#6a3a2a', side: true }, look: '#6a3a2a', desc: 'Canvas hiking rucksack.' },
  { id: 'hunting_bag', name: 'Hunting Backpack', cat: 'clothing', slot: 'back', size: [5, 5], weight: 1300, cargo: [6, 5], repair: 'textile', icon: { type: 'backpack', color: '#4a4a30', side: true, roll: '#6a5a3a' }, look: '#4a4a30', desc: 'Large backpack with a bedroll strap.' },
  { id: 'mountain_bag', name: 'Mountain Backpack', cat: 'clothing', slot: 'back', size: [5, 6], weight: 1800, cargo: [7, 6], repair: 'textile', icon: { type: 'backpack', color: '#2a4a7a', side: true, frame: true, roll: '#8a2a22' }, look: '#2a4a7a', desc: 'Huge framed expedition backpack. Rare.' },

  // ---- Clothing: gloves ---------------------------------------------------
  { id: 'work_gloves', name: 'Work Gloves', cat: 'clothing', slot: 'gloves', size: [2, 1], weight: 150, insulation: 0.15, repair: 'leather', icon: { type: 'gloves', color: '#8a7a5a' }, desc: 'Tough leather work gloves.' },
  { id: 'wool_gloves', name: 'Wool Gloves', cat: 'clothing', slot: 'gloves', size: [2, 1], weight: 80, insulation: 0.25, repair: 'textile', icon: { type: 'gloves', color: '#5a3a4a' }, desc: 'Warm, thin knitted gloves.' },

  // ---- Clothing: legs -------------------------------------------------
  { id: 'jeans', name: 'Jeans', cat: 'clothing', slot: 'legs', size: [3, 3], weight: 600, insulation: 0.2, cargo: [2, 2], repair: 'textile', icon: { type: 'pants', color: '#3a4a6a' }, look: '#3a4a6a', desc: 'Faded blue jeans.' },
  { id: 'track_pants', name: 'Track Pants', cat: 'clothing', slot: 'legs', size: [3, 3], weight: 350, insulation: 0.15, cargo: [2, 2], repair: 'textile', icon: { type: 'pants', color: '#2a2a3a', stripe: '#d8d8d0' }, look: '#2a2a3a', desc: 'Tracksuit bottoms.' },
  { id: 'cargo_pants', name: 'Cargo Pants', cat: 'clothing', slot: 'legs', size: [3, 3], weight: 700, insulation: 0.3, cargo: [3, 2], repair: 'textile', icon: { type: 'pants', color: '#5a5040', pockets: true }, look: '#5a5040', desc: 'Work trousers with big pockets.' },
  { id: 'gorka_pants', name: 'Gorka Pants', cat: 'clothing', slot: 'legs', size: [3, 3], weight: 800, insulation: 0.45, cargo: [3, 2], repair: 'textile', icon: { type: 'pants', color: '#5a5a3a', pockets: true, camo: ['#4a4a2e', '#6a6a44'] }, look: '#55553a', desc: 'Military mountain trousers.' },

  // ---- Clothing: feet ---------------------------------------------------
  { id: 'sneakers', name: 'Sneakers', cat: 'clothing', slot: 'feet', size: [2, 2], weight: 600, insulation: 0.1, repair: 'textile', icon: { type: 'boots', color: '#c8c8c0', sole: '#5a5a5a' }, look: '#c8c8c0', desc: 'Quiet but not warm.' },
  { id: 'rubber_boots', name: 'Rubber Boots', cat: 'clothing', slot: 'feet', size: [2, 3], weight: 1200, insulation: 0.25, repair: 'general', icon: { type: 'boots', color: '#2a3a2a' }, look: '#2a3a2a', desc: 'Wellies. Waterproof.' },
  { id: 'work_boots', name: 'Work Boots', cat: 'clothing', slot: 'feet', size: [2, 2], weight: 1300, insulation: 0.35, repair: 'leather', icon: { type: 'boots', color: '#6a4a2a', laces: '#c8b070' }, look: '#4a3420', desc: 'Sturdy leather boots.' },
  { id: 'military_boots', name: 'Military Boots', cat: 'clothing', slot: 'feet', size: [2, 2], weight: 1500, insulation: 0.45, repair: 'leather', icon: { type: 'boots', color: '#2a2622', laces: '#3a3a36' }, look: '#1e1c1a', desc: 'Combat boots. Warm and tough.' },

  // ---- Tools ------------------------------------------------------------
  { id: 'can_opener', name: 'Can Opener', cat: 'tool', size: [1, 1], weight: 100, opener: 'clean', icon: { type: 'opener' }, desc: 'Opens cans without spilling a drop.' },
  { id: 'kitchen_knife', name: 'Kitchen Knife', cat: 'melee', size: [1, 2], weight: 200, opener: 'knife', repair: 'blade', icon: { type: 'blade', handle: '#2a2a2a' }, desc: 'Opens cans. Will make a weapon in a pinch.' },
  { id: 'hunting_knife', name: 'Hunting Knife', cat: 'melee', size: [1, 2], weight: 300, opener: 'knife', repair: 'blade', icon: { type: 'blade', handle: '#6a4a2a', handleLen: 9 }, desc: 'A proper fixed-blade knife.' },
  { id: 'screwdriver', name: 'Screwdriver', cat: 'tool', size: [1, 2], weight: 150, opener: 'rough', repair: 'general', icon: { type: 'screwdriver' }, desc: 'Can pry open a can, messily.' },
  { id: 'flashlight', name: 'Flashlight', cat: 'tool', size: [1, 2], weight: 300, repair: 'general', icon: { type: 'flashlight' }, desc: 'You will need this at night.' },
  { id: 'battery', name: '9V Battery', cat: 'tool', size: [1, 1], weight: 50, icon: { type: 'battery' }, desc: 'Powers flashlights.' },
  { id: 'matches', name: 'Matches', cat: 'tool', size: [1, 1], weight: 20, icon: { type: 'matches' }, desc: 'For starting fires.' },

  // ---- Repair kits ----------------------------------------------------
  { id: 'sewing_kit', name: 'Sewing Kit', cat: 'repair', size: [2, 1], weight: 100, kit: 'textile', uses: 4, icon: { type: 'pouch', color: '#8a5a6a', mark: '#d8d0c0' }, desc: 'Repairs clothing and backpacks.' },
  { id: 'leather_kit', name: 'Leather Sewing Kit', cat: 'repair', size: [2, 1], weight: 150, kit: 'leather', uses: 4, icon: { type: 'pouch', color: '#6a4a2a', mark: '#c8b070' }, desc: 'Repairs leather boots and gloves.' },
  { id: 'whetstone', name: 'Sharpening Stone', cat: 'repair', size: [1, 1], weight: 300, kit: 'blade', uses: 5, icon: { type: 'stone' }, desc: 'Sharpens and repairs blades.' },
  { id: 'duct_tape', name: 'Duct Tape', cat: 'repair', size: [1, 1], weight: 150, kit: 'general', uses: 4, icon: { type: 'tape' }, desc: 'Fixes almost anything, a bit.' },

  // ---- Melee --------------------------------------------------------------
  { id: 'hatchet', name: 'Hatchet', cat: 'melee', size: [2, 3], weight: 900, repair: 'blade', icon: { type: 'hatchet' }, desc: 'Chops wood, and other things.' },
  { id: 'crowbar', name: 'Crowbar', cat: 'melee', size: [1, 4], weight: 1500, repair: 'general', icon: { type: 'crowbar' }, desc: 'Heavy steel pry bar.' },
  { id: 'baseball_bat', name: 'Baseball Bat', cat: 'melee', size: [1, 4], weight: 900, repair: 'general', icon: { type: 'bat' }, desc: 'Wooden bat.' },
  { id: 'shovel', name: 'Shovel', cat: 'melee', size: [1, 5], weight: 1800, repair: 'general', icon: { type: 'shovel' }, desc: 'Long reach, slow swing.' },
  { id: 'pipe_wrench', name: 'Pipe Wrench', cat: 'melee', size: [1, 3], weight: 1300, repair: 'general', icon: { type: 'wrench' }, desc: 'Heavy and blunt.' },
];

export const ITEMS = Object.fromEntries(D.map((d) => [d.id, d]));

// Condition levels (DayZ-style)
export function conditionLevel(c) {
  if (c <= 0) return { key: 'ruined', label: 'Ruined', color: '#7a1a14' };
  if (c < 30) return { key: 'badly', label: 'Badly Damaged', color: '#c4573f' };
  if (c < 50) return { key: 'damaged', label: 'Damaged', color: '#d0902a' };
  if (c < 70) return { key: 'worn', label: 'Worn', color: '#c8c060' };
  return { key: 'pristine', label: 'Pristine', color: '#8ab070' };
}
