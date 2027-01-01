import * as THREE from 'three';
import { COLORS, ROAD } from './constants.js';
import { getSignTexture, getTactileTexture } from '../textures.js';

/**
 * Modular concrete/orange Busway MCB separator barrier.
 */
export function createBuswayBarrier({ length = 2.2, orange = true } = {}) {
  const group = new THREE.Group();
  group.name = 'prop_busway_barrier';

  const concMat = new THREE.MeshStandardMaterial({ color: COLORS.BARRIER_CONCRETE, roughness: 0.9 });
  const topMat = new THREE.MeshStandardMaterial({
    color: orange ? COLORS.BARRIER_ORANGE : COLORS.BARRIER_CONCRETE,
    roughness: 0.65,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, length), concMat);
  base.position.y = 0.14;
  base.castShadow = true;
  base.receiveShadow = true;

  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.48, length - 0.14), topMat);
  upper.position.y = 0.52;
  upper.castShadow = true;
  upper.receiveShadow = true;

  group.add(base, upper);
  return group;
}

/**
 * Jakarta Traffic Light Pole (Lampu Merah / Kuning / Hijau).
 */
export function createTrafficLight({ activeColor = 'green' } = {}) {
  const group = new THREE.Group();
  group.name = 'prop_traffic_light';

  const metalMat = new THREE.MeshStandardMaterial({
    color: COLORS.METAL_DARK,
    roughness: 0.48,
    metalness: 0.65,
  });

  // Base flange
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.2, 12), metalMat);
  flange.position.y = 0.1;
  group.add(flange);

  // Vertical pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.2, 12), metalMat);
  pole.position.y = 2.6;
  pole.castShadow = true;
  group.add(pole);

  // Horizontal arm
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 2.8, 10), metalMat);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(1.35, 4.95, 0);
  arm.castShadow = true;
  group.add(arm);

  // Housing box
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.36), metalMat);
  box.position.set(2.35, 4.45, 0);
  box.castShadow = true;
  group.add(box);

  // Signal lamps
  const lamps = [
    { name: 'red', y: 4.78, color: 0xef4444 },
    { name: 'yellow', y: 4.45, color: 0xfacc15 },
    { name: 'green', y: 4.12, color: 0x22c55e },
  ];
  const lensGeo = new THREE.CircleGeometry(0.11, 16);
  for (const lamp of lamps) {
    const isOn = lamp.name === activeColor;
    const mat = new THREE.MeshStandardMaterial({
      color: isOn ? lamp.color : 0x1f2937,
      emissive: isOn ? lamp.color : 0x000000,
      emissiveIntensity: isOn ? 1.8 : 0,
      roughness: 0.25,
    });
    const lens = new THREE.Mesh(lensGeo, mat);
    lens.position.set(2.35, lamp.y, 0.19);
    group.add(lens);
  }

  return group;
}

/**
 * Jakarta Streetlight (Lampu Jalan PJU).
 */
export function createStreetLight({ side = 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'prop_streetlight';

  const poleMat = new THREE.MeshStandardMaterial({
    color: COLORS.METAL_GREY,
    roughness: 0.45,
    metalness: 0.65,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.4, 10), poleMat);
  base.position.y = 0.2;
  group.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 6.2, 10), poleMat);
  shaft.position.y = 3.1;
  shaft.castShadow = true;
  group.add(shaft);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.08), poleMat);
  arm.position.set(side * 0.8, 6.1, 0);
  arm.rotation.z = side * 0.14;
  arm.castShadow = true;
  group.add(arm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.28), poleMat);
  head.position.set(side * 1.55, 6.22, 0);
  group.add(head);

  const bulb = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.18),
    new THREE.MeshBasicMaterial({ color: 0xfff4cc }),
  );
  bulb.rotation.x = Math.PI / 2;
  bulb.position.set(side * 1.55, 6.15, 0);
  group.add(bulb);

  return group;
}

/**
 * Indonesian Road Sign (Rambu Lalu Lintas / Penunjuk Arah).
 */
export function createRoadSign({ type = 'busway' } = {}) {
  const group = new THREE.Group();
  group.name = `prop_sign_${type}`;

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.45,
    metalness: 0.7,
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.0, 10), poleMat);
  pole.position.y = 1.5;
  pole.castShadow = true;
  group.add(pole);

  const plateMat = new THREE.MeshStandardMaterial({
    map: getSignTexture({ type }),
    transparent: true,
    roughness: 0.35,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), plateMat);
  plate.position.set(0, 2.75, 0.06);
  plate.castShadow = true;
  group.add(plate);

  return group;
}

