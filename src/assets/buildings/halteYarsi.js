import * as THREE from 'three';

/**
 * Halte Bus TransJakarta "Halte YARSI" (Median Island BRT + JPO Lengkap).
 * - Satuan meter, pusat platform di (0, 0, 0), lebar platform 3.8 m (pas di antara 2 lajur Busway Koridor 2!).
 * - Sisi depan (+Z) menghadap lajur Busway Timur, sisi belakang (-Z) menghadap lajur Busway Barat (menghadap Kampus YARSI).
 * - Dilengkapi pintu kaca BRT otomatis yang terbuka saat bus berhenti, gate tap-in JakLingko,
 *   papan LED rute, menara lift, serta JPO lengkap menyeberangi Jl. Letjen Suprapto hingga tangga turun ke trotoar kedua sisi.
 */
export function createHalteYarsi() {
  const H = new THREE.Group();
  H.name = 'halte_transjakarta_yarsi';

  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  const white = std(0xeae8e4, { roughness: 0.42 });
  const whiteDouble = std(0xeae8e4, { roughness: 0.42, side: THREE.DoubleSide });
  const concrete = std(0x9a9894, { roughness: 0.85 });
  const dark = std(0x2d323a, { metalness: 0.55, roughness: 0.45 });
  const steel = std(0x475569, { metalness: 0.65, roughness: 0.35 });
  const chrome = std(0xd4dae2, { metalness: 0.82, roughness: 0.22 });
  const wood = std(0xb07845, { roughness: 0.72 });
  const blue = std(0x164ea6, { roughness: 0.4 });
  const yellow = std(0xfacc15, { roughness: 0.65 });
  const red = std(0xdc2626, { roughness: 0.45 });
  const glow = std(0xffe0b2, { emissive: 0xffb866, emissiveIntensity: 1.15 });
  const greenLed = std(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 1.4 });
  const glass = std(0xbfd8e4, {
    transparent: true,
    opacity: 0.28,
    metalness: 0.25,
    roughness: 0.08,
    depthWrite: false,
  });

  function add(geo, mat, x, y, z, parent = H) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = !mat.transparent;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (w, h, d, mat, x, y, z, p = H) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p);

  // Ekstrusi profil 2D (tampak samping-depan) ke arah Z
  function slab(pts, depth, mat, z, bevel = 0.14) {
    const s = new THREE.Shape();
    pts.forEach((p, i) =>
      i
        ? p.length > 2
          ? s.quadraticCurveTo(p[2], p[3], p[0], p[1])
          : s.lineTo(p[0], p[1])
        : s.moveTo(p[0], p[1]),
    );
    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 16,
    });
    return add(geo, mat, 0, 0, z);
  }

  function makeSignMesh(text, w, h, { bg = '#f4f3ef', fg = '#163a75', sub = '' } = {}) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = Math.max(64, Math.round((512 * h) / w));
    const k = cv.getContext('2d');
    k.fillStyle = bg;
    k.fillRect(0, 0, cv.width, cv.height);
    k.fillStyle = fg;
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    if (sub) {
      k.font = `bold ${Math.min(cv.height * 0.4, 56)}px sans-serif`;
      k.fillText(text, 256, cv.height * 0.38, 480);
      k.font = `bold ${Math.min(cv.height * 0.24, 30)}px sans-serif`;
      k.fillStyle = '#93c5fd';
      k.fillText(sub, 256, cv.height * 0.74, 480);
    } else {
      k.font = `bold ${Math.min(cv.height * 0.58, 78)}px sans-serif`;
      k.fillText(text, 256, cv.height / 2, 480);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 });
  }

  // =========================================================================
  // 1. PLATFORM BETON MEDIAN ISLAND (lebar 3.8 m -> aman di antara 2 busway!)
  // =========================================================================
  box(48, 1.15, 3.8, concrete, -1, 0.425, 0); // fondasi menapak kuat hingga y=-0.15
  // Strip bumper gelap & garis kuning taktil keselamatan di kedua tepi peron
  for (const s of [-1, 1]) {
    box(48, 0.16, 0.12, dark, -1, 0.94, s * 1.92);
    box(46, 0.025, 0.16, yellow, -1, 1.012, s * 1.72);
  }
  // Lantai ubin platform yang lebih cerah di bagian tengah
  box(46.5, 0.03, 3.2, std(0xd8d5ce, { roughness: 0.7 }), -1, 1.01, 0);

  // =========================================================================
  // 2. ATAP UTAMA MELAYANG + RANGKA SKULPTURAL KANAN + TANGGA
  // =========================================================================
  // Atap cukup tinggi (y = 6.85–9.8 m) sehingga overhang 6.2 m aman jauh di atas atap bus (3.65 m)
  slab(
    [
      [-23, 7.0],
      [19, 8.0],
      [23, 8.9, 22.5, 8.0],
      [23.2, 9.4],
      [17, 9.6],
      [-22, 7.9],
      [-23, 7.0, -24, 7.4],
    ],
    6.2,
    white,
    -3.1,
    0.22,
  );
  // Plafon LED hangat di bawah atap
  box(39, 0.14, 3.4, glow, -3, 6.8, 0);
  // Lis biru khas TransJakarta di sekeliling fascia atap
  for (const s of [-1, 1]) {
    box(41, 0.22, 0.1, blue, -2, 7.15, s * 3.16);
  }

  // Rangka ujung kanan yang miring (skulptural khas halte modern Jakarta)
  [1.55, -1.95].forEach((z) =>
    slab(
      [
        [12, 1],
        [19.5, 1],
        [22.5, 7],
        [23, 7.8, 23, 7],
        [12, 7.4],
      ],
      0.38,
      white,
      z,
      0.1,
    ),
  );
  slab(
    [
      [19.5, 1],
      [20.8, 1],
      [26.2, 7.5],
      [25, 8.7, 27.0, 8.7],
      [17, 8.2],
      [17, 7.4],
      [23.8, 7.8],
      [24.2, 7.1, 24.8, 7.7],
    ],
    3.8,
    white,
    -1.9,
    0.16,
  );

  // Tangga akses ujung kanan + railing
  for (let i = 0; i < 5; i++) {
    box(0.8, 1 - i * 0.2, 3.2, concrete, 23.4 + i * 0.8, (1 - i * 0.2) / 2, 0);
  }
  [-1.5, 1.5].forEach((z) => {
    const r = box(4.3, 0.08, 0.08, dark, 25, 1.55, z);
    r.rotation.z = -0.245;
  });

  // =========================================================================
  // 3. PANEL KISI-KISI BERMOTIF & SIRIP PUTIH MELENGKUNG (KEDUA SISI)
  // =========================================================================
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x2 = c.getContext('2d');
  x2.strokeStyle = '#e8e6e2';
  x2.lineWidth = 7;
  x2.beginPath();
  [
    [32, 0],
    [0, 32],
    [64, 32],
    [32, 64],
  ].forEach(([a, b]) => {
    x2.moveTo(a + 32, b);
    x2.arc(a, b, 32, 0, Math.PI * 2);
  });
  x2.stroke();
  const latticeTex = new THREE.CanvasTexture(c);
  latticeTex.wrapS = latticeTex.wrapT = THREE.RepeatWrapping;
  latticeTex.repeat.set(3, 9);
  latticeTex.colorSpace = THREE.SRGBColorSpace;
  const lattice = std(0xffffff, {
    map: latticeTex,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });

  const finGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.0, 14, 1, true, -0.9, 1.8);
  for (const s of [-1, 1]) {
    [-11, -3, 10.5].forEach((x) => add(new THREE.PlaneGeometry(1.7, 5.7), lattice, x, 3.88, s * 1.88));
    for (let x = -20; x <= 4; x += 1.2) {
      const f = add(finGeo, whiteDouble, x, 5.65, s * 1.45);
      if (s < 0) f.rotation.y = Math.PI;
    }
  }

  // =========================================================================
  // 4. INTERIOR LENGKAP: TIANG KAYU, PINTU KACA BRT OTOMATIS, BANGKU, GATE TAP-IN, LOKET
  // =========================================================================
  for (let x = -21; x <= 12; x += 4.125) {
    box(0.22, 5.8, 0.22, wood, x, 3.9, 1.52);
    box(0.22, 5.8, 0.22, wood, x, 3.9, -1.52);
    // Bangku kayu di tengah peron (menghadap kedua lajur busway)
    if (x >= -17 && x <= 8) {
      box(2.0, 0.12, 0.65, wood, x + 2.0, 1.48, 0);
      box(0.1, 0.48, 0.55, dark, x + 1.2, 1.24, 0);
      box(0.1, 0.48, 0.55, dark, x + 2.8, 1.24, 0);
    }
  }

  // Dinding kaca & Pintu Kaca BRT Otomatis (Platform Screen Doors) di KEDUA sisi (+Z dan -Z)
  const slidingDoors = [];
  for (const s of [-1, 1]) {
    const zDoor = s * 1.78;
    for (let x = -19; x <= 9; x += 3.5) {
      // Tiang & kusen atas pintu
      box(0.12, 2.8, 0.12, dark, x - 1.7, 2.4, zDoor);
      box(3.45, 0.14, 0.14, white, x, 3.82, zDoor);
      box(1.1, 0.2, 0.12, blue, x, 4.18, s * 1.68);

      // 2 daun pintu kaca geser (kiri & kanan) yang bisa membuka otomatis!
      const doorL = new THREE.Group();
      doorL.position.set(x - 0.65, 2.38, zDoor);
      box(1.25, 2.55, 0.05, glass, 0, 0, 0, doorL);
      box(1.25, 0.12, 0.06, red, 0, -0.35, 0, doorL); // strip keselamatan merah
      H.add(doorL);

      const doorR = new THREE.Group();
      doorR.position.set(x + 0.65, 2.38, zDoor);
      box(1.25, 2.55, 0.05, glass, 0, 0, 0, doorR);
      box(1.25, 0.12, 0.06, red, 0, -0.35, 0, doorR);
      H.add(doorR);

      slidingDoors.push({
        doorL,
        doorR,
        closedXL: x - 0.65,
        closedXR: x + 0.65,
      });
    }
  }

  // Gate Tap-In JakLingko (di sisi kanan dekat tangga & sisi kiri dekat lift/JPO)
  for (const gx of [15.5, -21.8]) {
    for (const gz of [-0.95, 0.0, 0.95]) {
      box(0.9, 1.02, 0.22, chrome, gx, 1.51, gz);
      box(0.24, 0.04, 0.18, greenLed, gx, 2.04, gz);
    }
  }

  // Loket petugas / pos keamanan kaca di sisi kanan (x = 18.5)
  box(2.6, 2.5, 1.9, white, 18.2, 2.25, 0);
  box(2.65, 1.1, 1.94, glass, 18.2, 2.65, 0);
  box(2.7, 0.25, 2.0, blue, 18.2, 3.45, 0);

  // Papan LED Rute Digital di dalam halte & Totem Peta Koridor
  const ledMat = makeSignMesh('2 · PULOGADUNG ↔ MONAS', 4.2, 0.72, {
    bg: '#090d16',
    fg: '#fbbf24',
    sub: 'HALTE YARSI · BUS BERHENTI 5 DETIK',
  });
  const ledBoard = add(new THREE.BoxGeometry(4.2, 0.72, 0.16), dark, -5, 5.4, 0);
  add(new THREE.PlaneGeometry(4.0, 0.64), ledMat, 0, 0, 0.09, ledBoard);
  const ledBack = add(new THREE.PlaneGeometry(4.0, 0.64), ledMat, 0, 0, -0.09, ledBoard);
  ledBack.rotation.y = Math.PI;

  // Papan nama luar "Halte YARSI" & "Bus Kota" di kedua sisi (+Z dan -Z)
  const signHalteMat = makeSignMesh('Halte YARSI', 5, 1);
  const signBusMat = makeSignMesh('Bus Kota', 3.4, 1.4);
  for (const s of [-1, 1]) {
    const sh = add(new THREE.PlaneGeometry(5, 1), signHalteMat, 7.2, 5.75, s * 1.98);
    const sb = add(new THREE.PlaneGeometry(3.4, 1.4), signBusMat, 16.0, 5.4, s * 1.98);
    if (s < 0) {
      sh.rotation.y = Math.PI;
      sb.rotation.y = Math.PI;
    }
  }

  // =========================================================================
  // 5. MENARA LIFT & PENGHUBUNG HALTE
  // =========================================================================
  [
    [-28.5, -1.5],
    [-25.5, -1.5],
    [-28.5, 1.5],
    [-25.5, 1.5],
  ].forEach(([x, z]) => box(0.28, 11.5, 0.28, dark, x, 5.75, z));
  for (let y = 1; y <= 11.5; y += 2.75) box(3.3, 0.22, 3.3, white, -27, y, 0);
  box(2.8, 10.2, 2.8, glass, -27, 6.2, 0);
  box(3.4, 0.4, 3.4, blue, -27, 11.6, 0);
  // Jembatan penghubung platform halte ke menara lift (bawah & atas)
  box(3.2, 0.35, 2.6, concrete, -24.2, 0.88, 0);
  // Tangga internal penghubung dari lantai JPO (y=6.6) turun ke dalam platform halte (y=1.0)
  const rampLen = 11.5;
  const ramp = box(rampLen, 0.25, 1.9, concrete, -20.5, 3.8, 0);
  ramp.rotation.z = -0.5;
  for (const s of [-0.9, 0.9]) {
    const rail = box(rampLen, 0.95, 0.06, glass, -20.5, 4.35, s);
    rail.rotation.z = -0.5;
  }

  // =========================================================================
  // 6. JPO (JEMBATAN PENYEBERANGAN ORANG) LENGKAP MENYEBERANGI JL. LETJEN SUPRAPTO
  //    - Menyeberang sepanjang sumbu ±Z di x = -27, tinggi bebas y = 6.6 m (aman di atas bus!)
  //    - Ujung Selatan (-Z = -25.5 m): tangga turun langsung ke trotoar depan Universitas YARSI!
  //    - Ujung Utara (+Z = +24.0 m): tangga turun langsung ke trotoar seberang Jl. Letjen Suprapto!
  // =========================================================================
  const JPO_X = -27;
  const JPO_Y = 6.6;
  const JPO_Z_NORTH = 24.0;
  const JPO_Z_SOUTH = -25.5;
  const JPO_TOTAL_LEN = JPO_Z_NORTH - JPO_Z_SOUTH; // 49.5 m menyeberangi seluruh jalur!
  const JPO_CENTER_Z = (JPO_Z_NORTH + JPO_Z_SOUTH) / 2;

  // Dek jembatan & atap lengkung pelindung hujan
  box(2.9, 0.38, JPO_TOTAL_LEN, concrete, JPO_X, JPO_Y, JPO_CENTER_Z);
  box(3.2, 0.22, JPO_TOTAL_LEN + 0.6, white, JPO_X, JPO_Y + 2.85, JPO_CENTER_Z);
  box(1.1, 0.08, JPO_TOTAL_LEN - 2, glow, JPO_X, JPO_Y + 2.7, JPO_CENTER_Z);

  // Rangka truss baja, railing kaca & tiang sisi JPO di sepanjang bentang
  for (const sx of [-1.42, 1.42]) {
    box(0.12, 0.14, JPO_TOTAL_LEN, steel, JPO_X + sx, JPO_Y + 1.2, JPO_CENTER_Z);
    box(0.1, 0.12, JPO_TOTAL_LEN, blue, JPO_X + sx, JPO_Y + 2.68, JPO_CENTER_Z);
    box(0.05, 1.15, JPO_TOTAL_LEN, glass, JPO_X + sx, JPO_Y + 0.72, JPO_CENTER_Z);
    for (let z = JPO_Z_SOUTH; z <= JPO_Z_NORTH; z += 3.0) {
      box(0.12, 2.85, 0.12, steel, JPO_X + sx, JPO_Y + 1.42, z);
    }
  }

  // Spanduk identitas JPO biru khas Jakarta menghadap lalu lintas Jl. Letjen Suprapto
  const jpoBannerMat = makeSignMesh('JPO HALTE YARSI', 7.5, 1.1, {
    bg: '#164ea6',
    fg: '#ffffff',
    sub: 'UNIVERSITAS YARSI · TRANSJAKARTA KORIDOR 2',
  });
  for (const bz of [-12.5, 12.0]) {
    const bEast = add(new THREE.PlaneGeometry(7.5, 1.1), jpoBannerMat, JPO_X + 1.5, JPO_Y + 2.2, bz);
    bEast.rotation.y = Math.PI / 2;
    const bWest = add(new THREE.PlaneGeometry(7.5, 1.1), jpoBannerMat, JPO_X - 1.5, JPO_Y + 2.2, bz);
    bWest.rotation.y = -Math.PI / 2;
  }

  // Fungsi pembuat menara tangga JPO turun sampai trotoar (y = 0) di kedua ujung jalan
  function buildJpoStairTower(endZ) {
    const tGroup = new THREE.Group();
    tGroup.position.set(JPO_X, 0, endZ);

    // 4 pilar beton/baja kokoh di atas trotoar
    for (const px of [-1.45, 1.45]) {
      for (const pz of [-1.45, 1.45]) {
        box(0.32, JPO_Y + 2.9, 0.32, steel, px, (JPO_Y + 2.9) / 2, pz, tGroup);
      }
    }
    // Atap peneduh menara tangga & bordes atas
    box(3.4, 0.3, 3.4, concrete, 0, JPO_Y, 0, tGroup);
    box(3.8, 0.24, 3.8, white, 0, JPO_Y + 2.85, 0, tGroup);

    // Bordes tengah (y = 3.3 m, bergeser ke +X agar tangga zig-zag sejajar trotoar!)
    box(2.8, 0.26, 3.2, concrete, 6.2, 3.3, 0, tGroup);
    for (const px of [4.9, 7.5]) {
      for (const pz of [-1.4, 1.4]) {
        box(0.24, 3.3, 0.24, steel, px, 1.65, pz, tGroup);
      }
    }

    // Flight 1: dari bordes atas (x=1.4, y=6.6) turun ke bordes tengah (x=5.0, y=3.3) di sisi z=-0.75
    const steps1 = 12;
    for (let i = 0; i < steps1; i++) {
      const f = i / steps1;
      box(0.36, 0.26, 1.35, concrete, 1.55 + f * 3.5, 6.45 - f * 3.15, -0.75, tGroup);
    }
    // Railing Flight 1
    const r1 = box(4.8, 0.9, 0.08, dark, 3.3, 5.35, -1.42, tGroup);
    r1.rotation.z = -0.72;

    // Flight 2: dari bordes tengah (x=5.0, y=3.3) turun ke trotoar (x=1.4, y=0.0) di sisi z=+0.75
    const steps2 = 12;
    for (let i = 0; i < steps2; i++) {
      const f = i / steps2;
      box(0.36, 0.26, 1.35, concrete, 4.95 - f * 3.5, 3.15 - f * 3.0, 0.75, tGroup);
    }
    const r2 = box(4.8, 0.9, 0.08, dark, 3.2, 2.15, 1.42, tGroup);
    r2.rotation.z = 0.72;

    H.add(tGroup);
  }

  buildJpoStairTower(JPO_Z_SOUTH); // Turun ke trotoar depan Universitas YARSI
  buildJpoStairTower(JPO_Z_NORTH); // Turun ke trotoar seberang Jl. Letjen Suprapto

  // =========================================================================
  // 7. PENUMPANG MENUNGGU & MASUK BUS + ANIMASI PINTU KACA BRT
  // =========================================================================
  const passengers = [];
  const shirtColors = [0x2563eb, 0x16a34a, 0xdc2626, 0xf59e0b, 0x7c3aed, 0x0f766e, 0xe11d48];
  const skinMat = std(0xd4a373, { roughness: 0.7 });
  const pantsMat = std(0x1e293b, { roughness: 0.85 });
  const bagMat = std(0x111827, { roughness: 0.8 });

  const waitingSpots = [
    { x: -13.5, z: 0.4, side: 1 },
    { x: -9.5, z: -0.45, side: -1 },
    { x: -6.0, z: 0.45, side: 1 },
    { x: -2.2, z: -0.5, side: -1 },
    { x: 1.5, z: 0.35, side: 1 },
    { x: 5.2, z: -0.4, side: -1 },
    { x: 8.8, z: 0.4, side: 1 },
  ];

  waitingSpots.forEach((spot, i) => {
    const p = new THREE.Group();
    const shirt = std(shirtColors[i % shirtColors.length], { roughness: 0.75 });
    box(0.36, 0.52, 0.2, shirt, 0, 1.05, 0, p);
    add(new THREE.SphereGeometry(0.125, 10, 8), skinMat, 0, 1.47, 0, p);
    box(0.13, 0.68, 0.14, pantsMat, -0.09, 0.42, 0, p);
    box(0.13, 0.68, 0.14, pantsMat, 0.09, 0.42, 0, p);
    box(0.24, 0.34, 0.12, bagMat, 0, 1.06, -0.15, p);

    p.position.set(spot.x, 1.02, spot.z);
    if (spot.side < 0) p.rotation.y = Math.PI;
    H.add(p);
    passengers.push({
      mesh: p,
      homeX: spot.x,
      homeZ: spot.z,
      side: spot.side,
      phase: i * 1.1,
    });
  });

  let doorOpenAmount = 0;

  // Update pintu geser BRT & penumpang saat ada bus TransJakarta berhenti di Halte YARSI
  H.userData.updatePassengers = (dt, busStoppedAtHalte) => {
    const targetOpen = busStoppedAtHalte ? 0.58 : 0;
    doorOpenAmount = THREE.MathUtils.lerp(doorOpenAmount, targetOpen, Math.min(1, dt * 4.0));

    for (let i = 0; i < slidingDoors.length; i++) {
      const d = slidingDoors[i];
      d.doorL.position.x = d.closedXL - doorOpenAmount;
      d.doorR.position.x = d.closedXR + doorOpenAmount;
    }

    const t = performance.now() * 0.003;
    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i];
      const targetZ = busStoppedAtHalte ? p.side * 1.42 : p.homeZ;
      p.mesh.position.z = THREE.MathUtils.lerp(p.mesh.position.z, targetZ, Math.min(1, dt * 2.0));
      const moving = Math.abs(p.mesh.position.z - targetZ) > 0.05;
      p.mesh.position.y = 1.02 + (moving ? Math.abs(Math.sin(t * 2.6 + p.phase)) * 0.06 : 0);
    }
  };

  // Kotak tabrakan untuk logika game (min, max)
  H.userData.collider = new THREE.Box3(
    new THREE.Vector3(-29, 0, -2.0),
    new THREE.Vector3(27, 10, 2.0),
  );
  return H;
}
