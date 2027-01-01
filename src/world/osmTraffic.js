import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createTransjakartaBus,
  createCityCar,
  createOjolMotor,
} from '../assets/vehicles/index.js';

const CAR_COLORS = [0xf8fafc, 0xcbd5e1, 0x3b82f6, 0x1e293b, 0xef4444, 0x64748b, 0xeab308];

// Must match Y_LAYER_BY_CLASS in osmRoads.js so tires sit flush on each road class
const Y_LAYER_BY_CLASS = {
  busway: 0.72,
  motorway: 0.56,
  trunk: 0.44,
  primary: 0.44,
  motorway_link: 0.38,
  trunk_link: 0.34,
  secondary: 0.28,
  secondary_link: 0.24,
  tertiary: 0.2,
  tertiary_link: 0.16,
  residential: 0.1,
  living_street: 0.08,
  service: 0.04,
};

/**
 * Bake any hierarchical vehicle THREE.Group into a SINGLE vertex-colored BufferGeometry
 * so we can render dozens of vehicles in 1 InstancedMesh draw call!
 */
function bakeGroupToGeometry(rootGroup) {
  rootGroup.updateMatrixWorld(true);
  const parts = [];
  const tempColor = new THREE.Color();

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    let g = obj.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(obj.matrixWorld);

    // Ensure normals exist
    if (!g.attributes.normal) g.computeVertexNormals();

    // Strip UVs so attributes match uniformly across all child parts
    if (g.attributes.uv) g.deleteAttribute('uv');

    const count = g.attributes.position.count;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.color) {
      tempColor.copy(mat.color);
    } else {
      tempColor.set(0xffffff);
    }
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  });

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function preparePolyline(poly) {
  const pts = poly.points;
  if (!pts || pts.length < 2) return null;

  const cumDist = [0];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    total += len;
    cumDist.push(total);
  }
  if (total < 45) return null;

  return {
    ...poly,
    cumDist,
    totalLength: total,
    y: Y_LAYER_BY_CLASS[poly.highway] ?? 0.12,
  };
}

/**
 * Sample position, unit travel direction, and left-hand lane offset along a prepared polyline.
 * Indonesia uses LEFT-HAND TRAFFIC:
 * For UP=(0,1,0) and FORWARD=(ux,0,uz), left = UP x FORWARD = (uz, 0, -ux).
 */
function samplePolyline(poly, dist, dir, laneOffset) {
  const d = THREE.MathUtils.clamp(dist, 0, poly.totalLength);
  const pts = poly.points;
  const cd = poly.cumDist;

  let seg = 0;
  while (seg < cd.length - 2 && cd[seg + 1] < d) {
    seg++;
  }

  const segStart = cd[seg];
  const segLen = cd[seg + 1] - segStart || 1;
  const t = (d - segStart) / segLen;

  const p0 = pts[seg];
  const p1 = pts[seg + 1];
  const cx = p0.x + (p1.x - p0.x) * t;
  const cz = p0.z + (p1.z - p0.z) * t;

  let dx = p1.x - p0.x;
  let dz = p1.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  let ux = dx / len;
  let uz = dz / len;

  if (dir === -1) {
    ux = -ux;
    uz = -uz;
  }

  // Left-hand unit perpendicular in XZ plane (Indonesia traffic)
  const leftX = uz;
  const leftZ = -ux;

  return {
    x: cx + leftX * laneOffset,
    y: poly.y,
    z: cz + leftZ * laneOffset,
    ux,
    uz,
  };
}

/**
 * Build animated OSM traffic using ONLY 3 InstancedMesh draw calls total:
 * - 1 draw call for all Bus TransJakarta (on `highway === 'busway'`)
 * - 1 draw call for all City Cars (tinted per-instance)
 * - 1 draw call for all Ojol riders
 *
 * Strictly respects `oneway` tag and offsets to LEFT lane (Indonesia left-hand traffic).
 */
