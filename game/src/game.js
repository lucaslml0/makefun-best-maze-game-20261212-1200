// game.js — the rules of Lantern of the Sunken Vault: run state, three depths,
// cell-to-cell movement (keyboard or click-to-walk pathfinding), brass keys and
// the locked exit gate, sentry wisps that hunt through corridors, torches that
// widen the lantern, the timer/step counters, and deterministic staged scenes
// for screenshots (?shot=start|play|gate|end&seed=N).

import { DEPTHS, DIFFICULTIES, KEYS_PER_DEPTH, PLAYER_SPEED, REVEAL_RADIUS, VIEW } from './config.js';
import { generateMaze, layoutDepth, bfs, pathTo, neighbours, DIRS } from './maze.js';
import { makeRng } from './rng.js';
import { sfx, toggleMute, isMuted } from './audio.js';
import { cameraFor } from './render.js';

export class Game {
  constructor({ seed = 1, shot = null } = {}) {
    this.seed = seed;
    this.shot = shot;
    this.difficulty = 'standard';
    this.best = loadBest();
    this.buttons = [];
    this.heldDirs = () => [];
    this.resetRun();
    this.mode = 'title';
    if (shot) this.stageShot(shot);
  }

  difficultyBlurb(d) { return DIFFICULTIES[d].blurb; }
  get diff() { return DIFFICULTIES[this.difficulty]; }

  resetRun() {
    this.elapsed = 0;
    this.steps = 0;
    this.totalKeys = 0;
    this.caught = 0;
    this.time = 0;
    this.flash = 0;
    this.toast = null;
    this.rating = '';
    this.loadDepth(0);
  }

  loadDepth(index) {
    this.depthIndex = index;
    const spec = DEPTHS[index];
    this.depthName = spec.name;
    this.maze = generateMaze(spec.cols, spec.rows, this.seed * 1000 + index * 77 + 13);
    const layout = layoutDepth(this.maze, KEYS_PER_DEPTH, spec.torches, spec.sentries);
    this.start = layout.start;
    this.gate = layout.gate;
    this.keys = layout.keys.map((cell) => ({ cell, taken: false }));
    this.torches = layout.torches.map((cell) => ({ cell, taken: false }));
    this.keysHeld = 0;
    this.gateOpen = false;
    this.explored = new Set();
    this.path = null;
    this.lightBonus = 0;
    this.player = {
      cell: this.start, px: this.start.x, py: this.start.y,
      target: null, face: 1, moving: false, invuln: 0,
    };
    const rng = makeRng(this.seed * 31 + index * 7 + 5);
    this.sentries = layout.sentrySpawns.map((cell, i) => ({
      cell, px: cell.x, py: cell.y, target: null, prev: null,
      phase: rng() * 6.28, hunting: false, speedJitter: 0.9 + rng() * 0.25, id: i,
    }));
    this.sentryRng = rng;
    this.distToPlayer = null;
    this.repathTimer = 0;
    this.bumpCooldown = 0;
    this.lockedCooldown = 0;
    this.revealAround(this.start);
    this.updateWater();
  }

  get lightRadius() { return this.diff.light + this.lightBonus; }

  updateWater() {
    // The flood creeps with time and surges when a wisp catches you.
    this.water = Math.min(1, this.elapsed / 420 + this.caught * 0.04);
  }

