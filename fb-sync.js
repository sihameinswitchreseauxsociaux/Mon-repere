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
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const WORKER_URL = 'https://mon-repere-api.sihameinswitch-3ba.workers.dev';
const GOOGLE_CLIENT_ID = '624091419393-2ms2ss17ed73orqas39223algon6dqvo.apps.googleusercontent.com';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_NAME = 'Enquêtes – Sauvegarde';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const IDLE_LABEL = 'Drive connecté';
const PAUSED_LABEL = 'Synchro auto suspendue';
const DEVICE_ID_KEY = 'mon_repere_device_id_v1';
const AUTO_SYNC_PAUSED_KEY = 'mon_repere_auto_sync_paused_v1';
const CACHE_DB_NAME = 'mon-repere-cloud-cache';
const CACHE_DB_VER = 1;
const IMAGE_MAX_SIDE = 1600;
const IMAGE_QUALITY = 0.8;
const MAX_PIECES_LIMIT = 1400;
const STALL_TIMEOUT_MS = 45000;
const API_TIMEOUT_MS = 30000;

let app = null;
let auth = null;
let db = null;
let authProvider = null;
let authReady = false;
let currentUser = null;
let unsubEnquetes = null;
let cacheDbPromise = null;

// Jeton Drive conservé strictement en mémoire vive (jamais dans localStorage/sessionStorage/IndexedDB).
let driveAccessToken = null;
let driveTokenExpiresAt = 0;
let driveRefreshTimer = null;
let driveFolderId = null;
const enqueteFolderIds = new Map(); // enqueteId -> { folderId, imagesFolderId, name }
let needsDriveAuth = false;
let driveConnecting = false;
let drivePollTimer = null;
let firestoreOk = true;

let busy = false;
let cancelRequested = false;
let autoSyncPaused = (() => {
  try { return localStorage.getItem(AUTO_SYNC_PAUSED_KEY) === '1'; } catch (_) { return false; }
})();
let syncStatus = 'off'; // 'off' | 'idle' | 'syncing' | 'offline' | 'error'
let syncLabel = '';
let syncProgress = null; // 0..100 | null
let lastError = '';
let lastExportAt = 0;
let lastImportAt = 0;
let lastReport = null;

const deviceId = getOrCreateDeviceId();
const listeners = new Set();
const bookStatuses = new Map();
const activeTasks = new Map(); // bookId -> { xhr, cancelled }
const debounceTimers = new Map();
const remoteMetaById = new Map();
const pullingIds = new Set();
let pendingQueue = new Map();
let flushingQueue = false;

/* ---------------------------------------------------------------- helpers */
function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      const rand = crypto?.randomUUID
        ? crypto.randomUUID().replace(/-/g, '')
        : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
      id = 'dev_' + rand.slice(0, 24);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch (_) {
    return 'dev_' + Date.now().toString(36);
  }
}

function idleLabel() {
  return autoSyncPaused ? PAUSED_LABEL : IDLE_LABEL;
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

function formatCloudError(err, fallback = 'Erreur de synchronisation Drive') {
  const code = String(err?.code || '').toLowerCase();
  const raw = err instanceof Error ? err.message : String(err || '');
  const low = raw.toLowerCase();
  if (!navigator.onLine || code.includes('unavailable') || low.includes('offline') || low.includes('failed to fetch') || low.includes('network')) {
    return 'Hors ligne — vos modifications sont enregistrées localement et partiront dès le retour du réseau.';
  }
  if (code.includes('reauth_required')) {
    return raw || 'Autorisation Google Drive requise — cliquez sur « Reconnecter Drive ».';
  }
  if (code.includes('permission-denied') || code.includes('permission_denied')) {
    return 'Règles Firestore manquantes ou accès refusé sur cloud-mon-repere.';
  }
  if (low.includes('storagequotaexceeded') || low.includes('storage quota')) {
    return 'Espace Google Drive plein.';
  }
  if (code.includes('rate_limit') || low.includes('429') || low.includes('quota')) {
    return raw || 'Quota atteint temporairement — réessayez dans quelques instants.';
  }
  if (low.includes('annul')) {
    return 'Transfert annulé.';
  }
  if (code.includes('auth/popup-blocked')) {
    return 'Fenêtre de connexion bloquée par le navigateur. Autorisez les pop-ups.';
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

function setStatus(st, lbl = '', progress = null) {
  const nextProg = (st === 'syncing' && typeof progress === 'number' && Number.isFinite(progress))
    ? Math.max(0, Math.min(100, Math.round(progress)))
    : null;
  if (syncStatus === st && syncLabel === lbl && syncProgress === nextProg) return;
  syncStatus = st;
  syncLabel = lbl;
  syncProgress = nextProg;
  notify();
}

function setBookStatus(id, patch) {
  const key = String(id);
  const prev = bookStatuses.get(key) || {
    status: 'idle', progress: 0, error: '', version: 0, updatedAt: 0, sizeBytes: 0, hasPending: false, canCancel: false, canRetry: false
  };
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
    return {
      status: navigator.onLine ? 'pending' : 'offline',
      progress: 0, error: '', version: 0, updatedAt: 0, sizeBytes: 0, hasPending: true, canCancel: false, canRetry: true
    };
  }
  return {
    status: currentUser ? (navigator.onLine ? 'idle' : 'offline') : 'off',
    progress: 0, error: '', version: 0, updatedAt: 0, sizeBytes: 0, hasPending: false, canCancel: false, canRetry: false
  };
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
    id, enqueteId: String(enqueteId), at: Date.now(), reason: String(reason || 'conflit'),
    version: Number(version) || 0, stateUpdatedMs: Number(stateUpdatedMs) || 0, data
  });
  try {
    const all = (await cacheGetAll('backups')).filter(b => b.enqueteId === String(enqueteId)).sort((a, b) => b.at - a.at);
    for (const old of all.slice(10)) await cacheDel('backups', old.id);
  } catch (_) { }
}

