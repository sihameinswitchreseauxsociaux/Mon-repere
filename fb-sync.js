import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  collection,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  getStorage,
  ref,
  uploadBytesResumable,
  getBytes,
  getMetadata,
  deleteObject
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-storage.js';

const IDLE_LABEL = 'Cloud connecté';
const DEVICE_ID_KEY = 'enquetes_device_id_v1';
const CACHE_DB_NAME = 'enquetes-cloud-cache';
const CACHE_DB_VER = 1;
const IMAGE_MAX_SIDE = 1600;
const IMAGE_QUALITY = 0.8;
const MAX_PIECES_LIMIT = 1400; // Marges sous la limite de 1500 des règles Firestore

let app = null;
let auth = null;
let db = null;
let storage = null;
let provider = null;
let authReady = false;
let currentUser = null;
let unsubEnquetes = null;
let cacheDbPromise = null;

let busy = false;
let syncStatus = 'off'; // 'off' | 'idle' | 'syncing' | 'offline' | 'error'
let syncLabel = '';
let lastError = '';
let lastExportAt = 0;
let lastImportAt = 0;
let lastReport = null;

const deviceId = getOrCreateDeviceId();
const listeners = new Set();
const bookStatuses = new Map(); // id -> { status, progress, error, version, updatedAt, sizeBytes, hasPending, canCancel, canRetry }
const activeTasks = new Map(); // id -> { task, cancelled, op }
const debounceTimers = new Map(); // id -> timeoutId
const remoteMetaById = new Map(); // id -> metadata doc data
const pullingIds = new Set();
let pendingQueue = new Map(); // id -> { id, reason, queuedAt }
let migrationState = {
  running: false,
  checking: false,
  legacyCount: 0,
  legacyBooks: [], // [{ id, title, kind, totalBytes, chunkCount, verified, migrated, deleted, status, progress, error }]
  lastCheckedAt: 0,
  lastError: ''
};
let flushingQueue = false;
let settingsDebounceTimer = null;

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

/* ---------------------------------------------------------------- helpers */
function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      const rand = (crypto?.randomUUID ? crypto.randomUUID().replace(/-/g, '') : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12)));
      id = 'dev_' + rand.slice(0, 24);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch (_) {
    return 'dev_' + Date.now().toString(36);
  }
}

function sanitizeId(raw) {
  const s = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return s || 'enquete_' + Date.now().toString(36);
}

function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return b + ' o';
  if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' Ko';
  return (b / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
}

function cleanPlain(val) {
  if (val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(v => cleanPlain(v));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v === undefined) continue;
    out[k] = cleanPlain(v);
  }
  return out;
}

async function waitForAppHelpers(maxMs = 10000) {
  const start = Date.now();
  while (!window.__APP_HELPERS) {
    if (Date.now() - start > maxMs) return null;
    await new Promise(r => setTimeout(r, 40));
  }
  return window.__APP_HELPERS;
}

function keepOriginalImages() {
  const s = window.__APP_HELPERS?.getSettings?.();
  return !!(s && s.keepOriginalImages === true);
}

function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified || false,
      isAnonymous: u?.isAnonymous || false,
      tenantId: u?.tenantId || null,
      providerInfo: (u?.providerData || []).map(p => ({
        providerId: p.providerId,
        email: p.email
      }))
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return formatCloudError(error);
}

function formatCloudError(err, fallback = 'Erreur de synchronisation cloud') {
  const code = String(err?.code || '').toLowerCase();
  const raw = err instanceof Error ? err.message : String(err || '');
  const low = raw.toLowerCase();
  if (!navigator.onLine || code.includes('unavailable') || low.includes('offline') || low.includes('network') || low.includes('failed to fetch')) {
    return 'Hors ligne — vos modifications sont enregistrées localement et partiront dès le retour du réseau.';
  }
  if (code.includes('storage/unauthorized') || code.includes('permission-denied') || code.includes('permission_denied')) {
    return 'Accès refusé par les règles de sécurité Firebase. Vérifiez les règles Firestore/Storage et que votre e-mail Google est vérifié.';
  }
  if (code.includes('storage/bucket-not-found') || code.includes('storage/project-not-found') || low.includes('no default bucket')) {
    return 'Firebase Storage n’est pas encore activé dans la console Firebase.';
  }
  if (code.includes('storage/quota-exceeded') || low.includes('quota')) {
    return 'Quota gratuit Firebase atteint pour aujourd’hui. Réessayez demain ou libérez de l’espace.';
  }
  if (code.includes('storage/canceled') || low.includes('canceled') || low.includes('annul')) {
    return 'Transfert annulé.';
  }
  if (code.includes('storage/object-not-found')) {
    return 'Fichier introuvable sur Firebase Storage.';
  }
  if (code.includes('storage/retry-limit-exceeded')) {
    return 'Connexion trop lente ou instable — réessayez quand le réseau sera meilleur.';
  }
  if (code.includes('auth/popup-blocked')) {
    return 'Fenêtre de connexion bloquée par le navigateur. Autorisez les pop-ups pour ce site.';
  }
  return raw ? raw.slice(0, 220) : fallback;
}

function notify() {
  try { window.__APP_HELPERS?.updateCloudBtn?.(); } catch (_) { }
  const st = getState();
  for (const fn of listeners) {
    try { fn(st); } catch (e) { console.error(e); }
  }
}

function setStatus(st, lbl = '') {
  if (syncStatus === st && syncLabel === lbl) return;
  syncStatus = st;
  syncLabel = lbl;
  notify();
}

function setBookStatus(id, patch) {
  const key = String(id);
  const prev = bookStatuses.get(key) || { status: 'idle', progress: 0, error: '', version: 0, updatedAt: 0, sizeBytes: 0, hasPending: false, canCancel: false, canRetry: false };
  const next = { ...prev, ...patch };
  bookStatuses.set(key, next);
  try { window.__APP_HELPERS?.refreshBookSyncBadge?.(key, next); } catch (_) { }
  notify();
}

function getBookStatus(id) {
  const key = String(id || '');
  const st = bookStatuses.get(key);
  if (st) return { ...st };
  if (pendingQueue.has(key)) {
    return { status: navigator.onLine ? 'pending' : 'offline', progress: 0, error: '', version: 0, updatedAt: 0, sizeBytes: 0, hasPending: true, canCancel: false, canRetry: true };
  }
  return { status: currentUser ? (navigator.onLine ? 'idle' : 'offline') : 'off', progress: 0, error: '', version: 0, updatedAt: 0, sizeBytes: 0, hasPending: false, canCancel: false, canRetry: false };
}

/* ---------------------------------------------------------------- IndexedDB cache */
function openCacheDB() {
  if (cacheDbPromise) return cacheDbPromise;
  cacheDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VER);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets', { keyPath: 'hash' });
      if (!d.objectStoreNames.contains('states')) d.createObjectStore('states', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('backups')) d.createObjectStore('backups', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { cacheDbPromise = null; reject(req.error); };
  });
  return cacheDbPromise;
}

async function cacheGet(store, key) {
  try {
    const d = await openCacheDB();
    return await new Promise((resolve, reject) => {
      const tx = d.transaction(store, 'readonly');
      const rq = tx.objectStore(store).get(key);
      rq.onsuccess = () => resolve(rq.result ?? null);
      rq.onerror = () => reject(rq.error);
    });
  } catch (_) {
    return null;
  }
}

