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
  Bytes,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

const CHUNK_BYTES = 650000;

let app = null;
let auth = null;
let db = null;
let provider = null;
let authReady = false;
let currentUser = null;
let unsubBooks = null;
let syncing = false;
let syncStatus = 'off'; // 'off' | 'idle' | 'syncing' | 'offline' | 'error'
let syncLabel = '';
let lastError = '';
let pendingBooks = new Set();
let activeTransfers = new Map(); // bookId -> Promise
let debounceBookTimers = new Map();
let debounceSettingsTimer = null;
let lastPushedHashes = new Map();
let lastSettingsPushHash = '';
let listeners = new Set();

function notify() {
  try { window.__APP_HELPERS?.updateCloudBtn?.(); } catch (_) { }
  for (const fn of listeners) {
    try { fn(getState()); } catch (e) { console.error(e); }
  }
}

async function waitForAppHelpers(maxMs = 10000) {
  const start = Date.now();
  while (!window.__APP_HELPERS) {
    if (Date.now() - start > maxMs) return null;
    await new Promise(r => setTimeout(r, 40));
  }
  return window.__APP_HELPERS;
}

function setStatus(st, lbl = '') {
  syncStatus = st;
  syncLabel = lbl;
  notify();
}

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo: (auth?.currentUser?.providerData || []).map(p => ({
        providerId: p.providerId,
        email: p.email
      }))
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  lastError = errInfo.error;
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

async function initFirebase() {
  if (app) return true;
  const resp = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
  if (!resp.ok) throw new Error('firebase-applet-config.json introuvable');
  const cfg = await resp.json();
  app = getApps().length ? getApp() : initializeApp(cfg);
  auth = getAuth(app);
  db = getFirestore(app, cfg.firestoreDatabaseId);
  provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  testConnection();

  onAuthStateChanged(auth, async user => {
    authReady = true;
    currentUser = user || null;
    stopListeners();
    if (!currentUser) {
      lastPushedHashes.clear();
      setStatus('off', '');
      return;
    }
    if (!currentUser.emailVerified) {
      setStatus('error', 'Adresse e-mail non vérifiée');
      return;
    }
    await syncAll(true);
    attachLiveListener();
  });

  window.addEventListener('online', () => {
    if (currentUser && currentUser.emailVerified) syncAll(false);
  });

  return true;
}

function stopListeners() {
  if (unsubBooks) {
    try { unsubBooks(); } catch (_) { }
    unsubBooks = null;
  }
}

function cleanPlain(val) {
  if (val === undefined) return null;
  if (val === null || typeof val !== 'object') return Number.isNaN(val) ? null : val;
  if (Array.isArray(val)) return val.map(v => cleanPlain(v));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v === undefined) continue;
    out[k] = cleanPlain(v);
  }
  return out;
}

function sanitizeClueForCloud(c, kind) {
  const obj = {
    id: String(c.id || ''),
    text: String(c.text || ''),
    color: String(c.color || '#ff243b'),
    hl: Array.isArray(c.hl) ? c.hl.map(n => parseInt(n, 10)).filter(Number.isFinite) : [],
    note: String(c.note || ''),
    done: !!c.done
  };
  if (c.origId != null) obj.origId = c.origId;
  if (c.titre) obj.titre = String(c.titre);
  if (c.visuel) obj.visuel = String(c.visuel);
  if (Array.isArray(c.items) && c.items.length) {
    obj.items = c.items.map(it => ({
      fichier: String(it.fichier || ''),
      src: kind === 'dynamic' && it.fichier ? '' : String(it.src || ''),
      label: String(it.label || ''),
      actif: !!it.actif
    }));
  }
  if (c.cdp && typeof c.cdp === 'object') {
    obj.cdp = {
      texte: String(c.cdp.texte || ''),
      visuel: c.cdp.visuel || null,
      img: kind === 'dynamic' && c.cdp.visuel ? '' : String(c.cdp.img || ''),
      images: Array.isArray(c.cdp.images)
        ? c.cdp.images.map(im => ({
            fichier: String(im.fichier || ''),
            src: kind === 'dynamic' && im.fichier ? '' : String(im.src || ''),
            label: String(im.label || ''),
            actif: !!im.actif
          }))
        : []
    };
  }
  if (c.img && !(kind === 'dynamic' && c.visuel)) {
    if (String(c.img).length <= 180000) {
      obj.img = String(c.img);
      obj.imgReplace = !!c.imgReplace;
      obj.imgOn = !!c.imgOn;
    }
  } else if (c.imgOn || c.imgReplace) {
    obj.imgReplace = !!c.imgReplace;
    obj.imgOn = !!c.imgOn;
  }
  return obj;
}

