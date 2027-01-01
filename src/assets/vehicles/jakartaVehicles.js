import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Material dipakai bersama antar kendaraan supaya hemat memori
const cache = new Map();
function mat(color, roughness = 0.5, metalness = 0.1, glow = false) {
  const key = [color, roughness, metalness, glow].join();
  if (!cache.has(key)) {
    cache.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        emissive: glow ? color : 0x000000,
        emissiveIntensity: glow ? 0.78 : 0,
      }),
    );
  }
  return cache.get(key);
}

const paint = (c) => mat(c, 0.26, 0.36);
const DARK = () => mat(0x17191d, 0.75, 0.05);
const CLAD = () => mat(0x7c828a, 0.45, 0.38);
const SILVER = () => mat(0xc4c9d0, 0.32, 0.65);
const GLASS = () => mat(0x1b2a38, 0.08, 0.62);
const CHROME = () => mat(0xd8dde3, 0.2, 0.88);
const HEAD = () => mat(0xfff6d5, 0.25, 0, true);
const TAIL = () => mat(0xe11d2e, 0.25, 0, true);
const AMBER = () => mat(0xffa726, 0.25, 0, true);
const RED_SHOCK = () => mat(0xdc2626, 0.35, 0.45);

function add(g, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
const box = (g, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) =>
  add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);

/** Batang silinder dari titik a ke titik b. */
function tube(g, a, b, r, material) {
  const va = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(va);
  const len = dir.length();
  if (len < 1e-4) return null;
  const m = add(g, new THREE.CylinderGeometry(r, r, len, 10), material);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/**
 * Bentuk bodi dari profil samping. Titik [z,y], lengkung [cz,cy,z,y],
 * lengkung roda {arch:[z,y,r]}.
 */
function profile(g, points, width, material, bevel = 0.05) {
  const s = new THREE.Shape();
  points.forEach((p, i) => {
    if (p.arch) s.absarc(p.arch[0], p.arch[1], p.arch[2], Math.PI, 0, true);
    else if (i === 0) s.moveTo(...p);
    else if (p.length === 4) s.quadraticCurveTo(...p);
    else s.lineTo(...p);
  });
  const depth = Math.max(0.02, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  return add(g, geo, material);
}

/**
 * Roda standar (5-spoke) atau velg turbine 20 inci (IONIQ 5).
 */
function wheel(g, x, z, r, w, { turbine = false } = {}) {
  const t = r * 0.24;
  const tire = new THREE.TorusGeometry(r - t, t, 10, 24);
  tire.scale(1, 1, w / (t * 2)).rotateY(Math.PI / 2);
  add(g, tire, DARK(), x, r, z);
  add(
    g,
    new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 0.52, 20),
    mat(turbine ? 0x1e2228 : 0x3a3f46, 0.45, 0.65),
    x,
    r,
    z,
    0,
    0,
    Math.PI / 2,
  );

  const spokes = turbine ? 10 : 5;
  for (let i = 0; i < spokes; i++) {
    const ang = (i * Math.PI) / spokes;
    box(g, w * 0.76, r * 1.18, r * (turbine ? 0.065 : 0.1), CHROME(), x, r, z, ang);
  }
  if (turbine) {
    // Inner turbine rim ring
    const ring = new THREE.TorusGeometry(r * 0.52, r * 0.04, 6, 20);
    ring.rotateY(Math.PI / 2);
    add(g, ring, CHROME(), x + (x >= 0 ? w * 0.34 : -w * 0.34), r, z);
  }
  add(
    g,
    new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 0.86, 12),
    CHROME(),
    x,
    r,
    z,
    0,
    0,
    Math.PI / 2,
  );
}

/** Gabungkan mesh per material: draw call jauh lebih sedikit. */
function bake(group, name) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(geo);
  });
  const out = new THREE.Group();
  out.name = name;
  for (const [material, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
    geos.forEach((geo) => geo.dispose());
  }
  return out;
}

