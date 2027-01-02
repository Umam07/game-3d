import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { projectLonLat } from './osmProjection.js';

const WIDTH = {
  motorway: 14,
  trunk: 14,
  primary: 10.5,
  motorway_link: 7,
  trunk_link: 7,
  primary_link: 7,
  secondary: 9,
  secondary_link: 6,
  tertiary: 7,
  tertiary_link: 5.5,
  busway: 4,
  residential: 5,
  unclassified: 5,
  living_street: 4,
  service: 3,
  footway: 1.8,
  steps: 1.8,
};

const MAJOR = new Set(['trunk', 'primary', 'secondary']);
const MARKED = new Set([
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link',
]);

// Selisih tinggi kecil supaya jalan menempel rapi tanpa melayang
export const ROAD_Y = {
  footway: 0.01,
  steps: 0.01,
  service: 0.02,
  living_street: 0.03,
  unclassified: 0.035,
  residential: 0.04,
  tertiary_link: 0.05,
  tertiary: 0.06,
  secondary_link: 0.07,
  secondary: 0.08,
  primary_link: 0.09,
  trunk_link: 0.09,
  motorway_link: 0.09,
  primary: 0.1,
  trunk: 0.1,
  motorway: 0.11,
  busway: 0.13,
};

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
 * Satu siklus tekstur = 12 m. Atas kanvas = sisi kiri arah jalan (lalu lintas kiri Indonesia).
 */
