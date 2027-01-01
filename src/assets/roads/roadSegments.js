import * as THREE from 'three';
import { ROAD, COLORS } from './constants.js';
import {
  getAsphaltTexture,
  getConblockTexture,
  getSidewalkTexture,
  getKanstinTexture,
  getTactileTexture,
  getRoadStencilTexture,
  getSpeedBumpTexture,
} from '../textures.js';

/**
 * Shared helper to create flat road markings (lines, dashes, zebra stripes, arrows).
 */
export function makeMarking(width, length, color = COLORS.WHITE_LINE, opacity = 0.94) {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.0,
    transparent: opacity < 1,
    opacity,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = ROAD.MARKING_Y;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Flat directional arrow painted on asphalt (matches the yellow arrows at YARSI drop-off too!).
 */
export function makeArrowMarking({
  color = COLORS.WHITE_LINE,
  scale = 1,
  rotationY = 0,
  curved = null, // 'left' | 'right' | null
} = {}) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.7,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const shape = new THREE.Shape();
  if (!curved) {
    // Straight arrow pointing along -Z after rotateX(-PI/2)
    shape.moveTo(-0.18, -1.3);
    shape.lineTo(0.18, -1.3);
    shape.lineTo(0.18, 0.35);
    shape.lineTo(0.58, 0.35);
    shape.lineTo(0, 1.35);
    shape.lineTo(-0.58, 0.35);
    shape.lineTo(-0.18, 0.35);
    shape.closePath();
  } else {
    const dir = curved === 'right' ? 1 : -1;
    // Gently curving arrow shaft + head
    shape.moveTo(-0.18 * dir, -1.1);
    shape.lineTo(0.18 * dir, -1.1);
    shape.quadraticCurveTo(0.18 * dir, 0.05, 0.7 * dir, 0.25);
    shape.lineTo(0.7 * dir, -0.15);
    shape.lineTo(1.38 * dir, 0.48);
    shape.lineTo(0.7 * dir, 1.05);
    shape.lineTo(0.7 * dir, 0.65);
    shape.quadraticCurveTo(-0.22 * dir, 0.42, -0.18 * dir, -1.1);
    shape.closePath();
  }

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.scale.setScalar(scale);
  group.add(mesh);
  group.position.y = ROAD.MARKING_Y + 0.002;
  group.rotation.y = rotationY;
  return group;
}

/**
 * Helper to create a raised sidewalk slab with Jakarta kanstin curb & yellow tactile paving.
 */
export function makeSidewalkStrip({
  width,
  length,
  kanstinSide = 'left', // 'left' (+X facing road) | 'right' (-X facing road) | 'none'
  kanstinVariant = 'bw', // 'bw' | 'yb'
  includeTactile = true,
} = {}) {
  const group = new THREE.Group();
  const h = ROAD.SIDEWALK_HEIGHT;

  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: getSidewalkTexture({ repeatX: Math.max(1, width / 2.5), repeatY: Math.max(1, length / 2.5) }),
    roughness: 0.9,
    metalness: 0.02,
  });

  const slabGeo = new THREE.BoxGeometry(width, h + ROAD.ROAD_THICKNESS, length);
  const slab = new THREE.Mesh(slabGeo, sidewalkMat);
  slab.position.y = (h - ROAD.ROAD_THICKNESS) / 2;
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  if (kanstinSide !== 'none') {
    const curbMat = new THREE.MeshStandardMaterial({
      map: getKanstinTexture({ variant: kanstinVariant, repeatX: Math.max(1, length / 2.4) }),
      roughness: 0.85,
      metalness: 0.02,
    });
    const curbGeo = new THREE.BoxGeometry(ROAD.CURB_WIDTH, h + 0.02, length);
    const curb = new THREE.Mesh(curbGeo, curbMat);
    const sign = kanstinSide === 'left' ? 1 : -1;
    curb.position.set(sign * (width / 2 - ROAD.CURB_WIDTH / 2 + 0.01), h / 2, 0);
    curb.receiveShadow = true;
    curb.castShadow = true;
    group.add(curb);
  }

  if (includeTactile && width >= 1.5) {
    const tactileMat = new THREE.MeshStandardMaterial({
      map: getTactileTexture({ repeatY: Math.max(2, length / 0.6) }),
      roughness: 0.8,
      metalness: 0.02,
    });
    const tacGeo = new THREE.PlaneGeometry(ROAD.TACTILE_WIDTH, length);
    tacGeo.rotateX(-Math.PI / 2);
    const tac = new THREE.Mesh(tacGeo, tactileMat);
    const offset = kanstinSide === 'left' ? width / 2 - 0.85 : -(width / 2 - 0.85);
    tac.position.set(offset, h + 0.006, 0);
    tac.receiveShadow = true;
    group.add(tac);
  }

  return group;
}

