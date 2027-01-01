import * as THREE from 'three';
import {
  ROAD,
  createArterialBuswayRoad,
  createStandardTwoLaneRoad,
  createKosanAlleyRoad,
  createFourWayIntersection,
  createYarsiDropoffLoop,
  createTrafficLight,
  createStreetLight,
  createRoadSign,
  createBollard,
  createStreetTree,
  createTransjakartaHalte,
} from '../assets/roads/index.js';
import { createYarsiCampusComplex } from '../assets/buildings/index.js';

function makeLocationMarker(label, color = '#16a34a', sublabel = '') {
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 744, 136, 28);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 384, sublabel ? 60 : 80);

  if (sublabel) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 26px sans-serif';
    ctx.fillText(sublabel, 384, 108);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
  );
  sprite.scale.set(18.5, 3.85, 1);
  sprite.position.y = 6.2;
  group.add(sprite);

  // Subtle dashed footprint outline on the ground for future buildings
  const pinMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2 });
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.6, 10), pinMat);
  pin.position.y = 1.8;
  group.add(pin);

  return group;
}

/**
 * Builds the connected open-world Stage 1 road layout preview:
 * - Jl. Letjend Suprapto (Arterial + TransJakarta Busway) running East-West (X axis)
 * - Simpang 4-Arah (Perempatan) with traffic lights
 * - Jalan Kota 2 Lajur running South to Gang Kosan (conblock + polisi tidur)
 * - Jalan Akses Kampus & Bundaran Drop-Off Universitas YARSI (North side of main road)
 *
 * No full buildings yet — only light footprint pads and location pins as requested!
 */
export function buildDemoRoadNetwork() {
  const world = new THREE.Group();
  world.name = 'demo_road_network';

  const T = ROAD.TILE_SIZE; // 24m

  // Large subtle ground plane (urban plot base)
  const groundGeo = new THREE.PlaneGeometry(240, 200);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x6b7b5d, roughness: 0.96, metalness: 0.0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  world.add(ground);

  // === 1. Main East-West Arterial Road: Jl. Letjend Suprapto (Busway) ===
  const arterialXPositions = [-2 * T, -T, T, 2 * T];
  arterialXPositions.forEach((x, idx) => {
    const seg = createArterialBuswayRoad({
      length: T,
      withBarriers: true,
      withStencils: idx === 1 || idx === 2,
    });
    seg.rotation.y = Math.PI / 2;
    seg.position.set(x, 0, 0);
    world.add(seg);

    // Streetlights along both sidewalks
    for (const side of [-1, 1]) {
      const lamp = createStreetLight({ side: -side });
      lamp.rotation.y = Math.PI / 2;
      lamp.position.set(x, ROAD.SIDEWALK_HEIGHT, side * 10.6);
      world.add(lamp);
    }

    // Tropical shade trees on outer sidewalk
    const tree1 = createStreetTree({ seed: idx });
    tree1.position.set(x - 6, ROAD.SIDEWALK_HEIGHT, 10.9);
    const tree2 = createStreetTree({ seed: idx + 1 });
    tree2.position.set(x + 6, ROAD.SIDEWALK_HEIGHT, -10.9);
    world.add(tree1, tree2);
  });

  // === 2. Central 4-Way Intersection ===
  const inter = createFourWayIntersection();
  inter.position.set(0, 0, 0);
  world.add(inter);

  // Traffic lights on corners
  const tlConfigs = [
    { x: -10.4, z: 10.4, rot: 0, color: 'green' },
    { x: 10.4, z: -10.4, rot: Math.PI, color: 'green' },
    { x: 10.4, z: 10.4, rot: Math.PI / 2, color: 'red' },
    { x: -10.4, z: -10.4, rot: -Math.PI / 2, color: 'red' },
  ];
  for (const cfg of tlConfigs) {
    const tl = createTrafficLight({ activeColor: cfg.color });
    tl.position.set(cfg.x, ROAD.SIDEWALK_HEIGHT, cfg.z);
    tl.rotation.y = cfg.rot;
    world.add(tl);
  }

  // Halte TransJakarta near the west side of campus
  const halte = createTransjakartaHalte();
  halte.rotation.y = Math.PI / 2;
  halte.position.set(-T, 0, -10.6);
  world.add(halte);

  // Road signs
  const signBusway = createRoadSign({ type: 'busway' });
  signBusway.position.set(T - 4, ROAD.SIDEWALK_HEIGHT, 9.8);
  signBusway.rotation.y = Math.PI;
  world.add(signBusway);

  const signYarsi = createRoadSign({ type: 'yarsi' });
  signYarsi.position.set(11, ROAD.SIDEWALK_HEIGHT, -10.2);
  world.add(signYarsi);

  // === 3. North Branch: Access Road → Bundaran Drop-Off Universitas YARSI ===
  const northConnector = createStandardTwoLaneRoad({ length: 16, withCrosswalk: true });
  northConnector.position.set(0, 0, -T / 2 - 8);
  world.add(northConnector);

  const dropoff = createYarsiDropoffLoop();
  dropoff.position.set(0, 0, -T / 2 - 16 - 12);
  world.add(dropoff);

  // Bollards framing the campus drop-off walkway
  for (let bx = -10; bx <= 10; bx += 4) {
    const bollard = createBollard();
    bollard.position.set(bx, ROAD.SIDEWALK_HEIGHT, -T / 2 - 16 - 21.5);
    world.add(bollard);
  }

  // === Full Universitas YARSI & RS YARSI Campus Complex (Tahap 2) ===
  const yarsiComplex = createYarsiCampusComplex();
  yarsiComplex.position.set(0, 0, -T / 2 - 16 - 29.5);
  world.add(yarsiComplex);

  // Framing tropical shade trees near campus corners
  for (const [tx, tz, s] of [
    [-26, -T / 2 - 16 - 18, 0],
    [-20, -T / 2 - 16 - 19, 1],
    [16, -T / 2 - 16 - 18, 2],
    [28, -T / 2 - 16 - 17, 1],
  ]) {
    const t = createStreetTree({ seed: s });
    t.position.set(tx, 0, tz);
    t.scale.setScalar(1.25);
    world.add(t);
  }

  const yarsiMarker = makeLocationMarker('UNIVERSITAS YARSI', '#dc2626', 'Kampus Utama & RS YARSI');
  yarsiMarker.position.set(0, 34, -T / 2 - 16 - 29.5);
  world.add(yarsiMarker);

  // === 4. South Branch: Connector → Gang Kosan (Conblock + Polisi Tidur) ===
  const southConnector = createStandardTwoLaneRoad({ length: T, withCrosswalk: false });
  southConnector.position.set(0, 0, T);
  world.add(southConnector);

  const gang1 = createKosanAlleyRoad({ length: 18, withSpeedBump: true });
  gang1.position.set(0, 0, T + T / 2 + 9);
  world.add(gang1);

  // Light footprint lots for future Kosan area
  const kosPad = new THREE.Mesh(
    new THREE.BoxGeometry(26, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.9, transparent: true, opacity: 0.24 }),
  );
  kosPad.position.set(-18, 0.01, T + T / 2 + 9);
  world.add(kosPad);

  const kosMarker = makeLocationMarker('AREA KOSAN', '#0284c7', 'Titik Awal / Spawn Pemain');
  kosMarker.position.set(-18, 0.5, T + T / 2 + 9);
  world.add(kosMarker);

  const streetMarker = makeLocationMarker('JL. LETJEND SUPRAPTO', '#eab308', 'Jalur TransJakarta / Busway');
  streetMarker.position.set(T * 1.4, 0.5, 0);
  world.add(streetMarker);

  return world;
}
