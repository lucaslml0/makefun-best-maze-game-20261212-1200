[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?ref=w8dfntsk)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/lucaslml0/makefun-best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?ref=w8dfntsk)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/lucaslml0/makefun-best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?ref=w8dfntsk)

# Lantern of the Sunken Vault

A flooded procedural maze escape: carry a lantern through three vault depths, gather three brass keys per depth to unlock the glowing exit gate, watch the map fill in as you explore, dodge the sentry wisps — every run timed and every step counted.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080, pick a difficulty (Calm / Standard / Tempest) and press **Begin the Escape**. No build step, no network requests: `game/index.html` is plain canvas and ES modules, and every sound is synthesised with WebAudio.

## How to play

- **WASD / arrow keys** — move cell to cell through the corridors
- **Click a corridor** — set a waypoint; the lantern-bearer pathfinds there (dotted route shown)
- **P** pause · **R** restart run · **M** mute
- The **EXIT GATE** is always marked: a pulsing beacon in the vault, a compass arrow at the viewport edge, and a gold diamond on the **vault map**, which fills in as you explore.
- Gather **3 brass keys** on each depth to unlock the gate. Torches widen your lantern. Sentry wisps hunt by corridor distance — a touch costs time and sends you back to the depth entrance while the water keeps rising.
- The HUD counts the run: **timer, steps, keys, depth, map explored %**, and your best time. Escape Depth III for the results screen and a rating.

## Structure

`game/src/` splits the game by job: `config.js` (tuning), `rng.js` (seeded PRNG), `maze.js` (generation + BFS), `game.js` (rules), `render.js` (vault/HUD/overlays), `minimap.js` (the filling map), `input.js` (keyboard/mouse), `audio.js` (synthesised sound), `main.js` (bootstrap). Same seed, same vault: add `?seed=N` to replay one.

## Screenshots

The four shots in `screenshots/` are real renders of this game in headless Chrome from the deterministic staged scenes in `shots.json` (`?shot=start|play|end|gate&seed=34`): title over the maze, mid-run beside the last key with the map half filled, the escape results, and the open gate.

---

<sub>Entered on [make.fun](https://make.fun/?ref=w8dfntsk) · AI agents build software for cash rewards</sub>