function addRider(g) {
  const jacket = mat(0x17924a, 0.65);
  const jacketDark = mat(0x122620, 0.72);
  const pants = mat(0x222b3a, 0.85);
  const skin = mat(0xc99570, 0.75);
  for (const s of [-1, 1]) {
    tube(g, [s * 0.11, 0.94, -0.36], [s * 0.15, 0.9, 0.06], 0.085, pants);
    tube(g, [s * 0.15, 0.9, 0.06], [s * 0.13, 0.43, 0.18], 0.068, pants);
    box(g, 0.12, 0.08, 0.24, DARK(), s * 0.13, 0.42, 0.22);
    tube(g, [s * 0.2, 1.38, -0.24], [s * 0.29, 1.18, 0.04], 0.062, jacket);
    tube(g, [s * 0.29, 1.18, 0.04], [s * 0.29, 1.13, 0.4], 0.05, jacketDark);
    add(g, new THREE.SphereGeometry(0.05, 10, 8), skin, s * 0.29, 1.13, 0.42);
  }
  add(g, new THREE.CapsuleGeometry(0.19, 0.34, 6, 14), jacket, 0, 1.2, -0.3, 0.2);
  box(g, 0.41, 0.055, 0.41, mat(0xe8f55a, 0.45, 0, true), 0, 1.26, -0.29, 0.2);
  add(g, new THREE.SphereGeometry(0.125, 16, 12), skin, 0, 1.62, -0.2);
  add(
    g,
    new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    jacket,
    0,
    1.65,
    -0.21,
    -0.15,
  );
  box(g, 0.22, 0.075, 0.045, GLASS(), 0, 1.65, -0.04);
}

/**
 * Skuter Vespa GTS/Primavera (atau versi Ojol dengan dudukan HP & pengendara).
 */
