const LANDMARKS = {
  yarsi: { x: -135, z: 398, color: '#ef4444', label: 'Universitas YARSI' },
  rsYarsi: { x: -86, z: 408, color: '#f97316', label: 'RS YARSI' },
  halte: { x: -161, z: 334, color: '#3b82f6', label: 'Halte YARSI' },
  kosan: { x: -172, z: 526, color: '#0ea5e9', label: 'Kosan Mahasiswa' },
};

/**
 * 60 FPS GPU-accelerated GPS Minimap & Wide Overview Map ([M]):
 * - Pre-renders all 1,000+ OSM road polylines ONCE onto a high-res offscreen canvas
 *   so rotating while turning takes < 0.15 ms per frame (zero lag!).
 * - Supports interactive zoom in the wide [M] map overlay.
 */
export function createMinimap(canvasEl) {
  const ctx = canvasEl.getContext('2d');
  const W = canvasEl.width;
  const H = canvasEl.height;
  const cx = W / 2;
  const cy = H * 0.58;
  const SCALE = 0.65; // pixels per meter on corner minimap

  // Offscreen cached road map buffer
  let roadCanvas = null;
  let bufOriginX = 0;
  let bufOriginZ = 0;
  let bufScale = 1; // pixels per meter inside roadCanvas
  let bufWorldW = 1;
  let bufWorldH = 1;

  function setRoads(roadPolylines) {
    const list = roadPolylines || [];
    if (list.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const r of list) {
      for (const p of r.points || []) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
    }
    if (!Number.isFinite(minX)) return;

    const pad = 160;
    minX -= pad;
    maxX += pad;
    minZ -= pad;
    maxZ += pad;

    const worldW = Math.max(200, maxX - minX);
    const worldH = Math.max(200, maxZ - minZ);
    const MAX_DIM = 2048;
    bufScale = Math.min(MAX_DIM / worldW, MAX_DIM / worldH, 1.35);

    const cw = Math.max(256, Math.ceil(worldW * bufScale));
    const ch = Math.max(256, Math.ceil(worldH * bufScale));

    roadCanvas = document.createElement('canvas');
    roadCanvas.width = cw;
    roadCanvas.height = ch;
    const rctx = roadCanvas.getContext('2d');

    bufOriginX = minX;
    bufOriginZ = minZ;
    bufWorldW = cw / bufScale;
    bufWorldH = ch / bufScale;

    // Clean dark slate cartographic base
    rctx.fillStyle = '#0c1322';
    rctx.fillRect(0, 0, cw, ch);

    // Subtle 50m city grid baked once
    rctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
    rctx.lineWidth = 1;
    const gStep = 50;
    for (let x = Math.ceil(minX / gStep) * gStep; x <= maxX; x += gStep) {
      const sx = (x - minX) * bufScale;
      rctx.beginPath();
      rctx.moveTo(sx, 0);
      rctx.lineTo(sx, ch);
      rctx.stroke();
    }
    for (let z = Math.ceil(minZ / gStep) * gStep; z <= maxZ; z += gStep) {
      const sz = (z - minZ) * bufScale;
      rctx.beginPath();
      rctx.moveTo(0, sz);
      rctx.lineTo(cw, sz);
      rctx.stroke();
    }

    // Group roads by hierarchy so major roads & busway always draw cleanly on top
    const tiers = [
      { filter: (h) => !['trunk', 'primary', 'motorway', 'secondary', 'tertiary', 'busway'].includes(h), color: '#243247', width: 2.0 },
      { filter: (h) => ['secondary', 'tertiary'].includes(h), color: '#5b6e87', width: 3.6 },
      { filter: (h) => ['trunk', 'primary', 'motorway'].includes(h), color: '#1e3a5f', width: 7.4 },
      { filter: (h) => ['trunk', 'primary', 'motorway'].includes(h), color: '#38bdf8', width: 4.8 },
      { filter: (h) => h === 'busway', color: '#ef4444', width: 3.4 },
    ];

    rctx.lineCap = 'round';
    rctx.lineJoin = 'round';

    for (const tier of tiers) {
      rctx.strokeStyle = tier.color;
      rctx.lineWidth = tier.width;
      rctx.beginPath();
      for (const r of list) {
        if (!tier.filter(r.highway)) continue;
        const pts = r.points;
        if (!pts || pts.length < 2) continue;
        rctx.moveTo((pts[0].x - minX) * bufScale, (pts[0].z - minZ) * bufScale);
        for (let i = 1; i < pts.length; i++) {
          rctx.lineTo((pts[i].x - minX) * bufScale, (pts[i].z - minZ) * bufScale);
        }
      }
      rctx.stroke();
    }
  }

  /**
   * 60 FPS corner heading-up minimap (single drawImage blit — zero turning lag!).
   */
  function draw(playerState, trafficPoints = [], gpsState = null) {
    ctx.fillStyle = '#0c1322';
    ctx.fillRect(0, 0, W, H);

    const px = playerState.x;
    const pz = playerState.z;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(playerState.heading - Math.PI);

    // 1. Blit pre-rendered OSM road map in a single GPU-accelerated call!
    if (roadCanvas) {
      const dx = (bufOriginX - px) * SCALE;
      const dz = (bufOriginZ - pz) * SCALE;
      ctx.drawImage(roadCanvas, dx, dz, bufWorldW * SCALE, bufWorldH * SCALE);
    }

    // 1b. Glowing GPS street route on corner minimap
    if (gpsState && gpsState.active && gpsState.path && gpsState.path.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo((gpsState.path[0].x - px) * SCALE, (gpsState.path[0].z - pz) * SCALE);
      for (let i = 1; i < gpsState.path.length; i++) {
        ctx.lineTo((gpsState.path[i].x - px) * SCALE, (gpsState.path[i].z - pz) * SCALE);
      }
      ctx.stroke();

      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Landmark dots (YARSI, Halte, Kosan)
    const drawDot = (wx, wz, color, r = 4.2) => {
      const sx = (wx - px) * SCALE;
      const sz = (wz - pz) * SCALE;
      if (sx * sx + sz * sz > 175 * 175) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, sz, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    };
    drawDot(LANDMARKS.yarsi.x, LANDMARKS.yarsi.z, LANDMARKS.yarsi.color, 5.0);
    drawDot(LANDMARKS.halte.x, LANDMARKS.halte.z, LANDMARKS.halte.color, 3.8);
    drawDot(LANDMARKS.kosan.x, LANDMARKS.kosan.z, LANDMARKS.kosan.color, 4.0);

    // 2b. Pulsing GPS destination ring
    if (gpsState && gpsState.active && gpsState.target) {
      const gx = (gpsState.target.x - px) * SCALE;
      const gz = (gpsState.target.z - pz) * SCALE;
      const rPulse = 6.5 + Math.sin(performance.now() * 0.007) * 2.2;
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gz, rPulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Parked motorbike square when walking
    if (!playerState.isMounted && playerState.bikeX !== undefined) {
      const bx = (playerState.bikeX - px) * SCALE;
      const bz = (playerState.bikeZ - pz) * SCALE;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(bx - 3.2, bz - 3.2, 6.4, 6.4);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx - 3.2, bz - 3.2, 6.4, 6.4);
    }

    // 4. Nearby live traffic dots
    ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
    for (let i = 0; i < trafficPoints.length; i++) {
      const tp = trafficPoints[i];
      const tx = (tp.x - px) * SCALE;
      const tz = (tp.z - pz) * SCALE;
      if (tx * tx + tz * tz > 155 * 155) continue;
      ctx.fillRect(tx - 1.5, tz - 1.5, 3, 3);
    }

    ctx.restore();

    // 5. Player navigation arrow (always centered & pointing UP)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Wide North-up Overview Map ([M] modal) — also uses the fast pre-rendered road buffer!
   */
  function drawExpanded(bigCanvas, playerState, trafficPoints = [], { zoom = 1.0, gpsState = null } = {}) {
    if (!bigCanvas) return;
    const bctx = bigCanvas.getContext('2d');
    const BW = bigCanvas.width;
    const BH = bigCanvas.height;
    const bcx = BW / 2;
    const bcy = BH / 2;
    const BIG_SCALE = 0.54 * zoom;

    bctx.fillStyle = '#0b1120';
    bctx.fillRect(0, 0, BW, BH);

    const px = playerState.x;
    const pz = playerState.z;

    // 1. Single-blit pre-rendered OSM road network (North-up)
    if (roadCanvas) {
      const dx = bcx + (bufOriginX - px) * BIG_SCALE;
      const dz = bcy + (bufOriginZ - pz) * BIG_SCALE;
      bctx.drawImage(roadCanvas, dx, dz, bufWorldW * BIG_SCALE, bufWorldH * BIG_SCALE);
    }

    // 1b. Glowing GPS route polyline on wide [M] map
    if (gpsState && gpsState.active && gpsState.path && gpsState.path.length > 1) {
      bctx.save();
      bctx.lineCap = 'round';
      bctx.lineJoin = 'round';
      bctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      bctx.lineWidth = 8.5;
      bctx.beginPath();
      bctx.moveTo(bcx + (gpsState.path[0].x - px) * BIG_SCALE, bcy + (gpsState.path[0].z - pz) * BIG_SCALE);
      for (let i = 1; i < gpsState.path.length; i++) {
        bctx.lineTo(bcx + (gpsState.path[i].x - px) * BIG_SCALE, bcy + (gpsState.path[i].z - pz) * BIG_SCALE);
      }
      bctx.stroke();

      bctx.strokeStyle = '#22d3ee';
      bctx.lineWidth = 3.2;
      bctx.stroke();
      bctx.restore();
    }

    // 2. Live traffic dots
    bctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
    for (let i = 0; i < trafficPoints.length; i++) {
      const tp = trafficPoints[i];
      const tx = bcx + (tp.x - px) * BIG_SCALE;
      const tz = bcy + (tp.z - pz) * BIG_SCALE;
      if (tx < -8 || tx > BW + 8 || tz < -8 || tz > BH + 8) continue;
      bctx.beginPath();
      bctx.arc(tx, tz, 2.3, 0, Math.PI * 2);
      bctx.fill();
    }

    // 2b. Pulsing GPS waypoint target on wide [M] map
    if (gpsState && gpsState.active && gpsState.target) {
      const gx = bcx + (gpsState.target.x - px) * BIG_SCALE;
      const gz = bcy + (gpsState.target.z - pz) * BIG_SCALE;
      const pulse = 12 + Math.sin(performance.now() * 0.006) * 4;
      bctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      bctx.lineWidth = 2.2;
      bctx.beginPath();
      bctx.arc(gx, gz, pulse, 0, Math.PI * 2);
      bctx.stroke();

      bctx.fillStyle = '#22d3ee';
      bctx.beginPath();
      bctx.arc(gx, gz, 5, 0, Math.PI * 2);
      bctx.fill();
    }

    // 3. Clean labeled landmark pins
    function drawPin({ x, z, color, label }) {
      const sx = bcx + (x - px) * BIG_SCALE;
      const sz = bcy + (z - pz) * BIG_SCALE;
      if (sx < -80 || sx > BW + 80 || sz < -40 || sz > BH + 40) return;

      // Soft outer halo
      bctx.fillStyle = `${color}33`;
      bctx.beginPath();
      bctx.arc(sx, sz, 11, 0, Math.PI * 2);
      bctx.fill();

      // Core pin
      bctx.fillStyle = color;
      bctx.beginPath();
      bctx.arc(sx, sz, 5.5, 0, Math.PI * 2);
      bctx.fill();
      bctx.strokeStyle = '#ffffff';
      bctx.lineWidth = 1.8;
      bctx.stroke();

      // Minimalist pill label
      bctx.font = '600 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      const tw = bctx.measureText(label).width;
      const lx = sx + 10;
      const ly = sz - 10;
      const lw = tw + 14;
      const lh = 20;
      bctx.fillStyle = 'rgba(11, 17, 32, 0.88)';
      bctx.beginPath();
      bctx.roundRect(lx, ly, lw, lh, 6);
      bctx.fill();
      bctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      bctx.lineWidth = 1;
      bctx.stroke();
      bctx.fillStyle = '#f1f5f9';
      bctx.fillText(label, lx + 7, sz + 3.5);
    }

    drawPin(LANDMARKS.yarsi);
    drawPin(LANDMARKS.rsYarsi);
    drawPin(LANDMARKS.halte);
    drawPin(LANDMARKS.kosan);

    // 4. Parked motorbike marker when on foot
    if (!playerState.isMounted && playerState.bikeX !== undefined) {
      const bx = bcx + (playerState.bikeX - px) * BIG_SCALE;
      const bz = bcy + (playerState.bikeZ - pz) * BIG_SCALE;
      bctx.fillStyle = '#22c55e';
      bctx.fillRect(bx - 4.5, bz - 4.5, 9, 9);
      bctx.strokeStyle = '#ffffff';
      bctx.lineWidth = 1.6;
      bctx.strokeRect(bx - 4.5, bz - 4.5, 9, 9);
    }

    // 5. Player radar pulse + green directional arrow
    const pulseR = 14 + Math.sin(performance.now() * 0.005) * 4;
    bctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
    bctx.lineWidth = 1.5;
    bctx.beginPath();
    bctx.arc(bcx, bcy, pulseR, 0, Math.PI * 2);
    bctx.stroke();

    bctx.save();
    bctx.translate(bcx, bcy);
    bctx.rotate(Math.PI - playerState.heading);
    bctx.fillStyle = '#22c55e';
    bctx.strokeStyle = '#ffffff';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(0, -11);
    bctx.lineTo(7.5, 8.5);
    bctx.lineTo(0, 4);
    bctx.lineTo(-7.5, 8.5);
    bctx.closePath();
    bctx.fill();
    bctx.stroke();
    bctx.restore();

    // 6. Scale bar (100 m) bottom-left
    const barPx = 100 * BIG_SCALE;
    bctx.fillStyle = 'rgba(11, 17, 32, 0.78)';
    bctx.beginPath();
    bctx.roundRect(14, BH - 36, barPx + 24, 22, 6);
    bctx.fill();
    bctx.strokeStyle = 'rgba(248, 250, 252, 0.75)';
    bctx.lineWidth = 1.8;
    bctx.beginPath();
    bctx.moveTo(26, BH - 21);
    bctx.lineTo(26 + barPx, BH - 21);
    bctx.stroke();
    bctx.fillStyle = '#cbd5e1';
    bctx.font = '600 10px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    bctx.fillText('100 m', 26, BH - 25);

    // 7. Minimalist North compass badge top-right
    bctx.fillStyle = 'rgba(11, 17, 32, 0.85)';
    bctx.beginPath();
    bctx.arc(BW - 28, 28, 16, 0, Math.PI * 2);
    bctx.fill();
    bctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    bctx.lineWidth = 1;
    bctx.stroke();
    bctx.fillStyle = '#f87171';
    bctx.font = '700 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    bctx.textAlign = 'center';
    bctx.fillText('U', BW - 28, 32.5);
    bctx.textAlign = 'left';
  }

  function screenToWorld(bigCanvas, clientX, clientY, playerState, { zoom = 1.0 } = {}) {
    const rect = bigCanvas.getBoundingClientRect();
    const scaleX = bigCanvas.width / (rect.width || 1);
    const scaleY = bigCanvas.height / (rect.height || 1);
    const cxClick = (clientX - rect.left) * scaleX;
    const cyClick = (clientY - rect.top) * scaleY;
    const BIG_SCALE = 0.54 * zoom;
    return {
      x: playerState.x + (cxClick - bigCanvas.width / 2) / BIG_SCALE,
      z: playerState.z + (cyClick - bigCanvas.height / 2) / BIG_SCALE,
    };
  }

  function getDistanceToYarsi(playerState) {
    return Math.round(Math.hypot(LANDMARKS.yarsi.x - playerState.x, LANDMARKS.yarsi.z - playerState.z));
  }

  return { setRoads, draw, drawExpanded, screenToWorld, getDistanceToYarsi };
}
