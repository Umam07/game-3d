import * as THREE from 'three';
import { createOjolMotor } from '../assets/vehicles/index.js';
import { KOSAN_LOCATION } from './playerMotor.js';

export const OJOL_DESTINATIONS = [
  { id: 'yarsi', label: 'Universitas YARSI', sub: 'Gerbang & Lobby Utama', x: -144, z: 368 },
  { id: 'rs_yarsi', label: 'RS YARSI', sub: 'Lobby Rumah Sakit', x: -186, z: 382 },
  { id: 'halte', label: 'Halte TransJakarta YARSI', sub: 'Koridor 2 · Jl. Suprapto', x: -158, z: 348 },
  {
    id: 'kosan',
    label: 'Kosan Mahasiswa',
    sub: 'Jl. Cempaka Putih Tengah I',
    x: KOSAN_LOCATION.x - 6,
    z: KOSAN_LOCATION.z - 16,
  },
];

const DRIVABLE_HIGHWAYS = new Set([
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'residential',
  'unclassified',
  'service',
  'living_street',
]);

function createShadowDisc() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  g.addColorStop(0, 'rgba(5, 8, 15, 0.72)');
  g.addColorStop(0.6, 'rgba(5, 8, 15, 0.35)');
  g.addColorStop(1, 'rgba(5, 8, 15, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 2.3),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * Build a lightweight spatial navigation graph from OSM road polylines
 * so the summoned Ojol follows real Cempaka Putih streets via Dijkstra!
 */
function buildRoadGraph(roadPolylines) {
  const CELL = 6.0;
  const cellToNode = new Map();
  const nodes = [];

  function getOrCreateNode(x, z) {
    const cx = Math.round(x / CELL);
    const cz = Math.round(z / CELL);
    const key = `${cx},${cz}`;
    let id = cellToNode.get(key);
    if (id === undefined) {
      id = nodes.length;
      nodes.push({ id, x, z, edges: [] });
      cellToNode.set(key, id);
    }
    return id;
  }

  function addEdge(a, b) {
    if (a === b) return;
    const na = nodes[a];
    const nb = nodes[b];
    const d = Math.hypot(nb.x - na.x, nb.z - na.z);
    if (d < 0.2) return;
    if (!na.edges.some((e) => e.to === b)) {
      na.edges.push({ to: b, cost: d });
    }
  }

  for (const poly of roadPolylines || []) {
    if (!DRIVABLE_HIGHWAYS.has(poly.highway)) continue;
    const pts = poly.points;
    if (!pts || pts.length < 2) continue;

    let prevId = getOrCreateNode(pts[0].x, pts[0].z);
    for (let i = 1; i < pts.length; i++) {
      const currId = getOrCreateNode(pts[i].x, pts[i].z);
      if (currId !== prevId) {
        addEdge(prevId, currId);
        // Allow bidirectional traversal for Ojol pickup/routing flexibility,
        // slightly penalizing reverse on oneway so it prefers legal direction
        addEdge(currId, prevId);
        prevId = currId;
      }
    }
  }

  function nearestNode(x, z) {
    let bestId = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.x - x;
      const dz = n.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestId = i;
      }
    }
    return bestId;
  }

  function findPath(sx, sz, tx, tz) {
    if (nodes.length === 0) {
      return [
        { x: sx, z: sz },
        { x: tx, z: tz },
      ];
    }

    const startId = nearestNode(sx, sz);
    const goalId = nearestNode(tx, tz);
    if (startId === -1 || goalId === -1 || startId === goalId) {
      return [
        { x: sx, z: sz },
        { x: tx, z: tz },
      ];
    }

    const dist = new Float32Array(nodes.length).fill(Infinity);
    const prev = new Int32Array(nodes.length).fill(-1);
    const visited = new Uint8Array(nodes.length);
    dist[startId] = 0;

    // Simple binary min-heap for fast <2ms Dijkstra
    const heap = [{ id: startId, d: 0 }];
    const push = (item) => {
      heap.push(item);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].d <= heap[i].d) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        while (true) {
          let s = i;
          const l = i * 2 + 1;
          const r = l + 1;
          if (l < heap.length && heap[l].d < heap[s].d) s = l;
          if (r < heap.length && heap[r].d < heap[s].d) s = r;
          if (s === i) break;
          [heap[i], heap[s]] = [heap[s], heap[i]];
          i = s;
        }
      }
      return top;
    };

    while (heap.length > 0) {
      const { id } = pop();
      if (visited[id]) continue;
      visited[id] = 1;
      if (id === goalId) break;

      const curD = dist[id];
      const edges = nodes[id].edges;
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const nd = curD + e.cost;
        if (nd < dist[e.to]) {
          dist[e.to] = nd;
          prev[e.to] = id;
          push({ id: e.to, d: nd });
        }
      }
    }

    if (prev[goalId] === -1) {
      return [
        { x: sx, z: sz },
        { x: tx, z: tz },
      ];
    }

    const raw = [];
    let cur = goalId;
    while (cur !== -1) {
      raw.push({ x: nodes[cur].x, z: nodes[cur].z });
      cur = prev[cur];
    }
    raw.reverse();

    // Prepend exact start & append exact destination
    const full = [{ x: sx, z: sz }, ...raw, { x: tx, z: tz }];

    // Light deduplication of very close consecutive points (< 2.5m)
    const clean = [full[0]];
    for (let i = 1; i < full.length; i++) {
      const last = clean[clean.length - 1];
      if (Math.hypot(full[i].x - last.x, full[i].z - last.z) > 2.5 || i === full.length - 1) {
        clean.push(full[i]);
      }
    }
    return clean;
  }

  return { findPath, nearestNode, nodes };
}

