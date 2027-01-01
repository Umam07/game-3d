import * as THREE from 'three';
import { COLORS } from './roads/constants.js';

const cache = new Map();

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Seeded pseudo-random so textures look deterministic and crisp
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Weathered Jakarta asphalt texture with aggregate grain, subtle oil/tire wear, and micro cracks.
 */
export function getAsphaltTexture({ tone = 'dark', repeatX = 1, repeatY = 1 } = {}) {
  const key = `asphalt_${tone}_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = mulberry32(tone === 'worn' ? 9137 : tone === 'busway' ? 4211 : 1337);

  ctx.fillStyle =
    tone === 'worn'
      ? COLORS.ASPHALT_WORN
      : tone === 'busway'
        ? '#5b3030'
        : tone === 'mid'
          ? COLORS.ASPHALT_MID
          : COLORS.ASPHALT_DARK;
  ctx.fillRect(0, 0, size, size);

  // Subtle blotches for weathered surface
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 10 + rng() * 55;
    const light = rng() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.045)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral aggregate speckle
  for (let i = 0; i < 14000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = rng() > 0.85 ? 2 : 1;
    const v = rng();
    ctx.fillStyle =
      v > 0.65
        ? 'rgba(220,224,230,0.12)'
        : v > 0.3
          ? 'rgba(18,20,22,0.18)'
          : 'rgba(110,115,120,0.1)';
    ctx.fillRect(x, y, s, s);
  }

  // Hairline asphalt cracks
  ctx.strokeStyle = 'rgba(15,17,20,0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    let x = rng() * size;
    let y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rng() - 0.5) * 38;
      y += (rng() - 0.5) * 38;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = finalizeTexture(c, { repeatX, repeatY });
  cache.set(key, tex);
  return tex;
}

/**
 * Conblock (interlocking paving block) texture typical of Indonesian gang kosan streets.
 */
export function getConblockTexture({ repeatX = 2, repeatY = 4 } = {}) {
  const key = `conblock_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = mulberry32(2027);

  ctx.fillStyle = '#5c5b57';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col <= cols; col++) {
      const shade = 128 + Math.floor((rng() - 0.5) * 28);
      const warm = Math.floor((rng() - 0.5) * 10);
      ctx.fillStyle = `rgb(${shade + warm},${shade + Math.floor(warm * 0.4)},${shade - 4})`;
      const x = col * bw + offset + 2;
      const y = r * bh + 2;
      ctx.fillRect(x, y, bw - 4, bh - 4);
    }
  }

  // Slight dirt speckle
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }

  const tex = finalizeTexture(c, { repeatX, repeatY });
  cache.set(key, tex);
  return tex;
}

/**
 * Concrete sidewalk tile texture.
 */
export function getSidewalkTexture({ repeatX = 1, repeatY = 4 } = {}) {
  const key = `sidewalk_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = mulberry32(3105);

  ctx.fillStyle = COLORS.SIDEWALK;
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const delta = Math.floor((rng() - 0.5) * 14);
      const base = 166 + delta;
      ctx.fillStyle = `rgb(${base},${base + 1},${base - 2})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  ctx.strokeStyle = 'rgba(70,72,68,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }

  const tex = finalizeTexture(c, { repeatX, repeatY });
  cache.set(key, tex);
  return tex;
}

/**
 * Iconic Jakarta kanstin curb stripes (black-white or yellow-black).
 */
export function getKanstinTexture({ variant = 'bw', repeatX = 1 } = {}) {
  const key = `kanstin_${variant}_${repeatX}`;
  if (cache.has(key)) return cache.get(key);

  const w = 256;
  const h = 64;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  const colorA = variant === 'yb' ? COLORS.KANSTIN_YELLOW : COLORS.KANSTIN_WHITE;
  const colorB = COLORS.KANSTIN_BLACK;
  const stripeW = 64;

  for (let x = 0; x < w; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? colorA : colorB;
    ctx.fillRect(x, 0, stripeW, h);
  }

  // Slight weathering grit
  const rng = mulberry32(variant === 'yb' ? 777 : 555);
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(rng() * w, rng() * h, 2, 2);
  }

  const tex = finalizeTexture(c, { repeatX, repeatY: 1 });
  cache.set(key, tex);
  return tex;
}

