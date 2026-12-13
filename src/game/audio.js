function noiseBuffer(ctx) {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    data[i] = last * 3;
  }
  return buffer;
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let wind = null;
  let foil = null;
  let muted = false;

  function ensure() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 400;
    filter.Q.value = 0.7;
    wind = ctx.createGain();
    wind.gain.value = 0;
    src.connect(filter);
    filter.connect(wind);
    wind.connect(master);
    src.start();

    foil = ctx.createOscillator();
    foil.type = 'sine';
    foil.frequency.value = 220;
    const foilGain = ctx.createGain();
    foilGain.gain.value = 0;
    foil.connect(foilGain);
    foilGain.connect(master);
    foil.start();
    foil.userGain = foilGain;
  }

  function blip(freq, dur, type, gain) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    resume() {
      ensure();
      if (ctx?.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      return muted;
    },
    update(state) {
      if (!ctx || muted || !wind) return;
      const windGain = Math.min(0.25, 0.04 + state.speed * 0.012);
      wind.gain.setTargetAtTime(windGain, ctx.currentTime, 0.1);
      const whistle = state.foiling ? Math.min(0.06, (state.speed - 3) * 0.012) : 0;
      foil.userGain.gain.setTargetAtTime(Math.max(0, whistle), ctx.currentTime, 0.08);
      foil.frequency.setTargetAtTime(160 + state.speed * 28, ctx.currentTime, 0.08);
    },
    pump() {
      blip(90, 0.12, 'triangle', 0.08);
    },
    splash() {
      blip(50, 0.25, 'sawtooth', 0.05);
    },
    lift() {
      blip(520, 0.18, 'sine', 0.04);
    },
  };
}
