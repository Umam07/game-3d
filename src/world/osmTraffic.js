import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createTransjakartaBus,
  createCityCar,
  createOjolMotor,
} from '../assets/vehicles/index.js';
import { ROAD_Y } from './osmRoads.js';

const CAR_COLORS = [0xf8fafc, 0xcbd5e1, 0x3b82f6, 0x1e293b, 0xef4444, 0x64748b, 0xeab308];
const Y_LAYER_BY_CLASS = ROAD_Y;

// Mazda RX-7 GLB stores its stylized palette in glTF emissiveFactor (KHR_materials_unlit)
const MAZDA_COLORS = {
  '02_-_Default': 0xf8fafc, // Glossy white body
  Material_1: 0xbe3b3b,     // Red taillights / rear accent
  Material_2: 0xfd7700,     // Amber turn indicators
  Material_3: 0x535e7a,     // Tinted glass dark
  Material_4: 0x717a91,     // Tinted glass mid
  Material_5: 0x94a0be,     // Tinted glass highlight
  Material_6: 0x1e1f1f,     // Tires / dark trim
  Material_7: 0x0f0f0d,     // Wheel wells / undercarriage
  Material_8: 0x37373b,     // Rim / dark metal
  Material_9: 0xcbcbcb,     // Silver alloy accents
  Material_14: 0xfff0cc,    // Warm white headlights
  Material_17: 0x1d1d1d,    // Rear wing spoiler
  Material_19: 0x641f1f,    // Deep red brake detail
  Material_0: 0x262626,     // Interior / vents
};

/**
 * Bake any hierarchical vehicle THREE.Group into a SINGLE vertex-colored BufferGeometry
 * so we can render dozens of vehicles in 1 InstancedMesh draw call!
 */
