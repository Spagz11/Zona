# Zona

A top-down open-world survival game set in a fictional post-Soviet region, built for playing on an iPhone in landscape.

**Play:** open the GitHub Pages link in Safari, tap Share → Add to Home Screen, then launch Zona from your home screen for full-screen play. It works offline after the first load.

## Status

**First-person conversion** (current)
- Three.js first-person engine with phone touch controls: move stick (left), drag to look (right), interact, jump, crouch
- 384 m test region: rolling hills, mixed spruce / pine / birch / oak forest (~12,000 trees), clearings, rocks, fallen logs, stumps, ferns, grass that sways in the wind
- Hunting stands you can climb, lone hunter's shacks on forest tracks, and the village in the middle
- 3D buildings generated from the floor plans: walls with window and door openings, opening doors, furniture, roofs; broken and boarded windows, ransacked rooms, TVs flickering with static
- Look at loot to pick it up; full DayZ-style inventory, survival stats, item condition and permadeath carried over from Stage 2
- Graphics settings (Low / Medium / High), field of view, look sensitivity

The original top-down 2D version is still playable in [`legacy-2d/`](legacy-2d/).

**Phase 3 – Combat & the infected**
- Fists and melee weapons (knives, hatchet, crowbar, bat, shovel, wrench) with condition wear
- 9 firearms (Makarov, Kedr, IZh-43, Mosin, SKS, CZ 527, AKM, SVD, M4), magazines, 5 calibres
- Attachments: Kobra, PSO-1 4x, PU 3.5x, 4–12x hunting scope, ACOG, M68, suppressors, compensator, weapon light
- Real bullet travel with velocity and drop, recoil, reloading, aim down sights, full-screen scopes with reticles, extended view distance when scoped
- The infected: sight and hearing (footsteps, doors, gunshots), chasing, opening doors, attacking, bleeding; headshots, staggering, loot on bodies
- Military checkpoint camp with a guard tower; hunters' shacks have hunting rifles
- Synthesised positional sound: gunshots with echo, footsteps by surface, infected groans, doors, wind and leaves

**Phase 4 – Day, night, weather and a bigger map**
- 3-hour day: 2 hours of daylight (06:00–20:00), 1 hour of night; moving sun, dusk colours, stars, moonlight
- Weather that drifts between clear, cloudy, overcast, fog, drizzle, rain and thunderstorms; wind moves the trees
- Rain soaks you unless your clothes are waterproof; wet clothes chill you; air temperature follows time and weather
- Flashlights and weapon lights with batteries; the infected see you less in the dark and fog, unless your torch gives you away
- 1 km × 1 km map: two roads, the original village, a north village, an east village with shop and police, a farming hamlet, a fenced military base with towers, the checkpoint, 8 hunters' shacks, 22 hunting stands, ~80,000 trees
- Loot on hunting-stand platforms; loot refreshes every 10 minutes in places you're not standing; killed infected return after 5 minutes
- Chamber a single round when you have ammo but no magazine; vault over fences and sandbags

**Graphics overhaul**
- Photographic CC0 textures from [Poly Haven](https://polyhaven.com) (bark, ground, walls, roofs, floors, metal) with normal maps; filmic tone mapping
- Terrain shader blending meadow, forest floor, mud, gravel, asphalt and soil with natural edges
- Trees rebuilt with bark textures and branch/leaf cards (spruce, pine, birch, oak), near and far detail levels, leafy shadows
- Skinned, animated human models for the infected and for people

**Phase 5 – Bandits, soldiers and survivors**
- Soldiers guard the military base and checkpoint; bandits roam in groups; survivors travel between villages
- They see and hear (footsteps, gunshots, doors), fight you, the infected and each other with real bullets, reload, strafe, crouch and flee
- Survivors are neutral unless you aim at them, shoot near them or hit them
- They drop their weapons, magazines, ammo and gear when killed

Also: new buildings (dacha, farmhouse, barak, kolkhoz office, garages; barracks, HQ, mess hall, hangar, warehouses, medical tent), a planned military base with motor pool, helipad, containers, fuel tanks and watchtowers, no more cars blocking doors, fixed joystick walk/run zones.

**Phase 6 – The full map**
- 12.8 km × 12.8 km map (about 45 minutes to walk across) streamed in 256 m pieces as you move; distant buildings use simple low-detail shells
- 4 towns, 7 villages, 2 hamlets, the Object 17 base, an airfield, 2 checkpoints and a field camp, joined by asphalt, gravel and dirt roads with proper intersections; a sea coast with beaches where you wake up
- 70 shacks and 320 hunting stands in the forests; forests thinned out so you can walk through them
- Detailed guns with working iron sights, see-through red dots and scopes; brighter, readable lighting; directional (3D) gunshots and footsteps for people
- Assault backpack big enough for rifles; ammo and magazines are always pristine
- Bandits and survivors travel along roads, soldiers patrol inside their bases
- Admin tools (Settings → Admin tools): god mode, infinite ammo, invisibility, speed, teleport, time and weather, spawn people/infected, gear kits, give any item

**Survey update**
- Single-seat gyrocopter (Settings → Admin tools → Spawn gyrocopter): stick up/down = throttle, left/right = turn, hold ↑ to climb and ↓ to descend, hand button to get in and out
- Map of the Zone and Compass items: a paper map with forests, contours, roads, buildings, place names and a 1 km grid (drag, pinch, "Find me"); a compass strip at the top of the screen
- Loot zones: Coast (low tier), Inland (medium), North (high) — rare rifles and scopes mostly far from the sea; zone lines are drawn on the map
- Blue sky with sun and drifting clouds; weather changes instantly from the admin tools; far landscape so you can see kilometres on clear days
- Fixes: black cars and wells (colours were being darkened twice), brick-like skin on people, a crash when a door was still swinging as its house unloaded, wells you can drink from, fuller trees


Plain HTML + JavaScript modules with [Three.js](https://threejs.org) r160 (vendored in `lib/`). No build step: GitHub Pages serves the repository as-is. All art is generated in code.
