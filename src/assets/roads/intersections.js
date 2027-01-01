import * as THREE from 'three';
import { ROAD, COLORS } from './constants.js';
import { getSidewalkTexture, getKanstinTexture } from '../textures.js';
import { makeRoadSlab, makeMarking } from './roadSegments.js';

function makeCornerSidewalk(size, kanstinVariant = 'bw') {
  const group = new THREE.Group();
  const h = ROAD.SIDEWALK_HEIGHT;

  const mat = new THREE.MeshStandardMaterial({
    map: getSidewalkTexture({ repeatX: 1.5, repeatY: 1.5 }),
    roughness: 0.9,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(size, h + ROAD.ROAD_THICKNESS, size), mat);
  slab.position.y = (h - ROAD.ROAD_THICKNESS) / 2;
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  const curbMat = new THREE.MeshStandardMaterial({
    map: getKanstinTexture({ variant: kanstinVariant, repeatX: 1.5 }),
    roughness: 0.85,
  });
  const cw = ROAD.CURB_WIDTH;
  const edgeX = new THREE.Mesh(new THREE.BoxGeometry(size + 0.02, h + 0.02, cw), curbMat);
  edgeX.position.set(0, h / 2, -size / 2 + cw / 2);
  const edgeZ = new THREE.Mesh(new THREE.BoxGeometry(cw, h + 0.02, size + 0.02), curbMat);
  edgeZ.position.set(-size / 2 + cw / 2, h / 2, 0);
  group.add(edgeX, edgeZ);

  return group;
}

function addZebraCross(parent, roadWidth, offsetDist, axis = 'z') {
  const stripeCount = 8;
  const usable = roadWidth - 1.6;
  const stripeW = 0.62;
  const stripeL = 3.0;

  for (let i = 0; i < stripeCount; i++) {
    const pos = -usable / 2 + (usable / (stripeCount - 1)) * i;
    const stripe = makeMarking(stripeW, stripeL, COLORS.WHITE_LINE);
    if (axis === 'z') {
      stripe.position.set(pos, ROAD.MARKING_Y + 0.002, offsetDist);
    } else {
      stripe.rotation.y = Math.PI / 2;
      stripe.position.set(offsetDist, ROAD.MARKING_Y + 0.002, pos);
    }
    parent.add(stripe);
  }

  // White stop line behind zebra cross
  const stopSign = offsetDist > 0 ? 1 : -1;
  const stopLine = makeMarking(roadWidth / 2 - 0.6, 0.35, COLORS.WHITE_LINE);
  if (axis === 'z') {
    stopLine.position.set(stopSign * (roadWidth / 4), ROAD.MARKING_Y + 0.002, offsetDist + stopSign * 2.15);
  } else {
    stopLine.rotation.y = Math.PI / 2;
    stopLine.position.set(offsetDist + stopSign * 2.15, ROAD.MARKING_Y + 0.002, -stopSign * (roadWidth / 4));
  }
  parent.add(stopLine);
}

/**
 * 4-Way Intersection (Perempatan Besar Jakarta) with Zebra Cross & Yellow Box Junction.
 */
export function createFourWayIntersection({ size = ROAD.TILE_SIZE, roadWidth = ROAD.ARTERIAL_WIDTH } = {}) {
  const group = new THREE.Group();
  group.name = 'road_intersection_4way';

  const half = size / 2;
  const cornerSize = (size - roadWidth) / 2;

  // Main asphalt box
  group.add(makeRoadSlab(size, size, 'dark'));

  // 4 corner sidewalks
  const corners = [
    [-half + cornerSize / 2, -half + cornerSize / 2, Math.PI],
    [half - cornerSize / 2, -half + cornerSize / 2, Math.PI / 2],
    [half - cornerSize / 2, half - cornerSize / 2, 0],
    [-half + cornerSize / 2, half - cornerSize / 2, -Math.PI / 2],
  ];
  for (const [cx, cz, rotY] of corners) {
    const corner = makeCornerSidewalk(cornerSize, 'bw');
    corner.position.set(cx, 0, cz);
    corner.rotation.y = rotY;
    group.add(corner);
  }

  // Zebra crossings on all 4 approaches
  const zOffset = roadWidth / 2 - 0.4;
  addZebraCross(group, roadWidth, zOffset, 'z');
  addZebraCross(group, roadWidth, -zOffset, 'z');
  addZebraCross(group, roadWidth, zOffset, 'x');
  addZebraCross(group, roadWidth, -zOffset, 'x');

  // Jakarta Yellow Box Junction (Kotak Kuning Anti-Macet) in center
  const boxS = 6.2;
  const boxMat = new THREE.MeshStandardMaterial({ color: COLORS.YELLOW_LINE, roughness: 0.72 });
  const borderT = 0.18;
  for (const side of [-1, 1]) {
    const bH = new THREE.Mesh(new THREE.PlaneGeometry(boxS, borderT), boxMat);
    bH.rotation.x = -Math.PI / 2;
    bH.position.set(0, ROAD.MARKING_Y + 0.003, side * (boxS / 2));
    const bV = new THREE.Mesh(new THREE.PlaneGeometry(borderT, boxS), boxMat);
    bV.rotation.x = -Math.PI / 2;
    bV.position.set(side * (boxS / 2), ROAD.MARKING_Y + 0.003, 0);
    group.add(bH, bV);
  }
  // Diagonal X inside box
  const diagLen = boxS * Math.SQRT2 - 0.2;
  for (const rot of [Math.PI / 4, -Math.PI / 4]) {
    const diag = new THREE.Mesh(new THREE.PlaneGeometry(diagLen, 0.14), boxMat);
    diag.rotation.x = -Math.PI / 2;
    diag.rotation.z = rot;
    diag.position.y = ROAD.MARKING_Y + 0.003;
    group.add(diag);
  }

  return group;
}

/**
 * T-Junction (Pertigaan) connecting a main road (along Z) with a side road (towards +X).
 */
export function createTJunction({ size = ROAD.TILE_SIZE, roadWidth = ROAD.STANDARD_WIDTH } = {}) {
  const group = new THREE.Group();
  group.name = 'road_junction_t';

  const half = size / 2;
  const swW = (size - roadWidth) / 2;

  group.add(makeRoadSlab(size, size, 'mid'));

  // Continuous sidewalk along -X side (closed side of the T)
  const swMat = new THREE.MeshStandardMaterial({
    map: getSidewalkTexture({ repeatX: 2, repeatY: 6 }),
    roughness: 0.9,
  });
  const wallSide = new THREE.Mesh(
    new THREE.BoxGeometry(swW, ROAD.SIDEWALK_HEIGHT + ROAD.ROAD_THICKNESS, size),
    swMat,
  );
  wallSide.position.set(-half + swW / 2, (ROAD.SIDEWALK_HEIGHT - ROAD.ROAD_THICKNESS) / 2, 0);
  wallSide.castShadow = true;
  wallSide.receiveShadow = true;
  group.add(wallSide);

  const curbMat = new THREE.MeshStandardMaterial({
    map: getKanstinTexture({ variant: 'bw', repeatX: 8 }),
    roughness: 0.85,
  });
  const fullCurb = new THREE.Mesh(new THREE.BoxGeometry(ROAD.CURB_WIDTH, ROAD.SIDEWALK_HEIGHT + 0.02, size), curbMat);
  fullCurb.position.set(-half + swW - ROAD.CURB_WIDTH / 2, ROAD.SIDEWALK_HEIGHT / 2, 0);
  group.add(fullCurb);

  // Two corner sidewalks on +X side
  const cTop = makeCornerSidewalk(swW, 'bw');
  cTop.position.set(half - swW / 2, 0, -half + swW / 2);
  cTop.rotation.y = Math.PI / 2;
  const cBot = makeCornerSidewalk(swW, 'bw');
  cBot.position.set(half - swW / 2, 0, half - swW / 2);
  cBot.rotation.y = 0;
  group.add(cTop, cBot);

  // Zebra cross on the +X branch & along Z ends
  addZebraCross(group, roadWidth, roadWidth / 2 - 0.5, 'x');
  addZebraCross(group, roadWidth, half - 2.2, 'z');
  addZebraCross(group, roadWidth, -(half - 2.2), 'z');

  return group;
}
