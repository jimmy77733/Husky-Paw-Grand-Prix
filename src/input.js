// Keyboard + mouse input. Pointer maths goes through the canvas CSS
// rect, so clicks land correctly at any display scaling (100%/150%/…)
// and any devicePixelRatio: client px -> rect fraction -> game px.

import { VIEW_W, VIEW_H } from './config.js';

export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    steer: 0, throttle: 0, brake: 0, drifting: false,
    pointer: { x: VIEW_W / 2, y: VIEW_H / 2, down: false, seen: false },
    consumeItemPress: false,
  };

  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }
  input.toGameCoords = toGameCoords;

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === ' ' || k === 'e' || k === 'enter') input.consumeItemPress = true;
    hooks.onKey(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const p = toGameCoords(e);
    input.pointer.x = p.x; input.pointer.y = p.y; input.pointer.seen = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toGameCoords(e);
    input.pointer.x = p.x; input.pointer.y = p.y;
    input.pointer.down = true; input.pointer.seen = true;
    hooks.onPointerDown(p.x, p.y);
  });
  window.addEventListener('pointerup', () => { input.pointer.down = false; });

  // Fold the raw key set into driving axes once per frame.
  input.poll = () => {
    const left = keys.has('arrowleft') || keys.has('a');
    const right = keys.has('arrowright') || keys.has('d');
    input.steer = (right ? 1 : 0) - (left ? 1 : 0);
    input.throttle = (keys.has('arrowup') || keys.has('w')) ? 1 : 0;
    input.brake = (keys.has('arrowdown') || keys.has('s')) ? 1 : 0;
    input.drifting = keys.has('shift');
    return input;
  };
  return input;
}