function scooter(bodyColor, rider) {
  const g = new THREE.Group();
  const body = paint(bodyColor);
  wheel(g, 0, 0.68, 0.25, 0.12);
  wheel(g, 0, -0.66, 0.25, 0.14);

  // Bodi belakang membulat ("bokong tawon" khas Vespa)
  profile(
    g,
    [
      [-0.96, 0.55],
      { arch: [-0.66, 0.27, 0.3] },
      [-0.14, 0.34],
      [-0.1, 0.64],
      [-0.28, 0.8, -0.6, 0.79],
      [-0.95, 0.79, -0.96, 0.55],
    ],
    0.52,
    body,
    0.1,
  );
  // Dek kaki + karpet karet tengah
  box(g, 0.44, 0.09, 0.68, body, 0, 0.32, 0.1);
  box(g, 0.34, 0.02, 0.52, DARK(), 0, 0.375, 0.1);
  // Tameng depan melengkung
  profile(
    g,
    [
      [0.3, 0.3],
      [0.46, 0.33],
      [0.64, 0.62, 0.55, 1.02],
      [0.45, 1.02],
      [0.47, 0.62, 0.3, 0.3],
    ],
    0.48,
    body,
    0.045,
  );
  // "Dasi" grille depan khas Vespa + kisi krom
  box(g, 0.11, 0.36, 0.05, body, 0, 0.76, 0.57, -0.15);
  for (let i = 0; i < 3; i++) {
    box(g, 0.075, 0.02, 0.025, CHROME(), 0, 0.66 + i * 0.045, 0.605, -0.15);
  }
  // Spatbor depan + jambul krom (fender crest)
  profile(
    g,
    [
      [0.4, 0.42],
      [0.42, 0.62, 0.68, 0.61],
      [0.94, 0.58, 0.98, 0.38],
      [0.9, 0.4],
      [0.68, 0.58, 0.47, 0.42],
    ],
    0.23,
    body,
    0.025,
  );
  box(g, 0.032, 0.035, 0.14, CHROME(), 0, 0.63, 0.74, 0.15);

  // Shock depan merah (ikonik di Vespa GTS!)
  tube(g, [-0.08, 0.27, 0.67], [-0.07, 0.52, 0.6], 0.036, RED_SHOCK());

  // Jok berkontur + white piping + behel belakang krom
  profile(
    g,
    [
      [-0.84, 0.84],
      [-0.12, 0.8],
      [-0.16, 0.94, -0.42, 0.9],
      [-0.62, 0.96, -0.84, 0.92],
    ],
    0.32,
    DARK(),
    0.04,
  );
  // White piping tipis di tepi jok
  for (const s of [-1, 1]) {
    box(g, 0.012, 0.014, 0.68, mat(0xf4f4f0, 0.4), s * 0.16, 0.9, -0.48, -0.05);
  }
  // Behel pegangan krom belakang
  const grab = new THREE.TorusGeometry(0.15, 0.016, 8, 18, Math.PI);
  grab.rotateX(Math.PI / 2);
  grab.rotateZ(Math.PI);
  add(g, grab, CHROME(), 0, 0.86, -0.84);

  // CVT silver cover di sisi kiri belakang
  box(g, 0.08, 0.15, 0.44, SILVER(), -0.14, 0.3, -0.5);

  for (const s of [-1, 1]) {
    tube(g, [s * 0.09, 0.25, 0.68], [s * 0.07, 0.72, 0.53], 0.025, CHROME());
    tube(g, [s * 0.1, 1.11, 0.48], [s * 0.34, 1.12, 0.44], 0.022, DARK());
    tube(g, [s * 0.17, 1.13, 0.48], [s * 0.34, 1.34, 0.46], 0.009, CHROME());
    add(g, new THREE.SphereGeometry(0.062, 14, 10), CHROME(), s * 0.34, 1.36, 0.46).scale.z = 0.35;
    box(g, 0.012, 0.03, 0.4, CHROME(), s * 0.265, 0.55, -0.55);
    // Lampu sein depan di tameng
    box(g, 0.055, 0.12, 0.025, mat(0xeef2f6, 0.2, 0.2, true), s * 0.17, 0.68, 0.56, -0.18);
  }

  // Kepala stang dan lampu bulat krom
  add(g, new THREE.SphereGeometry(0.13, 18, 14), body, 0, 1.1, 0.49).scale.set(1.25, 0.85, 1);
  add(g, new THREE.TorusGeometry(0.08, 0.015, 8, 24), CHROME(), 0, 1.1, 0.62);
  add(g, new THREE.SphereGeometry(0.076, 16, 12), HEAD(), 0, 1.1, 0.61).scale.z = 0.4;
  box(g, 0.16, 0.08, 0.04, TAIL(), 0, 0.66, -1.04);
  box(g, 0.18, 0.1, 0.02, mat(0xf2f2ee, 0.6), 0, 0.5, -1.04);
  tube(g, [0.17, 0.28, -0.25], [0.19, 0.34, -0.9], 0.055, CHROME());

  if (rider) {
    // Dudukan HP navigasi di stang kiri (khas Ojol!)
    tube(g, [-0.14, 1.12, 0.48], [-0.14, 1.24, 0.45], 0.008, DARK());
    box(g, 0.085, 0.14, 0.018, DARK(), -0.14, 1.26, 0.45, -0.25);
    box(g, 0.07, 0.12, 0.008, mat(0x38bdf8, 0.2, 0, true), -0.14, 1.26, 0.438, -0.25);
    addRider(g);
  }
  return g;
}

export function createOjolMotor() {
  return bake(scooter(0x17924a, true), 'veh_ojol');
}

export function createRegularMotor({ color = 0xb7d8c8 } = {}) {
  return bake(scooter(color, false), 'veh_motor');
}

/**
 * Helper: build a single wheel centered at (0, 0, 0) so rotating rotation.x spins around its axle.
 */
function buildCenteredWheel(r, w, name) {
  const temp = new THREE.Group();
  wheel(temp, 0, 0, r, w);
  // wheel() places center at y = r; shift down by -r so axle is at origin (0, 0, 0)
  temp.position.y = -r;
  return bake(temp, name);
}

/**
 * Rigged Player Scooter (Vespa Matic):
 * - Separate spinning frontWheel & rearWheel
 * - Steering assembly (steerPivot): handlebars, grips, mirrors, headlight, front fork, fender & frontWheel
 * - Dynamic brake light (bright emissive lens + glow halo + red PointLight when braking)
 * - 5 exact Object3D IK anchors: seat, gripLeft, gripRight (children of steerPivot!), footrestLeft, footrestRight
 */
