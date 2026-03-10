/**
 * init.cjs — Appwrite Schema Initializer
 * Aplikasi Arsip Digital PDF
 *
 * Jalankan: node init.cjs
 * Pastikan .env sudah diisi sebelum menjalankan.
 *
 * Dependensi: npm install node-appwrite dotenv
 */

'use strict';

require('dotenv').config();
const sdk = require('node-appwrite');

// ─── Konfigurasi ─────────────────────────────────────────────────────────────
const ENDPOINT   = process.env.APPWRITE_ENDPOINT   || 'https://cloud.appwrite.io/v1';
const PROJECT_ID = process.env.APPWRITE_PROJECT_ID || '';
const API_KEY    = process.env.APPWRITE_API_KEY    || '';
const DB_NAME    = process.env.APPWRITE_DB_NAME    || 'arsip-digital';

// ID tetap agar script idempotent (bisa dijalankan ulang tanpa duplikat)
const DB_ID          = process.env.APPWRITE_DB_ID  || 'arsip_digital_db';
const BUCKET_ID      = 'arsip_pdf';
const COL_DOCUMENTS  = 'documents';
const COL_CATEGORIES = 'categories';
const COL_LOGS       = 'activity_logs';
const COL_LINKS      = 'shared_links';

// ─── Client ──────────────────────────────────────────────────────────────────
const client = new sdk.Client()
  .setEndpoint(ENDPOINT)
  .setProject(PROJECT_ID)
  .setKey(API_KEY);

const databases = new sdk.Databases(client);
const storage   = new sdk.Storage(client);

// ─── Helper ──────────────────────────────────────────────────────────────────
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function safe(label, fn) {
  try {
    const result = await fn();
    console.log(`  ✓ ${label}`);
    return result;
  } catch (e) {
    if (e.code === 409) {
      console.log(`  ~ ${label} (sudah ada, dilewati)`);
    } else {
      console.error(`  ✗ ${label} — ${e.message}`);
    }
  }
  await delay(300);
}

// ─── Database ─────────────────────────────────────────────────────────────────
async function createDatabase() {
  console.log('\n📦 Membuat database...');
  await safe(`Database "${DB_NAME}"`, () =>
    databases.create(DB_ID, DB_NAME)
  );
}

// ─── Collections ─────────────────────────────────────────────────────────────
async function createCollections() {
  console.log('\n🗂️  Membuat collections...');

  // documents
  await safe('Collection: documents', () =>
    databases.createCollection(DB_ID, COL_DOCUMENTS, 'documents', [
      sdk.Permission.read(sdk.Role.users()),
      sdk.Permission.create(sdk.Role.users()),
      sdk.Permission.update(sdk.Role.users()),
      sdk.Permission.delete(sdk.Role.users()),
    ])
  );

  // categories
  await safe('Collection: categories', () =>
    databases.createCollection(DB_ID, COL_CATEGORIES, 'categories', [
      sdk.Permission.read(sdk.Role.any()),
      sdk.Permission.create(sdk.Role.users()),
      sdk.Permission.update(sdk.Role.users()),
      sdk.Permission.delete(sdk.Role.users()),
    ])
  );

  // activity_logs
  await safe('Collection: activity_logs', () =>
    databases.createCollection(DB_ID, COL_LOGS, 'activity_logs', [
      sdk.Permission.read(sdk.Role.users()),
      sdk.Permission.create(sdk.Role.users()),
    ])
  );

  // shared_links
  await safe('Collection: shared_links', () =>
    databases.createCollection(DB_ID, COL_LINKS, 'shared_links', [
      sdk.Permission.read(sdk.Role.any()),
      sdk.Permission.create(sdk.Role.users()),
      sdk.Permission.update(sdk.Role.users()),
      sdk.Permission.delete(sdk.Role.users()),
    ])
  );
}

