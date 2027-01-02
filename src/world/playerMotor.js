import * as THREE from 'three';
import { createRiggedPlayerScooter } from '../assets/vehicles/index.js';
import { createPlayerCharacter } from './playerCharacter.js';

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
 * Player's rigged sporty white-black Indonesian matic scooter:
 * - Spinning front & rear wheels
 * - Turning handlebar + fork + front wheel assembly
 * - Dynamic glowing red brake lamp + PointLight
 * - 5 Object3D anchors for Two-Bone IK rider posing
 */
function createPlayerBikeRig() {
  const bikeRig = createRiggedPlayerScooter({ color: 0xf1f5f9 });
  bikeRig.root.name = 'player_motorbike';

  // Rear license plate "B 3172 YRS"
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.1),
    new THREE.MeshBasicMaterial({ map: makePlateTexture('B 3172 YRS') }),
  );
  plate.position.set(0, 0.5, -1.06);
  plate.rotation.y = Math.PI;
  bikeRig.root.add(plate);

  return bikeRig;
}

/**
 * Unified Playable Controller:
 * - Starts ON FOOT at Kosan Mahasiswa front porch (Jl. Cempaka Putih Tengah I)
 * - Uses rigged humanoid GLB student character (Male.glb) with AnimationMixer + Two-Bone IK
 * - Walk with WASD / Arrows, hold Shift to Sprint (Lari!), drag mouse to look 360°
 * - Walk up to your parked motorbike in the Kosan yard and press [E] / [F] to mount & ride!
 * - Press [E] / [F] anytime while stopped/slow on the bike to dismount and explore on foot!
 */
