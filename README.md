# Pohon LIS

Mencari **Largest Monotonically Increasing Subsequence** dengan membangun tree,
sesuai contoh di slide Teori Graph (Tree, halaman 3). Tugas Praktikum 1.

Buka `index.html` di browser. Tidak perlu server atau instalasi.

## Anggota Kelompok
 
- **Moch Siril Wafa Zidane Feliano (5053251041)**
- **Alvian Faza Wafda Reonaldi (5053251029)**
- **La Ode Muhammad Ghofaruddin S (5053251030)**

## Struktur file

```
pohon-lis/
├── index.html            Kerangka halaman
├── assets/
│   ├── wood-grain.svg    Tekstur serat kayu untuk latar
│   └── corner.svg        Ornamen sudut bingkai papan
├── css/
│   ├── base.css          Token palet (krem, slate, oranye kayu), font, reset
│   ├── layout.css        Struktur halaman dan grid
│   ├── components.css    Tombol, form, kartu hasil, panel
│   └── tree.css          Toolbar, kanvas SVG, simpul dan sisi
├── js/
│   ├── algorithm.js      Logika murni: parsing, tree, LIS, DP pembanding
│   ├── layout.js         Posisi x,y tiap simpul
│   ├── renderer.js       Gambar SVG, zoom/geser, ekspor SVG dan PNG
│   ├── ui.js             Form, animasi, panel hasil
│   └── main.js           Titik masuk
└── tests/
    └── algorithm.test.js Uji algoritma (node tests/algorithm.test.js)
```

Urutan `<script>` di `index.html` penting: algorithm, layout, renderer, ui, main.

## Cara kerja algoritma

1. Root kosong. Semua bilangan pada urutan menjadi anak root.
2. Anak sebuah simpul adalah setiap bilangan **sesudahnya** yang lebih besar.
3. Tiap jalur root ke daun adalah satu subsequence naik. Jalur terdalam (tanpa root) adalah LIS.
   Jika ada beberapa jalur sama panjang, semuanya solusi.

Untuk `4, 1, 13, 7, 0, 2, 8, 11, 3` hasilnya panjang 4, dengan 4 solusi:
`4,7,8,11`, `1,7,8,11`, `1,2,8,11`, `0,2,8,11`.

Tree penuh punya 49 simpul dan 48 sisi, sesuai Teorema 2-2 (ε = v − 1).

## Fitur

- Animasi pembangunan tree (DFS pre-order), bisa dijeda, mundur, maju, dan digeser lewat slider
- Pilih solusi satu per satu, jalurnya menyala di tree dan di diagram batang
- Arah naik atau turun, nilai sama dilarang atau boleh
- Hover atau klik simpul untuk melihat subsequence yang dibentuk jalurnya
- Catatan langkah, properti tree, dan verifikasi dengan DP O(n²)
- Input: ketik, contoh siap pakai, acak, impor `.txt`, riwayat
- Zoom, geser, layar penuh, ekspor SVG dan PNG
- Input besar: tree penuh bisa mencapai 2ⁿ simpul, jadi di atas 600 simpul hanya
  cabang menuju LIS yang digambar, dan jawabannya tetap benar lewat DP

## Pintasan keyboard

Spasi putar/jeda, panah kiri/kanan mundur/maju satu simpul, Home/End ke awal/akhir.
Enter di kolom input menjalankan pencarian, Shift+Enter baris baru.
