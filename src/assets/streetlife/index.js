import * as THREE from 'three';

function makeVendorBannerTexture(title, subtitle, bgColor = '#1d4ed8', accent = '#facc15') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = accent;
  ctx.font = '900 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(subtitle, 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pejalan kaki / mahasiswa memakai tas ransel (untuk inspeksi Katalog & NPC penjaga warung).
 */
export function createPedestrianWithBag({
  shirtColor = 0x65a30d, // Hijau jas almamater YARSI
  pantsColor = 0x1e293b,
  bagColor = 0x1e3a8a,
  skinColor = 0xd6a67d,
  hasBag = true,
} = {}) {
  const g = new THREE.Group();
  g.name = 'life_pedestrian';

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const bagMat = new THREE.MeshStandardMaterial({ color: bagColor, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.8 });

  // Kaki & sepatu
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.74, 0.16), pantsMat);
    leg.position.set(s * 0.11, 0.41, 0);
    leg.castShadow = true;
    g.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.24), darkMat);
    shoe.position.set(s * 0.11, 0.045, 0.04);
    g.add(shoe);
  }

  // Badan (kemeja / almamater)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirtMat);
  torso.position.set(0, 1.06, 0);
  torso.castShadow = true;
  g.add(torso);

  // Lengan kiri & kanan
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.13), shirtMat);
    arm.position.set(s * 0.28, 1.05, 0);
    arm.castShadow = true;
    g.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.set(s * 0.28, 0.77, 0);
    g.add(hand);
  }

  // Kepala & rambut
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
  head.position.set(0, 1.5, 0);
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    darkMat,
  );
  hair.position.set(0, 1.52, -0.01);
  g.add(hair);

  // Tas ransel 3D + saku depan + tali bahu
  if (hasBag) {
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.18), bagMat);
    bagBody.position.set(0, 1.09, -0.2);
    bagBody.castShadow = true;
    g.add(bagBody);

    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.18, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
    );
    pocket.position.set(0, 0.99, -0.3);
    g.add(pocket);

    for (const s of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.28), darkMat);
      strap.position.set(s * 0.14, 1.12, -0.01);
      g.add(strap);
    }
  }

  return g;
}

/**
 * Gerobak PKL khas pinggir jalan Jakarta (Bakso / Mie Ayam / Siomay)
 * Lengkap dengan etalase kaca, dandang stainless, payung besar, bangku, & penjual.
 */
export function createGerobakStall({
  cartColor = 0x0284c7,
  umbrellaColor = 0xdc2626,
  title = 'BAKSO & MIE AYAM',
  subtitle = 'PAKDE YARSI • Rp 15.000',
  withVendor = true,
} = {}) {
  const g = new THREE.Group();
  g.name = 'life_gerobak_bakso';

  const cartMat = new THREE.MeshStandardMaterial({ color: cartColor, roughness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.45,
    roughness: 0.15,
  });

  // Bodi bawah gerobak
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 0.78), cartMat);
  base.position.set(0, 0.72, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Meja kayu atas gerobak
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.07, 0.84), woodMat);
  counter.position.set(0, 1.1, 0);
  g.add(counter);

  // Etalase kaca di sisi kiri + mangkuk/mie di dalam
  const showcase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.62), glassMat);
  showcase.position.set(-0.32, 1.44, 0);
  g.add(showcase);

  const showcaseTop = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.68), cartMat);
  showcaseTop.position.set(-0.32, 1.77, 0);
  g.add(showcaseTop);

  // Tumpukan mangkuk & bahan makanan di etalase
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.08, 10), bowlMat);
    bowl.position.set(-0.58 + i * 0.24, 1.18, 0.05);
    g.add(bowl);
  }
  const food = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.14, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 }),
  );
  food.position.set(-0.2, 1.46, 0);
  g.add(food);

  // Dandang stainless kuah bakso di sisi kanan
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.44, 16), metalMat);
  pot.position.set(0.5, 1.35, 0);
  pot.castShadow = true;
  g.add(pot);

  // Roda gerobak besar (2 sisi) + kaki penopang
  const wheelGeo = new THREE.TorusGeometry(0.32, 0.045, 8, 18);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(-0.45, 0.36, s * 0.44);
    g.add(w);
  }
  for (const sz of [-0.32, 0.32]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.07), woodMat);
    leg.position.set(0.66, 0.19, sz);
    g.add(leg);
  }

  // Spanduk nama gerobak di bagian depan (+Z)
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.68, 0.48),
    new THREE.MeshStandardMaterial({
      map: makeVendorBannerTexture(title, subtitle, '#0369a1', '#fde047'),
      roughness: 0.6,
    }),
  );
  banner.position.set(0, 0.72, 0.405);
  g.add(banner);

  // Payung PKL besar di tengah
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.5, 8), metalMat);
  pole.position.set(0.1, 1.5, -0.2);
  g.add(pole);

  const umbrella = new THREE.Mesh(
    new THREE.ConeGeometry(1.65, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.7, side: THREE.DoubleSide }),
  );
  umbrella.position.set(0.1, 2.75, -0.2);
  umbrella.castShadow = true;
  g.add(umbrella);

  // Bangku plastik pembeli di depan gerobak
  const stoolMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 });
  for (const sx of [-0.55, 0.45]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.44, 10), stoolMat);
    stool.position.set(sx, 0.22, 0.92);
    g.add(stool);
  }

  if (withVendor) {
    const vendor = createPedestrianWithBag({
      shirtColor: 0xf8fafc,
      pantsColor: 0x334155,
      hasBag: false,
    });
    vendor.position.set(0.1, 0, -0.85);
    g.add(vendor);
  }

  return g;
}

