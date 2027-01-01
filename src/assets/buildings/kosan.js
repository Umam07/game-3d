import * as THREE from 'three';

function makeKosanSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 144, 18);
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KOSAN MAHASISWA', 256, 62);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('TERIMA KOS PUTRA • WIFI & AC', 256, 114);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 2-Story Indonesian Student Boarding House (Kosan Mahasiswa)
 * - Cream & mint-green painted stucco walls
 * - Upper balcony hallway with metal railings & room doors
 * - Pitched terracotta tile roof
 * - Iconic orange water tank (toren air) on a corner stand
 * - Low front fence & green "KOSAN MAHASISWA" sign
 */
export function createKosanBuilding({ width = 16, depth = 10, height = 7.4 } = {}) {
  const group = new THREE.Group();
  group.name = 'bldg_kosan_mahasiswa';

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.86 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.82, flatShading: true });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.35 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });

  // Paved yard / parking pad for motorbikes
  const yard = new THREE.Mesh(new THREE.BoxGeometry(width + 4, 0.14, depth + 6), floorMat);
  yard.position.set(0, 0.01, 2.0);
  yard.receiveShadow = true;
  group.add(yard);

  // Main 2-story building mass
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.set(0, height / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Teal accent plinth & mid-floor band
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.55, depth + 0.12), accentMat);
  plinth.position.set(0, 0.28, 0);
  group.add(plinth);

  const midBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.38, depth + 0.2), accentMat);
  midBand.position.set(0, 3.65, 0);
  group.add(midBand);

  // Upper corridor balcony slab overhanging +Z
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, 1.5), floorMat);
  balcony.position.set(0, 3.65, depth / 2 + 0.72);
  balcony.castShadow = true;
  balcony.receiveShadow = true;
  group.add(balcony);

  // Balcony railing
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.08, 0.08), metalMat);
  railTop.position.set(0, 4.68, depth / 2 + 1.42);
  group.add(railTop);
  for (let x = -width / 2 + 0.6; x <= width / 2 - 0.6; x += 1.6) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.96, 0.06), metalMat);
    post.position.set(x, 4.2, depth / 2 + 1.42);
    group.add(post);
  }

  // Balcony canopy roof lip
  const upperAwning = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.16, 1.65), accentMat);
  upperAwning.position.set(0, height - 0.12, depth / 2 + 0.72);
  upperAwning.rotation.x = 0.08;
  group.add(upperAwning);

  // 4 room doors + windows on each floor
  const rooms = [-5.4, -1.8, 1.8, 5.4];
  for (const fl of [0, 1]) {
    const baseY = fl * 3.7;
    for (const rx of rooms) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.05, 0.12), doorMat);
      door.position.set(rx - 0.5, baseY + 1.08, depth / 2 + 0.04);
      group.add(door);

      const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 0.12), glassMat);
      win.position.set(rx + 0.75, baseY + 1.55, depth / 2 + 0.04);
      group.add(win);

      // Small white AC outdoor unit next to window
      const ac = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.42, 0.28),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.6 }),
      );
      ac.position.set(rx + 0.75, baseY + 2.45, depth / 2 + 0.18);
      group.add(ac);
    }
  }

  // Pitched terracotta hip roof (prism approximation)
  const roofGeo = new THREE.ConeGeometry(Math.max(width, depth) * 0.78, 3.2, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(1.04, 1, depth / width + 0.08);
  roof.position.set(0, height + 1.55, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Orange Indonesian water tank (toren air) on metal stand
  const tankStand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.5), metalMat);
  tankStand.position.set(-width / 2 + 1.2, height + 0.7, -depth / 2 + 1.2);
  group.add(tankStand);

  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.74, 1.35, 16),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 }),
  );
  tank.position.set(-width / 2 + 1.2, height + 2.05, -depth / 2 + 1.2);
  tank.castShadow = true;
  group.add(tank);

  // Front low wall + iconic green sign
  const signPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), metalMat);
  signPost.position.set(width / 2 + 0.5, 1.2, depth / 2 + 4.1);
  group.add(signPost);

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 1.2, 0.12),
    new THREE.MeshStandardMaterial({ map: makeKosanSignTexture(), roughness: 0.45 }),
  );
  signBoard.position.set(width / 2 + 0.5, 2.55, depth / 2 + 4.1);
  signBoard.castShadow = true;
  group.add(signBoard);

  return group;
}