export function createPlayerMotorController(domElement, soundEngine) {
  const group = new THREE.Group();
  group.name = 'player_controller_root';

  const playerChar = createPlayerCharacter();
  const bikeRig = createPlayerBikeRig();
  const bikeMesh = bikeRig.root;
  group.add(playerChar.root, bikeMesh);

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
    transportMode: 'foot', // 'foot' | 'bike' | 'bus' | 'ojol'
    isMounted: false, // true when riding player's own motorbike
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
    steerAngle: 0,
    wheelSpin: 0,
    nearBike: false,
    nearBus: null,
    boardedBusIdx: -1,
    nearOjol: false,
    devMode: false,
    speedModeIdx: 1,
    camModeIdx: 0,
    camYawOffset: 0,
    camPitch: 0.25,
    camDistOffset: 0,
  };

  let providers = {
    getNearestBoardableBus: null,
    getBusByIndex: null,
    ojolService: null,
  };

  function setTransportProviders(p) {
    providers = { ...providers, ...p };
  }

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
    up: false,
    down: false,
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
    keys.up = false;
    keys.down = false;
    if (soundEngine) soundEngine.setHorn(false);
  }

  function setDevMode(enabled) {
    const next = Boolean(enabled);
    if (next === state.devMode) return;
    state.devMode = next;
    state.speed = 0;
    state.isSprinting = false;
    if (next) {
      // Gracefully detach from bike/bus/ojol so the character itself can float & fly!
      if (state.transportMode === 'bus') {
        state.boardedBusIdx = -1;
      } else if (state.transportMode === 'ojol') {
        if (providers.ojolService) providers.ojolService.finishAndDepart();
      } else if (state.transportMode === 'bike') {
        state.lean = 0;
        state.steerAngle = 0;
        bikeMesh.rotation.z = 0;
        markerRing.visible = true;
      }
      state.transportMode = 'foot';
      state.isMounted = false;
      detachCharacterToWorld();
      // Gently lift off slightly so user immediately sees they are floating!
      if (state.y < 1.8) state.y = 2.6;
    } else {
      // Land cleanly back on ground level
      state.y = 0.12;
      playerChar.root.position.set(state.x, state.y, state.z);
    }
  }

  function attachCharacterToBike() {
    bikeMesh.add(playerChar.root);
    playerChar.root.visible = true;
    playerChar.root.position.set(0, 0, -0.22);
    playerChar.root.rotation.set(0, 0, 0);
    playerChar.setHelmetVisible(true);
    playerChar.setLocomotion({ mode: 'sit', speed: 0 });
  }

  function detachCharacterToWorld() {
    group.add(playerChar.root);
    playerChar.root.visible = true;
    playerChar.root.position.set(state.x, state.y, state.z);
    playerChar.root.rotation.set(0, state.heading, 0);
    playerChar.setHelmetVisible(false);
    playerChar.setHandsGripping(false);
    playerChar.setLocomotion({ mode: 'idle', speed: 0 });
    bikeRig.setBrakeLight(false);
    bikeRig.steerPivot.rotation.y = 0;
  }

  function boardOjol() {
    const ojol = providers.ojolService;
    if (!ojol || ojol.state.phase !== 'waiting') return false;
    state.transportMode = 'ojol';
    state.isMounted = false;
    state.speed = 0;
    state.x = ojol.state.x;
    state.z = ojol.state.z;
    state.heading = ojol.state.heading;
    state.camYawOffset = 0;
    ojol.passengerSeat.add(playerChar.root);
    playerChar.root.visible = true;
    playerChar.root.position.set(0, 0, 0);
    playerChar.root.rotation.set(0, 0, 0);
    playerChar.setHelmetVisible(true);
    playerChar.setHandsGripping(false);
    playerChar.setLocomotion({ mode: 'sit', speed: 0 });
    ojol.startRide();
    if (soundEngine) soundEngine.playIgnition();
    return true;
  }

  function dismountOjol({ depart = true } = {}) {
    if (state.transportMode !== 'ojol') return;
    const ojol = providers.ojolService;
    const h = ojol ? ojol.state.heading : state.heading;
    const ox = ojol ? ojol.state.x : state.x;
    const oz = ojol ? ojol.state.z : state.z;
    state.transportMode = 'foot';
    state.isMounted = false;
    state.speed = 0;
    const leftX = Math.cos(h);
    const leftZ = -Math.sin(h);
    state.x = ox + leftX * 1.45;
    state.y = 0.12;
    state.z = oz + leftZ * 1.45;
    state.heading = h;
    detachCharacterToWorld();
    if (depart && ojol && ojol.state.phase === 'riding') {
      ojol.finishAndDepart();
    }
  }

  function dismountBus() {
    if (state.transportMode !== 'bus') return;
    const h = state.heading;
    // Step out on the door/halte side (-X in bus local space = right/halte side or left side)
    const sideX = -Math.cos(h);
    const sideZ = Math.sin(h);
    state.x = state.x + sideX * 2.6;
    state.y = 0.12;
    state.z = state.z + sideZ * 2.6;
    state.speed = 0;
    state.transportMode = 'foot';
    state.isMounted = false;
    state.boardedBusIdx = -1;
    detachCharacterToWorld();
  }

  function toggleMount() {
    if (soundEngine) soundEngine.unlock();
    if (state.transportMode === 'bus') {
      dismountBus();
      return;
    }
    if (state.transportMode === 'ojol') {
      dismountOjol({ depart: true });
      return;
    }
    if (state.transportMode === 'bike') {
      // Dismount right beside the parked bike (left side)
      state.transportMode = 'foot';
      state.isMounted = false;
      state.speed = 0;
      state.lean = 0;
      state.steerAngle = 0;
      bikeMesh.rotation.z = 0;
      markerRing.visible = true;
      if (soundEngine) soundEngine.setHorn(false);

      const leftX = Math.cos(state.bikeHeading);
      const leftZ = -Math.sin(state.bikeHeading);
      state.x = state.bikeX + leftX * 1.35;
      state.z = state.bikeZ + leftZ * 1.35;
      state.heading = state.bikeHeading;
      detachCharacterToWorld();
    } else if (state.nearOjol) {
      boardOjol();
    } else if (state.nearBus) {
      // Board TransJakarta Bus!
      state.transportMode = 'bus';
      state.isMounted = false;
      state.boardedBusIdx = state.nearBus.index;
      state.camYawOffset = 0;
      state.camPitch = 0.24;
      state.camDistOffset = 0;
      playerChar.root.visible = false;
      if (soundEngine) soundEngine.setHorn(false);
    } else if (state.nearBike) {
      // Mount the parked motorbike!
      state.transportMode = 'bike';
      state.isMounted = true;
      state.speed = 0;
      state.x = state.bikeX;
      state.z = state.bikeZ;
      state.heading = state.bikeHeading;
      state.camYawOffset = 0;
      markerRing.visible = false;
      attachCharacterToBike();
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
      code === 'KeyQ' || code === 'KeyE' || code === 'KeyZ' ||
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
    if (code === 'Space') {
      keys.brake = isDown;
      keys.up = isDown;
    }
    if (code === 'KeyE' || k === 'e') {
      if (state.devMode) keys.up = isDown;
      else if (!isDown) keys.up = false;
    }
    if (code === 'KeyQ' || code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyZ' || k === 'q' || k === 'z') {
      keys.down = isDown;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight' || k === 'shift') keys.sprint = isDown;

    // Klakson motor on [H] or [K]
    if (code === 'KeyH' || code === 'KeyK' || k === 'h' || k === 'k') {
      if (soundEngine) {
        soundEngine.setHorn(isDown && activePlay && state.isMounted);
      }
    }

    if (isDown && activePlay) {
      if (!state.devMode && (code === 'KeyE' || code === 'KeyF' || k === 'e' || k === 'f')) {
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
      // Left click (0) and Right click (2) are exclusively for camera orbit
      if (e.button !== 0 && e.button !== 2) return;
      e.preventDefault();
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
    state.devMode = false;
    state.transportMode = 'foot';
    state.isMounted = false;
    state.boardedBusIdx = -1;
    state.nearBus = null;
    state.nearOjol = false;
    if (providers.ojolService) providers.ojolService.cancel();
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

    bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
    bikeMesh.rotation.set(0, state.bikeHeading, 0);
    detachCharacterToWorld();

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
      playerChar.update(dt);
      if (soundEngine) {
        soundEngine.updateEngine({ isMounted: false, speed: 0, isPlayMode: false });
        soundEngine.setHorn(false);
      }
      return;
    }

    if (state.devMode) {
      // === DEV MOD: FREE-FLYING HOVER MODE FOR SCREENSHOTS & INSPECTION ===
      if (soundEngine) {
        soundEngine.updateEngine({ isMounted: false, speed: 0, isPlayMode: true });
        soundEngine.setHorn(false);
      }

      const moveForward = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
      const moveStrafe = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      const moveVert = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
      const movingHoriz = moveForward !== 0 || moveStrafe !== 0;
      const flySpeed = keys.sprint ? 36 : 14;
      const vertSpeed = keys.sprint ? 22 : 10;

      if (movingHoriz) {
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

        state.x += vx * flySpeed * dt;
        state.z += vz * flySpeed * dt;
        state.speed = THREE.MathUtils.lerp(state.speed, flySpeed, Math.min(1, dt * 8));

        const desiredCharYaw = Math.atan2(vx, vz);
        let diff = desiredCharYaw - state.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const stepTurn = diff * Math.min(1, dt * 10);
        state.heading += stepTurn;
        state.camYawOffset -= stepTurn;
      } else {
        state.speed = THREE.MathUtils.lerp(state.speed, 0, Math.min(1, dt * 8));
      }

      if (moveVert !== 0) {
        state.y = THREE.MathUtils.clamp(state.y + moveVert * vertSpeed * dt, 0.12, 160);
      }

      // Gentle floating hover bob so the character feels visibly airborne
      const hoverBob = Math.sin(performance.now() * 0.0032) * 0.08;
      playerChar.setLocomotion({ mode: 'idle', speed: 0 });
      playerChar.update(dt);
      playerChar.root.position.set(state.x, state.y + hoverBob, state.z);
      playerChar.root.rotation.set(0, state.heading, 0);

      // Keep parked bike stationary in the world
      bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
      bikeMesh.rotation.set(0, state.bikeHeading, 0);
      markerRing.position.set(state.bikeX, 0.16, state.bikeZ);

      state.isSprinting = false;
      state.nearBike = false;
      state.nearBus = null;
      state.nearOjol = false;
    } else if (state.isMounted) {
      // === RIDING MOTORBIKE MODE ===
      const mode = SPEED_MODES[state.speedModeIdx];
      const maxSpd = keys.sprint ? mode.maxSpeed * 1.25 : mode.maxSpeed;
      const accel = keys.sprint ? mode.accel * 1.3 : mode.accel;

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
        } else if (state.speed > maxSpd) {
          // Smoothly bleed speed down when switching to a lower speed mode (e.g. Normal 65 -> Santai 38)
          const engineBrake = 5.2 * dt;
          state.speed = Math.max(maxSpd, state.speed - engineBrake);
        } else {
          // Smoothly accelerate up to the active mode's max speed ONLY while throttle is held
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
        // Coast smoothly down when throttle is released
        const drag = 5.2 * dt;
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

      // Smooth handlebar steering angle (wider lock at low speed, tighter at high speed)
      const maxSteer = THREE.MathUtils.lerp(0.36, 0.18, Math.min(1, Math.abs(state.speed) / 20));
      state.steerAngle = THREE.MathUtils.lerp(
        state.steerAngle,
        steerInput * maxSteer,
        Math.min(1, dt * 11),
      );
      bikeRig.steerPivot.rotation.y = state.steerAngle;

      // Spin both front and rear wheels matching exact ground distance traveled
      state.wheelSpin += (state.speed * dt) / bikeRig.wheelRadius;
      bikeRig.frontWheel.rotation.x = state.wheelSpin;
      bikeRig.rearWheel.rotation.x = state.wheelSpin;

      bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
      bikeMesh.rotation.set(0, state.bikeHeading, state.lean);
      bikeRig.setBrakeLight(braking);

      // Update seated animation first, then lock pelvis/hands/feet to bike anchors via Two-Bone IK
      playerChar.setLocomotion({ mode: 'sit', speed: state.speed });
      playerChar.update(dt);
      bikeMesh.updateMatrixWorld(true);
      playerChar.applyRidingIK(bikeRig);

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
    } else if (state.transportMode === 'foot') {
      // === ON-FOOT WALKING / SPRINTING MODE ===
      if (soundEngine) {
        soundEngine.updateEngine({ isMounted: false, speed: 0, isPlayMode: true });
      }

      const moveForward = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
      const moveStrafe = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      const moving = moveForward !== 0 || moveStrafe !== 0;

      state.isSprinting = moving && keys.sprint;
      const targetSpd = moving ? (keys.sprint ? 6.4 : 2.6) : 0;
      state.speed = THREE.MathUtils.lerp(state.speed, targetSpd, Math.min(1, dt * 11));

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

        // Advance stride phase proportional to real ground distance so footsteps sync with gait!
        const stepDist = state.isSprinting ? 1.275 : 0.76;
        state.walkPhase += (state.speed * dt) / stepDist;

        const stepIdx = Math.floor(state.walkPhase);
        if (stepIdx !== lastStepHalfCycle) {
          lastStepHalfCycle = stepIdx;
          if (soundEngine) {
            soundEngine.playFootstep({ isSprinting: state.isSprinting });
          }
        }
      }

      // Drive GLB AnimationMixer with smooth crossFade & speed-matched stride rate
      const locoMode =
        !moving && state.speed < 0.25 ? 'idle' : state.isSprinting || state.speed > 4.2 ? 'run' : 'walk';
      playerChar.setLocomotion({ mode: locoMode, speed: state.speed });
      playerChar.update(dt);

      // Keep feet grounded (vertical gait bob is handled inside the skeleton's pelvis track)
      playerChar.root.position.set(state.x, state.y, state.z);
      playerChar.root.rotation.set(0, state.heading, 0);

      // Keep parked bike & pulsing green ring at its parked spot
      bikeMesh.position.set(state.bikeX, state.bikeY, state.bikeZ);
      bikeMesh.rotation.set(0, state.bikeHeading, 0);
      markerRing.position.set(state.bikeX, 0.16, state.bikeZ);
      const pulse = 1 + Math.sin(performance.now() * 0.004) * 0.08;
      markerRing.scale.setScalar(pulse);

      // Check proximity to parked motorbike, boardable TransJakarta bus, and waiting Ojol
      state.nearBike = Math.hypot(state.x - state.bikeX, state.z - state.bikeZ) < 3.8;
      state.nearBus = providers.getNearestBoardableBus
        ? providers.getNearestBoardableBus(state.x, state.z)
        : null;
      const ojol = providers.ojolService;
      state.nearOjol = Boolean(
        ojol &&
          ojol.state.phase === 'waiting' &&
          Math.hypot(state.x - ojol.state.x, state.z - ojol.state.z) < 6.5,
      );
    }

    // Override position/pose if riding TransJakarta Bus or Ojol pillion!
    if (state.transportMode === 'bus') {
      const bus = providers.getBusByIndex ? providers.getBusByIndex(state.boardedBusIdx) : null;
      if (!bus) {
        dismountBus();
      } else {
        state.x = bus.x;
        state.y = bus.y ?? 0.08;
        state.z = bus.z;
        state.heading = Math.atan2(bus.ux || 0, bus.uz || 1);
        state.speed = bus.currentSpeed ?? bus.speed ?? 0;
        state.nearBike = false;
        state.nearBus = null;
        state.nearOjol = false;
        if (soundEngine) {
          soundEngine.updateEngine({ isMounted: false, speed: 0, isPlayMode: true });
        }
        if (!isDragging) {
          idleSinceMouse += dt;
          if (idleSinceMouse > 2.5 && Math.abs(state.speed) > 1.0) {
            state.camYawOffset = THREE.MathUtils.lerp(state.camYawOffset, 0, Math.min(1, dt * 1.8));
          }
        }
      }
    } else if (state.transportMode === 'ojol') {
      const ojol = providers.ojolService;
      if (!ojol || (ojol.state.phase !== 'riding' && ojol.state.phase !== 'waiting')) {
        dismountOjol({ depart: false });
      } else {
        state.x = ojol.state.x;
        state.y = ojol.state.y;
        state.z = ojol.state.z;
        state.heading = ojol.state.heading;
        state.speed = ojol.state.speed;
        state.nearBike = false;
        state.nearBus = null;
        state.nearOjol = false;
        playerChar.setLocomotion({ mode: 'sit', speed: state.speed });
        playerChar.update(dt);
        if (soundEngine) {
          soundEngine.updateEngine({ isMounted: true, speed: state.speed, maxSpeed: 22, isPlayMode: true });
        }
        if (!isDragging) {
          idleSinceMouse += dt;
          if (idleSinceMouse > 2.0 && Math.abs(state.speed) > 1.5) {
            state.camYawOffset = THREE.MathUtils.lerp(state.camYawOffset, 0, Math.min(1, dt * 2.2));
            state.camPitch = THREE.MathUtils.lerp(state.camPitch, 0.26, Math.min(1, dt * 2.0));
          }
        }
      }
    }

    // Camera positioning: special TransJakarta Bus interior/exterior POV vs standard chase orbit
    const camCfg = CAM_MODES[state.camModeIdx];
    const orbitYaw = state.heading + state.camYawOffset;

    if (state.transportMode === 'bus' && state.camModeIdx === 1) {
      // Interior window-seat passenger POV inside Bus TransJakarta!
      const fwdX = Math.sin(state.heading);
      const fwdZ = Math.cos(state.heading);
      const leftX = Math.cos(state.heading);
      const leftZ = -Math.sin(state.heading);
      desiredCamPos.set(
        state.x + fwdX * 1.4 + leftX * 0.72,
        state.y + 2.35,
        state.z + fwdZ * 1.4 + leftZ * 0.72,
      );
      desiredLookAt.set(
        desiredCamPos.x + Math.sin(orbitYaw) * 16,
        desiredCamPos.y - Math.sin(state.camPitch - 0.25) * 6,
        desiredCamPos.z + Math.cos(orbitYaw) * 16,
      );
    } else if (state.transportMode === 'bus') {
      // Cinematic exterior chase cam behind the 12m TransJakarta Bus
      const busDist = THREE.MathUtils.clamp(14.5 + state.camDistOffset, 9.5, 24.0);
      const horizDist = Math.cos(state.camPitch) * busDist;
      const vertHeight = Math.sin(state.camPitch) * busDist + 2.8;
      desiredCamPos.set(
        state.x - Math.sin(orbitYaw) * horizDist,
        state.y + vertHeight,
        state.z - Math.cos(orbitYaw) * horizDist,
      );
      desiredLookAt.set(
        state.x + Math.sin(orbitYaw) * 4.5,
        state.y + 2.4,
        state.z + Math.cos(orbitYaw) * 4.5,
      );
    } else {
      const ridingTwoWheel = state.isMounted || state.transportMode === 'ojol';
      const baseDist = ridingTwoWheel ? camCfg.dist : camCfg.dist * 0.85;
      const dist = THREE.MathUtils.clamp(
        baseDist + state.camDistOffset + (ridingTwoWheel ? Math.abs(state.speed) * 0.04 : 0),
        2.4,
        15.5,
      );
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
    }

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
    setTransportProviders,
    setDevMode,
    toggleMount,
    boardOjol,
    dismountOjol,
    getSpeedKmh: () => Math.round(Math.abs(state.speed) * 3.6),
    getSpeedModeLabel: () => {
      if (state.devMode) return 'Dev Mod · Terbang';
      if (state.transportMode === 'bus') return 'Bus TransJakarta';
      if (state.transportMode === 'ojol') return 'Ojol · Bonceng';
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
