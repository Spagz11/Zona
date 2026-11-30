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

Next: combat (melee, firearms with attachments and magnified scopes), the infected, and the full map.

## Tech

Plain HTML + JavaScript modules with [Three.js](https://threejs.org) r160 (vendored in `lib/`). No build step: GitHub Pages serves the repository as-is. All art is generated in code.
