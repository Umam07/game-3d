import * as THREE from 'three';
import { loadHumanoidNpcAssets, createSingleHumanoidNpc } from '../../world/humanoidNpcPool.js';

/**
 * Halte Bus TransJakarta "Halte YARSI" (Median Island BRT + JPO + Proper Paid-Area Flow).
 *
 * Realistic passenger circulation flow:
 *   Trotoar Jl. Letjen Suprapto
 *     → Tangga JPO
 *     → Jembatan JPO (y = 6.6 m)
 *     → Lift / Tangga Turun ke Lobby Halte / Area Luar (x = -26.5 .. -14.5, y = 1.0 m)
 *     → Loket & Gate Tap-In JakLingko (x = -13.8, pembatas kaca penuh lebar peron!)
 *     → Area Tunggu Berbayar (x = -13.2 .. +18.5)
 *     → Pintu Kaca BRT Otomatis (membuka saat bus berhenti 5 detik)
 *     → Bus TransJakarta Koridor 2
 *
 * Width is 3.8 m so the platform fits neatly inside the 6.72 m median between both Busway lanes.
 */
export function createHalteYarsi() {
  const H = new THREE.Group();
  H.name = 'halte_transjakarta_yarsi';

  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  const white = std(0xeceae6, { roughness: 0.42 });
  const concrete = std(0x9a9894, { roughness: 0.85 });
  const tileFloor = std(0xdcd9d2, { roughness: 0.68 });
  const dark = std(0x282d35, { metalness: 0.55, roughness: 0.45 });
  const steel = std(0x475569, { metalness: 0.65, roughness: 0.35 });
  const chrome = std(0xd4dae2, { metalness: 0.82, roughness: 0.22 });
  const wood = std(0xb07845, { roughness: 0.72 });
  const blue = std(0x1450a3, { roughness: 0.38 });
  const cyan = std(0x1eb8e6, { roughness: 0.42 });
  const yellow = std(0xfacc15, { roughness: 0.65 });
  const red = std(0xdc2626, { roughness: 0.45 });
  const glow = std(0xffe4bc, { emissive: 0xffba6a, emissiveIntensity: 1.05 });
  const greenLed = std(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 1.4 });
  const redLed = std(0xef4444, { emissive: 0xef4444, emissiveIntensity: 1.2 });
  const glass = std(0xb8d4e3, {
    transparent: true,
    opacity: 0.26,
    metalness: 0.28,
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
      k.font = `bold ${Math.min(cv.height * 0.4, 54)}px sans-serif`;
      k.fillText(text, 256, cv.height * 0.37, 480);
      k.font = `bold ${Math.min(cv.height * 0.24, 28)}px sans-serif`;
      k.fillStyle = '#93c5fd';
      k.fillText(sub, 256, cv.height * 0.74, 480);
    } else {
      k.font = `bold ${Math.min(cv.height * 0.56, 76)}px sans-serif`;
      k.fillText(text, 256, cv.height / 2, 480);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 });
  }

  // =========================================================================
  // 1. PLATFORM BETON MEDIAN ISLAND (x = -32.4 .. +20.0, panjang 52.4 m, lebar 3.8 m)
  //    Terdiri dari 2 zona jelas:
  //    - ZONA LUAR / UNPAID CONCOURSE (x = -32.4 .. -13.8): Lift Disabilitas (barat) & Tangga JPO (timur) + Loket
  //    - ZONA BERBAYAR / PAID AREA (x = -13.8 .. +19.8): Gate Tap-In + Area Tunggu + Pintu BRT
  // =========================================================================
  box(52.4, 1.15, 3.8, concrete, -6.2, 0.425, 0); // fondasi menapak kuat ke y = -0.15
  // Lantai ubin lebih terang di atas peron
  box(51.2, 0.03, 3.24, tileFloor, -6.2, 1.01, 0);
  // Lantai aksen biru muda khusus di area luar / unpaid concourse sebelum gate
  box(17.8, 0.035, 3.2, std(0xcbd5e1, { roughness: 0.65 }), -23.0, 1.012, 0);
  // Strip bumper gelap & garis kuning taktil di kedua sisi busway
  for (const s of [-1, 1]) {
    box(52.4, 0.16, 0.12, dark, -6.2, 0.94, s * 1.92);
    // Garis kuning taktil hanya di area tunggu berbayar
    box(33.0, 0.025, 0.16, yellow, 3.0, 1.015, s * 1.72);
  }

  // =========================================================================
  // 2. ATAP UTAMA MELAYANG MODERN & ENDCAP KANAN BERSIH (TANPA TANGGA TERTUTUP!)
  // =========================================================================
  // Atap utama berhenti rapi di x = -21.0 (SEBELUM jembatan JPO x = -27 & Lift x = -30.6!)
  slab(
    [
      [-21.0, 7.0],
      [18.8, 7.45],
      [21.4, 7.9, 21.6, 7.45],
      [21.4, 8.6],
      [18.8, 8.85],
      [-21.0, 8.4],
    ],
    5.6,
    white,
    -2.8,
    0.2,
  );
  // Plafon LED hangat hanya di bawah atap utama (mulai x = -20.6 .. +19.2)
  box(39.8, 0.12, 3.2, glow, -0.7, 6.82, 0);
  // Lis biru & cyan khas TransJakarta di fascia atap kedua sisi (mengikuti atap utama)
  for (const s of [-1, 1]) {
    box(41.6, 0.24, 0.1, blue, -0.3, 7.22, s * 2.86);
    box(41.6, 0.08, 0.11, cyan, -0.3, 7.04, s * 2.86);
  }

  // Dinding kaca lengkung bersih di ujung kanan (x = +19.8) — tidak ada lagi tangga menabrak tembok!
  box(0.45, 5.9, 3.6, white, 19.6, 3.95, 0);
  box(0.5, 3.4, 2.7, glass, 19.6, 4.1, 0);
  box(0.52, 0.9, 3.62, blue, 19.6, 1.45, 0);
  for (let i = 0; i < 4; i++) {
    box(0.65, 0.12, 3.7, white, 19.95, 5.45 + i * 0.42, 0);
  }
  const endSignMat = makeSignMesh('HALTE YARSI', 3.4, 1.0, {
    bg: '#1450a3',
    fg: '#ffffff',
    sub: 'TRANSJAKARTA KORIDOR 2',
  });
  const endSign = add(new THREE.PlaneGeometry(3.2, 0.95), endSignMat, 20.02, 4.5, 0);
  endSign.rotation.y = Math.PI / 2;

  // =========================================================================
  // 3. ZONA LUAR / UNPAID CONCOURSE (x = -32.4 .. -14.0):
  //    2 SARANA TERPISAH & LEGA dari JPO ke Halte:
  //    (A) LIFT DISABILITAS di sisi BARAT JPO (x = -30.6) -> terpisah dari lorong JPO!
  //    (B) TANGGA TURUN KE HALTE di sisi TIMUR JPO (x = -24.8 .. -16.6) -> terbuka lega!
  // =========================================================================
  const LIFT_X = -30.6;
  // 4 kolom baja sudut menara lift disabilitas (di sisi barat jembatan JPO, tidak menghalangi JPO!)
  [
    [LIFT_X - 1.35, -1.35],
    [LIFT_X + 1.35, -1.35],
    [LIFT_X - 1.35, 1.35],
    [LIFT_X + 1.35, 1.35],
  ].forEach(([x, z]) => box(0.22, 10.6, 0.22, dark, x, 5.3, z));

  // Dinding kaca shaft lift menerus & bersih + kabin stainless steel
  box(2.55, 9.2, 2.55, glass, LIFT_X, 5.65, 0);
  box(1.95, 2.35, 1.95, chrome, LIFT_X, 2.25, 0);
  // Pintu lift stainless menghadap TIMUR (+X) ke arah lobby JPO (y=6.6) & lobby bawah (y=1.0)
  for (const ly of [2.12, 7.72]) {
    box(0.08, 2.2, 1.25, chrome, LIFT_X + 1.34, ly, 0);
    box(0.09, 2.2, 0.04, dark, LIFT_X + 1.36, ly, 0);
    box(0.1, 0.14, 0.42, dark, LIFT_X + 1.37, ly + 1.22, 0);
    box(0.11, 0.08, 0.14, greenLed, LIFT_X + 1.38, ly + 1.22, 0);
  }
  // Atap menara lift + papan "LIFT DISABILITAS" yang jelas di kedua sisi
  box(3.15, 0.36, 3.15, white, LIFT_X, 10.75, 0);
  box(3.25, 0.28, 3.25, blue, LIFT_X, 10.52, 0);
  const liftSignMat = makeSignMesh('LIFT DISABILITAS', 2.8, 0.56, {
    bg: '#1450a3',
    fg: '#ffffff',
    sub: 'PRIORITAS · KURSI RODA',
  });
  for (const s of [-1, 1]) {
    const ls = add(new THREE.PlaneGeometry(2.6, 0.54), liftSignMat, LIFT_X, 9.95, s * 1.48);
    if (s < 0) ls.rotation.y = Math.PI;
  }

  // Bordes hubung atas (y = 6.6 m) antara Lift Disabilitas (x = -29.2), JPO (x = -27.0), dan Kepala Tangga (x = -24.8)
  box(4.6, 0.34, 3.4, concrete, -27.0, 6.6, 0);
  // Atap peneduh bordes hubung atas
  box(4.8, 0.22, 3.6, white, -27.0, 9.45, 0);
  box(2.0, 0.08, 2.4, glow, -27.0, 9.3, 0);
  // 2 kolom penyangga bordes hubung di tepi barat/timur jalur JPO
  for (const sz of [-1.55, 1.55]) {
    box(0.2, 5.6, 0.2, steel, -25.1, 3.8, sz);
  }

  // Tangga turun RESMI dari sisi TIMUR bordes JPO (x = -24.8, y = 6.6) → Lobby Luar Halte (x = -16.6, y = 1.0)
  // Terpisah 5.8 m dari lift & berhenti SEBELUM gate pembayaran (x = -13.8)!
  const STAIR_TOP_X = -24.8;
  const STAIR_BOT_X = -16.6;
  const STAIR_TOP_Y = 6.6;
  const STAIR_BOT_Y = 1.0;
  const STAIR_STEPS = 18;
  const STAIR_W = 2.2;

  for (let i = 0; i < STAIR_STEPS; i++) {
    const t = i / (STAIR_STEPS - 1);
    const sx = STAIR_TOP_X + (STAIR_BOT_X - STAIR_TOP_X) * t;
    const sy = STAIR_TOP_Y + (STAIR_BOT_Y - STAIR_TOP_Y) * t;
    box(0.54, 0.22, STAIR_W, concrete, sx, sy, 0);
  }
  const dxStair = STAIR_BOT_X - STAIR_TOP_X;
  const dyStair = STAIR_BOT_Y - STAIR_TOP_Y;
  const stairLen = Math.hypot(dxStair, dyStair);
  const stairAng = Math.atan2(dyStair, dxStair);
  const stairMidX = (STAIR_TOP_X + STAIR_BOT_X) / 2;
  const stairMidY = (STAIR_TOP_Y + STAIR_BOT_Y) / 2;

  for (const sz of [-STAIR_W / 2 - 0.04, STAIR_W / 2 + 0.04]) {
    const stringer = box(stairLen, 0.24, 0.1, steel, stairMidX, stairMidY - 0.08, sz);
    stringer.rotation.z = stairAng;
    const railGlass = box(stairLen, 0.92, 0.05, glass, stairMidX, stairMidY + 0.56, sz);
    railGlass.rotation.z = stairAng;
    const handrail = box(stairLen, 0.07, 0.08, dark, stairMidX, stairMidY + 1.02, sz);
    handrail.rotation.z = stairAng;
  }

  // Kanopi miring tipis di atas kepala tangga (x = -24.8 .. -20.8) menghubungkan bordes JPO ke atap halte
  const canopyTopX = -24.8;
  const canopyTopY = 9.38;
  const canopyBotX = -20.8;
  const canopyBotY = 7.45;
  const cDx = canopyBotX - canopyTopX;
  const cDy = canopyBotY - canopyTopY;
  const cLen = Math.hypot(cDx, cDy);
  const cAng = Math.atan2(cDy, cDx);
  const cMidX = (canopyTopX + canopyBotX) / 2;
  const cMidY = (canopyTopY + canopyBotY) / 2;
  const cRoof = box(cLen, 0.16, 2.85, white, cMidX, cMidY, 0);
  cRoof.rotation.z = cAng;
  const cTrim = box(cLen, 0.06, 2.92, cyan, cMidX, cMidY - 0.08, 0);
  cTrim.rotation.z = cAng;
  for (const sz of [-1.25, 1.25]) {
    box(0.09, 2.55, 0.09, steel, -24.75, 8.0, sz);
    box(0.09, 2.35, 0.09, steel, -21.0, 5.95, sz);
  }

  // Pagar kaca pengaman di kedua sisi AREA LUAR (x = -32.0 .. -14.0)
  for (const s of [-1, 1]) {
    box(18.0, 1.35, 0.08, glass, -23.0, 1.68, s * 1.82);
    box(18.0, 0.09, 0.12, dark, -23.0, 2.38, s * 1.82);
    box(18.0, 0.12, 0.12, steel, -23.0, 1.08, s * 1.82);
  }

  // =========================================================================
  // 4. GERBANG PEMBAYARAN / GATE TAP-IN JAKLINGKO (x = -13.8)
  //    Membentang penuh di antara Area Luar (x < -13.8) dan Area Berbayar (x > -13.8)!
  // =========================================================================
  const GATE_X = -13.8;
  // Rangka kaca pemisah area luar vs berbayar
  box(0.14, 5.8, 0.14, steel, GATE_X, 3.9, -1.78);
  box(0.14, 5.8, 0.14, steel, GATE_X, 3.9, 1.78);
  // Transom atas kaca pemisah di atas gate (y = 2.6 .. 6.8)
  box(0.08, 3.9, 3.6, glass, GATE_X, 4.75, 0);

  // Header biru besar "TAP IN · JAKLINGKO" menghadap penumpang yang baru turun dari JPO (-X)
  const gateSignMat = makeSignMesh('TAP IN · JAKLINGKO', 3.4, 0.58, {
    bg: '#1450a3',
    fg: '#ffffff',
    sub: 'TEMPELKAN KARTU UNTUK MASUK HALTE',
  });
  const gateHeader = box(0.24, 0.62, 3.56, blue, GATE_X, 2.86, 0);
  const gSignFront = add(new THREE.PlaneGeometry(3.32, 0.54), gateSignMat, -0.13, 0, 0, gateHeader);
  gSignFront.rotation.y = -Math.PI / 2;
  const gSignBack = add(new THREE.PlaneGeometry(3.32, 0.54), gateSignMat, 0.13, 0, 0, gateHeader);
  gSignBack.rotation.y = Math.PI / 2;

  // 4 unit mesin gate turnstile stainless steel + indikator LED hijau (IN) / merah (OUT)
  for (const gz of [-1.26, -0.42, 0.42, 1.26]) {
    box(1.15, 0.98, 0.24, chrome, GATE_X, 1.5, gz);
    box(0.28, 0.04, 0.18, gz < 0 ? greenLed : redLed, GATE_X - 0.34, 2.01, gz);
    box(0.28, 0.04, 0.18, gz >= 0 ? greenLed : redLed, GATE_X + 0.34, 2.01, gz);
    // Palang akrilik penghalang antar mesin
    if (gz < 1.26) {
      box(0.05, 0.58, 0.56, glass, GATE_X, 1.55, gz + 0.42);
    }
  }

  // Loket petugas / pos keamanan kaca tepat di samping luar gate (x = -15.3, z = -1.25)
  box(1.85, 2.45, 1.05, white, -15.3, 2.24, -1.22);
  box(1.9, 1.05, 1.08, glass, -15.3, 2.66, -1.22);
  box(1.95, 0.24, 1.14, blue, -15.3, 3.45, -1.22);

  // =========================================================================
  // 5. AREA TUNGGU BERBAYAR (x = -13.0 .. +19.2):
  //    Tiang Kayu, Bangku, Pintu Kaca BRT Otomatis, LED Route Board
  // =========================================================================
  for (let x = -11.5; x <= 17.5; x += 4.8) {
    box(0.22, 5.8, 0.22, wood, x, 3.9, 1.5);
    box(0.22, 5.8, 0.22, wood, x, 3.9, -1.5);
    // Bangku kayu di tengah peron berbayar
    if (x >= -10 && x <= 14) {
      box(2.1, 0.12, 0.65, wood, x + 2.2, 1.48, 0);
      box(0.1, 0.46, 0.55, dark, x + 1.35, 1.25, 0);
      box(0.1, 0.46, 0.55, dark, x + 3.05, 1.25, 0);
    }
  }

  // Dinding kaca & Pintu Kaca BRT Otomatis (Platform Screen Doors) — HANYA di Area Berbayar!
  const slidingDoors = [];
  for (const s of [-1, 1]) {
    const zDoor = s * 1.78;
    for (let x = -10.5; x <= 15.5; x += 3.7) {
      // Kusen & transom atas pintu BRT
      box(0.12, 2.8, 0.12, dark, x - 1.82, 2.4, zDoor);
      box(3.64, 0.14, 0.14, white, x, 3.82, zDoor);
      box(1.15, 0.18, 0.12, blue, x, 4.18, s * 1.68);
      // Kisi atas transparan tipis agar tampilan modern & terbuka
      box(3.64, 2.95, 0.04, glass, x, 5.36, zDoor);

      // 2 daun pintu kaca geser otomatis
      const doorL = new THREE.Group();
      doorL.position.set(x - 0.68, 2.38, zDoor);
      box(1.3, 2.55, 0.05, glass, 0, 0, 0, doorL);
      box(1.3, 0.11, 0.06, red, 0, -0.35, 0, doorL);
      H.add(doorL);

      const doorR = new THREE.Group();
      doorR.position.set(x + 0.68, 2.38, zDoor);
      box(1.3, 2.55, 0.05, glass, 0, 0, 0, doorR);
      box(1.3, 0.11, 0.06, red, 0, -0.35, 0, doorR);
      H.add(doorR);

      slidingDoors.push({
        doorL,
        doorR,
        closedXL: x - 0.68,
        closedXR: x + 0.68,
      });
    }
    // Penutup tiang ujung kanan
    box(0.12, 2.8, 0.12, dark, 17.35, 2.4, zDoor);
  }

  // Papan LED Rute Digital di dalam area berbayar
  const ledMat = makeSignMesh('2 · PULOGADUNG ↔ MONAS', 4.4, 0.72, {
    bg: '#090d16',
    fg: '#fbbf24',
    sub: 'HALTE YARSI · BUS BERHENTI 5 DETIK',
  });
  const ledBoard = add(new THREE.BoxGeometry(4.4, 0.72, 0.16), dark, 2.5, 5.35, 0);
  add(new THREE.PlaneGeometry(4.2, 0.64), ledMat, 0, 0, 0.09, ledBoard);
  const ledBack = add(new THREE.PlaneGeometry(4.2, 0.64), ledMat, 0, 0, -0.09, ledBoard);
  ledBack.rotation.y = Math.PI;

  // Papan nama luar "Halte YARSI" di fascia atas kedua sisi
  const signHalteMat = makeSignMesh('Halte YARSI', 5.2, 0.96, {
    bg: '#f4f3ef',
    fg: '#1450a3',
  });
  for (const s of [-1, 1]) {
    const sh = add(new THREE.PlaneGeometry(5.2, 0.96), signHalteMat, 3.0, 5.95, s * 1.9);
    if (s < 0) sh.rotation.y = Math.PI;
  }

  // =========================================================================
  // 6. JPO (JEMBATAN PENYEBERANGAN ORANG) MENYEBERANGI JL. LETJEN SUPRAPTO
  //    - Menyeberang sepanjang sumbu ±Z di x = -27, tinggi y = 6.6 m
  //    - Terhubung langsung ke Menara Lift & Tangga Turun ke Area Luar Halte (sebelum Gate!)
  // =========================================================================
  const JPO_X = -27.0;
  const JPO_Y = 6.6;
  const JPO_Z_NORTH = 24.0;
  const JPO_Z_SOUTH = -25.5;
  const JPO_TOTAL_LEN = JPO_Z_NORTH - JPO_Z_SOUTH; // 49.5 m
  const JPO_CENTER_Z = (JPO_Z_NORTH + JPO_Z_SOUTH) / 2;

  // Dek jembatan & atap pelindung hujan
  box(2.9, 0.38, JPO_TOTAL_LEN, concrete, JPO_X, JPO_Y, JPO_CENTER_Z);
  box(3.2, 0.22, JPO_TOTAL_LEN + 0.6, white, JPO_X, JPO_Y + 2.85, JPO_CENTER_Z);
  box(1.1, 0.08, JPO_TOTAL_LEN - 2, glow, JPO_X, JPO_Y + 2.7, JPO_CENTER_Z);

  // Rangka truss baja, railing kaca & tiang sisi JPO — terbuka di tengah (z = -1.8 .. +1.8)
  // agar akses ke Lift Disabilitas (barat) & Tangga Turun Halte (timur) 100% bebas hambatan!
  const jpoSegments = [
    { z0: JPO_Z_SOUTH, z1: -1.8 },
    { z0: 1.8, z1: JPO_Z_NORTH },
  ];
  for (const seg of jpoSegments) {
    const segLen = seg.z1 - seg.z0;
    const segMid = (seg.z0 + seg.z1) / 2;
    for (const sx of [-1.42, 1.42]) {
      box(0.12, 0.14, segLen, steel, JPO_X + sx, JPO_Y + 1.2, segMid);
      box(0.1, 0.12, segLen, blue, JPO_X + sx, JPO_Y + 2.68, segMid);
      box(0.05, 1.15, segLen, glass, JPO_X + sx, JPO_Y + 0.72, segMid);
    }
  }
  for (const sx of [-1.42, 1.42]) {
    for (let z = JPO_Z_SOUTH; z <= JPO_Z_NORTH; z += 3.0) {
      if (Math.abs(z) < 1.6) continue;
      box(0.12, 2.85, 0.12, steel, JPO_X + sx, JPO_Y + 1.42, z);
    }
  }

  // Spanduk identitas JPO biru khas Jakarta
  const jpoBannerMat = makeSignMesh('JPO HALTE YARSI', 7.5, 1.1, {
    bg: '#1450a3',
    fg: '#ffffff',
    sub: 'UNIVERSITAS YARSI · TRANSJAKARTA KORIDOR 2',
  });
  for (const bz of [-12.5, 12.0]) {
    const bEast = add(new THREE.PlaneGeometry(7.5, 1.1), jpoBannerMat, JPO_X + 1.5, JPO_Y + 2.2, bz);
    bEast.rotation.y = Math.PI / 2;
    const bWest = add(new THREE.PlaneGeometry(7.5, 1.1), jpoBannerMat, JPO_X - 1.5, JPO_Y + 2.2, bz);
    bWest.rotation.y = -Math.PI / 2;
  }

  const portalSignMat = makeSignMesh('JPO HALTE YARSI', 2.2, 0.48, {
    bg: '#1450a3',
    fg: '#ffffff',
  });

  // Tangga JPO modern bergaya Jakarta di trotoar kedua sisi Jl. Letjen Suprapto:
  // - Tangga lurus 2 segmen (dengan bordes tengah y = 3.3 m) + railing kaca + kanopi modern
  // - Dilengkapi pelebaran trotoar plaza (lebar 5.4 m) sehingga pejalan kaki tetap punya jalur 3.0 m yang lega!
  function buildJpoStairTower(endZ) {
    const tGroup = new THREE.Group();
    tGroup.position.set(JPO_X, 0, endZ);
    // Sisi luar menjauh dari jalan raya agar jalur pejalan kaki tetap lega di tepi trotoar
    const outSign = endZ > 0 ? 1 : -1;
    const stairZ = outSign * 0.95; // tangga di sisi luar plaza
    const STAIR_W = 1.85;

    // 1. Pelebaran plaza trotoar ubin + jalur taktil kuning di sisi jalan agar pejalan kaki sangat nyaman
    box(17.5, 0.18, 5.4, tileFloor, 6.2, 0.08, outSign * 0.4, tGroup);
    box(17.5, 0.02, 0.34, yellow, 6.2, 0.18, -outSign * 1.45, tGroup);

    // 2. Menara bordes atas (x = 0, y = 6.6 m) dengan 4 kolom baja ramping
    for (const px of [-1.45, 1.45]) {
      for (const pz of [-1.45, 1.45]) {
        box(0.24, JPO_Y + 2.9, 0.24, steel, px, (JPO_Y + 2.9) / 2, pz, tGroup);
      }
    }
    box(3.4, 0.32, 3.4, concrete, 0, JPO_Y, 0, tGroup);
    box(3.8, 0.22, 3.8, white, 0, JPO_Y + 2.85, 0, tGroup);
    box(3.86, 0.08, 3.86, blue, 0, JPO_Y + 2.74, 0, tGroup);
    // Pagar kaca pengaman bordes atas (sisi belakang & sisi luar)
    box(0.06, 1.15, 3.2, glass, -1.55, JPO_Y + 0.72, 0, tGroup);
    box(0.1, 0.08, 3.2, dark, -1.55, JPO_Y + 1.32, 0, tGroup);
    box(3.2, 1.15, 0.06, glass, 0, JPO_Y + 0.72, outSign * 1.55, tGroup);
    box(3.2, 0.08, 0.1, dark, 0, JPO_Y + 1.32, outSign * 1.55, tGroup);

    // Helper pembuat segmen tangga lurus yang rapi (stringer, anak tangga, nosing kuning, railing kaca, kanopi)
    function addFlight(x0, y0, x1, y1, steps) {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;

      for (let i = 0; i < steps; i++) {
        const f = i / (steps - 1);
        const sx = x0 + dx * f;
        const sy = y0 + dy * f;
        box(0.46, 0.2, STAIR_W, concrete, sx, sy, stairZ, tGroup);
        box(0.06, 0.02, STAIR_W - 0.08, yellow, sx + 0.19, sy + 0.105, stairZ, tGroup);
      }

      // Stringer baja & railing kaca rapi di kedua sisi tangga
      for (const ds of [-STAIR_W / 2 - 0.05, STAIR_W / 2 + 0.05]) {
        const str = box(len, 0.26, 0.1, steel, mx, my - 0.1, stairZ + ds, tGroup);
        str.rotation.z = ang;
        const rg = box(len, 0.92, 0.05, glass, mx, my + 0.54, stairZ + ds, tGroup);
        rg.rotation.z = ang;
        const hr = box(len, 0.07, 0.08, dark, mx, my + 1.0, stairZ + ds, tGroup);
        hr.rotation.z = ang;
      }

      // Kanopi miring putih berlist cyan pelindung hujan di atas tangga
      const roof = box(len + 0.4, 0.14, STAIR_W + 0.7, white, mx, my + 2.75, stairZ, tGroup);
      roof.rotation.z = ang;
      const trim = box(len + 0.44, 0.06, STAIR_W + 0.74, cyan, mx, my + 2.66, stairZ, tGroup);
      trim.rotation.z = ang;
    }

    // Flight 1 (Atas): x = 1.65 → 6.25, y = 6.5 → 3.35
    addFlight(1.65, 6.5, 6.25, 3.35, 11);

    // Bordes istirahat tengah (x = 6.4 .. 8.3, y = 3.3 m) + 2 kolom penyangga ramping
    box(2.1, 0.26, STAIR_W + 0.2, concrete, 7.35, 3.3, stairZ, tGroup);
    box(2.3, 0.16, STAIR_W + 0.7, white, 7.35, 6.05, stairZ, tGroup);
    for (const ds of [-STAIR_W / 2 - 0.04, STAIR_W / 2 + 0.04]) {
      box(0.18, 6.0, 0.18, steel, 7.35, 3.0, stairZ + ds, tGroup);
      box(2.0, 0.95, 0.05, glass, 7.35, 3.85, stairZ + ds, tGroup);
      box(2.0, 0.07, 0.08, dark, 7.35, 4.35, stairZ + ds, tGroup);
    }

    // Flight 2 (Bawah): x = 8.45 → 13.05, y = 3.25 → 0.22
    addFlight(8.45, 3.25, 13.05, 0.22, 11);

    // Portal masuk modern di kaki tangga (x = 13.35) dengan papan "JPO HALTE YARSI"
    for (const ds of [-STAIR_W / 2 - 0.06, STAIR_W / 2 + 0.06]) {
      box(0.18, 2.95, 0.18, steel, 13.35, 1.55, stairZ + ds, tGroup);
    }
    const header = box(0.24, 0.52, STAIR_W + 0.34, blue, 13.35, 2.95, stairZ, tGroup);
    const pSign = add(new THREE.PlaneGeometry(STAIR_W + 0.1, 0.44), portalSignMat, 0.13, 0, 0, header);
    pSign.rotation.y = Math.PI / 2;

    H.add(tGroup);
  }

  buildJpoStairTower(JPO_Z_SOUTH);
  buildJpoStairTower(JPO_Z_NORTH);

  // =========================================================================
  // 7. PENUMPANG HUMANOID REALISTIS (Male.glb) — menunggu di dalam AREA BERBAYAR
  //    (plus 1 penumpang di area luar sedang menuju gate tap-in JakLingko!)
  // =========================================================================
  const passengers = [];
  const waitingSpots = [
    { x: -16.0, z: 0.45, side: 1, outsideGate: true }, // Baru turun tangga JPO, menuju gate!
    { x: -9.5, z: 0.42, side: 1 },
    { x: -5.2, z: -0.45, side: -1 },
    { x: -1.0, z: 0.45, side: 1 },
    { x: 3.2, z: -0.42, side: -1 },
    { x: 7.4, z: 0.38, side: 1 },
    { x: 11.8, z: -0.4, side: -1 },
  ];

  loadHumanoidNpcAssets()
    .then((assets) => {
      waitingSpots.forEach((spot, i) => {
        const p = createSingleHumanoidNpc(assets, i);
        p.position.set(spot.x, 1.02, spot.z);
        if (spot.outsideGate) {
          p.rotation.y = Math.PI / 2; // Menghadap ke gate tap-in (+X)
        } else if (spot.side < 0) {
          p.rotation.y = Math.PI;
        }
        H.add(p);
        passengers.push({
          mesh: p,
          homeX: spot.x,
          homeZ: spot.z,
          side: spot.side,
          outsideGate: Boolean(spot.outsideGate),
          phase: i * 1.1,
        });
      });
    })
    .catch(() => {});

  let doorOpenAmount = 0;

  H.userData.updatePassengers = (dt, busStoppedAtHalte) => {
    const targetOpen = busStoppedAtHalte ? 0.62 : 0;
    doorOpenAmount = THREE.MathUtils.lerp(doorOpenAmount, targetOpen, Math.min(1, dt * 4.0));

    for (let i = 0; i < slidingDoors.length; i++) {
      const d = slidingDoors[i];
      d.doorL.position.x = d.closedXL - doorOpenAmount;
      d.doorR.position.x = d.closedXR + doorOpenAmount;
    }

    const t = performance.now() * 0.005;
    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i];
      if (p.outsideGate) continue;
      const targetZ = busStoppedAtHalte ? p.side * 1.38 : p.homeZ;
      p.mesh.position.z = THREE.MathUtils.lerp(p.mesh.position.z, targetZ, Math.min(1, dt * 2.0));
      const moving = Math.abs(p.mesh.position.z - targetZ) > 0.04;
      const swing = moving ? Math.sin(t + p.phase) * 0.36 : 0;
      p.mesh.position.y = 1.02 + (moving ? Math.abs(Math.sin(t + p.phase)) * 0.035 : 0);
      if (p.mesh.userData.legL) {
        p.mesh.userData.legL.rotation.x = swing;
        p.mesh.userData.legR.rotation.x = -swing;
        p.mesh.userData.armL.rotation.x = -swing * 0.7;
        p.mesh.userData.armR.rotation.x = swing * 0.7;
      }
    }
  };

  H.userData.collider = new THREE.Box3(
    new THREE.Vector3(-29, 0, -2.0),
    new THREE.Vector3(21, 10, 2.0),
  );
  return H;
}
