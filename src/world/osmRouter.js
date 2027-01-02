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

/**
 * Build a lightweight spatial navigation graph from OSM road polylines
 * for < 2 ms Dijkstra street routing (shared by Ojol auto-ride & GPS navigation).
 */
export function buildRoadGraph(roadPolylines) {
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

    const full = [{ x: sx, z: sz }, ...raw, { x: tx, z: tz }];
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
