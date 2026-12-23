// Husky Paw Grand Prix — state machine, race loop and event feedback.
// Title -> countdown on the grid -> 3 laps vs 7 husky rivals -> podium.

import { VIEW_W, VIEW_H, TOTAL_LAPS, ITEMS, clamp, angleWrap, makeRng } from './config.js';
import { buildTrack } from './track.js';
import { createKarts, resetKartToGrid, stepKart, aiControl, kartCollisions, rankKarts } from './karts.js';
import { resetItems, stepItems, useItem } from './items.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, burst, stepParticles } from './render.js';
import { drawHud, drawTitle, drawPause, drawFinish } from './hud.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const track = buildTrack();
const game = {
  track,
  race: { karts: createKarts(track), projectiles: [], patches: [], particles: [], time: 0 },
  state: 'title', time: 0, countdown: 0, lastCountStage: 9,
  cam: { x: track.samples[track.startIndex].x, y: track.samples[track.startIndex].y, zoom: 0.92, shakeX: 0, shakeY: 0 },
  message: '', messageColour: '#ffd166', messageUntil: 0,
  buttons: [], standings: [], frozen: false, finishDelay: 0,
  audio: createAudio(), rng: makeRng((Math.random() * 1e9) | 0),
  suppressMouseDrive: false,
};
game.standings = rankKarts(game.race.karts);

game.input = createInput(canvas, {
  onKey: (key) => {
    game.audio.unlock();
    if (key === 'm') { game.audio.toggleMute(); announce(game.audio.muted ? 'Sound off' : 'Sound on'); }
    if ((key === 'p' || key === 'escape')) {
      if (game.state === 'race' || game.state === 'countdown') game.state = 'pause';
      else if (game.state === 'pause') game.state = game.countdown > 0 ? 'countdown' : 'race';
    }
    if (key === 'r' && (game.state === 'race' || game.state === 'pause' || game.state === 'finish')) startRace();
    if (key === 'enter' && game.state === 'title') startRace();
  },
  onPointerDown: (x, y) => {
    game.audio.unlock();
    const hit = game.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    game.suppressMouseDrive = !!hit;
    if (hit) pressButton(hit.id);
  },
});

function announce(text) { if (statusEl) statusEl.textContent = text; }

function pressButton(id) {
  game.audio.click();
  if (id === 'start' || id === 'restart') startRace();
  else if (id === 'resume') game.state = game.countdown > 0 ? 'countdown' : 'race';
  else if (id === 'title') { resetRace(); game.state = 'title'; }
  else if (id === 'useItem' && game.state === 'race') {
    const events = [];
    if (useItem(game.race, game.race.karts[0], events)) handleEvents(events);
  }
}

function resetRace() {
  for (const kart of game.race.karts) resetKartToGrid(track, kart);
  const fresh = resetItems(track);
  game.race.projectiles = fresh.projectiles;
  game.race.patches = fresh.patches;
  game.race.particles = [];
  game.race.time = 0;
  game.standings = rankKarts(game.race.karts);
}

function startRace() {
  resetRace();
  game.state = 'countdown';
  game.countdown = 3.6;
  game.lastCountStage = 9;
  game.message = '';
  announce('Race starting. Three laps, eight husky drivers.');
}

function showMessage(text, colour = '#ffd166', seconds = 2.2) {
  game.message = text;
  game.messageColour = colour;
  game.messageUntil = game.time + seconds;
}

