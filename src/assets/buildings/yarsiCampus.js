import * as THREE from 'three';
import {
  getYarsiTerracottaFacadeTexture,
  getYarsiWhiteWingFacadeTexture,
  getRsYarsiFacadeTexture,
  getYarsiCanopySignTexture,
  getRsYarsiVerticalSignTexture,
  getParkingDeckTexture,
} from './yarsiTextures.js';

const TERRACOTTA = 0xb45348;
const TERRACOTTA_DARK = 0x8f3a31;
const CREAM = 0xebe7e1;
const ROOF_GREY = 0x9ca3af;
const BLUE_ROYAL = 0x1e3a8a;

/**
 * Iconic Drop-Off Canopy ("UNIVERSITAS YARSI") directly matching photos 2 & 3:
 * - Bold flared fascia with classic serif "UNIVERSITAS YARSI" sign
 * - Supported by a gleaming central metallic cylindrical column
 * - Deep recessed soffit overhang with lobby entrance doors behind it
 */
export function createYarsiCanopy({ width = 14.2, depth = 8.4 } = {}) {
  const group = new THREE.Group();
  group.name = 'bldg_yarsi_canopy';

  const soffitMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.25 });
  const signMat = new THREE.MeshStandardMaterial({
    map: getYarsiCanopySignTexture(),
    roughness: 0.45,
    metalness: 0.1,
  });

  // Main soffit ceiling slab
  const slabY = 4.65;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, depth), soffitMat);
  slab.position.set(0, slabY, depth / 2);
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  // Crisp flush front fascia carrying "UNIVERSITAS YARSI" (no corner gap)
  const fasciaH = 1.65;
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(width + 0.56, fasciaH, 0.42), [
    soffitMat,
    soffitMat,
    trimMat,
    trimMat,
    signMat,
    soffitMat,
  ]);
  fascia.position.set(0, slabY + 0.68, depth + 0.06);
  fascia.castShadow = true;
  fascia.receiveShadow = true;
  group.add(fascia);

  // Side flush fascia skirts
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.32, fasciaH, depth + 0.2), soffitMat);
    skirt.position.set(side * (width / 2 + 0.12), slabY + 0.68, depth / 2 + 0.04);
    skirt.castShadow = true;
    group.add(skirt);
  }

  // Slight raised canopy roof cap
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.62, 0.26, depth + 0.42), trimMat);
  cap.position.set(0, slabY + 1.56, depth / 2 + 0.08);
  cap.castShadow = true;
  group.add(cap);

  // Structural ribs underneath soffit
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.BoxGeometry(0.28, 0.16, depth - 0.6);
    const ribMesh = new THREE.Mesh(rib, trimMat);
    ribMesh.position.set(i * 2.5, slabY - 0.22, depth / 2);
    group.add(ribMesh);
  }

  // Gleaming central chrome cylindrical pillar (placed on lobby sidewalk apron clear of driving lane)
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.82,
  });
  const mainCol = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, slabY - 0.15, 24), chromeMat);
  mainCol.position.set(0, (slabY - 0.15) / 2, 2.2);
  mainCol.castShadow = true;
  mainCol.receiveShadow = true;
  group.add(mainCol);

  // Dark pedestal ring at pillar base
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.88, 0.94, 0.28, 24),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
  );
  ring.position.set(0, 0.14, 2.2);
  group.add(ring);

  // Subtle rear lobby support columns
  for (const sx of [-4.6, 4.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, slabY, 16), soffitMat);
    col.position.set(sx, slabY / 2, 1.8);
    col.castShadow = true;
    group.add(col);
  }

  // Recessed warm downlights under the canopy
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  for (const lx of [-3.6, 0, 3.6]) {
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), lightMat);
    spot.rotation.x = Math.PI / 2;
    spot.position.set(lx, slabY - 0.23, depth - 4.2);
    group.add(spot);
  }

  return group;
}

/**
 * Main Central Terracotta-Red & Cream Tower of Universitas YARSI (~11 stories)
 */
