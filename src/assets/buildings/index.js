import {
  createYarsiCampusComplex,
  createYarsiMainTower,
  createYarsiCanopy,
  createYarsiWhiteWing,
  createRsYarsiTower,
  createYarsiParkingDeck,
} from './yarsiCampus.js';
import { createKosanBuilding } from './kosan.js';
import { createHalteYarsi } from './halteYarsi.js';

export {
  createYarsiCampusComplex,
  createYarsiMainTower,
  createYarsiCanopy,
  createYarsiWhiteWing,
  createRsYarsiTower,
  createYarsiParkingDeck,
  createKosanBuilding,
  createHalteYarsi,
};

export const BUILDING_ASSET_CATALOG = [
  {
    id: 'bldg_yarsi_complex',
    name: 'Kompleks Kampus YARSI',
    category: 'Gedung Kampus',
    size: '58 × 32 × 32.5 m',
    desc: 'Gabungan lengkap kompleks Universitas YARSI sesuai foto referensi: Menara Utama terakota-krem dengan kanopi drop-off, Sayap Putih, RS YARSI (biru-putih), jembatan penghubung, dan gedung parkir.',
    build: () => createYarsiCampusComplex(),
    cameraDist: 72,
  },
  {
    id: 'bldg_yarsi_main_tower',
    name: 'Menara Utama YARSI',
    category: 'Gedung Kampus',
    size: '20 × 13 × 31 m',
    desc: 'Menara utama 11 lantai berwarna merah bata/terakota dan krem dengan lengkungan atas (arches), balkon tengah, serta kanopi drop-off UNIVERSITAS YARSI.',
    build: () => createYarsiMainTower(),
    cameraDist: 46,
  },
  {
    id: 'bldg_yarsi_canopy',
    name: 'Kanopi Drop-Off YARSI',
    category: 'Gedung Kampus',
    size: '14.2 × 8.4 m',
    desc: 'Kanopi depan ikonik dengan papan nama serif UNIVERSITAS YARSI yang sedikit miring ke atas dan pilar utama silinder metalik mengilap di tengah.',
    build: () => createYarsiCanopy(),
    cameraDist: 18,
  },
  {
    id: 'bldg_yarsi_white_wing',
    name: 'Sayap Putih YARSI',
    category: 'Gedung Kampus',
    size: '12.5 × 13.5 × 30.5 m',
    desc: 'Gedung sayap kiri berwarna putih keabu-abuan dengan grid jendela persegi dan tulisan UNIVERSITAS YARSI di parapet atas.',
    build: () => createYarsiWhiteWing(),
    cameraDist: 44,
  },
  {
    id: 'bldg_rs_yarsi',
    name: 'Gedung RS YARSI',
    category: 'Gedung Kampus',
    size: '16 × 14 × 32.5 m',
    desc: 'Menara rumah sakit di sisi kanan kampus bernuansa putih dan biru tua dengan arkade bawah melengkung dan papan nama vertikal RS YARSI.',
    build: () => createRsYarsiTower(),
    cameraDist: 46,
  },
  {
    id: 'bldg_yarsi_parking',
    name: 'Gedung Parkir Kampus',
    category: 'Gedung Kampus',
    size: '14 × 12 × 16 m',
    desc: 'Gedung parkir bertingkat warna putih dengan garis bukaan ventilasi horizontal gelap dan sirip ramp miring di sisi kanan.',
    build: () => createYarsiParkingDeck(),
    cameraDist: 28,
  },
  {
    id: 'bldg_kosan_mahasiswa',
    name: 'Kosan Mahasiswa (2 Lt)',
    category: 'Bangunan Kosan',
    size: '16 × 10 × 7.4 m',
    desc: 'Bangunan kos 2 lantai khas mahasiswa Jakarta dengan balkon koridor, unit AC, atap genteng terakota, toren air oranye, dan papan KOSAN MAHASISWA.',
    build: () => createKosanBuilding(),
    cameraDist: 24,
  },
];
