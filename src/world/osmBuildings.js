import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { projectLonLat } from './osmProjection.js';
import { getYarsiWhiteWingFacadeTexture } from '../assets/buildings/yarsiTextures.js';

const DEFAULT_BUILDING_HEIGHT = 9.0;
const METERS_PER_LEVEL = 3.2;

/**
 * Parse OSM building height in meters:
 * 1) `height` tag (supports "12", "12.5 m", etc.)
 * 2) `building:levels` * 3.2m
 * 3) Default 9m
 */
function parseBuildingHeight(props) {
  if (props.height !== undefined && props.height !== null) {
    const h = parseFloat(String(props.height).replace(/[^\d.]/g, ''));
    if (Number.isFinite(h) && h > 1.5 && h < 300) return h;
  }
  if (props['building:levels'] !== undefined && props['building:levels'] !== null) {
    const lv = parseFloat(String(props['building:levels']).replace(/[^\d.]/g, ''));
    if (Number.isFinite(lv) && lv > 0 && lv < 100) return lv * METERS_PER_LEVEL;
  }
  return DEFAULT_BUILDING_HEIGHT;
}

/**
 * Pick subtle Jakarta urban tint color per building type (multiplied with facade texture via vertexColors).
 */
function pickBuildingTint(props, idx) {
  const b = String(props.building || '').toLowerCase();
  const a = String(props.amenity || '').toLowerCase();
  if (b === 'university' || b === 'college' || a === 'university' || a === 'college') {
    return '#e8d5d0'; // subtle warm cream-terracotta tint for campuses
  }
  if (b === 'hospital' || a === 'hospital') {
    return '#dbeafe'; // cool light blue-white for hospitals
  }
  if (b === 'school' || b === 'kindergarten') {
    return '#f0ebe0'; // warm ivory for schools
  }
  if (b === 'mosque' || b === 'church') {
    return '#dcfce7'; // soft sage-white for houses of worship
  }
  if (b === 'office' || b === 'commercial' || b === 'government_office') {
    return '#d8e0ea'; // crisp cool grey-blue for offices
  }
  const residentialPalette = ['#f3efe8', '#e8e5df', '#ece6da', '#e2e5ea', '#efe8df'];
  return residentialPalette[idx % residentialPalette.length];
}

function pickRoofTint(props, idx) {
  const b = String(props.building || '').toLowerCase();
  if (b === 'house' || b === 'residential' || b === 'yes') {
    const roofs = ['#9e6b58', '#8d7368', '#a17c67', '#7f8389', '#94786b'];
    return roofs[idx % roofs.length];
  }
  if (b === 'office' || b === 'commercial' || b === 'hospital' || b === 'government_office') {
    return '#7c8594';
  }
  return '#8a857e';
}

function isHandbuiltYarsiFeature(props, pts) {
  const b = String(props.building || '').toLowerCase();
  const a = String(props.amenity || '').toLowerCase();
  // Always keep Masjid Jami Yarsi and surrounding hospitals/schools as real OSM extrusions
  if (b === 'mosque' || a === 'place_of_worship') return false;

  // Replace the 4 main large university/hospital tower footprints inside the real Universitas YARSI campus box
  // (RS YARSI at -206,435 | Main Tower at -110,400 | East Wing at -61,362 | Parking at -132,449)
  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= pts.length;
  cz /= pts.length;

  const isTowerSpot =
    (Math.hypot(cx - -206.3, cz - 435.5) < 42 && b === 'university') ||
    (Math.hypot(cx - -110.4, cz - 400.4) < 34 && b === 'university') ||
    (Math.hypot(cx - -61.4, cz - 362.4) < 28 && b === 'university') ||
    (Math.hypot(cx - -132.4, cz - 448.9) < 24 && b === 'university');

  // Also clear the Kosan Mahasiswa residential lot on Jl. Cempaka Putih Tengah I
  const isKosanLot = Math.hypot(cx - -172, cz - 526) < 22;

  return isTowerSpot || isKosanLot;
}

/**
 * Signed area in XZ plane to ensure consistent outward wall normals (CCW when looking from +Y).
 */
function signedAreaXZ(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  return area * 0.5;
}

