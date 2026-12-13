// minimap.js — the map that fills in as you go. Only explored cells are drawn
// (corridor tiles plus the openings between them), the exit gate is always
// marked with a glowing diamond so the way out is worth finding, keys appear
// once their corridor has been explored, and the lantern-bearer is a warm dot
// with a soft halo. Unexplored vault stays dark parchment-blue.

import { COLOURS } from './config.js';

export function drawMinimap(ctx, state, x, y, w, h) {
  const { maze, explored, player, gate, keys, gateOpen } = state;
  ctx.save();
  // Panel
  ctx.fillStyle = '#081826';
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = COLOURS.parchment;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('VAULT MAP — fills as you explore', x + 12, y + 18);

  const pad = 12, top = 34;
  const mw = w - pad * 2, mh = h - top - 26;
  const s = Math.min(mw / maze.cols, mh / maze.rows);
  const ox = x + (w - s * maze.cols) / 2;
  const oy = y + top + (mh - s * maze.rows) / 2;

  // Unexplored field
  ctx.fillStyle = '#0d2436';
  ctx.fillRect(ox, oy, s * maze.cols, s * maze.rows);

  // Explored corridors
  for (const cell of maze.cells) {
    if (!explored.has(cell)) continue;
    const cx = ox + cell.x * s, cy = oy + cell.y * s;
    ctx.fillStyle = (cell.x + cell.y) % 2 ? '#2e6b8a' : '#357a9c';
    ctx.fillRect(cx + 0.5, cy + 0.5, s - 1, s - 1);
    // Openings to explored neighbours, so routes read as corridors.
    ctx.fillStyle = '#357a9c';
    if (!cell.walls.e) ctx.fillRect(cx + s - 1, cy + s * 0.3, 2, s * 0.4);
    if (!cell.walls.s) ctx.fillRect(cx + s * 0.3, cy + s - 1, s * 0.4, 2);
  }

  // Start marker
  const st = state.start;
  ctx.fillStyle = COLOURS.dim;
  ctx.beginPath(); ctx.arc(ox + (st.x + 0.5) * s, oy + (st.y + 0.5) * s, Math.max(2.5, s * 0.22), 0, 7); ctx.fill();

  // Keys (only once explored)
  for (const k of keys) {
    if (k.taken || !explored.has(k.cell)) continue;
    const cx = ox + (k.cell.x + 0.5) * s, cy = oy + (k.cell.y + 0.5) * s;
    ctx.fillStyle = COLOURS.gold;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, s * 0.3), 0, 7); ctx.fill();
    ctx.fillStyle = '#7a4d00';
    ctx.font = `bold ${Math.max(8, s * 0.55)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('K', cx, cy + 0.5);
  }

  // The way out: always marked, pulsing, labelled.
  const gx = ox + (gate.x + 0.5) * s, gy = oy + (gate.y + 0.5) * s;
  const pulse = 1 + 0.18 * Math.sin(state.time * 3.2);
  ctx.save();
  ctx.translate(gx, gy); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.shadowColor = gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.shadowBlur = 12;
  const gs = Math.max(5, s * 0.52) * pulse;
  ctx.fillRect(-gs / 2, -gs / 2, gs, gs);
  ctx.restore();
  ctx.fillStyle = gateOpen ? COLOURS.gate : COLOURS.gold;
  ctx.font = 'bold 11px Georgia, serif';
  const labelLeft = gx > x + w - 96;
  ctx.textAlign = labelLeft ? 'right' : 'left';
  ctx.fillText(gateOpen ? 'EXIT OPEN' : 'EXIT GATE', gx + (labelLeft ? -10 : 10), gy);

  // Player dot with halo
  const px = ox + (player.px + 0.5) * s, py = oy + (player.py + 0.5) * s;
  const halo = ctx.createRadialGradient(px, py, 0, px, py, s * 2.2);
  halo.addColorStop(0, 'rgba(255,201,77,0.5)');
  halo.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(px, py, s * 2.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.strokeStyle = COLOURS.brass; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.5, s * 0.34), 0, 7); ctx.fill(); ctx.stroke();

  // Footer: explored share of this depth
  const pct = Math.round((explored.size / maze.cells.length) * 100);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Explored ${pct}% of this depth`, x + 12, y + h - 14);
  ctx.textAlign = 'right';
  ctx.fillText(`${maze.cols}×${maze.rows} vault`, x + w - 12, y + h - 14);
  ctx.restore();
  return pct;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