async function loadPendingQueue() {
  const rec = await cacheGet('meta', 'pendingQueue_' + (currentUser?.uid || 'anon'));
  pendingQueue = new Map();
  for (const it of (rec?.items || [])) {
    if (it && it.id) pendingQueue.set(String(it.id), it);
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
  await cachePut('meta', { key: 'stats_' + currentUser.uid, lastExportAt, lastImportAt });
}

async function loadMetaStats() {
  if (!currentUser) return;
  const rec = await cacheGet('meta', 'stats_' + currentUser.uid);
  lastExportAt = Number(rec?.lastExportAt) || 0;
  lastImportAt = Number(rec?.lastImportAt) || 0;
}

/* ---------------------------------------------------------------- Worker API & durable token */
async function workerFetch(path, body = {}, { retryAuth = true, timeoutMs } = {}) {
  if (!currentUser) {
    const err = new Error('Connectez-vous d’abord avec Google.');
    err.code = 'not_signed_in';
    throw err;
  }
  const waitMs = timeoutMs || (path === '/ai' ? 60000 : 25000);
  const doPost = async token => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), waitMs);
    try {
      return await fetch(`${WORKER_URL}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        const te = new Error(`Délai dépassé (${Math.round(waitMs / 1000)} s) — l’IA met trop de temps à répondre.`);
        te.code = 'timeout';
        throw te;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };
  const idToken = await currentUser.getIdToken(false);
  const resp = await doPost(idToken);
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 401 && retryAuth && !data.code) {
    // ID token Firebase éventuellement expiré : rafraîchit une fois
    const freshToken = await currentUser.getIdToken(true);
    const resp2 = await doPost(freshToken);
    const data2 = await resp2.json().catch(() => ({}));
    if (!resp2.ok) {
      const err = new Error(data2.error || `Erreur Worker (${resp2.status})`);
      err.status = resp2.status;
      err.code = data2.code || '';
      throw err;
    }
    return data2;
  }
  if (!resp.ok) {
    const err = new Error(data.error || `Erreur Worker (${resp.status})`);
    err.status = resp.status;
    err.code = data.code || '';
    throw err;
  }
  return data;
}

function scheduleTokenRenewal(expiresInSec = 3600) {
  if (driveRefreshTimer) clearTimeout(driveRefreshTimer);
  const delayMs = Math.max(60 * 1000, (Number(expiresInSec || 3600) - 300) * 1000); // renouvelle 5 min avant expiration
  driveRefreshTimer = setTimeout(() => {
    if (currentUser && navigator.onLine && !needsDriveAuth) {
      ensureDriveToken({ forceRefresh: true }).catch(() => { });
    }
  }, delayMs);
}

async function ensureDriveToken({ forceRefresh = false } = {}) {
  if (!currentUser) return null;
  if (!forceRefresh && driveAccessToken && Date.now() < driveTokenExpiresAt - 60000) {
    return driveAccessToken;
  }
  try {
    const data = await workerFetch('/auth/token', {});
    driveAccessToken = data.access_token;
    driveTokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    needsDriveAuth = false;
    scheduleTokenRenewal(data.expires_in || 3600);
    if (!busy && navigator.onLine) setStatus('idle', IDLE_LABEL);
    return driveAccessToken;
  } catch (err) {
    driveAccessToken = null;
    driveTokenExpiresAt = 0;
    if (err?.code === 'reauth_required') {
      needsDriveAuth = true;
      setStatus('idle', 'Connecter Drive');
      return null;
    }
    throw err;
  }
}

async function waitForGsi(timeoutMs = 8000) {
  const start = Date.now();
  while (!window.google?.accounts?.oauth2?.initCodeClient) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Script Google Identity Services non chargé. Vérifiez votre connexion.');
    }
    await new Promise(r => setTimeout(r, 80));
  }
  return window.google.accounts.oauth2;
}

// Flux Authorization Code durable : l'utilisateur n'autorise qu'UNE SEULE fois par compte.
async function connectDrive() {
  if (!currentUser) {
    const ok = await signIn();
    if (!ok) return false;
  }
  if (driveConnecting) return false;
  driveConnecting = true;
  setStatus('syncing', 'Autorisation Google Drive…');
  try {
    const oauth2 = await waitForGsi();
    const code = await new Promise((resolve, reject) => {
      const client = oauth2.initCodeClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: DRIVE_SCOPE,
        ux_mode: 'popup',
        access_type: 'offline',
        prompt: needsDriveAuth ? 'consent' : '',
        callback: resp => {
          if (resp && resp.code) resolve(resp.code);
          else reject(new Error(resp?.error_description || resp?.error || 'Autorisation annulée.'));
        },
        error_callback: err => {
          reject(new Error(err?.message || 'Fenêtre d’autorisation fermée.'));
        }
      });
      client.requestCode();
    });

    const data = await workerFetch('/auth/code', { code });
    driveAccessToken = data.access_token;
    driveTokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    needsDriveAuth = false;
    lastError = '';
    scheduleTokenRenewal(data.expires_in || 3600);
    setStatus('idle', idleLabel());
    window.__APP_HELPERS?.toast?.('Google Drive connecté durablement ✓', 3500);
    if (navigator.onLine && !autoSyncPaused) flushPendingQueue();
    return true;
  } catch (err) {
    const msg = formatCloudError(err);
    lastError = msg;
    setStatus('error', 'Erreur Drive');
    window.__APP_HELPERS?.toast?.(msg, 4500);
    return false;
  } finally {
    driveConnecting = false;
    notify();
  }
}

async function disconnectDrive() {
  if (!currentUser) return false;
  try {
    await workerFetch('/auth/revoke', {});
  } catch (_) { }
  if (driveRefreshTimer) clearTimeout(driveRefreshTimer);
  driveAccessToken = null;
  driveTokenExpiresAt = 0;
  driveFolderId = null;
  enqueteFolderIds.clear();
  needsDriveAuth = true;
  setStatus('idle', 'Connecter Drive');
  notify();
  return true;
}

/* ---------------------------------------------------------------- AI via Cloudflare Worker */
async function callAi(payload) {
  if (!currentUser) {
    const err = new Error('Connectez-vous avec Google pour utiliser l’analyse IA.');
    err.code = 'not_signed_in';
    throw err;
  }
  return await workerFetch('/ai', payload);
}

/* ---------------------------------------------------------------- Google Drive REST v3 */
async function fetchWithTimeout(url, options = {}, timeoutMs = API_TIMEOUT_MS, label = 'requête Drive') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error(`Délai dépassé (${Math.round(timeoutMs / 1000)} s) : ${label}`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function driveJson(url, options = {}, label = 'requête Drive', retry401 = true) {
  const token = await ensureDriveToken();
  if (!token) {
    const e = new Error('Google Drive non connecté — cliquez sur « Connecter Drive ».');
    e.code = 'reauth_required';
    throw e;
  }
  const resp = await fetchWithTimeout(
    url,
    { ...options, headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) } },
    API_TIMEOUT_MS,
    label
  );
  if (resp.status === 401 && retry401) {
    await ensureDriveToken({ forceRefresh: true });
    return driveJson(url, options, label, false);
  }
  if (!resp.ok) {
    let msg = `Erreur Google Drive (${resp.status})`;
    try {
      const d = await resp.json();
      if (d?.error?.message) msg = d.error.message;
    } catch (_) { }
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
  if (resp.status === 204) return null;
  const ct = resp.headers.get('content-type') || '';
  return ct.includes('application/json') ? resp.json() : resp.text();
}

function escapeDriveQuery(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findOrCreateFolder() {
  if (driveFolderId) return driveFolderId;
  const q = `mimeType='${FOLDER_MIME}' and trashed=false and appProperties has { key='monRepere' and value='1' } and appProperties has { key='role' and value='root' }`;
  const res = await driveJson(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('files(id,name)')}&pageSize=10&spaces=drive`,
    { method: 'GET' },
    'recherche du dossier'
  );
  if (res?.files?.length) {
    driveFolderId = res.files[0].id;
    return driveFolderId;
  }
  const q2 = `mimeType='${FOLDER_MIME}' and trashed=false and name='${escapeDriveQuery(FOLDER_NAME)}'`;
  const res2 = await driveJson(
    `${DRIVE_API}/files?q=${encodeURIComponent(q2)}&fields=${encodeURIComponent('files(id,name)')}&pageSize=10&spaces=drive`,
    { method: 'GET' },
    'vérification du dossier'
  );
  if (res2?.files?.length) {
    driveFolderId = res2.files[0].id;
    return driveFolderId;
  }
  const created = await driveJson(
    `${DRIVE_API}/files?fields=${encodeURIComponent('id,name')}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: FOLDER_MIME,
        appProperties: { monRepere: '1', role: 'root' }
      })
    },
    'création du dossier'
  );
  driveFolderId = created.id;
  return driveFolderId;
}

function sanitizeFolderName(title, enqueteId) {
  const clean = String(title || 'Enquête')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 60) || 'Enquête';
  const suffix = String(enqueteId || '').slice(0, 6);
  return suffix ? `${clean} (${suffix})` : clean;
}

async function findOrCreateSubfolder({ parentId, name, appProperties, label }) {
  const roleVal = escapeDriveQuery(appProperties.role || '');
  const enqVal = escapeDriveQuery(appProperties.enqueteId || '');
  const q = `mimeType='${FOLDER_MIME}' and trashed=false and '${escapeDriveQuery(parentId)}' in parents and appProperties has { key='monRepere' and value='1' } and appProperties has { key='role' and value='${roleVal}' }`
    + (enqVal ? ` and appProperties has { key='enqueteId' and value='${enqVal}' }` : '');
  const res = await driveJson(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('files(id,name)')}&pageSize=10&spaces=drive`,
    { method: 'GET' },
    label || 'recherche du sous-dossier'
  );
  if (res?.files?.length) {
    const f = res.files[0];
    if (name && f.name !== name) {
      try {
        await driveJson(
          `${DRIVE_API}/files/${encodeURIComponent(f.id)}?fields=id,name`,
          { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify({ name }) },
          'renommage du dossier'
        );
      } catch (_) { }
    }
    return f.id;
  }
  const created = await driveJson(
    `${DRIVE_API}/files?fields=${encodeURIComponent('id,name')}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId], appProperties })
    },
    label || 'création du sous-dossier'
  );
  return created.id;
}

async function findOrCreateEnqueteFolders(rootFolderId, enqueteId, title) {
  const desiredName = sanitizeFolderName(title, enqueteId);
  const cached = enqueteFolderIds.get(enqueteId);
  if (cached?.folderId && cached?.imagesFolderId) {
    if (cached.name !== desiredName) {
      try {
        await driveJson(
          `${DRIVE_API}/files/${encodeURIComponent(cached.folderId)}?fields=id,name`,
          { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify({ name: desiredName }) },
          'renommage du dossier enquête'
        );
        cached.name = desiredName;
      } catch (_) { }
    }
    return cached;
  }
  const folderId = await findOrCreateSubfolder({
    parentId: rootFolderId,
    name: desiredName,
    appProperties: { monRepere: '1', role: 'enquete', enqueteId },
    label: 'dossier de l’enquête'
  });
  const imagesFolderId = await findOrCreateSubfolder({
    parentId: folderId,
    name: 'images',
    appProperties: { monRepere: '1', role: 'enquete_images', enqueteId },
    label: 'dossier images'
  });
  const entry = { folderId, imagesFolderId, name: desiredName };
  enqueteFolderIds.set(enqueteId, entry);
  return entry;
}

// Déplace automatiquement les fichiers déjà envoyés en vrac à la racine vers le dossier de leur enquête.
async function moveRootFilesToEnqueteFolders(rootFolderId, enqueteId, folders) {
  const q = `trashed=false and mimeType!='${FOLDER_MIME}' and '${escapeDriveQuery(rootFolderId)}' in parents and appProperties has { key='monRepere' and value='1' } and appProperties has { key='enqueteId' and value='${escapeDriveQuery(enqueteId)}' }`;
  let pageToken = '';
  do {
    const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('nextPageToken,files(id,name)')}&pageSize=100&spaces=drive`
      + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    let res;
    try {
      res = await driveJson(url, { method: 'GET' }, 'tri des fichiers existants');
    } catch (_) {
      return;
    }
    const files = res?.files || [];
    for (const f of files) {
      const targetId = /^(img_|bundle_)/.test(String(f.name || '')) ? folders.imagesFolderId : folders.folderId;
      try {
        await driveJson(
          `${DRIVE_API}/files/${encodeURIComponent(f.id)}?addParents=${encodeURIComponent(targetId)}&removeParents=${encodeURIComponent(rootFolderId)}&fields=id`,
          { method: 'PATCH' },
          `rangement (${f.name})`
        );
      } catch (_) { }
    }
    pageToken = res?.nextPageToken || '';
  } while (pageToken);
}