function buildRingPoints(ring) {
  const pts = [];
  for (const [lon, lat] of ring) {
    const p = projectLonLat(lon, lat);
    if (pts.length === 0) {
      pts.push(p);
    } else {
      const prev = pts[pts.length - 1];
      if ((p.x - prev.x) ** 2 + (p.z - prev.z) ** 2 > 0.04) pts.push(p);
    }
  }
  // Remove duplicate closing point if identical to start
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if ((first.x - last.x) ** 2 + (first.z - last.z) ** 2 < 0.04) pts.pop();
  }
  return pts;
}

/**
 * Fast, low-draw-call extruded walls + flat roof cap for a single polygon footprint.
 * Directly writes indexed BufferGeometry (much faster and lighter than ExtrudeGeometry for 3,900+ buildings!).
 */
function buildBuildingParts(outerPts, holesPts, height, wallHex, roofHex) {
  if (outerPts.length < 3) return null;

  // Ensure consistent winding for outward-facing side normals
  const outer = signedAreaXZ(outerPts) > 0 ? [...outerPts].reverse() : [...outerPts];
  const wallColor = new THREE.Color(wallHex);
  const roofColor = new THREE.Color(roofHex);

  // --- 1. Walls (quads around outer ring) ---
  const segCount = outer.length;
  const wPos = new Float32Array(segCount * 4 * 3);
  const wNrm = new Float32Array(segCount * 4 * 3);
  const wUv = new Float32Array(segCount * 4 * 2);
  const wCol = new Float32Array(segCount * 4 * 3);
  const wIdx = new Uint32Array(segCount * 6);

  const uvScaleX = 1 / 16; // repeat procedural facade every ~16m wide
  const uvScaleY = 1 / 32; // repeat ~11-story facade vertically every ~32m
  const baseY = -0.2;

  for (let i = 0; i < segCount; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % segCount];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    // Outward normal in XZ plane for CCW ring
    const nx = -dz / len;
    const nz = dx / len;

    const vi = i * 4;
    // 0: bottom-a, 1: bottom-b, 2: top-b, 3: top-a
    wPos.set([
      a.x, baseY, a.z,
      b.x, baseY, b.z,
      b.x, height, b.z,
      a.x, height, a.z,
    ], vi * 3);

    wNrm.set([
      nx, 0, nz,
      nx, 0, nz,
      nx, 0, nz,
      nx, 0, nz,
    ], vi * 3);

    const u1 = len * uvScaleX;
    const v1 = Math.max(0.2, height * uvScaleY);
    wUv.set([0, 0, u1, 0, u1, v1, 0, v1], vi * 2);

    wCol.set([
      wallColor.r, wallColor.g, wallColor.b,
      wallColor.r, wallColor.g, wallColor.b,
      wallColor.r, wallColor.g, wallColor.b,
      wallColor.r, wallColor.g, wallColor.b,
    ], vi * 3);

    const ii = i * 6;
    wIdx[ii] = vi;
    wIdx[ii + 1] = vi + 1;
    wIdx[ii + 2] = vi + 2;
    wIdx[ii + 3] = vi;
    wIdx[ii + 4] = vi + 2;
    wIdx[ii + 5] = vi + 3;
  }

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  wallGeo.setAttribute('normal', new THREE.BufferAttribute(wNrm, 3));
  wallGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
  wallGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3));
  wallGeo.setIndex(new THREE.BufferAttribute(wIdx, 1));

  // --- 2. Flat roof cap using THREE.ShapeUtils.triangulateShape ---
  const contour2D = outer.map((p) => new THREE.Vector2(p.x, p.z));
  const holes2D = holesPts
    .filter((h) => h.length >= 3)
    .map((h) => h.map((p) => new THREE.Vector2(p.x, p.z)));

  const faces = THREE.ShapeUtils.triangulateShape(contour2D, holes2D);
  if (faces.length === 0) {
    return { wallGeo, roofGeo: null };
  }

  const allPts = [...outer];
  for (const h of holesPts) {
    if (h.length >= 3) allPts.push(...h);
  }

  const rPos = new Float32Array(allPts.length * 3);
  const rNrm = new Float32Array(allPts.length * 3);
  const rCol = new Float32Array(allPts.length * 3);

  for (let i = 0; i < allPts.length; i++) {
    rPos[i * 3] = allPts[i].x;
    rPos[i * 3 + 1] = height;
    rPos[i * 3 + 2] = allPts[i].z;

    rNrm[i * 3] = 0;
    rNrm[i * 3 + 1] = 1;
    rNrm[i * 3 + 2] = 0;

    rCol[i * 3] = roofColor.r;
    rCol[i * 3 + 1] = roofColor.g;
    rCol[i * 3 + 2] = roofColor.b;
  }

  const rIdx = new Uint32Array(faces.length * 3);
  for (let i = 0; i < faces.length; i++) {
    // Flip winding from 2D XY -> 3D XZ so roof faces UP (+Y) and receives full sunlight
    rIdx[i * 3] = faces[i][0];
    rIdx[i * 3 + 1] = faces[i][2];
    rIdx[i * 3 + 2] = faces[i][1];
  }

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  roofGeo.setAttribute('normal', new THREE.BufferAttribute(rNrm, 3));
  roofGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
  roofGeo.setIndex(new THREE.BufferAttribute(rIdx, 1));

  return { wallGeo, roofGeo };
}