async function cachePut(store, val) {
  try {
    const d = await openCacheDB();
    await new Promise((resolve, reject) => {
      const tx = d.transaction(store, 'readwrite');
      tx.objectStore(store).put(val);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('Cloud cache write failed:', e);
  }
}

async function cacheGetAll(store) {
  try {
    const d = await openCacheDB();
    return await new Promise((resolve, reject) => {
      const tx = d.transaction(store, 'readonly');
      const rq = tx.objectStore(store).getAll();
      rq.onsuccess = () => resolve(rq.result || []);
      rq.onerror = () => reject(rq.error);
    });
  } catch (_) {
    return [];
  }
}

async function cacheDel(store, key) {
  try {
    const d = await openCacheDB();
    await new Promise((resolve, reject) => {
      const tx = d.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch (_) { }
}

async function saveConflictBackup(enqueteId, reason, version, stateUpdatedMs, data) {
  const id = `${sanitizeId(enqueteId)}_${Date.now()}`;
  await cachePut('backups', {
    id,
    enqueteId: String(enqueteId),
    at: Date.now(),
    reason: String(reason || 'conflit'),
    version: Number(version) || 0,
    stateUpdatedMs: Number(stateUpdatedMs) || 0,
    data
  });
  // Garde les 10 dernières sauvegardes de conflit par enquête
  try {
    const all = (await cacheGetAll('backups')).filter(b => b.enqueteId === String(enqueteId)).sort((a, b) => b.at - a.at);
    for (const old of all.slice(10)) await cacheDel('backups', old.id);
  } catch (_) { }
}

async function loadPendingQueue() {
  const rec = await cacheGet('meta', 'pendingQueue_' + (currentUser?.uid || 'anon'));
  pendingQueue = new Map();
  if (rec && Array.isArray(rec.items)) {
    for (const it of rec.items) {
      if (it && it.id) pendingQueue.set(String(it.id), it);
    }
  }
}

async function savePendingQueue() {
  await cachePut('meta', {
    key: 'pendingQueue_' + (currentUser?.uid || 'anon'),
    items: [...pendingQueue.values()]
  });
}

async function saveMetaStats() {
  if (!currentUser) return;
  await cachePut('meta', {
    key: 'stats_' + currentUser.uid,
    lastExportAt,
    lastImportAt
  });
}

async function loadMetaStats() {
  if (!currentUser) return;
  const rec = await cacheGet('meta', 'stats_' + currentUser.uid);
  lastExportAt = Number(rec?.lastExportAt) || 0;
  lastImportAt = Number(rec?.lastImportAt) || 0;
}

/* ---------------------------------------------------------------- hashing & compression */
async function sha256Hex(u8) {
  if (crypto?.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', u8);
      return [...new Uint8Array(digest)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) { }
  }
  let h = 5381;
  for (let i = 0; i < u8.length; i += Math.max(1, Math.floor(u8.length / 4096))) {
    h = ((h << 5) + h + u8[i]) | 0;
  }
  return 'h' + (h >>> 0).toString(16) + '_' + u8.length;
}

async function fastHashBlob(blob) {
  const size = blob.size;
  const sample = 65536;
  let u8;
  if (size <= sample * 3) {
    u8 = new Uint8Array(await blob.arrayBuffer());
  } else {
    const p1 = new Uint8Array(await blob.slice(0, sample).arrayBuffer());
    const mid = Math.floor(size / 2 - sample / 2);
    const p2 = new Uint8Array(await blob.slice(mid, mid + sample).arrayBuffer());
    const p3 = new Uint8Array(await blob.slice(size - sample, size).arrayBuffer());
    u8 = new Uint8Array(p1.byteLength + p2.byteLength + p3.byteLength + 8);
    u8.set(p1, 0);
    u8.set(p2, p1.byteLength);
    u8.set(p3, p1.byteLength + p2.byteLength);
    new DataView(u8.buffer).setFloat64(p1.byteLength + p2.byteLength + p3.byteLength, size);
  }
  return (await sha256Hex(u8)) + '_' + size;
}

async function dataUrlToBlob(dataUrl) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  const mime = m[1] || 'application/octet-stream';
  const isB64 = !!m[2];
  const raw = m[3] || '';
  if (!isB64) {
    return new Blob([decodeURIComponent(raw)], { type: mime });
  }
  const bin = atob(raw);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

function extFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('png')) return 'png';
  if (m.includes('gif')) return 'gif';
  if (m.includes('svg')) return 'svg';
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('json')) return 'json';
  return 'bin';
}

// Redimensionne (max ~1600 px côté long) et compresse en WebP (fallback JPEG q=0.8), sauf si l'utilisateur conserve les originaux.
async function compressImageBlob(inputBlob, { maxSide = IMAGE_MAX_SIDE, quality = IMAGE_QUALITY, keepOriginal = keepOriginalImages() } = {}) {
  if (!inputBlob || !(inputBlob instanceof Blob)) return inputBlob;
  const mime = String(inputBlob.type || '').toLowerCase();
  if (keepOriginal || !mime.startsWith('image/') || mime.includes('svg') || mime.includes('gif')) {
    return inputBlob;
  }
  // Ignore les tout petits fichiers (< 15 Ko) déjà légers
  if (inputBlob.size < 15 * 1024 && (mime.includes('webp') || mime.includes('jpeg'))) {
    return inputBlob;
  }
  try {
    let bitmap = null;
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(inputBlob);
    } else {
      const url = URL.createObjectURL(inputBlob);
      bitmap = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => { URL.revokeObjectURL(url); res(im); };
        im.onerror = err => { URL.revokeObjectURL(url); rej(err); };
        im.src = url;
      });
    }
    const w = bitmap.width || bitmap.naturalWidth || 1;
    const h = bitmap.height || bitmap.naturalHeight || 1;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, tw, th);
    if (typeof bitmap.close === 'function') bitmap.close();

    const encode = type => new Promise(resolve => canvas.toBlob(b => resolve(b), type, quality));
    let out = await encode('image/webp');
    if (!out || out.type !== 'image/webp') {
      out = await encode('image/jpeg');
    }
    if (out && out.size > 0 && (scale < 1 || out.size < inputBlob.size)) {
      return out;
    }
    return inputBlob;
  } catch (_) {
    return inputBlob;
  }
}

/* ---------------------------------------------------------------- split & hydrate dynamic data */
function compactRef(val, isDyn) {
  const s = val == null ? '' : String(val);
  if (!s) return '';
  if (s.startsWith('data:')) return '';
  if (isDyn && s.length > 512) return '';
  return s.slice(0, 1000);
}

function sanitizeClueForState(c, kind) {
  const isDyn = kind === 'dynamic';
  const obj = {
    id: String(c.id || ''),
    text: String(c.text || ''),
    color: String(c.color || '#ff243b'),
    hl: Array.isArray(c.hl) ? c.hl.map(n => parseInt(n, 10)).filter(Number.isFinite) : [],
    note: String(c.note || ''),
    done: !!c.done
  };
  if (c.origId != null) obj.origId = c.origId;
  if (c.titre) obj.titre = String(c.titre).slice(0, 200);
  const visRef = compactRef(c.visuel, isDyn);
  if (visRef) obj.visuel = visRef;
  if (Array.isArray(c.items) && c.items.length) {
    obj.items = c.items.slice(0, 300).map(it => ({
      fichier: compactRef(it.fichier, isDyn),
      src: isDyn ? '' : compactRef(it.src, false),
      label: String(it.label || '').slice(0, 200),
      actif: !!it.actif
    }));
  }
  if (c.cdp && typeof c.cdp === 'object') {
    obj.cdp = {
      texte: String(c.cdp.texte || ''),
      visuel: compactRef(c.cdp.visuel, isDyn) || null,
      img: isDyn ? '' : compactRef(c.cdp.img, false),
      images: Array.isArray(c.cdp.images)
        ? c.cdp.images.slice(0, 300).map(im => ({
            fichier: compactRef(im.fichier, isDyn),
            src: isDyn ? '' : compactRef(im.src, false),
            label: String(im.label || '').slice(0, 200),
            actif: !!im.actif
          }))
        : []
    };
  }
  if (c.img && !isDyn) {
    const imgStr = String(c.img);
    if (imgStr.length <= 200000) obj.img = imgStr;
  }
  if (c.imgOn || c.imgReplace) {
    obj.imgReplace = !!c.imgReplace;
    obj.imgOn = !!c.imgOn;
  }
  return obj;
}

function hydrateDynClues(book, dyn) {
  if (!book || book.kind !== 'dynamic' || !dyn) return;
  const resolve = window.__APP_HELPERS?.dynAssetUrl;
  const srcIndices = Array.isArray(dyn.indices) ? dyn.indices : [];
  (book.clues || []).forEach((c, idx) => {
    const ind = srcIndices.find(x => c.origId != null && x.id === c.origId) || srcIndices[idx] || null;
    if (ind) {
      if (!c.visuel && ind.visuel) c.visuel = ind.visuel;
      if (!c.img && ind.visuel) c.img = resolve ? (resolve(dyn, ind.visuel) || ind.visuel) : ind.visuel;
      if (Array.isArray(ind.images) && ind.images.length) {
        if (!Array.isArray(c.items) || !c.items.length) {
          c.items = ind.images.map(im => ({
            fichier: im.fichier || '',
            src: im.src || (resolve && im.fichier ? resolve(dyn, im.fichier) : '') || '',
            label: im.label || '',
            actif: !!im.actif
          }));
        } else {
          c.items.forEach((it, j) => {
            const rawIm = ind.images[j];
            if (!it.fichier && rawIm?.fichier) it.fichier = rawIm.fichier;
            if (!it.src) it.src = rawIm?.src || (resolve && it.fichier ? resolve(dyn, it.fichier) : '') || '';
          });
        }
      }
      if (ind.coup_de_pouce) {
        const rawCdp = ind.coup_de_pouce;
        if (!c.cdp) {
          c.cdp = {
            texte: (rawCdp.texte || '').trim(),
            visuel: rawCdp.visuel || null,
            img: rawCdp.visuel && resolve ? (resolve(dyn, rawCdp.visuel) || rawCdp.visuel) : (rawCdp.visuel || ''),
            images: Array.isArray(rawCdp.images)
              ? rawCdp.images.map(im => ({
                  fichier: im.fichier || '',
                  src: im.src || (resolve && im.fichier ? resolve(dyn, im.fichier) : '') || '',
                  label: im.label || '',
                  actif: !!im.actif
                }))
              : []
          };
        } else {
          if (!c.cdp.visuel && rawCdp.visuel) c.cdp.visuel = rawCdp.visuel;
          if (!c.cdp.img && c.cdp.visuel) c.cdp.img = resolve ? (resolve(dyn, c.cdp.visuel) || c.cdp.visuel) : c.cdp.visuel;
          if (Array.isArray(rawCdp.images) && Array.isArray(c.cdp.images)) {
            c.cdp.images.forEach((im, j) => {
              const rIm = rawCdp.images[j];
              if (!im.fichier && rIm?.fichier) im.fichier = rIm.fichier;
              if (!im.src) im.src = rIm?.src || (resolve && im.fichier ? resolve(dyn, im.fichier) : '') || '';
            });
          }
        }
      }
    }
    if (c.visuel && !c.img && resolve) {
      const u = resolve(dyn, c.visuel);
      if (u) c.img = u;
    }
    (c.items || []).forEach(it => {
      if (it.fichier && !it.src && resolve) {
        const u = resolve(dyn, it.fichier);
        if (u) it.src = u;
      }
    });
    if (c.cdp) {
      if (c.cdp.visuel && !c.cdp.img && resolve) {
        const u = resolve(dyn, c.cdp.visuel);
        if (u) c.cdp.img = u;
      }
      (c.cdp.images || []).forEach(im => {
        if (im.fichier && !im.src && resolve) {
          const u = resolve(dyn, im.fichier);
          if (u) im.src = u;
        }
      });
    }
  });
}

