// Aurora Paw Circuit: a closed spline track, its shortcut, boost pads,
// paw-crate rows and every piece of scenery placement (deterministic).

import { TRACK_HALF_WIDTH, makeRng, clamp } from './config.js';

// Control points of the circuit (world px). Start/finish is on the long
// southern straight; the north hairpin hides the frozen-lake shortcut.
const CONTROL = [
  [420, 1320], [900, 1380], [1420, 1360], [1880, 1240], [2140, 1020],
  [2080, 740], [1820, 560], [1900, 300], [1620, 150], [1240, 210],
  [980, 420], [700, 330], [430, 470], [300, 760], [330, 1080],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t +
    (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

export function buildTrack() {
  const samples = [];
  const per = 26;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      samples.push({ x, y, s: 0, angle: 0, nx: 0, ny: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const a = samples[i];
    a.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    a.nx = -Math.sin(a.angle);
    a.ny = Math.cos(a.angle);
  }
  const track = {
    samples, length, half: TRACK_HALF_WIDTH,
    startIndex: nearestIndex(samples, 980, 1372),
    crates: [], pads: [], trees: [], lamps: [], banners: [],
    shortcut: null, lake: { x: 1520, y: 385, rx: 340, ry: 200 },
  };
  track.startS = track.samples[track.startIndex].s;
  placeCratesAndPads(track);
  placeShortcut(track);
  placeScenery(track);
  return track;
}

function nearestIndex(samples, x, y) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// Point at arc-distance `s` (wrapped), offset sideways by `lat`.
export function pointAt(track, s, lat = 0) {
  const n = track.samples.length;
  const wrapped = ((s % track.length) + track.length) % track.length;
  let lo = 0, hi = n - 1;
  // samples are sorted by s; binary search the segment
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % n];
  const segLen = ((b.s - a.s) + track.length) % track.length || 1;
  const t = clamp((wrapped - a.s) / segLen, 0, 1);
  return {
    x: a.x + (b.x - a.x) * t + a.nx * lat,
    y: a.y + (b.y - a.y) * t + a.ny * lat,
    angle: a.angle, nx: a.nx, ny: a.ny, index: lo,
  };
}

// Nearest centreline sample near a hint index (karts only move a little
// per frame, so a windowed search is exact and cheap).
export function locateOnTrack(track, x, y, hintIndex) {
  const n = track.samples.length;
  let best = hintIndex, bd = Infinity;
  for (let k = -42; k <= 42; k++) {
    const i = ((hintIndex + k) % n + n) % n;
    const p = track.samples[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  const p = track.samples[best];
  const lat = (x - p.x) * p.nx + (y - p.y) * p.ny;
  const along = (x - p.x) * Math.cos(p.angle) + (y - p.y) * Math.sin(p.angle);
  return { index: best, s: p.s + along, lat, dist: Math.sqrt(bd), angle: p.angle };
}

function placeCratesAndPads(track) {
  // Four paw-crate rows per lap, spread across the width so taking one
  // is a small racing-line decision, never a freebie on the apex.
  const startF = track.startS / track.length;
  const rows = [0.17, 0.4, 0.63, 0.86].map((f) => (startF + f) % 1);
  for (const f of rows) {
    for (const lat of [-62, 0, 62]) {
      const p = pointAt(track, track.length * f, lat);
      track.crates.push({ x: p.x, y: p.y, s: track.length * f, lat, taken: 0, bob: Math.random() * 6 });
    }
  }
  // Boost pads sit on corner exits: reward the brave line.
  for (const rel of [0.28, 0.52, 0.75, 0.95]) {
    const f = (startF + rel) % 1;
    const p = pointAt(track, track.length * f, rel > 0.9 ? -30 : 34);
    track.pads.push({ x: p.x, y: p.y, angle: p.angle, s: track.length * f });
  }
}

function placeShortcut(track) {
  // The frozen lake cuts the north-east hairpin. The ice lane is narrow,
  // unmarked except for two paw signs, and rejoins past the hairpin:
  // faster if you dare, deep snow if you miss the lane.
  const from = pointAt(track, track.length * 0.47, 0);
  const to = pointAt(track, track.length * 0.63, 0);
  track.shortcut = {
    ax: from.x, ay: from.y, bx: to.x, by: to.y,
    sFrom: track.length * 0.47, sTo: track.length * 0.63, half: 54,
  };
}

// Distance from a point to the shortcut lane + progress along it.
export function locateOnShortcut(track, x, y) {
  const sc = track.shortcut;
  const dx = sc.bx - sc.ax, dy = sc.by - sc.ay;
  const len2 = dx * dx + dy * dy;
  const t = clamp(((x - sc.ax) * dx + (y - sc.ay) * dy) / len2, 0, 1);
  const px = sc.ax + dx * t, py = sc.ay + dy * t;
  return { dist: Math.hypot(x - px, y - py), t, s: sc.sFrom + (sc.sTo - sc.sFrom) * t };
}

function placeScenery(track) {
  const rng = makeRng(20261223);
  const clearOfTrack = (x, y, margin) => {
    for (let i = 0; i < track.samples.length; i += 3) {
      const p = track.samples[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < (track.half + margin) ** 2) return false;
    }
    const sc = locateOnShortcut(track, x, y);
    return sc.dist > track.shortcut.half + margin * 0.7;
  };
  // Pine forest: dense, size-varied, a few candy-coloured festival pines.
  for (let tries = 0; tries < 2600 && track.trees.length < 330; tries++) {
    const x = 60 + rng() * 2380, y = 40 + rng() * 1520;
    if (!clearOfTrack(x, y, 46)) continue;
    track.trees.push({ x, y, r: 26 + rng() * 34, hue: rng(), snow: 0.5 + rng() * 0.5 });
  }
  // Lantern poles hug the outside of corners and the start straight.
  for (let i = 0; i < track.samples.length; i += 15) {
    const p = track.samples[i];
    const side = (i / 15) % 2 === 0 ? 1 : -1;
    track.lamps.push({
      x: p.x + p.nx * side * (track.half + 34),
      y: p.y + p.ny * side * (track.half + 34),
      colour: ['#ffd166', '#ff8fab', '#90e0ef', '#b8f1cc'][(i / 15) % 4 | 0],
    });
  }
  // Bunting banners across the track at five festival points.
  for (const rel of [0.08, 0.32, 0.55, 0.78, 0.93]) {
    const f = (track.startS / track.length + rel) % 1;
    const p = pointAt(track, track.length * f, 0);
    track.banners.push({ x: p.x, y: p.y, nx: p.nx, ny: p.ny, angle: p.angle, f });
  }
  track.landmarks = [
    { kind: 'grandstand', x: 1050, y: 1605 },
    { kind: 'igloo', x: 620, y: 820 },
    { kind: 'snowman', x: 1560, y: 980 },
    { kind: 'tent', x: 420, y: 210 },
    { kind: 'tent', x: 2050, y: 430 },
    { kind: 'lighthouse', x: 2260, y: 1320 },
    { kind: 'cabin', x: 1150, y: 760 },
    { kind: 'arch', x: 0, y: 0 }, // finish arch, positioned from startIndex
  ];
  const start = track.samples[track.startIndex];
  track.landmarks[7].x = start.x; track.landmarks[7].y = start.y;
  track.landmarks[7].nx = start.nx; track.landmarks[7].ny = start.ny;
  track.landmarks[7].angle = start.angle;
  track.startS = start.s;
}
