import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const TARGET_HEIGHT = 1.7;
const MODEL_URL = '/models/Male.glb';
const STUDENT_ALBEDO_URL = '/models/male_student_albedo.png';

// Shared axis vectors for world-delta -> bone-local quaternion conversion
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

/**
 * Create a detailed student backpack (ransel) to attach to the upper-back spine bone.
 * Positioned in spine_02 local space (+X left, +Y up, +Z forward, -Z back).
 */
function createStudentBackpack() {
  const bag = new THREE.Group();
  bag.name = 'prop_student_backpack';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.84,
    metalness: 0.04,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x15803d, // YARSI emerald accent
    roughness: 0.72,
    metalness: 0.05,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.02,
  });
  const zipMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.75,
  });
  const bottleMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.25,
    metalness: 0.15,
  });

  // Main contoured compartment (flush against jacket back)
  const mainGeo = new THREE.BoxGeometry(0.31, 0.42, 0.15);
  const main = new THREE.Mesh(mainGeo, bodyMat);
  main.position.set(0, 0.05, -0.185);
  main.castShadow = true;
  main.receiveShadow = true;
  bag.add(main);

  // Rounded top dome of backpack
  const topDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.31, 12),
    bodyMat,
  );
  topDome.rotation.z = Math.PI / 2;
  topDome.position.set(0, 0.255, -0.185);
  topDome.castShadow = true;
  topDome.receiveShadow = true;
  bag.add(topDome);

  // Front pocket with horizontal YARSI accent stripe
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, 0.055), bodyMat);
  pocket.position.set(0, -0.02, -0.275);
  pocket.castShadow = true;
  pocket.receiveShadow = true;
  bag.add(pocket);

  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.036, 0.058), accentMat);
  accent.position.set(0, 0.05, -0.277);
  accent.castShadow = true;
  bag.add(accent);

  // Zipper metallic strip
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.01), zipMat);
  zip.position.set(0, 0.072, -0.304);
  bag.add(zip);

  // Top carry loop
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.04, 0.01, 8, 14, Math.PI),
    strapMat,
  );
  handle.position.set(0, 0.325, -0.18);
  bag.add(handle);

  // Side water bottle tucked in right mesh pocket
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.17, 10), bottleMat);
  bottle.position.set(-0.178, -0.03, -0.185);
  bottle.castShadow = true;
  bag.add(bottle);

  // Contoured padded shoulder straps hugging over both shoulders
  for (const s of [-1, 1]) {
    // Upper shoulder arch
    const over = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.21), strapMat);
    over.position.set(s * 0.125, 0.275, -0.045);
    over.rotation.x = 0.24;
    over.castShadow = true;
    bag.add(over);

    // Front chest strap strip
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.28, 0.022), strapMat);
    front.position.set(s * 0.122, 0.12, 0.088);
    front.rotation.x = -0.1;
    front.castShadow = true;
    bag.add(front);
  }

  return bag;
}

/**
 * Create a glossy Indonesian half-face motorbike helmet attached to the Head bone.
 * Hidden while walking/sprinting, shown ONLY when riding the motorbike.
 */
function createMotorHelmet() {
  const helmet = new THREE.Group();
  helmet.name = 'prop_motor_helmet';

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.22,
    metalness: 0.35,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a, // Sporty emerald center racing stripe
    roughness: 0.25,
    metalness: 0.2,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.65,
    transparent: true,
    opacity: 0.86,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.8,
    metalness: 0.05,
  });

  // Main dome shell covering cranium & ears cleanly
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.146, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
    shellMat,
  );
  dome.scale.set(0.97, 1.04, 1.12);
  dome.position.set(0, 0.112, 0.008);
  dome.castShadow = true;
  dome.receiveShadow = true;
  helmet.add(dome);

  // Lower rear neck guard & cheek shells
  const backGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.138, 0.134, 0.105, 18, 1, true, Math.PI * 0.32, Math.PI * 1.36),
    shellMat,
  );
  backGuard.position.set(0, 0.048, 0.002);
  backGuard.scale.set(0.97, 1, 1.1);
  backGuard.castShadow = true;
  helmet.add(backGuard);

  // Center racing stripe along top crest
  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.148, 0.011, 8, 22, Math.PI * 0.85),
    stripeMat,
  );
  stripe.rotation.y = Math.PI / 2;
  stripe.rotation.z = Math.PI * 0.08;
  stripe.position.set(0, 0.112, 0.008);
  stripe.scale.set(1.12, 1.04, 1);
  helmet.add(stripe);

  // Curved smoked visor over eyes
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.149, 0.145, 0.088, 20, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
    visorMat,
  );
  visor.position.set(0, 0.085, 0.022);
  visor.scale.set(0.98, 1, 1.08);
  helmet.add(visor);

  // Rubber brow & lower edge trim
  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(0.138, 0.009, 8, 24),
    rimMat,
  );
  trim.rotation.x = Math.PI / 2;
  trim.position.set(0, 0.025, 0.004);
  trim.scale.set(0.97, 1.1, 1);
  helmet.add(trim);

  helmet.visible = false;
  return helmet;
}

/**
 * Helper to build exact bone-local quaternions from intuitive world-space delta rotations
 * (character facing +Z, +Y up, +X left).
 *
 * Given bind-pose local quaternion q0 and bind-pose world quaternion W0:
 *   q_local = q0 * W0^-1 * deltaWorld * W0
 * This guarantees exact anatomical axis alignment with zero bone-roll guesswork.
 */
