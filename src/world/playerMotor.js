import * as THREE from 'three';
import { createRegularMotor } from '../assets/vehicles/index.js';

export const KOSAN_LOCATION = {
  x: -172,
  z: 526,
  rotY: Math.PI + 0.435, // Facing NNW straight out onto Jl. Cempaka Putih Tengah I toward YARSI
};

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
 * Animated on-foot player character (mahasiswa wearing dark casual jacket, jeans & backpack).
 */
function createWalkingPlayerMesh() {
  const g = new THREE.Group();
  g.name = 'player_on_foot';

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.72 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.6 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x284b7a, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6a67d, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.85 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), jacketMat);
  torso.position.set(0, 1.06, 0);
  torso.castShadow = true;
  g.add(torso);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.06, 0.25), stripeMat);
  stripe.position.set(0, 1.15, 0);
  g.add(stripe);

  // Backpack
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), bagMat);
  bag.position.set(0, 1.08, -0.2);
  bag.castShadow = true;
  g.add(bag);

  // Head & hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
  head.position.set(0, 1.5, 0);
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.set(0, 1.52, -0.01);
  g.add(hair);

  // Pivoted legs
  const makeLeg = (sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.11, 0.76, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.74, 0.16), jeansMat);
    leg.position.y = -0.37;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.72, 0.04);
    pivot.add(shoe);
    g.add(pivot);
    return pivot;
  };

  // Pivoted arms
  const makeArm = (sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.28, 1.3, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.13), jacketMat);
    arm.position.y = -0.25;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.y = -0.52;
    pivot.add(hand);
    g.add(pivot);
    return pivot;
  };

  g.userData.legL = makeLeg(-1);
  g.userData.legR = makeLeg(1);
  g.userData.armL = makeArm(-1);
  g.userData.armR = makeArm(1);

  return g;
}

/**
 * Player's sporty white-black Indonesian matic scooter + toggleable seated rider.
 */
function createPlayerBikeMesh() {
  const root = new THREE.Group();
  root.name = 'player_motorbike';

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

  // Seated rider (visible ONLY when player is mounted on the motorbike!)
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.75 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.6 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x284b7a, roughness: 0.85 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.25, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });

  const rider = new THREE.Group();
  for (const s of [-1, 1]) {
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

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 12), jacketMat);
  torso.position.set(0, 1.2, -0.32);
  torso.rotation.x = 0.22;
  torso.castShadow = true;
  rider.add(torso);

  const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.06), stripeMat);
  backStripe.position.set(0, 1.32, -0.5);
  backStripe.rotation.x = 0.22;
  rider.add(backStripe);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 14), helmetMat);
  helmet.position.set(0, 1.63, -0.2);
  helmet.castShadow = true;
  rider.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.05), darkMat);
  visor.position.set(0, 1.62, -0.04);
  rider.add(visor);

  rider.visible = false; // Starts parked without rider!
  root.add(rider);
  root.userData.rider = rider;
  root.userData.brakeMat = brakeMat;
  return root;
}

/**
 * Unified Playable Controller:
 * - Starts ON FOOT at Kosan Mahasiswa front porch (Jl. Cempaka Putih Tengah I)
 * - Walk with WASD / Arrows, hold Shift to Sprint (Lari!), drag mouse to look 360°
 * - Walk up to your parked motorbike in the Kosan yard and press [E] / [F] to mount & ride!
 * - Press [E] / [F] anytime while stopped/slow on the bike to dismount and explore on foot!
 */
