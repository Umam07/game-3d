# Game 3D — Open World Universitas YARSI (Tahap 1: Aset Jalan Modular)

Konsep baru untuk proyek `game-3d`: game 3D **open-world** bernuansa Jakarta (Cempaka Putih — **Universitas YARSI**), di mana pemain nanti bisa berpergian dari **Area Kosan** menuju kampus menggunakan **ojol, motor, mobil, bus TransJakarta**, dan kendaraan lainnya.

Sesuai permintaan tahap pertama, repository ini baru berisi **paket aset jalan modular & properti jalan** (belum ada gedung penuh atau kendaraan).

## Fitur Tahap 1
- **Peta Jalan (Demo Layout)**: Jaringan jalan terhubung yang memperlihatkan **Jl. Letjend Suprapto** (dengan jalur khusus TransJakarta / Busway & separator MCB), **Perempatan Besar** berlampu merah & Yellow Box Junction, **Halte TransJakarta**, **Gang Kosan** (conblock + polisi tidur), hingga **Bundaran Drop-Off Universitas YARSI**.
- **Bundaran Drop-Off YARSI** (`road_yarsi_dropoff`): Dirancang mengikuti foto referensi kampus — aspal aus, panah arah kuning melengkung, pulau taman bata terakota dengan semak tropis, serta kanstin kuning-hitam.
- **Katalog Aset (16 modul)** siap pakai ulang untuk tahap berikutnya:
  1. `road_arterial_busway` — Jl. Protokol + Jalur TransJakarta (24 × 24 m)
  2. `road_intersection_4way` — Perempatan Besar + Yellow Box Junction (24 × 24 m)
  3. `road_yarsi_dropoff` — Bundaran Drop-Off Kampus YARSI (28 × 24 m)
  4. `road_standard_2lane` — Jalan Kota 2 Lajur (17 × 24 m)
  5. `road_junction_t` — Pertigaan / T-Junction (24 × 24 m)
  6. `road_curve_90` — Tikungan 90° (r = 14 m)
  7. `road_kosan_alley` — Gang Kosan Conblock + Polisi Tidur (8.4 × 18 m)
  8. `prop_halte_transjakarta` — Halte TransJakarta (2.6 × 10 m)
  9. `prop_traffic_light` — Lampu Lalu Lintas
  10. `prop_streetlight` — Lampu Jalan PJU
  11. `prop_busway_barrier` — Separator Busway (MCB)
  12. `prop_sign_yarsi` — Rambu Arah Universitas YARSI
  13. `prop_sign_busway` — Rambu Jalur Busway
  14. `prop_speed_bump` — Polisi Tidur
  15. `prop_bollard` — Bollard Trotoar
  16. `prop_street_tree` — Pohon Peneduh Trotoar

## Struktur Proyek
```
src/
├── assets/
│   ├── textures.js               # Tekstur prosedural canvas (aspal, conblock, kanstin, tactile, bata terakota, rambu)
│   └── roads/
│       ├── constants.js          # Skala modular (1 unit = 1 meter, grid TILE_SIZE = 24m)
│       ├── roadSegments.js       # Jalan protokol+busway, 2 lajur, gang kosan, tikungan 90°, polisi tidur
│       ├── intersections.js      # Perempatan 4-arah & pertigaan T
│       ├── campusDropoff.js      # Bundaran Drop-Off Universitas YARSI
│       ├── streetFurniture.js    # Separator, lampu merah, PJU, rambu, bollard, pohon, halte TransJakarta
│       └── index.js              # Katalog & ekspor modul
├── world/
│   └── demoRoadNetwork.js        # Susunan peta jalan demo tahap 1
├── main.js                       # Three.js viewer interaktif (Peta Jalan, Katalog, Inspeksi, Siang/Sore/Malam)
└── styles.css                    # UI HUD
```

## Menjalankan Secara Lokal
```bash
npm install
npm run dev
```
Lalu buka URL dev server (default `http://localhost:5173`).

## Rencana Tahap Berikutnya
1. Gedung **Universitas YARSI** (menara utama merah terakota-putih + kanopi `UNIVERSITAS YARSI` + RS YARSI) & **Kosan**
2. Karakter pemain (jalan kaki) & kendaraan (**ojol, motor, mobil, bus TransJakarta**)
3. Sistem lalu lintas NPC & misi berangkat kuliah
