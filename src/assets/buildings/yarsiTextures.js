import * as THREE from 'three';

const cache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalize(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Iconic terracotta-red & cream window grid facade with top rounded arches
 * matching the central Universitas YARSI tower in the reference photos.
 */
export function getYarsiTerracottaFacadeTexture({ cols = 6, floors = 11 } = {}) {
  const key = `yarsi_tc_${cols}_${floors}`;
  if (cache.has(key)) return cache.get(key);

  const w = 512;
  const h = 1024;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Cream/off-white stucco wall base
  ctx.fillStyle = '#ece9e4';
  ctx.fillRect(0, 0, w, h);

  const padTop = 36;
  const padBottom = 108; // Ground-floor lobby height
  const usableH = h - padTop - padBottom;
  const floorH = usableH / floors;
  const bayW = w / cols;

  // Vertical terracotta pilasters flanking the bays
  ctx.fillStyle = '#b45348';
  for (let i = 0; i <= cols; i++) {
    const px = i * bayW;
    const isOuter = i === 0 || i === cols;
    const pw = isOuter ? 16 : 9;
    ctx.fillRect(px - pw / 2, padTop - 16, pw, usableH + 16);
  }

  // Top terracotta frieze bar
  ctx.fillStyle = '#a8473e';
  ctx.fillRect(0, 0, w, 28);
  ctx.fillStyle = '#c46458';
  ctx.fillRect(0, 28, w, 10);

  // Rounded terracotta arches at top floor of each bay (signature YARSI look!)
  for (let col = 0; col < cols; col++) {
    const cx = col * bayW + bayW / 2;
    const r = bayW * 0.42;
    ctx.strokeStyle = '#b45348';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, padTop + r + 8, r, Math.PI, 0, false);
    ctx.stroke();

    // Subtle cream arch fill
    ctx.fillStyle = '#e5dfd7';
    ctx.beginPath();
    ctx.arc(cx, padTop + r + 8, r - 6, Math.PI, 0, false);
    ctx.fill();
  }

  // Floors & recessed dark windows
  for (let f = 0; f < floors; f++) {
    const fy = padTop + f * floorH;

    // Horizontal subtle band ledge
    ctx.fillStyle = '#dad4cc';
    ctx.fillRect(0, fy + floorH - 7, w, 7);

    // Subtle shadow strip under ledge
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, fy + floorH, w, 3);

    for (let col = 0; col < cols; col++) {
      const bx = col * bayW;
      const winW = bayW * 0.44;
      const winH = floorH * 0.56;
      const wx = bx + (bayW - winW) / 2;
      const wy = fy + (floorH - winH) / 2 - 2;

      // Subtle window frame
      ctx.fillStyle = '#d3cdc5';
      ctx.fillRect(wx - 4, wy - 4, winW + 8, winH + 8);

      // Dark tinted glass with slight reflection gradient
      const grad = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH);
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.48, '#2d3f59');
      grad.addColorStop(1, '#111827');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, winW, winH);

      // Thin horizontal mullion
      ctx.fillStyle = '#64748b';
      ctx.fillRect(wx, wy + winH * 0.52, winW, 2);

      // Subtle sill
      ctx.fillStyle = '#f5f2ed';
      ctx.fillRect(wx - 5, wy + winH, winW + 10, 4);
    }
  }

  // Ground floor blue-trimmed lobby band (seen at base of photos)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, h - padBottom, w, padBottom);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, h - padBottom, w, 12);

  for (let col = 0; col < cols; col++) {
    const bx = col * bayW;
    const gx = bx + 12;
    const gw = bayW - 24;
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(gx - 3, h - padBottom + 24, gw + 6, padBottom - 32);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(gx + 2, h - padBottom + 28, gw - 4, padBottom - 38);
  }

  const tex = finalize(c, { repeatX: 1, repeatY: 1 });
  cache.set(key, tex);
  return tex;
}

/**
 * Clean off-white / light cool-grey window grid facade for the West Wing tower
 * ("UNIVERSITAS YARSI" painted along the upper parapet in photo 1).
 */
export function getYarsiWhiteWingFacadeTexture({
  cols = 6,
  floors = 11,
  withSign = false,
} = {}) {
  const key = `yarsi_white_${cols}_${floors}_${withSign}`;
  if (cache.has(key)) return cache.get(key);

  const w = 512;
  const h = 1024;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e6e4e7';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical panel seams
  ctx.strokeStyle = 'rgba(100,116,139,0.22)';
  ctx.lineWidth = 2;
  for (let i = 1; i < cols; i++) {
    const x = (w / cols) * i;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Top parapet frieze
  ctx.fillStyle = '#d8d6dc';
  ctx.fillRect(0, 0, w, 108);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 108, w, 10);

  if (withSign) {
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UNIVERSITAS YARSI', w / 2, 60);
  }

  const padTop = 128;
  const padBottom = 96;
  const floorH = (h - padTop - padBottom) / floors;
  const bayW = w / cols;

  for (let f = 0; f < floors; f++) {
    const fy = padTop + f * floorH;
    ctx.fillStyle = 'rgba(100,116,139,0.18)';
    ctx.fillRect(0, fy + floorH - 4, w, 3);

    for (let col = 0; col < cols; col++) {
      const winW = bayW * 0.36;
      const winH = floorH * 0.44;
      const wx = col * bayW + (bayW - winW) / 2;
      const wy = fy + (floorH - winH) / 2;

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx - 3, wy - 3, winW + 6, winH + 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wx, wy, winW, winH);
    }
  }

  // Lower podium band
  ctx.fillStyle = '#b9c0cc';
  ctx.fillRect(0, h - padBottom, w, padBottom);
  ctx.fillStyle = '#1e293b';
  for (let col = 0; col < cols; col++) {
    const gx = col * bayW + 14;
    ctx.fillRect(gx, h - padBottom + 24, bayW - 28, padBottom - 34);
  }

  const tex = finalize(c, { repeatX: 1, repeatY: 1 });
  cache.set(key, tex);
  return tex;
}

