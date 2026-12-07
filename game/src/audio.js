// Synthesised sound effects (Web Audio, no audio files, no network).
// One job: kick thumps, whistles and a crowd that swells when the ball crosses the line.
export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdNodes = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // A looping crowd bed: filtered noise, quiet until a goal swells it.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.015;
      src.connect(filter).connect(crowdGain).connect(ctx.destination);
      src.start();
      crowdNodes = { src, filter, gain: crowdGain };
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function thump(freq, dur, vol, type = 'sine') {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.4), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.015;
      return muted;
    },
    kick(power = 0.5) {
      thump(150 + power * 60, 0.12, 0.25 + power * 0.35);
    },
    pass() {
      thump(190, 0.07, 0.16);
    },
    bounce() {
      thump(110, 0.06, 0.1);
    },
    whistle(times = 1) {
      if (!ensure() || muted) return;
      for (let i = 0; i < times; i += 1) {
        const t = ctx.currentTime + i * 0.35;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2350, t);
        osc.frequency.setValueAtTime(2150, t + 0.08);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        gain.gain.setValueAtTime(0.12, t + 0.22);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      }
    },
    /** The crowd roars: swell the bed and add a cheer burst. */
    cheer() {
      if (!ensure() || muted) return;
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(0.22, t + 0.25);
      crowdGain.gain.linearRampToValueAtTime(0.03, t + 3.2);
      thump(320, 0.5, 0.1, 'triangle');
    },
    setCrowd(level) {
      if (crowdGain && !muted) crowdGain.gain.value = 0.015 + level * 0.05;
    },
  };
}
