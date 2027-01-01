const CAMPUS_POS = { x: -135, z: 398 };

/**
 * Real-time dark-theme GPS Minimap (heading-up rotating map like Ojol/GTA)
 * Renders real OSM road polylines, Busway corridor, Universitas YARSI landmark,
 * live nearby traffic dots, and the player's green navigation arrow.
 */
export function createMinimap(canvasEl) {
  const ctx = canvasEl.getContext('2d');
  const W = canvasEl.width;
  const H = canvasEl.height;
  const cx = W / 2;
  const cy = H * 0.58;
  const SCALE = 0.62; // pixels per meter (~320m radius view)

  let roads = [];

  function setRoads(roadPolylines) {
    roads = (roadPolylines || []).map((r) => ({
      highway: r.highway,
      width: r.width,
      points: r.points,
    }));
  }

  function draw(playerState, trafficPoints = []) {
    ctx.clearRect(0, 0, W, H);

    // Dark map background
    ctx.fillStyle = '#131b26';
    ctx.fillRect(0, 0, W, H);

    const px = playerState.x;
    const pz = playerState.z;
    const heading = playerState.heading;

    // Heading-up transform: rotate world so player's forward vector points straight UP (-Y on canvas)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(heading - Math.PI);

    // Subtle city block grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    const gridStep = 50;
    const gx0 = Math.floor((px - 320) / gridStep) * gridStep;
    const gz0 = Math.floor((pz - 320) / gridStep) * gridStep;
    for (let x = gx0; x < px + 320; x += gridStep) {
      const sx = (x - px) * SCALE;
      ctx.beginPath();
      ctx.moveTo(sx, -300);
      ctx.lineTo(sx, 300);
      ctx.stroke();
    }
    for (let z = gz0; z < pz + 320; z += gridStep) {
      const sz = (z - pz) * SCALE;
      ctx.beginPath();
      ctx.moveTo(-300, sz);
      ctx.lineTo(300, sz);
      ctx.stroke();
    }

    // Draw OSM roads (minor first, major & busway on top)
    for (const r of roads) {
      const pts = r.points;
      if (!pts || pts.length < 2) continue;
      // Quick bbox cull around player
      const p0 = pts[0];
      if (Math.abs(p0.x - px) > 900 && Math.abs(p0.z - pz) > 900) continue;

      if (r.highway === 'busway') {
        ctx.strokeStyle = '#dc574f';
        ctx.lineWidth = 2.6;
      } else if (['trunk', 'primary', 'motorway'].includes(r.highway)) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4.2;
      } else if (['secondary', 'tertiary'].includes(r.highway)) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.6;
      } else {
        ctx.strokeStyle = '#2c394b';
        ctx.lineWidth = 1.4;
      }

      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const sx = (pts[i].x - px) * SCALE;
        const sz = (pts[i].z - pz) * SCALE;
        if (i === 0) ctx.moveTo(sx, sz);
        else ctx.lineTo(sx, sz);
      }
      ctx.stroke();
    }

    // Universitas YARSI landmark glow dot (red)
    const yx = (CAMPUS_POS.x - px) * SCALE;
    const yz = (CAMPUS_POS.z - pz) * SCALE;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.beginPath();
    ctx.arc(yx, yz, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(yx, yz, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Kosan Mahasiswa home pin (blue)
    const kx = (-172 - px) * SCALE;
    const kz = (526 - pz) * SCALE;
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(kx, kz, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Parked motorbike marker when walking on foot
    if (!playerState.isMounted && playerState.bikeX !== undefined) {
      const bx = (playerState.bikeX - px) * SCALE;
      const bz = (playerState.bikeZ - pz) * SCALE;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(bx - 3.5, bz - 3.5, 7, 7);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx - 3.5, bz - 3.5, 7, 7);
    }

    // Live nearby traffic blips
    ctx.fillStyle = '#facc15';
    for (const tp of trafficPoints) {
      const tx = (tp.x - px) * SCALE;
      const tz = (tp.z - pz) * SCALE;
      if (tx * tx + tz * tz > 150 * 150) continue;
      ctx.beginPath();
      ctx.arc(tx, tz, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Player green navigation arrow (centered, always pointing UP)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Tiny campus label badge inside minimap top-left
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(6, 6, 124, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('● YARSI · C. PUTIH  [M]', 11, 18);
  }

  /**
   * Wide North-up interactive overview map (toggled via [M] key).
   * Shows a broad ~1.3 km view of Cempaka Putih, Universitas YARSI, RS YARSI,
   * Kosan Mahasiswa, Busway Koridor 2, parked motorbike, and live traffic.
   */
  function drawExpanded(bigCanvas, playerState, trafficPoints = []) {
    if (!bigCanvas) return;
    const bctx = bigCanvas.getContext('2d');
    const BW = bigCanvas.width;
    const BH = bigCanvas.height;
    const bcx = BW / 2;
    const bcy = BH / 2;
    const BIG_SCALE = 0.52; // ~1460m x 1000m visible area

    bctx.clearRect(0, 0, BW, BH);
    bctx.fillStyle = '#0f172a';
    bctx.fillRect(0, 0, BW, BH);

    const px = playerState.x;
    const pz = playerState.z;

    // Subtle 100m coordinate grid
    bctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    bctx.lineWidth = 1;
    const step = 100;
    const gx0 = Math.floor((px - BW / (2 * BIG_SCALE)) / step) * step;
    const gx1 = px + BW / (2 * BIG_SCALE);
    const gz0 = Math.floor((pz - BH / (2 * BIG_SCALE)) / step) * step;
    const gz1 = pz + BH / (2 * BIG_SCALE);

    for (let x = gx0; x <= gx1; x += step) {
      const sx = bcx + (x - px) * BIG_SCALE;
      bctx.beginPath();
      bctx.moveTo(sx, 0);
      bctx.lineTo(sx, BH);
      bctx.stroke();
    }
    for (let z = gz0; z <= gz1; z += step) {
      const sz = bcy + (z - pz) * BIG_SCALE;
      bctx.beginPath();
      bctx.moveTo(0, sz);
      bctx.lineTo(BW, sz);
      bctx.stroke();
    }

    // Draw OSM roads (North-up: +X east = right, +Z south = down)
    for (const r of roads) {
      const pts = r.points;
      if (!pts || pts.length < 2) continue;
      if (r.highway === 'busway') {
        bctx.strokeStyle = '#ef4444';
        bctx.lineWidth = 3.2;
      } else if (['trunk', 'primary', 'motorway'].includes(r.highway)) {
        bctx.strokeStyle = '#38bdf8';
        bctx.lineWidth = 4.6;
      } else if (['secondary', 'tertiary'].includes(r.highway)) {
        bctx.strokeStyle = '#94a3b8';
        bctx.lineWidth = 2.8;
      } else {
        bctx.strokeStyle = '#334155';
        bctx.lineWidth = 1.4;
      }

      bctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const sx = bcx + (pts[i].x - px) * BIG_SCALE;
        const sz = bcy + (pts[i].z - pz) * BIG_SCALE;
        if (i === 0) bctx.moveTo(sx, sz);
        else bctx.lineTo(sx, sz);
      }
      bctx.stroke();
    }

    // Live traffic dots
    bctx.fillStyle = '#facc15';
    for (const tp of trafficPoints) {
      const tx = bcx + (tp.x - px) * BIG_SCALE;
      const tz = bcy + (tp.z - pz) * BIG_SCALE;
      if (tx < -10 || tx > BW + 10 || tz < -10 || tz > BH + 10) continue;
      bctx.beginPath();
      bctx.arc(tx, tz, 2.4, 0, Math.PI * 2);
      bctx.fill();
    }

    // Helper for labeled landmark pins
    function drawPin(wx, wz, color, label) {
      const sx = bcx + (wx - px) * BIG_SCALE;
      const sz = bcy + (wz - pz) * BIG_SCALE;
      bctx.fillStyle = color;
      bctx.beginPath();
      bctx.arc(sx, sz, 6.5, 0, Math.PI * 2);
      bctx.fill();
      bctx.strokeStyle = '#ffffff';
      bctx.lineWidth = 2;
      bctx.stroke();

      bctx.font = 'bold 11px sans-serif';
      const tw = bctx.measureText(label).width;
      bctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      bctx.fillRect(sx + 10, sz - 9, tw + 10, 18);
      bctx.strokeStyle = 'rgba(255,255,255,0.16)';
      bctx.lineWidth = 1;
      bctx.strokeRect(sx + 10, sz - 9, tw + 10, 18);
      bctx.fillStyle = '#f8fafc';
      bctx.fillText(label, sx + 15, sz + 4);
    }

    drawPin(CAMPUS_POS.x, CAMPUS_POS.z, '#ef4444', 'Universitas YARSI');
    drawPin(-86, 408, '#f97316', 'RS YARSI');
    drawPin(-160, 336, '#3b82f6', 'Halte YARSI');
    drawPin(-172, 526, '#0ea5e9', 'Kosan Mahasiswa');

    // Parked motorbike marker when on foot
    if (!playerState.isMounted && playerState.bikeX !== undefined) {
      const bx = bcx + (playerState.bikeX - px) * BIG_SCALE;
      const bz = bcy + (playerState.bikeZ - pz) * BIG_SCALE;
      bctx.fillStyle = '#22c55e';
      bctx.fillRect(bx - 5, bz - 5, 10, 10);
      bctx.strokeStyle = '#ffffff';
      bctx.lineWidth = 1.6;
      bctx.strokeRect(bx - 5, bz - 5, 10, 10);
    }

    // Player directional green arrow (rotated to real compass heading in North-up view)
    // Heading 0 = +Z (south/down), PI = -Z (north/up), +PI/2 = +X (east/right)
    bctx.save();
    bctx.translate(bcx, bcy);
    bctx.rotate(Math.PI - playerState.heading);
    bctx.fillStyle = '#22c55e';
    bctx.strokeStyle = '#ffffff';
    bctx.lineWidth = 2.2;
    bctx.beginPath();
    bctx.moveTo(0, -12);
    bctx.lineTo(8, 9);
    bctx.lineTo(0, 4);
    bctx.lineTo(-8, 9);
    bctx.closePath();
    bctx.fill();
    bctx.stroke();
    bctx.restore();

    // Distance to Universitas YARSI & North compass badge
    const distYarsi = Math.round(Math.hypot(CAMPUS_POS.x - px, CAMPUS_POS.z - pz));
    bctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    bctx.fillRect(12, 12, 185, 26);
    bctx.fillStyle = '#e2e8f0';
    bctx.font = 'bold 12px sans-serif';
    bctx.fillText(`Jarak ke YARSI: ${distYarsi} m`, 22, 29);

    // Compass N indicator top-right
    bctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    bctx.beginPath();
    bctx.arc(BW - 28, 28, 16, 0, Math.PI * 2);
    bctx.fill();
    bctx.strokeStyle = 'rgba(255,255,255,0.22)';
    bctx.lineWidth = 1.2;
    bctx.stroke();
    bctx.fillStyle = '#f87171';
    bctx.font = 'bold 13px sans-serif';
    bctx.textAlign = 'center';
    bctx.fillText('U', BW - 28, 33);
    bctx.textAlign = 'left';
  }

  return { setRoads, draw, drawExpanded };
}
