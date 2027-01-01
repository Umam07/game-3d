import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createGerobakStall, createTendaStall } from '../assets/streetlife/index.js';

const CAMPUS_CENTER = { x: -135, z: 398 };
const MAJOR_ROADS = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

const SHIRT_COLORS = [
  0x65a30d, // Hijau jas almamater Universitas YARSI
  0x84cc16, // Hijau muda almamater
  0xf8fafc, // Kemeja putih
  0x2563eb, // Biru kuliah
  0xea580c, // Oranye kasual
  0xdc2626, // Merah marun
  0x0f766e, // Toska
  0x475569, // Abu-abu
  0x7c3aed, // Ungu
  0xf59e0b, // Kuning mustard
];

const BAG_COLORS = [
  0x1e293b, // Hitam / navy gelap
  0x1d4ed8, // Biru ransel
  0x991b1b, // Merah bata
  0x78350f, // Cokelat kulit
  0x065f46, // Hijau army
  0x475569, // Abu kanvas
  0xd97706, // Ochre
];

const PANTS_COLORS = [0x1e293b, 0x334155, 0x17191d, 0x3f3f46, 0x273549];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Spatial hash to make sure PKL stalls never overlap intersecting roads.
 */
function buildRoadMask(roads) {
  const grid = new Map();
  for (const r of roads) {
    const pts = r.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const dx = pts[i + 1].x - a.x;
      const dz = pts[i + 1].z - a.z;
      const len = Math.hypot(dx, dz);
      for (let d = 0; d < len; d += 3) {
        const x = a.x + (dx / (len || 1)) * d;
        const z = a.z + (dz / (len || 1)) * d;
        const key = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push({ x, z, half: r.width / 2, id: r.id });
      }
    }
  }
  return (x, z, selfId, margin) => {
    const cx = Math.floor(x / 20);
    const cz = Math.floor(z / 20);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const s of grid.get(`${cx + i},${cz + j}`) ?? []) {
          if (s.id !== selfId && Math.hypot(s.x - x, s.z - z) < s.half + margin) return true;
        }
      }
    }
    return false;
  };
}

function prepareSidewalkPath(poly) {
  const pts = poly.oneway === -1 ? [...poly.points].reverse() : poly.points;
  if (!pts || pts.length < 2) return null;

  const cumDist = [0];
  let total = 0;
  let minCampusDist = Infinity;

  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    total += len;
    cumDist.push(total);
    const dc = Math.hypot(pts[i].x - CAMPUS_CENTER.x, pts[i].z - CAMPUS_CENTER.z);
    if (dc < minCampusDist) minCampusDist = dc;
  }

  if (total < 40) return null;
  return {
    id: poly.id,
    highway: poly.highway,
    width: poly.width,
    points: pts,
    cumDist,
    totalLength: total,
    minCampusDist,
  };
}

/**
 * Sample a point along the sidewalk (left side of road in osmRoads.js = -(half + 1.3)).
 */
function sampleSidewalk(path, dist, dir, lateralJitter = 0) {
  const d = THREE.MathUtils.clamp(dist, 0, path.totalLength);
  const pts = path.points;
  const cd = path.cumDist;

  let seg = 0;
  while (seg < cd.length - 2 && cd[seg + 1] < d) seg++;

  const segStart = cd[seg];
  const segLen = cd[seg + 1] - segStart || 1;
  const t = (d - segStart) / segLen;

  const p0 = pts[seg];
  const p1 = pts[seg + 1];
  const cx = p0.x + (p1.x - p0.x) * t;
  const cz = p0.z + (p1.z - p0.z) * t;

  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  // rx, rz matches osmRoads.js walk(): right = (-uz, ux), so left sidewalk = -(half + 1.3) * right
  const rx = -uz;
  const rz = ux;
  const sideOffset = -(path.width / 2 + 1.55 + lateralJitter);

  return {
    x: cx + rx * sideOffset,
    y: 0.16, // top of sidewalk slab (y=0.08, height=0.16)
    z: cz + rz * sideOffset,
    ux: dir > 0 ? ux : -ux,
    uz: dir > 0 ? uz : -uz,
    rx,
    rz,
  };
}

/**
 * Split a road's sidewalk into continuous sub-segments that are strictly FREE of any other road/Busway.
 * Guarantees pedestrians ONLY walk on genuine outer concrete sidewalks!
 */
