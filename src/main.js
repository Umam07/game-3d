import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ROAD_ASSET_CATALOG } from './assets/roads/index.js';
import {
  BUILDING_ASSET_CATALOG,
  createYarsiMainTower,
  createYarsiWhiteWing,
  createRsYarsiTower,
  createYarsiParkingDeck,
} from './assets/buildings/index.js';
import { VEHICLE_ASSET_CATALOG } from './assets/vehicles/index.js';
import { STREETLIFE_ASSET_CATALOG } from './assets/streetlife/index.js';
import { loadYarsiGeoJson } from './world/osmProjection.js';
import { buildOsmRoads } from './world/osmRoads.js';
import { buildOsmBuildings } from './world/osmBuildings.js';
import { buildOsmTraffic } from './world/osmTraffic.js';
import { buildOsmStreetLife } from './world/osmStreetLife.js';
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
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Scene
const scene = new THREE.Scene();

// Camera (near=3.0, far=9000 balances 4.2km map scale with crisp depth precision)
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 3.0, 9000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 4;
controls.maxDistance = 5200;

// Lighting presets (Siang / Sore / Malam) — bright natural Jakarta daylight
const hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x8a8275, 1.4);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff2dd, 2.5);
sunLight.position.set(200, 300, 150);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 900;
const d = 160;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const TIME_MODES = [
  {
    name: 'Siang',
    sky: 0x9bc7f5,
    fog: 0xbfd6ee,
    fogNear: 400,
    fogFar: 1800,
    sunColor: 0xfff2dd,
    sunIntensity: 2.5,
    sunPos: [200, 300, 150],
    hemiSky: 0xcfe4ff,
    hemiGround: 0x8a8275,
    hemiIntensity: 1.4,
  },
  {
    name: 'Sore',
    sky: 0xf4a261,
    fog: 0xf6cba0,
    fogNear: 350,
    fogFar: 1650,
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
    fog: 0x1e293b,
    fogNear: 300,
    fogFar: 1500,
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

// Aim default camera straight at the tight 3-tower front skyline from across Jl. Letjen Suprapto
let osmCameraTarget = [-138, 18, 398];
let osmCameraPos = [-205, 68, 225];

loadYarsiGeoJson()
  .then((geoJson) => {
    const osmRoads = buildOsmRoads(geoJson);
    networkGroup.add(osmRoads.group);
    networkGroup.userData.roadPolylines = osmRoads.roadPolylines;
    networkGroup.userData.osmStats = osmRoads.stats;

    const osmBuildings = buildOsmBuildings(geoJson);
    networkGroup.add(osmBuildings.group);
    networkGroup.userData.buildingStats = osmBuildings.stats;

    const osmTraffic = buildOsmTraffic(osmRoads.roadPolylines);
    networkGroup.add(osmTraffic.group);
    networkGroup.userData.trafficStats = osmTraffic.stats;

    const osmStreetLife = buildOsmStreetLife(osmRoads.roadPolylines);
    networkGroup.add(osmStreetLife.group);
    networkGroup.userData.streetLifeStats = osmStreetLife.stats;

    networkGroup.userData.updateTraffic = (dt) => {
      osmTraffic.update(dt);
      osmStreetLife.update(dt);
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
const btnNetwork = document.getElementById('btn-network');
const btnCatalog = document.getElementById('btn-catalog');
const catalogPanel = document.getElementById('catalog-panel');
const assetListEl = document.getElementById('asset-list');
const inspectorCard = document.getElementById('inspector-card');
const btnGridAll = document.getElementById('btn-grid-all');
const btnBackGrid = document.getElementById('btn-back-grid');
const btnTime = document.getElementById('btn-time');
const btnReset = document.getElementById('btn-reset');

let currentMode = 'network'; // 'network' | 'catalog' | 'isolate'
let selectedAssetId = null;

function focusCamera(pos, target) {
  camera.position.set(...pos);
  controls.target.set(...target);
  controls.update();
}

function showNetworkMode() {
  currentMode = 'network';
  selectedAssetId = null;
  networkGroup.visible = true;
  catalogGroup.visible = false;
  isolateGroup.visible = false;
  btnNetwork.classList.add('active');
  btnCatalog.classList.remove('active');
  catalogPanel.classList.add('hidden');
  inspectorCard.classList.add('hidden');
  focusCamera(osmCameraPos, osmCameraTarget);
}

function showCatalogGridMode() {
  currentMode = 'catalog';
  selectedAssetId = null;
  networkGroup.visible = false;
  catalogGroup.visible = true;
  isolateGroup.visible = false;
  btnNetwork.classList.remove('active');
  btnCatalog.classList.add('active');
  catalogPanel.classList.remove('hidden');
  inspectorCard.classList.add('hidden');
  renderAssetList();
  focusCamera([-32, 148, 178], [-32, 0, 8]);
}

function showIsolateAsset(asset) {
  currentMode = 'isolate';
  selectedAssetId = asset.id;
  networkGroup.visible = false;
  catalogGroup.visible = false;
  isolateGroup.visible = true;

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
btnNetwork.addEventListener('click', showNetworkMode);
btnCatalog.addEventListener('click', showCatalogGridMode);
btnGridAll.addEventListener('click', showCatalogGridMode);
btnBackGrid.addEventListener('click', showCatalogGridMode);

btnTime.addEventListener('click', () => {
  timeIndex = (timeIndex + 1) % TIME_MODES.length;
  applyTimeMode(timeIndex);
});

btnReset.addEventListener('click', () => {
  if (currentMode === 'network') showNetworkMode();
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

// Start in Peta Dunia mode
showNetworkMode();

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Render loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (trafficRunning && networkGroup.visible && networkGroup.userData.updateTraffic) {
    networkGroup.userData.updateTraffic(dt);
  }
  controls.update();
  renderer.render(scene, camera);
}
animate();
