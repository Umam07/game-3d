import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ROAD_ASSET_CATALOG } from './assets/roads/index.js';
import {
  BUILDING_ASSET_CATALOG,
  createYarsiMainTower,
  createYarsiWhiteWing,
  createRsYarsiTower,
  createYarsiParkingDeck,
  createKosanBuilding,
  createHalteYarsi,
} from './assets/buildings/index.js';
import { VEHICLE_ASSET_CATALOG } from './assets/vehicles/index.js';
import { STREETLIFE_ASSET_CATALOG } from './assets/streetlife/index.js';
import { loadYarsiGeoJson } from './world/osmProjection.js';
import { buildOsmRoads } from './world/osmRoads.js';
import { buildOsmBuildings } from './world/osmBuildings.js';
import { buildOsmTraffic } from './world/osmTraffic.js';
import { buildOsmStreetLife } from './world/osmStreetLife.js';
import { createPlayerMotorController, KOSAN_LOCATION } from './world/playerMotor.js';
import { createOjolService, OJOL_DESTINATIONS } from './world/ojolService.js';
import { createGpsNavigator, GPS_PRESETS } from './world/gpsNavigator.js';
import { createMinimap } from './ui/minimap.js';
import { createSoundEngine } from './audio/soundEngine.js';
import './styles.css';

const ALL_ASSETS = [
  ...BUILDING_ASSET_CATALOG,
  ...VEHICLE_ASSET_CATALOG,
  ...STREETLIFE_ASSET_CATALOG,
  ...ROAD_ASSET_CATALOG,
];

const container = document.getElementById('app');

// Renderer setup
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// Scene
const scene = new THREE.Scene();

// Camera (near=0.4 keeps close third-person motorbike POV crisp without clipping!)
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.4, 7000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 4;
controls.maxDistance = 5200;