// ─── Attributes ──────────────────────────────────────────────────────────────
async function createAttributes() {
  console.log('\n🔧 Membuat attributes...');

  // ── documents ──────────────────────────────────────────────────────────────
  console.log('\n  [documents]');
  await safe('title (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'title', 512, true)
  );
  await safe('description (string)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'description', 2048, false)
  );
  await safe('fileId (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'fileId', 36, true)
  );
  await safe('fileName (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'fileName', 512, true)
  );
  await safe('fileSize (integer)', () =>
    databases.createIntegerAttribute(DB_ID, COL_DOCUMENTS, 'fileSize', false, 0, 524288000)
  );
  await safe('mimeType (string)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'mimeType', 64, false, 'application/pdf')
  );
  await safe('categoryId (string)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'categoryId', 36, false)
  );
  await safe('tags (string[], array)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'tags', 64, false, null, true)
  );
  await safe('uploadedBy (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_DOCUMENTS, 'uploadedBy', 36, true)
  );
  await safe('isPublic (boolean)', () =>
    databases.createBooleanAttribute(DB_ID, COL_DOCUMENTS, 'isPublic', false, false)
  );
  await safe('viewCount (integer)', () =>
    databases.createIntegerAttribute(DB_ID, COL_DOCUMENTS, 'viewCount', false, 0, 2147483647, 0)
  );
  await safe('lastOpened (datetime)', () =>
    databases.createDatetimeAttribute(DB_ID, COL_DOCUMENTS, 'lastOpened', false)
  );

  // ── categories ─────────────────────────────────────────────────────────────
  console.log('\n  [categories]');
  await safe('name (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_CATEGORIES, 'name', 128, true)
  );
  await safe('slug (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_CATEGORIES, 'slug', 128, true)
  );
  await safe('parentId (string)', () =>
    databases.createStringAttribute(DB_ID, COL_CATEGORIES, 'parentId', 36, false)
  );
  await safe('icon (string)', () =>
    databases.createStringAttribute(DB_ID, COL_CATEGORIES, 'icon', 64, false)
  );
  await safe('color (string)', () =>
    databases.createStringAttribute(DB_ID, COL_CATEGORIES, 'color', 16, false, '#6366F1')
  );
  await safe('createdBy (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_CATEGORIES, 'createdBy', 36, true)
  );

  // ── activity_logs ──────────────────────────────────────────────────────────
  console.log('\n  [activity_logs]');
  await safe('userId (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_LOGS, 'userId', 36, true)
  );
  await safe('action (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_LOGS, 'action', 32, true)
  );
  await safe('documentId (string)', () =>
    databases.createStringAttribute(DB_ID, COL_LOGS, 'documentId', 36, false)
  );
  await safe('metadata (string)', () =>
    databases.createStringAttribute(DB_ID, COL_LOGS, 'metadata', 4096, false)
  );

  // ── shared_links ───────────────────────────────────────────────────────────
  console.log('\n  [shared_links]');
  await safe('documentId (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_LINKS, 'documentId', 36, true)
  );
  await safe('token (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_LINKS, 'token', 64, true)
  );
  await safe('expiresAt (datetime)', () =>
    databases.createDatetimeAttribute(DB_ID, COL_LINKS, 'expiresAt', false)
  );
  await safe('allowDownload (boolean)', () =>
    databases.createBooleanAttribute(DB_ID, COL_LINKS, 'allowDownload', false, false)
  );
  await safe('createdBy (string, required)', () =>
    databases.createStringAttribute(DB_ID, COL_LINKS, 'createdBy', 36, true)
  );
}