function createBoneTrackBuilder(bones, restPose) {
  const tmpQ = new THREE.Quaternion();
  const tmpWInv = new THREE.Quaternion();
  const tmpRx = new THREE.Quaternion();
  const tmpRy = new THREE.Quaternion();
  const tmpRz = new THREE.Quaternion();

  /**
   * Compose world-space delta rotation.
   * Order: apply Z first (e.g. drop T-pose arm to side), then Y (yaw/elbow hinge), then X (pitch forward/back).
   */
  function localQuat(boneName, rx = 0, ry = 0, rz = 0) {
    const rest = restPose.get(boneName);
    if (!rest) return [0, 0, 0, 1];
    tmpRz.setFromAxisAngle(AXIS_Z, rz);
    tmpRy.setFromAxisAngle(AXIS_Y, ry);
    tmpRx.setFromAxisAngle(AXIS_X, rx);

    // deltaWorld = Rx * Ry * Rz
    const deltaWorld = new THREE.Quaternion()
      .multiplyQuaternions(tmpRx, tmpRy)
      .multiply(tmpRz);

    tmpWInv.copy(rest.worldQuat).invert();
    tmpQ.copy(rest.localQuat).multiply(tmpWInv).multiply(deltaWorld).multiply(rest.worldQuat);
    return [tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w];
  }

  /**
   * Build a QuaternionKeyframeTrack for a bone from an array of [rx, ry, rz] keyframes.
   */
  function quatTrack(boneName, times, poses) {
    if (!bones.has(boneName)) return null;
    const values = [];
    for (const [rx, ry, rz] of poses) {
      values.push(...localQuat(boneName, rx, ry, rz));
    }
    return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
  }

  /**
   * Build a VectorKeyframeTrack for pelvis vertical bounce (world +Y maps to root-local +Z).
   */
  function pelvisOffsetTrack(times, offsets) {
    const rest = restPose.get('pelvis');
    if (!rest) return null;
    const p = rest.localPos;
    const values = [];
    for (const [dx, dy, dz] of offsets) {
      // In root's local frame: localX = worldX, localY = -worldZ, localZ = worldY
      values.push(p.x + dx, p.y - dz, p.z + dy);
    }
    return new THREE.VectorKeyframeTrack('pelvis.position', times, values);
  }

  return { quatTrack, pelvisOffsetTrack };
}

/**
 * Build procedural AnimationClips targeting Male.glb's exact skeleton for THREE.AnimationMixer:
 * - idle: relaxed standing breath & subtle posture shift
 * - walk: balanced 2-step campus walking gait
 * - run: athletic forward-leaning sprint cycle
 * - sit: natural seated motorbike riding posture
 */