/**
 * Tactile paving (guiding block kuning) for Jakarta sidewalks.
 */
export function getTactileTexture({ repeatY = 8 } = {}) {
  const key = `tactile_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 64;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e4b41e';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#c89b10';
  for (let x = 8; x < size; x += 14) {
    ctx.fillRect(x, 4, 6, size - 8);
  }
  ctx.strokeStyle = '#9a7408';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const tex = finalizeTexture(c, { repeatX: 1, repeatY });
  cache.set(key, tex);
  return tex;
}

/**
 * Asphalt stencil label texture (e.g., "BUSWAY" or "TRANSJAKARTA").
 */
export function getRoadStencilTexture(text = 'BUSWAY', color = '#f4f4f0') {
  const key = `stencil_${text}_${color}`;
  if (cache.has(key)) return cache.get(key);

  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  ctx.fillStyle = color;
  ctx.font = '900 112px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

/**
 * Terracotta brick wall texture for Universitas YARSI drop-off planter island.
 */
export function getTerracottaBrickTexture({ repeatX = 4, repeatY = 1 } = {}) {
  const key = `terracotta_${repeatX}_${repeatY}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = mulberry32(8801);

  ctx.fillStyle = '#5a2820';
  ctx.fillRect(0, 0, size, size);

  const rows = 6;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col <= cols; col++) {
      const dr = Math.floor((rng() - 0.5) * 24);
      ctx.fillStyle = `rgb(${156 + dr},${71 + Math.floor(dr * 0.4)},${54 + Math.floor(dr * 0.3)})`;
      ctx.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }

  const tex = finalizeTexture(c, { repeatX, repeatY });
  cache.set(key, tex);
  return tex;
}

/**
 * Road sign plate texture.
 */
export function getSignTexture({ type = 'busway' } = {}) {
  const key = `sign_${type}`;
  if (cache.has(key)) return cache.get(key);

  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  if (type === 'busway') {
    ctx.fillStyle = COLORS.TRANSJAKARTA_BLUE;
    ctx.beginPath();
    ctx.roundRect(8, 8, size - 16, size - 16, 20);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JALUR', size / 2, 78);
    ctx.font = '900 44px sans-serif';
    ctx.fillText('BUSWAY', size / 2, 134);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('TRANSJAKARTA', size / 2, 188);
  } else if (type === 'no_entry') {
    ctx.fillStyle = COLORS.SIGN_RED;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46, size / 2 - 22, size - 92, 44);
  } else if (type === 'yarsi') {
    ctx.fillStyle = COLORS.SIGN_GREEN;
    ctx.beginPath();
    ctx.roundRect(8, 24, size - 16, size - 48, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UNIVERSITAS', size / 2, 92);
    ctx.font = '900 56px sans-serif';
    ctx.fillText('YARSI', size / 2, 152);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('← DROP OFF', size / 2, 200);
  } else if (type === 'crossing') {
    ctx.fillStyle = COLORS.SIGN_BLUE;
    ctx.beginPath();
    ctx.roundRect(12, 12, size - 24, size - 24, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(size / 2, 38);
    ctx.lineTo(size - 40, size - 42);
    ctx.lineTo(40, size - 42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(size / 2, 108, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(size / 2 - 8, 126, 16, 44);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

/**
 * Simple yellow-black striped texture for Indonesian polisi tidur (speed bumps).
 */
export function getSpeedBumpTexture() {
  const key = 'speedbump_yb';
  if (cache.has(key)) return cache.get(key);

  const c = makeCanvas(256, 64);
  const ctx = c.getContext('2d');
  for (let x = -64; x < 320; x += 48) {
    ctx.fillStyle = COLORS.KANSTIN_YELLOW;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 48, 64);
    ctx.lineTo(x + 24, 64);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.KANSTIN_BLACK;
    ctx.beginPath();
    ctx.moveTo(x + 24, 0);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 72, 64);
    ctx.lineTo(x + 48, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = finalizeTexture(c, { repeatX: 2, repeatY: 1 });
  cache.set(key, tex);
  return tex;
}
