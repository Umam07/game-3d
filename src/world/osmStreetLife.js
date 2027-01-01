import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createGerobakStall, createTendaStall } from '../assets/streetlife/index.js';
import { loadHumanoidNpcAssets } from './humanoidNpcPool.js';

const CAMPUS_CENTER = { x: -135, z: 398 };
const MAJOR_ROADS = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

const BAG_COLORS = [
  0x1e293b, // Hitam / navy gelap
  0x1d4ed8, // Biru ransel
  0x991b1b, // Merah bata
  0x78350f, // Cokelat kulit
  0x065f46, // Hijau army
  0x475569, // Abu kanvas
  0xd97706, // Ochre
];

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
  const rx = -uz;
  const rz = ux;
  const sideOffset = -(path.width / 2 + 1.55 + lateralJitter);

  return {
    x: cx + rx * sideOffset,
    y: 0.16,
    z: cz + rz * sideOffset,
    ux: dir > 0 ? ux : -ux,
    uz: dir > 0 ? uz : -uz,
    rx,
    rz,
  };
}

/**
 * Split a road's sidewalk into continuous sub-segments that are strictly FREE of any other road/Busway.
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

    const step = 4;
    for (let d = 0; d <= path.totalLength; d += step) {
      const s = sampleSidewalk(path, d, 1, 0);
      const onAnotherRoad = covered(s.x, s.z, path.id, 1.85);
      if (onAnotherRoad) {
        flush();
      } else {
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
 * 3D Student Backpack geometry fitted cleanly to Male.glb back (tinted per-instance!).
 */