function buildStudentAnimationClips(bones, restPose) {
  const { quatTrack, pelvisOffsetTrack } = createBoneTrackBuilder(bones, restPose);
  const clean = (tracks) => tracks.filter(Boolean);

  // Arm drop angle from T-pose (0 = straight out sideways, 1.35 rad ≈ 77° down to sides)
  const ARM_DROP_IDLE = 1.36;
  const ARM_DROP_WALK = 1.34;
  const ARM_DROP_RUN = 1.28;

  // === 1. IDLE CLIP (2.8 s smooth breathing loop) ===
  const tIdle = [0, 0.7, 1.4, 2.1, 2.8];
  const idleClip = new THREE.AnimationClip(
    'idle',
    2.8,
    clean([
      pelvisOffsetTrack(tIdle, [
        [0, 0, 0],
        [0, 0.006, 0],
        [0, 0.01, 0],
        [0, 0.005, 0],
        [0, 0, 0],
      ]),
      quatTrack('pelvis', tIdle, [
        [0, 0.02, 0.01],
        [0, 0.0, 0],
        [0, -0.02, -0.01],
        [0, 0.0, 0],
        [0, 0.02, 0.01],
      ]),
      quatTrack('spine_01', tIdle, [
        [0.02, 0, 0],
        [0.01, 0, 0],
        [-0.005, 0, 0],
        [0.01, 0, 0],
        [0.02, 0, 0],
      ]),
      quatTrack('spine_02', tIdle, [
        [0.015, 0, 0],
        [-0.008, 0, 0],
        [-0.022, 0, 0],
        [-0.008, 0, 0],
        [0.015, 0, 0],
      ]),
      quatTrack('spine_03', tIdle, [
        [0.01, 0, 0],
        [-0.01, 0, 0],
        [-0.02, 0, 0],
        [-0.01, 0, 0],
        [0.01, 0, 0],
      ]),
      quatTrack('Head', tIdle, [
        [0.02, 0.03, 0],
        [0.0, 0.0, 0],
        [-0.01, -0.04, 0],
        [0.01, -0.01, 0],
        [0.02, 0.03, 0],
      ]),
      quatTrack('upperarm_l', tIdle, [
        [-0.05, 0, -ARM_DROP_IDLE],
        [-0.03, 0, -(ARM_DROP_IDLE - 0.025)],
        [-0.02, 0, -(ARM_DROP_IDLE - 0.035)],
        [-0.04, 0, -(ARM_DROP_IDLE - 0.015)],
        [-0.05, 0, -ARM_DROP_IDLE],
      ]),
      quatTrack('upperarm_r', tIdle, [
        [-0.05, 0, ARM_DROP_IDLE],
        [-0.03, 0, ARM_DROP_IDLE - 0.025],
        [-0.02, 0, ARM_DROP_IDLE - 0.035],
        [-0.04, 0, ARM_DROP_IDLE - 0.015],
        [-0.05, 0, ARM_DROP_IDLE],
      ]),
      quatTrack('lowerarm_l', tIdle, [
        [0, -0.22, 0],
        [0, -0.25, 0],
        [0, -0.26, 0],
        [0, -0.23, 0],
        [0, -0.22, 0],
      ]),
      quatTrack('lowerarm_r', tIdle, [
        [0, 0.22, 0],
        [0, 0.25, 0],
        [0, 0.26, 0],
        [0, 0.23, 0],
        [0, 0.22, 0],
      ]),
      quatTrack('thigh_l', tIdle, [
        [-0.03, 0, 0.035],
        [-0.03, 0, 0.035],
        [-0.03, 0, 0.035],
        [-0.03, 0, 0.035],
        [-0.03, 0, 0.035],
      ]),
      quatTrack('thigh_r', tIdle, [
        [-0.03, 0, -0.035],
        [-0.03, 0, -0.035],
        [-0.03, 0, -0.035],
        [-0.03, 0, -0.035],
        [-0.03, 0, -0.035],
      ]),
      quatTrack('calf_l', tIdle, [
        [0.05, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 0],
      ]),
      quatTrack('calf_r', tIdle, [
        [0.05, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 0],
        [0.05, 0, 0],
      ]),
    ]),
  );

  // === 2. WALK CLIP (1.0 s = 2 full steps, 9 keyframes) ===
  const tWalk = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1.0];
  // Keyframe gait angles (R-contact -> R-down -> R-pass -> R-high -> L-contact -> L-down -> L-pass -> L-high -> R-contact)
  const walkThighR = [-0.46, -0.22, 0.04, 0.32, 0.36, 0.08, -0.34, -0.52, -0.46];
  const walkCalfR = [0.08, 0.22, 0.1, 0.12, 0.38, 0.92, 0.72, 0.18, 0.08];
  const walkFootR = [-0.14, 0.04, 0.02, 0.12, 0.24, 0.08, -0.06, -0.18, -0.14];

  const walkThighL = [0.36, 0.08, -0.34, -0.52, -0.46, -0.22, 0.04, 0.32, 0.36];
  const walkCalfL = [0.38, 0.92, 0.72, 0.18, 0.08, 0.22, 0.1, 0.12, 0.38];
  const walkFootL = [0.24, 0.08, -0.06, -0.18, -0.14, 0.04, 0.02, 0.12, 0.24];

  // Arms swing opposite to legs: when R leg forward (t=0), L arm forward (-pitch) & R arm back (+pitch)
  const walkArmL = [-0.36, -0.22, 0.0, 0.22, 0.34, 0.2, 0.0, -0.22, -0.36];
  const walkArmR = [0.34, 0.2, 0.0, -0.22, -0.36, -0.22, 0.0, 0.22, 0.34];
  const walkElbowL = [0.5, 0.38, 0.26, 0.2, 0.18, 0.22, 0.3, 0.44, 0.5];
  const walkElbowR = [0.18, 0.22, 0.3, 0.44, 0.5, 0.38, 0.26, 0.2, 0.18];

  const walkClip = new THREE.AnimationClip(
    'walk',
    1.0,
    clean([
      pelvisOffsetTrack(tWalk, [
        [0, -0.028, 0],
        [0, -0.036, 0],
        [0, 0.014, 0],
        [0, 0.008, 0],
        [0, -0.028, 0],
        [0, -0.036, 0],
        [0, 0.014, 0],
        [0, 0.008, 0],
        [0, -0.028, 0],
      ]),
      quatTrack('pelvis', tWalk, [
        [0.03, 0.08, -0.02],
        [0.04, 0.04, -0.03],
        [0.02, 0.0, 0.0],
        [0.03, -0.05, 0.02],
        [0.03, -0.08, 0.02],
        [0.04, -0.04, 0.03],
        [0.02, 0.0, 0.0],
        [0.03, 0.05, -0.02],
        [0.03, 0.08, -0.02],
      ]),
      quatTrack(
        'spine_01',
        tWalk,
        tWalk.map((_, i) => [0.04, -Math.cos((i / 8) * Math.PI * 2) * 0.05, 0]),
      ),
      quatTrack(
        'spine_02',
        tWalk,
        tWalk.map((_, i) => [0.03, -Math.cos((i / 8) * Math.PI * 2) * 0.07, 0]),
      ),
      quatTrack(
        'Head',
        tWalk,
        tWalk.map(() => [-0.04, 0, 0]),
      ),
      quatTrack(
        'thigh_r',
        tWalk,
        walkThighR.map((x) => [x, 0, -0.02]),
      ),
      quatTrack(
        'calf_r',
        tWalk,
        walkCalfR.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'foot_r',
        tWalk,
        walkFootR.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'thigh_l',
        tWalk,
        walkThighL.map((x) => [x, 0, 0.02]),
      ),
      quatTrack(
        'calf_l',
        tWalk,
        walkCalfL.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'foot_l',
        tWalk,
        walkFootL.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'upperarm_l',
        tWalk,
        walkArmL.map((x) => [x, 0, -ARM_DROP_WALK]),
      ),
      quatTrack(
        'lowerarm_l',
        tWalk,
        walkElbowL.map((b) => [0, -b, 0]),
      ),
      quatTrack(
        'upperarm_r',
        tWalk,
        walkArmR.map((x) => [x, 0, ARM_DROP_WALK]),
      ),
      quatTrack(
        'lowerarm_r',
        tWalk,
        walkElbowR.map((b) => [0, b, 0]),
      ),
    ]),
  );

  // === 3. RUN CLIP (0.72 s = 2 full sprint strides, 9 keyframes) ===
  const tRun = [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63, 0.72];
  const runThighR = [-0.72, -0.25, 0.28, 0.62, 0.52, -0.15, -0.88, -0.92, -0.72];
  const runCalfR = [0.22, 0.48, 0.28, 0.65, 1.38, 1.48, 0.92, 0.34, 0.22];
  const runFootR = [-0.18, 0.06, 0.24, 0.36, 0.22, -0.05, -0.14, -0.22, -0.18];

  const runThighL = [0.52, -0.15, -0.88, -0.92, -0.72, -0.25, 0.28, 0.62, 0.52];
  const runCalfL = [1.38, 1.48, 0.92, 0.34, 0.22, 0.48, 0.28, 0.65, 1.38];
  const runFootL = [0.22, -0.05, -0.14, -0.22, -0.18, 0.06, 0.24, 0.36, 0.22];

  const runArmL = [-0.82, -0.35, 0.25, 0.68, 0.78, 0.3, -0.3, -0.74, -0.82];
  const runArmR = [0.78, 0.3, -0.3, -0.74, -0.82, -0.35, 0.25, 0.68, 0.78];
  const runElbowL = [1.45, 1.32, 1.15, 1.05, 1.12, 1.25, 1.38, 1.48, 1.45];
  const runElbowR = [1.12, 1.25, 1.38, 1.48, 1.45, 1.32, 1.15, 1.05, 1.12];

  const runClip = new THREE.AnimationClip(
    'run',
    0.72,
    clean([
      pelvisOffsetTrack(tRun, [
        [0, -0.055, 0],
        [0, -0.075, 0],
        [0, 0.02, 0],
        [0, 0.055, 0],
        [0, -0.055, 0],
        [0, -0.075, 0],
        [0, 0.02, 0],
        [0, 0.055, 0],
        [0, -0.055, 0],
      ]),
      quatTrack('pelvis', tRun, [
        [0.1, 0.14, -0.03],
        [0.11, 0.06, -0.04],
        [0.09, -0.02, 0.0],
        [0.1, -0.1, 0.03],
        [0.1, -0.14, 0.03],
        [0.11, -0.06, 0.04],
        [0.09, 0.02, 0.0],
        [0.1, 0.1, -0.03],
        [0.1, 0.14, -0.03],
      ]),
      quatTrack(
        'spine_01',
        tRun,
        tRun.map((_, i) => [0.09, -Math.cos((i / 8) * Math.PI * 2) * 0.09, 0]),
      ),
      quatTrack(
        'spine_02',
        tRun,
        tRun.map((_, i) => [0.08, -Math.cos((i / 8) * Math.PI * 2) * 0.12, 0]),
      ),
      quatTrack(
        'neck_01',
        tRun,
        tRun.map(() => [-0.1, 0, 0]),
      ),
      quatTrack(
        'Head',
        tRun,
        tRun.map(() => [-0.1, 0, 0]),
      ),
      quatTrack(
        'thigh_r',
        tRun,
        runThighR.map((x) => [x, 0, -0.025]),
      ),
      quatTrack(
        'calf_r',
        tRun,
        runCalfR.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'foot_r',
        tRun,
        runFootR.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'thigh_l',
        tRun,
        runThighL.map((x) => [x, 0, 0.025]),
      ),
      quatTrack(
        'calf_l',
        tRun,
        runCalfL.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'foot_l',
        tRun,
        runFootL.map((x) => [x, 0, 0]),
      ),
      quatTrack(
        'upperarm_l',
        tRun,
        runArmL.map((x) => [x, 0, -ARM_DROP_RUN]),
      ),
      quatTrack(
        'lowerarm_l',
        tRun,
        runElbowL.map((b) => [0, -b, 0]),
      ),
      quatTrack(
        'upperarm_r',
        tRun,
        runArmR.map((x) => [x, 0, ARM_DROP_RUN]),
      ),
      quatTrack(
        'lowerarm_r',
        tRun,
        runElbowR.map((b) => [0, b, 0]),
      ),
    ]),
  );

  // === 4. SIT / RIDE CLIP (2.0 s subtle engine-idle loop; refined by 2-bone IK in Stage 2) ===
  const tSit = [0, 0.5, 1.0, 1.5, 2.0];
  const sitClip = new THREE.AnimationClip(
    'sit',
    2.0,
    clean([
      pelvisOffsetTrack(tSit, [
        [0, 0, 0],
        [0, 0.004, 0],
        [0, 0, 0],
        [0, 0.004, 0],
        [0, 0, 0],
      ]),
      quatTrack(
        'pelvis',
        tSit,
        tSit.map(() => [0.08, 0, 0]),
      ),
      quatTrack(
        'spine_01',
        tSit,
        tSit.map(() => [0.11, 0, 0]),
      ),
      quatTrack('spine_02', tSit, [
        [0.12, 0, 0],
        [0.105, 0, 0],
        [0.12, 0, 0],
        [0.105, 0, 0],
        [0.12, 0, 0],
      ]),
      quatTrack(
        'spine_03',
        tSit,
        tSit.map(() => [0.09, 0, 0]),
      ),
      quatTrack(
        'neck_01',
        tSit,
        tSit.map(() => [-0.14, 0, 0]),
      ),
      quatTrack(
        'Head',
        tSit,
        tSit.map(() => [-0.16, 0, 0]),
      ),
      // Thighs angled forward & slightly outward to straddle the scooter
      quatTrack(
        'thigh_l',
        tSit,
        tSit.map(() => [-1.18, 0.16, 0.16]),
      ),
      quatTrack(
        'thigh_r',
        tSit,
        tSit.map(() => [-1.18, -0.16, -0.16]),
      ),
      // Knees bent down toward scooter deck
      quatTrack(
        'calf_l',
        tSit,
        tSit.map(() => [1.32, 0, 0]),
      ),
      quatTrack(
        'calf_r',
        tSit,
        tSit.map(() => [1.32, 0, 0]),
      ),
      quatTrack(
        'foot_l',
        tSit,
        tSit.map(() => [-0.16, 0, 0]),
      ),
      quatTrack(
        'foot_r',
        tSit,
        tSit.map(() => [-0.16, 0, 0]),
      ),
      // Arms reaching naturally forward toward handlebars
      quatTrack(
        'upperarm_l',
        tSit,
        tSit.map(() => [-0.88, -0.14, -1.16]),
      ),
      quatTrack(
        'lowerarm_l',
        tSit,
        tSit.map(() => [0, -0.45, 0]),
      ),
      quatTrack(
        'upperarm_r',
        tSit,
        tSit.map(() => [-0.88, 0.14, 1.16]),
      ),
      quatTrack(
        'lowerarm_r',
        tSit,
        tSit.map(() => [0, 0.45, 0]),
      ),
    ]),
  );

  return { idle: idleClip, walk: walkClip, run: runClip, sit: sitClip };
}

