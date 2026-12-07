// All sound is synthesised with WebAudio — no audio files, nothing to download.
// A whistle is two detuned square waves, a kick is a filtered noise thump, a cheer is
// shaped noise through a band-pass. The crowd is a quiet looped noise bed.
export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function thump(vol) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, t0);
    filter.frequency.exponentialRampToValueAtTime(120, t0 + 0.1);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.13);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') void ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.035;
      return muted;
    },
    isMuted() {
      return muted;
    },
    startCrowd() {
      if (!ensure() || crowdGain) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(2);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = muted ? 0 : 0.035;
      src.connect(filter).connect(crowdGain).connect(ctx.destination);
      src.start();
    },
    kick(power) {
      thump(0.25 + 0.45 * Math.min(1, power));
      tone(150 + 120 * power, 0.07, 'triangle', 0.12, 0, 70);
    },
    pass() {
      thump(0.22);
    },
    whistle(blasts) {
      // One long blast, or two short ones for full time.
      const pattern = blasts === 2 ? [0, 0.45] : [0];
      for (const at of pattern) {
        tone(2350, 0.55, 'square', 0.055, at);
        tone(2470, 0.55, 'square', 0.045, at);
      }
      if (blasts === 2) {
        tone(2350, 0.9, 'square', 0.06, 0.95);
        tone(2470, 0.9, 'square', 0.05, 0.95);
      }
    },
    cheer() {
      if (!ensure() || muted) return;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.6);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(700, t0);
      filter.frequency.linearRampToValueAtTime(1400, t0 + 0.4);
      filter.frequency.linearRampToValueAtTime(800, t0 + 1.6);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.32, t0 + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + 1.65);
      tone(523, 0.5, 'triangle', 0.05, 0.1);
      tone(659, 0.5, 'triangle', 0.05, 0.22);
      tone(784, 0.7, 'triangle', 0.06, 0.34);
    },
    click() {
      tone(880, 0.06, 'sine', 0.08);
    },
  };
}
