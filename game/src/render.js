// render.js — all drawing: the flooded vault (bevelled stone, moss, water sheen),
// the lantern-bearer and sentry wisps, the glowing exit gate, the HUD with the
// big timer and step counter, the side panel (minimap + compass + legend), and
// the title / pause / depth-clear / win overlays. Pure canvas, no images.

import { VIEW, COLOURS, KEYS_PER_DEPTH } from './config.js';
import { drawMinimap, roundRect } from './minimap.js';

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60), t = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

export function cameraFor(state) {
  const { maze, player } = state;
  const vw = VIEW.playW / VIEW.cell, vh = (VIEW.height - VIEW.hudH) / VIEW.cell;
  const camX = clamp(player.px + 0.5 - vw / 2, 0, Math.max(0, maze.cols - vw));
  const camY = clamp(player.py + 0.5 - vh / 2, 0, Math.max(0, maze.rows - vh));
  return { camX, camY, vw, vh };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function draw(ctx, state) {
  ctx.fillStyle = COLOURS.deep;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawVault(ctx, state);
  drawSidePanel(ctx, state);
  drawHud(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,90,70,${state.flash * 0.35})`;
    ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.height - VIEW.hudH);
  }
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'paused') drawPaused(ctx, state);
  if (state.mode === 'depthclear') drawDepthClear(ctx, state);
  if (state.mode === 'win') drawWin(ctx, state);
  if (state.toast && state.time < state.toast.until) drawToast(ctx, state);
}

function drawVault(ctx, state) {
  const { maze, player, time } = state;
  const { camX, camY } = cameraFor(state);
  const C = VIEW.cell;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, VIEW.hudH, VIEW.playW, VIEW.height - VIEW.hudH); ctx.clip();
  ctx.translate(-camX * C, VIEW.hudH - camY * C);

  const x0 = Math.max(0, Math.floor(camX) - 1), x1 = Math.min(maze.cols - 1, Math.ceil(camX + VIEW.playW / C) + 1);
  const y0 = Math.max(0, Math.floor(camY) - 1), y1 = Math.min(maze.rows - 1, Math.ceil(camY + (VIEW.height - VIEW.hudH) / C) + 1);

  // Floors: wet flagstones with per-cell variation, puddle sheen, moss flecks.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const cell = maze.at(x, y);
    const px = x * C, py = y * C;
    ctx.fillStyle = (x + y) % 2 ? COLOURS.floorA : COLOURS.floorB;
    ctx.fillRect(px, py, C, C);
    if (cell.deco > 0.72) {
      ctx.fillStyle = 'rgba(47,168,201,0.20)';
      ctx.beginPath();
      ctx.ellipse(px + C * (0.3 + cell.deco * 0.4), py + C * 0.68, C * 0.3, C * 0.13, 0, 0, 7);
      ctx.fill();
      ctx.strokeStyle = `rgba(160,225,250,${0.25 + 0.2 * Math.sin(time * 2 + cell.deco * 20)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(px + C * (0.3 + cell.deco * 0.4), py + C * 0.68, C * 0.18, C * 0.07, 0, 0, 7);
      ctx.stroke();
    }
    if (cell.deco < 0.16) {
      ctx.fillStyle = 'rgba(63,158,110,0.55)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(px + 8 + ((cell.deco * 997 + i * 13) % 28), py + 8 + ((cell.deco * 613 + i * 17) % 28), 3.2, 0, 7);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(6,18,28,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, C - 1, C - 1);
  }

  // Click-to-walk waypoint marker + dotted route.
  if (state.path && state.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,201,77,0.55)';
    ctx.lineWidth = 3; ctx.setLineDash([2, 9]); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo((player.px + 0.5) * C, (player.py + 0.5) * C);
    for (const c of state.path) ctx.lineTo((c.x + 0.5) * C, (c.y + 0.5) * C);
    ctx.stroke(); ctx.setLineDash([]);
    const dest = state.path[state.path.length - 1];
    ctx.strokeStyle = COLOURS.gold; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc((dest.x + 0.5) * C, (dest.y + 0.5) * C, 9 + 2 * Math.sin(time * 5), 0, 7); ctx.stroke();
  }

  drawGate(ctx, state, C);
  for (const t of state.torches) if (!t.taken) drawTorch(ctx, t.cell, C, time);
  for (const k of state.keys) if (!k.taken) drawKey(ctx, k.cell, C, time);

  // Walls: thick bevelled stone with a lit top edge and mossy drips.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const cell = maze.at(x, y);
    const px = x * C, py = y * C, T = 9;
    const wall = (wx, wy, ww, wh) => {
      ctx.fillStyle = COLOURS.wallDark; ctx.fillRect(wx, wy + 3, ww, wh);
      ctx.fillStyle = COLOURS.wall; ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = COLOURS.wallTop;
      if (ww > wh) ctx.fillRect(wx, wy, ww, 3); else ctx.fillRect(wx, wy, 3, wh);
    };
    if (cell.walls.n) wall(px - T / 2, py - T / 2, C + T, T);
    if (cell.walls.w) wall(px - T / 2, py - T / 2, T, C + T);
    if (y === maze.rows - 1 && cell.walls.s) wall(px - T / 2, py + C - T / 2, C + T, T);
    if (x === maze.cols - 1 && cell.walls.e) wall(px + C - T / 2, py - T / 2, T, C + T);
    if (cell.deco > 0.86 && cell.walls.n) {
      ctx.fillStyle = 'rgba(63,158,110,0.7)';
      ctx.fillRect(px + C * 0.3, py - 2, 5, 12 + cell.deco * 8);
      ctx.fillRect(px + C * 0.62, py - 2, 4, 8 + cell.deco * 6);
    }
  }

  for (const s of state.sentries) drawWisp(ctx, s, C, time);
  drawPlayer(ctx, state, C);

  // Fog of war: darkness beyond the lantern, warm light within it.
  const lx = (player.px + 0.5) * C, ly = (player.py + 0.5) * C;
  const flicker = 1 + 0.035 * Math.sin(time * 11) + 0.025 * Math.sin(time * 23 + 1.7);
  const R = state.lightRadius * C * flicker;
  const grad = ctx.createRadialGradient(lx, ly, R * 0.25, lx, ly, R);
  grad.addColorStop(0, 'rgba(4,10,18,0)');
  grad.addColorStop(0.55, 'rgba(4,10,18,0.10)');
  grad.addColorStop(0.82, 'rgba(4,10,18,0.46)');
  grad.addColorStop(1, 'rgba(3,8,15,0.80)');
  ctx.fillStyle = grad;
  ctx.fillRect(camX * C, camY * C, VIEW.playW, VIEW.height - VIEW.hudH);
  const warm = ctx.createRadialGradient(lx, ly, 0, lx, ly, R * 0.62);
  warm.addColorStop(0, 'rgba(255,190,80,0.20)');
  warm.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(camX * C, camY * C, VIEW.playW, VIEW.height - VIEW.hudH);

  // Rising water creeping up from the bottom of the viewport.
  const waterH = 14 + state.water * 90;
  ctx.fillStyle = 'rgba(31,130,170,0.30)';
  ctx.beginPath();
  const baseY = camY * C + (VIEW.height - VIEW.hudH);
  ctx.moveTo(camX * C, baseY);
  for (let sx = 0; sx <= VIEW.playW; sx += 24) {
    ctx.lineTo(camX * C + sx, baseY - waterH + Math.sin(time * 1.8 + sx * 0.03) * 4);
  }
  ctx.lineTo(camX * C + VIEW.playW, baseY);
  ctx.closePath(); ctx.fill();
  drawGateBeacon(ctx, state, C);
  ctx.restore();

  drawGateCompass(ctx, state);
}