export function createYarsiMainTower({ width = 20, depth = 13, height = 31 } = {}) {
  const group = new THREE.Group();
  group.name = 'bldg_yarsi_main_tower';

  const frontTex = getYarsiTerracottaFacadeTexture({ cols: 6, floors: 11 });
  const sideTex = getYarsiTerracottaFacadeTexture({ cols: 4, floors: 11 });

  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.78 });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: ROOF_GREY, roughness: 0.85 });
  const tcMat = new THREE.MeshStandardMaterial({ color: TERRACOTTA, roughness: 0.75 });
  const tcDarkMat = new THREE.MeshStandardMaterial({ color: TERRACOTTA_DARK, roughness: 0.8 });

  // Main tower volume
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [
    sideMat,
    sideMat,
    roofMat,
    roofMat,
    frontMat,
    frontMat,
  ]);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Corner terracotta accent pilasters for strong 3D silhouette (like photos 2 & 3!)
  const pSize = 0.65;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(pSize, height + 0.4, pSize), tcMat);
      pilaster.position.set(sx * (width / 2 - 0.12), height / 2, sz * (depth / 2 - 0.12));
      pilaster.castShadow = true;
      group.add(pilaster);
    }
  }

  // Central protruding stairwell/balcony bay (seen in photo 1!)
  const bay = new THREE.Mesh(new THREE.BoxGeometry(4.2, height + 1.2, depth + 0.8), tcDarkMat);
  bay.position.set(0, (height + 1.2) / 2, 0);
  bay.castShadow = true;
  group.add(bay);

  const glassBayMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.25,
    metalness: 0.3,
  });
  for (let f = 1; f < 10; f++) {
    const balcony = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.24, 0.55),
      new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.7 }),
    );
    balcony.position.set(0, 3.2 + f * 2.55, depth / 2 + 0.48);
    group.add(balcony);

    const win = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 0.14), glassBayMat);
    win.position.set(0, 4.1 + f * 2.55, depth / 2 + 0.4);
    group.add(win);
  }

  // Stepped terracotta roof crown cornice
  const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 1.15, depth + 0.9), tcMat);
  crown.position.y = height + 0.4;
  crown.castShadow = true;
  group.add(crown);

  // Subtle pitched mechanical penthouse roof
  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 2.2, depth * 0.58), roofMat);
  penthouse.position.y = height + 1.8;
  penthouse.castShadow = true;
  group.add(penthouse);

  // Iconic front drop-off canopy attached to ground level
  const canopy = createYarsiCanopy({ width: 13.6, depth: 7.4 });
  canopy.position.set(0, 0, depth / 2 - 0.1);
  group.add(canopy);

  return group;
}

/**
 * Left White Wing Tower ("UNIVERSITAS YARSI" printed on top frieze, from photo 1).
 */
export function createYarsiWhiteWing({ width = 12.5, depth = 13.5, height = 30.5 } = {}) {
  const group = new THREE.Group();
  group.name = 'bldg_yarsi_white_wing';

  const frontSignTex = getYarsiWhiteWingFacadeTexture({ cols: 5, floors: 11, withSign: true });
  const sideTex = getYarsiWhiteWingFacadeTexture({ cols: 6, floors: 11, withSign: false });

  const frontMat = new THREE.MeshStandardMaterial({ map: frontSignTex, roughness: 0.78 });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xbec3cc, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [
    sideMat,
    sideMat,
    roofMat,
    roofMat,
    frontMat,
    frontMat,
  ]);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Parapet rim
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.45, 0.65, depth + 0.45),
    new THREE.MeshStandardMaterial({ color: 0xd8d6dc, roughness: 0.75 }),
  );
  rim.position.y = height + 0.25;
  group.add(rim);

  // Rooftop mechanical room
  const mech = new THREE.Mesh(new THREE.BoxGeometry(width * 0.55, 1.8, depth * 0.45), roofMat);
  mech.position.y = height + 1.1;
  mech.castShadow = true;
  group.add(mech);

  return group;
}

/**
 * Adjacent RS YARSI Hospital Tower (Royal Blue & White facade, from photo 1).
 */