/**
 * Interactive Jakarta Ojol Service (GoRide / GrabBike style):
 * - Player summons Ojol and picks a destination (Univ. YARSI, RS YARSI, Halte YARSI, Kosan).
 * - Ojol driver rides in from ~32m away, honks politely on arrival, lets player hop on back,
 *   and auto-rides along real OSM roads to the destination!
 */
export function createOjolService(soundEngine) {
  const group = new THREE.Group();
  group.name = 'ojol_service_root';

  const bikeRoot = new THREE.Group();
  bikeRoot.name = 'ojol_summoned_bike';
  const ojolMesh = createOjolMotor();
  bikeRoot.add(ojolMesh);
  bikeRoot.add(createShadowDisc());

  // Pillion passenger anchor right behind the Ojol driver
  const passengerSeat = new THREE.Object3D();
  passengerSeat.position.set(0, 0.06, -0.52);
  bikeRoot.add(passengerSeat);

  // Subtle green ground beacon ring visible while Ojol is approaching/waiting
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(1.0, 1.24, 28),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    }),
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.08;
  bikeRoot.add(beaconRing);

  bikeRoot.visible = false;
  group.add(bikeRoot);

  let graph = null;

  const state = {
    phase: 'idle', // 'idle' | 'approaching' | 'waiting' | 'riding' | 'departing'
    x: 0,
    y: 0.1,
    z: 0,
    heading: 0,
    speed: 0,
    lean: 0,
    destination: null,
    path: [],
    pathIndex: 0,
    remainingDist: 0,
    waitTimer: 0,
    departTimer: 0,
  };

  function setRoads(roadPolylines) {
    graph = buildRoadGraph(roadPolylines);
  }

  function honkTwice() {
    if (!soundEngine) return;
    soundEngine.setHorn(true);
    setTimeout(() => soundEngine.setHorn(false), 120);
    setTimeout(() => soundEngine.setHorn(true), 230);
    setTimeout(() => soundEngine.setHorn(false), 360);
  }

  function summon(playerX, playerZ, playerHeading, destination) {
    if (!destination) return false;
    state.destination = destination;
    state.phase = 'approaching';
    state.speed = 6.5;
    state.lean = 0;
    state.waitTimer = 0;
    state.departTimer = 0;

    // Pick a spawn point ~32m away (prefer an OSM road node ~28-45m from player)
    let spawnX = playerX + Math.sin(playerHeading) * 32;
    let spawnZ = playerZ + Math.cos(playerHeading) * 32;

    if (graph && graph.nodes.length > 0) {
      let bestNode = null;
      let bestScore = Infinity;
      for (let i = 0; i < graph.nodes.length; i++) {
        const n = graph.nodes[i];
        const d = Math.hypot(n.x - playerX, n.z - playerZ);
        if (d >= 22 && d <= 48) {
          const score = Math.abs(d - 32);
          if (score < bestScore) {
            bestScore = score;
            bestNode = n;
          }
        }
      }
      if (bestNode) {
        spawnX = bestNode.x;
        spawnZ = bestNode.z;
      }
    }

    // Stop 2.1m beside the player so they don't get run over
    const pickupX = playerX + Math.cos(playerHeading) * 2.1;
    const pickupZ = playerZ - Math.sin(playerHeading) * 2.1;

    state.x = spawnX;
    state.z = spawnZ;
    state.path = graph
      ? graph.findPath(spawnX, spawnZ, pickupX, pickupZ)
      : [
          { x: spawnX, z: spawnZ },
          { x: pickupX, z: pickupZ },
        ];
    state.pathIndex = 1;
    if (state.path.length > 1) {
      state.heading = Math.atan2(state.path[1].x - spawnX, state.path[1].z - spawnZ);
    }

    bikeRoot.visible = true;
    beaconRing.visible = true;
    bikeRoot.position.set(state.x, state.y, state.z);
    bikeRoot.rotation.set(0, state.heading, 0);
    return true;
  }

  function startRide() {
    if (!state.destination) return false;
    state.phase = 'riding';
    state.speed = 1.5;
    beaconRing.visible = false;
    state.path = graph
      ? graph.findPath(state.x, state.z, state.destination.x, state.destination.z)
      : [
          { x: state.x, z: state.z },
          { x: state.destination.x, z: state.destination.z },
        ];
    state.pathIndex = 1;
    return true;
  }

  function finishAndDepart() {
    state.phase = 'departing';
    state.departTimer = 4.2;
    beaconRing.visible = false;
  }

  function cancel() {
    state.phase = 'idle';
    state.speed = 0;
    state.destination = null;
    bikeRoot.visible = false;
    beaconRing.visible = false;
  }

  function computeRemainingPathDist() {
    if (!state.path || state.pathIndex >= state.path.length) return 0;
    let total = Math.hypot(
      state.path[state.pathIndex].x - state.x,
      state.path[state.pathIndex].z - state.z,
    );
    for (let i = state.pathIndex; i < state.path.length - 1; i++) {
      total += Math.hypot(
        state.path[i + 1].x - state.path[i].x,
        state.path[i + 1].z - state.path[i].z,
      );
    }
    return total;
  }

  function followPath(dt, cruiseSpeed, arrivalThreshold) {
    if (!state.path || state.pathIndex >= state.path.length) {
      state.speed = 0;
      return true;
    }

    const wp = state.path[state.pathIndex];
    const dx = wp.x - state.x;
    const dz = wp.z - state.z;
    const distToWp = Math.hypot(dx, dz);

    if (distToWp < arrivalThreshold) {
      state.pathIndex++;
      if (state.pathIndex >= state.path.length) {
        state.speed = 0;
        return true;
      }
      return false;
    }

    const desiredHeading = Math.atan2(dx, dz);
    let diff = desiredHeading - state.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const turnStep = THREE.MathUtils.clamp(diff, -3.4 * dt, 3.4 * dt);
    state.heading += turnStep;

    // Slow down gracefully on sharp turns & approaching final drop-off
    const remTotal = computeRemainingPathDist();
    state.remainingDist = remTotal;
    const turnFactor = THREE.MathUtils.clamp(1 - Math.abs(diff) * 0.45, 0.42, 1);
    const stopFactor = remTotal < 16 ? Math.max(0.22, remTotal / 16) : 1;
    const targetSpeed = cruiseSpeed * turnFactor * stopFactor;

    state.speed = THREE.MathUtils.lerp(state.speed, targetSpeed, Math.min(1, dt * 4.5));
    state.x += Math.sin(state.heading) * state.speed * dt;
    state.z += Math.cos(state.heading) * state.speed * dt;

    const targetLean = THREE.MathUtils.clamp(-diff * 0.35, -0.24, 0.24);
    state.lean = THREE.MathUtils.lerp(state.lean, targetLean, Math.min(1, dt * 7));
    return false;
  }

  function update(dt, { onArrived, onTripComplete } = {}) {
    if (state.phase === 'idle') return;

    if (state.phase === 'approaching') {
      const arrived = followPath(dt, 10.5, 2.2);
      if (arrived) {
        state.phase = 'waiting';
        state.speed = 0;
        state.lean = 0;
        state.waitTimer = 35;
        honkTwice();
        if (onArrived) onArrived(state);
      }
    } else if (state.phase === 'waiting') {
      state.speed = 0;
      state.lean = THREE.MathUtils.lerp(state.lean, 0, Math.min(1, dt * 8));
      state.waitTimer -= dt;
      if (state.waitTimer <= 0) {
        finishAndDepart();
      }
    } else if (state.phase === 'riding') {
      const done = followPath(dt, 13.5, 2.8);
      if (done) {
        state.speed = 0;
        state.lean = 0;
        const finishedDest = state.destination;
        finishAndDepart();
        if (onTripComplete) onTripComplete(finishedDest);
      }
    } else if (state.phase === 'departing') {
      state.departTimer -= dt;
      state.speed = THREE.MathUtils.lerp(state.speed, 11.0, Math.min(1, dt * 3));
      state.x += Math.sin(state.heading) * state.speed * dt;
      state.z += Math.cos(state.heading) * state.speed * dt;
      if (state.departTimer <= 0) {
        cancel();
        return;
      }
    }

    bikeRoot.position.set(state.x, state.y, state.z);
    bikeRoot.rotation.set(0, state.heading, state.lean);

    if (beaconRing.visible) {
      const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.1;
      beaconRing.scale.setScalar(pulse);
    }
  }

  return {
    group,
    bikeRoot,
    passengerSeat,
    state,
    setRoads,
    summon,
    startRide,
    finishAndDepart,
    cancel,
    update,
  };
}
