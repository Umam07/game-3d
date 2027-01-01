import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { projectLonLat } from './osmProjection.js';
import { buildSupraptoStreetDetails } from './supraptoStreetDetails.js';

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

// Asphalt base color per highway class (calibrated for bright neutral PBR map so grain & wear stay crisp)
const COLOR_BY_CLASS = {
  motorway: '#47505e',
  trunk: '#57606e',
  primary: '#5d6675',
  motorway_link: '#535c6b',
  trunk_link: '#606978',
  primary_link: '#636c7b',
  secondary: '#6f7887',
  secondary_link: '#767f8e',
  tertiary: '#828b99',
  tertiary_link: '#8a92a0',
  busway: '#c94c44', // Distinctive weathered terracotta-red TransJakarta corridor
  residential: '#9ea5ae',
  unclassified: '#969da6',
  living_street: '#aab0b8',
  service: '#bcc1c7',
  footway: '#cbcfd4',
  steps: '#cbcfd4',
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

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural PBR asphalt texture set (1024x512):
 * - map: multi-scale aggregate grain, weathered patches, darker tire wear tracks, hairline cracks, worn edge & dashed center markings
 * - bumpMap: mineral aggregate relief + hairline cracks
 * - roughnessMap: glossy-ish tire wear tracks vs matte coarse asphalt shoulders
 * UV.x is cumulative distance in meters; repeat.x = 1/12 tiles markings every 12 meters.
 */
function createOsmRoadPbrTextures({ bikeLane = false } = {}) {
  const W = 1024;
  const H = 512;
  const rng = mulberry32(bikeLane ? 202705 : 202701);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const actx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bctx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext('2d');

  // Neutral bright base matching clean Jakarta Street View asphalt
  actx.fillStyle = '#d3d6da';
  actx.fillRect(0, 0, W, H);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  // High roughness (matte asphalt) base
  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, W, H);

  // Optional iconic faded sage-green Jakarta bike lane (jalur sepeda) on left edge (matching Street View!)
  if (bikeLane) {
    const laneTop = 18;
    const laneH = Math.round(H * 0.2);
    actx.fillStyle = 'rgba(132, 168, 146, 0.72)';
    actx.fillRect(0, laneTop, W, laneH);
    // Subtle worn asphalt patches showing through bike lane paint
    for (let i = 0; i < 40; i++) {
      const x = rng() * W;
      const y = laneTop + rng() * laneH;
      actx.fillStyle = 'rgba(155, 160, 165, 0.22)';
      actx.beginPath();
      actx.ellipse(x, y, 25 + rng() * 60, 8 + rng() * 20, 0, 0, Math.PI * 2);
      actx.fill();
    }
  }

  // Weathered surface blotches (subtle rain/oil discoloration, wrapped seamlessly on X)
  for (let i = 0; i < 95; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const rx = 28 + rng() * 95;
    const ry = 18 + rng() * 48;
    const darker = rng() > 0.42;
    const alpha = 0.025 + rng() * 0.04;
    for (const ox of [-W, 0, W]) {
      actx.fillStyle = darker ? `rgba(25,28,34,${alpha})` : `rgba(255,255,255,${alpha * 0.65})`;
      actx.beginPath();
      actx.ellipse(x + ox, y, rx, ry, 0, 0, Math.PI * 2);
      actx.fill();

      rctx.fillStyle = darker ? `rgba(145,145,145,${alpha * 2.0})` : `rgba(245,245,245,${alpha * 1.4})`;
      rctx.beginPath();
      rctx.ellipse(x + ox, y, rx, ry, 0, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  // Subtle darker & smoother longitudinal tire-wear tracks in driving lanes
  const wheelTracks = [H * 0.34, H * 0.46, H * 0.66, H * 0.79];
  for (const ty of wheelTracks) {
    const gradA = actx.createLinearGradient(0, ty - 26, 0, ty + 26);
    gradA.addColorStop(0, 'rgba(20,24,30,0)');
    gradA.addColorStop(0.5, 'rgba(20,24,30,0.14)');
    gradA.addColorStop(1, 'rgba(20,24,30,0)');
    actx.fillStyle = gradA;
    actx.fillRect(0, ty - 26, W, 52);

    const gradR = rctx.createLinearGradient(0, ty - 24, 0, ty + 24);
    gradR.addColorStop(0, 'rgba(115,115,115,0)');
    gradR.addColorStop(0.5, 'rgba(115,115,115,0.4)');
    gradR.addColorStop(1, 'rgba(115,115,115,0)');
    rctx.fillStyle = gradR;
    rctx.fillRect(0, ty - 24, W, 48);
  }

  // Fine mineral asphalt aggregate grain (smoother & cleaner like Street View)
  for (let i = 0; i < 32000; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const sz = rng() > 0.9 ? 2 : 1;
    const v = rng();
    if (v > 0.66) {
      actx.fillStyle = 'rgba(245,248,252,0.14)';
      bctx.fillStyle = 'rgba(225,225,225,0.28)';
    } else if (v > 0.28) {
      actx.fillStyle = 'rgba(22,26,32,0.15)';
      bctx.fillStyle = 'rgba(50,50,50,0.28)';
    } else {
      actx.fillStyle = 'rgba(130,136,144,0.12)';
      bctx.fillStyle = 'rgba(155,155,155,0.18)';
    }
    actx.fillRect(x, y, sz, sz);
    bctx.fillRect(x, y, sz, sz);
  }

  // Subtle tar-sealed hairline cracks
  actx.strokeStyle = 'rgba(15,18,22,0.3)';
  bctx.strokeStyle = 'rgba(15,15,15,0.6)';
  for (let i = 0; i < 8; i++) {
    let x = rng() * W;
    let y = 30 + rng() * (H - 60);
    actx.lineWidth = 1.0 + rng() * 1.1;
    bctx.lineWidth = 1.6;
    actx.beginPath();
    bctx.beginPath();
    actx.moveTo(x, y);
    bctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 60;
      y += (rng() - 0.5) * 34;
      actx.lineTo(x, y);
      bctx.lineTo(x, y);
    }
    actx.stroke();
    bctx.stroke();
  }

  // Crisp solid white shoulder lines along outer edges
  actx.fillStyle = 'rgba(248,250,252,0.92)';
  actx.fillRect(0, 12, W, 12);
  actx.fillRect(0, H - 24, W, 12);

  if (bikeLane) {
    // Dashed white separator line along right border of green bike lane
    const sepY = 18 + Math.round(H * 0.2) - 5;
    actx.fillStyle = 'rgba(248,250,252,0.92)';
    for (let x = 24; x < W; x += 170) {
      actx.fillRect(x, sepY, 96, 10);
    }
    // Dashed white vehicle lane divider
    const laneY = Math.round(H * 0.58) - 5;
    for (let x = 60; x < W; x += 256) {
      actx.fillRect(x, laneY, 130, 10);
    }
  } else {
    // Standard dashed white centerline
    actx.fillStyle = 'rgba(248,250,252,0.88)';
    actx.fillRect(96, H / 2 - 6, 360, 12);
    actx.fillRect(608, H / 2 - 6, 310, 12);
  }

  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / 12, 1);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(albedoCanvas, true),
    bumpMap: configure(bumpCanvas, false),
    roughnessMap: configure(roughCanvas, false),
  };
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
  const arterialGeos = [];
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
    if (ribbon) {
      if (['primary', 'trunk', 'secondary'].includes(hw)) {
        arterialGeos.push(ribbon);
      } else {
        ribbonGeos.push(ribbon);
      }
    }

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

  // 1) Merge arterial roads (Jl. Letjen Suprapto, etc.) with green Jakarta bike lane PBR texture
  let roadMesh = null;
  if (arterialGeos.length > 0) {
    const mergedArterial = mergeGeometries(arterialGeos, false);
    const artTex = createOsmRoadPbrTextures({ bikeLane: true });
    const artMat = new THREE.MeshStandardMaterial({
      map: artTex.map,
      bumpMap: artTex.bumpMap,
      bumpScale: 0.12,
      roughnessMap: artTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      vertexColors: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const artMesh = new THREE.Mesh(mergedArterial, artMat);
    artMesh.name = 'osm_roads_arterial_bikelane';
    artMesh.receiveShadow = true;
    group.add(artMesh);
    arterialGeos.forEach((g) => g.dispose());
  }

  // 2) Merge remaining roads (residential, service, motorway, busway) into 1 draw call
  if (ribbonGeos.length > 0) {
    const mergedRoads = mergeGeometries(ribbonGeos, false);
    const roadTextures = createOsmRoadPbrTextures({ bikeLane: false });
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTextures.map,
      bumpMap: roadTextures.bumpMap,
      bumpScale: 0.14,
      roughnessMap: roadTextures.roughnessMap,
      roughness: 0.94,
      metalness: 0.04,
      vertexColors: true,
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

  // 3) Attach Street View-style kanstin curbs, sidewalks, green hedges & shade trees
  const streetDetails = buildSupraptoStreetDetails(roadPolylines);
  group.add(streetDetails.group);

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