/**
 * Build ALL OpenStreetMap buildings from yarsi.geojson into:
 * - 1 merged walls mesh (reusing existing procedural canvas facade texture!)
 * - 1 merged roofs mesh
 * Total draw calls for ~3,900 buildings: ONLY 2!
 */
export function buildOsmBuildings(geoJson) {
  const group = new THREE.Group();
  group.name = 'osm_buildings_layer';

  const wallGeos = [];
  const roofGeos = [];
  let buildingCount = 0;
  let skippedYarsiCount = 0;

  for (const feature of geoJson.features || []) {
    const props = feature.properties || {};
    if (!props.building) continue;
    const geom = feature.geometry;
    if (!geom || geom.type !== 'Polygon' || !geom.coordinates?.length) continue;

    const outerPts = buildRingPoints(geom.coordinates[0]);
    if (outerPts.length < 3) continue;

    if (isHandbuiltYarsiFeature(props, outerPts)) {
      skippedYarsiCount++;
      continue;
    }

    const holesPts = geom.coordinates.slice(1).map((ring) => buildRingPoints(ring));
    const height = parseBuildingHeight(props);
    const wallHex = pickBuildingTint(props, buildingCount);
    const roofHex = pickRoofTint(props, buildingCount);

    const parts = buildBuildingParts(outerPts, holesPts, height, wallHex, roofHex);
    if (!parts) continue;

    wallGeos.push(parts.wallGeo);
    if (parts.roofGeo) roofGeos.push(parts.roofGeo);
    buildingCount++;
  }

  // Reuse existing procedural canvas facade texture from Universitas YARSI white wing
  const facadeTex = getYarsiWhiteWingFacadeTexture({ cols: 6, floors: 11, withSign: false });
  facadeTex.wrapS = THREE.RepeatWrapping;
  facadeTex.wrapT = THREE.RepeatWrapping;

  let wallsMesh = null;
  if (wallGeos.length > 0) {
    const mergedWalls = mergeGeometries(wallGeos, false);
    const wallMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    wallsMesh = new THREE.Mesh(mergedWalls, wallMat);
    wallsMesh.name = 'osm_buildings_walls_merged';
    wallsMesh.receiveShadow = true;
    wallsMesh.castShadow = false; // Keep shadow map blazing fast for 3,900+ buildings
    group.add(wallsMesh);
    wallGeos.forEach((g) => g.dispose());
  }

  let roofsMesh = null;
  if (roofGeos.length > 0) {
    const mergedRoofs = mergeGeometries(roofGeos, false);
    const roofMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    roofsMesh = new THREE.Mesh(mergedRoofs, roofMat);
    roofsMesh.name = 'osm_buildings_roofs_merged';
    roofsMesh.receiveShadow = true;
    group.add(roofsMesh);
    roofGeos.forEach((g) => g.dispose());
  }

  return {
    group,
    wallsMesh,
    roofsMesh,
    stats: {
      buildingCount,
      skippedYarsiCount,
      drawCalls: (wallsMesh ? 1 : 0) + (roofsMesh ? 1 : 0),
    },
  };
}