// A pulsing beacon above the fog: the way out stays marked even in darkness.
function drawGateBeacon(ctx, state, C) {
  const { gate, gateOpen, time } = state;
  const cx = (gate.x + 0.5) * C, cy = (gate.y + 0.5) * C;
  const colour = gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.save();
  ctx.translate(cx, cy - C * 0.62 + Math.sin(time * 3.2) * 3);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = colour;
  ctx.shadowColor = colour; ctx.shadowBlur = 16;
  const s = 13 + 2 * Math.sin(time * 3.2);
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = colour;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 6;
  ctx.fillText(gateOpen ? 'EXIT — GO!' : 'EXIT GATE', cx, cy - C * 0.62 - 16);
  ctx.restore();
}

function drawGate(ctx, state, C) {
  const { gate, gateOpen, time } = state;
  const px = gate.x * C, py = gate.y * C;
  const glow = gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.save();
  ctx.shadowColor = glow; ctx.shadowBlur = 26 + 8 * Math.sin(time * 3);
  ctx.fillStyle = gateOpen ? 'rgba(125,255,176,0.30)' : 'rgba(255,201,77,0.22)';
  ctx.fillRect(px + 3, py + 3, C - 6, C - 6);
  ctx.shadowBlur = 0;
  // Arch + bars (bars vanish when open)
  ctx.strokeStyle = glow; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px + 7, py + C - 4);
  ctx.lineTo(px + 7, py + 16);
  ctx.quadraticCurveTo(px + C / 2, py - 4, px + C - 7, py + 16);
  ctx.lineTo(px + C - 7, py + C - 4);
  ctx.stroke();
  if (!gateOpen) {
    ctx.strokeStyle = '#caa15a'; ctx.lineWidth = 3;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + (C / 4) * i, py + 10);
      ctx.lineTo(px + (C / 4) * i, py + C - 5);
      ctx.stroke();
    }
    // Padlock
    ctx.fillStyle = COLOURS.brass;
    roundRect(ctx, px + C / 2 - 7, py + C / 2 - 2, 14, 12, 3); ctx.fill();
    ctx.strokeStyle = COLOURS.brass; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px + C / 2, py + C / 2 - 2, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#3a2503';
    ctx.beginPath(); ctx.arc(px + C / 2, py + C / 2 + 4, 2.6, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(230,255,240,0.85)';
    ctx.beginPath();
    ctx.moveTo(px + C / 2 - 8, py + C - 6);
    ctx.lineTo(px + C / 2, py + 12);
    ctx.lineTo(px + C / 2 + 8, py + C - 6);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore(); // the EXIT label is drawn by the beacon above the fog
}

