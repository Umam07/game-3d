import {
  createOjolMotor,
  createRegularMotor,
  createRiggedPlayerScooter,
  createCenteredWheel,
  createCityCar,
  createTransjakartaBus,
} from './jakartaVehicles.js';

export {
  createOjolMotor,
  createRegularMotor,
  createRiggedPlayerScooter,
  createCenteredWheel,
  createCityCar,
  createTransjakartaBus,
};

export const VEHICLE_ASSET_CATALOG = [
  {
    id: 'veh_transjakarta',
    name: 'Bus TransJakarta (Maxi 3-Axle)',
    category: 'Kendaraan',
    size: '2.54 × 12.5 × 3.65 m',
    desc: 'Bus koridor ikonik TransJakarta Laksana Cityline 2 / Volvo B11R 3-axle lengkap dengan livery V-chevron, lampu proyektor LED, spion tanduk, pintu BRT ganda, dan papan rute LED.',
    build: () => createTransjakartaBus(),
    cameraDist: 19,
  },
  {
    id: 'veh_ojol',
    name: 'Motor Ojol',
    category: 'Kendaraan',
    size: '0.76 × 1.92 × 1.78 m',
    desc: 'Skuter matic ojek online dengan bodi membulat, lampu bulat krom, dudukan HP, serta pengendara berjaket reflektif & helm hijau khas Jakarta.',
    build: () => createOjolMotor(),
    cameraDist: 4.8,
  },
  {
    id: 'veh_mobil',
    name: 'Mobil EV (Hyundai IONIQ 5)',
    category: 'Kendaraan',
    size: '1.88 × 4.46 × 1.58 m',
    desc: 'Mobil listrik bergaya Hyundai IONIQ 5 dengan siluet origami, lampu Parametric Pixel LED depan-belakang, atap panoramik hitam, cladding perak bergaris, dan velg turbine 20 inci.',
    build: () => createCityCar({ color: 0xbdb6a6 }),
    cameraDist: 7.8,
  },
  {
    id: 'veh_motor',
    name: 'Motor Vespa Matic',
    category: 'Kendaraan',
    size: '0.76 × 1.92 × 1.29 m',
    desc: 'Skuter bergaya Vespa GTS/Primavera warna pastel mint dengan bokong tawon melengkung, lampu bulat krom, spion kembar, jok white piping, dan shock depan merah.',
    build: () => createRegularMotor({ color: 0xb7d8c8 }),
    cameraDist: 4.5,
  },
];