/**
 * Base asphalt slab centered at origin with top surface at y = 0.
 */
export function makeRoadSlab(width, length, tone = 'dark') {
  const mat = new THREE.MeshStandardMaterial({
    map: getAsphaltTexture({
      tone,
      repeatX: Math.max(1, width / 6),
      repeatY: Math.max(1, length / 6),
    }),
    roughness: 0.92,
    metalness: 0.04,
  });
  const geo = new THREE.BoxGeometry(width, ROAD.ROAD_THICKNESS, length);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -ROAD.ROAD_THICKNESS / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 1) Jalan Protokol Jakarta + Jalur TransJakarta (Busway)
 *    Width: 24m total (18m asphalt + 2x3m sidewalks), Length: 24m.
 *    Center features 2 dedicated Busway lanes flanked by regular traffic lanes.
 */
export function createArterialBuswayRoad({
  length = ROAD.TILE_SIZE,
  withBarriers = true,
  withStencils = true,
} = {}) {
  const group = new THREE.Group();
  group.name = 'road_arterial_busway';

  const roadW = ROAD.ARTERIAL_WIDTH;
  const swW = (ROAD.TILE_SIZE - roadW) / 2; // 3m each side

  // Base asphalt
  group.add(makeRoadSlab(roadW, length, 'dark'));

  // Dual central TransJakarta Busway lanes (terracotta-red weathered tint)
  const buswayTotalW = ROAD.BUSWAY_LANE_WIDTH * 2;
  const buswayMat = new THREE.MeshStandardMaterial({
    map: getAsphaltTexture({
      tone: 'busway',
      repeatX: Math.max(1, buswayTotalW / 5),
      repeatY: Math.max(1, length / 6),
    }),
    roughness: 0.88,
    metalness: 0.04,
  });
  const buswayGeo = new THREE.PlaneGeometry(buswayTotalW, length);
  buswayGeo.rotateX(-Math.PI / 2);
  const buswayMesh = new THREE.Mesh(buswayGeo, buswayMat);
  buswayMesh.position.y = 0.004;
  buswayMesh.receiveShadow = true;
  group.add(buswayMesh);

  // Double solid yellow center divider between opposite Busway directions
  const centerL = makeMarking(0.16, length, COLORS.YELLOW_LINE);
  centerL.position.x = -0.18;
  const centerR = makeMarking(0.16, length, COLORS.YELLOW_LINE);
  centerR.position.x = 0.18;
  group.add(centerL, centerR);

  // Solid yellow outer edge lines of the Busway corridor
  for (const side of [-1, 1]) {
    const edge = makeMarking(0.22, length, COLORS.YELLOW_LINE);
    edge.position.x = side * (ROAD.BUSWAY_LANE_WIDTH + 0.06);
    group.add(edge);

    // Outer white road shoulder line
    const shoulder = makeMarking(0.16, length, COLORS.WHITE_LINE);
    shoulder.position.x = side * (roadW / 2 - 0.35);
    group.add(shoulder);

    // Dashed white lane divider inside regular lanes
    const dashCount = Math.max(1, Math.floor(length / 6));
    const dashLen = 2.6;
    const step = length / dashCount;
    for (let i = 0; i < dashCount; i++) {
      const dash = makeMarking(0.15, dashLen, COLORS.WHITE_LINE);
      dash.position.set(
        side * (ROAD.BUSWAY_LANE_WIDTH + (roadW / 2 - ROAD.BUSWAY_LANE_WIDTH) / 2),
        ROAD.MARKING_Y,
        -length / 2 + step * (i + 0.5),
      );
      group.add(dash);
    }

    // Directional white arrows in outer regular lane
    const arrow = makeArrowMarking({
      color: COLORS.WHITE_LINE,
      scale: 0.9,
      rotationY: side > 0 ? 0 : Math.PI,
    });
    arrow.position.x = side * (roadW / 2 - 1.5);
    arrow.position.z = 0;
    group.add(arrow);
  }

  // Optional "BUSWAY" painted stencil
  if (withStencils) {
    const stencilTex = getRoadStencilTexture('BUSWAY', '#f8fafc');
    const stencilMat = new THREE.MeshStandardMaterial({
      map: stencilTex,
      transparent: true,
      opacity: 0.85,
      roughness: 0.78,
      depthWrite: false,
    });
    const sGeo = new THREE.PlaneGeometry(3.0, 1.5);
    sGeo.rotateX(-Math.PI / 2);

    const s1 = new THREE.Mesh(sGeo, stencilMat);
    s1.position.set(ROAD.BUSWAY_LANE_WIDTH / 2, ROAD.MARKING_Y + 0.004, 0);
    s1.rotation.y = Math.PI / 2;

    const s2 = new THREE.Mesh(sGeo, stencilMat);
    s2.position.set(-ROAD.BUSWAY_LANE_WIDTH / 2, ROAD.MARKING_Y + 0.004, 0);
    s2.rotation.y = -Math.PI / 2;

    group.add(s1, s2);
  }

  // Concrete MCB Busway separators
  if (withBarriers) {
    const segLen = 2.0;
    const gap = 0.25;
    const step = segLen + gap;
    const count = Math.floor((length - 2.4) / step);
    const startZ = -((count - 1) * step) / 2;

    const concMat = new THREE.MeshStandardMaterial({ color: COLORS.BARRIER_CONCRETE, roughness: 0.9 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: COLORS.BARRIER_ORANGE, roughness: 0.65 });

    for (const side of [-1, 1]) {
      const bx = side * (ROAD.BUSWAY_LANE_WIDTH + 0.06);
      for (let i = 0; i < count; i++) {
        const bGroup = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, segLen), concMat);
        base.position.y = 0.12;
        const top = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.44, segLen - 0.12),
          i % 2 === 0 ? orangeMat : concMat,
        );
        top.position.y = 0.46;
        base.castShadow = true;
        top.castShadow = true;
        base.receiveShadow = true;
        top.receiveShadow = true;
        bGroup.add(base, top);
        bGroup.position.set(bx, 0, startZ + i * step);
        group.add(bGroup);
      }
    }
  }

  // Sidewalks on both sides with iconic Jakarta black-white kanstin
  const swLeft = makeSidewalkStrip({ width: swW, length, kanstinSide: 'left', kanstinVariant: 'bw' });
  swLeft.position.x = -(roadW / 2 + swW / 2);
  const swRight = makeSidewalkStrip({ width: swW, length, kanstinSide: 'right', kanstinVariant: 'bw' });
  swRight.position.x = roadW / 2 + swW / 2;
  group.add(swLeft, swRight);

  return group;
}