function roadMaterial({ kind, lanes, oneway, bike }) {
  const W = 512;
  const H = 512;
  const rng = mulberry32(2027 + lanes * 17 + (bike ? 7 : 0));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');

  // Warna aspal natural siang Jakarta (terang & bersih, tidak gelap)
  g.fillStyle = {
    busway: '#9a534c',
    path: '#b4b1a9',
    minor: '#7c7e82',
  }[kind] ?? '#6e7278';
  g.fillRect(0, 0, W, H);

  // Bercak pelapukan halus
  for (let i = 0; i < 45; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const rx = 20 + rng() * 55;
    const ry = 10 + rng() * 28;
    const light = rng() > 0.5;
    for (const ox of [-W, 0, W]) {
      g.fillStyle = light ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      g.beginPath();
      g.ellipse(x + ox, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Butiran agregat aspal halus
  for (let i = 0; i < 18000; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.085)' : 'rgba(0,0,0,0.12)';
    g.fillRect(rng() * W, rng() * H, 2, 2);
  }

  // Jejak ban tipis pada lajur kendaraan
  if (kind !== 'path') {
    const laneH = H / lanes;
    g.fillStyle = 'rgba(0,0,0,0.06)';
    for (let l = 0; l < lanes; l++) {
      g.fillRect(0, laneH * (l + 0.22), W, laneH * 0.14);
      g.fillRect(0, laneH * (l + 0.64), W, laneH * 0.14);
    }
  }

  // Jalur sepeda hijau khas Jl. Letjen Suprapto (sisi kiri)
  if (bike) {
    g.fillStyle = 'rgba(66, 138, 106, 0.78)';
    g.fillRect(0, 22, W, 72);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = 'rgba(130, 138, 142, 0.16)';
      g.fillRect(rng() * W, 24 + rng() * 64, 18 + rng() * 36, 4 + rng() * 8);
    }
  }

  // Markah jalan putih (tepi solid, pembatas lajur putus-putus / tengah solid)
  if (kind === 'marked') {
    const white = 'rgba(238,238,232,0.92)';
    g.fillStyle = white;
    g.fillRect(0, 12, W, 9);
    g.fillRect(0, H - 21, W, 9);
    for (let l = 1; l < lanes; l++) {
      const center = !oneway && l === lanes / 2;
      g.fillRect(0, (H * l) / lanes - 4, center ? W : W * 0.42, 8);
    }
    if (bike) {
      for (let x = 0; x < W; x += 64) {
        g.fillRect(x, 94, 38, 7);
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(1 / 12, 1);
  map.anisotropy = 16;

  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

function sanitize(coords) {
  const pts = [];
  for (const [lon, lat] of coords) {
    const p = projectLonLat(lon, lat);
    const q = pts[pts.length - 1];
    if (!q || (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 0.04) pts.push(p);
  }
  return pts;
}

function ribbon(points, width, y) {
  const n = points.length;
  const half = width / 2;
  const norms = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const len = Math.hypot(dx, dz) || 1;
    norms.push({ x: -dz / len, z: dx / len, len });
  }

  const pos = [];
  const nrm = [];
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
    const m = half / Math.max(mx * b.x + mz * b.z, 0.45);
    const p = points[i];
    pos.push(p.x + mx * m, y, p.z + mz * m, p.x - mx * m, y, p.z - mz * m);
    nrm.push(0, 1, 0, 0, 1, 0);
    uv.push(dist, 0, dist, 1);
    if (i < n - 1) {
      dist += norms[i].len;
      const v = i * 2;
      // Urutan CCW agar permukaan menghadap ke ATAS (+Y) dan menerima cahaya matahari penuh
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/** Jalan titik demi titik. rx,rz = arah ke sisi kanan. */
function walk(points, step, fn) {
  let next = step / 2;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const dx = points[i + 1].x - a.x;
    const dz = points[i + 1].z - a.z;
    const len = Math.hypot(dx, dz);
    for (; next < len; next += step) {
      const ux = dx / len;
      const uz = dz / len;
      fn({ x: a.x + ux * next, z: a.z + uz * next, ux, uz, rx: -uz, rz: ux });
    }
    next -= len;
  }
}

/** Grid sederhana agar trotoar, semak & pohon tidak menutupi jalan lain. */
function roadIndex(roads) {
  const grid = new Map();
  for (const r of roads) {
    walk(r.points, 2, (p) => {
      const key = `${Math.floor(p.x / 20)},${Math.floor(p.z / 20)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push({ x: p.x, z: p.z, half: r.width / 2, id: r.id });
    });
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

/**
 * Geometri batang pohon bercabang (Trembesi / Angsana tropis Jakarta) dalam 1 BufferGeometry.
 */
function buildBranchedTrunkGeo() {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.18, 0.34, 4.4, 7);
  main.translate(0, 2.2, 0);
  parts.push(main);

  // 3 cabang utama menyebar menopang kanopi lebar
  const branchSpecs = [
    { rx: 0.42, rz: 0.32, tx: 0.52, ty: 4.4, tz: 0.42, len: 2.2 },
    { rx: -0.36, rz: -0.4, tx: -0.5, ty: 4.3, tz: -0.38, len: 2.1 },
    { rx: 0.3, rz: -0.35, tx: -0.35, ty: 4.5, tz: 0.48, len: 1.9 },
  ];
  for (const b of branchSpecs) {
    const br = new THREE.CylinderGeometry(0.08, 0.15, b.len, 6);
    br.rotateX(b.rx);
    br.rotateZ(b.rz);
    br.translate(b.tx, b.ty, b.tz);
    parts.push(br);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Kanopi pohon tropis rimbun bertumpuk (multi-cluster organik, jauh lebih natural dari bola tunggal).
 */
function buildLushCanopyGeo(isUpper) {
  const parts = [];
  const puffs = isUpper
    ? [
        [0, 6.4, 0, 2.35, 1.35, 2.35],
        [1.4, 5.9, 0.7, 1.75, 1.15, 1.75],
        [-1.35, 6.0, -0.65, 1.8, 1.15, 1.8],
        [0.45, 6.1, -1.35, 1.6, 1.1, 1.6],
        [-0.55, 6.0, 1.3, 1.65, 1.08, 1.65],
      ]
    : [
        [1.65, 5.0, 0.35, 1.85, 1.15, 1.85],
        [-1.55, 5.1, -0.35, 1.9, 1.15, 1.9],
        [0.2, 5.2, 1.55, 1.75, 1.1, 1.75],
        [-0.35, 5.05, -1.5, 1.8, 1.1, 1.8],
      ];

  for (const [x, y, z, sx, sy, sz] of puffs) {
    const g = new THREE.DodecahedronGeometry(1, 1);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    parts.push(g);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function instanced(name, geo, items, { shadow = true, flatShading = false, roughness = 0.92 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ roughness, flatShading });
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  items.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(0, it.rot ?? 0, 0);
    o.scale.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(it.color));
  });
  mesh.name = name;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function buildStreetLampGeo() {
  const parts = [];
  const pole = new THREE.CylinderGeometry(0.065, 0.1, 6.4, 7);
  pole.translate(0, 3.2, 0);
  parts.push(pole);

  const arm = new THREE.BoxGeometry(0.08, 0.08, 1.65);
  arm.translate(0, 6.35, 0.78);
  parts.push(arm);

  const head = new THREE.BoxGeometry(0.26, 0.1, 0.55);
  head.translate(0, 6.32, 1.55);
  parts.push(head);

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function roadside(roads) {
  const covered = roadIndex(roads);
  const kerbs = [];
  const walks = [];
  const tactiles = [];
  const hedges = [];
  const lamps = [];
  const trunks = [];
  const lowerCrowns = [];
  const upperCrowns = [];
  const rng = mulberry32(11);

  const trunkPalette = ['#5e4938', '#4f3d2f', '#6b5340'];
  const lowerLeafPalette = ['#2d5a27', '#35662c', '#2b5225'];
  const upperLeafPalette = ['#4b8336', '#5a943e', '#427630', '#639a42'];
  const hedgePalette = ['#396c2d', '#447a35', '#2f5e26'];

  for (const r of roads) {
    if (!MAJOR.has(r.highway)) continue;
    const half = r.width / 2;
    const pts = r.oneway === -1 ? [...r.points].reverse() : r.points;
    const at = (p, side) => ({ x: p.x + p.rx * side, z: p.z + p.rz * side });
    let n = 0;

    walk(pts, 1, (p) => {
      const rot = Math.atan2(-p.uz, p.ux);
      const color = n++ % 2 ? '#e2e2dc' : '#242629';
      for (const side of [-1, 1]) {
        const q = at(p, side * (half + 0.15));
        if (!covered(q.x, q.z, r.id, 0.2)) kerbs.push({ ...q, y: 0.12, rot, color });
      }
      // Trotoar lebar (3.6 m) di sisi kiri (sisi luar, lalu lintas Indonesia) + guiding block kuning
      const s = at(p, -(half + 2.1));
      if (!covered(s.x, s.z, r.id, 1.3)) {
        walks.push({ ...s, y: 0.08, rot, color: n % 3 ? '#b8b4ab' : '#aca8a0' });
        const tac = at(p, -(half + 1.15));
        tactiles.push({ ...tac, y: 0.168, rot, color: '#eab308' });
      }
      // Semak median rendah di sisi kanan (tengah jalan protokol seperti foto Street View)
      if (n % 2 === 0) {
        const h = at(p, half + 1.05);
        if (!covered(h.x, h.z, r.id, 0.7)) {
          hedges.push({
            ...h,
            y: 0.42,
            rot,
            sx: 1.9,
            sy: 0.65 + rng() * 0.2,
            sz: 0.95,
            color: hedgePalette[n % hedgePalette.length],
          });
        }
      }
    });

    // Zona bebas pohon & tiang PJU di sekitar kedua tangga JPO Halte YARSI
    const nearJpoStairs = (x, z) =>
      Math.hypot(x - -130, z - 349) < 15.5 || Math.hypot(x - -152, z - 304) < 15.5;

    // Tiang lampu jalan PJU tiap 28m di tepi jalan protokol
    walk(pts, 28, (p) => {
      const q = at(p, -(half + 0.55));
      if (!covered(q.x, q.z, r.id, 0.8) && !nearJpoStairs(q.x, q.z)) {
        const lampRot = Math.atan2(p.rx, p.rz);
        lamps.push({ ...q, y: 0.12, rot: lampRot, color: '#8f97a3' });
      }
    });

    walk(pts, 11, (p) => {
      for (const side of [-(half + 4.1), half + 1.45]) {
        const q = at(p, side);
        if (covered(q.x, q.z, r.id, 1.1)) continue;
        // Jangan tanam pohon di dalam gedung kampus YARSI atau menabrak tangga JPO Halte YARSI
        if (Math.hypot(q.x - -135, q.z - 398) < 42) continue;
        if (nearJpoStairs(q.x, q.z)) continue;

        const s = 0.82 + rng() * 0.48;
        const rot = rng() * Math.PI * 2;
        trunks.push({
          ...q,
          y: 0,
          s,
          rot,
          color: trunkPalette[Math.floor(rng() * trunkPalette.length)],
        });
        lowerCrowns.push({
          ...q,
          y: 0,
          s,
          rot,
          color: lowerLeafPalette[Math.floor(rng() * lowerLeafPalette.length)],
        });
        upperCrowns.push({
          ...q,
          y: 0,
          s,
          rot,
          color: upperLeafPalette[Math.floor(rng() * upperLeafPalette.length)],
        });
      }
    });
  }

  const out = [];
  if (kerbs.length) out.push(instanced('kerbs', new THREE.BoxGeometry(1, 0.24, 0.3), kerbs, { shadow: false }));
  if (walks.length) out.push(instanced('sidewalks', new THREE.BoxGeometry(1.05, 0.16, 3.6), walks, { shadow: false }));
  if (tactiles.length) out.push(instanced('tactiles', new THREE.BoxGeometry(1.02, 0.02, 0.32), tactiles, { shadow: false, roughness: 0.78 }));
  if (hedges.length) out.push(instanced('hedges', new THREE.BoxGeometry(1, 0.85, 1), hedges, { shadow: false, roughness: 0.95 }));
  if (lamps.length) out.push(instanced('street_lamps', buildStreetLampGeo(), lamps, { shadow: false, roughness: 0.5 }));
  if (trunks.length) {
    out.push(instanced('tree_trunks', buildBranchedTrunkGeo(), trunks, { shadow: false, roughness: 0.95 }));
    out.push(instanced('tree_crowns_lower', buildLushCanopyGeo(false), lowerCrowns, { shadow: false, flatShading: true, roughness: 0.88 }));
    out.push(instanced('tree_crowns_upper', buildLushCanopyGeo(true), upperCrowns, { shadow: false, flatShading: true, roughness: 0.84 }));
  }
  return out;
}

function arrows(roads) {
  const geos = [];
  // Bentuk panah dalam koordinat (maju, samping) — CCW menghadap atas (+Y)
  const shape = [
    [-2, -0.12], [0.4, -0.12], [0.4, 0.12],
    [-2, -0.12], [0.4, 0.12], [-2, 0.12],
    [0.4, -0.45], [1.8, 0], [0.4, 0.45],
  ];
  for (const r of roads) {
    if (!r.oneway || !MARKED.has(r.highway)) continue;
    const pts = r.oneway === -1 ? [...r.points].reverse() : r.points;
    walk(pts, 60, (p) => {
      const pos = shape.flatMap(([f, s]) => [
        p.x + p.ux * f + p.rx * s,
        ROAD_Y[r.highway] + 0.025,
        p.z + p.uz * f + p.rz * s,
      ]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      geos.push(geo);
    });
  }
  return geos;
}

export function buildOsmRoads(geoJson) {
  const group = new THREE.Group();
  group.name = 'osm_roads_layer';
  const roadPolylines = [];
  const buckets = new Map();
  const box = new THREE.Box2();

  for (const feature of geoJson.features || []) {
    const props = feature.properties || {};
    const hw = props.highway;
    if (!WIDTH[hw] || feature.geometry?.type !== 'LineString') continue;
    const points = sanitize(feature.geometry.coordinates || []);
    if (points.length < 2) continue;

    const v = String(props.oneway || '').toLowerCase();
    const oneway = v === '-1' ? -1 : ['yes', 'true', '1'].includes(v) ? 1 : 0;
    const tagged = parseInt(props.lanes, 10);
    const width = tagged > 0 ? THREE.MathUtils.clamp(tagged * 3.5, 3, 28) : WIDTH[hw];
    const name = props.name || '';

    points.forEach((p) => box.expandByPoint(new THREE.Vector2(p.x, p.z)));
    roadPolylines.push({
      id: feature.id || `way_${roadPolylines.length}`,
      highway: hw,
      name,
      width,
      oneway,
      lanes: tagged > 0 ? tagged : null,
      points,
    });

    const kind =
      hw === 'busway'
        ? 'busway'
        : hw === 'footway' || hw === 'steps'
          ? 'path'
          : MARKED.has(hw)
            ? 'marked'
            : 'minor';
    const lanes = kind === 'marked' ? THREE.MathUtils.clamp(tagged || Math.round(width / 3.5), 1, 5) : 1;
    const bike = kind === 'marked' && oneway !== 0 && /suprapto/i.test(name);
    const style = { kind, lanes, oneway: oneway !== 0, bike };
    const key = JSON.stringify(style);
    if (!buckets.has(key)) buckets.set(key, { style, geos: [] });

    const pts = oneway === -1 ? [...points].reverse() : points;
    buckets.get(key).geos.push(ribbon(pts, width, ROAD_Y[hw]));
  }

  let roadMesh = null;
  if (buckets.size) {
    const list = [...buckets.values()];
    const merged = list.map((b) => mergeGeometries(b.geos));
    roadMesh = new THREE.Mesh(
      mergeGeometries(merged, true),
      list.map((b) => roadMaterial(b.style)),
    );
    roadMesh.name = 'osm_roads_merged';
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    list.forEach((b) => b.geos.forEach((g) => g.dispose()));
  }

  let arrowMesh = null;
  const arrowGeos = arrows(roadPolylines);
  if (arrowGeos.length) {
    arrowMesh = new THREE.Mesh(
      mergeGeometries(arrowGeos),
      new THREE.MeshStandardMaterial({
        color: 0xe6e6e0,
        roughness: 0.78,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    arrowMesh.name = 'osm_oneway_arrows_merged';
    arrowMesh.receiveShadow = true;
    group.add(arrowMesh);
    arrowGeos.forEach((g) => g.dispose());
  }

  group.add(...roadside(roadPolylines));

  const { min, max } = box;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(max.x - min.x + 520, max.y - min.y + 520).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x9b9a8e, roughness: 1 }),
  );
  ground.position.set((min.x + max.x) / 2, -0.18, (min.y + max.y) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  return {
    group,
    roadMesh,
    arrowMesh,
    roadPolylines,
    stats: {
      roadCount: roadPolylines.length,
      buswayCount: roadPolylines.filter((r) => r.highway === 'busway').length,
      onewayCount: roadPolylines.filter((r) => r.oneway).length,
      arrowCount: arrowGeos.length,
      bounds: {
        minX: min.x,
        maxX: max.x,
        minZ: min.y,
        maxZ: max.y,
        centerX: (min.x + max.x) / 2,
        centerZ: (min.y + max.y) / 2,
        width: max.x - min.x,
        depth: max.y - min.y,
      },
    },
  };
}