function drawKey(ctx, cell, C, time) {
  const cx = (cell.x + 0.5) * C, cy = (cell.y + 0.5) * C + Math.sin(time * 3 + cell.x) * 3;
  ctx.save();
  ctx.shadowColor = COLOURS.gold; ctx.shadowBlur = 18;
  ctx.strokeStyle = COLOURS.gold; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx - 7, cy - 4, 7, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 2, cy + 1); ctx.lineTo(cx + 13, cy + 13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 8, cy + 8); ctx.lineTo(cx + 13, cy + 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 12, cy + 12); ctx.lineTo(cx + 17, cy + 7); ctx.stroke();
  ctx.restore();
}

function drawTorch(ctx, cell, C, time) {
  const cx = (cell.x + 0.5) * C, cy = (cell.y + 0.5) * C;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, C * 1.5);
  g.addColorStop(0, 'rgba(255,160,60,0.35)'); g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, C * 1.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(cx - 2.5, cy, 5, 16);
  const fl = 1 + 0.18 * Math.sin(time * 13 + cell.x * 3);
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath(); ctx.ellipse(cx, cy - 7 * fl, 6, 11 * fl, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.ellipse(cx, cy - 5 * fl, 3.2, 6.5 * fl, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, state, C) {
  const p = state.player, time = state.time;
  const cx = (p.px + 0.5) * C, cy = (p.py + 0.5) * C;
  const bob = p.moving ? Math.abs(Math.sin(time * 14)) * 2.5 : Math.sin(time * 2.4) * 1;
  ctx.save();
  if (p.invuln > 0 && Math.floor(time * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow + reflection
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 17, 13, 5, 0, 0, 7); ctx.fill();
  // Cloak
  ctx.fillStyle = '#b8433a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16 - bob);
  ctx.quadraticCurveTo(cx + 14, cy - 2 - bob, cx + 11, cy + 16);
  ctx.quadraticCurveTo(cx, cy + 20, cx - 11, cy + 16);
  ctx.quadraticCurveTo(cx - 14, cy - 2 - bob, cx, cy - 16 - bob);
  ctx.fill();
  ctx.fillStyle = '#93322b';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16 - bob);
  ctx.quadraticCurveTo(cx + 14, cy - 2 - bob, cx + 11, cy + 16);
  ctx.quadraticCurveTo(cx + 3, cy + 18, cx + 2, cy - 4 - bob);
  ctx.closePath(); ctx.fill();
  // Hood + face
  ctx.fillStyle = '#7e2a24';
  ctx.beginPath(); ctx.arc(cx, cy - 13 - bob, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(cx + p.face * 2, cy - 11 - bob, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(cx + p.face * 4 - 2, cy - 12 - bob, 1.3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + p.face * 4 + 2.5, cy - 12 - bob, 1.3, 0, 7); ctx.fill();
  // Lantern held out front
  const lx = cx + p.face * 16, ly = cy + 2 - bob + Math.sin(time * 5) * 1.6;
  ctx.strokeStyle = '#f2c79b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx + p.face * 7, cy - 2 - bob); ctx.lineTo(lx, ly - 7); ctx.stroke();
  ctx.shadowColor = '#ffc94d'; ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, lx - 6, ly - 8, 12, 16, 3); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 2.4;
  roundRect(ctx, lx - 6, ly - 8, 12, 16, 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lx - 6, ly); ctx.lineTo(lx + 6, ly); ctx.stroke();
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath(); ctx.ellipse(lx, ly + 1, 3, 5, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawWisp(ctx, s, C, time) {
  const cx = (s.px + 0.5) * C, cy = (s.py + 0.5) * C + Math.sin(time * 3.4 + s.phase) * 4;
  ctx.save();
  ctx.shadowColor = COLOURS.wisp; ctx.shadowBlur = 20;
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 19);
  g.addColorStop(0, 'rgba(238,225,255,0.95)');
  g.addColorStop(0.55, 'rgba(170,130,255,0.75)');
  g.addColorStop(1, 'rgba(120,80,220,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, 19, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  // Wispy tail
  ctx.fillStyle = 'rgba(170,130,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 8);
  ctx.quadraticCurveTo(cx - 4, cy + 24 + Math.sin(time * 6 + s.phase) * 4, cx, cy + 12);
  ctx.quadraticCurveTo(cx + 5, cy + 26 + Math.cos(time * 5 + s.phase) * 4, cx + 10, cy + 8);
  ctx.closePath(); ctx.fill();
  // Eyes: angry slits, redder when hunting
  ctx.fillStyle = s.hunting ? '#ff4d4d' : '#2a1650';
  ctx.beginPath(); ctx.ellipse(cx - 5, cy - 2, 2.6, 4, 0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 5, cy - 2, 2.6, 4, -0.4, 0, 7); ctx.fill();
  ctx.restore();
}

// Arrow at the viewport edge pointing toward the exit gate.
function drawGateCompass(ctx, state) {
  const { player, gate, gateOpen } = state;
  const { camX, camY } = cameraFor(state);
  const C = VIEW.cell;
  const gx = (gate.x + 0.5 - camX) * C, gy = VIEW.hudH + (gate.y + 0.5 - camY) * C;
  if (gx > 30 && gx < VIEW.playW - 30 && gy > VIEW.hudH + 30 && gy < VIEW.height - 30) return;
  const cx = VIEW.playW / 2, cy = VIEW.hudH + (VIEW.height - VIEW.hudH) / 2;
  const ang = Math.atan2(gy - cy, gx - cx);
  const ex = clamp(cx + Math.cos(ang) * (VIEW.playW / 2 - 44), 40, VIEW.playW - 40);
  const ey = clamp(cy + Math.sin(ang) * ((VIEW.height - VIEW.hudH) / 2 - 44), VIEW.hudH + 40, VIEW.height - 40);
  const dist = Math.round(Math.hypot(gate.x - player.px, gate.y - player.py));
  ctx.save();
  ctx.translate(ex, ey); ctx.rotate(ang);
  ctx.fillStyle = gateOpen ? COLOURS.gate : 'rgba(255,201,77,0.9)';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(gateOpen ? `EXIT ${dist}` : `gate ${dist}`, ex, ey + 28);
}

function drawHud(ctx, state) {
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(0, 0, VIEW.width, VIEW.hudH);
  ctx.fillStyle = COLOURS.panelEdge;
  ctx.fillRect(0, VIEW.hudH - 2, VIEW.width, 2);
  ctx.textBaseline = 'middle';

  const stat = (x, label, value, colour, size = 30) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOURS.dim;
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(label, x, 15);
    ctx.fillStyle = colour;
    ctx.font = `bold ${size}px Georgia, serif`;
    ctx.fillText(value, x, 42);
  };
  stat(18, 'TIMER', fmtTime(state.elapsed), COLOURS.parchment, 32);
  stat(196, 'STEPS', String(state.steps), COLOURS.ink);
  // Keys as drawn icons + count
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.dim; ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('BRASS KEYS', 330, 15);
  for (let i = 0; i < KEYS_PER_DEPTH; i++) {
    const cx = 344 + i * 34, cy = 42;
    ctx.save();
    ctx.globalAlpha = i < state.keysHeld ? 1 : 0.28;
    ctx.strokeStyle = COLOURS.gold; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    if (i < state.keysHeld) { ctx.shadowColor = COLOURS.gold; ctx.shadowBlur = 10; }
    ctx.beginPath(); ctx.arc(cx - 5, cy - 3, 6, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 1, cy + 1); ctx.lineTo(cx + 11, cy + 11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 7, cy + 7); ctx.lineTo(cx + 11, cy + 3); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = state.gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(`${state.keysHeld}/${KEYS_PER_DEPTH}${state.gateOpen ? ' OPEN!' : ''}`, 452, 42);
  stat(600, 'DEPTH', `${state.depthIndex + 1} / 3`, COLOURS.ink);
  const pct = Math.round((state.explored.size / state.maze.cells.length) * 100);
  stat(712, 'MAP EXPLORED', `${pct}%`, COLOURS.water);
  stat(856, 'BEST', state.best ? fmtTime(state.best) : '—', COLOURS.dim, 24);
  // Water meter
  ctx.fillStyle = COLOURS.dim; ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('WATER RISING', 1080, 15);
  ctx.fillStyle = '#0d2436'; roundRect(ctx, 1080, 30, 182, 16, 8); ctx.fill();
  ctx.fillStyle = state.water > 0.8 ? COLOURS.danger : COLOURS.water;
  if (state.water > 0.01) { roundRect(ctx, 1082, 32, 178 * Math.min(1, state.water), 12, 6); ctx.fill(); }
}

function drawSidePanel(ctx, state) {
  const x = VIEW.playW;
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(x, VIEW.hudH, VIEW.width - x, VIEW.height - VIEW.hudH);
  ctx.fillStyle = COLOURS.panelEdge;
  ctx.fillRect(x, VIEW.hudH, 2, VIEW.height - VIEW.hudH);
  drawMinimap(ctx, state, x + 14, VIEW.hudH + 14, VIEW.width - x - 28, 316);

  let y = VIEW.hudH + 352;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.parchment;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText(state.depthName, x + 18, y); y += 30;
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = state.gateOpen ? COLOURS.gate : COLOURS.ink;
  const objective = state.gateOpen
    ? 'Gate unlocked — follow the green arrow out!'
    : `Find ${KEYS_PER_DEPTH - state.keysHeld} more brass key${KEYS_PER_DEPTH - state.keysHeld === 1 ? '' : 's'} to unlock the EXIT GATE.`;
  wrapText(ctx, objective, x + 18, y, VIEW.width - x - 36, 20); y += 52;

  ctx.fillStyle = COLOURS.dim;
  ctx.font = '14px Georgia, serif';
  const lines = [
    '◆ gold diamond = exit gate (way out)',
    'K gold key = brass key, on the map once seen',
    '● warm dot = you, lantern lit',
    '● violet wisp = sentry: touch = time penalty',
    'torch flame = wider lantern light',
  ];
  for (const line of lines) { ctx.fillText(line, x + 18, y); y += 23; }
  y += 10;
  ctx.fillStyle = COLOURS.parchment;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText('CONTROLS', x + 18, y); y += 24;
  ctx.fillStyle = COLOURS.dim; ctx.font = '14px Georgia, serif';
  for (const line of ['WASD / arrows — move', 'Click a corridor — walk there', 'P pause · R restart · M mute']) {
    ctx.fillText(line, x + 18, y); y += 22;
  }
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lineH; }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), x, yy);
  return yy;
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(7,22,34,0.92)';
  ctx.strokeStyle = COLOURS.brass; ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 16); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(232,163,61,0.35)'; ctx.lineWidth = 1;
  roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 12); ctx.stroke();
  ctx.restore();
}

