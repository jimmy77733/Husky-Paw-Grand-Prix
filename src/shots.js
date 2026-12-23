// Deterministic screenshot staging (?shot=cover|grid|items|finish).
// Each shot is a real gameplay state — karts placed on the circuit with
// real progress, items and particles — frozen for the camera.

import { pointAt } from './track.js';
import { burst } from './render.js';
import { rankKarts, resetKartToGrid } from './karts.js';

function placeKart(game, kart, fraction, lat, lap) {
  const { track } = game;
  const s = track.length * fraction;
  const p = pointAt(track, s, lat);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.sampleIndex = p.index; kart.s = s; kart.lat = lat;
  const rel = ((s - track.startS) % track.length + track.length) % track.length;
  kart.progress = (lap - 1) * track.length + rel;
  kart.lap = lap;
  kart.vx = Math.cos(p.angle) * 380;
  kart.vy = Math.sin(p.angle) * 380;
  kart.speed = 380;
}

export function applyShot(game, name) {
  const { race, track } = game;
  const player = race.karts[0];
  game.frozen = true;
  game.time = 12.4;

  if (name === 'grid') {
    game.state = 'countdown';
    game.countdown = 2.2;
    for (const kart of race.karts) resetKartToGrid(track, kart);
    race.time = 0;
    game.cam.x = track.samples[track.startIndex].x - 150;
    game.cam.y = track.samples[track.startIndex].y - 46;
    game.cam.zoom = 0.9;
  } else if (name === 'items') {
    game.state = 'race';
    race.time = 12.6;
    // At the second paw-crate row by the lake: snowball away, rival spinning.
    placeKart(game, player, 0.5, -34, 1);
    placeKart(game, race.karts[1], 0.518, 26, 1);
    placeKart(game, race.karts[2], 0.484, 52, 1);
    placeKart(game, race.karts[3], 0.47, -58, 1);
    placeKart(game, race.karts[4], 0.532, -52, 1);
    placeKart(game, race.karts[5], 0.456, 18, 1);
    placeKart(game, race.karts[6], 0.442, -20, 1);
    placeKart(game, race.karts[7], 0.428, 44, 1);
    race.karts[1].spinTimer = 0.6;
    race.karts[1].angle += 2.2;
    player.item = 'bubble';
    race.projectiles.push({
      x: (player.x + race.karts[1].x) / 2, y: (player.y + race.karts[1].y) / 2 - 18,
      vx: 0, vy: 0, owner: 0, life: 2, spin: 1.2,
    });
    burst(race.particles, race.karts[1].x, race.karts[1].y,
      ['#ffffff', '#caf0f8', '#48cae4'], 42, 240, 0.8, 11);
    burst(race.particles, player.x, player.y, ['#ffd166', '#ff8fab'], 18, 160, 0.7, 9);
    game.message = 'SNOWBALL HIT! ❄';
    game.messageColour = '#90e0ef';
    game.messageUntil = game.time + 3;
    game.cam.x = player.x + 70; game.cam.y = player.y - 10; game.cam.zoom = 1.0;
  } else if (name === 'finish') {
    game.state = 'finish';
    race.time = 54.6;
    placeKart(game, player, 0.995, -30, 3);
    const order = [0, 1, 3, 2, 4, 6, 5, 7];
    order.forEach((id, i) => {
      const kart = race.karts[id];
      kart.finished = true;
      kart.finishTime = 54.6 + i * 1.4;
      kart.progress = 3 * track.length - i * 160;
      if (id !== 0) placeKart(game, kart, 0.99 - i * 0.006, -60 + (i % 4) * 40, 3);
      kart.finished = true;
      kart.finishTime = 54.6 + i * 1.4;
      kart.progress = 3 * track.length - i * 160;
    });
    player.bestLap = 17.4; player.lastLap = 18.1; player.lap = 3;
    const arch = track.samples[track.startIndex];
    for (let i = 0; i < 5; i++) {
      burst(race.particles, arch.x - 260 + i * 130, arch.y - 130,
        ['#ffd166', '#ef476f', '#06d6a0', '#48cae4', '#ff8fab'], 36, 260, 1.6, 12, 300);
    }
    game.cam.x = arch.x; game.cam.y = arch.y - 40; game.cam.zoom = 0.92;
  } else { // cover: mid-race, lap 2, pack around the player, crates ahead
    game.state = 'race';
    race.time = 36.8;
    placeKart(game, player, 0.925, -26, 2);
    placeKart(game, race.karts[1], 0.948, 38, 2);
    placeKart(game, race.karts[2], 0.938, -64, 2);
    placeKart(game, race.karts[3], 0.906, 48, 2);
    placeKart(game, race.karts[4], 0.89, -44, 2);
    placeKart(game, race.karts[5], 0.958, -18, 2);
    placeKart(game, race.karts[6], 0.874, 22, 2);
    placeKart(game, race.karts[7], 0.858, -58, 2);
    player.item = 'turbo';
    player.boostTimer = 1.1;
    player.bestLap = 18.2; player.lastLap = 18.2; player.lapStart = 18.6;
    player.driftCharge = 0.85; player.drifting = true;
    burst(race.particles, player.x - 44, player.y + 18,
      ['#ffd166', '#ff8500', '#ffffff'], 30, 200, 0.6, 10);
    burst(race.particles, race.karts[3].x - 40, race.karts[3].y + 14,
      ['#ffffff', '#caf0f8'], 16, 150, 0.6, 9);
    game.message = 'LAP 2 — TURBO PAW! 🐾';
    game.messageColour = '#ffd166';
    game.messageUntil = game.time + 3;
    game.cam.x = player.x + 30; game.cam.y = player.y - 70; game.cam.zoom = 0.98;
  }
  game.standings = rankKarts(race.karts);
}
