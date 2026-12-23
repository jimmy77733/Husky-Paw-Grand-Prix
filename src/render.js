// All canvas drawing: snowfield, circuit, landmarks, husky karts,
// particles. Layered back-to-front — ground, road, scenery, karts,
// banners overhead, then falling snow — so the track always reads first.

import { VIEW_W, VIEW_H, makeRng, clamp } from './config.js';
import { pointAt } from './track.js';

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function outlinedText(ctx, text, x, y, size, fill = '#fff8ec', align = 'center', weight = 900) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(24,38,63,0.92)';
  ctx.lineWidth = Math.max(2.5, size / 9);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// ---- particles -------------------------------------------------------
export function burst(particles, x, y, colours, count, speed, life, size, gravity = 0) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - gravity * 0.4,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      colour: colours[(Math.random() * colours.length) | 0],
      gravity, shape: Math.random() < 0.3 ? 'rect' : 'dot',
      rot: Math.random() * 6.28,
    });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}

export function stepParticles(particles, dt) {
  for (const p of particles) {
    p.life -= dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-0.7 * dt);
    p.rot += dt * 6;
  }
  return particles.filter((p) => p.life > 0);
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.fillStyle = p.colour;
    if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }
}

// ---- ground & road ---------------------------------------------------
const speckles = (() => {
  const rng = makeRng(777);
  return Array.from({ length: 700 }, () => ({
    x: rng() * 2500, y: rng() * 1600, r: 2 + rng() * 9, a: 0.05 + rng() * 0.13,
  }));
})();