// ─── Indexes ─────────────────────────────────────────────────────────────────
async function createIndexes() {
  // Appwrite butuh waktu untuk proses attribute sebelum index bisa dibuat
  console.log('\n⏳ Menunggu attributes selesai diproses (8 detik)...');
  await delay(8000);

  console.log('\n🔍 Membuat indexes...');

  // documents
  await safe('documents: idx_title (fulltext)', () =>
    databases.createIndex(DB_ID, COL_DOCUMENTS, 'idx_title', sdk.IndexType.Fulltext, ['title'])
  );
  await safe('documents: idx_category', () =>
    databases.createIndex(DB_ID, COL_DOCUMENTS, 'idx_category', sdk.IndexType.Key, ['categoryId'])
  );
  await safe('documents: idx_uploader', () =>
    databases.createIndex(DB_ID, COL_DOCUMENTS, 'idx_uploader', sdk.IndexType.Key, ['uploadedBy'])
  );
  await safe('documents: idx_public', () =>
    databases.createIndex(DB_ID, COL_DOCUMENTS, 'idx_public', sdk.IndexType.Key, ['isPublic'])
  );
  await safe('documents: idx_created', () =>
    databases.createIndex(DB_ID, COL_DOCUMENTS, 'idx_created', sdk.IndexType.Key, ['$createdAt'], ['DESC'])
  );

  // categories
  await safe('categories: idx_slug (unique)', () =>
    databases.createIndex(DB_ID, COL_CATEGORIES, 'idx_slug', sdk.IndexType.Unique, ['slug'])
  );
  await safe('categories: idx_parent', () =>
    databases.createIndex(DB_ID, COL_CATEGORIES, 'idx_parent', sdk.IndexType.Key, ['parentId'])
  );

  // activity_logs
  await safe('activity_logs: idx_user', () =>
    databases.createIndex(DB_ID, COL_LOGS, 'idx_user', sdk.IndexType.Key, ['userId'])
  );
  await safe('activity_logs: idx_doc', () =>
    databases.createIndex(DB_ID, COL_LOGS, 'idx_doc', sdk.IndexType.Key, ['documentId'])
  );

  // shared_links
  await safe('shared_links: idx_token (unique)', () =>
    databases.createIndex(DB_ID, COL_LINKS, 'idx_token', sdk.IndexType.Unique, ['token'])
  );
  await safe('shared_links: idx_document', () =>
    databases.createIndex(DB_ID, COL_LINKS, 'idx_document', sdk.IndexType.Key, ['documentId'])
  );
}

// ─── Storage Bucket ──────────────────────────────────────────────────────────
async function createBucket() {
  console.log('\n🗄️  Membuat storage bucket...');
  await safe('Bucket: arsip-pdf', () =>
    storage.createBucket(
      BUCKET_ID,
      'arsip-pdf',
      [
        sdk.Permission.read(sdk.Role.users()),
        sdk.Permission.create(sdk.Role.users()),
        sdk.Permission.update(sdk.Role.users()),
        sdk.Permission.delete(sdk.Role.users()),
      ],
      true,   // fileSecurity
      true,   // enabled
      52428800, // maxFileSize: 50 MB
      ['application/pdf'],
      sdk.Compression.Zstd,
      true,   // encryption
      true    // antivirus
    )
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log('╔══════════════════════════════════════════╗');
  console.log('║   Arsip Digital — Appwrite Schema Init   ║');
  console.log('╚══════════════════════════════════════════╝');
  console.log(`\nEndpoint   : ${ENDPOINT}`);
  console.log(`Project ID : ${PROJECT_ID}`);
  console.log(`Database   : ${DB_NAME} (${DB_ID})`);

  if (!PROJECT_ID || !API_KEY) {
    console.error('\n❌ APPWRITE_PROJECT_ID dan APPWRITE_API_KEY wajib diisi di .env');
    process.exit(1);
  }

  await createDatabase();
  await createCollections();
  await createAttributes();
  await createIndexes();
  await createBucket();

  console.log('\n✅ Schema berhasil diinisialisasi!\n');
  console.log('IDs yang digunakan:');
  console.log(`  DB_ID          = "${DB_ID}"`);
  console.log(`  BUCKET_ID      = "${BUCKET_ID}"`);
  console.log(`  COL_DOCUMENTS  = "${COL_DOCUMENTS}"`);
  console.log(`  COL_CATEGORIES = "${COL_CATEGORIES}"`);
  console.log(`  COL_LOGS       = "${COL_LOGS}"`);
  console.log(`  COL_LINKS      = "${COL_LINKS}"`);
  console.log('\nSalin nilai di atas ke file .env aplikasi.\n');
}

main().catch((e) => {
  console.error('\n❌ Fatal error:', e.message);
  process.exit(1);
});
