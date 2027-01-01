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
export function createPlayerMotorController(domElement) {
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
    camModeIdx: 0,          // 0: Close POV, 1: Medium, 2: Wide
    camYawOffset: 0,        // Mouse-look horizontal orbit around bike (radians)
    camPitch: 0.28,         // Mouse-look vertical pitch (radians)
    camDistOffset: 0,       // Scroll-wheel distance adjustment
  };

  const SPEED_MODES = [
    { label: 'Santai', maxSpeed: 10.5, accel: 11 },
    { label: 'Normal', maxSpeed: 18.0, accel: 16 },
    { label: 'Sport', maxSpeed: 27.5, accel: 24 },
  ];

  const CAM_MODES = [
    { dist: 4.5, lookHeight: 1.45 },
    { dist: 6.8, lookHeight: 1.65 },
    { dist: 10.0, lookHeight: 1.85 },
  ];

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
    boost: false,
  };

  let activeRiding = true;

  function clearAllKeys() {
    keys.forward = false;
    keys.backward = false;
    keys.left = false;
    keys.right = false;
    keys.brake = false;
    keys.boost = false;
  }

  function onKey(e, isDown) {
    const code = e.code;
    const k = (e.key || '').toLowerCase();

    const isRideKey =
      code === 'KeyW' || code === 'ArrowUp' || k === 'w' ||
      code === 'KeyS' || code === 'ArrowDown' || k === 's' ||
      code === 'KeyA' || code === 'ArrowLeft' || k === 'a' ||
      code === 'KeyD' || code === 'ArrowRight' || k === 'd' ||
      code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight';

    if (activeRiding && isRideKey) {
      e.preventDefault();
      // Prevent previously clicked HUD buttons from intercepting Space/Enter
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
    }

    if (code === 'KeyW' || code === 'ArrowUp' || k === 'w') keys.forward = isDown;
    if (code === 'KeyS' || code === 'ArrowDown' || k === 's') keys.backward = isDown;
    if (code === 'KeyA' || code === 'ArrowLeft' || k === 'a') keys.left = isDown;
    if (code === 'KeyD' || code === 'ArrowRight' || k === 'd') keys.right = isDown;
    if (code === 'Space') keys.brake = isDown;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || k === 'shift') keys.boost = isDown;

    if (isDown && activeRiding) {
      if (code === 'KeyV' || k === 'v') {
        state.speedModeIdx = (state.speedModeIdx + 1) % SPEED_MODES.length;
      }
      if (code === 'KeyC' || k === 'c') {
        state.camModeIdx = (state.camModeIdx + 1) % CAM_MODES.length;
        state.camDistOffset = 0;
      }
    }
  }

  window.addEventListener('keydown', (e) => onKey(e, true), { passive: false });
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', clearAllKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearAllKeys();
  });

  // === Mouse-drag 360° camera look & scroll zoom while riding ===
  let isDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let idleSinceMouse = 10;

  if (domElement) {
    domElement.addEventListener('pointerdown', (e) => {
      if (!activeRiding) return;
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
      isDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      idleSinceMouse = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (!activeRiding || !isDragging) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;

      state.camYawOffset -= dx * 0.0065;
      state.camPitch = THREE.MathUtils.clamp(state.camPitch + dy * 0.005, 0.06, 1.15);
      idleSinceMouse = 0;
    });

    const endDrag = () => {
      isDragging = false;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    domElement.addEventListener(
      'wheel',
      (e) => {
        if (!activeRiding) return;
        e.preventDefault();
        state.camDistOffset = THREE.MathUtils.clamp(
          state.camDistOffset + e.deltaY * 0.004,
          -1.5,
          7.0,
        );
      },
      { passive: false },
    );

    domElement.addEventListener('contextmenu', (e) => {
      if (activeRiding) e.preventDefault();
    });
  }

  function resetPosition() {
    clearAllKeys();
    state.x = SPAWN.x;
    state.y = SPAWN.y;
    state.z = SPAWN.z;
    state.heading = SPAWN.heading;
    state.speed = 0;
    state.lean = 0;
    state.camYawOffset = 0;
    state.camPitch = 0.28;
    state.camDistOffset = 0;
    group.position.set(state.x, state.y, state.z);
    group.rotation.set(0, state.heading, 0);
  }
  resetPosition();

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const smoothLookAt = new THREE.Vector3(state.x, state.y + 1.5, state.z);
  let camInitialized = false;

  function update(dt, camera, sunLight, isRidingMode) {
    activeRiding = isRidingMode;
    if (!isRidingMode) {
      camInitialized = false;
      isDragging = false;
      return;
    }

    const mode = SPEED_MODES[state.speedModeIdx];
    const maxSpd = keys.boost ? mode.maxSpeed * 1.35 : mode.maxSpeed;
    const accel = keys.boost ? mode.accel * 1.35 : mode.accel;

    // Throttle / braking / reversing
    let braking = false;
    if (keys.brake) {
      braking = true;
      const decel = 30 * dt;
      if (Math.abs(state.speed) <= decel) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * decel;
    } else if (keys.forward) {
      if (state.speed < 0) {
        braking = true;
        state.speed = Math.min(0, state.speed + 24 * dt);
      } else {
        state.speed = Math.min(maxSpd, state.speed + accel * dt);
      }
    } else if (keys.backward) {
      if (state.speed > 0.35) {
        braking = true;
        state.speed = Math.max(0, state.speed - 26 * dt);
      } else {
        state.speed = Math.max(-5.5, state.speed - 9 * dt);
      }
    } else {
      // Smooth engine coasting drag
      const drag = 6.0 * dt;
      if (Math.abs(state.speed) <= drag) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * drag;
    }

    // Responsive steering at ALL speeds (including gentle pivot while stopped!)
    const steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    if (steerInput !== 0) {
      const dirSign = state.speed < -0.15 ? -1 : 1;
      const absSpd = Math.abs(state.speed);
      const turnRate = absSpd < 0.3 ? 1.45 : 2.35 / (1 + absSpd * 0.042);
      state.heading += steerInput * turnRate * dirSign * dt;
    }

    // Move along forward vector
    const fx = Math.sin(state.heading);
    const fz = Math.cos(state.heading);
    state.x += fx * state.speed * dt;
    state.z += fz * state.speed * dt;

    // Natural motorbike lean into corners
    const targetLean = -steerInput * THREE.MathUtils.clamp(Math.abs(state.speed) / 13, 0, 1) * 0.25;
    state.lean = THREE.MathUtils.lerp(state.lean, targetLean, Math.min(1, dt * 8.5));

    // Apply transform
    group.position.set(state.x, state.y, state.z);
    group.rotation.set(0, state.heading, 0);
    bikeMesh.rotation.z = state.lean;

    // Brake light glow feedback
    if (bikeMesh.userData.brakeMat) {
      bikeMesh.userData.brakeMat.emissiveIntensity = braking ? 2.4 : 0.45;
    }

    // Auto-recenter mouse look gently behind bike when driving forward after 2s idle
    if (!isDragging) {
      idleSinceMouse += dt;
      if (idleSinceMouse > 2.0 && Math.abs(state.speed) > 1.8) {
        state.camYawOffset = THREE.MathUtils.lerp(state.camYawOffset, 0, Math.min(1, dt * 2.4));
        state.camPitch = THREE.MathUtils.lerp(state.camPitch, 0.28, Math.min(1, dt * 2.0));
      }
    }

    // Spherical chase camera orbit around rider (supports full 360° mouse look!)
    const camCfg = CAM_MODES[state.camModeIdx];
    const dist = THREE.MathUtils.clamp(
      camCfg.dist + state.camDistOffset + Math.abs(state.speed) * 0.04,
      2.6,
      15.5,
    );
    const orbitYaw = state.heading + state.camYawOffset;
    const horizDist = Math.cos(state.camPitch) * dist;
    const vertHeight = Math.sin(state.camPitch) * dist + 1.05;

    desiredCamPos.set(
      state.x - Math.sin(orbitYaw) * horizDist,
      state.y + vertHeight,
      state.z - Math.cos(orbitYaw) * horizDist,
    );
    desiredLookAt.set(
      state.x + Math.sin(orbitYaw) * 4.0,
      state.y + camCfg.lookHeight,
      state.z + Math.cos(orbitYaw) * 4.0,
    );

    if (!camInitialized) {
      camera.position.copy(desiredCamPos);
      smoothLookAt.copy(desiredLookAt);
      camInitialized = true;
    } else {
      const followAlpha = isDragging ? Math.min(1, dt * 18) : Math.min(1, dt * 9.5);
      camera.position.lerp(desiredCamPos, followAlpha);
      smoothLookAt.lerp(desiredLookAt, Math.min(1, dt * 12));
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
      state.camDistOffset = 0;
    },
    resetPosition,
    update,
  };
}