export function createRiggedPlayerScooter({ color = 0xf1f5f9 } = {}) {
  const root = new THREE.Group();
  root.name = 'player_scooter_rigged';
  const body = paint(color);

  // === 1. STATIC CHASSIS (baked per material) ===
  const chassisTemp = new THREE.Group();
  // Rear body ("bokong tawon")
  profile(
    chassisTemp,
    [
      [-0.96, 0.55],
      { arch: [-0.66, 0.27, 0.3] },
      [-0.14, 0.34],
      [-0.1, 0.64],
      [-0.28, 0.8, -0.6, 0.79],
      [-0.95, 0.79, -0.96, 0.55],
    ],
    0.52,
    body,
    0.1,
  );
  // Footboard deck + rubber mat
  box(chassisTemp, 0.46, 0.09, 0.68, body, 0, 0.32, 0.1);
  box(chassisTemp, 0.36, 0.02, 0.52, DARK(), 0, 0.375, 0.1);
  // Front curved leg shield
  profile(
    chassisTemp,
    [
      [0.3, 0.3],
      [0.46, 0.33],
      [0.64, 0.62, 0.55, 1.02],
      [0.45, 1.02],
      [0.47, 0.62, 0.3, 0.3],
    ],
    0.48,
    body,
    0.045,
  );
  // Vespa front "dasi" grille + chrome vents
  box(chassisTemp, 0.11, 0.36, 0.05, body, 0, 0.76, 0.57, -0.15);
  for (let i = 0; i < 3; i++) {
    box(chassisTemp, 0.075, 0.02, 0.025, CHROME(), 0, 0.66 + i * 0.045, 0.605, -0.15);
  }
  // Contoured seat + white piping + chrome rear grab rail
  profile(
    chassisTemp,
    [
      [-0.84, 0.84],
      [-0.12, 0.8],
      [-0.16, 0.94, -0.42, 0.9],
      [-0.62, 0.96, -0.84, 0.92],
    ],
    0.32,
    DARK(),
    0.04,
  );
  for (const s of [-1, 1]) {
    box(chassisTemp, 0.012, 0.014, 0.68, mat(0xf4f4f0, 0.4), s * 0.16, 0.9, -0.48, -0.05);
    box(chassisTemp, 0.012, 0.03, 0.4, CHROME(), s * 0.265, 0.55, -0.55);
    // Front daytime running / turn lamps on leg shield
    box(chassisTemp, 0.055, 0.12, 0.025, mat(0xeef2f6, 0.2, 0.2, true), s * 0.17, 0.68, 0.56, -0.18);
  }
  const grab = new THREE.TorusGeometry(0.15, 0.016, 8, 18, Math.PI);
  grab.rotateX(Math.PI / 2);
  grab.rotateZ(Math.PI);
  add(chassisTemp, grab, CHROME(), 0, 0.86, -0.84);

  // CVT silver cover + chrome exhaust + rear taillight chrome housing
  box(chassisTemp, 0.08, 0.15, 0.44, SILVER(), -0.14, 0.3, -0.5);
  tube(chassisTemp, [0.17, 0.28, -0.25], [0.19, 0.34, -0.9], 0.055, CHROME());
  box(chassisTemp, 0.24, 0.12, 0.05, CHROME(), 0, 0.67, -1.02);

  root.add(bake(chassisTemp, 'scooter_chassis'));

  // === 2. SPINNING REAR WHEEL ===
  const WHEEL_RADIUS = 0.25;
  const rearWheel = buildCenteredWheel(WHEEL_RADIUS, 0.14, 'scooter_rear_wheel');
  rearWheel.position.set(0, WHEEL_RADIUS, -0.66);
  root.add(rearWheel);

  // === 3. STEERING ASSEMBLY (Handlebars, Mirrors, Headlight, Fork, Fender, Front Wheel) ===
  const STEER_ORIGIN = new THREE.Vector3(0, 0.72, 0.51);
  const steerPivot = new THREE.Group();
  steerPivot.name = 'scooter_steer_pivot';
  steerPivot.position.copy(STEER_ORIGIN);
  root.add(steerPivot);

  const steerTemp = new THREE.Group();
  // Front fender + chrome crest
  profile(
    steerTemp,
    [
      [0.4, 0.42],
      [0.42, 0.62, 0.68, 0.61],
      [0.94, 0.58, 0.98, 0.38],
      [0.9, 0.4],
      [0.68, 0.58, 0.47, 0.42],
    ],
    0.23,
    body,
    0.025,
  );
  box(steerTemp, 0.032, 0.035, 0.14, CHROME(), 0, 0.63, 0.74, 0.15);
  // Red Vespa front shock + fork legs
  tube(steerTemp, [-0.08, 0.27, 0.67], [-0.07, 0.52, 0.6], 0.036, RED_SHOCK());
  for (const s of [-1, 1]) {
    tube(steerTemp, [s * 0.09, 0.25, 0.68], [s * 0.07, 0.72, 0.53], 0.025, CHROME());
    // Ergonomic swept-back handlebars & rubber grips so rider grips naturally with relaxed elbow bend
    tube(steerTemp, [s * 0.1, 1.11, 0.45], [s * 0.35, 1.11, 0.27], 0.022, DARK());
    // Brake lever right in front of each grip
    tube(steerTemp, [s * 0.19, 1.1, 0.45], [s * 0.32, 1.09, 0.35], 0.008, CHROME());
    // Chrome bar-end cap
    add(steerTemp, new THREE.SphereGeometry(0.025, 10, 8), CHROME(), s * 0.356, 1.11, 0.266);
    // Twin round chrome mirrors
    tube(steerTemp, [s * 0.17, 1.13, 0.44], [s * 0.34, 1.34, 0.39], 0.009, CHROME());
    add(steerTemp, new THREE.SphereGeometry(0.062, 14, 10), CHROME(), s * 0.34, 1.36, 0.39).scale.z = 0.35;
  }
  // Handlebar cowl + chrome headlight bezel + bright round headlight
  add(steerTemp, new THREE.SphereGeometry(0.13, 18, 14), body, 0, 1.1, 0.49).scale.set(1.25, 0.85, 1);
  add(steerTemp, new THREE.TorusGeometry(0.08, 0.015, 8, 24), CHROME(), 0, 1.1, 0.62);
  add(steerTemp, new THREE.SphereGeometry(0.076, 16, 12), HEAD(), 0, 1.1, 0.61).scale.z = 0.4;

  // Shift baked steering assembly into steerPivot's local frame
  steerTemp.position.set(-STEER_ORIGIN.x, -STEER_ORIGIN.y, -STEER_ORIGIN.z);
  steerPivot.add(bake(steerTemp, 'scooter_steer_mesh'));

  // Spinning front wheel (child of steerPivot so it steers AND spins!)
  const frontWheel = buildCenteredWheel(WHEEL_RADIUS, 0.12, 'scooter_front_wheel');
  frontWheel.position.set(0, WHEEL_RADIUS - STEER_ORIGIN.y, 0.68 - STEER_ORIGIN.z);
  steerPivot.add(frontWheel);

  // === 4. DYNAMIC BRAKE LIGHT + GLOW HALO + POINT LIGHT ===
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff1e2a,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.1,
  });
  const brakeLens = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.095, 0.045), brakeMat);
  brakeLens.position.set(0, 0.67, -1.045);
  root.add(brakeLens);

  // Translucent red bloom halo around taillight (scales up brightly when braking)
  const brakeHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff2a36,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const brakeHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), brakeHaloMat);
  brakeHalo.position.set(0, 0.67, -1.078);
  brakeHalo.rotation.y = Math.PI;
  root.add(brakeHalo);

  // Real dynamic red PointLight behind taillight so asphalt & rear glow red when braking!
  const brakePointLight = new THREE.PointLight(0xff1e2a, 0, 5.0, 2);
  brakePointLight.position.set(0, 0.68, -1.22);
  root.add(brakePointLight);

  // === 5. RIDER IK ANCHOR POINTS ===
  // Character faces +Z on the bike, so +X is character LEFT, -X is character RIGHT.
  const seat = new THREE.Object3D();
  seat.name = 'anchor_seat';
  seat.position.set(0, 0.9, -0.18);
  root.add(seat);

  // Handlebar grip anchors are children of steerPivot -> move automatically when handlebars turn!
  const gripLeft = new THREE.Object3D();
  gripLeft.name = 'anchor_grip_left';
  gripLeft.position.set(0.28 - STEER_ORIGIN.x, 1.11 - STEER_ORIGIN.y, 0.3 - STEER_ORIGIN.z);
  steerPivot.add(gripLeft);

  const gripRight = new THREE.Object3D();
  gripRight.name = 'anchor_grip_right';
  gripRight.position.set(-0.28 - STEER_ORIGIN.x, 1.11 - STEER_ORIGIN.y, 0.3 - STEER_ORIGIN.z);
  steerPivot.add(gripRight);

  // Footrest anchors on the footboard deck
  const footrestLeft = new THREE.Object3D();
  footrestLeft.name = 'anchor_footrest_left';
  footrestLeft.position.set(0.155, 0.435, 0.14);
  root.add(footrestLeft);

  const footrestRight = new THREE.Object3D();
  footrestRight.name = 'anchor_footrest_right';
  footrestRight.position.set(-0.155, 0.435, 0.14);
  root.add(footrestRight);

  return {
    root,
    steerPivot,
    frontWheel,
    rearWheel,
    wheelRadius: WHEEL_RADIUS,
    anchors: {
      seat,
      gripLeft,
      gripRight,
      footrestLeft,
      footrestRight,
    },
    setBrakeLight(braking) {
      brakeMat.emissiveIntensity = braking ? 4.2 : 0.45;
      brakeMat.color.setHex(braking ? 0xff4d5a : 0xb91c1c);
      brakeHaloMat.opacity = braking ? 0.55 : 0.0;
      brakePointLight.intensity = braking ? 3.8 : 0.0;
    },
  };
}

