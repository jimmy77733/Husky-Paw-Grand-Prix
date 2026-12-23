// Procedural WebAudio: engine hum, pickups, boosts, spins and fanfares.
// No audio files, everything is synthesised after the first user gesture.

export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  const audio = { muted: false };

  audio.unlock = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = audio.muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
  };

  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (master) master.gain.value = audio.muted ? 0 : 0.5;
    return audio.muted;
  };

  function tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.2, freq = 900, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, (ctx.sampleRate * dur) | 0);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  audio.engine = (speedRatio, racing) => {
    if (!ctx || !engineOsc) return;
    const target = racing ? 0.028 + speedRatio * 0.05 : 0;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
    engineOsc.frequency.setTargetAtTime(58 + speedRatio * 165, ctx.currentTime, 0.07);
  };

  audio.countBeep = (final) => tone(final ? 880 : 440, final ? 0.42 : 0.18, 'square', 0.16);
  audio.pickup = () => { tone(784, 0.1, 'triangle', 0.2); tone(1175, 0.14, 'triangle', 0.2, null, 0.07); };
  audio.boost = () => { noise(0.5, 0.22, 1400); tone(330, 0.45, 'sawtooth', 0.08, 880); };
  audio.throwSnow = () => noise(0.25, 0.14, 2000);
  audio.spinHit = () => { tone(520, 0.5, 'triangle', 0.22, 130); noise(0.3, 0.16, 500); };
  audio.shieldPop = () => { tone(990, 0.2, 'sine', 0.2, 1560); noise(0.15, 0.1, 2600); };
  audio.bump = () => noise(0.12, 0.16, 320);
  audio.driftSpark = () => noise(0.08, 0.05, 3200);
  audio.lapChime = (finalLap) => {
    tone(659, 0.14, 'triangle', 0.2); tone(988, 0.2, 'triangle', 0.2, null, 0.1);
    if (finalLap) tone(1319, 0.3, 'triangle', 0.22, null, 0.2);
  };
  audio.fanfare = () => {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      tone(f, 0.26, 'triangle', 0.22, null, i * 0.14));
  };
  audio.click = () => tone(660, 0.07, 'triangle', 0.14);
  return audio;
}
