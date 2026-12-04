// Starlight Survey v2 — tuning: every number the game balances on lives here.
// The sector is a 3600x2400 map; the screen is a 1280x720 window sliding over it.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SECTOR_W = 3600;
export const SECTOR_H = 2400;

// Fixed simulation step, so the game behaves the same on any display.
export const TICK = 1 / 60;

// An expedition lasts ten minutes of mission time.
export const MISSION_TIME = 600;

export const SHIP_TUNING = {
  radius: 14,
  // Acceleration under full thrust, px/s^2.
  accel: 260,
  // Soft top speed; the ship can overshoot it briefly but drag pulls it back.
  topSpeed: 430,
  // Fraction of velocity kept per second while coasting.
  keep: 0.88,
  // Hull lost to a head-on asteroid strike.
  hitDamage: 10,
  // Fuel per second at full thrust.
  thrustBurn: 1.6,
  // Fuel per second while the scanner is running.
  scanBurn: 1.0,
  // Fuel per second while a deep scan is running (it works the scanner harder).
  deepScanBurn: 1.4,
};

export const TANK = { max: 100, start: 100 };
export const HULL = { max: 100, start: 100 };

export const SCAN_TUNING = {
  // How far past a planet's edge its survey ring reaches.
  ring: 110,
  // Seconds of steady scanning to finish a first survey.
  surveySeconds: 2.2,
  // Seconds for the second, deep scan pass.
  deepSeconds: 1.6,
  // Deep scans pay half the planet's yield again.
  deepPayFraction: 0.5,
  // How far a scan ping can reach when it hunts for hidden caches.
  pingReach: 460,
};

export const DOCK_TUNING = {
  // Docking needs the ship close and slow.
  range: 110,
  maxSpeed: 40,
  fuelPerSecond: 22,
  repairPerSecond: 8,
  // Credits charged per unit of fuel or hull restored.
  costPerUnit: 0.5,
};

export const ROCK_TUNING = {
  count: 46,
  minRadius: 10,
  maxRadius: 30,
  maxSpeed: 26,
  // Rocks never spawn this close to a planet.
  keepClear: 220,
};

// The worlds of the Kestrel Reach, in the order a pilot would reach them.
// Positions are anchors; the sector builder jitters them per seed.
export const WORLD_DEFS = [
  { key: 'kestrel', name: 'Kestrel Gate', kind: 'station', x: 320, y: 360, radius: 34, yield: 0, blurb: 'Home station. Dock here to refuel and repair.' },
  { key: 'tessell', name: 'Tessell', kind: 'ice', x: 900, y: 520, radius: 46, yield: 45, blurb: 'A frozen ocean world. Cryo-vents glow under the ice.' },
  { key: 'ember', name: 'Ember', kind: 'lava', x: 1500, y: 900, radius: 52, yield: 60, blurb: 'A young lava world. Rivers of melt cut the dark side.' },
  { key: 'verdant', name: 'Verdant', kind: 'ocean', x: 2100, y: 420, radius: 58, yield: 70, blurb: 'Blue seas and storm swirls. Biosigns in the shallows.' },
  { key: 'pale', name: 'Pale', kind: 'barren', x: 900, y: 1520, radius: 40, yield: 50, blurb: 'A cratered rock. Old impact glass, rich in metals.' },
  { key: 'goliath', name: 'Goliath', kind: 'giant', x: 2700, y: 1200, radius: 96, yield: 90, blurb: 'A ringed gas giant. Its moons hide helium-3 pockets.' },
  { key: 'mirage', name: 'Mirage', kind: 'desert', x: 1800, y: 1820, radius: 50, yield: 65, blurb: 'Dune seas under a thin sky. Something glints below.' },
  { key: 'veil', name: 'The Veil', kind: 'artifact', x: 3200, y: 600, radius: 44, yield: 200, blurb: 'A silent structure older than the Reach. The prize.' },
];

export const DEPOT_DEFS = [
  { key: 'depot-a', name: 'Depot A', kind: 'station', x: 1250, y: 1250, radius: 30, yield: 0, blurb: 'Fuel depot. Dock to refuel and repair.' },
  { key: 'depot-b', name: 'Depot B', kind: 'station', x: 2600, y: 1920, radius: 30, yield: 0, blurb: 'Fuel depot. Dock to refuel and repair.' },
];

export const CACHE_DEFS = [
  { name: 'Derelict freighter', hint: 'a derelict freighter, cargo intact', fuel: 0, credits: 80 },
  { name: 'Ice cache', hint: 'a buried ice cache, ready to refine', fuel: 40, credits: 30 },
  { name: 'Signal buoy', hint: 'an old signal buoy, still transmitting', fuel: 0, credits: 60 },
];

// Anomaly events: the Reach is not a quiet place. Each one changes the rules for
// a little while, and the pilot who plays along earns for it.
export const ANOMALY_TUNING = {
  // Seconds between one event ending and the next one starting.
  gapSeconds: 42,
  // How long each event lasts.
  flareSeconds: 14,
  stormSeconds: 16,
  cometSeconds: 20,
  // Solar flare: rocks drift this much faster while it burns.
  flareRockBoost: 1.9,
  // Ion storm: scanning runs this much faster.
  stormScanBoost: 2.0,
  // Comet: fly within this distance of the comet to harvest its data.
  cometCatch: 90,
  cometPay: 60,
};

export const COLORS = {
  backdrop: '#05070f',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: 'rgba(120, 170, 255, 0.35)',
  ink: '#e8eefc',
  dim: '#93a3c4',
  accent: '#7fd4ff',
  gold: '#ffd166',
  green: '#7dffa8',
  red: '#ff6b6b',
  orange: '#ff9f43',
  fuel: '#ffb347',
  hull: '#7dffa8',
  ship: '#dfe9ff',
  shipTrim: '#ff9f43',
  scan: '#7dffa8',
  deep: '#c9a7ff',
  anomaly: '#ff8fd4',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// Where the best expedition score is kept between visits (this browser only).
export const BEST_KEY = 'starlight-survey.best.v2';