/**
 * Sidewalk Bollard (Tiang Pembatas Trotoar anti-motor).
 */
export function createBollard() {
  const group = new THREE.Group();
  group.name = 'prop_bollard';

  const bodyMat = new THREE.MeshStandardMaterial({ color: COLORS.METAL_DARK, roughness: 0.45, metalness: 0.6 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.85, 12), bodyMat);
  body.position.y = 0.425;
  body.castShadow = true;
  group.add(body);

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.082, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: COLORS.KANSTIN_YELLOW, roughness: 0.5 }),
  );
  band.position.y = 0.68;
  group.add(band);

  return group;
}

/**
 * Simple Tropical Shade Tree (Pohon Peneduh Trotoar Jakarta).
 */
export function createStreetTree({ seed = 0 } = {}) {
  const group = new THREE.Group();
  group.name = 'prop_street_tree';

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.2, 8), trunkMat);
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const foliageColors = [0x3d7335, 0x4b873b, 0x2f6129];
  const crownPositions = [
    [0, 3.8, 0, 1.55],
    [0.9, 3.3, 0.4, 1.05],
    [-0.85, 3.4, -0.35, 1.1],
    [0.2, 4.4, -0.5, 0.95],
  ];
  crownPositions.forEach(([x, y, z, r], i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: foliageColors[(i + seed) % foliageColors.length],
      roughness: 0.9,
      flatShading: true,
    });
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
    puff.position.set(x, y, z);
    puff.scale.y = 0.78;
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  });

  // Tree pit rim on sidewalk
  const pitMat = new THREE.MeshStandardMaterial({ color: 0x525252, roughness: 0.9 });
  const pit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 1.3), pitMat);
  pit.position.y = 0.04;
  group.add(pit);

  return group;
}

/**
 * Simple Halte TransJakarta Shelter Platform Module (for roadside busway stop context).
 */
export function createTransjakartaHalte() {
  const group = new THREE.Group();
  group.name = 'prop_halte_transjakarta';

  const platformLen = 10;
  const platformW = 2.6;
  const platformH = 0.95;

  const baseMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.8 });
  const platform = new THREE.Mesh(new THREE.BoxGeometry(platformW, platformH, platformLen), baseMat);
  platform.position.y = platformH / 2;
  platform.castShadow = true;
  platform.receiveShadow = true;
  group.add(platform);

  // Yellow tactile edge strip on platform
  const tac = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, platformLen),
    new THREE.MeshStandardMaterial({ map: getTactileTexture({ repeatY: 16 }), roughness: 0.8 }),
  );
  tac.rotation.x = -Math.PI / 2;
  tac.position.set(-platformW / 2 + 0.3, platformH + 0.01, 0);
  group.add(tac);

  // TransJakarta blue canopy pillars & roof
  const blueMat = new THREE.MeshStandardMaterial({
    color: COLORS.TRANSJAKARTA_BLUE,
    roughness: 0.45,
    metalness: 0.3,
  });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(platformW + 0.8, 0.22, platformLen + 0.6), blueMat);
  roof.position.y = platformH + 2.85;
  roof.castShadow = true;
  group.add(roof);

  // White accent fascia stripe on roof
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(platformW + 0.84, 0.08, platformLen + 0.64),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  );
  stripe.position.y = platformH + 2.82;
  group.add(stripe);

  const pillarGeo = new THREE.BoxGeometry(0.14, 2.8, 0.14);
  for (const z of [-4.2, -1.4, 1.4, 4.2]) {
    const p1 = new THREE.Mesh(pillarGeo, blueMat);
    p1.position.set(platformW / 2 - 0.18, platformH + 1.4, z);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(pillarGeo, blueMat);
    p2.position.set(-platformW / 2 + 0.18, platformH + 1.4, z);
    p2.castShadow = true;
    group.add(p1, p2);
  }

  // Translucent glass side wall (back)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.35,
    roughness: 0.15,
    metalness: 0.1,
  });
  const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, platformLen - 0.8), glassMat);
  backGlass.position.set(platformW / 2 - 0.18, platformH + 1.25, 0);
  group.add(backGlass);

  // Ramp down at +Z end
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(platformW * 0.7, 0.15, 2.4), baseMat);
  ramp.position.set(0, platformH / 2 - 0.12, platformLen / 2 + 1.1);
  ramp.rotation.x = 0.38;
  group.add(ramp);

  // Blue busway sign on roof corner
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshStandardMaterial({ map: getSignTexture({ type: 'busway' }), transparent: true }),
  );
  sign.position.set(0, platformH + 3.55, platformLen / 2 + 0.32);
  group.add(sign);

  return group;
}
