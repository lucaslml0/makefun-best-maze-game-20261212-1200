// input.js — keyboard and mouse. WASD/arrows steer cell to cell; clicking a
// corridor sets a waypoint and the lantern-bearer pathfinds there; clicking
// drawn buttons (difficulty, begin, resume, play again) activates them.
// Coordinates are mapped from CSS pixels into the 1280×720 logical stage.

import { VIEW } from './config.js';
import { initAudio } from './audio.js';

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function attachInput(canvas, game) {
  const held = new Set();
  game.heldDirs = () => [...held].map((code) => KEY_DIRS[code]);

  window.addEventListener('keydown', (e) => {
    if (KEY_DIRS[e.code]) {
      e.preventDefault();
      initAudio();
      if (!held.has(e.code)) { held.add(e.code); game.nudge(KEY_DIRS[e.code]); }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      game.togglePause();
    } else if (e.code === 'KeyR') {
      game.restart();
    } else if (e.code === 'KeyM') {
      game.toggleMute();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      initAudio();
      game.confirm();
    }
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    initAudio();
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VIEW.width;
    const y = ((e.clientY - rect.top) / rect.height) * VIEW.height;
    game.click(x, y);
  });
}
