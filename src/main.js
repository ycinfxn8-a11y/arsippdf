/**
 * main.js — Arsip Digital PDF
 * PWA Offline-First · Vite + Vanilla JS + Appwrite + IndexedDB
 *
 * Struktur (semua digabung dalam satu file):
 *  1. Config & Constants
 *  2. SVG Icons
 *  3. CSS Styles
 *  4. IndexedDB (idb wrapper)
 *  5. Appwrite SDK wrapper
 *  6. Sync Engine (offline queue)
 *  7. Store (state management)
 *  8. Router
 *  9. Components (reusable UI)
 * 10. Pages: Login, Register, Dashboard, Upload, Viewer, Categories, Settings
 * 11. App bootstrap
 */

import { openDB } from 'idb';
import { Client, Account, Databases, Storage, Query, ID, Permission, Role } from 'appwrite';


// ─────────────────────────────────────────────────────────────────────────────
// 1. CONFIG & CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const CFG = {
  endpoint:    import.meta.env.VITE_APPWRITE_ENDPOINT    || 'https://cloud.appwrite.io/v1',
  projectId:   import.meta.env.VITE_APPWRITE_PROJECT_ID  || '',
  dbId:        import.meta.env.VITE_DB_ID                || 'arsip_digital_db',
  bucketId:    import.meta.env.VITE_BUCKET_ID            || 'arsip_pdf',
  colDocs:     import.meta.env.VITE_COL_DOCUMENTS        || 'documents',
  colCats:     import.meta.env.VITE_COL_CATEGORIES       || 'categories',
  colLogs:     import.meta.env.VITE_COL_LOGS             || 'activity_logs',
  colLinks:    import.meta.env.VITE_COL_LINKS            || 'shared_links',
  idbName:     'arsip-digital-idb',
  idbVersion:  1,
  maxFileSize: 50 * 1024 * 1024, // 50 MB
  blobTTL:     7 * 24 * 60 * 60 * 1000, // 7 hari
};