function makeBackpackGeo() {
  const parts = [];
  const main = new THREE.BoxGeometry(0.28, 0.38, 0.14);
  main.translate(0, 1.18, -0.175);
  parts.push(main);

  const pocket = new THREE.BoxGeometry(0.22, 0.17, 0.05);
  pocket.translate(0, 1.1, -0.255);
  parts.push(pocket);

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
 * Build animated sidewalk pedestrians (real anatomical Male.glb humanoids with backpacks!)
 * AND roadside PKL street vendors:
 * - 80 walking humanoid pedestrians across 4 Jakarta student/casual outfits on safe outer sidewalks
 * - 26 roadside PKL stalls (Gerobak Bakso/Mie Ayam/Siomay & Tenda Es Teh/Warkop)
 */
export function buildOsmStreetLife(roadPolylines = []) {
  const group = new THREE.Group();
  group.name = 'osm_street_life_layer';

  const rng = mulberry32(202799);
  const covered = buildRoadMask(roadPolylines);

  const paths = roadPolylines
    .filter((r) => MAJOR_ROADS.has(r.highway))
    .map(prepareSidewalkPath)
    .filter(Boolean)
    .sort((a, b) => a.minCampusDist - b.minCampusDist);

  const nearCampusPaths = paths.filter((p) => p.minCampusDist < 650);
  const activePaths = nearCampusPaths.length >= 4 ? nearCampusPaths : paths.slice(0, 12);
  const safeSidewalks = extractSafeSidewalkPaths(activePaths, covered);

  // === 1. Animated Realistic Humanoid Pedestrians from Male.glb ===
  const PED_COUNT = Math.min(80, Math.max(40, safeSidewalks.length * 4));
  const walkers = [];

  if (safeSidewalks.length > 0) {
    for (let i = 0; i < PED_COUNT; i++) {
      const path = safeSidewalks[i % safeSidewalks.length];
      walkers.push({
        path,
        dist: rng() * path.totalLength,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.15 + rng() * 0.5,
        jitter: (rng() - 0.5) * 0.45,
        phase: rng() * Math.PI * 2,
        scale: 0.94 + rng() * 0.12,
        outfitIdx: i % 4,
        bagColor: BAG_COLORS[(i * 3) % BAG_COLORS.length],
      });
    }
  }

  let outfitPools = [];
  let hairMesh = null;
  let bagMesh = null;
  let pivots = null;

  // Load Male.glb once and create instanced humanoid pools for all 4 outfits
  if (walkers.length > 0) {
    loadHumanoidNpcAssets()
      .then((assets) => {
        pivots = assets.pivots;
        const { geos, outfitMaterials, hairMat } = assets;

        // Group walkers by outfit so each outfit uses 1 realistic textured MeshStandardMaterial
        const groupsByOutfit = [[], [], [], []];
        walkers.forEach((w, globalIdx) => {
          w.globalIdx = globalIdx;
          const bucket = groupsByOutfit[w.outfitIdx % 4];
          w.localIdx = bucket.length;
          bucket.push(w);
        });

        outfitPools = groupsByOutfit
          .map((bucket, idx) => {
            if (bucket.length === 0) return null;
            const mat = outfitMaterials[idx];
            const makeInst = (geo, suffix) => {
              const m = new THREE.InstancedMesh(geo, mat, bucket.length);
              m.name = `npc_o${idx}_${suffix}`;
              m.frustumCulled = false;
              m.receiveShadow = true;
              group.add(m);
              return m;
            };
            return {
              bucket,
              torso: makeInst(geos.torso, 'torso'),
              armL: makeInst(geos.armL, 'armL'),
              armR: makeInst(geos.armR, 'armR'),
              legL: makeInst(geos.legL, 'legL'),
              legR: makeInst(geos.legR, 'legR'),
            };
          })
          .filter(Boolean);

        // Shared hair & backpacks across all walkers (only 2 draw calls!)
        if (geos.hair) {
          hairMesh = new THREE.InstancedMesh(geos.hair, hairMat, walkers.length);
          hairMesh.name = 'npc_ped_hair';
          hairMesh.frustumCulled = false;
          group.add(hairMesh);
        }

        const bagMat = new THREE.MeshStandardMaterial({ roughness: 0.74 });
        bagMesh = new THREE.InstancedMesh(makeBackpackGeo(), bagMat, walkers.length);
        bagMesh.name = 'npc_ped_bags';
        bagMesh.frustumCulled = false;
        const c = new THREE.Color();
        walkers.forEach((w, i) => bagMesh.setColorAt(i, c.setHex(w.bagColor)));
        if (bagMesh.instanceColor) bagMesh.instanceColor.needsUpdate = true;
        group.add(bagMesh);

        updateWalkers(0.016);
      })
      .catch(() => {});
  }

  const rootObj = new THREE.Object3D();
  const partObj = new THREE.Object3D();
  const tmpMat = new THREE.Matrix4();

  function updateWalkers(dt) {
    if (walkers.length === 0 || outfitPools.length === 0 || !pivots) return;

    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      w.dist += w.dir * w.speed * dt;
      if (w.dist >= w.path.totalLength) {
        w.dist = w.path.totalLength;
        w.dir = -1;
      } else if (w.dist <= 0) {
        w.dist = 0;
        w.dir = 1;
      }
      w.phase += dt * w.speed * 4.4;
    }

    for (const pool of outfitPools) {
      for (let k = 0; k < pool.bucket.length; k++) {
        const w = pool.bucket[k];
        const pose = sampleSidewalk(w.path, w.dist, w.dir, w.jitter);
        const onRoad = covered(pose.x, pose.z, w.path.id, 1.35);
        const effScale = onRoad ? 0 : w.scale;
        const yaw = Math.atan2(pose.ux, pose.uz);
        const swing = Math.sin(w.phase) * 0.42;
        const bob = Math.abs(Math.sin(w.phase)) * 0.032;

        rootObj.position.set(pose.x, pose.y + bob, pose.z);
        rootObj.rotation.set(0, yaw, 0);
        rootObj.scale.setScalar(effScale);
        rootObj.updateMatrix();

        pool.torso.setMatrixAt(k, rootObj.matrix);
        if (hairMesh) hairMesh.setMatrixAt(w.globalIdx, rootObj.matrix);
        if (bagMesh) bagMesh.setMatrixAt(w.globalIdx, rootObj.matrix);

        // Left leg swing around real Male.glb hip pivot
        partObj.position.copy(pivots.legL);
        partObj.rotation.set(swing, 0, 0);
        partObj.scale.setScalar(1);
        partObj.updateMatrix();
        tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
        pool.legL.setMatrixAt(k, tmpMat);

        // Right leg swing
        partObj.position.copy(pivots.legR);
        partObj.rotation.set(-swing, 0, 0);
        partObj.updateMatrix();
        tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
        pool.legR.setMatrixAt(k, tmpMat);

        // Left arm swing around real Male.glb shoulder pivot (opposite to left leg)
        partObj.position.copy(pivots.armL);
        partObj.rotation.set(-swing * 0.72, 0, 0);
        partObj.updateMatrix();
        tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
        pool.armL.setMatrixAt(k, tmpMat);

        // Right arm swing
        partObj.position.copy(pivots.armR);
        partObj.rotation.set(swing * 0.72, 0, 0);
        partObj.updateMatrix();
        tmpMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
        pool.armR.setMatrixAt(k, tmpMat);
      }

      pool.torso.instanceMatrix.needsUpdate = true;
      pool.armL.instanceMatrix.needsUpdate = true;
      pool.armR.instanceMatrix.needsUpdate = true;
      pool.legL.instanceMatrix.needsUpdate = true;
      pool.legR.instanceMatrix.needsUpdate = true;
    }

    if (hairMesh) hairMesh.instanceMatrix.needsUpdate = true;
    if (bagMesh) bagMesh.instanceMatrix.needsUpdate = true;
  }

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