function hydrateDynClues(book, dyn) {
  if (!book || book.kind !== 'dynamic' || !dyn || !window.__APP_HELPERS?.dynAssetUrl) return;
  const resolve = window.__APP_HELPERS.dynAssetUrl;
  (book.clues || []).forEach(c => {
    if (c.visuel && !c.img) {
      const u = resolve(dyn, c.visuel);
      if (u) c.img = u;
    }
    (c.items || []).forEach(it => {
      if (it.fichier && !it.src) {
        const u = resolve(dyn, it.fichier);
        if (u) it.src = u;
      }
    });
    if (c.cdp) {
      if (c.cdp.visuel && !c.cdp.img) {
        const u = resolve(dyn, c.cdp.visuel);
        if (u) c.cdp.img = u;
      }
      (c.cdp.images || []).forEach(im => {
        if (im.fichier && !im.src) {
          const u = resolve(dyn, im.fichier);
          if (u) im.src = u;
        }
      });
    }
  });
}

async function gzipBytes(u8) {
  if (typeof CompressionStream === 'undefined') return { bytes: u8, compressed: false };
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(u8);
    writer.close();
    const out = await new Response(cs.readable).arrayBuffer();
    const gz = new Uint8Array(out);
    if (gz.byteLength < u8.byteLength * 0.96) return { bytes: gz, compressed: true };
    return { bytes: u8, compressed: false };
  } catch (_) {
    return { bytes: u8, compressed: false };
  }
}

async function gunzipBytes(u8) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Décompression gzip indisponible sur ce navigateur');
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  writer.write(u8);
  writer.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

