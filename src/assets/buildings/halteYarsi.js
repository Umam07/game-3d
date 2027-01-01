import * as THREE from 'three';

/**
 * Halte Bus TransJakarta "Halte YARSI".
 * Satuan meter, pusat platform di (0, 0, 0), sisi depan (pintu BRT) menghadap +Z.
 * Dilengkapi penumpang yang menunggu di platform dan berjalan masuk saat bus berhenti!
 */
export function createHalteYarsi() {
  const H = new THREE.Group();
  H.name = 'halte_transjakarta_yarsi';

  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  const white = std(0xe8e6e2, { roughness: 0.45 });
  const concrete = std(0x9a9894);
  const dark = std(0x33363c, { metalness: 0.6 });
  const wood = std(0xb07845);
  const blue = std(0x1d4f9e);
  const glow = std(0xffd9a0, { emissive: 0xffb45c, emissiveIntensity: 1.1 });
  const glass = std(0xbfd8e4, {
    transparent: true,
    opacity: 0.22,
    metalness: 0.3,
    roughness: 0.1,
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
  const box = (w, h, d, mat, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p);

  // Ekstrusi profil 2D (tampak depan) ke arah Z
  function slab(pts, depth, mat, z, bevel = 0.15) {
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

  // Platform
  box(48, 1, 7, concrete, -1, 0.5, 0);
  box(48, 0.15, 0.2, dark, -1, 0.95, 3.55);

  // Atap utama melayang
  slab(
    [
      [-23, 7.1],
      [19, 8.2],
      [23, 9.1, 22.5, 8.2],
      [23.2, 9.6],
      [17, 9.8],
      [-22, 8],
      [-23, 7.1, -24, 7.5],
    ],
    8.4,
    white,
    -4.2,
    0.25,
  );
  box(39, 0.12, 6, glow, -3, 6.85, 0);

  // Rangka ujung kanan yang miring
  [2.9, -3.3].forEach((z) =>
    slab(
      [
        [12, 1],
        [19.5, 1],
        [22.5, 7],
        [23, 7.8, 23, 7],
        [12, 7.4],
      ],
      0.4,
      white,
      z,
      0.12,
    ),
  );
  slab(
    [
      [19.5, 1],
      [20.8, 1],
      [26.4, 7.6],
      [25, 8.9, 27.2, 8.9],
      [17, 8.4],
      [17, 7.5],
      [24, 7.9],
      [24.4, 7.2, 25, 7.8],
    ],
    7,
    white,
    -3.5,
    0.2,
  );

  // Tangga di bawah rangka
  for (let i = 0; i < 5; i++) {
    box(0.8, 1 - i * 0.2, 5, concrete, 23.4 + i * 0.8, (1 - i * 0.2) / 2, 0);
  }
  [-2.5, 2.5].forEach((z) => {
    const r = box(4.3, 0.08, 0.08, dark, 25, 1.6, z);
    r.rotation.z = -0.245;
  });

  // Panel kisi-kisi bermotif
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
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  const lattice = std(0xffffff, { map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
  [-9, -4, 11].forEach((x) => add(new THREE.PlaneGeometry(1.7, 5.9), lattice, x, 3.95, 3.35));

  // Sirip putih melengkung di bagian atas fasad
  const fin = new THREE.CylinderGeometry(0.65, 0.65, 2.1, 16, 1, true, -0.9, 1.8);
  const whiteDouble = std(0xe8e6e2, { roughness: 0.45, side: THREE.DoubleSide });
  for (let x = -20; x <= 4; x += 1.05) {
    add(fin, whiteDouble, x, 5.75, 2.6);
  }

  // Interior: tiang, kaca, pintu, bangku
  for (let x = -21; x <= 12; x += 4.125) {
    box(0.22, 5.9, 0.22, wood, x, 3.95, 2.4);
    box(0.22, 5.9, 0.22, wood, x, 3.95, -2.8);
    box(2, 0.15, 0.6, wood, x + 2, 1.5, -2);
  }
  for (let x = -20; x <= 10; x += 2.5) {
    box(2.3, 2.6, 0.05, glass, x, 2.4, 3.2);
    box(0.1, 2.8, 0.12, dark, x - 1.22, 2.4, 3.2);
    box(2.4, 0.1, 0.12, white, x, 3.75, 3.2);
    box(0.9, 0.18, 0.1, blue, x, 4.2, 2.7);
  }
  box(36, 5.8, 0.05, glass, -4, 3.9, -3.1);

  // Papan nama
  function sign(text, w, h, x, y, z) {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = Math.round((512 * h) / w);
    const k = cv.getContext('2d');
    k.fillStyle = '#f4f3ef';
    k.fillRect(0, 0, cv.width, cv.height);
    k.fillStyle = '#163a75';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.font = `bold ${Math.min(cv.height * 0.6, 80)}px sans-serif`;
    k.fillText(text, 256, cv.height / 2, 480);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t }), x, y, z);
  }
  sign('Halte YARSI', 5, 1, 7.5, 5.8, 3.45);
  sign('Bus Kota', 3.6, 1.6, 16.3, 5.4, 3.45);

  // Menara lift dan jembatan penyeberangan (JPO)
  [
    [-28.5, -1.5],
    [-25.5, -1.5],
    [-28.5, 1.5],
    [-25.5, 1.5],
  ].forEach(([x, z]) => box(0.25, 12, 0.25, dark, x, 6, z));
  for (let y = 1; y <= 12; y += 2.75) box(3.25, 0.2, 3.25, white, -27, y, 0);
  box(2.8, 10.5, 2.8, glass, -27, 6.4, 0);
  box(12, 0.35, 2.4, concrete, -34.5, 6.6, 0);
  box(12, 0.25, 2.6, white, -34.5, 9, 0);
  for (let x = -40; x <= -29; x += 1.5) {
    [-1.2, 1.2].forEach((z) => box(0.08, 2.3, 0.08, dark, x, 7.8, z));
  }
  box(3, 0.3, 2, concrete, -24, 0.85, 0);

  // === Penumpang menunggu di platform (berjalan menuju pintu saat bus berhenti!) ===
  const passengers = [];
  const shirtColors = [0x2563eb, 0x16a34a, 0xdc2626, 0xf59e0b, 0x7c3aed, 0x0f766e, 0xe11d48];
  const skinMat = std(0xd4a373, { roughness: 0.7 });
  const pantsMat = std(0x1e293b, { roughness: 0.85 });
  const bagMat = std(0x111827, { roughness: 0.8 });

  const waitingSpots = [
    { x: -12.5, z: 0.6 },
    { x: -8.2, z: 1.0 },
    { x: -5.4, z: 0.2 },
    { x: -1.8, z: 1.1 },
    { x: 1.4, z: 0.5 },
    { x: 4.8, z: 0.9 },
    { x: 8.6, z: 0.4 },
  ];

  waitingSpots.forEach((spot, i) => {
    const p = new THREE.Group();
    const shirt = std(shirtColors[i % shirtColors.length], { roughness: 0.75 });
    box(0.36, 0.52, 0.2, shirt, 0, 1.05, 0, p);
    add(new THREE.SphereGeometry(0.125, 10, 8), skinMat, 0, 1.47, 0, p);
    box(0.13, 0.68, 0.14, pantsMat, -0.09, 0.42, 0, p);
    box(0.13, 0.68, 0.14, pantsMat, 0.09, 0.42, 0, p);
    box(0.24, 0.34, 0.12, bagMat, 0, 1.06, -0.15, p);

    p.position.set(spot.x, 1.0, spot.z);
    H.add(p);
    passengers.push({
      mesh: p,
      homeX: spot.x,
      homeZ: spot.z,
      phase: i * 1.1,
    });
  });

  // Update penumpang: saat bus sedang berhenti di halte, penumpang melangkah mendekati pintu (+Z)
  H.userData.updatePassengers = (dt, busStoppedAtHalte) => {
    const t = performance.now() * 0.003;
    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i];
      const targetZ = busStoppedAtHalte ? 2.65 : p.homeZ;
      p.mesh.position.z = THREE.MathUtils.lerp(p.mesh.position.z, targetZ, Math.min(1, dt * 1.8));
      const moving = Math.abs(p.mesh.position.z - targetZ) > 0.06;
      p.mesh.position.y = 1.0 + (moving ? Math.abs(Math.sin(t * 2.5 + p.phase)) * 0.06 : 0);
    }
  };

  // Kotak tabrakan untuk logika game (min, max)
  H.userData.collider = new THREE.Box3(
    new THREE.Vector3(-29, 0, -3.6),
    new THREE.Vector3(27, 10, 3.6),
  );
  return H;
}