/**
 * Create the rigged humanoid GLB student player character.
 * Loads /models/Male.glb via GLTFLoader, applies student outfit texture & MeshStandardMaterial,
 * attaches backpack to back bone & helmet to head bone, and drives animations with THREE.AnimationMixer.
 */
export function createPlayerCharacter() {
  const root = new THREE.Group();
  root.name = 'player_glb_character';

  const bones = new Map();
  const restPose = new Map();
  let mixer = null;
  let actions = {};
  let currentAnim = null;
  let modelRoot = null;
  let backpack = null;
  let helmet = null;
  let hairMesh = null;
  let isLoaded = false;
  let helmetWanted = false;
  let desiredAnim = 'idle';
  let scaleFactor = 0.934;

  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();

  // Preload student clothing UV texture (flipY = false for glTF UV convention)
  const studentAlbedo = texLoader.load(STUDENT_ALBEDO_URL);
  studentAlbedo.flipY = false;
  studentAlbedo.colorSpace = THREE.SRGBColorSpace;
  studentAlbedo.anisotropy = 8;

  loader.load(
    MODEL_URL,
    (gltf) => {
      modelRoot = gltf.scene;
      modelRoot.name = 'male_glb_scene';

      // Measure raw height and scale uniformly to ~1.70 m with soles grounded at y = 0
      modelRoot.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(modelRoot);
      const rawHeight = rawBox.max.y - rawBox.min.y;
      if (rawHeight > 0.1) {
        scaleFactor = TARGET_HEIGHT / rawHeight;
      }
      modelRoot.scale.setScalar(scaleFactor);
      modelRoot.position.y = -rawBox.min.y * scaleFactor;

      // Upgrade materials to MeshStandardMaterial, apply student outfit, enable shadows
      modelRoot.traverse((obj) => {
        if (obj.isBone) {
          bones.set(obj.name, obj);
        }
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;

          if (obj.name.toLowerCase().includes('hair')) {
            hairMesh = obj;
          }

          const oldMat = obj.material;
          if (oldMat) {
            const matName = oldMat.name || '';
            const isBody = matName === 'MI_Human_Male' || obj.name === 'M_Human_Body';
            const isEyes = matName === 'MI_Eyes' || obj.name === 'M_Eyes';
            const isHair = matName === 'MI_Hair_1' || obj.name.toLowerCase().includes('hair');

            const stdMat = oldMat.isMeshStandardMaterial
              ? oldMat
              : new THREE.MeshStandardMaterial({
                  map: oldMat.map || null,
                  normalMap: oldMat.normalMap || null,
                });

            if (isBody) {
              stdMat.map = studentAlbedo;
              stdMat.roughness = 0.78;
              stdMat.metalness = 0.04;
              // Keep subtle normal relief without exaggerating bare anatomy under jacket/jeans
              if (stdMat.normalScale) stdMat.normalScale.set(0.35, 0.35);
            } else if (isHair) {
              stdMat.color = new THREE.Color(0x1b1918); // Natural dark Indonesian hair
              stdMat.roughness = 0.78;
              stdMat.metalness = 0.05;
            } else if (isEyes) {
              stdMat.roughness = 0.14;
              stdMat.metalness = 0.05;
            }
            stdMat.needsUpdate = true;
            obj.material = stdMat;
          }
        }
      });

      root.add(modelRoot);

      // Capture exact bind-pose world & local transforms BEFORE attaching animations
      root.updateMatrixWorld(true);
      const rootWorldInv = new THREE.Quaternion();
      root.getWorldQuaternion(rootWorldInv).invert();

      for (const [name, bone] of bones) {
        const wq = new THREE.Quaternion();
        bone.getWorldQuaternion(wq);
        // Make worldQuat relative to character root (so clips don't depend on initial heading)
        wq.premultiply(rootWorldInv);
        restPose.set(name, {
          localPos: bone.position.clone(),
          localQuat: bone.quaternion.clone(),
          worldQuat: wq,
        });
      }

      // Attach student backpack to upper-back spine bone
      const backBone = bones.get('spine_02') || bones.get('spine_03') || bones.get('spine_01');
      if (backBone) {
        backpack = createStudentBackpack();
        backBone.add(backpack);
      }

      // Attach motorbike helmet to Head bone (visible ONLY while mounted!)
      const headBone = bones.get('Head') || bones.get('head');
      if (headBone) {
        helmet = createMotorHelmet();
        helmet.visible = helmetWanted;
        headBone.add(helmet);
        if (hairMesh) hairMesh.visible = !helmetWanted;
      }

      // Initialize THREE.AnimationMixer with all 4 clips (idle, walk, run, sit)
      mixer = new THREE.AnimationMixer(modelRoot);
      const clips = buildStudentAnimationClips(bones, restPose);
      actions = {
        idle: mixer.clipAction(clips.idle),
        walk: mixer.clipAction(clips.walk),
        run: mixer.clipAction(clips.run),
        sit: mixer.clipAction(clips.sit),
      };

      Object.values(actions).forEach((act) => {
        act.setLoop(THREE.LoopRepeat, Infinity);
      });

      // Start on desired animation immediately
      currentAnim = desiredAnim;
      if (actions[currentAnim]) {
        actions[currentAnim].reset().play();
      }

      isLoaded = true;
    },
    undefined,
    (err) => {
      console.error('[PlayerCharacter] Failed to load /models/Male.glb:', err);
    },
  );

  function setHelmetVisible(visible) {
    helmetWanted = Boolean(visible);
    if (helmet) helmet.visible = helmetWanted;
    if (hairMesh) hairMesh.visible = !helmetWanted;
  }

  /**
   * Smoothly cross-fade between 'idle', 'walk', 'run', and 'sit',
   * scaling gait speed to ground speed so feet never slide.
   */
  function setLocomotion({ mode, speed = 0 }) {
    desiredAnim = mode;
    if (!isLoaded || !actions[mode]) return;

    if (mode !== currentAnim) {
      const prev = actions[currentAnim];
      const next = actions[mode];
      const fadeDur = mode === 'sit' || currentAnim === 'sit' ? 0.2 : 0.22;

      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();

      if (prev && prev !== next) {
        prev.crossFadeTo(next, fadeDur, true);
      }
      currentAnim = mode;
    }

    // Sync animation playback speed with actual ground speed so steps don't slide
    if (mode === 'walk') {
      // 1 walk clip cycle (1.0s) covers ~1.52 m (2 steps)
      actions.walk.timeScale = THREE.MathUtils.clamp(speed / 1.52, 0.55, 2.3);
    } else if (mode === 'run') {
      // 1 run clip cycle (0.72s) covers ~2.55 m (2 sprint strides)
      actions.run.timeScale = THREE.MathUtils.clamp((speed / 2.55) * 0.72, 0.75, 2.4);
    } else if (actions[mode]) {
      actions[mode].timeScale = 1.0;
    }
  }

  function update(dt) {
    if (mixer) {
      mixer.update(dt);
    }
  }

  // === TWO-BONE ANALYTIC IK SOLVER (Zero per-frame allocations) ===
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _pC = new THREE.Vector3();
  const _dVec = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _poleDir = new THREE.Vector3();
  const _bendAxis = new THREE.Vector3();
  const _pBNew = new THREE.Vector3();
  const _vCur = new THREE.Vector3();
  const _vDes = new THREE.Vector3();
  const _qDelta = new THREE.Quaternion();
  const _qWorld = new THREE.Quaternion();
  const _qParentInv = new THREE.Quaternion();

  function solveTwoBoneIK(rootBone, midBone, endBone, targetWorld, poleWorld) {
    if (!rootBone || !midBone || !endBone || !rootBone.parent) return;

    rootBone.parent.updateMatrixWorld(true);
    rootBone.getWorldPosition(_pA);
    midBone.getWorldPosition(_pB);
    endBone.getWorldPosition(_pC);

    const L1 = _pA.distanceTo(_pB);
    const L2 = _pB.distanceTo(_pC);
    if (L1 < 1e-4 || L2 < 1e-4) return;

    _dVec.subVectors(targetWorld, _pA);
    const rawDist = _dVec.length();
    const minDist = Math.abs(L1 - L2) + 0.002;
    const maxDist = L1 + L2 - 0.002;
    const D = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

    if (rawDist < 1e-5) return;
    _dir.copy(_dVec).divideScalar(rawDist);

    // Law of cosines for upper-bone angle at shoulder/hip
    const cosA = THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    // Project pole vector perpendicular to target direction to define anatomical bend plane
    _poleDir.subVectors(poleWorld, _pA);
    _bendAxis.copy(_poleDir).addScaledVector(_dir, -_poleDir.dot(_dir));
    if (_bendAxis.lengthSq() < 1e-6) {
      _bendAxis.set(0, 0, 1).cross(_dir);
      if (_bendAxis.lengthSq() < 1e-6) _bendAxis.set(1, 0, 0);
    }
    _bendAxis.normalize();

    // Exact target world position for mid joint (elbow / knee)
    _pBNew.copy(_pA).addScaledVector(_dir, L1 * cosA).addScaledVector(_bendAxis, L1 * sinA);

    // 1. Rotate rootBone (upperarm / thigh) so midBone aligns with _pBNew
    _vCur.subVectors(_pB, _pA).normalize();
    _vDes.subVectors(_pBNew, _pA).normalize();
    _qDelta.setFromUnitVectors(_vCur, _vDes);

    rootBone.getWorldQuaternion(_qWorld);
    _qWorld.premultiply(_qDelta);
    rootBone.parent.getWorldQuaternion(_qParentInv).invert();
    rootBone.quaternion.copy(_qParentInv).multiply(_qWorld);
    rootBone.updateMatrixWorld(true);

    // 2. Rotate midBone (lowerarm / calf) so endBone hits targetWorld
    midBone.getWorldPosition(_pB);
    endBone.getWorldPosition(_pC);
    _vCur.subVectors(_pC, _pB).normalize();
    _vDes.subVectors(targetWorld, _pB).normalize();
    _qDelta.setFromUnitVectors(_vCur, _vDes);

    midBone.getWorldQuaternion(_qWorld);
    _qWorld.premultiply(_qDelta);
    rootBone.getWorldQuaternion(_qParentInv).invert();
    midBone.quaternion.copy(_qParentInv).multiply(_qWorld);
    midBone.updateMatrixWorld(true);
  }

  const FINGER_NAMES = ['index', 'middle', 'ring', 'pinky'];
  const _qFingerCurl = new THREE.Quaternion();

  function setHandsGripping(gripping) {
    if (!isLoaded) return;
    for (const side of ['l', 'r']) {
      for (const f of FINGER_NAMES) {
        for (const seg of ['01', '02', '03']) {
          const name = `${f}_${seg}_${side}`;
          const b = bones.get(name);
          const rest = restPose.get(name);
          if (!b || !rest) continue;
          if (gripping) {
            const curl = seg === '01' ? 0.95 : seg === '02' ? 1.15 : 0.85;
            _qFingerCurl.setFromAxisAngle(AXIS_X, curl);
            b.quaternion.copy(rest.localQuat).multiply(_qFingerCurl);
          } else {
            b.quaternion.copy(rest.localQuat);
          }
        }
      }
      // Thumb wraps gently underneath grip
      for (const seg of ['01', '02']) {
        const name = `thumb_${seg}_${side}`;
        const b = bones.get(name);
        const rest = restPose.get(name);
        if (!b || !rest) continue;
        if (gripping) {
          _qFingerCurl.setFromAxisAngle(AXIS_X, seg === '01' ? 0.45 : 0.55);
          b.quaternion.copy(rest.localQuat).multiply(_qFingerCurl);
        } else {
          b.quaternion.copy(rest.localQuat);
        }
      }
    }
  }

  // Scratch vectors for applyRidingIK
  const _seatWorld = new THREE.Vector3();
  const _pelvisWorld = new THREE.Vector3();
  const _seatLocal = new THREE.Vector3();
  const _pelvisLocal = new THREE.Vector3();
  const _gripLWorld = new THREE.Vector3();
  const _gripRWorld = new THREE.Vector3();
  const _footLWorld = new THREE.Vector3();
  const _footRWorld = new THREE.Vector3();
  const _poleWorld = new THREE.Vector3();
  const _gripForward = new THREE.Vector3();

  const _qRx = new THREE.Quaternion();
  const _qRy = new THREE.Quaternion();
  const _qRz = new THREE.Quaternion();
  const _qWInv = new THREE.Quaternion();

  /**
   * Deterministically set a bone's local quaternion from its bind-pose restPose plus world-space (rx, ry, rz) deltas.
   * Never accumulates across frames (immune to Three.js PropertyMixer dirty-check caching on constant tracks).
   */
  function setBoneFromRest(boneName, rx = 0, ry = 0, rz = 0) {
    const b = bones.get(boneName);
    const rest = restPose.get(boneName);
    if (!b || !rest) return;
    _qRx.setFromAxisAngle(AXIS_X, rx);
    _qRy.setFromAxisAngle(AXIS_Y, ry);
    _qRz.setFromAxisAngle(AXIS_Z, rz);
    _qDelta.multiplyQuaternions(_qRx, _qRy).multiply(_qRz);
    _qWInv.copy(rest.worldQuat).invert();
    b.quaternion.copy(rest.localQuat).multiply(_qWInv).multiply(_qDelta).multiply(rest.worldQuat);
  }

  /**
   * Align character pelvis to seat anchor and lock both hands to handlebar grips
   * and both feet to footrests using Two-Bone Analytic IK.
   * Must be called AFTER mixer.update(dt) and bikeRig.root.updateMatrixWorld(true).
   */
  function applyRidingIK(bikeRig) {
    if (!isLoaded || !bikeRig?.anchors) return;
    const { seat, gripLeft, gripRight, footrestLeft, footrestRight } = bikeRig.anchors;
    const bikeRoot = bikeRig.root;
    const pelvis = bones.get('pelvis');
    if (!pelvis) return;

    // 1. Reset spine & base limb poses deterministically from restPose (prevents PropertyMixer accumulation!)
    const steerYaw = bikeRig.steerPivot ? bikeRig.steerPivot.rotation.y : 0;
    setBoneFromRest('spine_01', 0.11, steerYaw * 0.12, 0);
    setBoneFromRest('spine_02', 0.12, steerYaw * 0.16, 0);
    setBoneFromRest('spine_03', 0.09, steerYaw * 0.12, 0);
    // Keep head looking naturally slightly into the turn without over-twisting
    setBoneFromRest('neck_01', -0.14, steerYaw * 0.08, 0);
    setBoneFromRest('Head', -0.16, steerYaw * 0.12, 0);

    // Reset arm/leg base twist before 2-bone IK so forearm/knee roll never drifts over time
    setBoneFromRest('upperarm_l', -0.88, -0.14, -1.16);
    setBoneFromRest('lowerarm_l', 0, -0.45, 0);
    setBoneFromRest('upperarm_r', -0.88, 0.14, 1.16);
    setBoneFromRest('lowerarm_r', 0, 0.45, 0);
    setBoneFromRest('thigh_l', -1.18, 0.16, 0.16);
    setBoneFromRest('calf_l', 1.32, 0, 0);
    setBoneFromRest('thigh_r', -1.18, -0.16, -0.16);
    setBoneFromRest('calf_r', 1.32, 0, 0);

    // 2. Place pelvis precisely on the scooter seat anchor in bike-local space
    bikeRoot.updateMatrixWorld(true);
    seat.getWorldPosition(_seatWorld);
    pelvis.getWorldPosition(_pelvisWorld);
    _seatLocal.copy(_seatWorld);
    _pelvisLocal.copy(_pelvisWorld);
    bikeRoot.worldToLocal(_seatLocal);
    bikeRoot.worldToLocal(_pelvisLocal);
    root.position.add(_seatLocal.sub(_pelvisLocal));
    bikeRoot.updateMatrixWorld(true);

    // 3. Compute wrist targets slightly behind grip center so palm & curled fingers wrap the bar
    bikeRoot.getWorldQuaternion(_qWorld);
    _gripForward.set(0, 0, 1).applyQuaternion(_qWorld);

    gripLeft.getWorldPosition(_gripLWorld);
    _gripLWorld.addScaledVector(_gripForward, -0.05);
    gripRight.getWorldPosition(_gripRWorld);
    _gripRWorld.addScaledVector(_gripForward, -0.05);

    // Left arm IK -> gripLeft (elbow pole: outward left +X, down, slightly back)
    _poleWorld.set(0.62, 0.96, -0.06);
    bikeRoot.localToWorld(_poleWorld);
    solveTwoBoneIK(
      bones.get('upperarm_l'),
      bones.get('lowerarm_l'),
      bones.get('hand_l'),
      _gripLWorld,
      _poleWorld,
    );

    // Right arm IK -> gripRight (elbow pole: outward right -X, down, slightly back)
    _poleWorld.set(-0.62, 0.96, -0.06);
    bikeRoot.localToWorld(_poleWorld);
    solveTwoBoneIK(
      bones.get('upperarm_r'),
      bones.get('lowerarm_r'),
      bones.get('hand_r'),
      _gripRWorld,
      _poleWorld,
    );

    // Curl fingers around grips
    setHandsGripping(true);

    // 3. Legs IK -> footrestLeft / footrestRight (knee poles: forward +Z, slightly outward)
    footrestLeft.getWorldPosition(_footLWorld);
    _poleWorld.set(0.24, 0.72, 0.56);
    bikeRoot.localToWorld(_poleWorld);
    solveTwoBoneIK(
      bones.get('thigh_l'),
      bones.get('calf_l'),
      bones.get('foot_l'),
      _footLWorld,
      _poleWorld,
    );

    footrestRight.getWorldPosition(_footRWorld);
    _poleWorld.set(-0.24, 0.72, 0.56);
    bikeRoot.localToWorld(_poleWorld);
    solveTwoBoneIK(
      bones.get('thigh_r'),
      bones.get('calf_r'),
      bones.get('foot_r'),
      _footRWorld,
      _poleWorld,
    );
  }

  /**
   * Returns hip/pelvis height offset in character-local space (used for seating on motorbike).
   */
  function getPelvisHeight() {
    const rest = restPose.get('pelvis');
    return rest ? rest.localPos.z * scaleFactor : 0.9;
  }

  return {
    root,
    bones,
    restPose,
    get isLoaded() {
      return isLoaded;
    },
    get scaleFactor() {
      return scaleFactor;
    },
    getPelvisHeight,
    setHelmetVisible,
    setHandsGripping,
    applyRidingIK,
    setLocomotion,
    update,
  };
}