function handleEvents(events) {
  const player = game.race.karts[0];
  for (const e of events) {
    if (e.type === 'pickup') {
      burst(game.race.particles, e.crate.x, e.crate.y, ['#ffd166', '#fff3d6', '#ff8fab'], 22, 190, 0.7, 10);
      if (e.kart.isPlayer) {
        game.audio.pickup();
        showMessage(`${ITEMS[e.item].icon} ${ITEMS[e.item].label}!`, '#ffd166', 1.5);
      }
    } else if (e.type === 'itemBoost' || e.type === 'padBoost' || e.type === 'driftBoost') {
      burst(game.race.particles, e.kart.x, e.kart.y, ['#ff8500', '#ffd166', '#ffffff'], 20, 220, 0.55, 10);
      if (e.kart.isPlayer) {
        game.audio.boost();
        if (e.type === 'driftBoost') showMessage('DRIFT BOOST! 🐾', '#ff8500', 1.2);
      }
    } else if (e.type === 'itemThrow') {
      if (e.kart.isPlayer) game.audio.throwSnow();
    } else if (e.type === 'itemShield') {
      if (e.kart.isPlayer) { game.audio.shieldPop(); showMessage('🫧 Bubble Shield up!', '#90e0ef', 1.4); }
    } else if (e.type === 'itemDrop') {
      if (e.kart.isPlayer) showMessage('🧊 Ice Patch dropped!', '#a9d6e5', 1.3);
    } else if (e.type === 'spinHit') {
      burst(game.race.particles, e.kart.x, e.kart.y, ['#ffffff', '#caf0f8', '#ffd166'], 30, 240, 0.8, 11);
      if (e.kart.isPlayer) {
        game.audio.spinHit();
        game.cam.shakeX = 10; game.cam.shakeY = -7;
        showMessage(`💫 Spun by ${e.source}!`, '#ff8fab', 1.8);
      } else if (e.source === 'snowball') {
        showMessage(`❄ ${e.kart.def.short} spins!`, '#90e0ef', 1.6);
        game.audio.spinHit();
      }
    } else if (e.type === 'shieldBlock') {
      burst(game.race.particles, e.kart.x, e.kart.y, ['#90e0ef', '#ffffff'], 26, 210, 0.7, 10);
      if (e.kart.isPlayer) { game.audio.shieldPop(); showMessage('🫧 Shield blocked it!', '#90e0ef', 1.6); }
    } else if (e.type === 'snowBurst') {
      burst(game.race.particles, e.x, e.y, ['#ffffff', '#caf0f8'], 24, 220, 0.7, 10);
    } else if (e.type === 'bump') {
      game.audio.bump();
      game.cam.shakeX = 5; game.cam.shakeY = 4;
    } else if (e.type === 'driftSpark') {
      burst(game.race.particles, e.kart.x - Math.cos(e.kart.angle) * 30,
        e.kart.y - Math.sin(e.kart.angle) * 30, ['#ffd166', '#ff8500'], 2, 120, 0.4, 7);
      game.audio.driftSpark();
    } else if (e.type === 'lap') {
      const kart = e.kart;
      const lapTime = game.race.time - kart.lapStart;
      if (kart.lapStart > 0 || e.lap > 2) {
        kart.lastLap = lapTime;
        if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
      }
      kart.lapStart = game.race.time;
      if (kart.isPlayer) {
        if (e.lap === TOTAL_LAPS) { showMessage('🏁 FINAL LAP!', '#ef476f', 2.4); game.audio.lapChime(true); }
        else if (e.lap <= TOTAL_LAPS) { showMessage(`LAP ${e.lap}/${TOTAL_LAPS}`, '#ffd166', 2); game.audio.lapChime(false); }
        announce(`Lap ${Math.min(e.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}, position ${kart.position}`);
      }
    } else if (e.type === 'finish') {
      e.kart.finishTime = game.race.time;
      if (e.kart.isPlayer) {
        game.finishDelay = 1.1;
        showMessage('🏁 FINISH!', '#ffd166', 2.5);
        game.audio.fanfare();
        for (let i = 0; i < 4; i++) {
          burst(game.race.particles, e.kart.x - 150 + i * 100, e.kart.y - 90,
            ['#ffd166', '#ef476f', '#06d6a0', '#48cae4'], 34, 280, 1.5, 12, 320);
        }
      }
    }
  }
  void player;
}

function playerControl() {
  const input = game.input.poll();
  const player = game.race.karts[0];
  let { steer, throttle, brake, drifting } = input;
  // Mouse driving: hold to steer toward the pointer and accelerate.
  if (input.pointer.down && !game.suppressMouseDrive && game.state === 'race') {
    const worldX = game.cam.x + (input.pointer.x - VIEW_W / 2) / game.cam.zoom;
    const worldY = game.cam.y + (input.pointer.y - VIEW_H / 2) / game.cam.zoom;
    const want = Math.atan2(worldY - player.y, worldX - player.x);
    steer = clamp(angleWrap(want - player.angle) * 2.2, -1, 1);
    throttle = 1;
    if (Math.abs(angleWrap(want - player.angle)) > 0.85 && player.speed > 300) drifting = true;
  }
  if (!input.pointer.down) game.suppressMouseDrive = false;
  return { steer, throttle, brake, drift: drifting };
}

