import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createTransjakartaBus,
  createBusWheel,
  BUS_WHEEL_SPEC,
  createCityCar,
  createCenteredWheel,
  createOjolMotor,
} from '../assets/vehicles/index.js';
import { ROAD_Y } from './osmRoads.js';

const CAR_COLORS = [0xf8fafc, 0xcbd5e1, 0x3b82f6, 0x1e293b, 0xef4444, 0x64748b, 0xeab308];
const Y_LAYER_BY_CLASS = ROAD_Y;

// Mazda RX-7 GLB stores its stylized palette in glTF emissiveFactor (KHR_materials_unlit)
const MAZDA_COLORS = {
  '02_-_Default': 0xf8fafc, // Glossy white body
  Material_1: 0xbe3b3b, // Red taillights / rear accent
  Material_2: 0xfd7700, // Amber turn indicators
  Material_3: 0x535e7a, // Tinted glass dark
  Material_4: 0x717a91, // Tinted glass mid
  Material_5: 0x94a0be, // Tinted glass highlight
  Material_6: 0x1e1f1f, // Tires / dark trim
  Material_7: 0x0f0f0d, // Wheel wells / undercarriage
  Material_8: 0x37373b, // Rim / dark metal
  Material_9: 0xcbcbcb, // Silver alloy accents
  Material_14: 0xfff0cc, // Warm white headlights
  Material_17: 0x1d1d1d, // Rear wing spoiler
  Material_19: 0x641f1f, // Deep red brake detail
  Material_0: 0x262626, // Interior / vents
};

/**
 * Create a soft oval contact shadow texture so every vehicle looks firmly planted on the asphalt.
 */
