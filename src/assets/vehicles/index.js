import {
  createOjolMotor,
  createRegularMotor,
  createCityCar,
  createTransjakartaBus,
} from './jakartaVehicles.js';

export { createOjolMotor, createRegularMotor, createCityCar, createTransjakartaBus };

export const VEHICLE_ASSET_CATALOG = [
  {
    id: 'veh_transjakarta',
    name: 'Bus TransJakarta',
    category: 'Kendaraan',
    size: '2.5 × 10.6 × 3.2 m',
    desc: 'Bus koridor ikonik TransJakarta warna biru tua & putih lengkap dengan kaca panjang, AC atap, dan LED rute.',
    build: () => createTransjakartaBus(),
    cameraDist: 16,
  },
  {
    id: 'veh_ojol',
    name: 'Motor Ojol',
    category: 'Kendaraan',
    size: '0.7 × 1.8 × 1.9 m',
    desc: 'Motor ojek online lengkap dengan pengendara berjaket & helm hijau khas Jakarta dengan garis reflektif.',
    build: () => createOjolMotor(),
    cameraDist: 5,
  },
  {
    id: 'veh_mobil',
    name: 'Mobil Kota (MPV)',
    category: 'Kendaraan',
    size: '1.8 × 4.1 × 1.5 m',
    desc: 'Mobil harian/MPV kompak warna cerah dengan kaca gelap, lampu depan, dan lampu belakang.',
    build: () => createCityCar({ color: 0xe2e8f0 }),
    cameraDist: 8,
  },
  {
    id: 'veh_motor',
    name: 'Motor Matic',
    category: 'Kendaraan',
    size: '0.7 × 1.8 × 1.2 m',
    desc: 'Sepeda motor matic harian mahasiswa untuk parkir di area kosan atau menuju kampus.',
    build: () => createRegularMotor({ color: 0xdc2626 }),
    cameraDist: 5,
  },
];
