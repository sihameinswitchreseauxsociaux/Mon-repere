'use strict';
/* =====================================================================
   Enquêtes – carnet d'indices. 100 % local : aucune requête réseau.
   Données : IndexedDB du navigateur (PDF + progression).
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
}
function put(e, ...kids) {
  for (const c of kids.flat()) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
}
const IC = {
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  toTop: '<path d="M5 4h14M12 20V8M7 13l5-5 5 5"/>', toBot: '<path d="M5 20h14M12 4v12M7 11l5 5 5-5"/>',
  left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
  hl: '<path d="M14.5 4.5l5 5-8.5 8.5H6v-5z"/><path d="M4 21h16"/>',
  cross: '<path d="M5 5l14 14M19 5L5 19"/>',
  brush: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
  erase: '<path d="M3 17l8-10 8 8-4 4H7z"/><path d="M12 19h8"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  check: '<path d="M5 12l5 5 9-10"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  half: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 010 16z" fill="currentColor"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l12 10M8 16L20 6"/>',
  merge: '<path d="M12 4v10M7 9l5-5 5 5M5 20h14"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  spin: '<path d="M12 3a9 9 0 019 9"/>',
  pencil: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
  cloud: '<path d="M18 10h-1.26A8 8 0 109 20h9a5 5 0 000-10z"/>',
  scan: '<path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M7 12h10"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/>'
};
const ic = (n, s) => { const e = h('span', { html: `<svg class="i" viewBox="0 0 24 24"${s ? ` style="width:${s}px;height:${s}px"` : ''}>${IC[n]}</svg>` }); e.style.display = 'contents'; return e; };
IC.grip = '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3.5"/>';
IC.pgoff = '<path d="M6 3h9l4 4v14H6z"/><path d="M3 3l18 18"/>';
IC.note = '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>';
IC.help = '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 014.8.8c0 1.7-2.3 2-2.3 3.7M12 17h.01"/>';
const PALETTE_INNER = ['#f2ff1a', '#3dff2e', '#14f1ff', '#2f7bff', '#b22cff', '#ff269e', '#ff243b', '#ff7a00'];
const PALETTE_OUTER = ['#f8db4b', '#c8f05a', '#7ee08f', '#3dbb78', '#62e5d2', '#3aaecb', '#7cc6ff', '#5f8fff', '#b89dff', '#f368ff', '#ff9ad5', '#f5547c', '#ff6e63', '#dd7a4e', '#c4916a', '#ffae5c'];
const PALETTE = ['#ff243b', '#2f7bff', '#3dff2e', '#ff7a00', '#b22cff', '#14f1ff', '#f2ff1a', '#ff269e', '#c4916a', '#3dbb78', '#f8db4b', '#5f8fff', '#f5547c', '#62e5d2', '#ffae5c', '#b89dff', '#c8f05a', '#dd7a4e', '#7cc6ff', '#f368ff', '#7ee08f', '#ff6e63', '#3aaecb', '#ff9ad5'];
const CARD_FIELDS_DEF = ['media', 'nom', 'atelier', 'poste', 'anciennete', 'code', 'extras', 'badges'];
const CARD_FIELD_LABELS = { media: 'Photo / Portrait', nom: 'Prénom', atelier: 'Atelier / Groupe', poste: 'Poste', anciennete: 'Ancienneté', code: 'Code', extras: 'Autres infos', badges: 'Badges / Icônes' };
const DEF = { autosave: true, autoDriveSync: true, keepOriginalImages: false, backupDays: 7, exportMode: 'download', sort: { k: 'import', dir: 'asc' }, filter: 'all', eraseMode: 'el', eraseR: 16, shape: 'cross', custom: null, hlOp: 0.5, sens: 1, scroll: 'v', thick: 0.012, brushW: 0.006, solverModel: 'auto', hide: { hl: false, col: false, cross: false, brush: false, erase: false, undo: false, save: false, page: false, notes: false, pgoff: false }, seenVer: '', showPend: true, hidePend: [], remind: true, wizAsked: false, ui: { order: ['clue', 'vp', 'tools', 'nav'], scale: 1, cmh: 112, ctlLeft: false, sideRight: false, compact: false, dynCols: 0, dynColsHz: 0, cardOrder: [...CARD_FIELDS_DEF], cardAlign: 'center' }, themeStage: { mode: 'default', color: '#3b2718', img: '' }, themePage: { mode: 'default', color: '#ead5a9', img: '', lightText: false }, welcome: { name: 'enquêteur', sub: 'Sauras-tu trouver qui est le coupable ?' } };

const S = { db: null, books: [], cur: null, doc: null, dyn: null, settings: null, tool: null, undo: [], redo: [], sel: null, optsOpen: false, lastCol: PALETTE[0], zen: false, clueCollapsed: false, pageStrip: false };
const EQ_SCAN_QUEUE = [];
let EQ_SCAN_HANDLER = null;
window.addEventListener('message', ev => {
  if (ev.source !== window || !ev.data) return;
  if (ev.data.type === 'ENQUETE_SCAN_IMPORT' && ev.data.payload) {
    if (ev.data.importId) {
      window.postMessage({ type: 'ENQUETE_SCAN_IMPORT_ACK', importId: ev.data.importId }, '*');
    }
    if (EQ_SCAN_HANDLER) EQ_SCAN_HANDLER(ev.data.payload);
    else EQ_SCAN_QUEUE.push(ev.data.payload);
  }
});

/* ---------------------------------------------------------------- toasts & modales */
let toastT;
function toast(msg, ms = 2200, act = null) {
  let t = $('#toast'); if (!t) { t = h('div', { id: 'toast' }); document.body.append(t); }
  t.innerHTML = ''; t.append(document.createTextNode(msg));
  if (act && act.label && act.fn) t.append(h('button', { class: 'tact', onclick: () => { t.style.display = 'none'; clearTimeout(toastT); act.fn(); } }, act.label));
  t.style.display = 'flex'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', ms);
}
function openModal(title, body, btns, opts = {}) {
  const ov = h('div', { class: 'modal' + (opts.full ? ' full' : '') });
  const api = { el: ov, close: v => { ov.remove(); api.res && api.res(v); opts.onclose && opts.onclose(); } }; ov._api = api; ov._noclose = !!opts.noclose;
  api.promise = new Promise(r => api.res = r);
  ov.append(h('div', { class: 'box' },
    h('div', { class: 'mh' }, h('b', {}, title), opts.noclose ? h('span') : h('button', { onclick: () => api.close(null), 'aria-label': 'Fermer' }, ic('close'))),
    h('div', { class: 'mb' }, body),
    btns && btns.length ? h('div', { class: 'mf' }, btns.map(b => h('button', { class: 'btn ' + (b.cls || ''), onclick: async () => { if (b.fn) { const r = await b.fn(api); if (r === false) return; } api.close(b.value); } }, b.label))) : null));
  if (!opts.full) ov.addEventListener('pointerdown', e => { if (e.target === ov) api.close(null); });
  document.body.append(ov);
  return api;
}
const ask = (title, text, btns) => openModal(title, h('div', {}, text), btns).promise;
const confirmBox = (title, text, yes = 'Confirmer', cls = 'pri') => ask(title, text, [{ label: 'Annuler', value: false }, { label: yes, value: true, cls }]);

/* ---------------------------------------------------------------- IndexedDB */
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('mon-repere-db', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('books', { keyPath: 'id' }); d.createObjectStore('files'); d.createObjectStore('kv'); d.createObjectStore('pending'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = S.db.transaction(store, mode); let out;
    const rq = fn(t.objectStore(store)); if (rq) rq.onsuccess = () => out = rq.result;
    t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error);
  });
}
const CHUNK_SIZE = 20000000;
async function dbGet(s, k) {
  const res = await tx(s, 'readonly', st => st.get(k));
  if (s === 'files' && res && res.__chunked === true) {
    try {
      const count = res.count || 0;
      const parts = [];
      for (let i = 0; i < count; i++) {
        const part = await tx(s, 'readonly', st => st.get(k + '__ch_' + i));
        if (part !== undefined) parts.push(part);
      }
      const fullJson = parts.join('');
      try { return JSON.parse(fullJson); } catch (_) { return fullJson; }
    } catch (e) {
      console.error('Failed to reassemble chunks:', e);
      return res;
    }
  }
  return res;
}
async function dbPut(s, v, k) {
  if (s === 'files' && k !== undefined) {
    try {
      const json = typeof v === 'string' ? v : JSON.stringify(v);
      if (json && json.length > 25000000) {
        const chunks = [];
        for (let i = 0; i < json.length; i += CHUNK_SIZE) {
          chunks.push(json.slice(i, i + CHUNK_SIZE));
        }
        await new Promise((res, rej) => {
          const t = S.db.transaction(s, 'readwrite');
          const st = t.objectStore(s);
          st.put({ __chunked: true, count: chunks.length }, k);
          chunks.forEach((chunk, idx) => {
            st.put(chunk, k + '__ch_' + idx);
          });
          t.oncomplete = () => res(true);
          t.onerror = t.onabort = () => rej(t.error);
        });
        return;
      }
    } catch (e) {
      console.warn('Chunking put failed, falling back:', e);
    }
  }
  return tx(s, 'readwrite', st => k === undefined ? st.put(v) : st.put(v, k));
}
const dbDel = (s, k) => tx(s, 'readwrite', st => st.delete(k));
const dbAll = s => tx(s, 'readonly', st => st.getAll());
const dbAllKeys = s => tx(s, 'readonly', st => st.getAllKeys());

async function loadSettings() {
  const s = await dbGet('kv', 'settings');
  S.settings = Object.assign(structuredClone(DEF), s || {});
  S.settings.hide = Object.assign({}, DEF.hide, (s && s.hide) || {});
  S.settings.themeStage = Object.assign({}, DEF.themeStage, (s && s.themeStage) || {});
  S.settings.themePage = Object.assign({}, DEF.themePage, (s && s.themePage) || {});
  applyHide();
}
const saveSettings = () => {
  const now = Date.now();
  return Promise.all([
    dbPut('kv', JSON.parse(JSON.stringify(S.settings)), 'settings'),
    dbPut('kv', now, 'settingsUpdatedMs')
  ]).then(() => {
    window.FB_SYNC && window.FB_SYNC.pushSettingsDebounced();
  }).catch(console.error);
};
const HIDE_ITEMS = [['hl', 'Surligner', ''], ['col', 'Couleur', 'Bouton de changement de couleur'], ['cross', 'Barrer', ''], ['brush', 'Pinceau', ''], ['erase', 'Gomme', ''], ['undo', 'Annuler', ''],
  ['save', 'Enregistrer', 'Icône d’enregistrement (le mode automatique continue de fonctionner)'], ['page', 'Page', 'Flèches et numéro de page (on peut toujours faire défiler)'],
  ['notes', 'Notes', 'Bouton notes et affichage des notes sous l’indice'], ['pgoff', 'Masquer des pages', 'Désactivé : toutes les pages s’affichent']];
const HIDE_KEYS = ['hl', 'col', 'cross', 'brush', 'erase', 'undo', 'save', 'page', 'notes', 'pgoff'];
const UI_KEYS = ['clue', 'vp', 'tools', 'nav'];
function normUI() {
  const u = Object.assign({}, DEF.ui, S.settings.ui || {});
  if (!Array.isArray(u.order) || u.order.length !== 4 || UI_KEYS.some(k => !u.order.includes(k))) u.order = [...DEF.ui.order];
  const rawCo = Array.isArray(u.cardOrder) ? u.cardOrder.filter(k => CARD_FIELDS_DEF.includes(k)) : [];
  const co = [...new Set(rawCo)];
  for (const k of CARD_FIELDS_DEF) if (!co.includes(k)) co.push(k);
  u.cardOrder = co;
  u.cardAlign = ['left', 'right', 'justify'].includes(u.cardAlign) ? u.cardAlign : 'center';
  u.scale = clamp(+u.scale || 1, 0.8, 1.6); u.cmh = clamp(+u.cmh || 112, 70, 320); u.dynCols = clamp(parseInt(u.dynCols) || 0, 0, 6); u.dynColsHz = clamp(parseInt(u.dynColsHz) || 0, 0, 6); S.settings.ui = u; return u;
}
function applyCustomThemes() {
  const st = S.settings || DEF, root = document.documentElement.style;
  const ts = Object.assign({}, DEF.themeStage, st.themeStage || {});
  const tp = Object.assign({}, DEF.themePage, st.themePage || {});
  st.themeStage = ts; st.themePage = tp;
  if (ts.mode === 'image' && ts.img) {
    root.setProperty('--dyn-wood-bg', `url("${ts.img.replace(/"/g, '\\"')}") center / cover no-repeat`);
    root.setProperty('--dyn-wood-bd', 'rgba(255,255,255,.18)');
  } else if (ts.mode === 'color' && ts.color) {
    root.setProperty('--dyn-wood-bg', ts.color);
    root.setProperty('--dyn-wood-bd', lum(ts.color) > 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.16)');
  } else {
    root.removeProperty('--dyn-wood-bg');
    root.removeProperty('--dyn-wood-bd');
  }
  if (tp.mode === 'image' && tp.img) {
    root.setProperty('--dyn-parch-bg', `url("${tp.img.replace(/"/g, '\\"')}") center / cover no-repeat`);
    root.setProperty('--dyn-parch-bd', 'rgba(255,255,255,.22)');
    root.setProperty('--dyn-parch-ink', tp.lightText ? '#f5efe6' : '#1c140b');
  } else if (tp.mode === 'color' && tp.color) {
    root.setProperty('--dyn-parch-bg', tp.color);
    const dk = lum(tp.color) < 0.44;
    root.setProperty('--dyn-parch-bd', dk ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.22)');
    root.setProperty('--dyn-parch-ink', dk ? '#f5efe6' : '#1c140b');
  } else {
    root.removeProperty('--dyn-parch-bg');
    root.removeProperty('--dyn-parch-bd');
    root.removeProperty('--dyn-parch-ink');
  }
}
function applyUI() {
  applyCustomThemes();
  const u = normUI(), root = document.documentElement.style; document.body.classList.toggle('compact', !!u.compact);
  root.setProperty('--ctxs', u.scale); root.setProperty('--cmh', u.cmh + 'px');
  const r = document.querySelector('#reader'); if (!r || !r.querySelector('#bar')) return;
  const map = { clue: '#cluebar', vp: '#vp', tools: '#bar .row.a', nav: '#bar .row.b' }, def = u.order.join() === UI_KEYS.join();
  r.classList.toggle('ui-custom', !def);
  ['#cluebar', '#vp', '#opts', '#pgstrip', '#bar .row.a', '#bar .row.b'].forEach(s => { const e = r.querySelector(s); if (e) e.style.order = ''; });
  if (!def) { u.order.forEach((k, i) => { const e = r.querySelector(map[k]); if (e) e.style.order = (i + 1) * 10; }); const o = r.querySelector('#opts'); if (o) o.style.order = (u.order.indexOf('tools') + 1) * 10 + 1; const ps = r.querySelector('#pgstrip'); if (ps) ps.style.order = (u.order.indexOf('nav') + 1) * 10 - 1; }
  const cb = r.querySelector('#cluebar'); if (cb) { cb.classList.toggle('ctl-left', !!u.ctlLeft); cb.classList.toggle('side-right', !!u.sideRight); }
  if (S.dyn && typeof V !== 'undefined' && V.applyDynCols) V.applyDynCols();
}
function syncBarMerge() {
  const bar = document.querySelector('#bar'); if (!bar) return;
  const hd = S.uiEdit ? {} : (S.settings && S.settings.hide) || {};
  /* si la rangée du bas se vide (page masquée), Menu et Enregistrer montent sur la rangée des outils quand il y a la place */
  const ra = bar.querySelector('.row.a'), rb = bar.querySelector('.row.b'), mb = document.querySelector('#mbtn'), sv = document.querySelector('#sv');
  const nT = ['hl', 'col', 'cross', 'brush', 'erase', 'undo'].filter(k => !hd[k]).length;
  const scEl = document.querySelector('#scnav');
  const hasSc = !!(scEl && !scEl.classList.contains('hidden'));
  const merge = !!hd.page && !hasSc && nT > 0 && nT + (hd.save ? 0 : 1) + 1 <= 6;
  const navl = rb ? rb.querySelector('#navl') : null, navr = rb ? rb.querySelector('#navr') : null;
  if (mb && sv && ra && rb) { if (merge) ra.append(sv, mb); else { (navl || rb).prepend(sv); (navr || rb).append(mb); } mb.classList.toggle('tb', merge); rb.style.display = merge ? 'none' : ''; }
}
function applyHide() {
  applyUI();
  const hd = S.uiEdit ? {} : S.settings.hide, cl = document.body.classList;
  for (const k of HIDE_KEYS) cl.toggle('h-' + k, !!hd[k]);
  cl.toggle('h-tools', ['hl', 'col', 'cross', 'brush', 'erase', 'undo'].every(k => hd[k]));
  cl.toggle('h-side', !!hd.notes && !!hd.pgoff);
  syncBarMerge();
  if (S.cur) {
    if (S.tool && hd[S.tool]) { S.tool = null; S.optsOpen = false; S.sel = null; V.redrawAll(); updateToolUI(); }
    V.refreshHidden(); pagesUI();
  }
  if (S.uiEdit) markEdit();
}

/* ---------------------------------------------------------------- sauvegarde */
const SV = { state: 'saved', timer: null };
function setSave(st) {
  SV.state = st; const e = $('#sv'); if (!e) return;
  e.className = st; const lab = { saved: 'Enregistré', saving: 'Enregistrement…', error: 'Échec – toucher', dirty: 'Non enregistré' }[st];
  const icon = { saved: 'check', saving: 'spin', error: 'warn', dirty: 'more' }[st];
  e.innerHTML = ''; const w = h('span', { html: `<svg class="i ${st === 'saving' ? 'spin' : ''}" viewBox="0 0 24 24">${IC[icon]}</svg>` }); w.style.display = 'contents';
  e.append(w, h('span', {}, lab));
}
function changed(silent) {
  if (!S.cur) return;
  if (S.settings.autosave) { if (!silent) setSave('saving'); clearTimeout(SV.timer); SV.timer = setTimeout(() => doSave(silent), silent ? 1200 : 300); }
  else setSave('dirty');
}
async function doSave(silent) {
  clearTimeout(SV.timer); if (!S.cur) return true;
  if (!silent) setSave('saving');
  try {
    const now = Date.now();
    S.cur.updatedAt = now;
    S.cur.updatedMs = now;
    await dbPut('books', JSON.parse(JSON.stringify(S.cur)));
    if (SV.state !== 'dirty' || !silent) setSave('saved');
    window.FB_SYNC && window.FB_SYNC.pushBookDebounced(S.cur);
    return true;
  }
  catch (e) { console.error(e); setSave('error'); return false; }
}
async function manualSave() { const ok = await doSave(); toast(ok ? 'Progression enregistrée ✓' : 'Échec de l’enregistrement – réessayez ou exportez une sauvegarde'); }
function flushNow(forcePos = false) {
  if (!S.cur) return;
  if (V && V.savePos) V.savePos();
  if (S.settings && S.settings.autosave && (forcePos || SV.state === 'saving' || SV.timer)) doSave(true);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(true); });
addEventListener('pagehide', () => flushNow(true));
addEventListener('beforeunload', () => flushNow(true));

/* ---------------------------------------------------------------- utilitaires PDF */
async function hashBuf(buf) {
  if (crypto.subtle) { const d = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''); }
  let a = 5381, v = new Uint8Array(buf); for (let i = 0; i < v.length; i += 7) a = ((a << 5) + a + v[i]) | 0; return 'h' + (a >>> 0).toString(16) + v.length;
}
async function renderThumb(doc, n, width) {
  const pg = await doc.getPage(n); const b = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: width / b.width });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c;
}
const cleanTitle = n => n.replace(/\.(pdf|json|html?)$/i, '').replace(/^(enquete_|verification_)/i, '').replace(/[_]+/g, ' ').trim() || 'Enquête';

/* ---------------------------------------------------------------- accueil */
function statusIcon(st) { return h('div', { class: 'st ' + st }, ic(st === 'done' ? 'check' : st === 'doing' ? 'half' : 'circle')); }
const STORD = { new: 0, doing: 1, done: 2 };
const monthYear = ts => { if (!ts) return ''; try { return new Date(ts).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
function suspectProgress(b) {
  if (b && b.isScenes) {
    const tot = +(b.suspectTotal) || 100;
    const st = b.sceneState || {};
    const elim = st.eliminated ? Object.keys(st.eliminated).length : 0;
    const marksObj = st.marks && typeof st.marks === 'object' ? st.marks : {};
    let markedSpots = 0;
    Object.values(marksObj).forEach(arr => { if (Array.isArray(arr)) markedSpots += arr.length; });
    const dynList = (S.cur === b && S.dyn && Array.isArray(S.dyn.scenes)) ? S.dyn.scenes : null;
    const spotTot = dynList
      ? dynList.reduce((acc, sc) => acc + ((sc && Array.isArray(sc.spots) && sc.spots.length) ? sc.spots.length : ((sc && Array.isArray(sc.suspect_nums)) ? sc.suspect_nums.length : 0)), 0)
      : (+(b.sceneSpotTotal) || 0);
    if (dynList && spotTot > 0 && b.sceneSpotTotal !== spotTot) b.sceneSpotTotal = spotTot;
    const done = b.status === 'done' || (tot > 1 && elim >= tot - 1);
    const pct = done ? 100 : (spotTot > 0 ? Math.min(99, Math.round((markedSpots / spotTot) * 100)) : Math.min(100, Math.round((elim / tot) * 100)));
    return { tot, crossed: elim, rem: Math.max(0, tot - elim), markedSpots, spotTot, pct };
  }
  const tot = +(b && b.suspectTotal) || 0;
  if (!tot) return null;
  if (b && b.kind === 'dynamic') {
    const marked = new Set((b.ann || []).filter(a => a.sid != null && (a.t === 'x' || a.t === 'h')).map(a => String(a.sid))).size;
    const pct = b.status === 'done' ? 100 : Math.min(100, Math.round((marked / tot) * 100));
    return { tot, crossed: marked, rem: Math.max(0, tot - marked), pct };
  }
  const xs = (b.ann || []).filter(a => a.t === 'x');
  const crossed = xs.length;
  const pct = b.status === 'done' ? 100 : Math.min(100, Math.round((crossed / tot) * 100));
  return { tot, crossed, rem: Math.max(0, tot - crossed), pct };
}
function sortedBooks() {
  const { k, dir } = S.settings.sort || DEF.sort; const m = dir === 'desc' ? -1 : 1;
  const cmp = { name: (a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true, sensitivity: 'base' }), import: (a, b) => (a.addedAt || 0) - (b.addedAt || 0), state: (a, b) => (STORD[a.status] ?? 0) - (STORD[b.status] ?? 0) || (a.addedAt || 0) - (b.addedAt || 0) }[k] || (() => 0);
  const f = S.settings.filter || 'all';
  return S.books.filter(b => f === 'all' || b.status === f).sort((a, b) => m * cmp(a, b));
}
const welcomeName = () => ((S.settings.welcome && S.settings.welcome.name) || '').trim() || DEF.welcome.name;
function cloudState() {
  return window.FB_SYNC ? window.FB_SYNC.getState() : { ready: false, signedIn: false, busy: false, email: '', name: '', status: 'off', label: '', progress: null, lastExportAt: 0, lastImportAt: 0 };
}
function renderGlobalSyncProgress(st) {
  const active = !!(st.busy || st.activeTransfer || st.status === 'syncing');
  if (!active) return null;
  const pct = (typeof st.progress === 'number' && Number.isFinite(st.progress)) ? Math.max(0, Math.min(100, Math.round(st.progress))) : null;
  return h('div', { style: 'margin-top:6px' },
    h('div', { style: 'display:flex;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--accent);font-weight:700;margin-bottom:3px' },
      h('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, st.label || 'Transfert en cours…'),
      h('span', { style: 'flex:none' }, pct != null ? `${pct} %` : '…')),
    h('div', { class: 'sync-prog', style: 'margin-top:0;height:6px;border-radius:3px' },
      h('i', { style: `width:${pct != null ? pct : 12}%` })));
}
function fmtCloudDate(ms) {
  if (!ms) return '';
  try { return new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; }
}
function googleDriveBtn(label, onclick) {
  return h('button', { class: 'gsi-material-button', type: 'button', onclick },
    h('span', { class: 'gsi-material-button-icon', html: '<svg viewBox="0 0 48 48" width="18" height="18" style="display:block"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>' }),
    h('span', { class: 'gsi-material-button-contents' }, label));
}
function formatSyncBadgeInfo(st) {
  if (!st || st.status === 'off' || st.status === 'idle') return null;
  if (st.status === 'synced') return { cls: 'ok', txt: 'à jour' };
  if (st.status === 'uploading') return { cls: 'up', txt: `envoi ${st.progress || 0} %` };
  if (st.status === 'downloading') return { cls: 'dl', txt: `téléch. ${st.progress || 0} %` };
  if (st.status === 'paused') return { cls: 'wait', txt: 'en pause' };
  if (st.status === 'pending') return { cls: 'wait', txt: 'en attente' };
  if (st.status === 'offline') return { cls: 'off', txt: 'hors-ligne' };
  if (st.status === 'error') return { cls: 'err', txt: 'erreur' };
  return null;
}
function applyBookSyncBadgeEl(el, st) {
  if (!el) return;
  const info = formatSyncBadgeInfo(st);
  if (!info) { el.style.display = 'none'; el.className = 'sync-badge'; el.textContent = ''; return; }
  el.style.display = 'inline-flex';
  el.className = 'sync-badge ' + info.cls;
  el.textContent = info.txt;
}
function applyCloudBtnUi(btn) {
  if (!btn) return;
  const st = cloudState();
  const active = !!(st.busy || st.activeTransfer || st.status === 'syncing');
  btn.className = st.signedIn
    ? (active ? 'syncing' : (st.status === 'error' || st.status === 'offline' ? 'err' : (st.needsDriveAuth ? '' : (st.autoSyncPaused ? 'syncing' : 'on'))))
    : '';
  btn.innerHTML = '';
  const txt = st.signedIn
    ? (active ? (st.label || 'Synchro…')
      : (st.status === 'offline' ? 'Hors-ligne'
        : (st.needsDriveAuth ? 'Connecter Drive'
          : (st.status === 'error' ? (st.label || 'Erreur Drive')
            : (st.autoSyncPaused ? 'Synchro en pause'
              : (st.pendingCount ? `${st.pendingCount} en attente` : 'Drive connecté'))))))
    : 'Synchro Drive';
  btn.append(ic('cloud', 15), h('span', {}, txt));
}
async function doCloudExport() {
  if (!window.FB_SYNC) return false;
  return await window.FB_SYNC.exportToCloud();
}
async function doCloudImport() {
  if (!window.FB_SYNC) return false;
  return await window.FB_SYNC.importFromCloud();
}
async function doDriveConnect() {
  if (!window.FB_SYNC || !window.FB_SYNC.connectDrive) return false;
  return await window.FB_SYNC.connectDrive();
}
async function doDriveDisconnect() {
  if (!window.FB_SYNC || !window.FB_SYNC.disconnectDrive) return false;
  if (!await confirmBox('Déconnecter Google Drive ?', 'L’accès automatique sera révoqué sur tous vos appareils. Vous pourrez le reconnecter en un clic. Vos fichiers restent dans votre Drive.', 'Déconnecter', 'bad')) return false;
  return await window.FB_SYNC.disconnectDrive();
}
async function doCloudSignOut() {
  if (!window.FB_SYNC) return false;
  if (!await confirmBox('Se déconnecter ?', 'Vos enquêtes déjà présentes restent sur cet appareil.', 'Se déconnecter', 'bad')) return false;
  return await window.FB_SYNC.signOut();
}
function renderCloudReport(report) {
  if (!report || !Array.isArray(report.items) || !report.items.length) return null;
  const title = report.op === 'import'
    ? `Vérification : ${report.okCount}/${report.total} enquête${report.total > 1 ? 's' : ''}`
    : `Synchronisation : ${report.okCount}/${report.total} enquête${report.total > 1 ? 's' : ''}`;
  return h('div', { style: 'margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);font-size:12px' },
    h('div', { style: 'font-weight:700;margin-bottom:4px;color:' + (report.skippedCount ? '#ffb3b6' : '#9be7b8') }, title),
    ...report.items.map(it =>
      h('div', { style: 'display:flex;justify-content:space-between;gap:8px;padding:2px 0;color:' + (it.status === 'skipped' ? '#ffb3b6' : 'var(--mut)') },
        h('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, it.title),
        h('span', { style: 'flex:none;opacity:.9' }, it.detail))));
}
function renderCloudBookList() {
  if (!window.FB_SYNC || !S.books.length) return null;
  const rows = [];
  for (const b of S.books) {
    const st = window.FB_SYNC.getBookStatus(b.id);
    const info = formatSyncBadgeInfo(st) || { cls: 'off', txt: 'en attente' };
    const showBar = st.status === 'uploading' || st.status === 'downloading';
    rows.push(
      h('div', { class: 'sync-row' },
        h('div', { class: 'sync-row-top' },
          h('span', { class: 'sync-row-name' }, b.title || b.id),
          h('span', { class: 'sync-badge ' + info.cls }, info.txt)),
        showBar ? h('div', { class: 'sync-prog' }, h('i', { style: `width:${st.progress || 0}%` })) : null,
        st.error ? h('div', { class: 'sync-row-err' }, st.error) : null,
        (st.canCancel || st.canRetry) ? h('div', { class: 'sync-row-acts' },
          st.canCancel ? h('button', { class: 'btn sm bad', onclick: () => window.FB_SYNC.cancelTransfer(b.id) }, 'Annuler') : null,
          st.canRetry ? h('button', { class: 'btn sm pri', onclick: () => window.FB_SYNC.retryTransfer(b.id) }, 'Réessayer') : null) : null)
    );
  }
  return h('div', { class: 'sync-list' }, ...rows);
}
function openCloudSyncModal() {
  const body = h('div', {});
  let unsub = null;
  function draw() {
    body.innerHTML = '';
    const st = cloudState();
    if (!st.signedIn) {
      put(body,
        h('p', { style: 'margin:0 0 10px' }, 'Connectez votre compte Google pour synchroniser vos enquêtes en quasi temps réel via votre Google Drive, sans reconnexion à chaque ouverture.'),
        h('div', { class: 'note', style: 'font-size:13px' }, 'Les fichiers lourds (PDF, images compressées) sont enregistrés dans votre dossier « Enquêtes – Sauvegarde » sur Google Drive et mis en cache sur cet appareil. Firestore ne conserve que les métadonnées légères.'),
        h('div', { style: 'margin-top:12px' },
          googleDriveBtn('Se connecter avec Google', async () => {
            if (!window.FB_SYNC) return toast('Module Cloud en cours de chargement…');
            await window.FB_SYNC.signIn();
            draw();
          })));
    } else {
      const metaParts = [];
      if (st.lastExportAt) metaParts.push('Dernier envoi : ' + fmtCloudDate(st.lastExportAt));
      if (st.lastImportAt) metaParts.push('Dernière réception : ' + fmtCloudDate(st.lastImportAt));
      const active = !!(st.busy || st.activeTransfer || st.status === 'syncing');
      const statusTxt = st.status === 'offline'
        ? 'Hors-ligne — les modifications partiront dès le retour du réseau'
        : (active ? (st.label || 'Transfert en cours…')
          : (st.needsDriveAuth ? 'Autorisation Google Drive requise (une seule fois pour ce compte)'
            : (st.status === 'error' ? (st.label || 'Erreur Drive')
              : (st.autoSyncPaused ? 'Synchronisation automatique suspendue — mode manuel uniquement'
                : 'Google Drive connecté · synchro temps réel active'))));
      put(body,
        h('div', { class: 'cloud-box' },
          h('div', { class: 'cb-email' }, st.email || st.name),
          h('div', { class: 'cb-st' }, statusTxt),
          renderGlobalSyncProgress(st),
          st.status === 'error' && st.lastError ? h('div', { class: 'cb-st', style: 'margin-top:4px;color:#ffb3b6;word-break:break-word' }, st.lastError) : null,
          st.needsDriveAuth ? h('div', { class: 'note', style: 'margin-top:8px;font-size:12.5px' },
            'Cliquez une seule fois ci-dessous pour autoriser l’accès au dossier « Enquêtes – Sauvegarde ». L’accès se renouvellera ensuite automatiquement sans reconnexion.',
            h('div', { style: 'margin-top:8px' },
              googleDriveBtn(st.hasToken ? 'Reconnecter Drive' : 'Connecter Drive', async () => {
                await doDriveConnect();
                draw();
              }))) : null,
          metaParts.length ? h('div', { class: 'cb-st', style: 'margin-top:4px;opacity:.85' }, metaParts.join(' · ')) : null,
          st.pendingCount ? h('div', { class: 'cb-st', style: 'margin-top:4px;color:var(--accent)' }, `${st.pendingCount} enquête(s) en attente d’envoi.`) : null,
          h('div', { class: 'line', style: 'padding:8px 0 4px;margin-top:6px;border-top:1px solid rgba(255,255,255,.08);border-bottom:0' },
            h('div', { style: 'font-size:12.5px' }, 'Synchronisation automatique', h('small', { style: 'display:block' }, st.autoSyncPaused ? 'Suspendue : aucun envoi ni récupération sans clic manuel' : 'Activée : envoie et récupère automatiquement en arrière-plan')),
            h('label', { class: 'sw2' },
              h('input', { type: 'checkbox', checked: !st.autoSyncPaused, onchange: e => { window.FB_SYNC && window.FB_SYNC.setAutoSyncPaused(!e.target.checked); draw(); } }),
              h('i'))),
          h('div', { class: 'line', style: 'padding:8px 0 4px;border-bottom:0' },
            h('div', { style: 'font-size:12.5px' }, 'Conserver les images originales', h('small', { style: 'display:block' }, 'Désactivé : redimensionne à 1600 px max (WebP/JPEG q=0,8) avant l’envoi')),
            h('label', { class: 'sw2' },
              h('input', { type: 'checkbox', checked: !!S.settings.keepOriginalImages, onchange: e => { S.settings.keepOriginalImages = e.target.checked; saveSettings(); toast(e.target.checked ? 'Images originales conservées' : 'Compression auto activée (recommandé)'); } }),
              h('i'))),
          h('div', { class: 'cb-acts' },
            active ? h('button', { class: 'btn sm bad', onclick: () => { window.FB_SYNC && window.FB_SYNC.cancelAll(); draw(); } }, 'Interrompre') : null,
            h('button', { class: 'btn sm pri', disabled: active || !!st.needsDriveAuth, onclick: () => doCloudImport().then(draw) }, 'Récupérer du cloud'),
            h('button', { class: 'btn sm', disabled: active || !!st.needsDriveAuth, onclick: () => doCloudExport().then(draw) }, 'Envoyer vers le cloud'),
            !st.needsDriveAuth ? h('button', { class: 'btn sm', disabled: active, onclick: async () => { await doDriveDisconnect(); draw(); } }, 'Déconnecter Drive') : null,
            h('button', { class: 'btn sm bad', disabled: active, onclick: async () => { if (await doCloudSignOut()) { draw(); renderHome(); } } }, 'Se déconnecter')),
          renderCloudBookList(),
          renderCloudReport(st.lastReport)),
        h('div', { class: 'hint' }, '« Récupérer du cloud » ajoute uniquement les enquêtes manquantes et les versions plus récentes, sans jamais écraser vos modifications locales plus récentes.'));
    }
  }
  draw();
  if (window.FB_SYNC) unsub = window.FB_SYNC.subscribe(() => draw());
  openModal('Synchro Google Drive', body, [{ label: 'Fermer', cls: 'pri', value: 1 }], { onclose: () => { unsub && unsub(); } });
}
const EXT_VER = '1.0.32';
function hasScannerExt() {
  return document.documentElement.dataset.enqueteScanner === '1';
}
function scannerExtVer() {
  return document.documentElement.dataset.enqueteScannerVer || '';
}
function isScannerOutdated() {
  if (!hasScannerExt()) return false;
  const v = scannerExtVer();
  return !v || v !== EXT_VER;
}
async function downloadScannerZip() {
  try {
    toast('Préparation du fichier ZIP…', 3000);
    const r = await fetch('./api/extension.zip', { cache: 'no-store' });
    if (r.status === 404) {
      toast('Le téléchargement direct du .zip n’est pas disponible sur l’hébergement statique GitHub Pages.', 4800);
      return;
    }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = `scanner-enquetes-extension-v${EXT_VER}.zip`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 2000);
  } catch (err) {
    console.error(err);
    toast('Téléchargement impossible depuis cette adresse', 4000);
  }
}
function openInstallScannerModal() {
  const instVer = scannerExtVer();
  const isUpdate = hasScannerExt();
  const body = h('div', {},
    isUpdate
      ? h('div', { class: isScannerOutdated() ? 'warn' : 'note', style: 'margin:0 0 10px' },
          instVer
            ? `Version détectée dans Chrome : v${instVer}${instVer !== EXT_VER ? ` (nouvelle version disponible : v${EXT_VER})` : ' (à jour ✓)'}.`
            : `Une ancienne version est installée dans Chrome (nouvelle version disponible : v${EXT_VER}).`,
          h('br'),
          h('small', {}, 'Dans chrome://extensions, le bouton « Recharger » ne relit que votre dossier local : téléchargez d’abord le nouveau .zip ci-dessous.'))
      : h('p', { style: 'margin:0 0 10px' }, 'Pour scanner directement une enquête depuis leclubdesenqueteurs.com (sans terminal ni Python), installez la mini-extension Chrome :'),
    h('div', { class: 'cloud-box', style: 'font-size:13px;line-height:1.5' },
      h('div', {}, h('b', {}, '1. '), `Téléchargez et décompressez le fichier ZIP (v${EXT_VER}) ci-dessous`, isUpdate ? ' en remplaçant les fichiers de votre ancien dossier (ou dans un nouveau dossier).' : '.'),
      h('div', {}, h('b', {}, '2. '), 'Ouvrez ', h('code', {}, 'chrome://extensions'), ' dans Chrome et vérifiez que le ', h('b', {}, 'Mode développeur'), ' (en haut à droite) est activé.'),
      h('div', {}, h('b', {}, '3. '), isUpdate ? 'Cliquez sur 🔄 Recharger sur « Scanner Enquêtes » (ou chargez le nouveau dossier décompressé).' : 'Cliquez sur « Charger l’extension non empaquetée » et choisissez le dossier décompressé.'),
      h('div', {}, h('b', {}, '4. '), 'Actualisez cette page : « Scanner une enquête » utilisera la nouvelle version !')),
    h('div', { style: 'display:flex;flex-direction:column;gap:8px;margin-top:10px' },
      h('button', { class: 'btn pri', style: 'width:100%', onclick: downloadScannerZip }, `Télécharger l’extension Chrome v${EXT_VER} (.zip)`),
      h('a', { class: 'btn', href: 'https://leclubdesenqueteurs.com/n', target: '_blank', rel: 'noopener noreferrer', style: 'display:flex;align-items:center;justify-content:center;text-decoration:none' }, 'Ouvrir leclubdesenqueteurs.com ↗')));
  openModal('Scanner Chrome', body, [{ label: 'Fermer', value: 0 }]);
}
function openAddChoiceModal() {
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
  const extOk = hasScannerExt();
  const outdated = isScannerOutdated();
  let modal = null;
  const body = h('div', { class: 'add-choices' },
    h('button', {
      class: 'add-ch',
      onclick: () => { modal && modal.close(0); $('#file').click(); }
    },
      h('div', { class: 'add-ch-ic' }, ic('upload', 24)),
      h('div', { class: 'add-ch-tx' },
        h('b', {}, 'Importer une enquête'),
        h('small', {}, 'Ouvrir un fichier PDF, JSON ou HTML déjà prêt (avec ou sans images)'))),
    h('button', {
      class: 'add-ch scan',
      onclick: () => {
        modal && modal.close(0);
        if (hasScannerExt()) {
          window.postMessage({ type: 'ENQUETE_SCANNER_OPEN_SITE' }, '*');
          toast('Ouverture de leclubdesenqueteurs.com…', 3000);
        } else {
          openInstallScannerModal();
        }
      }
    },
      h('div', { class: 'add-ch-ic' }, ic('scan', 24)),
      h('div', { class: 'add-ch-tx' },
        h('b', {}, 'Scanner une enquête',
          extOk ? h('span', { class: 'add-ch-badge' + (outdated ? ' warn' : '') }, outdated ? `Mise à jour v${EXT_VER}` : `Prêt v${EXT_VER} ✓`) : null),
        h('small', {}, extOk
          ? 'Ouvrir leclubdesenqueteurs.com et extraire l’enquête directement'
          : 'Installer l’extension Chrome gratuite (zéro terminal, zéro Python)'))),
    extOk ? h('button', {
      class: 'btn' + (outdated ? ' pri' : ''),
      style: 'width:100%;margin-top:2px',
      onclick: () => { modal && modal.close(0); openInstallScannerModal(); }
    }, outdated ? `Télécharger la nouvelle extension v${EXT_VER} (.zip)` : `Télécharger / mettre à jour l’extension v${EXT_VER} (.zip)`) : null);
  modal = openModal('Ajouter une enquête', body, [{ label: 'Annuler', value: 0 }]);
}
let homeHdrRO = null;
function renderHome() {
  if (homeHdrRO) { homeHdrRO.disconnect(); homeHdrRO = null; }
  const home = $('#home'); home.innerHTML = '';
  const last = [...S.books].sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))[0];
  const so = S.settings.sort || DEF.sort;
  const flt = S.settings.filter || 'all';
  const chip = (k, label) => h('button', { class: 'chip' + (so.k === k ? ' on' : ''), onclick: () => { S.settings.sort = { k, dir: so.k === k ? (so.dir === 'asc' ? 'desc' : 'asc') : 'asc' }; saveSettings(); renderHome(); } }, label, so.k === k ? h('span', { class: 'arr' }, so.dir === 'asc' ? ' ↑' : ' ↓') : null);
  const fchip = (k, label) => {
    const cnt = k === 'all' ? S.books.length : S.books.filter(b => b.status === k).length;
    return h('button', { class: 'chip' + (flt === k ? ' on' : ''), onclick: () => { S.settings.filter = k; saveSettings(); renderHome(); } }, label + (cnt ? ` (${cnt})` : ''));
  };
  const list = sortedBooks();
  const grid = h('div', { class: 'grid' },
    flt === 'all' ? h('div', { class: 'tile add', onclick: openAddChoiceModal },
      h('div', { class: 'add-in' }, h('div', { class: 'plus' }, '+'), h('span', {}, 'Ouvrir un nouveau dossier'))) : null,
    list.map(b => {
      const sp = suspectProgress(b);
      const subTxt = b.status === 'done' && b.culprit
        ? ('Coupable : ' + b.culprit + (b.culpritId ? ' · ' + b.culpritId : ''))
        : sp
          ? (`${{ new: 'Pas commencée', doing: 'En cours', done: 'Terminée' }[b.status]} · ${sp.pct}%`)
          : ({ new: 'Pas commencée', doing: 'En cours', done: 'Terminée' }[b.status]);
      const bSt = window.FB_SYNC ? window.FB_SYNC.getBookStatus(b.id) : null;
      const syncBadge = h('div', { class: 'sync-badge', 'data-sync-id': String(b.id), style: 'display:none' });
      applyBookSyncBadgeEl(syncBadge, bSt);
      return h('div', { class: 'tile', onclick: () => openBook(b.id) },
        b.cover ? h('img', { src: b.cover, alt: '' }) : null,
        b.addedAt ? h('div', { class: 'dt' }, monthYear(b.addedAt)) : null,
        syncBadge,
        h('div', { class: 'more', onclick: e => { e.stopPropagation(); bookMenu(b); } }, ic('more', 18)),
        h('div', { class: 'cap' }, h('div', { class: 't' }, h('b', {}, b.title), h('small', {}, subTxt)), statusIcon(b.status)),
        sp ? h('div', { class: 'pbar' + (b.status === 'done' ? ' done' : '') }, h('i', { style: `width:${sp.pct}%` })) : null);
    }),
    flt === 'all' ? pendTiles() : null,
    !S.books.length ? h('div', { class: 'empty' }, 'Aucun dossier pour l’instant. Touchez « + » pour ouvrir le PDF d’une enquête.')
      : !list.length ? h('div', { class: 'empty' }, 'Aucune enquête dans ce filtre. ', h('button', { class: 'btn sm', style: 'margin-left:6px', onclick: () => { S.settings.filter = 'all'; saveSettings(); renderHome(); } }, 'Tout afficher')) : null);
  const cbtn = h('button', { id: 'cloudbtn', onclick: openCloudSyncModal });
  applyCloudBtnUi(cbtn);
  const hdr = h('div', { class: 'home-hdr', id: 'homehdr' },
    h('div', { class: 'top' },
      h('div', { class: 'top-txt' }, h('h1', {}, S.firstRun ? `Bienvenue ${welcomeName()} 🔎` : `Bon retour ${welcomeName()} 🕵️`), (S.settings.welcome.sub || '').trim() ? h('p', { class: 'sub' }, S.settings.welcome.sub.trim()) : null),
      cbtn),
    ...homeBanners(),
    S.books.length > 1 ? h('div', { class: 'sortbar' }, h('span', {}, 'Trier :'), chip('name', 'Nom'), chip('import', 'Import'), chip('state', 'État')) : null,
    S.books.length > 0 ? h('div', { class: 'filterbar' }, fchip('all', 'Toutes'), fchip('new', 'À faire'), fchip('doing', 'En cours'), fchip('done', 'Terminées')) : null);

  home.append(
    hdr,
    grid,
    h('div', { class: 'bbar' },
      h('button', { class: 'nb on' }, ic('home'), h('span', {}, 'Accueil')),
      h('button', { class: 'nb', onclick: () => last ? openBook(last.id) : toast('Aucune enquête à reprendre') }, ic('play'), h('span', {}, last ? 'Reprendre : ' + last.title : 'Reprendre')),
      h('button', { class: 'nb', onclick: openSettings }, ic('gear'), h('span', {}, 'Paramètres'))));

  let hdrH = 0, hdrOffset = 0, floating = false;
  const applyHdr = (anim = false) => {
    hdr.classList.toggle('is-anim', !!anim);
    hdr.style.transform = `translateY(${-hdrOffset.toFixed(1)}px)`;
    const hidden = hdrH > 0 && hdrOffset >= hdrH - 0.5;
    hdr.classList.toggle('is-hidden', hidden);
    hdr.classList.toggle('is-floating', floating && !hidden && hdrOffset < hdrH - 0.5 && grid.scrollTop > 14);
  };
  const syncHdrPad = () => {
    if (!hdr.isConnected) return;
    const hPx = hdr.offsetHeight || 0;
    if (hPx > 0) {
      hdrH = hPx;
      grid.style.paddingTop = (hPx + 8) + 'px';
      hdrOffset = clamp(hdrOffset, 0, hdrH);
      applyHdr(false);
    }
  };
  requestAnimationFrame(syncHdrPad);
  if (typeof ResizeObserver === 'function') { homeHdrRO = new ResizeObserver(syncHdrPad); homeHdrRO.observe(hdr); }

  let lastSt = 0, lastT = performance.now(), upBurst = 0, lastUpAt = 0;
  let touchYPrev = null, touchTPrev = 0, touchVy = 0;
  const revealFloating = () => {
    hdrOffset = 0;
    floating = true;
    applyHdr(true);
  };
  grid.addEventListener('touchstart', e => {
    if (e.touches && e.touches[0]) { touchYPrev = e.touches[0].clientY; touchTPrev = performance.now(); touchVy = 0; }
  }, { passive: true });
  grid.addEventListener('touchmove', e => {
    if (!e.touches || !e.touches[0] || touchYPrev == null) return;
    const y = e.touches[0].clientY, now = performance.now(), dt = Math.max(8, now - touchTPrev);
    const instVy = (y - touchYPrev) / dt;
    touchVy = instVy * 0.7 + touchVy * 0.3;
    touchYPrev = y; touchTPrev = now;
    if (hdrOffset >= hdrH - 1 && grid.scrollTop > hdrH && touchVy > 0.72) {
      revealFloating();
    }
  }, { passive: true });
  grid.addEventListener('touchend', () => { touchYPrev = null; touchVy = 0; }, { passive: true });
  grid.addEventListener('scroll', () => {
    const st = Math.max(0, grid.scrollTop), now = performance.now(), dt = Math.max(8, now - lastT);
    const dy = st - lastSt;
    if (hdrH <= 0) hdrH = hdr.offsetHeight || 0;
    if (st <= 1 || grid.scrollHeight <= grid.clientHeight + 24) {
      hdrOffset = 0;
      floating = false;
      upBurst = 0;
      applyHdr(false);
    } else if (dy > 0) {
      // Scrolling down (content moving up): header moves up 1:1 with the investigation tiles
      upBurst = 0;
      hdrOffset = clamp(hdrOffset + dy, 0, hdrH);
      if (hdrOffset >= hdrH - 0.5) floating = false;
      applyHdr(false);
    } else if (dy < 0) {
      // Scrolling back up (content moving down)
      if (st <= hdrH) {
        // Near the top of the list: stay strictly locked to the top investigations
        upBurst = 0;
        if (hdrOffset > st || floating) {
          hdrOffset = Math.min(hdrOffset, st);
        }
        floating = false;
        applyHdr(false);
      } else if (floating || (hdrOffset > 0 && hdrOffset < hdrH - 0.5)) {
        // Partially visible or already floating: glide back smoothly in sync with the scroll
        hdrOffset = clamp(hdrOffset + dy, 0, hdrH);
        if (hdrOffset <= 0.5) floating = true;
        applyHdr(false);
      } else {
        // Fully hidden deep in the list: reveal smoothly only on a sharp downward flick
        upBurst = (now - lastUpAt < 180) ? (upBurst + (-dy)) : (-dy);
        lastUpAt = now;
        const speed = (-dy) / dt;
        if (speed > 0.72 || -dy >= 26 || upBurst >= 50 || touchVy > 0.68) {
          revealFloating();
        }
      }
    }
    lastSt = st; lastT = now;
  }, { passive: true });
}
async function cropCoverFile(file) {
  const raw = await readAsDataUrl(file);
  const im = await loadImgEl(raw);
  if (!im || !im.width || !im.height) return raw;
  const W = 420, H = 560;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const scale = Math.max(W / im.width, H / im.height);
  const dw = im.width * scale, dh = im.height * scale;
  ctx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
  return c.toDataURL('image/jpeg', 0.85);
}
async function openChangeCoverModal(b) {
  const prevBox = h('div', { style: 'display:flex;justify-content:center;margin:4px 0 12px' });
  const drawPrev = () => {
    prevBox.innerHTML = '';
    if (b.cover) prevBox.append(h('img', { src: b.cover, alt: b.title, style: 'width:150px;aspect-ratio:3/4;object-fit:cover;border-radius:12px;border:2px solid var(--line);box-shadow:0 4px 16px rgba(0,0,0,.45)' }));
    else prevBox.append(h('div', { style: 'width:150px;aspect-ratio:3/4;border-radius:12px;border:2px dashed var(--line);display:flex;align-items:center;justify-content:center;color:var(--mut);font-size:13px' }, 'Aucune miniature'));
  };
  drawPrev();
  const saveCover = async dataUrl => {
    b.cover = dataUrl || '';
    b.updatedAt = b.updatedMs = Date.now();
    await dbPut('books', JSON.parse(JSON.stringify(b)));
    window.FB_SYNC && window.FB_SYNC.pushBookDebounced(b);
    drawPrev();
    renderHome();
    toast('Miniature mise à jour ✓');
  };
  const body = h('div', {},
    prevBox,
    h('div', { class: 'aid-btns', style: 'flex-direction:column' },
      h('button', {
        class: 'btn pri',
        onclick: () => {
          const inp = h('input', {
            type: 'file', accept: 'image/*', style: 'display:none',
            onchange: async () => {
              const f = inp.files && inp.files[0]; inp.remove();
              if (!f) return;
              try {
                toast('Préparation de la miniature…', 2000);
                await saveCover(await cropCoverFile(f));
              } catch (e) { console.error(e); toast('Impossible de charger cette image'); }
            }
          });
          document.body.append(inp); inp.click();
        }
      }, ic('img', 16), ' Choisir une image sur cet appareil'),
      b.kind === 'dynamic'
        ? h('button', {
          class: 'btn',
          onclick: async () => {
            const stored = await dbGet('files', b.id);
            const dyn = typeof stored === 'string' ? JSON.parse(stored) : stored;
            if (!dyn) return toast('Données introuvables');
            await saveCover(await makeDynCover(b.title, dyn));
          }
        }, 'Remettre la miniature automatique')
        : h('button', {
          class: 'btn',
          onclick: async () => {
            const stored = await dbGet('files', b.id);
            if (!stored) return toast('PDF introuvable sur cet appareil');
            const doc = await pdfjsLib.getDocument({ data: await stored.arrayBuffer() }).promise;
            const cov = (await renderThumb(doc, 1, 420)).toDataURL('image/jpeg', 0.8);
            try { doc.destroy(); } catch (_) { }
            await saveCover(cov);
          }
        }, 'Utiliser la page 1 du PDF')));
  openModal('Changer la miniature', body, [{ label: 'Fermer', cls: 'pri', value: 1 }]);
}
function escExportHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function buildBookExportHtml(b, dyn) {
  const esc = escExportHtml;
  const meta = (dyn && dyn.meta) || {};
  const titre = b.title || meta.titre || 'Enquête';
  const suspects = (dyn && Array.isArray(dyn.suspects)) ? dyn.suspects : [];
  const rawIndices = (dyn && Array.isArray(dyn.indices)) ? dyn.indices : [];
  const bookClues = Array.isArray(b.clues) ? b.clues : [];
  const assets = (dyn && dyn.assets) || {};
  const resolveSrc = ref => {
    if (!ref) return '';
    return dyn ? (dynAssetUrl(dyn, ref) || '') : (/^data:|^blob:|^https?:/i.test(ref) ? ref : '');
  };

  const renderCard = s => {
    const imgSrc = s.img ? resolveSrc(s.img) : '';
    const imgTag = imgSrc
      ? `<img class="photo" src="${esc(imgSrc)}">`
      : (meta.avec_images ? `<div class="no-img">Pas d'image</div>` : '');
    const sid = s.id != null ? String(s.id) : '';
    let body = sid ? `<div class="card-id">${esc(sid)}</div>` : '';
    if (s.nom != null && String(s.nom).trim()) body += `<div class="nom">${esc(s.nom)}</div>`;
    if (s.atelier != null && String(s.atelier).trim()) body += `<div class="atelier">${esc(s.atelier)}</div>`;
    if (s.poste != null && String(s.poste).trim()) body += `<div class="info">${esc(s.poste)}</div>`;
    if (s.anciennete != null && String(s.anciennete).trim() !== '') {
      const av = typeof s.anciennete === 'number' ? `Ancienneté : ${s.anciennete}` : String(s.anciennete);
      body += `<div class="info">${esc(av)}</div>`;
    }
    if (s.code != null && String(s.code).trim()) body += `<div class="code">Code : ${esc(s.code)}</div>`;
    const skip = new Set(['id', 'page_num', 'ordre_page', 'nouvelle_ligne', 'img', 'nom', 'atelier', 'poste', 'anciennete', 'code', 'badges', 'badgeGroups']);
    for (const [k, v] of Object.entries(s)) {
      if (skip.has(k) || v == null || v === '') continue;
      if (Array.isArray(v)) {
        const imgs = v.map(u => {
          const us = resolveSrc('images_badges/' + u) || resolveSrc(u);
          return us ? `<img src="${esc(us)}">` : '';
        }).join('');
        if (imgs) body += `<div class="badges">${imgs}</div>`;
      } else if (typeof v === 'string' && !/^photo$/i.test(k)) {
        body += `<div class="info">${esc(v)}</div>`;
      }
    }
    if (Array.isArray(s.badges) && s.badges.length) {
      const bImgs = s.badges.map(u => {
        const us = resolveSrc('images_badges/' + u) || resolveSrc(u);
        return us ? `<img src="${esc(us)}">` : '';
      }).join('');
      if (bImgs) body += `<div class="badges">${bImgs}</div>`;
    }
    return `<div class="card" id="${esc(sid)}">${imgTag}${body}</div>\n`;
  };

  let htmlSus = '';
  if (suspects.length) {
    const isSimple = s => !meta.avec_images && !s.img && s.atelier == null && s.poste == null && s.code == null && !s.badges;
    const sections = [];
    let curKey = null, buf = [];
    for (const s of suspects) {
      const k = s.page_num != null ? `Page ${s.page_num}` : '__one__';
      if (k !== curKey) {
        if (buf.length) sections.push([curKey === '__one__' ? null : curKey, buf]);
        curKey = k; buf = [];
      }
      buf.push(s);
    }
    if (buf.length) sections.push([curKey === '__one__' ? null : curKey, buf]);
    for (const [pLabel, liste] of sections) {
      const tp = pLabel ? `<h3>📄 ${esc(pLabel)} <small>(${liste.length})</small></h3>` : '';
      let content = '';
      if (liste.every(isSimple)) {
        const chips = liste.map((s, k) => {
          const br = (k > 0 && s.nouvelle_ligne) ? '<span class="br"></span>' : '';
          const sid = s.id != null ? String(s.id) : String(k + 1);
          const pos = s.ordre_page != null ? String(s.ordre_page) : String(k + 1);
          const txt = s.nom || Object.values(s).find(v => typeof v === 'string') || '';
          return `${br}<span class="chip" id="${esc(sid)}"><span class="pos">${esc(pos)}.</span>${esc(txt)}</span>`;
        }).join('');
        content = `${tp}<div class="chips">${chips}</div>`;
      } else {
        content = `${tp}<div class="grid">${liste.map(renderCard).join('')}</div>`;
      }
      htmlSus += pLabel ? `<div class="page-bloc">${content}</div>` : content;
    }
  }

  const renderIms = (lst, clsItem) => (lst || []).map(im => {
    const src = im.fichier ? resolveSrc(im.fichier) : (im.src ? resolveSrc(im.src) : '');
    return `<div class="${clsItem}${im.actif ? ' actif' : ''}">${src ? `<img src="${esc(src)}">` : ''}${esc(im.label || '')}</div>`;
  }).join('');

  const clueSourceCount = Math.max(rawIndices.length, bookClues.length);
  const htmlIndsList = [];
  for (let i = 0; i < clueSourceCount; i++) {
    const ind = rawIndices[i] || {};
    const bc = (ind.id != null ? bookClues.find(c => c && c.origId === ind.id) : null) || bookClues[i] || {};
    const cTitle = ind.titre || bc.title || `Indice ${i + 1}`;
    const cText = ind.texte || bc.text || '';
    const visRef = ind.visuel || bc.visuel || bc.img || '';
    const visUrl = visRef ? resolveSrc(visRef) : '';
    const visHtml = visUrl ? `<div class="visuel-complet"><img src="${esc(visUrl)}" alt="${esc(cTitle)}"></div>` : '';
    const imsArr = (Array.isArray(ind.images) && ind.images.length) ? ind.images : (Array.isArray(bc.items) ? bc.items : []);
    const ims = renderIms(imsArr, 'im');
    const imsBlock = (visHtml && ims)
      ? `<details class="detail-ims"><summary>Détail des ${imsArr.length} éléments</summary><div class="ims">${ims}</div></details>`
      : (ims ? `<div class="ims">${ims}</div>` : '');
    let cdpHtml = '';
    const cdp = ind.coup_de_pouce || bc.cdp || null;
    if (cdp) {
      const cvisRef = cdp.visuel || cdp.img || '';
      const cvisUrl = cvisRef ? resolveSrc(cvisRef) : '';
      const cvis = cvisUrl ? `<div class="visuel-complet"><img src="${esc(cvisUrl)}" alt="Coup de pouce"></div>` : '';
      const cims = renderIms(cdp.images, 'cdp-im');
      const cimsBlock = (cvis && cims)
        ? `<details class="detail-ims"><summary>Détail des ${(cdp.images || []).length} éléments</summary><div class="cdp-ims">${cims}</div></details>`
        : (cims ? `<div class="cdp-ims">${cims}</div>` : '');
      const cp = (cdp.texte || '').split('\n').filter(Boolean).map(l => `<p>${esc(l)}</p>`).join('');
      cdpHtml = `<div class="coup-de-pouce"><div class="cdp-titre">💡 Coup de pouce</div>${cp}${cvis}${cimsBlock}</div>`;
    }
    const paras = String(cText).split('\n').filter(Boolean).map(l => `<p>${esc(l)}</p>`).join('');
    const notesArr = Array.isArray(ind.notes) ? [...ind.notes] : [];
    if (bc.note && !notesArr.includes(bc.note)) notesArr.push(bc.note);
    const notes = notesArr.map(n => `<p class="note">${esc(n)}</p>`).join('');
    htmlIndsList.push(`<div class="indice"><h4>${esc(cTitle)}</h4>${paras}${notes}${visHtml}${imsBlock}${cdpHtml}</div>\n`);
  }

  const htmlCss = `*{box-sizing:border-box}body{font-family:system-ui,sans-serif;background:#1a1510;color:#f4ede0;margin:0;padding:24px}h1{color:#f5c542;margin-top:0}h2{border-bottom:2px solid #d49824;padding-bottom:6px;margin-top:34px;color:#ffd970}h3{margin:22px 0 10px;color:#e5c38a}h3 small{color:#a89b82;font-weight:normal}.page-bloc{margin-bottom:24px;padding:14px;background:#221a12;border-radius:12px;border:1px solid #3c2f21}.chips{display:flex;flex-wrap:wrap;gap:6px}.br{flex-basis:100%;height:0}.chip{background:#2d2217;border:1px solid #4d3b27;padding:5px 10px;border-radius:8px;font-size:14px}.chip .pos{color:#d49824;margin-right:4px;font-size:12px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:14px}.card{background:#e7d6b7;color:#2b1a0e;border:2px solid #b99c6b;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:4px}.card img.photo{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:6px;background:#fff}.card-id{font-size:11px;color:#7a6244}.nom{font-weight:bold;font-size:16px;overflow-wrap:anywhere;word-break:break-word}.atelier{background:#9e2327;color:#fff;padding:2px 6px;border-radius:4px;font-size:12px;font-weight:bold;align-self:flex-start;max-width:100%;overflow-wrap:anywhere;word-break:break-word}.info,.code{font-size:12.5px;overflow-wrap:anywhere;word-break:break-word}.badges{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.badges img{width:24px;height:24px;object-fit:contain}.indices{display:flex;flex-direction:column;gap:16px}.indice{background:#2a2016;border:1px solid #4a3927;border-radius:12px;padding:16px}.indice h4{margin:0 0 8px;color:#f5c542}.visuel-complet img{max-width:100%;border-radius:8px;margin-top:8px}.ims,.cdp-ims{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}.im,.cdp-im{background:#1c160f;padding:6px 10px;border-radius:8px;border:1px solid #3c2f21;display:flex;align-items:center;gap:6px;font-size:13px}.im.actif,.cdp-im.actif{border-color:#f5c542}.im img,.cdp-im img{width:34px;height:34px;object-fit:contain}.coup-de-pouce{margin-top:12px;padding:10px 12px;border:1px dashed #8c6d3b;border-radius:10px;background:#241b11}.coup-de-pouce .cdp-titre{font-size:.78em;font-weight:bold;color:#d49824;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}.note{font-style:italic;color:#dfd2b8}`;

  const scenes = (dyn && Array.isArray(dyn.scenes)) ? dyn.scenes : [];
  let htmlScenes = '';
  if (scenes.length) {
    htmlScenes = `<h2>🏞️ Décors (${scenes.length})</h2><div class="grid">` + scenes.map((sc, i) => {
      const sSrc = resolveSrc(sc.img || '');
      const sNom = sc.nom || `Décor ${i + 1}`;
      const numsAttr = Array.isArray(sc.suspect_nums) && sc.suspect_nums.length ? ` data-suspect-nums="${esc(sc.suspect_nums.join(','))}"` : '';
      return `<div class="card"${numsAttr}>${sSrc ? `<img class="photo" src="${esc(sSrc)}" style="aspect-ratio:auto;max-height:260px;object-fit:contain">` : ''}<div class="nom">${esc(sNom)}</div></div>`;
    }).join('') + `</div>`;
  }
  const eqMeta = JSON.stringify({
    titre,
    mode: isScenesDyn(dyn) ? 'scenes' : undefined,
    nb_attendu: meta.nb_attendu || suspects.length,
    nb_suspects: meta.nb_suspects || (isScenesDyn(dyn) ? (b.suspectTotal || 100) : undefined),
    nb_scenes: scenes.length || undefined,
    has_suspect_counts: isScenesDyn(dyn) && dyn.suspect_counts && Object.keys(dyn.suspect_counts).length > 0 ? true : undefined,
    avec_images: !!meta.avec_images,
    avec_pages: !!meta.avec_pages,
    retours_ligne: meta.retours_ligne !== undefined ? !!meta.retours_ligne : undefined,
    ordre_compte: meta.ordre_compte !== undefined ? !!meta.ordre_compte : undefined,
    reponse_champs: Array.isArray(meta.reponse_champs) ? meta.reponse_champs : (Array.isArray(b.answerFields) ? b.answerFields : undefined),
    url_reponse: b.officialUrl || meta.url_reponse || '',
    cover: b.cover || meta.cover || ''
  });

  const susSection = suspects.length ? `<h2>👥 Suspects (${suspects.length})</h2>${htmlSus}` : '';
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="eq-meta" content="${esc(eqMeta)}"><title>${esc(titre)}</title><style>${htmlCss}</style></head><body><h1>🕵️ ${esc(titre)}</h1>${htmlScenes}${susSection}<h2>💡 Indices (${htmlIndsList.length})</h2><div class="indices">${htmlIndsList.join('')}</div></body></html>`;
}
async function downloadBookExport(b, fmt) {
  try {
    toast(`Préparation du fichier .${fmt}…`, 2200);
    let dyn = null;
    if (b.kind === 'dynamic') {
      const stored = await dbGet('files', b.id);
      dyn = typeof stored === 'string' ? JSON.parse(stored) : stored;
      if (!dyn || typeof dyn !== 'object') return toast('Données de l’enquête introuvables sur cet appareil');
    }
    const slug = String(b.title || 'enquete').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'enquete';
    let blob, filename;
    if (fmt === 'html') {
      const htmlStr = buildBookExportHtml(b, dyn);
      blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8' });
      filename = `enquete_${slug}.html`;
    } else {
      const payload = dyn
        ? {
            ...dyn,
            meta: {
              ...(dyn.meta || {}),
              titre: b.title || (dyn.meta && dyn.meta.titre) || 'Enquête',
              url_reponse: b.officialUrl || (dyn.meta && dyn.meta.url_reponse) || ''
            }
          }
        : {
            meta: {
              titre: b.title || 'Enquête',
              kind: b.kind || 'pdf',
              url_reponse: b.officialUrl || '',
              exportedAt: new Date().toISOString()
            },
            clues: Array.isArray(b.clues) ? b.clues : [],
            notes: Array.isArray(b.notes) ? b.notes : [],
            attempts: Array.isArray(b.attempts) ? b.attempts : [],
            status: b.status || 'new',
            culprit: b.culprit || '',
            culpritId: b.culpritId || ''
          };
      blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      filename = `enquete_${slug}.json`;
    }
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    toast(`Téléchargement lancé : ${filename} ✓`, 2600);
  } catch (e) {
    console.error('Export error:', e);
    toast('Impossible d’exporter cette enquête');
  }
}
function bookMenu(b) {
  openModal(b.title, h('div', {}), [
    { label: 'Renommer', fn: async () => { const i = h('input', { type: 'text', value: b.title }); const r = await openModal('Renommer', i, [{ label: 'Annuler', value: false }, { label: 'OK', value: true, cls: 'pri' }]).promise; if (r && i.value.trim()) { b.title = i.value.trim(); b.updatedAt = b.updatedMs = Date.now(); await dbPut('books', JSON.parse(JSON.stringify(b))); window.FB_SYNC && window.FB_SYNC.pushBookDebounced(b); renderHome(); } } },
    { label: 'Changer la miniature', fn: () => { setTimeout(() => openChangeCoverModal(b), 40); } },
    { label: 'Télécharger (.html)', fn: () => { setTimeout(() => downloadBookExport(b, 'html'), 40); } },
    { label: 'Télécharger (.json)', fn: () => { setTimeout(() => downloadBookExport(b, 'json'), 40); } },
    { label: 'Recommencer', fn: async () => { if (await confirmBox('Recommencer ?', 'Surlignages, croix et avancement de cette enquête seront effacés (les indices détectés sont conservés).', 'Recommencer', 'bad')) { resetBook(b); b.updatedAt = b.updatedMs = Date.now(); await dbPut('books', JSON.parse(JSON.stringify(b))); window.FB_SYNC && window.FB_SYNC.pushBookDebounced(b); renderHome(); } } },
    { label: 'Supprimer', cls: 'bad', fn: async () => {
      const signedIn = window.FB_SYNC && cloudState().signedIn;
      if (!signedIn) {
        if (await confirmBox('Supprimer ?', 'Le dossier et la progression seront supprimés de cet appareil.', 'Supprimer', 'bad')) {
          await dbDel('books', b.id); await dbDel('files', b.id);
          S.books = S.books.filter(x => x.id !== b.id);
          renderHome();
        }
        return;
      }
      const choice = await openModal(
        'Supprimer cette enquête ?',
        h('p', { style: 'margin:0;line-height:1.45' },
          'Voulez-vous supprimer « ', h('b', {}, b.title), ' » uniquement sur cet appareil, ou partout (cet appareil, Google Drive et tous vos autres appareils) ?'),
        [
          { label: 'Annuler', value: 'cancel' },
          { label: 'Cet appareil', value: 'local' },
          { label: 'Supprimer partout', cls: 'bad', value: 'all' }
        ]
      ).promise;
      if (choice !== 'local' && choice !== 'all') return;
      await dbDel('books', b.id);
      await dbDel('files', b.id);
      S.books = S.books.filter(x => x.id !== b.id);
      renderHome();
      if (choice === 'all') {
        toast('Suppression dans le cloud…', 2500);
        const ok = await window.FB_SYNC.deleteBook(b.id);
        toast(ok ? 'Enquête supprimée partout ✓' : 'Supprimée localement (échec cloud — réessayez en ligne)', ok ? 3000 : 4500);
      } else {
        toast('Supprimée de cet appareil (toujours présente dans le cloud)', 3200);
      }
    } }]);
}
function normNotes(b) {
  if (typeof b.notes === 'string') b.notes = b.notes.trim() ? [{ id: uid(), text: b.notes }] : []; if (!Array.isArray(b.notes)) b.notes = [];
  b.pinNote = null; b.notes = b.notes.filter(n => n && typeof n.text === 'string'); if (!Array.isArray(b.disabled)) b.disabled = [];
}
function resetBook(b) {
  b.ann = []; b.clueIdx = 0; b.status = 'new'; b.culprit = ''; b.culpritId = ''; b.draftAttempt = null; b.pos = null; b.attempts = []; b.hideHl = false;
  if (b.isScenes) b.sceneState = { marks: {}, targets: {}, eliminated: {}, appearances: {} };
}

/* ---------------------------------------------------------------- enquêtes à décors / scènes */
function isScenesDyn(dyn) {
  return !!(dyn && ((dyn.meta && dyn.meta.mode === 'scenes') || dyn.mode === 'scenes' || (Array.isArray(dyn.scenes) && dyn.scenes.length > 0)));
}
function isScenesBook(b, dyn = S.dyn) {
  if (b && b.isScenes) return true;
  if (b && S.cur && b.id === S.cur.id && isScenesDyn(dyn)) return true;
  return !!(dyn && isScenesDyn(dyn) && (!b || b.kind === 'dynamic'));
}
function ensureSceneState(b) {
  if (!b) return { marks: {}, targets: {}, eliminated: {}, appearances: {} };
  if (!b.sceneState || typeof b.sceneState !== 'object') b.sceneState = { marks: {}, targets: {}, eliminated: {}, appearances: {} };
  const st = b.sceneState;
  if (!st.marks || typeof st.marks !== 'object') st.marks = {};
  if (!st.targets || typeof st.targets !== 'object') st.targets = {};
  if (!st.eliminated || typeof st.eliminated !== 'object') st.eliminated = {};
  if (!st.appearances || typeof st.appearances !== 'object') st.appearances = {};
  return st;
}
function sceneTotalSuspects(b, dyn = S.dyn) {
  const n = +(b && b.suspectTotal) || +(dyn && dyn.meta && (dyn.meta.nb_suspects || dyn.meta.nb_attendu)) || 100;
  return clamp(Math.round(n) || 100, 1, 999);
}
function sceneList(dyn = S.dyn) {
  return (dyn && Array.isArray(dyn.scenes)) ? dyn.scenes : [];
}
function sceneNameAt(dyn, idx) {
  const sc = sceneList(dyn)[idx];
  return (sc && sc.nom && String(sc.nom).trim()) || `Décor ${idx + 1}`;
}
function sceneClueColor(b, clueId, fallback) {
  if (b && Array.isArray(b.clues) && clueId) {
    const c = b.clues.find(x => x && x.id === clueId);
    if (c && c.color) return c.color;
  }
  return fallback || (curClue() && curClue().color) || S.lastCol || PALETTE[0];
}
function sceneClueTitle(b, clueId) {
  if (!b || !Array.isArray(b.clues) || !clueId) return '';
  const idx = b.clues.findIndex(x => x && x.id === clueId);
  if (idx < 0) return '';
  const c = b.clues[idx];
  return `Indice ${idx + 1}` + (c.text ? ` : ${c.text.slice(0, 70)}${c.text.length > 70 ? '…' : ''}` : '');
}
function sceneFoundScenes(b, num) {
  const st = ensureSceneState(b);
  const k = String(num);
  const out = [];
  for (const [si, arr] of Object.entries(st.marks)) {
    if (!Array.isArray(arr)) continue;
    const hit = arr.find(m => m && String(m.num) === k);
    if (hit) out.push({ sceneIdx: Number(si), ...hit });
  }
  return out.sort((a, c) => a.sceneIdx - c.sceneIdx);
}
function sceneAutoNeed(dyn, num) {
  if (!dyn) return 0;
  const k = String(num);
  if (dyn.suspect_counts && +dyn.suspect_counts[k] >= 1) return Math.round(+dyn.suspect_counts[k]);
  if (dyn.suspect_scenes && Array.isArray(dyn.suspect_scenes[k]) && dyn.suspect_scenes[k].length) return dyn.suspect_scenes[k].length;
  const scs = sceneList(dyn);
  if (!scs.length) return 0;
  let c = 0;
  const n = Number(num);
  for (const sc of scs) {
    if (sc && Array.isArray(sc.suspect_nums) && sc.suspect_nums.some(x => Number(x) === n)) c++;
  }
  return c;
}
function sceneHasAutoCount(dyn, num) {
  return sceneAutoNeed(dyn, num) >= 1;
}
function sceneTargetNeeded(b, dyn, num) {
  const st = ensureSceneState(b);
  const ov = +st.appearances[String(num)];
  if (ov >= 1) return Math.round(ov);
  const auto = sceneAutoNeed(dyn, num);
  if (auto >= 1) return auto;
  return Math.max(1, sceneList(dyn).length || (b && b.numPages) || 1);
}
function sceneTargetClueIds(b, num) {
  const st = ensureSceneState(b);
  const k = String(num);
  const out = [];
  const push = id => { if (id && !out.includes(id)) out.push(id); };
  const tgt = st.targets[k];
  const elim = st.eliminated[k];
  if (tgt && Array.isArray(tgt.clueIds)) tgt.clueIds.forEach(push);
  if (tgt && tgt.clueId) push(tgt.clueId);
  if (elim && Array.isArray(elim.clueIds)) elim.clueIds.forEach(push);
  if (elim && elim.clueId) push(elim.clueId);
  // Keep ordering consistent with b.clues (if present)
  if (b && Array.isArray(b.clues) && out.length > 1) {
    out.sort((a, c) => {
      const ia = b.clues.findIndex(x => x && x.id === a);
      const ic = b.clues.findIndex(x => x && x.id === c);
      return (ia < 0 ? 999 : ia) - (ic < 0 ? 999 : ic);
    });
  }
  return out;
}
function sceneSuspectStatus(b, num) {
  const st = ensureSceneState(b);
  const k = String(num);
  if (st.eliminated[k]) return 'eliminated';
  if (st.targets[k]) return 'target';
  return 'suspect';
}
function sceneSuspectStats(b, dyn = S.dyn) {
  const st = ensureSceneState(b);
  const tot = sceneTotalSuspects(b, dyn);
  const elimKeys = Object.keys(st.eliminated);
  const activeTargetNums = Object.keys(st.targets)
    .filter(k => !st.eliminated[k])
    .map(Number)
    .filter(n => n > 0)
    .sort((a, c) => a - c);
  let markedSpots = 0;
  Object.values(st.marks || {}).forEach(arr => { if (Array.isArray(arr)) markedSpots += arr.length; });
  const scenes = dyn && Array.isArray(dyn.scenes) ? dyn.scenes : null;
  const totalSpots = scenes
    ? scenes.reduce((acc, sc) => acc + ((sc && Array.isArray(sc.spots) && sc.spots.length) ? sc.spots.length : ((sc && Array.isArray(sc.suspect_nums)) ? sc.suspect_nums.length : 0)), 0)
    : (+(b && b.sceneSpotTotal) || 0);
  if (b && scenes && totalSpots > 0 && b.sceneSpotTotal !== totalSpots) b.sceneSpotTotal = totalSpots;
  const done = (b && b.status === 'done') || (tot > 1 && elimKeys.length >= tot - 1);
  const pct = done
    ? 100
    : (totalSpots > 0
      ? Math.min(99, Math.round((markedSpots / totalSpots) * 100))
      : (tot > 0 ? Math.min(100, Math.round((elimKeys.length / tot) * 100)) : 0));
  return {
    tot,
    elimCount: elimKeys.length,
    rem: Math.max(0, tot - elimKeys.length),
    targetNums: activeTargetNums,
    targetCount: activeTargetNums.length,
    markedSpots,
    totalSpots,
    pct
  };
}
function sceneAfterMutate(b) {
  if (b.status === 'new') b.status = 'doing';
  if (V.redrawSceneChips) V.redrawSceneChips();
  if (typeof refreshSceneNavPanel === 'function') refreshSceneNavPanel();
  if (S.cur === b) {
    refreshSceneClueStrip();
    updateSuspectBadge();
  }
  changed();
}
function sceneMarkSuspect(b, dyn, sceneIdx, rawNum, clue = null) {
  const num = parseInt(String(rawNum || '').replace(/[^\d]/g, ''), 10);
  if (!num || num < 1 || num > 999) return { ok: false };
  const st = ensureSceneState(b);
  const k = String(num);
  const si = String(sceneIdx);
  if (!Array.isArray(st.marks[si])) st.marks[si] = [];
  const existingTarget = st.targets[k];
  const cl = clue || curClue() || (existingTarget && existingTarget.clueId ? (b.clues || []).find(x => x.id === existingTarget.clueId) : null);
  const clueId = (cl && cl.id) || (existingTarget && existingTarget.clueId) || null;
  const color = sceneClueColor(b, clueId, (existingTarget && existingTarget.color) || (cl && cl.color) || S.lastCol);
  const already = st.marks[si].find(m => m && String(m.num) === k);
  if (!already) {
    st.marks[si].push({ num, clueId, color, at: Date.now() });
  } else if (clueId) {
    already.clueId = clueId;
    already.color = color;
  }
  if (!st.targets[k]) {
    st.targets[k] = { clueId, clueIds: clueId ? [clueId] : [], color, createdInScene: sceneIdx, note: '' };
  } else {
    const ids = sceneTargetClueIds(b, num);
    if (clueId && !ids.includes(clueId)) ids.push(clueId);
    st.targets[k].clueIds = ids;
    if (!st.targets[k].clueId && clueId) { st.targets[k].clueId = clueId; st.targets[k].color = color; }
  }
  const found = sceneFoundScenes(b, num);
  const need = sceneTargetNeeded(b, dyn, num);
  let autoElim = false;
  if (found.length >= need && !st.eliminated[k]) {
    st.eliminated[k] = {
      clueId: st.targets[k].clueId,
      clueIds: sceneTargetClueIds(b, num),
      color: st.targets[k].color,
      eliminatedAt: Date.now(),
      manual: false
    };
    autoElim = true;
  }
  sceneAfterMutate(b);
  return { ok: true, num, autoElim, foundCount: found.length, need };
}
function sceneUnmarkSuspect(b, dyn, sceneIdx, num) {
  const st = ensureSceneState(b);
  const k = String(num);
  const si = String(sceneIdx);
  if (Array.isArray(st.marks[si])) {
    st.marks[si] = st.marks[si].filter(m => m && String(m.num) !== k);
    if (!st.marks[si].length) delete st.marks[si];
  }
  const found = sceneFoundScenes(b, num);
  const need = sceneTargetNeeded(b, dyn, num);
  if (st.eliminated[k] && !st.eliminated[k].manual && found.length < need) {
    delete st.eliminated[k];
  }
  if (!found.length && st.targets[k] && !st.eliminated[k] && !st.targets[k].note) {
    delete st.targets[k];
  }
  sceneAfterMutate(b);
}
function sceneSetTargetClue(b, num, clue) {
  const st = ensureSceneState(b);
  const k = String(num);
  const clueId = (clue && clue.id) || null;
  const color = sceneClueColor(b, clueId, (clue && clue.color) || S.lastCol);
  const prev = st.targets[k] || { createdInScene: V.curPage || 0, note: '' };
  const ids = sceneTargetClueIds(b, num);
  if (clueId && !ids.includes(clueId)) ids.unshift(clueId);
  st.targets[k] = Object.assign({}, prev, { clueId, clueIds: ids, color });
  if (st.eliminated[k]) { st.eliminated[k].clueId = clueId; st.eliminated[k].clueIds = ids; st.eliminated[k].color = color; }
  for (const arr of Object.values(st.marks)) {
    if (!Array.isArray(arr)) continue;
    arr.forEach(m => { if (m && String(m.num) === k) { m.clueId = clueId; m.color = color; } });
  }
  sceneAfterMutate(b);
}
function sceneToggleTargetClue(b, num, clue) {
  if (!clue || !clue.id) return;
  const st = ensureSceneState(b);
  const k = String(num);
  const ids = sceneTargetClueIds(b, num);
  const idx = ids.indexOf(clue.id);
  if (idx >= 0) ids.splice(idx, 1);
  else ids.push(clue.id);
  const primaryId = ids[0] || null;
  const primaryColor = sceneClueColor(b, primaryId, clue.color || S.lastCol);
  const prev = st.targets[k] || { createdInScene: V.curPage || 0, note: '' };
  st.targets[k] = Object.assign({}, prev, { clueId: primaryId, clueIds: ids, color: primaryColor });
  if (st.eliminated[k]) {
    st.eliminated[k].clueId = primaryId;
    st.eliminated[k].clueIds = ids;
    st.eliminated[k].color = primaryColor;
  }
  sceneAfterMutate(b);
}
function sceneRemoveTarget(b, num) {
  const st = ensureSceneState(b);
  const k = String(num);
  delete st.targets[k];
  if (st.eliminated[k] && !st.eliminated[k].manual) delete st.eliminated[k];
  for (const [si, arr] of Object.entries(st.marks)) {
    if (!Array.isArray(arr)) continue;
    st.marks[si] = arr.filter(m => m && String(m.num) !== k);
    if (!st.marks[si].length) delete st.marks[si];
  }
  sceneAfterMutate(b);
}
function sceneToggleEliminated(b, num, clue = null) {
  const st = ensureSceneState(b);
  const k = String(num);
  if (st.eliminated[k]) {
    delete st.eliminated[k];
  } else {
    const tgt = st.targets[k];
    const cl = clue || (tgt && tgt.clueId ? (b.clues || []).find(x => x.id === tgt.clueId) : null) || curClue();
    const clueId = (cl && cl.id) || (tgt && tgt.clueId) || null;
    const ids = sceneTargetClueIds(b, num);
    if (clueId && !ids.includes(clueId)) ids.push(clueId);
    const color = sceneClueColor(b, clueId, (tgt && tgt.color) || (cl && cl.color) || S.lastCol);
    st.eliminated[k] = { clueId, clueIds: ids, color, eliminatedAt: Date.now(), manual: true };
  }
  sceneAfterMutate(b);
}
function sceneResetSuspect(b, num) {
  const st = ensureSceneState(b);
  const k = String(num);
  delete st.targets[k];
  delete st.eliminated[k];
  delete st.appearances[k];
  for (const [si, arr] of Object.entries(st.marks)) {
    if (!Array.isArray(arr)) continue;
    st.marks[si] = arr.filter(m => m && String(m.num) !== k);
    if (!st.marks[si].length) delete st.marks[si];
  }
  sceneAfterMutate(b);
}

function readAsDataUrl(file) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(file); });
}
const normAssetKey = p => String(p || '').replace(/\\/g, '/').replace(/^\.\//, '').trim();
const baseName = p => normAssetKey(p).split('/').pop().toLowerCase();
function dynAssetUrl(dyn, rel) {
  if (!rel) return '';
  if (/^data:|^blob:|^https?:/i.test(rel)) return rel;
  const a = (dyn && dyn.assets) || {};
  const k = normAssetKey(rel);
  if (a[k]) return a[k];
  const bn = baseName(k);
  if (a[bn]) return a[bn];
  for (const [ak, av] of Object.entries(a)) if (baseName(ak) === bn) return av;
  return '';
}
function collectNeededAssets(dyn) {
  const need = new Set();
  (dyn.scenes || []).forEach(sc => {
    if (sc && sc.img && !/^data:/i.test(sc.img)) need.add(normAssetKey(sc.img));
  });
  (dyn.suspects || []).forEach(s => {
    if (s.img && !/^data:/i.test(s.img)) need.add(normAssetKey(s.img));
    (s.badges || []).forEach(bg => { if (bg && !/^data:/i.test(bg)) need.add(normAssetKey(bg)); });
    (s.badgeGroups || []).forEach(grp => (grp || []).forEach(bg => { if (bg && !/^data:/i.test(bg)) need.add(normAssetKey(bg)); }));
  });
  (dyn.indices || []).forEach(ind => {
    if (ind.visuel && !/^data:/i.test(ind.visuel)) need.add(normAssetKey(ind.visuel));
    (ind.images || []).forEach(im => { if (im && im.fichier && !/^data:/i.test(im.fichier)) need.add(normAssetKey(im.fichier)); });
    const cdp = ind.coup_de_pouce;
    if (cdp) {
      if (cdp.visuel && !/^data:/i.test(cdp.visuel)) need.add(normAssetKey(cdp.visuel));
      (cdp.images || []).forEach(im => { if (im && im.fichier && !/^data:/i.test(im.fichier)) need.add(normAssetKey(im.fichier)); });
    }
  });
  return [...need];
}
function dynMissingAssets(dyn) {
  if (!dyn) return [];
  return collectNeededAssets(dyn).filter(k => !dynAssetUrl(dyn, k));
}
async function buildAssetMap(imgFiles) {
  const map = {};
  for (const f of imgFiles) {
    try {
      const url = await readAsDataUrl(f);
      const rel = normAssetKey(f.webkitRelativePath || f.name);
      map[rel] = url;
      map[baseName(f.name)] = url;
    } catch (e) { console.error(e); }
  }
  return map;
}
function dynPageCount(dyn) {
  if (isScenesDyn(dyn)) return Math.max(1, (dyn.scenes || []).length);
  const pgs = new Set();
  (dyn.suspects || []).forEach(s => { if (s.page_num != null) pgs.add(s.page_num); });
  return pgs.size > 0 ? pgs.size : 1;
}
function hasDynLineBreaks(dyn) {
  if (!dyn) return false;
  if (dyn.meta && dyn.meta.retours_ligne === true) return true;
  if (dyn.meta && dyn.meta.retours_ligne === false) return false;
  return (dyn.suspects || []).some((s, k) => k > 0 && !!s.nouvelle_ligne);
}
function dynHasImages(dyn) {
  if (!dyn) return false;
  if (dyn.meta && dyn.meta.avec_images) return true;
  return (dyn.suspects || []).some(s => !!s.img);
}
function dynHasRawPages(dyn) {
  if (!dyn || !Array.isArray(dyn.suspects) || !dyn.suspects.length) return false;
  const set = new Set();
  for (const s of dyn.suspects) set.add(s.page_num != null ? s.page_num : 1);
  return set.size > 1;
}
function dynOrderKnown(b, dyn) {
  if (b && typeof b.orderMatters === 'boolean') return true;
  if (dyn && dyn.meta && typeof dyn.meta.ordre_compte === 'boolean') return true;
  return false;
}
function dynOrderMatters(b, dyn) {
  if (b && typeof b.orderMatters === 'boolean') return b.orderMatters;
  if (!dyn) return false;
  if (dyn.meta && dyn.meta.ordre_compte != null) return !!dyn.meta.ordre_compte;
  if (hasDynLineBreaks(dyn)) return true;
  return (dyn.suspects || []).some(s => s.ordre_page != null);
}
async function askDynOrderMatters(b, dyn) {
  if (!b || b.kind !== 'dynamic') return;
  const guessOrder = dynOrderMatters(null, dyn);
  const hasPages = dynHasRawPages(dyn);
  let wantOrder = guessOrder;
  let wantPages = b.keepPages !== false;

  if (!hasPages) {
    const body = h('div', {},
      h('p', { style: 'margin:0 0 10px' }, 'Dans cette enquête, l’ordre des suspects est-il important (ex. : un indice parle de la ligne, du voisin ou de l’ordre de lecture) ?'),
      h('div', { class: 'note', style: 'font-size:13px' },
        h('div', {}, h('b', {}, 'Oui : '), 'quand vous masquez les suspects marqués, chacun garde sa place (laisse des espaces vides).'),
        h('div', { style: 'margin-top:4px' }, h('b', {}, 'Non : '), 'les suspects restants se rapprochent et se collent sans laisser de trou.')));
    const ans = await openModal('Ordre des suspects', body, [
      { label: 'Non, les rapprocher', cls: !guessOrder ? 'pri' : '', value: false },
      { label: 'Oui, garder l’ordre', cls: guessOrder ? 'pri' : '', value: true }
    ], { noclose: true }).promise;
    if (typeof ans === 'boolean') {
      b.orderMatters = ans;
      V.setDynOrderMatters && V.setDynOrderMatters(ans);
      await doSave(true);
    }
    return;
  }

  const ordIn = h('input', { type: 'checkbox', checked: wantOrder, onchange: e => { wantOrder = e.target.checked; } });
  const pgIn = h('input', { type: 'checkbox', checked: wantPages, onchange: e => { wantPages = e.target.checked; } });
  const body = h('div', {},
    h('p', { style: 'margin:0 0 10px' }, 'L’enquête ne précise pas ces règles. Choisissez une fois pour toutes (modifiable dans le Menu ≡) :'),
    h('div', { class: 'line' },
      h('div', {}, h('b', {}, 'L’ordre des suspects compte'), h('small', {}, 'Si décoché, les cartes restantes se collent sans trou quand on masque les suspects marqués.')),
      h('label', { class: 'sw2' }, ordIn, h('i'))),
    h('div', { class: 'line' },
      h('div', {}, h('b', {}, 'Séparer par pages'), h('small', {}, 'Garde chaque page distincte (une page entièrement marquée est masquée automatiquement).')),
      h('label', { class: 'sw2' }, pgIn, h('i'))));
  const ok = await openModal('Organisation de l’enquête', body, [
    { label: 'Enregistrer', cls: 'pri', value: true }
  ], { noclose: true }).promise;
  if (ok) {
    b.orderMatters = !!wantOrder;
    const prevKeep = b.keepPages !== false;
    b.keepPages = !!wantPages;
    if (prevKeep !== b.keepPages && S.cur === b && S.dyn) {
      await V.loadDynamic(b, S.dyn);
    } else {
      V.setDynOrderMatters && V.setDynOrderMatters(b.orderMatters);
    }
    await doSave(true);
  }
}
function ensureSecretClueOrder(b, dyn = null) {
  if (!b || !Array.isArray(b.clues) || !b.clues.length) return;
  if (!b._clueOrder || typeof b._clueOrder !== 'object') b._clueOrder = {};
  const dynInds = (dyn && Array.isArray(dyn.indices)) ? dyn.indices : [];
  const usedNums = new Set();
  for (const c of b.clues) {
    if (!c) continue;
    let num = null;
    if (typeof c.origNum === 'number' && Number.isFinite(c.origNum) && c.origNum > 0) num = c.origNum;
    else if (typeof c.origId === 'number' && Number.isFinite(c.origId) && c.origId > 0) num = c.origId;
    else if (c.origId != null && /^\d+$/.test(String(c.origId).trim())) num = parseInt(String(c.origId).trim(), 10);
    else if (b._clueOrder[c.id] > 0) num = b._clueOrder[c.id];
    if (num == null && c.titre) {
      const m = String(c.titre).match(/(\d+)/);
      if (m) num = parseInt(m[1], 10);
    }
    if (num == null && dynInds.length && c.text) {
      const ft = foldMatch(c.text);
      const hit = dynInds.find(ind => ind && ind.texte && foldMatch(ind.texte) === ft);
      if (hit) {
        const hi = hit.id != null && /^\d+$/.test(String(hit.id)) ? parseInt(String(hit.id), 10) : (dynInds.indexOf(hit) + 1);
        if (hi > 0) num = hi;
      }
    }
    if (num != null && num > 0) {
      c.origNum = num;
      if (c.origId == null) c.origId = num;
      b._clueOrder[c.id] = num;
      usedNums.add(num);
    }
  }
  b.clues.forEach((c, idx) => {
    if (!c || (typeof c.origNum === 'number' && c.origNum > 0)) return;
    let cand = idx + 1;
    while (usedNums.has(cand)) cand++;
    c.origNum = cand;
    if (c.origId == null) c.origId = cand;
    b._clueOrder[c.id] = cand;
    usedNums.add(cand);
  });
}

function getSecretClueNum(b, cl, dyn = null) {
  if (!cl) return null;
  if (b) ensureSecretClueOrder(b, dyn);
  if (typeof cl.origId === 'number' && Number.isFinite(cl.origId) && cl.origId > 0) return cl.origId;
  if (cl.origId != null && /^\d+$/.test(String(cl.origId).trim())) return parseInt(String(cl.origId).trim(), 10);
  if (typeof cl.origNum === 'number' && Number.isFinite(cl.origNum) && cl.origNum > 0) return cl.origNum;
  if (b && b._clueOrder && b._clueOrder[cl.id] > 0) return b._clueOrder[cl.id];
  if (cl.titre) {
    const m = String(cl.titre).match(/(\d+)/);
    if (m) return parseInt(m[1], 10);
  }
  const idx = b && Array.isArray(b.clues) ? b.clues.indexOf(cl) : -1;
  return idx >= 0 ? (idx + 1) : null;
}

function dynCluesFromIndices(indices, dyn) {
  return (indices || []).map((ind, i) => {
    const items = (ind.images || []).map(im => {
      const f = im.fichier || '';
      const rawS = im.src || '';
      const src = (rawS && (dynAssetUrl(dyn, rawS) || rawS)) || (f && dynAssetUrl(dyn, f)) || '';
      return {
        fichier: f,
        src,
        label: im.label || '',
        actif: !!im.actif
      };
    }).filter(im => im.label || im.src || im.fichier);
    const singleUntypedRaw = (!ind.visuel && items.length === 1 && !items[0].label) ? (items[0].fichier || items[0].src || null) : null;
    const rawVis = ind.visuel || singleUntypedRaw || null;
    const visResolved = rawVis ? (dynAssetUrl(dyn, rawVis) || (/^(?:data:|blob:|https?:)/i.test(rawVis) ? rawVis : '')) : '';
    const cdpRaw = ind.coup_de_pouce;
    const cdp = cdpRaw ? {
      texte: (cdpRaw.texte || '').trim(),
      visuel: cdpRaw.visuel || null,
      img: cdpRaw.visuel ? dynAssetUrl(dyn, cdpRaw.visuel) : '',
      images: (cdpRaw.images || []).map(im => {
        const f = im.fichier || '';
        const rawS = im.src || '';
        const src = (rawS && (dynAssetUrl(dyn, rawS) || rawS)) || (f && dynAssetUrl(dyn, f)) || '';
        return {
          fichier: f,
          src,
          label: im.label || '',
          actif: !!im.actif
        };
      }).filter(im => im.label || im.src || im.fichier)
    } : null;
    const origNum = ind.id != null && /^\d+$/.test(String(ind.id).trim()) ? parseInt(String(ind.id).trim(), 10) : (i + 1);
    return {
      id: uid(),
      origId: ind.id != null ? ind.id : origNum,
      origNum,
      titre: ind.titre || `INDICE ${origNum}`,
      text: (ind.texte || '').trim(),
      color: PALETTE[i % PALETTE.length],
      hl: [],
      note: Array.isArray(ind.notes) && ind.notes.length ? ind.notes.join('\n') : '',
      done: false,
      visuel: rawVis,
      img: visResolved || undefined,
      imgOn: false,
      imgReplace: false,
      items,
      cdp
    };
  });
}
function inferDynSchema(dyn) {
  const m = (dyn && dyn.meta) || {};
  if (Array.isArray(m.reponse_champs) && m.reponse_champs.length) {
    const fields = m.reponse_champs.map(x => String(x || '').trim()).filter(Boolean);
    if (fields.length) return { fields, label1: fields[0], label2: fields[1] || '' };
  }
  const s0 = (dyn.suspects || [])[0] || {};
  const hasCode = s0.code != null;
  const hasPages = !!m.avec_pages || s0.page_num != null;
  const l2 = hasCode ? 'Code d’accès' : hasPages ? 'Numéro de page' : 'Numéro de fiche';
  return { fields: ['Prénom', l2], label1: 'Prénom', label2: l2 };
}
function loadImgEl(src) {
  return new Promise(res => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}
async function makeDynCover(title, dyn) {
  if (isScenesDyn(dyn)) {
    if (dyn && dyn.meta && dyn.meta.cover) return dyn.meta.cover;
    const scs = (dyn.scenes || []).slice(0, 4);
    const loaded = await Promise.all(scs.map(sc => loadImgEl(dynAssetUrl(dyn, sc && sc.img))));
    const valid = loaded.filter(Boolean);
    if (valid.length) {
      const c = document.createElement('canvas'); c.width = 420; c.height = 560;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#1b140d'; ctx.fillRect(0, 0, 420, 560);
      const drawCrop = (im, x, y, w, h) => {
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        const sc = Math.max(w / im.width, h / im.height);
        ctx.drawImage(im, x + (w - im.width * sc) / 2, y + (h - im.height * sc) / 2, im.width * sc, im.height * sc);
        ctx.restore();
      };
      if (valid.length === 1) drawCrop(valid[0], 0, 0, 420, 560);
      else if (valid.length === 2) { drawCrop(valid[0], 0, 0, 420, 278); drawCrop(valid[1], 0, 282, 420, 278); }
      else valid.slice(0, 4).forEach((im, i) => drawCrop(im, (i % 2) * 212, Math.floor(i / 2) * 282, 208, 278));
      const ov = ctx.createLinearGradient(0, 360, 0, 560);
      ov.addColorStop(0, 'rgba(12,10,8,0)'); ov.addColorStop(1, 'rgba(10,8,6,0.84)');
      ctx.fillStyle = ov; ctx.fillRect(0, 360, 420, 200);
      return c.toDataURL('image/jpeg', 0.85);
    }
  }
  const sups = (dyn && dyn.suspects) || [];
  if (!sups.length && dyn && dyn.meta && dyn.meta.cover) return dyn.meta.cover;
  const c = document.createElement('canvas'); c.width = 420; c.height = 560;
  const ctx = c.getContext('2d');
  const sample = sups.slice(0, 4);
  const hasAnyPhoto = sample.some(s => !!dynAssetUrl(dyn, s.img));
  const hasRichCards = sample.some(s => !!(s.atelier || s.poste || s.code || (s.badges && s.badges.length) || (s.badgeGroups && s.badgeGroups.length)));

  if (sample.length >= 1 && (hasAnyPhoto || hasRichCards)) {
    const gr = ctx.createLinearGradient(0, 0, 420, 560);
    gr.addColorStop(0, '#5a3b21'); gr.addColorStop(1, '#26170b');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 420, 560);
    ctx.strokeStyle = '#8b6136'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 404, 544);
    const cols = 2, cw = 180, ch = 240, gap = 14, sx0 = 23, sy0 = 22;
    const loadedImgs = await Promise.all(sample.map(s => loadImgEl(dynAssetUrl(dyn, s.img))));
    sample.forEach((s, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = sx0 + col * (cw + gap), y = sy0 + row * (ch + gap);
      ctx.fillStyle = '#e5d4b3'; ctx.strokeStyle = '#b99c6b'; ctx.lineWidth = 2;
      ctx.fillRect(x, y, cw, ch); ctx.strokeRect(x, y, cw, ch);
      ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.arc(x + cw / 2, y + 8, 4, 0, Math.PI * 2); ctx.fill();
      const im = loadedImgs[i];
      if (im) {
        ctx.fillStyle = '#fff'; ctx.fillRect(x + 12, y + 18, cw - 24, 146);
        ctx.save(); ctx.beginPath(); ctx.rect(x + 12, y + 18, cw - 24, 146); ctx.clip();
        const scale = Math.max((cw - 24) / im.width, 146 / im.height);
        const dw = im.width * scale, dh = im.height * scale;
        ctx.drawImage(im, x + 12 + (cw - 24 - dw) / 2, y + 18 + (146 - dh) / 2, dw, dh);
        ctx.restore();
      }
      ctx.fillStyle = '#2b1a0e'; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(String(s.nom || '?').slice(0, 14), x + cw / 2, im ? y + 190 : y + 106);
      const subTxt = s.atelier || s.poste || '';
      if (subTxt) {
        ctx.fillStyle = '#9e2327'; ctx.fillRect(x + 14, im ? y + 202 : y + 126, cw - 28, 22);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif';
        ctx.fillText(String(subTxt).slice(0, 18), x + cw / 2, (im ? y + 202 : y + 126) + 15);
      } else if (s.code) {
        ctx.fillStyle = '#3a2a1d'; ctx.font = 'bold 12px monospace';
        ctx.fillText(String(s.code).slice(0, 16), x + cw / 2, im ? y + 216 : y + 146);
      }
    });
    const ov = ctx.createLinearGradient(0, 360, 0, 560);
    ov.addColorStop(0, 'rgba(12,10,8,0)');
    ov.addColorStop(0.65, 'rgba(12,10,8,0.55)');
    ov.addColorStop(1, 'rgba(10,8,6,0.82)');
    ctx.fillStyle = ov; ctx.fillRect(0, 360, 420, 200);
    return c.toDataURL('image/jpeg', 0.85);
  }

  if (sups.length >= 1) {
    const bg = ctx.createLinearGradient(0, 0, 420, 560);
    bg.addColorStop(0, '#4a301a'); bg.addColorStop(1, '#24160b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 420, 560);
    const pg = ctx.createLinearGradient(20, 20, 400, 540);
    pg.addColorStop(0, '#f5e7c8'); pg.addColorStop(0.55, '#ebd6aa'); pg.addColorStop(1, '#dfc48e');
    ctx.fillStyle = pg; ctx.strokeStyle = '#bfa16c'; ctx.lineWidth = 3;
    ctx.fillRect(18, 18, 384, 524); ctx.strokeRect(18, 18, 384, 524);

    ctx.strokeStyle = 'rgba(140,98,42,0.28)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(210, 42); ctx.lineTo(210, 420); ctx.stroke();

    const names = sups.slice(0, 14).map(s => String(s.nom || s.champ_1 || s.id || '?').trim()).filter(Boolean);
    const rows = Math.ceil(names.length / 2);
    const startY = 74, endY = 408;
    const stepY = rows > 1 ? Math.min(48, (endY - startY) / (rows - 1)) : 0;
    ctx.fillStyle = '#24170c';
    ctx.font = '600 22px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    names.forEach((nm, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const x = col === 0 ? 114 : 306;
      const y = startY + row * stepY;
      let txt = nm;
      while (txt.length > 3 && ctx.measureText(txt).width > 164) txt = txt.slice(0, -1);
      if (txt !== nm) txt = txt.slice(0, -1) + '…';
      ctx.fillText(txt, x, y);
    });
    const ov = ctx.createLinearGradient(0, 380, 0, 560);
    ov.addColorStop(0, 'rgba(12,10,8,0)');
    ov.addColorStop(0.65, 'rgba(12,10,8,0.52)');
    ov.addColorStop(1, 'rgba(10,8,6,0.84)');
    ctx.fillStyle = ov; ctx.fillRect(0, 380, 420, 180);
    return c.toDataURL('image/jpeg', 0.85);
  }

  const gr = ctx.createLinearGradient(0, 0, 420, 560);
  gr.addColorStop(0, '#2a2218'); gr.addColorStop(1, '#14161c');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 420, 560);
  ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 4; ctx.strokeRect(20, 20, 380, 520);
  ctx.fillStyle = '#f5c542'; ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('ENQUÊTE DYNAMIQUE', 210, 96);
  const tot = (dyn.meta && dyn.meta.nb_attendu) || sups.length;
  ctx.fillStyle = '#9aa0b3'; ctx.font = '600 20px system-ui';
  ctx.fillText(`${tot} suspects · ${((dyn && dyn.indices) || []).length} indices`, 210, 280);
  return c.toDataURL('image/jpeg', 0.84);
}
function parseVerificationHtml(html, fileName) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const h1 = doc.querySelector('h1');
  const rawTitle = h1 ? h1.textContent.replace(/^[\s🕵️🔎]+/, '').trim() : (doc.title || '').replace(/^Vérification\s*[—-]\s*/i, '').trim();
  const title = rawTitle || cleanTitle(fileName);
  const suspects = [];
  const blocks = [...doc.querySelectorAll('.page-bloc')];
  const containers = blocks.length ? blocks : [doc.body];
  let avecPages = blocks.length > 0;
  let avecImages = false;
  let hasLineBreaks = false;
  containers.forEach((blk, bIdx) => {
    const h3 = blk.querySelector('h3');
    let pageNum = bIdx + 1;
    if (h3) {
      const m = h3.textContent.match(/(\d+)/);
      if (m) pageNum = parseInt(m[1], 10);
      avecPages = true;
    }
    const chipsBox = blk.querySelector('.chips');
    if (chipsBox) {
      hasLineBreaks = true;
      let brNext = true, ord = 0;
      for (const ch of chipsBox.children) {
        if (ch.classList.contains('br')) { brNext = true; continue; }
        if (!ch.classList.contains('chip')) continue;
        ord++;
        const posEl = ch.querySelector('.pos');
        const posVal = posEl ? parseInt(posEl.textContent, 10) : ord;
        const clone = ch.cloneNode(true);
        const cp = clone.querySelector('.pos'); if (cp) cp.remove();
        suspects.push({
          id: ch.id || `p${pageNum}_${ord}`,
          page_num: avecPages ? pageNum : undefined,
          ordre_page: isNaN(posVal) ? ord : posVal,
          nouvelle_ligne: brNext,
          nom: clone.textContent.trim()
        });
        brNext = false;
      }
      return;
    }
    blk.querySelectorAll('.card').forEach((card, cIdx) => {
      const photo = card.querySelector('img.photo');
      if (photo && photo.getAttribute('src')) avecImages = true;
      const sidEl = card.querySelector('.card-id');
      const sid = card.id || (sidEl ? sidEl.textContent.trim() : '') || (suspects.length + 1);
      const nom = (card.querySelector('.nom') && card.querySelector('.nom').textContent.trim()) || '';
      const atelier = (card.querySelector('.atelier') && card.querySelector('.atelier').textContent.trim()) || '';
      const extras = [...card.querySelectorAll('.info, .code')].map(el => el.textContent.trim()).filter(Boolean);
      const badges = [...card.querySelectorAll('.badges img')].map(im => im.getAttribute('src')).filter(Boolean);
      const rec = { id: sid, nom };
      if (avecPages) { rec.page_num = pageNum; rec.ordre_page = cIdx + 1; }
      if (atelier) rec.atelier = atelier;
      extras.forEach((t, k) => {
        if (/^code\s*:/i.test(t)) rec.code = t.replace(/^code\s*:\s*/i, '').trim();
        else if (/^anciennet[eé]\s*:/i.test(t)) { const m = t.match(/\d+/); rec.anciennete = m ? parseInt(m[0], 10) : t; }
        else if (k === 0 && !rec.poste) rec.poste = t;
        else rec['info_' + (k + 1)] = t;
      });
      if (badges.length) rec.badges = badges;
      if (photo && photo.getAttribute('src')) rec.img = photo.getAttribute('src');
      suspects.push(rec);
    });
  });
  const indices = [...doc.querySelectorAll('.indices .indice')].map((el, idx) => {
    const tit = (el.querySelector('h4') && el.querySelector('h4').textContent.trim()) || `INDICE ${idx + 1}`;
    const paras = [...el.querySelectorAll(':scope > p:not(.note)')].map(p => p.textContent.trim()).filter(Boolean);
    const notes = [...el.querySelectorAll(':scope > p.note')].map(p => p.textContent.trim()).filter(Boolean);
    const visImg = el.querySelector(':scope > .visuel-complet img');
    const items = [...el.querySelectorAll(':scope > .ims .im, :scope > .detail-ims .ims .im')].map(imEl => {
      const im = imEl.querySelector('img');
      return { src: im ? im.getAttribute('src') : '', label: imEl.textContent.trim(), actif: imEl.classList.contains('actif') };
    });
    const cdpEl = el.querySelector('.coup-de-pouce');
    let coup_de_pouce = null;
    if (cdpEl) {
      const cp = [...cdpEl.querySelectorAll(':scope > p')].map(p => p.textContent.trim()).filter(Boolean);
      const cvis = cdpEl.querySelector('.visuel-complet img');
      const cims = [...cdpEl.querySelectorAll('.cdp-im')].map(imEl => {
        const im = imEl.querySelector('img');
        return { src: im ? im.getAttribute('src') : '', label: imEl.textContent.trim(), actif: imEl.classList.contains('actif') };
      });
      coup_de_pouce = { texte: cp.join('\n'), visuel: cvis ? cvis.getAttribute('src') : null, images: cims };
    }
    return { id: idx + 1, titre: tit, texte: paras.join('\n'), notes, visuel: visImg ? visImg.getAttribute('src') : null, images: items, coup_de_pouce };
  });
  let extraMeta = {};
  try {
    const mEl = doc.querySelector('meta[name="eq-meta"]');
    if (mEl && mEl.getAttribute('content')) extraMeta = JSON.parse(mEl.getAttribute('content')) || {};
  } catch (_) { }
  let parsedScenes = [];
  let parsedSusCounts = {};
  let parsedSusScenes = {};
  const scenesHeading = [...doc.querySelectorAll('h2')].find(el => /d[eé]cors/i.test(el.textContent || ''));
  if (extraMeta.mode === 'scenes' || scenesHeading) {
    const grid = scenesHeading ? scenesHeading.nextElementSibling : null;
    if (grid) {
      [...grid.querySelectorAll('.card')].forEach((card, sIdx) => {
        const im = card.querySelector('img');
        const nomEl = card.querySelector('.nom');
        const rawNums = (card.getAttribute('data-suspect-nums') || '').trim();
        const suspect_nums = rawNums ? rawNums.split(',').map(x => parseInt(x, 10)).filter(n => n >= 1 && n <= 999) : undefined;
        const scObj = {
          id: `scene_${sIdx + 1}`,
          index: sIdx + 1,
          nom: (nomEl && nomEl.textContent.trim()) || `Décor ${sIdx + 1}`,
          img: (im && im.getAttribute('src')) || ''
        };
        if (suspect_nums && suspect_nums.length) {
          scObj.suspect_nums = suspect_nums;
          new Set(suspect_nums).forEach(n => {
            const k = String(n);
            if (!parsedSusScenes[k]) parsedSusScenes[k] = [];
            parsedSusScenes[k].push(sIdx);
          });
        }
        parsedScenes.push(scObj);
      });
      Object.keys(parsedSusScenes).forEach(k => { parsedSusCounts[k] = parsedSusScenes[k].length; });
    }
  }
  if (!suspects.length && !indices.length && !parsedScenes.length) throw new Error('HTML non reconnu');
  const h2 = doc.querySelector('h2');
  const mTot = h2 && h2.textContent.match(/\((\d+)\)/);
  const isScenesParsed = parsedScenes.length > 0 || extraMeta.mode === 'scenes';
  return {
    mode: isScenesParsed ? 'scenes' : undefined,
    meta: {
      titre: extraMeta.titre || title,
      mode: isScenesParsed ? 'scenes' : undefined,
      nb_attendu: extraMeta.nb_attendu || (mTot ? parseInt(mTot[1], 10) : suspects.length),
      nb_suspects: extraMeta.nb_suspects || (isScenesParsed ? 100 : undefined),
      nb_scenes: parsedScenes.length || extraMeta.nb_scenes || undefined,
      nb_extrait: suspects.length,
      avec_images: extraMeta.avec_images != null ? !!extraMeta.avec_images : avecImages,
      avec_pages: extraMeta.avec_pages != null ? !!extraMeta.avec_pages : avecPages,
      retours_ligne: extraMeta.retours_ligne != null ? !!extraMeta.retours_ligne : hasLineBreaks,
      ordre_compte: extraMeta.ordre_compte != null ? !!extraMeta.ordre_compte : undefined,
      reponse_champs: Array.isArray(extraMeta.reponse_champs) ? extraMeta.reponse_champs : undefined,
      url_reponse: extraMeta.url_reponse || '',
      cover: extraMeta.cover || ''
    },
    scenes: isScenesParsed ? parsedScenes : undefined,
    suspect_counts: isScenesParsed ? parsedSusCounts : undefined,
    suspect_scenes: isScenesParsed ? parsedSusScenes : undefined,
    indices,
    suspects: isScenesParsed ? [] : suspects,
    assets: {}
  };
}
async function attachDynImages(fileList) {
  const imgs = [...fileList].filter(f => /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name) || (f.type && f.type.startsWith('image/')));
  if (!imgs.length) return toast('Aucune image trouvée dans la sélection');
  if (!S.cur || S.cur.kind !== 'dynamic' || !S.dyn) return;
  toast(`Import de ${imgs.length} image(s)…`, 6000);
  const newMap = await buildAssetMap(imgs);
  S.dyn.assets = Object.assign(S.dyn.assets || {}, newMap);
  let matched = 0;
  for (const k of collectNeededAssets(S.dyn)) if (dynAssetUrl(S.dyn, k)) matched++;
  // Met à jour les images d'indices + coups de pouce si présentes
  S.cur.clues.forEach(c => {
    if (c.visuel) { const u = dynAssetUrl(S.dyn, c.visuel); if (u) c.img = u; }
    (c.items || []).forEach(it => { if (it.fichier) { const u = dynAssetUrl(S.dyn, it.fichier); if (u) it.src = u; } });
    if (c.cdp) {
      if (c.cdp.visuel) { const u = dynAssetUrl(S.dyn, c.cdp.visuel); if (u) c.cdp.img = u; }
      (c.cdp.images || []).forEach(it => { if (it.fichier) { const u = dynAssetUrl(S.dyn, it.fichier); if (u) it.src = u; } });
    }
  });
  const cov = await makeDynCover(S.cur.title, S.dyn);
  if (cov) S.cur.cover = cov;
  await dbPut('files', JSON.parse(JSON.stringify(S.dyn)), S.cur.id);
  await doSave(true);
  window.FB_SYNC && window.FB_SYNC.pushBookAndFile(S.cur, true);
  V.savePos();
  await V.loadDynamic(S.cur, S.dyn);
  setClue(S.cur.clueIdx || 0, true);
  toast(`${imgs.length} image(s) chargée(s) (${matched} ressource(s) reliée(s)) ✓`, 3200);
}
function openDynAssetsModal() {
  const miss = dynMissingAssets(S.dyn);
  openModal('Associer des images', h('div', {},
    h('p', { style: 'margin:0 0 8px' }, miss.length
      ? `${miss.length} image(s) référencée(s) par le JSON ne sont pas encore chargées (portraits, badges ou indices).`
      : 'Toutes les images référencées sont déjà chargées. Vous pouvez en ajouter ou remplacer si besoin.'),
    h('p', { class: 'hint' }, 'Choisissez soit plusieurs fichiers image d’un coup, soit tout le dossier extrait (avec images_suspects, images_badges, images_indices).')),
    [
      { label: 'Annuler', value: 0 },
      { label: 'Choisir des fichiers', fn: () => { $('#dynassets').click(); } },
      { label: 'Choisir un dossier', cls: 'pri', fn: () => { $('#dynfolder').click(); } }
    ]);
}

const foldMatch = s => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const SOLVING_BOOKS = new Map();
const SOLVE_PROGRESS = new Map();
const SOLVE_LISTENERS = new Set();
const RL_STORE_KEY = 'mon_repere_rl_models_v1';
const RATE_LIMITED_MODELS = (() => {
  const m = new Map();
  try {
    const raw = sessionStorage.getItem(RL_STORE_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      for (const [k, ts] of Object.entries(obj || {})) {
        if (typeof ts === 'number' && Date.now() - ts < 10 * 60 * 1000) m.set(k, ts);
      }
    }
  } catch (_) { }
  return m;
})();
const saveRateLimitedModels = () => {
  try {
    const out = {};
    for (const [k, ts] of RATE_LIMITED_MODELS.entries()) {
      if (Date.now() - ts < 10 * 60 * 1000) out[k] = ts;
    }
    sessionStorage.setItem(RL_STORE_KEY, JSON.stringify(out));
  } catch (_) { }
};
const markModelRateLimited = id => { if (id) { RATE_LIMITED_MODELS.set(id, Date.now()); saveRateLimitedModels(); } };
const clearModelRateLimited = id => { if (id && RATE_LIMITED_MODELS.delete(id)) saveRateLimitedModels(); };
const SOLVER_MODEL_OPTIONS = [
  ['auto', 'Auto (Flash-Lite gratuit · recommandé)'],
  ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite (gratuit, sans carte)'],
  ['gemini-3.8-flash', 'Gemini 3.8 Flash (quota gratuit limité / 20 par jour)'],
  ['gemini-4-hydrogen', 'Gemini 4 Hydrogen (nécessite facturation / quota Pro)']
];
const solverModelLabel = id => {
  const m = SOLVER_MODEL_OPTIONS.find(x => x[0] === id);
  return m ? m[1] : (id || 'Auto');
};
const isModelRateLimited = id => {
  const ts = RATE_LIMITED_MODELS.get(id);
  return !!(ts && Date.now() - ts < 10 * 60 * 1000);
};
const isRateLimitMsg = msg => /(429|quota|rate limit|limite de requ)/i.test(String(msg || ''));
function notifySolveChange(bookId) {
  for (const fn of SOLVE_LISTENERS) { try { fn(bookId); } catch (_) { } }
}
function parseSvgIntrinsicSize(url) {
  try {
    let xml = '';
    if (url.startsWith('data:image/svg+xml;base64,')) xml = atob(url.slice('data:image/svg+xml;base64,'.length));
    else if (url.startsWith('data:image/svg+xml')) xml = decodeURIComponent(url.slice(url.indexOf(',') + 1));
    const vb = xml.match(/viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/i);
    if (vb) {
      const vw = parseFloat(vb[1]), vh = parseFloat(vb[2]);
      if (vw > 0 && vh > 0) return { w: vw, h: vh };
    }
    const wm = xml.match(/\bwidth\s*=\s*["']([\d.]+)/i), hm = xml.match(/\bheight\s*=\s*["']([\d.]+)/i);
    if (wm && hm) {
      const vw = parseFloat(wm[1]), vh = parseFloat(hm[1]);
      if (vw > 0 && vh > 0) return { w: vw, h: vh };
    }
  } catch (_) { }
  return { w: 320, h: 320 };
}
async function shrinkDataUrlForAi(url, maxDim = 960, quality = 0.82, maxBytes = 240000) {
  if (typeof url !== 'string' || (!url.startsWith('data:image/') && !/^blob:|^https?:/i.test(url))) return '';
  const isRaster = /^data:image\/(jpeg|jpg|png|webp|gif);/i.test(url);
  if (isRaster && url.length <= maxBytes) return url;
  return new Promise(resolve => {
    const im = new Image();
    if (/^https?:/i.test(url)) im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        let w = im.naturalWidth || 0, hgt = im.naturalHeight || 0;
        if (url.startsWith('data:image/svg') && (w < 16 || hgt < 16)) {
          const sz = parseSvgIntrinsicSize(url);
          w = Math.max(sz.w, 240);
          hgt = Math.round(w * (sz.h / Math.max(1, sz.w)));
        }
        if (w < 1) w = 240;
        if (hgt < 1) hgt = 240;
        const sc = Math.min(1, maxDim / Math.max(w, hgt));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * sc));
        c.height = Math.max(1, Math.round(hgt * sc));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(im, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      } catch (_) { resolve(isRaster ? url : ''); }
    };
    im.onerror = () => resolve('');
    im.src = url;
  });
}
async function resolveBookSolution(b) {
  if (!b) return null;
  if (S.cur && S.cur.id === b.id && S.dyn && S.dyn._solution) {
    b._sol = S.dyn._solution;
    return S.dyn._solution;
  }
  if (b._sol) return b._sol;
  if (b.kind !== 'dynamic') return null;
  try {
    const dyn = await dbGet('files', b.id);
    if (dyn && dyn._solution) {
      b._sol = dyn._solution;
      return dyn._solution;
    }
  } catch (_) { }
  return null;
}
function parseJsonFromAiText(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  const s = String(raw).trim();
  if (!s) return null;
  const tryParse = txt => {
    const t = String(txt || '').trim();
    if (!t) return null;
    try { return JSON.parse(t); } catch (_) { }
    try { return JSON.parse(t.replace(/,\s*([}\]])/g, '$1')); } catch (_) { }
    return null;
  };
  const direct = tryParse(s);
  if (direct) return direct;

  const candidates = [];
  const fenceRe = /```(?:json)?\s*([\s\S]*?)(?:```|$)/ig;
  let fm;
  while ((fm = fenceRe.exec(s)) !== null) {
    const obj = tryParse(fm[1]);
    if (obj && typeof obj === 'object') candidates.push(obj);
  }

  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (esc) { esc = false; continue; }
    if (inStr) {
      if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}' && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        const obj = tryParse(s.slice(start, i + 1));
        if (obj && typeof obj === 'object') candidates.push(obj);
        start = -1;
      }
    }
  }
  if (!candidates.length) return null;
  const preferred = [...candidates].reverse().find(o => o.verdict || typeof o.solved === 'boolean' || Array.isArray(o.rules) || typeof o.eliminated === 'boolean');
  return preferred || candidates[candidates.length - 1];
}
function dataUrlToInlineImage(url) {
  if (typeof url !== 'string') return null;
  const m = /^data:([^;,]+);base64,(.+)$/s.exec(url);
  if (!m) return null;
  return { mimeType: m[1] || 'image/jpeg', data: m[2] };
}
function cleanAiPlainText(raw) {
  let s = String(raw || '').replace(/\r\n?/g, '\n');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/__([^_\n]+)__/g, '$1');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g, '$1$2');
  s = s.replace(/\$([^$\n]{1,40})\$/g, '$1');
  s = s.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return s;
}
function normalizeReasonAndAnalyse(rawAnalyse, rawReason, culpritName, pageNum) {
  let analyse = cleanAiPlainText(rawAnalyse);
  let reason = cleanAiPlainText(rawReason);
  const stripTrailingAnswer = txt => txt
    .replace(/\n*(?:Prénom\s*:\s*[^\n]+(?:\n|$))?\s*Numéro\s+Page\s*:\s*\d+\s*$/i, '')
    .replace(/^\s*(?:Prénom\s*:\s*[^\n]+\n)?\s*Numéro\s+Page\s*:\s*\d+\s*\n*/i, '')
    .trim();
  if (reason && (/^\s*(?:Prénom|Numéro\s+Page)\s*:/i.test(reason) || reason.length > 240 || reason.includes('\n\n'))) {
    const cleanedBody = stripTrailingAnswer(reason);
    if (!analyse && cleanedBody) {
      analyse = cleanedBody;
    } else if (cleanedBody && analyse && !analyse.includes(cleanedBody.slice(0, 60)) && cleanedBody.length > analyse.length) {
      analyse = cleanedBody + '\n\n' + analyse;
    }
    const verifMatch = reason.match(/\(?\s*Vérification\s+rapide\s*:\s*([^\n)]+)\)?/i);
    if (verifMatch && verifMatch[1]) {
      reason = verifMatch[1].trim();
    } else if (culpritName) {
      reason = `${culpritName}${pageNum != null ? ` (Page ${pageNum})` : ''} correspond à l’ensemble des indices vérifiés.`;
    } else {
      const firstLine = (cleanedBody.split('\n').map(x => x.trim()).find(Boolean) || '').slice(0, 220);
      reason = firstLine;
    }
  }
  if (reason === analyse) reason = culpritName ? `${culpritName}${pageNum != null ? ` (Page ${pageNum})` : ''}` : '';
  return { analyse, reason };
}
function analyzeSuspectTraits(records) {
  const pageMinMax = new Map();
  for (let idx = 0; idx < records.length; idx++) {
    const r = records[idx];
    const rawName = String(r.nom || '').trim();
    const rawNoAcc = rawName.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const letters = foldMatch(rawName).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z]/g, '');
    const vowelsArr = [];
    const consArr = [];
    const freq = Object.create(null);
    let hasConsec = false;
    for (let j = 0; j < letters.length; j++) {
      const ch = letters[j];
      if ('aeiouy'.includes(ch)) vowelsArr.push(ch);
      else consArr.push(ch);
      freq[ch] = (freq[ch] || 0) + 1;
      if (j > 0 && letters[j - 1] === ch) hasConsec = true;
    }
    const repLetters = Object.keys(freq).filter(ch => freq[ch] >= 2);
    const lowerDesc = [...'gjpqy'].filter(ch => rawNoAcc.includes(ch));
    const anyDesc = [...'gjpqy'].filter(ch => letters.includes(ch));
    const uniqueLettersList = [...new Set(letters.split(''))].sort();
    const rawCodeVal = (r.fields && (r.fields.code || Object.entries(r.fields).find(([fk]) => /code/i.test(foldMatch(fk)))?.[1])) || '';
    const codeLetters = [...new Set(foldMatch(String(rawCodeVal)).replace(/[^a-z]/g, '').split('').filter(Boolean))].sort();
    const codeLettersInName = codeLetters.filter(ch => letters.includes(ch));
    r._idx = idx;
    r.rawNoAcc = rawNoAcc;
    r.letters = letters;
    r.spelling = letters.toUpperCase().split('').join('-');
    r.uniqueLettersList = uniqueLettersList;
    r.codeLetters = codeLetters;
    r.codeLettersInName = codeLettersInName;
    r.len = letters.length;
    r.vowelsArr = vowelsArr;
    r.vowelsCount = vowelsArr.length;
    r.consCount = consArr.length;
    r.hasConsecDouble = hasConsec;
    r.repLetters = repLetters;
    r.hasRepLetter = repLetters.length > 0;
    r.lowerDesc = lowerDesc;
    r.anyDesc = anyDesc;
    r.hasAccent = /[^\x00-\x7F]/.test(rawName);
    r.hasDash = /-/.test(rawName);

    const pInfo = pageMinMax.get(r.page_num);
    if (!pInfo) pageMinMax.set(r.page_num, { first: idx, last: idx });
    else pInfo.last = idx;
  }
  for (let idx = 0; idx < records.length; idx++) {
    const r = records[idx];
    const pInfo = pageMinMax.get(r.page_num);
    r.isFirstOnPage = !!(pInfo && pInfo.first === idx);
    r.isLastOnPage = !!(pInfo && pInfo.last === idx);
    r.prevIdx = idx > 0 ? idx - 1 : -1;
    r.nextIdx = idx + 1 < records.length ? idx + 1 : -1;
    r.prevOnPageIdx = (r.prevIdx >= 0 && records[r.prevIdx].page_num === r.page_num) ? r.prevIdx : -1;
    r.nextOnPageIdx = (r.nextIdx >= 0 && records[r.nextIdx].page_num === r.page_num) ? r.nextIdx : -1;
  }
}
function buildDynSuspectRecords(dyn) {
  const skipKeys = new Set(['id', 'index', 'page', 'page_num', 'ordre_page', 'nouvelle_ligne', 'nom', 'img', 'image_locale', 'badges', 'badgeGroups', 'champs']);
  const hasLineBreaks = hasDynLineBreaks(dyn);
  const hasRawPages = dynHasRawPages(dyn);
  const records = [];
  const lineByPage = new Map();
  const colInLineByPage = new Map();
  const richKeysSet = new Set();
  let minPage = Infinity, maxPage = 0;
  for (let k = 0; k < (dyn && dyn.suspects ? dyn.suspects.length : 0); k++) {
    const s = dyn.suspects[k] || {};
    const sid = String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`);
    const pageNum = s.page_num != null ? Number(s.page_num) : 1;
    if (pageNum < minPage) minPage = pageNum;
    if (pageNum > maxPage) maxPage = pageNum;
    let ln = lineByPage.get(pageNum) || 1;
    let col = (colInLineByPage.get(pageNum) || 0) + 1;
    if (s.nouvelle_ligne && lineByPage.has(pageNum)) {
      ln += 1;
      col = 1;
    }
    lineByPage.set(pageNum, ln);
    colInLineByPage.set(pageNum, col);

    const fields = {};
    if (s.champs && typeof s.champs === 'object') {
      for (const [ck, cv] of Object.entries(s.champs)) {
        if (cv && typeof cv === 'object' && (cv.type === 'photo' || cv.type === 'image' || cv.type === 'group')) continue;
        const val = (cv && typeof cv === 'object') ? cv.value : cv;
        if (val != null && String(val).trim() !== '') fields[ck] = String(val).trim();
      }
    }
    if (s.atelier) fields.atelier = String(s.atelier);
    if (s.poste) fields.poste = String(s.poste);
    if (s.anciennete != null) fields.anciennete = String(s.anciennete);
    if (s.code) fields.code = String(s.code);
    for (const [k2, v2] of Object.entries(s)) {
      if (skipKeys.has(k2) || v2 == null || v2 === '' || Array.isArray(v2)) continue;
      fields[k2] = String(v2);
    }
    for (const fk of Object.keys(fields)) richKeysSet.add(fk);
    const findFieldByRe = re => {
      for (const [fk, fv] of Object.entries(fields)) {
        if (re.test(foldMatch(fk)) && String(fv || '').trim()) return String(fv).trim();
      }
      return '';
    };
    const isCodeOrNum = v => {
      const t = String(v || '').trim();
      return !t || /^[\d\s\-_#.:/]+$/.test(t) || /^(?:code\s*[:#-]?\s*)?\d{3,}[-\s]?[a-z0-9]{1,3}$/i.test(t);
    };
    const fallbackTextField = Object.entries(fields).find(([fk, fv]) => {
      if (/code|page|ordre|index|ancien|age|num|id|photo|badge|img/i.test(foldMatch(fk))) return false;
      return typeof fv === 'string' && !isCodeOrNum(fv);
    })?.[1] || Object.values(fields).find(v => typeof v === 'string' && v.trim()) || '';
    const nomVal = String(
      s.nom || findFieldByRe(/^(?:prenom|first_?name)$/) || findFieldByRe(/^(?:nom|name|suspect)$/) || findFieldByRe(/prenom|nom_complet|nom_suspect/) || fields.champ_1 || fallbackTextField || ''
    ).replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '').trim();
    const badges = [...(s.badges || []), ...((s.badgeGroups || []).flat())]
      .filter(Boolean)
      .map(bg => baseName(String(bg)));
    const ordrePage = s.ordre_page != null ? s.ordre_page : (k + 1);
    records.push({ sid, nom: nomVal, nomNorm: foldMatch(nomVal), page_num: pageNum, ordre_page: ordrePage, line_num: ln, col_line: col, fields, badges });
  }
  analyzeSuspectTraits(records);
  return { records, hasLineBreaks, hasRawPages, richKeysSet, minPage, maxPage };
}
function buildClueItemsForBook(b, dyn) {
  const dynInds = (dyn && Array.isArray(dyn.indices)) ? dyn.indices : [];
  const bookClues = (b && Array.isArray(b.clues)) ? b.clues : [];
  const total = Math.max(dynInds.length, bookClues.length);
  const items = [];
  for (let i = 0; i < total; i++) {
    const ind = dynInds[i] || {};
    const bc = (ind.id != null ? bookClues.find(c => c && c.origId === ind.id) : null) || bookClues[i] || null;
    const indTitre = ind.titre || (bc && bc.titre) || `Indice ${i + 1}`;
    const indTexte = String((bc && bc.text && bc.text.trim()) || ind.texte || '').trim();
    const notesMerged = [
      ...(Array.isArray(ind.notes) ? ind.notes : []),
      ...(bc && bc.note && String(bc.note).trim() ? [String(bc.note).trim()] : [])
    ].filter(Boolean);
    items.push({ clueIndex: i + 1, titre: indTitre, texte: indTexte, notes: [...new Set(notesMerged)] });
  }
  return items;
}
function formatSuspectDetailedLine(r, records, hasLineBreaks, hasRawPages) {
  const posParts = [];
  if (hasRawPages || r.page_num > 1) posParts.push(`p${r.page_num}`);
  if (hasLineBreaks) posParts.push(`L${r.line_num} col${r.col_line}`);
  posParts.push(`#${r.ordre_page}`);
  const traits = [];
  if (r.len > 0) {
    traits.push(`ep=${r.spelling}`);
    traits.push(`lettres_uniques=[${(r.uniqueLettersList || []).map(x => x.toUpperCase()).join(',')}]`);
    traits.push(`len=${r.len}`);
    traits.push(`V=${r.vowelsCount}(${r.vowelsArr.join(',') || '-'})`);
    traits.push(`C=${r.consCount}`);
    traits.push(`rep=${r.hasRepLetter ? r.repLetters.join(',') : 'non'}`);
    traits.push(`consec=${r.hasConsecDouble ? 'oui' : 'non'}`);
    traits.push(`desc_min=${r.lowerDesc.length ? r.lowerDesc.join(',') : 'non'}`);
    if (r.hasAccent) traits.push('accent');
    if (r.hasDash) traits.push('tiret');
  }
  if (r.codeLetters && r.codeLetters.length) {
    traits.push(`code_lettres=[${r.codeLetters.map(x => x.toUpperCase()).join(',')}]`);
    traits.push(`code_dans_prenom=${r.codeLettersInName && r.codeLettersInName.length ? `OUI(${r.codeLettersInName.map(x => x.toUpperCase()).join(',')})` : 'NON(aucune)'}`);
  }
  const prv = r.prevOnPageIdx >= 0 ? records[r.prevOnPageIdx] : (r.prevIdx >= 0 ? records[r.prevIdx] : null);
  const nxt = r.nextOnPageIdx >= 0 ? records[r.nextOnPageIdx] : (r.nextIdx >= 0 ? records[r.nextIdx] : null);
  const prvTag = prv ? `prec=${prv.nom}[p${prv.page_num}#${prv.ordre_page},V=${prv.vowelsCount}(${prv.vowelsArr.join(',')}),len=${prv.len}]` : 'prec=(aucun)';
  const nxtTag = nxt ? `suivant=${nxt.nom}[p${nxt.page_num}#${nxt.ordre_page},V=${nxt.vowelsCount}(${nxt.vowelsArr.join(',')}),len=${nxt.len}]` : 'suivant=(aucun)';
  const fieldStr = Object.entries(r.fields || {}).map(([fk, fv]) => `${fk}=${fv}`).join(' ');
  const badgeStr = r.badges && r.badges.length ? ` badges=[${r.badges.join(',')}]` : '';
  return `[${r.sid}] ${r.nom} (${posParts.join(' ')}) | ${traits.join(' ')} | ${prvTag} ${nxtTag}${fieldStr ? ' | ' + fieldStr : ''}${badgeStr}`;
}
function cmpNum(actual, cond) {
  if (cond == null || Number.isNaN(actual)) return false;
  if (typeof cond === 'number') return actual === cond;
  if (cond.exact != null && actual !== Number(cond.exact)) return false;
  if (cond.min != null && actual < Number(cond.min)) return false;
  if (cond.max != null && actual > Number(cond.max)) return false;
  const val = cond.value != null ? Number(cond.value) : null;
  if (val == null || Number.isNaN(val)) return cond.exact != null || cond.min != null || cond.max != null;
  const rawCmp = cond.cmp || cond.operator || cond.comp || '';
  const fallbackOp = ['eq', 'ne', 'gt', 'gte', 'ge', 'lt', 'lte', 'le', '=', '==', '!=', '<>', '>', '>=', '<', '<='].includes(String(cond.op || '').toLowerCase()) ? cond.op : 'eq';
  const op = String(rawCmp || fallbackOp).toLowerCase();
  if (op === 'eq' || op === '=' || op === '==') return actual === val;
  if (op === 'ne' || op === '!=' || op === '<>') return actual !== val;
  if (op === 'gt' || op === '>') return actual > val;
  if (op === 'gte' || op === '>=' || op === 'ge') return actual >= val;
  if (op === 'lt' || op === '<') return actual < val;
  if (op === 'lte' || op === '<=' || op === 'le') return actual <= val;
  return false;
}
function normRuleOp(raw) {
  return String(raw || '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s\-]+/g, '_').trim();
}
function toArr(v) {
  if (Array.isArray(v)) return v;
  if (v == null || v === '') return [];
  return [v];
}
function pickTargetRecord(r, target, records) {
  const t = normRuleOp(target || 'self');
  if (!t || t === 'self') return r;
  if (t === 'next' || t === 'next_on_page') {
    const i = t === 'next_on_page' ? r.nextOnPageIdx : (r.nextOnPageIdx >= 0 ? r.nextOnPageIdx : r.nextIdx);
    return i >= 0 ? records[i] : null;
  }
  if (t === 'prev' || t === 'prev_on_page') {
    const i = t === 'prev_on_page' ? r.prevOnPageIdx : (r.prevOnPageIdx >= 0 ? r.prevOnPageIdx : r.prevIdx);
    return i >= 0 ? records[i] : null;
  }
  return r;
}
function evalRuleMatch(node, origRec, records) {
  if (!node || typeof node !== 'object') return true;
  const op = normRuleOp(node.op || node.type || '');
  if (op === 'and' || op === 'all') {
    const subs = Array.isArray(node.rules) ? node.rules : (Array.isArray(node.conditions) ? node.conditions : []);
    return subs.every(sub => evalRuleMatch(sub, origRec, records));
  }
  if (op === 'or' || op === 'any') {
    const subs = Array.isArray(node.rules) ? node.rules : (Array.isArray(node.conditions) ? node.conditions : []);
    return subs.some(sub => evalRuleMatch(sub, origRec, records));
  }
  if (op === 'not' || op === 'none') {
    const sub = node.rule || node.match || node.condition;
    return sub ? !evalRuleMatch(sub, origRec, records) : false;
  }
  const r = pickTargetRecord(origRec, node.target, records);
  if (!r) return false;
  const foldLettersArr = arr => toArr(arr).flatMap(x => String(x || '').split(/[\s,;]+/)).map(x => foldMatch(x).replace(/[^a-z]/g, '')).filter(Boolean);
  const rawArr = arr => toArr(arr).map(x => String(x || '').toLowerCase()).filter(Boolean);
  const expectBool = node.value !== undefined ? !!node.value : true;

  switch (op) {
    case 'name_in_fold': {
      const vals = new Set(toArr(node.values || node.value).map(v => foldMatch(v)).filter(Boolean));
      return vals.has(r.nomNorm);
    }
    case 'name_not_in_fold': {
      const vals = new Set(toArr(node.values || node.value).map(v => foldMatch(v)).filter(Boolean));
      return !vals.has(r.nomNorm);
    }
    case 'name_in_exact': {
      const vals = new Set(toArr(node.values || node.value).map(v => String(v || '').trim().toLowerCase()).filter(Boolean));
      return vals.has(String(r.nom || '').trim().toLowerCase());
    }
    case 'starts_with_vowel': {
      const isV = r.letters.length > 0 && 'aeiouy'.includes(r.letters[0]);
      return expectBool ? isV : !isV;
    }
    case 'starts_with_consonant': {
      const isC = r.letters.length > 0 && !'aeiouy'.includes(r.letters[0]);
      return expectBool ? isC : !isC;
    }
    case 'starts_with_letters': {
      const ls = foldLettersArr(node.letters || node.values || node.letter || node.value);
      return ls.some(p => r.letters.startsWith(p));
    }
    case 'forbids_starts_with': {
      const ls = foldLettersArr(node.letters || node.values || node.letter || node.value);
      return !ls.some(p => r.letters.startsWith(p));
    }
    case 'ends_with_vowel': {
      const isV = r.letters.length > 0 && 'aeiouy'.includes(r.letters[r.letters.length - 1]);
      return expectBool ? isV : !isV;
    }
    case 'ends_with_consonant': {
      const isC = r.letters.length > 0 && !'aeiouy'.includes(r.letters[r.letters.length - 1]);
      return expectBool ? isC : !isC;
    }
    case 'ends_with_letters': {
      const ls = foldLettersArr(node.letters || node.values || node.letter || node.value);
      return ls.some(p => r.letters.endsWith(p));
    }
    case 'forbids_ends_with':
    case 'not_ends_with':
    case 'not_ends_with_letters': {
      const ls = foldLettersArr(node.letters || node.values || node.letter || node.value);
      return !ls.some(p => r.letters.endsWith(p));
    }
    case 'len_cmp':
      return cmpNum(r.len, node);
    case 'vowels_cmp':
      return cmpNum(r.vowelsCount, node);
    case 'consonants_cmp':
      return cmpNum(r.consCount, node);
    case 'has_consecutive_double':
    case 'consecutive_double':
      return expectBool ? r.hasConsecDouble : !r.hasConsecDouble;
    case 'has_repeated_letter':
    case 'repeated_letter':
    case 'double_letter':
      return expectBool ? r.hasRepLetter : !r.hasRepLetter;
    case 'contains_any_letter': {
      const ls = foldLettersArr(node.letters || node.values || node.value).join('').split('');
      return ls.some(ch => r.letters.includes(ch));
    }
    case 'contains_all_letters': {
      const ls = foldLettersArr(node.letters || node.values || node.value).join('').split('');
      return ls.every(ch => r.letters.includes(ch));
    }
    case 'forbids_letters':
    case 'forbids_letters_fold':
    case 'no_letters':
    case 'exclude_letters': {
      const ls = foldLettersArr(node.letters || node.values || node.value).join('').split('');
      return !ls.some(ch => r.letters.includes(ch));
    }
    case 'forbids_lowercase_letters':
    case 'no_lowercase_letters': {
      const ls = rawArr(node.letters || node.values || node.value).join('').split('').filter(Boolean);
      return !ls.some(ch => r.rawNoAcc.includes(ch));
    }
    case 'contains_raw_chars': {
      const cs = rawArr(node.chars || node.letters || node.values || node.value).join('').split('').filter(Boolean);
      const low = String(r.nom || '').toLowerCase();
      return cs.some(ch => low.includes(ch));
    }
    case 'forbids_raw_chars': {
      const cs = rawArr(node.chars || node.letters || node.values || node.value).join('').split('').filter(Boolean);
      const low = String(r.nom || '').toLowerCase();
      return !cs.some(ch => low.includes(ch));
    }
    case 'has_accent':
      return expectBool ? r.hasAccent : !r.hasAccent;
    case 'has_hyphen':
    case 'has_dash':
      return expectBool ? r.hasDash : !r.hasDash;
    case 'contains_substring': {
      const sub = foldMatch(node.value || node.substring || '');
      return !!sub && r.nomNorm.includes(sub);
    }
    case 'forbids_substring': {
      const sub = foldMatch(node.value || node.substring || '');
      return !!sub && !r.nomNorm.includes(sub);
    }
    case 'regex_fold': {
      try { return new RegExp(String(node.pattern || ''), 'i').test(r.nomNorm); } catch (_) { return true; }
    }
    case 'regex_raw': {
      try { return new RegExp(String(node.pattern || ''), node.flags || '').test(String(r.nom || '')); } catch (_) { return true; }
    }
    case 'compare_neighbor': {
      const off = (node.offset === -1 || node.offset === 'prev') ? -1 : 1;
      const useSamePage = node.samePage !== false;
      const nIdx = off > 0 ? (useSamePage ? r.nextOnPageIdx : r.nextIdx) : (useSamePage ? r.prevOnPageIdx : r.prevIdx);
      if (nIdx < 0) return false;
      const nb = records[nIdx];
      const m = normRuleOp(node.metric || 'vowels');
      const cmp = normRuleOp(node.cmp || node.operator || node.comp || 'eq');
      const valOf = rec => {
        if (m === 'vowels' || m === 'voyelles' || m === 'v') return rec.vowelsCount;
        if (m === 'consonants' || m === 'consonnes' || m === 'c') return rec.consCount;
        if (m === 'len' || m === 'length' || m === 'longueur') return rec.len;
        if (m === 'first_letter') return rec.letters[0] || '';
        if (m === 'last_letter') return rec.letters[rec.letters.length - 1] || '';
        if (m === 'page') return rec.page_num;
        return rec.vowelsCount;
      };
      const a = valOf(r), bVal = valOf(nb);
      if (cmp === 'eq' || cmp === 'same' || cmp === '=') return a === bVal;
      if (cmp === 'ne' || cmp === 'diff' || cmp === '!=') return a !== bVal;
      if (cmp === 'gt' || cmp === '>') return a > bVal;
      if (cmp === 'gte' || cmp === '>=') return a >= bVal;
      if (cmp === 'lt' || cmp === '<') return a < bVal;
      if (cmp === 'lte' || cmp === '<=') return a <= bVal;
      return false;
    }
    case 'page_in': {
      const set = new Set(toArr(node.values || node.value).map(Number));
      return set.has(r.page_num);
    }
    case 'page_not_in': {
      const set = new Set(toArr(node.values || node.value).map(Number));
      return !set.has(r.page_num);
    }
    case 'page_cmp':
      return cmpNum(r.page_num, node);
    case 'page_parity': {
      const isEven = r.page_num % 2 === 0;
      return normRuleOp(node.value) === 'even' ? isEven : !isEven;
    }
    case 'ordre_cmp':
    case 'rank_cmp':
      return cmpNum(Number(r.ordre_page), node);
    case 'ordre_parity': {
      const isEven = Number(r.ordre_page) % 2 === 0;
      return normRuleOp(node.value) === 'even' ? isEven : !isEven;
    }
    case 'is_first_on_page':
      return expectBool ? r.isFirstOnPage : !r.isFirstOnPage;
    case 'is_last_on_page':
      return expectBool ? r.isLastOnPage : !r.isLastOnPage;
    case 'line_cmp':
      return cmpNum(r.line_num, node);
    case 'col_cmp':
      return cmpNum(r.col_line, node);
    case 'field_equals': {
      const fKey = Object.keys(r.fields || {}).find(k => foldMatch(k) === foldMatch(node.field || ''));
      if (!fKey) return false;
      return foldMatch(r.fields[fKey]) === foldMatch(node.value || '');
    }
    case 'field_not_equals': {
      const fKey = Object.keys(r.fields || {}).find(k => foldMatch(k) === foldMatch(node.field || ''));
      if (!fKey) return true;
      return foldMatch(r.fields[fKey]) !== foldMatch(node.value || '');
    }
    case 'field_contains': {
      const fKey = Object.keys(r.fields || {}).find(k => foldMatch(k) === foldMatch(node.field || ''));
      if (!fKey) return false;
      return foldMatch(r.fields[fKey]).includes(foldMatch(node.value || ''));
    }
    case 'field_num_cmp': {
      const fKey = Object.keys(r.fields || {}).find(k => foldMatch(k) === foldMatch(node.field || ''));
      if (!fKey) return false;
      const num = parseFloat(String(r.fields[fKey]).replace(',', '.').replace(/[^\d.-]/g, ''));
      return cmpNum(num, node);
    }
    case 'code_letter_in_name': {
      const cls = r.codeLetters || [];
      if (!cls.length) return true;
      const hasIn = (r.codeLettersInName || []).length > 0;
      return expectBool ? hasIn : !hasIn;
    }
    case 'all_code_letters_in_name': {
      const cls = r.codeLetters || [];
      if (!cls.length) return true;
      const allIn = (r.codeLettersInName || []).length === cls.length;
      return expectBool ? allIn : !allIn;
    }
    case 'has_badge': {
      const vals = toArr(node.values || node.value).map(v => foldMatch(v)).filter(Boolean);
      const bNorm = (r.badges || []).map(x => foldMatch(x));
      return vals.some(v => bNorm.some(bx => bx.includes(v)));
    }
    case 'forbids_badge': {
      const vals = toArr(node.values || node.value).map(v => foldMatch(v)).filter(Boolean);
      const bNorm = (r.badges || []).map(x => foldMatch(x));
      return !vals.some(v => bNorm.some(bx => bx.includes(v)));
    }
    default:
      return true;
  }
}
function evaluateSingleRuleSet(records, rules) {
  const validRules = (Array.isArray(rules) ? rules : []).filter(r => r && typeof r === 'object' && r.match);
  if (!validRules.length) return { survivors: [], logs: [], rulePassSets: [] };
  let active = records.map((_, i) => i);
  const logs = [];
  const rulePassSets = [];
  for (let ri = 0; ri < validRules.length; ri++) {
    const rule = validRules[ri];
    const scope = normRuleOp(rule.scope || 'suspect');
    const lbl = String(rule.label || `Règle ${ri + 1}${rule.clueIndex ? ` (Indice ${rule.clueIndex})` : ''}`);
    const passSet = new Set();
    if (scope === 'exclude_page_if_any_suspect' || scope === 'require_page_if_any_suspect') {
      const hitPages = new Set();
      for (let i = 0; i < records.length; i++) {
        if (evalRuleMatch(rule.match, records[i], records)) hitPages.add(records[i].page_num);
      }
      const keepHit = scope === 'require_page_if_any_suspect';
      for (let i = 0; i < records.length; i++) {
        const has = hitPages.has(records[i].page_num);
        if (keepHit ? has : !has) passSet.add(i);
      }
      const before = active.length;
      active = active.filter(i => passSet.has(i));
      logs.push(`${lbl} [${hitPages.size} page(s) ${keepHit ? 'retenue(s)' : 'éliminée(s)'}] : ${before} → ${active.length}`);
    } else if (scope === 'exclude_line_if_any_suspect' || scope === 'require_line_if_any_suspect') {
      const hitLines = new Set();
      for (let i = 0; i < records.length; i++) {
        if (evalRuleMatch(rule.match, records[i], records)) hitLines.add(`${records[i].page_num}_${records[i].line_num}`);
      }
      const keepHit = scope === 'require_line_if_any_suspect';
      for (let i = 0; i < records.length; i++) {
        const has = hitLines.has(`${records[i].page_num}_${records[i].line_num}`);
        if (keepHit ? has : !has) passSet.add(i);
      }
      const before = active.length;
      active = active.filter(i => passSet.has(i));
      logs.push(`${lbl} [${hitLines.size} ligne(s) ${keepHit ? 'retenue(s)' : 'éliminée(s)'}] : ${before} → ${active.length}`);
    } else {
      const exclude = scope === 'exclude_suspect' || scope === 'exclude';
      for (let i = 0; i < records.length; i++) {
        const hit = evalRuleMatch(rule.match, records[i], records);
        if (exclude ? !hit : hit) passSet.add(i);
      }
      const before = active.length;
      active = active.filter(i => passSet.has(i));
      logs.push(`${lbl} : ${before} → ${active.length}`);
    }
    rulePassSets.push({ lbl, passSet });
  }
  return { survivors: active.map(i => records[i]), logs, rulePassSets };
}
function cloneMutateRuleOp(rules, mutateFn) {
  return JSON.parse(JSON.stringify(rules), (k, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && v.op) return mutateFn(v) || v;
    return v;
  });
}
function applyDeclarativeRules(records, rawRules) {
  const baseRules = (Array.isArray(rawRules) ? rawRules : []).filter(r => r && typeof r === 'object' && r.match);
  if (!baseRules.length) return { mode: 'none', survivors: [], logs: [], effectiveRules: [] };

  const strict = evaluateSingleRuleSet(records, baseRules);
  if (strict.survivors.length >= 1 && strict.survivors.length <= 160) {
    return { mode: 'strict', survivors: strict.survivors, logs: strict.logs, effectiveRules: baseRules };
  }

  // Si strict donne 0 ou trop large : tester des variantes sémantiques fréquentes (lettre double vs répétée, g/j/p/q/y minuscules vs toutes casses, voisin même page vs page suivante)
  const variants = [];
  const hasConsecOrRep = JSON.stringify(baseRules).includes('consecutive_double') || JSON.stringify(baseRules).includes('repeated_letter') || JSON.stringify(baseRules).includes('double_letter');
  if (hasConsecOrRep) {
    variants.push({
      tag: 'variante « lettre répétée dans le prénom »',
      rules: cloneMutateRuleOp(baseRules, n => {
        const op = normRuleOp(n.op);
        if (op === 'has_consecutive_double' || op === 'consecutive_double') return { ...n, op: 'has_repeated_letter' };
        return n;
      })
    });
    variants.push({
      tag: 'variante « double consécutive stricte »',
      rules: cloneMutateRuleOp(baseRules, n => {
        const op = normRuleOp(n.op);
        if (op === 'has_repeated_letter' || op === 'repeated_letter' || op === 'double_letter') return { ...n, op: 'has_consecutive_double' };
        return n;
      })
    });
  }
  if (JSON.stringify(baseRules).includes('forbids_letters')) {
    variants.push({
      tag: 'variante « descendantes en minuscules uniquement »',
      rules: cloneMutateRuleOp(baseRules, n => {
        const op = normRuleOp(n.op);
        if (op === 'forbids_letters' || op === 'forbids_letters_fold') return { ...n, op: 'forbids_lowercase_letters' };
        return n;
      })
    });
    if (hasConsecOrRep) {
      variants.push({
        tag: 'variante « lettre répétée + descendantes en minuscules »',
        rules: cloneMutateRuleOp(baseRules, n => {
          const op = normRuleOp(n.op);
          if (op === 'has_consecutive_double' || op === 'consecutive_double') return { ...n, op: 'has_repeated_letter' };
          if (op === 'forbids_letters' || op === 'forbids_letters_fold') return { ...n, op: 'forbids_lowercase_letters' };
          return n;
        })
      });
    }
  }
  if (JSON.stringify(baseRules).includes('compare_neighbor')) {
    variants.push({
      tag: 'variante « voisin sur page suivante inclus »',
      rules: cloneMutateRuleOp(baseRules, n => {
        if (normRuleOp(n.op) === 'compare_neighbor') return { ...n, samePage: false };
        return n;
      })
    });
  }

  let bestVar = null;
  for (const v of variants) {
    const res = evaluateSingleRuleSet(records, v.rules);
    if (res.survivors.length >= 1 && res.survivors.length <= 160) {
      if (!bestVar || res.survivors.length < bestVar.survivors.length) {
        bestVar = { mode: 'variant', tag: v.tag, survivors: res.survivors, logs: [`(${v.tag})`, ...res.logs], effectiveRules: v.rules };
      }
    }
  }
  if (bestVar) return bestVar;

  // Sinon, si strict === 0 : classer par nombre maximum de règles satisfaites (N-1, etc.)
  if (strict.survivors.length === 0 && strict.rulePassSets.length > 1) {
    const scores = new Int16Array(records.length);
    for (const rp of strict.rulePassSets) {
      for (const idx of rp.passSet) scores[idx]++;
    }
    let maxS = 0;
    for (let i = 0; i < scores.length; i++) if (scores[i] > maxS) maxS = scores[i];
    if (maxS > 0) {
      const top = [];
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] === maxS) top.push(records[i]);
      }
      const thresh = top.length < 3 ? Math.max(1, maxS - 1) : maxS;
      const pool = [];
      for (let i = 0; i < scores.length; i++) {
        if (scores[i] >= thresh) pool.push(records[i]);
        if (pool.length >= 60) break;
      }
      return {
        mode: 'near_match',
        survivors: pool,
        logs: [...strict.logs, `Aucun suspect ne valide 100 % des règles ; sélection des ${pool.length} meilleur(s) candidat(s) (${thresh}/${strict.rulePassSets.length} règles validées).`],
        effectiveRules: baseRules
      };
    }
  }
  return { mode: strict.survivors.length > 160 ? 'too_many' : 'none', survivors: strict.survivors, logs: strict.logs, effectiveRules: baseRules };
}
function findViolatedRuleObjectsForRecord(rec, records, rules) {
  const validRules = (Array.isArray(rules) ? rules : []).filter(r => r && typeof r === 'object' && r.match);
  if (!rec || !validRules.length) return [];
  const violations = [];
  for (let ri = 0; ri < validRules.length; ri++) {
    const rule = validRules[ri];
    const scope = normRuleOp(rule.scope || 'suspect');
    const lbl = String(rule.label || `Règle ${ri + 1}${rule.clueIndex ? ` (Indice ${rule.clueIndex})` : ''}`);
    if (scope === 'exclude_page_if_any_suspect' || scope === 'require_page_if_any_suspect') {
      const hasHitOnPage = records.some(x => x.page_num === rec.page_num && evalRuleMatch(rule.match, x, records));
      const keepHit = scope === 'require_page_if_any_suspect';
      if (keepHit ? !hasHitOnPage : hasHitOnPage) {
        violations.push({
          rule,
          label: lbl,
          detail: keepHit
            ? `${lbl} (page ${rec.page_num} sans suspect requis)`
            : `${lbl} (page ${rec.page_num} éliminée par un suspect de la page)`
        });
      }
    } else if (scope === 'exclude_line_if_any_suspect' || scope === 'require_line_if_any_suspect') {
      const hasHitOnLine = records.some(x => x.page_num === rec.page_num && x.line_num === rec.line_num && evalRuleMatch(rule.match, x, records));
      const keepHit = scope === 'require_line_if_any_suspect';
      if (keepHit ? !hasHitOnLine : hasHitOnLine) {
        violations.push({
          rule,
          label: lbl,
          detail: keepHit
            ? `${lbl} (ligne ${rec.line_num} p${rec.page_num} sans suspect requis)`
            : `${lbl} (ligne ${rec.line_num} p${rec.page_num} éliminée)`
        });
      }
    } else {
      const exclude = scope === 'exclude_suspect' || scope === 'exclude';
      const hit = evalRuleMatch(rule.match, rec, records);
      if (exclude ? hit : !hit) {
        violations.push({
          rule,
          label: lbl,
          detail: `${lbl} (non respecté par ${rec.nom})`
        });
      }
    }
  }
  return violations;
}
function findViolatedRulesForRecord(rec, records, rules) {
  return findViolatedRuleObjectsForRecord(rec, records, rules).map(v => v.detail);
}
function describeViolatedRuleClause(rule, rec, records, clueItems) {
  if (!rule || !rule.match || !rec) return '';
  const scope = normRuleOp(rule.scope || 'suspect');
  const m = rule.match;
  const op = normRuleOp(m.op || m.type || '');
  if (scope === 'exclude_page_if_any_suspect') {
    const hits = records.filter(x => x.page_num === rec.page_num && evalRuleMatch(m, x, records));
    const names = [...new Set(hits.map(x => x.nom))].slice(0, 3).join(', ');
    if (op === 'name_in_fold' && names) {
      return `la page ${rec.page_num} contient « ${names} », ce qui élimine toute la page`;
    }
    if (op === 'contains_raw_chars') {
      const chs = (m.chars || m.letters || []).join(', ');
      return names
        ? `la page ${rec.page_num} contient « ${names} » (avec « ${chs} »), ce qui élimine toute la page`
        : `la page ${rec.page_num} contient un prénom portant « ${chs} »`;
    }
    return names
      ? `la page ${rec.page_num} est éliminée à cause de « ${names} »`
      : `la page ${rec.page_num} est éliminée par un indice`;
  }
  if (scope === 'require_page_if_any_suspect') {
    return `la page ${rec.page_num} ne contient aucun suspect requis par un indice`;
  }
  if (scope === 'exclude_line_if_any_suspect') {
    return `sa ligne (p. ${rec.page_num}) est éliminée par un indice`;
  }
  if (op === 'compare_neighbor') {
    const off = (m.offset === -1 || m.offset === 'prev') ? -1 : 1;
    const useSamePage = m.samePage !== false;
    const nIdx = off > 0 ? (useSamePage ? rec.nextOnPageIdx : rec.nextIdx) : (useSamePage ? rec.prevOnPageIdx : rec.prevIdx);
    const nb = nIdx >= 0 ? records[nIdx] : null;
    const dirTxt = off > 0 ? 'qui suit' : 'qui précède';
    const metric = normRuleOp(m.metric || 'vowels');
    const cmp = normRuleOp(m.cmp || m.operator || m.comp || 'eq');
    if (!nb) return `il n’y a aucun prénom ${dirTxt} sur la page ${rec.page_num}`;
    if ((metric === 'vowels' || metric === 'voyelles' || metric === 'v') && cmp === 'eq') {
      return `le prénom ${dirTxt} (${nb.nom}) n’a pas le même nombre de voyelles (${rec.vowelsCount} contre ${nb.vowelsCount})`;
    }
    return `le prénom ${dirTxt} (${nb.nom}) contredit la règle de voisinage`;
  }
  if (op === 'forbids_lowercase_letters' || op === 'forbids_letters' || op === 'forbids_letters_fold' || op === 'no_letters' || op === 'exclude_letters') {
    const isFolded = op !== 'forbids_lowercase_letters';
    const src = isFolded ? rec.letters : rec.rawNoAcc;
    const ruleLs = toArr(m.letters || m.values || m.value).flatMap(x => String(x || '').split(/[\s,;]+/)).map(x => isFolded ? foldMatch(x).replace(/[^a-z]/g, '') : String(x).toLowerCase()).join('').split('').filter(Boolean);
    const checkSet = ruleLs.length ? [...new Set(ruleLs)] : [...'gjpqy'];
    const bad = checkSet.filter(ch => src.includes(ch));
    if (bad.length) {
      const isDesc = checkSet.length === 5 && checkSet.every(ch => 'gjpqy'.includes(ch));
      return isDesc
        ? `son prénom contient la lettre « ${bad.join(', ')} » qui descend sous la ligne`
        : `son prénom contient la lettre interdite « ${bad.map(x => x.toUpperCase()).join(', ')} »`;
    }
    return `son prénom contient une lettre interdite par un indice`;
  }
  if (op === 'code_letter_in_name' || op === 'all_code_letters_in_name') {
    const expectBool = m.value !== undefined ? !!m.value : true;
    const cls = (rec.codeLetters || []).map(x => x.toUpperCase()).join(', ');
    const inCls = (rec.codeLettersInName || []).map(x => x.toUpperCase()).join(', ');
    if (!expectBool && inCls) {
      return `la lettre de son code d’accès (${inCls}) apparaît dans son prénom « ${rec.nom} »`;
    }
    if (expectBool && cls) {
      return `aucune lettre de son code d’accès (${cls}) n’apparaît dans son prénom « ${rec.nom} »`;
    }
    return `la règle entre son code d’accès et son prénom n’est pas respectée`;
  }
  if (op === 'has_repeated_letter' || op === 'repeated_letter' || op === 'double_letter') {
    return `aucune lettre n’apparaît au moins deux fois dans son prénom`;
  }
  if (op === 'has_consecutive_double' || op === 'consecutive_double') {
    return `son prénom ne contient pas deux lettres identiques côte à côte`;
  }
  if (op === 'starts_with_consonant') return `son prénom ne commence pas par une consonne`;
  if (op === 'starts_with_vowel') return `son prénom ne commence pas par une voyelle`;
  if (op === 'forbids_ends_with' || op === 'not_ends_with') {
    return `son prénom se termine par « ${rec.nom.slice(-1)} »`;
  }
  if (op === 'ends_with_letters') return `son prénom ne se termine pas par la lettre attendue`;
  if (op === 'len_cmp') {
    const cmpFr = { gte: 'au moins', lte: 'au plus', eq: 'exactement', gt: 'plus de', lt: 'moins de' }[normRuleOp(m.cmp || 'eq')] || '';
    return `son prénom compte ${rec.len} lettre(s) alors qu’un indice demande ${cmpFr} ${m.value} lettres`.replace(/\s+/g, ' ');
  }
  if (op === 'contains_any_letter') {
    const ls = toArr(m.letters || m.values || m.value).map(x => String(x).toUpperCase()).join(', ');
    return `son prénom ne contient aucune des lettres requises (${ls})`;
  }
  if (op === 'contains_all_letters') {
    const ls = toArr(m.letters || m.values || m.value).flatMap(x => String(x || '').split(/[\s,;]+/)).map(x => foldMatch(x).replace(/[^a-z]/g, '')).join('').split('').filter(Boolean);
    const miss = ls.filter(ch => !rec.letters.includes(ch)).map(x => x.toUpperCase());
    return `il manque la lettre « ${miss.join(', ') || ls.map(x => x.toUpperCase()).join(', ')} » dans son prénom`;
  }
  const ci = (clueItems || []).find(c => c.clueIndex === rule.clueIndex);
  if (ci && ci.texte) {
    const ex = ci.texte.slice(0, 110).replace(/\s+/g, ' ').trim();
    return `il est éliminé par l’indice ${ci.clueIndex} (« ${ex}${ci.texte.length > 110 ? '…' : ''} »)`;
  }
  return `il ne respecte pas l’un des indices de l’enquête`;
}
function findGuessRecord(vals, records, sc) {
  if (!Array.isArray(vals) || !vals.length || !Array.isArray(records) || !records.length) {
    return { rec: null, sameNameDiffPage: false, suggestions: [], totalScanned: Array.isArray(records) ? records.length : 0 };
  }
  const fields = (sc && Array.isArray(sc.fields)) ? sc.fields : [];
  let nameIdx = fields.findIndex(f => /prenom|nom|name/i.test(foldMatch(f)));
  if (nameIdx < 0) nameIdx = 0;
  const pageIdx = fields.findIndex(f => /page/i.test(foldMatch(f)));
  const isPageLike = v => /^\s*(?:p\.?|page\s*)?\d+\s*$/i.test(String(v || '').trim());
  const normCodeVal = v => foldMatch(String(v || '').replace(/^\s*(?:code|id|n°|num(?:ero)?)\s*[:#-]?\s*/i, '')).replace(/[^a-z0-9]/g, '');
  const cleanTokens = v => foldMatch(v).replace(/[^a-z0-9]+/g, ' ').trim();
  const hasWord = (hay, needle) => {
    if (!hay || !needle) return false;
    return (` ${hay} `).includes(` ${needle} `);
  };
  const editDist = (a, b) => {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    if (Math.abs(m - n) > 3) return Math.abs(m - n);
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    return prev[n];
  };

  const guessNameRaw = String(vals[nameIdx] != null ? vals[nameIdx] : (vals[0] || '')).trim();
  const guessNameNorm = foldMatch(guessNameRaw);
  const guessNameClean = cleanTokens(guessNameRaw);
  const guessPageRaw = pageIdx >= 0 ? String(vals[pageIdx] || '').trim() : '';
  const guessPageNum = (guessPageRaw && isPageLike(guessPageRaw)) ? parseInt(guessPageRaw.match(/\d+/)[0], 10) : null;
  const extraVals = vals
    .map((v, i) => ({ i, raw: String(v || '').trim(), norm: foldMatch(v), code: normCodeVal(v), lbl: foldMatch(fields[i] || '') }))
    .filter(x => x.raw && x.i !== nameIdx && !(x.i === pageIdx && guessPageNum != null));

  const recFieldVals = r => Object.values(r.fields || {}).map(fv => String(fv || '').trim()).filter(Boolean);
  const recMatchesCode = (r, gCode) => {
    if (!gCode || gCode.length < 3) return false;
    if (normCodeVal(r.sid) === gCode) return true;
    return recFieldVals(r).some(fv => {
      const fc = normCodeVal(fv);
      return fc === gCode || (gCode.length >= 4 && fc.includes(gCode));
    });
  };
  const recHasNameInAnyField = (r, targetNorm, targetClean) => {
    if (!targetNorm) return false;
    for (const fv of recFieldVals(r)) {
      if (foldMatch(fv) === targetNorm) return true;
      if (targetClean && cleanTokens(fv) === targetClean) return true;
    }
    return false;
  };
  const disambiguate = matches => {
    if (!matches.length) return { rec: null, sameNameDiffPage: false };
    if (guessPageNum != null) {
      const exactPg = matches.find(r => Number(r.page_num) === guessPageNum);
      if (exactPg) return { rec: exactPg, sameNameDiffPage: false };
      return { rec: null, sameNameDiffPage: true };
    }
    for (const ev of extraVals) {
      if (ev.code && ev.code.length >= 3) {
        const hitC = matches.find(r => recMatchesCode(r, ev.code));
        if (hitC) return { rec: hitC, sameNameDiffPage: false };
      }
      const hitF = matches.find(r => recFieldVals(r).some(fv => foldMatch(fv) === ev.norm));
      if (hitF) return { rec: hitF, sameNameDiffPage: false };
    }
    return { rec: matches[0], sameNameDiffPage: false };
  };

  if (guessNameNorm) {
    // 1. Exact normalized name match
    const exact = records.filter(r => r.nomNorm === guessNameNorm);
    if (exact.length) {
      const d = disambiguate(exact);
      if (d.rec || d.sameNameDiffPage) return d;
    }
    // 2. Cleaned alphanumeric token exact match (ignores punctuation/zero-width/separators)
    if (guessNameClean) {
      const tokExact = records.filter(r => cleanTokens(r.nom) === guessNameClean);
      if (tokExact.length) {
        const d = disambiguate(tokExact);
        if (d.rec || d.sameNameDiffPage) return d;
      }
    }
  }

  // 3. Unique code/ID match (e.g. "64569-X") even if name field differed/had a typo/prefix
  for (const ev of extraVals) {
    if (!ev.code || ev.code.length < 4 || !/\d/.test(ev.code)) continue;
    const codeHits = records.filter(r => recMatchesCode(r, ev.code));
    if (codeHits.length === 1) return { rec: codeHits[0], sameNameDiffPage: false };
    if (codeHits.length > 1 && guessNameClean) {
      const best = codeHits.find(r => hasWord(cleanTokens(r.nom), guessNameClean) || recHasNameInAnyField(r, guessNameNorm, guessNameClean));
      if (best) return { rec: best, sameNameDiffPage: false };
    }
  }

  if (guessNameNorm) {
    // 4. Exact match in any other field (in case nomVal picked the wrong field)
    const fieldExact = records.filter(r => recHasNameInAnyField(r, guessNameNorm, guessNameClean));
    if (fieldExact.length) {
      const d = disambiguate(fieldExact);
      if (d.rec || d.sameNameDiffPage) return d;
    }
    // 5. Whole-word match inside nom or any field (e.g. "Lutin Jarle", "12. Jarle", "Jarle · Confiserie")
    if (guessNameClean && guessNameClean.length >= 2) {
      const wordHits = records.filter(r => {
        const rc = cleanTokens(r.nom);
        if (hasWord(rc, guessNameClean)) return true;
        if (rc.length >= 3 && hasWord(guessNameClean, rc)) return true;
        return recFieldVals(r).some(fv => hasWord(cleanTokens(fv), guessNameClean));
      });
      if (wordHits.length) {
        const d = disambiguate(wordHits);
        if (d.rec || d.sameNameDiffPage) return d;
      }
    }
    // 6. Substring fallback if the guess is unique and >= 3 chars
    if (guessNameClean && guessNameClean.length >= 3) {
      const subHits = records.filter(r => {
        const rc = cleanTokens(r.nom);
        return rc.includes(guessNameClean) || recFieldVals(r).some(fv => cleanTokens(fv).includes(guessNameClean));
      });
      if (subHits.length === 1) return { rec: subHits[0], sameNameDiffPage: false };
      if (subHits.length > 1) {
        const d = disambiguate(subHits);
        if (d.rec) return d;
      }
    }
  }

  // 7. In case user swapped field order (name placed in another input)
  for (const ev of extraVals) {
    if (!ev.norm || /^\d+$/.test(ev.norm) || ev.norm.length < 3) continue;
    const altHits = records.filter(r => r.nomNorm === ev.norm);
    if (altHits.length === 1) return { rec: altHits[0], sameNameDiffPage: false };
  }

  // 8. Fuzzy typo tolerance (only if unambiguous or confirmed by code/page)
  const scored = [];
  if (guessNameClean && guessNameClean.length >= 3) {
    const maxDist = guessNameClean.length >= 7 ? 2 : 1;
    for (const r of records) {
      const rc = cleanTokens(r.nom);
      if (!rc) continue;
      const d = editDist(guessNameClean, rc);
      if (d <= 3) scored.push({ r, d });
    }
    scored.sort((a, b) => a.d - b.d);
    const close = scored.filter(x => x.d <= maxDist).map(x => x.r);
    if (close.length === 1) return { rec: close[0], sameNameDiffPage: false };
    if (close.length > 1 && (guessPageNum != null || extraVals.length)) {
      const d = disambiguate(close);
      if (d.rec) return d;
    }
  }

  const suggestions = [...new Set(scored.slice(0, 6).map(x => x.r.nom).filter(Boolean))];
  return { rec: null, sameNameDiffPage: false, suggestions, totalScanned: records.length };
}
async function collectClueAuditPayload(b, dyn, clueItems, extraSuspectSid = '', opts = {}) {
  const compact = !!(opts && opts.compact);
  const maxImages = compact ? 18 : 28;
  const maxTotalB64 = compact ? 2.4 * 1024 * 1024 : 4.8 * 1024 * 1024;
  const visMaxDim = compact ? 640 : 860;
  const visQuality = compact ? 0.68 : 0.78;
  const visMaxBytes = compact ? 90000 : 170000;
  const thumbMaxDim = compact ? 260 : 360;
  const thumbMaxBytes = compact ? 28000 : 45000;

  const images = [];
  const seenImgs = new Map();
  let totalB64 = 0;
  const addImg = async (ref, maxDim = visMaxDim, quality = visQuality, maxBytes = visMaxBytes) => {
    if (!ref) return 0;
    const raw = /^data:|^blob:|^https?:/i.test(ref) ? ref : (dynAssetUrl(dyn, ref) || '');
    if (!raw) return 0;
    if (seenImgs.has(raw)) return seenImgs.get(raw);
    if (images.length >= maxImages) return 0;
    const shrunk = await shrinkDataUrlForAi(raw, maxDim, quality, maxBytes);
    const inline = dataUrlToInlineImage(shrunk);
    if (!inline || totalB64 + inline.data.length > maxTotalB64) return 0;
    totalB64 += inline.data.length;
    images.push(inline);
    const num = images.length;
    seenImgs.set(raw, num);
    return num;
  };

  let portraitNum = 0;
  const badgeImgNums = [];
  if (extraSuspectSid && dyn && Array.isArray(dyn.suspects)) {
    const rawS = dyn.suspects.find((s, k) => String(s && s.id != null ? s.id : `${(s && s.page_num) || 1}_${k + 1}`) === String(extraSuspectSid));
    if (rawS) {
      const ref = rawS.img || rawS.image_locale || rawS.photo || '';
      if (ref) portraitNum = await addImg(ref, compact ? 480 : 640, compact ? 0.75 : 0.82, compact ? 95000 : 160000);
      const rawBadges = [...(rawS.badges || []), ...((rawS.badgeGroups || []).flat())].filter(Boolean);
      for (const bg of rawBadges.slice(0, 4)) {
        const bn = await addImg(bg, 180, 0.8, 28000);
        if (bn) badgeImgNums.push({ label: baseName(String(bg)), num: bn });
      }
    }
  }

  const dynInds = Array.isArray(dyn && dyn.indices) ? dyn.indices : [];
  const bookClues = Array.isArray(b && b.clues) ? b.clues : [];
  const clueBlocks = [];
  const missingVisualClues = [];
  for (let i = 0; i < clueItems.length; i++) {
    const ci = clueItems[i];
    const ind = dynInds[i] || {};
    const bc = (ind.id != null ? bookClues.find(c => c && c.origId === ind.id) : null) || bookClues[i] || null;
    const lines = [`--- ${ci.titre} ---`];
    if (ci.texte) lines.push(ci.texte);
    if (ci.notes && ci.notes.length) lines.push('Notes: ' + ci.notes.join(' | '));

    const visRef = ind.visuel || (bc && (bc.visuel || bc.img)) || '';
    const vn = await addImg(visRef);
    if (vn) lines.push(`[Image jointe n°${vn} : visuel complet de l’indice ${ci.clueIndex}]`);
    else if (visRef) missingVisualClues.push(ci.clueIndex);

    if (bc && bc.img && bc.img !== ind.visuel && bc.img !== bc.visuel) {
      const extraVn = await addImg(bc.img);
      if (extraVn) lines.push(`[Image jointe n°${extraVn} : image ajoutée à l’indice ${ci.clueIndex}]`);
    }

    const indImgs = (Array.isArray(ind.images) && ind.images.length) ? ind.images : ((bc && Array.isArray(bc.items)) ? bc.items : []);
    if (indImgs.length) {
      const lbls = [];
      for (const im of indImgs) {
        const imRef = im.src || im.img || im.fichier || '';
        const n = (!vn && imRef) ? await addImg(imRef, thumbMaxDim, 0.76, thumbMaxBytes) : 0;
        const lbl = String(im.label || '').trim();
        const tag = `${lbl}${n ? ` [Img n°${n}]` : ''}${im.actif ? ' [ACTIF]' : ''}`.trim();
        if (tag) lbls.push(tag);
      }
      if (lbls.length) lines.push('Éléments visuels: ' + lbls.join(', '));
    }

    const cdp = ind.coup_de_pouce || (bc && bc.cdp) || null;
    if (cdp) {
      if (cdp.texte) lines.push(`[Coup de pouce] ${cdp.texte}`);
      const cdpVisRef = cdp.visuel || cdp.img || '';
      const cv = await addImg(cdpVisRef);
      if (cv) lines.push(`[Image jointe n°${cv} : visuel complet du coup de pouce ${ci.clueIndex}]`);
      if (Array.isArray(cdp.images) && cdp.images.length) {
        const cdpLbls = [];
        for (const im of cdp.images) {
          const imRef = im.src || im.img || im.fichier || '';
          const n = (!cv && imRef) ? await addImg(imRef, thumbMaxDim, 0.76, thumbMaxBytes) : 0;
          const lbl = String(im.label || '').trim();
          const tag = `${lbl}${n ? ` [Img n°${n}]` : ''}${im.actif ? ' [ACTIF]' : ''}`.trim();
          if (tag) cdpLbls.push(tag);
        }
        if (cdpLbls.length) lines.push('[Coup de pouce éléments] ' + cdpLbls.join(', '));
      }
    }
    clueBlocks.push(lines.join('\n'));
  }
  return { clueBlocks, images, portraitNum, badgeImgNums, missingVisualClues, totalB64 };
}

function buildVerificationContextLines(rec, records, hasLineBreaks, hasRawPages) {
  const lines = [];
  const pageCounts = new Map();
  const globalFieldFreq = new Map();
  const pageFieldFreq = new Map();
  const homonyms = [];
  for (const x of records) {
    pageCounts.set(x.page_num, (pageCounts.get(x.page_num) || 0) + 1);
    if (x.nomNorm === rec.nomNorm) homonyms.push(x);
    for (const [fk, fv] of Object.entries(x.fields || {})) {
      const val = String(fv || '').trim();
      if (!val) continue;
      if (!globalFieldFreq.has(fk)) globalFieldFreq.set(fk, new Map());
      const gm = globalFieldFreq.get(fk);
      gm.set(val, (gm.get(val) || 0) + 1);
      if (x.page_num === rec.page_num) {
        if (!pageFieldFreq.has(fk)) pageFieldFreq.set(fk, new Map());
        const pm = pageFieldFreq.get(fk);
        pm.set(val, (pm.get(val) || 0) + 1);
      }
    }
  }

  const pageSummary = [...pageCounts.entries()].sort((a, b) => a[0] - b[0]).map(([p, c]) => `p${p}:${c}`).join(', ');
  lines.push(`Statistiques globales : ${records.length} suspects sur ${pageCounts.size} page(s) (${pageSummary}).`);
  lines.push(`Occurrences du prénom « ${rec.nom} » dans toute l’enquête : ${homonyms.length} (${homonyms.slice(0, 12).map(x => `p${x.page_num}#${x.ordre_page}`).join(', ')}${homonyms.length > 12 ? '…' : ''}).`);

  for (const [fk, pm] of pageFieldFreq.entries()) {
    if (/code|ep/i.test(fk)) continue;
    const entries = [...pm.entries()].sort((a, b) => b[1] - a[1]);
    if (entries.length >= 1 && entries.length <= 24) {
      lines.push(`Répartition page ${rec.page_num} (${fk}) : ${entries.map(([v, c]) => `${v} (${c})`).join(', ')}`);
    }
  }
  for (const [fk, gm] of globalFieldFreq.entries()) {
    if (/code|ep/i.test(fk)) continue;
    const recVal = rec.fields && rec.fields[fk] != null ? String(rec.fields[fk]).trim() : '';
    const entries = [...gm.entries()].sort((a, b) => b[1] - a[1]);
    if (entries.length >= 1 && entries.length <= 16) {
      lines.push(`Répartition globale (${fk}) : ${entries.map(([v, c]) => `${v} (${c})`).join(', ')}${recVal ? ` | candidat="${recVal}" (${gm.get(recVal) || 0}x au total)` : ''}`);
    } else if (recVal) {
      lines.push(`Valeur « ${fk}=${recVal} » présente ${gm.get(recVal) || 0} fois dans l’enquête.`);
    }
  }

  const prv = rec.prevOnPageIdx >= 0 ? records[rec.prevOnPageIdx] : (rec.prevIdx >= 0 ? records[rec.prevIdx] : null);
  const nxt = rec.nextOnPageIdx >= 0 ? records[rec.nextOnPageIdx] : (rec.nextIdx >= 0 ? records[rec.nextIdx] : null);
  if (prv) lines.push(`Voisin précédent : ${formatSuspectDetailedLine(prv, records, hasLineBreaks, hasRawPages)}`);
  if (nxt) lines.push(`Voisin suivant : ${formatSuspectDetailedLine(nxt, records, hasLineBreaks, hasRawPages)}`);

  const compactRecLine = r => {
    const fStr = Object.entries(r.fields || {}).map(([fk, fv]) => `${fk}=${fv}`).join(' ');
    const bStr = r.badges && r.badges.length ? ` badges=[${r.badges.join(',')}]` : '';
    const pos = `${hasRawPages || r.page_num > 1 ? `p${r.page_num} ` : ''}${hasLineBreaks ? `L${r.line_num}c${r.col_line} ` : ''}#${r.ordre_page}`;
    return `[${r.sid}] ${r.nom} (${pos}) [len=${r.len},V=${r.vowelsCount},C=${r.consCount}${r.hasRepLetter ? ',rep' : ''}${r.hasConsecDouble ? ',consec' : ''}${r.lowerDesc.length ? `,desc=${r.lowerDesc.join('')}` : ''}]${fStr ? ' ' + fStr : ''}${bStr}`;
  };

  const pageMates = records.filter(x => x.page_num === rec.page_num);
  if (pageMates.length) {
    lines.push(`Suspects sur la page ${rec.page_num} (${pageMates.length}) :`);
    lines.push(...pageMates.slice(0, 120).map(compactRecLine));
    if (pageMates.length > 120) lines.push(`… (${pageMates.length - 120} autres sur la page)`);
  }
  const lineMates = hasLineBreaks ? pageMates.filter(x => x.line_num === rec.line_num) : [];
  if (lineMates.length > 1) {
    lines.push(`Suspects sur la même ligne (p${rec.page_num} L${rec.line_num}) : ${lineMates.map(x => x.nom).join(', ')}`);
  }
  if (records.length <= 150 && pageMates.length < records.length) {
    const others = records.filter(x => x.page_num !== rec.page_num);
    lines.push(`Autres suspects de l’enquête (${others.length}) :`);
    lines.push(...others.map(compactRecLine));
  }
  return lines;
}

function buildSolutionObjectFromRecord(targetRec, dyn, sc, reasonTxt, modelId, effectiveRules = []) {
  const reponseChamps = (dyn && dyn.meta && dyn.meta.reponse_champs) || (sc && sc.fields) || [];
  const expectedVals = reponseChamps.length
    ? reponseChamps.map((ch, idx) => {
        const fc = foldMatch(ch);
        if (idx === 0 || /prenom|nom/.test(fc)) return targetRec.nom;
        if (/page/.test(fc)) return String(targetRec.page_num);
        for (const [fk, fv] of Object.entries(targetRec.fields || {})) {
          if (foldMatch(fk) === fc || foldMatch(fk).includes(fc) || fc.includes(foldMatch(fk))) return String(fv);
        }
        return '';
      })
    : [targetRec.nom, (targetRec.fields && targetRec.fields.code) || (targetRec.page_num > 1 ? String(targetRec.page_num) : '')].filter(Boolean);
  return {
    solved: true,
    confidence: 'high',
    sid: targetRec.sid,
    name: targetRec.nom,
    pageNum: targetRec.page_num,
    ordrePage: targetRec.ordre_page,
    values: expectedVals,
    fields: targetRec.fields,
    reason: reasonTxt,
    analyse: '',
    verifiedJs: false,
    verifiedAi: true,
    effectiveRules: Array.isArray(effectiveRules) ? effectiveRules : [],
    modelUsed: modelId
  };
}

async function verifyUserGuessAgainstClues(b, dyn, sol, vals, sc, userInstruction = '') {
  const instrClean = String(userInstruction || '').trim();
  const guessNameRaw = String(vals[0] || '').trim();
  const guessPageRaw = String(vals[1] || '').trim();
  const shortTag = guessNameRaw ? `${guessNameRaw}${guessPageRaw && /^\d+$/.test(guessPageRaw) ? ` (p. ${guessPageRaw})` : (guessPageRaw ? ` · ${guessPageRaw}` : '')}` : 'ce suspect';
  if (!b || b.kind !== 'dynamic' || !dyn || !Array.isArray(dyn.suspects) || !dyn.suspects.length) {
    return { status: 'uncertain', reason: `Impossible de vérifier ${shortTag} automatiquement sur ce type d’enquête.`, checks: [], rec: null };
  }
  const { records, hasLineBreaks, hasRawPages } = buildDynSuspectRecords(dyn);
  const findRes = findGuessRecord(vals, records, sc);
  const { rec, sameNameDiffPage } = findRes;
  if (!rec) {
    if (sameNameDiffPage) {
      return { status: 'wrong_page', reason: `Ce n’est pas ${shortTag} : ce prénom ne se trouve pas sur cette page (vérifiez le numéro de page).`, checks: [], rec: null };
    }
    const expectedTot = (b && b.suspectTotal) || (dyn && dyn.meta && dyn.meta.nb_attendu) || 0;
    const scanNote = expectedTot && expectedTot > records.length ? ` (scan incomplet : ${records.length}/${expectedTot} suspects)` : ` (${records.length} suspects enregistrés)`;
    const sugNote = (findRes.suggestions && findRes.suggestions.length) ? ` Noms proches : ${findRes.suggestions.slice(0, 4).join(', ')}.` : '';
    return { status: 'not_found', reason: `« ${shortTag} » est introuvable dans les suspects enregistrés${scanNote}.${sugNote}`, checks: [], rec: null };
  }
  const recTag = `${rec.nom}${hasRawPages || rec.page_num > 1 ? ` (p. ${rec.page_num})` : ''}`;
  const clueItems = buildClueItemsForBook(b, dyn);
  const syncSt = window.FB_SYNC && window.FB_SYNC.getState ? window.FB_SYNC.getState() : null;
  if (!navigator.onLine || !window.FB_SYNC || !window.FB_SYNC.callAi || !clueItems.length) {
    return {
      status: 'offline',
      reason: `Hors-ligne ou service indisponible : impossible de confronter « ${recTag} » aux indices pour le moment.`,
      checks: [],
      rec
    };
  }
  if (syncSt && !syncSt.signedIn) {
    return {
      status: 'offline',
      reason: `Connectez-vous avec Google (« Synchro Drive ») pour confronter « ${recTag} » aux indices.`,
      checks: [],
      rec
    };
  }

  let payload = await collectClueAuditPayload(b, dyn, clueItems, rec.sid, { compact: false });
  const cardLine = formatSuspectDetailedLine(rec, records, hasLineBreaks, hasRawPages);
  const ctxLines = buildVerificationContextLines(rec, records, hasLineBreaks, hasRawPages);

  const extractRawText = r => {
    if (!r) return '';
    if (typeof r === 'string') return r;
    const direct = r.text || r.output || r.result || r.answer || r.raw || r.content
      || (r.data && (r.data.text || r.data.output || r.data.result || (typeof r.data === 'string' ? r.data : '')))
      || (r.candidates && r.candidates[0] && r.candidates[0].content && Array.isArray(r.candidates[0].content.parts)
        ? r.candidates[0].content.parts.map(p => (p && typeof p.text === 'string' ? p.text : '')).join('\n')
        : '');
    return typeof direct === 'string' ? direct : '';
  };

  const extractVerdictPayload = (resObj, rawStr) => {
    const unwrapObj = v => {
      if (!v) return null;
      if (Array.isArray(v)) return v.find(x => x && typeof x === 'object' && (x.verdict || Array.isArray(x.checks) || x.reason)) || null;
      if (typeof v !== 'object') return null;
      if (v.verdict || Array.isArray(v.checks)) return v;
      for (const k of ['json', 'data', 'result', 'solution', 'output']) {
        const sub = unwrapObj(v[k]);
        if (sub) return sub;
      }
      return null;
    };
    const normVerdictWord = w => {
      const s = String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (/^(?:valid|valide|ok|pass|compatible|non[\s_-]?elimine|retenu|conforme|oui)$/.test(s)) return 'valid';
      if (/^(?:eliminated|elimine|elimin|ecarte|fail|rejete|invalid|invalide|faux|non[\s_-]?conforme|non)$/.test(s)) return 'eliminated';
      if (/^(?:uncertain|incertain|indetermine|inconclusive|unknown)$/.test(s)) return 'uncertain';
      return '';
    };

    const objFromRes = unwrapObj(resObj);
    if (objFromRes && normVerdictWord(objFromRes.verdict)) {
      return { ...objFromRes, verdict: normVerdictWord(objFromRes.verdict) };
    }

    const fromParse = unwrapObj(parseJsonFromAiText(rawStr));
    if (fromParse && (normVerdictWord(fromParse.verdict) || (Array.isArray(fromParse.checks) && fromParse.checks.length))) {
      const vNorm = normVerdictWord(fromParse.verdict);
      return vNorm ? { ...fromParse, verdict: vNorm } : fromParse;
    }

    const txt = String(rawStr || '');
    if (!txt.trim()) return null;

    // 1. Format structuré en lignes : VERDICT / RAISON / INDICE N: PASS|FAIL | ...
    const lineChecks = [];
    const lines = txt.replace(/\r\n?/g, '\n').split('\n');
    let lineVerdict = '';
    let lineReason = '';
    for (const rawLine of lines) {
      const ln = cleanAiPlainText(rawLine).trim();
      if (!ln) continue;
      const vm = ln.match(/^(?:[-•*]\s*)?(?:verdict|r[eé]sultat|conclusion)\s*[:=\-]\s*(.+)$/i);
      if (vm && !lineVerdict) {
        const tok = vm[1].trim().split(/[,\s.;|—\-]+/)[0];
        const nv = normVerdictWord(tok);
        if (nv) lineVerdict = nv;
      }
      const rm = ln.match(/^(?:[-•*]\s*)?(?:raison|motif|explication|reason)\s*[:=\-]\s*(.+)$/i);
      if (rm && !lineReason) {
        lineReason = rm[1].trim();
      }
      const im = ln.match(/^(?:[-•*]\s*)?(?:indice\s*n?°?\s*)?(\d{1,2})\s*[.):\-–]\s*(PASS|FAIL|OK|NON|KO|CONFORME|NON[\s_-]?CONFORME|VALID[EÉ]|ÉLIMIN[EÉ]|ELIMINE|ÉCART[EÉ]|ECARTE|✓|✕|✗|❌|✅)\s*(?:[:|\-–]\s*(.*))?$/i);
      if (im) {
        const stRaw = String(im[2] || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const isFail = /^(?:fail|non|ko|non[\s_-]?conforme|elimine|ecarte|✕|✗|❌)/.test(stRaw);
        lineChecks.push({
          clue: Number(im[1]) || (lineChecks.length + 1),
          status: isFail ? 'fail' : 'pass',
          detail: cleanAiPlainText((im[3] || '').trim())
        });
      }
    }
    if (lineVerdict || lineChecks.length) {
      if (!lineVerdict) {
        const hasFail = lineChecks.some(c => c.status === 'fail');
        const allPass = lineChecks.length >= clueItems.length && lineChecks.every(c => c.status === 'pass');
        if (hasFail) lineVerdict = 'eliminated';
        else if (allPass) lineVerdict = 'valid';
      }
      if (lineVerdict || lineChecks.length) {
        return { verdict: lineVerdict, reason: lineReason, checks: lineChecks };
      }
    }

    // 2. Récupération robuste si JSON tronqué (ex. tableau "checks" trop long)
    const partialChecks = [];
    const chkRe = /\{\s*"clue"\s*:\s*(\d+)\s*,\s*"status"\s*:\s*"([^"]+)"(?:\s*,\s*"detail"\s*:\s*"((?:\\.|[^"\\])*)")?/gi;
    let cm;
    while ((cm = chkRe.exec(txt)) !== null) {
      partialChecks.push({
        clue: Number(cm[1]) || (partialChecks.length + 1),
        status: String(cm[2] || '').toLowerCase().trim(),
        detail: cleanAiPlainText((cm[3] || '').replace(/\\"/g, '"').replace(/\\n/g, ' '))
      });
    }

    let extractedVerdict = '';
    const vJsonMatch = txt.match(/"verdict"\s*:\s*"([^"]+)"/i)
      || txt.match(/\b(?:verdict|r[eé]sultat|conclusion)\s*[:=]\s*["']?([a-zA-ZÀ-ÿ_\- ]{2,24})["']?/i);
    if (vJsonMatch) {
      const cand = vJsonMatch[1].trim().split(/[,\n.;|]/)[0].trim();
      extractedVerdict = normVerdictWord(cand);
    }

    let extractedReason = '';
    const rMatch = txt.match(/"reason"\s*:\s*"((?:\\.|[^"\\])*)"/i)
      || txt.match(/"reason"\s*:\s*"((?:\\.|[^"\\]){8,})/i);
    if (rMatch) {
      extractedReason = cleanAiPlainText(rMatch[1].replace(/\\"/g, '"').replace(/\\n/g, ' '));
    }

    if (!extractedVerdict) {
      const hasFail = partialChecks.some(c => /^fail|elim|écart/i.test(c.status));
      const allPass = partialChecks.length >= clueItems.length && partialChecks.every(c => /^pass|ok|valid/i.test(c.status));
      if (hasFail) extractedVerdict = 'eliminated';
      else if (allPass) extractedVerdict = 'valid';
    }

    if (!extractedVerdict) {
      const plain = cleanAiPlainText(txt);
      const validRe = /\b(?:est\s+bien\s+le\s+coupable|est\s+le\s+bon\s+suspect|respecte\s+(?:tous\s+les|l[’']ensemble\s+des)\s+indices|satisfait\s+(?:tous\s+les|l[’']ensemble\s+des)\s+indices|valide\s+(?:tous\s+les|l[’']ensemble\s+des)\s+indices|n[’']est\s+pas\s+[eé]limin[eé]|passe\s+tous\s+les\s+indices|reste\s+(?:valide|en\s+lice|compatible)|aucun\s+indice\s+ne\s+l[’'][eé]limine|verdict\s*[:\-]\s*valide)\b/i;
      const elimRe = /\b(?:ce\s+n[’']est\s+pas\s+[^\n.]{1,40}\s+car|est\s+[eé]limin[eé]|est\s+[eé]cart[eé]|est\s+innocent[eé]|ne\s+respecte\s+pas\s+l[’']indice|ne\s+correspond\s+pas\s+[àa]\s+l[’']indice|contredit\s+l[’']indice|[eé]cart[eé]\s+par\s+l[’']indice|ne\s+peut\s+pas\s+[eê]tre\s+le\s+coupable|verdict\s*[:\-]\s*[eé]limin[eé])\b/i;
      if (elimRe.test(plain)) {
        extractedVerdict = 'eliminated';
        const mLine = plain.match(new RegExp('[^\\n]*' + elimRe.source + '[^\\n]*', 'i'));
        if (!extractedReason) extractedReason = (mLine ? mLine[0] : plain).trim().slice(0, 320);
      } else if (validRe.test(plain)) {
        extractedVerdict = 'valid';
        const mLine = plain.match(new RegExp('[^\\n]*' + validRe.source + '[^\\n]*', 'i'));
        if (!extractedReason) extractedReason = (mLine ? mLine[0] : plain).trim().slice(0, 320);
      }
    }

    if (extractedVerdict || partialChecks.length) {
      return {
        verdict: extractedVerdict,
        reason: extractedReason,
        checks: partialChecks
      };
    }
    return null;
  };

  const buildPromptAndSys = pl => {
    const badgeDesc = pl.badgeImgNums.length
      ? `Badges visuels du suspect : ${pl.badgeImgNums.map(x => `${x.label} (Image jointe n°${x.num})`).join(', ')}.`
      : '';
    const sys =
      `Tu es un détective logicien impartial. Le joueur te soumet un suspect précis : CONFRONTE SA RÉPONSE À TOUS LES INDICES.\n` +
      `MÉTHODE OBLIGATOIRE :\n` +
      `1) Ne présuppose NI que le joueur a tort NI qu’il a raison.\n` +
      `2) Évalue CHAQUE indice n°1 à n°${clueItems.length} dans l’ordre (texte, notes, coup de pouce, visuels joints).\n` +
      `3) Pour un indice textuel/statistique/positionnel : utilise EXCLUSIVEMENT les faits pré-calculés (ep, lettres_uniques, code_lettres, code_dans_prenom, len, V, C, rep, consec, desc_min, prec, suivant, champs, badges, statistiques de page/homonymes) sans jamais recalculer de tête.\n` +
      (pl.portraitNum
        ? `4) Pour un indice visuel (couleur de tenue/vêtements, chapeau, objet tenu, coiffure, accessoire, symbole) : examine DIRECTEMENT l’Image jointe n°${pl.portraitNum} (portrait du suspect)${pl.badgeImgNums.length ? ' et les images de ses badges' : ''}, indique la couleur/détail exact vu et compare avec le visuel de l’indice.\n`
        : `4) Aucun portrait photo sur ce suspect : appuie-toi uniquement sur ses données, badges et texte.\n`) +
      `5) RÈGLE ANTI-INVENTION : n’invente JAMAIS de valeur (matricule, code, chiffre, badge, taille, ville, etc.) absente de la fiche ou illisible sur l’image. Si un matricule ou une étiquette tient sur une ligne entière avec des espaces (ex. plusieurs groupes de chiffres), considère TOUTE la ligne comme une seule valeur complète. Ne confonds JAMAIS la référence technique interne (#ID) avec un matricule imprimé sur la fiche.\n` +
      `6) TRANCHE SYSTÉMATIQUEMENT : déclare ELIMINATED dès qu’un indice contredit factuellement ce suspect, sinon VALID si tous les indices passent.\n` +
      `7) INTERDICTION de répondre "incertain" lorsque les données et images sont fournies.\n` +
      (instrClean ? `8) CONSIGNE PRIORITAIRE DU JOUEUR (à appliquer impérativement pour orienter ton analyse) : « ${instrClean} »\n` : '') +
      `\nFORMAT DE RÉPONSE STRICT (AUCUNE phrase d’introduction, COMMENCE DIRECTEMENT par « VERDICT: ») :\n` +
      `VERDICT: VALID  (ou ELIMINATED)\n` +
      `RAISON: Une phrase claire en français résumant la conclusion (commençant par « Ce n’est pas ${recTag} car ... » si ELIMINATED).\n` +
      `INDICE 1: PASS | Fait très bref (max 15 mots)\n` +
      `INDICE 2: FAIL | Fait très bref (max 15 mots)\n` +
      `... (une ligne par indice de 1 à ${clueItems.length}, sans astérisques ** ni markdown).`;

    const prmLines = [
      `SUSPECT PROPOSÉ : ${recTag} (référence interne #${rec.sid} — ce n’est PAS un matricule) | saisie : ${vals.filter(Boolean).join(' · ')}`,
      pl.portraitNum ? `PORTRAIT DU SUSPECT PROPOSÉ : Image jointe n°${pl.portraitNum}.` : 'PORTRAIT : enquête sans image de portrait.',
      badgeDesc,
      instrClean ? '' : '',
      instrClean ? `=== CONSIGNE PRIORITAIRE DU JOUEUR ===` : '',
      instrClean ? instrClean : '',
      '',
      `=== FICHE EXACTE DU SUSPECT PROPOSÉ ===`,
      cardLine,
      '',
      `=== CONTEXTE, VOISINS ET STATISTIQUES ===`,
      ...ctxLines,
      '',
      `=== TOUS LES INDICES (${clueItems.length}) ===`,
      ...pl.clueBlocks,
      '',
      `=== CONSIGNE DE FORMAT ===`,
      `Commence ta réponse DIRECTEMENT par « VERDICT: VALID » ou « VERDICT: ELIMINATED », sans phrase d’introduction, puis « RAISON: ... » et les lignes « INDICE 1: PASS/FAIL | ... » jusqu’à INDICE ${clueItems.length}.`
    ].filter(Boolean);
    return { sys, prompt: prmLines.join('\n') };
  };

  const pref = (S.settings && S.settings.solverModel && S.settings.solverModel !== 'auto') ? [S.settings.solverModel] : [];
  const modelsToTry = [...new Set([...pref, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'])].filter(m => !isModelRateLimited(m));
  if (!modelsToTry.length) modelsToTry.push('gemini-3.5-flash-lite');

  let bestUncertain = null;
  let lastWorkerErr = '';
  let lastRawText = '';
  let sawRateLimit = false;
  let sawAuthErr = false;
  let triedCompact = false;

  for (let mi = 0; mi < modelsToTry.length; mi++) {
    const modelId = modelsToTry[mi];
    try {
      const { sys, prompt } = buildPromptAndSys(payload);
      let res = await window.FB_SYNC.callAi({ model: modelId, system: sys, prompt, images: payload.images, jsonMode: false });
      if (res && res.ok === false) {
        const resCode = String(res.code || '').toLowerCase();
        const resStatus = Number(res.status || 0);
        if (resCode === 'not_signed_in' || resStatus === 401) {
          sawAuthErr = true;
          break;
        }
        if ((resCode === 'too_large' || resStatus === 413 || resStatus >= 500) && !triedCompact && payload.images.length > 0) {
          triedCompact = true;
          payload = await collectClueAuditPayload(b, dyn, clueItems, rec.sid, { compact: true });
          mi--;
          continue;
        }
        if (resCode === 'rate_limit' || isRateLimitMsg(res.error || '')) {
          sawRateLimit = true;
          markModelRateLimited(modelId);
          lastWorkerErr = res.error || lastWorkerErr;
          continue;
        }
        lastWorkerErr = res.error || `Erreur du service d’analyse (${resStatus || resCode || 'inconnue'}).`;
        continue;
      }
      clearModelRateLimited(modelId);
      let raw = extractRawText(res);
      if (raw && raw.trim().length > lastRawText.length) lastRawText = raw.trim();
      let parsed = extractVerdictPayload(res, raw);

      // Si l'IA a écrit une analyse en prose sans ligne VERDICT:, lancer un mini-résumé texte seul
      if ((!parsed || !parsed.verdict) && raw && raw.trim().length >= 30) {
        console.warn('[verify] prose response missing verdict on', modelId, { rawLen: raw.length });
        try {
          const sumExcerpt = raw.length > 3600
            ? `${raw.slice(0, 1200)}\n[…]\n${raw.slice(-2400)}`
            : raw;
          const sumRes = await window.FB_SYNC.callAi({
            model: 'gemini-3.5-flash-lite',
            system: `Tu extrais le verdict final d’une analyse de suspect déjà rédigée. Réponds UNIQUEMENT par ces 2 lignes :\nVERDICT: VALID  (si tous les indices passent) ou ELIMINATED (si un indice échoue)\nRAISON: 1 phrase courte en français`,
            prompt: `Suspect : ${recTag}${instrClean ? `\nConsigne du joueur : ${instrClean}` : ''}\n\nAnalyse à résumer :\n${sumExcerpt}`,
            images: [],
            jsonMode: false
          });
          if (sumRes && sumRes.ok !== false) {
            const sumRaw = extractRawText(sumRes);
            const sumParsed = extractVerdictPayload(sumRes, sumRaw);
            if (sumParsed && sumParsed.verdict) {
              parsed = {
                verdict: sumParsed.verdict,
                reason: sumParsed.reason || cleanAiPlainText(raw).slice(0, 280),
                checks: (parsed && Array.isArray(parsed.checks) && parsed.checks.length) ? parsed.checks : (sumParsed.checks || [])
              };
            }
          }
        } catch (_) { }
      }
      if (!parsed || !parsed.verdict) {
        const preview = cleanAiPlainText(raw).replace(/\s+/g, ' ').slice(0, 140);
        lastWorkerErr = preview
          ? `L’IA n’a pas renvoyé un verdict exploitable pour « ${recTag} » (extrait : « ${preview}${raw.length > 140 ? '…' : ''} »).`
          : `L’IA a renvoyé une réponse vide pour « ${recTag} ».`;
        continue;
      }

      const checks = Array.isArray(parsed.checks)
        ? parsed.checks.map((c, idx) => ({
            clue: Number(c && c.clue) || (idx + 1),
            status: String((c && c.status) || 'unknown').toLowerCase(),
            detail: cleanAiPlainText((c && c.detail) || '')
          }))
        : [];
      const hasAnyFail = checks.some(c => c.status === 'fail');
      const hasAnyUnknown = checks.some(c => c.status === 'unknown' || c.status === 'uncertain');
      let verdict = String(parsed.verdict).toLowerCase().trim();
      if (verdict === 'valide') verdict = 'valid';
      if (/^elim|^élim/.test(verdict)) verdict = 'eliminated';
      if (verdict === 'valid' && hasAnyFail) verdict = 'eliminated';
      if (verdict === 'uncertain' && hasAnyFail) verdict = 'eliminated';
      else if (verdict === 'uncertain' && checks.length >= clueItems.length && !hasAnyFail && !hasAnyUnknown) verdict = 'valid';

      const reasonClean = cleanAiPlainText(parsed.reason || '');
      if (verdict === 'valid') {
        const updatedSol = buildSolutionObjectFromRecord(
          rec, dyn, sc,
          reasonClean || `${recTag} respecte l’ensemble des ${clueItems.length} indices vérifiés.`,
          modelId, sol?.effectiveRules || []
        );
        return { status: 'valid', reason: updatedSol.reason, checks, rec, updatedSol };
      }
      if (verdict === 'eliminated') {
        const failCheck = checks.find(c => c.status === 'fail');
        const msg = reasonClean
          || (failCheck ? `Ce n’est pas ${recTag} car (Indice ${failCheck.clue}) : ${failCheck.detail}` : `Ce n’est pas ${recTag} car un indice l’élimine.`);
        return { status: 'eliminated', reason: msg, checks, rec };
      }
      bestUncertain = {
        status: 'uncertain',
        reason: reasonClean || `La confrontation des indices avec « ${recTag} » reste incertaine sur au moins un point.`,
        checks,
        rec
      };
    } catch (err) {
      console.warn('verifyUserGuessAgainstClues error on', modelId, err);
      const code = String(err?.code || '').toLowerCase();
      const status = Number(err?.status || 0);
      const msg = String(err?.message || '');
      if ((code === 'too_large' || status === 413 || status >= 500) && !triedCompact && payload.images.length > 0) {
        triedCompact = true;
        payload = await collectClueAuditPayload(b, dyn, clueItems, rec.sid, { compact: true });
        mi--;
        continue;
      }
      if (code === 'not_signed_in' || status === 401) { sawAuthErr = true; break; }
      if (code === 'rate_limit' || status === 429 || isRateLimitMsg(msg)) {
        sawRateLimit = true;
        markModelRateLimited(modelId);
        lastWorkerErr = msg || lastWorkerErr;
        continue;
      }
      lastWorkerErr = msg || `Erreur réseau ou service IA (${status || code || 'inconnue'}).`;
    }
  }
  if (bestUncertain) return bestUncertain;
  if (sawAuthErr) {
    return { status: 'offline', reason: `Connectez-vous avec Google (« Synchro Drive ») pour vérifier « ${recTag} ».`, checks: [], rec };
  }
  if (sawRateLimit) {
    return { status: 'rate_limit', reason: `Service IA momentanément saturé pour « ${recTag} ». Réessayez dans quelques instants.`, checks: [], rec };
  }
  return {
    status: 'rate_limit',
    reason: lastWorkerErr || (lastRawText ? `Réponse IA non reconnue pour « ${recTag} ».` : `Impossible de joindre le service d’analyse pour « ${recTag} » pour le moment. Réessayez dans un instant.`),
    rawText: lastRawText ? cleanAiPlainText(lastRawText) : '',
    checks: [],
    rec
  };
}

async function explainGuessRejection(b, dyn, sol, vals, sc) {
  const res = await verifyUserGuessAgainstClues(b, dyn, sol, vals, sc);
  return res.reason || `Ce n’est pas ${String(vals && vals[0] || 'ce suspect')} : ce suspect ne correspond pas aux indices de l’enquête.`;
}
async function contestGuessWithAi(b, dyn, sol, vals, sc, prevReason = '', userNote = '') {
  const gName = String(vals && vals[0] || '').trim();
  const shortTag = gName || 'ce suspect';
  if (!b || b.kind !== 'dynamic' || !dyn || !Array.isArray(dyn.suspects) || !dyn.suspects.length) {
    return { status: 'inconclusive', explanation: 'Contestation disponible uniquement sur une enquête scannée complète.' };
  }
  if (!navigator.onLine || !window.FB_SYNC || !window.FB_SYNC.callAi) {
    return { status: 'inconclusive', explanation: 'Connexion Internet requise pour lancer une contre-vérification.' };
  }
  const { records, hasLineBreaks, hasRawPages } = buildDynSuspectRecords(dyn);
  const findRes = findGuessRecord(vals, records, sc);
  const { rec, sameNameDiffPage } = findRes;
  if (!rec) {
    if (sameNameDiffPage) {
      return {
        status: 'user_wrong',
        explanation: `Le prénom « ${shortTag} » existe bien, mais pas sur la page indiquée.`
      };
    }
    const expectedTot = (b && b.suspectTotal) || (dyn && dyn.meta && dyn.meta.nb_attendu) || 0;
    const scanNote = expectedTot && expectedTot > records.length ? ` (scan incomplet : ${records.length}/${expectedTot} suspects enregistrés)` : ` (${records.length} suspects enregistrés)`;
    const sugNote = (findRes.suggestions && findRes.suggestions.length) ? ` Noms proches : ${findRes.suggestions.slice(0, 4).join(', ')}.` : '';
    return {
      status: 'inconclusive',
      explanation: `« ${shortTag} » n’a pas été retrouvé dans les fiches enregistrées${scanNote}.${sugNote} Vérifiez l’orthographe ou que le scan contient bien tous les suspects.`
    };
  }
  const recTag = `${rec.nom}${hasRawPages || rec.page_num > 1 ? ` (p. ${rec.page_num})` : ''}`;
  const clueItems = buildClueItemsForBook(b, dyn);
  const fbRules = extractFrenchClueRulesFallback(clueItems);
  const solRules = Array.isArray(sol?.effectiveRules) ? sol.effectiveRules : [];
  const fbCluesCovered = new Set(fbRules.map(r => r.clueIndex).filter(Boolean));
  const mergedRules = [...fbRules, ...solRules.filter(r => !r.clueIndex || !fbCluesCovered.has(r.clueIndex))];

  const solRec = sol && sol.sid ? records.find(x => x.sid === String(sol.sid)) : (sol && sol.name ? records.find(x => x.nomNorm === foldMatch(sol.name)) : null);
  const violsSol = solRec ? findViolatedRuleObjectsForRecord(solRec, records, mergedRules) : [];

  let payload = await collectClueAuditPayload(b, dyn, clueItems, rec.sid, { compact: false });
  const ctxLines = buildVerificationContextLines(rec, records, hasLineBreaks, hasRawPages);

  const candidatesPool = records.length <= 220
    ? records
    : [rec, ...(solRec && solRec.sid !== rec.sid ? [solRec] : []), ...records.filter(x => x.page_num === rec.page_num && x.sid !== rec.sid)].slice(0, 140);

  const buildContestReq = pl => {
    const badgeDesc = pl.badgeImgNums.length
      ? `Badges visuels du suspect : ${pl.badgeImgNums.map(x => `${x.label} (Image jointe n°${x.num})`).join(', ')}.`
      : '';
    const sys =
      `Tu es un arbitre logique impartial de haut niveau pour une enquête du Club des Enquêteurs.\n` +
      `Le joueur CONTESTE l’analyse sur sa proposition « ${recTag} » (${vals.filter(Boolean).join(' · ')}).\n` +
      `MÉTHODE RIGOUREUSE OBLIGATOIRE :\n` +
      `1) Confronte EN PRIORITÉ le suspect du joueur à CHAQUE indice 1 à ${clueItems.length} (textes, visuels, coups de pouce${pl.portraitNum ? `, et son portrait Image jointe n°${pl.portraitNum}` : ''}).\n` +
      `2) Reconnais IMMÉDIATEMENT toute erreur d’analyse antérieure (lettres, code, voyelles, voisin, apparence/tenue, statistiques, logique).\n` +
      `3) Fais 100 % confiance aux valeurs exactes pré-calculées : ep, lettres_uniques, code_lettres, code_dans_prenom, len, V, C, rep, consec, desc_min, prec, suivant.\n` +
      `4) RÈGLE ANTI-INVENTION : n’invente JAMAIS de valeur (matricule, code, chiffre, badge, etc.) absente de la fiche ou illisible sur l’image. Si un matricule ou une étiquette tient sur une ligne entière avec des espaces, considère TOUTE la ligne comme une seule valeur complète. Ne confonds JAMAIS la référence interne (#ID) avec un matricule.\n` +
      (userNote && String(userNote).trim() ? `5) CONSIGNE PRIORITAIRE DU JOUEUR (respecte-la impérativement) : « ${String(userNote).trim()} »\n` : '') +
      `6) Tranche clairement ("user_right", "user_wrong" ou "new_solution") : ne te réfugie pas derrière "inconclusive" si les indices et images sont présents.\n` +
      `Réponds UNIQUEMENT en JSON valide de la forme :\n` +
      `{\n` +
      `  "checks": [{ "clue": 1, "status": "pass|fail", "detail": "..." }],\n` +
      `  "verdict": "user_right" | "user_wrong" | "new_solution" | "inconclusive",\n` +
      `  "explanation": "Explication factuelle indice par indice (sans astérisques **).",\n` +
      `  "correctedSid": "sid exact si user_right ou new_solution, sinon vide",\n` +
      `  "correctedName": "nom exact si user_right ou new_solution, sinon vide"\n` +
      `}`;

    const prmLines = [
      `PROPOSITION CONTESTÉE PAR LE JOUEUR : ${recTag} (référence interne #${rec.sid} — ce n’est PAS un matricule) | valeurs saisies : ${vals.filter(Boolean).join(' · ')}`,
      pl.portraitNum ? `PORTRAIT DU SUSPECT CONTESTÉ : Image jointe n°${pl.portraitNum}.` : '',
      badgeDesc,
      prevReason ? `MOTIF DE REJET PRÉCÉDENT (CONTESTÉ) : ${prevReason}` : '',
      userNote ? `CONSIGNE / ARGUMENT PRIORITAIRE DU JOUEUR : ${userNote}` : '',
      solRec
        ? `ANCIENNE SOLUTION ENREGISTRÉE : ${formatSuspectDetailedLine(solRec, records, hasLineBreaks, hasRawPages)}${violsSol.length ? ` [viole : ${violsSol.map(v => v.detail).join(' ; ')}]` : ''}`
        : '',
      '',
      `=== FICHE EXACTE DU SUSPECT CONTESTÉ ===`,
      formatSuspectDetailedLine(rec, records, hasLineBreaks, hasRawPages),
      '',
      `=== CONTEXTE, VOISINS ET STATISTIQUES ===`,
      ...ctxLines,
      '',
      `=== TOUS LES INDICES (${clueItems.length}) ===`,
      ...pl.clueBlocks,
      '',
      `=== SUSPECTS DE RÉFÉRENCE (${candidatesPool.length} sur ${records.length}) ===`,
      ...candidatesPool.map(r => formatSuspectDetailedLine(r, records, hasLineBreaks, hasRawPages))
    ].filter(Boolean);
    return { sys, prompt: prmLines.join('\n') };
  };

  const modelsToTry = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].filter(m => !isModelRateLimited(m));
  if (!modelsToTry.length) modelsToTry.push('gemini-3.5-flash-lite');

  let triedCompact = false;
  for (let mi = 0; mi < modelsToTry.length; mi++) {
    const modelId = modelsToTry[mi];
    try {
      const { sys, prompt } = buildContestReq(payload);
      const res = await window.FB_SYNC.callAi({
        model: modelId,
        system: sys,
        prompt,
        images: payload.images,
        jsonMode: false
      });
      if (res && res.ok === false) {
        if (res.code === 'too_large' && !triedCompact) {
          triedCompact = true;
          payload = await collectClueAuditPayload(b, dyn, clueItems, rec.sid, { compact: true });
          mi--;
          continue;
        }
        if (res.code === 'rate_limit' || isRateLimitMsg(res.error || '')) { markModelRateLimited(modelId); continue; }
        return { status: 'inconclusive', explanation: res.error || 'Contre-vérification indisponible pour le moment.' };
      }
      clearModelRateLimited(modelId);
      const textCandidate = res && (res.text || res.output || res.result || res.answer || res.raw || res.candidates?.[0]?.content?.parts?.[0]?.text || '');
      let parsed = parseJsonFromAiText(textCandidate) || (res && res.verdict ? res : null);
      if ((!parsed || !parsed.verdict) && typeof textCandidate === 'string' && textCandidate.trim()) {
        const plain = cleanAiPlainText(textCandidate);
        const vm = plain.match(/"?verdict"?\s*[:=]\s*"?(user_right|user_wrong|new_solution|inconclusive|valid|eliminated)"?/i);
        if (vm) {
          const vTok = vm[1].toLowerCase();
          parsed = {
            verdict: vTok === 'valid' ? 'user_right' : (vTok === 'eliminated' ? 'user_wrong' : vTok),
            explanation: plain.slice(0, 600)
          };
        }
      }
      if (!parsed || !parsed.verdict) continue;

      const verdict = String(parsed.verdict).toLowerCase().trim();
      const explanation = cleanAiPlainText(parsed.explanation || '') || 'Vérification terminée.';

      if (verdict === 'user_right') {
        const updatedSol = buildSolutionObjectFromRecord(rec, dyn, sc, explanation, modelId, mergedRules);
        dyn._solution = updatedSol;
        b._sol = updatedSol;
        if (S.cur && S.cur.id === b.id && S.dyn) S.dyn._solution = updatedSol;
        await dbPut('files', JSON.parse(JSON.stringify(dyn)), b.id);
        await dbPut('books', JSON.parse(JSON.stringify(b)));
        window.FB_SYNC && window.FB_SYNC.pushBookAndFile(b, true);
        return { status: 'user_right', explanation, rec, updatedSol };
      }

      if (verdict === 'new_solution') {
        const cSid = String(parsed.correctedSid || '').trim();
        const cNom = foldMatch(parsed.correctedName || '');
        const corrRec = (cSid && records.find(x => x.sid === cSid)) || (cNom && records.find(x => x.nomNorm === cNom)) || null;
        if (corrRec && corrRec.sid === rec.sid) {
          const updatedSol = buildSolutionObjectFromRecord(rec, dyn, sc, explanation, modelId, mergedRules);
          dyn._solution = updatedSol;
          b._sol = updatedSol;
          await dbPut('files', JSON.parse(JSON.stringify(dyn)), b.id);
          await dbPut('books', JSON.parse(JSON.stringify(b)));
          window.FB_SYNC && window.FB_SYNC.pushBookAndFile(b, true);
          return { status: 'user_right', explanation, rec, updatedSol };
        }
        if (corrRec) {
          const updatedSol = buildSolutionObjectFromRecord(corrRec, dyn, sc, explanation, modelId, mergedRules);
          dyn._solution = updatedSol;
          b._sol = updatedSol;
          await dbPut('files', JSON.parse(JSON.stringify(dyn)), b.id);
          await dbPut('books', JSON.parse(JSON.stringify(b)));
          window.FB_SYNC && window.FB_SYNC.pushBookAndFile(b, true);
          return { status: 'new_solution', explanation, updatedSol };
        }
      }

      return { status: verdict === 'user_wrong' ? 'user_wrong' : 'inconclusive', explanation };
    } catch (err) {
      console.warn('contestGuessWithAi error on', modelId, err);
      const code = String(err?.code || '').toLowerCase();
      const status = Number(err?.status || 0);
      if ((code === 'too_large' || status === 413) && !triedCompact) {
        triedCompact = true;
        payload = await collectClueAuditPayload(b, dyn, clueItems, rec.sid, { compact: true });
        mi--;
        continue;
      }
      if (code === 'rate_limit' || status === 429 || isRateLimitMsg(err?.message || '')) {
        markModelRateLimited(modelId);
      }
    }
  }
  return { status: 'inconclusive', explanation: 'Impossible de finaliser la contre-vérification (service occupé ou hors ligne).' };
}
function extractFrenchClueRulesFallback() {
  return [];
}
function parsePlainTextCulprit(rawText, preferredPool, allRecords) {
  const txt = cleanAiPlainText(rawText || '');
  if (!txt) return null;
  const matchFrom = (nameRaw, pageRaw) => {
    const nm = foldMatch(nameRaw);
    if (!nm) return null;
    const pg = pageRaw != null && pageRaw !== '' ? parseInt(pageRaw, 10) : null;
    const search = list => {
      if (pg != null && !Number.isNaN(pg)) {
        const exact = list.find(r => r.nomNorm === nm && Number(r.page_num) === pg);
        if (exact) return exact;
      }
      return list.find(r => r.nomNorm === nm) || null;
    };
    return (preferredPool && preferredPool.length ? search(preferredPool) : null) || search(allRecords || []);
  };
  const mRes = txt.match(/RÉSULTAT\s+DE\s+L['’]ENQUÊTE\s*:\s*([^\n|]+?)(?:\s*\|\s*p(?:age\s*)?(\d+))?(?:\s*\n|$)/i);
  if (mRes) {
    const rec = matchFrom(mRes[1], mRes[2]);
    if (rec) return rec;
  }
  const mPr = txt.match(/(?:Prénom|Nom|Coupable)\s*:\s*([^\n(|]+)(?:\s*\|\s*p(?:age\s*)?(\d+))?/i);
  const mPg = txt.match(/Numéro(?:\s+de)?\s+Page\s*:\s*(\d+)/i);
  if (mPr) {
    const rec = matchFrom(mPr[1], mPr[2] || (mPg && mPg[1]));
    if (rec) return rec;
  }
  const tail = txt.slice(-300);
  const mSid = tail.match(/\[([A-Za-z0-9_-]{2,30})\]/);
  if (mSid) {
    const rec = (preferredPool || []).find(r => r.sid === mSid[1]) || (allRecords || []).find(r => r.sid === mSid[1]);
    if (rec) return rec;
  }
  return null;
}
function solveDynBook(bookId, opts = {}) {
  const silent = opts.silent !== false;
  if (SOLVING_BOOKS.has(bookId)) return SOLVING_BOOKS.get(bookId);
  const requestedModel = opts.model || (S.settings && S.settings.solverModel) || 'auto';
  const workerModel = (requestedModel && requestedModel !== 'auto') ? requestedModel : 'gemini-3.5-flash-lite';
  const startedAt = Date.now();
  const setProgress = patch => {
    const prev = SOLVE_PROGRESS.get(bookId) || { phase: 'Préparation…', model: workerModel, startedAt };
    SOLVE_PROGRESS.set(bookId, { ...prev, ...patch, startedAt });
    notifySolveChange(bookId);
  };
  SOLVE_PROGRESS.set(bookId, { phase: 'Préparation des indices…', model: workerModel, startedAt });
  const p = (async () => {
    const b = S.books.find(x => x.id === bookId);
    try {
      if (b) b._solError = '';
      if (!navigator.onLine) {
        const msg = 'Hors-ligne : connectez-vous à Internet pour analyser les indices.';
        if (b) b._solError = msg;
        if (!silent) toast(msg, 4000);
        return null;
      }
      if (!window.FB_SYNC || !window.FB_SYNC.callAi) {
        const msg = 'Module de synchronisation non chargé. Rechargez la page.';
        if (b) b._solError = msg;
        if (!silent) toast(msg, 4000);
        return null;
      }
      const cst = window.FB_SYNC.getState ? window.FB_SYNC.getState() : null;
      if (!cst || !cst.signedIn) {
        const msg = 'Connectez-vous avec Google (bouton « Synchro Drive ») pour activer la vérification.';
        if (b) b._solError = msg;
        if (!silent) toast(msg, 4500);
        return null;
      }
      const dyn = (S.cur && S.cur.id === bookId && S.dyn) ? S.dyn : await dbGet('files', bookId);
      if (isScenesBook(b, dyn)) return null;
      const dynInds = (dyn && Array.isArray(dyn.indices)) ? dyn.indices : [];
      const bookClues = (b && Array.isArray(b.clues)) ? b.clues : [];
      const totalCluesCount = Math.max(dynInds.length, bookClues.length);
      if (!b || !dyn || !Array.isArray(dyn.suspects) || !totalCluesCount) {
        if (b) b._solError = 'Données de l’enquête incomplètes pour l’analyse.';
        if (!silent) toast('Données de l’enquête incomplètes', 3200);
        return null;
      }
      const hasPortraits = dyn.suspects.some(s => !!(s && (s.img || s.image_locale)));
      const skipKeys = new Set(['id', 'index', 'page', 'page_num', 'ordre_page', 'nouvelle_ligne', 'nom', 'img', 'image_locale', 'badges', 'badgeGroups', 'champs']);
      const MAX_IMG_B64_TOTAL = 10 * 1024 * 1024;
      const MAX_IMAGES = 28;
      let totalImgB64 = 0;
      const images = [];
      const seenRawImgs = new Set();
      const addImage = async (ref, label, maxDim = 960, quality = 0.78, maxBytes = 240000) => {
        if (!ref || images.length >= MAX_IMAGES) return 0;
        const raw = /^data:|^blob:|^https?:/i.test(ref) ? ref : (dynAssetUrl(dyn, ref) || '');
        if (!raw) return 0;
        if (seenRawImgs.has(raw)) return 0;
        const shrunk = await shrinkDataUrlForAi(raw, maxDim, quality, maxBytes);
        const inline = dataUrlToInlineImage(shrunk);
        if (!inline) return 0;
        if (totalImgB64 + inline.data.length > MAX_IMG_B64_TOTAL) return 0;
        seenRawImgs.add(raw);
        totalImgB64 += inline.data.length;
        images.push(inline);
        return images.length;
      };
      const titre = b.title || (dyn.meta && dyn.meta.titre) || 'Enquête';
      const reponseChamps = (dyn.meta && dyn.meta.reponse_champs) || suspectSchemaOf(b).fields || [];
      const clueHeaderLines = [
        `ENQUÊTE : "${titre}"`,
        `Suspects : ${dyn.suspects.length}${hasPortraits ? ' (portraits non joints)' : ' (aucun portrait photo : enquête textuelle/données uniquement)'}`,
        `Champs attendus pour valider le coupable : ${reponseChamps.length ? reponseChamps.join(' | ') : 'Prénom (et Numéro de page ou Code si présent)'}`,
        '',
        `=== INDICES (${totalCluesCount}) ===`
      ];
      const clueBodyLines = [];
      const clueItems = [];
      let textCluesCount = 0;
      const cluePreviewRows = [];
      for (let i = 0; i < totalCluesCount; i++) {
        const ind = dynInds[i] || {};
        const bc = (ind.id != null ? bookClues.find(c => c && c.origId === ind.id) : null) || bookClues[i] || null;
        const indTitre = ind.titre || (bc && bc.titre) || `Indice ${i + 1}`;
        const indTexte = String((bc && bc.text && bc.text.trim()) || ind.texte || '').trim();
        clueBodyLines.push(`\n--- ${indTitre} ---`);
        if (indTexte) {
          clueBodyLines.push(indTexte);
          textCluesCount++;
        }
        const notesMerged = [
          ...(Array.isArray(ind.notes) ? ind.notes : []),
          ...(bc && bc.note && String(bc.note).trim() ? [String(bc.note).trim()] : [])
        ].filter(Boolean);
        if (notesMerged.length) clueBodyLines.push('Notes: ' + [...new Set(notesMerged)].join(' | '));

        let clueImgsAdded = 0;
        const visNum = await addImage(ind.visuel || (bc && bc.visuel) || (bc && bc.img), `indice_${i + 1}`);
        if (visNum) {
          clueImgsAdded++;
          clueBodyLines.push(`[Image jointe n°${visNum} : visuel de l’indice ${i + 1}]`);
        }
        if (bc && bc.img && bc.img !== ind.visuel) {
          const extraVisNum = await addImage(bc.img, `indice_${i + 1}_user`);
          if (extraVisNum) {
            clueImgsAdded++;
            clueBodyLines.push(`[Image jointe n°${extraVisNum} : image ajoutée à l’indice ${i + 1}]`);
          }
        }
        const indImgs = (Array.isArray(ind.images) && ind.images.length) ? ind.images : ((bc && Array.isArray(bc.items)) ? bc.items : []);
        if (indImgs.length) {
          const itemLabels = [];
          for (const im of indImgs) {
            const label = String(im.label || '').trim();
            const imRef = im.src || im.img || im.fichier || '';
            let imgNum = 0;
            if (imRef) imgNum = await addImage(imRef, `indice_${i + 1}_item`, 360, 0.78, 45000);
            if (imgNum) clueImgsAdded++;
            const refTag = imgNum ? `[Image jointe n°${imgNum}]` : (label ? '' : '[vignette]');
            const parts = [label, refTag].filter(Boolean).join(' ');
            itemLabels.push(`${parts || '?'}${im.actif ? ' [ACTIF/VALIDE]' : ''}`);
          }
          if (itemLabels.length) clueBodyLines.push('Éléments visuels: ' + itemLabels.join(', '));
        }
        const cdp = ind.coup_de_pouce || (bc && bc.cdp) || null;
        if (cdp) {
          clueBodyLines.push('[Coup de pouce]');
          if (cdp.texte) clueBodyLines.push(String(cdp.texte));
          const cdpVisNum = await addImage(cdp.visuel || cdp.img, `cdp_${i + 1}`);
          if (cdpVisNum) {
            clueImgsAdded++;
            clueBodyLines.push(`[Image jointe n°${cdpVisNum} : visuel du coup de pouce ${i + 1}]`);
          }
          if (Array.isArray(cdp.images) && cdp.images.length) {
            const cdpLabels = [];
            for (const im of cdp.images) {
              const label = String(im.label || '').trim();
              const imRef = im.src || im.img || im.fichier || '';
              let imgNum = 0;
              if (imRef) imgNum = await addImage(imRef, `cdp_${i + 1}_item`, 360, 0.78, 45000);
              if (imgNum) clueImgsAdded++;
              const refTag = imgNum ? `[Image jointe n°${imgNum}]` : (label ? '' : '[vignette]');
              const parts = [label, refTag].filter(Boolean).join(' ');
              cdpLabels.push(`${parts || '?'}${im.actif ? ' [ACTIF]' : ''}`);
            }
            clueBodyLines.push('Éléments coup de pouce: ' + cdpLabels.join(', '));
          }
        }
        clueItems.push({ clueIndex: i + 1, titre: indTitre, texte: indTexte, notes: notesMerged, hasImg: clueImgsAdded > 0 });
        cluePreviewRows.push(`${indTitre}: ${indTexte ? indTexte.slice(0, 70).replace(/\s+/g, ' ') : '(sans texte)'}${clueImgsAdded ? ` [+${clueImgsAdded} img]` : ''}`);
      }

      const hasLineBreaks = hasDynLineBreaks(dyn);
      const hasRawPages = dynHasRawPages(dyn);
      const records = [];
      const lineByPage = new Map();
      const colInLineByPage = new Map();
      const richKeysSet = new Set();
      let minPage = Infinity, maxPage = 0;
      for (let k = 0; k < dyn.suspects.length; k++) {
        const s = dyn.suspects[k] || {};
        const sid = String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`);
        const pageNum = s.page_num != null ? Number(s.page_num) : 1;
        if (pageNum < minPage) minPage = pageNum;
        if (pageNum > maxPage) maxPage = pageNum;
        let ln = lineByPage.get(pageNum) || 1;
        let col = (colInLineByPage.get(pageNum) || 0) + 1;
        if (s.nouvelle_ligne && lineByPage.has(pageNum)) {
          ln += 1;
          col = 1;
        }
        lineByPage.set(pageNum, ln);
        colInLineByPage.set(pageNum, col);

        const fields = {};
        if (s.champs && typeof s.champs === 'object') {
          for (const [ck, cv] of Object.entries(s.champs)) {
            const val = (cv && typeof cv === 'object') ? cv.value : cv;
            if (val != null && String(val).trim() !== '') fields[ck] = String(val).trim();
          }
        }
        if (s.atelier) fields.atelier = String(s.atelier);
        if (s.poste) fields.poste = String(s.poste);
        if (s.anciennete != null) fields.anciennete = String(s.anciennete);
        if (s.code) fields.code = String(s.code);
        for (const [k2, v2] of Object.entries(s)) {
          if (skipKeys.has(k2) || v2 == null || v2 === '' || Array.isArray(v2)) continue;
          fields[k2] = String(v2);
        }
        for (const fk of Object.keys(fields)) richKeysSet.add(fk);
        const nomVal = String(
          s.nom || fields.Prénom || fields.Prenom || fields.Nom || fields.champ_1 || Object.values(fields).find(v => typeof v === 'string' && v.trim()) || ''
        ).trim();
        const badges = [...(s.badges || []), ...((s.badgeGroups || []).flat())]
          .filter(Boolean)
          .map(bg => baseName(String(bg)));
        const ordrePage = s.ordre_page != null ? s.ordre_page : (k + 1);
        records.push({ sid, nom: nomVal, nomNorm: foldMatch(nomVal), page_num: pageNum, ordre_page: ordrePage, line_num: ln, col_line: col, fields, badges });
      }
      analyzeSuspectTraits(records);
      const indicesPreview = cluePreviewRows.join('\n');

      const splitAnalysisAndJson = rawText => {
        const txt = String(rawText || '').trim();
        if (!txt) return { prose: '', parsed: null };
        const parsed = parseJsonFromAiText(txt);
        let prose = txt.replace(/```(?:json)?[\s\S]*?```/ig, '').trim();
        const firstBrace = prose.lastIndexOf('{');
        if (firstBrace >= 0 && /"(?:solved|analyse|culpritSid|culpritName|rules)"/.test(prose.slice(firstBrace))) {
          prose = prose.slice(0, firstBrace).trim();
        }
        return { prose, parsed };
      };

      const callWorkerTextOrJson = async (modelId, sys, prm, imgs, jsonMode) => {
        const res = await window.FB_SYNC.callAi({
          model: modelId,
          system: sys,
          prompt: prm,
          images: imgs,
          jsonMode: !!jsonMode
        });
        if (res && res.ok === false) {
          const errMsg = res.error || 'Impossible de résoudre cette enquête pour le moment.';
          const rl = res.code === 'rate_limit' || isRateLimitMsg(errMsg);
          if (rl) markModelRateLimited(modelId);
          return { workerError: errMsg, rateLimited: rl, modelUsed: (res && res.model) || modelId, res };
        }
        clearModelRateLimited(modelId);
        const modelUsed = (res && res.model) || modelId;
        const textCandidate = res && (res.text || res.output || res.result || res.answer || res.raw || res.candidates?.[0]?.content?.parts?.[0]?.text);
        const textStr = (typeof textCandidate === 'string') ? textCandidate.trim() : '';
        const objCandidate = (res && typeof res.solution === 'object' && res.solution !== null)
          ? res.solution
          : ((res && typeof res === 'object' && (typeof res.solved === 'boolean' || Array.isArray(res.rules))) ? res : null);

        let prose = '';
        let parsed = objCandidate;
        if (textStr) {
          const split = splitAnalysisAndJson(textStr);
          prose = split.prose || '';
          if (!parsed || (split.parsed && !parsed.rules && split.parsed.rules)) parsed = split.parsed;
        } else if (!parsed && typeof res?.solution === 'string') {
          const split = splitAnalysisAndJson(res.solution);
          prose = split.prose || '';
          parsed = split.parsed;
        }
        return { res, modelUsed, textStr, prose, parsed };
      };

      const runWithModel = async modelId => {
        try {
          let candidateRecords = records;
          let filterLogs = [];
          let pass1Analyse = '';
          let hybridUsed = false;
          let effectiveRules = [];

          let p1Diag = '';
          if (records.length > 60) {
            setProgress({ phase: 'Analyse des règles (1/3)…', model: modelId });
            const sampleLines = records.slice(0, 5).map(r => formatSuspectDetailedLine(r, records, hasLineBreaks, hasRawPages));
            const richFieldsList = [...richKeysSet].slice(0, 12);
            const rulesSys =
              `Tu es un compilateur logique d’enquêtes. On te donne les ${totalCluesCount} indices d’une enquête contenant ${records.length} suspects.\n` +
              `Un moteur JavaScript exact va filtrer les ${records.length} suspects (comptage exact de voyelles, lettres, accents, voisins, pages), puis tu vérifieras les survivants à l’étape 2.\n` +
              `CONSIGNE CRITIQUE : N’invente JAMAIS une règle incertaine. Si un indice est sémantique (fleur, métier, animal, image à reconnaître visuellement) ou ambigu, laisse-le dans "unhandledClues" pour l’étape 2 plutôt que de risquer d’éliminer le coupable.\n\n` +
              `SCOPES AUTORISÉS : "suspect" (garde si vrai), "exclude_suspect" (élimine si vrai), "exclude_page_if_any_suspect" (élimine TOUTE la page si au moins 1 suspect de cette page vérifie match), "require_page_if_any_suspect", "exclude_line_if_any_suspect", "require_line_if_any_suspect".\n\n` +
              `OPÉRATEURS DSL POUR "match" (snake_case uniquement) :\n` +
              `- Logique : {"op":"and","rules":[...]} | {"op":"or","rules":[...]} | {"op":"not","rule":{...}}\n` +
              `- Prénoms/mots : {"op":"name_in_fold","values":["Neige","Blanche"]} | {"op":"name_not_in_fold","values":[...]} | {"op":"contains_raw_chars","chars":["ë"]} | {"op":"forbids_raw_chars","chars":[...]} | {"op":"contains_substring","value":"..."} | {"op":"regex_raw","pattern":"..."}\n` +
              `- Initiale/finale : {"op":"starts_with_vowel","value":true} | {"op":"starts_with_consonant","value":true} | {"op":"starts_with_letters","letters":["a","b"]} | {"op":"ends_with_letters","letters":[...]} | {"op":"forbids_ends_with","letters":["a"]}\n` +
              `- Longueur/voyelles/consonnes : {"op":"len_cmp","cmp":"gte|lte|eq|gt|lt|ne","value":7} | {"op":"vowels_cmp","cmp":"...","value":N} | {"op":"consonants_cmp","cmp":"...","value":N}\n` +
              `- Lettres (sans accents) : {"op":"has_repeated_letter","value":true} (même lettre ≥2 fois, ex: c dans Lucrecia) | {"op":"has_consecutive_double","value":true} (2 lettres identiques côte à côte, ex: ll) | {"op":"contains_any_letter","letters":["h","u","g","o"]} | {"op":"contains_all_letters","letters":[...]} | {"op":"forbids_lowercase_letters","letters":["g","j","p","q","y"]} (minuscules uniquement !) | {"op":"forbids_letters","letters":[...]} | {"op":"code_letter_in_name","value":true|false} (la lettre du code d'accès apparaît-elle dans le prénom ?)\n` +
              `- Voisin (ordre de lecture) : {"op":"compare_neighbor","offset":1,"samePage":true,"metric":"vowels|consonants|len|first_letter|last_letter","cmp":"eq|ne|gt|lt|gte|lte"}\n` +
              `- Position/Champs/Badges : {"op":"page_in","values":[...]} | {"op":"page_not_in","values":[...]} | {"op":"page_parity","value":"even|odd"} | {"op":"ordre_cmp","cmp":"...","value":N} | {"op":"is_first_on_page","value":true} | {"op":"field_equals","field":"...","value":"..."} | {"op":"field_num_cmp","field":"...","cmp":"...","value":N} | {"op":"has_badge","values":[...]}\n\n` +
              `Réponds STRICTEMENT en JSON valide avec "analyse_indices" EN PREMIER :\n` +
              `{"analyse_indices":"Indice 1 : ... | Indice 2 : ...","unhandledClues":[],"rules":[{"clueIndex":1,"label":"Indice 1 : ...","scope":"suspect","match":{...}}]}`;

            const rulesPrompt = [
              '=== TÂCHE EXCEPTIONNELLE : EXTRACTION DES RÈGLES (NE PAS CHOISIR DE COUPABLE ICI) ===',
              'ATTENTION : La liste des suspects n’est PAS fournie dans cet appel préparatoire. N’écris PAS « RÉSULTAT DE L’ENQUÊTE » et ne devine AUCUN prénom final.',
              rulesSys,
              '',
              ...clueHeaderLines,
              ...clueBodyLines,
              '',
              `=== STRUCTURE DES SUSPECTS (${records.length}) ===`,
              `Pages : ${minPage} à ${maxPage}. Champs disponibles : nom (prénom), page_num${hasLineBreaks ? ', line_num, col_line' : ''}, ordre_page${richFieldsList.length ? ', ' + richFieldsList.join(', ') : ''}.`,
              'Exemples de suspects :',
              ...sampleLines,
              '',
              'RAPPEL FINAL : Réponds UNIQUEMENT par un bloc ```json { "analyse_indices": "...", "unhandledClues": [], "rules": [...] } ```.'
            ].join('\n');

            const p1 = await callWorkerTextOrJson(modelId, rulesSys, rulesPrompt, images, false);
            if (p1.workerError) return p1;
            const p1Keys = p1.res && typeof p1.res === 'object' ? Object.keys(p1.res).join(',') : typeof p1.res;
            const fromReason = (!p1.parsed || !Array.isArray(p1.parsed.rules)) ? parseJsonFromAiText(p1.parsed?.reason || p1.parsed?.analyse || '') : null;
            let rulesObj = (p1.parsed && Array.isArray(p1.parsed.rules))
              ? p1.parsed
              : ((fromReason && Array.isArray(fromReason.rules)) ? fromReason : parseJsonFromAiText(p1.textStr || ''));
            let rulesSource = 'ia';
            if (!rulesObj || !Array.isArray(rulesObj.rules) || !rulesObj.rules.length) {
              const fbRules = extractFrenchClueRulesFallback(clueItems);
              if (fbRules.length) {
                rulesObj = { analyse_indices: 'Règles extraites automatiquement des indices textuels français.', rules: fbRules };
                rulesSource = 'fallback_js';
              }
            }
            if (rulesObj && Array.isArray(rulesObj.rules) && rulesObj.rules.length) {
              pass1Analyse = cleanAiPlainText(rulesObj.analyse_indices || '');
              const evalRes = applyDeclarativeRules(records, rulesObj.rules);
              filterLogs = evalRes.logs || [];
              p1Diag = `${rulesSource}(${rulesObj.rules.length} règles, mode=${evalRes.mode}, surv=${evalRes.survivors.length})`;
              if (evalRes.mode === 'strict' || evalRes.mode === 'variant' || evalRes.mode === 'too_many') {
                effectiveRules = evalRes.effectiveRules || [];
              }
              if (evalRes.survivors.length >= 1 && evalRes.survivors.length <= 160) {
                candidateRecords = evalRes.survivors;
                hybridUsed = true;
              } else if (evalRes.survivors.length > 160 && evalRes.survivors.length < records.length * 0.45) {
                candidateRecords = evalRes.survivors.slice(0, 200);
                filterLogs.push(`Liste tronquée aux ${candidateRecords.length} premiers survivants sur ${evalRes.survivors.length}.`);
                hybridUsed = true;
              }
            } else {
              const p1Preview = (p1.textStr || (p1.parsed ? JSON.stringify(p1.parsed) : '')).slice(0, 180);
              p1Diag = `no_rules(clés=${p1Keys}, aperçu=${p1Preview})`;
            }
          }

          // Filet de sécurité déterministe même sur petites enquêtes (<=60 suspects) ou si Pass 1 n'a pas fourni de règles strictes
          if (!effectiveRules.length) {
            const fbRulesAll = extractFrenchClueRulesFallback(clueItems);
            if (fbRulesAll.length) {
              const fbCheck = evaluateSingleRuleSet(records, fbRulesAll);
              if (fbCheck.survivors.length >= 1) {
                effectiveRules = fbRulesAll;
              }
            }
          }

          const verifyCandidateWithAi = async rec => {
            const jsViolations = findViolatedRulesForRecord(rec, records, effectiveRules);
            if (jsViolations.length) {
              return { valid: false, source: 'js', reason: jsViolations.join(' ; '), jsOk: false, aiOk: false };
            }
            const jsOk = effectiveRules.length > 0;
            setProgress({ phase: `Vérification finale des ${totalCluesCount} indices…`, model: modelId });

            const pageMates = records.filter(x => x.page_num === rec.page_num);
            const lineMates = hasLineBreaks ? pageMates.filter(x => x.line_num === rec.line_num) : [];
            const cardLine = formatSuspectDetailedLine(rec, records, hasLineBreaks, hasRawPages);
            const rawSus = dyn.suspects.find((s, k) => String(s && s.id != null ? s.id : `${(s && s.page_num) || 1}_${k + 1}`) === String(rec.sid));
            const candImgs = [...images];
            let portraitTag = '';
            if (rawSus && (rawSus.img || rawSus.image_locale) && candImgs.length < 28) {
              const rawRef = rawSus.img || rawSus.image_locale;
              const urlP = /^data:|^blob:|^https?:/i.test(rawRef) ? rawRef : (dynAssetUrl(dyn, rawRef) || '');
              const shrunkP = urlP ? await shrinkDataUrlForAi(urlP, 640, 0.82, 160000) : '';
              const inlP = dataUrlToInlineImage(shrunkP);
              if (inlP) {
                candImgs.push(inlP);
                portraitTag = `Portrait du candidat : Image jointe n°${candImgs.length}.`;
              }
            }
            const auditSys =
              `Tu es un contrôleur logique impartial. Confronte CE suspect unique à CHACUN des ${totalCluesCount} indices (n°1 à n°${totalCluesCount}), un par un.\n` +
              `MÉTHODE : pour chaque indice, formule la règle demandée puis vérifie-la strictement sur la fiche exacte (ep, lettres_uniques, code_lettres, code_dans_prenom, len, V, C, rep, consec, desc_min, prec, suivant, champs, badges${portraitTag ? ', et son portrait joint' : ''}).\n` +
              `NE CHERCHE PAS un autre coupable. N’invente JAMAIS une contradiction absente des données.\n` +
              `Termine OBLIGATOIREMENT par :\n` +
              `- VERDICT_AUDIT : VALIDE (si AUCUN indice n’élimine ce candidat)\n` +
              `- VERDICT_AUDIT : ELIMINE | Indice X : <raison précise> (si AU MOINS UN indice l’élimine)\n` +
              `Et termine avec un bloc JSON : \`\`\`json {"eliminated": false, "violatedClues": [], "reason": "..."} \`\`\`.`;

            const auditPromptLines = [
              '=== CONTRÔLE MÉTHODIQUE D’UN SEUL CANDIDAT ===',
              auditSys,
              '',
              ...clueHeaderLines,
              ...clueBodyLines,
              '',
              '=== FICHE EXACTE DU CANDIDAT À CONTRÔLER ===',
              cardLine,
              portraitTag,
              pageMates.length
                ? `Prénoms présents sur la page ${rec.page_num} (${pageMates.length} suspect(s)) : ${pageMates.slice(0, 140).map(x => x.nom).join(', ')}${pageMates.length > 140 ? '…' : ''}`
                : '',
              (lineMates.length > 1)
                ? `Prénoms sur sa ligne (p${rec.page_num} L${rec.line_num}) : ${lineMates.map(x => x.nom).join(', ')}`
                : '',
              '',
              'Confronte chaque indice 1 à ' + totalCluesCount + ' un par un, puis conclus avec VERDICT_AUDIT : VALIDE ou VERDICT_AUDIT : ELIMINE | <motif>.'
            ].filter(Boolean);

            const pa = await callWorkerTextOrJson(modelId, auditSys, auditPromptLines.join('\n'), candImgs, false);
            if (pa.workerError) {
              if (pa.rateLimited) {
                return { valid: true, jsOk, aiOk: false, skippedReason: pa.workerError };
              }
              return { valid: true, jsOk, aiOk: false, skippedReason: pa.workerError };
            }
            const auditTxt = cleanAiPlainText(pa.textStr || '');
            if (pa.parsed && typeof pa.parsed.eliminated === 'boolean') {
              if (pa.parsed.eliminated) {
                const rsn = String(pa.parsed.reason || (Array.isArray(pa.parsed.violatedClues) ? pa.parsed.violatedClues.join(', ') : '') || 'Éliminé par un indice lors du contrôle IA.');
                return { valid: false, source: 'ai', reason: rsn, jsOk, aiOk: true };
              }
              return { valid: true, jsOk, aiOk: true };
            }
            const mVerdict = auditTxt.match(/VERDICT_AUDIT\s*:\s*(VALIDE|ELIMINE|ÉLIMIN[ÉE])(?:\s*[|:\-]\s*([^\n]+))?/i);
            if (mVerdict) {
              if (/ELIM|ÉLIM/i.test(mVerdict[1])) {
                return { valid: false, source: 'ai', reason: (mVerdict[2] || 'Éliminé par un indice lors du contrôle IA.').trim(), jsOk, aiOk: true };
              }
              return { valid: true, jsOk, aiOk: true };
            }
            return { valid: true, jsOk, aiOk: false };
          };

          const sysInstruction =
            `Tu es un détective logicien expert chargé de résoudre toute enquête du Club des Enquêteurs avec une méthode rigoureuse universelle.\n` +
            `MÉTHODE OBLIGATOIRE EN 3 ÉTAPES :\n` +
            `1) Décomposer CHAQUE indice du n°1 au n°${totalCluesCount} (textes, images jointes, coups de pouce, notes) sans en oublier ni en inventer.\n` +
            `2) Croiser progressivement les critères exacts (orthographe ep, code_dans_prenom, voyelles V, consonnes C, répétitions rep/consec, descendantes desc_min, voisins prec/suivant, page/ligne/rang, champs, badges).\n` +
            `3) Confrontation finale : avant de nommer le coupable, re-tester ce suspect contre chaque indice 1..${totalCluesCount} pour vérifier zéro contradiction.\n` +
            (hasPortraits
              ? `Note : certains portraits individuels ne sont pas tous joints dans cette passe ; exploite d’abord tous les critères sûrs.\n`
              : `Toutes les données exactes sont fournies.\n`) +
            `FORMAT DE RÉPONSE OBLIGATOIRE :\n` +
            `Réponds en texte clair SANS astérisques Markdown (pas de **).\n` +
            `Écris d’abord une section "ANALYSE :" indice par indice, puis termine par un bloc JSON valide contenant "analyse" EN PREMIER et "reason" sur UNE SEULE phrase courte :\n` +
            "```json\n" +
            `{\n  "analyse": "Vérification indice 1..${totalCluesCount} sur les candidats restants...",\n  "solved": true,\n  "confidence": "high",\n  "culpritSid": "sid exact",\n  "culpritName": "nom exact",\n  "culpritValues": ["valeur 1", "valeur 2"],\n  "reason": "Une seule phrase courte résumant pourquoi ce suspect valide tous les indices."\n}\n` +
            "```\n" +
            `Si tu ne peux vraiment pas conclure sans deviner, mets "solved":false et explique pourquoi dans "analyse" et "reason".`;

          const rejected = [];
          const MAX_RETRIES = 2;
          let lastAttemptMeta = { modelUsed: modelId, debugMeta: null };

          for (let passIdx = 0; passIdx <= MAX_RETRIES; passIdx++) {
            const rejectedIds = new Set(rejected.map(x => x.rec.sid));
            const activePool = candidateRecords.filter(r => !rejectedIds.has(r.sid));
            if (!activePool.length) {
              return {
                solution: {
                  solved: false,
                  confidence: 'low',
                  reason: 'Aucun suspect restant ne valide l’ensemble des indices.',
                  analyse: '',
                  modelUsed: lastAttemptMeta.modelUsed || modelId,
                  debugMeta: lastAttemptMeta.debugMeta
                }
              };
            }

            setProgress({
              phase: passIdx > 0
                ? `Nouvel essai de vérification (${passIdx + 1})…`
                : (hybridUsed
                  ? 'Croisement des indices (2/3)…'
                  : 'Analyse des indices…'),
              model: modelId
            });

            const isFocusedList = activePool.length <= 200;
            const suspectLines = activePool.map(r => {
              if (isFocusedList) return formatSuspectDetailedLine(r, records, hasLineBreaks, hasRawPages);
              const posParts = [];
              if (hasRawPages || r.page_num > 1) posParts.push(`p${r.page_num}`);
              if (hasLineBreaks) posParts.push(`L${r.line_num} col${r.col_line}`);
              posParts.push(`#${r.ordre_page}`);
              const nxt = r.nextOnPageIdx >= 0 ? records[r.nextOnPageIdx] : (r.nextIdx >= 0 ? records[r.nextIdx] : null);
              const letterInfo = r.len ? ` [len=${r.len},V=${r.vowelsCount},C=${r.consCount}${r.hasRepLetter ? ',rep' : ''}${r.hasConsecDouble ? ',consec' : ''}${r.lowerDesc.length ? ',desc' : ''}${nxt ? `,nxtV=${nxt.vowelsCount}` : ''}]` : '';
              const fieldStr = Object.entries(r.fields).map(([fk, fv]) => `${fk}=${fv}`).join(' ');
              return `[${r.sid}] ${r.nom} (${posParts.join(' ')})${letterInfo}${fieldStr ? ' ' + fieldStr : ''}`;
            });

            const finalPromptLines = [
              ...clueHeaderLines,
              ...clueBodyLines,
              ''
            ];
            if (hybridUsed && filterLogs.length) {
              finalPromptLines.push(`=== PRÉ-FILTRAGE EXACT JAVASCRIPT (${records.length} → ${candidateRecords.length}) ===`);
              finalPromptLines.push(...filterLogs);
              if (pass1Analyse) finalPromptLines.push(`Analyse des règles : ${pass1Analyse}`);
              finalPromptLines.push('');
            }
            if (rejected.length) {
              finalPromptLines.push('=== PISTES DÉJÀ CONTRÔLÉES ET ÉLIMINÉES (INTERDICTION DE LES CHOISIR) ===');
              for (const rj of rejected) {
                finalPromptLines.push(`- [${rj.rec.sid}] ${rj.rec.nom} (p${rj.rec.page_num}) : ÉLIMINÉ (${rj.reason})`);
              }
              finalPromptLines.push('');
            }
            finalPromptLines.push(`=== ${hybridUsed ? `CANDIDATS SURVIVANTS (${activePool.length} sur ${records.length})` : `LISTE DES SUSPECTS (${activePool.length}${activePool.length < records.length ? ` sur ${records.length}` : ''})`} ===`);
            finalPromptLines.push('IMPORTANT : Les valeurs ep (épellation), lettres_uniques, code_lettres, code_dans_prenom (OUI/NON exact), len, V (voyelles exactes), C, rep, consec, desc_min et suivant sont calculées EXACTEMENT caractère par caractère : utilise-les sans les recalculer de tête.');
            finalPromptLines.push(...suspectLines);
            finalPromptLines.push('');
            finalPromptLines.push('CONSIGNE DE FORMAT FINAL : Écris d’abord ton raisonnement en français clair (sans astérisques ** ni $), puis termine par le bloc ```json { "analyse": "...", "solved": true, "confidence": "high", "culpritSid": "...", "culpritName": "...", "culpritValues": ["...", "..."], "reason": "1 phrase courte" } ```.');

            const fullPrompt = finalPromptLines.join('\n');
            const p2 = await callWorkerTextOrJson(modelId, sysInstruction, fullPrompt, images, false);
            if (p2.workerError) return p2;

            const { res, modelUsed, textStr, prose } = p2;
            let parsed = p2.parsed;
            const rawPreview = textStr || (parsed ? JSON.stringify(parsed) : (res ? JSON.stringify(res) : ''));

            if ((!parsed || !parsed.solved) && textStr) {
              const plainRec = parsePlainTextCulprit(textStr, activePool, records);
              if (plainRec) {
                parsed = {
                  solved: true,
                  confidence: hybridUsed ? 'high' : 'medium',
                  culpritSid: plainRec.sid,
                  culpritName: plainRec.nom,
                  reason: `${plainRec.nom}${plainRec.page_num != null ? ` (Page ${plainRec.page_num})` : ''} correspond aux critères analysés.`
                };
              }
            }

            const cleanedProse = (prose || '').replace(/\n*-{3,}\s*\n*RÉSULTAT\s+DE\s+L['’]ENQUÊTE\s*:[\s\S]*$/i, '').trim();
            const prelimNorm = normalizeReasonAndAnalyse(
              [cleanedProse, String(parsed?.analyse || parsed?.analysis || parsed?.raisonnement || parsed?.steps || '')].filter(Boolean).join('\n\n'),
              String(parsed?.reason || parsed?.explication || parsed?.summary || ''),
              parsed?.culpritName || '',
              null
            );

            const filterHeader = (hybridUsed && filterLogs.length)
              ? `Filtrage exact (${records.length} → ${candidateRecords.length} candidats) :\n• ${filterLogs.join('\n• ')}`
              : '';
            const fullAnalyseTxt = [filterHeader, prelimNorm.analyse].filter(Boolean).join('\n\n').trim();

            const debugMeta = {
              indicesCount: totalCluesCount,
              textCluesCount,
              imagesCount: images.length,
              suspectsCount: records.length,
              filteredCandidatesCount: hybridUsed ? candidateRecords.length : records.length,
              hybridUsed,
              p1Diag,
              promptChars: fullPrompt.length,
              resKeys: res && typeof res === 'object' ? Object.keys(res) : [typeof res],
              rawTextLen: rawPreview.length,
              hadAnalyseProse: !!cleanedProse,
              hadAnalyseJson: !!(parsed?.analyse || parsed?.analysis),
              indicesPreview,
              retriesCount: passIdx,
              rawPreview: (p1Diag ? `[Pass1: ${p1Diag}]\n` : '') + rawPreview.slice(0, 1100)
            };
            lastAttemptMeta = { modelUsed, debugMeta };

            if (!parsed || !parsed.solved) {
              return {
                solution: {
                  solved: false,
                  confidence: parsed?.confidence || 'low',
                  reason: 'Impossible de conclure avec certitude sur cette enquête.',
                  analyse: '',
                  modelUsed,
                  debugMeta
                }
              };
            }

            const matchBySid = records.find(r => r.sid === String(parsed.culpritSid || '').trim());
            const matchByName = !matchBySid && parsed.culpritName
              ? (activePool.find(r => r.nomNorm === foldMatch(parsed.culpritName)) || records.find(r => r.nomNorm === foldMatch(parsed.culpritName)))
              : null;
            const rec = matchBySid || matchByName || null;
            if (!rec) {
              return {
                solution: {
                  solved: false,
                  confidence: 'low',
                  reason: 'Aucun suspect valide de la liste n’a pu être confirmé.',
                  analyse: '',
                  modelUsed,
                  debugMeta
                }
              };
            }

            if (rejectedIds.has(rec.sid)) {
              rejected.push({ rec, reason: 'Candidat déjà rejeté précédemment.' });
              continue;
            }

            const audit = await verifyCandidateWithAi(rec);
            if (!audit.valid) {
              rejected.push({ rec, reason: audit.reason });
              if (passIdx < MAX_RETRIES && activePool.some(r => r.sid !== rec.sid)) {
                continue;
              }
              return {
                solution: {
                  solved: false,
                  confidence: 'low',
                  reason: 'Les pistes testées ont été éliminées par au moins un indice lors du contrôle final.',
                  analyse: '',
                  modelUsed,
                  debugMeta: { ...debugMeta, rejectedCount: rejected.length }
                }
              };
            }

            const finalNorm = normalizeReasonAndAnalyse(fullAnalyseTxt, prelimNorm.reason, rec.nom, rec.page_num);
            const buildExpectedValues = () => {
              if (!reponseChamps.length) {
                if (Array.isArray(parsed.culpritValues) && parsed.culpritValues.length) return parsed.culpritValues.map(String);
                return [rec.nom, rec.fields.code || (rec.page_num > 1 ? String(rec.page_num) : '')].filter(Boolean);
              }
              return reponseChamps.map((ch, idx) => {
                const fc = foldMatch(ch);
                if (idx === 0 || /prenom|nom/.test(fc)) return rec.nom;
                if (/page/.test(fc)) return String(rec.page_num);
                for (const [fk, fv] of Object.entries(rec.fields || {})) {
                  if (foldMatch(fk) === fc || foldMatch(fk).includes(fc) || fc.includes(foldMatch(fk))) return String(fv);
                }
                if (Array.isArray(parsed.culpritValues) && parsed.culpritValues[idx]) return String(parsed.culpritValues[idx]);
                return '';
              });
            };
            return {
              solution: {
                solved: true,
                confidence: parsed.confidence || 'medium',
                sid: rec.sid,
                name: rec.nom,
                pageNum: rec.page_num,
                ordrePage: rec.ordre_page,
                values: buildExpectedValues(),
                fields: rec.fields,
                reason: finalNorm.reason,
                analyse: '',
                verifiedJs: !!audit.jsOk,
                verifiedAi: !!audit.aiOk,
                effectiveRules,
                modelUsed,
                debugMeta: { ...debugMeta, rejectedCount: rejected.length }
              }
            };
          }

          return {
            solution: {
              solved: false,
              confidence: 'low',
              reason: 'Impossible de confirmer un coupable sans contradiction avec les indices.',
              analyse: '',
              effectiveRules,
              modelUsed: lastAttemptMeta.modelUsed || modelId,
              debugMeta: lastAttemptMeta.debugMeta
            }
          };
        } catch (mErr) {
          const mMsg = String(mErr?.message || '');
          const rl = mErr?.code === 'rate_limit' || Number(mErr?.status || 0) === 429 || isRateLimitMsg(mMsg);
          if (rl) {
            markModelRateLimited(modelId);
            return {
              workerError: 'Service momentanément saturé. Réessayez dans quelques instants.',
              rateLimited: true,
              modelUsed: modelId
            };
          }
          throw mErr;
        }
      };

      let attempt = await runWithModel(workerModel);
      if (attempt.rateLimited && workerModel !== 'gemini-3.5-flash-lite' && !isModelRateLimited('gemini-3.5-flash-lite')) {
        setProgress({ phase: 'Analyse des indices en cours…', model: 'gemini-3.5-flash-lite' });
        const fallbackLite = await runWithModel('gemini-3.5-flash-lite');
        if (fallbackLite && !fallbackLite.rateLimited) {
          attempt = fallbackLite;
          b._solError = '';
        }
      } else if (requestedModel === 'auto' && (!attempt.solution || !attempt.solution.solved) && !isModelRateLimited('gemini-3.8-flash')) {
        try {
          setProgress({ phase: 'Vérification approfondie des indices…', model: 'gemini-3.8-flash' });
          const escalated = await runWithModel('gemini-3.8-flash');
          if (escalated && escalated.solution && (escalated.solution.solved || !attempt.solution)) {
            attempt = escalated;
          }
        } catch (escErr) {
          console.warn('Auto escalation to 3.8-flash skipped:', escErr);
        }
      }

      if (attempt.workerError && !attempt.solution) {
        b._solError = attempt.workerError;
        if (!silent) toast(attempt.workerError, attempt.rateLimited ? 5500 : 3800);
        return null;
      }
      const solution = attempt.solution;
      if (!attempt.rateLimited) b._solError = '';
      dyn._solution = solution;
      b._sol = solution;
      if (S.cur && S.cur.id === bookId && S.dyn) S.dyn._solution = solution;
      await dbPut('files', JSON.parse(JSON.stringify(dyn)), bookId);
      await dbPut('books', JSON.parse(JSON.stringify(b)));
      window.FB_SYNC && window.FB_SYNC.pushBookAndFile(b, true);
      if (!silent && !solution.solved) {
        toast('Impossible de vérifier automatiquement cette enquête pour le moment.', 3200);
      }
      return solution;
    } catch (err) {
      console.warn('Solve Worker AI error:', err);
      const code = String(err?.code || '').toLowerCase();
      const status = Number(err?.status || 0);
      const rawMsg = String(err?.message || '');
      let errMsg = rawMsg || 'Impossible de vérifier les indices pour le moment. Vérifiez votre connexion ou réessayez.';
      if (!navigator.onLine) {
        errMsg = 'Hors-ligne : connectez-vous à Internet pour vérifier les indices.';
      } else if (code === 'not_signed_in' || status === 401) {
        errMsg = 'Connectez-vous avec Google pour activer la vérification.';
      } else if (code === 'too_large' || status === 413) {
        errMsg = 'Images trop lourdes pour une vérification automatique.';
      } else if (code === 'rate_limit' || status === 429 || isRateLimitMsg(rawMsg)) {
        errMsg = 'Service momentanément saturé. Réessayez dans quelques instants.';
      }
      if (b) b._solError = errMsg;
      if (!silent) toast(errMsg, (code === 'rate_limit' || status === 429) ? 5500 : 4200);
      return null;
    } finally {
      SOLVING_BOOKS.delete(bookId);
      SOLVE_PROGRESS.delete(bookId);
      notifySolveChange(bookId);
    }
  })();
  SOLVING_BOOKS.set(bookId, p);
  notifySolveChange(bookId);
  return p;
}

function isCluesOnlyPayload(data) {
  if (isScenesDyn(data)) return false;
  return !!(data && Array.isArray(data.indices) && data.indices.length && (data.mode === 'clues_only' || !Array.isArray(data.suspects) || !data.suspects.length));
}

function openCluesImportModal(data, extraAssets = {}) {
  const dynBooks = (S.books || []).filter(b => b && b.kind === 'dynamic');
  if (!dynBooks.length) {
    toast('Aucune enquête scannée dans votre bibliothèque pour y associer ces indices.', 4500);
    return Promise.resolve(false);
  }
  const srcTitle = cleanTitle((data.meta && data.meta.titre) || '');
  const srcFold = foldMatch(srcTitle);
  let defaultBook = (S.cur && S.cur.kind === 'dynamic') ? S.cur : null;
  if (!defaultBook && srcFold) {
    defaultBook = dynBooks.find(b => foldMatch(b.title) === srcFold)
      || dynBooks.find(b => {
        const bf = foldMatch(b.title);
        return bf && (bf.includes(srcFold) || srcFold.includes(bf));
      })
      || null;
  }
  if (!defaultBook) defaultBook = dynBooks[0];

  const scannedCount = Array.isArray(data.indices) ? data.indices.length : 0;
  const cdpCount = (data.indices || []).filter(ind => ind && ind.coup_de_pouce).length;
  const assetCount = Object.keys(Object.assign({}, data.assets || {}, extraAssets || {})).length;

  const sel = h('select', { style: 'width:100%;padding:9px 10px;border-radius:8px;background:var(--card);color:var(--tx);border:1px solid var(--bd);font-size:14px' },
    dynBooks.map(b => h('option', { value: b.id, selected: b.id === defaultBook.id },
      `${b.title} (${(b.clues || []).length} indice${(b.clues || []).length > 1 ? 's' : ''})`)));

  const body = h('div', {},
    h('div', { class: 'cloud-box', style: 'margin:0 0 10px;padding:10px 12px;font-size:13px' },
      srcTitle ? h('div', { style: 'font-weight:700;margin-bottom:4px' }, srcTitle) : null,
      h('div', {}, `${scannedCount} indice${scannedCount > 1 ? 's' : ''} · ${cdpCount} coup${cdpCount > 1 ? 's' : ''} de pouce · ${assetCount} image${assetCount > 1 ? 's' : ''}`)),
    h('div', { style: 'font-size:13px;color:var(--mut);margin:0 0 4px' }, 'Associer à l’enquête :'),
    sel,
    h('p', { class: 'hint', style: 'margin:10px 0 0' }, 'Remplace tous les indices de cette enquête tout en conservant vos suspects et votre avancée.'));

  return new Promise(resolve => {
    openModal('Remplacer les indices', body, [
      { label: 'Annuler', value: 0, fn: () => resolve(false) },
      {
        label: 'Remplacer les indices',
        cls: 'pri',
        close: false,
        fn: async m => {
          const targetId = sel.value;
          const targetBook = S.books.find(b => b.id === targetId);
          if (!targetBook) { toast('Enquête cible introuvable'); return false; }
          let dyn = (S.cur && S.cur.id === targetId && S.dyn) ? S.dyn : await dbGet('files', targetId);
          if (!dyn || typeof dyn !== 'object') { toast('Données de l’enquête introuvables'); return false; }

          dyn = JSON.parse(JSON.stringify(dyn));
          const keptAssets = {};
          for (const [ak, av] of Object.entries(dyn.assets || {})) {
            if (!/^images_indices\//i.test(ak)) keptAssets[ak] = av;
          }
          dyn.assets = Object.assign(keptAssets, data.assets || {}, extraAssets || {});
          const incomingIndices = JSON.parse(JSON.stringify(data.indices || []));

          dyn.indices = incomingIndices;
          targetBook.clues = dynCluesFromIndices(dyn.indices, dyn);
          targetBook.clueIdx = 0;

          if (data.meta && data.meta.url_reponse && !targetBook.officialUrl) {
            targetBook.officialUrl = data.meta.url_reponse;
            targetBook.linkDone = true;
          }
          delete dyn._solution;
          delete targetBook._sol;
          delete targetBook._solError;
          ensureSecretClueOrder(targetBook, dyn);
          hydrateBookCluesFromDyn(targetBook, dyn);
          targetBook.updatedAt = targetBook.updatedMs = Date.now();

          await dbPut('files', JSON.parse(JSON.stringify(dyn)), targetBook.id);
          await dbPut('books', JSON.parse(JSON.stringify(targetBook)));
          window.FB_SYNC && window.FB_SYNC.pushBookAndFile(targetBook);

          if (S.cur && S.cur.id === targetBook.id) {
            S.dyn = dyn;
            buildReader();
            await V.loadDynamic(targetBook, dyn);
            setClue(0, true);
            changed(true);
          } else {
            renderHome();
            toast(`${incomingIndices.length} indice(s) remplacés dans « ${targetBook.title} » ✓`, 4500, { label: 'Ouvrir', fn: () => openBook(targetBook.id) });
          }

          m.close(1);
          solveDynBook(targetBook.id, { silent: true });
          resolve(true);
          return false;
        }
      }
    ], { onclose: () => resolve(false) });
  });
}

async function addBooks(files) {
  const all = [...files];
  const pdfs = all.filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  const htmls = all.filter(f => /\.html?$/i.test(f.name) || f.type === 'text/html');
  const jsons = all.filter(f => /\.json$/i.test(f.name) || f.type === 'application/json');
  const imgs = all.filter(f => /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name) || (f.type && f.type.startsWith('image/')));
  const sharedAssets = (jsons.length && imgs.length) ? await buildAssetMap(imgs) : {};

  if (!pdfs.length && !htmls.length && !jsons.length && imgs.length) {
    toast('Sélectionnez le fichier PDF, JSON ou HTML de l’enquête (avec ou sans ses images)');
    return;
  }

  for (const f of pdfs) {
    try {
      toast('Chargement de « ' + f.name + ' »…', 8000);
      const buf = await f.arrayBuffer(); const id = await hashBuf(buf);
      if (S.books.find(b => b.id === id)) { toast('Cette enquête est déjà dans la bibliothèque'); continue; }
      const doc = await pdfjsLib.getDocument({ data: buf.slice(0) }).promise;
      const c = await renderThumb(doc, 1, 420); const cover = c.toDataURL('image/jpeg', 0.8);
      const now = Date.now();
      const book = { id, title: cleanTitle(f.name), addedAt: now, updatedAt: now, updatedMs: now, lastOpened: 0, status: 'new', culprit: '', culpritId: '', officialUrl: '', numPages: doc.numPages, cover, clues: [], clueIdx: 0, cluePage: null, clueRect: null, notes: [], pinNote: null, disabled: [], linkDone: false, suspectTotal: null, suspectSchema: { label1: 'Prénom', label2: 'Numéro de page' }, suspectSetupDone: false, draftAttempt: null, ann: [], crossSize: null, crossTh: null, pos: null, attempts: [] };
      const pend = await dbGet('pending', id); if (pend) { Object.assign(book, pend, { id, cover, numPages: doc.numPages }); normNotes(book); await dbDel('pending', id); }
      await dbPut('files', new Blob([buf], { type: 'application/pdf' }), id);
      await dbPut('books', JSON.parse(JSON.stringify(book))); S.books.push(book);
      window.FB_SYNC && window.FB_SYNC.pushBookAndFile(book);
      doc.destroy(); toast('Enquête ajoutée ✓');
    } catch (e) { console.error(e); toast('Impossible de lire ce PDF'); }
  }

  const addDyn = async (dyn, buf, rawName) => {
    const id = await hashBuf(buf);
    if (S.books.find(b => b.id === id)) { toast('Cette enquête est déjà dans la bibliothèque'); return null; }
    const scenesBook = isScenesDyn(dyn);
    const title = (dyn.meta && dyn.meta.titre) ? cleanTitle(dyn.meta.titre) : cleanTitle(rawName);
    const clues = dynCluesFromIndices(dyn.indices, dyn);
    const numPages = dynPageCount(dyn);
    const cover = await makeDynCover(title, dyn);
    const now = Date.now();
    const book = {
      id, kind: 'dynamic', isScenes: scenesBook || undefined, title, addedAt: now, updatedAt: now, updatedMs: now, lastOpened: 0, status: 'new', culprit: '', culpritId: '',
      officialUrl: (dyn.meta && dyn.meta.url_reponse) || '',
      numPages, cover, clues, clueIdx: 0, cluePage: null, clueRect: null, notes: [], pinNote: null, disabled: [],
      linkDone: !!(dyn.meta && dyn.meta.url_reponse),
      suspectTotal: scenesBook
        ? ((dyn.meta && (dyn.meta.nb_suspects || dyn.meta.nb_attendu)) || 100)
        : ((dyn.meta && dyn.meta.nb_attendu) || (dyn.suspects || []).length || null),
      suspectSchema: scenesBook
        ? ((dyn.meta && Array.isArray(dyn.meta.reponse_champs) && dyn.meta.reponse_champs.length)
            ? inferDynSchema(dyn)
            : { fields: ['Numéro du suspect'], label1: 'Numéro du suspect', label2: '' })
        : inferDynSchema(dyn),
      suspectSetupDone: true, draftAttempt: null, ann: [],
      crossSize: null, crossTh: null, pos: null, attempts: [], cardAsked: true,
      keepPages: scenesBook ? true : undefined,
      sceneScroll: scenesBook ? 'h' : undefined,
      sceneState: scenesBook ? { marks: {}, targets: {}, eliminated: {}, appearances: {} } : undefined,
      orderMatters: scenesBook ? true : ((dyn.meta && typeof dyn.meta.ordre_compte === 'boolean') ? dyn.meta.ordre_compte : undefined)
    };
    const pend = await dbGet('pending', id); if (pend) { Object.assign(book, pend, { id, kind: 'dynamic', isScenes: scenesBook || undefined, cover, numPages }); normNotes(book); if (scenesBook) ensureSceneState(book); await dbDel('pending', id); }
    await dbPut('files', JSON.parse(JSON.stringify(dyn)), id);
    await dbPut('books', JSON.parse(JSON.stringify(book)));
    S.books.push(book);
    window.FB_SYNC && window.FB_SYNC.pushBookAndFile(book);
    toast(scenesBook ? 'Enquête à décors ajoutée ✓' : 'Enquête dynamique ajoutée ✓');
    if (!scenesBook && !dyn._solution) solveDynBook(book.id, { silent: true });
    return book;
  };
  window.__addDynDirect = addDyn;

  for (const f of jsons) {
    try {
      toast('Chargement de « ' + f.name + ' »…', 8000);
      const buf = await f.arrayBuffer();
      const text = new TextDecoder().decode(buf);
      const data = JSON.parse(text);
      if (data && data.format === 'enquetes-backup') { await applyBackup(data, true); continue; }
      if (isCluesOnlyPayload(data)) {
        await openCluesImportModal(data, sharedAssets);
        continue;
      }
      if (!data || (!Array.isArray(data.suspects) && !isScenesDyn(data))) { toast('JSON non reconnu (attendu : suspects, décors et indices)'); continue; }
      const dyn = {
        meta: data.meta || {},
        indices: data.indices || [],
        suspects: Array.isArray(data.suspects) ? data.suspects : [],
        scenes: Array.isArray(data.scenes) ? data.scenes : undefined,
        suspect_counts: data.suspect_counts && typeof data.suspect_counts === 'object' ? data.suspect_counts : undefined,
        suspect_scenes: data.suspect_scenes && typeof data.suspect_scenes === 'object' ? data.suspect_scenes : undefined,
        assets: Object.assign({}, data.assets || {}, sharedAssets)
      };
      if (isScenesDyn(data)) dyn.meta.mode = 'scenes';
      await addDyn(dyn, buf, f.name);
    } catch (e) { console.error(e); toast('Impossible de lire ce fichier JSON'); }
  }

  for (const f of htmls) {
    try {
      toast('Chargement de « ' + f.name + ' »…', 8000);
      const buf = await f.arrayBuffer();
      const text = new TextDecoder().decode(buf);
      const dyn = parseVerificationHtml(text, f.name);
      await addDyn(dyn, buf, f.name);
    } catch (e) { console.error(e); toast('Impossible de lire ce fichier HTML'); }
  }

  await refreshPend(); renderHome();
}

/* ---------------------------------------------------------------- ouverture d'une enquête */
async function openBook(id) {
  const book = S.books.find(b => b.id === id); if (!book) return;
  try {
    toast('Ouverture…', 6000);
    let stored = await dbGet('files', id);
    if (!stored && window.FB_SYNC && window.FB_SYNC.getState().signedIn) {
      toast('Téléchargement depuis le cloud…', 10000);
      const ok = await window.FB_SYNC.downloadBookFile(book);
      if (ok) stored = await dbGet('files', id);
    }
    if (!stored) { toast(book.kind === 'dynamic' ? 'Données de l’enquête introuvables' : 'PDF introuvable sur cet appareil'); return; }
    if (book.kind === 'dynamic') {
      const dyn = typeof stored === 'string' ? JSON.parse(stored) : stored;
      const scenesBook = isScenesBook(book, dyn);
      if (scenesBook) {
        book.isScenes = true;
        if (!book.sceneScroll) book.sceneScroll = 'h';
        ensureSceneState(book);
      }
      if (S.doc) { try { S.doc.destroy(); } catch (e) { } S.doc = null; }
      normNotes(book); S.cur = book; S.dyn = dyn; S.undo = []; S.redo = []; S.sel = null; S.tool = null; S.showAllPages = false; S.optsOpen = false; S.zen = false; S.clueCollapsed = false; S.pageStrip = false;
      book.lastOpened = Date.now(); book.numPages = dynPageCount(dyn);
      $('#home').classList.add('hidden'); $('#reader').classList.remove('hidden');
      ensureSecretClueOrder(book, dyn);
      hydrateBookCluesFromDyn(book, dyn);
      buildReader(); await V.loadDynamic(book, dyn); setClue(book.clueIdx || 0, true); setSave('saved'); changed(true);
      $('#toast') && ($('#toast').style.display = 'none');
      if (!S.settings.tutoReader) { await startTuto('reader'); S.settings.tutoReader = true; saveSettings(); }
      if (!scenesBook && !dynOrderKnown(book, dyn)) await askDynOrderMatters(book, dyn);
      const miss = dynMissingAssets(dyn);
      if (miss.length) toast(`${miss.length} image(s) manquante(s) — Menu ≡ > Préparation > Associer des images`, 3600);
      return;
    }
    const doc = await pdfjsLib.getDocument({ data: await stored.arrayBuffer() }).promise;
    if (S.doc) { try { S.doc.destroy(); } catch (e) { } }
    normNotes(book); S.cur = book; S.doc = doc; S.dyn = null; S.undo = []; S.redo = []; S.sel = null; S.tool = null; S.showAllPages = false; S.optsOpen = false; S.zen = false; S.clueCollapsed = false; S.pageStrip = false;
    book.lastOpened = Date.now(); book.numPages = doc.numPages;
    $('#home').classList.add('hidden'); $('#reader').classList.remove('hidden');
    buildReader(); await V.load(doc, book); setClue(book.clueIdx || 0, true); setSave('saved'); changed(true);
    $('#toast') && ($('#toast').style.display = 'none');
    if (!S.settings.tutoReader) { await startTuto('reader'); S.settings.tutoReader = true; saveSettings(); }
    if (!book.clues.length) openClueSetup({ wizard: true }); else if (!book.linkDone) openLinkSetup({ wizard: true }); else if (!book.suspectSetupDone) openSuspectSetup({ wizard: true }); else if (!book.cardAsked && !book.crossSize) setTimeout(askCards, 400);
  } catch (e) { console.error(e); toast('Erreur à l’ouverture de l’enquête'); goHome(); }
}
async function goHome() {
  if (S.uiEdit) endUiEdit();
  S.zen = false; S.pageStrip = false;
  V.savePos(); if (S.cur) await doSave(true);
  S.cur = null; S.dyn = null; $('#reader').classList.add('hidden'); $('#home').classList.remove('hidden'); V.unload(); renderHome(); homeChecks();
}

/* ---------------------------------------------------------------- lecteur : interface */
const colorOf = a => { const c = S.cur.clues.find(c => c.id === a.clue); return c ? c.color : (a.color || PALETTE[0]); };
const curClue = () => S.cur && S.cur.clues[S.cur.clueIdx];
const curColor = () => (curClue() || {}).color || S.lastCol;

function longBtn(btn, onTap, onLong) {
  let t = null, fired = false, down = false;
  btn.addEventListener('pointerdown', () => { fired = false; down = true; clearTimeout(t); t = setTimeout(() => { fired = true; navigator.vibrate && navigator.vibrate(12); onLong(); }, 450); });
  btn.addEventListener('pointerup', () => { clearTimeout(t); if (down && !fired) { down = false; onTap(); } down = false; });
  btn.addEventListener('pointerleave', () => { clearTimeout(t); down = false; }); btn.addEventListener('pointercancel', () => { clearTimeout(t); down = false; });
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
function longOnlyBtn(btn, onLong, hintMsg = 'Appui long requis') {
  let t = null, fired = false, down = false;
  const clearHold = () => { clearTimeout(t); btn.classList.remove('holding'); };
  btn.addEventListener('pointerdown', e => {
    if (e.button && e.button !== 0) return;
    fired = false; down = true;
    clearTimeout(t);
    btn.classList.add('holding');
    t = setTimeout(() => {
      fired = true; down = false;
      btn.classList.remove('holding');
      navigator.vibrate && navigator.vibrate(14);
      onLong();
    }, 480);
  });
  btn.addEventListener('pointerup', () => {
    clearHold();
    if (down && !fired && hintMsg) toast(hintMsg, 1500);
    down = false;
  });
  btn.addEventListener('pointerleave', () => { clearHold(); down = false; });
  btn.addEventListener('pointercancel', () => { clearHold(); down = false; });
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
function toggleZen(force) {
  S.zen = force !== undefined ? !!force : !S.zen;
  const r = $('#reader'); if (!r) return;
  r.classList.toggle('zen', S.zen);
  if (S.zen) { S.pageStrip = false; updatePageStrip(); }
  V.layout();
}
function toggleClueCollapse(force) {
  S.clueCollapsed = force !== undefined ? !!force : !S.clueCollapsed;
  const cb = $('#cluebar'), b = $('#ccol');
  if (cb) cb.classList.toggle('collapsed', S.clueCollapsed);
  if (b) { b.innerHTML = ''; b.append(ic(S.clueCollapsed ? 'down' : 'up', 14)); b.setAttribute('aria-label', S.clueCollapsed ? 'Déplier l’indice' : 'Replier l’indice'); }
  updateClueScrollHint(); V.layout();
}
function updateClueScrollHint() {
  const cm = $('#cmain'), tx = $('#ctext'); if (!cm || !tx) return;
  requestAnimationFrame(() => {
    const more = !S.clueCollapsed && (tx.scrollHeight - tx.clientHeight > 4) && (tx.scrollTop + tx.clientHeight < tx.scrollHeight - 4);
    cm.classList.toggle('has-more', more);
  });
}
function updateSuspectBadge() {
  const el = $('#csus'); if (!el || !S.cur) return;
  const sp = suspectProgress(S.cur);
  if (!sp) { el.style.display = 'none'; el.textContent = ''; return; }
  el.style.display = '';
  if (S.cur.isScenes || isScenesBook(S.cur, S.dyn)) {
    el.textContent = `${sp.crossed}/${sp.tot} élim. · ${sp.pct}%`;
    el.title = sp.spotTot > 0
      ? `${sp.markedSpots}/${sp.spotTot} persos surlignés · ${sp.crossed}/${sp.tot} élim.`
      : `${sp.crossed}/${sp.tot} élim.`;
  } else {
    el.textContent = `${sp.crossed}/${sp.tot} · ${sp.pct}%`;
  }
}
function togglePageStrip(force) {
  S.pageStrip = force !== undefined ? !!force : !S.pageStrip;
  updatePageStrip();
  V.layout();
}
function updatePageStrip() {
  const el = $('#pgstrip'); if (!el) return;
  el.classList.toggle('hidden', !S.pageStrip || !S.cur);
  if (!S.pageStrip || !S.cur) return;
  el.innerHTML = '';
  const dis = (S.dyn && V.isNativePaged && !V.isNativePaged()) ? [] : (S.cur.disabled || []);
  const autoSet = V.autoDoneSet ? V.autoDoneSet() : new Set();
  const annPgs = new Set((S.cur.ann || []).map(a => a.page));
  const np = V.pageCount ? V.pageCount() : S.cur.numPages;
  for (let i = 0; i < np; i++) {
    const hidden = (!S.settings.hide.pgoff && dis.includes(i)) || autoSet.has(i);
    if (hidden && !S.showAllPages) continue;
    const cls = 'pgchip' + (i === V.curPage ? ' cur' : '') + (hidden ? ' dim' : '') + (annPgs.has(i) ? ' has-ann' : '');
    el.append(h('button', { class: cls, onclick: () => { V.goTo(i); updatePageStrip(); } }, String(i + 1)));
  }
  const curBtn = el.querySelector('.pgchip.cur');
  if (curBtn && curBtn.scrollIntoView) curBtn.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function buildReader() {
  const r = $('#reader'); r.innerHTML = ''; r.classList.remove('zen', 'is-dyn', 'is-dyn-1p', 'is-scenes');
  const isDyn = !!(S.cur && S.cur.kind === 'dynamic');
  const isScenes = isScenesBook(S.cur, S.dyn);
  r.classList.toggle('is-dyn', isDyn);
  r.classList.toggle('is-scenes', isScenes);
  r.classList.toggle('is-dyn-1p', isDyn && !isScenes && S.cur.numPages <= 1);
  const tool = (k, icon, label) => { const b = h('button', { class: 'tb has-long', 'data-k': k }, ic(icon), h('span', {}, label)); longBtn(b, () => setTool(k), () => longTool(k)); return b; };
  const nb = h('button', { id: 'nbtn', 'aria-label': 'Notes' }, ic('note')); longBtn(nb, openClueNote, openNotesOverview);
  const pgb = h('button', { id: 'pgbtn', 'aria-label': 'Pages masquées' }, ic('pgoff'), h('span', { id: 'pgbadge' })); longBtn(pgb, togglePagesAll, toggleCurPage);
  const undoBtn = h('button', { class: 'tb has-long', 'data-k': 'undo', 'aria-label': 'Annuler (appui long = rétablir)' }, ic('undo'), h('span', {}, 'Annuler'));
  longBtn(undoBtn, doUndo, doRedo);
  const pbox = h('div', { id: 'pbox', class: 'has-long' },
    h('input', { id: 'pin', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', enterkeyhint: 'go', 'aria-label': 'Numéro de page',
      onfocus: e => { e.target.placeholder = e.target.value; e.target.value = ''; }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); },
      onblur: e => { const n = parseInt(e.target.value); const np = V.pageCount ? V.pageCount() : S.cur.numPages; if (n) V.goTo(clamp(n - 1, 0, np - 1)); V.refreshNum(); } }),
    h('span', { id: 'ptot' }, '/ ' + S.cur.numPages));
  longBtn(pbox, () => { const pin = $('#pin'); if (pin && document.activeElement !== pin) pin.focus(); }, () => { const pin = $('#pin'); pin && pin.blur(); togglePageStrip(); });
  const scTop = h('button', { class: 'ar has-long scbtn', type: 'button', 'aria-label': 'Aller tout en haut (appui long)' }, ic('toTop'));
  const scBot = h('button', { class: 'ar has-long scbtn', type: 'button', 'aria-label': 'Aller tout en bas (appui long)' }, ic('toBot'));
  longOnlyBtn(scTop, () => V.jumpTop && V.jumpTop(), '');
  longOnlyBtn(scBot, () => V.jumpBottom && V.jumpBottom(), '');
  const scnav = h('div', { id: 'scnav' }, scTop, scBot);
  const txEl = h('div', { id: 'ctext', onscroll: updateClueScrollHint });
  const sceneTargetsBar = isScenes ? h('div', { id: 'sc-clue-strip', class: 'sc-clue-targets hidden' }) : null;
  const sceneNavPanel = isScenes ? h('aside', { id: 'sc-nav-panel', class: 'sc-nav-panel', 'aria-label': 'Liste des décors' }) : null;
  const sceneToolBtns = isScenes ? [
    h('button', { class: 'tb sc-bar-btn', type: 'button', 'aria-label': 'Ouvrir le Calepin', onclick: () => openSceneNotebook('targets') }, ic('list', 18), h('span', {}, 'Calepin'))
  ] : [];
  const sceneDecorsBtn = isScenes ? h('button', { id: 'sc-decors-btn', class: 'sc-decors-btn', type: 'button', onclick: openSceneListModal, 'aria-label': 'Décors', title: 'Liste des décors' }, ic('img', 15), h('span', {}, 'Décors')) : null;
  r.append(
    h('div', { id: 'cluebar' },
      h('div', { id: 'cleft' }, h('span', { id: 'cdot' }), nb, pgb),
      h('div', { id: 'cwrap' }, h('div', { id: 'cmain' }, h('div', { id: 'ccount' }), txEl)),
      h('div', { id: 'cctl' },
        h('button', { onclick: openClueList, 'aria-label': 'Liste des indices' }, ic('list')),
        h('button', { onclick: () => stepClue(-1), 'aria-label': 'Indice précédent' }, ic('up')),
        h('button', { onclick: () => stepClue(1), 'aria-label': 'Indice suivant' }, ic('down')))),
    sceneTargetsBar,
    h('div', { id: 'vp' }, h('div', { id: 'stage' })),
    sceneNavPanel,
    h('button', { id: 'zenexit', onclick: () => toggleZen(false), 'aria-label': 'Afficher les barres' }, ic('shrink', 16), 'Afficher'),
    h('div', { id: 'opts', class: 'hidden' }),
    h('div', { id: 'pgstrip', class: 'hidden' }),
    h('div', { id: 'bar' },
      h('div', { class: 'row a' },
        ...sceneToolBtns,
        !isScenes ? tool('hl', 'hl', 'Surligner') : null,
        h('button', { class: 'tb', id: 'colbtn', onclick: () => pickColor(curClue() ? curClue().color : S.lastCol, c => setCurColor(c), S.cur && S.cur.clues.length ? S.cur.clueIdx : null) }, h('span', { class: 'sw', id: 'colsw' }), h('span', {}, 'Couleur')),
        !isScenes ? tool('cross', 'cross', 'Barrer') : null,
        !isScenes ? tool('brush', 'brush', 'Pinceau') : null,
        tool('erase', 'erase', 'Gomme'),
        undoBtn),
      h('div', { class: 'row b' },
        h('div', { id: 'navl' }, h('button', { id: 'sv', onclick: manualSave }), sceneDecorsBtn),
        h('div', { id: 'navmid' },
          h('div', { id: 'pnav' }, h('button', { class: 'ar', onclick: () => V.step(-1), 'aria-label': isScenes ? 'Décor précédent' : 'Page précédente' }, ic('left')),
            pbox,
            h('button', { class: 'ar', onclick: () => V.step(1), 'aria-label': isScenes ? 'Décor suivant' : 'Page suivante' }, ic('right'))),
          scnav),
        h('div', { id: 'navr' },
          h('button', { id: 'zrst', class: 'zrst hidden', onclick: () => V.resetZoom(), 'aria-label': 'Réinitialiser le zoom' }, '100 %'),
          h('button', { id: 'zenbtn', onclick: () => toggleZen(true), 'aria-label': 'Plein écran' }, ic('expand', 18)),
          h('button', { id: 'mbtn', onclick: openDrawer }, ic('menu'), h('span', {}, 'Menu'))))));
  setSave(SV.state); updateToolUI(); V.init(); pagesUI(); applyHide();
  if (isScenes) { refreshSceneClueStrip(); refreshSceneNavPanel(); }
}
function longTool(k) {
  if (S.tool !== k) { S.tool = k; S.sel = null; S.optsOpen = true; } else S.optsOpen = !S.optsOpen;
  V.redrawAll(); updateToolUI();
}
/* pages masquées */
function pagesUI() {
  const b = S.cur, btn = $('#pgbtn'); if (!btn) return;
  const n = V.hiddenCount ? V.hiddenCount() : ((b.disabled || []).length);
  btn.classList.toggle('on', !!S.showAllPages && n > 0); const bd = $('#pgbadge'); bd.textContent = n || ''; bd.style.display = n ? 'flex' : 'none';
}
function toggleCurPage() {
  if (S.dyn && V.isNativePaged && !V.isNativePaged()) {
    return toast('Le masquage manuel est réservé aux enquêtes avec pages (les pages terminées se masquent automatiquement).', 2800);
  }
  const b = S.cur; b.disabled = b.disabled || []; const i = V.curPage, k = b.disabled.indexOf(i);
  const before = snap();
  if (k >= 0) { b.disabled.splice(k, 1); }
  else { if (b.disabled.length + 1 >= (V.pageCount ? V.pageCount() : b.numPages)) return toast('Impossible de masquer toutes les pages'); b.disabled.push(i); }
  pushUndo(before);
  V.refreshHidden(); V.goTo(i); pagesUI(); changed();
}
function togglePagesAll() {
  const n = V.hiddenCount ? V.hiddenCount() : ((S.cur.disabled || []).length);
  if (!n) return toast('Aucune page masquée. Appui long = masquer la page en cours.', 2800);
  S.showAllPages = !S.showAllPages; const i = V.curPage; V.refreshHidden(); V.goTo(i); pagesUI();
}
/* notes : une note par indice (sous l'indice) + notes libres */
const autoGrow = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 260) + 'px'; };
function openClueNote() {
  const b = S.cur; if (!b.clues.length) return openNotesOverview();
  const c = curClue(); const idx = b.clueIdx;
  const ta = h('textarea', { class: 'nta', placeholder: 'Votre note pour cet indice…', oninput: e => { c.note = e.target.value; setClue(idx, true); changed(true); } }); ta.value = c.note || '';
  const ctx = h('div', { class: 'qn-ctx' }, h('span', { class: 'd', style: 'background:' + c.color }), h('div', {}, `Indice ${idx + 1} : ${c.text.length > 90 ? c.text.slice(0, 90) + '…' : c.text}`));
  openModal('Note de l’indice', h('div', {}, ctx, ta),
    [{ label: 'Effacer la note', value: 0, fn: () => { c.note = ''; ta.value = ''; setClue(idx, true); changed(true); return false; } }, { label: 'OK', cls: 'pri', value: 1 }], { onclose: () => { c.note = (c.note || '').trim(); setClue(idx, true); doSave(true); } });
  setTimeout(() => ta.focus(), 120);
}
function openNotesOverview() {
  const b = S.cur; const root = h('div', {});
  const mkTa = (get, set, ph) => { const ta = h('textarea', { class: 'nta', placeholder: ph, rows: 2, oninput: e => { set(e.target.value); changed(true); autoGrow(ta); } }); ta.value = get(); setTimeout(() => autoGrow(ta), 30); return ta; };
  const free = h('div', { id: 'freelist' });
  const buildFree = () => {
    free.innerHTML = '';
    if (!b.notes.length) free.append(h('div', { class: 'hint' }, 'Aucune note libre. Utile pour une idée qui ne dépend d’aucun indice.'));
    b.notes.forEach(n => {
      const row = h('div', { class: 'ncard', 'data-id': n.id }, h('div', { class: 'grip', 'aria-label': 'Déplacer' }, ic('grip')), mkTa(() => n.text, v => n.text = v, 'Note libre…'),
        h('button', { class: 'ntrash', 'aria-label': 'Supprimer', onclick: async () => { if (!n.text.trim() || await confirmBox('Supprimer cette note ?', 'Cette note sera définitivement supprimée.', 'Supprimer', 'bad')) { b.notes = b.notes.filter(x => x !== n); changed(true); buildFree(); } } }, ic('trash')));
      row.querySelector('.grip').addEventListener('pointerdown', e => sortDrag(e, row, free, ids => { if (ids.join() !== b.notes.map(x => x.id).join()) { b.notes.sort((a, c) => ids.indexOf(a.id) - ids.indexOf(c.id)); changed(true); } buildFree(); }));
      free.append(row);
    });
  };
  root.append(h('h4', { class: 'nsec' }, 'Notes des indices'));
  if (!b.clues.length) root.append(h('div', { class: 'hint' }, 'Aucun indice défini.'));
  b.clues.forEach((c, i) => root.append(h('div', { class: 'ncard col' }, h('div', { class: 'qn-ctx' }, h('span', { class: 'd', style: 'background:' + c.color }), h('div', {}, `Indice ${i + 1}${c.done ? ' · validé' : ''} : ${c.text.length > 80 ? c.text.slice(0, 80) + '…' : c.text}`)), mkTa(() => c.note || '', v => c.note = v, 'Aucune note'))));
  root.append(h('h4', { class: 'nsec' }, 'Notes libres'), free); buildFree();
  openModal('Notes', root, [{ label: '+ Note libre', fn: () => { const n = { id: uid(), text: '' }; b.notes.push(n); buildFree(); changed(true); const t = free.querySelectorAll('textarea'); if (t.length) t[t.length - 1].focus(); return false; } }, { label: 'Fermer', cls: 'pri', value: 1 }],
    { full: true, onclose: () => { b.notes = b.notes.filter(n => n.text.trim()); b.clues.forEach(c => { if (c.note) c.note = c.note.trim(); }); setClue(b.clueIdx, true); doSave(true); } });
}
/* tri par glisser des lignes (indices, notes) */
function sortDrag(e, row, list, onCommit) {
  e.preventDefault(); e.stopPropagation(); const grip = e.currentTarget; try { grip.setPointerCapture(e.pointerId); } catch (_) { }
  const scroller = list.closest('.mb'); const rows = [...list.children].filter(r => r.dataset.id); const idx0 = rows.indexOf(row);
  const mids = rows.map(r => r.offsetTop + r.offsetHeight / 2), rowH = row.offsetHeight; const startY = e.clientY, st0 = scroller.scrollTop; let t = idx0, lastY = startY;
  row.classList.add('drag'); rows.forEach(r => { if (r !== row) r.style.transition = 'transform .12s'; });
  const layout = () => {
    const dy = lastY - startY + (scroller.scrollTop - st0); row.style.transform = `translateY(${dy}px)`;
    const yc = mids[idx0] + dy; const others = rows.filter(r => r !== row); t = others.filter(r => mids[rows.indexOf(r)] < yc).length;
    others.forEach((r, j) => { const i0 = rows.indexOf(r); const fin = j + (j >= t ? 1 : 0); r.style.transform = fin === i0 ? '' : `translateY(${i0 > idx0 ? -rowH : rowH}px)`; });
  };
  const move = ev => { lastY = ev.clientY; const r = scroller.getBoundingClientRect(); if (lastY < r.top + 50) scroller.scrollTop -= 14; else if (lastY > r.bottom - 50) scroller.scrollTop += 14; layout(); };
  const up = () => {
    grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
    const ids = rows.filter(r => r !== row).map(r => r.dataset.id); ids.splice(t, 0, row.dataset.id); onCommit(ids);
  };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
}
/* ---------------------------------------------------------------- images liées aux indices */
function replaceClueImg(i) {
  const c = S.cur && S.cur.clues && S.cur.clues[i];
  if (!c) return;
  const indSrc = S.dyn ? findDynSourceIndice(c, i, S.dyn) : null;
  const cImgSrc = c.img || resolveAssetRef(S.dyn, c.visuel || (indSrc && indSrc.visuel), c.visuel || (indSrc && indSrc.visuel)) || '';
  const rawItems = (c.items && c.items.length) ? c.items : ((indSrc && Array.isArray(indSrc.images)) ? indSrc.images : []);
  if (!cImgSrc && (!rawItems || !rawItems.length)) return;
  c.imgReplace = !(c.imgOn && c.imgReplace);
  c.imgOn = true;
  setClue(i, true);
  changed();
}
function toggleClueImg(i) { const c = S.cur.clues[i]; c.imgOn = !c.imgOn; setClue(i, true); changed(); }
function openImgViewer(c) {
  let big = false; const img = h('img', { src: c.img, alt: '', style: 'display:block;width:100%;background:#fff;border-radius:6px' });
  const box = h('div', { style: 'overflow:auto;max-height:68vh;-webkit-overflow-scrolling:touch' }, img);
  openModal('Image de l’indice', box, [{ label: 'Agrandir / réduire', fn: () => { big = !big; img.style.width = big ? '230%' : '100%'; return false; } }, { label: 'Fermer', cls: 'pri', value: 1 }]);
}
function pickImageRegion(startPage, o = {}) {
  return new Promise(resolve => {
    const doc = S.doc, N = doc.numPages; let pg = clamp(startPage != null ? startPage : 0, 0, N - 1), rect = o.rect ? { ...o.rect } : { x: 0.08, y: 0.3, w: 0.84, h: 0.2 }, vpt = null, lt = 0, result = null;
    const stageEl = h('div', { id: 'sst' }), pnum = h('b', {});
    const rectEl = h('div', { id: 'sr' }, ['tl', 'tr', 'br', 'bl'].map(k => h('i', { 'data-h': k, style: (k[0] === 't' ? 'top:0;' : 'top:100%;') + (k[1] === 'l' ? 'left:0' : 'left:100%') })));
    const nav = h('div', { style: 'display:flex;align-items:center;justify-content:center;gap:12px;margin:6px 0' }, h('button', { class: 'btn sm', onclick: () => go(-1) }, '◀'), h('span', {}, 'Page ', pnum), h('button', { class: 'btn sm', onclick: () => go(1) }, '▶'));
    const info = h('div', { style: 'text-align:center;font-size:13px;color:var(--mut);margin:6px 0' }, o.info || 'Allez à la page de l’image, puis placez le cadre rouge autour (coins = taille, intérieur = déplacer).');
    const drawRect = () => Object.assign(rectEl.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%' });
    async function load() {
      const my = ++lt; pnum.textContent = `${pg + 1} / ${N}`; stageEl.innerHTML = '';
      const p = await doc.getPage(pg + 1); if (my !== lt) return; const base = p.getViewport({ scale: 1 }); const w = fitW(base.height / base.width, 330);
      vpt = p.getViewport({ scale: Math.min(w * (devicePixelRatio || 1), 1600) / base.width }); const c = document.createElement('canvas'); c.width = Math.round(vpt.width); c.height = Math.round(vpt.height);
      stageEl.style.width = w + 'px'; stageEl.append(c, rectEl); drawRect(); await p.render({ canvasContext: c.getContext('2d'), viewport: vpt }).promise;
    }
    function go(d) { pg = clamp(pg + d, 0, N - 1); load(); }
    let drag = null;
    rectEl.addEventListener('pointerdown', e => { e.preventDefault(); rectEl.setPointerCapture(e.pointerId); drag = { k: e.target.dataset.h || 'move', r: stageEl.getBoundingClientRect(), rect: { ...rect }, x: e.clientX, y: e.clientY }; });
    rectEl.addEventListener('pointermove', e => {
      if (!drag) return; const dx = (e.clientX - drag.x) / drag.r.width, dy = (e.clientY - drag.y) / drag.r.height, o = drag.rect; let { x, y, w, h: hh } = o;
      if (drag.k === 'move') { x = clamp(o.x + dx, 0, 1 - o.w); y = clamp(o.y + dy, 0, 1 - o.h); }
      else { if (drag.k[1] === 'l') { x = clamp(o.x + dx, 0, o.x + o.w - 0.03); w = o.x + o.w - x; } else w = clamp(o.w + dx, 0.03, 1 - o.x); if (drag.k[0] === 't') { y = clamp(o.y + dy, 0, o.y + o.h - 0.02); hh = o.y + o.h - y; } else hh = clamp(o.h + dy, 0.02, 1 - o.y); }
      rect = { x, y, w, h: hh }; drawRect();
    });
    const end = () => { drag = null; }; rectEl.addEventListener('pointerup', end); rectEl.addEventListener('pointercancel', end);
    async function crop() {
      const p = await doc.getPage(pg + 1), base = p.getViewport({ scale: 1 }), fullW = clamp(1100 / rect.w, 600, 2600), v = p.getViewport({ scale: fullW / base.width });
      const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      const sx = Math.round(rect.x * c.width), sy = Math.round(rect.y * c.height), sw = Math.max(8, Math.round(rect.w * c.width)), sh = Math.max(8, Math.round(rect.h * c.height));
      const o = document.createElement('canvas'); o.width = sw; o.height = sh; o.getContext('2d').drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
      const url = o.toDataURL('image/jpeg', 0.86); c.width = c.height = 0; return url;
    }
    const m = openModal(o.title || 'Choisir l’image de l’indice', h('div', {}, o.intro ? h('div', { class: 'note', style: 'margin:0 0 4px;font-size:14px' }, o.intro) : null, nav, stageEl, info),
      [{ label: o.cancel || 'Annuler', value: 0 }, { label: o.ok || 'Utiliser cette zone', cls: 'pri', value: 1, fn: async () => { try { if (o.raw) { result = { pg, rect: { ...rect }, ratio: vpt.height / vpt.width }; return; } result = await crop(); } catch (e) { console.error(e); toast('Impossible de découper cette zone'); return false; } } }], { full: true });
    m.promise.then(v => resolve(v === 1 ? result : null)); load();
  });
}

/* indices */
const lum = hx => { const n = parseInt((hx || '#888888').slice(1, 7), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
function renderClueText(el, c, onTap) {
  el.innerHTML = ''; let wi = 0; const hl = c.hl || [];
  for (const tok of c.text.split(/(\s+)/)) {
    if (!tok) continue; if (/^\s+$/.test(tok)) { el.append(tok); continue; }
    const i = wi++; const sp = h('span', { class: 'w' }, tok); if (hl.includes(i)) { sp.style.background = c.color + 'c0'; sp.style.color = lum(c.color) > 0.55 ? '#111' : '#fff'; }
    if (onTap) {
      let tm = null, x0 = 0, y0 = 0; const stop = () => clearTimeout(tm);
      sp.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; stop(); tm = setTimeout(() => { navigator.vibrate && navigator.vibrate(15); onTap(i); }, 500); });
      sp.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => sp.addEventListener(ev, stop)); sp.addEventListener('contextmenu', e => e.preventDefault());
    }
    el.append(sp);
  }
}
function findDynSourceIndice(c, idx, dyn = S.dyn) {
  if (!dyn || !Array.isArray(dyn.indices)) return null;
  const srcs = dyn.indices;
  if (c && c.origId != null) {
    const hit = srcs.find(x => x && x.id === c.origId);
    if (hit) return hit;
  }
  if (c && c.origNum != null) {
    const hit = srcs.find(x => x && (x.id === c.origNum || x.id === String(c.origNum)));
    if (hit) return hit;
  }
  if (typeof idx === 'number' && idx >= 0 && srcs[idx]) return srcs[idx];
  return null;
}
function resolveAssetRef(dyn, src, fichier) {
  const s = src ? (dyn ? (dynAssetUrl(dyn, src) || src) : src) : '';
  if (s) return s;
  return (fichier && dyn) ? (dynAssetUrl(dyn, fichier) || '') : '';
}
function hydrateBookCluesFromDyn(book, dyn) {
  if (!book || book.kind !== 'dynamic' || !dyn || !Array.isArray(book.clues)) return;
  book.clues.forEach((c, idx) => {
    const ind = findDynSourceIndice(c, idx, dyn);
    if (ind) {
      if (!c.visuel && ind.visuel) c.visuel = ind.visuel;
      if (!c.img && (c.visuel || ind.visuel)) c.img = dynAssetUrl(dyn, c.visuel || ind.visuel) || c.img || '';
      if (Array.isArray(ind.images) && ind.images.length) {
        if (!Array.isArray(c.items) || !c.items.length) {
          c.items = ind.images.map(im => ({
            fichier: im.fichier || '',
            src: resolveAssetRef(dyn, im.src, im.fichier),
            label: im.label || '',
            actif: !!im.actif
          }));
        } else {
          c.items.forEach((it, j) => {
            const rawIm = ind.images[j];
            if (!it.fichier && rawIm && rawIm.fichier) it.fichier = rawIm.fichier;
            const resolved = resolveAssetRef(dyn, it.src || (rawIm && rawIm.src), it.fichier);
            if (resolved) it.src = resolved;
          });
        }
      }
      if (ind.coup_de_pouce) {
        const rawCdp = ind.coup_de_pouce;
        if (!c.cdp) {
          c.cdp = {
            texte: (rawCdp.texte || '').trim(),
            visuel: rawCdp.visuel || null,
            img: rawCdp.visuel ? dynAssetUrl(dyn, rawCdp.visuel) : '',
            images: Array.isArray(rawCdp.images) ? rawCdp.images.map(im => ({
              fichier: im.fichier || '',
              src: resolveAssetRef(dyn, im.src, im.fichier),
              label: im.label || '',
              actif: !!im.actif
            })) : []
          };
        } else {
          if (!c.cdp.texte && rawCdp.texte) c.cdp.texte = String(rawCdp.texte).trim();
          if (!c.cdp.visuel && rawCdp.visuel) c.cdp.visuel = rawCdp.visuel;
          if (!c.cdp.img && c.cdp.visuel) c.cdp.img = dynAssetUrl(dyn, c.cdp.visuel) || '';
          if (Array.isArray(rawCdp.images) && rawCdp.images.length) {
            if (!Array.isArray(c.cdp.images) || !c.cdp.images.length) {
              c.cdp.images = rawCdp.images.map(im => ({
                fichier: im.fichier || '',
                src: resolveAssetRef(dyn, im.src, im.fichier),
                label: im.label || '',
                actif: !!im.actif
              }));
            } else {
              c.cdp.images.forEach((im, j) => {
                const rawIm = rawCdp.images[j];
                if (!im.fichier && rawIm && rawIm.fichier) im.fichier = rawIm.fichier;
                const resolved = resolveAssetRef(dyn, im.src || (rawIm && rawIm.src), im.fichier);
                if (resolved) im.src = resolved;
                if (!im.label && rawIm && rawIm.label) im.label = rawIm.label;
              });
              for (let j = c.cdp.images.length; j < rawCdp.images.length; j++) {
                const rawIm = rawCdp.images[j];
                c.cdp.images.push({
                  fichier: (rawIm && rawIm.fichier) || '',
                  src: resolveAssetRef(dyn, rawIm && rawIm.src, rawIm && rawIm.fichier),
                  label: (rawIm && rawIm.label) || '',
                  actif: !!(rawIm && rawIm.actif)
                });
              }
            }
          }
        }
      }
    }
    if (c.visuel && !c.img) c.img = dynAssetUrl(dyn, c.visuel) || c.img;
    (c.items || []).forEach(it => { const r = resolveAssetRef(dyn, it.src, it.fichier); if (r) it.src = r; });
    if (c.cdp) {
      if (c.cdp.visuel && !c.cdp.img) c.cdp.img = dynAssetUrl(dyn, c.cdp.visuel) || c.cdp.img;
      (c.cdp.images || []).forEach(im => { const r = resolveAssetRef(dyn, im.src, im.fichier); if (r) im.src = r; });
    }
  });
}
function resolveDynClueCdp(c, idx, dyn = S.dyn) {
  const ind = findDynSourceIndice(c, idx, dyn);
  const raw = ind && ind.coup_de_pouce ? ind.coup_de_pouce : null;
  const cur = c && c.cdp ? c.cdp : null;
  if (!cur && !raw) return null;
  const texte = ((cur && cur.texte) || (raw && raw.texte) || '').trim();
  const visuel = (cur && cur.visuel) || (raw && raw.visuel) || null;
  const imgSrc = (cur && cur.img) || (visuel && resolveAssetRef(dyn, visuel, visuel)) || '';
  const curImgs = (cur && Array.isArray(cur.images)) ? cur.images : [];
  const rawImgs = (raw && Array.isArray(raw.images)) ? raw.images : [];
  const maxLen = Math.max(curImgs.length, rawImgs.length);
  const images = [];
  for (let i = 0; i < maxLen; i++) {
    const a = curImgs[i] || {};
    const b = rawImgs[i] || {};
    const fichier = a.fichier || b.fichier || '';
    const src = resolveAssetRef(dyn, a.src || b.src, fichier);
    const label = a.label || b.label || '';
    const actif = a.actif !== undefined ? !!a.actif : !!b.actif;
    if (src || label || fichier) images.push({ fichier, src, label, actif });
  }
  if (!texte && !imgSrc && !images.length) return null;
  return { texte, visuel, imgSrc, images };
}
function openCdpModal(c, idx) {
  const cdp = resolveDynClueCdp(c, idx); if (!cdp) return;
  const singleCdpItem = (!cdp.imgSrc && cdp.images && cdp.images.length === 1)
    ? (cdp.images[0].src || resolveAssetRef(S.dyn, '', cdp.images[0].fichier) || '') : '';
  const imgSrc = cdp.imgSrc || singleCdpItem || '';
  const showFallbackItems = !imgSrc && Array.isArray(cdp.images) && cdp.images.length > 0;
  const body = h('div', {},
    h('div', { class: 'qn-ctx' }, h('span', { class: 'd', style: 'background:' + c.color }), h('div', {}, c.titre || `Indice ${idx + 1}`)),
    cdp.texte ? h('p', { style: 'margin:0 0 10px;white-space:pre-wrap;font-size:15px;line-height:1.4' }, cdp.texte) : null,
    imgSrc ? h('img', {
      class: 'cdp-hero-img',
      src: imgSrc,
      alt: 'Coup de pouce',
      title: 'Toucher pour agrandir',
      onclick: () => openImgViewer({ img: imgSrc })
    }) : null,
    showFallbackItems ? h('div', { class: 'citems cdp' }, cdp.images.map(im => {
      const s = im.src || resolveAssetRef(S.dyn, '', im.fichier);
      return h('div', { class: 'citem' + (im.actif ? ' on' : '') },
        s ? h('img', { src: s, alt: im.label || '', title: 'Toucher pour agrandir', onclick: () => openImgViewer({ img: s }) }) : null,
        im.label ? h('span', {}, im.label) : null);
    })) : null);
  openModal('💡 Coup de pouce', body, [{ label: 'Fermer', cls: 'pri', value: 1 }]);
}
function resolveClueVisuals(c, idx, dyn = S.dyn) {
  if (!c) return { cImgSrc: '', displayItems: [], hasItems: false, hasVis: false };
  const indSrc = dyn ? findDynSourceIndice(c, idx, dyn) : null;
  const rawItems = (c.items && c.items.length) ? c.items : ((indSrc && Array.isArray(indSrc.images)) ? indSrc.images : []);
  const singleUntypedSrc = (rawItems.length === 1)
    ? resolveAssetRef(dyn, rawItems[0].src, rawItems[0].fichier) : '';
  const cImgSrc = c.img || resolveAssetRef(dyn, c.visuel || (indSrc && indSrc.visuel), c.visuel || (indSrc && indSrc.visuel)) || singleUntypedSrc || '';
  const displayItems = cImgSrc ? [] : rawItems.slice();
  const hasItems = displayItems.length > 0;
  const hasVis = !!(cImgSrc || hasItems);
  return { cImgSrc, displayItems, hasItems, hasVis };
}
function openClueImagesModal(c, idx) {
  const { cImgSrc, displayItems, hasItems, hasVis } = resolveClueVisuals(c, idx);
  if (!hasVis) return;
  const body = h('div', {},
    h('div', { class: 'qn-ctx' }, h('span', { class: 'd', style: 'background:' + c.color }), h('div', {}, c.titre || `Indice ${idx + 1}`)),
    cImgSrc ? h('img', {
      class: 'cdp-hero-img',
      src: cImgSrc,
      alt: 'Image de l’indice',
      title: 'Toucher pour agrandir',
      onclick: () => openImgViewer({ img: cImgSrc })
    }) : null,
    hasItems ? h('div', { class: 'citems cdp' + (!cImgSrc && displayItems.length === 1 ? ' one' : '') }, displayItems.map(it => {
      const s = resolveAssetRef(S.dyn, it.src, it.fichier);
      return h('div', { class: 'citem' + (it.actif ? ' on' : '') },
        s ? h('img', { src: s, alt: it.label || '', title: 'Toucher pour agrandir', onclick: () => openImgViewer({ img: s }) }) : null,
        it.label ? h('span', {}, it.label) : null);
    })) : null);
  openModal('🖼 Image de l’indice', body, [{ label: 'Fermer', cls: 'pri', value: 1 }]);
}
const _scCropImgCache = new Map();
const _scMaskCache = new Map();
function hexToRgb(hex) {
  const s = String(hex || '#f5c542').trim().replace('#', '');
  const full = s.length === 3 ? s.split('').map(c => c + c).join('') : s.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (isNaN(n)) return [245, 197, 66];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function extractCharacterSilhouette(img, sp, cacheKey) {
  if (_scMaskCache.has(cacheKey)) return _scMaskCache.get(cacheKey);
  const iw = img && (img.naturalWidth || img.width);
  const ih = img && (img.naturalHeight || img.height);
  if (!iw || !ih || !sp) return null;
  const bx = clamp(Number(sp.x) || 0, 0, 1);
  const by = clamp(Number(sp.y) || 0, 0, 1);
  const bw = Math.max(0.015, Math.min(1 - bx, Number(sp.w) || 0.05));
  const bh = Math.max(0.02, Math.min(1 - by, Number(sp.h) || 0.08));
  const padX = Math.max(bw * 0.95, 0.032);
  const padY = Math.max(bh * 0.30, 0.018);
  const rx0 = Math.max(0, bx - padX);
  const ry0 = Math.max(0, by - padY);
  const rw0 = Math.min(1 - rx0, bw + padX * 2);
  const rh0 = Math.min(1 - ry0, bh + padY * 2);
  const rawW = Math.max(12, Math.round(rw0 * iw));
  const rawH = Math.max(12, Math.round(rh0 * ih));
  const sc = Math.min(1, 164 / Math.max(rawW, rawH));
  const W = Math.max(16, Math.round(rawW * sc));
  const H = Math.max(16, Math.round(rawH * sc));
  let data;
  try {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, rx0 * iw, ry0 * ih, rawW, rawH, 0, 0, W, H);
    data = ctx.getImageData(0, 0, W, H).data;
  } catch (_) {
    _scMaskCache.set(cacheKey, null);
    return null;
  }
  const N = W * H;
  const spX0 = ((bx - rx0) / rw0) * W;
  const spY0 = ((by - ry0) / rh0) * H;
  const spW = (bw / rw0) * W;
  const spH = (bh / rh0) * H;
  const spX1 = spX0 + spW;
  const spY1 = spY0 + spH;
  const spCx = spX0 + spW / 2;
  const spCy = spY0 + spH / 2;
  const spArea = Math.max(1, spW * spH);
  const queue = new Int32Array(N);

  const runDetect = (lumMax, mxMax, satMax) => {
    const dark = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const lm = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      if (lm < lumMax && mx < mxMax && (mx - mn) < satMax) dark[i] = 1;
    }
    const labels = new Int32Array(N);
    let nextLbl = 0;
    let bestLbl = 0;
    let bestScore = -1e9;
    let bestMeta = null;

    for (let i = 0; i < N; i++) {
      if (!dark[i] || labels[i]) continue;
      nextLbl++;
      let qh = 0, qt = 0;
      queue[qt++] = i;
      labels[i] = nextLbl;
      let minX = W, maxX = 0, minY = H, maxY = 0;
      let sumX = 0, sumY = 0, count = 0, borderHits = 0;
      while (qh < qt) {
        const p = queue[qh++];
        const py = (p / W) | 0;
        const px = p - py * W;
        count++;
        sumX += px; sumY += py;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        if (px <= 1 || px >= W - 2 || py <= 1 || py >= H - 2) borderHits++;
        const y0 = py > 0 ? py - 1 : 0;
        const y1 = py < H - 1 ? py + 1 : H - 1;
        const x0 = px > 0 ? px - 1 : 0;
        const x1 = px < W - 1 ? px + 1 : W - 1;
        for (let ny = y0; ny <= y1; ny++) {
          const row = ny * W;
          for (let nx = x0; nx <= x1; nx++) {
            const np = row + nx;
            if (dark[np] && !labels[np]) {
              labels[np] = nextLbl;
              queue[qt++] = np;
            }
          }
        }
      }
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      if (count < 24 || cw < spW * 0.22 || ch < spH * 0.30) continue;
      if (cw > W * 0.94 && ch > H * 0.94) continue;
      const ix0 = Math.max(minX, spX0);
      const iy0 = Math.max(minY, spY0);
      const ix1 = Math.min(maxX + 1, spX1);
      const iy1 = Math.min(maxY + 1, spY1);
      const iArea = (ix1 > ix0 && iy1 > iy0) ? (ix1 - ix0) * (iy1 - iy0) : 0;
      const ov = iArea / spArea;
      if (ov < 0.08) continue;
      const cOv = iArea / Math.max(1, cw * ch);
      const cCx = sumX / count;
      const cCy = sumY / count;
      const dist = Math.hypot((cCx - spCx) / Math.max(1, spW), (cCy - spCy) / Math.max(1, spH));
      const ar = ch / Math.max(1, cw);
      const borderFrac = borderHits / count;
      const sizeFit = (ch >= spH * 0.55 && ch <= spH * 1.45) ? 0.55 : -0.3;
      const arBonus = (ar >= 1.05 && ar <= 3.1) ? 0.65 : (ar >= 0.7 && ar <= 3.6 ? 0.1 : -0.45);
      const score = ov * 3.0 + cOv * 1.6 + arBonus + sizeFit - dist * 0.95 - borderFrac * 5.0;
      if (score > bestScore) {
        bestScore = score;
        bestLbl = nextLbl;
        bestMeta = { minX, maxX, minY, maxY, count };
      }
    }
    return bestLbl ? { labels, bestLbl, bestMeta } : null;
  };

  // Prefer strict near-black cartoon ink (avoids dark brown furniture/wood), fall back if JPEG softened outlines
  const det = runDetect(54, 76, 32) || runDetect(72, 98, 52);
  if (!det) {
    _scMaskCache.set(cacheKey, null);
    return null;
  }
  const { labels, bestLbl, bestMeta } = det;

  const buildWall = dilate => {
    const wall = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (labels[i] !== bestLbl) continue;
      if (!dilate) {
        wall[i] = 1;
      } else {
        const py = (i / W) | 0;
        const px = i - py * W;
        const y0 = py > 0 ? py - 1 : 0;
        const y1 = py < H - 1 ? py + 1 : H - 1;
        const x0 = px > 0 ? px - 1 : 0;
        const x1 = px < W - 1 ? px + 1 : W - 1;
        for (let ny = y0; ny <= y1; ny++) {
          const row = ny * W;
          for (let nx = x0; nx <= x1; nx++) wall[row + nx] = 1;
        }
      }
    }
    return wall;
  };
  const floodInside = wall => {
    const ext = new Uint8Array(N);
    let qh = 0, qt = 0;
    for (let x = 0; x < W; x++) {
      const top = x, bot = (H - 1) * W + x;
      if (!wall[top] && !ext[top]) { ext[top] = 1; queue[qt++] = top; }
      if (!wall[bot] && !ext[bot]) { ext[bot] = 1; queue[qt++] = bot; }
    }
    for (let y = 1; y < H - 1; y++) {
      const l = y * W, r = l + W - 1;
      if (!wall[l] && !ext[l]) { ext[l] = 1; queue[qt++] = l; }
      if (!wall[r] && !ext[r]) { ext[r] = 1; queue[qt++] = r; }
    }
    while (qh < qt) {
      const p = queue[qh++];
      const py = (p / W) | 0;
      const px = p - py * W;
      if (px > 0 && !wall[p - 1] && !ext[p - 1]) { ext[p - 1] = 1; queue[qt++] = p - 1; }
      if (px < W - 1 && !wall[p + 1] && !ext[p + 1]) { ext[p + 1] = 1; queue[qt++] = p + 1; }
      if (py > 0 && !wall[p - W] && !ext[p - W]) { ext[p - W] = 1; queue[qt++] = p - W; }
      if (py < H - 1 && !wall[p + W] && !ext[p + W]) { ext[p + W] = 1; queue[qt++] = p + W; }
    }
    const mask = new Uint8Array(N);
    let filled = 0;
    for (let i = 0; i < N; i++) {
      if (!ext[i]) { mask[i] = 1; filled++; }
    }
    return { mask, filled };
  };

  let res = floodInside(buildWall(false));
  if (res.filled < Math.max(bestMeta.count * 1.25, spArea * 0.48)) {
    const res2 = floodInside(buildWall(true));
    if (res2.filled > res.filled) res = res2;
  }
  if (res.filled < spArea * 0.28) {
    _scMaskCache.set(cacheKey, null);
    return null;
  }
  let mask = res.mask;

  // Compute bounds before any optional pruning
  let mMinX = W, mMaxX = 0, mMinY = H, mMaxY = 0;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      if (!mask[row + x]) continue;
      if (x < mMinX) mMinX = x;
      if (x > mMaxX) mMaxX = x;
      if (y < mMinY) mMinY = y;
      if (y > mMaxY) mMaxY = y;
    }
  }
  const initW = mMaxX - mMinX + 1;
  const initH = mMaxY - mMinY + 1;

  // Only prune thin furniture/neighbor bridges when the mask is abnormally wider/taller than the character spot.
  // Keeping ALL eroded core pieces that overlap the spot preserves head, torso, and legs (no severed neck/waist).
  if (initW > spW * 1.45 || initH > spH * 1.45) {
    const erode4 = src => {
      const dst = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) {
        const r = y * W;
        for (let x = 1; x < W - 1; x++) {
          const p = r + x;
          if (src[p] && src[p - 1] && src[p + 1] && src[p - W] && src[p + W]) dst[p] = 1;
        }
      }
      return dst;
    };
    const dilate4 = (src, cap) => {
      const dst = new Uint8Array(N);
      for (let y = 0; y < H; y++) {
        const r = y * W;
        for (let x = 0; x < W; x++) {
          const p = r + x;
          if (!cap[p]) continue;
          if (src[p] || (x > 0 && src[p - 1]) || (x < W - 1 && src[p + 1]) || (y > 0 && src[p - W]) || (y < H - 1 && src[p + W])) dst[p] = 1;
        }
      }
      return dst;
    };
    const padSx0 = spX0 - spW * 0.25;
    const padSx1 = spX1 + spW * 0.25;
    const padSy0 = spY0 - spH * 0.2;
    const padSy1 = spY1 + spH * 0.2;
    const core = erode4(mask);
    const cLabels = new Int32Array(N);
    const keepIds = new Set();
    let cLbl = 0;
    for (let i = 0; i < N; i++) {
      if (!core[i] || cLabels[i]) continue;
      cLbl++;
      let qh = 0, qt = 0, cnt = 0, ovCnt = 0;
      queue[qt++] = i;
      cLabels[i] = cLbl;
      while (qh < qt) {
        const p = queue[qh++];
        const py = (p / W) | 0;
        const px = p - py * W;
        cnt++;
        if (px >= padSx0 && px <= padSx1 && py >= padSy0 && py <= padSy1) ovCnt++;
        if (px > 0 && core[p - 1] && !cLabels[p - 1]) { cLabels[p - 1] = cLbl; queue[qt++] = p - 1; }
        if (px < W - 1 && core[p + 1] && !cLabels[p + 1]) { cLabels[p + 1] = cLbl; queue[qt++] = p + 1; }
        if (py > 0 && core[p - W] && !cLabels[p - W]) { cLabels[p - W] = cLbl; queue[qt++] = p - W; }
        if (py < H - 1 && core[p + W] && !cLabels[p + W]) { cLabels[p + W] = cLbl; queue[qt++] = p + W; }
      }
      if (cnt >= 16 && ovCnt >= Math.max(10, cnt * 0.35)) keepIds.add(cLbl);
    }
    if (keepIds.size) {
      const keepCore = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (keepIds.has(cLabels[i])) keepCore[i] = 1;
      mask = dilate4(dilate4(keepCore, mask), mask);
      mMinX = W; mMaxX = 0; mMinY = H; mMaxY = 0;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          if (!mask[row + x]) continue;
          if (x < mMinX) mMinX = x;
          if (x > mMaxX) mMaxX = x;
          if (y < mMinY) mMinY = y;
          if (y > mMaxY) mMaxY = y;
        }
      }
    }
  }
  const mw = mMaxX - mMinX + 1;
  if (mw > spW * 1.85) {
    // Estimate main torso column from pixels overlapping original spot vertically
    const colCounts = new Int32Array(W);
    for (let y = Math.max(0, Math.floor(spY0 - spH * 0.1)); y < Math.min(H, Math.ceil(spY1 + spH * 0.15)); y++) {
      const row = y * W;
      for (let x = mMinX; x <= mMaxX; x++) if (mask[row + x]) colCounts[x]++;
    }
    let bestCol = spCx, bestColSum = 0;
    const winR = Math.max(4, Math.round(spW * 0.45));
    for (let x = mMinX; x <= mMaxX; x++) {
      let s = 0;
      const a = Math.max(0, x - winR), z = Math.min(W - 1, x + winR);
      for (let k = a; k <= z; k++) s += colCounts[k];
      if (s > bestColSum) { bestColSum = s; bestCol = x; }
    }
    const keepL = Math.max(0, Math.floor(bestCol - spW * 0.85));
    const keepR = Math.min(W - 1, Math.ceil(bestCol + spW * 0.85));
    mMinX = W; mMaxX = 0; mMinY = H; mMaxY = 0;
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        if (!mask[row + x]) continue;
        if (x < keepL || x > keepR) { mask[row + x] = 0; continue; }
        if (x < mMinX) mMinX = x;
        if (x > mMaxX) mMaxX = x;
        if (y < mMinY) mMinY = y;
        if (y > mMaxY) mMaxY = y;
      }
    }
  }
  if (mMaxX <= mMinX || mMaxY <= mMinY) {
    _scMaskCache.set(cacheKey, null);
    return null;
  }

  // Extract tight silhouette crop
  const tw = mMaxX - mMinX + 1;
  const th = mMaxY - mMinY + 1;
  const tight = new Uint8Array(tw * th);
  for (let y = 0; y < th; y++) {
    const srcRow = (mMinY + y) * W + mMinX;
    const dstRow = y * tw;
    for (let x = 0; x < tw; x++) tight[dstRow + x] = mask[srcRow + x];
  }
  const bbox = {
    x: rx0 + (mMinX / W) * rw0,
    y: ry0 + (mMinY / H) * rh0,
    w: (tw / W) * rw0,
    h: (th / H) * rh0
  };
  const out = { bbox, w: tw, h: th, mask: tight };
  _scMaskCache.set(cacheKey, out);
  return out;
}
function loadSceneImgCached(srcUrl, onReady) {
  let cached = _scCropImgCache.get(srcUrl);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    onReady(cached);
    return;
  }
  if (!cached) {
    cached = new Image();
    if (/^https?:/i.test(srcUrl)) cached.crossOrigin = 'anonymous';
    cached.src = srcUrl;
    _scCropImgCache.set(srcUrl, cached);
  }
  cached.addEventListener('load', () => onReady(cached), { once: true });
}
function makeSceneSpotCropCanvas(dyn, foundList, num, outW, outH, cls) {
  if (!dyn || !Array.isArray(foundList) || !foundList.length) return null;
  const scenes = sceneList(dyn);
  let match = null;
  // Always pick the FIRST found scene so Mes cibles thumbnail & Fiche cible show the exact same image
  for (let i = 0; i < foundList.length; i++) {
    const sc = scenes[foundList[i].sceneIdx];
    if (!sc || !sc.img || !Array.isArray(sc.spots)) continue;
    const sp = sc.spots.find(x => x && Number(x.num) === Number(num));
    if (sp) { match = { sc, sp, sceneIdx: foundList[i].sceneIdx }; break; }
  }
  if (!match) return null;
  const srcUrl = dynAssetUrl(dyn, match.sc.img);
  if (!srcUrl) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = h('canvas', { class: cls || 'sc-crop-cv', width: String(Math.round(outW * dpr)), height: String(Math.round(outH * dpr)), style: `width:${outW}px;height:${outH}px` });
  const cacheKey = `${srcUrl}|${num}|${match.sp.x}|${match.sp.y}`;
  const paint = img => {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    let box = null;
    if (typeof match.sp.mask === 'string' && match.sp.mask.startsWith('data:image/')) {
      box = {
        x: clamp(Number(match.sp.x) || 0, 0, 1),
        y: clamp(Number(match.sp.y) || 0, 0, 1),
        w: Math.max(0.012, Number(match.sp.w) || 0.05),
        h: Math.max(0.012, Number(match.sp.h) || 0.08)
      };
    } else if (Array.isArray(match.sp.poly) && match.sp.poly.length >= 3) {
      let minX = 1, maxX = 0, minY = 1, maxY = 0;
      for (let i = 0; i < match.sp.poly.length; i++) {
        const pt = match.sp.poly[i];
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const px = clamp(Number(pt[0]) || 0, 0, 1);
        const py = clamp(Number(pt[1]) || 0, 0, 1);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      if (maxX > minX && maxY > minY) {
        box = { x: minX, y: minY, w: Math.max(0.015, maxX - minX), h: Math.max(0.015, maxY - minY) };
      }
    }
    if (!box) {
      const sil = extractCharacterSilhouette(img, match.sp, cacheKey);
      box = sil ? sil.bbox : {
        x: clamp(Number(match.sp.x) || 0, 0, 1),
        y: clamp(Number(match.sp.y) || 0, 0, 1),
        w: Math.max(0.02, Number(match.sp.w) || 0.05),
        h: Math.max(0.02, Number(match.sp.h) || 0.08)
      };
    }
    const padX = box.w * 0.16;
    const padY = box.h * 0.11;
    let sx = Math.max(0, (box.x - padX) * iw);
    let sy = Math.max(0, (box.y - padY) * ih);
    let sw = Math.min(iw - sx, (box.w + padX * 2) * iw);
    let sh = Math.min(ih - sy, (box.h + padY * 2) * ih);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    // Use uniform 6:7 framing for both thumbnail and Fiche cible
    const targetAr = 6 / 7;
    const srcAr = sw / Math.max(1, sh);
    let rx = sx, ry = sy, rw = sw, rh = sh;
    if (srcAr > targetAr) {
      rh = Math.min(ih, sw / targetAr);
      ry = clamp(sy - (rh - sh) / 2, 0, ih - rh);
    } else {
      rw = Math.min(iw, sh * targetAr);
      rx = clamp(sx - (rw - sw) / 2, 0, iw - rw);
    }
    ctx.drawImage(img, rx, ry, rw, rh, 0, 0, cv.width, cv.height);
  };
  loadSceneImgCached(srcUrl, paint);
  return cv;
}
function refreshSceneClueStrip() {
  const b = S.cur, dyn = S.dyn;
  const curSc = V.curPage || 0;
  const bar = $('#sc-clue-strip');
  if (!bar || !isScenesBook(b, dyn)) return;
  bar.innerHTML = '';
  const st = ensureSceneState(b);
  const c = curClue();
  const cId = c ? c.id : null;
  const numsForClue = Object.keys(st.targets)
    .filter(k => {
      if (st.eliminated[k]) return false;
      if (!cId) return true;
      return sceneTargetClueIds(b, Number(k)).includes(cId);
    })
    .map(Number)
    .filter(n => n > 0)
    .sort((a, d) => a - d);
  const col = (c && c.color) || S.lastCol || PALETTE[0];
  const fg = lum(col) > 0.55 ? '#15171c' : '#fff';
  if (numsForClue.length) {
    bar.classList.remove('hidden');
    const track = h('div', { class: 'sc-tgt-track' });
    numsForClue.forEach(num => {
      const found = sceneFoundScenes(b, num);
      const inHere = found.some(x => x.sceneIdx === curSc);
      const chip = h('button', {
        type: 'button',
        class: 'sc-tgt-chip' + (inHere ? ' is-here' : ''),
        style: `background:${col};color:${fg}`,
        'aria-label': `Cible ${num}`,
        onclick: () => openSceneSuspectSheet(num)
      }, h('span', { class: 'sc-tgt-chip-num' }, String(num)));
      track.append(chip);
    });
    const prevBtn = h('button', {
      type: 'button',
      class: 'sc-tgt-arr is-prev hidden',
      'aria-label': 'Cibles précédentes',
      onclick: () => { track.scrollBy({ left: -140, behavior: 'smooth' }); }
    }, '‹');
    const nextBtn = h('button', {
      type: 'button',
      class: 'sc-tgt-arr is-next hidden',
      'aria-label': 'Cibles suivantes',
      onclick: () => { track.scrollBy({ left: 140, behavior: 'smooth' }); }
    }, '›');
    const syncArr = () => {
      const over = track.scrollWidth - track.clientWidth > 2;
      prevBtn.classList.toggle('hidden', !over || track.scrollLeft <= 2);
      nextBtn.classList.toggle('hidden', !over || track.scrollLeft + track.clientWidth >= track.scrollWidth - 2);
    };
    track.addEventListener('scroll', syncArr, { passive: true });
    bar.append(prevBtn, track, nextBtn);
    requestAnimationFrame(syncArr);
    setTimeout(syncArr, 120);
  } else {
    bar.classList.add('hidden');
  }
  const stats = sceneSuspectStats(b, dyn);
  const cs = $('#csus');
  if (cs) {
    cs.textContent = `${stats.elimCount}/${stats.tot} élim. · ${stats.pct}%`;
    cs.title = stats.totalSpots > 0
      ? `${stats.markedSpots}/${stats.totalSpots} persos surlignés · ${stats.elimCount}/${stats.tot} élim.`
      : `${stats.elimCount}/${stats.tot} élim.`;
    cs.style.display = '';
    cs.style.cursor = 'pointer';
    cs.onclick = () => openSceneNotebook('calepin');
  }
}
function buildSceneNavItems(onPick) {
  const b = S.cur, dyn = S.dyn;
  if (!b || !isScenesBook(b, dyn)) return [];
  const st = ensureSceneState(b);
  const curSc = V.curPage || 0;
  return sceneList(dyn).map((sc, idx) => {
    const imgUrl = dynAssetUrl(dyn, (sc && sc.img) || '');
    const marks = Array.isArray(st.marks[String(idx)]) ? st.marks[String(idx)] : [];
    const active = idx === curSc;
    return h('button', {
      type: 'button',
      class: 'sc-nav-item' + (active ? ' on' : ''),
      onclick: () => { V.goTo(idx, true); onPick && onPick(idx); }
    },
      imgUrl
        ? h('img', { class: 'sc-nav-thumb', src: imgUrl, alt: '', loading: 'lazy' })
        : h('span', { class: 'sc-nav-thumb is-empty' }, String(idx + 1)),
      h('span', { class: 'sc-nav-idx' }, String(idx + 1)),
      h('span', { class: 'sc-nav-name' }, (sc && sc.nom) || `Décor ${idx + 1}`),
      marks.length ? h('span', { class: 'sc-nav-cnt', title: `${marks.length} suspect(s) marqué(s) ici` }, String(marks.length)) : null);
  });
}
function refreshSceneNavPanel() {
  const panel = $('#sc-nav-panel');
  const b = S.cur, dyn = S.dyn;
  if (!panel || !isScenesBook(b, dyn)) return;
  panel.innerHTML = '';
  const scs = sceneList(dyn);
  panel.append(
    h('div', { class: 'sc-nav-hd' }, `Décors (${scs.length})`),
    h('div', { class: 'sc-nav-list' }, buildSceneNavItems()));
  const onBtn = panel.querySelector('.sc-nav-item.on');
  if (onBtn && onBtn.scrollIntoView) {
    try { onBtn.scrollIntoView({ block: 'nearest' }); } catch (_) { }
  }
}
function openSceneListModal() {
  const b = S.cur, dyn = S.dyn;
  if (!b || !isScenesBook(b, dyn)) return;
  const scs = sceneList(dyn);
  const body = h('div', { class: 'sc-nav-modal' },
    h('div', { class: 'hint', style: 'margin:0 0 10px' }, 'Touchez un décor pour l’afficher directement.'),
    h('div', { class: 'sc-nav-list' }, buildSceneNavItems(() => m.close(0))));
  const m = openModal(`Décors (${scs.length})`, body, [{ label: 'Fermer', cls: 'pri', value: 1 }]);
}
function openSceneAddMarkModal(sceneIdx = 0) {
  const b = S.cur, dyn = S.dyn;
  if (!b || !isScenesBook(b, dyn)) return;
  const scName = sceneNameAt(dyn, sceneIdx);
  let chosenClueIdx = b.clues.length ? (b.clueIdx || 0) : -1;
  const inp = h('input', {
    type: 'text',
    inputmode: 'numeric',
    placeholder: 'Ex. : 28 ou 28, 46, 74',
    style: 'width:100%;font-size:18px;font-weight:700;padding:10px 12px;border-radius:10px;background:#12141a;color:var(--ink);border:1.5px solid var(--line);box-sizing:border-box'
  });
  const clueBox = h('div', { class: 'sc-clue-pick' });
  const renderClues = () => {
    clueBox.innerHTML = '';
    (b.clues || []).forEach((cl, idx) => {
      const fg = lum(cl.color) > 0.55 ? '#15171c' : '#fff';
      clueBox.append(h('button', {
        type: 'button',
        class: 'sc-cp-btn' + (idx === chosenClueIdx ? ' on' : ''),
        style: idx === chosenClueIdx ? `background:${cl.color};color:${fg};border-color:#fff` : `border-color:${cl.color}`,
        onclick: () => { chosenClueIdx = idx; renderClues(); }
      }, `Indice ${idx + 1}`));
    });
  };
  renderClues();
  const st = ensureSceneState(b);
  const activeTargets = Object.keys(st.targets).filter(k => !st.eliminated[k]).map(Number).filter(n => n > 0).sort((a, d) => a - d);
  const quickRow = activeTargets.length ? h('div', { class: 'sc-quick-tgts' },
    h('div', { class: 'hint', style: 'margin:0 0 6px' }, 'Ou cocher une cible déjà en cours dans ce décor :'),
    h('div', { class: 'sc-quick-chips' }, activeTargets.map(num => {
      const tgt = st.targets[String(num)];
      const col = sceneClueColor(b, tgt && tgt.clueId, tgt && tgt.color);
      const fg = lum(col) > 0.55 ? '#15171c' : '#fff';
      const inHere = sceneFoundScenes(b, num).some(x => x.sceneIdx === sceneIdx);
      return h('button', {
        type: 'button',
        class: 'sc-tgt-chip' + (inHere ? ' is-here' : ''),
        style: `background:${col};color:${fg};border-color:${inHere ? '#fff' : 'rgba(0,0,0,.22)'}`,
        onclick: () => {
          if (inHere) {
            sceneUnmarkSuspect(b, dyn, sceneIdx, num);
            toast(`n°${num} retiré de « ${scName} »`);
          } else {
            const res = sceneMarkSuspect(b, dyn, sceneIdx, num);
            toast(res.autoElim ? `n°${num} trouvé partout → éliminé ! ✓` : `n°${num} marqué dans « ${scName} » (${res.foundCount}/${res.need})`);
          }
          m.close(1);
        }
      }, `${inHere ? '✓ ' : '+ '}n°${num}`);
    }))
  ) : null;
  const doSubmit = () => {
    const raw = inp.value.trim();
    const nums = [...new Set((raw.match(/\d+/g) || []).map(x => parseInt(x, 10)).filter(n => n >= 1 && n <= 999))];
    if (!nums.length) { toast('Saisissez au moins un numéro de suspect'); return false; }
    const clue = chosenClueIdx >= 0 ? b.clues[chosenClueIdx] : null;
    const autoElims = [];
    nums.forEach(num => {
      const r = sceneMarkSuspect(b, dyn, sceneIdx, num, clue);
      if (r.autoElim) autoElims.push(num);
    });
    if (autoElims.length) toast(`Suspect(s) n°${autoElims.join(', ')} éliminé(s) ! ✓`, 3200);
    else toast(`${nums.map(n => 'n°' + n).join(', ')} ajouté(s) dans « ${scName} »`, 2400);
    return true;
  };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (doSubmit()) m.close(1); }
  });
  const body = h('div', {},
    h('div', { style: 'font-size:13px;color:var(--mut);margin-bottom:8px' }, `Décor actuel : `, h('b', { style: 'color:var(--ink)' }, scName)),
    inp,
    b.clues.length ? h('div', { style: 'margin-top:10px' }, h('div', { style: 'font-size:12px;color:var(--mut);margin-bottom:5px' }, 'Associer à l’indice (définit la couleur de la cible) :'), clueBox) : null,
    quickRow);
  const m = openModal('Marquer un suspect', body, [
    { label: 'Annuler', value: 0 },
    { label: 'Ajouter la cible', cls: 'pri', fn: () => doSubmit() }
  ]);
  setTimeout(() => inp.focus(), 100);
}
function openSceneSuspectSheet(num, onDone = null) {
  const b = S.cur, dyn = S.dyn;
  if (!b || !isScenesBook(b, dyn)) return;
  const k = String(num);
  const scenes = sceneList(dyn);
  const body = h('div', { class: 'sc-fiche' });
  const draw = () => {
    body.innerHTML = '';
    const st = ensureSceneState(b);
    const status = sceneSuspectStatus(b, num);
    const tgt = st.targets[k] || null;
    const elim = st.eliminated[k] || null;
    const linkedClueIds = sceneTargetClueIds(b, num);
    const refClueId = linkedClueIds[0] || (elim && elim.clueId) || (tgt && tgt.clueId) || null;
    const col = refClueId || (tgt && tgt.color) || (elim && elim.color)
      ? sceneClueColor(b, refClueId, (elim && elim.color) || (tgt && tgt.color))
      : '#f5c542';
    const found = sceneFoundScenes(b, num);
    const need = sceneTargetNeeded(b, dyn, num);
    const rem = Math.max(0, need - found.length);
    const pct = Math.min(100, Math.round((found.length / Math.max(1, need)) * 100));
    const statusLabel = status === 'eliminated' ? 'SUSPECT ÉLIMINÉ' : (status === 'target' ? 'FICHE CIBLE' : 'ENCORE SUSPECT');
    const cropCv = makeSceneSpotCropCanvas(dyn, found, num, 120, 140, 'sc-fiche-crop');

    const hero = h('div', { class: 'sc-fiche-hero' + (cropCv ? '' : ' no-art') },
      cropCv ? h('div', { class: 'sc-fiche-art', style: `border-color:${status === 'eliminated' ? '#8a7b66' : col}` }, cropCv) : null,
      h('div', { class: 'sc-fiche-main' },
        h('div', { class: 'sc-fiche-kicker' }, statusLabel),
        h('div', { class: 'sc-fiche-num' + (status === 'eliminated' ? ' is-elim' : '') }, `n°${num}`),
        h('div', { class: 'sc-fiche-sub' }, `trouvé dans ${found.length}/${need} lieu${need > 1 ? 'x' : ''}`),
        h('div', { class: 'sc-fiche-prog' }, h('i', { style: `width:${pct}%;background:${status === 'eliminated' ? '#22a559' : col}` })),
        h('div', { class: 'sc-fiche-sec' },
          h('div', { class: 'sc-fiche-lbl' }, 'ÉLIMINÉ PAR'),
          linkedClueIds.length
            ? h('div', { class: 'sc-fiche-clue-sqs' }, linkedClueIds.map(cid => {
                const cIdx = (b.clues || []).findIndex(x => x && x.id === cid);
                const cl = cIdx >= 0 ? b.clues[cIdx] : null;
                if (!cl) return null;
                const cFg = lum(cl.color) > 0.55 ? '#15171c' : '#fff';
                return h('span', { class: 'sc-fiche-clue-sq', style: `background:${cl.color};color:${cFg}`, title: `Indice ${cIdx + 1}` }, String(cIdx + 1));
              }))
            : h('div', { class: 'sc-fiche-none' }, 'Aucun indice associé.')),
        h('div', { class: 'sc-fiche-sec' },
          h('div', { class: 'sc-fiche-lbl' }, 'SES LIEUX TROUVÉS'),
          h('div', { class: 'sc-fiche-places' },
            ...found.map(f => {
              const sc = scenes[f.sceneIdx];
              const sImg = sc ? dynAssetUrl(dyn, sc.img || '') : '';
              return h('button', {
                type: 'button',
                class: 'sc-place-pill',
                title: 'Aller à ce décor',
                onclick: () => { m.close(0); V.goTo(f.sceneIdx, true); }
              },
                sImg ? h('img', { src: sImg, alt: '' }) : null,
                h('span', {}, (sc && sc.nom) || `Décor ${f.sceneIdx + 1}`));
            }),
            rem > 0
              ? h('span', { class: 'sc-place-rem' }, `? Encore ${rem} lieu${rem > 1 ? 'x' : ''} à trouver`)
              : h('span', { class: 'sc-place-done' }, '✓ Trouvé dans tous ses lieux')))));

    const allTargetsBtn = h('button', {
      type: 'button',
      class: 'sc-fiche-all-btn',
      onclick: () => {
        m.close(0);
        if (!onDone) openSceneNotebook('targets');
      }
    }, onDone ? 'RETOUR AUX CIBLES' : 'VOIR TOUTES MES CIBLES');

    body.append(hero, allTargetsBtn);
  };
  draw();
  const m = openModal(`Fiche cible — n°${num}`, body, [{ label: 'Fermer', value: 1 }], { onclose: () => { onDone && onDone(); } });
}
function openSceneNotebook(initialTab = 'targets') {
  const b = S.cur, dyn = S.dyn;
  if (!b || !isScenesBook(b, dyn)) return;
  let tab = initialTab === 'calepin' ? 'calepin' : 'targets';
  const body = h('div', { class: 'sc-nb' });
  const draw = () => {
    body.innerHTML = '';
    const st = ensureSceneState(b);
    const stats = sceneSuspectStats(b, dyn);
    const head = h('div', { class: 'sc-nb-head' },
      h('div', { class: 'sc-nb-kicker' }, 'MON ENQUÊTE'),
      h('div', { class: 'sc-nb-big' }, `${stats.elimCount} SUSPECT${stats.elimCount > 1 ? 'S' : ''} ÉLIMINÉ${stats.elimCount > 1 ? 'S' : ''}`),
      h('div', { class: 'sc-nb-sub' }, `Il en reste `, h('b', {}, String(stats.rem)), ` sur ${stats.tot}`),
      h('div', { class: 'sc-nb-bar' }, h('i', { style: `width:${stats.pct}%` })));
    const tabs = h('div', { class: 'sc-tabs' },
      h('button', {
        type: 'button',
        class: 'sc-tab' + (tab === 'targets' ? ' on' : ''),
        onclick: () => { tab = 'targets'; draw(); }
      }, 'Mes cibles ', h('span', { class: 'sc-tab-cnt' }, String(stats.targetCount))),
      h('button', {
        type: 'button',
        class: 'sc-tab' + (tab === 'calepin' ? ' on' : ''),
        onclick: () => { tab = 'calepin'; draw(); }
      }, 'Calepin ', h('span', { class: 'sc-tab-cnt' }, String(stats.rem))));
    let content = null;
    if (tab === 'targets') {
      if (!stats.targetNums.length) {
        content = h('div', { class: 'sc-empty' },
          h('p', {}, 'Aucune cible active pour l’instant.'),
          h('small', {}, 'Touchez un suspect dans un décor pour le suivre ici.'));
      } else {
        content = h('div', {},
          h('div', { class: 'sc-tgt-grid' }, stats.targetNums.map(num => {
            const tgt = st.targets[String(num)] || {};
            const col = sceneClueColor(b, tgt.clueId, tgt.color);
            const found = sceneFoundScenes(b, num);
            const need = sceneTargetNeeded(b, dyn, num);
            const pct = Math.min(100, Math.round((found.length / Math.max(1, need)) * 100));
            const cropCv = makeSceneSpotCropCanvas(dyn, found, num, 48, 56, 'sc-tgt-crop');
            const cIds = sceneTargetClueIds(b, num);
            return h('div', {
              class: 'sc-tgt-card',
              style: `--tc:${col}`,
              onclick: () => openSceneSuspectSheet(num, draw)
            },
              h('div', { class: 'sc-tgt-row' },
                cropCv ? h('div', { class: 'sc-tgt-thumb-wrap' }, cropCv) : null,
                h('div', { class: 'sc-tgt-info' },
                  h('div', { class: 'sc-tgt-num-row' },
                    h('span', { class: 'sc-tgt-num' }, `n°${num}`),
                    cIds.length ? h('span', { class: 'sc-tgt-dots' }, cIds.map(cid => {
                      const ci = (b.clues || []).findIndex(x => x && x.id === cid);
                      const cl = ci >= 0 ? b.clues[ci] : null;
                      return cl ? h('i', { style: `background:${cl.color};color:${lum(cl.color) > 0.55 ? '#15171c' : '#fff'}` }, String(ci + 1)) : null;
                    })) : null),
                  h('div', { class: 'sc-tgt-meta' }, `trouvé dans ${found.length}/${need} lieu${need > 1 ? 'x' : ''}`),
                  h('div', { class: 'sc-tgt-prog' }, h('i', { style: `width:${pct}%;background:${col}` })))));
          })));
      }
    } else {
      const nums = Array.from({ length: stats.tot }, (_, i) => i + 1);
      content = h('div', {},
        h('div', { class: 'sc-legend' },
          h('span', {}, h('i', { class: 'lg-box is-s' }), 'Encore suspect'),
          h('span', {}, h('i', { class: 'lg-box is-t' }), 'Cible'),
          h('span', {}, h('i', { class: 'lg-box is-e' }), 'Éliminé')),
        h('div', { class: 'sc-grid' }, nums.map(num => {
          const stt = sceneSuspectStatus(b, num);
          const tgt = st.targets[String(num)];
          const elim = st.eliminated[String(num)];
          const refId = (elim && elim.clueId) || (tgt && tgt.clueId) || null;
          const col = stt === 'target' ? sceneClueColor(b, refId, tgt && tgt.color) : '';
          const fg = col ? (lum(col) > 0.55 ? '#15171c' : '#fff') : '';
          const clickable = stt === 'target' || stt === 'eliminated';
          return h('button', {
            type: 'button',
            class: 'sc-num' + (stt === 'target' ? ' is-target' : (stt === 'eliminated' ? ' is-elim' : '')),
            style: stt === 'target' ? `background:${col};color:${fg};border-color:${col}` : '',
            disabled: clickable ? null : '',
            onclick: clickable ? () => openSceneSuspectSheet(num, draw) : null
          }, String(num));
        })));
    }
    body.append(head, tabs, content);
  };
  draw();
  openModal('Carnet de l’enquête', body, [
    { label: 'Fermer', cls: 'pri', value: 1 }
  ], { full: true });
}
function setClue(i, silent) {
  const b = S.cur, n = b.clues.length; const dot = $('#cdot'), tx = $('#ctext'), ct = $('#ccount'), cm = $('#cmain');
  const st0 = tx.scrollTop, sameIdx = n && b.clueIdx === clamp(i, 0, Math.max(0, n - 1)); ct.innerHTML = '';
  const isScenes = isScenesBook(b, S.dyn);
  if (!n) {
    dot.style.background = '#ccc'; tx.className = 'none'; tx.textContent = b.kind === 'dynamic' ? 'Aucun indice défini' : 'Aucun indice défini – touchez ici';
    const sp = suspectProgress(b);
    put(ct, h('span', { id: 'csus', class: 'csus', style: sp ? '' : 'display:none' }, sp ? (isScenes ? `${sp.crossed}/${sp.tot} élim. · ${sp.pct}%` : `${sp.crossed}/${sp.tot} · ${sp.pct}%`) : ''), h('span', { style: 'flex:1' }));
    cm.onclick = () => b.kind === 'dynamic' ? editClues([], false) : openClueSetup({});
    if (isScenes) refreshSceneClueStrip();
    updateToolUI(); updateClueScrollHint(); V.layout(); return;
  }
  cm.onclick = null; b.clueIdx = clamp(i, 0, n - 1); const c = b.clues[b.clueIdx]; cm.style.setProperty('--cc', c.color);
  dot.style.background = c.color; tx.className = c.done ? 'isdone' : '';
  const nAct = b.clues.filter(x => !x.done).length;
  const sp = suspectProgress(b);
  const cdpResolved = resolveDynClueCdp(c, b.clueIdx);
  const { cImgSrc, displayItems, hasItems, hasVis } = resolveClueVisuals(c, b.clueIdx);
  put(ct,
    h('span', { class: 'ctl' }, `Indice ${b.clueIdx + 1} / ${n}`, c.done ? ' · validé' : (nAct < n ? ` · ${nAct} actif${nAct > 1 ? 's' : ''}` : '')),
    h('span', { id: 'csus', class: 'csus', style: sp ? '' : 'display:none' }, sp ? (isScenes ? `${sp.crossed}/${sp.tot} élim. · ${sp.pct}%` : `${sp.crossed}/${sp.tot} · ${sp.pct}%`) : ''),
    h('span', { style: 'flex:1' }),
    cdpResolved ? h('button', { type: 'button', class: 'cvalid cdp-btn cdp-btn-inline', 'aria-label': 'Afficher le coup de pouce', onclick: () => openCdpModal(c, b.clueIdx) }, '💡 Aide') : null,
    hasVis ? (() => { const bt = h('button', { id: 'cimg', class: 'cvalid' + (c.imgOn ? ' on' : '') + (c.imgOn && c.imgReplace ? ' rep' : ''), 'aria-label': 'Image de l’indice : appui simple = afficher ou masquer, appui long = remplacer l’indice' }, ic('img', 14), c.imgOn && c.imgReplace ? 'Image ◼' : 'Image'); longBtn(bt, () => toggleClueImg(b.clueIdx), () => replaceClueImg(b.clueIdx)); return bt; })() : null,
    h('button', { id: 'cvalid', class: 'cvalid' + (c.done ? ' on' : ''), 'aria-label': c.done ? 'Réactiver l’indice' : 'Marquer l’indice comme validé', onclick: () => toggleDone(b.clueIdx) }, ic('check', 14), c.done ? 'Validé' : 'Valider'));
  const showImg = !!(hasVis && c.imgOn); cm.classList.toggle('showimg', showImg);
  if (showImg && c.imgReplace && hasVis) tx.innerHTML = ''; else renderClueText(tx, c, wi => { c.hl = c.hl || []; const k = c.hl.indexOf(wi); if (k < 0) c.hl.push(wi); else c.hl.splice(k, 1); const st = tx.scrollTop; setClue(b.clueIdx, true); tx.scrollTop = st; changed(true); });
  if (showImg) {
    if (cImgSrc) {
      const im = h('img', { class: 'cimg', src: cImgSrc, alt: 'Image de l’indice' });
      longBtn(im, () => openImgViewer({ img: cImgSrc }), () => replaceClueImg(b.clueIdx));
      tx.append(im);
    }
    if (hasItems) {
      tx.append(h('div', { class: 'citems' + (!cImgSrc && displayItems.length === 1 ? ' one' : '') }, displayItems.map(it => {
        const s = resolveAssetRef(S.dyn, it.src, it.fichier);
        const imEl = s ? h('img', { src: s, alt: it.label || '' }) : null;
        if (imEl) longBtn(imEl, () => openImgViewer({ img: s }), () => replaceClueImg(b.clueIdx));
        return h('div', { class: 'citem' + (it.actif ? ' on' : '') }, imEl, it.label ? h('span', {}, it.label) : null);
      })));
    }
  }
  if (c.note && c.note.trim()) tx.append(h('div', { class: 'cnote', onclick: openClueNote }, c.note));
  if (isScenes) refreshSceneClueStrip();
  tx.scrollTop = sameIdx ? st0 : 0; updateToolUI(); updateClueScrollHint(); V.layout(); if (!silent) changed(true);
}
function toggleDone(i) {
  const c = S.cur.clues[i]; c.done = !c.done; setClue(i, true); changed();
}
function stepClue(d) {
  const b = S.cur, n = b.clues.length; if (!n) return toast('Définissez d’abord les indices');
  const i0 = b.clueIdx; let j = -1;
  for (let k = 1; k <= n; k++) { const t = ((i0 + d * k) % n + n) % n; if (!b.clues[t].done) { j = t; break; } }
  if (j < 0) return toast('Tous les indices sont validés', 1800);
  if (j === i0) return toast('Un seul indice actif', 1600);
  const wrapped = d > 0 ? j < i0 : j > i0; setClue(j);
  if (wrapped) navigator.vibrate && navigator.vibrate(10);
}
function setCurColor(c) { const cl = curClue(); S.lastCol = c; if (cl) { cl.color = c; setClue(S.cur.clueIdx, true); V.redrawAll(); changed(); } else updateToolUI(); }
function pickColor(cur, cb, clueIdx = null) {
  const used = new Map();
  if (S.cur && S.cur.clues) {
    S.cur.clues.forEach((cl, idx) => {
      if (!cl.color) return;
      const k = cl.color.toLowerCase();
      if (!used.has(k)) used.set(k, idx + 1);
    });
  }
  const active = (cur || PALETTE[0]).toLowerCase();
  const cNum = clueIdx != null ? clueIdx + 1 : (S.cur && S.cur.clues.length ? S.cur.clueIdx + 1 : '');
  const mkDot = (col, xPct, yPct) => {
    const isOn = col.toLowerCase() === active;
    const n = used.get(col.toLowerCase());
    const fg = lum(col) > 0.55 ? '#14161c' : '#fff';
    return h('button', {
      type: 'button',
      class: 'cw-dot' + (isOn ? ' on' : ''),
      style: `left:${xPct.toFixed(2)}%;top:${yPct.toFixed(2)}%;background:${col};color:${fg}`,
      'aria-label': `Couleur ${col}` + (n ? ` (Indice ${n})` : ''),
      onclick: () => { cb(col); m.close(); }
    }, n && !isOn ? String(n) : '');
  };
  const wheel = h('div', { class: 'cwheel' },
    h('div', {
      class: 'cw-center',
      style: `background:${cur || PALETTE[0]};color:${lum(cur || PALETTE[0]) > 0.55 ? '#14161c' : '#fff'}`
    }, cNum ? h('b', {}, String(cNum)) : null, h('span', {}, 'INDICE')),
    ...PALETTE_INNER.map((col, k) => {
      const a = (-75 + k * 45) * Math.PI / 180;
      return mkDot(col, 50 + 24.5 * Math.cos(a), 50 + 24.5 * Math.sin(a));
    }),
    ...PALETTE_OUTER.map((col, k) => {
      const a = (-85 + k * 22.5) * Math.PI / 180;
      return mkDot(col, 50 + 42.5 * Math.cos(a), 50 + 42.5 * Math.sin(a));
    })
  );
  const m = openModal('Couleur de l’indice', h('div', {}, wheel,
    h('div', { class: 'line' }, h('span', {}, 'Autre couleur'), h('input', { type: 'color', value: cur || '#ff243b', onchange: e => { cb(e.target.value); m.close(); } }))));
}
function openClueList() {
  const b = S.cur; if (!b.clues.length) return b.kind === 'dynamic' ? editClues([], false) : openClueSetup({});
  const list = h('div', { id: 'cllist' });
  const dragRow = (e, row) => sortDrag(e, row, list, ids => {
    ensureSecretClueOrder(b, S.dyn);
    const cur = b.clues[b.clueIdx];
    if (ids.join() !== b.clues.map(c => c.id).join()) { b.clues.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id)); b.clueIdx = Math.max(0, b.clues.indexOf(cur)); setClue(b.clueIdx, true); changed(); }
    build();
  });
  const build = () => {
    list.innerHTML = '';
    b.clues.forEach((c, i) => {
      const tx = h('div', { class: 'tx' }); renderClueText(tx, c, null);
      if (c.note && c.note.trim()) tx.append(h('div', { class: 'cnote' }, c.note));
      const hasCdp = !!resolveDynClueCdp(c, i);
      const vis = resolveClueVisuals(c, i);
      if (hasCdp || vis.hasVis) {
        tx.append(h('div', { class: 'cl-cdp' },
          hasCdp ? h('button', { type: 'button', class: 'cvalid cdp-btn', onclick: e => { e.stopPropagation(); openCdpModal(c, i); } }, '💡 Aide') : null,
          vis.hasVis ? h('button', { type: 'button', class: 'cvalid cdp-img-btn', 'aria-label': 'Afficher l’image de l’indice', onclick: e => { e.stopPropagation(); openClueImagesModal(c, i); } }, ic('img', 13), 'Image') : null));
      }
      const row = h('div', { class: 'clrow' + (i === b.clueIdx ? ' cur' : '') + (c.done ? ' done' : ''), 'data-id': c.id, onclick: () => { setClue(i); m.close(); } },
        h('div', { class: 'grip', 'aria-label': 'Déplacer l’indice', onclick: e => e.stopPropagation() }, ic('grip')),
        h('button', { class: 'd', style: 'background:' + c.color, onclick: e => { e.stopPropagation(); pickColor(c.color, col => { c.color = col; if (i === b.clueIdx) setClue(i, true); V.redrawAll(); changed(); build(); }, i); } }),
        tx, h('button', { class: 'dn' + (c.done ? ' on' : ''), 'aria-label': c.done ? 'Réactiver' : 'Valider', onclick: e => { e.stopPropagation(); c.done = !c.done; setClue(b.clueIdx, true); changed(); build(); } }, ic('check')), h('div', { class: 'ck' }, ic('check')));
      row.querySelector('.grip').addEventListener('pointerdown', e => dragRow(e, row)); list.append(row);
    });
  };
  build();
  const m = openModal(`Indices (${b.clues.length})`, h('div', {}, h('div', { class: 'hint' }, 'Poignée ⋮⋮ : changer l’ordre · rond ✓ : indice validé (sauté par les flèches, retouchez pour réactiver) · carré : indice affiché.'), list), [{ label: 'Modifier les indices', fn: () => { setTimeout(() => b.kind === 'dynamic' ? editClues(b.clues.map(c => c.text), false) : openClueSetup({}), 50); } }, { label: 'Fermer', cls: 'pri', value: 1 }], { full: true });
}

/* outils : tap = activer / désactiver, appui long = options */
function setTool(t) { S.tool = S.tool === t ? null : t; S.sel = null; S.optsOpen = false; V.redrawAll(); updateToolUI(); }
function updateToolUI() {
  document.querySelectorAll('#bar .tb[data-k]').forEach(b => { if (['hl', 'cross', 'brush', 'erase'].includes(b.dataset.k)) b.classList.toggle('on', S.tool === b.dataset.k); });
  const sw = $('#colsw'); if (sw) sw.style.background = curColor();
  const o = $('#opts'); if (!o) return; o.innerHTML = '';
  const t = S.tool, a = S.sel && S.cur.ann.find(x => x.id === S.sel);
  const show = (t === 'cross' && a) || (S.optsOpen && (t === 'cross' || t === 'brush' || t === 'hl' || t === 'erase'));
  const wasHidden = o.classList.contains('hidden');
  o.classList.toggle('hidden', !show);
  if (show) {
    const ok = h('button', { class: 'ob go', onclick: () => { S.optsOpen = false; S.sel = null; V.redrawAll(); updateToolUI(); } }, ic('check', 16), 'OK');
    if (t === 'cross') {
      const val = a ? a.th : (S.cur.crossTh || S.settings.thick);
      o.append(h('span', {}, 'Épaisseur'), h('input', { type: 'range', min: 0.003, max: 0.04, step: 0.001, value: val, oninput: e => setThick(parseFloat(e.target.value), false), onchange: e => setThick(parseFloat(e.target.value), true) }));
      if (a) o.append(h('button', { class: 'ob', onclick: () => removeAnn(a.id) }, ic('trash', 16), 'Suppr.'));
      else if (!S.cur || S.cur.kind !== 'dynamic') o.append(h('button', { class: 'ob', onclick: () => openCardSetup() }, 'Fiches ⚙'));
      o.append(ok);
    } else if (t === 'brush') {
      o.append(h('span', {}, 'Épaisseur'), h('input', { type: 'range', min: 0.002, max: 0.02, step: 0.001, value: S.settings.brushW, onchange: e => { S.settings.brushW = parseFloat(e.target.value); saveSettings(); } }), ok);
    } else if (t === 'erase') {
      const md = S.settings.eraseMode; const mb = (k, l) => h('button', { class: 'ob' + (md === k ? ' go' : ''), onclick: () => { S.settings.eraseMode = k; saveSettings(); updateToolUI(); } }, l);
      o.append(mb('el', 'Élément entier'), mb('part', 'Au trait'));
      if (md === 'part') o.append(h('input', { type: 'range', min: 6, max: 40, step: 1, value: S.settings.eraseR, onchange: e => { S.settings.eraseR = parseInt(e.target.value); saveSettings(); } }));
      o.append(ok);
    } else if (t === 'hl') {
      o.append(h('span', {}, 'Opacité'), h('input', { type: 'range', min: 0.2, max: 0.9, step: 0.05, value: S.settings.hlOp, oninput: e => { S.settings.hlOp = parseFloat(e.target.value); V.redrawAll(); }, onchange: () => saveSettings() }), ok);
    }
  }
  if (wasHidden !== !show) {
    requestAnimationFrame(() => V.layout());
  }
}
function setThick(v, commit) {
  const a = S.sel && S.cur.ann.find(x => x.id === S.sel);
  if (a) a.th = v; S.cur.crossTh = v; V.redrawAll(); if (commit) changed();
}

/* annotations & annulation */
const snap = () => JSON.stringify({ ann: S.cur.ann || [], dis: S.cur.disabled || [] });
function pushUndo(before) { if (before !== snap()) { S.undo.push(before); if (S.undo.length > 50) S.undo.shift(); S.redo = []; return true; } return false; }
function applySnap(raw) {
  const st = JSON.parse(raw);
  const prevDis = S.cur.disabled || [];
  const ann = Array.isArray(st) ? st : (st.ann || []);
  const dis = Array.isArray(st) ? prevDis : (st.dis || []);
  const prevMap = new Map();
  for (const a of (S.cur.ann || [])) if (a && a.sid != null) {
    const k = String(a.sid);
    prevMap.set(k, (prevMap.get(k) || '') + `${a.t}:${a.clue || ''}:${a.color || ''}|`);
  }
  const nextMap = new Map();
  for (const a of ann) if (a && a.sid != null) {
    const k = String(a.sid);
    nextMap.set(k, (nextMap.get(k) || '') + `${a.t}:${a.clue || ''}:${a.color || ''}|`);
  }
  const changedSids = [];
  const seenSids = new Set();
  for (const k of prevMap.keys()) { seenSids.add(k); if (prevMap.get(k) !== nextMap.get(k)) changedSids.push(k); }
  for (const k of nextMap.keys()) { if (!seenSids.has(k)) changedSids.push(k); }

  const disChanged = JSON.stringify(prevDis) !== JSON.stringify(dis);
  const newlyShown = disChanged ? prevDis.find(p => !dis.includes(p)) : null;
  if (V && V.cancelMotion) V.cancelMotion();
  S.cur.ann = ann;
  S.cur.disabled = dis;
  if (S.sel && !S.cur.ann.find(a => a.id === S.sel)) S.sel = null;
  if (!S.dyn && disChanged) {
    V.refreshHidden();
    V.goTo(newlyShown != null ? newlyShown : V.curPage);
    pagesUI();
  }
  if (S.dyn && V.redrawDynAll) V.redrawDynAll({ isUndo: true, sids: changedSids });
  else V.redrawAll();
  updateToolUI(); updateSuspectBadge(); updatePageStrip(); changed();
}
function doUndo() {
  if (!S.undo.length) return toast('Rien à annuler');
  S.redo.push(snap()); if (S.redo.length > 50) S.redo.shift();
  applySnap(S.undo.pop());
}
function doRedo() {
  if (!S.redo.length) return toast('Rien à rétablir');
  S.undo.push(snap()); if (S.undo.length > 50) S.undo.shift();
  applySnap(S.redo.pop());
}
function addAnn(a) {
  const before = snap(); a.id = uid(); a.clue = (curClue() || {}).id || null; if (!a.clue) a.color = S.lastCol;
  S.cur.ann.push(a); pushUndo(before);
  if (S.cur.status === 'new') S.cur.status = 'doing';
  if (S.dyn && a.sid != null && V.redrawDynAll) V.redrawDynAll({ sids: [String(a.sid)] });
  else V.drawPage(a.page);
  updateSuspectBadge(); updatePageStrip(); changed(); return a;
}
function removeAnn(id) {
  const before = snap(); const a = S.cur.ann.find(x => x.id === id);
  S.cur.ann = S.cur.ann.filter(x => x.id !== id); pushUndo(before);
  if (S.sel === id) S.sel = null;
  if (a) {
    if (S.dyn && a.sid != null && V.redrawDynAll) V.redrawDynAll({ sids: [String(a.sid)] });
    else V.drawPage(a.page);
  }
  updateToolUI(); updateSuspectBadge(); updatePageStrip(); changed();
}

/* tiroir */
function applyFieldStrip(val, strip) {
  let out = String(val == null ? '' : val).trim();
  if (!out || !strip) return out;
  const terms = String(strip).split('|').map(t => t.trim()).filter(Boolean);
  for (const term of terms) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(esc, 'gi'), ' ');
  }
  out = out.replace(/\s+/g, ' ').trim();
  out = out.replace(/^[\s·\-–:,;|/]+|[\s·\-–:,;|/]+$/g, '').trim();
  return out;
}
function getDynRawFieldVal(s, key, splitsById = null, seen = null) {
  if (!s || !key) return '';
  if (key.startsWith('split:') && splitsById) {
    const partsMeta = key.split(':');
    const spId = partsMeta[1];
    const pIdx = parseInt(partsMeta[2], 10);
    if (!spId || isNaN(pIdx)) return '';
    const guard = seen || new Set();
    if (guard.has(spId)) return '';
    const sp = splitsById.get(spId);
    if (!sp || !sp.source || !sp.sep) return '';
    guard.add(spId);
    const parentVal = getDynRawFieldVal(s, sp.source, splitsById, guard);
    guard.delete(spId);
    if (!parentVal) return '';
    const ps = splitStringValue(parentVal, sp.sep, sp.maxParts || 0, !!sp.fromEnd);
    return ps[pIdx] != null ? ps[pIdx] : '';
  }
  if (key === 'nom') return s.nom != null ? String(s.nom).trim() : '';
  if (key === 'atelier') return s.atelier != null ? String(s.atelier).trim() : '';
  if (key === 'poste') return s.poste != null ? String(s.poste).trim() : '';
  if (key === 'anciennete') return s.anciennete != null ? (typeof s.anciennete === 'number' ? `${s.anciennete} ans` : String(s.anciennete).trim()) : '';
  if (key === 'code') return s.code != null ? String(s.code).trim() : '';
  if (key.startsWith('extra:')) {
    const rk = key.slice(6);
    const v = s[rk];
    return (v != null && !Array.isArray(v)) ? String(v).trim() : '';
  }
  return '';
}
function splitStringValue(val, sep, maxParts = 0, fromEnd = false) {
  const str = String(val || '').trim();
  if (!str || sep === '') return str ? [str] : [];
  let parts;
  if (sep === ' ') {
    parts = str.split(/\s+/).filter(Boolean);
    if (maxParts > 1 && parts.length > maxParts) {
      if (fromEnd) {
        const keepHead = parts.length - (maxParts - 1);
        parts = [parts.slice(0, keepHead).join(' '), ...parts.slice(keepHead)];
      } else {
        parts = [...parts.slice(0, maxParts - 1), parts.slice(maxParts - 1).join(' ')];
      }
    }
  } else {
    parts = str.split(sep).map(x => x.trim()).filter(Boolean);
    if (maxParts > 1 && parts.length > maxParts) {
      const joiner = (sep === '-' || sep === '/') ? sep : (sep.trim() ? ` ${sep.trim()} ` : ' ');
      if (fromEnd) {
        const keepHead = parts.length - (maxParts - 1);
        parts = [parts.slice(0, keepHead).join(joiner), ...parts.slice(keepHead)];
      } else {
        parts = [...parts.slice(0, maxParts - 1), parts.slice(maxParts - 1).join(joiner)];
      }
    }
  }
  return parts;
}
function suggestSplitSep(samples) {
  const cands = ['·', '|', '/', ' - ', '-', ',', ';', ':', ' '];
  let best = ' ', bestScore = 0;
  const list = (samples || []).filter(Boolean).slice(0, 40);
  if (!list.length) return ' ';
  for (const sep of cands) {
    let ok = 0;
    for (const v of list) {
      if (splitStringValue(v, sep, 0).length >= 2) ok++;
    }
    const score = ok / list.length;
    if (score > bestScore && score >= 0.35) {
      bestScore = score;
      best = sep;
      if (sep !== ' ' && score >= 0.75) return sep;
    }
  }
  return best;
}
function guessPartLabel(sourceKey, partVal, idx, total) {
  if (sourceKey === 'nom' && total === 2) return idx === 0 ? 'Prénom' : 'Nom';
  const v = String(partVal || '').trim();
  if (/^\d{1,2}\s*[h:]\s*\d{2}$/i.test(v)) return 'Heure';
  if (/^n°\s*\d+/i.test(v)) return 'Numéro';
  if (/vestiaire|casier|num[eé]ro|n°/i.test(v)) return 'Vestiaire';
  if (/salle|pi[eè]ce|chambre|salon|bureau|atelier/i.test(v)) return 'Lieu';
  return `Partie ${idx + 1}`;
}
function defaultStyleForKey(key) {
  if (key === 'nom') return 'title';
  if (key === 'atelier') return 'band';
  if (key === 'code') return 'code';
  return 'normal';
}
const cardAlignClass = a => a === 'left' ? ' dcard-left' : a === 'right' ? ' dcard-right' : a === 'justify' ? ' dcard-justify' : '';
const ALIGN_ICONS = {
  l: '<svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 4.5h13M2.5 8h8.5M2.5 11.5h11.5M2.5 15h6.5"/></svg>',
  c: '<svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 4.5h13M5 8h8M3.5 11.5h11M6 15h6"/></svg>',
  r: '<svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 4.5h13M7 8h8.5M4 11.5h11.5M9 15h6.5"/></svg>',
  j: '<svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 4.5h13M2.5 8h13M2.5 11.5h13M2.5 15h13"/></svg>'
};
function getSplitsById(book) {
  const arr = (book && book.cardLayout && Array.isArray(book.cardLayout.splits)) ? book.cardLayout.splits : [];
  const map = new Map();
  for (const sp of arr) {
    if (sp && sp.id && sp.source && sp.sep) map.set(sp.id, sp);
  }
  return map;
}
function getCardFieldValue(s, item, sid) {
  if (!s || !item) return '';
  let raw = '';
  if (item.sourceKey && item.partIdx != null) {
    const splitsById = item._splitsById || getSplitsById(S.cur);
    const parentVal = getDynRawFieldVal(s, item.sourceKey, splitsById);
    const parts = splitStringValue(parentVal, item.sep || ' ', item.maxParts || 0, !!item.fromEnd);
    raw = parts[item.partIdx] != null ? parts[item.partIdx] : '';
  } else if (item.key === 'nom') {
    raw = s.nom || `Suspect ${sid || ''}`.trim();
  } else {
    raw = getDynRawFieldVal(s, item.key, item._splitsById || null);
  }
  return item.strip ? applyFieldStrip(raw, item.strip) : raw;
}
const _dynBaseFieldsCache = new WeakMap();
const _dynCardFieldsCache = new WeakMap();
function dynBaseFieldsInfo(dyn) {
  if (!dyn || typeof dyn !== 'object') return [];
  const sups = Array.isArray(dyn.suspects) ? dyn.suspects : [];
  const hasImgsMeta = !!(dyn.meta && dyn.meta.avec_images);
  const cached = _dynBaseFieldsCache.get(dyn);
  if (cached && cached.len === sups.length && cached.hasImgs === hasImgsMeta) return cached.fields;
  const skip = new Set(['id', 'page_num', 'ordre_page', 'nouvelle_ligne', 'nom', 'atelier', 'poste', 'anciennete', 'code', 'img', 'badges', 'badgeGroups']);
  let hasImg = hasImgsMeta, hasAtelier = false, hasPoste = false, hasAnc = false, hasCode = false, hasBadges = false;
  let sampNom = '', sampAtelier = '', sampPoste = '', sampAnc = '', sampCode = '';
  const extraKeys = [];
  const extraSet = new Set();
  const extraSamples = new Map();
  const scanLimit = Math.min(sups.length, 400);
  for (let i = 0; i < sups.length; i++) {
    const s = sups[i];
    if (!s) continue;
    if (!hasImg && s.img) hasImg = true;
    if (!sampNom && s.nom != null && String(s.nom).trim() !== '') sampNom = String(s.nom).trim();
    if (s.atelier) { hasAtelier = true; if (!sampAtelier) sampAtelier = String(s.atelier).trim(); }
    if (s.poste) { hasPoste = true; if (!sampPoste) sampPoste = String(s.poste).trim(); }
    if (s.anciennete != null) { hasAnc = true; if (!sampAnc) sampAnc = typeof s.anciennete === 'number' ? `${s.anciennete} ans` : String(s.anciennete).trim(); }
    if (s.code) { hasCode = true; if (!sampCode) sampCode = String(s.code).trim(); }
    if (!hasBadges && ((s.badges && s.badges.length) || (s.badgeGroups && s.badgeGroups.length))) hasBadges = true;
    if (i < scanLimit) {
      for (const k in s) {
        if (skip.has(k) || !Object.prototype.hasOwnProperty.call(s, k)) continue;
        const v = s[k];
        if (v == null || v === '' || Array.isArray(v)) continue;
        if (!extraSet.has(k)) { extraSet.add(k); extraKeys.push(k); }
        if (!extraSamples.has(k)) {
          const sv = String(v).trim();
          if (sv) extraSamples.set(k, sv);
        }
      }
    }
    if (i >= scanLimit && hasImg && hasAtelier && hasPoste && hasAnc && hasCode && hasBadges && sampNom && sampAtelier && sampPoste && sampAnc && sampCode) break;
  }
  const out = [];
  if (hasImg) out.push({ key: 'media', defaultLabel: 'Photo / Portrait', defaultShowLabel: false, defaultStyle: 'media', sample: 'Image du suspect' });
  out.push({ key: 'nom', defaultLabel: 'Prénom', defaultShowLabel: false, defaultStyle: 'title', sample: sampNom || 'Camille' });
  if (hasAtelier) out.push({ key: 'atelier', defaultLabel: 'Atelier / Groupe', defaultShowLabel: false, defaultStyle: 'band', sample: sampAtelier });
  if (hasPoste) out.push({ key: 'poste', defaultLabel: 'Poste', defaultShowLabel: false, defaultStyle: 'normal', sample: sampPoste });
  if (hasAnc) out.push({ key: 'anciennete', defaultLabel: 'Ancienneté', defaultShowLabel: true, defaultStyle: 'normal', sample: sampAnc });
  if (hasCode) out.push({ key: 'code', defaultLabel: 'Code', defaultShowLabel: true, defaultStyle: 'code', sample: sampCode });
  for (const k of extraKeys) {
    const clean = k.replace(/_/g, ' ').trim();
    const defLbl = clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : k;
    out.push({ key: 'extra:' + k, rawKey: k, defaultLabel: defLbl, defaultShowLabel: false, defaultStyle: 'normal', sample: extraSamples.get(k) || '' });
  }
  if (hasBadges) out.push({ key: 'badges', defaultLabel: 'Badges / Icônes', defaultShowLabel: false, defaultStyle: 'badges', sample: 'Icônes ou accès' });
  _dynBaseFieldsCache.set(dyn, { len: sups.length, hasImgs: hasImgsMeta, fields: out });
  return out;
}
function dynCardFieldsInfo(dyn, book) {
  const base = dynBaseFieldsInfo(dyn);
  const splits = (book && book.cardLayout && Array.isArray(book.cardLayout.splits)) ? book.cardLayout.splits : [];
  if (!splits.length) return base;
  const sig = base.length + '|' + splits.map(sp => `${sp.id || ''}:${sp.source || ''}:${sp.sep || ''}:${sp.maxParts || 0}:${sp.fromEnd ? 1 : 0}:${Array.isArray(sp.labels) ? sp.labels.join('\x1f') : ''}`).join('\x1e');
  const cached = (dyn && typeof dyn === 'object') ? _dynCardFieldsCache.get(dyn) : null;
  if (cached && cached.sig === sig) return cached.fields;
  const splitBySource = new Map();
  const splitsById = new Map();
  for (const sp of splits) {
    if (sp && sp.id && sp.source && sp.sep) {
      splitBySource.set(sp.source, sp);
      splitsById.set(sp.id, sp);
    }
  }
  const sups = (dyn && Array.isArray(dyn.suspects)) ? dyn.suspects : [];
  const lim = Math.min(sups.length, 60);
  const expand = (list, depth) => {
    if (depth > 5) return list;
    let changed = false;
    const next = [];
    for (const f of list) {
      const sp = splitBySource.get(f.key);
      if (!sp) { next.push(f); continue; }
      changed = true;
      let maxFound = 0;
      const samples = [];
      for (let j = 0; j < lim; j++) {
        const rv = getDynRawFieldVal(sups[j], f.key, splitsById);
        if (!rv) continue;
        const ps = splitStringValue(rv, sp.sep, sp.maxParts || 0, !!sp.fromEnd);
        if (ps.length > maxFound) maxFound = ps.length;
        for (let i = 0; i < ps.length; i++) { if (!samples[i] && ps[i]) samples[i] = ps[i]; }
      }
      const count = Math.max(2, sp.maxParts || 0, maxFound, (Array.isArray(sp.labels) ? sp.labels.length : 0));
      for (let i = 0; i < count; i++) {
        const defLbl = (Array.isArray(sp.labels) && sp.labels[i] && sp.labels[i].trim())
          ? sp.labels[i].trim()
          : guessPartLabel(f.key, samples[i] || '', i, count);
        next.push({
          key: `split:${sp.id}:${i}`,
          splitId: sp.id,
          sourceKey: f.key,
          sep: sp.sep,
          maxParts: sp.maxParts || 0,
          fromEnd: !!sp.fromEnd,
          partIdx: i,
          defaultLabel: defLbl,
          defaultShowLabel: false,
          defaultStyle: f.defaultStyle || defaultStyleForKey(f.key),
          sample: samples[i] || '',
          _splitsById: splitsById
        });
      }
    }
    return changed ? expand(next, depth + 1) : next;
  };
  const out = expand(base, 0);
  if (dyn && typeof dyn === 'object') _dynCardFieldsCache.set(dyn, { sig, fields: out });
  return out;
}
function autoFreePositions(items) {
  const vis = items.filter(it => it.show !== false);
  const hasMedia = vis.some(it => it.key === 'media');
  const hasBadges = vis.some(it => it.key === 'badges');
  const texts = vis.filter(it => it.key !== 'media' && it.key !== 'badges');
  let curY = hasMedia ? 55 : 18;
  const textEnd = hasBadges ? 84 : 93;
  const step = texts.length > 1 ? Math.min(10.5, (textEnd - curY) / Math.max(1, texts.length - 1)) : 0;
  const posMap = new Map();
  if (hasMedia) {
    posMap.set('media', { x: 50, y: 29, ax: 'c', fw: 44, size: 1 });
  }
  texts.forEach((it, idx) => {
    const y = texts.length === 1 ? (hasMedia ? 64 : 46) : (curY + idx * step);
    posMap.set(it.key, { x: 50, y: +clamp(y, 5, 93).toFixed(1), ax: 'c', size: it.style === 'title' ? 1.05 : 1 });
  });
  if (hasBadges) {
    posMap.set('badges', { x: 50, y: 92, ax: 'c', size: 1 });
  }
  return items.map(it => {
    const p = posMap.get(it.key);
    if (!p) return { ...it, x: 50, y: 50, ax: 'c', size: it.size || 1, fw: it.fw || 44 };
    return { ...it, ...p, fw: p.fw || it.fw || 44 };
  });
}
function getDynCardLayout(book, dynData) {
  const ui = normUI();
  const fields = dynCardFieldsInfo(dynData, book);
  const byKey = new Map(fields.map(f => [f.key, f]));
  const saved = (book && book.cardLayout && typeof book.cardLayout === 'object') ? book.cardLayout : null;
  const mode = saved && saved.mode === 'free' ? 'free' : 'classic';
  const align = saved && ['left', 'center', 'right', 'justify'].includes(saved.align) ? saved.align : ui.cardAlign;
  const ratio = saved && +saved.ratio > 0.4 && +saved.ratio < 2.2 ? +saved.ratio : 0.82;
  const splits = saved && Array.isArray(saved.splits) ? saved.splits.map(sp => ({ ...sp, labels: Array.isArray(sp.labels) ? [...sp.labels] : [] })) : [];
  const items = [];
  const used = new Set();
  if (saved && Array.isArray(saved.items)) {
    for (const it of saved.items) {
      if (!it || !it.key || used.has(it.key)) continue;
      const meta = byKey.get(it.key);
      if (!meta) continue;
      used.add(it.key);
      items.push({
        ...meta,
        show: it.show !== false,
        label: String(it.label != null && it.label.trim() ? it.label : meta.defaultLabel).trim(),
        showLabel: typeof it.showLabel === 'boolean' ? it.showLabel : meta.defaultShowLabel,
        strip: typeof it.strip === 'string' ? it.strip.trim() : '',
        style: ['title', 'normal', 'band', 'code', 'media', 'badges'].includes(it.style) ? it.style : meta.defaultStyle,
        x: typeof it.x === 'number' && !isNaN(it.x) ? clamp(it.x, 1, 99) : null,
        y: typeof it.y === 'number' && !isNaN(it.y) ? clamp(it.y, 1.5, 98.5) : null,
        ax: it.ax === 'l' || it.ax === 'r' ? it.ax : 'c',
        ta: ['l', 'c', 'r', 'j'].includes(it.ta) ? it.ta : '',
        wrap: !!it.wrap,
        rowId: typeof it.rowId === 'string' ? it.rowId : '',
        rowGap: typeof it.rowGap === 'number' && !isNaN(it.rowGap) ? clamp(it.rowGap, 0, 2.5) : 0.35,
        rowOrd: typeof it.rowOrd === 'number' && !isNaN(it.rowOrd) ? it.rowOrd : 0,
        size: typeof it.size === 'number' && it.size > 0 ? clamp(it.size, 0.5, 2.2) : 1,
        fw: typeof it.fw === 'number' && it.fw > 0 ? clamp(it.fw, 18, 86) : 44
      });
    }
  } else {
    for (const ok of ui.cardOrder) {
      if (ok === 'extras') {
        for (const f of fields) {
          if ((f.key.startsWith('extra:') || f.key.startsWith('split:')) && !used.has(f.key)) {
            used.add(f.key);
            items.push({ ...f, show: true, label: f.defaultLabel, showLabel: f.defaultShowLabel, strip: '', style: f.defaultStyle, x: null, y: null, ax: 'c', ta: '', wrap: false, rowId: '', rowGap: 0.35, rowOrd: 0, size: 1, fw: 44 });
          }
        }
      } else {
        const meta = byKey.get(ok);
        if (meta && !used.has(meta.key)) {
          used.add(meta.key);
          items.push({ ...meta, show: true, label: meta.defaultLabel, showLabel: meta.defaultShowLabel, strip: '', style: meta.defaultStyle, x: null, y: null, ax: 'c', ta: '', wrap: false, rowId: '', rowGap: 0.35, rowOrd: 0, size: 1, fw: 44 });
        }
      }
    }
  }
  for (const f of fields) {
    if (!used.has(f.key)) {
      used.add(f.key);
      items.push({ ...f, show: true, label: f.defaultLabel, showLabel: f.defaultShowLabel, strip: '', style: f.defaultStyle, x: null, y: null, ax: 'c', ta: '', wrap: false, rowId: '', rowGap: 0.35, rowOrd: 0, size: 1, fw: 44 });
    }
  }
  let finalItems = items;
  if (mode === 'free' && items.some(it => it.x == null || it.y == null)) {
    const auto = autoFreePositions(items);
    finalItems = items.map((it, idx) => (it.x == null || it.y == null) ? auto[idx] : it);
  }
  if (mode === 'free' && splits.length) {
    for (const sp of splits) {
      if (sp.source !== 'nom' || sp.noAutoRow) continue;
      const parts = finalItems.filter(it => it.show && it.splitId === sp.id);
      if (parts.length < 2 || parts.some(it => it.rowId)) continue;
      const ys = parts.map(it => it.y != null ? it.y : 50);
      if (Math.max(...ys) - Math.min(...ys) > 8) continue;
      parts.sort((a, b) => (a.partIdx || 0) - (b.partIdx || 0));
      const avgY = +(ys.reduce((s, v) => s + v, 0) / ys.length).toFixed(1);
      const rid = 'r_auto_' + sp.id;
      parts.forEach((it, idx) => {
        it.rowId = rid;
        it.rowGap = 0.28;
        it.rowOrd = idx;
        it.x = 50;
        it.y = avgY;
        it.ax = 'c';
        it.ta = 'c';
      });
    }
  }
  return { mode, align, ratio, splits, items: finalItems };
}
function buildFreeRenderGroups(items) {
  const out = [];
  const rowMap = new Map();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it.show) continue;
    if (it.rowId) {
      let g = rowMap.get(it.rowId);
      if (!g) {
        g = { rowId: it.rowId, items: [] };
        rowMap.set(it.rowId, g);
        out.push(g);
      }
      g.items.push(it);
    } else {
      out.push({ rowId: '', items: [it] });
    }
  }
  for (const g of out) {
    if (g.items.length > 1) {
      g.items.sort((a, b) => (a.rowOrd || 0) - (b.rowOrd || 0));
    }
  }
  return out;
}
function dynCardLayoutSig(book, dynData, cachedLayout = null) {
  const lay = cachedLayout || getDynCardLayout(book, dynData);
  const spSig = lay.splits.map(sp => `${sp.id}:${sp.source}:${sp.sep}:${sp.maxParts || 0}:${sp.fromEnd ? 1 : 0}`).join(';');
  const itSig = lay.items.map(it => `${it.key}:${it.show ? 1 : 0}:${it.showLabel ? 1 : 0}:${it.strip || ''}:${it.style}:${it.label}:${it.x != null ? Math.round(it.x) : ''}:${it.y != null ? Math.round(it.y) : ''}:${it.ax}:${it.ta || ''}:${it.wrap ? 1 : 0}:${it.rowId || ''}:${it.rowId ? (it.rowGap != null ? it.rowGap.toFixed(2) : '0.35') + ':' + (it.rowOrd || 0) : ''}:${(it.size || 1).toFixed(2)}:${Math.round(it.fw || 44)}`).join(',');
  return `${lay.mode}|${lay.align}|${lay.ratio.toFixed(2)}|${spSig}|${itSig}`;
}
function openSplitFieldModal(b, dyn, sourceItem, onDone, opts = {}) {
  const sups = (dyn && Array.isArray(dyn.suspects)) ? dyn.suspects : [];
  const splitsById = getSplitsById(b);
  const sourceKey = sourceItem.key;
  const rawSamples = [];
  for (const s of sups) {
    const v = getDynRawFieldVal(s, sourceKey, splitsById);
    if (v) rawSamples.push(v);
    if (rawSamples.length >= 40) break;
  }
  const existingSplit = (b.cardLayout && Array.isArray(b.cardLayout.splits))
    ? b.cardLayout.splits.find(sp => sp.source === sourceKey)
    : null;
  let sep = existingSplit ? existingSplit.sep : suggestSplitSep(rawSamples);
  let maxParts = existingSplit ? (existingSplit.maxParts || 0) : (sep === ' ' && sourceKey === 'nom' ? 2 : 0);
  let fromEnd = existingSplit ? !!existingSplit.fromEnd : false;
  let labels = existingSplit && Array.isArray(existingSplit.labels) ? [...existingSplit.labels] : [];
  let shows = [];
  const primarySample = rawSamples[0] || sourceItem.sample || '';

  const sepChipsBox = h('div', { class: 'sp-seps' });
  const customInp = h('input', {
    type: 'text',
    class: 'card-lay-inp',
    placeholder: 'Séparateur personnalisé…',
    value: sep === ' ' ? '' : sep,
    oninput: e => {
      sep = e.target.value || ' ';
      refresh();
    }
  });
  const maxBox = h('div', { class: 'ce-seg' });
  const dirBox = h('div', { class: 'ce-seg' });
  const prevBox = h('div', { class: 'sp-prev' });
  const extraPrevBox = h('div', { style: 'margin-top:6px;display:flex;flex-direction:column;gap:4px' });
  const SEP_PRESETS = [[' ', 'Espace'], ['·', '·'], ['|', '|'], ['/', '/'], [' - ', ' - '], ['-', '-'], [',', ','], [':', ':'], [';', ';']];

  const getCurrentParts = () => {
    let maxFound = 0;
    const sampleParts = [];
    for (const rv of rawSamples) {
      const ps = splitStringValue(rv, sep, maxParts, fromEnd);
      if (ps.length > maxFound) maxFound = ps.length;
      ps.forEach((pv, i) => { if (!sampleParts[i] && pv) sampleParts[i] = pv; });
    }
    const count = Math.max(2, maxParts || 0, maxFound);
    return { count, sampleParts };
  };
  const refresh = () => {
    sepChipsBox.innerHTML = '';
    SEP_PRESETS.forEach(([val, lbl]) => {
      sepChipsBox.append(h('button', {
        type: 'button',
        class: sep === val ? 'on' : '',
        onclick: () => {
          sep = val;
          customInp.value = val === ' ' ? '' : val;
          if (val === ' ' && sourceKey === 'nom' && !maxParts) maxParts = 2;
          refresh();
        }
      }, lbl));
    });
    maxBox.innerHTML = '';
    [[0, 'Auto'], [2, '2 parties'], [3, '3 parties'], [4, '4 parties']].forEach(([n, lbl]) => {
      maxBox.append(h('button', {
        type: 'button',
        class: (maxParts || 0) === n ? 'on' : '',
        onclick: () => { maxParts = n; if (n === 0) fromEnd = false; refresh(); }
      }, lbl));
    });
    dirBox.innerHTML = '';
    [[false, 'Depuis le début'], [true, 'Depuis la fin']].forEach(([val, lbl]) => {
      dirBox.append(h('button', {
        type: 'button',
        class: (!!fromEnd) === val ? 'on' : '',
        onclick: () => {
          fromEnd = val;
          if (fromEnd && !maxParts) maxParts = 2;
          refresh();
        }
      }, lbl));
    });
    prevBox.innerHTML = '';
    extraPrevBox.innerHTML = '';
    const { count, sampleParts } = getCurrentParts();
    const firstParts = splitStringValue(primarySample, sep, maxParts, fromEnd);
    if (firstParts.length < 2) {
      prevBox.append(h('div', { style: 'font-size:12.5px;color:#ffb3b6' }, 'Ce séparateur ne découpe pas l’exemple. Choisissez-en un autre ci-dessus.'));
      return;
    }
    for (let i = 0; i < count; i++) {
      const pv = firstParts[i] || sampleParts[i] || '';
      const defLbl = labels[i] && labels[i].trim() ? labels[i] : guessPartLabel(sourceKey, pv, i, count);
      labels[i] = defLbl;
      if (shows[i] === undefined) shows[i] = true;
      const chk = h('input', {
        type: 'checkbox',
        checked: shows[i] !== false,
        title: 'Afficher sur la carte',
        style: 'width:18px;height:18px;flex:none;accent-color:var(--accent);margin:0',
        onchange: e => { shows[i] = e.target.checked; partRow.classList.toggle('is-off', !shows[i]); }
      });
      const inp = h('input', {
        type: 'text',
        class: 'card-lay-inp',
        value: defLbl,
        placeholder: `Nom de la partie ${i + 1}`,
        oninput: e => { labels[i] = e.target.value; }
      });
      const partRow = h('div', { class: 'sp-part' + (shows[i] === false ? ' is-off' : '') },
        chk,
        h('span', { class: 'sp-val', title: pv }, pv || '—'),
        inp);
      prevBox.append(partRow);
    }
    // Montrer jusqu'à 2 autres exemples (en priorité ceux avec 3+ morceaux, ex. « Los Angeles États-Unis »)
    const multiSamples = rawSamples.filter(v => v !== primarySample && splitStringValue(v, sep, 0).length >= 3);
    const otherSamples = (multiSamples.length ? multiSamples : rawSamples.filter(v => v !== primarySample)).slice(0, 2);
    if (otherSamples.length) {
      extraPrevBox.append(h('div', { style: 'font-size:11.5px;color:var(--mut);margin-top:2px' }, 'Autres exemples :'));
      for (const sv of otherSamples) {
        const spv = splitStringValue(sv, sep, maxParts, fromEnd);
        extraPrevBox.append(h('div', { style: 'font-size:12px;color:#dfe3ee;background:rgba(255,255,255,.05);padding:4px 8px;border-radius:6px;line-height:1.35;overflow-wrap:anywhere' },
          `${sv}  →  ${spv.join('  |  ')}`));
      }
    }
  };
  refresh();
  let keepSameLine = sourceKey === 'nom';
  const sameLineChk = h('input', {
    type: 'checkbox',
    checked: keepSameLine,
    style: 'width:18px;height:18px;accent-color:var(--accent);margin:0;flex:none',
    onchange: e => { keepSameLine = e.target.checked; }
  });
  const body = h('div', {},
    h('div', { class: 'hint' }, 'Séparez cette information en plusieurs éléments distincts sur toutes les cartes. Décochez un morceau (ex. « Vestiaire ») si vous ne voulez pas l’afficher.'),
    h('div', { class: 'sp-raw' }, primarySample || '—'),
    h('div', { class: 'sec', style: 'margin-bottom:10px' },
      h('h3', {}, 'Séparateur'),
      sepChipsBox,
      customInp),
    h('div', { class: 'sec', style: 'margin-bottom:10px' },
      h('h3', {}, 'Nombre de parties'),
      maxBox),
    h('div', { class: 'sec', style: 'margin-bottom:10px' },
      h('h3', {}, 'Sens de découpe'),
      dirBox,
      h('div', { style: 'font-size:11.5px;color:var(--mut);margin-top:4px;line-height:1.35' },
        '« Depuis la fin » garde le dernier mot séparé (ex. « Los Angeles États-Unis » → « Los Angeles » | « États-Unis »).')),
    h('div', { class: 'sec', style: 'margin-bottom:10px' },
      h('h3', {}, 'Aperçu, affichage & appellations'),
      prevBox,
      extraPrevBox),
    h('label', { class: 'line', style: 'gap:8px;padding:6px 4px;cursor:pointer;font-size:13px;color:var(--ink)' },
      sameLineChk,
      h('span', {}, 'Garder les parties collées sur la même ligne (ex. Prénom + Nom)')));
  openModal('Séparer une information', body, [
    { label: 'Annuler', value: 0 },
    { label: 'Appliquer à toutes les cartes', cls: 'pri', value: 1, fn: () => {
      const check = splitStringValue(primarySample, sep, maxParts, fromEnd);
      if (check.length < 2) { toast('Séparateur invalide pour ce champ'); return false; }
      const { count, sampleParts } = getCurrentParts();
      const lay = getDynCardLayout(b, dyn);
      const oldIdx = lay.items.findIndex(it => it.key === sourceKey);
      const oldItem = oldIdx >= 0 ? lay.items[oldIdx] : null;
      const cleanLabels = [];
      for (let i = 0; i < count; i++) {
        cleanLabels.push((labels[i] && labels[i].trim()) || guessPartLabel(sourceKey, sampleParts[i] || '', i, count));
      }
      const spId = existingSplit ? existingSplit.id : uid();
      const newRule = { id: spId, source: sourceKey, sep, maxParts: maxParts || 0, fromEnd: !!fromEnd, labels: cleanLabels };
      const nextSplits = lay.splits.filter(x => x.source !== sourceKey);
      nextSplits.push(newRule);

      const visCount = shows.filter((v, idx) => idx < count && v !== false).length;
      const newRowId = (keepSameLine && visCount >= 2) ? ('r_' + uid()) : '';
      const newPartItems = cleanLabels.map((lbl, i) => ({
        key: `split:${spId}:${i}`,
        show: shows[i] !== false,
        label: lbl,
        showLabel: false,
        strip: '',
        style: oldItem ? (oldItem.style || defaultStyleForKey(sourceKey)) : defaultStyleForKey(sourceKey),
        x: oldItem && oldItem.x != null ? (newRowId ? oldItem.x : clamp(oldItem.x + (i - (count - 1) / 2) * 10, 6, 94)) : null,
        y: oldItem && oldItem.y != null ? (newRowId ? oldItem.y : clamp(oldItem.y + (i * 8), 8, 92)) : null,
        ax: oldItem ? oldItem.ax : 'c',
        ta: oldItem ? (oldItem.ta || '') : '',
        wrap: oldItem ? !!oldItem.wrap : false,
        rowId: newRowId,
        rowGap: 0.35,
        rowOrd: i,
        size: oldItem ? (oldItem.size || 1) : 1,
        fw: 44
      }));
      const nextItems = [];
      let inserted = false;
      for (const it of lay.items) {
        if (it.key === sourceKey || (existingSplit && it.splitId === existingSplit.id)) {
          if (!inserted) { nextItems.push(...newPartItems); inserted = true; }
        } else {
          nextItems.push({ key: it.key, show: it.show, label: it.label, showLabel: it.showLabel, strip: it.strip || '', style: it.style, x: it.x, y: it.y, ax: it.ax, ta: it.ta || '', wrap: !!it.wrap, rowId: it.rowId || '', rowGap: it.rowGap != null ? it.rowGap : 0.35, rowOrd: it.rowOrd || 0, size: it.size, fw: it.fw });
        }
      }
      if (!inserted) nextItems.push(...newPartItems);
      b.cardLayout = { mode: lay.mode, align: lay.align, ratio: lay.ratio, splits: nextSplits, items: nextItems };
      if (!opts.deferRebuild) {
        changed();
        saveSettings();
        V.rebuildDynDom && V.rebuildDynDom(true);
      }
      const focusPart = newPartItems.find(x => x.show) || newPartItems[0];
      onDone && onDone(focusPart.key);
    } }
  ]);
}
const initialsOf = n => String(n || '?').trim().split(/[\s-]+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
function mkBadgeEl(bg, dyn) {
  const u = dynAssetUrl(dyn, bg);
  if (u) return h('img', { class: 'dbadge', src: u, alt: '', loading: 'lazy' });
  const bn = baseName(bg), active = /_1\.[a-z]+$/i.test(bn), idxM = bn.match(/(\d+)/);
  const kind = idxM ? parseInt(idxM[1], 10) % 4 : 0;
  const glyph = [
    '<circle cx="10" cy="9" r="3"/><path d="M10 12v5M10 15h2.5"/>',
    '<rect x="6" y="8.5" width="8" height="6.5" rx="1"/><path d="M10 8.5V15M6 11h8M8 8.5c0-1.5 2-1.5 2 0s2-1.5 2 0"/>',
    '<rect x="5.5" y="7.5" width="9" height="6" rx="1"/><path d="M5.5 8l4.5 3.5L14.5 8"/>',
    '<path d="M10 6.5c2 0 3.5 1.8 3.5 4 0 2-1.5 3.5-3.5 3.5s-3.5-1.5-3.5-3.5c0-2.2 1.5-4 3.5-4z"/><path d="M7.5 7L6 4.5M12.5 7L14 4.5"/>'
  ][kind];
  return h('span', { class: 'dbadge-fb' + (active ? ' on' : ''), html: `<svg viewBox="0 0 20 20">${glyph}</svg>` });
}
function openCardLayoutModal() {
  const b = S.cur, dyn = S.dyn;
  if (!b || b.kind !== 'dynamic' || !dyn) return;
  const sups = dyn.suspects || [];
  const hasImgsMeta = !!(dyn.meta && dyn.meta.avec_images);
  const samplePool = sups.length > 120 ? sups.slice(0, 120) : sups;
  const sampleSuspect = samplePool.length
    ? samplePool.reduce((best, cur) => {
      const score = x => (x.img ? 3 : 0) + (x.atelier ? 1 : 0) + (x.poste ? 1 : 0) + (x.anciennete != null ? 1 : 0) + (x.code ? 1 : 0) + ((x.badges || []).length ? 1 : 0);
      return score(cur) > score(best) ? cur : best;
    }, samplePool[0])
    : { nom: 'Héloïse BLONDEL', atelier: 'Cocktail Salle B', poste: 'Nîmes · Plus-une', anciennete: 4, code: 'A12' };
  const sampleId = String(sampleSuspect.id || 'p1');
  const sampleImgUrl = dynAssetUrl(dyn, sampleSuspect.img);
  const sampleBadgeList = [...(sampleSuspect.badges || []), ...((sampleSuspect.badgeGroups || []).flat())].filter(Boolean);

  let selKey = null;
  let dirty = false;
  let saveTimer = null;
  let lastAlign = normUI().cardAlign;
  const body = h('div', {});
  const modeBar = h('div', { class: 'ce-modebar' });
  const contentBox = h('div', {});

  const scheduleSave = () => {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      changed(true);
    }, 500);
  };
  const persistLayout = (lay, immediateSave = false) => {
    b.cardLayout = {
      mode: lay.mode,
      align: lay.align,
      ratio: lay.ratio,
      splits: (lay.splits || []).map(sp => ({ ...sp, labels: [...(sp.labels || [])] })),
      items: lay.items.map(it => ({
        key: it.key,
        show: !!it.show,
        label: it.label,
        showLabel: !!it.showLabel,
        strip: typeof it.strip === 'string' ? it.strip.trim() : '',
        style: it.style,
        x: it.x != null ? +it.x.toFixed(1) : null,
        y: it.y != null ? +it.y.toFixed(1) : null,
        ax: it.ax || 'c',
        ta: ['l', 'c', 'r', 'j'].includes(it.ta) ? it.ta : '',
        wrap: !!it.wrap,
        rowId: it.rowId || '',
        rowGap: typeof it.rowGap === 'number' && !isNaN(it.rowGap) ? +it.rowGap.toFixed(2) : 0.35,
        rowOrd: typeof it.rowOrd === 'number' ? it.rowOrd : 0,
        size: +(it.size || 1).toFixed(2),
        fw: Math.round(it.fw || 44)
      }))
    };
    if (lay.align !== lastAlign) {
      lastAlign = lay.align;
      normUI().cardAlign = lay.align;
      saveSettings();
    }
    if (immediateSave) {
      clearTimeout(saveTimer);
      saveTimer = null;
      dirty = true;
      changed(true);
    } else {
      scheduleSave();
    }
  };
  const unsplitField = (lay, splitId) => {
    const rule = lay.splits.find(sp => sp.id === splitId);
    if (!rule) return;
    const dropIds = new Set([splitId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const sp of lay.splits) {
        if (dropIds.has(sp.id)) continue;
        if (sp.source && sp.source.startsWith('split:') && dropIds.has(sp.source.split(':')[1])) {
          dropIds.add(sp.id);
          grew = true;
        }
      }
    }
    const firstPart = lay.items.find(it => dropIds.has(it.splitId));
    const nextSplits = lay.splits.filter(sp => !dropIds.has(sp.id));
    const nextItems = [];
    let inserted = false;
    for (const it of lay.items) {
      if (dropIds.has(it.splitId)) {
        if (!inserted) {
          nextItems.push({
            key: rule.source,
            show: true,
            label: CARD_FIELD_LABELS[rule.source] || (rule.source.startsWith('extra:') ? rule.source.slice(6) : (rule.source.startsWith('split:') ? 'Partie' : rule.source)),
            showLabel: false,
            strip: '',
            style: defaultStyleForKey(rule.source),
            x: firstPart ? firstPart.x : null,
            y: firstPart ? firstPart.y : null,
            ax: firstPart ? firstPart.ax : 'c',
            size: 1,
            fw: 44
          });
          inserted = true;
        }
      } else {
        nextItems.push(it);
      }
    }
    lay.splits = nextSplits;
    lay.items = nextItems;
    selKey = rule.source;
    persistLayout(lay, true);
    drawAll();
  };
  const canSplitItem = it => it && it.key !== 'media' && it.key !== 'badges';

  const drawFreeEditor = lay => {
    if (!selKey || !lay.items.some(it => it.key === selKey)) {
      const firstVis = lay.items.find(it => it.show && it.key !== 'media') || lay.items[0];
      selKey = firstVis ? firstVis.key : null;
    }
    const cardEl = h('div', { class: 'dcard is-free ce-card' });
    cardEl.style.setProperty('--free-ar', String(lay.ratio));
    const guideV = h('div', { class: 'ce-guide-v' });
    const guideH = h('div', { class: 'ce-guide-h' });
    cardEl.append(h('span', { class: 'dpin', 'aria-hidden': 'true' }), h('div', { class: 'ce-grid' }), guideV, guideH);

    const inspBox = h('div', { class: 'ce-insp' });
    const chipsBox = h('div', { class: 'ce-chips' });
    const elByKey = new Map();
    const chipByKey = new Map();

    const selectEl = key => {
      if (selKey === key) return;
      const prevEl = elByKey.get(selKey);
      const nextEl = elByKey.get(key);
      if (prevEl) {
        prevEl.classList.remove('is-sel');
        if (prevEl.parentElement && prevEl.parentElement.classList.contains('df-row')) prevEl.parentElement.classList.remove('is-row-sel');
      }
      if (nextEl) {
        nextEl.classList.add('is-sel');
        if (nextEl.parentElement && nextEl.parentElement.classList.contains('df-row')) nextEl.parentElement.classList.add('is-row-sel');
      }
      const prevChip = chipByKey.get(selKey);
      const nextChip = chipByKey.get(key);
      if (prevChip) prevChip.classList.remove('on');
      if (nextChip) nextChip.classList.add('on');
      selKey = key;
      drawInspector();
    };

    const childByKey = new Map();
    const attachDrag = (dragEl, groupItems) => {
      dragEl.addEventListener('pointerdown', e => {
        if (e.target && e.target.closest && e.target.closest('[data-fkey]') && groupItems.length > 1) {
          selectEl(e.target.closest('[data-fkey]').dataset.fkey);
        } else {
          selectEl(groupItems[0].key);
        }
        e.preventDefault();
        e.stopPropagation();
        try { dragEl.setPointerCapture(e.pointerId); } catch (_) { }
        const cr = cardEl.getBoundingClientRect();
        const invW = 100 / Math.max(1, cr.width);
        const invH = 100 / Math.max(1, cr.height);
        const startX = e.clientX, startY = e.clientY;
        const lead = groupItems[0];
        const x0 = lead.x != null ? lead.x : 50, y0 = lead.y != null ? lead.y : 50;
        const groupSet = new Set(groupItems.map(g => g.key));
        const snapXs = [5, 6, 50, 94, 95];
        const snapYs = [5, 10, 50, 90, 95];
        for (const o of lay.items) {
          if (o.show && !groupSet.has(o.key)) {
            if (o.x != null) snapXs.push(o.x);
            if (o.y != null) snapYs.push(o.y);
          }
        }
        let moved = false, rafId = 0, pendX = x0, pendY = y0, pendSgx = null, pendSgy = null;
        let lastSgx = undefined, lastSgy = undefined;
        const flush = () => {
          rafId = 0;
          dragEl.style.left = pendX + '%';
          dragEl.style.top = pendY + '%';
          if (lead.wrap) dragEl.style.setProperty('--fx', String(pendX));
          if (pendSgx !== lastSgx) {
            lastSgx = pendSgx;
            if (pendSgx != null) { guideV.style.display = 'block'; guideV.style.left = pendSgx + '%'; }
            else guideV.style.display = 'none';
          }
          if (pendSgy !== lastSgy) {
            lastSgy = pendSgy;
            if (pendSgy != null) { guideH.style.display = 'block'; guideH.style.top = pendSgy + '%'; }
            else guideH.style.display = 'none';
          }
        };
        const onMove = ev => {
          const rx = ev.clientX - startX, ry = ev.clientY - startY;
          if (!moved) {
            if (Math.abs(rx) < 2 && Math.abs(ry) < 2) return;
            moved = true;
            cardEl.classList.add('is-dragging');
            dragEl.classList.add('is-moving');
          }
          let nx = clamp(x0 + rx * invW, 1.5, 98.5);
          let ny = clamp(y0 + ry * invH, 1.5, 98.5);
          let sgx = null, sgy = null;
          for (let i = 0; i < snapXs.length; i++) { const sx = snapXs[i]; if (Math.abs(nx - sx) < 2.6) { nx = sx; sgx = sx; break; } }
          for (let i = 0; i < snapYs.length; i++) { const sy = snapYs[i]; if (Math.abs(ny - sy) < 2.6) { ny = sy; sgy = sy; break; } }
          pendX = +nx.toFixed(1);
          pendY = +ny.toFixed(1);
          pendSgx = sgx;
          pendSgy = sgy;
          if (!rafId) rafId = requestAnimationFrame(flush);
        };
        const onUp = () => {
          dragEl.removeEventListener('pointermove', onMove);
          dragEl.removeEventListener('pointerup', onUp);
          dragEl.removeEventListener('pointercancel', onUp);
          if (rafId) { cancelAnimationFrame(rafId); flush(); }
          guideV.style.display = 'none';
          guideH.style.display = 'none';
          cardEl.classList.remove('is-dragging');
          dragEl.classList.remove('is-moving');
          if (moved && (pendX !== x0 || pendY !== y0)) {
            for (const gm of groupItems) { gm.x = pendX; gm.y = pendY; }
            dragEl.style.setProperty('--fx', String(pendX));
            persistLayout(lay);
          }
        };
        dragEl.addEventListener('pointermove', onMove);
        dragEl.addEventListener('pointerup', onUp);
        dragEl.addEventListener('pointercancel', onUp);
      });
    };

    const renderGroups = buildFreeRenderGroups(lay.items);
    renderGroups.forEach(g => {
      const lead = g.items[0];
      const px = lead.x != null ? lead.x : 50;
      const py = lead.y != null ? lead.y : 50;
      if (g.items.length > 1) {
        const hasSel = g.items.some(it => it.key === selKey);
        const axCls = 'ax-' + (lead.ax || 'c');
        const rowEl = h('div', { class: `df-item df-row ce-el ${axCls}${hasSel ? ' is-row-sel' : ''}`, 'data-row': g.rowId });
        rowEl.style.setProperty('--rg', String(lead.rowGap != null ? lead.rowGap : 0.35));
        rowEl.style.setProperty('--fx', String(px));
        rowEl.style.left = px + '%';
        rowEl.style.top = py + '%';
        for (const item of g.items) {
          let chNode;
          if (item.key === 'badges') {
            chNode = h('span', { class: `df-ritem df-rbadges ce-rel${item.key === selKey ? ' is-sel' : ''}`, 'data-fkey': item.key },
              (sampleBadgeList.length ? sampleBadgeList : ['★']).map(bg => typeof bg === 'string' && bg !== '★' ? mkBadgeEl(bg, dyn) : h('span', { class: 'dbadge-fb on' }, '★')));
            chNode.style.setProperty('--fs', String(item.size || 1));
          } else {
            const val = getCardFieldValue(sampleSuspect, item, sampleId) || item.sample || item.label;
            const txt = item.showLabel ? `${item.label} : ${val}` : val;
            const stCls = item.style === 'title' ? 'st-title' : item.style === 'band' ? 'st-band' : item.style === 'code' ? 'st-code' : 'st-normal';
            chNode = h('span', { class: `df-ritem ${stCls} ce-rel${item.key === selKey ? ' is-sel' : ''}`, 'data-fkey': item.key }, txt);
            chNode.style.setProperty('--fs', String(item.size || 1));
          }
          childByKey.set(item.key, chNode);
          elByKey.set(item.key, chNode);
          rowEl.append(chNode);
        }
        attachDrag(rowEl, g.items);
        cardEl.append(rowEl);
        return;
      }
      const item = lead;
      let node = null;
      const taCls = item.ta ? ' ta-' + item.ta : '';
      const wrapCls = item.wrap ? ' is-wrap' : '';
      const clsBase = `df-item ce-el ax-${item.ax || 'c'}${taCls}${wrapCls}${item.key === selKey ? ' is-sel' : ''}`;
      if (item.key === 'media') {
        node = h('div', { class: `df-item ce-el ax-${item.ax || 'c'}${item.key === selKey ? ' is-sel' : ''} df-media`, 'data-fkey': item.key },
          sampleImgUrl ? h('img', { class: 'dphoto', src: sampleImgUrl, alt: '', draggable: 'false' })
            : h('div', { class: 'dnoimg' }, h('span', {}, initialsOf(sampleSuspect.nom))));
        node.style.setProperty('--fw', String(item.fw || 44));
      } else if (item.key === 'badges') {
        node = h('div', { class: `df-item ce-el ax-${item.ax || 'c'}${item.key === selKey ? ' is-sel' : ''} df-badges`, 'data-fkey': item.key },
          (sampleBadgeList.length ? sampleBadgeList : ['★']).map(bg => typeof bg === 'string' && bg !== '★' ? mkBadgeEl(bg, dyn) : h('span', { class: 'dbadge-fb on' }, '★')));
        node.style.setProperty('--fs', String(item.size || 1));
      } else {
        const val = getCardFieldValue(sampleSuspect, item, sampleId) || item.sample || item.label;
        const txt = item.showLabel ? `${item.label} : ${val}` : val;
        const stCls = item.style === 'title' ? 'st-title' : item.style === 'band' ? 'st-band' : item.style === 'code' ? 'st-code' : 'st-normal';
        node = h('div', { class: clsBase + ' ' + stCls, 'data-fkey': item.key }, txt);
        node.style.setProperty('--fs', String(item.size || 1));
      }
      node.style.setProperty('--fx', String(px));
      node.style.left = px + '%';
      node.style.top = py + '%';
      attachDrag(node, [item]);
      elByKey.set(item.key, node);
      cardEl.append(node);
    });

    const ratioRow = h('div', { class: 'ce-ratio-row' },
      h('span', {}, 'Format :'),
      [[0.72, 'Portrait'], [0.88, 'Fiche'], [1.0, 'Carré'], [1.32, 'Large']].map(([r, lbl]) =>
        h('button', {
          type: 'button',
          class: Math.abs(lay.ratio - r) < 0.08 ? 'on' : '',
          onclick: () => {
            lay.ratio = r;
            cardEl.style.setProperty('--free-ar', String(r));
            ratioRow.querySelectorAll('button').forEach((bt, i) => bt.classList.toggle('on', Math.abs([0.72, 0.88, 1.0, 1.32][i] - r) < 0.08));
            persistLayout(lay);
          }
        }, lbl)));

    const drawInspector = () => {
      inspBox.innerHTML = '';
      const item = lay.items.find(it => it.key === selKey);
      if (!item) return;
      const node = elByKey.get(item.key);
      const isText = item.key !== 'media' && item.key !== 'badges';
      const lblInp = h('input', {
        type: 'text',
        class: 'card-lay-inp',
        value: item.label,
        placeholder: item.defaultLabel,
        oninput: e => {
          item.label = e.target.value.trim() || item.defaultLabel;
          if (item.splitId) {
            const sp = lay.splits.find(x => x.id === item.splitId);
            if (sp) { sp.labels = sp.labels || []; sp.labels[item.partIdx] = item.label; }
          }
          if (node && isText && item.showLabel) {
            const v = getCardFieldValue(sampleSuspect, item, sampleId) || item.sample || item.label;
            node.textContent = `${item.label} : ${v}`;
          }
          const ch = chipByKey.get(item.key);
          if (ch) ch.textContent = item.label;
          persistLayout(lay);
        }
      });
      const pfxBtn = isText ? h('button', {
        type: 'button',
        class: 'card-lay-pfx' + (item.showLabel ? ' on' : ''),
        onclick: () => {
          item.showLabel = !item.showLabel;
          pfxBtn.classList.toggle('on', item.showLabel);
          pfxBtn.textContent = item.showLabel ? 'Préfixe ✓' : 'Préfixe';
          if (node) {
            const v = getCardFieldValue(sampleSuspect, item, sampleId) || item.sample || item.label;
            node.textContent = item.showLabel ? `${item.label} : ${v}` : v;
          }
          persistLayout(lay);
        }
      }, item.showLabel ? 'Préfixe ✓' : 'Préfixe') : null;

      const sizeValEl = h('span', { style: 'font-size:11.5px;color:#fff;min-width:34px;text-align:right;font-weight:700' },
        item.key === 'media' ? `${Math.round(item.fw || 44)}%` : `${Math.round((item.size || 1) * 100)}%`);
      const sizeRange = item.key === 'media'
        ? h('input', {
          type: 'range', min: '20', max: '82', step: '2', value: String(Math.round(item.fw || 44)),
          oninput: e => {
            item.fw = parseFloat(e.target.value);
            sizeValEl.textContent = `${Math.round(item.fw)}%`;
            if (node) node.style.setProperty('--fw', String(item.fw));
          },
          onchange: () => persistLayout(lay)
        })
        : h('input', {
          type: 'range', min: '0.55', max: '1.9', step: '0.05', value: String(item.size || 1),
          oninput: e => {
            item.size = parseFloat(e.target.value);
            sizeValEl.textContent = `${Math.round(item.size * 100)}%`;
            if (node) node.style.setProperty('--fs', String(item.size));
          },
          onchange: () => persistLayout(lay)
        });

      const rowMembers = item.rowId ? lay.items.filter(it => it.show && it.rowId === item.rowId).sort((a, b) => (a.rowOrd || 0) - (b.rowOrd || 0)) : [];
      const inRow = rowMembers.length > 1;
      const rowWrapEl = inRow ? cardEl.querySelector(`[data-row="${item.rowId}"]`) : null;
      const alignTargetEl = inRow ? rowWrapEl : node;

      const effAlign = (inRow ? rowMembers[0].ta || rowMembers[0].ax : (item.ta || item.ax)) || 'c';
      const alignSeg = h('div', { class: 'ce-seg' }, (isText && !inRow ? [['l', 'Gauche'], ['c', 'Centré'], ['r', 'Droite'], ['j', 'Justifié']] : [['l', 'Gauche'], ['c', 'Centré'], ['r', 'Droite']]).map(([ak, albl]) =>
        h('button', {
          type: 'button',
          class: effAlign === ak ? 'on' : '',
          title: albl,
          html: ALIGN_ICONS[ak],
          onclick: () => {
            const targets = inRow ? rowMembers : [item];
            const anchorAx = ak === 'j' ? 'c' : ak;
            if (inRow) {
              const nx = anchorAx === 'l' ? 5 : anchorAx === 'r' ? 95 : 50;
              for (const t of targets) {
                t.ta = ak;
                t.ax = anchorAx;
                t.x = nx;
              }
              if (alignTargetEl) {
                alignTargetEl.classList.remove('ax-l', 'ax-c', 'ax-r', 'ta-l', 'ta-c', 'ta-r', 'ta-j');
                alignTargetEl.classList.add('ax-' + anchorAx, 'ta-' + ak);
                alignTargetEl.style.left = nx + '%';
                alignTargetEl.style.setProperty('--fx', String(nx));
              }
            } else {
              const curX = item.x != null ? item.x : 50;
              const oldAx = item.ax || 'c';
              let nx = curX;
              if (alignTargetEl && cardEl.clientWidth > 0 && !item.wrap && oldAx !== anchorAx) {
                const wPct = (alignTargetEl.offsetWidth / cardEl.clientWidth) * 100;
                const leftPct = oldAx === 'l' ? curX : oldAx === 'r' ? curX - wPct : curX - wPct / 2;
                nx = anchorAx === 'l' ? leftPct : anchorAx === 'r' ? leftPct + wPct : leftPct + wPct / 2;
                nx = +clamp(nx, 3, 97).toFixed(1);
              }
              item.ta = ak;
              item.ax = anchorAx;
              item.x = nx;
              if (alignTargetEl) {
                alignTargetEl.classList.remove('ax-l', 'ax-c', 'ax-r', 'ta-l', 'ta-c', 'ta-r', 'ta-j');
                alignTargetEl.classList.add('ax-' + anchorAx, 'ta-' + ak);
                alignTargetEl.style.left = nx + '%';
                alignTargetEl.style.setProperty('--fx', String(nx));
              }
            }
            const opts = isText && !inRow ? ['l', 'c', 'r', 'j'] : ['l', 'c', 'r'];
            alignSeg.querySelectorAll('button').forEach((bt, i) => bt.classList.toggle('on', opts[i] === ak));
            persistLayout(lay);
          }
        })));
      const wrapBtn = (isText && !inRow) ? h('button', {
        type: 'button',
        class: 'card-lay-pfx' + (item.wrap ? ' on' : ''),
        title: 'Permettre au texte de passer sur plusieurs lignes',
        onclick: () => {
          item.wrap = !item.wrap;
          wrapBtn.classList.toggle('on', item.wrap);
          wrapBtn.textContent = item.wrap ? 'Multi-lignes ✓' : 'Multi-lignes';
          if (node) {
            node.classList.toggle('is-wrap', item.wrap);
            node.style.setProperty('--fx', String(item.x != null ? item.x : 50));
          }
          persistLayout(lay);
        }
      }, item.wrap ? 'Multi-lignes ✓' : 'Multi-lignes') : null;
      const alignRow = h('div', { class: 'ce-insp-row' }, h('small', {}, 'Aligner'), alignSeg, wrapBtn);

      let lineRow = null;
      if (item.key !== 'media') {
        if (inRow) {
          const gapVal = h('span', { style: 'font-size:11px;color:#fff;min-width:34px;text-align:right;font-weight:700' }, `${Math.round((rowMembers[0].rowGap != null ? rowMembers[0].rowGap : 0.35) * 100)}%`);
          const gapRange = h('input', {
            type: 'range', min: '0', max: '1.8', step: '0.05', value: String(rowMembers[0].rowGap != null ? rowMembers[0].rowGap : 0.35),
            oninput: e => {
              const g = parseFloat(e.target.value);
              rowMembers.forEach(m => { m.rowGap = g; });
              gapVal.textContent = `${Math.round(g * 100)}%`;
              if (rowWrapEl) rowWrapEl.style.setProperty('--rg', String(g));
            },
            onchange: () => persistLayout(lay)
          });
          lineRow = h('div', { class: 'ce-row-box' },
            h('div', { class: 'ce-insp-row' },
              h('small', {}, 'Ligne'),
              h('div', { class: 'ce-row-parts' }, rowMembers.map(m =>
                h('button', {
                  type: 'button',
                  class: 'ce-chip sm' + (m.key === selKey ? ' on' : ''),
                  onclick: () => selectEl(m.key)
                }, m.label))),
              h('button', {
                type: 'button',
                class: 'ce-mini-btn',
                title: 'Inverser l’ordre sur la ligne',
                onclick: () => {
                  rowMembers.reverse().forEach((m, i) => { m.rowOrd = i; });
                  persistLayout(lay);
                  drawAll();
                }
              }, '⇄'),
              h('button', {
                type: 'button',
                class: 'ce-mini-btn',
                title: 'Détacher cet élément de la ligne',
                onclick: () => {
                  const oldY = item.y != null ? item.y : 50;
                  item.rowId = '';
                  item.rowOrd = 0;
                  item.y = +clamp(oldY + 8, 6, 94).toFixed(1);
                  const rem = rowMembers.filter(m => m.key !== item.key);
                  if (rem.length === 1) { rem[0].rowId = ''; rem[0].rowOrd = 0; }
                  for (const m of rowMembers) {
                    if (m.splitId) {
                      const sp = lay.splits.find(s => s.id === m.splitId);
                      if (sp) sp.noAutoRow = true;
                    }
                  }
                  persistLayout(lay);
                  drawAll();
                }
              }, '✕')),
            h('div', { class: 'ce-insp-row' }, h('small', {}, 'Espace'), gapRange, gapVal));
        } else {
          const candidates = lay.items.filter(o => o.show && o.key !== item.key && o.key !== 'media');
          if (candidates.length) {
            const selJoin = h('select', {
              class: 'card-lay-inp',
              style: 'font-size:12px;padding:4px 6px',
              onchange: e => {
                const targetKey = e.target.value;
                if (!targetKey) return;
                const other = lay.items.find(o => o.key === targetKey);
                if (!other) return;
                const rid = other.rowId || ('r_' + uid());
                const existing = lay.items.filter(o => o.show && o.rowId === rid);
                if (existing.length) {
                  item.rowId = rid;
                  item.rowGap = existing[0].rowGap != null ? existing[0].rowGap : 0.35;
                  item.rowOrd = existing.length;
                  item.x = existing[0].x;
                  item.y = existing[0].y;
                  item.ax = existing[0].ax;
                } else {
                  const avgY = +clamp(((item.y != null ? item.y : 50) + (other.y != null ? other.y : 50)) / 2, 6, 94).toFixed(1);
                  item.rowId = rid; other.rowId = rid;
                  item.rowGap = 0.35; other.rowGap = 0.35;
                  item.rowOrd = 0; other.rowOrd = 1;
                  item.x = 50; other.x = 50;
                  item.y = avgY; other.y = avgY;
                  item.ax = 'c'; other.ax = 'c';
                }
                persistLayout(lay);
                drawAll();
              }
            },
              h('option', { value: '' }, 'Coller sur la même ligne que…'),
              candidates.map(c => h('option', { value: c.key }, c.label)));
            lineRow = h('div', { class: 'ce-insp-row' }, h('small', {}, 'Ligne'), selJoin);
          }
        }
      }

      const styleSeg = isText ? h('div', { class: 'ce-seg' }, [['title', 'Titre'], ['normal', 'Texte'], ['band', 'Bandeau'], ['code', 'Code']].map(([sk, slbl]) =>
        h('button', {
          type: 'button',
          class: item.style === sk ? 'on' : '',
          onclick: () => {
            item.style = sk;
            if (node) { node.classList.remove('st-title', 'st-normal', 'st-band', 'st-code'); node.classList.add('st-' + sk); }
            styleSeg.querySelectorAll('button').forEach((bt, i) => bt.classList.toggle('on', ['title', 'normal', 'band', 'code'][i] === sk));
            persistLayout(lay);
          }
        }, slbl))) : null;
      const styleRow = styleSeg ? h('div', { class: 'ce-insp-row' }, h('small', {}, 'Style'), styleSeg) : null;

      const stripRow = isText ? h('div', { class: 'ce-insp-row' },
        h('small', {}, 'Retirer'),
        h('input', {
          type: 'text',
          class: 'card-lay-inp',
          value: item.strip || '',
          placeholder: 'Ex. Vestiaire (plusieurs avec |)',
          oninput: e => {
            item.strip = e.target.value;
            if (node) {
              const v = getCardFieldValue(sampleSuspect, item, sampleId) || item.sample || '';
              node.textContent = item.showLabel ? `${item.label} : ${v}` : v;
            }
            persistLayout(lay);
          }
        })) : null;

      inspBox.append(
        h('div', { class: 'ce-insp-hd' }, lblInp, pfxBtn),
        lineRow,
        h('div', { class: 'ce-insp-row' }, h('small', {}, 'Taille'), sizeRange, sizeValEl),
        alignRow,
        styleRow,
        stripRow,
        h('div', { class: 'ce-acts' },
          canSplitItem(item) ? h('button', {
            type: 'button',
            class: 'btn sm',
            style: 'border:1px solid rgba(245,197,66,.5);color:#f6d978;background:#262113',
            onclick: () => openSplitFieldModal(b, dyn, item, firstKey => { selKey = firstKey; dirty = true; scheduleSave(); drawAll(); }, { deferRebuild: true })
          }, '✂ Séparer ce champ') : null,
          item.splitId ? h('button', {
            type: 'button',
            class: 'btn sm',
            onclick: () => unsplitField(lay, item.splitId)
          }, '↩ Regrouper') : null,
          h('button', {
            type: 'button',
            class: 'btn sm' + (item.show ? '' : ' ok'),
            onclick: () => {
              item.show = !item.show;
              persistLayout(lay);
              drawAll();
            }
          }, item.show ? 'Masquer' : 'Réafficher')));
    };

    const drawChips = () => {
      chipsBox.innerHTML = '';
      chipByKey.clear();
      lay.items.forEach(it => {
        const ch = h('button', {
          type: 'button',
          class: 'ce-chip' + (it.key === selKey ? ' on' : '') + (it.show ? '' : ' is-off'),
          onclick: () => {
            if (!it.show) { selKey = it.key; it.show = true; persistLayout(lay); drawAll(); return; }
            selectEl(it.key);
          }
        }, it.label);
        chipByKey.set(it.key, ch);
        chipsBox.append(ch);
      });
    };

    drawChips();
    drawInspector();
    contentBox.append(
      h('div', { class: 'hint', style: 'margin-bottom:8px' }, 'Glissez directement chaque élément sur la carte (ex. l’heure en haut à gauche). Touchez un élément pour le renommer, ajuster sa taille ou le séparer. Tout est appliqué à toutes les cartes en fermant.'),
      h('div', { class: 'ce-stage' }, cardEl, ratioRow),
      inspBox,
      h('div', { class: 'sec', style: 'margin-bottom:4px' },
        h('div', { style: 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px' },
          h('h3', { style: 'margin:0' }, 'Éléments de la carte'),
          h('button', { type: 'button', class: 'ce-mini-btn', onclick: () => { lay.items = autoFreePositions(lay.items); persistLayout(lay); drawAll(); } }, 'Auto-ranger')),
        chipsBox));
  };

  const drawClassicEditor = lay => {
    const previewBox = h('div', { style: 'max-width:200px;margin:0 auto 12px' });
    const listBox = h('div', {});
    const drawPrev = () => {
      previewBox.innerHTML = '';
      if (V.buildSampleCard) {
        const wrap = h('div', { class: 'dgrid cols-1' + cardAlignClass(lay.align) });
        wrap.append(V.buildSampleCard(sampleSuspect, sampleId, hasImgsMeta, lay));
        previewBox.append(wrap);
      }
    };
    drawPrev();
    lay.items.forEach(item => {
      const row = h('div', { class: 'line card-lay-row' + (item.show ? '' : ' is-off'), 'data-id': item.key });
      const chk = h('input', {
        type: 'checkbox',
        checked: !!item.show,
        style: 'width:20px;height:20px;flex:none;accent-color:var(--accent);margin:0',
        onchange: e => { item.show = e.target.checked; row.classList.toggle('is-off', !item.show); persistLayout(lay); drawPrev(); }
      });
      const inp = h('input', {
        type: 'text',
        class: 'card-lay-inp',
        value: item.label,
        placeholder: item.defaultLabel,
        oninput: e => {
          item.label = e.target.value.trim() || item.defaultLabel;
          if (item.splitId) {
            const sp = lay.splits.find(x => x.id === item.splitId);
            if (sp) { sp.labels = sp.labels || []; sp.labels[item.partIdx] = item.label; }
          }
          persistLayout(lay); drawPrev();
        },
        onblur: e => { if (!e.target.value.trim()) e.target.value = item.defaultLabel; }
      });
      const isText = item.key !== 'media' && item.key !== 'badges';
      const pfxBtn = isText ? h('button', {
        type: 'button',
        class: 'card-lay-pfx' + (item.showLabel ? ' on' : ''),
        onclick: () => {
          item.showLabel = !item.showLabel;
          pfxBtn.classList.toggle('on', item.showLabel);
          pfxBtn.textContent = item.showLabel ? 'Préfixe ✓' : 'Préfixe';
          persistLayout(lay); drawPrev();
        }
      }, item.showLabel ? 'Préfixe ✓' : 'Préfixe') : null;
      const splitBtn = canSplitItem(item) ? h('button', {
        type: 'button',
        class: 'ce-mini-btn split',
        onclick: () => openSplitFieldModal(b, dyn, item, () => { dirty = true; scheduleSave(); drawAll(); }, { deferRebuild: true })
      }, '✂ Séparer') : null;
      const unsplitBtn = item.splitId ? h('button', {
        type: 'button',
        class: 'ce-mini-btn',
        title: 'Regrouper ce champ avec son parent',
        onclick: () => unsplitField(lay, item.splitId)
      }, '↩') : null;
      const stripInp = isText ? h('input', {
        type: 'text',
        class: 'card-lay-strip',
        value: item.strip || '',
        placeholder: 'Retirer un mot (ex. Vestiaire)…',
        oninput: e => { item.strip = e.target.value; persistLayout(lay); drawPrev(); }
      }) : null;
      const taMini = isText ? h('div', { class: 'card-lay-ta' }, [['l', 'Gauche'], ['c', 'Centré'], ['r', 'Droite'], ['j', 'Justifié']].map(([tk, tlbl]) =>
        h('button', {
          type: 'button',
          class: item.ta === tk ? 'on' : '',
          title: 'Aligner ce champ : ' + tlbl,
          html: ALIGN_ICONS[tk],
          onclick: () => {
            item.ta = item.ta === tk ? '' : tk;
            taMini.querySelectorAll('button').forEach((bt, i) => bt.classList.toggle('on', ['l', 'c', 'r', 'j'][i] === item.ta));
            persistLayout(lay); drawPrev();
          }
        }))) : null;
      const sampleEl = item.sample ? h('div', { class: 'card-lay-sample' }, isText ? `Ex. : ${item.sample}` : item.sample) : null;
      const subRow = isText ? h('div', { class: 'card-lay-sub' }, stripInp, taMini) : sampleEl;
      const grip = h('span', {
        class: 'grip',
        style: 'padding:6px;touch-action:none;cursor:grab;flex:none;color:var(--mut)',
        onpointerdown: e => sortDrag(e, row, listBox, ids => {
          const map = new Map(lay.items.map(x => [x.key, x]));
          lay.items = ids.map(id => map.get(id)).filter(Boolean);
          persistLayout(lay); drawPrev();
        })
      }, ic('grip', 18));
      row.append(chk, h('div', { class: 'card-lay-main' }, h('div', { class: 'card-lay-top' }, inp, pfxBtn, splitBtn, unsplitBtn), isText ? sampleEl : null, subRow), grip);
      listBox.append(row);
    });
    const alignOpts = [['left', 'Gauche', 'l'], ['center', 'Centré', 'c'], ['right', 'Droite', 'r'], ['justify', 'Justifié', 'j']];
    const alignBtns = h('div', { class: 'dcol-btns' }, alignOpts.map(([val, lbl, ik]) =>
      h('button', {
        class: lay.align === val ? 'on' : '',
        title: lbl,
        html: `${ALIGN_ICONS[ik]}<span>${lbl}</span>`,
        style: 'display:inline-flex;align-items:center;justify-content:center;gap:4px',
        onclick: () => {
          lay.align = val;
          alignBtns.querySelectorAll('button').forEach((bt, i) => bt.classList.toggle('on', alignOpts[i][0] === val));
          persistLayout(lay); drawPrev();
        }
      })));
    contentBox.append(
      h('div', { class: 'hint' }, 'Glissez ⋮⋮ pour réordonner, cochez pour afficher/masquer, renommez, alignez chaque bloc ou séparez une information en plusieurs champs.'),
      previewBox,
      h('div', { class: 'sec', style: 'margin-bottom:12px' },
        h('h3', {}, 'Alignement du texte (global)'), alignBtns),
      h('div', { class: 'sec', style: 'margin-bottom:4px' }, h('h3', {}, 'Blocs d’informations'), listBox));
  };

  const drawAll = () => {
    const lay = getDynCardLayout(b, dyn);
    modeBar.innerHTML = '';
    modeBar.append(
      h('button', {
        type: 'button',
        class: lay.mode === 'free' ? 'on' : '',
        onclick: () => {
          if (lay.mode === 'free') return;
          lay.mode = 'free';
          if (lay.items.some(it => it.x == null || it.y == null)) lay.items = autoFreePositions(lay.items);
          persistLayout(lay);
          drawAll();
        }
      }, '✋ Libre (sur la carte)'),
      h('button', {
        type: 'button',
        class: lay.mode !== 'free' ? 'on' : '',
        onclick: () => {
          if (lay.mode !== 'free') return;
          lay.mode = 'classic';
          persistLayout(lay);
          drawAll();
        }
      }, '☰ Classique (empilée)'));
    contentBox.innerHTML = '';
    if (lay.mode === 'free') drawFreeEditor(lay);
    else drawClassicEditor(lay);
  };
  body.append(modeBar, contentBox);
  drawAll();
  openModal('Personnaliser les cartes', body, [
    { label: 'Réinitialiser', close: false, fn: () => {
      delete b.cardLayout;
      const ui = normUI();
      ui.cardOrder = [...CARD_FIELDS_DEF];
      ui.cardAlign = 'center';
      lastAlign = 'center';
      selKey = null;
      dirty = true;
      clearTimeout(saveTimer);
      saveTimer = null;
      changed(true);
      saveSettings();
      drawAll();
      return false;
    } },
    { label: 'Terminer', cls: 'pri', value: 1 }
  ], {
    full: true,
    onclose: () => {
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; changed(true); }
      if (dirty) {
        requestAnimationFrame(() => { V.rebuildDynDom && V.rebuildDynDom(true); });
      }
    }
  });
}
function openDrawer() {
  const b = S.cur, isDyn = b.kind === 'dynamic', isScenes = isScenesBook(b, S.dyn), open = S.drawerOpen || (S.drawerOpen = {});
  const bg = h('div', { class: 'drawer-bg' }); const close = () => { bg.remove(); d.remove(); };
  const it = (icon, label, fn) => h('button', { class: 'it', onclick: () => { close(); setTimeout(fn, 30); } }, ic(icon), label);
  const todo = isDyn ? !(b.clues.length && b.suspectSetupDone) : !(b.clues.length && b.linkDone && b.suspectSetupDone);
  const missCount = isDyn && S.dyn ? dynMissingAssets(S.dyn).length : 0;
  const grp = (key, title, hint, items, dflt) => {
    const det = h('details', { class: 'dg' }, h('summary', {}, h('span', {}, title), hint ? h('small', {}, hint) : null), ...items);
    det.open = key in open ? open[key] : dflt; det.addEventListener('toggle', () => { open[key] = det.open; }); return det;
  };
  const u = normUI();
  const isHzMode = () => isScenes ? ((b.sceneScroll || 'h') === 'h') : (S.settings.scroll === 'h');
  const colLocked = isDyn && hasDynLineBreaks(S.dyn);
  const colLblTxt = h('span', {}, isHzMode() ? 'Colonnes des cartes (horizontal)' : 'Colonnes des cartes');
  const colRow = h('div', { class: 'dcol-box' + (colLocked ? ' is-locked' : '') },
    h('div', { class: 'dcol-lbl' }, colLblTxt,
      colLocked ? h('small', { class: 'dcol-lock' }, 'Désactivé : retours à la ligne imposés par l’enquête') : null),
    h('div', { class: 'dcol-btns' }, [0, 1, 2, 3, 4, 5, 6].map(n =>
      h('button', {
        disabled: colLocked,
        class: ((colLocked ? n === 0 : (isHzMode() ? (u.dynColsHz || 0) : (u.dynCols || 0)) === n) ? 'on' : ''),
        onclick: () => {
          if (colLocked) return;
          if (isHzMode()) u.dynColsHz = n; else u.dynCols = n;
          colRow.querySelectorAll('button').forEach((bt, idx) => bt.classList.toggle('on', idx === n));
          requestAnimationFrame(() => { saveSettings(); applyUI(); });
        }
      }, n === 0 ? 'Auto' : String(n)))));
  const syncColRow = () => {
    const hzNow = isHzMode();
    const activePref = colLocked ? 0 : (hzNow ? (u.dynColsHz || 0) : (u.dynCols || 0));
    colLblTxt.textContent = hzNow ? 'Colonnes des cartes (horizontal)' : 'Colonnes des cartes';
    colRow.querySelectorAll('button').forEach((bt, idx) => bt.classList.toggle('on', idx === activePref));
  };
  const ordVal = dynOrderMatters(b, S.dyn);
  const rawHasPages = isDyn && S.dyn && dynHasRawPages(S.dyn);
  const hideSub = h('small', {}, ordVal ? 'Cache les suspects sans changer l’ordre' : 'Masque les suspects pour rapprocher les restants');
  const hideHlRow = (isDyn && !isScenes) ? h('div', { class: 'dcol-box dhide-box' },
    h('div', { class: 'line', style: 'padding:0;border:0' },
      h('div', {}, 'Masquer les surlignés / barrés', hideSub),
      h('label', { class: 'sw2' },
        h('input', { type: 'checkbox', checked: !!b.hideHl, onchange: e => { V.setDynHideHl(e.target.checked); } }),
        h('i')))) : null;
  const prepRuleBox = (isDyn && !isScenes) ? h('div', { class: 'dcol-box dhide-box' },
    h('div', { class: 'line', style: 'padding:0;border:0' },
      h('div', {}, 'L’ordre des suspects compte',
        h('small', {}, 'Décoché : les cartes se collent sans laisser de trou')),
      h('label', { class: 'sw2' },
        h('input', { type: 'checkbox', checked: ordVal, onchange: e => { V.setDynOrderMatters(e.target.checked); hideSub.textContent = e.target.checked ? 'Cache les suspects sans changer l’ordre' : 'Masque les suspects pour rapprocher les restants'; doSave(true); } }),
        h('i'))),
    h('div', { class: 'line', style: 'padding:8px 0 0;border:0;margin-top:8px;border-top:1px solid var(--line)' },
      h('div', {}, 'Séparer par pages',
        h('small', {}, rawHasPages ? 'Décoché : une seule liste continue' : 'Une seule page d’origine dans cette enquête')),
      h('label', { class: 'sw2', style: rawHasPages ? '' : 'opacity:.5' },
        h('input', { type: 'checkbox', disabled: !rawHasPages, checked: rawHasPages ? (b.keepPages !== false) : false, onchange: async e => { if (!rawHasPages) return; b.keepPages = e.target.checked; await doSave(true); await V.loadDynamic(b, S.dyn); } }),
        h('i')))) : null;
  const dynHasCards = isDyn && !isScenes && S.dyn && !(V.isChipsOnly && V.isChipsOnly());
  const scrollRow = h('div', { class: 'dcol-box' },
    h('div', { class: 'dcol-lbl' }, isScenes ? 'Défilement des décors' : 'Défilement des pages'),
    h('div', { class: 'dcol-btns' }, [['v', 'Vertical ↕'], ['h', 'Horizontal ↔']].map(([k, lbl]) =>
      h('button', {
        class: ((isScenes ? (b.sceneScroll || 'h') : S.settings.scroll) === k ? 'on' : ''),
        onclick: () => {
          if (isScenes) { b.sceneScroll = k; changed(true); }
          else { S.settings.scroll = k; saveSettings(); }
          scrollRow.querySelectorAll('button').forEach((bt, idx) => bt.classList.toggle('on', (idx === 0 ? 'v' : 'h') === k));
          syncColRow();
          if (V.setScrollMode) V.setScrollMode(k); else { const p = V.curPage; V.layout(); V.goTo(p); }
        }
      }, lbl))));
  const d = h('div', { class: 'drawer' }, h('div', { class: 't' }, b.title),
    it('home', 'Accueil', goHome),
    it('flag', 'Valider le suspect', openValidate),
    (isDyn && !isScenes) ? it('help', 'Aides d’enquête', openAidsModal) : null,
    grp('clues', 'Indices', '', [
      it('list', 'Liste des indices', openClueList),
      !isDyn ? it('right', 'Aller à la page d’indices', () => b.cluePage != null ? V.goTo(b.cluePage) : toast('Page d’indices non définie')) : null], false),
    grp('prep', 'Préparation de l’enquête', todo ? 'à faire' : (missCount ? `${missCount} img` : 'réglages'), isDyn ? [
      it('pencil', 'Modifier les indices', () => editClues(b.clues.map(c => c.text), false)),
      it('flag', 'Lien officiel', () => openLinkSetup({})),
      it('list', 'Suspects & infos de validation', () => openSuspectSetup({})),
      it('img', missCount ? `Associer les images (${missCount})` : 'Associer des images', openDynAssetsModal),
      prepRuleBox
    ] : [
      it('pencil', 'Choisir la page et détecter les indices', () => openClueSetup({})),
      it('flag', 'Lien officiel (QR code)', () => openLinkSetup({})),
      it('list', 'Suspects & infos de validation', () => openSuspectSetup({})),
      it('pencil', 'Fiches à barrer (taille)', openCardSetup)
    ], todo || missCount > 0),
    grp('ui', 'Interface', '', [
      hideHlRow,
      (isDyn && !isScenes) ? colRow : null,
      scrollRow,
      it('pencil', 'Personnaliser l’interface', startUiEdit),
      it('play', 'Tutoriel du lecteur', () => startTuto('reader')),
      dynHasCards ? it('list', 'Personnaliser les infos des cartes', openCardLayoutModal) : null], isDyn),
    !isDyn ? it('down', 'Exporter le PDF annoté', openExportPdf) : null,
    it('gear', 'Paramètres', openSettings),
    h('div', { class: 'sp' }));
  bg.addEventListener('pointerdown', close); document.body.append(bg, d);
}

/* valider le suspect */
function suspectSchemaOf(b) {
  const s = (b && b.suspectSchema) || {};
  if (Array.isArray(s.fields) && s.fields.length) {
    const fields = s.fields.map(x => String(x || '').trim()).filter(Boolean);
    if (fields.length) return { fields, label1: fields[0], label2: fields[1] || '' };
  }
  const l1 = (s.label1 || 'Prénom').trim() || 'Prénom';
  const l2 = s.label2 === undefined ? 'Numéro de page' : (s.label2 || '').trim();
  return { fields: l2 ? [l1, l2] : [l1], label1: l1, label2: l2 };
}
function copyTextBtn(text, btn) {
  const ok = () => { btn.classList.add('ok'); btn.innerHTML = ''; btn.append(ic('check', 16), 'Copié'); setTimeout(() => { btn.classList.remove('ok'); btn.innerHTML = ''; btn.append(ic('copy', 16), 'Copier'); }, 1800); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok).catch(() => fallbackCopy(text, ok));
  else fallbackCopy(text, ok);
}
function fallbackCopy(text, done) {
  const ta = h('textarea', { style: 'position:fixed;opacity:0;left:-9999px' }); ta.value = text; document.body.append(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('Copie impossible sur ce navigateur'); } ta.remove();
}
function doesGuessMatchSolution(vals, sol, dyn, sc) {
  if (!sol || !sol.solved || !Array.isArray(vals) || !vals.length) return false;
  const target = (dyn && Array.isArray(dyn.suspects))
    ? dyn.suspects.find((s, k) => String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`) === String(sol.sid || ''))
    : null;
  const ansVals = Array.isArray(sol.values) ? sol.values : (Array.isArray(sol.answerValues) ? sol.answerValues : []);
  const rec = (sol.culprit && typeof sol.culprit === 'object') ? sol.culprit : {};
  const recName = sol.name || rec.nom || '';
  const recPageNum = sol.pageNum != null ? sol.pageNum : rec.page_num;
  const recFields = (sol.fields && typeof sol.fields === 'object') ? sol.fields : ((rec.fields && typeof rec.fields === 'object') ? rec.fields : {});
  const normCode = v => foldMatch(v).replace(/[\s\-_]/g, '');
  const normNum = v => { const m = String(v || '').match(/\d+/); return m ? m[0] : ''; };

  const matchValue = (guessRaw, expRaw, lblRaw) => {
    const g = foldMatch(guessRaw);
    const e = foldMatch(expRaw);
    if (!g || !e) return false;
    if (g === e) return true;
    const lbl = foldMatch(lblRaw);
    if (lbl.includes('code') && normCode(g) === normCode(e)) return true;
    if ((lbl.includes('ancien') || lbl.includes('age') || lbl.includes('page')) && normNum(g) && normNum(g) === normNum(e)) return true;
    return false;
  };

  const candidatesForField = (lblRaw, idx) => {
    const out = [];
    if (ansVals[idx] != null && String(ansVals[idx]).trim()) out.push(ansVals[idx]);
    const lbl = foldMatch(lblRaw);
    if (lbl.includes('prenom') || lbl === 'nom' || lbl.includes('nom du suspect') || idx === 0) {
      if (recName) out.push(recName);
      if (target && target.nom) out.push(target.nom);
    }
    if (lbl.includes('page') || lbl.includes('numero')) {
      if (recPageNum != null) out.push(String(recPageNum));
      if (target && target.page_num != null) out.push(String(target.page_num));
    }
    if (lbl.includes('atelier')) {
      if (recFields.atelier || (target && target.atelier)) out.push(recFields.atelier || target.atelier);
    }
    if (lbl.includes('poste') || lbl.includes('metier') || lbl.includes('fonction')) {
      if (recFields.poste || (target && target.poste)) out.push(recFields.poste || target.poste);
    }
    if (lbl.includes('ancien')) {
      if (recFields.anciennete || (target && target.anciennete != null)) out.push(recFields.anciennete || String(target.anciennete));
    }
    if (lbl.includes('code')) {
      if (recFields.code || (target && target.code)) out.push(recFields.code || target.code);
    }
    for (const [k, v] of Object.entries(recFields)) {
      if (lbl && (foldMatch(k) === lbl || lbl.includes(foldMatch(k)))) out.push(v);
    }
    if (target) {
      for (const [k, v] of Object.entries(target)) {
        if (v != null && typeof v !== 'object' && lbl && (foldMatch(k) === lbl || lbl.includes(foldMatch(k)))) out.push(String(v));
      }
    }
    return [...new Set(out.map(x => String(x || '').trim()).filter(Boolean))];
  };

  for (let i = 0; i < sc.fields.length; i++) {
    const g = (vals[i] || '').trim();
    if (!g) return false;
    const cands = candidatesForField(sc.fields[i], i);
    if (!cands.length) return false;
    if (!cands.some(c => matchValue(g, c, sc.fields[i]))) return false;
  }
  return true;
}

function buildHighlightTracePayload(b, dyn) {
  if (!b || !dyn || !Array.isArray(dyn.suspects) || !Array.isArray(b.ann)) return null;
  ensureSecretClueOrder(b, dyn);
  const clueMap = new Map((b.clues || []).map(c => [c.id, c]));
  const latestBySid = new Map();
  for (const a of b.ann) {
    if (a && a.t === 'h' && a.sid != null) latestBySid.set(String(a.sid), a);
  }
  if (!latestBySid.size) return null;
  const items = [];
  const skipKeys = new Set(['id', 'index', 'page', 'page_num', 'ordre_page', 'nouvelle_ligne', 'nom', 'img', 'image_locale', 'badges', 'badgeGroups', 'champs', 'photo']);
  dyn.suspects.forEach((s, k) => {
    const sid = String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`);
    const a = latestBySid.get(sid);
    if (!a) return;
    const cl = a.clue ? clueMap.get(a.clue) : (b.clues || []).find(c => c && c.color && a.color && String(c.color).toLowerCase() === String(a.color).toLowerCase());
    const clueNum = cl ? getSecretClueNum(b, cl, dyn) : null;
    const clueAppIdx = cl ? (b.clues.indexOf(cl) + 1) : null;
    const color = (cl && cl.color) || a.color || '#f2ff1a';
    const clueTitre = cl ? (cl.titre || (clueNum ? `INDICE ${clueNum}` : 'Indice')) : 'Surlignage libre';
    const clueText = cl ? String(cl.text || '').replace(/\s+/g, ' ').trim().slice(0, 90) : '';
    const clueLabel = cl
      ? (clueText ? `${clueTitre} · ${clueText}` : clueTitre).slice(0, 90)
      : 'Surlignage libre';
    const extras = [];
    for (const [key, val] of Object.entries(s)) {
      if (skipKeys.has(key) || val == null || typeof val === 'object') continue;
      const str = String(val).replace(/\s+/g, ' ').trim();
      if (str) extras.push(str);
      if (extras.length >= 2) break;
    }
    const fields = s.champs && typeof s.champs === 'object' ? Object.values(s.champs) : [];
    if (!extras.length) {
      for (const f of fields) {
        if (f && f.type === 'text' && f.value) {
          const str = String(f.value).replace(/\s+/g, ' ').trim();
          if (str && foldMatch(str) !== foldMatch(s.nom || '')) extras.push(str);
        }
        if (extras.length >= 2) break;
      }
    }
    const nom = String(s.nom || s.champ_1 || sid).replace(/\s+/g, ' ').trim();
    items.push({
      key: sid,
      sid,
      nom,
      page: s.page_num != null ? s.page_num : null,
      clueNum,
      clueAppIdx,
      clueTitre,
      clueText,
      color,
      clueLabel,
      extra: extras.join(' · ').slice(0, 64)
    });
  });
  if (!items.length) return null;
  const cluesMeta = (b.clues || []).map((c, idx) => ({
    clueNum: getSecretClueNum(b, c, dyn),
    appIdx: idx + 1,
    titre: c.titre || `INDICE ${getSecretClueNum(b, c, dyn) || (idx + 1)}`,
    textSnippet: String(c.text || '').replace(/\s+/g, ' ').trim().slice(0, 90),
    appColor: c.color || ''
  })).filter(x => x.clueNum != null);
  return {
    traceId: String(b.id),
    bookId: String(b.id),
    title: b.title || 'Enquête',
    officialUrl: b.officialUrl || (dyn.meta && dyn.meta.url_reponse) || 'https://leclubdesenqueteurs.com/n',
    cardSel: (dyn.meta && dyn.meta.selecteur_carte) || '.guest',
    totalSuspects: dyn.suspects.length,
    clues: cluesMeta,
    items
  };
}

async function maybeApplyTestSeedSuspectsSeuls(force = false) {
  try {
    if (!force) {
      const flag = await dbGet('kv', 'testSeedSuspectsSeuls_v90');
      if (flag) return false;
    }
    const target = S.books.find(b => {
      if (!b || b.kind !== 'dynamic') return false;
      const t = foldMatch(b.title || '');
      return t.includes('suspects seuls') || t.includes('suspect seul');
    });
    if (!target) return false;
    const dyn = await dbGet('files', target.id);
    if (!dyn || !Array.isArray(dyn.suspects) || !dyn.suspects.length) return false;
    const palettePool = (Array.isArray(target.clues) && target.clues.length)
      ? target.clues.map((c, i) => ({ id: c.id || null, color: c.color || PALETTE[i % PALETTE.length] }))
      : PALETTE.slice(0, 6).map(color => ({ id: null, color }));
    const pageOrder = [];
    const pageIdxMap = new Map();
    for (const s of dyn.suspects) {
      const pn = s.page_num != null ? s.page_num : 1;
      if (!pageIdxMap.has(pn)) { pageIdxMap.set(pn, pageOrder.length); pageOrder.push(pn); }
    }
    const keepPages = target.keepPages !== false && pageOrder.length > 1;
    const count = Math.min(30, dyn.suspects.length);
    const ann = [];
    for (let k = 0; k < count; k++) {
      const s = dyn.suspects[k];
      const sid = String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`);
      const pn = s.page_num != null ? s.page_num : 1;
      const pIdx = keepPages ? (pageIdxMap.get(pn) || 0) : 0;
      const pick = palettePool[Math.floor(Math.random() * palettePool.length)];
      ann.push({ id: uid(), t: 'h', sid, page: pIdx, clue: pick.id, color: pick.color });
    }
    const sol = dyn._solution || null;
    const sc = suspectSchemaOf(target);
    const s0 = dyn.suspects[0] || {};
    const fallbackName = String((sol && (sol.name || (sol.culprit && sol.culprit.nom))) || s0.nom || 'Test').trim();
    const vals = sc.fields.map((lbl, idx) => {
      if (sol && Array.isArray(sol.values) && sol.values[idx]) return String(sol.values[idx]);
      if (idx === 0) return fallbackName;
      if (sol && sol.culprit && sol.culprit.code != null && /code/i.test(lbl)) return String(sol.culprit.code);
      if (sol && sol.culprit && sol.culprit.page_num != null && /page/i.test(lbl)) return String(sol.culprit.page_num);
      return String(s0.code != null ? s0.code : (s0.page_num != null ? s0.page_num : '1'));
    });
    target.ann = ann;
    target.status = 'done';
    target.culprit = vals[0] || fallbackName;
    target.culpritId = vals.slice(1).filter(Boolean).join(' · ');
    target.culpritValues = vals;
    target.attempts = [{ name: target.culprit, idVal: target.culpritId, values: vals, ok: true, at: Date.now() }];
    target.updatedAt = target.updatedMs = Date.now();
    await dbPut('books', JSON.parse(JSON.stringify(target)));
    await dbPut('kv', { bookId: target.id, count, at: Date.now() }, 'testSeedSuspectsSeuls_v90');
    window.FB_SYNC && window.FB_SYNC.pushBookDebounced(target);
    toast(`Test prêt : « ${target.title} » trouvée (${count} suspects surlignés aléatoirement).`, 5000);
    return true;
  } catch (err) {
    console.warn('testSeedSuspectsSeuls error:', err);
    return false;
  }
}

async function openValidate() {
  const b = S.cur;
  let sol = await resolveBookSolution(b);
  const sc = suspectSchemaOf(b);
  const mkCard = (lbl, val) => {
    const cp = h('button', { class: 'vc-copy', onclick: () => copyTextBtn(val, cp) }, ic('copy', 16), 'Copier');
    return h('div', { class: 'val-card' }, h('div', { class: 'vc-txt' }, h('div', { class: 'vc-lbl' }, lbl), h('div', { class: 'vc-val' }, val)), cp);
  };
  let step = b.status === 'done'
    ? 'done'
    : (b.draftAttempt && (!sol || !sol.solved) && (b.draftAttempt.name || (Array.isArray(b.draftAttempt.values) && b.draftAttempt.values[0])) ? 2 : 1);
  const initVals = sc.fields.map((_, i) => {
    if (step === 2 && b.draftAttempt && Array.isArray(b.draftAttempt.values)) return b.draftAttempt.values[i] || '';
    if (step === 2 && i === 0) return (b.draftAttempt && b.draftAttempt.name) || '';
    if (step === 2 && i === 1) return (b.draftAttempt && b.draftAttempt.idVal) || '';
    return '';
  });
  let draft = { values: initVals, name: initVals[0] || '', idVal: initVals.slice(1).filter(Boolean).join(' · ') };
  let lastVerifyErr = null;
  let errHelpCheck = null;
  let errReduceMsg = '';
  let contestState = null;
  let serviceErr = '';
  let serviceRawText = '';
  let isCheckingGuess = false;
  let verifyHint = String(b.verifyHint || '');
  let doneRecheckErr = '';
  let doneRecheckOk = '';
  let doneRecheckRaw = '';
  let isDoneRechecking = false;
  let wantFocusStep1 = step === 1;
  const body = h('div', {}); const mf = [];
  let m = null;
  const persistHint = val => {
    const clean = String(val || '').trim();
    verifyHint = clean;
    if ((b.verifyHint || '') !== clean) {
      b.verifyHint = clean;
      changed(true);
    }
  };

  const getDynAidHelpers = () => {
    if (b.kind !== 'dynamic' || !S.dyn || !sol || !sol.solved) return null;
    const list = (S.dyn.suspects || []).map((s, k) => ({
      s,
      k,
      sid: String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`)
    }));
    let culpritSid = String(sol.sid || '');
    if (!culpritSid || !list.some(x => x.sid === culpritSid)) {
      const nom = (sol.name || (sol.culprit && sol.culprit.nom)) ? foldMatch(sol.name || sol.culprit.nom) : '';
      if (nom) {
        const hit = list.find(x => foldMatch(x.s.nom) === nom);
        if (hit) culpritSid = hit.sid;
      }
    }
    const buildMarkedSet = () => {
      const set = new Set();
      for (const a of (b.ann || [])) {
        if (a.sid != null && (a.t === 'x' || a.t === 'h')) set.add(String(a.sid));
      }
      return set;
    };
    const markedSet = buildMarkedSet();
    const unmarkedInnocents = list.filter(x => x.sid !== culpritSid && !markedSet.has(x.sid));
    const meta = (V.getDynAidMeta && V.getDynAidMeta()) || { cardMap: [] };
    const pIdxBySid = new Map(meta.cardMap.map(c => [String(c.sid), c.pIdx]));
    const eliminatePct = frac => {
      if (!unmarkedInnocents.length) return 0;
      const count = Math.max(1, Math.min(unmarkedInnocents.length, Math.round(unmarkedInnocents.length * frac)));
      const pool = [...unmarkedInnocents];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked = pool.slice(0, count);
      const before = snap();
      for (const item of picked) {
        const pIdx = pIdxBySid.has(item.sid) ? pIdxBySid.get(item.sid) : 0;
        b.ann.push({ id: uid(), t: 'x', sid: item.sid, page: pIdx, clue: null, color: '#ef4444' });
      }
      pushUndo(before);
      if (b.status === 'new') b.status = 'doing';
      V.redrawDynAll();
      if (V.repackDyn) V.repackDyn();
      updateSuspectBadge();
      updatePageStrip();
      changed();
      return picked.length;
    };
    const clearCulpritMark = () => {
      const before = snap();
      b.ann = (b.ann || []).filter(a => String(a.sid || '') !== culpritSid);
      pushUndo(before);
      V.redrawDynAll();
      if (V.repackDyn) V.repackDyn();
      updateSuspectBadge();
      updatePageStrip();
      changed();
    };
    return {
      culpritSid,
      isMarked: () => buildMarkedSet().has(culpritSid),
      unmarkedCount: unmarkedInnocents.length,
      eliminatePct,
      clearCulpritMark
    };
  };

  function renderStep() {
    body.innerHTML = '';
    const ftr = m && m.el.querySelector('.mf'); if (ftr) ftr.innerHTML = '';
    const setBtns = btns => {
      if (!ftr) { mf.length = 0; mf.push(...btns); return; }
      btns.forEach(bt => ftr.append(h('button', { class: 'btn ' + (bt.cls || ''), disabled: !!bt.disabled, onclick: async () => { if (bt.fn) { const r = await bt.fn(m); if (r === false) return; } if (bt.close !== false) m.close(bt.value); } }, bt.label)));
    };
    const makeSiteBox = showManualButtons => {
      const url = h('input', { type: 'url', placeholder: 'https://… (lien du site officiel)', value: b.officialUrl || '' });
      const normalizeAndSaveUrl = async (silentToast = false) => {
        let u = url.value.trim();
        if (/^(?!https?:)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/i.test(u)) { u = 'https://' + u; url.value = u; }
        if (!/^https?:\/\/\S+\.\S+/i.test(u)) { toast('Collez un lien valide (ex. lecoupablenestpaslea.fr/…)'); return null; }
        b.officialUrl = u; b.linkDone = true;
        await doSave(true);
        if (!silentToast) toast('Lien officiel enregistré ✓');
        return u;
      };
      return h('div', { style: 'margin-top:8px' },
        h('div', { style: 'margin:0 0 6px;font-size:13px;color:var(--mut)' }, 'Lien du site officiel :'),
        url,
        h('div', { class: 'aid-btns', style: 'margin:8px 0 6px' },
          h('button', {
            class: 'btn sm',
            onclick: () => normalizeAndSaveUrl(false)
          }, 'Enregistrer le lien'),
          h('button', {
            class: 'btn sm' + (step === 'done' || (!sol || !sol.solved) ? ' pri' : ''),
            onclick: async () => {
              const u = await normalizeAndSaveUrl(true);
              if (u) window.open(u, '_blank', 'noopener');
            }
          }, 'Ouvrir le site officiel')),
        showManualButtons ? h('div', { class: 'aid-btns', style: 'margin-top:8px' },
          h('button', {
            class: 'btn bad sm',
            onclick: () => {
              (b.attempts = b.attempts || []).push({ name: draft.name, idVal: draft.idVal, values: draft.values, ok: false, at: Date.now() });
              b.draftAttempt = null; changed();
              lastVerifyErr = { vals: [...draft.values], reason: `Ce n’est pas ${draft.name || 'ce suspect'} — continuez vos recherches !` };
              errHelpCheck = null; errReduceMsg = '';
              draft = { values: sc.fields.map(() => ''), name: '', idVal: '' };
              step = 1;
              renderStep();
            }
          }, '✕ Pas le bon'),
          h('button', {
            class: 'btn ok sm',
            onclick: async () => {
              b.culprit = draft.name; b.culpritId = draft.idVal || ''; b.culpritValues = draft.values; b.status = 'done';
              (b.attempts = b.attempts || []).push({ name: b.culprit, idVal: b.culpritId, values: draft.values, ok: true, at: Date.now() });
              b.draftAttempt = null; V.redrawAll(); updateSuspectBadge(); await doSave();
              step = 'done';
              renderStep();
              if (S.settings.backupDays) setTimeout(() => backupPrompt('end'), 900);
            }
          }, '✓ C’était le bon !')) : null);
    };

    if (step === 'done') {
      const vals = Array.isArray(b.culpritValues) && b.culpritValues.length
        ? b.culpritValues
        : [b.culprit || '—', ...(b.culpritId ? [b.culpritId] : [])];
      const combinedCopy = vals.filter(Boolean).join(' · ');
      const tracePayload = b.kind === 'dynamic' ? buildHighlightTracePayload(b, S.dyn) : null;
      const extReady = hasScannerExt() && !isScannerOutdated();
      const siteBoxEl = makeSiteBox(false);
      const urlInputEl = siteBoxEl && siteBoxEl.querySelector('input[type="url"]');
      const lastV = b.lastVerdict && typeof b.lastVerdict === 'object' ? b.lastVerdict : null;
      const lastVChecks = lastV && Array.isArray(lastV.checks) ? lastV.checks : [];
      const doneHintInp = b.kind === 'dynamic' ? h('textarea', {
        rows: 2,
        placeholder: 'Ex. : le matricule correspond à toute la ligne, ne pas inventer de chiffre…',
        disabled: isDoneRechecking,
        style: 'width:100%;box-sizing:border-box;font-size:13px;padding:7px 9px;border-radius:8px;border:1px solid var(--line);background:#161a24;color:var(--ink);resize:vertical;margin-top:4px;font-family:inherit',
        oninput: e => { verifyHint = e.target.value; }
      }, verifyHint) : null;
      put(body,
        h('div', { class: 'aid-res ok', style: 'margin:0 0 12px;padding:12px 14px' },
          h('div', { style: 'font-size:17px;font-weight:800;margin-bottom:4px' }, '🎉 Félicitations ! Enquête réussie !'),
          h('div', { style: 'font-size:13px;font-weight:500' }, 'Bravo, vous avez identifié le véritable coupable !')),
        sc.fields.map((lbl, i) => mkCard(lbl, vals[i] || '—')),
        vals.filter(Boolean).length > 1 ? h('div', { style: 'display:flex;justify-content:flex-end;margin:-2px 0 8px' }, (() => {
          const allBtn = h('button', { class: 'btn sm', onclick: () => copyTextBtn(combinedCopy, allBtn) }, ic('copy', 15), 'Tout copier');
          return allBtn;
        })()) : null,
        b.kind === 'dynamic' ? h('div', { class: 'cloud-box', style: 'margin:10px 0 8px;padding:10px 12px' },
          h('div', { style: 'font-size:13px;font-weight:700;margin-bottom:4px' }, 'Vérification IA'),
          (lastV && lastV.reason) ? h('div', { style: 'font-size:12.5px;color:var(--ink);line-height:1.4;margin-bottom:4px;overflow-wrap:anywhere' }, lastV.reason) : null,
          lastVChecks.length ? h('details', { style: 'margin:4px 0 8px;font-size:12px' },
            h('summary', { style: 'cursor:pointer;color:var(--mut);font-weight:600' }, `Voir la confrontation indice par indice (${lastVChecks.length})`),
            h('div', { style: 'margin-top:6px;display:flex;flex-direction:column;gap:4px;max-height:180px;overflow:auto;padding-right:4px' },
              lastVChecks.map(ck => h('div', { style: 'line-height:1.35;overflow-wrap:anywhere' },
                (ck.status === 'pass' ? '✓ ' : (ck.status === 'fail' ? '✕ ' : '? ')) + `Indice ${ck.clue} : ${ck.detail || (ck.status === 'pass' ? 'conforme' : 'non conforme')}`)))) : null,
          doneRecheckOk ? h('div', { class: 'aid-res ok', style: 'margin:6px 0;font-size:12.5px' }, doneRecheckOk) : null,
          doneRecheckErr ? h('div', { class: 'aid-res warn', style: 'margin:6px 0;font-size:12.5px' },
            h('div', { style: 'overflow-wrap:anywhere' }, doneRecheckErr),
            doneRecheckRaw ? h('details', { style: 'margin-top:6px;font-size:12px' },
              h('summary', { style: 'cursor:pointer;color:#ffe3e3;font-weight:600' }, 'Voir la réponse complète de l’IA'),
              h('pre', { style: 'white-space:pre-wrap;word-break:break-word;margin:6px 0 0;max-height:180px;overflow:auto;font-family:inherit;line-height:1.4' }, doneRecheckRaw)) : null) : null,
          h('div', { style: 'font-size:12px;color:var(--mut);margin-top:4px' }, 'Consigne pour réorienter l’IA (optionnel) :'),
          doneHintInp,
          h('div', { class: 'aid-btns', style: 'margin-top:8px;gap:6px;flex-wrap:wrap' },
            h('button', {
              class: 'btn sm pri',
              disabled: isDoneRechecking,
              onclick: async () => {
                const instr = doneHintInp ? doneHintInp.value.trim() : verifyHint.trim();
                await runDirectVerify(vals, { forceAi: true, fromDone: true, instruction: instr });
              }
            }, isDoneRechecking ? 'Revérification…' : '↻ Revérifier ce suspect'),
            h('button', {
              class: 'btn sm',
              disabled: isDoneRechecking,
              onclick: async () => {
                b.status = 'doing';
                b.culprit = ''; b.culpritId = ''; b.culpritValues = null; b.lastVerdict = null;
                draft = { values: sc.fields.map((_, i) => vals[i] || ''), name: vals[0] || '', idVal: vals.slice(1).filter(Boolean).join(' · ') };
                doneRecheckErr = ''; doneRecheckOk = ''; doneRecheckRaw = '';
                step = 1; wantFocusStep1 = false;
                V.redrawAll(); updateSuspectBadge(); await doSave(true);
                renderStep();
              }
            }, 'Rouvrir / changer de suspect'))) : null,
        tracePayload && tracePayload.items.length ? h('div', { class: 'cloud-box', style: 'margin:10px 0 6px;padding:10px 12px' },
          h('div', { style: 'font-size:13px;font-weight:700;margin-bottom:4px' }, 'Décalquer les surlignages sur le site'),
          h('div', { class: 'hint', style: 'margin:0 0 8px' }, `L’extension vous guide dans l’ordre sur les ${tracePayload.items.length} suspect${tracePayload.items.length > 1 ? 's' : ''} surligné${tracePayload.items.length > 1 ? 's' : ''}, avance automatiquement et mémorise votre progression.`),
          h('button', {
            class: 'btn pri',
            style: 'width:100%',
            onclick: async () => {
              let rawUrl = (urlInputEl && urlInputEl.value ? urlInputEl.value.trim() : '') || b.officialUrl || '';
              if (/^(?!https?:)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/i.test(rawUrl)) rawUrl = 'https://' + rawUrl;
              if (/^https?:\/\/\S+\.\S+/i.test(rawUrl) && rawUrl !== b.officialUrl) {
                b.officialUrl = rawUrl; b.linkDone = true;
                await doSave(true);
              }
              if (!hasScannerExt() || isScannerOutdated()) {
                openInstallScannerModal();
                return;
              }
              const payload = Object.assign({}, tracePayload, { officialUrl: b.officialUrl || tracePayload.officialUrl || 'https://leclubdesenqueteurs.com/n' });
              window.postMessage({ type: 'ENQUETE_START_HIGHLIGHT_TRACE', payload }, '*');
              toast(`Ouverture du site — suivi de ${payload.items.length} surlignage${payload.items.length > 1 ? 's' : ''}…`, 4000);
            }
          }, `🖍 Reproduire les surlignages (${tracePayload.items.length})`),
          !extReady ? h('div', { class: 'hint', style: 'margin:6px 0 0;color:var(--warn, #f5c542)' },
            hasScannerExt()
              ? `Mise à jour requise : installez la version v${EXT_VER} de l’extension Chrome.`
              : `Nécessite l’extension Chrome v${EXT_VER}.`) : null) : null,
        h('div', { style: 'border-top:1px solid var(--bd);padding-top:8px;margin-top:4px' },
          h('div', { style: 'font-size:13px;font-weight:600;margin-bottom:2px' }, 'Enregistrer votre réponse sur le site officiel :'),
          siteBoxEl),
        (b.attempts && b.attempts.length) ? h('div', { style: 'margin-top:10px' }, h('div', { class: 'hint' }, 'Historique des essais :'),
          h('div', { class: 'att-list' }, b.attempts.map(a => h('span', { class: 'att-pill' + (a.ok ? ' ok' : '') }, (a.ok ? '✓ ' : '✕ ') + (Array.isArray(a.values) ? a.values.filter(Boolean).join(' · ') : (a.name + (a.idVal ? ' · ' + a.idVal : ''))))))) : null);
      setBtns([
        {
          label: 'Recommencer l’enquête',
          cls: 'bad',
          close: false,
          fn: async () => {
            if (!await confirmBox('Recommencer ?', 'Surlignages, croix et avancement seront effacés (indices conservés).', 'Recommencer', 'bad')) return false;
            resetBook(b); S.undo = []; S.redo = []; setClue(0, true); V.redrawAll(); updateSuspectBadge(); await doSave();
            toast('Enquête remise à zéro');
            m.close(1);
          }
        },
        { label: 'Fermer', cls: 'pri', value: 0 }
      ]);
      return;
    }

    async function runDirectVerify(vals, opts = {}) {
      if (isCheckingGuess || isDoneRechecking) return;
      const forceAi = !!opts.forceAi;
      const fromDone = !!opts.fromDone;
      const instr = String(opts.instruction != null ? opts.instruction : verifyHint).trim();
      persistHint(instr);
      const gName = vals[0] || '';
      const gId = vals.slice(1).filter(Boolean).join(' · ');
      const valsKey = vals.join('|');
      const okCached = !forceAi && !instr && !!(sol && sol.solved && doesGuessMatchSolution(vals, sol, S.dyn, sc));
      if (okCached) {
        b.culprit = gName; b.culpritId = gId; b.culpritValues = [...vals]; b.status = 'done';
        if (!b.lastVerdict && sol && sol.reason) {
          b.lastVerdict = { reason: sol.reason, checks: [], at: Date.now(), instruction: '' };
        }
        b.attempts = b.attempts || [];
        if (!b.attempts.some(a => a && a.ok && Array.isArray(a.values) && a.values.join('|') === valsKey)) {
          b.attempts.push({ name: b.culprit, idVal: b.culpritId, values: [...vals], ok: true, at: Date.now() });
        }
        b.draftAttempt = null; V.redrawAll(); updateSuspectBadge(); await doSave();
        step = 'done';
        lastVerifyErr = null; doneRecheckErr = ''; doneRecheckOk = ''; doneRecheckRaw = '';
        renderStep();
        if (S.settings.backupDays) setTimeout(() => backupPrompt('end'), 900);
        return;
      }
      if (b.kind !== 'dynamic' || !S.dyn || isScenesBook(b, S.dyn)) {
        b.draftAttempt = { values: [...vals], name: gName, idVal: gId };
        changed(true);
        step = 2;
        lastVerifyErr = null;
        renderStep();
        return;
      }
      if (fromDone) {
        isDoneRechecking = true;
        doneRecheckErr = '';
        doneRecheckOk = '';
        doneRecheckRaw = '';
      } else {
        isCheckingGuess = true;
        serviceErr = '';
        serviceRawText = '';
      }
      renderStep();
      let checkRes = null;
      try {
        checkRes = await verifyUserGuessAgainstClues(b, S.dyn, sol, vals, sc, instr);
      } catch (err) {
        checkRes = { status: 'rate_limit', reason: (err && err.message) || `Impossible de confronter « ${gName || 'ce suspect'} » aux indices pour le moment.`, checks: [] };
      } finally {
        isCheckingGuess = false;
        isDoneRechecking = false;
      }
      const scrollModalTop = () => {
        const mb = body.parentElement;
        if (mb && typeof mb.scrollTop === 'number') mb.scrollTop = 0;
      };
      if (checkRes && checkRes.status === 'valid') {
        if (checkRes.updatedSol) {
          sol = checkRes.updatedSol;
          S.dyn._solution = sol;
          b._sol = sol;
          await dbPut('files', JSON.parse(JSON.stringify(S.dyn)), b.id);
        }
        b.lastVerdict = {
          reason: checkRes.reason || (checkRes.updatedSol && checkRes.updatedSol.reason) || '',
          checks: Array.isArray(checkRes.checks) ? checkRes.checks : [],
          instruction: instr,
          at: Date.now()
        };
        b.culprit = gName; b.culpritId = gId; b.culpritValues = [...vals]; b.status = 'done';
        b.attempts = (b.attempts || []).filter(a => !(a && !a.ok && Array.isArray(a.values) && a.values.join('|') === valsKey));
        if (!b.attempts.some(a => a && a.ok && Array.isArray(a.values) && a.values.join('|') === valsKey)) {
          b.attempts.push({ name: b.culprit, idVal: b.culpritId, values: [...vals], ok: true, at: Date.now() });
        }
        b.draftAttempt = null; V.redrawAll(); updateSuspectBadge(); await doSave();
        step = 'done';
        lastVerifyErr = null;
        contestState = null;
        serviceErr = '';
        serviceRawText = '';
        doneRecheckErr = '';
        doneRecheckRaw = '';
        doneRecheckOk = fromDone ? 'Revérification confirmée : ce suspect respecte toujours les indices.' : '';
        renderStep();
        if (!fromDone) scrollModalTop();
        if (!fromDone && S.settings.backupDays) setTimeout(() => backupPrompt('end'), 900);
        return;
      }
      if (!checkRes || !checkRes.status || checkRes.status === 'offline' || checkRes.status === 'rate_limit') {
        if (!fromDone && checkRes && checkRes.status === 'offline' && (!sol || !sol.solved)) {
          b.draftAttempt = { values: [...vals], name: gName, idVal: gId };
          changed(true);
          step = 2;
          lastVerifyErr = null;
          serviceErr = '';
          serviceRawText = '';
          renderStep();
          scrollModalTop();
          return;
        }
        const errMsg = (checkRes && checkRes.reason) || 'Service IA momentanément indisponible ou réponse illisible. Réessayez dans un instant.';
        const errRaw = (checkRes && checkRes.rawText) || '';
        if (fromDone) {
          doneRecheckErr = errMsg;
          doneRecheckRaw = errRaw;
          doneRecheckOk = '';
          renderStep();
          return;
        }
        serviceErr = errMsg;
        serviceRawText = errRaw;
        lastVerifyErr = null;
        contestState = null;
        step = 1;
        wantFocusStep1 = false;
        renderStep();
        scrollModalTop();
        return;
      }
      const reasonTxt = checkRes.reason || `Ce n’est pas ${gName || 'ce suspect'} car il ne respecte pas tous les indices de l’enquête.`;
      if (fromDone) {
        b.status = 'doing';
        b.culprit = ''; b.culpritId = ''; b.culpritValues = null; b.lastVerdict = null;
        if (S.dyn && S.dyn._solution) {
          S.dyn._solution = null;
          await dbPut('files', JSON.parse(JSON.stringify(S.dyn)), b.id);
        }
        sol = null; b._sol = null;
        b.attempts = (b.attempts || []).filter(a => !(a && a.ok && Array.isArray(a.values) && a.values.join('|') === valsKey));
        V.redrawAll(); updateSuspectBadge();
      }
      b.attempts = b.attempts || [];
      if (!b.attempts.some(a => a && !a.ok && Array.isArray(a.values) && a.values.join('|') === valsKey)) {
        b.attempts.push({ name: gName, idVal: gId, values: [...vals], ok: false, at: Date.now() });
      }
      b.draftAttempt = null;
      await doSave(true);
      lastVerifyErr = { vals: [...vals], reason: reasonTxt, checks: checkRes.checks || [] };
      errHelpCheck = null;
      errReduceMsg = '';
      contestState = { busy: false, note: instr, result: null };
      serviceErr = '';
      serviceRawText = '';
      doneRecheckErr = '';
      doneRecheckOk = '';
      doneRecheckRaw = '';
      draft = { values: sc.fields.map((_, i) => vals[i] || ''), name: gName, idVal: gId };
      step = 1;
      wantFocusStep1 = false;
      renderStep();
      scrollModalTop();
    }

    if (step === 1) {
      const aidHelper = getDynAidHelpers();
      const inputs = sc.fields.map((lbl, i) =>
        h('input', {
          type: 'text',
          placeholder: lbl + '…',
          value: draft.values[i] || '',
          disabled: isCheckingGuess,
          style: 'font-size:17px',
          oninput: e => {
            draft.values[i] = e.target.value;
            draft.name = draft.values[0] || '';
            draft.idVal = draft.values.slice(1).filter(Boolean).join(' · ');
          }
        }));
      const confirmGuessedSuspect = async vals => {
        const gName = (vals && vals[0]) || '';
        const gId = (vals || []).slice(1).filter(Boolean).join(' · ');
        b.culprit = gName; b.culpritId = gId; b.culpritValues = [...vals]; b.status = 'done';
        const targetKey = vals.join('|');
        let prevFailIdx = -1;
        if (Array.isArray(b.attempts)) {
          for (let ai = b.attempts.length - 1; ai >= 0; ai--) {
            const a = b.attempts[ai];
            if (a && !a.ok && Array.isArray(a.values) && a.values.join('|') === targetKey) { prevFailIdx = ai; break; }
          }
        }
        if (prevFailIdx >= 0) b.attempts.splice(prevFailIdx, 1);
        (b.attempts = b.attempts || []).push({ name: b.culprit, idVal: b.culpritId, values: [...vals], ok: true, at: Date.now() });
        b.draftAttempt = null; V.redrawAll(); updateSuspectBadge(); await doSave();
        step = 'done';
        lastVerifyErr = null;
        contestState = null;
        renderStep();
        if (S.settings.backupDays) setTimeout(() => backupPrompt('end'), 900);
      };
      const makeContestBox = () => {
        if (!lastVerifyErr) return null;
        const st = contestState || { busy: false, note: verifyHint, result: null };
        const checks = Array.isArray(lastVerifyErr.checks) ? lastVerifyErr.checks : [];
        const noteInp = h('textarea', {
          rows: 2,
          placeholder: 'Ex. : le matricule correspond à toute la ligne, ne pas inventer de chiffre…',
          disabled: !!st.busy,
          style: 'font-size:12.5px;margin-top:6px;padding:7px 9px;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.22);color:#fff;border-radius:7px;width:100%;box-sizing:border-box;resize:vertical;font-family:inherit',
          oninput: e => {
            verifyHint = e.target.value;
            contestState = Object.assign({}, contestState || { busy: false, note: '', result: null }, { note: e.target.value });
          }
        }, st.note != null ? st.note : verifyHint);
        const runContest = async () => {
          const curNote = noteInp.value.trim();
          persistHint(curNote);
          contestState = { busy: true, note: curNote, result: null };
          renderStep();
          const res = await contestGuessWithAi(b, S.dyn, sol, lastVerifyErr.vals, sc, lastVerifyErr.reason, curNote);
          if (res && res.updatedSol) sol = res.updatedSol;
          if (res && res.status === 'new_solution') {
            lastVerifyErr.reason = `La solution enregistrée a été corrigée suite à la revérification, mais « ${lastVerifyErr.vals[0] || 'ce suspect'} » reste écarté : ${res.explanation}`;
          }
          contestState = { busy: false, note: curNote, result: res };
          renderStep();
        };
        return h('div', { style: 'margin:0 0 12px' },
          h('div', { class: 'aid-res warn', style: 'padding:10px 12px;margin:0' },
            h('div', { style: 'font-weight:700;font-size:14px;overflow-wrap:anywhere' }, lastVerifyErr.reason),
            checks.length ? h('details', { style: 'margin-top:6px;font-size:12px' },
              h('summary', { style: 'cursor:pointer;color:#ffe3e3;font-weight:600' }, `Voir la confrontation indice par indice (${checks.length})`),
              h('div', { style: 'margin-top:6px;display:flex;flex-direction:column;gap:4px;max-height:180px;overflow:auto;padding-right:4px' },
                checks.map(ck => h('div', { style: 'line-height:1.35;color:#fff;overflow-wrap:anywhere' },
                  (ck.status === 'pass' ? '✓ ' : (ck.status === 'fail' ? '✕ ' : '? ')) + `Indice ${ck.clue} : ${ck.detail || (ck.status === 'pass' ? 'conforme' : 'non conforme')}`)))) : null,
            h('div', { style: 'font-size:12px;font-weight:500;margin-top:8px;color:#ffe3e3' }, 'Précision / instruction pour réorienter l’IA (optionnel) :'),
            b.kind === 'dynamic' ? noteInp : null,
            h('div', { class: 'aid-btns', style: 'margin-top:8px;gap:6px;flex-wrap:wrap' },
              b.kind === 'dynamic' ? h('button', {
                class: 'btn sm',
                disabled: !!st.busy,
                onclick: runContest
              }, st.busy ? 'Revérification en cours…' : '⚖️ Revérifier avec l’IA') : null,
              h('button', {
                class: 'btn sm',
                disabled: !!st.busy,
                onclick: () => confirmGuessedSuspect(lastVerifyErr.vals)
              }, '✓ C’est bien lui (site officiel)'))),
          st.result ? h('div', {
            class: 'aid-res ' + (st.result.status === 'user_right' ? 'ok' : (st.result.status === 'new_solution' ? 'ok' : 'warn')),
            style: 'margin:8px 0 0;padding:10px 12px'
          },
            h('div', { style: 'font-weight:700;font-size:13px;margin-bottom:4px' },
              st.result.status === 'user_right'
                ? '✓ Vous aviez raison — la réponse précédente a été corrigée !'
                : (st.result.status === 'new_solution'
                  ? '↻ Enquête ré-analysée et solution mise à jour'
                  : (st.result.status === 'user_wrong'
                    ? '✕ Contestation vérifiée : ce suspect est bien éliminé'
                    : '⚠️ Revérification non concluante'))),
            h('div', { style: 'font-size:13px;line-height:1.45;overflow-wrap:anywhere' }, st.result.explanation),
            st.result.status === 'user_right' ? h('div', { style: 'margin-top:8px' },
              h('button', {
                class: 'btn pri sm',
                onclick: () => confirmGuessedSuspect(lastVerifyErr.vals)
              }, `✓ Valider « ${lastVerifyErr.vals[0] || 'ce suspect'} » maintenant`)) : null) : null);
      };
      const step1HintInp = (b.kind === 'dynamic' && !lastVerifyErr) ? h('textarea', {
        rows: 2,
        placeholder: 'Ex. : le matricule correspond à toute la ligne, ne pas inventer de chiffre…',
        disabled: isCheckingGuess,
        style: 'width:100%;box-sizing:border-box;font-size:13.5px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:#161a24;color:var(--ink);resize:vertical;font-family:inherit',
        oninput: e => { verifyHint = e.target.value; }
      }, verifyHint) : null;
      put(body,
        serviceErr ? h('div', { class: 'aid-res warn', style: 'margin:0 0 12px;padding:10px 12px;font-size:13px;line-height:1.45' },
          h('div', { style: 'font-weight:700;margin-bottom:3px' }, 'Vérification impossible pour le moment'),
          h('div', { style: 'overflow-wrap:anywhere' }, serviceErr),
          serviceRawText ? h('details', { style: 'margin-top:6px;font-size:12px' },
            h('summary', { style: 'cursor:pointer;color:#ffe3e3;font-weight:600' }, 'Voir la réponse complète de l’IA'),
            h('pre', { style: 'white-space:pre-wrap;word-break:break-word;margin:6px 0 0;max-height:220px;overflow:auto;font-family:inherit;line-height:1.4' }, serviceRawText)) : null,
          h('div', { style: 'font-size:12px;color:#ffe3e3;margin-top:8px' }, 'Ajoutez si besoin une précision dans « Consigne pour l’IA » ci-dessous, puis relancez.'),
          h('div', { class: 'aid-btns', style: 'margin-top:8px' },
            h('button', {
              class: 'btn sm',
              disabled: isCheckingGuess,
              onclick: async () => {
                const curVals = inputs.map(inp => inp.value.trim());
                if (curVals.some(v => !v)) { toast('Complétez les informations du suspect avant de relancer.'); return; }
                const curHint = step1HintInp ? step1HintInp.value.trim() : verifyHint.trim();
                await runDirectVerify(curVals, { forceAi: true, instruction: curHint });
              }
            }, isCheckingGuess ? 'Vérification…' : '↻ Réessayer avec l’IA'))) : null,
        makeContestBox(),
        (lastVerifyErr && aidHelper) ? h('div', { class: 'aid-card', style: 'margin:0 0 12px' },
          h('strong', {}, 'Coup de pouce rapide'),
          h('small', {}, aidHelper.unmarkedCount
            ? `${aidHelper.unmarkedCount} suspect${aidHelper.unmarkedCount > 1 ? 's' : ''} encore non marqué${aidHelper.unmarkedCount > 1 ? 's' : ''}.`
            : 'Tous les suspects innocents ont déjà été marqués.'),
          h('div', { class: 'aid-btns', style: 'margin-bottom:6px' },
            h('button', {
              class: 'btn sm',
              onclick: () => {
                errHelpCheck = aidHelper.isMarked() ? 'hit' : 'safe';
                renderStep();
              }
            }, 'Le suspect a-t-il été surligné / barré ?')),
          errHelpCheck === 'safe' ? h('div', { class: 'aid-res ok', style: 'margin:6px 0' }, 'Rassurez-vous : le vrai coupable n’est ni barré ni surligné (toujours en jeu).') : null,
          errHelpCheck === 'hit' ? h('div', { class: 'aid-res warn', style: 'margin:6px 0' },
            h('div', {}, 'Attention : le vrai coupable a été barré ou surligné par erreur !'),
            h('div', { class: 'aid-btns', style: 'margin-top:6px' },
              h('button', {
                class: 'btn sm',
                onclick: () => {
                  aidHelper.clearCulpritMark();
                  errHelpCheck = 'cleared';
                  toast('Marquage du coupable retiré ✓', 2200);
                  renderStep();
                }
              }, 'Retirer son marquage discrètement'))) : null,
          errHelpCheck === 'cleared' ? h('div', { class: 'aid-res ok', style: 'margin:6px 0' }, 'Marquage du coupable retiré sans le révéler ✓') : null,
          h('div', { style: 'font-size:12px;color:var(--mut);margin:8px 0 6px' }, 'Réduire la liste des suspects :'),
          h('div', { class: 'aid-btns' },
            [0.8, 0.6, 0.5].map(frac => h('button', {
              class: 'btn sm',
              disabled: !aidHelper.unmarkedCount,
              onclick: () => {
                const n = aidHelper.eliminatePct(frac);
                if (n > 0) errReduceMsg = `${n} suspect${n > 1 ? 's' : ''} retiré${n > 1 ? 's' : ''} (-${Math.round(frac * 100)} %) ✓`;
                renderStep();
              }
            }, `-${Math.round(frac * 100)} %`))),
          errReduceMsg ? h('div', { class: 'aid-res ok', style: 'margin:6px 0 0' }, errReduceMsg) : null) : null,
        h('p', { style: 'margin:0 0 10px' }, lastVerifyErr
          ? 'Proposer un autre suspect :'
          : ((sol && sol.solved)
            ? 'Indiquez les informations du suspect que vous pensez être le coupable :'
            : 'Indiquez les informations du suspect que vous pensez être le coupable avant de vérifier :')),
        inputs.map((inp, i) => h('div', { style: 'margin-bottom:10px' }, h('div', { style: 'font-size:13px;color:var(--mut);margin-bottom:4px' }, sc.fields[i]), inp)),
        step1HintInp ? h('div', { style: 'margin-bottom:10px' },
          h('div', { style: 'font-size:13px;color:var(--mut);margin-bottom:4px' }, 'Consigne pour l’IA (optionnel)'),
          step1HintInp) : null,
        h('div', { style: 'display:flex;justify-content:flex-end;margin-bottom:6px' },
          h('button', { class: 'btn sm', onclick: () => { m.close(); setTimeout(() => openSuspectSetup({ onDone: () => openValidate() }), 50); } }, 'Modifier les infos demandées')),
        (sol && sol.solved) ? h('details', { class: 'dg', style: 'margin-top:8px;border-top:1px solid var(--bd);padding-top:6px' },
          h('summary', { style: 'font-size:13px;color:var(--mut)' }, h('span', {}, 'Ou ouvrir le site officiel')),
          makeSiteBox(false)) : null,
        (b.attempts && b.attempts.filter(a => !a.ok).length) ? h('div', { style: 'margin-top:8px' },
          h('div', { class: 'hint' }, 'Déjà testés (incorrects — toucher pour recharger et revérifier) :'),
          h('div', { class: 'att-list' }, b.attempts.filter(a => !a.ok).map(a => {
            const aVals = Array.isArray(a.values) && a.values.length
              ? a.values
              : [a.name || '', a.idVal || ''];
            const lbl = '✕ ' + (aVals.filter(Boolean).join(' · ') || a.name || '');
            return h('button', {
              type: 'button',
              class: 'att-pill',
              disabled: isCheckingGuess,
              onclick: () => {
                sc.fields.forEach((_, i) => {
                  const v = aVals[i] || '';
                  draft.values[i] = v;
                  if (inputs[i]) inputs[i].value = v;
                });
                draft.name = draft.values[0] || '';
                draft.idVal = draft.values.slice(1).filter(Boolean).join(' · ');
                toast('Suspect rechargé — ajoutez une consigne si besoin et vérifiez ✓', 2400);
                if (step1HintInp) step1HintInp.focus();
                else if (inputs[0]) inputs[0].focus();
              }
            }, lbl);
          }))) : null);
      const canDirectVerify = b.kind === 'dynamic' || (sol && sol.solved);
      setBtns([
        { label: lastVerifyErr ? 'Fermer' : 'Annuler', value: 0 },
        {
          label: isCheckingGuess ? 'Confrontation aux indices…' : (canDirectVerify ? '✓ Vérifier ce suspect' : 'Continuer →'),
          cls: 'pri',
          disabled: isCheckingGuess,
          close: false,
          fn: async () => {
            const vals = inputs.map(inp => inp.value.trim());
            for (let i = 0; i < vals.length; i++) {
              if (!vals[i]) { toast('Indiquez : ' + sc.fields[i]); inputs[i].focus(); return false; }
            }
            const curHint = step1HintInp ? step1HintInp.value.trim() : verifyHint.trim();
            draft = { values: vals, name: vals[0] || '', idVal: vals.slice(1).join(' · ') };
            if (canDirectVerify) {
              await runDirectVerify(vals, { instruction: curHint });
              return false;
            }
            b.draftAttempt = draft; changed(true); step = 2; lastVerifyErr = null; renderStep();
          }
        }
      ]);
      if (wantFocusStep1 && !isCheckingGuess) {
        wantFocusStep1 = false;
        setTimeout(() => {
          if (m && document.body.contains(m.el) && step === 1 && !isCheckingGuess && inputs[0]) {
            const act = document.activeElement;
            if (!act || act === document.body || !m.el.contains(act)) inputs[0].focus();
          }
        }, 80);
      }
    } else {
      const isSolvingNow = SOLVING_BOOKS.has(b.id);
      const progNow = SOLVE_PROGRESS.get(b.id);
      const elapsedSec = progNow ? Math.max(0, Math.floor((Date.now() - progNow.startedAt) / 1000)) : 0;
      const analyzeBtn = (!sol || !sol.solved) && b.kind === 'dynamic'
        ? h('div', { style: 'margin:10px 0 6px' },
          b._solError && !isSolvingNow ? h('div', { class: 'aid-res warn', style: 'margin:0 0 8px' }, b._solError) : null,
          h('button', {
            class: 'btn pri',
            style: 'width:100%',
            disabled: isSolvingNow,
            onclick: async ev => {
              const btn = ev.currentTarget;
              btn.disabled = true;
              btn.textContent = 'Préparation en cours…';
              sol = await solveDynBook(b.id, { silent: false });
              if (m && document.body.contains(m.el)) renderStep();
            }
          }, isSolvingNow
            ? `${(progNow && progNow.phase) || 'Préparation en cours…'}${elapsedSec ? ` (${elapsedSec} s)` : ''}`
            : 'Activer la vérification directe dans l’app'))
        : null;

      put(body,
        h('div', { class: 'hint' }, 'Proposition retenue :'),
        sc.fields.map((lbl, i) => draft.values[i] ? mkCard(lbl, draft.values[i]) : null),
        (sol && sol.solved)
          ? [
            h('div', { style: 'margin:12px 0 8px' },
              h('button', { class: 'btn pri', style: 'width:100%;padding:12px 14px;font-size:15px', disabled: isSolvingNow || isCheckingGuess, onclick: () => runDirectVerify(draft.values) },
                isCheckingGuess ? 'Vérification…' : (isSolvingNow ? `${(progNow && progNow.phase) || 'Préparation…'}${elapsedSec ? ` (${elapsedSec} s)` : ''}` : '✓ Vérifier directement dans l’app'))),
            h('details', { class: 'dg', style: 'margin-top:10px;border-top:1px solid var(--bd);padding-top:6px' },
              h('summary', { style: 'font-size:13px;color:var(--mut)' }, h('span', {}, 'Ou vérifier sur le site officiel')),
              makeSiteBox(true))
          ]
          : [
            analyzeBtn,
            h('div', { style: 'margin:10px 0 4px;font-size:13px;color:var(--mut)' }, '1. Vérifiez sur le site officiel :'),
            makeSiteBox(false),
            h('div', { style: 'font-size:13px;color:var(--mut);margin-top:6px' }, '2. De retour ici, quel est le verdict du site ?')
          ]);

      if (sol && sol.solved) {
        setBtns([
          { label: '← Modifier', close: false, fn: () => { step = 1; renderStep(); } },
          { label: 'Fermer', value: 0 }
        ]);
      } else {
        setBtns([
          { label: '← Modifier', close: false, fn: () => { step = 1; renderStep(); } },
          {
            label: '✕ Pas le bon',
            cls: 'bad',
            close: false,
            fn: () => {
              (b.attempts = b.attempts || []).push({ name: draft.name, idVal: draft.idVal, values: draft.values, ok: false, at: Date.now() });
              b.draftAttempt = null; changed();
              lastVerifyErr = { vals: [...draft.values], reason: `Ce n’est pas ${draft.name || 'ce suspect'} — continuez vos recherches !` };
              errHelpCheck = null; errReduceMsg = '';
              draft = { values: sc.fields.map(() => ''), name: '', idVal: '' };
              step = 1;
              renderStep();
            }
          },
          {
            label: '✓ C’était le bon !',
            cls: 'ok',
            close: false,
            fn: async () => {
              b.culprit = draft.name; b.culpritId = draft.idVal || ''; b.culpritValues = draft.values; b.status = 'done';
              (b.attempts = b.attempts || []).push({ name: b.culprit, idVal: b.culpritId, values: draft.values, ok: true, at: Date.now() });
              b.draftAttempt = null; V.redrawAll(); updateSuspectBadge(); await doSave();
              step = 'done';
              renderStep();
              if (S.settings.backupDays) setTimeout(() => backupPrompt('end'), 900);
            }
          }
        ]);
      }
    }
  }
  renderStep();
  m = openModal('Valider le suspect', body, mf.map(bt => ({ ...bt, fn: bt.close === false ? async () => { await bt.fn(m); return false; } : bt.fn })));
  const onSolveValidate = id => {
    if (id !== b.id || !m || !document.body.contains(m.el)) return;
    resolveBookSolution(b).then(nextSol => {
      sol = nextSol;
      if (!m || !document.body.contains(m.el)) return;
      if (step === 1) {
        const act = document.activeElement;
        const typingInModal = act && m.el.contains(act) && (act.tagName === 'INPUT' || act.tagName === 'TEXTAREA');
        if (typingInModal || isCheckingGuess) return;
      }
      if (step === 'done') return;
      renderStep();
    });
  };
  const tickValidate = setInterval(() => {
    if (!m || !document.body.contains(m.el)) { clearInterval(tickValidate); return; }
    if (SOLVING_BOOKS.has(b.id) && step !== 1 && step !== 'done') renderStep();
  }, 1000);
  SOLVE_LISTENERS.add(onSolveValidate);
  m.promise.finally(() => { SOLVE_LISTENERS.delete(onSolveValidate); clearInterval(tickValidate); });
}

async function openAidsModal() {
  const b = S.cur, dyn = S.dyn;
  if (!b || b.kind !== 'dynamic' || !dyn) return toast('Aides disponibles uniquement sur les enquêtes scannées');
  let sol = await resolveBookSolution(b);
  const body = h('div', {});
  let checkFeedback = null;
  let zoneFeedback = '';

  const buildMarkedSet = () => {
    const s = new Set();
    for (const a of (b.ann || [])) {
      if (a.sid != null && (a.t === 'x' || a.t === 'h')) s.add(String(a.sid));
    }
    return s;
  };

  const getCanonicalList = () => (dyn.suspects || []).map((s, k) => ({
    s,
    k,
    sid: String(s.id != null ? s.id : `${s.page_num || 1}_${k + 1}`)
  }));

  const resolveCulpritSid = () => {
    if (!sol || !sol.solved) return '';
    const list = getCanonicalList();
    if (sol.sid && list.some(x => x.sid === String(sol.sid))) return String(sol.sid);
    const nom = (sol.name || (sol.culprit && sol.culprit.nom)) ? foldMatch(sol.name || sol.culprit.nom) : '';
    if (nom) {
      const m = list.find(x => foldMatch(x.s.nom) === nom);
      if (m) return m.sid;
    }
    return String(sol.sid || '');
  };

  const renderBody = () => {
    body.innerHTML = '';
    const isSolving = SOLVING_BOOKS.has(b.id);
    if (isSolving) {
      const prog = SOLVE_PROGRESS.get(b.id);
      const elapsedSec = prog ? Math.max(0, Math.floor((Date.now() - prog.startedAt) / 1000)) : 0;
      put(body,
        h('div', { class: 'aid-card' },
          h('strong', {}, `Préparation des aides en cours…${elapsedSec ? ` (${elapsedSec} s)` : ''}`),
          h('small', {}, `${(prog && prog.phase) || 'Vérification des indices en cours…'}`),
          h('div', { class: 'aid-btns' },
            h('button', { class: 'btn pri', disabled: true }, 'Préparation en cours…'))));
      return;
    }
    if (!sol || !sol.solved) {
      const errText = b._solError || '';
      put(body,
        h('div', { class: 'aid-card' },
          h('strong', {}, 'Aides d’enquête indisponibles'),
          h('small', {}, 'Les indices de cette enquête n’ont pas encore pu être indexés pour les aides.'),
          errText ? h('div', { class: 'aid-res warn', style: 'margin:6px 0 8px' }, errText) : null,
          h('div', { class: 'aid-btns' },
            h('button', {
              class: 'btn pri',
              onclick: async ev => {
                const btn = ev.currentTarget;
                btn.disabled = true; btn.textContent = 'Préparation en cours…';
                await solveDynBook(b.id, { silent: false });
                sol = await resolveBookSolution(b);
                renderBody();
              }
            }, 'Activer les aides maintenant'))));
      return;
    }

    const culpritSid = resolveCulpritSid();
    const allList = getCanonicalList();
    const markedSet = buildMarkedSet();
    const unmarkedInnocents = allList.filter(x => x.sid !== culpritSid && !markedSet.has(x.sid));
    const meta = (V.getDynAidMeta && V.getDynAidMeta()) || { isNativePaged: false, pages: [], cardMap: [] };
    const pIdxBySid = new Map(meta.cardMap.map(c => [String(c.sid), c.pIdx]));
    const innocentPages = (meta.isNativePaged && meta.pages.length > 1)
      ? meta.pages.filter(p => !p.sids.includes(culpritSid) && !(b.disabled || []).includes(p.idx) && !p.hidden)
      : [];

    const eliminateInnocents = frac => {
      if (!unmarkedInnocents.length) return toast('Tous les suspects innocents sont déjà marqués');
      const count = Math.max(1, Math.min(unmarkedInnocents.length, Math.round(unmarkedInnocents.length * frac)));
      const pool = [...unmarkedInnocents];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked = pool.slice(0, count);
      const before = snap();
      for (const item of picked) {
        const pIdx = pIdxBySid.has(item.sid) ? pIdxBySid.get(item.sid) : 0;
        b.ann.push({ id: uid(), t: 'x', sid: item.sid, page: pIdx, clue: null, color: '#ef4444' });
      }
      pushUndo(before);
      if (b.status === 'new') b.status = 'doing';
      V.redrawDynAll();
      if (V.repackDyn) V.repackDyn();
      updateSuspectBadge();
      updatePageStrip();
      changed();
      checkFeedback = null;
      toast(`${picked.length} suspect${picked.length > 1 ? 's' : ''} innocent${picked.length > 1 ? 's' : ''} retiré${picked.length > 1 ? 's' : ''} ✓`, 2600);
      renderBody();
    };

    const hideInnocentPages = () => {
      if (!innocentPages.length) return toast('Aucune page innocente restante à masquer');
      const count = Math.max(1, Math.ceil(innocentPages.length * 0.5));
      const pool = [...innocentPages];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked = pool.slice(0, count);
      const before = snap();
      b.disabled = [...new Set([...(b.disabled || []), ...picked.map(p => p.idx)])];
      pushUndo(before);
      if (b.status === 'new') b.status = 'doing';
      V.refreshHidden();
      V.redrawDynAll();
      if (picked.some(p => p.idx === V.curPage)) {
        const nxt = meta.pages.find(p => !b.disabled.includes(p.idx) && !p.hidden);
        if (nxt) V.goTo(nxt.idx, true);
      }
      pagesUI();
      updatePageStrip();
      changed();
      toast(`${picked.length} page${picked.length > 1 ? 's' : ''} innocente${picked.length > 1 ? 's' : ''} masquée${picked.length > 1 ? 's' : ''} ✓`, 2600);
      renderBody();
    };

    const culpritIdx = allList.findIndex(x => x.sid === culpritSid);
    const halfText = culpritIdx >= 0
      ? (culpritIdx < Math.ceil(allList.length / 2)
        ? 'Le coupable se trouve dans la première moitié des suspects.'
        : 'Le coupable se trouve dans la seconde moitié des suspects.')
      : 'Position exacte indisponible.';

    put(body,
      h('div', { class: 'hint', style: 'margin-bottom:8px' }, 'Ces aides vérifient votre avancée par rapport aux indices sans jamais révéler le coupable.'),
      h('div', { class: 'aid-card' },
        h('strong', {}, 'Vérifier votre avancée'),
        h('small', {}, 'Contrôle si vous avez déjà barré ou surligné le coupable par erreur.'),
        h('div', { class: 'aid-btns' },
          h('button', {
            class: 'btn pri sm',
            onclick: () => {
              const hit = buildMarkedSet().has(culpritSid);
              checkFeedback = hit ? 'hit' : 'safe';
              renderBody();
            }
          }, 'Le coupable est-il barré ?')),
        checkFeedback === 'safe' ? h('div', { class: 'aid-res ok' }, 'Rassurez-vous : le coupable est toujours en jeu (non barré / non surligné).') : null,
        checkFeedback === 'hit' ? h('div', { class: 'aid-res warn' },
          h('div', {}, 'Attention : vous avez barré ou surligné le coupable !'),
          h('div', { class: 'aid-btns' },
            h('button', {
              class: 'btn sm',
              onclick: () => {
                const before = snap();
                b.ann = (b.ann || []).filter(a => String(a.sid || '') !== culpritSid);
                pushUndo(before);
                V.redrawDynAll();
                if (V.repackDyn) V.repackDyn();
                updateSuspectBadge();
                updatePageStrip();
                changed();
                checkFeedback = 'cleared';
                toast('Marquage du coupable retiré sans le révéler ✓');
                renderBody();
              }
            }, 'Retirer discrètement son marquage'))) : null,
        checkFeedback === 'cleared' ? h('div', { class: 'aid-res ok' }, 'Marquage du coupable retiré sans révéler son identité ✓') : null),

      h('div', { class: 'aid-card' },
        h('strong', {}, 'Éliminer des suspects innocents'),
        h('small', {}, unmarkedInnocents.length
          ? `${unmarkedInnocents.length} suspect${unmarkedInnocents.length > 1 ? 's' : ''} innocent${unmarkedInnocents.length > 1 ? 's' : ''} restant${unmarkedInnocents.length > 1 ? 's' : ''} non marqué${unmarkedInnocents.length > 1 ? 's' : ''}.`
          : 'Tous les suspects innocents ont déjà été marqués !'),
        h('div', { class: 'aid-btns' },
          h('button', { class: 'btn sm', disabled: !unmarkedInnocents.length, onclick: () => eliminateInnocents(0.5) }, 'Retirer 50 %'),
          h('button', { class: 'btn sm', disabled: !unmarkedInnocents.length, onclick: () => eliminateInnocents(0.6) }, 'Retirer 60 %'),
          h('button', { class: 'btn sm', disabled: !unmarkedInnocents.length, onclick: () => eliminateInnocents(0.8) }, 'Retirer 80 %'))),

      innocentPages.length ? h('div', { class: 'aid-card' },
        h('strong', {}, 'Masquer des pages innocentes'),
        h('small', {}, `${innocentPages.length} page${innocentPages.length > 1 ? 's' : ''} sans le coupable encore affichée${innocentPages.length > 1 ? 's' : ''}.`),
        h('div', { class: 'aid-btns' },
          h('button', { class: 'btn sm', onclick: hideInnocentPages },
            `Masquer ${Math.max(1, Math.ceil(innocentPages.length * 0.5))} page${Math.ceil(innocentPages.length * 0.5) > 1 ? 's' : ''}`))) : null,

      h('div', { class: 'aid-card' },
        h('strong', {}, 'Indice de zone'),
        h('small', {}, 'Indique dans quelle moitié de l’enquête chercher.'),
        h('div', { class: 'aid-btns' },
          h('button', { class: 'btn sm', onclick: () => { zoneFeedback = halfText; renderBody(); } }, 'Afficher la moitié')),
        zoneFeedback ? h('div', { class: 'aid-res ok' }, zoneFeedback) : null));
  };

  renderBody();
  const onSolveUpdate = id => {
    if (id !== b.id) return;
    resolveBookSolution(b).then(nextSol => { sol = nextSol; renderBody(); });
  };
  const tickAids = setInterval(() => {
    if (!document.body.contains(body)) { clearInterval(tickAids); return; }
    if (SOLVING_BOOKS.has(b.id)) renderBody();
  }, 1000);
  SOLVE_LISTENERS.add(onSolveUpdate);
  const modal = openModal('Aides d’enquête', body, [{ label: 'Fermer', value: 0 }]);
  modal.promise.finally(() => { SOLVE_LISTENERS.delete(onSolveUpdate); clearInterval(tickAids); });
}

/* ---------------------------------------------------------------- détection mots (pixels) */
function detectWord(g, w, hgt, px, py, sens) {
  const T = 115; const gapRows = Math.max(2, Math.round(w / 600));
  px = Math.round(px); py = Math.round(py); if (px < 0 || py < 0 || px >= w || py >= hgt) return null;
  const x0 = Math.max(0, Math.round(px - w * 0.17)), x1 = Math.min(w - 1, Math.round(px + w * 0.17));
  /* colonnes « barre » (bord sombre, trait vertical) : ignorées */
  const bc = new Map(), yA = Math.max(0, py - Math.round(w * 0.1)), yB = Math.min(hgt - 1, py + Math.round(w * 0.1));
  const isBar = x => { let v = bc.get(x); if (v === undefined) { let n = 0; for (let y = yA; y <= yB; y++) if (g[y * w + x] < T) n++; v = n > 0.9 * (yB - yA + 1); bc.set(x, v); } return v; };
  const rowInk = y => { let c = 0; for (let x = x0; x <= x1; x++) if (g[y * w + x] < T && !isBar(x) && ++c >= 2) return true; return false; };
  const tol = Math.round(w * 0.012); let y = -1;
  for (let d = 0; d <= tol; d++) { if (py - d >= 0 && rowInk(py - d)) { y = py - d; break; } if (py + d < hgt && rowInk(py + d)) { y = py + d; break; } }
  if (y < 0) return null;
  let ya = y, yb = y, miss = 0;
  for (let yy = y - 1; yy >= 0; yy--) { if (rowInk(yy)) { ya = yy; miss = 0; } else if (++miss > gapRows) break; }
  miss = 0; for (let yy = y + 1; yy < hgt; yy++) { if (rowInk(yy)) { yb = yy; miss = 0; } else if (++miss > gapRows) break; }
  const bandH = yb - ya + 1; if (bandH > w * 0.12) return null;
  const colInk = x => { if (isBar(x)) return false; let c = 0; for (let yy = ya; yy <= yb; yy++) if (g[yy * w + x] < T && ++c >= 2) return true; return false; };
  let x = -1; for (let d = 0; d <= tol * 2; d++) { if (px - d >= 0 && colInk(px - d)) { x = px - d; break; } if (px + d < w && colInk(px + d)) { x = px + d; break; } }
  if (x < 0) return null;
  const thr = Math.max(3, Math.round(bandH * 0.2 * sens));
  let xa = x, xb = x; miss = 0;
  for (let xx = x - 1; xx >= 0; xx--) { if (colInk(xx)) { xa = xx; miss = 0; } else if (++miss > thr) break; }
  miss = 0; for (let xx = x + 1; xx < w; xx++) { if (colInk(xx)) { xb = xx; miss = 0; } else if (++miss > thr) break; }
  let ya2 = yb, yb2 = ya; for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) if (g[yy * w + xx] < T && !isBar(xx)) { if (yy < ya2) ya2 = yy; if (yy > yb2) yb2 = yy; break; }
  const padx = Math.max(2, bandH * 0.1), pady = Math.max(2, bandH * 0.08);
  return { x: (xa - padx) / w, y: (ya2 - pady) / w, w: (xb - xa + 1 + padx * 2) / w, h: (yb2 - ya2 + 1 + pady * 2) / w };
}
const grayCache = new Map();
async function getGray(i) {
  if (grayCache.has(i)) return grayCache.get(i);
  const c = await renderThumb(S.doc, i + 1, 1800); const ctx = c.getContext('2d'); const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const g = new Uint8Array(c.width * c.height); for (let k = 0, j = 0; k < d.length; k += 4, j++) g[j] = (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11);
  const o = { data: g, w: c.width, h: c.height }; grayCache.set(i, o); if (grayCache.size > 3) grayCache.delete(grayCache.keys().next().value); return o;
}

/* ---------------------------------------------------------------- visionneuse */
const V = (() => {
  let vp, stage, doc, book, dynData = null, dynStageEl = null, dynCardMap = new Map(), scenesMode = false, scenesData = null, pages = [], TW = 0, TH = 0, s = 1, tx = 0, ty = 0, GAP = 8, M = 8, MAXZ = 6;
  let ready = false, laid = false, userMoved = false, snapT = 0, crispScale = 1;
  let dynNativePaged = false, dynSourceEntries = [], dynSig = '', isRebuildingDyn = false, dynAllMeta = [];
  let ptrs = new Map(), gest = null, raf = 0, vis = 0, hiT = 0, posT = 0, pinchUntil = 0, lastTap = { t: 0, x: 0, y: 0 }, docGen = 0, lastDynSid = null, lastDynRefSid = null;
  const CARD_BATCH = 36;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const api = { curPage: 0 };
  const NS = 'http://www.w3.org/2000/svg';
  const horiz = () => scenesMode ? ((book && book.sceneScroll ? book.sceneScroll : 'h') === 'h') : (S.settings.scroll === 'h');
  api.isScenesMode = () => scenesMode;
  api.isNativePaged = () => scenesMode ? (pages.length > 1) : dynNativePaged;
  api.pageCount = () => pages.length || (book ? book.numPages : 1) || 1;

  api.init = () => {
    vp = $('#vp'); stage = $('#stage');
    vp.addEventListener('pointerdown', onDown); vp.addEventListener('pointermove', onMove);
    vp.addEventListener('pointerup', onUp); vp.addEventListener('pointercancel', onUp);
    vp.addEventListener('scroll', () => { vp.scrollTop = 0; vp.scrollLeft = 0; });
    vp.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.ctrlKey) {
        const r = vp.getBoundingClientRect();
        zoomAt(e.clientX - r.left, e.clientY - r.top, s * Math.exp(-e.deltaY * 0.01));
      } else if (horiz() && s <= 1.02) {
        const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        tx -= delta;
        ty = 0;
        clampT(); applyT();
      } else {
        tx -= e.deltaX; ty -= e.deltaY; clampT(); applyT();
      }
    }, { passive: false });
    new ResizeObserver(() => api.layout()).observe(vp);
  };
  api.cancelMotion = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  api.setScrollMode = () => {
    let keepSid = null;
    if (dynData && ready) {
      const cand = findAnchorCandidates();
      keepSid = (cand && cand.el && cand.el.dataset && cand.el.dataset.sid) || lastDynSid || null;
      if (keepSid) lastDynSid = keepSid;
    }
    const p = api.curPage;
    s = 1; tx = 0; ty = 0;
    if (dynData) {
      if (keepSid && book) book.pos = { ...(book.pos || { v: 3 }), v: 3, page: p, sid: keepSid, zoom: 1 };
      if (!dynNativePaged) {
        rebuildDynDom(true);
        return;
      }
    }
    doLayout();
    api.goTo(p, false);
  };
  api.unload = () => {
    exitCrisp(); ready = false; laid = false; docGen++; pages = []; dynData = null; dynStageEl = null; scenesMode = false; scenesData = null; dynCardMap.clear(); dynAllMeta = []; lastDynSid = null; lastDynRefSid = null;
    dynNativePaged = false; dynSourceEntries = []; dynSig = '';
    if (stage) stage.innerHTML = ''; doc = null; grayCache.clear();
    const zr = $('#zrst'); if (zr) zr.classList.add('hidden');
  };
  api.refreshNum = () => { const pin = $('#pin'); if (pin && document.activeElement !== pin) pin.value = api.curPage + 1; const pt = $('#ptot'); if (pt) pt.textContent = '/ ' + api.pageCount(); };
  api.resetZoom = () => { if (!vp || (!doc && !dynData && !scenesMode)) return; zoomAt(vp.clientWidth / 2, vp.clientHeight / 2, 1); };

  const DYN_SKIP_KEYS = new Set(['id', 'page_num', 'ordre_page', 'nouvelle_ligne', 'nom', 'atelier', 'poste', 'anciennete', 'code', 'img', 'badges', 'badgeGroups']);
  const isChipsList = list => list.length > 0 && list.every(x => !x.img && !x.atelier && !x.poste && x.anciennete == null && !x.code && !(x.badges && x.badges.length) && !(x.badgeGroups && x.badgeGroups.length));
  function dynCrossSvg(col, strokeW = 12) {
    const sh = S.settings.shape || 'cross';
    let inner = '<path d="M14 14L86 86M86 14L14 86"/>';
    if (sh === 'square') inner = '<rect x="10" y="10" width="80" height="80" rx="8"/>';
    else if (sh === 'custom' && S.settings.custom && S.settings.custom.length) {
      inner = '<path d="' + S.settings.custom.map(st => st.map((p, k) => (k ? 'L' : 'M') + (8 + p[0] * 84).toFixed(1) + ' ' + (8 + p[1] * 84).toFixed(1)).join('')).join('') + '"/>';
    }
    return `<g fill="none" stroke="${col}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92">${inner}</g>`;
  }

  function findAnchorCandidates(opts = {}) {
    if (!dynData || !vp || !pages[api.curPage]) return null;
    const curPgObj = pages[api.curPage];
    const pgEl = curPgObj.el;
    if (!pgEl || pgEl.style.display === 'none') return null;
    const vr = vp.getBoundingClientRect();
    const freeHide = !!(dynStageEl && dynStageEl.classList.contains('dyn-free') && dynStageEl.classList.contains('hide-hl'));
    const hz = horiz();
    const viewTop = vr.top - 220, viewBot = vr.bottom + 220;
    const pool = (curPgObj.sids && curPgObj.sids.length)
      ? curPgObj.sids.map(sid => { const e = dynCardMap.get(sid); return e ? e.el : null; }).filter(Boolean)
      : [...pgEl.querySelectorAll('[data-sid]')];
    const elements = [];
    for (let i = 0; i < pool.length; i++) {
      const el = pool[i];
      if (freeHide && (el.classList.contains('is-h') || el.classList.contains('is-x'))) continue;
      if (el.offsetWidth <= 0 || el.offsetHeight <= 0) continue;
      elements.push(el);
    }
    if (!elements.length) return null;

    // Group visible suspects near viewport into visual rows (sorted top -> bottom, left -> right)
    const rows = [];
    const nearEls = [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (!hz && elements.length > 36 && (r.bottom < viewTop || r.top > viewBot)) continue;
      nearEls.push({ el, r });
    }
    const chosenList = nearEls.length ? nearEls : elements.slice(0, 24).map(el => ({ el, r: el.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.r.height > 0);
    chosenList.forEach(({ el, r }) => {
      const existingRow = rows.find(row => Math.abs(row.top - r.top) < 16);
      if (existingRow) existingRow.items.push({ el, r });
      else rows.push({ top: r.top, items: [{ el, r }] });
    });
    if (!rows.length) return null;
    rows.sort((a, b) => a.top - b.top);
    rows.forEach(row => row.items.sort((a, b) => a.r.left - b.r.left));

    const makeResult = (refEl, extraList = []) => {
      const r = refEl.getBoundingClientRect();
      const fallbacks = [];
      const seen = new Set([refEl]);
      for (const el of extraList) {
        if (!el || seen.has(el)) continue;
        seen.add(el);
        fallbacks.push({ el, top: el.getBoundingClientRect().top });
      }
      return { vr, el: refEl, top: r.top, fallbacks };
    };

    // On Undo/Redo, keep locking onto the exact same immobile visible reference card so hidden suspects reappear around it
    if (opts && opts.isUndo && lastDynRefSid) {
      const prevRef = elements.find(el => el.dataset.sid === lastDynRefSid);
      if (prevRef) {
        const pr = prevRef.getBoundingClientRect();
        if (pr.bottom > vr.top - 40 && pr.top < vr.bottom + 40 && (!hz || (pr.right > vr.left - 40 && pr.left < vr.right + 40))) {
          return makeResult(prevRef, elements.slice(0, 6));
        }
      }
    }

    let targetEl = (!opts.preferVisible && lastDynSid) ? elements.find(el => el.dataset.sid === lastDynSid) : null;
    if (targetEl) {
      const tr = targetEl.getBoundingClientRect();
      if (tr.bottom <= vr.top + 4 || tr.top >= vr.bottom - 4 || (hz && (tr.right <= vr.left + 4 || tr.left >= vr.right - 4))) {
        targetEl = null;
      }
    }
    let targetRowIdx = -1;
    let targetItemIdx = -1;

    if (targetEl) {
      rows.forEach((row, rIdx) => {
        const iIdx = row.items.findIndex(item => item.el === targetEl);
        if (iIdx !== -1) {
          targetRowIdx = rIdx;
          targetItemIdx = iIdx;
        }
      });
    }

    let refEl = null;
    let extra = [];
    if (targetRowIdx !== -1) {
      const row = rows[targetRowIdx];
      if (targetItemIdx > 0) {
        // Not the first card of the row -> first suspect of the same row stays strictly immobile
        refEl = row.items[0].el;
        extra = [...row.items.map(x => x.el), ...(targetRowIdx > 0 ? rows[targetRowIdx - 1].items.map(x => x.el) : [])];
      } else if (targetRowIdx > 0) {
        // First card of the row -> card directly above it stays strictly immobile
        const prevRow = rows[targetRowIdx - 1];
        refEl = prevRow.items[0].el;
        extra = [...prevRow.items.map(x => x.el), ...row.items.slice(1).map(x => x.el)];
      } else {
        // First card of the first row -> next card on the same row (or self)
        refEl = (row.items[1] && row.items[1].el) || row.items[0].el;
        extra = row.items.map(x => x.el);
      }
      lastDynRefSid = refEl ? refEl.dataset.sid : null;
    } else if (hz) {
      const visItems = [];
      for (const row of rows) for (const it of row.items) if (it.r.right > vr.left + 8 && it.r.left < vr.right - 8) visItems.push(it);
      const midX = vr.left + vr.width * 0.5, midY = vr.top + vr.height * 0.5;
      visItems.sort((a, b) => Math.hypot((a.r.left + a.r.right) * 0.5 - midX, (a.r.top + a.r.bottom) * 0.5 - midY) - Math.hypot((b.r.left + b.r.right) * 0.5 - midX, (b.r.top + b.r.bottom) * 0.5 - midY));
      refEl = (visItems[0] && visItems[0].el) || rows[0].items[0].el;
      extra = visItems.slice(1, 6).map(x => x.el);
      if (!opts || !opts.isUndo) lastDynRefSid = refEl.dataset.sid;
    } else {
      // Fallback: pick first card of the row currently closest to viewport top (never off-screen top-left)
      const visRow = rows.find(row => row.items[0].r.bottom > vr.top + 8) || rows[0];
      refEl = visRow.items[0].el;
      extra = visRow.items.map(x => x.el);
      if (!opts || !opts.isUndo) lastDynRefSid = refEl.dataset.sid;
    }

    return makeResult(refEl, extra);
  }
  function applyAnchor(anchor) {
    if (!anchor) return;
    const candidates = [{ el: anchor.el, top: anchor.top }, ...(anchor.fallbacks || [])];
    for (const c of candidates) {
      if (!c.el || !c.el.isConnected) continue;
      const cs = getComputedStyle(c.el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const nr = c.el.getBoundingClientRect();
      if (nr.width <= 0 || nr.height <= 0) continue;
      ty += c.top - nr.top;
      clampT();
      applyT();
      break;
    }
  }
  function dynPageDoneSet() {
    const done = new Set();
    if (!dynData || !book || pages.length <= 1) return done;
    const marked = new Set();
    for (const a of (book.ann || [])) {
      if (a.sid != null && (a.t === 'x' || a.t === 'h')) marked.add(String(a.sid));
    }
    pages.forEach((p, i) => {
      if (p.sids && p.sids.length && p.sids.every(sid => marked.has(sid))) done.add(i);
    });
    return done;
  }
  api.autoDoneSet = () => dynPageDoneSet();
  api.hiddenCount = () => {
    if (!book) return 0;
    const off = S.settings && S.settings.hide && S.settings.hide.pgoff;
    const dis = (dynData && !dynNativePaged) ? [] : (book.disabled || []);
    const man = off ? [] : dis;
    const auto = dynPageDoneSet();
    const all = new Set(man);
    auto.forEach(i => all.add(i));
    return all.size;
  };
  function syncDynStageMode() {
    if (!dynStageEl || !dynData || !book) return;
    const ordered = dynOrderMatters(book, dynData);
    dynStageEl.classList.toggle('dyn-order', ordered);
    dynStageEl.classList.toggle('dyn-free', !ordered);
    dynStageEl.classList.toggle('hide-hl', !!book.hideHl);
    dynStageEl.classList.toggle('dyn-cont', !dynNativePaged && !horiz());
  }
  function syncDynEmptyPages() {
    if (!dynData || !book) return;
    const hideFree = !!book.hideHl && !dynOrderMatters(book, dynData);
    let marked = null;
    if (hideFree && pages.length <= 1) {
      marked = new Set();
      for (const a of (book.ann || [])) if (a.sid != null && (a.t === 'x' || a.t === 'h')) marked.add(String(a.sid));
    }
    for (const p of pages) {
      const sids = p.sids || [];
      const allHidden = !p.hidden && hideFree && pages.length <= 1 && (sids.length === 0 || sids.every(sid => marked.has(sid)));
      let msg = p.el.querySelector('.dyn-empty-msg');
      if (allHidden && !msg) {
        msg = h('div', { class: 'dyn-empty-msg' }, 'Tous les suspects sont marqués. Désactivez « Masquer les surlignés / barrés » dans Menu ≡ pour les revoir.');
        p.el.append(msg);
      } else if (!allHidden && msg) {
        msg.remove();
      }
    }
  }
  function syncDynAllDoneBox() {
    if (!dynStageEl || !dynData) return;
    let box = dynStageEl.querySelector('.dyn-all-done');
    const allHidden = pages.length > 1 && pages.every(p => p.hidden);
    if (allHidden) {
      if (!box) {
        box = h('div', { class: 'dyn-all-done' },
          h('b', {}, 'Toutes les pages sont complètes ✓'),
          h('p', {}, 'Tous les suspects de chaque page ont été marqués et les pages ont été masquées.'),
          h('div', { class: 'dad-acts' },
            h('button', { class: 'btn pri', onclick: openValidate }, 'Valider le coupable'),
            h('button', { class: 'btn', onclick: togglePagesAll }, 'Réafficher les pages')));
        dynStageEl.append(box);
      }
    } else if (box) {
      box.remove();
    }
  }
  function fitParchmentFont(pgEl, vh = 0, fitWidthOnly = false) {
    if (!dynData || !pgEl || pgEl.style.display === 'none') return;
    const chipsEl = pgEl.querySelector('.dchips');
    const parchEl = pgEl.querySelector('.dparchment');
    if (!chipsEl || !parchEl) return;
    const freeHide = !!(dynStageEl && dynStageEl.classList.contains('dyn-free') && dynStageEl.classList.contains('hide-hl'));
    const sig = `n|${Math.round(vp.clientWidth / 4)}|${Math.round(vh / 4)}|${fitWidthOnly ? 1 : 0}|${freeHide ? 1 : 0}|${chipsEl.className}`;
    if (pgEl.dataset.fitSig === sig) return;
    pgEl.dataset.fitSig = sig;
    chipsEl.style.removeProperty('--chip-fs');
    chipsEl.style.removeProperty('--chip-gap');
    chipsEl.style.removeProperty('--chip-cgap');
    chipsEl.style.removeProperty('--chip-lh');
    parchEl.style.removeProperty('--parch-py');
    pgEl.style.minHeight = '';
    pgEl.style.height = '';
    pgEl.style.alignSelf = '';
    parchEl.style.flex = '';
    if (freeHide) return;

    pgEl.style.minHeight = '0';
    pgEl.style.height = 'auto';
    pgEl.style.alignSelf = 'flex-start';
    parchEl.style.flex = '0 0 auto';

    const isFitLines = chipsEl.classList.contains('fit-lines');
    const isFlow = chipsEl.classList.contains('flow');
    const avail = chipsEl.clientWidth;
    let fs = isFitLines ? 15.5 : 15;
    if (isFitLines && avail > 40) {
      chipsEl.style.setProperty('--chip-fs', fs + 'px');
      chipsEl.style.setProperty('--chip-cgap', Math.max(5, Math.round(fs * 0.56)) + 'px');
      const lines = [...chipsEl.querySelectorAll('.dline')];
      let maxW = 0;
      for (const ln of lines) if (ln.scrollWidth > maxW) maxW = ln.scrollWidth;
      if (maxW > avail) {
        fs = clamp((fs * (avail - 3)) / maxW, 6.5, 15.5);
        chipsEl.style.setProperty('--chip-fs', fs.toFixed(2) + 'px');
        chipsEl.style.setProperty('--chip-cgap', Math.max(4, Math.round(fs * 0.54)) + 'px');
        for (let step = 0; step < 8; step++) {
          maxW = 0;
          for (const ln of lines) if (ln.scrollWidth > maxW) maxW = ln.scrollWidth;
          if (maxW <= avail || fs <= 6.5) break;
          fs = Math.max(6.5, fs - 0.35);
          chipsEl.style.setProperty('--chip-fs', fs.toFixed(2) + 'px');
          chipsEl.style.setProperty('--chip-cgap', Math.max(4, Math.round(fs * 0.54)) + 'px');
        }
      }
    } else if (isFlow) {
      chipsEl.style.setProperty('--chip-fs', fs + 'px');
      chipsEl.style.setProperty('--chip-cgap', Math.max(6, Math.round(fs * 0.65)) + 'px');
      chipsEl.style.setProperty('--chip-gap', Math.max(4, Math.round(fs * 0.38)) + 'px');
    }

    const maxParchH = (!fitWidthOnly && vh > 140) ? Math.max(140, vh - 20) : 0;
    if (maxParchH > 0 && parchEl.offsetHeight > maxParchH) {
      chipsEl.style.setProperty('--chip-gap', '3px');
      chipsEl.style.setProperty('--chip-lh', '1.12');
      parchEl.style.setProperty('--parch-py', '6px');
      if (parchEl.offsetHeight > maxParchH) {
        const ratio = maxParchH / Math.max(1, parchEl.offsetHeight);
        fs = clamp(fs * Math.sqrt(ratio), 5.5, fs);
        chipsEl.style.setProperty('--chip-fs', fs.toFixed(2) + 'px');
        chipsEl.style.setProperty('--chip-cgap', Math.max(4, Math.round(fs * 0.6)) + 'px');
        for (let step = 0; step < 18; step++) {
          if (parchEl.offsetHeight <= maxParchH || fs <= 5.5) break;
          fs = Math.max(5.5, fs - 0.45);
          chipsEl.style.setProperty('--chip-fs', fs.toFixed(2) + 'px');
          chipsEl.style.setProperty('--chip-cgap', Math.max(4, Math.round(fs * 0.6)) + 'px');
        }
        if (parchEl.offsetHeight > maxParchH) {
          chipsEl.style.setProperty('--chip-gap', '0px');
          chipsEl.style.setProperty('--chip-lh', '1.0');
          parchEl.style.setProperty('--parch-py', '4px');
        }
      }
    }

    pgEl.style.minHeight = '';
    pgEl.style.height = '';
    pgEl.style.alignSelf = '';
    parchEl.style.flex = '';
  }
  function computeHzCardGrid(vw, vh, hasImgsMeta, cachedLayout = null) {
    const locked = hasDynLineBreaks(dynData);
    const ui = normUI();
    const pref = locked ? 0 : (ui.dynColsHz || 0);
    const layout = cachedLayout || getDynCardLayout(book, dynData);
    const isPagedCards = dynNativePaged;
    const availW = Math.max(220, vw - 16);
    const availH = Math.max(160, vh - 16);
    const gapFor = c => (c >= 5 ? 5 : c === 4 ? 6 : c === 3 ? 7 : c === 1 ? 12 : 8);
    const allCardLists = dynSourceEntries
      .map(([, items]) => items.map(x => x.s))
      .filter(list => list.length && !isChipsList(list));
    const flatCards = allCardLists.flat();
    const maxPerPage = isPagedCards ? Math.max(1, ...allCardLists.map(l => l.length)) : 0;
    const baseCands = availW >= 960 ? [2, 3, 4, 5, 6] : availW >= 620 ? [2, 3, 4, 5] : [2, 3, 4, 5];
    const cands = pref > 0
      ? [pref]
      : (isPagedCards && maxPerPage === 1 ? [1] : (isPagedCards && maxPerPage === 2 && availH > availW * 1.15 ? [1, 2] : baseCands));
    const mediaEnabled = layout.items.some(it => it.key === 'media' && it.show);
    const hasPortrait = mediaEnabled && (hasImgsMeta || flatCards.some(x => !!x.img));
    const idealAspect = layout.mode === 'free' ? clamp(layout.ratio || 1.15, 0.72, 1.5) : (hasPortrait ? 1.2 : 0.78);

    const textCount = layout.items.filter(it => it.show && it.key !== 'media' && it.key !== 'badges').length;
    const hasBadges = layout.items.some(it => it.show && it.key === 'badges');
    let chosen = null;

    if (isPagedCards) {
      let bestScore = -1e9;
      for (const c of cands) {
        if (pref === 0 && c > maxPerPage) continue;
        const gap = gapFor(c);
        const rows = Math.max(1, Math.ceil(maxPerPage / c));
        const cellW = (availW - (c - 1) * gap) / c;
        const cellH = (availH - (rows - 1) * gap) / rows;
        const aspect = cellH / Math.max(24, cellW);
        const emptySlots = c * rows - maxPerPage;
        const lineH = cellH < 102 ? 9.5 : cellH < 132 ? 11.5 : 14;
        const estTextH = layout.mode === 'free' ? Math.max(16, textCount * 8) : (textCount * lineH + (hasBadges ? 15 : 0) + 12);
        const availImgH = hasPortrait ? Math.max(0, cellH - estTextH) : cellH;
        const imgSide = hasPortrait ? Math.min(cellW - 10, availImgH) : 0;
        const aspectPenalty = Math.abs(Math.log(Math.max(0.28, aspect / idealAspect))) * 95;
        const tooNarrow = cellW < 76 ? (76 - cellW) * 3.5 : 0;
        const tooShort = (hasPortrait && availImgH < 26) ? (26 - availImgH) * 8 : (cellH < 64 ? (64 - cellH) * 6 : 0);
        const score = (hasPortrait ? imgSide * 2.2 : Math.min(cellW, cellH) * 1.4) + cellW * 0.4 - emptySlots * 34 - aspectPenalty - tooNarrow - tooShort;
        if (!chosen || score > bestScore) {
          bestScore = score;
          chosen = { cols: c, rows, gap, cellW, cellH, zoom: 1 };
        }
      }
    } else {
      let bestScore = -1e9;
      for (const c of cands) {
        const gap = gapFor(c);
        const cellW = (availW - (c - 1) * gap) / c;
        const minCardH = layout.mode === 'free'
          ? clamp(cellW * (layout.ratio || 0.85), 76, 180)
          : (textCount * 12 + (hasBadges ? 14 : 0) + (hasPortrait ? Math.max(46, cellW * 0.45) : 14) + 12);
        const maxRows = Math.max(1, Math.floor((availH + gap) / (minCardH + gap)));
        const idealCardH = Math.max(minCardH, cellW * idealAspect);
        const targetRows = Math.max(1, Math.round((availH + gap) / (idealCardH + gap)));
        const rows = clamp(targetRows, 1, maxRows);
        const cellH = (availH - (rows - 1) * gap) / rows;
        const aspect = cellH / Math.max(24, cellW);
        const aspectPenalty = Math.abs(Math.log(Math.max(0.3, aspect / idealAspect))) * 145;
        const tooNarrow = cellW < 88 ? (88 - cellW) * 4 : 0;
        const score = cellW + rows * 16 - aspectPenalty - tooNarrow;
        if (!chosen || score > bestScore) {
          bestScore = score;
          chosen = { cols: c, rows, gap, cellW, cellH, zoom: 1 };
        }
      }
    }
    return chosen || { cols: 2, rows: 2, gap: 8, cellW: availW / 2, cellH: availH / 2, zoom: 1 };
  }
  function applyHzFixedGridStyle(gridEl, cfg) {
    if (!gridEl || !cfg) return;
    gridEl.classList.add('hz-fixed');
    gridEl.classList.toggle('hz-mini', cfg.cellH < 104 || cfg.cellW < 88);
    gridEl.classList.toggle('hz-tight', cfg.cellH >= 104 && (cfg.cellH < 146 || cfg.cellW < 118));
    gridEl.style.setProperty('--dcol', String(cfg.cols));
    gridEl.style.setProperty('--drow', String(cfg.rows));
    gridEl.style.setProperty('--card-gap', cfg.gap + 'px');
    gridEl.style.removeProperty('zoom');
    gridEl.style.removeProperty('width');
    gridEl.style.removeProperty('height');
  }
  function fitFreeCardsInPage(pgEl, onlyCards = null) {
    const cards = onlyCards || pgEl.querySelectorAll('.dcard.is-free');
    if (!cards.length) return;
    const laySig = dynData && book ? dynCardLayoutSig(book, dynData) : '';
    // Pass 1: skip cards whose geometry already matches cached afGeom, else reset & re-fit
    const activeCards = [];
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card.style.display === 'none' || card.classList.contains('is-hidden')) continue;
      const cw0 = card.offsetWidth;
      const ch0 = card.offsetHeight;
      if (cw0 < 32 || ch0 < 32) continue;
      const gSig = `${cw0}|${ch0}|${pgEl.dataset.fitSig || laySig}`;
      if (!onlyCards && card.dataset.afGeom === gSig) continue;
      card.dataset.afGeom = gSig;
      if (card.dataset.afApplied) {
        card.style.removeProperty('--af-ar-s');
        const els = card.querySelectorAll('.df-item');
        for (let j = 0; j < els.length; j++) {
          const el = els[j];
          el.style.removeProperty('--af-dx');
          el.style.removeProperty('--af-dy');
          el.style.removeProperty('--af-ar-dy');
          el.style.removeProperty('--af-s');
          el.style.removeProperty('max-width');
          if (el.classList.contains('df-media')) {
            el.style.removeProperty('width');
            el.style.removeProperty('height');
          }
        }
        delete card.dataset.afApplied;
      }
      activeCards.push(card);
    }
    if (!activeCards.length) return;

    // Pass 1b: match exact height-% proportions of photo, fonts, badges, and top/bottom gaps from editor aspect ratio
    for (let i = 0; i < activeCards.length; i++) {
      const card = activeCards[i];
      const cw = card.offsetWidth;
      const ch = card.offsetHeight;
      if (cw < 32 || ch < 32) continue;
      const edAr = parseFloat(card.dataset.edAr || card.style.getPropertyValue('--free-ar')) || 0.82;
      const arLive = cw / ch;
      let arScale = 1;
      if (arLive > edAr + 0.01) {
        const fHEd = Math.min(0.082 * edAr, 0.105);
        const fHLive = Math.min(0.082 * arLive, 0.105);
        arScale = clamp(fHEd / Math.max(0.001, fHLive), 0.55, 1);
        card.style.setProperty('--af-ar-s', arScale.toFixed(3));
        card.dataset.afApplied = '1';
      }
      const mediaEl = card.querySelector('.df-item.df-media');
      if (mediaEl && Math.abs(arLive - edAr) > 0.015) {
        const fw = parseFloat(mediaEl.style.getPropertyValue('--fw')) || 44;
        const mY = parseFloat(mediaEl.style.getPropertyValue('--fy')) || 30;
        const mHEd = Math.min(fw * edAr, fw);
        const mSizePx = Math.min((fw / 100) * cw, (mHEd / 100) * ch);
        mediaEl.style.width = `${mSizePx.toFixed(1)}px`;
        mediaEl.style.height = `${mSizePx.toFixed(1)}px`;
        card.dataset.afApplied = '1';
        const mHLive = (mSizePx / ch) * 100;
        if (Math.abs(mHLive - mHEd) > 0.5) {
          const mTopEd = clamp(mY - mHEd / 2, 1, 90);
          const mBotEd = clamp(mY + mHEd / 2, 10, 99);
          const mTopLive = clamp(mY - mHLive / 2, 1, 90);
          const mBotLive = clamp(mY + mHLive / 2, 10, 99);
          const els = card.querySelectorAll('.df-item:not(.df-media)');
          for (let j = 0; j < els.length; j++) {
            const el = els[j];
            const fy = parseFloat(el.style.getPropertyValue('--fy'));
            if (isNaN(fy)) continue;
            let fyLive = fy;
            if (fy < mTopEd) {
              fyLive = (fy / mTopEd) * mTopLive;
            } else if (fy > mBotEd) {
              fyLive = mBotLive + ((fy - mBotEd) / Math.max(1, 100 - mBotEd)) * (100 - mBotLive);
            }
            const dPx = ((fyLive - fy) / 100) * ch;
            if (Math.abs(dPx) > 0.3) el.style.setProperty('--af-ar-dy', `${dPx.toFixed(1)}px`);
          }
        }
      }
    }

    // Pass 2: batched geometry reads & non-destructive adjustment planning
    const cardPlans = [];
    for (let i = 0; i < activeCards.length; i++) {
      const card = activeCards[i];
      const cw = card.offsetWidth;
      const ch = card.offsetHeight;
      if (cw < 32 || ch < 32) continue;
      const cr = card.getBoundingClientRect();
      if (cr.width < 1 || cr.height < 1) continue;
      const sx = cw / cr.width;
      const sy = ch / cr.height;
      const padX = Math.max(3, cw * 0.028);
      const padY = Math.max(1.5, ch * 0.015);
      const availW = Math.max(18, cw - 2 * padX);

      const nodes = card.querySelectorAll('.df-item');
      const entries = [];
      for (let j = 0; j < nodes.length; j++) {
        const el = nodes[j];
        if (el.offsetWidth === 0 && el.offsetHeight === 0) continue;
        const r = el.getBoundingClientRect();
        const isMedia = el.classList.contains('df-media');
        const isBadges = el.classList.contains('df-badges');
        const isRow = el.classList.contains('df-row');
        const isWrap = el.classList.contains('is-wrap');
        const left = (r.left - cr.left) * sx;
        const right = (r.right - cr.left) * sx;
        const top = (r.top - cr.top) * sy;
        const bottom = (r.bottom - cr.top) * sy;
        const w = Math.max(1, right - left);
        const h = Math.max(1, bottom - top);
        let natW = w;
        if (!isMedia && !isBadges && !isWrap) {
          if (isRow) {
            const kids = el.children;
            let sum = 0;
            for (let k = 0; k < kids.length; k++) {
              sum += Math.max(kids[k].scrollWidth || 0, kids[k].offsetWidth || 0);
            }
            const cs = getComputedStyle(el);
            const gapPx = parseFloat(cs.columnGap || cs.gap || '0') || 0;
            natW = Math.max(w, sum + Math.max(0, kids.length - 1) * gapPx);
          } else {
            natW = Math.max(w, el.scrollWidth || 0);
          }
        }
        entries.push({
          el, isMedia, isBadges, isRow, isWrap,
          origT: top, origB: bottom,
          l: left, r: right, t: top, b: bottom,
          w, h, natW,
          cx: (left + right) / 2,
          cy: (top + bottom) / 2,
          dx: 0, dy: 0, scale: 1,
          needMaxW: false
        });
      }
      if (!entries.length) continue;

      const setWidth = (e, newW) => {
        if (e.el.classList.contains('ax-l')) e.r = e.l + newW;
        else if (e.el.classList.contains('ax-r')) e.l = e.r - newW;
        else { e.l = e.cx - newW / 2; e.r = e.cx + newW / 2; }
        e.w = newW;
        e.cx = (e.l + e.r) / 2;
      };
      const shiftX = (e, d) => { e.l += d; e.r += d; e.cx += d; e.dx += d; };
      const shiftY = (e, d) => { e.t += d; e.b += d; e.cy += d; e.dy += d; };

      // Step A1: shift horizontally to keep every element strictly inside [padX, cw - padX]; shrink only if wider than the whole card
      for (const e of entries) {
        if (e.isMedia) continue;
        if (e.natW > availW + 0.5) {
          const sc = Math.max(0.45, availW / e.natW);
          e.scale = Math.min(e.scale, sc);
          setWidth(e, e.natW * sc);
        }
        if (e.l < padX) shiftX(e, padX - e.l);
        if (e.r > cw - padX) shiftX(e, (cw - padX) - e.r);
        if (e.l < padX) shiftX(e, padX - e.l);
      }

      // Step A2: prevent same-line horizontal overlaps between separate items
      const minHGap = Math.max(3, cw * 0.025);
      const nonMedia = entries.filter(e => !e.isMedia);
      const hRows = [];
      for (const e of nonMedia.slice().sort((a, b) => a.cy - b.cy)) {
        const hit = hRows.find(row => Math.abs(row.cy - e.cy) <= Math.max(3, Math.min(row.minH, e.h) * 0.62));
        if (hit) {
          hit.items.push(e);
          hit.minH = Math.min(hit.minH, e.h);
          hit.cy = hit.items.reduce((s, x) => s + x.cy, 0) / hit.items.length;
        } else {
          hRows.push({ cy: e.cy, minH: e.h, items: [e] });
        }
      }
      for (const row of hRows) {
        if (row.items.length < 2) continue;
        row.items.sort((a, b) => a.cx - b.cx);
        let overlap = false;
        for (let k = 0; k < row.items.length - 1; k++) {
          if (row.items[k].r + minHGap > row.items[k + 1].l) { overlap = true; break; }
        }
        if (!overlap) continue;
        const totItemsW = row.items.reduce((s, x) => s + x.w, 0);
        const totGapW = minHGap * (row.items.length - 1);
        if (totItemsW + totGapW > availW) {
          const factor = Math.max(0.45, (availW - totGapW) / Math.max(1, totItemsW));
          for (const x of row.items) {
            x.scale = Math.min(x.scale, factor);
            setWidth(x, x.w * factor);
          }
        }
        for (let k = 0; k < row.items.length - 1; k++) {
          const a = row.items[k], b = row.items[k + 1];
          const ov = (a.r + minHGap) - b.l;
          if (ov > 0.2) { shiftX(a, -ov / 2); shiftX(b, ov / 2); }
        }
        if (row.items[0].l < padX) {
          let push = padX - row.items[0].l;
          for (let k = 0; k < row.items.length; k++) {
            shiftX(row.items[k], push);
            if (k < row.items.length - 1) {
              const gap = row.items[k + 1].l - (row.items[k].r + minHGap);
              push = gap < 0 ? -gap : 0;
            }
          }
        }
        const lastIdx = row.items.length - 1;
        if (row.items[lastIdx].r > cw - padX) {
          let push = row.items[lastIdx].r - (cw - padX);
          for (let k = lastIdx; k >= 0; k--) {
            shiftX(row.items[k], -push);
            if (k > 0) {
              const gap = row.items[k].l - (row.items[k - 1].r + minHGap);
              push = gap < 0 ? -gap : 0;
            }
          }
        }
      }
      for (const e of nonMedia) {
        if (e.scale < 0.99 && !e.isWrap) {
          const nh = (e.origB - e.origT) * e.scale;
          e.t = e.cy - nh / 2;
          e.b = e.cy + nh / 2;
          e.h = nh;
        }
      }

      // Step B: resolve vertical overlaps between bands and stay inside [padY, ch - padY]
      const vMinGap = Math.max(1.5, ch * 0.012);
      const bands = [];
      for (const e of entries.slice().sort((a, b) => a.cy - b.cy)) {
        const hit = !e.isMedia && bands.find(bd => !bd.isMedia && Math.abs(bd.cy - e.cy) <= Math.max(3, Math.min(bd.minH, e.h) * 0.62));
        if (hit) {
          hit.items.push(e);
          hit.minH = Math.min(hit.minH, e.h);
          hit.t = Math.min(hit.t, e.t);
          hit.b = Math.max(hit.b, e.b);
          hit.l = Math.min(hit.l, e.l);
          hit.r = Math.max(hit.r, e.r);
          hit.cy = (hit.t + hit.b) / 2;
        } else {
          bands.push({ isMedia: e.isMedia, items: [e], minH: e.h, t: e.t, b: e.b, l: e.l, r: e.r, cy: e.cy });
        }
      }
      const shiftBand = (bd, d) => {
        bd.t += d; bd.b += d; bd.cy += d;
        for (const it of bd.items) shiftY(it, d);
      };
      const bandMinTop = () => padY;
      for (const bd of bands) {
        if (bd.isMedia) continue;
        const minTop = bandMinTop(bd);
        if (bd.t < minTop) shiftBand(bd, minTop - bd.t);
        if (bd.b > ch - padY) shiftBand(bd, (ch - padY) - bd.b);
      }
      for (let k = 0; k < bands.length - 1; k++) {
        const up = bands[k], lo = bands[k + 1];
        if (Math.min(up.r, lo.r) - Math.max(up.l, lo.l) <= -1) continue;
        const ov = (up.b + vMinGap) - lo.t;
        if (ov > 0.3) {
          if (!lo.isMedia) {
            shiftBand(lo, ov);
          } else if (!up.isMedia) {
            // Keep upper text comfortably inside top border; nudge media slightly down for any remaining overlap
            const minTop = bandMinTop(up);
            const moveUp = Math.min(ov, Math.max(0, up.t - minTop));
            if (moveUp > 0.2) shiftBand(up, -moveUp);
            const rem = ov - moveUp;
            if (rem > 0.2) shiftBand(lo, rem);
          }
        }
      }
      const lastB = bands[bands.length - 1];
      if (lastB && !lastB.isMedia && lastB.b > ch - padY) {
        shiftBand(lastB, (ch - padY) - lastB.b);
        for (let k = bands.length - 2; k >= 0; k--) {
          const up = bands[k], lo = bands[k + 1];
          if (up.isMedia) break;
          if (Math.min(up.r, lo.r) - Math.max(up.l, lo.l) <= -1) continue;
          const ov = (up.b + vMinGap) - lo.t;
          if (ov > 0.3) shiftBand(up, -ov);
        }
      }
      // Final safety clamp so no text band is ever pushed outside the rounded top/bottom border
      for (const bd of bands) {
        if (bd.isMedia) continue;
        const minTop = bandMinTop(bd);
        if (bd.t < minTop) shiftBand(bd, minTop - bd.t);
        if (bd.b > ch - padY) shiftBand(bd, (ch - padY) - bd.b);
      }
      // If text stack still collides with media bottom, tighten non-media vertical scale slightly and repack below media
      const mediaIdx = bands.findIndex(bd => bd.isMedia);
      if (mediaIdx >= 0 && mediaIdx < bands.length - 1 && bands[mediaIdx + 1].t < bands[mediaIdx].b + 1) {
        const below = bands.slice(mediaIdx + 1);
        const availBelow = Math.max(12, (ch - padY) - (bands[mediaIdx].b + vMinGap));
        const sumH = below.reduce((s, bd) => s + (bd.b - bd.t), 0);
        const gapsH = Math.max(0, below.length - 1) * vMinGap;
        if (sumH + gapsH > availBelow) {
          const vFactor = Math.max(0.62, (availBelow - gapsH * 0.5) / Math.max(1, sumH));
          let curTop = bands[mediaIdx].b + Math.min(vMinGap, 2);
          for (const bd of below) {
            const oldH = bd.b - bd.t;
            const newH = oldH * vFactor;
            for (const it of bd.items) {
              it.scale = Math.min(it.scale, vFactor);
              const ih = it.b - it.t;
              const nih = ih * vFactor;
              it.t = curTop + (newH - nih) / 2;
              it.b = it.t + nih;
              it.dy = it.t + nih / 2 - (it.origT + it.origB) / 2;
            }
            bd.t = curTop;
            bd.b = curTop + newH;
            bd.cy = curTop + newH / 2;
            curTop += newH + Math.min(vMinGap, Math.max(1, vMinGap * vFactor));
          }
        }
      }

      const writes = [];
      for (const e of entries) {
        if (Math.abs(e.dx) > 0.3 || Math.abs(e.dy) > 0.3 || e.scale < 0.99 || e.needMaxW) writes.push(e);
      }
      if (writes.length) cardPlans.push({ card, writes, availW });
    }

    // Pass 3: batched style writes
    for (let i = 0; i < cardPlans.length; i++) {
      const { card, writes, availW } = cardPlans[i];
      card.dataset.afApplied = '1';
      for (let j = 0; j < writes.length; j++) {
        const e = writes[j];
        if (Math.abs(e.dx) > 0.3) e.el.style.setProperty('--af-dx', `${e.dx.toFixed(1)}px`);
        if (Math.abs(e.dy) > 0.3) e.el.style.setProperty('--af-dy', `${e.dy.toFixed(1)}px`);
        if (e.scale < 0.99) e.el.style.setProperty('--af-s', e.scale.toFixed(3));
        if (e.needMaxW) e.el.style.maxWidth = `${Math.ceil(availW)}px`;
      }
    }
  }
  function fitDynCards(pgEl, vh = 0, hzCfg = null) {
    if (!dynData || !pgEl || pgEl.style.display === 'none' || pgEl.dataset.unmounted === '1') return;
    const gridEl = pgEl.querySelector('.dgrid');
    if (!gridEl) return;
    const hz = horiz();
    const ui = normUI();
    const freeHide = !!(dynStageEl && dynStageEl.classList.contains('dyn-free') && dynStageEl.classList.contains('hide-hl'));
    const sig = `c|${Math.round(vp.clientWidth / 4)}|${Math.round(vh / 4)}|${dynNativePaged ? 1 : 0}|${hz ? 1 : 0}|${freeHide ? 1 : 0}|${hz ? ui.dynColsHz : ui.dynCols}|${dynCardLayoutSig(book, dynData)}|${gridEl.className}`;
    if (pgEl.dataset.fitSig === sig) return;
    pgEl.dataset.fitSig = sig;
    if (hz && hzCfg) {
      applyHzFixedGridStyle(gridEl, hzCfg);
      fitFreeCardsInPage(pgEl);
      return;
    }
    gridEl.classList.remove('hz-fixed', 'hz-tight', 'hz-mini');
    gridEl.style.removeProperty('--card-gap');
    gridEl.style.removeProperty('--card-zoom');
    gridEl.style.removeProperty('--dcol');
    gridEl.style.removeProperty('--drow');
    gridEl.style.removeProperty('zoom');
    gridEl.style.removeProperty('width');
    gridEl.style.removeProperty('height');
    fitFreeCardsInPage(pgEl);
  }
  function dynColsValue(vw) {
    const locked = hasDynLineBreaks(dynData);
    const ui = normUI();
    const pref = locked ? 0 : ((horiz() ? ui.dynColsHz : ui.dynCols) || 0);
    const cols = pref > 0 ? pref : (vw >= 1020 ? 5 : vw >= 720 ? 4 : vw >= 480 ? 3 : 2);
    return { locked, pref, cols };
  }
  function buildChipNode(s, sid) {
    const mkSvg = document.createElementNS(NS, 'svg');
    mkSvg.setAttribute('class', 'dcmark'); mkSvg.setAttribute('viewBox', '0 0 100 100'); mkSvg.setAttribute('preserveAspectRatio', 'none');
    return h('button', { type: 'button', class: 'dchip', 'data-sid': sid },
      h('span', { class: 'dcnom' }, s.nom || sid),
      mkSvg);
  }
  function buildCardNode(s, sid, hasImgsMeta, cachedLayout = null) {
    const layout = cachedLayout || getDynCardLayout(book, dynData);
    const imgUrl = dynAssetUrl(dynData, s.img);
    const badgeList = [...(s.badges || []), ...((s.badgeGroups || []).flat())].filter(Boolean);
    const mkSvg = document.createElementNS(NS, 'svg');
    mkSvg.setAttribute('class', layout.mode === 'free' ? 'dmark dmark-free' : 'dmark');
    mkSvg.setAttribute('viewBox', '0 0 100 100');
    mkSvg.setAttribute('preserveAspectRatio', 'none');

    if (layout.mode === 'free') {
      const edRatio = String(layout.ratio || 0.82);
      const card = h('div', { class: 'dcard is-free', 'data-sid': sid, 'data-ed-ar': edRatio }, h('span', { class: 'dpin', 'aria-hidden': 'true' }));
      card.style.setProperty('--free-ar', edRatio);
      mkSvg.setAttribute('class', 'dmark');
      let mediaHost = null;
      const renderGroups = buildFreeRenderGroups(layout.items);
      for (const g of renderGroups) {
        const lead = g.items[0];
        if (g.items.length > 1) {
          const children = [];
          for (const item of g.items) {
            if (item.key === 'media') {
              if (!(imgUrl || s.img || hasImgsMeta)) continue;
              const mEl = h('span', { class: 'df-ritem df-rmedia' },
                imgUrl ? h('img', { class: 'dphoto', src: imgUrl, alt: s.nom || '', loading: 'lazy', decoding: 'async' })
                  : h('div', { class: 'dnoimg' }, h('span', {}, initialsOf(s.nom))));
              mEl.style.setProperty('--fw', String(item.fw || 44));
              if (!mediaHost) { mEl.append(mkSvg); mediaHost = mEl; }
              children.push(mEl);
            } else if (item.key === 'badges') {
              if (!badgeList.length) continue;
              const bEl = h('span', { class: 'df-ritem df-rbadges' }, badgeList.map(bg => mkBadgeEl(bg, dynData)));
              bEl.style.setProperty('--fs', String(item.size || 1));
              children.push(bEl);
            } else {
              const val = getCardFieldValue(s, item, sid);
              if (!val) continue;
              const stCls = item.style === 'title' ? 'st-title' : item.style === 'band' ? 'st-band' : item.style === 'code' ? 'st-code' : 'st-normal';
              const tEl = h('span', { class: `df-ritem ${stCls}` }, item.showLabel ? `${item.label} : ${val}` : val);
              tEl.style.setProperty('--fs', String(item.size || 1));
              children.push(tEl);
            }
          }
          if (!children.length) continue;
          const rowEl = h('div', { class: `df-item df-row ax-${lead.ax || 'c'}` }, ...children);
          rowEl.style.setProperty('--rg', String(lead.rowGap != null ? lead.rowGap : 0.35));
          rowEl.style.setProperty('--fx', String(lead.x != null ? lead.x : 50));
          rowEl.style.setProperty('--fy', String(lead.y != null ? lead.y : 50));
          card.append(rowEl);
          continue;
        }
        const item = lead;
        let el = null;
        const axCls = 'ax-' + (item.ax || 'c');
        if (item.key === 'media') {
          if (!(imgUrl || s.img || hasImgsMeta)) continue;
          el = h('div', { class: `df-item df-media ${axCls}` },
            imgUrl ? h('img', { class: 'dphoto', src: imgUrl, alt: s.nom || '', loading: 'lazy', decoding: 'async' })
              : h('div', { class: 'dnoimg' }, h('span', {}, initialsOf(s.nom))));
          el.style.setProperty('--fw', String(item.fw || 44));
          if (!mediaHost) { el.append(mkSvg); mediaHost = el; }
        } else if (item.key === 'badges') {
          if (!badgeList.length) continue;
          el = h('div', { class: `df-item df-badges ${axCls}` }, badgeList.map(bg => mkBadgeEl(bg, dynData)));
          el.style.setProperty('--fs', String(item.size || 1));
        } else {
          const val = getCardFieldValue(s, item, sid);
          if (!val) continue;
          const stCls = item.style === 'title' ? 'st-title' : item.style === 'band' ? 'st-band' : item.style === 'code' ? 'st-code' : 'st-normal';
          const taCls = item.ta ? ' ta-' + item.ta : '';
          const wrapCls = item.wrap ? ' is-wrap' : '';
          el = h('div', { class: `df-item ${stCls} ${axCls}${taCls}${wrapCls}` }, item.showLabel ? `${item.label} : ${val}` : val);
          el.style.setProperty('--fs', String(item.size || 1));
        }
        el.style.setProperty('--fx', String(item.x != null ? item.x : 50));
        el.style.setProperty('--fy', String(item.y != null ? item.y : 50));
        card.append(el);
      }
      if (!mediaHost) {
        mkSvg.setAttribute('class', 'dmark dmark-free');
        card.append(mkSvg);
      }
      return card;
    }

    const mediaItem = layout.items.find(it => it.key === 'media');
    const showMedia = !mediaItem || mediaItem.show;
    const media = (showMedia && (imgUrl || s.img || hasImgsMeta))
      ? h('div', { class: 'dmedia' },
          h('div', { class: 'dmedia-frame' },
            imgUrl ? h('img', { class: 'dphoto', src: imgUrl, alt: s.nom || '', loading: 'lazy', decoding: 'async' })
              : h('div', { class: 'dnoimg' }, h('span', {}, initialsOf(s.nom))),
            mkSvg))
      : h('div', { class: 'dmedia dmedia-txt' }, mkSvg);
    const ordered = [];
    let svgPlaced = false;
    for (const item of layout.items) {
      if (!item.show) continue;
      if (item.key === 'media') {
        ordered.push(media);
        svgPlaced = true;
      } else if (item.key === 'badges') {
        if (badgeList.length) ordered.push(h('div', { class: 'dbadges' }, badgeList.map(bg => mkBadgeEl(bg, dynData))));
      } else {
        const val = getCardFieldValue(s, item, sid);
        if (!val) continue;
        const txt = item.showLabel ? `${item.label} : ${val}` : val;
        const cls = item.style === 'title' ? 'dnom' : item.style === 'band' ? 'datelier' : item.style === 'code' ? 'dcode' : 'dinfo';
        const taCls = item.ta ? ' dta-' + item.ta : '';
        ordered.push(h('div', { class: cls + taCls }, txt));
      }
    }
    if (!svgPlaced) ordered.unshift(h('div', { class: 'dmedia dmedia-txt' }, mkSvg));
    return h('div', { class: 'dcard', 'data-sid': sid },
      h('span', { class: 'dpin', 'aria-hidden': 'true' }),
      ...ordered);
  }
  function paintDynMarks(onlySids = null) {
    if (!dynData || !book) return;
    const op = clamp(S.settings.hlOp != null ? S.settings.hlOp : 0.5, 0.2, 0.9);
    const sh = S.settings.shape || 'cross';
    const fastSids = (Array.isArray(onlySids) && onlySids.length > 0 && onlySids.length <= 6)
      ? onlySids.map(x => String(x))
      : null;
    const xMap = new Map(), hMap = new Map();
    const fastSet = fastSids ? new Set(fastSids) : null;
    for (const a of (book.ann || [])) {
      if (a.sid == null) continue;
      const k = String(a.sid);
      if (fastSet && !fastSet.has(k)) continue;
      if (a.t === 'x') xMap.set(k, a);
      else if (a.t === 'h') hMap.set(k, a);
    }
    const iter = fastSids
      ? fastSids.map(sid => [sid, dynCardMap.get(sid)]).filter(([, e]) => !!e)
      : dynCardMap.entries();
    for (const [sid, entry] of iter) {
      const xa = xMap.get(sid) || null, ha = hMap.get(sid) || null;
      const xc = xa ? colorOf(xa) : '';
      const hc = ha ? colorOf(ha) : '';
      const markSig = `${xc}|${hc}|${ha ? op : ''}|${xa ? sh : ''}`;
      if (entry.markSig === markSig) continue;
      entry.markSig = markSig;
      const el = entry.el;
      el.classList.toggle('is-x', !!xa);
      el.classList.toggle('is-h', !!ha);
      if (xc) el.style.setProperty('--xc', xc); else el.style.removeProperty('--xc');
      if (hc) { el.style.setProperty('--hc', hc); el.style.setProperty('--hop', String(op)); }
      else { el.style.removeProperty('--hc'); }
      const xSig = `${xc}|${xa ? sh : ''}`;
      if (entry.xSig !== xSig) {
        entry.xSig = xSig;
        const mkSvg = entry.mkSvg || el.querySelector(entry.isChip ? '.dcmark' : '.dmark');
        if (mkSvg) {
          entry.mkSvg = mkSvg;
          mkSvg.innerHTML = xa ? dynCrossSvg(xc, entry.isChip ? 8 : 13) : '';
        }
      }
    }
  }
  function updateDynMoreBar(p) {
    if (!p || !p.chunked || !p.chunkItems) return;
    const total = p.chunkItems.length, shown = p.renderedCount;
    if (shown >= total) {
      if (p.moreBar) { p.moreBar.remove(); p.moreBar = null; }
      return;
    }
    if (!p.moreBar) {
      const infoEl = h('span', { class: 'dmb-info' });
      const bMore = h('button', {
        type: 'button',
        class: 'btn sm pri',
        onclick: () => { appendCardChunk(p, CARD_BATCH, true); clampT(); applyT(); }
      }, `+${CARD_BATCH}`);
      const bAll = h('button', {
        type: 'button',
        class: 'btn sm',
        onclick: () => { appendCardChunk(p, p.chunkItems.length - p.renderedCount, true); clampT(); applyT(); }
      }, 'Tout afficher');
      p.moreBar = h('div', { class: 'dyn-more-bar' }, infoEl, h('div', { class: 'dmb-acts' }, bMore, bAll));
      p.el.append(p.moreBar);
    }
    const rem = total - shown;
    const infoEl = p.moreBar.querySelector('.dmb-info');
    if (infoEl) infoEl.textContent = `${shown} / ${total} suspects affichés`;
    const btnMore = p.moreBar.querySelector('.btn.pri');
    if (btnMore) btnMore.textContent = `Charger +${Math.min(CARD_BATCH, rem)}`;
  }
  function appendCardChunk(p, addCount, fitNow = true, layoutArg = null, hasImgsArg = null) {
    if (!p || !p.chunked || !p.gridEl || !p.chunkItems) return [];
    const start = p.renderedCount;
    const targetVis = Math.max(0, addCount);
    if (start >= p.chunkItems.length || targetVis <= 0) { updateDynMoreBar(p); return []; }
    const layout = layoutArg || getDynCardLayout(book, dynData);
    const hasImgsMeta = hasImgsArg != null ? hasImgsArg : !!(dynData.meta && dynData.meta.avec_images);
    const hideFree = !!(book && book.hideHl && !dynOrderMatters(book, dynData));
    let markedSet = null;
    if (hideFree) {
      markedSet = new Set();
      for (const a of (book.ann || [])) if (a.sid != null && (a.t === 'x' || a.t === 'h')) markedSet.add(String(a.sid));
    }
    const frag = document.createDocumentFragment();
    const addedCards = [];
    const addedSids = [];
    let end = start;
    while (end < p.chunkItems.length && addedCards.length < targetVis) {
      const it = p.chunkItems[end++];
      if (markedSet && markedSet.has(it.sid)) continue;
      const card = buildCardNode(it.s, it.sid, hasImgsMeta, layout);
      frag.append(card);
      addedCards.push(card);
      addedSids.push(it.sid);
      dynCardMap.set(it.sid, { el: card, s: it.s, pIdx: p.pIdx, idx: it.idx, isChip: false });
    }
    p.gridEl.append(frag);
    p.renderedCount = end;
    if (addedSids.length) paintDynMarks(addedSids);
    updateDynMoreBar(p);
    if (fitNow && addedCards.length) {
      fitFreeCardsInPage(p.el, addedCards);
      p.h = p.el.offsetHeight || p.h;
      if (dynStageEl && vp) {
        TH = Math.max(vp.clientHeight || 0, dynStageEl.scrollHeight || 0);
        stage.style.height = TH + 'px';
      }
    } else if (fitNow) {
      p.h = p.el.offsetHeight || p.h;
    }
    return addedCards;
  }
  function insertSingleChunkCard(p, sid) {
    if (!p || !p.chunked || !p.gridEl || !p.chunkItems || dynCardMap.has(sid)) return null;
    const idxInPage = p.chunkItems.findIndex(it => it.sid === sid);
    if (idxInPage < 0) return null;
    if (idxInPage >= p.renderedCount) p.renderedCount = idxInPage + 1;
    const it = p.chunkItems[idxInPage];
    const hasImgsMeta = !!(dynData && dynData.meta && dynData.meta.avec_images);
    const layout = (p.mountSpec && p.mountSpec.layout) || getDynCardLayout(book, dynData);
    const card = buildCardNode(it.s, it.sid, hasImgsMeta, layout);
    let nextEl = null;
    for (let j = idxInPage + 1; j < p.renderedCount; j++) {
      const nextEntry = dynCardMap.get(p.chunkItems[j].sid);
      if (nextEntry && nextEntry.el && nextEntry.el.parentNode === p.gridEl) { nextEl = nextEntry.el; break; }
    }
    if (nextEl) p.gridEl.insertBefore(card, nextEl);
    else p.gridEl.append(card);
    dynCardMap.set(it.sid, { el: card, s: it.s, pIdx: p.pIdx, idx: it.idx, isChip: false });
    paintDynMarks([it.sid]);
    updateDynMoreBar(p);
    fitFreeCardsInPage(p.el, [card]);
    p.h = p.el.offsetHeight || p.h;
    return card;
  }
  function mountDynPage(pIdx, opts = {}) {
    const p = pages[pIdx];
    if (!p || p.mounted || !p.mountSpec) return false;
    const spec = p.mountSpec;
    p.mounted = true;
    delete p.el.dataset.unmounted;
    delete p.el.dataset.fitSig;
    p.el.style.minHeight = '';
    p.el.innerHTML = '';

    const vw = (vp && vp.clientWidth) || window.innerWidth || 375;
    const vh = (vp && vp.clientHeight) || window.innerHeight || 600;
    const hz = horiz();
    const hasImgsMeta = !!(dynData && dynData.meta && dynData.meta.avec_images);
    const layout = spec.layout || getDynCardLayout(book, dynData);

    if (spec.kind === 'hzCards') {
      const cfg = spec.hzCfg || computeHzCardGrid(vw, vh, hasImgsMeta, layout);
      const gridEl = h('div', { class: 'dgrid cols-' + cfg.cols + spec.alignCls });
      applyHzFixedGridStyle(gridEl, cfg);
      const frag = document.createDocumentFragment();
      for (const it of spec.enriched) {
        const card = buildCardNode(it.s, it.sid, hasImgsMeta, layout);
        frag.append(card);
        dynCardMap.set(it.sid, { el: card, s: it.s, pIdx, idx: it.idx, isChip: false });
      }
      gridEl.append(frag);
      p.el.append(gridEl);
      p.gridEl = gridEl;
    } else if (spec.kind === 'chips') {
      const { locked, pref, cols } = dynColsValue(vw);
      const useFlow = !spec.hasLines && pref === 0;
      const chipsEl = h('div', { class: 'dchips' + (locked ? ' fit-lines' : (pref > 0 ? ' forced cols-' + cols : (useFlow ? ' flow' : ''))) });
      if (useFlow) {
        const frag = document.createDocumentFragment();
        for (const it of spec.enriched) {
          const chip = buildChipNode(it.s, it.sid);
          frag.append(chip);
          dynCardMap.set(it.sid, { el: chip, s: it.s, pIdx, idx: it.idx, isChip: true });
        }
        chipsEl.append(frag);
      } else {
        let curLine = h('div', { class: 'dline' });
        spec.enriched.forEach((it, k) => {
          if (k > 0 && (spec.hasLines ? it.s.nouvelle_ligne : (pref > 0 && (k % cols === 0)))) {
            if (curLine.children.length) chipsEl.append(curLine);
            curLine = h('div', { class: 'dline' });
          }
          const chip = buildChipNode(it.s, it.sid);
          curLine.append(chip);
          dynCardMap.set(it.sid, { el: chip, s: it.s, pIdx, idx: it.idx, isChip: true });
        });
        if (curLine.children.length) chipsEl.append(curLine);
      }
      p.el.append(h('div', { class: 'dparchment' }, chipsEl));
    } else {
      const hzCfg = hz ? (spec.hzCfg || computeHzCardGrid(vw, vh, hasImgsMeta, layout)) : null;
      const effCardCols = hzCfg ? hzCfg.cols : dynColsValue(vw).cols;
      const gridEl = h('div', { class: 'dgrid cols-' + effCardCols + spec.alignCls });
      if (hz && hzCfg) applyHzFixedGridStyle(gridEl, hzCfg);
      p.gridEl = gridEl;
      p.el.append(gridEl);
      const canChunk = !hz && spec.enriched.length > 44;
      if (canChunk) {
        p.chunked = true;
        p.chunkItems = spec.enriched;
        p.renderedCount = 0;
        let initCount = CARD_BATCH;
        if (opts.targetSid) {
          const idxHit = p.chunkItems.findIndex(it => it.sid === String(opts.targetSid));
          if (idxHit >= 0) {
            const hideFree = !!(book && book.hideHl && !dynOrderMatters(book, dynData));
            if (hideFree) {
              const markedSet = new Set();
              for (const a of (book.ann || [])) if (a.sid != null && (a.t === 'x' || a.t === 'h')) markedSet.add(String(a.sid));
              let visBefore = 0;
              for (let i = 0; i <= idxHit; i++) if (!markedSet.has(p.chunkItems[i].sid)) visBefore++;
              initCount = Math.max(initCount, visBefore + 18);
            } else {
              initCount = Math.max(initCount, idxHit + 18);
            }
          }
        } else if (opts.posFrac > 0) {
          initCount = Math.max(initCount, Math.ceil(p.chunkItems.length * opts.posFrac) + 18);
        }
        appendCardChunk(p, initCount, false, layout, hasImgsMeta);
      } else {
        p.chunked = false;
        p.chunkItems = null;
        const frag = document.createDocumentFragment();
        for (const it of spec.enriched) {
          const card = buildCardNode(it.s, it.sid, hasImgsMeta, layout);
          frag.append(card);
          dynCardMap.set(it.sid, { el: card, s: it.s, pIdx, idx: it.idx, isChip: false });
        }
        gridEl.append(frag);
      }
    }

    paintDynMarks(p.sids);
    if (!opts.skipLayout) {
      fitParchmentFont(p.el, vh, !dynNativePaged && !hz);
      fitDynCards(p.el, vh, spec.hzCfg || null);
      p.left = p.el.offsetLeft; p.top = p.el.offsetTop; p.w = p.el.offsetWidth || vw; p.h = p.el.offsetHeight || vh;
    }
    return true;
  }
  function unmountDynPage(pIdx) {
    const p = pages[pIdx];
    if (!p || !p.mounted || !p.mountSpec || (p.chunked && pages.length <= 5)) return false;
    const prevH = p.el.offsetHeight || p.h || p.estH || 0;
    if (!horiz() && prevH > 20) p.el.style.minHeight = prevH + 'px';
    for (const sid of (p.sids || [])) dynCardMap.delete(sid);
    p.el.innerHTML = '';
    p.el.dataset.unmounted = '1';
    delete p.el.dataset.fitSig;
    p.mounted = false;
    p.chunked = false;
    p.chunkItems = null;
    p.gridEl = null;
    p.moreBar = null;
    p.renderedCount = 0;
    return true;
  }
  function syncDynPageWindow(centerIdx) {
    if (!dynData || !pages.length) return;
    const hz = horiz();
    const curPg = pages[api.curPage];
    const anchorOldTop = (!hz && curPg && curPg.mounted && curPg.el) ? curPg.el.getBoundingClientRect().top : null;
    let changedDom = false;
    const minKeep = Math.max(0, centerIdx - 1), maxKeep = Math.min(pages.length - 1, centerIdx + 1);
    for (let i = minKeep; i <= maxKeep; i++) {
      if (pages[i] && !pages[i].hidden && !pages[i].mounted && pages[i].mountSpec) {
        if (mountDynPage(i)) changedDom = true;
      }
    }
    if (pages.length > 10 && s <= 1.05) {
      for (let i = 0; i < pages.length; i++) {
        if (Math.abs(i - centerIdx) > 5 && pages[i] && pages[i].mounted && pages[i].mountSpec) {
          if (unmountDynPage(i)) changedDom = true;
        }
      }
    }
    if (changedDom && dynStageEl && vp) {
      const vw = vp.clientWidth || 375, vh = vp.clientHeight || 600;
      for (const p of pages) {
        if (p.hidden) continue;
        p.left = p.el.offsetLeft; p.top = p.el.offsetTop; p.w = p.el.offsetWidth || vw; p.h = p.el.offsetHeight || vh;
      }
      TW = hz ? Math.max(vw, dynStageEl.scrollWidth || vw) : vw;
      TH = hz ? vh : Math.max(vh, dynStageEl.scrollHeight || vh);
      stage.style.width = TW + 'px'; stage.style.height = TH + 'px';
      if (!hz && anchorOldTop != null && curPg && curPg.mounted && curPg.el) {
        const newTop = curPg.el.getBoundingClientRect().top;
        if (Math.abs(anchorOldTop - newTop) > 1) {
          ty += (anchorOldTop - newTop);
        }
      }
      clampT();
      stage.style.transform = s <= 1.005 ? `translate(${tx}px,${ty}px)` : `translate(${tx}px,${ty}px) scale(${s})`;
    }
  }
  function rebuildDynDom(preserveAnchor = true) {
    if (!dynData || !book || !vp || isRebuildingDyn) return;
    isRebuildingDyn = true;
    try {
      const vw = vp.clientWidth || window.innerWidth || 375;
      const vh = vp.clientHeight || window.innerHeight || 600;
      const hz = horiz();
      const layout = getDynCardLayout(book, dynData);
      const laySig = dynCardLayoutSig(book, dynData, layout);
      const { locked, pref, cols } = dynColsValue(vw);
      const hideFree = !!book.hideHl && !dynOrderMatters(book, dynData);
      const allNames = dynSourceEntries.length > 0 && dynSourceEntries.every(([, items]) => isChipsList(items.map(x => x.s)));
      let anchorSid = null;
      let anchorTopRel = 0.25;
      if (preserveAnchor && laid) {
        const cand = findAnchorCandidates();
        anchorSid = (cand && cand.el && cand.el.dataset && cand.el.dataset.sid) || lastDynSid || null;
        if (cand && cand.vr && cand.vr.height > 0) {
          anchorTopRel = clamp((cand.top - cand.vr.top) / cand.vr.height, 0.02, 0.72);
        }
      } else if (!preserveAnchor && book.pos && book.pos.v === 3 && book.pos.sid != null) {
        anchorSid = String(book.pos.sid);
        if (book.pos.sidTopRel != null) anchorTopRel = clamp(book.pos.sidTopRel, 0.02, 0.72);
      }
      dynSig = `${hz ? 'h' : 'v'}|${cols}|${pref}|${Math.round(vw / 4)}|${Math.round(vh / 4)}|${hideFree ? 1 : 0}|${laySig}`;
      pages = [];
      dynCardMap.clear();
      dynAllMeta = [];
      stage.innerHTML = '';
      dynStageEl = h('div', { id: 'dynstage' });
      dynStageEl.classList.toggle('hz', hz);
      dynStageEl.classList.toggle('is-paged', dynNativePaged);
      dynStageEl.classList.toggle('has-card-pages', dynNativePaged && !allNames);
      dynStageEl.style.setProperty('--pvh', vh + 'px');
      dynStageEl.style.setProperty('--pvw', vw + 'px');
      dynStageEl.style.setProperty('--dcol', String(cols));
      syncDynStageMode();
      stage.append(dynStageEl);

      const hasImgsMeta = !!(dynData.meta && dynData.meta.avec_images);
      const hzCardCfg = (hz && !allNames) ? computeHzCardGrid(vw, vh, hasImgsMeta, layout) : null;
      const effCardCols = hzCardCfg ? hzCardCfg.cols : cols;
      const alignCls = cardAlignClass(layout.align);
      if (hzCardCfg) dynStageEl.style.setProperty('--dcol', String(hzCardCfg.cols));

      const markedSids = new Set();
      if (hideFree) {
        for (const a of (book.ann || [])) {
          if (a.sid != null && (a.t === 'x' || a.t === 'h')) markedSids.add(String(a.sid));
        }
      }

      if (dynNativePaged || !hz) {
        let initIdx = (book.pos && book.pos.v === 3 && book.pos.page != null) ? clamp(book.pos.page, 0, Math.max(0, dynSourceEntries.length - 1)) : 0;
        const prepared = dynSourceEntries.map(([pLabel, items], pIdx) => {
          const enriched = items.map(({ s, idx }, k) => {
            const sid = String(s.id != null ? s.id : `${pLabel}_${k + 1}`);
            dynAllMeta.push({ sid, pIdx, idx });
            if (anchorSid && sid === String(anchorSid)) initIdx = pIdx;
            return { s, idx, sid };
          });
          const rawList = items.map(x => x.s);
          const isNames = isChipsList(rawList);
          const hasLines = isNames && (hasDynLineBreaks(dynData) || items.some(({ s }, k) => k > 0 && s.nouvelle_ligne));
          const pageSids = enriched.map(it => it.sid);
          return { pLabel, pIdx, enriched, isNames, hasLines, pageSids };
        });

        const useLazyPages = prepared.length > 3;
        prepared.forEach(({ pLabel, pIdx, enriched, isNames, hasLines, pageSids }) => {
          const pgEl = h('section', { class: 'dyn-page ' + (isNames ? 'is-names' : 'is-cards'), 'data-pidx': String(pIdx) });
          const hasVis = pageSids.some(sid => !markedSids.has(sid));
          if (hideFree && !hasVis) pgEl.classList.add('is-empty-page');

          const rowsEst = isNames ? 1 : Math.max(1, Math.ceil(enriched.length / Math.max(1, effCardCols)));
          const estCardH = Math.max(94, Math.round((vw / Math.max(1, effCardCols)) / Math.max(0.5, layout.ratio || 0.82)));
          const estH = isNames ? Math.max(180, Math.min(vh * 0.9, 60 + enriched.length * 14)) : (rowsEst * (estCardH + 10) + 28);

          const spec = {
            kind: isNames ? 'chips' : 'cards',
            pLabel, enriched, hasLines, alignCls,
            hzCfg: hzCardCfg, layout
          };
          const pageObj = {
            el: pgEl, pIdx, pageNum: pLabel, sids: pageSids,
            hidden: false, top: 0, left: 0, w: 1, h: 1,
            mounted: false, mountSpec: spec, chunked: false, chunkItems: null,
            renderedCount: 0, moreBar: null, gridEl: null, estH
          };
          dynStageEl.append(pgEl);
          pages.push(pageObj);

          const shouldMount = !useLazyPages || Math.abs(pIdx - initIdx) <= 1;
          if (shouldMount) {
            const posFrac = (!preserveAnchor && !hz && book.pos && book.pos.v === 3 && book.pos.page === pIdx) ? (book.pos.frac || 0) : 0;
            mountDynPage(pIdx, { skipLayout: true, targetSid: anchorSid, posFrac });
          } else {
            pgEl.dataset.unmounted = '1';
            if (!hz) pgEl.style.minHeight = estH + 'px';
          }
        });
      } else {
        // Virtual auto-pagination for non-paged investigation in Horizontal mode
        const [pLabel, allItems] = dynSourceEntries[0] || [1, []];
        const enriched = allItems.map((it, k) => ({
          ...it,
          k,
          sid: String(it.s.id != null ? it.s.id : `${pLabel}_${k + 1}`)
        }));
        const active = hideFree ? enriched.filter(it => !markedSids.has(it.sid)) : enriched;
        const rawList = allItems.map(x => x.s);
        dynStageEl.style.width = vw + 'px';

        if (!active.length) {
          const isN = isChipsList(rawList);
          const pgEl = h('section', { class: 'dyn-page ' + (isN ? 'is-names' : 'is-cards'), 'data-pidx': '0' });
          if (isN) pgEl.append(h('div', { class: 'dparchment' }, h('div', { class: 'dchips' })));
          else {
            const gEl = h('div', { class: 'dgrid cols-' + effCardCols + alignCls });
            if (hzCardCfg) applyHzFixedGridStyle(gEl, hzCardCfg);
            pgEl.append(gEl);
          }
          dynStageEl.append(pgEl);
          pages.push({ el: pgEl, pIdx: 0, pageNum: 1, sids: [], hidden: false, top: 0, left: 0, w: 1, h: 1, mounted: true });
        } else if (isChipsList(rawList)) {
          const hasLines = hasDynLineBreaks(dynData) || allItems.some(({ s }, k) => k > 0 && s.nouvelle_ligne);
          const useFlow = !hasLines && pref === 0;
          const measW = Math.min(560, Math.max(240, vw - 20));
          const measPg = h('section', { class: 'dyn-page is-names' });
          measPg.style.cssText = `width:${measW}px;height:auto;min-height:0;align-self:flex-start;flex:none`;
          const measChips = h('div', { class: 'dchips' + (locked ? ' fit-lines' : (pref > 0 ? ' forced cols-' + cols : (useFlow ? ' flow' : ''))) });
          const measParch = h('div', { class: 'dparchment' }, measChips);
          measParch.style.flex = '0 0 auto';

          let rowRefs = [];
          if (useFlow) {
            const chipItems = active.map(it => {
              const ch = buildChipNode(it.s, it.sid);
              measChips.append(ch);
              return { it, ch };
            });
            measPg.append(measParch);
            dynStageEl.append(measPg);
            fitParchmentFont(measPg, 0, true);
            const rowsMap = [];
            chipItems.forEach(({ it, ch }) => {
              const r = ch.getBoundingClientRect();
              const top = Math.round(r.top);
              const existing = rowsMap.find(x => Math.abs(x.top - top) < 8);
              if (existing) { existing.grp.push(it); existing.chipEls.push(ch); existing.bot = Math.max(existing.bot, r.bottom); }
              else rowsMap.push({ top, bot: r.bottom, grp: [it], chipEls: [ch] });
            });
            rowRefs = rowsMap.map(r => ({ grp: r.grp, chipEls: r.chipEls, rh: Math.max(18, r.bot - r.top) }));
          } else {
            const lineGroups = [];
            let curLine = [];
            if (hasLines) {
              const origBreakSet = new Set(enriched.filter((it, k) => k > 0 && it.s.nouvelle_ligne).map(it => it.sid));
              active.forEach((it, k) => {
                if (k > 0 && origBreakSet.has(it.sid) && curLine.length) { lineGroups.push(curLine); curLine = []; }
                curLine.push(it);
              });
            } else {
              active.forEach((it, k) => {
                if (k > 0 && cols > 0 && k % cols === 0 && curLine.length) { lineGroups.push(curLine); curLine = []; }
                curLine.push(it);
              });
            }
            if (curLine.length) lineGroups.push(curLine);
            rowRefs = lineGroups.map(grp => {
              const lnEl = h('div', { class: 'dline' });
              const chipEls = grp.map(it => { const ch = buildChipNode(it.s, it.sid); lnEl.append(ch); return ch; });
              measChips.append(lnEl);
              return { grp, lnEl, chipEls, rh: 20 };
            });
            measPg.append(measParch);
            dynStageEl.append(measPg);
            fitParchmentFont(measPg, 0, true);
            rowRefs.forEach(ref => {
              if (pref > 0 && !locked) ref.rh = Math.max(18, ...ref.chipEls.map(ch => ch.getBoundingClientRect().height || 20));
              else ref.rh = Math.max(18, ref.lnEl.getBoundingClientRect().height || 20);
            });
          }
          const fixedFs = measChips.style.getPropertyValue('--chip-fs');
          const fixedCgap = measChips.style.getPropertyValue('--chip-cgap');
          const rowGap = parseFloat(getComputedStyle(measChips).rowGap) || 6;
          const availLinesH = Math.max(120, vh - 44);
          measPg.remove();

          const pageGroups = [];
          let curPg = [], curH = 0;
          rowRefs.forEach(ref => {
            const rh = ref.rh;
            const nextH = curPg.length ? (curH + rowGap + rh) : rh;
            if (curPg.length && nextH > availLinesH) {
              pageGroups.push(curPg);
              curPg = [ref];
              curH = rh;
            } else {
              curPg.push(ref);
              curH = nextH;
            }
          });
          if (curPg.length) pageGroups.push(curPg);

          pageGroups.forEach((pgRows, pIdx) => {
            const pgEl = h('section', { class: 'dyn-page is-names', 'data-pidx': String(pIdx) });
            const chipsEl = h('div', { class: 'dchips' + (locked ? ' fit-lines' : (pref > 0 ? ' forced cols-' + cols : (useFlow ? ' flow' : ''))) });
            if (fixedFs) chipsEl.style.setProperty('--chip-fs', fixedFs);
            if (fixedCgap) chipsEl.style.setProperty('--chip-cgap', fixedCgap);
            const pageSids = [];
            pgRows.forEach(({ grp, lnEl, chipEls }) => {
              if ((pref > 0 && !locked) || useFlow) {
                grp.forEach((it, idxInRow) => {
                  const ch = chipEls[idxInRow];
                  chipsEl.append(ch);
                  pageSids.push(it.sid);
                  dynCardMap.set(it.sid, { el: ch, s: it.s, pIdx, idx: it.idx, isChip: true });
                  dynAllMeta.push({ sid: it.sid, pIdx, idx: it.idx });
                });
              } else {
                chipsEl.append(lnEl);
                grp.forEach(it => {
                  const ch = chipEls[grp.indexOf(it)];
                  pageSids.push(it.sid);
                  dynCardMap.set(it.sid, { el: ch, s: it.s, pIdx, idx: it.idx, isChip: true });
                  dynAllMeta.push({ sid: it.sid, pIdx, idx: it.idx });
                });
              }
            });
            const hasVis = pageSids.some(sid => !markedSids.has(sid));
            if (hideFree && !hasVis) pgEl.classList.add('is-empty-page');
            pgEl.append(h('div', { class: 'dparchment' }, chipsEl));
            dynStageEl.append(pgEl);
            pages.push({ el: pgEl, pIdx, pageNum: pIdx + 1, sids: pageSids, hidden: false, top: 0, left: 0, w: 1, h: 1, mounted: true });
          });
        } else {
          // Cards in horizontal mode: strictly locked fixed cols × rows + lazy mounting for large decks
          const cfg = hzCardCfg || { cols, rows: 2, gap: 8, zoom: 1 };
          const perPage = Math.max(1, cfg.cols * cfg.rows);
          const totalHzPages = Math.max(1, Math.ceil(active.length / perPage));
          const useLazyHz = totalHzPages > 3;
          let initHzIdx = (book.pos && book.pos.v === 3 && book.pos.page != null) ? clamp(book.pos.page, 0, totalHzPages - 1) : 0;
          if (anchorSid) {
            const aIdx = active.findIndex(it => it.sid === String(anchorSid));
            if (aIdx >= 0) initHzIdx = Math.floor(aIdx / perPage);
          }
          for (let start = 0, pIdx = 0; start < active.length; start += perPage, pIdx++) {
            const slice = active.slice(start, start + perPage);
            const pgEl = h('section', { class: 'dyn-page is-cards', 'data-pidx': String(pIdx) });
            const pageSids = slice.map(it => {
              dynAllMeta.push({ sid: it.sid, pIdx, idx: it.idx });
              return it.sid;
            });
            const hasVis = pageSids.some(sid => !markedSids.has(sid));
            if (hideFree && !hasVis) pgEl.classList.add('is-empty-page');
            dynStageEl.append(pgEl);
            const pageObj = {
              el: pgEl, pIdx, pageNum: pIdx + 1, sids: pageSids, hidden: false,
              top: 0, left: 0, w: 1, h: 1, mounted: false,
              mountSpec: { kind: 'hzCards', enriched: slice, alignCls, hzCfg: cfg, layout }
            };
            pages.push(pageObj);
            if (!useLazyHz || Math.abs(pIdx - initHzIdx) <= 1) {
              mountDynPage(pIdx, { skipLayout: true });
            } else {
              pgEl.dataset.unmounted = '1';
            }
          }
        }
        dynStageEl.style.width = '';
      }

      book.numPages = pages.length;
      const rEl = $('#reader');
      if (rEl) rEl.classList.toggle('is-dyn-1p', pages.length <= 1);
      paintDynMarks();
      api.refreshHidden(false);
      syncDynEmptyPages();
      syncDynAllDoneBox();
      doLayout(true, false, hzCardCfg);

      let targetPage = visIdx(clamp(api.curPage, 0, Math.max(0, pages.length - 1)));
      if (anchorSid) {
        const metaHit = dynAllMeta.find(m => m.sid === String(anchorSid));
        if (metaHit && pages[metaHit.pIdx] && !pages[metaHit.pIdx].hidden) targetPage = metaHit.pIdx;
      }
      api.goTo(targetPage, false);
      if (anchorSid && dynCardMap.has(String(anchorSid)) && !hz) {
        const el = dynCardMap.get(String(anchorSid)).el;
        if (el && el.offsetHeight > 0) {
          const er = el.getBoundingClientRect(), vr = vp.getBoundingClientRect();
          ty += (vr.top + vr.height * anchorTopRel) - er.top;
          clampT(); applyT();
        }
      }
      api.refreshNum();
      pagesUI();
      updatePageStrip();
    } finally {
      isRebuildingDyn = false;
    }
  }
  api.setDynOrderMatters = val => {
    if (!dynData || !book || !dynStageEl) return;
    book.orderMatters = !!val;
    if ((!dynNativePaged && horiz()) || pages.some(pg => pg.chunked || !pg.mounted)) {
      rebuildDynDom(true);
    } else {
      const anchor = findAnchorCandidates();
      syncDynStageMode();
      syncDynEmptyPages();
      doLayout();
      applyAnchor(anchor);
    }
    api.savePos();
    changed();
  };
  api.setDynHideHl = on => {
    if (!dynData || !book || !dynStageEl) return;
    book.hideHl = !!on;
    if ((!dynNativePaged && horiz()) || pages.some(pg => pg.chunked || !pg.mounted)) {
      rebuildDynDom(true);
    } else {
      const anchor = findAnchorCandidates();
      syncDynStageMode();
      syncDynEmptyPages();
      doLayout();
      applyAnchor(anchor);
    }
    api.savePos();
    changed();
  };

  api.applyDynCols = (relayout = true) => {
    if (!dynData || !dynStageEl || !vp) return;
    const hz = horiz();
    if (hz) {
      if (relayout && ready) {
        rebuildDynDom(true);
        api.savePos();
      }
      return;
    }
    const vw = vp.clientWidth || window.innerWidth || 375;
    const vh = vp.clientHeight || window.innerHeight || 600;
    const { locked, pref, cols } = dynColsValue(vw);
    const layout = getDynCardLayout(book, dynData);
    const alignCls = cardAlignClass(layout.align);
    const hideFree = !!book.hideHl && !dynOrderMatters(book, dynData);
    const wantSig = `v|${cols}|${pref}|${Math.round(vw / 4)}|${Math.round(vh / 4)}|${hideFree ? 1 : 0}|${dynCardLayoutSig(book, dynData, layout)}`;
    if (relayout && ready && !dynNativePaged && wantSig !== dynSig) {
      rebuildDynDom(true);
      api.savePos();
      return;
    }
    const anchor = (relayout && ready) ? findAnchorCandidates() : null;
    const prevCol = dynStageEl.style.getPropertyValue('--dcol');
    dynStageEl.style.setProperty('--dcol', String(cols));
    let anyChanged = prevCol !== String(cols);
    const wantGridCls = 'dgrid cols-' + cols + alignCls;
    dynStageEl.querySelectorAll('.dgrid').forEach(g => {
      if (g.classList.contains('hz-fixed') || g.className !== wantGridCls) anyChanged = true;
      g.classList.remove('hz-fixed');
      g.style.removeProperty('--dcol');
      g.style.removeProperty('--drow');
      g.style.removeProperty('--card-gap');
      g.style.removeProperty('--card-zoom');
      g.style.removeProperty('zoom');
      g.style.removeProperty('width');
      g.style.removeProperty('height');
      g.className = wantGridCls;
    });
    dynStageEl.querySelectorAll('.dchips').forEach(c => {
      const useFlow = !locked && pref === 0 && !c.querySelector('.dline');
      const wantChipCls = 'dchips' + (locked ? ' fit-lines' : (pref > 0 ? ' forced cols-' + cols : (useFlow ? ' flow' : '')));
      if (c.className !== wantChipCls) anyChanged = true;
      c.className = wantChipCls;
    });
    if (anyChanged) dynStageEl.querySelectorAll('.dyn-page').forEach(p => { delete p.dataset.fitSig; });
    if (relayout && ready && anyChanged) {
      doLayout(false, !!anchor);
      if (anchor) applyAnchor(anchor);
      api.savePos();
    }
  };

  api.redrawDynAll = (opts = {}) => {
    if (!dynData || !book) return;
    const prevCurHidden = !!(pages[api.curPage] && pages[api.curPage].hidden);
    const prevHiddenArr = pages.map(p => p.hidden);
    const freeHidden = ready && !!book.hideHl && !dynOrderMatters(book, dynData);
    if (freeHidden && opts && opts.isUndo && Array.isArray(opts.sids) && opts.sids.length) {
      const markedNow = new Set();
      for (const a of (book.ann || [])) if (a.sid != null && (a.t === 'x' || a.t === 'h')) markedNow.add(String(a.sid));
      for (const sid of opts.sids) {
        if (markedNow.has(sid) || dynCardMap.has(sid)) continue;
        const hitMeta = dynAllMeta.find(m => m.sid === sid);
        const pg = hitMeta ? pages[hitMeta.pIdx] : null;
        if (pg && pg.mounted && pg.chunked) insertSingleChunkCard(pg, sid);
      }
    }
    const fastSids = (opts && Array.isArray(opts.sids) && opts.sids.length && !freeHidden) ? opts.sids : null;
    const anchor = freeHidden ? findAnchorCandidates(opts) : null;
    paintDynMarks(fastSids || (opts && Array.isArray(opts.sids) && opts.sids.length ? opts.sids : null));
    syncDynStageMode();
    api.refreshHidden(false);
    const curJustHidden = ready && !prevCurHidden && !!(pages[api.curPage] && pages[api.curPage].hidden);
    const unhiddenIdx = ready ? pages.findIndex((p, i) => prevHiddenArr[i] && !p.hidden) : -1;
    const hiddenChanged = pages.some((p, i) => p.hidden !== prevHiddenArr[i]);
    if (!fastSids || hiddenChanged || freeHidden) syncDynEmptyPages();
    syncDynAllDoneBox();
    if (freeHidden) {
      for (const p of pages) {
        if (!p.chunked || !p.chunkItems || p.renderedCount >= p.chunkItems.length) continue;
        let visCount = 0;
        for (let k = 0; k < p.renderedCount; k++) {
          const entry = dynCardMap.get(p.chunkItems[k].sid);
          if (entry && !entry.el.classList.contains('is-h') && !entry.el.classList.contains('is-x')) visCount++;
        }
        if (visCount < 18) appendCardChunk(p, CARD_BATCH, true);
      }
    }
    if (hiddenChanged || freeHidden) {
      doLayout(false, !!(freeHidden && anchor));
      const allHidden = pages.length > 0 && pages.every(p => p.hidden);
      if (curJustHidden && !allHidden) {
        const nxt = visIdx(api.curPage);
        api.goTo(nxt, true);
      } else if (curJustHidden && allHidden) {
        tx = 0; ty = 0; clampT(); applyT();
      } else if (unhiddenIdx >= 0 && unhiddenIdx !== api.curPage) {
        api.goTo(unhiddenIdx, false);
      } else if (freeHidden && anchor) {
        applyAnchor(anchor);
      }
      pagesUI();
      updatePageStrip();
    }
  };

  api.redrawSceneChips = () => {
    if (!scenesMode || !book) return;
    const st = ensureSceneState(book);
    const scs = scenesData && Array.isArray(scenesData.scenes) ? scenesData.scenes : [];
    pages.forEach((p, idx) => {
      if (!p) return;
      const sc = scs[idx];
      const marks = Array.isArray(st.marks[String(idx)]) ? st.marks[String(idx)] : [];
      const markMap = new Map();
      marks.forEach(mk => { if (mk) markMap.set(String(mk.num), mk); });
      if (p.masksBox) {
        p.masksBox.innerHTML = '';
        if (sc && sc.img && Array.isArray(sc.spots) && marks.length) {
          const srcUrl = dynAssetUrl(scenesData, sc.img);
          const readyImg = p.im && p.im.complete && p.im.naturalWidth > 0 ? p.im : null;
          marks.forEach(mk => {
            if (!mk) return;
            const numStr = String(mk.num);
            const sp = sc.spots.find(x => x && Number(x.num) === Number(mk.num));
            if (!sp) return;
            const col = sceneClueColor(book, mk.clueId, mk.color);
            const isElim = !!st.eliminated[numStr];
            if (typeof sp.mask === 'string' && sp.mask.startsWith('data:image/')) {
              const bx = clamp(Number(sp.x) || 0, 0, 1);
              const by = clamp(Number(sp.y) || 0, 0, 1);
              const bw = Math.max(0.006, Math.min(1 - bx, Number(sp.w) || 0.04));
              const bh = Math.max(0.006, Math.min(1 - by, Number(sp.h) || 0.04));
              const maskCss = `url("${sp.mask.replace(/["\\]/g, '')}") 0 0 / 100% 100% no-repeat`;
              const elM = h('div', {
                class: 'scene-spot-mask is-exact' + (isElim ? ' is-elim' : ''),
                style: `left:${bx * 100}%;top:${by * 100}%;width:${bw * 100}%;height:${bh * 100}%;background:${col};-webkit-mask:${maskCss};mask:${maskCss}`
              });
              p.masksBox.append(elM);
              return;
            }
            if (Array.isArray(sp.poly) && sp.poly.length >= 3) {
              const svgNS = 'http://www.w3.org/2000/svg';
              const svg = document.createElementNS(svgNS, 'svg');
              svg.setAttribute('viewBox', '0 0 1 1');
              svg.setAttribute('preserveAspectRatio', 'none');
              svg.setAttribute('class', 'scene-poly-svg' + (isElim ? ' is-elim' : ''));
              const poly = document.createElementNS(svgNS, 'polygon');
              poly.setAttribute('points', sp.poly.map(pt => `${clamp(Number(pt[0]) || 0, 0, 1)},${clamp(Number(pt[1]) || 0, 0, 1)}`).join(' '));
              poly.setAttribute('fill', col);
              poly.setAttribute('fill-opacity', isElim ? '0.48' : '0.76');
              svg.appendChild(poly);
              p.masksBox.append(svg);
              return;
            }
            const alpha = isElim ? 125 : 194;
            const paintMask = imgEl => {
              if (!p.masksBox) return;
              const sil = extractCharacterSilhouette(imgEl, sp, `${srcUrl}|${numStr}|${sp.x}|${sp.y}`);
              if (sil && sil.w > 0 && sil.h > 0) {
                const cv = document.createElement('canvas');
                cv.width = sil.w;
                cv.height = sil.h;
                cv.className = 'scene-spot-mask' + (isElim ? ' is-elim' : '');
                cv.style.left = `${sil.bbox.x * 100}%`;
                cv.style.top = `${sil.bbox.y * 100}%`;
                cv.style.width = `${sil.bbox.w * 100}%`;
                cv.style.height = `${sil.bbox.h * 100}%`;
                const ctx = cv.getContext('2d');
                if (!ctx) return;
                const imd = ctx.createImageData(sil.w, sil.h);
                const [rr, gg, bb] = hexToRgb(col);
                const d = imd.data;
                const m = sil.mask;
                for (let k = 0; k < m.length; k++) {
                  if (!m[k]) continue;
                  const o = k * 4;
                  d[o] = rr; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = alpha;
                }
                ctx.putImageData(imd, 0, 0);
                p.masksBox.append(cv);
              } else {
                const fb = h('div', {
                  class: 'scene-spot-mask is-fb' + (isElim ? ' is-elim' : ''),
                  style: `left:${clamp(Number(sp.x) || 0, 0, 1) * 100}%;top:${clamp(Number(sp.y) || 0, 0, 1) * 100}%;width:${clamp(Number(sp.w) || 0.04, 0.02, 1) * 100}%;height:${clamp(Number(sp.h) || 0.04, 0.02, 1) * 100}%;background:${col}`
                });
                p.masksBox.append(fb);
              }
            };
            if (readyImg) paintMask(readyImg);
            else if (srcUrl) loadSceneImgCached(srcUrl, paintMask);
          });
        }
      }
      if (p.spotsBox) {
        p.spotsBox.querySelectorAll('.scene-spot').forEach(btn => {
          const numStr = btn.dataset.spotNum || '';
          const mk = markMap.get(numStr);
          const isElim = !!st.eliminated[numStr];
          btn.classList.toggle('is-marked', !!mk);
          btn.classList.toggle('is-elim', !!mk && isElim);
          btn.style.removeProperty('--sc-col');
        });
      }
      if (!p.chipsBox) return;
      p.chipsBox.innerHTML = '';
      marks.forEach(mk => {
        if (!mk) return;
        const col = sceneClueColor(book, mk.clueId, mk.color);
        const fg = lum(col) > 0.55 ? '#15171c' : '#fff';
        const isElim = !!st.eliminated[String(mk.num)];
        const chip = h('span', {
          class: 'scene-chip' + (isElim ? ' is-elim' : ''),
          style: `background:${col};color:${fg}`,
          onclick: e => { e.stopPropagation(); openSceneSuspectSheet(mk.num); }
        },
          h('b', {}, String(mk.num)),
          h('button', {
            type: 'button', class: 'sc-x', 'aria-label': `Retirer n°${mk.num}`,
            onclick: e => { e.stopPropagation(); sceneUnmarkSuspect(book, scenesData, idx, mk.num); }
          }, '×'));
        p.chipsBox.append(chip);
      });
    });
  };
  api.loadDynamic = async (b, dyn) => {
    if (isScenesDyn(dyn)) {
      exitCrisp(); ready = false; laid = false; docGen++; doc = null; dynData = null; dynStageEl = null; dynCardMap.clear(); dynAllMeta = [];
      scenesMode = true; scenesData = dyn; book = b; pages = []; stage.innerHTML = ''; grayCache.clear(); api.curPage = 0;
      dynNativePaged = (dyn.scenes || []).length > 1;
      const scs = dyn.scenes || [];
      scs.forEach((sc, idx) => {
        const ratio0 = (sc && sc.w && sc.h) ? (sc.h / sc.w) : 1.45;
        const el = h('div', { class: 'pg scene-pg', 'data-scene-idx': String(idx) });
        const imgUrl = dynAssetUrl(dyn, (sc && sc.img) || '');
        const im = h('img', { class: 'scene-img', alt: (sc && sc.nom) || `Décor ${idx + 1}`, draggable: 'false' });
        if (imgUrl) {
          im.onload = () => {
            if (im.naturalWidth > 0 && im.naturalHeight > 0) {
              const nr = im.naturalHeight / im.naturalWidth;
              if (Math.abs(nr - pages[idx].ratio) > 0.002) {
                pages[idx].ratio = nr;
                ['hl', 'dr', 'tmp'].forEach(k => pages[idx][k].setAttribute('viewBox', `0 0 1 ${nr}`));
                if (ready) doLayout();
              }
              if (scenesMode && api.redrawSceneChips) api.redrawSceneChips();
            }
          };
          im.src = imgUrl;
        }
        const mk = cls => { const e = document.createElementNS(NS, 'svg'); e.setAttribute('class', cls); e.setAttribute('viewBox', `0 0 1 ${ratio0}`); e.setAttribute('preserveAspectRatio', 'none'); return e; };
        const hl = mk('hl'), dr = mk('dr'), tmp = mk('tmp');
        const masksBox = h('div', { class: 'scene-masks' });
        let spotsBox = null;
        if (sc && Array.isArray(sc.spots) && sc.spots.length) {
          spotsBox = h('div', { class: 'scene-spots' });
          sc.spots.forEach(sp => {
            if (!sp || !sp.num) return;
            const hasExactMask = typeof sp.mask === 'string' && sp.mask.startsWith('data:image/');
            const left = clamp(Number(sp.x) || 0, 0, 1) * 100;
            const top = clamp(Number(sp.y) || 0, 0, 1) * 100;
            const minDim = hasExactMask ? 0.006 : 0.02;
            const width = clamp(Number(sp.w) || 0.04, minDim, 1) * 100;
            const height = clamp(Number(sp.h) || 0.04, minDim, 1) * 100;
            const spStyle = hasExactMask
              ? `left:${left}%;top:${top}%;width:${width}%;height:${height}%;--sp-mask:url("${sp.mask.replace(/["\\]/g, '')}")`
              : `left:${left}%;top:${top}%;width:${width}%;height:${height}%`;
            const btn = h('button', {
              type: 'button',
              class: 'scene-spot' + (hasExactMask ? ' has-mask' : ''),
              'data-spot-num': String(sp.num),
              'data-spot-idx': String(idx),
              'aria-label': `Suspect n°${sp.num}`,
              title: `Suspect n°${sp.num}`,
              style: spStyle
            });
            spotsBox.append(btn);
          });
        }
        const cornerTitle = (sc && sc.nom) ? h('div', { class: 'scene-corner-title' }, sc.nom) : null;
        el.append(im, hl, dr, tmp, masksBox);
        if (cornerTitle) el.append(cornerTitle);
        if (spotsBox) el.append(spotsBox);
        stage.append(el);
        pages.push({ el, im, masksBox, spotsBox, chipsBox: null, hl, dr, tmp, ratio: ratio0, top: 0, left: 0, w: 1, h: 1, hidden: false });
      });
      s = 1; tx = 0; ty = 0;
      api.refreshHidden(false);
      doLayout();
      api.redrawSceneChips();
      const p0 = b.pos;
      if (p0 && p0.page != null && pages[p0.page]) api.goTo(p0.page, false);
      else api.goTo(0, false);
      clampT(); ready = true; applyT(); api.redrawAll(); api.refreshNum(); pagesUI(); updatePageStrip(); syncScnav();
      refreshSceneClueStrip();
      refreshSceneNavPanel();
      return;
    }
    scenesMode = false; scenesData = null;
    ready = false; laid = false; docGen++; doc = null; dynData = dyn; book = b; pages = []; dynCardMap.clear(); dynAllMeta = [];
    stage.innerHTML = ''; grayCache.clear(); api.curPage = 0;
    const keepPages = b.keepPages !== false;
    const byPage = new Map();
    (dyn.suspects || []).forEach((s, idx) => {
      const pKey = (keepPages && s.page_num != null) ? s.page_num : 1;
      if (!byPage.has(pKey)) byPage.set(pKey, []);
      byPage.get(pKey).push({ s, idx });
    });
    if (!byPage.size) byPage.set(1, []);
    dynSourceEntries = [...byPage.entries()];
    dynNativePaged = dynSourceEntries.length > 1;

    rebuildDynDom(false);
    const p0 = b.pos;
    if (p0 && p0.v === 3) {
      let targetIdx = (p0.page != null && pages[p0.page]) ? p0.page : 0;
      const sidStr = p0.sid != null ? String(p0.sid) : null;
      const sidMeta = sidStr ? dynAllMeta.find(m => m.sid === sidStr) : null;
      if (sidMeta && pages[sidMeta.pIdx] && !pages[sidMeta.pIdx].hidden) targetIdx = sidMeta.pIdx;
      targetIdx = visIdx(clamp(targetIdx, 0, Math.max(0, pages.length - 1)));
      s = clamp(p0.zoom || 1, 1, MAXZ);
      const pg = pages[targetIdx];
      syncDynPageWindow(targetIdx);
      if (!pg || pg.hidden || p0.atTop) {
        api.goTo(targetIdx);
      } else if (horiz() && s <= 1.02) {
        api.goTo(targetIdx);
      } else if (horiz()) {
        const ref = pg.left + (p0.frac || 0) * pg.w;
        tx = vp.clientWidth * 0.5 - ref * s;
        const cardEntry = sidStr ? dynCardMap.get(sidStr) : null;
        if (cardEntry && cardEntry.el && cardEntry.el.offsetHeight > 0 && vp) {
          const er = cardEntry.el.getBoundingClientRect(), vr = vp.getBoundingClientRect();
          tx += (vr.left + vr.width * (p0.sidLeftRel != null ? clamp(p0.sidLeftRel, 0.05, 0.8) : 0.45)) - er.left;
          ty += (vr.top + vr.height * (p0.sidTopRel != null ? clamp(p0.sidTopRel, 0.05, 0.8) : 0.45)) - er.top;
        } else if (p0.tyn != null) {
          ty = p0.tyn * vp.clientHeight;
        }
        api.curPage = targetIdx;
      } else {
        api.goTo(targetIdx);
        const cardEntry = sidStr ? dynCardMap.get(sidStr) : null;
        if (cardEntry && cardEntry.el && cardEntry.el.offsetHeight > 0 && vp) {
          const er = cardEntry.el.getBoundingClientRect(), vr = vp.getBoundingClientRect();
          const wantRel = p0.sidTopRel != null ? clamp(p0.sidTopRel, 0.03, 0.72) : 0.25;
          ty += (vr.top + vr.height * wantRel) - er.top;
          if (s > 1.02 && p0.txn != null) tx = p0.txn * vp.clientWidth;
        } else if (p0.frac > 0) {
          const ref = pg.top + p0.frac * pg.h;
          ty = -(ref - (vp.clientHeight * 0.3) / s) * s;
          if (s > 1.02 && p0.txn != null) tx = p0.txn * vp.clientWidth;
        }
        api.curPage = targetIdx;
      }
    } else {
      api.goTo(visIdx(0));
    }
    clampT(); ready = true; applyT(); api.redrawAll(); api.refreshNum(); pagesUI(); updatePageStrip(); syncScnav(); vp.scrollTop = 0; vp.scrollLeft = 0;
  };

  api.load = async (d, b) => {
    exitCrisp(); ready = false; laid = false; docGen++; doc = d; dynData = null; dynStageEl = null; scenesMode = false; scenesData = null; dynCardMap.clear(); dynAllMeta = []; dynNativePaged = d.numPages > 1; dynSourceEntries = []; dynSig = ''; book = b; pages = []; stage.innerHTML = ''; grayCache.clear(); api.curPage = 0;
    for (let i = 1; i <= d.numPages; i++) {
      const pg = await d.getPage(i); const v = pg.getViewport({ scale: 1 }); const ratio = v.height / v.width;
      const el = h('div', { class: 'pg' }); const cv = document.createElement('canvas'); cv.width = 2; cv.height = 2;
      const mk = cls => { const e = document.createElementNS(NS, 'svg'); e.setAttribute('class', cls); e.setAttribute('viewBox', `0 0 1 ${ratio}`); e.setAttribute('preserveAspectRatio', 'none'); return e; };
      const hl = mk('hl'), dr = mk('dr'), tmp = mk('tmp'); el.append(cv, hl, dr, tmp); stage.append(el);
      pages.push({ el, cv, hl, dr, tmp, ratio, rw: 0, want: 0, gen: 0, task: null, top: 0, left: 0, w: 1, h: 1, hidden: false });
    }
    s = 1; tx = 0; ty = 0; api.refreshHidden(false); doLayout();
    const p0 = b.pos;
    if (p0 && p0.v === 2 && pages[p0.page]) {
      s = clamp(p0.zoom || 1, 1, MAXZ); const pg = pages[p0.page];
      if (pg.hidden || p0.atTop || (horiz() && s <= 1.02)) api.goTo(p0.page);
      else if (horiz()) {
        const ref = pg.left + (p0.frac || 0) * pg.w;
        tx = vp.clientWidth * 0.5 - ref * s;
        if (p0.tyn != null) ty = p0.tyn * vp.clientHeight;
        api.curPage = p0.page;
      } else {
        const ref = pg.top + (p0.frac || 0) * pg.h;
        ty = -(ref - (vp.clientHeight * 0.3) / s) * s;
        if (s > 1.02 && p0.txn != null) tx = p0.txn * vp.clientWidth;
        api.curPage = p0.page;
      }
    } else api.goTo(0);
    clampT(); ready = true; applyT(); api.redrawAll(); api.refreshNum(); syncScnav(); vp.scrollTop = 0; vp.scrollLeft = 0;
    if (!(p0 && p0.v === 2)) { setTimeout(() => { if (ready && !userMoved) api.goTo(0); }, 400); }
  };

  api.layout = () => { if (ready) doLayout(); };
  function exitCrisp() {
    if (crispScale !== 1) {
      crispScale = 1;
      if (dynStageEl) dynStageEl.style.zoom = '';
    }
  }
  function doLayout(fromRebuild = false, skipAnchor = false, hzCfgOverride = null) {
    if ((!doc && !dynData && !scenesMode) || !vp) return; const vw = vp.clientWidth, vh = vp.clientHeight; if (!vw || !vh) return;
    exitCrisp();
    const hz = horiz();
    const ui = normUI();
    if (dynData && !fromRebuild) {
      const { pref, cols } = dynColsValue(vw);
      const hideFree = !!book.hideHl && !dynOrderMatters(book, dynData);
      const wantSig = `${hz ? 'h' : 'v'}|${cols}|${pref}|${Math.round(vw / 4)}|${Math.round(vh / 4)}|${hideFree ? 1 : 0}|${dynCardLayoutSig(book, dynData)}`;
      const needRebuild = (!dynNativePaged && wantSig !== dynSig) || (hz && wantSig !== dynSig);
      if (needRebuild) {
        rebuildDynDom(laid);
        return;
      }
    }
    let anchor = null; if (!skipAnchor && laid && pages.length) { const ref = refLine(), i = pageAt(ref), pp = pages[i]; if (pp && (hz ? pp.w : pp.h) > 0) anchor = { i, f: clamp((ref - (hz ? pp.left : pp.top)) / (hz ? pp.w : pp.h), 0, 1) }; }
    if (dynData && dynStageEl) {
      const allNames = dynSourceEntries.length > 0 && dynSourceEntries.every(([, items]) => isChipsList(items.map(x => x.s)));
      dynStageEl.classList.toggle('hz', hz);
      dynStageEl.classList.toggle('is-paged', dynNativePaged);
      dynStageEl.classList.toggle('has-card-pages', dynNativePaged && !allNames);
      dynStageEl.classList.toggle('dyn-cont', !dynNativePaged && !hz);
      dynStageEl.style.setProperty('--pvh', vh + 'px');
      dynStageEl.style.setProperty('--pvw', vw + 'px');
      dynStageEl.style.width = hz ? '' : (vw + 'px');
      pages.forEach(p => {
        p.el.style.display = p.hidden ? 'none' : '';
        if (!p.hidden && hz) {
          const pw = p.el.classList.contains('is-names') ? Math.min(560, Math.max(240, vw - 16)) : Math.max(240, vw - 16);
          p.el.style.width = pw + 'px';
        } else {
          p.el.style.width = '';
        }
      });
      if (!hz) api.applyDynCols(false);
      const hasImgsMeta = !!(dynData.meta && dynData.meta.avec_images);
      const hzCfg = hzCfgOverride || ((hz && !allNames) ? computeHzCardGrid(vw, vh, hasImgsMeta) : null);
      const fitNamesWidthOnly = !dynNativePaged && !hz;
      pages.forEach(p => {
        if (p.hidden || !p.mounted) return;
        fitParchmentFont(p.el, vh, fitNamesWidthOnly);
        fitDynCards(p.el, vh, hzCfg);
      });
      for (const p of pages) {
        if (p.hidden) continue;
        p.left = p.el.offsetLeft; p.top = p.el.offsetTop; p.w = p.el.offsetWidth || vw; p.h = p.el.offsetHeight || vh;
      }
      TW = hz ? Math.max(vw, dynStageEl.scrollWidth || vw) : vw;
      TH = hz ? vh : Math.max(vh, dynStageEl.scrollHeight || vh);
      stage.style.width = TW + 'px'; stage.style.height = TH + 'px';
      api.curPage = visIdx(clamp(api.curPage, 0, pages.length - 1));
      if (!skipAnchor && anchor) { const pp = pages[anchor.i]; if (pp && !pp.hidden) { if (hz) tx = vp.clientWidth * 0.5 - (pp.left + anchor.f * pp.w) * s; else if (s > 1.02) ty = vp.clientHeight * 0.3 - (pp.top + anchor.f * pp.h) * s; else if (dynNativePaged) ty = -Math.max(0, pp.top - 8); } }
      if (hz && s <= 1.02) ty = 0;
      laid = true; clampT(); applyT(); syncScnav(); return;
    }
    const visPages = pages.filter(p => !p.hidden);
    const peekM = (scenesMode && hz && visPages.length > 1) ? 28 : M;
    let pos = peekM;
    for (const p of pages) {
      if (p.hidden) { p.el.style.display = 'none'; continue; }
      let w, hh;
      if (hz) {
        hh = vh - 2 * M; w = hh / p.ratio;
        const maxW = Math.max(200, vw - 2 * peekM);
        if (w > maxW) { w = maxW; hh = w * p.ratio; }
        p.left = pos; p.top = (vh - hh) / 2; pos += w + (scenesMode ? 12 : GAP);
      } else {
        w = vw - 2 * M; hh = w * p.ratio;
        if (hh > vh - 2 * M) { hh = vh - 2 * M; w = hh / p.ratio; }
        p.left = (vw - w) / 2;
        p.top = (visPages.length === 1 && hh < vh - 2 * M) ? (vh - hh) / 2 : pos;
        pos += hh + (scenesMode ? 12 : GAP);
      }
      p.w = w; p.h = hh; p.el.style.cssText = `display:block;left:${p.left}px;top:${p.top}px;width:${w}px;height:${hh}px`;
    }
    const usedGap = scenesMode ? 12 : GAP;
    if (hz) { TW = pos - usedGap + peekM; TH = vh; } else { TW = vw; TH = Math.max(vh, pos - usedGap + M); }
    stage.style.width = TW + 'px'; stage.style.height = TH + 'px';
    if (anchor) { const pp = pages[anchor.i]; if (hz) tx = vp.clientWidth * 0.5 - (pp.left + anchor.f * pp.w) * s; else ty = vp.clientHeight * 0.3 - (pp.top + anchor.f * pp.h) * s; }
    if (hz && s <= 1.02) ty = 0;
    laid = true; clampT(); applyT(); syncScnav();
  }
  function syncScnav() {
    const sc = $('#scnav'); if (!sc || !vp) return;
    const vw = vp.clientWidth || 0, vh = vp.clientHeight || 0;
    const rEl = $('#reader');
    const pnavShown = !!(!document.body.classList.contains('h-page') && !(rEl && rEl.classList.contains('is-dyn-1p')));
    const canScroll = !!((dynData && (!dynNativePaged || TH * s > vh + 12 || TW * s > vw + 12)) || TH * s > vh + 12 || TW * s > vw + 12);
    sc.classList.toggle('hidden', pnavShown || !canScroll);
    syncBarMerge();
  }
  function clampT() {
    const vw = vp.clientWidth, vh = vp.clientHeight, cw = TW * s, ch = TH * s;
    tx = cw <= vw + 0.5 ? (vw - cw) / 2 : clamp(tx, vw - cw, 0);
    if (horiz() && s <= 1.02) { ty = 0; return; }
    ty = ch <= vh ? (horiz() && !dynData ? (vh - ch) / 2 : 0) : clamp(ty, vh - ch, 0);
  }
  function applyT() {
    const canKeepCrisp = dynData && dynStageEl && crispScale > 1.03 && Math.abs(s - crispScale) < 0.001 && !stage.classList.contains('snapping');
    if (canKeepCrisp) {
      stage.style.transform = `translate(${tx}px,${ty}px)`;
    } else {
      exitCrisp();
      stage.classList.toggle('is-zooming', s > 1.03 && !stage.classList.contains('snapping'));
      stage.style.transform = s <= 1.005 ? `translate(${tx}px,${ty}px)` : `translate(${tx}px,${ty}px) scale(${s})`;
    }
    const zr = $('#zrst'); if (zr) { zr.classList.toggle('hidden', s <= 1.05); if (s > 1.05) zr.textContent = Math.round(s * 100) + ' %'; }
    if (!vis) vis = requestAnimationFrame(() => { vis = 0; updateVisible(); });
    clearTimeout(hiT);
    hiT = setTimeout(() => {
      updateVisible(true);
      if (dynData && dynStageEl) {
        if (s > 1.03 && !stage.classList.contains('snapping') && !(gest && gest.type === 'pinch')) {
          crispScale = s;
          stage.classList.remove('is-zooming');
          dynStageEl.style.zoom = String(s);
          stage.style.transform = `translate(${tx}px,${ty}px)`;
        } else {
          exitCrisp();
          stage.classList.remove('is-zooming');
          stage.style.transform = s <= 1.005 ? `translate(${tx}px,${ty}px)` : `translate(${tx}px,${ty}px) scale(${s})`;
        }
      } else {
        stage.classList.remove('is-zooming');
      }
      if (S.sel) api.redrawAll();
    }, 140);
    if (ready) { clearTimeout(posT); posT = setTimeout(() => { api.savePos(); changed(true); }, 900); }
  }
  function refLine() { return horiz() ? (-tx + vp.clientWidth * 0.5) / s : (-ty + vp.clientHeight * 0.3) / s; }
  function pageAt(v) { const hz = horiz(); let lastV = 0; for (let i = 0; i < pages.length; i++) { const p = pages[i]; if (p.hidden) continue; lastV = i; if (v < (hz ? p.left + p.w : p.top + p.h) + GAP / 2) return i; } return lastV; }
  api.refreshHidden = (relayout = true) => {
    const dis = (dynData && !dynNativePaged) ? [] : ((book && book.disabled) || []);
    const auto = dynPageDoneSet();
    const off = S.settings.hide.pgoff;
    pages.forEach((p, i) => {
      const isMan = !off && dis.includes(i);
      const isAuto = auto.has(i);
      const d = isMan || isAuto;
      p.hidden = d && !S.showAllPages;
      p.el.classList.toggle('dim', d && !!S.showAllPages);
      if (isAuto) p.el.dataset.doneAuto = '1'; else delete p.el.dataset.doneAuto;
    });
    if (relayout) doLayout();
  };
  const visIdx = i => { if (!pages[i] || !pages[i].hidden) return i; for (let k = i + 1; k < pages.length; k++) if (!pages[k].hidden) return k; for (let k = i - 1; k >= 0; k--) if (!pages[k].hidden) return k; return i; };
  function updateVisible(force) {
    if ((!doc && !dynData && !scenesMode) || !pages.length) return;
    const cp = pageAt(refLine()); if (cp !== api.curPage || force === undefined) { api.curPage = cp; api.refreshNum(); updatePageStrip(); if (scenesMode) { refreshSceneClueStrip(); refreshSceneNavPanel(); } }
    if (scenesMode) return;
    if (dynData) {
      syncDynPageWindow(cp);
      if (!horiz() && vp) {
        const vh = vp.clientHeight || 600;
        const viewB = (-ty + vh) / s;
        const p = pages[cp];
        if (p && p.chunked && !p.hidden && p.renderedCount < p.chunkItems.length) {
          if (viewB > (p.top + p.h) - Math.max(420, vh * 1.4)) {
            appendCardChunk(p, CARD_BATCH, true);
          }
        }
      }
      return;
    }
    const vw = vp.clientWidth, vh = vp.clientHeight;
    const L = -tx / s, T = -ty / s, R = L + vw / s, B = T + vh / s, mx = (R - L) * 0.5, my = (B - T) * 0.5;
    pages.forEach((p, i) => {
      const v = !p.hidden && p.left < R + mx && p.left + p.w > L - mx && p.top < B + my && p.top + p.h > T - my;
      const far = p.hidden || p.left > R + mx * 3 || p.left + p.w < L - mx * 3 || p.top > B + my * 3 || p.top + p.h < T - my * 3;
      if (v) { const Q = clamp(Math.ceil(s - 0.05), 1, MAXZ); const maxW = Math.sqrt(12e6 / p.ratio); const pxW = Math.round(Math.min(p.w * dpr * Q, maxW)); if (force || !p.rw) renderPage(i, pxW); else if (pxW > p.rw * 1.15 && force !== undefined) renderPage(i, pxW); }
      else if (far && p.rw) { if (p.task) { try { p.task.cancel(); } catch (e) { } } p.gen++; const c = document.createElement('canvas'); c.width = 2; c.height = 2; p.cv.replaceWith(c); p.cv = c; p.rw = 0; p.want = 0; }
    });
  }
  async function renderPage(i, pxW) {
    const p = pages[i]; if (!p || p.rw === pxW || p.want === pxW) return; p.want = pxW; if (p.task) { try { p.task.cancel(); } catch (e) { } }
    const gen = ++p.gen, dg = docGen;
    try {
      const pg = await doc.getPage(i + 1); const base = pg.getViewport({ scale: 1 }); const v = pg.getViewport({ scale: pxW / base.width });
      const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
      const task = pg.render({ canvasContext: c.getContext('2d'), viewport: v }); p.task = task; await task.promise;
      if (gen !== p.gen || dg !== docGen) return; p.cv.replaceWith(c); p.cv = c; p.rw = pxW;
    } catch (e) { if (!(e && e.name === 'RenderingCancelledException')) console.error(e); }
    finally { if (p.gen === gen) p.want = 0; }
  }
  function zoomAt(cx, cy, ns) { ns = clamp(ns, 1, MAXZ); const sx = (cx - tx) / s, sy = (cy - ty) / s; s = ns; tx = cx - sx * s; ty = cy - sy * s; clampT(); applyT(); }

  api.goTo = (i, anim = false) => {
    if (!pages.length) return; i = visIdx(clamp(i, 0, pages.length - 1)); const p = pages[i]; if (!p) return;
    if (anim) {
      exitCrisp();
      stage.classList.add('snapping');
      clearTimeout(snapT);
      snapT = setTimeout(() => stage.classList.remove('snapping'), 220);
    } else {
      stage.classList.remove('snapping');
    }
    if (dynData) {
      syncDynPageWindow(i);
      const tp = pages[i];
      if (horiz()) { tx = (vp.clientWidth - tp.w * s) / 2 - tp.left * s; if (s <= 1.02) ty = 0; }
      else ty = -Math.max(0, tp.top - 8) * s;
      api.curPage = i;
      clampT(); applyT(); api.refreshNum(); updatePageStrip(); return;
    }
    if (horiz()) { tx = (vp.clientWidth - p.w * s) / 2 - p.left * s; if (s <= 1.02) ty = 0; }
    else ty = -(p.top - M) * s;
    api.curPage = i;
    clampT(); applyT(); updateVisible(true);
  };
  api.jumpTop = () => {
    if (!pages.length || !vp) return;
    api.cancelMotion();
    const firstIdx = visIdx(0);
    const p = pages[firstIdx];
    if (!p) return;
    exitCrisp();
    stage.classList.add('snapping');
    clearTimeout(snapT);
    snapT = setTimeout(() => stage.classList.remove('snapping'), 240);
    if (dynData) syncDynPageWindow(firstIdx);
    const tp = pages[firstIdx] || p;
    if (horiz()) {
      tx = s <= 1.02 ? (vp.clientWidth - tp.w * s) / 2 - tp.left * s : 0;
      ty = 0;
    } else {
      tx = s <= 1.02 ? 0 : tx;
      ty = 0;
    }
    api.curPage = firstIdx;
    clampT(); applyT(); api.refreshNum(); updatePageStrip(); updateVisible(true);
  };
  api.jumpBottom = () => {
    if (!pages.length || !vp) return;
    api.cancelMotion();
    let lastIdx = pages.length - 1;
    while (lastIdx > 0 && pages[lastIdx].hidden) lastIdx--;
    if (pages[lastIdx] && pages[lastIdx].hidden) return;
    exitCrisp();
    stage.classList.add('snapping');
    clearTimeout(snapT);
    snapT = setTimeout(() => stage.classList.remove('snapping'), 240);
    if (dynData) {
      syncDynPageWindow(lastIdx);
      const lp = pages[lastIdx];
      if (lp && lp.chunked && lp.renderedCount < lp.chunkItems.length) {
        appendCardChunk(lp, lp.chunkItems.length - lp.renderedCount, true);
      }
    }
    const tp = pages[lastIdx];
    if (horiz()) {
      tx = (tp && s <= 1.02) ? (vp.clientWidth - tp.w * s) / 2 - tp.left * s : (vp.clientWidth - TW * s);
      ty = s > 1.02 ? Math.min(0, vp.clientHeight - TH * s) : 0;
    } else {
      ty = Math.min(0, vp.clientHeight - TH * s);
    }
    api.curPage = lastIdx;
    clampT(); applyT(); api.refreshNum(); updatePageStrip(); updateVisible(true);
  };
  api.step = d => { let i = api.curPage + d; while (i >= 0 && i < pages.length && pages[i].hidden) i += d; if (i < 0 || i >= pages.length) return; api.goTo(i, true); };
  api.savePos = () => {
    if (!book || !pages.length || (!doc && !dynData && !scenesMode) || !vp || !ready) return;
    const ref = refLine(), i = pageAt(ref), p = pages[i], hz = horiz();
    const denom = (hz ? (p && p.w) : (p && p.h)) || 1;
    const base = (hz ? (p && p.left) : (p && p.top)) || 0;
    const atTop = hz ? (Math.abs(tx) <= 10 && (!p || p.pIdx === 0 || Math.abs(tx - ((vp.clientWidth - p.w * s) / 2 - p.left * s)) <= 10) && Math.abs(ty) <= 10) : (Math.abs(ty) <= 10);
    const posObj = {
      v: dynData ? 3 : 2,
      page: i,
      frac: clamp((ref - base) / denom, 0, 1),
      zoom: s,
      txn: tx / (vp.clientWidth || 1),
      tyn: ty / (vp.clientHeight || 1),
      atTop
    };
    if (dynData && p && p.sids && p.sids.length) {
      const vr = vp.getBoundingClientRect();
      const targetX = vr.left + vr.width * 0.5;
      const targetY = hz ? (vr.top + vr.height * 0.5) : (vr.top + vr.height * 0.25);
      const freeHide = !!(dynStageEl && dynStageEl.classList.contains('dyn-free') && dynStageEl.classList.contains('hide-hl'));
      let bestSid = null, bestRect = null, bestDist = 1e12;
      for (const sid of p.sids) {
        const entry = dynCardMap.get(sid);
        const el = entry && entry.el;
        if (!el || !el.isConnected) continue;
        if (freeHide && (el.classList.contains('is-h') || el.classList.contains('is-x'))) continue;
        if (el.offsetWidth <= 0 || el.offsetHeight <= 0) continue;
        const r = el.getBoundingClientRect();
        if (r.right < vr.left - 80 || r.left > vr.right + 80 || r.bottom < vr.top - 80 || r.top > vr.bottom + 80) continue;
        const cx = (r.left + r.right) * 0.5, cy = (r.top + r.bottom) * 0.5;
        const dist = Math.hypot(cx - targetX, cy - targetY);
        if (dist < bestDist) { bestDist = dist; bestSid = sid; bestRect = r; }
      }
      if (bestSid && bestRect) {
        posObj.sid = bestSid;
        posObj.sidTopRel = (bestRect.top - vr.top) / Math.max(1, vr.height);
        posObj.sidLeftRel = (bestRect.left - vr.left) / Math.max(1, vr.width);
      }
    }
    book.pos = posObj;
  };

  /* --- dessin des annotations --- */
  const esc = n => +n.toFixed(5);
  function crossPath(a) {
    const sh = a.shape || S.settings.shape;
    if (sh === 'square') return `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="0.004"/>`;
    if (sh === 'custom' && S.settings.custom && S.settings.custom.length) return '<path d="' + S.settings.custom.map(st => st.map((p, k) => (k ? 'L' : 'M') + esc(a.x + p[0] * a.w) + ' ' + esc(a.y + p[1] * a.h)).join('')).join('') + '"/>';
    return `<path d="M${a.x} ${a.y}L${a.x + a.w} ${a.y + a.h}M${a.x + a.w} ${a.y}L${a.x} ${a.y + a.h}"/>`;
  }
  const ptsD = pts => pts.map((q, k) => (k ? 'L' : 'M') + q[0] + ' ' + q[1]).join('') + (pts.length === 1 ? `L${pts[0][0] + 0.0001} ${pts[0][1]}` : '');
  api.annMarkup = (i, withSel) => {
    const p = pages[i]; let hl = '', dr = ''; if (!p || !book) return { hl, dr };
    const op = S.settings.hlOp, hr = 13 / (p.w * s || 1);
    for (const a of book.ann) {
      if (a.page !== i) continue; const c = colorOf(a);
      if (a.t === 'h') hl += `<rect x="${esc(a.x)}" y="${esc(a.y)}" width="${esc(a.w)}" height="${esc(a.h)}" rx="0.003" fill="${c}" fill-opacity="${op}"/>`;
      else if (a.t === 'x') {
        dr += `<g fill="none" stroke="${c}" stroke-width="${a.th}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92">${crossPath(a)}</g>`;
        if (withSel && S.sel === a.id) { dr += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" fill="none" stroke="#2563eb" stroke-width="${hr * 0.15}" stroke-dasharray="${hr * 0.5} ${hr * 0.4}"/>`; for (const [cx, cy] of [[a.x, a.y], [a.x + a.w, a.y], [a.x + a.w, a.y + a.h], [a.x, a.y + a.h]]) dr += `<circle cx="${cx}" cy="${cy}" r="${hr}" fill="#fff" stroke="#2563eb" stroke-width="${hr * 0.2}"/>`; }
      } else if (a.t === 'b') dr += `<path d="${ptsD(a.pts)}" fill="none" stroke="${c}" stroke-width="${a.w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>`;
    }
    return { hl, dr };
  };
  api.drawPage = i => {
    if (dynData) { api.redrawDynAll(); return; }
    const p = pages[i]; if (!p || !book) return; const m = api.annMarkup(i, true); p.hl.innerHTML = m.hl; p.dr.innerHTML = m.dr;
  };
  api.redrawAll = () => {
    if (dynData) { api.redrawDynAll(); return; }
    if (scenesMode) api.redrawSceneChips();
    for (let i = 0; i < pages.length; i++) api.drawPage(i);
  };
  const tmpDraw = (i, html) => { if (pages[i] && pages[i].tmp) pages[i].tmp.innerHTML = html; };
  const clearTmp = () => pages.forEach(p => { if (p.tmp && p.tmp.innerHTML) p.tmp.innerHTML = ''; });

  function handleDynTap(sid, pgIdx, forceTool) {
    const tool = forceTool || S.tool || 'hl';
    if (tool === 'cross') {
      const ex = (book.ann || []).find(a => a.t === 'x' && String(a.sid) === sid);
      if (ex) return;
      addAnn({ t: 'x', sid, page: pgIdx });
    } else if (tool === 'hl') {
      const ex = (book.ann || []).find(a => a.t === 'h' && String(a.sid) === sid);
      if (ex) return;
      addAnn({ t: 'h', sid, page: pgIdx });
    } else if (tool === 'erase') {
      const had = (book.ann || []).some(a => String(a.sid) === sid);
      if (!had) return;
      const before = snap();
      book.ann = book.ann.filter(a => String(a.sid) !== sid);
      pushUndo(before); if (book.status === 'new') book.status = 'doing';
      api.redrawDynAll({ sids: [sid] }); updateSuspectBadge(); updatePageStrip(); changed();
    }
  }

  /* --- gestes --- */
  const P = e => { const r = vp.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function toPage(x, y, fixed) {
    const sy = (y - ty) / s, sx = (x - tx) / s; const i = fixed != null ? fixed : pageAt(horiz() ? sx : sy); const p = pages[i];
    return { i, x: (sx - p.left) / p.w, y: (sy - p.top) / p.w };
  }
  const toScreen = (i, ux, uy) => { const p = pages[i]; return { x: tx + (p.left + ux * p.w) * s, y: ty + (p.top + uy * p.w) * s }; };
  const segDist = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy; let t = L ? ((px - x1) * dx + (py - y1) * dy) / L : 0; t = clamp(t, 0, 1); return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); };
  const hitAnn = (i, ux, uy, tolPx) => {
    const tol = tolPx / (pages[i].w * s); const A = book.ann;
    for (let k = A.length - 1; k >= 0; k--) {
      const a = A[k]; if (a.page !== i) continue;
      if (a.t === 'h' || a.t === 'x') { if (ux >= a.x - tol && ux <= a.x + a.w + tol && uy >= a.y - tol && uy <= a.y + a.h + tol) return a; }
      else if (a.t === 'b') { const pts = a.pts; for (let j = 0; j < pts.length; j++) { const q = pts[j], q2 = pts[j + 1] || q; if (segDist(ux, uy, q[0], q[1], q2[0], q2[1]) < tol + a.w) return a; } }
    }
    return null;
  };

  function onDown(e) {
    if (!doc && !dynData && !scenesMode) return;
    if (e.target && e.target.closest && e.target.closest('.dyn-more-bar button, .dyn-all-done button, .scene-hd, .scene-chips, .scene-chip, .scene-add-btn')) return;
    userMoved = true; cancelAnimationFrame(raf);
    clearTimeout(snapT); stage.classList.remove('snapping');
    const dynHit = dynData && e.target && e.target.closest ? e.target.closest('[data-sid]') : null;
    const dynPgEl = dynData && e.target && e.target.closest ? e.target.closest('.dyn-page') : null;
    try { vp.setPointerCapture(e.pointerId); } catch (_) { }
    const q = P(e); ptrs.set(e.pointerId, { x: q.x, y: q.y });
    if (ptrs.size === 2) {
      gest && gest.cancel && gest.cancel();
      pinchUntil = performance.now() + 300;
      const [a, b] = [...ptrs.values()]; const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      gest = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: s, sx: (c.x - tx) / s, sy: (c.y - ty) / s };
      return;
    }
    if (ptrs.size > 2) { gest && gest.cancel && gest.cancel(); gest = { type: 'none' }; return; }
    if (dynData) {
      const sid = dynHit ? dynHit.dataset.sid : null;
      const pgIdx = dynPgEl ? parseInt(dynPgEl.dataset.pidx, 10) : api.curPage;
      const allowTap = performance.now() >= pinchUntil && !!sid;
      if (allowTap) lastDynSid = sid;
      const g = { type: 'dyn', lx: q.x, ly: q.y, lt: performance.now(), vx: 0, vy: 0, moved: false, x0: q.x, y0: q.y, startPage: api.curPage, sid: allowTap ? sid : null, pgIdx: isNaN(pgIdx) ? 0 : pgIdx, longFired: false };
      if (allowTap) {
        g.timer = setTimeout(() => {
          if (gest === g && !g.moved && ptrs.size === 1) {
            g.longFired = true; navigator.vibrate && navigator.vibrate(15);
            openSuspectDetail(g.sid, g.pgIdx);
          }
        }, 460);
        g.cancel = () => clearTimeout(g.timer);
      }
      gest = g; return;
    }
    startSingle(q, e);
  }
  function startSingle(q, e) {
    const t = S.tool;
    if (!t || (scenesMode && t === 'hl')) {
      const spotHit = scenesMode && e && e.target && e.target.closest ? e.target.closest('.scene-spot') : null;
      const spotNum = spotHit ? parseInt(spotHit.dataset.spotNum, 10) : 0;
      const spotIdx = spotHit ? parseInt(spotHit.dataset.spotIdx, 10) : -1;
      gest = { type: 'pan', lx: q.x, ly: q.y, lt: performance.now(), vx: 0, vy: 0, moved: false, x0: q.x, y0: q.y, startPage: api.curPage, spotNum: spotNum || 0, spotIdx: isNaN(spotIdx) ? -1 : spotIdx };
      return;
    }
    const pp = toPage(q.x, q.y); const base = { x0: q.x, y0: q.y, p0: pp, moved: false };
    if (t === 'hl') {
      const g = { type: 'hl', ...base, cancel: clearTmp, words: [], last: pp }; gest = g;
      getGray(pp.i).then(gr => { g.gray = gr; g.onWord = !!detectWord(gr.data, gr.w, gr.h, pp.x * gr.w, pp.y * gr.w, S.settings.sens); }).catch(() => { });
    }
    else if (t === 'brush') { gest = { type: 'brush', ...base, pts: [[esc(pp.x), esc(pp.y)]], cancel: clearTmp }; tmpDraw(pp.i, brushTmp(pp.i, gest.pts)); }
    else if (t === 'erase') {
      if (scenesMode && e && e.target && e.target.closest) {
        const spotHit = e.target.closest('.scene-spot');
        if (spotHit) {
          const spNum = parseInt(spotHit.dataset.spotNum, 10);
          const spIdx = parseInt(spotHit.dataset.spotIdx, 10);
          const st = ensureSceneState(book);
          const marks = !isNaN(spIdx) && Array.isArray(st.marks[String(spIdx)]) ? st.marks[String(spIdx)] : [];
          if (spNum && marks.some(m => m && String(m.num) === String(spNum))) {
            sceneUnmarkSuspect(book, scenesData, spIdx, spNum);
            gest = { type: 'none' };
            return;
          }
        }
      }
      gest = { type: 'erase', ...base, before: snap(), prev: null }; eraseAt(q);
    }
    else if (t === 'cross') {
      const sel = S.sel && book.ann.find(a => a.id === S.sel);
      if (sel) {
        const cs = [[sel.x, sel.y], [sel.x + sel.w, sel.y], [sel.x + sel.w, sel.y + sel.h], [sel.x, sel.y + sel.h]];
        for (let k = 0; k < 4; k++) { const sp = toScreen(sel.page, cs[k][0], cs[k][1]); if (Math.hypot(sp.x - q.x, sp.y - q.y) < 26) { gest = { type: 'resize', ...base, a: sel, k, opp: cs[(k + 2) % 4], before: snap() }; return; } }
        const hit = pp.i === sel.page && pp.x >= sel.x && pp.x <= sel.x + sel.w && pp.y >= sel.y && pp.y <= sel.y + sel.h;
        if (hit) { gest = { type: 'move', ...base, a: sel, ox: pp.x - sel.x, oy: pp.y - sel.y, before: snap() }; return; }
        gest = { type: 'desel', ...base }; return;
      }
      const hit = hitAnn(pp.i, pp.x, pp.y, 8);
      if (hit && hit.t === 'x') {
        /* appui long sur une croix posée : la sélectionner pour la modifier */
        const g = { type: 'cpress', ...base }; g.timer = setTimeout(() => { if (gest === g && !g.moved) { S.sel = hit.id; api.redrawAll(); updateToolUI(); navigator.vibrate && navigator.vibrate(15); gest = { type: 'none' }; } }, 450);
        g.cancel = () => clearTimeout(g.timer); gest = g; return;
      }
      gest = { type: 'cdraw', ...base, cancel: clearTmp };
    }
  }
  const brushTmp = (i, pts) => `<path d="${ptsD(pts)}" fill="none" stroke="${curColor()}" stroke-width="${S.settings.brushW}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>`;
  function eraseAt(q) {
    const pp = toPage(q.x, q.y), pr = gest.prev && gest.prev.i === pp.i ? gest.prev : null; gest.prev = pp; const part = S.settings.eraseMode === 'part';
    const r = (part ? (S.settings.eraseR || 16) : 14) / (pages[pp.i].w * s); const samples = [pp];
    if (pr) { const d = Math.hypot(pp.x - pr.x, pp.y - pr.y), n = Math.min(60, Math.ceil(d / (r * 0.5))); for (let k = 1; k < n; k++) samples.push({ x: pr.x + (pp.x - pr.x) * k / n, y: pr.y + (pp.y - pr.y) * k / n }); }
    let did = false;
    for (const e of samples) {
      if (!part) { const a = hitAnn(pp.i, e.x, e.y, 14); if (a) { book.ann = book.ann.filter(x => x.id !== a.id); if (S.sel === a.id) S.sel = null; did = true; } continue; }
      for (let k = book.ann.length - 1; k >= 0; k--) {
        const a = book.ann[k]; if (a.page !== pp.i) continue;
        if (a.t === 'b') {
          const dense = []; a.pts.forEach((q, j) => { dense.push(q); const n2 = a.pts[j + 1]; if (n2) { const d = Math.hypot(n2[0] - q[0], n2[1] - q[1]), m = Math.ceil(d / (r * 0.4)); for (let u = 1; u < m; u++) dense.push([q[0] + (n2[0] - q[0]) * u / m, q[1] + (n2[1] - q[1]) * u / m]); } });
          const keep = dense.map(q => Math.hypot(q[0] - e.x, q[1] - e.y) >= r + a.w / 2); if (keep.every(Boolean)) continue;
          const runs = []; let cur = []; dense.forEach((q, j) => { if (keep[j]) cur.push(q); else { if (cur.length) runs.push(cur); cur = []; } }); if (cur.length) runs.push(cur);
          book.ann.splice(k, 1, ...runs.map(rn => ({ ...a, id: uid(), pts: rn.map(q => [esc(q[0]), esc(q[1])]) }))); did = true;
        } else if (e.x >= a.x - r && e.x <= a.x + a.w + r && e.y >= a.y - r && e.y <= a.y + a.h + r) { if (a.t === 'x' && S.sel !== a.id && false) continue; book.ann.splice(k, 1); did = true; }
      }
    }
    if (did) { api.drawPage(pp.i); gest.did = true; }
  }
  const rectOf = (p0, p1) => ({ x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y), w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y) });

  /* un doigt qui glisse depuis un espace vide fait défiler la page */
  function toPan(q) {
    const g = gest; clearTmp();
    const lockV = horiz() && s <= 1.02;
    gest = { type: 'pan', lx: q.x, ly: q.y, lt: performance.now(), vx: 0, vy: 0, moved: true, x0: g.x0, y0: g.y0, startPage: api.curPage };
    tx += q.x - g.x0;
    if (lockV) ty = 0; else ty += q.y - g.y0;
    clampT(); applyT();
  }
  function onMove(e) {
    if (!ptrs.has(e.pointerId)) return; const q = P(e); ptrs.set(e.pointerId, { x: q.x, y: q.y });
    if (!gest) return;
    if (gest.type === 'pinch') {
      pinchUntil = performance.now() + 300;
      if (ptrs.size < 2) return; const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1; const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const ns = clamp(gest.s0 * d / gest.d0, 1, MAXZ); s = ns; tx = c.x - gest.sx * ns; ty = c.y - gest.sy * ns; clampT(); applyT(); return;
    }
    const lockV = horiz() && s <= 1.02;
    const moved = lockV
      ? (Math.abs(q.x - (gest.x0 ?? q.x)) > 8 || (!gest.sid && Math.hypot(q.x - (gest.x0 ?? q.x), q.y - (gest.y0 ?? q.y)) > 14))
      : Math.hypot(q.x - (gest.x0 ?? q.x), q.y - (gest.y0 ?? q.y)) > 8;
    if (moved) { gest.moved = true; if (gest.timer) clearTimeout(gest.timer); }
    switch (gest.type) {
      case 'dyn': {
        if (gest.moved) {
          lastDynSid = null; lastDynRefSid = null;
          const now = performance.now(), dt = Math.max(1, now - gest.lt);
          const dx = q.x - gest.lx, dy = lockV ? 0 : (q.y - gest.ly);
          tx += dx;
          if (lockV) { ty = 0; gest.vy = 0; } else { ty += dy; gest.vy = 0.8 * (dy / dt) + 0.2 * gest.vy; }
          gest.vx = 0.8 * (dx / dt) + 0.2 * gest.vx;
          gest.lx = q.x; gest.ly = q.y; gest.lt = now; clampT(); applyT();
        } else { gest.lx = q.x; gest.ly = q.y; gest.lt = performance.now(); }
        break;
      }
      case 'pan': {
        const now = performance.now(), dt = Math.max(1, now - gest.lt);
        const dx = q.x - gest.lx, dy = lockV ? 0 : (q.y - gest.ly);
        tx += dx;
        if (lockV) { ty = 0; gest.vy = 0; } else { ty += dy; gest.vy = 0.8 * (dy / dt) + 0.2 * gest.vy; }
        gest.vx = 0.8 * (dx / dt) + 0.2 * gest.vx;
        gest.lx = q.x; gest.ly = q.y; gest.lt = now; clampT(); applyT(); break;
      }
      case 'cpress': if (gest.moved) { clearTimeout(gest.timer); toPan(q); } break;
      case 'desel': if (gest.moved) toPan(q); break;
      case 'hl': case 'cdraw': if (gest.moved && gest.type === 'cdraw' && book.cardGrid) { toPan(q); break; }
        if (gest.moved && gest.type === 'hl') { toPan(q); break; }
        if (gest.moved) { const p1 = toPage(q.x, q.y, gest.p0.i); const r = rectOf(gest.p0, p1); tmpDraw(gest.p0.i, gest.type === 'hl' ? `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${curColor()}" fill-opacity="0.35" stroke="${curColor()}" stroke-width="0.002"/>` : `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="${curColor()}" stroke-width="0.004" stroke-dasharray="0.01 0.01"/>`); } break;
      case 'brush': { const p1 = toPage(q.x, q.y, gest.p0.i); const l = gest.pts[gest.pts.length - 1]; if (Math.hypot(p1.x - l[0], p1.y - l[1]) > 0.0012) { gest.pts.push([esc(p1.x), esc(p1.y)]); tmpDraw(gest.p0.i, brushTmp(gest.p0.i, gest.pts)); } break; }
      case 'erase': eraseAt(q); break;
      case 'move': { const p1 = toPage(q.x, q.y, gest.a.page); gest.a.x = p1.x - gest.ox; gest.a.y = p1.y - gest.oy; api.drawPage(gest.a.page); break; }
      case 'resize': { const p1 = toPage(q.x, q.y, gest.a.page); const r = rectOf({ x: gest.opp[0], y: gest.opp[1] }, p1); if (r.w > 0.02 && r.h > 0.02) { Object.assign(gest.a, r); api.drawPage(gest.a.page); } break; }
    }
  }
  function snapHorizPage(g, q) {
    const sp = g.startPage != null ? g.startPage : api.curPage;
    const vw = vp.clientWidth || 360;
    const dxTot = q.x - g.x0;
    const fast = performance.now() - g.lt < 120;
    let dir = 0;
    if (dxTot < -vw * 0.16 || (fast && g.vx < -0.25)) dir = 1;
    else if (dxTot > vw * 0.16 || (fast && g.vx > 0.25)) dir = -1;
    if (dir !== 0) {
      let target = sp + dir;
      while (target >= 0 && target < pages.length && pages[target].hidden) target += dir;
      if (target >= 0 && target < pages.length && !pages[target].hidden) {
        api.goTo(target, true);
        return;
      }
    }
    api.goTo(pageAt(refLine()), true);
  }
  function onUp(e) {
    if (!ptrs.has(e.pointerId)) return; const q = P(e); ptrs.delete(e.pointerId); const g = gest;
    if (g && g.type === 'pinch') { pinchUntil = performance.now() + 300; if (ptrs.size < 2) gest = ptrs.size ? { type: 'none' } : null; return; }
    if (ptrs.size) return; gest = null; if (!g || g.type === 'none') return;
    switch (g.type) {
      case 'dyn': {
        if (g.timer) clearTimeout(g.timer);
        if (g.moved) {
          if (horiz() && s <= 1.02) snapHorizPage(g, q);
          else if (Math.hypot(g.vx, g.vy) > 0.15 && performance.now() - g.lt < 80) inertia(g.vx, g.vy);
          break;
        }
        if (g.longFired || performance.now() < pinchUntil) break;
        if (g.sid) {
          const entry = dynCardMap.get(g.sid);
          const defTool = (entry && entry.isChip) || !dynHasImages(dynData) ? 'hl' : 'cross';
          handleDynTap(g.sid, g.pgIdx, S.tool || defTool);
          break;
        }
        const now = performance.now();
        if (now - lastTap.t < 320 && Math.hypot(q.x - lastTap.x, q.y - lastTap.y) < 30) { zoomAt(q.x, q.y, s > 1.3 ? 1 : 2.3); lastTap.t = 0; }
        else lastTap = { t: now, x: q.x, y: q.y };
        break;
      }
      case 'cpress': clearTimeout(g.timer); break;
      case 'pan': {
        if (!g.moved) {
          if (scenesMode && g.spotNum && g.spotIdx >= 0 && performance.now() >= pinchUntil) {
            const st = ensureSceneState(book);
            const marks = Array.isArray(st.marks[String(g.spotIdx)]) ? st.marks[String(g.spotIdx)] : [];
            const already = marks.some(m => m && String(m.num) === String(g.spotNum));
            if (S.tool === 'erase' && already) {
              sceneUnmarkSuspect(book, scenesData, g.spotIdx, g.spotNum);
            } else if (!already) {
              sceneMarkSuspect(book, scenesData, g.spotIdx, g.spotNum);
            }
            break;
          }
          const now = performance.now(); if (now - lastTap.t < 320 && Math.hypot(q.x - lastTap.x, q.y - lastTap.y) < 30) { zoomAt(q.x, q.y, s > 1.3 ? 1 : 2.5); lastTap.t = 0; } else lastTap = { t: now, x: q.x, y: q.y };
        }
        else if (horiz() && s <= 1.02) snapHorizPage(g, q);
        else if (Math.hypot(g.vx, g.vy) > 0.15 && performance.now() - g.lt < 80) inertia(g.vx, g.vy);
        break;
      }
      case 'hl': {
        clearTmp();
        if (g.moved) {
          const ws = (g.words || []).filter(r => !hasHighlightAt(g.p0.i, null, r)); if (ws.length) { const before = snap(); const cl = (curClue() || {}).id || null; ws.forEach(r => { const a = { t: 'h', page: g.p0.i, ...r, id: uid(), clue: cl }; if (!cl) a.color = S.lastCol; S.cur.ann.push(a); }); pushUndo(before); if (S.cur.status === 'new') S.cur.status = 'doing'; api.drawPage(g.p0.i); changed(); }
        }
        else tapWord(g.p0); break;
      }
      case 'cdraw': {
        clearTmp();
        if (g.moved) { const p1 = toPage(q.x, q.y, g.p0.i); const r = rectOf(g.p0, p1); if (r.w > 0.02 && r.h > 0.02) newCross(g.p0.i, r); }
        else if (!book.crossSize) toast('Première croix : faites glisser du doigt pour tracer la taille d’une fiche (ou Menu ≡ > Fiches à barrer). Ensuite un simple tap suffira.', 4500);
        else cardFit(g.p0).then(r => newCross(g.p0.i, r, true)); break;
      }
      case 'brush': { clearTmp(); if (g.pts.length) addAnn({ t: 'b', page: g.p0.i, pts: g.pts, w: S.settings.brushW }); break; }
      case 'erase': if (g.did) { pushUndo(g.before); if (S.cur.status === 'new') S.cur.status = 'doing'; updateToolUI(); updateSuspectBadge(); updatePageStrip(); changed(); } break;
      case 'move': case 'resize': if (g.a) { book.crossSize = { w: g.a.w, h: g.a.h }; if (pushUndo(g.before)) changed(); } break;
      case 'desel': if (!g.moved) { S.sel = null; api.redrawAll(); updateToolUI(); } break;
    }
  }
  function gridCell(p) {
    const sz = book.crossSize, g = book.cardGrid; let cx = p.x, cy = p.y, snapped = false;
    if (g) {
      const gx = g.x + g.w / 2, gy = g.y + g.h / 2; let sx = cx, sy = cy;
      if (g.px) sx = gx + Math.round((p.x - gx) / g.px) * g.px;
      if (g.py) sy = gy + Math.round((p.y - gy) / g.py) * g.py;
      if (Math.abs(p.x - sx) <= sz.w / 2 && Math.abs(p.y - sy) <= sz.h / 2) { cx = sx; cy = sy; snapped = true; }
    }
    return { cx, cy, snapped };
  }
  const grabCache = new Map();
  async function grab(i, W) {
    const k = book.id + '|' + i + '|' + W; if (grabCache.has(k)) return grabCache.get(k);
    const pg = await S.doc.getPage(i + 1), base = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: W / base.width });
    const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); const ctx = c.getContext('2d', { willReadFrequently: true });
    await pg.render({ canvasContext: ctx, viewport: v }).promise; const d = ctx.getImageData(0, 0, c.width, c.height); c.width = c.height = 0;
    const o = { w: d.width, h: d.height, d: d.data }; grabCache.set(k, o); if (grabCache.size > 8) grabCache.delete(grabCache.keys().next().value); return o;
  }
  /* retrouve la fiche exacte sous le doigt : on compare l'aspect de la fiche modèle avec la page, autour de la case prévue par la grille */
  async function cardFit(p) {
    const sz = book.crossSize, g = book.cardGrid, R = pages[p.i].ratio; const c = gridCell(p); let cx = c.cx, cy = c.cy, how = c.snapped ? 'grille' : 'doigt';
    if (g) {
      try {
        const W = 320, A = await grab(g.page, W), B = await grab(p.i, W);
        const tw = Math.max(8, Math.round(g.w * W)), th = Math.max(8, Math.round(g.h * W)), tx = Math.round(g.x * W), ty = Math.round(g.y * W);
        const x0 = Math.round(cx * W - tw / 2), y0 = Math.round(cy * W - th / 2);
        const rx = Math.round((g.px ? Math.abs(g.px) * 0.4 : g.w * 0.4) * W), ry = Math.round((g.py ? Math.abs(g.py) * 0.4 : g.h * 0.4) * W);
        let best = 1e18, bx = x0, by = y0, sum = 0, n = 0;
        for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
          const ox = x0 + dx, oy = y0 + dy; if (ox < 0 || oy < 0 || ox + tw > B.w || oy + th > B.h) continue;
          let sad = 0, m = 0;
          for (let yy = 0; yy < th; yy += 3) { let ia = ((ty + yy) * A.w + tx) * 4, ib = ((oy + yy) * B.w + ox) * 4; for (let xx = 0; xx < tw; xx += 3, ia += 12, ib += 12) { sad += Math.abs(A.d[ia] - B.d[ib]) + Math.abs(A.d[ia + 1] - B.d[ib + 1]) + Math.abs(A.d[ia + 2] - B.d[ib + 2]); m++; } }
          sad /= m; sum += sad; n++; if (sad < best) { best = sad; bx = ox; by = oy; }
        }
        const mean = n ? sum / n : 0; const nx = (bx + tw / 2) / W, ny = (by + th / 2) / W;
        if (n > 4 && best < mean * 0.8 && Math.abs(p.x - nx) <= sz.w * 0.6 && Math.abs(p.y - ny) <= sz.h * 0.6) { cx = nx; cy = ny; how = 'fiche'; }
      } catch (e) { console.error(e); }
    }
    const ins = Math.min(sz.w, sz.h) * 0.015 + (book.crossTh || S.settings.thick) * 0.5, w = Math.max(0.02, sz.w - 2 * ins), hh = Math.max(0.02, sz.h - 2 * ins);
    S.lastFit = how;
    return { x: clamp(cx - w / 2, 0, Math.max(0, 1 - w)), y: clamp(cy - hh / 2, 0, Math.max(0, R - hh)), w, h: hh };
  }
  function newCross(i, r, keep) { addAnn({ t: 'x', page: i, ...r, th: book.crossTh || S.settings.thick, shape: S.settings.shape }); if (!keep) book.crossSize = { w: r.w, h: r.h }; }
  function hasHighlightAt(pageIdx, pt, rect) {
    for (const a of (book.ann || [])) {
      if (a.t !== 'h' || a.page !== pageIdx) continue;
      if (pt && pt.x >= a.x && pt.x <= a.x + a.w && pt.y >= a.y && pt.y <= a.y + a.h) return true;
      if (rect) {
        const ix = Math.max(0, Math.min(rect.x + rect.w, a.x + a.w) - Math.max(rect.x, a.x));
        const iy = Math.max(0, Math.min(rect.y + rect.h, a.y + a.h) - Math.max(rect.y, a.y));
        const inter = ix * iy, minA = Math.min(rect.w * rect.h, a.w * a.h);
        if (minA > 0 && inter / minA > 0.25) return true;
      }
    }
    return false;
  }
  async function tapWord(p0) {
    if (hasHighlightAt(p0.i, p0, null)) return;
    try {
      const g = await getGray(p0.i); const r = detectWord(g.data, g.w, g.h, p0.x * g.w, p0.y * g.w, S.settings.sens);
      if (r && !hasHighlightAt(p0.i, p0, r)) addAnn({ t: 'h', page: p0.i, ...r });
    } catch (e) { console.error(e); }
  }
  function inertia(vx, vy) {
    let last = performance.now();
    const step = now => {
      const dt = Math.min(40, now - last); last = now;
      if (horiz() && s <= 1.02) vy = 0;
      tx += vx * dt; ty += vy * dt;
      vx *= Math.pow(0.94, dt / 16); vy *= Math.pow(0.94, dt / 16);
      clampT(); applyT();
      if (Math.hypot(vx, vy) > 0.03) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  api.getDynAidMeta = () => ({
    isNativePaged: dynNativePaged,
    pages: pages.map((p, i) => ({ idx: i, pageNum: p.pageNum, sids: p.sids || [], hidden: !!p.hidden })),
    cardMap: dynAllMeta.length ? dynAllMeta : [...dynCardMap.entries()].map(([sid, v]) => ({ sid, pIdx: v.pIdx, idx: v.idx }))
  });
  api.repackDyn = () => { if (dynData && !dynNativePaged && horiz()) rebuildDynDom(true); };
  api.isChipsOnly = () => !!(dynData && Array.isArray(dynData.suspects) && dynData.suspects.length && isChipsList(dynData.suspects));
  api.buildSampleCard = (s, sid, hasImgsMeta, cachedLayout = null) => buildCardNode(s, sid, hasImgsMeta, cachedLayout);
  api.rebuildDynDom = (preserveAnchor = true) => rebuildDynDom(preserveAnchor);
  return api;
})();

function openSuspectDetail(sid, pgIdx) {
  const b = S.cur, dyn = S.dyn; if (!b || !dyn) return;
  const s = (dyn.suspects || []).find((x, k) => String(x.id != null ? x.id : `${x.page_num || 1}_${k + 1}`) === sid);
  if (!s) return;
  const imgUrl = dynAssetUrl(dyn, s.img);
  const layout = getDynCardLayout(b, dyn);
  const metaRows = [];
  for (const item of layout.items) {
    if (item.key === 'media' || item.key === 'badges') continue;
    if (item.key === 'nom' && !item.splitId) continue;
    const val = getCardFieldValue(s, item, sid);
    if (val) metaRows.push([item.label, val]);
  }
  if (s.page_num != null) metaRows.push(['Page', String(s.page_num) + (s.ordre_page != null ? ` · n°${s.ordre_page}` : '')]);
  const badgeList = [...(s.badges || []), ...((s.badgeGroups || []).flat())].filter(Boolean);
  const body = h('div', { class: 'sdet' });
  let m = null;
  function draw() {
    body.innerHTML = '';
    const xa = (b.ann || []).find(a => a.t === 'x' && String(a.sid) === sid);
    const ha = (b.ann || []).find(a => a.t === 'h' && String(a.sid) === sid);
    const clName = ann => {
      const ci = ann && ann.clue ? (b.clues || []).findIndex(c => c.id === ann.clue) : -1;
      return ci >= 0 ? `Indice ${ci + 1}` : 'sans indice';
    };
    const mkBadge = bg => {
      const u = dynAssetUrl(dyn, bg);
      if (u) return h('img', { class: 'dbadge', src: u, alt: '' });
      const active = /_1\.[a-z]+$/i.test(baseName(bg));
      return h('span', { class: 'att-pill' + (active ? ' ok' : '') }, active ? '✓ Accès' : '✕ Pas d’accès');
    };
    put(body,
      imgUrl ? h('img', { class: 'sdet-img', src: imgUrl, alt: s.nom || '' }) : null,
      h('div', { class: 'sdet-nom' }, s.nom || `Suspect ${sid}`),
      metaRows.length ? h('div', { class: 'sdet-meta' }, metaRows.map(([k, v]) => h('div', { class: 'line' }, h('span', { style: 'color:var(--mut);text-transform:capitalize' }, k), h('b', {}, v)))) : null,
      badgeList.length ? h('div', { class: 'sdet-badges' }, badgeList.map(mkBadge)) : null,
      (xa || ha) ? h('div', { class: 'att-list', style: 'margin:10px 0' },
        xa ? h('span', { class: 'att-pill', style: 'border-color:' + colorOf(xa) }, `✕ Barré (${clName(xa)})`) : null,
        ha ? h('span', { class: 'att-pill', style: 'border-color:' + colorOf(ha) }, `★ Surligné (${clName(ha)})`) : null) : null,
      h('div', { class: 'sdet-actions' },
        h('button', { class: 'btn' + (xa ? ' bad' : ' pri'), onclick: () => { if (xa) removeAnn(xa.id); else addAnn({ t: 'x', sid, page: pgIdx || 0 }); draw(); } }, xa ? 'Retirer le barré' : 'Barrer'),
        h('button', { class: 'btn', onclick: () => { if (ha) removeAnn(ha.id); else addAnn({ t: 'h', sid, page: pgIdx || 0 }); draw(); } }, ha ? 'Retirer surlignage' : 'Surligner'),
        h('button', { class: 'btn ok', onclick: () => {
          b.draftAttempt = { name: s.nom || '', idVal: s.code || (s.page_num != null ? String(s.page_num) : String(sid)) };
          changed(true); m && m.close(); setTimeout(openValidate, 40);
        } }, 'Tester comme coupable')));
  }
  draw();
  m = openModal(s.nom || 'Fiche suspect', body, [{ label: 'Fermer', cls: 'pri', value: 1 }]);
}

/* ---------------------------------------------------------------- détection des indices */
const fitW = (ratio, reserve) => Math.max(170, Math.min(document.body.clientWidth - 28, 620, (innerHeight - reserve) / ratio));
async function openClueSetup(opts = {}) {
  const b = S.cur, doc = S.doc, N = doc.numPages, wiz = !!opts.wizard;
  let pg = b.cluePage != null ? b.cluePage : Math.min(1, N - 1), rect = b.clueRect ? { ...b.clueRect } : null, vpt = null, items = [];
  const stageEl = h('div', { id: 'sst' }); const info = h('div', { style: 'text-align:center;font-size:13px;color:var(--mut);margin:6px 0' });
  const pnum = h('b', {}); const rectEl = h('div', { id: 'sr' }, ['tl', 'tr', 'br', 'bl'].map(k => h('i', { 'data-h': k, style: (k[0] === 't' ? 'top:0;' : 'top:100%;') + (k[1] === 'l' ? 'left:0' : 'left:100%') })));
  const nav = h('div', { style: 'display:flex;align-items:center;justify-content:center;gap:12px;margin:6px 0' },
    h('button', { class: 'btn sm', onclick: () => go(-1) }, '◀'), h('span', {}, 'Page ', pnum), h('button', { class: 'btn sm', onclick: () => go(1) }, '▶'));
  const intro = wiz ? h('div', { class: 'note', style: 'font-size:15px;margin:0 0 4px' }, h('b', {}, 'Étape 1 sur 3 – Les indices. '), 'Allez à la page qui liste les indices, puis ajustez le cadre rouge autour du texte des indices uniquement.')
    : h('p', { style: 'margin:0 0 4px;font-size:13px' }, 'Choisissez la page des indices et ajustez le cadre rouge (coins = taille, intérieur = déplacer).');
  const afterSave = wiz ? () => { if (!b.linkDone) openLinkSetup({ wizard: true }); else if (!b.suspectSetupDone) openSuspectSetup({ wizard: true }); } : null;
  const detect = { label: 'Détecter les indices', cls: 'pri', value: 1, fn: async () => { const txt = extract(); if (!txt) return false; b.cluePage = pg; b.clueRect = { ...rect }; setTimeout(() => editClues(txt, true, afterSave), 30); } };
  const left = wiz ? { label: 'Passer', value: 0, fn: async () => { if (!await confirmBox('Passer cette étape ?', 'Sans les indices, l’indice épinglé en haut ne fonctionnera pas. Vous pourrez les définir plus tard depuis le menu.', 'Passer', 'bad')) return false; setTimeout(() => { if (!b.linkDone) openLinkSetup({ wizard: true }); else if (!b.suspectSetupDone) openSuspectSetup({ wizard: true }); }, 50); } }
    : { label: b.clues.length ? 'Modifier sans détecter' : 'Annuler', value: 0, fn: () => { if (b.clues.length) setTimeout(() => editClues(b.clues.map(c => c.text), false), 30); } };
  openModal(wiz ? 'Étape 1/3 – Page des indices' : 'Page des indices', h('div', {}, intro, nav, stageEl, info), [left, detect], { full: true, noclose: wiz });
  let lt = 0;
  async function load() {
    const my = ++lt; pnum.textContent = `${pg + 1} / ${N}`; stageEl.innerHTML = ''; info.textContent = 'Chargement…';
    const p = await doc.getPage(pg + 1); if (my !== lt) return; const base = p.getViewport({ scale: 1 }); const w = fitW(base.height / base.width, 330);
    vpt = p.getViewport({ scale: Math.min(w * (devicePixelRatio || 1), 1600) / base.width });
    const c = document.createElement('canvas'); c.width = Math.round(vpt.width); c.height = Math.round(vpt.height); stageEl.style.width = w + 'px'; stageEl.append(c, rectEl);
    await p.render({ canvasContext: c.getContext('2d'), viewport: vpt }).promise; if (my !== lt) return;
    const tc = await p.getTextContent(); if (my !== lt) return; items = tc.items.filter(i => i.str && i.str.trim()).map(i => { const t = pdfjsLib.Util.transform(vpt.transform, i.transform); return { str: i.str, x: t[4], y: t[5], w: i.width * vpt.scale, fs: Math.hypot(t[2], t[3]) || 10 }; });
    if (!rect || b.cluePage !== pg) autoRect(); drawRect(); info.textContent = items.length ? `${items.length} morceaux de texte trouvés sur cette page.` : 'Aucun texte sélectionnable sur cette page.';
  }
  function autoRect() {
    const cw = vpt.width, ch = vpt.height;
    if (!items.length) { rect = { x: 0.1, y: 0.3, w: 0.8, h: 0.3 }; return; }
    const x0 = Math.min(...items.map(i => i.x)), x1 = Math.max(...items.map(i => i.x + i.w)), y0 = Math.min(...items.map(i => i.y - i.fs)), y1 = Math.max(...items.map(i => i.y + i.fs * 0.3));
    rect = { x: clamp(x0 / cw - 0.02, 0, 1), y: clamp(y0 / ch - 0.01, 0, 1), w: 0, h: 0 }; rect.w = clamp(x1 / cw + 0.02, 0, 1) - rect.x; rect.h = clamp(y1 / ch + 0.01, 0, 1) - rect.y;
  }
  function drawRect() { Object.assign(rectEl.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%' }); }
  function go(d) { pg = clamp(pg + d, 0, N - 1); rect = null; load(); }
  let drag = null;
  rectEl.addEventListener('pointerdown', e => { e.preventDefault(); rectEl.setPointerCapture(e.pointerId); const r = stageEl.getBoundingClientRect(); drag = { k: e.target.dataset.h || 'move', r, rect: { ...rect }, x: e.clientX, y: e.clientY }; });
  rectEl.addEventListener('pointermove', e => {
    if (!drag) return; const dx = (e.clientX - drag.x) / drag.r.width, dy = (e.clientY - drag.y) / drag.r.height, o = drag.rect; let { x, y, w, h: hh } = o;
    if (drag.k === 'move') { x = clamp(o.x + dx, 0, 1 - o.w); y = clamp(o.y + dy, 0, 1 - o.h); }
    else { if (drag.k[1] === 'l') { x = clamp(o.x + dx, 0, o.x + o.w - 0.03); w = o.x + o.w - x; } else w = clamp(o.w + dx, 0.03, 1 - o.x); if (drag.k[0] === 't') { y = clamp(o.y + dy, 0, o.y + o.h - 0.02); hh = o.y + o.h - y; } else hh = clamp(o.h + dy, 0.02, 1 - o.y); }
    rect = { x, y, w, h: hh }; drawRect();
  });
  const end = () => { drag = null; }; rectEl.addEventListener('pointerup', end); rectEl.addEventListener('pointercancel', end);
  function extract() {
    const cw = vpt.width, ch = vpt.height, x0 = rect.x * cw, x1 = (rect.x + rect.w) * cw, y0 = rect.y * ch, y1 = (rect.y + rect.h) * ch;
    const it = items.filter(i => { const cx = i.x + i.w / 2; return cx >= x0 && cx <= x1 && i.y >= y0 && i.y <= y1 + 2; }).sort((a, c) => a.y - c.y || a.x - c.x);
    if (!it.length) { toast('Aucun texte dans le cadre – agrandissez-le'); return null; }
    const lines = []; for (const i of it) { const L = lines[lines.length - 1]; if (L && Math.abs(i.y - L.y) < Math.max(i.fs, L.fs) * 0.5) { L.items.push(i); L.fs = Math.max(L.fs, i.fs); } else lines.push({ y: i.y, fs: i.fs, items: [i] }); }
    for (const L of lines) { L.items.sort((a, c) => a.x - c.x); let t = '', end = null; for (const i of L.items) { if (end != null && i.x - end > i.fs * 0.15 && !/\s$/.test(t) && !/^\s/.test(i.str)) t += ' '; t += i.str; end = i.x + i.w; } L.text = t.replace(/\s+/g, ' ').trim(); }
    const gaps = lines.slice(1).map((L, k) => L.y - lines[k].y); const fsSorted = lines.map(L => L.fs).sort((a, c) => a - c); const fs = fsSorted[Math.floor(fsSorted.length / 2)];
    const minGap = gaps.length ? Math.min(...gaps) : 0, maxGap = gaps.length ? Math.max(...gaps) : 0; const thr = minGap && maxGap / minGap > 1.5 ? Math.sqrt(minGap * maxGap) : 1.9 * fs;
    const out = [lines[0].text]; gaps.forEach((g, k) => { if (g > thr) out.push(lines[k + 1].text); else out[out.length - 1] += ' ' + lines[k + 1].text; });
    return out.filter(t => t.trim());
  }
  load();
}
function editClues(texts, fresh, after) {
  const b = S.cur; const old = fresh ? [] : b.clues; const prev = b.clues;
  let rows = texts.map((t, i) => {
    const p = old[i] || prev.find(q => q.text === t) || {};
    let cdpCopy = null;
    if (p.cdp && typeof p.cdp === 'object') {
      cdpCopy = {
        texte: p.cdp.texte || '',
        visuel: p.cdp.visuel || null,
        img: p.cdp.img || null,
        images: Array.isArray(p.cdp.images) ? p.cdp.images.map(im => ({ ...im })) : []
      };
    }
    return {
      id: (old[i] && old[i].id) || uid(),
      origId: p.origId, origNum: p.origNum, titre: p.titre, visuel: p.visuel, items: p.items, cdp: cdpCopy,
      text: t, color: (old[i] && old[i].color) || PALETTE[i % PALETTE.length],
      hl: old[i] && old[i].text === t ? (old[i].hl || []) : [],
      note: (old[i] && old[i].note) || '',
      done: !!(old[i] && old[i].done),
      ...(p.img ? { img: p.img, imgReplace: !!p.imgReplace, imgOn: !!p.imgOn } : {})
    };
  });
  const list = h('div', {});
  const pickFileImage = () => new Promise(res => {
    const inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async () => { const f = inp.files[0]; inp.remove(); res(f ? await readAsDataUrl(f) : null); } });
    document.body.append(inp); inp.click();
  });
  const imgRow = r => {
    const pick = async () => { const u = S.doc ? await pickImageRegion(b.cluePage != null ? b.cluePage : 0) : await pickFileImage(); if (u) { r.img = u; build(); } };
    if (!r.img) return h('div', { style: 'margin:6px 0' }, h('button', { class: 'btn sm', onclick: pick }, ic('img', 16), ' Ajouter une image à cet indice'));
    return h('div', { style: 'margin:6px 0;display:flex;flex-direction:column;gap:6px' },
      h('img', { src: r.img, alt: '', style: 'max-width:100%;max-height:90px;object-fit:contain;align-self:flex-start;border:1px solid #ccc;border-radius:6px;background:#fff' }),
      h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:13px' }, h('input', { type: 'checkbox', checked: !!r.imgReplace, onchange: e => { r.imgReplace = e.target.checked; } }), 'Quand l’image est affichée, elle remplace le texte de l’indice'),
      h('div', { class: 'ac' }, h('button', { class: 'btn sm', onclick: pick }, 'Changer l’image'), h('button', { class: 'btn sm bad', onclick: () => { delete r.img; delete r.imgReplace; delete r.imgOn; build(); } }, 'Retirer l’image')));
  };
  const cdpBox = r => {
    const cdp = r.cdp || (r.cdp = { texte: '', visuel: null, img: null, images: [] });
    const cdpImgSrc = cdp.img || (cdp.visuel && S.dyn && dynAssetUrl(S.dyn, cdp.visuel)) || '';
    const hasData = !!(String(cdp.texte || '').trim() || cdpImgSrc || (cdp.images && cdp.images.length));
    const taCdp = h('textarea', {
      placeholder: 'Texte du coup de pouce (facultatif)…',
      style: 'min-height:54px',
      oninput: e => { cdp.texte = e.target.value; }
    });
    taCdp.value = cdp.texte || '';
    const pickCdpImg = async () => {
      const u = S.doc ? await pickImageRegion(b.cluePage != null ? b.cluePage : 0) : await pickFileImage();
      if (u) {
        try { cdp.img = await shrinkDataUrlForAi(u, 960, 0.84, 180000); } catch (_) { cdp.img = u; }
        cdp.visuel = null;
        build();
      }
    };
    const det = h('details', { class: 'ed-cdp' },
      h('summary', {}, '💡 Coup de pouce ', h('span', { style: 'font-weight:400;opacity:.78;font-size:11.5px' }, hasData ? '· défini' : '· vide (facultatif)')),
      taCdp,
      cdpImgSrc ? h('div', { style: 'margin:6px 0;display:flex;flex-direction:column;gap:6px' },
        h('img', { src: cdpImgSrc, alt: '', style: 'max-width:100%;max-height:80px;object-fit:contain;align-self:flex-start;border:1px solid #45506a;border-radius:6px;background:#fff' })) : null,
      h('div', { class: 'ac', style: 'margin-top:6px' },
        h('button', { type: 'button', class: 'btn sm', onclick: pickCdpImg }, ic('img', 15), cdpImgSrc ? ' Changer l’image' : ' Image coup de pouce'),
        cdpImgSrc ? h('button', { type: 'button', class: 'btn sm bad', onclick: () => { cdp.img = null; cdp.visuel = null; build(); } }, 'Retirer l’image') : null,
        hasData ? h('button', { type: 'button', class: 'btn sm bad', onclick: () => { r.cdp = { texte: '', visuel: null, img: null, images: [] }; build(); } }, 'Vider ce coup de pouce') : null));
    if (r._cdpOpen) det.open = true;
    det.addEventListener('toggle', () => { r._cdpOpen = det.open; });
    return det;
  };
  function build() {
    list.innerHTML = '';
    rows.forEach((r, i) => {
      const ta = h('textarea', { oninput: e => { r.text = e.target.value; r.hl = []; } }); ta.value = r.text;
      put(list, h('div', { class: 'edcl' }, h('div', { class: 'hd' }, h('span', { class: 'd', style: 'background:' + r.color }), `Indice ${i + 1}`),
        ta, imgRow(r), cdpBox(r), h('div', { class: 'ac' },
          i > 0 ? h('button', { class: 'btn sm', onclick: () => { rows[i - 1].text = (rows[i - 1].text + ' ' + r.text).trim(); rows[i - 1].hl = []; rows[i - 1].note = ((rows[i - 1].note || '') + ' ' + (r.note || '')).trim(); rows.splice(i, 1); build(); } }, '⤴ Fusionner avec le précédent') : null,
          h('button', { class: 'btn sm', onclick: () => { const p = ta.selectionStart; if (!p || p >= r.text.length) return toast('Placez le curseur dans le texte à l’endroit à scinder'); const a = r.text.slice(0, p).trim(), c = r.text.slice(p).trim(); r.text = a; r.hl = []; rows.splice(i + 1, 0, { id: uid(), text: c, color: PALETTE[rows.length % PALETTE.length], hl: [] }); build(); } }, '✂ Scinder au curseur'),
          h('button', { class: 'btn sm bad', onclick: () => { rows.splice(i, 1); build(); } }, 'Supprimer'))));
    });
    list.append(h('button', { class: 'btn', style: 'width:100%;margin-top:4px', onclick: () => { rows.push({ id: uid(), text: '', color: PALETTE[rows.length % PALETTE.length], hl: [] }); build(); const t = list.querySelectorAll('textarea'); t[t.length - 1].focus(); } }, '+ Ajouter un indice'));
  }
  build();
  openModal(`Vérifier les indices`, h('div', {}, h('div', { class: 'note' }, 'Corrigez si besoin : fusionnez deux morceaux d’un même indice, scindez-les ou modifiez leur coup de pouce. Chaque indice reçoit une couleur différente.'), list),
    [{ label: 'Annuler', value: 0 }, { label: 'Enregistrer', cls: 'pri', value: 1, fn: async () => {
      const clean = rows.filter(r => r.text.trim());
      if (!clean.length) { toast('Aucun indice'); return false; }
      b.clues = clean.map(r => {
        const out = { ...r, text: r.text.trim() };
        delete out._cdpOpen;
        if (out.cdp) {
          const ct = String(out.cdp.texte || '').trim();
          const hasCdpImg = !!(out.cdp.img || out.cdp.visuel || (out.cdp.images && out.cdp.images.length));
          if (!ct && !hasCdpImg) out.cdp = null;
          else out.cdp = { ...out.cdp, texte: ct };
        }
        return out;
      });
      if (b.kind === 'dynamic' && S.dyn && Array.isArray(S.dyn.indices)) {
        b.clues.forEach((c, idx) => {
          const matchInd = S.dyn.indices.find(x => c.origId != null && x.id === c.origId) || S.dyn.indices[idx];
          if (matchInd) {
            matchInd.texte = c.text;
            matchInd.coup_de_pouce = c.cdp ? {
              texte: c.cdp.texte || '',
              visuel: c.cdp.img || c.cdp.visuel || null,
              images: c.cdp.images || []
            } : null;
          }
        });
        await dbPut('files', JSON.parse(JSON.stringify(S.dyn)), b.id);
      }
      ensureSecretClueOrder(b, S.dyn);
      if (b.status === 'new') b.status = 'doing';
      b.clueIdx = clamp(b.clueIdx, 0, b.clues.length - 1);
      if (fresh) b.clueIdx = 0;
      setClue(b.clueIdx, true); V.redrawAll(); doSave();
      toast(`${b.clues.length} indices enregistrés ✓`);
      if (after) setTimeout(after, 60);
    } }], { full: true });
}


/* ---------------------------------------------------------------- fiches à barrer (carrés avec visages) */
async function askCards() {
  const b = S.cur; if (!b || b.cardAsked || b.crossSize) return;
  const r = await ask('Fiches à barrer ?', h('div', {}, h('p', { style: 'margin:0 0 8px' }, 'Cette enquête a-t-elle des pages de fiches (carrés avec visage, nom, infos…) que vous voulez barrer d’un seul tap ?'), h('p', { style: 'margin:0;font-size:13px;color:var(--mut)' }, 'Il suffit de montrer une fiche à l’app : ensuite, un tap dans une fiche la barre en entier. Réglable plus tard dans Menu ≡ > « Fiches à barrer ».')),
    [{ label: 'Non', value: 'no' }, { label: 'Plus tard', value: 'later' }, { label: 'Oui, régler', cls: 'pri', value: 'yes' }]);
  if (r === 'yes') { await openCardSetup(); return; }
  if (r === 'no' || r === 'later') { b.cardAsked = true; doSave(true); }
}
async function openCardSetup() {
  const b = S.cur, N = S.doc.numPages; if (!b) return; let page = clamp(V.curPage || 0, 0, N - 1);
  const step = async (n, rect, extra) => pickImageRegion(page, { raw: true, rect, title: `Fiches à barrer – ${n}/3`, ...extra });
  const r1 = await step(1, { x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, { intro: 'Placez le cadre rouge sur UNE fiche entière : du haut du visage jusqu’à la dernière ligne d’infos, sans dépasser. Coins = taille, intérieur = déplacer.', info: 'Allez à une page de fiches, puis encadrez une fiche.', ok: 'Suivant', cancel: 'Annuler' });
  if (!r1) return; page = r1.pg;
  const R = r1.ratio, a = r1.rect, c0 = { x: a.x, y: a.y * R, w: a.w, h: a.h * R };
  const r2 = await step(2, { x: Math.min(a.x + a.w * 1.04, 1 - a.w), y: a.y, w: a.w, h: a.h }, { intro: 'Placez maintenant le cadre sur la fiche juste À DROITE de la première (même ligne). Cela permet à l’app de retrouver chaque fiche.', info: 'Si votre page n’a qu’une colonne, touchez « Passer ».', ok: 'Suivant', cancel: 'Passer' });
  let px = null, py = null; if (r2 && r2.pg === page) px = r2.rect.x - a.x;
  const r3 = await step(3, { x: a.x, y: Math.min(a.y + a.h * 1.04, 1 - a.h), w: a.w, h: a.h }, { intro: 'Dernière étape : le cadre sur la fiche juste EN DESSOUS de la première (même colonne).', info: 'Si votre page n’a qu’une ligne, touchez « Passer ».', ok: 'Terminer', cancel: 'Passer' });
  if (r3 && r3.pg === page) py = (r3.rect.y - a.y) * R;
  b.crossSize = { w: c0.w, h: c0.h }; b.cardGrid = { x: c0.x, y: c0.y, w: c0.w, h: c0.h, px: px && Math.abs(px) > c0.w * 0.5 ? px : null, py: py && Math.abs(py) > c0.h * 0.5 ? py : null, page };
  b.cardAsked = true; await doSave(true);
  if (S.tool !== 'cross') { S.tool = 'cross'; updateToolUI(); }
  toast('Taille enregistrée ✓ Choisissez l’outil « Barrer » : un tap dans une fiche la barre.', 4500);
}

/* ---------------------------------------------------------------- lien officiel (QR code ou texte) */
async function openLinkSetup(opts = {}) {
  const b = S.cur, doc = S.doc, wiz = !!opts.wizard;
  const clean = u => { u = (u || '').trim().replace(/[.,;:)\]]+$/, ''); if (/^www\./i.test(u) || /^(?!https?:)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/i.test(u)) u = 'https://' + u; return u; };
  const url = h('input', { type: 'text', inputmode: 'url', autocapitalize: 'off', autocorrect: 'off', placeholder: 'lecoupablenestpaslea.fr/… ou https://…', value: b.linkDone ? (b.officialUrl || '') : (b.officialUrl || ''), style: 'font-size:16px' });
  if (!doc) {
    openModal('Lien officiel', h('div', {},
      h('p', { style: 'margin:0 0 10px;font-size:13px;color:var(--mut)' }, 'Indiquez le lien du site officiel pour vérifier le coupable :'),
      url),
      [{ label: 'Annuler', value: 0 }, { label: 'Enregistrer', cls: 'pri', value: 1, fn: async () => { const u = clean(url.value); if (!/^https?:\/\/\S+\.\S+/.test(u)) { toast('Collez un lien valide (ex. lecoupablenestpaslea.fr/…)'); return false; } b.officialUrl = u; b.linkDone = true; await doSave(); toast('Lien enregistré ✓'); } }]);
    setTimeout(() => url.focus(), 80);
    return;
  }
  const N = doc.numPages; let pg = Math.min(1, N - 1), token = 0;
  const info = h('div', { style: 'font-size:14px;color:var(--mut);margin:8px 0;min-height:1.4em;text-align:center' });
  const cands = h('div', {}); const box = h('div', { style: 'text-align:center;margin:8px 0' }); const pnum = h('b');
  const isSite = u => /lecoupablenestpaslea/i.test(u);
  const found = new Map(); /* url -> { qr:boolean, pages:Set, how:Set } */
  const add = (u, how, i) => { u = clean(u); if (!/^https?:\/\/\S+\.\S+/i.test(u)) return; const e = found.get(u) || { qr: false, pages: new Set(), how: new Set() }; if (how === 'QR code') e.qr = true; e.pages.add(i); e.how.add(how); found.set(u, e); };
  async function scanPage(i) {
    const p = await doc.getPage(i + 1);
    try { (await p.getAnnotations()).forEach(x => x.url && add(x.url, 'lien cliquable', i)); } catch (e) { }
    try { const tc = await p.getTextContent(); const RX = /(https?:\/\/|www\.|(?<![\w.@-])lecoupablenestpaslea\.[a-z]{2,})[^\s"<>]*/gi; const T = tc.items.map(x => x.str); let m = T.join(' ').match(RX) || []; const m2 = T.join('').match(RX) || []; m2.forEach(u => { if (!m.some(v => u.startsWith(v.replace(/\s/g, '')))) m.push(u); }); m.forEach(u => add(u, 'texte', i)); } catch (e) { }
    try {
      if (typeof jsQR === 'function') {
        const base = p.getViewport({ scale: 1 }); const c = await renderThumb(doc, i + 1, Math.round(Math.min(2200, base.width * 3)));
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); const q = jsQR(d.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
        if (q && q.data) add(q.data, 'QR code', i);
      }
    } catch (e) { console.error(e); }
  }
  function renderCands() {
    cands.innerHTML = ''; const list = [...found.entries()].sort((a, c) => (isSite(c[0]) - isSite(a[0])) || (c[1].qr - a[1].qr) || (a[1].pages.size - c[1].pages.size));
    if (!list.length) return;
    cands.append(h('div', { style: 'font-size:13px;color:var(--mut);margin:4px 0' }, 'Liens trouvés dans le PDF – touchez celui de la solution :'));
    list.forEach(([u, e]) => { const pgs = [...e.pages].sort((a, c) => a - c); cands.append(h('button', { class: 'clrow' + (url.value === u ? ' cur' : ''), style: 'width:100%;text-align:left', onclick: () => { url.value = u; pg = pgs[0]; load(); renderCands(); } },
      h('div', { class: 'tx', style: 'font-size:13px;word-break:break-all' }, u, h('div', { style: 'font-size:12px;color:var(--mut)' }, [...e.how].join(' + ') + ' · page' + (pgs.length > 1 ? 's ' : ' ') + pgs.slice(0, 4).map(x => x + 1).join(', ') + (pgs.length > 4 ? '…' : ''))))); });
  }
  async function load() {
    pnum.textContent = `${pg + 1} / ${N}`; box.innerHTML = '';
    const p = await doc.getPage(pg + 1); const base = p.getViewport({ scale: 1 }); const w = fitW(base.height / base.width, 560);
    const v = p.getViewport({ scale: Math.min(w * (devicePixelRatio || 1), 1200) / base.width }); const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); c.style.width = w + 'px'; c.style.border = '1px solid #ccc';
    box.innerHTML = ''; box.append(c); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
  }
  async function scanAll() {
    const my = ++token;
    for (let i = 0; i < Math.min(N, 20); i++) { if (my !== token) return; info.textContent = `Recherche des liens… page ${i + 1}/${Math.min(N, 20)}`; await scanPage(i); if (my !== token) return; renderCands(); }
    const site = [...found.entries()].filter(([u]) => isSite(u)); const siteQr = site.filter(([, e]) => e.qr);
    const pick = siteQr.length === 1 ? siteQr[0] : (site.length === 1 ? site[0] : null);
    if (!url.value && pick) { url.value = pick[0]; pg = [...pick[1].pages][0]; load(); renderCands(); info.textContent = `Lien du site officiel reconnu (page ${pg + 1}). Vérifiez-le puis validez.`; return; }
    const qrs = [...found.entries()].filter(([, e]) => e.qr && e.pages.size === 1);
    if (!url.value && qrs.length === 1) { url.value = qrs[0][0]; pg = [...qrs[0][1].pages][0]; load(); renderCands(); info.textContent = `QR code trouvé page ${pg + 1}. Vérifiez-le puis validez.`; }
    else if (!found.size) info.textContent = 'Aucun lien trouvé automatiquement. Allez à la page du QR code, touchez « Chercher », ou collez le lien ci-dessous.';
    else info.textContent = url.value ? 'Vérifiez le lien puis validez.' : 'Plusieurs liens trouvés : choisissez celui de la solution (souvent le QR code).';
  }
  const go = d => { pg = clamp(pg + d, 0, N - 1); load(); };
  const intro = wiz ? h('div', { class: 'note', style: 'font-size:15px;margin:0' }, h('b', {}, 'Étape 2 sur 3 – Lien de la solution. '), 'Le QR code (ou le lien écrit) qui permet de vérifier le coupable. Plusieurs liens existent dans le PDF : choisissez le bon dans la liste.')
    : h('p', { style: 'margin:0;font-size:13px' }, 'Choisissez le lien qui permet de vérifier le coupable.');
  const body = h('div', {}, intro,
    h('div', { style: 'display:flex;align-items:center;justify-content:center;gap:12px;margin:10px 0 0' }, h('button', { class: 'btn sm', onclick: () => go(-1) }, '◀'), h('span', {}, 'Page ', pnum), h('button', { class: 'btn sm', onclick: () => go(1) }, '▶'),
      h('button', { class: 'btn sm', onclick: async () => { info.textContent = 'Recherche sur cette page…'; const n0 = found.size; await scanPage(pg); renderCands(); info.textContent = found.size > n0 ? 'Lien(s) ajouté(s) à la liste.' : 'Rien de nouveau sur cette page.'; } }, 'Chercher')),
    box, info, cands, h('div', { style: 'margin-top:8px;font-size:13px;color:var(--mut)' }, 'Lien retenu :'), url);
  const nextStep = () => { if (wiz) setTimeout(() => !b.suspectSetupDone ? openSuspectSetup({ wizard: true }) : askCards(), 250); };
  const ok = { label: 'Valider le lien', cls: 'pri', value: 1, fn: async () => { const u = clean(url.value); if (!/^https?:\/\/\S+\.\S+/.test(u)) { toast('Collez un lien valide (ex. lecoupablenestpaslea.fr/…)'); return false; } b.officialUrl = u; b.linkDone = true; await doSave(); toast('Lien enregistré ✓'); nextStep(); } };
  const left = wiz ? { label: 'Passer', value: 0, fn: async () => { if (!await confirmBox('Passer cette étape ?', 'Vous ne pourrez pas ouvrir le site officiel pour valider le suspect tant que le lien n’est pas défini (menu ≡ → Lien officiel).', 'Passer', 'bad')) return false; b.linkDone = true; doSave(true); nextStep(); } } : { label: 'Annuler', value: 0 };
  openModal(wiz ? 'Étape 2/3 – Lien officiel' : 'Lien officiel', body, [left, ok], { full: true, noclose: wiz, onclose: () => token++ });
  load(); scanAll();
}

/* ---------------------------------------------------------------- suspects & infos de validation */
function openSuspectSetup(opts = {}) {
  const b = S.cur, wiz = !!opts.wizard, sc = suspectSchemaOf(b);
  let fields = [...sc.fields];
  if (!fields.length) fields = ['Prénom'];
  const totIn = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '999', placeholder: 'Ex. 20 (optionnel)', value: b.suspectTotal ? String(b.suspectTotal) : '' });
  const fieldsBox = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  function drawFields() {
    fieldsBox.innerHTML = '';
    fields.forEach((val, idx) => {
      const inp = h('input', { type: 'text', placeholder: `Information ${idx + 1} (ex. Prénom, Code, Atelier…)`, value: val, oninput: e => { fields[idx] = e.target.value; } });
      const row = h('div', { style: 'display:flex;gap:6px;align-items:center' },
        inp,
        fields.length > 1 ? h('button', { type: 'button', class: 'btn sm bad', onclick: () => { fields.splice(idx, 1); drawFields(); } }, '✕') : null);
      fieldsBox.append(row);
    });
    fieldsBox.append(h('button', { type: 'button', class: 'btn sm', style: 'align-self:flex-start', onclick: () => { fields.push(''); drawFields(); } }, '+ Ajouter une info'));
  }
  drawFields();
  const intro = wiz ? h('div', { class: 'note', style: 'font-size:14.5px;margin:0 0 12px' }, h('b', {}, 'Étape 3 sur 3 – Suspects & validation. '), 'Ces infos servent à suivre votre avancement (% barré) et à préparer les champs à copier sur le site officiel.')
    : h('p', { style: 'margin:0 0 12px;font-size:13px;color:var(--mut)' }, 'Configurez le suivi des suspects et les informations demandées par le site officiel.');
  const body = h('div', {}, intro,
    h('div', { class: 'sec' },
      h('h3', {}, 'Nombre total de suspects'),
      h('div', { class: 'hint' }, 'Indiqué sur l’enquête : chaque croix posée fait avancer le pourcentage.'),
      totIn),
    h('div', { class: 'sec' },
      h('h3', {}, 'Infos demandées pour valider le coupable'),
      fieldsBox));
  const finish = () => { if (wiz) { if (b.kind !== 'dynamic') setTimeout(askCards, 250); } else if (opts.onDone) setTimeout(opts.onDone, 50); };
  const ok = { label: 'Enregistrer', cls: 'pri', value: 1, fn: async () => {
    const n = parseInt(totIn.value, 10);
    b.suspectTotal = n > 0 ? n : null;
    const cleanF = fields.map(x => String(x || '').trim()).filter(Boolean);
    const fin = cleanF.length ? cleanF : ['Prénom'];
    b.suspectSchema = { fields: fin, label1: fin[0], label2: fin[1] || '' };
    b.suspectSetupDone = true;
    updateSuspectBadge(); await doSave(); toast('Réglages suspects enregistrés ✓'); finish();
  } };
  const left = wiz ? { label: 'Passer', value: 0, fn: () => { b.suspectSetupDone = true; doSave(true); finish(); } } : { label: 'Annuler', value: 0, fn: () => { if (opts.onDone) setTimeout(opts.onDone, 50); } };
  openModal(wiz ? 'Étape 3/3 – Suspects' : 'Suspects & validation', body, [left, ok], { full: wiz, noclose: wiz });
}

/* ---------------------------------------------------------------- paramètres */
function openSettings() {
  let sm; const st = S.settings; const body = h('div', {});
  const toggle = (label, sub, val, fn) => h('div', { class: 'line' }, h('div', {}, label, sub ? h('small', {}, sub) : null), h('label', { class: 'sw2' }, h('input', { type: 'checkbox', checked: !!val, onchange: e => fn(e.target.checked) }), h('i')));
  const shapeBtn = (k, label, svg) => h('button', { class: st.shape === k ? 'on' : '', onclick: () => { if (k === 'custom' && !st.custom) { drawShape(() => { st.shape = 'custom'; saveSettings(); V.redrawAll(); render(); }); return; } st.shape = k; saveSettings(); V.redrawAll(); render(); } }, h('span', { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${svg}</svg>` }), label);
  function customSvg() { return st.custom && st.custom.length ? st.custom.map(s => '<path d="' + s.map((p, k) => (k ? 'L' : 'M') + (3 + p[0] * 18).toFixed(1) + ' ' + (3 + p[1] * 18).toFixed(1)).join('') + '"/>').join('') : '<path d="M5 17c3-8 5 4 8-4s4-2 6-6"/>'; }
  function pickThemeImage(maxDim, onUrl) {
    const inp = h('input', {
      type: 'file', accept: 'image/*', style: 'display:none',
      onchange: async () => {
        const f = inp.files[0]; inp.remove(); if (!f) return;
        try {
          const raw = await readAsDataUrl(f);
          const shrunk = await shrinkDataUrlForAi(raw, maxDim, 0.8, 125000);
          onUrl(shrunk || raw);
        } catch (e) { console.error(e); toast('Image illisible'); }
      }
    });
    document.body.append(inp); inp.click();
  }
  async function avgImgDark(url) {
    try {
      const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = url; });
      const cv = document.createElement('canvas'); cv.width = 24; cv.height = 24;
      const ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      return (sum / (d.length / 4)) < 0.45;
    } catch (_) { return false; }
  }
  function render() {
    body.innerHTML = '';
    if (!st.welcome) st.welcome = { ...DEF.welcome };
    if (!st.themeStage) st.themeStage = { ...DEF.themeStage };
    if (!st.themePage) st.themePage = { ...DEF.themePage };
    const ts = st.themeStage, tp = st.themePage;
    const swBg = (obj, dfltBg) => obj.mode === 'image' && obj.img ? `background-image:url("${obj.img.replace(/"/g, '\\"')}")` : (obj.mode === 'color' && obj.color ? `background:${obj.color}` : `background:${dfltBg}`);
    const inpStyle = 'width:100%;min-height:42px;border-radius:10px;border:1px solid #3d4559;background:#1c1f29;color:#eef0f6;padding:0 12px;font:inherit;margin-top:6px';
    const prev = h('div', { class: 'note', id: 'wprev' });
    const prevTxt = () => 'Aperçu : ' + (S.firstRun ? 'Bienvenue ' : 'Bon retour ') + welcomeName() + (S.firstRun ? ' 🔎' : ' 🕵️') + ((st.welcome.sub || '').trim() ? ' — ' + st.welcome.sub.trim() : '');
    prev.textContent = prevTxt(); const updPrev = () => { prev.textContent = prevTxt(); renderHome(); };
    put(body,
      h('div', { class: 'sec' }, h('h3', {}, 'Message d’accueil'),
        h('div', { style: 'padding:4px 0' }, h('div', {}, 'Comment vous appeler', h('small', { style: 'display:block' }, 'Apparaît après « Bienvenue » (première fois) puis « Bon retour »')), h('input', { type: 'text', value: st.welcome.name, maxlength: 30, placeholder: DEF.welcome.name, style: inpStyle, oninput: e => { st.welcome.name = e.target.value; saveSettings(); updPrev(); } })),
        h('div', { style: 'padding:8px 0 4px' }, h('div', {}, 'Phrase sous le titre', h('small', { style: 'display:block' }, 'Laissez vide pour ne rien afficher')), h('input', { type: 'text', value: st.welcome.sub, maxlength: 90, style: inpStyle, oninput: e => { st.welcome.sub = e.target.value; saveSettings(); updPrev(); } })),
        prev,
        h('div', { class: 'line' }, h('div', {}, 'Remettre le message par défaut'), h('button', { class: 'btn sm', onclick: () => { st.welcome = { ...DEF.welcome }; saveSettings(); render(); renderHome(); } }, 'Réinitialiser'))),
      h('div', { class: 'sec' }, h('h3', {}, 'Sauvegarde & synchro Google Drive'),
        (() => {
          const cst = cloudState();
          const cActive = !!(cst.busy || cst.activeTransfer || cst.status === 'syncing');
          const cMeta = [];
          if (cst.lastExportAt) cMeta.push('Envoi : ' + fmtCloudDate(cst.lastExportAt));
          if (cst.lastImportAt) cMeta.push('Réception : ' + fmtCloudDate(cst.lastImportAt));
          return h('div', { class: 'cloud-box' },
            h('div', { class: 'cb-row' },
              h('div', {},
                h('div', { class: 'cb-email' }, cst.signedIn ? (cst.email || cst.name) : 'Non connecté'),
                h('div', { class: 'cb-st', id: 'set-cloud-st' }, cst.signedIn
                  ? (cst.status === 'offline' ? 'Hors-ligne — synchronisation en attente du réseau.'
                    : (cst.needsDriveAuth ? 'Autorisation Google Drive requise (une seule fois).'
                      : (cActive ? (cst.label || 'Transfert en cours…')
                        : (cst.autoSyncPaused ? 'Synchronisation automatique suspendue — mode manuel uniquement.'
                          : (cMeta.length ? cMeta.join(' · ') : 'Google Drive connecté · métadonnées Firestore temps réel')))))
                  : 'Connectez votre compte Google pour synchroniser vos enquêtes sans reconnexion à chaque ouverture.'),
                h('div', { id: 'set-cloud-prog' }, cst.signedIn ? renderGlobalSyncProgress(cst) : null),
                cst.signedIn && cst.status === 'error' && cst.lastError ? h('div', { class: 'cb-st', style: 'margin-top:4px;color:#ffb3b6;word-break:break-word' }, cst.lastError) : null)),
            !cst.signedIn ? h('div', { style: 'margin-top:10px' },
              googleDriveBtn('Se connecter avec Google', async () => { if (window.FB_SYNC && await window.FB_SYNC.signIn()) render(); })) : null,
            cst.signedIn && cst.needsDriveAuth ? h('div', { style: 'margin-top:10px' },
              googleDriveBtn(cst.hasToken ? 'Reconnecter Drive' : 'Connecter Drive', async () => { await doDriveConnect(); render(); })) : null,
            cst.signedIn ? h('div', { class: 'line', style: 'padding:8px 0 4px;margin-top:6px;border-top:1px solid rgba(255,255,255,.08);border-bottom:0' },
              h('div', { style: 'font-size:12.5px' }, 'Synchronisation automatique', h('small', { style: 'display:block' }, cst.autoSyncPaused ? 'Suspendue : aucun envoi ni récupération sans clic manuel' : 'Activée : envoie et récupère automatiquement en arrière-plan')),
              h('label', { class: 'sw2' },
                h('input', { type: 'checkbox', checked: !cst.autoSyncPaused, onchange: e => { window.FB_SYNC && window.FB_SYNC.setAutoSyncPaused(!e.target.checked); render(); } }),
                h('i'))) : null,
            cst.signedIn ? h('div', { class: 'line', style: 'padding:8px 0 4px;border-bottom:0' },
              h('div', { style: 'font-size:12.5px' }, 'Conserver les images originales', h('small', { style: 'display:block' }, 'Sans compression (par défaut : max 1600 px, WebP/JPEG q=0,8)')),
              h('label', { class: 'sw2' },
                h('input', { type: 'checkbox', checked: !!st.keepOriginalImages, onchange: e => { st.keepOriginalImages = e.target.checked; saveSettings(); } }),
                h('i'))) : null,
            cst.signedIn ? h('div', { class: 'cb-acts' },
              cActive ? h('button', { class: 'btn sm bad', onclick: () => { window.FB_SYNC && window.FB_SYNC.cancelAll(); setTimeout(render, 50); } }, 'Interrompre') : null,
              h('button', { class: 'btn sm pri', disabled: cActive || !!cst.needsDriveAuth, onclick: () => { const p = doCloudImport(); setTimeout(render, 60); p.finally(render); } }, 'Récupérer du cloud'),
              h('button', { class: 'btn sm', disabled: cActive || !!cst.needsDriveAuth, onclick: () => { const p = doCloudExport(); setTimeout(render, 60); p.finally(render); } }, 'Envoyer vers le cloud'),
              h('button', { class: 'btn sm', onclick: () => openCloudSyncModal() }, 'Détails & cache'),
              !cst.needsDriveAuth ? h('button', { class: 'btn sm', disabled: cActive, onclick: async () => { await doDriveDisconnect(); render(); } }, 'Déconnecter Drive') : null,
              h('button', { class: 'btn sm bad', disabled: cActive, onclick: async () => { if (await doCloudSignOut()) { render(); renderHome(); } } }, 'Se déconnecter')) : null,
            cst.signedIn ? renderCloudReport(cst.lastReport) : null);
        })(),
        toggle('Enregistrement automatique', 'Après chaque modification, dans la mémoire de l’appareil', st.autosave, v => { st.autosave = v; saveSettings(); if (!v) toast('Attention : pensez à enregistrer à la main (icône en bas à gauche)', 3500); else if (S.cur) changed(); render(); }),
        !st.autosave ? h('div', { class: 'warn' }, 'Enregistrement automatique désactivé : vous devez toucher l’icône d’enregistrement du lecteur pour sauvegarder votre progression.') : null,
        h('div', { class: 'line' }, h('div', {}, 'Enregistrer maintenant'), h('button', { class: 'btn sm', onclick: () => S.cur ? manualSave() : toast('Ouvrez une enquête') }, 'Enregistrer')),
        h('div', { class: 'line' }, h('div', {}, 'Copie de secours', h('small', {}, 'Fichier .json (indices, surlignages, croix, notes, avancement – sans les PDF). 2 sauvegardes en alternance.')), h('div', { style: 'display:flex;gap:6px' }, h('button', { class: 'btn sm', onclick: () => exportData().then(render) }, 'Exporter'), h('button', { class: 'btn sm', onclick: () => $('#importfile').click() }, 'Importer'))),
        h('div', { class: 'line' }, h('div', {}, 'Rappel de sauvegarde'), h('select', { onchange: e => { st.backupDays = parseInt(e.target.value); saveSettings(); } }, [[0, 'Jamais'], [3, 'Tous les 3 jours'], [7, 'Tous les 7 jours'], [14, 'Tous les 14 jours']].map(([v, l]) => h('option', { value: v, selected: st.backupDays === v }, l)))),
        h('div', { class: 'line' }, h('div', {}, 'Méthode d’export', h('small', {}, 'Téléchargement : un seul tap, fichier dans « Téléchargements ». Partage : choisir Drive, etc.')), h('select', { onchange: e => { st.exportMode = e.target.value; saveSettings(); } }, [['download', 'Téléchargement direct'], ['share', 'Partager…']].map(([v, l]) => h('option', { value: v, selected: st.exportMode === v }, l)))),
        hasDirPicker() ? h('div', { class: 'line' }, h('div', {}, 'Dossier d’export', h('small', { id: 'dirn' }, '…')), h('button', { class: 'btn sm', onclick: async () => { if (await pickExportDir()) render(); } }, 'Choisir')) : null,
        h('div', { id: 'snaps' }),
        h('div', { class: 'line' }, h('div', {}, 'Boîte de sécurité', h('small', {}, 'Copies automatiques gardées dans l’app : chaque jour et avant chaque mise à jour'))),
        h('div', { id: 'boxl' }),
        toggle('Rappel d’export avant une mise à jour annoncée', '10 minutes avant l’heure annoncée', st.remind !== false, v => { st.remind = v; saveSettings(); }),
        toggle('Afficher les enquêtes en attente de leur PDF', 'Tuiles grises à la fin de l’accueil (venant d’une sauvegarde importée)', st.showPend !== false, v => { st.showPend = v; saveSettings(); renderHome(); }),
        (st.hidePend || []).length ? h('div', { class: 'line' }, h('div', {}, (st.hidePend || []).length + ' tuile(s) masquée(s)'), h('button', { class: 'btn sm', onclick: () => { st.hidePend = []; saveSettings(); renderHome(); render(); } }, 'Réafficher')) : null,
        h('div', { class: 'line' }, h('div', {}, 'Mise à jour', h('small', {}, 'Version installée : v' + APP_VER + '. Vos données ne sont jamais touchées.')), h('div', { style: 'display:flex;gap:6px' }, h('button', { class: 'btn sm', onclick: () => { sm && sm.close(); setTimeout(checkUpdateNow, 60); } }, 'Rechercher'), h('button', { class: 'btn sm', onclick: () => { sm && sm.close(); setTimeout(repairApp, 60); } }, 'Réparer'))),
        h('div', { class: 'line' }, h('div', {}, 'Assistant de restauration', h('small', {}, 'Retrouver ses enquêtes : choisir les PDF puis le fichier de sauvegarde')), h('button', { class: 'btn sm', onclick: () => { sm && sm.close(); setTimeout(startRestoreWizard, 60); } }, 'Lancer')),
        h('div', { class: 'line', id: 'persist' }, h('div', {}, 'Stockage protégé', h('small', { id: 'pst' }, '…')), h('button', { class: 'btn sm', onclick: askPersist }, 'Demander')),
        h('div', { class: 'note' }, 'Les données sont stockées dans le navigateur de cet appareil. Installez l’app sur l’écran d’accueil et faites une copie de secours de temps en temps.')),
      h('div', { class: 'sec' }, h('h3', {}, 'Forme du barrement'),
        h('div', { class: 'shapes' }, shapeBtn('cross', 'Croix', '<path d="M5 5l14 14M19 5L5 19"/>'), shapeBtn('square', 'Cadre', '<rect x="4" y="4" width="16" height="16" rx="2"/>'), shapeBtn('custom', 'Ma forme', customSvg())),
        h('div', { class: 'line' }, h('div', {}, 'Dessiner ma forme', h('small', {}, 'Tracez au doigt le barrement de votre choix')), h('div', { style: 'display:flex;gap:6px' }, h('button', { class: 'btn sm', onclick: () => drawShape(() => { st.shape = 'custom'; saveSettings(); V.redrawAll(); render(); }) }, 'Dessiner'), h('button', { class: 'btn sm', onclick: () => { st.custom = null; if (st.shape === 'custom') st.shape = 'cross'; saveSettings(); V.redrawAll(); render(); } }, 'Réinit.')))),
      h('div', { class: 'sec' }, h('h3', {}, 'Défilement des pages'), h('div', { class: 'shapes' }, [['v', 'Vertical'], ['h', 'Horizontal']].map(([k, l]) => h('button', { class: st.scroll === k ? 'on' : '', onclick: () => { st.scroll = k; saveSettings(); if (S.cur) { if (V.setScrollMode) V.setScrollMode(k); else { const p = V.curPage; V.layout(); V.goTo(p); } } render(); } }, l)))),
      h('div', { class: 'sec' }, h('h3', {}, 'Apparence des enquêtes'),
        h('div', { style: 'padding:6px 0 10px;border-bottom:1px solid var(--line)' },
          h('div', { style: 'display:flex;align-items:center;gap:10px' },
            h('div', { class: 'theme-sw', style: swBg(tp, 'linear-gradient(168deg,#f4e6c7,#dfc48e)') }),
            h('div', { style: 'flex:1;min-width:0' }, h('div', {}, 'Page (liste de prénoms)'), h('small', {}, tp.mode === 'image' ? 'Image personnalisée' : (tp.mode === 'color' ? `Couleur ${tp.color}` : 'Parchemin par défaut')))),
          h('div', { class: 'theme-acts' },
            h('label', { class: 'btn sm', style: 'cursor:pointer;display:inline-flex;align-items:center;gap:6px' },
              'Couleur',
              h('input', { type: 'color', value: tp.color || '#ead5a9', style: 'width:20px;height:20px;border:0;background:none;padding:0;cursor:pointer', oninput: e => { tp.mode = 'color'; tp.color = e.target.value; applyCustomThemes(); saveSettings(); }, onchange: () => render() })),
            h('button', { class: 'btn sm', onclick: () => pickThemeImage(720, async url => { tp.mode = 'image'; tp.img = url; tp.lightText = await avgImgDark(url); applyCustomThemes(); saveSettings(); render(); }) }, ic('img', 15), ' Importer une image'),
            tp.mode !== 'default' ? h('button', { class: 'btn sm', onclick: () => { st.themePage = { ...DEF.themePage }; applyCustomThemes(); saveSettings(); render(); } }, 'Par défaut') : null),
          tp.mode === 'image' ? toggle('Texte clair sur la page', 'Utile si l’image choisie est sombre', !!tp.lightText, v => { tp.lightText = v; applyCustomThemes(); saveSettings(); }) : null),
        h('div', { style: 'padding:10px 0 4px' },
          h('div', { style: 'display:flex;align-items:center;gap:10px' },
            h('div', { class: 'theme-sw', style: swBg(ts, 'repeating-linear-gradient(180deg,#3b2718 0,#3b2718 14px,#322013 14px,#322013 16px)') }),
            h('div', { style: 'flex:1;min-width:0' }, h('div', {}, 'Fond (remplace le bois)'), h('small', {}, ts.mode === 'image' ? 'Texture personnalisée' : (ts.mode === 'color' ? `Couleur ${ts.color}` : 'Bois par défaut')))),
          h('div', { class: 'theme-acts' },
            h('label', { class: 'btn sm', style: 'cursor:pointer;display:inline-flex;align-items:center;gap:6px' },
              'Couleur',
              h('input', { type: 'color', value: ts.color || '#3b2718', style: 'width:20px;height:20px;border:0;background:none;padding:0;cursor:pointer', oninput: e => { ts.mode = 'color'; ts.color = e.target.value; applyCustomThemes(); saveSettings(); }, onchange: () => render() })),
            h('button', { class: 'btn sm', onclick: () => pickThemeImage(900, url => { ts.mode = 'image'; ts.img = url; applyCustomThemes(); saveSettings(); render(); }) }, ic('img', 15), ' Importer une image'),
            ts.mode !== 'default' ? h('button', { class: 'btn sm', onclick: () => { st.themeStage = { ...DEF.themeStage }; applyCustomThemes(); saveSettings(); render(); } }, 'Bois par défaut') : null))),
      h('div', { class: 'sec' }, h('h3', {}, 'Extension Chrome (Scanner)'),
        h('div', { class: 'line' },
          h('div', {}, 'Scanner leclubdesenqueteurs.com',
            h('small', {}, !hasScannerExt() ? 'Non détectée dans ce navigateur' : isScannerOutdated() ? `Version installée : v${scannerExtVer() || '?'} — mise à jour v${EXT_VER} disponible` : `Installée et à jour (v${EXT_VER}) ✓`)),
          h('button', { class: 'btn sm' + (isScannerOutdated() ? ' pri' : ''), onclick: () => openInstallScannerModal() }, isScannerOutdated() ? `Mettre à jour v${EXT_VER}` : 'Télécharger (.zip)'))),
      h('div', { class: 'sec' }, h('h3', {}, 'Résolution automatique'),
        h('div', { class: 'line' },
          h('div', {}, 'Modèle d’analyse', h('small', {}, 'Passe par votre Cloudflare Worker sécurisé (Flash-Lite recommandé pour le quota gratuit).')),
          h('select', { onchange: e => { st.solverModel = e.target.value; saveSettings(); } },
            SOLVER_MODEL_OPTIONS.map(([val, lbl]) => h('option', { value: val, selected: (st.solverModel || 'auto') === val }, lbl))))),
      h('div', { class: 'sec' }, h('h3', {}, 'Surlignage'),
        h('div', { class: 'line' }, h('div', {}, 'Opacité'), h('input', { type: 'range', min: 0.2, max: 0.9, step: 0.05, value: st.hlOp, onchange: e => { st.hlOp = parseFloat(e.target.value); saveSettings(); V.redrawAll(); } })),
        h('div', { class: 'line' }, h('div', {}, 'Séparation des mots', h('small', {}, 'Plus haut = regroupe davantage (prénoms composés)')), h('input', { type: 'range', min: 0.5, max: 2.5, step: 0.1, value: st.sens, onchange: e => { st.sens = parseFloat(e.target.value); saveSettings(); } }))),
      h('div', { class: 'sec' }, h('h3', {}, 'Interface du lecteur'),
        h('div', { class: 'line' }, h('div', {}, 'Personnaliser l’interface', h('small', {}, 'Déplacez les blocs directement sur l’enquête, retirez des outils')), h('button', { class: 'btn sm', onclick: () => { sm && sm.close(); setTimeout(startUiEdit, 60); } }, 'Ouvrir'))),
      h('div', { class: 'sec' }, h('h3', {}, 'Aide'), h('div', { class: 'line' }, h('div', {}, 'Nouveautés', h('small', {}, 'Version ' + APP_VER)), h('button', { class: 'btn sm', onclick: () => maybeShowNews(true) }, 'Voir')), h('div', { class: 'line' }, h('div', {}, 'Tutoriel', h('small', {}, S.cur ? 'Visite guidée du lecteur' : 'Visite guidée de l’accueil')), h('button', { class: 'btn sm', onclick: () => { sm && sm.close(); setTimeout(() => startTuto(S.cur ? 'reader' : 'home'), 200); } }, 'Revoir'))),
      h('div', { class: 'sec' }, h('button', { class: 'btn bad', style: 'width:100%', onclick: async () => { if (await confirmBox('Réinitialiser les paramètres ?', 'Tous les paramètres reviennent à leurs valeurs par défaut. Vos enquêtes ne sont pas touchées.', 'Réinitialiser', 'bad')) { S.settings = structuredClone(DEF); applyHide(); saveSettings(); V.redrawAll(); render(); } } }, 'Tout réinitialiser aux valeurs par défaut')),
      h('p', { style: 'font-size:12px;color:var(--mut);text-align:center' }, 'Vos enquêtes sont stockées localement sur cet appareil et ne sont synchronisées que vers votre propre Google Drive si vous activez la synchro.'));
    updPersist(); updSnaps(); updDir(); fillBox();
  }
  async function updDir() { const e = $('#dirn'); if (!e) return; try { const dh = await dbGet('kv', 'dirHandle'); e.textContent = dh ? dh.name + ' (les fichiers n°1 et n°2 y sont remplacés)' : 'Non choisi'; } catch (_) { e.textContent = 'Non choisi'; } }
  async function updSnaps() {
    const box = $('#snaps'); if (!box) return; box.innerHTML = '';
    for (const n of [1, 2]) { const sn = await dbGet('kv', 'snap' + n); if (!sn) continue; const when = new Date(sn.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      box.append(h('div', { class: 'line' }, h('div', {}, 'Copie interne n°' + n, h('small', {}, when)), h('button', { class: 'btn sm', onclick: async () => { try { await applyBackup(JSON.parse(sn.json)); } catch (e) { toast('Copie illisible'); } } }, 'Restaurer'))); }
  }
  async function updPersist() { const e = $('#pst'); if (!e) return; try { const p = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; e.textContent = p ? 'Oui : le navigateur ne devrait pas effacer vos données' : 'Non accordé : faites des copies de secours'; } catch (_) { e.textContent = 'Indisponible'; } }
  async function askPersist() { try { const ok = await navigator.storage.persist(); toast(ok ? 'Stockage protégé ✓' : 'Refusé par le navigateur (essayez après installation sur l’écran d’accueil)', 3500); } catch (_) { toast('Indisponible'); } updPersist(); }
  let unsubCloud = null;
  let lastSetActive = !!(cloudState().busy || cloudState().activeTransfer || cloudState().status === 'syncing');
  if (window.FB_SYNC) {
    unsubCloud = window.FB_SYNC.subscribe(cst => {
      const box = $('#set-cloud-prog');
      const stEl = $('#set-cloud-st');
      const isAct = !!(cst.busy || cst.activeTransfer || cst.status === 'syncing');
      if (box) {
        box.innerHTML = '';
        const node = cst.signedIn ? renderGlobalSyncProgress(cst) : null;
        if (node) box.append(node);
      }
      if (stEl && cst.signedIn && isAct) stEl.textContent = cst.label || 'Transfert en cours…';
      if (isAct !== lastSetActive) {
        lastSetActive = isAct;
        render();
      }
    });
  }
  render(); sm = openModal('Paramètres', body, [{ label: 'Fermer', cls: 'pri', value: 1 }], { full: true, onclose: () => { unsubCloud && unsubCloud(); } });
}
function drawShape(done) {
  const c = h('canvas', { id: 'pad', width: 520, height: 520 }); const ctx = c.getContext('2d'); let strokes = [], cur = null;
  const redraw = () => { ctx.clearRect(0, 0, 520, 520); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, 518, 518); ctx.strokeStyle = '#e6194b'; ctx.lineWidth = 12; ctx.lineCap = ctx.lineJoin = 'round'; for (const s of strokes) { ctx.beginPath(); s.forEach((p, k) => k ? ctx.lineTo(p[0] * 520, p[1] * 520) : ctx.moveTo(p[0] * 520, p[1] * 520)); if (s.length === 1) ctx.lineTo(s[0][0] * 520 + 0.1, s[0][1] * 520); ctx.stroke(); } };
  const pt = e => { const r = c.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); cur = [pt(e)]; strokes.push(cur); redraw(); }; c.onpointermove = e => { if (cur) { cur.push(pt(e)); redraw(); } }; c.onpointerup = () => cur = null;
  redraw();
  openModal('Dessinez votre barrement', h('div', {}, h('p', { style: 'margin-top:0' }, 'Le dessin sera étiré pour couvrir chaque fiche barrée.'), c), [
    { label: 'Effacer', fn: () => { strokes = []; redraw(); return false; } }, { label: 'Annuler', value: 0 },
    { label: 'Enregistrer', cls: 'pri', value: 1, fn: () => { if (!strokes.length) { toast('Dessinez quelque chose'); return false; } S.settings.custom = strokes.map(s => s.filter((p, k) => k % 2 === 0 || k === s.length - 1).map(p => [+p[0].toFixed(3), +p[1].toFixed(3)])); saveSettings(); done(); } }]);
}

/* ---------------------------------------------------------------- export / import */
function bookState(b) { const { id, title, status, culprit, culpritId, officialUrl, notes, pinNote, disabled, linkDone, clues, _clueOrder, clueIdx, cluePage, clueRect, ann, crossSize, crossTh, pos, attempts, cardGrid, cardAsked, suspectTotal, suspectSchema, suspectSetupDone, draftAttempt, hideHl, orderMatters, keepPages, cardLayout } = b; return { id, title, status, culprit, culpritId, officialUrl, notes, pinNote, disabled, linkDone, clues, _clueOrder: _clueOrder || null, clueIdx, cluePage, clueRect, ann, crossSize, crossTh, pos, attempts, cardGrid, cardAsked, suspectTotal, suspectSchema, suspectSetupDone, draftAttempt, hideHl: !!hideHl, orderMatters: typeof orderMatters === 'boolean' ? orderMatters : null, keepPages: typeof keepPages === 'boolean' ? keepPages : null, cardLayout: cardLayout || null }; }
const hasDirPicker = () => 'showDirectoryPicker' in window;
async function getDirHandle(ask) {
  if (!hasDirPicker()) return null;
  try { const dh = await dbGet('kv', 'dirHandle'); if (!dh) return null; let p = await dh.queryPermission({ mode: 'readwrite' }); if (p !== 'granted' && ask) p = await dh.requestPermission({ mode: 'readwrite' }); return p === 'granted' ? dh : null; } catch (e) { return null; }
}
async function pickExportDir() {
  try { const dh = await window.showDirectoryPicker({ mode: 'readwrite' }); await dbPut('kv', dh, 'dirHandle'); toast('Dossier d’export choisi : ' + dh.name); return true; } catch (e) { return false; }
}
async function exportData() {
  if (S.cur) await doSave(true);
  const meta = (await dbGet('kv', 'backupMeta')) || {}; const slot = meta.slot === 1 ? 2 : 1;
  const data = { format: 'enquetes-backup', v: 1, at: new Date().toISOString(), settings: S.settings, books: S.books.map(bookState) };
  const json = JSON.stringify(data), blob = new Blob([json], { type: 'application/json' });
  const day = new Date().toISOString().slice(0, 10); let ok = false, where = '';
  try { const dh = await getDirHandle(true); if (dh) { const fh = await dh.getFileHandle(`enquetes-sauvegarde-${slot}.json`, { create: true }); const w = await fh.createWritable(); await w.write(blob); await w.close(); ok = true; where = 'dans le dossier « ' + dh.name + ' » (remplace l’ancien fichier n°' + slot + ')'; } } catch (e) { console.error(e); }
  if (!ok) {
    const name = `enquetes-sauvegarde-${slot}-${day}.json`; const f = new File([blob], name, { type: 'application/json' });
    if (S.settings.exportMode === 'share' && navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: name }); ok = true; where = 'via le partage'; } catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    if (!ok) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); ok = true; where = 'dans « Téléchargements » : ' + name; }
  }
  if (ok) {
    meta.last = Date.now(); meta.slot = slot; S.bk = meta; try { await dbPut('kv', meta, 'backupMeta'); await dbPut('kv', { at: meta.last, json }, 'snap' + slot); } catch (e) { console.error(e); }
    toast('Sauvegarde n°' + slot + ' enregistrée ' + where, 4500);
  }
  return ok;
}
function backupPrompt(reason) {
  const txt = reason === 'end' ? 'Bravo, enquête terminée ! C’est un bon moment pour sauvegarder votre progression.' : 'Pensez à sauvegarder vos enquêtes (indices, surlignages, croix, notes). Un fichier de secours, rangé sur votre téléphone ou dans votre Drive, évite de tout perdre.';
  return openModal('Sauvegarde', h('div', {}, h('p', { style: 'margin:0' }, txt), h('p', { style: 'color:var(--mut);font-size:13px' }, 'Deux sauvegardes sont conservées en alternance : la 3ᵉ remplace la 1ʳᵉ, et ainsi de suite.')),
    [{ label: 'Plus tard', value: 0, fn: async () => { const m = (await dbGet('kv', 'backupMeta')) || {}; m.snooze = Date.now() - (S.settings.backupDays || 7) * 864e5 + 864e5; await dbPut('kv', m, 'backupMeta'); } },
     { label: 'Sauvegarder maintenant', cls: 'pri', value: 1, fn: async () => { const ok = await exportData(); if (!ok) return false; } }]).promise;
}
async function checkBackupReminder() {
  const d = S.settings.backupDays; if (!d || !S.books.length || document.querySelector('.modal')) return;
  const m = (await dbGet('kv', 'backupMeta')) || {}; if (!m.since) { m.since = Date.now(); await dbPut('kv', m, 'backupMeta'); }
  if (Date.now() - Math.max(m.last || 0, m.since, m.snooze || 0) < d * 864e5) return;
  backupPrompt('launch');
}
async function applyBackup(d, ask = true) {
  if (!d || d.format !== 'enquetes-backup' || !Array.isArray(d.books)) throw 0;
  if (ask && !await confirmBox('Importer la sauvegarde ?', `${d.books.length} enquête(s). Pour celles déjà présentes, la progression actuelle sera remplacée. Les autres seront appliquées quand vous rechargerez le même PDF.`, 'Importer')) return false;
  for (const st of d.books) {
    const b = S.books.find(x => x.id === st.id);
    if (b) { Object.assign(b, st); b.updatedAt = b.updatedMs = Date.now(); normNotes(b); await dbPut('books', JSON.parse(JSON.stringify(b))); window.FB_SYNC && window.FB_SYNC.pushBookDebounced(b); } else await dbPut('pending', st, st.id);
  }
  if (d.settings) { S.settings = Object.assign(structuredClone(DEF), d.settings); applyHide(); saveSettings(); }
  toast('Sauvegarde importée ✓'); if (S.cur) { const id = S.cur.id; S.cur = S.books.find(x => x.id === id); setClue(S.cur.clueIdx, true); V.redrawAll(); } await refreshPend(); renderHome();
  const miss = d.books.filter(st => !S.books.find(b => b.id === st.id)); if (miss.length) setTimeout(() => offerMissing(miss), 150); return true;
}
async function importData(file) { let d; try { d = JSON.parse(await file.text()); } catch (e) { toast('Ce fichier n’est pas une sauvegarde (« ' + (file.name || '?') + ' » illisible)'); return false; } try { return (await applyBackup(d, !S.wiz)) !== false; } catch (e) { console.error(e); toast('Ce fichier JSON n’est pas une sauvegarde de l’app Enquêtes'); return false; } }



/* ---------------------------------------------------------------- personnalisation de l'interface */
const UI_BLOCKS = { clue: ['Indice', 'Le bandeau avec le texte de l’indice'], vp: ['Pages', 'La zone où on lit et on annote'], tools: ['Outils', 'Surligner, couleur, barrer, gomme…'], nav: ['Navigation', 'Flèches de page, enregistrer, menu'] };

/* ---------------------------------------------------------------- personnaliser l'interface en direct */
const EDIT_MAP = [['hl', '[data-k=hl]'], ['col', '#colbtn'], ['cross', '[data-k=cross]'], ['brush', '[data-k=brush]'], ['erase', '[data-k=erase]'], ['undo', '[data-k=undo]'], ['save', '#sv'], ['page', '#pnav'], ['notes', '#nbtn'], ['pgoff', '#pgbtn']];
const EDIT_BLK = { clue: '#cluebar', vp: '#vp', tools: '#bar .row.a', nav: '#bar .row.b' };
function markEdit() { EDIT_MAP.forEach(([k, sel]) => { const e = document.querySelector('#reader ' + sel); if (e) e.classList.toggle('ui-off', !!S.settings.hide[k]); }); }
function editCapture(e) {
  if (!S.uiEdit || e.target.closest('.ugrip,#uiedit')) return;
  if (!e.target.closest('#cluebar,#bar,#opts')) return;
  e.preventDefault(); e.stopPropagation();
  if (e.type !== 'click') return;
  const hit = EDIT_MAP.find(([k, sel]) => e.target.closest(sel)); if (!hit) return;
  S.settings.hide[hit[0]] = !S.settings.hide[hit[0]]; markEdit(); saveSettings();
}
function startUiEdit() {
  if (S.uiEdit || !S.cur) return; const r = $('#reader'); if (!r || r.classList.contains('hidden')) return;
  if (S.tool) { S.tool = null; S.optsOpen = false; S.sel = null; V.redrawAll(); updateToolUI(); }
  S.uiEdit = true; r.classList.add('ui-edit'); applyHide();
  const labels = { clue: 'Indice', vp: 'Pages', tools: 'Outils', nav: 'Navigation' }; const grips = [];
  const save = () => saveSettings();
  Object.entries(EDIT_BLK).forEach(([k, sel]) => {
    const el = r.querySelector(sel); if (!el) return; if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; el.dataset.ps = '1'; }
    const g = h('div', { class: 'ugrip' }, '⠿ ' + labels[k]); let drag = false;
    g.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); drag = true; el.classList.add('dragging'); try { g.setPointerCapture(e.pointerId); } catch (_) { } });
    g.addEventListener('pointermove', e => {
      if (!drag) return; const u = normUI(), els = u.order.map(x => r.querySelector(EDIT_BLK[x])), i = u.order.indexOf(k), y = e.clientY; let j = -1;
      if (i > 0) { const q = els[i - 1].getBoundingClientRect(); if (y < q.top + q.height / 2) j = i - 1; }
      if (j < 0 && i < 3) { const q = els[i + 1].getBoundingClientRect(); if (y > q.top + q.height / 2) j = i + 1; }
      if (j >= 0) { [u.order[i], u.order[j]] = [u.order[j], u.order[i]]; applyUI(); navigator.vibrate && navigator.vibrate(8); }
    });
    const end = () => { if (!drag) return; drag = false; el.classList.remove('dragging'); save(); };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    el.append(g); grips.push([el, g]);
  });
  const u = normUI(); const upd = () => { pn.querySelector('#ue-l').textContent = u.ctlLeft ? 'Flèches : à gauche' : 'Flèches : à droite'; pn.querySelector('#ue-n').textContent = u.sideRight ? 'Notes : à droite' : 'Notes : à gauche'; pn.querySelector('#ue-c').classList.toggle('on', !!u.compact); };
  const btn = (id, label, fn) => h('button', { id, class: 'btn sm', onclick: () => { fn(); applyUI(); upd(); save(); } }, label);
  const pn = h('div', { id: 'uiedit' },
    h('div', { class: 'uh' }, 'Glissez ⠿ pour déplacer un bloc. Touchez un outil pour l’activer ou le retirer (grisé = retiré).'),
    h('div', { class: 'ur' }, btn('ue-l', '', () => { u.ctlLeft = !u.ctlLeft; }), btn('ue-n', '', () => { u.sideRight = !u.sideRight; })),
    h('div', { class: 'ur' }, btn('ue-m', 'Texte −', () => { u.scale = clamp(Math.round((u.scale - 0.1) * 10) / 10, 0.8, 1.6); }), btn('ue-p', 'Texte +', () => { u.scale = clamp(Math.round((u.scale + 0.1) * 10) / 10, 0.8, 1.6); }), btn('ue-c', 'Compact', () => { u.compact = !u.compact; })),
    h('div', { class: 'ur' }, h('button', { class: 'btn sm', onclick: async () => { if (!await confirmBox('Tout remettre ?', 'Ordre, tailles et outils retrouvent leur état d’origine.', 'Remettre')) return; S.settings.ui = structuredClone(DEF.ui); S.settings.hide = { ...DEF.hide }; Object.assign(u, normUI()); applyHide(); upd(); save(); } }, 'Tout remettre'),
      h('button', { class: 'btn sm', onclick: () => openUiPanel() }, 'Plus de réglages'), h('button', { class: 'btn sm pri', onclick: () => endUiEdit() }, 'Terminer')));
  r.append(pn); upd();
  ['pointerdown', 'pointerup', 'click', 'contextmenu'].forEach(t => r.addEventListener(t, editCapture, true));
  S.uiEditCleanup = () => { grips.forEach(([el, g]) => { g.remove(); el.classList.remove('dragging'); if (el.dataset.ps) { el.style.position = ''; delete el.dataset.ps; } }); pn.remove(); ['pointerdown', 'pointerup', 'click', 'contextmenu'].forEach(t => r.removeEventListener(t, editCapture, true)); r.classList.remove('ui-edit'); document.querySelectorAll('.ui-off').forEach(e => e.classList.remove('ui-off')); };
}
function endUiEdit() {
  if (!S.uiEdit) return; S.uiEdit = false; S.uiEditCleanup && S.uiEditCleanup(); S.uiEditCleanup = null;
  applyHide(); saveSettings(); toast('Interface enregistrée ✓', 1800);
}

function openUiPanel() {
  const st = S.settings; const body = h('div', {});
  const save = full => { full ? applyHide() : applyUI(); saveSettings(); };
  const seg = (cur, opts, fn) => h('div', { class: 'shapes' }, opts.map(([v, l]) => h('button', { class: cur === v ? 'on' : '', onclick: () => { fn(v); save(); draw(); } }, l)));
  const tog = (label, sub, val, fn, full) => h('div', { class: 'line' }, h('div', {}, label, sub ? h('small', {}, sub) : null), h('label', { class: 'sw2' }, h('input', { type: 'checkbox', checked: !!val, onchange: e => { fn(e.target.checked); save(full); } }), h('i')));
  const draw = () => {
    body.innerHTML = ''; const u = normUI();
    const move = (i, d) => { const j = i + d; if (j < 0 || j > 3) return; [u.order[i], u.order[j]] = [u.order[j], u.order[i]]; save(); draw(); };
    const pct = h('b', {}, Math.round(u.scale * 100) + ' %');
    body.append(
      h('h4', { class: 'nsec' }, 'Ordre des blocs, de haut en bas'),
      h('div', { class: 'hint' }, 'Touchez ▲ ▼ pour déplacer un bloc. Les changements sont enregistrés tout de suite : fermez cette fenêtre pour voir le résultat.'),
      ...u.order.map((k, i) => h('div', { class: 'line' }, h('div', {}, (i + 1) + '. ' + UI_BLOCKS[k][0], h('small', {}, UI_BLOCKS[k][1])),
        h('div', { style: 'display:flex;gap:6px' },
          h('button', { class: 'btn sm', 'aria-label': 'Monter', disabled: i === 0, onclick: () => move(i, -1) }, ic('up', 16)),
          h('button', { class: 'btn sm', 'aria-label': 'Descendre', disabled: i === 3, onclick: () => move(i, 1) }, ic('down', 16))))),
      h('h4', { class: 'nsec' }, 'Indice'),
      h('div', { class: 'line' }, h('div', {}, 'Taille du texte', h('small', {}, 'Tout l’indice et sa note')), pct),
      h('input', { type: 'range', min: 0.8, max: 1.6, step: 0.1, value: u.scale, style: 'width:100%', oninput: e => { u.scale = parseFloat(e.target.value); pct.textContent = Math.round(u.scale * 100) + ' %'; applyUI(); }, onchange: () => save() }),
      h('div', { class: 'line' }, h('div', {}, 'Hauteur maximale du bandeau', h('small', {}, 'Au-delà, le texte défile'))),
      seg(u.cmh, [[70, 'Compacte'], [112, 'Normale'], [170, 'Grande'], [240, 'Très grande']], v => { u.cmh = v; }),
      h('div', { class: 'line' }, h('div', {}, 'Liste et flèches d’indice')),
      seg(u.ctlLeft ? 'l' : 'r', [['l', 'À gauche'], ['r', 'À droite']], v => { u.ctlLeft = v === 'l'; }),
      h('div', { class: 'line' }, h('div', {}, 'Colonne notes / pages masquées')),
      seg(u.sideRight ? 'r' : 'l', [['l', 'À gauche'], ['r', 'À droite']], v => { u.sideRight = v === 'r'; }),
      h('h4', { class: 'nsec' }, 'Outils et fonctionnalités'),
      h('div', { class: 'hint' }, 'Désactivez ce que vous n’utilisez pas : l’interface se réorganise et gagne de la place. Rien n’est supprimé, vous pouvez tout réactiver.'),
      ...HIDE_ITEMS.map(([k, l, sub]) => tog(l, sub, !st.hide[k], v => { st.hide[k] = !v; }, true)),
      h('div', { class: 'line' }, h('div', {}, 'Tout réactiver'), h('button', { class: 'btn sm', onclick: () => { st.hide = { ...DEF.hide }; save(true); draw(); } }, 'Réactiver')),
      h('h4', { class: 'nsec' }, 'Affichage'),
      (S.cur && S.cur.kind === 'dynamic' && hasDynLineBreaks(S.dyn))
        ? h('div', { class: 'line' }, h('div', {}, 'Colonnes des cartes (mode dynamique)', h('small', {}, 'Désactivé : retours à la ligne imposés par l’enquête')), h('b', {}, 'Auto'))
        : [h('div', { class: 'line' }, h('div', {}, st.scroll === 'h' ? 'Colonnes des cartes (horizontal)' : 'Colonnes des cartes (mode dynamique)', h('small', {}, 'Nombre de fiches côte à côte')), h('b', {}, (st.scroll === 'h' ? u.dynColsHz : u.dynCols) ? String(st.scroll === 'h' ? u.dynColsHz : u.dynCols) : 'Auto')),
           seg(st.scroll === 'h' ? u.dynColsHz : u.dynCols, [[0, 'Auto'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], v => { if (st.scroll === 'h') u.dynColsHz = v; else u.dynCols = v; })],
      tog('Affichage compact', 'Boutons sans texte, bandeau plus serré', u.compact, v => { u.compact = v; }));
  };
  draw();
  const m = openModal('Personnaliser l’interface', body, [{ label: 'Tout remettre', value: 0, fn: () => { st.ui = structuredClone(DEF.ui); save(); draw(); return false; } }, { label: 'Fermer', cls: 'pri', value: 1 }], { full: true });
}

/* ---------------------------------------------------------------- boîte de sécurité (copies automatiques) */
const boxDB = () => new Promise((res, rej) => { const r = indexedDB.open('mon-repere-box', 1); r.onupgradeneeded = () => r.result.createObjectStore('snaps', { keyPath: 'at' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const boxTx = (mode, fn) => boxDB().then(d => new Promise((res, rej) => { const t = d.transaction('snaps', mode), rq = fn(t.objectStore('snaps')); t.oncomplete = () => { d.close(); res(rq && rq.result); }; t.onerror = t.onabort = () => { d.close(); rej(t.error); }; }));
const boxList = async () => ((await boxTx('readonly', st => st.getAll())) || []).sort((x, y) => y.at - x.at);
async function boxSnapshot(reason) {
  const books = await dbAll('books'), pend = await dbAll('pending'); if (!books.length && !pend.length) return null;
  const data = { format: 'enquetes-backup', v: 1, at: new Date().toISOString(), settings: S.settings, books: [...books.map(bookState), ...pend] };
  const snap = { at: Date.now(), reason, ver: APP_VER, n: books.length, json: JSON.stringify(data) };
  await boxTx('readwrite', st => st.put(snap));
  const all = await boxList(); for (const s of all.slice(6)) await boxTx('readwrite', st => st.delete(s.at));
  return snap;
}
async function boxAuto() {
  try {
    const lv = await dbGet('kv', 'lastVer');
    if (lv !== APP_VER) { if (S.books.length) await boxSnapshot(lv ? `avant la mise à jour v${lv} → v${APP_VER}` : `avant la mise à jour v${APP_VER}`); await dbPut('kv', APP_VER, 'lastVer'); }
    else if (S.books.length) { const l = await boxList(); if (!l[0] || Date.now() - l[0].at > 864e5) await boxSnapshot('copie automatique'); }
  } catch (e) { console.error(e); }
}
async function fillBox() {
  const el = $('#boxl'); if (!el) return; let list = []; try { list = await boxList(); } catch (e) { }
  el.innerHTML = ''; if (!list.length) { el.append(h('div', { class: 'note' }, 'Aucune copie automatique pour le moment.')); return; }
  list.forEach(s => el.append(h('div', { class: 'line' }, h('div', {}, new Date(s.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), h('small', {}, `${s.reason} · ${s.n} enquête${s.n > 1 ? 's' : ''}`)),
    h('button', { class: 'btn sm', onclick: async () => { try { await applyBackup(JSON.parse(s.json)); } catch (e) { console.error(e); toast('Copie illisible'); } } }, 'Restaurer'))));
}

/* ---------------------------------------------------------------- rappels, annonces et mises à jour */
let lastChk = 0;
async function homeChecks(force) {
  if (!force && Date.now() - lastChk < 3 * 3600e3) return;
  if (S.cur || document.querySelector('.modal')) return;
  lastChk = Date.now(); try { S.reg && S.reg.update().catch(() => { }); } catch (e) { }
  await annTick(true); await checkBackupReminder();
}
async function fetchAnn() { try { const r = await fetch('annonce.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return j && j.version ? j : null; } catch (e) { return null; } }
async function annTick(refetch) {
  if (refetch || !S.annAt || Date.now() - S.annAt > 5 * 60e3) { const had = JSON.stringify(S.ann || null); S.ann = await fetchAnn(); S.annAt = Date.now(); if (!S.cur && had !== JSON.stringify(S.ann || null) && !document.querySelector('.modal')) renderHome(); }
  const a = S.ann; if (!a || !(+a.version > +APP_VER) || document.querySelector('.modal')) return;
  const at = new Date(a.date).getTime(); if (!at || isNaN(at)) return;
  const mins = (at - Date.now()) / 60000, before = +a.avant || 30, rem = +a.rappel || 10, key = a.version + '|' + a.date, inWin = mins > -10;
  const shown = (await dbGet('kv', 'annShown')) || {}; const mark = async k => { shown[key + k] = Date.now(); await dbPut('kv', shown, 'annShown'); };
  const hhmm = new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const ask = (title, text) => openModal(title, h('div', {}, h('p', { style: 'margin:0 0 8px' }, text), a.message ? h('p', { class: 'hint' }, a.message) : null), [{ label: 'Plus tard', value: 0 }, { label: 'Sauvegarder maintenant', cls: 'pri', value: 1, fn: () => exportData() }]);
  if (S.settings.remind !== false && inWin && mins <= rem && !shown[key + 'b']) { await mark('b'); await mark('a'); ask('Sauvegarde avant la mise à jour', `La mise à jour est prévue à ${hhmm}${mins > 1 ? ' (dans ' + Math.round(mins) + ' min)' : ''}. Faites un export de sécurité maintenant : c’est rapide.`); return; }
  if (inWin && mins <= before && !shown[key + 'a']) { await mark('a'); ask('Mise à jour bientôt', `Une mise à jour est prévue à ${hhmm}. Pensez à faire une sauvegarde avant, par sécurité.`); }
}
function registerSW() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => { S.reg = reg; }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || S.applyingUpdate) return; S.updateReady = true; if (!S.cur) renderHome(); else toast('Nouvelle version prête : touchez « Redémarrer » sur l’accueil', 5000); });
}

async function swVersion() {
  try { const r = await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' }); const m = (await r.text()).match(/(?:mon-repere|enquetes)-v(\d+)/); return m ? +m[1] : null; } catch (e) { return null; }
}
async function checkUpdateNow() {
  if (!navigator.onLine) { toast('Pas de connexion internet', 2500); return; }
  toast('Recherche en cours…', 4000);
  const v = await swVersion();
  if (v == null) { toast('Impossible de joindre le serveur', 3000); return; }
  if (v <= +APP_VER) { toast('Vous avez la dernière version (v' + APP_VER + ') ✓', 3000); return; }
  if (S.reg) { try { await S.reg.update(); } catch (e) { } }
  const ok = await confirmBox('Nouvelle version disponible', 'La version ' + v + ' est disponible (vous avez la ' + APP_VER + '). Une copie de sécurité est faite avant. Installer maintenant ?', 'Installer');
  if (ok) applyUpdate();
}
async function repairApp() {
  const ok = await confirmBox('Réparer l’app ?', 'L’app va se recharger depuis internet (utile si quelque chose semble bloqué ou pas à jour). Vos enquêtes, notes, surlignages et sauvegardes ne sont PAS touchés. Une copie de sécurité est faite avant.', 'Réparer');
  if (!ok) return;
  try { await boxSnapshot('avant réparation'); } catch (e) { console.error(e); }
  if (S.cur) await doSave(true);
  S.applyingUpdate = true;
  try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch (e) { }
  try { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.unregister())); } catch (e) { }
  location.reload();
}
async function applyUpdate() {
  try { await boxSnapshot('avant la mise à jour'); } catch (e) { console.error(e); }
  if (S.cur) await doSave(true);
  S.applyingUpdate = true; location.reload();
}
function homeBanners() {
  const out = [];
  if (isScannerOutdated()) {
    const instV = scannerExtVer();
    out.push(h('div', { class: 'hbanner warn' },
      h('div', {},
        h('b', {}, `🧩 Mise à jour de l’extension Scanner (v${EXT_VER})`),
        h('small', {}, (instV ? `Votre dossier utilise v${instV}. ` : 'Une ancienne version est active. ') + 'Téléchargez le nouveau .zip pour remplacer le dossier local.')),
      h('button', { class: 'btn sm pri', onclick: openInstallScannerModal }, 'Télécharger .zip')));
  }
  if (S.updateReady) out.push(h('div', { class: 'hbanner ok' }, h('div', {}, h('b', {}, '✅ Nouvelle version prête'), h('small', {}, 'Une copie de sécurité est faite avant de redémarrer.')), h('button', { class: 'btn sm pri', onclick: applyUpdate }, 'Redémarrer')));
  const a = S.ann; if (a && +a.version > +APP_VER) {
    const at = new Date(a.date), ok = !isNaN(at.getTime()), fut = ok && at.getTime() > Date.now();
    const when = ok ? at.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
    out.push(h('div', { class: 'hbanner' }, h('div', {}, h('b', {}, fut ? '🛠️ Mise à jour prévue' : '🛠️ Mise à jour disponible'), h('small', {}, (fut ? when : 'Fermez complètement puis rouvrez l’app pour l’installer') + (a.message ? ' · ' + a.message : ''))), h('button', { class: 'btn sm', onclick: () => exportData().then(() => renderHome()) }, 'Sauvegarder')));
  }
  const d = S.settings.backupDays;
  if (d && S.books.length && S.bk) { const ref = Math.max(S.bk.last || 0, S.bk.since || 0), days = ref ? Math.floor((Date.now() - ref) / 864e5) : 0;
    if (ref && days >= d) out.push(h('div', { class: 'hbanner warn' }, h('div', {}, h('b', {}, '💾 Pensez à sauvegarder'), h('small', {}, S.bk.last ? `Dernière sauvegarde : il y a ${days} jour${days > 1 ? 's' : ''}` : `Aucune sauvegarde depuis ${days} jours`)), h('button', { class: 'btn sm pri', onclick: () => exportData().then(() => renderHome()) }, 'Sauvegarder'))); }
  return out;
}

/* ---------------------------------------------------------------- enquêtes en attente de leur PDF + assistant de restauration */
async function refreshPend() { try { S.pend = await dbAll('pending'); } catch (e) { S.pend = []; } }
function pendTiles() {
  const st = S.settings; if (st.showPend === false) return [];
  return (S.pend || []).filter(p => !(st.hidePend || []).includes(p.id) && !S.books.find(b => b.id === p.id)).map(p => h('div', { class: 'tile pend', onclick: () => pendAsk(p) },
    h('div', { class: 'pn' }, h('span', { class: 'pe' }, '📄'), h('b', {}, p.title || 'Enquête'), h('small', {}, 'PDF à rajouter')),
    h('div', { class: 'more', onclick: e => { e.stopPropagation(); pendMenu(p); } }, ic('more', 18))));
}
function pendAsk(p) {
  openModal(p.title || 'Enquête', h('p', { style: 'margin:0' }, 'Cette enquête est dans votre sauvegarde, mais son PDF n’est pas sur cet appareil. Choisissez-le pour retrouver votre progression.'),
    [{ label: 'Plus tard', value: 0 }, { label: 'Choisir le PDF', cls: 'pri', value: 1, fn: () => { $('#file').click(); } }]);
}
function pendMenu(p) {
  openModal(p.title || 'Enquête', h('p', { style: 'margin:0' }, 'Masquer cette tuile grise ? Votre sauvegarde et votre progression ne sont pas touchées. Vous pourrez la réafficher dans Paramètres > Sauvegarde.'),
    [{ label: 'Annuler', value: 0 }, { label: 'Masquer', cls: 'pri', value: 1, fn: async () => { const st = S.settings; st.hidePend = [...(st.hidePend || []), p.id]; await saveSettings(); renderHome(); } }]);
}
function offerMissing(miss) {
  const names = miss.map(m => '« ' + (m.title || 'Enquête') + ' »').join(', ');
  openModal('Des PDF manquent', h('div', {}, h('p', { style: 'margin:0 0 8px' }, miss.length + ' enquête' + (miss.length > 1 ? 's' : '') + ' de la sauvegarde ' + (miss.length > 1 ? 'n’ont' : 'n’a') + ' pas encore leur PDF : ' + names + '.'), h('p', { class: 'hint' }, 'Voulez-vous les ajouter maintenant ? Sinon elles resteront en tuiles grises à la fin de l’accueil, que vous pourrez masquer.')),
    [{ label: 'Plus tard', value: 0 }, { label: 'Choisir les PDF', cls: 'pri', value: 1, fn: () => { $('#file').click(); } }]);
}
function startRestoreWizard() {
  S.wiz = { step: 1 };
  S.wiz.m = openModal('Retrouver mes enquêtes', h('div', {}, h('p', { style: 'margin:0 0 8px' }, h('b', {}, 'Étape 1 sur 2. '), 'Choisissez les PDF de vos enquêtes (vous pouvez en sélectionner plusieurs d’un coup).'), h('p', { class: 'hint' }, 'Ce sont les mêmes PDF que ceux que vous aviez chargés dans l’ancienne version.')),
    [{ label: 'Annuler', value: 0, fn: () => { S.wiz = null; } }, { label: 'Choisir les PDF', cls: 'pri', fn: () => { $('#file').click(); return false; } }], { noclose: true });
}
function wizStep2() {
  S.wiz.m = openModal('Retrouver mes enquêtes', h('div', {}, h('p', { style: 'margin:0 0 8px' }, h('b', {}, 'Étape 2 sur 2. '), 'Choisissez maintenant votre fichier de sauvegarde (.json).'), h('p', { class: 'hint' }, 'C’est le fichier créé par « Copie de secours > Exporter » dans l’ancienne version.')),
    [{ label: 'Passer', value: 0, fn: () => { S.wiz = null; } }, { label: 'Choisir la sauvegarde', cls: 'pri', fn: () => { $('#importfile').click(); return false; } }], { noclose: true });
}
function welcomeAsk() {
  const done = restore => { S.settings.wizAsked = true; if (restore) S.settings.tutoHome = S.settings.tutoReader = true; saveSettings(); if (restore) setTimeout(startRestoreWizard, 60); else if (!S.settings.tutoHome) setTimeout(async () => { if (!S.cur) { await startTuto('home'); S.settings.tutoHome = true; saveSettings(); } }, 200); };
  openModal('Bienvenue 🔎', h('p', { style: 'margin:0' }, 'Avez-vous déjà utilisé cette application avant (par exemple sur une ancienne adresse) et gardé un fichier de sauvegarde ?'),
    [{ label: 'Non, première fois', value: 0, fn: () => done(false) }, { label: 'Oui, j’ai une sauvegarde', cls: 'pri', value: 1, fn: () => done(true) }], { noclose: true });
}

/* ---------------------------------------------------------------- export du PDF annoté */
const loadJsPDF = () => window.jspdf ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = res; s.onerror = () => rej(new Error('jspdf')); document.head.append(s); });
async function deliverFile(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  if (S.settings.exportMode === 'share' && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return 'share'; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return 'download';
}
function openExportPdf() {
  const b = S.cur; let scope = 'all', q = 'n'; const dis = b.disabled || [];
  const count = s => s === 'all' ? b.numPages : s === 'ann' ? new Set(b.ann.map(x => x.page)).size : b.numPages - dis.length;
  const body = h('div', {});
  const draw = () => {
    body.innerHTML = '';
    body.append(h('p', { style: 'margin:0 0 10px' }, 'Crée un PDF où vos surlignages, croix et traits sont intégrés à chaque page, pratique pour le partager.'),
      h('div', { class: 'line' }, h('b', {}, 'Pages à inclure')),
      h('div', { class: 'shapes' }, [['all', 'Toutes'], ['ann', 'Annotées'], ['vis', 'Sans les masquées']].map(([k, l]) => h('button', { class: scope === k ? 'on' : '', onclick: () => { scope = k; draw(); } }, l, h('small', {}, count(k) + ' page' + (count(k) > 1 ? 's' : ''))))),
      h('div', { class: 'line' }, h('b', {}, 'Qualité')),
      h('div', { class: 'shapes' }, [['n', 'Normale', 'fichier plus léger'], ['h', 'Haute', 'plus lourd, plus long']].map(([k, l, s]) => h('button', { class: q === k ? 'on' : '', onclick: () => { q = k; draw(); } }, l, h('small', {}, s)))),
      h('p', { class: 'hint' }, 'Les pages sont converties en images : le PDF n’a pas besoin d’Internet. Gardez l’application ouverte pendant l’export (quelques minutes pour une enquête complète).'));
  };
  draw();
  openModal('Exporter le PDF annoté', body, [{ label: 'Annuler', value: 0 }, { label: 'Exporter', cls: 'pri', value: 1, fn: () => { setTimeout(() => runExportPdf(scope, q), 60); } }]);
}
async function runExportPdf(scope, q) {
  const b = S.cur; await doSave(true);
  const dis = b.disabled || []; let idxs = [...Array(b.numPages).keys()];
  if (scope === 'ann') { const s = new Set(b.ann.map(x => x.page)); idxs = idxs.filter(i => s.has(i)); } else if (scope === 'vis') idxs = idxs.filter(i => !dis.includes(i));
  if (!idxs.length) { toast('Aucune page à exporter avec ce choix'); return; }
  try { await loadJsPDF(); } catch (e) { toast('Module d’export introuvable'); return; }
  let stop = false; const txt = h('div', {}, 'Préparation…');
  const fill = h('i', { style: 'display:block;height:100%;width:0;background:var(--accent);transition:width .2s' });
  const pm = openModal('Export du PDF', h('div', {}, txt, h('div', { style: 'height:12px;border-radius:6px;background:#10121a;border:1px solid #343a4b;overflow:hidden;margin-top:10px' }, fill), h('p', { class: 'hint' }, 'Gardez l’application ouverte pendant l’export.')),
    [{ label: 'Annuler', value: 0, fn: () => { stop = true; } }], { noclose: true });
  const W = q === 'h' ? 1600 : 1100, Q = q === 'h' ? 0.86 : 0.78; let pdf = null;
  try {
    for (let k = 0; k < idxs.length && !stop; k++) {
      const i = idxs[k]; txt.textContent = `Page ${i + 1} (${k + 1} / ${idxs.length})`; fill.style.width = (k / idxs.length * 100) + '%';
      const pg = await S.doc.getPage(i + 1); const base = pg.getViewport({ scale: 1 }); const c = await renderThumb(S.doc, i + 1, W);
      const ratio = base.height / base.width, ctx = c.getContext('2d'), m = V.annMarkup(i, false);
      const lay = async (inner, blend) => {
        if (!inner) return; const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 ${ratio}" width="${c.width}" height="${c.height}" preserveAspectRatio="none">${inner}</svg>`;
        const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
        ctx.globalCompositeOperation = blend; ctx.drawImage(img, 0, 0, c.width, c.height); ctx.globalCompositeOperation = 'source-over';
      };
      await lay(m.hl, 'multiply'); await lay(m.dr, 'source-over');
      const w = base.width, hh = base.height, o = w > hh ? 'l' : 'p';
      if (!pdf) pdf = new window.jspdf.jsPDF({ unit: 'pt', format: [w, hh], orientation: o, compress: true }); else pdf.addPage([w, hh], o);
      pdf.addImage(c.toDataURL('image/jpeg', Q), 'JPEG', 0, 0, w, hh, undefined, 'FAST'); c.width = c.height = 0;
      await new Promise(r => setTimeout(r, 0));
    }
    if (stop) { pm.close(); toast('Export annulé'); return; }
    fill.style.width = '100%'; txt.textContent = 'Finalisation…'; await new Promise(r => setTimeout(r, 40));
    const blob = pdf.output('blob'); pm.close();
    const name = (b.title || 'enquete').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + ' - annoté.pdf';
    const r = await deliverFile(blob, name); if (r) toast(`PDF prêt (${(blob.size / 1048576).toFixed(1)} Mo) ` + (r === 'share' ? 'via le partage' : 'dans « Téléchargements »'), 4500);
  } catch (e) { console.error(e); pm.close(); toast('Échec de l’export (mémoire insuffisante ?). Essayez « Normale » ou « Annotées ».', 5500); }
}

/* ---------------------------------------------------------------- nouveautés */

/* ---------------------------------------------------------------- bouton « retour » du téléphone */
const NAV = { guard: false, skip: 0, t: 0 };
const hasLayer = () => !!document.querySelector('.modal,.drawer-bg,#tuto') || (!!$('#reader') && !$('#reader').classList.contains('hidden'));
function navSync() {
  clearTimeout(NAV.t);
  NAV.t = setTimeout(() => {
    const need = hasLayer();
    if (need && !NAV.guard) { try { history.pushState({ g: 1 }, ''); NAV.guard = true; } catch (e) { } }
    else if (!need && NAV.guard) { NAV.guard = false; NAV.skip++; history.back(); }
  }, 60);
}
function onBack() {
  if (S.uiEdit) { if (document.querySelector('.modal')) { const ms = [...document.querySelectorAll('.modal')]; ms[ms.length - 1]._api && ms[ms.length - 1]._api.close(null); return; } endUiEdit(); return; }
  const tuto = $('#tuto'); if (tuto) { const b = tuto.querySelector('.tskip'); b && b.click(); return; }
  const ms = [...document.querySelectorAll('.modal')]; const top = ms[ms.length - 1];
  if (top) { if (top._noclose) { toast('Terminez cette étape (ou touchez « Passer »)', 2200); return; } top._api ? top._api.close(null) : top.remove(); return; }
  const bg = document.querySelector('.drawer-bg'); if (bg) { bg.dispatchEvent(new Event('pointerdown')); return; }
  if (S.zen) { toggleZen(false); return; }
  if (S.pageStrip) { togglePageStrip(false); return; }
  if (S.cur && !$('#reader').classList.contains('hidden')) goHome();
}
function initNav() {
  window.addEventListener('popstate', () => { if (NAV.skip > 0) { NAV.skip--; return; } NAV.guard = false; onBack(); navSync(); });
  const mo = new MutationObserver(navSync); mo.observe(document.body, { childList: true });
  if ($('#reader')) mo.observe($('#reader'), { attributes: true, attributeFilter: ['class'] });
  navSync();
}

const APP_VER = '36';
const NEWS = [
  [17, '🔁', 'Les flèches d’indices font la boucle : après le dernier indice, on revient au premier (et inversement). Les indices validés restent sautés.'],
  [17, '🎛️', 'Un interrupteur pour chaque outil (surligner, couleur, barrer, pinceau, gomme, annuler, enregistrer, page, notes, masquer des pages) dans Menu ≡ > « Personnaliser l’interface ». L’interface se réorganise toute seule.'],
  [17, '📄', 'Menu ≡ > « Exporter le PDF annoté » : un PDF avec vos surlignages, croix et traits, à garder ou à partager.'],
  [18, '🧩', 'Menu ≡ > « Personnaliser l’interface » : choisissez l’ordre des blocs (indice, pages, outils, navigation), par exemple l’indice entre les outils et la navigation.'],
  [18, '🔎', 'Réglages fins de l’indice : taille du texte, hauteur du bandeau, liste et flèches à gauche ou à droite, colonne notes à gauche ou à droite, et affichage compact.'],
  [19, '🖼️', 'Images dans les indices : en modifiant les indices, ajoutez l’image liée à un indice. Un bouton « Image » apparaît à côté de l’indice pour l’afficher, en plus ou à la place du texte.'],
  [19, '🛡️', 'Boîte de sécurité : l’app garde des copies automatiques (chaque jour et avant chaque mise à jour), restaurables dans Paramètres > Sauvegarde.'],
  [19, '📣', 'Annonces de mise à jour : bandeau à l’accueil, avertissement 30 minutes avant, rappel d’export 10 minutes avant (désactivable), et bouton pour redémarrer quand la nouvelle version est prête.'],
  [19, '💾', 'Le rappel de sauvegarde est plus fiable : bandeau à l’accueil et vérification à chaque retour dans l’app.'],
  [19, '👋', 'Premier lancement : l’app demande si vous avez déjà une sauvegarde et vous guide. Les enquêtes de la sauvegarde sans PDF apparaissent en tuiles grises à la fin de l’accueil (masquables sans toucher à la sauvegarde).'],
  [19, '🔒', 'Vos enquêtes, votre progression et vos sauvegardes ne sont pas touchées par ces mises à jour.'],
  [20, '❌', 'Fiches à barrer : pendant la préparation d’une enquête (ou Menu ≡ > « Fiches à barrer »), montrez une fiche à l’app. Ensuite, avec l’outil Barrer, un tap dans une fiche la barre en entier, sans dépasser. Les enquêtes d’une sauvegarde vous le demanderont à l’ouverture.'],
  [20, '◀', 'Le bouton « retour » du téléphone ferme d’abord la fenêtre ouverte (indices, notes, paramètres…), puis ramène à l’accueil.'],
  [20, '🔗', 'Les liens de solution écrits sans « https » (lecoupablenestpaslea.fr/…) sont maintenant reconnus.'],
  [20, '🔄', 'Paramètres > Mise à jour : bouton « Rechercher une mise à jour » et bouton « Réparer l’app » (vos données ne sont pas touchées).'],
  [21, '🎯', 'Fiches à barrer plus précises : l’app retrouve la fiche exacte sous votre doigt et la barre sans dépasser sur les fiches voisines.'],
  [22, '👆', 'Surligneur : plus de trait libre. Touchez un mot pour le surligner ; un doigt qui glisse (n’importe où) fait défiler la page, pratique en zoom.'],
  [22, '❌', 'Avec des fiches à barrer réglées, un doigt qui glisse fait défiler la page ; un simple tap barre la fiche.'],
  [23, '🔧', 'Correction du surligneur : un glissement de doigt fait toujours défiler la page, sans rien surligner. Seul un tap sur un mot le surligne.'],
  [24, '🗂️', 'Menu plus clair : les réglages sont rangés en onglets repliables, et la préparation de l’enquête (pages, lien, fiches) est regroupée à part.'],
  [24, '🖐️', 'Personnaliser l’interface se fait maintenant directement sur l’enquête : glissez les blocs ⠿ pour les déplacer, touchez un outil pour le retirer ou le remettre.'],
  [24, '🖼️', 'Images d’indices : appui simple sur « Image » = afficher sous l’indice, appui long = l’image remplace l’indice (appui long sur l’image pour revenir au texte).'],
  [26, '🃏', 'Enquêtes dynamiques (.json ou .html) : cartes et listes interactives avec coup de pouce (💡 Aide), nombre de colonnes réglable dans Menu ≡ > Interface et zoom sans clic accidentel.'],
  [26, '🎨', 'Nouvelle roue des couleurs à 24 teintes pour les indices, avec numéro de l’indice affiché sur chaque couleur utilisée.'],
  [27, '📜', 'Bandeau d’indice allégé, boutons 💡 Aide déplacés directement sous chaque indice dans la liste des indices, et listes de prénoms présentées sur un parchemin page par page sans coupure.'],
  [28, '✨', 'Enquêtes dynamiques simplifiées : un tap sur un prénom ou une carte le surligne directement (sans outil à choisir). Interrupteur « Masquer les surlignés » dans Menu ≡ > Interface (avec conservation de la position) et annulation du masquage de page avec « Annuler ».'],
  [29, '🎯', 'Enquêtes avec images : un tap place directement la croix sur la photo. Question directe pour indiquer si l’ordre des suspects compte (places conservées ou cartes collées quand on masque), et taille ajustée pour garder chaque ligne de prénoms entière sans ligne vide.'],
  [30, '📌', 'Correction du clic sur les fiches avec photo (bordure colorée + croix sur le portrait) et ancrage renforcé sur la fiche bien visible pour ne plus perdre sa position en réaffichant les suspects masqués.'],
  [31, '☁️', 'Synchronisation cloud multi-appareils : connectez votre compte Google depuis l’accueil ou les Paramètres pour retrouver automatiquement vos enquêtes (HTML, JSON, PDF, images) et votre progression sur tous vos appareils.'],
  [32, '🔎', 'Scanner intégré via extension Chrome : le bouton « + » propose maintenant Importer ou Scanner une enquête directement depuis leclubdesenqueteurs.com (avec capture automatique de la miniature, questions réduites et envoi direct dans l’app).']
];
async function maybeShowNews(force) {
  const st = S.settings, seen = parseInt(st.seenVer) || 0;
  if (!force) { if (seen >= +APP_VER) return; if (S.firstRun) { st.seenVer = APP_VER; saveSettings(); return; } }
  const items = force ? NEWS : NEWS.filter(n => n[0] > seen);
  const body = h('div', {}, items.map(([v, e, t]) => h('div', { style: 'display:flex;gap:10px;margin:0 0 12px' }, h('span', { style: 'font-size:20px;line-height:1.3' }, e), h('div', {}, t))));
  await openModal('Nouveautés', body, [{ label: 'Compris', cls: 'pri', value: 1 }]).promise;
  if (st.seenVer !== APP_VER) { st.seenVer = APP_VER; saveSettings(); }
}

/* ---------------------------------------------------------------- tutoriel */
const TUTO = {
  home: [
    { t: 'Bienvenue 🔎', d: 'Ce carnet vous aide à mener vos enquêtes jusqu’au coupable. Tout reste sur votre téléphone : rien n’est envoyé sur Internet. Ce petit tour dure une minute et vous pouvez le passer à tout moment.' },
    { sel: '.tile.add', t: 'Ajouter une enquête', d: 'Touchez « + » et choisissez le PDF de l’enquête. Il est conservé dans l’app et reste disponible hors connexion.' },
    { sel: '.sortbar', t: 'Trier vos enquêtes', d: 'Par nom, par date d’import ou par état (pas commencée, en cours, terminée). Touchez deux fois pour inverser l’ordre.' },
    { sel: '.bbar .nb:nth-child(2)', t: 'Reprendre', d: 'Un tap pour rouvrir la dernière enquête, exactement là où vous vous étiez arrêté.' },
    { sel: '.bbar .nb:nth-child(3)', t: 'Paramètres', d: 'Sauvegardes et rappels, forme du barrement, défilement vertical ou horizontal, et ce tutoriel (« Revoir le tutoriel »).' }
  ],
  reader: [
    { t: 'Le lecteur', d: 'Voici un tour rapide des commandes. Ouvrez une enquête à tout moment pour les essayer. Vous pouvez passer ce tutoriel quand vous voulez.' },
    { sel: '#cluebar', t: 'L’indice en cours', d: 'L’indice sur lequel vous travaillez reste toujours en haut, avec sa couleur. Appui long sur un mot pour le surligner (pas de surlignage par accident).' },
    { sel: '#cctl', t: 'Changer d’indice', d: 'Liste de tous les indices (poignée ⋮⋮ pour les réordonner), puis flèches haut / bas pour passer à l’indice précédent ou suivant.' },
    { sel: '#nbtn', t: 'Notes', d: 'Appui simple : écrire la note de l’indice affiché (elle apparaît en petit italique sous l’indice). Appui long : toutes les notes – les modifier, et ajouter des notes libres non liées à un indice.' },
    { sel: '#cvalid', t: 'Valider un indice', d: 'Une fois un indice exploité, touchez « Valider » : les flèches le sauteront et il sera marqué comme terminé dans la liste. Retouchez le bouton (ou le rond ✓ dans la liste) pour le réactiver.' },
    { sel: '#pgbtn', t: 'Pages masquées', d: 'Appui long : masquer la page où vous êtes. Appui simple : afficher ou re-masquer les pages masquées. Elles ne sont jamais supprimées.' },
    { sel: '#vp', t: 'Lire les pages', d: 'Un doigt pour faire défiler. Pincez pour zoomer, deux doigts pour déplacer, double tap pour zoomer vite.' },
    { sel: '#bar [data-k=hl]', t: 'Surligner', d: 'Activez l’outil puis touchez un prénom : il est surligné dans la couleur de l’indice. Un glissement de doigt fait défiler la page (il ne surligne rien). Appui long sur l’outil : ses réglages.' },
    { sel: '#colbtn', t: 'Couleur', d: 'Chaque indice a sa couleur, choisie automatiquement. Touchez ici pour la changer : elle change aussi pour tout ce que vous avez déjà marqué avec cet indice.' },
    { sel: '#bar [data-k=cross]', t: 'Barrer', d: 'La première fois, faites glisser sur une fiche pour donner la taille ; ensuite un tap suffit. Appui long sur une croix : la redimensionner ou l’effacer.' },
    { sel: '#bar [data-k=erase]', t: 'Gomme, pinceau, annuler', d: 'Appui long sur la gomme : effacer l’élément entier ou seulement le trait touché. « Annuler » revient en arrière.' },
    { sel: '#sv', t: 'Enregistrement', d: 'Votre progression est enregistrée automatiquement. Si l’icône devient rouge, touchez-la pour réessayer.' },
    { sel: '#pbox', t: 'Aller à une page', d: 'Touchez le numéro, tapez la page voulue et validez.' },
    { sel: '#mbtn', t: 'Menu', d: 'Accueil, validation du suspect (lien officiel), liste des indices, paramètres et ce tutoriel.' }
  ]
};
function startTuto(kind) {
  return new Promise(resolve => {
    const ok = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const steps = TUTO[kind].filter(st => !st.sel || ok(document.querySelector(st.sel))); if (!steps.length) return resolve();
    let i = 0; const ov = h('div', { id: 'tuto' }), ring = h('div', { class: 'tring' }), card = h('div', { class: 'tcard' }); ov.append(ring, card); document.body.append(ov);
    const end = () => { ov.remove(); resolve(); };
    function show() {
      const st = steps[i], el = st.sel && document.querySelector(st.sel); card.innerHTML = '';
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (_) { } }
      const r = el && ok(el) ? el.getBoundingClientRect() : null; ov.classList.toggle('dim', !r);
      if (r) { const p = 6; Object.assign(ring.style, { display: 'block', left: r.left - p + 'px', top: r.top - p + 'px', width: r.width + 2 * p + 'px', height: r.height + 2 * p + 'px' }); } else ring.style.display = 'none';
      card.style.top = card.style.bottom = '';
      if (!r) card.style.top = '22%'; else if (r.top + r.height / 2 > innerHeight / 2) card.style.top = 'calc(env(safe-area-inset-top) + 16px)'; else card.style.bottom = 'calc(env(safe-area-inset-bottom) + 16px)';
      card.append(h('div', { class: 'tcount' }, `${i + 1} / ${steps.length}`), h('h3', {}, st.t), h('p', {}, st.d),
        h('div', { class: 'tnav' }, h('button', { class: 'tskip', onclick: end }, 'Passer le tutoriel'), h('div', { style: 'flex:1' }),
          i > 0 ? h('button', { class: 'btn sm', onclick: () => { i--; show(); } }, '◀') : null,
          h('button', { class: 'btn sm pri', onclick: () => { if (i < steps.length - 1) { i++; show(); } else end(); } }, i < steps.length - 1 ? 'Suivant ▶' : 'Terminer')));
    }
    show();
  });
}

/* ---------------------------------------------------------------- démarrage */
(async function main() {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';
  try { S.db = await openDB(); } catch (e) { document.body.innerHTML = '<p style="padding:30px;color:#fff">Le stockage local est indisponible dans ce navigateur (navigation privée ?).</p>'; return; }
  await loadSettings(); S.books = await dbAll('books'); await boxAuto(); await refreshPend();
  await maybeApplyTestSeedSuspectsSeuls(false);
  window.__applyTestSeedSuspectsSeuls = () => maybeApplyTestSeedSuspectsSeuls(true);
  S.bk = (await dbGet('kv', 'backupMeta')) || {}; if (!S.bk.since && S.books.length) { S.bk.since = Date.now(); await dbPut('kv', S.bk, 'backupMeta'); }
  $('#file').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addBooks(f).then(() => { if (S.wiz && S.wiz.step === 1) { S.wiz.m.close(); S.wiz.step = 2; wizStep2(); } }); });
  $('#importfile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importData(f).then(ok => { if (ok && S.wiz && S.wiz.step === 2) { S.wiz.m.close(); S.wiz = null; } }); });
  const da = $('#dynassets'); if (da) da.addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) attachDynImages(f); });
  const df = $('#dynfolder'); if (df) df.addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) attachDynImages(f); });
  const hm = $('#home'); if (hm) {
    hm.addEventListener('dragover', e => { e.preventDefault(); });
    hm.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer && e.dataTransfer.files ? e.dataTransfer.files : [])]; if (f.length) addBooks(f); });
  }
  S.firstRun = !S.settings.welcomed && !S.books.length; if (!S.settings.welcomed) { S.settings.welcomed = true; saveSettings(); }
  if (!S.settings.tutoInit) { S.settings.tutoInit = true; if (S.books.length) S.settings.tutoHome = S.settings.tutoReader = true; saveSettings(); }
  const askFirst = S.firstRun && !S.settings.wizAsked;
  renderHome(); setTimeout(async () => { await maybeShowNews(); if (askFirst) welcomeAsk(); await homeChecks(true); }, 600);
  if (!S.settings.tutoHome && !askFirst) setTimeout(async () => { if (!S.cur && !document.querySelector('.modal')) { await startTuto('home'); S.settings.tutoHome = true; saveSettings(); } }, 500);
  registerSW(); initNav();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { homeChecks(); annTick(); } });
  setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('.modal')) annTick(); }, 30000);
  window.__S = S; window.__V = V;
  window.__APP_HELPERS = {
    dbGet, dbPut, dbDel, dbAll, dbAllKeys,
    getBooks: () => S.books,
    getCur: () => S.cur,
    getDyn: () => S.dyn,
    getSettings: () => S.settings,
    dynAssetUrl,
    toast,
    goHome,
    reopenCurrentBook: id => openBook(id),
    refreshUI: () => { if (!S.cur) renderHome(); else { updateSuspectBadge(); updatePageStrip(); } },
    updateCloudBtn: () => { const b = $('#cloudbtn'); if (b) applyCloudBtnUi(b); },
    refreshBookSyncBadge: (id, st) => {
      document.querySelectorAll('.sync-badge[data-sync-id]').forEach(el => {
        if (el.getAttribute('data-sync-id') === String(id)) applyBookSyncBadgeEl(el, st);
      });
    },
    onCurrentBookUpdated: () => {
      if (!S.cur) return;
      setClue(S.cur.clueIdx || 0, true);
      V.refreshHidden();
      V.redrawAll();
      updateSuspectBadge();
      updatePageStrip();
    },
    applyRemoteSettings: async (remoteSet, remoteMs) => {
      Object.assign(S.settings, remoteSet);
      S.settings.hide = Object.assign({}, DEF.hide, remoteSet.hide || {});
      S.settings.ui = Object.assign({}, DEF.ui, remoteSet.ui || {});
      S.settings.welcome = Object.assign({}, DEF.welcome, remoteSet.welcome || {});
      S.settings.themeStage = Object.assign({}, DEF.themeStage, remoteSet.themeStage || {});
      S.settings.themePage = Object.assign({}, DEF.themePage, remoteSet.themePage || {});
      await dbPut('kv', JSON.parse(JSON.stringify(S.settings)), 'settings');
      await dbPut('kv', remoteMs, 'settingsUpdatedMs');
      applyHide();
      if (!S.cur) renderHome();
    }
  };
  if (window.FB_SYNC) {
    window.FB_SYNC.subscribe(() => { const b = $('#cloudbtn'); if (b) applyCloudBtnUi(b); });
  }
  const importScannedPayload = async data => {
    try {
      if (isCluesOnlyPayload(data)) {
        await openCluesImportModal(data);
        return;
      }
      if (!data || (!Array.isArray(data.suspects) && !isScenesDyn(data))) return;
      const isSc = isScenesDyn(data);
      const dyn = {
        meta: Object.assign({}, data.meta || {}, isSc ? { mode: 'scenes' } : {}),
        indices: data.indices || [],
        suspects: Array.isArray(data.suspects) ? data.suspects : [],
        scenes: Array.isArray(data.scenes) ? data.scenes : undefined,
        suspect_counts: data.suspect_counts && typeof data.suspect_counts === 'object' ? data.suspect_counts : undefined,
        suspect_scenes: data.suspect_scenes && typeof data.suspect_scenes === 'object' ? data.suspect_scenes : undefined,
        assets: data.assets || {}
      };
      const raw = new TextEncoder().encode(JSON.stringify({ meta: dyn.meta, indices: dyn.indices, suspects: dyn.suspects, scenes: dyn.scenes ? dyn.scenes.map(x => ({ nom: x.nom, img: x.img })) : undefined }));
      const title = (dyn.meta && dyn.meta.titre) ? dyn.meta.titre : 'Enquête scannée';
      const id = await hashBuf(raw);
      const existing = S.books.find(b => b.id === id);
      if (existing) {
        toast(`« ${existing.title} » est déjà dans la bibliothèque`, 4000, { label: 'Ouvrir', fn: () => openBook(existing.id) });
        return;
      }
      const clues = dynCluesFromIndices(dyn.indices, dyn);
      const numPages = dynPageCount(dyn);
      const cover = await makeDynCover(title, dyn);
      const now = Date.now();
      const book = {
        id, kind: 'dynamic', title: cleanTitle(title), addedAt: now, updatedAt: now, updatedMs: now,
        lastOpened: 0, status: 'new', culprit: '', culpritId: '',
        officialUrl: (dyn.meta && dyn.meta.url_reponse) || '',
        numPages, cover, clues, clueIdx: 0, cluePage: null, clueRect: null,
        notes: [], pinNote: null, disabled: [], linkDone: !!(dyn.meta && dyn.meta.url_reponse),
        suspectTotal: isSc
          ? ((dyn.meta && (dyn.meta.nb_suspects || dyn.meta.nb_attendu)) || 100)
          : ((dyn.meta && dyn.meta.nb_attendu) || dyn.suspects.length || null),
        suspectSchema: isSc ? ['Numéro du suspect'] : inferDynSchema(dyn), suspectSetupDone: true, draftAttempt: null,
        ann: [], crossSize: null, crossTh: null, pos: null, attempts: [], cardAsked: true,
        orderMatters: isSc ? true : ((dyn.meta && typeof dyn.meta.ordre_compte === 'boolean') ? dyn.meta.ordre_compte : undefined),
        isScenes: isSc || undefined,
        sceneScroll: isSc ? 'h' : undefined,
        sceneState: isSc ? { marks: {}, targets: {}, eliminated: {}, appearances: {} } : undefined
      };
      await dbPut('files', dyn, id);
      await dbPut('books', JSON.parse(JSON.stringify(book)));
      S.books.push(book);
      window.FB_SYNC && window.FB_SYNC.pushBookAndFile(book);
      if (!S.cur) renderHome();
      const scMis = isSc && dyn.meta && dyn.meta.scenes_mismatch;
      const mismatch = dyn.meta && dyn.meta.suspect_mismatch;
      if (scMis) {
        toast(`⚠️ « ${book.title} » ajoutée MAIS ${(dyn.scenes || []).length}/${scMis.expected || '?'} décors scannés seulement !`, 7000, { label: 'Ouvrir', fn: () => openBook(book.id) });
      } else if (mismatch) {
        toast(`⚠️ « ${book.title} » ajoutée MAIS ${dyn.suspects.length}/${dyn.meta.nb_attendu || '?'} suspects scannés seulement !`, 7000, { label: 'Ouvrir', fn: () => openBook(book.id) });
      } else {
        toast(`« ${book.title} » scannée et ajoutée ✓`, 4500, { label: 'Ouvrir', fn: () => openBook(book.id) });
      }
      if (!isSc && !dyn._solution) solveDynBook(book.id, { silent: true });
    } catch (err) {
      console.error(err);
      toast('Erreur lors de l’import du scan');
    }
  };
  EQ_SCAN_HANDLER = importScannedPayload;
  while (EQ_SCAN_QUEUE.length) {
    await importScannedPayload(EQ_SCAN_QUEUE.shift());
  }
  window.postMessage({ type: 'ENQUETE_APP_READY' }, '*');
  window.addEventListener('message', ev => {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.type === 'ENQUETE_EXT_READY') {
      document.documentElement.dataset.enqueteScanner = '1';
      if (ev.data.version) document.documentElement.dataset.enqueteScannerVer = String(ev.data.version);
      if (!S.cur) renderHome();
    }
  });
})();
