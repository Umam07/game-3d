import {
  createOjolMotor,
  createRegularMotor,
  createRiggedPlayerScooter,
  createCenteredWheel,
  createCityCar,
  createTransjakartaBus,
  createBusWheel,
  BUS_WHEEL_SPEC,
} from './jakartaVehicles.js';

export {
  createOjolMotor,
  createRegularMotor,
  createRiggedPlayerScooter,
  createCenteredWheel,
  createCityCar,
  createTransjakartaBus,
  createBusWheel,
  BUS_WHEEL_SPEC,
};

export const VEHICLE_ASSET_CATALOG = [
  {
    id: 'veh_transjakarta',
    name: 'Bus TransJakarta (Electric Bus)',
    category: 'Kendaraan',
    size: '2.50 × 12.04 × 3.54 m',
    desc: 'Bus listrik rendah lantai TransJakarta Koridor 2 lengkap dengan livery V-chevron biru-cyan, logo transjakarta, grafis ELECTRIC BUS, papan rute LED, lampu belakang bertingkat, spion tanduk, dan roda berputar.',
    build: () => createTransjakartaBus({ includeWheels: true }),
    cameraDist: 18,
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
