/**
 * Procedural Web Audio API sound engine for Open World Universitas YARSI:
 * - Dynamic matic scooter engine (idle purr -> revving RPM + exhaust filter + wind rush)
 * - Authentic Indonesian dual-tone motorbike horn ("TIN-TIN!") on [H] or HUD button
 * - Stride-synced walking & sprinting (Shift) asphalt footsteps
 * - Ignition crank on mount, soft brake squeal/hush, and gentle city ambience
 * Zero external audio files — 100% browser-native Web Audio API.
 */
export function createSoundEngine() {
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;

  // Engine nodes
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;

  // Wind / tire rush node
  let windGain = null;
  let windFilter = null;

  // Horn nodes (active while held)
  let hornGain = null;
  let hornOscA = null;
  let hornOscB = null;
  let hornActive = false;

  let muted = false;
  let unlocked = false;

  function makeNoiseBuffer(audioCtx) {
    const length = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function init() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    noiseBuffer = makeNoiseBuffer(ctx);

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(ctx.destination);

    // === 1. Matic Scooter Engine (dual detuned oscillators + warm exhaust lowpass) ===
    engineOsc1 = ctx.createOscillator();
    engineOsc1.type = 'sawtooth';
    engineOsc1.frequency.value = 54;

    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'triangle';
    engineOsc2.frequency.value = 108;

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;
    engineFilter.Q.value = 3.2;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);

    engineOsc1.start();
    engineOsc2.start();

    // === 2. Subtle Wind / Tire Rush (scales with speed) ===
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.8;

    windGain = ctx.createGain();
    windGain.gain.value = 0.0001;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // === 3. Dual-Tone Indonesian Motorbike Horn ("TIN-TIN!") ===
    hornOscA = ctx.createOscillator();
    hornOscA.type = 'sawtooth';
    hornOscA.frequency.value = 435;

    hornOscB = ctx.createOscillator();
    hornOscB.type = 'square';
    hornOscB.frequency.value = 548;

    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = 'bandpass';
    hornFilter.frequency.value = 1150;
    hornFilter.Q.value = 1.4;

    hornGain = ctx.createGain();
    hornGain.gain.value = 0.0001;

    hornOscA.connect(hornFilter);
    hornOscB.connect(hornFilter);
    hornFilter.connect(hornGain);
    hornGain.connect(masterGain);

    hornOscA.start();
    hornOscB.start();

    unlocked = true;
  }

  function unlock() {
    if (!ctx) init();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setMuted(isMuted) {
    muted = isMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.04);
    }
  }

  /**
   * Update continuous motorbike engine RPM & wind rush smoothly every frame.
   */
  function updateEngine({ isMounted, speed, maxSpeed = 27.5, isPlayMode = true }) {
    if (!unlocked || !ctx || !engineGain) return;
    const now = ctx.currentTime;

    if (!isPlayMode || !isMounted) {
      engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      windGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    const absSpd = Math.abs(speed);
    const ratio = Math.min(1, absSpd / maxSpeed);

    // Matic scooter pitch & warm exhaust resonance
    const baseFreq = 52 + ratio * 112 + (absSpd > 0.3 ? 10 : 0);
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);

    engineFilter.frequency.setTargetAtTime(175 + ratio * 680, now, 0.07);
    const targetVol = 0.085 + ratio * 0.115;
    engineGain.gain.setTargetAtTime(targetVol, now, 0.06);

    // Wind / tire rush above ~15 km/h
    const windVol = Math.max(0, (ratio - 0.15) * 0.09);
    windGain.gain.setTargetAtTime(windVol, now, 0.1);
    windFilter.frequency.setTargetAtTime(320 + ratio * 620, now, 0.1);
  }

  /**
   * Play or release motorbike horn ("TIN!").
   */
  function setHorn(on) {
    if (on) unlock();
    if (!ctx || !hornGain || hornActive === on) return;
    hornActive = on;
    const now = ctx.currentTime;
    hornGain.gain.cancelScheduledValues(now);
    hornGain.gain.setTargetAtTime(on ? 0.22 : 0.0001, now, on ? 0.012 : 0.025);
  }

  /**
   * Quick starter crank + mini rev when mounting motorbike.
   */
  function playIgnition() {
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.36);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 340;

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(filt);
    filt.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /**
   * Grounded asphalt footstep sound — softer for walking, punchier & crisper for Shift sprinting!
   */
  function playFootstep({ isSprinting = false } = {}) {
    if (!unlocked || !ctx || !noiseBuffer || !masterGain) return;
    const now = ctx.currentTime;

    // 1) Crisp shoe grit noise burst
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = (isSprinting ? 720 : 480) + (Math.random() - 0.5) * 140;
    filt.Q.value = 1.6;

    const g = ctx.createGain();
    const peak = isSprinting ? 0.22 : 0.11;
    const dur = isSprinting ? 0.085 : 0.075;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(masterGain);
    src.start(now, Math.random() * 1.4, dur + 0.02);

    // 2) Subtle low-end heel thump (stronger when sprinting!)
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(isSprinting ? 115 : 88, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.065);

    const tg = ctx.createGain();
    tg.gain.setValueAtTime(isSprinting ? 0.24 : 0.1, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    thump.connect(tg);
    tg.connect(masterGain);
    thump.start(now);
    thump.stop(now + 0.075);
  }

  /**
   * Short brake tire hush when braking sharply at speed.
   */
  let lastBrakeSound = 0;
  function playBrakeScrub(speed) {
    if (!unlocked || !ctx || !noiseBuffer || !masterGain) return;
    if (Math.abs(speed) < 5) return;
    const now = ctx.currentTime;
    if (now - lastBrakeSound < 0.28) return;
    lastBrakeSound = now;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1450;
    filt.Q.value = 3.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filt);
    filt.connect(g);
    g.connect(masterGain);
    src.start(now, Math.random(), 0.24);
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    updateEngine,
    setHorn,
    playIgnition,
    playFootstep,
    playBrakeScrub,
  };
}
