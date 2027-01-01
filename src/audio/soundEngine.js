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

  // Spatial passing-car / traffic audio nodes
  let trafficOsc1 = null;
  let trafficOsc2 = null;
  let trafficEngFilter = null;
  let trafficEngGain = null;
  let trafficWhooshFilter = null;
  let trafficWhooshGain = null;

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

    // === 4. Spatial Road Traffic Engine & Passing Tire Whoosh ===
    trafficOsc1 = ctx.createOscillator();
    trafficOsc1.type = 'sawtooth';
    trafficOsc1.frequency.value = 68;

    trafficOsc2 = ctx.createOscillator();
    trafficOsc2.type = 'triangle';
    trafficOsc2.frequency.value = 136;

    trafficEngFilter = ctx.createBiquadFilter();
    trafficEngFilter.type = 'lowpass';
    trafficEngFilter.frequency.value = 260;
    trafficEngFilter.Q.value = 2.4;

    trafficEngGain = ctx.createGain();
    trafficEngGain.gain.value = 0.0001;

    trafficOsc1.connect(trafficEngFilter);
    trafficOsc2.connect(trafficEngFilter);
    trafficEngFilter.connect(trafficEngGain);
    trafficEngGain.connect(masterGain);

    trafficOsc1.start();
    trafficOsc2.start();

    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = noiseBuffer;
    whooshSrc.loop = true;

    trafficWhooshFilter = ctx.createBiquadFilter();
    trafficWhooshFilter.type = 'bandpass';
    trafficWhooshFilter.frequency.value = 520;
    trafficWhooshFilter.Q.value = 0.9;

    trafficWhooshGain = ctx.createGain();
    trafficWhooshGain.gain.value = 0.0001;

    whooshSrc.connect(trafficWhooshFilter);
    trafficWhooshFilter.connect(trafficWhooshGain);
    trafficWhooshGain.connect(masterGain);
    whooshSrc.start();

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

  /**
   * Spatial passing-car engine rumble & tire whoosh based on nearest moving road vehicles.
   */
  function updateTrafficSound(listenerX, listenerZ, trafficList, active = true) {
    if (!unlocked || !ctx || !trafficEngGain || !trafficWhooshGain) return;
    const now = ctx.currentTime;

    if (!active || !trafficList || trafficList.length === 0) {
      trafficEngGain.gain.setTargetAtTime(0.0001, now, 0.12);
      trafficWhooshGain.gain.setTargetAtTime(0.0001, now, 0.12);
      return;
    }

    const MAX_DIST = 48;
    const MAX_DIST_SQ = MAX_DIST * MAX_DIST;
    let nearest = null;
    let nearestDistSq = MAX_DIST_SQ;
    let nearbyEnergy = 0;

    for (let i = 0; i < trafficList.length; i++) {
      const v = trafficList[i];
      const dx = v.x - listenerX;
      const dz = v.z - listenerZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < MAX_DIST_SQ) {
        const prox = 1 - Math.sqrt(d2) / MAX_DIST;
        nearbyEnergy += prox * prox;
        if (d2 < nearestDistSq) {
          nearestDistSq = d2;
          nearest = v;
        }
      }
    }

    if (!nearest) {
      trafficEngGain.gain.setTargetAtTime(0.0001, now, 0.15);
      trafficWhooshGain.gain.setTargetAtTime(0.0001, now, 0.15);
      return;
    }

    const dist = Math.max(2.0, Math.sqrt(nearestDistSq));
    const prox = Math.max(0, 1 - dist / MAX_DIST);
    const atten = prox * prox;

    // Subtle Doppler pitch shift: +8% when approaching player, -8% when receding
    const toPlayerX = (listenerX - nearest.x) / dist;
    const toPlayerZ = (listenerZ - nearest.z) / dist;
    const approachDot = (nearest.ux || 0) * toPlayerX + (nearest.uz || 0) * toPlayerZ;
    const doppler = 1 + approachDot * 0.085;

    // Distinct engine character per vehicle type
    let baseFreq = 68;
    let harmonic = 2.0;
    let filterCutoff = 260;
    let volBoost = 1.0;

    if (nearest.type === 'porsche') {
      baseFreq = 92; // Flat-6 sports growl
      harmonic = 1.5;
      filterCutoff = 540;
      volBoost = 1.35;
    } else if (nearest.type === 'mazda') {
      baseFreq = 104; // High-revving rotary purr
      harmonic = 2.02;
      filterCutoff = 580;
      volBoost = 1.25;
    } else if (nearest.type === 'bus') {
      baseFreq = 44; // Deep TransJakarta diesel rumble
      harmonic = 1.98;
      filterCutoff = 190;
      volBoost = 1.3;
    } else if (nearest.type === 'ojol') {
      baseFreq = 84;
      harmonic = 2.0;
      filterCutoff = 320;
      volBoost = 0.72;
    }

    const spdRatio = Math.min(1.4, (nearest.speed || 12) / 14);
    const f1 = baseFreq * spdRatio * doppler;
    trafficOsc1.frequency.setTargetAtTime(f1, now, 0.07);
    trafficOsc2.frequency.setTargetAtTime(f1 * harmonic, now, 0.07);
    trafficEngFilter.frequency.setTargetAtTime(filterCutoff + atten * 360, now, 0.08);

    const engVol = Math.min(0.16, atten * 0.13 * volBoost);
    trafficEngGain.gain.setTargetAtTime(Math.max(0.0001, engVol), now, 0.08);

    // Passing tire & road whoosh accumulates across nearby cars
    const whooshVol = Math.min(0.11, Math.min(1.8, nearbyEnergy) * 0.055);
    trafficWhooshGain.gain.setTargetAtTime(Math.max(0.0001, whooshVol), now, 0.1);
    trafficWhooshFilter.frequency.setTargetAtTime(380 + atten * 520, now, 0.1);
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    updateEngine,
    updateTrafficSound,
    setHorn,
    playIgnition,
    playFootstep,
    playBrakeScrub,
  };
}