/**
 * Royal blue & white facade for the adjacent RS YARSI hospital tower (right side in photo 1).
 */
export function getRsYarsiFacadeTexture({ cols = 6, floors = 12, bluePanels = true } = {}) {
  const key = `rs_yarsi_${cols}_${floors}_${bluePanels}`;
  if (cache.has(key)) return cache.get(key);

  const w = 512;
  const h = 1024;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, w, h);

  const padTop = 64;
  const padBottom = 110;
  const usableH = h - padTop - padBottom;
  const floorH = usableH / floors;
  const bayW = w / cols;

  // Royal blue crown and lower arched colonnade
  if (bluePanels) {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, 58);

    // Outer vertical blue accent pillars
    ctx.fillRect(0, 0, 26, h);
    ctx.fillRect(w - 26, 0, 26, h);

    // Middle vertical blue divider
    ctx.fillRect(w / 2 - 14, 0, 28, h);

    // Lower floor blue block with crisp white arches
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, h - padBottom - 90, w, padBottom + 90);
    for (let col = 0; col < cols; col++) {
      const cx = col * bayW + bayW / 2;
      ctx.fillStyle = '#eef2f6';
      ctx.beginPath();
      ctx.arc(cx, h - padBottom - 16, bayW * 0.34, Math.PI, 0, false);
      ctx.lineTo(cx + bayW * 0.34, h - 18);
      ctx.lineTo(cx - bayW * 0.34, h - 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - bayW * 0.22, h - padBottom - 2, bayW * 0.44, padBottom - 26);
    }
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, w, 40);
  }

  // Dense hospital windows
  for (let f = 0; f < floors; f++) {
    const fy = padTop + f * floorH;
    for (let col = 0; col < cols; col++) {
      if (bluePanels && f >= floors - 2) continue;
      const winW = bayW * 0.4;
      const winH = floorH * 0.46;
      const wx = col * bayW + (bayW - winW) / 2;
      const wy = fy + (floorH - winH) / 2;
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx, wy, winW, winH);
    }
  }

  const tex = finalize(c, { repeatX: 1, repeatY: 1 });
  cache.set(key, tex);
  return tex;
}

/**
 * Signage texture for the iconic drop-off canopy fascia ("UNIVERSITAS YARSI").
 */
export function getYarsiCanopySignTexture() {
  const key = 'yarsi_canopy_sign';
  if (cache.has(key)) return cache.get(key);

  const c = makeCanvas(1280, 160);
  const ctx = c.getContext('2d');

  // Light cool-grey canopy fascia matching photos 2 & 3
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#cfd4da');
  grad.addColorStop(0.22, '#e8ebee');
  grad.addColorStop(0.84, '#dfe3e8');
  grad.addColorStop(1, '#9ca3af');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 160);

  // Crisp top & bottom trim moldings
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 1280, 8);
  ctx.fillRect(0, 20, 1280, 3);
  ctx.fillRect(0, 137, 1280, 3);
  ctx.fillRect(0, 150, 1280, 10);

  // Classic dark serif lettering "UNIVERSITAS YARSI"
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 84px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('UNIVERSITAS YARSI', 640, 80);

  const tex = finalize(c, { repeatX: 1, repeatY: 1 });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

/**
 * Vertical "RS YARSI" banner texture seen on the right edge of RS YARSI in photo 1.
 */
export function getRsYarsiVerticalSignTexture() {
  const key = 'rs_yarsi_vertical';
  if (cache.has(key)) return cache.get(key);

  const c = makeCanvas(192, 768);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 192, 768);

  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 176, 752);

  const chars = ['R', 'S', ' ', 'Y', 'A', 'R', 'S', 'I'];
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 96, 86 + idx * 84);
  });

  const tex = finalize(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

/**
 * Horizontal open-deck texture for the white multi-story campus parking building (photo 2).
 */
export function getParkingDeckTexture() {
  const key = 'yarsi_parking_deck';
  if (cache.has(key)) return cache.get(key);

  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#eef1f5';
  ctx.fillRect(0, 0, 512, 512);

  const decks = 7;
  const dh = 512 / decks;
  for (let i = 0; i < decks; i++) {
    const y = i * dh;
    // Open dark gap between concrete parapets
    ctx.fillStyle = '#1e242c';
    ctx.fillRect(0, y + 10, 512, dh * 0.42);
    // White parapet slab
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, y + dh * 0.52, 512, dh * 0.48);
    // Subtle lower shadow
    ctx.fillStyle = 'rgba(15,23,42,0.12)';
    ctx.fillRect(0, y + dh - 4, 512, 4);
  }

  const tex = finalize(c, { repeatX: 1, repeatY: 1 });
  cache.set(key, tex);
  return tex;
}
