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
    ctx.fillRect(6, 6, 98, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('● YARSI · C. PUTIH', 11, 18);
  }

  return { setRoads, draw };
}