async function uploadDriveResumable({ folderId, existingId, name, mimeType, blob, appProperties, trackingId, onProgress }, retry401 = true) {
  const token = await ensureDriveToken();
  if (!token) {
    const e = new Error('Google Drive non connecté — cliquez sur « Connecter Drive ».');
    e.code = 'reauth_required';
    throw e;
  }
  const metadata = existingId
    ? { name, appProperties }
    : { name, mimeType, parents: [folderId], appProperties };

  const initUrl = existingId
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(existingId)}?uploadType=resumable&fields=id,name,size`
    : `${DRIVE_UPLOAD_API}/files?uploadType=resumable&fields=id,name,size`;

  const initResp = await fetchWithTimeout(
    initUrl,
    {
      method: existingId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType || 'application/octet-stream',
        'X-Upload-Content-Length': String(blob.size)
      },
      body: JSON.stringify(metadata)
    },
    API_TIMEOUT_MS,
    `init envoi (${name})`
  );

  if (initResp.status === 401 && retry401) {
    await ensureDriveToken({ forceRefresh: true });
    return uploadDriveResumable({ folderId, existingId, name, mimeType, blob, appProperties, trackingId, onProgress }, false);
  }
  if (!initResp.ok) {
    let msg = `Impossible de démarrer l’envoi (${initResp.status})`;
    try {
      const d = await initResp.json();
      if (d?.error?.message) msg = d.error.message;
    } catch (_) { }
    const err = new Error(msg);
    err.status = initResp.status;
    throw err;
  }

  const uploadUrl = initResp.headers.get('Location');
  if (!uploadUrl) throw new Error(`URL d’envoi absente pour ${name}`);

  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stallTimer = null;
    if (trackingId) activeTasks.set(trackingId, { xhr, cancelled: false });

    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        try { xhr.abort(); } catch (_) { }
        reject(new Error(`Transfert interrompu (aucune progression pendant 45 s) : ${name}`));
      }, STALL_TIMEOUT_MS);
    };
    const cleanup = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (trackingId) activeTasks.delete(trackingId);
    };

    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    xhr.upload.onprogress = e => {
      resetStall();
      if (onProgress && e.lengthComputable && e.total > 0) {
        onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)), e.loaded, e.total);
      }
    };
    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        const parsed = JSON.parse(xhr.responseText || '{}');
        resolve({ id: parsed.id || existingId, size: Number(parsed.size) || blob.size });
        return;
      }
      const err = new Error(`Échec de l’envoi (${xhr.status}) pour ${name}`);
      err.status = xhr.status;
      reject(err);
    };
    xhr.onerror = () => { cleanup(); reject(new Error(`Erreur réseau pendant l’envoi de ${name}`)); };
    xhr.onabort = () => { cleanup(); reject(new Error('Transfert annulé.')); };
    resetStall();
    xhr.send(blob);
  });
}

async function downloadDriveBlob(fileId, label, onProgress, retry401 = true, trackingId = null) {
  if (cancelRequested) throw new Error('Téléchargement annulé.');
  const token = await ensureDriveToken();
  if (!token) {
    const e = new Error('Google Drive non connecté.');
    e.code = 'reauth_required';
    throw e;
  }
  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stallTimer = null;
    const tKey = trackingId ? String(trackingId) : null;
    const taskEntry = { xhr, cancelled: false };
    if (tKey) activeTasks.set(tKey, taskEntry);
    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        try { xhr.abort(); } catch (_) { }
        reject(new Error(`Téléchargement interrompu : ${label}`));
      }, STALL_TIMEOUT_MS);
    };
    const cleanup = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (tKey && activeTasks.get(tKey) === taskEntry) activeTasks.delete(tKey);
    };

    xhr.open('GET', `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, true);
    xhr.responseType = 'blob';
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    let lastPct = -1;
    xhr.onprogress = e => {
      resetStall();
      if (onProgress && e.lengthComputable && e.total > 0) {
        const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
        if (pct !== lastPct) {
          lastPct = pct;
          onProgress(pct, e.loaded, e.total);
        }
      }
    };
    xhr.onload = async () => {
      cleanup();
      if (xhr.status === 401 && retry401 && !cancelRequested && !taskEntry.cancelled) {
        try {
          await ensureDriveToken({ forceRefresh: true });
          resolve(await downloadDriveBlob(fileId, label, onProgress, false, trackingId));
        } catch (err) {
          reject(err);
        }
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.response);
        return;
      }
      const err = new Error(`Échec du téléchargement (${xhr.status}) pour ${label}`);
      err.status = xhr.status;
      reject(err);
    };
    xhr.onerror = () => { cleanup(); reject(new Error(`Erreur réseau : ${label}`)); };
    xhr.onabort = () => { cleanup(); reject(new Error(taskEntry.cancelled || cancelRequested ? 'Téléchargement annulé.' : `Téléchargement interrompu : ${label}`)); };
    resetStall();
    xhr.send();
  });
}

