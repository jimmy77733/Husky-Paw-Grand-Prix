// Husky Paw Grand Prix — shared tuning, racers and items.
// Every name, colour and number here is original to this game.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const TRACK_HALF_WIDTH = 118;

// Eight husky drivers. Fur markings stay grey/white/blue-eyed like a husky;
// kart, scarf and goggles carry each racer's identity colour.
export const RACERS = [
  { name: 'YOU · Mochi', short: 'Mochi', kart: '#ff4d6d', dark: '#c9184a', scarf: '#ffd166', goggle: '#118ab2', fur: '#5b6b7f', skill: 1.0 },
  { name: 'Blizzard', short: 'Blizzard', kart: '#118ab2', dark: '#0b5f7a', scarf: '#ff8fab', goggle: '#ffd166', fur: '#46586e', skill: 0.985 },
  { name: 'Pepper', short: 'Pepper', kart: '#06d6a0', dark: '#04936e', scarf: '#ef476f', goggle: '#073b4c', fur: '#6b7a8d', skill: 0.975 },
  { name: 'Sunny', short: 'Sunny', kart: '#ffb703', dark: '#d98e00', scarf: '#118ab2', goggle: '#ef476f', fur: '#7d8aa0', skill: 0.965 },
  { name: 'Violet', short: 'Violet', kart: '#8338ec', dark: '#5f27b8', scarf: '#06d6a0', goggle: '#ffd166', fur: '#525f73', skill: 0.955 },
  { name: 'Coral', short: 'Coral', kart: '#fb5607', dark: '#c24304', scarf: '#3a86ff', goggle: '#ffffff', fur: '#68798e', skill: 0.945 },
  { name: 'Minty', short: 'Minty', kart: '#2ec4b6', dark: '#1c8a80', scarf: '#ffbe0b', goggle: '#8338ec', fur: '#5f7186', skill: 0.935 },
  { name: 'Biscuit', short: 'Biscuit', kart: '#3a86ff', dark: '#245fb8', scarf: '#fb5607', goggle: '#06d6a0', fur: '#75859b', skill: 0.925 },
];

// Items are picked up from paw crates. `behind` items help racers who are
// losing, so a bad start can still become a comeback.
export const ITEMS = {
  turbo:  { label: 'Turbo Paw',   icon: '🐾', colour: '#ff8500', blurb: 'Boost!' },
  snow:   { label: 'Snowball',    icon: '❄',  colour: '#48cae4', blurb: 'Throw ahead — one spin' },
  bubble: { label: 'Bubble Shield', icon: '🫧', colour: '#90e0ef', blurb: 'Blocks one hit' },
  ice:    { label: 'Ice Patch',   icon: '🧊', colour: '#a9d6e5', blurb: 'Drop a slippery trap' },
};

export function pickItemForPosition(position, rng) {
  // position 1..8. Leaders mostly get defence/traps, tail-enders get speed.
  const r = rng();
  if (position <= 2) return r < 0.4 ? 'ice' : r < 0.75 ? 'bubble' : 'snow';
  if (position <= 5) return r < 0.3 ? 'turbo' : r < 0.6 ? 'snow' : r < 0.85 ? 'bubble' : 'ice';
  return r < 0.55 ? 'turbo' : r < 0.85 ? 'snow' : 'bubble';
}

export const PHYSICS = {
  accel: 340,          // px/s^2 on the racing surface
  brake: 460,
  reverseMax: 130,
  topSpeed: 455,       // px/s, before boost
  boostSpeed: 640,
  steerRate: 2.55,     // rad/s at full lock, scaled by speed
  grip: 7.5,           // how fast velocity aligns with the nose
  driftGrip: 2.1,      // lower grip while drifting = the kart slides
  snowDrag: 1.9,       // extra drag off-track in deep snow
  snowTopSpeed: 235,
};

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

// Small deterministic RNG so decorations and shot staging are stable.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
