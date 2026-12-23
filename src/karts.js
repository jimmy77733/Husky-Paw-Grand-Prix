// Kart physics, AI drivers, race progress and lap validation.
// A kart is a point with a nose angle and a velocity vector; grip pulls
// the velocity toward the nose, drifting loosens that grip on purpose.

import { RACERS, PHYSICS, TOTAL_LAPS, clamp, angleWrap } from './config.js';
import { pointAt, locateOnTrack, locateOnShortcut } from './track.js';

export function createKarts(track) {
  const gridSlot = [4, 0, 1, 2, 3, 5, 6, 7]; // player (id 0) starts P5
  return RACERS.map((def, i) => {
    // Starting grid: two columns behind the finish line, player in P5
    // so the first lap is a proper climb through the pack.
    const slot = gridSlot[i];
    const row = Math.floor(slot / 2), col = slot % 2;
    const s = track.startS - 70 - row * 86;
    const p = pointAt(track, s, col === 0 ? -52 : 52);
    return {
      id: i, def, isPlayer: i === 0,
      x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0,
      sampleIndex: p.index, s, lat: col === 0 ? -52 : 52,
      progress: -70 - row * 86, lap: 1, checkpoint: 0,
      position: slot + 1, item: null, itemCooldown: 0,
      boostTimer: 0, spinTimer: 0, shield: false, shieldTimer: 0,
      driftCharge: 0, drifting: false, offTrack: false, onShortcut: false,
      speed: 0, finished: false, finishTime: null, lapStart: 0,
      lastLap: null, bestLap: null, wheelSpin: 0, scarfPhase: i * 1.7,
      aiLane: [-46, 30, -18, 48, -52, 14, 40][i - 1] || 0,
      aiWobble: i * 2.3, aiItemTimer: 3 + i,
      gridS: s, gridLat: col === 0 ? -52 : 52,
    };
  });
}

export function resetKartToGrid(track, kart) {
  const p = pointAt(track, kart.gridS, kart.gridLat);
  Object.assign(kart, {
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, sampleIndex: p.index,
    s: kart.gridS, lat: kart.gridLat, progress: kart.gridS - track.startS,
    lap: 1, checkpoint: 0, item: null, boostTimer: 0, spinTimer: 0,
    shield: false, driftCharge: 0, finished: false, finishTime: null,
    lastLap: null, bestLap: null, lapStart: 0,
  });
  if (kart.progress > 0) kart.progress -= track.length;
}