function buildLightState(book) {
  const kind = book.kind === 'dynamic' ? 'dynamic' : 'pdf';
  const copy = cleanPlain({ ...book });
  delete copy._sol;
  delete copy._solError;
  copy.kind = kind;
  copy.clues = (Array.isArray(book.clues) ? book.clues : []).filter(c => c && typeof c === 'object').map(c => sanitizeClueForState(c, kind));
  copy.notes = (Array.isArray(book.notes) ? book.notes : []).filter(n => n && typeof n === 'object').map(n => ({ id: String(n.id || ''), text: String(n.text || '') }));
  copy.disabled = (Array.isArray(book.disabled) ? book.disabled : []).map(x => parseInt(x, 10)).filter(n => Number.isInteger(n) && n >= 0);
  copy.ann = Array.isArray(book.ann) ? cleanPlain(book.ann) : [];
  copy.attempts = Array.isArray(book.attempts) ? cleanPlain(book.attempts) : [];
  copy.updatedMs = Number(book.updatedMs ?? book.updatedAt) || Date.now();
  copy.updatedAt = copy.updatedMs;
  return copy;
}

function computeProgressScore(b) {
  if (!b || typeof b !== 'object') return 0;
  let score = 0;
  if (b.status === 'done') score += 100000;
  else if (b.status === 'doing') score += 1000;
  if (Array.isArray(b.ann)) score += b.ann.length * 10;
  if (Array.isArray(b.clues)) {
    for (const c of b.clues) {
      if (!c) continue;
      if (c.done) score += 25;
      if (c.note && String(c.note).trim()) score += 5;
    }
  }
  if (Array.isArray(b.notes)) {
    for (const n of b.notes) {
      if (n && n.text && String(n.text).trim()) score += 5;
    }
  }
  if (Array.isArray(b.attempts)) score += b.attempts.length * 5;
  if (b.culprit && String(b.culprit).trim()) score += 50;
  return score;
}

// Extrait toutes les images data:URL d'une enquête dynamique en fichiers individuels dédupliqués + JSON meta léger.
async function extractDynAssets(dynInput, uid, enqueteId, keepOrig) {
  const dyn = typeof dynInput === 'string' ? JSON.parse(dynInput) : JSON.parse(JSON.stringify(dynInput));
  const assetBlobs = new Map(); // hash -> { hash, blob, mime, ext, nom }
  const dataUrlToHash = new Map(); // original dataUrl -> hash (évite double compression)

  const registerDataUrl = async (url, label) => {
    if (typeof url !== 'string' || !url.startsWith('data:')) return url;
    if (dataUrlToHash.has(url)) return '__asset_ref__:' + dataUrlToHash.get(url);
    const rawBlob = await dataUrlToBlob(url);
    if (!rawBlob) return url;
    const processed = await compressImageBlob(rawBlob, { keepOriginal: keepOrig });
    const hash = await fastHashBlob(processed);
    const mime = processed.type || rawBlob.type || 'image/webp';
    const ext = extFromMime(mime);
    if (!assetBlobs.has(hash)) {
      assetBlobs.set(hash, {
        hash,
        blob: processed,
        mime,
        ext,
        nom: String(label || (`image.${ext}`)).slice(0, 180),
        chemin: `users/${uid}/enquetes/${enqueteId}/assets/${hash}.${ext}`
      });
    }
    dataUrlToHash.set(url, hash);
    return '__asset_ref__:' + hash;
  };

  if (dyn.assets && typeof dyn.assets === 'object') {
    const newAssets = {};
    for (const [k, v] of Object.entries(dyn.assets)) {
      if (typeof v === 'string' && v.startsWith('data:')) {
        newAssets[k] = await registerDataUrl(v, k);
      } else {
        newAssets[k] = v;
      }
    }
    dyn.assets = newAssets;
  }

  for (const s of (dyn.suspects || [])) {
    if (s.img && String(s.img).startsWith('data:')) s.img = await registerDataUrl(s.img, s.nom || 'portrait');
    if (Array.isArray(s.badges)) {
      for (let i = 0; i < s.badges.length; i++) {
        if (String(s.badges[i]).startsWith('data:')) s.badges[i] = await registerDataUrl(s.badges[i], 'badge_' + i);
      }
    }
    if (Array.isArray(s.badgeGroups)) {
      for (const grp of s.badgeGroups) {
        if (!Array.isArray(grp)) continue;
        for (let i = 0; i < grp.length; i++) {
          if (String(grp[i]).startsWith('data:')) grp[i] = await registerDataUrl(grp[i], 'badge_g_' + i);
        }
      }
    }
  }

  for (const ind of (dyn.indices || [])) {
    if (ind.visuel && String(ind.visuel).startsWith('data:')) ind.visuel = await registerDataUrl(ind.visuel, 'indice_' + (ind.id ?? ''));
    for (const im of (ind.images || [])) {
      if (im.src && String(im.src).startsWith('data:')) im.src = await registerDataUrl(im.src, im.label || im.fichier || 'indice_img');
      if (im.fichier && String(im.fichier).startsWith('data:')) im.fichier = await registerDataUrl(im.fichier, im.label || 'indice_img');
    }
    if (ind.coup_de_pouce) {
      const cdp = ind.coup_de_pouce;
      if (cdp.visuel && String(cdp.visuel).startsWith('data:')) cdp.visuel = await registerDataUrl(cdp.visuel, 'cdp_' + (ind.id ?? ''));
      for (const im of (cdp.images || [])) {
        if (im.src && String(im.src).startsWith('data:')) im.src = await registerDataUrl(im.src, im.label || im.fichier || 'cdp_img');
        if (im.fichier && String(im.fichier).startsWith('data:')) im.fichier = await registerDataUrl(im.fichier, im.label || 'cdp_img');
      }
    }
  }

  const metaJson = JSON.stringify(dyn);
  const metaBlob = new Blob([metaJson], { type: 'application/json; charset=utf-8' });
  const metaHash = await fastHashBlob(metaBlob);
  const metaPiece = {
    nom: 'meta.json',
    chemin: `users/${uid}/enquetes/${enqueteId}/meta.json`,
    taille: metaBlob.size,
    hash: metaHash,
    mime: 'application/json',
    blob: metaBlob
  };

  // Si trop de pièces (> MAX_PIECES_LIMIT), regroupe les excédentaires dans un bundle JSON unique
  const rawAssetList = [...assetBlobs.values()];
  let finalAssets = rawAssetList;
  let bundlePiece = null;
  if (rawAssetList.length > MAX_PIECES_LIMIT - 2) {
    finalAssets = rawAssetList.slice(0, MAX_PIECES_LIMIT - 3);
    const overflow = rawAssetList.slice(MAX_PIECES_LIMIT - 3);
    const bundleObj = {};
    for (const a of overflow) {
      bundleObj[a.hash] = await blobToDataUrl(a.blob);
    }
    const bundleBlob = new Blob([JSON.stringify(bundleObj)], { type: 'application/json; charset=utf-8' });
    const bundleHash = await fastHashBlob(bundleBlob);
    bundlePiece = {
      nom: 'assets_bundle.json',
      chemin: `users/${uid}/enquetes/${enqueteId}/assets_bundle.json`,
      taille: bundleBlob.size,
      hash: bundleHash,
      mime: 'application/json',
      blob: bundleBlob
    };
  }

  return {
    metaPiece,
    assets: finalAssets,
    bundlePiece
  };
}

