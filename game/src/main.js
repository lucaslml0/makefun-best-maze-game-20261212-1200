// main.js — bootstrap: size the canvas to the 1280×720 logical stage (with
// device-pixel-ratio sharpening), read ?seed= / ?shot= for staged scenes,
// wire input, and run the animation loop with a clamped timestep.

import { VIEW } from './config.js';
import { Game } from './game.js';
import { attachInput } from './input.js';
import { draw, fmtTime } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1;
const shot = params.get('shot');

const game = new Game({ seed, shot });
attachInput(canvas, game);
window.__game = game; // play-test / screenshot harness hook

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let statusTimer = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  draw(ctx, game);
  statusTimer -= dt;
  if (statusTimer <= 0) {
    statusTimer = 1;
    status.textContent = `${game.depthName}. Time ${fmtTime(game.elapsed)}, steps ${game.steps}, ` +
      `keys ${game.keysHeld} of 3, map ${Math.round((game.explored.size / game.maze.cells.length) * 100)}% explored, gate ${game.gateOpen ? 'open' : 'locked'}.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