function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  grad.addColorStop(0, 'rgba(5, 8, 15, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 8, 15, 0.42)');
  grad.addColorStop(1, 'rgba(5, 8, 15, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

    if (!g.attributes.normal) g.computeVertexNormals();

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
 * Bake filtered meshes from a textured PBR GLB into one InstancedMesh per unique material,
 * optionally translating vertices by an axle offset so wheels spin cleanly around their axle center.
 */
function createMultiMaterialInstancedPool(
  name,
  rootGroup,
  count,
  { filterFn = null, offset = null } = {},
) {
  rootGroup.updateMatrixWorld(true);
  const byMat = new Map();

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    if (filterFn && !filterFn(obj)) return;
    let g = obj.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(obj.matrixWorld);
    if (offset) g.translate(offset.x, offset.y, offset.z);
    if (!g.attributes.normal) g.computeVertexNormals();

    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(g);
  });

  const meshes = [];
  for (const [material, geos] of byMat) {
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

    const inst = new THREE.InstancedMesh(merged, material, count);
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
    y: Y_LAYER_BY_CLASS[poly.highway] ?? 0.1,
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
 * - City Cars / Hyundai IONIQ 5 (with 4 spinning turbine wheels!)
 * - Ojol riders
 * - Sports Cars from GLB: Porsche 911 Carrera 4S & Mazda RX-7 (with spinning wheels & grounded tires!)
 * - Soft dark contact shadows under every single vehicle (1 shared InstancedMesh draw call!)
 *
 * Strictly respects `oneway` tag and offsets to LEFT lane (Indonesia left-hand traffic).
 */
export function buildOsmTraffic(roadPolylines = [], { busStops = [] } = {}) {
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

  /**
   * Find the polyline distance `stopDist` where a busway passes closest to any configured Halte stop.
   */
  function findStopOnPolyline(poly) {
    if (!busStops || busStops.length === 0) return null;
    let bestStop = null;
    let bestDistSq = 6 * 6; // exact busway lane match (within 6m)
    let bestCum = 0;

    for (const stop of busStops) {
      for (let i = 0; i < poly.points.length - 1; i++) {
        const a = poly.points[i];
        const b = poly.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len2 = dx * dx + dz * dz || 1;
        const t = THREE.MathUtils.clamp(((stop.x - a.x) * dx + (stop.z - a.z) * dz) / len2, 0, 1);
        const px = a.x + dx * t;
        const pz = a.z + dz * t;
        const d2 = (px - stop.x) * (px - stop.x) + (pz - stop.z) * (pz - stop.z);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestCum = poly.cumDist[i] + Math.sqrt(len2) * t;
          bestStop = stop;
        }
      }
    }
    return bestStop ? { dist: bestCum, dwellTime: bestStop.dwellTime ?? 5.0 } : null;
  }

  const dummy = new THREE.Object3D();
  const wheelMat4 = new THREE.Matrix4();
  const carMat4 = new THREE.Matrix4();
  const wheelLocal = new THREE.Object3D();

  const matShared = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.22,
  });

  const allPools = [];

  /**
   * Write chassis + optional spinning wheel/axle InstancedMeshes for a pool.
   */
  function updatePoolMatrices(pool) {
    const { meshes, specs, wheelSets } = pool;
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const pose = samplePolyline(s.poly, s.dist, s.dir, s.laneOffset);
      s.x = pose.x;
      s.y = pose.y;
      s.z = pose.z;
      s.ux = pose.ux;
      s.uz = pose.uz;

      const yaw = Math.atan2(pose.ux, pose.uz);
      // Plant tires 1.2 cm flush into road surface so cars never appear floating
      dummy.position.set(pose.x, pose.y - 0.012, pose.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      carMat4.copy(dummy.matrix);

      for (const m of meshes) {
        m.setMatrixAt(i, carMat4);
      }

      // Spin wheels/axles in vehicle-local space around +X (forward = +Z)
      if (wheelSets) {
        for (const ws of wheelSets) {
          const spinAngle = (s.dir * s.dist) / ws.radius;
          if (ws.isSingleAxle) {
            wheelLocal.position.set(ws.offset.x, ws.offset.y, ws.offset.z);
            wheelLocal.rotation.set(spinAngle, 0, 0);
            wheelLocal.scale.setScalar(1);
            wheelLocal.updateMatrix();
            wheelMat4.multiplyMatrices(carMat4, wheelLocal.matrix);
            for (const wm of ws.meshes) {
              wm.setMatrixAt(i, wheelMat4);
            }
          } else {
            const baseIdx = i * ws.offsets.length;
            for (let w = 0; w < ws.offsets.length; w++) {
              const off = ws.offsets[w];
              wheelLocal.position.set(off.x, off.y, off.z);
              wheelLocal.rotation.set(spinAngle, 0, 0);
              wheelLocal.scale.setScalar(1);
              wheelLocal.updateMatrix();
              wheelMat4.multiplyMatrices(carMat4, wheelLocal.matrix);
              ws.mesh.setMatrixAt(baseIdx + w, wheelMat4);
            }
          }
        }
      }
    }

    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
    }
    if (wheelSets) {
      for (const ws of wheelSets) {
        if (ws.isSingleAxle) {
          for (const wm of ws.meshes) wm.instanceMatrix.needsUpdate = true;
        } else {
          ws.mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }

  function createPool(
    name,
    prototypeGroup,
    specs,
    { tintPerInstance = false, colorOverrides = null, skipNameRegex = null, wheelSets = null } = {},
  ) {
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

    const pool = { meshes: [mesh], specs, wheelSets };
    updatePoolMatrices(pool);
    group.add(mesh);
    allPools.push(pool);
    return pool;
  }

  function buildRoadSpecs(
    roads,
    count,
    { type, shadowW, shadowL, speedBase, speedVar, phaseOffset, phaseStep, laneOne, laneTwo, tints = null },
  ) {
    const specs = [];
    if (roads.length === 0) return specs;
    for (let i = 0; i < count; i++) {
      const poly = roads[i % roads.length];
      let dir;
      if (poly.oneway === 1) dir = 1;
      else if (poly.oneway === -1) dir = -1;
      else dir = i % 2 === 0 ? 1 : -1;

      specs.push({
        type,
        shadowW,
        shadowL,
        poly,
        dist: ((i * phaseStep + phaseOffset) % 1) * poly.totalLength,
        dir,
        speed: speedBase + (i % 5) * speedVar,
        currentSpeed: speedBase + (i % 5) * speedVar,
        laneOffset: poly.oneway !== 0 ? poly.width * laneOne : poly.width * laneTwo,
        tint: tints ? tints[i % tints.length] : undefined,
        x: 0,
        y: poly.y,
        z: 0,
        ux: 0,
        uz: 1,
      });
    }
    return specs;
  }

  // 1) TransJakarta Buses across dedicated `busway` corridors (stopping 5s at Halte YARSI!)
  const busSpecs = [];
  if (buswayRoads.length > 0) {
    const activeBusways = buswayRoads.slice(0, Math.min(8, buswayRoads.length));
    const busCount = 16;
    for (let i = 0; i < busCount; i++) {
      const poly = activeBusways[i % activeBusways.length];
      const dir = poly.oneway === -1 ? -1 : 1;
      const stopInfo = findStopOnPolyline(poly);
      const cruise = 11.5 + (i % 3) * 1.2;
      busSpecs.push({
        type: 'bus',
        shadowW: 3.0,
        shadowL: 12.8,
        poly,
        dist:
          ((Math.floor(i / activeBusways.length) + 0.35) / Math.ceil(busCount / activeBusways.length)) *
          poly.totalLength,
        dir,
        speed: cruise,
        currentSpeed: cruise,
        stopDist: stopInfo ? stopInfo.dist : null,
        dwellDuration: stopInfo ? stopInfo.dwellTime : 5.0,
        dwellTimer: 0,
        stopCooldown: 0,
        laneOffset: 0,
        x: 0,
        y: poly.y,
        z: 0,
        ux: 0,
        uz: 1,
      });
    }
    const busChassis = createTransjakartaBus({ includeWheels: false });
    const busMeshes = createMultiMaterialInstancedPool(
      'osm_traffic_transjakarta',
      busChassis,
      busSpecs.length,
    );
    const busWheelGeo = bakeGroupToGeometry(createBusWheel());
    const busWheelSets = [];
    if (busWheelGeo) {
      const busWheelMesh = new THREE.InstancedMesh(
        busWheelGeo,
        matShared,
        busSpecs.length * BUS_WHEEL_SPEC.positions.length,
      );
      busWheelMesh.name = 'osm_traffic_bus_wheels';
      busWheelMesh.frustumCulled = false;
      group.add(busWheelMesh);
      busWheelSets.push({
        isSingleAxle: false,
        mesh: busWheelMesh,
        radius: BUS_WHEEL_SPEC.radius,
        offsets: BUS_WHEEL_SPEC.positions.map(([x, y, z]) => ({ x, y, z })),
      });
    }
    if (busMeshes.length > 0) {
      const busPool = { meshes: busMeshes, specs: busSpecs, wheelSets: busWheelSets };
      updatePoolMatrices(busPool);
      busMeshes.forEach((m) => group.add(m));
      allPools.push(busPool);
    }
  }

  // 2) City Cars / Hyundai IONIQ 5 (chassis + 4 spinning turbine wheels!)
  const carSpecs = buildRoadSpecs(carRoads, 40, {
    type: 'car',
    shadowW: 2.35,
    shadowL: 4.9,
    speedBase: 12.5,
    speedVar: 2.0,
    phaseOffset: 0.0,
    phaseStep: 0.37,
    laneOne: 0.16,
    laneTwo: 0.24,
    tints: CAR_COLORS,
  });
  if (carSpecs.length > 0) {
    const carWheelGeo = bakeGroupToGeometry(createCenteredWheel({ radius: 0.38, width: 0.27, turbine: true }));
    const carWheelInst = new THREE.InstancedMesh(carWheelGeo, matShared, carSpecs.length * 4);
    carWheelInst.name = 'osm_traffic_car_wheels';
    carWheelInst.frustumCulled = false;
    group.add(carWheelInst);

    const carWheelSet = {
      isSingleAxle: false,
      mesh: carWheelInst,
      radius: 0.38,
      offsets: [
        { x: 0.82, y: 0.38, z: 1.44 },
        { x: -0.82, y: 0.38, z: 1.44 },
        { x: 0.82, y: 0.38, z: -1.42 },
        { x: -0.82, y: 0.38, z: -1.42 },
      ],
    };
    createPool('osm_traffic_cars', createCityCar({ color: 0xffffff, includeWheels: false }), carSpecs, {
      tintPerInstance: true,
      wheelSets: [carWheelSet],
    });
  }

  // 3) Ojol Riders (iconic green rider, nimble left-lane offset)
  const ojolSpecs = buildRoadSpecs(ojolRoads, 56, {
    type: 'ojol',
    shadowW: 1.05,
    shadowL: 2.25,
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
    // 4a) Mazda RX-7 (14 cars, lightweight 5.7k tris + 4 spinning sport wheels!)
    const mazdaSpecs = buildRoadSpecs(carRoads, 14, {
      type: 'mazda',
      shadowW: 2.25,
      shadowL: 4.65,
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
        model.traverse((o) => {
          if (o.isMesh && /^floor/i.test(o.name || '')) o.visible = false;
        });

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

        const mazdaWheelGeo = bakeGroupToGeometry(
          createCenteredWheel({ radius: 0.31, width: 0.24, turbine: false }),
        );
        const mazdaWheelInst = new THREE.InstancedMesh(mazdaWheelGeo, matShared, mazdaSpecs.length * 4);
        mazdaWheelInst.name = 'osm_traffic_mazda_wheels';
        mazdaWheelInst.frustumCulled = false;
        group.add(mazdaWheelInst);

        const mazdaWheelSet = {
          isSingleAxle: false,
          mesh: mazdaWheelInst,
          radius: 0.31,
          offsets: [
            { x: 0.91, y: 0.31, z: 1.24 },
            { x: -0.91, y: 0.31, z: 1.24 },
            { x: 0.91, y: 0.31, z: -1.24 },
            { x: -0.91, y: 0.31, z: -1.24 },
          ],
        };

        createPool('osm_traffic_mazda_rx7', wrapper, mazdaSpecs, {
          colorOverrides: MAZDA_COLORS,
          skipNameRegex: /^floor/i,
          wheelSets: [mazdaWheelSet],
        });
      },
      undefined,
      (err) => console.warn('[osmTraffic] Failed to load /models/mazda_rx7.glb:', err),
    );

    // 4b) Porsche 911 Carrera 4S (8 cars, studio Plane_0 removed, front & rear wheels spin!)
    const porscheSpecs = buildRoadSpecs(carRoads, 8, {
      type: 'porsche',
      shadowW: 2.35,
      shadowL: 4.85,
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

        const isStudioFloor = (o) => /^Plane_0$/i.test(o.name || '');
        const isRearWheel = (o) => /^Cylinder\.000_[012]$/.test(o.name || '');
        const isFrontWheel = (o) => /^Cylinder\.001_[012]$/.test(o.name || '');

        model.updateMatrixWorld(true);
        const box = new THREE.Box3();
        model.traverse((o) => {
          if (o.isMesh && !isStudioFloor(o)) box.expandByObject(o);
        });
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const scale = 4.52 / (size.z || 4.42);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        wrapper.add(model);
        wrapper.updateMatrixWorld(true);

        const rearBox = new THREE.Box3();
        const frontBox = new THREE.Box3();
        wrapper.traverse((o) => {
          if (!o.isMesh) return;
          if (isRearWheel(o)) rearBox.expandByObject(o);
          else if (isFrontWheel(o)) frontBox.expandByObject(o);
        });

        const rearCenter = new THREE.Vector3();
        const frontCenter = new THREE.Vector3();
        rearBox.getCenter(rearCenter);
        frontBox.getCenter(frontCenter);
        const wheelRadius = Math.max(0.28, (rearBox.max.y - rearBox.min.y) * 0.5);

        const chassisMeshes = createMultiMaterialInstancedPool(
          'osm_traffic_porsche_body',
          wrapper,
          porscheSpecs.length,
          { filterFn: (o) => !isStudioFloor(o) && !isRearWheel(o) && !isFrontWheel(o) },
        );

        const rearWheelMeshes = createMultiMaterialInstancedPool(
          'osm_traffic_porsche_rw',
          wrapper,
          porscheSpecs.length,
          {
            filterFn: isRearWheel,
            offset: new THREE.Vector3(-rearCenter.x, -rearCenter.y, -rearCenter.z),
          },
        );

        const frontWheelMeshes = createMultiMaterialInstancedPool(
          'osm_traffic_porsche_fw',
          wrapper,
          porscheSpecs.length,
          {
            filterFn: isFrontWheel,
            offset: new THREE.Vector3(-frontCenter.x, -frontCenter.y, -frontCenter.z),
          },
        );

        const wheelSets = [];
        if (rearWheelMeshes.length > 0) {
          rearWheelMeshes.forEach((m) => group.add(m));
          wheelSets.push({
            isSingleAxle: true,
            meshes: rearWheelMeshes,
            radius: wheelRadius,
            offset: rearCenter,
          });
        }
        if (frontWheelMeshes.length > 0) {
          frontWheelMeshes.forEach((m) => group.add(m));
          wheelSets.push({
            isSingleAxle: true,
            meshes: frontWheelMeshes,
            radius: wheelRadius,
            offset: frontCenter,
          });
        }

        if (chassisMeshes.length > 0) {
          const pool = { meshes: chassisMeshes, specs: porscheSpecs, wheelSets };
          updatePoolMatrices(pool);
          chassisMeshes.forEach((m) => group.add(m));
          allPools.push(pool);
        }
      },
      undefined,
      (err) => console.warn('[osmTraffic] Failed to load /models/porsche_911.glb:', err),
    );
  }

  // 5) Shared Soft Ground Contact Shadow under EVERY traffic vehicle (1 draw call!)
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, allSpecs.length);
  shadowMesh.name = 'osm_traffic_contact_shadows';
  shadowMesh.frustumCulled = false;
  group.add(shadowMesh);

  function updateShadows() {
    for (let i = 0; i < allSpecs.length; i++) {
      const s = allSpecs[i];
      dummy.position.set(s.x, (s.y ?? 0.1) + 0.015, s.z);
      dummy.rotation.set(0, Math.atan2(s.ux || 0, s.uz || 1), 0);
      dummy.scale.set(s.shadowW, 1, s.shadowL);
      dummy.updateMatrix();
      shadowMesh.setMatrixAt(i, dummy.matrix);
    }
    shadowMesh.instanceMatrix.needsUpdate = true;
  }
  updateShadows();

  let anyBusStoppedAtHalte = false;

  function update(dt) {
    anyBusStoppedAtHalte = false;

    for (const pool of allPools) {
      for (let i = 0; i < pool.specs.length; i++) {
        const s = pool.specs[i];

        if (s.type === 'bus' && s.stopDist !== null && s.stopDist !== undefined) {
          if (s.stopCooldown > 0) s.stopCooldown = Math.max(0, s.stopCooldown - dt);

          if (s.dwellTimer > 0) {
            // Bus is stopped at Halte YARSI waiting 5s for passengers to board!
            s.dwellTimer -= dt;
            s.currentSpeed = 0;
            anyBusStoppedAtHalte = true;
            if (s.dwellTimer <= 0) {
              s.dwellTimer = 0;
              s.stopCooldown = 12; // depart smoothly without immediately re-stopping
            }
          } else {
            const rem = s.dir > 0 ? s.stopDist - s.dist : s.dist - s.stopDist;
            if (s.stopCooldown <= 0 && rem >= -0.8 && rem < 28) {
              if (rem <= 1.2) {
                // Reached Halte platform doors -> stop for 5 seconds!
                s.currentSpeed = 0;
                s.dwellTimer = s.dwellDuration || 5.0;
                anyBusStoppedAtHalte = true;
              } else {
                // Smooth deceleration into Halte YARSI
                const targetSpd = Math.max(1.6, s.speed * (rem / 28));
                s.currentSpeed = THREE.MathUtils.lerp(s.currentSpeed, targetSpd, Math.min(1, dt * 4.5));
              }
            } else {
              // Smooth acceleration back up to cruise speed
              s.currentSpeed = Math.min(s.speed, s.currentSpeed + 4.2 * dt);
            }
            s.dist += s.dir * s.currentSpeed * dt;
          }
        } else {
          s.dist += s.dir * s.speed * dt;
        }

        if (s.dir > 0 && s.dist > s.poly.totalLength) s.dist -= s.poly.totalLength;
        if (s.dir < 0 && s.dist < 0) s.dist += s.poly.totalLength;
      }
      updatePoolMatrices(pool);
    }
    updateShadows();
  }

  function getNearestBoardableBus(x, z, maxDist = 11.5) {
    let best = null;
    let bestDist = maxDist;
    for (let i = 0; i < busSpecs.length; i++) {
      const b = busSpecs[i];
      if (b.x === undefined || b.z === undefined) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      const spd = b.currentSpeed ?? b.speed ?? 0;
      const stopped = (b.dwellTimer ?? 0) > 0 || spd < 2.2;
      // Allow boarding within 11.5m when stopped/slow at halte, or 6.5m if right beside it
      const limit = stopped ? maxDist : 6.5;
      if (d < limit && d < bestDist) {
        bestDist = d;
        best = {
          index: i,
          bus: b,
          dist: d,
          isStopped: stopped,
          routeName: 'Koridor 2 · Pulogadung – Monas',
        };
      }
    }
    return best;
  }

  function getBusByIndex(index) {
    return busSpecs[index] || null;
  }

  return {
    group,
    update,
    getPositions: () => allSpecs,
    isBusStoppedAtHalte: () => anyBusStoppedAtHalte,
    getNearestBoardableBus,
    getBusByIndex,
    stats: {
      totalVehicles: allSpecs.length,
      busCount: busSpecs.length,
      carCount: carSpecs.length,
      ojolCount: ojolSpecs.length,
      drawCalls: allPools.length + 1,
    },
  };
}