function replaceAssetRefsInObject(obj, refMap) {
  const resolveVal = v => {
    if (typeof v === 'string' && v.startsWith('__asset_ref__:')) {
      const h = v.slice('__asset_ref__:'.length);
      return refMap.get(h) || '';
    }
    return v;
  };
  if (obj.assets && typeof obj.assets === 'object') {
    for (const [k, v] of Object.entries(obj.assets)) {
      obj.assets[k] = resolveVal(v);
    }
  }
  for (const s of (obj.suspects || [])) {
    if (s.img) s.img = resolveVal(s.img);
    if (Array.isArray(s.badges)) s.badges = s.badges.map(resolveVal);
    if (Array.isArray(s.badgeGroups)) s.badgeGroups = s.badgeGroups.map(g => Array.isArray(g) ? g.map(resolveVal) : g);
  }
  for (const ind of (obj.indices || [])) {
    if (ind.visuel) ind.visuel = resolveVal(ind.visuel);
    for (const im of (ind.images || [])) {
      if (im.src) im.src = resolveVal(im.src);
      if (im.fichier) im.fichier = resolveVal(im.fichier);
    }
    if (ind.coup_de_pouce) {
      const cdp = ind.coup_de_pouce;
      if (cdp.visuel) cdp.visuel = resolveVal(cdp.visuel);
      for (const im of (cdp.images || [])) {
        if (im.src) im.src = resolveVal(im.src);
        if (im.fichier) im.fichier = resolveVal(im.fichier);
      }
    }
  }
  return obj;
}

/* ---------------------------------------------------------------- Storage resumable transfers */
function uploadBlobResumable(storagePath, blob, contentType, trackingId, onProgress) {
  const storageRef = ref(storage, storagePath);
  const task = uploadBytesResumable(storageRef, blob, {
    contentType: contentType || blob.type || 'application/octet-stream',
    cacheControl: 'private, max-age=31536000'
  });

  if (trackingId) {
    activeTasks.set(trackingId, { task, cancelled: false, op: 'upload' });
  }

  return new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      snapshot => {
        const pct = snapshot.totalBytes > 0 ? Math.min(100, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)) : 0;
        if (onProgress) onProgress(pct, snapshot.bytesTransferred, snapshot.totalBytes, snapshot.state);
      },
      err => {
        if (trackingId) activeTasks.delete(trackingId);
        reject(err);
      },
      () => {
        if (trackingId) activeTasks.delete(trackingId);
        resolve({ bytesTransferred: blob.size, path: storagePath });
      }
    );
  });
}

async function downloadStorageBytes(storagePath, mimeHint = 'application/octet-stream', maxBytes = 300 * 1024 * 1024) {
  const storageRef = ref(storage, storagePath);
  const ab = await getBytes(storageRef, maxBytes);
  return new Blob([ab], { type: mimeHint });
}

function cancelTransfer(bookId) {
  const key = String(bookId);
  const entry = activeTasks.get(key);
  if (entry && entry.task) {
    entry.cancelled = true;
    try { entry.task.cancel(); } catch (_) { }
    activeTasks.delete(key);
    setBookStatus(key, { status: 'error', error: 'Transfert annulé', canCancel: false, canRetry: true });
    return true;
  }
  return false;
}

function pauseTransfer(bookId) {
  const entry = activeTasks.get(String(bookId));
  if (entry && entry.task) {
    try {
      entry.task.pause();
      setBookStatus(bookId, { status: 'paused', canCancel: true, canRetry: false });
      return true;
    } catch (_) { }
  }
  return false;
}

function resumeTransfer(bookId) {
  const entry = activeTasks.get(String(bookId));
  if (entry && entry.task) {
    try {
      entry.task.resume();
      setBookStatus(bookId, { status: 'uploading', canCancel: true, canRetry: false });
      return true;
    } catch (_) { }
  }
  return false;
}

/* ---------------------------------------------------------------- core push / pull */
async function collectLocalBooks(H) {
  const byId = new Map();
  for (const b of (H.getBooks?.() || [])) {
    if (b && b.id != null) byId.set(String(b.id), b);
  }
  if (typeof H.dbAll === 'function') {
    try {
      for (const b of (await H.dbAll('books') || [])) {
        if (b && b.id != null && !byId.has(String(b.id))) byId.set(String(b.id), b);
      }
    } catch (_) { }
  }
  return [...byId.values()];
}

async function queuePendingUpload(bookId, reason = 'edit') {
  const key = String(bookId);
  pendingQueue.set(key, { id: key, reason, queuedAt: Date.now() });
  await savePendingQueue();
  setBookStatus(key, {
    status: navigator.onLine ? 'pending' : 'offline',
    hasPending: true,
    canRetry: true
  });
}

async function clearPendingUpload(bookId) {
  const key = String(bookId);
  if (pendingQueue.has(key)) {
    pendingQueue.delete(key);
    await savePendingQueue();
  }
}

async function pushBook(book, { includeHeavy = false, quiet = false } = {}) {
  if (!authReady || !currentUser || !db || !storage || !book) return false;
  const H = await waitForAppHelpers();
  if (!H) return false;

  const bookId = String(book.id);
  const enqueteId = sanitizeId(bookId);
  const uid = currentUser.uid;
  const docPath = `users/${uid}/enquetes/${enqueteId}`;

  if (!navigator.onLine) {
    await queuePendingUpload(bookId, includeHeavy ? 'heavy' : 'state');
    setStatus('offline', 'Hors ligne');
    return false;
  }

  // Marque localement comme sale avant envoi
  const localCachePrev = await cacheGet('states', enqueteId);
  const stateObj = buildLightState(book);
  const stateBlob = new Blob([JSON.stringify(stateObj)], { type: 'application/json; charset=utf-8' });
  const stateHash = await fastHashBlob(stateBlob);
  const statePath = `users/${uid}/enquetes/${enqueteId}/state.json`;
  const remoteExisting = remoteMetaById.get(enqueteId) || null;

  await cachePut('states', {
    id: enqueteId,
    bookId,
    version: Math.max(Number(localCachePrev?.version) || 0, Number(remoteExisting?.version) || 0),
    stateHash: localCachePrev?.stateHash || '',
    stateUpdatedMs: stateObj.updatedMs,
    deviceId,
    pieces: localCachePrev?.pieces || remoteExisting?.pieces || [],
    syncedAt: localCachePrev?.syncedAt || 0,
    dirty: true
  });

  try {
    setBookStatus(bookId, { status: 'uploading', progress: 0, error: '', canCancel: true, canRetry: false });
    if (!quiet) setStatus('syncing', `Envoi « ${book.title || enqueteId} »…`);

    let pieces = Array.isArray(remoteExisting?.pieces)
      ? remoteExisting.pieces.slice()
      : (Array.isArray(localCachePrev?.pieces) ? localCachePrev.pieces.slice() : []);

    let totalBytes = stateBlob.size;

    // 1. Pièces lourdes (uniquement si demandé ou jamais envoyées)
    const needHeavy = includeHeavy || !pieces.length;
    if (needHeavy) {
      let stored = await H.dbGet('files', book.id);
      if (!stored && book.kind === 'dynamic' && H.getCur?.()?.id === book.id && H.getDyn?.()) {
        stored = H.getDyn();
      }
      if (stored) {
        const existingPieceByHash = new Map(pieces.map(p => [p.hash, p]));
        if (book.kind === 'dynamic') {
          setBookStatus(bookId, { status: 'uploading', progress: 2, canCancel: true });
          const { metaPiece, assets, bundlePiece } = await extractDynAssets(stored, uid, enqueteId, keepOriginalImages());
          const allToUpload = [metaPiece, ...assets];
          if (bundlePiece) allToUpload.push(bundlePiece);

          // N'envoie QUE les pièces nouvelles ou dont le hash a changé
          const uploadPlan = allToUpload.filter(p => !existingPieceByHash.has(p.hash));
          const planTotalBytes = Math.max(1, uploadPlan.reduce((acc, p) => acc + p.blob.size, 0));
          let doneBytes = 0;

          for (const p of uploadPlan) {
            await uploadBlobResumable(p.chemin, p.blob, p.mime, bookId, (pct, loaded) => {
              const overall = Math.min(95, Math.round(((doneBytes + loaded) / planTotalBytes) * 95));
              setBookStatus(bookId, { status: 'uploading', progress: overall, canCancel: true });
              if (!quiet) setStatus('syncing', `Envoi « ${book.title || enqueteId} » · ${overall} %`);
            });
            doneBytes += p.blob.size;
            // Met en cache local IndexedDB pour ne JAMAIS retélécharger ce fichier !
            await cachePut('assets', { hash: p.hash, blob: p.blob, mime: p.mime, size: p.blob.size, cachedAt: Date.now() });
          }

          pieces = allToUpload.map(p => ({
            nom: p.nom.slice(0, 200),
            chemin: p.chemin,
            taille: p.blob.size,
            hash: p.hash,
            mime: p.mime,
            date: Date.now()
          }));
        } else {
          const pdfBlob = stored instanceof Blob ? stored : new Blob([stored], { type: 'application/pdf' });
          const pdfHash = await fastHashBlob(pdfBlob);
          const pdfPath = `users/${uid}/enquetes/${enqueteId}/source.pdf`;
          const alreadyThere = existingPieceByHash.has(pdfHash);
          if (!alreadyThere) {
            await uploadBlobResumable(pdfPath, pdfBlob, pdfBlob.type || 'application/pdf', bookId, pct => {
              const overall = Math.min(95, Math.round(pct * 0.95));
              setBookStatus(bookId, { status: 'uploading', progress: overall, canCancel: true });
              if (!quiet) setStatus('syncing', `Envoi « ${book.title || enqueteId} » · ${overall} %`);
            });
            await cachePut('assets', { hash: pdfHash, blob: pdfBlob, mime: pdfBlob.type || 'application/pdf', size: pdfBlob.size, cachedAt: Date.now() });
          }
          pieces = [{
            nom: 'source.pdf',
            chemin: pdfPath,
            taille: pdfBlob.size,
            hash: pdfHash,
            mime: pdfBlob.type || 'application/pdf',
            date: Date.now()
          }];
        }
      }
    }

    totalBytes = stateBlob.size + pieces.reduce((acc, p) => acc + (Number(p.taille) || 0), 0);

    // 2. Données légères (state.json)
    await uploadBlobResumable(statePath, stateBlob, 'application/json', bookId, pct => {
      const overall = needHeavy ? Math.min(99, 95 + Math.round(pct * 0.04)) : Math.min(99, pct);
      setBookStatus(bookId, { status: 'uploading', progress: overall, canCancel: true });
    });

    // 3. Métadonnées Firestore UNIQUEMENT (aucun contenu d'enquête)
    const docRef = doc(db, 'users', uid, 'enquetes', enqueteId);
    let existingDoc = remoteExisting;
    if (!existingDoc) {
      try {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          existingDoc = snap.data();
          remoteMetaById.set(enqueteId, existingDoc);
        }
      } catch (e) {
        handleFirestoreError(e, OperationType.GET, docPath);
      }
    }
    const prevVersion = Number(existingDoc?.version || localCachePrev?.version || 0);
    const nextVersion = prevVersion + 1;
    const isCreate = !existingDoc;

    const payload = {
      ownerId: uid,
      id: enqueteId,
      nom: String(book.title || 'Enquête').slice(0, 200),
      kind: book.kind === 'dynamic' ? 'dynamic' : 'pdf',
      tailleOctets: totalBytes,
      version: nextVersion,
      deviceId,
      cheminStorage: statePath,
      stateHash,
      stateUpdatedMs: stateObj.updatedMs,
      pieces,
      updatedAt: serverTimestamp(),
      createdAt: isCreate ? serverTimestamp() : existingDoc.createdAt
    };

    try {
      await setDoc(docRef, payload);
    } catch (fsErr) {
      throw new Error(handleFirestoreError(fsErr, isCreate ? OperationType.CREATE : OperationType.UPDATE, docPath));
    }

    remoteMetaById.set(enqueteId, { ...payload, createdAt: existingDoc?.createdAt || null, updatedAt: Date.now() });
    await cachePut('states', {
      id: enqueteId,
      bookId,
      version: nextVersion,
      stateHash,
      stateUpdatedMs: stateObj.updatedMs,
      deviceId,
      pieces,
      syncedAt: Date.now(),
      dirty: false
    });
    await clearPendingUpload(bookId);

    lastExportAt = Date.now();
    await saveMetaStats();

    setBookStatus(bookId, {
      status: 'synced',
      progress: 100,
      error: '',
      version: nextVersion,
      updatedAt: Date.now(),
      sizeBytes: totalBytes,
      hasPending: false,
      canCancel: false,
      canRetry: false
    });

    if (!quiet) {
      setStatus('idle', IDLE_LABEL);
    }
    return true;
  } catch (err) {
    console.error('pushBook failed:', err);
    const msg = formatCloudError(err);
    const offline = !navigator.onLine;
    if (offline) await queuePendingUpload(bookId, includeHeavy ? 'heavy' : 'state');
    setBookStatus(bookId, {
      status: offline ? 'offline' : 'error',
      error: msg,
      canCancel: false,
      canRetry: true
    });
    lastError = msg;
    if (!quiet) {
      setStatus(offline ? 'offline' : 'error', offline ? 'Hors ligne' : 'Erreur synchro');
    }
    return false;
  }
}

