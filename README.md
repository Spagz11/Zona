# Zona

A top-down open-world survival game set in a fictional post-Soviet region, built for playing on an iPhone in landscape.

**Play:** open the GitHub Pages link in Safari, tap Share → Add to Home Screen, then launch Zona from your home screen for full-screen play. It works offline after the first load.

## Status

**Stage 2 – Survival & inventory** (current)
- Health, hunger, thirst and body temperature; subtle on-screen notifications when they change
- DayZ-style inventory: clothing slots, each with its own storage grid; backpacks; drag and drop
- Loot spawns by building type (homes, shop, farm, police post), respawns while you're away
- Item condition (Pristine → Ruined), clothes wear out, repair kits per material
- Permadeath: your body and gear stay where you fell; wake up somewhere new
- A lived-in, abandoned world: litter, ivy, broken/boarded windows, ransacked rooms, TVs left on

**Stage 1 – Foundation**
- Test village with enterable buildings; roofs fade when you step inside
- Doors you can open and close
- Walk and run, with a camera that follows you
- Two control schemes (Settings): virtual joystick, or tap to move with pathfinding
- All art is generated in code

Planned: survival stats and DayZ-style inventory (Stage 2), combat and infected (Stage 3), the full map with day/night and weather (Stage 4), roaming survivors, bandits and soldiers (Stage 5).

## Tech

Plain HTML + JavaScript modules with [Phaser 3](https://phaser.io) (vendored in `lib/`). No build step: GitHub Pages serves the repository as-is.
