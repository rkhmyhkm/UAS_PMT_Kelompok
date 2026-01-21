# WMS - POY & DTY (React + Node.js)

Sistem Warehouse Management System sederhana untuk pencatatan GRN, Issue POY, Production Output DTY, monitoring stok, notifikasi stok menipis, approval, audit log, laporan (stok/mutasi/yield), dan export (role tertentu).

## Struktur
- `api/` Node.js REST API + SQLite
- `web/` React (Vite) + custom CSS

## Menjalankan (dev)
Prereq: Node.js LTS (>= 18) dan npm.

1) API
```bash
cd api
npm install
cp .env.example .env
npm run dev
```

2) Web
```bash
cd web
npm install
npm run dev
```

Catatan:
- Jika muncul banner "Mode demo", artinya ada error API; sistem menampilkan data dummy agar halaman tidak error.
- Menu `Master > Lokasi` bersifat input manual dan disimpan lokal di browser (tanpa server). Di transaksi, kolom lokasi juga bersifat catatan manual.

Opsional (ubah URL API):
```bash
cd web
cp .env.example .env
```

Web default: `http://localhost:5173`  
API default: `http://localhost:4000`

## Akun awal (seed)
- Admin: `admin` / `admin123`
- Warehouse: `warehouse` / `warehouse123`
- Production: `production` / `production123`
- Supervisor: `supervisor` / `supervisor123`
- Manager: `manager` / `manager123`
