import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MODEL_URL = '/models/Male.glb';
const OUTFIT_URLS = [
  '/models/npc_outfit_0.png', // Jas Almamater Hijau YARSI
  '/models/npc_outfit_1.png', // Kemeja Kampus Krem + Jeans
  '/models/npc_outfit_2.png', // Hoodie Merah Marun + Chino
  '/models/male_student_albedo.png', // Jaket Varsity Navy YARSI
];

const TARGET_HEIGHT = 1.68;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

let cachedPromise = null;

/**
 * Classify a bone name from Male.glb into one of 5 anatomical limb groups
 * so InstancedMesh NPCs can swing real sculpted arms & legs smoothly at 60 FPS!
 */
function classifyBone(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('upperarm_l') || n.includes('lowerarm_l') || n.includes('hand_l') || /_(0[1-4]|leaf)_l$/.test(n) && !n.includes('ball')) {
    return 'armL';
  }
  if (n.includes('upperarm_r') || n.includes('lowerarm_r') || n.includes('hand_r') || /_(0[1-4]|leaf)_r$/.test(n) && !n.includes('ball')) {
    return 'armR';
  }
  if (n.includes('thigh_l') || n.includes('calf_l') || n.includes('foot_l') || n.includes('ball_l') || n.includes('ball_leaf_l')) {
    return 'legL';
  }
  if (n.includes('thigh_r') || n.includes('calf_r') || n.includes('foot_r') || n.includes('ball_r') || n.includes('ball_leaf_r')) {
    return 'legR';
  }
  return 'torso';
}

/**
 * Pose Male.glb into a natural relaxed standing stance (arms down at sides, slight elbow bend),
 * bake skinned vertices into world space, and split into 5 anatomically accurate BufferGeometries
 * plus hair geometry and 4 outfit MeshStandardMaterials.
 */