function extractSafeSidewalkPaths(rawPaths, covered) {
  const safe = [];
  for (const path of rawPaths) {
    let run = [];
    const flush = () => {
      if (run.length >= 2) {
        const cumDist = [0];
        let total = 0;
        for (let i = 0; i < run.length - 1; i++) {
          total += Math.hypot(run[i + 1].x - run[i].x, run[i + 1].z - run[i].z);
          cumDist.push(total);
        }
        if (total >= 18) {
          safe.push({
            id: path.id,
            highway: path.highway,
            width: path.width,
            points: run,
            cumDist,
            totalLength: total,
            minCampusDist: path.minCampusDist,
          });
        }
      }
      run = [];
    };

    // Sample every ~4m along path and check if outer sidewalk point is completely clear of all roads
    const step = 4;
    for (let d = 0; d <= path.totalLength; d += step) {
      const s = sampleSidewalk(path, d, 1, 0);
      const onAnotherRoad = covered(s.x, s.z, path.id, 1.85);
      if (onAnotherRoad) {
        flush();
      } else {
        // Store the actual centerline point corresponding to this safe sidewalk spot
        const pts = path.points;
        const cd = path.cumDist;
        let seg = 0;
        while (seg < cd.length - 2 && cd[seg + 1] < d) seg++;
        const segLen = cd[seg + 1] - cd[seg] || 1;
        const t = THREE.MathUtils.clamp((d - cd[seg]) / segLen, 0, 1);
        run.push({
          x: pts[seg].x + (pts[seg + 1].x - pts[seg].x) * t,
          z: pts[seg].z + (pts[seg + 1].z - pts[seg].z) * t,
        });
      }
    }
    flush();
  }
  return safe;
}

/**
 * Bake head + hair + torso into 1 geometry (tinted per-instance via shirt color).
 */
function makePedestrianBodyGeo() {
  const parts = [];
  const torso = new THREE.BoxGeometry(0.4, 0.56, 0.24);
  torso.translate(0, 1.06, 0);
  parts.push(torso);

  const head = new THREE.SphereGeometry(0.14, 10, 8);
  head.translate(0, 1.49, 0);
  parts.push(head);

  const normalized = parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng.attributes.uv) ng.deleteAttribute('uv');
    return ng;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * 3D Backpack geometry (main pack + front pocket + top handle), tinted per-instance!
 */
function makeBackpackGeo() {
  const parts = [];
  const main = new THREE.BoxGeometry(0.32, 0.42, 0.18);
  main.translate(0, 1.09, -0.2);
  parts.push(main);

  const pocket = new THREE.BoxGeometry(0.24, 0.18, 0.06);
  pocket.translate(0, 0.99, -0.3);
  parts.push(pocket);

  for (const s of [-1, 1]) {
    const strap = new THREE.BoxGeometry(0.045, 0.42, 0.27);
    strap.translate(s * 0.14, 1.12, -0.02);
    parts.push(strap);
  }

  const normalized = parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng.attributes.uv) ng.deleteAttribute('uv');
    return ng;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Limb geometry whose pivot is at the hip/shoulder (y = 0) so rotation.x swings naturally!
 */
function makeLimbGeo(w, h, d, withShoe = false) {
  const parts = [];
  const limb = new THREE.BoxGeometry(w, h, d);
  limb.translate(0, -h / 2, 0);
  parts.push(limb);

  if (withShoe) {
    const shoe = new THREE.BoxGeometry(w + 0.02, 0.09, d + 0.08);
    shoe.translate(0, -h + 0.045, 0.04);
    parts.push(shoe);
  }

  const normalized = parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng.attributes.uv) ng.deleteAttribute('uv');
    return ng;
  });
  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Build animated sidewalk pedestrians (with backpacks) AND roadside PKL street vendors:
 * - 140 walking pedestrians strictly on safe outer sidewalks (never in the road/median) = 6 InstancedMeshes
 * - 26 roadside PKL stalls (Gerobak Bakso/Mie Ayam/Siomay & Tenda Es Teh/Warkop)
 */
