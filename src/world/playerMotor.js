import * as THREE from 'three';
import { createRegularMotor } from '../assets/vehicles/index.js';

function makePlateTexture(text = 'B 3172 YRS') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 42);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('08 · 29', 128, 76);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build the player's sporty white-black Indonesian matic scooter + rider in dark jacket & helmet
 * with rear license plate and dynamic brake light (matching third-person POV reference!).
 */
function createPlayerBikeMesh() {
  const root = new THREE.Group();
  root.name = 'player_motorbike';

  // White sporty scooter body
  const scooter = createRegularMotor({ color: 0xf1f5f9 });
  root.add(scooter);

  // Rear license plate "B 3172 YRS"
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.1),
    new THREE.MeshBasicMaterial({ map: makePlateTexture('B 3172 YRS') }),
  );
  plate.position.set(0, 0.5, -1.06);
  plate.rotation.y = Math.PI;
  root.add(plate);

  // Dynamic glowing brake light
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const brakeLight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.05), brakeMat);
  brakeLight.position.set(0, 0.67, -1.05);
  root.add(brakeLight);

  // Rider in dark charcoal jacket with light-grey chest/back stripe, blue jeans, & dark helmet
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.75 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.6 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x284b7a, roughness: 0.85 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.25, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });

  const rider = new THREE.Group();
  for (const s of [-1, 1]) {
    // Thigh & lower leg
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.44, 8), jeansMat);
    thigh.position.set(s * 0.14, 0.9, -0.14);
    thigh.rotation.x = Math.PI / 2 - 0.12;
    rider.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.48, 8), jeansMat);
    shin.position.set(s * 0.15, 0.64, 0.1);
    shin.rotation.x = -0.22;
    rider.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), darkMat);
    shoe.position.set(s * 0.15, 0.4, 0.18);
    rider.add(shoe);

    // Arms reaching handlebars
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.058, 0.36, 8), sleeveMat);
    upperArm.position.set(s * 0.25, 1.28, -0.1);
    upperArm.rotation.x = 0.85;
    upperArm.rotation.z = s * -0.25;
    rider.add(upperArm);

    const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.36, 8), sleeveMat);
    foreArm.position.set(s * 0.29, 1.15, 0.2);
    foreArm.rotation.x = 1.42;
    rider.add(foreArm);
  }

  // Torso leaning slightly forward
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 12), jacketMat);
  torso.position.set(0, 1.2, -0.32);
  torso.rotation.x = 0.22;
  torso.castShadow = true;
  rider.add(torso);

  const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.06), stripeMat);
  backStripe.position.set(0, 1.32, -0.5);
  backStripe.rotation.x = 0.22;
  rider.add(backStripe);

  // Glossy dark helmet
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 14), helmetMat);
  helmet.position.set(0, 1.63, -0.2);
  helmet.castShadow = true;
  rider.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.05), darkMat);
  visor.position.set(0, 1.62, -0.04);
  rider.add(visor);

  root.add(rider);
  root.userData.brakeMat = brakeMat;
  return root;
}

/**
 * Playable third-person motorbike controller with chase-cam POV, leaning physics,
 * keyboard controls (WASD / Arrows / Shift / Space / V), and speed modes.
 */
