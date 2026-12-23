// HUD, minimap, title / pause / podium screens and mouse buttons.
// Cream rounded panels, bold outlined type: readable shrunk to a thumbnail.

import { VIEW_W, VIEW_H, TOTAL_LAPS, ITEMS, formatTime, ordinal, clamp } from './config.js';
import { roundedRect, outlinedText, drawKart, drawPaw } from './render.js';

function panel(ctx, x, y, w, h, fill = 'rgba(255,248,236,0.94)') {
  ctx.save();
  ctx.fillStyle = 'rgba(20,33,61,0.28)';
  roundedRect(ctx, x + 3, y + 5, w, h, 18); ctx.fill();
  ctx.fillStyle = fill;
  roundedRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#24344d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}

function button(game, ctx, id, x, y, w, h, label, colour = '#ff4d6d') {
  const hover = game.input.pointer.seen &&
    game.input.pointer.x >= x && game.input.pointer.x <= x + w &&
    game.input.pointer.y >= y && game.input.pointer.y <= y + h;
  ctx.save();
  ctx.fillStyle = 'rgba(20,33,61,0.35)';
  roundedRect(ctx, x + 3, y + 6, w, h, 20); ctx.fill();
  ctx.fillStyle = hover ? '#ff7096' : colour;
  roundedRect(ctx, x, y - (hover ? 2 : 0), w, h, 20); ctx.fill();
  ctx.strokeStyle = '#24344d'; ctx.lineWidth = 3.5; ctx.stroke();
  outlinedText(ctx, label, x + w / 2, y + h / 2 - (hover ? 2 : 0), 27, '#ffffff');
  ctx.restore();
  game.buttons.push({ id, x, y, w, h });
}

export function drawHud(game, ctx) {
  const { race } = game;
  const player = race.karts[0];
  game.buttons = [];

  // Position + lap, top-left: the two numbers a racer checks most.
  panel(ctx, 18, 16, 252, 104);
  outlinedText(ctx, ordinal(player.position), 82, 52, 52, '#e63946');
  outlinedText(ctx, `of ${race.karts.length}`, 186, 58, 22, '#33506e');
  ctx.fillStyle = '#24344d';
  ctx.font = '900 27px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 98);
  // Lap progress pips
  for (let i = 0; i < TOTAL_LAPS; i++) {
    ctx.fillStyle = i < player.lap - 1 ? '#06d6a0' : i === player.lap - 1 ? '#ffd166' : '#d7e3f0';
    ctx.beginPath(); ctx.arc(196 + i * 26, 98, 9, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#24344d'; ctx.lineWidth = 2; ctx.stroke();
  }

  // Timer, top-centre.
  panel(ctx, VIEW_W / 2 - 150, 16, 300, 64);
  outlinedText(ctx, `TIME ${formatTime(race.time)}`, VIEW_W / 2, 38, 30, '#24344d');
  ctx.fillStyle = '#5b6b7f';
  ctx.font = '800 16px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`best lap ${formatTime(player.bestLap)}   last ${formatTime(player.lastLap)}`, VIEW_W / 2, 64);

  drawMinimap(game, ctx);
  drawStandings(game, ctx);
  drawItemSlot(game, ctx, player);
  drawSpeedometer(game, ctx, player);

  if (game.message && game.time < game.messageUntil) {
    const scale = 1 + Math.max(0, game.messageUntil - game.time - 1.6) * 0.25;
    ctx.save();
    ctx.translate(VIEW_W / 2, 168); ctx.scale(scale, scale);
    outlinedText(ctx, game.message, 0, 0, 46, game.messageColour || '#ffd166');
    ctx.restore();
  }
  if (game.state === 'countdown') drawCountdown(game, ctx);
}

function drawMinimap(game, ctx) {
  const { track, race } = game;
  const x = VIEW_W - 238, y = 16, w = 220, h = 152;
  panel(ctx, x, y, w, h, 'rgba(20,33,61,0.82)');
  const sx = (wx) => x + 14 + (wx / 2500) * (w - 28);
  const sy = (wy) => y + 12 + (wy / 1600) * (h - 24);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  });
  ctx.closePath();
  ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = '#4a6fa5'; ctx.lineWidth = 7; ctx.stroke();
  // Shortcut lane on the map is a dotted secret.
  const sc = track.shortcut;
  ctx.beginPath(); ctx.moveTo(sx(sc.ax), sy(sc.ay)); ctx.lineTo(sx(sc.bx), sy(sc.by));
  ctx.strokeStyle = '#7fd4f7'; ctx.lineWidth = 4; ctx.setLineDash([3, 5]); ctx.stroke();
  ctx.setLineDash([]);
  const start = track.samples[track.startIndex];
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(sx(start.x) - 3, sy(start.y) - 8, 6, 16);
  for (const kart of [...race.karts].reverse()) {
    ctx.fillStyle = kart.def.kart;
    ctx.beginPath(); ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 7 : 5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = kart.isPlayer ? 3 : 1.8; ctx.stroke();
  }
  ctx.restore();
  outlinedText(ctx, 'AURORA PAW CIRCUIT', x + w / 2, y + h - 13, 13, '#b8dff5');
}