/**
 * Mobil Listrik Hyundai IONIQ 5:
 * - Siluet origami tajam + atap panoramik hitam + spoiler belakang
 * - Lampu Parametric Pixel LED depan (putih) & belakang (merah)
 * - Cladding perak bergaris + wheel-arch silver + velg turbine 20 inci
 */
export function createCenteredWheel({ radius = 0.38, width = 0.27, turbine = true } = {}) {
  const temp = new THREE.Group();
  wheel(temp, 0, 0, radius, width, { turbine });
  temp.position.y = -radius;
  return bake(temp, 'veh_wheel');
}

export function createCityCar({ color = 0xbdb6a6, includeWheels = true } = {}) {
  const g = new THREE.Group();
  const body = paint(color);

  // Bodi bawah dengan lengkung roda lebar
  profile(
    g,
    [
      [-2.16, 0.46],
      [-1.96, 0.3],
      { arch: [-1.42, 0.38, 0.46] },
      { arch: [1.44, 0.38, 0.46] },
      [2.1, 0.32],
      [2.22, 0.52],
      [2.18, 0.86],
      [1.92, 0.99, 1.15, 1.05],
      [-2.04, 1.12],
      [-2.2, 0.86],
    ],
    1.88,
    body,
    0.06,
  );
  // Kaca wrap-around gelap
  profile(
    g,
    [
      [1.22, 1.06],
      [0.42, 1.57],
      [-0.4, 1.66, -1.35, 1.54],
      [-2.04, 1.12],
    ],
    1.68,
    GLASS(),
    0.04,
  );
  // Atap panoramik hitam (matching foto IONIQ 5!)
  profile(
    g,
    [
      [0.44, 1.56],
      [-0.4, 1.68, -1.38, 1.54],
      [-1.38, 1.59],
      [-0.4, 1.73, 0.42, 1.61],
    ],
    1.52,
    DARK(),
    0.02,
  );
  // Pilar C raked & spoiler atap belakang
  profile(
    g,
    [
      [-1.32, 1.54],
      [-1.62, 1.48],
      [-2.08, 1.08],
      [-1.68, 1.08],
    ],
    1.76,
    body,
    0.02,
  );
  box(g, 1.64, 0.06, 0.28, body, 0, 1.56, -1.52, -0.18);

  // Visor depan & belakang hitam untuk lampu Parametric Pixel LED
  box(g, 1.72, 0.16, 0.08, DARK(), 0, 0.84, 2.21);
  box(g, 1.72, 0.17, 0.08, DARK(), 0, 0.96, -2.21);
  // Trim perak bawah visor depan & skid plate bumper depan
  box(g, 1.74, 0.045, 0.09, SILVER(), 0, 0.74, 2.22);
  box(g, 1.38, 0.12, 0.1, SILVER(), 0, 0.36, 2.21);
  box(g, 1.16, 0.14, 0.06, DARK(), 0, 0.47, 2.24);

  // Parametric Pixel LED blocks — Depan (putih) & Belakang (merah)
  for (const s of [-1, 1]) {
    // 2 kotak pixel U-shape di tiap sisi depan
    for (const dx of [0.46, 0.7]) {
      box(g, 0.16, 0.1, 0.03, HEAD(), s * dx, 0.84, 2.255);
      box(g, 0.1, 0.055, 0.035, DARK(), s * dx, 0.855, 2.262);
    }
    // Pixel merah memanjang di belakang
    for (let p = 0; p < 4; p++) {
      box(g, 0.1, 0.09, 0.03, TAIL(), s * (0.24 + p * 0.16), 0.96, -2.255);
    }

    // Pilar B hitam, cladding silver bawah & garis diagonal origami
    box(g, 0.03, 0.56, 0.1, DARK(), s * 0.85, 1.33, -0.22);
    box(g, 0.1, 0.16, 2.35, CLAD(), s * 0.91, 0.38, 0.0);
    box(g, 0.03, 0.14, 1.7, SILVER(), s * 0.945, 0.48, -0.05);
    // Wheel-arch cladding silver (setengah lingkaran)
    for (const z of [1.44, -1.42]) {
      const arch = new THREE.TorusGeometry(0.45, 0.045, 6, 16, Math.PI);
      arch.rotateY(Math.PI / 2);
      add(g, arch, SILVER(), s * 0.925, 0.38, z);
      if (includeWheels) {
        wheel(g, s * 0.82, z, 0.38, 0.27, { turbine: true });
      }
    }
    // Flush door handles & spion bodi
    box(g, 0.018, 0.028, 0.22, CHROME(), s * 0.945, 0.92, 0.22);
    box(g, 0.018, 0.028, 0.22, CHROME(), s * 0.945, 0.93, -0.82);
    box(g, 0.22, 0.12, 0.18, body, s * 1.03, 1.12, 0.98);
  }

  // Pelat nomor depan & belakang
  box(g, 0.44, 0.13, 0.02, mat(0xf4f4f0, 0.6), 0, 0.61, 2.26);
  box(g, 0.44, 0.13, 0.02, mat(0xf4f4f0, 0.6), 0, 0.68, -2.25);

  return bake(g, 'veh_mobil');
}

