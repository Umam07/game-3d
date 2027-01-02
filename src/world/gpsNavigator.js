import * as THREE from 'three';
import { buildRoadGraph } from './osmRouter.js';
import { KOSAN_LOCATION } from './playerMotor.js';

export const GPS_PRESETS = [
  {
    id: 'yarsi',
    missionTitle: 'Kuliah Pagi · Univ. YARSI',
    label: 'Universitas YARSI',
    sub: 'Gerbang & Lobby Utama',
    x: -144,
    z: 368,
    timeLimit: 180,
  },
  {
    id: 'rs_yarsi',
    missionTitle: 'Kunjungan · RS YARSI',
    label: 'RS YARSI',
    sub: 'Lobby Rumah Sakit',
    x: -186,
    z: 382,
    timeLimit: 150,
  },
  {
    id: 'halte',
    missionTitle: 'Naik Busway · Halte YARSI',
    label: 'Halte TransJakarta YARSI',
    sub: 'Koridor 2 · Jl. Suprapto',
    x: -158,
    z: 348,
    timeLimit: 120,
  },
  {
    id: 'kosan',
    missionTitle: 'Pulang · Kosan Mahasiswa',
    label: 'Kosan Mahasiswa',
    sub: 'Jl. Cempaka Putih Tengah I',
    x: KOSAN_LOCATION.x - 6,
    z: KOSAN_LOCATION.z - 16,
    timeLimit: 180,
  },
];

function createChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');

  // Soft glowing cyan-blue road ribbon base
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.0)');
  grad.addColorStop(0.2, 'rgba(56, 189, 248, 0.65)');
  grad.addColorStop(0.5, 'rgba(34, 211, 238, 0.92)');
  grad.addColorStop(0.8, 'rgba(56, 189, 248, 0.65)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);

  // Crisp forward-pointing white chevron arrow
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(42, 16);
  ctx.lineTo(74, 32);
  ctx.lineTo(42, 48);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Build a flat 3D ribbon BufferGeometry along a polyline so UV.x = meters traveled.
 */
function buildRouteRibbonGeometry(points, width = 1.65, y = 0.24) {
  const n = points.length;
  if (n < 2) return null;
  const half = width * 0.5;
  const norms = [];

  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const len = Math.hypot(dx, dz) || 1;
    norms.push({ x: -dz / len, z: dx / len, len });
  }

  const pos = [];
  const uv = [];
  const idx = [];
  let dist = 0;

  for (let i = 0; i < n; i++) {
    const a = norms[Math.max(i - 1, 0)];
    const b = norms[Math.min(i, n - 2)];
    let mx = a.x + b.x;
    let mz = a.z + b.z;
    const l = Math.hypot(mx, mz);
    if (l < 1e-4) {
      mx = b.x;
      mz = b.z;
    } else {
      mx /= l;
      mz /= l;
    }
    const miter = half / Math.max(mx * b.x + mz * b.z, 0.5);
    const p = points[i];
    pos.push(p.x + mx * miter, y, p.z + mz * miter);
    pos.push(p.x - mx * miter, y, p.z - mz * miter);
    uv.push(dist / 4.5, 0, dist / 4.5, 1);

    if (i < n - 1) {
      dist += norms[i].len;
      const v = i * 2;
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/**
 * 3D GPS Navigation + Morning Lecture Mission System:
 * - Animated glowing chevron ribbon along real OSM roads (Dijkstra shortest path)
 * - Tall translucent destination beacon + pulsing ground rings
 * - Supports preset campus missions (Kuliah Pagi -> Univ. YARSI, RS YARSI, Halte, Kosan)
 *   AND custom waypoints clicked anywhere on the [M] wide map!
 */
export function createGpsNavigator() {
  const group = new THREE.Group();
  group.name = 'gps_navigator_root';

  const chevronTex = createChevronTexture();
  const routeMat = new THREE.MeshBasicMaterial({
    map: chevronTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const routeMesh = new THREE.Mesh(new THREE.BufferGeometry(), routeMat);
  routeMesh.name = 'gps_route_ribbon';
  routeMesh.renderOrder = 4;
  routeMesh.visible = false;
  group.add(routeMesh);

  // Destination Beacon (glowing pillar + pulsing ground rings)
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'gps_destination_beacon';

  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.2, 42, 18, 1, true), pillarMat);
  pillar.position.y = 21;
  beaconGroup.add(pillar);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 32), ringMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.28;
  beaconGroup.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.55, 28), ringMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.29;
  beaconGroup.add(innerRing);

  beaconGroup.visible = false;
  group.add(beaconGroup);

  let graph = null;
  let routeTimer = 0;

  const state = {
    active: false,
    isMission: false,
    missionIdx: 0,
    target: null, // { id, label, missionTitle, x, z, timeLimit }
    path: [],
    routeDistance: 0,
    timeRemaining: 0,
    elapsed: 0,
    completedCount: 0,
  };

  function computePathDist(pts) {
    let d = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      d += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    }
    return d;
  }

  function rebuildRoute(px, pz) {
    if (!state.active || !state.target) {
      routeMesh.visible = false;
      return;
    }
    const pts = graph
      ? graph.findPath(px, pz, state.target.x, state.target.z)
      : [
          { x: px, z: pz },
          { x: state.target.x, z: state.target.z },
        ];
    state.path = pts;
    state.routeDistance = computePathDist(pts);

    const newGeo = buildRouteRibbonGeometry(pts, 1.65, 0.24);
    if (newGeo) {
      routeMesh.geometry.dispose();
      routeMesh.geometry = newGeo;
      routeMesh.visible = true;
    } else {
      routeMesh.visible = false;
    }
  }

  function setRoads(roadPolylines, initialPlayerX, initialPlayerZ) {
    graph = buildRoadGraph(roadPolylines);
    if (state.active && initialPlayerX !== undefined) {
      rebuildRoute(initialPlayerX, initialPlayerZ);
    }
  }

  function setDestination(target, { isMission = false, playerX, playerZ } = {}) {
    if (!target) return;
    state.active = true;
    state.isMission = isMission;
    state.target = target;
    state.timeRemaining = isMission ? (target.timeLimit ?? 180) : 0;
    state.elapsed = 0;
    routeTimer = 0;

    beaconGroup.position.set(target.x, 0, target.z);
    beaconGroup.visible = true;

    if (playerX !== undefined && playerZ !== undefined) {
      rebuildRoute(playerX, playerZ);
    }
  }

  function startMission(index = 0, playerX, playerZ) {
    const idx = ((index % GPS_PRESETS.length) + GPS_PRESETS.length) % GPS_PRESETS.length;
    state.missionIdx = idx;
    setDestination(GPS_PRESETS[idx], { isMission: true, playerX, playerZ });
  }

  function setCustomWaypoint(x, z, playerX, playerZ) {
    // Snap to a known campus landmark if clicked within 24m of it!
    for (const preset of GPS_PRESETS) {
      if (Math.hypot(preset.x - x, preset.z - z) < 24) {
        setDestination(preset, { isMission: false, playerX, playerZ });
        return preset;
      }
    }
    const custom = {
      id: 'custom',
      label: 'Titik GPS Pilihan',
      missionTitle: 'Navigasi GPS · Titik Pilihan',
      x,
      z,
    };
    setDestination(custom, { isMission: false, playerX, playerZ });
    return custom;
  }

  function clear() {
    state.active = false;
    state.isMission = false;
    state.target = null;
    state.path = [];
    state.routeDistance = 0;
    routeMesh.visible = false;
    beaconGroup.visible = false;
  }

  function update(dt, playerState, { onArrive } = {}) {
    if (!state.active || !state.target) return;

    // Scroll glowing chevrons smoothly forward toward destination
    chevronTex.offset.x -= dt * 1.15;

    // Pulse destination beacon rings
    const t = performance.now() * 0.0035;
    const pulse = 1 + Math.sin(t) * 0.14;
    outerRing.scale.setScalar(pulse);
    innerRing.scale.setScalar(1 + Math.cos(t * 1.3) * 0.1);
    pillarMat.opacity = 0.22 + Math.sin(t * 0.9) * 0.06;

    // Advance mission timer
    state.elapsed += dt;
    if (state.isMission && state.timeRemaining > 0) {
      state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    }

    // Periodically refresh Dijkstra street route from current player position
    routeTimer += dt;
    if (routeTimer >= 0.65) {
      routeTimer = 0;
      rebuildRoute(playerState.x, playerState.z);
    }

    // Check arrival (within 15m of destination)
    const directDist = Math.hypot(playerState.x - state.target.x, playerState.z - state.target.z);
    if (directDist < 15.0) {
      const arrivedTarget = state.target;
      const wasMission = state.isMission;
      const remTime = state.timeRemaining;
      const elapsed = state.elapsed;
      if (wasMission) state.completedCount++;
      const nextIdx = (state.missionIdx + 1) % GPS_PRESETS.length;
      clear();
      if (onArrive) {
        onArrive({
          target: arrivedTarget,
          wasMission,
          remainingSec: Math.round(remTime),
          elapsedSec: Math.round(elapsed),
          nextMissionIdx: nextIdx,
          nextMission: GPS_PRESETS[nextIdx],
        });
      }
    }
  }

  return {
    group,
    state,
    setRoads,
    setDestination,
    startMission,
    setCustomWaypoint,
    clear,
    update,
  };
}