// Advance one kart. `control` = {steer -1..1, throttle, brake, drift}.
export function stepKart(track, kart, control, dt, events) {
  const speedAlong = kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
  kart.speed = Math.hypot(kart.vx, kart.vy);

  if (kart.spinTimer > 0) {
    // A hit spins you exactly once: one full turn, no steering, then grip.
    kart.spinTimer -= dt;
    kart.angle += dt * Math.PI * 2 / 0.85;
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
  } else {
    const steerAuthority = clamp(Math.abs(speedAlong) / 150, control.throttle > 0 ? 0.3 : 0, 1) *
      (control.drift && Math.abs(control.steer) > 0.1 ? 1.45 : 1);
    kart.angle += control.steer * PHYSICS.steerRate * steerAuthority * dt *
      (speedAlong < -5 ? -1 : 1);
    kart.drifting = !!control.drift && Math.abs(control.steer) > 0.1 && speedAlong > 190;
    if (kart.drifting) {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
      if (kart.isPlayer && Math.random() < dt * 14) events.push({ type: 'driftSpark', kart });
    } else if (kart.driftCharge > 0) {
      // Releasing a held drift pays out as a mini-turbo.
      if (kart.driftCharge > 0.55) {
        kart.boostTimer = Math.max(kart.boostTimer, 0.45 + kart.driftCharge * 0.5);
        events.push({ type: 'driftBoost', kart, charge: kart.driftCharge });
      }
      kart.driftCharge = 0;
    }

    const boosting = kart.boostTimer > 0;
    if (boosting) kart.boostTimer -= dt;
    const top = kart.offTrack && !boosting ? PHYSICS.snowTopSpeed
      : boosting ? PHYSICS.boostSpeed : PHYSICS.topSpeed * (kart.isPlayer ? 1 : kart.def.skill + 0.035);
    if (control.throttle > 0 && speedAlong < top) {
      const push = PHYSICS.accel * (boosting ? 1.5 : 1) * dt;
      kart.vx += Math.cos(kart.angle) * push;
      kart.vy += Math.sin(kart.angle) * push;
    }
    if (control.brake > 0) {
      if (speedAlong > 24) {
        kart.vx -= Math.cos(kart.angle) * PHYSICS.brake * dt;
        kart.vy -= Math.sin(kart.angle) * PHYSICS.brake * dt;
      } else if (speedAlong > -PHYSICS.reverseMax) {
        kart.vx -= Math.cos(kart.angle) * PHYSICS.accel * 0.55 * dt;
        kart.vy -= Math.sin(kart.angle) * PHYSICS.accel * 0.55 * dt;
      }
    }
    // Grip: bleed the sideways velocity component. Drift keeps the slide.
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    const fwd = kart.vx * fx + kart.vy * fy;
    let latX = kart.vx - fx * fwd, latY = kart.vy - fy * fwd;
    const grip = kart.drifting ? PHYSICS.driftGrip : PHYSICS.grip;
    const keep = Math.exp(-grip * dt);
    latX *= keep; latY *= keep;
    kart.vx = fx * fwd + latX;
    kart.vy = fy * fwd + latY;
    // Rolling drag, much heavier in deep snow off the racing surface.
    const drag = kart.offTrack && !boosting ? PHYSICS.snowDrag : 0.32;
    const damp = Math.exp(-drag * dt);
    kart.vx *= damp; kart.vy *= damp;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = clamp(kart.x, 40, 2460);
  kart.y = clamp(kart.y, 40, 1560);
  kart.wheelSpin += kart.speed * dt * 0.09;
  kart.scarfPhase += dt * (4 + kart.speed * 0.03);
  if (kart.itemCooldown > 0) kart.itemCooldown -= dt;
  if (kart.shieldTimer > 0) { kart.shieldTimer -= dt; if (kart.shieldTimer <= 0) kart.shield = false; }

  updateProgress(track, kart, events);
}

// Where is the kart in race terms? Progress is unwrapped arc distance
// from the start line; checkpoints stop wrong-way lap farming.
function updateProgress(track, kart, events) {
  const loc = locateOnTrack(track, kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = loc.index;
  const sc = locateOnShortcut(track, kart.x, kart.y);
  const onRoad = Math.abs(loc.lat) <= track.half + 6;
  const onIce = sc.dist <= track.shortcut.half && !onRoad;
  kart.onShortcut = onIce;
  kart.offTrack = !onRoad && !onIce;

  // Choose the s that best continues the kart's previous progress, so
  // crossing start/finish unwraps into the next lap instead of jumping.
  let s = onIce ? sc.s : loc.s;
  let rel = s - track.startS;
  const lapBase = Math.floor(kart.progress / track.length) * track.length;
  let candidate = lapBase + ((rel % track.length) + track.length) % track.length;
  if (candidate - kart.progress > track.length * 0.55) candidate -= track.length;
  if (candidate - kart.progress < -track.length * 0.55) candidate += track.length;
  // Never let progress teleport: a kart moves at most ~14px per frame.
  const maxStep = 26;
  kart.progress += clamp(candidate - kart.progress, -maxStep, maxStep);
  kart.s = s; kart.lat = loc.lat;

  const lapFloat = kart.progress / track.length;
  const sector = Math.floor(((lapFloat % 1) + 1) % 1 * 4);
  if (sector === (kart.checkpoint + 1) % 4) kart.checkpoint = sector;

  const newLap = Math.floor(lapFloat) + 1;
  if (newLap > kart.lap && kart.checkpoint >= 2 && !kart.finished) {
    kart.lap = newLap;
    kart.checkpoint = 0;
    events.push({ type: 'lap', kart, lap: newLap });
  }
  if (kart.progress >= TOTAL_LAPS * track.length && !kart.finished) {
    kart.finished = true;
    events.push({ type: 'finish', kart });
  }
}

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => { k.position = i + 1; });
  return sorted;
}

// AI: chase a point ahead on the centreline in a personal lane, brake
// for curvature, dodge ice patches, and use items like a racer would.
export function aiControl(track, kart, race, dt) {
  const lookAhead = kart.offTrack ? 95 : 130 + kart.speed * 0.42;
  const wobble = Math.sin(race.time * 0.7 + kart.aiWobble) * 16;
  let lane = kart.offTrack ? 0 : kart.aiLane + wobble;
  for (const patch of race.patches) {
    const d = Math.hypot(patch.x - kart.x, patch.y - kart.y);
    if (d < 150) lane += (patch.lat > lane ? -52 : 52);
  }
  const target = pointAt(track, kart.s + lookAhead, clamp(lane, -78, 78));
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleWrap(want - kart.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  // Curvature ahead: sample the road angle a little further on.
  const ahead = pointAt(track, kart.s + lookAhead + 150, 0);
  const bend = Math.abs(angleWrap(ahead.angle - target.angle));
  const cornerSpeed = clamp(470 - bend * 330, 175, 470);
  // Gentle rubber-banding keeps the pack honest but beatable.
  const player = race.karts[0];
  const gap = kart.progress - player.progress;
  const band = clamp(-gap / 2600, -0.045, 0.055);
  const throttle = kart.speed < cornerSpeed * (1 + band) || kart.speed < 60 ? 1 : 0;
  const brake = kart.speed > cornerSpeed * 1.18 ? 1 : 0;
  const drift = Math.abs(diff) > 0.62 && kart.speed > 300;
  return { steer, throttle, brake, drift };
}

export function kartCollisions(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 52) {
        const push = (52 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
          b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
          if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 90) {
            events.push({ type: 'bump', kart: a.isPlayer ? a : b });
          }
        }
      }
    }
  }
}
