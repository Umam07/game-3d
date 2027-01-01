import * as THREE from 'three';
import { ROAD, COLORS } from './constants.js';
import {
  getAsphaltTexture,
  getKanstinTexture,
  getTerracottaBrickTexture,
  getSidewalkTexture,
} from '../textures.js';
import { makeArrowMarking, makeRoadSlab } from './roadSegments.js';

/**
 * Bundaran Drop-Off Universitas YARSI
 * Inspired directly by the user's attached reference photos:
 * - Worn dark/brownish-grey asphalt driveway
 * - Yellow directional arrows painted on the road guiding cars/ojol around the drop-off loop
 * - Raised rounded terracotta brick planter island with layered tropical foliage
 * - Yellow-black kanstin curb around the outer perimeter
 */
export function createYarsiDropoffLoop() {
  const group = new THREE.Group();
  group.name = 'road_yarsi_dropoff';

  const padW = 28;
  const padD = 24;

  // Base worn asphalt pad
  group.add(makeRoadSlab(padW, padD, 'worn'));

  // Outer curved driveway apron edge line (subtle yellow-black kanstin back border)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: getSidewalkTexture({ repeatX: 6, repeatY: 2 }),
    roughness: 0.9,
  });
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(padW, ROAD.SIDEWALK_HEIGHT + ROAD.ROAD_THICKNESS, 2.8),
    sidewalkMat,
  );
  apron.position.set(0, (ROAD.SIDEWALK_HEIGHT - ROAD.ROAD_THICKNESS) / 2, -padD / 2 + 1.4);
  apron.receiveShadow = true;
  apron.castShadow = true;
  group.add(apron);

  const curbYB = new THREE.MeshStandardMaterial({
    map: getKanstinTexture({ variant: 'yb', repeatX: 10 }),
    roughness: 0.85,
  });
  const apronCurb = new THREE.Mesh(
    new THREE.BoxGeometry(padW, ROAD.SIDEWALK_HEIGHT + 0.02, ROAD.CURB_WIDTH),
    curbYB,
  );
  apronCurb.position.set(0, ROAD.SIDEWALK_HEIGHT / 2, -padD / 2 + 2.8);
  group.add(apronCurb);

  // Inner oval planter island (terracotta brick wall matching the photo!)
  const islandGroup = new THREE.Group();
  islandGroup.position.set(0, 0, -1.6);
  const rx = 6.2;
  const rz = 3.2;

  const brickShape = new THREE.Shape();
  brickShape.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  const brickGeo = new THREE.ExtrudeGeometry(brickShape, {
    depth: 0.58,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 32,
  });
  brickGeo.rotateX(-Math.PI / 2);
  const brickMat = new THREE.MeshStandardMaterial({
    map: getTerracottaBrickTexture({ repeatX: 2, repeatY: 1 }),
    roughness: 0.86,
  });
  const brickWall = new THREE.Mesh(brickGeo, brickMat);
  brickWall.castShadow = true;
  brickWall.receiveShadow = true;
  islandGroup.add(brickWall);

  // Concrete rim cap on top of terracotta wall
  const soilShape = new THREE.Shape();
  soilShape.absellipse(0, 0, rx - 0.32, rz - 0.32, 0, Math.PI * 2, false, 0);
  const soilGeo = new THREE.ExtrudeGeometry(soilShape, {
    depth: 0.1,
    bevelEnabled: false,
    curveSegments: 32,
  });
  soilGeo.rotateX(-Math.PI / 2);
  const grassMat = new THREE.MeshStandardMaterial({ color: COLORS.GRASS, roughness: 0.92 });
  const soil = new THREE.Mesh(soilGeo, grassMat);
  soil.position.y = 0.54;
  soil.receiveShadow = true;
  islandGroup.add(soil);

  // Layered low tropical shrubs (matching the greenery in the front photo)
  const bushColors = [0x3d6e2e, 0x4f8433, 0x6b9a34, 0x2f5a24];
  const bushPositions = [
    [-4.6, 0.75, 0.8, 0.75],
    [-3.4, 0.78, 1.5, 0.65],
    [-2.0, 0.75, 1.9, 0.58],
    [-0.5, 0.76, 2.0, 0.58],
    [1.0, 0.75, 1.9, 0.6],
    [2.5, 0.78, 1.6, 0.68],
    [4.0, 0.76, 1.0, 0.72],
    [4.8, 0.8, -0.2, 0.7],
    [3.5, 0.82, -1.4, 0.78],
    [1.8, 0.85, -1.8, 0.8],
    [0, 0.88, -1.8, 0.86],
    [-1.9, 0.85, -1.7, 0.78],
    [-3.6, 0.82, -1.2, 0.74],
    [-4.9, 0.78, -0.3, 0.72],
    [-2.4, 0.95, 0.0, 0.9],
    [0, 1.0, 0.1, 0.95],
    [2.4, 0.95, 0.0, 0.9],
  ];
  const bushGeo = new THREE.DodecahedronGeometry(0.95, 1);
  bushPositions.forEach(([bx, by, bz, s], i) => {
    const bMat = new THREE.MeshStandardMaterial({
      color: bushColors[i % bushColors.length],
      roughness: 0.88,
      flatShading: true,
    });
    const bush = new THREE.Mesh(bushGeo, bMat);
    bush.position.set(bx, by, bz);
    bush.scale.set(s * 1.15, s * 0.62, s);
    bush.rotation.y = i * 0.7;
    bush.castShadow = true;
    bush.receiveShadow = true;
    islandGroup.add(bush);
  });

  group.add(islandGroup);

  // Yellow directional arrows painted on the worn asphalt (iconic detail from photo 1!)
  const arrowLeft = makeArrowMarking({ color: COLORS.YELLOW_LINE, scale: 1.3, rotationY: Math.PI / 2 });
  arrowLeft.position.set(-1.5, ROAD.MARKING_Y + 0.005, 5.4);
  group.add(arrowLeft);

  const arrowCurveOut = makeArrowMarking({
    color: COLORS.YELLOW_LINE,
    scale: 1.25,
    rotationY: Math.PI * 0.78,
    curved: 'left',
  });
  arrowCurveOut.position.set(-8.0, ROAD.MARKING_Y + 0.005, 4.5);
  group.add(arrowCurveOut);

  const arrowEntry = makeArrowMarking({ color: COLORS.YELLOW_LINE, scale: 1.25, rotationY: -Math.PI * 0.68 });
  arrowEntry.position.set(7.6, ROAD.MARKING_Y + 0.005, 5.1);
  group.add(arrowEntry);

  const arrowBack = makeArrowMarking({ color: COLORS.YELLOW_LINE, scale: 1.1, rotationY: -Math.PI / 2 });
  arrowBack.position.set(0, ROAD.MARKING_Y + 0.005, -6.9);
  group.add(arrowBack);

  // Subtle asphalt loop track tint
  const ringMat = new THREE.MeshStandardMaterial({
    map: getAsphaltTexture({ tone: 'dark', repeatX: 4, repeatY: 4 }),
    roughness: 0.9,
    transparent: true,
    opacity: 0.35,
  });
  const laneLoop = new THREE.Mesh(new THREE.RingGeometry(4.2, 8.8, 36), ringMat);
  laneLoop.rotation.x = -Math.PI / 2;
  laneLoop.scale.set(1.3, 0.85, 1);
  laneLoop.position.set(0, 0.004, -1.2);
  group.add(laneLoop);

  return group;
}