async function isDriveFileDeletedOrTrashed(fileId) {
  if (!fileId) return true;
  try {
    const info = await driveJson(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=${encodeURIComponent('id,trashed,parents')}`,
      { method: 'GET' },
      'vérification du fichier Drive'
    );
    if (!info || info.trashed) return true;
    const parents = Array.isArray(info.parents) ? info.parents : [];
    for (const pid of parents) {
      try {
        const pInfo = await driveJson(
          `${DRIVE_API}/files/${encodeURIComponent(pid)}?fields=${encodeURIComponent('id,trashed')}`,
          { method: 'GET' },
          'vérification du dossier parent'
        );
        if (!pInfo || pInfo.trashed) return true;
      } catch (pErr) {
        if (pErr?.status === 404 || pErr?.status === 410) return true;
      }
    }
    return false;
  } catch (err) {
    if (err?.status === 404 || err?.status === 410) return true;
    return false; // En cas d'erreur réseau temporaire, ne jamais supprimer à tort !
  }
}

async function deleteDriveFile(fileId) {
  if (!fileId) return;
  try {
    await driveJson(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' }, 'suppression Drive');
  } catch (err) {
    if (err?.status !== 404) console.warn('Delete Drive file warning:', err);
  }
}

function cancelTransfer(bookId) {
  const key = String(bookId);
  const entry = activeTasks.get(key);
  if (entry?.xhr) {
    entry.cancelled = true;
    try { entry.xhr.abort(); } catch (_) { }
    activeTasks.delete(key);
    setBookStatus(key, { status: 'error', error: 'Transfert annulé', canCancel: false, canRetry: true });
    return true;
  }
  return false;
}

function cancelAll() {
  for (const [, t] of debounceTimers.entries()) clearTimeout(t);
  debounceTimers.clear();
  const hadActive = busy || activeTasks.size > 0 || pullingIds.size > 0;
  cancelRequested = hadActive;
  for (const [key, entry] of [...activeTasks.entries()]) {
    entry.cancelled = true;
    try { entry.xhr?.abort(); } catch (_) { }
    activeTasks.delete(key);
    setBookStatus(key, { status: 'pending', error: 'Synchronisation interrompue', canCancel: false, canRetry: true });
  }
  if (hadActive) {
    setStatus('syncing', 'Interruption…');
    window.__APP_HELPERS?.toast?.('Synchronisation interrompue.', 2500);
  } else {
    setStatus('idle', idleLabel());
  }
  notify();
  return hadActive;
}

function setAutoSyncPaused(paused) {
  autoSyncPaused = !!paused;
  try { localStorage.setItem(AUTO_SYNC_PAUSED_KEY, autoSyncPaused ? '1' : '0'); } catch (_) { }
  if (autoSyncPaused) {
    for (const [, t] of debounceTimers.entries()) clearTimeout(t);
    debounceTimers.clear();
    if (!busy && !activeTasks.size && !pullingIds.size && currentUser && navigator.onLine && !needsDriveAuth && syncStatus !== 'error') {
      setStatus('idle', PAUSED_LABEL);
    }
    window.__APP_HELPERS?.toast?.('Synchronisation automatique suspendue.', 3200);
  } else {
    if (!busy && !activeTasks.size && !pullingIds.size && currentUser && navigator.onLine && !needsDriveAuth && syncStatus !== 'error') {
      setStatus('idle', IDLE_LABEL);
    }
    window.__APP_HELPERS?.toast?.('Synchronisation automatique réactivée ✓', 3000);
    if (currentUser && navigator.onLine && !needsDriveAuth && pendingQueue.size > 0) {
      flushPendingQueue();
    }
  }
  notify();
  return autoSyncPaused;
}

/* ---------------------------------------------------------------- hashing & image compression */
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
  if (!isB64) return new Blob([decodeURIComponent(raw)], { type: mime });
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

async function compressImageBlob(inputBlob, { maxSide = IMAGE_MAX_SIDE, quality = IMAGE_QUALITY, keepOriginal = keepOriginalImages() } = {}) {
  if (!inputBlob || !(inputBlob instanceof Blob)) return inputBlob;
  const mime = String(inputBlob.type || '').toLowerCase();
  if (keepOriginal || !mime.startsWith('image/') || mime.includes('svg') || mime.includes('gif')) return inputBlob;
  if (inputBlob.size < 15 * 1024 && (mime.includes('webp') || mime.includes('jpeg'))) return inputBlob;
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
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (typeof bitmap.close === 'function') bitmap.close();
    const encode = type => new Promise(resolve => canvas.toBlob(b => resolve(b), type, quality));
    let out = await encode('image/webp');
    if (!out || out.type !== 'image/webp') out = await encode('image/jpeg');
    return out && out.size > 0 && (scale < 1 || out.size < inputBlob.size) ? out : inputBlob;
  } catch (_) {
    return inputBlob;
  }
}

/* ---------------------------------------------------------------- state & asset splitting */
function compactRef(val, isDyn) {
  const s = val == null ? '' : String(val);
  if (!s || s.startsWith('data:')) return '';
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
  if (c.img && !isDyn && String(c.img).length <= 200000) obj.img = String(c.img);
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
                  src: (im.src && resolve ? resolve(dyn, im.src) : im.src) || (resolve && im.fichier ? resolve(dyn, im.fichier) : '') || '',
                  label: im.label || '',
                  actif: !!im.actif
                }))
              : []
          };
        } else {
          if (!c.cdp.texte && rawCdp.texte) c.cdp.texte = String(rawCdp.texte).trim();
          if (!c.cdp.visuel && rawCdp.visuel) c.cdp.visuel = rawCdp.visuel;
          if (!c.cdp.img && c.cdp.visuel && resolve) c.cdp.img = resolve(dyn, c.cdp.visuel) || c.cdp.img || '';
          if (Array.isArray(rawCdp.images) && rawCdp.images.length) {
            if (!Array.isArray(c.cdp.images) || !c.cdp.images.length) {
              c.cdp.images = rawCdp.images.map(im => ({
                fichier: im.fichier || '',
                src: (im.src && resolve ? resolve(dyn, im.src) : im.src) || (resolve && im.fichier ? resolve(dyn, im.fichier) : '') || '',
                label: im.label || '',
                actif: !!im.actif
              }));
            } else {
              c.cdp.images.forEach((im, j) => {
                const rawIm = rawCdp.images[j];
                if (!im.fichier && rawIm?.fichier) im.fichier = rawIm.fichier;
                if (!im.src) im.src = (rawIm?.src && resolve ? resolve(dyn, rawIm.src) : rawIm?.src) || (resolve && im.fichier ? resolve(dyn, im.fichier) : '') || '';
                if (!im.label && rawIm?.label) im.label = rawIm.label;
              });
              for (let j = c.cdp.images.length; j < rawCdp.images.length; j++) {
                const rawIm = rawCdp.images[j];
                c.cdp.images.push({
                  fichier: rawIm?.fichier || '',
                  src: (rawIm?.src && resolve ? resolve(dyn, rawIm.src) : rawIm?.src) || (resolve && rawIm?.fichier ? resolve(dyn, rawIm.fichier) : '') || '',
                  label: rawIm?.label || '',
                  actif: !!rawIm?.actif
                });
              }
            }
          }
        }
      }
    }
    if (c.visuel && !c.img && resolve) c.img = resolve(dyn, c.visuel) || c.img;
    (c.items || []).forEach(it => {
      if (!it.src && resolve) it.src = (it.fichier && resolve(dyn, it.fichier)) || it.src;
      else if (it.src && resolve && !/^(data:|blob:|https?:)/i.test(it.src)) it.src = resolve(dyn, it.src) || it.src;
    });
    if (c.cdp) {
      if (c.cdp.visuel && !c.cdp.img && resolve) c.cdp.img = resolve(dyn, c.cdp.visuel) || c.cdp.img;
      (c.cdp.images || []).forEach(im => {
        if (!im.src && resolve) im.src = (im.fichier && resolve(dyn, im.fichier)) || im.src;
        else if (im.src && resolve && !/^(data:|blob:|https?:)/i.test(im.src)) im.src = resolve(dyn, im.src) || im.src;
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

async function extractDynAssets(dynInput, enqueteId, keepOrig) {
  const dyn = typeof dynInput === 'string' ? JSON.parse(dynInput) : JSON.parse(JSON.stringify(dynInput));
  const assetBlobs = new Map();
  const dataUrlToHash = new Map();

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
        hash, blob: processed, mime, ext,
        driveName: `img_${hash}.${ext}`,
        nom: String(label || `image.${ext}`).slice(0, 180)
      });
    }
    dataUrlToHash.set(url, hash);
    return '__asset_ref__:' + hash;
  };

  if (dyn.assets && typeof dyn.assets === 'object') {
    for (const [k, v] of Object.entries(dyn.assets)) {
      if (typeof v === 'string' && v.startsWith('data:')) dyn.assets[k] = await registerDataUrl(v, k);
    }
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
    }
    if (ind.coup_de_pouce) {
      const cdp = ind.coup_de_pouce;
      if (cdp.visuel && String(cdp.visuel).startsWith('data:')) cdp.visuel = await registerDataUrl(cdp.visuel, 'cdp_' + (ind.id ?? ''));
      for (const im of (cdp.images || [])) {
        if (im.src && String(im.src).startsWith('data:')) im.src = await registerDataUrl(im.src, im.label || im.fichier || 'cdp_img');
      }
    }
  }

  const metaBlob = new Blob([JSON.stringify(dyn)], { type: 'application/json; charset=utf-8' });
  const metaHash = await fastHashBlob(metaBlob);
  const metaPiece = {
    nom: 'meta.json',
    driveName: `meta_${enqueteId}_${metaHash}.json`,
    hash: metaHash,
    mime: 'application/json',
    blob: metaBlob
  };

  const rawList = [...assetBlobs.values()];
  let finalAssets = rawList;
  let bundlePiece = null;
  if (rawList.length > MAX_PIECES_LIMIT - 2) {
    finalAssets = rawList.slice(0, MAX_PIECES_LIMIT - 3);
    const overflow = rawList.slice(MAX_PIECES_LIMIT - 3);
    const bundleObj = {};
    for (const a of overflow) bundleObj[a.hash] = await blobToDataUrl(a.blob);
    const bBlob = new Blob([JSON.stringify(bundleObj)], { type: 'application/json; charset=utf-8' });
    const bHash = await fastHashBlob(bBlob);
    bundlePiece = {
      nom: 'assets_bundle.json',
      driveName: `bundle_${enqueteId}_${bHash}.json`,
      hash: bHash,
      mime: 'application/json',
      blob: bBlob
    };
  }
  return { metaPiece, assets: finalAssets, bundlePiece };
}

function replaceAssetRefsInObject(obj, refMap) {
  const res = v => (typeof v === 'string' && v.startsWith('__asset_ref__:')) ? (refMap.get(v.slice(14)) || '') : v;
  if (obj.assets && typeof obj.assets === 'object') {
    for (const [k, v] of Object.entries(obj.assets)) obj.assets[k] = res(v);
  }
  for (const s of (obj.suspects || [])) {
    if (s.img) s.img = res(s.img);
    if (Array.isArray(s.badges)) s.badges = s.badges.map(res);
    if (Array.isArray(s.badgeGroups)) s.badgeGroups = s.badgeGroups.map(g => Array.isArray(g) ? g.map(res) : g);
  }
  for (const ind of (obj.indices || [])) {
    if (ind.visuel) ind.visuel = res(ind.visuel);
    for (const im of (ind.images || [])) if (im.src) im.src = res(im.src);
    if (ind.coup_de_pouce) {
      if (ind.coup_de_pouce.visuel) ind.coup_de_pouce.visuel = res(ind.coup_de_pouce.visuel);
      for (const im of (ind.coup_de_pouce.images || [])) if (im.src) im.src = res(im.src);
    }
  }
  return obj;
}

/* ---------------------------------------------------------------- core push / pull */
async function collectLocalBooks(H) {
  const byId = new Map();
  for (const b of (H.getBooks?.() || [])) if (b && b.id != null) byId.set(String(b.id), b);
  try {
    for (const b of (await H.dbAll?.('books') || [])) {
      if (b && b.id != null && !byId.has(String(b.id))) byId.set(String(b.id), b);
    }
  } catch (_) { }
  return [...byId.values()];
}

async function queuePendingUpload(bookId, reason = 'state') {
  pendingQueue.set(String(bookId), { id: String(bookId), reason, queuedAt: Date.now() });
  await savePendingQueue();
  setBookStatus(bookId, { status: navigator.onLine ? 'pending' : 'offline', hasPending: true, canRetry: true });
}

async function clearPendingUpload(bookId) {
  if (pendingQueue.delete(String(bookId))) await savePendingQueue();
}

async function pushBook(book, { includeHeavy = false, quiet = false, onProgress = null } = {}) {
  if (!authReady || !currentUser || !book) return false;
  const H = await waitForAppHelpers();
  if (!H) return false;
  const bookId = String(book.id);
  const enqueteId = sanitizeId(bookId);
  const uid = currentUser.uid;
  if (cancelRequested) return false;
  if (pendingQueue.get(bookId)?.reason === 'delete') return false;

  if (!navigator.onLine) {
    await queuePendingUpload(bookId, includeHeavy ? 'heavy' : 'state');
    setStatus('offline', 'Hors-ligne');
    return false;
  }

  const token = await ensureDriveToken();
  if (!token) {
    await queuePendingUpload(bookId, includeHeavy ? 'heavy' : 'state');
    return false;
  }

  const localCachePrev = await cacheGet('states', enqueteId);
  const stateObj = buildLightState(book);
  const stateBlob = new Blob([JSON.stringify(stateObj)], { type: 'application/json; charset=utf-8' });
  const stateHash = await fastHashBlob(stateBlob);
  const existingDoc = remoteMetaById.get(enqueteId) || null;

  await cachePut('states', {
    id: enqueteId,
    bookId,
    version: Math.max(Number(localCachePrev?.version) || 0, Number(existingDoc?.version) || 0),
    stateHash: localCachePrev?.stateHash || '',
    stateUpdatedMs: stateObj.updatedMs,
    deviceId,
    stateDriveId: localCachePrev?.stateDriveId || existingDoc?.stateDriveId || '',
    pieces: localCachePrev?.pieces || existingDoc?.pieces || [],
    syncedAt: localCachePrev?.syncedAt || 0,
    dirty: true
  });

  const emitProgress = pct => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setBookStatus(bookId, { status: 'uploading', progress: clamped, canCancel: true });
    if (onProgress) onProgress(clamped);
    else if (!quiet) setStatus('syncing', `Envoi « ${book.title || enqueteId} » · ${clamped} %`, clamped);
  };

  try {
    setBookStatus(bookId, { status: 'uploading', progress: 0, error: '', canCancel: true, canRetry: false });
    if (onProgress) onProgress(0);
    else if (!quiet) setStatus('syncing', `Envoi « ${book.title || enqueteId} » · 0 %`, 0);

    const rootFolderId = await findOrCreateFolder();
    const enqFolders = await findOrCreateEnqueteFolders(rootFolderId, enqueteId, book.title);
    // Range les anciens fichiers déjà envoyés à la racine (sans les retélécharger ni les réenvoyer).
    await moveRootFilesToEnqueteFolders(rootFolderId, enqueteId, enqFolders);

    let pieces = Array.isArray(existingDoc?.pieces)
      ? existingDoc.pieces.slice()
      : (Array.isArray(localCachePrev?.pieces) ? localCachePrev.pieces.slice() : []);

    // 1. Pièces lourdes vers Google Drive (envoyées une seule fois par hash)
    const needHeavy = includeHeavy || !pieces.length;
    if (needHeavy) {
      let stored = await H.dbGet('files', book.id);
      if (!stored && book.kind === 'dynamic' && H.getCur?.()?.id === book.id && H.getDyn?.()) stored = H.getDyn();
      if (stored) {
        const existingByHash = new Map(pieces.map(p => [p.hash, p]));
        if (book.kind === 'dynamic') {
          const { metaPiece, assets, bundlePiece } = await extractDynAssets(stored, enqueteId, keepOriginalImages());
          const all = [metaPiece, ...assets];
          if (bundlePiece) all.push(bundlePiece);
          const toUpload = all.filter(p => !existingByHash.has(p.hash));
          const totalUpBytes = Math.max(1, toUpload.reduce((a, p) => a + p.blob.size, 0));
          let doneBytes = 0;

          const uploadedMap = new Map();
          for (const p of toUpload) {
            if (cancelRequested) throw new Error('Transfert annulé.');
            const targetFolderId = /^(img_|bundle_)/.test(p.driveName) ? enqFolders.imagesFolderId : enqFolders.folderId;
            const res = await uploadDriveResumable({
              folderId: targetFolderId,
              existingId: null,
              name: p.driveName,
              mimeType: p.mime,
              blob: p.blob,
              appProperties: { monRepere: '1', role: 'asset', enqueteId, hash: p.hash },
              trackingId: bookId,
              onProgress: (_pct, loaded) => {
                const overall = Math.min(95, Math.round(((doneBytes + loaded) / totalUpBytes) * 95));
                emitProgress(overall);
              }
            });
            doneBytes += p.blob.size;
            emitProgress(Math.min(95, Math.round((doneBytes / totalUpBytes) * 95)));
            uploadedMap.set(p.hash, res.id);
            await cachePut('assets', { hash: p.hash, blob: p.blob, mime: p.mime, size: p.blob.size, cachedAt: Date.now() });
          }

          pieces = all.map(p => ({
            nom: p.nom.slice(0, 200),
            driveId: uploadedMap.get(p.hash) || existingByHash.get(p.hash)?.driveId || '',
            taille: p.blob.size,
            hash: p.hash,
            mime: p.mime,
            date: Date.now()
          }));
        } else {
          const pdfBlob = stored instanceof Blob ? stored : new Blob([stored], { type: 'application/pdf' });
          const pdfHash = await fastHashBlob(pdfBlob);
          let driveId = existingByHash.get(pdfHash)?.driveId || '';
          if (!driveId) {
            const res = await uploadDriveResumable({
              folderId: enqFolders.folderId,
              existingId: null,
              name: `pdf_${enqueteId}_${pdfHash}.pdf`,
              mimeType: pdfBlob.type || 'application/pdf',
              blob: pdfBlob,
              appProperties: { monRepere: '1', role: 'asset', enqueteId, hash: pdfHash },
              trackingId: bookId,
              onProgress: pct => {
                const overall = Math.min(95, Math.round(pct * 0.95));
                emitProgress(overall);
              }
            });
            driveId = res.id;
            await cachePut('assets', { hash: pdfHash, blob: pdfBlob, mime: pdfBlob.type || 'application/pdf', size: pdfBlob.size, cachedAt: Date.now() });
          }
          pieces = [{ nom: 'source.pdf', driveId, taille: pdfBlob.size, hash: pdfHash, mime: pdfBlob.type || 'application/pdf', date: Date.now() }];
        }
      }
    }

    // 2. Données légères (state.json) réécrites dans Drive (re-crée le fichier si l’ancien a été supprimé)
    const prevStateDriveId = existingDoc?.stateDriveId || localCachePrev?.stateDriveId || null;
    let stateRes;
    try {
      stateRes = await uploadDriveResumable({
        folderId: enqFolders.folderId,
        existingId: prevStateDriveId,
        name: `state_${enqueteId}.json`,
        mimeType: 'application/json',
        blob: stateBlob,
        appProperties: { monRepere: '1', role: 'state', enqueteId, hash: stateHash },
        trackingId: bookId,
        onProgress: pct => {
          const overall = needHeavy ? Math.min(99, 95 + Math.round(pct * 0.04)) : Math.min(99, pct);
          emitProgress(overall);
        }
      });
    } catch (upErr) {
      if (prevStateDriveId && (upErr?.status === 404 || upErr?.status === 410)) {
        stateRes = await uploadDriveResumable({
          folderId: enqFolders.folderId,
          existingId: null,
          name: `state_${enqueteId}.json`,
          mimeType: 'application/json',
          blob: stateBlob,
          appProperties: { monRepere: '1', role: 'state', enqueteId, hash: stateHash },
          trackingId: bookId,
          onProgress: pct => {
            const overall = needHeavy ? Math.min(99, 95 + Math.round(pct * 0.04)) : Math.min(99, pct);
            emitProgress(overall);
          }
        });
      } else {
        throw upErr;
      }
    }

    const totalBytes = stateBlob.size + pieces.reduce((a, p) => a + (Number(p.taille) || 0), 0);

    // 3. Métadonnées légères uniquement dans Firestore
    let latestDoc = existingDoc;
    try {
      const docRef = doc(db, 'users', uid, 'enquetes', enqueteId);
      if (!latestDoc) {
        const snap = await getDoc(docRef);
        if (snap.exists()) latestDoc = snap.data();
      }
      const nextVersion = Number(latestDoc?.version || localCachePrev?.version || 0) + 1;
      const isCreate = !latestDoc;
      const payload = {
        ownerId: uid,
        id: enqueteId,
        nom: String(book.title || 'Enquête').slice(0, 200),
        kind: book.kind === 'dynamic' ? 'dynamic' : 'pdf',
        tailleOctets: totalBytes,
        version: nextVersion,
        deviceId,
        stateDriveId: stateRes.id,
        stateHash,
        stateUpdatedMs: stateObj.updatedMs,
        pieces,
        updatedAt: serverTimestamp(),
        createdAt: isCreate ? serverTimestamp() : latestDoc.createdAt
      };
      await setDoc(docRef, payload);
      remoteMetaById.set(enqueteId, { ...payload, createdAt: latestDoc?.createdAt || null, updatedAt: Date.now() });
      firestoreOk = true;

      await cachePut('states', {
        id: enqueteId, bookId, version: nextVersion, stateHash, stateUpdatedMs: stateObj.updatedMs,
        deviceId, stateDriveId: stateRes.id, pieces, syncedAt: Date.now(), dirty: false
      });
      setBookStatus(bookId, {
        status: 'synced', progress: 100, error: '', version: nextVersion,
        updatedAt: Date.now(), sizeBytes: totalBytes, hasPending: false, canCancel: false, canRetry: false
      });
    } catch (fsErr) {
      firestoreOk = false;
      console.warn('Firestore metadata write warning (file still saved on Drive):', fsErr);
      await cachePut('states', {
        id: enqueteId, bookId, version: Number(localCachePrev?.version || 0) + 1, stateHash,
        stateUpdatedMs: stateObj.updatedMs, deviceId, stateDriveId: stateRes.id, pieces,
        syncedAt: Date.now(), dirty: false
      });
      setBookStatus(bookId, {
        status: 'synced', progress: 100, error: '', version: Number(localCachePrev?.version || 0) + 1,
        updatedAt: Date.now(), sizeBytes: totalBytes, hasPending: false, canCancel: false, canRetry: false
      });
    }

    await clearPendingUpload(bookId);
    lastExportAt = Date.now();
    await saveMetaStats();
    if (!quiet) setStatus('idle', IDLE_LABEL);
    return true;
  } catch (err) {
    if (cancelRequested || /annul/i.test(String(err?.message || ''))) {
      setBookStatus(bookId, { status: 'pending', error: 'Synchronisation interrompue', canCancel: false, canRetry: true });
      if (!quiet) setStatus('idle', 'Interrompue');
      return false;
    }
    console.error('pushBook failed:', err);
    const msg = formatCloudError(err);
    const offline = !navigator.onLine;
    if (offline) await queuePendingUpload(bookId, includeHeavy ? 'heavy' : 'state');
    setBookStatus(bookId, { status: offline ? 'offline' : 'error', error: msg, canCancel: false, canRetry: true });
    lastError = msg;
    if (!quiet) setStatus(offline ? 'offline' : 'error', offline ? 'Hors-ligne' : 'Erreur Drive');
    return false;
  }
}

async function purgeOrphanedEnquete(enqueteId, bookId, H, { removeLocalIfClean = false } = {}) {
  const localCache = await cacheGet('states', enqueteId);
  const localDirty = !!(localCache && localCache.dirty);
  try {
    if (currentUser) await deleteDoc(doc(db, 'users', currentUser.uid, 'enquetes', enqueteId));
  } catch (err) {
    console.warn('Purge Firestore orphan warning:', err);
  }
  remoteMetaById.delete(enqueteId);
  enqueteFolderIds.delete(enqueteId);
  await cacheDel('states', enqueteId);
  bookStatuses.delete(String(bookId));
  bookStatuses.delete(enqueteId);

  if (removeLocalIfClean && H && !localDirty && localCache) {
    try {
      const localBooks = await collectLocalBooks(H);
      const lb = localBooks.find(b => sanitizeId(b.id) === enqueteId);
      if (lb) {
        await H.dbDel?.('books', lb.id);
        await H.dbDel?.('files', lb.id);
        const arr = H.getBooks?.();
        if (Array.isArray(arr)) {
          const idx = arr.findIndex(x => String(x.id) === String(lb.id));
          if (idx >= 0) arr.splice(idx, 1);
        }
        H.refreshUI?.();
      }
    } catch (_) { }
  }
}

async function pullRemoteEnqueteDetailed(meta, { forceHeavy = false, verifyDriveExists = false, onProgress = null, silent = false } = {}) {
  if (!authReady || !currentUser || !meta?.id) return { outcome: 'skipped', detail: 'Ignorée' };
  const enqueteId = sanitizeId(meta.id);
  if (pendingQueue.get(enqueteId)?.reason === 'delete') return { outcome: 'purged', detail: 'Suppression en attente' };
  if (pullingIds.has(enqueteId)) return { outcome: 'skipped', detail: 'En cours…' };
  const H = await waitForAppHelpers();
  if (!H) return { outcome: 'skipped', detail: 'Appli non prête' };

  const localCache = await cacheGet('states', enqueteId);
  const localBooks = await collectLocalBooks(H);
  const localBook = localBooks.find(b => sanitizeId(b.id) === enqueteId) || null;
  const bookId = localBook ? String(localBook.id) : enqueteId;
  if (pendingQueue.get(bookId)?.reason === 'delete') return { outcome: 'purged', detail: 'Suppression en attente' };

  // Si le fichier ou son dossier a été supprimé (ou mis à la corbeille) manuellement dans Drive, on nettoie Firestore
  if (verifyDriveExists && meta.stateDriveId && navigator.onLine && driveAccessToken) {
    const gone = await isDriveFileDeletedOrTrashed(meta.stateDriveId);
    if (gone) {
      await purgeOrphanedEnquete(enqueteId, bookId, H, { removeLocalIfClean: true });
      return { outcome: 'purged', detail: 'Supprimée dans Drive (nettoyée)' };
    }
  }

  const localFileExists = localBook ? !!(await H.dbGet('files', bookId)) : false;
  const localMs = Number(localBook?.updatedMs ?? localBook?.updatedAt) || 0;
  const remoteMs = Number(meta.stateUpdatedMs) || 0;
  const localDirty = !!(localCache && localCache.dirty);
  const localVersion = Number(localCache?.version) || 0;
  const remoteVersion = Number(meta.version) || 0;
  const pieces = Array.isArray(meta.pieces) ? meta.pieces : [];
  const sameState = localCache
    && !forceHeavy
    && localVersion === remoteVersion
    && (!meta.stateHash || localCache.stateHash === meta.stateHash);

  // Déjà à jour ET fichier local présent → aucun téléchargement inutile
  if (sameState && localBook && (!pieces.length || localFileExists)) {
    setBookStatus(bookId, {
      status: 'synced', progress: 100, version: remoteVersion || 1, sizeBytes: Number(meta.tailleOctets) || 0,
      error: '', hasPending: false, canCancel: false, canRetry: false
    });
    return { outcome: 'unchanged', detail: 'Déjà à jour' };
  }

  // Protection absolue : ne jamais écraser une version locale plus récente
  if (localBook && !forceHeavy && localMs > 0 && remoteMs > 0 && localMs > remoteMs && (!pieces.length || localFileExists)) {
    setBookStatus(bookId, {
      status: localDirty ? 'pending' : 'synced', progress: 100, version: localVersion || remoteVersion || 1,
      sizeBytes: Number(meta.tailleOctets) || 0, error: '', hasPending: localDirty, canCancel: false, canRetry: localDirty
    });
    return { outcome: 'local_newer', detail: 'Locale plus récente (conservée)' };
  }

  pullingIds.add(enqueteId);
  const wasMissing = !localBook;
  const startedBgStatus = !busy;
  const emitDlProgress = pct => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setBookStatus(bookId, { status: 'downloading', progress: clamped, canCancel: true });
    if (onProgress) onProgress(clamped);
    else if (startedBgStatus && !silent) setStatus('syncing', `Récup. « ${meta.nom || enqueteId} » · ${clamped} %`, clamped);
  };
  try {
    setBookStatus(bookId, { status: 'downloading', progress: 0, error: '', canCancel: true, canRetry: false });
    if (onProgress) onProgress(0);
    else if (startedBgStatus && !silent) setStatus('syncing', `Récup. « ${meta.nom || enqueteId} » · 0 %`, 0);
    let remoteState = null;
    if (!localBook || !localCache || localCache.stateHash !== meta.stateHash || forceHeavy) {
      const sBlob = await downloadDriveBlob(meta.stateDriveId, meta.nom || enqueteId, pct => {
        emitDlProgress(pieces.length ? Math.round(pct * 0.08) : Math.min(98, Math.round(pct * 0.98)));
      }, true, bookId);
      remoteState = JSON.parse(await sBlob.text());
    } else {
      remoteState = buildLightState(localBook);
    }

    const effectiveRemoteMs = Number(meta.stateUpdatedMs || remoteState?.updatedMs) || 0;
    // Double vérification après lecture de state.json (utile si le scan Drive fallback n'avait pas stateUpdatedMs)
    if (localBook && !forceHeavy && localMs > 0 && effectiveRemoteMs > 0 && localMs > effectiveRemoteMs && (!pieces.length || localFileExists)) {
      await saveConflictBackup(enqueteId, 'distant_plus_ancien', remoteVersion, effectiveRemoteMs, remoteState);
      setBookStatus(bookId, {
        status: localDirty ? 'pending' : 'synced', progress: 100, version: localVersion || remoteVersion || 1,
        sizeBytes: Number(meta.tailleOctets) || 0, error: '', hasPending: localDirty, canCancel: false, canRetry: localDirty
      });
      return { outcome: 'local_newer', detail: 'Locale plus récente (conservée)' };
    }

    // Copie de secours locale si on remplace une version locale marquée modifiée
    if (localBook && localDirty) {
      await saveConflictBackup(enqueteId, 'local_ecrase', localVersion, localMs, buildLightState(localBook));
      H.toast?.(`Conflit sur « ${localBook.title} » : version cloud plus récente appliquée (copie locale sauvegardée).`, 5500);
    }

    // Pièces lourdes : jamais retéléchargées si déjà en cache IndexedDB au même hash
    const samePieces = JSON.stringify((localCache?.pieces || []).map(p => p.hash).sort()) === JSON.stringify(pieces.map(p => p.hash).sort());
    let reconstructedFile = null;

    if (pieces.length && (forceHeavy || !localFileExists || !samePieces)) {
      const totalBytes = pieces.reduce((a, p) => a + (Number(p.taille) || 0), 0);
      const useBytes = totalBytes > 0;
      let doneBytes = 0;
      let doneCount = 0;
      const calcOverall = (extraLoaded = 0, extraTotal = 0) => {
        if (useBytes) {
          return Math.min(98, 8 + Math.round(((doneBytes + extraLoaded) / totalBytes) * 90));
        }
        const frac = extraTotal > 0 ? Math.min(1, extraLoaded / extraTotal) : 0;
        return Math.min(98, 8 + Math.round(((doneCount + frac) / pieces.length) * 90));
      };
      const getPieceCached = async piece => {
        if (cancelRequested) throw new Error('Téléchargement annulé.');
        const pSize = Number(piece.taille) || 0;
        const cached = await cacheGet('assets', piece.hash);
        if (cached?.blob) {
          doneCount++;
          doneBytes += pSize;
          emitDlProgress(calcOverall());
          return cached.blob;
        }
        const blob = await downloadDriveBlob(piece.driveId, piece.nom || piece.hash, (_pct, loaded, total) => {
          emitDlProgress(calcOverall(loaded, total || pSize));
        }, true, bookId);
        await cachePut('assets', { hash: piece.hash, blob, mime: piece.mime || blob.type, size: blob.size, cachedAt: Date.now() });
        doneCount++;
        doneBytes += pSize || blob.size;
        emitDlProgress(calcOverall());
        return blob;
      };

      if (meta.kind === 'dynamic') {
        const metaPiece = pieces.find(p => p.nom === 'meta.json');
        if (metaPiece) {
          const dynObj = JSON.parse(await (await getPieceCached(metaPiece)).text());
          const refMap = new Map();
          const bundlePiece = pieces.find(p => p.nom === 'assets_bundle.json');
          if (bundlePiece) {
            const bObj = JSON.parse(await (await getPieceCached(bundlePiece)).text());
            for (const [h, durl] of Object.entries(bObj)) refMap.set(h, durl);
          }
          for (const p of pieces) {
            if (p.nom === 'meta.json' || p.nom === 'assets_bundle.json') continue;
            refMap.set(p.hash, await blobToDataUrl(await getPieceCached(p)));
          }
          replaceAssetRefsInObject(dynObj, refMap);
          reconstructedFile = dynObj;
        }
      } else {
        const pdfPiece = pieces.find(p => p.nom === 'source.pdf') || pieces[0];
        if (pdfPiece) reconstructedFile = await getPieceCached(pdfPiece);
      }
    }

    if (cancelRequested) throw new Error('Téléchargement annulé.');
    const mergedBook = { ...remoteState, id: bookId, updatedMs: effectiveRemoteMs || Date.now(), updatedAt: effectiveRemoteMs || Date.now() };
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
    if (cur && String(cur.id) === bookId) { Object.assign(cur, mergedBook); H.onCurrentBookUpdated?.(); }
    else H.refreshUI?.();

    await cachePut('states', {
      id: enqueteId, bookId, version: remoteVersion || 1, stateHash: meta.stateHash || '',
      stateUpdatedMs: effectiveRemoteMs, deviceId: meta.deviceId || '', stateDriveId: meta.stateDriveId,
      pieces, syncedAt: Date.now(), dirty: false
    });
    await clearPendingUpload(bookId);
    lastImportAt = Date.now();
    await saveMetaStats();
    setBookStatus(bookId, {
      status: 'synced', progress: 100, version: remoteVersion || 1, updatedAt: Date.now(),
      sizeBytes: Number(meta.tailleOctets) || 0, error: '', hasPending: false, canCancel: false, canRetry: false
    });
    return {
      outcome: wasMissing ? 'added' : 'updated',
      detail: wasMissing ? 'Récupérée ✓' : `Mise à jour v${remoteVersion || 1}`
    };
  } catch (err) {
    if (cancelRequested || /annul/i.test(String(err?.message || ''))) {
      setBookStatus(bookId, { status: localBook ? 'pending' : 'error', error: 'Synchronisation interrompue', canCancel: false, canRetry: true });
      return { outcome: 'cancelled', detail: 'Interrompue' };
    }
    if (err?.status === 404 || err?.status === 410) {
      await purgeOrphanedEnquete(enqueteId, bookId, H, { removeLocalIfClean: true });
      return { outcome: 'purged', detail: 'Supprimée dans Drive (nettoyée)' };
    }
    console.error('pullRemoteEnquete failed:', err);
    const msg = formatCloudError(err);
    setBookStatus(bookId, { status: navigator.onLine ? 'error' : 'offline', error: msg, canCancel: false, canRetry: true });
    return { outcome: 'error', detail: msg };
  } finally {
    pullingIds.delete(enqueteId);
    if (!busy && pullingIds.size === 0 && activeTasks.size === 0) {
      const wasCancelled = cancelRequested;
      cancelRequested = false;
      if (startedBgStatus && currentUser && navigator.onLine && !needsDriveAuth) {
        setStatus('idle', wasCancelled ? 'Interrompue' : idleLabel());
      } else {
        notify();
      }
    }
  }
}

async function pullRemoteEnquete(meta, opts = {}) {
  const res = await pullRemoteEnqueteDetailed(meta, opts);
  return res.outcome === 'added' || res.outcome === 'updated';
}

// Fallback si Firestore ne renvoie aucune métadonnée : scanne directement Google Drive.
async function scanDriveMetasFallback() {
  const rootId = await findOrCreateFolder();
  const q = `trashed=false and mimeType!='${FOLDER_MIME}' and appProperties has { key='monRepere' and value='1' } and appProperties has { key='role' and value='state' }`;
  const stateFiles = [];
  let pageToken = '';
  do {
    const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('nextPageToken,files(id,name,size,modifiedTime,appProperties)')}&pageSize=100&spaces=drive`
      + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    const res = await driveJson(url, { method: 'GET' }, 'scan des sauvegardes Drive');
    stateFiles.push(...(res?.files || []));
    pageToken = res?.nextPageToken || '';
  } while (pageToken);

  if (!stateFiles.length && rootId) return [];

  const qAssets = `trashed=false and mimeType!='${FOLDER_MIME}' and appProperties has { key='monRepere' and value='1' } and appProperties has { key='role' and value='asset' }`;
  const assetsByEnq = new Map();
  let aToken = '';
  do {
    const url = `${DRIVE_API}/files?q=${encodeURIComponent(qAssets)}&fields=${encodeURIComponent('nextPageToken,files(id,name,size,mimeType,modifiedTime,appProperties)')}&pageSize=100&spaces=drive`
      + (aToken ? `&pageToken=${encodeURIComponent(aToken)}` : '');
    const res = await driveJson(url, { method: 'GET' }, 'scan des fichiers Drive');
    for (const f of (res?.files || [])) {
      const eid = sanitizeId(f.appProperties?.enqueteId || '');
      if (!eid) continue;
      if (!assetsByEnq.has(eid)) assetsByEnq.set(eid, []);
      const nm = String(f.name || '');
      let logicalName = nm;
      if (nm.startsWith('meta_')) logicalName = 'meta.json';
      else if (nm.startsWith('bundle_')) logicalName = 'assets_bundle.json';
      else if (nm.startsWith('pdf_')) logicalName = 'source.pdf';
      assetsByEnq.get(eid).push({
        nom: logicalName,
        driveId: f.id,
        taille: Number(f.size) || 0,
        hash: f.appProperties?.hash || f.id,
        mime: f.mimeType || 'application/octet-stream',
        date: f.modifiedTime ? Date.parse(f.modifiedTime) : Date.now()
      });
    }
    aToken = res?.nextPageToken || '';
  } while (aToken);

  const metas = [];
  for (const sf of stateFiles) {
    const eid = sanitizeId(sf.appProperties?.enqueteId || '');
    if (!eid) continue;
    const pieces = assetsByEnq.get(eid) || [];
    const isPdf = pieces.some(p => p.nom === 'source.pdf');
    const totalBytes = (Number(sf.size) || 0) + pieces.reduce((a, p) => a + (Number(p.taille) || 0), 0);
    metas.push({
      id: eid,
      nom: eid,
      kind: isPdf ? 'pdf' : 'dynamic',
      tailleOctets: totalBytes,
      version: 1,
      deviceId: 'drive_scan',
      stateDriveId: sf.id,
      stateHash: sf.appProperties?.hash || '',
      stateUpdatedMs: sf.modifiedTime ? Date.parse(sf.modifiedTime) : 0,
      pieces
    });
  }
  return metas;
}

/* ---------------------------------------------------------------- real-time Firestore listener + Drive polling fallback */
function subscribeEnquetes(uid) {
  if (unsubEnquetes) { try { unsubEnquetes(); } catch (_) { } unsubEnquetes = null; }
  const q = query(collection(db, 'users', uid, 'enquetes'), where('ownerId', '==', uid), limit(100));
  unsubEnquetes = onSnapshot(
    q,
    async snap => {
      firestoreOk = true;
      for (const ch of snap.docChanges()) {
        const d = ch.doc.data();
        const enqueteId = sanitizeId(ch.doc.id);
        if (ch.type === 'removed') {
          if (autoSyncPaused) { remoteMetaById.delete(enqueteId); continue; }
          remoteMetaById.delete(enqueteId);
          enqueteFolderIds.delete(enqueteId);
          const H = await waitForAppHelpers();
          const localCache = await cacheGet('states', enqueteId);
          await cacheDel('states', enqueteId);
          if (H && (!localCache || !localCache.dirty)) {
            const localBooks = await collectLocalBooks(H);
            const lb = localBooks.find(b => sanitizeId(b.id) === enqueteId);
            if (lb) {
              await H.dbDel?.('books', lb.id);
              await H.dbDel?.('files', lb.id);
              bookStatuses.delete(String(lb.id));
              const arr = H.getBooks?.();
              if (Array.isArray(arr)) {
                const idx = arr.findIndex(x => String(x.id) === String(lb.id));
                if (idx >= 0) arr.splice(idx, 1);
              }
              H.refreshUI?.();
              H.toast?.(`« ${lb.title || enqueteId} » supprimée sur un autre appareil.`, 3500);
            }
          }
          bookStatuses.delete(enqueteId);
          notify();
          continue;
        }
        if (pendingQueue.get(enqueteId)?.reason === 'delete') continue;
        remoteMetaById.set(enqueteId, d);
        if (autoSyncPaused) continue;
        if (d.deviceId === deviceId) {
          const H = await waitForAppHelpers();
          const hasLocal = H ? (await collectLocalBooks(H)).some(b => sanitizeId(b.id) === enqueteId) : false;
          if (hasLocal) {
            setBookStatus(enqueteId, { status: 'synced', progress: 100, version: Number(d.version) || 1, sizeBytes: Number(d.tailleOctets) || 0, error: '', hasPending: false });
            continue;
          }
        }
        if (driveAccessToken && !needsDriveAuth) await pullRemoteEnqueteDetailed(d, { verifyDriveExists: true });
      }
    },
    err => {
      firestoreOk = false;
      console.warn('Firestore onSnapshot fallback to Drive polling:', err);
      startDrivePolling();
    }
  );
}

function startDrivePolling() {
  if (drivePollTimer) return;
  drivePollTimer = setInterval(async () => {
    if (autoSyncPaused || !currentUser || !navigator.onLine || needsDriveAuth || busy || document.visibilityState !== 'visible') return;
    if (firestoreOk) return;
    try { await importFromCloud({ silent: true }); } catch (_) { }
  }, 25000);
}

async function flushPendingQueue() {
  if (autoSyncPaused || !authReady || !currentUser || !navigator.onLine || flushingQueue || pendingQueue.size === 0 || needsDriveAuth) return;
  const H = await waitForAppHelpers();
  if (!H) return;
  flushingQueue = true;
  try {
    const byId = new Map((await collectLocalBooks(H)).map(b => [String(b.id), b]));
    for (const it of [...pendingQueue.values()]) {
      if (autoSyncPaused || cancelRequested) break;
      if (it.reason === 'delete') {
        await deleteRemoteEnquete(it.id);
        continue;
      }
      const b = byId.get(String(it.id));
      if (!b) { await clearPendingUpload(it.id); continue; }
      await pushBook(b, { includeHeavy: it.reason === 'heavy', quiet: true });
    }
    if (pendingQueue.size === 0) {
      setStatus('idle', idleLabel());
      H.toast?.('Modifications hors ligne synchronisées ✓', 3000);
    }
  } finally {
    flushingQueue = false;
  }
}

window.addEventListener('online', () => {
  if (currentUser && !autoSyncPaused) {
    ensureDriveToken().then(() => flushPendingQueue()).catch(() => { });
  }
});
window.addEventListener('offline', () => {
  if (currentUser) setStatus('offline', 'Hors-ligne');
});

/* ---------------------------------------------------------------- export / import all */
async function exportToCloud() {
  if (!authReady || !currentUser || busy) return false;
  if (needsDriveAuth) { const ok = await connectDrive(); if (!ok) return false; }
  const H = await waitForAppHelpers();
  if (!H) return false;
  busy = true;
  cancelRequested = false;
  lastError = '';
  const items = [];
  let okCount = 0;
  let skippedCount = 0;
  try {
    const localBooks = await collectLocalBooks(H);
    if (!localBooks.length) { H.toast?.('Aucune enquête à synchroniser.', 3000); return true; }
    for (let i = 0; i < localBooks.length; i++) {
      if (cancelRequested) break;
      const b = localBooks[i];
      const basePct = Math.round((i / localBooks.length) * 100);
      setStatus('syncing', `Envoi (${i + 1}/${localBooks.length}) · ${basePct} %`, basePct);
      const ok = await pushBook(b, {
        includeHeavy: true,
        quiet: true,
        onProgress: pct => {
          const totalPct = Math.min(99, Math.round(((i + pct / 100) / localBooks.length) * 100));
          setStatus('syncing', `Envoi (${i + 1}/${localBooks.length}) · ${totalPct} %`, totalPct);
        }
      });
      const st = getBookStatus(b.id);
      if (ok) {
        okCount++;
        items.push({ title: b.title || b.id, sizeBytes: st.sizeBytes || 0, status: 'uploaded', detail: `À jour v${st.version || 1} (${fmtBytes(st.sizeBytes || 0)})` });
      } else {
        skippedCount++;
        items.push({ title: b.title || b.id, sizeBytes: 0, status: 'skipped', detail: cancelRequested ? 'Interrompue' : (st.error || 'En attente') });
        if (cancelRequested) break;
      }
    }
    lastReport = { op: 'export', at: Date.now(), total: localBooks.length, okCount, skippedCount, items };
    if (cancelRequested) {
      setStatus('idle', `Interrompue (${okCount}/${localBooks.length})`);
      H.toast?.(`Synchronisation interrompue (${okCount}/${localBooks.length})`, 3500);
      return false;
    }
    setStatus(skippedCount ? 'error' : 'idle', skippedCount ? `${okCount}/${localBooks.length} envoyées` : IDLE_LABEL);
    H.toast?.(`Synchronisation terminée : ${okCount}/${localBooks.length} enquête(s) ✓`, 3500);
    return skippedCount === 0;
  } finally {
    busy = false;
    cancelRequested = false;
    notify();
  }
}

async function importFromCloud({ silent = false } = {}) {
  if (!authReady || !currentUser || busy) return false;
  if (needsDriveAuth) { if (silent) return false; const ok = await connectDrive(); if (!ok) return false; }
  const H = await waitForAppHelpers();
  if (!H) return false;
  busy = true;
  cancelRequested = false;
  lastError = '';
  const items = [];
  let okCount = 0;
  let skippedCount = 0;
  let addedCount = 0;
  let updatedCount = 0;
  let keptLocalCount = 0;
  let purgedCount = 0;
  try {
    if (!silent) setStatus('syncing', 'Recherche dans le cloud…');
    let metas = [];
    try {
      const q = query(collection(db, 'users', currentUser.uid, 'enquetes'), where('ownerId', '==', currentUser.uid), limit(100));
      const snap = await getDocs(q);
      metas = snap.docs.map(d => d.data());
      firestoreOk = true;
    } catch (fsErr) {
      firestoreOk = false;
      console.warn('Firestore list fallback to Drive scan:', fsErr);
    }
    if (cancelRequested) {
      if (!silent) { setStatus('idle', 'Interrompue'); H.toast?.('Récupération interrompue.', 3000); }
      return false;
    }
    if (!metas.length) {
      if (!silent) setStatus('syncing', 'Recherche dans Google Drive…');
      metas = await scanDriveMetasFallback();
    }
    if (cancelRequested) {
      if (!silent) { setStatus('idle', 'Interrompue'); H.toast?.('Récupération interrompue.', 3000); }
      return false;
    }
    if (!metas.length) {
      if (!silent) { H.toast?.('Aucune enquête trouvée dans votre cloud.', 3500); setStatus('idle', IDLE_LABEL); }
      return false;
    }
    for (let i = 0; i < metas.length; i++) {
      if (cancelRequested) break;
      const m = metas[i];
      remoteMetaById.set(sanitizeId(m.id), m);
      const basePct = Math.round((i / metas.length) * 100);
      if (!silent) setStatus('syncing', `Vérif. (${i + 1}/${metas.length}) · ${basePct} %`, basePct);
      const res = await pullRemoteEnqueteDetailed(m, {
        verifyDriveExists: true,
        silent,
        onProgress: pct => {
          const totalPct = Math.min(99, Math.round(((i + pct / 100) / metas.length) * 100));
          if (!silent) setStatus('syncing', `Récup. (${i + 1}/${metas.length}) · ${totalPct} %`, totalPct);
        }
      });
      if (res.outcome === 'added') { okCount++; addedCount++; }
      else if (res.outcome === 'updated') { okCount++; updatedCount++; }
      else if (res.outcome === 'local_newer') { okCount++; keptLocalCount++; }
      else if (res.outcome === 'unchanged') { okCount++; }
      else if (res.outcome === 'purged') { purgedCount++; continue; }
      else if (res.outcome === 'cancelled') {
        skippedCount++;
        items.push({ title: m.nom || m.id, sizeBytes: Number(m.tailleOctets) || 0, status: 'skipped', detail: 'Interrompue' });
        break;
      } else { skippedCount++; }
      items.push({
        title: m.nom || m.id,
        sizeBytes: Number(m.tailleOctets) || 0,
        status: res.outcome === 'error' ? 'skipped' : (res.outcome === 'unchanged' ? 'unchanged' : 'downloaded'),
        detail: res.detail
      });
    }
    const activeTotal = metas.length - purgedCount;
    if (!silent) {
      lastReport = { op: 'import', at: Date.now(), total: activeTotal, okCount, skippedCount, items };
      if (cancelRequested) {
        setStatus('idle', `Interrompue (${okCount}/${activeTotal})`);
        H.toast?.(`Récupération interrompue (${okCount}/${activeTotal})`, 3500);
        return false;
      }
      setStatus(skippedCount ? 'error' : 'idle', skippedCount ? `${okCount}/${activeTotal} vérifiées` : IDLE_LABEL);
      const parts = [];
      if (addedCount) parts.push(`${addedCount} ajoutée(s)`);
      if (updatedCount) parts.push(`${updatedCount} mise(s) à jour`);
      if (keptLocalCount) parts.push(`${keptLocalCount} locale(s) plus récente(s) conservée(s)`);
      if (purgedCount) parts.push(`${purgedCount} supprimée(s) dans Drive nettoyée(s)`);
      const msg = parts.length
        ? `Cloud vérifié : ${parts.join(', ')} ✓`
        : `Déjà à jour : aucune nouveauté dans le cloud (${activeTotal} vérifiée(s))`;
      H.toast?.(msg, 4200);
    }
    return skippedCount === 0;
  } catch (err) {
    if (cancelRequested || /annul/i.test(String(err?.message || ''))) {
      if (!silent) { setStatus('idle', 'Interrompue'); H.toast?.('Récupération interrompue.', 3000); }
      return false;
    }
    lastError = formatCloudError(err);
    if (!silent) {
      setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur' : 'Hors-ligne');
      H.toast?.(`Échec : ${lastError}`, 5000);
    }
    return false;
  } finally {
    busy = false;
    cancelRequested = false;
    notify();
  }
}

/* ---------------------------------------------------------------- public hooks */
function pushBookDebounced(book) {
  if (!authReady || !currentUser || !book) return;
  const key = String(book.id);
  clearTimeout(debounceTimers.get(key));
  if (autoSyncPaused) {
    queuePendingUpload(key, 'state');
    return;
  }
  debounceTimers.set(key, setTimeout(() => {
    debounceTimers.delete(key);
    if (autoSyncPaused) {
      queuePendingUpload(key, 'state');
      return;
    }
    pushBook(book, { includeHeavy: false, quiet: true });
  }, 2000));
}

async function pushBookAndFile(book, force = false) {
  if (!authReady || !currentUser || !book) return false;
  return pushBook(book, { includeHeavy: true, quiet: !force });
}

async function downloadBookFile(book) {
  if (!authReady || !currentUser || !book) return false;
  const enqueteId = sanitizeId(book.id);
  let meta = remoteMetaById.get(enqueteId);
  if (!meta) {
    try {
      const snap = await getDoc(doc(db, 'users', currentUser.uid, 'enquetes', enqueteId));
      if (snap.exists()) meta = snap.data();
    } catch (_) { }
  }
  if (!meta) return false;
  return pullRemoteEnquete(meta, { forceHeavy: true });
}

async function retryTransfer(bookId) {
  const H = await waitForAppHelpers();
  if (!H) return false;
  if (needsDriveAuth) { const ok = await connectDrive(); if (!ok) return false; }
  const book = (await collectLocalBooks(H)).find(b => String(b.id) === String(bookId));
  if (book) return pushBook(book, { includeHeavy: true, quiet: false });
  const meta = remoteMetaById.get(sanitizeId(bookId));
  if (meta) return pullRemoteEnquete(meta, { forceHeavy: true });
  return false;
}

async function deleteRemoteEnquete(bookId) {
  if (!authReady || !currentUser) return false;
  const key = String(bookId);
  const enqueteId = sanitizeId(key);
  clearTimeout(debounceTimers.get(key));
  debounceTimers.delete(key);
  cancelTransfer(key);

  if (!navigator.onLine || needsDriveAuth) {
    pendingQueue.set(key, { id: key, reason: 'delete', queuedAt: Date.now() });
    await savePendingQueue();
    remoteMetaById.delete(enqueteId);
    await cacheDel('states', enqueteId);
    bookStatuses.delete(key);
    return true;
  }

  try {
    const docRef = doc(db, 'users', currentUser.uid, 'enquetes', enqueteId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const m = snap.data();
      if (m.stateDriveId) await deleteDriveFile(m.stateDriveId);
      for (const p of (m.pieces || [])) if (p.driveId) await deleteDriveFile(p.driveId);
      await deleteDoc(docRef);
    }
    const cachedFolders = enqueteFolderIds.get(enqueteId);
    if (cachedFolders?.folderId) {
      await deleteDriveFile(cachedFolders.folderId);
      enqueteFolderIds.delete(enqueteId);
    } else {
      const q = `mimeType='${FOLDER_MIME}' and trashed=false and appProperties has { key='monRepere' and value='1' } and appProperties has { key='role' and value='enquete' } and appProperties has { key='enqueteId' and value='${escapeDriveQuery(enqueteId)}' }`;
      try {
        const found = await driveJson(`${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=5&spaces=drive`, { method: 'GET' }, 'recherche dossier à supprimer');
        for (const f of (found?.files || [])) await deleteDriveFile(f.id);
      } catch (_) { }
    }
    await clearPendingUpload(key);
    await clearPendingUpload(enqueteId);
    remoteMetaById.delete(enqueteId);
    await cacheDel('states', enqueteId);
    bookStatuses.delete(key);
    bookStatuses.delete(enqueteId);
    notify();
    return true;
  } catch (err) {
    console.warn('deleteRemoteEnquete warning:', err);
    return false;
  }
}

/* ---------------------------------------------------------------- Auth startup */
async function initAuth() {
  if (app) return true;
  const resp = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
  if (!resp.ok) throw new Error('firebase-applet-config.json introuvable');
  const cfg = await resp.json();
  app = getApps().length ? getApp() : initializeApp(cfg);
  auth = getAuth(app);
  db = cfg.firestoreDatabaseId ? getFirestore(app, cfg.firestoreDatabaseId) : getFirestore(app);
  authProvider = new GoogleAuthProvider();
  authProvider.setCustomParameters({ prompt: 'select_account' });

  onAuthStateChanged(auth, async user => {
    authReady = true;
    currentUser = user || null;
    if (unsubEnquetes) { try { unsubEnquetes(); } catch (_) { } unsubEnquetes = null; }
    if (driveRefreshTimer) { clearTimeout(driveRefreshTimer); driveRefreshTimer = null; }
    driveAccessToken = null;
    driveTokenExpiresAt = 0;

    if (!currentUser) {
      busy = false;
      needsDriveAuth = false;
      lastError = '';
      remoteMetaById.clear();
      bookStatuses.clear();
      setStatus('off', '');
      return;
    }

    await loadMetaStats();
    await loadPendingQueue();
    setStatus(navigator.onLine ? 'syncing' : 'offline', navigator.onLine ? 'Connexion Drive…' : 'Hors-ligne');

    // Récupère silencieusement un access token frais depuis le Cloudflare Worker (aucun clic requis !)
    if (navigator.onLine) {
      try {
        const tok = await ensureDriveToken();
        if (tok) setStatus('idle', idleLabel());
      } catch (err) {
        lastError = formatCloudError(err);
        setStatus('error', 'Erreur Worker');
      }
    }
    subscribeEnquetes(currentUser.uid);
    if (navigator.onLine && !needsDriveAuth && !autoSyncPaused) flushPendingQueue();
  });

  return true;
}

async function signIn() {
  await initAuth();
  try {
    setStatus('syncing', 'Connexion…');
    const result = await signInWithPopup(auth, authProvider);
    currentUser = result.user;
    lastError = '';
    return true;
  } catch (err) {
    const cancelled = err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request');
    setStatus(cancelled ? (currentUser ? 'idle' : 'off') : 'error', cancelled ? '' : 'Erreur connexion');
    if (!cancelled) {
      lastError = formatCloudError(err, 'Connexion annulée ou bloquée par le navigateur');
      window.__APP_HELPERS?.toast?.(lastError, 4500);
    }
    return false;
  }
}

async function signOutCloud() {
  if (!auth || busy) return false;
  if (unsubEnquetes) { try { unsubEnquetes(); } catch (_) { } unsubEnquetes = null; }
  if (driveRefreshTimer) { clearTimeout(driveRefreshTimer); driveRefreshTimer = null; }
  await signOut(auth);
  driveAccessToken = null;
  driveTokenExpiresAt = 0;
  driveFolderId = null;
  enqueteFolderIds.clear();
  needsDriveAuth = false;
  remoteMetaById.clear();
  bookStatuses.clear();
  lastExportAt = 0;
  lastImportAt = 0;
  lastReport = null;
  lastError = '';
  setStatus('off', '');
  return true;
}

function getState() {
  const signedIn = !!currentUser;
  return {
    ready: authReady,
    signedIn,
    hasToken: !!driveAccessToken,
    needsDriveAuth: signedIn && needsDriveAuth,
    needsReauth: signedIn && needsDriveAuth,
    busy,
    activeTransfer: busy || activeTasks.size > 0 || pullingIds.size > 0,
    autoSyncPaused,
    email: currentUser ? currentUser.email : '',
    name: currentUser ? (currentUser.displayName || currentUser.email || '') : '',
    status: syncStatus,
    label: syncLabel,
    progress: syncProgress,
    lastError,
    lastExportAt,
    lastImportAt,
    lastReport,
    pendingCount: pendingQueue.size,
    deviceId,
    firestoreOk,
    workerUrl: WORKER_URL,
    providerName: 'Google Drive'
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
  connectDrive,
  disconnectDrive,
  callAi,
  exportToCloud,
  importFromCloud,
  syncNow: exportToCloud,
  pushBookAndFile,
  pushBookDebounced,
  pushSettingsDebounced: () => { },
  deleteBook: deleteRemoteEnquete,
  downloadBookFile,
  getBookStatus,
  cancelTransfer,
  cancelAll,
  setAutoSyncPaused,
  pauseTransfer: () => false,
  resumeTransfer: () => false,
  retryTransfer,
  compressImageBlob,
  getConflictBackups: () => cacheGetAll('backups'),
  getState,
  subscribe
};

waitForAppHelpers().then(H => { H?.updateCloudBtn?.(); });

initAuth().catch(err => {
  console.error('Auth/Drive init failed:', err);
  setStatus('offline', 'Cloud indisponible');
});