export function buildOsmTraffic(roadPolylines = []) {
  const group = new THREE.Group();
  group.name = 'osm_traffic_layer';

  const prepared = roadPolylines.map(preparePolyline).filter(Boolean);
  const buswayRoads = prepared
    .filter((p) => p.highway === 'busway')
    .sort((a, b) => b.totalLength - a.totalLength);

  const carRoads = prepared
    .filter((p) => ['trunk', 'primary', 'secondary', 'tertiary', 'motorway'].includes(p.highway))
    .sort((a, b) => b.totalLength - a.totalLength);

  const ojolRoads = prepared
    .filter((p) => ['trunk', 'primary', 'secondary', 'tertiary', 'residential'].includes(p.highway))
    .sort((a, b) => b.totalLength - a.totalLength);

  const dummy = new THREE.Object3D();
  const matShared = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.22,
  });

  const allPools = [];

  function createPool(name, prototypeGroup, specs, { tintPerInstance = false } = {}) {
    if (specs.length === 0) return null;
    const geo = bakeGroupToGeometry(prototypeGroup);
    const mat = tintPerInstance
      ? matShared.clone()
      : matShared;
    const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
    mesh.name = name;
    mesh.frustumCulled = false;

    const c = new THREE.Color();
    specs.forEach((s, i) => {
      const pose = samplePolyline(s.poly, s.dist, s.dir, s.laneOffset);
      dummy.position.set(pose.x, pose.y, pose.z);
      dummy.rotation.set(0, Math.atan2(pose.ux, pose.uz), 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (tintPerInstance && s.tint !== undefined) {
        c.setHex(s.tint);
        mesh.setColorAt(i, c);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    const pool = { mesh, specs };
    allPools.push(pool);
    return pool;
  }

  // 1) TransJakarta Buses across dedicated `busway` corridors (including Koridor 2 in front of YARSI!)
  const busSpecs = [];
  if (buswayRoads.length > 0) {
    const activeBusways = buswayRoads.slice(0, Math.min(6, buswayRoads.length));
    const busCount = 12;
    for (let i = 0; i < busCount; i++) {
      const poly = activeBusways[i % activeBusways.length];
      const dir = poly.oneway === -1 ? -1 : 1;
      busSpecs.push({
        poly,
        dist: ((Math.floor(i / activeBusways.length) + 0.35) / Math.ceil(busCount / activeBusways.length)) * poly.totalLength,
        dir,
        speed: 11.5 + (i % 3) * 1.2,
        laneOffset: 0, // dedicated single-lane busway
      });
    }
    createPool('osm_traffic_transjakarta', createTransjakartaBus(), busSpecs);
  }

  // 2) City Cars (white base baked so per-instance colors pop!)
  const carSpecs = [];
  if (carRoads.length > 0) {
    const carCount = 30;
    for (let i = 0; i < carCount; i++) {
      const poly = carRoads[i % carRoads.length];
      let dir;
      if (poly.oneway === 1) dir = 1;
      else if (poly.oneway === -1) dir = -1;
      else dir = i % 2 === 0 ? 1 : -1;

      carSpecs.push({
        poly,
        dist: ((i * 0.37) % 1) * poly.totalLength,
        dir,
        speed: 13 + (i % 5) * 2.1,
        laneOffset: poly.oneway !== 0 ? poly.width * 0.16 : poly.width * 0.24,
        tint: CAR_COLORS[i % CAR_COLORS.length],
      });
    }
    createPool('osm_traffic_cars', createCityCar({ color: 0xffffff }), carSpecs, {
      tintPerInstance: true,
    });
  }

  // 3) Ojol Riders (iconic green rider, nimble left-lane offset)
  const ojolSpecs = [];
  if (ojolRoads.length > 0) {
    const ojolCount = 30;
    for (let i = 0; i < ojolCount; i++) {
      const poly = ojolRoads[i % ojolRoads.length];
      let dir;
      if (poly.oneway === 1) dir = 1;
      else if (poly.oneway === -1) dir = -1;
      else dir = i % 2 === 0 ? 1 : -1;

      ojolSpecs.push({
        poly,
        dist: ((i * 0.53 + 0.19) % 1) * poly.totalLength,
        dir,
        speed: 14.5 + (i % 4) * 2.4,
        laneOffset: poly.oneway !== 0 ? poly.width * 0.28 : poly.width * 0.3,
      });
    }
    createPool('osm_traffic_ojol', createOjolMotor(), ojolSpecs);
  }

  function update(dt) {
    for (const pool of allPools) {
      const { mesh, specs } = pool;
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        s.dist += s.dir * s.speed * dt;
        if (s.dir > 0 && s.dist > s.poly.totalLength) s.dist -= s.poly.totalLength;
        if (s.dir < 0 && s.dist < 0) s.dist += s.poly.totalLength;

        const pose = samplePolyline(s.poly, s.dist, s.dir, s.laneOffset);
        dummy.position.set(pose.x, pose.y, pose.z);
        dummy.rotation.set(0, Math.atan2(pose.ux, pose.uz), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    update,
    stats: {
      totalVehicles: busSpecs.length + carSpecs.length + ojolSpecs.length,
      busCount: busSpecs.length,
      carCount: carSpecs.length,
      ojolCount: ojolSpecs.length,
      drawCalls: allPools.length,
    },
  };
}