// Procedural cloudy Jakarta sky dome
function makeSkyTexture(topHex, horizonHex, cloudAlpha = 0.35) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, horizonHex);
  grad.addColorStop(1, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (cloudAlpha > 0) {
    for (let i = 0; i < 42; i++) {
      const x = (i * 89 + 37) % 512;
      const y = 38 + ((i * 53) % 88);
      const rx = 28 + ((i * 31) % 62);
      const ry = 8 + ((i * 19) % 16);
      ctx.fillStyle = `rgba(255, 255, 255, ${cloudAlpha * (0.45 + (i % 4) * 0.14)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(4800, 24, 16), skyMat);
scene.add(skyDome);

// Lighting presets (Siang / Sore / Malam) — bright natural Jakarta daylight
const hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x8a8275, 1.45);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff2dd, 2.5);
sunLight.position.set(200, 300, 150);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 700;
const d = 140;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

const TIME_MODES = [
  {
    name: 'Siang',
    sky: 0x9bc7f5,
    skyTop: '#6da8e6',
    skyHorizon: '#d7e8f7',
    cloudAlpha: 0.42,
    fog: 0xcbe0f2,
    fogNear: 320,
    fogFar: 1700,
    sunColor: 0xfff2dd,
    sunIntensity: 2.5,
    sunPos: [200, 300, 150],
    hemiSky: 0xcfe4ff,
    hemiGround: 0x8a8275,
    hemiIntensity: 1.45,
  },
  {
    name: 'Sore',
    sky: 0xf4a261,
    skyTop: '#6a7ba2',
    skyHorizon: '#f6c192',
    cloudAlpha: 0.3,
    fog: 0xf6cba0,
    fogNear: 300,
    fogFar: 1600,
    sunColor: 0xffb36b,
    sunIntensity: 2.1,
    sunPos: [-220, 95, 130],
    hemiSky: 0xffdfc2,
    hemiGround: 0x6b5b4f,
    hemiIntensity: 0.95,
  },
  {
    name: 'Malam',
    sky: 0x0f172a,
    skyTop: '#060a14',
    skyHorizon: '#1e293b',
    cloudAlpha: 0.08,
    fog: 0x1e293b,
    fogNear: 260,
    fogFar: 1400,
    sunColor: 0x93c5fd,
    sunIntensity: 0.65,
    sunPos: [-120, 200, -140],
    hemiSky: 0x475569,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.55,
  },
];
let timeIndex = 0;

function applyTimeMode(idx) {
  const mode = TIME_MODES[idx];
  scene.background = new THREE.Color(mode.sky);
  if (skyMat.map) skyMat.map.dispose();
  skyMat.map = makeSkyTexture(mode.skyTop, mode.skyHorizon, mode.cloudAlpha);
  skyMat.needsUpdate = true;
  scene.fog = new THREE.Fog(mode.fog, mode.fogNear, mode.fogFar);
  sunLight.color.setHex(mode.sunColor);
  sunLight.intensity = mode.sunIntensity;
  sunLight.position.set(...mode.sunPos);
  hemiLight.color.setHex(mode.hemiSky);
  hemiLight.groundColor.setHex(mode.hemiGround);
  hemiLight.intensity = mode.hemiIntensity;
  document.getElementById('btn-time').textContent = mode.name;
}
applyTimeMode(0);

// View groups — Stage A: Real OSM road network from /data/yarsi.geojson
const networkGroup = new THREE.Group();
networkGroup.name = 'osm_world_network';
scene.add(networkGroup);

// Place cohesive Universitas YARSI & RS YARSI campus complex tightly together
// matching real-life aerial layout (left: White Wing, center: Terracotta Main Tower,
// tucked behind gap: White Parking Deck, right: Blue-White RS YARSI with helipad)
const YARSI_ROT_Y = Math.PI + 0.428;
const campusGroup = new THREE.Group();
campusGroup.name = 'yarsi_real_campus_group';
campusGroup.position.set(-135, 0, 398);
campusGroup.rotation.y = YARSI_ROT_Y;
networkGroup.add(campusGroup);

// Shared campus asphalt/plaza base underneath the tightly grouped towers
const campusPlaza = new THREE.Mesh(
  new THREE.BoxGeometry(126, 0.25, 48),
  new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.92 }),
);
campusPlaza.position.set(10, 0.06, -1);
campusPlaza.receiveShadow = true;
campusGroup.add(campusPlaza);

// 1) Left (East side): Sayap Putih UNIVERSITAS YARSI — snug against main tower
const yarsiEast = createYarsiWhiteWing({ width: 22, depth: 24, height: 37 });
yarsiEast.position.set(-30.5, 0, 0.5);
campusGroup.add(yarsiEast);

// 2) Center: Menara Utama UNIVERSITAS YARSI (terracotta arches + drop-off canopy)
const yarsiMain = createYarsiMainTower({ width: 36, depth: 24, height: 38 });
yarsiMain.position.set(0, 0, 0);
campusGroup.add(yarsiMain);

// 3) Tucked between Main Tower & RS YARSI (recessed behind narrow driveway): Gedung Parkir
const yarsiParking = createYarsiParkingDeck({ width: 20, depth: 22, height: 24 });
yarsiParking.position.set(25, 0, -4.5);
campusGroup.add(yarsiParking);

// 4) Right (West side): RS YARSI (blue-white tower with rooftop helipad)
const rsYarsi = createRsYarsiTower({ width: 34, depth: 26, height: 46 });
rsYarsi.position.set(50, 0, -0.5);
campusGroup.add(rsYarsi);

// Hand-built 2-story Kosan Mahasiswa on Jl. Cempaka Putih Tengah I (starting point!)
const kosanBuilding = createKosanBuilding({ width: 16, depth: 10, height: 7.4 });
kosanBuilding.position.set(KOSAN_LOCATION.x, 0, KOSAN_LOCATION.z);
kosanBuilding.rotation.y = KOSAN_LOCATION.rotY;
networkGroup.add(kosanBuilding);

// Halte TransJakarta "Halte YARSI" centered in the 6.72m median island between Eastbound & Westbound Busway Koridor 2
const HALTE_YARSI_BUS_STOPS = [
  { x: -162.39, z: 331.28, dwellTime: 5.0 }, // Eastbound Busway Koridor 2 (sisi +Z halte)
  { x: -159.45, z: 337.32, dwellTime: 5.0 }, // Westbound Busway Koridor 2 (sisi -Z halte)
];
const halteYarsi = createHalteYarsi();
halteYarsi.position.set(-160.92, 0.08, 334.3);
halteYarsi.rotation.y = Math.atan2(-0.438, -0.899); // Parallel to Busway Koridor 2 & Universitas YARSI
networkGroup.add(halteYarsi);

// Procedural Web Audio engine (motor RPM, klakson, langkah jalan/lari)
const soundEngine = createSoundEngine();

// Playable on-foot + motorbike + TransJakarta + Ojol controller + real-time GPS minimap
const playerMotor = createPlayerMotorController(renderer.domElement, soundEngine);
networkGroup.add(playerMotor.group);
const ojolService = createOjolService(soundEngine);
networkGroup.add(ojolService.group);
playerMotor.setTransportProviders({ ojolService });

const gpsNavigator = createGpsNavigator();
networkGroup.add(gpsNavigator.group);
gpsNavigator.startMission(0, playerMotor.state.x, playerMotor.state.z);

const minimap = createMinimap(document.getElementById('minimap-canvas'));
let getTrafficPositions = () => [];

// Aim free-camera straight at the tight 3-tower front skyline from across Jl. Letjen Suprapto
let osmCameraTarget = [-138, 18, 398];
let osmCameraPos = [-205, 68, 225];

loadYarsiGeoJson()
  .then((geoJson) => {
    const osmRoads = buildOsmRoads(geoJson);
    networkGroup.add(osmRoads.group);
    networkGroup.userData.roadPolylines = osmRoads.roadPolylines;
    networkGroup.userData.osmStats = osmRoads.stats;
    minimap.setRoads(osmRoads.roadPolylines);
    ojolService.setRoads(osmRoads.roadPolylines);
    gpsNavigator.setRoads(osmRoads.roadPolylines, playerMotor.state.x, playerMotor.state.z);

    const osmBuildings = buildOsmBuildings(geoJson);
    networkGroup.add(osmBuildings.group);
    networkGroup.userData.buildingStats = osmBuildings.stats;

    const osmTraffic = buildOsmTraffic(osmRoads.roadPolylines, {
      busStops: HALTE_YARSI_BUS_STOPS,
    });
    networkGroup.add(osmTraffic.group);
    networkGroup.userData.trafficStats = osmTraffic.stats;
    getTrafficPositions = osmTraffic.getPositions;
    playerMotor.setTransportProviders({
      getNearestBoardableBus: osmTraffic.getNearestBoardableBus,
      getBusByIndex: osmTraffic.getBusByIndex,
      ojolService,
    });

    const osmStreetLife = buildOsmStreetLife(osmRoads.roadPolylines);
    networkGroup.add(osmStreetLife.group);
    networkGroup.userData.streetLifeStats = osmStreetLife.stats;

    networkGroup.userData.updateTraffic = (dt) => {
      osmTraffic.update(dt);
      osmStreetLife.update(dt);
      if (halteYarsi.userData.updatePassengers) {
        halteYarsi.userData.updatePassengers(dt, osmTraffic.isBusStoppedAtHalte());
      }
    };

    if (currentMode === 'network') {
      focusCamera(osmCameraPos, osmCameraTarget);
    }

    window.__OSM_STATS__ = {
      roads: osmRoads.stats,
      buildings: osmBuildings.stats,
      traffic: osmTraffic.stats,
      streetLife: osmStreetLife.stats,
      drawCalls: renderer.info.render.calls,
    };
  })
  .catch((err) => {
    console.error('[OSM] Gagal memuat /data/yarsi.geojson:', err);
  });

const catalogGroup = new THREE.Group();
catalogGroup.visible = false;
scene.add(catalogGroup);

// Build grid floor for catalog mode
const catalogFloor = new THREE.GridHelper(180, 36, 0x64748b, 0x334155);
catalogFloor.position.y = -0.14;
catalogGroup.add(catalogFloor);

// Build single asset showcase group
const isolateGroup = new THREE.Group();
isolateGroup.visible = false;
scene.add(isolateGroup);

const isolateGrid = new THREE.GridHelper(40, 20, 0xfacc15, 0x475569);
isolateGrid.position.y = -0.14;
isolateGroup.add(isolateGrid);

// Build all catalog items in a neat grid inside catalogGroup
const cols = 5;
const spacingX = 48;
const spacingZ = 42;
const catalogEntries = [];

ALL_ASSETS.forEach((item, index) => {
  const col = index % cols;
  const row = Math.floor(index / cols);
  const meshGroup = item.build();
  const x = (col - (cols - 1) / 2) * spacingX;
  const z = (row - (Math.ceil(ALL_ASSETS.length / cols) - 1) / 2) * spacingZ;
  meshGroup.position.set(x, 0, z);
  if (item.id === 'bldg_yarsi_complex') {
    meshGroup.scale.setScalar(0.55);
  }
  catalogGroup.add(meshGroup);

  // Small label sprite above each tile in catalog grid
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 368, 64, 16);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.name, 192, 40);

  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true }));
  sprite.scale.set(11, 2.3, 1);
  sprite.position.set(x, 7.6, z);
  catalogGroup.add(sprite);

  catalogEntries.push(item);
});

// UI Elements
const btnRide = document.getElementById('btn-ride');
const btnNetwork = document.getElementById('btn-network');
const btnDevMod = document.getElementById('btn-devmod');
const devmodBadge = document.getElementById('devmod-badge');
const devmodCoords = document.getElementById('devmod-coords');
const btnCatalog = document.getElementById('btn-catalog');
const catalogPanel = document.getElementById('catalog-panel');
const assetListEl = document.getElementById('asset-list');
const inspectorCard = document.getElementById('inspector-card');
const minimapHud = document.getElementById('minimap-hud');
const legendRide = document.getElementById('legend-ride');
const legendOrbit = document.getElementById('legend-orbit');
const speedValueEl = document.getElementById('speed-value');
const speedModeLabelEl = document.getElementById('speed-mode-label');
const btnSpeedMode = document.getElementById('btn-speed-mode');
const btnPov = document.getElementById('btn-pov');
const btnGridAll = document.getElementById('btn-grid-all');
const btnBackGrid = document.getElementById('btn-back-grid');
const btnTime = document.getElementById('btn-time');
const btnReset = document.getElementById('btn-reset');

let currentMode = 'ride'; // 'ride' | 'network' | 'catalog' | 'isolate'
let selectedAssetId = null;

function focusCamera(pos, target) {
  camera.position.set(...pos);
  controls.target.set(...target);
  controls.update();
}

function showRideMode() {
  currentMode = 'ride';
  selectedAssetId = null;
  playerMotor.setDevMode(false);
  networkGroup.visible = true;
  catalogGroup.visible = false;
  isolateGroup.visible = false;
  controls.enabled = false;
  btnRide.classList.add('active');
  btnNetwork.classList.remove('active');
  if (btnDevMod) btnDevMod.classList.remove('active');
  btnCatalog.classList.remove('active');
  if (devmodBadge) devmodBadge.classList.add('hidden');
  catalogPanel.classList.add('hidden');
  inspectorCard.classList.add('hidden');
  minimapHud.classList.remove('hidden');
  legendRide.classList.remove('hidden');
  legendOrbit.classList.add('hidden');
}

function showDevMode() {
  const alreadyDev = currentMode === 'ride' && playerMotor.state.devMode;
  if (alreadyDev) {
    showRideMode();
    return;
  }
  currentMode = 'ride';
  selectedAssetId = null;
  networkGroup.visible = true;
  catalogGroup.visible = false;
  isolateGroup.visible = false;
  controls.enabled = false;
  playerMotor.setDevMode(true);
  btnRide.classList.remove('active');
  btnNetwork.classList.remove('active');
  if (btnDevMod) btnDevMod.classList.add('active');
  btnCatalog.classList.remove('active');
  if (devmodBadge) devmodBadge.classList.remove('hidden');
  catalogPanel.classList.add('hidden');
  inspectorCard.classList.add('hidden');
  minimapHud.classList.remove('hidden');
  legendRide.classList.remove('hidden');
  legendOrbit.classList.add('hidden');
}

function showNetworkMode() {
  currentMode = 'network';
  selectedAssetId = null;
  playerMotor.setDevMode(false);
  networkGroup.visible = true;
  catalogGroup.visible = false;
  isolateGroup.visible = false;
  controls.enabled = true;
  btnRide.classList.remove('active');
  btnNetwork.classList.add('active');
  if (btnDevMod) btnDevMod.classList.remove('active');
  btnCatalog.classList.remove('active');
  if (devmodBadge) devmodBadge.classList.add('hidden');
  catalogPanel.classList.add('hidden');
  inspectorCard.classList.add('hidden');
  minimapHud.classList.remove('hidden');
  legendRide.classList.add('hidden');
  legendOrbit.classList.remove('hidden');
  focusCamera(osmCameraPos, osmCameraTarget);
}

function showCatalogGridMode() {
  currentMode = 'catalog';
  selectedAssetId = null;
  playerMotor.setDevMode(false);
  networkGroup.visible = false;
  catalogGroup.visible = true;
  isolateGroup.visible = false;
  controls.enabled = true;
  btnRide.classList.remove('active');
  btnNetwork.classList.remove('active');
  if (btnDevMod) btnDevMod.classList.remove('active');
  btnCatalog.classList.add('active');
  if (devmodBadge) devmodBadge.classList.add('hidden');
  catalogPanel.classList.remove('hidden');
  inspectorCard.classList.add('hidden');
  minimapHud.classList.add('hidden');
  legendRide.classList.add('hidden');
  legendOrbit.classList.remove('hidden');
  renderAssetList();
  focusCamera([-32, 148, 178], [-32, 0, 8]);
}

function showIsolateAsset(asset) {
  currentMode = 'isolate';
  selectedAssetId = asset.id;
  networkGroup.visible = false;
  catalogGroup.visible = false;
  isolateGroup.visible = true;
  controls.enabled = true;

  // Clear previous isolated mesh (keep grid helper at index 0)
  while (isolateGroup.children.length > 1) {
    isolateGroup.remove(isolateGroup.children[1]);
  }
  const instance = asset.build();
  isolateGroup.add(instance);

  document.getElementById('insp-category').textContent = asset.category;
  document.getElementById('insp-size').textContent = asset.size;
  document.getElementById('insp-name').textContent = asset.name;
  document.getElementById('insp-desc').textContent = asset.desc;
  document.getElementById('insp-id').textContent = asset.id;
  inspectorCard.classList.remove('hidden');
  catalogPanel.classList.remove('hidden');
  minimapHud.classList.add('hidden');
  renderAssetList();

  const d = asset.cameraDist || 22;
  const targetY = asset.category === 'Gedung Kampus' && asset.id !== 'bldg_yarsi_canopy' ? 12 : 1.2;
  focusCamera([d * 0.78, targetY + d * 0.38, d * 0.92], [0, targetY, 0]);
}

function renderAssetList() {
  assetListEl.innerHTML = '';
  for (const item of ALL_ASSETS) {
    const btn = document.createElement('button');
    btn.className = `asset-item ${selectedAssetId === item.id ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="item-title">
        <span>${item.name}</span>
      </div>
      <div class="item-meta">${item.category} · ${item.size}</div>
    `;
    btn.addEventListener('click', () => showIsolateAsset(item));
    assetListEl.appendChild(btn);
  }
}

// Wire buttons
btnRide.addEventListener('click', showRideMode);
btnNetwork.addEventListener('click', showNetworkMode);
if (btnDevMod) {
  btnDevMod.addEventListener('click', () => {
    showDevMode();
    btnDevMod.blur();
  });
}
btnCatalog.addEventListener('click', showCatalogGridMode);
btnGridAll.addEventListener('click', showCatalogGridMode);
btnBackGrid.addEventListener('click', showCatalogGridMode);
btnSpeedMode.addEventListener('click', () => playerMotor.cycleSpeedMode());
btnPov.addEventListener('click', () => playerMotor.cycleCamMode());

btnTime.addEventListener('click', () => {
  timeIndex = (timeIndex + 1) % TIME_MODES.length;
  applyTimeMode(timeIndex);
});

btnReset.addEventListener('click', () => {
  if (currentMode === 'ride') playerMotor.resetPosition();
  else if (currentMode === 'network') showNetworkMode();
  else if (currentMode === 'catalog') showCatalogGridMode();
  else if (selectedAssetId) {
    const found = ALL_ASSETS.find((a) => a.id === selectedAssetId);
    if (found) showIsolateAsset(found);
  }
});

const btnTraffic = document.getElementById('btn-traffic');
let trafficRunning = true;
btnTraffic.addEventListener('click', () => {
  trafficRunning = !trafficRunning;
  btnTraffic.textContent = trafficRunning ? 'Traffic: Jalan' : 'Traffic: Jeda';
});

const btnSound = document.getElementById('btn-sound');
btnSound.addEventListener('click', () => {
  soundEngine.unlock();
  const nextMuted = !soundEngine.isMuted();
  soundEngine.setMuted(nextMuted);
  btnSound.textContent = nextMuted ? 'Sound: Bisu' : 'Sound: Nyala';
  btnSound.blur();
});

const btnHorn = document.getElementById('btn-horn');
btnHorn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  soundEngine.setHorn(true);
});
const releaseHornBtn = () => {
  soundEngine.setHorn(false);
  btnHorn.blur();
};
btnHorn.addEventListener('pointerup', releaseHornBtn);
btnHorn.addEventListener('pointerleave', releaseHornBtn);
btnHorn.addEventListener('pointercancel', releaseHornBtn);

const interactPrompt = document.getElementById('interact-prompt');
interactPrompt.addEventListener('click', () => {
  playerMotor.toggleMount();
  interactPrompt.blur();
});

// Ojol destination menu & live transit banner
const btnOjol = document.getElementById('btn-ojol');
const ojolMenu = document.getElementById('ojol-menu');
const btnCloseOjol = document.getElementById('btn-close-ojol');
const ojolDestList = document.getElementById('ojol-dest-list');
const transitBanner = document.getElementById('transit-banner');
const transitDot = document.getElementById('transit-dot');
const transitText = document.getElementById('transit-text');
const btnCancelOjol = document.getElementById('btn-cancel-ojol');

let ojolMenuOpen = false;
function setOjolMenuOpen(open) {
  ojolMenuOpen = Boolean(open);
  if (ojolMenu) ojolMenu.classList.toggle('hidden', !ojolMenuOpen);
}

if (ojolDestList) {
  for (const dest of OJOL_DESTINATIONS) {
    const btn = document.createElement('button');
    btn.className = 'ojol-dest-btn';
    btn.innerHTML = `<strong>${dest.label}</strong><span>${dest.sub}</span>`;
    btn.addEventListener('click', () => {
      soundEngine.unlock();
      if (playerMotor.state.transportMode === 'foot') {
        ojolService.summon(playerMotor.state.x, playerMotor.state.z, playerMotor.state.heading, dest);
      }
      setOjolMenuOpen(false);
      btn.blur();
    });
    ojolDestList.appendChild(btn);
  }
}

if (btnOjol) {
  btnOjol.addEventListener('click', () => {
    soundEngine.unlock();
    if (playerMotor.state.transportMode === 'foot') {
      setOjolMenuOpen(!ojolMenuOpen);
    }
    btnOjol.blur();
  });
}
if (btnCloseOjol) {
  btnCloseOjol.addEventListener('click', () => {
    setOjolMenuOpen(false);
    btnCloseOjol.blur();
  });
}
if (btnCancelOjol) {
  btnCancelOjol.addEventListener('click', () => {
    ojolService.cancel();
    btnCancelOjol.blur();
  });
}

// Mission & GPS Tracker HUD elements
const missionCard = document.getElementById('mission-card');
const missionTag = document.getElementById('mission-tag');
const missionTimerEl = document.getElementById('mission-timer');
const missionTitleEl = document.getElementById('mission-title');
const missionDistEl = document.getElementById('mission-dist');
const btnClearGps = document.getElementById('btn-clear-gps');
const btnMissionNext = document.getElementById('btn-mission-next');
const missionToast = document.getElementById('mission-toast');
const toastTitleEl = document.getElementById('toast-title');
const toastSubEl = document.getElementById('toast-sub');
const btnToastNext = document.getElementById('btn-toast-next');
const bigmapGpsPresets = document.getElementById('bigmap-gps-presets');

let pendingNextMissionIdx = 1;
let toastHideTimer = null;

function formatTimeSec(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function showArrivalToast({ target, wasMission, remainingSec, nextMissionIdx, nextMission }) {
  if (!missionToast) return;
  pendingNextMissionIdx = nextMissionIdx;
  toastTitleEl.textContent = `Sampai di ${target.label}!`;
  if (wasMission) {
    toastSubEl.textContent =
      remainingSec > 0
        ? `Tepat waktu · Sisa ${formatTimeSec(remainingSec)} · Berikutnya: ${nextMission.label}`
        : `Tiba di tujuan · Berikutnya: ${nextMission.label}`;
  } else {
    toastSubEl.textContent = `Kamu tiba di tujuan GPS · Lanjut ke ${nextMission.label}?`;
  }
  btnToastNext.textContent = `Ke ${nextMission.label}`;
  missionToast.classList.remove('hidden');
  if (toastHideTimer) clearTimeout(toastHideTimer);
  toastHideTimer = setTimeout(() => {
    missionToast.classList.add('hidden');
  }, 8500);
}

if (btnToastNext) {
  btnToastNext.addEventListener('click', () => {
    gpsNavigator.startMission(pendingNextMissionIdx, playerMotor.state.x, playerMotor.state.z);
    missionToast.classList.add('hidden');
    btnToastNext.blur();
  });
}

if (btnClearGps) {
  btnClearGps.addEventListener('click', () => {
    gpsNavigator.clear();
    btnClearGps.blur();
  });
}

if (btnMissionNext) {
  btnMissionNext.addEventListener('click', () => {
    const nextIdx = gpsNavigator.state.active ? (gpsNavigator.state.missionIdx + 1) % GPS_PRESETS.length : 0;
    gpsNavigator.startMission(nextIdx, playerMotor.state.x, playerMotor.state.z);
    btnMissionNext.blur();
  });
}

// Wide overview map overlay toggled via [M] key or clicking minimap
const bigmapOverlay = document.getElementById('bigmap-overlay');
const bigmapCanvas = document.getElementById('bigmap-canvas');
const btnCloseBigmap = document.getElementById('btn-close-bigmap');
const btnMapZoomIn = document.getElementById('btn-map-zoom-in');
const btnMapZoomOut = document.getElementById('btn-map-zoom-out');
const bigmapZoomLabel = document.getElementById('bigmap-zoom-label');
const bigmapDistEl = document.getElementById('bigmap-dist');
const bigmapStatusEl = document.getElementById('bigmap-status');
const minimapBox = document.getElementById('minimap-box');
let bigmapOpen = false;
let bigmapZoom = 1.0;

function renderBigmapPresetButtons() {
  if (!bigmapGpsPresets) return;
  bigmapGpsPresets.innerHTML = '';
  GPS_PRESETS.forEach((preset, idx) => {
    const btn = document.createElement('button');
    const isActive = gpsNavigator.state.active && gpsNavigator.state.target?.id === preset.id;
    btn.className = `gps-preset-btn ${isActive ? 'active' : ''}`;
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      gpsNavigator.startMission(idx, playerMotor.state.x, playerMotor.state.z);
      renderBigmapPresetButtons();
      minimap.drawExpanded(bigmapCanvas, playerMotor.state, getTrafficPositions(), {
        zoom: bigmapZoom,
        gpsState: gpsNavigator.state,
      });
      btn.blur();
    });
    bigmapGpsPresets.appendChild(btn);
  });
}
renderBigmapPresetButtons();

function setBigmapZoom(next) {
  bigmapZoom = THREE.MathUtils.clamp(next, 0.55, 2.2);
  if (bigmapZoomLabel) bigmapZoomLabel.textContent = `${Math.round(bigmapZoom * 100)}%`;
}

function setBigmapOpen(open) {
  bigmapOpen = Boolean(open);
  bigmapOverlay.classList.toggle('hidden', !bigmapOpen);
  if (bigmapOpen) {
    setOjolMenuOpen(false);
    renderBigmapPresetButtons();
    minimap.drawExpanded(bigmapCanvas, playerMotor.state, getTrafficPositions(), {
      zoom: bigmapZoom,
      gpsState: gpsNavigator.state,
    });
  }
}

minimapBox.addEventListener('click', () => setBigmapOpen(!bigmapOpen));
btnCloseBigmap.addEventListener('click', () => {
  setBigmapOpen(false);
  btnCloseBigmap.blur();
});
if (btnMapZoomIn) {
  btnMapZoomIn.addEventListener('click', () => {
    setBigmapZoom(bigmapZoom + 0.25);
    btnMapZoomIn.blur();
  });
}
if (btnMapZoomOut) {
  btnMapZoomOut.addEventListener('click', () => {
    setBigmapZoom(bigmapZoom - 0.25);
    btnMapZoomOut.blur();
  });
}
bigmapCanvas.addEventListener('click', (e) => {
  if (!bigmapOpen) return;
  const worldPt = minimap.screenToWorld(bigmapCanvas, e.clientX, e.clientY, playerMotor.state, {
    zoom: bigmapZoom,
  });
  gpsNavigator.setCustomWaypoint(worldPt.x, worldPt.z, playerMotor.state.x, playerMotor.state.z);
  renderBigmapPresetButtons();
  minimap.drawExpanded(bigmapCanvas, playerMotor.state, getTrafficPositions(), {
    zoom: bigmapZoom,
    gpsState: gpsNavigator.state,
  });
});
bigmapCanvas.addEventListener(
  'wheel',
  (e) => {
    if (!bigmapOpen) return;
    e.preventDefault();
    setBigmapZoom(bigmapZoom + (e.deltaY < 0 ? 0.15 : -0.15));
  },
  { passive: false },
);
bigmapOverlay.addEventListener('click', (e) => {
  if (e.target === bigmapOverlay) setBigmapOpen(false);
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = (e.key || '').toLowerCase();
  if (e.code === 'KeyM' || k === 'm') {
    if (networkGroup.visible) {
      e.preventDefault();
      setBigmapOpen(!bigmapOpen);
    }
  } else if (e.code === 'KeyG' || k === 'g') {
    if (networkGroup.visible && currentMode === 'ride' && playerMotor.state.transportMode === 'foot') {
      e.preventDefault();
      setOjolMenuOpen(!ojolMenuOpen);
    }
  } else if (e.code === 'Escape') {
    if (bigmapOpen) setBigmapOpen(false);
    if (ojolMenuOpen) setOjolMenuOpen(false);
  }
});

// Start directly in Main (Kosan) on-foot mode!
showRideMode();

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Render loop
const clock = new THREE.Clock();
let audioTimer = 0;
let lastLegendKey = '';

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (trafficRunning && networkGroup.visible && networkGroup.userData.updateTraffic) {
    networkGroup.userData.updateTraffic(dt);
  }

  if (networkGroup.visible) {
    ojolService.update(dt, {
      onTripComplete: () => {
        playerMotor.dismountOjol({ depart: false });
      },
    });
  }

  const isRiding = currentMode === 'ride';
  playerMotor.update(dt, camera, sunLight, isRiding);

  if (networkGroup.visible) {
    gpsNavigator.update(dt, playerMotor.state, {
      onArrive: (info) => {
        showArrivalToast(info);
        renderBigmapPresetButtons();
      },
    });
  }

  if (!isRiding) {
    controls.update();
  }

  // Keep sky dome centered around camera
  skyDome.position.copy(camera.position);

  // Update speedometer, interaction prompt, transit banner, mission tracker & 60 FPS GPS minimap
  if (networkGroup.visible) {
    const speedKmh = playerMotor.getSpeedKmh();
    speedValueEl.textContent = speedKmh;
    speedModeLabelEl.textContent = playerMotor.getSpeedModeLabel();

    const tMode = playerMotor.state.transportMode;
    const oPhase = ojolService.state.phase;

    if (tMode !== 'foot' && ojolMenuOpen) {
      setOjolMenuOpen(false);
    }

    if (isRiding) {
      if (btnOjol) {
        btnOjol.classList.toggle('hidden', tMode !== 'foot');
      }

      // Mission & GPS tracker card update
      if (missionCard) {
        missionCard.classList.remove('hidden');
        const gs = gpsNavigator.state;
        if (gs.active && gs.target) {
          missionTag.textContent = gs.isMission ? 'MISI KULIAH' : 'NAVIGASI GPS';
          missionTitleEl.textContent = gs.target.missionTitle || gs.target.label;
          missionDistEl.textContent = `${Math.round(gs.routeDistance)} m`;
          if (gs.isMission) {
            missionTimerEl.textContent = formatTimeSec(gs.timeRemaining);
            missionTimerEl.classList.remove('hidden');
          } else {
            missionTimerEl.classList.add('hidden');
          }
          btnClearGps.classList.remove('hidden');
          btnMissionNext.textContent = 'Ganti Tujuan';
        } else {
          missionTag.textContent = 'EKSPLORASI BEBAS';
          missionTitleEl.textContent = 'Pilih tujuan di Peta [M]';
          missionDistEl.textContent = `YARSI ${minimap.getDistanceToYarsi(playerMotor.state)} m`;
          missionTimerEl.classList.add('hidden');
          btnClearGps.classList.add('hidden');
          btnMissionNext.textContent = 'Mulai Misi';
        }
      }

      let legendKey = tMode;
      if (playerMotor.state.devMode) {
        interactPrompt.classList.add('hidden');
        btnHorn.classList.add('hidden');
        if (btnOjol) btnOjol.classList.add('hidden');
        legendKey = 'devmod';
        if (devmodBadge) devmodBadge.classList.remove('hidden');
        if (devmodCoords) {
          devmodCoords.textContent = `Dev Mod · Tinggi ${playerMotor.state.y.toFixed(1)} m · X:${Math.round(playerMotor.state.x)} Z:${Math.round(playerMotor.state.z)}`;
        }
      } else if (tMode === 'bus') {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.innerHTML = 'Tekan <kbd>E</kbd> untuk Turun Bus TransJakarta';
        interactPrompt.classList.remove('hidden');
        btnHorn.classList.add('hidden');
        legendKey = 'bus';
      } else if (tMode === 'ojol') {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.innerHTML = 'Tekan <kbd>E</kbd> untuk Turun Ojol';
        interactPrompt.classList.remove('hidden');
        btnHorn.classList.add('hidden');
        legendKey = 'ojol';
      } else if (tMode === 'bike') {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.innerHTML = 'Tekan <kbd>E</kbd> untuk Turun Motor';
        interactPrompt.classList.remove('hidden');
        btnHorn.classList.remove('hidden');
        legendKey = 'bike';
      } else if (playerMotor.state.nearOjol) {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.innerHTML = 'Tekan <kbd>E</kbd> untuk Naik Ojol';
        interactPrompt.classList.remove('hidden');
        btnHorn.classList.add('hidden');
        legendKey = 'foot_prompt';
      } else if (playerMotor.state.nearBus) {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.innerHTML = 'Tekan <kbd>E</kbd> untuk Naik Bus TransJakarta';
        interactPrompt.classList.remove('hidden');
        btnHorn.classList.add('hidden');
        legendKey = 'foot_prompt';
      } else if (playerMotor.state.nearBike) {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.innerHTML = 'Tekan <kbd>E</kbd> untuk Naik Motor';
        interactPrompt.classList.remove('hidden');
        btnHorn.classList.add('hidden');
        legendKey = 'foot_prompt';
      } else {
        if (devmodBadge) devmodBadge.classList.add('hidden');
        interactPrompt.classList.add('hidden');
        btnHorn.classList.add('hidden');
        legendKey = 'foot';
      }

      if (legendKey !== lastLegendKey) {
        lastLegendKey = legendKey;
        if (legendKey === 'devmod') {
          legendRide.innerHTML =
            '<span><strong>WASD</strong> Terbang</span><span><strong>Spasi/E</strong> Naik</span><span><strong>Q/Ctrl</strong> Turun</span><span><strong>Shift</strong> Cepat</span><span><strong>Mouse</strong> Kamera</span>';
        } else if (legendKey === 'bike') {
          legendRide.innerHTML =
            '<span><strong>WASD</strong> Kendarai</span><span><strong>Mouse</strong> Kamera</span><span><strong>M</strong> Peta</span><span><strong>H</strong> Klakson</span><span><strong>Spasi</strong> Rem</span>';
        } else if (legendKey === 'bus') {
          legendRide.innerHTML =
            '<span><strong>Mouse</strong> Lihat Sekitar</span><span><strong>C</strong> POV Dalam/Luar</span><span><strong>M</strong> Peta</span><span><strong>E</strong> Turun Bus</span>';
        } else if (legendKey === 'ojol') {
          legendRide.innerHTML =
            '<span><strong>Mouse</strong> Kamera</span><span><strong>C</strong> POV</span><span><strong>M</strong> Peta</span><span><strong>E</strong> Turun Ojol</span>';
        } else {
          legendRide.innerHTML =
            '<span><strong>WASD</strong> Jalan</span><span><strong>Shift</strong> Lari</span><span><strong>G</strong> Panggil Ojol</span><span><strong>M</strong> Peta</span>';
        }
      }

      // Live transit banner for TransJakarta Bus & Ojol
      if (transitBanner) {
        if (tMode === 'bus') {
          const povTxt = playerMotor.state.camModeIdx === 1 ? 'POV Jendela' : 'POV Luar';
          transitBanner.classList.remove('hidden');
          transitDot.classList.add('bus');
          transitText.textContent = `Bus TransJakarta · Koridor 2 (${povTxt} · tekan C)`;
          btnCancelOjol.classList.add('hidden');
        } else if (tMode === 'ojol' && ojolService.state.destination) {
          const rem = Math.max(0, Math.round(ojolService.state.remainingDist));
          transitBanner.classList.remove('hidden');
          transitDot.classList.remove('bus');
          transitText.textContent = `Ojol menuju ${ojolService.state.destination.label} · ${rem} m`;
          btnCancelOjol.classList.add('hidden');
        } else if (oPhase === 'approaching') {
          const d = Math.round(
            Math.hypot(ojolService.state.x - playerMotor.state.x, ojolService.state.z - playerMotor.state.z),
          );
          transitBanner.classList.remove('hidden');
          transitDot.classList.remove('bus');
          transitText.textContent = `Driver Ojol menuju lokasimu · ${d} m`;
          btnCancelOjol.classList.remove('hidden');
        } else if (oPhase === 'waiting') {
          transitBanner.classList.remove('hidden');
          transitDot.classList.remove('bus');
          transitText.textContent = `Ojol sudah tiba! Tekan E untuk naik ke ${ojolService.state.destination?.label || 'tujuan'}`;
          btnCancelOjol.classList.remove('hidden');
        } else {
          transitBanner.classList.add('hidden');
        }
      }
    } else {
      interactPrompt.classList.add('hidden');
      btnHorn.classList.add('hidden');
      if (btnOjol) btnOjol.classList.add('hidden');
      if (transitBanner) transitBanner.classList.add('hidden');
      if (missionCard) missionCard.classList.add('hidden');
      setOjolMenuOpen(false);
    }

    // 60 FPS lag-free minimap & expanded map rendering (single offscreen drawImage blit!)
    const trafficPos = getTrafficPositions();
    minimap.draw(playerMotor.state, trafficPos, gpsNavigator.state);
    if (bigmapOpen) {
      minimap.drawExpanded(bigmapCanvas, playerMotor.state, trafficPos, {
        zoom: bigmapZoom,
        gpsState: gpsNavigator.state,
      });
      if (bigmapDistEl) bigmapDistEl.textContent = `YARSI: ${minimap.getDistanceToYarsi(playerMotor.state)} m`;
      if (bigmapStatusEl) {
        bigmapStatusEl.textContent =
          tMode === 'bus'
            ? `Bus TransJakarta · ${speedKmh} km/j`
            : tMode === 'ojol'
              ? `Ojol · ${speedKmh} km/j`
              : tMode === 'bike'
                ? `Motor · ${speedKmh} km/j`
                : playerMotor.state.isSprinting
                  ? 'Lari'
                  : 'Jalan Kaki';
      }
    }

    audioTimer += dt;
    if (audioTimer >= 0.05) {
      audioTimer = 0;
      const lx = isRiding ? playerMotor.state.x : camera.position.x;
      const lz = isRiding ? playerMotor.state.z : camera.position.z;
      soundEngine.updateTrafficSound(lx, lz, trafficPos, trafficRunning);
    }
  } else {
    interactPrompt.classList.add('hidden');
    btnHorn.classList.add('hidden');
    if (btnOjol) btnOjol.classList.add('hidden');
    if (transitBanner) transitBanner.classList.add('hidden');
    if (missionCard) missionCard.classList.add('hidden');
    setOjolMenuOpen(false);
    soundEngine.updateTrafficSound(0, 0, null, false);
    if (bigmapOpen) setBigmapOpen(false);
  }

  renderer.render(scene, camera);
}
animate();