function stepRace(dt) {
  const race = game.race;
  const events = [];
  if (game.state === 'countdown') {
    game.countdown -= dt;
    const stage = game.countdown > 2.6 ? 3 : game.countdown > 1.6 ? 2 : game.countdown > 0.6 ? 1 : 0;
    if (stage !== game.lastCountStage) {
      game.lastCountStage = stage;
      game.audio.countBeep(stage === 0);
      if (stage === 0) showMessage('GO! 🐾', '#06d6a0', 1.4);
    }
    if (game.countdown <= 0) {
      game.state = 'race';
      for (const kart of race.karts) kart.lapStart = 0;
    }
    return;
  }
  if (game.state !== 'race') return;
  race.time += dt;

  const input = game.input;
  if (input.consumeItemPress) {
    input.consumeItemPress = false;
    useItem(race, race.karts[0], events);
  }
  // Two physics substeps keep kart-vs-kart bumps stable at low fps.
  const sub = dt / 2;
  for (let step = 0; step < 2; step++) {
    for (const kart of race.karts) {
      const control = kart.isPlayer
        ? playerControl()
        : kart.finished
          ? aiControl(track, kart, race, sub)
          : aiControl(track, kart, race, sub);
      stepKart(track, kart, control, sub, events);
    }
    kartCollisions(race.karts, events);
  }
  // AI item brains: fire when the timer runs out, sooner when behind.
  for (const kart of race.karts) {
    if (kart.isPlayer || !kart.item) continue;
    kart.aiItemTimer -= dt;
    if (kart.aiItemTimer <= 0) {
      useItem(race, kart, events);
      kart.aiItemTimer = 3.5 + game.rng() * 5;
    }
  }
  stepItems(track, race, dt, events, game.rng);
  handleEvents(events);
  game.standings = rankKarts(race.karts);

  // Snow spray + boost trail for the player kart.
  const player = race.karts[0];
  if (player.offTrack && player.speed > 120 && Math.random() < dt * 30) {
    burst(race.particles, player.x, player.y + 14, ['#ffffff', '#dff3ff'], 3, 130, 0.6, 10);
  }
  if (player.boostTimer > 0 && Math.random() < dt * 40) {
    burst(race.particles, player.x - Math.cos(player.angle) * 44,
      player.y - Math.sin(player.angle) * 44, ['#ff8500', '#ffd166'], 2, 90, 0.4, 9);
  }
  // Wrong-way warning: velocity pointing back down the circuit.
  const roadAngle = track.samples[player.sampleIndex].angle;
  const facing = player.vx * Math.cos(roadAngle) + player.vy * Math.sin(roadAngle);
  if (player.speed > 170 && facing < -120 && game.time > (game.wrongWayUntil || 0)) {
    game.wrongWayUntil = game.time + 2.4;
    showMessage('⚠ WRONG WAY!', '#ef476f', 1.6);
  }
  if (game.finishDelay > 0) {
    game.finishDelay -= dt;
    if (game.finishDelay <= 0) {
      game.state = 'finish';
      announce(`Finished ${player.position} of ${race.karts.length}`);
    }
  }
  game.audio.engine(clamp(player.speed / 640, 0, 1), true);
}

function updateCamera(dt) {
  const player = game.race.karts[0];
  let targetX, targetY, targetZoom;
  if (game.state === 'title') {
    const start = track.samples[track.startIndex];
    targetX = start.x - 180 + Math.sin(game.time * 0.16) * 190;
    targetY = start.y - 120 + Math.cos(game.time * 0.13) * 70;
    targetZoom = 0.86;
  } else if (game.frozen) {
    return;
  } else {
    targetX = player.x + player.vx * 0.34;
    targetY = player.y + player.vy * 0.34;
    targetZoom = 1.02 - clamp(player.speed / 640, 0, 1) * 0.13;
  }
  const ease = 1 - Math.exp(-4.2 * dt);
  game.cam.x += (targetX - game.cam.x) * ease;
  game.cam.y += (targetY - game.cam.y) * ease;
  game.cam.zoom += (targetZoom - game.cam.zoom) * ease;
  game.cam.shakeX *= Math.exp(-9 * dt);
  game.cam.shakeY *= Math.exp(-9 * dt);
}

// Canvas fits the window while the game world stays 1280x720 logical px.
// Backing store scales with devicePixelRatio (capped) for crisp lines;
// pointer maths in input.js uses the CSS rect, so 150% display scaling
// and window resizing both keep clicks exactly under the cursor.
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  canvas.width = Math.round(VIEW_W * scale * dpr);
  canvas.height = Math.round(VIEW_H * scale * dpr);
}
window.addEventListener('resize', resize);
resize();

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) applyShot(game, shotName);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!game.frozen) {
    game.time += dt;
    stepRace(dt);
    game.race.particles = stepParticles(game.race.particles, dt);
    updateCamera(dt);
    if (game.state !== 'race') game.audio.engine(0, false);
  } else {
    game.time += dt * 0.25; // gentle snow/bob life inside a frozen shot
  }
  const sx = canvas.width / VIEW_W, sy = canvas.height / VIEW_H;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  ctx.fillStyle = '#b7e2fb';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawWorld(ctx, game);
  if (game.state === 'title') drawTitle(game, ctx);
  else if (game.state === 'pause') { drawHud(game, ctx); drawPause(game, ctx); }
  else if (game.state === 'finish') drawFinish(game, ctx);
  else drawHud(game, ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