function tracePath(ctx, samples, lat = 0) {
  ctx.beginPath();
  samples.forEach((p, i) => {
    const x = p.x + p.nx * lat, y = p.y + p.ny * lat;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function drawGround(ctx, track, cam) {
  const grad = ctx.createLinearGradient(cam.x - 900, cam.y - 600, cam.x + 900, cam.y + 700);
  grad.addColorStop(0, '#dff3ff');
  grad.addColorStop(0.55, '#cdeafd');
  grad.addColorStop(1, '#b7e2fb');
  ctx.fillStyle = grad;
  ctx.fillRect(cam.x - VIEW_W, cam.y - VIEW_H, VIEW_W * 2, VIEW_H * 2);
  // Soft coloured snow drifts so no patch of ground is flat.
  for (const s of speckles) {
    if (Math.abs(s.x - cam.x) > 950 || Math.abs(s.y - cam.y) > 620) continue;
    ctx.fillStyle = `rgba(255,255,255,${s.a + 0.25})`;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 3.2, s.r * 1.5, 0.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = `rgba(120,180,230,${s.a})`;
    ctx.beginPath(); ctx.ellipse(s.x + s.r, s.y + s.r * 0.8, s.r * 2.4, s.r, 0.4, 0, 6.29); ctx.fill();
  }
  // Frozen lake under the shortcut.
  const lake = track.lake;
  ctx.save();
  ctx.translate(lake.x, lake.y); ctx.rotate(-0.18);
  const lg = ctx.createRadialGradient(-60, -40, 40, 0, 0, lake.rx);
  lg.addColorStop(0, '#b8f1ff'); lg.addColorStop(0.7, '#7fd4f7'); lg.addColorStop(1, '#4fb3e8');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.ellipse(0, 0, lake.rx, lake.ry, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.5;
  const rng = makeRng(42);
  for (let i = 0; i < 16; i++) {
    let x = (rng() - 0.5) * lake.rx * 1.5, y = (rng() - 0.5) * lake.ry * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (rng() - 0.5) * 90; y += (rng() - 0.5) * 46; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoad(ctx, track) {
  const half = track.half;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Drop shadow, then red/white kerbs, then asphalt.
  tracePath(ctx, track.samples);
  ctx.strokeStyle = 'rgba(70,120,175,0.35)';
  ctx.lineWidth = half * 2 + 34;
  ctx.save(); ctx.translate(0, 14); ctx.stroke(); ctx.restore();
  tracePath(ctx, track.samples);
  ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = half * 2 + 26; ctx.stroke();
  tracePath(ctx, track.samples);
  ctx.strokeStyle = '#e63946'; ctx.lineWidth = half * 2 + 26;
  ctx.setLineDash([52, 52]); ctx.stroke(); ctx.setLineDash([]);
  tracePath(ctx, track.samples);
  const roadGrad = ctx.createLinearGradient(0, 0, 2500, 1600);
  roadGrad.addColorStop(0, '#3d4f73'); roadGrad.addColorStop(0.5, '#33415c'); roadGrad.addColorStop(1, '#2b3a57');
  ctx.strokeStyle = roadGrad; ctx.lineWidth = half * 2; ctx.stroke();
  // Polished racing line + centre dashes + edge lines.
  tracePath(ctx, track.samples);
  ctx.strokeStyle = 'rgba(160,195,240,0.16)'; ctx.lineWidth = half * 1.35; ctx.stroke();
  tracePath(ctx, track.samples);
  ctx.strokeStyle = 'rgba(255,241,205,0.8)'; ctx.lineWidth = 6;
  ctx.setLineDash([34, 42]); ctx.stroke(); ctx.setLineDash([]);
  for (const side of [-1, 1]) {
    tracePath(ctx, track.samples, side * (half - 7));
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5; ctx.stroke();
  }
  drawShortcut(ctx, track);
  drawFinishLine(ctx, track);
  drawBoostPads(ctx, track);
}

function drawShortcut(ctx, track) {
  const sc = track.shortcut;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = sc.half * 2 + 16; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by);
  const g = ctx.createLinearGradient(sc.ax, sc.ay, sc.bx, sc.by);
  g.addColorStop(0, '#a5e8ff'); g.addColorStop(1, '#5fc7f2');
  ctx.strokeStyle = g; ctx.lineWidth = sc.half * 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
  ctx.setLineDash([22, 30]); ctx.stroke(); ctx.setLineDash([]);
  // Paw signs at both ends: the only hint this lane exists.
  for (const [x, y] of [[sc.ax, sc.ay], [sc.bx, sc.by]]) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(-4, 0, 8, 34);
    ctx.fillStyle = '#fff3d6'; roundedRect(ctx, -30, -38, 60, 42, 10); ctx.fill();
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3; ctx.stroke();
    drawPaw(ctx, 0, -17, 15, '#e63946');
    ctx.restore();
  }
}

export function drawPaw(ctx, x, y, r, colour) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = colour;
  ctx.beginPath(); ctx.ellipse(0, r * 0.32, r * 0.72, r * 0.55, 0, 0, 6.29); ctx.fill();
  for (const [dx, dy, s] of [[-0.85, -0.35, 0.34], [-0.32, -0.72, 0.38], [0.32, -0.72, 0.38], [0.85, -0.35, 0.34]]) {
    ctx.beginPath(); ctx.ellipse(dx * r, dy * r, s * r, s * r * 1.25, dx * 0.5, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawFinishLine(ctx, track) {
  const p = track.samples[track.startIndex];
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  const rows = 3, cols = 12, cell = (track.half * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14213d' : '#fff8ec';
      ctx.fillRect(-cell * 1.5 + r * cell, -track.half + c * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawBoostPads(ctx, track, time = 0) {
  for (const pad of track.pads) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6 + pad.s) * 0.25;
    ctx.fillStyle = `rgba(255,133,0,${0.85 * pulse})`;
    roundedRect(ctx, -46, -40, 92, 80, 14); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#fff8ec';
    for (const off of [-24, 2, 28]) {
      ctx.beginPath();
      ctx.moveTo(off - 12, -24); ctx.lineTo(off + 14, 0); ctx.lineTo(off - 12, 24);
      ctx.lineTo(off - 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

// ---- scenery ---------------------------------------------------------
function drawPine(ctx, tree) {
  const { x, y, r } = tree;
  ctx.fillStyle = 'rgba(80,130,185,0.3)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.55, r * 0.95, r * 0.4, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a4a2b';
  ctx.fillRect(x - r * 0.09, y + r * 0.25, r * 0.18, r * 0.5);
  const greens = ['#0f7a5c', '#12936e', '#0b6e4f', '#17a398'];
  const base = tree.hue > 0.93 ? '#e56b9f' : greens[(tree.hue * 4) | 0];
  for (let layer = 0; layer < 3; layer++) {
    const w = r * (1.05 - layer * 0.27), top = y - r * (0.15 + layer * 0.55);
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(x - w, top + r * 0.62);
    ctx.quadraticCurveTo(x - w * 0.4, top + r * 0.3, x, top - r * 0.42);
    ctx.quadraticCurveTo(x + w * 0.4, top + r * 0.3, x + w, top + r * 0.62);
    ctx.quadraticCurveTo(x, top + r * 0.82, x - w, top + r * 0.62);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.55 * tree.snow})`;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.55, top + r * 0.28);
    ctx.quadraticCurveTo(x, top - r * 0.42, x + w * 0.55, top + r * 0.28);
    ctx.quadraticCurveTo(x, top + r * 0.05, x - w * 0.55, top + r * 0.28);
    ctx.fill();
  }
  if (tree.hue > 0.86) { // festival baubles on the lucky pines
    const cols = ['#ffd166', '#ef476f', '#48cae4', '#ff8fab'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i % 4];
      ctx.beginPath();
      ctx.arc(x + Math.sin(i * 2.4 + tree.hue * 9) * r * 0.5, y - r * 0.5 + i * r * 0.22, 4.5, 0, 6.29);
      ctx.fill();
    }
  }
}

function drawLamp(ctx, lamp, time) {
  ctx.strokeStyle = '#33506e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y + 26); ctx.lineTo(lamp.x, lamp.y - 30); ctx.stroke();
  const glow = ctx.createRadialGradient(lamp.x, lamp.y - 38, 2, lamp.x, lamp.y - 38, 34);
  glow.addColorStop(0, lamp.colour); glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lamp.x, lamp.y - 38, 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = lamp.colour;
  ctx.beginPath(); ctx.arc(lamp.x, lamp.y - 38, 10 + Math.sin(time * 3 + lamp.x) * 1.2, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 2.5; ctx.stroke();
}

function drawLandmark(ctx, lm, time) {
  ctx.save(); ctx.translate(lm.x, lm.y);
  if (lm.kind === 'grandstand') {
    ctx.fillStyle = '#8a5a33'; roundedRect(ctx, -240, -52, 480, 110, 16); ctx.fill();
    ctx.fillStyle = '#e63946'; roundedRect(ctx, -252, -86, 504, 44, 16); ctx.fill();
    outlinedText(ctx, 'PAW GRAND PRIX', 0, -63, 30, '#fff8ec');
    const rng = makeRng(9);
    const cols = ['#ffd166', '#ff8fab', '#90e0ef', '#b8f1cc', '#fff3d6', '#f4a261'];
    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = ['#f1fa8c', '#a8dadc', '#ffb4a2'][row];
      roundedRect(ctx, -228, -36 + row * 30, 456, 24, 8); ctx.fill();
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = cols[(rng() * cols.length) | 0];
        const bounce = Math.sin(time * 5 + i * 1.3 + row) * 3;
        ctx.beginPath(); ctx.arc(-216 + i * 17, -24 + row * 30 + bounce, 6.5, 0, 6.29); ctx.fill();
      }
    }
  } else if (lm.kind === 'igloo') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 16, 92, 66, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#b8dff5'; ctx.lineWidth = 4;
    for (const r of [70, 48, 27]) {
      ctx.beginPath(); ctx.ellipse(0, 16, r, r * 0.72, 0, Math.PI, 0); ctx.stroke();
    }
    ctx.fillStyle = '#dff3ff'; roundedRect(ctx, -26, -6, 52, 42, 18); ctx.fill();
    ctx.fillStyle = '#33506e'; roundedRect(ctx, -15, 2, 30, 34, 13); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, -56, 7, 0, 6.29); ctx.fill();
  } else if (lm.kind === 'snowman') {
    ctx.fillStyle = 'rgba(80,130,185,0.3)';
    ctx.beginPath(); ctx.ellipse(10, 58, 58, 16, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const [y, r] of [[34, 40], [-12, 30], [-50, 22]]) {
      ctx.beginPath(); ctx.arc(0, y, r, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#c8e6f7'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.fillStyle = '#14213d';
    ctx.beginPath(); ctx.arc(-8, -56, 3.4, 0, 6.29); ctx.arc(8, -56, 3.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fb8500';
    ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(26, -45); ctx.lineTo(0, -42); ctx.fill();
    ctx.strokeStyle = '#e63946'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-18, -34); ctx.quadraticCurveTo(0, -26, 18, -34); ctx.stroke();
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-26, -16); ctx.lineTo(-58, -42); ctx.moveTo(26, -16); ctx.lineTo(58, -42); ctx.stroke();
  } else if (lm.kind === 'tent') {
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(-78, 46); ctx.lineTo(0, -72); ctx.lineTo(78, 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.moveTo(-40, 46); ctx.lineTo(0, -72); ctx.lineTo(40, 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a1f3d';
    ctx.beginPath(); ctx.moveTo(-20, 46); ctx.lineTo(0, -6); ctx.lineTo(20, 46); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -72); ctx.lineTo(0, -98); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(0, -98); ctx.lineTo(34, -88); ctx.lineTo(0, -78); ctx.fill();
  } else if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#fff8ec' : '#e63946';
      const w = 58 - i * 6;
      ctx.fillRect(-w / 2, 60 - (i + 1) * 34, w, 34);
    }
    ctx.fillStyle = '#ffd166'; roundedRect(ctx, -20, -142, 40, 34, 8); ctx.fill();
    ctx.fillStyle = '#14213d';
    ctx.beginPath(); ctx.moveTo(-30, -142); ctx.lineTo(0, -176); ctx.lineTo(30, -142); ctx.fill();
    const beam = ctx.createRadialGradient(0, -125, 4, 0, -125, 90);
    beam.addColorStop(0, 'rgba(255,209,102,0.65)'); beam.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.arc(0, -125, 90, 0, 6.29); ctx.fill();
  } else if (lm.kind === 'cabin') {
    ctx.fillStyle = '#a9713f'; roundedRect(ctx, -86, -26, 172, 96, 10); ctx.fill();
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 3;
    for (let y = -6; y < 66; y += 18) { ctx.beginPath(); ctx.moveTo(-86, y); ctx.lineTo(86, y); ctx.stroke(); }
    ctx.fillStyle = '#6d3b1f';
    ctx.beginPath(); ctx.moveTo(-104, -22); ctx.lineTo(0, -92); ctx.lineTo(104, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-104, -22); ctx.lineTo(0, -92); ctx.lineTo(104, -22);
    ctx.lineTo(76, -22); ctx.lineTo(0, -72); ctx.lineTo(-76, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166'; roundedRect(ctx, -58, 6, 36, 36, 6); ctx.fill();
    roundedRect(ctx, 24, 6, 36, 36, 6); ctx.fill();
    ctx.fillStyle = '#5b3a24'; roundedRect(ctx, -14, 12, 30, 58, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(58 + Math.sin(time * 2 + i * 2) * 6, -88 - i * 22, 9 + i * 4, 0, 6.29); ctx.fill();
    }
  }
  ctx.restore();
}

function drawBanner(ctx, banner, track, time) {
  const half = track.half + 26;
  const ax = banner.x - banner.nx * half, ay = banner.y - banner.ny * half;
  const bx = banner.x + banner.nx * half, by = banner.y + banner.ny * half;
  ctx.strokeStyle = '#33506e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay + 8); ctx.lineTo(ax, ay - 46);
  ctx.moveTo(bx, by + 8); ctx.lineTo(bx, by - 46); ctx.stroke();
  const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#ff8fab', '#8338ec'];
  for (let i = 0; i < 14; i++) {
    const t0 = i / 14, t1 = (i + 1) / 14;
    const sag = (t) => Math.sin(t * Math.PI) * 26;
    const x0 = ax + (bx - ax) * t0, y0 = ay - 46 + (by - ay) * t0 + sag(t0);
    const x1 = ax + (bx - ax) * t1, y1 = ay - 46 + (by - ay) * t1 + sag(t1);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + 24 + Math.sin(time * 4 + i) * 2;
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(mx, my); ctx.closePath(); ctx.fill();
  }
}

function drawFinishArch(ctx, track, time) {
  const lm = track.landmarks[7];
  const half = track.half + 40;
  const ax = lm.x - lm.nx * half, ay = lm.y - lm.ny * half;
  const bx = lm.x + lm.nx * half, by = lm.y + lm.ny * half;
  for (const [x, y, colour] of [[ax, ay, '#e63946'], [bx, by, '#118ab2']]) {
    ctx.fillStyle = colour; roundedRect(ctx, x - 15, y - 96, 30, 104, 10); ctx.fill();
    ctx.fillStyle = '#fff8ec';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 15, y - 78 + i * 24, 30, 11);
    drawPaw(ctx, x, y - 112, 17, colour);
  }
  // Billboard sign: always horizontal so it reads from any approach.
  const mx = (ax + bx) / 2, my = (ay + by) / 2 - 104;
  ctx.save(); ctx.translate(mx, my);
  ctx.fillStyle = '#14213d'; roundedRect(ctx, -190, -34, 380, 62, 18); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.stroke();
  outlinedText(ctx, '🏁 PAW GRAND PRIX 🏁', 0, -3, 34, '#ffd166');
  ctx.restore();
  void time;
}

// ---- crates, patches, projectiles ------------------------------------
function drawCrate(ctx, crate, time) {
  if (crate.taken > 0) return;
  const bob = Math.sin(time * 3.4 + crate.bob) * 5;
  ctx.save(); ctx.translate(crate.x, crate.y + bob);
  ctx.fillStyle = 'rgba(20,33,61,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 26 - bob, 30, 9, 0, 0, 6.29); ctx.fill();
  const g = ctx.createLinearGradient(-28, -28, 28, 28);
  g.addColorStop(0, '#ffe66d'); g.addColorStop(0.5, '#ffb703'); g.addColorStop(1, '#fb8500');
  ctx.fillStyle = g; roundedRect(ctx, -29, -29, 58, 58, 13); ctx.fill();
  ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(146,64,14,0.55)'; ctx.lineWidth = 3;
  roundedRect(ctx, -19, -19, 38, 38, 9); ctx.stroke();
  drawPaw(ctx, 0, 2, 19, '#7a2e0e');
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(-16, -17, 4, 0, 6.29); ctx.arc(18, -8, 3, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawPatch(ctx, patch, time) {
  ctx.save(); ctx.translate(patch.x, patch.y);
  const g = ctx.createRadialGradient(-8, -8, 4, 0, 0, 42);
  g.addColorStop(0, 'rgba(200,245,255,0.95)'); g.addColorStop(1, 'rgba(90,180,235,0.75)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, 42, 30, 0.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-24, 6); ctx.lineTo(-4, -4); ctx.lineTo(14, 8); ctx.lineTo(28, -6); ctx.stroke();
  outlinedText(ctx, '🧊', 0, -2 + Math.sin(time * 4) * 2, 22);
  ctx.restore();
}

function drawProjectile(ctx, p) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#a8dadc'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#caf0f8';
  ctx.beginPath(); ctx.arc(-6, -5, 5, 0, 6.29); ctx.arc(7, 6, 4, 0, 6.29); ctx.fill();
  ctx.restore();
}

// ---- the husky kart ---------------------------------------------------
// Drawn nose-up in local space (+x = forward after rotation). Big head,
// grey cap, white face, blue eyes, flowing scarf: readable at thumbnail.
export function drawKart(ctx, kart, time, scale = 1) {
  const def = kart.def;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.scale(scale, scale);
  // Shadow + player ring
  ctx.fillStyle = 'rgba(20,33,61,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 16, 44, 24, 0, 0, 6.29); ctx.fill();
  if (kart.isPlayer) {
    ctx.strokeStyle = `rgba(255,209,102,${0.75 + Math.sin(time * 5) * 0.25})`;
    ctx.lineWidth = 4; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -time * 40;
    ctx.beginPath(); ctx.ellipse(0, 4, 54, 40, 0, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.rotate(kart.angle);
  // Boost flames
  if (kart.boostTimer > 0) {
    const flick = 26 + Math.sin(time * 42 + kart.id * 3) * 10;
    for (const side of [-13, 13]) {
      const g = ctx.createLinearGradient(-34, side, -34 - flick - 26, side);
      g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#ff8500'); g.addColorStop(1, 'rgba(230,57,70,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-32, side - 8); ctx.lineTo(-34 - flick - 30, side); ctx.lineTo(-32, side + 8);
      ctx.closePath(); ctx.fill();
    }
  }
  // Scarf tails streaming behind the driver
  ctx.strokeStyle = def.scarf; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-12, side * 10);
    const wave = Math.sin(kart.scarfPhase + side) * (6 + kart.speed * 0.02);
    ctx.quadraticCurveTo(-34, side * 16 + wave, -52 - kart.speed * 0.05, side * 12 - wave);
    ctx.stroke();
  }
  // Wheels
  for (const [wx, wy] of [[24, -27], [24, 27], [-24, -29], [-24, 29]]) {
    ctx.save(); ctx.translate(wx, wy);
    ctx.fillStyle = '#1b263b'; roundedRect(ctx, -13, -9, 26, 18, 7); ctx.fill();
    ctx.fillStyle = '#e0e6f2';
    ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#5b6b7f'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      const a = kart.wheelSpin + i * 2.09;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 6, Math.sin(a) * 6); ctx.stroke();
    }
    ctx.restore();
  }
  // Body: rounded nose, side pods, rear wing, racing stripe, number
  const bodyGrad = ctx.createLinearGradient(-36, -26, 40, 26);
  bodyGrad.addColorStop(0, def.dark); bodyGrad.addColorStop(0.55, def.kart); bodyGrad.addColorStop(1, def.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.quadraticCurveTo(40, -24, 14, -27);
  ctx.lineTo(-22, -27);
  ctx.quadraticCurveTo(-38, -26, -38, 0);
  ctx.quadraticCurveTo(-38, 26, -22, 27);
  ctx.lineTo(14, 27);
  ctx.quadraticCurveTo(40, 24, 42, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,33,61,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = 'rgba(255,248,236,0.92)';
  ctx.beginPath();
  ctx.moveTo(42, 0); ctx.quadraticCurveTo(38, -10, 18, -11); ctx.lineTo(-6, -11);
  ctx.lineTo(-6, 11); ctx.lineTo(18, 11); ctx.quadraticCurveTo(38, 10, 42, 0); ctx.fill();
  ctx.fillStyle = def.dark; roundedRect(ctx, -44, -30, 12, 60, 5); ctx.fill();
  ctx.fillStyle = '#fff8ec'; roundedRect(ctx, -44, -30, 12, 12, 5); ctx.fill();
  roundedRect(ctx, -44, 18, 12, 12, 5); ctx.fill();
  outlinedText(ctx, String(kart.id + 1), 22, 0, 19, def.dark);
  // Seat + steering wheel + paws
  ctx.fillStyle = '#24344d'; roundedRect(ctx, -24, -17, 26, 34, 9); ctx.fill();
  ctx.strokeStyle = '#14213d'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.ellipse(10, 0, 7, 12, 0, 0, 6.29); ctx.stroke();
  // Husky driver: fluffy tail, body, then the big head
  ctx.strokeStyle = '#eef4fa'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-20, 8);
  ctx.quadraticCurveTo(-38, 16 + Math.sin(kart.scarfPhase * 1.4) * 5, -44, 2); ctx.stroke();
  ctx.fillStyle = def.fur;
  ctx.beginPath(); ctx.ellipse(-8, 0, 17, 15, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f4f8fc';
  ctx.beginPath(); ctx.ellipse(-3, 0, 12, 11, 0, 0, 6.29); ctx.fill();
  for (const side of [-1, 1]) { // paws on the wheel
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(9, side * 11, 7, 5.5, side * 0.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#c3d2e2'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  drawHuskyHead(ctx, kart, 2, 0, 21);
  ctx.restore();

  // Name tag + shield bubble, unrotated so they stay readable
  if (!kart.isPlayer && !kart.hideName) {
    ctx.save(); ctx.translate(kart.x, kart.y - 58 * scale); ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(20,33,61,0.72)';
    const w = ctx.measureText(def.short).width;
    roundedRect(ctx, -34, -13, 68, 24, 12); ctx.fill();
    void w;
    outlinedText(ctx, def.short, 0, 0, 15, '#fff8ec');
    ctx.restore();
  }
  if (kart.shield) {
    ctx.save(); ctx.translate(kart.x, kart.y); ctx.scale(scale, scale);
    const g = ctx.createRadialGradient(-14, -16, 6, 0, 0, 58);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.7, 'rgba(144,224,239,0.22)');
    g.addColorStop(1, 'rgba(72,202,228,0.55)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 56, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-22, -28, 13, 7, -0.7, 0, 6.29); ctx.fill();
    ctx.restore();
  }
  if (kart.spinTimer > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y - 52 * scale); ctx.scale(scale, scale);
    outlinedText(ctx, '💫', Math.sin(time * 14) * 12, 0, 26);
    ctx.restore();
  }
}

export function drawHuskyHead(ctx, kart, x, y, r) {
  const def = kart.def;
  ctx.save(); ctx.translate(x, y);
  // Ears with pink inners
  for (const side of [-1, 1]) {
    ctx.fillStyle = def.fur;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, side * r * 0.62);
    ctx.lineTo(-r * 1.02, side * r * 1.28);
    ctx.lineTo(-r * 0.12, side * r * 0.92);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb3c6';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, side * r * 0.72);
    ctx.lineTo(-r * 0.82, side * r * 1.08);
    ctx.lineTo(-r * 0.28, side * r * 0.86);
    ctx.closePath(); ctx.fill();
  }
  // White face, grey cap marking
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.fill();
  ctx.fillStyle = def.fur;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.62, Math.PI * 1.38);
  ctx.quadraticCurveTo(-r * 0.1, -r * 0.55, r * 0.42, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.1, 0, r * 0.42, r * 0.78);
  ctx.quadraticCurveTo(-r * 0.1, r * 0.55, -r * 0.85, r * 0.55);
  ctx.closePath(); ctx.fill();
  // Fluffy cheek tufts
  ctx.fillStyle = '#ffffff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, side * r * 0.8);
    ctx.lineTo(-r * 1.05, side * r * 0.55);
    ctx.lineTo(-r * 0.7, side * r * 0.25);
    ctx.closePath(); ctx.fill();
  }
  // Muzzle + nose + tongue when boosting
  ctx.fillStyle = '#f7fbff';
  ctx.beginPath(); ctx.ellipse(r * 0.52, 0, r * 0.52, r * 0.42, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#26324a';
  ctx.beginPath(); ctx.ellipse(r * 0.94, 0, r * 0.2, r * 0.26, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath(); ctx.ellipse(r * 0.88, -r * 0.09, r * 0.07, r * 0.09, 0, 0, 6.29); ctx.fill();
  if (kart.boostTimer > 0) {
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.ellipse(r * 0.72, r * 0.3, r * 0.3, r * 0.16, 0.5, 0, 6.29); ctx.fill();
  }
  // Blue eyes with sparkle, goggle strap over the cap
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(r * 0.34, side * r * 0.44, r * 0.24, r * 0.2, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1d9bf0';
    ctx.beginPath(); ctx.arc(r * 0.4, side * r * 0.44, r * 0.15, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#10233f';
    ctx.beginPath(); ctx.arc(r * 0.44, side * r * 0.44, r * 0.075, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(r * 0.48, side * r * 0.38, r * 0.045, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = def.goggle; ctx.lineWidth = r * 0.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-r * 0.08, 0, r * 0.94, Math.PI * 0.78, Math.PI * 1.22); ctx.stroke();
  ctx.fillStyle = def.goggle;
  ctx.beginPath(); ctx.arc(-r * 0.92, 0, r * 0.24, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(-r * 0.98, -r * 0.08, r * 0.08, 0, 6.29); ctx.fill();
  ctx.restore();
}

// ---- whole world ------------------------------------------------------
export function drawWorld(ctx, game) {
  const { track, race, cam, time } = game;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + (cam.shakeX || 0), -cam.y + (cam.shakeY || 0));

  drawGround(ctx, track, cam);
  drawRoad(ctx, track);
  drawBoostPads(ctx, track, time);
  for (const patch of race.patches) drawPatch(ctx, patch, time);
  for (const crate of track.crates) drawCrate(ctx, crate, time);

  // Scenery sorted by y so nearer pines overlap farther ones.
  const scenery = [];
  for (const tree of track.trees) {
    if (Math.abs(tree.x - cam.x) < 980 && Math.abs(tree.y - cam.y) < 640) {
      scenery.push({ y: tree.y, draw: () => drawPine(ctx, tree) });
    }
  }
  for (const lamp of track.lamps) {
    if (Math.abs(lamp.x - cam.x) < 900 && Math.abs(lamp.y - cam.y) < 580) {
      scenery.push({ y: lamp.y, draw: () => drawLamp(ctx, lamp, time) });
    }
  }
  for (const lm of track.landmarks) {
    if (lm.kind === 'arch') continue;
    if (Math.abs(lm.x - cam.x) < 1150 && Math.abs(lm.y - cam.y) < 760) {
      scenery.push({ y: lm.y + 60, draw: () => drawLandmark(ctx, lm, time) });
    }
  }
  scenery.sort((a, b) => a.y - b.y);
  for (const item of scenery) item.draw();

  // Karts sorted by y, player ring stays visible in the pack.
  const karts = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of karts) drawKart(ctx, kart, time);
  for (const p of race.projectiles) drawProjectile(ctx, p);
  drawParticles(ctx, race.particles);

  // Overhead layer: bunting + finish arch pass over the karts.
  for (const banner of track.banners) {
    if (Math.abs(banner.x - cam.x) < 900 && Math.abs(banner.y - cam.y) < 580) {
      drawBanner(ctx, banner, track, time);
    }
  }
  const arch = track.landmarks[7];
  if (Math.abs(arch.x - cam.x) < 1000 && Math.abs(arch.y - cam.y) < 640) {
    drawFinishArch(ctx, track, time);
  }
  ctx.restore();

  drawSnowfall(ctx, time);
  drawVignette(ctx);
}

const snowflakes = (() => {
  const rng = makeRng(31337);
  return Array.from({ length: 110 }, () => ({
    x: rng() * VIEW_W, y: rng() * VIEW_H, r: 1 + rng() * 2.8,
    speed: 26 + rng() * 55, sway: rng() * 6.28,
  }));
})();

function drawSnowfall(ctx, time) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const f of snowflakes) {
    const y = ((f.y + time * f.speed) % (VIEW_H + 20)) - 10;
    const x = f.x + Math.sin(time * 1.4 + f.sway) * 16;
    ctx.beginPath(); ctx.arc(x, y, f.r, 0, 6.29); ctx.fill();
  }
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.52, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  g.addColorStop(0, 'rgba(10,25,50,0)');
  g.addColorStop(1, 'rgba(10,25,50,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export { pointAt };
