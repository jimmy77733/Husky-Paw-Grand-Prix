// Paw crates, the four items, snowball projectiles and ice patches.
// A hit spins a kart exactly once; a bubble shield eats one hit whole.

import { ITEMS, pickItemForPosition } from './config.js';

export function resetItems(track) {
  for (const crate of track.crates) crate.taken = 0;
  return { projectiles: [], patches: [] };
}

export function stepItems(track, race, dt, events, rng) {
  for (const crate of track.crates) {
    if (crate.taken > 0) { crate.taken -= dt; continue; }
    for (const kart of race.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 46) {
        kart.item = pickItemForPosition(kart.position, rng);
        crate.taken = 6;
        events.push({ type: 'pickup', kart, crate, item: kart.item });
        break;
      }
    }
  }
  // Boost pads: a chevron shove along the kart's nose.
  for (const pad of track.pads) {
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.boostTimer < 0.25) {
        kart.boostTimer = Math.max(kart.boostTimer, 0.85);
        events.push({ type: 'padBoost', kart, pad });
      }
    }
  }
  stepProjectiles(race, dt, events);
  stepPatches(race, dt, events);
}

export function useItem(race, kart, events) {
  if (!kart.item || kart.spinTimer > 0 || kart.finished) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.5);
    events.push({ type: 'itemBoost', kart });
  } else if (item === 'bubble') {
    kart.shield = true; kart.shieldTimer = 14;
    events.push({ type: 'itemShield', kart });
  } else if (item === 'snow') {
    race.projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 44,
      y: kart.y + Math.sin(kart.angle) * 44,
      vx: kart.vx + Math.cos(kart.angle) * 560,
      vy: kart.vy + Math.sin(kart.angle) * 560,
      owner: kart.id, life: 2.6, spin: 0,
    });
    events.push({ type: 'itemThrow', kart });
  } else if (item === 'ice') {
    race.patches.push({
      x: kart.x - Math.cos(kart.angle) * 52,
      y: kart.y - Math.sin(kart.angle) * 52,
      lat: kart.lat, owner: kart.id, life: 22, armDelay: 0.7,
    });
    events.push({ type: 'itemDrop', kart });
  }
  return true;
}

function hitKart(race, kart, source, events) {
  if (kart.finished || kart.spinTimer > 0) return;
  if (kart.shield) {
    kart.shield = false; kart.shieldTimer = 0;
    events.push({ type: 'shieldBlock', kart, source });
    return;
  }
  kart.spinTimer = 0.85;
  kart.boostTimer = 0;
  kart.driftCharge = 0;
  events.push({ type: 'spinHit', kart, source });
}

function stepProjectiles(race, dt, events) {
  for (const p of race.projectiles) {
    p.life -= dt; p.spin += dt * 14;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) continue;
    for (const kart of race.karts) {
      if (kart.id === p.owner) continue;
      if (Math.hypot(kart.x - p.x, kart.y - p.y) < 42) {
        hitKart(race, kart, 'snowball', events);
        p.life = 0;
        events.push({ type: 'snowBurst', x: p.x, y: p.y });
        break;
      }
    }
  }
  race.projectiles = race.projectiles.filter((p) => p.life > 0);
}

function stepPatches(race, dt, events) {
  for (const patch of race.patches) {
    patch.life -= dt;
    if (patch.armDelay > 0) { patch.armDelay -= dt; continue; }
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - patch.x, kart.y - patch.y) < 40) {
        hitKart(race, kart, 'ice patch', events);
        patch.life = 0;
        events.push({ type: 'snowBurst', x: patch.x, y: patch.y });
        break;
      }
    }
  }
  race.patches = race.patches.filter((p) => p.life > 0);
}

export function itemLabel(key) {
  return key ? ITEMS[key].label : '—';
}