// Télécharge une enquête distante uniquement si nécessaire (respecte strictement le cache IndexedDB et le quota 1 Go/jour).
async function pullRemoteEnquete(meta, { forceHeavy = false } = {}) {
  if (!authReady || !currentUser || !storage || !meta?.id) return false;
  const enqueteId = sanitizeId(meta.id);
  if (pullingIds.has(enqueteId)) return false;
  const H = await waitForAppHelpers();
  if (!H) return false;

  const localCache = await cacheGet('states', enqueteId);
  const localBooks = await collectLocalBooks(H);
  const localBook = localBooks.find(b => sanitizeId(b.id) === enqueteId) || null;
  const bookId = localBook ? String(localBook.id) : enqueteId;

  // Ignore si déjà à la même version & même hash en cache local (zéro téléchargement superflu !)
  const sameState = localCache
    && !forceHeavy
    && localCache.version === meta.version
    && (!meta.stateHash || localCache.stateHash === meta.stateHash);

  if (sameState && localBook) {
    setBookStatus(bookId, {
      status: 'synced',
      progress: 100,
      version: meta.version,
      sizeBytes: Number(meta.tailleOctets) || 0,
      error: '',
      hasPending: false,
      canCancel: false,
      canRetry: false
    });
    return false;
  }

  pullingIds.add(enqueteId);
  try {
    setBookStatus(bookId, { status: 'downloading', progress: 5, error: '', canCancel: false, canRetry: false });

    // 1. Télécharge state.json uniquement si stateHash a changé
    let remoteState = null;
    if (!localBook || !localCache || localCache.stateHash !== meta.stateHash || forceHeavy) {
      const stateBlob = await downloadStorageBytes(meta.cheminStorage, 'application/json', 20 * 1024 * 1024);
      remoteState = JSON.parse(await stateBlob.text());
    } else {
      remoteState = buildLightState(localBook);
    }

    // Détection de conflit : cet appareil a des modifications non synchronisées ET l'autre appareil a aussi modifié !
    const localDirty = !!(localCache && localCache.dirty);
    const localMs = Number(localBook?.updatedMs ?? localBook?.updatedAt) || 0;
    const remoteMs = Number(meta.stateUpdatedMs || remoteState?.updatedMs) || 0;
    if (localBook && localDirty && meta.deviceId !== deviceId) {
      if (localMs > remoteMs) {
        // Version locale plus récente : sauvegarde l'ancienne version distante en secours, garde la locale et réenvoie !
        await saveConflictBackup(enqueteId, 'distant_ecrase', meta.version, remoteMs, remoteState);
        H.toast?.(`Conflit sur « ${localBook.title} » : votre version la plus récente est conservée (copie distante sauvegardée).`, 5500);
        await pushBook(localBook, { includeHeavy: false, quiet: true });
        return false;
      } else {
        // Version distante plus récente : sauvegarde l'ancienne version locale en secours, applique la distante.
        await saveConflictBackup(enqueteId, 'local_ecrase', localCache.version || 0, localMs, buildLightState(localBook));
        H.toast?.(`Conflit sur « ${localBook.title} » : la version plus récente d’un autre appareil est appliquée (copie locale sauvegardée).`, 5500);
      }
    }

    // 2. Télécharge les pièces lourdes UNIQUEMENT si absentes du cache IndexedDB (jamais retéléchargées si même hash !)
    const pieces = Array.isArray(meta.pieces) ? meta.pieces : [];
    const localFileExists = !!(await H.dbGet('files', bookId));
    const needReconstruct = forceHeavy || !localFileExists || JSON.stringify((localCache?.pieces || []).map(p => p.hash).sort()) !== JSON.stringify(pieces.map(p => p.hash).sort());

    let reconstructedFile = null;
    if (pieces.length && needReconstruct) {
      let done = 0;
      const getPieceBlobCached = async piece => {
        const cached = await cacheGet('assets', piece.hash);
        if (cached && cached.blob) {
          done++;
          setBookStatus(bookId, { status: 'downloading', progress: Math.min(95, Math.round((done / pieces.length) * 95)) });
          return cached.blob;
        }
        const blob = await downloadStorageBytes(piece.chemin, piece.mime || 'application/octet-stream');
        await cachePut('assets', { hash: piece.hash, blob, mime: piece.mime || blob.type, size: blob.size, cachedAt: Date.now() });
        done++;
        setBookStatus(bookId, { status: 'downloading', progress: Math.min(95, Math.round((done / pieces.length) * 95)) });
        return blob;
      };

      if (meta.kind === 'dynamic') {
        const metaPiece = pieces.find(p => p.nom === 'meta.json');
        if (metaPiece) {
          const metaBlob = await getPieceBlobCached(metaPiece);
          const dynObj = JSON.parse(await metaBlob.text());
          const refMap = new Map();

          const bundlePiece = pieces.find(p => p.nom === 'assets_bundle.json');
          if (bundlePiece) {
            const bBlob = await getPieceBlobCached(bundlePiece);
            const bObj = JSON.parse(await bBlob.text());
            for (const [h, durl] of Object.entries(bObj)) refMap.set(h, durl);
          }

          for (const p of pieces) {
            if (p.nom === 'meta.json' || p.nom === 'assets_bundle.json') continue;
            const blob = await getPieceBlobCached(p);
            const durl = await blobToDataUrl(blob);
            refMap.set(p.hash, durl);
          }

          replaceAssetRefsInObject(dynObj, refMap);
          reconstructedFile = dynObj;
        }
      } else {
        const pdfPiece = pieces.find(p => p.nom === 'source.pdf') || pieces[0];
        if (pdfPiece) {
          reconstructedFile = await getPieceBlobCached(pdfPiece);
        }
      }
    }

    // 3. Applique localement
    const mergedBook = {
      ...remoteState,
      id: bookId,
      updatedMs: remoteMs || Date.now(),
      updatedAt: remoteMs || Date.now()
    };

    if (reconstructedFile) {
      if (mergedBook.kind === 'dynamic') hydrateDynClues(mergedBook, reconstructedFile);
      await H.dbPut('files', reconstructedFile, bookId);
    } else if (mergedBook.kind === 'dynamic') {
      const existingDyn = await H.dbGet('files', bookId);
      if (existingDyn) hydrateDynClues(mergedBook, typeof existingDyn === 'string' ? JSON.parse(existingDyn) : existingDyn);
    }

    await H.dbPut('books', JSON.parse(JSON.stringify(mergedBook)));
    const arr = H.getBooks();
    const idx = arr.findIndex(x => String(x.id) === bookId);
    if (idx >= 0) arr[idx] = mergedBook;
    else arr.push(mergedBook);

    const cur = H.getCur();
    if (cur && String(cur.id) === bookId) {
      Object.assign(cur, mergedBook);
      H.onCurrentBookUpdated?.();
    } else {
      H.refreshUI?.();
    }

    await cachePut('states', {
      id: enqueteId,
      bookId,
      version: Number(meta.version) || 1,
      stateHash: meta.stateHash || '',
      stateUpdatedMs: remoteMs,
      deviceId: meta.deviceId || '',
      pieces,
      syncedAt: Date.now(),
      dirty: false
    });
    await clearPendingUpload(bookId);

    lastImportAt = Date.now();
    await saveMetaStats();

    setBookStatus(bookId, {
      status: 'synced',
      progress: 100,
      version: Number(meta.version) || 1,
      updatedAt: Date.now(),
      sizeBytes: Number(meta.tailleOctets) || 0,
      error: '',
      hasPending: false,
      canCancel: false,
      canRetry: false
    });
    return true;
  } catch (err) {
    console.error('pullRemoteEnquete failed:', err);
    const msg = formatCloudError(err);
    setBookStatus(bookId, {
      status: navigator.onLine ? 'error' : 'offline',
      error: msg,
      canCancel: false,
      canRetry: true
    });
    return false;
  } finally {
    pullingIds.delete(enqueteId);
  }
}

