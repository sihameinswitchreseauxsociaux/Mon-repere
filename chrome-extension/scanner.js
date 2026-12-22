/* Scanner Enquêtes — Extension Chrome pour leclubdesenqueteurs.com */
(() => {
  const isContextValid = () => {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch (_) { return false; }
  };
  if (window.__EQ_SCANNER_CTX_OK__ && window.__EQ_SCANNER_CTX_OK__()) return;
  if (typeof window.__EQ_SCANNER_TEARDOWN__ === 'function') {
    try { window.__EQ_SCANNER_TEARDOWN__(); } catch (_) { }
  }
  window.__EQ_SCANNER_LOADED__ = true;
  let tornDown = false;
  window.__EQ_SCANNER_CTX_OK__ = () => !tornDown && isContextValid();

  const BASE_URL = location.origin + '/';
  const JUNK_LIGNE = /^(cliquer pour surligner|✓?\s*surligneur actif|coup de pouce|masquer|afficher|\W*\d+)$/i;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const normTxt = s => String(s || '').replace(/\s+/g, ' ').trim();
  const absUrl = u => {
    try { return new URL(u, BASE_URL).href; } catch (_) { return u; }
  };

  let state = {
    active: false,
    minimized: false,
    mode: 'full', // 'full' | 'clues_only'
    step: 'pick_title', // 'pick_title' | 'quick_opts' | 'pick_answer' | 'pick_elements' | 'preview' | 'scanning' | 'done'
    title: '',
    opts: {
      avecImages: true,
      nbInfos: 4,
      avecPages: false,
      garderLignes: true,
      aIndices: true,
      nbAttendu: '',
      nbIndices: ''
    },
    answerCount: 2,
    answerPicking: false,
    answerFields: [],
    answerUrl: '',
    pickQueue: [],
    pickResults: {},
    selectors: null,
    previewInfo: null,
    scanCancel: false,
    statusText: '',
    progressPct: 0,
    resultData: null,
    deliverStatus: '',
    deliverOk: true
  };

  let panelEl = null;
  let hoverRingEl = null;
  let hoverTipEl = null;
  let pickerCleanup = null;

  async function saveState() {
    try {
      await chrome.storage.local.set({
        eqScanState: {
          active: state.active,
          mode: state.mode || 'full',
          step: state.step,
          title: state.title,
          opts: state.opts,
          answerCount: state.answerCount,
          answerPicking: !!state.answerPicking,
          answerFields: state.answerFields || [],
          answerUrl: state.answerUrl || '',
          sourceUrl: location.href
        }
      });
    } catch (_) { }
  }

  async function clearSavedState() {
    try { await chrome.storage.local.remove(['eqScanState']); } catch (_) { }
  }

  function bgMsg(msg) {
    return new Promise(resolve => {
      if (!isContextValid()) {
        resolve({ ok: false, invalidated: true, error: 'Extension rechargée : actualise cette page ou télécharge le fichier ci-dessous.' });
        return;
      }
      try {
        chrome.runtime.sendMessage(msg, resp => {
          const err = chrome.runtime.lastError;
          if (err) {
            const msgTxt = err.message || String(err);
            const inv = /context invalidated/i.test(msgTxt);
            resolve({
              ok: false,
              invalidated: inv,
              error: inv ? 'Extension rechargée : télécharge le .html ou .json ci-dessous pour l’importer, puis actualise la page.' : msgTxt
            });
          } else {
            resolve(resp || null);
          }
        });
      } catch (e) {
        const msgTxt = String(e);
        const inv = /context invalidated/i.test(msgTxt);
        resolve({
          ok: false,
          invalidated: inv,
          error: inv ? 'Extension rechargée : télécharge le .html ou .json ci-dessous pour l’importer, puis actualise la page.' : msgTxt
        });
      }
    });
  }

  /* ================= CAPTURE & IMAGES ================= */
  async function captureFullViewportImage() {
    const fabEl = document.getElementById('__eq_fab');
    if (panelEl) panelEl.classList.add('is-hidden-cap');
    if (fabEl) fabEl.style.visibility = 'hidden';
    if (hoverRingEl) hoverRingEl.style.display = 'none';
    if (hoverTipEl) hoverTipEl.style.display = 'none';
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await sleep(60);

    const resp = await bgMsg({ type: 'CAPTURE_VISIBLE_TAB' });

    if (panelEl) panelEl.classList.remove('is-hidden-cap');
    if (fabEl) fabEl.style.visibility = '';
    if (!resp || !resp.ok || !resp.dataUrl) return null;
    try {
      return await loadImage(resp.dataUrl);
    } catch (_) {
      return null;
    }
  }

  function sliceImageRectToDataUrl(img, rect, maxW = 0, maxH = 0, mime = 'image/png', quality = 0.92) {
    if (!img || !rect || rect.width < 6 || rect.height < 6) return null;
    const dpr = img.naturalWidth / Math.max(1, window.innerWidth);
    const sx = Math.max(0, Math.round(rect.left * dpr));
    const sy = Math.max(0, Math.round(rect.top * dpr));
    const sw = Math.min(img.naturalWidth - sx, Math.max(1, Math.round(rect.width * dpr)));
    const sh = Math.min(img.naturalHeight - sy, Math.max(1, Math.round(rect.height * dpr)));
    if (sw < 4 || sh < 4) return null;

    let dw = sw, dh = sh;
    if (maxW > 0 && dw > maxW) { dh = Math.round(dh * (maxW / dw)); dw = maxW; }
    if (maxH > 0 && dh > maxH) { dw = Math.round(dw * (maxH / dh)); dh = maxH; }

    const c = document.createElement('canvas');
    c.width = Math.max(1, dw);
    c.height = Math.max(1, dh);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL(mime, quality);
  }

  async function captureViewportRect(rect, maxW = 0, maxH = 0, mime = 'image/png', quality = 0.92) {
    if (!rect || rect.width < 8 || rect.height < 8) return null;
    const img = await captureFullViewportImage();
    if (!img) return null;
    return sliceImageRectToDataUrl(img, rect, maxW, maxH, mime, quality);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = e => reject(e);
      im.src = src;
    });
  }

  async function fetchDataUrlSafe(url) {
    if (!url) return null;
    if (url.startsWith('data:')) return url;
    const full = absUrl(url);
    const readBlob = blob => new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
    for (const creds of ['include', 'omit']) {
      try {
        const r = await fetch(full, { credentials: creds });
        if (r && r.ok) {
          const blob = await r.blob();
          if (blob && blob.size > 0) return await readBlob(blob);
        }
      } catch (_) { }
    }
    const bg = await bgMsg({ type: 'FETCH_DATA_URL', url: full });
    return bg && bg.ok ? bg.dataUrl : null;
  }

  const spriteCache = new Map();
  async function getSpriteImage(url) {
    const full = absUrl(url);
    if (spriteCache.has(full)) return spriteCache.get(full);
    const du = await fetchDataUrlSafe(full);
    if (!du) return null;
    const im = await loadImage(du);
    spriteCache.set(full, im);
    if (spriteCache.size > 6) {
      const firstKey = spriteCache.keys().next().value;
      spriteCache.delete(firstKey);
    }
    return im;
  }

  function parseCssBgPair(s) {
    const parts = String(s || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return [null, null];
    const parseTok = tok => {
      if (!tok || /^auto$/i.test(tok)) return null;
      if (/^left|top$/i.test(tok)) return { unit: '%', val: 0 };
      if (/^center$/i.test(tok)) return { unit: '%', val: 50 };
      if (/^right|bottom$/i.test(tok)) return { unit: '%', val: 100 };
      const m = tok.match(/^(-?[\d.]+)(px|%)$/i);
      return m ? { unit: m[2].toLowerCase(), val: parseFloat(m[1]) } : null;
    };
    const x = parseTok(parts[0]);
    const y = parts.length >= 2 ? parseTok(parts[1]) : (x && x.unit === '%' ? { unit: '%', val: 50 } : null);
    return [x, y];
  }

  function cropSpriteCanvas(img, pos, size, boxW = 0, boxH = 0) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    let sx = 0, sy = 0, sw = iw, sh = ih;
    const [sxTok, syTok] = parseCssBgPair(size);
    const [pxTok, pyTok] = parseCssBgPair(pos);

    const bwCss = boxW > 0 ? boxW : iw;
    const bhCss = boxH > 0 ? boxH : ih;

    // Resolve rendered sprite sheet dimensions in CSS px when background-size is given
    let bgW = 0, bgH = 0;
    if (sxTok && sxTok.unit === '%') bgW = (sxTok.val / 100) * bwCss;
    else if (sxTok && sxTok.unit === 'px') bgW = sxTok.val;

    if (syTok && syTok.unit === '%') bgH = (syTok.val / 100) * bhCss;
    else if (syTok && syTok.unit === 'px') bgH = syTok.val;

    if (bgW > 0 && bgH <= 0) bgH = bgW * (ih / Math.max(1, iw));
    if (bgH > 0 && bgW <= 0) bgW = bgH * (iw / Math.max(1, ih));

    if (sxTok && syTok && sxTok.unit === '%' && syTok.unit === '%' && pxTok && pyTok && pxTok.unit === '%' && pyTok.unit === '%' && (!boxW || !boxH)) {
      const cols = Math.max(1, Math.round(sxTok.val / 100));
      const rows = Math.max(1, Math.round(syTok.val / 100));
      const col = Math.max(0, Math.min(cols - 1, cols > 1 ? Math.round((pxTok.val / 100) * (cols - 1)) : 0));
      const row = Math.max(0, Math.min(rows - 1, rows > 1 ? Math.round((pyTok.val / 100) * (rows - 1)) : 0));
      const cw = iw / cols, ch = ih / rows;
      sx = Math.floor(col * cw);
      sy = Math.floor(row * ch);
      sw = Math.max(1, Math.floor((col + 1) * cw) - sx);
      sh = Math.max(1, Math.floor((row + 1) * ch) - sy);
    } else if (bgW > 0 && bgH > 0 && (boxW > 0 || boxH > 0)) {
      const scaleX = iw / bgW;
      const scaleY = ih / bgH;
      const cw = Math.min(iw, Math.max(1, Math.round(bwCss * scaleX)));
      const ch = Math.min(ih, Math.max(1, Math.round(bhCss * scaleY)));
      let xCss = 0, yCss = 0;
      if (pxTok && pxTok.unit === 'px') xCss = pxTok.val < 0 ? -pxTok.val : pxTok.val;
      else if (pxTok && pxTok.unit === '%') xCss = (pxTok.val / 100) * Math.max(0, bgW - bwCss);
      if (pyTok && pyTok.unit === 'px') yCss = pyTok.val < 0 ? -pyTok.val : pyTok.val;
      else if (pyTok && pyTok.unit === '%') yCss = (pyTok.val / 100) * Math.max(0, bgH - bhCss);
      sx = Math.max(0, Math.min(iw - 1, Math.round(xCss * scaleX)));
      sy = Math.max(0, Math.min(ih - 1, Math.round(yCss * scaleY)));
      sw = Math.max(1, Math.min(iw - sx, cw));
      sh = Math.max(1, Math.min(ih - sy, ch));
    } else if ((pxTok && pxTok.unit === 'px') || (pyTok && pyTok.unit === 'px')) {
      let x = pxTok && pxTok.unit === 'px' ? Math.abs(pxTok.val) : 0;
      let y = pyTok && pyTok.unit === 'px' ? Math.abs(pyTok.val) : 0;
      if (bgW > 0 && bgH > 0) {
        x *= iw / bgW;
        y *= ih / bgH;
      }
      const cols = x > 0 ? Math.max(1, Math.round(iw / Math.max(1, x))) : 1;
      const cw = boxW > 0 ? Math.min(iw, Math.round(boxW)) : (iw > 120 ? Math.min(iw, Math.max(40, Math.round(iw / Math.max(4, cols)))) : iw);
      const ch = boxH > 0 ? Math.min(ih, Math.round(boxH)) : Math.min(ih, cw);
      const left = Math.max(0, Math.min(iw - 1, Math.round(x)));
      const top = Math.max(0, Math.min(ih - 1, Math.round(y)));
      const right = Math.min(iw, left + cw);
      const bottom = Math.min(ih, top + ch);
      if (right > left && bottom > top) {
        sx = left; sy = top; sw = right - left; sh = bottom - top;
      }
    }

    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return c;
  }

  async function savePhotoDataUrl(photo) {
    if (!photo || !photo.url) return null;
    const pos = photo.pos || '', size = photo.size || '';
    const needCrop = (size.includes('%') && pos.includes('%')) || pos.includes('px');
    const img = await getSpriteImage(photo.url);
    if (!img) return null;
    const srcCanvas = needCrop ? cropSpriteCanvas(img, pos, size) : (() => {
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth || img.width;
      cv.height = img.naturalHeight || img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      return cv;
    })();
    const maxDim = 260;
    const w = srcCanvas.width || 1, h = srcCanvas.height || 1;
    if (w > maxDim || h > maxDim) {
      const sc = maxDim / Math.max(w, h);
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(w * sc));
      out.height = Math.max(1, Math.round(h * sc));
      out.getContext('2d').drawImage(srcCanvas, 0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', 0.8);
    }
    return srcCanvas.toDataURL('image/jpeg', 0.8);
  }

  /* ================= SÉLECTEURS & DOM ================= */
  function getUniqueSelector(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.id && /^[a-zA-Z_][\w-]*$/.test(node.id)) return '#' + CSS.escape(node.id);
    const path = [];
    let cur = node;
    while (cur && cur.nodeType === Node.ELEMENT_NODE && cur !== document.documentElement) {
      let sel = cur.nodeName.toLowerCase();
      if (cur.className && typeof cur.className === 'string') {
        const cls = cur.className.trim().split(/\s+/).filter(c => /^[a-zA-Z_][\w-]*$/.test(c) && !c.startsWith('__eq_'));
        if (cls.length) sel += '.' + cls.join('.');
      }
      const p = cur.parentNode;
      if (p) {
        const sibs = [...p.children].filter(c => c.nodeName === cur.nodeName);
        if (sibs.length > 1) sel += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
      }
      path.unshift(sel);
      const test = path.join(' > ');
      try { if (document.querySelectorAll(test).length === 1) return test; } catch (_) { }
      cur = cur.parentNode;
    }
    return path.join(' > ');
  }

  function convertRelativeSelector(sel, cardSel) {
    if (!sel || !cardSel || !sel.includes(cardSel)) return sel;
    let rest = sel.slice(sel.indexOf(cardSel) + cardSel.length).trim();
    rest = rest.replace(/^(?::nth-(?:of-type|child)\(\d+\))+/, '').trim();
    return rest.startsWith('>') ? rest.slice(1).trim() : (rest || sel);
  }

  function detectCardSelector(selecteurs) {
    if (!selecteurs || !selecteurs.length) return '.guest';
    const getAnc = el => {
      const anc = [];
      let cur = el.parentElement, d = 0;
      while (cur && cur !== document.body && d < 8) {
        const cls = typeof cur.className === 'string'
          ? cur.className.trim().split(/\s+/).filter(c => /^[a-zA-Z_][\w-]*$/.test(c) && !c.startsWith('__eq_'))
          : [];
        const sel = cur.tagName.toLowerCase() + (cls.length ? '.' + cls.join('.') : '');
        let count = 0;
        try { count = document.querySelectorAll(sel).length; } catch (_) { }
        anc.push({ sel, count });
        cur = cur.parentElement;
        d++;
      }
      return anc;
    };
    const all = selecteurs.map(s => {
      try { const el = document.querySelector(s); return el ? getAnc(el) : []; } catch (_) { return []; }
    });
    if (!all.length) return '.guest';
    for (const minCount of [20, 4, 2]) {
      for (const cand of all[0]) {
        if (cand.count >= minCount && all.slice(1).every(a => a.some(x => x.sel === cand.sel))) return cand.sel;
      }
    }
    return '.guest';
  }

  function detectGenericSelector(sel) {
    try {
      const el = document.querySelector(sel);
      if (!el) return null;
      const k = [...el.classList].filter(c => /^[a-zA-Z_][\w-]*$/.test(c) && !c.startsWith('__eq_'));
      const s = el.tagName.toLowerCase() + k.map(c => '.' + c).join('');
      return { sel: s, count: document.querySelectorAll(s).length };
    } catch (_) { return null; }
  }

  function optimizeGroupSelector(cardSel, relSel) {
    try {
      const card = cardSel ? document.querySelector(cardSel) : document;
      const el = (card || document).querySelector(relSel);
      if (!el || el.tagName.toLowerCase() !== 'img') return null;
      const p = el.parentElement;
      if (!p || p.querySelectorAll('img').length < 2) return null;
      const grp = relSel.split(' > ').slice(0, -1).join(' > ');
      return grp ? { selector: grp, type: 'group' } : null;
    } catch (_) { return null; }
  }

  function detectPageInfo(selT, selC, cardSel) {
    const t = document.querySelector(selT), c = document.querySelector(selC);
    if (!t || !c) return null;
    const ok = n => /^[a-zA-Z_][\w-]*$/.test(n) && !n.startsWith('__eq_');
    const genSel = el => el.tagName.toLowerCase() + [...el.classList].filter(ok).map(x => '.' + x).join('');
    const anc = new Set();
    let cur = t;
    while (cur && cur !== document.body) { anc.add(cur); cur = cur.parentElement; }
    let commun = null;
    cur = c;
    while (cur && cur !== document.body) { if (anc.has(cur)) { commun = cur; break; } cur = cur.parentElement; }
    if (!commun) return null;

    const tag = commun.tagName.toLowerCase(), cls = [...commun.classList].filter(ok);
    const blocs = [], seenSel = new Set();
    const push = s => {
      if (s && !seenSel.has(s)) {
        seenSel.add(s);
        try { blocs.push({ sel: s, count: document.querySelectorAll(s).length }); } catch (_) { }
      }
    };
    push(tag + cls.map(x => '.' + x).join(''));
    cls.forEach(x => push(tag + '.' + x));

    let tEff = t;
    if (!/\d/.test(t.innerText || '') && t.parentElement && t.parentElement !== commun && t.parentElement !== document.body) {
      const par = t.parentElement;
      if (!par.querySelector(cardSel) && (par.innerText || '').trim().length <= 80 && /\d/.test(par.innerText || '')) tEff = par;
    }
    const rel = (el, root) => {
      if (!el || el === root) return [];
      const pieces = full => {
        const out = [];
        let n = el;
        while (n && n !== root && n !== document.body) {
          const k = [...n.classList].filter(ok);
          out.unshift(n.tagName.toLowerCase() + (k.length ? '.' + (full ? k.join('.') : k[0]) : ''));
          n = n.parentElement;
        }
        return out;
      };
      const cands = [];
      for (const full of [true, false]) {
        const p = pieces(full);
        if (p.length) cands.push(p.join(' > '), p.join(' '), p[p.length - 1]);
      }
      return [...new Set(cands)].filter(s => { try { return root.querySelector(s) === el; } catch (_) { return false; } });
    };

    const validBlocs = blocs.filter(b => {
      if (b.count < 2) return false;
      try {
        const els = Array.from(document.querySelectorAll(b.sel));
        return els.every(el => el.querySelector(cardSel)) && !els.some((a, i) => els.some((x, j) => i !== j && a.contains(x)));
      } catch (_) { return false; }
    });
    const multi = validBlocs.sort((a, b) => b.count - a.count)[0] || blocs.find(b => b.count >= 2);
    if (multi) return { mode: 'wrapper', selector: multi.sel, count: multi.count, titres: [...new Set([...rel(tEff, commun), ...rel(t, commun)])], sepSel: null };

    for (const sc of [genSel(tEff), genSel(t)]) {
      if (!sc) continue;
      try {
        const nSep = commun.querySelectorAll(sc).length;
        if (nSep >= 2) return { mode: 'separator', selector: blocs[0].sel, count: nSep, titres: [], sepSel: sc };
      } catch (_) { }
    }
    const totalCards = commun.querySelectorAll(cardSel).length, ancC = [];
    let p = c.parentElement;
    while (p && p !== commun && p !== document.body) {
      const s = genSel(p);
      let cnt = 0, perBlock = 0;
      try { cnt = document.querySelectorAll(s).length; perBlock = p.querySelectorAll(cardSel).length; } catch (_) { }
      if (cnt >= 2 && perBlock >= 2 && perBlock < totalCards) ancC.push({ el: p, sel: s, count: cnt });
      p = p.parentElement;
    }
    if (ancC.length) {
      const ch = ancC[ancC.length - 1];
      return { mode: 'wrapper', selector: ch.sel, count: ch.count, titres: tEff && ch.el.contains(tEff) ? rel(tEff, ch.el) : [], sepSel: null };
    }
    return { mode: 'wrapper', selector: blocs[0].sel, count: blocs[0].count, titres: [...new Set([...rel(tEff, commun), ...rel(t, commun)])], sepSel: null };
  }

  function detectClueBlocInfo(selT, selC) {
    const t = document.querySelector(selT), c = document.querySelector(selC);
    if (!t || !c) return null;
    const anc = new Set();
    let cur = t;
    while (cur && cur !== document.body) { anc.add(cur); cur = cur.parentElement; }
    let commun = null;
    cur = c;
    while (cur && cur !== document.body) { if (anc.has(cur)) { commun = cur; break; } cur = cur.parentElement; }
    if (!commun) return null;
    const ok = n => /^[a-zA-Z_][\w-]*$/.test(n) && !n.startsWith('__eq_');
    const tag = commun.tagName.toLowerCase(), cls = [...commun.classList].filter(ok), blocs = [];
    const push = s => { try { blocs.push({ sel: s, count: document.querySelectorAll(s).length }); } catch (_) { } };
    push(tag + cls.map(x => '.' + x).join(''));
    cls.forEach(x => push(tag + '.' + x));
    const rel = el => {
      if (el === commun) return [];
      const pieces = full => {
        const out = [];
        let n = el;
        while (n && n !== commun) {
          const k = [...n.classList].filter(ok);
          out.unshift(n.tagName.toLowerCase() + (k.length ? '.' + (full ? k.join('.') : k[0]) : ''));
          n = n.parentElement;
        }
        return out;
      };
      const cands = [];
      for (const full of [true, false]) {
        const p = pieces(full);
        cands.push(p.join(' > '), p.join(' '), p[p.length - 1]);
      }
      return [...new Set(cands)].filter(s => { try { return commun.querySelector(s) === el; } catch (_) { return false; } });
    };
    return { blocs, titre: rel(t), contenu: rel(c) };
  }

  /* ================= LECTURE CARTES SUSPECTS ================= */
  function lireCartesDom({ cardSel, champs, pages, avecImages, garderLignes, fallbackText }) {
    const urlBg = cs => {
      const m = (cs.backgroundImage || '').match(/url\(["']?(.*?)["']?\)/);
      return (!m || !m[1] || m[1] === 'none' || m[1].startsWith('about:')) ? null : m[1];
    };
    const pseudoTxt = (el, pseudo) => {
      try {
        const c = getComputedStyle(el, pseudo).content;
        if (!c || c === 'none' || c === 'normal' || /counter\(/i.test(c)) return '';
        return c.replace(/^["']|["']$/g, '').trim();
      } catch (_) { return ''; }
    };
    const estVisibleCss = node => {
      if (!node || node === document) return true;
      try { const cs = getComputedStyle(node); return cs.display !== 'none' && cs.visibility !== 'hidden'; } catch (_) { return true; }
    };
    const lireTexte = (node, allowFb) => {
      if (!node) return '';
      let t = node.innerText || '';
      if (!t.trim() && allowFb && estVisibleCss(node)) t = node.textContent || '';
      return t;
    };
    const lireLabelPage = (root, titreCands) => {
      if (!root) return { label: '', num: null };
      let el = null;
      if (titreCands && titreCands.length) {
        for (const c of titreCands) { try { const e = root.querySelector(c); if (e) { el = e; break; } } catch (_) { } }
      } else if (root !== document) el = root;
      const ext = n => n ? [pseudoTxt(n, '::before'), lireTexte(n, true).trim(), pseudoTxt(n, '::after')].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() : '';
      let label = el ? ext(el) : '';
      if (el && !/\d/.test(label)) {
        const par = el.parentElement;
        if (par && par !== root && par !== document.body && !par.querySelector(cardSel)) {
          const pt = ext(par);
          if (pt && pt.length <= 80 && /\d/.test(pt)) label = pt;
        }
      }
      let num = null;
      const m = label.match(/\d+/);
      if (m) num = parseInt(m[0], 10);
      if (num === null) {
        for (const n of [el, root !== document ? root : null]) {
          if (!n) continue;
          const ds = n.dataset?.page || n.dataset?.pageNum || n.dataset?.num || n.dataset?.p;
          if (ds && /^\d+$/.test(String(ds).trim())) { num = parseInt(String(ds).trim(), 10); break; }
          const am = (n.getAttribute?.('aria-label') || '').match(/\d+/);
          if (am) { num = parseInt(am[0], 10); break; }
        }
      }
      return { label: label.slice(0, 80), num };
    };
    const lireCarte = (card, allowFb) => {
      let photo = null;
      const out = champs.map((f, i) => {
        let el = f.selector === ':self' ? card : null;
        if (!el) { try { el = card.querySelector(f.selector); } catch (_) { } }
        if (!el) return { type: f.type === 'group' ? 'group' : 'text', value: '', images: [] };
        const imgs = el.tagName === 'IMG' ? [el] : Array.from(el.querySelectorAll('img'));
        const raw = lireTexte(el, allowFb);
        const txt = garderLignes ? raw.trim() : raw.replace(/\s+/g, ' ').trim();
        if (avecImages && i === 0 && !photo && !txt) {
          if (imgs.length === 1) {
            const src = imgs[0].currentSrc || imgs[0].src || imgs[0].getAttribute('src');
            if (src && !src.startsWith('data:image/gif;base64,R0lGOD')) photo = { url: src, pos: null, size: null };
            return { type: 'photo' };
          }
          const cs = getComputedStyle(el), u = urlBg(cs);
          if (imgs.length === 0) { if (u) photo = { url: u, pos: cs.backgroundPosition, size: cs.backgroundSize }; return { type: 'photo' }; }
        }
        if (f.type === 'group' || imgs.length > 1) return { type: 'group', images: imgs.map(x => x.getAttribute('src')).filter(Boolean) };
        if (imgs.length === 1 && !txt) return { type: 'image', value: imgs[0].getAttribute('src') };
        return { type: 'text', value: txt };
      });
      if (avecImages && (!photo || !photo.url)) {
        const ph = card.querySelector('.ph');
        if (ph) {
          const imgPh = ph.querySelector('img');
          if (imgPh && (imgPh.currentSrc || imgPh.src)) photo = { url: imgPh.currentSrc || imgPh.src, pos: null, size: null };
          else { const cs = getComputedStyle(ph), u = urlBg(cs); if (u) photo = { url: u, pos: cs.backgroundPosition, size: cs.backgroundSize }; }
        }
      }
      return { champs: out, photo };
    };

    const cardIndexMap = new Map();
    const allCards = Array.from(document.querySelectorAll(cardSel));
    allCards.forEach((c, idx) => cardIndexMap.set(c, idx));
    const res = [];
    const pushCard = (card, label, num, pidx, k, prevTop, allowFb) => {
      const r = lireCarte(card, allowFb);
      if (garderLignes) {
        const rc = card.getBoundingClientRect();
        r.debut_ligne = rc.height > 0 ? (prevTop === null || Math.abs(rc.top - prevTop) > Math.max(rc.height, 1) * 0.5) : (k === 0);
        if (rc.height > 0) prevTop = rc.top;
      } else r.debut_ligne = false;
      r.page = label; r.pageDataNum = num; r.pageIdx = pidx; r.pos = k;
      r.cardIndex = cardIndexMap.has(card) ? cardIndexMap.get(card) : -1;
      res.push(r);
      return prevTop;
    };

    if (pages && pages.mode === 'separator' && pages.sepSel) {
      const cont = pages.selector ? (document.querySelector(pages.selector) || document) : document;
      const contOk = estVisibleCss(cont);
      let curIdx = -1, curLabel = '', curNum = null, k = 0, prevTop = null;
      for (const node of cont.querySelectorAll(`${pages.sepSel}, ${cardSel}`)) {
        if (node.matches(pages.sepSel)) {
          curIdx++;
          const info = lireLabelPage(node, null);
          curLabel = info.label; curNum = info.num; k = 0; prevTop = null;
        } else if (node.matches(cardSel)) {
          if (curIdx < 0) curIdx = 0;
          prevTop = pushCard(node, curLabel, curNum, curIdx, k++, prevTop, Boolean(fallbackText && contOk));
        }
      }
      return { items: res, totalDom: allCards.length };
    }

    const blocs = (pages && pages.selector)
      ? Array.from(document.querySelectorAll(pages.selector)).map((b, i) => {
        const info = lireLabelPage(b, pages.titres || []);
        return { root: b, label: info.label, num: info.num, idx: i, visibleCss: estVisibleCss(b) };
      })
      : [{ root: document, label: null, num: null, idx: 0, visibleCss: true }];

    blocs.forEach(b => {
      let k = 0, prevTop = null;
      const allowFb = Boolean(fallbackText && b.visibleCss);
      b.root.querySelectorAll(cardSel).forEach(card => {
        prevTop = pushCard(card, b.label, b.num, b.idx, k++, prevTop, allowFb);
      });
    });
    return { items: res, totalDom: allCards.length };
  }

  function cleTexte(champsLus) {
    return champsLus.filter(c => c.type === 'text' && c.value).map(c => c.value).join(' | ');
  }

  function inferTextFieldLabel(val, nText, idx, used) {
    const raw = String(val || '').trim();
    const pick = cand => {
      if (cand && !used.has(cand)) { used.add(cand); return cand; }
      const fb = `champ_${idx + 1}`;
      used.add(fb);
      return fb;
    };
    if (nText === 0) return pick('nom');
    if (nText === 1) return pick('atelier');
    if (nText === 2) return pick('poste');
    if (/^\s*anciennet[eé]\b/i.test(raw) || /^\s*\d{1,2}\s*(?:ans?|ann[eé]es?)\s*$/i.test(raw)) return pick('anciennete');
    if (/^\s*\d+(?:[.,]\d+)?\s*(?:cm|mm|m)\b\s*$/i.test(raw) || /^\s*taille\b/i.test(raw)) return pick('taille');
    if (/^\s*code\s*[:\-]/i.test(raw)) return pick('code');
    return pick(`champ_${idx + 1}`);
  }

  function attribuerLabels(champsLus) {
    const labels = [];
    const used = new Set();
    let nText = 0, nGrp = 0;
    champsLus.forEach((c, i) => {
      if (c.type === 'photo') labels.push('photo');
      else if (c.type === 'group') { nGrp++; labels.push(nGrp === 1 ? 'badges' : `badges_${nGrp}`); }
      else if (c.type === 'image') labels.push(`image_${i + 1}`);
      else { labels.push(inferTextFieldLabel(c.value, nText, i, used)); nText++; }
    });
    return labels;
  }

  function aligner(ordre, visibles) {
    const n = ordre.length, k = visibles.length;
    if (!k || !n) return 0;
    // Chemin rapide (scroll infini append-only) : ordre[0..n-1] === visibles[0..n-1]
    if (k >= n && ordre[0] === visibles[0] && ordre[n - 1] === visibles[n - 1]) {
      let ok = true;
      for (let i = 1; i < n - 1; i++) {
        if (ordre[i] !== visibles[i]) { ok = false; break; }
      }
      if (ok) return n;
    }
    const first = visibles[0];
    const last = visibles[k - 1];
    // Vérifie si visibles est déjà entièrement contenu dans ordre (en commençant par la fin)
    if (k <= n) {
      for (let i = n - k; i >= 0; i--) {
        if (ordre[i] === first && ordre[i + k - 1] === last) {
          let ok = true;
          for (let j = 1; j < k - 1; j++) {
            if (ordre[i + j] !== visibles[j]) { ok = false; break; }
          }
          if (ok) return k;
        }
      }
    }
    // Chevauchement fenêtre glissante (scroll virtuel)
    const maxM = Math.min(n, k);
    for (let m = maxM; m > 0; m--) {
      if (ordre[n - m] !== first || ordre[n - 1] !== visibles[m - 1]) continue;
      let ok = true;
      for (let j = 1; j < m - 1; j++) {
        if (ordre[n - m + j] !== visibles[j]) { ok = false; break; }
      }
      if (ok) return m;
    }
    return 0;
  }

  function construireMetaPages(itemsValides, pages) {
    if (!pages) return false;
    const pageNums = new Map();
    for (const it of itemsValides) {
      if (!pageNums.has(it.pageIdx)) pageNums.set(it.pageIdx, it.pageDataNum);
    }
    const vals = [...pageNums.values()].filter(v => v != null);
    return vals.length > 0 && vals.length === pageNums.size && new Set(vals).size === vals.length;
  }

  function isExtUiEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === '__eq_panel' || el.id === '__eq_fab' || el.id === '__eqt_hud') return true;
    if (panelEl && panelEl.contains(el)) return true;
    return !!(el.closest && el.closest('#__eq_panel, #__eq_fab, #__eqt_hud'));
  }

  function instantScrollTo(el, top) {
    if (!el) return;
    const y = Math.max(0, top);
    try {
      el.scrollTo({ top: y, behavior: 'instant' });
    } catch (_) {
      el.scrollTop = y;
    }
    if (Math.abs((el.scrollTop || 0) - y) > 2) {
      try { el.scrollTop = y; } catch (_) { }
    }
  }

  function dispatchScrollSignals(scrollables, cards, deltaY) {
    const sent = new Set();
    const fireOn = target => {
      if (!target || sent.has(target)) return;
      sent.add(target);
      try { target.dispatchEvent(new Event('scroll', { bubbles: false })); } catch (_) { }
    };
    for (const el of scrollables) fireOn(el);
    fireOn(document);
    fireOn(window);
    const wheelTarget = (cards && cards.length ? cards[cards.length - 1].parentElement : null) || scrollables[0] || document.scrollingElement || document.body;
    if (wheelTarget && !isExtUiEl(wheelTarget)) {
      try {
        wheelTarget.dispatchEvent(new WheelEvent('wheel', {
          deltaY: deltaY === 0 ? 600 : (deltaY || 600),
          deltaMode: 0,
          bubbles: true,
          cancelable: true
        }));
      } catch (_) { }
    }
  }

  function collectAllScrollables(cardSel) {
    const seen = new Set();
    const list = [];
    const add = el => {
      if (el && !isExtUiEl(el) && !seen.has(el) && (el.scrollHeight || 0) > (el.clientHeight || 0) + 2) {
        seen.add(el);
        list.push(el);
      }
    };
    const cards = cardSel ? document.querySelectorAll(cardSel) : [];
    const sampleCard = cards.length ? cards[cards.length - 1] : null;
    let cur = sampleCard;
    while (cur && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      if (/(auto|scroll|overlay)/i.test(cs.overflowY || '') || cur.scrollHeight > cur.clientHeight + 5) add(cur);
      cur = cur.parentElement;
    }
    [document.scrollingElement, document.documentElement, document.body, document.querySelector('.screen'), document.querySelector('main')].forEach(add);
    try {
      for (const el of document.querySelectorAll('*')) {
        if (isExtUiEl(el)) continue;
        if (el.scrollHeight > el.clientHeight + 8 && (el.scrollTop > 0 || (cardSel && el.querySelector(cardSel)))) {
          const cs = getComputedStyle(el);
          if (/(auto|scroll|overlay)/i.test(cs.overflowY || '') || el === document.scrollingElement) add(el);
        }
      }
    } catch (_) { }
    return list;
  }

  function isBtnClickable(b, cardSel) {
    if (!b || isExtUiEl(b)) return false;
    if (cardSel && (b.matches(cardSel) || b.closest(cardSel))) return false;
    if (b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
    const cs = getComputedStyle(b);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
    const r = b.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  }

  function findLoadMoreOrNextButton(cardSel, allowPagination) {
    const btns = Array.from(document.querySelectorAll('button, [role="button"], a'));
    const denyRe = /(?:indice|coup\s*de\s*pouce|masquer|fermer|retour|pr[eé]c[eé]dent|prev(?:ious)?|annuler|valider|soumettre|menu|aide|trier|filtrer|rechercher|connexion|d[eé]connexion|accueil|home|partager|param[eè]tre)/i;

    // 1. Boutons "Charger plus" / "Voir plus" / "Afficher la suite" / "Tout afficher"
    const loadMoreRe = /\b(?:charger\s+(?:plus|la\s+suite|d['’]autres|les?\s+\d+)|voir\s+(?:plus|la\s+suite|tout|tous\s+les\s+suspects|les?\s+\d+)|afficher\s+(?:plus|la\s+suite|tout|tous|les?\s+\d+)|(?:les?\s+)?\d+\s+(?:suivants?|restants?)|plus\s+de\s+suspects|load\s+more|show\s+more|see\s+more)\b|^\s*(?:suite|\+\s*\d+)\s*$/i;
    for (const b of btns) {
      if (!isBtnClickable(b, cardSel)) continue;
      const txt = normTxt(b.innerText || b.textContent || '');
      const aria = normTxt(b.getAttribute('aria-label') || b.getAttribute('title') || '');
      const combined = `${txt} ${aria}`.trim();
      if (!combined || combined.length > 90 || denyRe.test(combined)) continue;
      if (loadMoreRe.test(txt) || loadMoreRe.test(aria)) {
        return { el: b, kind: 'load-more', label: txt || aria };
      }
    }
    if (!allowPagination) return null;

    // 2. Boutons de pagination "Suivant" / "Page suivante" / "›" / "»"
    const nextRe = /^(?:page\s+suivante|suivant(?:e)?|next(?:\s+page)?|[›»→>]+)$/i;
    for (const b of btns) {
      if (!isBtnClickable(b, cardSel)) continue;
      const txt = normTxt(b.innerText || b.textContent || '');
      const aria = normTxt(b.getAttribute('aria-label') || b.getAttribute('title') || '');
      if (denyRe.test(`${txt} ${aria}`)) continue;
      if (nextRe.test(txt) || nextRe.test(aria) || /\b(?:page\s+suivante|next\s+page)\b/i.test(aria)) {
        return { el: b, kind: 'next-page', label: txt || aria };
      }
    }

    // 3. Pagination numérotée : trouver la page active (p) et cliquer sur p + 1
    const activeSelectors = '[aria-current="page"], .active, .current, .is-active, .selected';
    const actives = Array.from(document.querySelectorAll(activeSelectors)).filter(el => !isExtUiEl(el));
    for (const act of actives) {
      const nTxt = normTxt(act.innerText || act.textContent || '');
      if (!/^\d+$/.test(nTxt)) continue;
      const curNum = parseInt(nTxt, 10);
      const nav = act.closest('nav, [role="navigation"], [class*="pag"], [class*="pager"], [class*="pages"]');
      if (!nav || isExtUiEl(nav)) continue;
      const nextBtn = Array.from(nav.querySelectorAll('button, [role="button"], a')).find(b =>
        isBtnClickable(b, cardSel) && normTxt(b.innerText || b.textContent || '') === String(curNum + 1)
      );
      if (nextBtn) return { el: nextBtn, kind: 'next-page', label: `page ${curNum + 1}` };
    }
    return null;
  }

  function findBottomSentinel(cardSel, cards) {
    if (!cards || !cards.length) return null;
    const lastCard = cards[cards.length - 1];
    const candidates = [
      lastCard.nextElementSibling,
      lastCard.parentElement && lastCard.parentElement.nextElementSibling,
      lastCard.parentElement && lastCard.parentElement.parentElement && lastCard.parentElement.parentElement.nextElementSibling
    ].filter(el => el && !isExtUiEl(el) && !el.matches(cardSel));
    for (const c of candidates) {
      const cs = getComputedStyle(c);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      return c;
    }
    const named = document.querySelector('[class*="sentinel"], [class*="loader"], [class*="load-more"], [class*="infinite"], [id*="sentinel"], [data-sentinel]');
    if (named && !isExtUiEl(named) && (!cardSel || !named.matches(cardSel))) return named;
    return null;
  }

  async function revenirHautSuspects(cardSel) {
    const resetTopOnce = () => {
      for (const s of collectAllScrollables(cardSel)) {
        if (s.scrollTop > 0) instantScrollTo(s, 0);
      }
      try {
        for (const el of document.querySelectorAll('*')) {
          if (el.scrollTop > 0 && !isExtUiEl(el)) instantScrollTo(el, 0);
        }
      } catch (_) { }
      try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { window.scrollTo(0, 0); }
    };
    resetTopOnce();
    await sleep(400);
    resetTopOnce();
    await sleep(300);
    const firstCard = cardSel ? document.querySelector(cardSel) : null;
    if (firstCard) {
      const r = firstCard.getBoundingClientRect();
      if (r.top > window.innerHeight * 0.7 || r.bottom < 0) {
        try { firstCard.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' }); }
        catch (_) { firstCard.scrollIntoView({ block: 'start', inline: 'nearest' }); }
        await sleep(250);
      }
    }
  }

  async function scrollRobuste(cardSel, noNew, lastCardIdx, opts) {
    const disablePagination = !!(opts && opts.disablePagination);
    const cards = document.querySelectorAll(cardSel);
    const totalCards = cards.length;
    const scrollables = collectAllScrollables(cardSel);

    // Si des cartes existent déjà dans le DOM après la dernière lue : avancer vers elles sans reculer
    if (lastCardIdx >= 0 && lastCardIdx + 1 < totalCards) {
      const targetIdx = noNew === 0
        ? Math.min(totalCards - 1, Math.max(0, lastCardIdx))
        : Math.min(totalCards - 1, lastCardIdx + (noNew >= 2 ? 12 : 1));
      const target = cards[targetIdx];
      if (target) {
        try { target.scrollIntoView({ block: noNew >= 2 ? 'center' : 'start', inline: 'nearest', behavior: 'instant' }); }
        catch (_) { target.scrollIntoView({ block: noNew >= 2 ? 'center' : 'start', inline: 'nearest' }); }
        dispatchScrollSignals(scrollables, cards, 500);
        return { mode: 'dom-target', clicked: null };
      }
    }

    const lastCard = cards.length ? cards[cards.length - 1] : null;
    let step = 650;

    // Bouton "Charger plus" (dès noNew >= 1) ou pagination "Suivant" (dès noNew >= 2)
    if (noNew >= 1) {
      const actionBtn = findLoadMoreOrNextButton(cardSel, noNew >= 2 && !disablePagination);
      if (actionBtn && actionBtn.el) {
        try { actionBtn.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); }
        catch (_) { actionBtn.el.scrollIntoView({ block: 'center', inline: 'nearest' }); }
        await sleep(120);
        try { actionBtn.el.click(); } catch (_) { }
        return { mode: 'button', clicked: actionBtn.kind, label: actionBtn.label };
      }
    }

    if (noNew >= 2) {
      // Vrai aller-retour asynchrone (pour relancer les IntersectionObserver / listeners de scroll)
      for (const el of scrollables) {
        const ch = el.clientHeight || window.innerHeight || 800;
        const backTop = Math.max(0, el.scrollHeight - ch - Math.max(320, Math.floor(ch * 0.7)));
        instantScrollTo(el, backTop);
      }
      dispatchScrollSignals(scrollables, cards, -500);
      await sleep(180);
    }

    for (const el of scrollables) {
      const ch = el.clientHeight || window.innerHeight || 800;
      step = Math.max(400, Math.floor(ch * 0.8));
      if (noNew >= 1) {
        instantScrollTo(el, el.scrollHeight);
      } else {
        instantScrollTo(el, Math.min(el.scrollHeight, el.scrollTop + step));
      }
    }

    if (noNew >= 1) {
      if (lastCard) {
        try { lastCard.scrollIntoView({ block: 'end', inline: 'nearest', behavior: 'instant' }); }
        catch (_) { lastCard.scrollIntoView({ block: 'end' }); }
      }
      const sentinel = findBottomSentinel(cardSel, cards);
      if (sentinel) {
        try { sentinel.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); }
        catch (_) { sentinel.scrollIntoView({ block: 'center' }); }
      }
    }

    try {
      const winTarget = noNew >= 1
        ? (document.documentElement.scrollHeight || document.body.scrollHeight || 0)
        : (window.scrollY + step);
      window.scrollTo({ top: winTarget, behavior: 'instant' });
    } catch (_) {
      window.scrollBy(0, step);
    }

    dispatchScrollSignals(scrollables, cards, step);

    if (noNew >= 5) {
      const keyTarget = scrollables[0] || document.activeElement || document.body;
      try {
        keyTarget.dispatchEvent(new KeyboardEvent('keydown', { key: noNew % 2 ? 'End' : 'PageDown', code: noNew % 2 ? 'End' : 'PageDown', bubbles: true }));
      } catch (_) { }
    }
    return { mode: 'scroll', clicked: null };
  }

  /* ================= INDICES & COUPS DE POUCE ================= */
  function findSafeHeaderChild(bloc, titleEl, extraProtect = []) {
    if (!bloc || !titleEl) return null;
    let c = titleEl;
    while (c.parentElement && c.parentElement !== bloc) {
      const par = c.parentElement;
      const hasProtected = extraProtect.some(p => p && par.contains(p) && !titleEl.contains(p));
      const hasVis = Array.from(par.querySelectorAll('img, canvas')).some(n => !titleEl.contains(n));
      const hasLargeSvg = Array.from(par.querySelectorAll('svg')).some(n => {
        if (titleEl.contains(n) || n.closest('button,[role=button]')) return false;
        const r = n.getBoundingClientRect();
        return r.width >= 16 && r.height >= 16;
      });
      const hasCdpBtn = Array.from(par.querySelectorAll('button,[role=button],summary,a')).some(b =>
        !titleEl.contains(b) && /coup\s*de\s*pouce|aide|hint|help/i.test(normTxt(b.innerText || b.textContent || b.getAttribute('aria-label') || ''))
      );
      if (hasProtected || hasVis || hasLargeSvg || hasCdpBtn) break;
      c = par;
    }
    return c;
  }

  function preparerCdpBloc(blocSel, bi, titreCands, contenuCands = []) {
    const firstEl = (r, cands) => { for (const c of cands) { try { const e = r.querySelector(c); if (e) return e; } catch (_) { } } return null; };
    const allEl = (r, cands) => { for (const c of cands) { try { const l = r.querySelectorAll(c); if (l.length) return Array.from(l); } catch (_) { } } return []; };
    const isVisible = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
      const rc = el.getBoundingClientRect();
      return rc.width > 0 && rc.height > 0;
    };
    const bloc = document.querySelectorAll(blocSel)[bi];
    if (!bloc) return { status: 'missing' };

    for (const el of [bloc, ...Array.from(bloc.querySelectorAll('*'))]) {
      el.removeAttribute('data-extract-cdp-btn'); el.removeAttribute('data-extract-pre-cdp');
      el.removeAttribute('data-extract-cdp-box'); el.removeAttribute('data-extract-cdp-part');
    }
    const titleEl = firstEl(bloc, titreCands);
    const mainParas = allEl(bloc, contenuCands);
    const headerChild = findSafeHeaderChild(bloc, titleEl, mainParas);

    const clickables = Array.from(bloc.querySelectorAll('button, [role="button"], summary, a'));
    const isCdpLbl = t => /^(?:💡\s*)?coup\s+de\s+pouce(?:\s*\d*)?(?:\s*[:\-–—])?$/i.test(t);
    const hasHideBtn = clickables.some(b =>
      b !== bloc && !(headerChild && headerChild.contains(b)) && isVisible(b) &&
      /^(?:✕\s*)?(masquer|cacher|fermer|réduire)(?:\s+le\s+coup\s+de\s+pouce)?$/i.test(normTxt(b.innerText || b.textContent))
    );

    const btn = clickables.find(b => {
      if (b === bloc || (headerChild && headerChild.contains(b)) || !isVisible(b)) return false;
      if (b.getAttribute('aria-expanded') === 'true') return false;
      const det = b.tagName === 'SUMMARY' ? b.closest('details') : null;
      if (det && det.open) return false;
      const cls = typeof b.className === 'string' ? b.className : '';
      const act = b.getAttribute('data-act') || '';
      if (/c2col|clueColor|c2vb|chkAsk/i.test(cls) || /clueColor|clueSel|chkAsk/i.test(act)) return false;
      const t = normTxt(b.innerText || b.textContent);
      const aria = normTxt(b.getAttribute('aria-label') || b.getAttribute('title') || '');
      if (/^(masquer|cacher|fermer|réduire|hide|cliquer pour surligner|✓?\s*surligneur actif|\d+)$/i.test(t)) return false;
      if (/^(?:💡\s*)?(?:voir\s+(?:le\s+)?|afficher\s+(?:le\s+)?|ouvrir\s+(?:le\s+)?)?coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t)) return true;
      if (/coup\s+d['e]\s*pouce/i.test(t) && t.length <= 50 && !/masquer|cacher|fermer|réduire/i.test(t)) return true;
      if (/coup\s+d['e]\s*pouce|aide/i.test(aria) && !/masquer|cacher|fermer|réduire/i.test(aria)) return true;
      if (det && !det.open && /(?:coup|pouce|aide|hint|help)/i.test(t)) return true;
      return /^help|cdp|aide$/i.test(act) || (/c2hb|help|pouce|hint|cdp/i.test(cls) && !/\d/.test(t) && (t === '' || /coup|pouce|aide|hint|help|\?|💡/i.test(t)));
    });

    const hasOpenLabel = Array.from(bloc.querySelectorAll('*')).some(el => {
      if ((headerChild && headerChild.contains(el)) || !isVisible(el)) return false;
      const cb = el.closest('button, [role="button"], summary, a');
      if (cb && cb !== bloc) return false;
      if (el.querySelector('button, [role="button"], summary, a')) return false;
      const t = normTxt(el.innerText || el.textContent);
      if (!isCdpLbl(t)) return false;
      return !Array.from(el.children).some(ch => isCdpLbl(normTxt(ch.innerText || ch.textContent)));
    });
    if (hasHideBtn || (!btn && hasOpenLabel)) return { status: 'already_open' };
    if (!btn) return { status: 'none' };

    btn.setAttribute('data-extract-cdp-btn', String(bi));
    for (const node of bloc.querySelectorAll('*')) {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) node.setAttribute('data-extract-pre-cdp', String(bi));
    }
    return { status: 'to_click', btn };
  }

  function marquerCdpBloc(blocSel, bi, titreCands, contenuCands) {
    const firstEl = (r, cands) => { for (const c of cands) { try { const e = r.querySelector(c); if (e) return e; } catch (_) { } } return null; };
    const allEl = (r, cands) => { for (const c of cands) { try { const l = r.querySelectorAll(c); if (l.length) return Array.from(l); } catch (_) { } } return []; };
    const isVisible = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
      const rc = el.getBoundingClientRect();
      return rc.width > 0 && rc.height > 0;
    };
    const bloc = document.querySelectorAll(blocSel)[bi];
    if (!bloc) return false;

    const titleEl = firstEl(bloc, titreCands);
    const allParas = allEl(bloc, contenuCands);
    const preParas = allParas.filter(p => p.hasAttribute('data-extract-pre-cdp'));
    const mainParas = preParas.length ? preParas : (allParas.length ? [allParas[0]] : []);
    const headerChild = findSafeHeaderChild(bloc, titleEl, mainParas);

    const isSafe = cand => {
      if (!cand || cand === bloc || !bloc.contains(cand)) return false;
      if (headerChild && (cand === headerChild || headerChild.contains(cand) || cand.contains(headerChild))) return false;
      if (titleEl && (cand === titleEl || cand.contains(titleEl))) return false;
      if (mainParas.some(p => cand === p || cand.contains(p))) return false;
      const btns = Array.from(cand.querySelectorAll('button, [role="button"]'));
      return !btns.some(b => /c2col|clueColor|c2vb|chkAsk/i.test(b.className || '') || /clueColor|chkAsk/i.test(b.getAttribute('data-act') || '') || /^\s*\d+\s*$/.test(b.innerText || ''));
    };

    const isCdpLbl = t => /^(?:💡\s*)?coup\s+de\s+pouce(?:\s*\d*)?(?:\s*[:\-–—])?$/i.test(t);
    let cdpBox = null;
    const cdpHeading = Array.from(bloc.querySelectorAll('*')).find(el => {
      if ((headerChild && headerChild.contains(el)) || !isVisible(el)) return false;
      const cb = el.closest('button, [role="button"], summary, a');
      if (cb && cb !== bloc) return false;
      if (el.querySelector('button, [role="button"], summary, a')) return false;
      const t = normTxt(el.innerText || el.textContent);
      if (!isCdpLbl(t)) return false;
      return !Array.from(el.children).some(ch => isCdpLbl(normTxt(ch.innerText || ch.textContent)));
    });
    const hideBtn = Array.from(bloc.querySelectorAll('button, [role="button"], summary, a')).find(b =>
      b !== bloc && !(headerChild && headerChild.contains(b)) && isVisible(b) &&
      /^(?:✕\s*)?(masquer|cacher|fermer|réduire)(?:\s+le\s+coup\s+de\s+pouce)?$/i.test(normTxt(b.innerText || b.textContent))
    );

    if (cdpHeading && hideBtn) {
      let cur = cdpHeading;
      while (cur && cur !== bloc) { if (cur.contains(hideBtn) && isSafe(cur)) { cdpBox = cur; break; } cur = cur.parentElement; }
    }
    if (!cdpBox && cdpHeading) {
      let cur = cdpHeading;
      while (cur?.parentElement && cur.parentElement !== bloc && isSafe(cur.parentElement)) cur = cur.parentElement;
      if (isSafe(cur) && cur !== cdpHeading) cdpBox = cur;
    }
    if (!cdpBox && hideBtn) {
      let cur = hideBtn;
      while (cur?.parentElement && cur.parentElement !== bloc && isSafe(cur.parentElement)) cur = cur.parentElement;
      if (isSafe(cur) && cur !== hideBtn) cdpBox = cur;
    }

    let found = false;
    if (!cdpBox && bloc.querySelector(`[data-extract-pre-cdp="${bi}"]`)) {
      const topNew = Array.from(bloc.querySelectorAll('*')).filter(el =>
        !el.hasAttribute('data-extract-pre-cdp') && isVisible(el) && !(headerChild && headerChild.contains(el)) &&
        (el.parentElement === bloc || el.parentElement?.hasAttribute('data-extract-pre-cdp'))
      ).filter(isSafe);
      if (topNew.length === 1) cdpBox = topNew[0];
      else if (topNew.length > 1) {
        const p0 = topNew[0].parentElement;
        if (p0 && topNew.every(el => el.parentElement === p0) && isSafe(p0)) cdpBox = p0;
        else { topNew.forEach(el => el.setAttribute('data-extract-cdp-part', String(bi))); found = true; }
      }
    }
    if (cdpBox) { cdpBox.setAttribute('data-extract-cdp-box', String(bi)); found = true; }
    bloc.querySelectorAll('[data-extract-cdp-btn],[data-extract-pre-cdp]').forEach(el => {
      el.removeAttribute('data-extract-cdp-btn'); el.removeAttribute('data-extract-pre-cdp');
    });
    return found;
  }

  async function lireIndiceBloc(blocSel, bi, titreCands, contenuCands) {
    const firstEl = (r, cands) => { for (const c of cands) { try { const e = r.querySelector(c); if (e) return e; } catch (_) { } } return null; };
    const allEl = (r, cands) => { for (const c of cands) { try { const l = r.querySelectorAll(c); if (l.length) return Array.from(l); } catch (_) { } } return []; };
    const urlBg = cs => {
      const m = (cs.backgroundImage || '').match(/url\(["']?(.*?)["']?\)/);
      return (!m || !m[1] || m[1] === 'none' || m[1].startsWith('about:')) ? null : m[1];
    };
    const bloc = document.querySelectorAll(blocSel)[bi];
    if (!bloc) return null;

    for (const el of [bloc, ...Array.from(bloc.querySelectorAll('*'))]) {
      el.removeAttribute('data-extract-ind-visuel'); el.removeAttribute('data-extract-ind-item');
      el.removeAttribute('data-extract-cdp-visuel'); el.removeAttribute('data-extract-cdp-item');
    }
    const titleEl = firstEl(bloc, titreCands);
    const cdpBox = bloc.querySelector('[data-extract-cdp-box]');
    const cdpParts = cdpBox ? [] : Array.from(bloc.querySelectorAll('[data-extract-cdp-part]'));
    const cdpRoots = cdpBox ? [cdpBox] : cdpParts;
    const dansCdp = el => Boolean(el && ((cdpBox && (el === cdpBox || cdpBox.contains(el))) || cdpParts.some(p => el === p || p.contains(el))));

    const mainParas = allEl(bloc, contenuCands).filter(p => !dansCdp(p));
    const paras = mainParas.map(p => (p.innerText || '').trim()).filter(Boolean);
    let titre = titleEl ? normTxt(titleEl.innerText) : '';
    if (!titre) { const m = (bloc.innerText || '').match(/INDICE\s*\d+/i); titre = m ? m[0] : ''; }

    const headerChild = findSafeHeaderChild(bloc, titleEl, [...mainParas, ...cdpRoots]);

    const estCache = el => {
      if (!el || el === document.body) return false;
      const cs = getComputedStyle(el);
      return cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0;
    };
    const extraireLignesLive = (root, { skipSelector, skipSet } = {}) => {
      const isIgn = el => {
        let cur = el;
        while (cur && cur !== root && cur !== document.body) {
          if ((skipSet && skipSet.has(cur)) || (skipSelector && cur.matches?.(skipSelector)) || estCache(cur)) return true;
          cur = cur.parentElement;
        }
        return false;
      };
      const lines = [];
      let buf = '';
      const flush = () => { const s = buf.replace(/\s+/g, ' ').trim(); if (s) lines.push(s); buf = ''; };
      const walk = n => {
        if (!n) return;
        if (n.nodeType === Node.TEXT_NODE) { if (!isIgn(n.parentElement)) buf += n.nodeValue || ''; return; }
        if (n.nodeType !== Node.ELEMENT_NODE) return;
        if (n !== root && ((skipSet && skipSet.has(n)) || (skipSelector && n.matches(skipSelector)) || estCache(n))) return;
        if (n.tagName === 'BR') { flush(); return; }
        const blk = n !== root && (/^(P|DIV|LI|TR|H[1-6]|SECTION|ARTICLE|HEADER|FOOTER|BLOCKQUOTE|DT|DD|FIGCAPTION)$/.test(n.tagName)
          || /^(block|flex|grid|table|list-item)/.test(getComputedStyle(n).display || ''));
        if (blk) flush();
        for (const ch of n.childNodes) walk(ch);
        if (blk) flush();
      };
      walk(root); flush();
      return lines;
    };
    const estBoiteDistincte = (el, ref1, ref2) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      const hb = ['Top', 'Right', 'Bottom', 'Left'].some(s => (parseFloat(cs[`border${s}Width`] || '0') || 0) >= 1 && cs[`border${s}Style`] !== 'none');
      const bg = cs.backgroundColor;
      return hb || (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && bg !== ref1 && bg !== ref2);
    };

    const collecterVisuels = async (roots, stopRoot, ignorerFn, visAttr, itemAttr, tagName, interditsArr, estCdp) => {
      const visuals = [], seen = new Set(), interditsSet = new Set((interditsArr || []).filter(Boolean));
      const blocBg = getComputedStyle(bloc).backgroundColor, stopBg = stopRoot ? getComputedStyle(stopRoot).backgroundColor : '';
      for (const root of roots) {
        for (const img of (root.tagName === 'IMG' ? [root] : Array.from(root.querySelectorAll('img')))) {
          if (ignorerFn(img) || seen.has(img)) continue;
          const url = img.currentSrc || img.src || img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || '';
          if (url && !url.startsWith('data:image/gif;base64,R0lGOD')) {
            seen.add(img);
            visuals.push({ node: img, kind: 'img', url, pos: null, size: null });
          }
        }
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
          if (ignorerFn(el) || seen.has(el)) continue;
          if (el.tagName === 'SVG' || el.tagName === 'svg') {
            const rc = el.getBoundingClientRect(), btn = el.closest('button,[role=button]');
            if (rc.width >= 16 && rc.height >= 16 && (!btn || btn === bloc)) {
              seen.add(el);
              visuals.push({ node: el, kind: 'svg', url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el)), pos: null, size: null });
            }
            continue;
          }
          if (el.tagName === 'CANVAS') {
            const rc = el.getBoundingClientRect();
            if (rc.width >= 16 && rc.height >= 16) { try { seen.add(el); visuals.push({ node: el, kind: 'canvas', url: el.toDataURL('image/png'), pos: null, size: null }); } catch (_) { } }
            continue;
          }
          for (const ps of [null, '::before', '::after']) {
            const cs = ps ? getComputedStyle(el, ps) : getComputedStyle(el), u = urlBg(cs);
            if (u) {
              const rc = el.getBoundingClientRect();
              if (rc.width >= 14 && rc.height >= 14) {
                seen.add(el);
                visuals.push({
                  node: el,
                  kind: 'bg',
                  url: u,
                  pos: (cs.backgroundPosition || '').split(',')[0].trim(),
                  size: (cs.backgroundSize || '').split(',')[0].trim()
                });
                break;
              }
            }
          }
        }
      }

      const images = [], itemBoxes = [];
      for (const v of visuals) {
        let op = 1, bw = 0, el = v.node;
        const filtre = [];
        while (el && el !== stopRoot) {
          const cs = getComputedStyle(el);
          op *= parseFloat(cs.opacity || '1');
          if (cs.filter && cs.filter !== 'none') filtre.push(cs.filter);
          bw = Math.max(bw, parseFloat(cs.borderTopWidth || '0') || 0);
          el = el.parentElement;
        }
        const nRect = v.node.getBoundingClientRect ? v.node.getBoundingClientRect() : { width: 0, height: 0, left: 0, top: 0 };
        let clippedBox = null;
        let isCroppedImg = false;
        if (v.kind === 'img' && nRect.width > 0 && nRect.height > 0) {
          const ics = getComputedStyle(v.node);
          const objFit = (ics.objectFit || '').toLowerCase();
          const clipPath = (ics.clipPath || '').toLowerCase();
          const nw = v.node.naturalWidth || 0;
          const nh = v.node.naturalHeight || 0;
          const ratioMismatch = nw > 0 && nh > 0 && Math.abs((nw / nh) - (nRect.width / nRect.height)) > 0.15;
          if ((objFit && objFit !== 'fill' && objFit !== 'contain' && ratioMismatch) || (clipPath && clipPath !== 'none')) {
            isCroppedImg = true;
          }
          let wp = v.node.parentElement;
          for (let d = 0; d < 4 && wp && wp !== stopRoot && wp !== document.body; d++, wp = wp.parentElement) {
            const wcs = getComputedStyle(wp);
            if (/(hidden|clip)/i.test((wcs.overflow || '') + ' ' + (wcs.overflowX || '') + ' ' + (wcs.overflowY || ''))) {
              const pr = wp.getBoundingClientRect();
              if (pr.width >= 10 && pr.height >= 10 && (pr.width < nRect.width * 0.92 || pr.height < nRect.height * 0.92)) {
                clippedBox = {
                  relLeft: (pr.left - nRect.left) / nRect.width,
                  relTop: (pr.top - nRect.top) / nRect.height,
                  relW: pr.width / nRect.width,
                  relH: pr.height / nRect.height
                };
                break;
              }
            }
          }
        }
        let label = '', labelLines = [], chosenBox = v.node, a = v.node.parentElement;
        for (let k = 0; a && a !== stopRoot && !interditsSet.has(a) && k < 4; k++, a = a.parentElement) {
          if (Array.from(interditsSet).some(f => a.contains(f))) break;
          const rawT = (a.innerText || a.textContent || '').trim(), t = normTxt(rawT);
          if (t && t.length <= 60) { label = t; labelLines = rawT.split(/\n+/).map(normTxt).filter(Boolean); chosenBox = a; break; }
        }
        itemBoxes.push(chosenBox);
        images.push({
          _node: v.node,
          _stopRoot: stopRoot,
          src: v.url,
          data: (v.kind === 'svg' || v.kind === 'canvas') ? v.url : null,
          kind: v.kind,
          pos: v.pos,
          size: v.size,
          boxW: Math.round(nRect.width || 0),
          boxH: Math.round(nRect.height || 0),
          clippedBox,
          isCroppedImg,
          label,
          label_lines: labelLines,
          op,
          bw,
          filtre: filtre.join(' ')
        });
      }
      let visuelAttr = null, visuelElargi = false;
      if (images.length > 0 && itemBoxes.length > 0) {
        itemBoxes.forEach(bx => bx.setAttribute(itemAttr, tagName));
        let baseVis = null;
        if (itemBoxes.length >= 2) {
          const base = []; let p = itemBoxes[0];
          while (p && p !== stopRoot && p !== document.body) { base.push(p); p = p.parentElement; }
          baseVis = base.find(cand => itemBoxes.every(it => cand === it || cand.contains(it))) || null;
        } else if (itemBoxes[0] !== stopRoot) baseVis = itemBoxes[0];

        if (baseVis && baseVis !== stopRoot) {
          let visEl = baseVis;
          const contientInt = cand => {
            if (!cand || cand === stopRoot || cand === bloc || cand === document.body || interditsSet.has(cand)) return true;
            for (const f of interditsSet) if (cand.contains(f) || f.contains(cand)) return true;
            return Array.from(cand.querySelectorAll('button, [role="button"]')).some(b => !itemBoxes.some(bx => bx === b || bx.contains(b)));
          };
          while (visEl.parentElement && visEl.parentElement !== stopRoot && visEl.parentElement !== bloc) {
            const par = visEl.parentElement;
            if (contientInt(par)) break;
            const extraLen = Math.max(0, normTxt(par.innerText || '').length - normTxt(visEl.innerText || '').length);
            const distinct = estBoiteDistincte(par, stopBg, blocBg);
            const hasOutsidePara = extraLen > 0 && Array.from(par.querySelectorAll('p')).some(p => !visEl.contains(p));
            if (estCdp) {
              if (extraLen === 0 || (distinct && !hasOutsidePara && extraLen <= 120)) visEl = par; else break;
            } else {
              if ((distinct && !hasOutsidePara && extraLen <= 250) || (extraLen === 0 && par.parentElement !== stopRoot)) visEl = par; else break;
            }
          }
          if (visEl !== baseVis || (itemBoxes.length === 1 && visEl !== images[0]._node)) visuelElargi = true;
          visEl.setAttribute(visAttr, tagName);
        }
        visuelAttr = tagName;
      }
      return { images, visuelAttr, visuelElargi };
    };

    const estIgnore = el => {
      if (dansCdp(el) || (headerChild && headerChild.contains(el))) return true;
      const btn = el.closest('button,[role=button]');
      if (btn && btn !== bloc) {
        const cls = typeof btn.className === 'string' ? btn.className : '';
        if (/c2hb|c2col|help|clueColor|c2vb|chkAsk/i.test(cls)) return true;
        if (el.tagName === 'IMG') {
          const r = el.getBoundingClientRect();
          if (r.width >= 18 && r.height >= 18) return false;
        }
        if (!btn.querySelector('img,svg,canvas')) return true;
      }
      return false;
    };
    const vis = await collecterVisuels([bloc], bloc, estIgnore, 'data-extract-ind-visuel', 'data-extract-ind-item',
      `indice_${bi}`, [headerChild, titleEl, ...mainParas, ...cdpRoots], false);
    const lignes = extraireLignesLive(bloc, {
      skipSelector: 'button, [role="button"], [data-extract-cdp-box], [data-extract-cdp-part], [data-extract-ind-visuel], [data-extract-ind-item], [data-extract-cdp-visuel], [data-extract-cdp-item]',
      skipSet: new Set([headerChild, titleEl, ...mainParas, ...cdpRoots].filter(Boolean))
    });

    let coupDePouce = null;
    if (cdpRoots.length > 0) {
      const isCdpLbl = t => /^(?:💡\s*)?coup\s+de\s+pouce(?:\s*\d*)?(?:\s*[:\-–—])?$/i.test(t);
      const cdpHeading = Array.from(bloc.querySelectorAll('*')).find(el => {
        if (!dansCdp(el) || estCache(el)) return false;
        const cb = el.closest('button, [role="button"], summary, a');
        if (cb && cb !== bloc) return false;
        if (el.querySelector('button, [role="button"], summary, a')) return false;
        const t = normTxt(el.innerText || el.textContent);
        return isCdpLbl(t) && !Array.from(el.children).some(ch => isCdpLbl(normTxt(ch.innerText || ch.textContent)));
      });
      const cdpIgnore = el => {
        const btn = el.closest('button,[role=button]');
        if (btn && btn !== bloc && !cdpRoots.includes(btn)) {
          const cls = typeof btn.className === 'string' ? btn.className : '';
          if (/c2hb|c2col|help|clueColor|c2vb|chkAsk/i.test(cls)) return true;
          if (el.tagName === 'IMG') {
            const r = el.getBoundingClientRect();
            if (r.width >= 18 && r.height >= 18) return false;
          }
          if (!btn.querySelector('img,svg,canvas')) return true;
        }
        return isCdpLbl(normTxt(el.innerText || el.textContent)) && !el.querySelector('img,svg,canvas');
      };
      const cdpStop = cdpBox || bloc;
      const cdpVis = await collecterVisuels(cdpRoots, cdpStop, cdpIgnore, 'data-extract-cdp-visuel', 'data-extract-cdp-item', `indice_${bi}_cdp`, [cdpHeading], true);

      let cdpCardVisAttr = null;
      if (!cdpVis.visuelAttr) {
        const rootBg = cdpBox ? getComputedStyle(cdpBox).backgroundColor : '', blocBg = getComputedStyle(bloc).backgroundColor, cands = [];
        for (const root of cdpRoots) {
          for (const el of Array.from(root.querySelectorAll('*'))) {
            if (el === cdpBox) continue;
            const cb = el.closest('button, [role="button"]');
            if (cb && cb !== bloc) continue;
            const t = normTxt(el.innerText || el.textContent);
            if (!t || /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t) || (cdpBox && t === normTxt(cdpBox.innerText || cdpBox.textContent))) continue;
            const rc = el.getBoundingClientRect();
            if (rc.width >= 40 && rc.height >= 28 && estBoiteDistincte(el, rootBg, blocBg)) cands.push(el);
          }
        }
        const top = cands.filter(el => !cands.some(o => o !== el && o.contains(el)));
        if (top.length >= 1) {
          const tag = `indice_${bi}_cdp`;
          top.forEach(bx => bx.setAttribute('data-extract-cdp-item', tag));
          if (top.length >= 2) {
            const base = []; let p = top[0];
            while (p && p !== cdpStop && p !== document.body) { base.push(p); p = p.parentElement; }
            const cv = base.find(cand => top.every(it => cand === it || cand.contains(it)));
            if (cv && cv !== cdpStop && !cv.querySelector('button, [role="button"]')) cv.setAttribute('data-extract-cdp-visuel', tag);
          } else if (top[0] !== cdpStop) top[0].setAttribute('data-extract-cdp-visuel', tag);
          cdpCardVisAttr = tag;
        }
      }
      let cdpBoxVisAttr = null;
      if (!cdpVis.visuelAttr && !cdpCardVisAttr && cdpBox) {
        cdpBoxVisAttr = `indice_${bi}_cdp`;
        cdpBox.setAttribute('data-extract-cdp-visuel', cdpBoxVisAttr);
      }
      const cdpLignes = [], cdpSkip = new Set(cdpHeading ? [cdpHeading] : []);
      for (const root of cdpRoots) cdpLignes.push(...extraireLignesLive(root, { skipSelector: 'button, [role="button"], [data-extract-cdp-visuel], [data-extract-cdp-item]', skipSet: cdpSkip }));
      coupDePouce = {
        lignes_brutes: cdpLignes.join('\n'),
        images: cdpVis.images,
        visuel_attr: cdpVis.visuelAttr || cdpCardVisAttr || cdpBoxVisAttr,
        visuel_elargi: Boolean(cdpVis.visuelElargi),
        a_cartes_html: Boolean(cdpCardVisAttr || cdpBoxVisAttr)
      };
    }

    return {
      titre, paragraphes: paras, lignes_brutes: lignes.join('\n'),
      images: vis.images, visuel_attr: vis.visuelAttr, visuel_elargi: Boolean(vis.visuelElargi),
      coup_de_pouce: coupDePouce
    };
  }

  function marquerActifs(images) {
    images.forEach(im => { im.actif = false; });
    if (images.length < 2) return;
    const ops = images.map(i => i.op), bws = images.map(i => i.bw);
    const maxOp = Math.max(...ops), minOp = Math.min(...ops);
    const maxBw = Math.max(...bws), minBw = Math.min(...bws);
    if (maxOp - minOp > 0.05) images.forEach(im => { im.actif = im.op === maxOp; });
    else if (maxBw - minBw > 0.5) images.forEach(im => { im.actif = im.bw === maxBw; });
  }

  function getNodeVisibleRect(node, stopRoot) {
    if (!node || !node.isConnected || !node.getBoundingClientRect) return null;
    const r = node.getBoundingClientRect();
    let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
    let wp = node.parentElement;
    for (let d = 0; d < 4 && wp && wp !== stopRoot && wp !== document.body; d++, wp = wp.parentElement) {
      const wcs = getComputedStyle(wp);
      if (/(hidden|clip)/i.test((wcs.overflow || '') + ' ' + (wcs.overflowX || '') + ' ' + (wcs.overflowY || ''))) {
        const pr = wp.getBoundingClientRect();
        left = Math.max(left, pr.left);
        top = Math.max(top, pr.top);
        right = Math.min(right, pr.right);
        bottom = Math.min(bottom, pr.bottom);
      }
    }
    const width = right - left;
    const height = bottom - top;
    if (width < 8 || height < 8) return null;
    return { left, top, right, bottom, width, height };
  }

  async function saveClueImagesToAssets(rawImages, prefix, assets) {
    marquerActifs(rawImages);
    const hasFilterOf = im => !!(im.filtre && String(im.filtre).trim() && String(im.filtre).trim() !== 'none');
    const needsRendered = im => (
      im.kind === 'bg'
      || hasFilterOf(im)
      || !!im.clippedBox
      || !!im.isCroppedImg
      || (im.kind === 'canvas' && !im.data)
    );

    // 1. Batch-capture visible visual-only nodes directly from viewport (exact rendered colors/sprites, zero text underneath)
    const renderedData = new Array(rawImages.length).fill(null);
    const pendingIdx = [];
    rawImages.forEach((im, j) => {
      if (needsRendered(im) && im._node && im._node.isConnected) pendingIdx.push(j);
    });
    if (pendingIdx.length) {
      const remaining = new Set(pendingIdx);
      let guard = 0;
      while (remaining.size > 0 && guard < pendingIdx.length + 2) {
        guard++;
        const firstJ = remaining.values().next().value;
        const firstNode = rawImages[firstJ]._node;
        const firstStop = rawImages[firstJ]._stopRoot || null;
        let firstRect = getNodeVisibleRect(firstNode, firstStop);
        const inViewport = rc => rc && rc.left >= 2 && rc.top >= 2 && rc.right <= window.innerWidth - 2 && rc.bottom <= window.innerHeight - 2;
        if (!inViewport(firstRect)) {
          try {
            firstNode.scrollIntoView({ block: 'center', inline: 'nearest' });
            await sleep(180);
            await waitImgsReady([firstNode], 1400);
          } catch (_) { }
          firstRect = getNodeVisibleRect(firstNode, firstStop);
        }
        const shotImg = await captureFullViewportImage();
        if (!shotImg) break;
        let capturedAny = false;
        for (const j of Array.from(remaining)) {
          const im = rawImages[j];
          const rc = getNodeVisibleRect(im._node, im._stopRoot || null);
          if (rc && rc.right > 2 && rc.bottom > 2 && rc.left < window.innerWidth - 2 && rc.top < window.innerHeight - 2) {
            const clipRc = {
              left: Math.max(0, rc.left),
              top: Math.max(0, rc.top),
              width: Math.min(window.innerWidth, rc.right) - Math.max(0, rc.left),
              height: Math.min(window.innerHeight, rc.bottom) - Math.max(0, rc.top)
            };
            if (clipRc.width >= 6 && clipRc.height >= 6 && clipRc.width >= rc.width * 0.85 && clipRc.height >= rc.height * 0.85) {
              const du = sliceImageRectToDataUrl(shotImg, clipRc, 960, 960, 'image/png', 0.92);
              if (du) {
                renderedData[j] = du;
                remaining.delete(j);
                capturedAny = true;
              }
            }
          }
        }
        if (!capturedAny) break;
      }
    }

    const out = [];
    for (let j = 0; j < rawImages.length; j++) {
      const im = rawImages[j];
      let dataUrl = renderedData[j] || im.data || null;
      const capturedFromScreen = !!renderedData[j];

      if (!dataUrl && im.src) dataUrl = await fetchDataUrlSafe(im.src);
      if (!dataUrl && im._node && im._node.isConnected && im._node.tagName === 'IMG') {
        await waitImgsReady([im._node], 1200);
        try {
          const nw = im._node.naturalWidth || im._node.width;
          const nh = im._node.naturalHeight || im._node.height;
          if (nw > 0 && nh > 0) {
            const c = document.createElement('canvas');
            c.width = Math.min(nw, 1400);
            c.height = Math.round(nh * (c.width / nw));
            c.getContext('2d').drawImage(im._node, 0, 0, c.width, c.height);
            dataUrl = c.toDataURL('image/png');
          }
        } catch (_) { dataUrl = null; }
        if (!dataUrl) {
          try {
            im._node.scrollIntoView({ block: 'center', inline: 'nearest' });
            await sleep(160);
            const rc = getNodeVisibleRect(im._node, im._stopRoot || null);
            if (rc) dataUrl = await captureViewportRect(rc, 960, 960, 'image/png', 0.92);
          } catch (_) { }
        }
      }

      let fichier = null;
      if (dataUrl) {
        const isSvg = dataUrl.startsWith('data:image/svg+xml');
        const hasSpriteCrop = im.kind === 'bg' && (
          (im.size && !/^(?:auto|contain|cover|100%(?:\s+100%)?)$/i.test(String(im.size).trim()))
          || (im.pos && !/^(?:0(?:px|%)?\s+0(?:px|%)?)$/i.test(String(im.pos).trim()))
        );
        const hasFilter = hasFilterOf(im);
        // Only apply manual CSS crop/filter fallback if we didn't already capture the rendered element from viewport
        if (!capturedFromScreen && !isSvg && (im.clippedBox || hasSpriteCrop || hasFilter)) {
          try {
            const loaded = await loadImage(dataUrl);
            const iw = loaded.naturalWidth || loaded.width || 1;
            const ih = loaded.naturalHeight || loaded.height || 1;
            let workCanvas = null;
            if (im.clippedBox) {
              const cb = im.clippedBox;
              const sx = Math.max(0, Math.min(iw - 1, Math.round(cb.relLeft * iw)));
              const sy = Math.max(0, Math.min(ih - 1, Math.round(cb.relTop * ih)));
              const sw = Math.max(1, Math.min(iw - sx, Math.round(cb.relW * iw)));
              const sh = Math.max(1, Math.min(ih - sy, Math.round(cb.relH * ih)));
              workCanvas = document.createElement('canvas');
              workCanvas.width = sw;
              workCanvas.height = sh;
              workCanvas.getContext('2d').drawImage(loaded, sx, sy, sw, sh, 0, 0, sw, sh);
            } else if (hasSpriteCrop) {
              workCanvas = cropSpriteCanvas(loaded, im.pos, im.size, im.boxW || 0, im.boxH || 0);
            } else {
              workCanvas = document.createElement('canvas');
              workCanvas.width = iw;
              workCanvas.height = ih;
              workCanvas.getContext('2d').drawImage(loaded, 0, 0);
            }
            if (hasFilter && workCanvas) {
              const filtered = document.createElement('canvas');
              filtered.width = workCanvas.width;
              filtered.height = workCanvas.height;
              const fctx = filtered.getContext('2d');
              try { fctx.filter = im.filtre; } catch (_) { }
              fctx.drawImage(workCanvas, 0, 0);
              workCanvas = filtered;
            }
            if (workCanvas) dataUrl = workCanvas.toDataURL('image/png');
          } catch (_) { }
        }
        const ext = isSvg ? 'svg' : 'png';
        fichier = `images_indices/${prefix}_${j}.${ext}`;
        assets[fichier] = dataUrl;
      }
      out.push({
        fichier,
        label: im.label || '',
        actif: !!im.actif
      });
    }
    return out;
  }

  async function waitImgsReady(nodes, maxMs = 1400) {
    const imgs = [];
    for (const n of nodes) {
      if (!n) continue;
      if (n.tagName === 'IMG') imgs.push(n);
      else if (n.querySelectorAll) imgs.push(...n.querySelectorAll('img'));
    }
    if (!imgs.length) return;
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      if (imgs.every(im => im.complete || !(im.currentSrc || im.src))) break;
      await sleep(80);
    }
  }

  async function captureVisualBlockToAssets(attrVis, attrItem, tagVal, fileName, assets) {
    if (!tagVal) return null;
    const selVis = `[${attrVis}="${tagVal}"]`;
    let el = document.querySelector(selVis);
    const itemEls = Array.from(document.querySelectorAll(`[${attrItem}="${tagVal}"]`));
    const targets = el ? [el] : itemEls;
    if (!targets.length) return null;

    targets[0].scrollIntoView({ block: 'center', inline: 'nearest' });
    await sleep(200);
    await waitImgsReady(targets, 1600);

    const measureTarget = () => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const list = el ? [el, ...itemEls] : itemEls;
      for (const node of list) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) { x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
      }
      if (!isFinite(x0)) return null;
      const pad = 4;
      const left = x0 - pad, top = y0 - pad, right = x1 + pad, bottom = y1 + pad;
      const width = right - left, height = bottom - top;
      return (width >= 40 && height >= 30) ? { left, top, right, bottom, width, height } : null;
    };

    const fullBox = measureTarget();
    if (!fullBox || fullBox.width < 40 || fullBox.height < 30) return null;

    let du = null;
    const maxCapH = Math.min(fullBox.height, 2400);
    const clipX = Math.max(0, fullBox.left);
    const clipY = Math.max(0, fullBox.top);
    const clipW = Math.min(window.innerWidth - clipX, fullBox.right - clipX);
    const clipH = Math.min(window.innerHeight - clipY, fullBox.bottom - clipY);
    if (fullBox.height <= window.innerHeight - 16 && clipW >= 40 && clipH >= Math.max(30, fullBox.height * 0.85)) {
      du = await captureViewportRect({ left: clipX, top: clipY, width: clipW, height: clipH }, 960, 1400, 'image/png', 0.92);
    } else {
      targets[0].scrollIntoView({ block: 'start', inline: 'nearest' });
      await sleep(180);
      const scrollStep = dy => {
        const sc = collectAllScrollables('');
        for (const s of sc) s.scrollTop += dy;
        window.scrollBy(0, dy);
      };
      const slices = [];
      let capturedH = 0;
      let guard = 0;
      while (capturedH < maxCapH - 4 && guard < 8) {
        guard++;
        const curBox = measureTarget();
        if (!curBox) break;
        const sliceTopScreen = Math.max(0, curBox.top + capturedH);
        const sliceLeft = Math.max(0, curBox.left);
        const sliceW = Math.min(window.innerWidth - sliceLeft, curBox.width);
        const sliceH = Math.min(window.innerHeight - sliceTopScreen, maxCapH - capturedH);
        if (sliceW < 30 || sliceH < 12) break;
        const sUrl = await captureViewportRect({ left: sliceLeft, top: sliceTopScreen, width: sliceW, height: sliceH }, 0, 0, 'image/png', 0.92);
        if (!sUrl) break;
        slices.push(await loadImage(sUrl));
        capturedH += sliceH;
        if (capturedH >= maxCapH - 4) break;
        const prevTop = curBox.top;
        scrollStep(Math.max(40, sliceH - 4));
        await sleep(160);
        const afterBox = measureTarget();
        if (!afterBox || Math.abs(afterBox.top - prevTop) < 4) break;
      }
      if (slices.length === 1) {
        const im = slices[0];
        const scale = im.naturalWidth > 960 ? 960 / im.naturalWidth : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * scale);
        c.height = Math.round(im.naturalHeight * scale);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        du = c.toDataURL('image/png', 0.92);
      } else if (slices.length > 1) {
        const rawW = slices[0].naturalWidth;
        const rawH = slices.reduce((s, im) => s + im.naturalHeight, 0);
        const scale = rawW > 960 ? 960 / rawW : 1;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(rawW * scale));
        c.height = Math.max(1, Math.round(rawH * scale));
        const ctx = c.getContext('2d');
        let dy = 0;
        for (const im of slices) {
          const dh = Math.round(im.naturalHeight * scale);
          ctx.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight, 0, dy, c.width, dh);
          dy += dh;
        }
        du = c.toDataURL('image/png', 0.92);
      }
    }
    if (!du) return null;
    const key = `images_indices/${fileName}`;
    assets[key] = du;
    return key;
  }

  function nettoyerLignesCdp(lignesBrutes, labelsNorm) {
    const out = [];
    for (const l of (lignesBrutes || '').split('\n')) {
      let lt = normTxt(l);
      if (!lt || /^(?:💡\s*)?(?:coup\s+de\s+pouce(?:\s*\d*)?|masquer(?:\s+le\s+coup\s+de\s+pouce)?|afficher)$/i.test(lt)) continue;
      lt = lt.replace(/^(?:💡\s*)?coup\s+de\s+pouce(?:\s*\d*)?(?:\s*[:\-–—]|\s+(?=[A-ZÀ-Ÿ0-9«"'()]))?\s*/i, '').trim();
      if (lt && !labelsNorm.has(lt.toLowerCase())) out.push(lt);
    }
    return out;
  }

  /* ================= PICKER INTERACTIF ================= */
  function stopPicker() {
    if (pickerCleanup) { pickerCleanup(); pickerCleanup = null; }
    if (hoverRingEl) { hoverRingEl.remove(); hoverRingEl = null; }
    if (hoverTipEl) { hoverTipEl.remove(); hoverTipEl = null; }
  }

  function findCoverCard(el) {
    let cur = el;
    let best = el;
    for (let d = 0; d < 6 && cur && cur !== document.body; d++) {
      const r = cur.getBoundingClientRect();
      if (r.width >= 110 && r.width <= 540 && r.height >= 130 && r.height <= 740) {
        best = cur;
        if (cur.tagName === 'A' || /card|enquete|case|item|game|tile|dossier/i.test(cur.className || '')) {
          return cur;
        }
      }
      cur = cur.parentElement;
    }
    return best;
  }

  function startPicker({ mode = 'element', onPick }) {
    stopPicker();
    hoverRingEl = document.createElement('div');
    hoverRingEl.className = '__eq_hover_ring';
    hoverRingEl.style.display = 'none';
    hoverTipEl = document.createElement('div');
    hoverTipEl.className = '__eq_hover_tip';
    hoverTipEl.style.display = 'none';
    document.body.append(hoverRingEl, hoverTipEl);

    let lastTarget = null;
    const resolveTarget = raw => {
      if (!raw || (panelEl && panelEl.contains(raw))) return null;
      return mode === 'cover' ? findCoverCard(raw) : raw;
    };

    const onMove = e => {
      const t = resolveTarget(e.target);
      if (!t) {
        hoverRingEl.style.display = 'none';
        hoverTipEl.style.display = 'none';
        lastTarget = null;
        return;
      }
      lastTarget = t;
      const r = t.getBoundingClientRect();
      Object.assign(hoverRingEl.style, {
        display: 'block',
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.width + 'px',
        height: r.height + 'px'
      });
      const txt = normTxt(t.innerText || t.getAttribute?.('alt') || t.tagName).slice(0, 48);
      hoverTipEl.textContent = mode === 'cover'
        ? (txt ? `Capturer la carte : « ${txt} »` : 'Capturer cette carte')
        : (txt ? `« ${txt} »` : `<${t.tagName.toLowerCase()}>`);
      Object.assign(hoverTipEl.style, {
        display: 'block',
        left: Math.min(window.innerWidth - 290, Math.max(8, e.clientX + 12)) + 'px',
        top: Math.min(window.innerHeight - 34, Math.max(8, e.clientY + 14)) + 'px'
      });
    };

    const onClick = async e => {
      const t = resolveTarget(e.target);
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      t.classList.add('__eq_flash_ok');
      setTimeout(() => t.classList.remove('__eq_flash_ok'), 900);
      await onPick(t, e.target);
    };

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    pickerCleanup = () => {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('click', onClick, true);
    };
  }

  /* ================= HEURISTIQUES & WORKFLOW ================= */
  function buildPickQueue() {
    const o = state.opts;
    const q = [];
    if (state.mode !== 'clues_only') {
      if (o.avecImages) q.push({ key: 'sus_0', group: 'suspects', label: 'la PHOTO d’un suspect' });
      for (let i = 0; i < o.nbInfos; i++) {
        const idx = o.avecImages ? i + 1 : i;
        q.push({
          key: 'sus_' + idx,
          group: 'suspects',
          label: o.avecImages
            ? `l’info ${i + 1}/${o.nbInfos} du MÊME suspect`
            : (o.nbInfos === 1 ? 'UN suspect (ex: un prénom)' : `l’info ${i + 1}/${o.nbInfos} d’un suspect`)
        });
      }
      if (o.avecPages) {
        q.push({ key: 'page_0', group: 'pages', label: 'le TITRE / numéro d’une PAGE (ou un espace vide de la page)' });
        q.push({ key: 'page_1', group: 'pages', label: 'UN suspect de cette même page' });
      }
    }
    if (state.mode === 'clues_only' || o.aIndices) {
      q.push({ key: 'clue_0', group: 'clues', label: 'le TITRE d’un indice (ex: INDICE 1)' });
      q.push({ key: 'clue_1', group: 'clues', label: 'le TEXTE de ce même indice' });
    }
    state.pickQueue = q;
    state.pickResults = {};
  }

  function compileSelectorsAndPreview() {
    const o = state.opts;
    const isCluesOnly = state.mode === 'clues_only';
    let cardSel = null, champs = [], pages = null, modeNoms = false, apercu = { items: [], totalDom: 0 }, firstSummary = '';
    if (!isCluesOnly) {
      const susCount = (o.avecImages ? 1 : 0) + o.nbInfos;
      const bruts = [];
      for (let i = 0; i < susCount; i++) bruts.push(state.pickResults['sus_' + i]);

      modeNoms = (!o.avecImages && o.nbInfos === 1);
      if (modeNoms) {
        const g = detectGenericSelector(bruts[0]);
        if (g && g.count >= 2) {
          cardSel = g.sel;
          champs = [{ selector: ':self', type: 'single' }];
        } else {
          modeNoms = false;
        }
      }
      if (!modeNoms) {
        cardSel = detectCardSelector(bruts);
        for (const sel of bruts) {
          const rel = convertRelativeSelector(sel, cardSel);
          const grp = optimizeGroupSelector(cardSel, rel);
          champs.push(grp || { selector: rel, type: 'single' });
        }
      }

      if (o.avecPages && state.pickResults.page_0 && state.pickResults.page_1) {
        const pInfo = detectPageInfo(state.pickResults.page_0, state.pickResults.page_1, cardSel);
        if (pInfo && pInfo.selector) {
          pages = { mode: pInfo.mode, selector: pInfo.selector, titres: pInfo.titres, sepSel: pInfo.sepSel };
        }
      }
      apercu = lireCartesDom({
        cardSel, champs, pages,
        avecImages: o.avecImages,
        garderLignes: o.garderLignes,
        fallbackText: false
      });
      const first = apercu.items && apercu.items[0];
      firstSummary = 'Aucun suspect visible';
      if (first) {
        const labs = attribuerLabels(first.champs);
        firstSummary = first.champs.map((c, i) => {
          if (c.type === 'photo') return '📷 Photo';
          if (c.type === 'group') return `${labs[i]} (${(c.images || []).length})`;
          return c.value || '';
        }).filter(Boolean).slice(0, 3).join(' · ');
      }
    }

    let clueInfo = null;
    let clueBlocSel = null;
    let clueVisibleCount = 0;
    if ((isCluesOnly || o.aIndices) && state.pickResults.clue_0 && state.pickResults.clue_1) {
      const info = detectClueBlocInfo(state.pickResults.clue_0, state.pickResults.clue_1);
      if (info && info.blocs && info.blocs.length) {
        const targetN = parseInt(o.nbIndices, 10) || 0;
        const choix = (targetN ? info.blocs.find(b => b.count === targetN) : null)
          || info.blocs.find(b => b.count >= 2) || info.blocs[0];
        clueInfo = info;
        clueBlocSel = choix.sel;
        clueVisibleCount = choix.count;
      }
    }

    state.selectors = { cardSel, champs, pages, modeNoms, clueInfo, clueBlocSel };
    state.previewInfo = {
      cluesOnly: isCluesOnly,
      visibleCards: apercu.totalDom || 0,
      firstSummary,
      clueVisibleCount,
      pagesDetected: !!pages
    };
  }

  /* ================= EXTRACTION COMPLÈTE ================= */
  function simplifySuspect(s) {
    const out = {};
    if (s.id !== undefined) out.id = s.id;
    if (s.page_num != null) out.page_num = s.page_num;
    if (s.ordre_page != null) out.ordre_page = s.ordre_page;
    if ('nouvelle_ligne' in s) out.nouvelle_ligne = !!s.nouvelle_ligne;
    for (const [lab, c] of Object.entries(s.champs || {})) {
      if (c.type === 'photo') continue;
      if (c.type === 'group') {
        out[lab] = (c.images || []).filter(Boolean).map(u => u.split('/').pop().split('?')[0]);
      } else if (c.type === 'image') {
        out[lab] = c.value ? c.value.split('/').pop().split('?')[0] : null;
      } else {
        const val = c.value || '';
        if (lab === 'anciennete') {
          const m = val.match(/^\s*(?:anciennet[eé]\s*[:\-]?\s*(\d+)\s*(?:ans?|ann[eé]es?)?|(\d+)\s*(?:ans?|ann[eé]es?))\s*$/i);
          const numStr = m ? (m[1] || m[2]) : '';
          out[lab] = numStr ? parseInt(numStr, 10) : val;
        } else if (lab === 'code') {
          out[lab] = val.replace(/^\s*code\s*:\s*/i, '').trim();
        } else {
          out[lab] = val;
        }
      }
    }
    if (s.image_locale) out.img = s.image_locale;
    return out;
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function resolveAssetSrc(assets, key) {
    if (!key) return '';
    if (/^(?:data:|blob:|https?:)/i.test(key)) return key;
    if (assets && assets[key]) return assets[key];
    const bn = String(key).split('/').pop().split('?')[0];
    if (assets && bn) {
      if (assets['images_badges/' + bn]) return assets['images_badges/' + bn];
      if (assets['images_suspects/' + bn]) return assets['images_suspects/' + bn];
      if (assets['images_indices/' + bn]) return assets['images_indices/' + bn];
      if (assets[bn]) return assets[bn];
    }
    return absUrl(key);
  }

  async function buildFallbackCorkCover(_title, dyn) {
    const c = document.createElement('canvas');
    c.width = 420; c.height = 560;
    const ctx = c.getContext('2d');
    const allSups = (dyn && dyn.suspects) || [];
    const allInds = (dyn && dyn.indices) || [];
    if (!allSups.length && allInds.length) {
      const bg = ctx.createLinearGradient(0, 0, 420, 560);
      bg.addColorStop(0, '#2b2416');
      bg.addColorStop(1, '#161820');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 420, 560);
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, 400, 540);
      ctx.fillStyle = '#f5c542';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`💡 ${allInds.length} INDICES`, 210, 74);
      ctx.fillStyle = '#eceef4';
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      allInds.slice(0, 10).forEach((ind, idx) => {
        const line = `${idx + 1}. ${(ind.texte || ind.titre || '').replace(/\s+/g, ' ').slice(0, 36)}`;
        ctx.fillText(line, 28, 128 + idx * 40);
      });
      return c.toDataURL('image/jpeg', 0.86);
    }
    const hasCardsOrPhotos = allSups.some(s => s.img || s.atelier || s.poste || s.code || (Array.isArray(s.badges) && s.badges.length));

    if (hasCardsOrPhotos) {
      const bg = ctx.createLinearGradient(0, 0, 420, 560);
      bg.addColorStop(0, '#5a3b21');
      bg.addColorStop(1, '#26170b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 420, 560);
      ctx.strokeStyle = '#8b6136';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 404, 544);

      const sups = allSups.slice(0, 4);
      const assets = (dyn && dyn.assets) || {};
      const loadedImgs = await Promise.all(sups.map(async s => {
        const src = resolveAssetSrc(assets, s.img);
        if (!src || !/^data:/i.test(src)) return null;
        try { return await loadImage(src); } catch (_) { return null; }
      }));

      const cols = 2, cw = 180, ch = 248, gap = 16, sx0 = 22, sy0 = 24;
      sups.forEach((s, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x = sx0 + col * (cw + gap), y = sy0 + row * (ch + gap);
        ctx.fillStyle = '#e5d4b3';
        ctx.strokeStyle = '#b99c6b';
        ctx.lineWidth = 2;
        ctx.fillRect(x, y, cw, ch);
        ctx.strokeRect(x, y, cw, ch);
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath(); ctx.arc(x + cw / 2, y + 8, 4, 0, Math.PI * 2); ctx.fill();

        const im = loadedImgs[i];
        if (im) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(x + 12, y + 18, cw - 24, 146);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 12, y + 18, cw - 24, 146);
          ctx.clip();
          const iw = im.naturalWidth || im.width || 1;
          const ih = im.naturalHeight || im.height || 1;
          const scale = Math.max((cw - 24) / iw, 146 / ih);
          const dw = iw * scale, dh = ih * scale;
          ctx.drawImage(im, x + 12 + (cw - 24 - dw) / 2, y + 18 + (146 - dh) / 2, dw, dh);
          ctx.restore();
        }

        const nameTxt = s.nom || s.champ_1 || s.champ_2 || '?';
        const subTxt = s.atelier || s.poste || '';
        ctx.fillStyle = '#2b1a0e';
        ctx.font = 'bold 18px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(nameTxt).slice(0, 14), x + cw / 2, im ? y + 190 : y + 124);
        if (subTxt) {
          ctx.fillStyle = '#9e2327';
          ctx.fillRect(x + 14, y + 202, cw - 28, 22);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(String(subTxt).slice(0, 18), x + cw / 2, y + 217);
        }
      });
      return c.toDataURL('image/jpeg', 0.86);
    }

    // Liste de prénoms : feuille parchemin avec 2 colonnes de prénoms (sans titre incrusté)
    const bg = ctx.createLinearGradient(0, 0, 420, 560);
    bg.addColorStop(0, '#f0dec0');
    bg.addColorStop(1, '#d8bc89');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 420, 560);
    ctx.strokeStyle = '#9e7b47';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 400, 540);
    ctx.strokeStyle = 'rgba(130,96,46,.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 20, 380, 520);

    const names = allSups.slice(0, 14);
    const colX = [36, 222];
    const perCol = 7;
    const rowH = 56;
    ctx.textAlign = 'left';
    names.forEach((s, idx) => {
      const col = Math.floor(idx / perCol);
      const row = idx % perCol;
      if (col > 1) return;
      const x = colX[col];
      const y = 58 + row * rowH;
      const txt = String(s.nom || s.champ_1 || s.champ_2 || Object.values(s).find(v => typeof v === 'string' && v.trim()) || '?').trim();
      ctx.fillStyle = 'rgba(120,86,40,.14)';
      ctx.fillRect(x, y - 22, 162, 34);
      ctx.fillStyle = '#7c5827';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.fillText(`${idx + 1}.`, x + 8, y);
      ctx.fillStyle = '#2b1a0e';
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText(txt.slice(0, 13), x + 34, y);
    });
    return c.toDataURL('image/jpeg', 0.86);
  }

  function buildVerificationHtml(result) {
    const meta = result.meta || {};
    const titre = meta.titre || 'Enquête';
    const suspects = result.suspects || [];
    const indices = result.indices || [];
    const assets = result.assets || {};

    const renderCard = s => {
      const imgSrc = s.img ? resolveAssetSrc(assets, s.img) : '';
      const imgTag = imgSrc
        ? `<img class="photo" src="${escHtml(imgSrc)}">`
        : (meta.avec_images ? `<div class="no-img">Pas d'image</div>` : '');
      const sid = s.id != null ? String(s.id) : '';
      let body = sid ? `<div class="card-id">${escHtml(sid)}</div>` : '';
      if (s.nom != null && String(s.nom).trim()) body += `<div class="nom">${escHtml(s.nom)}</div>`;
      if (s.atelier != null && String(s.atelier).trim()) body += `<div class="atelier">${escHtml(s.atelier)}</div>`;
      if (s.poste != null && String(s.poste).trim()) body += `<div class="info">${escHtml(s.poste)}</div>`;
      if (s.anciennete != null && String(s.anciennete).trim() !== '') {
        const av = typeof s.anciennete === 'number' ? `Ancienneté : ${s.anciennete}` : String(s.anciennete);
        body += `<div class="info">${escHtml(av)}</div>`;
      }
      if (s.code != null && String(s.code).trim()) body += `<div class="code">Code : ${escHtml(s.code)}</div>`;
      const skip = new Set(['id', 'page_num', 'ordre_page', 'nouvelle_ligne', 'img', 'nom', 'atelier', 'poste', 'anciennete', 'code', 'badges']);
      for (const [k, v] of Object.entries(s)) {
        if (skip.has(k) || v == null || v === '') continue;
        if (Array.isArray(v)) {
          const imgs = v.map(u => `<img src="${escHtml(resolveAssetSrc(assets, 'images_badges/' + u))}">`).join('');
          if (imgs) body += `<div class="badges">${imgs}</div>`;
        } else if (typeof v === 'string' && !/^photo$/i.test(k)) {
          body += `<div class="info">${escHtml(v)}</div>`;
        }
      }
      if (Array.isArray(s.badges) && s.badges.length) {
        const bImgs = s.badges.map(u => `<img src="${escHtml(resolveAssetSrc(assets, 'images_badges/' + u))}">`).join('');
        body += `<div class="badges">${bImgs}</div>`;
      }
      return `<div class="card" id="${escHtml(sid)}">${imgTag}${body}</div>\n`;
    };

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

    let htmlSus = '';
    for (const [pLabel, liste] of sections) {
      const tp = pLabel ? `<h3>📄 ${escHtml(pLabel)} <small>(${liste.length})</small></h3>` : '';
      let content = '';
      if (liste.every(isSimple)) {
        const chips = liste.map((s, k) => {
          const br = (k > 0 && s.nouvelle_ligne) ? '<span class="br"></span>' : '';
          const sid = s.id != null ? String(s.id) : String(k + 1);
          const pos = s.ordre_page != null ? String(s.ordre_page) : String(k + 1);
          const txt = s.nom || Object.values(s).find(v => typeof v === 'string') || '';
          return `${br}<span class="chip" id="${escHtml(sid)}"><span class="pos">${escHtml(pos)}.</span>${escHtml(txt)}</span>`;
        }).join('');
        content = `${tp}<div class="chips">${chips}</div>`;
      } else {
        content = `${tp}<div class="grid">${liste.map(renderCard).join('')}</div>`;
      }
      htmlSus += pLabel ? `<div class="page-bloc">${content}</div>` : content;
    }

    const renderIms = (lst, clsItem) => (lst || []).map(im => {
      const src = im.fichier ? resolveAssetSrc(assets, im.fichier) : (im.src ? resolveAssetSrc(assets, im.src) : '');
      return `<div class="${clsItem}${im.actif ? ' actif' : ''}"><img src="${escHtml(src)}">${escHtml(im.label || '')}</div>`;
    }).join('');

    const htmlInds = indices.map(ind => {
      const visUrl = ind.visuel ? resolveAssetSrc(assets, ind.visuel) : '';
      const visHtml = visUrl ? `<div class="visuel-complet"><img src="${escHtml(visUrl)}" alt="${escHtml(ind.titre || '')}"></div>` : '';
      const ims = renderIms(ind.images, 'im');
      const imsBlock = (visHtml && ims)
        ? `<details class="detail-ims"><summary>Détail des ${(ind.images || []).length} éléments</summary><div class="ims">${ims}</div></details>`
        : (ims ? `<div class="ims">${ims}</div>` : '');
      let cdpHtml = '';
      if (ind.coup_de_pouce) {
        const cdp = ind.coup_de_pouce;
        const cvisUrl = cdp.visuel ? resolveAssetSrc(assets, cdp.visuel) : '';
        const cvis = cvisUrl ? `<div class="visuel-complet"><img src="${escHtml(cvisUrl)}" alt="Coup de pouce"></div>` : '';
        const cims = renderIms(cdp.images, 'cdp-im');
        const cimsBlock = (cvis && cims)
          ? `<details class="detail-ims"><summary>Détail des ${(cdp.images || []).length} éléments</summary><div class="cdp-ims">${cims}</div></details>`
          : (cims ? `<div class="cdp-ims">${cims}</div>` : '');
        const cp = (cdp.texte || '').split('\n').filter(Boolean).map(l => `<p>${escHtml(l)}</p>`).join('');
        cdpHtml = `<div class="coup-de-pouce"><div class="cdp-titre">💡 Coup de pouce</div>${cp}${cvis}${cimsBlock}</div>`;
      }
      const paras = (ind.texte || '').split('\n').filter(Boolean).map(l => `<p>${escHtml(l)}</p>`).join('');
      const notes = (ind.notes || []).map(n => `<p class="note">${escHtml(n)}</p>`).join('');
      return `<div class="indice"><h4>${escHtml(ind.titre || '')}</h4>${paras}${notes}${visHtml}${imsBlock}${cdpHtml}</div>\n`;
    }).join('');

    const htmlCss = `*{box-sizing:border-box}body{font-family:system-ui,sans-serif;background:#1a1510;color:#f4ede0;margin:0;padding:24px}h1{color:#f5c542;margin-top:0}h2{border-bottom:2px solid #d49824;padding-bottom:6px;margin-top:34px;color:#ffd970}h3{margin:22px 0 10px;color:#e5c38a}h3 small{color:#a89b82;font-weight:normal}.page-bloc{margin-bottom:24px;padding:14px;background:#221a12;border-radius:12px;border:1px solid #3c2f21}.chips{display:flex;flex-wrap:wrap;gap:6px}.br{flex-basis:100%;height:0}.chip{background:#2d2217;border:1px solid #4d3b27;padding:5px 10px;border-radius:8px;font-size:14px}.chip .pos{color:#d49824;margin-right:4px;font-size:12px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:14px}.card{background:#e7d6b7;color:#2b1a0e;border:2px solid #b99c6b;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:4px}.card img.photo{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:6px;background:#fff}.card-id{font-size:11px;color:#7a6244}.nom{font-weight:bold;font-size:16px}.atelier{background:#9e2327;color:#fff;padding:2px 6px;border-radius:4px;font-size:12px;font-weight:bold;align-self:flex-start}.info,.code{font-size:12.5px}.badges{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.badges img{width:24px;height:24px;object-fit:contain}.indices{display:flex;flex-direction:column;gap:16px}.indice{background:#2a2016;border:1px solid #4a3927;border-radius:12px;padding:16px}.indice h4{margin:0 0 8px;color:#f5c542}.visuel-complet img{max-width:100%;border-radius:8px;margin-top:8px}.ims,.cdp-ims{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}.im,.cdp-im{background:#1c160f;padding:6px 10px;border-radius:8px;border:1px solid #3c2f21;display:flex;align-items:center;gap:6px;font-size:13px}.im.actif,.cdp-im.actif{border-color:#f5c542}.im img,.cdp-im img{width:34px;height:34px;object-fit:contain}.coup-de-pouce{margin-top:12px;padding:10px 12px;border:1px dashed #8c6d3b;border-radius:10px;background:#241b11}.coup-de-pouce .cdp-titre{font-size:.78em;font-weight:bold;color:#d49824;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}`;

    const eqMeta = JSON.stringify({
      titre,
      nb_attendu: meta.nb_attendu || suspects.length,
      avec_images: !!meta.avec_images,
      avec_pages: !!meta.avec_pages,
      retours_ligne: meta.retours_ligne !== undefined ? !!meta.retours_ligne : undefined,
      ordre_compte: meta.ordre_compte !== undefined ? !!meta.ordre_compte : undefined,
      reponse_champs: Array.isArray(meta.reponse_champs) ? meta.reponse_champs : undefined,
      url_reponse: meta.url_reponse || '',
      cover: meta.cover || ''
    });

    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="eq-meta" content="${escHtml(eqMeta)}"><title>Vérification — ${escHtml(titre)}</title><style>${htmlCss}</style></head><body><h1>🕵️ ${escHtml(titre)}</h1><h2>👥 Suspects (${suspects.length})</h2>${htmlSus}<h2>💡 Indices (${indices.length})</h2><div class="indices">${htmlInds}</div></body></html>`;
  }

  async function sendResultToApp(result) {
    if (!isContextValid()) {
      return {
        ok: false,
        invalidated: true,
        error: 'Extension rechargée : télécharge le .html ou .json ci-dessous pour l’importer dans Enquêtes, puis actualise cette page.'
      };
    }
    const jsonStr = JSON.stringify(result);
    const CHUNK = 2 * 1024 * 1024;
    const transferId = 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const total = Math.max(1, Math.ceil(jsonStr.length / CHUNK));
    for (let i = 0; i < total; i++) {
      const resp = await bgMsg({
        type: 'SCAN_CHUNK',
        transferId,
        index: i,
        total,
        chunk: jsonStr.slice(i * CHUNK, (i + 1) * CHUNK)
      });
      if (!resp || !resp.ok) {
        return { ok: false, invalidated: !!resp?.invalidated, error: resp?.error || 'Erreur pendant le transfert vers l’app.' };
      }
    }
    return await bgMsg({ type: 'SCAN_COMMIT', transferId });
  }

  async function runFullScan() {
    state.scanCancel = false;
    state.step = 'scanning';
    state.progressPct = 4;
    state.statusText = 'Préparation du scan…';
    renderPanel();

    const { cardSel, champs, pages, modeNoms, clueInfo, clueBlocSel } = state.selectors || {};
    const o = state.opts;
    const isCluesOnly = state.mode === 'clues_only';
    const assets = {};
    const indicesOut = [];

    try {
      // 1. INDICES
      if ((isCluesOnly || o.aIndices) && clueBlocSel && clueInfo) {
        const blocsCount = document.querySelectorAll(clueBlocSel).length;
        for (let bi = 0; bi < blocsCount; bi++) {
          if (state.scanCancel) return;
          state.statusText = `Indices : ${bi + 1} / ${blocsCount}…`;
          state.progressPct = isCluesOnly
            ? Math.round(10 + ((bi + 1) / Math.max(1, blocsCount)) * 82)
            : Math.round(5 + (bi / Math.max(1, blocsCount)) * 25);
          renderPanel();

          const blocEl = document.querySelectorAll(clueBlocSel)[bi];
          if (blocEl) blocEl.scrollIntoView({ block: 'center', inline: 'nearest' });
          await sleep(160);

          const prep = preparerCdpBloc(clueBlocSel, bi, clueInfo.titre, clueInfo.contenu);
          if (prep.status === 'to_click' && prep.btn) {
            try {
              const beforePreCnt = document.querySelectorAll(clueBlocSel)[bi]?.querySelectorAll('[data-extract-pre-cdp]').length || 0;
              prep.btn.scrollIntoView({ block: 'center', inline: 'nearest' });
              prep.btn.click();
              for (let w = 0; w < 8; w++) {
                await sleep(120);
                const curB = document.querySelectorAll(clueBlocSel)[bi];
                if (!curB) break;
                const allVis = Array.from(curB.querySelectorAll('*')).filter(el => {
                  const r = el.getBoundingClientRect();
                  return r.width > 0 && r.height > 0;
                }).length;
                if (allVis > beforePreCnt + 1 || prep.btn.getAttribute('aria-expanded') === 'true') break;
              }
              await sleep(260);
            } catch (_) { }
          }
          const curBloc = document.querySelectorAll(clueBlocSel)[bi];
          if (curBloc) await waitImgsReady([curBloc], 3000);
          marquerCdpBloc(clueBlocSel, bi, clueInfo.titre, clueInfo.contenu);
          const b = await lireIndiceBloc(clueBlocSel, bi, clueInfo.titre, clueInfo.contenu);
          if (!b) continue;

          const mNum = (b.titre || '').match(/(\d+)/);
          const numero = mNum ? parseInt(mNum[1], 10) : bi + 1;
          const indImages = await saveClueImagesToAssets(b.images, `indice_${numero}`, assets);

          let visuelComplet = null;
          if (indImages.length >= 2 || b.visuel_elargi || b.images.some(im => ['bg', 'svg', 'canvas'].includes(im.kind) || !!im.filtre || !!im.clippedBox || !!im.isCroppedImg)) {
            visuelComplet = await captureVisualBlockToAssets('data-extract-ind-visuel', 'data-extract-ind-item', b.visuel_attr, `indice_${numero}_visuel.png`, assets);
          }
          if (!visuelComplet && indImages.length === 1 && indImages[0].fichier) {
            visuelComplet = indImages[0].fichier;
          }

          const paras = o.garderLignes ? b.paragraphes : b.paragraphes.map(p => normTxt(p));
          let cdpOut = null;
          if (b.coup_de_pouce) {
            const rawCdp = b.coup_de_pouce;
            const cdpImages = await saveClueImagesToAssets(rawCdp.images, `indice_${numero}_cdp`, assets);
            let cdpVis = null;
            if (cdpImages.length >= 2 || rawCdp.visuel_elargi || rawCdp.images.some(im => ['bg', 'svg', 'canvas'].includes(im.kind) || !!im.filtre || !!im.clippedBox || !!im.isCroppedImg) || rawCdp.a_cartes_html) {
              cdpVis = await captureVisualBlockToAssets('data-extract-cdp-visuel', 'data-extract-cdp-item', rawCdp.visuel_attr, `indice_${numero}_cdp_visuel.png`, assets);
            }
            if (!cdpVis && cdpImages.length === 1 && cdpImages[0].fichier) {
              cdpVis = cdpImages[0].fichier;
            }
            const cdpLabels = new Set();
            rawCdp.images.forEach((rawIm, k) => {
              if (cdpImages[k]?.label) cdpLabels.add(normTxt(cdpImages[k].label).toLowerCase());
              (rawIm.label_lines || []).forEach(ln => cdpLabels.add(normTxt(ln).toLowerCase()));
            });
            const cdpLines = nettoyerLignesCdp(rawCdp.lignes_brutes, cdpLabels);
            const cdpText = o.garderLignes ? cdpLines.join('\n') : cdpLines.join(' ');
            if (cdpText || cdpImages.length || cdpVis) {
              cdpOut = { texte: cdpText, visuel: cdpVis, images: cdpImages };
            }
          }

          indicesOut.push({
            id: numero,
            titre: b.titre || `INDICE ${numero}`,
            texte: paras.join('\n'),
            visuel: visuelComplet,
            images: indImages,
            coup_de_pouce: cdpOut
          });
        }
        document.querySelectorAll('[data-extract-ind-visuel],[data-extract-ind-item],[data-extract-cdp-box],[data-extract-cdp-part],[data-extract-cdp-visuel],[data-extract-cdp-item]').forEach(el => {
          ['data-extract-ind-visuel', 'data-extract-ind-item', 'data-extract-cdp-box', 'data-extract-cdp-part', 'data-extract-cdp-visuel', 'data-extract-cdp-item'].forEach(a => el.removeAttribute(a));
        });
        indicesOut.sort((a, b) => a.id - b.id);
      }

      const targetInd = parseInt(o.nbIndices, 10) || 0;
      const indicesMismatch = (targetInd > 0 && indicesOut.length !== targetInd)
        ? { expected: targetInd, actual: indicesOut.length } : null;

      if (isCluesOnly) {
        const result = {
          mode: 'clues_only',
          meta: {
            titre: state.title || 'Indices',
            mode: 'clues_only',
            nb_indices_attendu: targetInd || indicesOut.length,
            nb_indices_extrait: indicesOut.length,
            nb_coups_de_pouce: indicesOut.filter(i => i.coup_de_pouce).length,
            indices_mismatch: indicesMismatch,
            date_extraction: new Date().toISOString(),
            cover: ''
          },
          indices: indicesOut,
          suspects: [],
          assets
        };
        result.meta.cover = await buildFallbackCorkCover(result.meta.titre, result);
        state.resultData = result;
        state.progressPct = 100;
        state.step = 'done';
        if (indicesMismatch) {
          state.deliverOk = false;
          state.deliverStatus = `Attention : ${indicesMismatch.actual} indice(s) scanné(s) sur ${indicesMismatch.expected} attendu(s).`;
          await clearSavedState();
          renderPanel();
          return;
        }
        state.deliverOk = true;
        state.deliverStatus = 'Envoi des indices vers l’application…';
        await clearSavedState();
        renderPanel();
        const deliv = await sendResultToApp(result);
        state.deliverOk = !!(deliv && deliv.ok);
        state.deliverStatus = state.deliverOk
          ? 'Indices envoyés dans l’application ✓'
          : (deliv && deliv.error ? deliv.error : 'Télécharge le .json ci-dessous pour l’importer.');
        renderPanel();
        return;
      }

      // 2. SUSPECTS
      const targetSus = parseInt(o.nbAttendu, 10) || 0;
      const suspects = [], ordre = [];
      let labels = null;

      const execSuspectSweep = async (phaseLabel) => {
        suspects.length = 0;
        ordre.length = 0;
        labels = null;
        const tentatives = {};
        const seenKeys = new Set();
        let lastCount = 0, noNew = 0, lastCardIdx = -1;
        let prevDomTotal = 0, prevMaxScrollH = 0, prevLastKey = '';
        let unchangedNextClicks = 0, loopCount = 0;
        const maxStag = targetSus > 0 ? 18 : 10;
        const maxLoops = targetSus > 0 ? Math.max(800, Math.ceil(targetSus * 1.5)) : 1200;

        const getLayoutMetrics = () => {
          const domTotal = cardSel ? document.querySelectorAll(cardSel).length : 0;
          let maxH = document.documentElement ? (document.documentElement.scrollHeight || 0) : 0;
          if (document.body) maxH = Math.max(maxH, document.body.scrollHeight || 0);
          for (const el of collectAllScrollables(cardSel)) {
            maxH = Math.max(maxH, el.scrollHeight || 0);
          }
          return { domTotal, maxH };
        };

        state.statusText = phaseLabel;
        state.progressPct = 32;
        renderPanel();
        await revenirHautSuspects(cardSel);

        while (loopCount++ < maxLoops) {
          if (state.scanCancel) return;
          const useFallbackText = noNew >= 3 && suspects.length === 0;
          const lus = lireCartesDom({
            cardSel, champs, pages,
            avecImages: o.avecImages,
            garderLignes: o.garderLignes,
            fallbackText: useFallbackText
          }).items;

          const valides = [];
          for (const it of lus) {
            const tk = cleTexte(it.champs);
            if (tk) { it._texte = tk; valides.push(it); }
          }

          const explicitNums = construireMetaPages(valides, pages);
          const vus = valides.map(it => [
            pages ? (explicitNums ? `p${it.pageDataNum}#${it.pos}|${it._texte}` : `#${it.pos}|${it._texte}`) : it._texte,
            it
          ]);

          const firstKeyNow = vus.length ? vus[0][0] : '';
          const lastKeyNow = vus.length ? vus[vus.length - 1][0] : '';
          const debut = aligner(ordre, vus.map(v => v[0]));
          let photoWait = false;
          let iterLastCardIdx = -1;

          if (vus.length > 0 && debut > 0) {
            const tailIt = vus[Math.min(debut - 1, vus.length - 1)][1];
            if (tailIt && typeof tailIt.cardIndex === 'number' && tailIt.cardIndex >= 0) {
              iterLastCardIdx = tailIt.cardIndex;
            }
          }

          for (let idxV = debut; idxV < vus.length; idxV++) {
            if (state.scanCancel) return;
            const [cle, item] = vus[idxV];
            if (useFallbackText && debut === 0 && seenKeys.has(cle)) continue;
            if (!labels) labels = attribuerLabels(item.champs);

            let pageNum = null, pageLabel = null, ordrePage = null;
            if (pages) {
              const rawLbl = (item.page || '').trim();
              if (explicitNums) {
                pageNum = item.pageDataNum;
                pageLabel = /\d/.test(rawLbl) ? rawLbl : (rawLbl ? `${rawLbl} ${pageNum}` : `Page ${pageNum}`);
              } else {
                if (!suspects.length) pageNum = item.pageIdx + 1;
                else if (idxV > 0) pageNum = suspects[suspects.length - 1].page_num + Math.max(0, item.pageIdx - vus[idxV - 1][1].pageIdx);
                else pageNum = suspects[suspects.length - 1].page_num + 1 + item.pageIdx;
                pageLabel = (rawLbl && !/\d/.test(rawLbl)) ? `${rawLbl} ${pageNum}` : `Page ${pageNum}`;
              }
              ordrePage = (suspects.length && suspects[suspects.length - 1].page_num === pageNum)
                ? suspects[suspects.length - 1].ordre_page + 1 : 1;
            }

            const idxGlobal = suspects.length + 1;
            const suspectId = pages ? `p${pageNum}_${ordrePage}` : idxGlobal;
            let imageLocale = null;

            if (o.avecImages) {
              const posCur = ordre.length;
              if (!(item.photo && item.photo.url)) {
                tentatives[posCur] = (tentatives[posCur] || 0) + 1;
                if (tentatives[posCur] < 4) {
                  const cardEl = item.cardIndex >= 0 ? document.querySelectorAll(cardSel)[item.cardIndex] : null;
                  cardEl?.scrollIntoView({ block: 'center', inline: 'nearest' });
                  await sleep(420);
                  photoWait = true;
                  break;
                }
              } else {
                try {
                  const du = await savePhotoDataUrl(item.photo);
                  if (du) {
                    imageLocale = `images_suspects/suspect_${suspects.length}.jpg`;
                    assets[imageLocale] = du;
                  }
                } catch (_) { }
                if (!imageLocale) {
                  tentatives[posCur] = (tentatives[posCur] || 0) + 1;
                  if (tentatives[posCur] < 4) {
                    const cardEl = item.cardIndex >= 0 ? document.querySelectorAll(cardSel)[item.cardIndex] : null;
                    cardEl?.scrollIntoView({ block: 'center', inline: 'nearest' });
                    await sleep(420);
                    photoWait = true;
                    break;
                  }
                }
              }
            }

            const champsObj = {};
            labels.forEach((lab, i) => { champsObj[lab] = { ...item.champs[i] }; });
            const entree = { id: suspectId, index: idxGlobal, champs: champsObj, image_locale: imageLocale };
            if (modeNoms && o.garderLignes) entree.nouvelle_ligne = !!item.debut_ligne;
            if (pages) {
              entree.page = pageLabel;
              entree.page_num = pageNum;
              entree.ordre_page = ordrePage;
            }
            suspects.push(entree);
            ordre.push(cle);
            seenKeys.add(cle);
            if (typeof item.cardIndex === 'number' && item.cardIndex >= 0) {
              iterLastCardIdx = Math.max(iterLastCardIdx, item.cardIndex);
            }
          }

          if (photoWait) continue;

          // Actualiser lastCardIdx à partir de la fenêtre courante (compatible scroll virtuel / pagination)
          lastCardIdx = iterLastCardIdx;

          const current = suspects.length;
          const metrics = getLayoutMetrics();
          const domGrew = metrics.domTotal > prevDomTotal || metrics.maxH > prevMaxScrollH + 120;
          const windowChanged = lastKeyNow && lastKeyNow !== prevLastKey;

          if (current > lastCount) {
            lastCount = current;
            noNew = 0;
            state.statusText = targetSus > 0 ? `Suspects : ${current} / ${targetSus}…` : `Suspects : ${current} extraits…`;
            state.progressPct = targetSus > 0
              ? Math.min(90, Math.round(32 + (current / targetSus) * 58))
              : Math.min(88, 35 + Math.round(current * 0.35));
            renderPanel();
          } else if (domGrew || (windowChanged && debut === 0 && vus.length > 0)) {
            noNew = Math.min(noNew, 1);
          } else {
            noNew++;
            if (noNew >= 2) {
              state.statusText = targetSus > 0
                ? `Suspects : ${current} / ${targetSus} (chargement de la suite…)`
                : `Suspects : ${current} extraits (chargement de la suite…)`;
              renderPanel();
            }
          }

          prevDomTotal = Math.max(prevDomTotal, metrics.domTotal);
          prevMaxScrollH = Math.max(prevMaxScrollH, metrics.maxH);
          prevLastKey = lastKeyNow;

          if (targetSus > 0 && current >= targetSus) break;
          if (noNew >= maxStag) break;

          const mScroll = await scrollRobuste(cardSel, noNew, lastCardIdx, {
            disablePagination: unchangedNextClicks >= 2
          });

          if (mScroll && mScroll.mode === 'button') {
            if (mScroll.label) {
              state.statusText = targetSus > 0
                ? `Suspects : ${current} / ${targetSus} (${mScroll.label})…`
                : `Suspects : ${current} extraits (${mScroll.label})…`;
              renderPanel();
            }
            if (mScroll.clicked === 'next-page') {
              let pageChanged = false;
              for (let w = 0; w < 10; w++) {
                await sleep(250);
                if (state.scanCancel) return;
                const probe = lireCartesDom({
                  cardSel, champs, pages,
                  avecImages: false,
                  garderLignes: o.garderLignes,
                  fallbackText: false
                }).items;
                const pVal = probe.find(it => cleTexte(it.champs));
                const pTk = pVal ? cleTexte(pVal.champs) : '';
                const pFirstKey = pVal
                  ? (pages ? (pVal.pageDataNum != null ? `p${pVal.pageDataNum}#${pVal.pos}|${pTk}` : `#${pVal.pos}|${pTk}`) : pTk)
                  : '';
                if ((pFirstKey && pFirstKey !== firstKeyNow) || probe.length !== valides.length) {
                  pageChanged = true;
                  break;
                }
              }
              if (pageChanged) {
                noNew = 0;
                lastCardIdx = -1;
                prevDomTotal = 0;
                prevMaxScrollH = 0;
                prevLastKey = '';
                unchangedNextClicks = 0;
              } else {
                unchangedNextClicks++;
              }
            } else {
              await sleep(noNew >= 3 ? 1400 : 1150);
            }
          } else if (mScroll && mScroll.mode === 'dom-target') {
            await sleep(noNew >= 2 ? 550 : 420);
          } else {
            await sleep(noNew === 0 ? 950 : (noNew < 3 ? 1150 : 1400));
          }
        }
      };

      await execSuspectSweep('Retour tout en haut des suspects…');
      if (state.scanCancel) return;

      // Si des suspects manquent, vérifier tout en haut si la liste n'avait pas commencé au rang 1
      if (targetSus > 0 && suspects.length < targetSus) {
        state.statusText = `Vérification en haut de page (${suspects.length}/${targetSus})…`;
        renderPanel();
        await revenirHautSuspects(cardSel);
        const topLus = lireCartesDom({
          cardSel, champs, pages,
          avecImages: o.avecImages,
          garderLignes: o.garderLignes,
          fallbackText: true
        }).items;
        const ordreSet = new Set(ordre);
        const ordreTailSet = new Set(ordre.map(ox => {
          const idxBar = ox.indexOf('|');
          return idxBar >= 0 ? ox.slice(idxBar + 1) : ox;
        }));
        const missedAtTop = topLus.some(it => {
          const tk = cleTexte(it.champs);
          if (!tk) return false;
          const k = pages ? (it.pageDataNum != null ? `p${it.pageDataNum}#${it.pos}|${tk}` : `#${it.pos}|${tk}`) : tk;
          return !ordreSet.has(k) && !ordreTailSet.has(tk);
        });
        if (missedAtTop) {
          await execSuspectSweep('Nouveau balayage complet depuis tout en haut…');
          if (state.scanCancel) return;
        }
      }

      // 3. BADGES
      state.statusText = 'Récupération des badges…';
      state.progressPct = 92;
      renderPanel();
      const badgeSrcs = [];
      for (const s of suspects) {
        for (const c of Object.values(s.champs)) {
          if (c.type === 'group') badgeSrcs.push(...(c.images || []));
          else if (c.type === 'image' && c.value) badgeSrcs.push(c.value);
        }
      }
      for (const src of [...new Set(badgeSrcs)]) {
        if (!src) continue;
        const bn = src.split('/').pop().split('?')[0];
        if (!bn || assets['images_badges/' + bn]) continue;
        const du = await fetchDataUrlSafe(src);
        if (du) assets['images_badges/' + bn] = du;
      }

      const ansFields = (state.answerFields || []).map(x => normTxt(x)).filter(Boolean);
      const simSuspects = suspects.map(simplifySuspect);
      const suspectMismatch = (targetSus > 0 && simSuspects.length !== targetSus)
        ? { expected: targetSus, actual: simSuspects.length } : null;

      const result = {
        meta: {
          titre: state.title || 'Enquête',
          nb_attendu: targetSus || simSuspects.length,
          nb_extrait: simSuspects.length,
          suspect_mismatch: suspectMismatch,
          avec_images: o.avecImages,
          avec_pages: !!pages,
          retours_ligne: o.garderLignes,
          ordre_compte: !!o.garderLignes,
          reponse_champs: ansFields.length ? ansFields : undefined,
          url_reponse: state.answerUrl || location.href,
          nb_indices_attendu: targetInd || indicesOut.length,
          nb_indices_extrait: indicesOut.length,
          indices_mismatch: indicesMismatch,
          nb_coups_de_pouce: indicesOut.filter(i => i.coup_de_pouce).length,
          date_extraction: new Date().toISOString(),
          selecteur_carte: cardSel,
          cover: ''
        },
        indices: indicesOut,
        suspects: simSuspects,
        assets
      };
      result.meta.cover = await buildFallbackCorkCover(result.meta.titre, result);

      state.resultData = result;
      state.progressPct = 100;
      state.step = 'done';
      if (suspectMismatch || indicesMismatch) {
        state.deliverOk = false;
        state.deliverStatus = suspectMismatch
          ? `Envoi en attente : ${suspectMismatch.actual} suspect(s) scanné(s) sur ${suspectMismatch.expected} attendu(s).`
          : `Envoi en attente : ${indicesMismatch.actual} indice(s) scanné(s) sur ${indicesMismatch.expected} attendu(s).`;
        await clearSavedState();
        renderPanel();
        return;
      }

      state.deliverOk = true;
      state.deliverStatus = 'Envoi vers l’application…';
      await clearSavedState();
      renderPanel();

      const deliv = await sendResultToApp(result);
      state.deliverOk = !!(deliv && deliv.ok);
      state.deliverStatus = state.deliverOk
        ? 'Envoyée dans Enquêtes ✓'
        : (deliv && deliv.error ? deliv.error : 'Télécharge le .html ou .json ci-dessous pour l’importer.');
      renderPanel();
    } catch (err) {
      console.error('Scan error:', err);
      state.statusText = 'Erreur : ' + (err?.message || err);
      state.step = 'preview';
      renderPanel();
    }
  }

  /* ================= UI PANNEAU STYLE APP ================= */
  let fabEl = null;
  function removeFab() {
    if (fabEl) { fabEl.remove(); fabEl = null; }
  }
  function ensureFab() {
    if (fabEl || state.active) return;
    fabEl = document.createElement('button');
    fabEl.id = '__eq_fab';
    fabEl.type = 'button';
    fabEl.textContent = '🔎 Scanner l’enquête';
    fabEl.onclick = () => startScanner(true);
    document.body.appendChild(fabEl);
  }

  function ensurePanel() {
    removeFab();
    if (panelEl) return panelEl;
    panelEl = document.createElement('div');
    panelEl.id = '__eq_panel';
    panelEl.innerHTML = `
      <div class="__eq_hd" id="__eq_drag">
        <div class="__eq_logo">🔎</div>
        <div class="__eq_title_hd">Scanner d’enquête</div>
        <span class="__eq_step_badge" id="__eq_step_txt">1/5</span>
        <button class="__eq_ibtn" id="__eq_min_btn" title="Réduire">—</button>
        <button class="__eq_ibtn" id="__eq_close_btn" title="Fermer">✕</button>
      </div>
      <div class="__eq_body" id="__eq_body"></div>
    `;
    document.body.appendChild(panelEl);

    panelEl.querySelector('#__eq_min_btn').onclick = () => {
      state.minimized = !state.minimized;
      panelEl.classList.toggle('is-min', state.minimized);
    };
    panelEl.querySelector('#__eq_close_btn').onclick = async () => {
      stopPicker();
      state.scanCancel = true;
      state.active = false;
      try { sessionStorage.setItem('__eq_dismissed_path', location.pathname); } catch (_) { }
      await clearSavedState();
      panelEl.remove();
      panelEl = null;
      ensureFab();
    };

    // Drag header
    const hd = panelEl.querySelector('#__eq_drag');
    let dx = 0, dy = 0, dragging = false;
    hd.addEventListener('mousedown', e => {
      if (e.target.closest('button')) return;
      dragging = true;
      const r = panelEl.getBoundingClientRect();
      dx = e.clientX - r.left;
      dy = e.clientY - r.top;
      panelEl.style.right = 'auto';
      panelEl.style.left = r.left + 'px';
      panelEl.style.top = r.top + 'px';
    });
    window.addEventListener('mousemove', e => {
      if (!dragging || !panelEl) return;
      const nx = Math.max(8, Math.min(window.innerWidth - panelEl.offsetWidth - 8, e.clientX - dx));
      const ny = Math.max(8, Math.min(window.innerHeight - 60, e.clientY - dy));
      panelEl.style.left = nx + 'px';
      panelEl.style.top = ny + 'px';
    });
    window.addEventListener('mouseup', () => { dragging = false; });

    return panelEl;
  }

  function stepBadgeText() {
    return {
      pick_title: '1/5',
      quick_opts: '2/5',
      pick_answer: '3/5',
      pick_elements: '4/5',
      preview: '4/5',
      scanning: '5/5',
      done: '✓'
    }[state.step] || '';
  }

  function extractAnswerFieldLabel(el, idx) {
    if (!el) return `Information ${idx + 1}`;
    const cleanLbl = s => normTxt(s)
      .replace(/^[\s🕵️🔎💡]+/, '')
      .replace(/\s*[:*]+\s*$/, '')
      .replace(/^(?:entrez|saisissez|indiquez|choisissez|tapez)\s+(?:le|la|l'|les|un|une)?\s*/i, '')
      .trim()
      .slice(0, 60);

    const isCtl = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
    if (isCtl) {
      if (el.labels && el.labels[0]) {
        const t = cleanLbl(el.labels[0].innerText || el.labels[0].textContent);
        if (t) return t;
      }
      if (el.id) {
        try {
          const lb = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          const t = lb ? cleanLbl(lb.innerText || lb.textContent) : '';
          if (t) return t;
        } catch (_) { }
      }
      const wrap = el.closest('label, .field, .form-group, tr, li, div');
      if (wrap) {
        const lblEl = wrap.querySelector('label, .label, th, strong, span, p, h3, h4');
        if (lblEl && lblEl !== el) {
          const t = cleanLbl(lblEl.innerText || lblEl.textContent);
          if (t && t.length <= 60) return t;
        }
      }
      const attr = cleanLbl(el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || '');
      if (attr) return attr;
    }

    const txt = cleanLbl(el.innerText || el.textContent || '');
    if (txt) return txt;
    const subCtl = el.querySelector && el.querySelector('input, select, textarea');
    if (subCtl) {
      const attr = cleanLbl(subCtl.getAttribute('aria-label') || subCtl.getAttribute('placeholder') || subCtl.getAttribute('name') || '');
      if (attr) return attr;
    }
    return `Information ${idx + 1}`;
  }

  function renderPanel() {
    if (!state.active || tornDown) return;
    ensurePanel();
    panelEl.querySelector('#__eq_step_txt').textContent = stepBadgeText();
    const body = panelEl.querySelector('#__eq_body');
    body.innerHTML = '';
    stopPicker();

    if (!isContextValid() && state.step !== 'done') {
      body.innerHTML = `
        <h2 class="__eq_h2">Actualisation nécessaire</h2>
        <p class="__eq_p">L’extension Chrome a été rechargée ou mise à jour depuis l’ouverture de cet onglet.</p>
        <div class="__eq_btns">
          <button class="__eq_btn pri" id="__eq_reload_pg">Actualiser la page</button>
        </div>
      `;
      body.querySelector('#__eq_reload_pg').onclick = () => location.reload();
      return;
    }

    if (state.step === 'pick_title') {
      if (detectSiteContext() === 'home') {
        body.innerHTML = `
          <h2 class="__eq_h2">Ouvre une enquête</h2>
          <p class="__eq_p">Clique sur l’enquête que tu veux scanner sur le site. La miniature sera générée automatiquement à partir des suspects.</p>
          <div class="__eq_pickbox">
            <b>En attente</b>
            <span>👉 Ouvre une enquête sur le site</span>
          </div>
          <div class="__eq_btns">
            <button class="__eq_btn" id="__eq_force_title">Je suis déjà dans une enquête</button>
          </div>
        `;
        body.querySelector('#__eq_force_title').onclick = () => {
          state._forceOnEnquete = true;
          renderPanel();
        };
        if (!state._forceOnEnquete) return;
      }

      const autoTitle = state.title || normTxt(document.querySelector('h1')?.innerText || '');
      body.innerHTML = `
        <h2 class="__eq_h2">Titre de l’enquête</h2>
        <p class="__eq_p">Clique simplement sur le titre affiché sur le site pour le lire automatiquement.</p>
        <div class="__eq_pickbox">
          <b>Sélection directe</b>
          <span>👉 Clique sur le TITRE de l’enquête</span>
        </div>
        <div class="__eq_card">
          <label class="__eq_lbl">Titre détecté</label>
          <input class="__eq_input" id="__eq_title_in" type="text" placeholder="Clique sur le titre ou tape-le…" value="${(autoTitle || '').replace(/"/g, '&quot;')}">
        </div>
        <div class="__eq_card">
          <div class="__eq_lbl">Mode de scan</div>
          <div class="__eq_pills">
            <button class="__eq_pill ${state.mode !== 'clues_only' ? 'on' : ''}" id="__eq_mode_full">🕵️ Enquête complète</button>
            <button class="__eq_pill ${state.mode === 'clues_only' ? 'on' : ''}" id="__eq_mode_clues">💡 Indices uniquement</button>
          </div>
        </div>
        <div class="__eq_btns">
          <button class="__eq_btn pri" id="__eq_next">Suivant →</button>
        </div>
      `;
      const inp = body.querySelector('#__eq_title_in');
      inp.oninput = () => { state.title = inp.value; };
      body.querySelector('#__eq_mode_full').onclick = () => { state.mode = 'full'; saveState(); renderPanel(); };
      body.querySelector('#__eq_mode_clues').onclick = () => { state.mode = 'clues_only'; state.opts.aIndices = true; saveState(); renderPanel(); };
      body.querySelector('#__eq_next').onclick = async () => {
        state.title = normTxt(inp.value) || 'Enquête';
        state.step = 'quick_opts';
        await saveState();
        renderPanel();
      };
      startPicker({
        mode: 'element',
        onPick: el => {
          const txt = normTxt(el.innerText || el.textContent).replace(/^[\s🕵️🔎]+/, '').slice(0, 140);
          if (txt) {
            state.title = txt;
            inp.value = txt;
          }
        }
      });
      return;
    }

    if (state.step === 'quick_opts') {
      const o = state.opts;
      const errMsg = state.optsError || '';
      const isCluesOnly = state.mode === 'clues_only';
      if (isCluesOnly) {
        body.innerHTML = `
          <h2 class="__eq_h2">Scan des indices seuls</h2>
          <p class="__eq_p">Extrait uniquement les indices, images et coups de pouce pour les rattacher à une enquête existante.</p>
          <div class="__eq_card">
            <div class="__eq_lbl">Options d’indices</div>
            <div class="__eq_pills">
              <button class="__eq_pill ${o.garderLignes ? 'on' : ''}" id="__eq_ln_t">↵ Conserver les retours à la ligne</button>
            </div>
            <div style="margin-top:6px">
              <div class="__eq_lbl" style="margin-bottom:3px">Nb indices attendus (optionnel)</div>
              <input class="__eq_input" id="__eq_nbi" type="number" min="1" placeholder="ex: 10" value="${o.nbIndices}">
            </div>
            ${errMsg ? `<div class="__eq_err">${errMsg}</div>` : ''}
          </div>
          <div class="__eq_btns">
            <button class="__eq_btn" id="__eq_back">← Retour</button>
            <button class="__eq_btn pri" id="__eq_go_clues">Pointer les indices →</button>
          </div>
        `;
        body.querySelector('#__eq_ln_t').onclick = () => { o.garderLignes = !o.garderLignes; renderPanel(); };
        body.querySelector('#__eq_nbi').oninput = e => { o.nbIndices = e.target.value; state.optsError = ''; };
        body.querySelector('#__eq_back').onclick = async () => { state.step = 'pick_title'; state.optsError = ''; await saveState(); renderPanel(); };
        body.querySelector('#__eq_go_clues').onclick = async () => {
          o.aIndices = true;
          state.optsError = '';
          buildPickQueue();
          state.step = 'pick_elements';
          await saveState();
          renderPanel();
        };
        return;
      }

      body.innerHTML = `
        <h2 class="__eq_h2">Réglages rapides</h2>
        <div class="__eq_card">
          <div class="__eq_lbl">Photos des suspects</div>
          <div class="__eq_pills">
            <button class="__eq_pill ${o.avecImages ? 'on' : ''}" id="__eq_img_y">🪪 Avec photo</button>
            <button class="__eq_pill ${!o.avecImages ? 'on' : ''}" id="__eq_img_n">📝 Sans photo</button>
          </div>
          <div class="__eq_lbl" style="margin-top:4px">Infos par suspect ${o.avecImages ? '(hors photo) ' : ''}*</div>
          <div class="__eq_inf_row">
            <div class="__eq_num_pills" id="__eq_ninf" style="flex:1">
              ${[1, 2, 3, 4, 5, 6].map(n => `<button class="__eq_pill ${Number(o.nbInfos) === n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}
            </div>
            <input class="__eq_input __eq_inf_in" id="__eq_ninf_in" type="number" min="1" max="30" value="${o.nbInfos}">
          </div>
        </div>
        <div class="__eq_card">
          <div class="__eq_lbl">Structure &amp; objectifs</div>
          <div class="__eq_pills">
            <button class="__eq_pill ${o.avecPages ? 'on' : ''}" id="__eq_pg_t">📄 Plusieurs pages</button>
            <button class="__eq_pill ${o.garderLignes ? 'on' : ''}" id="__eq_ln_t">↵ L’ordre compte</button>
            <button class="__eq_pill ${o.aIndices ? 'on' : ''}" id="__eq_cl_t">💡 Indices</button>
          </div>
          <div class="__eq_row2" style="margin-top:4px">
            <div>
              <div class="__eq_lbl" style="margin-bottom:3px">Nb suspects *</div>
              <input class="__eq_input" id="__eq_nbs" type="number" min="1" placeholder="ex: 120" value="${o.nbAttendu}">
            </div>
            <div>
              <div class="__eq_lbl" style="margin-bottom:3px">${o.aIndices ? 'Nb indices *' : 'Nb indices'}</div>
              <input class="__eq_input" id="__eq_nbi" type="number" min="1" placeholder="ex: 10" value="${o.nbIndices}" ${o.aIndices ? '' : 'disabled'}>
            </div>
          </div>
          ${errMsg ? `<div class="__eq_err">${errMsg}</div>` : ''}
        </div>
        <div class="__eq_btns">
          <button class="__eq_btn" id="__eq_back">← Retour</button>
          <button class="__eq_btn pri" id="__eq_go">Onglet « Réponse » →</button>
        </div>
      `;
      body.querySelector('#__eq_img_y').onclick = () => { o.avecImages = true; state.optsError = ''; renderPanel(); };
      body.querySelector('#__eq_img_n').onclick = () => { o.avecImages = false; state.optsError = ''; renderPanel(); };
      const infIn = body.querySelector('#__eq_ninf_in');
      body.querySelectorAll('#__eq_ninf button').forEach(b => {
        b.onclick = () => {
          o.nbInfos = parseInt(b.dataset.n, 10);
          renderPanel();
        };
      });
      if (infIn) {
        infIn.oninput = e => {
          const raw = String(e.target.value || '').trim();
          const v = parseInt(raw, 10);
          o.nbInfos = raw === '' ? '' : ((!isNaN(v) && v >= 1) ? v : 0);
          if (state.optsError) state.optsError = '';
          body.querySelectorAll('#__eq_ninf button').forEach(b => {
            b.classList.toggle('on', parseInt(b.dataset.n, 10) === v);
          });
        };
      }
      body.querySelector('#__eq_pg_t').onclick = () => { o.avecPages = !o.avecPages; renderPanel(); };
      body.querySelector('#__eq_ln_t').onclick = () => { o.garderLignes = !o.garderLignes; renderPanel(); };
      body.querySelector('#__eq_cl_t').onclick = () => { o.aIndices = !o.aIndices; state.optsError = ''; renderPanel(); };
      const nbsEl = body.querySelector('#__eq_nbs');
      const nbiEl = body.querySelector('#__eq_nbi');
      nbsEl.oninput = e => { o.nbAttendu = e.target.value; if (state.optsError) { state.optsError = ''; } };
      nbiEl.oninput = e => { o.nbIndices = e.target.value; if (state.optsError) { state.optsError = ''; } };
      body.querySelector('#__eq_back').onclick = async () => { state.step = 'pick_title'; state.optsError = ''; await saveState(); renderPanel(); };
      body.querySelector('#__eq_go').onclick = async () => {
        const nbS = parseInt(o.nbAttendu, 10);
        const nbI = parseInt(o.nbIndices, 10);
        const infN = parseInt(o.nbInfos, 10);
        if (!nbS || nbS < 1) {
          state.optsError = 'Indique le nombre de suspects attendus.';
          renderPanel();
          body.querySelector('#__eq_nbs')?.focus();
          return;
        }
        if (o.aIndices && (!nbI || nbI < 1)) {
          state.optsError = 'Indique le nombre d’indices attendus.';
          renderPanel();
          body.querySelector('#__eq_nbi')?.focus();
          return;
        }
        if (!infN || infN < 1) {
          state.optsError = 'Indique le nombre d’informations par suspect.';
          renderPanel();
          body.querySelector('#__eq_ninf_in')?.focus();
          return;
        }
        state.optsError = '';
        o.nbInfos = Math.max(1, infN);
        state.answerPicking = false;
        state.step = 'pick_answer';
        await saveState();
        renderPanel();
      };
      return;
    }

    if (state.step === 'pick_answer') {
      const targetN = Math.max(1, parseInt(state.answerCount, 10) || 1);
      const picked = state.answerFields.length;

      if (!state.answerPicking && picked === 0) {
        body.innerHTML = `
          <h2 class="__eq_h2">Onglet « Réponse »</h2>
          <p class="__eq_p">Rends-toi sur l’onglet <b>« Réponse »</b> du site (ou remplis directement les intitulés à la main), puis choisis le nombre d’informations :</p>
          <div class="__eq_card">
            <div class="__eq_lbl">Nombre d’informations pour résoudre</div>
            <div class="__eq_inf_row">
              <div class="__eq_num_pills" id="__eq_ans_pills" style="flex:1">
                ${[1, 2, 3, 4, 5].map(n => `<button class="__eq_pill ${Number(state.answerCount) === n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}
              </div>
              <input class="__eq_input __eq_inf_in" id="__eq_ans_in" type="number" min="1" max="15" value="${state.answerCount}">
            </div>
            <p class="__eq_hint">Ex : Prénom + Code d’accès = 2 infos.</p>
          </div>
          <div class="__eq_btns">
            <button class="__eq_btn" id="__eq_back">← Réglages</button>
            <button class="__eq_btn" id="__eq_skip">Passer</button>
          </div>
          <div class="__eq_btns">
            <button class="__eq_btn" id="__eq_manual_ans">✏️ Remplir manuellement</button>
            <button class="__eq_btn pri" id="__eq_pick_ans">Cliquer sur la page →</button>
          </div>
        `;
        body.querySelectorAll('#__eq_ans_pills button').forEach(b => {
          b.onclick = () => { state.answerCount = parseInt(b.dataset.n, 10); renderPanel(); };
        });
        body.querySelector('#__eq_ans_in').oninput = e => {
          const v = parseInt(e.target.value, 10);
          state.answerCount = (!isNaN(v) && v >= 1) ? v : 1;
          body.querySelectorAll('#__eq_ans_pills button').forEach(b => {
            b.classList.toggle('on', parseInt(b.dataset.n, 10) === v);
          });
        };
        body.querySelector('#__eq_back').onclick = async () => { state.step = 'quick_opts'; await saveState(); renderPanel(); };
        body.querySelector('#__eq_skip').onclick = async () => {
          state.answerFields = [];
          state.answerPicking = false;
          buildPickQueue();
          state.step = 'pick_elements';
          await saveState();
          renderPanel();
        };
        body.querySelector('#__eq_manual_ans').onclick = async () => {
          state.answerFields = Array.from({ length: targetN }, (_, i) => i === 0 ? 'Prénom' : '');
          state.answerPicking = false;
          state.answerUrl = location.href;
          await saveState();
          renderPanel();
        };
        body.querySelector('#__eq_pick_ans').onclick = async () => {
          state.answerFields = [];
          state.answerPicking = true;
          await saveState();
          renderPanel();
        };
        return;
      }

      if (state.answerPicking && picked < targetN) {
        const slots = Array.from({ length: targetN }, (_, i) => state.answerFields[i] || '');
        body.innerHTML = `
          <h2 class="__eq_h2">Infos de réponse (${picked + 1}/${targetN})</h2>
          <div class="__eq_pickbox">
            <b>Onglet « Réponse »</b>
            <span>👉 Clique sur le champ N° ${picked + 1} sur la page (ou saisis ci-dessous)</span>
          </div>
          <div class="__eq_card">
            <div class="__eq_lbl">Champs demandés (clic ou saisie directe)</div>
            ${slots.map((lbl, i) => `<input class="__eq_input __eq_ans_edit" data-idx="${i}" type="text" placeholder="Info ${i + 1} (ex : ${i === 0 ? 'Prénom' : 'Code d’accès'})" value="${escHtml(lbl)}">`).join('')}
          </div>
          <div class="__eq_btns">
            <button class="__eq_btn" id="__eq_back">← Changer le nombre</button>
            ${picked > 0 ? '<button class="__eq_btn" id="__eq_undo">Annuler dernier</button>' : ''}
          </div>
          <div class="__eq_btns">
            <button class="__eq_btn pri" id="__eq_ans_done">Valider ces infos →</button>
          </div>
        `;
        body.querySelectorAll('.__eq_ans_edit').forEach(inp => {
          inp.oninput = e => { state.answerFields[parseInt(inp.dataset.idx, 10)] = e.target.value; };
        });
        body.querySelector('#__eq_back').onclick = async () => {
          state.answerFields = [];
          state.answerPicking = false;
          await saveState();
          renderPanel();
        };
        const ubtn = body.querySelector('#__eq_undo');
        if (ubtn) {
          ubtn.onclick = async () => {
            state.answerFields.pop();
            await saveState();
            renderPanel();
          };
        }
        body.querySelector('#__eq_ans_done').onclick = async () => {
          state.answerFields = state.answerFields.map(x => normTxt(x)).filter(Boolean);
          state.answerPicking = false;
          if (!state.answerUrl) state.answerUrl = location.href;
          if (!state.answerFields.length) {
            state.answerFields = ['Prénom'];
          }
          await saveState();
          renderPanel();
        };
        startPicker({
          mode: 'element',
          onPick: async el => {
            const lbl = extractAnswerFieldLabel(el, state.answerFields.length);
            const nextEmpty = state.answerFields.findIndex(v => !normTxt(v));
            if (nextEmpty >= 0) state.answerFields[nextEmpty] = lbl;
            else state.answerFields.push(lbl);
            state.answerUrl = location.href;
            const filledCount = state.answerFields.filter(v => normTxt(v)).length;
            if (filledCount >= targetN) {
              state.answerPicking = false;
            }
            await saveState();
            renderPanel();
          }
        });
        return;
      }

      // Confirmation & retour sur l'onglet enquête avant pointage suspects/indices
      body.innerHTML = `
        <h2 class="__eq_h2">Infos de réponse prêtes ✓</h2>
        <div class="__eq_card">
          <div class="__eq_lbl">Champs à valider en fin d’enquête</div>
          ${state.answerFields.map((lbl, i) => `<input class="__eq_input __eq_ans_edit" data-idx="${i}" type="text" value="${escHtml(lbl)}">`).join('')}
          <div class="__eq_hint" style="margin-top:2px">Lien enregistré : ${escHtml((state.answerUrl || location.href).replace(/^https?:\/\//, '').slice(0, 44))}</div>
        </div>
        <div class="__eq_pickbox">
          <b>Étape suivante</b>
          <span>Reviens sur l’onglet des suspects &amp; indices sur le site, puis clique ci-dessous.</span>
        </div>
        <div class="__eq_btns">
          <button class="__eq_btn" id="__eq_repick_ans">↺ Re-sélectionner</button>
          <button class="__eq_btn pri" id="__eq_next_scan">Pointer les suspects →</button>
        </div>
      `;
      body.querySelectorAll('.__eq_ans_edit').forEach(inp => {
        inp.oninput = e => { state.answerFields[parseInt(inp.dataset.idx, 10)] = e.target.value; };
      });
      body.querySelector('#__eq_repick_ans').onclick = async () => {
        state.answerFields = [];
        state.answerPicking = true;
        await saveState();
        renderPanel();
      };
      body.querySelector('#__eq_next_scan').onclick = async () => {
        state.answerFields = state.answerFields.map(x => normTxt(x)).filter(Boolean);
        buildPickQueue();
        state.step = 'pick_elements';
        await saveState();
        renderPanel();
      };
      return;
    }

    if (state.step === 'pick_elements') {
      const doneCount = Object.keys(state.pickResults).length;
      const total = state.pickQueue.length;
      const curItem = state.pickQueue[doneCount];
      if (!curItem) {
        compileSelectorsAndPreview();
        state.step = 'preview';
        renderPanel();
        return;
      }
      const groupTitle = curItem.group === 'suspects' ? 'Repérage des suspects' : (curItem.group === 'pages' ? 'Repérage des pages' : 'Repérage des indices');
      body.innerHTML = `
        <h2 class="__eq_h2">${groupTitle} (${doneCount + 1}/${total})</h2>
        <div class="__eq_pickbox">
          <b>Clique sur la page</b>
          <span>👉 ${curItem.label}</span>
        </div>
        <p class="__eq_hint">Survole un élément : le cadre doré montre exactement ce qui sera sélectionné.</p>
        <div class="__eq_btns">
          <button class="__eq_btn" id="__eq_back">${state.mode === 'clues_only' ? '← Réglages' : '← Onglet Réponse'}</button>
          ${doneCount > 0 ? '<button class="__eq_btn" id="__eq_undo">Annuler dernier clic</button>' : ''}
        </div>
      `;
      body.querySelector('#__eq_back').onclick = () => {
        if (state.mode === 'clues_only') { state.step = 'quick_opts'; }
        else { state.step = 'pick_answer'; state.answerPicking = false; }
        renderPanel();
      };
      const ubtn = body.querySelector('#__eq_undo');
      if (ubtn) {
        ubtn.onclick = () => {
          const prevKey = state.pickQueue[doneCount - 1].key;
          delete state.pickResults[prevKey];
          renderPanel();
        };
      }
      startPicker({
        mode: 'element',
        onPick: el => {
          state.pickResults[curItem.key] = getUniqueSelector(el);
          if (Object.keys(state.pickResults).length >= state.pickQueue.length) {
            compileSelectorsAndPreview();
            state.step = 'preview';
          }
          renderPanel();
        }
      });
      return;
    }

    if (state.step === 'preview') {
      const pv = state.previewInfo || {};
      const o = state.opts;
      const isCluesOnly = !!pv.cluesOnly || state.mode === 'clues_only';
      body.innerHTML = `
        <h2 class="__eq_h2">Prêt à scanner</h2>
        <div class="__eq_card">
          <div style="font-weight:800;color:#fff;font-size:14px">${state.title || 'Enquête'}</div>
          ${isCluesOnly
            ? `<div class="__eq_hint" style="margin-top:2px">Mode : Indices uniquement · ${pv.clueVisibleCount || 0} bloc(s) d’indices repéré(s)</div>`
            : `<div class="__eq_hint" style="margin-top:2px">${pv.visibleCards || 0} carte(s) visibles · ${o.avecImages ? 'Photos' : 'Sans photo'} · ${o.nbInfos} info(s)${o.avecPages ? ' · Pages' : ''}</div>
               <div class="__eq_lbl" style="margin-top:6px">1er suspect lu</div>
               <div class="__eq_p">${pv.firstSummary || '—'}</div>
               ${o.aIndices ? `<div class="__eq_hint">${pv.clueVisibleCount || 0} bloc(s) d’indices repérés</div>` : ''}
               ${state.answerFields.length ? `<div class="__eq_hint">Réponse : ${escHtml(state.answerFields.join(' + '))}</div>` : ''}`}
          ${state.statusText ? `<div style="color:#ff8f92;font-size:12px">${state.statusText}</div>` : ''}
        </div>
        <div class="__eq_btns">
          <button class="__eq_btn" id="__eq_repick">↺ Reprendre</button>
          <button class="__eq_btn ok" id="__eq_start">${isCluesOnly ? 'Scanner les indices' : 'Lancer le scan'}</button>
        </div>
      `;
      body.querySelector('#__eq_repick').onclick = () => { buildPickQueue(); state.step = 'pick_elements'; renderPanel(); };
      body.querySelector('#__eq_start').onclick = () => { runFullScan(); };
      return;
    }

    if (state.step === 'scanning') {
      body.innerHTML = `
        <h2 class="__eq_h2">Scan en cours…</h2>
        <div class="__eq_card">
          <div class="__eq_p" id="__eq_st_txt">${state.statusText || 'Extraction…'}</div>
          <div class="__eq_prog_wrap"><div class="__eq_prog_bar" style="width:${state.progressPct}%"></div></div>
          <div class="__eq_hint">Ne ferme pas cet onglet pendant le défilement automatique.</div>
        </div>
        <div class="__eq_btns">
          <button class="__eq_btn bad" id="__eq_stop">Arrêter</button>
        </div>
      `;
      body.querySelector('#__eq_stop').onclick = () => {
        state.scanCancel = true;
        state.step = 'preview';
        state.statusText = 'Scan interrompu.';
        renderPanel();
      };
      return;
    }

    if (state.step === 'done' && state.resultData) {
      const r = state.resultData;
      const isCluesOnly = r.mode === 'clues_only' || (r.meta && r.meta.mode === 'clues_only');
      const susMis = r.meta && r.meta.suspect_mismatch;
      const indMis = r.meta && r.meta.indices_mismatch;
      const warnHtml = [
        susMis ? `<div class="__eq_err">⚠️ ATTENTION : ${susMis.actual} suspect(s) scanné(s) sur ${susMis.expected} attendu(s) (${susMis.actual < susMis.expected ? `il en manque ${susMis.expected - susMis.actual}` : `${susMis.actual - susMis.expected} en trop`}) ! Vérifie que la liste commence tout en haut de la page et relance le scan.</div>` : '',
        indMis ? `<div class="__eq_warn">⚠️ Attention : ${indMis.actual} indice(s) scanné(s) sur ${indMis.expected} attendu(s).</div>` : ''
      ].filter(Boolean).join('');
      const hasHardWarn = !!(susMis || indMis);

      body.innerHTML = `
        <h2 class="__eq_h2">${hasHardWarn ? 'Scan terminé avec alerte ⚠️' : (isCluesOnly ? 'Indices scannés ✓' : 'Scan terminé ✓')}</h2>
        ${warnHtml}
        <div class="__eq_card">
          <div class="__eq_cover_row">
            <img class="__eq_cover_prev" src="${r.meta.cover}" style="width:62px">
            <div style="min-width:0;flex:1">
              <div style="font-weight:800;color:#fff;font-size:14px">${escHtml(r.meta.titre)}</div>
              <div class="__eq_p" style="margin-top:2px">${isCluesOnly
                ? `${r.indices.length} indices · ${r.meta.nb_coups_de_pouce || 0} coup(s) de pouce`
                : `${r.suspects.length} suspects · ${r.indices.length} indices`}</div>
              <div class="__eq_hint" style="margin-top:3px;color:${state.deliverOk ? '#9be7b8' : '#ff9c8f'}">${escHtml(state.deliverStatus)}</div>
            </div>
          </div>
        </div>
        ${hasHardWarn ? `<div class="__eq_btns"><button class="__eq_btn ok" id="__eq_rescan_top">↺ Remonter tout en haut &amp; rescanner</button></div>` : ''}
        <div class="__eq_btns">
          <button class="__eq_btn ${hasHardWarn ? '' : 'pri'}" id="__eq_send">${isCluesOnly ? 'Rattacher dans l’app' : (hasHardWarn ? 'Envoyer quand même dans l’app' : 'Ouvrir dans l’app')}</button>
          ${!isCluesOnly ? '<button class="__eq_btn" id="__eq_dl_html">Télécharger (.html)</button>' : ''}
        </div>
        <div class="__eq_btns">
          <button class="__eq_btn" id="__eq_dl">Télécharger (.json)</button>
          <button class="__eq_btn" id="__eq_again">Nouveau scan</button>
        </div>
      `;
      const rescanBtn = body.querySelector('#__eq_rescan_top');
      if (rescanBtn) {
        rescanBtn.onclick = () => { runFullScan(); };
      }
      body.querySelector('#__eq_send').onclick = async () => {
        state.deliverOk = true;
        state.deliverStatus = 'Envoi vers l’application…';
        renderPanel();
        const res = await sendResultToApp(state.resultData);
        state.deliverOk = !!(res && res.ok);
        state.deliverStatus = state.deliverOk ? (isCluesOnly ? 'Indices envoyés dans l’app ✓' : 'Envoyée dans Enquêtes ✓') : (res?.error || 'Impossible d’ouvrir l’onglet app');
        renderPanel();
      };
      const htmlBtn = body.querySelector('#__eq_dl_html');
      if (htmlBtn) {
        htmlBtn.onclick = () => {
          const html = buildVerificationHtml(state.resultData);
          const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `enquete_${(state.resultData.meta.titre || 'scan').replace(/[^a-zA-Z0-9_-]+/g, '_')}.html`;
          a.click();
        };
      }
      body.querySelector('#__eq_dl').onclick = () => {
        const blob = new Blob([JSON.stringify(state.resultData)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${isCluesOnly ? 'indices' : 'enquete'}_${(state.resultData.meta.titre || 'scan').replace(/[^a-zA-Z0-9_-]+/g, '_')}.json`;
        a.click();
      };
      body.querySelector('#__eq_again').onclick = async () => {
        state.step = 'pick_title';
        state._forceOnEnquete = false;
        state.title = '';
        state.answerFields = [];
        state.answerPicking = false;
        state.answerUrl = '';
        state.resultData = null;
        await saveState();
        renderPanel();
      };
    }
  }

  function detectSiteContext() {
    const p = location.pathname || '/';
    if (p === '/' || /^\/n\/?$/i.test(p)) return 'home';
    const invLinks = document.querySelectorAll('a[href*="/enquete"], a[href*="/n/"]').length;
    const h1 = document.querySelector('h1');
    if (invLinks >= 3 && !h1) return 'home';
    return 'enquete';
  }

  function startScanner(reset = true) {
    try { sessionStorage.removeItem('__eq_dismissed_path'); } catch (_) { }
    if (reset) {
      state.step = 'pick_title';
      state._forceOnEnquete = false;
      state.title = '';
      state.answerFields = [];
      state.answerPicking = false;
      state.answerUrl = '';
      state.resultData = null;
      state.statusText = '';
      state.optsError = '';
    }
    state.active = true;
    state.minimized = false;
    saveState();
    renderPanel();
  }

  const onRuntimeMsg = (msg, _sender, sendResponse) => {
    if (tornDown || !msg) return;
    if (msg.type === 'TOGGLE_SCANNER') {
      if (state.active) {
        stopPicker();
        state.active = false;
        clearSavedState();
        if (panelEl) { panelEl.remove(); panelEl = null; }
        ensureFab();
      } else {
        startScanner(true);
      }
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === 'START_SCANNER') {
      startScanner(true);
      sendResponse({ ok: true });
      return true;
    }
  };
  chrome.runtime.onMessage.addListener(onRuntimeMsg);

  // Détection automatique sur leclubdesenqueteurs.com + suivi de navigation SPA
  let lastObservedHref = location.href;
  const onSiteNavigation = () => {
    if (tornDown) return;
    if (!isContextValid()) {
      if (state.active && state.step !== 'done') renderPanel();
      return;
    }
    if (location.href === lastObservedHref) return;
    lastObservedHref = location.href;
    if (state.active && state.step === 'pick_title') {
      state._forceOnEnquete = false;
      renderPanel();
      return;
    }
    if (!state.active) {
      chrome.storage.local.get(['eqActiveTraceId'], tr => {
        if (tr && tr.eqActiveTraceId) return;
        let dismissed = '';
        try { dismissed = sessionStorage.getItem('__eq_dismissed_path') || ''; } catch (_) { }
        if (dismissed !== location.pathname) startScanner(true);
        else ensureFab();
      });
    }
  };
  const onPopNav = () => setTimeout(onSiteNavigation, 220);
  window.addEventListener('popstate', onPopNav);
  window.addEventListener('hashchange', onPopNav);
  const navTimer = setInterval(onSiteNavigation, 700);

  window.__EQ_SCANNER_TEARDOWN__ = () => {
    tornDown = true;
    state.scanCancel = true;
    state.active = false;
    stopPicker();
    clearInterval(navTimer);
    window.removeEventListener('popstate', onPopNav);
    window.removeEventListener('hashchange', onPopNav);
    try { chrome.runtime.onMessage.removeListener(onRuntimeMsg); } catch (_) { }
    if (panelEl) { panelEl.remove(); panelEl = null; }
    if (fabEl) { fabEl.remove(); fabEl = null; }
    if (hoverRingEl) { hoverRingEl.remove(); hoverRingEl = null; }
    if (hoverTipEl) { hoverTipEl.remove(); hoverTipEl = null; }
    document.querySelectorAll('#__eq_panel, #__eq_fab, #__eq_hover_ring, #__eq_hover_tip').forEach(el => el.remove());
  };

  chrome.storage.local.get(['pendingAutoStart', 'eqScanState', 'eqActiveTraceId'], res => {
    if (res && res.pendingAutoStart) {
      chrome.storage.local.remove(['pendingAutoStart']);
      startScanner(true);
      return;
    }
    if (res && res.eqActiveTraceId) {
      return;
    }
    const saved = res && res.eqScanState;
    if (saved && saved.active) {
      state.active = true;
      state.mode = saved.mode || 'full';
      state.title = saved.title || '';
      if (saved.opts) Object.assign(state.opts, saved.opts);
      if (saved.answerCount) state.answerCount = saved.answerCount;
      state.answerPicking = !!saved.answerPicking;
      if (Array.isArray(saved.answerFields)) state.answerFields = saved.answerFields;
      state.answerUrl = saved.answerUrl || '';
      state.step = (!saved.step || saved.step === 'home_cover') ? 'pick_title' : saved.step;
      renderPanel();
      return;
    }
    let dismissed = '';
    try { dismissed = sessionStorage.getItem('__eq_dismissed_path') || ''; } catch (_) { }
    if (dismissed === location.pathname) {
      ensureFab();
    } else {
      startScanner(true);
    }
  });
})();