export function loadHumanoidNpcAssets() {
  if (cachedPromise) return cachedPromise;

  cachedPromise = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    const outfitMaterials = OUTFIT_URLS.map((url) => {
      const tex = texLoader.load(url);
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.78,
        metalness: 0.04,
      });
    });

    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1a1817,
      roughness: 0.8,
      metalness: 0.04,
    });

    loader.load(
      MODEL_URL,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);

        // Compute uniform scale for ~1.68 m height
        const rawBox = new THREE.Box3().setFromObject(root);
        const rawH = rawBox.max.y - rawBox.min.y || 1.82;
        const scale = TARGET_HEIGHT / rawH;
        const yOffset = -rawBox.min.y * scale;

        root.scale.setScalar(scale);
        root.position.set(0, yOffset, 0);
        root.updateMatrixWorld(true);

        // Capture bind-pose bones so we can drop T-pose arms cleanly to relaxed sides
        const bones = new Map();
        const restWorldQ = new Map();
        root.traverse((o) => {
          if (o.isBone) {
            bones.set(o.name, o);
            const wq = new THREE.Quaternion();
            o.getWorldQuaternion(wq);
            restWorldQ.set(o.name, { localQ: o.quaternion.clone(), worldQ: wq });
          }
        });

        function applyWorldDelta(boneName, rx, ry, rz) {
          const b = bones.get(boneName);
          const rest = restWorldQ.get(boneName);
          if (!b || !rest) return;
          const dw = new THREE.Quaternion()
            .multiplyQuaternions(
              new THREE.Quaternion().setFromAxisAngle(AXIS_X, rx),
              new THREE.Quaternion().setFromAxisAngle(AXIS_Y, ry),
            )
            .multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_Z, rz));
          const wInv = rest.worldQ.clone().invert();
          b.quaternion.copy(rest.localQ).multiply(wInv).multiply(dw).multiply(rest.worldQ);
        }

        // Natural relaxed standing pose (arms down at sides, gentle elbow bend)
        applyWorldDelta('upperarm_l', -0.04, 0, -1.35);
        applyWorldDelta('lowerarm_l', 0, -0.22, 0);
        applyWorldDelta('upperarm_r', -0.04, 0, 1.35);
        applyWorldDelta('lowerarm_r', 0, 0.22, 0);
        root.updateMatrixWorld(true);

        // Measure exact shoulder & hip joint pivot centers in posed character space
        const pivotOf = (name, fallback) => {
          const b = bones.get(name);
          if (!b) return fallback.clone();
          const p = new THREE.Vector3();
          b.getWorldPosition(p);
          return p;
        };

        const pivots = {
          armL: pivotOf('upperarm_l', new THREE.Vector3(0.17, 1.33, -0.05)),
          armR: pivotOf('upperarm_r', new THREE.Vector3(-0.17, 1.33, -0.05)),
          legL: pivotOf('thigh_l', new THREE.Vector3(0.08, 0.9, 0)),
          legR: pivotOf('thigh_r', new THREE.Vector3(-0.08, 0.9, 0)),
        };

        // Bake skinned vertices of M_Human_Body split into 5 limb buckets
        const buckets = {
          torso: { pos: [], uv: [] },
          armL: { pos: [], uv: [] },
          armR: { pos: [], uv: [] },
          legL: { pos: [], uv: [] },
          legR: { pos: [], uv: [] },
        };
        const hairParts = [];

        const vTmp = new THREE.Vector3();

        root.traverse((obj) => {
          if (!obj.isMesh || !obj.geometry) return;
          const isBody = obj.name === 'M_Human_Body' || obj.material?.name === 'MI_Human_Male';
          const isHair = obj.name.toLowerCase().includes('hair') || obj.name.toLowerCase().includes('eyebrow');

          if (!isBody && !isHair) return;

          if (obj.isSkinnedMesh && obj.skeleton) {
            obj.skeleton.update();
          }

          const geo = obj.geometry;
          const posAttr = geo.attributes.position;
          const uvAttr = geo.attributes.uv;
          const skinIdxAttr = geo.attributes.skinIndex;
          const skinWgtAttr = geo.attributes.skinWeight;
          const idx = geo.index;

          // Pre-bake posed world vertex positions
          const bakedPos = new Float32Array(posAttr.count * 3);
          const dominantPart = new Array(posAttr.count);
          const skinBones = obj.isSkinnedMesh && obj.skeleton ? obj.skeleton.bones : null;

          for (let i = 0; i < posAttr.count; i++) {
            vTmp.fromBufferAttribute(posAttr, i);
            if (obj.isSkinnedMesh && typeof obj.applyBoneTransform === 'function') {
              obj.applyBoneTransform(i, vTmp);
            }
            vTmp.applyMatrix4(obj.matrixWorld);
            bakedPos[i * 3] = vTmp.x;
            bakedPos[i * 3 + 1] = vTmp.y;
            bakedPos[i * 3 + 2] = vTmp.z;

            if (isBody && skinBones && skinIdxAttr && skinWgtAttr) {
              let bestW = -1;
              let bestJ = 0;
              for (let k = 0; k < 4; k++) {
                const w = skinWgtAttr.getComponent(i, k);
                if (w > bestW) {
                  bestW = w;
                  bestJ = skinIdxAttr.getComponent(i, k);
                }
              }
              dominantPart[i] = classifyBone(skinBones[bestJ]?.name);
            } else {
              dominantPart[i] = 'torso';
            }
          }

          if (isHair) {
            const hPos = [];
            const triCount = idx ? idx.count : posAttr.count;
            for (let t = 0; t < triCount; t++) {
              const vi = idx ? idx.getX(t) : t;
              hPos.push(bakedPos[vi * 3], bakedPos[vi * 3 + 1], bakedPos[vi * 3 + 2]);
            }
            const hg = new THREE.BufferGeometry();
            hg.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3));
            hg.computeVertexNormals();
            hairParts.push(hg);
            return;
          }

          // Distribute triangles of body mesh into torso / armL / armR / legL / legR
          const triCount = idx ? idx.count : posAttr.count;
          for (let t = 0; t < triCount; t += 3) {
            const i0 = idx ? idx.getX(t) : t;
            const i1 = idx ? idx.getX(t + 1) : t + 1;
            const i2 = idx ? idx.getX(t + 2) : t + 2;

            // Choose limb bucket if majority of vertices belong to that limb
            const p0 = dominantPart[i0];
            const p1 = dominantPart[i1];
            const p2 = dominantPart[i2];
            const target = p0 === p1 ? p0 : p1 === p2 ? p1 : p0 === p2 ? p0 : p0;
            const b = buckets[target];
            const piv = pivots[target]; // undefined for torso

            for (const vi of [i0, i1, i2]) {
              const px = bakedPos[vi * 3] - (piv ? piv.x : 0);
              const py = bakedPos[vi * 3 + 1] - (piv ? piv.y : 0);
              const pz = bakedPos[vi * 3 + 2] - (piv ? piv.z : 0);
              b.pos.push(px, py, pz);
              if (uvAttr) {
                b.uv.push(uvAttr.getX(vi), uvAttr.getY(vi));
              } else {
                b.uv.push(0, 0);
              }
            }
          }
        });

        function buildGeo(bucket) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
          g.computeVertexNormals();
          return g;
        }

        const geos = {
          torso: buildGeo(buckets.torso),
          armL: buildGeo(buckets.armL),
          armR: buildGeo(buckets.armR),
          legL: buildGeo(buckets.legL),
          legR: buildGeo(buckets.legR),
          hair: hairParts.length > 0 ? mergeGeometries(hairParts, false) : null,
        };
        hairParts.forEach((p) => p.dispose());

        resolve({
          geos,
          pivots,
          outfitMaterials,
          hairMat,
        });
      },
      undefined,
      (err) => {
        console.error('[humanoidNpcPool] Failed to load Male.glb for NPCs:', err);
        reject(err);
      },
    );
  });

  return cachedPromise;
}

/**
 * Helper to create a single anatomically realistic standing/walking humanoid NPC Group
 * (e.g. for Halte YARSI passengers or PKL vendors) using the shared Male.glb geometries!
 */
export function createSingleHumanoidNpc(assets, outfitIndex = 0) {
  const { geos, pivots, outfitMaterials, hairMat } = assets;
  const mat = outfitMaterials[outfitIndex % outfitMaterials.length];
  const npc = new THREE.Group();

  const torso = new THREE.Mesh(geos.torso, mat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  npc.add(torso);

  if (geos.hair) {
    const hair = new THREE.Mesh(geos.hair, hairMat);
    hair.castShadow = true;
    npc.add(hair);
  }

  const addLimb = (geo, piv, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.position.copy(piv);
    m.castShadow = true;
    m.receiveShadow = true;
    npc.add(m);
    return m;
  };

  npc.userData.armL = addLimb(geos.armL, pivots.armL, 'armL');
  npc.userData.armR = addLimb(geos.armR, pivots.armR, 'armR');
  npc.userData.legL = addLimb(geos.legL, pivots.legL, 'legL');
  npc.userData.legR = addLimb(geos.legR, pivots.legR, 'legR');

  return npc;
}
