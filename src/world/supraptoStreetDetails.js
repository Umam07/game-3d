import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CAMPUS_CENTER = { x: -135, z: 398 };
const TREE_RADIUS = 560; // Populate lush shade trees along arterial roads around YARSI

/**
 * Crisp black-and-white striped Jakarta kanstin curb texture.
 * UV.x is cumulative distance in meters; 1 tile = 1.6m (80cm white + 80cm black).
 */
function createKanstinTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e6e7e9';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#25292e';
  ctx.fillRect(128, 0, 128, 64);

  // Subtle grime & weathering
  for (let i = 0; i < 650; i++) {
    const x = (i * 53) % 256;
    const y = (i * 29) % 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1 / 1.6, 1);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Concrete slab sidewalk texture (light weathered grey with dark joint seams).
 */
function createConcreteSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#b9bcc0';
  ctx.fillRect(0, 0, 256, 256);

  // Concrete slab joints
  ctx.strokeStyle = 'rgba(65,70,75,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 256);
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  // Subtle mineral noise
  for (let i = 0; i < 1600; i++) {
    const x = (i * 67) % 256;
    const y = (i * 37) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / 3.2, 1 / 1.6);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build a flat offset ribbon along one side of a polyline (side = +1 left, -1 right).
 */
function buildOffsetStrip(points, offsetCenter, stripWidth, yOffset, withHeight = 0) {
  const n = points.length;
  if (n < 2) return null;

  const half = stripWidth / 2;
  const segNorms = [];
  const cumDist = [0];

  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const len = Math.hypot(dx, dz) || 1;
    segNorms.push({ x: -dz / len, z: dx / len });
    cumDist.push(cumDist[i] + len);
  }

  const positions = new Float32Array(n * 2 * 3);
  const normals = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);

  for (let i = 0; i < n; i++) {
    let mx, mz;
    let miterScale = 1;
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
      const bl = Math.hypot(bx, bz);
      if (bl < 1e-4) {
        mx = n1.x;
        mz = n1.z;
      } else {
        mx = bx / bl;
        mz = bz / bl;
        const denom = mx * n1.x + mz * n1.z;
        miterScale = denom > 0.35 ? Math.min(1 / denom, 2.0) : 2.0;
      }
    }

    const pt = points[i];
    const dIn = (offsetCenter - half) * miterScale;
    const dOut = (offsetCenter + half) * miterScale;

    const vi = i * 2;
    positions[vi * 3] = pt.x + mx * dIn;
    positions[vi * 3 + 1] = yOffset;
    positions[vi * 3 + 2] = pt.z + mz * dIn;

    positions[(vi + 1) * 3] = pt.x + mx * dOut;
    positions[(vi + 1) * 3 + 1] = yOffset + withHeight;
    positions[(vi + 1) * 3 + 2] = pt.z + mz * dOut;

    normals[vi * 3] = 0;
    normals[vi * 3 + 1] = 1;
    normals[vi * 3 + 2] = 0;
    normals[(vi + 1) * 3] = 0;
    normals[(vi + 1) * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 2] = 0;

    uvs[vi * 2] = cumDist[i];
    uvs[vi * 2 + 1] = 0;
    uvs[(vi + 1) * 2] = cumDist[i];
    uvs[(vi + 1) * 2 + 1] = 1;
  }

  const indices = new Uint32Array((n - 1) * 6);
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    const off = i * 6;
    indices[off] = a;
    indices[off + 1] = a + 1;
    indices[off + 2] = a + 2;
    indices[off + 3] = a + 1;
    indices[off + 4] = a + 3;
    indices[off + 5] = a + 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Build Google Street View-inspired Jakarta arterial streetscape around Jl. Letjen Suprapto:
 * - Black-and-white striped kanstin curbs (1 draw call)
 * - Raised concrete sidewalks (1 draw call)
 * - Lush green median hedge strips (1 draw call)
 * - Tropical shade trees via InstancedMesh (2 draw calls: trunks + crowns)
 * Total added draw calls: ONLY 5!
 */