async function sha256Hex(u8) {
  if (crypto.subtle) {
    const d = await crypto.subtle.digest('SHA-256', u8);
    return [...new Uint8Array(d)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let a = 5381;
  for (let i = 0; i < u8.length; i += 7) a = ((a << 5) + a + u8[i]) | 0;
  return 'h' + (a >>> 0).toString(16) + '_' + u8.length;
}

async function encodeStoredFile(book, stored) {
  let rawU8;
  let mime;
  if (book.kind === 'dynamic') {
    const obj = typeof stored === 'string' ? JSON.parse(stored) : stored;
    rawU8 = new TextEncoder().encode(JSON.stringify(obj));
    mime = 'application/vnd.enquete-dyn+json';
  } else {
    const buf = stored instanceof Blob ? await stored.arrayBuffer() : stored;
    rawU8 = new Uint8Array(buf);
    mime = (stored && stored.type) || 'application/pdf';
  }
  const fileHash = await sha256Hex(rawU8);
  const { bytes, compressed } = await gzipBytes(rawU8);
  const chunkCount = Math.max(1, Math.ceil(bytes.byteLength / CHUNK_BYTES));
  return {
    fileHash,
    mime,
    compressed,
    totalBytes: rawU8.byteLength,
    chunkCount,
    packedBytes: bytes
  };
}

function buildBookFields(b, uid, fileMeta) {
  const kind = b.kind === 'dynamic' ? 'dynamic' : 'pdf';
  let cover = typeof b.cover === 'string' ? b.cover : '';
  if (cover.length > 240000) cover = '';
  return {
    ownerId: uid,
    id: String(b.id),
    kind,
    title: String(b.title || 'Enquête').slice(0, 200),
    addedAt: Math.max(0, Number(b.addedAt) || Date.now()),
    lastOpened: Math.max(0, Number(b.lastOpened) || 0),
    updatedMs: Math.max(0, Number(b.updatedMs || b.updatedAt) || Date.now()),
    status: ['new', 'doing', 'done'].includes(b.status) ? b.status : 'new',
    culprit: String(b.culprit || '').slice(0, 200),
    culpritId: String(b.culpritId || '').slice(0, 200),
    officialUrl: String(b.officialUrl || '').slice(0, 1000),
    numPages: Math.min(5000, Math.max(0, Number(b.numPages) || 1)),
    cover,
    clues: (Array.isArray(b.clues) ? b.clues : []).slice(0, 200).map(c => sanitizeClueForCloud(c, kind)),
    clueIdx: Number.isFinite(b.clueIdx) ? b.clueIdx : 0,
    cluePage: b.cluePage == null ? null : Number(b.cluePage),
    clueRect: b.clueRect && typeof b.clueRect === 'object' ? cleanPlain(b.clueRect) : null,
    notes: (Array.isArray(b.notes) ? b.notes : []).slice(0, 200).map(n => ({ id: String(n.id || ''), text: String(n.text || '') })),
    disabled: (Array.isArray(b.disabled) ? b.disabled : []).map(x => parseInt(x, 10)).filter(n => Number.isInteger(n) && n >= 0).slice(0, 500),
    linkDone: !!b.linkDone,
    suspectTotal: b.suspectTotal == null ? null : Number(b.suspectTotal),
    suspectSchema: b.suspectSchema && typeof b.suspectSchema === 'object'
      ? { label1: String(b.suspectSchema.label1 || 'Prénom'), label2: String(b.suspectSchema.label2 ?? 'Numéro de page') }
      : { label1: 'Prénom', label2: 'Numéro de page' },
    suspectSetupDone: !!b.suspectSetupDone,
    draftAttempt: b.draftAttempt && typeof b.draftAttempt === 'object'
      ? { name: String(b.draftAttempt.name || ''), idVal: String(b.draftAttempt.idVal || '') }
      : null,
    ann: (Array.isArray(b.ann) ? b.ann : []).slice(0, 5000).map(a => cleanPlain(a)),
    crossSize: b.crossSize && typeof b.crossSize === 'object' ? cleanPlain(b.crossSize) : null,
    crossTh: b.crossTh == null ? null : Number(b.crossTh),
    cardGrid: b.cardGrid && typeof b.cardGrid === 'object' ? cleanPlain(b.cardGrid) : null,
    cardAsked: !!b.cardAsked,
    pos: b.pos && typeof b.pos === 'object' ? cleanPlain(b.pos) : null,
    attempts: (Array.isArray(b.attempts) ? b.attempts : []).slice(0, 100).map(a => cleanPlain(a)),
    hideHl: !!b.hideHl,
    orderMatters: typeof b.orderMatters === 'boolean' ? b.orderMatters : null,
    fileMeta: {
      fileHash: String(fileMeta.fileHash),
      mime: String(fileMeta.mime || ''),
      compressed: !!fileMeta.compressed,
      totalBytes: Number(fileMeta.totalBytes || 0),
      chunkCount: Math.trunc(Number(fileMeta.chunkCount || 0))
    }
  };
}

function getUpdateFields(full) {
  const { ownerId, id, kind, addedAt, ...rest } = full;
  return rest;
}

async function getKnownSet(uid) {
  const H = window.__APP_HELPERS;
  const arr = (await H.dbGet('kv', 'cloudKnown_' + uid)) || [];
  return new Set(Array.isArray(arr) ? arr : []);
}

async function saveKnownSet(uid, set) {
  const H = window.__APP_HELPERS;
  await H.dbPut('kv', [...set], 'cloudKnown_' + uid);
}

async function getLocalFileHash(bookId) {
  const H = window.__APP_HELPERS;
  return (await H.dbGet('kv', 'fileHash_' + bookId)) || null;
}

async function setLocalFileHash(bookId, fileHash) {
  const H = window.__APP_HELPERS;
  await H.dbPut('kv', fileHash, 'fileHash_' + bookId);
}

async function uploadChunks(uid, bookId, packed, prevChunkCount) {
  const { fileHash, chunkCount, packedBytes } = packed;
  for (let i = 0; i < chunkCount; i++) {
    const start = i * CHUNK_BYTES;
    const slice = packedBytes.slice(start, Math.min(packedBytes.byteLength, start + CHUNK_BYTES));
    const chunkId = 'c' + i;
    const cPath = `users/${uid}/books/${bookId}/chunks/${chunkId}`;
    const ref = doc(db, 'users', uid, 'books', bookId, 'chunks', chunkId);
    const payload = {
      fileHash,
      idx: i,
      bin: Bytes.fromUint8Array(slice),
      updatedAt: serverTimestamp()
    };
    setStatus('syncing', `Envoi (${i + 1}/${chunkCount})…`);
    try {
      await updateDoc(ref, payload);
    } catch (err) {
      const msg = String(err?.code || err?.message || '');
      if (msg.includes('not-found') || msg.includes('No document to update')) {
        try {
          await setDoc(ref, {
            ownerId: uid,
            bookId,
            ...payload,
            createdAt: serverTimestamp()
          });
        } catch (err2) {
          handleFirestoreError(err2, OperationType.CREATE, cPath);
        }
      } else {
        handleFirestoreError(err, OperationType.UPDATE, cPath);
      }
    }
  }
  if (prevChunkCount > chunkCount) {
    for (let i = chunkCount; i < prevChunkCount; i++) {
      const chunkId = 'c' + i;
      const cPath = `users/${uid}/books/${bookId}/chunks/${chunkId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'books', bookId, 'chunks', chunkId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, cPath);
      }
    }
  }
}

async function pushBookAndFile(book, forceFile = false) {
  if (!authReady || !currentUser || !currentUser.emailVerified || !book) return false;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(book.id)) return false;
  const uid = currentUser.uid;
  const H = window.__APP_HELPERS;
  const bPath = `users/${uid}/books/${book.id}`;
  const ref = doc(db, 'users', uid, 'books', book.id);

  try {
    setStatus('syncing', `Envoi « ${book.title} »…`);
    let remoteSnap = null;
    try {
      remoteSnap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, bPath);
    }
    const remoteData = remoteSnap && remoteSnap.exists() ? remoteSnap.data() : null;
    const prevChunkCount = (remoteData && remoteData.fileMeta && remoteData.fileMeta.chunkCount) || 0;

    const stored = await H.dbGet('files', book.id);
    if (!stored) return false;

    const packed = await encodeStoredFile(book, stored);
    await setLocalFileHash(book.id, packed.fileHash);

    const needFileUpload = forceFile || !remoteData || !remoteData.fileMeta || remoteData.fileMeta.fileHash !== packed.fileHash;

    const fullFields = buildBookFields(book, uid, packed);
    if (!remoteData) {
      try {
        await setDoc(ref, { ...fullFields, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, bPath);
      }
    } else {
      try {
        await updateDoc(ref, { ...getUpdateFields(fullFields), updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, bPath);
      }
    }

    if (needFileUpload) {
      await uploadChunks(uid, book.id, packed, prevChunkCount);
    }

    const known = await getKnownSet(uid);
    known.add(book.id);
    await saveKnownSet(uid, known);
    lastPushedHashes.set(book.id, JSON.stringify(getUpdateFields(fullFields)));
    setStatus('idle', 'Synchronisé ✓');
    return true;
  } catch (err) {
    console.error(err);
    setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur de synchro' : 'Hors ligne');
    return false;
  }
}

async function pushBookMetaOnly(book) {
  if (!authReady || !currentUser || !currentUser.emailVerified || !book) return false;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(book.id)) return false;
  const uid = currentUser.uid;
  const H = window.__APP_HELPERS;
  const bPath = `users/${uid}/books/${book.id}`;
  const ref = doc(db, 'users', uid, 'books', book.id);

  try {
    let remoteSnap = null;
    try {
      remoteSnap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, bPath);
    }
    if (!remoteSnap || !remoteSnap.exists()) {
      return await pushBookAndFile(book, true);
    }
    const remoteData = remoteSnap.data();
    const fileMeta = remoteData.fileMeta;
    const fullFields = buildBookFields(book, uid, fileMeta);
    const updateBody = getUpdateFields(fullFields);
    const sig = JSON.stringify(updateBody);
    if (lastPushedHashes.get(book.id) === sig) return true;

    setStatus('syncing', 'Synchro…');
    try {
      await updateDoc(ref, { ...updateBody, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, bPath);
    }
    lastPushedHashes.set(book.id, sig);
    setStatus('idle', 'Synchronisé ✓');
    return true;
  } catch (err) {
    console.error(err);
    setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur de synchro' : 'Hors ligne');
    return false;
  }
}

function pushBookDebounced(book) {
  if (!authReady || !currentUser || !currentUser.emailVerified || !book) return;
  const id = book.id;
  clearTimeout(debounceBookTimers.get(id));
  debounceBookTimers.set(id, setTimeout(() => {
    debounceBookTimers.delete(id);
    pushBookMetaOnly(book);
  }, 1500));
}

async function downloadBookFile(book, remoteBook = null) {
  if (!authReady || !currentUser || !currentUser.emailVerified || !book) return false;
  if (activeTransfers.has(book.id)) return activeTransfers.get(book.id);

  const p = (async () => {
    const uid = currentUser.uid;
    const H = window.__APP_HELPERS;
    const bPath = `users/${uid}/books/${book.id}`;
    const cColPath = `${bPath}/chunks`;
    try {
      let fm = remoteBook && remoteBook.fileMeta;
      if (!fm) {
        const bSnap = await getDoc(doc(db, 'users', uid, 'books', book.id));
        if (!bSnap.exists()) return false;
        fm = bSnap.data().fileMeta;
      }
      if (!fm || !fm.chunkCount) return false;

      setStatus('syncing', `Téléchargement « ${book.title} »…`);
      let qSnap;
      try {
        const q = query(
          collection(db, 'users', uid, 'books', book.id, 'chunks'),
          where('ownerId', '==', uid),
          where('bookId', '==', book.id),
          limit(500)
        );
        qSnap = await getDocs(q);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, cColPath);
      }

      const docs = qSnap.docs
        .map(d => d.data())
        .filter(d => d.fileHash === fm.fileHash)
        .sort((a, b) => a.idx - b.idx);

      if (docs.length < fm.chunkCount) {
        setStatus('idle', 'En attente de fichier…');
        return false;
      }

      const parts = docs.map(d => d.bin.toUint8Array());
      const totalPacked = parts.reduce((acc, u) => acc + u.byteLength, 0);
      const merged = new Uint8Array(totalPacked);
      let off = 0;
      for (const u of parts) {
        merged.set(u, off);
        off += u.byteLength;
      }

      const rawU8 = fm.compressed ? await gunzipBytes(merged) : merged;
      let storedVal;
      if (book.kind === 'dynamic') {
        const jsonStr = new TextDecoder().decode(rawU8);
        storedVal = JSON.parse(jsonStr);
        hydrateDynClues(book, storedVal);
      } else {
        storedVal = new Blob([rawU8], { type: fm.mime || 'application/pdf' });
      }
      await H.dbPut('files', storedVal, book.id);
      await setLocalFileHash(book.id, fm.fileHash);
      await H.dbPut('books', JSON.parse(JSON.stringify(book)));
      setStatus('idle', 'Synchronisé ✓');
      return true;
    } catch (err) {
      console.error(err);
      setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur de téléchargement' : 'Hors ligne');
      return false;
    } finally {
      activeTransfers.delete(book.id);
    }
  })();

  activeTransfers.set(book.id, p);
  return p;
}

async function deleteBook(bookId) {
  if (!authReady || !currentUser || !currentUser.emailVerified) return;
  const uid = currentUser.uid;
  const bPath = `users/${uid}/books/${bookId}`;
  const cColPath = `${bPath}/chunks`;
  try {
    setStatus('syncing', 'Suppression…');
    try {
      const q = query(
        collection(db, 'users', uid, 'books', bookId, 'chunks'),
        where('ownerId', '==', uid),
        where('bookId', '==', bookId),
        limit(500)
      );
      const qSnap = await getDocs(q);
      for (const d of qSnap.docs) {
        await deleteDoc(d.ref);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, cColPath);
    }
    try {
      await deleteDoc(doc(db, 'users', uid, 'books', bookId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, bPath);
    }
    const known = await getKnownSet(uid);
    known.delete(bookId);
    await saveKnownSet(uid, known);
    lastPushedHashes.delete(bookId);
    setStatus('idle', 'Synchronisé ✓');
  } catch (err) {
    console.error(err);
    setStatus(navigator.onLine ? 'error' : 'offline', 'Erreur de suppression');
  }
}

async function syncSettings(pushOnly = false) {
  if (!authReady || !currentUser || !currentUser.emailVerified) return;
  const uid = currentUser.uid;
  const H = window.__APP_HELPERS;
  const uPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const localSettings = H.getSettings();
  const localMs = Number(await H.dbGet('kv', 'settingsUpdatedMs')) || 0;
  const cleanSet = cleanPlain({
    autosave: !!localSettings.autosave,
    backupDays: Number(localSettings.backupDays || 7),
    exportMode: String(localSettings.exportMode || 'download'),
    sort: cleanPlain(localSettings.sort || {}),
    filter: String(localSettings.filter || 'all'),
    eraseMode: String(localSettings.eraseMode || 'el'),
    eraseR: Number(localSettings.eraseR || 16),
    shape: String(localSettings.shape || 'cross'),
    custom: localSettings.custom ? cleanPlain(localSettings.custom) : null,
    hlOp: Number(localSettings.hlOp ?? 0.5),
    sens: Number(localSettings.sens ?? 1),
    scroll: String(localSettings.scroll || 'v'),
    thick: Number(localSettings.thick ?? 0.012),
    brushW: Number(localSettings.brushW ?? 0.006),
    hide: cleanPlain(localSettings.hide || {}),
    remind: localSettings.remind !== false,
    ui: cleanPlain(localSettings.ui || {}),
    welcome: cleanPlain(localSettings.welcome || {})
  });

  try {
    let snap = null;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, uPath);
    }
    if (!snap || !snap.exists()) {
      const payload = {
        ownerId: uid,
        settings: cleanSet,
        settingsUpdatedMs: localMs || Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      try {
        await setDoc(ref, payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, uPath);
      }
      lastSettingsPushHash = JSON.stringify(cleanSet);
      return;
    }

    const rData = snap.data();
    const remoteMs = Number(rData.settingsUpdatedMs || 0);
    if (!pushOnly && remoteMs > localMs + 500 && rData.settings) {
      await H.applyRemoteSettings(rData.settings, remoteMs);
      lastSettingsPushHash = JSON.stringify(rData.settings);
    } else if (localMs > remoteMs + 500 || pushOnly) {
      const sig = JSON.stringify(cleanSet);
      if (sig === lastSettingsPushHash) return;
      try {
        await updateDoc(ref, {
          settings: cleanSet,
          settingsUpdatedMs: localMs || Date.now(),
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, uPath);
      }
      lastSettingsPushHash = sig;
    }
  } catch (err) {
    console.error(err);
  }
}

function pushSettingsDebounced() {
  if (!authReady || !currentUser || !currentUser.emailVerified) return;
  clearTimeout(debounceSettingsTimer);
  debounceSettingsTimer = setTimeout(() => syncSettings(true), 1500);
}

async function applyRemoteBooksSnapshot(remoteDocs) {
  const uid = currentUser.uid;
  const H = window.__APP_HELPERS;
  const books = H.getBooks();
  const known = await getKnownSet(uid);
  const remoteMap = new Map();
  remoteDocs.forEach(d => remoteMap.set(d.id, d));

  let uiDirty = false;
  const toUpload = [];
  const toDownloadFiles = [];

  for (const rb of remoteDocs) {
    known.add(rb.id);
    const localIdx = books.findIndex(x => x.id === rb.id);
    const localBook = localIdx >= 0 ? books[localIdx] : null;
    const remoteMs = Number(rb.updatedMs || 0);
    const localMs = localBook ? Number(localBook.updatedMs || localBook.updatedAt || 0) : -1;

    if (!localBook) {
      const merged = {
        ...rb,
        notes: Array.isArray(rb.notes) ? rb.notes : [],
        disabled: Array.isArray(rb.disabled) ? rb.disabled : [],
        clues: Array.isArray(rb.clues) ? rb.clues : [],
        ann: Array.isArray(rb.ann) ? rb.ann : [],
        attempts: Array.isArray(rb.attempts) ? rb.attempts : [],
        updatedAt: remoteMs || Date.now()
      };
      delete merged.ownerId;
      delete merged.createdAt;
      delete merged.fileMeta;
      books.push(merged);
      await H.dbPut('books', JSON.parse(JSON.stringify(merged)));
      toDownloadFiles.push({ book: merged, rb });
      uiDirty = true;
    } else {
      if (remoteMs > localMs + 800) {
        const curOpen = H.getCur();
        const isCurrent = curOpen && curOpen.id === rb.id;
        Object.assign(localBook, {
          title: rb.title,
          lastOpened: Math.max(localBook.lastOpened || 0, rb.lastOpened || 0),
          updatedMs: remoteMs,
          updatedAt: remoteMs,
          status: rb.status,
          culprit: rb.culprit || '',
          culpritId: rb.culpritId || '',
          officialUrl: rb.officialUrl || '',
          numPages: rb.numPages,
          cover: rb.cover || localBook.cover || '',
          clues: rb.clues || [],
          clueIdx: rb.clueIdx ?? 0,
          cluePage: rb.cluePage ?? null,
          clueRect: rb.clueRect ?? null,
          notes: rb.notes || [],
          disabled: rb.disabled || [],
          linkDone: !!rb.linkDone,
          suspectTotal: rb.suspectTotal ?? null,
          suspectSchema: rb.suspectSchema || localBook.suspectSchema,
          suspectSetupDone: !!rb.suspectSetupDone,
          draftAttempt: rb.draftAttempt ?? null,
          ann: rb.ann || [],
          crossSize: rb.crossSize ?? null,
          crossTh: rb.crossTh ?? null,
          cardGrid: rb.cardGrid ?? null,
          cardAsked: !!rb.cardAsked,
          pos: rb.pos ?? null,
          attempts: rb.attempts || [],
          hideHl: !!rb.hideHl,
          orderMatters: rb.orderMatters ?? null
        });
        if (localBook.kind === 'dynamic') {
          const dyn = await H.dbGet('files', localBook.id);
          if (dyn) hydrateDynClues(localBook, typeof dyn === 'string' ? JSON.parse(dyn) : dyn);
        }
        await H.dbPut('books', JSON.parse(JSON.stringify(localBook)));
        if (isCurrent) H.onCurrentBookUpdated();
        uiDirty = true;
      } else if (localMs > remoteMs + 800) {
        toUpload.push(localBook);
      }

      const localFile = await H.dbGet('files', rb.id);
      const localHash = await getLocalFileHash(rb.id);
      if (!localFile || (rb.fileMeta && rb.fileMeta.fileHash && localHash && localHash !== rb.fileMeta.fileHash && remoteMs >= localMs)) {
        toDownloadFiles.push({ book: localBook, rb });
      }
    }
  }

  for (let i = books.length - 1; i >= 0; i--) {
    const lb = books[i];
    if (remoteMap.has(lb.id)) continue;
    if (known.has(lb.id)) {
      known.delete(lb.id);
      const curOpen = H.getCur();
      if (!curOpen || curOpen.id !== lb.id) {
        books.splice(i, 1);
        await H.dbDel('books', lb.id);
        await H.dbDel('files', lb.id);
        uiDirty = true;
      }
    } else {
      toUpload.push(lb);
    }
  }

  await saveKnownSet(uid, known);
  if (uiDirty) H.refreshUI();

  for (const b of toUpload) {
    await pushBookAndFile(b, false);
  }
  for (const { book, rb } of toDownloadFiles) {
    const ok = await downloadBookFile(book, rb);
    if (ok) H.refreshUI();
  }
}

async function syncAll(withToast = false) {
  if (!authReady || !currentUser || !currentUser.emailVerified || syncing) return;
  const H = await waitForAppHelpers();
  if (!H) return;
  syncing = true;
  const uid = currentUser.uid;
  const colPath = `users/${uid}/books`;
  setStatus('syncing', 'Synchronisation…');
  try {
    await syncSettings(false);
    let qSnap;
    try {
      const q = query(
        collection(db, 'users', uid, 'books'),
        where('ownerId', '==', uid),
        limit(100)
      );
      qSnap = await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
    const remoteDocs = qSnap.docs.map(d => d.data());
    await applyRemoteBooksSnapshot(remoteDocs);
    setStatus('idle', 'Synchronisé ✓');
    if (withToast && window.__APP_HELPERS?.toast) {
      window.__APP_HELPERS.toast(`Synchro cloud OK (${remoteDocs.length} enquête${remoteDocs.length > 1 ? 's' : ''}) ✓`, 2400);
    }
  } catch (err) {
    console.error(err);
    setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Erreur de synchro' : 'Hors ligne');
  } finally {
    syncing = false;
  }
}

function attachLiveListener() {
  stopListeners();
  if (!authReady || !currentUser || !currentUser.emailVerified) return;
  const uid = currentUser.uid;
  const colPath = `users/${uid}/books`;
  const q = query(
    collection(db, 'users', uid, 'books'),
    where('ownerId', '==', uid),
    limit(100)
  );
  let first = true;
  unsubBooks = onSnapshot(q, async snap => {
    if (first) { first = false; return; }
    if (syncing) return;
    const remoteDocs = snap.docs.map(d => d.data());
    await applyRemoteBooksSnapshot(remoteDocs);
  }, err => {
    handleFirestoreError(err, OperationType.LIST, colPath);
  });
}

async function signIn() {
  await initFirebase();
  try {
    setStatus('syncing', 'Connexion…');
    await signInWithPopup(auth, provider);
    return true;
  } catch (err) {
    console.error(err);
    setStatus('off', '');
    if (err && err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      window.__APP_HELPERS?.toast('Connexion annulée ou bloquée par le navigateur');
    }
    return false;
  }
}

async function signOutCloud() {
  if (!auth) return;
  stopListeners();
  await signOut(auth);
  lastPushedHashes.clear();
  setStatus('off', '');
}

function getState() {
  return {
    ready: authReady,
    signedIn: !!(currentUser && currentUser.emailVerified),
    email: currentUser ? currentUser.email : '',
    name: currentUser ? (currentUser.displayName || currentUser.email || '') : '',
    status: syncStatus,
    label: syncLabel,
    lastError
  };
}

function subscribe(fn) {
  listeners.add(fn);
  try { fn(getState()); } catch (_) { }
  return () => listeners.delete(fn);
}

window.FB_SYNC = {
  init: initFirebase,
  signIn,
  signOut: signOutCloud,
  syncNow: () => syncAll(true),
  pushBookAndFile,
  pushBookDebounced,
  pushSettingsDebounced,
  downloadBookFile,
  deleteBook,
  getState,
  subscribe
};

waitForAppHelpers().then(H => { H?.updateCloudBtn?.(); });

initFirebase().catch(err => {
  console.error('Firebase init failed:', err);
  setStatus('offline', 'Cloud indisponible');
});