export function createPlayerMotorController() {
  const group = new THREE.Group();
  group.name = 'player_motor_root';

  const bikeMesh = createPlayerBikeMesh();
  group.add(bikeMesh);

  // Spawn right on Jl. Letjen Suprapto heading ENE straight toward Universitas YARSI & RS YARSI!
  const SPAWN = { x: -242, y: 0.12, z: 332, heading: 1.14 };

  const state = {
    x: SPAWN.x,
    y: SPAWN.y,
    z: SPAWN.z,
    heading: SPAWN.heading, // radians: forward = (sin(h), 0, cos(h))
    speed: 0,               // m/s
    lean: 0,                // roll lean when cornering
    speedModeIdx: 1,        // 0: Santai, 1: Normal, 2: Sport
    camModeIdx: 0,          // 0: Close POV (like reference), 1: Medium, 2: Wide
  };

  const SPEED_MODES = [
    { label: 'Santai', maxSpeed: 10.5, accel: 9 },
    { label: 'Normal', maxSpeed: 17.5, accel: 14 },
    { label: 'Sport', maxSpeed: 26.5, accel: 21 },
  ];

  const CAM_MODES = [
    { dist: 4.3, height: 2.15, lookAhead: 9.0, lookHeight: 1.45 },
    { dist: 6.4, height: 2.9, lookAhead: 12.0, lookHeight: 1.6 },
    { dist: 9.5, height: 4.4, lookAhead: 14.0, lookHeight: 1.8 },
  ];

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
    boost: false,
  };

  function onKey(e, isDown) {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') keys.forward = isDown;
    if (code === 'KeyS' || code === 'ArrowDown') keys.backward = isDown;
    if (code === 'KeyA' || code === 'ArrowLeft') keys.left = isDown;
    if (code === 'KeyD' || code === 'ArrowRight') keys.right = isDown;
    if (code === 'Space') keys.brake = isDown;
    if (code === 'ShiftLeft' || code === 'ShiftRight') keys.boost = isDown;
    if (isDown && code === 'KeyV') {
      state.speedModeIdx = (state.speedModeIdx + 1) % SPEED_MODES.length;
    }
    if (isDown && code === 'KeyC') {
      state.camModeIdx = (state.camModeIdx + 1) % CAM_MODES.length;
    }
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));

  function resetPosition() {
    state.x = SPAWN.x;
    state.y = SPAWN.y;
    state.z = SPAWN.z;
    state.heading = SPAWN.heading;
    state.speed = 0;
    state.lean = 0;
    group.position.set(state.x, state.y, state.z);
    group.rotation.set(0, state.heading, 0);
  }
  resetPosition();

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const smoothLookAt = new THREE.Vector3(state.x, state.y + 1.5, state.z);
  let camInitialized = false;

  function update(dt, camera, sunLight, isRidingMode) {
    if (!isRidingMode) {
      camInitialized = false;
      return;
    }

    const mode = SPEED_MODES[state.speedModeIdx];
    const maxSpd = keys.boost ? mode.maxSpeed * 1.35 : mode.maxSpeed;
    const accel = keys.boost ? mode.accel * 1.35 : mode.accel;

    // Throttle / braking / coasting
    let braking = false;
    if (keys.brake) {
      braking = true;
      const decel = 26 * dt;
      if (Math.abs(state.speed) <= decel) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * decel;
    } else if (keys.forward) {
      state.speed = Math.min(maxSpd, state.speed + accel * dt);
    } else if (keys.backward) {
      if (state.speed > 0.5) {
        braking = true;
        state.speed = Math.max(0, state.speed - 22 * dt);
      } else {
        state.speed = Math.max(-4.5, state.speed - 7 * dt);
      }
    } else {
      // Natural engine drag
      const drag = 6.5 * dt;
      if (Math.abs(state.speed) <= drag) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * drag;
    }

    // Steering (speed-sensitive so high speed feels smooth & stable)
    const steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    if (Math.abs(state.speed) > 0.15) {
      const dirSign = state.speed >= 0 ? 1 : -1;
      const speedFactor = THREE.MathUtils.clamp(Math.abs(state.speed) / 5.5, 0.25, 1.0);
      const turnRate = 2.15 / (1 + Math.abs(state.speed) * 0.045);
      state.heading += steerInput * turnRate * speedFactor * dirSign * dt;
    }

    // Move along forward vector
    const fx = Math.sin(state.heading);
    const fz = Math.cos(state.heading);
    state.x += fx * state.speed * dt;
    state.z += fz * state.speed * dt;

    // Natural motorbike lean into corners
    const targetLean = -steerInput * THREE.MathUtils.clamp(Math.abs(state.speed) / 14, 0, 1) * 0.24;
    state.lean = THREE.MathUtils.lerp(state.lean, targetLean, Math.min(1, dt * 8));

    // Apply transform
    group.position.set(state.x, state.y, state.z);
    group.rotation.set(0, state.heading, 0);
    bikeMesh.rotation.z = state.lean;

    // Brake light glow feedback
    if (bikeMesh.userData.brakeMat) {
      bikeMesh.userData.brakeMat.emissiveIntensity = braking ? 2.2 : 0.45;
    }

    // Chase camera POV (matching the close behind-the-rider angle in reference image!)
    const camCfg = CAM_MODES[state.camModeIdx];
    const dynDist = camCfg.dist + Math.abs(state.speed) * 0.045;
    desiredCamPos.set(
      state.x - fx * dynDist,
      state.y + camCfg.height,
      state.z - fz * dynDist,
    );
    desiredLookAt.set(
      state.x + fx * camCfg.lookAhead,
      state.y + camCfg.lookHeight,
      state.z + fz * camCfg.lookAhead,
    );

    if (!camInitialized) {
      camera.position.copy(desiredCamPos);
      smoothLookAt.copy(desiredLookAt);
      camInitialized = true;
    } else {
      const followAlpha = Math.min(1, dt * 7.5);
      camera.position.lerp(desiredCamPos, followAlpha);
      smoothLookAt.lerp(desiredLookAt, Math.min(1, dt * 10));
    }
    camera.lookAt(smoothLookAt);

    // Keep directional sunlight shadow frustum centered near the rider for crisp shadows
    if (sunLight) {
      sunLight.target.position.set(state.x, 0, state.z);
      sunLight.target.updateMatrixWorld();
      sunLight.position.set(state.x + 120, 190, state.z + 90);
    }
  }

  return {
    group,
    state,
    keys,
    getSpeedKmh: () => Math.round(Math.abs(state.speed) * 3.6),
    getSpeedModeLabel: () => SPEED_MODES[state.speedModeIdx].label,
    cycleSpeedMode: () => {
      state.speedModeIdx = (state.speedModeIdx + 1) % SPEED_MODES.length;
    },
    cycleCamMode: () => {
      state.camModeIdx = (state.camModeIdx + 1) % CAM_MODES.length;
    },
    resetPosition,
    update,
  };
}