/* ---------------------------------------------------------------- real-time listener & queue */
function subscribeEnquetes(uid) {
  if (unsubEnquetes) {
    try { unsubEnquetes(); } catch (_) { }
    unsubEnquetes = null;
  }
  const colRef = collection(db, 'users', uid, 'enquetes');
  const q = query(colRef, where('ownerId', '==', uid), limit(100));
  unsubEnquetes = onSnapshot(
    q,
    async snapshot => {
      for (const change of snapshot.docChanges()) {
        const d = change.doc.data();
        const enqueteId = sanitizeId(change.doc.id);
        if (change.type === 'removed') {
          remoteMetaById.delete(enqueteId);
          continue;
        }
        remoteMetaById.set(enqueteId, d);
        if (d.deviceId === deviceId) {
          // Écho de notre propre appareil : met simplement le statut à jour sans retélécharger.
          setBookStatus(enqueteId, {
            status: 'synced',
            progress: 100,
            version: Number(d.version) || 1,
            sizeBytes: Number(d.tailleOctets) || 0,
            error: '',
            hasPending: false
          });
          continue;
        }
        await pullRemoteEnquete(d);
      }
      if (!busy && navigator.onLine) {
        setStatus('idle', IDLE_LABEL);
      }
    },
    err => {
      const msg = handleFirestoreError(err, OperationType.LIST, `users/${uid}/enquetes`);
      lastError = msg;
      setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur synchro' : 'Hors ligne');
    }
  );
}

async function flushPendingQueue() {
  if (!authReady || !currentUser || !navigator.onLine || flushingQueue || pendingQueue.size === 0) return;
  const H = await waitForAppHelpers();
  if (!H) return;
  flushingQueue = true;
  try {
    const books = await collectLocalBooks(H);
    const byId = new Map(books.map(b => [String(b.id), b]));
    const items = [...pendingQueue.values()];
    for (const it of items) {
      const book = byId.get(String(it.id));
      if (!book) {
        await clearPendingUpload(it.id);
        continue;
      }
      await pushBook(book, { includeHeavy: it.reason === 'heavy', quiet: true });
    }
    if (pendingQueue.size === 0) {
      setStatus('idle', IDLE_LABEL);
      H.toast?.('Modifications hors ligne synchronisées ✓', 3000);
    }
  } finally {
    flushingQueue = false;
  }
}

window.addEventListener('online', () => {
  if (currentUser) {
    setStatus('syncing', 'Reconnexion…');
    flushPendingQueue();
  }
});

window.addEventListener('offline', () => {
  if (currentUser) setStatus('offline', 'Hors ligne');
});

/* ---------------------------------------------------------------- export / import all */
async function exportToCloud() {
  if (!authReady || !currentUser || busy) return false;
  const H = await waitForAppHelpers();
  if (!H) return false;
  busy = true;
  lastError = '';
  const items = [];
  let okCount = 0;
  let skippedCount = 0;
  try {
    const localBooks = await collectLocalBooks(H);
    if (!localBooks.length) {
      H.toast?.('Aucune enquête à synchroniser.', 3000);
      return true;
    }
    for (let i = 0; i < localBooks.length; i++) {
      const b = localBooks[i];
      setStatus('syncing', `Synchro (${i + 1}/${localBooks.length})…`);
      const ok = await pushBook(b, { includeHeavy: true, quiet: true });
      if (ok) {
        okCount++;
        const st = getBookStatus(b.id);
        items.push({ title: b.title || b.id, sizeBytes: st.sizeBytes || 0, status: 'uploaded', detail: `À jour v${st.version || 1} (${fmtBytes(st.sizeBytes || 0)})` });
      } else {
        skippedCount++;
        items.push({ title: b.title || b.id, sizeBytes: 0, status: 'skipped', detail: getBookStatus(b.id).error || 'En attente' });
      }
    }
    lastReport = { op: 'export', at: Date.now(), total: localBooks.length, okCount, skippedCount, items };
    setStatus(skippedCount ? 'error' : 'idle', skippedCount ? `${okCount}/${localBooks.length} envoyées` : IDLE_LABEL);
    H.toast?.(`Synchronisation terminée : ${okCount}/${localBooks.length} enquête(s) ✓`, 3500);
    return skippedCount === 0;
  } finally {
    busy = false;
    notify();
  }
}

async function importFromCloud() {
  if (!authReady || !currentUser || busy) return false;
  const H = await waitForAppHelpers();
  if (!H) return false;
  busy = true;
  lastError = '';
  const items = [];
  let okCount = 0;
  let skippedCount = 0;
  try {
    setStatus('syncing', 'Vérification du cloud…');
    const colRef = collection(db, 'users', currentUser.uid, 'enquetes');
    const snap = await getDocs(query(colRef, where('ownerId', '==', currentUser.uid), limit(100)));
    const metas = snap.docs.map(d => d.data());
    if (!metas.length) {
      H.toast?.('Aucune enquête trouvée dans Firebase Storage.', 3500);
      setStatus('idle', IDLE_LABEL);
      return false;
    }
    for (let i = 0; i < metas.length; i++) {
      const m = metas[i];
      remoteMetaById.set(sanitizeId(m.id), m);
      setStatus('syncing', `Vérification (${i + 1}/${metas.length})…`);
      const changed = await pullRemoteEnquete(m);
      okCount++;
      items.push({ title: m.nom || m.id, sizeBytes: Number(m.tailleOctets) || 0, status: changed ? 'downloaded' : 'unchanged', detail: changed ? `Mise à jour v${m.version}` : 'Déjà en cache' });
    }
    lastReport = { op: 'import', at: Date.now(), total: metas.length, okCount, skippedCount, items };
    setStatus('idle', IDLE_LABEL);
    H.toast?.(`Bibliothèque vérifiée : ${metas.length} enquête(s) à jour ✓`, 3500);
    return true;
  } catch (err) {
    lastError = handleFirestoreError(err, OperationType.LIST, `users/${currentUser.uid}/enquetes`);
    setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur' : 'Hors ligne');
    H.toast?.(`Échec : ${lastError}`, 5000);
    return false;
  } finally {
    busy = false;
    notify();
  }
}

