# Senja Yard — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dikafebrianyanto-a11y/best-physics-sandbox-game-01/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dikafebrianyanto-a11y/best-physics-sandbox-game-01/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A dusk-lit 2D physics sandbox that runs in a desktop browser from static
files — no build step, no network requests, no assets to download. Build
with beams, ropes, springs, wheels and crates, then knock it all down.

**Senja Yard** is an original game with its own physics engine (verlet
particles and distance constraints, written from scratch in
`game/src/physics.js`), its own art and its own sounds (all synthesized
with WebAudio — no audio files). Wood snaps under load, ropes only pull,
springs bounce, motor wheels drive, bombs throw everything in the air.

An entry for the [make.fun](https://make.fun) bounty
[best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
— $100, the 50 highest-ranked entries share the prize.

## Run it

```sh
node serve.ts        # serves game/ at http://127.0.0.1:8080/
```

Or open `game/index.html` directly in a desktop browser. Every script,
style and sound it loads is a file under `game/`.

## How to play

| Key / gesture | Action |
| --- | --- |
| 1–0, E | Pick a tool: Grab, Beam, Rope, Spring, Wheel, Motor wheel, Ball, Crate, Bomb, Pin, Eraser |
| Drag | Lay a beam, rope or spring; drag parts with Grab |
| Click | Drop a wheel, ball or crate; detonate a bomb; pin a joint |
| M | Swap beam material: wood ↔ steel |
| T | Test the bridge (Bridge the Gap) |
| B | Drop a heavy ball (Topple the Tower) |
| Space | Pause / resume |
| G | Flip gravity |
| R / C | Reset the scene / clear what you built |
| H | Help |

## Challenges

- **Free Sandbox** — build anything. No goal, no timer.
- **Bridge the Gap** — span the cliffs with beams so the crate rolls across to the flag.
- **Topple the Tower** — drop 3 heavy balls, knock down 9 of 12 crates.
- **Roll Home** — build ramps and guides so the ball rolls into the glowing ring.
- **Launch the Crate** — build a catapult, a springboard or a vehicle and throw the crate over the wall.

Fewer parts means more stars. Stars are saved in the browser.

## Screenshots

The four screenshots under `screenshots/` are real renders of the game's
own code, taken in headless Chrome from deterministic `?shot=` scenes
(see `shots.json`): the full yard in motion, a crate crossing a player-built
bridge, a tower mid-collapse after a bomb, and a motor cart mid-flight off
a ramp. Each `?shot=` scene builds from a fixed seed, steps the simulation
a fixed number of times and freezes, so the same URL always renders the
same frame.

## Layout

- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `game/index.html`, `game/style.css` — the page, toolbar, HUD and help.
- `game/src/random.js` — seeded random numbers (deterministic scenes).
- `game/src/physics.js` — the verlet engine: particles, constraints, collisions, explosions.
- `game/src/materials.js` — wood, steel, rope, rubber, crate: look and feel.
- `game/src/shapes.js` — beams, ropes, springs, crates, balls, wheels.
- `game/src/scenes.js` — the sandbox yard, the four challenges, the four screenshot scenes.
- `game/src/challenges.js` — challenge rules, progress and star ratings.
- `game/src/tools.js` — the build toolbar's tools.
- `game/src/input.js` — mouse and keyboard.
- `game/src/audio.js` — synthesized WebAudio sounds.
- `game/src/render.js` — the dusk canvas renderer.
- `game/src/main.js` — the fixed-timestep loop, HUD wiring and shot mode.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