function bakeGroupToGeometry(rootGroup, { colorOverrides = null, skipNameRegex = null } = {}) {
  rootGroup.updateMatrixWorld(true);
  const parts = [];
  const tempColor = new THREE.Color();

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    if (skipNameRegex && skipNameRegex.test(obj.name || '')) return;
    let g = obj.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(obj.matrixWorld);

    // Ensure normals exist
    if (!g.attributes.normal) g.computeVertexNormals();

    // Strip extra attributes so mergeGeometries succeeds uniformly across all child parts
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal') {
        g.deleteAttribute(attr);
      }
    }

    const count = g.attributes.position.count;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const matName = mat?.name || '';
    if (colorOverrides && colorOverrides[matName] !== undefined) {
      tempColor.setHex(colorOverrides[matName]);
    } else if (mat && mat.color && (mat.color.r > 0.01 || mat.color.g > 0.01 || mat.color.b > 0.01)) {
      tempColor.copy(mat.color);
    } else if (mat && mat.emissive && (mat.emissive.r > 0.01 || mat.emissive.g > 0.01 || mat.emissive.b > 0.01)) {
      tempColor.copy(mat.emissive);
    } else {
      tempColor.set(0x22262c);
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

  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Bake a textured PBR GLB vehicle into one InstancedMesh per unique material
 * so real textures, glass, chrome, and logos are preserved while rendering multiple cars efficiently.
 */
function createMultiMaterialInstancedPool(name, rootGroup, specs) {
  rootGroup.updateMatrixWorld(true);
  const byMat = new Map();

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    let g = obj.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(obj.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(g);
  });

  const meshes = [];
  for (const [material, geos] of byMat) {
    // Normalize attribute set within each material bucket so mergeGeometries never fails
    const hasUv = geos.every((g) => Boolean(g.attributes.uv));
    for (const g of geos) {
      for (const attr of Object.keys(g.attributes)) {
        if (attr === 'position' || attr === 'normal') continue;
        if (attr === 'uv' && hasUv) continue;
        g.deleteAttribute(attr);
      }
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;

    const inst = new THREE.InstancedMesh(merged, material, specs.length);
    inst.name = `${name}_${material.name || meshes.length}`;
    inst.frustumCulled = false;
    meshes.push(inst);
  }
  return meshes;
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
 * Build animated OSM traffic using efficient InstancedMesh pools:
 * - Bus TransJakarta (on `highway === 'busway'`)
 * - City Cars / Hyundai IONIQ 5 (tinted per-instance)
 * - Ojol riders
 * - Sports Cars from GLB: Porsche 911 Carrera 4S & Mazda RX-7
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

  function writePoolMatrices(meshes, specs) {
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const pose = samplePolyline(s.poly, s.dist, s.dir, s.laneOffset);
      s.x = pose.x;
      s.z = pose.z;
      dummy.position.set(pose.x, pose.y, pose.z);
      dummy.rotation.set(0, Math.atan2(pose.ux, pose.uz), 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      for (const m of meshes) {
        m.setMatrixAt(i, dummy.matrix);
      }
    }
    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
    }
  }

  function createPool(name, prototypeGroup, specs, { tintPerInstance = false, colorOverrides = null, skipNameRegex = null } = {}) {
    if (specs.length === 0) return null;
    const geo = bakeGroupToGeometry(prototypeGroup, { colorOverrides, skipNameRegex });
    if (!geo) return null;
    const mat = tintPerInstance ? matShared.clone() : matShared;
    const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
    mesh.name = name;
    mesh.frustumCulled = false;

    const c = new THREE.Color();
    if (tintPerInstance) {
      specs.forEach((s, i) => {
        if (s.tint !== undefined) {
          c.setHex(s.tint);
          mesh.setColorAt(i, c);
        }
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    writePoolMatrices([mesh], specs);
    group.add(mesh);
    const pool = { meshes: [mesh], specs };
    allPools.push(pool);
    return pool;
  }

  function buildRoadSpecs(roads, count, { speedBase, speedVar, phaseOffset, phaseStep, laneOne, laneTwo, tints = null }) {
    const specs = [];
    if (roads.length === 0) return specs;
    for (let i = 0; i < count; i++) {
      const poly = roads[i % roads.length];
      let dir;
      if (poly.oneway === 1) dir = 1;
      else if (poly.oneway === -1) dir = -1;
      else dir = i % 2 === 0 ? 1 : -1;

      specs.push({
        poly,
        dist: ((i * phaseStep + phaseOffset) % 1) * poly.totalLength,
        dir,
        speed: speedBase + (i % 5) * speedVar,
        laneOffset: poly.oneway !== 0 ? poly.width * laneOne : poly.width * laneTwo,
        tint: tints ? tints[i % tints.length] : undefined,
        x: 0,
        z: 0,
      });
    }
    return specs;
  }

  // 1) TransJakarta Buses across dedicated `busway` corridors (including Koridor 2 in front of YARSI!)
  const busSpecs = [];
  if (buswayRoads.length > 0) {
    const activeBusways = buswayRoads.slice(0, Math.min(8, buswayRoads.length));
    const busCount = 16;
    for (let i = 0; i < busCount; i++) {
      const poly = activeBusways[i % activeBusways.length];
      const dir = poly.oneway === -1 ? -1 : 1;
      busSpecs.push({
        poly,
        dist: ((Math.floor(i / activeBusways.length) + 0.35) / Math.ceil(busCount / activeBusways.length)) * poly.totalLength,
        dir,
        speed: 11.5 + (i % 3) * 1.2,
        laneOffset: 0, // dedicated single-lane busway
        x: 0,
        z: 0,
      });
    }
    createPool('osm_traffic_transjakarta', createTransjakartaBus(), busSpecs);
  }

  // 2) City Cars / Hyundai IONIQ 5 (white base baked so per-instance colors pop!)
  const carSpecs = buildRoadSpecs(carRoads, 40, {
    speedBase: 12.5,
    speedVar: 2.0,
    phaseOffset: 0.0,
    phaseStep: 0.37,
    laneOne: 0.16,
    laneTwo: 0.24,
    tints: CAR_COLORS,
  });
  createPool('osm_traffic_cars', createCityCar({ color: 0xffffff }), carSpecs, {
    tintPerInstance: true,
  });

  // 3) Ojol Riders (iconic green rider, nimble left-lane offset)
  const ojolSpecs = buildRoadSpecs(ojolRoads, 56, {
    speedBase: 14.0,
    speedVar: 2.2,
    phaseOffset: 0.19,
    phaseStep: 0.53,
    laneOne: 0.28,
    laneTwo: 0.3,
  });
  createPool('osm_traffic_ojol', createOjolMotor(), ojolSpecs);

  // 4) Additional GLB Traffic Cars: Mazda RX-7 & Porsche 911 Carrera 4S
  const allSpecs = [...busSpecs, ...carSpecs, ...ojolSpecs];
  const gltfLoader = new GLTFLoader();

  if (carRoads.length > 0) {
    // 4a) Mazda RX-7 (14 cars, lightweight 5.7k tris baked to 1 InstancedMesh draw call)
    const mazdaSpecs = buildRoadSpecs(carRoads, 14, {
      speedBase: 14.5,
      speedVar: 2.2,
      phaseOffset: 0.11,
      phaseStep: 0.41,
      laneOne: 0.16,
      laneTwo: 0.24,
    });
    allSpecs.push(...mazdaSpecs);

    gltfLoader.load(
      '/models/mazda_rx7.glb',
      (gltf) => {
        const wrapper = new THREE.Group();
        const model = gltf.scene;
        // Hide flat ground shadow quad inside Mazda GLB so it doesn't z-fight with asphalt
        model.traverse((o) => {
          if (o.isMesh && /^floor/i.test(o.name || '')) o.visible = false;
        });

        // Mazda RX-7 faces -X; rotate +90° around Y so front faces +Z, scale to 4.30 m length
        model.rotation.y = Math.PI / 2;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3();
        model.traverse((o) => {
          if (o.isMesh && o.visible) box.expandByObject(o);
        });
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const scale = 4.3 / (size.z || 585);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        wrapper.add(model);

        createPool('osm_traffic_mazda_rx7', wrapper, mazdaSpecs, {
          colorOverrides: MAZDA_COLORS,
          skipNameRegex: /^floor/i,
        });
      },
      undefined,
      (err) => console.warn('[osmTraffic] Failed to load /models/mazda_rx7.glb:', err),
    );

    // 4b) Porsche 911 Carrera 4S (8 cars, full PBR materials preserved via material-grouped InstancedMesh)
    const porscheSpecs = buildRoadSpecs(carRoads, 8, {
      speedBase: 16.0,
      speedVar: 2.5,
      phaseOffset: 0.29,
      phaseStep: 0.61,
      laneOne: 0.14,
      laneTwo: 0.22,
    });
    allSpecs.push(...porscheSpecs);

    gltfLoader.load(
      '/models/porsche_911.glb',
      (gltf) => {
        const wrapper = new THREE.Group();
        const model = gltf.scene;
        // Porsche 911 already faces +Z; scale uniformly to 4.52 m real-world length & ground tires at y = 0
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const scale = 4.52 / (size.z || 5.15);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        wrapper.add(model);

        const meshes = createMultiMaterialInstancedPool('osm_traffic_porsche_911', wrapper, porscheSpecs);
        if (meshes.length > 0) {
          writePoolMatrices(meshes, porscheSpecs);
          meshes.forEach((m) => group.add(m));
          allPools.push({ meshes, specs: porscheSpecs });
        }
      },
      undefined,
      (err) => console.warn('[osmTraffic] Failed to load /models/porsche_911.glb:', err),
    );
  }

  function update(dt) {
    for (const pool of allPools) {
      const { meshes, specs } = pool;
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        s.dist += s.dir * s.speed * dt;
        if (s.dir > 0 && s.dist > s.poly.totalLength) s.dist -= s.poly.totalLength;
        if (s.dir < 0 && s.dist < 0) s.dist += s.poly.totalLength;

        const pose = samplePolyline(s.poly, s.dist, s.dir, s.laneOffset);
        s.x = pose.x;
        s.z = pose.z;
        dummy.position.set(pose.x, pose.y, pose.z);
        dummy.rotation.set(0, Math.atan2(pose.ux, pose.uz), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        for (const m of meshes) {
          m.setMatrixAt(i, dummy.matrix);
        }
      }
      for (const m of meshes) {
        m.instanceMatrix.needsUpdate = true;
      }
    }
  }

  return {
    group,
    update,
    getPositions: () => allSpecs,
    stats: {
      totalVehicles: allSpecs.length,
      busCount: busSpecs.length,
      carCount: carSpecs.length,
      ojolCount: ojolSpecs.length,
      drawCalls: allPools.length,
    },
  };
}
