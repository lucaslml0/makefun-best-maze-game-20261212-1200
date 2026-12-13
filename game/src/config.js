// config.js — every tuning knob and colour for Lantern of the Sunken Vault in one place.

export const VIEW = {
  width: 1280,
  height: 720,
  hudH: 66,          // top bar: timer, steps, keys, depth, explored
  playW: 936,        // maze viewport width (the rest is the side panel)
  cell: 44,          // maze cell size in px inside the viewport
};

export const DEPTHS = [
  { name: 'Depth I — The Drowned Antechamber', cols: 23, rows: 17, sentries: 2, torches: 3 },
  { name: 'Depth II — The Sunken Galleries', cols: 29, rows: 21, sentries: 3, torches: 4 },
  { name: 'Depth III — The Vault of the Tide', cols: 35, rows: 25, sentries: 4, torches: 5 },
];

export const DIFFICULTIES = {
  calm:     { label: 'Calm',     blurb: 'Slow wisps, wide lantern', sentrySpeed: 1.7, light: 5.4, penalty: 6 },
  standard: { label: 'Standard', blurb: 'The intended escape',      sentrySpeed: 2.4, light: 4.7, penalty: 8 },
  tempest:  { label: 'Tempest',  blurb: 'Fast wisps, dim lantern',  sentrySpeed: 3.1, light: 4.0, penalty: 12 },
};

export const KEYS_PER_DEPTH = 3;
export const PLAYER_SPEED = 6.2;      // cells per second
export const REVEAL_RADIUS = 2;       // cells around the lantern written onto the minimap

export const COLOURS = {
  deep: '#06121c',
  panel: '#0b1e2e',
  panelEdge: '#1d4258',
  floorA: '#1d465e',
  floorB: '#1a3d52',
  floorWet: '#1b4a5e',
  wall: '#38748f',
  wallTop: '#57a3c2',
  wallDark: '#122c3d',
  moss: '#3f9e6e',
  gold: '#ffc94d',
  brass: '#e8a33d',
  parchment: '#f3e5c3',
  ink: '#d9ecf5',
  dim: '#8fb4c7',
  water: '#2fa8c9',
  danger: '#ff6b5e',
  gate: '#7dffb0',
  wisp: '#c9a7ff',
};
