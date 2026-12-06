// Sound is made with WebAudio, never a file: an engine rumble that follows the throttle,
// a scan sweep, a chime for a shard, a dull hit for hull damage and a shockwave for the pulse.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let engineFilter = null;
  let started = false;

  function ensure() {
    if (started) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);

    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.82 + white * 0.18;
      data[i] = last;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 220;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    source.connect(engineFilter).connect(engineGain).connect(master);
    source.start();
    engine = source;
    started = true;
    return true;
  }

  function tone(freq, length, type, volume, slide) {
    if (!ensure() || ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), now + length);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + length + 0.02);
  }

  return {
    unlock() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume();
    },
    engine(throttle, boost) {
      if (!started) return;
      const target = throttle > 0 ? (boost ? 0.5 : 0.26) : 0.04;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineFilter.frequency.setTargetAtTime(boost ? 620 : 260 + throttle * 180, ctx.currentTime, 0.1);
    },
    scan() {
      tone(520, 0.18, 'triangle', 0.05, 880);
    },
    scanDone() {
      tone(660, 0.22, 'sine', 0.07, 990);
      setTimeout(() => tone(990, 0.3, 'sine', 0.05, 1320), 90);
    },
    shard() {
      tone(392, 0.5, 'sine', 0.09, 784);
      setTimeout(() => tone(587, 0.7, 'sine', 0.07, 1174), 130);
      setTimeout(() => tone(880, 0.9, 'triangle', 0.05, 1760), 280);
    },
    hurt() {
      tone(140, 0.3, 'sawtooth', 0.09, 60);
    },
    pulse() {
      tone(220, 0.35, 'sine', 0.1, 55);
    },
    alarm() {
      tone(300, 0.12, 'square', 0.04, 200);
    },
    win() {
      [523, 659, 784, 1046].forEach((hz, i) => setTimeout(() => tone(hz, 0.5, 'sine', 0.07, hz * 1.01), i * 140));
    },
    lose() {
      [330, 262, 196, 131].forEach((hz, i) => setTimeout(() => tone(hz, 0.6, 'triangle', 0.06, hz * 0.98), i * 180));
    },
  };
}
