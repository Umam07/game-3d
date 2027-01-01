import * as THREE from 'three';

function makeBusLedTexture(text = '2 • PULOGADUNG - MONAS') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 34px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWheel(radius = 0.34, width = 0.22) {
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.9 }),
  );
  wheel.rotation.z = Math.PI / 2;
  wheel.castShadow = true;

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.35, metalness: 0.7 }),
  );
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);
  return wheel;
}

/**
 * Shared helper for motorbike / ojol silhouette (facing +Z).
 */
function buildMotorbikeBase({ bodyColor = 0xdc2626, withOjolRider = false } = {}) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.4, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });

  // Wheels
  const frontW = makeWheel(0.28, 0.14);
  frontW.position.set(0, 0.28, 0.72);
  const rearW = makeWheel(0.28, 0.16);
  rearW.position.set(0, 0.28, -0.68);
  group.add(frontW, rearW);

  // Chassis & front shield
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 1.3), bodyMat);
  frame.position.set(0, 0.54, 0);
  frame.castShadow = true;
  group.add(frame);

  const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.36), bodyMat);
  fairing.position.set(0, 0.78, 0.54);
  fairing.rotation.x = -0.22;
  fairing.castShadow = true;
  group.add(fairing);

  // Seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.82), darkMat);
  seat.position.set(0, 0.76, -0.24);
  group.add(seat);

  // Handlebar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), darkMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.08, 0.42);
  group.add(bar);

  // Headlight & tail light
  const headL = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.12, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
  );
  headL.position.set(0, 0.92, 0.7);
  group.add(headL);

  const tailL = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.09, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  tailL.position.set(0, 0.72, -0.66);
  group.add(tailL);

  if (withOjolRider) {
    // Iconic Indonesian Ojol driver wearing bright green jacket & green helmet!
    const ojolGreen = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6a67d, roughness: 0.7 });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.34), pantsMat);
    legs.position.set(0, 0.78, -0.05);
    group.add(legs);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.28), ojolGreen);
    torso.position.set(0, 1.24, -0.14);
    torso.rotation.x = 0.16;
    torso.castShadow = true;
    group.add(torso);

    // Shoulder reflective stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.07, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    stripe.position.set(0, 1.28, -0.14);
    stripe.rotation.x = 0.16;
    group.add(stripe);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skinMat);
    head.position.set(0, 1.66, -0.06);
    group.add(head);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), ojolGreen);
    helmet.position.set(0, 1.7, -0.08);
    helmet.castShadow = true;
    group.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.09, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }),
    );
    visor.position.set(0, 1.67, 0.08);
    group.add(visor);
  }

  return group;
}

/**
 * 1) Motor Ojol (Ojek Online) with iconic green jacket & helmet
 */
export function createOjolMotor() {
  const g = buildMotorbikeBase({ bodyColor: 0x16a34a, withOjolRider: true });
  g.name = 'veh_ojol';
  return g;
}

/**
 * 2) Motor Matic Harian (Daily Scooter)
 */
export function createRegularMotor({ color = 0xdc2626 } = {}) {
  const g = buildMotorbikeBase({ bodyColor: color, withOjolRider: false });
  g.name = 'veh_motor';
  return g;
}

/**
 * 3) Mobil Kota / MPV Kompak (Indonesian City Car, facing +Z)
 */
export function createCityCar({ color = 0xe2e8f0 } = {}) {
  const group = new THREE.Group();
  group.name = 'veh_mobil';

  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.18, metalness: 0.65 });

  // Lower chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 4.1), bodyMat);
  lower.position.y = 0.62;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 2.35), bodyMat);
  cabin.position.set(0, 1.2, -0.22);
  cabin.castShadow = true;
  group.add(cabin);

  // Windows wrap
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.44, 2.42), glassMat);
  windshield.position.set(0, 1.2, -0.22);
  group.add(windshield);

  // Wheels
  for (const [wx, wz] of [
    [-0.86, 1.26],
    [0.86, 1.26],
    [-0.86, -1.24],
    [0.86, -1.24],
  ]) {
    const w = makeWheel(0.34, 0.24);
    w.position.set(wx, 0.34, wz);
    group.add(w);
  }

  // Headlights & taillights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), hlMat);
    hl.position.set(sx, 0.72, 2.06);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.06), tlMat);
    tl.position.set(sx, 0.74, -2.06);
    group.add(hl, tl);
  }

  return group;
}

/**
 * 4) Bus TransJakarta (Iconic Blue & White Corridor Bus, facing +Z)
 */
export function createTransjakartaBus() {
  const group = new THREE.Group();
  group.name = 'veh_transjakarta';

  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0b4f8c, roughness: 0.4, metalness: 0.25 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

  const len = 10.6;
  const width = 2.5;
  const height = 3.15;

  // Lower blue skirt body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 1.15, len), blueMat);
  lower.position.y = 0.96;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Upper white cabin body
  const upper = new THREE.Mesh(new THREE.BoxGeometry(width, 1.75, len), whiteMat);
  upper.position.y = 2.38;
  upper.castShadow = true;
  upper.receiveShadow = true;
  group.add(upper);

  // Crisp blue roof accent
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.18, len - 0.1), blueMat);
  roof.position.y = height + 0.14;
  group.add(roof);

  // Rooftop AC units
  for (const az of [-2.4, 2.2]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 1.8), whiteMat);
    ac.position.set(0, height + 0.34, az);
    ac.castShadow = true;
    group.add(ac);
  }

  // Long dark side window strips
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 1.05, len - 1.1), glassMat);
  sideWin.position.set(0, 2.25, 0);
  group.add(sideWin);

  // Front windshield
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, 1.38, 0.08), glassMat);
  frontGlass.position.set(0, 2.15, len / 2 + 0.02);
  group.add(frontGlass);

  // Yellow LED route banner above windshield
  const led = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 0.38),
    new THREE.MeshBasicMaterial({ map: makeBusLedTexture('2 • PULOGADUNG - MONAS') }),
  );
  led.position.set(0, 2.98, len / 2 + 0.05);
  group.add(led);

  // High-platform side passenger door frame (left side facing Halte TransJakarta)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.95, 1.35), darkMat);
  door.position.set(-width / 2 - 0.02, 1.8, 0.8);
  group.add(door);

  // Wheels
  for (const [wx, wz] of [
    [-1.18, 3.25],
    [1.18, 3.25],
    [-1.18, -3.15],
    [1.18, -3.15],
  ]) {
    const w = makeWheel(0.46, 0.3);
    w.position.set(wx, 0.46, wz);
    group.add(w);
  }

  // Headlights & taillights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const sx of [-0.82, 0.82]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.06), hlMat);
    hl.position.set(sx, 0.88, len / 2 + 0.03);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.06), tlMat);
    tl.position.set(sx, 0.96, -len / 2 - 0.03);
    group.add(hl, tl);
  }

  return group;
}