/**
 * 2) Jalan Kota 2 Lajur Standar (Standard 2-Lane Urban Road)
 *    Width: 12m asphalt + 2x2.5m sidewalks = 17m wide, Length: 24m.
 */
export function createStandardTwoLaneRoad({ length = ROAD.TILE_SIZE, withCrosswalk = false } = {}) {
  const group = new THREE.Group();
  group.name = 'road_standard_2lane';

  const roadW = ROAD.STANDARD_WIDTH;
  const swW = 2.5;

  group.add(makeRoadSlab(roadW, length, 'mid'));

  // Dashed yellow center line
  const dashCount = Math.max(1, Math.floor(length / 5.2));
  const step = length / dashCount;
  for (let i = 0; i < dashCount; i++) {
    const dash = makeMarking(0.18, 2.4, COLORS.YELLOW_LINE);
    dash.position.set(0, ROAD.MARKING_Y, -length / 2 + step * (i + 0.5));
    group.add(dash);
  }

  // Solid white shoulder lines
  for (const side of [-1, 1]) {
    const edge = makeMarking(0.16, length, COLORS.WHITE_LINE);
    edge.position.x = side * (roadW / 2 - 0.35);
    group.add(edge);
  }

  // Optional zebra cross
  if (withCrosswalk) {
    const stripeCount = 8;
    const sw = 0.6;
    const usable = roadW - 1.6;
    for (let i = 0; i < stripeCount; i++) {
      const zStripe = makeMarking(sw, 3.2, COLORS.WHITE_LINE);
      zStripe.position.set(-usable / 2 + (usable / (stripeCount - 1)) * i, ROAD.MARKING_Y + 0.002, 0);
      group.add(zStripe);
    }
  } else {
    // Directional arrows
    const a1 = makeArrowMarking({ color: COLORS.WHITE_LINE, scale: 0.85, rotationY: 0 });
    a1.position.set(roadW / 4, ROAD.MARKING_Y + 0.002, 0);
    const a2 = makeArrowMarking({ color: COLORS.WHITE_LINE, scale: 0.85, rotationY: Math.PI });
    a2.position.set(-roadW / 4, ROAD.MARKING_Y + 0.002, 0);
    group.add(a1, a2);
  }

  const swLeft = makeSidewalkStrip({ width: swW, length, kanstinSide: 'left', kanstinVariant: 'bw' });
  swLeft.position.x = -(roadW / 2 + swW / 2);
  const swRight = makeSidewalkStrip({ width: swW, length, kanstinSide: 'right', kanstinVariant: 'bw' });
  swRight.position.x = roadW / 2 + swW / 2;
  group.add(swLeft, swRight);

  return group;
}