export function createRsYarsiTower({ width = 16, depth = 14, height = 32.5 } = {}) {
  const group = new THREE.Group();
  group.name = 'bldg_rs_yarsi';

  const blueTex = getRsYarsiFacadeTexture({ cols: 6, floors: 12, bluePanels: true });
  const whiteTex = getRsYarsiFacadeTexture({ cols: 5, floors: 12, bluePanels: false });

  const frontMat = new THREE.MeshStandardMaterial({ map: blueTex, roughness: 0.72 });
  const sideMat = new THREE.MeshStandardMaterial({ map: whiteTex, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: ROOF_GREY, roughness: 0.82 });
  const blueMat = new THREE.MeshStandardMaterial({ color: BLUE_ROYAL, roughness: 0.65 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [
    sideMat,
    sideMat,
    roofMat,
    roofMat,
    frontMat,
    sideMat,
  ]);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Top royal-blue cornice
  const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 1.0, depth + 0.7), blueMat);
  crown.position.y = height + 0.35;
  crown.castShadow = true;
  group.add(crown);

  // Vertical "RS YARSI" sign panel on the right edge (distinctive in photo 1!)
  const signPanel = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 15, 0.45),
    new THREE.MeshStandardMaterial({ map: getRsYarsiVerticalSignTexture(), roughness: 0.45 }),
  );
  signPanel.position.set(width / 2 - 1.35, height - 10.5, depth / 2 + 0.25);
  signPanel.castShadow = true;
  group.add(signPanel);

  // Rooftop penthouse
  const mech = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 2.0, depth * 0.52), roofMat);
  mech.position.set(0, height + 1.4, -depth * 0.14);
  mech.castShadow = true;
  group.add(mech);

  // Iconic green rooftop helipad (matching aerial photo!)
  const padR = Math.min(width, depth) * 0.28;
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(padR, padR, 0.22, 24),
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.85 }),
  );
  pad.position.set(0, height + 0.52, depth * 0.16);
  group.add(pad);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(padR * 0.78, padR * 0.9, 24),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, height + 0.66, depth * 0.16);
  group.add(ring);

  return group;
}

/**
 * Multi-story White Campus Parking Building (visible behind the right side of the canopy in photo 2).
 */
export function createYarsiParkingDeck({ width = 14, depth = 12, height = 16 } = {}) {
  const group = new THREE.Group();
  group.name = 'bldg_yarsi_parking';

  const deckMat = new THREE.MeshStandardMaterial({ map: getParkingDeckTexture(), roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), [
    deckMat,
    whiteMat,
    whiteMat,
    whiteMat,
    deckMat,
    deckMat,
  ]);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Sloped white side ramp fin (characteristic detail from photo 2)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(3.2, 0);
  finShape.lineTo(0, height);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.5, bevelEnabled: false });
  const fin = new THREE.Mesh(finGeo, whiteMat);
  fin.position.set(width / 2 - 0.1, 0, depth / 2 - 1.2);
  fin.castShadow = true;
  group.add(fin);

  // Roof parapet trim
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.35, 0.5, depth + 0.35), whiteMat);
  roof.position.y = height + 0.25;
  group.add(roof);

  return group;
}

/**
 * Full Assembled Universitas YARSI & RS YARSI Campus Complex
 * Positioned so its drop-off canopy extends forward right over the road drop-off loop!
 */
export function createYarsiCampusComplex() {
  const group = new THREE.Group();
  group.name = 'bldg_yarsi_complex';

  // Paved campus plaza base slab
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(58, 0.18, 22),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 }),
  );
  plaza.position.set(2, 0.04, -1);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Central terracotta main tower (aligned at X = 0 so canopy matches drop-off loop!)
  const mainTower = createYarsiMainTower({ width: 20, depth: 13, height: 31 });
  mainTower.position.set(0, 0, 0);
  group.add(mainTower);

  // Left white wing angled slightly forward (matches the sweeping composition in photo 1!)
  const whiteWing = createYarsiWhiteWing({ width: 12.5, depth: 13.5, height: 30.5 });
  whiteWing.position.set(-16.2, 0, 1.4);
  whiteWing.rotation.y = 0.08;
  group.add(whiteWing);

  // Connecting low podium corridor between main tower & RS YARSI
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(9, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.8 }),
  );
  bridge.position.set(12.2, 5, -2.5);
  bridge.castShadow = true;
  group.add(bridge);

  // Right adjacent RS YARSI hospital tower (blue & white)
  const rsYarsi = createRsYarsiTower({ width: 16, depth: 14, height: 32.5 });
  rsYarsi.position.set(22.5, 0, -1.2);
  rsYarsi.rotation.y = -0.06;
  group.add(rsYarsi);

  // Multi-story parking deck slightly behind/right of the canopy
  const parking = createYarsiParkingDeck({ width: 13, depth: 10, height: 15.5 });
  parking.position.set(14.5, 0, 7.2);
  parking.visible = false; // Keep default front view clean; placed neatly behind right wing
  group.add(parking);

  // White parking deck tucked neatly behind the right wing (matching photo 2 context)
  const sideParking = createYarsiParkingDeck({ width: 13.5, depth: 10.5, height: 15 });
  sideParking.position.set(19, 0, -18.5);
  group.add(sideParking);

  return group;
}