export function buildSupraptoStreetDetails(roadPolylines = []) {
  const group = new THREE.Group();
  group.name = 'suprapto_street_details';

  const curbGeos = [];
  const sidewalkGeos = [];
  const hedgeGeos = [];
  const treePositions = [];

  for (const poly of roadPolylines) {
    if (!['primary', 'trunk'].includes(poly.highway)) continue;
    const pts = poly.points;
    if (!pts || pts.length < 2) continue;

    const halfW = poly.width / 2;
    const baseY = 0.44;

    for (const side of [-1, 1]) {
      // Black-white kanstin curb hugging road edge
      const curb = buildOffsetStrip(pts, side * (halfW + 0.25), 0.55, baseY + 0.22);
      if (curb) curbGeos.push(curb);

      // Concrete sidewalk strip outside curb
      const sw = buildOffsetStrip(pts, side * (halfW + 1.85), 2.7, baseY + 0.18);
      if (sw) sidewalkGeos.push(sw);

      // Green median/border hedge along major corridors near campus
      const hedge = buildOffsetStrip(pts, side * (halfW + 3.6), 1.35, baseY + 0.55);
      if (hedge) hedgeGeos.push(hedge);
    }

    // Collect tropical shade tree spots along Jl. Letjen Suprapto near campus
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 6) continue;
      const nx = -dz / segLen;
      const nz = dx / segLen;

      for (let d = 8; d < segLen; d += 22) {
        acc += d;
        const t = d / segLen;
        const cx = p0.x + dx * t;
        const cz = p0.z + dz * t;
        if (Math.hypot(cx - CAMPUS_CENTER.x, cz - CAMPUS_CENTER.z) > TREE_RADIUS) continue;

        // Avoid blocking straight inside the YARSI main tower footprint
        const side = Math.floor(acc / 22) % 2 === 0 ? 1 : -1;
        const tx = cx + nx * side * (halfW + 3.3);
        const tz = cz + nz * side * (halfW + 3.3);
        if (Math.hypot(tx - -135, tz - 398) < 54) continue;

        treePositions.push({ x: tx, z: tz, s: 0.9 + ((i + Math.round(d)) % 5) * 0.14 });
      }
    }
  }

  if (curbGeos.length > 0) {
    const mergedCurbs = mergeGeometries(curbGeos, false);
    const curbMat = new THREE.MeshStandardMaterial({
      map: createKanstinTexture(),
      roughness: 0.85,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const curbMesh = new THREE.Mesh(mergedCurbs, curbMat);
    curbMesh.name = 'suprapto_kanstin_merged';
    curbMesh.receiveShadow = true;
    group.add(curbMesh);
    curbGeos.forEach((g) => g.dispose());
  }

  if (sidewalkGeos.length > 0) {
    const mergedSw = mergeGeometries(sidewalkGeos, false);
    const swMat = new THREE.MeshStandardMaterial({
      map: createConcreteSidewalkTexture(),
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const swMesh = new THREE.Mesh(mergedSw, swMat);
    swMesh.name = 'suprapto_sidewalk_merged';
    swMesh.receiveShadow = true;
    group.add(swMesh);
    sidewalkGeos.forEach((g) => g.dispose());
  }

  if (hedgeGeos.length > 0) {
    const mergedHedge = mergeGeometries(hedgeGeos, false);
    const hedgeMat = new THREE.MeshStandardMaterial({
      color: 0x3b6e2f,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const hedgeMesh = new THREE.Mesh(mergedHedge, hedgeMat);
    hedgeMesh.name = 'suprapto_hedges_merged';
    hedgeMesh.receiveShadow = true;
    group.add(hedgeMesh);
    hedgeGeos.forEach((g) => g.dispose());
  }

  // Lush Jakarta shade trees via 2 InstancedMeshes (trunks + canopies)
  if (treePositions.length > 0) {
    const count = Math.min(treePositions.length, 160);
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2f, roughness: 0.95 });
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, count);

    const crownGeo = new THREE.DodecahedronGeometry(3.4, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x3f7033, roughness: 0.88, flatShading: true });
    const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, count);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const tp = treePositions[i];
      dummy.position.set(tp.x, 2.6 * tp.s, tp.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(tp.s, tp.s, tp.s);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x, 5.8 * tp.s, tp.z);
      dummy.scale.set(tp.s * 1.35, tp.s * 0.72, tp.s * 1.25);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(i, dummy.matrix);
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    group.add(trunkMesh, crownMesh);
  }

  return { group, treeCount: Math.min(treePositions.length, 160) };
}