/**
 * Tenda Jualan Pinggir Jalan (Warkop / Es Teh / Gorengan) dengan atap terpal & spanduk.
 */
export function createTendaStall({
  tarpColor = 0x1d4ed8,
  title = 'ES TEH & GORENGAN',
  subtitle = 'KOPI • INDOMIE • JAJANAN',
  withVendor = true,
} = {}) {
  const g = new THREE.Group();
  g.name = 'life_warung_tenda';

  const tarpMat = new THREE.MeshStandardMaterial({ color: tarpColor, roughness: 0.78, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });

  // 4 tiang rangka tenda
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-0.95, 0.95]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.35, 8), poleMat);
      p.position.set(sx, 1.175, sz);
      g.add(p);
    }
  }

  // Atap tenda miring
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.08, 2.25), tarpMat);
  roof.position.set(0, 2.38, 0);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // Tirai belakang tenda
  const backCloth = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.9), tarpMat);
  backCloth.position.set(0, 1.35, -0.95);
  g.add(backCloth);

  // Spanduk depan atas tenda
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 0.52),
    new THREE.MeshStandardMaterial({
      map: makeVendorBannerTexture(title, subtitle, '#15803d', '#fef08a'),
      roughness: 0.6,
    }),
  );
  banner.position.set(0, 2.08, 0.98);
  g.add(banner);

  // Meja display dagangan & termos/gelas
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.78, 0.7), woodMat);
  table.position.set(0, 0.39, 0.28);
  table.castShadow = true;
  g.add(table);

  // Toples gorengan & dispenser es teh
  const jarMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
  const teaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.25 });
  const disp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 12), teaMat);
  disp.position.set(-0.68, 1.0, 0.28);
  g.add(disp);

  for (let i = 0; i < 3; i++) {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.28), jarMat);
    tray.position.set(-0.15 + i * 0.42, 0.85, 0.28);
    g.add(tray);
  }

  // Bangku panjang kayu pembeli
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.34), woodMat);
  bench.position.set(0, 0.21, 1.12);
  g.add(bench);

  if (withVendor) {
    const vendor = createPedestrianWithBag({
      shirtColor: 0xea580c,
      pantsColor: 0x1e293b,
      hasBag: false,
    });
    vendor.position.set(0.15, 0, -0.45);
    g.add(vendor);
  }

  return g;
}

export const STREETLIFE_ASSET_CATALOG = [
  {
    id: 'life_pedestrian',
    name: 'Pejalan Kaki (Tas Ransel)',
    category: 'Aktivitas Trotoar',
    size: '0.6 × 0.5 × 1.65 m',
    desc: 'Mahasiswa / pejalan kaki yang berjalan di trotoar memakai tas ransel lengkap dengan saku depan dan tali bahu.',
    build: () => createPedestrianWithBag(),
    cameraDist: 3.4,
  },
  {
    id: 'life_gerobak_bakso',
    name: 'Gerobak PKL (Bakso / Mie)',
    category: 'Aktivitas Trotoar',
    size: '1.8 × 1.4 × 2.8 m',
    desc: 'Gerobak pedagang kaki lima pinggir jalan lengkap dengan etalase kaca, dandang stainless, payung besar, bangku plastik, dan penjual.',
    build: () => createGerobakStall(),
    cameraDist: 5.8,
  },
  {
    id: 'life_warung_tenda',
    name: 'Tenda Jualan (Es Teh / Warkop)',
    category: 'Aktivitas Trotoar',
    size: '2.7 × 2.2 × 2.4 m',
    desc: 'Warung tenda terpal pinggir jalan dengan spanduk, meja dagangan gorengan/es teh, bangku kayu, dan penjual.',
    build: () => createTendaStall(),
    cameraDist: 6.4,
  },
];