function button(ctx, state, id, x, y, w, h, label, sub, active) {
  state.buttons.push({ id, x, y, w, h });
  ctx.save();
  ctx.fillStyle = active ? '#7a4d12' : '#12344a';
  ctx.strokeStyle = active ? COLOURS.gold : COLOURS.panelEdge;
  ctx.lineWidth = active ? 3 : 2;
  roundRect(ctx, x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = active ? '#ffe9a8' : COLOURS.ink;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(label, x + w / 2, y + h / 2 - (sub ? 11 : 0));
  if (sub) { ctx.fillStyle = COLOURS.dim; ctx.font = '13px Georgia, serif'; ctx.fillText(sub, x + w / 2, y + h / 2 + 14); }
  ctx.restore();
}

function drawTitle(ctx, state) {
  state.buttons = [];
  ctx.fillStyle = 'rgba(4,12,20,0.45)';
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.height - VIEW.hudH);
  panel(ctx, 36, 118, 572, 520);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 47px Georgia, serif';
  ctx.shadowColor = 'rgba(255,180,60,0.6)'; ctx.shadowBlur = 22;
  ctx.fillText('Lantern of the', 322, 178);
  ctx.fillText('Sunken Vault', 322, 230);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLOURS.parchment;
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText('A flooded maze. Three depths. One lantern. Get out.', 322, 272);
  ctx.fillStyle = COLOURS.ink;
  ctx.font = '17px Georgia, serif';
  const how = [
    'Gather 3 brass keys on each depth to unlock the EXIT GATE.',
    'Your map (right) fills in as you explore — the gate is marked.',
    'Every run is timed and every step counted. Beat your best!',
    'Sentry wisps hunt in the corridors — a touch costs time.',
  ];
  how.forEach((line, i) => ctx.fillText(line, 322, 314 + i * 30));
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '15px Georgia, serif';
  ctx.fillText('Move: WASD / arrows, or click a corridor to walk there', 322, 448);
  const diffs = ['calm', 'standard', 'tempest'];
  diffs.forEach((d, i) => {
    button(ctx, state, `diff:${d}`, 64 + i * 188, 478, 172, 62,
      d[0].toUpperCase() + d.slice(1), state.difficultyBlurb(d), state.difficulty === d);
  });
  button(ctx, state, 'start', 172, 560, 300, 58, '🏮  BEGIN THE ESCAPE', null, true);
}