/* ---------------------------------------------------------------- legacy Firestore chunk migration */
async function gunzipIfNeeded(bytes, compressed) {
  if (!compressed) return bytes;
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Décompression gzip indisponible sur ce navigateur.');
  }
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

async function scanLegacyChunks() {
  if (!authReady || !currentUser || !db) return [];
  migrationState.checking = true;
  migrationState.lastError = '';
  notify();
  try {
    const uid = currentUser.uid;
    const saved = (await cacheGet('meta', 'migration_' + uid))?.books || {};
    const snap = await getDocs(query(collection(db, 'users', uid, 'books'), where('ownerId', '==', uid), limit(100)));
    const list = [];
    for (const d of snap.docs) {
      const b = d.data();
      const prev = saved[d.id] || {};
      list.push({
        id: d.id,
        title: b.title || d.id,
        kind: b.kind || 'pdf',
        totalBytes: Number(b.fileMeta?.totalBytes) || 0,
        chunkCount: Number(b.fileMeta?.chunkCount) || 0,
        compressed: !!b.fileMeta?.compressed,
        mime: b.fileMeta?.mime || (b.kind === 'dynamic' ? 'application/json' : 'application/pdf'),
        bookData: b,
        migrated: !!prev.migrated,
        verified: !!prev.verified,
        deleted: !!prev.deleted,
        status: prev.verified ? 'verified' : (prev.migrated ? 'migrated' : 'pending'),
        progress: prev.verified ? 100 : 0,
        error: ''
      });
    }
    migrationState.legacyBooks = list;
    migrationState.legacyCount = list.filter(x => !x.deleted).length;
    migrationState.lastCheckedAt = Date.now();
    return list;
  } catch (err) {
    migrationState.lastError = handleFirestoreError(err, OperationType.LIST, `users/${currentUser.uid}/books`);
    return [];
  } finally {
    migrationState.checking = false;
    notify();
  }
}

async function saveMigrationCheckpoint(uid) {
  const books = {};
  for (const it of migrationState.legacyBooks) {
    books[it.id] = { migrated: it.migrated, verified: it.verified, deleted: it.deleted };
  }
  await cachePut('meta', { key: 'migration_' + uid, books, updatedAt: Date.now() });
}

async function migrateLegacyChunks() {
  if (!authReady || !currentUser || !db || !storage || migrationState.running) return false;
  const H = await waitForAppHelpers();
  if (!H) return false;
  const uid = currentUser.uid;
  migrationState.running = true;
  migrationState.lastError = '';
  notify();
  try {
    if (!migrationState.legacyBooks.length) {
      await scanLegacyChunks();
    }
    const targets = migrationState.legacyBooks.filter(x => !x.verified && !x.deleted);
    if (!targets.length) {
      H.toast?.(migrationState.legacyBooks.length ? 'Toutes les anciennes enquêtes sont déjà migrées et vérifiées ✓' : 'Aucun ancien chunk Firestore à migrer.', 3500);
      return true;
    }

    for (const item of targets) {
      item.error = '';
      item.status = 'reading';
      item.progress = 5;
      notify();

      try {
        // 1. Lire et reconstruire les chunks existants dans users/{uid}/books/{bookId}/chunks
        const chunksRef = collection(db, 'users', uid, 'books', item.id, 'chunks');
        const cSnap = await getDocs(query(chunksRef, where('ownerId', '==', uid), limit(600)));
        const chunks = cSnap.docs.map(cd => cd.data()).sort((a, b) => (a.idx || 0) - (b.idx || 0));

        if (item.chunkCount > 0 && chunks.length < item.chunkCount) {
          throw new Error(`Chunks incomplets (${chunks.length}/${item.chunkCount}).`);
        }

        const arrays = [];
        let total = 0;
        for (const c of chunks) {
          const rawBin = c.bin;
          let u8;
          if (rawBin instanceof Uint8Array) u8 = rawBin;
          else if (rawBin && typeof rawBin.toUint8Array === 'function') u8 = rawBin.toUint8Array();
          else if (rawBin && rawBin.bytes) u8 = new Uint8Array(rawBin.bytes);
          else throw new Error(`Format de chunk invalide (idx=${c.idx}).`);
          arrays.push(u8);
          total += u8.byteLength;
        }
        const merged = new Uint8Array(total);
        let off = 0;
        for (const a of arrays) { merged.set(a, off); off += a.byteLength; }

        const decoded = await gunzipIfNeeded(merged, item.compressed);
        const restoredFile = item.kind === 'dynamic'
          ? JSON.parse(new TextDecoder().decode(decoded))
          : new Blob([decoded], { type: item.mime || 'application/pdf' });

        // Sauvegarde aussi en local si absente
        const enqueteId = sanitizeId(item.id);
        const bookLocal = { ...item.bookData };
        delete bookLocal.ownerId;
        delete bookLocal.fileMeta;
        delete bookLocal.createdAt;
        bookLocal.updatedMs = Number(bookLocal.updatedMs) || Date.now();
        bookLocal.updatedAt = bookLocal.updatedMs;

        await H.dbPut('files', restoredFile, bookLocal.id);
        if (bookLocal.kind === 'dynamic') hydrateDynClues(bookLocal, restoredFile);
        await H.dbPut('books', JSON.parse(JSON.stringify(bookLocal)));

        // 2. Upload vers Firebase Storage
        item.status = 'uploading';
        item.progress = 20;
        notify();

        const ok = await pushBook(bookLocal, { includeHeavy: true, quiet: true });
        if (!ok) {
          throw new Error(getBookStatus(bookLocal.id).error || 'Échec de l’envoi vers Firebase Storage.');
        }

        // 3. Vérification d'intégrité (taille de chaque fichier dans Storage)
        item.status = 'verifying';
        item.progress = 90;
        notify();

        const metaSnap = await getDoc(doc(db, 'users', uid, 'enquetes', enqueteId));
        if (!metaSnap.exists()) throw new Error('Document de métadonnées introuvable après l’envoi.');
        const newMeta = metaSnap.data();

        const stateMeta = await getMetadata(ref(storage, newMeta.cheminStorage));
        if (!stateMeta || stateMeta.size <= 0) throw new Error('Fichier state.json vide ou manquant sur Storage.');

        for (const p of (newMeta.pieces || [])) {
          const pMeta = await getMetadata(ref(storage, p.chemin));
          if (!pMeta || pMeta.size !== p.taille) {
            throw new Error(`Taille incohérente sur « ${p.nom} » (${pMeta?.size || 0} vs ${p.taille}).`);
          }
        }

        item.migrated = true;
        item.verified = true;
        item.status = 'verified';
        item.progress = 100;
        await saveMigrationCheckpoint(uid);
        notify();
      } catch (itemErr) {
        console.error('Migration error for', item.id, itemErr);
        item.status = 'error';
        item.error = formatCloudError(itemErr);
        notify();
      }
    }

    const doneCount = migrationState.legacyBooks.filter(x => x.verified).length;
    const errCount = migrationState.legacyBooks.filter(x => x.status === 'error').length;
    if (errCount) {
      H.toast?.(`Migration partielle : ${doneCount} vérifiée(s), ${errCount} erreur(s). Vous pouvez relancer pour reprendre.`, 6000);
    } else {
      H.toast?.(`Migration vérifiée : ${doneCount} enquête(s) transférée(s) vers Firebase Storage ✓`, 5000);
    }
    H.refreshUI?.();
    return errCount === 0;
  } finally {
    migrationState.running = false;
    notify();
  }
}

// Suppression EXPLICITE uniquement après confirmation de l'utilisateur et vérification préalable.
async function deleteVerifiedLegacyChunks() {
  if (!authReady || !currentUser || !db || migrationState.running) return false;
  const verified = migrationState.legacyBooks.filter(x => x.verified && !x.deleted);
  if (!verified.length) return false;
  const uid = currentUser.uid;
  migrationState.running = true;
  notify();
  let deletedCount = 0;
  try {
    for (const item of verified) {
      const cSnap = await getDocs(query(collection(db, 'users', uid, 'books', item.id, 'chunks'), where('ownerId', '==', uid), limit(600)));
      for (const cd of cSnap.docs) {
        await deleteDoc(cd.ref);
      }
      await deleteDoc(doc(db, 'users', uid, 'books', item.id));
      item.deleted = true;
      item.status = 'deleted';
      deletedCount++;
      await saveMigrationCheckpoint(uid);
      notify();
    }
    migrationState.legacyCount = migrationState.legacyBooks.filter(x => !x.deleted).length;
    window.__APP_HELPERS?.toast?.(`${deletedCount} ancien(s) dossier(s) de chunks supprimé(s) de Firestore ✓`, 4500);
    return true;
  } catch (err) {
    migrationState.lastError = handleFirestoreError(err, OperationType.DELETE, `users/${uid}/books`);
    window.__APP_HELPERS?.toast?.(`Erreur suppression : ${migrationState.lastError}`, 5500);
    return false;
  } finally {
    migrationState.running = false;
    notify();
  }
}

