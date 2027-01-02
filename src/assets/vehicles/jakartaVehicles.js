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

// === Authentic TransJakarta Electric Bus Livery Textures (cached once) ===
let cachedBusMats = null;

function drawTjLogo(ctx, x, y, r = 14) {
  ctx.save();
  ctx.fillStyle = '#0d56a6';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = r * 0.24;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.45, y + r * 0.15);
  ctx.quadraticCurveTo(x - r * 0.1, y - r * 0.55, x + r * 0.15, y);
  ctx.quadraticCurveTo(x + r * 0.35, y + r * 0.45, x + r * 0.5, y - r * 0.2);
  ctx.stroke();
  ctx.restore();
}

function makeBusSideTexture(isHalteSide) {
  const W = 1024;
  const H = 320;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Helper: map normalized longitudinal coordinate t (0 = REAR -6.02m, 1 = FRONT +6.02m)
  // On -X (halte side, PlaneGeometry rotatedY(-PI/2)): u=0 is REAR, u=1 is FRONT -> x = t * W
  // On +X (street side, PlaneGeometry rotatedY(+PI/2)): u=0 is FRONT, u=1 is REAR -> x = (1 - t) * W
  const fx = (t) => (isHalteSide ? t * W : (1 - t) * W);
  const frect = (t0, t1, y, h) => {
    const x0 = fx(t0);
    const x1 = fx(t1);
    ctx.fillRect(Math.min(x0, x1), y, Math.abs(x1 - x0), h);
  };

  // 1. Base crisp white body
  ctx.fillStyle = '#f3f5f8';
  ctx.fillRect(0, 0, W, H);

  // 2. Top roof strip (white middle, deep blue front & rear caps)
  ctx.fillStyle = '#0f52a3';
  frect(0, 0.28, 0, 22);
  frect(0.78, 1.0, 0, 22);

  // 3. Rear blue engine quarter (t: 0 .. 0.285)
  ctx.fillStyle = '#0f52a3';
  frect(0, 0.285, 148, H - 148);

  // 4. Front diagonal blue fascia (like Electric Bus photo!)
  ctx.fillStyle = '#0f52a3';
  ctx.beginPath();
  ctx.moveTo(fx(1.0), 148);
  ctx.lineTo(fx(1.0), H);
  ctx.lineTo(fx(0.855), H);
  ctx.lineTo(fx(0.795), 148);
  ctx.closePath();
  ctx.fill();

  // 5. Upper black panoramic window band
  ctx.fillStyle = '#0d141f';
  ctx.fillRect(8, 20, W - 16, 134);

  // Individual tinted glass panes with subtle sky reflection gradient
  const winGrad = ctx.createLinearGradient(0, 26, 0, 148);
  winGrad.addColorStop(0, '#364b63');
  winGrad.addColorStop(0.35, '#1d2b3b');
  winGrad.addColorStop(1, '#101824');

  const panes = [
    [0.02, 0.135],
    [0.148, 0.273],
    [0.287, 0.416],
    [0.43, 0.558],
    [0.572, 0.697],
    [0.711, 0.83],
    [0.844, 0.975],
  ];
  for (const [t0, t1] of panes) {
    ctx.fillStyle = winGrad;
    frect(t0, t1, 28, 118);
  }

  // 6. BRT Double Folding Doors on Halte side (-X)
  if (isHalteSide) {
    for (const [d0, d1] of [
      [0.31, 0.415],
      [0.635, 0.74],
    ]) {
      ctx.fillStyle = '#11161f';
      frect(d0, d1, 24, 262);
      const mid = (d0 + d1) / 2;
      ctx.fillStyle = winGrad;
      frect(d0 + 0.008, mid - 0.004, 32, 232);
      frect(mid + 0.004, d1 - 0.008, 32, 232);
      // Yellow safety grab bars visible behind door glass
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx(d0 + 0.016), 150);
      ctx.lineTo(fx(mid - 0.01), 195);
      ctx.moveTo(fx(mid + 0.01), 150);
      ctx.lineTo(fx(d1 - 0.016), 195);
      ctx.stroke();
    }
  }

  // 7. Iconic TransJakarta V-Chevron Livery (Cyan & Deep Blue sweeping across mid-rear!)
  const drawChevron = (tCenter, color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(fx(tCenter - 0.125), 14);
    ctx.lineTo(fx(tCenter), 152);
    ctx.lineTo(fx(tCenter + 0.13), 14);
    ctx.stroke();
  };
  drawChevron(0.39, '#1eb8e6', 18);
  drawChevron(0.42, '#0f52a3', 16);
  drawChevron(0.448, '#1eb8e6', 11);

  // Lower white/blue V-kick near rear wheel
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(fx(0.305), 165);
  ctx.lineTo(fx(0.25), 224);
  ctx.lineTo(fx(0.305), 286);
  ctx.stroke();
  ctx.strokeStyle = '#0f52a3';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(fx(0.328), 165);
  ctx.lineTo(fx(0.273), 224);
  ctx.lineTo(fx(0.328), 286);
  ctx.stroke();

  // 8. "ELECTRIC BUS" white graphic + battery icon (always left-to-right readable!)
  const textCenterX = fx(0.62);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ELECTRIC BUS', textCenterX, 134);
  // Battery icon above text
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.strokeRect(textCenterX - 44, 52, 84, 38);
  ctx.fillRect(textCenterX + 40, 63, 7, 16);
  ctx.fillRect(textCenterX - 36, 60, 16, 22);
  ctx.fillRect(textCenterX - 14, 60, 16, 22);
  ctx.fillRect(textCenterX + 8, 60, 16, 22);

  // 9. TransJakarta logo + tagline on crisp white side panel (always left-to-right readable!)
  ctx.textAlign = 'left';
  const logoBaseX = fx(0.62) - 102;
  drawTjLogo(ctx, logoBaseX + 18, 188, 17);
  ctx.fillStyle = '#0d56a6';
  ctx.font = 'italic bold 30px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('trans', logoBaseX + 42, 198);
  ctx.fillStyle = '#1d3b6e';
  ctx.fillText('jakarta', logoBaseX + 116, 198);
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Connecting the Life of Jakarta', logoBaseX + 6, 224);

  // Fleet code box TJ-151 + Call Center 1500-102
  const fleetX = fx(0.47) - 40;
  ctx.strokeStyle = '#0f52a3';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(fleetX, 176, 80, 26);
  ctx.fillStyle = '#0f52a3';
  ctx.font = 'bold 18px ui-monospace, monospace';
  ctx.fillText('TJ-151', fleetX + 7, 195);
  ctx.fillStyle = '#334155';
  ctx.font = '600 11px sans-serif';
  ctx.fillText('Call Center 1500-102', fleetX - 8, 218);

  // 10. Rear engine louvers + wheel arch cutouts matching exact wheel Z (+3.55 & -3.05)
  ctx.fillStyle = '#093c7a';
  for (let i = 0; i < 10; i++) {
    frect(0.025 + i * 0.011, 0.031 + i * 0.011, 212, 62);
  }

  // Exact wheel arch cutouts: front t=0.795, rear t=0.247
  ctx.fillStyle = '#0b0e14';
  for (const tw of [0.247, 0.795]) {
    ctx.beginPath();
    ctx.arc(fx(tw), H, 52, Math.PI, 0, false);
    ctx.fill();
  }

  // Amber side marker lamps & luggage panel seam lines
  ctx.fillStyle = '#f59e0b';
  for (const tm of [0.06, 0.41, 0.71, 0.92]) {
    frect(tm, tm + 0.016, 286, 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBusFrontTexture() {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Blue front body
  ctx.fillStyle = '#0f52a3';
  ctx.fillRect(0, 0, W, H);

  // Black panoramic windshield & top LED header
  ctx.fillStyle = '#0b1019';
  ctx.beginPath();
  ctx.roundRect(22, 26, W - 44, 305, 18);
  ctx.fill();

  // Subtle windshield sky reflection
  const wGrad = ctx.createLinearGradient(0, 95, 0, 325);
  wGrad.addColorStop(0, '#364b63');
  wGrad.addColorStop(0.5, '#192636');
  wGrad.addColorStop(1, '#0f1724');
  ctx.fillStyle = wGrad;
  ctx.fillRect(34, 102, W - 68, 218);

  // Diagonal reflection streak
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(90, 102);
  ctx.lineTo(170, 102);
  ctx.lineTo(75, 320);
  ctx.lineTo(34, 320);
  ctx.closePath();
  ctx.fill();

  // Top amber LED route display + small TJ icon
  drawTjLogo(ctx, 64, 64, 19);
  ctx.fillStyle = '#ffb21a';
  ctx.font = 'bold 28px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('2 | PULOGADUNG - MONAS', 278, 74);
  ctx.textAlign = 'left';

  // Lower dark grille / bumper trim (like photo 5!)
  ctx.fillStyle = '#182230';
  ctx.beginPath();
  ctx.roundRect(38, 355, W - 76, 86, 12);
  ctx.fill();

  // Fleet code badge TJ-151 + Call Center
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(108, 368, 92, 28);
  ctx.fillStyle = '#0f52a3';
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.fillText('TJ-151', 117, 389);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 12px sans-serif';
  ctx.fillText('Call Center 1500-102', 108, 415);

  // Silver accent bar
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(226, 382, 118, 12);

  // Triple projector LED headlights (left & right angled pods)
  for (const side of [-1, 1]) {
    const cx = side < 0 ? 74 : W - 74;
    ctx.fillStyle = '#090d14';
    ctx.beginPath();
    ctx.ellipse(cx, 398, 46, 22, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    for (let k = -1; k <= 1; k++) {
      ctx.fillStyle = '#fff9db';
      ctx.beginPath();
      ctx.arc(cx + k * 24, 398 + side * k * 5, 8.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lower fog light
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(cx + side * 6, 456, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Yellow Indonesian public bus license plate
  ctx.fillStyle = '#facc15';
  ctx.fillRect(194, 446, 124, 34);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.strokeRect(194, 446, 124, 34);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 18px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('B 7248 TGC', 256, 469);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBusRearTexture() {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Authentic TransJakarta blue rear body (like photo 5!)
  ctx.fillStyle = '#0f52a3';
  ctx.fillRect(0, 0, W, H);

  // Recessed rear window
  ctx.fillStyle = '#111b29';
  ctx.beginPath();
  ctx.roundRect(42, 34, W - 84, 210, 22);
  ctx.fill();
  const rwGrad = ctx.createLinearGradient(0, 42, 0, 236);
  rwGrad.addColorStop(0, '#2e4157');
  rwGrad.addColorStop(1, '#121d2b');
  ctx.fillStyle = rwGrad;
  ctx.beginPath();
  ctx.roundRect(52, 44, W - 104, 190, 16);
  ctx.fill();

  // High-mount LED third brake light bar
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(196, 52, 120, 12);

  // Top red corner clearance lamps
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(42, 12, 28, 10);
  ctx.fillRect(W - 70, 12, 28, 10);

  // Centered white "transjakarta" logo + fleet code + Call Center (like photo 5!)
  drawTjLogo(ctx, 168, 282, 17);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 30px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('transjakarta', 194, 292);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(386, 266, 84, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px ui-monospace, monospace';
  ctx.fillText('TJ-151', 394, 286);

  ctx.font = '600 13px sans-serif';
  ctx.fillText('Call Center', 44, 276);
  ctx.fillText('1500-102', 44, 294);

  // Engine hatch horizontal panel lines
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(86, 336);
  ctx.lineTo(W - 86, 336);
  ctx.moveTo(86, 405);
  ctx.lineTo(W - 86, 405);
  ctx.stroke();

  // Stacked 4-segment red/amber LED taillight clusters on both left & right pillars (like photo 5!)
  for (const lx of [28, W - 70]) {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(lx - 4, 326, 50, 118);
    const segColors = ['#ef4444', '#f97316', '#ef4444', '#dc2626'];
    segColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(lx, 332 + i * 28, 42, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(lx + 4, 336 + i * 28, 12, 4);
    });
  }

  // Yellow rear license plate
  ctx.fillStyle = '#facc15';
  ctx.fillRect(194, 434, 124, 34);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.strokeRect(194, 434, 124, 34);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 18px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('B 7248 TGC', 256, 457);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function getBusMaterials() {
  if (cachedBusMats) return cachedBusMats;
  const sideLeftMat = new THREE.MeshStandardMaterial({
    name: 'tj_side_left',
    map: makeBusSideTexture(true),
    roughness: 0.32,
    metalness: 0.14,
  });
  const sideRightMat = new THREE.MeshStandardMaterial({
    name: 'tj_side_right',
    map: makeBusSideTexture(false),
    roughness: 0.32,
    metalness: 0.14,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    name: 'tj_front',
    map: makeBusFrontTexture(),
    roughness: 0.28,
    metalness: 0.16,
  });
  const rearMat = new THREE.MeshStandardMaterial({
    name: 'tj_rear',
    map: makeBusRearTexture(),
    roughness: 0.34,
    metalness: 0.14,
  });
  cachedBusMats = { sideLeftMat, sideRightMat, frontMat, rearMat };
  return cachedBusMats;
}

export const BUS_WHEEL_SPEC = {
  radius: 0.5,
  width: 0.34,
  positions: [
    [-1.12, 0.5, 3.55],
    [1.12, 0.5, 3.55],
    [-1.12, 0.5, -3.05],
    [1.12, 0.5, -3.05],
  ],
};

/**
 * Heavy-duty TransJakarta bus wheel centered at (0, 0, 0) for live spinning in traffic!
 * Features deep rubber tire, recessed steel rim, 8-lug hubcap & radial ribs
 * so wheel rotation is unmistakably clear as the bus cruises & brakes into Halte YARSI.
 */
export function createBusWheel() {
  const g = new THREE.Group();
  const r = BUS_WHEEL_SPEC.radius;
  const w = BUS_WHEEL_SPEC.width;
  const t = r * 0.26;

  const tire = new THREE.TorusGeometry(r - t, t, 12, 24);
  tire.scale(1, 1, w / (t * 2)).rotateY(Math.PI / 2);
  add(g, tire, DARK(), 0, 0, 0);

  add(
    g,
    new THREE.CylinderGeometry(r * 0.56, r * 0.56, w * 0.62, 20),
    SILVER(),
    0,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  );

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8;
    const ly = Math.cos(ang) * r * 0.36;
    const lz = Math.sin(ang) * r * 0.36;
    box(g, w * 0.72, 0.055, 0.055, DARK(), 0, ly, lz);
  }
  for (let i = 0; i < 4; i++) {
    box(g, w * 0.68, r * 0.96, 0.045, CHROME(), 0, 0, 0, (i * Math.PI) / 4);
  }

  add(
    g,
    new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 0.84, 14),
    mat(0x1f242c, 0.5, 0.5),
    0,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  );
  return bake(g, 'bus_wheel_centered');
}

/**
 * Bus TransJakarta Electric Bus (Golden Dragon / Laksana Low-Entry 12m):
 * - Separate single-material textured faces so createMultiMaterialInstancedPool renders
 *   every crisp TransJakarta livery detail at 60 FPS in traffic!
 * - Clean flat low-entry bottom sill (no rear diagonal chop!)
 * - Supports `includeWheels: false` so osmTraffic renders 4 live spinning wheels per bus!
 */
export function createTransjakartaBus({ includeWheels = true } = {}) {
  const g = new THREE.Group();
  const blue = paint(0x0f52a3);
  const white = paint(0xf2f4f8);
  const { sideLeftMat, sideRightMat, frontMat, rearMat } = getBusMaterials();

  const L = 12.04;
  const W = 2.5;
  const H = 2.82;
  const bodyY = 0.28 + H / 2; // 1.69m center -> bottom at 0.28m, top at 3.10m

  // 1. Solid inner dark core + 4 crisp single-material livery faces (+X, -X, +Z, -Z)
  box(g, W - 0.04, H - 0.04, L - 0.04, DARK(), 0, bodyY, 0);
  // +X street side
  add(g, new THREE.PlaneGeometry(L, H), sideRightMat, W / 2, bodyY, 0, 0, Math.PI / 2, 0);
  // -X halte side (with BRT double doors)
  add(g, new THREE.PlaneGeometry(L, H), sideLeftMat, -W / 2, bodyY, 0, 0, -Math.PI / 2, 0);
  // +Z front face
  add(g, new THREE.PlaneGeometry(W, H), frontMat, 0, bodyY, L / 2, 0, 0, 0);
  // -Z rear face
  add(g, new THREE.PlaneGeometry(W, H), rearMat, 0, bodyY, -L / 2, 0, Math.PI, 0);

  // 2. Rounded upper roof cap + sleek AC / electric battery fairing pod + red roof vents
  box(g, W - 0.06, 0.22, L - 0.22, white, 0, 3.18, 0);
  box(g, W - 0.14, 0.12, 1.85, blue, 0, 3.21, 5.08);
  box(g, W - 0.14, 0.12, 2.2, blue, 0, 3.21, -4.9);
  box(g, 1.68, 0.24, 4.6, white, 0, 3.38, -0.3);
  box(g, 1.48, 0.05, 1.2, mat(0xdc2626, 0.45), 0, 3.51, -0.3);

  // 3. Recessed black wheel well backing behind the 4 wheels
  for (const wz of [3.55, -3.05]) {
    add(
      g,
      new THREE.CylinderGeometry(0.56, 0.56, W - 0.06, 18),
      DARK(),
      0,
      0.5,
      wz,
      0,
      0,
      Math.PI / 2,
    );
  }

  // 4. 3D structural details (spion tanduk, wipers, glowing lamps, bumpers)
  for (const s of [-1, 1]) {
    tube(g, [s * 1.24, 2.86, 5.88], [s * 1.48, 2.74, 6.32], 0.036, DARK());
    box(g, 0.15, 0.5, 0.11, DARK(), s * 1.48, 2.5, 6.34);
    box(g, 0.42, 0.12, 0.04, HEAD(), s * 0.88, 0.96, 6.04);
    box(g, 0.16, 0.055, 0.04, AMBER(), s * 1.04, 3.16, 6.01);
    box(g, 0.2, 0.56, 0.04, TAIL(), s * 1.0, 0.98, -6.04);
  }

  tube(g, [-0.95, 1.38, 6.05], [0.12, 1.72, 6.05], 0.018, DARK());
  tube(g, [0.95, 1.38, 6.05], [-0.12, 1.66, 6.05], 0.018, DARK());

  box(g, W + 0.02, 0.14, 0.08, blue, 0, 0.35, 6.03);
  box(g, W + 0.02, 0.14, 0.08, blue, 0, 0.35, -6.03);

  if (includeWheels) {
    for (const [wx, wy, wz] of BUS_WHEEL_SPEC.positions) {
      const wMesh = createBusWheel();
      wMesh.position.set(wx, wy, wz);
      g.add(wMesh);
    }
  }

  g.name = 'veh_transjakarta';
  return g;
}
