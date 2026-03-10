# Arsip Digital PDF

PWA Offline-First untuk manajemen arsip dokumen PDF, dibangun dengan Vite + Vanilla JS + Appwrite.

## Fitur

- Upload & manajemen PDF
- Pencarian & filter dokumen
- Organisasi per kategori
- Mode offline-first dengan IndexedDB
- Auto-sinkronisasi saat kembali online
- Berbagi dokumen via link
- PWA (installable, service worker)

## Stack

| Komponen | Teknologi |
|---|---|
| Frontend | Vite 6 + Vanilla JS |
| Backend | Appwrite Cloud |
| Offline DB | IndexedDB (idb) |
| PWA | vite-plugin-pwa (Workbox) |

## Setup

### 1. Install dependencies

```bash
npm install
```

Untuk init script (terpisah):
```bash
npm install node-appwrite dotenv
```

### 2. Buat project Appwrite

1. Buka [cloud.appwrite.io](https://cloud.appwrite.io)
2. Buat project baru
3. Tambahkan Web platform dengan hostname `localhost`

### 3. Isi .env

Salin `.env` dan isi nilai-nilainya:

```env
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
APPWRITE_PROJECT_ID=xxxx
APPWRITE_API_KEY=xxxx  # hanya untuk init script

VITE_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=xxxx
VITE_DB_ID=arsip_digital_db
VITE_BUCKET_ID=arsip_pdf
VITE_COL_DOCUMENTS=documents
VITE_COL_CATEGORIES=categories
VITE_COL_LOGS=activity_logs
VITE_COL_LINKS=shared_links
```

### 4. Inisialisasi schema Appwrite

```bash
npm run init-db
```

Script akan membuat:
- Database `arsip_digital_db`
- 4 collections (documents, categories, activity_logs, shared_links)
- Semua attributes & indexes
- Storage bucket `arsip_pdf`

### 5. Jalankan development server

```bash
npm run dev
```

### 6. Build production

```bash
npm run build
npm run preview
```

## Struktur

```
arsip-digital/
├── init.cjs           # Schema initializer (node-appwrite)
├── vite.config.js     # Vite + PWA config
├── index.html
├── public/
│   └── favicon.svg
└── src/
    └── main.js        # Seluruh source code (single file)
```

## Schema Database

### Collection: documents
| Field | Tipe | Keterangan |
|---|---|---|
| title | string | Judul dokumen |
| description | string | Deskripsi opsional |
| fileId | string | ID file di Storage |
| fileName | string | Nama file asli |
| fileSize | integer | Ukuran bytes |
| categoryId | string | Relasi kategori |
| tags | string[] | Array tag |
| uploadedBy | string | User ID |
| isPublic | boolean | Akses publik |
| viewCount | integer | Jumlah dibuka |
| lastOpened | datetime | Terakhir dibuka |

### Collection: categories
| Field | Tipe |
|---|---|
| name | string |
| slug | string (unique) |
| color | string |
| parentId | string |
| createdBy | string |

### IndexedDB Stores
| Store | Kegunaan |
|---|---|
| documents_meta | Cache metadata dokumen |
| pdf_blobs | Cache file PDF binary |
| sync_queue | Antrian operasi offline |
| categories_cache | Cache kategori |

## Deploy

Aplikasi dapat di-deploy ke Appwrite Hosting, Vercel, Netlify, atau static hosting lainnya.

```bash
npm run build
# Upload folder dist/ ke hosting
```
