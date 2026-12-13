// maze.js — procedural vault generation and pathfinding.
// A maze is a grid of cells; each cell knows which of its four walls stand.
// Generation is an iterative recursive-backtracker (perfect maze: exactly one
// route between any two cells), then a few extra walls are knocked through so
// the player has loops to dodge sentries in. BFS gives distances, the farthest
// cell (the exit gate), key placement, and click-to-walk paths.

import { makeRng, shuffle, randInt } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opp: 's' },
  { dx: 1, dy: 0, wall: 'e', opp: 'w' },
  { dx: 0, dy: 1, wall: 's', opp: 'n' },
  { dx: -1, dy: 0, wall: 'w', opp: 'e' },
];

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false, deco: rng() });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];

  // Recursive backtracker, iterative so big vaults cannot blow the stack.
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[randInt(rng, options.length)];
    cur.walls[d.wall] = false;
    next.walls[d.opp] = false;
    next.seen = true;
    stack.push(next);
  }

  // Braid: remove ~8% of remaining interior walls to create escape loops.
  for (const c of cells) {
    for (const d of DIRS) {
      const n = at(c.x + d.dx, c.y + d.dy);
      if (n && c.walls[d.wall] && rng() < 0.08) {
        c.walls[d.wall] = false;
        n.walls[d.opp] = false;
      }
    }
  }
  for (const c of cells) c.seen = false;
  return { cols, rows, cells, at, rng };
}

export function neighbours(maze, cell) {
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const n = maze.at(cell.x + d.dx, cell.y + d.dy);
    if (n) out.push(n);
  }
  return out;
}

// Breadth-first distances (and parents) from a start cell, through open walls.
export function bfs(maze, start) {
  const dist = new Map([[start, 0]]);
  const parent = new Map();
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const n of neighbours(maze, cur)) {
      if (!dist.has(n)) {
        dist.set(n, dist.get(cur) + 1);
        parent.set(n, cur);
        queue.push(n);
      }
    }
  }
  return { dist, parent };
}

export function pathTo(bfsResult, target) {
  if (!bfsResult.dist.has(target)) return null;
  const path = [];
  let cur = target;
  while (cur) { path.push(cur); cur = bfsResult.parent.get(cur); }
  return path.reverse();
}

// Lay out one depth: start bottom-left, gate at the farthest cell, keys spread
// over far dead-ends, torches and sentry spawns away from the start.
export function layoutDepth(maze, keyCount, torchCount, sentryCount) {
  const rng = maze.rng;
  const start = maze.at(0, maze.rows - 1);
  const { dist } = bfs(maze, start);
  const byDist = [...maze.cells].sort((a, b) => dist.get(b) - dist.get(a));
  const gate = byDist[0];

  const used = new Set([start, gate]);
  const far = byDist.filter((c) => dist.get(c) > (maze.cols + maze.rows) * 0.45);
  const deadEnds = shuffle(rng, far.filter((c) => neighbours(maze, c).length === 1));
  const keys = [];
  for (const pool of [deadEnds, shuffle(rng, [...far])]) {
    for (const c of pool) {
      if (keys.length >= keyCount) break;
      if (used.has(c)) continue;
      // Keep keys apart so each one is its own little expedition.
      if (keys.some((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) < 6)) continue;
      keys.push(c); used.add(c);
    }
    if (keys.length >= keyCount) break;
  }

  const mid = shuffle(rng, maze.cells.filter((c) => dist.get(c) > 6 && !used.has(c)));
  const torches = mid.slice(0, torchCount);
  torches.forEach((c) => used.add(c));
  const sentrySpawns = mid.slice(torchCount, torchCount + sentryCount * 3)
    .filter((c) => dist.get(c) > 10).slice(0, sentryCount);
  while (sentrySpawns.length < sentryCount) sentrySpawns.push(gate);
  return { start, gate, keys, torches, sentrySpawns, distFromStart: dist };
}