// ─────────────────────────────────────────────────────────────────────────────
// 1b. CONNECTIVITY — real network check (bukan sekadar isOnline())
// ─────────────────────────────────────────────────────────────────────────────
const net = {
  _online: navigator.onLine,
  _listeners: [],

  get online() { return this._online; },

  // Real connectivity check — fetch ke Appwrite endpoint
  async check() {
    if (!navigator.onLine) {
      this._set(false);
      return false;
    }
    try {
      const url = `${CFG.endpoint}/health`;
      const res = await fetch(url, {
        method: 'HEAD',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      this._set(res.ok || res.status < 500);
      return this._online;
    } catch {
      this._set(false);
      return false;
    }
  },

  _set(value) {
    const changed = this._online !== value;
    this._online  = value;
    if (changed) this._listeners.forEach(fn => fn(value));
  },

  onChange(fn) { this._listeners.push(fn); },

  startPolling(interval = 30000) {
    this.check();
    setInterval(() => this.check(), interval);
  },
};

// isOnline() selalu baca net._online (real state, bukan navigator.onLine)
// Ini agar upload offline benar-benar mendeteksi kondisi offline
const isOnline = () => net._online;

// Tangkap browser offline/online event — update net._online segera
window.addEventListener('offline', () => {
  net._set(false); // langsung false, tanpa fetch
});
window.addEventListener('online', () => {
  net.check(); // verifikasi dulu sebelum set true
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. SVG ICONS
// ─────────────────────────────────────────────────────────────────────────────
const ICONS = {
  logo: `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="28" height="28" rx="8" fill="#1a1a2e"/>
    <path d="M8 7h8l4 4v10a1 1 0 01-1 1H8a1 1 0 01-1-1V8a1 1 0 011-1z" fill="white" fill-opacity="0.15"/>
    <path d="M16 7l4 4h-3a1 1 0 01-1-1V7z" fill="white" fill-opacity="0.4"/>
    <path d="M10 13h8M10 16h6M10 19h4" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  file: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M5 3h7l3 3v11a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5"/><path d="M12 3v3a1 1 0 001 1h3" stroke="currentColor" stroke-width="1.5"/><path d="M7 10h6M7 13h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  upload: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 13V4M10 4l-3 3M10 4l3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 14v1a2 2 0 002 2h10a2 2 0 002-2v-1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  folder: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M2 6a2 2 0 012-2h3.586a1 1 0 01.707.293L9.707 5.7A1 1 0 0010.414 6H16a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" stroke="currentColor" stroke-width="1.5"/></svg>`,

  search: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><circle cx="8" cy="8" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M13 13l2.5 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  settings: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="3" stroke="currentColor" stroke-width="1.5"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.22 4.22l1.42 1.42M14.36 14.36l1.42 1.42M4.22 15.78l1.42-1.42M14.36 5.64l1.42-1.42" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  logout: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M7 3H4a1 1 0 00-1 1v12a1 1 0 001 1h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M13 14l3-4-3-4M16 10H7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  eye: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><ellipse cx="9" cy="9" rx="7" ry="4.5" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="9" r="2" stroke="currentColor" stroke-width="1.5"/></svg>`,

  download: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3v9M9 12l-3-3M9 12l3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 14v1a1 1 0 001 1h10a1 1 0 001-1v-1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  trash: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M3 5h12M7 5V4a1 1 0 011-1h2a1 1 0 011 1v1M14 5l-1 9a1 1 0 01-1 1H6a1 1 0 01-1-1L4 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M7.5 8v4M10.5 8v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  close: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  plus: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3v12M3 9h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  chevronRight: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  link: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M7.5 10.5a3.5 3.5 0 005 0l2-2a3.5 3.5 0 00-5-5L8 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M10.5 7.5a3.5 3.5 0 00-5 0l-2 2a3.5 3.5 0 005 5L10 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  wifi_off: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M2 2l14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 13.5h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6.5 11c.7-.5 1.5-.8 2.5-.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M4 8.5A8 8 0 019 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  check: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  pdf: `<svg width="36" height="36" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="8" fill="#FEE2E2"/><path d="M10 8h10l6 6v14a1 1 0 01-1 1H10a1 1 0 01-1-1V9a1 1 0 011-1z" fill="#FCA5A5"/><path d="M20 8v6a1 1 0 001 1h6" fill="#F87171"/><text x="18" y="26" text-anchor="middle" font-size="7" font-weight="700" fill="#DC2626" font-family="sans-serif">PDF</text></svg>`,

  grid: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><rect x="2" y="2" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="10" y="2" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="2" y="10" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="10" y="10" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/></svg>`,

  list: `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M6 5h9M6 9h9M6 13h9M3 5h.01M3 9h.01M3 13h.01" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  tag: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 2h6l6 6-6 6-6-6V2z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="5.5" cy="5.5" r="1" fill="currentColor"/></svg>`,

  user: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="7" r="3.5" stroke="currentColor" stroke-width="1.5"/><path d="M3 17c0-3.314 3.134-6 7-6s7 2.686 7 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,

  home: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 9.5L10 3l7 6.5V17a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 18v-6h6v6" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. CSS STYLES
// ─────────────────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --font: 'Plus Jakarta Sans', system-ui, sans-serif;
    --c-bg:       #ffffff;
    --c-surface:  #f8f9fb;
    --c-border:   #e8eaed;
    --c-border2:  #d1d5db;
    --c-text:     #111827;
    --c-muted:    #6b7280;
    --c-subtle:   #9ca3af;
    --c-accent:   #1a1a2e;
    --c-accent2:  #2d2d44;
    --c-blue:     #3b82f6;
    --c-red:      #ef4444;
    --c-green:    #10b981;
    --c-yellow:   #f59e0b;
    --c-hover:    #f3f4f6;
    --radius-sm:  6px;
    --radius:     10px;
    --radius-lg:  14px;
    --shadow-sm:  0 1px 3px rgba(0,0,0,.06), 0 1px 2px rgba(0,0,0,.04);
    --shadow:     0 4px 12px rgba(0,0,0,.07), 0 1px 3px rgba(0,0,0,.05);
    --shadow-lg:  0 12px 32px rgba(0,0,0,.10), 0 2px 6px rgba(0,0,0,.06);
    --sidebar-w:  240px;
    --topbar-h:   60px;
  }

  html, body { height: 100%; }
  body { font-family: var(--font); background: var(--c-bg); color: var(--c-text); font-size: 14px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
  a { text-decoration: none; color: inherit; }
  button { font-family: var(--font); cursor: pointer; border: none; background: none; }
  input, textarea, select { font-family: var(--font); }
  svg { display: block; flex-shrink: 0; }
  img { display: block; }

  /* ── Scrollbar ── */
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--c-border2); border-radius: 99px; }

  /* ── Layout ── */
  #app { height: 100vh; display: flex; flex-direction: column; }

  .app-shell { display: flex; flex: 1; overflow: hidden; }

  /* ── Sidebar ── */
  .sidebar {
    width: var(--sidebar-w);
    background: var(--c-bg);
    border-right: 1px solid var(--c-border);
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    padding: 0;
    transition: transform .25s ease;
  }
  .sidebar-logo {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 18px 20px;
    border-bottom: 1px solid var(--c-border);
  }
  .sidebar-logo-text { font-size: 16px; font-weight: 700; letter-spacing: -.3px; }
  .sidebar-logo-text span { color: var(--c-muted); font-weight: 400; font-size: 12px; display: block; }
  .sidebar-nav { flex: 1; padding: 12px 10px; overflow-y: auto; }
  .nav-section-label { font-size: 11px; font-weight: 600; color: var(--c-subtle); letter-spacing: .06em; padding: 8px 10px 4px; text-transform: uppercase; }
  .nav-item {
    display: flex; align-items: center; gap: 10px;
    padding: 9px 12px; border-radius: var(--radius-sm);
    font-size: 13.5px; font-weight: 500; color: var(--c-muted);
    cursor: pointer; transition: all .15s; margin-bottom: 2px;
    border: 1px solid transparent;
  }
  .nav-item:hover { background: var(--c-hover); color: var(--c-text); }
  .nav-item.active { background: var(--c-accent); color: #fff; }
  .nav-item.active svg { color: #fff; }
  .sidebar-footer { padding: 12px 10px; border-top: 1px solid var(--c-border); }
  .user-card {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 12px; border-radius: var(--radius-sm);
    cursor: pointer; transition: background .15s;
  }
  .user-card:hover { background: var(--c-hover); }
  .user-avatar {
    width: 32px; height: 32px; border-radius: 50%;
    background: var(--c-accent); color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-size: 12px; font-weight: 700; flex-shrink: 0;
  }
  .user-name { font-size: 13px; font-weight: 600; }
  .user-email { font-size: 11px; color: var(--c-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 130px; }

  /* ── Main area ── */
  .main-content { flex: 1; overflow-y: auto; display: flex; flex-direction: column; }

  /* ── Topbar ── */
  .topbar {
    height: var(--topbar-h); display: flex; align-items: center;
    padding: 0 28px; border-bottom: 1px solid var(--c-border);
    background: var(--c-bg); flex-shrink: 0; gap: 12px;
    position: sticky; top: 0; z-index: 10;
  }
  .topbar-title { font-size: 17px; font-weight: 700; flex: 1; }
  .topbar-actions { display: flex; gap: 8px; align-items: center; }

  /* ── Page content ── */
  .page { padding: 28px; flex: 1; }
  .page-header { margin-bottom: 24px; }
  .page-title { font-size: 20px; font-weight: 700; margin-bottom: 4px; }
  .page-subtitle { font-size: 13px; color: var(--c-muted); }

  /* ── Buttons ── */
  .btn {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 8px 16px; border-radius: var(--radius-sm);
    font-size: 13.5px; font-weight: 600; transition: all .15s;
    cursor: pointer; border: none; white-space: nowrap;
  }
  .btn-primary { background: var(--c-accent); color: #fff; }
  .btn-primary:hover { background: var(--c-accent2); }
  .btn-secondary { background: var(--c-surface); color: var(--c-text); border: 1px solid var(--c-border); }
  .btn-secondary:hover { background: var(--c-hover); border-color: var(--c-border2); }
  .btn-danger { background: #fef2f2; color: var(--c-red); border: 1px solid #fecaca; }
  .btn-danger:hover { background: #fee2e2; }
  .btn-ghost { background: transparent; color: var(--c-muted); }
  .btn-ghost:hover { background: var(--c-hover); color: var(--c-text); }
  .btn-sm { padding: 5px 12px; font-size: 12.5px; }
  .btn-icon { padding: 7px; border-radius: var(--radius-sm); }
  .btn:disabled { opacity: .5; cursor: not-allowed; pointer-events: none; }

  /* ── Form ── */
  .form-group { margin-bottom: 18px; }
  .form-label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
  .form-input {
    width: 100%; padding: 9px 13px; border-radius: var(--radius-sm);
    border: 1px solid var(--c-border); background: var(--c-bg);
    font-size: 14px; color: var(--c-text); transition: border-color .15s;
    outline: none;
  }
  .form-input:focus { border-color: var(--c-accent); box-shadow: 0 0 0 3px rgba(26,26,46,.08); }
  .form-input::placeholder { color: var(--c-subtle); }
  .form-hint { font-size: 12px; color: var(--c-muted); margin-top: 5px; }
  .form-error { font-size: 12px; color: var(--c-red); margin-top: 5px; }

  /* ── Search bar ── */
  .search-bar {
    display: flex; align-items: center; gap: 8px;
    background: var(--c-surface); border: 1px solid var(--c-border);
    border-radius: var(--radius-sm); padding: 0 12px;
    transition: border-color .15s;
  }
  .search-bar:focus-within { border-color: var(--c-accent); background: var(--c-bg); }
  .search-bar input { flex: 1; border: none; background: none; padding: 9px 0; font-size: 13.5px; outline: none; color: var(--c-text); }
  .search-bar svg { color: var(--c-subtle); }

  /* ── Cards ── */
  .card { background: var(--c-bg); border: 1px solid var(--c-border); border-radius: var(--radius); padding: 20px; }
  .card-hover { transition: all .15s; }
  .card-hover:hover { box-shadow: var(--shadow); border-color: var(--c-border2); }

  /* ── Document grid ── */
  .doc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
  .doc-list { display: flex; flex-direction: column; gap: 8px; }

  .doc-card {
    background: var(--c-bg); border: 1px solid var(--c-border);
    border-radius: var(--radius); padding: 16px; cursor: pointer;
    transition: all .15s; position: relative; overflow: hidden;
  }
  .doc-card:hover { box-shadow: var(--shadow); border-color: var(--c-border2); transform: translateY(-1px); }
  .doc-card-thumb { width: 40px; height: 48px; margin-bottom: 12px; }
  .doc-card-title { font-size: 13px; font-weight: 600; color: var(--c-text); margin-bottom: 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .doc-card-meta { font-size: 11.5px; color: var(--c-muted); display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
  .doc-card-actions { position: absolute; top: 10px; right: 10px; display: none; gap: 4px; }
  .doc-card:hover .doc-card-actions { display: flex; }

  .doc-row {
    display: flex; align-items: center; gap: 14px;
    padding: 12px 16px; border: 1px solid var(--c-border);
    border-radius: var(--radius-sm); cursor: pointer;
    transition: all .15s; background: var(--c-bg);
  }
  .doc-row:hover { background: var(--c-surface); border-color: var(--c-border2); }
  .doc-row-info { flex: 1; min-width: 0; }
  .doc-row-title { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .doc-row-meta { font-size: 12px; color: var(--c-muted); margin-top: 2px; }

  /* ── Tags ── */
  .tag { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 99px; font-size: 11.5px; font-weight: 500; background: var(--c-surface); border: 1px solid var(--c-border); color: var(--c-muted); }
  .tag-blue { background: #eff6ff; border-color: #bfdbfe; color: #1d4ed8; }

  /* ── Upload zone ── */
  .upload-zone {
    border: 2px dashed var(--c-border2); border-radius: var(--radius-lg);
    padding: 48px; text-align: center; cursor: pointer;
    transition: all .2s; position: relative;
  }
  .upload-zone:hover, .upload-zone.drag-over { border-color: var(--c-accent); background: var(--c-surface); }
  .upload-zone input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }
  .upload-zone-icon { width: 52px; height: 52px; background: var(--c-surface); border: 1px solid var(--c-border); border-radius: var(--radius); display: flex; align-items: center; justify-content: center; margin: 0 auto 16px; }
  .upload-zone-title { font-size: 15px; font-weight: 600; margin-bottom: 6px; }
  .upload-zone-sub { font-size: 13px; color: var(--c-muted); }

  /* ── Progress bar ── */
  .progress-bar { height: 4px; background: var(--c-border); border-radius: 99px; overflow: hidden; }
  .progress-bar-fill { height: 100%; background: var(--c-accent); border-radius: 99px; transition: width .3s ease; }

  /* ── Modal ── */
  .modal-backdrop {
    position: fixed; inset: 0; background: rgba(0,0,0,.35);
    display: flex; align-items: center; justify-content: center;
    z-index: 100; padding: 20px;
    animation: fadeIn .15s ease;
  }
  .modal {
    background: var(--c-bg); border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg); width: 100%; max-width: 480px;
    max-height: 90vh; overflow-y: auto;
    animation: slideUp .2s ease;
  }
  .modal-header { display: flex; align-items: center; justify-content: space-between; padding: 20px 24px 0; }
  .modal-title { font-size: 16px; font-weight: 700; }
  .modal-body { padding: 20px 24px; }
  .modal-footer { padding: 0 24px 20px; display: flex; gap: 8px; justify-content: flex-end; }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes slideUp { from { transform: translateY(12px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }

  /* ── Toast ── */
  .toast-container { position: fixed; bottom: 24px; right: 24px; z-index: 999; display: flex; flex-direction: column; gap: 8px; }
  .toast {
    display: flex; align-items: center; gap: 10px;
    background: var(--c-accent); color: #fff;
    padding: 12px 16px; border-radius: var(--radius);
    box-shadow: var(--shadow-lg); min-width: 260px; max-width: 360px;
    font-size: 13.5px; font-weight: 500;
    animation: toastIn .25s ease;
  }
  .toast.success { background: #065f46; }
  .toast.error   { background: #991b1b; }
  .toast.warning { background: #92400e; }
  @keyframes toastIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }

  /* ── Offline banner ── */
  .offline-banner {
    background: #fef3c7; border-bottom: 1px solid #fcd34d;
    padding: 8px 20px; font-size: 13px; font-weight: 500; color: #92400e;
    display: flex; align-items: center; gap: 8px;
  }

  /* ── Stats cards ── */
  .stats-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; margin-bottom: 28px; }
  .stat-card { padding: 20px; }
  .stat-label { font-size: 12px; color: var(--c-muted); font-weight: 500; margin-bottom: 8px; text-transform: uppercase; letter-spacing: .04em; }
  .stat-value { font-size: 28px; font-weight: 700; letter-spacing: -.5px; }
  .stat-sub { font-size: 12px; color: var(--c-muted); margin-top: 4px; }

  /* ── PDF Viewer ── */
  .viewer-bar {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 20px; border-bottom: 1px solid var(--c-border);
    background: var(--c-bg); flex-shrink: 0;
  }
  .viewer-frame { flex: 1; background: #f1f1f1; }
  .viewer-frame iframe { width: 100%; height: 100%; border: none; }

  /* ── Auth pages ── */
  .auth-wrap { min-height: 100vh; display: flex; }
  .auth-left {
    width: 420px; flex-shrink: 0; padding: 48px;
    display: flex; flex-direction: column; justify-content: center;
    border-right: 1px solid var(--c-border);
  }
  .auth-right { flex: 1; background: var(--c-surface); display: flex; align-items: center; justify-content: center; padding: 48px; }
  .auth-logo { display: flex; align-items: center; gap: 10px; margin-bottom: 40px; }
  .auth-title { font-size: 24px; font-weight: 700; margin-bottom: 8px; }
  .auth-sub { font-size: 14px; color: var(--c-muted); margin-bottom: 32px; }
  .auth-link { color: var(--c-accent); font-weight: 600; cursor: pointer; }
  .auth-link:hover { text-decoration: underline; }
  .auth-divider { text-align: center; color: var(--c-subtle); font-size: 13px; margin: 20px 0; }

  /* ── Empty state ── */
  .empty-state { padding: 64px 20px; text-align: center; }
  .empty-state-icon { width: 56px; height: 56px; background: var(--c-surface); border: 1px solid var(--c-border); border-radius: var(--radius-lg); display: flex; align-items: center; justify-content: center; margin: 0 auto 16px; color: var(--c-subtle); }
  .empty-state-title { font-size: 15px; font-weight: 600; margin-bottom: 6px; }
  .empty-state-sub { font-size: 13px; color: var(--c-muted); }

  /* ── Loading ── */
  .spinner { width: 20px; height: 20px; border: 2px solid var(--c-border); border-top-color: var(--c-accent); border-radius: 50%; animation: spin .6s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .skeleton { background: linear-gradient(90deg, var(--c-surface) 25%, var(--c-hover) 50%, var(--c-surface) 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; border-radius: var(--radius-sm); }
  @keyframes shimmer { to { background-position: -200% 0; } }

  /* ── Responsive ── */
  @media (max-width: 768px) {
    .sidebar { position: fixed; inset: 0 auto 0 0; z-index: 50; transform: translateX(-100%); }
    .sidebar.open { transform: translateX(0); }
    .auth-left { width: 100%; border-right: none; }
    .auth-right { display: none; }
    .doc-grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); }
    .page { padding: 20px; }
  }
`;

// ─────────────────────────────────────────────────────────────────────────────
// 4. IndexedDB
// ─────────────────────────────────────────────────────────────────────────────
let _db = null;

async function getDB() {
  if (_db) return _db;
  _db = await openDB(CFG.idbName, CFG.idbVersion, {
    upgrade(db) {
      // documents_meta
      if (!db.objectStoreNames.contains('documents_meta')) {
        const s = db.createObjectStore('documents_meta', { keyPath: 'id' });
        s.createIndex('by_title',      'title');
        s.createIndex('by_category',   'categoryId');
        s.createIndex('by_sync',       'syncStatus');
        s.createIndex('by_cached',     'cachedAt');
      }
      // pdf_blobs
      if (!db.objectStoreNames.contains('pdf_blobs')) {
        const s = db.createObjectStore('pdf_blobs', { keyPath: 'fileId' });
        s.createIndex('by_cached', 'cachedAt');
      }
      // sync_queue
      if (!db.objectStoreNames.contains('sync_queue')) {
        const s = db.createObjectStore('sync_queue', { keyPath: 'id', autoIncrement: true });
        s.createIndex('by_created',   'createdAt');
        s.createIndex('by_operation', 'operation');
      }
      // categories_cache
      if (!db.objectStoreNames.contains('categories_cache')) {
        db.createObjectStore('categories_cache', { keyPath: 'id' });
      }
    },
  });
  return _db;
}

// Normalisasi dokumen Appwrite → format IDB (keyPath: 'id')
// Appwrite memakai $id, $createdAt, $updatedAt — IDB butuh field 'id' biasa.
function normalize(doc) {
  return {
    ...doc,
    id:         doc.id        || doc.$id         || '',
    createdAt:  doc.createdAt || doc.$createdAt  || '',
    updatedAt:  doc.updatedAt || doc.$updatedAt  || '',
  };
}

const idb = {
  async putMeta(doc) {
    const db = await getDB();
    return db.put('documents_meta', { ...normalize(doc), cachedAt: Date.now() });
  },
  async getMeta(id) {
    const db = await getDB();
    return db.get('documents_meta', id);
  },
  async getAllMeta() {
    const db = await getDB();
    return db.getAll('documents_meta');
  },
  async deleteMeta(id) {
    const db = await getDB();
    return db.delete('documents_meta', id);
  },
  async putBlob(fileId, blob) {
    const db = await getDB();
    return db.put('pdf_blobs', { fileId, blob, cachedAt: Date.now(), size: blob.size });
  },
  async getBlob(fileId, ignoreTTL = false) {
    const db = await getDB();
    const row = await db.get('pdf_blobs', fileId);
    if (!row) return null;
    // Skip TTL untuk offline blob (tempId) — jangan hapus saat sync
    if (!ignoreTTL && Date.now() - row.cachedAt > CFG.blobTTL) {
      await db.delete('pdf_blobs', fileId);
      return null;
    }
    return row.blob;
  },
  async deleteBlob(fileId) {
    const db = await getDB();
    return db.delete('pdf_blobs', fileId);
  },
  async enqueue(op) {
    const db = await getDB();
    return db.add('sync_queue', { ...op, createdAt: Date.now(), retryCount: 0 });
  },
  async getQueue() {
    const db = await getDB();
    return db.getAll('sync_queue');
  },
  async dequeue(id) {
    const db = await getDB();
    return db.delete('sync_queue', id);
  },
  async updateQueueRetry(item) {
    const db = await getDB();
    return db.put('sync_queue', { ...item, retryCount: item.retryCount + 1 });
  },
  async putCategory(cat) {
    const db = await getDB();
    return db.put('categories_cache', normalize(cat));
  },
  async getAllCategories() {
    const db = await getDB();
    return db.getAll('categories_cache');
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 5. APPWRITE SDK WRAPPER
// ─────────────────────────────────────────────────────────────────────────────
const client = new Client().setEndpoint(CFG.endpoint).setProject(CFG.projectId);
const account   = new Account(client);
const databases = new Databases(client);
const storage   = new Storage(client);

const aw = {
  // Auth
  async login(email, password) {
    return account.createEmailPasswordSession(email, password);
  },
  async register(name, email, password) {
    await account.create(ID.unique(), email, password, name);
    return aw.login(email, password);
  },
  async logout() {
    return account.deleteSession('current');
  },
  async getUser() {
    return account.get();
  },

  // Documents
  async listDocuments(queries = []) {
    return databases.listDocuments(CFG.dbId, CFG.colDocs, queries);
  },
  async getDocument(id) {
    return databases.getDocument(CFG.dbId, CFG.colDocs, id);
  },
  async createDocument(data) {
    return databases.createDocument(CFG.dbId, CFG.colDocs, ID.unique(), data, [
      Permission.read(Role.user(data.uploadedBy)),
      Permission.update(Role.user(data.uploadedBy)),
      Permission.delete(Role.user(data.uploadedBy)),
    ]);
  },
  async updateDocument(id, data) {
    return databases.updateDocument(CFG.dbId, CFG.colDocs, id, data);
  },
  async deleteDocument(id) {
    return databases.deleteDocument(CFG.dbId, CFG.colDocs, id);
  },

  // Storage
  async uploadFile(file, onProgress) {
    // Appwrite SDK v13+: createFile(bucketId, fileId, file, permissions, onProgress)
    return storage.createFile(
      CFG.bucketId,
      ID.unique(),
      file,
      [], // permissions — kosong = inherit bucket permission
      onProgress
    );
  },
  async deleteFile(fileId) {
    return storage.deleteFile(CFG.bucketId, fileId);
  },
  // Download file sebagai Blob menggunakan fetch + JWT session token
  async downloadFileBlob(fileId) {
    // Ambil JWT session aktif dari Appwrite
    const jwt = await account.createJWT();
    const base = CFG.endpoint.replace(/\/+$/, '');
    const url  = `${base}/storage/buckets/${CFG.bucketId}/files/${fileId}/download?project=${CFG.projectId}`;
    const res  = await fetch(url, {
      headers: {
        'X-Appwrite-JWT': jwt.jwt,
        'X-Appwrite-Project': CFG.projectId,
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return res.blob();
  },

  // URL view langsung dengan JWT sebagai query param (untuk iframe fallback)
  getFileViewUrl(fileId) {
    const base = CFG.endpoint.replace(/\/+$/, '');
    return `${base}/storage/buckets/${CFG.bucketId}/files/${fileId}/view?project=${CFG.projectId}`;
  },

  // Categories
  async listCategories() {
    return databases.listDocuments(CFG.dbId, CFG.colCats, [Query.limit(100)]);
  },
  async createCategory(data) {
    return databases.createDocument(CFG.dbId, CFG.colCats, ID.unique(), data);
  },
  async deleteCategory(id) {
    return databases.deleteDocument(CFG.dbId, CFG.colCats, id);
  },

  // Log
  async log(action, documentId, metadata = {}) {
    const user = store.state.user;
    if (!user) return;
    return databases.createDocument(CFG.dbId, CFG.colLogs, ID.unique(), {
      userId: user.$id,
      action,
      documentId: documentId || '',
      metadata: JSON.stringify(metadata),
    }).catch(() => {});
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 6. SYNC ENGINE
// ─────────────────────────────────────────────────────────────────────────────
const sync = {
  isSyncing: false,

  async processSyncQueue() {
    if (this.isSyncing || !net.online) return;
    this.isSyncing = true;

    let successCount = 0;
    let failCount    = 0;

    try {
      const queue = await idb.getQueue();
      if (queue.length === 0) return;

      toast.show(`Menyinkronkan ${queue.length} perubahan...`, 'info');

      for (const item of queue) {
        // Lewati item yang sudah gagal 3x
        if (item.retryCount >= 3) {
          await idb.dequeue(item.id);
          failCount++;
          continue;
        }

        try {
          switch (item.operation) {

            case 'create_document': {
              const d       = item.payload.data;
              // tempId disimpan eksplisit di payload, fallback ke d.fileId
              const tempId  = item.payload.tempId || d.fileId;

              // 1. Ambil blob dari IDB — ignoreTTL=true agar offline blob tidak terhapus
              const blob = await idb.getBlob(tempId, true);
              if (!blob) throw new Error(`Blob offline tidak ditemukan (tempId: ${tempId}). Mungkin sudah terhapus.`);

              console.log(`[Sync] Upload file: ${d.fileName} (${(blob.size/1024).toFixed(1)} KB)`);

              // 2. Upload file ke Appwrite Storage
              const file    = new File([blob], d.fileName, { type: 'application/pdf' });
              const fileRes = await aw.uploadFile(file);
              console.log(`[Sync] File uploaded: ${fileRes.$id}`);

              // 3. Bersihkan field yang bukan attribute Appwrite
              const { id: _id, syncStatus: _s, $createdAt: _c, $updatedAt: _u,
                      $permissions: _p, $collectionId: _col, $databaseId: _db,
                      cachedAt: _ca, ...cleanData } = d;

              // 4. Simpan dokumen ke Appwrite DB dengan fileId asli
              const created = await aw.createDocument({
                ...cleanData,
                fileId: fileRes.$id,
              });

              // 5. Update IDB: hapus meta lama (tempId), simpan yang baru
              await idb.deleteMeta(tempId);
              await idb.deleteBlob(tempId);
              await idb.putMeta({ ...created, syncStatus: 'synced' });

              // 6. Cache blob dengan fileId asli
              await idb.putBlob(fileRes.$id, blob);

              // 7. Update state lokal: ganti dokumen tempId → created
              const idx = store.state.documents.findIndex(doc => doc.id === tempId || doc.$id === tempId);
              if (idx !== -1) store.state.documents.splice(idx, 1, created);
              else store.state.documents.unshift(created);

              break;
            }

            case 'update_document':
              await aw.updateDocument(item.payload.id, item.payload.data);
              break;

            case 'delete_document':
              await aw.deleteDocument(item.payload.id).catch(() => {});
              await aw.deleteFile(item.payload.fileId).catch(() => {});
              break;
          }

          await idb.dequeue(item.id);
          successCount++;

        } catch (e) {
          console.error(`[Sync] Gagal item ${item.id} (${item.operation}):`, e);
          // Tampilkan pesan error yang lebih informatif di toast
          const errMsg = e?.response?.message || e?.message || 'unknown error';
          console.error(`[Sync] Detail: ${errMsg}`);
          await idb.updateQueueRetry(item);
          failCount++;
        }
      }

      if (successCount > 0 && failCount === 0) {
        toast.show(`${successCount} perubahan berhasil disinkronkan`, 'success');
      } else if (successCount > 0 && failCount > 0) {
        toast.show(`${successCount} berhasil, ${failCount} gagal disinkronkan`, 'warning');
      } else if (failCount > 0) {
        toast.show(`Sinkronisasi gagal (${failCount} item)`, 'error');
      }

      await store.loadDocuments();
    } finally {
      this.isSyncing = false;
    }
  },

  init() {
    // Pantau perubahan status koneksi real
    net.onChange((online) => {
      // Update banner
      renderOfflineBanner(!online);
      if (online) {
        toast.show('Koneksi kembali. Menyinkronkan...', 'success');
        setTimeout(() => this.processSyncQueue(), 1500);
      } else {
        toast.show('Koneksi terputus. Mode offline aktif.', 'warning');
      }
    });
    // Service Worker background sync
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data?.type === 'SYNC_QUEUE') this.processSyncQueue();
      });
    }
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 7. STORE (State)
// ─────────────────────────────────────────────────────────────────────────────
const store = {
  state: {
    user:        null,
    documents:   [],
    categories:  [],
    loading:     false,
    viewMode:    'grid',   // 'grid' | 'list'
    searchQuery: '',
    filterCat:   '',
  },

  listeners: [],
  subscribe(fn) { this.listeners.push(fn); },
  notify() { this.listeners.forEach(fn => fn(this.state)); },

  setState(patch) {
    Object.assign(this.state, patch);
    this.notify();
  },

  async init() {
    try {
      if (isOnline()) {
        // Online: fetch dari Appwrite, update cache
        const user = await aw.getUser();
        localStorage.setItem('cached_user', JSON.stringify(user));
        this.setState({ user });
      } else {
        // Offline: restore dari localStorage cache
        const cached = localStorage.getItem('cached_user');
        if (cached) {
          this.setState({ user: JSON.parse(cached) });
        } else {
          // Belum pernah login sama sekali
          this.setState({ user: null });
          return;
        }
      }
      await this.loadDocuments();
      await this.loadCategories();
    } catch (e) {
      // Jika fetch gagal (misal timeout), coba fallback ke cache
      const cached = localStorage.getItem('cached_user');
      if (cached) {
        console.warn('[Store] getUser gagal, pakai cached user:', e.message);
        this.setState({ user: JSON.parse(cached) });
        await this.loadDocuments();
        await this.loadCategories();
      } else {
        this.setState({ user: null });
      }
    }
  },

  async loadDocuments() {
    this.setState({ loading: true });
    try {
      if (isOnline()) {
        const res = await aw.listDocuments([Query.orderDesc('$createdAt'), Query.limit(100)]);
        const docs = res.documents;
        for (const d of docs) await idb.putMeta(d);
        this.setState({ documents: docs });
      } else {
        const docs = await idb.getAllMeta();
        this.setState({ documents: docs });
      }
    } catch {
      const docs = await idb.getAllMeta();
      this.setState({ documents: docs });
    } finally {
      this.setState({ loading: false });
    }
  },

  async loadCategories() {
    try {
      if (isOnline()) {
        const res = await aw.listCategories();
        const cats = res.documents;
        for (const c of cats) await idb.putCategory(c);
        this.setState({ categories: cats });
      } else {
        const cats = await idb.getAllCategories();
        this.setState({ categories: cats });
      }
    } catch {
      const cats = await idb.getAllCategories();
      this.setState({ categories: cats });
    }
  },

  filteredDocuments() {
    let docs = this.state.documents;
    const q = this.state.searchQuery.toLowerCase().trim();
    const cat = this.state.filterCat;
    if (q) docs = docs.filter(d => d.title?.toLowerCase().includes(q) || d.description?.toLowerCase().includes(q) || d.tags?.some(t => t.toLowerCase().includes(q)));
    if (cat) docs = docs.filter(d => d.categoryId === cat);
    return docs;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 8. ROUTER
// ─────────────────────────────────────────────────────────────────────────────
const router = {
  routes: {},
  current: null,

  register(path, handler) {
    this.routes[path] = handler;
  },

  navigate(path, params = {}) {
    this.current = { path, params };
    this.render();
  },

  render() {
    const handler = this.routes[this.current?.path];
    if (handler) handler(this.current.params);
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 9. COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────

// ── Toast ──────────────────────────────────────────────────────────────────
const toast = {
  container: null,
  init() {
    this.container = document.createElement('div');
    this.container.className = 'toast-container';
    document.body.appendChild(this.container);
  },
  show(msg, type = 'info', duration = 3200) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span style="flex:1">${msg}</span><button class="btn-ghost btn-icon" style="color:rgba(255,255,255,.6);padding:2px">${ICONS.close}</button>`;
    el.querySelector('button').onclick = () => el.remove();
    this.container.appendChild(el);
    setTimeout(() => el.remove(), duration);
  },
};

// ── Modal ──────────────────────────────────────────────────────────────────
function showModal({ title, body, footer }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <div class="modal-title">${title}</div>
        <button class="btn btn-ghost btn-icon modal-close-btn">${ICONS.close}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>
  `;
  backdrop.querySelector('.modal-close-btn').onclick = () => backdrop.remove();
  backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.remove(); });
  document.body.appendChild(backdrop);
  return backdrop;
}

// ── Confirm dialog ─────────────────────────────────────────────────────────
function confirm(title, msg) {
  return new Promise(resolve => {
    const m = showModal({
      title,
      body: `<p style="color:var(--c-muted);line-height:1.6">${msg}</p>`,
      footer: `<button class="btn btn-secondary modal-cancel">Batal</button><button class="btn btn-danger modal-confirm">Hapus</button>`,
    });
    m.querySelector('.modal-cancel').onclick  = () => { m.remove(); resolve(false); };
    m.querySelector('.modal-confirm').onclick = () => { m.remove(); resolve(true); };
  });
}

// ── Offline banner ─────────────────────────────────────────────────────────
function renderOfflineBanner(offline) {
  const existing = document.getElementById('offline-banner');
  if (!offline) { existing?.remove(); return; }
  if (existing) return;
  const el = document.createElement('div');
  el.id = 'offline-banner';
  el.className = 'offline-banner';
  el.innerHTML = `${ICONS.wifi_off}<span>Anda sedang offline. Menampilkan data dari cache lokal.</span>`;
  document.getElementById('app').prepend(el);
}

// ── Sidebar ────────────────────────────────────────────────────────────────
function renderSidebar(activePath) {
  const { user } = store.state;
  const initial = user?.name?.[0]?.toUpperCase() || 'U';
  const navItems = [
    { path: 'dashboard',   label: 'Beranda',    icon: ICONS.home },
    { path: 'documents',   label: 'Dokumen',    icon: ICONS.file },
    { path: 'upload',      label: 'Upload PDF', icon: ICONS.upload },
    { path: 'categories',  label: 'Kategori',   icon: ICONS.folder },
    { path: 'settings',    label: 'Pengaturan', icon: ICONS.settings },
  ];
  return `
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-logo">
        ${ICONS.logo}
        <div class="sidebar-logo-text">
          Arsip Digital
          <span>Manajemen Dokumen</span>
        </div>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-section-label">Menu</div>
        ${navItems.map(item => `
          <div class="nav-item ${activePath === item.path ? 'active' : ''}" data-nav="${item.path}">
            ${item.icon}
            <span>${item.label}</span>
          </div>
        `).join('')}
      </nav>
      <div class="sidebar-footer">
        <div class="user-card" id="user-card">
          <div class="user-avatar">${initial}</div>
          <div style="min-width:0">
            <div class="user-name">${user?.name || 'Pengguna'}</div>
            <div class="user-email">${user?.email || ''}</div>
          </div>
          ${ICONS.logout}
        </div>
      </div>
    </aside>
  `;
}

// ── Shell Layout ───────────────────────────────────────────────────────────
function renderShell(activePath, topbarTitle, contentHtml, topbarActionsHtml = '') {
  document.getElementById('app').innerHTML = `
    ${!isOnline() ? `<div id="offline-banner" class="offline-banner">${ICONS.wifi_off}<span>Anda sedang offline. Data dari cache lokal.</span></div>` : ''}
    <div class="app-shell">
      ${renderSidebar(activePath)}
      <div class="main-content" id="main-content">
        <div class="topbar">
          <div class="topbar-title">${topbarTitle}</div>
          <div class="topbar-actions">${topbarActionsHtml}</div>
        </div>
        <div class="page" id="page-content">
          ${contentHtml}
        </div>
      </div>
    </div>
  `;

  // Sidebar nav listeners
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => router.navigate(el.dataset.nav));
  });

  // Logout
  document.getElementById('user-card')?.addEventListener('click', async () => {
    if (await confirm('Keluar', 'Yakin ingin keluar dari akun?')) {
      await aw.logout().catch(() => {});
      localStorage.removeItem('cached_user');
      store.setState({ user: null });
      router.navigate('login');
    }
  });
}

// ── Skeleton loader ────────────────────────────────────────────────────────
function skeletonDocGrid(n = 6) {
  return `<div class="doc-grid">${Array(n).fill(0).map(() => `
    <div class="card">
      <div class="skeleton" style="width:40px;height:48px;margin-bottom:12px"></div>
      <div class="skeleton" style="height:14px;margin-bottom:6px;border-radius:4px"></div>
      <div class="skeleton" style="height:12px;width:70%;border-radius:4px"></div>
    </div>
  `).join('')}</div>`;
}

// ── Format helpers ─────────────────────────────────────────────────────────
function fmtSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}
function fmtDate(dt) {
  if (!dt) return '—';
  return new Date(dt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
function slug(str) {
  return str.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. PAGES
// ─────────────────────────────────────────────────────────────────────────────

// ── LOGIN ──────────────────────────────────────────────────────────────────
function pageLogin() {
  document.getElementById('app').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-left">
        <div class="auth-logo">
          ${ICONS.logo}
          <span style="font-size:18px;font-weight:700">Arsip Digital</span>
        </div>
        <h1 class="auth-title">Masuk ke akun Anda</h1>
        <p class="auth-sub">Kelola arsip dokumen PDF dengan mudah dan aman.</p>

        <div class="form-group">
          <label class="form-label">Email</label>
          <input id="auth-email" class="form-input" type="email" placeholder="nama@domain.com" />
        </div>
        <div class="form-group">
          <label class="form-label">Password</label>
          <input id="auth-pass" class="form-input" type="password" placeholder="••••••••" />
          <div id="auth-error" class="form-error" style="display:none"></div>
        </div>
        <button id="btn-login" class="btn btn-primary" style="width:100%;justify-content:center;padding:11px">
          Masuk
        </button>
        <div class="auth-divider">atau</div>
        <p style="font-size:13px;text-align:center;color:var(--c-muted)">
          Belum punya akun? <span class="auth-link" id="go-register">Daftar sekarang</span>
        </p>
      </div>
      <div class="auth-right">
        <div style="max-width:360px;text-align:center">
          <div style="font-size:64px;margin-bottom:20px;line-height:1">
            <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
              <rect width="80" height="80" rx="20" fill="#f3f4f6"/>
              <path d="M20 18h28l12 12v32a2 2 0 01-2 2H20a2 2 0 01-2-2V20a2 2 0 012-2z" fill="#e5e7eb"/>
              <path d="M48 18v12a2 2 0 002 2h12" fill="#d1d5db"/>
              <path d="M26 38h28M26 46h20M26 54h14" stroke="#9ca3af" stroke-width="2.5" stroke-linecap="round"/>
            </svg>
          </div>
          <h3 style="font-size:20px;font-weight:700;margin-bottom:8px">Arsip Dokumen Digital</h3>
          <p style="color:var(--c-muted);font-size:14px;line-height:1.6">Simpan, cari, dan kelola dokumen PDF Anda kapan saja, bahkan tanpa koneksi internet.</p>
        </div>
      </div>
    </div>
  `;

  const btnLogin  = document.getElementById('btn-login');
  const errEl     = document.getElementById('auth-error');

  async function doLogin() {
    const email = document.getElementById('auth-email').value.trim();
    const pass  = document.getElementById('auth-pass').value;
    if (!email || !pass) { errEl.style.display = 'block'; errEl.textContent = 'Email dan password wajib diisi.'; return; }

    btnLogin.disabled = true;
    btnLogin.innerHTML = `<div class="spinner"></div> Masuk...`;
    errEl.style.display = 'none';

    try {
      await aw.login(email, pass);
      const user = await aw.getUser();
      localStorage.setItem('cached_user', JSON.stringify(user));
      store.setState({ user });
      await store.loadDocuments();
      await store.loadCategories();
      router.navigate('dashboard');
    } catch (e) {
      errEl.style.display = 'block';
      errEl.textContent = 'Email atau password salah.';
      btnLogin.disabled = false;
      btnLogin.textContent = 'Masuk';
    }
  }

  btnLogin.addEventListener('click', doLogin);
  document.getElementById('auth-pass').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  document.getElementById('go-register').addEventListener('click', () => router.navigate('register'));
}

// ── REGISTER ───────────────────────────────────────────────────────────────
function pageRegister() {
  document.getElementById('app').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-left">
        <div class="auth-logo">
          ${ICONS.logo}
          <span style="font-size:18px;font-weight:700">Arsip Digital</span>
        </div>
        <h1 class="auth-title">Buat akun baru</h1>
        <p class="auth-sub">Mulai kelola arsip dokumen Anda secara digital.</p>

        <div class="form-group">
          <label class="form-label">Nama Lengkap</label>
          <input id="reg-name" class="form-input" type="text" placeholder="Nama Anda" />
        </div>
        <div class="form-group">
          <label class="form-label">Email</label>
          <input id="reg-email" class="form-input" type="email" placeholder="nama@domain.com" />
        </div>
        <div class="form-group">
          <label class="form-label">Password</label>
          <input id="reg-pass" class="form-input" type="password" placeholder="Min. 8 karakter" />
          <div id="reg-error" class="form-error" style="display:none"></div>
        </div>
        <button id="btn-reg" class="btn btn-primary" style="width:100%;justify-content:center;padding:11px">
          Daftar
        </button>
        <div class="auth-divider">atau</div>
        <p style="font-size:13px;text-align:center;color:var(--c-muted)">
          Sudah punya akun? <span class="auth-link" id="go-login">Masuk</span>
        </p>
      </div>
      <div class="auth-right">
        <div style="max-width:360px;text-align:center">
          <svg width="80" height="80" viewBox="0 0 80 80" fill="none" style="margin:0 auto 20px">
            <rect width="80" height="80" rx="20" fill="#f3f4f6"/>
            <circle cx="40" cy="32" r="10" fill="#e5e7eb"/>
            <path d="M16 62c0-8 10.7-14 24-14s24 6 24 14" fill="#e5e7eb"/>
          </svg>
          <h3 style="font-size:20px;font-weight:700;margin-bottom:8px">Bergabung Sekarang</h3>
          <p style="color:var(--c-muted);font-size:14px;line-height:1.6">Gratis selamanya. Akses dari mana saja. Dukungan mode offline.</p>
        </div>
      </div>
    </div>
  `;

  const btnReg = document.getElementById('btn-reg');
  const errEl  = document.getElementById('reg-error');

  btnReg.addEventListener('click', async () => {
    const name  = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const pass  = document.getElementById('reg-pass').value;

    if (!name || !email || !pass) { errEl.style.display = 'block'; errEl.textContent = 'Semua field wajib diisi.'; return; }
    if (pass.length < 8) { errEl.style.display = 'block'; errEl.textContent = 'Password minimal 8 karakter.'; return; }

    btnReg.disabled = true;
    btnReg.innerHTML = `<div class="spinner"></div> Mendaftar...`;
    errEl.style.display = 'none';

    try {
      await aw.register(name, email, pass);
      const user = await aw.getUser();
      localStorage.setItem('cached_user', JSON.stringify(user));
      store.setState({ user });
      toast.show('Akun berhasil dibuat!', 'success');
      router.navigate('dashboard');
    } catch (e) {
      errEl.style.display = 'block';
      errEl.textContent = e.message || 'Pendaftaran gagal.';
      btnReg.disabled = false;
      btnReg.textContent = 'Daftar';
    }
  });

  document.getElementById('go-login').addEventListener('click', () => router.navigate('login'));
}

// ── DASHBOARD ──────────────────────────────────────────────────────────────
async function pageDashboard() {
  const { documents, categories } = store.state;
  const totalSize = documents.reduce((s, d) => s + (d.fileSize || 0), 0);
  const recentDocs = [...documents].slice(0, 5);

  const catMap = {};
  categories.forEach(c => { catMap[c.$id] = c.name; });

  renderShell('dashboard', 'Beranda', `
    <div class="page-header">
      <div class="page-title">Selamat datang, ${store.state.user?.name?.split(' ')[0] || 'Pengguna'}</div>
      <div class="page-subtitle">${fmtDate(new Date())} — ${isOnline() ? 'Terhubung ke server' : 'Mode offline'}</div>
    </div>

    <div class="stats-grid">
      <div class="card stat-card">
        <div class="stat-label">Total Dokumen</div>
        <div class="stat-value">${documents.length}</div>
        <div class="stat-sub">file PDF tersimpan</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Total Ukuran</div>
        <div class="stat-value">${fmtSize(totalSize)}</div>
        <div class="stat-sub">kapasitas digunakan</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Kategori</div>
        <div class="stat-value">${categories.length}</div>
        <div class="stat-sub">folder aktif</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Status</div>
        <div class="stat-value" style="font-size:20px;color:${isOnline() ? 'var(--c-green)' : 'var(--c-yellow)'}">
          ${isOnline() ? 'Online' : 'Offline'}
        </div>
        <div class="stat-sub">${isOnline() ? 'Data tersinkronisasi' : 'Cache lokal aktif'}</div>
      </div>
    </div>

    <div style="margin-bottom:28px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
        <h2 style="font-size:15px;font-weight:700">Dokumen Terbaru</h2>
        <button class="btn btn-ghost btn-sm" data-nav="documents">Lihat semua ${ICONS.chevronRight}</button>
      </div>
      ${recentDocs.length === 0
        ? `<div class="empty-state">
            <div class="empty-state-icon">${ICONS.file}</div>
            <div class="empty-state-title">Belum ada dokumen</div>
            <div class="empty-state-sub">Upload PDF pertama Anda untuk memulai</div>
          </div>`
        : `<div class="doc-list">
            ${recentDocs.map(d => `
              <div class="doc-row" data-doc-id="${d.$id}">
                <div style="color:var(--c-red);flex-shrink:0">${ICONS.pdf}</div>
                <div class="doc-row-info">
                  <div class="doc-row-title">${d.title}</div>
                  <div class="doc-row-meta">${fmtSize(d.fileSize)} · ${fmtDate(d.$createdAt)} ${d.categoryId ? `· <span style="color:var(--c-accent)">${catMap[d.categoryId] || ''}</span>` : ''}</div>
                </div>
                <button class="btn btn-ghost btn-icon btn-sm view-doc" data-id="${d.$id}" data-fid="${d.fileId}">${ICONS.eye}</button>
              </div>
            `).join('')}
          </div>`
      }
    </div>

    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
        <h2 style="font-size:15px;font-weight:700">Aksi Cepat</h2>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px">
        <button class="card card-hover" data-nav="upload" style="text-align:left;cursor:pointer;padding:18px">
          <div style="color:var(--c-accent);margin-bottom:10px">${ICONS.upload}</div>
          <div style="font-weight:600;font-size:13.5px;margin-bottom:3px">Upload PDF</div>
          <div style="font-size:12px;color:var(--c-muted)">Tambah dokumen baru</div>
        </button>
        <button class="card card-hover" data-nav="documents" style="text-align:left;cursor:pointer;padding:18px">
          <div style="color:var(--c-accent);margin-bottom:10px">${ICONS.search}</div>
          <div style="font-weight:600;font-size:13.5px;margin-bottom:3px">Cari Dokumen</div>
          <div style="font-size:12px;color:var(--c-muted)">Temukan arsip Anda</div>
        </button>
        <button class="card card-hover" data-nav="categories" style="text-align:left;cursor:pointer;padding:18px">
          <div style="color:var(--c-accent);margin-bottom:10px">${ICONS.folder}</div>
          <div style="font-weight:600;font-size:13.5px;margin-bottom:3px">Kelola Kategori</div>
          <div style="font-size:12px;color:var(--c-muted)">Atur folder arsip</div>
        </button>
      </div>
    </div>
  `,
  `<button class="btn btn-primary btn-sm" data-nav="upload">${ICONS.upload} Upload PDF</button>`
  );

  // quick view
  document.querySelectorAll('.view-doc').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      router.navigate('viewer', { id: btn.dataset.id, fileId: btn.dataset.fid });
    });
  });
  // row click
  document.querySelectorAll('.doc-row[data-doc-id]').forEach(row => {
    row.addEventListener('click', () => {
      const doc = documents.find(d => d.$id === row.dataset.docId);
      if (doc) router.navigate('viewer', { id: doc.$id, fileId: doc.fileId });
    });
  });
  // nav buttons
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => router.navigate(el.dataset.nav));
  });
}

// ── DOCUMENTS ──────────────────────────────────────────────────────────────
async function pageDocuments() {
  const { categories, viewMode } = store.state;
  const docs = store.filteredDocuments();
  const catMap = {};
  categories.forEach(c => { catMap[c.$id] = c; });

  const filterBar = `
    <div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap;align-items:center">
      <div class="search-bar" style="flex:1;min-width:200px">
        ${ICONS.search}
        <input id="search-input" type="search" placeholder="Cari dokumen..." value="${store.state.searchQuery}" />
      </div>
      <select id="filter-cat" class="form-input" style="width:auto;padding:8px 12px">
        <option value="">Semua Kategori</option>
        ${categories.map(c => `<option value="${c.$id}" ${store.state.filterCat === c.$id ? 'selected' : ''}>${c.name}</option>`).join('')}
      </select>
      <div style="display:flex;gap:4px;border:1px solid var(--c-border);border-radius:var(--radius-sm);overflow:hidden">
        <button class="btn btn-icon ${viewMode === 'grid' ? 'btn-primary' : 'btn-secondary'}" id="view-grid" style="border-radius:0;border:none">${ICONS.grid}</button>
        <button class="btn btn-icon ${viewMode === 'list' ? 'btn-primary' : 'btn-secondary'}" id="view-list" style="border-radius:0;border:none">${ICONS.list}</button>
      </div>
    </div>
  `;

  const docHtml = docs.length === 0
    ? `<div class="empty-state">
        <div class="empty-state-icon">${ICONS.file}</div>
        <div class="empty-state-title">Tidak ada dokumen ditemukan</div>
        <div class="empty-state-sub">${store.state.searchQuery ? 'Coba kata kunci lain' : 'Upload PDF untuk memulai'}</div>
      </div>`
    : viewMode === 'grid'
      ? `<div class="doc-grid">
          ${docs.map(d => `
            <div class="doc-card" data-id="${d.$id}" data-fid="${d.fileId}">
              <div class="doc-card-thumb">${ICONS.pdf}</div>
              <div class="doc-card-title">${d.title}</div>
              <div class="doc-card-meta">
                <span>${fmtSize(d.fileSize)}</span>
                <span>${fmtDate(d.$createdAt)}</span>
              </div>
              ${d.categoryId && catMap[d.categoryId] ? `<div style="margin-top:8px"><span class="tag tag-blue">${catMap[d.categoryId].name}</span></div>` : ''}
              <div class="doc-card-actions">
                <button class="btn btn-icon btn-secondary btn-sm view-btn" data-id="${d.$id}" data-fid="${d.fileId}" title="Buka">${ICONS.eye}</button>
                <button class="btn btn-icon btn-danger btn-sm delete-btn" data-id="${d.$id}" data-fid="${d.fileId}" data-title="${d.title}" title="Hapus">${ICONS.trash}</button>
              </div>
            </div>
          `).join('')}
        </div>`
      : `<div class="doc-list">
          ${docs.map(d => `
            <div class="doc-row" data-id="${d.$id}" data-fid="${d.fileId}">
              <div style="color:var(--c-red);flex-shrink:0">${ICONS.pdf}</div>
              <div class="doc-row-info">
                <div class="doc-row-title">${d.title}</div>
                <div class="doc-row-meta">${fmtSize(d.fileSize)} · ${fmtDate(d.$createdAt)} ${d.categoryId && catMap[d.categoryId] ? `· ${catMap[d.categoryId].name}` : ''}</div>
              </div>
              <div style="display:flex;gap:6px">
                <button class="btn btn-ghost btn-icon btn-sm view-btn" data-id="${d.$id}" data-fid="${d.fileId}">${ICONS.eye}</button>
                <button class="btn btn-ghost btn-icon btn-sm delete-btn" data-id="${d.$id}" data-fid="${d.fileId}" data-title="${d.title}" style="color:var(--c-red)">${ICONS.trash}</button>
              </div>
            </div>
          `).join('')}
        </div>`;

  renderShell('documents', 'Dokumen',
    filterBar + docHtml,
    `<button class="btn btn-primary btn-sm" data-nav="upload">${ICONS.plus} Upload PDF</button>`
  );

  // Search
  document.getElementById('search-input').addEventListener('input', e => {
    store.setState({ searchQuery: e.target.value });
    pageDocuments();
  });
  document.getElementById('filter-cat').addEventListener('change', e => {
    store.setState({ filterCat: e.target.value });
    pageDocuments();
  });
  document.getElementById('view-grid').addEventListener('click', () => { store.setState({ viewMode: 'grid' }); pageDocuments(); });
  document.getElementById('view-list').addEventListener('click', () => { store.setState({ viewMode: 'list' }); pageDocuments(); });

  // View
  document.querySelectorAll('.view-btn, .doc-card[data-id], .doc-row[data-id]').forEach(el => {
    el.addEventListener('click', e => {
      e.stopPropagation();
      const id  = el.dataset.id  || el.closest('[data-id]')?.dataset.id;
      const fid = el.dataset.fid || el.closest('[data-fid]')?.dataset.fid;
      if (id && fid) router.navigate('viewer', { id, fileId: fid });
    });
  });

  // Delete
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const { id, fid, title } = btn.dataset;
      const ok = await confirm('Hapus Dokumen', `Yakin ingin menghapus "<b>${title}</b>"? Tindakan ini tidak dapat dibatalkan.`);
      if (!ok) return;

      btn.disabled = true;
      try {
        if (isOnline()) {
          await aw.deleteDocument(id);
          await aw.deleteFile(fid).catch(() => {});
        } else {
          await idb.enqueue({ operation: 'delete_document', payload: { id, fileId: fid } });
        }
        await idb.deleteMeta(id);
        await idb.deleteBlob(fid);
        const docs = store.state.documents.filter(d => d.$id !== id);
        store.setState({ documents: docs });
        toast.show('Dokumen berhasil dihapus', 'success');
        pageDocuments();
      } catch {
        toast.show('Gagal menghapus dokumen', 'error');
        btn.disabled = false;
      }
    });
  });

  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => router.navigate(el.dataset.nav));
  });
}

// ── UPLOAD ─────────────────────────────────────────────────────────────────
function pageUpload() {
  const { categories } = store.state;
  let selectedFile = null;

  renderShell('upload', 'Upload PDF', `
    <div style="max-width:600px">
      <div class="page-header">
        <div class="page-title">Upload Dokumen PDF</div>
        <div class="page-subtitle">Unggah file PDF dan lengkapi informasi dokumen</div>
      </div>

      <div class="card" style="margin-bottom:20px">
        <div class="upload-zone" id="upload-zone">
          <input type="file" id="file-input" accept="application/pdf" />
          <div class="upload-zone-icon">${ICONS.upload}</div>
          <div class="upload-zone-title">Seret & lepas PDF di sini</div>
          <div class="upload-zone-sub">atau klik untuk memilih file · Maks. 50 MB</div>
        </div>
        <div id="file-preview" style="display:none;margin-top:16px;padding:14px;background:var(--c-surface);border-radius:var(--radius-sm);display:none;align-items:center;gap:12px">
          <div style="color:var(--c-red)">${ICONS.pdf}</div>
          <div style="flex:1;min-width:0">
            <div id="file-name" style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>
            <div id="file-size" style="font-size:12px;color:var(--c-muted)"></div>
          </div>
          <button class="btn btn-ghost btn-icon btn-sm" id="clear-file">${ICONS.close}</button>
        </div>
      </div>

      <div class="card">
        <div class="form-group">
          <label class="form-label">Judul Dokumen *</label>
          <input id="doc-title" class="form-input" type="text" placeholder="Contoh: Laporan Keuangan Q1 2025" />
        </div>
        <div class="form-group">
          <label class="form-label">Deskripsi</label>
          <textarea id="doc-desc" class="form-input" rows="3" placeholder="Deskripsi singkat dokumen (opsional)" style="resize:vertical"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Kategori</label>
          <select id="doc-cat" class="form-input">
            <option value="">-- Tanpa Kategori --</option>
            ${categories.map(c => `<option value="${c.$id}">${c.name}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Tags</label>
          <input id="doc-tags" class="form-input" type="text" placeholder="laporan, keuangan, 2025 (pisahkan dengan koma)" />
          <div class="form-hint">Pisahkan setiap tag dengan koma</div>
        </div>
        <div class="form-group" style="margin-bottom:0;display:flex;align-items:center;gap:10px">
          <input type="checkbox" id="doc-public" style="width:16px;height:16px;accent-color:var(--c-accent)" />
          <label for="doc-public" class="form-label" style="margin:0;cursor:pointer">Dokumen publik (dapat diakses semua pengguna)</label>
        </div>
      </div>

      <div id="progress-wrap" style="display:none;margin-top:16px">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px">
          <span id="progress-label">Mengunggah...</span>
          <span id="progress-pct">0%</span>
        </div>
        <div class="progress-bar"><div class="progress-bar-fill" id="progress-fill" style="width:0%"></div></div>
      </div>

      <div style="display:flex;gap:10px;margin-top:20px">
        <button id="btn-upload" class="btn btn-primary" disabled>
          ${ICONS.upload} Upload Dokumen
        </button>
        <button class="btn btn-secondary" data-nav="documents">Batal</button>
      </div>
    </div>
  `);

  const zone      = document.getElementById('upload-zone');
  const fileInput = document.getElementById('file-input');
  const preview   = document.getElementById('file-preview');
  const btnUpload = document.getElementById('btn-upload');
  const titleEl   = document.getElementById('doc-title');

  function setFile(file) {
    if (!file || file.type !== 'application/pdf') { toast.show('Hanya file PDF yang diizinkan', 'error'); return; }
    if (file.size > CFG.maxFileSize) { toast.show('Ukuran file melebihi 50 MB', 'error'); return; }
    selectedFile = file;
    document.getElementById('file-name').textContent = file.name;
    document.getElementById('file-size').textContent = fmtSize(file.size);
    preview.style.display = 'flex';
    if (!titleEl.value) titleEl.value = file.name.replace(/\.pdf$/i, '');
    btnUpload.disabled = false;
  }

  fileInput.addEventListener('change', e => setFile(e.target.files[0]));
  zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', ()  => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('drag-over'); setFile(e.dataTransfer.files[0]); });
  document.getElementById('clear-file').addEventListener('click', () => {
    selectedFile = null;
    fileInput.value = '';
    preview.style.display = 'none';
    btnUpload.disabled = true;
  });

  btnUpload.addEventListener('click', async () => {
    if (!selectedFile) return;
    const title = titleEl.value.trim();
    if (!title) { toast.show('Judul wajib diisi', 'error'); titleEl.focus(); return; }

    const tags = document.getElementById('doc-tags').value.split(',').map(t => t.trim()).filter(Boolean);
    const catId = document.getElementById('doc-cat').value;
    const isPublic = document.getElementById('doc-public').checked;
    const desc = document.getElementById('doc-desc').value.trim();

    btnUpload.disabled = true;
    btnUpload.innerHTML = `<div class="spinner"></div> Mengunggah...`;
    document.getElementById('progress-wrap').style.display = 'block';

    const updateProgress = (p) => {
      document.getElementById('progress-fill').style.width = `${p}%`;
      document.getElementById('progress-pct').textContent  = `${p}%`;
    };

    try {
      // Cek koneksi real-time sebelum memutuskan branch online/offline
      // Hindari nilai stale net._online yang belum terupdate
      const reallyOnline = navigator.onLine ? await net.check() : false;

      if (!reallyOnline) {
        // Offline: simpan blob lokal + enqueue
        const blobCopy = new Blob([await selectedFile.arrayBuffer()], { type: 'application/pdf' });
        const tempId   = `offline_${Date.now()}`;
        await idb.putBlob(tempId, blobCopy);

        // docMeta: data yang ditampilkan di UI lokal (boleh ada field IDB)
        const docMeta = {
          id: tempId,
          $id: tempId,
          title,
          description:  desc || null,
          fileId:       tempId,     // sementara, akan diganti saat sync
          fileName:     selectedFile.name,
          fileSize:     selectedFile.size,
          mimeType:     'application/pdf',
          categoryId:   catId || null,
          tags,
          isPublic,
          uploadedBy:   store.state.user.$id,
          viewCount:    0,
          syncStatus:   'pending',
          $createdAt:   new Date().toISOString(),
        };

        // payload queue: hanya field Appwrite attribute (tanpa id, syncStatus, dll)
        const queuePayload = {
          title,
          description:  desc || null,
          fileId:       tempId,     // sync engine akan replace ini dengan ID asli
          fileName:     selectedFile.name,
          fileSize:     selectedFile.size,
          mimeType:     'application/pdf',
          categoryId:   catId || null,
          tags,
          isPublic,
          uploadedBy:   store.state.user.$id,
          viewCount:    0,
        };

        await idb.putMeta(docMeta);
        await idb.enqueue({ operation: 'create_document', payload: { data: queuePayload, tempId } });
        store.state.documents.unshift(docMeta);
        toast.show('Disimpan offline, akan disinkronkan saat online', 'warning');
        router.navigate('documents');
        return;
      }

      updateProgress(10);
      const fileRes = await aw.uploadFile(selectedFile, (progress) => {
        const p = Math.round(10 + (progress.progress || 0) * 0.8);
        updateProgress(p);
        document.getElementById('progress-label').textContent = 'Mengunggah file...';
      });

      updateProgress(90);
      document.getElementById('progress-label').textContent = 'Menyimpan metadata...';

      const docData = {
        title, description: desc || null,
        fileId: fileRes.$id, fileName: selectedFile.name,
        fileSize: selectedFile.size, mimeType: 'application/pdf',
        categoryId: catId || null, tags,
        uploadedBy: store.state.user.$id,
        isPublic, viewCount: 0,
      };

      const created = await aw.createDocument(docData);
      await idb.putMeta({ ...created, syncStatus: 'synced' });
      store.state.documents.unshift(created);

      updateProgress(100);
      document.getElementById('progress-label').textContent = 'Selesai!';

      await aw.log('upload', created.$id, { fileName: selectedFile.name, fileSize: selectedFile.size });
      toast.show('Dokumen berhasil diupload!', 'success');
      setTimeout(() => router.navigate('documents'), 800);
    } catch (e) {
      console.error('[Upload] error:', e);
      // Network error saat dikira online → fallback simpan offline
      const isNetErr = e instanceof TypeError || (e.message || '').toLowerCase().includes('fetch');
      if (isNetErr && selectedFile) {
        try {
          const blobCopy     = new Blob([await selectedFile.arrayBuffer()], { type: 'application/pdf' });
          const tempId       = `offline_${Date.now()}`;
          await idb.putBlob(tempId, blobCopy);
          const title2       = document.getElementById('inp-title')?.value.trim() || selectedFile.name.replace(/\.pdf$/i,'');
          const desc2        = document.getElementById('inp-desc')?.value.trim()  || null;
          const catId2       = document.getElementById('sel-cat')?.value          || null;
          const isPublic2    = document.getElementById('chk-public')?.checked     ?? false;
          const tags2        = (document.getElementById('inp-tags')?.value || '').split(',').map(t => t.trim()).filter(Boolean);
          const docMeta = {
            id: tempId, $id: tempId, title: title2, description: desc2,
            fileId: tempId, fileName: selectedFile.name, fileSize: selectedFile.size,
            mimeType: 'application/pdf', categoryId: catId2, tags: tags2, isPublic: isPublic2,
            uploadedBy: store.state.user.$id, viewCount: 0,
            syncStatus: 'pending', $createdAt: new Date().toISOString(),
          };
          const queuePayload = {
            title: title2, description: desc2, fileId: tempId,
            fileName: selectedFile.name, fileSize: selectedFile.size,
            mimeType: 'application/pdf', categoryId: catId2, tags: tags2, isPublic: isPublic2,
            uploadedBy: store.state.user.$id, viewCount: 0,
          };
          await idb.putMeta(docMeta);
          await idb.enqueue({ operation: 'create_document', payload: { data: queuePayload, tempId } });
          store.state.documents.unshift(docMeta);
          net._set(false); // update status koneksi
          toast.show('Koneksi gagal. Dokumen disimpan offline, akan disinkronkan saat online.', 'warning');
          router.navigate('documents');
          return;
        } catch (fb) {
          console.error('[Upload] fallback offline gagal:', fb);
        }
      }
      toast.show('Upload gagal: ' + (e.message || 'Terjadi kesalahan'), 'error');
      btnUpload.disabled = false;
      btnUpload.innerHTML = `${ICONS.upload} Upload Dokumen`;
      document.getElementById('progress-wrap').style.display = 'none';
    }
  });

  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => router.navigate(el.dataset.nav));
  });
}

// ── VIEWER ─────────────────────────────────────────────────────────────────
async function pageViewer({ id, fileId }) {
  const doc = store.state.documents.find(d => d.$id === id) || await idb.getMeta(id);

  renderShell('documents', doc?.title || 'Lihat Dokumen', `
    <div style="height:calc(100vh - 60px - 60px - 48px);display:flex;flex-direction:column">
      <div class="viewer-bar">
        <button class="btn btn-secondary btn-sm" data-nav="documents">${ICONS.chevronRight} Kembali</button>
        <div style="flex:1;font-weight:600;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${doc?.title || 'Dokumen'}</div>
        <span style="font-size:12px;color:var(--c-muted)">${fmtSize(doc?.fileSize)}</span>
        <button class="btn btn-ghost btn-icon btn-sm" id="btn-download" title="Unduh">${ICONS.download}</button>
        <button class="btn btn-ghost btn-icon btn-sm" id="btn-share" title="Bagikan">${ICONS.link}</button>
      </div>
      <div id="pdf-container" class="viewer-frame" style="flex:1;display:flex;align-items:center;justify-content:center;background:var(--c-surface)">
        <div class="spinner" style="width:32px;height:32px;border-width:3px"></div>
      </div>
    </div>
  `);

  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => router.navigate(el.dataset.nav));
  });

  // Load PDF
  const pdfContainer = document.getElementById('pdf-container');
  async function loadPDF() {
    showPDFLoading();
    try {
      // 1. Cache IDB dulu (offline-first)
      const cached = await idb.getBlob(fileId);
      if (cached) {
        const ok = await validateAndRenderBlob(cached, 'cache');
        if (ok) return;
        // Cache corrupt — hapus dan fetch ulang
        await idb.deleteBlob(fileId);
      }

      if (!isOnline()) {
        showPDFError('File belum tersedia offline. Buka dokumen ini saat online terlebih dahulu.');
        return;
      }

      // 2. Fetch via JWT
      const blob = await aw.downloadFileBlob(fileId);
      const ok   = await validateAndRenderBlob(blob, 'fetch');
      if (ok) {
        await idb.putBlob(fileId, blob);
        await aw.updateDocument(id, { viewCount: (doc?.viewCount || 0) + 1, lastOpened: new Date().toISOString() }).catch(() => {});
        await aw.log('view', id);
      }
    } catch (err) {
      console.error('[Viewer] loadPDF error:', err);
      showPDFError(err.message || 'Terjadi kesalahan saat memuat dokumen.');
    }
  }

  // Validasi magic bytes PDF (%PDF-) sebelum render
  async function validateAndRenderBlob(blob, source) {
    try {
      const header = await blob.slice(0, 5).text();
      if (!header.startsWith('%PDF')) {
        console.warn(`[Viewer] Blob dari ${source} bukan PDF valid. Header:`, JSON.stringify(header));
        // Coba parse sebagai JSON untuk lihat error Appwrite
        const text = await blob.text();
        let msg = 'File bukan PDF valid';
        try {
          const json = JSON.parse(text);
          msg = json.message || json.type || msg;
        } catch {}
        showPDFError(msg);
        return false;
      }
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      renderPDF(url);
      return true;
    } catch (e) {
      showPDFError(e.message);
      return false;
    }
  }

  function renderPDF(src) {
    pdfContainer.innerHTML = `<iframe src="${src}" style="width:100%;height:100%;border:none;display:block" title="PDF Viewer"></iframe>`;
  }

  function showPDFLoading() {
    pdfContainer.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%"><div class="spinner" style="width:36px;height:36px;border-width:3px"></div></div>`;
  }

  function showPDFError(msg) {
    pdfContainer.innerHTML = `
      <div style="text-align:center;padding:48px;color:var(--c-muted)">
        <div style="color:var(--c-red);margin-bottom:12px">${ICONS.file}</div>
        <div style="font-weight:600;margin-bottom:6px;color:var(--c-text)">Gagal memuat dokumen</div>
        <div style="font-size:12px;max-width:320px;margin:0 auto;line-height:1.6">${msg}</div>
        <button class="btn btn-secondary btn-sm" style="margin-top:16px" id="btn-retry-pdf">Coba Lagi</button>
      </div>`;
    document.getElementById('btn-retry-pdf')?.addEventListener('click', loadPDF);
  }
  loadPDF();

  // Download
  document.getElementById('btn-download').addEventListener('click', async () => {
    const btn = document.getElementById('btn-download');
    btn.disabled = true;
    try {
      // Coba dari cache IDB dulu
      let blob = await idb.getBlob(fileId);

      if (!blob) {
        if (!isOnline()) { toast.show('File tidak tersedia saat offline', 'error'); return; }
        // Download via Appwrite SDK (ArrayBuffer → Blob)
        blob = await aw.downloadFileBlob(fileId);
        await idb.putBlob(fileId, blob);
      }

      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = doc?.fileName || 'dokumen.pdf';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 1000);
      await aw.log('download', id);
      toast.show('Mengunduh...', 'success');
    } catch (err) {
      console.error('[Download]', err);
      toast.show('Unduh gagal: ' + (err.message || 'kesalahan'), 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Share
  document.getElementById('btn-share').addEventListener('click', async () => {
    if (!isOnline()) { toast.show('Berbagi tidak tersedia saat offline', 'warning'); return; }
    try {
      const token = crypto.randomUUID();
      await databases.createDocument(CFG.dbId, CFG.colLinks, ID.unique(), {
        documentId: id,
        token,
        allowDownload: true,
        createdBy: store.state.user.$id,
      });
      const link = `${location.origin}/shared/${token}`;
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.show('Tautan disalin ke clipboard!', 'success');
    } catch {
      toast.show('Gagal membuat tautan berbagi', 'error');
    }
  });
}

// ── CATEGORIES ─────────────────────────────────────────────────────────────
async function pageCategories() {
  const { categories } = store.state;

  renderShell('categories', 'Kategori', `
    <div style="max-width:640px">
      <div class="page-header">
        <div class="page-title">Kelola Kategori</div>
        <div class="page-subtitle">Atur folder untuk mengorganisir dokumen</div>
      </div>

      <div class="card" style="margin-bottom:20px;padding:20px">
        <div style="font-size:14px;font-weight:600;margin-bottom:14px">Tambah Kategori Baru</div>
        <div style="display:flex;gap:10px;align-items:flex-end">
          <div class="form-group" style="flex:1;margin-bottom:0">
            <label class="form-label">Nama Kategori</label>
            <input id="cat-name" class="form-input" type="text" placeholder="Contoh: Keuangan, Kontrak, SDM..." />
          </div>
          <div class="form-group" style="margin-bottom:0">
            <label class="form-label">Warna</label>
            <input id="cat-color" class="form-input" type="color" value="#6366F1" style="width:48px;height:40px;padding:4px;cursor:pointer" />
          </div>
          <button id="btn-add-cat" class="btn btn-primary">${ICONS.plus} Tambah</button>
        </div>
      </div>

      <div id="cat-list">
        ${categories.length === 0
          ? `<div class="empty-state"><div class="empty-state-icon">${ICONS.folder}</div><div class="empty-state-title">Belum ada kategori</div><div class="empty-state-sub">Tambahkan kategori untuk mengorganisir dokumen</div></div>`
          : `<div class="doc-list">
              ${categories.map(c => `
                <div class="doc-row" style="cursor:default">
                  <div style="width:32px;height:32px;border-radius:8px;background:${c.color}20;display:flex;align-items:center;justify-content:center;flex-shrink:0">
                    <div style="width:10px;height:10px;border-radius:50%;background:${c.color}"></div>
                  </div>
                  <div class="doc-row-info">
                    <div class="doc-row-title">${c.name}</div>
                    <div class="doc-row-meta">/${c.slug} · ${store.state.documents.filter(d => d.categoryId === c.$id).length} dokumen</div>
                  </div>
                  <button class="btn btn-ghost btn-icon btn-sm delete-cat" data-id="${c.$id}" data-name="${c.name}" style="color:var(--c-red)">${ICONS.trash}</button>
                </div>
              `).join('')}
            </div>`
        }
      </div>
    </div>
  `);

  document.getElementById('btn-add-cat').addEventListener('click', async () => {
    const name  = document.getElementById('cat-name').value.trim();
    const color = document.getElementById('cat-color').value;
    if (!name) { toast.show('Nama kategori wajib diisi', 'error'); return; }

    const btn = document.getElementById('btn-add-cat');
    btn.disabled = true;
    btn.innerHTML = `<div class="spinner"></div>`;

    try {
      const data = { name, slug: slug(name), color, createdBy: store.state.user.$id };
      const cat = await aw.createCategory(data);
      await idb.putCategory(cat);
      store.state.categories.push(cat);
      toast.show(`Kategori "${name}" berhasil ditambahkan`, 'success');
      pageCategories();
    } catch {
      toast.show('Gagal menambahkan kategori', 'error');
      btn.disabled = false;
      btn.innerHTML = `${ICONS.plus} Tambah`;
    }
  });

  document.querySelectorAll('.delete-cat').forEach(btn => {
    btn.addEventListener('click', async () => {
      const ok = await confirm('Hapus Kategori', `Yakin ingin menghapus kategori "<b>${btn.dataset.name}</b>"?`);
      if (!ok) return;
      try {
        await aw.deleteCategory(btn.dataset.id);
        store.setState({ categories: store.state.categories.filter(c => c.$id !== btn.dataset.id) });
        toast.show('Kategori dihapus', 'success');
        pageCategories();
      } catch {
        toast.show('Gagal menghapus kategori', 'error');
      }
    });
  });
}

// ── SETTINGS ───────────────────────────────────────────────────────────────
async function pageSettings() {
  const { user } = store.state;
  const [queue, blobs] = await Promise.all([idb.getQueue(), idb.getAllMeta()]);
  const pendingCount  = queue.length;
  const cachedCount   = blobs.length;

  renderShell('settings', 'Pengaturan', `
    <div style="max-width:560px">
      <div class="page-header">
        <div class="page-title">Pengaturan</div>
        <div class="page-subtitle">Kelola akun dan preferensi aplikasi</div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div style="font-size:13px;font-weight:600;color:var(--c-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:16px">Profil</div>
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:20px">
          <div class="user-avatar" style="width:48px;height:48px;font-size:18px">${user?.name?.[0]?.toUpperCase() || 'U'}</div>
          <div>
            <div style="font-weight:700;font-size:15px">${user?.name || '—'}</div>
            <div style="font-size:13px;color:var(--c-muted)">${user?.email || '—'}</div>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Ganti Password</label>
          <input id="new-pass" class="form-input" type="password" placeholder="Password baru (min. 8 karakter)" />
        </div>
        <div class="form-group" style="margin-bottom:0">
          <input id="confirm-pass" class="form-input" type="password" placeholder="Konfirmasi password baru" />
        </div>
        <button id="btn-change-pass" class="btn btn-secondary" style="margin-top:14px">Ganti Password</button>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div style="font-size:13px;font-weight:600;color:var(--c-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:16px">Penyimpanan Lokal</div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-size:13.5px;font-weight:500">Dokumen di-cache</div>
              <div style="font-size:12px;color:var(--c-muted)">Metadata tersimpan untuk akses offline</div>
            </div>
            <span class="tag">${cachedCount} dokumen</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-size:13.5px;font-weight:500">Antrian sinkronisasi</div>
              <div style="font-size:12px;color:var(--c-muted)">Operasi menunggu untuk disinkronkan</div>
            </div>
            <span class="tag ${pendingCount > 0 ? 'tag-blue' : ''}">${pendingCount} item</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:16px">
          ${pendingCount > 0 ? `<button id="btn-sync" class="btn btn-primary btn-sm">${ICONS.check} Sinkronkan Sekarang</button>` : ''}
          <button id="btn-clear-cache" class="btn btn-secondary btn-sm">${ICONS.trash} Hapus Cache</button>
        </div>
      </div>

      <div class="card">
        <div style="font-size:13px;font-weight:600;color:var(--c-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:16px">Tentang Aplikasi</div>
        <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--c-muted)">
          <div style="display:flex;justify-content:space-between"><span>Versi</span><span>1.0.0 b10</span></div>
          <div style="display:flex;justify-content:space-between"><span>Platform</span><span>PWA (Offline-First)</span></div>
          <div style="display:flex;justify-content:space-between"><span>Backend</span><span>Appwrite Cloud</span></div>
          <div style="display:flex;justify-content:space-between"><span>Cache lokal</span><span>IndexedDB</span></div>
        </div>
      </div>
    </div>
  `);

  document.getElementById('btn-change-pass')?.addEventListener('click', async () => {
    const np = document.getElementById('new-pass').value;
    const cp = document.getElementById('confirm-pass').value;
    if (!np || np.length < 8) { toast.show('Password minimal 8 karakter', 'error'); return; }
    if (np !== cp) { toast.show('Konfirmasi password tidak cocok', 'error'); return; }
    try {
      await account.updatePassword(np);
      toast.show('Password berhasil diubah', 'success');
      document.getElementById('new-pass').value = '';
      document.getElementById('confirm-pass').value = '';
    } catch {
      toast.show('Gagal mengubah password', 'error');
    }
  });

  document.getElementById('btn-sync')?.addEventListener('click', () => {
    sync.processSyncQueue();
  });

  document.getElementById('btn-clear-cache')?.addEventListener('click', async () => {
    const ok = await confirm('Hapus Cache', 'Hapus semua data cache lokal? Data akan dimuat ulang dari server.');
    if (!ok) return;
    const db = await getDB();
    await db.clear('documents_meta');
    await db.clear('pdf_blobs');
    toast.show('Cache lokal dihapus', 'success');
    pageSettings();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 11. APP BOOTSTRAP
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// SHARED VIEWER — halaman publik /shared/:token (tanpa login)
// ─────────────────────────────────────────────────────────────────────────────
async function pageSharedViewer(token) {
  // Render shell minimal tanpa sidebar (halaman publik)
  document.getElementById('app').innerHTML = `
    <div style="min-height:100vh;display:flex;flex-direction:column;background:var(--c-bg)">
      <div style="height:56px;border-bottom:1px solid var(--c-border);display:flex;align-items:center;padding:0 24px;gap:12px;background:var(--c-bg)">
        ${ICONS.logo}
        <span style="font-weight:700;font-size:15px">Arsip Digital</span>
        <span style="color:var(--c-border2);font-size:18px">|</span>
        <span style="font-size:13px;color:var(--c-muted)">Dokumen Dibagikan</span>
      </div>
      <div id="shared-content" style="flex:1;display:flex;align-items:center;justify-content:center;padding:32px">
        <div class="spinner" style="width:36px;height:36px;border-width:3px"></div>
      </div>
    </div>
  `;

  const container = document.getElementById('shared-content');

  function showError(msg) {
    container.innerHTML = `
      <div style="text-align:center;padding:48px;max-width:400px">
        <div style="width:56px;height:56px;background:var(--c-surface);border:1px solid var(--c-border);border-radius:var(--radius-lg);display:flex;align-items:center;justify-content:center;margin:0 auto 16px;color:var(--c-red)">${ICONS.file}</div>
        <div style="font-size:16px;font-weight:700;margin-bottom:8px">Tautan Tidak Valid</div>
        <div style="font-size:13px;color:var(--c-muted);line-height:1.6">${msg}</div>
      </div>`;
  }

  try {
    // 1. Cari shared_link berdasarkan token
    const res = await databases.listDocuments(CFG.dbId, CFG.colLinks, [
      Query.equal('token', token),
      Query.limit(1),
    ]);

    if (res.total === 0) {
      showError('Tautan tidak ditemukan atau sudah dihapus.');
      return;
    }

    const link = res.documents[0];

    // 2. Cek expiry
    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      showError('Tautan ini sudah kedaluwarsa.');
      return;
    }

    // 3. Ambil dokumen (koleksi isPublic=true atau via permission any)
    let doc;
    try {
      doc = await databases.getDocument(CFG.dbId, CFG.colDocs, link.documentId);
    } catch (e) {
      showError('Dokumen tidak ditemukan atau tidak dapat diakses.');
      return;
    }

    // 4. Tampilkan info dokumen + viewer
    container.innerHTML = `
      <div style="width:100%;max-width:960px;display:flex;flex-direction:column;gap:16px">
        <div style="display:flex;align-items:center;gap:14px;padding:16px 20px;background:var(--c-bg);border:1px solid var(--c-border);border-radius:var(--radius)">
          <div style="color:var(--c-red);flex-shrink:0">${ICONS.pdf}</div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${doc.title}</div>
            <div style="font-size:12px;color:var(--c-muted);margin-top:2px">${fmtSize(doc.fileSize)} · Dibagikan ${fmtDate(link.$createdAt)}</div>
          </div>
          ${link.allowDownload
            ? `<button id="btn-shared-dl" class="btn btn-secondary btn-sm">${ICONS.download} Unduh</button>`
            : ''}
        </div>
        <div id="shared-pdf-wrap" style="height:75vh;border:1px solid var(--c-border);border-radius:var(--radius);overflow:hidden;background:var(--c-surface);display:flex;align-items:center;justify-content:center">
          <div class="spinner" style="width:36px;height:36px;border-width:3px"></div>
        </div>
      </div>
    `;

    // 5. Load PDF — gunakan endpoint view publik (dokumen harus isPublic=true
    //    ATAU bucket permission mengizinkan Role.any() read)
    const pdfWrap = document.getElementById('shared-pdf-wrap');
    const base    = CFG.endpoint.replace(/\/+$/, '');
    const viewUrl = `${base}/storage/buckets/${CFG.bucketId}/files/${doc.fileId}/view?project=${CFG.projectId}`;

    // Cek apakah URL dapat diakses tanpa auth
    try {
      const probe = await fetch(viewUrl, { method: 'HEAD' });
      if (probe.ok) {
        // File publik — render langsung via iframe
        pdfWrap.innerHTML = `<iframe src="${viewUrl}" style="width:100%;height:100%;border:none" title="${doc.title}"></iframe>`;
      } else {
        // File privat — butuh JWT, hanya bisa jika user sudah login
        const session = await account.getSession('current').catch(() => null);
        if (!session) {
          pdfWrap.innerHTML = `
            <div style="text-align:center;padding:32px;color:var(--c-muted)">
              <div style="margin-bottom:12px">${ICONS.user}</div>
              <div style="font-weight:600;margin-bottom:6px;color:var(--c-text)">Login diperlukan</div>
              <div style="font-size:13px;margin-bottom:16px">File ini bersifat privat. Silakan login untuk melihatnya.</div>
              <button class="btn btn-primary" id="btn-shared-login">Login</button>
            </div>`;
          document.getElementById('btn-shared-login')?.addEventListener('click', () => {
            sessionStorage.setItem('redirect_after_login', location.pathname);
            router.navigate('login');
          });
          return;
        }
        // User sudah login — ambil JWT dan render
        const jwt = await account.createJWT();
        const res2 = await fetch(viewUrl, { headers: { 'X-Appwrite-JWT': jwt.jwt, 'X-Appwrite-Project': CFG.projectId } });
        if (!res2.ok) throw new Error(`HTTP ${res2.status}`);
        const blob = await res2.blob();
        const blobUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        pdfWrap.innerHTML = `<iframe src="${blobUrl}" style="width:100%;height:100%;border:none" title="${doc.title}"></iframe>`;
      }
    } catch (fetchErr) {
      pdfWrap.innerHTML = `
        <div style="text-align:center;padding:32px;color:var(--c-muted)">
          <div style="font-weight:600;margin-bottom:6px;color:var(--c-text)">Gagal memuat file</div>
          <div style="font-size:12px">${fetchErr.message}</div>
        </div>`;
    }

    // 6. Tombol unduh
    document.getElementById('btn-shared-dl')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-shared-dl');
      btn.disabled = true;
      try {
        const session = await account.getSession('current').catch(() => null);
        let blob;
        if (session) {
          const jwt = await account.createJWT();
          const dlUrl = `${base}/storage/buckets/${CFG.bucketId}/files/${doc.fileId}/download?project=${CFG.projectId}`;
          const r = await fetch(dlUrl, { headers: { 'X-Appwrite-JWT': jwt.jwt, 'X-Appwrite-Project': CFG.projectId } });
          blob = await r.blob();
        } else {
          const dlUrl = `${base}/storage/buckets/${CFG.bucketId}/files/${doc.fileId}/download?project=${CFG.projectId}`;
          const r = await fetch(dlUrl);
          if (!r.ok) throw new Error('Login diperlukan untuk mengunduh file privat');
          blob = await r.blob();
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = doc.fileName || 'dokumen.pdf';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 1000);
        toast.show('Mengunduh...', 'success');
      } catch (e) {
        toast.show('Unduh gagal: ' + e.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

  } catch (err) {
    console.error('[SharedViewer]', err);
    showError('Terjadi kesalahan: ' + (err.message || 'tidak diketahui'));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SERVICE WORKER REGISTRATION
// ─────────────────────────────────────────────────────────────────────────────
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', type: 'classic' });

      // Deteksi SW baru tersedia
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            // Tampilkan notifikasi update tersedia
            toast.show('Update tersedia. Muat ulang untuk memperbarui.', 'info', 8000);
          }
        });
      });

      // Kirim SKIP_WAITING jika ada SW waiting
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }

      // Auto reload setelah SW baru aktif
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) { refreshing = true; window.location.reload(); }
      });

      console.log('[SW] Registered:', reg.scope);
    } catch (err) {
      console.warn('[SW] Registration failed:', err.message);
    }
  });
}

function injectStyles() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
}

function registerRoutes() {
  router.register('login',      () => pageLogin());
  router.register('register',   () => pageRegister());
  router.register('dashboard',  () => pageDashboard());
  router.register('documents',  () => pageDocuments());
  router.register('upload',     () => pageUpload());
  router.register('viewer',     (p) => pageViewer(p));
  router.register('categories', () => pageCategories());
  router.register('settings',   () => pageSettings());
  router.register('shared',     (p) => pageSharedViewer(p.token));
}

async function main() {
  injectStyles();
  toast.init();
  registerRoutes();

  // Cek koneksi nyata, lalu mulai polling setiap 30 detik
  await net.check();
  net.startPolling(30000);

  // Tampilkan banner jika saat ini offline
  if (!net.online) renderOfflineBanner(true);

  sync.init();

  // Register Service Worker
  registerServiceWorker();

  // Init store (try to restore session)
  await store.init();

  // Cek apakah URL adalah shared link: /shared/:token
  const sharedMatch = location.pathname.match(/^\/shared\/([^/]+)/);
  if (sharedMatch) {
    router.navigate('shared', { token: sharedMatch[1] });
    return;
  }

  // Route based on auth state
  if (store.state.user) {
    // Cek redirect setelah login (dari shared page)
    const redirectPath = sessionStorage.getItem('redirect_after_login');
    if (redirectPath) {
      sessionStorage.removeItem('redirect_after_login');
      const m = redirectPath.match(/^\/shared\/([^/]+)/);
      if (m) { router.navigate('shared', { token: m[1] }); return; }
    }
    router.navigate('dashboard');
  } else {
    router.navigate('login');
  }

}

main();