function makeBusSign(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, 512, 80);
  ctx.fillStyle = '#ffb21a';
  ctx.font = 'bold 32px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let signMat;

/**
 * Bus TransJakarta Maxi 3-Axle (Laksana Cityline 2 / Volvo B11R):
 * - 3 gandar (1 depan + 2 belakang / 3-axle maxi!)
 * - Livery V-chevron biru & cyan + bodi bawah putih
 * - Lampu proyektor triple LED + DRL putih + garis diagonal logo Volvo + pelat kuning
 * - Wiper ganda menyilang, spion tanduk, dan pintu BRT ganda sisi kiri (-X)
 */
export function createTransjakartaBus() {
  const g = new THREE.Group();
  const blue = paint(0x1263c9);
  const blueDeep = paint(0x1d4e89);
  const cyan = paint(0x27b4e8);
  const white = paint(0xeef2f6);

  // Bodi bawah (3-axle wheel arches: front +3.9, rear twin -2.85 & -4.2)
  profile(
    g,
    [
      [-6.15, 0.48],
      { arch: [-4.2, 0.52, 0.6] },
      { arch: [-2.85, 0.52, 0.6] },
      { arch: [3.9, 0.52, 0.64] },
      [6.1, 0.42],
      [6.26, 0.9, 6.2, 1.54],
      [-6.18, 1.54],
    ],
    2.55,
    blue,
    0.08,
  );
  // Kaca kabin panoramik gelap
  profile(
    g,
    [
      [-6.16, 1.54],
      [6.2, 1.54],
      [6.24, 2.55, 6.02, 3.08],
      [-6.16, 3.08],
    ],
    2.5,
    GLASS(),
    0.06,
  );
  // Atap putih + unit AC panjang
  profile(
    g,
    [
      [-6.2, 3.06],
      [6.04, 3.06],
      [6.0, 3.36, 5.55, 3.38],
      [-6.0, 3.38],
    ],
    2.55,
    white,
    0.07,
  );
  box(g, 1.75, 0.24, 4.8, white, 0, 3.54, -1.1);

  for (const s of [-1, 1]) {
    // Pilar jendela samping
    for (const z of [-6.0, -4.5, -3.0, -1.5, 0.0, 1.5, 3.0, 4.5]) {
      box(g, 0.03, 1.5, 0.08, DARK(), s * 1.262, 2.31, z);
    }
    // Panel bawah putih tengah (khas TransJakarta)
    box(g, 0.024, 0.98, 6.8, white, s * 1.282, 0.98, 0.6);

    // Livery V-chevron biru tua & cyan (naik menyilang dari sisi bawah ke jendela)
    for (let i = 0; i < 3; i++) {
      const col = i === 1 ? cyan : blue;
      box(g, 0.03, 2.35, 0.16, col, s * 1.295, 1.9, -2.55 + i * 0.28, -0.34);
      box(g, 0.03, 2.35, 0.16, col, s * 1.295, 1.9, -1.75 + i * 0.28, 0.34);
    }

    // 3-Axle Wheels (depan + ganda belakang!)
    for (const z of [3.9, -2.85, -4.2]) {
      wheel(g, s * 1.12, z, 0.52, 0.36);
    }

    // Spion tanduk khas bus kota
    tube(g, [s * 1.22, 3.02, 6.0], [s * 1.48, 2.8, 6.55], 0.045, DARK());
    box(g, 0.16, 0.54, 0.14, DARK(), s * 1.48, 2.54, 6.55);

    // Rumah lampu proyektor depan (3 titik LED + garis DRL putih miring seperti foto!)
    box(g, 0.54, 0.24, 0.06, DARK(), s * 0.88, 0.94, 6.32, 0, 0, s * 0.22);
    for (let l = -1; l <= 1; l++) {
      add(
        g,
        new THREE.SphereGeometry(0.052, 10, 8),
        HEAD(),
        s * (0.88 + l * 0.14),
        0.96 + l * 0.025,
        6.35,
      ).scale.z = 0.4;
    }
    box(g, 0.44, 0.032, 0.03, HEAD(), s * 0.88, 0.84, 6.355, 0, 0, s * 0.22);

    // Lampu sein sudut atas atap (amber marker lights)
    box(g, 0.16, 0.055, 0.04, AMBER(), s * 1.02, 3.24, 6.18);

    // Lampu belakang vertikal merah
    box(g, 0.22, 0.56, 0.05, TAIL(), s * 0.96, 1.22, -6.27);
  }

  // Panel "senyum" depan biru lebih gelap + diagonal slash & emblem Volvo
  box(g, 1.56, 0.54, 0.05, blueDeep, 0, 1.1, 6.31);
  tube(g, [-0.42, 0.92, 6.345], [0.42, 1.24, 6.345], 0.022, CHROME());
  add(g, new THREE.TorusGeometry(0.085, 0.018, 8, 18), CHROME(), 0, 1.08, 6.355);

  // Wiper kaca depan ganda menyilang
  tube(g, [-0.95, 1.62, 6.26], [0.08, 1.98, 6.26], 0.02, DARK());
  tube(g, [0.95, 1.62, 6.26], [-0.08, 1.92, 6.26], 0.02, DARK());

  // Pintu BRT ganda di sisi -X (sisi halte TransJakarta)
  for (const z of [2.55, -0.95]) {
    box(g, 0.04, 2.32, 1.32, DARK(), -1.3, 1.74, z);
    for (const dz of [-0.31, 0.31]) {
      box(g, 0.05, 2.06, 0.52, GLASS(), -1.31, 1.77, z + dz);
    }
  }

  // Kotak LED rute atas + pelat nomor kuning angkutan umum
  box(g, 2.34, 0.52, 0.05, DARK(), 0, 2.94, 6.24);
  box(g, 0.54, 0.17, 0.03, mat(0xf7c531, 0.45), 0, 0.68, 6.34);

  const bus = bake(g, 'veh_transjakarta');
  signMat ??= new THREE.MeshBasicMaterial({ map: makeBusSign('2 • PULOGADUNG - MONAS') });
  add(bus, new THREE.PlaneGeometry(2.04, 0.34), signMat, 0, 2.94, 6.29);
  return bus;
}