/* ---------------------------------------------------------------- public hooks for app.js */
function pushBookDebounced(book) {
  if (!authReady || !currentUser || !book) return;
  const key = String(book.id);
  const prev = debounceTimers.get(key);
  if (prev) clearTimeout(prev);
  debounceTimers.set(key, setTimeout(() => {
    debounceTimers.delete(key);
    pushBook(book, { includeHeavy: false, quiet: true });
  }, 2000));
}

async function pushBookAndFile(book, force = false) {
  if (!authReady || !currentUser || !book) return false;
  return pushBook(book, { includeHeavy: true, quiet: !force });
}

function pushSettingsDebounced() {
  if (!authReady || !currentUser || !db) return;
  if (settingsDebounceTimer) clearTimeout(settingsDebounceTimer);
  settingsDebounceTimer = setTimeout(async () => {
    try {
      const H = window.__APP_HELPERS;
      if (!H || !navigator.onLine) return;
      const uid = currentUser.uid;
      const refDoc = doc(db, 'users', uid);
      const snap = await getDoc(refDoc);
      const s = H.getSettings() || {};
      const cleanSet = cleanPlain({
        autosave: !!s.autosave,
        backupDays: Number(s.backupDays || 7),
        exportMode: String(s.exportMode || 'download'),
        keepOriginalImages: !!s.keepOriginalImages,
        sort: cleanPlain(s.sort || {}),
        filter: String(s.filter || 'all'),
        eraseMode: String(s.eraseMode || 'el'),
        eraseR: Number(s.eraseR || 16),
        shape: String(s.shape || 'cross'),
        hlOp: Number(s.hlOp ?? 0.5),
        sens: Number(s.sens ?? 1),
        scroll: String(s.scroll || 'v'),
        thick: Number(s.thick ?? 0.012),
        brushW: Number(s.brushW ?? 0.006),
        hide: cleanPlain(s.hide || {}),
        remind: s.remind !== false,
        ui: cleanPlain(s.ui || {}),
        welcome: cleanPlain(s.welcome || {})
      });
      const nowMs = Date.now();
      if (snap.exists()) {
        await setDoc(refDoc, {
          ownerId: uid,
          settings: cleanSet,
          settingsUpdatedMs: nowMs,
          createdAt: snap.data().createdAt || serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(refDoc, {
          ownerId: uid,
          settings: cleanSet,
          settingsUpdatedMs: nowMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${currentUser?.uid}`);
    }
  }, 2500);
}

async function downloadBookFile(book) {
  if (!authReady || !currentUser || !db || !book) return false;
  const enqueteId = sanitizeId(book.id);
  let meta = remoteMetaById.get(enqueteId);
  if (!meta) {
    try {
      const snap = await getDoc(doc(db, 'users', currentUser.uid, 'enquetes', enqueteId));
      if (snap.exists()) meta = snap.data();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}/enquetes/${enqueteId}`);
    }
  }
  if (!meta) return false;
  return pullRemoteEnquete(meta, { forceHeavy: true });
}

async function retryTransfer(bookId) {
  const H = await waitForAppHelpers();
  if (!H) return false;
  const book = (await collectLocalBooks(H)).find(b => String(b.id) === String(bookId));
  if (book) return pushBook(book, { includeHeavy: true, quiet: false });
  const meta = remoteMetaById.get(sanitizeId(bookId));
  if (meta) return pullRemoteEnquete(meta, { forceHeavy: true });
  return false;
}

async function deleteRemoteEnquete(bookId) {
  if (!authReady || !currentUser || !db || !storage) return false;
  const uid = currentUser.uid;
  const enqueteId = sanitizeId(bookId);
  try {
    const docRef = doc(db, 'users', uid, 'enquetes', enqueteId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const m = snap.data();
      if (m.cheminStorage) {
        try { await deleteObject(ref(storage, m.cheminStorage)); } catch (_) { }
      }
      for (const p of (m.pieces || [])) {
        try { await deleteObject(ref(storage, p.chemin)); } catch (_) { }
      }
      await deleteDoc(docRef);
    }
    remoteMetaById.delete(enqueteId);
    bookStatuses.delete(String(bookId));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/enquetes/${enqueteId}`);
    return false;
  }
}

/* ---------------------------------------------------------------- Auth & Startup */
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    // Une erreur permission-denied ici est normale (règle global deny sur /test/connection).
  }
}

async function initAuth() {
  if (app) return true;
  const resp = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
  if (!resp.ok) throw new Error('firebase-applet-config.json introuvable');
  const cfg = await resp.json();
  app = getApps().length ? getApp() : initializeApp(cfg);
  auth = getAuth(app);
  db = cfg.firestoreDatabaseId ? getFirestore(app, cfg.firestoreDatabaseId) : getFirestore(app);
  storage = cfg.storageBucket ? getStorage(app, `gs://${cfg.storageBucket}`) : getStorage(app);
  provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  testConnection();

  onAuthStateChanged(auth, async user => {
    authReady = true;
    currentUser = user || null;
    if (unsubEnquetes) {
      try { unsubEnquetes(); } catch (_) { }
      unsubEnquetes = null;
    }
    if (!currentUser) {
      busy = false;
      lastError = '';
      lastExportAt = 0;
      lastImportAt = 0;
      remoteMetaById.clear();
      bookStatuses.clear();
      setStatus('off', '');
      return;
    }

    await loadMetaStats();
    await loadPendingQueue();
    setStatus(navigator.onLine ? 'idle' : 'offline', navigator.onLine ? IDLE_LABEL : 'Hors ligne');
    subscribeEnquetes(currentUser.uid);
    if (navigator.onLine) flushPendingQueue();
    scanLegacyChunks().catch(() => { });
  });

  return true;
}

async function signIn() {
  await initAuth();
  try {
    setStatus('syncing', 'Connexion…');
    const result = await signInWithPopup(auth, provider);
    currentUser = result.user;
    lastError = '';
    setStatus(navigator.onLine ? 'idle' : 'offline', navigator.onLine ? IDLE_LABEL : 'Hors ligne');
    return true;
  } catch (err) {
    const cancelled = err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request');
    if (cancelled) {
      setStatus(currentUser ? 'idle' : 'off', currentUser ? IDLE_LABEL : '');
    } else {
      lastError = formatCloudError(err, 'Connexion annulée ou bloquée par le navigateur');
      setStatus('error', 'Erreur connexion');
      window.__APP_HELPERS?.toast?.(lastError, 4500);
    }
    return false;
  }
}

async function signOutCloud() {
  if (!auth || busy) return false;
  if (unsubEnquetes) {
    try { unsubEnquetes(); } catch (_) { }
    unsubEnquetes = null;
  }
  await signOut(auth);
  remoteMetaById.clear();
  bookStatuses.clear();
  lastExportAt = 0;
  lastImportAt = 0;
  lastReport = null;
  lastError = '';
  migrationState = { running: false, checking: false, legacyCount: 0, legacyBooks: [], lastCheckedAt: 0, lastError: '' };
  setStatus('off', '');
  return true;
}

function getState() {
  const signedIn = !!currentUser;
  const pendingCount = pendingQueue.size;
  return {
    ready: authReady,
    signedIn,
    hasToken: signedIn, // Firebase Auth gère la session persistante nativement
    needsReauth: false,
    busy,
    email: currentUser ? currentUser.email : '',
    name: currentUser ? (currentUser.displayName || currentUser.email || '') : '',
    status: syncStatus,
    label: syncLabel,
    lastError,
    lastExportAt,
    lastImportAt,
    lastReport,
    pendingCount,
    deviceId,
    migration: {
      ...migrationState,
      legacyBooks: migrationState.legacyBooks.map(b => ({ ...b }))
    },
    providerName: 'Firebase Storage'
  };
}

function subscribe(fn) {
  listeners.add(fn);
  try { fn(getState()); } catch (_) { }
  return () => listeners.delete(fn);
}

window.FB_SYNC = {
  init: initAuth,
  signIn,
  signOut: signOutCloud,
  exportToCloud,
  importFromCloud,
  syncNow: exportToCloud,
  pushBookAndFile,
  pushBookDebounced,
  pushSettingsDebounced,
  deleteBook: deleteRemoteEnquete,
  downloadBookFile,
  getBookStatus,
  cancelTransfer,
  pauseTransfer,
  resumeTransfer,
  retryTransfer,
  compressImageBlob,
  scanLegacyChunks,
  migrateLegacyChunks,
  deleteVerifiedLegacyChunks,
  getConflictBackups: () => cacheGetAll('backups'),
  getState,
  subscribe
};

waitForAppHelpers().then(H => { H?.updateCloudBtn?.(); });

initAuth().catch(err => {
  console.error('Firebase init failed:', err);
  setStatus('offline', 'Cloud indisponible');
});