export function buildOsmStreetLife(roadPolylines = []) {
  const group = new THREE.Group();
  group.name = 'osm_street_life_layer';

  const rng = mulberry32(202799);
  const covered = buildRoadMask(roadPolylines);

  // Pick major roads closest to Universitas YARSI first
  const paths = roadPolylines
    .filter((r) => MAJOR_ROADS.has(r.highway))
    .map(prepareSidewalkPath)
    .filter(Boolean)
    .sort((a, b) => a.minCampusDist - b.minCampusDist);

  const nearCampusPaths = paths.filter((p) => p.minCampusDist < 650);
  const activePaths = nearCampusPaths.length >= 4 ? nearCampusPaths : paths.slice(0, 12);

  // Strictly extract road-free outer sidewalk spans so nobody walks on asphalt or median!
  const safeSidewalks = extractSafeSidewalkPaths(activePaths, covered);

  // === 1. Animated Pedestrians with Backpacks (6 InstancedMeshes) ===
  const PED_COUNT = Math.min(140, Math.max(48, safeSidewalks.length * 6));
  const walkers = [];

  if (safeSidewalks.length > 0) {
    for (let i = 0; i < PED_COUNT; i++) {
      const path = safeSidewalks[i % safeSidewalks.length];
      walkers.push({
        path,
        dist: rng() * path.totalLength,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.15 + rng() * 0.55, // natural walking speed (m/s)
        jitter: (rng() - 0.5) * 0.45, // stay neatly inside the concrete sidewalk width
        phase: rng() * Math.PI * 2,
        scale: 0.92 + rng() * 0.16,
        shirtColor: SHIRT_COLORS[i % SHIRT_COLORS.length],
        bagColor: BAG_COLORS[(i * 3) % BAG_COLORS.length],
        pantsColor: PANTS_COLORS[i % PANTS_COLORS.length],
      });
    }
  }

  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  const bagMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  const limbMat = new THREE.MeshStandardMaterial({ roughness: 0.84 });

  const bodyMesh = new THREE.InstancedMesh(makePedestrianBodyGeo(), bodyMat, Math.max(1, walkers.length));
  const bagMesh = new THREE.InstancedMesh(makeBackpackGeo(), bagMat, Math.max(1, walkers.length));
  const legLMesh = new THREE.InstancedMesh(makeLimbGeo(0.14, 0.74, 0.15, true), limbMat, Math.max(1, walkers.length));
  const legRMesh = new THREE.InstancedMesh(makeLimbGeo(0.14, 0.74, 0.15, true), limbMat, Math.max(1, walkers.length));
  const armLMesh = new THREE.InstancedMesh(makeLimbGeo(0.11, 0.5, 0.12, false), bodyMat, Math.max(1, walkers.length));
  const armRMesh = new THREE.InstancedMesh(makeLimbGeo(0.11, 0.5, 0.12, false), bodyMat, Math.max(1, walkers.length));

  [bodyMesh, bagMesh, legLMesh, legRMesh, armLMesh, armRMesh].forEach((m, idx) => {
    m.name = ['ped_bodies', 'ped_bags', 'ped_leg_l', 'ped_leg_r', 'ped_arm_l', 'ped_arm_r'][idx];
    m.frustumCulled = false;
    m.receiveShadow = true;
    if (walkers.length > 0) group.add(m);
  });

  const c = new THREE.Color();
  walkers.forEach((w, i) => {
    bodyMesh.setColorAt(i, c.setHex(w.shirtColor));
    bagMesh.setColorAt(i, c.setHex(w.bagColor));
    legLMesh.setColorAt(i, c.setHex(w.pantsColor));
    legRMesh.setColorAt(i, c.setHex(w.pantsColor));
    armLMesh.setColorAt(i, c.setHex(w.shirtColor));
    armRMesh.setColorAt(i, c.setHex(w.shirtColor));
  });
  [bodyMesh, bagMesh, legLMesh, legRMesh, armLMesh, armRMesh].forEach((m) => {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  // Reusable math objects for zero-GC animation loop
  const rootObj = new THREE.Object3D();
  const partObj = new THREE.Object3D();
  const tmpMat = new THREE.Matrix4();

  function updateWalkers(dt) {
    if (walkers.length === 0) return;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      w.dist += w.dir * w.speed * dt;
      // Ping-pong cleanly along the safe sidewalk stretch instead of teleporting across intersections
      if (w.dist >= w.path.totalLength) {
        w.dist = w.path.totalLength;
        w.dir = -1;
      } else if (w.dist <= 0) {
        w.dist = 0;
        w.dir = 1;
      }
      w.phase += dt * w.speed * 5.2;

      const pose = sampleSidewalk(w.path, w.dist, w.dir, w.jitter);
      const onRoad = covered(pose.x, pose.z, w.path.id, 1.35);
      const effScale = onRoad ? 0 : w.scale;
      const yaw = Math.atan2(pose.ux, pose.uz);
      const swing = Math.sin(w.phase) * 0.48;
      const bob = Math.abs(Math.sin(w.phase)) * 0.04;

      rootObj.position.set(pose.x, pose.y + bob, pose.z);
      rootObj.rotation.set(0, yaw, 0);
      rootObj.scale.setScalar(effScale);
      rootObj.updateMatrix();

      bodyMesh.setMatrixAt(i, rootObj.matrix);
      bagMesh.setMatrixAt(i, rootObj.matrix);

      // Left leg (hip at x = -0.11, y = 0.76)
      partObj.position.set(-0.11, 0.76, 0);
      partObj.rotation.set(swing, 0, 0);
      partObj.scale.setScalar(1);
      partObj.updateMatrix();
      tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      legLMesh.setMatrixAt(i, tmpMat);

      // Right leg
      partObj.position.set(0.11, 0.76, 0);
      partObj.rotation.set(-swing, 0, 0);
      partObj.updateMatrix();
      tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      legRMesh.setMatrixAt(i, tmpMat);

      // Left arm (shoulder at x = -0.27, y = 1.28)
      partObj.position.set(-0.27, 1.28, 0);
      partObj.rotation.set(-swing * 0.75, 0, 0);
      partObj.updateMatrix();
      tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      armLMesh.setMatrixAt(i, tmpMat);

      // Right arm
      partObj.position.set(0.27, 1.28, 0);
      partObj.rotation.set(swing * 0.75, 0, 0);
      partObj.updateMatrix();
      tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      armRMesh.setMatrixAt(i, tmpMat);
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    bagMesh.instanceMatrix.needsUpdate = true;
    legLMesh.instanceMatrix.needsUpdate = true;
    legRMesh.instanceMatrix.needsUpdate = true;
    armLMesh.instanceMatrix.needsUpdate = true;
    armRMesh.instanceMatrix.needsUpdate = true;
  }

  // Initial pose placement
  updateWalkers(0.016);

  // === 2. Roadside Street Vendors / PKL (Gerobak & Tenda) ===
  const STALL_PRESETS = [
    { type: 'gerobak', cartColor: 0x0284c7, umbrellaColor: 0xdc2626, title: 'BAKSO & MIE AYAM', subtitle: 'PAKDE YARSI • Rp 15.000' },
    { type: 'tenda', tarpColor: 0x1d4ed8, title: 'ES TEH & GORENGAN', subtitle: 'KOPI • INDOMIE • JAJANAN' },
    { type: 'gerobak', cartColor: 0x15803d, umbrellaColor: 0xf59e0b, title: 'SIOMAY BANDUNG', subtitle: 'BATAGOR • ES JERUK' },
    { type: 'tenda', tarpColor: 0xea580c, title: 'WARKOP KAMPUS', subtitle: 'KOPI • ROTI BAKAR • WIFI' },
    { type: 'gerobak', cartColor: 0xb91c1c, umbrellaColor: 0x2563eb, title: 'NASI GORENG GILA', subtitle: 'KWETIAU • MIE TEK-TEK' },
    { type: 'tenda', tarpColor: 0x0f766e, title: 'SOTO BETAWI & ES', subtitle: 'MAKAN SIANG MAHASISWA' },
  ];

  const placedStalls = [];
  const MAX_STALLS = 26;

  for (const path of activePaths) {
    if (placedStalls.length >= MAX_STALLS) break;
    if (path.totalLength < 45) continue;

    for (let d = 18; d < path.totalLength - 18 && placedStalls.length < MAX_STALLS; d += 34) {
      const sample = sampleSidewalk(path, d, 1, 1.35);
      // Keep stalls within ~520m of Universitas YARSI so the street feels lively & bustling
      if (Math.hypot(sample.x - CAMPUS_CENTER.x, sample.z - CAMPUS_CENTER.z) > 520) continue;
      // Don't place inside the main YARSI tower footprint
      if (Math.hypot(sample.x - CAMPUS_CENTER.x, sample.z - CAMPUS_CENTER.z) < 46) continue;
      // Don't overlap intersecting roads
      if (covered(sample.x, sample.z, path.id, 2.0)) continue;
      // Keep comfortable spacing between stalls
      if (placedStalls.some((p) => Math.hypot(p.x - sample.x, p.z - sample.z) < 18)) continue;

      const preset = STALL_PRESETS[placedStalls.length % STALL_PRESETS.length];
      const stall =
        preset.type === 'gerobak'
          ? createGerobakStall(preset)
          : createTendaStall(preset);

      stall.position.set(sample.x, 0.16, sample.z);
      // Face towards the road (+rx, +rz direction)
      stall.rotation.y = Math.atan2(sample.rx, sample.rz);
      group.add(stall);
      placedStalls.push({ x: sample.x, z: sample.z, type: preset.type });
    }
  }

  return {
    group,
    update: updateWalkers,
    stats: {
      pedestrianCount: walkers.length,
      stallCount: placedStalls.length,
    },
  };
}