export function createPlayerMotorController(domElement, soundEngine) {
  const group = new THREE.Group();
  group.name = 'player_controller_root';

  const walkMesh = createWalkingPlayerMesh();
  const bikeMesh = createPlayerBikeMesh();
  group.add(walkMesh, bikeMesh);

  // Subtle glowing ring on the ground around the parked bike so player spots it immediately
  const markerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.38, 28),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    }),
  );
  markerRing.rotation.x = -Math.PI / 2;
  markerRing.position.y = 0.16;
  group.add(markerRing);

  // Spawn coordinates in front of Kosan Mahasiswa (facing out toward yard, parked bike & YARSI!)
  const PLAYER_SPAWN = { x: -174.5, y: 0.12, z: 519.8, heading: KOSAN_LOCATION.rotY };
  const BIKE_SPAWN = { x: -178.0, y: 0.12, z: 514.2, heading: KOSAN_LOCATION.rotY + 0.35 };

  const state = {
    isMounted: false, // Starts ON FOOT at Kosan!
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    z: PLAYER_SPAWN.z,
    heading: PLAYER_SPAWN.heading,
    speed: 0,
    walkPhase: 0,
    isSprinting: false,
    bikeX: BIKE_SPAWN.x,
    bikeY: BIKE_SPAWN.y,
    bikeZ: BIKE_SPAWN.z,
    bikeHeading: BIKE_SPAWN.heading,
    lean: 0,
    nearBike: false,
    speedModeIdx: 1,
    camModeIdx: 0,
    camYawOffset: 0,
    camPitch: 0.25,
    camDistOffset: 0,
  };

  const SPEED_MODES = [
    { label: 'Santai', maxSpeed: 10.5, accel: 11 },
    { label: 'Normal', maxSpeed: 18.0, accel: 16 },
    { label: 'Sport', maxSpeed: 27.5, accel: 24 },
  ];

  const CAM_MODES = [
    { dist: 4.4, lookHeight: 1.45 },
    { dist: 6.8, lookHeight: 1.65 },
    { dist: 10.0, lookHeight: 1.85 },
  ];

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
    sprint: false,
  };

  let activePlay = true;
  let lastStepHalfCycle = 0;

  function clearAllKeys() {
    keys.forward = false;
    keys.backward = false;
    keys.left = false;
    keys.right = false;
    keys.brake = false;
    keys.sprint = false;
    if (soundEngine) soundEngine.setHorn(false);
  }

  function toggleMount() {
    if (soundEngine) soundEngine.unlock();
    if (state.isMounted) {
      // Dismount right beside the parked bike (left side)
      state.isMounted = false;
      state.speed = 0;
      state.lean = 0;
      bikeMesh.rotation.z = 0;
      bikeMesh.userData.rider.visible = false;
      walkMesh.visible = true;
      markerRing.visible = true;
      if (soundEngine) soundEngine.setHorn(false);

      const leftX = Math.cos(state.bikeHeading);
      const leftZ = -Math.sin(state.bikeHeading);
      state.x = state.bikeX + leftX * 1.35;
      state.z = state.bikeZ + leftZ * 1.35;
      state.heading = state.bikeHeading;
    } else if (state.nearBike) {
      // Mount the parked motorbike!
      state.isMounted = true;
      state.speed = 0;
      state.x = state.bikeX;
      state.z = state.bikeZ;
      state.heading = state.bikeHeading;
      state.camYawOffset = 0;
      walkMesh.visible = false;
      bikeMesh.userData.rider.visible = true;
      markerRing.visible = false;
      if (soundEngine) soundEngine.playIgnition();
    }
  }

  function onKey(e, isDown) {
    if (isDown && soundEngine) soundEngine.unlock();
    const code = e.code;
    const k = (e.key || '').toLowerCase();

    const isMoveKey =
      code === 'KeyW' || code === 'ArrowUp' || k === 'w' ||
      code === 'KeyS' || code === 'ArrowDown' || k === 's' ||
      code === 'KeyA' || code === 'ArrowLeft' || k === 'a' ||
      code === 'KeyD' || code === 'ArrowRight' || k === 'd' ||
      code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight';

    if (activePlay && isMoveKey) {
      e.preventDefault();
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
    }

    if (code === 'KeyW' || code === 'ArrowUp' || k === 'w') keys.forward = isDown;
    if (code === 'KeyS' || code === 'ArrowDown' || k === 's') keys.backward = isDown;
    if (code === 'KeyA' || code === 'ArrowLeft' || k === 'a') keys.left = isDown;
    if (code === 'KeyD' || code === 'ArrowRight' || k === 'd') keys.right = isDown;
    if (code === 'Space') keys.brake = isDown;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || k === 'shift') keys.sprint = isDown;

    // Klakson motor on [H] or [K]
    if (code === 'KeyH' || code === 'KeyK' || k === 'h' || k === 'k') {
      if (soundEngine) {
        soundEngine.setHorn(isDown && activePlay && state.isMounted);
      }
    }

    if (isDown && activePlay) {
      if (code === 'KeyE' || code === 'KeyF' || k === 'e' || k === 'f') {
        toggleMount();
      }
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

  // === Mouse-drag 360° camera look & scroll zoom ===
  let isDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let idleSinceMouse = 10;

  if (domElement) {
    domElement.addEventListener('pointerdown', (e) => {
      if (soundEngine) soundEngine.unlock();
      if (!activePlay) return;
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        document.activeElement.blur();
      }
      isDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      idleSinceMouse = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (!activePlay || !isDragging) return;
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
        if (!activePlay) return;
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
      if (activePlay) e.preventDefault();
    });
  }

  function resetPosition() {
    clearAllKeys();
    state.isMounted = false;
    state.x = PLAYER_SPAWN.x;
    state.y = PLAYER_SPAWN.y;
    state.z = PLAYER_SPAWN.z;
    state.heading = PLAYER_SPAWN.heading;
    state.speed = 0;
    state.walkPhase = 0;
    state.isSprinting = false;
    state.bikeX = BIKE_SPAWN.x;
    state.bikeY = BIKE_SPAWN.y;
    state.bikeZ = BIKE_SPAWN.z;
    state.bikeHeading = BIKE_SPAWN.heading;
    state.lean = 0;
    state.camYawOffset = 0;
    state.camPitch = 0.25;
    state.camDistOffset = 0;

    walkMesh.visible = true;
    walkMesh.position.set(state.x, state.y, state.z);
    walkMesh.rotation.set(0, state.heading, 0);

    bikeMesh.userData.rider.visible = false;
    bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
    bikeMesh.rotation.set(0, state.bikeHeading, 0);

    markerRing.visible = true;
    markerRing.position.set(state.bikeX, 0.16, state.bikeZ);
  }
  resetPosition();

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const smoothLookAt = new THREE.Vector3(state.x, state.y + 1.5, state.z);
  let camInitialized = false;

  function update(dt, camera, sunLight, isPlayMode) {
    activePlay = isPlayMode;
    if (!isPlayMode) {
      camInitialized = false;
      isDragging = false;
      if (soundEngine) {
        soundEngine.updateEngine({ isMounted: false, speed: 0, isPlayMode: false });
        soundEngine.setHorn(false);
      }
      return;
    }

    if (state.isMounted) {
      // === RIDING MOTORBIKE MODE ===
      const mode = SPEED_MODES[state.speedModeIdx];
      const maxSpd = keys.sprint ? mode.maxSpeed * 1.35 : mode.maxSpeed;
      const accel = keys.sprint ? mode.accel * 1.35 : mode.accel;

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
        const drag = 6.0 * dt;
        if (Math.abs(state.speed) <= drag) state.speed = 0;
        else state.speed -= Math.sign(state.speed) * drag;
      }

      if (braking && soundEngine) {
        soundEngine.playBrakeScrub(state.speed);
      }

      const steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      if (steerInput !== 0) {
        const dirSign = state.speed < -0.15 ? -1 : 1;
        const absSpd = Math.abs(state.speed);
        const turnRate = absSpd < 0.3 ? 1.45 : 2.35 / (1 + absSpd * 0.042);
        state.heading += steerInput * turnRate * dirSign * dt;
      }

      const fx = Math.sin(state.heading);
      const fz = Math.cos(state.heading);
      state.x += fx * state.speed * dt;
      state.z += fz * state.speed * dt;
      state.bikeX = state.x;
      state.bikeZ = state.z;
      state.bikeHeading = state.heading;
      state.nearBike = true;

      const targetLean = -steerInput * THREE.MathUtils.clamp(Math.abs(state.speed) / 13, 0, 1) * 0.25;
      state.lean = THREE.MathUtils.lerp(state.lean, targetLean, Math.min(1, dt * 8.5));

      bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
      bikeMesh.rotation.set(0, state.bikeHeading, state.lean);
      if (bikeMesh.userData.brakeMat) {
        bikeMesh.userData.brakeMat.emissiveIntensity = braking ? 2.4 : 0.45;
      }

      // Update continuous scooter engine sound
      if (soundEngine) {
        soundEngine.updateEngine({ isMounted: true, speed: state.speed, maxSpeed: 28, isPlayMode: true });
      }

      // Gently recenter camera behind bike when riding forward
      if (!isDragging) {
        idleSinceMouse += dt;
        if (idleSinceMouse > 2.0 && Math.abs(state.speed) > 1.8) {
          state.camYawOffset = THREE.MathUtils.lerp(state.camYawOffset, 0, Math.min(1, dt * 2.4));
          state.camPitch = THREE.MathUtils.lerp(state.camPitch, 0.26, Math.min(1, dt * 2.0));
        }
      }
    } else {
      // === ON-FOOT WALKING / SPRINTING MODE ===
      if (soundEngine) {
        soundEngine.updateEngine({ isMounted: false, speed: 0, isPlayMode: true });
      }

      const moveForward = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
      const moveStrafe = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      const moving = moveForward !== 0 || moveStrafe !== 0;

      state.isSprinting = moving && keys.sprint;
      const targetSpd = moving ? (keys.sprint ? 7.4 : 3.2) : 0;
      state.speed = THREE.MathUtils.lerp(state.speed, targetSpd, Math.min(1, dt * 12));

      if (moving) {
        // Move relative to current camera yaw so WASD + Mouse look feels completely natural!
        const camYaw = state.heading + state.camYawOffset;
        const fwdX = Math.sin(camYaw);
        const fwdZ = Math.cos(camYaw);
        const leftX = Math.cos(camYaw);
        const leftZ = -Math.sin(camYaw);

        let vx = fwdX * moveForward + leftX * moveStrafe;
        let vz = fwdZ * moveForward + leftZ * moveStrafe;
        const vLen = Math.hypot(vx, vz) || 1;
        vx /= vLen;
        vz /= vLen;

        state.x += vx * state.speed * dt;
        state.z += vz * state.speed * dt;

        // Smoothly rotate character body toward movement direction while keeping camera world angle steady
        const desiredCharYaw = Math.atan2(vx, vz);
        let diff = desiredCharYaw - state.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const stepTurn = diff * Math.min(1, dt * 11);
        state.heading += stepTurn;
        // Compensate camYawOffset so camera doesn't spin abruptly when pressing A/D on foot!
        state.camYawOffset -= stepTurn;

        state.walkPhase += dt * state.speed * 3.1;

        // Play stride-synced footstep sound on every half-cycle (left / right foot strike!)
        const halfCycle = Math.floor(state.walkPhase / Math.PI);
        if (halfCycle !== lastStepHalfCycle) {
          lastStepHalfCycle = halfCycle;
          if (soundEngine) {
            soundEngine.playFootstep({ isSprinting: state.isSprinting });
          }
        }
      }

      // Animate legs & arms smoothly
      const swing = moving ? Math.sin(state.walkPhase) * (keys.sprint ? 0.78 : 0.48) : 0;
      const bob = moving ? Math.abs(Math.sin(state.walkPhase)) * (keys.sprint ? 0.08 : 0.04) : 0;
      walkMesh.userData.legL.rotation.x = THREE.MathUtils.lerp(walkMesh.userData.legL.rotation.x, swing, Math.min(1, dt * 14));
      walkMesh.userData.legR.rotation.x = THREE.MathUtils.lerp(walkMesh.userData.legR.rotation.x, -swing, Math.min(1, dt * 14));
      walkMesh.userData.armL.rotation.x = THREE.MathUtils.lerp(walkMesh.userData.armL.rotation.x, -swing * 0.85, Math.min(1, dt * 14));
      walkMesh.userData.armR.rotation.x = THREE.MathUtils.lerp(walkMesh.userData.armR.rotation.x, swing * 0.85, Math.min(1, dt * 14));

      walkMesh.position.set(state.x, state.y + bob, state.z);
      walkMesh.rotation.set(0, state.heading, 0);

      // Keep parked bike & pulsing green ring at its parked spot
      bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
      bikeMesh.rotation.set(0, state.bikeHeading, 0);
      markerRing.position.set(state.bikeX, 0.16, state.bikeZ);
      const pulse = 1 + Math.sin(performance.now() * 0.004) * 0.08;
      markerRing.scale.setScalar(pulse);

      // Check proximity to parked motorbike (within 3.8m -> can mount!)
      state.nearBike = Math.hypot(state.x - state.bikeX, state.z - state.bikeZ) < 3.8;
    }

    // Spherical chase camera orbit around player (works identically on foot & on bike!)
    const camCfg = CAM_MODES[state.camModeIdx];
    const baseDist = state.isMounted ? camCfg.dist : camCfg.dist * 0.85;
    const dist = THREE.MathUtils.clamp(
      baseDist + state.camDistOffset + (state.isMounted ? Math.abs(state.speed) * 0.04 : 0),
      2.4,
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
      state.x + Math.sin(orbitYaw) * 3.5,
      state.y + camCfg.lookHeight,
      state.z + Math.cos(orbitYaw) * 3.5,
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

    // Keep directional sunlight shadow frustum centered near player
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
    toggleMount,
    getSpeedKmh: () => Math.round(Math.abs(state.speed) * 3.6),
    getSpeedModeLabel: () => {
      if (!state.isMounted) return state.isSprinting ? 'Lari' : 'Jalan Kaki';
      return SPEED_MODES[state.speedModeIdx].label;
    },
    cycleSpeedMode: () => {
      if (state.isMounted) {
        state.speedModeIdx = (state.speedModeIdx + 1) % SPEED_MODES.length;
      }
    },
    cycleCamMode: () => {
      state.camModeIdx = (state.camModeIdx + 1) % CAM_MODES.length;
      state.camDistOffset = 0;
    },
    resetPosition,
    update,
  };
}
