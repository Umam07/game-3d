import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { projectLonLat } from './osmProjection.js';

// Default widths (meters) per highway class
const DEFAULT_WIDTH_BY_CLASS = {
  motorway: 14,
  trunk: 14,
  primary: 14,
  motorway_link: 9,
  trunk_link: 9,
  primary_link: 8,
  secondary: 10,
  secondary_link: 7,
  tertiary: 8,
  tertiary_link: 6,
  busway: 4.4,
  residential: 6,
  unclassified: 5,
  living_street: 5,
  service: 3,
  footway: 3,
  steps: 3,
};

// Asphalt base color per highway class (distinct shades so hierarchy reads clearly)
const COLOR_BY_CLASS = {
  motorway: '#2c3545',
  trunk: '#3f4856',
  primary: '#475161',
  motorway_link: '#3a4352',
  trunk_link: '#4b5565',
  primary_link: '#4e5868',
  secondary: '#5b6678',
  secondary_link: '#647082',
  tertiary: '#748091',
  tertiary_link: '#7d8898',
  busway: '#c2413c', // Distinct weathered red TransJakarta Busway corridor
  residential: '#949ba5',
  unclassified: '#8d949e',
  living_street: '#a3aab3',
  service: '#b8bec5',
  footway: '#c7ccd1',
  steps: '#c7ccd1',
};

// Clear Y-layering per road class so major/busway roads sit cleanly above minor roads without Z-fighting
const Y_LAYER_BY_CLASS = {
  busway: 0.72,
  motorway: 0.56,
  trunk: 0.44,
  primary: 0.44,
  motorway_link: 0.38,
  trunk_link: 0.34,
  primary_link: 0.32,
  secondary: 0.28,
  secondary_link: 0.24,
  tertiary: 0.2,
  tertiary_link: 0.16,
  residential: 0.1,
  unclassified: 0.09,
  living_street: 0.08,
  service: 0.04,
  footway: 0.02,
  steps: 0.02,
};

/**
 * Neutral bright road marking texture so vertex colors accurately tint each road class.
 * UV.x is cumulative distance in meters; tex.repeat.x = 1/10 tiles dashes every 10 meters.
 */
function createOsmRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Near-white neutral asphalt grain base so vertexColors control exact class shade
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle aggregate grain
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73) % c.width;
    const y = (i * 41 + Math.floor(i / 20)) % c.height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle white shoulder lines along outer edges (V = 0 and V = 1)
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(0, 3, c.width, 4);
  ctx.fillRect(0, c.height - 7, c.width, 4);

  // Subtle dashed centerline (tiles nicely every 10m with repeat.x = 0.1)
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillRect(28, c.height / 2 - 2, 112, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  // UV.x is in meters -> repeat 0.1 means 1 texture cycle = 10 meters
  tex.repeat.set(0.1, 1);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getRoadWidth(props) {
  const hw = props.highway;
  const rawLanes = props.lanes;
  if (rawLanes !== undefined && rawLanes !== null) {
    const parsed = parseFloat(String(rawLanes).replace(/[^\d.]/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      const laneW = hw === 'busway' ? 3.8 : 3.5;
      return THREE.MathUtils.clamp(parsed * laneW, 3.0, 28.0);
    }
  }
  return DEFAULT_WIDTH_BY_CLASS[hw] ?? 6;
}

function parseOneway(props) {
  const v = String(props.oneway || '').toLowerCase();
  if (v === 'yes' || v === 'true' || v === '1') return 1;
  if (v === '-1') return -1;
  return 0;
}

/**
 * Deduplicate consecutive identical points in projected XZ coords.
 */
function sanitizePoints(coords) {
  const pts = [];
  for (const [lon, lat] of coords) {
    const p = projectLonLat(lon, lat);
    if (pts.length === 0) {
      pts.push(p);
    } else {
      const prev = pts[pts.length - 1];
      const dx = p.x - prev.x;
      const dz = p.z - prev.z;
      if (dx * dx + dz * dz > 0.04) pts.push(p);
    }
  }
  return pts;
}

/**
 * Build a ribbon BufferGeometry along a centerline polyline using miter joins.
 * UV.x = cumulative distance in meters; UV.y = 0 (left) .. 1 (right).
 */
function buildRoadRibbonGeometry(points, width, yOffset, hexColor) {
  const n = points.length;
  if (n < 2) return null;

  const halfW = width / 2;
  const color = new THREE.Color(hexColor);

  // Precompute segment unit directions and left normals
  const segDirs = [];
  const segNorms = [];
  const cumDist = [0];

  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    segDirs.push({ x: ux, z: uz });
    // Left perpendicular in XZ plane (with +Y up)
    segNorms.push({ x: -uz, z: ux });
    cumDist.push(cumDist[i] + len);
  }

  const positions = new Float32Array(n * 2 * 3);
  const normals = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const colors = new Float32Array(n * 2 * 3);

  for (let i = 0; i < n; i++) {
    let mx, mz;
    let miterLen = halfW;

    if (i === 0) {
      mx = segNorms[0].x;
      mz = segNorms[0].z;
    } else if (i === n - 1) {
      mx = segNorms[n - 2].x;
      mz = segNorms[n - 2].z;
    } else {
      const n0 = segNorms[i - 1];
      const n1 = segNorms[i];
      const bx = n0.x + n1.x;
      const bz = n0.z + n1.z;
      const bLen = Math.hypot(bx, bz);
      if (bLen < 1e-4) {
        mx = n1.x;
        mz = n1.z;
      } else {
        mx = bx / bLen;
        mz = bz / bLen;
        const denom = mx * n1.x + mz * n1.z;
        // Clamp miter spike on sharp acute turns
        miterLen = denom > 0.35 ? Math.min(halfW / denom, halfW * 2.2) : halfW * 2.2;
      }
    }

    const pt = points[i];
    const lx = pt.x + mx * miterLen;
    const lz = pt.z + mz * miterLen;
    const rx = pt.x - mx * miterLen;
    const rz = pt.z - mz * miterLen;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = yOffset;
    positions[vi * 3 + 2] = lz;

    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = yOffset;
    positions[(vi + 1) * 3 + 2] = rz;

    normals[vi * 3] = 0;
    normals[vi * 3 + 1] = 1;
    normals[vi * 3 + 2] = 0;

    normals[(vi + 1) * 3] = 0;
    normals[(vi + 1) * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 2] = 0;

    // UV.x = cumulative distance in meters
    uvs[vi * 2] = cumDist[i];
    uvs[vi * 2 + 1] = 0;
    uvs[(vi + 1) * 2] = cumDist[i];
    uvs[(vi + 1) * 2 + 1] = 1;

    colors[vi * 3] = color.r;
    colors[vi * 3 + 1] = color.g;
    colors[vi * 3 + 2] = color.b;

    colors[(vi + 1) * 3] = color.r;
    colors[(vi + 1) * 3 + 1] = color.g;
    colors[(vi + 1) * 3 + 2] = color.b;
  }

  const indices = new Uint32Array((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const off = i * 6;
    indices[off] = a;
    indices[off + 1] = b;
    indices[off + 2] = c;
    indices[off + 3] = b;
    indices[off + 4] = d;
    indices[off + 5] = c;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Build crisp oneway direction arrow triangles along a polyline.
 */
function buildOnewayArrows(points, onewayDir, width, yOffset, spacing = 48) {
  const arrowGeos = [];
  const scale = THREE.MathUtils.clamp(width * 0.24, 1.1, 2.8);
  let distSinceLast = spacing * 0.45;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 4) continue;

    let ux = dx / segLen;
    let uz = dz / segLen;
    if (onewayDir === -1) {
      ux = -ux;
      uz = -uz;
    }
    const nx = -uz;
    const nz = ux;

    let d = distSinceLast;
    while (d < segLen - 3) {
      const t = d / segLen;
      const cx = p0.x + dx * t;
      const cz = p0.z + dz * t;

      const tipX = cx + ux * (scale * 1.15);
      const tipZ = cz + uz * (scale * 1.15);
      const baseX = cx - ux * (scale * 0.75);
      const baseZ = cz - uz * (scale * 0.75);
      const leftX = baseX + nx * (scale * 0.75);
      const leftZ = baseZ + nz * (scale * 0.75);
      const rightX = baseX - nx * (scale * 0.75);
      const rightZ = baseZ - nz * (scale * 0.75);

      const pos = new Float32Array([
        tipX, yOffset, tipZ,
        rightX, yOffset, rightZ,
        leftX, yOffset, leftZ,
      ]);
      const nrm = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      arrowGeos.push(g);

      d += spacing;
    }
    distSinceLast = d - segLen;
    if (distSinceLast < 8) distSinceLast = spacing * 0.5;
  }

  return arrowGeos;
}

/**
 * Build ALL OpenStreetMap roads from yarsi.geojson into:
 * - 1 merged road mesh (draw call = 1)
 * - 1 merged oneway direction arrow mesh (draw call = 1)
 * - Structured roadPolylines array ready for Stage C (Traffic)
 */
export function buildOsmRoads(geoJson) {
  const group = new THREE.Group();
  group.name = 'osm_roads_layer';

  const ribbonGeos = [];
  const arrowGeos = [];
  const roadPolylines = [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let buswayCount = 0;
  let onewayCount = 0;

  for (const feature of geoJson.features || []) {
    const props = feature.properties || {};
    const hw = props.highway;
    if (!hw || feature.geometry?.type !== 'LineString') continue;
    if (!DEFAULT_WIDTH_BY_CLASS[hw]) continue;

    const points = sanitizePoints(feature.geometry.coordinates || []);
    if (points.length < 2) continue;

    const width = getRoadWidth(props);
    const oneway = parseOneway(props);
    const yOffset = Y_LAYER_BY_CLASS[hw] ?? 0.05;
    const color = COLOR_BY_CLASS[hw] ?? '#64748b';

    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const ribbon = buildRoadRibbonGeometry(points, width, yOffset, color);
    if (ribbon) ribbonGeos.push(ribbon);

    if (hw === 'busway') buswayCount++;
    if (oneway !== 0) {
      onewayCount++;
      const arrows = buildOnewayArrows(points, oneway, width, yOffset + 0.16, hw === 'busway' ? 52 : 60);
      arrowGeos.push(...arrows);
    }

    roadPolylines.push({
      id: feature.id || `way_${roadPolylines.length}`,
      highway: hw,
      name: props.name || '',
      width,
      oneway,
      lanes: props.lanes ? parseFloat(props.lanes) : null,
      points,
    });
  }

  // Merge ALL road ribbons into 1 single draw call
  let roadMesh = null;
  if (ribbonGeos.length > 0) {
    const mergedRoads = mergeGeometries(ribbonGeos, false);
    const roadMat = new THREE.MeshStandardMaterial({
      map: createOsmRoadTexture(),
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    roadMesh = new THREE.Mesh(mergedRoads, roadMat);
    roadMesh.name = 'osm_roads_merged';
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    ribbonGeos.forEach((g) => g.dispose());
  }

  // Merge ALL oneway directional arrows into 1 single draw call
  let arrowMesh = null;
  if (arrowGeos.length > 0) {
    const mergedArrows = mergeGeometries(arrowGeos, false);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    arrowMesh = new THREE.Mesh(mergedArrows, arrowMat);
    arrowMesh.name = 'osm_oneway_arrows_merged';
    group.add(arrowMesh);
    arrowGeos.forEach((g) => g.dispose());
  }

  // Ground slab cleanly below roads (-1.2m) to prevent any Z-fighting at overview distance
  const pad = 260;
  const gW = maxX - minX + pad * 2;
  const gD = maxZ - minZ + pad * 2;
  const groundGeo = new THREE.PlaneGeometry(gW, gD);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x768767,
    roughness: 0.96,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set((minX + maxX) / 2, -1.2, (minZ + maxZ) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  return {
    group,
    roadMesh,
    arrowMesh,
    roadPolylines,
    stats: {
      roadCount: roadPolylines.length,
      buswayCount,
      onewayCount,
      arrowCount: arrowGeos.length,
      bounds: {
        minX,
        maxX,
        minZ,
        maxZ,
        centerX: (minX + maxX) / 2,
        centerZ: (minZ + maxZ) / 2,
        width: maxX - minX,
        depth: maxZ - minZ,
      },
    },
  };
}