/**
 * 3) Jalan Gang Kosan (Residential Conblock Paving Road + Polisi Tidur)
 *    Width: 6m conblock + 2x1.2m concrete shoulders = 8.4m wide, Length: 18m.
 */
export function createKosanAlleyRoad({ length = 18, withSpeedBump = true } = {}) {
  const group = new THREE.Group();
  group.name = 'road_kosan_alley';

  const roadW = ROAD.ALLEY_WIDTH;
  const swW = 1.2;

  const conblockMat = new THREE.MeshStandardMaterial({
    map: getConblockTexture({ repeatX: roadW / 2, repeatY: length / 2 }),
    roughness: 0.95,
    metalness: 0.02,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(roadW, ROAD.ROAD_THICKNESS, length), conblockMat);
  slab.position.y = -ROAD.ROAD_THICKNESS / 2;
  slab.receiveShadow = true;
  group.add(slab);

  // Yellow-black polisi tidur (speed bump)
  if (withSpeedBump) {
    const bumpMat = new THREE.MeshStandardMaterial({
      map: getSpeedBumpTexture(),
      roughness: 0.72,
    });
    const bumpGeo = new THREE.CylinderGeometry(0.45, 0.45, roadW - 0.3, 14, 1, false, 0, Math.PI);
    bumpGeo.rotateZ(Math.PI / 2);
    const bump = new THREE.Mesh(bumpGeo, bumpMat);
    bump.scale.set(1, 0.28, 1);
    bump.position.set(0, 0.0, 0);
    bump.castShadow = true;
    bump.receiveShadow = true;
    group.add(bump);
  }

  // Low narrow shoulders with subtle drainage channel
  const swLeft = makeSidewalkStrip({
    width: swW,
    length,
    kanstinSide: 'left',
    kanstinVariant: 'yb',
    includeTactile: false,
  });
  swLeft.position.x = -(roadW / 2 + swW / 2);
  swLeft.scale.y = 0.65;

  const swRight = makeSidewalkStrip({
    width: swW,
    length,
    kanstinSide: 'right',
    kanstinVariant: 'yb',
    includeTactile: false,
  });
  swRight.position.x = roadW / 2 + swW / 2;
  swRight.scale.y = 0.65;

  group.add(swLeft, swRight);

  return group;
}

/**
 * 4) Tikungan 90° (Curved 90-degree Two-Lane Road Segment)
 *    Connects +X side to +Z side with smooth radial asphalt and curbs.
 */
export function createCurvedRoad90({ radius = 14, roadWidth = ROAD.STANDARD_WIDTH } = {}) {
  const group = new THREE.Group();
  group.name = 'road_curve_90';

  const innerR = radius - roadWidth / 2;
  const outerR = radius + roadWidth / 2;
  const swW = 2.4;
  const segs = 28;

  // Center pivot so the 90-degree arc sits cleanly centered around (0, 0, 0)
  const pivot = new THREE.Group();
  pivot.position.set(-radius * 0.65, 0, radius * 0.65);
  group.add(pivot);

  // Asphalt ring sector
  const asphaltGeo = new THREE.RingGeometry(innerR, outerR, segs, 1, 0, Math.PI / 2);
  asphaltGeo.rotateX(-Math.PI / 2);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: getAsphaltTexture({ tone: 'mid', repeatX: 3, repeatY: 3 }),
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const asphalt = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphalt.position.y = 0.002;
  asphalt.receiveShadow = true;
  pivot.add(asphalt);

  // Sidewalk outer & inner sectors
  const swMat = new THREE.MeshStandardMaterial({
    map: getSidewalkTexture({ repeatX: 4, repeatY: 4 }),
    roughness: 0.9,
  });
  const makeRaisedSector = (rIn, rOut, h) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOut, 0, Math.PI / 2, false);
    shape.absarc(0, 0, rIn, Math.PI / 2, 0, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: segs });
    geo.rotateX(-Math.PI / 2);
    return geo;
  };

  const innerSw = new THREE.Mesh(makeRaisedSector(innerR - swW, innerR, ROAD.SIDEWALK_HEIGHT), swMat);
  innerSw.castShadow = true;
  innerSw.receiveShadow = true;
  const outerSw = new THREE.Mesh(makeRaisedSector(outerR, outerR + swW, ROAD.SIDEWALK_HEIGHT), swMat);
  outerSw.castShadow = true;
  outerSw.receiveShadow = true;
  pivot.add(innerSw, outerSw);

  // Curb edge highlights (kanstin)
  const curbMat = new THREE.MeshStandardMaterial({
    map: getKanstinTexture({ variant: 'bw', repeatX: 6 }),
    roughness: 0.85,
  });
  const innerCurb = new THREE.Mesh(makeRaisedSector(innerR - ROAD.CURB_WIDTH, innerR + 0.02, ROAD.SIDEWALK_HEIGHT + 0.01), curbMat);
  const outerCurb = new THREE.Mesh(makeRaisedSector(outerR - 0.02, outerR + ROAD.CURB_WIDTH, ROAD.SIDEWALK_HEIGHT + 0.01), curbMat);
  pivot.add(innerCurb, outerCurb);

  // Dashed yellow center line along the arc
  const dashCount = 7;
  const matY = new THREE.MeshStandardMaterial({ color: COLORS.YELLOW_LINE, roughness: 0.7 });
  for (let i = 0; i < dashCount; i++) {
    const angle = ((i + 0.5) / dashCount) * (Math.PI / 2);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 1.8), matY);
    dash.position.set(Math.cos(angle) * radius, ROAD.MARKING_Y, -Math.sin(angle) * radius);
    dash.rotation.y = angle;
    pivot.add(dash);
  }

  return group;
}

/**
 * 5) Standalone Polisi Tidur (Speed Bump Prop)
 */
export function createSpeedBump({ width = 6 } = {}) {
  const group = new THREE.Group();
  group.name = 'prop_speed_bump';
  const mat = new THREE.MeshStandardMaterial({
    map: getSpeedBumpTexture(),
    roughness: 0.7,
  });
  const geo = new THREE.CylinderGeometry(0.45, 0.45, width, 16, 1, false, 0, Math.PI);
  geo.rotateZ(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(1, 0.3, 1);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}