  revealAround(cell, radius = REVEAL_RADIUS) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > radius + 1) continue;
        const c = this.maze.at(cell.x + dx, cell.y + dy);
        if (c) this.explored.add(c);
      }
    }
  }

  toastMsg(text, seconds = 2.6) {
    this.toast = { text, until: this.time + seconds };
  }

  // ---- player intent -------------------------------------------------------
  nudge([dx, dy]) {
    if (this.mode !== 'play') return;
    this.path = null;
    if (dx) this.player.face = dx;
    if (!this.player.target) this.tryStep(dx, dy);
  }

  tryStep(dx, dy) {
    const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
    const cell = this.player.cell;
    if (cell.walls[dir.wall]) {
      if (this.bumpCooldown <= 0) { sfx.bump(); this.bumpCooldown = 0.35; }
      return false;
    }
    const next = this.maze.at(cell.x + dx, cell.y + dy);
    if (!next) return false;
    this.player.target = next;
    if (dx) this.player.face = dx;
    return true;
  }

  click(x, y) {
    for (const b of this.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        sfx.click();
        this.press(b.id);
        return;
      }
    }
    if (this.mode !== 'play' || x >= VIEW.playW || y <= VIEW.hudH) return;
    const { camX, camY } = cameraFor(this);
    const cx = Math.floor(camX + x / VIEW.cell);
    const cy = Math.floor(camY + (y - VIEW.hudH) / VIEW.cell);
    const dest = this.maze.at(cx, cy);
    if (!dest || dest === this.player.cell) return;
    const route = pathTo(bfs(this.maze, this.player.cell), dest);
    if (route && route.length > 1) {
      this.path = route.slice(1);
      this.toastMsg(`Walking to the marked corridor (${this.path.length} steps)`, 1.4);
    }
  }

  press(id) {
    if (id.startsWith('diff:')) { this.difficulty = id.slice(5); return; }
    if (id === 'start' || id === 'again') { this.resetRun(); this.mode = 'play'; this.toastMsg('Find 3 brass keys, then reach the EXIT GATE!', 3.2); }
    if (id === 'resume') this.mode = 'play';
    if (id === 'restart') this.restart();
  }

  confirm() {
    if (this.mode === 'title') this.press('start');
    else if (this.mode === 'win') this.press('again');
    else if (this.mode === 'paused') this.mode = 'play';
  }

  togglePause() {
    if (this.mode === 'play') this.mode = 'paused';
    else if (this.mode === 'paused') this.mode = 'play';
  }

  restart() {
    if (this.mode === 'title') return;
    this.resetRun();
    this.mode = 'play';
    this.toastMsg('A fresh run — the vault refloods.', 2);
  }

  toggleMute() {
    const muted = toggleMute();
    this.toastMsg(muted ? 'Sound off (M)' : 'Sound on (M)', 1.2);
    return isMuted();
  }

  // ---- simulation ----------------------------------------------------------
  update(dt) {
    this.time += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.shot) return; // staged scenes: animate glow, freeze the run
    if (this.mode === 'depthclear') {
      this.modeTimer -= dt;
      if (this.modeTimer <= 0) {
        this.loadDepth(this.depthIndex + 1);
        this.mode = 'play';
        this.toastMsg(`${this.depthName} — 3 more keys!`, 3);
        sfx.descend();
      }
      return;
    }
    if (this.mode !== 'play') return;

    this.elapsed += dt;
    this.updateWater();
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.lockedCooldown = Math.max(0, this.lockedCooldown - dt);
    if (this.player.invuln > 0) this.player.invuln -= dt;

    this.movePlayer(dt);
    this.moveSentries(dt);
    this.checkCatch();
  }

  movePlayer(dt) {
    const p = this.player;
    if (!p.target) {
      const held = this.heldDirs();
      if (held.length) {
        const [dx, dy] = held[held.length - 1];
        this.path = null;
        this.tryStep(dx, dy);
      } else if (this.path && this.path.length) {
        const next = this.path[0];
        const dx = next.x - p.cell.x, dy = next.y - p.cell.y;
        if (Math.abs(dx) + Math.abs(dy) === 1 && this.tryStep(dx, dy)) this.path.shift();
        else this.path = null;
      }
    }
    p.moving = !!p.target;
    if (!p.target) return;
    const tx = p.target.x, ty = p.target.y;
    const dx = tx - p.px, dy = ty - p.py;
    const dist = Math.hypot(dx, dy);
    const step = PLAYER_SPEED * dt;
    if (dist <= step) {
      p.px = tx; p.py = ty;
      p.cell = p.target; p.target = null;
      this.steps++;
      sfx.step();
      this.revealAround(p.cell);
      this.onEnterCell(p.cell);
    } else {
      p.px += (dx / dist) * step;
      p.py += (dy / dist) * step;
    }
  }

  onEnterCell(cell) {
    for (const k of this.keys) {
      if (!k.taken && k.cell === cell) {
        k.taken = true;
        this.keysHeld++;
        this.totalKeys++;
        sfx.key();
        if (this.keysHeld >= KEYS_PER_DEPTH) {
          this.gateOpen = true;
          sfx.gateOpen();
          this.toastMsg('All 3 keys! The EXIT GATE is open — follow the green arrow!', 3.6);
        } else {
          this.toastMsg(`Brass key ${this.keysHeld}/${KEYS_PER_DEPTH} gathered — ${KEYS_PER_DEPTH - this.keysHeld} to go`, 2.4);
        }
      }
    }
    for (const t of this.torches) {
      if (!t.taken && t.cell === cell) {
        t.taken = true;
        this.lightBonus = Math.min(1.6, this.lightBonus + 0.55);
        sfx.torch();
        this.toastMsg('Torch taken — your lantern burns wider', 2.2);
      }
    }
    if (cell === this.gate) {
      if (this.gateOpen) this.escapeDepth();
      else if (this.lockedCooldown <= 0) {
        this.lockedCooldown = 2;
        sfx.gateLocked();
        this.toastMsg(`Locked: the EXIT GATE needs ${KEYS_PER_DEPTH - this.keysHeld} more brass key(s)`, 2.6);
      }
    }
  }

  escapeDepth() {
    if (this.depthIndex >= DEPTHS.length - 1) {
      this.mode = 'win';
      this.rating = rateRun(this.elapsed, this.caught);
      if (!this.best || this.elapsed < this.best) {
        this.best = this.elapsed;
        saveBest(this.best);
      }
      sfx.win();
    } else {
      this.mode = 'depthclear';
      this.modeTimer = 2.4;
      sfx.gateOpen();
    }
    this.path = null;
  }

  moveSentries(dt) {
    this.repathTimer -= dt;
    if (this.repathTimer <= 0) {
      this.repathTimer = 0.45;
      this.distToPlayer = bfs(this.maze, this.player.cell).dist;
    }
    for (const s of this.sentries) {
      if (!s.target) s.target = this.nextSentryCell(s);
      if (!s.target) continue;
      const dx = s.target.x - s.px, dy = s.target.y - s.py;
      const dist = Math.hypot(dx, dy);
      const speed = this.diff.sentrySpeed * s.speedJitter * (s.hunting ? 1.12 : 0.8);
      const step = speed * dt;
      if (dist <= step) {
        s.prev = s.cell;
        s.cell = s.target; s.target = null;
        s.px = s.cell.x; s.py = s.cell.y;
      } else {
        s.px += (dx / dist) * step;
        s.py += (dy / dist) * step;
      }
    }
  }

  nextSentryCell(s) {
    const options = neighbours(this.maze, s.cell);
    if (!options.length) return null;
    const distHere = this.distToPlayer?.get(s.cell) ?? 99;
    s.hunting = distHere <= 9;
    if (s.hunting && this.distToPlayer) {
      // Hunt: step to the neighbour closest (by corridor distance) to the player.
      let best = null, bestDist = Infinity;
      for (const o of options) {
        const d = this.distToPlayer.get(o) ?? 99;
        if (d < bestDist) { bestDist = d; best = o; }
      }
      return best;
    }
    // Patrol: wander, avoiding an immediate U-turn when there is a choice.
    const forward = options.filter((o) => o !== s.prev);
    const pool = forward.length ? forward : options;
    return pool[Math.floor(this.sentryRng() * pool.length)];
  }

  checkCatch() {
    const p = this.player;
    if (p.invuln > 0) return;
    for (const s of this.sentries) {
      if (Math.hypot(s.px - p.px, s.py - p.py) < 0.55) {
        this.caught++;
        this.elapsed += this.diff.penalty;
        this.flash = 1;
        this.path = null;
        p.cell = this.start; p.px = this.start.x; p.py = this.start.y;
        p.target = null; p.invuln = 2.5;
        this.revealAround(this.start);
        this.updateWater();
        sfx.caught();
        this.toastMsg(`A sentry wisp caught you! +${this.diff.penalty}s — back to the depth entrance`, 3.2);
        return;
      }
    }
  }

  // ---- deterministic staged scenes for screenshots -------------------------
  stageShot(name) {
    const route = pathTo(bfs(this.maze, this.start), this.gate);
    const revealRoute = (cells) => cells.forEach((c) => this.revealAround(c));
    const place = (cell) => {
      this.player.cell = cell; this.player.px = cell.x; this.player.py = cell.y;
      this.player.target = null;
    };
    if (name === 'start') {
      const at = route[Math.floor(route.length * 0.34)];
      revealRoute(route.slice(0, Math.floor(route.length * 0.5) + 1));
      place(at);
      this.keys[0].taken = true; this.keysHeld = 1; this.totalKeys = 1;
      this.elapsed = 48.2; this.steps = 87;
      this.mode = 'title';
    } else if (name === 'play') {
      // Stand beside the last brass key, two already in hand, wisp nearby.
      const keyCell = this.keys[2].cell;
      const beside = neighbours(this.maze, keyCell)[0] || keyCell;
      revealRoute(pathTo(bfs(this.maze, this.start), beside));
      place(beside);
      this.player.face = Math.sign(keyCell.x - beside.x) || 1;
      this.keys[0].taken = true; this.keys[1].taken = true;
      this.keysHeld = 2; this.totalKeys = 2;
      this.elapsed = 96.4; this.steps = 173;
      const nearDist = bfs(this.maze, beside).dist;
      const wispSpot = this.maze.cells.find((c) => nearDist.get(c) === 3) || route[Math.floor(route.length * 0.5)];
      if (this.sentries[0]) {
        this.sentries[0].cell = wispSpot;
        this.sentries[0].px = wispSpot.x; this.sentries[0].py = wispSpot.y;
        this.sentries[0].hunting = true;
      }
      this.toastMsg('Brass key 2/3 gathered — one to go', 9999);
      this.mode = 'play';
    } else if (name === 'gate') {
      const at = route[Math.max(0, route.length - 4)];
      revealRoute(route);
      place(at);
      this.keys.forEach((k) => { k.taken = true; });
      this.keysHeld = 3; this.totalKeys = 3; this.gateOpen = true;
      this.elapsed = 142.8; this.steps = 261;
      this.toastMsg('All 3 keys! The EXIT GATE is open — follow the green arrow!', 9999);
      this.mode = 'play';
    } else if (name === 'end') {
      this.loadDepth(2);
      const deep = pathTo(bfs(this.maze, this.start), this.gate);
      revealRoute(deep);
      for (const c of this.maze.cells) if ((c.x * 7 + c.y * 13) % 5 < 2) this.explored.add(c);
      place(this.gate);
      this.keys.forEach((k) => { k.taken = true; });
      this.keysHeld = 3; this.totalKeys = 9; this.gateOpen = true;
      this.elapsed = 312.6; this.steps = 689; this.caught = 2;
      this.best = 312.6;
      this.rating = rateRun(this.elapsed, this.caught);
      this.mode = 'win';
    }
    this.updateWater();
  }
}

function rateRun(elapsed, caught) {
  if (elapsed < 240 && caught === 0) return '★★★  Tide-Reader — flawless escape';
  if (elapsed < 360) return '★★☆  Lantern-Keeper — a fine escape';
  if (elapsed < 540) return '★☆☆  Vault-Wader — out, if soggy';
  return '☆☆☆  Nearly a permanent resident';
}

function loadBest() {
  try {
    const v = Number(localStorage.getItem('sunken-vault-best'));
    return v > 0 ? v : null;
  } catch { return null; }
}
function saveBest(v) {
  try { localStorage.setItem('sunken-vault-best', String(v)); } catch { /* private mode */ }
}