function drawPaused(ctx, state) {
  state.buttons = [];
  ctx.fillStyle = 'rgba(4,12,20,0.55)';
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.height - VIEW.hudH);
  panel(ctx, 268, 250, 400, 240);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.parchment;
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillText('Paused', 468, 308);
  ctx.fillStyle = COLOURS.dim; ctx.font = '16px Georgia, serif';
  ctx.fillText(`Timer ${fmtTime(state.elapsed)} · Steps ${state.steps} · Keys ${state.keysHeld}/${KEYS_PER_DEPTH}`, 468, 348);
  button(ctx, state, 'resume', 348, 378, 240, 50, 'Resume (P)', null, true);
  button(ctx, state, 'restart', 348, 436, 240, 44, 'Restart run (R)', null, false);
}

function drawDepthClear(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,20,0.45)';
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.height - VIEW.hudH);
  panel(ctx, 218, 262, 500, 200);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.gate;
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText(`Depth ${state.depthIndex + 1} escaped!`, 468, 322);
  ctx.fillStyle = COLOURS.ink; ctx.font = '18px Georgia, serif';
  ctx.fillText(`Time ${fmtTime(state.elapsed)} · Steps ${state.steps} · Keys ${state.totalKeys}`, 468, 368);
  ctx.fillStyle = COLOURS.dim; ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('The water pushes you deeper…', 468, 408);
}

