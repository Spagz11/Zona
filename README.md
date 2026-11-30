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

Next: day/night and weather, the full map, then bandits, soldiers and other survivors.

## Tech

Plain HTML + JavaScript modules with [Three.js](https://threejs.org) r160 (vendored in `lib/`). No build step: GitHub Pages serves the repository as-is. All art is generated in code.