function drawStandings(game, ctx) {
  const sorted = game.standings;
  panel(ctx, 18, 132, 196, 8 + sorted.length * 27, 'rgba(20,33,61,0.78)');
  sorted.forEach((kart, i) => {
    const y = 152 + i * 27;
    ctx.fillStyle = kart.def.kart;
    ctx.beginPath(); ctx.arc(42, y, 9, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = `${kart.isPlayer ? '900' : '700'} 17px "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = kart.isPlayer ? '#ffd166' : '#eaf4ff';
    ctx.fillText(`${i + 1}. ${kart.def.short}`, 60, y);
    if (kart.finished) outlinedText(ctx, '🏁', 188, y, 16);
  });
}

function drawItemSlot(game, ctx, player) {
  const x = 18, y = VIEW_H - 128;
  panel(ctx, x, y, 238, 110);
  ctx.fillStyle = '#5b6b7f';
  ctx.font = '900 15px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('ITEM  ·  SPACE / CLICK', x + 16, y + 20);
  // Slot box (clickable)
  ctx.fillStyle = player.item ? ITEMS[player.item].colour : '#e7eef7';
  roundedRect(ctx, x + 16, y + 34, 62, 62, 14); ctx.fill();
  ctx.strokeStyle = '#24344d'; ctx.lineWidth = 3; ctx.stroke();
  if (player.item) {
    outlinedText(ctx, ITEMS[player.item].icon, x + 47, y + 66, 38);
    ctx.fillStyle = '#24344d';
    ctx.font = '900 20px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(ITEMS[player.item].label, x + 90, y + 54);
    ctx.fillStyle = '#5b6b7f';
    ctx.font = '700 15px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText(ITEMS[player.item].blurb, x + 90, y + 80);
  } else {
    outlinedText(ctx, '?', x + 47, y + 66, 36, '#9db4cc');
    ctx.fillStyle = '#5b6b7f';
    ctx.font = '800 17px "Trebuchet MS", system-ui, sans-serif';
    ctx.font = '800 16px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillText('Find a paw crate!', x + 88, y + 66);
  }
  game.buttons.push({ id: 'useItem', x: x + 16, y: y + 34, w: 62, h: 62 });
  // Drift charge meter
  const charge = clamp(player.driftCharge / 1.1, 0, 1);
  ctx.fillStyle = '#e7eef7'; roundedRect(ctx, x + 16, y + 100, 0, 0, 0); ctx.fill();
  if (charge > 0.02 || player.drifting) {
    ctx.fillStyle = 'rgba(20,33,61,0.75)';
    roundedRect(ctx, x, y - 34, 238, 26, 13); ctx.fill();
    ctx.fillStyle = charge >= 0.5 ? '#ff8500' : '#48cae4';
    roundedRect(ctx, x + 5, y - 29, 228 * charge, 16, 8); ctx.fill();
    outlinedText(ctx, charge >= 0.5 ? 'DRIFT BOOST READY!' : 'DRIFTING…', x + 119, y - 20, 15, '#ffffff');
  }
}

function drawSpeedometer(game, ctx, player) {
  const x = VIEW_W - 256, y = VIEW_H - 142;
  panel(ctx, x, y, 238, 104);
  const kmh = Math.round(player.speed * 0.32);
  outlinedText(ctx, String(kmh), x + 78, y + 44, 54, player.boostTimer > 0 ? '#ff8500' : '#24344d');
  ctx.fillStyle = '#5b6b7f';
  ctx.font = '900 17px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('km/h', x + 138, y + 56);
  // Paw speed pips
  const pips = Math.round(clamp(player.speed / 640, 0, 1) * 7);
  for (let i = 0; i < 7; i++) {
    drawPaw(ctx, x + 34 + i * 30, y + 90, 11, i < pips ? '#ff4d6d' : '#d7e3f0');
  }
  ctx.fillStyle = 'rgba(255,248,236,0.85)';
  ctx.font = '700 14px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD drive · SHIFT drift · P pause · M mute', VIEW_W - 18, VIEW_H - 16);
}

function drawCountdown(game, ctx) {
  const t = game.countdown; // 3.6 -> 0
  const stage = t > 2.6 ? 3 : t > 1.6 ? 2 : t > 0.6 ? 1 : 0;
  panel(ctx, VIEW_W / 2 - 170, 108, 340, 108, 'rgba(20,33,61,0.88)');
  for (let i = 0; i < 3; i++) {
    const lit = stage === 0 ? true : i < 4 - stage;
    ctx.fillStyle = stage === 0 ? '#06d6a0' : lit ? '#e63946' : '#44597a';
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 76 + i * 76, 146, 27, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fff8ec'; ctx.lineWidth = 4; ctx.stroke();
  }
  outlinedText(ctx, stage === 0 ? 'GO! 🐾' : `READY… ${stage}`, VIEW_W / 2, 192, 30,
    stage === 0 ? '#06d6a0' : '#ffd166');
}

// ---- screens ----------------------------------------------------------
export function drawTitle(game, ctx) {
  game.buttons = [];
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, 'rgba(16,32,68,0.42)');
  g.addColorStop(0.6, 'rgba(16,32,68,0.18)');
  g.addColorStop(1, 'rgba(16,32,68,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Aurora ribbons over the circuit
  for (let band = 0; band < 3; band++) {
    ctx.save();
    ctx.globalAlpha = 0.34 - band * 0.08;
    ctx.fillStyle = ['#06d6a0', '#48cae4', '#b388ff'][band];
    ctx.beginPath();
    ctx.moveTo(0, 54 + band * 30);
    for (let x = 0; x <= VIEW_W; x += 64) {
      ctx.lineTo(x, 54 + band * 30 + Math.sin(x * 0.008 + game.time * 0.7 + band * 2) * 26);
    }
    ctx.lineTo(VIEW_W, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  outlinedText(ctx, 'HUSKY PAW', VIEW_W / 2, 118, 96, '#ffffff');
  outlinedText(ctx, 'GRAND PRIX', VIEW_W / 2, 198, 96, '#ffd166');
  outlinedText(ctx, '8 husky drivers · 3 laps · paw-crate items · one frozen-lake shortcut', VIEW_W / 2, 256, 24, '#dff3ff');

  // Hero kart, big and centre-left, scarf flying.
  const hero = { ...game.race.karts[0], x: 320, y: 492, angle: -0.3, speed: 420, boostTimer: 1, hideName: true, scarfPhase: game.time * 6, wheelSpin: game.time * 9 };
  drawKart(ctx, hero, game.time, 2.2);

  panel(ctx, 606, 308, 590, 330);
  ctx.fillStyle = '#24344d';
  ctx.font = '900 26px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('How to race', 642, 342);
  const lines = [
    '🏎  WASD / arrows drive · SHIFT drift for boost',
    '🐾  SPACE or click the slot — use your item',
    '🖱  Hold mouse — steer to pointer & accelerate',
    '❄  Snowball spins a rival · 🫧 bubble blocks a hit',
    '🧊  Ice patch traps followers · 🐾 turbo paw flies',
    '🏁  First over the line after 3 laps wins!',
  ];
  ctx.font = '700 20px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = '#33506e';
  lines.forEach((line, i) => ctx.fillText(line, 642, 382 + i * 33));
  button(game, ctx, 'start', 770, 584, 300, 64, '▶  START RACE');
  outlinedText(ctx, game.audio.muted ? '🔇 muted (M)' : '🔊 sound on (M)', 1130, 680, 18, '#dff3ff');
}

export function drawPause(game, ctx) {
  game.buttons = [];
  ctx.fillStyle = 'rgba(13,27,52,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 300, 130, 600, 430);
  outlinedText(ctx, 'PAUSED 🐾', VIEW_W / 2, 188, 54, '#24344d');
  ctx.fillStyle = '#33506e';
  ctx.font = '700 21px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const lines = [
    'WASD / arrows — drive, SHIFT — drift (release for boost)',
    'SPACE / E / click item slot — use item',
    'Hold mouse — steer to pointer and accelerate',
    'P / Esc — pause · M — mute · R — restart race',
    '',
    'Tip: the dotted lane on the minimap is real.',
    'The frozen lake cuts the north hairpin — if you',
    'can hold the ice line without sliding into snow.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2 - 262, 248 + i * 34));
  button(game, ctx, 'resume', VIEW_W / 2 - 260, 478, 240, 58, '▶ RESUME', '#06d6a0');
  button(game, ctx, 'restart', VIEW_W / 2 + 20, 478, 240, 58, '↻ RESTART', '#118ab2');
}

export function drawFinish(game, ctx) {
  game.buttons = [];
  const sorted = game.standings;
  const player = game.race.karts[0];
  ctx.fillStyle = 'rgba(13,27,52,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = player.position === 1;
  outlinedText(ctx, won ? '🏆 YOU WIN THE PAW CUP!' : `${ordinal(player.position)} — ${player.def.short} finishes!`,
    VIEW_W / 2, 74, 56, won ? '#ffd166' : '#ffffff');
  outlinedText(ctx, `Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
    VIEW_W / 2, 122, 25, '#dff3ff');

  // Podium: 2nd, 1st, 3rd with their karts parked on top.
  const spots = [
    { kart: sorted[1], x: 330, h: 120, label: '2' },
    { kart: sorted[0], x: 640, h: 176, label: '1' },
    { kart: sorted[2], x: 950, h: 88, label: '3' },
  ];
  for (const spot of spots) {
    if (!spot.kart) continue;
    const baseY = 520;
    ctx.fillStyle = spot.label === '1' ? '#ffd166' : spot.label === '2' ? '#d7e3f0' : '#f4a261';
    roundedRect(ctx, spot.x - 130, baseY - spot.h, 260, spot.h, 14); ctx.fill();
    ctx.strokeStyle = '#24344d'; ctx.lineWidth = 3.5; ctx.stroke();
    outlinedText(ctx, spot.label, spot.x, baseY - 36, 58, '#24344d');
    const parked = { ...spot.kart, hideName: true, x: spot.x, y: baseY - spot.h - 52, angle: -Math.PI / 2 + 0.35, speed: 0, boostTimer: spot.label === '1' ? 1 : 0, scarfPhase: game.time * 5, wheelSpin: 0 };
    drawKart(ctx, parked, game.time, 1.55);
    outlinedText(ctx, spot.kart.def.short, spot.x, baseY - spot.h - 128, 26, '#ffffff');
  }

  // Full classification strip
  panel(ctx, VIEW_W / 2 - 430, 540, 860, 74);
  sorted.forEach((kart, i) => {
    const x = VIEW_W / 2 - 386 + i * 108;
    ctx.fillStyle = kart.def.kart;
    ctx.beginPath(); ctx.arc(x, 568, 13, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#24344d'; ctx.lineWidth = 2.5; ctx.stroke();
    outlinedText(ctx, String(i + 1), x, 568, 16, '#ffffff');
    ctx.fillStyle = kart.isPlayer ? '#e63946' : '#33506e';
    ctx.font = '900 16px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(kart.def.short, x, 596);
  });
  button(game, ctx, 'restart', VIEW_W / 2 - 310, 632, 290, 60, '↻ RACE AGAIN');
  button(game, ctx, 'title', VIEW_W / 2 + 20, 632, 290, 60, 'TITLE', '#118ab2');
}