function drawWin(ctx, state) {
  state.buttons = [];
  ctx.fillStyle = 'rgba(4,12,20,0.5)';
  ctx.fillRect(0, VIEW.hudH, VIEW.playW, VIEW.height - VIEW.hudH);
  panel(ctx, 168, 128, 600, 500);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.gate;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.shadowColor = 'rgba(125,255,176,0.55)'; ctx.shadowBlur = 20;
  ctx.fillText('🏮 You escaped the Vault!', 468, 192);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLOURS.parchment;
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText('Dawn light, dry stone, and a lantern still burning.', 468, 236);
  const rows = [
    ['Total time', fmtTime(state.elapsed)],
    ['Total steps', String(state.steps)],
    ['Brass keys gathered', String(state.totalKeys)],
    ['Final depth explored', `${Math.round((state.explored.size / state.maze.cells.length) * 100)}%`],
    ['Wisp touches', String(state.caught)],
    ['Best time', state.best ? fmtTime(state.best) : fmtTime(state.elapsed)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 288 + i * 42;
    ctx.textAlign = 'left'; ctx.fillStyle = COLOURS.dim; ctx.font = '19px Georgia, serif';
    ctx.fillText(label, 268, y);
    ctx.textAlign = 'right'; ctx.fillStyle = COLOURS.parchment; ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText(value, 668, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(state.rating, 468, 552);
  button(ctx, state, 'again', 318, 576, 300, 52, 'Play again', null, true);
}

function drawToast(ctx, state) {
  ctx.save();
  ctx.font = 'bold 19px Georgia, serif';
  const w = ctx.measureText(state.toast.text).width + 44;
  const x = (VIEW.playW - w) / 2, y = VIEW.hudH + 18;
  ctx.fillStyle = 'rgba(7,22,34,0.92)';
  ctx.strokeStyle = COLOURS.brass; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, 42, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = COLOURS.parchment;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(state.toast.text, VIEW.playW / 2, y + 22);
  ctx.restore();
}
